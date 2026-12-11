import {
  Check,
  Copy,
  FileUp,
  FolderOpen,
  Laptop,
  Monitor,
  MoreVertical,
  PenTool,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Users,
  Video,
  Zap,
} from "lucide-react";
import { useState } from "react";
import type { DeviceEntry, LocalIdentity } from "../types/relaynest";

interface HomeProps {
  identity: LocalIdentity;
  devices: DeviceEntry[];
  onRotateOtp: () => void;
  onQuickConnect: (remoteId: string, otp?: string) => void;
  onCreateSession: () => void;
  onStartExtra: (extra: "screen" | "files" | "terminal" | "whiteboard" | "record") => void;
  onAddDevice: (name: string, os: string, remoteId: string) => void;
  onRemoveDevice: (deviceId: string) => void;
}

export function Home({
  identity,
  devices,
  onRotateOtp,
  onQuickConnect,
  onCreateSession,
  onStartExtra,
  onAddDevice,
  onRemoveDevice,
}: HomeProps) {
  const [search, setSearch] = useState("");
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(devices[0]?.id ?? "");
  const [remoteIdInput, setRemoteIdInput] = useState("");
  const [remoteOtpInput, setRemoteOtpInput] = useState("");
  const [copiedId, setCopiedId] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newOs, setNewOs] = useState("Windows 11");
  const [newRemoteId, setNewRemoteId] = useState("");
  const [newOtp, setNewOtp] = useState("");
  const [connectTarget, setConnectTarget] = useState<DeviceEntry | null>(null);
  const [connectOtp, setConnectOtp] = useState("");
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  const filteredDevices = devices.filter(
    (d) =>
      d.name.toLowerCase().includes(search.toLowerCase()) ||
      d.os.toLowerCase().includes(search.toLowerCase()) ||
      d.remote_id.includes(search)
  );

  const handleCopyId = async () => {
    await navigator.clipboard?.writeText(identity.relay_id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1600);
  };

  const handleCreateDevice = (e: React.FormEvent, connectImmediately = false) => {
    e.preventDefault();
    if (!newName.trim() || !newRemoteId.trim()) return;
    const rid = newRemoteId.trim();
    const otp = newOtp.trim();
    onAddDevice(newName, newOs, rid);
    setNewName("");
    setNewRemoteId("");
    setNewOtp("");
    setShowAddModal(false);
    if (connectImmediately) {
      onQuickConnect(rid, otp);
    }
  };

  return (
    <div className="dashboard-grid">
      <div>
        {/* Hero Banner */}
        <section className="hero-banner">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 20,
              flexWrap: "wrap",
            }}
          >
            <div style={{ maxWidth: 440 }}>
              <h2 style={{ margin: 0, fontSize: 24, lineHeight: 1.25, letterSpacing: "-0.025em" }}>
                Your Remote Workspace,
                <br />
                <span className="brand-nest-gradient">Anywhere.</span>
              </h2>
              <p
                style={{
                  margin: "10px 0 0",
                  fontSize: 13.5,
                  color: "var(--text-secondary)",
                  lineHeight: 1.5,
                }}
              >
                Secure, fast, consent-first remote support—with visible permissions before anyone
                views or controls.
              </p>
            </div>

            {/* Official RelayNest Brand Emblem Showcase */}
            <div
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "10px 16px 10px 10px",
                borderRadius: 14,
                background: "rgba(7, 10, 30, 0.72)",
                border: "1px solid rgba(56, 189, 248, 0.22)",
                boxShadow: "0 10px 28px rgba(4, 8, 34, 0.55), inset 0 1px 0 rgba(255,255,255,0.06)",
                flexShrink: 0,
              }}
            >
              <img
                src="/logo-mark.png"
                alt="RelayNest"
                style={{
                  width: 82,
                  height: 82,
                  borderRadius: 12,
                  display: "block",
                }}
              />
              <div>
                <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.02em" }}>
                  <span style={{ color: "#f8fafc" }}>Relay</span>
                  <span className="brand-nest-gradient">Nest</span>
                </div>
                <div
                  style={{
                    fontSize: 9.5,
                    letterSpacing: "0.16em",
                    color: "#94a3b8",
                    marginTop: 2,
                    fontWeight: 600,
                  }}
                >
                  E2EE • CONSENT-FIRST
                </div>
                <div
                  style={{
                    marginTop: 8,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 11,
                    color: "#38bdf8",
                  }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      background: "#22c55e",
                      boxShadow: "0 0 6px #22c55e",
                    }}
                  />
                  TLS Relay Active
                </div>
              </div>
            </div>
          </div>

          <div className="hero-capabilities">
            <button className="cap-chip" onClick={onCreateSession}>
              <Monitor size={14} color="#a855f7" /> Remote Control
            </button>
            <button className="cap-chip" onClick={() => onStartExtra("files")}>
              <FileUp size={14} color="#818cf8" /> File Transfer
            </button>
            <button className="cap-chip" onClick={onCreateSession}>
              <Zap size={14} color="#c084fc" /> Low Latency
            </button>
            <button className="cap-chip" onClick={() => onStartExtra("whiteboard")}>
              <Users size={14} color="#a855f7" /> Collaborate
            </button>
            <button className="cap-chip" onClick={() => onStartExtra("record")}>
              <Video size={14} color="#f43f5e" /> Session Record
            </button>
          </div>
        </section>

        {/* My Devices Card */}
        <section className="card" style={{ padding: 18 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              marginBottom: 14,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <Monitor size={17} color="var(--accent)" />
              <strong style={{ fontSize: 15 }}>My Devices</strong>
              <span style={{ color: "var(--text-muted)", fontSize: 13 }}>
                ({filteredDevices.length})
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ position: "relative", width: 200 }}>
                <Search
                  size={14}
                  color="var(--text-muted)"
                  style={{ position: "absolute", left: 10, top: 11 }}
                />
                <input
                  className="input"
                  style={{ paddingLeft: 32, paddingTop: 7, paddingBottom: 7, fontSize: 12.5 }}
                  placeholder="Search devices..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <button className="btn btn-primary" onClick={() => setShowAddModal(true)}>
                <Plus size={14} /> Add Device
              </button>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {filteredDevices.length === 0 ? (
              <div
                style={{
                  padding: "22px 16px",
                  borderRadius: 12,
                  border: "1px dashed var(--border-subtle)",
                  textAlign: "center",
                  color: "var(--text-secondary)",
                  fontSize: 13,
                }}
              >
                {devices.length === 0
                  ? "No saved devices yet. Click + Add Device to save a trusted computer, or share an invite code to connect."
                  : "No saved devices match your search."}
              </div>
            ) : (
              filteredDevices.map((dev) => {
              const isSelected = selectedDeviceId === dev.id;
              return (
                <div
                  key={dev.id}
                  className={`device-row ${isSelected ? "selected" : ""}`}
                  onClick={() => setSelectedDeviceId(dev.id)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div
                      style={{
                        width: 58,
                        height: 40,
                        borderRadius: 8,
                        background: dev.online
                          ? "linear-gradient(135deg, #2563eb, #6d28d9)"
                          : "var(--bg-surface)",
                        border: "1px solid var(--border-subtle)",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      <Laptop size={18} color={dev.online ? "#fff" : "var(--text-muted)"} />
                    </div>

                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{dev.name}</div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 12,
                          color: "var(--text-secondary)",
                          marginTop: 3,
                        }}
                      >
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: "50%",
                            background: dev.online ? "var(--success)" : "var(--text-muted)",
                          }}
                        />
                        <span>
                          {dev.online
                            ? `Online • ${dev.os}`
                            : `Offline • Last seen ${dev.last_seen}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 10, position: "relative" }}>
                    {dev.online && dev.latency_ms !== null && (
                      <span className="pill mono" style={{ fontSize: 11.5 }}>
                        <svg width="14" height="10" viewBox="0 0 14 10" fill="none" aria-hidden="true">
                          <rect x="0" y="6" width="2.5" height="4" rx="0.8" fill="#22c55e" />
                          <rect x="3.8" y="3.5" width="2.5" height="6.5" rx="0.8" fill="#22c55e" />
                          <rect x="7.6" y="1" width="2.5" height="9" rx="0.8" fill="#22c55e" />
                        </svg>
                        {dev.latency_ms} ms
                      </span>
                    )}

                    <button
                      className="btn"
                      style={{ padding: "5px 10px", fontSize: 12 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConnectTarget(dev);
                        setConnectOtp("");
                      }}
                    >
                      Connect
                    </button>

                    <button
                      className="btn"
                      style={{ padding: 6 }}
                      aria-label="Device actions"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpenId((cur) => (cur === dev.id ? null : dev.id));
                      }}
                    >
                      <MoreVertical size={14} />
                    </button>

                    {menuOpenId === dev.id && (
                      <div
                        className="card"
                        style={{
                          position: "absolute",
                          right: 0,
                          top: 38,
                          padding: 6,
                          zIndex: 20,
                          minWidth: 150,
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          className="btn btn-danger"
                          style={{ width: "100%", padding: "6px 10px", fontSize: 12 }}
                          onClick={() => {
                            onRemoveDevice(dev.id);
                            setMenuOpenId(null);
                          }}
                        >
                          Remove Device
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
            )}
          </div>
        </section>
      </div>

      {/* Right Rail */}
      <aside style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {/* Your ID & One-time password */}
        <section className="card card-glow" style={{ padding: 16 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 6,
            }}
          >
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                color: "var(--text-secondary)",
                fontWeight: 600,
              }}
            >
              <Sparkles size={13} color="var(--accent-bright)" /> Your ID
            </span>

            <button
              className="btn"
              style={{ padding: "4px 7px" }}
              onClick={handleCopyId}
              title="Copy your Relay ID"
            >
              {copiedId ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}
            </button>
          </div>

          <div
            className="mono"
            style={{ fontSize: 22, fontWeight: 700, letterSpacing: "0.04em", marginBottom: 12 }}
          >
            {identity.relay_id}
          </div>

          <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginBottom: 6 }}>
            One-time password
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "8px 11px",
              borderRadius: 8,
              background: "rgba(8, 9, 13, 0.7)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <span className="mono" style={{ fontSize: 15, fontWeight: 700, letterSpacing: "0.14em" }}>
              {identity.one_time_password}
            </span>
            <button
              className="btn"
              style={{ padding: 5 }}
              onClick={onRotateOtp}
              title="Generate new one-time password"
            >
              <RefreshCw size={12} />
            </button>
          </div>

          <button
            className="btn"
            style={{ width: "100%", marginTop: 10 }}
            onClick={onCreateSession}
          >
            Create Invite Room
          </button>
        </section>

        {/* Quick Connect */}
        <section className="card" style={{ padding: 16 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              fontWeight: 600,
              fontSize: 13.5,
              marginBottom: 10,
            }}
          >
            <Zap size={14} color="var(--accent-bright)" /> Quick Connect
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onQuickConnect(remoteIdInput, remoteOtpInput);
            }}
            style={{ display: "flex", flexDirection: "column", gap: 8 }}
          >
            <input
              className="input mono"
              placeholder="Enter remote ID or RN-XXXX"
              value={remoteIdInput}
              onChange={(e) => setRemoteIdInput(e.target.value)}
            />
            <input
              className="input mono"
              placeholder="One-time password (e.g. 4 R Z 4 P 2)"
              value={remoteOtpInput}
              onChange={(e) => setRemoteOtpInput(e.target.value.toUpperCase())}
            />
            <button className="btn btn-primary" type="submit" style={{ width: "100%", marginTop: 2 }}>
              <Send size={13} /> Connect
            </button>
          </form>
        </section>

        {/* Extras */}
        <section className="card" style={{ padding: 16 }}>
          <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 10 }}>Extras</div>
          <div className="extras-grid">
            <button className="extra-tile" onClick={() => onStartExtra("screen")}>
              <Users size={14} color="var(--accent-bright)" /> Share Screen
            </button>
            <button className="extra-tile" onClick={() => onStartExtra("files")}>
              <FolderOpen size={14} color="#818cf8" /> Transfer Files
            </button>
            <button className="extra-tile" onClick={() => onStartExtra("terminal")}>
              <Terminal size={14} color="#c084fc" /> Remote Shell
            </button>
            <button className="extra-tile" onClick={() => onStartExtra("whiteboard")}>
              <PenTool size={14} color="#a78bfa" /> Whiteboard
            </button>
          </div>

          <div
            style={{
              marginTop: 10,
              fontSize: 11,
              color: "var(--text-muted)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <ShieldAlert size={12} color="var(--success)" />
            Consent-first: explicit approval required.
          </div>
        </section>
      </aside>

      {showAddModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="card modal-panel" onSubmit={(e) => handleCreateDevice(e, true)}>
            <h3 style={{ margin: "0 0 14px" }}>Add & Connect Device</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, marginBottom: 5 }}>
                  Device Name
                </label>
                <input
                  className="input"
                  placeholder="My-Laptop"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, marginBottom: 5 }}>
                  Operating System
                </label>
                <select
                  className="input"
                  value={newOs}
                  onChange={(e) => setNewOs(e.target.value)}
                >
                  <option value="Windows 11">Windows 11</option>
                  <option value="macOS">macOS</option>
                  <option value="Ubuntu 24.04">Ubuntu 24.04</option>
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, marginBottom: 5 }}>
                  Remote Relay ID
                </label>
                <input
                  className="input mono"
                  placeholder="198 669 905"
                  value={newRemoteId}
                  onChange={(e) => setNewRemoteId(e.target.value)}
                  required
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, marginBottom: 5 }}>
                  One-time password (to send connection request now)
                </label>
                <input
                  className="input mono"
                  placeholder="4 R Z 4 P 2"
                  value={newOtp}
                  onChange={(e) => setNewOtp(e.target.value.toUpperCase())}
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 }}>
              <button className="btn" type="button" onClick={() => setShowAddModal(false)}>
                Cancel
              </button>
              <button
                className="btn"
                type="button"
                onClick={(e) => handleCreateDevice(e as unknown as React.FormEvent, false)}
              >
                Save Only
              </button>
              <button className="btn btn-primary" type="submit">
                Save & Request Connect
              </button>
            </div>
          </form>
        </div>
      )}

      {connectTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form
            className="card modal-panel"
            onSubmit={(e) => {
              e.preventDefault();
              onQuickConnect(connectTarget.remote_id, connectOtp);
              setConnectTarget(null);
            }}
          >
            <h3 style={{ margin: "0 0 8px" }}>Connect to {connectTarget.name}</h3>
            <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--text-secondary)" }}>
              Enter the one-time password shown on <strong>{connectTarget.name}</strong> (ID:{" "}
              <span className="mono">{connectTarget.remote_id}</span>) to send a screen & file
              session request.
            </p>
            <input
              className="input mono"
              placeholder="One-time password (e.g. 4 R Z 4 P 2)"
              value={connectOtp}
              onChange={(e) => setConnectOtp(e.target.value.toUpperCase())}
              required
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
              <button className="btn" type="button" onClick={() => setConnectTarget(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" type="submit">
                Send Connection Request
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
