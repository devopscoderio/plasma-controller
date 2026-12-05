import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, Gauge, ListMusic, Power, Shuffle, Sparkles, Sun, Thermometer, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { tempRatio, useController } from "@/components/plasma/ControllerProvider";
import { LedStrip } from "@/components/plasma/LedStrip";
import { Glass, SourceBadge, useApply } from "@/components/plasma/ui";
import { effectMeta, eventDef } from "@/lib/plasma/catalog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — Plasma Controller" },
      { name: "description", content: "Live status, power, brightness and a 50-LED preview for your Plasma Stick 2040 W." },
      { property: "og:title", content: "Plasma Controller dashboard" },
      { property: "og:description", content: "Live status, power, brightness and a 50-LED preview for your Plasma Stick 2040 W." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

function Stat({ icon: Icon, label, value, sub, accent }: { icon: typeof Zap; label: string; value: string; sub?: string; accent?: string }) {
  return (
    <Glass className="min-w-0">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
        <Icon className={cn("size-4", accent ?? "text-primary")} /> {label}
      </div>
      <div className="mt-3 truncate font-display text-xl font-semibold">{value}</div>
      {sub && <div className="mt-1 truncate text-xs text-muted-foreground">{sub}</div>}
    </Glass>
  );
}

function Dashboard() {
  const { device, status, display, temperature, connection, lastError, refresh } = useController();
  const apply = useApply();
  const [bright, setBright] = useState<number | null>(null);
  useEffect(() => setBright(null), [device.id]);
  const shownBright = bright ?? status?.brightness ?? 0;
  const ev = eventDef(status?.selected);
  const visual = status?.powered === false ? 0 : 0.35 + 0.65 * Math.min(1, shownBright / 0.3);

  return (
    <div className="grid gap-6">
      <section className="glass relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <SourceBadge />
              <span className="font-mono text-xs text-muted-foreground">{device.name}{device.kind !== "demo" ? ` · ${device.host}` : ""}</span>
            </div>
            <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
              <span className="text-gradient">{display.label}</span>
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {display.source === "event" && "Infrastructure event is overriding the background animation."}
              {display.source === "pattern" && "Background animation running."}
              {display.source === "manual" && "Manual colour override."}
              {display.source === "off" && "Master power is off. Everything else keeps running in the background."}
              {display.source === "idle" && (connection === "offline" ? lastError : "No animation selected.")}
            </p>
          </div>
          <div className="flex items-center gap-4 rounded-2xl border bg-background/40 p-4">
            <Power className={cn("size-5", status?.powered ? "text-live" : "text-muted-foreground")} />
            <div>
              <div className="text-sm font-medium">Master power</div>
              <div className="text-xs text-muted-foreground">{status?.powered ? "Display on" : "All LEDs dark"}</div>
            </div>
            <Switch
              aria-label="Master power"
              checked={status?.powered ?? false}
              disabled={!status}
              onCheckedChange={(v) => apply(v ? "/on" : "/off", {}, v ? "Display on" : "Master off")}
            />
          </div>
        </div>
        <div className="mt-8">
          <LedStrip
            effect={display.effect}
            colours={display.colours}
            speed={display.speed}
            count={device.leds}
            brightness={visual}
            temp={tempRatio(temperature)}
            size="lg"
          />
          <div className="mt-2 flex justify-between font-mono text-[10px] text-muted-foreground">
            <span>LED 1</span>
            <span>{device.kind === "demo" ? "simulated preview" : "approximate preview of device output"}</span>
            <span>LED {device.leds}</span>
          </div>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
          <div className="flex items-center gap-2 text-sm font-medium"><Sun className="size-4 text-primary" /> Brightness</div>
          <Slider
            aria-label="Brightness"
            value={[shownBright * 100]}
            max={100}
            step={1}
            disabled={!status}
            onValueChange={([v]) => setBright((v ?? 0) / 100)}
            onValueCommit={([v]) => apply("/brightness", { value: +((v ?? 0) / 100).toFixed(2) }, `Brightness ${v}%`)}
          />
          <span className="w-12 text-right font-mono text-sm">{Math.round(shownBright * 100)}%</span>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Activity} label="Connection" value={connection === "demo" ? "Simulated" : connection === "online" ? "Connected" : connection === "connecting" ? "Connecting…" : "Unreachable"} sub={connection === "offline" ? (lastError ?? "") : device.kind === "demo" ? "No hardware needed" : "via secure local proxy"} accent={connection === "offline" ? "text-destructive" : "text-live"} />
        <Stat icon={Sparkles} label="Current animation" value={status?.pattern_effect ? effectMeta(status.preset ?? status.pattern_effect).label : "None"} sub={status?.manual ? "Manual colour override active" : status?.pattern ? "Background pattern" : "No background pattern"} />
        <Stat icon={Zap} label="Infrastructure event" value={ev ? ev.label : "None"} sub={ev ? `Priority ${ev.priority} · ${status?.active.length ?? 0} active` : "No active events"} accent="text-chart-4" />
        <Stat icon={Thermometer} label="RP2040 temperature" value={temperature ? `${temperature.celsius.toFixed(1)} °C` : "—"} sub={temperature ? `avg ${temperature.average_celsius.toFixed(1)} °C · chip, not room` : "Waiting for reading"} accent="text-chart-2" />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Glass>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-display font-semibold"><ListMusic className="size-4 text-primary" /> Active animation cycle</div>
            {status?.cycle && <Button size="sm" variant="outline" onClick={() => apply("/cycle/stop", {}, "Cycle stopped")}>Stop</Button>}
          </div>
          {status?.cycle ? (
            <div className="mt-4 grid gap-3">
              <div className="text-2xl font-display">{effectMeta(status.cycle.name).label}</div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-rgb transition-all" style={{ width: `${(1 - status.cycle.next_in / status.cycle.seconds) * 100}%` }} />
              </div>
              <div className="flex justify-between font-mono text-xs text-muted-foreground">
                <span>Entry {status.cycle.position} of {status.cycle.count}{status.cycle.loop ? " · looping" : ""}</span>
                <span>next in {status.cycle.next_in}s</span>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">No playlist running. <Link to="/playlists" className="text-primary underline-offset-2 hover:underline">Build one</Link> or cycle every preset.</p>
          )}
          {!status?.cycle && <Button className="mt-4" variant="secondary" size="sm" onClick={() => apply("/cycle", { seconds: 15, loop: true }, "Cycling all presets")}>Cycle all presets (15 s each)</Button>}
        </Glass>
        <Glass>
          <div className="flex items-center gap-2 font-display font-semibold"><Shuffle className="size-4 text-primary" /> Chaos scene</div>
          {status?.chaos_scene ? (
            <>
              <div className="mt-4 text-2xl font-display capitalize">{status.chaos_scene}</div>
              <p className="mt-1 text-sm text-muted-foreground">Chaos changes scenes every 2–8 seconds with short fades.</p>
            </>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">Chaos isn't running. Start it to see generated scenes with changing palettes, speed and direction.</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => apply("/preset", { name: "chaos" }, "Chaos started")}><Shuffle className="size-4" /> Start Chaos</Button>
            <Button size="sm" variant="outline" onClick={() => apply("/clear", {}, "Cleared events, pattern and cycle")}>Clear all</Button>
            <Button size="sm" variant="ghost" onClick={() => refresh()}><Gauge className="size-4" /> Refresh</Button>
          </div>
        </Glass>
      </section>
    </div>
  );
}
