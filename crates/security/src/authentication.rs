use chrono::{DateTime, Utc};
use relaynest_shared::{RelayNestError, Result};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ParticipantCredentials {
    pub participant_id: String,
    pub display_name: String,
    pub public_key_b64: String,
    pub fingerprint: String,
    pub created_at: DateTime<Utc>,
}

impl ParticipantCredentials {
    pub fn new(display_name: impl Into<String>, public_key_b64: impl Into<String>) -> Result<Self> {
        let name = display_name.into().trim().to_string();
        if name.is_empty() || name.len() > 64 {
            return Err(RelayNestError::ValidationError(
                "display name must be 1..=64 characters".to_string(),
            ));
        }

        let pk = public_key_b64.into();
        let mut hasher = Sha256::new();
        hasher.update(pk.as_bytes());
        let digest = hasher.finalize();
        let fingerprint = digest[..6]
            .iter()
            .map(|b| format!("{b:02X}"))
            .collect::<Vec<_>>()
            .join(":");

        Ok(Self {
            participant_id: Uuid::new_v4().to_string(),
            display_name: name,
            public_key_b64: pk,
            fingerprint,
            created_at: Utc::now(),
        })
    }
}

/// Validates that a participant's presented public key matches the claimed fingerprint.
pub fn verify_participant_identity(public_key_b64: &str, expected_fingerprint: &str) -> Result<()> {
    let mut hasher = Sha256::new();
    hasher.update(public_key_b64.as_bytes());
    let digest = hasher.finalize();
    let actual = digest[..6]
        .iter()
        .map(|b| format!("{b:02X}"))
        .collect::<Vec<_>>()
        .join(":");

    if actual != expected_fingerprint {
        return Err(RelayNestError::AuthenticationFailed(
            "participant public key fingerprint mismatch".to_string(),
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fingerprint_verification_works() {
        let creds = ParticipantCredentials::new("Alex", "test_pk_b64").unwrap();
        assert!(verify_participant_identity("test_pk_b64", &creds.fingerprint).is_ok());
        assert!(verify_participant_identity("wrong_pk", &creds.fingerprint).is_err());
    }
}
