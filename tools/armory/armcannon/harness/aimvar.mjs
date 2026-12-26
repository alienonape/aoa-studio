// aim-view camera variants (camHook override) → pick the over-the-shoulder framing where the cannon reads
import { chromium } from 'playwright';
const OUT = '/workspace/armtest/aimvar'; (await import('fs')).mkdirSync(OUT, { recursive: true });
const VAR = JSON.parse(process.env.VAR || '[["A",0.5,0,2.35,1],["B",0.85,0.12,2.0,0.88],["C",-0.55,0.1,2.0,0.9],["D",1.0,0.2,1.8,0.85]]');
const VPS = (process.env.VPS || 'l844:844x390:t,d1920:1920x1080').split(',').map((s) => { const [n, wh, t] = s.split(':'); const [w, h] = wh.split('x').map(Number); return { n, w, h, touch: t === 't' }; });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const V of VPS) {
  const ctx = await b.newContext({ viewport: { width: V.w, height: V.h }, hasTouch: V.touch, isMobile: V.touch }); const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  await page.goto(`http://127.0.0.1:8247/?id=3253&skin=${process.env.SKIN || 'Au.glb'}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.aoa?.state?.ready && window.__aoaOpenArmory, null, { polling: 500 }); await page.waitForTimeout(1500);
  const v = await page.evaluate(() => document.querySelector('meta[name="aoa-build"]').content);
  await page.evaluate(async (v) => { window.__arm = (await import(`./js/armory.js?v=${v}`)).debug; window.aoa.armory.manual(true); window.__aoaOpenArmory(); }, v);
  const step = (n, r = false) => page.evaluate(({ n, r }) => { for (let i = 0; i < n; i++) window.aoa.armory.step(1 / 30, r && i === n - 1); }, { n, r });
  for (let k = 0; k < 400; k++) { await step(6); if (await page.evaluate(() => window.__arm.phase) === 'play') break; await page.waitForTimeout(50); }
  if (V.touch) await page.evaluate(() => window.__arm.setTouch(true));
  await page.evaluate(() => { const a = window.__arm; a.equip({ instant: true }); a.teleport(-1.5, -3.5, Math.PI); }); await step(20);
  await page.evaluate(() => { const a = window.__arm, u = a.B.dummies.find((x) => x.st === 'up'); a.aimAt(u.x, 1.1, u.z); }); await step(20);
  for (const [nm, ox, oy, d, fm, cu, cl] of VAR) {
    await page.evaluate(({ cu, cl }) => { window.__arm.aimCU = cu || null; window.__arm.aimCL = cl || null; }, { cu, cl });
    await page.evaluate(({ ox, oy, d, fm, hook }) => { const a = window.__arm; a.camHook = !hook ? null : (cam, G) => { const T = window.aoa.armory.three || {}; const y = G.camYaw, p = G.camPitch; const dir = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)], r = [-Math.cos(y), Math.sin(y)];
      const t = [G.pos.x + r[0] * ox, 1.48 + oy, G.pos.z + r[1] * ox]; cam.position.set(t[0] - dir[0] * d, t[1] - dir[1] * d, t[2] - dir[2] * d); cam.lookAt(t[0] + dir[0], t[1] + dir[1], t[2] + dir[2]); cam.fov *= fm; }; }, { ox, oy, d, fm, hook: !nm.startsWith('live') });
    await step(2); await page.evaluate(() => window.__arm.fire()); await step(1, true); await page.waitForTimeout(300); await step(1, true);
    await page.screenshot({ path: `${OUT}/${V.n}_${nm}.png` });
  }
  await ctx.close();
}
await b.close();
