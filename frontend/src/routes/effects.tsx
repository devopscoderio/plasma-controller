import { createFileRoute } from "@tanstack/react-router";
import { Play, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { tempRatio, useController } from "@/components/plasma/ControllerProvider";
import { LedStrip } from "@/components/plasma/LedStrip";
import { CodeBlock, PageHeader, SourceBadge, hostFor, useApply } from "@/components/plasma/ui";
import { CATEGORIES, effectMeta, type Category } from "@/lib/plasma/catalog";
import { curlSnippet } from "@/lib/plasma/snippets";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/effects")({
  head: () => ({
    meta: [
      { title: "Effects library — Plasma Controller" },
      { name: "description", content: "Animated previews of every preset your Plasma Stick reports, with speed and duration controls." },
      { property: "og:title", content: "Effects library — Plasma Controller" },
      { property: "og:description", content: "Animated previews of every preset your Plasma Stick reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Effects,
});

function Effects() {
  const { presets, presetsSimulated, status, temperature, device } = useController();
  const [cat, setCat] = useState<Category | "all">("all");
  const [open, setOpen] = useState<string | null>(null);
  const apply = useApply();
  const list = useMemo(() => presets.filter((p) => cat === "all" || effectMeta(p).category === cat), [presets, cat]);

  return (
    <>
      <PageHeader
        eyebrow="Effects library"
        title="Every preset, alive"
        description="Presets are discovered from your controller via GET /presets. Previews are simulated in your browser; the real strip may differ slightly."
        actions={<SourceBadge simulated={presetsSimulated} />}
      />
      <div className="mb-6 flex flex-wrap gap-2" role="tablist">
        {[{ id: "all" as const, label: "All" }, ...CATEGORIES].map((c) => (
          <button
            key={c.id}
            role="tab"
            aria-selected={cat === c.id}
            onClick={() => setCat(c.id)}
            className={cn("rounded-full border px-4 py-1.5 text-sm transition-colors", cat === c.id ? "border-primary bg-primary/15 text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((name, i) => {
          const m = effectMeta(name);
          const active = (status?.preset ?? status?.pattern_effect) === name;
          return (
            <article key={name} className={cn("glass group flex flex-col gap-4 rounded-2xl p-4 transition-transform hover:-translate-y-0.5", active && "shadow-glow-sm")}>
              <LedStrip effect={name} colours={m.palette} speed={m.speed} count={30} temp={tempRatio(temperature)} fps={30} startOffset={i * 700} />
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate font-display text-lg font-semibold">{m.label}</h3>
                  <p className="text-sm text-muted-foreground">{m.description}</p>
                </div>
                <Badge variant="secondary" className="shrink-0 text-[10px]">{CATEGORIES.find((c) => c.id === m.category)?.label.split(" ")[0]}</Badge>
              </div>
              <div className="mt-auto flex gap-2">
                <Button size="sm" className="flex-1" onClick={() => apply("/preset", { name }, `${m.label} started`)}>
                  <Play className="size-4" /> {active ? "Running" : "Activate"}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setOpen(name)} aria-label={`Configure ${m.label}`}>
                  <SlidersHorizontal className="size-4" />
                </Button>
              </div>
            </article>
          );
        })}
      </div>
      {list.length === 0 && <p className="text-sm text-muted-foreground">Your controller reported no presets in this category.</p>}
      {open && <ConfigureDialog name={open} host={hostFor(device)} onClose={() => setOpen(null)} />}
    </>
  );
}

function ConfigureDialog({ name, host, onClose }: { name: string; host: string; onClose: () => void }) {
  const m = effectMeta(name);
  const [speed, setSpeed] = useState(m.speed);
  const [ttl, setTtl] = useState(0);
  const apply = useApply();
  const body = { name, speed_ms: speed, ...(ttl ? { ttl } : {}) };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{m.label}</DialogTitle>
          <DialogDescription>{m.description}</DialogDescription>
        </DialogHeader>
        <LedStrip effect={name} colours={m.palette} speed={speed} count={50} />
        <div className="grid gap-5">
          <div className="grid gap-2">
            <div className="flex justify-between"><Label>Speed</Label><span className="font-mono text-xs">{speed} ms</span></div>
            <Slider aria-label="Speed" min={50} max={10000} step={50} value={[speed]} onValueChange={([v]) => setSpeed(v ?? 500)} />
            <p className="text-xs text-muted-foreground">Smaller values are generally faster. Meaning varies by effect (rotation time, step interval or lap).</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ttl">Duration (seconds, 0 = until changed)</Label>
            <Input id="ttl" type="number" min={0} max={86400} value={ttl} onChange={(e) => setTtl(Math.max(0, Math.min(86400, Math.round(Number(e.target.value) || 0))))} />
          </div>
          <CodeBlock label="curl" code={curlSnippet(host, "POST", "/preset", body)} />
        </div>
        <DialogFooter>
          <Button onClick={async () => { const r = await apply("/preset", body, `${m.label} started`); if (r.ok) onClose(); }}>
            <Play className="size-4" /> Activate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
