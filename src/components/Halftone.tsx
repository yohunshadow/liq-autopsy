"use client";
import { useEffect, useRef } from "react";

/** "Red horizon" halftone (after heydamir's textured gradients): dots grow and warm toward the bottom. */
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
    let raf = 0;
    let start = performance.now();
    const draw = (now: number) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = c.clientWidth, h = c.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      const ctx = c.getContext("2d")!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const step = w < 640 ? 9 : 11;
      const t = (now - start) / 1000;
      for (let y = step / 2; y < h; y += step) {
        const v = y / h;
        const [r, g, b] = col(v);
        for (let x = step / 2; x < w; x += step) {
          const wave = reduce ? 0 : Math.sin(x * 0.012 + t * 0.6) * 0.06 + Math.sin(x * 0.004 - t * 0.3) * 0.05;
          const k = Math.max(0, Math.min(1, v * 1.15 + wave - 0.08));
          const rad = (step / 2) * Math.pow(k, 1.4) * 0.98;
          if (rad < 0.35) continue;
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.beginPath();
          ctx.arc(x, y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    let visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible) {
        start = performance.now() - 1000;
        raf = requestAnimationFrame(draw);
      }
    });
    io.observe(c);
    const onResize = () => reduce && requestAnimationFrame(draw);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, []);
  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
