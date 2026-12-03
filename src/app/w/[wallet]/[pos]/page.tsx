import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import type { Metadata } from "next";
import TopBar from "@/components/TopBar";
import Footer from "@/components/Footer";
import ReplayChart from "@/components/ReplayChart";
import ToeTag from "@/components/ToeTag";
import { loadAutopsy, tweetText, verdict } from "@/lib/load";
import { isDeath } from "@/lib/autopsy";
import { dur, pct, price, short, usd, utc } from "@/lib/format";
import { SITE_URL } from "@/lib/demo";

type Params = Promise<{ wallet: string; pos: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { wallet, pos } = await params;
  const img = `/api/card/${wallet}/${pos}`;
  return {
    title: `Autopsy of ${short(wallet)} — Liquidation Autopsy`,
    openGraph: { images: [{ url: img, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", images: [img] },
  };
}

export default function AutopsyPage({ params }: { params: Params }) {
  return (
    <main>
      <TopBar />
      <div className="wrap">
        <Suspense fallback={<div className="page-head"><div className="skeleton" /><div className="skeleton" /></div>}>
          <Body params={params} />
        </Suspense>
      </div>
      <Footer />
    </main>
  );
}

async function Body({ params }: { params: Params }) {
  const { wallet, pos } = await params;
  await io();
  let data;
  try {
    data = await loadAutopsy(wallet, pos);
  } catch (e) {
    return (
      <div className="page-head">
        <h1>Can&rsquo;t find that body.</h1>
        <p className="muted">{(e as Error).message}</p>
        <Link href={`/w/${wallet}`} className="halo small crumb" data-magnet><span className="glow" aria-hidden="true" />Back to case files</Link>
      </div>
    );
  }
  const { pos: p, a, after } = data;
  const kind = a.death.kind;
  const dead = isDeath(p) || kind === "partial";
  const savable = dead && kind !== "adl-profit";
  const status = { liquidated: "liquidated", partial: "partly liquidated", "adl-loss": "auto-deleveraged", "adl-profit": "auto-deleveraged in profit", none: p.closeReason ?? "closed" }[kind];
  const neg = [a.split.price, a.split.funding, a.split.fees].map((v) => Math.max(0, -v));
  const negSum = neg.reduce((s, v) => s + v, 0) || 1;
  const shareUrl = `${SITE_URL}/w/${wallet}/${pos}`;
  const afterHrs = a.after.lastAt ? dur(a.after.lastAt - Date.parse(a.closedAt)) : null;

  return (
    <>
      <div className="page-head">
        <Link href={`/w/${wallet}`} className="halo small ghost crumb" data-magnet style={{ width: "fit-content" }}><span className="glow" aria-hidden="true" />Case files for {short(wallet)}</Link>
        <span className="mono">case {p.positionId}, time of death {utc(a.closedAt)}</span>
        <h1 className="rise">{a.symbol} {a.side}, <span className={savable ? "blood" : ""}>{status}</span></h1>
        <div className="stats rise" style={{ ["--i" as string]: 1 }}>
          <div className="stat"><b className={`num ${a.split.net < 0 ? "blood" : "alive"}`}>{usd(a.split.net, { sign: true })}</b><span>net result</span></div>
          <div className="stat"><b className="num">{dur(a.durationMs)}</b><span>time alive</span></div>
          <div className="stat"><b className="num">{a.liqLeverage ? `${a.liqLeverage.toFixed(1)}x` : "—"}</b><span>effective leverage at open</span></div>
          <div className="stat"><b className="num">{pct(a.roomAtOpen, 2)}</b><span>room to liquidation at open</span></div>
        </div>
        {savable && <p className="verdict rise" style={{ ["--i" as string]: 2 }}>{verdict(a)}</p>}
        {kind === "adl-profit" && (
          <p className="note">You were on the winning side. Phoenix&rsquo;s auto-deleveraging closed this profitable position early to absorb someone else&rsquo;s liquidation, so there is nothing to survive here. The numbers below are what you kept.</p>
        )}
        {kind === "adl-loss" && (
          <p className="note">Auto-deleveraged: the account fell past Phoenix&rsquo;s last-resort threshold, so the position was matched against a profitable trader instead of the order book. The math treats it like a liquidation.</p>
        )}
        {kind === "partial" && (
          <p className="note">A liquidation cut this position, but part of it lived on and closed later. The survival math covers the moment of the liquidation.</p>
        )}
        {a.death.earlierExits > 0 && (
          <p className="note">You closed {fmtQty(a.death.earlierExitSize)} of {fmtQty(a.peakSize)} {a.symbol} by hand before the liquidation ({usd(a.death.earlierRealized, { sign: true })}). Cause of death covers the whole position; the survival math uses the {fmtQty(a.size)} that was liquidated.</p>
        )}
      </div>

      <div className="layout2" style={{ paddingBottom: 24 }}>
        <div className="stack">
          <section className="panel">
            <h2 className="h2s">The replay</h2>
            <p className="muted" style={{ marginBottom: 12 }}>Drag across the chart to scrub. Mark price per {a.path.length > 200 ? "few minutes" : "minute"}, from Phoenix.</p>
            {a.path.length > 1 ? (
              <ReplayChart path={a.path} after={savable ? after : []} entry={a.entry} side={a.side} size={a.size} symbol={a.symbol} />
            ) : (
              <p className="empty">Phoenix has no price series for this position.</p>
            )}
          </section>

          <section className="panel">
            <h2 className="h2s">Cause of death</h2>
            <p className="muted">Where the {usd(a.split.net)} went, straight from Phoenix&rsquo;s ledger.</p>
            <div className="split" aria-hidden="true">
              {neg[0] > 0 && <span className="p" style={{ flex: neg[0] / negSum }} />}
              {neg[1] > 0 && <span className="f" style={{ flex: neg[1] / negSum, animationDelay: "120ms" }} />}
              {neg[2] > 0 && <span className="x" style={{ flex: neg[2] / negSum, animationDelay: "240ms" }} />}
            </div>
            <div className="split-key">
              <div><span className="k" style={{ ["--c" as string]: "var(--blood)" }}>price move</span><b className="num">{usd(a.split.price, { sign: true })}</b><span>{pct(neg[0] / negSum, 0)} of the damage</span></div>
              <div><span className="k" style={{ ["--c" as string]: "var(--ember)" }}>funding</span><b className="num">{usd(a.split.funding, { sign: true })}</b><span>{a.split.funding >= 0 ? "you received this" : `${pct(neg[1] / negSum, 0)} of the damage`}</span></div>
              <div><span className="k" style={{ ["--c" as string]: "var(--blush)" }}>fees</span><b className="num">{usd(a.split.fees, { sign: true })}</b><span>{pct(neg[2] / negSum, 0)} of the damage</span></div>
            </div>
          </section>
        </div>

        <aside className="stack">
          <section className="panel">
            <h2 className="h2s">Toe tag</h2>
            <p className="muted" style={{ marginBottom: 14 }}>Hover it. Share it. Grieve publicly.</p>
            <ToeTag shareUrl={shareUrl} imageUrl={`/api/card/${wallet}/${pos}`} tweet={tweetText(a)}>
              <div style={{ paddingLeft: "6%" }}>
                <div className="mono">liquidation autopsy / {short(wallet)}</div>
              </div>
              <div style={{ paddingLeft: "6%" }}>
                <div className="t1">{a.symbol} {a.side}</div>
                <div className="t2 num">{usd(a.split.net)}</div>
              </div>
              <div style={{ paddingLeft: "6%" }} className="mono">
                {pct(a.moveToDeath)} move, {pct(a.roomAtOpen)} room, lived {dur(a.durationMs)}
              </div>
            </ToeTag>
          </section>
        </aside>
      </div>

      {savable && (
        <section style={{ paddingBlock: 24 }}>
          <h2 className="h2s">What would have saved you</h2>
          <p className="muted" style={{ marginBottom: 16 }}>Same entry, same {fmtQty(a.size)} {a.symbol}. Three ways this trade survives.</p>
          <div className="saves">
            <div className="save red tex-halftone rise">
              <span className="mono" style={{ color: "rgb(244 239 233 / 0.8)" }}>more collateral</span>
              <div>
                <div className="big num">{a.after.extraCollateral != null ? `+${usd(a.after.extraCollateral)}` : "—"}</div>
                <p>{a.after.extraCollateral != null ? <>keeps your liquidation price beyond {price(a.after.worst)}, the worst price {afterHrs ? `in the ${afterHrs} after` : "at the moment of death"}.</> : "Not enough price data to compute."}</p>
              </div>
            </div>
            <div className="save hatch tex-hatch rise" style={{ ["--i" as string]: 1 }}>
              <span className="mono" style={{ color: "rgb(244 239 233 / 0.8)" }}>less leverage</span>
              <div>
                <div className="big num">{a.after.maxLeverage ? `≤ ${a.after.maxLeverage.toFixed(1)}x` : "—"}</div>
                <p>instead of {a.liqLeverage ? `${a.liqLeverage.toFixed(1)}x` : "what you used"}. That leaves {pct(a.after.maxLeverage ? 1 / a.after.maxLeverage : null)} of room, enough for that worst price.</p>
              </div>
            </div>
            <div className="save led tex-led rise" style={{ ["--i" as string]: 2 }}>
              <span className="mono" style={{ color: "rgb(244 239 233 / 0.85)" }}>a stop-loss</span>
              <div>
                <div className="big num">{a.stop ? `at ${price(a.stop.price)}` : "—"}</div>
                <p>{a.stop ? <>loses about {usd(a.stop.loss)} instead of {usd(a.stop.versus)}. You keep {usd(a.stop.saved)}.</> : "No liquidation price on record."}</p>
              </div>
            </div>
          </div>
          {a.after.pnlIfSurvived != null && afterHrs && (
            <p className="verdict" style={{ marginTop: 28, fontSize: "clamp(1.2rem, 2.2vw, 1.6rem)" }}>
              If you had survived: {afterHrs} later {a.symbol} was at {price(a.after.last)}. Your position would be <span className={a.after.pnlIfSurvived >= 0 ? "alive" : "blood"}>{usd(a.after.pnlIfSurvived, { sign: true })}</span>.
            </p>
          )}
        </section>
      )}

      <section style={{ paddingBlock: 24 }}>
        <details className="method">
          <summary>Show the math for this case</summary>
          <div className="inner">
            <p>Size liquidated <code>{fmtQty(a.size)}</code>{a.peakSize !== a.size && <> (peak <code>{fmtQty(a.peakSize)}</code>)</>}, entry <code>{price(a.entry)}</code>, liquidation price at open <code>{price(a.liqAtOpen)}</code>, at death <code>{price(a.liqAtDeath)}</code>, last mark <code>{price(a.deathPrice)}</code>{a.death.fillPrice != null && <>, liquidation fills at <code>{price(a.death.fillPrice)}</code></>}.</p>
            <p>Room at open = |entry − liq| ÷ entry = <code>{pct(a.roomAtOpen, 2)}</code>. Effective leverage ≈ 1 ÷ room = <code>{a.liqLeverage?.toFixed(1) ?? "—"}x</code>.</p>
            <p>Net = price {usd(a.split.price, { sign: true })} + funding {usd(a.split.funding, { sign: true })} + fees {usd(a.split.fees, { sign: true })} = <code>{usd(a.split.net, { sign: true })}</code> (Phoenix&rsquo;s own numbers).</p>
            {savable && a.mmr != null && <p>Maintenance margin for this size = Phoenix&rsquo;s maintenance factor ÷ the tier&rsquo;s max leverage = <code>{pct(a.mmr, 2)}</code> of notional (from <code>/view/exchange/market/{a.symbol}</code>).</p>}
            {savable && <p>Extra collateral = |liq at death − worst price| × size{a.mmr != null ? <> × (1 {a.side === "long" ? "−" : "+"} {pct(a.mmr, 2)})</> : null} = |{price(a.liqAtDeath)} − {price(a.after.worst)}| × {fmtQty(a.size)}{a.mmr != null ? ` × ${(1 - (a.side === "long" ? 1 : -1) * a.mmr).toFixed(4)}` : ""} = <code>{usd(a.after.extraCollateral ?? NaN)}</code>. Solves Phoenix&rsquo;s liquidation estimate for this one position; other open positions on the same account shift it, so read it as an estimate.</p>}
            {savable && a.stop && <p>Stop = midpoint of entry and liq at open = <code>{price(a.stop.price)}</code>. Loss ≈ |entry − stop| × size + 3.5 bps taker fee on both legs − funding received.</p>}
            <p>Data: <code>/v1/users/&#123;wallet&#125;/positions</code>, <code>/positions/&#123;id&#125;/series</code>, <code>/positions/&#123;id&#125;/trades</code>, <code>/candles_v2</code>, <code>/view/exchange/market</code> on perp-api.phoenix.trade. Fetched live, cached for a few minutes.</p>
          </div>
        </details>
      </section>
    </>
  );
}

function fmtQty(v: number) {
  return Number.isFinite(v) ? String(+v.toFixed(6)) : "—";
}
