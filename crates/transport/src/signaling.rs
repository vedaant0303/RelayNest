use futures_util::{SinkExt, StreamExt};
use relaynest_shared::{RelayNestError, Result, SessionId};
use serde::{Deserialize, Serialize};
use tokio_tungstenite::{connect_async, tungstenite::Message};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "data", rename_all = "snake_case")]
pub enum SignalingWireMessage {
    CreateRoom {
        session_id: SessionId,
        invite_code: String,
        host_id: String,
        host_name: String,
        ttl_seconds: i64,
    },
    RoomCreated {
        session_id: SessionId,
        invite_code: String,
    },
    JoinRoom {
        invite_code: String,
        helper_id: String,
        helper_name: String,
        #[serde(default)]
        otp: Option<String>,
    },
    CheckPeers {
        relay_ids: Vec<String>,
    },
    PeerStatuses {
        online_ids: Vec<String>,
    },
    RelayPayload {
        invite_code: String,
        sender_id: String,
        payload_json: String,
    },
    CloseRoom {
        invite_code: String,
        reason: Option<String>,
    },
    Error {
        message: String,
    },
}

pub struct SignalingClient {
    server_url: String,
}

impl SignalingClient {
    pub fn new(server_url: impl Into<String>) -> Self {
        Self {
            server_url: server_url.into(),
        }
    }

    pub fn server_url(&self) -> &str {
        &self.server_url
    }

    /// Sends one signaling message and awaits a single reply (useful for room creation & health checks).
    pub async fn request_once(&self, msg: &SignalingWireMessage) -> Result<SignalingWireMessage> {
        let (mut ws, _) = connect_async(&self.server_url)
            .await
            .map_err(|e| RelayNestError::TransportError(format!("signaling connect failed: {e}")))?;

        let raw = serde_json::to_string(msg)
            .map_err(|e| RelayNestError::TransportError(format!("serialize failed: {e}")))?;
        ws.send(Message::Text(raw.into()))
            .await
            .map_err(|e| RelayNestError::TransportError(format!("signaling send failed: {e}")))?;

        while let Some(frame) = ws.next().await {
            let frame = frame
                .map_err(|e| RelayNestError::TransportError(format!("signaling recv failed: {e}")))?;
            if let Message::Text(text) = frame {
                let parsed: SignalingWireMessage = serde_json::from_str(&text)
                    .map_err(|e| RelayNestError::TransportError(format!("invalid reply: {e}")))?;
                return Ok(parsed);
            }
        }

        Err(RelayNestError::TransportError(
            "signaling server closed connection without reply".to_string(),
        ))
    }
}
