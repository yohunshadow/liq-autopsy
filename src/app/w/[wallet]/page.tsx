import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import type { Metadata } from "next";
import TopBar from "@/components/TopBar";
import Footer from "@/components/Footer";
import Segment from "@/components/Segment";
import WalletForm from "@/components/WalletForm";
import { getClosedPositions, isWallet, type Position } from "@/lib/phoenix";
import { isDeath } from "@/lib/autopsy";
import { dur, price, short, usd, utc } from "@/lib/format";

export async function generateMetadata({ params }: { params: Promise<{ wallet: string }> }): Promise<Metadata> {
  const { wallet } = await params;
  return { title: `Case files for ${short(wallet)} — Liquidation Autopsy` };
}

export default function WalletPage({ params }: { params: Promise<{ wallet: string }> }) {
  return (
    <main>
      <TopBar />
      <div className="wrap">
        <Suspense fallback={<div className="page-head"><div className="skeleton" /></div>}>
          <CaseFiles params={params} />
        </Suspense>
      </div>
      <Footer />
    </main>
  );
}

function Grave({ p, wallet }: { p: Position; wallet: string }) {
  const net = Number(p.netPnl);
  const dead = isDeath(p);
  return (
    <Link href={`/w/${wallet}/${p.positionId}`} className="grave">
      <span><b>{p.marketSymbol}</b> <span className="muted">{p.side}</span></span>
      <span className={`pill ${dead ? "dead" : ""}`}>{reasonLabel(p.closeReason)}</span>
      <span className="mono hide-sm">{p.closedAt ? utc(p.closedAt) : "—"}</span>
      <span className={`r num ${net < 0 ? "blood" : "alive"}`}>{usd(net, { sign: true })}</span>
    </Link>
  );
}

async function CaseFiles({ params }: { params: Promise<{ wallet: string }> }) {
  const { wallet } = await params;
  await io();
  if (!isWallet(wallet)) {
    return (
      <div className="page-head">
        <h1>That&rsquo;s not a wallet.</h1>
        <p className="muted">Solana addresses are 32 to 44 base58 characters.</p>
        <WalletForm initial={wallet} />
      </div>
    );
  }
  let positions: Position[] = [];
  let failed = "";
  try {
    positions = await getClosedPositions(wallet);
  } catch (e) {
    failed = (e as Error).message;
  }
  if (failed) {
    const notFound = /not found/i.test(failed);
    return (
      <div className="page-head">
        <h1>{notFound ? "No Phoenix history here." : "Phoenix didn’t answer."}</h1>
        <p className="muted">{notFound ? "This wallet has no Phoenix trader account. Try another one." : `The public API returned: ${failed}. Try again in a minute.`}</p>
        <WalletForm initial={wallet} />
      </div>
    );
  }
  const deaths = positions.filter(isDeath);
  const lostToLiq = deaths.reduce((s, p) => s + Number(p.netPnl), 0);
  const weekAgo = Date.now() - 7 * 864e5;
  const byWorst = (a: Position, b: Position) => Number(a.netPnl) - Number(b.netPnl);
  const week = positions.filter((p) => p.closedAt && Date.parse(p.closedAt) >= weekAgo).sort(byWorst).slice(0, 10);
  const all = [...positions].sort(byWorst).slice(0, 10);
  const weekNet = positions.filter((p) => p.closedAt && Date.parse(p.closedAt) >= weekAgo).reduce((s, p) => s + Number(p.netPnl), 0);

  return (
    <>
      <div className="page-head">
        <span className="mono">case files for <a href={`https://solscan.io/account/${wallet}`} target="_blank" rel="noreferrer">{short(wallet)}</a></span>
        <h1>{deaths.length === 0 ? "Clean record. No bodies." : `${deaths.length} ${deaths.length === 1 ? "liquidation" : "liquidations"} on file.`}</h1>
        <div className="stats">
          <div className="stat"><b className="blood num">{usd(lostToLiq)}</b><span>lost to liquidations</span></div>
          <div className="stat"><b className="num">{positions.length}</b><span>closed positions read</span></div>
          <div className="stat"><b className={`num ${weekNet < 0 ? "blood" : "alive"}`}>{usd(weekNet, { sign: true })}</b><span>net, last 7 days</span></div>
        </div>
      </div>

      {deaths.length > 0 && (
        <section style={{ paddingBottom: 48 }}>
          <h2 className="h2s">Pick a body</h2>
          <div className="tags">
            {deaths.map((p, i) => {
              const life = p.closedAt ? Date.parse(p.closedAt) - Date.parse(p.openedAt) : NaN;
              return (
                <Link key={p.positionId} href={`/w/${wallet}/${p.positionId}`} className="tag rise" style={{ ["--i" as string]: i }} data-hot>
                  <div className="row"><span className="sym">{p.marketSymbol} <span className="muted" style={{ fontSize: "1rem" }}>{p.side}</span></span><span className="loss num">{usd(Number(p.netPnl))}</span></div>
                  <div className="row mono"><span>entry {price(Number(p.avgEntryPrice))}</span><span>lived {dur(life)}</span></div>
                  <div className="row mono"><span>{p.closedAt ? utc(p.closedAt) : ""}</span><span className="blood">{reasonLabel(p.closeReason)}</span></div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section style={{ paddingBottom: 64 }}>
        <h2 className="h2s">The graveyard</h2>
        <p className="muted" style={{ marginBottom: 16 }}>Your worst closed trades. Come back every week.</p>
        <Segment
          options={["Last 7 days", "All time"]}
          panels={[
            <div className="graves" key="w">{week.length ? week.map((p) => <Grave key={p.positionId} p={p} wallet={wallet} />) : <p className="empty" style={{ marginTop: 16 }}>No closed trades in the last 7 days.</p>}</div>,
            <div className="graves" key="a">{all.map((p) => <Grave key={p.positionId} p={p} wallet={wallet} />)}</div>,
          ]}
        />
      </section>
    </>
  );
}

function reasonLabel(r?: string | null) {
  const m: Record<string, string> = { stopLoss: "stop loss", adl: "auto-deleveraged", liquidated: "liquidated", reversed: "reversed", closed: "closed" };
  return r ? m[r] ?? r : "closed";
}
