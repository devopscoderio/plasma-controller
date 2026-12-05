import { useEffect, useRef } from "react";
import { hexToRgb, type RGB } from "@/lib/plasma/color";
import { renderFrame } from "@/lib/plasma/render";
import { cn } from "@/lib/utils";

interface Props {
  effect: string;
  colours: string[];
  speed: number;
  count?: number;
  brightness?: number; // 0..1 visual
  temp?: number;
  className?: string;
  size?: "sm" | "lg";
  fps?: number;
  startOffset?: number;
}

/** Canvas renderer: every LED is drawn individually with a soft glow. Pauses offscreen. */
export function LedStrip({ effect, colours, speed, count = 50, brightness = 1, temp, className, size = "sm", fps = 40, startOffset = 0 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const props = useRef({ effect, colours, speed, count, brightness, temp });
  props.current = { effect, colours, speed, count, brightness, temp };

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let visible = true;
    let last = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now() - startOffset;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, canvas.clientWidth * dpr);
      canvas.height = Math.max(1, canvas.clientHeight * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e?.isIntersecting ?? true;
      if (visible && !raf) raf = requestAnimationFrame(draw);
    });
    io.observe(canvas);

    function draw(now: number) {
      raf = 0;
      if (!visible || !ctx || !canvas) return;
      if (!reduced) raf = requestAnimationFrame(draw);
      if (now - last < 1000 / fps && !reduced) return;
      last = now;
      const p = props.current;
      const n = Math.max(1, Math.min(300, p.count));
      const pal: RGB[] = p.colours.map(hexToRgb);
      const t = reduced ? 2400 + startOffset : now - t0;
      const frame = renderFrame({ effect: p.effect, colours: pal, t, n, speed: p.speed, ...(p.temp !== undefined ? { temp: p.temp } : {}) });
      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);
      const gap = W / n;
      const r = Math.min(gap * 0.32, H * 0.22);
      const cy = H / 2;
      const k = p.brightness;
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < n; i++) {
        const c = frame[i] ?? [0, 0, 0];
        const x = gap * (i + 0.5);
        const R = Math.round(c[0] * k), G = Math.round(c[1] * k), B = Math.round(c[2] * k);
        const lum = (R + G + B) / 765;
        if (lum > 0.01) {
          const g = ctx.createRadialGradient(x, cy, 0, x, cy, r * 4.2);
          g.addColorStop(0, `rgba(${R},${G},${B},${0.55 * Math.min(1, lum * 2.2)})`);
          g.addColorStop(1, `rgba(${R},${G},${B},0)`);
          ctx.fillStyle = g;
          ctx.fillRect(x - r * 4.2, cy - r * 4.2, r * 8.4, r * 8.4);
        }
      }
      ctx.globalCompositeOperation = "source-over";
      for (let i = 0; i < n; i++) {
        const c = frame[i] ?? [0, 0, 0];
        const x = gap * (i + 0.5);
        const R = Math.round(c[0] * k), G = Math.round(c[1] * k), B = Math.round(c[2] * k);
        ctx.beginPath();
        ctx.arc(x, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = R + G + B < 12 ? "rgba(128,128,160,0.18)" : `rgb(${Math.min(255, R + 30)},${Math.min(255, G + 30)},${Math.min(255, B + 30)})`;
        ctx.fill();
      }
    }
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, [fps, startOffset]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`${count} LED preview: ${effect}`}
      className={cn("block w-full rounded-xl bg-led-rail", size === "lg" ? "h-24 sm:h-28" : "h-12", className)}
    />
  );
}
