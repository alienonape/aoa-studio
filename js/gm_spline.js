// Spline baker for the GM clips: solves each key pose with the Poser (like bakeDance), then interpolates
// every bone with a cubic Hermite / Catmull-Rom spline (sign-continuous quaternions, renormalised) so velocity
// carries through the keys. Eases only at the clip start/end and at keys flagged 'hold'. Adds per-bone time
// offsets (overlapping action) and small procedural layers (breathing, hold micro-motion).
// def.loop: the last key equals the first; tangents, time offsets and breathing wrap so the loop is seamless.
import * as THREE from 'three';
const FPS = 30;
const GROUP_OFFSET = (n) => {                       // seconds: negative = leads, positive = trails
  if (/^(neck_0|head)/.test(n)) return -0.13;       // head & neck tip back before the mug arrives
  if (/^(clavicle_l|upperarm_l|upperarm_twist)/.test(n)) return -0.04;  // elbow leads the lift
  if (/^(hand_l|lowerarm_twist_0\d_l)/.test(n)) return 0.04;           // wrist trails
  if (/^(clavicle_r|upperarm_r|upperarm_twist_0\d_r)$/.test(n)) return -0.04;  // free arm: shoulder/elbow lead
  if (/^(hand_r|lowerarm_twist_0\d_r|(index|middle|ring|pinky|thumb)_0\d_r)$/.test(n)) return 0.07; // free hand trails (wave flop)
  if (/^spine_0[345]/.test(n)) return 0.05;                 // chest / shoulders follow
  return 0;
};
function solveKeys(def, body) {
  const P = body.poser, names = Object.keys(body.bones);
  const reset = () => { for (const [k, r] of Object.entries(body.rest)) { body.bones[k].quaternion.copy(r.q); body.bones[k].position.copy(r.p); } };
  const savedQ = P.stageQ.clone(); P.stageQ.identity();
  const stage = body.scene.parent, savedRot = stage.quaternion.clone(); stage.quaternion.identity(); stage.updateMatrixWorld(true);
  const keys = def.keys.map(([t, fn, flag]) => { reset(); P.lift = 0; body.scene.updateMatrixWorld(true); fn(P); P.finalize();
    return { t, hold: flag === 'hold', q: names.map((n) => body.bones[n].quaternion.clone()), lift: P.lift }; });
  reset(); P.stageQ.copy(savedQ); stage.quaternion.copy(savedRot); stage.updateMatrixWorld(true);
  return { names, keys };
}
// Hermite through scalar/vector samples with tangents; zero tangents at ends and on hold keys.
function tangents(ts, vals, holds, loop = false) {
  const n = ts.length, m = [];
  for (let i = 0; i < n; i++) {
    if (loop && (i === 0 || i === n - 1) && !holds[0]) {   // cyclic: neighbours are key 1 and key n-2 (one period apart)
      const dur = ts[n - 1] - ts[0]; m.push(vals[i].map((_, c) => (vals[1][c] - vals[n - 2][c]) / (ts[1] - ts[n - 2] + dur))); continue;
    }
    if (i === 0 || i === n - 1 || holds[i]) { m.push(vals[i].map(() => 0)); continue; }
    m.push(vals[i].map((_, c) => (vals[i + 1][c] - vals[i - 1][c]) / (ts[i + 1] - ts[i - 1])));
  }
  return m;
}
function hermite(ts, vals, m, t) {
  const n = ts.length; if (t <= ts[0]) return vals[0].slice(); if (t >= ts[n - 1]) return vals[n - 1].slice();
  let k = 0; while (k < n - 2 && ts[k + 1] <= t) k++;
  const h = ts[k + 1] - ts[k], u = (t - ts[k]) / h, u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  return vals[k].map((a, c) => h00 * a + h10 * h * m[k][c] + h01 * vals[k + 1][c] + h11 * h * m[k + 1][c]);
}
export function bakeSpline(def, body, layers = {}) {
  const { names, keys } = solveKeys(def, body);
  const ts = keys.map((k) => k.t), holds = keys.map((k) => k.hold), dur = def.duration, loop = !!def.loop;
  const breathT = loop ? dur / Math.max(1, Math.round(dur / 3.4)) : 3.4;   // whole breaths per loop
  const frames = Math.round(dur * FPS), times = new Float32Array(frames + 1);
  for (let f = 0; f <= frames; f++) times[f] = Math.min(dur, f / FPS);
  const tracks = [], q = new THREE.Quaternion(), add = new THREE.Quaternion(), ax = new THREE.Vector3();
  const hk = keys.filter((k) => k.hold).map((k) => k.t), holdSpan = hk.length >= 2 ? [hk[0], hk[hk.length - 1]] : null;
  names.forEach((n, i) => {
    // sign-continuous quaternion samples
    const vals = []; let prev = null;
    for (const k of keys) { const v = k.q[i].toArray(); if (prev && v[0] * prev[0] + v[1] * prev[1] + v[2] * prev[2] + v[3] * prev[3] < 0) for (let c = 0; c < 4; c++) v[c] = -v[c]; vals.push(v); prev = v; }
    const m = tangents(ts, vals, holds, loop), off0 = GROUP_OFFSET(n), out = new Float32Array((frames + 1) * 4);
    let last = null;
    for (let f = 0; f <= frames; f++) {
      const t = times[f];
      // head/neck lead on the way up but trail on the way down (never come forward while the mug is still on the lips)
      const ss = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
      let off = off0;
      if (holdSpan && /^(neck_0|head)/.test(n)) off = off0 + (0.08 - off0) * ss(holdSpan[0], holdSpan[1], t) * (loop ? 1 - ss(holdSpan[1] + 0.6, dur, t) : 1);   // lead -> trail, blended over the hold
      else if (holdSpan && off0 !== 0) off = off0 * (1 - ss(holdSpan[0] - 0.35, holdSpan[0], t) + ss(holdSpan[1], holdSpan[1] + 0.35, t)); // fade to 0 into the hold, back after
      const tb = loop ? (((t - off) % dur) + dur) % dur : Math.min(dur, Math.max(0, t - off));
      const v = hermite(ts, vals, m, tb); q.fromArray(v).normalize();
      // procedural layers (radians, about the bone's local axes)
      const breath = Math.sin(2 * Math.PI * t / breathT) * (layers.breath ?? 1);
      if (/^spine_0[35]$/.test(n)) q.multiply(add.setFromAxisAngle(ax.set(0, 0, 1), breath * 0.012));
      if (holdSpan && t > holdSpan[0] && t < holdSpan[1]) {
        const w = Math.sin(Math.PI * (t - holdSpan[0]) / (holdSpan[1] - holdSpan[0]));   // fades in/out over the hold
        if (n === 'head') q.multiply(add.setFromAxisAngle(ax.set(0, 0, 1), w * 0.02 * Math.sin(2 * Math.PI * 1.6 * t)));
        if (n === 'neck_01') q.multiply(add.setFromAxisAngle(ax.set(0, 0, 1), w * 0.015 * Math.sin(2 * Math.PI * 1.1 * t + 1)));
        if (n === 'hand_l') q.multiply(add.setFromAxisAngle(ax.set(1, 0, 0), w * 0.012 * Math.sin(2 * Math.PI * 0.9 * t)));
      }
      if (last && q.dot(last) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      q.toArray(out, f * 4); last = q.clone();
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, times, out));
  });
  // pelvis lift (anticipation dip) with the same spline
  const pel = body.bones.pelvis, pelRest = body.rest.pelvis.p;
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(pel.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  const pScale = 1 / pel.parent.getWorldScale(new THREE.Vector3()).y;
  const lv = keys.map((k) => [k.lift]), lm = tangents(ts, lv, holds, loop), pv = new Float32Array((frames + 1) * 3);
  for (let f = 0; f <= frames; f++) { const l = hermite(ts, lv, lm, times[f])[0] * pScale; pv[f * 3] = pelRest.x + up.x * l; pv[f * 3 + 1] = pelRest.y + up.y * l; pv[f * 3 + 2] = pelRest.z + up.z * l; }
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pv));
  return new THREE.AnimationClip(def.name, dur, tracks);
}
