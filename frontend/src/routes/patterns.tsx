import { createFileRoute } from "@tanstack/react-router";
import { Play, Plus, Shuffle, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useController } from "@/components/plasma/ControllerProvider";
import { LedStrip } from "@/components/plasma/LedStrip";
import { CodeBlock, Glass, PageHeader, SourceBadge, hostFor, useApply } from "@/components/plasma/ui";
import { MAX_BODY_BYTES, byteLength, effectMeta } from "@/lib/plasma/catalog";
import { hexToRgb, hsv, isHex, rgbToHex } from "@/lib/plasma/color";
import { curlSnippet, powershellSnippet } from "@/lib/plasma/snippets";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/patterns")({
  head: () => ({
    meta: [
      { title: "Pattern builder — Plasma Controller" },
      { name: "description", content: "Mix up to 16 colours with any effect, preview it live and copy the curl or PowerShell command." },
      { property: "og:title", content: "Pattern builder — Plasma Controller" },
      { property: "og:description", content: "Mix up to 16 colours with any effect and preview it live." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Patterns,
});

const PALETTES: Record<string, string[]> = {
  Neon: ["#FF0080", "#00FFFF", "#8000FF"],
  Warm: ["#FF5500", "#FFD080"],
  Ocean: ["#0040FF", "#00E5FF", "#00FFA0"],
  Forest: ["#0B6E2E", "#7BD23B", "#E5C36A"],
  Synthwave: ["#FF2A6D", "#D1F7FF", "#05D9E8", "#7700A6"],
};

function Patterns() {
  const { effects, device } = useController();
  const apply = useApply();
  const [colours, setColours] = useState<string[]>(["#FF0080", "#00FFFF", "#8000FF"]);
  const [sel, setSel] = useState(0);
  const [effect, setEffect] = useState("comet");
  const [speed, setSpeed] = useState(2000);
  const [ttl, setTtl] = useState(0);
  const current = colours[sel] ?? "#FFFFFF";
  const [r, g, b] = hexToRgb(current);
  const [hexDraft, setHexDraft] = useState<string | null>(null);

  const setColour = (hex: string) => setColours((c) => c.map((x, i) => (i === sel ? hex.toUpperCase() : x)));
  const setChannel = (idx: 0 | 1 | 2, v: number) => {
    const rgb = hexToRgb(current);
    rgb[idx] = Math.max(0, Math.min(255, Math.round(v) || 0));
    setColour(rgbToHex(rgb));
  };
  const add = () => {
    if (colours.length >= 16) return;
    setColours((c) => [...c, rgbToHex(hsv(Math.random()))]);
    setSel(colours.length);
  };
  const remove = (i: number) => {
    if (colours.length <= 1) return;
    setColours((c) => c.filter((_, j) => j !== i));
    setSel((s) => Math.max(0, Math.min(s, colours.length - 2)));
  };

  const body = { colours, effect, speed_ms: speed, ttl };
  const size = byteLength(body);
  const host = hostFor(device);

  return (
    <>
      <PageHeader eyebrow="Custom pattern builder" title="Paint with light" description="Mix up to 16 colours with any supported pattern effect, then send it with POST /pattern." actions={<SourceBadge />} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="grid gap-6">
          <Glass>
            <LedStrip effect={effect} colours={colours} speed={speed} count={device.leds} size="lg" />
            <p className="mt-2 text-xs text-muted-foreground">Live simulated preview. Some effects (such as rainbow and chaos) generate their own colours.</p>
          </Glass>
          <Glass>
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold">Palette <span className="font-mono text-xs text-muted-foreground">{colours.length}/16</span></h2>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setColours(Array.from({ length: 4 }, () => rgbToHex(hsv(Math.random()))))}><Shuffle className="size-4" /> Random</Button>
                <Button size="sm" onClick={add} disabled={colours.length >= 16}><Plus className="size-4" /> Add</Button>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {colours.map((c, i) => (
                <div key={i} className="group relative">
                  <button
                    onClick={() => setSel(i)}
                    aria-label={`Colour ${i + 1}: ${c}`}
                    className={cn("size-12 rounded-xl border-2 transition-transform", i === sel ? "scale-110 border-foreground" : "border-transparent")}
                    style={{ background: c, boxShadow: `0 0 20px -4px ${c}` }}
                  />
                  {colours.length > 1 && (
                    <button onClick={() => remove(i)} aria-label={`Remove colour ${i + 1}`} className="absolute -right-1.5 -top-1.5 hidden rounded-full bg-background p-0.5 shadow group-hover:block group-focus-within:block">
                      <X className="size-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
              <input type="color" aria-label="Colour picker" value={current.toLowerCase()} onChange={(e) => setColour(e.target.value)} className="h-28 w-28 cursor-pointer rounded-xl border bg-transparent" />
              <div className="grid gap-3">
                <div className="grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-3">
                  <Label htmlFor="hex">HEX</Label>
                  <Input
                    id="hex"
                    className="font-mono"
                    value={hexDraft ?? current}
                    onChange={(e) => {
                      const v = e.target.value.startsWith("#") ? e.target.value : `#${e.target.value}`;
                      setHexDraft(v);
                      if (isHex(v)) setColour(v);
                    }}
                    onBlur={() => setHexDraft(null)}
                  />
                </div>
                {(["R", "G", "B"] as const).map((ch, idx) => (
                  <div key={ch} className="grid grid-cols-[3rem_minmax(0,1fr)_4rem] items-center gap-3">
                    <Label>{ch}</Label>
                    <Slider aria-label={ch} min={0} max={255} value={[[r, g, b][idx] ?? 0]} onValueChange={([v]) => setChannel(idx as 0 | 1 | 2, v ?? 0)} />
                    <Input type="number" aria-label={`${ch} value`} min={0} max={255} className="h-8 font-mono" value={Math.round([r, g, b][idx] ?? 0)} onChange={(e) => setChannel(idx as 0 | 1 | 2, Number(e.target.value))} />
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              {Object.entries(PALETTES).map(([n, p]) => (
                <button key={n} onClick={() => { setColours(p); setSel(0); }} className="flex items-center gap-2 rounded-full border px-3 py-1 text-xs hover:bg-accent">
                  <span className="flex">{p.map((c) => <span key={c} className="-ml-1 size-3 rounded-full first:ml-0" style={{ background: c }} />)}</span>
                  {n}
                </button>
              ))}
            </div>
          </Glass>
        </div>
        <div className="grid content-start gap-6">
          <Glass className="grid gap-5">
            <div className="grid gap-2">
              <Label>Animation</Label>
              <Select value={effect} onValueChange={setEffect}>
                <SelectTrigger aria-label="Animation"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {effects.map((e) => <SelectItem key={e} value={e}>{effectMeta(e).label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <div className="flex justify-between"><Label>Speed</Label><span className="font-mono text-xs">{speed} ms</span></div>
              <Slider aria-label="Speed" min={50} max={10000} step={50} value={[speed]} onValueChange={([v]) => setSpeed(v ?? 500)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="pttl">Duration (seconds, 0 = until changed)</Label>
              <Input id="pttl" type="number" min={0} max={86400} value={ttl} onChange={(e) => setTtl(Math.max(0, Math.min(86400, Math.round(Number(e.target.value) || 0))))} />
            </div>
            <div className="flex gap-2">
              <Button className="flex-1" disabled={size > MAX_BODY_BYTES} onClick={() => apply("/pattern", body, "Pattern applied")}><Play className="size-4" /> Apply pattern</Button>
              <Button variant="outline" onClick={() => apply("/pattern/clear", {}, "Pattern cleared")} aria-label="Clear pattern"><Trash2 className="size-4" /></Button>
            </div>
            <p className={cn("font-mono text-xs", size > MAX_BODY_BYTES ? "text-destructive" : "text-muted-foreground")}>Request body {size} / {MAX_BODY_BYTES} bytes</p>
          </Glass>
          <Tabs defaultValue="json">
            <TabsList className="w-full">
              <TabsTrigger value="json" className="flex-1">JSON</TabsTrigger>
              <TabsTrigger value="ps" className="flex-1">PowerShell</TabsTrigger>
              <TabsTrigger value="curl" className="flex-1">curl</TabsTrigger>
            </TabsList>
            <TabsContent value="json"><CodeBlock label="POST /pattern" code={JSON.stringify(body, null, 2)} /></TabsContent>
            <TabsContent value="ps"><CodeBlock label="PowerShell" code={powershellSnippet(host, "POST", "/pattern", body)} /></TabsContent>
            <TabsContent value="curl"><CodeBlock label="curl" code={curlSnippet(host, "POST", "/pattern", body)} /></TabsContent>
          </Tabs>
          <p className="text-xs text-muted-foreground">Commands read the token from <code className="font-mono">PLASMA_TOKEN</code> so it never appears in your shell history or this page.</p>
        </div>
      </div>
    </>
  );
}
