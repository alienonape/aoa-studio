// loop / record-restart / render-on-demand / Nana aura evidence on one device. env: URL, DEV, OUT (json), SHOTDIR
import { launch, newPage, sleep } from './lib.mjs'; import fs from 'fs';
const URL = process.env.URL, DEV = process.env.DEV || 'iphone15pro', SHOT = process.env.SHOTDIR || '../build_evidence/shots';
const b = await launch(); const { page } = await newPage(b, DEV, { throttle: false }); const R = { device: DEV, url: URL };
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.aoa?.state?.ready && document.getElementById('loading').classList.contains('done'), null, { timeout: 180000, polling: 500 });
await sleep(4000);
const win = (ms) => page.evaluate(async (ms) => { const a = window.aoa, f0 = a.frames, d0 = a.draws, t0 = performance.now(); await new Promise((r) => setTimeout(r, ms)); const s = (performance.now() - t0) / 1000; return { loops_per_s: +((a.frames - f0) / s).toFixed(1), draws_per_s: +((a.draws - d0) / s).toFixed(1) }; }, ms);
// render on demand
R.rod_idle_playing = await win(6000);
await page.evaluate(() => window.aoa.setPaused(true)); await sleep(1500); R.rod_paused = await win(6000);
await page.evaluate(() => { window.aoa.setPaused(false); }); 
await page.evaluate(() => { document.querySelector('.lk-rb.on')?.click(); }); await sleep(2500);   // sheet closed: still idle anim
R.rod_idle_sheet_closed = await win(6000);
// loop: deterministic sim of Instant Transmission for 14 s of pose time
R.loop_it = await page.evaluate(async () => { const a = window.aoa; await a.setPose('instant-transmission'); a.restart(); const ts = []; for (let i = 0; i < 420; i++) { const s = a.simStep(1 / 30); if (i % 15 === 0) ts.push(+s.t.toFixed(2)); } return { pose: a.state.pose, t_every_0_5s: ts }; });
R.restart = await page.evaluate(async () => { const a = window.aoa; for (let i = 0; i < 100; i++) a.simStep(1 / 30); const before = a.simStep(0).t; a.restart(); const after = a.simStep(0).t; return { before: +before.toFixed(2), after: +after.toFixed(2) }; });
await page.evaluate(() => { window.aoa.setTime(null); });
// Nana aura
try {
  await page.evaluate(() => window.aoa.setNana('nana')); await page.waitForFunction(() => window.aoa.state.ready && !document.getElementById('loading').classList.contains('show'), null, { timeout: 180000, polling: 500 });
  await sleep(9000); await page.screenshot({ path: `${SHOT}/nana_aura_${DEV}_a.png` }); await sleep(1700); await page.screenshot({ path: `${SHOT}/nana_aura_${DEV}_b.png` });
  R.nana = await page.evaluate(() => ({ pose: window.aoa.state.pose, nana: window.aoa.state.nana, probe: window.aoa.frameProbe() }));
} catch (e) { R.nana = 'FAIL ' + e.message.slice(0, 150); }
console.log(JSON.stringify(R, null, 1)); if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(R, null, 1));
await b.close();
