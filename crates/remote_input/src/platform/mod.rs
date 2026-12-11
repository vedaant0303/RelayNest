#[cfg(target_os = "windows")]
pub mod windows;
#[cfg(target_os = "linux")]
pub mod linux;
#[cfg(target_os = "macos")]
pub mod macos;

use crate::input_event::{validate_input_command, InputDispatcher};
use relaynest_shared::{InputCommand, Result};

/// Platform-native OS input dispatcher.
#[derive(Debug, Default)]
pub struct OsInputDispatcher;

impl InputDispatcher for OsInputDispatcher {
    fn dispatch(&self, command: &InputCommand) -> Result<()> {
        validate_input_command(command)?;
        #[cfg(target_os = "windows")]
        {
            windows::dispatch(command)
        }
        #[cfg(target_os = "linux")]
        {
            linux::dispatch(command)
        }
        #[cfg(target_os = "macos")]
        {
            macos::dispatch(command)
        }
    }
}
