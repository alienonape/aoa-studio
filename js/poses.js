// AoA Studio: procedural poses built from bone rotations on the shared Otherside/UE-mannequin rig.
// All directions are in CHARACTER space: +x = the alien's LEFT, +y = up, +z = forward (towards camera).
// Arm/leg helpers take vectors written for the LEFT side; the right side is mirrored automatically.
import * as THREE from 'three';

const DEG = Math.PI / 180;
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const JOINT_W = [1.0, 1.1, 0.8]; // curl distribution over the 3 phalanges
const smooth01 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export class Poser {
  constructor(bones, basis) {
    this.b = bones;               // name -> Bone (the body skeleton)
    this.basis = basis;           // { left, up, fwd } world-space unit vectors of the character frame (at stage yaw 0)
    this.stageQ = new THREE.Quaternion();
    this.lift = 0;
    this.hinge = {};              // hinge axes in the upper bone's local frame (elbows / knees)
    this.restQ = {};              // rest local rotations (the Poser is created while the body is in its bind pose)
    for (const [k, b] of Object.entries(bones)) this.restQ[k] = b.quaternion.clone();
    this.twistLimit = 95;         // max forearm pronation/supination (deg) relative to the bind pose (palms down = neutral)
  }
  // Signed twist (rad) of a bone's local rotation relative to rest, about its rest bone axis (+X on this rig).
  twistOf(name) {
    const b = this.b[name], r = this.restQ[name]; if (!b || !r) return 0;
    const d = b.quaternion.clone().multiply(r.clone().invert());
    const a = _v1.set(1, 0, 0).applyQuaternion(r);
    let w = d.w, s = d.x * a.x + d.y * a.y + d.z * a.z; if (w < 0) { w = -w; s = -s; }
    return 2 * Math.atan2(s, w);
  }
  // reset one arm (clavicle → fingertips) to the bind pose, e.g. to re-solve it inside an iterative fit
  resetArm(side) {
    const re = new RegExp(`^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)\\w*_${side}$`);
    for (const [k, b] of Object.entries(this.b)) if (re.test(k)) b.quaternion.copy(this.restQ[k]);
    this.b[`clavicle_${side}`]?.updateMatrixWorld(true);
  }
  // lateral offset (m, + = towards the alien's left) of a point from the chest midline
  lateral(v) { const c = this.pos('spine_05', new THREE.Vector3()); return v.clone().sub(c).dot(this.w(1, 0, 0)); }
  axisWorld(name) { const b = this.b[name]; b.updateWorldMatrix(true, false); return new THREE.Vector3(1, 0, 0).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion())).normalize(); }
  // Run after every pose solve: clamps the forearm roll to an anatomical range and spreads the upper-arm and
  // forearm roll linearly over the twist bones, so the skin twists along the limb instead of candy-wrapping
  // at the shoulder or the wrist.
  finalize() {
    const lim = this.twistLimit * DEG;
    for (const s of ['l', 'r']) {
      const U = `upperarm_${s}`, H = `hand_${s}`; if (!this.b[U] || !this.b[H]) continue;
      let th = this.twistOf(H);
      if (Math.abs(th) > lim) { const ex = th - Math.sign(th) * lim; this.worldRotateAxis(H, this.axisWorld(H), -ex); th -= ex; this.clamped = (this.clamped || 0) + 1; }
      const fa = this.axisWorld(`lowerarm_${s}`);
      this.worldRotateAxis(`lowerarm_twist_01_${s}`, fa, th * 0.66);   // near the wrist
      this.worldRotateAxis(`lowerarm_twist_02_${s}`, fa, th * 0.33);   // mid forearm
      const tu = this.twistOf(U), ua = this.axisWorld(U);
      this.worldRotateAxis(`upperarm_twist_01_${s}`, ua, -tu * 0.66);  // near the shoulder: mostly un-rolled
      this.worldRotateAxis(`upperarm_twist_02_${s}`, ua, -tu * 0.33);
    }
  }
  // Call once in the rest pose with the stage un-rotated. Elbows flex forward, knees flex backward.
  computeHinges() {
    const { fwd } = this.basis;
    const mk = (upper, lower, flexDir) => {
      if (!this.b[upper] || !this.b[lower]) return;
      const u = this.pos(lower, new THREE.Vector3()).sub(this.pos(upper, new THREE.Vector3())).normalize();
      const H = new THREE.Vector3().crossVectors(u, flexDir).normalize();
      const q = this.b[upper].getWorldQuaternion(new THREE.Quaternion()).invert();
      this.hinge[upper] = H.applyQuaternion(q);
    };
    for (const s of ['l', 'r']) {
      mk(`upperarm_${s}`, `lowerarm_${s}`, fwd);
      mk(`thigh_${s}`, `calf_${s}`, fwd.clone().negate());
    }
  }
  // character-space vector -> world-space vector
  w(x, y, z, out = new THREE.Vector3()) {
    const { left, up, fwd } = this.basis;
    out.set(0, 0, 0).addScaledVector(left, x).addScaledVector(up, y).addScaledVector(fwd, z);
    return out.applyQuaternion(this.stageQ).normalize();
  }
  pos(name, out = new THREE.Vector3()) {
    const b = this.b[name]; b.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(b.matrixWorld);
  }
  // rotate a bone by a world-space rotation (pre-multiplied in world space)
  worldRotate(name, qWorld) {
    const b = this.b[name]; if (!b) return;
    b.updateWorldMatrix(true, false);
    b.getWorldQuaternion(_q1);
    b.parent.getWorldQuaternion(_q2);
    _q3.copy(qWorld).multiply(_q1);
    b.quaternion.copy(_q2.invert().multiply(_q3));
    b.updateMatrixWorld(true);
  }
  worldRotateAxis(name, axisWorld, rad) { if (rad) this.worldRotate(name, new THREE.Quaternion().setFromAxisAngle(axisWorld, rad)); }
  // rotate bone about a character-space axis
  rot(name, axis, deg) {
    if (!deg || !this.b[name]) return;
    this.worldRotateAxis(name, this.w(axis[0], axis[1], axis[2]), deg * DEG);
  }
  aimWorld(name, childName, to) {
    const b = this.b[name], c = this.b[childName]; if (!b || !c) return;
    const from = this.pos(childName, _v1).sub(this.pos(name, _v2)).normalize();
    this.worldRotate(name, new THREE.Quaternion().setFromUnitVectors(from, to.clone().normalize()));
  }
  // point bone so that (child - bone) aligns with a character-space direction
  aim(name, childName, dir) { if (dir) this.aimWorld(name, childName, this.w(dir[0], dir[1], dir[2])); }
  // Roll the upper bone about its own axis so the lower bone can reach `lowerDirWorld` with a pure hinge
  // bend (fixes candy-wrapper elbows/knees and backwards-bending joints at extreme angles).
  alignHinge(upper, lower, lowerDirWorld) {
    const H0 = this.hinge[upper]; if (!H0) return;
    const u = this.pos(lower, new THREE.Vector3()).sub(this.pos(upper, new THREE.Vector3())).normalize();
    const p = lowerDirWorld.clone().addScaledVector(u, -lowerDirWorld.dot(u));      // wanted bend direction (unnormalised)
    const H = H0.clone().applyQuaternion(this.b[upper].getWorldQuaternion(new THREE.Quaternion()));
    const F = new THREE.Vector3().crossVectors(H, u).normalize();                    // current flex direction
    // The hinge is ill-defined for an (almost) straight limb. Instead of a hard cut-off (the old
    // `if (len < 0.2) return` toggled the whole upper-arm roll on/off between two frames, which made Idle and
    // Cheering look like they skipped a frame), bias the wanted direction towards the current one: the roll
    // then goes smoothly to 0 as the limb straightens and is continuous everywhere.
    p.addScaledVector(F, 0.08);
    const ang = Math.atan2(new THREE.Vector3().crossVectors(F, p).dot(u), F.dot(p));
    this.worldRotateAxis(upper, u, ang);
  }
  m(side, d) { return d && (side === 'l' ? d : [-d[0], d[1], d[2]]); }
  arm(side, upper, lower, hand, clavicle) {
    if (clavicle) this.rot(`clavicle_${side}`, side === 'l' ? [0, 0, 1] : [0, 0, -1], clavicle);
    const U = `upperarm_${side}`, L = `lowerarm_${side}`;
    this.aim(U, L, this.m(side, upper));
    if (lower) { const lw = this.w(...this.m(side, lower)); this.alignHinge(U, L, lw); this.aimWorld(L, `hand_${side}`, lw); }
    if (hand) this.aim(`hand_${side}`, `middle_01_${side}`, this.m(side, hand));
  }
  leg(side, thigh, calf) {
    const T = `thigh_${side}`, C = `calf_${side}`;
    this.aim(T, C, this.m(side, thigh));
    if (calf) { const cw = this.w(...this.m(side, calf)); this.alignHinge(T, C, cw); this.aimWorld(C, `foot_${side}`, cw); }
  }
  spine(axis, deg) { for (const n of ['spine_01', 'spine_02', 'spine_03']) this.rot(n, axis, deg / 3); }
  chest(axis, deg) { for (const n of ['spine_04', 'spine_05']) this.rot(n, axis, deg / 2); }
  head(axis, deg) { this.rot('neck_01', axis, deg * 0.4); this.rot('head', axis, deg * 0.6); }
  pelvis(axis, deg) { this.rot('pelvis', axis, deg); }
  // ── hands ──
  handFrame(side) {
    const f = this.pos(`middle_01_${side}`, new THREE.Vector3()).sub(this.pos(`hand_${side}`, new THREE.Vector3())).normalize();
    const s = this.pos(`index_01_${side}`, new THREE.Vector3()).sub(this.pos(`pinky_01_${side}`, new THREE.Vector3()));
    s.addScaledVector(f, -s.dot(f)).normalize();                           // across the knuckles, towards the thumb
    const n = side === 'l' ? new THREE.Vector3().crossVectors(f, s) : new THREE.Vector3().crossVectors(s, f); // palm normal
    return { f, s, n: n.normalize() };
  }
  // Roll the hand about the forearm so the palm faces a character-space direction (written for the LEFT hand;
  // x is mirrored for the right hand, so [-1,0,0] = palm towards the body's midline on both sides). The roll is spread over
  // the forearm twist bones (wrist 2/3, mid 1/3) so the skin twists along the forearm instead of at the wrist.
  palm(side, dir) {
    const H = `hand_${side}`, L = `lowerarm_${side}`; if (!this.b[H]) return;
    const a = this.pos(H, new THREE.Vector3()).sub(this.pos(L, new THREE.Vector3())).normalize();
    const want = this.w(...this.m(side, dir)); want.addScaledVector(a, -want.dot(a));   // LEFT-side convention, mirrored for 'r'
    const { n } = this.handFrame(side); const cur = n.clone().addScaledVector(a, -n.dot(a));
    const wgt = smooth01((Math.min(want.length(), cur.length()) - 0.05) / 0.25); if (wgt <= 0) return;
    want.normalize(); cur.normalize();
    const ang = Math.atan2(new THREE.Vector3().crossVectors(cur, want).dot(a), cur.dot(want));
    this.worldRotateAxis(H, a, ang * wgt);       // twist bones + anatomical clamp are applied in finalize()
  }
  // curl fingers: {index, middle, ring, pinky, thumb, all} in degrees per joint; each finger curls about its own axis
  fingers(side, curl) {
    if (!this.b[`index_01_${side}`]) return;
    const { n } = this.handFrame(side);
    for (const name of FINGERS) {
      const deg = curl[name] ?? curl.all ?? 0; if (!deg) continue;
      const fd = this.pos(`${name}_02_${side}`, new THREE.Vector3()).sub(this.pos(`${name}_01_${side}`, new THREE.Vector3())).normalize();
      const axis = new THREE.Vector3().crossVectors(fd, n).normalize();
      ['01', '02', '03'].forEach((j, i) => this.worldRotateAxis(`${name}_${j}_${side}`, axis, deg * JOINT_W[i] * DEG));
    }
    if (curl.thumb) this.thumbTo(side, curl.thumbTarget || 'middle', curl.thumb);
  }
  // spread a finger sideways (positive = towards the thumb)
  spread(side, finger, deg) {
    const { n, s } = this.handFrame(side);
    const fd = this.pos(`${finger}_02_${side}`, new THREE.Vector3()).sub(this.pos(`${finger}_01_${side}`, new THREE.Vector3())).normalize();
    const sign = new THREE.Vector3().crossVectors(n, fd).dot(s) >= 0 ? 1 : -1;
    this.worldRotateAxis(`${finger}_01_${side}`, n, sign * deg * DEG);
  }
  // fold the thumb across the palm onto the middle phalanx of `target` finger; amt 0..100
  thumbTo(side, target = 'middle', amt = 60, goalOverride = null) {
    const k = Math.min(1, amt / 90);
    const { n } = this.handFrame(side);
    const goal = goalOverride || this.pos(`${target}_02_${side}`, new THREE.Vector3()).addScaledVector(n, 0.012);
    for (const [j, nxt, w] of [['01', '02', 0.75], ['02', '03', 1.0]]) {
      const a = this.pos(`thumb_${j}_${side}`, new THREE.Vector3());
      const cur = this.pos(`thumb_${nxt}_${side}`, new THREE.Vector3()).sub(a).normalize();
      const want = goal.clone().sub(a).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(cur, want);
      this.worldRotate(`thumb_${j}_${side}`, new THREE.Quaternion().slerp(q, k * w));
    }
  }
  // Full fist: all 3 joints of every finger curled (MCP/PIP/DIP), then the thumb wrapped across the front
  // of the fist, over the middle phalanges of the index + middle fingers. Thumb targets are given in the hand
  // frame (f = along the fingers, s = towards the thumb, n = out of the palm), in metres for this rig's hand.
  fist(side, amt = 100) {
    this.fingers(side, { index: amt * 0.95, middle: amt, ring: amt * 1.02, pinky: amt * 1.05 });
    const { f, s, n } = this.handFrame(side), h = this.pos(`hand_${side}`, new THREE.Vector3());
    const k = this.pos(`middle_01_${side}`, new THREE.Vector3()).sub(h).dot(f) / 0.091;   // hand-size scale
    const at = (a, b, c) => h.clone().addScaledVector(f, a * k).addScaledVector(s, b * k).addScaledVector(n, c * k);
    const T = (j) => `thumb_${j}_${side}`;
    this.aimWorld(T('01'), T('02'), at(0.055, 0.026, 0.05).sub(this.pos(T('01'))));
    this.aimWorld(T('02'), T('03'), at(0.075, 0.009, 0.071).sub(this.pos(T('02'))));
    this.aimAxis(T('03'), at(0.078, -0.022, 0.075).sub(this.pos(T('03'))));
  }
  // flat hand thumb: lay the thumb alongside the index finger, in the plane of the palm (claps, karate chops)
  thumbAlong(side, k = 1) {
    const { f, s, n } = this.handFrame(side), h = this.pos(`hand_${side}`, new THREE.Vector3());
    const sc = this.pos(`middle_01_${side}`, new THREE.Vector3()).sub(h).dot(f) / 0.091;
    const at = (a, b, c) => h.clone().addScaledVector(f, a * sc).addScaledVector(s, b * sc).addScaledVector(n, c * sc);
    const T = (j) => `thumb_${j}_${side}`;
    const q = (name, child, goal) => { const cur = this.pos(child, new THREE.Vector3()).sub(this.pos(name, new THREE.Vector3())).normalize(); this.worldRotate(name, new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(cur, goal.sub(this.pos(name, new THREE.Vector3())).normalize()), k)); };
    q(T('01'), T('02'), at(0.05, 0.03, 0.004));
    q(T('02'), T('03'), at(0.085, 0.028, 0.004));
  }
  // rotate a bone so its own +X (bone length axis on this rig) points along a world direction
  aimAxis(name, dirWorld) {
    if (!this.b[name]) return;
    this.worldRotate(name, new THREE.Quaternion().setFromUnitVectors(this.axisWorld(name), dirWorld.clone().normalize()));
  }
  relaxed(side, amt = 14) { this.fingers(side, { index: amt * 0.7, middle: amt, ring: amt * 1.15, pinky: amt * 1.3 }); }
  openHand(side) { this.fingers(side, { index: 2, middle: 3, ring: 4, pinky: 5 }); this.spread(side, 'index', 4); this.spread(side, 'pinky', -6); }
}

// ── shared building blocks (also used by the keyframed dances) ──
export const REST_UP = [0.17, -1, 0.02], REST_LO = [0.1, -1, 0.2];
export function restArms(P, sway = 0) {
  P.arm('l', REST_UP, [REST_LO[0], -1, REST_LO[2] + sway]);
  P.arm('r', REST_UP, [REST_LO[0], -1, REST_LO[2] - sway]);
  P.relaxed('l'); P.relaxed('r');
}
export function onHip(P, side) {
  P.arm(side, [0.75, -0.5, -0.32], [-0.72, -0.5, 0.42], [-0.35, -1, 0.25]);
  P.fingers(side, { all: 25 });
}
export function stance(P, spread = 0.1) { P.leg('l', [spread, -1, 0.02], [spread * 0.6, -1, -0.02]); P.leg('r', [spread, -1, 0.02], [spread * 0.6, -1, -0.02]); }
export function squat(P, k, spread = 0.12) { // k 0..1 knee bend (feet stay roughly planted via negative lift)
  P.leg('l', [spread, -1, 0.55 * k], [spread * 0.6, -1, -0.55 * k]); P.leg('r', [spread, -1, 0.55 * k], [spread * 0.6, -1, -0.55 * k]);
  P.lift = -0.09 * k * k - 0.02 * k;
}
export function vSign(P, side) {
  P.fingers(side, { index: 0, middle: 0, ring: 95, pinky: 100, thumb: 85, thumbTarget: 'ring' });
  P.spread(side, 'index', 9); P.spread(side, 'middle', -9);
}
export function pointFinger(P, side) {
  P.fingers(side, { index: 0, middle: 95, ring: 100, pinky: 105, thumb: 80, thumbTarget: 'middle' });
}


// ── GOchain: both-hands "point at the chain" idle + the "put on" emote ──
// Arm keyframes were fitted numerically on the rig (fingertip / palm targets in character space, measured at
// stage yaw 0 against the worn GOchain: card centre ≈ (0, 1.096, 0.084) m) and are blended per component, so a
// pose is always one P.arm()/P.palm()/P.aim() solve per side (left vectors, the right side mirrors).
const GC_POINT_IN = { U: [0.5695, -0.5, 0.0047], L: [-0.3875, 0.2508, 0.7055], Hd: [-1.3656, -0.3175, 0.0195], palm: [0.168, 0.664, -0.676] };   // fingertips at the card's edges
const GC_POINT_OUT = { U: [0.57, -0.5, 0.005], L: [-0.216, 0.251, 0.58], Hd: [-1.913, -0.38, 0.223], palm: [0.027, 0.695, -1.121] };         // pulled back ~3 cm (jab wind-up)
const GC_POINT_PERIOD = 3.2, GC_JAB = 0.8;          // every component repeats with 3.2 s (jab 0.8 s, breath 1.6 s): seamless loop
const lerpArr = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const TAU = Math.PI * 2;
// gc-point parameters at time t (also the target the put-on emote blends into)
export function gcPointParams(t) {
  const out = {}, ph = TAU * t / GC_POINT_PERIOD;
  for (const s of ['l', 'r']) {
    // jab envelope: 0 = wound back, 1 = fingertips on the card. The right hand trails by a few hundredths of a second
    const j = 0.5 - 0.5 * Math.cos(TAU * (t - (s === 'r' ? 0.07 : 0)) / GC_JAB), k = j * j * (3 - 2 * j);
    out[s] = { U: lerpArr(GC_POINT_OUT.U, GC_POINT_IN.U, k), L: lerpArr(GC_POINT_OUT.L, GC_POINT_IN.L, k), Hd: lerpArr(GC_POINT_OUT.Hd, GC_POINT_IN.Hd, k), palm: lerpArr(GC_POINT_OUT.palm, GC_POINT_IN.palm, k), clav: 0, g: 0 };
  }
  const j = 0.5 - 0.5 * Math.cos(TAU * t / GC_JAB);
  const glance = Math.max(0, Math.sin(ph)) ** 2;                  // once per loop: a longer look down at the chain
  out.head = 8 + 7 * j + 7 * glance;                              // + = chin down: nods with every jab
  out.yaw = Math.sin(ph) * 7 * (1 - glance * 0.6);
  out.tilt = Math.sin(ph + 0.6) * 4;
  out.chest = -2 + 3 * j + Math.sin(2 * ph) * 1.2;                // leans into the jab + breathing (1.6 s)
  out.sway = Math.sin(ph);                                        // hips rock side to side over the loop
  out.squat = 0.06 + 0.16 * j;                                    // knee bounce on every jab
  return out;
}
const GC_GRIP = { index: 50, middle: 55, ring: 60, pinky: 62, thumb: 45 }, GC_PT = { index: 0, middle: 95, ring: 100, pinky: 105, thumb: 80 };
// one solve from a parameter set (both hands); g = 0 pointing finger … 1 gripping the chain
function gcApply(P, q) {
  P.pelvis([0, 0, 1], (q.sway || 0) * 3); P.spine([0, 0, 1], -(q.sway || 0) * 2);
  P.chest([1, 0, 0], q.chest || 0);
  P.head([1, 0, 0], q.head || 0); P.head([0, 1, 0], q.yaw || 0); P.head([0, 0, 1], q.tilt || 0);
  for (const s of ['l', 'r']) {
    const a = q[s];
    P.arm(s, a.U, a.L, null, a.clav || 0);
    P.palm(s, a.palm);
    P.aim(`hand_${s}`, `middle_01_${s}`, P.m(s, a.Hd));        // wrist after the palm roll (as in Hype)
    const c = {}; for (const f of Object.keys(GC_PT)) c[f] = GC_PT[f] + (GC_GRIP[f] - GC_PT[f]) * a.g;
    P.fingers(s, { ...c, thumbTarget: 'middle' });
  }
  squat(P, q.squat || 0, 0.11);
}
// put-on keys: arms hold the chain by its two sides (palm centres = the chain's side points, see main.js gcRig)
const GC_ARM = (U, L, Hd, clav = 0) => ({ U, L, Hd, palm: [-1, 0, 0], clav, g: 1 });
const GC_PUTON_KEYS = [
  { t: 0.00, a: GC_ARM([0.05, -0.867, 0.35], [-0.25, 0, 1.215], [0.25, 0.281, 0.996]), head: 14, chest: 2, squat: 0.06, w: 1, tilt: 28 },        // chain held low in front, looking at it
  { t: 0.40, a: GC_ARM([0.05, -1.031, 0.35], [-0.25, -0.25, 1.629], [0.03, -0.02, 1]), head: 16, chest: 5, squat: 0.24, w: 1, tilt: 30 },         // dip (anticipation)
  { t: 1.05, a: GC_ARM([0.5, 1.125, 0.35], [-0.2, 0.75, 0.1], [-0.333, 1.727, 0.373], 26), head: -14, chest: -6, squat: 0.02, w: 1, tilt: 0 },    // up over the head
  { t: 1.50, a: GC_ARM([0.25, 0.75, 0.342], [-0.208, 1.672, 0.108], [-0.075, 0.984, -0.134], 40), head: -16, chest: -7, squat: 0.0, w: 1, tilt: 0 }, // highest: shoulders up
  { t: 2.15, a: GC_ARM([1.245, 0.784, 0.399], [-1.007, 0.973, 0.254], [-1.382, 1.395, 0.062]), head: 2, chest: -1, squat: 0.08, w: 1, tilt: 0 },   // lowering past the face
  { t: 2.55, a: GC_ARM([0.948, 0.284, 0.399], [-1.577, 0.715, -0.332], [-2.609, 0.668, -0.383]), head: 6, chest: 0, squat: 0.12, w: 1, tilt: 0 },  // at the neck: let go
  { t: 2.85, a: GC_ARM([0.9, 0.05, 0.4], [-1.4, 0.55, -0.1], [-2.2, 0.4, -0.2]), head: 12, chest: 1, squat: 0.1, w: 0, tilt: 0 },                 // hands come off, look down
];
export const GC_PUTON_DURATION = 3.7;
const GC_RELEASE = [2.55, 2.8];                     // chain weight 1 → 0 (ease-in: the chain falls the last few cm)
function gcKeyParams(k) { return { l: { ...k.a }, r: { ...k.a }, head: k.head, chest: k.chest, squat: k.squat, yaw: 0, tilt: 0, sway: 0 }; }
// non-uniform Catmull-Rom (Hermite with tangents scaled by the key spacing) over flat number arrays
function flat(q) { const o = [q.head, q.chest, q.squat, q.yaw, q.tilt, q.sway]; for (const s of ['l', 'r']) { const a = q[s]; o.push(...a.U, ...a.L, ...a.Hd, ...a.palm, a.clav, a.g); } return o; }
function unflat(v) { const q = { head: v[0], chest: v[1], squat: v[2], yaw: v[3], tilt: v[4], sway: v[5] }; let i = 6;
  for (const s of ['l', 'r']) { q[s] = { U: v.slice(i, i + 3), L: v.slice(i + 3, i + 6), Hd: v.slice(i + 6, i + 9), palm: v.slice(i + 9, i + 12), clav: v[i + 12], g: v[i + 13] }; i += 14; }
  return q; }
function spline(times, vals, t) {
  const n = times.length; if (t <= times[0]) return vals[0].slice(); if (t >= times[n - 1]) return vals[n - 1].slice();
  let i = 0; while (t > times[i + 1]) i++;
  const t0 = times[i], t1 = times[i + 1], h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  const tan = (j) => { if (j === 0 || j === n - 1) return vals[j].map(() => 0); const d = times[j + 1] - times[j - 1]; return vals[j].map((x, c) => (vals[j + 1][c] - vals[j - 1][c]) / d); };
  const m0 = tan(i), m1 = tan(i + 1);
  return vals[i].map((p0, c) => h00 * p0 + h10 * h * m0[c] + h01 * vals[i + 1][c] + h11 * h * m1[c]);
}
// [2026-10-25] the looping cycle: put-on (0 … GC_PUTON_DURATION, unchanged) + worn hold + a smooth reset back to frame 0
// (the chain's carry weight eases 0 → 1, so it rises from the neck back into the hands; it is a pure function of t, so
// every loop starts with the chain in the hands and nothing can stay stuck on or go missing)
export const GC_PUTON_HOLD = 1.0, GC_PUTON_BACK = 0.9, GC_PUTON_CYCLE = GC_PUTON_DURATION + GC_PUTON_HOLD + GC_PUTON_BACK;
export function gcPutonLoop(t) {
  if (t <= GC_PUTON_DURATION) return { q: gcPutonParams(t), carry: gcPutonChain(t) };
  const end = flat(gcPutonParams(GC_PUTON_DURATION)), carryEnd = gcPutonChain(GC_PUTON_DURATION);
  if (t <= GC_PUTON_DURATION + GC_PUTON_HOLD) return { q: unflat(end), carry: carryEnd };
  const u0 = Math.min(1, (t - GC_PUTON_DURATION - GC_PUTON_HOLD) / GC_PUTON_BACK), u = u0 * u0 * (3 - 2 * u0);
  const first = flat(gcPutonParams(0)), c0 = gcPutonChain(0);
  return { q: unflat(end.map((v, i) => v + (first[i] - v) * u)), carry: { w: u, tilt: carryEnd.tilt + (c0.tilt - carryEnd.tilt) * u } };
}
let gcPutonCache = null;
function gcPutonParams(t) {
  if (!gcPutonCache) {
    const keys = GC_PUTON_KEYS.map((k) => ({ t: k.t, v: flat(gcKeyParams(k)) }));
    keys.push({ t: GC_PUTON_DURATION, v: flat(gcPointParams(0)) });   // ends exactly on gc-point's first frame
    gcPutonCache = { times: keys.map((k) => k.t), vals: keys.map((k) => k.v) };
  }
  return unflat(spline(gcPutonCache.times, gcPutonCache.vals, t));
}
export function gcPutonChain(t) {   // chain carried by the hands: weight w (1 = in the hands) and loop tilt (deg, front down)
  const [a, b] = GC_RELEASE, u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  const w = 1 - u * u;                                                     // ease-in: slow release, quick drop
  const tk = GC_PUTON_KEYS.map((k) => k.t), tl = GC_PUTON_KEYS.map((k) => [k.tilt]);
  return { w, tilt: spline(tk, tl, Math.min(t, tk[tk.length - 1]))[0] };
}

// Pose library. `animated` poses are re-evaluated every frame with time t (seconds).
// ── Ki Charge (Goku power-up, after the user's refs/goku_move.gif) ─────────────────────────────────────────────────
// v3 (user: the v2 sumo squat "looks like he poops"): heroic power stance like Goku in refs/goku_move.gif. Torso upright,
// chest puffed forward, back straight, pelvis level (NOT pushed back / dropped low); medium-wide stance, feet planted
// wide (~1.5x shoulders, per the back-view ref back_ref.mp4), knees bent ~30° and pushed outward, thighs ~27° off vertical; fists clenched, elbows
// chambered back (see the arms note below), shoulders tense/raised, chin slightly down with the face visible.
// Timeline: a one-off wind-up (stand → stance + one chambered arm → double chamber, KI_WIND s), then a seamless KI_LOOP s charge:
// fast whole-body tremor, pulsing chest, squeezing fists, and a power BURST every KI_LOOP/2 s (chest puffs,
// arms tense with the elbows kept back, head snaps up; the hips never sink) settling back into the stance. kiState(t) gives the aura its intensity + burst envelope.
export const KI_WIND = 1.6, KI_LOOP = 3.0, KI_DURATION = KI_LOOP;
const kSmooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const kBurst = (x) => (x < 0.07 ? kSmooth(x / 0.07) : Math.exp(-(x - 0.07) * 6.5) * (1 - kSmooth((x - 0.85) / 0.15)));   // sharp jolt, ~0.4 s settle
export function kiState(t) {
  // v4: pose 1 (one elbow chambered) has only a faint flicker (I ≈ 0.06); the aura IGNITES (I + a burst) exactly as the
  // body snaps into pose 2 (double chamber) at w 0.55–0.68
  if (t < KI_WIND) { const w = t / KI_WIND; return { I: 0.06 + 0.94 * kSmooth((w - 0.55) / 0.12), b: w > 0.55 ? kSmooth((w - 0.55) / 0.1) * (1 - kSmooth((w - 0.68) / 0.32)) : 0, wind: w }; }
  const u = ((t - KI_WIND) / KI_LOOP) % 1;
  return { I: 1, b: kBurst((u * 2) % 1), u, wind: 1 };
}
export const kiPower = (t) => kiState(t).I;
// key poses (left side; mirrored): th/ca = thigh/calf dirs, up/lo = upper/lower arm dirs, cl = clavicle shrug.
// Arms (after goku_move.gif): the wind-up starts ASYMMETRIC: the KI_CHAMBER arm (screen-right from the front) chambered
// like a karate punch (uc/lc: upper arm tucked against the side, elbow pointing BACK, fist at rib/side-of-chest level),
// the other flared out (up/lo: elbow ≈ 90°, fist in front at chest level). Then the other elbow pulls back too → DOUBLE
// CHAMBER, which is the charge-loop pose; bursts puff the chest and tense the arms, elbows stay back.
const KI_CHAMBER = 'l';
const KI_STAND = { th: [0.1, -1, 0.02], ca: [0.06, -1, -0.02], up: REST_UP, lo: REST_LO, uc: REST_UP, lc: REST_LO, cl: 0, sp: 0, hd: 0, ch: 0, f: 30 };
const KI_OPEN = { th: [0.42, -0.85, 0.26], ca: [0.05, -1, -0.1], up: [0.74, -0.6, 0.26], lo: [-0.34, 0.74, 0.6], uc: [0.2, -0.86, -0.46], lc: [0.06, 0.22, 1], cl: 10, sp: 0, hd: 8, ch: -6, f: 100 };
const KI_CLENCH = { th: [0.44, -0.84, 0.26], ca: [0.05, -1, -0.1], up: [0.3, -0.8, -0.5], lo: [0.06, 0.26, 1], uc: [0.3, -0.8, -0.5], lc: [0.06, 0.26, 1], cl: 14, sp: -2, hd: 10, ch: -10, f: 108 };
const KI_BASE = { th: [0.44, -0.84, 0.26], ca: [0.05, -1, -0.1], up: [0.28, -0.84, -0.46], lo: [0.06, 0.24, 1], uc: [0.28, -0.84, -0.46], lc: [0.06, 0.24, 1], cl: 14, sp: -1, hd: 8, ch: -8, f: 100 };
const KI_BURST = { th: [0.42, -0.86, 0.25], ca: [0.05, -1, -0.1], up: [0.34, -0.78, -0.52], lo: [0.12, 0.38, 0.94], uc: [0.34, -0.78, -0.52], lc: [0.12, 0.38, 0.94], cl: 24, sp: -3, hd: -3, ch: -15, f: 110 };
const kLerp = (A, B, k) => { const o = {}; for (const key in A) o[key] = Array.isArray(A[key]) ? A[key].map((v, i) => v + (B[key][i] - v) * k) : A[key] + (B[key] - A[key]) * k; return o; };
// smooth burst flex for the BODY (the aura keeps the sharper kiState().b): one ease-in/out bump per half loop, 0 between
const kiFlex = (u) => { if (u === undefined) return 0; const x = (u * 2) % 1; return x < 0.6 ? Math.pow(Math.sin(Math.PI * x / 0.6), 2) : 0; };
function kiCharge(P, t) {
  const S = kiState(t); let q;
  if (t < KI_WIND) { const w = S.wind;
    // stand → power stance with ONE elbow chambered, the other arm out (hold) → the other elbow pulls back too (double
    // chamber, with a jolt) → settle into the charge base
    // pose 1 is reached by w 0.25 and HELD (~0.5 s), then a smooth snap (≈0.2 s) into pose 2 synced with the aura ignition
    q = w < 0.25 ? kLerp(KI_STAND, KI_OPEN, kSmooth(w / 0.25)) : w < 0.55 ? KI_OPEN : w < 0.68 ? kLerp(KI_OPEN, KI_CLENCH, kSmooth((w - 0.55) / 0.13)) : kLerp(KI_CLENCH, KI_BASE, kSmooth((w - 0.68) / 0.32));
  } else q = kLerp(KI_BASE, KI_BURST, kiFlex(S.u));
  // v4 (user: "looks like he's having a seizure"): NO arm jitter / flailing. Only a very subtle, low-amplitude tension
  // shake on the body + shoulders (loop harmonics → seamless), and each burst is ONE smooth flex / chest puff (kiFlex).
  const u = S.u ?? 0, J = (k, ph = 0) => Math.sin(2 * Math.PI * k * u + ph), amp = 0.3 * (0.25 + 0.75 * S.I) * (1 + 0.5 * (S.u === undefined ? 0 : kiFlex(u)));
  const sh = (k, ph) => amp * (0.55 * J(k, ph) + 0.45 * J(k + 7, ph * 1.9 + 0.4));
  const pulse = 0.5 + 0.5 * J(2, -Math.PI / 2);                               // slow chest heave, one per burst
  const hip0 = P.pos('thigh_l').y - P.pos('foot_l').y;                        // rest hip→ankle drop (pose is at rest here)
  P.pelvis([1, 0, 0], -1 + sh(43, 0.2) * 0.5); P.pelvis([0, 0, 1], sh(47, 1.3) * 0.8);
  P.spine([1, 0, 0], q.sp + sh(41, 0.7) * 1.2); P.spine([0, 0, 1], sh(53, 2.1) * 1.2);
  P.chest([1, 0, 0], q.ch - 3.5 * pulse * S.I + sh(59, 0.5) * 0.8);
  P.head([1, 0, 0], q.hd + sh(61, 1.7) * 1.4); P.head([0, 0, 1], sh(67, 0.9) * 1.0);
  for (const s of ['l', 'r']) {
    const o = s === 'l' ? 0 : 2.2;
    const cb = s === KI_CHAMBER, U = cb ? q.uc : q.up, Lo = cb ? q.lc : q.lo;
    P.arm(s, U, Lo, null, q.cl + sh(79, o) * 1.2);                             // firm arms; only the shoulders carry the tension shake
    P.fist(s, Math.min(100, q.f));
    P.leg(s, q.th, q.ca);
  }
  P.lift = (P.pos('thigh_l').y - P.pos('foot_l').y) - hip0 + 0.004 * sh(89, 0);
}
// ── Ki Float (v5: the alien's default while Prime8 Nana is out; after refs/stand_pose_ref.jpg) ──────────────────────
// Calm, confident standing pose: upright, feet ~hip/shoulder width with the toes slightly out, legs straight, arms hanging
// at the sides slightly away from the body, elbows nearly straight, fists loosely clenched, shoulders broad, head slightly
// down. Timeline: stand KF_STAND s → smooth take-off over KF_RISE s to a ~0.4 m hover (legs relax a touch) → seamless
// KF_LOOP s hover with a slow bob. The SAME pose is kept standing and floating (no shake). kfState(t) drives both auras
// (they ignite from the ground as the take-off starts) and Nana's stand → float (main.js nanaAt).
export const KF_STAND = 1.0, KF_RISE = 1.0, KF_LOOP = 4.0, KF_HOVER = 0.4;
export function kfState(t) {
  const r = kSmooth((t - KF_STAND) / KF_RISE), u = t < KF_STAND + KF_RISE ? undefined : ((t - KF_STAND - KF_RISE) / KF_LOOP) % 1;
  const tl = Math.max(0, t - KF_STAND), bob = Math.sin((2 * Math.PI * tl) / KF_LOOP);      // bob starts with the take-off, loop-harmonic
  const I = kSmooth((t - KF_STAND + 0.1) / (KF_RISE * 0.9));                              // aura ignites as they lift off
  const b = (u === undefined ? 0.5 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - KF_STAND) / KF_RISE))) : 0) + 0.25 * Math.pow(Math.sin((2 * Math.PI * tl) / KF_LOOP), 2);   // soft pulses
  return { r, u, I, b, bob };
}
export function kiFloat(P, t) {
  // stand (ref pose) → take-off: head lifts a little, chest opens, fists tighten → hover: slow breathing, a gentle sway,
  // arms easing slightly out, and a soft clench on each aura pulse. Every term is smooth / loop-harmonic (no jitter).
  const S = kfState(t), r = S.r, tl = Math.max(0, t - KF_STAND), w = (2 * Math.PI) / KF_LOOP, C = Math.cos, Sn = Math.sin;
  const br = Sn(2 * w * tl) * r, sw = Sn(w * tl + 0.6) * r, pulse = Math.pow(Sn(w * tl), 2) * r;   // breathing x2, sway x1, pulse (= the aura's soft pulse)
  P.pelvis([0, 0, 1], 1.5 * sw); P.spine([0, 0, 1], -1.0 * sw); P.spine([1, 0, 0], -1 - 1.5 * r + 0.6 * br);
  P.chest([1, 0, 0], -4 - 4 * r - 0.8 * br - 1.5 * pulse); P.head([1, 0, 0], 9 - 5 * r + 1.2 * br); P.head([0, 0, 1], -1.2 * sw);
  for (const s of ['l', 'r']) {
    const m = s === 'l' ? 1 : -1, out = 0.3 + 0.1 * r + 0.03 * pulse + 0.015 * m * sw;
    P.arm(s, [out, -1, 0.02 + 0.02 * C(w * tl) * r], [out - 0.06, -1, 0.1 + 0.03 * r], null, 2 + 2 * r);   // hanging, slightly away, elbows nearly straight
    P.fist(s, 65 + 25 * r + 10 * pulse);                                                   // loosely clenched → tighter on take-off, soft clench per pulse
    P.leg(s, [0.1, -1, 0.02 + 0.06 * r], [0.07, -1, -0.02 - 0.08 * r]);                    // straight; in the air the knees relax a touch
    P.rot(`foot_${s}`, [0, 1, 0], m * 10);                                                 // toes slightly out
    if (r > 0) P.rot(`foot_${s}`, [1, 0, 0], 14 * r);                                      // ... and hang a little once airborne
  }
  P.lift = r * (KF_HOVER + 0.05 * S.bob);
}
export const POSES = [
  { id: 'idle', name: 'Idle', animated: true, apply(P, t) {
      const br = Math.sin(t * 1.7);
      P.spine([1, 0, 0], 1.2 + br * 0.9); P.chest([1, 0, 0], -br * 0.6);
      P.head([0, 1, 0], Math.sin(t * 0.45) * 6); P.head([1, 0, 0], 2 + Math.sin(t * 0.8) * 1.5);
      P.pelvis([0, 0, 1], Math.sin(t * 0.6) * 1.2);
      restArms(P, br * 0.03);
      stance(P, 0.08);
    } },
  { id: 'wave', name: 'Wave', animated: true, apply(P, t) {
      const s = Math.sin(t * 7);
      P.head([0, 0, 1], 5); P.spine([0, 0, 1], 3);
      P.arm('r', [0.95, 0.12, 0.12], [0.05 + s * 0.42, 1, 0.1], null, 4);
      P.palm('r', [0, 0, 1]); P.openHand('r');
      P.arm('l', REST_UP, REST_LO); P.relaxed('l');
      stance(P, 0.08);
    } },
  { id: 'flex', name: 'Flex', apply(P) {
      P.chest([1, 0, 0], -6); P.head([1, 0, 0], -4);
      P.arm('l', [1, 0.12, 0.05], [-0.28, 1, 0.12], null, 8); P.arm('r', [1, 0.12, 0.05], [-0.28, 1, 0.12], null, 8);
      P.palm('l', [-0.6, 0, 0.6]); P.palm('r', [-0.6, 0, 0.6]);   // fists face the head
      P.fist('l'); P.fist('r');
      stance(P, 0.16);
    } },
  { id: 'power', name: 'Power Stance', apply(P) {
      P.chest([1, 0, 0], -5); P.head([1, 0, 0], -3);
      onHip(P, 'l'); onHip(P, 'r');
      stance(P, 0.2);
    } },
  { id: 'point', name: 'Point', apply(P) {
      // diagonal point (out and forward) so the arm reads in silhouette from the front camera
      P.spine([0, 1, 0], 14); P.head([0, 1, 0], -16); P.head([1, 0, 0], -3);
      P.arm('r', [0.8, 0.12, 0.62], [0.72, 0.14, 0.68], [0.7, 0.14, 0.7]);
      P.palm('r', [0.15, -1, 0]);              // palm down, knuckles up: classic "you!" point
      pointFinger(P, 'r');
      onHip(P, 'l');
      stance(P, 0.12);
    } },
  { id: 'peace', name: 'Peace', apply(P) {
      P.head([0, 0, 1], 9); P.spine([0, 0, 1], -3);
      P.arm('r', [0.6, -0.55, 0.55], [-0.12, 1, 0.22], [0, 1, 0.08]);
      P.palm('r', [0.1, 0, 1]);                // palm to camera
      vSign(P, 'r');
      onHip(P, 'l');
      stance(P, 0.12);
    } },
  { id: 'crossed', name: 'Crossed Arms', apply(P) {
      P.chest([1, 0, 0], -3); P.head([1, 0, 0], -5);
      P.arm('l', [-0.1, -0.78, 0.62], [-1, 0.08, -0.02], null, -3);   // under: hand tucks below the right forearm
      P.arm('r', [-0.2, -0.6, 0.82], [-1, 0.18, 0.5], null, -3);      // over, in front
      P.palm('l', [0, 0, -1]); P.palm('r', [0, 0.3, -1]);
      P.fingers('l', { all: 60 }); P.fingers('r', { all: 22 });
      stance(P, 0.14);
    } },
  { id: 'cheer', name: 'Cheering', animated: true, apply(P, t) {
      // sin² instead of |sin|: same bounce rate, but continuous velocity (|sin| had a hard cusp on every landing)
      const ph = t * 5.2, b = Math.sin(ph) ** 2;
      P.spine([1, 0, 0], -4 - b * 4); P.head([1, 0, 0], -8 - b * 6);
      P.arm('l', [0.55, 1, 0.12], [0.22 + Math.sin(2 * ph) * 0.1, 1, 0.05], null, 10);
      P.arm('r', [0.55, 1, 0.12], [0.22 - Math.sin(2 * ph) * 0.1, 1, 0.05], null, 10);
      P.fist('l'); P.fist('r');
      const k = 1 - b; // knees bend when landing
      P.leg('l', [0.1, -1, 0.22 * k], [0.08, -1, -0.25 * k]); P.leg('r', [0.1, -1, 0.22 * k], [0.08, -1, -0.25 * k]);
      P.lift = b * 0.07;
    } },
  { id: 'hype', name: 'Hype (Raise the Roof)', animated: true, apply(P, t) {
      // palms-up "raise the roof" pumps on the beat, bouncing knees, head nods, shoulders rock
      const beat = t * 4.4, pump = 0.5 + 0.5 * Math.sin(beat * Math.PI), rock = Math.sin(beat * Math.PI / 2);
      P.pelvis([0, 0, 1], rock * 7); P.spine([0, 0, 1], -rock * 5);
      P.spine([0, 1, 0], rock * 10); P.chest([1, 0, 0], -8 * pump); P.chest([0, 0, 1], rock * 4); P.head([1, 0, 0], 12 * pump - 6); P.head([0, 0, 1], -rock * 6);
      for (const s of ['l', 'r']) {
        // elbows drop to shoulder height on the off-beat, hands shove the "roof" overhead on the beat
        P.arm(s, [0.8, 0.05 + pump * 0.7, 0.18], [0.18 - pump * 0.2, 1, 0.1 + 0.1 * (1 - pump)], null, 6 + pump * 12);
        P.palm(s, [-0.2, 0, 1]);                       // palm forward first…
        P.aim(`hand_${s}`, `middle_01_${s}`, P.m(s, [-0.35, 0.25, -0.9]));   // …then extend the wrist back: palm faces up
        P.openHand(s);
      }
      squat(P, 0.35 * (1 - pump) + 0.05, 0.16);
    } },
  { id: 'ki-float', name: 'Ki Float', hidden: true, animated: true, apply(P, t) { kiFloat(P, t); } },
  { id: 'chill', name: 'Chill', animated: true, apply(P, t) {
      const br = Math.sin(t * 1.5);
      P.pelvis([0, 0, 1], -4); P.spine([0, 0, 1], 6); P.head([0, 0, 1], -8 + br); P.head([0, 1, 0], 10);
      P.arm('r', [0.6, 0.72, 0.3], [-0.62, 0.3, -0.72], null, 10);
      P.palm('r', [0.1, 0.2, 1]);
      P.fingers('r', { all: 25 });
      onHip(P, 'l');
      P.leg('l', [0.04, -1, 0.0], [0.02, -1, 0]); P.leg('r', [0.22, -1, 0.12], [0.02, -1, -0.12]);
    } },
  // GOchain tab default: animated loop, both index fingers jab at the card on the chest (layouts/a.js → gochain.js)
  // [2026-10-25] user-set rarities: Point at Chain + Put on GOchain = Epic, Instant Transmission = Legendary; all `free`
  // (badge shown, open to everyone, like the Boneyard Deck scene)
  { id: 'gc-point', name: 'Point at Chain', tier: 'epic', free: true, animated: true, apply(P, t) { gcApply(P, gcPointParams(t)); } },
  // GOchain "put on" emote: lift the chain over the head, lower it onto the neck, let the slab drop (spring in main.js),
  // then blend into gc-point (main.js switches to `next` at `duration`, keeping the overshoot so it is seamless)
  // [2026-10-25] loops by itself while selected (was a one-shot that handed over to gc-point, so it never repeated):
  // chain in the hands → put on → worn (hold) → hands lift it back off the neck to the first frame → repeat
  { id: 'gc-puton', name: 'Put on GOchain', tier: 'epic', free: true, animated: true, duration: GC_PUTON_CYCLE, loop: true, needsGochain: true, apply(P, t) {
      t = Math.min(Math.max(t, 0), GC_PUTON_CYCLE);
      const L = gcPutonLoop(t);
      gcApply(P, L.q);
      P.gcCarry = L.carry;                        // read by main.js after apply: moves the chain with the hands
    } },
  // Lil Mutant (Alien Frens) emote: two fingers to the forehead, vanish, pop back in on the far side of Lil Mutant, land,
  // back to idle (`next`). The pose sets P.itFx (vanish / flash / move timings) for main.js, which also melts Lil Mutant.
  { id: 'instant-transmission', name: 'Instant Transmission', tier: 'legendary', free: true, animated: true, duration: 6.2, loop: true, apply(P, t) { itApply(P, t); } },
  // [2026-10-27] Ki-Charge (user): the alien's Ki Float from Prime8 Nana's emote (stand → lift off → hover, same kiFloat motion)
  // performed SOLO in the Emotes tab; main.js gives it the same white ki aura + shell and the same ki-float SFX, no Nana.
  // Tier = Prime8 Nana's card tier (Epic); `free` like Instant Transmission: the alien's motion itself was never holder-gated.
  { id: 'ki-charge', name: 'Ki-Charge', tier: 'epic', free: true, animated: true, apply(P, t) { kiFloat(P, t); } },
  { id: 'fusion-dance', name: 'Fusion Dance', tier: 'legendary', gate: 'whale', animated: true, duration: 7.2, loop: true, apply(P, t) { fdApply(P, t, false); } },
  // [2026-11-18] Kamehameha (user: new emote, performed by the alien; all emotes work on BAYC frens too): wide stance, cupped
  // hands at the right hip charging a blue ki ball, then both palms thrust forward and a big blue beam fires (main.js kmAt).
  // Gating = Ki-Charge's (Epic, `free`): the most similar DBZ emote. 7.0 s loop, starts and ends on Idle's stance.
  { id: 'kamehameha', name: 'Kamehameha', tier: 'legendary', animated: true, duration: 7.0, loop: true, apply(P, t) { kmApply(P, t); } },
];

// ── Lil Mutant "Instant Transmission" (after the user's Goku refs, refs_it/): one-shot 6.2 s emote (v3), ends exactly on Idle's
// first frame. 0–0.5 s left hand up, index + middle fingertips onto the forehead (keyframe fitted on the rig: tips at
// ≈(0.03, 1.615, 0.166) m, fingers pointing up); 0.5–1.3 s hold (energy flicker, main.js); 1.3–1.5 s squeezed into a
// vertical streak and gone; 1.95–2.15 s pops back in mid-air on the far side of Lil Mutant (main.js moves the body
// while it is invisible); 2.15–2.6 s lands in a crouch; → Idle by 3.6 s; 3.9–5.3 s beamed up; 5.35–5.9 s back on his spot.
export const IT_DURATION = 6.2;   // (the POSES entry above repeats 6.2: it is evaluated before this line)
const IT_LAND = 3.6;              // landing keys end here on Idle's first frame
const IT_FH = { U: [0.15, -0.4, 1.125], L: [-0.45, 0.5625, 0.1625], Hd: [-0.2375, 1.675, -0.05], palm: [-0.775, -2, 0.1875], clav: 25 };
const IT_REST = { U: REST_UP, L: REST_LO, Hd: [0.0523, -0.991, 0.1229], palm: [-0.9736, -0.078, -0.2146], clav: 0 };   // = Idle's left arm (measured)
const itS = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// body keys: [t, spine pitch, chest pitch, head pitch, head roll, knee bend k, hop lift (m), arm-out (0 rest … 1 balance)]
const IT_IN = [[1.95, 6, -2, 4, 0, 0.22, 0.12, 1], [2.2, 13, 3, 9, 0, 0.5, 0, 0.8], [2.6, 4, 0, 4, 0, 0.12, 0, 0.3], [3.0, 1.6, 0, 2.5, 0, 0.02, 0, 0.05], [IT_LAND, 1.2, 0, 2, 0, 0, 0, 0]];
// effect timings for main.js: s = body width (1 visible … 0 a thin vertical streak), move = 0 start spot / 1 landing spot,
// out / in = flash envelopes at the vanish / arrival spots, fl = fingertip energy flicker; melt = Lil Mutant 0 … 1 puddle,
// glow = its green glow, wob = its re-form wobble (signed scale-y offset)
// v3 (user): Lil Mutant is rebuilt by glowing slime globs falling from the sky onto the puddle; then both get beamed
// up (light column, rising, fading out into particles) and rematerialize on their default spots → Idle.
// beam = light column envelope, rise = height (m), alpha = body opacity, pk = particle progress, back = rematerialize flash
export function itState(t) {
  const out = itS((t - 1.3) / 0.2), inn = itS((t - 1.95) / 0.2);
  const alpha = t < 5.3 ? 1 - itS((t - 4.15) / 0.9) : itS((t - 5.35) / 0.5);
  let s = t < 1.5 ? 1 - out * out : t < 1.95 ? 0 : 1 - (1 - inn) ** 2; if (alpha < 0.01) s = 0;
  const env = (c, w) => { const x = (t - c) / w; return x <= -1 || x >= 1 ? 0 : (1 - x * x) ** 2; };
  const flk = 0.75 + 0.25 * Math.sin(t * 61) * Math.sin(t * 23 + 1);
  const melt = t < 2.4 ? itS((t - 1.25) / 0.65) : 1 - itS((t - 2.65) / 0.8), wt = t - 3.45, rx = Math.min(1, Math.max(0, (t - 4.1) / 1.1));
  return { s, stretch: t < 3 ? 1 + 0.45 * (1 - s) : 1, move: t < 1.72 || t >= 5.3 ? 0 : 1, out: env(1.44, 0.22), in: env(2.0, 0.2),
    fl: t < 0.35 || t > 1.5 ? 0 : itS((t - 0.35) / 0.4) * (0.45 + 0.55 * itS((t - 0.8) / 0.5)) * flk * (1 - itS((t - 1.3) / 0.15)),
    melt, glow: itS((t - 1.15) / 0.35) * (1 - itS((t - 3.5) / 0.5)), wob: wt > 0 && wt < 0.6 ? 0.09 * Math.sin(wt * 17) * (1 - wt / 0.6) ** 2 : 0,
    beam: itS((t - 3.9) / 0.3) * (1 - itS((t - 5.0) / 0.3)), rise: t < 5.3 ? 2.4 * rx * rx : 0, alpha, pk: (t - 4.1) / 1.4, back: env(5.5, 0.3) };
}
function itApply(P, t) {
  t = Math.min(Math.max(t, 0), IT_DURATION);
  let sp, ch, hp, hr, k, hop, out, f;
  if (t < 1.72) {                                    // raise + hold (+ a tiny knee dip just before the vanish)
    f = itS((t - 0.02) / 0.48); const tr = f * (t > 0.5 ? 0.35 : 0) * Math.sin(t * 47) * Math.sin(t * 13);
    sp = 1.2 + 1.8 * f; ch = -2 * f; hp = 2 + 7 * f + tr; hr = -4 * f; k = 0.12 * itS((t - 1.1) / 0.2); hop = 0; out = 0;
  } else {                                           // after the jump: landing keys (hand already down while invisible)
    const v = spline(IT_IN.map((x) => x[0]), IT_IN.map((x) => x.slice(1)), Math.min(Math.max(t, 1.95), IT_LAND));
    [sp, ch, hp, hr, k, hop, out] = v; f = 0; k = Math.max(0, k); out = Math.max(0, out);
    const bm = itS((t - 3.8) / 0.5) * (1 - itS((t - 5.0) / 0.2));   // beam-up: arms float out, chin up (invisible before 5.35 → Idle)
    out += 0.6 * bm; hp -= 10 * bm; sp -= 2 * bm;
  }
  P.spine([1, 0, 0], sp); P.chest([1, 0, 0], ch); P.head([0, 1, 0], 0); P.head([1, 0, 0], hp); if (hr) P.head([0, 0, 1], hr);
  // left arm: Idle's rest arm → forehead keyframe (directions blended per component)
  if (f > 0) {
    const L = (a, b) => a.map((x, i) => x + (b[i] - x) * f);
    P.arm('l', L(IT_REST.U, IT_FH.U), L(IT_REST.L, IT_FH.L), L(IT_REST.Hd, IT_FH.Hd), IT_FH.clav * f); P.palm('l', L(IT_REST.palm, IT_FH.palm));
    P.fingers('l', { index: 9.8 * (1 - f), middle: 14 * (1 - f), ring: 16.1 + 78.9 * f, pinky: 18.2 + 81.8 * f, thumb: 85 * f, thumbTarget: 'ring' });
    P.spread('l', 'index', -3 * f); P.spread('l', 'middle', 3 * f);
  } else { P.arm('l', [REST_UP[0] + 0.3 * out, -1, REST_UP[2] + 0.1 * out], [REST_LO[0] + 0.25 * out, -1, REST_LO[2] + 0.1 * out]); P.relaxed('l'); }
  P.arm('r', [REST_UP[0] + 0.3 * out, -1, REST_UP[2] + 0.1 * out], [REST_LO[0] + 0.25 * out, -1, REST_LO[2] + 0.1 * out]); P.relaxed('r');
  for (const s of ['l', 'r']) P.leg(s, [0.08 + 0.04 * k, -1, 0.02 + 0.53 * k], [0.048 + 0.02 * k, -1, -0.02 - 0.53 * k]);
  P.lift = -0.09 * k * k - 0.02 * k + hop;
  P.itFx = itState(t);
}

// ── Fusion Dance (LEGENDARY · AoA whales only): the DBZ fusion with a mirrored twin of the alien ──
// Written for the alien on the LEFT (its partner stands on its left = +x). main.js drives the twin (a clone of the rig)
// with fdApply(P, t, true): limb sides swap and the y/z rotation axes flip, i.e. an exact mirror image. Limb vectors use
// each limb's own left-side convention (+x = outward), so for the INNER limb +x points at the partner and for the OUTER
// limb +x points away from it. Beats (refs_whale/keys k1–k6 + user_fusion_ref.mp4): split 0–0.55 · side-step apart, arms out
// to the outer side 0.55–1.8 (k2/k3) · "Fuuu" arms up overhead in a deep plie 2.15–2.95 (k4) · arms to the partner, shuffles to
// 3.65 · "Sion" arms punched to the outer side (near forearm across the face) + INNER knee up 3.95 (k5) · "Ha!" lean
// in, index fingertips touching 4.4 · flash + fuse 4.6–5.5 · one alien relaxes to Idle by 6.6.
export const FD_DURATION = 7.2, FD_HA = 4.4;
const FDK = (t, IU, IL, OU, OL, ITh, ICf, OTh, OCf, lift, lean, yaw, hy, bend, pt, d) => ({ t, v: [...IU, ...IL, ...OU, ...OL, ...ITh, ...ICf, ...OTh, ...OCf, lift, lean, yaw, hy, bend, pt, d] });
const FD_RU = [0.17, -1, 0.02], FD_RL = [0.1, -1, 0.2], FD_T0 = [0.08, -1, 0.02], FD_C0 = [0.048, -1, -0.02];
const FD_OUT_I = [[0.2, 0.02, 0.98], [-1, 0.06, 0.12]], FD_OUT_O = [[1, 0.02, 0.08], [1, 0.04, 0.08]];      // both arms point AWAY from the partner
const FD_IN_I = [[1, 0.08, 0.15], [1, 0.1, 0.2]], FD_IN_O = [[-0.55, 0.05, 0.85], [-1, 0.08, 0.35]];      // both arms point AT the partner
const FD_UP_I = [[0.4, 0.92, 0.08], [0.22, 1, 0.08]], FD_UP_O = [[-0.12, 1, 0.08], [-0.35, 0.95, 0.08]];   // k4: both arms up overhead, angled at the partner
const FD_BT = [0.15, -1, 0.3], FD_BC = [0.09, -1, -0.3], FD_UT = [0.35, -1, 0.5], FD_UC = [0.14, -1, -0.35];  // bent knees / inner foot up (shuffle)
const FD_KEYS = [
  FDK(0.00, FD_RU, FD_RL, FD_RU, FD_RL, FD_T0, FD_C0, FD_T0, FD_C0, 0, 0, 0, 0, 0, 0, 0),
  FDK(0.55, [0.3, -1, 0.05], [0.2, -1, 0.2], [0.3, -1, 0.05], [0.2, -1, 0.2], FD_T0, FD_C0, [0.2, -1, 0.05], [0.15, -1, 0], 0, -3, 0, -8, 0, 0, 0.5),
  FDK(1.05, ...FD_OUT_I, ...FD_OUT_O, FD_T0, FD_C0, [0.3, -1, 0.15], [0.2, -1, -0.1], -0.01, -8, 0, -12, 0, 0, 0.68),        // side-step apart
  FDK(1.35, ...FD_OUT_I, ...FD_OUT_O, [0.1, -1, 0.1], [0.06, -1, -0.1], [0.14, -1, 0.1], [0.08, -1, -0.1], -0.015, -9, 0, -10, 0, 0, 0.72),
  FDK(1.80, ...FD_OUT_I, ...FD_OUT_O, [0.12, -1, 0.1], [0.07, -1, -0.1], [0.14, -1, 0.1], [0.08, -1, -0.1], -0.02, -9, 0, -10, 0, 0, 0.72),  // k3: hold arms out
  FDK(2.15, ...FD_UP_I, ...FD_UP_O, FD_BT, FD_BC, FD_BT, FD_BC, -0.15, 3, 0, 12, -3, 0, 0.72),                               // k4 "Fuuu": arms arc up, deep plie
  FDK(2.45, ...FD_UP_I, ...FD_UP_O, FD_UT, FD_UC, FD_BT, FD_BC, -0.13, 9, 0, 22, 2, 0, 0.71),                                // shuffle 1
  FDK(2.65, ...FD_UP_I, ...FD_UP_O, FD_BT, FD_BC, FD_BT, FD_BC, -0.15, 7, 0, 22, 2, 0, 0.7),
  FDK(2.95, ...FD_UP_I, ...FD_UP_O, FD_UT, FD_UC, FD_BT, FD_BC, -0.13, 9, 0, 22, 2, 0, 0.68),                                // shuffle 2
  FDK(3.15, ...FD_IN_I, ...FD_IN_O, FD_BT, FD_BC, FD_BT, FD_BC, -0.13, 7, 0, 22, 2, 0, 0.67),
  FDK(3.45, ...FD_IN_I, ...FD_IN_O, FD_UT, FD_UC, FD_BT, FD_BC, -0.11, 9, 0, 22, 2, 0, 0.65),                                // shuffle 3
  FDK(3.65, ...FD_IN_I, ...FD_IN_O, FD_BT, FD_BC, FD_BT, FD_BC, -0.13, 7, 0, 22, 2, 0, 0.64),
  FDK(3.95, [0.2, 0.12, 0.97], [-1, 0.2, 0.12], [1, 0.03, 0.08], [1, 0.05, 0.08], [0.35, 0.05, 0.94], [-0.7, -0.7, 0.05], [0.04, -1, 0.03], [0.03, -1, 0], 0, 0, 0, 0, 0, 0, 0.64),  // "Sion"
  FDK(4.15, [0.2, 0.14, 0.97], [-1, 0.22, 0.12], [1, 0.05, 0.08], [1, 0.07, 0.08], [0.35, 0.07, 0.94], [-0.7, -0.7, 0.05], [0.04, -1, 0.03], [0.03, -1, 0], 0, -2, 0, 0, 0, 0, 0.64),
  FDK(4.40, [0.3, -1, 0.3], [1, 0.02, 0.3], [-0.5, 0.88, 0.05], [-1, -0.08, 0.05], [0.35, -1, 0.45], [0.05, -1, -0.2], [0.6, -1, -0.1], [0.6, -1, -0.1], -0.16, 56, 0, 22, 0, 1, 0.75),  // "Ha!"
  FDK(4.90, [0.3, -1, 0.3], [1, 0.03, 0.3], [-0.5, 0.88, 0.05], [-1, -0.06, 0.05], [0.35, -1, 0.45], [0.05, -1, -0.2], [0.6, -1, -0.1], [0.6, -1, -0.1], -0.16, 57, 0, 22, 0, 1, 0.75),
  FDK(5.55, FD_RU, FD_RL, FD_RU, FD_RL, FD_T0, FD_C0, FD_T0, FD_C0, 0, 0, 0, 0, 0, 0, 0),   // v5: the dancers vanish in the white-out; the user's alien is back in idle
  FDK(6.60, FD_RU, FD_RL, FD_RU, FD_RL, FD_T0, FD_C0, FD_T0, FD_C0, 0, 0, 0, 0, 0, 0, 0),
];
let fdCache = null;
const fdS = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export function fdParams(t) {
  if (!fdCache) fdCache = { times: FD_KEYS.map((k) => k.t), vals: FD_KEYS.map((k) => k.v) };
  const v = spline(fdCache.times, fdCache.vals, t), g = (i) => v.slice(i, i + 3);
  return { IU: g(0), IL: g(3), OU: g(6), OL: g(9), ITh: g(12), ICf: g(15), OTh: g(18), OCf: g(21), lift: v[24], lean: v[25], yaw: v[26], hy: v[27], bend: v[28], pt: v[29], d: v[30] };
}
// FX timeline (main.js): twin alpha, split flash, fingertip spark, fusion burst / white-out, slide to the middle
export function fdState(t) {
  return {
    twin: t < 4.9 ? fdS(t / 0.35) : 1 - fdS((t - 4.95) / 0.45),           // the twin fades in out of the alien, out inside the flash
    split: Math.max(0, 1 - Math.abs(t - 0.2) / 0.35),                     // small flash as the twin steps out
    spark: t < FD_HA + 0.08 ? 0 : t < 4.75 ? fdS((t - FD_HA - 0.08) / 0.15) : 1 - fdS((t - 4.75) / 0.2),
    burst: t < 4.55 ? 0 : t < 5.15 ? fdS((t - 4.55) / 0.3) : 1 - fdS((t - 5.15) / 0.75),   // the fusion flash
    ring: (t - 4.6) / 0.9,                                                // shock ring progress (0..1 inside)
    merge: fdS((t - 4.85) / 0.6),                                         // both slide into the middle under the flash
    ha: t < 4.25 ? 0 : t < 4.9 ? fdS((t - 4.25) / 0.15) : 1 - fdS((t - 4.9) / 0.4),         // weight of the measured fingertip contact
  };
}
export function fdApply(P, t, twin = false, dAct) {
  const q = fdParams(t), I = twin ? 'r' : 'l', O = twin ? 'l' : 'r';
  const R = (fn, a, deg) => P[fn](twin ? [a[0], -a[1], -a[2]] : a, deg);   // mirror: rotations about y / z flip sign
  R('spine', [1, 0, 0], 1.2); R('chest', [1, 0, 0], q.bend);
  const fo = P.fdOpts || {}, ln = q.lean * (fo.leanK ?? 1);   // v5: per-rig tweaks from main.js (the spiky-haired dancers lean in less)
  R('pelvis', [0, 1, 0], q.yaw); R('pelvis', [0, 0, 1], -ln * 0.25);
  R('spine', [0, 0, 1], -ln * 0.55); R('chest', [0, 0, 1], -ln * 0.45);
  { const pk = Math.max(0, q.pt || 0), nod = (fo.nod ?? 0) * pk, tilt = (fo.tilt ?? 0) * ln;   // v7: forward nod + roll toward the partner spread over spine_05 / neck_01 / neck_02 / head (smooth curve, no kink)
    if (nod || tilt) for (const [b, w] of [['spine_05', 0.2], ['neck_01', 0.25], ['neck_02', 0.25], ['head', 0.3]]) if (P.b[b]) { P.rot(b, [1, 0, 0], nod * w); P.rot(b, twin ? [0, 0, -1] : [0, 0, 1], -tilt * w); } }
  R('head', [0, 1, 0], q.hy + (fo.headYaw ?? 0) * Math.max(0, q.pt || 0)); R('head', [1, 0, 0], 2 + (fo.headNod ?? 0) * Math.max(0, q.pt || 0)); R('head', [0, 0, 1], ln * (0.3 + (fo.headK ?? 0) + (fo.headKha ?? 0) * Math.max(0, q.pt || 0)));
  const horiz = (U, L) => Math.max(0, 1 - Math.abs(L[1]) / Math.hypot(...L)) > 0.55;
  P.arm(I, q.IU, q.IL, horiz(q.IU, q.IL) ? q.IL : null); P.arm(O, q.OU, q.OL, horiz(q.OU, q.OL) ? q.OL : null, 38 * q.pt);
  P.palm(I, [0, -1 + q.pt, 0.15 + 0.85 * q.pt]); P.palm(O, [0, -1, 0.15]);
  if (q.pt > 0.5) { fdHaHands(P, t, twin, dAct, q, I, O); }
  else if (t > 3.8 && t < 4.25) { P.fist(I, 95); P.fist(O, 95); }                // Sion: fists side by side
  if (q.pt > 0 && q.pt <= 0.5 && fo.armUp != null) fdHaHands(P, t, twin, dAct, q, I, O, true);   // v6 dancers: the overhead arm's approach (outer arm only)
  else { P.relaxed(I, 14 - 8 * Math.min(1, q.pt * 2)); P.relaxed(O); }
  fdLegs(P, t, twin, dAct ?? q.d, q);
  P.lift = q.lift;
}
// v4 "Ha!" hands: the INNER hand points the index straight at the partner (other fingers curled, thumb tucked) so the
// two index tips meet tip to tip (main.js places the pair from the measured index reach); the OUTER arm arches up and over
// the head (elbow up, small shrug) and a 2-bone IK puts its fist above the gap between the heads, meeting the partner's.
function fdHaHands(P, t, twin, dAct, q, I, O, outerOnly = false) {
  const sg = twin ? -1 : 1, fo = P.fdOpts || {}, arch = fo.fistHi != null && fo.armUp != null, k = arch ? fdS(q.pt / (fo.archK ?? 0.4)) : fdS((q.pt - 0.5) / 0.5), ax = P.w(1, 0, 0), ay = P.w(0, 1, 0), at = ax.clone().multiplyScalar(sg);
  if (!outerOnly) {
  // inner hand: knuckles along the dance line, index straight (every joint aimed), the rest a fist
  P.aimWorld(`hand_${I}`, `middle_01_${I}`, at.clone().addScaledVector(ay, -0.05));
  P.fingers(I, { middle: 100, ring: 105, pinky: 110, thumb: 85, thumbTarget: 'middle' });
  P.aimWorld(`index_01_${I}`, `index_02_${I}`, at); P.aimWorld(`index_02_${I}`, `index_03_${I}`, at);
  const d3 = P.pos(`index_03_${I}`).sub(P.pos(`index_02_${I}`)).normalize();
  P.aimAxis(`index_03_${I}`, at.clone().multiplyScalar(P.axisWorld(`index_03_${I}`).dot(d3) >= 0 ? 1 : -1));
  }
  // outer arm: fist over the gap between the heads (the partner's mirrored fist meets it on the centre line)
  const point = fo.point != null && fo.fistHi != null, kp = fdS((q.pt - (fo.pointT ?? 0.4)) / 0.35);   // the index only straightens once the arm is up   // v6 dancers: the overhead hands POINT at each other (👉👈), index out, rest curled
  if (!(outerOnly && t > 3.8 && t < 4.25)) { if (point || fo.rPoint != null) P.fingers(O, { index: 95 * (1 - kp), middle: 100, ring: 105, pinky: 110, thumb: 85, thumbTarget: 'middle' }); else P.fist(O, 95); }   // (the Sion branch already clenched it; additive)
  if (!P.b.root) return;
  const root = P.pos('root');
  let dd = dAct;
  if (dd == null) { const fx = fdState(t), reach = P.pos(`index_03_${I}`).sub(root).dot(ax) + 0.02; dd = (q.d + (reach - q.d) * fx.ha) * (1 - fx.merge); }
  const U = `upperarm_${O}`, L = `lowerarm_${O}`, H = `hand_${O}`;
  const side = fo.fistHi != null;
  if (side && fo.clavDrop && P.b[`clavicle_${O}`]) { const cd = P.pos(U).sub(P.pos(`clavicle_${O}`)).normalize(); P.worldRotateAxis(`clavicle_${O}`, cd.clone().cross(ay.clone().negate()).normalize(), fo.clavDrop * k * Math.PI / 180); if (fo.clavFwd) P.worldRotateAxis(`clavicle_${O}`, cd.clone().cross(P.w(0, 0, 1)).normalize(), fo.clavFwd * k * Math.PI / 180); }   // drop the shoulder away from the hair
  const ov = side && fo.ovY != null;   // v7: overhead arm OVER + slightly behind the head, index tips meet on the centre line
  if (ov && fo.shrug && P.b[`clavicle_${O}`]) { const cd = P.pos(U).sub(P.pos(`clavicle_${O}`)).normalize(); P.worldRotateAxis(`clavicle_${O}`, cd.clone().cross(ay).normalize(), fo.shrug * k * DEG); if (fo.shrugF) P.worldRotateAxis(`clavicle_${O}`, cd.clone().cross(P.w(0, 0, 1)).normalize(), fo.shrugF * k * DEG); }
  const S = P.pos(U), L1 = P.pos(L).distanceTo(S), L2 = P.pos(H).distanceTo(P.pos(L));
  // v6 (dancers): their hair rises ~0.37 m above the shoulder, beyond arm reach, so the fist goes up and OUT beside the hair
  // (fistOut m away from the partner, fistHi m above the shoulder), elbow out, knuckles up and arched toward the partner
  const W = side ? S.clone().addScaledVector(ax, sg * fo.fistOut).addScaledVector(ay, fo.fistHi).addScaledVector(P.w(0, 0, 1), fo.fistZ ?? 0) : root.clone().addScaledVector(ax, sg * (dd - FD_FIST)).addScaledVector(ay, (P.fdOpts?.fistUp != null ? P.pos('head').sub(root).dot(ay) + q.lift + P.fdOpts.fistUp : FD_FISTY * Math.min(1, (L1 + L2) / FD_ARM)) - q.lift).addScaledVector(P.w(0, 0, 1), 0.03 + (P.fdOpts?.fistZ ?? 0));   // v5: height scaled to the rig's arm (shorter dancers)
  const tg = P.pos(H).lerp(W, k), v = tg.clone().sub(S), D = Math.min(Math.max(v.length(), 0.1), (L1 + L2) * 0.995); v.normalize();
  const hint = side ? ax.clone().multiplyScalar(-sg).addScaledVector(ay, fo.elbowUp ?? 0.2).addScaledVector(P.w(0, 0, 1), fo.elbowZ ?? 0) : ay.clone().addScaledVector(ax, -sg * (fo.elbowOut ?? 0.3)).addScaledVector(P.w(0, 0, 1), fo.elbowZ ?? 0); hint.addScaledVector(v, -hint.dot(v)).normalize();   // elbow up and out
  const ca = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  const el = S.clone().addScaledVector(v, L1 * ca).addScaledVector(hint, L1 * sa), fw = S.clone().addScaledVector(v, D).sub(el);
  if (ov) {
    const z = P.w(0, 0, 1), pa = (fo.ovPt ?? 0) * DEG, pd = at.clone().multiplyScalar(Math.cos(pa)).addScaledVector(ay, Math.sin(pa)).addScaledVector(z, fo.ovPz ?? 0).normalize();
    const Tt = root.clone().addScaledVector(at, dd - (fo.ovGap ?? 0.004)).addScaledVector(ay, fo.ovY).addScaledVector(z, fo.ovZ ?? 0);
    const tipOf = () => { const a = P.pos(`index_02_${O}`), b = P.pos(`index_03_${O}`); return b.clone().addScaledVector(b.clone().sub(a).normalize(), 0.02); };
    let Wv = Tt.clone().addScaledVector(pd, -0.15);
    for (let it = 0; it < 4; it++) {
      const tg2 = P.pos(H).lerp(Wv, it ? 1 : k), v2 = tg2.clone().sub(S), D2 = Math.min(Math.max(v2.length(), 0.1), (L1 + L2) * 0.999); v2.normalize();
      const h2 = ay.clone().addScaledVector(ax, -sg * (fo.ovEo ?? 0.6)).addScaledVector(z, fo.ovEz ?? -0.4); h2.addScaledVector(v2, -h2.dot(v2)).normalize();
      const c2 = (L1 * L1 + D2 * D2 - L2 * L2) / (2 * L1 * D2), s2 = Math.sqrt(Math.max(0, 1 - c2 * c2));
      const e2 = S.clone().addScaledVector(v2, L1 * c2).addScaledVector(h2, L1 * s2), f2 = S.clone().addScaledVector(v2, D2).sub(e2);
      P.aimWorld(U, L, e2.clone().sub(S)); P.alignHinge(U, L, f2); P.aimWorld(L, H, f2);
      P.aimWorld(H, `middle_01_${O}`, pd);
      if (kp > 0) { P.aimWorld(`index_01_${O}`, `index_02_${O}`, P.pos(`index_02_${O}`).sub(P.pos(`index_01_${O}`)).normalize().lerp(pd, kp)); P.aimWorld(`index_02_${O}`, `index_03_${O}`, P.pos(`index_03_${O}`).sub(P.pos(`index_02_${O}`)).normalize().lerp(pd, kp)); }
      if (k < 1 && it === 0) break;
      Wv.add(Tt.clone().sub(tipOf()));
    }
    return;
  }
  if (side && fo.armUp != null) {   // v6: explicit arch: upper arm out (away from the partner) at armUp deg above horizontal, forearm up tilted foreTilt deg toward the partner
    const z = P.w(0, 0, 1), e = fo.armUp * DEG, f = (fo.foreTilt ?? 15) * DEG;
    const du = ax.clone().multiplyScalar(-sg * Math.cos(e)).addScaledVector(ay, Math.sin(e)).addScaledVector(z, fo.armZ ?? 0).normalize();
    const df = ay.clone().multiplyScalar(Math.cos(f)).addScaledVector(at, Math.sin(f)).addScaledVector(z, fo.foreZ ?? 0).normalize();
    P.aimWorld(U, L, P.pos(L).sub(S).normalize().lerp(du, k)); P.alignHinge(U, L, df); P.aimWorld(L, H, P.pos(H).sub(P.pos(L)).normalize().lerp(df, k));
  } else { P.aimWorld(U, L, el.clone().sub(S)); P.alignHinge(U, L, fw); P.aimWorld(L, H, fw); }
  P.aimWorld(H, `middle_01_${O}`, (side ? ay.clone().addScaledVector(at, fo.fistArch ?? 0.35).normalize() : at.clone().addScaledVector(ay, -0.15)).lerp(P.pos(`middle_01_${O}`).sub(P.pos(H)).normalize(), 1 - k));   // knuckles at the partner
  if (point) {   // knuckles + straight index along pd: toward the partner, `point` deg above horizontal (over the heads)
    const pd = at.clone().multiplyScalar(Math.cos(fo.point * DEG)).addScaledVector(ay, Math.sin(fo.point * DEG)).addScaledVector(P.w(0, 0, 1), fo.pointZ ?? 0).normalize();
    P.aimWorld(H, `middle_01_${O}`, P.pos(`middle_01_${O}`).sub(P.pos(H)).normalize().lerp(pd, k));
    if (kp > 0) { const i1 = P.pos(`index_02_${O}`).sub(P.pos(`index_01_${O}`)).normalize().lerp(pd, kp); P.aimWorld(`index_01_${O}`, `index_02_${O}`, i1);
      const i2 = P.pos(`index_03_${O}`).sub(P.pos(`index_02_${O}`)).normalize().lerp(pd, kp); P.aimWorld(`index_02_${O}`, `index_03_${O}`, i2); }
  }
  // regular (8:17 AM): the v4 arch with POINTING hands (👉👈) instead of fists: same arm solve, then the wrist is pulled back so the
  // straight index tip (not the fist) lands on the centre line at the fist height (+rPointY), index along pd (rPoint deg above the line)
  if (!side && fo.rPoint != null && k > 0) {
    const z = P.w(0, 0, 1), pd = at.clone().multiplyScalar(Math.cos(fo.rPoint * DEG)).addScaledVector(ay, Math.sin(fo.rPoint * DEG)).addScaledVector(z, fo.rPointZ ?? 0).normalize();
    const Tt = W.clone().addScaledVector(at, FD_FIST - (fo.rGap ?? 0.004)).addScaledVector(ay, fo.rPointY ?? 0);
    const tipOf = () => { const a = P.pos(`index_02_${O}`), b = P.pos(`index_03_${O}`); return b.clone().addScaledVector(b.clone().sub(a).normalize(), 0.02); };
    let Wv = Tt.clone().addScaledVector(pd, -0.15);
    for (let it = 0; it < 7; it++) {
      const tg2 = P.pos(H).lerp(Wv, it ? 1 : k), v2 = tg2.clone().sub(S), D2 = Math.min(Math.max(v2.length(), 0.1), (L1 + L2) * 0.995); v2.normalize();
      const h2 = hint.clone(); h2.addScaledVector(v2, -h2.dot(v2)).normalize();
      const c2 = (L1 * L1 + D2 * D2 - L2 * L2) / (2 * L1 * D2), s2 = Math.sqrt(Math.max(0, 1 - c2 * c2));
      const e2 = S.clone().addScaledVector(v2, L1 * c2).addScaledVector(h2, L1 * s2), f2 = S.clone().addScaledVector(v2, D2).sub(e2);
      P.aimWorld(U, L, e2.clone().sub(S)); P.alignHinge(U, L, f2); P.aimWorld(L, H, f2);
      P.aimWorld(H, `middle_01_${O}`, P.pos(`middle_01_${O}`).sub(P.pos(H)).normalize().lerp(pd, k));
      // (8:43 AM forearm roll removed 9:36 AM: it wrung the arm; the hand keeps the v4 arm's natural orientation and the REAL index straightens toward the partner)
      if (kp > 0) { P.aimWorld(`index_01_${O}`, `index_02_${O}`, P.pos(`index_02_${O}`).sub(P.pos(`index_01_${O}`)).normalize().lerp(pd, kp)); P.aimWorld(`index_02_${O}`, `index_03_${O}`, P.pos(`index_03_${O}`).sub(P.pos(`index_02_${O}`)).normalize().lerp(pd, kp)); }
      if (k < 1 && it === 0) break;
      Wv.add(Tt.clone().sub(tipOf()));
    }
  }
}
const FD_FIST = 0.06, FD_FISTY = 1.3, FD_ARM = 0.451;   // wrist stop short of the centre line (fist size) · fist height above the ground (m)
// v2 footwork: planted feet. BOTH feet step (step-together) on the dance line, so the feet travel with the dancer instead
// of one leg sliding: the keyed legs above are the fallback (split, Sion knee-up, fused), blended into a 2-bone leg IK
// towards the planted foot spots. Events: [t0, t1, offset from the body centre (m, limb convention: + = that leg's outward
// side), step height, rel (follow the live body centre: the Ha lunge, where d comes from the fingertip measure)].
// Line coords are along the dance line, + = towards the partner; the alien's centre sits at -d.
const FD_W0 = 0.11, FD_ANK = 0.059, FD_FZ = -0.04;
const FD_STEPS = {
  O: [[0.58, 0.8, FD_W0 + 0.13, 0.07], [1.0, 1.18, FD_W0 + 0.12, 0.07], [1.9, 2.1, FD_W0 + 0.14, 0.05],                 // out, out, Fuuu stance
    [2.47, 2.65, FD_W0 + 0.05, 0.06], [2.97, 3.15, FD_W0 + 0.05, 0.06], [3.47, 3.65, FD_W0 + 0.06, 0.06],               // shuffle: close in
    [3.72, 3.92, FD_W0 - 0.03, 0.04], [4.16, 4.4, FD_W0 + 0.42, 0.07, 1, -0.16]],                                       // Sion: support foot under the body · Ha: lunge out
  I: [[0.8, 1.0, FD_W0 - 0.03, 0.12], [1.18, 1.36, FD_W0, 0.06], [2.0, 2.2, FD_W0 + 0.12, 0.05],                       // close, close, Fuuu stance
    [2.27, 2.45, FD_W0 + 0.15, 0.08], [2.77, 2.95, FD_W0 + 0.15, 0.08], [3.27, 3.45, FD_W0 + 0.15, 0.08],               // shuffle: inner foot steps in
    [4.16, 4.38, FD_W0 + 0.04, 0, 1, 0.04]],                                                                        // Ha: down from the knee-up
};
function fdFootLine(evs, t, dNow, sg) {
  let pos = null, pz = 0;
  for (const [t0, t1, off, h, rel, z = 0] of evs) {
    const tgt = (rel ? -dNow : -fdParams(t1).d) + sg * off;
    if (t >= t1) { pos = tgt; pz = z; continue; }
    if (t > t0) { const st = pos ?? (-fdParams(t0).d + sg * FD_W0), k = fdS((t - t0) / (t1 - t0)); return { x: st + (tgt - st) * k, h: h * Math.sin(Math.PI * k), z: pz + (z - pz) * k }; }
    break;
  }
  return { x: pos ?? -dNow + sg * FD_W0, h: 0, z: pz };
}
const FD_LEGRE = /^(thigh|calf|foot|ball)_[lr]$/;
export function fdLegs(P, t, twin, dNow, q = fdParams(t)) {
  for (const k of Object.keys(P.b)) if (FD_LEGRE.test(k)) P.b[k].quaternion.copy(P.restQ[k]);   // re-solvable (main.js re-runs it with the measured d)
  P.b.pelvis?.updateMatrixWorld(true);
  const I = twin ? 'r' : 'l', O = twin ? 'l' : 'r';
  P.leg(I, q.ITh, q.ICf); P.leg(O, q.OTh, q.OCf);
  if (!P.b.root || !P.b.foot_l) return;
  const win = fdS((t - 0.45) / 0.15) * (1 - fdS((t - 4.95) / 0.3));
  const kneeUp = t < 3.95 ? fdS((t - 3.7) / 0.2) : 1 - fdS((t - 4.18) / 0.2);
  const wts = { O: win, I: win * (1 - kneeUp) };   // INNER leg: keyed knee-up at Sion (fusion_knee_frame.jpg)
  if (kneeUp > 0.01 && P.b[`ball_${I}`]) { const fb = P.pos(`ball_${I}`).sub(P.pos(`foot_${I}`)).normalize(); P.aimWorld(`foot_${I}`, `ball_${I}`, fb.lerp(P.w(...P.m(I, [0.02, -0.75, 0.66])), kneeUp)); }   // toes down
  const root = P.pos('root'), ax = P.w(1, 0, 0), ay = P.w(0, 1, 0), az = P.w(0, 0, 1);
  for (const [key, s, sg] of [['O', O, -1], ['I', I, 1]]) {
    const w = wts[key]; if (w <= 0.001) continue;
    const f = fdFootLine(FD_STEPS[key], t, dNow, sg), cx = sg * (f.x + dNow);       // limb-convention x of the foot vs the body centre
    const lx = s === 'l' ? cx : -cx;                                                  // character x
    const T = `thigh_${s}`, C = `calf_${s}`, F = `foot_${s}`;
    const ik = root.clone().addScaledVector(ax, lx).addScaledVector(ay, FD_ANK - q.lift + f.h).addScaledVector(az, FD_FZ + f.z + 0.04 * f.h / 0.08);
    const tg = P.pos(F).lerp(ik, w), H = P.pos(T), L1 = P.pos(C).distanceTo(H), L2 = P.pos(F).distanceTo(P.pos(C));
    const v = tg.clone().sub(H), D = Math.min(Math.max(v.length(), 0.15), (L1 + L2) * 0.999); v.normalize();
    const hint = az.clone().addScaledVector(ax, (s === 'l' ? 1 : -1) * (0.25 + 0.5 * Math.min(1, Math.max(0, -q.lift / 0.12)))); hint.addScaledVector(v, -hint.dot(v)).normalize();
    const ca = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
    const knee = H.clone().addScaledVector(v, L1 * ca).addScaledVector(hint, L1 * sa);
    const tw = knee.clone().sub(H), cw = H.clone().addScaledVector(v, D).sub(knee);
    P.aimWorld(T, C, tw); P.alignHinge(T, C, cw); P.aimWorld(C, F, cw);
    // planted feet stay flat (toes forward-out), a lifted foot points its toes down a little
    const fb = P.pos(`ball_${s}`).sub(P.pos(F)), want = P.w(...P.m(s, [0.048, -0.024 - 0.25 * f.h, 0.055]));
    if (P.b[`ball_${s}`]) P.aimWorld(F, `ball_${s}`, fb.normalize().lerp(want, w));
  }
}

// ── Kamehameha (2026-11-18, v2 after the user's reference: SSJ4 Goku Blender animation) ───────────────────────────────
// 0–0.5 s wind-up: drops low into a very wide stance (left foot forward flat, right foot stepped far back pointing out, both
// knees deep), hips + chest twist hard to his right with a slight forward lean, head turned to the target (chin over the left
// shoulder), both hands cupped together at the right hip (palms facing, right hand a bit higher + further back).
// 0.5–2.5 s charge hold (high-frequency tension tremble), ~2.4 s a small anticipation crunch, 2.5–2.68 s thrust: the body
// unwinds square to the target, arms punch straight out at chest height, wrists bent back ~90°, heels of the hands together,
// palms forward, fingers splayed. 2.68–5.2 s beam hold: leaning further in and bracing, back leg straighter, shoulders
// hunched; 5.2–5.6 s beam fades; 5.5–6.5 s recovery to Idle's stance (loop at 7.0). The whole body is turned KM_YAW so the
// beam crosses the frame toward the camera side. Arm targets are in units of the performer's measured arm reach (2-bone IK
// on the real bones), so the pose and the FX (main.js reads the palms) fit aliens and the taller BAYC frens alike.
export const KM_DURATION = 7.0, KM_FIRE = 2.62, KM_YAW = -12;   // KM_YAW: fires toward the camera side, below the phone side rail
const kmS = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export function kmState(t) {
  t = Math.min(Math.max(t, 0), KM_DURATION);
  const out = 1 - kmS((t - 5.5) / 1.0);
  const st = kmS(t / 0.5) * out, ka = kmS((t - 0.03) / 0.45) * out, kt = kmS((t - 2.5) / 0.18);
  const crunch = kmS((t - 2.25) / 0.15) * (1 - kmS((t - 2.5) / 0.08));                    // anticipation, then the punch
  const brace = kmS((t - 2.68) / 0.5) * out;                                                // beam hold: lean in, back leg straighter
  const chg = t < 2.6 ? kmS((t - 0.35) / 2.1) : 0;
  const ball = t < 2.62 ? chg : 0.85 * (1 - kmS((t - 5.15) / 0.4));                        // after the shot: the big muzzle ball
  const beam = kmS((t - KM_FIRE) / 0.08) * (1 - kmS((t - 5.15) / 0.45)), len = kmS((t - KM_FIRE) / 0.28);
  const x = (t - KM_FIRE) / 0.1, fire = x > -1 && x < 3 ? Math.exp(-Math.max(0, x) * 1.2) * kmS(x + 1) : 0;
  return { st, ka, kt, crunch, brace, ball, beam, len, fire, chg, tremble: (t > 0.45 && t < 2.5 ? kmS((t - 0.45) / 0.3) : 0) * (1 - kt), t };
}
// 2-bone arm IK: wrist to W (world), elbow toward a character-space hint (left convention, mirrored for 'r')
function kmIK(P, s, W, hint) {
  const U = `upperarm_${s}`, L = `lowerarm_${s}`, H = `hand_${s}`;
  const S = P.pos(U), L1 = P.pos(L).distanceTo(S), L2 = P.pos(H).distanceTo(P.pos(L));
  const v = W.clone().sub(S), D = Math.min(Math.max(v.length(), 0.08), (L1 + L2) * 0.998); v.normalize();
  const h = P.w(...P.m(s, hint)); h.addScaledVector(v, -h.dot(v)).normalize();
  const ca = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  const el = S.clone().addScaledVector(v, L1 * ca).addScaledVector(h, L1 * sa), fw = S.clone().addScaledVector(v, D).sub(el);
  P.aimWorld(U, L, el.sub(S)); P.alignHinge(U, L, fw); P.aimWorld(L, H, fw);
}
const kmL = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const KM_IDLE_TH = [0.08, -1, 0.02], KM_IDLE_CA = [0.05, -1, -0.02];
// legs (left convention: +x = outward on that side, +z = toward the target): front (l) / back (r) in charge → beam hold
const KM_LEG = { l: { th: [0.2, -0.72, 0.66], ca: [0.06, -1, -0.04], thB: [0.18, -0.7, 0.7], caB: [0.05, -1, 0.02] },
  r: { th: [0.3, -0.76, -0.58], ca: [0.16, -0.55, -0.82], thB: [0.28, -0.66, -0.7], caB: [0.18, -0.6, -0.78] } };
function kmApply(P, t) {
  const S = kmState(t), T = S.t, yaw = KM_YAW * S.st * Math.PI / 180;
  P.kmBallOff = null;   // aliens: offset (world) from the palm midpoint to the gap between the hands, read by main.js kmAt
  const q0 = P.stageQ.clone();
  if (yaw) {   // turn the whole skeleton about the floor point, then work in the turned character frame
    P.worldRotateAxis(P.b.root ? 'root' : 'pelvis', P.w(0, 1, 0), yaw);
    P.stageQ.multiply(new THREE.Quaternion().setFromAxisAngle(P.basis.up, yaw));
  }
  const hip0 = Math.max(P.pos('thigh_l').y - P.pos('foot_l').y, P.pos('thigh_r').y - P.pos('foot_r').y);
  // tension tremble while charging (high-frequency, low amplitude) and a firmer shudder while the beam pushes
  const hf = (f, ph) => Math.sin(T * f + ph) * 0.6 + Math.sin(T * (f * 1.37 + 5) + ph * 1.9) * 0.4;
  const tr = S.tremble * 0.9 + S.beam * 0.6;
  const tw = (1 - S.kt) * S.st, sq = S.kt * S.st, br = S.brace, cr = S.crunch;
  // torso: twisted hard to his right (hands at the right hip), head on the target; then square + leaning in to brace
  P.pelvis([0, 1, 0], -28 * tw + 4 * sq); P.pelvis([1, 0, 0], 6 * S.st);
  P.spine([0, 1, 0], -30 * tw - 6 * cr + 3 * sq); P.spine([0, 0, 1], -5 * tw + hf(83, 0.3) * 0.5 * tr);
  P.spine([1, 0, 0], 8 * S.st + 7 * cr + 10 * br + hf(97, 1.1) * 0.6 * tr);
  P.chest([1, 0, 0], 4 * tw + 5 * cr + 6 * br + hf(109, 0.4) * 0.5 * tr);
  // [2026-11-23] preview: same extra twist/lean for BAYC as for aliens (KM_ALIEN values unchanged). Was alien-only.
  if (KM_ALIEN.twist) P.spine([0, 1, 0], -KM_ALIEN.twist * tw);
  if (KM_ALIEN.lean) { P.spine([1, 0, 0], KM_ALIEN.lean * tw); P.head([1, 0, 0], -KM_ALIEN.lean * 0.6 * tw); }
  P.head([0, 1, 0], 52 * tw + 8 * cr - 2 * sq); P.head([1, 0, 0], 4 * tw - 10 * br + hf(127, 2) * 0.6 * tr); P.head([0, 0, 1], -6 * tw);
  for (const s of ['l', 'r']) {
    const G = KM_LEG[s];
    P.leg(s, kmL(KM_IDLE_TH, kmL(G.th, G.thB, br), S.st), kmL(KM_IDLE_CA, kmL(G.ca, G.caB, br), S.st));
    if (P.b[`ball_${s}`] && S.st > 0.01) {   // front foot flat toward the target, back foot flat pointing out
      const fb = P.pos(`ball_${s}`).sub(P.pos(`foot_${s}`)).normalize(), want = P.w(...P.m(s, s === 'l' ? [0.012, -0.02, 0.06] : [0.055, -0.02, 0.03])).normalize();
      P.aimWorld(`foot_${s}`, `ball_${s}`, fb.lerp(want, S.st));
    }
  }
  restArms(P, 0);
  // [2026-11-23] preview, BAYC-gated intent: apes use the same v5 arm solver as aliens (kmArmsAlien / KM_ALIEN
  // unchanged). Targets are already in arm-reach units, so wrists retarget per ape. The old v2 branch clipped
  // into the torso and ended with both hands unstacked, wrists unbent.
  if (S.ka > 0.001 && P.b.upperarm_l && P.b.upperarm_r) kmArmsAlien(P, S, hf, tr);
  P.lift = Math.max(P.pos('thigh_l').y - P.pos('foot_l').y, P.pos('thigh_r').y - P.pos('foot_r').y) - hip0;
  P.stageQ.copy(q0);
}

// ── Kamehameha arms, aliens (v5, 2026-11-18). History: v2 clipped ("arm wraps inside the body / abs / stomach"); v4 fixed the
// arcs + joint limits ("specially the right arm and wrist", owner's sketch: top arm = one clean arc over the ball, hand curling
// down onto it; bottom arm = one smooth U cradling it from below; no wrist kinks). v5 follows the reference tutorial
// (ref/tutorial_steps.md): RIGHT hand on top (palm down, spread claw over the ball), LEFT hand underneath (open palm up,
// fingers extended + slightly curved, thumb out), a ball-sized gap between them, ball FX centred in that gap; thrust/beam =
// both arms straight, wrists together, palms forward, open spread fingers (top fingers up, bottom fingers down).
// Built in the TWISTED torso frame (read from the posed shoulders), so the ball and both forearms stay outside the hip and
// belly. Each hand is the forearm's own continuation, turned by a LIMITED forearm roll (pronation/supination, ≤ rollMax) and
// bent by a LIMITED wrist flex/extension, with no sideways (radial/ulnar) bend at all; on straight arms the roll beyond
// foreFirst is taken at the shoulder (limited). Wrist targets are corrected so the PALMS land on the ball; every in-between
// wrist path bows forward.
export const KM_ALIEN = {   // tuned on the alien rig (units: arm reach R, twisted-torso frame: x = his left, y = up, z = chest forward)
  top: 'r',                         // which hand is on top in the charge (tutorial + user: RIGHT on top, LEFT underneath)
  ball: [0, 0.60, 0.65],            // ball centre from the pelvis (twisted frame): in front of the right hip (torso turned right), waist height
  nR: [0, -1, 0], nL: [0.2, 1, -0.3],   // charge palm normals (twisted frame): right (top) faces down onto the ball, left (bottom) faces up under it, scooped toward his body
  gap: 0.115,                       // palm centres this far (m × hand scale) above / below the ball centre
  elbowR: [-1, 0, -0.2], elbowL: [0.3, -1, -0.15],   // charge elbow hints: right flared out to his side (top forearm ~level, arc over the top), left down under the reach (U cradle across the belly)
  rollMax: 70, shoulderRoll: 60,    // forearm roll limit (deg, either way, from the bind pose) / extra roll at the shoulder, straight arms only
  foreFirst: 60,                    // straight arms: the forearm takes the first 60° of roll, the shoulder only the rest
  bendC: { r: 5, l: 14 },           // charge wrist bend (deg, + = flex toward the palm, − = extend): top hand curls down over the ball, bottom curls up under it
  bendT: { l: -62, r: -62 },        // thrust / beam: both wrists bent back (left fingers up, right fingers down)
  cupC: { r: 10, l: -10 },          // charge finger curl ON TOP of Idle's relaxed 14°/joint: top ≈ 24° (claw over the ball), bottom ≈ 4° (open palm)
  curlT: -4,                        // thrust / beam: ≈ 10°/joint, open and spread
  spreadC: { r: 1.1, l: 0.8 }, spreadT: 1.3,   // finger spread (× index 12° / ring −7° / pinky −16°)
  bulge: 0.32,                      // forward bow (× R) of every in-between wrist path
  stack: 0.055,                     // thrust: wrists this far (× R) above (l) / below (r) the chest line
  lean: 10,                         // charge: extra forward hunch (deg), aliens only
  twist: 0,                         // charge: extra torso turn (deg, aliens; − = less turn to his right). 0 = v2's full turn, so the left arm reaches across bent
  clav: { l: [0, 0], r: [0, 0] },   // charge shoulder (clavicle) [forward, up] deg: moves the elbow instead of over-rolling the forearm
};
function kmIKw(P, s, W, hintW) {                 // 2-bone IK with a world-space elbow hint
  const U = `upperarm_${s}`, L = `lowerarm_${s}`, H = `hand_${s}`;
  const S = P.pos(U), L1 = P.pos(L).distanceTo(S), L2 = P.pos(H).distanceTo(P.pos(L));
  const v = W.clone().sub(S), D = Math.min(Math.max(v.length(), 0.08), (L1 + L2) * 0.998); v.normalize();
  const h = hintW.clone(); h.addScaledVector(v, -h.dot(v)).normalize();
  const ca = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  const el = S.clone().addScaledVector(v, L1 * ca).addScaledVector(h, L1 * sa), fw = S.clone().addScaledVector(v, D).sub(el);
  P.aimWorld(U, L, el.sub(S)); P.alignHinge(U, L, fw); P.aimWorld(L, H, fw);
}
// hand = forearm continuation: roll about the forearm toward palm normal nWant (limited), optional shoulder roll for straight
// arms (limited), then a pure flex/extension about the knuckle line. Returns the roll actually used (rad).
function kmHandLim(P, s, nWant, bendDeg, w, shoulderW) {
  const H = `hand_${s}`, L = `lowerarm_${s}`, U = `upperarm_${s}`, K = KM_ALIEN;
  const axis = () => P.pos(H).sub(P.pos(L)).normalize();
  const need = () => { const a = axis(), n0 = P.handFrame(s).n, p0 = n0.addScaledVector(a, -n0.dot(a)), p1 = nWant.clone().addScaledVector(a, -nWant.dot(a));
    if (p0.lengthSq() < 1e-6 || p1.lengthSq() < 1e-6) return 0; p0.normalize(); p1.normalize();
    return Math.atan2(new THREE.Vector3().crossVectors(p0, p1).dot(a), p0.dot(p1)); };
  const cl = (x, m) => Math.max(-m, Math.min(m, x)); let sr = 0;
  if (shoulderW > 0.001) {                  // straight arm: part of the roll at the shoulder (about shoulder→wrist: the wrist stays put)
    const n0 = need(), ex = Math.sign(n0) * Math.max(0, Math.abs(n0) - K.foreFirst * DEG);   // forearm first; the shoulder only takes the rest
    sr = cl(ex, K.shoulderRoll * DEG) * shoulderW * w;
    if (sr) P.worldRotateAxis(U, P.pos(H).sub(P.pos(U)).normalize(), sr);
  }
  const tw = cl(need(), K.rollMax * DEG) * w; P.worldRotateAxis(H, axis(), tw);
  const fr = P.handFrame(s), k = new THREE.Vector3().crossVectors(fr.f, fr.n).normalize();
  P.worldRotateAxis(H, k, bendDeg * DEG * w);
  (P.kmDbg ||= {})[s] = { shoulderRoll: sr / DEG, foreRoll: tw / DEG, palmMiss: need() / DEG };   // test probe (read-only)
  return tw;
}
const kmPalmPos = (P, s) => P.pos(`hand_${s}`).lerp(P.pos(`middle_01_${s}`), 0.55);
// [2026-12-04] BAYC apes only: same v5 solver, the charge ball sits further in front of the belly and the bottom elbow flares a
// little wider, so thick ape clothes (Pimp Coat / Puffy Vest / Space Suit / Kings Robe sleeves) clear the coat front. Aliens: KM_ALIEN, unchanged.
export const KM_BAYC = { ...KM_ALIEN, ball: [0, 0.60, 0.80], elbowL: [0.45, -1, -0.05] };
function kmArmsAlien(P, S, hf, tr) {
  const K = P.bayc ? KM_BAYC : KM_ALIEN, br = S.brace;
  const ay = P.w(0, 1, 0), ax0 = P.w(1, 0, 0), az = P.w(0, 0, 1);
  const pv = P.pos('pelvis'), sl = P.pos('upperarm_l'), sr = P.pos('upperarm_r'), M = sl.clone().add(sr).multiplyScalar(0.5);
  const R = P.pos('lowerarm_l').distanceTo(sl) + P.pos('hand_l').distanceTo(P.pos('lowerarm_l'));
  const hk = P.pos('middle_01_l').distanceTo(P.pos('hand_l')) / 0.09;
  const tx = sl.clone().sub(sr); tx.addScaledVector(ay, -tx.dot(ay)).normalize(); const tz = new THREE.Vector3().crossVectors(tx, ay).normalize();
  const T = (o, x, y, z) => o.clone().addScaledVector(tx, x * R).addScaledVector(ay, y * R).addScaledVector(tz, z * R);
  const V = (x, y, z) => new THREE.Vector3().addScaledVector(tx, x).addScaledVector(ay, y).addScaledVector(tz, z).normalize();
  const sk = hf(71, 0) * 0.008 * R * tr;
  const C = T(pv, ...K.ball).addScaledVector(ay, sk);
  const W0 = { l: P.pos('hand_l'), r: P.pos('hand_r') };                   // Idle's wrists (wind-up / recovery blend from / to them)
  const nW = { l: V(...K.nL), r: V(...K.nR) };                               // palm normals before the wrist bend: left down, right up (tilted toward the ball)
  const hint = (s, ka, kt) => { const eC = s === 'r' ? V(...K.elbowR) : V(...K.elbowL), eT = new THREE.Vector3().addScaledVector(ax0, s === 'r' ? -0.8 : 0.8).addScaledVector(ay, -0.6);
    return eC.lerp(eT, kt).lerp(new THREE.Vector3().addScaledVector(ax0, s === 'r' ? -0.75 : 0.75).addScaledVector(ay, -0.3).addScaledVector(az, -0.6), 1 - ka); };
  const clav = (s, k) => { const c = K.clav[s]; if (!k || !c) return; P.rot(`clavicle_${s}`, [0, 1, 0], c[0] * k * (s === 'l' ? 1 : -1)); P.rot(`clavicle_${s}`, s === 'l' ? [0, 0, 1] : [0, 0, -1], c[1] * k); };
  // 1) charge wrists: solve so the PALM centres sit just above (l) / below (r) the ball (3 fixed-point passes, full charge pose)
  const Wc = {};
  for (const s of ['l', 'r']) {
    const goal = C.clone().addScaledVector(ay, (s === K.top ? 1 : -1) * K.gap * hk);
    let W = goal.clone();
    for (let it = 0; it < 3; it++) {
      P.resetArm(s); clav(s, 1); kmIKw(P, s, W, hint(s, 1, 0)); kmHandLim(P, s, nW[s], K.bendC[s], 1, 0);
      W.add(goal.clone().sub(kmPalmPos(P, s)));
    }
    Wc[s] = W; P.resetArm(s);
  }
  restArms(P, 0);    // (resetArm put the arms back to bind; Idle's arms again for the blend below)
  clav('l', S.ka * (1 - S.kt)); clav('r', S.ka * (1 - S.kt));
  // 2) the blended pose
  const up = (s) => (s === K.top ? 1 : -1);
  const Wt = { l: M.clone().addScaledVector(az, 0.97 * R).addScaledVector(ay, (-0.06 + 0.04 * br + up('l') * K.stack) * R).addScaledVector(ax0, 0.006 * R).addScaledVector(ay, sk),
               r: M.clone().addScaledVector(az, 0.97 * R).addScaledVector(ay, (-0.06 + 0.04 * br + up('r') * K.stack) * R).addScaledVector(ax0, -0.006 * R).addScaledVector(ay, sk) };
  for (const s of ['l', 'r']) {
    let W = Wc[s].clone().lerp(Wt[s], S.kt).addScaledVector(az, Math.sin(Math.PI * S.kt) * 0.18 * R);     // charge → thrust: forward bow
    const bowA = Math.sin(Math.PI * S.ka) * K.bulge * (1 - S.kt * 0.6);
    W = W0[s].clone().lerp(W, S.ka).addScaledVector(tz.clone().lerp(az, S.kt).normalize(), bowA * R);   // idle ↔ charge / recovery
    kmIKw(P, s, W, hint(s, S.ka, S.kt));
    const straight = Math.max(0, Math.min(1, (P.pos(`upperarm_${s}`).distanceTo(P.pos(`hand_${s}`)) / R - 0.9) / 0.08));
    kmHandLim(P, s, nW[s], K.bendC[s] + (K.bendT[s] - K.bendC[s]) * S.kt, S.ka, straight * S.kt);
    // fingers (added to Idle's relaxed 14°/joint): charge top = spread claw curling over the ball, bottom = open, extended, slightly
    // curved palm; thrust / beam = open, spread, a touch of claw. Never a fist.
    const cup = (K.cupC[s] * (1 - S.kt) + K.curlT * S.kt) * S.ka;
    P.fingers(s, { index: cup * 0.85, middle: cup, ring: cup * 1.08, pinky: cup * 1.15 });
    const spr = S.ka * (K.spreadC[s] * (1 - S.kt) + K.spreadT * S.kt);
    if (spr > 0.01) { P.spread(s, 'index', 12 * spr); P.spread(s, 'ring', -7 * spr); P.spread(s, 'pinky', -16 * spr); }
    if (S.ka > 0.01 && s === K.top) P.thumbAlong(s, 0.3 * S.ka * (1 - S.kt));   // top thumb along the curl; the bottom thumb stays out (open palm)
  }
  // ball: centred in the gap between the top hand's curled fingertips and the bottom palm (not between the two palm centres)
  const w = S.ka * (1 - S.kt);
  if (w > 0.001) {
    const bt = K.top === 'l' ? 'r' : 'l', tip = (f) => { const a = P.pos(`${f}_03_${K.top}`), c = P.pos(`${f}_02_${K.top}`); return a.clone().add(a.clone().sub(c).multiplyScalar(0.9)); };
    const pl = kmPalmPos(P, K.top), pr = kmPalmPos(P, bt), mid = pl.clone().add(pr).multiplyScalar(0.5);
    const low = Math.min(...['index', 'middle', 'ring', 'pinky'].map((f) => tip(f).dot(ay)));
    const ball = mid.clone().addScaledVector(ay, (low + pr.dot(ay)) / 2 - mid.dot(ay));
    P.kmBallOff = ball.sub(mid).multiplyScalar(w);
  }
}
