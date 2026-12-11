import { CheckCircle2, Home } from "lucide-react";
import { useState } from "react";
import type { SessionSummary } from "../types/relaynest";

interface SessionSummaryProps {
  summary: SessionSummary;
  onReturnHome: () => void;
}

export function SessionSummaryPage({ summary, onReturnHome }: SessionSummaryProps) {
  const [notes, setNotes] = useState(summary.notes);

  return (
    <main className="home-container">
      <div className="card" style={{ width: "100%", maxWidth: 640, padding: 28 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <CheckCircle2 size={22} color="var(--success)" />
          <h2 style={{ margin: 0, fontSize: 21 }}>Session Summary</h2>
        </div>

        <p style={{ margin: "0 0 18px", fontSize: 14, color: "var(--text-secondary)" }}>
          All sharing channels and invite tokens for{" "}
          <span className="mono">{summary.invite_code}</span> have been closed.
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 10,
            marginBottom: 18,
          }}
        >
          <div style={{ padding: 12, borderRadius: 10, background: "var(--bg-canvas)" }}>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>STARTED</div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>
              {new Date(summary.started_at).toLocaleTimeString()}
            </div>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: "var(--bg-canvas)" }}>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>ENDED</div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>
              {new Date(summary.ended_at).toLocaleTimeString()}
            </div>
          </div>
          <div style={{ padding: 12, borderRadius: 10, background: "var(--bg-canvas)" }}>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>DURATION</div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{summary.duration_seconds} seconds</div>
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", marginBottom: 6 }}>
            PARTICIPANTS
          </div>
          <div style={{ fontSize: 13 }}>
            {summary.participants.map((p) => `${p.display_name} (${p.role})`).join(", ")}
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", marginBottom: 6 }}>
            PERMISSIONS LOG
          </div>
          <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            Granted: {summary.permissions_granted.length} • Revoked:{" "}
            {summary.permissions_revoked.length}
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", marginBottom: 6 }}>
            FILE TRANSFERS
          </div>
          {summary.transfers.length === 0 ? (
            <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No files transferred</div>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {summary.transfers.map((t) => (
                <li key={t.transfer_id}>
                  {t.file_name} ({t.direction}) — <strong>{t.status}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div style={{ marginBottom: 20 }}>
          <label
            style={{ display: "block", fontSize: 12, fontWeight: 700, color: "var(--text-muted)", marginBottom: 6 }}
          >
            SESSION NOTES (LOCAL)
          </label>
          <textarea
            className="input"
            rows={3}
            placeholder="Optional summary notes for your records..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <button className="btn btn-primary" onClick={onReturnHome}>
          <Home size={14} /> Return Home
        </button>
      </div>
    </main>
  );
}
