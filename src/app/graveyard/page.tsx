import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import TopBar from "@/components/TopBar";
import Footer from "@/components/Footer";
import { getGraveyard } from "@/lib/feed";
import { short, usd, utc } from "@/lib/format";

export const metadata: Metadata = {
  title: "This week's graveyard — Liquidation Autopsy",
  description: "The worst liquidations on Phoenix in the last 7 days, each with a full autopsy.",
};

export default function GraveyardPage() {
  return (
    <main>
      <TopBar />
      <div className="wrap">
        <Suspense fallback={<div className="page-head"><div className="skeleton" /></div>}>
          <Body />
        </Suspense>
      </div>
      <Footer />
    </main>
  );
}

async function Body() {
  const g = await getGraveyard();
  if (!g || !g.items.length) {
    return (
      <div className="page-head">
        <h1>The graveyard is being dug.</h1>
        <p className="muted">The weekly scan hasn&rsquo;t published yet. Try a <Link href="/#recent">recent liquidation</Link> instead.</p>
      </div>
    );
  }
  const total = g.items.reduce((s, r) => s + (r.netPnl ?? 0), 0);
  return (
    <>
      <div className="page-head">
        <span className="mono">{utc(g.windowStart).slice(0, 10)} to {utc(g.generatedAt).slice(0, 10)}</span>
        <h1 className="rise">This week&rsquo;s graveyard.</h1>
        <div className="stats rise" style={{ ["--i" as string]: 1 }}>
          <div className="stat"><b className="blood num">{usd(total)}</b><span>lost by the worst {g.items.length}</span></div>
          <div className="stat"><b className="num">{g.liquidationTxs.toLocaleString("en-US")}</b><span>liquidation transactions</span></div>
          <div className="stat"><b className="num">{g.markets}</b><span>markets scanned</span></div>
        </div>
        <p className="method-lede" style={{ marginTop: 20 }}>The worst liquidations on Phoenix in the last 7 days, ranked by net loss. Phoenix has no liquidation leaderboard, so we scan every market&rsquo;s fills and trace the {g.resolved} biggest and newest liquidations to their wallets; smaller ones can be missing. Refreshed every 6 hours, last at {utc(g.generatedAt)}.</p>
      </div>
      <section style={{ paddingBottom: 64 }}>
        <div className="graves">
          {g.items.map((r) => (
            <Link key={r.positionId!} href={`/w/${r.wallet}/${encodeURIComponent(r.positionId!)}`} className="grave">
              <span><b>{r.symbol}</b> <span className="muted">{r.side}</span></span>
              <span className="pill dead">{r.closeReason === "adl" ? "auto-deleveraged" : "liquidated"}</span>
              <span className="mono hide-sm">{utc(r.time)} · {short(r.wallet!)}</span>
              <span className="r num blood">{usd(r.netPnl!)}</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
