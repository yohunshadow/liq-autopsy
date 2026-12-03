"use client";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Glow segment (guanmo "08 Glow Segment"): a comet-rimmed thumb springs between options. */
export default function Segment({ options, panels }: { options: string[]; panels: ReactNode[] }) {
  const [i, setI] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [thumb, setThumb] = useState({ x: 0, w: 0 });
  useLayoutEffect(() => {
    const b = refs.current[i];
    if (b) setThumb({ x: b.offsetLeft, w: b.offsetWidth });
  }, [i]);
  return (
    <div>
      <div className="segment" role="group" aria-label="Range">
        <span className="thumb" style={{ transform: `translateX(${thumb.x}px)`, width: thumb.w }} aria-hidden="true" />
        {options.map((o, k) => (
          <button key={o} ref={(el) => { refs.current[k] = el; }} aria-pressed={i === k} onClick={() => setI(k)} type="button">{o}</button>
        ))}
      </div>
      {panels[i]}
    </div>
  );
}
