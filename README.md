# RelayNest — Consent-First Remote Workspace

**RelayNest** is a Rust-powered, cross-platform remote workspace application built for temporary collaboration sessions, explicit user consent, and transparent remote assistance.

## Key Principles

- **Session-First Design:** Every connection begins as a temporary support room with a short-lived invite code (`RN-XXXX` or `RN-XXXX-XXXX`).
- **Visible Consent:** Screen viewing and keyboard/mouse control are strictly separated permissions. Remote control defaults to **OFF** and requires explicit host approval.
- **Easy Revocation:** The host can pause, revoke control, stop screen sharing, or end the session immediately at any time.
- **Guided Support Mode:** Helpers can place numbered pointers and temporary annotations on the shared screen without requesting or holding input control.
- **Reviewed File Transfers:** Every file transfer enters an explicit queue showing name, size, direction, and approval status before any bytes are written to disk.
- **Privacy by Default:** No stealth access, no unattended background persistence, and no server-side storage of screen frames or file contents.

## Workspace Layout

- `apps/desktop/` — Tauri 2 desktop application (Rust backend + React/TypeScript frontend)
- `crates/shared/` — Protocol messages, session models, permission flags, and typed errors
- `crates/session/` — Session lifecycle, invite codes, participant management, and state machine
- `crates/transport/` — WebSocket/relay transport, signaling client, and reconnection logic
- `crates/screen_capture/` — Monitor enumeration, frame encoding, and platform capture backends
- `crates/remote_input/` — Permission-gated remote input events and platform input dispatchers
- `crates/file_transfer/` — Chunked transfer queue, path/size validation, sender & receiver
- `crates/security/` — X25519 key exchange, ChaCha20-Poly1305 session encryption, HMAC invite tokens, and sanitized audit logs
- `crates/collaboration/` — Session chat, numbered pointers/annotations, and activity timeline
- `services/signaling-server/` — Axum WebSocket signaling and room-discovery service with automatic expiry
- `tests/` — Workspace integration tests (`session_tests`, `permission_tests`, `transfer_tests`, `connection_tests`)
- `docs/` — Architecture, session flow, security model, and UI guidelines

## Quick Start

### 1. Run all Rust tests
```powershell
cargo test --workspace
```

### 2. Start the signaling server
```powershell
cargo run -p relaynest-signaling-server
```

### 3. Run the desktop application in development
```powershell
./scripts/dev.ps1
```
Or on macOS/Linux:
```bash
./scripts/dev.sh
```
