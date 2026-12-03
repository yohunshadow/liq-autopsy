import { buildAutopsy, isDeath } from "../src/lib/autopsy";
const API = "https://perp-api.phoenix.trade/v1";
const j = async (p: string) => (await fetch(API + p)).json();
const wallets = process.argv.slice(2);
for (const w of wallets) {
  const pos = (await j(`/users/${w}/positions?traderPdaIndex=0&status=closed&limit=100`)).data;
  for (const p of pos.filter(isDeath).slice(0, 3)) {
    const s = await j(`/users/${w}/positions/${p.positionId}/series?traderPdaIndex=0`);
    const c = Date.parse(p.closedAt);
    const to = Math.min(Date.now(), c + 24 * 3600e3);
    const tf = to - c <= 6 * 3600e3 ? "1m" : "5m";
    const bars = (await j(`/candles_v2/${p.marketSymbol}?timeframe=${tf}&from=${c}&to=${to}&limit=1000`)).bars ?? [];
    const a = buildAutopsy(p, s, bars);
    const { path, ...rest } = a;
    console.log(w.slice(0, 6), p.positionId, "pts", path.length, "bars", bars.length, JSON.stringify(rest));
  }
}
