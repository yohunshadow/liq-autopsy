import Link from "next/link";
import { getRecentLiquidations } from "@/lib/feed";
import { price, short, usd, utc } from "@/lib/format";

const SOURCE = {
  live: "Live from Phoenix: the newest liquidation fills on the busiest markets, traced to the wallet that was liquidated.",
  snapshot: "From the latest weekly scan of Phoenix liquidation fills (the live read was unavailable just now).",
  curated: "Phoenix has no public liquidation feed and our live read failed, so these are hand-picked real cases.",
};

/** Recent real liquidations, each linking to its autopsy. Reuses the toe-tag cards from the case files page. */
export default async function LiqFeed() {
  const feed = await getRecentLiquidations(6);
  return (
    <>
      <p className="method-lede" style={{ marginTop: 14 }}>{SOURCE[feed.source]}</p>
      <div className="tags" style={{ marginTop: 28 }}>
        {feed.items.map((r, i) => (
          <Link key={(r.sig || r.positionId) ?? i} href={r.href} className="tag rise" style={{ ["--i" as string]: i }} data-hot>
            <div className="row">
              <span className="sym">{r.symbol} <span className="muted" style={{ fontSize: "1rem" }}>{r.side ?? ""}</span></span>
              {r.netPnl != null ? <span className="loss num">{usd(r.netPnl)}</span> : <span className="num muted">{r.notional ? `${usd(r.notional)} notional` : ""}</span>}
            </div>
            <div className="row mono"><span>{r.qty ? `${+r.qty.toFixed(4)} at ${price(r.price)}` : "real case"}</span><span>{r.wallet ? short(r.wallet) : ""}</span></div>
            <div className="row mono"><span>{r.time ? utc(r.time) : ""}</span><span className="blood">{r.positionId ? "open autopsy" : "open case files"}</span></div>
          </Link>
        ))}
      </div>
    </>
  );
}
