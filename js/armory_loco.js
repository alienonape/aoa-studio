// ── ARMORY clip locomotion (ar202611111, retuned ar202611181900) ─────────────────────────────────────────────────────────────────────────────
// Real authored walk / jog / sprint / idle / crouch / jump clips instead of procedural legs. Source clips: Quaternius
// "Universal Animation Library" (CC0 1.0, public domain), taken from the copy bundled in pmndrs/ecctrl (MIT) and stripped
// to the 10 clips we use (assets/armory/ual_loco.glb, rotation tracks + hips translation, no mesh).
// The clips are retargeted at runtime onto the live AoA (UE-style, 89-bone) skeleton:
//   1. source T-pose is calibrated bone-by-bone so every mapped limb points where the AoA bind pose points;
//   2. each frame's source world rotation delta (vs that calibrated pose) is applied to the AoA bind world rotation,
//      in a shared character frame (left / up / fwd measured from each rig's shoulders);
//   3. clips are baked once per body to local quaternions (30 fps) + a per-frame ground lift (lowest foot on the floor),
//      and the stride length per cycle is measured on the AoA legs, so the gait phase advances with ground speed
//      (planted feet, no foot slide).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const URL = 'assets/armory/ual_loco.glb';
// [ar202611191300] human locomotion: walk / jog / run / idle are real motion capture (CMU Graphics Lab Motion Capture
// Database, mocap.cs.cmu.edu — free for any use; BVH conversion by B. Hahne): one clean gait cycle per take (35_01 walk,
// 35_17 jog, 35_22 run, 137_28 standing idle), cut heel-strike to heel-strike, made seamless and in place (the hips keep
// their sway, surge and bob), assets/armory/cmu_loco.glb. Crouch and jump stay on the UAL clips.
const CMU_URL = 'assets/armory/cmu_loco.glb';
const MAP_CMU = [['Hips', 'pelvis'], ['LowerBack', 'spine_01'], ['Spine', 'spine_03'], ['Spine1', 'spine_05'], ['Neck', 'neck_01'], ['Head', 'head']];
for (const [s, t] of [['Left', 'l'], ['Right', 'r']]) MAP_CMU.push([`${s}Shoulder`, `clavicle_${t}`], [`${s}Arm`, `upperarm_${t}`], [`${s}ForeArm`, `lowerarm_${t}`], [`${s}Hand`, `hand_${t}`],
  [`${s}UpLeg`, `thigh_${t}`], [`${s}Leg`, `calf_${t}`], [`${s}Foot`, `foot_${t}`], [`${s}ToeBase`, `ball_${t}`]);
// mocap carriage: the subjects walk / run naturally upright; only part of the head's mean pitch is removed (the AoA head is
// big and its neck short, a real person's slight chin-down reads as looking at the floor)
const CMU_SOFT = { clavicle_l: 0.6, clavicle_r: 0.6 };   // shoulders hang as authored, 60 % of the mocap shrug rides on top
const CMU_DEMEAN = { neck_01: 1, head: 1, clavicle_l: 1, clavicle_r: 1 };   // head carried as authored (stable), the mocap's own motion rides on top
const CMU_RUN_BOB = 0.8;
// idle: torso / head / shoulders carried at the AoA rest pose (upright), the clip's breathing and small shifts ride on top
const IDL_DEMEAN = { pelvis: 1, spine_01: 1, spine_03: 1, spine_05: 1, neck_01: 1, head: 1, clavicle_l: 1, clavicle_r: 1 };
const IDL_KNEE = 0.0035, IDL_BOB = 0.5, IDL_ARM = 0.13;   // pelvis drop (m: ~10° soft knees), share of the clip's own bob, arm line from vertical (rad)   // run / jog: the body rides 80 % of the runner's own hips bob (flight phase kept)
const S = (n) => THREE.PropertyBinding.sanitizeNodeName(n);
// [cb202611201440] standing idle: the standard Mixamo idle on the UE5 Manny skeleton (mostly still, soft knees, breathing,
// small weight shift, relaxed arms), retargeted like the mocap; bone names match the AoA rig one to one.
const MANNY_URL = 'assets/armory/manny_idle.glb';
const MAP_MANNY = ['pelvis', 'spine_01', 'spine_03', 'spine_05', 'neck_01', 'head'].map((n) => [n, n]);
for (const t of ['l', 'r']) { for (const n of ['clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball']) MAP_MANNY.push([`${n}_${t}`, `${n}_${t}`]);
  for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) for (const k of [1, 2, 3]) MAP_MANNY.push([`${f}_0${k}_${t}`, `${f}_0${k}_${t}`]); }
// source (Rigify DEF-*) → AoA bone
const MAP = [
  ['DEF-hips', 'pelvis'], ['DEF-spine.001', 'spine_01'], ['DEF-spine.002', 'spine_03'], ['DEF-spine.003', 'spine_05'],
  ['DEF-neck', 'neck_01'], ['DEF-head', 'head'],
];
for (const [s, t] of [['L', 'l'], ['R', 'r']]) {
  MAP.push([`DEF-shoulder.${s}`, `clavicle_${t}`], [`DEF-upper_arm.${s}`, `upperarm_${t}`], [`DEF-forearm.${s}`, `lowerarm_${t}`], [`DEF-hand.${s}`, `hand_${t}`],
    [`DEF-thigh.${s}`, `thigh_${t}`], [`DEF-shin.${s}`, `calf_${t}`], [`DEF-foot.${s}`, `foot_${t}`], [`DEF-toe.${s}`, `ball_${t}`]);
  for (const f of ['index', 'middle', 'ring', 'pinky']) for (const k of [1, 2, 3]) MAP.push([`DEF-f_${f}.0${k}.${s}`, `${f}_0${k}_${t}`]);
  for (const k of [1, 2, 3]) MAP.push([`DEF-thumb.0${k}.${s}`, `thumb_0${k}_${t}`]);
}
// limb direction child (AoA side; the source side uses the mapped twin)
const DIRC = { pelvis: 'spine_01', spine_01: 'spine_03', spine_03: 'spine_05', spine_05: 'neck_01', neck_01: 'head' };
for (const t of ['l', 'r']) {
  Object.assign(DIRC, { [`clavicle_${t}`]: `upperarm_${t}`, [`upperarm_${t}`]: `lowerarm_${t}`, [`lowerarm_${t}`]: `hand_${t}`, [`hand_${t}`]: `middle_01_${t}`,
    [`thigh_${t}`]: `calf_${t}`, [`calf_${t}`]: `foot_${t}`, [`foot_${t}`]: `ball_${t}` });
  for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) { DIRC[`${f}_01_${t}`] = `${f}_02_${t}`; DIRC[`${f}_02_${t}`] = `${f}_03_${t}`; }
}
export const CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land'];
// posture: keep the AoA's own upright torso / head carriage — these bones only take part of the clip's rotation
// (children are solved against the softened parent, so arms and legs keep their authored directions)
// clavicles (ar20261118 posture fix): the clip's shoulder bone is Rigify DEF-shoulder, which pivots at the sternum and is
// calibrated by direction only, so its idle/walk "shoulders down" comes through on the AoA's UE clavicle as a ~37° roll
// that retracts the shoulder joints ~11 cm behind the chest (arms hang behind the body, chest pushed out). The clavicles
// now keep only 15 % of the clip rotation (AoA rest = relaxed, neutral shoulders); the arms below are still solved to the
// clip's authored directions, so the arm swing is unchanged, just hung from relaxed shoulders.
// [ar202611190900] "moves stiff": the clavicles were frozen at rest (0 %) and the idle torso kept only 30–35 % of its motion.
// The clavicles' mean roll is now removed in world space with the torso (DEMEAN, so the shoulders still hang relaxed, not
// pushed back) and 70 % of their motion around it is kept: the shoulders ride the arm swing and the breathing again.
const CLAV = { clavicle_l: 0.7, clavicle_r: 0.7 };
const SOFT = {
  // idle legs (ar202611181900): the UAL idle stands on ~36° bent knees with the hips pushed back (a tired / sad stance on
  // the AoA); the legs keep 40 % of it → ~20° soft knees, hips over the ankles
  Idle_Loop: { pelvis: 0.8, spine_01: 0.85, spine_03: 0.85, spine_05: 0.85, neck_01: 0.75, head: 0.75, ...CLAV,
    thigh_l: 0.4, thigh_r: 0.4, calf_l: 0.4, calf_r: 0.4, foot_l: 0.4, foot_r: 0.4 },
  _: { ...CLAV },   // neck / head: carried by DEMEAN in world space (a local soften made the head follow the chest's pitch)
  // jog / sprint: the head nods ±10° with every stride (the big AoA chin dipped into the chain); the chest is carried at
  // rest by DEMEAN, so a local soften now only calms the nod around the level head
  Jog_Fwd_Loop: { ...CLAV, neck_01: 0.35, head: 0.35 }, Sprint_Loop: { ...CLAV, neck_01: 0.35, head: 0.35 },
};
// upright carriage (ar202611181900): the UAL clips are authored with a "head-down" carriage — the walk rounds the upper back
// ~19° and drops the chin ~19°, the jog ~34° / ~28°, the crouch folds the chest flat and points the face at the floor. On
// the AoA (big head, short neck) that reads as a sad hunch. For these bones the clip's MEAN world rotation (vs the AoA
// rest pose) is removed per clip, so the torso / neck / head are carried at the AoA's own upright rest pose while the
// clip's motion around that mean (breathing, chest counter-swing, head bob) is kept. Value = fraction of the mean removed.
// Crouch keeps its hip fold and part of its lower-back fold (balance), but the chest comes up and the head looks ahead.
const UP_CLAV = { clavicle_l: 1, clavicle_r: 1 };
const UP_GAIT = { pelvis: 0.5, spine_01: 1, spine_03: 1, spine_05: 1, neck_01: 1, head: 1, ...UP_CLAV };
const DEMEAN = {
  Idle_Loop: { pelvis: 1, spine_01: 1, spine_03: 1, spine_05: 1, neck_01: 1, head: 1, ...UP_CLAV },
  Walk_Loop: UP_GAIT, Jog_Fwd_Loop: UP_GAIT, Sprint_Loop: UP_GAIT,
  Crouch_Idle_Loop: { spine_01: 0.35, spine_03: 0.5, spine_05: 0.7, neck_01: 1, head: 1, ...UP_CLAV },
  Crouch_Fwd_Loop: { spine_01: 0.35, spine_03: 0.5, spine_05: 0.7, neck_01: 1, head: 1, ...UP_CLAV },
  Jump_Start: UP_CLAV, Jump_Loop: UP_CLAV, Jump_Land: UP_CLAV,
};
// run bounce (ar202611181900): the jog clip's hips bob is ~22 cm with both feet off the floor ~2/3 of the cycle; riding it
// fully read as hopping. Flight clips now ride this fraction of the clip's hips curve and plant the lower foot (groundLegs).
const RUN_BOB = 0.2, RUN_FLOAT = 0.04;   // body bob fraction of the clip's hips curve; max flight of the lower foot (m)
const ARM_AMP = {
  Walk_Loop: { upperarm_l: 1.9, upperarm_r: 1.9, lowerarm_l: 1.15, lowerarm_r: 1.15 },
  Jog_Fwd_Loop: { upperarm_l: 1.15, upperarm_r: 1.15 },
};
const LOOPS = new Set(['Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Fwd_Loop']);

let LIB = null, CMU = null, MAN = null, libP = null;
export function loadLoco() {
  if (!libP) libP = Promise.all([new GLTFLoader().loadAsync(URL), new GLTFLoader().loadAsync(CMU_URL).catch((e) => { console.warn('[armory] mocap clips failed', e?.message || e); return null; }),
    new GLTFLoader().loadAsync(MANNY_URL).catch((e) => { console.warn('[armory] idle clip failed', e?.message || e); return null; })])
    .then(([g, m, mi]) => { LIB = g; CMU = m; if (mi?.animations?.[0]) { mi.animations[0].name = 'Idle_Loop'; mi.animations.length = 1; MAN = mi; } return g; }).catch((e) => { console.warn('[armory] loco clips failed', e?.message || e); libP = null; return null; });
  return libP;
}
export const locoReady = () => !!LIB;

const RIGS = new WeakMap();
/** baked clip set for this body (built on first use, while the body is in its bind pose), or null */
export function rigFor(P) {
  if (!LIB || !P?.b?.pelvis) return null;
  let R = RIGS.get(P.b.pelvis);
  if (R === undefined) { try { R = build(P); } catch (e) { console.warn('[armory] loco retarget failed', e); R = null; } RIGS.set(P.b.pelvis, R); }
  return R;
}

const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion();
function frameQ(posOf) {          // character frame (cols: left, up, fwd) from the shoulders
  const left = posOf('L').sub(posOf('R')); left.y = 0; left.normalize();
  const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3().crossVectors(left, up).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(left, up, fwd));
}
function build(P) {
  const T0 = performance.now();
  const B = P.b, tRoot = B.root?.parent || B.pelvis.parent.parent;
  const tNames = MAP.map((m) => m[1]).filter((n) => B[n]);
  // ── target bind pose (relative to the body scene) ──
  for (const [k, q] of Object.entries(P.restQ)) B[k].quaternion.copy(q);
  tRoot.updateMatrixWorld(true); _mi.copy(tRoot.matrixWorld).invert();
  const relT = (b, outP, outQ) => { _m.multiplyMatrices(_mi, b.matrixWorld); _m.decompose(outP || _p, outQ || _q, _s); };
  const tRestW = {}, tRestP = {};
  for (const [k, b] of Object.entries(B)) { tRestW[k] = new THREE.Quaternion(); tRestP[k] = new THREE.Vector3(); relT(b, tRestP[k], tRestW[k]); }
  const qT = frameQ((s) => tRestP[`upperarm_${s.toLowerCase()}`].clone()), qTi = qT.clone().invert();
  const footRest = Math.min(tRestP.foot_l.y, tRestP.foot_r.y, tRestP.ball_l?.y ?? 9, tRestP.ball_r?.y ?? 9);
  // ── sources (UAL: calibrated from its A_TPose clip; CMU mocap: from the BVH rest pose = T-pose) ──
  const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion()), wp = (o) => o.getWorldPosition(new THREE.Vector3());
  const depth = (b) => { let d = 0; for (let o = b; o && o !== tRoot; o = o.parent) d++; return d; };
  const legT = tRestP.thigh_l.distanceTo(tRestP.calf_l) + tRestP.calf_l.distanceTo(tRestP.foot_l);
  function setup(lib, map, kind) {
    const src = lib.scene, sb = {}; for (const [s] of map) { const o = src.getObjectByName(S(s)); if (o) sb[s] = o; }
    const t2s = Object.fromEntries(map.filter(([s, t]) => sb[s] && B[t]).map(([s, t]) => [t, s])), sbt = (t) => sb[t2s[t]];
    const clips = Object.fromEntries(lib.animations.map((c) => [c.name, c]));
    const mixer = new THREE.AnimationMixer(src), rest = []; src.traverse((o) => rest.push([o, o.position.clone(), o.quaternion.clone()]));
    const toRest = () => { for (const [o, p, q] of rest) { o.position.copy(p); o.quaternion.copy(q); } };
    const pose = (clip, t) => { mixer.stopAllAction(); toRest(); const a = mixer.clipAction(clip); a.reset().play(); a.time = t; mixer.update(0); src.updateMatrixWorld(true); };
    if (kind === 'ual') pose(clips.A_TPose, 0); else { mixer.stopAllAction(); toRest(); src.updateMatrixWorld(true); }
    const qS = frameQ((s) => wp(sbt(`upperarm_${s.toLowerCase()}`))), qSi = qS.clone().invert();
    const order = tNames.filter((t) => t2s[t]).sort((a, b) => depth(B[a]) - depth(B[b]));
    // calibrate the source T-pose to the AoA bind directions (swing only; a bone with no length of its own keeps its pose)
    for (const t of order) {
      const c = DIRC[t], s = t2s[t], sc = c && t2s[c]; if (!c || !sc || !B[c]) continue;
      const ds = wp(sb[sc]).sub(wp(sb[s])); if (ds.lengthSq() < 1e-10) continue; ds.applyQuaternion(qSi).normalize();
      const dt = tRestP[c].clone().sub(tRestP[t]).applyQuaternion(qTi).normalize();
      const sw = new THREE.Quaternion().setFromUnitVectors(ds, dt); const swS = qS.clone().multiply(sw).multiply(qSi);
      const o = sb[s], nw = swS.multiply(wq(o)), pw = wq(o.parent).invert();
      o.quaternion.copy(pw.multiply(nw)); o.updateMatrixWorld(true);
    }
    const sRef = {}; for (const t of order) sRef[t] = wq(sbt(t)).invert();
    const hipsRefY = wp(sbt('pelvis')).applyQuaternion(qSi).y;
    const legS = wp(sbt('thigh_l')).distanceTo(wp(sbt('calf_l'))) + wp(sbt('calf_l')).distanceTo(wp(sbt('foot_l')));
    return { kind, src, sb, t2s, sbt, clips, mixer, pose, qS, qSi, order, mapped: new Set(order), sRef, hipsRefY, legK: legT / legS };
  }
  const UAL = setup(LIB, MAP, 'ual'), MOC = CMU ? setup(CMU, MAP_CMU, 'cmu') : null, IDL = MAN ? setup(MAN, MAP_MANNY, 'manny') : null;
  const legK = UAL.legK, order = UAL.order;
  // full target hierarchy under the pelvis (DFS), for world-rotation chaining
  const chain = []; (function walk(b) { if (b.isBone || b.type === 'Bone' || b === B.pelvis) chain.push(b); for (const c of b.children) walk(c); })(B.pelvis);
  const nameOf = new Map(Object.entries(B).map(([k, b]) => [b, k]));
  const outNames = order;
  const R = { names: outNames, bones: outNames.map((n) => B[n]), clips: {}, legK, legT, scale: legT / 0.759, B, restQ: P.restQ };
  const tw = new Map(), Dt = new THREE.Quaternion(), loc = new THREE.Quaternion();
  const relQ = (b) => { const q = new THREE.Quaternion(); relT(b, null, q); return q; }, relP = (b) => { const v = new THREE.Vector3(); relT(b, v); return v; };
  const upR = new THREE.Vector3(0, 1, 0).applyQuaternion(qT);   // root-space up
  const setFromRel = (b, wantRel) => { b.quaternion.copy(relQ(b.parent).invert().multiply(wantRel)); b.updateMatrixWorld(true); };
  function groundLegs(c, curve) {
    const { F, Q, lift } = c, n = outNames.length, J = (nm) => outNames.indexOf(nm);
    const raw = []; for (let k = 0; k < F; k++) raw.push(curve(k));
    // offset: the median of (planted-foot lift − curve), so the IK bends / straightens the legs about equally
    const dif = raw.map((v, k) => lift[k] - v).sort((a, b) => a - b); let off = dif[Math.floor(dif.length / 2)];
    const out = new Float32Array(F), stance = new Uint8Array(F), reach = new Float32Array(F);
    for (let pass = 0; pass < 2; pass++) {
    if (pass) { let sh = 0; for (let k = 0; k < F; k++) sh = Math.max(sh, reach[k]); if (sh < 1e-3) break; off -= sh; }   // a planted leg could not reach: lower the whole curve
    stance.fill(0); reach.fill(0);
    for (let k = 0; k < F; k++) {
      outNames.forEach((nm, j) => { const i = (k * n + j) * 4; B[nm].quaternion.set(Q[i], Q[i + 1], Q[i + 2], Q[i + 3]); });
      tRoot.updateMatrixWorld(true);
      const want = raw[k] + off, lowOf = (s) => Math.min(relP(B[`foot_${s}`]).dot(upR), B[`ball_${s}`] ? relP(B[`ball_${s}`]).dot(upR) : 9);
      const lowS = lowOf('l') <= lowOf('r') ? 'l' : 'r';
      for (const s of ['l', 'r']) {
      const th = B[`thigh_${s}`], ca = B[`calf_${s}`], ft = B[`foot_${s}`];
      let d = lowOf(s) - (footRest - want);                       // >0: foot floats above the floor at this body height
      // only a foot that is sweeping back at ground speed (stance) is planted; in the short flight the lower foot is let
      // hang up to RUN_FLOAT above the floor (pinning a foot that still moves forward / back relative to the body = slide)
      if (s === lowS && d > 0) { const si = s === 'l' ? 0 : 1, n1 = F - 1, kp = (k + 1) % n1, km = (k - 1 + n1) % n1;
        const vz = (c.fz[kp * 2 + si] - c.fz[km * 2 + si]) / (2 * c.dur / n1);
        if (!(vz < -0.6 * c.travel / c.dur)) d = Math.max(0, d - RUN_FLOAT); else stance[k] = 1; }
      // the lower foot is planted on the floor; the other (swing) foot is only lifted out of the floor if it dips into it
      if (s === lowS ? Math.abs(d) > 1e-4 : d < -1e-4) {
        const H = relP(th), K = relP(ca), Fp = relP(ft), a = K.distanceTo(H), bl = Fp.distanceTo(K);
        const T = Fp.clone().addScaledVector(upR, -d), HT = T.clone().sub(H); const cl = Math.min(HT.length(), (a + bl) * 0.985), dir = HT.normalize();
        T.copy(H).addScaledVector(dir, cl);
        // knee plane: knees bend forward — the body-forward direction made perpendicular to hip→foot (a near-straight leg
        // has no reliable plane of its own and flipped the knee between baked frames)
        const fwdR = new THREE.Vector3(0, 0, 1).applyQuaternion(qT), side = fwdR.addScaledVector(dir, -fwdR.dot(dir)).normalize();
        const cosA = Math.max(-1, Math.min(1, (a * a + cl * cl - bl * bl) / (2 * a * cl))), A = Math.acos(cosA);
        const K2 = H.clone().addScaledVector(dir, a * Math.cos(A)).addScaledVector(side, a * Math.sin(A));
        const ftQ = relQ(ft);
        setFromRel(th, new THREE.Quaternion().setFromUnitVectors(K.clone().sub(H).normalize(), K2.clone().sub(H).normalize()).multiply(relQ(th)));
        const K3 = relP(ca), F3 = relP(ft);
        setFromRel(ca, new THREE.Quaternion().setFromUnitVectors(F3.clone().sub(K3).normalize(), T.clone().sub(K3).normalize()).multiply(relQ(ca)));
        setFromRel(ft, ftQ);                                       // foot keeps its authored orientation
        for (const b of [th, ca, ft]) { const j = J(nameOf.get(b)); if (j < 0) continue; const i = (k * n + j) * 4; Q[i] = b.quaternion.x; Q[i + 1] = b.quaternion.y; Q[i + 2] = b.quaternion.z; Q[i + 3] = b.quaternion.w; }
      }
      }
      const pin = footRest - Math.min(lowOf('l'), lowOf('r'));
      out[k] = Math.max(want, pin);                                 // never below the floor; a flight foot may hang ≤ RUN_FLOAT
      reach[k] = stance[k] ? want - pin : 0;                        // >0: a planted leg could not reach the floor
      for (const [kk, q] of Object.entries(P.restQ)) B[kk].quaternion.copy(q);
    }
    }
    for (let k = 0; k < F; k++) lift[k] = out[k];
    c.grounded = true;
  }
  // fingers / thumbs are not in the mocap: mocap clips hold the UAL idle's relaxed hands
  const fill = {};
  if (MOC) { const ci = UAL.clips.Idle_Loop; if (ci) { UAL.pose(ci, 0); tw.clear();
    for (const b of chain) { const n = nameOf.get(b), parentW = b === B.pelvis ? tRestW[nameOf.get(b.parent)] || new THREE.Quaternion() : tw.get(b.parent);
      if (n && UAL.mapped.has(n)) { Dt.copy(wq(UAL.sbt(n))).multiply(UAL.sRef[n]).premultiply(UAL.qSi).multiply(UAL.qS).premultiply(qT).multiply(qTi); loc.copy(parentW).invert().multiply(Dt.multiply(tRestW[n])); }
      else loc.copy(n ? P.restQ[n] : b.quaternion);
      tw.set(b, parentW.clone().multiply(loc)); if (n && !MOC.mapped.has(n)) fill[n] = loc.clone(); } } }
  function idleInPlace(Q, F, lift) {
    const n = outNames.length, J = (nm) => outNames.indexOf(nm), fwdR = new THREE.Vector3(0, 0, 1).applyQuaternion(qT);
    const load = (k) => { outNames.forEach((nm, j) => { const i = (k * n + j) * 4; B[nm].quaternion.set(Q[i], Q[i + 1], Q[i + 2], Q[i + 3]); }); tRoot.updateMatrixWorld(true); };
    const save = (k, b) => { const j = J(nameOf.get(b)); if (j < 0) return; const i = (k * n + j) * 4; Q[i] = b.quaternion.x; Q[i + 1] = b.quaternion.y; Q[i + 2] = b.quaternion.z; Q[i + 3] = b.quaternion.w; };
    const flat = (v) => v.addScaledVector(upR, -v.dot(upR));
    const pr0 = tRestW.pelvis.clone().invert();
    // 0a. soft knees: the body sits IDL_KNEE below its rest height (never a locked knee), riding half of the clip's own bob
    { let m = 0; for (let k = 0; k < F; k++) m += lift[k]; m /= F; for (let k = 0; k < F; k++) lift[k] = -IDL_KNEE + (lift[k] - m) * IDL_BOB; }
    // 0b. arms hang by gravity: the mean shoulder→hand line is brought to IDL_ARM from vertical (front view), the clip's
    // own small arm motion kept on top
    for (const s of ['l', 'r']) { const ua = B[`upperarm_${s}`], j = J(`upperarm_${s}`); if (!ua || j < 0) continue;
      const out = Math.sign(tRestP[`upperarm_${s}`].clone().applyQuaternion(qTi).x - tRestP.spine_05.clone().applyQuaternion(qTi).x) || 1;
      const ang = () => { const v = relP(B[`hand_${s}`]).sub(relP(ua)).applyQuaternion(qTi); return Math.atan2(out * v.x, -v.y); };
      let a = 0; for (let k = 0; k < F; k++) { load(k); a += ang(); } a /= F;
      load(0); const a0 = ang(), q0 = ua.quaternion.clone(); setFromRel(ua, new THREE.Quaternion().setFromAxisAngle(fwdR, 0.1).multiply(relQ(ua))); tRoot.updateMatrixWorld(true);
      const sg = ang() > a0 ? 1 : -1; ua.quaternion.copy(q0); const d = -(a - IDL_ARM) * sg;
      for (let k = 0; k < F; k++) { load(k); setFromRel(ua, new THREE.Quaternion().setFromAxisAngle(fwdR, d).multiply(relQ(ua))); save(k, ua); }
      console.info('[armory] idle arm', s, 'line', (a * 57.3).toFixed(1), '->', (IDL_ARM * 57.3).toFixed(1), 'deg'); }
    // 1. pelvis yaw → straight ahead
    for (let k = 0; k < F; k++) { load(k);
      const v = flat(fwdR.clone().applyQuaternion(relQ(B.pelvis).multiply(pr0))).normalize(), f0 = flat(fwdR.clone()).normalize();
      const yaw = Math.atan2(new THREE.Vector3().crossVectors(f0, v).dot(upR), f0.dot(v));
      setFromRel(B.pelvis, new THREE.Quaternion().setFromAxisAngle(upR, -yaw).multiply(relQ(B.pelvis))); save(k, B.pelvis); }
    // 2. foot targets: mean ground spot (relative to the fixed pelvis root), height riding the clip's own floor line
    const S = { l: { p: new THREE.Vector3(), h: 0, q: new THREE.Vector4() }, r: { p: new THREE.Vector3(), h: 0, q: new THREE.Vector4() } };
    for (let k = 0; k < F; k++) { load(k); const low = footRest - lift[k];
      for (const s of ['l', 'r']) { const P0 = relP(B[`foot_${s}`]), q = relQ(B[`foot_${s}`]), A = S[s].q;
        (S[s].ps ||= []).push(flat(P0.clone())); (S[s].hs ||= []).push(P0.dot(upR) - low);
        const sg = k && A.x * q.x + A.y * q.y + A.z * q.z + A.w * q.w < 0 ? -1 : 1; A.x += q.x * sg; A.y += q.y * sg; A.z += q.z * sg; A.w += q.w * sg; } }
    // planted spot = per-axis median (a short shift step does not pull it), height = the lowest the foot sat (on the floor)
    const med = (v) => { const w = v.slice().sort((x, y) => x - y); return w[w.length >> 1]; };
    for (const s of ['l', 'r']) { S[s].p.set(med(S[s].ps.map((v) => v.x)), med(S[s].ps.map((v) => v.y)), med(S[s].ps.map((v) => v.z))); S[s].h = tRestP[`foot_${s}`].dot(upR) - footRest; /* ankle at its rest height over the floor: the clip's knee bend is not carried into the pin */ const A = S[s].q; S[s].Q = new THREE.Quaternion(A.x, A.y, A.z, A.w).normalize(); }
    // 3. leg IK to the pins (knees bend forward, as groundLegs)
    let short = 0;
    for (let k = 0; k < F; k++) { load(k); const low = footRest - lift[k];
      for (const s of ['l', 'r']) { const th = B[`thigh_${s}`], ca = B[`calf_${s}`], ft = B[`foot_${s}`];
        const H = relP(th), K = relP(ca), Fp = relP(ft), a = K.distanceTo(H), bl = Fp.distanceTo(K);
        const T = S[s].p.clone().addScaledVector(upR, low + S[s].h), HT = T.clone().sub(H), L0 = HT.length(), cl = Math.min(L0, (a + bl) * 0.995), dir = HT.normalize();
        short = Math.max(short, L0 - cl);
        const side = fwdR.clone().addScaledVector(dir, -fwdR.dot(dir)).normalize();
        const A = Math.acos(Math.max(-1, Math.min(1, (a * a + cl * cl - bl * bl) / (2 * a * cl))));
        const K2 = H.clone().addScaledVector(dir, a * Math.cos(A)).addScaledVector(side, a * Math.sin(A)), T2 = H.clone().addScaledVector(dir, cl);
        setFromRel(th, new THREE.Quaternion().setFromUnitVectors(K.clone().sub(H).normalize(), K2.clone().sub(H).normalize()).multiply(relQ(th)));
        const K3 = relP(ca), F3 = relP(ft);
        setFromRel(ca, new THREE.Quaternion().setFromUnitVectors(F3.clone().sub(K3).normalize(), T2.clone().sub(K3).normalize()).multiply(relQ(ca)));
        setFromRel(ft, S[s].Q);
        save(k, th); save(k, ca); save(k, ft); } }
    for (const [kk, q] of Object.entries(P.restQ)) B[kk].quaternion.copy(q);
    { const kn = (s) => { const u = tRestP[`thigh_${s}`].clone().sub(tRestP[`calf_${s}`]), v = tRestP[`foot_${s}`].clone().sub(tRestP[`calf_${s}`]); return (u.angleTo(v) * 57.3).toFixed(1); };
      console.info('[armory] idle in place: feet pinned, pelvis yaw locked; max reach shortfall', (short * 100).toFixed(2), 'cm; rest knees', kn('l'), kn('r')); }
  }
  const c0loopable = (name) => LOOPS.has(name);
  const ARM_CLR = 0.13, ARM_FRONT = 0.2;
  function armClear(Q, F) {
    const zc = new THREE.Vector3(0, 0, 1).applyQuaternion(qT), th = { l: new Float32Array(F), r: new Float32Array(F) }, sg = {};
    const setF = (k) => { outNames.forEach((n, j) => { const i = (k * outNames.length + j) * 4; B[n].quaternion.set(Q[i], Q[i + 1], Q[i + 2], Q[i + 3]); }); tRoot.updateMatrixWorld(true); };
    const cp = (n) => relP(B[n]).applyQuaternion(qTi);
    const side = (s) => { const out = Math.sign(tRestP[`upperarm_${s}`].clone().applyQuaternion(qTi).x - tRestP.spine_05.clone().applyQuaternion(qTi).x) || 1;
      const h = cp(`middle_01_${s}`), sp = cp('spine_05'), ua = cp(`upperarm_${s}`);
      const dx = out * (h.x - sp.x), dz = h.z - sp.z, dy = h.y - sp.y;
      if (dz < -0.03 || dy > 0.12 || dy < -0.42) return 0;
      const wz = dz < ARM_FRONT ? 1 : Math.max(0, 1 - (dz - ARM_FRONT) / 0.08), need = Math.max(0, ARM_CLR - dx) * wz;
      return need > 0 ? Math.min(0.45, Math.atan2(need, Math.max(0.12, ua.y - h.y))) : 0; };
    for (let k = 0; k < F; k++) { setF(k); for (const s of ['l', 'r']) th[s][k] = side(s); }
    const n = F - 1;
    for (const s of ['l', 'r']) {
      let mx = 0; for (let k = 0; k < n; k++) mx = Math.max(mx, th[s][k]); if (mx < 0.005) continue;
      // which rotation sense moves the hand out
      const j = outNames.indexOf(`upperarm_${s}`); if (j < 0) continue;
      const rot = (k, a) => { const i = (k * outNames.length + j) * 4, loc = new THREE.Quaternion(Q[i], Q[i + 1], Q[i + 2], Q[i + 3]);
        const pw = relQ(B[`upperarm_${s}`].parent), R = new THREE.Quaternion().setFromAxisAngle(zc, a);
        return pw.clone().invert().multiply(R).multiply(pw).multiply(loc); };
      if (sg[s] == null) { setF(0); const i = (0 * outNames.length + j) * 4, q0 = new THREE.Quaternion(Q[i], Q[i + 1], Q[i + 2], Q[i + 3]);
        const out = Math.sign(tRestP[`upperarm_${s}`].clone().applyQuaternion(qTi).x - tRestP.spine_05.clone().applyQuaternion(qTi).x) || 1, x0 = out * cp(`middle_01_${s}`).x;
        B[`upperarm_${s}`].quaternion.copy(rot(0, 0.2)); tRoot.updateMatrixWorld(true); const x1 = out * cp(`middle_01_${s}`).x; B[`upperarm_${s}`].quaternion.copy(q0); sg[s] = x1 > x0 ? 1 : -1; }
      // dilate ±4 frames, smooth (3 box passes ±3), around the loop
      const a = th[s], d = new Float32Array(n), w = (k) => ((k % n) + n) % n;
      for (let k = 0; k < n; k++) { let m = 0; for (let q = -4; q <= 4; q++) m = Math.max(m, a[w(k + q)]); d[k] = m; }
      for (let pass = 0; pass < 3; pass++) { const t = Float32Array.from(d); for (let k = 0; k < n; k++) { let m = 0; for (let q = -3; q <= 3; q++) m += t[w(k + q)]; d[k] = m / 7; } }
      for (let k = 0; k < F; k++) { const ang = d[w(k)] * 1.15; if (ang < 1e-4) continue; setF(k); const q = rot(k, sg[s] * ang), i = (k * outNames.length + j) * 4; Q[i] = q.x; Q[i + 1] = q.y; Q[i + 2] = q.z; Q[i + 3] = q.w; }
      console.info('[armory] arm clearance', s, 'max', (mx * 57.3).toFixed(1), 'deg');
    }
    for (const [kk, q] of Object.entries(P.restQ)) B[kk].quaternion.copy(q);
  }
  for (const name of CLIPS) {
    const X = name === 'Idle_Loop' && IDL ? IDL : MOC?.clips[name] ? MOC : UAL, clip = X.clips[name]; if (!clip) continue;
    const { pose, sb, t2s, sRef, qS, qSi, mapped, hipsRefY, legK } = X, moc = X !== UAL;
    const dur = clip.duration, F = Math.max(2, Math.round(dur * 30) + 1);
    // pass 1: mean world delta of the upright bones over the clip (sign-aligned quaternion average)
    const corr = {}, DM = X === IDL ? IDL_DEMEAN : moc ? CMU_DEMEAN : DEMEAN[name];
    if (DM) {
      const acc = {}; for (const n of Object.keys(DM)) if (mapped.has(n)) acc[n] = new THREE.Vector4();
      for (let k = 0; k < F; k++) {
        pose(clip, Math.min(dur, (k / (F - 1)) * dur));
        for (const n of Object.keys(acc)) { Dt.copy(wq(sb[t2s[n]])).multiply(sRef[n]).premultiply(qSi).multiply(qS).premultiply(qT).multiply(qTi);
          const A = acc[n], sg = k && A.x * Dt.x + A.y * Dt.y + A.z * Dt.z + A.w * Dt.w < 0 ? -1 : 1; A.x += Dt.x * sg; A.y += Dt.y * sg; A.z += Dt.z * sg; A.w += Dt.w * sg; }
      }
      for (const [n, A] of Object.entries(acc)) { const m = new THREE.Quaternion(A.x, A.y, A.z, A.w).normalize().invert(); corr[n] = new THREE.Quaternion().slerp(m, DM[n]); }
    }
    const Q = new Float32Array(F * outNames.length * 4), lift = new Float32Array(F), hipY = new Float32Array(F), fz = new Float32Array(F * 2), fy = new Float32Array(F * 2);
    for (let k = 0; k < F; k++) {
      pose(clip, Math.min(dur, (k / (F - 1)) * dur));
      tw.clear();
      for (const b of chain) {
        const n = nameOf.get(b), parentW = b === B.pelvis ? tRestW[nameOf.get(b.parent)] || new THREE.Quaternion() : tw.get(b.parent);
        if (n && mapped.has(n)) {
          Dt.copy(wq(sb[t2s[n]])).multiply(sRef[n]);                  // source world delta
          Dt.premultiply(qSi).multiply(qS);                           // → canonical
          Dt.premultiply(qT).multiply(qTi);                           // → target scene
          if (corr[n]) Dt.premultiply(corr[n]);                       // upright carriage (mean removed)
          const want = Dt.multiply(tRestW[n]);
          loc.copy(parentW).invert().multiply(want);
          const f = moc ? CMU_SOFT[n] : (SOFT[name] || SOFT._)[n]; if (f != null) loc.copy(P.restQ[n].clone().slerp(loc, f));
        } else loc.copy(n ? fill[n] && moc ? fill[n] : P.restQ[n] : b.quaternion);
        tw.set(b, parentW.clone().multiply(loc));
        if (n && (mapped.has(n) || (moc && fill[n])) && outNames.includes(n)) { const i = (k * outNames.length + outNames.indexOf(n)) * 4; Q[i] = loc.x; Q[i + 1] = loc.y; Q[i + 2] = loc.z; Q[i + 3] = loc.w; }
      }
      hipY[k] = (wp(X.sbt('pelvis')).applyQuaternion(qSi).y - hipsRefY) * legK;
      // measure feet on the AoA legs for this frame
      outNames.forEach((n, j) => { const i = (k * outNames.length + j) * 4; B[n].quaternion.set(Q[i], Q[i + 1], Q[i + 2], Q[i + 3]); });
      tRoot.updateMatrixWorld(true);
      const fp = (n) => { relT(B[n], _p); return _p.clone(); };
      const pel = fp('pelvis').applyQuaternion(qTi);
      let lo = 9;
      ['l', 'r'].forEach((s, si) => { const f = fp(`foot_${s}`).applyQuaternion(qTi), bl = B[`ball_${s}`] ? fp(`ball_${s}`).applyQuaternion(qTi) : f;
        const y = Math.min(f.y, bl.y); lo = Math.min(lo, y); fz[k * 2 + si] = f.z - pel.z; fy[k * 2 + si] = y; });
      lift[k] = footRest - lo;
      for (const [kk, q] of Object.entries(P.restQ)) B[kk].quaternion.copy(q);
    }
    // [ar202611191425] idle strictly in place: the recorded subject turns and steps a little while waiting, which on the
    // fixed AoA root read as the feet skating sideways and the body yawing back and forth. The pelvis yaw is locked to
    // straight ahead and both feet are pinned (2-bone leg IK) to their mean spot and orientation on the floor; the hips'
    // tilt / roll, the spine, arms, head and breathing stay as recorded (weight shift over planted feet).
    if (moc && name === 'Idle_Loop') idleInPlace(Q, F, lift);
    // [cb202611201440] mocap arm clearance: real runners swing the hands in to the midline, across where the AoA chest,
    // chain loop and pendant are. Per frame, when a hand comes in front of the chest closer than ARM_CLR to the midline,
    // the upper arm rotates out about the body's forward axis (abduction) just enough; the angle curve is dilated and
    // smoothed around the loop so the arm never kinks. Hands that stay wide (walk, idle) are untouched.
    if (moc && c0loopable(name)) armClear(Q, F);
    // Leo arm drive (armSwingScale 1.2 / walkArmDrive 0.55 vs runArmDrive 1): the walk clip's arms hang almost still, so its
    // arm swing is widened around the clip's own mean arm pose (opposite to the legs, as authored); the jog a little
    const AMP = moc ? null : ARM_AMP[name]; if (AMP) for (const [bn, k] of Object.entries(AMP)) {
      const j = outNames.indexOf(bn); if (j < 0) continue; const mean = new THREE.Quaternion(), q = new THREE.Quaternion(); let mx = 0, my = 0, mz = 0, mw = 0;
      for (let f = 0; f < F; f++) { const i = (f * outNames.length + j) * 4; let s1 = 1; if (f && Q[i] * mx + Q[i + 1] * my + Q[i + 2] * mz + Q[i + 3] * mw < 0) s1 = -1; mx += Q[i] * s1; my += Q[i + 1] * s1; mz += Q[i + 2] * s1; mw += Q[i + 3] * s1; }
      mean.set(mx, my, mz, mw).normalize();
      for (let f = 0; f < F; f++) { const i = (f * outNames.length + j) * 4; q.set(Q[i], Q[i + 1], Q[i + 2], Q[i + 3]); q.copy(mean.clone().slerp(q, k)); Q[i] = q.x; Q[i + 1] = q.y; Q[i + 2] = q.z; Q[i + 3] = q.w; }
    }
    const c = { name, dur, F, Q, lift, hipY, fz, fy, loop: LOOPS.has(name), travel: 0, off: 0, src: X.kind };
    if (c.loop) {
      // phase 0 = left heel strike (left foot furthest forward); stride per cycle from the stance foot's backward speed
      let best = -9; for (let k = 0; k < F - 1; k++) if (fz[k * 2] > best) { best = fz[k * 2]; c.off = k / (F - 1); }
      // stride per cycle: average backward speed of each foot over its stance window (lowest 22 % of its height range)
      const sp = [];
      for (let si = 0; si < 2; si++) {
        const n = F - 1; let mn = 9, mxh = -9; for (let k = 0; k < n; k++) { mn = Math.min(mn, fy[k * 2 + si]); mxh = Math.max(mxh, fy[k * 2 + si]); }
        const on = (k) => fy[(((k % n) + n) % n) * 2 + si] <= mn + 0.22 * (mxh - mn);
        let best = [0, 0];
        for (let k = 0; k < n; k++) { if (!on(k) || on(k - 1)) continue; let e = k; while (on(e + 1) && e - k < n) e++; if (e - k > best[1] - best[0]) best = [k, e]; }
        const [k0, k1] = best; if (k1 > k0) { const z0 = fz[(k0 % n) * 2 + si], z1 = fz[(k1 % n) * 2 + si]; sp.push((z0 - z1) / ((k1 - k0) * dur / n)); }
      }
      c.travel = sp.length ? (sp.reduce((a, b) => a + b, 0) / sp.length) * dur : 1;
      // run cycles with a flight phase (source hips bob > 10 cm): pinning the lowest foot to the floor drags the trailing
      // toe through the flight and hides the bounce, and the long low window under-reads the stride. Instead the body
      // rides the clip's own hips bob (offset so no foot ever goes through the floor), and the stride per cycle is read
      // from the stance sweep itself (steepest backward sweep of a foot over 15 % of the cycle while it is the low foot).
      let hmn = 9, hmx = -9; for (let k = 0; k < F; k++) { hmn = Math.min(hmn, hipY[k]); hmx = Math.max(hmx, hipY[k]); }
      if (hmx - hmn > (moc ? 0.06 : 0.1 * legK)) {
        let C = -9; for (let k = 0; k < F; k++) C = Math.max(C, lift[k] - hipY[k]);
        c.pin = Float32Array.from(lift);
        const n = F - 1, m = Math.max(2, Math.round(0.15 * n)); let best = 0;
        for (let si = 0; si < 2; si++) for (let k = 0; k < n; k++) {
          let ok = true; for (let q = k; q <= k + m; q++) { const i = q % n; if (fy[i * 2 + si] > fy[i * 2 + (1 - si)] + 1e-3) { ok = false; break; } }
          if (ok) best = Math.max(best, fz[(k % n) * 2 + si] - fz[((k + m) % n) * 2 + si]);
        }
        if (best > 0) { c.travel = best / (m / n); c.flight = true; }
        // grounded run (ar202611181900): the UAL jog tucks BOTH feet ~10 cm up for ~40 % of each step and its hips bob ~22 cm,
        // so riding the hips read as hopping and pinning the low foot jittered the body 6 cm frame to frame. Now the body
        // follows a smooth, small bob (RUN_BOB of the clip's hips curve) and the lower leg is re-solved (2-bone IK in its own
        // knee plane, foot orientation and fore-aft position kept) so that foot meets the floor: no float, no penetration.
        groundLegs(c, (k) => (moc ? CMU_RUN_BOB : RUN_BOB) * hipY[k]);
      }
      c.fz = fz; c.fy = fy;
      c.liftMean = c.lift.reduce((a, b) => a + b, 0) / F;
    }
    if (name === 'Jump_Start') {   // lift-off = fastest hips rise
      let bv = -9; for (let k = 1; k < F; k++) { const v = hipY[k] - hipY[k - 1]; if (v > bv) { bv = v; c.takeoff = Math.min(1, (k + 1) / (F - 1)); } }
    }
    if (name === 'Jump_Land') {    // first contact = lowest feet early in the clip ≈ start; keep 0 unless the clip starts in the air
      let k0 = 0; for (let k = 0; k < F * 0.5; k++) if (lift[k] < lift[k0] - 1e-3) k0 = k; c.contact = 0;
    }
    c.takeoff ??= 0; c.contact ??= 0;
    R.clips[name] = c;
  }
  for (const X of [UAL, MOC, IDL]) if (X) { X.mixer.stopAllAction(); X.mixer.uncacheRoot(X.src); }
  for (const [k, q] of Object.entries(P.restQ)) B[k].quaternion.copy(q);
  tRoot.updateMatrixWorld(true);
  R.info = Object.fromEntries(Object.values(R.clips).map((c) => [c.name, { dur: +c.dur.toFixed(3), travel: +c.travel.toFixed(3), off: +c.off.toFixed(3), F: c.F, takeoff: +c.takeoff.toFixed(3), lift: [Math.min(...c.lift), Math.max(...c.lift)].map((v) => +v.toFixed(3)), hip: [Math.min(...c.hipY), Math.max(...c.hipY)].map((v) => +v.toFixed(3)) }]));
  R.ms = Math.round(performance.now() - T0);
  console.log('[armory] loco clips retargeted', R.names.length, 'bones', R.ms + ' ms', JSON.stringify(R.info));
  return R;
}

// ── runtime blend ──
const ACC = [];
/** u: normalised clip time (0..1, wraps for loops). Adds w × clip(u) into the accumulator. */
function addClip(R, name, u, w, hip) {
  const c = R.clips[name]; if (!c || w <= 1e-4) return 0;
  u = c.loop || name === 'Idle_Loop' || name === 'Crouch_Idle_Loop' || name === 'Jump_Loop' ? ((u % 1) + 1) % 1 : Math.max(0, Math.min(1, u));
  // [ar202611190900] Catmull-Rom between the 30 Hz baked frames (was linear: the bones' angular velocity jumped at every
  // baked frame, the "frame by frame" look, worst in the run). Loops wrap (frame F-1 = frame 0), one-shots clamp.
  const x = u * (c.F - 1), k0 = Math.min(c.F - 2, Math.floor(x)), a = x - k0, n = R.names.length, Q = c.Q, F = c.F;
  const wrap = c.loop || name === 'Idle_Loop' || name === 'Crouch_Idle_Loop' || name === 'Jump_Loop';
  const km = k0 > 0 ? k0 - 1 : wrap ? F - 2 : 0, kp = k0 + 2 <= F - 1 ? k0 + 2 : wrap ? 1 : F - 1;
  const a2 = a * a, a3 = a2 * a, cm = -0.5 * a3 + a2 - 0.5 * a, c0 = 1.5 * a3 - 2.5 * a2 + 1, c1 = -1.5 * a3 + 2 * a2 + 0.5 * a, cp = 0.5 * a3 - 0.5 * a2;
  for (let j = 0; j < n; j++) {
    const i0 = (k0 * n + j) * 4, i1 = ((k0 + 1) * n + j) * 4, im = (km * n + j) * 4, ip = (kp * n + j) * 4;
    const x0 = Q[i0], y0 = Q[i0 + 1], z0 = Q[i0 + 2], w0 = Q[i0 + 3];
    const s1 = x0 * Q[i1] + y0 * Q[i1 + 1] + z0 * Q[i1 + 2] + w0 * Q[i1 + 3] < 0 ? -1 : 1;
    const sm1 = x0 * Q[im] + y0 * Q[im + 1] + z0 * Q[im + 2] + w0 * Q[im + 3] < 0 ? -1 : 1;
    const sp1 = x0 * Q[ip] + y0 * Q[ip + 1] + z0 * Q[ip + 2] + w0 * Q[ip + 3] < 0 ? -1 : 1;
    let qx = cm * sm1 * Q[im] + c0 * x0 + c1 * s1 * Q[i1] + cp * sp1 * Q[ip];
    let qy = cm * sm1 * Q[im + 1] + c0 * y0 + c1 * s1 * Q[i1 + 1] + cp * sp1 * Q[ip + 1];
    let qz = cm * sm1 * Q[im + 2] + c0 * z0 + c1 * s1 * Q[i1 + 2] + cp * sp1 * Q[ip + 2];
    let qw = cm * sm1 * Q[im + 3] + c0 * w0 + c1 * s1 * Q[i1 + 3] + cp * sp1 * Q[ip + 3];
    const A = ACC[j] || (ACC[j] = [0, 0, 0, 0, 0]);
    if (A[4] > 0 && A[0] * qx + A[1] * qy + A[2] * qz + A[3] * qw < 0) { qx = -qx; qy = -qy; qz = -qz; qw = -qw; }
    A[0] += qx * w; A[1] += qy * w; A[2] += qz * w; A[3] += qw * w; A[4] += w;
  }
  const cr = (arr) => cm * arr[km] + c0 * arr[k0] + c1 * arr[k0 + 1] + cp * arr[kp];
  const L = hip ? cr(c.hipY) : cr(c.lift), Hy = 0;
  ACC.lift = (ACC.lift || 0) + L * w; ACC.hip = (ACC.hip || 0) + Hy * w; ACC.w = (ACC.w || 0) + w;
  return w;
}
/** layers: [[clipName, u, weight], ...] → writes the bones; returns { lift, hip } (weighted) */
// [ar202611191130] chest as one piece: the clips put most of the run's shoulder counter-twist between DEF-spine.002 and
// .003, i.e. between the AoA's spine_03 and spine_05 (up to 34° in the run). The pecs / sternum are skinned across those
// two, so the skin under the chain sheared forward by up to 2.5 cm on one side every stride and the chain / pendant (on
// spine_05) had to be pushed off its rest to stay outside. spine_05's orientation is kept; spine_03 takes CHEST_K of the
// spine_03 → spine_05 deviation from rest (the twist moves down to the waist, where a real torso twists).
const CHEST_K = 0.65, _cq = new THREE.Quaternion(), _cq2 = new THREE.Quaternion(), _cq3 = new THREE.Quaternion(), _cI = new THREE.Quaternion();
function chestPiece(R) {
  const B = R.B, b3 = B?.spine_03, b4 = B?.spine_04, b5 = B?.spine_05, rq = R.restQ; if (!b3 || !b5 || !rq?.spine_05) return;
  const q4 = b4 && b5.parent === b4 ? b4.quaternion : _cI, r4 = b4 && b5.parent === b4 ? (rq.spine_04 || b4.quaternion) : _cI;
  const rel = _cq.multiplyQuaternions(q4, b5.quaternion), restRel = _cq2.multiplyQuaternions(r4, rq.spine_05);
  const dev = _cq3.copy(restRel).invert().multiply(rel), keep = _cI.clone().slerp(dev, 1 - CHEST_K), rel2 = restRel.clone().multiply(keep);
  b3.quaternion.multiply(rel).multiply(rel2.clone().invert());   // spine_03 · rel = spine_03' · rel2 (spine_05 world unchanged)
  b5.quaternion.copy(q4).invert().multiply(rel2);
}
export function applyClips(R, layers) {
  const n = R.names.length; for (let j = 0; j < n; j++) { const A = ACC[j] || (ACC[j] = [0, 0, 0, 0, 0]); A[0] = A[1] = A[2] = A[3] = A[4] = 0; }
  ACC.lift = ACC.hip = ACC.w = 0;
  for (const [name, u, w, hip] of layers) addClip(R, name, u, w, hip);
  if (!(ACC.w > 0)) return null;
  for (let j = 0; j < n; j++) { const A = ACC[j]; const l = Math.hypot(A[0], A[1], A[2], A[3]) || 1; R.bones[j].quaternion.set(A[0] / l, A[1] / l, A[2] / l, A[3] / l); }
  chestPiece(R);
  return { lift: ACC.lift / ACC.w, hip: ACC.hip / ACC.w };
}
/** stride per gait cycle (m) for a clip, and its phase offset (left heel strike) */
export const clipInfo = (R, name) => R?.clips[name] || null;
