// arm cannon self-check: deterministic stepping, screenshots of the equip cinematic / aim / walk / crouch per viewport
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.env.OUT || '/workspace/armtest/out', SKIN = process.env.SKIN || 'Au.glb', TAG = process.env.TAG || 'au';
const VPS = (process.env.VPS || 'landscape:844x390:t').split(',').map((s) => { const [n, wh, t] = s.split(':'); const [w, h] = wh.split('x').map(Number); return { n, w, h, touch: t === 't' }; });
const SHOTS = (process.env.SHOTS || 'cine,aim').split(',');
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = {};
for (const V of VPS) {
  const ctx = await b.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: 1, hasTouch: V.touch, isMobile: V.touch });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000); const log = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) log.push(m.type() + ': ' + m.text().slice(0, 300)); });
  page.on('pageerror', (e) => log.push('PAGEERROR ' + e));
  page.on('response', (r) => { if (r.status() >= 400) log.push('HTTP ' + r.status() + ' ' + r.url()); });
  await page.goto(`http://127.0.0.1:8247/?id=3253&skin=${SKIN}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.aoa?.state?.ready && window.__aoaOpenArmory, null, { polling: 500 });
  await page.waitForTimeout(1500);
  const v = await page.evaluate(() => document.querySelector('meta[name="aoa-build"]').content);
  await page.evaluate(async (v) => { window.__arm = (await import(`./js/armory.js?v=${v}`)).debug; window.aoa.armory.manual(true); window.__aoaOpenArmory(); }, v);
  const step = (n, dt = 1 / 30, render = false) => page.evaluate(({ n, dt, render }) => { for (let i = 0; i < n; i++) window.aoa.armory.step(dt, render && i === n - 1); }, { n, dt, render });
  for (let k = 0; k < 400; k++) { await step(6); const ph = await page.evaluate(() => window.__arm.phase); if (ph === 'play') break; await page.waitForTimeout(50); }
  if (V.touch) await page.evaluate(() => window.__arm.setTouch(true));
  await step(20, 1 / 30, true);
  const shot = async (name) => { await step(1, 1 / 30, true); if (process.env.WAITMS) await page.waitForTimeout(+process.env.WAITMS); await page.screenshot({ path: `${OUT}/${TAG}_${V.n}_${name}.png` }); };
  const R = report[V.n] = { body: await page.evaluate(() => window.aoa.state.body?.file) };
  if (SHOTS.includes('pre')) { await page.evaluate(() => window.__arm.teleport(-4.6, 2.6, -Math.PI / 2)); await page.evaluate(() => window.__arm.look(-Math.PI / 2 + 0.5, -0.1)); await step(20); await shot('rack'); }
  // equip at the rack (walk-in trigger), with cinematic
  await page.evaluate(() => { const a = window.__arm; a.teleport(-6.0, 2.6, -Math.PI / 2); a.look(-Math.PI / 2, -0.08); });
  await step(2);
  R.cine = await page.evaluate(() => !!window.__arm.cine);
  const cineT = (process.env.CINET || '0.3,0.6,0.8,1.0,1.2,1.45,1.7,2.0').split(',').map(Number);
  let t = 0;
  for (const tt of cineT) { const n = Math.round((tt - t) * 30); if (n > 0) await step(n); t = tt; if (SHOTS.includes('cine')) await shot('cine_' + tt.toFixed(2)); (R.cl ||= []).push(await page.evaluate((tt) => { const a = window.__arm, c = a.cine, f = (v) => v ? v.toArray().map((x) => +x.toFixed(2)) : null; return { tt, cam: f(a.G.cam.position), look: c && f(c.look), ccam: c && f(c.cam), face: +a.G.face.toFixed(2), d: c?.pick && f(c.pick.d), k: c?.pick?.k, pos: f(a.G.pos) }; }, tt)); if (process.env.PROBE && tt === 1.2) { R.probe = await page.evaluate(() => { const b = window.aoa.state.body.bones; const o = {}; for (const k of ['hand_r', 'hand_l', 'lowerarm_r']) { const v = b[k].getWorldPosition(new b[k].position.constructor()); o[k] = [v.x, v.y, v.z].map((x) => +x.toFixed(3)).concat([+b[k].scale.x.toFixed(3)]); } return o; });
    for (const [nm, bn] of [['probe_l', 'hand_l'], ['probe_r1', 'hand_r'], ['probe_la', 'lowerarm_r']]) { await page.evaluate((bn) => { window.__arm.probe = (b) => b[bn].scale.setScalar(bn === 'hand_r' ? 1 : 0.01); }, bn); await shot(nm); await page.evaluate(() => { window.__arm.probe = null; }); } } }
  R.afterCine = await page.evaluate(() => ({ cine: !!window.__arm.cine, armed: window.__arm.G.armed, grow: window.__arm.G.grow, hs: window.__arm.G.handS }));
  // aim at a target from the range
  await page.evaluate(() => { const a = window.__arm; a.teleport(-1.5, -3.5, Math.PI); });
  await step(15);
  await page.evaluate(() => { const a = window.__arm, u = a.B.dummies.find((x) => x.st === 'up'); a.aimAt(u.x, 1.1, u.z); });
  await step(15);
  if (SHOTS.includes('aim')) await shot('aim');
  R.fire = await page.evaluate(() => window.__arm.fire());
  await step(1); if (SHOTS.includes('fire')) await shot('fire');
  if (SHOTS.includes('walk')) {
    // side views: strafe +x past a fixed camera (armed faces the aim, unarmed faces travel), reset between clips
    const go = (mv, crouch, un) => page.evaluate(({ mv, crouch, un }) => { const a = window.__arm; a.teleport(-3.5, 1.0, Math.PI); a.look(Math.PI, -0.1); a.G.crouch = crouch; if (un && a.G.armed) a.unequip({ instant: true }); if (!un && !a.G.armed) a.equip({ instant: true }); a.input(mv ? { move: mv } : null); }, { mv, crouch, un });
    const probe = () => page.evaluate(() => { const b = window.aoa.state.body.bones, V = b.hand_r.position.constructor; const o = {}; for (const k of ['pelvis', 'head', 'calf_l', 'foot_l', 'foot_r']) o[k] = +b[k].getWorldPosition(new V()).y.toFixed(3); return o; });
    R.walk = {};
    if (process.env.CAMSIDE) await page.evaluate(() => { window.__arm.camHook = (cam, G) => { const f = [Math.sin(G.face), Math.cos(G.face)], r = [-Math.cos(G.face), Math.sin(G.face)];
      cam.position.set(G.pos.x + f[0] * 2.2 - r[0] * 2.2, 0.85, G.pos.z + f[1] * 2.2 - r[1] * 2.2); cam.lookAt(G.pos.x, 0.62, G.pos.z); cam.fov = 45; }; });
    for (const [nm, mv, cr, un] of [['walk', [1, 0], false, false], ['crouchwalk', [1, 0], true, false], ['crouch', null, true, false], ['walkun', [1, 0], false, true], ['crouchwalkun', [1, 0], true, true], ['crouchun', null, true, true]]) {
      await go(mv, cr, un); await step(18); for (let i = 0; i < 3; i++) { await step(5); await shot(nm + i); } R.walk[nm] = await probe(); }
    await page.evaluate(() => { const a = window.__arm; a.camHook = null; a.input(null); a.G.crouch = false; if (!a.G.armed) a.equip({ instant: true }); }); await step(20);
  }
  if (SHOTS.includes('unequip')) {
    await page.evaluate(() => { const a = window.__arm; a.teleport(0, 2, Math.PI); a.look(Math.PI, -0.08); a.toggleWeapon(); }); t = 0;
    for (const tt of (process.env.UNT || '0.3,0.55,0.8,1.1,1.4').split(',').map(Number)) { const n = Math.round((tt - t) * 30); if (n > 0) await step(n); t = tt; await shot('unequip_' + tt.toFixed(2)); }
    R.afterUn = await page.evaluate(() => ({ armed: window.__arm.G.armed, hs: window.__arm.G.handS }));
  }
  if (SHOTS.includes('wheel')) { await page.evaluate(() => { window.__arm.teleport(0, 2, Math.PI); window.__arm.look(Math.PI, -0.08); }); await step(45); await page.click('.arm-emote', { timeout: 8000 }); await page.waitForTimeout(500); await shot('wheel'); R.wheel = await page.evaluate(() => { const r = document.querySelector('.wheel, [class*=wheel]')?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height].map(Math.round) : null; }); await page.keyboard.press('Escape'); await page.mouse.click(5, V.h / 2); await page.waitForTimeout(300); }
  if (SHOTS.includes('hud')) { R.hud = await page.evaluate(() => { const o = {}; for (const sel of ['.arm-top', '.arm-holster', '.arm-fire', '.arm-stick', '.arm-ammo', '.arm-cine', '.arm-cross', '.arm-emote', '.arm-leave']) { const e = document.querySelector(sel); if (!e) { o[sel] = null; continue; } const r = e.getBoundingClientRect(); o[sel] = [r.x, r.y, r.right, r.bottom].map(Math.round).concat(getComputedStyle(e).display === 'none' ? ['hidden'] : []); } o.fov = window.__arm.G.cam.fov; o.aspect = innerWidth / innerHeight; return o; }); }
  R.log = log.slice(0, 12);
  await ctx.close();
}
console.log(JSON.stringify(report, null, 1));
await b.close();
