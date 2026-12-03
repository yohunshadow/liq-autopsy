import Link from "next/link";
import Halftone from "@/components/Halftone";
import Aura from "@/components/Aura";
import WalletForm from "@/components/WalletForm";
import TopBar from "@/components/TopBar";
import Footer from "@/components/Footer";
import { DEMO_CASES } from "@/lib/demo";
import { Suspense } from "react";
import LiqFeed from "@/components/LiqFeed";

export default function Home() {
  return (
    <main>
      <section className="hero">
        <Halftone />
        <Aura />
        <TopBar />
        <div className="wrap hero-body">
          <h1 className="rise">What actually <span className="strike">killed</span> your trade?</h1>
          <p className="lede rise" style={{ ["--i" as string]: 1 }}>Paste a Phoenix wallet. Get the liquidation autopsy in seconds.</p>
          <div className="rise" style={{ ["--i" as string]: 2 }}><WalletForm /></div>
          <div className="cases rise" style={{ ["--i" as string]: 3 }}>
            <span className="mono">or open a real case</span>
            {DEMO_CASES.map((c) => (
              <Link key={c.pos} href={`/w/${c.wallet}/${c.pos}`} className="halo small" data-magnet>
                <span className="glow" aria-hidden="true" />{c.label} <span className="blood">{c.loss}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="band" id="recent">
        <div className="wrap">
          <h2>Fresh bodies.</h2>
          <Suspense fallback={<div className="tags" style={{ marginTop: 28 }}><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div>}>
            <LiqFeed />
          </Suspense>
          <div className="cases" style={{ marginTop: 24 }}>
            <Link href="/graveyard" className="halo small" data-magnet><span className="glow" aria-hidden="true" />This week&rsquo;s graveyard</Link>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <h2>Phoenix tells you that you died. We tell you why.</h2>
          <div className="grid3">
            <div className="exhibit">
              <div className="swatch tex-halftone" aria-hidden="true" />
              <h3>The replay</h3>
              <p>Minute by minute: your entry, your liquidation price, and the wick that took you out.</p>
            </div>
            <div className="exhibit">
              <div className="swatch tex-hatch" aria-hidden="true" />
              <h3>Cause of death</h3>
              <p>The loss split into price move, funding and fees. No vibes, just the ledger.</p>
            </div>
            <div className="exhibit">
              <div className="swatch tex-led" aria-hidden="true" />
              <h3>What would have saved you</h3>
              <p>Extra collateral, lower leverage, or a stop. Plus where price went after you were gone.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="band" id="method">
        <div className="wrap method-grid">
          <div className="method-head">
            <h2>How the math works</h2>
            <p className="method-lede">Six rules. Phoenix&rsquo;s own numbers wherever they exist; where we estimate, we say so.</p>
          </div>
          <ol className="rules">
            <li>
              <div className="rule-top"><h3>Cause of death</h3><span className="pill">exact</span></div>
              <p>Straight from Phoenix&rsquo;s ledger: realized PnL from price, funding paid or received, and fees.</p>
              <code className="formula">net = price move + funding − fees</code>
            </li>
            <li>
              <div className="rule-top"><h3>Room and leverage</h3><span className="pill">derived</span></div>
              <p>How far price could move before Phoenix&rsquo;s liquidation price. Exchange leverage reads a little lower because of maintenance margin.</p>
              <code className="formula">room = |entry − liq| ÷ entry, leverage ≈ 1 ÷ room</code>
            </li>
            <li>
              <div className="rule-top"><h3>Extra collateral</h3><span className="pill">estimate</span></div>
              <p>Solves Phoenix&rsquo;s liquidation estimate with the market&rsquo;s real maintenance rate (factor ÷ tier max leverage). It counts this one position only, so other open positions shift it.</p>
              <code className="formula">need = |liq at death − worst price| × size × (1 ∓ maintenance)</code>
            </li>
            <li>
              <div className="rule-top"><h3>Max leverage</h3><span className="pill">derived</span></div>
              <p>The leverage whose room would have covered the worst price that actually printed.</p>
              <code className="formula">max = entry ÷ |entry − worst price|</code>
            </li>
            <li>
              <div className="rule-top"><h3>The stop</h3><span className="pill">estimate</span></div>
              <p>Halfway between entry and the liquidation price at open, with taker fees on both legs. Real stops can slip.</p>
              <code className="formula">stop = (entry + liq) ÷ 2, fee = 3.5 bps × 2</code>
            </li>
            <li>
              <div className="rule-top"><h3>After you were gone</h3><span className="pill">exact</span></div>
              <p>The worst and the latest mark price in up to 24 hours of candles after the liquidation.</p>
              <code className="formula">window = close → close + 24h</code>
            </li>
          </ol>
          <details className="method sources">
            <summary>Sources</summary>
            <dl className="inner">
              <div><dt>Positions</dt><dd><code>/v1/users/&#123;wallet&#125;/positions</code></dd></div>
              <div><dt>Per-minute series</dt><dd><code>/v1/users/&#123;wallet&#125;/positions/&#123;id&#125;/series</code></dd></div>
              <div><dt>Mark candles</dt><dd><code>/v1/candles_v2/&#123;symbol&#125;</code></dd></div>
              <div><dt>Access</dt><dd>perp-api.phoenix.trade, public and read-only, no key. Cached for a few minutes.</dd></div>
            </dl>
          </details>
        </div>
      </section>
      <Footer />
    </main>
  );
}
