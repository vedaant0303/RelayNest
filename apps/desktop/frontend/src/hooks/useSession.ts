import { useCallback, useEffect, useState } from "react";
import { relaynestApi } from "../services/relaynestApi";
import type {
  AppSettings,
  DeviceEntry,
  LocalIdentity,
  MonitorInfo,
  SessionSnapshot,
  SessionSummary,
} from "../types/relaynest";

export type ScreenRoute =
  | "home"
  | "devices"
  | "shared"
  | "files"
  | "history"
  | "settings"
  | "create"
  | "join"
  | "active"
  | "summary";

export function useSession() {
  const [route, setRoute] = useState<ScreenRoute>("home");
  const [settings, setSettings] = useState<AppSettings>({
    theme: "dark",
    display_name: "dev.user",
    signaling_url: "wss://relaynest-signaling-server.onrender.com/ws",
    default_invite_ttl_seconds: 600,
    default_save_dir: "Downloads/RelayNest",
  });
  const [identity, setIdentity] = useState<LocalIdentity>({
    relay_id: "458 721 903",
    one_time_password: "9 F 7 K 2 D",
    otp_expires_at: new Date(Date.now() + 600_000).toISOString(),
  });
  const [devices, setDevices] = useState<DeviceEntry[]>([]);
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [recentSessions, setRecentSessions] = useState<SessionSummary[]>([]);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    void (async () => {
      try {
        const [loadedSettings, recent, mons, idInfo, devList] = await Promise.all([
          relaynestApi.getSettings(),
          relaynestApi.getRecentSessions(),
          relaynestApi.listMonitors(),
          relaynestApi.getLocalIdentity(),
          relaynestApi.listDevices(),
        ]);
        setSettings(loadedSettings);
        setRecentSessions(recent);
        setMonitors(mons);
        setIdentity(idInfo);
        setDevices(devList);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    })();
  }, []);

  // Poll live backend snapshot while creating, joining, or inside an active cross-PC session.
  useEffect(() => {
    if (route !== "create" && route !== "join" && route !== "active") {
      return;
    }
    const timer = setInterval(() => {
      void (async () => {
        try {
          const live = await relaynestApi.getSessionSnapshot();
          if (!live) return;
          setSnapshot(live);
          if (route === "join" && live.state === "active") {
            setRoute("active");
          } else if (route === "join" && live.state === "ended") {
            setError("The host declined or closed the session.");
          }
        } catch {
          // Ignore transient poll errors.
        }
      })();
    }, 350);
    return () => clearInterval(timer);
  }, [route]);

  const updateSettings = useCallback(async (next: AppSettings) => {
    const saved = await relaynestApi.updateSettings(next);
    setSettings(saved);
  }, []);

  const rotateOtp = useCallback(async () => {
    const next = await relaynestApi.rotateOtp();
    setIdentity(next);
  }, []);

  const addDevice = useCallback(async (name: string, os: string, remoteId: string) => {
    const next = await relaynestApi.addDevice(name, os, remoteId);
    setDevices(next);
  }, []);

  const removeDevice = useCallback(async (deviceId: string) => {
    const next = await relaynestApi.removeDevice(deviceId);
    setDevices(next);
  }, []);

  const startCreateSession = useCallback(
    async (hostName?: string, goDirectlyActive = false) => {
      setError(null);
      const snap = await relaynestApi.createSession(
        hostName ?? settings.display_name,
        settings.default_invite_ttl_seconds
      );
      setSnapshot(snap);
      if (goDirectlyActive) {
        await relaynestApi.simulateIncomingJoin("Remote Helper");
        const active = await relaynestApi.decideJoinRequest(true);
        setSnapshot(active);
        setRoute("active");
      } else {
        setRoute("create");
      }
    },
    [settings]
  );

  const submitJoin = useCallback(async (inviteCode: string, helperName: string) => {
    setError(null);
    const snap = await relaynestApi.submitJoinRequest(inviteCode, helperName);
    setSnapshot(snap);
  }, []);

  const quickConnect = useCallback(
    async (targetId: string) => {
      setError(null);
      const trimmed = targetId.trim();
      if (!trimmed) {
        setRoute("join");
        return;
      }
      const normalized = trimmed.toUpperCase().startsWith("RN-")
        ? trimmed.toUpperCase()
        : `RN-${trimmed.replace(/\s+/g, "-")}`;
      const snap = await relaynestApi.submitJoinRequest(normalized, settings.display_name);
      setSnapshot(snap);
      setRoute("join");
    },
    [settings.display_name]
  );

  const simulateIncomingJoin = useCallback(async (helperName: string) => {
    setError(null);
    const snap = await relaynestApi.simulateIncomingJoin(helperName);
    setSnapshot(snap);
  }, []);

  const decideJoin = useCallback(async (accepted: boolean) => {
    setError(null);
    const snap = await relaynestApi.decideJoinRequest(accepted);
    setSnapshot(snap);
    if (accepted && snap.state === "active") {
      setRoute("active");
    }
  }, []);

  const endActiveSession = useCallback(
    async (notes?: string) => {
      setError(null);
      const result = await relaynestApi.endSession(settings.display_name, notes);
      setSummary(result);
      setSnapshot(null);
      setRecentSessions((prev) => [result, ...prev]);
      setRoute("summary");
    },
    [settings.display_name]
  );

  return {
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
  };
}
