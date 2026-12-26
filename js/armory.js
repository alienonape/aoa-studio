// ── AoA ARMORY (v1) ───────────────────────────────────────────────────────────────────────────────────────────────
// A playable third-person bunker next to the Studio. No page load: the avatar's `stage` is re-parented into the bunker
// scene (main.js aoa.armory.enter/exit, same pattern as AR) after an Instant Transmission vanish, and comes back the
// same way. Everything here is procedural (geometry + canvas textures) except the AoA brand SVGs (assets/armory/),
// the bundled OFL fonts (assets/fonts/) and the original synthesized SFX (tools/armory/armory_sfx.py → assets/sfx/ar_*).
// Low draw calls: the static bunker is merged into a handful of meshes; no shadow maps (baked vertex AO + blob shadow).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { POSES } from './poses.js?v=bk202612180906';
import { loadLoco, rigFor, applyClips } from './armory_loco.js?v=bk202612180906';
import { loadCannon, makeCannon, attachTendrils, tintCannon, setGrow, handScaleFor, placeOnArm, cannonMuzzle, cannonPoint, WRIST_Z } from './armcannon.js?v=bk202612180906';

const A = window.aoa, H3 = A.armory.three, { renderer } = H3, sfx = A.armory.sfx;
const BUILD = document.querySelector('meta[name="aoa-build"]')?.content || 'dev';
const IT = 'instant-transmission', IT_OUT = 1.62, IT_IN = 1.95, IT_LAND = 3.55;
const SFX = Object.fromEntries(['shot', 'hit', 'reload', 'jump', 'tp_out', 'tp_in', 'ui_open', 'ui_pick', 'dry'].map((k) => [k, `assets/sfx/ar_${k}.mp3`]));
const GUN_GLB = 'assets/armory/aoa_blaster_pistol.glb';        // optional Blender model (swapped in by loadGun() when present)
// weapon: the AoA Living Arm Cannon (default) or the original blaster pistol (?weapon=pistol, also the fallback if the GLB fails)
let WEAPON = new URLSearchParams(location.search).get('weapon') === 'pistol' ? 'pistol' : 'cannon';
const WNAME = () => WEAPON === 'cannon' ? 'AOA LIVING CANNON' : 'AOA BLASTER';
const LOGO_SVG = 'assets/armory/aoa_ufo_logo_reverse.svg', MASCOT_SVG = 'assets/armory/aoa_mascot.svg';
const C = { teal: '#00605D', tealL: '#1FA39C', red: '#FF1B20', acc: '#7cff4f' };
const ROOM = { x0: -8, x1: 8, z0: -14, z1: 10, h: 4.4 }, SPAWN = [0, 0, 5.2], PR = 0.34;
const RACK = { x: -7.1, z: 2.6, r: 1.5 };
const DEG = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
const angDamp = (a, b, l, dt) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * (1 - Math.exp(-l * dt)); };
// ── Claude of Duty movement state machine (mshumer/Claude-of-Duty, MIT) adapted to Armory TP ──
// Mirrors src/player/movement.js + tuning.js control laws (not just a speed table):
//   • 120 Hz fixed substeps (their Movement.step) so feel is framerate-independent on phone
//   • wish: camera-relative with strafeScale 0.92 / backScale 0.8
//   • stanceWant → stance (stand↔crouch); sprint/jump force stand; eye via approach(stanceTau)
//   • sprint SM: rawInput>0.45, fwdDot 0.55, startDelay 0.05, (grounded||already sprinting)
//   • tacSprint: double-tap sprint edge within 0.32 s, max 6 s, recovery lock 1.6 s
//   • jump: buffer 0.13 / coyote 0.09 / cooldown 0.28; stand-up first; v0=√(2g·0.6)
//   • ground accel 92 / decel 52 / stopDecel 30 (rate pick from wish vs current)
//   • air: 0.25·groundAccel along wish only, capped at airSpeedCap 3.4 (no speed add)
// Skipped (FPS-only / bunker N/A): slide, mantle, lean, prone, ADS penalty, view-bob.
// Body faces cam yaw (COD strafe). Joystick/jump/crouch/aim UI kept. Procedural ar-loco kept.
const COD = {
  walk: 4.57, sprint: 7.01, tac: 8.38, crouch: 2.44,
  hStand: 1.78, hCrouch: 1.12, eyeStand: 1.66, eyeCrouch: 1.02,
  acc: 92, decel: 52, stop: 30, airScale: 0.25, airCap: 3.4, terminal: 55,
  g: 20.6, jump: Math.sqrt(2 * 20.6 * 0.6), apex: 0.6,
  coyote: 0.09, jumpBuf: 0.13, jumpCd: 0.28,
  strafe: 0.92, back: 0.8, fwdDot: 0.55, sprintIn: 0.45, sprintDelay: 0.05,
  tacTap: 0.32, tacMax: 6.0, tacRecover: 1.6,
  stanceCrouch: 0.062, stanceStand: 0.072, // tau (63%)
  hz: 120, // fixed physics rate
  rot: 28, aimRot: 40, dead: 0.2, rim: 0.95,
  touchSens: 0.0095, mouseSens: 0.0024,
  spring: 0.09, springUp: 0.11, springDown: 0.055,
  fovSprint: 1.055, fovTac: 1.1, fovMoveTau: 0.13,
  landMin: 2.2, landFull: 12.5, landDip: 0.16,
};
const TPC = COD;
// ── Leo walk feel (ar2026111107) — what the owner liked in the reference walk demo, re-implemented for the Armory ──
//   • movement: analog stick (push further = faster, stick rim / Shift = run), accel 42 m/s², friction 34 m/s²,
//     velocity re-aims toward the stick at 10/s (no skating), air control 0.28
//   • turning: the body turns smoothly toward where it travels (exp. rate 12/s, only while moving — no snaps, no 180 pops);
//     armed = faces the aim (shooter), legs lead toward the travel direction
//   • camera: rigid third-person follow (no lag/float), pivot at 86 % of height, 0.32 m right shoulder, 3.4 m back,
//     look slightly down; walls pull it in instantly, it eases back out at 4/s; touch look 0.0055 rad/px
//   • body: real walk / jog / sprint / idle / crouch / jump clips, phase-locked to ground speed; bank into turns, lean on
//     accel, head leads the turn (critically-damped springs)
// ar20261118 — re-checked against Leo's current build (walk.html, Nov 18): same control laws; ported here too:
//   • speeds are analog like Leo's (stick push = speed, rim / Shift = run), but set to where the humanoid clips plant their
//     feet: full stick = 1.6 m/s brisk walk, run = 4.6 m/s (the run clip's own stride pace). Leo's 2.25 / 12 m/s are a
//     cat's trot and dash; on a human walk cycle 2.25 m/s needs ~4 steps/s (scurrying) and 12 m/s is ~3× the run clip.
//   • jump = Leo's: gravity 22, take-off 7·√2 m/s, hold for height (released after 0.09 s → vertical speed × 0.55),
//     coyote 0.12 s, buffer 0.15 s
//   • gait blend speed = critically damped spring, blendSeconds 0.2 (ω = 4 / 0.2, 1.3× slower when slowing down)
//   • turning body layer (Leo's turning step): yaw rate filtered 5/s (body) / 12/s (head); bank = rate·speed·0.018,
//     hip twist 0.045·rate, chest 0.075·rate, head leads 0.2·rate (±0.65), all faded in over 0–2 m/s
//   • crouch / stand = linear 0.35 s stance blend, smoothstepped (no pop), camera pivot follows the same blend
//   • landing: compression 1.44 × with 0.63 s recovery; take-off crouch 0.16 s (visual only, the jump fires at once)
const LEO = {
  // [ar202611191300] mocap gait: speeds sit near the captured people's own pace on the AoA legs (walk clip 1.04 m/s, jog
  // 2.4, run 2.9), so the cadence stays human (≤ ~1.2× the capture) instead of a sped-up film
  walk: 1.3, jog: 2.5, run: 3.4, crouch: 0.85,   // m/s (walk = full stick, run = rim / Shift)
  gWalkEnd: 1.35, gJogFull: 2.4, gSprintIn: 2.6, gSprintFull: 3.2,   // gait clip blend bands (stride-planted pace: walk clip ≤ 1.6, run clip ≈ 4.5 m/s)
  g: 22, jumpV: 7 * Math.SQRT2, coyote: 0.12, buffer: 0.15, minJump: 0.09, cut: 0.55,
  blendSeconds: 0.2, stanceDur: 0.35, landDepth: 1.44, landRecover: 0.63, takeoffDur: 0.16,
  accel: 42, friction: 34, turnGrip: 10, airControl: 0.28, airDrag: 2,
  face: 12, faceMin: 0.15, legLead: 10,
  rim: 0.92, stickDead: 0.08, stickFull: 0.8,
  camDist: 3.4, camShoulder: 0.32, camPivot: 0.86 * 1.78, camPitch: -0.18, camBack: 4, camClear: 0.22,
  touchLook: 0.0055, mouseLook: 0.0022, fovTouch: 70, fovDesk: 62,
};
// critically-damped-ish spring (stiffness k, damping c) on LOCO[key]
function spring(o, key, tgt, k, c, dt) { const v = key + 'V'; o[v] = (o[v] || 0) + (k * (tgt - (o[key] || 0)) - c * (o[v] || 0)) * dt; o[key] = (o[key] || 0) + o[v] * dt; }
// gait blend weights from ground speed (m/s) and crouch (0..1)
function gaitW(sp, cr) {
  const mv = sm(sp / 0.5), j = sm((sp - LEO.gWalkEnd) / (LEO.gJogFull - LEO.gWalkEnd)), r = sm((sp - LEO.gSprintIn) / (LEO.gSprintFull - LEO.gSprintIn)), st = 1 - cr;
  return { mv, idle: st * (1 - mv), walk: st * mv * (1 - j), jog: st * mv * j * (1 - r), sprint: st * mv * j * r, cidle: cr * (1 - mv), cwalk: cr * mv };
}
const GAIT = [['walk', 'Walk_Loop'], ['jog', 'Jog_Fwd_Loop'], ['sprint', 'Sprint_Loop'], ['cwalk', 'Crouch_Fwd_Loop']];
/** CoD springs.approach — exponential with real time-constant tau (63 % time). */
function approach(cur, tgt, tau, dt) { return tau <= 1e-6 ? tgt : tgt + (cur - tgt) * Math.exp(-dt / tau); }
function smoothDamp(cur, tgt, vel, i, T, dt) {
  const om = 2 / Math.max(1e-4, T), x = om * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const ch = cur - tgt, tmp = (vel[i] + om * ch) * dt; vel[i] = (vel[i] - om * tmp) * e;
  let o = tgt + (ch + tmp) * e; if ((tgt - cur > 0) === (o > tgt)) { o = tgt; vel[i] = 0; } return o;
}

// ───────────────────────── locomotion pose (procedural, registered as a hidden POSES entry) ─────────────────────────
export const LOCO = { cyc: 0, spd: 0, idleT: 0, airT: 0, jumpT: 9, landT: 9, legYaw: 0, dir: 1, bank: 0, lean: 0, headTurn: 0, rig: null, phase: 0, amp: 0, run: 0, crouch: 0, air: 0, land: 0, armed: 0, sprint: 0, pitch: 0, kick: 0, turn: 0, cannon: 0, tuck: 0, fz: 1, fx: 0 };
// COD-Mobile-ish procedural gait: camera-relative travel (fz/fx), linear stance foot, blended crouch, air tuck.
const LATCAL = 0.82;
const TAU = Math.PI * 2, STRIDE = (R) => 0.48 + 0.34 * R, FOOTK = (Cr) => 0.70 - 0.42 * Cr, LATK = 0.52;
const DIRA = (L) => 1 / Math.max(1, Math.hypot(L.fz, L.fx / LATK));
const rx = (v, a) => [v[0], v[1] * Math.cos(a) + v[2] * Math.sin(a), v[2] * Math.cos(a) - v[1] * Math.sin(a)];
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const LEGGEO = new WeakMap();
// leg bone lengths + rest hip→ankle drop from the live rig (skins differ); pose is at rest when apply() runs
function legGeo(P) {
  let g = LEGGEO.get(P.b.thigh_l); if (g) return g;
  const T = P.pos('thigh_l'), K = P.pos('calf_l'), F = P.pos('foot_l');
  g = { t: T.distanceTo(K), c: K.distanceTo(F), h0: T.y - F.y }; if (!(g.t > 0.05 && g.c > 0.05)) g = { t: 0.378, c: 0.381, h0: 0.757 };
  LEGGEO.set(P.b.thigh_l, g); return g;
}
function locoApply(P, t) {
  const R = debug.proc ? null : rigFor(P);
  LOCO.rig = R;
  if (R) return clipLoco(P, R, t);
  return procLoco(P, t);
}
const ARMRE = /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)\w*_[lr]$/;
let ARMB = null; const ARMQ = [];
function armSnap(P) { if (!ARMB || ARMB.P !== P) { ARMB = Object.keys(P.b).filter((k) => ARMRE.test(k)).map((k) => P.b[k]); ARMB.P = P; } ARMB.forEach((b, i) => (ARMQ[i] ||= new THREE.Quaternion()).copy(b.quaternion)); }
function armBlend(w) { if (w >= 0.999) return; ARMB.forEach((b, i) => b.quaternion.copy(ARMQ[i].slerp(b.quaternion, w))); }
function clipLoco(P, R, t) {
  const L = LOCO, cr = L.crouch, air = L.air, W = gaitW(L.aSp ?? L.spd, cr), gw = 1 - air, C = R.clips;
  const lu = (n) => L.cyc * L.dir + (C[n]?.off || 0);
  const lay = [
    ['Idle_Loop', L.idleT / (C.Idle_Loop?.dur || 1), gw * W.idle, 0],
    ['Crouch_Idle_Loop', L.idleT / (C.Crouch_Idle_Loop?.dur || 1), gw * W.cidle, 0],
  ];
  for (const [k, n] of GAIT) lay.push([n, lu(n), gw * W[k], 0]);
  if (air > 0.005) {   // take-off: Jump_Start from its lift-off frame, then the air loop
    const js = C.Jump_Start, s = L.jumpT < 0.6 ? 1 - sm((L.jumpT - 0.18) / 0.3) : 0;
    if (js) lay.push(['Jump_Start', js.takeoff + L.jumpT / js.dur, air * s, 1]);
    lay.push(['Jump_Loop', L.airT / (C.Jump_Loop?.dur || 1), air * (1 - s), 1]);
  }
  const lw = L.landT < LEO.landRecover ? (1 - sm((L.landT - 0.1) / (LEO.landRecover - 0.1))) * gw * (1 - 0.6 * W.mv) * Math.min(0.9, 0.6 * LEO.landDepth) * (L.landK ?? 1) : 0;
  if (lw > 0.005 && C.Jump_Land) lay.push(['Jump_Land', (C.Jump_Land.contact || 0) + L.landT * 1.5 / C.Jump_Land.dur, lw, 0]);
  const res = applyClips(R, lay);
  P.lift = res ? res.lift : 0;
  const aim = L.armed * (1 - L.sprint);
  if (Math.abs(L.legYaw) > 1e-3) { P.pelvis([0, 1, 0], L.legYaw / DEG); P.spine([0, 1, 0], -L.legYaw / DEG * 0.9); }
  P.pelvis([0, 0, 1], -L.bank / DEG * 0.35); P.spine([0, 0, 1], -L.bank / DEG * 0.65);
  if (L.hipTurn || L.chestTurn) { P.pelvis([0, 1, 0], (L.hipTurn || 0) / DEG); P.spine([0, 1, 0], (L.chestTurn || 0) / DEG); }
  // posture (ar202611181900): the clips' own hunch is removed at bake (armory_loco DEMEAN), so the torso is carried upright at
  // the AoA rest pose; idle and walk add no lean, the jog / run gets a small straight-backed forward lean (~5°)
  const runLean = 0;   // [ar202611191300] the mocap runners carry their own lean
  P.spine([1, 0, 0], L.lean / DEG + cr * 4 * aim + runLean);
  P.head([1, 0, 0], -(cr * 4 * aim + 0.7 * runLean));   // eyes stay on the aim line / ahead (no chin-down from the added lean)
  P.head([0, 1, 0], L.headTurn / DEG);
  if (aim > 0.01) { P.chest([1, 0, 0], -L.pitch * 24 * aim); P.head([1, 0, 0], -L.pitch * 18 * aim); }
  // weapon arms over the clip (aim pose / cannon carry), blended in by the aim / armed weight
  if (aim > 0.02) { armSnap(P); procArms(P, 1, true); armBlend(aim); }
  else if (L.armed > 0.02) { armSnap(P); procArms(P, 0, true); armBlend(L.armed); }
  footLock(P, t);
}
// [ar202611181900] stance plant-lock: the baked clips only match ground speed on average over a stance (the jog's stance
// sweep is not linear and gait blends mix two timings), so a foot on the floor drifted ~1 m/s. Now, while a foot is on the
// floor (toe or heel ≤ 4 cm) on the ground and moving, its toe is pinned where it touched down: a 2-bone leg IK (knee kept
// in its own bend plane, foot keeps the clip's orientation and height) carries the clip foot to the pin. It lets go when
// the clip lifts the foot, the pin is out of reach / > 30 cm off, or the body leaves the ground; the correction then
// fades out in 0.1 s while the foot is in the air (no pop at touch-down or lift-off).
const FL = { l: { on: false, px: 0, pz: 0, dx: 0, dz: 0, dy: 0, cx: NaN, cz: 0 }, r: { on: false, px: 0, pz: 0, dx: 0, dz: 0, dy: 0, cx: NaN, cz: 0 }, t: -1 };
const _fa = new THREE.Vector3(), _fb = new THREE.Vector3(), _fh = new THREE.Vector3(), _fk = new THREE.Vector3(), _ft = new THREE.Vector3(), _fq = new THREE.Quaternion(), _fq2 = new THREE.Quaternion();
const FL_ON = 0.04, FL_OFF = 0.045, FL_MAX = 0.22, FL_CLEAR = 0.052, FL_REL = 1 / 0.07, FL_LIFT = 1 / 0.025;
function footLock(P, t) {
  const dt = FL.t >= 0 && t > FL.t ? Math.min(0.1, t - FL.t) : 0; FL.t = t;
  const pl = BUILT?.player, body = A.state.body; if (!pl || !body?.scene?.parent) return;
  // the pose is solved with the stage wherever it currently sits: work in that frame and carry the pins in world space
  // via the offset to the player position (G.pos)
  const stg = body.scene.parent; stg.position.y = P.lift; stg.updateWorldMatrix(true, false);
  const o = _fh.setFromMatrixPosition(stg.matrixWorld), ox = G.pos.x - o.x, oz = G.pos.z - o.z, floor = o.y - P.lift;
  const spd = LOCO.spd, moving = (LOCO.aSp ?? spd) > 0.25 && spd > 0.15, okG = G.ground && LOCO.air < 0.05 && !G.emote && G.phase === 'play' && !debug.noFootLock;
  for (const s of ['l', 'r']) {
    const st = FL[s], th = P.b[`thigh_${s}`], ca = P.b[`calf_${s}`], ft = P.b[`foot_${s}`], ba = P.b[`ball_${s}`] || ft; if (!th || !ca || !ft) continue;
    P.pos(ba.name, _fb); P.pos(ft.name, _fa);
    const low = Math.min(_fb.y, _fa.y) - floor; _fb.x += ox; _fb.z += oz;   // toe in world xz
    const vC = dt > 0 && st.cx === st.cx ? Math.hypot(_fb.x - st.cx, _fb.z - st.cz) / dt : 0; st.cx = _fb.x; st.cz = _fb.z;   // clip toe speed over the ground
    const live = okG && moving;
    if (!live) st.on = false;
    else if (st.on) { if (low > FL_OFF || Math.hypot(_fb.x - st.px, _fb.z - st.pz) > FL_MAX) st.on = false; }
    else if (low < FL_ON && vC < 0.45 * spd + 0.3) { st.on = true; st.px = _fb.x + st.dx; st.pz = _fb.z + st.dz; if (Math.hypot(st.dx, st.dz) > FL_MAX) { st.px = _fb.x; st.pz = _fb.z; } }
    // wanted correction of the clip toe: pinned → back to the pin; swinging but skimming the floor → up to FL_CLEAR
    // [ar202611190900] off the pin the correction eases out on a critically damped spring that starts with the velocity it
    // had (was an exponential cut: up to 2.5 cm of leg snap in one frame at toe-off); the swing clearance rides one too
    let dx, dz, dy;
    if (st.on) { dx = st.px - _fb.x; dz = st.pz - _fb.z; dy = 0; if (dt > 0) { st.vx = (dx - st.dx) / dt; st.vz = (dz - st.dz) / dt; st.vy = -st.dy / dt; } }
    else if (dt > 0) {
      const cd = (x, v, T, w) => { const e = Math.exp(-w * dt), y = x - T, q = (v + w * y) * dt; return [T + (y + q) * e, (v - w * q) * e]; };
      [dx, st.vx] = cd(st.dx, st.vx || 0, 0, FL_REL); [dz, st.vz] = cd(st.dz, st.vz || 0, 0, FL_REL);
      [dy, st.vy] = cd(st.dy, st.vy || 0, live && low < FL_CLEAR ? FL_CLEAR - low : 0, FL_LIFT);
      if (low + dy < 0) { dy = -low; st.vy = Math.max(0, st.vy); }   // never through the floor
    } else { dx = st.dx; dz = st.dz; dy = st.dy; }
    st.dx = dx; st.dz = dz; st.dy = dy;
    if (Math.hypot(dx, dz, dy) < 1e-4) continue;
    // 2-bone IK: ankle → ankle + (dx, dy, dz)
    P.pos(th.name, _fh); P.pos(ca.name, _fk); _ft.set(_fa.x + dx, _fa.y + dy, _fa.z + dz);
    const a = _fk.distanceTo(_fh), bl = _fa.distanceTo(_fk), HT = _ft.clone().sub(_fh), cl = Math.min(HT.length(), (a + bl) * 0.995), dir = HT.normalize();
    if (cl < 1e-3) continue;
    _ft.copy(_fh).addScaledVector(dir, cl);
    const bend = _fk.clone().sub(_fh); bend.addScaledVector(dir, -bend.dot(dir)); if (bend.lengthSq() < 1e-8) bend.copy(P.w(0, 0, 1)).addScaledVector(dir, -P.w(0, 0, 1).dot(dir)); bend.normalize();
    const cosA = Math.max(-1, Math.min(1, (a * a + cl * cl - bl * bl) / (2 * a * cl))), An = Math.acos(cosA);
    const K2 = _fh.clone().addScaledVector(dir, a * Math.cos(An)).addScaledVector(bend, a * Math.sin(An));
    ft.getWorldQuaternion(_fq);                                   // foot keeps its world orientation
    P.worldRotate(th.name, _fq2.setFromUnitVectors(_fk.clone().sub(_fh).normalize(), K2.sub(_fh).normalize()));
    P.pos(ca.name, _fk); P.pos(ft.name, _fa);
    P.worldRotate(ca.name, _fq2.setFromUnitVectors(_fa.clone().sub(_fk).normalize(), _ft.clone().sub(_fk).normalize()));
    ca.getWorldQuaternion(_fq2); ft.quaternion.copy(_fq2.invert().multiply(_fq)); ft.updateMatrixWorld(true);
  }
}
function procLoco(P, t) {
  const L = LOCO, Am = L.amp, R = L.run, Cr = L.crouch, air = L.air, ph = L.phase;
  const move = Am * (1 - air * 0.85);                       // stride weight (idle→run); killed in air
  const aim = L.armed * (1 - L.sprint);
  const br = Math.sin(t * 1.65) * (1 - move) * (1 - Cr * 0.5) * (1 - air);
  // torso: run lean, deep crouch fold, aim pitch, air hunch — COD-readable silhouettes
  P.spine([1, 0, 0], 1.8 + br * 0.9 + move * 6 + R * 14 + Cr * 30 + air * 10 + (L.land || 0) * 12);
  P.pelvis([0, 1, 0], Math.sin(ph) * 6.5 * move);
  P.chest([0, 1, 0], -Math.sin(ph) * 7.5 * move * (1 - aim * 0.75));
  P.chest([1, 0, 0], -L.pitch * 24 * aim - Cr * 10 - air * 8);
  P.head([1, 0, 0], 2 - L.pitch * 18 - R * 5 + Cr * 6 - air * 4);
  P.head([0, 1, 0], L.turn * 10);
  // legs (ar202611110745): foot-trajectory gait + 2-bone IK instead of thigh/shin angle sweeps ("legs like sticks").
  // Per leg: stance (foot planted, sweeps back at ground speed) → toe-off (heel lifts, toes stay down) → swing (knee
  // folds, heel kicks up, foot arcs forward) → heel strike (toes up). Hips ride the stance leg (weighted bob, knee
  // compression mid-stance); running gets a short stance + flight phase; landing/crouch lower the hips and the IK folds
  // the knees. Matches the TPC demo look: bent-knee swing, heel lift, asymmetric stance/swing, compressed landings.
  const lp = legGeo(P), Lt = lp.t, Lc = lp.c, Ls = Lt + Lc, H0 = lp.h0, sc = Ls / 0.759;
  const sw = STRIDE(R) * DIRA(L) * (1 + Cr * 0.35);
  const mv = Am * (1 - air);
  const cAmp = FOOTK(Cr) * sw * Am;                          // planted-foot half sweep (m) — same A the phase clock uses
  const beta = clamp(lerp(0.5, 0.42, Math.min(1, Am)) - 0.11 * R + 0.08 * Cr, 0.3, 0.5);   // stance fraction (flight when <0.5)
  const cz = 2 * beta * cAmp * L.fz, cxw = -2 * beta * cAmp * L.fx;                 // contact half-length (fwd, lateral world)
  const hs = (13 - 7 * R) * L.fz * mv, to = (26 + 20 * R) * mv * (0.35 + 0.65 * Math.max(0, L.fz)) * (1 - 0.6 * Cr);
  const swH = (0.11 + 0.17 * R) * sc * Math.min(1, Am * 1.6) * (1 - 0.5 * Cr);        // swing clearance / heel kick
  const rb = 0.993 - 0.035 * R, ld = (0.02 + 0.035 * R) * mv;                          // stance reach (knee softness), load dip
  const ox0 = (0.045 + 0.03 * Cr) * sc, shw = Math.max(0, Math.abs(cxw) - 0.08 * sc);
  const fPitch = (st, q) => st
    ? (q < 0.16 ? -hs * (1 - sm(q / 0.16)) : q < 0.55 ? 0 : to * sm((q - 0.55) / 0.45))
    : (q < 0.35 ? to * (1 - 0.6 * sm(q / 0.35)) : lerp(to * 0.4, -hs * 0.9, sm((q - 0.35) / 0.55)));
  const rise = (F) => (F > 0 ? 0.075 * sc * Math.sin(F * DEG) : 0.035 * sc * Math.sin(-F * DEG));
  const gait = (p, side) => {
    const u = ((p % TAU) + TAU) % TAU, f = ((((u - (Math.PI - beta * Math.PI)) % TAU) + TAU) % TAU) / TAU;
    const st = f < beta, q = st ? f / beta : (f - beta) / (1 - beta);
    const sn = st ? 1 - 2 * q : -1 + 2 * sm(q);
    const F = fPitch(st, q), out = ox0 + shw;
    const xw = side * out + cxw * sn;                           // world (+x = alien's left), hip-relative
    const lift = st ? rise(F) : swH * Math.pow(Math.sin(Math.PI * Math.pow(q, 0.72)), 1.2) + rise(F) * (1 - q);
    const r = Ls * (st ? rb - ld * Math.sin(Math.PI * q) : rb);
    return { st, q, f, sn, F, xw, z: cz * sn, lift, r, toe: st ? Math.max(0, F) * 0.85 : Math.max(0, F) * 0.85 * (1 - sm(q / 0.4)) };
  };
  const gl = gait(ph, 1), gr = gait(ph + Math.PI, -1);
  const hOf = (g) => Math.sqrt(Math.max(0.04 * Ls * Ls, g.r * g.r - g.xw * g.xw * 0.25 - g.z * g.z)) + g.lift;
  let Hh;
  if (gl.st || gr.st) Hh = Math.min(gl.st ? hOf(gl) : 9, gr.st ? hOf(gr) : 9);
  else {                                                         // flight: carry between toe-off and the next contact + hop
    const a = gl.f < gr.f ? gl : gr, t = clamp((a.f - beta) / Math.max(1e-3, 0.5 - beta), 0, 1);
    const ends = (q) => { const F = fPitch(true, q), sn = 1 - 2 * q, rr = Ls * rb; return Math.sqrt(Math.max(0.04 * Ls * Ls, rr * rr - (cz * sn) ** 2)) + rise(F); };
    Hh = lerp(ends(1), ends(0), t) + 0.03 * sc * R * Math.sin(Math.PI * t);
  }
  Hh -= Cr * 0.30 * sc + (L.land || 0) * 0.11 * sc * (1 - air);
  // air: tucked knees (lead knee high, trail leg hangs), knees spread a touch — TPC jump tuck
  if (air < 0.05) L.lead = Math.sin(ph) >= 0 ? 1 : -1;
  const tuck = (lead) => [(0.10 + 0.03 * lead) * sc, -(0.56 - 0.12 * lead) * sc, (-0.06 + 0.23 * lead) * sc];
  const lk = Am > 0.25 ? (L.lead || 1) : 0;
  const solve = (side, g, tk) => {
    let x = g.xw, y = -Hh + g.lift, z = g.z;
    if (air > 0.01) { const tl = tk; x = lerp(x, side * tl[0], air); y = lerp(y, tl[1], air); z = lerp(z, tl[2], air); }
    let D = Math.hypot(x, y, z); const dx = x / D, dy = y / D, dz = z / D; D = clamp(D, 0.12 * Ls, Ls * 0.9995);
    const ca = clamp((Lt * Lt + D * D - Lc * Lc) / (2 * Lt * D), -1, 1), sa = Math.sqrt(1 - ca * ca);
    let nx = -dz * dx, ny = -dz * dy, nz = 1 - dz * dz; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;   // knee bends toward +fwd
    const kx = Lt * (ca * dx + sa * nx), ky = Lt * (ca * dy + sa * ny), kz = Lt * (ca * dz + sa * nz);
    const fx = dx * D - kx, fy = dy * D - ky, fz = dz * D - kz;
    const s = side > 0 ? 'l' : 'r';
    P.leg(s, [side * kx, ky, kz], [side * fx, fy, fz]);
    const Fp = lerp(g.F, 22, air);                              // air: toes point down
    P.rot(`foot_${s}`, [1, 0, 0], Fp + Math.atan2(fz, -fy) / DEG);
    if (g.toe * (1 - air) > 0.5) P.rot(`ball_${s}`, [1, 0, 0], -g.toe * (1 - air));
  };
  solve(1, gl, tuck(lk === 1 ? 1 : lk === 0 ? 0.5 : 0));
  solve(-1, gr, tuck(lk === -1 ? 1 : lk === 0 ? 0.5 : 0));
  P.lift = lerp(Hh - H0, 0.0, air);
  P.pelvis([1, 0, 0], R * 5 * mv + (L.land || 0) * 6);
  const swing = 0.4 * move * (1 + 0.7 * R);
  procArms(P, aim, false, -swing * Math.sin(ph), swing * Math.sin(ph), R);
}
// weapon / free arms. clip=true: free arms belong to the clip (left untouched), aimV is the full aim pose (blended outside)
function procArms(P, aim, clip = false, zl = 0, zr = 0, R = 0) {
  const L = LOCO, air = clip ? 0 : L.air;
  const freeArm = (side, z) => {   // walk: relaxed elbow; sprint: ~90° pumping elbow; air: arms out for balance (TPC tuck)
    const u = mix3([0.17, -1, z], [0.62, -0.62, 0.22], air), lo = mix3([0.1, -1, 0.22 + z], [0.05, -0.15, 1 + z * 0.4], R * 0.85);
    P.arm(side, u, mix3(lo, [0.8, -0.25, 0.45], air)); };
  if (aim > 0.02) {
    const p = L.pitch + L.kick * 0.22;
    const ru = rx([-0.14, -0.32, 0.94], p), rl = rx([-0.3, 0.04, 0.95], p), rh = rx([-0.12, 0.02, 1], p);
    const lu = rx([-0.36, -0.38, 0.86], p), ll = rx([-0.68, 0.08, 0.72], p);
    if (L.cannon > 0.5) {
      const cu = rx(debug.aimCU || [0.32, -0.4, 0.85], p), cla = rx(debug.aimCL || [0.04, 0.02, 1], p);
      const tk = L.tuck || 0, gu = mix3([0.2, -0.98, 0.04 + zl * 0.6], [0.1, -1, -0.16], tk), gl = mix3([0.14, -0.94, 0.34 + zl * 0.3], [0.06, -1, -0.12], tk);
      P.arm('r', mix3([0.17, -1, zr], cu, aim), mix3([0.1, -1, 0.22 + zr], cla, aim), cla);
      P.arm('l', mix3([0.17, -1, zl], gu, aim), mix3([0.1, -1, 0.22 + zl], gl, aim)); if (tk > 0.5) P.relaxed('l'); else P.fist('l', 60 * (1 - tk * 2));
    } else {
      if (aim > 0.98) { P.arm('r', ru, rl, rh); P.arm('l', lu, ll, rx([-0.6, 0.1, 0.8], p)); }
      else { P.arm('r', mix3([0.17, -1, zr], ru, aim), mix3([0.1, -1, 0.22 + zr], rl, aim), rh); P.arm('l', mix3([0.17, -1, zl], lu, aim), mix3([0.1, -1, 0.22 + zl], ll, aim)); }
      P.fist('r', 72); P.fist('l', 55);
    }
  } else if (L.armed > 0.5 || clip) {
    if (L.cannon > 0.5) P.arm('r', [0.14, -0.95, 0.22 + zr * 0.3], [-0.12, -0.55, 0.83], [-0.12, -0.55, 0.83]);
    else { P.arm('r', [0.12, -0.92, 0.32 + zr * 0.3], [-0.2, -0.35, 0.92], [-0.1, -0.3, 1]); P.fist('r', 72); }
    if (!clip) { freeArm('l', zl); P.fist('l', 40 + 40 * R); }
  } else if (!clip) { freeArm('l', zl); freeArm('r', zr); if (R > 0.3) { P.fist('l', 60 * R); P.fist('r', 60 * R); } else { P.relaxed('l'); P.relaxed('r'); } }
}
if (!POSES.some((p) => p.id === 'ar-loco')) POSES.push({ id: 'ar-loco', name: 'Armory', hidden: true, animated: true, apply: locoApply });

// ───────────────────────── canvas textures ─────────────────────────
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function tex(c, rep = false) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
function concrete(base, seams, s0) {
  seed = s0; const [c, x] = cvs(512, 512); x.fillStyle = base; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { const v = rnd(); x.fillStyle = `rgba(${v > 0.5 ? '255,255,255' : '0,0,0'},${0.02 + rnd() * 0.05})`; const s = 1 + rnd() * 3; x.fillRect(rnd() * 512, rnd() * 512, s, s); }
  for (let i = 0; i < 26; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 60 + rnd() * 90); const d = rnd() > 0.5; g.addColorStop(0, `rgba(${d ? '0,0,0' : '255,255,255'},${0.05 + rnd() * 0.05})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.save(); x.translate(rnd() * 512, rnd() * 512); x.fillStyle = g; x.fillRect(-160, -160, 320, 320); x.restore(); }
  x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 1;
  for (let i = 0; i < 5; i++) { x.beginPath(); let px = rnd() * 512, py = rnd() * 512; x.moveTo(px, py); for (let k = 0; k < 7; k++) { px += (rnd() - 0.5) * 40; py += (rnd() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); }
  if (seams) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, 0, 512, 3); x.fillRect(0, 0, 3, 512); x.fillStyle = 'rgba(255,255,255,0.05)'; x.fillRect(0, 3, 512, 2); x.fillRect(3, 0, 2, 512);
    x.fillStyle = 'rgba(0,0,0,0.3)'; for (const [a, b] of [[40, 40], [472, 40], [40, 472], [472, 472]]) { x.beginPath(); x.arc(a, b, 5, 0, 7); x.fill(); } }
  return tex(c, true);
}
function hazardTex() {
  const [c, x] = cvs(128, 128); x.fillStyle = '#e2ad16'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#111214';
  for (let k = -2; k < 4; k++) { x.beginPath(); x.moveTo(k * 64, 0); x.lineTo(k * 64 + 32, 0); x.lineTo(k * 64 + 32 + 128, 128); x.lineTo(k * 64 + 128, 128); x.closePath(); x.fill(); }
  seed = 5; x.globalAlpha = 0.18; for (let i = 0; i < 400; i++) { x.fillStyle = rnd() > 0.5 ? '#000' : '#fff'; x.fillRect(rnd() * 128, rnd() * 128, 2, 2); }
  return tex(c, true);
}
const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
// bundled OFL fonts (assets/fonts): registered through the FontFace API so the canvas decals never draw with a fallback face
const FONTS = [['Barlow Condensed', 'BarlowCondensed-Bold', '700'], ['Barlow Condensed', 'BarlowCondensed-SemiBold', '600'], ['IBM Plex Mono', 'IBMPlexMono-Medium', '500']];
function fontsReady() {
  return Promise.all(FONTS.map(([fam, file, weight]) => { const f = new FontFace(fam, `url(assets/fonts/${file}.woff2)`, { weight }); document.fonts.add(f); return f.load().catch((e) => console.warn('[armory] font', file, e)); }));
}
function tri(x, cx, cy, s, fill, mark) { x.beginPath(); x.moveTo(cx, cy - s); x.lineTo(cx + s * 1.1, cy + s * 0.85); x.lineTo(cx - s * 1.1, cy + s * 0.85); x.closePath(); x.fillStyle = fill; x.fill();
  x.fillStyle = mark; x.fillRect(cx - s * 0.09, cy - s * 0.42, s * 0.18, s * 0.72); x.fillRect(cx - s * 0.09, cy + s * 0.42, s * 0.18, s * 0.18); }
const LOGO_AR = 390.64 / 995.34;
// decal atlas (2048×1024): UV rects in px
const AT = { logo: [0, 0, 1024, 402], poster: [1024, 0, 512, 768], sign: [0, 410, 1024, 220], range: [0, 640, 1024, 150], warn: [1536, 0, 256, 256], pad: [1536, 512, 512, 512], exit: [1792, 0, 256, 128], num: [0, 800, 1024, 224], target: [1536, 256, 256, 256] };
async function decalAtlas(logo, mascot) {
  const [c, x] = cvs(2048, 1024);
  // UFO Logo 2.0 (white, tinted per decal via vertex colour)
  if (logo) x.drawImage(logo, 8, 8, 1008, 1008 * LOGO_AR);
  // poster: paper + mascot + type
  { const [px, py, pw, ph] = AT.poster; x.fillStyle = '#d8e2df'; x.fillRect(px, py, pw, ph); x.fillStyle = C.teal; x.fillRect(px, py, pw, 70); x.fillRect(px, py + ph - 120, pw, 120);
    x.fillStyle = '#d8e2df'; x.font = '700 50px "Barlow Condensed"'; x.textAlign = 'center'; x.fillText('ALIEN ON APE', px + pw / 2, py + 52);
    if (mascot) x.drawImage(mascot, px + pw / 2 - 165, py + 92, 330, 330 * 615 / 377);
    x.fillStyle = '#d8e2df'; x.font = '700 64px "Barlow Condensed"'; x.fillText('STAY ARMED', px + pw / 2, py + ph - 52); x.font = '500 22px "IBM Plex Mono"'; x.fillText('AOA STUDIO · ARMORY DIVISION', px + pw / 2, py + ph - 18);
    x.strokeStyle = '#0b1214'; x.lineWidth = 10; x.strokeRect(px + 5, py + 5, pw - 10, ph - 10); }
  // armory sign
  { const [sx, sy, sw, sh] = AT.sign; x.fillStyle = '#0b1012'; x.fillRect(sx, sy, sw, sh); x.strokeStyle = C.tealL; x.lineWidth = 6; x.strokeRect(sx + 6, sy + 6, sw - 12, sh - 12);
    if (logo) x.drawImage(logo, sx + 30, sy + 40, 360, 360 * LOGO_AR);
    x.fillStyle = '#eaf6f3'; x.font = '700 150px "Barlow Condensed"'; x.textAlign = 'left'; x.fillText('ARMORY', sx + 420, sy + 160); x.fillStyle = C.tealL; x.font = '500 26px "IBM Plex Mono"'; x.fillText('AOA STUDIO · SECTOR 07', sx + 426, sy + 198); }
  // range stencil
  { const [rx0, ry0, rw] = AT.range; x.fillStyle = '#f0f2f0'; x.font = '700 120px "Barlow Condensed"'; x.textAlign = 'center'; x.fillText('LIVE FIRE · RANGE 01', rx0 + rw / 2, ry0 + 118); }
  // warning sign
  { const [wx, wy, ww] = AT.warn; x.fillStyle = '#111'; x.fillRect(wx, wy, ww, ww); tri(x, wx + ww / 2, wy + 112, 82, C.red, '#111'); x.fillStyle = '#fff'; x.font = '700 40px "Barlow Condensed"'; x.textAlign = 'center'; x.fillText('AUTHORIZED ONLY', wx + ww / 2, wy + 236); }
  // exit sign
  { const [ex, ey, ew] = AT.exit; x.fillStyle = '#0f2a12'; x.fillRect(ex, ey, ew, 128); x.fillStyle = C.acc; x.font = '700 92px "Barlow Condensed"'; x.textAlign = 'center'; x.fillText('EXIT', ex + ew / 2, ey + 98); }
  // stencil numbers / crate text
  { const [nx, ny] = AT.num; x.fillStyle = '#fff'; x.font = '700 170px "Barlow Condensed"'; x.textAlign = 'left'; x.fillText('AOA-07', nx + 20, ny + 180); x.font = '500 34px "IBM Plex Mono"'; x.fillText('HANDLE WITH CARE', nx + 600, ny + 90); x.fillText('PROPERTY OF AOA', nx + 600, ny + 140); }
  // teleport pad ring (glow, additive)
  { const [qx, qy, qw] = AT.pad, cx = qx + qw / 2, cy = qy + qw / 2; x.save(); x.translate(cx, cy);
    for (const [r, w, a] of [[236, 10, 1], [212, 4, 0.7], [150, 3, 0.5], [110, 14, 0.25]]) { x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.lineWidth = w; x.strokeStyle = `rgba(255,255,255,${a})`; x.stroke(); }
    for (let i = 0; i < 24; i++) { x.rotate(Math.PI / 12); x.fillStyle = 'rgba(255,255,255,0.8)'; x.fillRect(222, -3, 22, 6); }
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 240); g.addColorStop(0, 'rgba(255,255,255,0.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 240, 0, 7); x.fill(); x.restore(); }
  // target face
  { const [tx, ty, tw] = AT.target, cx = tx + tw / 2, cy = ty + tw / 2; x.fillStyle = '#e9ecea'; x.fillRect(tx, ty, tw, tw);
    for (const [r, col] of [[120, '#0b1012'], [96, '#e9ecea'], [72, C.teal], [48, '#e9ecea'], [24, C.red]]) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = col; x.fill(); } }
  return tex(c);
}
// GLOBAL EMERGENCY ALERT screen (the teaser's look): redrawn ~12×/s for the ticker + LIVE blink
function alertScreen(logo) {
  const [c, x] = cvs(1024, 576), t = tex(c);
  const TICK = 'ALERT · UNIDENTIFIED SIGNAL OVER ALL REGIONS · REMAIN INDOORS · AWAIT FURTHER INSTRUCTIONS · AOA STUDIO ARMORY ONLINE · ';
  function draw(time) {
    x.fillStyle = '#050505'; x.fillRect(0, 0, 1024, 576);
    x.fillStyle = '#0e0e0e'; x.fillRect(0, 0, 1024, 48); x.fillStyle = '#d9d9d9'; x.font = '500 20px "IBM Plex Mono"'; x.textAlign = 'left'; x.fillText('EMERGENCY BROADCAST · ALL CHANNELS · ALL REGIONS', 24, 31);
    if (Math.floor(time * 1.6) % 2 === 0) { x.fillStyle = C.red; x.beginPath(); x.arc(920, 24, 8, 0, 7); x.fill(); } x.fillStyle = '#fff'; x.fillText('LIVE', 936, 31);
    const band = x.createLinearGradient(0, 70, 0, 200); band.addColorStop(0, '#d40f14'); band.addColorStop(1, '#a30a0e'); x.fillStyle = band; x.fillRect(0, 72, 1024, 128);
    tri(x, 64, 132, 30, '#fff', '#c00'); tri(x, 960, 132, 30, '#fff', '#c00');
    x.fillStyle = '#fff'; x.font = '700 78px "Barlow Condensed"'; x.textAlign = 'center'; x.fillText('GLOBAL EMERGENCY ALERT', 512, 161, 800);
    x.font = '700 46px "Barlow Condensed"'; x.fillStyle = '#f2f2f2'; x.fillText('THIS IS NOT A TEST', 512, 262);
    x.strokeStyle = '#fff'; x.lineWidth = 4; x.strokeRect(282, 286, 460, 70); x.font = '700 40px "Barlow Condensed"'; x.fillText('SEEK SHELTER IMMEDIATELY', 512, 334);
    x.font = '500 19px "IBM Plex Mono"'; x.fillStyle = '#bdbdbd';
    ['AN UNIDENTIFIED CRAFT HAS ENTERED ALL AIRSPACE.', 'STAY TUNED TO THIS CHANNEL FOR INSTRUCTIONS.', 'ARMORY ACCESS GRANTED TO VERIFIED ALIENS.'].forEach((s, i) => x.fillText(s, 512, 398 + i * 28));
    x.fillStyle = '#b70c10'; x.fillRect(0, 512, 1024, 64); x.fillStyle = '#fff'; x.fillRect(0, 512, 120, 64); x.fillStyle = '#b70c10'; x.font = '700 36px "Barlow Condensed"'; x.fillText('ALERT', 60, 556);
    x.save(); x.beginPath(); x.rect(120, 512, 904, 64); x.clip(); x.fillStyle = '#fff'; x.font = '500 24px "IBM Plex Mono"'; x.textAlign = 'left';
    const tw = x.measureText(TICK).width, off = (time * 90) % tw; x.fillText(TICK + TICK + TICK, 130 - off, 553); x.restore();
    if (logo) { x.globalAlpha = 0.55; x.drawImage(logo, 868, 420, 130, 130 * LOGO_AR); x.globalAlpha = 1; }
    x.fillStyle = 'rgba(0,0,0,0.22)'; for (let y = 0; y < 576; y += 3) x.fillRect(0, y, 1024, 1);   // scanlines
    const r = (time * 0.35) % 1; x.fillStyle = 'rgba(255,255,255,0.035)'; x.fillRect(0, r * 620 - 40, 1024, 40);
    t.needsUpdate = true;
  }
  return { tex: t, draw };
}

// ───────────────────────── merged static geometry ─────────────────────────
class Batch {
  constructor() { this.g = []; }
  push(geo, color, { ao = true, uv = null, aoH = 1.6 } = {}) {
    const p = geo.attributes.position, n = geo.attributes.normal, cl = new THREE.Color(color), col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const k = ao ? 0.42 + 0.58 * sm(p.getY(i) / aoH) : 1; col[i * 3] = cl.r * k; col[i * 3 + 1] = cl.g * k; col[i * 3 + 2] = cl.b * k; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (typeof uv === 'number') { const s = uv, u = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (ay > ax && ay > az) u.setXY(i, x / s, z / s); else if (ax > az) u.setXY(i, z / s, y / s); else u.setXY(i, x / s, y / s); } }
    this.g.push(geo); return geo;
  }
  box(w, h, d, x, y, z, color, o = {}) { const g = new THREE.BoxGeometry(w, h, d); if (o.ry) g.rotateY(o.ry); g.translate(x, y, z); return this.push(g, color, o); }
  cyl(r, h, x, y, z, color, o = {}) { const g = new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg || 12, 1, false); if (o.rx) g.rotateX(o.rx); g.translate(x, y, z); return this.push(g, color, o); }
  // atlas decal: rect name, size, centre, facing ('+x','-x','+z','-z','+y')
  decal(name, w, h, x, y, z, face, color = '#ffffff') {
    const g = new THREE.PlaneGeometry(w, h), [ax, ay, aw, ah] = AT[name], u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, (ax + u.getX(i) * aw) / 2048, 1 - (ay + (1 - u.getY(i)) * ah) / 1024);
    if (face === '+y') g.rotateX(-Math.PI / 2); else g.rotateY({ '+x': Math.PI / 2, '-x': -Math.PI / 2, '+z': 0, '-z': Math.PI }[face]);
    g.translate(x, y, z); return this.push(g, color, { ao: false });
  }
  mesh(mat) { if (!this.g.length) return null; const m = new THREE.Mesh(mergeGeometries(this.g, false), mat); m.matrixAutoUpdate = false; for (const g of this.g) g.dispose(); this.g = []; return m; }
}
// ray vs AABB (slab test) → entry t or Infinity
function rayBox(o, d, b, tMax = 1e9) {
  let t0 = 0, t1 = tMax;
  for (const [oa, da, lo, hi] of [[o.x, d.x, b[0], b[3]], [o.y, d.y, b[1], b[4]], [o.z, d.z, b[2], b[5]]]) {
    if (Math.abs(da) < 1e-9) { if (oa < lo || oa > hi) return Infinity; continue; }
    let a = (lo - oa) / da, c = (hi - oa) / da; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return Infinity;
  }
  return t0;
}

// ───────────────────────── gun (one loader: GLB when present, placeholder otherwise) ─────────────────────────
// Convention for any gun model: grip at the origin, barrel along +Z, up +Y, ~0.26 m long; userData.muzzle = local muzzle.
function placeholderGun(logo) {
  const b = new Batch(), g = new Batch(), M = '#262a30', D = '#15181c';
  b.box(0.05, 0.075, 0.27, 0, 0.055, 0.075, M, { ao: false });                // slide
  b.box(0.044, 0.05, 0.2, 0, 0.012, 0.06, D, { ao: false });                   // frame
  const grip = new THREE.BoxGeometry(0.042, 0.13, 0.055); grip.rotateX(-0.25); grip.translate(0, -0.045, -0.015); b.push(grip, D, { ao: false });
  b.cyl(0.014, 0.05, 0, 0.06, 0.232, '#0b0c0e', { rx: Math.PI / 2, ao: false, seg: 10 });   // barrel tip
  b.box(0.052, 0.02, 0.05, 0, 0.1, -0.035, C.teal, { ao: false });             // rear sight block (brand teal)
  b.box(0.012, 0.03, 0.05, 0, -0.012, 0.04, D, { ao: false });                  // trigger guard
  g.box(0.053, 0.01, 0.17, 0, 0.04, 0.08, C.acc, { ao: false });               // glow strip
  g.box(0.03, 0.03, 0.006, 0, 0.06, 0.262, '#bfffef', { ao: false });          // emitter
  const grp = new THREE.Group(); grp.name = 'aoa-gun-placeholder';
  const body = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.42 })); body.matrixAutoUpdate = true;
  const glow = g.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })); glow.matrixAutoUpdate = true;
  grp.add(body, glow);
  // UFO Logo 2.0 decal on both sides of the slide (our own SVG, never a generic saucer)
  if (logo) { const [c, x] = cvs(256, 102); x.drawImage(logo, 0, 1, 256, 100);
    const m = new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, color: C.tealL, depthWrite: false, toneMapped: false });
    for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.078, 0.031), m); p.position.set(0.0262 * s, 0.058, 0.1); p.rotation.y = s * Math.PI / 2; grp.add(p); } }
  grp.userData.muzzle = new THREE.Vector3(0, 0.06, 0.27);
  return grp;
}
let gunProto = null;
async function loadGun(logo) {
  if (gunProto) return gunProto;
  try {
    const head = await fetch(GUN_GLB, { method: 'HEAD' });
    if (head.ok && !/text\/html/.test(head.headers.get('content-type') || '')) {
      const g = await new GLTFLoader().loadAsync(GUN_GLB), root = g.scene, w = new THREE.Group(); w.add(root);
      // the AoA Blender export already follows the convention (barrel +Z, grip at the origin, ~0.26 m): keep it as authored.
      // Anything else is normalised: longest horizontal axis → +Z, 0.26 m long, grip (rear-low) at the origin.
      let bx = new THREE.Box3().setFromObject(root), sz = bx.getSize(new THREE.Vector3());
      const ok = sz.z >= sz.x && sz.z > 0.16 && sz.z < 0.4 && bx.containsPoint(new THREE.Vector3());
      if (!ok) {
        if (sz.x > sz.z) root.rotation.y = -Math.PI / 2;
        w.updateMatrixWorld(true); bx = new THREE.Box3().setFromObject(w); sz = bx.getSize(new THREE.Vector3());
        root.scale.multiplyScalar(0.26 / Math.max(1e-3, sz.z)); w.updateMatrixWorld(true); bx = new THREE.Box3().setFromObject(w); sz = bx.getSize(new THREE.Vector3());
        root.position.sub(new THREE.Vector3((bx.min.x + bx.max.x) / 2, bx.min.y + sz.y * 0.55, bx.min.z + sz.z * 0.25));
        w.updateMatrixWorld(true); bx = new THREE.Box3().setFromObject(w); sz = bx.getSize(new THREE.Vector3());
      }
      w.userData.muzzle = new THREE.Vector3(0, bx.max.y - sz.y * 0.3, bx.max.z + 0.01);
      w.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
      w.name = 'aoa-gun-glb'; w.userData.glb = true;
      return (gunProto = w);
    }
  } catch (e) { console.warn('[armory] gun GLB failed, using the placeholder', e); }
  return (gunProto = placeholderGun(logo));
}

// ───────────────────────── build the bunker ─────────────────────────
let BUILT = null;
async function build() {
  if (BUILT) return BUILT;
  const S = new THREE.Scene(); S.name = 'armory'; S.background = new THREE.Color('#07090b'); S.fog = new THREE.Fog('#07090b', 18, 38);
  S.environment = H3.roomEnv;
  const [logo, mascot] = await Promise.all([loadImg(LOGO_SVG), loadImg(MASCOT_SVG), fontsReady()]);
  const atlas = await decalAtlas(logo, mascot);
  const M = {
    floor: new THREE.MeshLambertMaterial({ map: concrete('#6b6f72', true, 11), vertexColors: true }),
    wall: new THREE.MeshLambertMaterial({ map: concrete('#7b7f80', false, 23), vertexColors: true }),
    prop: new THREE.MeshLambertMaterial({ vertexColors: true }),
    steel: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.55, envMapIntensity: 0.3 }),
    haz: new THREE.MeshLambertMaterial({ map: hazardTex(), vertexColors: true }),
    decal: new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, transparent: true, alphaTest: 0.02, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    decalGlow: new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    red: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  const B = Object.fromEntries(Object.keys(M).map((k) => [k, new Batch()]));
  const colliders = [];   // AABBs [x0,y0,z0,x1,y1,z1] for the player, the camera and bullets
  const solid = (w, h, d, x, y, z) => colliders.push([x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2]);
  const { x0, x1, z0, z1, h: RH } = ROOM, W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  // shell
  B.floor.box(W, 0.2, D, cx, -0.1, cz, '#ffffff', { uv: 4, ao: false });
  B.wall.box(0.5, RH, D + 1, x0 - 0.25, RH / 2, cz, '#c9c9c4', { uv: 3, aoH: RH }); B.wall.box(0.5, RH, D + 1, x1 + 0.25, RH / 2, cz, '#c9c9c4', { uv: 3, aoH: RH });
  B.wall.box(W + 1, RH, 0.5, cx, RH / 2, z0 - 0.25, '#bdbdb8', { uv: 3, aoH: RH }); B.wall.box(W + 1, RH, 0.5, cx, RH / 2, z1 + 0.25, '#c9c9c4', { uv: 3, aoH: RH });
  B.wall.box(W + 1, 0.3, D + 1, cx, RH + 0.15, cz, '#55585a', { uv: 3, ao: false });
  // wall base trim + steel ribs + ceiling beams
  for (const s of [-1, 1]) { B.prop.box(0.08, 0.32, D, s > 0 ? x1 - 0.04 : x0 + 0.04, 0.16, cz, '#2b2f33', { ao: false });
    for (let z = z0 + 2; z < z1; z += 4) B.steel.box(0.22, RH, 0.32, s > 0 ? x1 - 0.11 : x0 + 0.11, RH / 2, z, '#4a5056', { aoH: RH }); }
  B.prop.box(W, 0.32, 0.08, cx, 0.16, z0 + 0.04, '#2b2f33', { ao: false }); B.prop.box(W, 0.32, 0.08, cx, 0.16, z1 - 0.04, '#2b2f33', { ao: false });
  for (let z = z0 + 2; z < z1; z += 4) B.steel.box(W, 0.34, 0.26, cx, RH - 0.17, z, '#3d4247', { ao: false });
  for (const x of [-3.5, 3.5]) B.steel.box(0.2, 0.24, D, x, RH - 0.12, cz, '#34393e', { ao: false });
  // red emergency strips (both side walls + under the screen) and white ceiling lamps
  for (const s of [-1, 1]) { const x = s > 0 ? x1 - 0.26 : x0 + 0.26; B.prop.box(0.12, 0.14, D - 1, x, 3.62, cz, '#1a1c1f', { ao: false }); B.red.box(0.05, 0.06, D - 1.2, x - s * 0.06, 3.62, cz, '#ff1b20', { ao: false }); }
  B.red.box(9, 0.06, 0.05, 0, 0.42, z0 + 0.06, '#ff1b20', { ao: false });
  for (let z = z0 + 4; z < z1 - 1; z += 4) for (const x of [-3.5, 3.5]) { B.prop.box(1.5, 0.08, 0.36, x, RH - 0.3, z, '#202326', { ao: false }); B.glow.box(1.36, 0.02, 0.24, x, RH - 0.35, z, '#d6e4ea', { ao: false }); }
  // floor paint: firing-line hazard strip, walkway lines, UFO logo, teleport pad
  B.haz.box(13, 0.012, 0.34, 0, 0.006, -5.7, '#ffffff', { uv: 0.5, ao: false });
  for (const x of [-6.0, 6.0]) B.prop.box(0.08, 0.008, 11, x, 0.004, 3.2, '#c79a12', { ao: false });
  B.decal.decal('logo', 5.6, 5.6 * LOGO_AR, 0, 0.012, -0.6, '+y', '#1c6f6a');
  B.decal.decal('range', 5.2, 0.76, 0, 0.012, -4.95, '+y', '#d9d6cc');
  B.decalGlow.decal('pad', 2.4, 2.4, SPAWN[0], 0.03, SPAWN[2], '+y', C.tealL);
  B.prop.cyl(1.24, 0.02, SPAWN[0], 0.01, SPAWN[2], '#1d3a38', { ao: false, seg: 40 });
  // pillars with hazard bands
  for (const x of [-4.3, 4.3]) { B.wall.box(0.72, RH, 0.72, x, RH / 2, -1.2, '#b3b3ae', { uv: 2, aoH: RH }); B.haz.box(0.74, 1.0, 0.74, x, 0.5, -1.2, '#ffffff', { uv: 0.5, ao: false }); solid(0.72, RH, 0.72, x, RH / 2, -1.2); }
  // firing-line barrier (concrete blocks) with a hazard cap
  for (const x of [-5.25, -1.75, 1.75, 5.25]) { B.wall.box(3.3, 1.0, 0.5, x, 0.5, -6.3, '#a9a9a3', { uv: 2 }); B.haz.box(3.3, 0.16, 0.52, x, 0.92, -6.3, '#ffffff', { uv: 0.5, ao: false }); }
  solid(14, 1.0, 0.5, 0, 0.5, -6.3);
  // emergency screen frame (front wall) + beacons + warning signs
  B.steel.box(7.8, 4.4, 0.24, 0, 2.45, z0 + 0.12, '#1a1d20', { ao: false });
  for (const x of [-4.4, 4.4]) { B.steel.cyl(0.13, 0.12, x, 4.0, z0 + 0.3, '#2a2d30', { ao: false, rx: Math.PI / 2 }); B.red.cyl(0.11, 0.18, x, 4.0, z0 + 0.38, '#ff2a20', { ao: false, rx: Math.PI / 2 }); }
  B.decal.decal('warn', 0.9, 0.9, -6.2, 2.4, z0 + 0.01, '+z'); B.decal.decal('warn', 0.9, 0.9, 6.2, 2.4, z0 + 0.01, '+z');
  // gun rack (left wall): pegboard, shelves, frame, sign, pickup pad
  const rz = RACK.z, rxw = x0 + 0.06;
  B.steel.box(0.08, 1.9, 3.0, rxw + 0.04, 1.45, rz, '#2a2f34', { ao: false });
  for (const y of [0.5, 2.4]) B.steel.box(0.42, 0.06, 3.1, rxw + 0.22, y, rz, '#454b51', { ao: false });
  for (const z of [rz - 1.5, rz + 1.5]) B.steel.box(0.42, 1.92, 0.06, rxw + 0.22, 1.47, z, '#454b51', { ao: false });
  for (let i = 0; i < 4; i++) B.steel.box(0.26, 0.03, 2.9, rxw + 0.15, 0.86 + i * 0.42, rz, '#5b6167', { ao: false });
  B.glow.box(0.03, 0.03, 2.9, rxw + 0.42, 0.47, rz, C.acc, { ao: false });
  B.decal.decal('sign', 2.8, 0.6, x0 + 0.02, 2.95, rz, '+x');
  B.decalGlow.decal('pad', 1.6, 1.6, RACK.x + 0.25, 0.017, rz, '+y', '#4fae2e');
  solid(0.5, 2.5, 3.1, rxw + 0.22, 1.25, rz);
  // lockers (right wall): brand teal with UFO logo decals
  for (let i = 0; i < 7; i++) { const z = -0.2 + i * 0.64, x = x1 - 0.32;
    B.steel.box(0.56, 2.05, 0.6, x, 1.025, z, i % 3 === 1 ? '#0a514e' : C.teal, { aoH: 2 });
    for (let k = 0; k < 4; k++) B.prop.box(0.01, 0.025, 0.34, x - 0.285, 1.72 + k * 0.06, z, '#04201f', { ao: false });
    B.prop.box(0.03, 0.14, 0.03, x - 0.29, 1.05, z + 0.2, '#c8d0d0', { ao: false });
    B.decal.decal('logo', 0.42, 0.42 * LOGO_AR, x - 0.287, 1.38, z, '-x', '#e7f3f1'); }
  solid(0.62, 2.1, 7 * 0.64, x1 - 0.32, 1.05, -0.2 + 3 * 0.64);
  B.steel.box(0.7, 0.14, 7 * 0.64 + 0.1, x1 - 0.35, 2.12, -0.2 + 3 * 0.64, '#1c2022', { ao: false });
  // crates (stacks) with the UFO logo + stencils on the face toward the room
  const crate = (x, z, s, ry = 0, stack = 1, face = 0) => { const cs = Math.cos(ry + face), sn = Math.sin(ry + face);
    for (let k = 0; k < stack; k++) { const y = s / 2 + k * s;
      B.prop.box(s, s, s, x, y, z, k % 2 ? '#3a4033' : '#2f352c', { ry, aoH: 1.4 });
      B.steel.box(s + 0.02, 0.06, s + 0.02, x, y + s / 2 - 0.04, z, '#1d2124', { ry, ao: false }); B.steel.box(s + 0.02, 0.06, s + 0.02, x, y - s / 2 + 0.04, z, '#1d2124', { ry, ao: false });
      const fz = s / 2 + 0.006;
      const d = B.decal.decal('logo', s * 0.7, s * 0.7 * LOGO_AR, 0, 0, 0, '+z', C.tealL); d.rotateY(ry + face); d.translate(x + fz * sn, y + s * 0.1, z + fz * cs);
      const n = B.decal.decal('num', s * 0.8, s * 0.17, 0, 0, 0, '+z', '#c9c9bd'); n.rotateY(ry + face); n.translate(x + fz * sn, y - s * 0.28, z + fz * cs); }
    const r = s * 0.7; solid(r * 2, s * stack, r * 2, x, s * stack / 2, z); };
  crate(5.9, 7.6, 1.1, -0.3, 2, -Math.PI / 2 * 0 + Math.PI); crate(4.5, 8.5, 1.0, 0.25, 1, Math.PI); crate(-5.9, 7.4, 1.1, 0.35, 1, Math.PI); crate(-6.4, 8.7, 0.9, 0, 2, Math.PI / 2);
  crate(-6.5, -3.7, 1.0, 0.2, 2, Math.PI / 2); crate(6.4, -3.4, 1.05, -0.15, 1, -Math.PI / 2); crate(5.2, -4.5, 0.8, 0.5, 1, 0);
  for (const [x, ry] of [[-2.6, 0.2], [3.1, -0.3]]) B.prop.box(0.5, 0.26, 0.3, x, 1.13, -6.3, '#3b4234', { ry, ao: false });   // ammo boxes on the barrier
  // posters + big logo on the back wall, exit door + sign
  B.decal.decal('poster', 1.3, 1.95, -3.2, 2.0, z1 - 0.01, '-z'); B.decal.decal('poster', 1.3, 1.95, 3.2, 2.0, z1 - 0.01, '-z');
  B.decal.decal('poster', 1.1, 1.65, x0 + 0.02, 1.9, -3.8, '+x'); B.decal.decal('poster', 1.1, 1.65, x1 - 0.02, 1.9, -8.6, '-x');
  B.decal.decal('logo', 4.2, 4.2 * LOGO_AR, 0, 3.35, z1 - 0.012, '-z', C.tealL);
  B.steel.box(1.6, 2.5, 0.12, 0, 1.25, z1 - 0.06, '#2b3034', { ao: false }); B.haz.box(1.8, 0.14, 0.14, 0, 2.57, z1 - 0.07, '#ffffff', { uv: 0.5, ao: false });
  B.decalGlow.decal('exit', 0.7, 0.35, 0, 2.2, z1 - 0.13, '-z', '#ffffff');
  // pop-up target posts
  const dummies = [[-4.9, -10.2], [4.9, -10.6], [-1.6, -12.4]].map(([x, z]) => { B.steel.box(0.08, 0.5, 0.08, x, 0.25, z, '#24282b', { ao: false }); B.steel.box(0.7, 0.05, 0.36, x, 0.025, z, '#24282b', { ao: false }); return { x, z }; });
  const root = new THREE.Group(); root.name = 'armory-root'; S.add(root);
  for (const [k, b] of Object.entries(B)) { const m = b.mesh(M[k]); if (m) { m.name = 'ar-' + k; m.renderOrder = k.startsWith('decal') ? 2 : 0; root.add(m); } }
  // alert screen
  const scr = alertScreen(logo); scr.draw(0);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 4.05), new THREE.MeshBasicMaterial({ map: scr.tex, toneMapped: false })); screen.position.set(0, 2.45, z0 + 0.25); root.add(screen);
  // lights (no shadows): cool hemi + key, two red alarm points that pulse, a red spill from the screen
  S.add(new THREE.HemisphereLight('#a7b6c9', '#1c1e22', 1.15));
  const key = new THREE.DirectionalLight('#e6eef7', 1.3); key.position.set(3, 8, 6); S.add(key, key.target);
  const reds = [[-6.4, 3.2, -2], [6.4, 3.2, -9]].map((p) => { const l = new THREE.PointLight('#ff2418', 12, 13, 1.6); l.position.set(...p); S.add(l); return l; });
  const scrLight = new THREE.PointLight('#ff4a3a', 5, 10, 1.6); scrLight.position.set(0, 2.3, z0 + 1.4); S.add(scrLight);
  // player root (the avatar `stage` goes in here) + blob shadow
  const player = new THREE.Group(); player.name = 'armory-player'; S.add(player);
  const [bc, bx] = cvs(128, 128); { const g = bx.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); bx.fillStyle = g; bx.fillRect(0, 0, 128, 128); }
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: tex(bc), transparent: true, depthWrite: false })); blob.rotation.x = -Math.PI / 2; blob.renderOrder = 1; S.add(blob);
  // gun (player) + rack display (barrels along +z, side profile to the room); rackGuns[1] is the one you pick up
  const proto = await loadGun(logo);
  const gun = proto.clone(true); gun.visible = false; gun.userData.muzzle = proto.userData.muzzle; S.add(gun);
  const rackGuns = [0, 1, 2, 3].map((i) => { const g = proto.clone(true); g.position.set(rxw + 0.2, 0.94 + i * 0.42, rz + (i % 2 ? 0.5 : -0.6)); root.add(g); return g; });
  let pickGun = rackGuns[1], cannon = null;
  // the Living Arm Cannon: player instance (+ tendrils, re-skinned on equip) and a dormant one on the rack in place of
  // the blaster you pick up (grey flesh, slow vein breathing)
  if (WEAPON === 'cannon') {
    try {
      await loadCannon();
      cannon = makeCannon({ tendrils: true }); cannon.group.visible = false; S.add(cannon.group);
      const rk = makeCannon(); rk.group.rotation.y = Math.PI; rk.group.position.set(rxw + 0.2, 1.31, rz + 0.86); rk.group.scale.setScalar(1.1); root.add(rk.group);
      rackGuns[1].visible = false; rackGuns[1].removeFromParent(); pickGun = rk.group; pickGun.userData.inst = rk;
    } catch (e) { console.warn('[armory] arm cannon failed, using the blaster', e); WEAPON = 'pistol'; cannon = null; }
  }
  // muzzle flash + tracers + impact sparks
  const [fc, fx] = cvs(128, 128); { const g = fx.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(210,255,200,0.9)'); g.addColorStop(0.6, 'rgba(124,255,79,0.35)'); g.addColorStop(1, 'rgba(124,255,79,0)'); fx.fillStyle = g; fx.fillRect(0, 0, 128, 128);
    fx.globalCompositeOperation = 'lighter'; fx.fillStyle = 'rgba(255,255,255,0.7)'; for (let i = 0; i < 6; i++) { fx.save(); fx.translate(64, 64); fx.rotate(i * Math.PI / 3); fx.fillRect(0, -2, 62, 4); fx.restore(); } }
  const flashT = tex(fc);
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashT, color: '#d6ffc8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); flash.visible = false; flash.renderOrder = 5; S.add(flash);
  const flashLight = new THREE.PointLight('#a6ff8a', 0, 6, 2); S.add(flashLight);
  const tracers = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: '#c8ffb4', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.visible = false; m.renderOrder = 4; m.userData.t = 0; S.add(m); return m; });
  const sparks = Array.from({ length: 6 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashT, color: '#ffe0a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); s.visible = false; s.userData.t = 0; s.renderOrder = 5; S.add(s); return s; });
  // targets: 3 drones (hover + strafe; shot = spin + drop; respawn) + 3 pop-up boards (flip back, spring up)
  const droneGeo = (() => { const b = new Batch(); b.push(new THREE.SphereGeometry(0.3, 18, 10).scale(1, 0.42, 1), '#2b3035', { ao: false }); b.box(0.9, 0.04, 0.08, 0, 0.02, 0, '#1b1e21', { ao: false }); b.box(0.08, 0.04, 0.9, 0, 0.02, 0, '#1b1e21', { ao: false });
    for (const [x, z] of [[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) b.cyl(0.11, 0.03, x, 0.06, z, '#14171a', { ao: false });
    return mergeGeometries(b.g); })();
  const droneGlowGeo = (() => { const b = new Batch(); b.push(new THREE.TorusGeometry(0.31, 0.018, 6, 32).rotateX(Math.PI / 2), C.tealL, { ao: false }); b.push(new THREE.SphereGeometry(0.075, 10, 8).translate(0, -0.02, 0.27), '#ff1b20', { ao: false }); return mergeGeometries(b.g); })();
  const drones = [[-2.8, 1.9, -10.4], [0.4, 2.6, -11.6], [2.9, 1.5, -9.6]].map((p, i) => {
    const g = new THREE.Group(), body = new THREE.Mesh(droneGeo, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#000000' })), glow = new THREE.Mesh(droneGlowGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    g.add(body, glow); g.position.set(...p); S.add(g); return { g, body, glow, home: new THREE.Vector3(...p), ph: i * 2.1, st: 'up', t: 0, vy: 0, vx: 0, vz: 0, spin: 0, flash: 0 }; });
  const boardGeo = new THREE.BoxGeometry(0.66, 1.0, 0.05).translate(0, 0.5, 0), boardMat = new THREE.MeshLambertMaterial({ color: '#2a2e31' });
  const faceGeo = new THREE.PlaneGeometry(0.6, 0.6); { const u = faceGeo.attributes.uv, [ax, ay, aw, ah] = AT.target; for (let i = 0; i < u.count; i++) u.setXY(i, (ax + u.getX(i) * aw) / 2048, 1 - (ay + (1 - u.getY(i)) * ah) / 1024); }
  dummies.forEach((d) => { const pivot = new THREE.Group(); pivot.position.set(d.x, 0.5, d.z); const face = new THREE.Mesh(faceGeo, new THREE.MeshLambertMaterial({ map: atlas, emissive: '#000000' })); face.position.set(0, 0.6, 0.027); pivot.add(new THREE.Mesh(boardGeo, boardMat), face); S.add(pivot);
    Object.assign(d, { pivot, face, st: 'up', t: 0, ang: 0, av: 0 }); });
  BUILT = { S, root, M, colliders, screen: scr, reds, scrLight, player, blob, gun, cannon, rackGuns, pickGun, flash, flashLight, tracers, sparks, drones, dummies, gunGlb: !!proto.userData.glb };
  return BUILT;
}

// ───────────────────────── HUD (DOM) ─────────────────────────
const IC = {
  emote: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1.9 2 5.1 2 7 0"/><circle cx="9" cy="10" r=".6" fill="currentColor"/><circle cx="15" cy="10" r=".6" fill="currentColor"/></svg>',
  leave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h10"/></svg>',
  fire: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="5.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>',
  jump: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 14l6-6 6 6"/><path d="M6 19h12"/></svg>',
  crouch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 10l6 6 6-6"/><path d="M6 5h12"/></svg>',
  holster: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h11l3 3-3 3H4z"/><path d="M8 9v6M18 12h2.5"/></svg>',
  reload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12a7 7 0 1 1-2.05-4.95"/><path d="M19 4v4h-4"/></svg>',
};
let HUD = null;
function hud() {
  if (HUD) return HUD;
  if (!document.querySelector('link[data-armory-css]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `css/armory.css?v=${BUILD}`; l.dataset.armoryCss = '1'; document.head.appendChild(l); }
  const el = document.createElement('div'); el.id = 'arm'; el.className = 'arm';
  el.innerHTML = `
  <div class="arm-brand"><img src="${LOGO_SVG}" alt="" draggable="false"><div><b>ARMORY</b><span>AOA STUDIO · SECTOR 07</span></div></div>
  <div class="arm-hits"><b>0</b><span>HITS</span></div>
  <div class="arm-top"><button type="button" class="arm-ico arm-emote" aria-label="Emotes (hold)">${IC.emote}</button><button type="button" class="arm-ico arm-holster" aria-label="Equip / holster the weapon">${IC.holster}</button><button type="button" class="arm-ico arm-leave" aria-label="Leave the Armory">${IC.leave}</button></div>
  <div class="arm-cross"><i></i><i></i><i></i><i></i></div>
  <div class="arm-ammo"><b>12</b><span>/ ∞</span><em>${WNAME()}</em></div>
  <div class="arm-cine"><i></i><i></i></div>
  <div class="arm-prompt"></div>
  <div class="arm-banner"><b></b><span></span></div>
  <div class="arm-hint"><b>CONTROLS</b><span><kbd>WASD</kbd> move</span><span><kbd>SHIFT</kbd> sprint</span><span><kbd>SPACE</kbd> jump</span><span><kbd>C</kbd>/<kbd>CTRL</kbd> crouch</span><span><kbd>R</kbd> reload</span><span><kbd>G</kbd> equip · holster</span><span><kbd>CLICK</kbd> aim · fire</span><span><kbd>B</kbd> hold · emotes</span><span><kbd>E</kbd>/<kbd>ESC</kbd> leave</span></div>
  <div class="arm-thint"><span>LEFT · MOVE</span><span>RIGHT · LOOK</span></div>
  <div class="arm-stick"><div class="arm-knob"></div></div>
  <button type="button" class="arm-btn arm-fire" aria-label="Fire">${IC.fire}</button>
  <button type="button" class="arm-btn arm-fire2" aria-label="Fire">${IC.fire}</button>
  <button type="button" class="arm-btn arm-jump" aria-label="Jump">${IC.jump}</button>
  <button type="button" class="arm-btn arm-crouch" aria-label="Crouch">${IC.crouch}</button>
  <button type="button" class="arm-btn arm-reload" aria-label="Reload">${IC.reload}</button>`;
  document.body.appendChild(el);
  const fx = document.createElement('div'); fx.id = 'armFx'; fx.className = 'arm-fx'; fx.innerHTML = `<div class="arm-fx-glow"></div><img src="${LOGO_SVG}" alt="" draggable="false"><div class="arm-fx-scan"></div>`; document.body.appendChild(fx);
  const q = (s) => el.querySelector(s);
  HUD = { el, fx, hits: q('.arm-hits b'), ammo: q('.arm-ammo b'), ammoBox: q('.arm-ammo'), prompt: q('.arm-prompt'), banner: q('.arm-banner'), hint: q('.arm-hint'), thint: q('.arm-thint'), stick: q('.arm-stick'), knob: q('.arm-knob'),
    fire: q('.arm-fire'), fire2: q('.arm-fire2'), jump: q('.arm-jump'), crouch: q('.arm-crouch'), reload: q('.arm-reload'), emote: q('.arm-emote'), leave: q('.arm-leave'), holster: q('.arm-holster'), cross: q('.arm-cross'), wname: q('.arm-ammo em') };
  bindInput(HUD);
  return HUD;
}

// ───────────────────────── game state ─────────────────────────
const G = {
  phase: 'studio', time: 0, saved: null, W: null, cam: new THREE.PerspectiveCamera(60, 1, 0.05, 80),
  pos: new THREE.Vector3(...SPAWN), vel: new THREE.Vector3(), vy: 0, ground: true, face: Math.PI, camYaw: Math.PI, camPitch: -0.08, camDist: 3.1,
  armed: false, ammo: 12, reload: 0, cd: 0, hits: 0, crouch: false, emote: null, fwd0: 0, touch: false,
  bannerT: 0, promptT: 0, hintT: 0, flashT: 0, wheelHook: null, auto: null, lastHit: null, shots: 0,
  owned: false, cine: null, grow: 0, handS: 1,
};
const I = { keys: new Set(), stick: { id: null, x0: 0, y0: 0, x: 0, y: 0 }, look: new Map(), ldx: 0, ldy: 0, fire: 0, mouseFire: false, jump: false, run: false, locked: false };
const MAG = 12, RELOAD_T = 1.25;
const setPhase = (p) => { G.phase = p; document.documentElement.dataset.armory = p; };
function banner(title, sub = '', t = 2.6) { const b = HUD.banner; b.querySelector('b').textContent = title; b.querySelector('span').textContent = sub; G.bannerT = t; }
function prompt(text, t = 1.6) { HUD.prompt.textContent = text; G.promptT = t; }
function setTouch(on) { G.touch = !!on; HUD?.el.classList.toggle('touch', G.touch); HUD?.el.classList.toggle('pc', !G.touch); }

// ───────────────────────── input ─────────────────────────
function bindInput(H) {
  const el = H.el, play = () => G.phase === 'play';
  const isBtn = (t) => t.closest?.('button');
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (e) => {
    if (!play()) return;
    if (e.pointerType === 'touch' || e.pointerType === 'pen') { if (!G.touch) setTouch(true); }
    if (isBtn(e.target)) return;
    if (e.pointerType === 'mouse' && !G.touch) {
      e.preventDefault();
      if (!document.pointerLockElement) { try { const r = el.requestPointerLock?.(); r?.catch?.(() => {}); } catch (er) {} }
      if (e.button === 0) I.mouseFire = true;
      return;
    }
    e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (er) {}
    const [W] = A.armory.size();
    if (e.clientX < W * 0.5 && I.stick.id == null) { Object.assign(I.stick, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 }); H.stick.style.left = e.clientX + 'px'; H.stick.style.top = e.clientY + 'px'; H.stick.classList.add('on'); H.knob.style.transform = ''; }
    else I.look.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && document.pointerLockElement === el) { if (I.lockSkip > 0) { I.lockSkip--; return; } if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;   // Chrome sends a bogus jump right after locking
      if (wheel()?.open) wheel().moveDelta(e.movementX, e.movementY); else { I.ldx += e.movementX; I.ldy += e.movementY; } return; }
    if (e.pointerId === I.stick.id) { const R = 52; let dx = e.clientX - I.stick.x0, dy = e.clientY - I.stick.y0; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
      I.stick.x = dx / R; I.stick.y = dy / R; H.knob.style.transform = `translate(${dx}px,${dy}px)`; return; }
    const l = I.look.get(e.pointerId); if (l) { I.ldx += e.clientX - l.x; I.ldy += e.clientY - l.y; l.x = e.clientX; l.y = e.clientY; }
  });
  const up = (e) => {
    if (e.pointerType === 'mouse' && e.button === 0) I.mouseFire = false;
    if (e.pointerId === I.stick.id) { I.stick.id = null; I.stick.x = I.stick.y = 0; H.stick.classList.remove('on'); H.stick.style.left = H.stick.style.top = ''; H.knob.style.transform = ''; }
    I.look.delete(e.pointerId);
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  document.addEventListener('pointerlockchange', () => { I.locked = document.pointerLockElement === el; I.lockSkip = 2; el.classList.toggle('locked', I.locked); });
  // fire buttons: hold = auto-fire, and the same finger keeps aiming (drag-look), COD-style
  for (const b of [H.fire, H.fire2]) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (!play()) return; if (e.pointerType !== 'mouse' && !G.touch) setTouch(true); try { b.setPointerCapture(e.pointerId); } catch (er) {} I.fire++; b.classList.add('on'); I.look.set(e.pointerId, { x: e.clientX, y: e.clientY }); b._pid = e.pointerId; });
    b.addEventListener('pointermove', (e) => { const l = I.look.get(e.pointerId); if (l && e.pointerId === b._pid) { I.ldx += (e.clientX - l.x) * 0.8; I.ldy += (e.clientY - l.y) * 0.8; l.x = e.clientX; l.y = e.clientY; } });
    const off = (e) => { if (e.pointerId !== b._pid) return; b._pid = null; I.fire = Math.max(0, I.fire - 1); b.classList.remove('on'); I.look.delete(e.pointerId); };
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
  }
  const tap = (b, fn) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (play()) fn(); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 140); });
  tap(H.jump, () => { I.jump = true; I.jumpBtn = true; });
  { const rel = () => { I.jumpBtn = false; }; for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) H.jump.addEventListener(ev, rel); addEventListener('pointerup', rel); } tap(H.crouch, () => { G.crouch = !G.crouch; H.crouch.classList.toggle('active', G.crouch); }); tap(H.reload, () => startReload());
  H.leave.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (play()) leave(); });
  tap(H.holster, () => toggleWeapon());
  addEventListener('keydown', (e) => {
    if (G.phase === 'studio' || e.target.closest?.('input,textarea,select')) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (G.phase !== 'play') return;
    if ('wasd'.includes(k) && k.length === 1 && G.touch) setTouch(false);
    I.keys.add(k);
    if (k === ' ') { I.jump = true; e.preventDefault(); }
    if (k === 'c' && !e.repeat) { G.crouch = !G.crouch; HUD.crouch.classList.toggle('active', G.crouch); }
    if (k === 'Control' && !e.repeat) { G.crouch = true; G.ctrlCrouch = true; HUD.crouch.classList.add('active'); e.preventDefault(); }   // hold Ctrl = crouch
    if (k === 'r') startReload();
    if (k === 'g') toggleWeapon();
    if (k === 'e' || k === 'Escape') { if (wheel()?.open) { wheel().hide(); return; } leave(); }
  });
  addEventListener('keyup', (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; I.keys.delete(k);
    if (k === 'Control' && G.ctrlCrouch) { G.ctrlCrouch = false; G.crouch = false; HUD.crouch.classList.remove('active'); } });
  addEventListener('blur', () => { I.keys.clear(); I.mouseFire = false; I.fire = 0; I.jumpBtn = false; });
}
const wheel = () => window.__aoaWheel || null;
async function ensureWheel() {
  if (window.__aoaWheel) return window.__aoaWheel;
  const m = await import(`./wheel.js?v=${BUILD}`); window.__aoaWheel ||= m.createWheel(A); return window.__aoaWheel;
}

// ───────────────────────── gameplay ─────────────────────────
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
const camDir = (out = new THREE.Vector3()) => out.set(Math.sin(G.camYaw) * Math.cos(G.camPitch), Math.sin(G.camPitch), Math.cos(G.camYaw) * Math.cos(G.camPitch));
function collide(p) {
  const { x0, x1, z0, z1 } = ROOM; p.x = clamp(p.x, x0 + PR, x1 - PR); p.z = clamp(p.z, z0 + PR, z1 - PR);
  for (const b of BUILT.colliders) {
    if (b[1] > p.y + 1.2 || b[4] < p.y + 0.15) continue;           // jump over low stuff / walk under nothing
    const cx = clamp(p.x, b[0], b[3]), cz = clamp(p.z, b[2], b[5]), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d < PR) { if (d > 1e-5) { p.x = cx + dx / d * PR; p.z = cz + dz / d * PR; } else { // centre inside: push out along the shallowest axis
      const o = [[b[0] - PR - p.x, 0], [b[3] + PR - p.x, 0], [0, b[2] - PR - p.z], [0, b[5] + PR - p.z]].sort((a, c) => Math.hypot(...a) - Math.hypot(...c))[0]; p.x += o[0]; p.z += o[1]; } }
  }
}
function startReload() { if (!G.armed || G.reload > 0 || G.ammo === MAG || G.emote) return; G.reload = RELOAD_T; sfx.play(SFX.reload, { gain: 0.5 }); HUD.ammoBox.classList.add('reloading'); }
// equip / unequip. The cannon runs a short camera cinematic (input locked only for the shot, ≤ 2 s):
//   equip   1.9 s: ease in to a 3/4 close-up of the right forearm (0.6) → hold while the sleeve grows elbow → muzzle and the
//                  veins pulse (front 0.45 → 1.35) → ease back to the follow camera (0.55)
//   unequip 1.3 s: the same in reverse, shorter (ease in 0.4 · recede 0.3 → 0.9 · ease out 0.35)
const CINE = { equip: { T: 1.9, in: 0.6, out: 1.35, g0: 0.45, g1: 1.35 }, unequip: { T: 1.3, in: 0.4, out: 0.95, g0: 0.3, g1: 0.9 } };
function equip(opts = {}) {
  if (G.armed || G.cine) return; G.armed = true; G.owned = true; G.ammo = G.ammo || MAG; BUILT.pickGun.visible = false; HUD.el.classList.add('armed');
  prompt('');
  if (BUILT.cannon && !opts.instant) {
    const c = BUILT.cannon; attachTendrils(c, A.state.body.scene); tintCannon(c, A.state.body.scene, A.state.body.file);
    G.grow = 0; startCine('equip'); sfx.play(SFX.reload, { gain: 0.55, when: 0.45 }); sfx.play(SFX.tp_in, { gain: 0.22, when: 0.4 });
  } else { if (BUILT.cannon) { const c = BUILT.cannon; attachTendrils(c, A.state.body.scene); tintCannon(c, A.state.body.scene, A.state.body.file); } G.grow = 1; sfx.play(SFX.reload, { gain: 0.55 }); banner(WNAME(), 'EQUIPPED · RANGE IS HOT', 2.4); }
}
function unequip(opts = {}) {
  if (!G.armed || G.cine) return; if (G.reload > 0) { G.reload = 0; HUD.ammoBox.classList.remove('reloading'); }
  if (BUILT.cannon && !opts.instant) { startCine('unequip'); sfx.play(SFX.tp_out, { gain: 0.22, when: 0.2 }); }
  else { G.armed = false; G.grow = 0; HUD.el.classList.remove('armed'); }
}
function toggleWeapon() {
  if (G.phase !== 'play' || G.cine || G.emote) return;
  if (G.armed) unequip(); else if (G.owned) equip(); else prompt('◄  GRAB THE ' + (WEAPON === 'cannon' ? 'CANNON' : 'BLASTER') + ' AT THE RACK', 1.8);
}
function startCine(kind) {
  wheel()?.hide(); I.fire = 0; I.mouseFire = false;
  G.cine = { kind, t: 0, ...CINE[kind], pick: null, cam: null, look: null, fov: null };
  HUD.el.classList.add('cine'); HUD.el.classList.toggle('cine-out', kind === 'unequip');
}
function endCine() {
  const c = G.cine; if (!c) return; G.cine = null; HUD.el.classList.remove('cine', 'cine-out');
  if (c.kind === 'equip') { G.grow = 1; banner(WNAME(), 'BONDED · RANGE IS HOT', 2.4); }
  else { G.armed = false; G.grow = 0; HUD.el.classList.remove('armed'); prompt('CANNON HOLSTERED · G / ⇄ TO EQUIP', 1.6); }
}
const easeIO = (x) => { x = clamp(x, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
// camera weight w (0 follow → 1 close-up) and grow g for the running cinematic
function cineState(c) {
  const w = c.t < c.out ? easeIO(c.t / c.in) : 1 - easeIO((c.t - c.out) / (c.T - c.out));
  const k = easeIO((c.t - c.g0) / (c.g1 - c.g0));
  return { w, g: c.kind === 'equip' ? k : 1 - k };
}
function rayWorld(o, d, minT) {
  let best = { t: Infinity, kind: 'none' };
  const { x0, x1, z0, z1, h } = ROOM;
  for (const [t] of [[d.x > 0 ? (x1 - o.x) / d.x : d.x < 0 ? (x0 - o.x) / d.x : Infinity], [d.z > 0 ? (z1 - o.z) / d.z : d.z < 0 ? (z0 - o.z) / d.z : Infinity], [d.y > 0 ? (h - o.y) / d.y : d.y < 0 ? (0 - o.y) / d.y : Infinity]])
    if (t > minT && t < best.t) best = { t, kind: 'wall' };
  for (const b of BUILT.colliders) { const t = rayBox(o, d, b, best.t); if (t > minT && t < best.t) best = { t, kind: 'wall' }; }
  return best;
}
function shoot() {
  if (G.reload > 0) return;
  if (G.ammo <= 0) { sfx.play(SFX.dry, { gain: 0.5 }); startReload(); G.cd = 0.3; return; }
  G.ammo--; G.cd = 0.17; G.shots++; LOCO.kick = 1; G.flashT = 0.06;
  sfx.play(SFX.shot, { gain: 0.6 });
  const o = G.cam.position.clone(), d = camDir(new THREE.Vector3()).normalize(), minT = G.camDist * 0.9 + 0.25;
  let best = rayWorld(o, d, minT);
  for (const dr of BUILT.drones) { if (dr.st !== 'up') continue; _v.subVectors(dr.g.position, o); const tc = _v.dot(d), r2 = _v.lengthSq() - tc * tc, R = 0.42; if (r2 > R * R) continue; const t = tc - Math.sqrt(R * R - r2); if (t > minT && t < best.t) best = { t, kind: 'drone', ref: dr }; }
  for (const du of BUILT.dummies) { if (du.st !== 'up') continue; const b = [du.x - 0.34, 0.5, du.z - 0.1, du.x + 0.34, 1.5, du.z + 0.1], t = rayBox(o, d, b, best.t); if (t > minT && t < best.t) best = { t, kind: 'dummy', ref: du }; }
  const tEnd = Math.min(best.t, 60), hit = o.clone().addScaledVector(d, tEnd);
  // tracer from the muzzle to the hit point
  const mz = muzzleWorld(new THREE.Vector3()), tr = BUILT.tracers.find((x) => !x.visible) || BUILT.tracers[0];
  tr.position.copy(mz); tr.lookAt(hit); tr.scale.set(1, 1, Math.max(0.1, mz.distanceTo(hit))); tr.visible = true; tr.userData.t = 0.07; tr.material.opacity = 1;
  const sp = BUILT.sparks.find((x) => !x.visible) || BUILT.sparks[0]; sp.position.copy(hit).addScaledVector(d, -0.04); sp.visible = true; sp.userData.t = 0.12; sp.scale.setScalar(0.35);
  sp.material.color.set(best.kind === 'wall' ? '#ffd9a0' : '#c8ffb4');
  G.lastHit = best.kind;
  if (best.kind === 'drone') hitDrone(best.ref, d); else if (best.kind === 'dummy') hitDummy(best.ref);
  if (best.kind === 'drone' || best.kind === 'dummy') { G.hits++; HUD.hits.textContent = G.hits; HUD.el.classList.remove('hitmark'); void HUD.el.offsetWidth; HUD.el.classList.add('hitmark'); G.hitT = 0.18; sfx.play(SFX.hit, { gain: 0.55, when: 0.02 }); }
}
function hitDrone(dr, d) { dr.st = 'down'; dr.t = 0; dr.vy = 1.6; dr.vx = d.x * 1.4; dr.vz = d.z * 1.4; dr.spin = 9; dr.flash = 1; }
function hitDummy(du) { du.st = 'down'; du.t = 0; du.av = -9; }
function muzzleWorld(out) { if (BUILT.cannon) return cannonMuzzle(BUILT.cannon, G.shots, out); const g = BUILT.gun; g.updateMatrixWorld(true); return out.copy(g.userData.muzzle || _o.set(0, 0.06, 0.27)).applyMatrix4(g.matrixWorld); }

function stepPlay(dt) {
  if (G.promptT > 0 && wheel()?.open) { HUD.prompt.textContent = ''; G.promptT = 0; }   // the emote wheel owns the centre
  const au = G.auto;
  // [ar202611190900] render interpolation: G.pos holds the position interpolated between the last two 120 Hz substeps
  // (set at the end of this function, read by the pose / camera / render); put the true sim position back first. If
  // something else moved G.pos meanwhile (teleport, spawn), keep that and restart the interpolation from it.
  if (!G._sp) { G._sp = G.pos.clone(); G._pp = G.pos.clone(); G._rp = G.pos.clone(); }
  if (G.pos.equals(G._rp)) G.pos.copy(G._sp); else G._pp.copy(G.pos);
  // look
  const sens = G.touch ? LEO.touchLook : LEO.mouseLook;
  let ldx = I.ldx, ldy = I.ldy; I.ldx = I.ldy = 0;
  if (au?.look) { ldx += au.look[0] * dt; ldy += au.look[1] * dt; }
  const lock = !!G.cine;
  if (G.cine) { G.cine.t += dt; G.grow = cineState(G.cine).g; if (G.cine.t >= G.cine.T) endCine(); }
  if (lock) { ldx = ldy = 0; I.jump = false; if (au) au.jump = false; }
  G.camYaw -= ldx * sens; G.camPitch = clamp(G.camPitch - ldy * sens, -1.1, 0.8);

  // ── input (once per rendered frame): analog stick — push further = faster, rim = run; WASD + Shift ──
  let mx = 0, my = 0;
  const sm0 = Math.hypot(I.stick.x, I.stick.y), rim = I.stick.id != null && sm0 >= LEO.rim;
  if (I.stick.id != null && sm0 > LEO.stickDead) { const m = clamp((sm0 - LEO.stickDead) / (LEO.stickFull - LEO.stickDead), 0, 1); mx = I.stick.x / sm0 * m; my = -I.stick.y / sm0 * m; }
  const K = I.keys;
  if (K.has('w') || K.has('ArrowUp')) my += 1; if (K.has('s') || K.has('ArrowDown')) my -= 1;
  if (K.has('d') || K.has('ArrowRight')) mx += 1; if (K.has('a') || K.has('ArrowLeft')) mx -= 1;
  if (au?.move) { mx += au.move[0]; my += au.move[1]; }
  if (lock) mx = my = 0;
  let rawInput = Math.hypot(mx, my); if (rawInput > 1) { mx /= rawInput; my /= rawInput; rawInput = 1; }
  const stickOn = rawInput > 0.05;
  if (stickOn && G.emote) stopEmote();
  const runHeld = !lock && (K.has('Shift') || !!au?.run || rim);
  if (I.jump || au?.jump) { G.jumpBuf = LEO.buffer; I.jump = false; if (au) { au.jump = false; au._held = true; } }
  // Leo: hold for height — let go after 0.09 s and the rise is cut (× 0.55)
  const jumpHeld = !lock && (I.keys.has(' ') || !!I.jumpBtn || (au ? (au.jumpHeld ?? !!au._held) : false));
  let jumpedFrame = false, landedFrame = false;

  // ── fixed 120 Hz substeps (feel is framerate-independent on phones) ──
  G._physAcc = (G._physAcc || 0) + Math.min(dt, 0.05);
  const H = 1 / COD.hz;
  let guard = 0;
  while (G._physAcc >= H && guard++ < 10) {
    G._physAcc -= H;
    const h = H; G._pp.copy(G.pos);
    G.jumpBuf = Math.max(0, (G.jumpBuf || 0) - h);
    G.jumpCd = Math.max(0, (G.jumpCd || 0) - h);
    if (G.ground) { G.coyote = LEO.coyote; G.groundT = (G.groundT || 0) + h; G.airT = 0; }
    else { G.coyote = Math.max(0, (G.coyote || 0) - h); G.airT = (G.airT || 0) + h; G.groundT = 0; }

    // wish: camera-relative direction, stick magnitude = how fast
    const fx = Math.sin(G.camYaw), fz = Math.cos(G.camYaw), rx0 = -Math.cos(G.camYaw), rz0 = Math.sin(G.camYaw);
    let wx = fx * my + rx0 * mx, wz = fz * my + rz0 * mx, wishLen = Math.hypot(wx, wz);
    if (wishLen > 1e-5) { wx /= wishLen; wz /= wishLen; if (wishLen > 1) wishLen = 1; } else { wishLen = 0; wx = wz = 0; }
    if (G.emote) { wishLen = 0; wx = wz = 0; }

    // stance — crouch button drives it; running and jumping stand up
    G.stanceWant = G.crouch ? 'crouch' : 'stand';
    if (runHeld && rawInput > 0.5) G.stanceWant = 'stand';
    if (G.jumpBuf > 0) G.stanceWant = 'stand';
    if (G.stanceWant !== G.stance) { G.stance = G.stanceWant; if (G.stance === 'stand' && G.crouch) { G.crouch = false; HUD.crouch.classList.remove('active'); } }
    G.sprinting = runHeld && wishLen > 0.5 && G.stance === 'stand' && !G.emote; G.tacSprint = false;

    // jump (buffer + coyote), stand up first
    let jumped = false;
    if (G.jumpBuf > 0 && G.jumpCd <= 0 && (G.ground || G.coyote > 0) && !G.emote && !lock) {
      if (G.stance !== 'stand') { G.stance = 'stand'; G.stanceWant = 'stand'; if (G.crouch) { G.crouch = false; HUD.crouch.classList.remove('active'); } }
      G.vy = LEO.jumpV; G.ground = false; G.coyote = 0; G.jumpBuf = 0; G.jumpCd = COD.jumpCd; G.jumpS = 0;
      jumped = true; jumpedFrame = true; sfx.play(SFX.jump, { gain: 0.5 });
    }

    const top = G.stance === 'crouch' ? LEO.crouch : G.sprinting ? LEO.run : LEO.walk;
    const tvx = wx * top * wishLen, tvz = wz * top * wishLen;
    // drive: re-aim the velocity toward the stick (no skating), then accelerate / brake toward the wish
    const grounded = G.ground && !jumped;
    if (grounded && wishLen > 1e-4) {
      const along = G.vel.x * wx + G.vel.z * wz, g = 1 - Math.exp(-LEO.turnGrip * h);
      G.vel.x -= (G.vel.x - wx * along) * g; G.vel.z -= (G.vel.z - wz * along) * g;
    }
    { const dx = tvx - G.vel.x, dz = tvz - G.vel.z, dl = Math.hypot(dx, dz);
      if (dl > 1e-6) {
        const faster = Math.hypot(tvx, tvz) >= Math.hypot(G.vel.x, G.vel.z);
        const rate = grounded ? (faster ? LEO.accel : LEO.friction) : (faster ? LEO.accel * LEO.airControl : LEO.airDrag);
        const k = Math.min(1, rate * h / dl); G.vel.x += dx * k; G.vel.z += dz * k;
      } }
    if (grounded && G.vy < 0) G.vy = 0;

    // variable jump height (Leo jumpJudge): released after minJump while still rising → cut once
    if (G.jumpS != null && G.jumpS >= 0) { G.jumpS += h; if (G.jumpS >= LEO.minJump && !jumpHeld && G.vy > 0) { G.vy *= LEO.cut; G.jumpS = -1; } }
    if (G.ground && !jumped) G.jumpS = -1;
    // gravity + integrate
    G.vy += -LEO.g * h;
    if (G.vy < -COD.terminal) G.vy = -COD.terminal;
    G.pos.x += G.vel.x * h; G.pos.z += G.vel.z * h; G.pos.y += G.vy * h;
    const wasG = G.ground;
    if (G.pos.y <= 0) {
      const fallSp = wasG ? 0 : Math.max(0, -G.vy);
      G.pos.y = 0; G.vy = 0; G.ground = true;
      if (!wasG) { const t = clamp((fallSp - COD.landMin) / (COD.landFull - COD.landMin), 0, 1); G.landT = COD.landDip * (0.35 + 0.65 * t); LOCO.landK = 0.45 + 0.55 * t; landedFrame = true; }
    } else if (G.pos.y > 0.002) G.ground = false;
    collide(G.pos);
    G.moveState = !G.ground ? (G.vy > 0.4 ? 'jump' : 'fall') : G.sprinting ? 'sprint' : G.stance === 'crouch' ? 'crouch' : 'stand';
    G._wishX = wx; G._wishZ = wz; G._wishLen = wishLen; G._top = top; G._tvx = tvx; G._tvz = tvz;
  }

  G.landT = Math.max(0, (G.landT || 0) - dt);
  const sp = Math.hypot(G.vel.x, G.vel.z);
  const wantSp = stickOn ? (G._wishLen || 0) * (G._top || LEO.walk) : 0;
  const sprint = !!G.sprinting;
  // procedural-fallback gait numbers (used only until the clips have loaded)
  const ampTgt = stickOn ? clamp(wantSp / COD.walk, 0, 1.15) : (sp > 0.4 ? clamp(sp / COD.walk, 0, 1) : 0);
  LOCO.amp = damp(LOCO.amp, Math.min(1, ampTgt), stickOn ? 22 : 26, dt);
  LOCO.run = damp(LOCO.run, clamp(sm((sp - LEO.walk) / (LEO.run - LEO.walk)), 0, 1), 14, dt);

  // turning: unarmed → the body turns smoothly toward where it is travelling (only while moving); armed → faces the aim
  const prev = G.face;
  if (G.armed && !G.emote) G.face = angDamp(G.face, G.camYaw, COD.aimRot, dt);
  else if (sp > LEO.faceMin && !G.emote) G.face = angDamp(G.face, Math.atan2(G.vel.x, G.vel.z), LEO.face, dt);
  const dYaw = Math.atan2(Math.sin(G.face - prev), Math.cos(G.face - prev));
  G.turnRate = damp(G.turnRate || 0, dYaw / Math.max(dt, 1e-3), 10, dt);
  G.accelMs2 = damp(G.accelMs2 || 0, (sp - (G._spPrev ?? sp)) / Math.max(dt, 1e-3), 10, dt); G._spPrev = sp;
  LOCO.turn = damp(LOCO.turn, clamp(G.turnRate * 0.12, -1, 1), 8, dt);
  // Leo turning layer: yaw rate (±3 rad/s) filtered 5/s for the body, 12/s for the head; faded in over 0–2 m/s
  { const r = clamp(G.turnRate, -3, 3), d = Math.min(dt, 0.05), c = sm(sp / 2);
    LOCO.tBody = (LOCO.tBody || 0) + (r - (LOCO.tBody || 0)) * (1 - Math.exp(-d * 5));
    LOCO.tHead = (LOCO.tHead || 0) + (r - (LOCO.tHead || 0)) * (1 - Math.exp(-d * 12));
    LOCO.bank = clamp(LOCO.tBody * sp * 0.018, -0.45, 0.45) * c * 0.5 * (G.ground ? 1 : 0.4);
    LOCO.hipTurn = LOCO.tBody * 0.045 * c * 0.5; LOCO.chestTurn = LOCO.tBody * 0.075 * c * 0.5;
    LOCO.headTurn = clamp(LOCO.tHead * 0.2, -0.65, 0.65) * c; }
  spring(LOCO, 'lean', G.ground ? clamp(G.accelMs2 * 0.012, -0.1, 0.16) : 0, 70, 14, dt);
  // gait blend speed: Leo's critically damped speed spring (ω = 4 / blendSeconds, 1.3× slower when slowing down)
  { const f = sp, w = 4 / (LEO.blendSeconds * (f < (LOCO.aSp || 0) ? 1.3 : 1)), e = Math.exp(-w * dt), x = (LOCO.aSp || 0) - f, v = (LOCO.aSpV || 0) + w * x;
    LOCO.aSp = f + (x + v * dt) * e; LOCO.aSpV = ((LOCO.aSpV || 0) - w * v * dt) * e; if (LOCO.aSp < 0) { LOCO.aSp = 0; LOCO.aSpV = 0; } }
  // travel direction in the body frame: legs lead toward it (armed strafe), walking backwards plays the gait in reverse
  { const sf = Math.sin(G.face), cf = Math.cos(G.face), vF = G.vel.x * sf + G.vel.z * cf, vL = G.vel.x * cf - G.vel.z * sf;
    LOCO.fz = damp(LOCO.fz, sp > 0.05 ? vF / sp : 1, 20, dt); LOCO.fx = damp(LOCO.fx, sp > 0.05 ? -vL / sp : 0, 20, dt);
    let tgt = 0;
    if (sp > 0.3) { const rel = Math.atan2(vL, vF); if (Math.abs(rel) <= 1.75) { tgt = rel; LOCO.dir = 1; } else { tgt = rel - Math.sign(rel) * Math.PI; LOCO.dir = -1; } }
    else if (sp < 0.1) LOCO.dir = 1;
    LOCO.legYaw = angDamp(LOCO.legYaw, clamp(tgt, -1.15, 1.15), LEO.legLead, dt); }
  // gait cycle: advance with ground speed ÷ stride length per cycle (measured on this avatar's legs) → feet stay planted
  { const R = LOCO.rig;
    if (R) {
      const W = gaitW(LOCO.aSp ?? sp, LOCO.crouch); let tw = 0, tr = 0;
      for (const [k, n] of GAIT) { const c = R.clips[n]; if (c && W[k] > 0) { tw += W[k]; tr += W[k] * c.travel; } }
      if (tw > 1e-3 && sp > 0.02) LOCO.cyc = (LOCO.cyc + dt * sp / Math.max(0.2, tr / tw)) % 1000;
    } else if (stickOn || sp > 0.18) {
      const A = FOOTK(LOCO.crouch) * STRIDE(LOCO.run) * DIRA(LOCO) * (1 + LOCO.crouch * 0.35) * Math.max(0.16, Math.max(LOCO.amp, stickOn ? 0.35 : 0.16)) * Math.max(0.35, Math.hypot(LOCO.fz, LOCO.fx));
      LOCO.phase += dt * Math.min(17, sp * Math.PI / (2 * A));
    } }
  LOCO.spd = sp; LOCO.idleT += dt;
  if (jumpedFrame) LOCO.jumpT = 0; else LOCO.jumpT += dt;
  if (landedFrame) LOCO.landT = 0; else LOCO.landT += dt;
  LOCO.airT = G.ground ? 0 : LOCO.airT + dt;
  // stance visual: approach(eye) with CoD stanceTau; crouch blend from eye (camera.js)
  // Leo stance blend: linear over 0.35 s, smoothstepped → no pop either way
  G.crouchLin = clamp((G.crouchLin || 0) + (G.stance === 'crouch' ? 1 : -1) * dt / LEO.stanceDur, 0, 1);
  LOCO.crouch = sm(G.crouchLin);
  const hk = bodyHk();
  G.eye = lerp(COD.eyeStand, COD.eyeCrouch, LOCO.crouch) * hk;
  G.capH = lerp(COD.hStand, COD.hCrouch, LOCO.crouch) * hk;
  LOCO.air = damp(LOCO.air, G.ground ? 0 : 1, G.ground ? 22 : 14, dt);
  LOCO.land = G.landT > 0 ? Math.sin(Math.PI * (1 - G.landT / Math.max(1e-3, COD.landDip))) : 0;
  LOCO.armed = damp(LOCO.armed, G.armed && !G.emote && !(G.cine?.kind === 'unequip' && G.cine.t > G.cine.g1) ? 1 : 0, 10, dt);
  LOCO.cannon = BUILT.cannon ? 1 : 0;
  LOCO.tuck = damp(LOCO.tuck || 0, G.cine ? 1 : 0, 8, dt);
  LOCO.sprint = damp(LOCO.sprint, sprint ? 1 : 0, 12, dt);
  LOCO.pitch = damp(LOCO.pitch, clamp(G.camPitch + 0.08, -0.6, 0.6), 18, dt);
  LOCO.kick = damp(LOCO.kick, 0, 14, dt);
  if (!G.emote) A.setYaw((G.face - G.fwd0) / DEG);
  // gun pickup (walk up to the rack)
  if (!G.armed && !G.cine && !G.owned && Math.hypot(G.pos.x - RACK.x, G.pos.z - RACK.z) < RACK.r) equip();
  // reload / fire
  if (G.reload > 0) { G.reload -= dt; if (G.reload <= 0) { G.reload = 0; G.ammo = MAG; HUD.ammoBox.classList.remove('reloading'); } }
  G.cd -= dt;
  const firing = !lock && (I.fire > 0 || I.mouseFire || au?.fire);
  if (firing && G.cd <= 0) { if (G.armed && !G.emote) shoot(); else if (!G.armed) { prompt(G.owned ? 'G / ⇄ TO EQUIP THE CANNON' : '◄  GRAB THE ' + (WEAPON === 'cannon' ? 'CANNON' : 'BLASTER') + ' AT THE RACK', 1.8); G.cd = 0.6; } }
  // emote ended on its own (one-shot → its `next` pose) → back to locomotion
  if (G.emote && A.state.pose !== G.emote) stopEmote();
  if (G.armed || G.emote || wheel()?.open) {} else if (G.promptT <= 0 && Math.hypot(G.pos.x - RACK.x, G.pos.z - RACK.z) < 4) { if (!G.owned) prompt('WALK INTO THE RACK TO GRAB THE ' + (WEAPON === 'cannon' ? 'CANNON' : 'BLASTER'), 0.5); }
  // fixed-step physics → smooth on screen: without this the body (and the camera riding it) moved 1, 2 or 3 substeps per
  // frame as the phone's frame time jittered around 16.7 ms (rendered speed ±26 % frame to frame while running)
  G._sp.copy(G.pos); G.pos.lerpVectors(G._pp, G._sp, clamp(G._physAcc * COD.hz, 0, 1)); G._rp.copy(G.pos);
}
function playEmote(id) {
  if (G.phase !== 'play' || G.cine) return;
  G.emote = id; A.armory.preload(id); A.setPose(id); A.armory.poseTime = 0; LOCO.armed = 0; G.vel.set(0, 0, 0);
}
function stopEmote() { if (!G.emote) return; G.emote = null; A.setPose('ar-loco'); }

// ───────────────────────── per-frame (inside main.js tickBody while the bunker is active) ─────────────────────────
let scrAcc = 0;
const _q2v = new THREE.Vector3(), _cl = new THREE.Vector3(), _ca = new THREE.Vector3(), _cb = new THREE.Vector3();
// vertical FOV by aspect: phones in portrait get more, and very wide screens (21:9 / 32:9) keep a sane horizontal FOV
// (≤ ~100°) instead of stretching the edges: the vertical FOV drops as the aspect grows past 16:9.
function fovFor(aspect) {
  const v = (G.touch || aspect < 0.8) ? LEO.fovTouch : LEO.fovDesk;   // Leo: 70° on phones, 62° on desktop
  if (aspect <= 1.78) return v;
  const hMax = 2 * Math.atan(Math.tan(v * DEG / 2) * 1.78) + (aspect - 1.78) * 6 * DEG;   // 16:9 width, then grow slowly
  return Math.max(40, 2 * Math.atan(Math.tan(Math.min(hMax, 104 * DEG) / 2) / aspect) / DEG);
}
// the equip close-up: 3/4 view of the right forearm from the front-outer side. The shot is chosen once per cinematic from a
// few candidates (first one whose line of sight is clear of walls/props, else the one with the most room, pulled in);
// framing tracks the forearm every frame so the raised arm stays centred.
const _cc = new THREE.Vector3(), _cd = new THREE.Vector3(), _cq = new THREE.Quaternion(), _cr = new THREE.Quaternion();
function cineShot(c, CN, aspect, portrait) {
  const fwd = _ca.set(Math.sin(G.face), 0, Math.cos(G.face)), right = _cb.set(-Math.cos(G.face), 0, Math.sin(G.face));
  const mid = cannonPoint(CN, 0.2, new THREE.Vector3());
  const scale = CN.group.scale.x || 1;
  const dist = (portrait ? 1.22 : aspect > 2.6 ? 0.86 : 0.92) * scale;
  if (!c.pick) {
    const C0 = [[0.78, 0.5, 0.36], [0.95, 0.12, 0.4], [0.3, 0.9, 0.42], [0.85, -0.35, 0.45], [-0.25, 0.95, 0.35]];
    let best = null;
    for (const [r, f, u] of C0) { const d = new THREE.Vector3().addScaledVector(right, r).addScaledVector(fwd, f).add(new THREE.Vector3(0, u, 0)).normalize();
      const hit = rayWorld(mid, d, 0.02).t, room = hit - 0.22;
      if (room >= dist) { best = { d, k: 1 }; break; }
      if (!best || room > best.room) best = { d, k: clamp(room / dist, 0.5, 1), room }; }
    c.pick = best; c.cam = new THREE.Vector3(); c.look = new THREE.Vector3();
    c.fov = portrait ? 50 : aspect > 2.6 ? 30 : aspect > 1.9 ? 36 : 40;
  }
  const d = c.pick.d, D = dist * c.pick.k;
  c.look.copy(mid).add(_q2v.set(0, 0.02, 0));
  c.cam.copy(mid).addScaledVector(d, D);
  if (c.cam.y < 0.25) c.cam.y = 0.25;
}
// [2026-11-23] BAYC frens only: scale Armory eye / capsule / camera pivot by the ape's real height.
// Aliens keep the authored COD / LEO metres (bodyHk() === 1).
function bodyHk() {
  const b = A.state.body;
  return (b?.bayc && b.height) ? (b.height / COD.hStand) : 1;
}
function frame(raw, dt, noRender = false) {
  const B = BUILT, [W, H] = A.armory.size(), cam = G.cam; G.time += raw;
  B.player.position.copy(G.pos);
  // gun in the right hand (blaster) / the Living Arm Cannon on the right forearm
  const bones = A.state.body?.bones, hand = bones?.hand_r, CN = B.cannon;
  let gunOn;
  if (CN) {
    B.gun.visible = false;
    // leaving: the sleeve recedes during the Instant Transmission vanish (no cinematic, the IT pose owns the camera)
    if (G.phase === 'leave' && G.armed) G.grow = 1 - sm((A.armory.poseTime - 0.15) / 0.75);
    const g = G.armed || G.cine ? G.grow : 0, on = g > 0.001 && (G.phase === 'play' || G.phase === 'leave') && !!hand;
    CN.group.visible = on; gunOn = on;
    if (on) { B.player.updateMatrixWorld(true); placeOnArm(CN, bones, _q2v.set(Math.sin(G.face), 0, Math.cos(G.face))); }
    setGrow(CN, on ? g : 0, G.time);
    if (CN.tendrils) CN.tendrils.group.visible = on;
    G.handS = on ? handScaleFor(g) : 1; if (hand) hand.scale.setScalar(G.handS);
    if (debug.probe) debug.probe(bones);
    const rk = B.pickGun.userData.inst; if (rk && B.pickGun.visible) setGrow(rk, 1, G.time + 1.3);
  }
  const gun = B.gun, show = !CN && G.armed && !G.emote && (G.phase === 'play' || G.phase === 'leave' && A.armory.poseTime < 1.1);
  if (!CN) { gun.visible = !!(show && hand); gunOn = gun.visible; }
  if (!CN && gun.visible) {
    B.player.updateMatrixWorld(true); hand.getWorldPosition(_w);
    const low = LOCO.sprint > 0.5, yaw = low ? G.face : G.camYaw, pitch = low ? -0.7 : G.camPitch + LOCO.kick * 0.18;
    gun.rotation.set(-pitch, yaw, 0, 'YXZ');
    const go = (A.state.body?.bayc) ? [0, -0.02, 0.05] : [0, -0.015, 0.035];
    _d.set(go[0], go[1], go[2]).applyEuler(gun.rotation); gun.position.copy(_w).add(_d);
  }
  // follow camera (over the right shoulder), pulled in by walls / props
  const portrait = H > W * 1.1, aspect = W / Math.max(1, H);
  // aim view (arm cannon drawn): tighter over-the-shoulder camera, out past the cannon arm and a little up, narrower FOV,
  // so the cannon reads as the hero beside the crosshair
  G.aimK = damp(G.aimK ?? 0, G.phase === 'play' && G.armed ? LOCO.armed * LOCO.cannon * (1 - LOCO.sprint) : 0, 6, raw); const ak = G.aimK;
  const uw = clamp(aspect - 1.9, 0, 1.7);
  // follow camera (Leo feel): rigid follow — the pivot rides the body at 86 % of its height (no lag, no float), 3.4 m back,
  // 0.32 m over the right shoulder; walls pull it in at once and it eases back out at 4/s. Aim view (cannon drawn) keeps
  // the tighter over-the-shoulder framing.
  const want = lerp(LEO.camDist + uw * 0.45, 1.55 + (portrait ? 1.45 : 0) + uw * 0.1, ak);
  const dir = camDir(_v), right = _o.set(-Math.cos(G.camYaw), 0, Math.sin(G.camYaw));
  const lookY = G.pos.y + lerp(LEO.camPivot * bodyHk() * lerp(1, 0.74, LOCO.crouch), (G.eye ?? COD.eyeStand * bodyHk()) + 0.18, ak);
  G.camT = [G.pos.x, lookY, G.pos.z]; G.camLookY = lookY;
  const tgt = new THREE.Vector3(G.pos.x, lookY, G.pos.z);
  const sideW = lerp(LEO.camShoulder, portrait ? 0.4 : 0.8 + uw * 0.15, ak), sideT = rayWorld(tgt, right, 0.01).t;   // never push the shoulder offset into a wall
  tgt.addScaledVector(right, Math.max(0, Math.min(sideW, sideT - LEO.camClear)));
  let dist = want; const back = dir.clone().negate();
  const hitT = rayWorld(tgt, back, 0.01).t; if (hitT < dist + LEO.camClear) dist = Math.max(0.3, hitT - LEO.camClear);
  G.camDist = dist < G.camDist ? dist : damp(G.camDist, dist, LEO.camBack, raw);
  cam.position.copy(tgt).addScaledVector(back, G.camDist); _cl.copy(tgt).add(dir);
  // CoD CAMERA.fov: moveTau approach toward sprint/tac multipliers
  const fovMoveTgt = G.sprinting ? (G.tacSprint ? COD.fovTac : COD.fovSprint) : 1;
  G.fovMove = approach(G.fovMove ?? 1, fovMoveTgt, COD.fovMoveTau, raw);
  let fov = fovFor(aspect) * lerp(1, 0.9, ak) * G.fovMove;
  if (G.cine && CN && gunOn) { const c = G.cine, { w } = cineState(c); cineShot(c, CN, aspect, portrait);
    // orbit (not a straight lerp) around the forearm so the move never passes through the body: slerp the offset direction,
    // lerp its length
    // cylindrical orbit: swing the yaw around the forearm, lerp the horizontal radius and the height separately so the
    // ease-back never rises over the top (no high-angle look-down) and never cuts through the body
    const a0 = _cc.subVectors(cam.position, c.look), b0 = _cd.subVectors(c.cam, c.look);
    const ra = Math.hypot(a0.x, a0.z), rb = Math.hypot(b0.x, b0.z), ya = Math.atan2(a0.x, a0.z); let dy = Math.atan2(b0.x, b0.z) - ya;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const yw = ya + dy * w, rr = lerp(ra, rb, w) + Math.sin(Math.PI * w) * (portrait ? 0.55 : 0.3), hy = lerp(a0.y, b0.y, w);
    cam.position.set(c.look.x + Math.sin(yw) * rr, c.look.y + hy, c.look.z + Math.cos(yw) * rr);
    { const off = _cc.subVectors(cam.position, c.look), L0 = off.length(), ht = rayWorld(c.look, off.normalize(), 0.01).t;   // stay inside the room on the way round
      if (ht < L0 + 0.2) cam.position.copy(c.look).addScaledVector(off, Math.max(0.3, ht - 0.2)); }
    // aim point: the forearm while close, the body's centre on the way out (so portrait keeps the whole figure framed)
    const ease = 1 - w, bodyY = G.pos.y + 0.95 * bodyHk();
    _cl.lerp(c.look, w); if (portrait) { const bk = Math.sin(Math.PI * ease) * 0.8; _cl.set(lerp(_cl.x, G.pos.x, bk * 0.7), lerp(_cl.y, bodyY, bk), lerp(_cl.z, G.pos.z, bk * 0.7)); }
    fov = lerp(fov, c.fov, w); }
  cam.lookAt(_cl);
  cam.fov = fov; cam.aspect = aspect; if (debug.camHook) debug.camHook(cam, G); cam.updateProjectionMatrix();
  // targets
  for (const dr of B.drones) {
    dr.t += raw; dr.flash = Math.max(0, dr.flash - raw * 4);
    if (dr.st === 'up') { const t = G.time + dr.ph; dr.g.position.set(dr.home.x + Math.sin(t * 0.55) * 1.2, dr.home.y + Math.sin(t * 1.4) * 0.14, dr.home.z + Math.cos(t * 0.4) * 0.3);
      dr.g.rotation.set(Math.sin(t * 1.1) * 0.08, Math.atan2(G.pos.x - dr.g.position.x, G.pos.z - dr.g.position.z), Math.cos(t * 0.9) * 0.08); dr.g.visible = true; }
    else if (dr.st === 'down') { dr.vy -= 9 * raw; dr.g.position.x += dr.vx * raw; dr.g.position.z += dr.vz * raw; dr.g.position.y = Math.max(0.14, dr.g.position.y + dr.vy * raw); if (dr.g.position.y <= 0.14) { dr.vx *= 0.9; dr.vz *= 0.9; dr.vy = 0; }
      dr.spin = damp(dr.spin, 0, 1.5, raw); dr.g.rotation.y += dr.spin * raw; dr.g.rotation.z = damp(dr.g.rotation.z, 0.9, 4, raw);
      if (dr.t > 2.1) { dr.st = 'spawn'; dr.t = 0; } }
    else { dr.g.visible = Math.floor(dr.t * 18) % 2 === 0; const t = G.time + dr.ph; dr.g.position.set(dr.home.x + Math.sin(t * 0.55) * 1.2, dr.home.y, dr.home.z); dr.g.rotation.set(0, 0, 0); if (dr.t > 0.6) { dr.st = 'up'; dr.g.visible = true; } }
    dr.body.material.emissive.setRGB(dr.flash * 0.9, dr.flash, dr.flash * 0.7); dr.glow.material.color.setScalar(dr.st === 'down' ? 0.25 : 1);
  }
  for (const du of B.dummies) {
    du.t += raw;
    if (du.st === 'down') { du.ang = damp(du.ang, -1.45, 16, raw); if (du.t > 2.4) { du.st = 'rise'; du.t = 0; } }
    else if (du.st === 'rise') { du.ang = damp(du.ang, 0, 7, raw); if (du.ang > -0.02) { du.ang = 0; du.st = 'up'; } }
    du.pivot.rotation.x = du.ang; du.face.material.emissive.setScalar(du.st === 'down' && du.t < 0.15 ? 0.6 : 0);
  }
  // FX
  G.flashT -= raw; const fl = G.flashT > 0 && gunOn;
  B.flash.visible = fl; B.flashLight.intensity = fl ? 3.2 : 0;
  if (fl) { muzzleWorld(B.flash.position); B.flashLight.position.copy(B.flash.position); B.flash.scale.setScalar(0.22 + Math.random() * 0.08); B.flash.material.rotation = Math.random() * 6.28; }
  for (const tr of B.tracers) if (tr.visible) { tr.userData.t -= raw; tr.material.opacity = clamp(tr.userData.t / 0.07, 0, 1); if (tr.userData.t <= 0) tr.visible = false; }
  for (const s of B.sparks) if (s.visible) { s.userData.t -= raw; s.scale.setScalar(0.35 + (0.12 - s.userData.t) * 2); s.material.opacity = clamp(s.userData.t / 0.12, 0, 1); if (s.userData.t <= 0) s.visible = false; }
  // alarm pulse + screen
  const pulse = 0.5 + 0.5 * Math.sin(G.time * 3.2);
  B.reds.forEach((l, i) => { l.intensity = 4 + 10 * (i ? 1 - pulse : pulse); }); B.M.red.color.setScalar(0.55 + 0.45 * pulse); B.scrLight.intensity = 3.5 + 1.2 * Math.sin(G.time * 7.3) * 0.3;
  scrAcc += raw; if (scrAcc > 1 / 12) { scrAcc = 0; B.screen.draw(G.time); }
  B.blob.position.set(G.pos.x, 0.012, G.pos.z); B.blob.scale.setScalar(1 - Math.min(0.5, G.pos.y * 0.4)); B.blob.material.opacity = 1 - Math.min(0.7, G.pos.y * 0.6);
  // HUD timers (game clock → deterministic captures)
  hudTick(raw);
  if (!noRender) renderer.render(B.S, cam);
}
function hudTick(raw) {
  if (!HUD) return;
  G.bannerT -= raw; G.promptT -= raw; G.hintT -= raw; G.hitT = (G.hitT || 0) - raw;
  HUD.banner.classList.toggle('show', G.bannerT > 0); HUD.prompt.classList.toggle('show', G.promptT > 0 && !!HUD.prompt.textContent);
  HUD.hint.style.opacity = clamp(G.hintT / 1.2, 0, 1); HUD.thint.style.opacity = clamp(G.hintT / 1.2, 0, 1) * 0.9;
  HUD.ammo.textContent = G.reload > 0 ? '··' : G.ammo; HUD.ammoBox.classList.toggle('low', G.ammo <= 3);
  if (G.hitT <= 0) HUD.el.classList.remove('hitmark');
  HUD.el.classList.toggle('moving', Math.hypot(G.vel.x, G.vel.z) > 0.5);
}

// ───────────────────────── teleport (Instant Transmission both ways) ─────────────────────────
// studio → out (IT vanish in the Studio) → in (IT reappear on the bunker pad) → play → leave (IT vanish in the bunker) → home → studio
function fxAt(t, ph) {
  if (!HUD) return;
  let fl = 0, gl = 0;
  if (ph === 'out' || ph === 'leave') { fl = sm((t - 1.3) / 0.32) * 0.92; gl = sm((t - 1.05) / 0.5); }
  else if (ph === 'in' || ph === 'home') { fl = 1 - sm((t - IT_IN) / 0.55); gl = 1 - sm((t - IT_IN) / 0.8); }
  const s = HUD.fx.style; s.setProperty('--fl', fl.toFixed(3)); s.setProperty('--gl', gl.toFixed(3));
  s.setProperty('--gx', ((Math.sin(t * 91) * 0.5 + Math.sin(t * 37) * 0.5) * gl * 14).toFixed(1) + 'px');
  HUD.fx.classList.toggle('on', fl > 0.002 || gl > 0.002);
  renderer.domElement.style.filter = gl > 0.02 ? `saturate(${1 + gl}) hue-rotate(${(Math.sin(t * 53) * 22 * gl).toFixed(1)}deg) contrast(${1 + gl * 0.25})` : '';
}
function hook(raw) {
  const t = A.armory.poseTime;
  if (G.phase === 'out') { if (t >= IT_OUT) arrive(); }
  else if (G.phase === 'in') { if (t >= IT_LAND) startPlay(); }
  else if (G.phase === 'play') stepPlay(raw);
  else if (G.phase === 'leave') { if (t >= IT_OUT) backHome(); }
  else if (G.phase === 'home') { if (t >= IT_LAND) finishHome(); }
  fxAt(A.armory.poseTime, G.phase);
}
async function enter() {
  if (G.phase !== 'studio' || A.armory.active || A.armory.busy || !A.state.ready) { if (A.armory.busy) A.toast('Finish the recording / AR first'); return false; }
  setPhase('loading'); A.toast('Opening the ARMORY…');
  try { hud(); loadLoco(); await Promise.all([build(), ensureWheel()]); for (const u of Object.values(SFX)) sfx.preload(u); }
  catch (e) { console.error('[armory] build failed', e); A.toast('Armory failed to load'); setPhase('studio'); return false; }
  const st = A.state;
  G.saved = { pose: st.pose, speed: st.speed, paused: st.paused, chesp: st.chesp, cosmo: st.cosmo, nana: st.nana, mutant: st.mutant, voids: st.voids, bakc: st.bakc };
  if (st.chesp) A.setChesp(null); if (st.cosmo) A.setCosmo(null); if (st.nana) A.setNana(null); if (st.mutant) A.setMutant(null); if (st.voids) A.setVoids(null); if (st.bakc != null) A.setBakc?.(null);
  A.setPaused(false); A.setSpeed(1);
  setPhase('out'); A.setPose(IT); A.armory.poseTime = 0;
  sfx.play(SFX.tp_out, { when: 0.34, gain: 0.7 });
  A.armory.hook = hook; A.armory.api = { frame };
  return true;
}
function arrive() {
  const B = BUILT;
  // reset the run
  Object.assign(G, { owned: false, cine: null, grow: 0, handS: 1, time: 0, armed: false, ammo: MAG, reload: 0, cd: 0.4, hits: 0, crouch: false, emote: null, vy: 0, ground: true, face: Math.PI, camYaw: Math.PI, camPitch: LEO.camPitch, camDist: LEO.camDist });
  G.pos.set(...SPAWN); G.vel.set(0, 0, 0); B.pickGun.visible = true; HUD.hits.textContent = '0'; HUD.el.classList.remove('armed', 'cine', 'cine-out'); HUD.crouch.classList.remove('active'); HUD.wname.textContent = WNAME();
  Object.assign(LOCO, { phase: 0, amp: 0, run: 0, crouch: 0, air: 0, land: 0, armed: 0, sprint: 0, pitch: 0, kick: 0, turn: 0, cyc: 0, spd: 0, idleT: 0, airT: 0, jumpT: 9, landT: 9, legYaw: 0, dir: 1, bank: 0, lean: 0, headTurn: 0, bankV: 0, leanV: 0, headTurnV: 0, aSp: 0, aSpV: 0, tBody: 0, tHead: 0, hipTurn: 0, chestTurn: 0 });
  G.turnRate = 0; G.accelMs2 = 0; G._spPrev = 0;
  G.capH = COD.hStand * bodyHk(); G.eye = COD.eyeStand * bodyHk(); G.crouchLin = 0; G.jumpS = -1; G.camLookY = G.pos.y + COD.eyeStand * bodyHk(); G.camT = null;
  G.jumpBuf = 0; G.coyote = 0; G.jumpCd = 0; G.landT = 0; G._physAcc = 0;
  G.stance = 'stand'; G.stanceWant = 'stand'; G.sprinting = false; G.tacSprint = false;
  G.sprintHold = 0; G.tacT = 0; G.tacLock = 0; G.tacReq = false; G._sprintWas = false; G._sprintTapAt = -9;
  G.groundT = 0; G.airT = 0; G.moveState = 'stand'; G.fovMove = 1;
  const f = A.ar.bodyFwd(); G.fwd0 = f ? Math.atan2(f.x, f.z) : 0;
  loadLoco().then(() => { try { if (A.state.body?.poser) rigFor(A.state.body.poser); } catch (e) {} });   // bake the walk clips for this body during the arrival (no hitch on the first step)
  B.player.position.copy(G.pos); A.armory.enter(B.player); A.setYaw((G.face - G.fwd0) / DEG);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, A.armory.low ? 1.25 : 1.5));
  setTouch(G.touch || matchMedia('(pointer: coarse)').matches);
  HUD.el.classList.add('show'); HUD.el.classList.remove('playing');
  setPhase('in'); A.armory.poseTime = IT_IN; sfx.play(SFX.tp_in, { gain: 0.7 });
  G.amb?.stop(0.2); G.amb = sfx.play('assets/sfx/ar_amb.mp3', { loop: true, loopStart: 0.026, loopEnd: 8.026, gain: 0.3, fadeIn: 1.2 });   // bunker hum + distant alert (seamless 8 s loop)
}
function startPlay() {
  setPhase('play'); A.setPose('ar-loco'); HUD.el.classList.add('playing');
  const first = !localStorage.getItem('aoa:armory:seen'); try { localStorage.setItem('aoa:armory:seen', '1'); } catch (e) {}
  G.hintT = first ? 7 : 0;
  banner('WELCOME TO THE ARMORY', WEAPON === 'cannon' ? 'BOND WITH THE LIVING CANNON AT THE RACK' : 'GRAB THE BLASTER FROM THE RACK', 3.2);
  const w = wheel(); if (w) { G.wheelHook = { onPlay: w.onPlay, blocked: w.blocked }; w.onPlay = (id) => playEmote(id); w.blocked = () => G.phase !== 'play' || !!G.cine; w.preloadDefaults(); if (!HUD.emote._bound) { w.bindButton(HUD.emote, 'armory'); HUD.emote._bound = true; } }
}
function leave() {
  if (G.phase !== 'play' || G.cine) return false;
  wheel()?.hide(); try { document.exitPointerLock?.(); } catch (e) {}
  I.keys.clear(); I.fire = 0; I.mouseFire = false; I.stick.id = null; I.stick.x = I.stick.y = 0; HUD.stick.classList.remove('on'); I.look.clear();
  G.emote = null; G.vel.set(0, 0, 0); HUD.el.classList.remove('playing');
  setPhase('leave'); A.setPose(IT); A.armory.poseTime = 0; sfx.play(SFX.tp_out, { when: 0.34, gain: 0.7 });
  G.amb?.stop(1.0); G.amb = null;
  return true;
}
function backHome() {
  const w = wheel(); if (w && G.wheelHook) { w.onPlay = G.wheelHook.onPlay; w.blocked = G.wheelHook.blocked; G.wheelHook = null; }
  HUD.el.classList.remove('show'); BUILT.gun.visible = false; BUILT.flash.visible = false; BUILT.flashLight.intensity = 0;
  restoreHand();
  A.armory.exit();
  setPhase('home'); A.armory.poseTime = IT_IN; sfx.play(SFX.tp_in, { gain: 0.7 });
}
// the real hand comes back (scale 1) and the tendrils leave the body whenever the cannon is not worn
function restoreHand() {
  const h = A.state.body?.bones?.hand_r; if (h) h.scale.setScalar(1); G.handS = 1;
  const CN = BUILT?.cannon; if (CN) { CN.group.visible = false; if (CN.tendrils) { CN.tendrils.group.visible = false; } setGrow(CN, 0, 0); }
  G.cine = null; HUD?.el.classList.remove('cine', 'cine-out');
}
function finishHome() {
  const s = G.saved || {}; A.armory.hook = null; A.armory.api = null; setPhase('studio'); fxAt(0, 'studio');
  A.setPose(s.pose && !String(s.pose).startsWith('ar-') && s.pose !== IT ? s.pose : 'idle'); A.armory.poseTime = 0;
  A.setSpeed(s.speed ?? 1); A.setPaused(!!s.paused);
  if (s.chesp) A.setChesp(s.chesp); if (s.cosmo) A.setCosmo(s.cosmo); if (s.nana) A.setNana(s.nana); if (s.mutant) A.setMutant(s.mutant); if (s.voids) A.setVoids(s.voids); if (s.bakc != null) A.setBakc?.(s.bakc);
  G.saved = null; A.toast('Back in the Studio');
}

// ───────────────────────── test / capture hooks ─────────────────────────
export const debug = {
  get phase() { return G.phase; }, G, I, LOCO, get B() { return BUILT; },
  input(o) { G.auto = o ? { ...o } : null; },              // { move:[x,y], look:[dx/s,dy/s], fire, run, jump }
  look(yaw, pitch) { if (yaw != null) G.camYaw = yaw; if (pitch != null) G.camPitch = pitch; },
  aimAt(x, y, z) { // aim so the crosshair ray (from the shoulder-offset camera) passes through the point
    const [W, H] = A.armory.size(), sh = H > W * 1.1 ? 0.32 : 0.5;
    for (let k = 0; k < 4; k++) { const from = new THREE.Vector3(G.pos.x, G.pos.y + (G.eye ?? COD.eyeStand), G.pos.z).add(new THREE.Vector3(-Math.cos(G.camYaw), 0, Math.sin(G.camYaw)).multiplyScalar(sh));
      const d = new THREE.Vector3(x, y, z).sub(from); G.camYaw = Math.atan2(d.x, d.z); G.camPitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); } },
  fire() { if (G.cd > 0) G.cd = 0; shoot(); return G.lastHit; },
  drones: () => BUILT?.drones.map((d) => ({ st: d.st, p: d.g.position.toArray().map((v) => +v.toFixed(2)) })),
  dummies: () => BUILT?.dummies.map((d) => ({ st: d.st, x: d.x, z: d.z })),
  equip, unequip, toggleWeapon, get cine() { return G.cine; }, get cannon() { return BUILT?.cannon; }, get weapon() { return WEAPON; }, fovFor,
  playEmote, stopEmote, setTouch, leave, enter, teleport: (x, z, face) => { G.pos.set(x, 0, z); if (face != null) G.face = face; G.vel.set(0, 0, 0); G.camT = null; }, TPC, COD,
  get gunGlb() { return !!BUILT?.gunGlb; }, probe: null, camHook: null, aimCU: null, aimCL: null, proc: false,
};
export default { enter, leave, debug };
