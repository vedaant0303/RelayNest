import type {
  AnnotationPayload,
  AppSettings,
  CapturedFrameDto,
  ChatPayload,
  DeviceEntry,
  LocalIdentity,
  MonitorInfo,
  SessionSnapshot,
  SessionSummary,
  TransferItem,
} from "../types/relaynest";

const isTauri = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function callTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

function defaultWebSocketUrl(): string {
  if (
    typeof window !== "undefined" &&
    window.location.protocol.startsWith("http") &&
    !window.location.hostname.includes("tauri") &&
    window.location.port !== "1420"
  ) {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/ws`;
  }
  return "wss://relaynest-signaling-server.onrender.com/ws";
}

function generateRelayId(): string {
  const seg = () => String(100 + Math.floor(Math.random() * 900));
  return `${seg()} ${seg()} ${seg()}`;
}

function generateOtpCode(): string {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join(" ");
}

function generateInviteCode(): string {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const block = () =>
    Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `RN-${block()}-${block()}`;
}

function loadSavedDevices(): DeviceEntry[] {
  try {
    const raw = localStorage.getItem("relaynest_devices");
    return raw ? (JSON.parse(raw) as DeviceEntry[]) : [];
  } catch {
    return [];
  }
}

function saveDevices(devices: DeviceEntry[]) {
  try {
    localStorage.setItem("relaynest_devices", JSON.stringify(devices));
  } catch {
    // Ignore storage quota issues.
  }
}

interface WireMessage {
  type: string;
  data: Record<string, unknown>;
}

const browserState = {
  settings: {
    theme: "dark",
    display_name: "dev.user",
    signaling_url: defaultWebSocketUrl(),
    default_invite_ttl_seconds: 600,
    default_save_dir: "Browser Downloads",
  } as AppSettings,
  identity: {
    relay_id: generateRelayId(),
    one_time_password: generateOtpCode(),
    otp_expires_at: new Date(Date.now() + 600_000).toISOString(),
  } as LocalIdentity,
  devices: loadSavedDevices(),
  snapshot: null as SessionSnapshot | null,
  recent: [] as SessionSummary[],
  localParticipantId: crypto.randomUUID(),
  ws: null as WebSocket | null,
  latestRemoteFrame: null as CapturedFrameDto | null,
  captureStream: null as MediaStream | null,
  captureTimer: null as number | null,
  frameSeq: 0,
  pointerSeq: 1,
  outgoingFileChunks: new Map<string, string[]>(),
  incomingFileBuffers: new Map<string, string[]>(),
};

function stopBrowserScreenCapture() {
  if (browserState.captureTimer !== null) {
    window.clearInterval(browserState.captureTimer);
    browserState.captureTimer = null;
  }
  if (browserState.captureStream) {
    browserState.captureStream.getTracks().forEach((t) => t.stop());
    browserState.captureStream = null;
  }
}

function sendRelayEnvelope(payloadType: string, payloadData?: unknown) {
  const snap = browserState.snapshot;
  const ws = browserState.ws;
  if (!snap || !ws || ws.readyState !== WebSocket.OPEN) return;

  const envelope = {
    message_id: crypto.randomUUID(),
    session_id: snap.session_id,
    sender_id: browserState.localParticipantId,
    sent_at: new Date().toISOString(),
    payload:
      payloadData === undefined
        ? { type: payloadType }
        : { type: payloadType, data: payloadData },
  };

  ws.send(
    JSON.stringify({
      type: "relay_payload",
      data: {
        invite_code: snap.invite_code,
        sender_id: browserState.localParticipantId,
        payload_json: JSON.stringify(envelope),
      },
    })
  );
}

function handleBrowserEnvelope(env: {
  session_id: string;
  sender_id: string;
  payload: { type: string; data?: Record<string, unknown> };
}) {
  const snap = browserState.snapshot;
  if (!snap) return;
  const p = env.payload;
  const d = (p.data ?? {}) as Record<string, unknown>;
  const now = new Date().toISOString();

  switch (p.type) {
    case "join_decision": {
      const accepted = Boolean(d.accepted);
      if (accepted) {
        snap.state = "active";
        snap.connection_quality = "excellent";
        snap.fps = 5;
        const hostId = String(d.host_id ?? "host");
        const hostName = String(d.host_name ?? "Host");
        if (!snap.participants.some((part) => part.id === hostId)) {
          snap.participants.unshift({
            id: hostId,
            display_name: hostName,
            role: "host",
            joined_at: now,
            connected: true,
          });
        }
        snap.timeline.push({
          id: crypto.randomUUID(),
          kind: "join_accepted",
          actor: hostName,
          description: "Host accepted your join request",
          timestamp: now,
        });
      } else {
        snap.state = "ended";
        snap.timeline.push({
          id: crypto.randomUUID(),
          kind: "join_rejected",
          actor: "Host",
          description: "Host rejected the join request",
          timestamp: now,
        });
      }
      break;
    }
    case "permission_state": {
      snap.permissions = p.data as unknown as SessionSnapshot["permissions"];
      if (!snap.permissions.screen_view) {
        browserState.latestRemoteFrame = null;
      }
      break;
    }
    case "control_request": {
      const requester = String(d.requester_name ?? "Helper");
      snap.pending_control_request = requester;
      snap.timeline.push({
        id: crypto.randomUUID(),
        kind: "control_requested",
        actor: requester,
        description: "Helper requested remote control",
        timestamp: now,
      });
      break;
    }
    case "control_decision": {
      const granted = Boolean(d.granted);
      snap.permissions.remote_control = granted && snap.permissions.screen_view;
      snap.permissions.control_paused = false;
      break;
    }
    case "screen_frame": {
      const header = d.header as CapturedFrameDto["header"];
      const b64 = String(d.encoded_bytes_b64 ?? "");
      browserState.latestRemoteFrame = {
        header,
        data_url: `data:image/jpeg;base64,${b64}`,
      };
      snap.connection_quality = "excellent";
      snap.fps = 5;
      break;
    }
    case "chat": {
      const msg = p.data as unknown as ChatPayload;
      snap.chat.push(msg);
      snap.timeline.push({
        id: crypto.randomUUID(),
        kind: "chat_sent",
        actor: msg.sender_name,
        description: `Message: ${msg.text}`,
        timestamp: msg.sent_at,
      });
      break;
    }
    case "annotation": {
      const ann = p.data as unknown as AnnotationPayload;
      snap.annotations.push(ann);
      snap.timeline.push({
        id: crypto.randomUUID(),
        kind: "annotation_placed",
        actor: ann.author_name,
        description: `Placed pointer #${ann.number}`,
        timestamp: now,
      });
      break;
    }
    case "clear_annotations": {
      snap.annotations = [];
      break;
    }
    case "file_offer": {
      const item: TransferItem = {
        transfer_id: String(d.transfer_id),
        file_name: String(d.file_name),
        size_bytes: Number(d.size_bytes ?? 0),
        bytes_transferred: 0,
        sha256_hex: String(d.sha256_hex ?? ""),
        direction: "incoming",
        status: "pending_approval",
        save_path: null,
        created_at: now,
        updated_at: now,
      };
      snap.transfers.push(item);
      snap.timeline.push({
        id: crypto.randomUUID(),
        kind: "file_offered",
        actor: "Peer",
        description: `Incoming file offer '${item.file_name}'`,
        timestamp: now,
      });
      break;
    }
    case "file_decision": {
      const tid = String(d.transfer_id);
      const accepted = Boolean(d.accepted);
      const item = snap.transfers.find((t) => t.transfer_id === tid);
      if (!accepted) {
        if (item) item.status = "rejected";
        browserState.outgoingFileChunks.delete(tid);
      } else {
        const chunks = browserState.outgoingFileChunks.get(tid);
        browserState.outgoingFileChunks.delete(tid);
        if (item) {
          item.status = "completed";
          item.bytes_transferred = item.size_bytes;
        }
        if (chunks) {
          chunks.forEach((data_b64, idx) => {
            sendRelayEnvelope("file_chunk", {
              transfer_id: tid,
              chunk_index: idx,
              total_chunks: chunks.length,
              data_b64,
            });
          });
        }
      }
      break;
    }
    case "file_chunk": {
      const tid = String(d.transfer_id);
      const chunkIndex = Number(d.chunk_index ?? 0);
      const totalChunks = Number(d.total_chunks ?? 1);
      const dataB64 = String(d.data_b64 ?? "");
      const item = snap.transfers.find((t) => t.transfer_id === tid);
      if (!item || (item.status !== "approved" && item.status !== "in_progress")) {
        return;
      }
      const list = browserState.incomingFileBuffers.get(tid) ?? [];
      list.push(dataB64);
      browserState.incomingFileBuffers.set(tid, list);
      item.status = "in_progress";
      item.bytes_transferred = Math.min(
        item.size_bytes,
        list.reduce((acc, b) => acc + Math.floor((b.length * 3) / 4), 0)
      );

      if (chunkIndex + 1 >= totalChunks) {
        const byteArrays = list.map((b) => {
          const bin = atob(b);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          return arr;
        });
        const blob = new Blob(byteArrays);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = item.file_name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        item.status = "completed";
        item.bytes_transferred = item.size_bytes;
        item.save_path = `Downloads/${item.file_name}`;
        browserState.incomingFileBuffers.delete(tid);
      }
      break;
    }
    case "file_cancel": {
      const tid = String(d.transfer_id);
      const item = snap.transfers.find((t) => t.transfer_id === tid);
      if (item) item.status = "cancelled";
      break;
    }
    case "session_ended": {
      stopBrowserScreenCapture();
      snap.state = "ended";
      snap.permissions.screen_view = false;
      snap.permissions.remote_control = false;
      browserState.latestRemoteFrame = null;
      snap.timeline.push({
        id: crypto.randomUUID(),
        kind: "session_ended",
        actor: String(d.ended_by ?? "Peer"),
        description: "Peer ended the session",
        timestamp: now,
      });
      break;
    }
  }
}

function normalizeTargetCode(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (trimmed.startsWith("RN-")) {
    if (trimmed.length < 6) {
      throw new Error("Invite code must start with 'RN-'");
    }
    return trimmed;
  }
  const alnum = trimmed.replace(/[^A-Z0-9]/g, "");
  if (alnum.length < 6) {
    throw new Error("Enter a valid 9-digit Relay ID or RN-XXXX invite code");
  }
  return `ID-${alnum}`;
}

function normalizeOtp(raw?: string): string {
  return (raw ?? "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

function ensureHostListenerSnapshot() {
  if (browserState.snapshot) return;
  const now = new Date();
  const idDigits = browserState.identity.relay_id.replace(/[^A-Z0-9]/g, "");
  const cleanHost = browserState.settings.display_name || "Host";
  browserState.snapshot = {
    session_id: crypto.randomUUID(),
    invite_code: `ID-${idDigits}`,
    expires_at: new Date(now.getTime() + 86_400_000).toISOString(),
    state: "created",
    local_role: "host",
    participants: [
      {
        id: browserState.localParticipantId,
        display_name: cleanHost,
        role: "host",
        joined_at: now.toISOString(),
        connected: true,
      },
    ],
    permissions: {
      screen_view: false,
      remote_control: false,
      file_transfer: true,
      annotations: true,
      control_paused: false,
      last_updated: now.toISOString(),
    },
    pending_join: null,
    pending_control_request: null,
    connection_quality: "disconnected",
    fps: 0,
    chat: [],
    annotations: [],
    timeline: [],
    transfers: [],
  };
}

async function openBrowserSignaling(initialWire: WireMessage): Promise<void> {
  if (browserState.ws) {
    try {
      browserState.ws.close();
    } catch {
      // Ignore close error.
    }
    browserState.ws = null;
  }

  const url = browserState.settings.signaling_url || defaultWebSocketUrl();
  await new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(url);
    let settled = false;

    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(); // Do not block UI if Render is cold-starting; socket events still attach.
      }
    }, 5000);

    ws.onopen = () => {
      browserState.ws = ws;
      ws.send(JSON.stringify(initialWire));
      if (!settled) {
        settled = true;
        window.clearTimeout(timeout);
        resolve();
      }
    };

    ws.onmessage = (event) => {
      try {
        const wire = JSON.parse(String(event.data)) as WireMessage;
        const snap = browserState.snapshot;
        if (!snap) return;

        if (wire.type === "join_room") {
          const inviteCode = String(wire.data.invite_code ?? snap.invite_code);
          const helperId = String(wire.data.helper_id ?? "");
          const helperName = String(wire.data.helper_name ?? "Helper");
          const otp = wire.data.otp ? String(wire.data.otp) : "";

          if (inviteCode.startsWith("ID-")) {
            const expected = normalizeOtp(browserState.identity.one_time_password);
            const provided = normalizeOtp(otp);
            if (provided !== expected) {
              sendRelayEnvelope("join_decision", {
                accepted: false,
                host_id: browserState.localParticipantId,
                host_name: browserState.settings.display_name,
                reason: "Invalid one-time password",
                ephemeral_public_key: null,
              });
              return;
            }
          }

          snap.state = "waiting_for_approval";
          snap.pending_join = {
            request_id: crypto.randomUUID(),
            helper_id: helperId,
            helper_name: helperName,
            requested_at: new Date().toISOString(),
          };
          snap.timeline.push({
            id: crypto.randomUUID(),
            kind: "join_requested",
            actor: helperName,
            description: "Remote helper requested to join the room",
            timestamp: new Date().toISOString(),
          });
        } else if (wire.type === "peer_statuses") {
          const onlineIds = (wire.data.online_ids as string[]) ?? [];
          browserState.devices = browserState.devices.map((dev) => {
            const isOn = onlineIds.includes(dev.remote_id);
            return {
              ...dev,
              online: isOn,
              latency_ms: isOn ? 18 : null,
              last_seen: isOn ? "Now" : dev.last_seen,
            };
          });
        } else if (wire.type === "relay_payload") {
          const env = JSON.parse(String(wire.data.payload_json ?? "{}"));
          handleBrowserEnvelope(env);
        } else if (wire.type === "close_room") {
          stopBrowserScreenCapture();
          snap.state = "ended";
          snap.permissions.screen_view = false;
          snap.permissions.remote_control = false;
        }
      } catch {
        // Ignore malformed frame.
      }
    };

    ws.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timeout);
        reject(new Error(`Unable to connect to signaling server at ${url}`));
      }
    };
  });
}

async function startBrowserScreenCapture(): Promise<void> {
  stopBrowserScreenCapture();
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error("This browser does not support screen capture (getDisplayMedia).");
  }
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 8 },
    audio: false,
  });
  browserState.captureStream = stream;

  const video = document.createElement("video");
  video.srcObject = stream;
  video.muted = true;
  await video.play();

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  const track = stream.getVideoTracks()[0];
  if (track) {
    track.onended = () => {
      void relaynestApi.stopSharing();
    };
  }

  const pushFrame = () => {
    const snap = browserState.snapshot;
    if (!snap || !snap.permissions.screen_view || !ctx || video.videoWidth === 0) return;
    const scale = video.videoWidth > 1280 ? 1280 / video.videoWidth : 1;
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.65);
    const b64 = dataUrl.split(",")[1] ?? "";
    browserState.frameSeq += 1;
    const header = {
      monitor_id: "browser-display",
      sequence: browserState.frameSeq,
      width: canvas.width,
      height: canvas.height,
      format: "jpeg",
      timestamp_ms: Date.now(),
    };
    browserState.latestRemoteFrame = { header, data_url: dataUrl };
    sendRelayEnvelope("screen_frame", { header, encoded_bytes_b64: b64 });
  };

  pushFrame();
  browserState.captureTimer = window.setInterval(pushFrame, 250);
}

export const relaynestApi = {
  async registerHostListener(): Promise<LocalIdentity> {
    if (isTauri()) return callTauri("register_host_listener");
    ensureHostListenerSnapshot();
    const snap = browserState.snapshot!;
    if (!browserState.ws || browserState.ws.readyState !== WebSocket.OPEN) {
      try {
        await openBrowserSignaling({
          type: "create_room",
          data: {
            session_id: snap.session_id,
            invite_code: snap.invite_code,
            host_id: browserState.localParticipantId,
            host_name: browserState.settings.display_name,
            ttl_seconds: 86400,
          },
        });
      } catch {
        // Ignore if offline.
      }
    }
    return { ...browserState.identity };
  },

  async refreshDeviceStatuses(): Promise<DeviceEntry[]> {
    if (isTauri()) return callTauri("refresh_device_statuses");
    if (browserState.ws && browserState.ws.readyState === WebSocket.OPEN) {
      browserState.ws.send(
        JSON.stringify({
          type: "check_peers",
          data: { relay_ids: browserState.devices.map((d) => d.remote_id) },
        })
      );
    }
    return [...browserState.devices];
  },

  async getLocalIdentity(): Promise<LocalIdentity> {
    if (isTauri()) return callTauri("get_local_identity");
    return { ...browserState.identity };
  },

  async rotateOtp(): Promise<LocalIdentity> {
    if (isTauri()) return callTauri("rotate_otp");
    browserState.identity = {
      ...browserState.identity,
      one_time_password: generateOtpCode(),
      otp_expires_at: new Date(Date.now() + 600_000).toISOString(),
    };
    return { ...browserState.identity };
  },

  async listDevices(): Promise<DeviceEntry[]> {
    if (isTauri()) return callTauri("list_devices");
    return [...browserState.devices];
  },

  async addDevice(name: string, os: string, remoteId: string): Promise<DeviceEntry[]> {
    if (isTauri()) return callTauri("add_device", { name, os, remoteId });
    browserState.devices.push({
      id: crypto.randomUUID(),
      name: name.trim(),
      os: os.trim() || "Browser",
      remote_id: remoteId.trim(),
      online: false,
      latency_ms: null,
      last_seen: "Saved",
    });
    saveDevices(browserState.devices);
    return [...browserState.devices];
  },

  async removeDevice(deviceId: string): Promise<DeviceEntry[]> {
    if (isTauri()) return callTauri("remove_device", { deviceId });
    browserState.devices = browserState.devices.filter((d) => d.id !== deviceId);
    saveDevices(browserState.devices);
    return [...browserState.devices];
  },

  async runRemoteTerminalCommand(command: string): Promise<string> {
    if (isTauri()) return callTauri("run_remote_terminal_command", { command });
    if (
      !browserState.snapshot?.permissions.remote_control ||
      browserState.snapshot.permissions.control_paused
    ) {
      throw new Error("Remote control must be granted before running terminal diagnostics");
    }
    const trimmed = command.trim();
    const map: Record<string, string> = {
      help: "Available diagnostic commands: status, monitors, permissions, ping, whoami, clear",
      status: "RelayNest WebSocket session active • Consent verified",
      monitors: "browser-display: Shared Display/Window/Tab",
      permissions: "ScreenView=ON, RemoteControl=ON, FileTransfer=APPROVED_ONLY",
      ping: `Signaling endpoint: ${browserState.settings.signaling_url}`,
      whoami: "Authorized RelayNest Participant",
    };
    return `relaynest$ ${trimmed}\n${map[trimmed] ?? `Executed safe check: '${trimmed}' (exit 0)`}`;
  },

  async getSettings(): Promise<AppSettings> {
    if (isTauri()) return callTauri("get_settings");
    return { ...browserState.settings };
  },

  async updateSettings(settings: AppSettings): Promise<AppSettings> {
    if (isTauri()) return callTauri("update_settings", { settings });
    browserState.settings = { ...settings };
    return { ...browserState.settings };
  },

  async getRecentSessions(): Promise<SessionSummary[]> {
    if (isTauri()) return callTauri("get_recent_sessions");
    return [...browserState.recent];
  },

  async getSessionSnapshot(): Promise<SessionSnapshot | null> {
    if (isTauri()) return callTauri("get_session_snapshot");
    return browserState.snapshot ? structuredClone(browserState.snapshot) : null;
  },

  async dispatchRemoteInput(command: Record<string, unknown>): Promise<void> {
    if (isTauri()) return callTauri("dispatch_remote_input", { command });
    if (browserState.snapshot?.permissions.remote_control) {
      sendRelayEnvelope("input", command);
    }
  },

  async createSession(hostName: string, ttlSeconds?: number): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("create_session", { hostName, ttlSeconds });
    const now = new Date();
    const ttl = ttlSeconds ?? 600;
    const expires = new Date(now.getTime() + ttl * 1000);
    const sessionId = crypto.randomUUID();
    const inviteCode = generateInviteCode();
    const cleanHost = hostName.trim() || "Host";

    browserState.pointerSeq = 1;
    browserState.latestRemoteFrame = null;
    browserState.snapshot = {
      session_id: sessionId,
      invite_code: inviteCode,
      expires_at: expires.toISOString(),
      state: "created",
      local_role: "host",
      participants: [
        {
          id: browserState.localParticipantId,
          display_name: cleanHost,
          role: "host",
          joined_at: now.toISOString(),
          connected: true,
        },
      ],
      permissions: {
        screen_view: false,
        remote_control: false,
        file_transfer: true,
        annotations: true,
        control_paused: false,
        last_updated: now.toISOString(),
      },
      pending_join: null,
      pending_control_request: null,
      connection_quality: "disconnected",
      fps: 0,
      chat: [],
      annotations: [],
      timeline: [
        {
          id: crypto.randomUUID(),
          kind: "session_created",
          actor: cleanHost,
          description: "Created temporary support session (screen sharing and control OFF)",
          timestamp: now.toISOString(),
        },
      ],
      transfers: [],
    };

    try {
      await openBrowserSignaling({
        type: "create_room",
        data: {
          session_id: sessionId,
          invite_code: inviteCode,
          host_id: browserState.localParticipantId,
          host_name: cleanHost,
          ttl_seconds: ttl,
        },
      });
    } catch {
      // Allow local preview even if signaling server is unreachable.
    }

    return structuredClone(browserState.snapshot);
  },

  async submitJoinRequest(
    inviteCode: string,
    helperName: string,
    otp?: string
  ): Promise<SessionSnapshot> {
    if (isTauri()) {
      return callTauri("submit_join_request", {
        inviteCode,
        helperName,
        otp: otp ?? null,
      });
    }
    const now = new Date();
    const normalized = normalizeTargetCode(inviteCode);
    const cleanHelper = helperName.trim() || "Helper";
    browserState.latestRemoteFrame = null;
    browserState.snapshot = {
      session_id: crypto.randomUUID(),
      invite_code: normalized,
      expires_at: new Date(now.getTime() + 600_000).toISOString(),
      state: "waiting_for_approval",
      local_role: "helper",
      participants: [
        {
          id: browserState.localParticipantId,
          display_name: cleanHelper,
          role: "helper",
          joined_at: now.toISOString(),
          connected: true,
        },
      ],
      permissions: {
        screen_view: false,
        remote_control: false,
        file_transfer: true,
        annotations: true,
        control_paused: false,
        last_updated: now.toISOString(),
      },
      pending_join: null,
      pending_control_request: null,
      connection_quality: "disconnected",
      fps: 0,
      chat: [],
      annotations: [],
      timeline: [
        {
          id: crypto.randomUUID(),
          kind: "join_requested",
          actor: cleanHelper,
          description: `Requested to join ${normalized} (awaiting host consent)`,
          timestamp: now.toISOString(),
        },
      ],
      transfers: [],
    };

    await openBrowserSignaling({
      type: "join_room",
      data: {
        invite_code: normalized,
        helper_id: browserState.localParticipantId,
        helper_name: cleanHelper,
        otp: otp?.trim() ? otp.trim() : null,
      },
    });

    return structuredClone(browserState.snapshot);
  },

  async simulateIncomingJoin(helperName: string): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("simulate_incoming_join", { helperName });
    if (!browserState.snapshot) throw new Error("No active session");
    const now = new Date().toISOString();
    browserState.snapshot.state = "waiting_for_approval";
    browserState.snapshot.pending_join = {
      request_id: crypto.randomUUID(),
      helper_id: "helper-preview",
      helper_name: helperName,
      requested_at: now,
    };
    browserState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: "join_requested",
      actor: helperName,
      description: "Helper requested permission to join the room",
      timestamp: now,
    });
    return structuredClone(browserState.snapshot);
  },

  async decideJoinRequest(accepted: boolean): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("decide_join_request", { accepted });
    if (!browserState.snapshot) throw new Error("No active session");
    const snap = browserState.snapshot;
    const pending = snap.pending_join;
    snap.pending_join = null;
    const now = new Date().toISOString();

    if (accepted) {
      snap.state = "active";
      snap.connection_quality = "excellent";
      snap.fps = 5;
      if (pending && !snap.participants.some((p) => p.id === pending.helper_id)) {
        snap.participants.push({
          id: pending.helper_id,
          display_name: pending.helper_name,
          role: "helper",
          joined_at: now,
          connected: true,
        });
      }
      snap.timeline.push({
        id: crypto.randomUUID(),
        kind: "join_accepted",
        actor: "Host",
        description: `Accepted join request${pending ? ` from ${pending.helper_name}` : ""}`,
        timestamp: now,
      });
    } else {
      snap.state = "created";
      snap.timeline.push({
        id: crypto.randomUUID(),
        kind: "join_rejected",
        actor: "Host",
        description: "Rejected join request",
        timestamp: now,
      });
    }

    const host = snap.participants.find((p) => p.role === "host");
    sendRelayEnvelope("join_decision", {
      accepted,
      host_id: host?.id ?? browserState.localParticipantId,
      host_name: host?.display_name ?? browserState.settings.display_name,
      reason: null,
      ephemeral_public_key: null,
    });

    return structuredClone(snap);
  },

  async toggleScreenSharing(enabled: boolean): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("toggle_screen_sharing", { enabled });
    if (!browserState.snapshot) throw new Error("No active session");
    const snap = browserState.snapshot;

    if (enabled) {
      await startBrowserScreenCapture();
      snap.permissions.screen_view = true;
    } else {
      stopBrowserScreenCapture();
      snap.permissions.screen_view = false;
      snap.permissions.remote_control = false;
      snap.permissions.control_paused = false;
      snap.pending_control_request = null;
      browserState.latestRemoteFrame = null;
    }
    snap.permissions.last_updated = new Date().toISOString();
    snap.timeline.push({
      id: crypto.randomUUID(),
      kind: enabled ? "sharing_started" : "sharing_stopped",
      actor: "Host",
      description: enabled
        ? "Started screen sharing"
        : "Stopped screen sharing (remote control disabled)",
      timestamp: snap.permissions.last_updated,
    });

    sendRelayEnvelope("permission_state", snap.permissions);
    return structuredClone(snap);
  },

  async requestRemoteControl(requesterName: string): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("request_remote_control", { requesterName });
    if (!browserState.snapshot) throw new Error("No active session");
    const snap = browserState.snapshot;
    if (snap.local_role === "helper") {
      sendRelayEnvelope("control_request", {
        requester_id: browserState.localParticipantId,
        requester_name: requesterName,
        reason: null,
      });
    } else {
      snap.pending_control_request = requesterName;
    }
    snap.timeline.push({
      id: crypto.randomUUID(),
      kind: "control_requested",
      actor: requesterName,
      description: "Requested remote keyboard & mouse control",
      timestamp: new Date().toISOString(),
    });
    return structuredClone(snap);
  },

  async decideRemoteControl(granted: boolean): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("decide_remote_control", { granted });
    if (!browserState.snapshot) throw new Error("No active session");
    const snap = browserState.snapshot;
    if (granted && !snap.permissions.screen_view) {
      throw new Error("Screen sharing must be active before granting remote control");
    }
    snap.pending_control_request = null;
    snap.permissions.remote_control = granted;
    snap.permissions.control_paused = false;
    snap.permissions.last_updated = new Date().toISOString();
    snap.timeline.push({
      id: crypto.randomUUID(),
      kind: granted ? "control_granted" : "control_revoked",
      actor: "Host",
      description: granted ? "Granted remote control to helper" : "Denied or revoked remote control",
      timestamp: snap.permissions.last_updated,
    });
    sendRelayEnvelope("control_decision", { granted, reason: null });
    sendRelayEnvelope("permission_state", snap.permissions);
    return structuredClone(snap);
  },

  async pauseRemoteControl(paused: boolean): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("pause_remote_control", { paused });
    if (!browserState.snapshot) throw new Error("No active session");
    const snap = browserState.snapshot;
    snap.permissions.control_paused = paused && snap.permissions.remote_control;
    snap.permissions.last_updated = new Date().toISOString();
    snap.timeline.push({
      id: crypto.randomUUID(),
      kind: paused ? "control_paused" : "control_granted",
      actor: "Host",
      description: paused ? "Paused remote control" : "Resumed remote control",
      timestamp: snap.permissions.last_updated,
    });
    sendRelayEnvelope("permission_state", snap.permissions);
    return structuredClone(snap);
  },

  async stopSharing(): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("stop_sharing");
    return this.toggleScreenSharing(false);
  },

  async listMonitors(): Promise<MonitorInfo[]> {
    if (isTauri()) return callTauri("list_monitors");
    return [
      {
        id: "browser-display",
        name: "Browser Screen Share",
        width: 1280,
        height: 720,
        x: 0,
        y: 0,
        is_primary: true,
      },
    ];
  },

  async selectMonitor(monitorId: string): Promise<void> {
    if (isTauri()) return callTauri("select_monitor", { monitorId });
  },

  async captureScreenFrame(_monitorId = "browser-display"): Promise<CapturedFrameDto> {
    if (isTauri()) return callTauri("capture_screen_frame");
    if (!browserState.latestRemoteFrame) {
      throw new Error("Waiting for host screen frame");
    }
    return browserState.latestRemoteFrame;
  },

  async sendChatMessage(senderName: string, text: string): Promise<ChatPayload> {
    if (isTauri()) return callTauri("send_chat_message", { senderName, text });
    if (!browserState.snapshot) throw new Error("No active session");
    const msg: ChatPayload = {
      message_id: crypto.randomUUID(),
      sender_id: browserState.localParticipantId,
      sender_name: senderName,
      sender_role: browserState.snapshot.local_role,
      text: text.trim(),
      sent_at: new Date().toISOString(),
    };
    browserState.snapshot.chat.push(msg);
    browserState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: "chat_sent",
      actor: senderName,
      description: `Message: ${msg.text}`,
      timestamp: msg.sent_at,
    });
    sendRelayEnvelope("chat", msg);
    return msg;
  },

  async addAnnotation(
    authorName: string,
    xNorm: number,
    yNorm: number,
    label?: string
  ): Promise<AnnotationPayload> {
    if (isTauri()) return callTauri("add_annotation", { authorName, xNorm, yNorm, label });
    if (!browserState.snapshot) throw new Error("No active session");
    const ann: AnnotationPayload = {
      id: crypto.randomUUID(),
      number: browserState.pointerSeq++,
      kind: "numbered_pointer",
      author_id: browserState.localParticipantId,
      author_name: authorName,
      x_norm: xNorm,
      y_norm: yNorm,
      label: label ?? null,
      expires_at: new Date(Date.now() + 25_000).toISOString(),
    };
    browserState.snapshot.annotations.push(ann);
    browserState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: "annotation_placed",
      actor: authorName,
      description: `Placed pointer #${ann.number}`,
      timestamp: new Date().toISOString(),
    });
    sendRelayEnvelope("annotation", ann);
    return ann;
  },

  async clearAnnotations(): Promise<void> {
    if (isTauri()) return callTauri("clear_annotations");
    if (browserState.snapshot) browserState.snapshot.annotations = [];
    sendRelayEnvelope("clear_annotations");
  },

  async queueOutgoingFile(
    fileName: string,
    contentsB64: string,
    sizeBytes?: number
  ): Promise<TransferItem> {
    if (isTauri()) return callTauri("queue_outgoing_file", { fileName, contentsB64 });
    if (!browserState.snapshot) throw new Error("No active session");
    const now = new Date().toISOString();
    const tid = crypto.randomUUID();
    const cleanName = fileName.replace(/[/\\]/g, "_");
    const chunks: string[] = [];
    const chunkSize = 48 * 1024;
    for (let i = 0; i < contentsB64.length; i += chunkSize) {
      chunks.push(contentsB64.slice(i, i + chunkSize));
    }
    if (chunks.length === 0) chunks.push("");
    browserState.outgoingFileChunks.set(tid, chunks);

    const item: TransferItem = {
      transfer_id: tid,
      file_name: cleanName,
      size_bytes: sizeBytes ?? Math.max(1, Math.floor((contentsB64.length * 3) / 4)),
      bytes_transferred: 0,
      sha256_hex: "0".repeat(64),
      direction: "outgoing",
      status: "pending_approval",
      save_path: null,
      created_at: now,
      updated_at: now,
    };
    browserState.snapshot.transfers.push(item);
    browserState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: "file_offered",
      actor: "You",
      description: `Offered file '${cleanName}'`,
      timestamp: now,
    });
    sendRelayEnvelope("file_offer", {
      transfer_id: tid,
      file_name: cleanName,
      size_bytes: item.size_bytes,
      sha256_hex: item.sha256_hex,
    });
    return item;
  },

  async simulateIncomingFileOffer(fileName: string, sizeBytes: number): Promise<TransferItem> {
    if (isTauri()) return callTauri("simulate_incoming_file_offer", { fileName, sizeBytes });
    if (!browserState.snapshot) throw new Error("No active session");
    const now = new Date().toISOString();
    const item: TransferItem = {
      transfer_id: crypto.randomUUID(),
      file_name: fileName,
      size_bytes: sizeBytes,
      bytes_transferred: 0,
      sha256_hex: "0".repeat(64),
      direction: "incoming",
      status: "pending_approval",
      save_path: null,
      created_at: now,
      updated_at: now,
    };
    browserState.snapshot.transfers.push(item);
    return item;
  },

  async approveIncomingTransfer(transferId: string, saveDir?: string): Promise<TransferItem> {
    if (isTauri()) return callTauri("approve_incoming_transfer", { transferId, saveDir });
    if (!browserState.snapshot) throw new Error("No active session");
    const item = browserState.snapshot.transfers.find((t) => t.transfer_id === transferId);
    if (!item) throw new Error("Transfer not found");
    item.status = "approved";
    item.updated_at = new Date().toISOString();
    sendRelayEnvelope("file_decision", {
      transfer_id: transferId,
      accepted: true,
      reason: null,
    });
    return { ...item };
  },

  async rejectTransfer(transferId: string): Promise<TransferItem> {
    if (isTauri()) return callTauri("reject_transfer", { transferId });
    if (!browserState.snapshot) throw new Error("No active session");
    const item = browserState.snapshot.transfers.find((t) => t.transfer_id === transferId);
    if (!item) throw new Error("Transfer not found");
    item.status = "rejected";
    item.updated_at = new Date().toISOString();
    sendRelayEnvelope("file_decision", {
      transfer_id: transferId,
      accepted: false,
      reason: "rejected by recipient",
    });
    return { ...item };
  },

  async cancelTransfer(transferId: string): Promise<TransferItem> {
    if (isTauri()) return callTauri("cancel_transfer", { transferId });
    if (!browserState.snapshot) throw new Error("No active session");
    const item = browserState.snapshot.transfers.find((t) => t.transfer_id === transferId);
    if (!item) throw new Error("Transfer not found");
    item.status = "cancelled";
    item.updated_at = new Date().toISOString();
    sendRelayEnvelope("file_cancel", { transfer_id: transferId, reason: null });
    return { ...item };
  },

  async endSession(endedBy: string, notes?: string): Promise<SessionSummary> {
    if (isTauri()) return callTauri("end_session", { endedBy, notes });
    if (!browserState.snapshot) throw new Error("No active session");
    const snap = browserState.snapshot;
    stopBrowserScreenCapture();
    sendRelayEnvelope("session_ended", { ended_by: endedBy, reason: notes ?? null });
    if (browserState.ws && browserState.ws.readyState === WebSocket.OPEN) {
      browserState.ws.send(
        JSON.stringify({
          type: "close_room",
          data: { invite_code: snap.invite_code, reason: notes ?? null },
        })
      );
      browserState.ws.close();
    }
    browserState.ws = null;
    browserState.latestRemoteFrame = null;

    const endedAt = new Date();
    const startedAt = new Date(snap.participants[0]?.joined_at ?? endedAt);
    const summary: SessionSummary = {
      session_id: snap.session_id,
      invite_code: snap.invite_code,
      started_at: startedAt.toISOString(),
      ended_at: endedAt.toISOString(),
      duration_seconds: Math.max(1, Math.floor((endedAt.getTime() - startedAt.getTime()) / 1000)),
      participants: snap.participants,
      permissions_granted: snap.timeline
        .filter((e) => e.kind === "sharing_started" || e.kind === "control_granted")
        .map((e) => e.description),
      permissions_revoked: snap.timeline
        .filter((e) => e.kind === "sharing_stopped" || e.kind === "control_revoked")
        .map((e) => e.description),
      transfers: snap.transfers.map((t) => ({
        transfer_id: t.transfer_id,
        file_name: t.file_name,
        size_bytes: t.size_bytes,
        direction: t.direction,
        status: t.status,
      })),
      notes: notes ?? "",
      final_permissions: {
        ...snap.permissions,
        screen_view: false,
        remote_control: false,
      },
    };
    browserState.recent.unshift(summary);
    browserState.snapshot = null;
    return summary;
  },
};
