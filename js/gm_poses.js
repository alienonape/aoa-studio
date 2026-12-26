// GM mug poses (GM Sip, GM Sleepy Idle): looping keyframe clips on the AoA rig, baked with the spline baker (gm_spline.js).
// The LEFT hand holds the mug (fist around the handle, thumb up). Original work, no third-party animation data.
import * as THREE from 'three';
import { REST_UP, REST_LO, stance, squat } from './poses.js?v=bk202612180906';
// Approved mug attach offset on hand_l (user-tuned): cm and degrees, three.js Euler XYZ.
export const MUG_OFFSET = { posCm: [9.14, -0.69, -3.45], rotDeg: [-12, 73.8, 175] };
// [2026-11-23] BAYC frens only: ADDED to MUG_OFFSET (never mutates it). Clears the snout / cigarette on Tclaws #5813.
export const MUG_OFFSET_BAYC_ADD = { posCm: [1.6, 0.9, -1.4], rotDeg: [0, 0, 0] };
// Handle grip: per-finger curl (deg) for base/mid/tip joints, applied on top of the bind pose in every mug key.
export const GRIP = { thumb: [-25, 20, 80], thumbSpread: 20, index: [70, 85, 56], middle: [73, 88, 59], ring: [74, 90, 60], pinky: [76, 92, 62] };
const D = Math.PI / 180;
export function grip(P, G = GRIP) {
  const { n } = P.handFrame('l');
  const axes = {};
  for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
    const fd = P.pos(`${f}_02_l`, new THREE.Vector3()).sub(P.pos(`${f}_01_l`, new THREE.Vector3())).normalize();
    axes[f] = new THREE.Vector3().crossVectors(fd, n).normalize();
  }
  if (G.thumbSpread) P.worldRotateAxis('thumb_01_l', n, G.thumbSpread * D);
  for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) ['01', '02', '03'].forEach((j, i) => { const a = G[f][i]; if (a) P.worldRotateAxis(`${f}_${j}_l`, axes[f], a * D); });
}
const mugChest = (P, lift = 0) => { P.arm('l', [0.2, -1, 0.15], [-0.1, 0.12 + lift, 1]); P.palm('l', [-1, 0, 0]); grip(P); };
// Sip poses: elbow out to the side, forearm up across to the mouth, wrist rolled so the rim pours towards the lips.
export const SIP = { mid3: { up: [0.52, 0.12, 0.6], lo: [-0.47, 0.96, 0.53], palm: [-0.8, -0.22, -0.34] }, tm: { up: [0.9, 0.15, 0.4], lo: [-0.638, 0.966, 1.058], palm: [-0.495, -0.008, 0.05] }, mid2: { up: [0.459, 0.15, 0.645], lo: [-0.706, 1.2, 0.798], palm: [-0.944, -0.239, -0.517] },
                     mid: { up: [0.9, 0.15, 0.775], lo: [-0.849, 1.2, 1.2], palm: [-0.739, -0.579, -0.878] },
                     touch: { up: [0.476, -0.058, 0.48], lo: [-0.45, 0.71, 0.675], palm: [-0.75, -0.073, -0.315] },
                     lift: { up: [0.35, -0.6, 1], lo: [-0.072, 0.328, 0.412], palm: [-0.58, 0.219, -0.319] },
                     pour: { up: [0.582, 0.094, 0.557], lo: [-0.239, 0.728, 0.273], palm: [-0.682, -0.2, -0.158] } };
const mugAt = (P, k) => { P.arm('l', k.up, k.lo, null, k.clav || 0); P.palm('l', k.palm); grip(P); };
const mugMouth = (P) => mugAt(P, SIP.pour);
const mugLow   = (P) => { P.arm('l', [0.2, -1, 0.1], [-0.05, -0.12, 1]); P.palm('l', [-1, 0, 0]); grip(P); };
const restR = (P, sway = 0) => { P.arm('r', REST_UP, [REST_LO[0], -1, REST_LO[2] + sway]); P.relaxed('r'); };
export const GM_POSES = [
  { id: 'gm-sip', name: 'GM Sip', duration: 5.0, spline: true, loop: true, keys: [
    [0.0, (P) => { mugChest(P); restR(P); stance(P, 0.1); }],
    // anticipation: small dip of the mug and knees before the lift
    [0.3, (P) => { mugChest(P, -0.07); restR(P); P.head([1, 0, 0], 3); squat(P, 0.06); }],
    // lift (elbow out)
    [0.95, (P) => { mugAt(P, SIP.lift); restR(P); P.head([1, 0, 0], -4); P.rot('clavicle_l', [0, 0, 1], 6); stance(P, 0.1); }],
    // touch: near rim edge meets the lower lip
    [1.35, (P) => { mugAt(P, SIP.touch); restR(P); P.chest([1, 0, 0], -3); P.rot('neck_01', [1, 0, 0], -5); P.head([1, 0, 0], -10); P.rot('clavicle_l', [0, 0, 1], 9); stance(P, 0.1); }],
    // pour + swallow hold (rim on the lower lip); micro head bob / wrist adjust are procedural
    [1.8, (P) => { mugAt(P, SIP.pour); restR(P); P.chest([1, 0, 0], -7); P.rot('neck_01', [1, 0, 0], -13); P.head([1, 0, 0], -28); P.rot('clavicle_l', [0, 0, 1], 10); stance(P, 0.1); }, 'hold'],
    [2.5, (P) => { mugAt(P, SIP.pour); restR(P); P.chest([1, 0, 0], -7); P.rot('neck_01', [1, 0, 0], -13); P.head([1, 0, 0], -28); P.rot('clavicle_l', [0, 0, 1], 11); stance(P, 0.1); }, 'hold'],
    // un-tip back onto the lip, then off
    [2.85, (P) => { mugAt(P, SIP.touch); restR(P); P.chest([1, 0, 0], -3); P.rot('neck_01', [1, 0, 0], -5); P.head([1, 0, 0], -10); P.rot('clavicle_l', [0, 0, 1], 9); stance(P, 0.1); }],
    // satisfied 'ahh'
    [3.25, (P) => { mugAt(P, SIP.lift); restR(P); P.chest([1, 0, 0], -5); P.head([1, 0, 0], -6); P.head([0, 0, 1], 7); P.rot('clavicle_l', [0, 0, 1], 6); P.rot('clavicle_r', [0, 0, -1], 5); stance(P, 0.1); }],
    [3.75, (P) => { mugAt(P, SIP.lift); restR(P); P.chest([1, 0, 0], -4); P.head([1, 0, 0], -4); P.head([0, 0, 1], 8); P.rot('clavicle_r', [0, 0, -1], 4); stance(P, 0.1); }],
    // lower, follow-through (slight overshoot down) and settle
    [4.3, (P) => { mugChest(P, 0.02); restR(P); P.head([1, 0, 0], 2); stance(P, 0.1); }],
    [4.55, (P) => { mugChest(P, -0.05); restR(P); P.head([1, 0, 0], 5); squat(P, 0.03); }],
    [5.0, (P) => { mugChest(P); restR(P); stance(P, 0.1); }],
  ] },
  { id: 'gm-sleepy', name: 'GM Sleepy Idle', duration: 5.0, spline: true, loop: true, keys: [
    [0.0, (P) => { mugLow(P); restR(P); P.spine([1, 0, 0], 8); P.head([1, 0, 0], 18); stance(P, 0.1); }],
    // slowly nodding off
    [1.6, (P) => { mugLow(P); restR(P, 0.05); P.spine([1, 0, 0], 12); P.spine([0, 0, 1], 4); P.head([1, 0, 0], 30); P.head([0, 0, 1], 8); squat(P, 0.08); }],
    // anticipation of the jolt: sinks a little deeper
    [2.0, (P) => { mugLow(P); restR(P, 0.06); P.spine([1, 0, 0], 14); P.spine([0, 0, 1], 5); P.head([1, 0, 0], 34); P.head([0, 0, 1], 9); squat(P, 0.1); }],
    // jolt awake: mug comes up, head snaps up and overshoots back
    [2.35, (P) => { mugChest(P); restR(P); P.spine([1, 0, 0], 0); P.head([1, 0, 0], -8); stance(P, 0.1); }],
    // settle (follow-through), blink-awake hold
    [2.8, (P) => { mugChest(P, -0.03); restR(P); P.spine([1, 0, 0], 3); P.head([1, 0, 0], 2); stance(P, 0.1); }],
    [3.8, (P) => { mugLow(P); restR(P); P.spine([1, 0, 0], 6); P.head([1, 0, 0], 12); stance(P, 0.1); }],
    [5.0, (P) => { mugLow(P); restR(P); P.spine([1, 0, 0], 8); P.head([1, 0, 0], 18); stance(P, 0.1); }],
  ] },
];
