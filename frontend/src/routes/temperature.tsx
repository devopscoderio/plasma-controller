import { createFileRoute } from "@tanstack/react-router";
import { Info, Play, Square, Thermometer, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { tempRatio, useController } from "@/components/plasma/ControllerProvider";
import { LedStrip } from "@/components/plasma/LedStrip";
import { Glass, PageHeader, SourceBadge, useApply } from "@/components/plasma/ui";
import { rgbToHex } from "@/lib/plasma/color";
import { tempColour } from "@/lib/plasma/render";

export const Route = createFileRoute("/temperature")({
  head: () => ({
    meta: [
      { title: "Temperature — Plasma Controller" },
      { name: "description", content: "Live RP2040 chip temperature, history and temperature lighting controls." },
      { property: "og:title", content: "Temperature — Plasma Controller" },
      { property: "og:description", content: "Live RP2040 chip temperature and temperature lighting." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Temperature,
});

function Temperature() {
  const { temperature, tempHistory, clearTempHistory, status, device } = useController();
  const apply = useApply();
  const [range, setRange] = useState<[number, number]>([10, 40]);
  const [ttl, setTtl] = useState(0);
  useEffect(() => {
    if (temperature) setRange([temperature.min, temperature.max]);
  }, [temperature?.min, temperature?.max]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = tempHistory.map((p) => ({ time: new Date(p.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }), c: p.c, avg: p.avg }));
  const ratio = tempRatio(temperature);
  const colour = rgbToHex(tempColour(ratio));
  const running = status?.pattern_effect === "temperature";

  return (
    <>
      <PageHeader eyebrow="Temperature monitoring" title="Chip temperature" description="Readings come from GET /temperature every 5 seconds and are kept in this browser (up to one hour)." actions={<SourceBadge />} />
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-chart-2/40 bg-chart-2/10 p-4 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-chart-2" />
        <p>This is the <strong>RP2040 chip's internal sensor</strong>, sampled every 500 ms and averaged over up to ten readings. It measures the <strong>chip temperature, not calibrated room temperature</strong>, and usually reads warmer than the air around it.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Glass>
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Current</div>
          <div className="mt-2 font-display text-4xl font-semibold" style={{ color: colour }}>{temperature ? `${temperature.celsius.toFixed(1)}°` : "—"}<span className="text-lg text-muted-foreground">C</span></div>
        </Glass>
        <Glass>
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Average (device)</div>
          <div className="mt-2 font-display text-4xl font-semibold">{temperature ? `${temperature.average_celsius.toFixed(1)}°` : "—"}<span className="text-lg text-muted-foreground">C</span></div>
        </Glass>
        <Glass>
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Sensor</div>
          <div className="mt-2 truncate font-display text-xl font-semibold"><Thermometer className="mr-1 inline size-5 text-chart-2" />{temperature?.sensor ?? "RP2040 die"}</div>
          <div className="mt-1 text-xs text-muted-foreground">{tempHistory.length} local readings</div>
        </Glass>
      </div>

      <Glass className="mt-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display font-semibold">History</h2>
          <Button size="sm" variant="ghost" onClick={clearTempHistory}><Trash2 className="size-4" /> Clear</Button>
        </div>
        <div className="h-72">
          {data.length < 2 ? (
            <div className="grid h-full place-items-center text-sm text-muted-foreground">Collecting readings…</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ left: -16, right: 8 }}>
                <defs>
                  <linearGradient id="tg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="time" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} minTickGap={48} />
                <YAxis domain={["dataMin - 1", "dataMax + 1"]} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickFormatter={(v: number) => `${v.toFixed(0)}°`} />
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12 }} formatter={(v: number) => `${v.toFixed(1)} °C`} />
                <ReferenceLine y={range[1]} stroke="var(--destructive)" strokeDasharray="4 4" />
                <ReferenceLine y={range[0]} stroke="var(--chart-2)" strokeDasharray="4 4" />
                <Area type="monotone" dataKey="c" name="Current" stroke="var(--chart-1)" fill="url(#tg)" strokeWidth={2} isAnimationActive={false} />
                <Area type="monotone" dataKey="avg" name="Average" stroke="var(--chart-2)" fill="none" strokeWidth={1.5} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </Glass>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Glass className="grid gap-5">
          <h2 className="font-display font-semibold">Colour thresholds</h2>
          <p className="text-sm text-muted-foreground">Blue at the minimum, through green, to red at the maximum. Readings outside the range are clamped.</p>
          <div className="h-3 rounded-full" style={{ background: `linear-gradient(90deg, ${rgbToHex(tempColour(0))}, ${rgbToHex(tempColour(0.5))}, ${rgbToHex(tempColour(1))})` }} />
          <Slider aria-label="Temperature range" min={-40} max={100} step={1} value={range} minStepsBetweenThumbs={1} onValueChange={(v) => setRange([v[0] ?? -40, v[1] ?? 100])} />
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1"><Label htmlFor="tmin">Min °C</Label><Input id="tmin" type="number" value={range[0]} onChange={(e) => setRange([Number(e.target.value), range[1]])} /></div>
            <div className="grid gap-1"><Label htmlFor="tmax">Max °C</Label><Input id="tmax" type="number" value={range[1]} onChange={(e) => setRange([range[0], Number(e.target.value)])} /></div>
          </div>
          <Button disabled={!(range[0] >= -40 && range[0] < range[1] && range[1] <= 100)} onClick={() => apply("/temperature/config", { min: range[0], max: range[1] }, `Range set to ${range[0]}–${range[1]} °C`)}>Save thresholds</Button>
        </Glass>
        <Glass className="grid content-start gap-5">
          <h2 className="font-display font-semibold">Temperature lighting</h2>
          <LedStrip effect="temperature" colours={[]} speed={1000} count={device.leds} temp={ratio} />
          <div className="grid gap-1"><Label htmlFor="tttl">Duration (seconds, 0 = until changed)</Label><Input id="tttl" type="number" min={0} max={86400} value={ttl} onChange={(e) => setTtl(Math.max(0, Math.min(86400, Math.round(Number(e.target.value) || 0))))} /></div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => apply("/temperature/on", ttl ? { ttl } : {}, "Temperature lighting on")}><Play className="size-4" /> {running ? "Running" : "Show temperature"}</Button>
            <Button variant="outline" onClick={() => apply("/temperature/off", {}, "Temperature lighting off")}><Square className="size-4" /> Off</Button>
          </div>
        </Glass>
      </div>
    </>
  );
}
