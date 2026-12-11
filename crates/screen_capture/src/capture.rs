use crate::frame::{encode_jpeg, EncodedFrame, RawFrame};
use crate::monitor::MonitorInfo;
use crate::platform;
use relaynest_shared::{PermissionSet, RelayNestError, Result};

#[derive(Debug, Clone)]
pub struct CaptureConfig {
    pub monitor_id: String,
    pub jpeg_quality: u8,
    pub target_fps: u32,
}

impl Default for CaptureConfig {
    fn default() -> Self {
        Self {
            monitor_id: "monitor-1".to_string(),
            jpeg_quality: 75,
            target_fps: 15,
        }
    }
}

pub struct ScreenCapturer {
    config: CaptureConfig,
    sequence: u64,
}

impl ScreenCapturer {
    pub fn new(config: CaptureConfig) -> Self {
        Self { config, sequence: 0 }
    }

    pub fn list_monitors() -> Vec<MonitorInfo> {
        platform::list_monitors()
    }

    pub fn select_monitor(&mut self, monitor_id: impl Into<String>) -> Result<()> {
        let id = monitor_id.into();
        let monitors = Self::list_monitors();
        if !monitors.iter().any(|m| m.id == id) {
            return Err(RelayNestError::ScreenCaptureError(format!(
                "unknown monitor '{id}'"
            )));
        }
        self.config.monitor_id = id;
        Ok(())
    }

    /// Captures and encodes a frame ONLY when `permissions.screen_view` is enabled.
    pub fn capture_if_permitted(&mut self, permissions: &PermissionSet) -> Result<EncodedFrame> {
        if !permissions.screen_view {
            return Err(RelayNestError::PermissionDenied(
                "screen sharing is disabled".to_string(),
            ));
        }

        let raw = self.capture_raw()?;
        self.sequence += 1;
        encode_jpeg(&raw, self.sequence, self.config.jpeg_quality)
    }

    fn capture_raw(&self) -> Result<RawFrame> {
        platform::capture_monitor(&self.config.monitor_id)
    }
}
