// preview stills: phone landscape (844x390 @2x), Au + HulK: mid-takeover (cine), equipped aiming (gameplay + hero 3/4)
import { chromium } from 'playwright';
const OUT = process.env.OUT || '/workspace/alienonape/armory_2026-10-30/preview';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const rep = {};
for (const [SKIN, TAG] of [['Au.glb', 'au'], ['HulK.glb', 'hulk']]) {
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000); const log = [];
  page.on('pageerror', (e) => log.push('PAGEERROR ' + e)); page.on('console', (m) => { if (m.type() === 'error') log.push(m.text().slice(0, 200)); });
  await page.goto(`http://127.0.0.1:8247/?id=3253&skin=${SKIN}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.aoa?.state?.ready && window.__aoaOpenArmory, null, { polling: 500 });
  await page.waitForTimeout(1500);
  const v = await page.evaluate(() => document.querySelector('meta[name="aoa-build"]').content);
  await page.evaluate(async (v) => { window.__arm = (await import(`./js/armory.js?v=${v}`)).debug; window.aoa.armory.manual(true); window.__aoaOpenArmory(); }, v);
  const step = (n, dt = 1 / 30, render = false) => page.evaluate(({ n, dt, render }) => { for (let i = 0; i < n; i++) window.aoa.armory.step(dt, render && i === n - 1); }, { n, dt, render });
  for (let k = 0; k < 400; k++) { await step(6); if (await page.evaluate(() => window.__arm.phase) === 'play') break; await page.waitForTimeout(50); }
  await page.evaluate(() => window.__arm.setTouch(true)); await step(20, 1 / 30, true);
  const shot = async (name) => { await step(1, 1 / 30, true); await page.waitForTimeout(450); await step(1, 1 / 30, true); await page.screenshot({ path: `${OUT}/armcannon_${TAG}_${name}.png` }); };
  rep[TAG] = { body: await page.evaluate(() => window.aoa.state.body?.file) };
  await page.evaluate(() => { const a = window.__arm; a.teleport(-6.0, 2.6, -Math.PI / 2); a.look(-Math.PI / 2, -0.08); });
  await step(2); await step(Math.round(0.93 * 30)); await shot('phone_landscape_mid_takeover');
  await step(40);
  await page.evaluate(() => { const a = window.__arm; a.teleport(-1.5, -3.5, Math.PI); }); await step(15);
  await page.evaluate(() => { const a = window.__arm, u = a.B.dummies.find((x) => x.st === 'up'); a.aimAt(u.x, 1.1, u.z); }); await step(20);
  await page.evaluate(() => window.__arm.fire()); await shot('phone_landscape_aiming');
  // hero 3/4 from the front-right (outer side → logo), the character aiming down range
  await page.evaluate(() => { const a = window.__arm; a.camHook = (cam, G) => { const f = [Math.sin(G.face), Math.cos(G.face)], r = [-Math.cos(G.face), Math.sin(G.face)];
    cam.position.set(G.pos.x + r[0] * 1.15 + f[0] * 1.35, 1.38, G.pos.z + r[1] * 1.15 + f[1] * 1.35); cam.lookAt(G.pos.x + r[0] * 0.25 + f[0] * 0.25, 1.18, G.pos.z + r[1] * 0.25 + f[1] * 0.25); cam.fov = 42; }; });
  await step(8); await page.evaluate(() => window.__arm.fire()); await shot('phone_landscape_equipped_hero');
  rep[TAG].log = log; await page.evaluate(() => { window.__arm.camHook = null; }); await ctx.close();
}
console.log(JSON.stringify(rep));
await b.close();
