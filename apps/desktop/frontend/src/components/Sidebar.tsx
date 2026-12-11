import { Clock, FileUp, MessageSquare, Send, Shield, Users } from "lucide-react";
import { useState } from "react";
import type { SessionSnapshot } from "../types/relaynest";
import { TransferQueue } from "./TransferQueue";

interface SidebarProps {
  snapshot: SessionSnapshot;
  activeTab: "session" | "files" | "timeline";
  onTabChange: (tab: "session" | "files" | "timeline") => void;
  onSendChat: (text: string) => void;
  onSendFile: (fileName: string, contentsB64: string, sizeBytes: number) => void;
  onSimulateIncomingFile: () => void;
  onApproveTransfer: (id: string) => void;
  onRejectTransfer: (id: string) => void;
  onCancelTransfer: (id: string) => void;
}

export function Sidebar({
  snapshot,
  activeTab,
  onTabChange,
  onSendChat,
  onSendFile,
  onSimulateIncomingFile,
  onApproveTransfer,
  onRejectTransfer,
  onCancelTransfer,
}: SidebarProps) {
  const [draft, setDraft] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendChat(draft);
    setDraft("");
  };

  return (
    <aside
      className="card"
      style={{
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          borderBottom: "1px solid var(--border-subtle)",
        }}
      >
        <button
          className="btn"
          style={{
            border: "none",
            borderRadius: 0,
            background: activeTab === "session" ? "var(--bg-elevated)" : "transparent",
            color: activeTab === "session" ? "var(--accent)" : "var(--text-secondary)",
          }}
          onClick={() => onTabChange("session")}
        >
          <MessageSquare size={14} /> Session
        </button>
        <button
          className="btn"
          style={{
            border: "none",
            borderRadius: 0,
            background: activeTab === "files" ? "var(--bg-elevated)" : "transparent",
            color: activeTab === "files" ? "var(--accent)" : "var(--text-secondary)",
          }}
          onClick={() => onTabChange("files")}
        >
          <FileUp size={14} /> Files ({snapshot.transfers.length})
        </button>
        <button
          className="btn"
          style={{
            border: "none",
            borderRadius: 0,
            background: activeTab === "timeline" ? "var(--bg-elevated)" : "transparent",
            color: activeTab === "timeline" ? "var(--accent)" : "var(--text-secondary)",
          }}
          onClick={() => onTabChange("timeline")}
        >
          <Clock size={14} /> Timeline
        </button>
      </div>

      {activeTab === "session" && (
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            padding: 14,
            gap: 14,
          }}
        >
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontSize: 11,
                fontWeight: 700,
                color: "var(--text-muted)",
                marginBottom: 8,
              }}
            >
              <Users size={13} /> PARTICIPANTS
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {snapshot.participants.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: 13,
                    padding: "6px 10px",
                    borderRadius: 8,
                    background: "var(--bg-canvas)",
                  }}
                >
                  <span>
                    <strong style={{ textTransform: "capitalize" }}>{p.role}:</strong>{" "}
                    {p.display_name}
                  </span>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: p.connected ? "var(--success)" : "var(--text-muted)",
                    }}
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontSize: 11,
                fontWeight: 700,
                color: "var(--text-muted)",
                marginBottom: 8,
              }}
            >
              <Shield size={13} /> PERMISSIONS
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  background: "var(--bg-canvas)",
                  fontSize: 12,
                }}
              >
                <div style={{ color: "var(--text-muted)" }}>Screen</div>
                <strong
                  style={{
                    color: snapshot.permissions.screen_view
                      ? "var(--success)"
                      : "var(--text-secondary)",
                  }}
                >
                  {snapshot.permissions.screen_view ? "ON" : "OFF"}
                </strong>
              </div>
              <div
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  background: "var(--bg-canvas)",
                  fontSize: 12,
                }}
              >
                <div style={{ color: "var(--text-muted)" }}>Control</div>
                <strong
                  style={{
                    color: snapshot.permissions.remote_control
                      ? "var(--warning)"
                      : "var(--text-secondary)",
                  }}
                >
                  {snapshot.permissions.remote_control
                    ? snapshot.permissions.control_paused
                      ? "PAUSED"
                      : "ON"
                    : "OFF"}
                </strong>
              </div>
            </div>
          </div>

          <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "var(--text-muted)",
                marginBottom: 8,
              }}
            >
              SESSION CHAT
            </div>
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 8,
                paddingRight: 4,
              }}
            >
              {snapshot.chat.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  Share quick instructions or notes here.
                </div>
              ) : (
                snapshot.chat.map((msg) => (
                  <div
                    key={msg.message_id}
                    style={{
                      padding: "8px 10px",
                      borderRadius: 10,
                      background: "var(--bg-canvas)",
                      fontSize: 13,
                    }}
                  >
                    <div style={{ fontSize: 11, color: "var(--accent)", marginBottom: 2 }}>
                      {msg.sender_name}
                    </div>
                    <div>{msg.text}</div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSubmit} style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <input
                className="input"
                placeholder="Type a message..."
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button className="btn btn-primary" type="submit" aria-label="Send chat message">
                <Send size={14} />
              </button>
            </form>
          </div>
        </div>
      )}

      {activeTab === "files" && (
        <div style={{ flex: 1, overflowY: "auto", padding: 14 }}>
          <TransferQueue
            transfers={snapshot.transfers}
            onSendFile={onSendFile}
            onSimulateIncoming={onSimulateIncomingFile}
            onApprove={onApproveTransfer}
            onReject={onRejectTransfer}
            onCancel={onCancelTransfer}
          />
        </div>
      )}

      {activeTab === "timeline" && (
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: 14,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {snapshot.timeline.map((ev) => (
            <div
              key={ev.id}
              style={{
                padding: "8px 10px",
                borderRadius: 8,
                background: "var(--bg-canvas)",
                borderLeft: "3px solid var(--accent)",
                fontSize: 12,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 2 }}>
                <strong>{ev.actor}</strong>
                <span className="mono" style={{ fontSize: 10, color: "var(--text-muted)" }}>
                  {new Date(ev.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <div style={{ color: "var(--text-secondary)" }}>{ev.description}</div>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
