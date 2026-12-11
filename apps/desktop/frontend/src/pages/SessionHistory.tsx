import { Clock } from "lucide-react";
import type { SessionSummary } from "../types/relaynest";

interface SessionHistoryProps {
  sessions: SessionSummary[];
}

export function SessionHistory({ sessions }: SessionHistoryProps) {
  return (
    <div className="card" style={{ padding: 22 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <Clock size={18} color="var(--accent)" />
        <h3 style={{ margin: 0 }}>Session History</h3>
      </div>

      {sessions.length === 0 ? (
        <div style={{ fontSize: 13.5, color: "var(--text-muted)" }}>
          No completed sessions recorded in this run yet. Start and end a support session to see
          its audit summary here.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {sessions.map((s) => (
            <div key={s.session_id} className="device-row" style={{ cursor: "default" }}>
              <div>
                <div style={{ fontWeight: 600 }}>
                  <span className="mono" style={{ color: "var(--accent)", marginRight: 10 }}>
                    {s.invite_code}
                  </span>
                  {s.participants.map((p) => p.display_name).join(" & ")}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>
                  {new Date(s.started_at).toLocaleString()} • Duration: {s.duration_seconds}s •
                  Granted: {s.permissions_granted.length} • Files: {s.transfers.length}
                </div>
              </div>
              <span className="pill pill-success">Closed Cleanly</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
