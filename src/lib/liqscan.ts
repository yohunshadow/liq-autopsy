/**
 * Finding real liquidations on Phoenix without a global feed.
 * Phoenix's public market fills mark liquidation fills (instructionType LiquidateViaMarketOrder, plus ADL / backstop);
 * the fill has no trader, so we read the transaction from Solana RPC, find the liquidated trader account,
 * ask Phoenix for its authority, then match the closed position. Pure fetch code: no Next.js imports,
 * so the weekly GitHub Action and the site share it.
 */

export const PHOENIX = "https://perp-api.phoenix.trade/v1";
export const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";
const UA = { "user-agent": "liq-autopsy (read-only research tool; github.com/yohunshadow/liq-autopsy)" };

export type Fill = {
  marketSymbol: string;
  baseQty: string;
  quoteQty: string;
  price: string;
  timestamp: string;
  transactionSignature: string;
  instructionType: string;
};

export type LiqEvent = {
  sig: string;
  symbol: string;
  time: string;
  /** base units filled by the liquidation in this transaction */
  qty: number;
  notional: number;
  price: number;
  instruction: string;
};

export type ResolvedLiq = LiqEvent & {
  wallet: string | null;
  positionId: string | null;
  side: "long" | "short" | null;
  netPnl: number | null;
  closeReason: string | null;
};

const LIQ_RE = /liquidat|adl|backstop|deleverag/i;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function phx<T>(path: string, tries = 3): Promise<T> {
  for (let i = 0; ; i++) {
    const res = await fetch(`${PHOENIX}${path}`, { headers: UA });
    if (res.status === 429 && i < tries) {
      await sleep(800 * (i + 1));
      continue;
    }
    if (!res.ok) throw new Error(`Phoenix ${res.status} ${path}`);
    return (await res.json()) as T;
  }
}

/** Liquidation fills for one market, grouped per transaction. Reads at most `pages` pages of 1000 fills. */
export async function liquidationsForMarket(symbol: string, opts: { sinceMs?: number; pages?: number; delayMs?: number } = {}): Promise<LiqEvent[]> {
  const pages = opts.pages ?? 1;
  const fills: Fill[] = [];
  let cursor: string | null = null;
  for (let p = 0; p < pages; p++) {
    const q: string = `/trades/${encodeURIComponent(symbol)}/fills?limit=1000${opts.sinceMs ? `&startTime=${Math.floor(opts.sinceMs)}` : ""}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    const res: { data: Fill[]; hasMore?: boolean; nextCursor?: string | null } = await phx(q);
    fills.push(...res.data.filter((f) => LIQ_RE.test(f.instructionType ?? "")));
    if (!res.hasMore || !res.nextCursor) break;
    cursor = res.nextCursor;
    if (opts.delayMs) await sleep(opts.delayMs);
  }
  return groupFills(fills);
}

export function groupFills(fills: Fill[]): LiqEvent[] {
  const by = new Map<string, LiqEvent>();
  for (const f of fills) {
    const qty = Math.abs(Number(f.baseQty));
    const price = Number(f.price);
    const e = by.get(f.transactionSignature);
    if (e) {
      e.qty += qty;
      e.notional += qty * price;
      e.price = e.notional / e.qty;
    } else {
      by.set(f.transactionSignature, { sig: f.transactionSignature, symbol: f.marketSymbol, time: f.timestamp, qty, notional: qty * price, price, instruction: f.instructionType });
    }
  }
  return [...by.values()].sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
}

type RpcTx = {
  transaction: { message: { accountKeys: string[]; header: { numRequiredSignatures: number }; instructions: { programIdIndex: number; accounts: number[] }[] } };
  meta: { loadedAddresses?: { writable: string[]; readonly: string[] } } | null;
};

async function rpcTx(sig: string, rpc: string): Promise<RpcTx | null> {
  for (let i = 0; i < 4; i++) {
    const res = await fetch(rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: [sig, { encoding: "json", maxSupportedTransactionVersion: 0, commitment: "confirmed" }] }),
    });
    if (res.status === 429) {
      await sleep(1200 * (i + 1));
      continue;
    }
    if (!res.ok) return null;
    const j = (await res.json()) as { result: RpcTx | null };
    return j.result;
  }
  return null;
}

/** Candidate trader accounts: the account listed twice in the biggest instruction first, then other non-signers. */
export function traderCandidates(tx: RpcTx): string[] {
  const m = tx.transaction.message;
  const keys = [...m.accountKeys, ...(tx.meta?.loadedAddresses?.writable ?? []), ...(tx.meta?.loadedAddresses?.readonly ?? [])];
  const signers = new Set(keys.slice(0, m.header.numRequiredSignatures));
  const big = [...m.instructions].sort((a, b) => b.accounts.length - a.accounts.length)[0];
  const out: string[] = [];
  if (big) {
    const count = new Map<number, number>();
    for (const a of big.accounts) count.set(a, (count.get(a) ?? 0) + 1);
    for (const [a, c] of count) if (c > 1 && !signers.has(keys[a])) out.push(keys[a]);
    for (const a of big.accounts) if (!signers.has(keys[a]) && !out.includes(keys[a])) out.push(keys[a]);
  }
  return out;
}

type ClosedPos = { positionId: string; marketSymbol: string; side: "long" | "short"; closedAt: string | null; closeReason: string | null; netPnl: string };

export async function resolveLiquidation(
  e: LiqEvent,
  opts: { rpc?: string; positionsOf?: (wallet: string) => Promise<ClosedPos[]>; maxCandidates?: number } = {},
): Promise<ResolvedLiq> {
  const out: ResolvedLiq = { ...e, wallet: null, positionId: null, side: null, netPnl: null, closeReason: null };
  const tx = await rpcTx(e.sig, opts.rpc ?? DEFAULT_RPC).catch(() => null);
  if (!tx) return out;
  const signer = tx.transaction.message.accountKeys[0];
  for (const key of traderCandidates(tx).slice(0, opts.maxCandidates ?? 5)) {
    const v = await phx<{ authority?: string }>(`/view/trader/${key}`, 1).catch(() => null);
    if (v?.authority && v.authority !== signer) {
      out.wallet = v.authority;
      break;
    }
  }
  if (!out.wallet) return out;
  const positions = await (opts.positionsOf ?? closedPositions)(out.wallet).catch(() => [] as ClosedPos[]);
  const t = Date.parse(e.time);
  const match = positions
    .filter((p) => p.marketSymbol === e.symbol && p.closedAt && Math.abs(Date.parse(p.closedAt) - t) <= 15 * 60e3)
    .sort((a, b) => Math.abs(Date.parse(a.closedAt!) - t) - Math.abs(Date.parse(b.closedAt!) - t))[0];
  if (match) {
    out.positionId = match.positionId;
    out.side = match.side;
    out.netPnl = Number(match.netPnl);
    out.closeReason = match.closeReason;
  }
  return out;
}

export async function closedPositions(wallet: string, pages = 2): Promise<ClosedPos[]> {
  const out: ClosedPos[] = [];
  let cursor: string | null = null;
  for (let p = 0; p < pages; p++) {
    const q: string = `/users/${wallet}/positions?traderPdaIndex=0&status=closed&limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    const res: { data: ClosedPos[]; hasMore?: boolean; nextCursor?: string | null } = await phx(q);
    out.push(...res.data);
    if (!res.hasMore || !res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return out;
}

/** Markets the live feed reads (the busiest perps). The weekly scan reads every active market. */
export const FEED_MARKETS = ["SOL", "BTC", "ETH", "HYPE", "XRP", "DOGE", "SUI", "NVDA", "TSLA", "ZEC"];

export const GRAVEYARD_URL = "https://raw.githubusercontent.com/yohunshadow/liq-autopsy/data/graveyard.json";

export type Graveyard = {
  generatedAt: string;
  windowStart: string;
  markets: number;
  liquidationTxs: number;
  resolved: number;
  items: ResolvedLiq[];
  recent: ResolvedLiq[];
};
