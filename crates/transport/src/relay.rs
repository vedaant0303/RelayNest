use base64::{engine::general_purpose::STANDARD, Engine as _};
use relaynest_security::SessionCipher;
use relaynest_shared::{Envelope, RelayNestError, Result};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EncryptedFrame {
    pub sequence: u64,
    pub ciphertext_b64: String,
}

/// Seals and opens protocol `Envelope` payloads using `SessionCipher` (ChaCha20-Poly1305).
pub struct RelayCodec;

impl RelayCodec {
    pub fn seal(cipher: &mut SessionCipher, envelope: &Envelope) -> Result<EncryptedFrame> {
        let json = serde_json::to_vec(envelope)
            .map_err(|e| RelayNestError::TransportError(format!("serialize envelope failed: {e}")))?;
        let (sequence, ciphertext) = cipher.encrypt(&json)?;
        Ok(EncryptedFrame {
            sequence,
            ciphertext_b64: STANDARD.encode(ciphertext),
        })
    }

    pub fn open(cipher: &mut SessionCipher, frame: &EncryptedFrame) -> Result<Envelope> {
        let ciphertext = STANDARD
            .decode(&frame.ciphertext_b64)
            .map_err(|e| RelayNestError::TransportError(format!("invalid frame base64: {e}")))?;
        let plaintext = cipher.decrypt(frame.sequence, &ciphertext)?;
        serde_json::from_slice(&plaintext)
            .map_err(|e| RelayNestError::TransportError(format!("decode envelope failed: {e}")))
    }
}
