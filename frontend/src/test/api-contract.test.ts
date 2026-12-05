/**
 * The frontend must match the firmware in this repository (../main.py and
 * ../effects.py). These tests read the firmware source, so a change on either
 * side that breaks the contract fails here.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EFFECTS, ENDPOINTS, EVENTS, PATTERN_EFFECTS, PRESET_NAMES, presetEffect } from "@/lib/plasma/catalog";
import { rgbToHex } from "@/lib/plasma/color";

const firmwareDir = path.resolve(__dirname, "../../..");
const mainPy = readFileSync(path.join(firmwareDir, "main.py"), "utf8");
const effectsPy = readFileSync(path.join(firmwareDir, "effects.py"), "utf8");

/** Names inside a Python tuple literal assigned to `name`, e.g. NAME = ('a', 'b'). */
function pyTuple(src: string, name: string): string[] {
  const m = new RegExp(`^${name} = \\(([^)]*)\\)`, "m").exec(src);
  if (!m?.[1]) throw new Error(`${name} not found in firmware`);
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1] ?? "");
}

const firmwarePresets = new Map(
  [...effectsPy.matchAll(/^ {4}'([a-z_]+)': \{'colours': \[([^\]]*)\], 'effect': '([a-z_]+)', 'speed_ms': (\d+)\}/gm)].map((m) => [
    m[1] ?? "",
    { colours: [...(m[2] ?? "").matchAll(/'(#[0-9A-F]{6})'/gi)].map((c) => (c[1] ?? "").toUpperCase()), effect: m[3] ?? "", speed: Number(m[4]) },
  ]),
);

describe("frontend matches the firmware API", () => {
  it("found the firmware's presets", () => {
    expect(firmwarePresets.size).toBeGreaterThanOrEqual(26);
  });

  it("lists exactly the firmware's presets (aliases such as random excluded)", () => {
    expect([...PRESET_NAMES].sort()).toEqual([...firmwarePresets.keys()].sort());
    expect(effectsPy).toMatch(/PRESETS\['random'\] = PRESETS\['chaos'\]/);
  });

  it("uses each preset's firmware colours, default speed and effect", () => {
    for (const [name, fw] of firmwarePresets) {
      const meta = EFFECTS[name];
      expect(meta, name).toBeDefined();
      expect({ name, speed: meta?.speed, effect: presetEffect(name) }).toEqual({ name, speed: fw.speed, effect: fw.effect });
      // Chaos and rainbow draw their own colours; every other preview uses the preset's.
      if (name !== "chaos" && name !== "rainbow") expect({ name, palette: meta?.palette }).toEqual({ name, palette: fw.colours });
    }
  });

  it("offers exactly the firmware's pattern effects, in its order", () => {
    const basic = pyTuple(effectsPy, "BASIC_EFFECTS");
    const firmware = [...basic, "chase", "cycle", "wave", "rainbow", "temperature", "chaos",
      ...pyTuple(effectsPy, "CINEMATIC_EFFECTS"), ...pyTuple(effectsPy, "PRIMITIVE_EFFECTS")];
    expect(effectsPy).toMatch(/BASIC_EFFECTS \+ \('chase', 'cycle', 'wave', 'rainbow', 'temperature', 'chaos'\)/);
    expect(PATTERN_EFFECTS).toEqual(firmware);
  });

  it("allows exactly the firmware's endpoints through the proxy", () => {
    const routes = [...mainPy.matchAll(/^ {4}\('(GET|POST)', '([a-z/]+)'\): /gm)].map((m) => `${m[1]} ${m[2]}`);
    const firmware = ["GET /health", ...routes].sort();
    expect(ENDPOINTS.map((e) => `${e.method} ${e.path}`).sort()).toEqual(firmware);
  });

  it("shows events with the firmware's priorities, colours, effects and lifetimes", () => {
    const states = [...mainPy.matchAll(/^ {4}'([a-z_]+)': \((\d+), \((\d+),\s*(\d+),\s*(\d+)\), '([a-z]+)', (\d+)\),/gm)];
    expect(states.length).toBe(EVENTS.length);
    for (const m of states) {
      const e = EVENTS.find((x) => x.state === m[1]);
      expect(e, m[1]).toBeDefined();
      expect({ state: e?.state, priority: e?.priority, colour: e?.colour, effect: e?.effect, ttl: e?.ttl }).toEqual({
        state: m[1],
        priority: Number(m[2]),
        colour: rgbToHex([Number(m[3]), Number(m[4]), Number(m[5])]),
        effect: m[6],
        ttl: Number(m[7]),
      });
    }
  });

  it("reports preset names in /status", () => {
    expect(mainPy).toMatch(/'preset': p\.get\('preset'\) if p else None/);
  });
});
