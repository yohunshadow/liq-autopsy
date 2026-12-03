"use client";
import { useEffect, useRef } from "react";

const HOT = "a, button, [role=button], summary, [data-hot], label[for]";

/** Bracket cursor + magnetic controls + click bursts (after guanmo_ai's "Halo" controls). */
export default function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const root = document.documentElement;

    // click burst works for touch too, unless reduced motion
    const burst = (x: number, y: number) => {
      if (reduce) return;
      const b = document.createElement("span");
      b.className = "burst";
      b.style.left = `${x}px`;
      b.style.top = `${y}px`;
      document.body.appendChild(b);
      setTimeout(() => b.remove(), 600);
    };
    const onClick = (e: MouseEvent) => {
      const t = (e.target as Element | null)?.closest?.(HOT);
      if (t) burst(e.clientX, e.clientY);
    };
    window.addEventListener("click", onClick);

    if (!fine || reduce) {
      return () => window.removeEventListener("click", onClick);
    }
    root.classList.add("has-cursor");
    let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y;
    let raf = 0;
    let magnet: HTMLElement | null = null;

    const loop = () => {
      rx += (x - rx) * 0.18;
      ry += (y - ry) * 0.18;
      if (dot.current) dot.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (ring.current) ring.current.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onMove = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      const el = e.target as Element | null;
      const hot = el?.closest?.(HOT) as HTMLElement | null;
      const typing = el?.closest?.("input, textarea");
      if (ring.current) {
        ring.current.dataset.hot = String(!!hot);
        ring.current.dataset.hide = String(!!typing);
      }
      if (dot.current) dot.current.style.opacity = typing ? "0" : "1";
      // magnetic pull on [data-magnet]
      const m = el?.closest?.("[data-magnet]") as HTMLElement | null;
      if (magnet && magnet !== m) {
        magnet.style.setProperty("--mx", "0px");
        magnet.style.setProperty("--my", "0px");
      }
      magnet = m;
      if (m) {
        const r = m.getBoundingClientRect();
        const dx = (x - (r.left + r.width / 2)) * 0.18;
        const dy = (y - (r.top + r.height / 2)) * 0.28;
        m.style.setProperty("--mx", `${dx.toFixed(1)}px`);
        m.style.setProperty("--my", `${dy.toFixed(1)}px`);
      }
    };
    const onDown = () => ring.current && (ring.current.dataset.down = "true");
    const onUp = () => ring.current && (ring.current.dataset.down = "false");
    const onLeave = () => ring.current && (ring.current.dataset.hide = "true");
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    document.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      root.classList.remove("has-cursor");
      window.removeEventListener("click", onClick);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <>
      <div ref={ring} className="cur-ring" aria-hidden="true" data-hide="true">
        <b />
        <span className="fr"><i /><i /><i /><i /></span>
      </div>
      <div ref={dot} className="cur-dot" aria-hidden="true" style={{ opacity: 0 }} />
    </>
  );
}
