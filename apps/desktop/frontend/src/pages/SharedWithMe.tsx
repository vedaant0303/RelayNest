import { KeyRound, ShieldCheck, Users } from "lucide-react";

interface SharedWithMeProps {
  onJoinSession: () => void;
  onQuickJoinCode: (code: string) => void;
}

export function SharedWithMe({ onJoinSession, onQuickJoinCode }: SharedWithMeProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card" style={{ padding: 22 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <Users size={18} color="var(--accent)" />
          <h3 style={{ margin: 0 }}>Shared With Me</h3>
        </div>
        <p style={{ margin: "0 0 16px", color: "var(--text-secondary)", fontSize: 14 }}>
          Rooms shared with you require an explicit invite code and host acceptance. Screen control
          never starts automatically.
        </p>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn btn-primary" onClick={onJoinSession}>
            <KeyRound size={14} /> Enter Invite Code
          </button>
          <button className="btn" onClick={() => onQuickJoinCode("RN-4821-K7MP")}>
            Try Sample Room (RN-4821-K7MP)
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--text-secondary)" }}>
          <ShieldCheck size={16} color="var(--success)" />
          No active remote rooms are currently awaiting your connection.
        </div>
      </div>
    </div>
  );
}
