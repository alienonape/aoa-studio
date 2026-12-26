// Cosmo (Mars Cats Voyage) moves, procedural on Cosmo's own UE-mannequin rig through the shared Poser.
// Same character-space convention as poses.js: +x = Cosmo's LEFT, +y up, +z forward; arm/leg vectors are written for
// the LEFT side and mirrored for the right.
//
// "Supernova Cheer" (cosmo-cheer): one 2.6 s loop in four beats, built for a short, round space cat:
//   1. GATHER  crouch, hands cupped in front of the chest around an imaginary ball of star energy
//   2. LIFTOFF explosive star-jump: arms + legs fling out into a wide X ("supernova"), head back, fingers spread,
//              a ring of stars bursts out of the chest at the apex
//   3. LAND    knees absorb, arms come down to goal-post fists
//   4. ORBIT PUMPS  left fist punches straight up while the right fist orbits across the chest, then mirrored, then a
//              double "rocket" pump with both fists up and a hop; hips wiggle (the tail swings with them), then back
//              down into the gather, so the loop is seamless (periodic spline, last key = first key).
import { restArms, stance } from './poses.js?v=bk202612180906';

export const COSMO_CHEER_DURATION = 2.6;
const GATHER = { U: [0.38, -0.72, 0.5], L: [-0.55, 0.4, 0.72], f: 35, o: 0 };  // cupped hands at the chest
// Cosmo's head is about as wide as its shoulders are apart, so 'straight up' fists go up in a narrow V to clear the ears
const UPF = { U: [0.62, 1, 0.16], L: [0.3, 1, 0.12], f: 100, o: 0 };        // fist punched up (narrow V)
const GOAL = { U: [0.95, 0.12, 0.22], L: [0.08, 1, 0.12], f: 100, o: 0 };   // goal-post fist
const ORBIT = { U: [0.25, -0.35, 0.9], L: [-0.92, 0.18, 0.35], f: 100, o: 0 }; // fist sweeping across the chest
const NOVA = { U: [1, 0.95, 0.12], L: [1, 0.85, 0.08], f: 0, o: 1 };        // flung wide up, fingers spread
const ARMS_UP = { U: [0.75, 0.9, 0.35], L: [0.55, 1, 0.25], f: 10, o: 0.5 };
// keys: u (0..1 of the loop), lift (m), knee bend k, leg spread, spine pitch (+ = forward), head pitch, hip sway (deg),
// chest yaw (deg), left arm, right arm, star burst 0..1
const K = (u, lift, k, sp, spine, head, sway, yaw, l, r, stars = 0) => ({ u, lift, k, sp, spine, head, sway, yaw, l, r, stars });
const KEYS = [
  K(0.00, 0, 0.55, 0.14, 12, 12, 0, 0, GATHER, GATHER),
  K(0.17, 0, 0.72, 0.14, 18, 8, 0, 0, GATHER, GATHER),                    // deepest gather, eyes on the energy
  K(0.29, 0.12, 0.05, 0.12, -2, -6, 0, 0, ARMS_UP, ARMS_UP),             // liftoff
  K(0.39, 0.24, 0.0, 0.38, -12, -20, 0, 0, NOVA, NOVA, 1),                // supernova apex
  K(0.49, 0.0, 0.5, 0.18, 6, -4, 0, 0, GOAL, GOAL, 0.4),                  // land
  K(0.58, 0.03, 0.22, 0.16, 0, -8, 8, 14, UPF, ORBIT),                   // left fist up, right orbits
  K(0.67, 0.0, 0.35, 0.16, 2, -4, 0, 0, GOAL, GOAL),
  K(0.76, 0.03, 0.22, 0.16, 0, -8, -8, -14, ORBIT, UPF),                 // mirrored
  K(0.83, 0.0, 0.4, 0.16, 4, -2, 0, 0, GOAL, GOAL),
  K(0.90, 0.1, 0.05, 0.16, -6, -14, 0, 0, UPF, UPF),                     // double rocket pump + hop
];
const armV = (a) => [...a.U, ...a.L, a.f, a.o];
const flat = (k) => [k.lift, k.k, k.sp, k.spine, k.head, k.sway, k.yaw, ...armV(k.l), ...armV(k.r), k.stars];
// periodic Catmull-Rom over the loop (wraps around, so velocity is continuous across the loop point too)
let cache = null;
function params(t) {
  if (!cache) cache = { u: KEYS.map((k) => k.u), v: KEYS.map(flat) };
  const n = KEYS.length, u = ((t / COSMO_CHEER_DURATION) % 1 + 1) % 1;
  let i = n - 1; for (let j = 0; j < n - 1; j++) if (u < cache.u[j + 1]) { i = j; break; }
  const U = (j) => cache.u[(j + n) % n] + Math.floor(j / n) * 1, V = (j) => cache.v[((j % n) + n) % n];
  const t0 = U(i), t1 = U(i + 1), h = t1 - t0, s = (u - t0) / h, s2 = s * s, s3 = s2 * s;
  const tan = (j) => { const a = V(j - 1), b = V(j + 1), d = U(j + 1) - U(j - 1); return a.map((x, c) => (b[c] - x) / d); };
  const m0 = tan(i), m1 = tan(i + 1), p0 = V(i), p1 = V(i + 1);
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  const v = p0.map((x, c) => h00 * x + h10 * h * m0[c] + h01 * p1[c] + h11 * h * m1[c]);
  const arm = (o) => ({ U: v.slice(o, o + 3), L: v.slice(o + 3, o + 6), f: v[o + 6], o: v[o + 7] });
  return { lift: v[0], k: v[1], sp: v[2], spine: v[3], head: v[4], sway: v[5], yaw: v[6], l: arm(7), r: arm(15), stars: Math.max(0, Math.min(1, v[23])), u };
}
function legs(P, k, sp) {
  P.leg('l', [sp, -1, 0.55 * k], [sp * 0.6, -1, -0.55 * k]); P.leg('r', [sp, -1, 0.55 * k], [sp * 0.6, -1, -0.55 * k]);
  return -0.09 * k * k - 0.02 * k;   // keep the feet planted while the knees bend
}
export function cosmoCheer(P, t) {
  const q = params(t);
  P.pelvis([0, 0, 1], q.sway); P.spine([0, 0, 1], -q.sway * 0.6);
  P.spine([1, 0, 0], q.spine); P.chest([0, 1, 0], q.yaw); P.head([1, 0, 0], q.head);
  for (const s of ['l', 'r']) {
    const a = q[s];
    P.arm(s, a.U, a.L, null, 8 + Math.max(0, a.U[1]) * 10);
    if (a.f > 55) P.fist(s, Math.min(100, a.f));
    else { P.fingers(s, { index: a.f * 0.8, middle: a.f, ring: a.f * 1.1, pinky: a.f * 1.2 });
      if (a.o > 0.05) { P.spread(s, 'index', 10 * a.o); P.spread(s, 'pinky', -16 * a.o); P.spread(s, 'ring', -6 * a.o); } }
  }
  P.lift = q.lift + legs(P, q.k, q.sp);
  return q;
}
// Cosmo's idle: relaxed arms out of the T-pose, slow breathing, a gentle weight shift
export function cosmoIdle(P, t) {
  const b = Math.sin(t * 1.6), s = Math.sin(t * 0.7);
  P.pelvis([0, 0, 1], s * 2.5); P.spine([0, 0, 1], -s * 1.5); P.chest([1, 0, 0], -1.5 * b); P.head([1, 0, 0], 2 + b); P.head([0, 1, 0], Math.sin(t * 0.45) * 6);
  restArms(P, 0.04 * b); stance(P, 0.1);
}
// supernova star burst around the apex: { e: 0..1 expansion, a: opacity } (a = 0 outside the burst window)
export function cosmoStars(t) {
  const u = ((t / COSMO_CHEER_DURATION) % 1 + 1) % 1, e = (u - 0.33) / 0.3;
  if (e <= 0 || e >= 1) return { e: 0, a: 0 };
  return { e: 1 - (1 - e) ** 3, a: Math.min(1, e * 6) * (1 - e) ** 1.5 };
}

// ── Prime8 Nana: calm hover (seamless 4 s loop; every term is a harmonic of the loop). Nana's whole body bobs, drifts and
// tilts (returned for the scene root: m / rad), while the limbs dangle and trail the motion (phase-lagged sway).
export const NANA_FLOAT_DURATION = 4;
export function nanaFloat(P, t) {
  const w = (2 * Math.PI) / NANA_FLOAT_DURATION, a = w * t, S = Math.sin;
  P.spine([1, 0, 0], 6 + 2 * S(a - 0.6)); P.head([1, 0, 0], 4 + 3 * S(2 * a)); P.head([0, 0, 1], 5 * S(a + 0.3));
  for (const s of ['l', 'r']) {
    const lag = s === 'l' ? 0 : 0.5;
    P.arm(s, [0.36, -1, 0.18 + 0.09 * S(a - 1.1 - lag)], [0.2, -1, 0.42 + 0.12 * S(a - 1.6 - lag)]);
    P.relaxed(s, 26);
    P.leg(s, [0.1, -1, 0.26 + 0.08 * S(a - 0.9 - lag)], [0.04, -1, -0.34 + 0.1 * S(a - 1.4 - lag)]);
    P.rot(`foot_${s}`, [1, 0, 0], 22 + 6 * S(a - 1.8 - lag));                          // toes hang down
  }
  return { y: 0.5 + 0.08 * S(a), x: 0.035 * S(a + 1), z: 0.03 * S(2 * a + 0.4),
    pitch: 0.045 * S(a - 0.8), roll: 0.06 * S(a + 0.5), yaw: 0.1 * S(a) };
}
