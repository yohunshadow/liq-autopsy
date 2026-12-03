import Link from "next/link";
import Halftone from "@/components/Halftone";
import WalletForm from "@/components/WalletForm";
import TopBar from "@/components/TopBar";
import Footer from "@/components/Footer";
import { DEMO_CASES } from "@/lib/demo";

export default function Home() {
  return (
    <main>
      <section className="hero">
        <Halftone />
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
        <div className="wrap stack">
          <h2>How the math works</h2>
          <details className="method" open>
            <summary>Sources and assumptions</summary>
            <div className="inner">
              <p>Everything comes from Phoenix&rsquo;s public API at <code>perp-api.phoenix.trade</code>: your closed positions, the per-minute position series (mark price, unrealized PnL and Phoenix&rsquo;s own liquidation price), and mark-price candles after the liquidation.</p>
              <p><b>Cause of death</b> uses Phoenix&rsquo;s numbers as-is: realized PnL from price, funding paid or received, and fees. They add up to the net loss.</p>
              <p><b>Extra collateral</b> assumes each extra 1 USDC moves your liquidation price by 1 ÷ position size. That ignores small changes in maintenance margin, so treat it as a minimum.</p>
              <p><b>Leverage</b> here means 1 ÷ the room you had to the liquidation price. Real exchange leverage is a little lower because of maintenance margin.</p>
              <p><b>The stop</b> sits halfway between entry and the liquidation price at open, with 3.5 bps taker fees on both sides. Real stops can slip.</p>
              <p><b>After you were gone</b> looks at up to 24 hours of mark prices after the liquidation.</p>
            </div>
          </details>
        </div>
      </section>
      <Footer />
    </main>
  );
}
