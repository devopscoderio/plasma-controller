/** Static knowledge taken from the controller README (source of truth for the API). */

export const LINKS = {
  github: "https://github.com/devopscoderio/plasma-controller",
  docs: "https://github.com/devopscoderio/plasma-controller#readme",
  hardware: "https://shop.pimoroni.com/products/plasma-stick-2040-w",
  devopscoder: "https://devopscoder.io",
} as const;

export type Category = "ambient" | "cinematic" | "seasonal" | "particle" | "chaos" | "temperature";

export const CATEGORIES: { id: Category; label: string; blurb: string }[] = [
  { id: "ambient", label: "Ambient lighting", blurb: "Calm, slow and room-friendly" },
  { id: "cinematic", label: "Cinematic effects", blurb: "Big-screen inspired motion" },
  { id: "seasonal", label: "Seasonal effects", blurb: "Holidays and celebrations" },
  { id: "particle", label: "Particle animations", blurb: "Comets, sparks and bursts" },
  { id: "chaos", label: "Random and Chaos", blurb: "Generated scenes that never repeat" },
  { id: "temperature", label: "Temperature monitoring", blurb: "Colour driven by chip temperature" },
];

export interface EffectMeta {
  label: string;
  description: string;
  category: Category;
  /** Default colours. For presets these are the firmware's own (effects.py PRESETS). */
  palette: string[];
  /** Default speed_ms. For presets this is the firmware default; its meaning varies by effect. */
  speed: number;
  /** Effect the firmware runs for this preset, when it differs from the preset's name. */
  effect?: string;
}

/**
 * Presets mirror PRESETS in the firmware's effects.py: palette and speed are the
 * defaults the controller uses, so previews and "Configure" match the strip.
 * Entries without a preset (solid, pulse, flash, chase, cycle, wave) are pattern
 * effects; their speed is the /pattern default of 500 ms.
 */
export const EFFECTS: Record<string, EffectMeta> = {
  christmas: { label: "Christmas", description: "Red, green and gold chase", category: "seasonal", palette: ["#FF0000", "#00FF00", "#FFD700"], speed: 250, effect: "chase" },
  halloween: { label: "Halloween", description: "Orange, purple and black chase", category: "seasonal", palette: ["#FF6500", "#8000FF", "#000000"], speed: 350, effect: "chase" },
  rainbow: { label: "Rainbow", description: "Continuous full-spectrum colour rotation", category: "seasonal", palette: ["#FF0000"], speed: 5000 },
  fireworks: { label: "Fireworks", description: "Rockets climb and burst into fading sparks", category: "seasonal", palette: ["#FF3040", "#40FF60", "#4080FF", "#FFD040", "#D040FF"], speed: 1500 },
  temperature: { label: "Temperature", description: "Blue-to-red colour based on chip temperature", category: "temperature", palette: ["#0000FF"], speed: 500 },
  chaos: { label: "Chaos", description: "Random scenes every 2–8 s with changing palettes, speed and direction", category: "chaos", palette: ["#FFFFFF"], speed: 500 },
  cyberpunk: { label: "Cyberpunk", description: "Neon pink and cyan bands racing through dark purple", category: "cinematic", palette: ["#FF1493", "#40F0FF", "#1A0033"], speed: 1400 },
  knight_rider: { label: "Knight Rider", description: "Sweeping red beam with a fading trail", category: "cinematic", palette: ["#FF1010"], speed: 1500 },
  lightsaber: { label: "Lightsaber", description: "Blade extends from the last LED, hums and retracts when cleared", category: "cinematic", palette: ["#2A6BFF"], speed: 600 },
  matrix: { label: "Matrix", description: "Green streams with pale leading pixels", category: "cinematic", palette: ["#50FF00"], speed: 90 },
  hyperspace: { label: "Hyperspace", description: "White and blue particles accelerating out from the centre", category: "cinematic", palette: ["#FFFFFF", "#2848D8"], speed: 1200 },
  arc_reactor: { label: "Arc Reactor", description: "Cyan energy pulses peaking white", category: "cinematic", palette: ["#40D8F8"], speed: 900 },
  scanner: { label: "Scanner", description: "Soft beam gliding end to end", category: "cinematic", palette: ["#00FFC0", "#FF00A0"], speed: 2000 },
  theatre: { label: "Theatre", description: "Marquee lights stepping along", category: "cinematic", palette: ["#FFB000", "#FFFFFF"], speed: 150 },
  comet: { label: "Comet", description: "Bright head with a fading tail, new colour each lap", category: "particle", palette: ["#00C8FF", "#FF2EC4", "#FFD000"], speed: 2000 },
  bounce: { label: "Bounce", description: "One ball per colour bouncing at its own speed", category: "particle", palette: ["#FF3030", "#30FF60", "#3070FF"], speed: 2500 },
  ripple: { label: "Ripple", description: "Rings spreading from random points", category: "particle", palette: ["#00E5FF", "#7A5CFF"], speed: 2000 },
  sparkle: { label: "Sparkle", description: "Random LEDs flash and die away", category: "particle", palette: ["#FFFFFF", "#A0D8FF"], speed: 80 },
  confetti: { label: "Confetti", description: "Random colourful pieces that fade", category: "particle", palette: ["#FFFFFF"], speed: 800 },
  fire: { label: "Fire", description: "Flickering flames rising from the first LED", category: "particle", palette: ["#B00000", "#FF5000", "#FFC020", "#FFF0A0"], speed: 60 },
  heartbeat: { label: "Heartbeat", description: "Double pulse, then a rest", category: "particle", palette: ["#FF0020"], speed: 1100 },
  wipe: { label: "Wipe", description: "Each colour fills the strip in turn", category: "particle", palette: ["#FF0000", "#00FF00", "#0000FF"], speed: 1500 },
  chase: { label: "Chase", description: "Colours step along the strip", category: "particle", palette: ["#FF0080", "#00FFFF", "#8000FF"], speed: 500 },
  twinkle: { label: "Twinkle", description: "LEDs fade gently in and out", category: "ambient", palette: ["#FFD27F", "#FFFFFF", "#9FC8FF"], speed: 2000 },
  gradient: { label: "Gradient", description: "Smooth drifting palette", category: "ambient", palette: ["#FF0080", "#FF8C00", "#00C8FF"], speed: 6000 },
  breathing: { label: "Breathing", description: "Slow whole-strip breathing, new colour while dark", category: "ambient", palette: ["#00A0FF", "#A000FF"], speed: 4000 },
  noise: { label: "Noise", description: "Organic, shifting colour clouds", category: "ambient", palette: ["#0040FF", "#00FFA0", "#8000FF"], speed: 2500 },
  wave: { label: "Wave", description: "Pulse that travels along the strip", category: "ambient", palette: ["#FF00FF", "#00FFFF"], speed: 500 },
  solid: { label: "Solid", description: "Static palette", category: "ambient", palette: ["#FFB060"], speed: 500 },
  pulse: { label: "Pulse", description: "Smooth fade in and out", category: "ambient", palette: ["#7C3AED"], speed: 500 },
  flash: { label: "Flash", description: "Hard on/off blink", category: "ambient", palette: ["#FFFFFF"], speed: 500 },
  cycle: { label: "Cycle", description: "Whole strip steps through the palette", category: "ambient", palette: ["#FF3D00", "#FF0080", "#7C00FF"], speed: 500 },
};

/** Effect the controller runs for a preset (christmas → chase), or the name itself. */
export const presetEffect = (name: string) => EFFECTS[name]?.effect ?? name;

export function effectMeta(name: string): EffectMeta {
  return (
    EFFECTS[name] ?? {
      label: name.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      description: "Reported by your controller",
      category: "ambient",
      palette: ["#FF0080", "#00FFFF", "#8000FF"],
      speed: 1500,
    }
  );
}

export interface EventDef {
  state: string;
  label: string;
  priority: number;
  effect: "flash" | "pulse" | "solid";
  colour: string;
  ttl: number;
  description: string;
}

export const EVENTS: EventDef[] = [
  { state: "outage", label: "Outage", priority: 100, effect: "flash", colour: "#FF0000", ttl: 0, description: "Critical outage — red flash until recovery" },
  { state: "pipeline_failed", label: "Pipeline failure", priority: 90, effect: "flash", colour: "#FF5000", ttl: 0, description: "A CI/CD pipeline failed — orange flash" },
  { state: "maintenance", label: "Maintenance", priority: 80, effect: "solid", colour: "#FFB400", ttl: 0, description: "Planned maintenance — amber solid" },
  { state: "deployment", label: "Argo CD deployment", priority: 50, effect: "pulse", colour: "#A000FF", ttl: 900, description: "Deployment in progress — purple pulse" },
  { state: "build", label: "Azure DevOps build", priority: 40, effect: "pulse", colour: "#005AFF", ttl: 900, description: "Build running — blue pulse" },
  { state: "discord", label: "Discord activity", priority: 30, effect: "pulse", colour: "#5865F2", ttl: 15, description: "Bot or chat activity — blurple pulse" },
  { state: "starting", label: "Starting", priority: 10, effect: "pulse", colour: "#00DCFF", ttl: 0, description: "Shown while Wi-Fi connects; managed by the controller" },
  { state: "healthy", label: "Healthy", priority: 0, effect: "solid", colour: "#00FF00", ttl: 0, description: "All systems green — green solid" },
];

export const eventDef = (state: string | null | undefined) => EVENTS.find((e) => e.state === state);

export interface EndpointDef {
  method: "GET" | "POST";
  path: string;
  auth: boolean;
  example?: unknown;
  purpose: string;
}

export const ENDPOINTS: EndpointDef[] = [
  { method: "GET", path: "/health", auth: false, purpose: "Unauthenticated liveness check" },
  { method: "GET", path: "/status", auth: true, purpose: "Current state and cycle details" },
  { method: "GET", path: "/presets", auth: true, purpose: "Discover named presets and supported effects" },
  { method: "GET", path: "/temperature", auth: true, purpose: "Current and averaged chip temperature" },
  { method: "POST", path: "/on", auth: true, example: {}, purpose: "Enable display" },
  { method: "POST", path: "/off", auth: true, example: {}, purpose: "Master off" },
  { method: "POST", path: "/brightness", auth: true, example: { value: 0.15 }, purpose: "0 to configured maximum" },
  { method: "POST", path: "/colour", auth: true, example: { r: 255, g: 0, b: 0 }, purpose: "Manual colour, integers 0–255" },
  { method: "POST", path: "/effect", auth: true, example: { effect: "pulse" }, purpose: "solid, pulse or flash only" },
  { method: "POST", path: "/preset", auth: true, example: { name: "rainbow" }, purpose: "Named preset; optional speed_ms, ttl, effect" },
  { method: "POST", path: "/pattern", auth: true, example: { colours: ["#FF0000"], effect: "wave" }, purpose: "Custom pattern of up to 16 colours" },
  { method: "POST", path: "/pattern/clear", auth: true, example: {}, purpose: "Clear pattern and cycle" },
  { method: "POST", path: "/cycle", auth: true, example: { seconds: 15, loop: true }, purpose: "Cycle all presets alphabetically" },
  { method: "POST", path: "/cycle/custom", auth: true, example: { presets: ["rainbow", "chaos"], seconds: 20, loop: true }, purpose: "Custom playlist" },
  { method: "POST", path: "/cycle/stop", auth: true, example: {}, purpose: "Stop running cycle" },
  { method: "POST", path: "/event", auth: true, example: { state: "discord", ttl: 15, active: true }, purpose: "Raise or clear an infrastructure event" },
  { method: "POST", path: "/temperature/config", auth: true, example: { min: 10, max: 40 }, purpose: "Temperature colour range" },
  { method: "POST", path: "/temperature/on", auth: true, example: {}, purpose: "Temperature display, optional ttl" },
  { method: "POST", path: "/temperature/off", auth: true, example: {}, purpose: "Remove temperature pattern if active" },
  { method: "POST", path: "/clear", auth: true, example: {}, purpose: "Clear events, pattern and cycle" },
];

/** Effects accepted by /pattern, in the order the firmware's GET /presets lists them. */
export const PATTERN_EFFECTS = [
  "solid", "pulse", "flash", "chase", "cycle", "wave", "rainbow", "temperature", "chaos",
  "cyberpunk", "knight_rider", "lightsaber", "matrix", "hyperspace", "arc_reactor",
  "comet", "bounce", "ripple", "sparkle", "twinkle", "gradient", "fire", "confetti",
  "heartbeat", "fireworks", "wipe", "scanner", "theatre", "breathing", "noise",
];

export const PRESET_NAMES = [
  "arc_reactor", "bounce", "breathing", "chaos", "christmas", "comet", "confetti", "cyberpunk",
  "fire", "fireworks", "gradient", "halloween", "heartbeat", "hyperspace", "knight_rider",
  "lightsaber", "matrix", "noise", "rainbow", "ripple", "scanner", "sparkle", "temperature",
  "theatre", "twinkle", "wipe",
];

export const MAX_BODY_BYTES = 1024;
export const byteLength = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;
