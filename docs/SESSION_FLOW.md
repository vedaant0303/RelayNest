# RelayNest — Session Flow

1. **Create Session (Host)**
   - Host clicks **Create a Session** and enters a display name and invite expiry duration (default 10 minutes).
   - `SessionManager` generates a short-lived invite code (`RN-XXXX-XXXX`) and signed session token.
   - Screen sharing and remote control both begin **OFF**.
2. **Join Request (Helper)**
   - Helper enters the invite code and their display name on the **Join a Session** screen.
   - The signaling server routes the join request to the host; the helper sees a transparent waiting screen explaining that joining does not grant control.
3. **Host Consent**
   - Host reviews the incoming join request (helper display name, session code) and clicks **Accept** or **Reject**.
   - On acceptance, both peers complete an ephemeral X25519 handshake and enter the **Active Session Workspace**.
4. **Screen Sharing & Guided Annotations**
   - Host explicitly starts sharing a chosen monitor.
   - Helper views the screen (Fit or Original size), switches monitors if permitted, and places numbered pointers/annotations or sends chat messages.
5. **Control Request & Immediate Revocation**
   - Helper clicks **Request Control**; host receives a prominent permission prompt.
   - Only after host clicks **Grant Control** does `PermissionGate` allow remote input events.
   - A persistent **Remote control enabled** banner stays visible; host can click **Revoke Control** or **Stop Sharing** at any instant.
6. **File Exchange**
   - Sender queues a file; receiver inspects file name, size, and sender, then clicks **Approve** (choosing save folder) or **Reject**.
7. **End & Summary**
   - Either participant clicks **End Session**. All channels close immediately, invite tokens are invalidated, and both users view the **Session Summary** with duration, permission log, transfer outcomes, and optional notes.
