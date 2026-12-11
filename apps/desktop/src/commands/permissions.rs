use crate::network::spawn_host_frame_streamer;
use crate::state::{AppState, SessionSnapshot};
use relaynest_shared::{
    ControlRequestPayload, ParticipantRole, PermissionKind, ProtocolMessage, TimelineEventKind,
};
use std::sync::Arc;
use tauri::State;

#[tauri::command]
pub fn toggle_screen_sharing(
    state: State<'_, AppState>,
    enabled: bool,
) -> Result<SessionSnapshot, String> {
    let inner_arc = Arc::clone(&state.inner);
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    let sid = inner
        .active_session_id
        .ok_or_else(|| "no active session".to_string())?;
    let perms = {
        let session = inner
            .sessions
            .get_mut(&sid)
            .ok_or_else(|| "session not found".to_string())?;
        session
            .set_permission(PermissionKind::ScreenView, enabled)
            .map_err(|e| e.to_string())?
    };

    if enabled {
        inner.timeline.record(
            TimelineEventKind::SharingStarted,
            "Host",
            "Started screen sharing",
        );
        inner.send_protocol_message(ProtocolMessage::PermissionState(perms));
        drop(inner);
        spawn_host_frame_streamer(inner_arc);
        let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
        return inner
            .snapshot()
            .ok_or_else(|| "failed to build snapshot".to_string());
    } else {
        inner.pending_control_request = None;
        inner.latest_remote_frame = None;
        inner.streaming_active = false;
        inner.timeline.record(
            TimelineEventKind::SharingStopped,
            "Host",
            "Stopped screen sharing (remote control automatically disabled)",
        );
        inner.send_protocol_message(ProtocolMessage::PermissionState(perms));
    }

    inner
        .snapshot()
        .ok_or_else(|| "failed to build snapshot".to_string())
}

#[tauri::command]
pub fn request_remote_control(
    state: State<'_, AppState>,
    requester_name: String,
) -> Result<SessionSnapshot, String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    let requester_id = inner.local_participant_id.clone();

    if inner.local_role == ParticipantRole::Helper {
        inner.timeline.record(
            TimelineEventKind::ControlRequested,
            &requester_name,
            "Sent remote control request to host",
        );
        inner.send_protocol_message(ProtocolMessage::ControlRequest(ControlRequestPayload {
            requester_id,
            requester_name,
            reason: None,
        }));
    } else {
        inner.pending_control_request = Some(requester_name.clone());
        inner.timeline.record(
            TimelineEventKind::ControlRequested,
            &requester_name,
            "Requested remote keyboard & mouse control",
        );
    }

    inner
        .snapshot()
        .ok_or_else(|| "failed to build snapshot".to_string())
}

#[tauri::command]
pub fn decide_remote_control(
    state: State<'_, AppState>,
    granted: bool,
) -> Result<SessionSnapshot, String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    let sid = inner
        .active_session_id
        .ok_or_else(|| "no active session".to_string())?;
    inner.pending_control_request = None;

    let perms = {
        let session = inner
            .sessions
            .get_mut(&sid)
            .ok_or_else(|| "session not found".to_string())?;
        session
            .set_permission(PermissionKind::RemoteControl, granted)
            .map_err(|e| e.to_string())?
    };

    if granted {
        inner.timeline.record(
            TimelineEventKind::ControlGranted,
            "Host",
            "Granted remote control to helper",
        );
    } else {
        inner.timeline.record(
            TimelineEventKind::ControlRevoked,
            "Host",
            "Denied or revoked remote control",
        );
    }

    inner.send_protocol_message(ProtocolMessage::ControlDecision {
        granted,
        reason: None,
    });
    inner.send_protocol_message(ProtocolMessage::PermissionState(perms));

    inner
        .snapshot()
        .ok_or_else(|| "failed to build snapshot".to_string())
}

#[tauri::command]
pub fn pause_remote_control(
    state: State<'_, AppState>,
    paused: bool,
) -> Result<SessionSnapshot, String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    let sid = inner
        .active_session_id
        .ok_or_else(|| "no active session".to_string())?;
    let perms = {
        let session = inner
            .sessions
            .get_mut(&sid)
            .ok_or_else(|| "session not found".to_string())?;
        session.pause_control(paused).map_err(|e| e.to_string())?
    };

    inner.timeline.record(
        if paused {
            TimelineEventKind::ControlPaused
        } else {
            TimelineEventKind::ControlGranted
        },
        "Host",
        if paused {
            "Paused remote control"
        } else {
            "Resumed remote control"
        },
    );
    inner.send_protocol_message(ProtocolMessage::PermissionState(perms));

    inner
        .snapshot()
        .ok_or_else(|| "failed to build snapshot".to_string())
}

#[tauri::command]
pub fn stop_sharing(state: State<'_, AppState>) -> Result<SessionSnapshot, String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    let sid = inner
        .active_session_id
        .ok_or_else(|| "no active session".to_string())?;
    inner.pending_control_request = None;
    inner.latest_remote_frame = None;
    inner.streaming_active = false;
    let perms = {
        let session = inner
            .sessions
            .get_mut(&sid)
            .ok_or_else(|| "session not found".to_string())?;
        session.stop_sharing().map_err(|e| e.to_string())?
    };
    inner.timeline.record(
        TimelineEventKind::SharingStopped,
        "Host",
        "Emergency Stop Sharing triggered",
    );
    inner.send_protocol_message(ProtocolMessage::PermissionState(perms));
    inner
        .snapshot()
        .ok_or_else(|| "failed to build snapshot".to_string())
}
