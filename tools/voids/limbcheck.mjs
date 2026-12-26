// Zero-g limb clearance check: bone capsules (radii measured from each avatar's own skinned mesh) → arm/leg penetration
// into own torso/hips/head/thighs, arm↔arm, and avatar↔avatar, over emote times. node limbcheck.mjs [t0] [t1] [dt]
import { chromium } from 'playwright'; import fs from 'fs';
const [T0 = '5.2', T1 = '9', DT = '0.1'] = process.argv.slice(2);
const PORT = process.env.PORT || 8231, KEY = '0xf563fac20FE0f85E573fEFEe0013d5a2062A41d3';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 0.5 });
await ctx.addInitScript((a) => { localStorage.setItem('aoa.wallet', a); localStorage.setItem('aoa:sfx', 'off'); }, KEY);
const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(`http://127.0.0.1:${PORT}/?id=${process.env.TOKEN || 3253}&sfx=0&alwaysrender`);
await page.waitForFunction(() => window.aoa?.state?.ready, null, { timeout: 300000, polling: 500 });
await page.waitForFunction(() => aoa.wallet.holder && !aoa.wallet.checking, null, { timeout: 60000, polling: 500 }).catch(() => {});
await page.evaluate(() => aoa.setVoids('voids-nuke')); await page.waitForFunction(() => aoa.voidsScene(), null, { timeout: 180000, polling: 500 }); await page.waitForTimeout(1500);
await page.evaluate(() => {
  const V = (x, y, z) => ({ x, y, z }), sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const add = (a, b, s) => V(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s), cl = (x) => Math.max(0, Math.min(1, x));
  const ptSeg = (p, a, b) => { const ab = sub(b, a), t = cl(dot(sub(p, a), ab) / (dot(ab, ab) || 1)); const d = sub(p, add(a, ab, t)); return Math.sqrt(dot(d, d)); };
  const segSeg = (p1, q1, p2, q2) => { let best = 1e9; for (let i = 0; i <= 12; i++) { const p = add(p1, sub(q1, p1), i / 12); best = Math.min(best, ptSeg(p, p2, q2)); }
    for (let i = 0; i <= 12; i++) { const p = add(p2, sub(q2, p2), i / 12); best = Math.min(best, ptSeg(p, p1, q1)); } return best; };
  const SEG = { torsoLo: ['pelvis', 'spine_01'], torsoHi: ['spine_01', 'neck_01'], neck: ['neck_01', 'head'], head: ['head', 'head+'],
    thigh_l: ['thigh_l', 'calf_l'], thigh_r: ['thigh_r', 'calf_r'], calf_l: ['calf_l', 'foot_l'], calf_r: ['calf_r', 'foot_r'],
    uarm_l: ['upperarm_l', 'lowerarm_l'], elb_l: ['upperarm_l~', 'lowerarm_l'], elb_r: ['upperarm_r~', 'lowerarm_r'], farm_l: ['lowerarm_l', 'hand_l'], hand_l: ['hand_l', 'hand_l+'], uarm_r: ['upperarm_r', 'lowerarm_r'], farm_r: ['lowerarm_r', 'hand_r'], hand_r: ['hand_r', 'hand_r+'] };
  const OWN = { torsoLo: ['pelvis'], torsoHi: ['spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r'], neck: ['neck_01'], head: ['head'], thigh_l: ['thigh_l'], thigh_r: ['thigh_r'], calf_l: ['calf_l'], calf_r: ['calf_r'],
    uarm_l: ['upperarm_l'], farm_l: ['lowerarm_l'], hand_l: ['hand_l', 'index_01_l', 'middle_01_l', 'pinky_01_l', 'thumb_01_l'], uarm_r: ['upperarm_r'], farm_r: ['lowerarm_r'], hand_r: ['hand_r', 'index_01_r', 'middle_01_r', 'pinky_01_r', 'thumb_01_r'] };
  const avs = () => [aoa.state.body.scene, aoa.voidsScene()];
  const bones = (root) => { const m = {}; root.traverse((o) => { if (o.isBone && !m[o.name]) m[o.name] = o; }); return m; };
  const wp = (o) => { o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; return V(e[12], e[13], e[14]); };
  const ends = (B, s) => { let [a, c] = SEG[s]; const half = a.endsWith('~'); if (half) a = a.slice(0, -1); if (!B[a] || (!c.endsWith('+') && !B[c])) return null; const A = wp(B[a]); let C;
    if (c.endsWith('+')) { const n = c.slice(0, -1); const ch = B[n].children.find((x) => x.isBone); const P = wp(B[n]);
      if (ch && n.startsWith('hand')) { const Q = wp(B['middle_01_' + n.slice(-1)] || ch); C = add(P, sub(Q, P), 1.8); }
      else if (n === 'head') { const nk = wp(B.neck_01); C = add(P, sub(P, nk), 1.6); } else C = add(P, sub(wp(ch), P), 1); }
    else C = wp(B[c]); return half ? [add(A, sub(C, A), 0.5), C] : [A, C]; };
  // radii from the mesh: 80th pct distance of vertices (dominant bone owned by the segment) to the segment
  window.__lc = { radii: avs().map((root) => { const B = bones(root), d = {}; for (const s in SEG) d[s] = [];
    const segs = Object.fromEntries(Object.keys(SEG).map((s) => [s, ends(B, s)])); window.__lcMiss = (window.__lcMiss || []).concat(Object.keys(segs).filter((s) => !segs[s]));
    root.traverse((m) => { if (!m.isSkinnedMesh) return; const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count, step = Math.max(1, Math.floor(n / 6000));
      const tv = new m.geometry.attributes.position.array.constructor(3); const T = new (Object.getPrototypeOf(m.matrixWorld).constructor)(); const vv = { x: 0, y: 0, z: 0 };
      const v3 = new (Object.getPrototypeOf(m.position).constructor)();
      for (let i = 0; i < n; i += step) { let bi = 0, bw = -1; for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (w > bw) { bw = w; bi = si.getComponent(i, j); } }
        const bn = m.skeleton.bones[bi]?.name; const s = Object.keys(OWN).find((k) => OWN[k].includes(bn)); if (!s) continue;
        m.getVertexPosition(i, v3); v3.applyMatrix4(m.matrixWorld); if (segs[s]) d[s].push(ptSeg(V(v3.x, v3.y, v3.z), ...segs[s])); } });
    d.elb_l = d.uarm_l; d.elb_r = d.uarm_r; const r = {}; for (const s in d) { const a = d[s].sort((x, y) => x - y); r[s] = a.length ? a[Math.floor(a.length * 0.8)] : 0.04; } return r; }) };
  const ARM = (sd) => ['uarm_' + sd, 'farm_' + sd, 'hand_' + sd], BODY = ['torsoLo', 'torsoHi', 'neck', 'head', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r'];
  window.__lcRun = () => { const A = avs().map((root) => { const B = bones(root); return Object.fromEntries(Object.keys(SEG).map((s) => [s, ends(B, s)])); }), R = __lc.radii, hits = [];
    const test = (ka, sa, kb, sb, tag) => { if (!A[ka][sa] || !A[kb][sb]) return; const d = segSeg(...A[ka][sa], ...A[kb][sb]); const pen = R[ka][sa] + R[kb][sb] - d; hits.push([tag, ka, sa, kb, sb, +pen.toFixed(3)]); };
    for (const k of [0, 1]) for (const sd of ['l', 'r']) { const o = sd === 'l' ? 'r' : 'l';
      for (const a of ['farm_' + sd, 'hand_' + sd]) for (const s of BODY) test(k, a, k, s, 'self');
      test(k, 'elb_' + sd, k, 'head', 'self'); test(k, 'elb_' + sd, k, 'torsoHi', 'self'); test(k, 'elb_' + sd, k, 'torsoLo', 'self');
      for (const a of ARM(sd)) for (const c of ARM(o)) if (sd === 'l') test(k, a, k, c, 'arms'); }
    const PS = Object.keys(SEG).filter((s) => !s.startsWith('elb')); for (const a of PS) for (const c of PS) test(0, a, 1, c, 'pair');
    return hits; };
});
const radii = await page.evaluate(() => __lc.radii); console.log('missing', await page.evaluate(() => window.__lcMiss)); console.log('radii', JSON.stringify(radii));
const out = []; let worst = {};
for (let t = +T0; t <= +T1 + 1e-6; t += +DT) {
  const h = await page.evaluate(async (t) => { aoa.setTime(t); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return __lcRun(); }, t);
  const bad = h.filter((x) => x[5] > 0); out.push({ t: +t.toFixed(2), bad });
  for (const x of h) { const key = x.slice(0, 5).join(':'); if (!worst[key] || x[5] > worst[key][0]) worst[key] = [x[5], +t.toFixed(2)]; }
  if (bad.length) console.log(t.toFixed(2), bad.map((x) => `${x[0]} ${x[1]}.${x[2]}→${x[3]}.${x[4]} ${x[5]}`).join(' | '));
  if (process.env.SHOTS && process.env.SHOTS.split(',').some((s) => Math.abs(+s - t) < 1e-6)) await page.screenshot({ path: `/tmp/lc_t${t.toFixed(2)}.png` });
}
const W = Object.entries(worst).sort((a, b) => b[1][0] - a[1][0]).slice(0, 14); console.log('closest', JSON.stringify(W));
fs.writeFileSync('/tmp/limbcheck.json', JSON.stringify({ radii, out, worst }));
console.log('frames', out.length, 'with clips', out.filter((o) => o.bad.length).length, 'errs', errs.slice(0, 3)); await b.close();
