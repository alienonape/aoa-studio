// teleport effect check per screen size: frames during tp-out / tp-in (arrive) and leave / home
import { chromium } from 'playwright'; import fs from 'fs';
const OUT = '/workspace/armtest/tp';
const VPS = (process.env.VPS || 'p390:390x844:t,l844:844x390:t,fold884:884x1104:t,fold412:412x915:t,tab820:820x1180:t,d1920:1920x1080,uw3840:3840x1080,uw5120:5120x1440').split(',').map((s) => { const [n, wh, t] = s.split(':'); const [w, h] = wh.split('x').map(Number); return { n, w, h, touch: t === 't' }; });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const R = {};
for (const V of VPS) {
  const ctx = await b.newContext({ viewport: { width: V.w, height: V.h }, hasTouch: V.touch, isMobile: V.touch }); const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto('http://127.0.0.1:8247/?id=3253&skin=Au.glb', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.aoa?.state?.ready && window.__aoaOpenArmory, null, { polling: 500 }); await page.waitForTimeout(1500);
  const v = await page.evaluate(() => document.querySelector('meta[name="aoa-build"]').content);
  await page.evaluate(async (v) => { window.__arm = (await import(`./js/armory.js?v=${v}`)).debug; window.aoa.armory.manual(true); }, v);
  const st = () => page.evaluate(() => [window.__arm.phase, +window.aoa.armory.poseTime.toFixed(2)]);
  const rec = []; R[V.n] = { rec, errs };
  const snap = async (nm) => { await page.evaluate(() => window.aoa.armory.step(1 / 30, true)); await page.waitForTimeout(150);
    const info = await page.evaluate(() => { const f = document.querySelector('.arm-fx'), r = f?.getBoundingClientRect(), im = f?.querySelector('img')?.getBoundingClientRect(); return { on: f?.classList.contains('on'), fx: r && [r.x, r.y, r.width, r.height].map(Math.round), logo: im && [im.x, im.y, im.width, im.height].map(Math.round), vw: innerWidth, vh: innerHeight, fl: f && getComputedStyle(f).getPropertyValue('--fl') }; });
    rec.push({ nm, ph: await st(), ...info }); await page.screenshot({ path: `${OUT}/${V.n}_${nm}.png` }); };
  // run until a phase reaches poseTime >= t, then snapshot
  const until = async (ph, t, nm) => { for (let k = 0; k < 600; k++) { const [p, pt] = await st(); if (p === ph && pt >= t) break; if (ph === 'in' && p === 'play') break; await page.evaluate(() => window.aoa.armory.step(1 / 30, false)); } await snap(nm); };
  await page.evaluate(() => window.__aoaOpenArmory());
  await until('out', 1.45, 'out_flash'); await until('in', 2.05, 'in_flash'); await until('in', 2.6, 'in_fade'); await until('play', 0, 'arrived');
  await page.evaluate(() => window.__arm.leave());
  await until('leave', 1.45, 'leave_flash'); await until('home', 2.05, 'home_flash'); await until('home', 2.6, 'home_fade');
  for (let k = 0; k < 120; k++) { if ((await st())[0] === 'studio') break; await page.evaluate(() => window.aoa.armory.step(1 / 30, false)); } await snap('studio');
  await ctx.close(); console.log(V.n, JSON.stringify(R[V.n].rec.map((r) => [r.nm, r.ph, r.on, r.fx, r.logo])), errs.length);
}
fs.writeFileSync(`${OUT}/tp.json`, JSON.stringify(R, null, 1)); await b.close();
