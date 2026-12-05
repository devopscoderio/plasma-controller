import { describe, expect, it, beforeEach } from "vitest";
import { simHandle, simReset, simStatus } from "@/lib/plasma/demo";
import { resolveDisplay } from "@/lib/plasma/display";

describe("simulated controller", () => {
  beforeEach(() => simReset());
  it("rejects more than 16 pattern colours", () => {
    expect(simHandle("POST", "/pattern", { colours: Array(17).fill("#FF0000") }).status).toBe(400);
  });
  it("highest-priority event is selected", () => {
    simHandle("POST", "/event", { state: "discord", ttl: 15 });
    simHandle("POST", "/event", { state: "outage", ttl: 0 });
    expect(simStatus().selected).toBe("outage");
  });
  it("master off wins over events", () => {
    simHandle("POST", "/event", { state: "outage" });
    simHandle("POST", "/off", {});
    expect(resolveDisplay(simStatus(), null, null).source).toBe("off");
  });
  it("events at priority 30+ override the background pattern", () => {
    simHandle("POST", "/preset", { name: "christmas" });
    simHandle("POST", "/event", { state: "discord", ttl: 15 });
    expect(resolveDisplay(simStatus(), null, null).label).toBe("Discord activity");
  });
  it("temperature config requires min < max", () => {
    expect(simHandle("POST", "/temperature/config", { min: 40, max: 10 }).status).toBe(400);
  });

  it("reports the preset and the effect it runs, as the firmware does", () => {
    simHandle("POST", "/preset", { name: "christmas" });
    const s = simStatus();
    expect([s.preset, s.pattern_effect]).toEqual(["christmas", "chase"]);
    expect(resolveDisplay(s, null, null).label).toBe("Christmas");
  });
  it("manual colour and effect stop the pattern and the cycle", () => {
    simHandle("POST", "/cycle", {});
    simHandle("POST", "/colour", { r: 1, g: 2, b: 3 });
    expect([simStatus().pattern, simStatus().cycle, simStatus().manual]).toEqual([false, null, true]);
    simHandle("POST", "/preset", { name: "fire" });
    simHandle("POST", "/effect", { effect: "pulse" });
    expect(simStatus().pattern).toBe(false);
  });
  it("stopping a cycle returns to normal status", () => {
    simHandle("POST", "/cycle/custom", { presets: ["fire", { name: "comet", speed_ms: 800 }] });
    expect(simStatus().preset).toBe("fire");
    simHandle("POST", "/cycle/stop", {});
    expect([simStatus().cycle, simStatus().pattern]).toEqual([null, false]);
  });
  it("turning on with nothing to show shows healthy", () => {
    simHandle("POST", "/clear", {});
    simHandle("POST", "/on", {});
    expect(simStatus().selected).toBe("healthy");
  });
  it("uses the firmware's error messages", () => {
    const err = (path: string, body: unknown) => (simHandle("POST", path, body).data as { error: string }).error;
    expect(err("/preset", { name: "nope" })).toBe("Unknown preset");
    expect(err("/preset", {})).toBe("Missing or unknown field: name");
    expect(err("/cycle/custom", { presets: ["fire", "nope"] })).toBe("Item 2: Unknown preset");
    expect(err("/cycle/custom", { presets: [{ effect: "wipe" }] })).toBe("Item 1: missing colours");
    expect(err("/pattern", { colours: ["#GG0000"] })).toBe("Invalid colour");
    expect(err("/pattern", { colours: ["#FF0000"], effect: "halloween" })).toBe("Invalid effect");
    expect(err("/event", { state: "nope" })).toBe("Unknown state");
    expect(simHandle("POST", "/event", { state: "starting", ttl: 5 }).status).toBe(200);
    expect(simHandle("POST", "/nope", {}).data).toEqual({ error: "Not found" });
  });
});
