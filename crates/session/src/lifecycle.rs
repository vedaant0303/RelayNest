use relaynest_shared::{RelayNestError, Result, SessionState};

#[derive(Debug, Clone)]
pub struct SessionLifecycle {
    state: SessionState,
}

impl Default for SessionLifecycle {
    fn default() -> Self {
        Self::new()
    }
}

impl SessionLifecycle {
    pub fn new() -> Self {
        Self {
            state: SessionState::Created,
        }
    }

    pub fn state(&self) -> SessionState {
        self.state
    }

    pub fn transition(&mut self, next: SessionState) -> Result<()> {
        let allowed = matches!(
            (self.state, next),
            (SessionState::Created, SessionState::WaitingForApproval)
                | (SessionState::Created, SessionState::Ended)
                | (SessionState::Created, SessionState::Expired)
                | (SessionState::WaitingForApproval, SessionState::Active)
                | (SessionState::WaitingForApproval, SessionState::Created)
                | (SessionState::WaitingForApproval, SessionState::Ended)
                | (SessionState::WaitingForApproval, SessionState::Expired)
                | (SessionState::Active, SessionState::Ended)
        );

        if !allowed {
            return Err(RelayNestError::InvalidSessionState(format!(
                "cannot transition from {:?} to {:?}",
                self.state, next
            )));
        }

        self.state = next;
        Ok(())
    }
}
