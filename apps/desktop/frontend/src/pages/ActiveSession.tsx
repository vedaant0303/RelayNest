import {
  CircleDot,
  Eraser,
  Maximize2,
  Minimize2,
  Monitor,
  MousePointerClick,
  PauseCircle,
  PenTool,
  PlayCircle,
  ShieldAlert,
  Square,
  Terminal,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PermissionDialog } from "../components/PermissionDialog";
import { Sidebar } from "../components/Sidebar";
import { relaynestApi } from "../services/relaynestApi";
import type { MonitorInfo, SessionSnapshot, WhiteboardStroke } from "../types/relaynest";

interface ActiveSessionProps {
  snapshot: SessionSnapshot;
  monitors: MonitorInfo[];
  displayName: string;
  initialMode?: "screen" | "whiteboard" | "terminal" | "files" | "record";
  onSnapshotChange: (snap: SessionSnapshot) => void;
  onEndSession: () => void;
}

export function ActiveSession({
  snapshot,
  monitors,
  displayName,
  initialMode = "screen",
  onSnapshotChange,
  onEndSession,
}: ActiveSessionProps) {
  const [sidebarTab, setSidebarTab] = useState<"session" | "files" | "timeline">(
    initialMode === "files" ? "files" : "session"
  );
  const [viewMode, setViewMode] = useState<"fit" | "original">("fit");
  const [selectedMonitor, setSelectedMonitor] = useState(monitors[0]?.id ?? "monitor-1");
  const [frameUrl, setFrameUrl] = useState<string>("");
  const [stageMode, setStageMode] = useState<"view" | "pointer" | "whiteboard" | "terminal">(
    initialMode === "whiteboard"
      ? "whiteboard"
      : initialMode === "terminal"
        ? "terminal"
        : "view"
  );
  const [recording, setRecording] = useState(initialMode === "record");
  const [strokes, setStrokes] = useState<WhiteboardStroke[]>([]);
  const drawingRef = useRef<WhiteboardStroke | null>(null);
  const [termInput, setTermInput] = useState("");
  const [termLog, setTermLog] = useState<string[]>([
    "RelayNest Consent-Gated Diagnostic Shell",
    "Requires Remote Control permission before commands execute. Type 'help' to begin.",
  ]);

  useEffect(() => {
    if (!snapshot.permissions.screen_view) {
      setFrameUrl("");
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const frame = await relaynestApi.captureScreenFrame(selectedMonitor);
        if (!cancelled) setFrameUrl(frame.data_url);
      } catch {
        // Sharing may have been stopped by host.
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 250);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [snapshot.permissions.screen_view, selectedMonitor]);

  const isHost = snapshot.local_role === "host";

  const handleStageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (
      isHost ||
      !snapshot.permissions.screen_view ||
      !snapshot.permissions.remote_control ||
      snapshot.permissions.control_paused
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const x_norm = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y_norm = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    void relaynestApi.dispatchRemoteInput({ kind: "mouse_move", x_norm, y_norm });
  };

  const handleStageClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (!snapshot.permissions.screen_view) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xNorm = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const yNorm = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

    if (
      stageMode === "view" &&
      !isHost &&
      snapshot.permissions.remote_control &&
      !snapshot.permissions.control_paused
    ) {
      void relaynestApi.dispatchRemoteInput({ kind: "mouse_move", x_norm: xNorm, y_norm: yNorm });
      void relaynestApi.dispatchRemoteInput({ kind: "mouse_button", button: "left", pressed: true });
      void relaynestApi.dispatchRemoteInput({ kind: "mouse_button", button: "left", pressed: false });
      return;
    }

    if (stageMode !== "pointer") return;
    const ann = await relaynestApi.addAnnotation(displayName, xNorm, yNorm);
    onSnapshotChange({
      ...snapshot,
      annotations: [...snapshot.annotations, ann],
      timeline: [
        ...snapshot.timeline,
        {
          id: crypto.randomUUID(),
          kind: "annotation_placed",
          actor: displayName,
          description: `Placed pointer #${ann.number}`,
          timestamp: new Date().toISOString(),
        },
      ],
    });
  };

  const handleWbMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (stageMode !== "whiteboard") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = {
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    };
    const stroke: WhiteboardStroke = {
      id: crypto.randomUUID(),
      points: [pt],
      color: "#a855f7",
    };
    drawingRef.current = stroke;
    setStrokes((prev) => [...prev, stroke]);
  };

  const handleWbMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (stageMode !== "whiteboard" || !drawingRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = {
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    };
    const activeId = drawingRef.current.id;
    drawingRef.current.points.push(pt);
    setStrokes((prev) =>
      prev.map((s) => (s.id === activeId ? { ...s, points: [...s.points, pt] } : s))
    );
  };

  const handleWbMouseUp = () => {
    drawingRef.current = null;
  };

  const handleRunTerminal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = termInput.trim();
    if (!cmd) return;
    setTermInput("");
    if (cmd === "clear") {
      setTermLog([]);
      return;
    }
    try {
      const out = await relaynestApi.runRemoteTerminalCommand(cmd);
      setTermLog((prev) => [...prev, out]);
    } catch (err) {
      setTermLog((prev) => [
        ...prev,
        `[Permission Blocked] ${err instanceof Error ? err.message : String(err)}`,
      ]);
    }
  };

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {(snapshot.permissions.remote_control || recording) && (
        <div
          style={{
            padding: "8px 18px",
            background: snapshot.permissions.remote_control
              ? "var(--warning-soft)"
              : "var(--danger-soft)",
            borderBottom: "1px solid var(--border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 13,
            fontWeight: 600,
            color: snapshot.permissions.remote_control ? "var(--warning)" : "var(--danger)",
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <ShieldAlert size={16} />
            {snapshot.permissions.remote_control
              ? snapshot.permissions.control_paused
                ? "Remote control is PAUSED"
                : "Remote control enabled — helper input is active"
              : "Session activity recording is ON"}
            {recording && snapshot.permissions.remote_control && (
              <span className="pill pill-danger" style={{ fontSize: 11 }}>
                ● REC
              </span>
            )}
          </span>

          {snapshot.permissions.remote_control && (
            <div style={{ display: "flex", gap: 8 }}>
              <button
                className="btn"
                style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={async () =>
                  onSnapshotChange(
                    await relaynestApi.pauseRemoteControl(!snapshot.permissions.control_paused)
                  )
                }
              >
                {snapshot.permissions.control_paused ? (
                  <>
                    <PlayCircle size={13} /> Resume Control
                  </>
                ) : (
                  <>
                    <PauseCircle size={13} /> Pause Control
                  </>
                )}
              </button>
              <button
                className="btn btn-danger"
                style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={async () =>
                  onSnapshotChange(await relaynestApi.decideRemoteControl(false))
                }
              >
                Revoke Control
              </button>
            </div>
          )}
        </div>
      )}

      <div className="workspace-grid">
        <section
          className="screen-stage"
          onClick={handleStageClick}
          onMouseMove={handleStageMouseMove}
          style={{
            cursor:
              stageMode === "whiteboard"
                ? "crosshair"
                : snapshot.permissions.screen_view && stageMode === "pointer"
                  ? "crosshair"
                  : "default",
          }}
        >
          {stageMode === "terminal" ? (
            <div
              style={{
                width: "100%",
                height: "100%",
                padding: 18,
                display: "flex",
                flexDirection: "column",
                background: "#090812",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12,
                }}
              >
                <span className="mono" style={{ fontSize: 13, color: "var(--accent)" }}>
                  <Terminal size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
                  Remote Diagnostic Terminal
                </span>
                <span
                  className={`pill ${
                    snapshot.permissions.remote_control ? "pill-warning" : "pill-danger"
                  }`}
                >
                  {snapshot.permissions.remote_control
                    ? "Control Granted — Ready"
                    : "Locked — Grant Remote Control First"}
                </span>
              </div>

              <div
                className="mono"
                style={{
                  flex: 1,
                  overflowY: "auto",
                  padding: 14,
                  borderRadius: 10,
                  background: "#05040a",
                  border: "1px solid var(--border-subtle)",
                  fontSize: 12.5,
                  lineHeight: 1.6,
                  whiteSpace: "pre-wrap",
                }}
              >
                {termLog.map((line, i) => (
                  <div key={i} style={{ marginBottom: 8 }}>
                    {line}
                  </div>
                ))}
              </div>

              <form onSubmit={handleRunTerminal} style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <input
                  className="input mono"
                  placeholder="Type a diagnostic command (help, status, monitors, permissions, ping)..."
                  value={termInput}
                  onChange={(e) => setTermInput(e.target.value)}
                />
                <button className="btn btn-primary" type="submit">
                  Run
                </button>
              </form>
            </div>
          ) : snapshot.permissions.screen_view || stageMode === "whiteboard" ? (
            <>
              {snapshot.permissions.screen_view && frameUrl ? (
                <img
                  src={frameUrl}
                  alt="Shared remote screen"
                  style={{
                    maxWidth: viewMode === "fit" ? "100%" : "none",
                    maxHeight: viewMode === "fit" ? "100%" : "none",
                    objectFit: "contain",
                    userSelect: "none",
                  }}
                />
              ) : (
                <div style={{ textAlign: "center", padding: 24, color: "var(--text-secondary)" }}>
                  {stageMode === "whiteboard"
                    ? "Collaborative Whiteboard Canvas — drag anywhere to sketch"
                    : "Starting screen stream…"}
                </div>
              )}

              {stageMode === "whiteboard" && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  onMouseDown={handleWbMouseDown}
                  onMouseMove={handleWbMouseMove}
                  onMouseUp={handleWbMouseUp}
                  onMouseLeave={handleWbMouseUp}
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                  }}
                >
                  {strokes.map((s) => (
                    <polyline
                      key={s.id}
                      fill="none"
                      stroke={s.color}
                      strokeWidth="0.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={s.points.map((p) => `${p.x},${p.y}`).join(" ")}
                    />
                  ))}
                </svg>
              )}

              {snapshot.annotations.map((ann) => (
                <div
                  key={ann.id}
                  style={{
                    position: "absolute",
                    left: `${ann.x_norm * 100}%`,
                    top: `${ann.y_norm * 100}%`,
                    transform: "translate(-50%, -50%)",
                    width: 30,
                    height: 30,
                    borderRadius: "50%",
                    background: "var(--accent-gradient)",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: 13,
                    display: "grid",
                    placeItems: "center",
                    boxShadow: "0 0 0 4px rgba(168,85,247,0.34)",
                    pointerEvents: "none",
                  }}
                  title={`Pointer #${ann.number} by ${ann.author_name}`}
                >
                  {ann.number}
                </div>
              ))}
            </>
          ) : (
            <div style={{ textAlign: "center", padding: 32, maxWidth: 420 }}>
              <Monitor size={36} color="var(--text-muted)" style={{ marginBottom: 12 }} />
              <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>
                Screen sharing is currently OFF
              </div>
              <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 18 }}>
                {isHost
                  ? "Nothing on your screen is visible yet. Click below when you are ready to share your selected display."
                  : "Waiting for the host to start screen sharing."}
              </p>
              {isHost && (
                <button
                  className="btn btn-primary"
                  onClick={async () =>
                    onSnapshotChange(await relaynestApi.toggleScreenSharing(true))
                  }
                >
                  Start Screen Sharing
                </button>
              )}
            </div>
          )}
        </section>

        <Sidebar
          snapshot={snapshot}
          activeTab={sidebarTab}
          onTabChange={setSidebarTab}
          onSendChat={async (text) => {
            const msg = await relaynestApi.sendChatMessage(displayName, text);
            onSnapshotChange({ ...snapshot, chat: [...snapshot.chat, msg] });
          }}
          onSendFile={async (fileName, contentsB64, sizeBytes) => {
            const item = await relaynestApi.queueOutgoingFile(fileName, contentsB64, sizeBytes);
            onSnapshotChange({ ...snapshot, transfers: [...snapshot.transfers, item] });
          }}
          onSimulateIncomingFile={async () => {
            const item = await relaynestApi.simulateIncomingFileOffer("diagnostic-report.txt", 4096);
            onSnapshotChange({ ...snapshot, transfers: [...snapshot.transfers, item] });
          }}
          onApproveTransfer={async (id) => {
            const updated = await relaynestApi.approveIncomingTransfer(id);
            onSnapshotChange({
              ...snapshot,
              transfers: snapshot.transfers.map((t) => (t.transfer_id === id ? updated : t)),
            });
          }}
          onRejectTransfer={async (id) => {
            const updated = await relaynestApi.rejectTransfer(id);
            onSnapshotChange({
              ...snapshot,
              transfers: snapshot.transfers.map((t) => (t.transfer_id === id ? updated : t)),
            });
          }}
          onCancelTransfer={async (id) => {
            const updated = await relaynestApi.cancelTransfer(id);
            onSnapshotChange({
              ...snapshot,
              transfers: snapshot.transfers.map((t) => (t.transfer_id === id ? updated : t)),
            });
          }}
        />
      </div>

      <footer className="footer-bar">
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            className="btn"
            onClick={() => setViewMode((m) => (m === "fit" ? "original" : "fit"))}
          >
            {viewMode === "fit" ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            View: {viewMode === "fit" ? "Fit" : "Original"}
          </button>

          <select
            className="input"
            style={{ width: "auto", padding: "7px 11px", fontSize: 13 }}
            value={selectedMonitor}
            onChange={async (e) => {
              setSelectedMonitor(e.target.value);
              await relaynestApi.selectMonitor(e.target.value);
            }}
          >
            {monitors.map((m) => (
              <option key={m.id} value={m.id}>
                Monitor: {m.name}
              </option>
            ))}
          </select>

          <button
            className={`btn ${stageMode === "view" ? "btn-primary" : ""}`}
            onClick={() => setStageMode("view")}
          >
            <Monitor size={14} /> View / Control
          </button>

          <button
            className={`btn ${stageMode === "pointer" ? "btn-primary" : ""}`}
            onClick={() => setStageMode("pointer")}
          >
            <MousePointerClick size={14} /> Pointers
          </button>

          <button
            className={`btn ${stageMode === "whiteboard" ? "btn-primary" : ""}`}
            onClick={() => setStageMode("whiteboard")}
          >
            <PenTool size={14} /> Whiteboard
          </button>

          <button
            className={`btn ${stageMode === "terminal" ? "btn-primary" : ""}`}
            onClick={() => setStageMode("terminal")}
          >
            <Terminal size={14} /> Terminal
          </button>

          {(snapshot.annotations.length > 0 || strokes.length > 0) && (
            <button
              className="btn"
              onClick={async () => {
                await relaynestApi.clearAnnotations();
                setStrokes([]);
                onSnapshotChange({ ...snapshot, annotations: [] });
              }}
            >
              <Eraser size={14} /> Clear
            </button>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            className={`btn ${recording ? "btn-danger" : ""}`}
            onClick={() => setRecording((r) => !r)}
            title="Toggle visible session audit recording"
          >
            <CircleDot size={14} /> {recording ? "Recording" : "Record"}
          </button>

          {!snapshot.permissions.remote_control && !isHost && (
            <button
              className="btn btn-warning"
              disabled={!snapshot.permissions.screen_view}
              onClick={async () =>
                onSnapshotChange(await relaynestApi.requestRemoteControl(displayName))
              }
            >
              Request Control
            </button>
          )}

          {isHost &&
            (snapshot.permissions.screen_view ? (
              <button
                className="btn btn-danger"
                onClick={async () => onSnapshotChange(await relaynestApi.stopSharing())}
              >
                <Square size={13} /> Stop Sharing
              </button>
            ) : (
              <button
                className="btn btn-primary"
                onClick={async () =>
                  onSnapshotChange(await relaynestApi.toggleScreenSharing(true))
                }
              >
                Start Sharing
              </button>
            ))}

          <button className="btn btn-danger" onClick={onEndSession}>
            End Session
          </button>
        </div>
      </footer>

      {snapshot.pending_control_request && (
        <PermissionDialog
          title="Remote control requested"
          description="The helper is asking for keyboard and mouse control of your computer. You can pause or revoke control immediately at any time."
          requesterName={snapshot.pending_control_request}
          confirmLabel="Grant Control"
          rejectLabel="Deny"
          warningNote="Only grant control to someone you trust and can see actively assisting you."
          onConfirm={async () =>
            onSnapshotChange(await relaynestApi.decideRemoteControl(true))
          }
          onReject={async () =>
            onSnapshotChange(await relaynestApi.decideRemoteControl(false))
          }
        />
      )}
    </div>
  );
}
