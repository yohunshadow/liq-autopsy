"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type P = { t: number; mark: number; liq: number | null };
type A = { t: number; p: number };

const W = 1000, H = 420, PAD_L = 14, PAD_R = 70, PAD_T = 24, PAD_B = 34;

function fmt(v: number) {
  const a = Math.abs(v);
  return v.toLocaleString("en-US", { maximumFractionDigits: a >= 100 ? 2 : a >= 1 ? 3 : 5, minimumFractionDigits: a >= 1 ? 2 : 4 });
}
function hhmm(t: number) {
  return new Date(t).toISOString().slice(11, 16);
}

export default function ReplayChart({
  path, after, entry, side, size, symbol,
}: { path: P[]; after: A[]; entry: number; side: "long" | "short"; size: number; symbol: string }) {
  const dir = side === "long" ? 1 : -1;
  const t0 = path[0]?.t ?? 0;
  const tDeath = path[path.length - 1]?.t ?? t0;
  const tEnd = Math.max(tDeath, after[after.length - 1]?.t ?? tDeath);
  const deathShare = tEnd > t0 ? (tDeath - t0) / (tEnd - t0) : 1;

  const { x, y, ticks } = useMemo(() => {
    const vals = [entry, ...path.map((p) => p.mark), ...path.flatMap((p) => (p.liq ? [p.liq] : [])), ...after.map((a) => a.p)];
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = (hi - lo) * 0.1 || hi * 0.01;
    lo -= pad; hi += pad;
    const x = (t: number) => PAD_L + ((t - t0) / Math.max(1, tEnd - t0)) * (W - PAD_L - PAD_R);
    const y = (v: number) => PAD_T + (1 - (v - lo) / (hi - lo)) * (H - PAD_T - PAD_B);
    const ticks = Array.from({ length: 4 }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / 4);
    return { x, y, ticks };
  }, [path, after, entry, t0, tEnd]);

  const markD = useMemo(() => path.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.mark).toFixed(1)}`).join(""), [path, x, y]);
  const liqD = useMemo(() => {
    let d = "";
    let prev: number | null = null;
    path.forEach((p, i) => {
      if (p.liq == null) return;
      const X = x(p.t).toFixed(1), Y = y(p.liq).toFixed(1);
      d += prev == null ? `M${X},${Y}` : `L${X},${y(prev).toFixed(1)}L${X},${Y}`;
      prev = p.liq;
      if (i === path.length - 1) d += "";
    });
    return d;
  }, [path, x, y]);
  const afterD = useMemo(() => {
    if (!after.length) return "";
    const last = path[path.length - 1];
    const pts = [{ t: last.t, p: last.mark }, ...after];
    return pts.map((a, i) => `${i ? "L" : "M"}${x(a.t).toFixed(1)},${y(a.p).toFixed(1)}`).join("");
  }, [after, path, x, y]);
  const lastLiq = [...path].reverse().find((p) => p.liq != null)?.liq ?? null;
  const death = path[path.length - 1];

  // progress 0..1 across the full timeline
  const [prog, setProg] = useState(1);
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const reduce = useRef(false);

  const play = useCallback(() => {
    if (reduce.current) { setProg(1); return; }
    cancelAnimationFrame(raf.current);
    setPlaying(true);
    const dur = 4200;
    const s = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - s) / dur);
      const e = 1 - Math.pow(1 - k, 2.2);
      setProg(e);
      if (k < 1) raf.current = requestAnimationFrame(step);
      else setPlaying(false);
    };
    raf.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    reduce.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce.current) return;
    setProg(0);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { play(); io.disconnect(); }
    }, { threshold: 0.4 });
    if (box.current) io.observe(box.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf.current); };
  }, [play]);

  const tNow = t0 + prog * (tEnd - t0);
  const inLife = tNow <= tDeath;
  // current point
  let cur: { t: number; v: number; liq: number | null } = { t: t0, v: path[0]?.mark ?? entry, liq: path[0]?.liq ?? null };
  if (inLife) {
    for (const p of path) { if (p.t <= tNow) cur = { t: p.t, v: p.mark, liq: p.liq ?? cur.liq }; else break; }
  } else {
    cur = { t: death.t, v: death.mark, liq: lastLiq };
    for (const a of after) { if (a.t <= tNow) cur = { t: a.t, v: a.p, liq: null }; else break; }
  }
  const upnl = dir * (cur.v - entry) * size;
  const room = cur.liq != null ? (dir * (cur.v - cur.liq)) / cur.v : null;
  const clipW = PAD_L + prog * (W - PAD_L - PAD_R);

  const scrub = (clientX: number) => {
    const r = box.current?.querySelector("svg")?.getBoundingClientRect();
    if (!r) return;
    const k = Math.max(0, Math.min(1, ((clientX - r.left) / r.width * W - PAD_L) / (W - PAD_L - PAD_R)));
    cancelAnimationFrame(raf.current);
    setPlaying(false);
    setProg(k);
  };

  const zoneY = lastLiq != null ? y(lastLiq) : null;

  return (
    <div className="chart-wrap" ref={box}>
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${symbol} ${side} mark price from open to liquidation and the day after`}
        onPointerMove={(e) => e.pointerType === "mouse" && e.buttons === 0 ? null : scrub(e.clientX)}
        onPointerDown={(e) => scrub(e.clientX)}
        data-hot
      >
        <defs>
          <linearGradient id="zone" x1="0" x2="0" y1={side === "long" ? "0" : "1"} y2={side === "long" ? "1" : "0"}>
            <stop offset="0" stopColor="#ef3b3f" stopOpacity="0.28" />
            <stop offset="1" stopColor="#ef3b3f" stopOpacity="0" />
          </linearGradient>
          <clipPath id="reveal"><rect x="0" y="0" width={clipW} height={H} /></clipPath>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line className="gridl" x1={PAD_L} x2={W - PAD_R} y1={y(v)} y2={y(v)} />
            <text x={W - PAD_R + 8} y={y(v) + 4}>{fmt(v)}</text>
          </g>
        ))}
        {zoneY != null && (
          side === "long"
            ? <rect className="zone" x={PAD_L} y={zoneY} width={W - PAD_L - PAD_R} height={H - PAD_B - zoneY} />
            : <rect className="zone" x={PAD_L} y={PAD_T} width={W - PAD_L - PAD_R} height={zoneY - PAD_T} />
        )}
        <line className="entry" x1={PAD_L} x2={W - PAD_R} y1={y(entry)} y2={y(entry)} />
        <text x={PAD_L + 4} y={y(entry) - 6}>entry {fmt(entry)}</text>
        {liqD && <path className="liq" d={liqD} />}
        {lastLiq != null && <text x={PAD_L + 4} y={y(lastLiq) + (side === "long" ? 16 : -8)} style={{ fill: "var(--blood)" }}>liquidation {fmt(lastLiq)}</text>}
        <g clipPath="url(#reveal)">
          <path className="mark" d={markD} />
          {afterD && <path className="after" d={afterD} />}
        </g>
        {prog >= deathShare - 0.001 && (
          <g>
            <circle className="death-ring" cx={x(death.t)} cy={y(death.mark)} r="7" />
            <circle className="death" cx={x(death.t)} cy={y(death.mark)} r="6" />
            <text x={Math.min(x(death.t) + 10, W - PAD_R - 60)} y={y(death.mark) + (side === "long" ? 22 : -14)} style={{ fill: "var(--blood)" }}>liquidated {hhmm(death.t)}</text>
          </g>
        )}
        <line x1={clipW} x2={clipW} y1={PAD_T} y2={H - PAD_B} stroke="rgb(255 255 255 / 0.18)" />
        <circle className="head" cx={x(cur.t)} cy={y(cur.v)} r="4.5" />
        <text x={PAD_L} y={H - 10}>{hhmm(t0)} UTC</text>
        <text x={W - PAD_R} y={H - 10} textAnchor="end">{hhmm(tEnd)} UTC</text>
      </svg>
      <div className="readout">
        <div className="vals" aria-live="off">
          <div><span>{inLife ? "time" : "afterlife"}</span>{hhmm(cur.t)} UTC</div>
          <div><span>mark</span>{fmt(cur.v)}</div>
          <div><span>{inLife ? "unrealized" : "if alive"}</span><b className={upnl < 0 ? "blood" : "alive"}>{upnl < 0 ? "−" : "+"}${Math.abs(upnl).toFixed(2)}</b></div>
          {inLife && room != null && <div><span>room to liq</span>{(room * 100).toFixed(2)}%</div>}
        </div>
        <button className="halo small" data-magnet onClick={play} type="button" data-on={playing}>
          <span className="glow" aria-hidden="true" />
          {playing ? "Replaying…" : "Replay"}
        </button>
      </div>
      <div className="legend">
        <span><i />mark price</span>
        <span><i className="l" />liquidation price</span>
        <span><i className="e" />entry</span>
        {after.length > 0 && <span><i className="a" />after you were gone</span>}
      </div>
    </div>
  );
}
