use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use chrono::{DateTime, Duration, Utc};
use hmac::{Hmac, Mac};
use rand::RngCore;
use relaynest_shared::{RelayNestError, Result, SessionId};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use zeroize::Zeroize;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct InviteTokenClaims {
    pub session_id: SessionId,
    pub invite_code: String,
    pub issued_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
}

/// Issues and verifies short-lived HMAC-SHA256 invite tokens.
pub struct TokenAuthority {
    secret: [u8; 32],
}

impl Drop for TokenAuthority {
    fn drop(&mut self) {
        self.secret.zeroize();
    }
}

impl TokenAuthority {
    pub fn new_ephemeral() -> Self {
        let mut secret = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut secret);
        Self { secret }
    }

    pub fn from_secret(secret: [u8; 32]) -> Self {
        Self { secret }
    }

    pub fn issue_invite_token(
        &self,
        session_id: SessionId,
        invite_code: &str,
        ttl_seconds: i64,
    ) -> Result<(String, InviteTokenClaims)> {
        if ttl_seconds <= 0 || ttl_seconds > 3600 {
            return Err(RelayNestError::ValidationError(
                "invite TTL must be between 1 and 3600 seconds".to_string(),
            ));
        }

        let now = Utc::now();
        let claims = InviteTokenClaims {
            session_id,
            invite_code: invite_code.to_string(),
            issued_at: now,
            expires_at: now + Duration::seconds(ttl_seconds),
        };

        let payload = serde_json::to_vec(&claims)
            .map_err(|e| RelayNestError::CryptoError(format!("serialize claims failed: {e}")))?;
        let payload_b64 = URL_SAFE_NO_PAD.encode(&payload);

        let mut mac = HmacSha256::new_from_slice(&self.secret)
            .map_err(|e| RelayNestError::CryptoError(format!("hmac init failed: {e}")))?;
        mac.update(payload_b64.as_bytes());
        let sig_b64 = URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes());

        Ok((format!("{payload_b64}.{sig_b64}"), claims))
    }

    pub fn verify_invite_token(&self, token: &str, now: DateTime<Utc>) -> Result<InviteTokenClaims> {
        let parts: Vec<&str> = token.split('.').collect();
        if parts.len() != 2 {
            return Err(RelayNestError::InvalidInvite("malformed invite token".to_string()));
        }

        let mut mac = HmacSha256::new_from_slice(&self.secret)
            .map_err(|e| RelayNestError::CryptoError(format!("hmac init failed: {e}")))?;
        mac.update(parts[0].as_bytes());

        let sig = URL_SAFE_NO_PAD
            .decode(parts[1])
            .map_err(|_| RelayNestError::InvalidInvite("invalid token signature encoding".to_string()))?;

        mac.verify_slice(&sig)
            .map_err(|_| RelayNestError::InvalidInvite("invite token signature mismatch".to_string()))?;

        let claims_bytes = URL_SAFE_NO_PAD
            .decode(parts[0])
            .map_err(|_| RelayNestError::InvalidInvite("invalid token payload".to_string()))?;
        let claims: InviteTokenClaims = serde_json::from_slice(&claims_bytes)
            .map_err(|_| RelayNestError::InvalidInvite("corrupt token claims".to_string()))?;

        if now >= claims.expires_at {
            return Err(RelayNestError::InvalidInvite("invite token has expired".to_string()));
        }

        Ok(claims)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    #[test]
    fn token_issue_verify_and_expiry() {
        let auth = TokenAuthority::new_ephemeral();
        let sid = Uuid::new_v4();
        let (tok, claims) = auth.issue_invite_token(sid, "RN-4821-ABCD", 60).unwrap();

        let verified = auth.verify_invite_token(&tok, Utc::now()).unwrap();
        assert_eq!(verified.session_id, sid);
        assert_eq!(verified.invite_code, "RN-4821-ABCD");

        let expired = auth.verify_invite_token(&tok, claims.expires_at + Duration::seconds(1));
        assert!(expired.is_err());
    }
}
