use chrono::Utc;
use relaynest_shared::{Participant, ParticipantRole, RelayNestError, Result};
use std::collections::HashMap;

#[derive(Debug, Default, Clone)]
pub struct ParticipantRegistry {
    participants: HashMap<String, Participant>,
}

impl ParticipantRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn add(
        &mut self,
        id: impl Into<String>,
        display_name: impl Into<String>,
        role: ParticipantRole,
    ) -> Result<Participant> {
        let id = id.into();
        let name = display_name.into().trim().to_string();
        if name.is_empty() {
            return Err(RelayNestError::ValidationError(
                "participant display name cannot be empty".to_string(),
            ));
        }

        let participant = Participant {
            id: id.clone(),
            display_name: name,
            role,
            joined_at: Utc::now(),
            connected: true,
        };
        self.participants.insert(id, participant.clone());
        Ok(participant)
    }

    pub fn get(&self, id: &str) -> Option<&Participant> {
        self.participants.get(id)
    }

    pub fn set_connected(&mut self, id: &str, connected: bool) {
        if let Some(p) = self.participants.get_mut(id) {
            p.connected = connected;
        }
    }

    pub fn list(&self) -> Vec<Participant> {
        let mut items: Vec<_> = self.participants.values().cloned().collect();
        items.sort_by_key(|p| p.joined_at);
        items
    }
}
