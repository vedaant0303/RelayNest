use crate::state::{AppInner, RemoteFrameBuffer};
use chrono::Utc;
use futures_util::{SinkExt, StreamExt};
use relaynest_shared::{
    Envelope, Participant, ParticipantRole, PermissionKind, ProtocolMessage, SessionState,
    TimelineEventKind,
};
use relaynest_transport::{ConnectionStatus, SignalingWireMessage};
use std::sync::{Arc, Mutex};
use tokio::sync::mpsc::{self, UnboundedSender};
use tokio_tungstenite::{connect_async, tungstenite::Message};

pub fn connect_signaling_session(
    state: Arc<Mutex<AppInner>>,
    server_url: String,
    initial_messages: Vec<SignalingWireMessage>,
) -> UnboundedSender<SignalingWireMessage> {
    let (tx, mut rx) = mpsc::unbounded_channel::<SignalingWireMessage>();

    for msg in initial_messages {
        let _ = tx.send(msg);
    }

    tauri::async_runtime::spawn(async move {
        let mut connected_ws = None;
        for attempt in 0..15 {
            match connect_async(&server_url).await {
                Ok((ws, _)) => {
                    connected_ws = Some(ws);
                    break;
                }
                Err(_) if attempt < 14 => {
                    if attempt == 0 {
                        if let Ok(mut inner) = state.lock() {
                            inner.timeline.record(
                                TimelineEventKind::SessionCreated,
                                "Network",
                                format!("Connecting to {server_url} (waking server if sleeping)..."),
                            );
                        }
                    }
                    tokio::time::sleep(std::time::Duration::from_secs(3)).await;
                }
                Err(_) => break,
            }
        }

        let Some(ws) = connected_ws else {
            if let Ok(mut inner) = state.lock() {
                inner.metrics.status = ConnectionStatus::Disconnected;
                inner.timeline.record(
                    TimelineEventKind::SessionCreated,
                    "Network",
                    format!("Signaling server unreachable at {server_url} (running locally)"),
                );
            }
            return;
        };

        let (mut ws_tx, mut ws_rx) = ws.split();

        let writer = tauri::async_runtime::spawn(async move {
            while let Some(msg) = rx.recv().await {
                if let Ok(text) = serde_json::to_string(&msg) {
                    if ws_tx.send(Message::Text(text.into())).await.is_err() {
                        break;
                    }
                }
            }
        });

        while let Some(Ok(frame)) = ws_rx.next().await {
            if let Message::Text(text) = frame {
                if let Ok(wire) = serde_json::from_str::<SignalingWireMessage>(&text) {
                    handle_incoming_wire(&state, wire);
                }
            }
        }

        writer.abort();
    });

    tx
}

pub fn spawn_host_frame_streamer(state: Arc<Mutex<AppInner>>) {
    {
        let Ok(mut inner) = state.lock() else {
            return;
        };
        if inner.streaming_active {
            return;
        }
        inner.streaming_active = true;
    }

    tauri::async_runtime::spawn(async move {
        let mut interval = tokio::time::interval(std::time::Duration::from_millis(200));
        loop {
            interval.tick().await;
            let frame_msg = {
                let Ok(mut inner) = state.lock() else {
                    break;
                };
                let Some(sid) = inner.active_session_id else {
                    inner.streaming_active = false;
                    break;
                };
                let Some(perms) = inner.sessions.get(&sid).map(|s| s.permissions.clone()) else {
                    inner.streaming_active = false;
                    break;
                };
                if !perms.screen_view {
                    inner.streaming_active = false;
                    break;
                }

                match inner.capturer.capture_if_permitted(&perms) {
                    Ok(frame) => {
                        let b64 = frame.to_base64();
                        inner.latest_remote_frame = Some(RemoteFrameBuffer {
                            header: frame.header.clone(),
                            data_url: format!("data:image/jpeg;base64,{b64}"),
                        });
                        Some(ProtocolMessage::ScreenFrame {
                            header: frame.header,
                            encoded_bytes_b64: b64,
                        })
                    }
                    Err(_) => None,
                }
            };

            if let Some(msg) = frame_msg {
                if let Ok(inner) = state.lock() {
                    inner.send_protocol_message(msg);
                }
            }
        }
    });
}

fn handle_incoming_wire(state: &Arc<Mutex<AppInner>>, wire: SignalingWireMessage) {
    match wire {
        SignalingWireMessage::RoomCreated { invite_code, .. } => {
            if let Ok(mut inner) = state.lock() {
                inner.metrics.status = ConnectionStatus::Connecting;
                inner.timeline.record(
                    TimelineEventKind::SessionCreated,
                    "Signaling",
                    format!("Room {invite_code} registered on signaling server"),
                );
            }
        }
        SignalingWireMessage::JoinRoom {
            invite_code,
            helper_id,
            helper_name,
            otp,
        } => {
            if let Ok(mut inner) = state.lock() {
                if invite_code.starts_with("ID-") {
                    let expected_otp: String = inner
                        .identity
                        .one_time_password
                        .chars()
                        .filter(|c| c.is_ascii_alphanumeric())
                        .collect::<String>()
                        .to_uppercase();
                    let provided_otp: String = otp
                        .unwrap_or_default()
                        .chars()
                        .filter(|c| c.is_ascii_alphanumeric())
                        .collect::<String>()
                        .to_uppercase();

                    if provided_otp != expected_otp {
                        let sid = inner.current_session_id().unwrap_or_else(uuid::Uuid::new_v4);
                        let host_id = inner.local_participant_id.clone();
                        let host_name = inner.settings.display_name.clone();
                        let env = Envelope::new(
                            sid,
                            host_id.clone(),
                            ProtocolMessage::JoinDecision {
                                accepted: false,
                                host_id,
                                host_name,
                                reason: Some("Invalid one-time password".to_string()),
                                ephemeral_public_key: None,
                            },
                        );
                        if let (Some(tx), Ok(payload_json)) =
                            (&inner.ws_tx, serde_json::to_string(&env))
                        {
                            let _ = tx.send(SignalingWireMessage::RelayPayload {
                                invite_code,
                                sender_id: inner.local_participant_id.clone(),
                                payload_json,
                            });
                        }
                        return;
                    }

                    // Ensure a host session exists so the host sees the Approve join popup.
                    if inner.active_session_id.is_none() {
                        let host_name = inner.settings.display_name.clone();
                        if let Ok(created) = inner.sessions.create_session(host_name, 3600) {
                            let sid = created.id;
                            let hid = created.host_id.clone();
                            if let Some(s) = inner.sessions.get_mut(&sid) {
                                s.invite.code = invite_code.clone();
                            }
                            inner.local_role = ParticipantRole::Host;
                            inner.local_participant_id = hid;
                            inner.active_session_id = Some(sid);
                        }
                    }
                }

                if let Some(sid) = inner.active_session_id {
                    if let Some(session) = inner.sessions.get_mut(&sid) {
                        session.pending_join = Some(relaynest_session::JoinRequest {
                            request_id: uuid::Uuid::new_v4().to_string(),
                            helper_id,
                            helper_name: helper_name.clone(),
                            requested_at: Utc::now(),
                        });
                        let _ = session
                            .lifecycle
                            .transition(SessionState::WaitingForApproval);
                        inner.timeline.record(
                            TimelineEventKind::JoinRequested,
                            &helper_name,
                            "Remote helper requested to join session",
                        );
                    }
                }
            }
        }
        SignalingWireMessage::PeerStatuses { online_ids } => {
            if let Ok(mut inner) = state.lock() {
                for dev in &mut inner.devices {
                    let is_on = online_ids.iter().any(|id| id == &dev.remote_id);
                    dev.online = is_on;
                    dev.latency_ms = if is_on { Some(18) } else { None };
                    if is_on {
                        dev.last_seen = "Now".to_string();
                    }
                }
            }
        }
        SignalingWireMessage::RelayPayload { payload_json, .. } => {
            if let Ok(env) = serde_json::from_str::<Envelope>(&payload_json) {
                handle_protocol_envelope(state, env);
            }
        }
        SignalingWireMessage::CloseRoom { reason, .. } => {
            if let Ok(mut inner) = state.lock() {
                if let Some(ref mut helper) = inner.helper_session {
                    helper.state = SessionState::Ended;
                    helper.permissions.stop_sharing();
                }
                inner.metrics.status = ConnectionStatus::Disconnected;
                inner.timeline.record(
                    TimelineEventKind::SessionEnded,
                    "Remote",
                    reason.unwrap_or_else(|| "Room closed by peer".to_string()),
                );
            }
        }
        SignalingWireMessage::Error { message } => {
            if let Ok(mut inner) = state.lock() {
                inner.timeline.record(
                    TimelineEventKind::JoinRejected,
                    "Signaling",
                    format!("Signaling notice: {message}"),
                );
            }
        }
        _ => {}
    }
}

fn handle_protocol_envelope(state: &Arc<Mutex<AppInner>>, env: Envelope) {
    let Ok(mut inner) = state.lock() else {
        return;
    };

    match env.payload {
        ProtocolMessage::JoinDecision {
            accepted,
            host_id,
            host_name,
            reason,
            ..
        } => {
            if let Some(ref mut helper) = inner.helper_session {
                if accepted {
                    helper.state = SessionState::Active;
                    helper.session_id = env.session_id;
                    if !helper.participants.iter().any(|p| p.id == host_id) {
                        helper.participants.insert(
                            0,
                            Participant {
                                id: host_id,
                                display_name: host_name.clone(),
                                role: ParticipantRole::Host,
                                joined_at: Utc::now(),
                                connected: true,
                            },
                        );
                    }
                    inner.metrics.update_rtt(18);
                    inner.metrics.fps = 5.0;
                    inner.timeline.record(
                        TimelineEventKind::JoinAccepted,
                        &host_name,
                        "Host accepted your join request",
                    );
                } else {
                    helper.state = SessionState::Ended;
                    inner.timeline.record(
                        TimelineEventKind::JoinRejected,
                        &host_name,
                        reason.unwrap_or_else(|| "Host rejected the join request".to_string()),
                    );
                }
            }
        }
        ProtocolMessage::PermissionState(perms) => {
            if let Some(ref mut helper) = inner.helper_session {
                helper.permissions = perms.clone();
                if !perms.screen_view {
                    inner.latest_remote_frame = None;
                }
            }
        }
        ProtocolMessage::ControlRequest(req) => {
            inner.pending_control_request = Some(req.requester_name.clone());
            inner.timeline.record(
                TimelineEventKind::ControlRequested,
                &req.requester_name,
                "Helper requested remote control",
            );
        }
        ProtocolMessage::ControlDecision { granted, .. } => {
            if let Some(ref mut helper) = inner.helper_session {
                helper
                    .permissions
                    .set_permission(PermissionKind::RemoteControl, granted);
            }
        }
        ProtocolMessage::ScreenFrame {
            header,
            encoded_bytes_b64,
        } => {
            inner.latest_remote_frame = Some(RemoteFrameBuffer {
                header,
                data_url: format!("data:image/jpeg;base64,{encoded_bytes_b64}"),
            });
            inner.metrics.update_rtt(16);
            inner.metrics.fps = 5.0;
        }
        ProtocolMessage::SelectMonitor { monitor_id } => {
            let _ = inner.capturer.select_monitor(monitor_id);
        }
        ProtocolMessage::Input(cmd) => {
            if let Some(sid) = inner.active_session_id {
                if let Some(session) = inner.sessions.get(&sid) {
                    let _ = inner.input_gate.handle_input(&session.permissions, &cmd);
                }
            }
        }
        ProtocolMessage::Chat(msg) => {
            inner.chat.push_remote(msg.clone());
            inner.timeline.record(
                TimelineEventKind::ChatSent,
                &msg.sender_name,
                format!("Message: {}", msg.text),
            );
        }
        ProtocolMessage::Annotation(ann) => {
            let _ = inner.annotations.add_pointer(
                ann.author_id,
                ann.author_name.clone(),
                ann.kind,
                ann.x_norm,
                ann.y_norm,
                ann.width_norm,
                ann.height_norm,
                ann.label,
                25,
            );
            inner.timeline.record(
                TimelineEventKind::AnnotationPlaced,
                &ann.author_name,
                format!("Placed pointer #{}", ann.number),
            );
        }
        ProtocolMessage::ClearAnnotations => {
            inner.annotations.clear();
        }
        ProtocolMessage::FileOffer(offer) => {
            let app = &mut *inner;
            if let Ok(item) = app
                .file_receiver
                .register_offer(&mut app.transfer_queue, &offer)
            {
                app.timeline.record(
                    TimelineEventKind::FileOffered,
                    "Peer",
                    format!("Incoming file offer '{}' ({} bytes)", item.file_name, item.size_bytes),
                );
            }
        }
        ProtocolMessage::FileDecision(dec) => {
            let chunks_to_send = if dec.accepted {
                inner.file_sender_chunks.remove(&dec.transfer_id)
            } else {
                let _ = inner.transfer_queue.reject(&dec.transfer_id);
                None
            };
            if let Some(chunks) = chunks_to_send {
                if let Some(item) = inner.transfer_queue.get_mut(&dec.transfer_id) {
                    item.status = relaynest_file_transfer::TransferStatus::Completed;
                    item.bytes_transferred = item.size_bytes;
                }
                let total = chunks.len() as u64;
                for (idx, data_b64) in chunks.into_iter().enumerate() {
                    inner.send_protocol_message(ProtocolMessage::FileChunk {
                        transfer_id: dec.transfer_id.clone(),
                        chunk_index: idx as u64,
                        total_chunks: total,
                        data_b64,
                    });
                }
            }
        }
        ProtocolMessage::FileChunk {
            transfer_id,
            chunk_index,
            total_chunks,
            data_b64,
        } => {
            let app = &mut *inner;
            let _ = app.file_receiver.accept_chunk(
                &mut app.transfer_queue,
                &transfer_id,
                chunk_index,
                total_chunks,
                &data_b64,
            );
        }
        ProtocolMessage::FileCancel { transfer_id, .. } => {
            let _ = inner.transfer_queue.cancel(&transfer_id);
        }
        ProtocolMessage::SessionEnded { ended_by, .. } => {
            if let Some(ref mut helper) = inner.helper_session {
                helper.state = SessionState::Ended;
                helper.permissions.stop_sharing();
            }
            inner.latest_remote_frame = None;
            inner.metrics.status = ConnectionStatus::Disconnected;
            inner.timeline.record(
                TimelineEventKind::SessionEnded,
                &ended_by,
                "Peer ended the session",
            );
        }
        _ => {}
    }
}
