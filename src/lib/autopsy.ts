import type { Bar, Position, Series } from "./phoenix";

export const TAKER_FEE = 0.00035; // Phoenix base taker fee, 3.5 bps (docs.phoenix.trade/phoenix/matching-engine/fees)

export type Autopsy = {
  symbol: string;
  side: "long" | "short";
  size: number;
  entry: number;
  exit: number;
  /** last mark price Phoenix recorded for the position (the moment of liquidation) */
  deathPrice: number;
  openedAt: string;
  closedAt: string;
  durationMs: number;
  liqAtOpen: number | null;
  liqAtDeath: number | null;
  /** fraction the price could move against you at open before liquidation */
  roomAtOpen: number | null;
  /** ≈ 1 / roomAtOpen : how leveraged the position effectively was */
  liqLeverage: number | null;
  /** adverse move from entry to the liquidation fill */
  moveToDeath: number;
  split: { price: number; funding: number; fees: number; net: number };
  path: { t: number; mark: number; liq: number | null }[];
  after: {
    windowMs: number;
    worst: number | null;
    worstAt: number | null;
    last: number | null;
    lastAt: number | null;
    /** extra collateral (USDC) that would have kept the liquidation price beyond the worst price */
    extraCollateral: number | null;
    /** max effective leverage (≈ 1/room) that survives the worst price */
    maxLeverage: number | null;
    /** what the position would be worth at the end of the window, price move only */
    pnlIfSurvived: number | null;
  };
  stop: { price: number; loss: number; saved: number } | null;
};

const n = (s: string | null | undefined) => (s == null ? NaN : Number(s));

export function buildAutopsy(pos: Position, series: Series | null, barsAfter: Bar[], now = Date.now()): Autopsy {
  const side = pos.side;
  const dir = side === "long" ? 1 : -1;
  const size = n(pos.peakSize) || n(pos.entrySize);
  const entry = n(pos.avgEntryPrice);
  const exit = n(pos.avgExitPrice);
  const openedMs = Date.parse(pos.openedAt);
  const closedMs = pos.closedAt ? Date.parse(pos.closedAt) : now;

  const pts = (series?.points ?? [])
    .map((p) => ({ t: Date.parse(p.timestamp), mark: n(p.markPrice), liq: p.liquidationPrice == null ? null : n(p.liquidationPrice) }))
    .filter((p) => Number.isFinite(p.mark));
  const deathPrice = pts.length ? pts[pts.length - 1].mark : exit;
  const liqs = pts.filter((p) => p.liq != null && Number.isFinite(p.liq) && p.liq! > 0);
  const liqAtOpen = liqs.length ? liqs[0].liq! : null;
  const liqAtDeath = liqs.length ? liqs[liqs.length - 1].liq! : null;
  const roomAtOpen = liqAtOpen != null ? Math.max(0, (dir * (entry - liqAtOpen)) / entry) : null;

  const price = n(pos.realizedPnl);
  const funding = n(pos.fundingPayment); // positive = received
  const fees = -Math.abs(n(pos.fees));
  const net = n(pos.netPnl);

  // what happened after: worst adverse price and last price in the window
  const windowMs = Math.min(24 * 3600e3, Math.max(0, now - closedMs));
  let worst: number | null = null;
  let worstAt: number | null = null;
  let last: number | null = null;
  let lastAt: number | null = null;
  for (const b of barsAfter) {
    if (b.time < closedMs || b.time > closedMs + windowMs) continue;
    const lo = b.markLow ?? b.low;
    const hi = b.markHigh ?? b.high;
    const adverse = side === "long" ? lo : hi;
    if (worst == null || dir * (adverse - worst) < 0) {
      worst = adverse;
      worstAt = b.time;
    }
    last = b.markClose ?? b.close;
    lastAt = b.time;
  }
  // the fill that killed you counts as part of the worst path too
  if (Number.isFinite(deathPrice) && (worst == null || dir * (deathPrice - worst) < 0)) {
    worst = deathPrice;
    worstAt = closedMs;
  }

  let extraCollateral: number | null = null;
  let maxLeverage: number | null = null;
  if (worst != null && liqAtDeath != null) {
    // Linear model: each extra 1 USDC of collateral moves the liquidation price by 1/size.
    extraCollateral = Math.max(0, dir * (liqAtDeath - worst)) * size;
    const roomNeeded = (dir * (entry - worst)) / entry;
    maxLeverage = roomNeeded > 0 ? 1 / roomNeeded : null;
  }
  const pnlIfSurvived = last != null ? dir * (last - entry) * size : null;

  let stop: Autopsy["stop"] = null;
  if (liqAtOpen != null) {
    // a stop placed halfway between entry and the liquidation price at open
    const stopPrice = (entry + liqAtOpen) / 2;
    // price loss + estimated taker fees on entry and exit − funding actually received
    const loss = Math.abs(entry - stopPrice) * size + TAKER_FEE * size * (entry + stopPrice) - funding;
    const actualLoss = -net;
    stop = { price: stopPrice, loss, saved: Math.max(0, actualLoss - loss) };
  }

  return {
    symbol: pos.marketSymbol,
    side,
    size,
    entry,
    exit,
    openedAt: pos.openedAt,
    closedAt: pos.closedAt ?? new Date(now).toISOString(),
    durationMs: closedMs - openedMs,
    liqAtOpen,
    liqAtDeath,
    roomAtOpen,
    liqLeverage: roomAtOpen && roomAtOpen > 0 ? 1 / roomAtOpen : null,
    deathPrice,
    moveToDeath: Number.isFinite(deathPrice) ? (dir * (entry - deathPrice)) / entry : NaN,
    split: { price, funding, fees, net },
    path: pts.map((p) => ({ t: p.t, mark: p.mark, liq: p.liq })),
    after: { windowMs, worst, worstAt, last, lastAt, extraCollateral, maxLeverage, pnlIfSurvived },
    stop,
  };
}

export const isDeath = (p: Position) => p.closeReason === "liquidated" || p.closeReason === "adl";
