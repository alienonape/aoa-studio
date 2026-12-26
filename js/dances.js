// AoA Studio: looping dance/emote clips, authored as our own KEYFRAMES on the 89-bone AoA rig.
// Each dance is a list of key poses (built with the Poser helpers) at times in seconds. bakeDance() solves
// every key pose on the body skeleton, then samples the loop at 30 fps with per-key easing (slerp per bone)
// into a THREE.AnimationClip that an AnimationMixer plays. No third-party animation files are used.
import * as THREE from 'three';
import { REST_UP, REST_LO, restArms, onHip, stance, squat, vSign, pointFinger } from './poses.js?v=bk202612180906';

const FPS = 30;
const ease = { smooth: (u) => u * u * (3 - 2 * u), linear: (u) => u, snap: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2), step: (u) => (u < 0.85 ? 0 : (u - 0.85) / 0.15) };

const armsUpV = (P, fist = true, lift = 10) => { P.arm('l', [0.55, 1, 0.12], [0.25, 1, 0.05], null, lift); P.arm('r', [0.55, 1, 0.12], [0.25, 1, 0.05], null, lift); if (fist) { P.fist('l', 85); P.fist('r', 85); } };
// Clap: elbows flared, forearms angled in, hands pointing forward/up with the palms facing each other
// (palm() is written for the left hand and mirrored, so [-1,0,0] = towards the midline on both sides).
const clapArm = (P, s, lx, hx) => { P.arm(s, [-0.08, -0.62, 0.78], [lx, 0.35, 0.92], [hx, 0.5, 0.86], -2); P.palm(s, [-1, 0, 0]); P.openHand(s); P.thumbAlong(s); };
const clapApart = (P) => { for (const s of ['l', 'r']) clapArm(P, s, 0.25, 0.2); };
// Together: solve the forearm angle per side (bisection) so the most medial point of the hand (palm centre,
// thumb pad or wrist) stops `gap` m from the midline: the palms meet without passing through each other.
const clapTogether = (P, gap = 0.0185) => {
  const medial = (s) => Math.min(...[P.pos(`hand_${s}`, new THREE.Vector3()).add(P.pos(`middle_02_${s}`, new THREE.Vector3())).multiplyScalar(0.5),
    P.pos(`thumb_01_${s}`, new THREE.Vector3()), P.pos(`hand_${s}`, new THREE.Vector3())].map((v) => P.lateral(v) * (s === 'l' ? 1 : -1)));
  for (const s of ['l', 'r']) {
    let lo = -1.6, hi = 0.3;
    for (let i = 0; i < 14; i++) { const x = (lo + hi) / 2; P.resetArm(s); clapArm(P, s, x, -0.02); if (medial(s) > gap) hi = x; else lo = x; }
    P.resetArm(s); clapArm(P, s, hi, -0.02);
  }
};

// Robot arm presets (written for the left arm, mirrored for the right). Flat, stiff hands.
function robotArm(P, s, kind) {
  const A = {
    fwd: [[0.22, -1, 0.02], [0.03, 0, 1], [-1, 0, 0]],          // upper arm down, forearm forward, palm in (thumb up)
    up: [[0.22, -1, 0.02], [0.02, 1, 0.12], [0, 0, 1]],         // forearm straight up, palm forward
    outUp: [[1, 0.02, 0], [0.04, 1, 0.04], [0, 0, 1]],          // upper arm out to the side, forearm up, palm forward
    outDown: [[1, 0.02, 0], [0.04, -1, 0.06], [0, 0, -1]],      // upper arm out, forearm hanging, palm back
  }[kind];
  P.arm(s, A[0], A[1]); P.palm(s, A[2]); P.fingers(s, { all: 2 }); P.thumbAlong(s, 0.6);
}

// Dab: both arms point to the alien's right. The left elbow comes up in front of the face (upper arm forward
// and across, forearm up towards the right shoulder) and the head bows + turns into the elbow crook, keeping
// the forearm in front of the face instead of through the skull.
function dabPose(P, k = 0) {
  P.spine([0, 1, 0], -14 - k); P.spine([1, 0, 0], 10 + k); P.spine([0, 0, 1], -6);
  P.head([1, 0, 0], 12 + k); P.head([0, 1, 0], 35); P.head([0, 0, 1], -8);          // bow + turn the face into the crook
  P.arm('l', [-0.25, 0.3, 0.92], [-0.7, 0.5, 0.5], null, 8); P.fingers('l', { all: 20 });
  P.arm('r', [0.85, 0.55 + k * 0.02, 0.15], [0.85, 0.55 + k * 0.02, 0.15], null, 8); P.palm('r', [0, -1, 0]); P.openHand('r');
  stance(P, 0.16);
}

export const DANCES = [
  { id: 'dance-cheer', name: 'Cheering', duration: 1.2, keys: [
      [0.0, (P) => { armsUpV(P); squat(P, 0.45); P.head([1, 0, 0], -6); }],
      [0.3, (P) => { armsUpV(P, true, 16); stance(P, 0.1); P.lift = 0.12; P.head([1, 0, 0], -14); P.spine([1, 0, 0], -6); }],
      [0.6, (P) => { P.arm('l', [0.7, 0.55, 0.3], [0.1, 1, 0.3]); P.arm('r', [0.7, 0.55, 0.3], [0.1, 1, 0.3]); P.fist('l', 85); P.fist('r', 85); squat(P, 0.45); }],
      [0.9, (P) => { armsUpV(P, true, 16); stance(P, 0.1); P.lift = 0.12; P.head([1, 0, 0], -14); P.spine([1, 0, 0], -6); }],
    ] },
  { id: 'dance-hype', name: 'Hype Dance', duration: 1.0, keys: [
      [0.0, (P) => { P.pelvis([0, 0, 1], 6); P.spine([0, 0, 1], -8); P.arm('r', [0.4, 0.95, 0.2], [0.05, 1, 0.1], null, 10); P.fist('r', 90); P.arm('l', [0.7, -0.6, 0.35], [-0.3, 0.7, 0.7]); P.fist('l', 80); P.leg('l', [0.25, -1, 0.05], [0.15, -1, 0]); P.leg('r', [0.02, -1, 0.15], [0.05, -1, -0.15]); P.head([1, 0, 0], 8); }],
      [0.25, (P) => { squat(P, 0.4, 0.18); P.arm('l', [0.7, -0.6, 0.35], [-0.3, 0.7, 0.7]); P.arm('r', [0.7, -0.6, 0.35], [-0.3, 0.7, 0.7]); P.fist('l', 80); P.fist('r', 80); P.head([1, 0, 0], -4); }],
      [0.5, (P) => { P.pelvis([0, 0, 1], -6); P.spine([0, 0, 1], 8); P.arm('l', [0.4, 0.95, 0.2], [0.05, 1, 0.1], null, 10); P.fist('l', 90); P.arm('r', [0.7, -0.6, 0.35], [-0.3, 0.7, 0.7]); P.fist('r', 80); P.leg('r', [0.25, -1, 0.05], [0.15, -1, 0]); P.leg('l', [0.02, -1, 0.15], [0.05, -1, -0.15]); P.head([1, 0, 0], 8); }],
      [0.75, (P) => { squat(P, 0.4, 0.18); P.arm('l', [0.7, -0.6, 0.35], [-0.3, 0.7, 0.7]); P.arm('r', [0.7, -0.6, 0.35], [-0.3, 0.7, 0.7]); P.fist('l', 80); P.fist('r', 80); P.head([1, 0, 0], -4); }],
    ] },
  { id: 'dance-dab', name: 'Dab', duration: 1.8, keys: [
      [0.0, (P) => { restArms(P); stance(P, 0.12); }],
      [0.35, dabPose, 'snap'],
      [1.2, (P) => dabPose(P, 1)],
    ] },
  { id: 'dance-floss', name: 'Floss Sway', duration: 0.9, keys: [
      [0.0, (P) => { P.pelvis([0, 0, 1], 8); P.spine([0, 0, 1], -10); P.arm('l', [0.55, -0.85, 0.35], [0.55, -0.85, 0.35]); P.arm('r', [-0.25, -0.9, 0.35], [-0.25, -0.9, 0.35]); P.fist('l', 60); P.fist('r', 60); stance(P, 0.12); }],
      [0.225, (P) => { P.arm('l', [0.25, -0.9, -0.4], [0.25, -0.9, -0.4]); P.arm('r', [0.25, -0.9, -0.4], [0.25, -0.9, -0.4]); P.fist('l', 60); P.fist('r', 60); stance(P, 0.12); }],
      [0.45, (P) => { P.pelvis([0, 0, 1], -8); P.spine([0, 0, 1], 10); P.arm('r', [0.55, -0.85, 0.35], [0.55, -0.85, 0.35]); P.arm('l', [-0.25, -0.9, 0.35], [-0.25, -0.9, 0.35]); P.fist('l', 60); P.fist('r', 60); stance(P, 0.12); }],
      [0.675, (P) => { P.arm('l', [0.25, -0.9, -0.4], [0.25, -0.9, -0.4]); P.arm('r', [0.25, -0.9, -0.4], [0.25, -0.9, -0.4]); P.fist('l', 60); P.fist('r', 60); stance(P, 0.12); }],
    ] },
  // Robot: stiff 90° elbows that pop between keys. Palms stay near the forearm's natural roll (thumb up when the
  // forearm points forward, palm forward when it points up, palm back when it hangs down) so nothing twists.
  { id: 'dance-robot', name: 'Robot', duration: 2.4, ease: 'step', keys: [
      [0.0, (P) => { robotArm(P, 'l', 'fwd'); robotArm(P, 'r', 'fwd'); stance(P, 0.12); }],
      [0.6, (P) => { P.head([0, 1, 0], 30); robotArm(P, 'l', 'up'); robotArm(P, 'r', 'fwd'); stance(P, 0.12); }],
      [1.2, (P) => { P.spine([0, 1, 0], -12); P.head([0, 1, 0], -30); robotArm(P, 'l', 'outDown'); robotArm(P, 'r', 'outUp'); stance(P, 0.12); }],
      [1.8, (P) => { P.head([1, 0, 0], 12); robotArm(P, 'l', 'fwd'); robotArm(P, 'r', 'outUp'); squat(P, 0.3); }],
    ] },
  { id: 'dance-victory', name: 'Victory', duration: 1.6, keys: [
      [0.0, (P) => { squat(P, 0.5); P.arm('l', [0.6, -0.7, 0.35], [-0.2, 0.6, 0.8]); P.arm('r', [0.6, -0.7, 0.35], [-0.2, 0.6, 0.8]); P.fist('l', 85); P.fist('r', 85); P.head([1, 0, 0], 12); }],
      [0.35, (P) => { armsUpV(P, false, 18); vSign(P, 'l'); vSign(P, 'r'); P.palm('l', [0, 0, 1]); P.palm('r', [0, 0, 1]); P.lift = 0.16; P.leg('l', [0.12, -1, -0.1], [0.1, -1, -0.35]); P.leg('r', [0.12, -1, -0.1], [0.1, -1, -0.35]); P.head([1, 0, 0], -18); P.spine([1, 0, 0], -8); }, 'snap'],
      [0.7, (P) => { armsUpV(P, false, 14); vSign(P, 'l'); vSign(P, 'r'); P.palm('l', [0, 0, 1]); P.palm('r', [0, 0, 1]); stance(P, 0.16); P.head([1, 0, 0], -10); }],
      [1.25, (P) => { armsUpV(P, false, 14); vSign(P, 'l'); vSign(P, 'r'); P.palm('l', [0, 0, 1]); P.palm('r', [0, 0, 1]); stance(P, 0.16); P.head([1, 0, 0], -12); }],
    ] },
  { id: 'dance-shrug', name: 'Shrug', duration: 1.8, keys: [
      [0.0, (P) => { restArms(P); stance(P, 0.1); }],
      [0.45, (P) => { P.rot('clavicle_l', [0, 0, 1], 14); P.rot('clavicle_r', [0, 0, -1], 14); P.head([0, 0, 1], 12); P.head([1, 0, 0], -4);
        for (const s of ['l', 'r']) { P.arm(s, [0.3, -0.95, 0.05], [0.85, 0.15, 0.6]); P.palm(s, [0, 1, 0.2]); P.openHand(s); } stance(P, 0.1); }],
      [1.1, (P) => { P.rot('clavicle_l', [0, 0, 1], 16); P.rot('clavicle_r', [0, 0, -1], 16); P.head([0, 0, 1], 14); P.head([1, 0, 0], -4);
        for (const s of ['l', 'r']) { P.arm(s, [0.3, -0.95, 0.05], [0.85, 0.18, 0.6]); P.palm(s, [0, 1, 0.2]); P.openHand(s); } stance(P, 0.1); }],
    ] },
  { id: 'dance-clap', name: 'Clap', duration: 1.0, keys: [
      [0.0, (P) => { clapApart(P); stance(P, 0.12); P.head([1, 0, 0], 3); }],
      [0.25, (P) => { clapTogether(P); squat(P, 0.12); P.head([1, 0, 0], 8); }, 'snap'],
      [0.5, (P) => { clapApart(P); stance(P, 0.12); P.head([1, 0, 0], 3); P.spine([0, 1, 0], 6); }],
      [0.75, (P) => { clapTogether(P); squat(P, 0.12); P.head([1, 0, 0], 8); P.spine([0, 1, 0], -6); }, 'snap'],
    ] },
];

// Solve every key pose on the live skeleton and bake an AnimationClip (bones' local quaternions + pelvis lift).
export function bakeDance(def, body) {
  const P = body.poser, names = Object.keys(body.bones);
  const reset = () => { for (const [k, r] of Object.entries(body.rest)) { body.bones[k].quaternion.copy(r.q); body.bones[k].position.copy(r.p); } };
  const savedQ = P.stageQ.clone(); P.stageQ.identity();
  const stage = body.scene.parent, savedRot = stage.quaternion.clone(); stage.quaternion.identity(); stage.updateMatrixWorld(true);
  const snaps = def.keys.map(([t, fn, e]) => {
    reset(); P.lift = 0; body.scene.updateMatrixWorld(true); fn(P); P.finalize();
    return { t, e: e || def.ease || 'smooth', q: names.map((n) => body.bones[n].quaternion.clone()), lift: P.lift };
  });
  reset(); P.stageQ.copy(savedQ); stage.quaternion.copy(savedRot); stage.updateMatrixWorld(true);
  snaps.push({ ...snaps[0], t: def.duration });                       // seamless loop
  const frames = Math.round(def.duration * FPS), times = new Float32Array(frames + 1);
  const qv = names.map(() => new Float32Array((frames + 1) * 4)), pv = new Float32Array((frames + 1) * 3);
  const pel = body.bones.pelvis, pelRest = body.rest.pelvis.p;
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(pel.parent.getWorldQuaternion(new THREE.Quaternion()).invert()); // world up in pelvis-parent space
  const pScale = 1 / pel.parent.getWorldScale(new THREE.Vector3()).y;
  const q = new THREE.Quaternion();
  for (let f = 0; f <= frames; f++) {
    const t = Math.min(def.duration, f / FPS); times[f] = t;
    let k = 0; while (k < snaps.length - 2 && snaps[k + 1].t <= t) k++;
    const a = snaps[k], b = snaps[k + 1], u = (t - a.t) / Math.max(1e-6, b.t - a.t), w = ease[b.e]?.(Math.min(1, Math.max(0, u))) ?? u;
    names.forEach((n, i) => { q.copy(a.q[i]).slerp(b.q[i], w); q.toArray(qv[i], f * 4); });
    const lift = a.lift + (b.lift - a.lift) * w;
    pv[f * 3] = pelRest.x + up.x * lift * pScale; pv[f * 3 + 1] = pelRest.y + up.y * lift * pScale; pv[f * 3 + 2] = pelRest.z + up.z * lift * pScale;
  }
  const tracks = names.map((n, i) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, times, qv[i]));
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pv));
  return new THREE.AnimationClip(def.name, def.duration, tracks);
}
