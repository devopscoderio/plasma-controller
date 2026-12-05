import { chaosSceneAt } from "./render";
import { EVENTS, PATTERN_EFFECTS, PRESET_NAMES, effectMeta, eventDef, presetEffect, byteLength, MAX_BODY_BYTES } from "./catalog";
import { isHex, rgbToHex } from "./color";
import type { DeviceStatus } from "./types";

/**
 * In-browser simulation of the Plasma Stick REST API. Behaviour and error
 * messages follow the firmware (main.py), so demo mode answers like the board.
 */

/** name is set when the entry came from a preset; the firmware reports it as `preset`. */
type Entry = { name?: string; colours: string[]; effect: string; speed: number };

interface SimState {
  powered: boolean;
  brightness: number;
  manual: { colour: string; effect: string } | null;
  pattern: (Entry & { expires: number }) | null;
  events: Map<string, number>; // state -> expiry (0 = none)
  cycle: { entries: Entry[]; seconds: number; loop: boolean; started: number } | null;
  temp: { min: number; max: number };
  bootAt: number;
}

const MAX_BRIGHTNESS = 1;

function fresh(): SimState {
  return {
    powered: true,
    brightness: 0.15,
    manual: null,
    pattern: { name: "rainbow", colours: effectMeta("rainbow").palette, effect: "rainbow", speed: effectMeta("rainbow").speed, expires: 0 },
    events: new Map([["healthy", 0]]),
    cycle: null,
    temp: { min: 10, max: 40 },
    bootAt: Date.now(),
  };
}

let state = fresh();

type Res = { status: number; data: unknown };
const bad = (error: string): Res => ({ status: 400, data: { error } });
const missing = (field: string): Res => bad(`Missing or unknown field: ${field}`);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const intIn = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

export function simTemperature(now = Date.now()): { celsius: number; average: number } {
  const t = now / 1000;
  const base = 27 + 1.6 * Math.sin(t / 90) + 0.8 * Math.sin(t / 23);
  const jitter = Math.sin(t * 7.3) * 0.25;
  return { celsius: +(base + jitter).toFixed(1), average: +base.toFixed(1) };
}

function prune(now: number) {
  for (const [k, exp] of state.events) if (exp && exp <= now) state.events.delete(k);
  if (state.pattern?.expires && state.pattern.expires <= now) state.pattern = null;
  const c = state.cycle;
  if (c && !c.loop && now - c.started >= c.entries.length * c.seconds * 1000) {
    state.cycle = null;
    state.pattern = null;
  }
}

function selected(): string | null {
  let best: string | null = null;
  let pr = -1;
  for (const k of state.events.keys()) {
    const p = eventDef(k)?.priority ?? 0;
    if (p > pr) {
      pr = p;
      best = k;
    }
  }
  return best;
}

function currentCycleEntry(now: number) {
  const c = state.cycle;
  if (!c) return null;
  const elapsed = (now - c.started) / 1000;
  const idx = Math.floor(elapsed / c.seconds) % c.entries.length;
  const next_in = Math.ceil(c.seconds - (elapsed % c.seconds));
  const entry = c.entries[idx];
  return entry ? { entry, idx, next_in } : null;
}

export function simStatus(now = Date.now()): DeviceStatus {
  prune(now);
  const cur = currentCycleEntry(now);
  const pat = cur ? cur.entry : state.pattern;
  const effect = pat?.effect ?? null;
  const chaos = effect === "chaos" ? chaosSceneAt(now - state.bootAt).scene : null;
  const status: DeviceStatus = {
    powered: state.powered,
    selected: selected(),
    active: [...state.events.keys()],
    brightness: state.brightness,
    manual: state.manual !== null,
    pattern: pat !== null,
    pattern_effect: effect,
    preset: pat?.name ?? null,
    chaos_scene: chaos,
    cycle:
      cur && state.cycle
        ? {
            name: cur.entry.name ?? cur.entry.effect,
            position: cur.idx + 1,
            count: state.cycle.entries.length,
            seconds: state.cycle.seconds,
            loop: state.cycle.loop,
            next_in: cur.next_in,
          }
        : null,
  };
  status.sim = {
    colours: pat?.colours ?? [],
    speed: pat?.speed ?? 1000,
    effect: effect ?? "off",
    ...(state.manual ? { manual_colour: state.manual.colour, manual_effect: state.manual.effect } : {}),
  };
  return status;
}

export const simBootAt = () => state.bootAt;

const PRESETS_AND_ALIASES = [...PRESET_NAMES, "random"];
const TTL_ERROR = "ttl must be 0-86400 seconds";

/** A preset name or object, or a custom pattern; returns the entry or the firmware's error text. */
function parseEntry(v: unknown): Entry | string {
  if (typeof v === "string") {
    if (!PRESETS_AND_ALIASES.includes(v)) return "Unknown preset";
    const m = effectMeta(v === "random" ? "chaos" : v);
    return { name: v, colours: m.palette, effect: presetEffect(v === "random" ? "chaos" : v), speed: m.speed };
  }
  if (!isObj(v)) return "must be a preset name or an object";
  if (v["name"] !== undefined) {
    if (typeof v["name"] !== "string") return "Unknown preset";
    const base = parseEntry(v["name"]);
    if (typeof base === "string") return base;
    if (v["effect"] !== undefined) {
      if (typeof v["effect"] !== "string" || !PATTERN_EFFECTS.includes(v["effect"])) return "Invalid effect";
      base.effect = v["effect"];
    }
    if (v["speed_ms"] !== undefined) {
      if (!intIn(v["speed_ms"], 50, 10000)) return "speed_ms must be 50-10000";
      base.speed = v["speed_ms"] as number;
    }
    return base;
  }
  const colours = v["colours"];
  if (colours === undefined) return "missing colours";
  if (!Array.isArray(colours) || colours.length < 1 || colours.length > 16) return "1-16 colours required";
  const effect = v["effect"] ?? "solid";
  if (typeof effect !== "string" || !PATTERN_EFFECTS.includes(effect)) return "Invalid effect";
  const speed = v["speed_ms"] ?? 500;
  if (!intIn(speed, 50, 10000)) return "speed_ms must be 50-10000";
  const hex: string[] = [];
  for (const c of colours) {
    if (typeof c === "string" && isHex(c)) hex.push(c.toUpperCase());
    else if (Array.isArray(c) && c.length === 3 && c.every((x) => intIn(x, 0, 255)))
      hex.push(rgbToHex([c[0] as number, c[1] as number, c[2] as number]));
    else return "Invalid colour";
  }
  return { colours: hex, effect, speed: speed as number };
}

/** Firmware ttl check: whole seconds, 0 (until cleared) to 86400. */
const ttlOf = (v: unknown, fallback = 0): number | null => {
  const ttl = v ?? fallback;
  return intIn(ttl, 0, 86400) ? (ttl as number) : null;
};

function setPattern(e: Entry, ttl: number, now: number) {
  state.pattern = { ...e, expires: ttl ? now + ttl * 1000 : 0 };
  state.manual = null;
}

/** Removes the pattern; the firmware also stops a cycle on hand-picked changes. */
function stopPattern() {
  state.pattern = null;
}

export function simHandle(method: string, path: string, body: unknown): Res {
  const now = Date.now();
  prune(now);
  if (body !== undefined && byteLength(body) > MAX_BODY_BYTES) return bad(`Body must be at most ${MAX_BODY_BYTES} bytes`);
  const b = isObj(body) ? body : {};
  const ok = (): Res => ({ status: 200, data: { ok: true, selected: selected() } });
  const key = `${method} ${path}`;
  switch (key) {
    case "GET /health":
      return { status: 200, data: { ok: true } };
    case "GET /status":
      return { status: 200, data: simStatus(now) };
    case "GET /presets":
      return { status: 200, data: { presets: PRESET_NAMES, effects: PATTERN_EFFECTS } };
    case "GET /temperature": {
      const t = simTemperature(now);
      return { status: 200, data: { celsius: t.celsius, average_celsius: t.average, min: state.temp.min, max: state.temp.max, sensor: "RP2040 die (simulated)" } };
    }
    case "POST /on":
      state.powered = true;
      // Firmware: with nothing else to show, turning on shows "healthy".
      if (!selected() && !state.pattern && !state.cycle && !state.manual) state.events.set("healthy", 0);
      return ok();
    case "POST /off":
      state.powered = false;
      return ok();
    case "POST /brightness": {
      const v = b["value"];
      if (v === undefined) return missing("value");
      if (typeof v !== "number" || v < 0 || v > MAX_BRIGHTNESS) return bad(`value must be 0-${MAX_BRIGHTNESS}`);
      state.brightness = v;
      return ok();
    }
    case "POST /colour": {
      for (const f of ["r", "g", "b"]) if (b[f] === undefined) return missing(f);
      const { r, g, b: bl } = b as { r?: unknown; g?: unknown; b?: unknown };
      if (![r, g, bl].every((x) => intIn(x, 0, 255))) return bad("r, g and b must be 0-255");
      stopPattern();
      state.cycle = null;
      state.manual = { colour: rgbToHex([r as number, g as number, bl as number]), effect: "solid" };
      return ok();
    }
    case "POST /effect": {
      const e = b["effect"];
      if (e === undefined) return missing("effect");
      if (e !== "solid" && e !== "pulse" && e !== "flash") return bad("effect must be solid, pulse or flash");
      // Firmware: keeps the manual colour, else uses the shown event's (or healthy's) colour.
      const colour = state.manual?.colour ?? eventDef(selected() ?? "healthy")?.colour ?? "#00FF00";
      stopPattern();
      state.cycle = null;
      state.manual = { colour, effect: e };
      return ok();
    }
    case "POST /preset": {
      if (b["name"] === undefined) return missing("name");
      const e = parseEntry({ ...b, name: b["name"] });
      if (typeof e === "string") return bad(e);
      const ttl = ttlOf(b["ttl"]);
      if (ttl === null) return bad(TTL_ERROR);
      setPattern(e, ttl, now);
      state.cycle = null;
      return ok();
    }
    case "POST /pattern": {
      if (b["colours"] === undefined) return missing("colours");
      const e = parseEntry({ colours: b["colours"], effect: b["effect"], speed_ms: b["speed_ms"] });
      if (typeof e === "string") return bad(e);
      const ttl = ttlOf(b["ttl"]);
      if (ttl === null) return bad(TTL_ERROR);
      setPattern(e, ttl, now);
      state.cycle = null;
      return ok();
    }
    case "POST /pattern/clear":
      stopPattern();
      state.cycle = null;
      return ok();
    case "POST /cycle":
    case "POST /cycle/custom": {
      let raw: unknown[] = PRESET_NAMES;
      if (key === "POST /cycle/custom") {
        if (b["presets"] === undefined) return missing("presets");
        raw = b["presets"] as unknown[];
      }
      const seconds = b["seconds"] ?? 15;
      if (!intIn(seconds, 1, 3600)) return bad("seconds must be a whole number from 1 to 3600");
      const loop = b["loop"] ?? true;
      if (typeof loop !== "boolean") return bad("loop must be true or false");
      if (!Array.isArray(raw) || raw.length < 1 || raw.length > 32) return bad("presets must be a list of 1-32 items");
      const entries: Entry[] = [];
      for (const [i, r] of raw.entries()) {
        const e = parseEntry(r);
        if (typeof e === "string") return bad(`Item ${i + 1}: ${e}`);
        entries.push(e);
      }
      state.cycle = { entries, seconds: seconds as number, loop, started: now };
      state.manual = null;
      return { status: 200, data: { ok: true, cycle: simStatus(now).cycle } };
    }
    case "POST /cycle/stop":
      if (state.cycle) {
        state.cycle = null;
        stopPattern(); // firmware: stopping a cycle returns to normal status
      }
      return ok();
    case "POST /event": {
      const s = b["state"];
      if (s === undefined) return missing("state");
      const def = typeof s === "string" ? eventDef(s) : undefined;
      if (!def) return bad("Unknown state");
      const active = b["active"] ?? true;
      if (typeof active !== "boolean") return bad("active must be true or false");
      const ttl = ttlOf(b["ttl"], def.ttl);
      if (ttl === null) return bad(TTL_ERROR);
      if (active) state.events.set(def.state, ttl ? now + ttl * 1000 : 0);
      else state.events.delete(def.state);
      state.manual = null;
      return ok();
    }
    case "POST /temperature/config": {
      const min = b["min"] ?? state.temp.min;
      const max = b["max"] ?? state.temp.max;
      if (typeof min !== "number" || typeof max !== "number" || min < -40 || max > 100 || min >= max)
        return bad("Temperature range must satisfy -40 <= min < max <= 100");
      state.temp = { min, max };
      return ok();
    }
    case "POST /temperature/on": {
      const ttl = ttlOf(b["ttl"]);
      if (ttl === null) return bad(TTL_ERROR);
      setPattern({ colours: ["#0000FF"], effect: "temperature", speed: 500 }, ttl, now);
      state.cycle = null;
      return ok();
    }
    case "POST /temperature/off":
      if (state.pattern?.effect === "temperature") state.pattern = null;
      return ok();
    case "POST /clear":
      state.events.clear();
      state.manual = null;
      stopPattern();
      state.cycle = null;
      return ok();
    default:
      return { status: 404, data: { error: "Not found" } };
  }
}

export function simReset() {
  state = fresh();
}

export const SIM_EVENTS = EVENTS;
