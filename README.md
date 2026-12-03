# Liquidation Autopsy

**Live: https://liq-autopsy.vercel.app** · Hero case: [SOL long, −$221.97](https://liq-autopsy.vercel.app/w/Wiigm7xxzuE3GdeeFvCpFDDxF6PdaysU4mAA2C1i2M8/1-476932055-140-7) · [This week's graveyard](https://liq-autopsy.vercel.app/graveyard)

**What actually killed your trade?** A read-only post-mortem for every liquidation on [Phoenix](https://phoenix.trade) perps. Paste a wallet and get the replay, the cause of death, and what would have saved you, all from Phoenix's own numbers.

Read-only. No wallet connect, no keys, no transactions. Not financial advice.

## The problem, and who it's for

When a perps position gets liquidated, the exchange tells you *that* it happened, not *why*. Was it the price move, the funding, or the fees? Was it a wick that came back an hour later? How much more collateral would have kept you alive, and would a stop have lost less? Retail perps traders on Phoenix (the people being liquidated) have no tool that answers this. They guess, change nothing, and get liquidated the same way next week.

Liquidation Autopsy answers it for one position in a few seconds, and gives the trader a toe tag to share.

## Demo

| What | Link |
| --- | --- |
| Home, with the live "Fresh bodies" feed of recent liquidations | https://liq-autopsy.vercel.app |
| **Hero case**: SOL long at ~20.8x, −$221.97 | https://liq-autopsy.vercel.app/w/Wiigm7xxzuE3GdeeFvCpFDDxF6PdaysU4mAA2C1i2M8/1-476932055-140-7 |
| Case files for a wallet | https://liq-autopsy.vercel.app/w/Wiigm7xxzuE3GdeeFvCpFDDxF6PdaysU4mAA2C1i2M8 |
| This week's graveyard (worst liquidations, last 7 days) | https://liq-autopsy.vercel.app/graveyard |
| Toe tag share image | https://liq-autopsy.vercel.app/api/card/Wiigm7xxzuE3GdeeFvCpFDDxF6PdaysU4mAA2C1i2M8/1-476932055-140-7 |
| Other real cases | [NVDA long, −$16.03](https://liq-autopsy.vercel.app/w/CosKT9iDPercnmei3deVep85cyHVW2Ltrq2gekFnuVyh/4759-476281853-111-18) · [SUI long, −$132.25](https://liq-autopsy.vercel.app/w/4ng4mJcYdQ3Xkc1qiVYe9gouBTsEw1K5KCHFMDhqvtMz/1859-421255266-885-12) |

All wallets are real, public mainnet accounts found through Phoenix's public liquidation fills.

## What you get

- **The replay**: minute-by-minute mark price against the entry and Phoenix's own liquidation price, with a scrubber, plus where price went in the 24 hours *after* the position was gone.
- **Cause of death**: the loss split into price move, funding and fees, straight from Phoenix's ledger; the split reconciles with Phoenix's net PnL.
- **What would have saved you**: the extra collateral, the max leverage, or the stop that keeps the same trade alive through the worst price that actually printed.
- **Toe tag**: a foil share card with an OG image and a pre-written post.
- **Fresh bodies**: the newest liquidations on Phoenix, each linking to its autopsy.
- **This week's graveyard**: the worst liquidations of the last 7 days across every market, refreshed every 6 hours.

## How it works

Everything comes from public data: Phoenix's REST API (`perp-api.phoenix.trade/v1`) and a Solana RPC.

1. **Positions and trades.** `/users/{wallet}/positions` gives closed positions (entry, exit, close reason, realized PnL, funding, fees). `/positions/{id}/series` gives mark price, unrealized PnL and Phoenix's liquidation price over the life of the trade. `/positions/{id}/trades` gives every fill, including the liquidation fills themselves.
2. **The death.** We read the liquidation fills to get the size that was actually liquidated and the size-weighted fill price. Earlier manual exits are separated from the part that died, and auto-deleveraging (ADL) is labelled as such. ADL that closed a position in profit is not treated as a death and gets no survival math.
3. **Cause of death** uses Phoenix's numbers as-is: `net = realizedPnl + funding − fees`.
4. **Room and leverage**: room = |entry − liquidation price at open| ÷ entry; effective leverage ≈ 1 ÷ room.
5. **Worst price** = the most adverse mark (candle high or low) up to 24h after the liquidation, including the death price.
6. **Extra collateral** solves Phoenix's liquidation estimate for this position, `C + q·(P − E) = mmr·|q|·P`, using the market's real maintenance rate from `/view/exchange/market/{symbol}` (`mmr = maintenance factor ÷ max leverage of the size tier`, e.g. 50% ÷ 25x = 2% for SOL). Moving the liquidation price from L to the worst price W costs `|L − W| × size × (1 ∓ mmr)` (− for longs, + for shorts).
7. **The stop** sits halfway between entry and the liquidation price at open, with 3.5 bps taker fees on both legs. Real stops can slip.

Every case has a "Show the math" panel with the actual inputs and formulas, and the endpoints it read.

**The feed and the graveyard.** Phoenix has no global liquidation endpoint, so we build one. Liquidation fills appear in `/trades/{market}/fills` with `instructionType = LiquidateViaMarketOrder`. For each liquidation transaction we fetch it from Solana RPC, find the liquidated trader account, ask Phoenix for its authority (`/view/trader/{account}`), and match the closed position by market and close time. The home feed does this live for the busiest markets (cached for 10 minutes). The graveyard runs as a GitHub Action every 6 hours (`.github/workflows/graveyard.yml`): it scans 7 days of fills on every active market, traces the biggest and newest liquidations, and publishes `graveyard.json` to the `data` branch, which the site reads. If a live read fails, the UI says which source it is showing (live, weekly snapshot, or hand-picked cases).

## Why Solana and Phoenix

- Phoenix is a fully on-chain perps exchange on Solana, so every liquidation is a public transaction anyone can verify. The autopsy can be checked, not just trusted.
- Phoenix publishes what a post-mortem needs: the liquidation price over time, per-fill instruction types, funding, fees, and the margin parameters (maintenance factor, leverage tiers) that drive liquidation. That is what makes the survival math exact rather than guessed.
- Solana's fast blocks give a dense, minute-level price history for the replay, and cheap reads let us trace a liquidation to its wallet in about a second.

## What was built during the hackathon

Everything in this repository was written from 1 December 2026 onward, for the Solana Perps & Prediction Markets hackathon:

- the app (home, case files, autopsy, toe tag OG image) and its visual system;
- the loss split, survival math and maintenance-margin model (`src/lib/autopsy.ts`);
- handling for multi-fill liquidations, earlier partial exits, partial liquidations and ADL;
- the liquidation scanner and wallet tracer (`src/lib/liqscan.ts`), the live feed, and the weekly graveyard job;
- unit tests (`npm test`, Node's built-in test runner, 22 tests) and CI.

## Stack

Next.js 16 (App Router, Cache Components, `"use cache"`), React 19, TypeScript, deployed on Vercel. No UI kit: the bracket cursor, ember-rim controls, cursor aura, canvas halftone that parts like grass, and foil share card are hand-written CSS and canvas, and all motion respects `prefers-reduced-motion`. Data: Phoenix public REST API and Solana JSON-RPC. CI and the graveyard scan run on GitHub Actions.

```bash
npm install
npm run dev              # http://localhost:3000
npm test                 # unit tests (Node 22.18+)
npm run build && npm start
node scripts/scan-week.mts graveyard.json   # the weekly scan, locally
node scripts/shots.mjs   # Playwright screenshots into shots/ (needs a running server, BASE=...)
```

Optional env: `NEXT_PUBLIC_SITE_URL` for absolute share links (falls back to Vercel's production URL); `SOLANA_RPC_URL` for a private RPC (defaults to the public mainnet endpoint).

## Open-source credits

- [Next.js](https://github.com/vercel/next.js) and [React](https://github.com/facebook/react) (MIT)
- Fonts via [Fontsource](https://fontsource.org): [Bricolage Grotesque](https://github.com/ateliertriay/bricolage), [Geist and Geist Mono](https://github.com/vercel/geist-font) (SIL OFL 1.1)
- [Playwright](https://github.com/microsoft/playwright) (Apache-2.0) for screenshots
- [Phoenix](https://phoenix.trade) public API and docs (`docs.phoenix.trade`); Solana public RPC

## Limitations

- **One position at a time.** The collateral figure solves Phoenix's liquidation estimate for this position alone. Other open positions on the same account share the collateral and shift the real liquidation price, so read it as an estimate.
- **Partial liquidations** are detected on the autopsy page (labelled "partly liquidated"), but the wallet's case-file list only picks bodies by Phoenix's close reason, so a position that was partly liquidated and then closed by hand shows there as closed.
- **Feed coverage.** Phoenix has no global liquidation feed. The live feed reads the 10 busiest markets; the graveyard reads every market but traces only the biggest and newest liquidations each run, so small ones can be missing. A liquidation whose position can't be matched links to the wallet instead.
- **Public RPC.** Wallet tracing uses the public Solana RPC by default, which rate-limits. The app falls back to the last weekly snapshot, then to hand-picked cases, and says so.
- Reads trader PDA index 0 and up to 600 closed positions per wallet. Phoenix's rate limits are not published; responses are cached.

Built for the Solana Perps & Prediction Markets hackathon, December 2026.

## License

MIT. See [LICENSE](LICENSE).
