import Link from "next/link";
import { REPO_URL } from "@/lib/demo";

export default function Footer() {
  return (
    <footer>
      <div className="wrap foot">
        <div className="foot-brand">
          <Link href="/" className="wordmark"><i aria-hidden="true" />liquidation autopsy</Link>
          <p>Post-mortems for liquidated Phoenix perps positions.</p>
        </div>
        <nav className="foot-links" aria-label="Footer">
          <Link href="/graveyard">Graveyard</Link>
          <Link href="/#method">The math</Link>
          <a href={REPO_URL} target="_blank" rel="noreferrer">Source code</a>
          <a href="https://phoenix.trade" target="_blank" rel="noreferrer">Phoenix</a>
        </nav>
        <p className="foot-fine">Read-only. No wallet connect, no keys, not financial advice. Built for the Solana Perps &amp; Prediction Markets hackathon, Dec 2026.</p>
      </div>
    </footer>
  );
}
