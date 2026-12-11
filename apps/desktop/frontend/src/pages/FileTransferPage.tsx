import { FileUp } from "lucide-react";
import { TransferQueue } from "../components/TransferQueue";
import type { TransferItem } from "../types/relaynest";

interface FileTransferPageProps {
  transfers: TransferItem[];
  hasActiveSession: boolean;
  onStartSessionForTransfer: () => void;
  onSendFile: (fileName: string, contentsB64: string, sizeBytes: number) => void;
  onSimulateIncoming: () => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onCancel: (id: string) => void;
}

export function FileTransferPage({
  transfers,
  hasActiveSession,
  onStartSessionForTransfer,
  onSendFile,
  onSimulateIncoming,
  onApprove,
  onReject,
  onCancel,
}: FileTransferPageProps) {
  return (
    <div className="card" style={{ padding: 22 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <FileUp size={18} color="var(--accent)" />
          <h3 style={{ margin: 0 }}>Reviewed File Transfer Queue</h3>
        </div>
        {!hasActiveSession && (
          <button className="btn btn-primary" onClick={onStartSessionForTransfer}>
            Start Transfer Session
          </button>
        )}
      </div>

      <p style={{ margin: "0 0 16px", fontSize: 13.5, color: "var(--text-secondary)" }}>
        All incoming files require recipient approval before bytes are written to disk.
      </p>

      <TransferQueue
        transfers={transfers}
        onSendFile={onSendFile}
        onSimulateIncoming={onSimulateIncoming}
        onApprove={onApprove}
        onReject={onReject}
        onCancel={onCancel}
      />
    </div>
  );
}
