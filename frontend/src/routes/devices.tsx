import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Cpu, FlaskConical, KeyRound, Plus, Server, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { keyOf, useController } from "@/components/plasma/ControllerProvider";
import { CodeBlock, Glass, PageHeader } from "@/components/plasma/ui";
import { ACCESS_KEY_STORAGE, apiRequest } from "@/lib/plasma/client";
import type { DeviceRef } from "@/lib/plasma/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/devices")({
  head: () => ({
    meta: [
      { title: "Devices — Plasma Controller" },
      { name: "description", content: "Add and switch between Plasma Stick controllers on your network, or use the demo controller." },
      { property: "og:title", content: "Devices — Plasma Controller" },
      { property: "og:description", content: "Manage your Plasma Stick controllers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Devices,
});

const HOST_RE = /^[a-z0-9.-]+(:\d{1,5})?$/i;

function Devices() {
  const { devices, deviceKey, selectDevice, localDevices, setLocalDevices, serverInfo, reloadServerDevices } = useController();
  const [form, setForm] = useState({ name: "", host: "", token: "", leds: 50 });
  const [accessKey, setAccessKey] = useState("");
  useEffect(() => setAccessKey(window.localStorage.getItem(ACCESS_KEY_STORAGE) ?? ""), []);

  const valid = form.name.trim() && HOST_RE.test(form.host.trim()) && form.token.trim().length >= 16 && form.leds >= 1 && form.leds <= 300;
  const add = () => {
    const id = Math.random().toString(36).slice(2, 10);
    setLocalDevices([...localDevices, { id, name: form.name.trim(), host: form.host.trim().toLowerCase(), token: form.token.trim(), leds: form.leds }]);
    setForm({ name: "", host: "", token: "", leds: 50 });
    toast.success("Profile saved in this browser");
  };
  const test = async (d: DeviceRef) => {
    const r = await apiRequest(d, "GET", "/status");
    if (r.ok) toast.success(`${d.name} answered in ${r.ms} ms`, { description: r.simulated ? "Simulated controller" : "Live device" });
    else toast.error(r.error ?? `HTTP ${r.status}`, { ...(r.diagnosis ? { description: r.diagnosis } : {}) });
  };

  const icon = (d: DeviceRef) => (d.kind === "demo" ? FlaskConical : d.kind === "server" ? Server : Cpu);

  return (
    <>
      <PageHeader eyebrow="Device management" title="Your controllers" description="Talk to any Plasma Stick 2040 W on your network through this app's same-origin proxy. The proxy only contacts controllers you explicitly configure." />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {devices.map((d) => {
          const Icon = icon(d);
          const active = keyOf(d) === deviceKey;
          return (
            <Glass key={keyOf(d)} className={cn("grid gap-3", active && "shadow-glow-sm")}>
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                <Icon className={cn("size-5", d.kind === "demo" ? "text-sim" : "text-primary")} />
                <div className="min-w-0">
                  <div className="truncate font-display font-semibold">{d.name}</div>
                  <div className="truncate font-mono text-xs text-muted-foreground">{d.kind === "demo" ? "simulated · no hardware" : d.host} · {d.leds} LEDs</div>
                </div>
                {active && <CheckCircle2 className="size-5 text-live" aria-label="Active" />}
              </div>
              <div className="text-xs text-muted-foreground">
                {d.kind === "demo" && "Fully functional simulated controller."}
                {d.kind === "server" && <><ShieldCheck className="mr-1 inline size-3 text-live" />Configured on the server — token never reaches the browser.</>}
                {d.kind === "local" && <><KeyRound className="mr-1 inline size-3 text-sim" />Browser profile — token stored in this browser and sent only to this app's proxy.</>}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant={active ? "secondary" : "default"} onClick={() => selectDevice(keyOf(d))}>{active ? "Active" : "Use"}</Button>
                <Button size="sm" variant="outline" onClick={() => test(d)}>Test connection</Button>
                {d.kind === "local" && (
                  <Button size="icon" variant="ghost" className="ml-auto size-8" aria-label={`Delete ${d.name}`} onClick={() => { setLocalDevices(localDevices.filter((x) => x.id !== d.id)); if (active) selectDevice("demo"); }}>
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            </Glass>
          );
        })}
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <Glass className="grid content-start gap-4">
          <h2 className="font-display text-lg font-semibold"><Plus className="mr-1 inline size-4" />Add a browser profile</h2>
          <p className="text-sm text-muted-foreground">
            Quickest way to try your hardware. The server must list the host in <code className="font-mono">PLASMA_ALLOWED_HOSTS</code>, otherwise the proxy refuses it.
            {!serverInfo.localProfiles && <span className="text-sim"> This server currently allows no browser profiles.</span>}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1"><Label htmlFor="dn">Device name</Label><Input id="dn" placeholder="Desk strip" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="grid gap-1"><Label htmlFor="dh">IP address or hostname</Label><Input id="dh" placeholder="192.168.1.50" className="font-mono" value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} /></div>
            <div className="grid gap-1"><Label htmlFor="dt">API token</Label><Input id="dt" type="password" autoComplete="off" placeholder="at least 16 characters" value={form.token} onChange={(e) => setForm({ ...form, token: e.target.value })} /></div>
            <div className="grid gap-1"><Label htmlFor="dl">Number of LEDs</Label><Input id="dl" type="number" min={1} max={300} value={form.leds} onChange={(e) => setForm({ ...form, leds: Math.round(Number(e.target.value) || 0) })} /></div>
          </div>
          <Button disabled={!valid} onClick={add}>Save profile</Button>
        </Glass>

        <Glass className="grid content-start gap-4">
          <h2 className="font-display text-lg font-semibold"><ShieldCheck className="mr-1 inline size-4 text-live" />Recommended: server-side devices</h2>
          <p className="text-sm text-muted-foreground">Set these environment variables on the container that runs Plasma Controller. Tokens stay on the server and devices appear here automatically.</p>
          <CodeBlock
            label=".env"
            code={`PLASMA_DEVICES='[{"id":"desk","name":"Desk strip","host":"192.168.1.50","token":"<your token>","leds":50}]'\n# Optional: hosts that browser profiles may reach\nPLASMA_ALLOWED_HOSTS=192.168.1.50,plasma-status.local\n# Optional: require an access key for the proxy\nPLASMA_ACCESS_KEY=<long random string>`}
          />
          {serverInfo.keyRequired && (
            <div className="grid gap-2">
              <Label htmlFor="ak">Access key for this server</Label>
              <div className="flex gap-2">
                <Input id="ak" type="password" value={accessKey} onChange={(e) => setAccessKey(e.target.value)} />
                <Button variant="secondary" onClick={() => { window.localStorage.setItem(ACCESS_KEY_STORAGE, accessKey); reloadServerDevices(); toast.success("Access key saved"); }}>Save</Button>
              </div>
              {!serverInfo.authorised && <p className="text-xs text-destructive">Access key missing or incorrect.</p>}
            </div>
          )}
        </Glass>
      </div>
    </>
  );
}
