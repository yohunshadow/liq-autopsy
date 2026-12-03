# Liquidation Autopsy

**Live: https://liq-autopsy.vercel.app**

**What actually killed your trade?** Paste a [Phoenix](https://phoenix.trade) perps wallet and get a post-mortem for every liquidation:

- **The replay**: minute-by-minute mark price against your entry and your liquidation price, with a scrubber, plus where price went *after* you were gone.
- **Cause of death**: the loss split into price move, funding and fees, straight from Phoenix's own ledger.
- **What would have saved you**: the extra collateral, the max leverage, or the stop that keeps the same trade alive, using the worst price that actually printed.
- **Toe tag**: a holographic share card with an OG image (`/api/card/{wallet}/{position}`).
- **The graveyard**: your worst closed trades from the last 7 days or all time. Come back each week.

Read-only. No wallet connect, no keys, no transactions. Not financial advice.

## Try it

Real, public mainnet wallets that were liquidated on Phoenix:

| Case | Wallet | Position |
| --- | --- | --- |
| SOL long, -$221.97 | `Wiigm7xxzuE3GdeeFvCpFDDxF6PdaysU4mAA2C1i2M8` | `1-476932055-140-7` |
| NVDA long, -$16.03 | `CosKT9iDPercnmei3deVep85cyHVW2Ltrq2gekFnuVyh` | `4759-476281853-111-18` |
| SUI long, -$132.25 | `4ng4mJcYdQ3Xkc1qiVYe9gouBTsEw1K5KCHFMDhqvtMz` | `1859-421255266-885-12` |

Routes: `/w/{wallet}` (case files) and `/w/{wallet}/{positionId}` (the autopsy).

## How the math works

All inputs come from Phoenix's public REST API (`perp-api.phoenix.trade/v1`): closed positions, the per-position series (mark price, unrealized PnL, Phoenix's liquidation price) and mark-price candles.

- **Cause of death** uses Phoenix's numbers as-is: `netPnl = realizedPnl + funding - fees`.
- **Room at open** = distance from entry to the liquidation price at open; **effective leverage** = 1 / room. Exchange leverage reads slightly lower because of maintenance margin.
- **Worst price** = the most adverse mark (mark high/low) in up to 24h after the liquidation, including the death price.
- **Extra collateral** assumes each extra 1 USDC moves the liquidation price by 1 / size (linear). Maintenance-margin effects are ignored, so treat it as a minimum.
- **Max leverage** = the leverage whose room would have covered the worst price.
- **The stop** sits halfway between entry and the liquidation price at open, with 3.5 bps taker fees on both sides. Real stops can slip.

Assumptions are also shown in the app under "How the math works" and per case under "Show the math".

## Stack

Next.js 16 (App Router, Cache Components), React 19, no UI kit. Fonts self-hosted via Fontsource (Bricolage Grotesque, Geist, Geist Mono; OFL). Bracket cursor, ember-rim controls, a cursor aura, a canvas halftone that parts like grass, and a foil share card are hand-written CSS/canvas, and all motion respects `prefers-reduced-motion`.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
node scripts/shots.mjs   # Playwright screenshots into shots/ (needs a running server, BASE=...)
```

Optional env: `NEXT_PUBLIC_SITE_URL` for absolute share links (falls back to Vercel's production URL).

## Known limits

- Reads trader PDA index 0 and up to 600 closed positions per wallet.
- The collateral model is linear (a floor, not an exact figure).
- Phoenix API rate limits are not published; responses are cached.

Built for the Solana Perps & Prediction Markets hackathon, December 2026.
