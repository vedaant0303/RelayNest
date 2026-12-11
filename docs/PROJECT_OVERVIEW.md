# RelayNest — Project Overview

RelayNest is a consent-first remote workspace desktop application written with a Rust core and a React/TypeScript Tauri desktop UI. It is designed around temporary, human-approved support rooms rather than unattended background administration.

## Core Capabilities

1. **Temporary Support Rooms**
   - Hosts create a short-lived room with an expiring invite code (`RN-XXXX-XXXX`).
   - Helpers submit a join request carrying their display name; hosts explicitly accept or reject.
2. **Separated Screen & Control Permissions**
   - Screen sharing starts **OFF** until the host starts it.
   - Remote keyboard/mouse control starts **OFF** and can only be enabled when the host approves a helper's control request.
   - Hosts can pause or revoke control or stop screen sharing immediately with one click.
3. **Guided Support Annotations**
   - Helpers can place numbered pointers and temporary highlight markers on the shared canvas without requesting control.
4. **Reviewed File Transfers**
   - Transfers require explicit recipient approval before writing bytes, with filename sanitization, size limits, cancellation, and progress tracking.
5. **Session Timeline & Summary**
   - Key events (session created, participant joined, permissions changed, files transferred, session ended) are recorded in a readable timeline and summarized when the session closes.
