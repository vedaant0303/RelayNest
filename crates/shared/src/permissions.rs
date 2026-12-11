use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Individual permissions that can be granted or revoked independently.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PermissionKind {
    ScreenView,
    RemoteControl,
    FileTransfer,
    Annotations,
}

/// Consent-first permissions state for a session.
/// Remote control always defaults to `false` until explicitly granted by the host.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PermissionSet {
    pub screen_view: bool,
    pub remote_control: bool,
    pub file_transfer: bool,
    pub annotations: bool,
    pub control_paused: bool,
    pub last_updated: DateTime<Utc>,
}

impl Default for PermissionSet {
    fn default() -> Self {
        Self {
            screen_view: false,
            remote_control: false,
            file_transfer: true,
            annotations: true,
            control_paused: false,
            last_updated: Utc::now(),
        }
    }
}

impl PermissionSet {
    /// Returns true only when remote control is explicitly enabled and not paused,
    /// and screen viewing is active so the helper never acts blindly.
    pub fn can_inject_input(&self) -> bool {
        self.screen_view && self.remote_control && !self.control_paused
    }

    /// Immediately revokes remote control and marks control as paused=false.
    pub fn revoke_control(&mut self) {
        self.remote_control = false;
        self.control_paused = false;
        self.last_updated = Utc::now();
    }

    /// Stops screen sharing and automatically revokes remote control as a safety invariant.
    pub fn stop_sharing(&mut self) {
        self.screen_view = false;
        self.remote_control = false;
        self.control_paused = false;
        self.last_updated = Utc::now();
    }

    /// Applies a single permission toggle with safety invariants enforced.
    pub fn set_permission(&mut self, kind: PermissionKind, enabled: bool) {
        match kind {
            PermissionKind::ScreenView => {
                self.screen_view = enabled;
                if !enabled {
                    // Never allow blind remote control when screen sharing is off.
                    self.remote_control = false;
                    self.control_paused = false;
                }
            }
            PermissionKind::RemoteControl => {
                self.remote_control = enabled && self.screen_view;
                if !enabled {
                    self.control_paused = false;
                }
            }
            PermissionKind::FileTransfer => self.file_transfer = enabled,
            PermissionKind::Annotations => self.annotations = enabled,
        }
        self.last_updated = Utc::now();
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PermissionUpdate {
    pub kind: PermissionKind,
    pub enabled: bool,
    pub actor_id: String,
    pub reason: Option<String>,
    pub timestamp: DateTime<Utc>,
}
