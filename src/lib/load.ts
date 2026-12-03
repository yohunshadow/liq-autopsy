import { buildAutopsy, type Autopsy } from "./autopsy";
import { getBarsAfter, getClosedPositions, getMarketRisk, getPositionTrades, getSeries, isWallet, PhoenixError, type Position } from "./phoenix";
import { dur, price, usd } from "./format";

export type Loaded = { pos: Position; a: Autopsy; after: { t: number; p: number }[] };

export async function loadAutopsy(wallet: string, posId: string): Promise<Loaded> {
  if (!isWallet(wallet)) throw new PhoenixError("Not a Solana address", 400);
  const all = await getClosedPositions(wallet);
  const pos = all.find((p) => p.positionId === posId);
  if (!pos) throw new PhoenixError("Position not found for this wallet", 404);
  const [series, bars, trades, risk] = await Promise.all([
    getSeries(wallet, posId).catch(() => null),
    (async () => {
      const c = pos.closedAt ? Date.parse(pos.closedAt) : Date.now();
      const to = Math.min(Date.now(), c + 24 * 3600e3);
      if (to - c < 60e3) return [];
      return getBarsAfter(pos.marketSymbol, c, to).catch(() => []);
    })(),
    getPositionTrades(wallet, posId).catch(() => null),
    getMarketRisk(pos.marketSymbol).catch(() => null),
  ]);
  const a = buildAutopsy(pos, series, bars, Date.now(), { trades, risk });
  const step = Math.max(1, Math.ceil(bars.length / 240));
  const after = bars.filter((_, i) => i % step === 0).map((b) => ({ t: b.time, p: b.markClose ?? b.close }));
  return { pos, a, after };
}

/** One plain-language sentence. Only says what the numbers support. */
export function verdict(a: Autopsy): string {
  const move = Number.isFinite(a.moveToDeath) ? `${(a.moveToDeath * 100).toFixed(1)}%` : "a";
  const room = a.roomAtOpen != null ? `${(a.roomAtOpen * 100).toFixed(1)}%` : null;
  const parts: string[] = [];
  parts.push(room ? `A ${move} move against you, with only ${room} of room.` : `Price moved ${move} against you.`);
  const loss = -a.split.net;
  if (a.after.extraCollateral != null && a.after.extraCollateral < loss * 0.5 && a.after.extraCollateral > 0) {
    parts.push(`${usd(a.after.extraCollateral)} more collateral and you live.`);
  } else if (a.liqLeverage != null && a.liqLeverage >= 15) {
    parts.push(`At about ${Math.round(a.liqLeverage)}x, normal noise is enough to kill you.`);
  }
  if (a.after.pnlIfSurvived != null && a.after.pnlIfSurvived > 0 && a.after.lastAt) {
    parts.push(`It came back: ${usd(a.after.pnlIfSurvived, { sign: true })} ${dur(a.after.lastAt - Date.parse(a.closedAt))} later.`);
  }
  return parts.join(" ");
}

export function tweetText(a: Autopsy) {
  if (a.death.kind === "adl-profit") return `Phoenix auto-deleveraged my winning ${a.symbol} ${a.side} at ${usd(a.split.net, { sign: true })}. Autopsy:`;
  return `My ${a.symbol} ${a.side} on Phoenix got liquidated for ${usd(a.split.net)}. Cause of death: a ${(a.moveToDeath * 100).toFixed(1)}% move with ${a.roomAtOpen != null ? (a.roomAtOpen * 100).toFixed(1) + "%" : "no"} room. Autopsy:`;
}

export { price, usd };
