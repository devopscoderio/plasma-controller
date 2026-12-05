import { ENDPOINTS } from "./catalog";

/**
 * Same-origin proxy to physical controllers. Destinations are limited to:
 *  - devices in PLASMA_DEVICES (JSON array, tokens stay on the server), and
 *  - hosts listed in PLASMA_ALLOWED_HOSTS for browser-saved profiles.
 */
export interface ServerDevice {
  id: string;
  name: string;
  host: string;
  token: string;
  leds: number;
}

export function readServerDevices(): ServerDevice[] {
  const raw = process.env["PLASMA_DEVICES"];
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.flatMap((d: unknown) => {
      if (typeof d !== "object" || d === null) return [];
      const o = d as Record<string, unknown>;
      if (typeof o["id"] !== "string" || typeof o["host"] !== "string" || typeof o["token"] !== "string") return [];
      return [
        {
          id: o["id"],
          name: typeof o["name"] === "string" ? o["name"] : o["id"],
          host: o["host"],
          token: o["token"],
          leds: typeof o["leds"] === "number" ? o["leds"] : 50,
        },
      ];
    });
  } catch {
    console.error("PLASMA_DEVICES is not valid JSON");
    return [];
  }
}

export function allowedHosts(): string[] {
  return (process.env["PLASMA_ALLOWED_HOSTS"] ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

export function accessAllowed(request: Request): boolean {
  const key = process.env["PLASMA_ACCESS_KEY"];
  if (!key) return true;
  const got = request.headers.get("x-plasma-access") ?? "";
  if (got.length !== key.length) return false;
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= got.charCodeAt(i) ^ key.charCodeAt(i);
  return diff === 0;
}

const HOST_RE = /^[a-z0-9.-]+(:\d{1,5})?$|^\[[0-9a-f:]+\](:\d{1,5})?$/i;

export function validHost(host: string): boolean {
  return HOST_RE.test(host) && !host.includes("@") && !host.includes("/");
}

export function endpointAllowed(method: string, path: string): boolean {
  return ENDPOINTS.some((e) => e.method === method && e.path === path);
}

export function diagnose(status: number, err?: string): string {
  if (status === 0) {
    if (err?.includes("timeout")) return "The controller did not answer within 6 seconds. Check it is powered, on Wi-Fi and reachable from the machine running this app.";
    return "Could not reach the controller. Check the IP address or hostname, that it is on the same network as this server, and that port 80 is open.";
  }
  const map: Record<number, string> = {
    400: "The controller rejected the request body. Check field names and ranges.",
    401: "Missing or invalid bearer token. Check the API token matches API_TOKEN in config.py.",
    404: "Unknown method/path combination on the controller.",
    408: "The controller timed out reading the request.",
    500: "The controller reported an internal error.",
    503: "Too many concurrent clients (limit 4). Retry shortly.",
  };
  return map[status] ?? "";
}

export async function forward(host: string, token: string, method: string, path: string, body: unknown) {
  const started = Date.now();
  try {
    const res = await fetch(`http://${host}${path}`, {
      method,
      headers: {
        ...(path === "/health" ? {} : { Authorization: `Bearer ${token}` }),
        ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
      },
      ...(method === "POST" ? { body: JSON.stringify(body ?? {}) } : {}),
      signal: AbortSignal.timeout(6000),
    });
    const text = await res.text();
    let data: unknown = text;
    try {
      data = JSON.parse(text);
    } catch {
      /* keep text */
    }
    return { ok: res.ok, status: res.status, ms: Date.now() - started, data, diagnosis: diagnose(res.status) };
  } catch (e) {
    const msg = e instanceof Error ? `${e.name}: ${e.message}`.toLowerCase() : "network error";
    return { ok: false, status: 0, ms: Date.now() - started, data: null, error: "Controller unreachable", diagnosis: diagnose(0, msg) };
  }
}
