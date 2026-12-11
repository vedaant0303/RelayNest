use crate::state::AppState;
use relaynest_screen_capture::{MonitorInfo, ScreenCapturer};
use relaynest_shared::{InputCommand, ParticipantRole, ProtocolMessage, ScreenFrameHeader};
use serde::Serialize;
use tauri::State;

#[derive(Debug, Clone, Serialize)]
pub struct CapturedFrameDto {
    pub header: ScreenFrameHeader,
    pub data_url: String,
}

#[tauri::command]
pub fn list_monitors() -> Vec<MonitorInfo> {
    ScreenCapturer::list_monitors()
}

#[tauri::command]
pub fn select_monitor(state: State<'_, AppState>, monitor_id: String) -> Result<(), String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;
    if inner.local_role == ParticipantRole::Helper {
        inner.send_protocol_message(ProtocolMessage::SelectMonitor { monitor_id });
        return Ok(());
    }
    inner
        .capturer
        .select_monitor(monitor_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn capture_screen_frame(state: State<'_, AppState>) -> Result<CapturedFrameDto, String> {
    let mut inner = state.inner.lock().map_err(|e| e.to_string())?;

    if inner.local_role == ParticipantRole::Helper {
        let helper = inner
            .helper_session
            .as_ref()
            .ok_or_else(|| "no active helper session".to_string())?;
        if !helper.permissions.screen_view {
            return Err("screen sharing is disabled by host".to_string());
        }
        let remote = inner
            .latest_remote_frame
            .as_ref()
            .ok_or_else(|| "waiting for host screen frame".to_string())?;
        return Ok(CapturedFrameDto {
            header: remote.header.clone(),
            data_url: remote.data_url.clone(),
        });
    }

    if let Some(remote) = &inner.latest_remote_frame {
        return Ok(CapturedFrameDto {
            header: remote.header.clone(),
            data_url: remote.data_url.clone(),
        });
    }

    let sid = inner
        .active_session_id
        .ok_or_else(|| "no active session".to_string())?;
    let permissions = inner
        .sessions
        .get(&sid)
        .ok_or_else(|| "session not found".to_string())?
        .permissions
        .clone();

    let frame = inner
        .capturer
        .capture_if_permitted(&permissions)
        .map_err(|e| e.to_string())?;
    let b64 = frame.to_base64();
    Ok(CapturedFrameDto {
        header: frame.header,
        data_url: format!("data:image/jpeg;base64,{b64}"),
    })
}

#[tauri::command]
pub fn dispatch_remote_input(
    state: State<'_, AppState>,
    command: InputCommand,
) -> Result<(), String> {
    let inner = state.inner.lock().map_err(|e| e.to_string())?;
    if inner.local_role == ParticipantRole::Helper {
        let helper = inner
            .helper_session
            .as_ref()
            .ok_or_else(|| "no active helper session".to_string())?;
        if !helper.permissions.can_inject_input() {
            return Err("remote control is not enabled".to_string());
        }
        inner.send_protocol_message(ProtocolMessage::Input(command));
        return Ok(());
    }

    let sid = inner
        .active_session_id
        .ok_or_else(|| "no active session".to_string())?;
    let permissions = &inner
        .sessions
        .get(&sid)
        .ok_or_else(|| "session not found".to_string())?
        .permissions;

    inner
        .input_gate
        .handle_input(permissions, &command)
        .map_err(|e| e.to_string())
}
