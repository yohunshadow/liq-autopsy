import { cacheLife } from "next/cache";
import { DEMO_CASES } from "./demo";
import { FEED_MARKETS, GRAVEYARD_URL, liquidationsForMarket, resolveLiquidation, type Graveyard, type ResolvedLiq } from "./liqscan";
import { getClosedPositions } from "./phoenix";

export type FeedItem = ResolvedLiq & { href: string };
export type Feed = { items: FeedItem[]; source: "live" | "snapshot" | "curated"; at: string };

const href = (r: ResolvedLiq) => (r.positionId ? `/w/${r.wallet}/${encodeURIComponent(r.positionId)}` : `/w/${r.wallet}`);

/** The weekly snapshot written by the GitHub Action (data branch), or null. */
export async function getGraveyard(): Promise<Graveyard | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 86400 });
  try {
    const res = await fetch(GRAVEYARD_URL);
    if (!res.ok) return null;
    return (await res.json()) as Graveyard;
  } catch {
    return null;
  }
}

/**
 * Recent liquidations: newest liquidation fills on the busiest Phoenix markets, resolved to wallet + position.
 * Phoenix has no global liquidation endpoint, so this is a best effort; it falls back to the weekly snapshot,
 * then to the curated demo cases, and the UI says which one it is showing.
 */
export async function getRecentLiquidations(limit = 6): Promise<Feed> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 3600 });
  const at = new Date().toISOString();
  try {
    const events = (await Promise.all(FEED_MARKETS.map((s) => liquidationsForMarket(s).catch(() => []))))
      .flat()
      .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
    const items: FeedItem[] = [];
    const seen = new Set<string>();
    const deadline = Date.now() + 20_000; // never hold a render hostage to the public RPC
    const queue = events.slice(0, limit * 3);
    while (queue.length && items.length < limit && Date.now() < deadline) {
      const batch = queue.splice(0, 3);
      const got = await Promise.all(
        batch.map((e) => resolveLiquidation(e, { rpc: process.env.SOLANA_RPC_URL || undefined, positionsOf: (w) => getClosedPositions(w), maxCandidates: 4 }).catch(() => null)),
      );
      for (const r of got) {
        if (!r?.wallet || items.length >= limit) continue;
        const k = r.positionId ?? `${r.wallet}:${r.symbol}`;
        if (seen.has(k)) continue;
        seen.add(k);
        items.push({ ...r, href: href(r) });
      }
    }
    if (items.length >= 3) return { items, source: "live", at };
  } catch {
    /* fall through */
  }
  const g = await getGraveyard();
  if (g?.recent?.length) return { items: g.recent.slice(0, limit).map((r) => ({ ...r, href: href(r) })), source: "snapshot", at: g.generatedAt };
  return {
    source: "curated",
    at,
    items: DEMO_CASES.map((c) => ({
      sig: "", symbol: c.label.split(" ")[0], time: "", qty: 0, notional: 0, price: 0, instruction: "LiquidateViaMarketOrder",
      wallet: c.wallet, positionId: c.pos, side: c.label.includes("short") ? "short" : "long", netPnl: c.net, closeReason: "liquidated",
      href: `/w/${c.wallet}/${c.pos}`,
    })),
  };
}
