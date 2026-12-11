# RelayNest — Security Model

## Threat Principles

RelayNest is explicitly **consent-first** and prohibits stealth access, silent persistence, or unapproved remote control.

## Controls

1. **Transport & Session Encryption**
   - Signaling and relay traffic run over authenticated sessions; peer payloads are encrypted end-to-end using **X25519** ephemeral Diffie-Hellman key exchange, **HKDF-SHA256** key derivation, and **ChaCha20-Poly1305** AEAD (`crates/security/src/encryption.rs`).
   - Nonces are strictly monotonic per directional stream to prevent replay/reuse.
2. **Short-Lived Invite Tokens**
   - Invite codes (`RN-XXXX-XXXX`) map to HMAC-SHA256 signed tokens with strict `issued_at`, `expires_at`, and single-use/session-bound validation (`crates/security/src/token.rs`).
   - Expired or ended sessions cannot be rejoined.
3. **Strict Channel Permission Gates**
   - `PermissionSet` separates `screen_view` from `remote_control` and `file_transfer`.
   - `crates/remote_input/src/permission_gate.rs` verifies `remote_control == true` and `screen_view == true` on every single input event before touching OS input APIs.
4. **File Transfer Validation**
   - `crates/file_transfer/src/validation.rs` strips directory components, rejects path traversal (`..`, drive/root prefixes, null bytes, control chars), enforces configurable max file size, and requires explicit receiver approval before creating destination files.
5. **Zero Server Content Storage & Redacted Logs**
   - The signaling server (`services/signaling-server`) only holds transient room routing metadata and never persists screen frames or file chunks.
   - `crates/security/src/audit.rs` redacts tokens, keys, passwords, and file contents from diagnostic events.
