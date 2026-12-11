export type ParticipantRole = "host" | "helper";

export type SessionState =
  | "created"
  | "waiting_for_approval"
  | "active"
  | "ended"
  | "expired";

export type ConnectionQuality =
  | "excellent"
  | "good"
  | "fair"
  | "poor"
  | "disconnected";

export interface PermissionSet {
  screen_view: boolean;
  remote_control: boolean;
  file_transfer: boolean;
  annotations: boolean;
  control_paused: boolean;
  last_updated: string;
}

export interface Participant {
  id: string;
  display_name: string;
  role: ParticipantRole;
  joined_at: string;
  connected: boolean;
}

export interface JoinRequest {
  request_id: string;
  helper_id: string;
  helper_name: string;
  requested_at: string;
}

export interface ChatPayload {
  message_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: ParticipantRole;
  text: string;
  sent_at: string;
}

export interface AnnotationPayload {
  id: string;
  number: number;
  kind: "numbered_pointer" | "highlight_box";
  author_id: string;
  author_name: string;
  x_norm: number;
  y_norm: number;
  width_norm?: number | null;
  height_norm?: number | null;
  label?: string | null;
  expires_at: string;
}

export interface TimelineEntry {
  id: string;
  kind: string;
  actor: string;
  description: string;
  timestamp: string;
}

export type TransferDirection = "outgoing" | "incoming";
export type TransferStatus =
  | "pending_approval"
  | "approved"
  | "in_progress"
  | "completed"
  | "rejected"
  | "cancelled"
  | "failed";

export interface TransferItem {
  transfer_id: string;
  file_name: string;
  size_bytes: number;
  bytes_transferred: number;
  sha256_hex: string;
  direction: TransferDirection;
  status: TransferStatus;
  save_path?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SessionSnapshot {
  session_id: string;
  invite_code: string;
  expires_at: string;
  state: SessionState;
  local_role: ParticipantRole;
  participants: Participant[];
  permissions: PermissionSet;
  pending_join: JoinRequest | null;
  pending_control_request: string | null;
  connection_quality: ConnectionQuality;
  fps: number;
  chat: ChatPayload[];
  annotations: AnnotationPayload[];
  timeline: TimelineEntry[];
  transfers: TransferItem[];
}

export interface TransferSummaryEntry {
  transfer_id: string;
  file_name: string;
  size_bytes: number;
  direction: string;
  status: string;
}

export interface SessionSummary {
  session_id: string;
  invite_code: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  participants: Participant[];
  permissions_granted: string[];
  permissions_revoked: string[];
  transfers: TransferSummaryEntry[];
  notes: string;
  final_permissions: PermissionSet;
}

export interface MonitorInfo {
  id: string;
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  is_primary: boolean;
}

export interface CapturedFrameDto {
  header: {
    monitor_id: string;
    sequence: number;
    width: number;
    height: number;
    format: string;
    timestamp_ms: number;
  };
  data_url: string;
}

export interface AppSettings {
  theme: "dark" | "light";
  display_name: string;
  signaling_url: string;
  default_invite_ttl_seconds: number;
  default_save_dir: string;
}

export interface DeviceEntry {
  id: string;
  name: string;
  os: string;
  remote_id: string;
  online: boolean;
  latency_ms: number | null;
  last_seen: string;
}

export interface LocalIdentity {
  relay_id: string;
  one_time_password: string;
  otp_expires_at: string;
}

export interface WhiteboardStroke {
  id: string;
  points: Array<{ x: number; y: number }>;
  color: string;
}
