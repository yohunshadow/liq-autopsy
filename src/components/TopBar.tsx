import Link from "next/link";
import { REPO_URL } from "@/lib/demo";

export default function TopBar() {
  return (
    <header className="wrap topbar">
      <Link href="/" className="wordmark"><i aria-hidden="true" />liquidation autopsy</Link>
      <nav className="toplinks" aria-label="Site">
        <Link href="/#method" className="halo small ghost" data-magnet><span className="glow" aria-hidden="true" />The math</Link>
        <a href={REPO_URL} className="halo small ghost" data-magnet target="_blank" rel="noreferrer"><span className="glow" aria-hidden="true" />Code</a>
      </nav>
    </header>
  );
}
