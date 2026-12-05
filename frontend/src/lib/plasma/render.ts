import { hsv, mix, scale, type RGB } from "./color";

/**
 * Simulated LED engine. Approximates the controller's animations for previews;
 * it is not a byte-exact port of the MicroPython firmware.
 */
export interface FrameInput {
  effect: string;
  colours: RGB[];
  t: number; // ms
  n: number;
  /** The firmware's speed_ms for this effect (its meaning varies by effect, as on the controller). */
  speed: number;
  temp?: number; // 0..1 position between min and max
  /** speed is already in this renderer's own time scale (chaos scenes). */
  native?: boolean;
}

/** Presets that run another effect on the controller. */
const ALIASES: Record<string, string> = { christmas: "chase", halloween: "chase", random: "chaos" };

/**
 * For effects this file approximates rather than ports, convert the firmware's
 * speed_ms into the period the approximation uses, so previews run at the
 * strip's pace. Ported effects use speed_ms directly.
 */
function previewPeriod(effect: string, speed: number, n: number): number {
  switch (effect) {
    case "ripple": return speed / 2; //          firmware: how long one ripple lasts
    case "matrix": return speed * (n + 12); //   firmware: ms per LED a stream moves
    case "lightsaber": return speed / 0.8; //    firmware: time to extend fully
    case "fireworks": return speed / 1.6; //     firmware: how long a burst takes to fade
    default: return speed;
  }
}

const BLACK: RGB = [0, 0, 0];
const WHITE: RGB = [255, 255, 255];

function hash(a: number, b = 0): number {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function pal(p: RGB[], i: number): RGB {
  if (p.length === 0) return WHITE;
  return p[((Math.floor(i) % p.length) + p.length) % p.length] ?? WHITE;
}

/** Cyclic interpolation across the palette, f in any range. */
function palAt(p: RGB[], f: number): RGB {
  if (p.length < 2) return pal(p, 0);
  const x = (((f % 1) + 1) % 1) * p.length;
  const i = Math.floor(x);
  return mix(pal(p, i), pal(p, i + 1), x - i);
}

function noise1(x: number, seed = 0): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i, seed) * (1 - u) + hash(i + 1, seed) * u;
}

const add = (a: RGB, b: RGB): RGB => [
  Math.min(255, a[0] + b[0]),
  Math.min(255, a[1] + b[1]),
  Math.min(255, a[2] + b[2]),
];

export function tempColour(k: number): RGB {
  const x = Math.max(0, Math.min(1, k));
  return x < 0.5
    ? mix([0, 80, 255], [0, 255, 60], x * 2)
    : mix([0, 255, 60], [255, 30, 0], (x - 0.5) * 2);
}

const CHAOS_SCENES = [
  "comet",
  "sparkle",
  "gradient",
  "bounce",
  "ripple",
  "wave",
  "confetti",
  "noise",
  "scanner",
  "theatre",
  "twinkle",
  "fire",
  "meteor",
  "blocks",
  "aurora",
  "breathing",
];

export function chaosSceneAt(t: number): { scene: string; palette: RGB[]; speed: number; epoch: number } {
  // scenes last 2–8 s
  let start = 0;
  let epoch = 0;
  for (;;) {
    const len = 2000 + hash(epoch, 9) * 6000;
    if (t < start + len) break;
    start += len;
    epoch++;
    if (epoch > 100000) break;
  }
  const scene = CHAOS_SCENES[Math.floor(hash(epoch, 3) * CHAOS_SCENES.length)] ?? "comet";
  const base = hash(epoch, 5);
  const palette: RGB[] = [hsv(base), hsv(base + 0.33), hsv(base + 0.6)];
  return { scene, palette, speed: 600 + hash(epoch, 7) * 2400, epoch };
}

export function renderFrame(input: FrameInput): RGB[] {
  const { n, t } = input;
  const effect = ALIASES[input.effect] ?? input.effect;
  const p = input.colours.length ? input.colours : [WHITE];
  const k = p.length;
  const speed = Math.max(50, input.speed); // firmware speed_ms, used by the ported effects
  const s = Math.max(50, input.native ? input.speed : previewPeriod(effect, input.speed, n));
  const out: RGB[] = new Array<RGB>(n);
  const phase = t / s;
  const step = Math.floor(t / speed);
  const wrapIdx = (i: number) => ((i % k) + k) % k;

  const fill = (fn: (i: number) => RGB) => {
    for (let i = 0; i < n; i++) out[i] = fn(i);
  };

  switch (effect) {
    case "off":
      fill(() => BLACK);
      break;
    // --- Exact ports of the firmware's render_pattern (effects.py)
    case "solid":
      fill((i) => pal(p, i));
      break;
    case "pulse":
    case "wave":
      fill((i) => {
        const ph = (t % (2 * speed)) / (2 * speed) + (effect === "wave" ? i / 8 : 0);
        return scale(pal(p, i), 0.15 + 0.85 * (1 + Math.sin(ph * 2 * Math.PI)) / 2);
      });
      break;
    case "flash":
      fill((i) => (step % 2 === 0 ? pal(p, i) : BLACK));
      break;
    case "chase":
      fill((i) => pal(p, wrapIdx(i - step)));
      break;
    case "cycle":
      fill(() => pal(p, step));
      break;
    case "rainbow":
      fill((i) => hsv(i / n - (t % speed) / speed));
      break;
    case "gradient":
      fill((i) => palAt(p, i / n - t / speed));
      break;
    case "comet": {
      const o = (t / speed) % k;
      const lap = Math.floor(o);
      const head = (o - lap) * n;
      const tail = Math.max(4, Math.floor(n / 4));
      fill((i) => {
        const d = (((head - i) % n) + n) % n;
        return scale(pal(p, lap), d < tail ? (1 - d / tail) ** 2 : 0);
      });
      break;
    }
    case "meteor": {
      const head = (phase % 1) * n;
      fill((i) => {
        const d = (head - i + n) % n;
        const f = d < 1 ? 1 : Math.max(0, 1 - d / 10) ** 2;
        return scale(pal(p, Math.floor(phase)), f);
      });
      break;
    }
    case "bounce": {
      const balls = Math.min(6, k);
      const level = new Array<number>(n).fill(0);
      const which = new Array<number>(n).fill(0);
      for (let j = 0; j < balls; j++) {
        const pos = (2 * j / balls + (t / speed) * (1 + 0.37 * j)) % 2;
        const centre = (pos < 1 ? pos : 2 - pos) * (n - 1);
        for (let i = Math.max(0, Math.floor(centre) - 2); i < Math.min(n, Math.floor(centre) + 3); i++) {
          const f = Math.max(0, 1 - Math.abs(i - centre) / 1.6);
          if (f > (level[i] ?? 0)) { level[i] = f; which[i] = j; }
        }
      }
      fill((i) => scale(pal(p, which[i] ?? 0), level[i] ?? 0));
      break;
    }
    case "ripple": {
      fill(() => BLACK);
      for (let r = 0; r < 3; r++) {
        const local = t + r * s * 0.66;
        const ep = Math.floor(local / (s * 2));
        const age = (local % (s * 2)) / (s * 2);
        const c = hash(ep, r) * n;
        const rad = age * n * 0.5;
        for (let i = 0; i < n; i++) {
          const d = Math.abs(Math.abs(i - c) - rad);
          if (d < 2) out[i] = add(out[i] ?? BLACK, scale(pal(p, ep + r), (1 - d / 2) * (1 - age)));
        }
      }
      break;
    }
    case "sparkle": {
      const slot = Math.floor(t / 70);
      fill((i) => (hash(i, slot) > 0.93 ? WHITE : scale(pal(p, i), 0.08)));
      break;
    }
    case "twinkle":
      fill((i) => {
        const k = Math.max(0, Math.sin(phase * Math.PI * 2 * (0.5 + hash(i, 1)) + hash(i, 2) * 10));
        return scale(pal(p, Math.floor(hash(i, 3) * p.length)), k * k);
      });
      break;
    case "fire": {
      const scaleCols: RGB[] = [BLACK, ...p]; // firmware: black, then colours coolest first
      fill((i) => {
        const h = noise1(i * 0.35 - t / 120, 1) * 0.7 + noise1(i * 0.9 + t / 90, 2) * 0.3;
        const x = Math.max(0, Math.min(1, h * (1 - (i / n) * 0.6))) * (scaleCols.length - 1);
        const j = Math.min(Math.floor(x), scaleCols.length - 2);
        return mix(scaleCols[j] ?? BLACK, scaleCols[j + 1] ?? WHITE, x - j);
      });
      break;
    }
    case "confetti": {
      fill((i) => {
        const slot = Math.floor(t / 250 + hash(i, 8) * 4);
        const life = ((t / 250 + hash(i, 8) * 4) % 1);
        return hash(i, slot) > 0.85 ? scale(hsv(hash(slot, i)), 1 - life) : BLACK;
      });
      break;
    }
    case "heartbeat": {
      const o = (t / speed) % k;
      const beat = Math.floor(o);
      const x = o - beat;
      let f = 0.05;
      for (const [start, width, peak] of [[0, 0.13, 1], [0.2, 0.16, 0.7]] as const)
        if (x >= start && x < start + width) f = Math.max(f, peak * Math.sin((Math.PI * (x - start)) / width) ** 2);
      fill(() => scale(pal(p, beat), f));
      break;
    }
    case "fireworks": {
      fill(() => BLACK);
      const cyc = s * 2.5;
      for (let r = 0; r < 2; r++) {
        const local = t + r * cyc * 0.5;
        const ep = Math.floor(local / cyc);
        const x = (local % cyc) / cyc;
        const target = (0.3 + hash(ep, r) * 0.6) * n;
        const col = pal(p, Math.floor(hash(ep, r + 4) * k));
        if (x < 0.35) {
          const pos = (x / 0.35) * target;
          const i = Math.floor(pos);
          if (i < n) out[i] = add(out[i] ?? BLACK, [255, 220, 160]);
        } else {
          const bx = (x - 0.35) / 0.65;
          const rad = bx * 8;
          for (let i = 0; i < n; i++) {
            const d = Math.abs(i - target);
            if (d <= rad + 1) {
              const k = (1 - bx) * (d < rad - 1.5 ? 0.25 : 1) * (hash(i, ep + Math.floor(t / 60)) > 0.2 ? 1 : 0.3);
              out[i] = add(out[i] ?? BLACK, scale(col, k));
            }
          }
        }
      }
      break;
    }
    case "wipe": {
      const seq: RGB[] = k === 1 ? [p[0] ?? WHITE, BLACK] : p;
      const o = (t / speed) % seq.length;
      const j = Math.floor(o);
      const edge = (o - j) * n;
      const now = seq[j] ?? WHITE;
      const before = seq[(j - 1 + seq.length) % seq.length] ?? BLACK;
      fill((i) => mix(before, now, Math.max(0, Math.min(1, edge - i))));
      break;
    }
    case "scanner": {
      const o = (t / speed) % (2 * k);
      const sweep = Math.floor(o);
      const x = (1 - Math.cos(Math.PI * (o - sweep))) / 2;
      const centre = (sweep % 2 === 0 ? x : 1 - x) * (n - 1);
      const width = Math.max(2, n / 12);
      fill((i) => scale(pal(p, sweep), Math.max(0, 1 - ((i - centre) / width) ** 2)));
      break;
    }
    case "knight_rider": {
      const x = (t / speed) % 2;
      const pos = (x < 1 ? x : 2 - x) * (n - 1);
      const dir = x < 1 ? 1 : -1;
      fill((i) => {
        const d = (pos - i) * dir; // > 0: behind the beam
        if (Math.abs(i - pos) < 2.5) return pal(p, 0);
        return scale(pal(p, 0), Math.max(0.08, d > 0 ? 0.5 ** (d / (n * 0.08)) : 0));
      });
      break;
    }
    case "theatre":
      fill((i) => {
        const rel = i - (step % (3 * k));
        return scale(pal(p, wrapIdx(Math.floor(rel / 3))), ((rel % 3) + 3) % 3 === 0 ? 1 : 0.04);
      });
      break;
    case "breathing": {
      const o = (t / speed) % k;
      const j = Math.floor(o);
      const e = Math.E;
      const f = (Math.exp(Math.sin(2 * Math.PI * (o - j) - Math.PI / 2)) - 1 / e) / (e - 1 / e);
      fill(() => scale(pal(p, j), Math.max(0.02, f)));
      break;
    }
    case "noise":
    case "aurora":
      fill((i) => {
        const v = noise1(i * 0.12 + phase * 0.6, 1);
        const k = 0.35 + 0.65 * noise1(i * 0.2 - phase * 0.4, 2);
        return scale(palAt(p, v), k);
      });
      break;
    case "blocks": {
      const off = Math.floor(phase * 2);
      fill((i) => pal(p, Math.floor(i / 6) + off));
      break;
    }
    case "lightsaber": {
      const cyc = s * 4;
      const x = (t % cyc) / cyc;
      const len = (x < 0.2 ? x / 0.2 : x > 0.85 ? 1 - (x - 0.85) / 0.15 : 1) * n;
      const col = pal(p, 0);
      const core = p[1] ?? WHITE;
      const hum = 0.88 + 0.12 * (0.6 * Math.sin(t / 37) + 0.4 * Math.sin(t / 13.3));
      fill((i) => {
        const fromHilt = n - 1 - i;
        if (fromHilt >= len) return BLACK;
        const g = fromHilt / Math.max(1, len);
        return scale(mix(core, col, Math.min(1, g * 2.5)), hum * (1 - (0.6 * Math.max(0, g - 0.6)) / 0.4));
      });
      break;
    }
    case "matrix": {
      const col = pal(p, 0);
      const pale = mix(col, WHITE, 0.6);
      fill(() => scale(col, 0.05));
      for (let st = 0; st < 4; st++) {
        const sp = 0.6 + hash(st, 2) * 0.8;
        const head = ((phase * sp + hash(st, 1)) % 1) * (n + 12);
        for (let i = 0; i < n; i++) {
          const d = head - i;
          if (d >= 0 && d < 10) out[i] = d < 1 ? pale : scale(col, Math.max(0.05, 0.85 * (1 - d / 10) ** 1.5));
        }
      }
      break;
    }
    case "hyperspace": {
      fill(() => scale(pal(p, k - 1), 0.12));
      const c = (n - 1) / 2;
      for (let q = 0; q < 8; q++) {
        const x = (phase * 0.8 + hash(q, 1)) % 1;
        const d = x * x * (c + 2);
        const side = q % 2 === 0 ? 1 : -1;
        const col = pal(p, q);
        for (let tail = 0; tail < 1 + x * 3; tail++) {
          const i = Math.round(c + side * (d - tail));
          if (i >= 0 && i < n) out[i] = mix(out[i] ?? BLACK, col, Math.min(1, 0.3 + x) * (1 - tail / 4));
        }
      }
      break;
    }
    case "arc_reactor": {
      const o = (t / speed) % 1;
      const peak = p[1] ?? WHITE;
      fill((i) => {
        const g = (0.5 + 0.5 * Math.cos(2 * Math.PI * (i / 24 - o))) ** 2;
        const shimmer = 0.9 + 0.1 * Math.sin(t / 23 + i * 1.7);
        return scale(mix(pal(p, 0), peak, g * g), (0.15 + 0.85 * g) * shimmer);
      });
      break;
    }
    case "cyberpunk": {
      const bands = k > 1 ? p.slice(0, -1) : p;
      const bg = k > 1 ? (p[k - 1] ?? BLACK) : BLACK;
      const width = 7;
      const section = width * (bands.length + 2);
      const o = ((t / speed) * section) % section;
      fill((i) => {
        let rgb = bg;
        let f = 1;
        bands.forEach((colour, j) => {
          const forward = j % 2 === 0;
          const start = forward ? (o * (j + 1)) % section : (((-o * (j + 1)) % section) + section) % section;
          const d = (((i - start) % section) + section) % section;
          if (d < width) {
            const edge = Math.min(1, d / (width - 1));
            rgb = colour;
            f = 0.6 + 0.4 * (forward ? edge : 1 - edge);
          }
        });
        return scale(rgb, f);
      });
      break;
    }
    case "temperature": {
      const c = tempColour(input.temp ?? 0.5);
      fill((i) => scale(c, 0.85 + 0.15 * Math.sin(t / 600 + i * 0.3)));
      break;
    }
    case "chaos":
    case "random": {
      const sc = chaosSceneAt(t);
      const frame = renderFrame({ ...input, effect: sc.scene, colours: sc.palette, speed: sc.speed, native: true });
      fill((i) => frame[i] ?? BLACK);
      break;
    }
    default:
      fill((i) => palAt(p, i / n + phase * 0.2));
  }
  return out;
}
