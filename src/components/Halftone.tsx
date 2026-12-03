"use client";
import { useEffect, useRef } from "react";

/**
 * "Red horizon" halftone (after heydamir's textured gradients): dots grow and warm toward the bottom.
 * Touch it and the dots part like grass: pushed by proximity and by the pointer's sweep, then sprung back.
 */
export default function Halftone({ className = "hero-canvas" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stops: [number, [number, number, number]][] = [
      [0, [11, 10, 13]],
      [0.35, [74, 18, 24]],
      [0.6, [190, 34, 44]],
      [0.82, [239, 59, 63]],
      [1, [245, 163, 180]],
    ];
    const col = (t: number) => {
      for (let i = 1; i < stops.length; i++) {
        if (t <= stops[i][0]) {
          const [t0, a] = stops[i - 1];
          const [t1, b] = stops[i];
          const k = (t - t0) / (t1 - t0);
          return a.map((v, j) => Math.round(v + (b[j] - v) * k));
        }
      }
      return stops[stops.length - 1][1];
    };

    // dot grid + per-dot spring state
    let w = 0, h = 0, step = 11, cols = 0, rows = 0;
    let ox = new Float32Array(0), oy = new Float32Array(0), vx = new Float32Array(0), vy = new Float32Array(0);
    let rowColor: string[] = [];
    const layout = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = c.clientWidth;
      h = c.clientHeight;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      c.getContext("2d")!.setTransform(dpr, 0, 0, dpr, 0, 0);
      step = w < 640 ? 9 : 11;
      cols = Math.ceil(w / step);
      rows = Math.ceil(h / step);
      const n = cols * rows;
      ox = new Float32Array(n); oy = new Float32Array(n); vx = new Float32Array(n); vy = new Float32Array(n);
      rowColor = Array.from({ length: rows }, (_, r) => {
        const [R, G, B] = col((r * step + step / 2) / h);
        return `rgb(${R},${G},${B})`;
      });
    };

    // pointer in canvas space, with a decaying sweep velocity
    let px = -1e4, py = -1e4, pvx = 0, pvy = 0, lastT = 0;
    const onMove = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      const nx = e.clientX - r.left, ny = e.clientY - r.top;
      const now = performance.now();
      const dt = Math.max(8, now - lastT);
      if (lastT && px > -1e3) {
        pvx = pvx * 0.5 + ((nx - px) / dt) * 16 * 0.5;
        pvy = pvy * 0.5 + ((ny - py) / dt) * 16 * 0.5;
      }
      px = nx; py = ny; lastT = now;
      wake();
    };
    const onLeave = () => { px = -1e4; py = -1e4; };

    const R = 110, R2 = R * R;
    let raf = 0, running = false, visible = true, start = performance.now();
    const frame = (now: number) => {
      const ctx = c.getContext("2d")!;
      ctx.clearRect(0, 0, w, h);
      const t = (now - start) / 1000;
      pvx *= 0.9; pvy *= 0.9;
      for (let r = 0; r < rows; r++) {
        const y = r * step + step / 2;
        const v = y / h;
        ctx.fillStyle = rowColor[r];
        ctx.beginPath();
        for (let q = 0; q < cols; q++) {
          const i = r * cols + q;
          const x = q * step + step / 2;
          if (!reduce) {
            const dx = x + ox[i] - px, dy = y + oy[i] - py;
            const d2 = dx * dx + dy * dy;
            if (d2 < R2) {
              const d = Math.sqrt(d2) || 1;
              const f = (1 - d / R) ** 2;
              // part away from the pointer (mostly sideways, like blades) + get dragged along the sweep
              vx[i] += (dx / d) * f * 2.6 + pvx * f * 0.35;
              vy[i] += (dy / d) * f * 1.1 + pvy * f * 0.15;
            }
            vx[i] += -ox[i] * 0.07; vy[i] += -oy[i] * 0.07;
            vx[i] *= 0.86; vy[i] *= 0.86;
            ox[i] += vx[i]; oy[i] += vy[i];
          }
          const wave = reduce ? 0 : Math.sin(x * 0.012 + t * 0.6) * 0.06 + Math.sin(x * 0.004 - t * 0.3) * 0.05;
          const k = Math.max(0, Math.min(1, v * 1.15 + wave - 0.08));
          const rad = (step / 2) * Math.pow(k, 1.4) * 0.98;
          if (rad < 0.35) continue;
          const cx = x + ox[i], cy = y + oy[i];
          ctx.moveTo(cx + rad, cy);
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      if (!reduce && visible) raf = requestAnimationFrame(frame);
      else running = false;
    };
    const wake = () => {
      if (running || reduce || !visible) return;
      running = true;
      raf = requestAnimationFrame(frame);
    };

    layout();
    if (reduce) requestAnimationFrame(frame);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      running = false;
      if (visible) { start = performance.now() - 1000; wake(); }
    });
    io.observe(c);
    const onResize = () => { layout(); if (reduce) requestAnimationFrame(frame); };
    window.addEventListener("resize", onResize);
    if (!reduce) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerleave", onLeave);
    }
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
