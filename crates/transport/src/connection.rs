use chrono::{DateTime, Utc};
use relaynest_shared::ConnectionQuality;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ConnectionStatus {
    Disconnected,
    Connecting,
    Connected,
    Reconnecting,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectionMetrics {
    pub status: ConnectionStatus,
    pub quality: ConnectionQuality,
    pub rtt_ms: Option<u32>,
    pub fps: f32,
    pub last_heartbeat: Option<DateTime<Utc>>,
}

impl Default for ConnectionMetrics {
    fn default() -> Self {
        Self {
            status: ConnectionStatus::Disconnected,
            quality: ConnectionQuality::Disconnected,
            rtt_ms: None,
            fps: 0.0,
            last_heartbeat: None,
        }
    }
}

impl ConnectionMetrics {
    pub fn update_rtt(&mut self, rtt_ms: u32) {
        self.rtt_ms = Some(rtt_ms);
        self.last_heartbeat = Some(Utc::now());
        self.status = ConnectionStatus::Connected;
        self.quality = match rtt_ms {
            0..=40 => ConnectionQuality::Excellent,
            41..=100 => ConnectionQuality::Good,
            101..=220 => ConnectionQuality::Fair,
            _ => ConnectionQuality::Poor,
        };
    }
}
