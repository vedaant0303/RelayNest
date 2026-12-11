# RelayNest — Architecture

RelayNest uses a modular Cargo workspace separating protocol types, session logic, security primitives, media/input handling, transport, signaling, and the desktop UI.

```text
+-------------------------------------------------------------------+
|                     apps/desktop (Tauri 2)                        |
|   React/TS UI  <-- Tauri Commands / Events -->  AppState (Rust)   |
+-------------------------------------------------------------------+
         |              |             |              |
         v              v             v              v
  relaynest-session  screen_capture  remote_input  file_transfer
         |              |             |              |
         +--------------+-------------+--------------+
                        |
                        v
               relaynest-security  +  relaynest-collaboration
                        |
                        v
               relaynest-transport (WebSocket / Relay)
                        |
                        v
            services/signaling-server (Axum WS)
```

## Crate Responsibilities

- **`relaynest-shared`**: Wire protocol (`Envelope`, `ProtocolMessage`), session identifiers, permission state (`PermissionSet`), and structured errors (`RelayNestError`).
- **`relaynest-security`**: Ephemeral X25519 key agreement, HKDF-SHA256 key derivation, ChaCha20-Poly1305 AEAD message encryption, HMAC-SHA256 short-lived invite tokens, and redacted audit logging.
- **`relaynest-session`**: Room state machine (`WaitingForJoin`, `PendingApproval`, `Active`, `Ended`, `Expired`), invite code generation/expiry, and participant registry.
- **`relaynest-collaboration`**: Chat messages, expiring numbered pointers/annotations, and chronological activity timeline.
- **`relaynest-screen-capture`**: Monitor discovery, frame representation, JPEG/PNG encoding, and platform backends (Windows, Linux, macOS) with safe headless fallback for tests.
- **`relaynest-remote-input`**: `PermissionGate` enforcing explicit control approval before dispatching any mouse/keyboard event to platform backends.
- **`relaynest-file-transfer`**: Path traversal & size validation, chunked sender/receiver state machines, approval queue, and cancellation.
- **`relaynest-transport`**: Connection state, signaling client, encrypted relay framing, and exponential-backoff reconnection.
- **`relaynest-signaling-server`**: In-memory room registry, WebSocket relay/signaling endpoints, and automatic invite/room expiry sweeper.
