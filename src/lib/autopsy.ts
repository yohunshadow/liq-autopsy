import type { Bar, MarketRisk, Position, PositionTrade, Series } from "./phoenix";

export const TAKER_FEE = 0.00035; // Phoenix base taker fee, 3.5 bps (docs.phoenix.trade/phoenix/matching-engine/fees)

/** How the position ended, as far as the autopsy is concerned. */
export type DeathKind =
  | "liquidated" // market or backstop liquidation closed the rest of the position
  | "partial" // a liquidation cut the position, but it lived on and closed later
  | "adl-loss" // auto-deleveraged while underwater (last-resort liquidation)
  | "adl-profit" // auto-deleveraged on the winning side: closed early, not killed
  | "none";

export type Death = {
  kind: DeathKind;
  /** position size right before the first liquidation fill (the part that actually died) */
  sizeAtDeath: number;
  /** size-weighted fill price of the liquidation fills, if Phoenix gave us the trades */
  fillPrice: number | null;
  /** earlier manual reductions before the liquidation */
  earlierExits: number;
  earlierExitSize: number;
  earlierRealized: number;
  /** realized PnL and fees of the liquidation fills only */
  deathRealized: number | null;
  deathFees: number | null;
};

export type Autopsy = {
  symbol: string;
  side: "long" | "short";
  /** size the survival math uses: the size that was liquidated */
  size: number;
  peakSize: number;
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
  /** adverse move from entry to the liquidation mark */
  moveToDeath: number;
  split: Split;
  death: Death;
  /** maintenance margin as a fraction of notional for this size (null if market params unknown) */
  mmr: number | null;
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
    /** what the liquidated size would be worth at the end of the window, price move only */
    pnlIfSurvived: number | null;
  };
  stop: { price: number; loss: number; saved: number; versus: number } | null;
};

export type Split = { price: number; funding: number; fees: number; net: number; residual: number };

const n = (s: string | number | null | undefined) => (s == null || s === "" ? NaN : Number(s));
const dirOf = (side: "long" | "short") => (side === "long" ? 1 : -1);

/** Phoenix's own ledger: net = realized (price) + funding (positive = received) − fees. */
export function lossSplit(pos: Pick<Position, "realizedPnl" | "fundingPayment" | "fees" | "netPnl">): Split {
  const price = n(pos.realizedPnl);
  const funding = n(pos.fundingPayment);
  const fees = -Math.abs(n(pos.fees));
  const net = n(pos.netPnl);
  return { price, funding, fees, net, residual: net - (price + funding + fees) };
}

/**
 * Maintenance margin as a fraction of notional for a position of `size` base units.
 * Phoenix: initial margin = notional ÷ max leverage of the size tier; maintenance = initial × maintenance factor.
 */
export function maintenanceRate(risk: MarketRisk | null | undefined, size: number): number | null {
  if (!risk || !risk.tiers.length || !Number.isFinite(size)) return null;
  const lots = Math.abs(size) * 10 ** risk.baseLotsDecimals;
  const tier = risk.tiers.find((t) => lots <= t.maxSizeBaseLots) ?? risk.tiers[risk.tiers.length - 1];
  if (!(tier.maxLeverage > 0)) return null;
  return risk.maintenanceFactor / tier.maxLeverage;
}

/**
 * Collateral needed to push the liquidation price from `liq` to just past `worst`.
 * Single-position solve of Phoenix's estimate: C + q(P − entry) = mmr·|q|·P.
 * Long: dP/dC = −1 / (q(1 − mmr)); short: dP/dC = 1 / (q(1 + mmr)). So ΔC = Δ · q · (1 − dir·mmr).
 * With mmr unknown this falls back to the plain linear Δ · q.
 */
export function extraCollateralNeeded(side: "long" | "short", liq: number, worst: number, size: number, mmr: number | null): number {
  const dir = dirOf(side);
  const gap = Math.max(0, dir * (liq - worst));
  return gap * Math.abs(size) * (1 - dir * (mmr ?? 0));
}

/** Highest effective leverage (1 ÷ room to liquidation) whose room covers the worst price. */
export function maxSurvivableLeverage(side: "long" | "short", entry: number, worst: number): number | null {
  const room = (dirOf(side) * (entry - worst)) / entry;
  return room > 0 ? 1 / room : null;
}

/** A stop halfway between entry and the liquidation price at open, with taker fees on both legs. */
export function stopLoss(entry: number, liqAtOpen: number, size: number, fundingReceived = 0) {
  const price = (entry + liqAtOpen) / 2;
  const loss = Math.abs(entry - price) * size + TAKER_FEE * size * (entry + price) - fundingReceived;
  return { price, loss };
}

const DEATH_RE = /liquidat|adl|backstop|deleverag/i;
export const isDeathTrade = (t: Pick<PositionTrade, "tradeType" | "instructionType">) =>
  DEATH_RE.test(t.tradeType ?? "") || DEATH_RE.test(t.instructionType ?? "");

/** Works out which part of the position died, from Phoenix's per-position trades (oldest first or any order). */
export function readDeath(pos: Position, trades: PositionTrade[] | null): Death {
  const peak = n(pos.peakSize) || n(pos.entrySize);
  const net = n(pos.netPnl);
  const base: Death = { kind: "none", sizeAtDeath: peak, fillPrice: null, earlierExits: 0, earlierExitSize: 0, earlierRealized: 0, deathRealized: null, deathFees: null };
  const sorted = [...(trades ?? [])].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  const deaths = sorted.filter(isDeathTrade);
  const reason = pos.closeReason ?? "";

  if (deaths.length) {
    const first = deaths[0];
    const firstIdx = sorted.indexOf(first);
    const before = sorted.slice(0, firstIdx).filter((t) => t.action === "close" || t.action === "reduce" || n(t.realizedPnl) !== 0);
    const qty = deaths.reduce((s, t) => s + Math.abs(n(t.size)), 0);
    const last = deaths[deaths.length - 1];
    base.sizeAtDeath = Math.abs(n(first.sizeAfter)) + Math.abs(n(first.size));
    base.fillPrice = qty > 0 ? deaths.reduce((s, t) => s + Math.abs(n(t.size)) * n(t.price), 0) / qty : null;
    base.earlierExits = before.length;
    base.earlierExitSize = before.reduce((s, t) => s + Math.abs(n(t.size)), 0);
    base.earlierRealized = before.reduce((s, t) => s + n(t.realizedPnl), 0);
    base.deathRealized = deaths.reduce((s, t) => s + n(t.realizedPnl), 0);
    base.deathFees = deaths.reduce((s, t) => s + Math.abs(n(t.fees)), 0);
    if (reason === "adl") base.kind = net > 0 ? "adl-profit" : "adl-loss";
    else if (Math.abs(n(last.sizeAfter)) > 0 && reason !== "liquidated") base.kind = "partial";
    else base.kind = "liquidated";
    return base;
  }
  if (reason === "adl") base.kind = net > 0 ? "adl-profit" : "adl-loss";
  else if (reason === "liquidated") base.kind = "liquidated";
  return base;
}

export function buildAutopsy(
  pos: Position,
  series: Series | null,
  barsAfter: Bar[],
  now = Date.now(),
  opts: { trades?: PositionTrade[] | null; risk?: MarketRisk | null } = {},
): Autopsy {
  const side = pos.side;
  const dir = dirOf(side);
  const peakSize = n(pos.peakSize) || n(pos.entrySize);
  const death = readDeath(pos, opts.trades ?? null);
  const size = death.sizeAtDeath || peakSize;
  const entry = n(pos.avgEntryPrice);
  const exit = n(pos.avgExitPrice);
  const openedMs = Date.parse(pos.openedAt);
  const closedMs = pos.closedAt ? Date.parse(pos.closedAt) : now;

  const pts = (series?.points ?? [])
    .map((p) => ({ t: Date.parse(p.timestamp), mark: n(p.markPrice), liq: p.liquidationPrice == null ? null : n(p.liquidationPrice) }))
    .filter((p) => Number.isFinite(p.mark));
  const deathPrice = pts.length ? pts[pts.length - 1].mark : death.fillPrice ?? exit;
  const liqs = pts.filter((p) => p.liq != null && Number.isFinite(p.liq) && p.liq! > 0);
  const liqAtOpen = liqs.length ? liqs[0].liq! : null;
  const liqAtDeath = liqs.length ? liqs[liqs.length - 1].liq! : null;
  const roomAtOpen = liqAtOpen != null ? Math.max(0, (dir * (entry - liqAtOpen)) / entry) : null;

  const split = lossSplit(pos);
  const mmr = maintenanceRate(opts.risk, size);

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
  // the mark that killed you counts as part of the worst path too
  if (Number.isFinite(deathPrice) && (worst == null || dir * (deathPrice - worst) < 0)) {
    worst = deathPrice;
    worstAt = closedMs;
  }

  const survivable = death.kind !== "adl-profit";
  let extraCollateral: number | null = null;
  let maxLeverage: number | null = null;
  if (survivable && worst != null && liqAtDeath != null) {
    extraCollateral = extraCollateralNeeded(side, liqAtDeath, worst, size, mmr);
    maxLeverage = maxSurvivableLeverage(side, entry, worst);
  }
  const pnlIfSurvived = survivable && last != null ? dir * (last - entry) * size : null;

  let stop: Autopsy["stop"] = null;
  if (survivable && liqAtOpen != null) {
    const s = stopLoss(entry, liqAtOpen, size, death.earlierExits ? 0 : split.funding);
    // compare with the loss of the part that died; with earlier exits only the liquidation fills count
    const versus = death.earlierExits && death.deathRealized != null ? -(death.deathRealized - (death.deathFees ?? 0)) : -split.net;
    stop = { price: s.price, loss: s.loss, saved: Math.max(0, versus - s.loss), versus };
  }

  return {
    symbol: pos.marketSymbol,
    side,
    size,
    peakSize,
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
    split,
    death,
    mmr,
    path: pts.map((p) => ({ t: p.t, mark: p.mark, liq: p.liq })),
    after: { windowMs, worst, worstAt, last, lastAt, extraCollateral, maxLeverage, pnlIfSurvived },
    stop,
  };
}

export const isDeath = (p: Pick<Position, "closeReason">) => p.closeReason === "liquidated" || p.closeReason === "adl";
