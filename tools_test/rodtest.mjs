// render-on-demand: browser rAF callbacks vs actual WebGL draws (aoa.draws) per second, in 3 states. env: URL, DEV
import { launch, newPage, sleep } from './lib.mjs';
const b = await launch(); const { page } = await newPage(b, process.env.DEV || 'iphone15pro', { throttle: false });
await page.goto(process.env.URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.aoa?.state?.ready && document.getElementById('loading').classList.contains('done'), null, { timeout: 180000, polling: 500 });
await sleep(4000);
const win = (label) => page.evaluate(async (label) => { let raf = 0, on = true; (function f() { if (!on) return; raf++; requestAnimationFrame(f); })();
  const d0 = window.aoa.draws, t0 = performance.now(); await new Promise((r) => setTimeout(r, 6000)); on = false; const s = (performance.now() - t0) / 1000;
  return { state: label, raf_per_s: +(raf / s).toFixed(1), draws_per_s: +((window.aoa.draws - d0) / s).toFixed(1) }; }, label);
const out = [];
out.push(await win('idle pose playing, sheet open'));
await page.evaluate(() => window.aoa.setPaused(true)); await sleep(1000); out.push(await win('paused'));
await page.evaluate(() => { document.querySelector('#lk .lk-x')?.click(); }); await sleep(1500); out.push(await win('paused, sheet closed'));
console.log(JSON.stringify(out));
await b.close();
