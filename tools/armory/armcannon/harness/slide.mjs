// foot-slide check: stance-foot (lower foot) world speed vs body speed, per gait
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 640, height: 360 } }); const page = await ctx.newPage(); page.setDefaultTimeout(600000);
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto('http://127.0.0.1:8247/?id=3253&skin=Au.glb', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.aoa?.state?.ready && window.__aoaOpenArmory, null, { polling: 500 }); await page.waitForTimeout(1500);
const v = await page.evaluate(() => document.querySelector('meta[name="aoa-build"]').content);
await page.evaluate(async (v) => { window.__arm = (await import(`./js/armory.js?v=${v}`)).debug; window.aoa.armory.manual(true); window.__aoaOpenArmory(); }, v);
for (let k = 0; k < 400; k++) { await page.evaluate(() => { for (let i = 0; i < 6; i++) window.aoa.armory.step(1 / 30); }); if (await page.evaluate(() => window.__arm.phase) === 'play') break; await page.waitForTimeout(50); }
const ALL = [['fwd_un', [0, 1], 0, 0], ['fwd_armed', [0, 1], 1, 0], ['back_armed', [0, -1], 1, 0], ['strafeR_armed', [1, 0], 1, 0], ['strafeL_armed', [-1, 0], 1, 0], ['diag_back_armed', [0.7, -0.7], 1, 0], ['crouchfwd_armed', [0, 1], 1, 1], ['crouchstrafe_armed', [1, 0], 1, 1], ['sprint_un', [0, 1], 0, 0, 1]];
const SEL = process.env.ONE || process.env.CASES; const cases = SEL ? ALL.filter((c) => SEL.split(',').includes(c[0])) : ALL;
const out = {}; if (process.env.ONE) await page.evaluate(() => { window.__dump = 1; });
for (const [nm, mv, armed, cr, run] of cases) {
  out[nm] = await page.evaluate(({ mv, armed, cr, run }) => {
    const a = window.__arm; if (run) { a.teleport(0, -1, 0); a.look(0, -0.1); } else { a.teleport(0, 3, Math.PI); a.look(Math.PI, -0.1); } a.G.crouch = !!cr;
    if (!armed && a.G.armed) a.unequip({ instant: true }); if (armed && !a.G.armed) a.equip({ instant: true });
    a.input({ move: mv, run: !!run }); for (let i = 0; i < (run ? 15 : 40); i++) window.aoa.armory.step(1 / 30, i > 10);
    const B = window.aoa.state.body.bones, V = B.foot_l.position.constructor; const fr = [];
    for (let i = 0; i < (run ? 28 : 60); i++) { window.aoa.armory.step(1 / 30, true); const l = B.foot_l.getWorldPosition(new V()), r = B.foot_r.getWorldPosition(new V()); fr.push({ l: [l.x, l.y, l.z], r: [r.x, r.y, r.z], p: [a.G.pos.x, a.G.pos.z], cr: a.LOCO?.crouch }); }
    a.input(null); for (let i = 0; i < 20; i++) window.aoa.armory.step(1 / 30);
    // contact skating: any foot within 1.5 cm of the lowest foot height → its horizontal world speed counts
    const y0 = Math.min(...fr.map((f) => Math.min(f.l[1], f.r[1]))); let cs = 0, cn = 0;
    for (let i = 1; i < fr.length; i++) for (const k of ['l', 'r']) if (fr[i][k][1] < y0 + 0.015 && fr[i - 1][k][1] < y0 + 0.015) { cs += Math.hypot(fr[i][k][0] - fr[i - 1][k][0], fr[i][k][2] - fr[i - 1][k][2]) * 30; cn++; }
    let ss = 0, bs = 0, n = 0; const ys = [];
    for (let i = 1; i < fr.length; i++) { const f = fr[i], g = fr[i - 1], st = f.l[1] < f.r[1] ? 'l' : 'r'; if (Math.abs(f.l[1] - f.r[1]) < 0.015) continue;
      ss += Math.hypot(f[st][0] - g[st][0], f[st][2] - g[st][2]) * 30; bs += Math.hypot(f.p[0] - g.p[0], f.p[1] - g.p[1]) * 30; n++; ys.push(Math.min(f.l[1], f.r[1])); }
    if (window.__dump) return fr.slice(0, 24).map((f) => [f.l[0] - f.p[0], f.l[1], f.l[2] - f.p[1], f.r[0] - f.p[0], f.r[1], f.r[2] - f.p[1], f.p[0], f.p[1]].map((x) => +x.toFixed(3)));
    return { contactSkate: +(cs / Math.max(1, cn)).toFixed(2), contactFrac: +(cn / (2 * fr.length - 2)).toFixed(2), bodySpeed: +(bs / n).toFixed(2), stanceFootSpeed: +(ss / n).toFixed(2), slideRatio: +(ss / bs).toFixed(2), minFootY: +Math.min(...ys).toFixed(3), maxStanceY: +Math.max(...ys).toFixed(3), n };
  }, { mv, armed, cr, run });
}
console.log(JSON.stringify(out, null, 0).replace(/},/g, '},\n'), errs);
await b.close();
