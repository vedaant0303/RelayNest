import { Laptop, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { DeviceEntry } from "../types/relaynest";

interface MyDevicesProps {
  devices: DeviceEntry[];
  onConnect: (remoteId: string, otp?: string) => void;
  onAddDevice: (name: string, os: string, remoteId: string) => void;
  onRemoveDevice: (id: string) => void;
}

export function MyDevices({ devices, onConnect, onAddDevice, onRemoveDevice }: MyDevicesProps) {
  const [name, setName] = useState("");
  const [os, setOs] = useState("Windows 11");
  const [remoteId, setRemoteId] = useState("");
  const [connectTarget, setConnectTarget] = useState<DeviceEntry | null>(null);
  const [connectOtp, setConnectOtp] = useState("");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card" style={{ padding: 20 }}>
        <h3 style={{ margin: "0 0 12px" }}>Register Owned Device</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            onAddDevice(name, os, remoteId || "512 904 118");
            setName("");
            setRemoteId("");
          }}
          style={{ display: "grid", gridTemplateColumns: "1fr 180px 180px auto", gap: 10 }}
        >
          <input
            className="input"
            placeholder="Device name (e.g. Office-Laptop)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <select className="input" value={os} onChange={(e) => setOs(e.target.value)}>
            <option value="Windows 11">Windows 11</option>
            <option value="macOS">macOS</option>
            <option value="Ubuntu 24.04">Ubuntu 24.04</option>
          </select>
          <input
            className="input mono"
            placeholder="Relay ID"
            value={remoteId}
            onChange={(e) => setRemoteId(e.target.value)}
          />
          <button className="btn btn-primary" type="submit">
            <Plus size={14} /> Add
          </button>
        </form>
      </div>

      <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }}>
        {devices.length === 0 ? (
          <div style={{ fontSize: 13.5, color: "var(--text-secondary)", textAlign: "center", padding: 16 }}>
            No saved devices yet. Add a computer above to keep it in your local device list.
          </div>
        ) : (
          devices.map((dev) => (
          <div key={dev.id} className="device-row">
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <Laptop size={18} color="var(--accent)" />
              <div>
                <div style={{ fontWeight: 600 }}>{dev.name}</div>
                <div className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  ID: {dev.remote_id} • {dev.os}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className={`pill ${dev.online ? "pill-success" : ""}`}>
                {dev.online ? `Online (${dev.latency_ms ?? 15} ms)` : `Offline (${dev.last_seen})`}
              </span>
              <button className="btn btn-primary" onClick={() => { setConnectTarget(dev); setConnectOtp(""); }}>
                Request Session
              </button>
              <button className="btn btn-danger" onClick={() => onRemoveDevice(dev.id)}>
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))
        )}
      </div>

      {connectTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form
            className="card modal-panel"
            onSubmit={(e) => {
              e.preventDefault();
              onConnect(connectTarget.remote_id, connectOtp);
              setConnectTarget(null);
            }}
          >
            <h3 style={{ margin: "0 0 8px" }}>Connect to {connectTarget.name}</h3>
            <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--text-secondary)" }}>
              Enter the one-time password shown on <strong>{connectTarget.name}</strong> (ID:{" "}
              <span className="mono">{connectTarget.remote_id}</span>).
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
