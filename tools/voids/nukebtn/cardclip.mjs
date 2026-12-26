// Deterministic frames of the NUKE button flow in a Frens card (fake clock): idle → swipe cover up → WARNING → push → launch.
// → /tmp/nkbcard/NNNN.png (24 fps, 640x360) + events.json (ms on the clip clock)
import { chromium } from 'playwright'; import fs from 'fs';
const out = '/tmp/nkbcard'; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 / 3 });
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
const T0 = new Date('2026-10-27T12:00:00Z').getTime();
await page.clock.install({ time: T0 });
await page.addInitScript(() => { window.__ev = []; addEventListener('aoa:nukebtn', (e) => window.__ev.push(e.detail)); });
await page.goto(`http://127.0.0.1:${process.env.PORT || 8231}/tools/voids/nukebtn/card.html`);
await page.waitForFunction(() => window.ready); await page.waitForTimeout(800); await page.clock.pauseAt(T0 + 60000); await page.clock.runFor(100); const TS = T0 + 60100;   // frozen clock from here
const bb = await page.locator('.nkb').boundingBox(); const x = bb.x + bb.width / 2, y0 = bb.y + bb.height * 0.62;
const FPS = 24, DT = 1000 / FPS; let f = 0;
const st = [];   // per-frame component state (what is on screen in that frame)
const shot = async (n = 1) => { for (let i = 0; i < n; i++) { await page.clock.runFor(DT); await page.screenshot({ path: `${out}/${String(f).padStart(4, '0')}.png` });
  st.push(await page.evaluate(() => { const el = document.querySelector('.nkb'), w = el.querySelector('.nkb-warn'); return { f: 0, state: el.nkb.state, cls: el.className,
    bg: el.firstChild.style.backgroundPosition, warn: getComputedStyle(w).opacity }; })); st[st.length - 1].f = f++; } };
await page.mouse.move(x, y0); await shot(18);                        // idle (pulsing glow; no hint — the swipe is discovered)
await page.mouse.down();
for (let i = 1; i <= 10; i++) { await page.mouse.move(x, y0 - bb.height * 0.72 * (i / 10) ** 1.15); await shot(1); }   // quick swipe up: stiff hinge first
await page.mouse.up(); await shot(30);                                // snaps open → WARNING + alarm, held 1.25 s, button untouched
await page.mouse.move(x, bb.y + bb.height * 0.6); await page.mouse.down(); await shot(1); await page.mouse.up(); await shot(9);   // push → clunk → launch (+0.3 s)
const ev = await page.evaluate(() => window.__ev.map((e) => ({ ...e, t: e.t })));
fs.writeFileSync(`${out}/state.json`, JSON.stringify(st));
fs.writeFileSync(`${out}/events.json`, JSON.stringify({ TS, frames: f, ev: ev.map((e) => ({ ...e, s: (e.t - TS) / 1000 })) }));
console.log(f, JSON.stringify(ev.map((e) => [e.k, (e.t - TS) / 1000]))); await b.close();
