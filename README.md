<div align="center">
  <img src="apps/desktop/frontend/public/logo-mark.png" alt="RelayNest Logo" width="112" />

  # RelayNest

  **Consent-First Remote Workspace & Guided Support Platform**

  [![Rust](https://img.shields.io/badge/Rust-Workspace-orange?logo=rust)](Cargo.toml)
  [![Tauri 2](https://img.shields.io/badge/Tauri-2.0-24C8DB?logo=tauri)](apps/desktop/tauri.conf.json)
  [![React + TypeScript](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-61DAFB?logo=react)](apps/desktop/frontend/package.json)
  [![License: MIT](https://img.shields.io/badge/License-MIT-8b5cf6.svg)](LICENSE)

  *Invite someone into a temporary support room, share a screen with explicit consent, guide with pointers or a whiteboard, exchange reviewed files, and revoke access in one click.*

</div>

---

## Overview

**RelayNest** is a Rust-powered remote workspace built around **visible user consent** and **temporary collaboration sessions** rather than hidden background administration.

It works in **two ways**:
1. **Live Web Application** — Served directly by `relaynest-signaling-server` (deployed on Render) so two people can connect from any modern browser using `wss://` signaling and `getDisplayMedia()` screen sharing.
2. **Native Desktop Application (Tauri 2)** — Standalone Windows/macOS/Linux desktop binary with native Windows GDI screen capture, permission-gated OS input dispatch, and persistent local device lists.

---

## Key Features

- **Consent-First Permissions**
  - Screen viewing and keyboard/mouse control are strictly separated.
  - Both start **OFF** by default; remote input is blocked at the Rust `PermissionGate` until the host explicitly grants control.
  - A persistent **Remote control enabled** banner stays visible with instant **Pause Control**, **Revoke Control**, and **Stop Sharing** actions.
- **Two Ways to Connect**
  - **Relay ID + One-Time Password:** Connect directly to a peer's 9-digit `Your ID` using their rotatable 6-character `One-time password`.
  - **Short-Lived Invite Codes:** Create temporary `RN-XXXX-XXXX` invite rooms with a live expiry countdown.
  - Every incoming request triggers an explicit **Approve incoming connection?** prompt on the host before a session begins.
- **Guided Support & Collaboration**
  - **View / Control Mode** (default) with Fit-to-Window / Original-Size toggle and monitor switching.
  - **Numbered Guide Pointers** (expiring 25-second markers) and an interactive **Whiteboard** overlay.
  - **Consent-Gated Remote Shell**, live **Session Chat**, optional **Record** indicator, and a chronological **Session Timeline**.
- **Reviewed File Transfers**
  - Incoming and outgoing queues display file name, size, progress, and approval status.
  - Path traversal and invalid filenames are rejected before bytes are written; receivers must explicitly approve or reject transfers.
- **Session Summary & History**
  - Closing a session revokes all channels and invite tokens immediately and summarizes duration, participants, permission events, file transfers, and local notes.

---

## Architecture & Workspace Layout

```text
RelayNest/
├── apps/desktop/                 # Tauri 2 desktop backend + React/TypeScript UI
│   ├── src/                      # Commands (session, screen, permissions, transfer), network WS relay, state
│   └── frontend/                 # Vite + React + TypeScript UI (dark default + light theme)
├── crates/
│   ├── shared/                   # Protocol messages, session models, PermissionSet, typed errors
│   ├── security/                 # X25519 key exchange, ChaCha20-Poly1305 AEAD, HMAC tokens, AuditLog
│   ├── session/                  # SessionManager, InviteCode, ParticipantRegistry, SessionLifecycle
│   ├── transport/                # WebSocket signaling wire types, RelayCodec, ReconnectPolicy
│   ├── screen_capture/           # Monitor discovery, scaled JPEG encoding, platform capture (Windows GDI)
│   ├── remote_input/             # PermissionGate + platform input dispatchers
│   ├── file_transfer/            # Chunked sender/receiver, TransferQueue, filename/size validation
│   └── collaboration/            # ChatHistory, AnnotationBoard, SessionTimeline
├── services/signaling-server/    # Axum WebSocket relay + static web UI server + room expiry sweeper
├── tests/                        # Workspace integration tests (session, permission, transfer, connection)
├── docs/                         # Architecture, session flow, security model, and UI guidelines
└── scripts/                      # Development & release helper scripts
```

---

## Security & Privacy Model

| Control | Implementation |
| --- | --- |
| **End-to-End Payload Crypto** | Ephemeral `X25519` key agreement + `HKDF-SHA256` + `ChaCha20-Poly1305` AEAD with monotonic nonce counters (`crates/security`) |
| **Transport Security** | `wss://` WebSockets with `rustls` (`tokio-tungstenite`) |
| **Short-Lived Invitations** | `HMAC-SHA256` signed tokens and single-use / expiring codes (`crates/session`, `crates/security`) |
| **Input Isolation** | `PermissionGate` verifies `screen_view && remote_control && !control_paused` on every input event (`crates/remote_input`) |
| **Transfer Safety** | Rejects `..`, `/` / `\`, null bytes, oversized files, and unapproved chunks (`crates/file_transfer`) |
| **Zero Server Content Storage** | `services/signaling-server` holds only transient room routing state and never persists screen frames or files |
| **Diagnostic Redaction** | `redact_sensitive()` strips tokens, secrets, and passwords from `AuditLog` entries |

---

## Quick Start

### Prerequisites
- **Rust** (stable toolchain via `rustup`)
- **Node.js** (v20+ / v22+) and `npm`
- **Windows:** Visual Studio C++ Build Tools (if building outside a VS Developer Command Prompt, initialize `vcvars64.bat`)

### 1. Run All Rust Unit & Integration Tests
On Windows PowerShell:
```powershell
cmd /c "`"C:\Program Files\Microsoft Visual Studio\18\Community\VC\Auxiliary\Build\vcvars64.bat`" && cargo test --workspace"
```
On macOS / Linux:
```bash
cargo test --workspace
```

### 2. Run Locally in Development
Start the signaling server and Vite frontend together:
```powershell
.\scripts\dev.ps1 -WithSignaling
```
*(Or `./scripts/dev.sh --with-signaling` on macOS/Linux.)*

Then open `http://localhost:1420` in your browser, or launch the native desktop window:
```powershell
cargo run -p relaynest-desktop
```

### 3. Build Standalone Release Binaries
```powershell
.\scripts\build-release.ps1
```
Outputs:
- `target/release/relaynest-desktop.exe` (embeds `apps/desktop/frontend/dist` via `custom-protocol`)
- `target/release/relaynest-signaling-server.exe`

---

## Cloud Deployment

The repository includes ready-to-use multi-stage Docker and platform configs for deploying `services/signaling-server` (which also serves the built web UI):

- **Render:** [`render.yaml`](render.yaml) + [`Dockerfile`](Dockerfile)
- **Railway:** [`railway.toml`](railway.toml) + [`Dockerfile`](Dockerfile)
- **Fly.io:** [`fly.toml`](fly.toml) + [`Dockerfile`](Dockerfile)
- **Keep-Alive (Optional for Free Tier):** [`.github/workflows/keep-alive.yml`](.github/workflows/keep-alive.yml) pings the `RENDER_HEALTH_URL` repository variable every 10 minutes.

To bake a custom signaling URL into the desktop executable at compile time:
```powershell
$env:RELAYNEST_SIGNALING_URL = "wss://<your-domain>/ws"
cargo build --release -p relaynest-desktop
```

---

## Documentation

- [Project Overview](docs/PROJECT_OVERVIEW.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Session Flow](docs/SESSION_FLOW.md)
- [Security Model](docs/SECURITY_MODEL.md)
- [UI Guidelines](docs/UI_GUIDELINES.md)

---

## License

Licensed under the [MIT License](LICENSE).
