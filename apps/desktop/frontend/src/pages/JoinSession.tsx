import { ArrowLeft, Loader2, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type { SessionSnapshot } from "../types/relaynest";

interface JoinSessionProps {
  defaultName: string;
  snapshot: SessionSnapshot | null;
  error: string | null;
  onSubmitJoin: (inviteCode: string, helperName: string, otp?: string) => Promise<void>;
  onEnterDemoActive: () => void;
  onBack: () => void;
}

export function JoinSession({
  defaultName,
  snapshot,
  error,
  onSubmitJoin,
  onEnterDemoActive,
  onBack,
}: JoinSessionProps) {
  const [inviteCode, setInviteCode] = useState("");
  const [otp, setOtp] = useState("");
  const [helperName, setHelperName] = useState(defaultName);

  const waiting = snapshot?.state === "waiting_for_approval";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmitJoin(inviteCode, helperName, otp);
  };

  return (
    <main className="home-container">
      <div className="card" style={{ width: "100%", maxWidth: 500, padding: 28 }}>
        <button
          className="btn"
          style={{ marginBottom: 16, padding: "6px 12px" }}
          onClick={onBack}
        >
          <ArrowLeft size={14} /> Back
        </button>

        <h2 style={{ margin: "0 0 8px", fontSize: 21 }}>Join a support session</h2>
        <p style={{ margin: "0 0 20px", fontSize: 14, color: "var(--text-secondary)" }}>
          Enter the short-lived invite code shared by the host. Joining only opens the room—it
          never grants automatic screen viewing or remote control.
        </p>

        {!waiting ? (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label style={{ display: "block", fontSize: 12, marginBottom: 6, color: "var(--text-secondary)" }}>
                Relay ID or Invite Code
              </label>
              <input
                className="input mono"
                placeholder="198 669 905 or RN-4821-K7MP"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                required
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12, marginBottom: 6, color: "var(--text-secondary)" }}>
                One-time Password (if connecting by Relay ID)
              </label>
              <input
                className="input mono"
                placeholder="4 R Z 4 P 2"
                value={otp}
                onChange={(e) => setOtp(e.target.value.toUpperCase())}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12, marginBottom: 6, color: "var(--text-secondary)" }}>
                Your Display Name
              </label>
              <input
                className="input"
                placeholder="Sam"
                value={helperName}
                onChange={(e) => setHelperName(e.target.value)}
                required
              />
            </div>

            {error && (
              <div className="pill pill-danger" style={{ borderRadius: 10, padding: "8px 12px" }}>
                {error}
              </div>
            )}

            <button className="btn btn-primary" type="submit">
              Request to Join
            </button>
          </form>
        ) : (
          <div
            style={{
              padding: 18,
              borderRadius: 12,
              background: "var(--bg-canvas)",
              border: "1px solid var(--border-subtle)",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Loader2 size={18} color="var(--accent)" />
              <strong>Waiting for host approval…</strong>
            </div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              Host: <strong>{snapshot.participants[0]?.display_name ?? "Session Host"}</strong> •
              Code: <span className="mono">{snapshot.invite_code}</span>
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)", display: "flex", gap: 6 }}>
              <ShieldCheck size={14} color="var(--success)" />
              The host must explicitly accept your request before you connect.
            </div>
            <button className="btn" onClick={onEnterDemoActive}>
              Simulate Host Accepted
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
