use chrono::Utc;
use relaynest_shared::{ChatPayload, ParticipantRole, RelayNestError, Result};
use uuid::Uuid;

#[derive(Debug, Default, Clone)]
pub struct ChatHistory {
    messages: Vec<ChatPayload>,
    max_messages: usize,
}

impl ChatHistory {
    pub fn new(max_messages: usize) -> Self {
        Self {
            messages: Vec::new(),
            max_messages: max_messages.max(10),
        }
    }

    pub fn send(
        &mut self,
        sender_id: impl Into<String>,
        sender_name: impl Into<String>,
        sender_role: ParticipantRole,
        text: impl Into<String>,
    ) -> Result<ChatPayload> {
        let trimmed = text.into().trim().to_string();
        if trimmed.is_empty() || trimmed.len() > 2000 {
            return Err(RelayNestError::ValidationError(
                "chat message must be between 1 and 2000 characters".to_string(),
            ));
        }

        let msg = ChatPayload {
            message_id: Uuid::new_v4().to_string(),
            sender_id: sender_id.into(),
            sender_name: sender_name.into(),
            sender_role,
            text: trimmed,
            sent_at: Utc::now(),
        };

        if self.messages.len() >= self.max_messages {
            self.messages.remove(0);
        }
        self.messages.push(msg.clone());
        Ok(msg)
    }

    pub fn push_remote(&mut self, msg: ChatPayload) {
        if self.messages.len() >= self.max_messages {
            self.messages.remove(0);
        }
        self.messages.push(msg);
    }

    pub fn list(&self) -> &[ChatPayload] {
        &self.messages
    }
}
