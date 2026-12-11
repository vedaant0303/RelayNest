import { Check, Copy, Shield, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { PermissionDialog } from "../components/PermissionDialog";
import type { SessionSnapshot } from "../types/relaynest";

interface CreateSessionProps {
  snapshot: SessionSnapshot;
  onSimulateIncomingJoin: (helperName: string) => void;
  onDecideJoin: (accepted: boolean) => void;
  onCancelSession: () => void;
}

export function CreateSession({
  snapshot,
  onSimulateIncomingJoin,
  onDecideJoin,
  onCancelSession,
}: CreateSessionProps) {
  const [copied, setCopied] = useState(false);
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    const update = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(snapshot.expires_at).getTime() - Date.now()) / 1000)
      );
      setRemaining(diff);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [snapshot.expires_at]);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;

  const handleCopy = async () => {
    await navigator.clipboard?.writeText(snapshot.invite_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <main className="home-container">
      <div className="card" style={{ width: "100%", maxWidth: 560, padding: 28 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: 21 }}>Share invite code</h2>
          <span className="pill mono">
            Expires in {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
          </span>
        </div>

        <p style={{ color: "var(--text-secondary)", fontSize: 14, marginTop: 8 }}>
          Give this temporary code to the person helping you. Screen sharing remains{" "}
          <strong>OFF</strong> until you explicitly turn it on inside the session.
        </p>

        <div
          style={{
            margin: "20px 0",
            padding: "18px 20px",
            borderRadius: 12,
            background: "var(--bg-canvas)",
            border: "1px dashed var(--border-strong)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span
            className="mono"
            style={{ fontSize: 26, fontWeight: 700, letterSpacing: "0.08em", color: "var(--accent)" }}
          >
            {snapshot.invite_code}
          </span>
          <button className="btn" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "Copied" : "Copy code"}
          </button>
        </div>

        <div
          style={{
            padding: 14,
            borderRadius: 10,
            background: "var(--bg-elevated)",
            fontSize: 13,
            color: "var(--text-secondary)",
            display: "flex",
            gap: 10,
            marginBottom: 20,
          }}
        >
          <Shield size={18} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>What the helper can request:</strong> viewing a screen you choose, placing
            numbered guide pointers, sending files for your approval, and requesting remote control.
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
          <button className="btn btn-danger" onClick={onCancelSession}>
            Cancel Session
          </button>
          <button className="btn btn-primary" onClick={() => onSimulateIncomingJoin("Sam")}>
            <UserPlus size={14} /> Preview Helper Join Request
          </button>
        </div>
      </div>

      {snapshot.pending_join && (
        <PermissionDialog
          title="Approve join request?"
          description="A helper entered your invite code and wants to enter this support room. Screen sharing and remote control are still OFF."
          requesterName={snapshot.pending_join.helper_name}
          confirmLabel="Accept Join"
          rejectLabel="Reject"
          onConfirm={() => onDecideJoin(true)}
          onReject={() => onDecideJoin(false)}
        />
      )}
    </main>
  );
}
