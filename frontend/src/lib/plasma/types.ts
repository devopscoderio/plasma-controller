export interface CycleStatus {
  name: string;
  position: number;
  count: number;
  seconds: number;
  loop: boolean;
  next_in: number;
}

export interface DeviceStatus {
  powered: boolean;
  selected: string | null;
  active: string[];
  brightness: number;
  manual: boolean;
  pattern: boolean;
  pattern_effect: string | null;
  /** Preset name when the pattern came from a preset or cycle entry. Absent on older firmware. */
  preset?: string | null;
  chaos_scene: string | null;
  cycle: CycleStatus | null;
  /** Simulator-only hint so previews can show the exact palette. Never sent by hardware. */
  sim?: { colours: string[]; speed: number; effect: string; manual_colour?: string; manual_effect?: string };
}

export interface TemperatureReading {
  celsius: number;
  average_celsius: number;
  min: number;
  max: number;
  sensor?: string;
}

export interface ApiResult {
  ok: boolean;
  status: number;
  ms: number;
  data: unknown;
  error?: string;
  diagnosis?: string;
  simulated: boolean;
}

export type DeviceRef =
  | { kind: "demo"; id: "demo"; name: string; leds: number }
  | { kind: "server"; id: string; name: string; host: string; leds: number }
  | { kind: "local"; id: string; name: string; host: string; token: string; leds: number };

export interface LocalDevice {
  id: string;
  name: string;
  host: string;
  token: string;
  leds: number;
}
