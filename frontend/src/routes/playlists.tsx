import { createFileRoute } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, GripVertical, Play, Plus, Repeat, Save, Square, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useController } from "@/components/plasma/ControllerProvider";
import { LedStrip } from "@/components/plasma/LedStrip";
import { CodeBlock, Glass, PageHeader, SourceBadge, hostFor, useApply } from "@/components/plasma/ui";
import { MAX_BODY_BYTES, byteLength, effectMeta } from "@/lib/plasma/catalog";
import { curlSnippet } from "@/lib/plasma/snippets";
import { loadPlaylists, savePlaylists, type Playlist, type PlaylistItem } from "@/lib/plasma/storage";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/playlists")({
  head: () => ({
    meta: [
      { title: "Playlists — Plasma Controller" },
      { name: "description", content: "Build animation cycles, reorder them by drag and drop and loop them on your controller." },
      { property: "og:title", content: "Playlists — Plasma Controller" },
      { property: "og:description", content: "Build and loop animation cycles on your Plasma Stick." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Playlists,
});

const uid = () => Math.random().toString(36).slice(2, 10);

function presetItem(name: string): PlaylistItem {
  const m = effectMeta(name);
  return { uid: uid(), kind: "preset", name, effect: name, colours: m.palette, speed: m.speed, useSpeed: false };
}

const starter = (): Playlist => ({
  id: uid(),
  name: "Evening vibes",
  seconds: 20,
  loop: true,
  items: ["rainbow", "knight_rider", "gradient", "chaos"].map(presetItem),
});

function toEntry(i: PlaylistItem): unknown {
  if (i.kind === "pattern") return { colours: i.colours, effect: i.effect, speed_ms: i.speed };
  return i.useSpeed ? { name: i.name, speed_ms: i.speed } : i.name;
}

function Playlists() {
  const { presets, status, device } = useController();
  const apply = useApply();
  const [saved, setSaved] = useState<Playlist[]>([]);
  const [pl, setPl] = useState<Playlist>(starter);
  const [drag, setDrag] = useState<number | null>(null);
  const [adding, setAdding] = useState("matrix");

  useEffect(() => setSaved(loadPlaylists()), []);

  const update = (p: Partial<Playlist>) => setPl((x) => ({ ...x, ...p }));
  const setItems = (items: PlaylistItem[]) => update({ items });
  const move = (from: number, to: number) => {
    if (to < 0 || to >= pl.items.length || from === to) return;
    const items = [...pl.items];
    const [it] = items.splice(from, 1);
    if (it) items.splice(to, 0, it);
    setItems(items);
  };

  const body = { seconds: pl.seconds, loop: pl.loop, presets: pl.items.map(toEntry) };
  const size = byteLength(body);
  const tooBig = size > MAX_BODY_BYTES || pl.items.length > 32 || pl.items.length < 1;

  const save = () => {
    const next = saved.some((s) => s.id === pl.id) ? saved.map((s) => (s.id === pl.id ? pl : s)) : [...saved, pl];
    setSaved(next);
    savePlaylists(next);
    toast.success(`Saved “${pl.name}” in this browser`);
  };

  return (
    <>
      <PageHeader eyebrow="Animation playlists" title="Set it and forget it" description="The controller runs the cycle on its own; no computer needs to stay connected. Saved playlists live in this browser." actions={<SourceBadge />} />

      {status?.cycle && (
        <Glass className="mb-6 grid gap-3 sm:flex sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Now cycling</div>
            <div className="font-display text-lg">{effectMeta(status.cycle.name).label} · {status.cycle.position}/{status.cycle.count} · next in {status.cycle.next_in}s {status.cycle.loop && <Repeat className="inline size-4" />}</div>
          </div>
          <Button variant="outline" onClick={() => apply("/cycle/stop", {}, "Cycle stopped")}><Square className="size-4" /> Stop cycle</Button>
        </Glass>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Glass className="grid gap-5">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Input aria-label="Playlist name" value={pl.name} onChange={(e) => update({ name: e.target.value })} className="font-display text-lg" />
            <div className="flex gap-2">
              <Button variant="outline" onClick={save}><Save className="size-4" /> Save</Button>
              <Button disabled={tooBig} onClick={() => apply("/cycle/custom", body, `Playing “${pl.name}”`)}><Play className="size-4" /> Start</Button>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <div className="flex justify-between"><Label>Time per effect</Label><span className="font-mono text-xs">{pl.seconds}s</span></div>
              <Slider aria-label="Time per effect" min={1} max={300} value={[pl.seconds]} onValueChange={([v]) => update({ seconds: v ?? 15 })} />
            </div>
            <label className="flex items-center justify-between gap-3 rounded-xl border px-4 py-2">
              <span className="text-sm"><Repeat className="mr-2 inline size-4" />Loop continuously</span>
              <Switch checked={pl.loop} onCheckedChange={(v) => update({ loop: v })} aria-label="Loop continuously" />
            </label>
          </div>

          <ol className="grid gap-2">
            {pl.items.map((it, i) => (
              <li
                key={it.uid}
                draggable
                onDragStart={() => setDrag(i)}
                onDragOver={(e) => { e.preventDefault(); if (drag !== null && drag !== i) { move(drag, i); setDrag(i); } }}
                onDragEnd={() => setDrag(null)}
                className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-background/40 p-2 pr-3", drag === i && "opacity-60 ring-1 ring-primary")}
              >
                <div className="flex items-center gap-2">
                  <GripVertical className="size-4 cursor-grab text-muted-foreground" aria-hidden="true" />
                  <span className="w-5 font-mono text-xs text-muted-foreground">{i + 1}</span>
                </div>
                <div className="grid min-w-0 gap-2 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{effectMeta(it.name).label}</div>
                    <label className="flex items-center gap-2 text-xs text-muted-foreground">
                      <input type="checkbox" checked={it.useSpeed} onChange={(e) => setItems(pl.items.map((x) => (x.uid === it.uid ? { ...x, useSpeed: e.target.checked } : x)))} />
                      speed {it.useSpeed ? `${it.speed} ms` : "default"}
                    </label>
                  </div>
                  <LedStrip effect={it.effect} colours={it.colours} speed={it.speed} count={24} fps={24} className="h-8" />
                </div>
                <div className="flex">
                  <Button size="icon" variant="ghost" aria-label="Move up" onClick={() => move(i, i - 1)} disabled={i === 0}><ArrowUp className="size-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="Move down" onClick={() => move(i, i + 1)} disabled={i === pl.items.length - 1}><ArrowDown className="size-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="Remove" onClick={() => setItems(pl.items.filter((x) => x.uid !== it.uid))}><Trash2 className="size-4" /></Button>
                </div>
                {it.useSpeed && (
                  <div className="col-span-3 px-10 pb-1">
                    <Slider aria-label={`Speed for ${it.name}`} min={50} max={10000} step={50} value={[it.speed]} onValueChange={([v]) => setItems(pl.items.map((x) => (x.uid === it.uid ? { ...x, speed: v ?? 500 } : x)))} />
                  </div>
                )}
              </li>
            ))}
          </ol>
          <div className="flex gap-2">
            <Select value={adding} onValueChange={setAdding}>
              <SelectTrigger className="flex-1" aria-label="Preset to add"><SelectValue /></SelectTrigger>
              <SelectContent>{presets.map((p) => <SelectItem key={p} value={p}>{effectMeta(p).label}</SelectItem>)}</SelectContent>
            </Select>
            <Button variant="secondary" disabled={pl.items.length >= 32} onClick={() => setItems([...pl.items, presetItem(adding)])}><Plus className="size-4" /> Add</Button>
          </div>
          <p className={cn("font-mono text-xs", tooBig ? "text-destructive" : "text-muted-foreground")}>
            {pl.items.length}/32 entries · body {size}/{MAX_BODY_BYTES} bytes · one round ≈ {Math.round((pl.items.length * pl.seconds) / 60 * 10) / 10} min
          </p>
        </Glass>

        <div className="grid content-start gap-6">
          <Glass>
            <h2 className="font-display font-semibold">Saved playlists</h2>
            {saved.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Nothing saved yet.</p>}
            <ul className="mt-3 grid gap-2">
              {saved.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2">
                  <button className="min-w-0 truncate text-left text-sm hover:text-primary" onClick={() => setPl(s)}>{s.name} <span className="text-xs text-muted-foreground">· {s.items.length}</span></button>
                  <Button size="icon" variant="ghost" aria-label={`Delete ${s.name}`} onClick={() => { const n = saved.filter((x) => x.id !== s.id); setSaved(n); savePlaylists(n); }}><Trash2 className="size-4" /></Button>
                </li>
              ))}
            </ul>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => setPl({ ...starter(), name: "New playlist", items: [] })}><Plus className="size-4" /> New</Button>
          </Glass>
          <Glass>
            <h2 className="font-display font-semibold">Cycle everything</h2>
            <p className="mt-1 text-sm text-muted-foreground">POST /cycle plays all unique named presets alphabetically.</p>
            <Button className="mt-3" variant="secondary" onClick={() => apply("/cycle", { seconds: pl.seconds, loop: pl.loop }, "Cycling all presets")}>Cycle all · {pl.seconds}s each</Button>
          </Glass>
          <CodeBlock label="curl · POST /cycle/custom" code={curlSnippet(hostFor(device), "POST", "/cycle/custom", body)} />
        </div>
      </div>
    </>
  );
}
