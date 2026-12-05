import { createFileRoute } from "@tanstack/react-router";
import { Crown, Power, Zap } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useController } from "@/components/plasma/ControllerProvider";
import { LedStrip } from "@/components/plasma/LedStrip";
import { CodeBlock, Glass, PageHeader, SourceBadge, hostFor, useApply } from "@/components/plasma/ui";
import { EVENTS } from "@/lib/plasma/catalog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/events")({
  head: () => ({
    meta: [
      { title: "Infrastructure events — Plasma Controller" },
      { name: "description", content: "Test outage, build, deployment and Discord events, and copy integrations for Azure DevOps, Grafana, Uptime Kuma and Discord bots." },
      { property: "og:title", content: "Infrastructure events — Plasma Controller" },
      { property: "og:description", content: "Turn your infrastructure into light." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Events,
});

const VISIBLE = EVENTS.filter((e) => e.state !== "starting");

function Events() {
  const { status, device } = useController();
  const apply = useApply();
  const [ttls, setTtls] = useState<Record<string, number>>(() => Object.fromEntries(EVENTS.map((e) => [e.state, e.ttl])));
  const active = new Set(status?.active ?? []);
  const host = hostFor(device);

  return (
    <>
      <PageHeader
        eyebrow="Infrastructure integrations"
        title="Your stack, in light"
        description="The highest-priority active event wins. Events at priority 30 or above override the background animation; master off always wins."
        actions={<><SourceBadge /><Button variant="outline" onClick={() => apply("/clear", {}, "Cleared all events, pattern and cycle")}>Clear all</Button></>}
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {VISIBLE.map((e) => {
          const on = active.has(e.state);
          const top = status?.selected === e.state;
          const ttl = ttls[e.state] ?? e.ttl;
          return (
            <article key={e.state} className={cn("glass flex flex-col gap-4 rounded-2xl p-4", on && "shadow-glow-sm")}>
              <LedStrip effect={e.effect} colours={[e.colour]} speed={e.effect === "flash" ? 600 : 1600} count={30} fps={30} />
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 font-display text-lg font-semibold">{e.label} {top && <Crown className="size-4 text-chart-4" aria-label="Currently selected" />}</h3>
                  <p className="text-sm text-muted-foreground">{e.description}</p>
                </div>
                <span className="shrink-0 rounded-full border px-2 py-0.5 font-mono text-xs">P{e.priority}</span>
              </div>
              <div className="mt-auto grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  TTL
                  <Input aria-label={`${e.label} TTL seconds`} type="number" min={0} max={86400} className="h-8 font-mono" value={ttl} onChange={(ev) => setTtls((t) => ({ ...t, [e.state]: Math.max(0, Math.min(86400, Math.round(Number(ev.target.value) || 0))) }))} />
                  s
                </label>
                <Button size="sm" onClick={() => apply("/event", { state: e.state, ttl }, `${e.label} raised`)}><Zap className="size-4" /> Raise</Button>
                <Button size="sm" variant="outline" disabled={!on} onClick={() => apply("/event", { state: e.state, active: false }, `${e.label} cleared`)}><Power className="size-4" /></Button>
              </div>
              {on && <div className="font-mono text-[10px] uppercase tracking-wider text-live">● active{top ? " · displayed" : ""}</div>}
            </article>
          );
        })}
      </div>

      <h2 className="mb-4 mt-12 font-display text-2xl font-semibold">Integration examples</h2>
      <p className="mb-4 max-w-3xl text-sm text-muted-foreground">
        These run on your own network next to the controller. Store the token as a secret (<code className="font-mono">PLASMA_TOKEN</code>) and never expose the device to the public internet.
      </p>
      <Tabs defaultValue="discord">
        <TabsList className="flex-wrap">
          <TabsTrigger value="discord">Discord bot</TabsTrigger>
          <TabsTrigger value="ado">Azure DevOps</TabsTrigger>
          <TabsTrigger value="grafana">Grafana</TabsTrigger>
          <TabsTrigger value="kuma">Uptime Kuma</TabsTrigger>
        </TabsList>
        <TabsContent value="discord"><CodeBlock label="discord-bot.mjs (Node.js 18+, discord.js)" code={discord(host)} /></TabsContent>
        <TabsContent value="ado"><CodeBlock label="azure-pipelines.yml (self-hosted agent on your LAN)" code={ado(host)} /></TabsContent>
        <TabsContent value="grafana"><CodeBlock label="grafana-bridge.mjs — Grafana webhook contact point → /event" code={bridge(host, "grafana")} /></TabsContent>
        <TabsContent value="kuma"><CodeBlock label="kuma-bridge.mjs — Uptime Kuma webhook notification → /event" code={bridge(host, "kuma")} /></TabsContent>
      </Tabs>
    </>
  );
}

const discord = (host: string) => `import { Client, GatewayIntentBits } from "discord.js";

const API = "http://${host}";
const headers = { Authorization: \`Bearer \${process.env.PLASMA_TOKEN}\`, "Content-Type": "application/json" };

async function led(path, body = {}) {
  const res = await fetch(\`\${API}/\${path}\`, { method: "POST", headers, body: JSON.stringify(body) });
  if (!res.ok) console.error("Plasma error", res.status, await res.text());
}

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages] });
client.on("messageCreate", (msg) => {
  if (!msg.author.bot) led("event", { state: "discord", ttl: 15 });
});
client.login(process.env.DISCORD_TOKEN);`;

const ado = (host: string) => `pool: { name: 'SelfHosted-LAN' }   # agent must reach the controller

variables:
  PLASMA_API: 'http://${host}'
  # PLASMA_TOKEN is a secret pipeline variable

steps:
  - pwsh: |
      $h = @{ Authorization = "Bearer $(PLASMA_TOKEN)" }
      Invoke-RestMethod -Method Post -Uri "$(PLASMA_API)/event" -Headers $h -ContentType 'application/json' -Body '{"state":"build","ttl":1800}'
    displayName: 'Lights: build running'

  # ... your build steps ...

  - pwsh: |
      $h = @{ Authorization = "Bearer $(PLASMA_TOKEN)" }
      Invoke-RestMethod -Method Post -Uri "$(PLASMA_API)/event" -Headers $h -ContentType 'application/json' -Body '{"state":"build","active":false}'
    displayName: 'Lights: build finished'
    condition: always()

  - pwsh: |
      $h = @{ Authorization = "Bearer $(PLASMA_TOKEN)" }
      Invoke-RestMethod -Method Post -Uri "$(PLASMA_API)/event" -Headers $h -ContentType 'application/json' -Body '{"state":"pipeline_failed","ttl":0}'
    displayName: 'Lights: pipeline failed'
    condition: failed()`;

const bridge = (host: string, kind: "grafana" | "kuma") => `// Tiny LAN bridge: receives the ${kind === "grafana" ? "Grafana" : "Uptime Kuma"} webhook and forwards a Plasma event.
import http from "node:http";

const API = "http://${host}";
const headers = { Authorization: \`Bearer \${process.env.PLASMA_TOKEN}\`, "Content-Type": "application/json" };
const led = (body) => fetch(\`\${API}/event\`, { method: "POST", headers, body: JSON.stringify(body) });

http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", async () => {
    const p = JSON.parse(raw || "{}");
${
  kind === "grafana"
    ? `    // Grafana unified alerting: status is "firing" or "resolved"
    const down = p.status === "firing";`
    : `    // Uptime Kuma: heartbeat.status 0 = down, 1 = up
    const down = p.heartbeat?.status === 0;`
}
    if (down) await led({ state: "outage", ttl: 0 });
    else { await led({ state: "outage", active: false }); await led({ state: "healthy" }); }
    res.end("ok");
  });
}).listen(8787);   // point the ${kind === "grafana" ? "contact point" : "webhook notification"} at http://<bridge-host>:8787`;
