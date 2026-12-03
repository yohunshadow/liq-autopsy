import { cacheLife } from "next/cache";

const API = "https://perp-api.phoenix.trade/v1";

export type Position = {
  positionId: string;
  userPubkey: string;
  traderPdaIndex: number;
  subaccountIndex: number;
  marketSymbol: string;
  side: "long" | "short";
  status: "open" | "closed";
  openedAt: string;
  closedAt: string | null;
  closeReason: string | null;
  entrySize: string;
  avgEntryPrice: string;
  exitSize: string;
  avgExitPrice: string | null;
  peakSize: string;
  realizedPnl: string;
  fundingPayment: string;
  fees: string;
  netPnl: string;
};

export type SeriesPoint = {
  timestamp: string;
  size: string;
  avgEntryPrice: string;
  markPrice: string;
  unrealizedPnl: string;
  liquidationPrice: string | null;
};

export type Series = { positionId: string; resolution: string; points: SeriesPoint[] };

export type PositionTrade = {
  timestamp: string;
  instructionType: string;
  action: string;
  tradeType: string;
  size: string;
  price: string;
  realizedPnl: string;
  fees: string;
  sizeAfter: string;
  funding?: string;
};

/** Market risk params from /view/exchange/market/{symbol}, reduced to what the margin math needs. */
export type MarketRisk = { baseLotsDecimals: number; maintenanceFactor: number; tiers: { maxLeverage: number; maxSizeBaseLots: number }[] };

export type Bar = { time: number; open: number; high: number; low: number; close: number; markHigh?: number; markLow?: number; markClose?: number };

export class PhoenixError extends Error {
  constructor(message: string, public status = 500) {
    super(message);
  }
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { "user-agent": "liq-autopsy (read-only research tool)" },
  });
  const text = await res.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new PhoenixError(`Phoenix API returned non-JSON (${res.status})`, res.status);
  }
  if (!res.ok || (body && typeof body === "object" && "error" in body)) {
    const msg = (body as { error?: string })?.error ?? `HTTP ${res.status}`;
    throw new PhoenixError(msg, res.status === 200 ? 404 : res.status);
  }
  return body as T;
}

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export function isWallet(s: string) {
  return BASE58.test(s);
}

/** All closed positions for a wallet (trader PDA 0, every subaccount), newest first. */
export async function getClosedPositions(wallet: string): Promise<Position[]> {
  "use cache";
  cacheLife("minutes");
  const out: Position[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 6; page++) {
    const q: string = `/users/${wallet}/positions?traderPdaIndex=0&status=closed&limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    const res: { data: Position[]; hasMore?: boolean; nextCursor?: string | null } = await get(q);
    out.push(...res.data);
    if (!res.hasMore || !res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return out;
}

export async function getSeries(wallet: string, positionId: string): Promise<Series> {
  "use cache";
  cacheLife("hours");
  return get<Series>(`/users/${wallet}/positions/${encodeURIComponent(positionId)}/series?traderPdaIndex=0`);
}

/** Mark-price candles after the liquidation (for the "what happened next" window). */
export async function getBarsAfter(symbol: string, fromMs: number, toMs: number): Promise<Bar[]> {
  "use cache";
  cacheLife("minutes");
  const span = toMs - fromMs;
  const tf = span <= 6 * 3600e3 ? "1m" : "5m";
  const res = await get<{ bars: Bar[] }>(
    `/candles_v2/${encodeURIComponent(symbol)}?timeframe=${tf}&from=${Math.floor(fromMs)}&to=${Math.floor(toMs)}&limit=1000`,
  );
  return res.bars ?? [];
}

/** Every fill of one position (opens, manual exits, liquidation fills). */
export async function getPositionTrades(wallet: string, positionId: string): Promise<PositionTrade[]> {
  "use cache";
  cacheLife("hours");
  const res = await get<{ data: PositionTrade[] }>(`/users/${wallet}/positions/${encodeURIComponent(positionId)}/trades?traderPdaIndex=0`);
  return res.data ?? [];
}

/** Leverage tiers and the maintenance factor for a market. */
export async function getMarketRisk(symbol: string): Promise<MarketRisk> {
  "use cache";
  cacheLife("hours");
  const m = await get<{ baseLotsDecimals: number; riskFactors: { maintenance: number }; leverageTiers: { maxLeverage: number; maxSizeBaseLots: number }[] }>(
    `/view/exchange/market/${encodeURIComponent(symbol)}`,
  );
  return {
    baseLotsDecimals: m.baseLotsDecimals,
    maintenanceFactor: m.riskFactors.maintenance / 100,
    tiers: m.leverageTiers.map((t) => ({ maxLeverage: t.maxLeverage, maxSizeBaseLots: t.maxSizeBaseLots })),
  };
}
