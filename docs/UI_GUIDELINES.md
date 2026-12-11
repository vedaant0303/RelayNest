# RelayNest — UI Guidelines

## Visual Direction

- **Theme**: Dark-first (`#0F141A` canvas, `#161D26` elevated panels, `#1E2733` interactive cards, `#2A3646` subtle borders), with an optional Light theme toggle.
- **Accent Palette**: Restrained slate-teal (`#2DD4BF` / `#14B8A6`) for primary actions, Amber (`#F59E0B`) for active remote control warnings, Rose (`#F43F5E`) for **Stop Sharing** / **Revoke** / **End Session**, Emerald (`#10B981`) for verified active connections.
- **Typography**: Clean geometric sans-serif (`Inter`, `Segoe UI`, system-ui) with monospace (`JetBrains Mono`, `Consolas`) for invite codes, session IDs, and timestamps.

## Consent Visibility Rules

1. **Always Visible Status**: Header displays session code, connection health, and immediate **End Session** button.
2. **Unmistakable Control State**: When `remote_control` is ON, display a persistent high-visibility **Remote control enabled** badge/banner with a one-click **Revoke Control** button.
3. **Zero Clutter**: Keep Home screen focused on **Create a Session**, **Join a Session**, recent session summaries, and the explicit privacy guarantee footer.
4. **Accessible Controls**: High contrast ratios, clear button labels (never icon-only for critical consent actions), and keyboard-accessible dialogs.
