use crate::input_event::{validate_input_command, InputDispatcher};
use relaynest_shared::{InputCommand, PermissionSet, RelayNestError, Result};

/// Strictly enforces RelayNest's consent-first rule:
/// No input command is ever forwarded unless `screen_view` and `remote_control`
/// are both enabled and control is not paused.
pub struct PermissionGate<D: InputDispatcher> {
    dispatcher: D,
}

impl<D: InputDispatcher> PermissionGate<D> {
    pub fn new(dispatcher: D) -> Self {
        Self { dispatcher }
    }

    pub fn dispatcher(&self) -> &D {
        &self.dispatcher
    }

    pub fn handle_input(&self, permissions: &PermissionSet, command: &InputCommand) -> Result<()> {
        if !permissions.screen_view {
            return Err(RelayNestError::PermissionDenied(
                "screen sharing must be active for remote input".to_string(),
            ));
        }
        if !permissions.remote_control {
            return Err(RelayNestError::PermissionDenied(
                "remote control has not been granted by the host".to_string(),
            ));
        }
        if permissions.control_paused {
            return Err(RelayNestError::PermissionDenied(
                "remote control is currently paused by the host".to_string(),
            ));
        }

        validate_input_command(command)?;
        self.dispatcher.dispatch(command)
    }
}
