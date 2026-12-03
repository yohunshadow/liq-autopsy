import { chromium } from "@playwright/test";
const BASE = process.env.BASE ?? "http://localhost:3123";
const W = "Wiigm7xxzuE3GdeeFvCpFDDxF6PdaysU4mAA2C1i2M8", P = "1-476932055-140-7";
const pages = [["home", "/"], ["wallet", `/w/${W}`], ["autopsy", `/w/${W}/${P}`], ["graveyard", "/graveyard"]];
const b = await chromium.launch();
for (const [vp, size, mobile] of [["desktop", { width: 1440, height: 900 }, false], ["mobile", { width: 390, height: 844 }, true]]) {
  const ctx = await b.newContext({ viewport: size, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on("pageerror", (e) => errs.push(e.message));
  pg.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  for (const [name, path] of pages) {
    await pg.goto(BASE + path, { waitUntil: "networkidle" });
    await pg.waitForTimeout(1200);
    await pg.screenshot({ path: `shots/${vp}-${name}-fold.png` });
    // scroll through so in-view animations fire, then full page
    await pg.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } window.scrollTo(0, 0); });
    await pg.waitForTimeout(5000);
    await pg.screenshot({ path: `shots/${vp}-${name}-full.png`, fullPage: true });
  }
  console.log(vp, "errors:", errs.slice(0, 5));
  await ctx.close();
}
// hover state + cursor
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const pg = await ctx.newPage();
await pg.goto(BASE + "/", { waitUntil: "networkidle" });
const btn = pg.locator(".cases .halo").first();
const bb = await btn.boundingBox();
await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 12 });
await pg.waitForTimeout(700);
await pg.screenshot({ path: "shots/desktop-hover-cursor.png", clip: { x: Math.max(0, bb.x - 200), y: Math.max(0, bb.y - 160), width: 900, height: 360 } });
await b.close();
