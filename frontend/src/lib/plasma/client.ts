import { simHandle } from "./demo";
import type { ApiResult, DeviceRef } from "./types";

export const ACCESS_KEY_STORAGE = "plasma.accessKey";

function accessHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const k = window.localStorage.getItem(ACCESS_KEY_STORAGE);
  return k ? { "x-plasma-access": k } : {};
}

/** Reusable API client: demo devices are answered in-browser, real ones through the same-origin proxy. */
export async function apiRequest(device: DeviceRef, method: "GET" | "POST", path: string, body?: unknown): Promise<ApiResult> {
  const started = performance.now();
  if (device.kind === "demo") {
    await new Promise((r) => setTimeout(r, 25 + Math.random() * 40));
    const res = simHandle(method, path, method === "POST" ? (body ?? {}) : undefined);
    const ok = res.status >= 200 && res.status < 300;
    const err = !ok && typeof res.data === "object" && res.data && "error" in res.data ? String((res.data as { error: unknown }).error) : undefined;
    return { ok, status: res.status, ms: Math.round(performance.now() - started), data: res.data, simulated: true, ...(err ? { error: err } : {}) };
  }
  const target = device.kind === "server" ? { kind: "server", id: device.id } : { kind: "local", host: device.host, token: device.token };
  try {
    const res = await fetch("/api/proxy", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...accessHeaders() },
      body: JSON.stringify({ target, method, path, body }),
    });
    const json = (await res.json()) as Omit<ApiResult, "simulated">;
    return { ...json, simulated: false };
  } catch {
    return { ok: false, status: 0, ms: Math.round(performance.now() - started), data: null, error: "Proxy unreachable", diagnosis: "This app's server did not respond.", simulated: false };
  }
}

export async function fetchServerDevices(): Promise<{ devices: { id: string; name: string; host: string; leds: number }[]; keyRequired: boolean; authorised: boolean; localProfiles: boolean }> {
  try {
    const res = await fetch("/api/devices", { headers: accessHeaders() });
    return await res.json();
  } catch {
    return { devices: [], keyRequired: false, authorised: true, localProfiles: false };
  }
}
