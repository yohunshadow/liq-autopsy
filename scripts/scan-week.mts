// Weekly graveyard scan: every active Phoenix market, last 7 days of fills -> liquidation txs -> wallets -> positions.
// Run: node scripts/scan-week.mts <out.json> (Node 22.18+)   (used by .github/workflows/graveyard.yml every 6 hours)
import { writeFileSync } from "node:fs";
import { closedPositions, phx, liquidationsForMarket, resolveLiquidation, type Graveyard, type LiqEvent, type ResolvedLiq } from "../src/lib/liqscan.ts";

const out = process.argv[2] ?? "graveyard.json";
const now = Date.now();
const since = now - 7 * 86400e3;
const rpc = process.env.SOLANA_RPC_URL || undefined;

const markets = (await phx<{ symbol: string; marketStatus: string }[]>("/view/exchange/markets")).map((m) => m.symbol);
const events: LiqEvent[] = [];
for (const s of markets) {
  try {
    const e = await liquidationsForMarket(s, { sinceMs: since, pages: 250, delayMs: 80 });
    events.push(...e.filter((x) => Date.parse(x.time) >= since));
    if (e.length) console.log(s, e.length);
  } catch (err) {
    console.warn("skip", s, String(err));
  }
}
console.log("liquidation txs", events.length);

const memo = new Map<string, ReturnType<typeof closedPositions>>();
const positionsOf = (w: string) => {
  if (!memo.has(w)) memo.set(w, closedPositions(w, 3));
  return memo.get(w)!;
};
const resolved = new Map<string, ResolvedLiq>();
const resolve = async (e: LiqEvent) => {
  if (resolved.has(e.sig)) return resolved.get(e.sig)!;
  const r = await resolveLiquidation(e, { rpc, positionsOf });
  resolved.set(e.sig, r);
  await new Promise((ok) => setTimeout(ok, 250));
  return r;
};

// the biggest liquidations of the week are where the worst losses are
const biggest = [...events].sort((a, b) => b.notional - a.notional).slice(0, 90);
for (const e of biggest) await resolve(e);
const newest = [...events].sort((a, b) => Date.parse(b.time) - Date.parse(a.time)).slice(0, 16);
for (const e of newest) await resolve(e);

const seen = new Set<string>();
const items = [...resolved.values()]
  .filter((r) => r.positionId && r.netPnl != null && r.netPnl < 0 && (r.closeReason === "liquidated" || r.closeReason === "adl"))
  .sort((a, b) => a.netPnl! - b.netPnl!)
  .filter((r) => (seen.has(r.positionId!) ? false : (seen.add(r.positionId!), true)))
  .slice(0, 20);
const recent = newest.map((e) => resolved.get(e.sig)!).filter((r) => r.wallet);

const g: Graveyard = {
  generatedAt: new Date().toISOString(),
  windowStart: new Date(since).toISOString(),
  markets: markets.length,
  liquidationTxs: events.length,
  resolved: [...resolved.values()].filter((r) => r.wallet).length,
  items,
  recent,
};
writeFileSync(out, JSON.stringify(g, null, 1));
console.log("wrote", out, "items", items.length, "recent", recent.length, "in", Math.round((Date.now() - now) / 1000), "s");
