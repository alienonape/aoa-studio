import { launch, newPage, sleep } from '/workspace/alienonape/site_audit_2026-10-24/tools/lib.mjs';
const b = await launch();
for (const dev of (process.env.DEVS||'fold_cover,iphone15pro,fold_open').split(',')) {
  const { page } = await newPage(b, dev, { throttle: false });
  await page.goto(process.env.URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.aoa?.state?.ready && document.getElementById('loading').classList.contains('done'), null, { timeout: 180000, polling: 500 });
  await sleep(2500);
  if (process.env.EVAL) { await page.evaluate(process.env.EVAL); await sleep(2500); }
  console.log(dev, JSON.stringify(await page.evaluate(() => Object.fromEntries(['.lk-locker','.lk-grab','.lk-lhead','.lk-transport','.lk-grid','.lk-card','.lk-actions','.lk-rail','.lk-wmpill'].map(s => { const e = document.querySelector('#lk ' + s); if (!e) return [s, null]; const r = e.getBoundingClientRect(); return [s, [r.x, r.y, r.width, r.height].map(Math.round).concat(s==='.lk-rail'?[e.scrollHeight, e.className]:[])]; })))));
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}_${dev}.png` });
  await page.context().close();
}
await b.close();
