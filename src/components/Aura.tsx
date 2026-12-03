"use client";
import { useEffect, useRef } from "react";

/** Soft ember aura that trails the mouse across the hero and fades out. Mouse only; off under reduced motion. */
export default function Aura() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const host = c?.parentElement;
    if (!c || !host) return;
    if (!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const LIFE = 1400;
    type P = { x: number; y: number; t: number; s: number };
    let pts: P[] = [];
    let raf = 0, running = false, w = 0, h = 0, lx = -1e4, ly = -1e4;
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = c.clientWidth; h = c.clientHeight;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      c.getContext("2d")!.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const frame = (now: number) => {
      const ctx = c.getContext("2d")!;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      pts = pts.filter((p) => now - p.t < LIFE);
      for (const p of pts) {
        const a = (now - p.t) / LIFE;
        const r = (46 + a * 70) * p.s;
        const alpha = (1 - a) ** 2;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, `rgba(255,138,76,${0.16 * alpha})`);
        g.addColorStop(0.45, `rgba(239,59,63,${0.09 * alpha})`);
        g.addColorStop(1, "rgba(122,32,33,0)");
        ctx.fillStyle = g;
        ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      }
      ctx.globalCompositeOperation = "source-over";
      if (pts.length) raf = requestAnimationFrame(frame);
      else running = false;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = c.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const d = Math.hypot(x - lx, y - ly);
      if (d < 7) return;
      lx = x; ly = y;
      pts.push({ x, y, t: performance.now(), s: Math.min(1.5, 0.8 + d / 60) });
      if (pts.length > 90) pts.shift();
      if (!running) { running = true; raf = requestAnimationFrame(frame); }
    };
    size();
    window.addEventListener("resize", size);
    host.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", size);
      host.removeEventListener("pointermove", onMove);
    };
  }, []);
  return <canvas ref={ref} className="hero-aura" aria-hidden="true" />;
}
