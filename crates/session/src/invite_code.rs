use chrono::{DateTime, Duration, Utc};
use rand::Rng;
use relaynest_shared::{RelayNestError, Result};
use serde::{Deserialize, Serialize};

const ALPHABET: &[u8] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct InviteCode {
    pub code: String,
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub consumed: bool,
}

impl InviteCode {
    /// Generates a short-lived human-readable invite code (e.g. `RN-4829-K7MP`).
    pub fn generate(ttl_seconds: i64) -> Result<Self> {
        if ttl_seconds < 30 || ttl_seconds > 3600 {
            return Err(RelayNestError::ValidationError(
                "invite TTL must be between 30 and 3600 seconds".to_string(),
            ));
        }

        let mut rng = rand::thread_rng();
        let mut block = |len: usize| -> String {
            (0..len)
                .map(|_| {
                    let idx = rng.gen_range(0..ALPHABET.len());
                    ALPHABET[idx] as char
                })
                .collect()
        };

        let code = format!("RN-{}-{}", block(4), block(4));
        let now = Utc::now();
        Ok(Self {
            code,
            created_at: now,
            expires_at: now + Duration::seconds(ttl_seconds),
            consumed: false,
        })
    }

    pub fn is_valid_at(&self, now: DateTime<Utc>) -> bool {
        !self.consumed && now < self.expires_at
    }

    pub fn remaining_seconds(&self, now: DateTime<Utc>) -> i64 {
        (self.expires_at - now).num_seconds().max(0)
    }

    pub fn invalidate(&mut self) {
        self.consumed = true;
    }
}

pub fn normalize_invite_code(raw: &str) -> Result<String> {
    let cleaned = raw.trim().to_uppercase();
    if cleaned.len() < 6 || !cleaned.starts_with("RN-") {
        return Err(RelayNestError::InvalidInvite(
            "invite code must start with 'RN-'".to_string(),
        ));
    }
    Ok(cleaned)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invite_code_expires_and_invalidates() {
        let mut invite = InviteCode::generate(120).unwrap();
        assert!(invite.code.starts_with("RN-"));
        assert!(invite.is_valid_at(Utc::now()));
        assert!(!invite.is_valid_at(invite.expires_at + Duration::seconds(1)));

        invite.invalidate();
        assert!(!invite.is_valid_at(Utc::now()));
    }
}
