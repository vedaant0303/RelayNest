use base64::{engine::general_purpose::STANDARD, Engine as _};
use chacha20poly1305::{
    aead::{Aead, KeyInit},
    ChaCha20Poly1305, Key, Nonce,
};
use hkdf::Hkdf;
use rand::rngs::OsRng;
use relaynest_shared::{RelayNestError, Result};
use sha2::Sha256;
use x25519_dalek::{PublicKey, StaticSecret};
use zeroize::{Zeroize, ZeroizeOnDrop};

/// Ephemeral X25519 key pair for a single support session.
pub struct KeyExchangePair {
    secret: StaticSecret,
    public: PublicKey,
}

impl KeyExchangePair {
    pub fn generate() -> Self {
        let secret = StaticSecret::random_from_rng(OsRng);
        let public = PublicKey::from(&secret);
        Self { secret, public }
    }

    pub fn public_key_b64(&self) -> String {
        STANDARD.encode(self.public.as_bytes())
    }

    /// Derives a symmetric ChaCha20-Poly1305 session cipher bound to `session_context`.
    pub fn derive_cipher(self, peer_public_b64: &str, session_context: &[u8]) -> Result<SessionCipher> {
        let decoded = STANDARD
            .decode(peer_public_b64)
            .map_err(|e| RelayNestError::CryptoError(format!("invalid peer public key base64: {e}")))?;
        let key_bytes: [u8; 32] = decoded
            .try_into()
            .map_err(|_| RelayNestError::CryptoError("peer public key must be 32 bytes".to_string()))?;
        let peer_pub = PublicKey::from(key_bytes);
        let shared_secret = self.secret.diffie_hellman(&peer_pub);

        let hkdf = Hkdf::<Sha256>::new(Some(b"RelayNest-E2EE-v1"), shared_secret.as_bytes());
        let mut okm = [0u8; 32];
        hkdf.expand(session_context, &mut okm)
            .map_err(|e| RelayNestError::CryptoError(format!("hkdf expand failed: {e}")))?;

        let cipher = SessionCipher::from_key_bytes(okm);
        okm.zeroize();
        Ok(cipher)
    }
}

/// Authenticated ChaCha20-Poly1305 session cipher with monotonic nonce counters.
#[derive(Zeroize, ZeroizeOnDrop)]
pub struct SessionCipher {
    key_bytes: [u8; 32],
    send_counter: u64,
    recv_highest_counter: Option<u64>,
}

impl SessionCipher {
    pub fn from_key_bytes(key_bytes: [u8; 32]) -> Self {
        Self {
            key_bytes,
            send_counter: 0,
            recv_highest_counter: None,
        }
    }

    fn nonce_from_counter(counter: u64) -> [u8; 12] {
        let mut nonce = [0u8; 12];
        nonce[4..12].copy_from_slice(&counter.to_be_bytes());
        nonce
    }

    /// Encrypts plaintext, returning `(counter, ciphertext)`.
    pub fn encrypt(&mut self, plaintext: &[u8]) -> Result<(u64, Vec<u8>)> {
        let counter = self.send_counter;
        self.send_counter = self
            .send_counter
            .checked_add(1)
            .ok_or_else(|| RelayNestError::CryptoError("nonce counter exhausted".to_string()))?;

        let cipher = ChaCha20Poly1305::new(Key::from_slice(&self.key_bytes));
        let nonce_bytes = Self::nonce_from_counter(counter);
        let ciphertext = cipher
            .encrypt(Nonce::from_slice(&nonce_bytes), plaintext)
            .map_err(|e| RelayNestError::CryptoError(format!("encryption failed: {e}")))?;
        Ok((counter, ciphertext))
    }

    /// Decrypts ciphertext while enforcing strictly increasing counters to prevent replay.
    pub fn decrypt(&mut self, counter: u64, ciphertext: &[u8]) -> Result<Vec<u8>> {
        if let Some(highest) = self.recv_highest_counter {
            if counter <= highest {
                return Err(RelayNestError::CryptoError(
                    "replayed or out-of-order nonce counter rejected".to_string(),
                ));
            }
        }

        let cipher = ChaCha20Poly1305::new(Key::from_slice(&self.key_bytes));
        let nonce_bytes = Self::nonce_from_counter(counter);
        let plaintext = cipher
            .decrypt(Nonce::from_slice(&nonce_bytes), ciphertext)
            .map_err(|e| RelayNestError::CryptoError(format!("decryption failed: {e}")))?;

        self.recv_highest_counter = Some(counter);
        Ok(plaintext)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn key_exchange_and_aead_roundtrip() {
        let alice = KeyExchangePair::generate();
        let bob = KeyExchangePair::generate();
        let alice_pk = alice.public_key_b64();
        let bob_pk = bob.public_key_b64();

        let mut alice_cipher = alice.derive_cipher(&bob_pk, b"session-123").unwrap();
        let mut bob_cipher = bob.derive_cipher(&alice_pk, b"session-123").unwrap();

        let (seq, ct) = alice_cipher.encrypt(b"consent granted").unwrap();
        let pt = bob_cipher.decrypt(seq, &ct).unwrap();
        assert_eq!(pt, b"consent granted");

        // Replay must fail.
        assert!(bob_cipher.decrypt(seq, &ct).is_err());
    }
}
