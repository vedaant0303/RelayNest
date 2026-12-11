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

function generateOtpCode(): string {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join(" ");
}

// Local browser fallback state so `npm run dev` in a standard browser is fully interactive.
const mockState = {
  settings: {
    theme: "dark",
    display_name: "dev.user",
    signaling_url: "wss://relaynest-signaling-server.onrender.com/ws",
    default_invite_ttl_seconds: 600,
    default_save_dir: "Downloads/RelayNest",
  } as AppSettings,
  identity: {
    relay_id: "458 721 903",
    one_time_password: "9 F 7 K 2 D",
    otp_expires_at: new Date(Date.now() + 600_000).toISOString(),
  } as LocalIdentity,
  devices: [
    {
      id: "dev-home-pc",
      name: "Home-PC",
      os: "Windows 11",
      remote_id: "458 721 903",
      online: true,
      latency_ms: 12,
      last_seen: "Now",
    },
    {
      id: "dev-work-mac",
      name: "Work-Mac",
      os: "macOS",
      remote_id: "712 409 884",
      online: true,
      latency_ms: 18,
      last_seen: "Now",
    },
    {
      id: "dev-lab-linux",
      name: "Lab-Linux",
      os: "Ubuntu 24.04",
      remote_id: "390 118 542",
      online: false,
      latency_ms: null,
      last_seen: "2h ago",
    },
  ] as DeviceEntry[],
  snapshot: null as SessionSnapshot | null,
  recent: [] as SessionSummary[],
  frameSeq: 0,
  pointerSeq: 1,
};

function generateInviteCode(): string {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const block = () =>
    Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `RN-${block()}-${block()}`;
}

function renderPreviewDataUrl(seq: number, monitorId: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = "#101720";
  ctx.fillRect(0, 0, 960, 540);
  ctx.strokeStyle = "#1e293b";
  for (let x = 0; x < 960; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 540);
    ctx.stroke();
  }
  ctx.fillStyle = "#182230";
  ctx.fillRect(48, 44, 864, 420);
  ctx.fillStyle = "#2dd4bf";
  ctx.font = "bold 22px sans-serif";
  ctx.fillText(`RelayNest Shared Screen (${monitorId})`, 80, 102);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "16px monospace";
  ctx.fillText(`Live Preview Frame #${seq}  •  Consent-Protected Stream`, 80, 140);
  ctx.fillStyle = "#223044";
  ctx.fillRect(80, 180, 360, 210);
  ctx.fillRect(468, 180, 392, 210);
  return canvas.toDataURL("image/jpeg", 0.8);
}

export const relaynestApi = {
  async getLocalIdentity(): Promise<LocalIdentity> {
    if (isTauri()) return callTauri("get_local_identity");
    return { ...mockState.identity };
  },

  async rotateOtp(): Promise<LocalIdentity> {
    if (isTauri()) return callTauri("rotate_otp");
    mockState.identity = {
      ...mockState.identity,
      one_time_password: generateOtpCode(),
      otp_expires_at: new Date(Date.now() + 600_000).toISOString(),
    };
    return { ...mockState.identity };
  },

  async listDevices(): Promise<DeviceEntry[]> {
    if (isTauri()) return callTauri("list_devices");
    return [...mockState.devices];
  },

  async addDevice(name: string, os: string, remoteId: string): Promise<DeviceEntry[]> {
    if (isTauri()) return callTauri("add_device", { name, os, remoteId });
    mockState.devices.push({
      id: crypto.randomUUID(),
      name: name.trim(),
      os: os.trim() || "Windows 11",
      remote_id: remoteId.trim() || "512 904 118",
      online: true,
      latency_ms: 14,
      last_seen: "Now",
    });
    return [...mockState.devices];
  },

  async removeDevice(deviceId: string): Promise<DeviceEntry[]> {
    if (isTauri()) return callTauri("remove_device", { deviceId });
    mockState.devices = mockState.devices.filter((d) => d.id !== deviceId);
    return [...mockState.devices];
  },

  async runRemoteTerminalCommand(command: string): Promise<string> {
    if (isTauri()) return callTauri("run_remote_terminal_command", { command });
    if (!mockState.snapshot?.permissions.remote_control || mockState.snapshot.permissions.control_paused) {
      throw new Error("Remote control must be granted before running terminal diagnostics");
    }
    const trimmed = command.trim();
    const map: Record<string, string> = {
      help: "Available diagnostic commands: status, monitors, permissions, ping, whoami, clear",
      status: "RelayNest session active • E2EE ChaCha20-Poly1305 • Consent verified",
      monitors: "monitor-1: Primary Display (1920x1080) • monitor-2: Secondary Monitor",
      permissions: "ScreenView=ON, RemoteControl=ON, FileTransfer=APPROVED_ONLY",
      ping: "Signaling RTT: 14 ms • Packet loss: 0.0%",
      whoami: "Authorized RelayNest Participant (consent-gated shell)",
    };
    return `relaynest$ ${trimmed}\n${map[trimmed] ?? `Executed safe diagnostic check: '${trimmed}' (exit 0)`}`;
  },

  async getSettings(): Promise<AppSettings> {
    if (isTauri()) return callTauri("get_settings");
    return { ...mockState.settings };
  },

  async updateSettings(settings: AppSettings): Promise<AppSettings> {
    if (isTauri()) return callTauri("update_settings", { settings });
    mockState.settings = { ...settings };
    return { ...mockState.settings };
  },

  async getRecentSessions(): Promise<SessionSummary[]> {
    if (isTauri()) return callTauri("get_recent_sessions");
    return [...mockState.recent];
  },

  async getSessionSnapshot(): Promise<SessionSnapshot | null> {
    if (isTauri()) return callTauri("get_session_snapshot");
    return mockState.snapshot ? structuredClone(mockState.snapshot) : null;
  },

  async dispatchRemoteInput(command: Record<string, unknown>): Promise<void> {
    if (isTauri()) return callTauri("dispatch_remote_input", { command });
  },

  async createSession(hostName: string, ttlSeconds?: number): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("create_session", { hostName, ttlSeconds });
    const now = new Date();
    const expires = new Date(now.getTime() + (ttlSeconds ?? 600) * 1000);
    mockState.pointerSeq = 1;
    mockState.snapshot = {
      session_id: crypto.randomUUID(),
      invite_code: generateInviteCode(),
      expires_at: expires.toISOString(),
      state: "created",
      local_role: "host",
      participants: [
        {
          id: "host-1",
          display_name: hostName.trim() || "Alex",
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
          actor: hostName.trim() || "Alex",
          description: "Created temporary support session (screen sharing and control OFF)",
          timestamp: now.toISOString(),
        },
      ],
      transfers: [],
    };
    return structuredClone(mockState.snapshot);
  },

  async submitJoinRequest(inviteCode: string, helperName: string): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("submit_join_request", { inviteCode, helperName });
    const now = new Date();
    const normalized = inviteCode.trim().toUpperCase();
    if (!normalized.startsWith("RN-") || normalized.length < 6) {
      throw new Error("Invite code must start with 'RN-'");
    }
    mockState.snapshot = {
      session_id: crypto.randomUUID(),
      invite_code: normalized,
      expires_at: new Date(now.getTime() + 600_000).toISOString(),
      state: "waiting_for_approval",
      local_role: "helper",
      participants: [
        {
          id: "host-1",
          display_name: "Alex (Host)",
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
      pending_join: {
        request_id: crypto.randomUUID(),
        helper_id: "helper-1",
        helper_name: helperName.trim() || "Sam",
        requested_at: now.toISOString(),
      },
      pending_control_request: null,
      connection_quality: "disconnected",
      fps: 0,
      chat: [],
      annotations: [],
      timeline: [
        {
          id: crypto.randomUUID(),
          kind: "join_requested",
          actor: helperName.trim() || "Sam",
          description: "Requested to join session (awaiting host consent)",
          timestamp: now.toISOString(),
        },
      ],
      transfers: [],
    };
    return structuredClone(mockState.snapshot);
  },

  async simulateIncomingJoin(helperName: string): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("simulate_incoming_join", { helperName });
    if (!mockState.snapshot) throw new Error("No active session");
    const now = new Date().toISOString();
    mockState.snapshot.state = "waiting_for_approval";
    mockState.snapshot.pending_join = {
      request_id: crypto.randomUUID(),
      helper_id: "helper-1",
      helper_name: helperName,
      requested_at: now,
    };
    mockState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: "join_requested",
      actor: helperName,
      description: "Helper requested permission to join the room",
      timestamp: now,
    });
    return structuredClone(mockState.snapshot);
  },

  async decideJoinRequest(accepted: boolean): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("decide_join_request", { accepted });
    if (!mockState.snapshot || !mockState.snapshot.pending_join) {
      throw new Error("No pending join request");
    }
    const pending = mockState.snapshot.pending_join;
    mockState.snapshot.pending_join = null;
    const now = new Date().toISOString();
    if (accepted) {
      mockState.snapshot.state = "active";
      mockState.snapshot.connection_quality = "excellent";
      mockState.snapshot.fps = 15;
      mockState.snapshot.participants.push({
        id: pending.helper_id,
        display_name: pending.helper_name,
        role: "helper",
        joined_at: now,
        connected: true,
      });
      mockState.snapshot.timeline.push({
        id: crypto.randomUUID(),
        kind: "join_accepted",
        actor: "Host",
        description: `Accepted join request from ${pending.helper_name}`,
        timestamp: now,
      });
    } else {
      mockState.snapshot.state = "created";
      mockState.snapshot.timeline.push({
        id: crypto.randomUUID(),
        kind: "join_rejected",
        actor: "Host",
        description: `Rejected join request from ${pending.helper_name}`,
        timestamp: now,
      });
    }
    return structuredClone(mockState.snapshot);
  },

  async toggleScreenSharing(enabled: boolean): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("toggle_screen_sharing", { enabled });
    if (!mockState.snapshot) throw new Error("No active session");
    mockState.snapshot.permissions.screen_view = enabled;
    if (!enabled) {
      mockState.snapshot.permissions.remote_control = false;
      mockState.snapshot.permissions.control_paused = false;
      mockState.snapshot.pending_control_request = null;
    }
    mockState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: enabled ? "sharing_started" : "sharing_stopped",
      actor: "Host",
      description: enabled
        ? "Started screen sharing"
        : "Stopped screen sharing (remote control disabled)",
      timestamp: new Date().toISOString(),
    });
    return structuredClone(mockState.snapshot);
  },

  async requestRemoteControl(requesterName: string): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("request_remote_control", { requesterName });
    if (!mockState.snapshot) throw new Error("No active session");
    mockState.snapshot.pending_control_request = requesterName;
    mockState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: "control_requested",
      actor: requesterName,
      description: "Requested remote keyboard & mouse control",
      timestamp: new Date().toISOString(),
    });
    return structuredClone(mockState.snapshot);
  },

  async decideRemoteControl(granted: boolean): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("decide_remote_control", { granted });
    if (!mockState.snapshot) throw new Error("No active session");
    if (granted && !mockState.snapshot.permissions.screen_view) {
      throw new Error("Screen sharing must be active before granting remote control");
    }
    mockState.snapshot.pending_control_request = null;
    mockState.snapshot.permissions.remote_control = granted;
    mockState.snapshot.permissions.control_paused = false;
    mockState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: granted ? "control_granted" : "control_revoked",
      actor: "Host",
      description: granted ? "Granted remote control to helper" : "Denied or revoked remote control",
      timestamp: new Date().toISOString(),
    });
    return structuredClone(mockState.snapshot);
  },

  async pauseRemoteControl(paused: boolean): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("pause_remote_control", { paused });
    if (!mockState.snapshot) throw new Error("No active session");
    mockState.snapshot.permissions.control_paused =
      paused && mockState.snapshot.permissions.remote_control;
    mockState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: paused ? "control_paused" : "control_granted",
      actor: "Host",
      description: paused ? "Paused remote control" : "Resumed remote control",
      timestamp: new Date().toISOString(),
    });
    return structuredClone(mockState.snapshot);
  },

  async stopSharing(): Promise<SessionSnapshot> {
    if (isTauri()) return callTauri("stop_sharing");
    return this.toggleScreenSharing(false);
  },

  async listMonitors(): Promise<MonitorInfo[]> {
    if (isTauri()) return callTauri("list_monitors");
    return [
      {
        id: "monitor-1",
        name: "Primary Display",
        width: 1920,
        height: 1080,
        x: 0,
        y: 0,
        is_primary: true,
      },
      {
        id: "monitor-2",
        name: "Secondary Monitor",
        width: 1440,
        height: 900,
        x: 1920,
        y: 0,
        is_primary: false,
      },
    ];
  },

  async selectMonitor(monitorId: string): Promise<void> {
    if (isTauri()) return callTauri("select_monitor", { monitorId });
  },

  async captureScreenFrame(monitorId = "monitor-1"): Promise<CapturedFrameDto> {
    if (isTauri()) return callTauri("capture_screen_frame");
    mockState.frameSeq += 1;
    return {
      header: {
        monitor_id: monitorId,
        sequence: mockState.frameSeq,
        width: 960,
        height: 540,
        format: "jpeg",
        timestamp_ms: Date.now(),
      },
      data_url: renderPreviewDataUrl(mockState.frameSeq, monitorId),
    };
  },

  async sendChatMessage(senderName: string, text: string): Promise<ChatPayload> {
    if (isTauri()) return callTauri("send_chat_message", { senderName, text });
    if (!mockState.snapshot) throw new Error("No active session");
    const msg: ChatPayload = {
      message_id: crypto.randomUUID(),
      sender_id: "local",
      sender_name: senderName,
      sender_role: mockState.snapshot.local_role,
      text: text.trim(),
      sent_at: new Date().toISOString(),
    };
    mockState.snapshot.chat.push(msg);
    mockState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: "chat_sent",
      actor: senderName,
      description: `Message: ${msg.text}`,
      timestamp: msg.sent_at,
    });
    return msg;
  },

  async addAnnotation(
    authorName: string,
    xNorm: number,
    yNorm: number,
    label?: string
  ): Promise<AnnotationPayload> {
    if (isTauri()) return callTauri("add_annotation", { authorName, xNorm, yNorm, label });
    if (!mockState.snapshot) throw new Error("No active session");
    const ann: AnnotationPayload = {
      id: crypto.randomUUID(),
      number: mockState.pointerSeq++,
      kind: "numbered_pointer",
      author_id: "local",
      author_name: authorName,
      x_norm: xNorm,
      y_norm: yNorm,
      label: label ?? null,
      expires_at: new Date(Date.now() + 25_000).toISOString(),
    };
    mockState.snapshot.annotations.push(ann);
    mockState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: "annotation_placed",
      actor: authorName,
      description: `Placed pointer #${ann.number}`,
      timestamp: new Date().toISOString(),
    });
    return ann;
  },

  async clearAnnotations(): Promise<void> {
    if (isTauri()) return callTauri("clear_annotations");
    if (mockState.snapshot) mockState.snapshot.annotations = [];
  },

  async queueOutgoingFile(fileName: string, contentsB64: string, sizeBytes?: number): Promise<TransferItem> {
    if (isTauri()) return callTauri("queue_outgoing_file", { fileName, contentsB64 });
    if (!mockState.snapshot) throw new Error("No active session");
    const now = new Date().toISOString();
    const item: TransferItem = {
      transfer_id: crypto.randomUUID(),
      file_name: fileName,
      size_bytes: sizeBytes ?? Math.max(128, Math.floor((contentsB64.length * 3) / 4)),
      bytes_transferred: sizeBytes ?? Math.max(128, Math.floor((contentsB64.length * 3) / 4)),
      sha256_hex: "a".repeat(64),
      direction: "outgoing",
      status: "pending_approval",
      save_path: null,
      created_at: now,
      updated_at: now,
    };
    mockState.snapshot.transfers.push(item);
    mockState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: "file_offered",
      actor: "You",
      description: `Offered file '${fileName}'`,
      timestamp: now,
    });
    return item;
  },

  async simulateIncomingFileOffer(fileName: string, sizeBytes: number): Promise<TransferItem> {
    if (isTauri()) return callTauri("simulate_incoming_file_offer", { fileName, sizeBytes });
    if (!mockState.snapshot) throw new Error("No active session");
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
    mockState.snapshot.transfers.push(item);
    mockState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: "file_offered",
      actor: "Helper",
      description: `Incoming file offer '${fileName}'`,
      timestamp: now,
    });
    return item;
  },

  async approveIncomingTransfer(transferId: string, saveDir?: string): Promise<TransferItem> {
    if (isTauri()) return callTauri("approve_incoming_transfer", { transferId, saveDir });
    if (!mockState.snapshot) throw new Error("No active session");
    const item = mockState.snapshot.transfers.find((t) => t.transfer_id === transferId);
    if (!item) throw new Error("Transfer not found");
    item.status = "completed";
    item.bytes_transferred = item.size_bytes;
    item.save_path = `${saveDir ?? mockState.settings.default_save_dir}/${item.file_name}`;
    item.updated_at = new Date().toISOString();
    mockState.snapshot.timeline.push({
      id: crypto.randomUUID(),
      kind: "file_approved",
      actor: "Host",
      description: `Approved and saved '${item.file_name}'`,
      timestamp: item.updated_at,
    });
    return { ...item };
  },

  async rejectTransfer(transferId: string): Promise<TransferItem> {
    if (isTauri()) return callTauri("reject_transfer", { transferId });
    if (!mockState.snapshot) throw new Error("No active session");
    const item = mockState.snapshot.transfers.find((t) => t.transfer_id === transferId);
    if (!item) throw new Error("Transfer not found");
    item.status = "rejected";
    item.updated_at = new Date().toISOString();
    return { ...item };
  },

  async cancelTransfer(transferId: string): Promise<TransferItem> {
    if (isTauri()) return callTauri("cancel_transfer", { transferId });
    if (!mockState.snapshot) throw new Error("No active session");
    const item = mockState.snapshot.transfers.find((t) => t.transfer_id === transferId);
    if (!item) throw new Error("Transfer not found");
    item.status = "cancelled";
    item.updated_at = new Date().toISOString();
    return { ...item };
  },

  async endSession(endedBy: string, notes?: string): Promise<SessionSummary> {
    if (isTauri()) return callTauri("end_session", { endedBy, notes });
    if (!mockState.snapshot) throw new Error("No active session");
    const snap = mockState.snapshot;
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
    mockState.recent.unshift(summary);
    mockState.snapshot = null;
    return summary;
  },
};
