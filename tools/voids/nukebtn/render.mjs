// Renders the NUKE button frames (transparent) → /tmp/nkb/fNN.png. node tools/voids/nukebtn/render.mjs [size]
import { chromium } from 'playwright'; import fs from 'fs';
const S = +(process.argv[2] || 384), out = '/tmp/nkb'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: S, height: S } })).newPage(); const log = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) log.push(m.text()); }); page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
await page.goto(`http://127.0.0.1:${process.env.PORT || 8231}/tools/voids/nukebtn/render.html?s=${S}`);
await page.waitForFunction(() => window.ready, null, { timeout: 120000 });
const angles = [0, 6, 13, 21, 30, 40, 50, 60, 70, 80, 90, 98];
const frames = [...angles.map((a) => [a, 0, 0]), [98, 0, 1], [98, 0.5, 1], [98, 1, 1]];
for (let i = 0; i < frames.length; i++) { const d = await page.evaluate((f) => window.frame(...f), frames[i]); fs.writeFileSync(`${out}/f${String(i).padStart(2, '0')}.png`, Buffer.from(d.split(',')[1], 'base64')); }
console.log('frames', frames.length, log.slice(0, 5).join('\n')); await b.close();
