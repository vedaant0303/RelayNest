import { ShieldAlert, ShieldCheck } from "lucide-react";

interface PermissionDialogProps {
  title: string;
  description: string;
  requesterName: string;
  confirmLabel: string;
  rejectLabel?: string;
  warningNote?: string;
  onConfirm: () => void;
  onReject: () => void;
}

export function PermissionDialog({
  title,
  description,
  requesterName,
  confirmLabel,
  rejectLabel = "Reject",
  warningNote,
  onConfirm,
  onReject,
}: PermissionDialogProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="card modal-panel">
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
          <div className="brand-mark">
            {warningNote ? <ShieldAlert size={16} /> : <ShieldCheck size={16} />}
          </div>
          <h3 style={{ margin: 0, fontSize: 17 }}>{title}</h3>
        </div>

        <p style={{ margin: "0 0 12px", color: "var(--text-secondary)", fontSize: 14, lineHeight: 1.5 }}>
          {description}
        </p>

        <div
          style={{
            padding: "10px 12px",
            borderRadius: 10,
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-subtle)",
            marginBottom: 14,
            fontSize: 13,
          }}
        >
          Participant: <strong>{requesterName}</strong>
        </div>

        {warningNote && (
          <div
            className="pill pill-warning"
            style={{ width: "100%", borderRadius: 10, padding: "8px 12px", marginBottom: 16 }}
          >
            {warningNote}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button className="btn btn-danger" onClick={onReject}>
            {rejectLabel}
          </button>
          <button className="btn btn-primary" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
