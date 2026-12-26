// Real-time capture of the Frens-tab NUKE button flow (swipe cover up → warning → push → launch) → /tmp/nkbclip/{video.webm,events.json}
import { chromium } from 'playwright'; import fs from 'fs';
const out = '/tmp/nkbclip'; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const PORT = process.env.PORT || 8231, KEYMASTER = '0xf563fac20FE0f85E573fEFEe0013d5a2062A41d3';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.5, recordVideo: { dir: out, size: { width: 640, height: 360 } } });
const tVid = Date.now();
await ctx.addInitScript((a) => { try { localStorage.setItem('aoa.wallet', a); localStorage.setItem('aoa:sfx', 'off'); } catch {}
  window.__ev = []; addEventListener('aoa:nukebtn', (e) => window.__ev.push(e.detail)); }, KEYMASTER);
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
await page.goto(`http://127.0.0.1:${PORT}/?id=3253&sfx=0`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.aoa?.state?.ready, null, { timeout: 300000, polling: 500 });
await page.waitForFunction(() => aoa.wallet.holder && !aoa.wallet.checking, null, { timeout: 60000, polling: 500 }).catch(() => {});
await page.evaluate(() => fetch('./assets/frens/voids/voids_alien.glb').then((r) => r.arrayBuffer()));   // warm the cache → instant launch
await page.locator('button', { hasText: /^Frens$/ }).first().click(); await page.waitForTimeout(1500);
const art = page.locator('.nkb').first(); await art.waitFor({ timeout: 20000 });
const bb = await art.boundingBox(); const x = bb.x + bb.width / 2, y = bb.y + bb.height * 0.72;
const tStart = Date.now(); await page.waitForTimeout(1300);
await page.mouse.move(x, y); await page.mouse.down();                  // swipe the cover up (slow at first: hinge resistance)
for (let i = 1; i <= 14; i++) { await page.mouse.move(x, y - bb.height * 0.8 * (i / 14) ** 1.2); await page.waitForTimeout(45); }
await page.mouse.up(); await page.waitForTimeout(1500);                 // WARNING + alarm
await page.mouse.click(x, bb.y + bb.height * 0.55);                     // push the exposed button
await page.waitForFunction(() => aoa.voidsScene?.(), null, { timeout: 60000, polling: 100 });
const tEmote = await page.evaluate(() => Date.now());
await page.waitForTimeout(3200);
const ev = await page.evaluate(() => window.__ev);
fs.writeFileSync(`${out}/events.json`, JSON.stringify({ tVid, tStart, tEmote, ev, end: Date.now() }));
await ctx.close(); await b.close(); console.log(JSON.stringify({ start: (tStart - tVid) / 1000, ev: ev.map((e) => [e.k, (e.t - tVid) / 1000]), emote: (tEmote - tVid) / 1000 }));
