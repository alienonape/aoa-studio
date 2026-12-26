// [2026-10-25] EMOTES thumbnails: same renderer / size / settings as tools_test/mkthumbs.mjs (poseThumb 360x460 → webp q88),
// for the given ids. env: IDS (comma list), OUT (dir), URL
import { launch, newPage, sleep } from './lib.mjs';
import fs from 'fs'; import { execFileSync } from 'child_process';
const URL = process.env.URL || 'http://127.0.0.1:8102/?id=656&env=studio', OUT = process.env.OUT, IDS = process.env.IDS.split(',');
const b = await launch(); const { page } = await newPage(b, 'desktop', { throttle: false });
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.aoa?.state?.ready && window.aoa.state.body, null, { timeout: 300000, polling: 300 });
await sleep(4000);
for (const id of IDS) {
  const r = await page.evaluate(async (id) => { const bl = await window.aoa.poseThumb(id.split('@')[0], 360, 460, { heavy: true, t: id.includes('@') ? +id.split('@')[1] : null }); if (!bl) return null;
    const u = new Uint8Array(await bl.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return { t: bl.type, d: btoa(s) }; }, id);
  if (!r) { console.log('skip', id); continue; }
  const tmp = `/tmp/thumb_${id}.${r.t.includes('png') ? 'png' : 'webp'}`; fs.writeFileSync(tmp, Buffer.from(r.d, 'base64'));
  execFileSync('python3', ['-c', `from PIL import Image; im=Image.open('${tmp}').convert('RGBA'); im.save('${OUT}/${id}.webp','WEBP',quality=88,method=6)`]);
  console.log('ok', id, fs.statSync(`${OUT}/${id}.webp`).size);
}
await b.close();
