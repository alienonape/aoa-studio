import { launch, newPage, sleep } from './lib.mjs';
const b = await launch(); const out = {};
for (const q of ['?env=grid', '?env=studio', '?env=abduction&pose=ki-charge']) {
  const { page, log } = await newPage(b, 'iphone15pro', { throttle: false });
  await page.goto('http://127.0.0.1:8102/' + q, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.aoa?.state?.ready, null, { timeout: 180000, polling: 500 }); await sleep(2000);
  out[q] = await page.evaluate(() => ({ env: aoa.state.env, pose: aoa.state.pose, url: location.search, scenes: aoa.catalog().envs.map((e) => e.name), poses: aoa.catalog().poses.map((p) => p.id), rail: [...document.querySelectorAll('.lk-rb span')].map((s) => s.textContent) }));
  out[q].errors = log?.filter?.((l) => /error/i.test(l.type || l)).slice(0, 5);
  await page.context().close();
}
console.log(JSON.stringify(out, null, 1)); await b.close();
