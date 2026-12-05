import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { apiRequest, fetchServerDevices } from "@/lib/plasma/client";
import { PATTERN_EFFECTS, PRESET_NAMES, effectMeta, presetEffect } from "@/lib/plasma/catalog";
import { resolveDisplay, type Display, type LastApplied } from "@/lib/plasma/display";
import { ACTIVE, loadLocalDevices, loadTemps, saveLocalDevices, saveTemps, type TempPoint } from "@/lib/plasma/storage";
import type { ApiResult, DeviceRef, DeviceStatus, LocalDevice, TemperatureReading } from "@/lib/plasma/types";

export const DEMO_DEVICE: DeviceRef = { kind: "demo", id: "demo", name: "Demo controller", leds: 50 };

type Connection = "demo" | "online" | "offline" | "connecting";

interface Ctx {
  device: DeviceRef;
  devices: DeviceRef[];
  localDevices: LocalDevice[];
  setLocalDevices: (d: LocalDevice[]) => void;
  selectDevice: (key: string) => void;
  deviceKey: string;
  serverInfo: { keyRequired: boolean; authorised: boolean; localProfiles: boolean };
  reloadServerDevices: () => void;
  connection: Connection;
  lastError: string | null;
  status: DeviceStatus | null;
  temperature: TemperatureReading | null;
  tempHistory: TempPoint[];
  clearTempHistory: () => void;
  presets: string[];
  effects: string[];
  presetsSimulated: boolean;
  display: Display;
  call: (method: "GET" | "POST", path: string, body?: unknown) => Promise<ApiResult>;
  refresh: () => Promise<void>;
}

const C = createContext<Ctx | null>(null);

export const keyOf = (d: DeviceRef) => (d.kind === "demo" ? "demo" : `${d.kind}:${d.id}`);

function normaliseList(v: unknown, keys: string[]): string[] | null {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    for (const k of keys) {
      const x = o[k];
      if (Array.isArray(x)) return x.map((e) => (typeof e === "string" ? e : e && typeof e === "object" && "name" in e ? String((e as { name: unknown }).name) : "")).filter(Boolean);
      if (x && typeof x === "object") return Object.keys(x);
    }
  }
  return null;
}

export function ControllerProvider({ children }: { children: ReactNode }) {
  const [serverDevices, setServerDevices] = useState<DeviceRef[]>([]);
  const [serverInfo, setServerInfo] = useState({ keyRequired: false, authorised: true, localProfiles: false });
  const [localDevices, setLocal] = useState<LocalDevice[]>([]);
  const [deviceKey, setDeviceKey] = useState("demo");
  const [status, setStatus] = useState<DeviceStatus | null>(null);
  const [temperature, setTemperature] = useState<TemperatureReading | null>(null);
  const [tempHistory, setTempHistory] = useState<TempPoint[]>([]);
  const [connection, setConnection] = useState<Connection>("demo");
  const [lastError, setLastError] = useState<string | null>(null);
  const [presets, setPresets] = useState<string[]>(PRESET_NAMES);
  const [effects, setEffects] = useState<string[]>(PATTERN_EFFECTS);
  const [presetsSimulated, setPresetsSimulated] = useState(true);
  const [last, setLast] = useState<LastApplied | null>(null);
  const [manualColour, setManualColour] = useState<string | null>(null);

  const reloadServerDevices = useCallback(() => {
    fetchServerDevices().then((r) => {
      setServerInfo({ keyRequired: r.keyRequired, authorised: r.authorised, localProfiles: r.localProfiles });
      setServerDevices(r.devices.map((d) => ({ kind: "server" as const, ...d })));
    });
  }, []);

  useEffect(() => {
    setLocal(loadLocalDevices());
    setDeviceKey(window.localStorage.getItem(ACTIVE) ?? "demo");
    reloadServerDevices();
  }, [reloadServerDevices]);

  const devices = useMemo<DeviceRef[]>(
    () => [DEMO_DEVICE, ...serverDevices, ...localDevices.map((d) => ({ kind: "local" as const, ...d }))],
    [serverDevices, localDevices],
  );
  const device = devices.find((d) => keyOf(d) === deviceKey) ?? DEMO_DEVICE;
  const deviceRef = useRef(device);
  deviceRef.current = device;

  const setLocalDevices = (d: LocalDevice[]) => {
    setLocal(d);
    saveLocalDevices(d);
  };
  const selectDevice = (key: string) => {
    setDeviceKey(key);
    window.localStorage.setItem(ACTIVE, key);
  };

  const refresh = useCallback(async () => {
    const d = deviceRef.current;
    const r = await apiRequest(d, "GET", "/status");
    if (keyOf(deviceRef.current) !== keyOf(d)) return;
    if (r.ok && r.data && typeof r.data === "object") {
      setStatus(r.data as DeviceStatus);
      setConnection(d.kind === "demo" ? "demo" : "online");
      setLastError(null);
    } else {
      setConnection("offline");
      setLastError(r.diagnosis || r.error || `HTTP ${r.status}`);
    }
  }, []);

  const pollTemp = useCallback(async () => {
    const d = deviceRef.current;
    const r = await apiRequest(d, "GET", "/temperature");
    if (keyOf(deviceRef.current) !== keyOf(d) || !r.ok || !r.data || typeof r.data !== "object") return;
    const t = r.data as TemperatureReading;
    setTemperature(t);
    setTempHistory((h) => {
      const next = [...h, { t: Date.now(), c: t.celsius, avg: t.average_celsius }].slice(-720);
      saveTemps(keyOf(d), next);
      return next;
    });
  }, []);

  // Reset and poll whenever the device changes.
  useEffect(() => {
    setStatus(null);
    setTemperature(null);
    setLast(null);
    setConnection(device.kind === "demo" ? "demo" : "connecting");
    setTempHistory(loadTemps(keyOf(device)));
    let alive = true;
    apiRequest(device, "GET", "/presets").then((r) => {
      if (!alive) return;
      const p = r.ok ? normaliseList(r.data, ["presets", "names"]) : null;
      const e = r.ok ? normaliseList(r.data, ["effects", "patterns", "pattern_effects"]) : null;
      setPresets(p && p.length ? p : PRESET_NAMES);
      setEffects(e && e.length ? e : PATTERN_EFFECTS);
      setPresetsSimulated(!(r.ok && !r.simulated && p && p.length));
    });
    refresh();
    pollTemp();
    const a = setInterval(refresh, device.kind === "demo" ? 1000 : 3000);
    const b = setInterval(pollTemp, 5000);
    return () => {
      alive = false;
      clearInterval(a);
      clearInterval(b);
    };
  }, [keyOf(device), refresh, pollTemp]); // eslint-disable-line react-hooks/exhaustive-deps

  const call = useCallback(
    async (method: "GET" | "POST", path: string, body?: unknown) => {
      const r = await apiRequest(deviceRef.current, method, path, body);
      if (r.ok && method === "POST") {
        const b = (body ?? {}) as Record<string, unknown>;
        if (path === "/pattern" && Array.isArray(b["colours"]))
          setLast({ name: String(b["effect"] ?? "solid"), effect: String(b["effect"] ?? "solid"), colours: (b["colours"] as unknown[]).map(String), speed: Number(b["speed_ms"] ?? 500) });
        if (path === "/preset" && typeof b["name"] === "string") {
          // Remember a speed override so the preview matches the strip.
          const name = b["name"];
          const m = effectMeta(name);
          setLast(typeof b["speed_ms"] === "number" ? { name, effect: presetEffect(name), colours: m.palette, speed: b["speed_ms"] } : null);
        }
        if (path === "/colour") setManualColour(`#${[b["r"], b["g"], b["b"]].map((x) => Number(x).toString(16).padStart(2, "0")).join("")}`.toUpperCase());
        refresh();
      }
      if (!r.ok && r.status === 0 && deviceRef.current.kind !== "demo") {
        setConnection("offline");
        setLastError(r.diagnosis || r.error || null);
      }
      return r;
    },
    [refresh],
  );

  const display = useMemo(() => resolveDisplay(status, last, manualColour), [status, last, manualColour]);

  const clearTempHistory = () => {
    setTempHistory([]);
    saveTemps(keyOf(device), []);
  };

  return (
    <C.Provider
      value={{
        device, devices, localDevices, setLocalDevices, selectDevice, deviceKey: keyOf(device), serverInfo, reloadServerDevices,
        connection, lastError, status, temperature, tempHistory, clearTempHistory, presets, effects, presetsSimulated, display, call, refresh,
      }}
    >
      {children}
    </C.Provider>
  );
}

export function useController() {
  const v = useContext(C);
  if (!v) throw new Error("useController outside ControllerProvider");
  return v;
}

export function tempRatio(t: TemperatureReading | null) {
  if (!t) return 0.5;
  return (t.average_celsius - t.min) / Math.max(1, t.max - t.min);
}
