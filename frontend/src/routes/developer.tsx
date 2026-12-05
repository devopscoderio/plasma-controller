import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Lock, Send, Timer, Unlock } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useController } from "@/components/plasma/ControllerProvider";
import { CodeBlock, Glass, PageHeader, SourceBadge, hostFor } from "@/components/plasma/ui";
import { ENDPOINTS, type EndpointDef } from "@/lib/plasma/catalog";
import { curlSnippet, powershellSnippet } from "@/lib/plasma/snippets";
import type { ApiResult } from "@/lib/plasma/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/developer")({
  head: () => ({
    meta: [
      { title: "API explorer — Plasma Controller" },
      { name: "description", content: "Discover endpoints, send authenticated requests, inspect JSON and diagnose connection problems." },
      { property: "og:title", content: "API explorer — Plasma Controller" },
      { property: "og:description", content: "Explore the Plasma Stick REST API." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Developer,
});

function Developer() {
  const { call, device } = useController();
  const [ep, setEp] = useState<EndpointDef>(ENDPOINTS[1] ?? ENDPOINTS[0]!);
  const [body, setBody] = useState("");
  const [res, setRes] = useState<ApiResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [jsonErr, setJsonErr] = useState<string | null>(null);

  const pick = (e: EndpointDef) => {
    setEp(e);
    setBody(e.method === "POST" ? JSON.stringify(e.example ?? {}, null, 2) : "");
    setRes(null);
    setJsonErr(null);
  };
  let parsed: unknown = undefined;
  try {
    parsed = ep.method === "POST" ? JSON.parse(body || "{}") : undefined;
  } catch {
    parsed = null;
  }
  const send = async () => {
    if (ep.method === "POST" && parsed === null) return setJsonErr("Body is not valid JSON");
    setJsonErr(null);
    setBusy(true);
    setRes(await call(ep.method, ep.path, parsed));
    setBusy(false);
  };
  const host = hostFor(device);

  return (
    <>
      <PageHeader eyebrow="Developer tools" title="API explorer" description="Requests go through this app's same-origin proxy, which adds the bearer token on the server. Base URL on your LAN: http://<device-ip> (port 80)." actions={<SourceBadge />} />
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Glass className="p-2">
          <ul className="grid gap-0.5">
            {ENDPOINTS.map((e) => (
              <li key={`${e.method} ${e.path}`}>
                <button onClick={() => pick(e)} className={cn("grid w-full grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm", ep === e ? "bg-primary/15" : "hover:bg-accent")}>
                  <span className={cn("font-mono text-[10px] font-semibold", e.method === "GET" ? "text-live" : "text-primary")}>{e.method}</span>
                  <span className="truncate font-mono text-xs">{e.path}</span>
                  {e.auth ? <Lock className="size-3 text-muted-foreground" aria-label="Requires token" /> : <Unlock className="size-3 text-muted-foreground" aria-label="No auth" />}
                </button>
              </li>
            ))}
          </ul>
        </Glass>
        <div className="grid min-w-0 content-start gap-6">
          <Glass className="grid gap-4">
            <div className="grid gap-2 sm:flex sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="font-mono text-lg"><span className={ep.method === "GET" ? "text-live" : "text-primary"}>{ep.method}</span> {ep.path}</div>
                <div className="text-sm text-muted-foreground">{ep.purpose}{ep.auth ? " · requires Authorization: Bearer <token>" : " · unauthenticated"}</div>
              </div>
              <Button onClick={send} disabled={busy}><Send className="size-4" /> {busy ? "Sending…" : "Send request"}</Button>
            </div>
            {ep.method === "POST" && (
              <>
                <Textarea aria-label="Request body" className="min-h-32 font-mono text-xs" value={body} onChange={(e) => setBody(e.target.value)} />
                {jsonErr && <p className="text-xs text-destructive">{jsonErr}</p>}
              </>
            )}
          </Glass>
          {res && (
            <Glass className="grid gap-3">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-xs", res.ok ? "bg-live/15 text-live" : "bg-destructive/15 text-destructive")}>{res.status === 0 ? "NO RESPONSE" : `HTTP ${res.status}`}</span>
                <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground"><Timer className="size-3" />{res.ms} ms</span>
                <SourceBadge simulated={res.simulated} />
              </div>
              {!res.ok && (res.diagnosis || res.error) && (
                <div className="flex gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
                  <div><div className="font-medium">{res.error ?? "Request failed"}</div>{res.diagnosis && <div className="text-muted-foreground">{res.diagnosis}</div>}</div>
                </div>
              )}
              <CodeBlock label="response" code={typeof res.data === "string" ? res.data : JSON.stringify(res.data, null, 2)} />
            </Glass>
          )}
          <Tabs defaultValue="curl">
            <TabsList><TabsTrigger value="curl">curl</TabsTrigger><TabsTrigger value="ps">PowerShell</TabsTrigger></TabsList>
            <TabsContent value="curl"><CodeBlock label="curl" code={curlSnippet(host, ep.method, ep.path, parsed ?? {})} /></TabsContent>
            <TabsContent value="ps"><CodeBlock label="PowerShell" code={powershellSnippet(host, ep.method, ep.path, parsed ?? {})} /></TabsContent>
          </Tabs>
          <Glass>
            <h2 className="font-display font-semibold">Limits &amp; status codes</h2>
            <p className="mt-1 text-sm text-muted-foreground">4 concurrent requests, 1024-byte JSON body, 5-second request timeout, no chunked bodies. 400 invalid request · 401 bad token · 404 unknown path · 408 timeout · 503 too many clients.</p>
          </Glass>
        </div>
      </div>
    </>
  );
}
