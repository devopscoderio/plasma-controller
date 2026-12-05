import { Link, useRouterState } from "@tanstack/react-router";
import { Activity, Code2, Cpu, Github, LayoutDashboard, ListMusic, Menu, Palette, Server, Sparkles, Thermometer } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { LINKS } from "@/lib/plasma/catalog";
import { cn } from "@/lib/utils";
import { keyOf, useController } from "./ControllerProvider";
import { LogoMark } from "./Logo";
import { ThemeToggle } from "./Theme";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/effects", label: "Effects", icon: Sparkles },
  { to: "/patterns", label: "Pattern builder", icon: Palette },
  { to: "/playlists", label: "Playlists", icon: ListMusic },
  { to: "/events", label: "Infrastructure", icon: Server },
  { to: "/temperature", label: "Temperature", icon: Thermometer },
  { to: "/developer", label: "API explorer", icon: Code2 },
  { to: "/devices", label: "Devices", icon: Cpu },
] as const;

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="grid gap-1">
      {NAV.map(({ to, label, icon: Icon }) => {
        const active = to === "/" ? path === "/" : path.startsWith(to);
        return (
          <Link
            key={to}
            to={to}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-primary/15 text-foreground shadow-glow-sm" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Icon className={cn("size-4", active && "text-primary")} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-3">
      <LogoMark className="size-9" />
      <div className="leading-tight">
        <div className="font-display text-base font-semibold">Plasma Controller</div>
        <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">by DevOpsCoder.io</div>
      </div>
    </Link>
  );
}

function SideFooter() {
  return (
    <div className="mt-auto grid gap-3 border-t pt-4 text-xs text-muted-foreground">
      <p className="text-gradient font-display text-sm font-medium">Your lights. Your API. Your imagination.</p>
      <div className="grid gap-1.5">
        <a className="inline-flex items-center gap-2 hover:text-foreground" href={LINKS.github} target="_blank" rel="noreferrer"><Github className="size-3.5" /> GitHub project</a>
        <a className="hover:text-foreground" href={LINKS.docs} target="_blank" rel="noreferrer">Documentation</a>
        <a className="hover:text-foreground" href={LINKS.hardware} target="_blank" rel="noreferrer">Get the Plasma Stick 2040 W</a>
      </div>
    </div>
  );
}

function ConnectionPill() {
  const { connection } = useController();
  const map = {
    demo: { label: "Demo mode", cls: "bg-sim" },
    online: { label: "Connected", cls: "bg-live" },
    connecting: { label: "Connecting", cls: "bg-muted-foreground animate-pulse" },
    offline: { label: "Unreachable", cls: "bg-destructive" },
  } as const;
  const m = map[connection];
  return (
    <span className="hidden items-center gap-2 rounded-full border bg-card/60 px-3 py-1 text-xs sm:inline-flex">
      <span className={cn("size-2 rounded-full", m.cls)} /> {m.label}
    </span>
  );
}

function DevicePicker() {
  const { devices, deviceKey, selectDevice, device } = useController();
  return (
    <Select value={deviceKey} onValueChange={selectDevice}>
      <SelectTrigger className="h-9 w-[180px] sm:w-[220px]" aria-label="Active controller">
        <SelectValue>{device.kind === "demo" ? "🧪 " : ""}{device.name}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {devices.map((d) => (
          <SelectItem key={keyOf(d)} value={keyOf(d)}>
            {d.kind === "demo" ? "🧪 " : ""}
            {d.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { device } = useController();
  return (
    <div className="relative min-h-screen">
      <div className="aurora pointer-events-none fixed inset-0 -z-10" aria-hidden="true" />
      <aside className="glass fixed inset-y-3 left-3 z-30 hidden w-64 flex-col gap-6 rounded-2xl p-5 lg:flex">
        <Brand />
        <Nav />
        <SideFooter />
      </aside>
      <div className="lg:pl-[17.5rem]">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-background/70 px-4 py-3 backdrop-blur-xl sm:px-6">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-72 flex-col gap-6 p-5">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <Brand />
              <Nav onNavigate={() => setOpen(false)} />
              <SideFooter />
            </SheetContent>
          </Sheet>
          <div className="lg:hidden"><LogoMark className="size-8" /></div>
          <div className="ml-auto flex items-center gap-2">
            <ConnectionPill />
            <DevicePicker />
            <ThemeToggle />
          </div>
        </header>
        {device.kind === "demo" && (
          <div className="border-b border-sim/30 bg-sim/10 px-4 py-2 text-center text-xs text-sim sm:px-6">
            <Activity className="mr-1 inline size-3" /> You are using the simulated controller. Everything works, but no hardware is contacted.{" "}
            <Link to="/devices" className="underline underline-offset-2">Add your Plasma Stick</Link>
          </div>
        )}
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-10">{children}</main>
        <footer className="mx-auto max-w-7xl px-4 pb-10 text-xs text-muted-foreground sm:px-6">
          Plasma Controller · developed by <a href={LINKS.devopscoder} className="hover:text-foreground" target="_blank" rel="noreferrer">DevOpsCoder.io</a> · MIT licensed
        </footer>
      </div>
    </div>
  );
}
