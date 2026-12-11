use relaynest_shared::{InputCommand, RelayNestError, Result};

pub trait InputDispatcher: Send + Sync {
    fn dispatch(&self, command: &InputCommand) -> Result<()>;
}

/// Safe dispatcher used in tests and dry-run environments; records count without touching OS input.
#[derive(Debug, Default)]
pub struct NoopInputDispatcher {
    pub dispatched: std::sync::atomic::AtomicU64,
}

impl NoopInputDispatcher {
    pub fn count(&self) -> u64 {
        self.dispatched.load(std::sync::atomic::Ordering::Relaxed)
    }
}

impl InputDispatcher for NoopInputDispatcher {
    fn dispatch(&self, command: &InputCommand) -> Result<()> {
        validate_input_command(command)?;
        self.dispatched
            .fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        Ok(())
    }
}

pub fn validate_input_command(command: &InputCommand) -> Result<()> {
    match command {
        InputCommand::MouseMove { x_norm, y_norm } => {
            if !(0.0..=1.0).contains(x_norm) || !(0.0..=1.0).contains(y_norm) {
                return Err(RelayNestError::ValidationError(
                    "normalized mouse coordinates must be in 0.0..=1.0".to_string(),
                ));
            }
        }
        InputCommand::TextInput { text } => {
            if text.len() > 256 {
                return Err(RelayNestError::ValidationError(
                    "text input batch exceeds 256 bytes".to_string(),
                ));
            }
        }
        _ => {}
    }
    Ok(())
}
