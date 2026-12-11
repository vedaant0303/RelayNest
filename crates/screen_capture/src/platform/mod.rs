#[cfg(target_os = "windows")]
mod windows;
#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "macos")]
mod macos;

use crate::frame::RawFrame;
use crate::monitor::MonitorInfo;
use chrono::Utc;
use relaynest_shared::Result;

pub fn list_monitors() -> Vec<MonitorInfo> {
    #[cfg(target_os = "windows")]
    {
        windows::list_monitors()
    }
    #[cfg(target_os = "linux")]
    {
        linux::list_monitors()
    }
    #[cfg(target_os = "macos")]
    {
        macos::list_monitors()
    }
}

pub fn capture_monitor(monitor_id: &str) -> Result<RawFrame> {
    #[cfg(target_os = "windows")]
    {
        windows::capture_monitor(monitor_id)
    }
    #[cfg(target_os = "linux")]
    {
        linux::capture_monitor(monitor_id)
    }
    #[cfg(target_os = "macos")]
    {
        macos::capture_monitor(monitor_id)
    }
}

/// Generates a clean deterministic preview frame when native OS capture is unavailable.
pub(crate) fn synthetic_preview_frame(monitor: &MonitorInfo) -> RawFrame {
    let width = monitor.width.min(960).max(320);
    let height = monitor.height.min(540).max(180);
    let mut rgba = vec![0u8; (width * height * 4) as usize];

    for y in 0..height {
        for x in 0..width {
            let idx = ((y * width + x) * 4) as usize;
            let checker = ((x / 32) + (y / 32)) % 2 == 0;
            let base = if checker { 24u8 } else { 30u8 };
            rgba[idx] = base;
            rgba[idx + 1] = base + 8;
            rgba[idx + 2] = base + 18;
            rgba[idx + 3] = 255;
        }
    }

    RawFrame {
        monitor_id: monitor.id.clone(),
        width,
        height,
        rgba,
        timestamp_ms: Utc::now().timestamp_millis(),
    }
}
