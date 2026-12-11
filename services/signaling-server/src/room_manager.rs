use chrono::{DateTime, Duration, Utc};
use relaynest_shared::SessionId;
use relaynest_transport::SignalingWireMessage;
use std::collections::HashMap;
use tokio::sync::{mpsc, RwLock};

pub type PeerTx = mpsc::UnboundedSender<SignalingWireMessage>;

#[derive(Debug)]
#[allow(dead_code)]
pub struct RoomRecord {
    pub session_id: SessionId,
    pub invite_code: String,
    pub host_id: String,
    pub host_name: String,
    pub expires_at: DateTime<Utc>,
    pub peers: HashMap<String, PeerTx>,
}

#[derive(Debug, Default)]
pub struct RoomManager {
    rooms: RwLock<HashMap<String, RoomRecord>>,
}

impl RoomManager {
    pub fn new() -> Self {
        Self::default()
    }

    pub async fn create_room(
        &self,
        session_id: SessionId,
        invite_code: String,
        host_id: String,
        host_name: String,
        ttl_seconds: i64,
        peer_tx: Option<PeerTx>,
    ) {
        let mut peers = HashMap::new();
        if let Some(tx) = peer_tx {
            peers.insert(host_id.clone(), tx);
        }
        let record = RoomRecord {
            session_id,
            invite_code: invite_code.clone(),
            host_id,
            host_name,
            expires_at: Utc::now() + Duration::seconds(ttl_seconds.clamp(30, 86400)),
            peers,
        };
        self.rooms.write().await.insert(invite_code, record);
    }

    pub async fn join_room(
        &self,
        invite_code: &str,
        helper_id: String,
        helper_name: String,
        otp: Option<String>,
        peer_tx: Option<PeerTx>,
    ) -> Result<(), String> {
        let mut rooms = self.rooms.write().await;
        let room = rooms
            .get_mut(invite_code)
            .ok_or_else(|| "remote ID or invite code not found / offline".to_string())?;

        if Utc::now() >= room.expires_at {
            rooms.remove(invite_code);
            return Err("invite code has expired".to_string());
        }

        if let Some(tx) = peer_tx {
            room.peers.insert(helper_id.clone(), tx);
        }

        if let Some(host_tx) = room.peers.get(&room.host_id) {
            let _ = host_tx.send(SignalingWireMessage::JoinRoom {
                invite_code: invite_code.to_string(),
                helper_id,
                helper_name,
                otp,
            });
        }
        Ok(())
    }

    pub async fn online_relay_ids(&self, relay_ids: &[String]) -> Vec<String> {
        let now = Utc::now();
        let rooms = self.rooms.read().await;
        relay_ids
            .iter()
            .filter(|id| {
                let normalized = format!(
                    "ID-{}",
                    id.chars().filter(|c| c.is_ascii_alphanumeric()).collect::<String>()
                );
                rooms
                    .get(&normalized)
                    .map(|r| r.expires_at > now)
                    .unwrap_or(false)
            })
            .cloned()
            .collect()
    }

    pub async fn relay_payload(&self, invite_code: &str, sender_id: &str, payload_json: String) {
        let rooms = self.rooms.read().await;
        if let Some(room) = rooms.get(invite_code) {
            for (peer_id, tx) in &room.peers {
                if peer_id != sender_id {
                    let _ = tx.send(SignalingWireMessage::RelayPayload {
                        invite_code: invite_code.to_string(),
                        sender_id: sender_id.to_string(),
                        payload_json: payload_json.clone(),
                    });
                }
            }
        }
    }

    pub async fn close_room(&self, invite_code: &str, reason: Option<String>) {
        if let Some(room) = self.rooms.write().await.remove(invite_code) {
            for (_, tx) in room.peers {
                let _ = tx.send(SignalingWireMessage::CloseRoom {
                    invite_code: invite_code.to_string(),
                    reason: reason.clone(),
                });
            }
        }
    }

    pub async fn sweep_expired(&self) -> usize {
        let now = Utc::now();
        let mut rooms = self.rooms.write().await;
        let before = rooms.len();
        rooms.retain(|_, room| room.expires_at > now);
        before.saturating_sub(rooms.len())
    }

    pub async fn active_room_count(&self) -> usize {
        self.rooms.read().await.len()
    }
}
