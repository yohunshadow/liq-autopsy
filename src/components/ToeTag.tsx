"use client";
import { useRef, useState, type ReactNode } from "react";

/** Foil toe tag share card (BenjaminUIX / holo.spot foil, ember-plum palette). Tilts and shifts foil with the pointer. */
export default function ToeTag({ children, shareUrl, imageUrl, tweet }: { children: ReactNode; shareUrl: string; imageUrl: string; tweet: string }) {
  const card = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const move = (e: React.PointerEvent) => {
    const el = card.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--ry", `${((px - 0.5) * 16).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${((0.5 - py) * 12).toFixed(2)}deg`);
    el.style.setProperty("--px", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--py", `${(py * 100).toFixed(1)}%`);
  };
  const leave = () => {
    const el = card.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };
  return (
    <div>
      <div className="toe" onPointerMove={move} onPointerLeave={leave}>
        <div className="toe-card" ref={card} data-hot>
          <div className="toe-dots" />
          <div className="toe-foil" />
          <div className="toe-scrim" />
          <span className="toe-hole" />
          <div className="toe-body">{children}</div>
        </div>
      </div>
      <div className="share-row">
        <button
          className="halo small"
          data-magnet
          type="button"
          onClick={async () => {
            try { await navigator.clipboard.writeText(shareUrl); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* ignore */ }
          }}
        >
          <span className="glow" aria-hidden="true" />{copied ? "Copied" : "Copy link"}
        </button>
        <a className="halo small" data-magnet href={`https://x.com/intent/post?text=${encodeURIComponent(tweet)}&url=${encodeURIComponent(shareUrl)}`} target="_blank" rel="noreferrer">
          <span className="glow" aria-hidden="true" />Share on X
        </a>
        <a className="halo small ghost" data-magnet href={imageUrl} download>
          <span className="glow" aria-hidden="true" />Download card
        </a>
      </div>
    </div>
  );
}
