# Submission draft: Liquidation Autopsy

> Draft for Oyen to paste into the hackathon form. Nothing has been submitted.

## Title

Liquidation Autopsy

## One-liner

A post-mortem for every Phoenix perps liquidation: what killed the trade, and exactly what would have saved it.

## Category framing

**Infrastructure: risk analytics for perps liquidations.** A read-only analytics layer on top of Phoenix that turns raw liquidation fills into explained, verifiable risk outcomes: a per-position autopsy, a live liquidation feed, and a weekly leaderboard of the worst liquidations, none of which Phoenix exposes today.

## Links

- Live app: https://liq-autopsy.vercel.app
- Hero case (SOL long, ~20.8x, −$221.97): https://liq-autopsy.vercel.app/w/Wiigm7xxzuE3GdeeFvCpFDDxF6PdaysU4mAA2C1i2M8/1-476932055-140-7
- This week's graveyard: https://liq-autopsy.vercel.app/graveyard
- Code: https://github.com/yohunshadow/liq-autopsy
- Demo video: https://youtu.be/s3nLDtZGZbc

## Description

When a perps position is liquidated, the exchange tells you that it happened, not why. Was it the price move, funding, or fees? A wick that came back an hour later? How much more collateral would have kept you alive?

Liquidation Autopsy answers that for any Phoenix position in a few seconds. Paste a wallet, or open one of the liquidations in the live feed, and you get:

- **The replay**: the mark price against your entry and Phoenix's own liquidation price, minute by minute, plus where price went in the 24 hours after you were gone.
- **Cause of death**: the loss split into price move, funding and fees, reconciled against Phoenix's net PnL.
- **What would have saved you**: the extra collateral, the max leverage, or the stop that survives the worst price that actually printed. The collateral figure solves Phoenix's liquidation estimate with the market's real maintenance rate and size tier, and every number has a "Show the math" panel.
- **A toe tag**: a shareable foil card with an OG image.

Phoenix has no global liquidation feed, so we built one. We scan the public fills for `LiquidateViaMarketOrder`, trace each liquidation transaction through Solana RPC to the trader account and its owner, and match the closed position. That powers **Fresh bodies**, the newest liquidations on the home page, and **This week's graveyard**, the worst liquidations of the last 7 days across every market, refreshed every 6 hours by a GitHub Action.

It handles the messy cases honestly: liquidations filled in several pieces, earlier partial exits, partial liquidations, and auto-deleveraging (ADL in profit is not called a death). It is read-only: no wallet connect, no keys, no transactions.

## Why Solana / Phoenix

Phoenix is fully on-chain, so every liquidation is a public Solana transaction anyone can verify, and its API publishes what a post-mortem needs: liquidation price over time, per-fill instruction types, funding, fees, and the margin parameters behind liquidation. That makes the math exact and checkable rather than guessed.

## Built during the hackathon

Everything was written from 1 December 2026: the app and its visual system, the loss-split and maintenance-margin survival math, ADL / partial / multi-fill handling, the liquidation scanner and wallet tracer, the live feed, the weekly graveyard job, 22 unit tests and CI.

## Stack

Next.js 16 (Cache Components), React 19, TypeScript on Vercel; Phoenix public REST API; Solana JSON-RPC; GitHub Actions for CI and the weekly scan.
