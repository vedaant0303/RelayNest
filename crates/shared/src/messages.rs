use crate::permissions::{PermissionKind, PermissionSet};
use crate::session::{ParticipantRole, SessionId};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Envelope {
    pub message_id: Uuid,
    pub session_id: SessionId,
    pub sender_id: String,
    pub sent_at: DateTime<Utc>,
    pub payload: ProtocolMessage,
}

impl Envelope {
    pub fn new(session_id: SessionId, sender_id: impl Into<String>, payload: ProtocolMessage) -> Self {
        Self {
            message_id: Uuid::new_v4(),
            session_id,
            sender_id: sender_id.into(),
            sent_at: Utc::now(),
            payload,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "data", rename_all = "snake_case")]
pub enum ProtocolMessage {
    JoinRequest {
        helper_id: String,
        helper_name: String,
        invite_code: String,
        ephemeral_public_key: String,
    },
    JoinDecision {
        accepted: bool,
        host_id: String,
        host_name: String,
        reason: Option<String>,
        ephemeral_public_key: Option<String>,
    },
    PermissionState(PermissionSet),
    ControlRequest(ControlRequestPayload),
    ControlDecision {
        granted: bool,
        reason: Option<String>,
    },
    PermissionRevoked {
        kind: PermissionKind,
        by_role: ParticipantRole,
    },
    ScreenFrame {
        header: ScreenFrameHeader,
        encoded_bytes_b64: String,
    },
    SelectMonitor {
        monitor_id: String,
    },
    Input(InputCommand),
    FileOffer(FileTransferOffer),
    FileDecision(FileTransferDecision),
    FileChunk {
        transfer_id: String,
        chunk_index: u64,
        total_chunks: u64,
        data_b64: String,
    },
    FileCancel {
        transfer_id: String,
        reason: Option<String>,
    },
    Chat(ChatPayload),
    Annotation(AnnotationPayload),
    ClearAnnotations,
    SessionEnded {
        ended_by: String,
        reason: Option<String>,
    },
    Heartbeat {
        rtt_ms: Option<u32>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ControlRequestPayload {
    pub requester_id: String,
    pub requester_name: String,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScreenFrameHeader {
    pub monitor_id: String,
    pub sequence: u64,
    pub width: u32,
    pub height: u32,
    pub format: String,
    pub timestamp_ms: i64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum InputCommand {
    MouseMove { x_norm: f64, y_norm: f64 },
    MouseButton { button: String, pressed: bool },
    MouseScroll { delta_x: i32, delta_y: i32 },
    KeyPress { key: String, pressed: bool },
    TextInput { text: String },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileTransferOffer {
    pub transfer_id: String,
    pub file_name: String,
    pub size_bytes: u64,
    pub sha256_hex: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileTransferDecision {
    pub transfer_id: String,
    pub accepted: bool,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatPayload {
    pub message_id: String,
    pub sender_id: String,
    pub sender_name: String,
    pub sender_role: ParticipantRole,
    pub text: String,
    pub sent_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AnnotationKind {
    NumberedPointer,
    HighlightBox,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnnotationPayload {
    pub id: String,
    pub number: u32,
    pub kind: AnnotationKind,
    pub author_id: String,
    pub author_name: String,
    pub x_norm: f64,
    pub y_norm: f64,
    pub width_norm: Option<f64>,
    pub height_norm: Option<f64>,
    pub label: Option<String>,
    pub expires_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TimelineEventKind {
    SessionCreated,
    JoinRequested,
    JoinAccepted,
    JoinRejected,
    SharingStarted,
    SharingStopped,
    ControlRequested,
    ControlGranted,
    ControlPaused,
    ControlRevoked,
    FileOffered,
    FileApproved,
    FileRejected,
    FileCompleted,
    FileCancelled,
    AnnotationPlaced,
    ChatSent,
    SessionEnded,
}
