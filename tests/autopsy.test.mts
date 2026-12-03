import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildAutopsy,
  extraCollateralNeeded,
  lossSplit,
  maintenanceRate,
  maxSurvivableLeverage,
  readDeath,
  stopLoss,
  TAKER_FEE,
} from "../src/lib/autopsy.ts";
import { groupFills, traderCandidates } from "../src/lib/liqscan.ts";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);
const hero = JSON.parse(readFileSync(new URL("./fixtures/hero-sol-long.json", import.meta.url), "utf8"));

const basePos = {
  positionId: "p1",
  userPubkey: "w",
  traderPdaIndex: 0,
  subaccountIndex: 0,
  marketSymbol: "SOL",
  side: "long" as const,
  status: "closed" as const,
  openedAt: "2026-12-01T00:00:00Z",
  closedAt: "2026-12-01T02:00:00Z",
  closeReason: "liquidated",
  entrySize: "10",
  avgEntryPrice: "100",
  exitSize: "10",
  avgExitPrice: "95",
  peakSize: "10",
  realizedPnl: "-50",
  fundingPayment: "-2",
  fees: "1",
  netPnl: "-53",
};
const risk = { baseLotsDecimals: 2, maintenanceFactor: 0.5, tiers: [{ maxLeverage: 25, maxSizeBaseLots: 1_000_000 }, { maxLeverage: 10, maxSizeBaseLots: 5_000_000 }] };

test("loss split: price + funding - fees adds up to net", () => {
  const s = lossSplit(basePos);
  assert.deepEqual([s.price, s.funding, s.fees, s.net], [-50, -2, -1, -53]);
  near(s.residual, 0);
});

test("loss split: fees are always a cost even if signed negative", () => {
  assert.equal(lossSplit({ ...basePos, fees: "-1" }).fees, -1);
});

test("loss split: funding received is positive", () => {
  const s = lossSplit({ ...basePos, fundingPayment: "3", netPnl: "-48" });
  assert.equal(s.funding, 3);
  near(s.residual, 0);
});

test("loss split: real hero case reconciles with Phoenix's net", () => {
  const s = lossSplit(hero.pos);
  near(s.residual, 0, 0.01);
  assert.ok(s.price < 0 && s.net < 0);
});

test("maintenance rate = factor / tier max leverage", () => {
  near(maintenanceRate(risk, 10)!, 0.02);
  near(maintenanceRate(risk, 20_000)!, 0.05);
  near(maintenanceRate(risk, 1e9)!, 0.05);
  assert.equal(maintenanceRate(null, 10), null);
});

test("extra collateral, long: gap x size x (1 - mmr)", () => {
  near(extraCollateralNeeded("long", 95, 93, 10, 0.02), 2 * 10 * 0.98);
});

test("extra collateral, short: gap x size x (1 + mmr)", () => {
  near(extraCollateralNeeded("short", 105, 108, 10, 0.02), 3 * 10 * 1.02);
});

test("extra collateral is zero when the worst price never reached the liquidation price", () => {
  assert.equal(extraCollateralNeeded("long", 95, 97, 10, 0.02), 0);
  assert.equal(extraCollateralNeeded("short", 105, 101, 10, 0.02), 0);
});

test("extra collateral falls back to the linear model without market params", () => {
  near(extraCollateralNeeded("long", 95, 93, 10, null), 20);
});

test("extra collateral matches a direct solve of Phoenix's liquidation estimate", () => {
  const q = 7, E = 50, mmr = 0.02, C0 = 30;
  const P = (C: number) => (q * E - C) / (q * (1 - mmr));
  const worst = P(C0) - 1.5;
  near(P(C0 + extraCollateralNeeded("long", P(C0), worst, q, mmr)), worst, 1e-9);
  const Ps = (C: number) => (C + q * E) / (q * (1 + mmr));
  const worstS = Ps(C0) + 2;
  near(Ps(C0 + extraCollateralNeeded("short", Ps(C0), worstS, q, mmr)), worstS, 1e-9);
});

test("max survivable leverage = entry / |entry - worst|", () => {
  near(maxSurvivableLeverage("long", 100, 95)!, 20);
  near(maxSurvivableLeverage("short", 100, 104)!, 25);
  assert.equal(maxSurvivableLeverage("long", 100, 101), null);
});

test("stop halfway to liquidation, fees on both legs, minus funding received", () => {
  const s = stopLoss(100, 90, 10, 1);
  assert.equal(s.price, 95);
  near(s.loss, 5 * 10 + TAKER_FEE * 10 * 195 - 1);
});

const trade = (o: Record<string, string>) => ({
  timestamp: "2026-12-01T01:00:00Z", instructionType: "PlaceMarketOrder", action: "open", tradeType: "market",
  size: "10", price: "100", realizedPnl: "0", fees: "0.35", sizeAfter: "10", ...o,
});
const liq = (o: Record<string, string>) => trade({ instructionType: "LiquidateViaMarketOrder", tradeType: "liquidation", action: "close", ...o });

test("plain liquidation: whole size dies at the liquidation fill price", () => {
  const d = readDeath(basePos, [trade({}), liq({ timestamp: "2026-12-01T02:00:00Z", price: "95", realizedPnl: "-50", sizeAfter: "0" })]);
  assert.equal(d.kind, "liquidated");
  assert.equal(d.sizeAtDeath, 10);
  assert.equal(d.fillPrice, 95);
  assert.equal(d.earlierExits, 0);
});

test("multi-exit: earlier manual exits are separated from the part that died", () => {
  const d = readDeath({ ...basePos, realizedPnl: "-34" }, [
    trade({}),
    trade({ timestamp: "2026-12-01T01:10:00Z", action: "reduce", size: "4", price: "99", realizedPnl: "-4", sizeAfter: "6" }),
    liq({ timestamp: "2026-12-01T02:00:00Z", size: "6", price: "95", realizedPnl: "-30", fees: "0.2", sizeAfter: "0" }),
  ]);
  assert.equal(d.kind, "liquidated");
  assert.equal(d.sizeAtDeath, 6);
  assert.equal(d.earlierExits, 1);
  assert.equal(d.earlierExitSize, 4);
  assert.equal(d.earlierRealized, -4);
  assert.equal(d.deathRealized, -30);
});

test("liquidation in several fills: size-weighted fill price", () => {
  const d = readDeath(basePos, [
    trade({}),
    liq({ timestamp: "2026-12-01T02:00:00Z", action: "reduce", size: "4", price: "96", sizeAfter: "6" }),
    liq({ timestamp: "2026-12-01T02:00:01Z", size: "6", price: "94", sizeAfter: "0" }),
  ]);
  assert.equal(d.sizeAtDeath, 10);
  near(d.fillPrice!, (4 * 96 + 6 * 94) / 10);
});

test("partial liquidation: position lived on and closed normally", () => {
  const d = readDeath({ ...basePos, closeReason: "closed" }, [
    trade({}),
    liq({ timestamp: "2026-12-01T01:30:00Z", action: "reduce", size: "3", price: "95", sizeAfter: "7" }),
    trade({ timestamp: "2026-12-01T02:00:00Z", action: "close", size: "7", price: "97", sizeAfter: "0" }),
  ]);
  assert.equal(d.kind, "partial");
  assert.equal(d.sizeAtDeath, 10);
});

test("ADL underwater counts as a death", () => {
  assert.equal(readDeath({ ...basePos, closeReason: "adl" }, null).kind, "adl-loss");
});

test("ADL in profit is not a death: no survival math", () => {
  const pos = { ...basePos, closeReason: "adl", realizedPnl: "40", netPnl: "38" };
  assert.equal(readDeath(pos, null).kind, "adl-profit");
  const a = buildAutopsy(pos, hero.series, [], Date.parse(pos.closedAt) + 3600e3, { risk });
  assert.equal(a.after.extraCollateral, null);
  assert.equal(a.stop, null);
  assert.equal(a.after.pnlIfSurvived, null);
});

test("hero case: SOL long at 20.8x, maintenance-adjusted collateral", () => {
  const a = buildAutopsy(hero.pos, hero.series, hero.bars, hero.now, { trades: hero.trades, risk: hero.risk });
  assert.equal(a.death.kind, "liquidated");
  assert.equal(a.size, 67.35);
  near(a.liqLeverage!, 20.8, 0.1);
  near(a.mmr!, 0.02, 1e-9);
  near(a.death.fillPrice!, 62.71, 1e-6);
  near(a.after.extraCollateral!, Math.max(0, a.liqAtDeath! - a.after.worst!) * 67.35 * 0.98, 1e-6);
  assert.ok(a.after.extraCollateral! > 0);
  assert.ok(a.stop && a.stop.saved > 0 && a.stop.loss < -a.split.net);
});

test("no series: falls back to the liquidation fill price and skips survival math", () => {
  const a = buildAutopsy(basePos, null, [], Date.parse(basePos.closedAt) + 3600e3, { risk });
  assert.equal(a.liqAtOpen, null);
  assert.equal(a.after.extraCollateral, null);
  assert.equal(a.stop, null);
  assert.equal(a.deathPrice, 95);
});

test("liquidation fills are grouped per transaction with a size-weighted price", () => {
  const f = (sig: string, qty: string, price: string, ts: string) => ({ marketSymbol: "SOL", baseQty: qty, quoteQty: "0", price, timestamp: ts, transactionSignature: sig, instructionType: "LiquidateViaMarketOrder" });
  const g = groupFills([f("a", "-2", "10", "2026-12-01T00:00:00Z"), f("a", "3", "20", "2026-12-01T00:00:00Z"), f("b", "1", "5", "2026-12-01T01:00:00Z")]);
  assert.equal(g.length, 2);
  assert.equal(g[0].sig, "b");
  const a = g.find((x) => x.sig === "a")!;
  assert.equal(a.qty, 5);
  near(a.price, (2 * 10 + 3 * 20) / 5);
});

test("trader candidate: the account listed twice in the big instruction, never the signer", () => {
  const tx = {
    transaction: { message: { accountKeys: ["signer", "x", "trader", "prog"], header: { numRequiredSignatures: 1 }, instructions: [{ programIdIndex: 3, accounts: [0, 1, 2, 2] }, { programIdIndex: 3, accounts: [] }] } },
    meta: { loadedAddresses: { writable: [], readonly: [] } },
  };
  const c = traderCandidates(tx);
  assert.equal(c[0], "trader");
  assert.ok(!c.includes("signer"));
});
