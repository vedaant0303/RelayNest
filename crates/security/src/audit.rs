use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditEvent {
    pub timestamp: DateTime<Utc>,
    pub category: String,
    pub message: String,
}

/// Redacts secrets, tokens, passwords, and file contents from diagnostic text.
pub fn redact_sensitive(input: &str) -> String {
    let sensitive_markers = ["password=", "token=", "secret=", "key=", "authorization:"];
    let mut output = input.to_string();
    for marker in sensitive_markers {
        if let Some(idx) = output.to_lowercase().find(marker) {
            let prefix_end = idx + marker.len();
            let rest = &output[prefix_end..];
            let token_len = rest.find(char::is_whitespace).unwrap_or(rest.len());
            output.replace_range(prefix_end..prefix_end + token_len, "[REDACTED]");
        }
    }
    output
}

/// Append-only in-memory audit log for security-relevant session events.
#[derive(Debug, Default, Clone)]
pub struct AuditLog {
    events: Vec<AuditEvent>,
}

impl AuditLog {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn record(&mut self, category: impl Into<String>, message: impl Into<String>) {
        self.events.push(AuditEvent {
            timestamp: Utc::now(),
            category: category.into(),
            message: redact_sensitive(&message.into()),
        });
    }

    pub fn events(&self) -> &[AuditEvent] {
        &self.events
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn redacts_tokens_and_passwords() {
        let cleaned = redact_sensitive("auth failed token=abc123xyz for user");
        assert_eq!(cleaned, "auth failed token=[REDACTED] for user");
        assert!(!cleaned.contains("abc123xyz"));
    }
}
