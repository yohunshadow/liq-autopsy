import { chromium } from "@playwright/test";
import { readdirSync, renameSync, mkdirSync } from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:3123";
const OUT = process.env.OUT ?? "cursor-aura-grass-card";
mkdirSync("shots/video", { recursive: true });
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, recordVideo: { dir: "shots/video/tmp", size: { width: 1280, height: 800 } } });
const pg = await ctx.newPage();
await pg.goto(BASE + "/", { waitUntil: "networkidle" });
await pg.mouse.move(700, 120); await pg.waitForTimeout(500);
const glide = async (loc, click = false) => { const bb = await loc.boundingBox(); await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 25 }); await pg.waitForTimeout(600); if (click) { await pg.mouse.down(); await pg.waitForTimeout(160); await pg.mouse.up(); await pg.waitForTimeout(500); } };
// aura: loops through the empty area of the hero
const band = await pg.locator(".hero-canvas").boundingBox();
for (let i = 0; i <= 80; i++) { const t = i / 80; await pg.mouse.move(760 + Math.cos(t * 6.28 * 1.5) * 220, 360 + Math.sin(t * 6.28 * 3) * 110); await pg.waitForTimeout(16); }
await pg.waitForTimeout(900);
// grass: bring the whole band into view, then sweep across it both ways
await pg.mouse.wheel(0, Math.max(0, band.y + band.height - 790)); await pg.waitForTimeout(700);
const vb = await pg.locator(".hero-canvas").boundingBox(); band.y = vb.y;
for (const [a, z] of [[60, 1220], [1220, 60]]) { for (let i = 0; i <= 70; i++) { const t = i / 70; await pg.mouse.move(a + (z - a) * t, band.y + band.height * (0.55 + Math.sin(t * 9) * 0.2)); await pg.waitForTimeout(16); } await pg.waitForTimeout(700); }
await pg.mouse.wheel(0, -2000); await pg.waitForTimeout(600);
// buttons and cursor morph
await glide(pg.locator(".toplinks .halo").first());
for (const i of [0, 1, 2]) await glide(pg.locator(".cases .halo").nth(i));
await glide(pg.locator("input").first(), true);
await pg.keyboard.type("Wiigm7xxzuE3GdeeFvCpFDDxF6PdaysU4mAA2C1i2M8", { delay: 18 });
await glide(pg.locator("button[type=submit]").first(), true);
await pg.waitForURL(/\/w\//); await pg.waitForLoadState("networkidle"); await pg.waitForTimeout(1000);
await glide(pg.locator(".segment button").nth(1), true);
await glide(pg.locator(".segment button").nth(0), true);
await pg.goto(BASE + "/w/Wiigm7xxzuE3GdeeFvCpFDDxF6PdaysU4mAA2C1i2M8/1-476932055-140-7", { waitUntil: "networkidle" });
await pg.waitForTimeout(2500);
const card = pg.locator(".toe-card").first(); const cb = await card.boundingBox();
for (const [fx, fy] of [[0.15, 0.2], [0.85, 0.25], [0.8, 0.85], [0.15, 0.8], [0.5, 0.5]]) { await pg.mouse.move(cb.x + cb.width * fx, cb.y + cb.height * fy, { steps: 18 }); await pg.waitForTimeout(250); }
await glide(pg.getByText("Copy link").first(), true);
await pg.waitForTimeout(800);
await ctx.close(); await b.close();
const f = readdirSync("shots/video/tmp").find((x) => x.endsWith(".webm"));
renameSync(`shots/video/tmp/${f}`, `shots/video/${OUT}.webm`);
console.log("ok");
