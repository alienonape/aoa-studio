// Local preview capture of the Voids NUKE emote: full page (UI included) via Playwright + swiftshader, frame by frame on the
// emote clock (aoa.setTime). Usage: node capture.mjs <outdir> <fps> <w> <h> <dpr> [times(comma) for stills]
import { chromium } from 'playwright';
import fs from 'fs';
const [out = '/tmp/voids_frames', fps = '12', W = '854', H = '480', DPR = '0.75', only = ''] = process.argv.slice(2);
const PORT = process.env.PORT || 8231, TOKEN = process.env.TOKEN || 3253, KEYMASTER = '0xf563fac20FE0f85E573fEFEe0013d5a2062A41d3';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +DPR });
await ctx.addInitScript((a) => { try { localStorage.setItem('aoa.wallet', a); localStorage.setItem('aoa:sfx', 'off'); } catch {} }, KEYMASTER);   // simulated holder (local only)
const page = await ctx.newPage(); const log = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) log.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => log.push('PAGEERROR ' + String(e).slice(0, 400)));
const t0 = Date.now();
await page.goto(`http://127.0.0.1:${PORT}/?id=${TOKEN}&sfx=0&alwaysrender`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.aoa?.state?.ready, null, { timeout: 300000, polling: 500 });
await page.waitForFunction(() => aoa.wallet.holder && !aoa.wallet.checking, null, { timeout: 60000, polling: 500 }).catch(() => log.push('wallet not holder'));
console.log('ready', (Date.now() - t0) / 1000, 's');
// open the Frens tab and tap the Voids card, like a user
await page.locator('button', { hasText: /^Frens$/ }).first().click().catch((e) => log.push('tab ' + e));
await page.waitForTimeout(800);
await page.evaluate(() => aoa.setVoids('voids-nuke')).catch((e) => log.push('voids ' + e));   // v4: the card is a 2-step launch button now
await page.waitForFunction(() => aoa.voidsScene(), null, { timeout: 180000, polling: 500 });
await page.waitForTimeout(1500);
console.log('voids on', (Date.now() - t0) / 1000, 's');
const SH = +(process.env.SHARD || 0), NS = +(process.env.NSHARD || 1);
const times = only ? only.split(',').map(Number) : Array.from({ length: Math.round(9.0 * +fps) }, (_, i) => i / +fps);
let i = 0;
for (const t of times) {
  if (!only && (i % NS !== SH || i < +(process.env.START || 0))) { i++; continue; }
  const s = Date.now();
  await page.evaluate(async (t) => { aoa.setTime(t); aoa.needRender?.(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, t);
  await page.screenshot({ path: `${out}/${only ? 't' + t.toFixed(3) : String(i).padStart(4, '0')}.png`, timeout: 180000 });
  if (i % 12 === 0 || only) console.log('frame', i, t.toFixed(2), (Date.now() - s) / 1000, 's');
  i++;
}
fs.writeFileSync(out + '/log.txt', log.join('\n'));
console.log('log', log.length, log.slice(0, 15).join('\n'));
await b.close();
