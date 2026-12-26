// Deterministic ARMORY preview capture: manual stepping (fixed dt) + per-frame screenshots, SFX events logged for an offline mix.
// usage: node capture.mjs <outdir> <startFrame> <endFrame>   (frames before start are simulated without rendering)
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2], S0 = +process.argv[3] || 0, S1 = +process.argv[4] || 1e9, FPS = 24, MAXF = 60 * FPS;
const KEYMASTER = '0xf563fac20FE0f85E573fEFEe0013d5a2062A41d3';   // simulated holder, local only (unlocks the dances)
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await ctx.addInitScript((a) => {
  try { localStorage.setItem('aoa.wallet', a); localStorage.setItem('aoa:sfx', 'on'); localStorage.removeItem('aoa:armory:seen'); } catch {}
  let s = 1234567; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };   // seeded → shards agree
}, KEYMASTER);
const page = await ctx.newPage(); page.setDefaultTimeout(900000);
const errs = []; page.on('pageerror', (e) => errs.push('PAGEERROR ' + e)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
await page.goto('http://127.0.0.1:8247/?id=3253' + (process.env.CPR ? '&cpr=' + process.env.CPR : ''), { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.aoa?.state?.ready && window.__aoaWheel, null, { polling: 500 });
await page.waitForFunction(() => window.aoa.wallet.holder && !window.aoa.wallet.checking, null, { timeout: 90000, polling: 500 }).catch(() => errs.push('wallet not holder'));
await page.waitForTimeout(3000);
const v = await page.evaluate(() => document.querySelector('meta[name="aoa-build"]').content);
await page.evaluate(async ({ v, FPS }) => {
  const A = window.aoa, M = (await import(`./js/armory.js?v=${v}`)).debug, W = window.__aoaWheel, S = A.armory.sfx, LOG = window.__sfxLog = []; window.__arm = M;
  let clock = 0;
  Object.defineProperty(S, 'ready', { get: () => true, configurable: true });
  S.play = (url, o = {}) => { const e = { url, t: clock + (o.when || 0), gain: o.gain ?? 1, offset: o.offset || 0, loop: !!o.loop, fi: o.fadeIn || 0, stop: null }; LOG.push(e);
    const h = { dead: false, stop(f = 0.25) { if (e.stop == null) e.stop = clock + f; h.dead = true; } }; return h; };
  A.armory.manual(true);
  const PR = +(new URLSearchParams(location.search).get('cpr') || 0); if (PR) { const r = A.armory.three.renderer, sp = r.setPixelRatio.bind(r); r.setPixelRatio = () => sp(PR); sp(PR); dispatchEvent(new Event('resize')); }
  const $ = (q) => document.querySelector(q), ctr = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const angLerp = (a, b, k) => { let d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a + d * k; };
  // finger / tap ripple + virtual stick visuals (the capture drives the game through debug.input, so draw the touch cues ourselves)
  const tapEl = document.createElement('div'); tapEl.style.cssText = 'position:fixed;z-index:99999;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;border:3px solid #7cff4f;background:rgba(124,255,79,.25);pointer-events:none;opacity:0;left:0;top:0';
  document.body.append(tapEl);
  const tap = (x, y, k) => { tapEl.style.left = x + 'px'; tapEl.style.top = y + 'px'; tapEl.style.opacity = k <= 0 || k >= 1 ? 0 : String(1 - k); tapEl.style.transform = `scale(${0.6 + k * 1.2})`; };
  const stick = (on, dx = 0, dy = 0) => { const s = $('.arm-stick'), kn = $('.arm-knob'); if (!s) return; if (on) { s.classList.add('on'); s.style.left = '250px'; s.style.top = '820px'; kn.style.transform = `translate(${dx * 52}px,${dy * 52}px)`; } else { s.classList.remove('on'); s.style.left = s.style.top = ''; kn.style.transform = ''; } };
  const press = (sel, on) => { const e = $(sel); if (e) e.classList.toggle('on', on); };
  const ph = () => document.documentElement.dataset.armory || 'studio';
  // scripted run
  const D = { st: 'studio', t0: 0, k: 0, tg: null, n: 0, aim: null };
  const go = (st, t) => { D.st = st; D.t0 = t; D.k = 0; };
  const aimSol = (x, y, z) => { const G = M.G, y0 = G.camYaw, p0 = G.camPitch; M.aimAt(x, y, z); const r = [G.camYaw, G.camPitch]; G.camYaw = y0; G.camPitch = p0; return r; };
  const nextTarget = () => { const du = M.B.dummies.filter((d) => d.st === 'up'), dr = M.B.drones.filter((d) => d.st === 'up');
    const L = D.n % 2 === 0 ? [...du.map((d) => ['du', d]), ...dr.map((d) => ['dr', d])] : [...dr.map((d) => ['dr', d]), ...du.map((d) => ['du', d])]; return L[0] || null; };
  const tpos = (t) => t[0] === 'du' ? [t[1].x, 1.1, t[1].z] : t[1].g.position.toArray();
  window.__dir = (i, render) => {
    const t = i / FPS, T = t - D.t0; clock = t; const G = M.G;
    if (D.st === 'studio') {
      const [x, y] = ctr($('.lk-armbtn'));
      if (T > 0.5) tap(x, y, (T - 0.5) / 0.45);
      if (T > 0.65 && !D.k) { D.k = 1; $('.lk-armbtn').classList.add('on'); window.__aoaOpenArmory(); }
      if (T > 1.0) { tap(0, 0, 1); go('tp', t); }
    } else if (D.st === 'tp') { if (ph() === 'play') { M.setTouch(true); go('look', t); } }
    else if (D.st === 'look') {   // banner + first-visit hint, slow look around
      M.input({ look: [-40, 0] });
      if (T > 0.3) go('rack', t);
    } else if (D.st === 'rack') { // walk → sprint to the gun rack
      const want = Math.atan2(-6.2 - G.pos.x, 2.6 - G.pos.z); G.camYaw = angLerp(G.camYaw, want, 0.12); G.camPitch += (-0.12 - G.camPitch) * 0.1;
      const run = T > 0.9; M.input({ move: [0, 1], run }); stick(true, 0, -1);
      if (G.armed || T > 5) { if (!G.armed) M.equip(); M.input(null); stick(false); go('equipped', t); D.ce = null; }
    } else if (D.st === 'equipped') {   // the equip cinematic runs (input locked); then swing toward the range
      if (M.cine) D.ce = t; else { const U = t - (D.ce ?? D.t0); G.camYaw = angLerp(G.camYaw, 2.75, sm(U / 0.4) * 0.22); if (U > 0.4) go('range', t); }
    } else if (D.st === 'range') { // sprint + hop to the firing line
      if (D.wp == null) D.wp = 0; const WP = [[-2.6, 1.2], [-2.4, -3.1]], w = WP[D.wp]; if (D.wp === 0 && Math.hypot(G.pos.x - w[0], G.pos.z - w[1]) < 0.8) D.wp = 1;   // around the pillar, not past it
      const want = Math.atan2(w[0] - G.pos.x, w[1] - G.pos.z); G.camYaw = angLerp(G.camYaw, want, 0.15);
      M.input({ move: [0, 1], run: T > 0.3, jump: Math.abs(T - 0.75) < 0.5 / FPS }); stick(true, 0, -1);
      if (Math.abs(T - 0.75) < 0.5 / FPS) press('.arm-jump', true); if (T > 0.95) press('.arm-jump', false);
      if (G.pos.z < -3.0 || T > 3) { M.input(null); stick(false); press('.arm-jump', false); go('shoot', t); }
    } else if (D.st === 'shoot') {   // 9 shots: swing onto a target, fire, next; reload after 6
      if (!D.tg) { D.tg = nextTarget(); D.k = T; D.from = [G.camYaw, G.camPitch]; }
      const dur = D.n === 0 ? 0.4 : 0.26, u = sm((T - D.k) / dur);
      if (D.tg) { const [yy, pp] = aimSol(...tpos(D.tg)); G.camYaw = angLerp(D.from[0], yy, u); G.camPitch = D.from[1] + (pp - D.from[1]) * u; }
      if (D.tg && T - D.k >= dur && !D.fired) { D.fired = T; const [yy, pp] = aimSol(...tpos(D.tg)); G.camYaw = yy; G.camPitch = pp; M.input({ fire: true }); press('.arm-fire', true); }
      else M.input(null);
      if (D.fired && T - D.fired > 0.12) press('.arm-fire', false);
      if (D.fired && T - D.fired > 0.2) { D.n++; D.tg = null; D.fired = 0;
        if (D.n >= 4) go('unequip', t); }
    } else if (D.st === 'unequip') {   // holster: tap the weapon button → the reverse (unequip) forearm cinematic plays
      const hb = $('.arm-holster'); if (hb && T < 0.5) { const [x, y] = ctr(hb); tap(x, y, T / 0.45); }
      if (!D.k && T > 0.15) { D.k = 1; if (hb) hb.classList.add('on'); M.toggleWeapon(); }
      if (D.k && T > 0.35 && hb) hb.classList.remove('on');
      if (D.k && M.cine) D.ce = t; else if (D.k && T > 0.4 && t - (D.ce ?? t) > 0.35) { tap(0, 0, 1); go('wheel', t); }
    } else if (D.st === 'reload') { if (T > 0.15) press('.arm-reload', false); if (T > 1.45) { D.st = 'shoot'; D.t0 = t; D.k = 0; } }
    else if (D.st === 'wheel') {   // hold the top EMOTE icon, slide to slot 2 (Hype Dance), release
      const [x, y] = ctr($('.arm-emote'));
      if (!D.k && T > 0.25) { D.k = 1; W.begin(x, y, 'armory'); D.wx = x; D.wy = y; }
      if (D.k) { const u = sm((T - 0.45) / 0.45), slot = W.isLocked(W.items().get(W.slots[2])) ? 4 : 2, a = slot * Math.PI / 4; W.move(D.wx + Math.sin(a) * 95 * u, D.wy - Math.cos(a) * 95 * u); tap(D.wx + Math.sin(a) * 95 * u, D.wy - Math.cos(a) * 95 * u, 0.3); }
      if (D.k && T > 1.3) { tap(0, 0, 1); W.end(); go('dance', t); }
    } else if (D.st === 'dance') { G.camYaw = angLerp(G.camYaw, G.face + Math.PI, 0.04); if (T > 1.35) { const [x, y] = ctr($('.arm-leave')); tap(x, y, 0.2); press('.arm-leave', true); M.leave(); go('home', t); } }
    else if (D.st === 'home') { if (T > 0.3) tap(0, 0, 1); if (ph() === 'studio') go('end', t); }
    else if (D.st === 'end') { if (T > 0.5) return 'done'; }
    A.armory.step(1 / FPS, render);
    return D.st;
  };
}, { v, FPS });
const meta = [];
let i = 0, st = '', prev = '';
for (; i < Math.min(S1, MAXF); i++) {
  const render = i >= S0;
  st = await page.evaluate(([i, r]) => window.__dir(i, r), [i, render]);
  if (st !== prev) { console.log('state', i, (i / FPS).toFixed(2), st, await page.evaluate(() => [document.documentElement.dataset.armory, window.aoa.state.pose, window.__aoaWheel.open, JSON.stringify(window.__arm?.G?.pos)])); prev = st; }
  if (st === 'done') break;
  if (render) { await page.screenshot({ path: `${OUT}/f${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 90 }); meta.push([i, st]); if (i % 24 === 0) console.log(new Date().toISOString().slice(11, 19), 'frame', i, st); }
}
const log = await page.evaluate(() => window.__sfxLog);
fs.writeFileSync(`${OUT}/run_${S0}.json`, JSON.stringify({ S0, S1, last: i, done: st === 'done', fps: FPS, meta, sfx: log, errs }, null, 1));
console.log('finished at', i, st, 'errors', errs.length);
await b.close();
