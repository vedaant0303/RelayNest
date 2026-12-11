use crate::frame::RawFrame;
use crate::monitor::MonitorInfo;
use crate::platform::synthetic_preview_frame;
use relaynest_shared::Result;

pub fn list_monitors() -> Vec<MonitorInfo> {
    vec![MonitorInfo {
        id: "monitor-1".to_string(),
        name: "Built-in Retina Display".to_string(),
        width: 1440,
        height: 900,
        x: 0,
        y: 0,
        is_primary: true,
    }]
}

pub fn capture_monitor(monitor_id: &str) -> Result<RawFrame> {
    let monitor = list_monitors()
        .into_iter()
        .find(|m| m.id == monitor_id)
        .unwrap_or(MonitorInfo {
            id: monitor_id.to_string(),
            name: "Display 1".to_string(),
            width: 1440,
            height: 900,
            x: 0,
            y: 0,
            is_primary: true,
        });
    Ok(synthetic_preview_frame(&monitor))
}
