import { describe, expect, it } from "vitest";
import { renderFrame } from "@/lib/plasma/render";
import type { RGB } from "@/lib/plasma/color";

const RED: RGB = [255, 0, 0];
const GREEN: RGB = [0, 255, 0];
const BLUE: RGB = [0, 0, 255];
const frame = (effect: string, t: number, speed = 500, colours: RGB[] = [RED, GREEN, BLUE], n = 12) =>
  renderFrame({ effect, colours, t, n, speed });

describe("LED previews follow the firmware", () => {
  it("chase moves one LED per speed_ms, as on the strip", () => {
    const a = frame("chase", 0);
    const b = frame("chase", 500);
    expect(b.slice(1)).toEqual(a.slice(0, -1));
  });
  it("christmas and halloween preview as chases, like the controller runs them", () => {
    expect(frame("christmas", 750, 250)).toEqual(frame("chase", 750, 250));
    expect(frame("halloween", 0, 350)).toEqual(frame("chase", 0, 350));
  });
  it("cycle shows one colour across the strip per step", () => {
    const f = frame("cycle", 1000);
    expect(new Set(f.map(String)).size).toBe(1);
    expect(f[0]).toEqual(BLUE); // step 2 of red, green, blue
  });
  it("custom colours drive the cinematic previews", () => {
    const f = frame("knight_rider", 0, 1500, [GREEN]);
    expect(f[0]).toEqual(GREEN);
  });
  it("every effect renders the right number of valid pixels", () => {
    for (const effect of ["solid", "pulse", "flash", "chase", "cycle", "wave", "rainbow", "temperature", "chaos",
      "cyberpunk", "knight_rider", "lightsaber", "matrix", "hyperspace", "arc_reactor", "comet", "bounce", "ripple",
      "sparkle", "twinkle", "gradient", "fire", "confetti", "heartbeat", "fireworks", "wipe", "scanner", "theatre",
      "breathing", "noise", "christmas", "halloween"]) {
      for (const t of [0, 333, 4321, 98765]) {
        const f = frame(effect, t, 90);
        expect(f.length, effect).toBe(12);
        for (const px of f) expect(px.every((v) => Number.isFinite(v) && v >= 0 && v <= 255.001), `${effect} ${px}`).toBe(true);
      }
    }
  });
});
