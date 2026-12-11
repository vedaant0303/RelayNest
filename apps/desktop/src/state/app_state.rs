use chrono::{DateTime, Utc};
use relaynest_collaboration::{AnnotationBoard, ChatHistory, SessionTimeline, TimelineEntry};
use relaynest_file_transfer::{FileReceiver, TransferItem, TransferQueue};
use relaynest_remote_input::platform::OsInputDispatcher;
use relaynest_remote_input::PermissionGate;
use relaynest_screen_capture::{CaptureConfig, ScreenCapturer};
use relaynest_session::{JoinRequest, SessionManager};
use relaynest_shared::{
    AnnotationPayload, ChatPayload, ConnectionQuality, Participant, ParticipantRole,
    PermissionSet, ScreenFrameHeader, SessionId, SessionState, SessionSummary,
};
use relaynest_transport::{ConnectionMetrics, ConnectionStatus, SignalingWireMessage};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use tokio::sync::mpsc::UnboundedSender;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceEntry {
    pub id: String,
    pub name: String,
    pub os: String,
    pub remote_id: String,
    pub online: bool,
    pub latency_ms: Option<u32>,
    pub last_seen: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LocalIdentity {
    pub relay_id: String,
    pub one_time_password: String,
    pub otp_expires_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub theme: String,
    pub display_name: String,
    pub signaling_url: String,
    pub default_invite_ttl_seconds: i64,
    pub default_save_dir: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        let default_url = option_env!("RELAYNEST_SIGNALING_URL")
            .unwrap_or("wss://relaynest-signaling-server.onrender.com/ws")
            .to_string();
        Self {
            theme: "dark".to_string(),
            display_name: "dev.user".to_string(),
            signaling_url: default_url,
            default_invite_ttl_seconds: 600,
            default_save_dir: std::env::temp_dir()
                .join("RelayNestDownloads")
                .to_string_lossy()
                .to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionSnapshot {
    pub session_id: SessionId,
    pub invite_code: String,
    pub expires_at: DateTime<Utc>,
    pub state: SessionState,
    pub local_role: ParticipantRole,
    pub participants: Vec<Participant>,
    pub permissions: PermissionSet,
    pub pending_join: Option<JoinRequest>,
    pub pending_control_request: Option<String>,
    pub connection_quality: ConnectionQuality,
    pub fps: f32,
    pub chat: Vec<ChatPayload>,
    pub annotations: Vec<AnnotationPayload>,
    pub timeline: Vec<TimelineEntry>,
    pub transfers: Vec<TransferItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RemoteFrameBuffer {
    pub header: ScreenFrameHeader,
    pub data_url: String,
}

#[derive(Debug, Clone)]
pub struct HelperSessionMirror {
    pub session_id: SessionId,
    pub invite_code: String,
    pub expires_at: DateTime<Utc>,
    pub state: SessionState,
    pub participants: Vec<Participant>,
    pub permissions: PermissionSet,
    pub created_at: DateTime<Utc>,
}

pub struct AppInner {
    pub sessions: SessionManager,
    pub active_session_id: Option<SessionId>,
    pub helper_session: Option<HelperSessionMirror>,
    pub local_role: ParticipantRole,
    pub local_participant_id: String,
    pub pending_control_request: Option<String>,
    pub capturer: ScreenCapturer,
    pub input_gate: PermissionGate<OsInputDispatcher>,
    pub transfer_queue: TransferQueue,
    pub file_receiver: FileReceiver,
    pub file_sender_chunks: std::collections::HashMap<String, Vec<String>>,
    pub chat: ChatHistory,
    pub annotations: AnnotationBoard,
    pub timeline: SessionTimeline,
    pub metrics: ConnectionMetrics,
    pub settings: AppSettings,
    pub devices: Vec<DeviceEntry>,
    pub identity: LocalIdentity,
    pub recording: bool,
    pub ws_tx: Option<UnboundedSender<SignalingWireMessage>>,
    pub latest_remote_frame: Option<RemoteFrameBuffer>,
    pub last_summary: Option<SessionSummary>,
    pub streaming_active: bool,
}

pub fn generate_otp_code() -> String {
    const CHARS: &[u8] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    let seed = uuid::Uuid::new_v4();
    let bytes = seed.as_bytes();
    (0..6)
        .map(|i| (CHARS[(bytes[i] as usize) % CHARS.len()] as char).to_string())
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn generate_relay_id() -> String {
    let seed = uuid::Uuid::new_v4();
    let b = seed.as_bytes();
    let n1 = 100 + (u16::from_be_bytes([b[0], b[1]]) % 900);
    let n2 = 100 + (u16::from_be_bytes([b[2], b[3]]) % 900);
    let n3 = 100 + (u16::from_be_bytes([b[4], b[5]]) % 900);
    format!("{n1} {n2} {n3}")
}

impl Default for AppInner {
    fn default() -> Self {
        let mut metrics = ConnectionMetrics::default();
        metrics.status = ConnectionStatus::Disconnected;
        Self {
            sessions: SessionManager::new(),
            active_session_id: None,
            helper_session: None,
            local_role: ParticipantRole::Host,
            local_participant_id: "local-user".to_string(),
            pending_control_request: None,
            capturer: ScreenCapturer::new(CaptureConfig::default()),
            input_gate: PermissionGate::new(OsInputDispatcher),
            transfer_queue: TransferQueue::new(),
            file_receiver: FileReceiver::new(),
            file_sender_chunks: std::collections::HashMap::new(),
            chat: ChatHistory::new(200),
            annotations: AnnotationBoard::new(),
            timeline: SessionTimeline::new(),
            metrics,
            settings: AppSettings::default(),
            devices: vec![
                DeviceEntry {
                    id: "dev-home-pc".to_string(),
                    name: "Home-PC".to_string(),
                    os: "Windows 11".to_string(),
                    remote_id: "458 721 903".to_string(),
                    online: true,
                    latency_ms: Some(12),
                    last_seen: "Now".to_string(),
                },
                DeviceEntry {
                    id: "dev-work-mac".to_string(),
                    name: "Work-Mac".to_string(),
                    os: "macOS".to_string(),
                    remote_id: "712 409 884".to_string(),
                    online: true,
                    latency_ms: Some(18),
                    last_seen: "Now".to_string(),
                },
                DeviceEntry {
                    id: "dev-lab-linux".to_string(),
                    name: "Lab-Linux".to_string(),
                    os: "Ubuntu 24.04".to_string(),
                    remote_id: "390 118 542".to_string(),
                    online: false,
                    latency_ms: None,
                    last_seen: "2h ago".to_string(),
                },
            ],
            identity: LocalIdentity {
                relay_id: generate_relay_id(),
                one_time_password: generate_otp_code(),
                otp_expires_at: Utc::now() + chrono::Duration::minutes(10),
            },
            recording: false,
            ws_tx: None,
            latest_remote_frame: None,
            last_summary: None,
            streaming_active: false,
        }
    }
}

impl AppInner {
    pub fn current_invite_code(&self) -> Option<String> {
        if let Some(sid) = self.active_session_id {
            if let Some(session) = self.sessions.get(&sid) {
                return Some(session.invite.code.clone());
            }
        }
        self.helper_session.as_ref().map(|h| h.invite_code.clone())
    }

    pub fn current_session_id(&self) -> Option<SessionId> {
        self.active_session_id
            .or_else(|| self.helper_session.as_ref().map(|h| h.session_id))
    }

    pub fn send_protocol_message(&self, msg: relaynest_shared::ProtocolMessage) {
        let Some(tx) = &self.ws_tx else {
            return;
        };
        let Some(invite_code) = self.current_invite_code() else {
            return;
        };
        let Some(session_id) = self.current_session_id() else {
            return;
        };
        let envelope = relaynest_shared::Envelope::new(
            session_id,
            self.local_participant_id.clone(),
            msg,
        );
        if let Ok(payload_json) = serde_json::to_string(&envelope) {
            let _ = tx.send(SignalingWireMessage::RelayPayload {
                invite_code,
                sender_id: self.local_participant_id.clone(),
                payload_json,
            });
        }
    }

    pub fn snapshot(&mut self) -> Option<SessionSnapshot> {
        if let Some(sid) = self.active_session_id {
            let session = self.sessions.get(&sid)?;
            return Some(SessionSnapshot {
                session_id: session.id,
                invite_code: session.invite.code.clone(),
                expires_at: session.invite.expires_at,
                state: session.lifecycle.state(),
                local_role: self.local_role,
                participants: session.participants.list(),
                permissions: session.permissions.clone(),
                pending_join: session.pending_join.clone(),
                pending_control_request: self.pending_control_request.clone(),
                connection_quality: self.metrics.quality,
                fps: self.metrics.fps,
                chat: self.chat.list().to_vec(),
                annotations: self.annotations.active(),
                timeline: self.timeline.entries().to_vec(),
                transfers: self.transfer_queue.list(),
            });
        }

        if let Some(helper) = &self.helper_session {
            return Some(SessionSnapshot {
                session_id: helper.session_id,
                invite_code: helper.invite_code.clone(),
                expires_at: helper.expires_at,
                state: helper.state,
                local_role: ParticipantRole::Helper,
                participants: helper.participants.clone(),
                permissions: helper.permissions.clone(),
                pending_join: None,
                pending_control_request: None,
                connection_quality: self.metrics.quality,
                fps: self.metrics.fps,
                chat: self.chat.list().to_vec(),
                annotations: self.annotations.active(),
                timeline: self.timeline.entries().to_vec(),
                transfers: self.transfer_queue.list(),
            });
        }

        None
    }

    pub fn recent_summaries(&self) -> Vec<SessionSummary> {
        self.sessions.recent_summaries().to_vec()
    }
}

pub struct AppState {
    pub inner: Arc<Mutex<AppInner>>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            inner: Arc::new(Mutex::new(AppInner::default())),
        }
    }
}
