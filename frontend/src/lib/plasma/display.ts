import { effectMeta, eventDef } from "./catalog";
import type { DeviceStatus } from "./types";

export interface Display {
  effect: string;
  colours: string[];
  speed: number;
  source: "off" | "event" | "manual" | "pattern" | "idle";
  label: string;
}

export interface LastApplied {
  name: string;
  effect: string;
  colours: string[];
  speed: number;
}

/** Applies the README display rules to decide what the strip is showing. */
export function resolveDisplay(s: DeviceStatus | null, last: LastApplied | null, manualColour: string | null): Display {
  if (!s) return { effect: "off", colours: [], speed: 1000, source: "idle", label: "Waiting for controller" };
  if (!s.powered) return { effect: "off", colours: [], speed: 1000, source: "off", label: "Master off" };
  const ev = eventDef(s.selected);
  const eventDisplay = (): Display => ({
    effect: ev!.effect,
    colours: [ev!.colour],
    speed: ev!.effect === "flash" ? 600 : 1600,
    source: "event",
    label: ev!.label,
  });
  if (ev && ev.priority >= 80) return eventDisplay();
  if (s.manual) {
    const colour = s.sim?.manual_colour ?? manualColour ?? "#FFFFFF";
    const eff = s.sim?.manual_effect ?? "solid";
    return { effect: eff, colours: [colour], speed: 1500, source: "manual", label: `Manual colour ${colour}` };
  }
  if (ev && ev.priority >= 30) return eventDisplay();
  if (s.pattern && s.pattern_effect) {
    // Firmware reports the effect (christmas runs "chase") and, when it came from one, the preset.
    const name = s.preset ?? s.pattern_effect;
    if (s.sim && s.sim.effect !== "off")
      return { effect: s.sim.effect, colours: s.sim.colours, speed: s.sim.speed, source: "pattern", label: effectMeta(name).label };
    if (last && (last.name === name || last.effect === name))
      return { effect: last.effect, colours: last.colours, speed: last.speed, source: "pattern", label: effectMeta(name).label };
    const m = effectMeta(name);
    return { effect: s.pattern_effect, colours: m.palette, speed: m.speed, source: "pattern", label: m.label };
  }
  if (ev) return eventDisplay();
  return { effect: "off", colours: [], speed: 1000, source: "idle", label: "Nothing selected" };
}
