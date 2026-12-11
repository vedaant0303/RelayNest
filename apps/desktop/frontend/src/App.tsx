import {
  ArrowLeftRight,
  Bell,
  ChevronDown,
  Clock,
  Home as HomeIcon,
  Monitor,
  Moon,
  Settings,
  Sun,
  User,
  Users,
} from "lucide-react";
import { useState } from "react";
import { PermissionDialog } from "./components/PermissionDialog";
import { StatusIndicator } from "./components/StatusIndicator";
import { useSession } from "./hooks/useSession";
import { ActiveSession } from "./pages/ActiveSession";
import { CreateSession } from "./pages/CreateSession";
import { FileTransferPage } from "./pages/FileTransferPage";
import { Home } from "./pages/Home";
import { JoinSession } from "./pages/JoinSession";
import { MyDevices } from "./pages/MyDevices";
import { SessionHistory } from "./pages/SessionHistory";
import { SessionSummaryPage } from "./pages/SessionSummary";
import { SharedWithMe } from "./pages/SharedWithMe";
import { relaynestApi } from "./services/relaynestApi";
import type { TransferItem } from "./types/relaynest";

export function App() {
  const {
    route,
    setRoute,
    settings,
    updateSettings,
    identity,
    rotateOtp,
    devices,
    addDevice,
    removeDevice,
    snapshot,
    setSnapshot,
    summary,
    recentSessions,
    monitors,
    error,
    setError,
    startCreateSession,
    submitJoin,
    quickConnect,
    simulateIncomingJoin,
    decideJoin,
    endActiveSession,
  } = useSession();

  const [activeExtraMode, setActiveExtraMode] = useState<
    "screen" | "whiteboard" | "terminal" | "files" | "record"
  >("screen");
  const [standaloneTransfers, setStandaloneTransfers] = useState<TransferItem[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);

  const handleStartExtra = async (
    extra: "screen" | "files" | "terminal" | "whiteboard" | "record"
  ) => {
    if (extra === "files" && !snapshot) {
      setRoute("files");
      return;
    }
    setActiveExtraMode(extra);
    if (!snapshot) {
      await startCreateSession(settings.display_name, true);
    } else {
      setRoute("active");
    }
  };

  const navItems = [
    { id: "home" as const, label: "Home", icon: HomeIcon },
    { id: "devices" as const, label: "My Devices", icon: Monitor },
    { id: "shared" as const, label: "Shared With Me", icon: Users },
    { id: "files" as const, label: "File Transfer", icon: ArrowLeftRight },
    { id: "history" as const, label: "Session History", icon: Clock },
    { id: "settings" as const, label: "Settings", icon: Settings },
  ];

  const pageTitle = () => {
    switch (route) {
      case "home":
        return {
          title: "Welcome back!",
          sub: "Access, control, and collaborate on your devices securely.",
        };
      case "devices":
        return {
          title: "My Devices",
          sub: "Manage your authorized devices and start consent-protected sessions.",
        };
      case "shared":
        return {
          title: "Shared With Me",
          sub: "Enter a short-lived invite code to request access to a support room.",
        };
      case "files":
        return {
          title: "File Transfer",
          sub: "Review incoming and outgoing files before any bytes touch disk.",
        };
      case "history":
        return {
          title: "Session History",
          sub: "Audit timeline summaries for your recent support sessions.",
        };
      case "settings":
        return {
          title: "Settings",
          sub: "Configure your identity, signaling server, theme, and privacy defaults.",
        };
      case "active":
        return {
          title: `Active Workspace • ${snapshot?.invite_code ?? ""}`,
          sub: "Explicit consent active: screen, control, whiteboard, terminal & files.",
        };
      default:
        return {
          title: "RelayNest Session",
          sub: "Temporary room with visible host permission.",
        };
    }
  };

  const { title, sub } = pageTitle();
  const transfers = snapshot?.transfers ?? standaloneTransfers;

  return (
    <div className="desktop-frame">
      {/* Left Navigation Rail */}
      <aside className="left-rail">
        <div>
          <div className="rail-brand">
            <img
              src="/logo-mark.png"
              alt="RelayNest logo"
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                border: "1px solid rgba(56, 189, 248, 0.28)",
                boxShadow: "0 4px 14px rgba(56, 189, 248, 0.16)",
                flexShrink: 0,
              }}
            />
            <div>
              <div style={{ fontWeight: 700, fontSize: 16.5, letterSpacing: "-0.025em" }}>
                <span>Relay</span>
                <span className="brand-nest-gradient">Nest</span>
              </div>
              <div
                style={{
                  fontSize: 9.5,
                  letterSpacing: "0.14em",
                  color: "var(--text-muted)",
                  fontWeight: 600,
                }}
              >
                REMOTE WORKSPACE
              </div>
            </div>
          </div>

          <nav className="rail-nav">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                route === item.id ||
                (item.id === "home" &&
                  (route === "create" || route === "join" || route === "active" || route === "summary"));
              return (
                <button
                  key={item.id}
                  className={`rail-item ${isActive ? "active" : ""}`}
                  onClick={() => {
                    setError(null);
                    if (snapshot && route === "active" && item.id === "home") {
                      setRoute("active");
                    } else {
                      setRoute(item.id);
                    }
                  }}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {snapshot && snapshot.state === "active" && route !== "active" && (
            <button className="btn btn-primary" onClick={() => setRoute("active")}>
              Return to Active Session
            </button>
          )}

          <div className="rail-status-card">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 4,
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 7,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: "var(--success)",
                    boxShadow: "0 0 6px var(--success)",
                  }}
                />
                Service Running
              </span>
              <svg width="16" height="12" viewBox="0 0 16 12" fill="none" aria-hidden="true">
                <rect x="0" y="8" width="3" height="4" rx="1" fill="#22c55e" />
                <rect x="4.5" y="5" width="3" height="7" rx="1" fill="#22c55e" />
                <rect x="9" y="2" width="3" height="10" rx="1" fill="#22c55e" />
                <rect x="13.5" y="0" width="2.5" height="12" rx="1" fill="rgba(148,163,184,0.3)" />
              </svg>
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
              Ready for connections
            </div>
          </div>

          <div style={{ fontSize: 11, color: "var(--text-muted)", paddingLeft: 4 }}>
            v0.1.0-beta
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-area">
        <header className="main-header">
          <div>
            <h1 style={{ margin: 0, fontSize: 21, letterSpacing: "-0.02em" }}>{title}</h1>
            <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginTop: 3 }}>
              {sub}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12, position: "relative" }}>
            {snapshot && route === "active" && (
              <StatusIndicator
                connected={snapshot.state === "active"}
                quality={snapshot.connection_quality}
                fps={snapshot.fps}
                permissions={snapshot.permissions}
              />
            )}

            <button
              className="btn"
              style={{ padding: 9, borderRadius: 10, position: "relative" }}
              onClick={() => setShowNotifs((v) => !v)}
              aria-label="Notifications"
            >
              <Bell size={16} />
              {(snapshot?.pending_join || snapshot?.pending_control_request) && (
                <span
                  style={{
                    position: "absolute",
                    top: 6,
                    right: 6,
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: "var(--accent)",
                  }}
                />
              )}
            </button>

            <button
              className="btn"
              style={{ borderRadius: 999, padding: "6px 12px" }}
              onClick={() => setRoute("settings")}
            >
              <div
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: "50%",
                  background: "var(--bg-hover)",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <User size={13} />
              </div>
              <span>{settings.display_name}</span>
              <ChevronDown size={13} color="var(--text-muted)" />
            </button>

            {showNotifs && (
              <div
                className="card"
                style={{
                  position: "absolute",
                  right: 0,
                  top: 48,
                  width: 280,
                  padding: 14,
                  zIndex: 50,
                }}
              >
                <strong style={{ fontSize: 13 }}>Notifications</strong>
                <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 8 }}>
                  {snapshot?.pending_join
                    ? `Pending join from ${snapshot.pending_join.helper_name}`
                    : snapshot?.pending_control_request
                      ? `Control request from ${snapshot.pending_control_request}`
                      : "All permissions verified. No pending prompts."}
                </div>
              </div>
            )}
          </div>
        </header>

        {route === "active" && snapshot ? (
          <ActiveSession
            snapshot={snapshot}
            monitors={monitors}
            displayName={settings.display_name}
            initialMode={activeExtraMode}
            onSnapshotChange={setSnapshot}
            onEndSession={() => void endActiveSession()}
          />
        ) : (
          <div className="main-scroll">
            {route === "home" && (
              <Home
                identity={identity}
                devices={devices}
                onRotateOtp={() => void rotateOtp()}
                onQuickConnect={(id, otp) => void quickConnect(id, otp)}
                onCreateSession={() => void startCreateSession()}
                onStartExtra={(extra) => void handleStartExtra(extra)}
                onAddDevice={(name, os, remoteId) => void addDevice(name, os, remoteId)}
                onRemoveDevice={(id) => void removeDevice(id)}
              />
            )}

            {route === "devices" && (
              <MyDevices
                devices={devices}
                onConnect={(id, otp) => void quickConnect(id, otp)}
                onAddDevice={(name, os, remoteId) => void addDevice(name, os, remoteId)}
                onRemoveDevice={(id) => void removeDevice(id)}
              />
            )}

            {route === "shared" && (
              <SharedWithMe onJoinSession={() => setRoute("join")} />
            )}

            {route === "files" && (
              <FileTransferPage
                transfers={transfers}
                hasActiveSession={Boolean(snapshot)}
                onStartSessionForTransfer={() => void handleStartExtra("files")}
                onSendFile={async (fileName, contentsB64, sizeBytes) => {
                  if (snapshot) {
                    const item = await relaynestApi.queueOutgoingFile(
                      fileName,
                      contentsB64,
                      sizeBytes
                    );
                    setSnapshot({ ...snapshot, transfers: [...snapshot.transfers, item] });
                  } else {
                    setStandaloneTransfers((prev) => [
                      ...prev,
                      {
                        transfer_id: crypto.randomUUID(),
                        file_name: fileName,
                        size_bytes: sizeBytes,
                        bytes_transferred: sizeBytes,
                        sha256_hex: "0".repeat(64),
                        direction: "outgoing",
                        status: "pending_approval",
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString(),
                      },
                    ]);
                  }
                }}
                onSimulateIncoming={async () => {
                  if (snapshot) {
                    const item = await relaynestApi.simulateIncomingFileOffer(
                      "diagnostic-report.txt",
                      4096
                    );
                    setSnapshot({ ...snapshot, transfers: [...snapshot.transfers, item] });
                  } else {
                    setStandaloneTransfers((prev) => [
                      ...prev,
                      {
                        transfer_id: crypto.randomUUID(),
                        file_name: "diagnostic-report.txt",
                        size_bytes: 4096,
                        bytes_transferred: 0,
                        sha256_hex: "0".repeat(64),
                        direction: "incoming",
                        status: "pending_approval",
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString(),
                      },
                    ]);
                  }
                }}
                onApprove={async (id) => {
                  if (snapshot) {
                    const updated = await relaynestApi.approveIncomingTransfer(id);
                    setSnapshot({
                      ...snapshot,
                      transfers: snapshot.transfers.map((t) =>
                        t.transfer_id === id ? updated : t
                      ),
                    });
                  } else {
                    setStandaloneTransfers((prev) =>
                      prev.map((t) =>
                        t.transfer_id === id
                          ? {
                              ...t,
                              status: "completed",
                              bytes_transferred: t.size_bytes,
                              save_path: `${settings.default_save_dir}/${t.file_name}`,
                            }
                          : t
                      )
                    );
                  }
                }}
                onReject={async (id) => {
                  if (snapshot) {
                    const updated = await relaynestApi.rejectTransfer(id);
                    setSnapshot({
                      ...snapshot,
                      transfers: snapshot.transfers.map((t) =>
                        t.transfer_id === id ? updated : t
                      ),
                    });
                  } else {
                    setStandaloneTransfers((prev) =>
                      prev.map((t) => (t.transfer_id === id ? { ...t, status: "rejected" } : t))
                    );
                  }
                }}
                onCancel={async (id) => {
                  if (snapshot) {
                    const updated = await relaynestApi.cancelTransfer(id);
                    setSnapshot({
                      ...snapshot,
                      transfers: snapshot.transfers.map((t) =>
                        t.transfer_id === id ? updated : t
                      ),
                    });
                  } else {
                    setStandaloneTransfers((prev) =>
                      prev.map((t) => (t.transfer_id === id ? { ...t, status: "cancelled" } : t))
                    );
                  }
                }}
              />
            )}

            {route === "history" && <SessionHistory sessions={recentSessions} />}

            {route === "settings" && (
              <div className="card" style={{ padding: 24, maxWidth: 560 }}>
                <h3 style={{ margin: "0 0 16px" }}>Workspace Settings</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div>
                    <label style={{ display: "block", fontSize: 12, marginBottom: 6 }}>
                      Display Name
                    </label>
                    <input
                      className="input"
                      value={settings.display_name}
                      onChange={(e) =>
                        void updateSettings({ ...settings, display_name: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: 12, marginBottom: 6 }}>
                      Signaling Server URL
                    </label>
                    <input
                      className="input mono"
                      value={settings.signaling_url}
                      onChange={(e) =>
                        void updateSettings({ ...settings, signaling_url: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: 12, marginBottom: 6 }}>
                      Default Download Folder
                    </label>
                    <input
                      className="input mono"
                      value={settings.default_save_dir}
                      onChange={(e) =>
                        void updateSettings({ ...settings, default_save_dir: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: 12, marginBottom: 6 }}>Theme</label>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        className={`btn ${settings.theme === "dark" ? "btn-primary" : ""}`}
                        onClick={() => void updateSettings({ ...settings, theme: "dark" })}
                      >
                        <Moon size={14} /> Dark (Default)
                      </button>
                      <button
                        className={`btn ${settings.theme === "light" ? "btn-primary" : ""}`}
                        onClick={() => void updateSettings({ ...settings, theme: "light" })}
                      >
                        <Sun size={14} /> Light
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {route === "create" && snapshot && (
              <CreateSession
                snapshot={snapshot}
                onSimulateIncomingJoin={(name) => void simulateIncomingJoin(name)}
                onDecideJoin={(accepted) => void decideJoin(accepted)}
                onCancelSession={() =>
                  void endActiveSession("Cancelled before helper joined")
                }
              />
            )}

            {route === "join" && (
              <JoinSession
                defaultName={settings.display_name}
                snapshot={snapshot}
                error={error}
                onSubmitJoin={submitJoin}
                onEnterDemoActive={() => void decideJoin(true)}
                onBack={() => setRoute("home")}
              />
            )}

            {route === "summary" && summary && (
              <SessionSummaryPage
                summary={summary}
                onReturnHome={() => setRoute("home")}
              />
            )}
          </div>
        )}
      </div>

      {snapshot?.pending_join && route !== "create" && (
        <PermissionDialog
          title="Approve incoming connection?"
          description="Another computer entered your Relay ID and one-time password to request screen sharing and collaboration. Screen and control remain OFF until you allow them."
          requesterName={snapshot.pending_join.helper_name}
          confirmLabel="Accept & Open Session"
          rejectLabel="Reject"
          onConfirm={() => void decideJoin(true)}
          onReject={() => void decideJoin(false)}
        />
      )}
    </div>
  );
}
export default App;
