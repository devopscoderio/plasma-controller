import { useState, type ReactNode } from "react";
import { Check, Copy, FlaskConical, Radio } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useController } from "./ControllerProvider";

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-8 grid gap-4 sm:flex sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Glass({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("glass rounded-2xl p-5", className)}>{children}</div>;
}

export function SourceBadge({ simulated, className }: { simulated?: boolean; className?: string }) {
  const { device } = useController();
  const sim = simulated ?? device.kind === "demo";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider",
        sim ? "border-sim/40 bg-sim/10 text-sim" : "border-live/40 bg-live/10 text-live",
        className,
      )}
    >
      {sim ? <FlaskConical className="size-3" /> : <Radio className="size-3" />}
      {sim ? "Simulated" : "Live device"}
    </span>
  );
}

export function CodeBlock({ code, label, className }: { code: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={cn("overflow-hidden rounded-xl border bg-code", className)}>
      <div className="flex items-center justify-between border-b px-3 py-1.5">
        <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{label ?? "code"}</span>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 gap-1 px-2 text-xs"
          onClick={() => {
            navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />} {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre className="max-h-96 overflow-auto p-3 font-mono text-xs leading-relaxed text-code-foreground">{code}</pre>
    </div>
  );
}

/** Calls an endpoint and reports the outcome as a toast. */
export function useApply() {
  const { call, device } = useController();
  return async (path: string, body: unknown, success: string) => {
    const r = await call("POST", path, body);
    if (r.ok) toast.success(success, { description: device.kind === "demo" ? "Applied to the simulated controller" : `Sent to ${device.name} in ${r.ms} ms` });
    else toast.error(r.error ?? `Request failed (${r.status})`, { ...(r.diagnosis ? { description: r.diagnosis } : {}) });
    return r;
  };
}

export const hostFor = (d: { kind: string } & Partial<{ host: string }>) => (d.kind === "demo" ? "<device-ip>" : (d.host ?? "<device-ip>"));
