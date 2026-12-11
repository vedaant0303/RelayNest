import { Check, FolderOpen, Upload, X } from "lucide-react";
import { useRef } from "react";
import type { TransferItem } from "../types/relaynest";

interface TransferQueueProps {
  transfers: TransferItem[];
  onSendFile: (fileName: string, contentsB64: string, sizeBytes: number) => void;
  onSimulateIncoming: () => void;
  onApprove: (transferId: string) => void;
  onReject: (transferId: string) => void;
  onCancel: (transferId: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function TransferQueue({
  transfers,
  onSendFile,
  onSimulateIncoming,
  onApprove,
  onReject,
  onCancel,
}: TransferQueueProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const incoming = transfers.filter((t) => t.direction === "incoming");
  const outgoing = transfers.filter((t) => t.direction === "outgoing");

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    onSendFile(file.name, btoa(binary), file.size);
    e.target.value = "";
  };

  const renderItem = (item: TransferItem) => {
    const pct =
      item.size_bytes > 0
        ? Math.min(100, Math.round((item.bytes_transferred / item.size_bytes) * 100))
        : 0;

    return (
      <div
        key={item.transfer_id}
        style={{
          padding: 10,
          borderRadius: 10,
          border: "1px solid var(--border-subtle)",
          background: "var(--bg-canvas)",
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <strong style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis" }}>
            {item.file_name}
          </strong>
          <span className="pill" style={{ fontSize: 11 }}>
            {item.status.replace("_", " ")}
          </span>
        </div>

        <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          {formatBytes(item.bytes_transferred)} / {formatBytes(item.size_bytes)} ({pct}%)
        </div>

        <div
          style={{
            height: 5,
            borderRadius: 999,
            background: "var(--bg-elevated)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: "100%",
              background:
                item.status === "rejected" || item.status === "cancelled"
                  ? "var(--danger)"
                  : "var(--accent)",
            }}
          />
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {item.direction === "incoming" && item.status === "pending_approval" && (
            <>
              <button
                className="btn btn-primary"
                style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={() => onApprove(item.transfer_id)}
              >
                <Check size={13} /> Approve & Save
              </button>
              <button
                className="btn btn-danger"
                style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={() => onReject(item.transfer_id)}
              >
                <X size={13} /> Reject
              </button>
            </>
          )}

          {(item.status === "approved" ||
            item.status === "in_progress" ||
            (item.direction === "outgoing" && item.status === "pending_approval")) && (
            <button
              className="btn"
              style={{ padding: "5px 10px", fontSize: 12 }}
              onClick={() => onCancel(item.transfer_id)}
            >
              Cancel
            </button>
          )}

          {item.status === "completed" && item.save_path && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontSize: 11,
                color: "var(--success)",
              }}
              title={item.save_path}
            >
              <FolderOpen size={13} /> Saved to {item.save_path}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          ref={fileInputRef}
          type="file"
          style={{ display: "none" }}
          onChange={handleFilePick}
        />
        <button
          className="btn btn-primary"
          style={{ flex: 1 }}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={14} /> Send File
        </button>
        <button
          className="btn"
          title="Simulate an incoming file transfer offer for review"
          onClick={onSimulateIncoming}
        >
          + Incoming
        </button>
      </div>

      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 6 }}>
          INCOMING TRANSFERS ({incoming.length})
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {incoming.length === 0 ? (
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              No incoming files awaiting review.
            </div>
          ) : (
            incoming.map(renderItem)
          )}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 6 }}>
          OUTGOING TRANSFERS ({outgoing.length})
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {outgoing.length === 0 ? (
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              No outgoing files queued.
            </div>
          ) : (
            outgoing.map(renderItem)
          )}
        </div>
      </div>
    </div>
  );
}
