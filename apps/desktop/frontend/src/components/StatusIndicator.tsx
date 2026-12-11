import type { ConnectionQuality, PermissionSet } from "../types/relaynest";

interface StatusIndicatorProps {
  connected: boolean;
  quality: ConnectionQuality;
  fps: number;
  permissions?: PermissionSet;
}

export function StatusIndicator({
  connected,
  quality,
  fps,
  permissions,
}: StatusIndicatorProps) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <span className={`pill ${connected ? "pill-success" : ""}`}>
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: connected ? "var(--success)" : "var(--text-muted)",
          }}
        />
        {connected ? `Connected • ${quality}` : "Ready"}
        {connected && fps > 0 ? ` • ${Math.round(fps)} fps` : ""}
      </span>

      {permissions?.screen_view && (
        <span className="pill pill-success">Screen Sharing ON</span>
      )}

      {permissions?.remote_control && (
        <span className="pill pill-warning">
          {permissions.control_paused
            ? "Remote control paused"
            : "Remote control enabled"}
        </span>
      )}
    </div>
  );
}
