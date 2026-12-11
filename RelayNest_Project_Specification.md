# RelayNest --- Consent-First Remote Workspace

## 1. Main Idea

**RelayNest** is a Rust-powered remote workspace application that lets a
person securely view and assist another computer, with clear permission
from the person at the remote device.

The goal is not to recreate an existing remote-desktop product
feature-for-feature. RelayNest focuses on **temporary collaboration
sessions**, visible user consent, and helpful shared-workspace tools. It
should feel like a digital support room: one person can invite another
person to view their screen, request control when needed, exchange
files, and leave session notes.

### What makes RelayNest different

-   **Session-first design:** Every connection starts as a temporary
    room with a short-lived invite code.
-   **Visible consent:** Screen viewing and keyboard/mouse control are
    separate permissions. Control is off until the remote user
    explicitly grants it.
-   **Session activity timeline:** Important events---connection
    accepted, control granted, file sent, control revoked, session
    ended---appear in a readable timeline.
-   **Guided support mode:** The helper can place numbered pointers or
    annotations on the shared screen to explain what to click, without
    taking control.
-   **Transfer review:** Files are shown in a transfer queue with name,
    size, direction, and approval status before transfer.
-   **Privacy by default:** No hidden sessions, stealth access, or
    automatic unattended access in the initial version.

The first release should work on computers that the user owns or is
authorized to support. It should prioritize a reliable, understandable
experience over a large number of advanced features.

## 2. Main Task

Build a cross-platform desktop application with a Rust core and a clean
graphical interface. It should support the following main tasks.

### A. Create and join a support session

-   A user can create a temporary session.
-   The app generates a short-lived invite code.
-   Another user can enter the code to request to join.
-   The host sees the join request and chooses whether to accept or
    reject it.
-   The invite expires after a configurable period or when the session
    ends.

### B. View a remote screen

-   Show the remote desktop in a resizable viewing area.
-   Support fit-to-window and original-size viewing.
-   Show connection quality and approximate frame rate.
-   Allow the viewer to switch between available monitors.
-   Display a clear indicator whenever screen sharing is active.

### C. Request and grant remote control

-   Viewing and control must be separate permissions.
-   The helper sends a control request.
-   The host explicitly approves or rejects the request.
-   The host can pause or revoke control immediately.
-   Show a persistent on-screen indicator while remote control is
    enabled.
-   Provide a prominent **Stop Sharing** action.

### D. Exchange files

-   Send files through an explicit transfer request.
-   Show file name, size, progress, and transfer status.
-   Require the receiving user to approve incoming files.
-   Allow cancellation of an active transfer.
-   Save received files to a user-selected location.

### E. Collaborate during support

-   Add temporary numbered pointers and simple annotations over the
    shared view.
-   Include a small session chat for short instructions.
-   Maintain a session timeline of important actions.
-   Allow either participant to end the session.

### F. Protect the session

-   Encrypt communication in transit using established, reviewed
    cryptographic libraries and protocols.
-   Authenticate session participants and validate short-lived invite
    tokens.
-   Apply strict permission checks to screen, input, and file-transfer
    channels.
-   Avoid storing screen content or transferred files on a relay server.
-   Keep diagnostic logs free of passwords, file contents, and other
    sensitive data.

## 3. How the Application Will Look

RelayNest should have a modern, minimal desktop interface. Use a dark
theme by default, with a light theme as an optional setting. Use a
restrained accent color, clear typography, rounded panels, and simple
icons. Avoid clutter and make permission status obvious.

### A. Home screen

The first screen should make the two main actions immediately clear.

``` text
┌──────────────────────────────────────────────────────────────┐
│  RelayNest                                      Settings  ●   │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│                 Your remote workspace                        │
│          Secure help sessions, with permission                │
│                                                              │
│       ┌────────────────────┐  ┌────────────────────┐          │
│       │  CREATE A SESSION  │  │   JOIN A SESSION   │          │
│       │                    │  │                    │          │
│       │ Invite someone to  │  │ Enter an invite    │          │
│       │ view or help you   │  │ code to join       │          │
│       └────────────────────┘  └────────────────────┘          │
│                                                              │
│       Recent sessions                                        │
│       No recent sessions                                     │
│                                                              │
│  Privacy: no one can control this computer without approval │
└──────────────────────────────────────────────────────────────┘
```

### B. Create-session screen

-   Show the newly generated invite code prominently.
-   Include a copy-code action and an expiry countdown.
-   Explain what the other participant will be able to request.
-   Provide a clear cancel-session action.
-   Do not begin screen sharing until the host chooses to start it.

### C. Join-session screen

-   Provide a simple invite-code field.
-   Show the identity or display name supplied by the session host,
    where available.
-   Explain that joining does not automatically grant control.
-   Show a waiting state while the host reviews the request.

### D. Active-session workspace

This is the main screen used during a remote support session.

``` text
┌─────────────────────────────────────────────────────────────────────┐
│ RelayNest   Session: RN-4821       ● Connected       End Session    │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  REMOTE SCREEN                                  SESSION PANEL       │
│  ┌───────────────────────────────────────┐     ┌─────────────────┐ │
│  │                                       │     │ Participants    │ │
│  │                                       │     │ Host: Alex      │ │
│  │          Shared desktop view          │     │ Helper: Sam     │ │
│  │                                       │     ├─────────────────┤ │
│  │       Pointer and annotations         │     │ Permissions     │ │
│  │                                       │     │ Screen: ON      │ │
│  │                                       │     │ Control: OFF    │ │
│  │                                       │     ├─────────────────┤ │
│  │                                       │     │ Session chat    │ │
│  │                                       │     │                 │ │
│  └───────────────────────────────────────┘     │ Type a message  │ │
│                                                └─────────────────┘ │
├─────────────────────────────────────────────────────────────────────┤
│  View: Fit  Monitor: 1     Request Control    Files    Stop Sharing │
└─────────────────────────────────────────────────────────────────────┘
```

The session panel should remain visible so participants can see who is
connected and which permissions are active. If control is granted,
display a persistent, unmistakable **Remote control enabled** indicator.

### E. File-transfer panel

-   Show outgoing and incoming transfers separately.
-   Display progress bars and transfer status.
-   Show the receiving user's approval state.
-   Include Cancel and Open Folder actions where appropriate.

### F. Session summary

After a session ends, show a short summary containing:

-   Session start and end time.
-   Participants.
-   Total session duration.
-   Permissions granted and revoked.
-   File-transfer names and completion status, without exposing file
    contents.
-   Optional notes entered by the participants.

## 4. Suggested Folder Structure

Use a Cargo workspace so the networking engine, shared protocol, and
desktop application remain separated and easier to test.

``` text
relaynest/
│
├── Cargo.toml
├── Cargo.lock
├── README.md
├── LICENSE
├── .gitignore
├── rust-toolchain.toml
│
├── docs/
│   ├── PROJECT_OVERVIEW.md
│   ├── ARCHITECTURE.md
│   ├── SESSION_FLOW.md
│   ├── SECURITY_MODEL.md
│   └── UI_GUIDELINES.md
│
├── apps/
│   └── desktop/
│       ├── Cargo.toml
│       ├── tauri.conf.json
│       ├── build.rs
│       ├── src/
│       │   ├── main.rs
│       │   ├── lib.rs
│       │   ├── commands/
│       │   │   ├── mod.rs
│       │   │   ├── session.rs
│       │   │   ├── screen.rs
│       │   │   ├── permissions.rs
│       │   │   └── transfer.rs
│       │   └── state/
│       │       ├── mod.rs
│       │       └── app_state.rs
│       └── frontend/
│           ├── package.json
│           ├── index.html
│           └── src/
│               ├── main.tsx
│               ├── App.tsx
│               ├── components/
│               │   ├── Sidebar.tsx
│               │   ├── StatusIndicator.tsx
│               │   ├── PermissionDialog.tsx
│               │   └── TransferQueue.tsx
│               ├── pages/
│               │   ├── Home.tsx
│               │   ├── CreateSession.tsx
│               │   ├── JoinSession.tsx
│               │   ├── ActiveSession.tsx
│               │   └── SessionSummary.tsx
│               ├── hooks/
│               ├── services/
│               ├── styles/
│               └── types/
│
├── crates/
│   ├── shared/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── messages.rs
│   │       ├── session.rs
│   │       ├── permissions.rs
│   │       └── errors.rs
│   │
│   ├── session/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── manager.rs
│   │       ├── invite_code.rs
│   │       ├── participant.rs
│   │       └── lifecycle.rs
│   │
│   ├── transport/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── connection.rs
│   │       ├── signaling.rs
│   │       ├── relay.rs
│   │       └── reconnect.rs
│   │
│   ├── screen_capture/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── capture.rs
│   │       ├── monitor.rs
│   │       ├── frame.rs
│   │       └── platform/
│   │           ├── mod.rs
│   │           ├── windows.rs
│   │           ├── linux.rs
│   │           └── macos.rs
│   │
│   ├── remote_input/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── input_event.rs
│   │       ├── permission_gate.rs
│   │       └── platform/
│   │           ├── mod.rs
│   │           ├── windows.rs
│   │           ├── linux.rs
│   │           └── macos.rs
│   │
│   ├── file_transfer/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── sender.rs
│   │       ├── receiver.rs
│   │       ├── transfer_queue.rs
│   │       └── validation.rs
│   │
│   ├── security/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs
│   │       ├── authentication.rs
│   │       ├── encryption.rs
│   │       ├── token.rs
│   │       └── audit.rs
│   │
│   └── collaboration/
│       ├── Cargo.toml
│       └── src/
│           ├── lib.rs
│           ├── chat.rs
│           ├── annotation.rs
│           └── timeline.rs
│
├── services/
│   └── signaling-server/
│       ├── Cargo.toml
│       └── src/
│           ├── main.rs
│           ├── routes.rs
│           ├── room_manager.rs
│           └── expiry.rs
│
├── tests/
│   ├── session_tests.rs
│   ├── permission_tests.rs
│   ├── transfer_tests.rs
│   └── connection_tests.rs
│
└── scripts/
    ├── dev.ps1
    ├── dev.sh
    └── build-release.ps1
```

## 5. Main Components and Their Responsibilities

  -----------------------------------------------------------------------
  Component                           Responsibility
  ----------------------------------- -----------------------------------
  Desktop app                         Main interface and user interaction

  Shared crate                        Common messages and data structures

  Session crate                       Create, join, manage, and end
                                      sessions

  Transport crate                     Establish and maintain connections

  Screen capture crate                Capture and encode permitted screen
                                      frames

  Remote input crate                  Process input only after explicit
                                      approval

  File transfer crate                 Handle approved file transfers

  Security crate                      Authentication, encryption, tokens,
                                      and audit events

  Collaboration crate                 Chat, pointers, annotations, and
                                      timeline

  Signaling server                    Help participants discover and
                                      connect to each other
  -----------------------------------------------------------------------

## 6. Important Design Rules

1.  **Permission before control:** Remote input must remain disabled
    until the host grants it.
2.  **Visible activity:** Always show when sharing, viewing, or remote
    control is active.
3.  **Easy revocation:** The host must be able to revoke permissions or
    end the session immediately.
4.  **Short-lived invitations:** Invite codes must expire and must not
    act as permanent credentials.
5.  **Secure transfers:** Validate file names, sizes, and destination
    paths; require approval before receiving files.
6.  **No stealth functionality:** Do not implement hidden screen
    capture, invisible remote access, or concealed persistence.
7.  **Privacy-conscious design:** Keep session data local where possible
    and minimize diagnostic information.

## 7. Initial Development Scope

Build the application in stages rather than trying to implement every
module at once.

-   **Stage 1:** Cargo workspace, desktop shell, home screen, and
    session UI.
-   **Stage 2:** Session creation, invite codes, join requests, and
    signaling.
-   **Stage 3:** Screen sharing with connection and quality indicators.
-   **Stage 4:** Permission-controlled remote input.
-   **Stage 5:** Approved file transfers and transfer queue.
-   **Stage 6:** Chat, annotations, session timeline, and session
    summary.
-   **Stage 7:** Security review, cross-platform testing, and
    performance improvements.

The first working milestone should let two authorized users create and
join a session, approve screen sharing, and end the session safely. Add
remote input and file transfer only after the permission and connection
foundations are reliable.
