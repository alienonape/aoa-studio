// [2026-10-27] The Voids fren + its "NUKE" emote (Alien Frens tab). Picking the Voids card plays this once:
//   1. the current scene, NO avatars, the camera slowly sways left / right
//   2. a nuke goes off behind the spot: flash, fireball + mushroom cloud, shockwave + dust wall; the scenery is scorched and
//      every prop is blown apart (heavy camera shake); the Studio's HTML UI glitches (shake, RGB split, slices) with it
//   3. smoke fills everything
//   4. the smoke clears: the alien and the Voids fren just stand there, untouched, deadpan (subtle idle only)
// Everything here is a pure function of the emote clock t (s), so live play, setTime() previews and exports sample it alike.
// No three.js import: main.js passes THREE in (also lets node import this file for the SFX tools: NUKE / NUKE_CUES / NUKE_BURSTS).
// SFX: ORIGINAL, procedurally synthesized (tools/voids/nuke_sfx.py → assets/sfx/nuke_*.mp3), cued on the emote clock below.

// ── timeline (seconds on the emote clock). Tweak here. ──
export const NUKE = {
  DUR: 9.0,                 // emote length; after it the ending holds (idle) for as long as the Voids fren is out
  BOOM: 2.0,                // detonation: flash + fireball
  DIST: 150,                // blast distance behind the spot (m, along the camera's view direction)
  SPEED: 210,               // shockwave speed (m/s) → reaches the spot at BOOM + DIST / SPEED ≈ 2.71 s
  CLOUD: 2.2,               // mushroom cloud scale
  TILT: 17,                  // camera jolts up this many degrees to the cloud after the shockwave
  GLITCH: [2.0, 4.35],      // UI glitch window (bursts below)
  SMOKE_IN: [3.3, 4.9],     // smoke rises to full cover
  REVEAL: 5.2,              // avatars switched on (still fully hidden by the smoke)
  SMOKE_OUT: [5.5, 7.7],    // smoke clears
  SWAY: { deg: 2.6, period: 6.5 },
};
NUKE.HIT = NUKE.BOOM + NUKE.DIST / NUKE.SPEED;
// UI glitch bursts: [start, length, strength 0..1] (the glitch SFX crackles are rendered from this same list)
export const NUKE_BURSTS = [[2.02, 0.2, 1], [2.3, 0.09, 0.7], [2.71, 0.32, 1], [3.1, 0.11, 0.85], [3.28, 0.17, 0.9], [3.55, 0.07, 0.6], [3.72, 0.15, 0.8], [3.98, 0.09, 0.55], [4.15, 0.13, 0.45]];   // big one = shockwave hit
// SFX cues on the emote clock: [t, key, gain]
// [2026-10-30] sound = the AoA GLOBAL EMERGENCY ALERT teaser's sound design (tools/voids/emergency_sfx.py): teaser drone/pulses/riser +
// dropout (rumble), teaser BRAAM over the detonation (boom), teaser glitch stutters + alarm breakup (glitch), signal-lost hiss → calm
// Studio bed (reveal). Debris stays the original. Old files nuke_{rumble,boom,glitch,wind}.mp3 are kept but no longer cued.
export const NUKE_SFX_FILES = { rumble: 'assets/sfx/em_rumble.mp3', boom: 'assets/sfx/em_boom.mp3', glitch: 'assets/sfx/em_glitch.mp3', debris: 'assets/sfx/nuke_debris.mp3', reveal: 'assets/sfx/em_reveal.mp3' };
export const NUKE_CUES = [[0.35, 'rumble', 0.85], [NUKE.BOOM, 'boom', 0.85], [NUKE.GLITCH[0], 'glitch', 0.5], [NUKE.HIT - 0.08, 'debris', 0.45], [5.0, 'reveal', 0.55]];
// ── ending (the user may refine it later: keep it all here) ──
// alienPose: the alien's pose while the Voids fren is out; ruins: keep the scorched / emptied scene after the smoke clears
// (false = the scene comes back as it was at the reveal); haze: smoke left in the air after the reveal (0..1);
// blinks: Voids fren blink times (s) during the deadpan hold.
// patch: keep a round piece of deck under them (v1) — false = nothing is left, they float (v2, approved 2026-10-27);
// hover: { h: height (m), amp: bob (m), period (s) } while floating; pedestal: Studio's floor rings stay on after the reveal
export const NUKE_ENDING = { alienPose: 'idle', ruins: true, haze: 0.14, blinks: [7.9, 10.6, 14.2], patch: false, hover: { h: 0.25, amp: 0.03, period: 2.8 }, pedestal: false,
  // zero-g (v3): ease in from the smoke clear; drift (m) + tumble (deg) per axis, slow sines with per-avatar phases;
  // limbs: weightless pose weight (arms float out, legs bent / dangling); bits: floating debris + dust around them
  zeroG: { on: true, ease: [5.2, 7.2], drift: [0.07, 0.06, 0.05], tumble: { pitch: 4, roll: 3.5, yaw: 7 }, period: [7.3, 5.9, 8.7], limbs: 1, bits: 36,
    // v5: no limb clipping — the pair drift apart (spread m each, alien → +x, Voids → −x) and each one's inner arm (facing the
    // other) floats lower and more forward (hand out past the hip, never across the body); outer arms float wider of the torso
    spread: 0.3 },
  // v4: reveal camera — both avatars (incl. full drift / tumble / bob / raised-arm range = pad, m) are fitted into the largest
  // UI-free rect of the page (player card, links, Frens panel, bars…), eased in under the smoke; margin in CSS px
  frame: { on: true, ease: [5.2, 5.6], pad: { x: 0.42, top: 0.32, bottom: 0.06, z: 0.3 }, margin: 14 } };
// floating offset (m) of both avatars at emote time t (0 before the reveal / when the patch is kept)
export const nukeHover = (t) => { const H = NUKE_ENDING.hover; if (NUKE_ENDING.patch || !H || t < NUKE.REVEAL) return 0;
  return H.h + H.amp * Math.sin((2 * Math.PI * (t - NUKE.REVEAL)) / H.period); };
// zero-g body motion for avatar `k` (0 = alien, 1 = Voids): { w, p: [x, y, z] m, r: [pitch, yaw, roll] deg }
export function zeroG(t, k) {
  const Z = NUKE_ENDING.zeroG; if (!Z?.on || NUKE_ENDING.patch || t < NUKE.REVEAL) return { w: 0, p: [0, 0, 0], r: [0, 0, 0] };
  const w = ramp(t, Z.ease[0], Z.ease[1]), u = t - NUKE.REVEAL, ph = 1.7 + k * 2.3;
  const sn = (i, a) => Math.sin((2 * Math.PI * u) / (Z.period[i % 3] * (1 + 0.13 * k)) + ph * (i + 1) + a) * 0.7 + Math.sin((2 * Math.PI * u) / (Z.period[(i + 1) % 3] * 1.9) + ph * 0.5 * i) * 0.3;
  const T = Z.tumble;
  const sp = (Z.spread || 0) * w * (k ? -1 : 1);
  return { w, p: Z.drift.map((a, i) => a * sn(i, 0.4) * w + (i ? 0 : sp)), r: [T.pitch * sn(3, 1) * w, T.yaw * sn(4, 2) * w, T.roll * sn(5, 3) * w] };
}
// weightless limbs, blended over the current pose by weight w (any Poser rig; no finger poses → fine on the ring-less Voids rig)
const _zq = new Map();
export function zeroGLimbs(P, t, k, w) {
  if (!(w > 0.001)) return;
  const names = ['upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r', 'clavicle_l', 'clavicle_r', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'];
  _zq.clear(); for (const n of names) if (P.b[n]) _zq.set(n, P.b[n].quaternion.clone());
  const u = t - NUKE.REVEAL + k * 3.1, s = (f, a) => Math.sin(u * f + a + k);
  for (const [sd, o] of [['l', 0], ['r', 1.9]]) {
    // arms drift up / out from the body, elbows soft; slow independent drift
    // inner arm (alien's right / Voids' left faces the other avatar): forward + a little out, clear of the torso and of the other one
    if (sd === (k ? 'l' : 'r')) P.arm(sd, [0.55 + 0.05 * s(0.6, o), -0.55 + 0.06 * s(0.45, o + 1), 0.32 + 0.05 * s(0.5, o + 2)], [0.42 + 0.04 * s(0.55, o + 3), -0.28 + 0.06 * s(0.55, o + 3), 0.62], null, 6 + 3 * s(0.5, o));
    else P.arm(sd, [0.7 + 0.08 * s(0.6, o), -0.45 + 0.1 * s(0.45, o + 1), 0.22 + 0.08 * s(0.5, o + 2)], [0.6, -0.05 + 0.1 * s(0.55, o + 3), 0.55 + 0.08 * s(0.4, o)], null, 6 + 3 * s(0.5, o));
    // legs bent, dangling, one a little more than the other
    const b = sd === 'l' ? 0.22 : 0.34;
    P.leg(sd, [0.1 + 0.03 * s(0.5, o), -1, b + 0.08 * s(0.42, o + 1)], [0.06, -1, -0.38 - 0.1 * s(0.47, o + 2) - b * 0.4]);
  }
  P.spine([1, 0, 0], 4 + 1.5 * s(0.4, 0.5)); P.head([1, 0, 0], -2 + 1.2 * s(0.33, 1)); P.head([0, 0, 1], 2 * s(0.27, 2));
  for (const [n, q] of _zq) { const b = P.b[n]; b.quaternion.copy(q.slerp(b.quaternion, w)); }
}

// ── The Voids rig → the Studio's UE-mannequin bone names (the shared Poser drives frens by these names) ──
// (glTF names: 'Left shoulder' etc.; GLTFLoader may turn spaces into '_', so names are matched with spaces/'_' folded)
const VB = { hips: 'pelvis', spine: 'spine_01', chest: 'spine_03', neck: 'neck_01', head: 'head' };
for (const [s, S] of [['l', 'Left'], ['r', 'Right']]) {
  Object.assign(VB, { [`${S} shoulder`]: `clavicle_${s}`, [`${S} arm`]: `upperarm_${s}`, [`${S} elbow`]: `lowerarm_${s}`, [`${S} wrist`]: `hand_${s}`,
    [`${S} leg`]: `thigh_${s}`, [`${S} knee`]: `calf_${s}`, [`${S} ankle`]: `foot_${s}`, [`${S} toe`]: `ball_${s}` });
  const U = s.toUpperCase();
  for (const [v, f] of [['IndexFinger', 'index'], ['MiddleFinger', 'middle'], ['LittleFinger', 'pinky']]) for (const j of [1, 2, 3]) VB[`${v}${j} ${U}`] = `${f}_0${j}_${s}`;
  for (const j of [0, 1, 2]) VB[`Thumb${j} ${U}`] = `thumb_0${j + 1}_${s}`;
}
const fold = (n) => String(n).replace(/[\s_]+/g, ' ').trim().toLowerCase();
const VBF = Object.fromEntries(Object.entries(VB).map(([k, v]) => [fold(k), v]));
export function voidsRename(root) {
  let n = 0; root.traverse((o) => { if (!o.isBone) return; const m = VBF[fold(o.name)]; if (m) { o.name = m; n++; } }); return n;
}
// Voids idle: arms down out of the T-pose, relaxed fingers (3 + thumb, no ring finger on this rig), slow breathing, still head.
export function voidsIdle(P, t) {
  const br = Math.sin(t * 1.5);
  P.spine([1, 0, 0], 1 + br * 0.8); P.head([1, 0, 0], 1.5 + Math.sin(t * 0.7) * 0.8); P.head([0, 1, 0], Math.sin(t * 0.33) * 2.5);
  P.pelvis([0, 0, 1], Math.sin(t * 0.5) * 0.8);
  P.arm('l', [0.2, -1, 0.0], [0.1, -1, 0.16 + br * 0.02], null, -4); P.arm('r', [0.2, -1, 0.0], [0.1, -1, 0.16 - br * 0.02], null, -4);   // v5: elbows just clear of the torso
  for (const s of ['l', 'r']) curl(P, s, 16);
  P.leg('l', [0.07, -1, 0.02], [0.05, -1, -0.02]); P.leg('r', [0.07, -1, 0.02], [0.05, -1, -0.02]);
}
function curl(P, s, deg) {
  if (!P.b[`index_01_${s}`] || !P.b[`pinky_01_${s}`] || !P.b[`middle_01_${s}`]) return;
  const { n } = P.handFrame(s);
  for (const [f, k] of [['index', 0.8], ['middle', 1], ['pinky', 1.25]]) {
    if (!P.b[`${f}_02_${s}`]) continue;
    const fd = P.pos(`${f}_02_${s}`).sub(P.pos(`${f}_01_${s}`)).normalize(), ax = fd.clone().cross(n).normalize();
    [1, 1.1, 0.8].forEach((w, i) => P.worldRotateAxis(`${f}_0${i + 1}_${s}`, ax, deg * k * w * Math.PI / 180));
  }
}

// ── helpers ──
const cl = (x) => Math.min(1, Math.max(0, x)), sm = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
const ramp = (t, a, b) => sm((t - a) / (b - a));
const hash = (a, b = 0, c = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };
const nz = (t, s) => Math.sin(t * 13.1 + s) * 0.5 + Math.sin(t * 23.7 + s * 2.1) * 0.3 + Math.sin(t * 41.3 + s * 3.7) * 0.2;   // cheap smooth noise −1..1
export function smokeLevel(t) {
  const { SMOKE_IN: i, SMOKE_OUT: o } = NUKE; if (t < i[0]) return 0;
  return Math.max(ramp(t, i[0], i[1]) * (1 - ramp(t, o[0], o[1])), t > o[0] ? NUKE_ENDING.haze * ramp(t, o[0], o[1]) : 0);
}
export const flashLevel = (t) => (t < NUKE.BOOM ? 0 : Math.exp(-(t - NUKE.BOOM) * 4.5) + (t > NUKE.HIT ? 0.35 * Math.exp(-(t - NUKE.HIT) * 6) : 0));
export function shakeAmp(t) {
  let a = 0.006 * ramp(t, 0.3, NUKE.BOOM);                                             // ground tremor build-up
  if (t > NUKE.BOOM) a += 0.02 * Math.exp(-(t - NUKE.BOOM) * 2);
  if (t > NUKE.HIT) a += 0.16 * Math.exp(-(t - NUKE.HIT) * 1.25);                      // shockwave
  return a * (1 - ramp(t, 5.2, 6.2));
}

// ── canvas textures ──
function cloudTex(THREE, seed = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  for (let i = 0; i < 26; i++) { const r = 14 + hash(i, seed) * 30, px = 64 + (hash(i, seed, 1) - 0.5) * 60, py = 64 + (hash(i, seed, 2) - 0.5) * 60;
    const g = x.createRadialGradient(px, py, 0, px, py, r); const a = 0.25 + hash(i, seed, 3) * 0.3, l = 200 + hash(i, seed, 4) * 55 | 0;
    g.addColorStop(0, `rgba(${l},${l},${l},${a})`); g.addColorStop(1, `rgba(${l},${l},${l},0)`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  x.globalCompositeOperation = 'destination-in'; const m = x.createRadialGradient(64, 64, 20, 64, 64, 64); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = m; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTex(THREE) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,240,210,0.8)'); g.addColorStop(0.55, 'rgba(255,170,80,0.25)'); g.addColorStop(1, 'rgba(255,120,40,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function ringTex(THREE) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 80, 128, 128, 128); g.addColorStop(0, 'rgba(255,200,140,0)'); g.addColorStop(0.8, 'rgba(255,230,190,0.9)'); g.addColorStop(0.9, 'rgba(255,170,90,0.5)'); g.addColorStop(1, 'rgba(255,140,60,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ── the 3D effect ──
// ctx: { THREE, scene, camera, envGroup, renderer, canvas }
export function createNuke(ctx) {
  const { THREE, scene, camera, envGroup, renderer } = ctx;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const root = new THREE.Group(); root.name = 'voids-nuke'; root.visible = false; scene.add(root);
  const cloud = [cloudTex(THREE, 1), cloudTex(THREE, 2), cloudTex(THREE, 3)], glow = glowTex(THREE);
  const spr = (map, add, order = 6) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, ...(add ? { blending: THREE.AdditiveBlending } : {}) })); m.renderOrder = order; root.add(m); return m; };
  // mushroom cloud
  const fire = spr(glow, true, 7), capGlow = spr(glow, true, 7);
  const cap = Array.from({ length: 40 }, (_, i) => spr(cloud[i % 3], false)), stem = Array.from({ length: 16 }, (_, i) => spr(cloud[i % 3], false)), skirt = Array.from({ length: 26 }, (_, i) => spr(cloud[i % 3], false));
  // shockwave: ground ring + faint dome + dust wall
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: ringTex(THREE), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5; root.add(ring);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc890, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
  dome.renderOrder = 5; root.add(dome);
  const dust = Array.from({ length: 34 }, (_, i) => spr(cloud[i % 3], false, 8));
  // debris rocks
  const ND = 110, rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x2a221c, roughness: 1, emissive: 0x401000, emissiveIntensity: 0.6 }), ND);
  rock.frustumCulled = false; rock.renderOrder = 4; root.add(rock);
  const embers = Array.from({ length: 40 }, () => spr(glow, true, 9));
  // deck planks (the deck mesh's own material, set at capture) + the round patch that survives under the avatars
  const NP = 70, plank = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.07, 0.22), rock.material, NP); plank.frustumCulled = false; root.add(plank);
  const NB = Math.max(0, NUKE_ENDING.zeroG?.bits | 0), bits = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x3a2e26, roughness: 1, emissive: 0x2a0c00, emissiveIntensity: 0.5 }), Math.max(1, NB));
  bits.frustumCulled = false; bits.count = 0; root.add(bits);
  const motes = Array.from({ length: Math.round(NB * 0.6) }, () => spr(glow, true, 9));
  const patch = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.25, 0.3, 28), rock.material); patch.receiveShadow = true; root.add(patch);
  // smoke: world billows + a full-screen smoke layer on the camera
  const billow = Array.from({ length: 34 }, (_, i) => spr(cloud[i % 3], false, 10));
  const smokeMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false,
    uniforms: { uA: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Color(0x6a625a) }, uAsp: { value: 1 } },
    // [2026-10-31] screen-space: the 1x1 plane is drawn straight in clip space (-1..1), so the layer always covers the WHOLE
    // viewport whatever the camera does (layout zoom down to 0.3, view offset, env-plate cameras, export aspect); noise is
    // aspect-corrected so it doesn't stretch. (Was a camera-attached plane sized from fov × 3 → hard-edged brown box on tablets / foldables.)
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }',
    fragmentShader: `uniform float uA; uniform float uT; uniform vec3 uC; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * n(p); p *= 2.03; a *= 0.5; } return v; }
      uniform float uAsp;
      void main(){ vec2 p = vec2(vUv.x * uAsp, vUv.y) * 1.25 + vec2(1.0, 1.15); float d = fbm(p + vec2(uT * 0.12, -uT * 0.25) + fbm(p * 0.7 - uT * 0.05));
        float a = clamp(uA * 1.25 - (1.0 - d) * (1.0 - uA) * 1.4, 0.0, 1.0); vec3 c = uC * (0.75 + 0.5 * d); gl_FragColor = vec4(c, a); }` });
  const smokeQuad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), smokeMat); smokeQuad.renderOrder = 999; smokeQuad.frustumCulled = false; smokeQuad.visible = false;
  const blastLight = new THREE.DirectionalLight(0xffb070, 0);
  root.add(blastLight, blastLight.target);
  const dm = new THREE.Object3D(), tmpQ = new THREE.Quaternion();

  let S = null;   // captured scene state while the emote owns it
  function capture(t0cam) {
    const r = envGroup.children[0] || null;
    // blast point: DIST m behind the stage along the camera's horizontal view direction, on the stage's ground level
    const tgt = ctx.target(), fwd = tgt.clone().sub(camera.position).setY(0).normalize(); if (!isFinite(fwd.x) || fwd.lengthSq() < 0.5) fwd.set(0, 0, -1);
    const side = V(-fwd.z, 0, fwd.x), ground = ctx.ground();
    const blast = tgt.clone().setY(ground).addScaledVector(fwd, NUKE.DIST).addScaledVector(side, NUKE.DIST * 0.03);   // just right of the avatars: clear of the desktop player card (top-left)
    const meshes = [], mats = new Map(), S0 = {};
    if (r) { r.updateMatrixWorld(true); r.traverse((o) => { if (!o.isMesh) return;
      const box = new THREE.Box3().setFromObject(o), c = box.getCenter(V()), size = box.getSize(V()).length();
      // landscape / cliffs stay (scorched), and so does whatever the avatars stand on (the one patch the nuke "missed")
      const under = box.intersectsBox(new THREE.Box3(tgt.clone().setY(ground - 2).add(V(-1.6, 0, -1.6)), tgt.clone().setY(ground + 1).add(V(1.6, 0, 1.6))));
      // landscape / cliffs / big rocks stay (scorched); the deck the avatars stand on shatters (planks) — except the one round
      // patch right under them (the gag: the nuke "missed" that spot); every other prop is blown away from the blast
      const big = /landscape|cliff|rock_(medium|flat)/i.test(o.name || '') || size > 120, deck = !big && under;
      if (deck && !S0.deckMat) S0.deckMat = [].concat(o.material)[0];
      const d = c.clone().setY(blast.y).distanceTo(blast), i = meshes.length;
      const away = c.clone().sub(blast).setY(0).normalize();
      meshes.push({ o, p: o.position.clone(), q: o.quaternion.clone(), vis: o.visible, c, size, big, deck, ta: NUKE.BOOM + d / NUKE.SPEED, away,
        v: Math.min(28, Math.max(5, 70 / (size + 2))) * (0.7 + 0.6 * hash(i, 7)), up: 0.35 + 0.5 * hash(i, 8), ax: V(hash(i, 1) - 0.5, hash(i, 2) - 0.5, hash(i, 3) - 0.5).normalize(), w: 1.5 + 4 * hash(i, 4) });
      for (const m of [].concat(o.material)) if (m && !mats.has(m)) mats.set(m, { color: m.color?.clone(), emissive: m.emissive?.clone(), ei: m.emissiveIntensity, hasEM: !!m.emissiveMap }); }); }
    // debris spawn points (around the spot, mostly on the blast side) + launch times
    const deb = Array.from({ length: ND }, (_, i) => { const a = (hash(i, 11) - 0.5) * Math.PI * 1.6, rr = 3 + 45 * hash(i, 12) ** 1.4;
      const p = tgt.clone().setY(ground).addScaledVector(fwd, Math.cos(a) * rr).addScaledVector(side, Math.sin(a) * rr);
      return { p, ta: NUKE.BOOM + p.clone().setY(blast.y).distanceTo(blast) / NUKE.SPEED, away: p.clone().sub(blast).setY(0).normalize(), v: 8 + 16 * hash(i, 13), up: 4 + 9 * hash(i, 14), s: 0.06 + 0.35 * hash(i, 15) ** 2, ax: V(hash(i, 16) - 0.5, 1, hash(i, 17) - 0.5).normalize(), w: 3 + 8 * hash(i, 18) }; });
    // planks (deck material) + the surviving patch under the avatars
    if (S0.deckMat) { const tex = S0.deckMat.map || S0.deckMat.emissiveMap || null;   // own materials (the deck's shader hooks / lightmap UVs stay on the deck)
      plank.material = new THREE.MeshStandardMaterial({ map: tex, color: 0x2a1d14, roughness: 1, emissive: 0x501800, emissiveIntensity: 0.25 });
      patch.material = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.55, color: 0x999999, roughness: 0.9 }); }
    patch.visible = false; patch.position.copy(tgt).setY(ground - 0.16);
    const fog = scene.fog;
    S = { r, deck: !!S0.deckMat, tDeck: NUKE.BOOM + tgt.clone().setY(blast.y).distanceTo(blast) / NUKE.SPEED, blast, fwd, side, tgt: tgt.clone(), ground, meshes, mats, deb, fog, fog0: fog ? { c: fog.color.clone(), near: fog.near, far: fog.far } : null,
      exp: renderer.toneMappingExposure, bgI: scene.backgroundIntensity, envI: scene.environmentIntensity };
    if (!camera.parent) scene.add(camera);
    camera.add(smokeQuad);
  }
  function restore() {
    if (!S) return;
    for (const m of S.meshes) { m.o.position.copy(m.p); m.o.quaternion.copy(m.q); m.o.visible = m.vis; }
    for (const [m, s] of S.mats) { if (s.color) m.color.copy(s.color); if (s.emissive) m.emissive.copy(s.emissive); m.emissiveIntensity = s.ei; }
    if (S.fog && S.fog0 && scene.fog === S.fog) { S.fog.color.copy(S.fog0.c); S.fog.near = S.fog0.near; S.fog.far = S.fog0.far; }
    if (scene.fog === S.fog) { renderer.toneMappingExposure = S.exp; scene.backgroundIntensity = S.bgI; scene.environmentIntensity = S.envI; }
    camera.remove(smokeQuad); root.visible = false; patch.visible = false; bits.count = 0; if (plank.material !== rock.material) { plank.material.dispose(); patch.material.dispose(); } plank.material = patch.material = rock.material; S = null;
  }
  const COOL = new THREE.Color().setRGB(0.3, 0.22, 0.17), CHAR = new THREE.Color(0x0d0a08), EMB = new THREE.Color(0xff5a10), SMK = new THREE.Color(0x6a625a), tmpC = new THREE.Color();
  const p0 = V(), p1 = V();
  // t = emote clock; returns { avatars: bool (show the avatars) }
  function update(t) {
    if (!S || (envGroup.children[0] || null) !== S.r) { restore(); capture(); }
    root.visible = true;
    const B = NUKE.BOOM, u = t - B, sl = smokeLevel(t), fl = flashLevel(t);
    const ruinsT = NUKE_ENDING.ruins ? t : Math.min(t, NUKE.REVEAL - 0.01);
    // scenery: scorch (all materials), blow the props apart (props hidden once they are gone / under the smoke)
    const sc = ramp(ruinsT, B + 0.15, B + 1.1);
    for (const [m, s] of S.mats) {
      if (s.color) m.color.copy(s.color).lerp(CHAR, 0.96 * sc);
      if (s.emissive && !s.hasEM) { const e = sc * (0.25 + 0.75 * Math.exp(-Math.max(0, ruinsT - B - 1) * 0.4)); m.emissive.copy(s.emissive).lerp(EMB, e); m.emissiveIntensity = (s.ei ?? 1) * (1 - e) + 0.35 * e; }
      else if (s.hasEM) { m.emissive.copy(s.emissive).lerp(EMB, 0.35 * sc); m.emissiveIntensity = (s.ei ?? 1) * (1 - 0.93 * sc); }
    }
    for (const m of S.meshes) {
      const k = ruinsT - m.ta; m.o.position.copy(m.p); m.o.quaternion.copy(m.q); m.o.visible = m.vis;
      if (k <= 0) continue;
      if (m.big) { const j = 0.25 * Math.exp(-k * 3) * Math.sin(k * 60); m.o.position.y += j; continue; }   // landscape / cliffs: shudder, stay (scorched)
      if (m.deck) { if (k > 0.12) m.o.visible = false; else m.o.position.y += 0.3 * Math.sin(k * 90); continue; }   // the deck shatters (planks), in the white-out
      if (k > 2.4) { m.o.visible = false; continue; }
      const parent = m.o.parent; parent.updateMatrixWorld(true);
      p0.copy(m.p).applyMatrix4(parent.matrixWorld);
      p1.copy(p0).addScaledVector(m.away, m.v * k).add(V(0, m.v * m.up * k - 4.9 * k * k, 0));
      m.o.position.copy(parent.worldToLocal(p1));
      m.o.quaternion.premultiply(tmpQ.setFromAxisAngle(m.ax, m.w * k));
    }
    // light / exposure / background
    renderer.toneMappingExposure = S.exp * (1 + 9 * fl) * (1 - 0.35 * sl);
    scene.backgroundIntensity = S.bgI * (1 - 0.92 * sl) * (1 - 0.65 * sc) + 2.5 * fl;   // flash lights the sky; ruins: a darker sky
    blastLight.position.copy(S.blast).add(V(0, 30, 0)); blastLight.target.position.copy(S.tgt);
    blastLight.intensity = t < B ? 0 : 14 * Math.exp(-u * 3) + Math.max(1.6 * Math.exp(-u * 0.5), 0.7 * sc) * (1 - sl);   // ruins keep a low orange glow
    if (S.fog && scene.fog === S.fog) { const f0 = S.fog0; S.fog.color.copy(f0.c).lerp(SMK, Math.min(1, sl * 1.6 + 0.25 * sc)); S.fog.near = f0.near * (1 - sl); S.fog.far = Math.max(1.2, f0.far * (1 - sl) ** 3 + 1.2 * sl); }
    // mushroom cloud (in the blast's frame)
    const bp = S.blast, show = u > 0, CS = NUKE.CLOUD;
    const e1 = 1 - Math.exp(-Math.max(0, u) * 0.75), heat = Math.exp(-Math.max(0, u) * 1.3), H = (4 + 24 * e1) * CS, R = (5 + 17 * e1) * CS;
    fire.visible = show; fire.position.copy(bp).add(V(0, 4 + H * 0.55, 0)); fire.scale.setScalar((25 + 55 * e1 + 60 * Math.exp(-u * 6)) * CS); fire.material.opacity = cl(0.06 + 1.1 * heat) * (1 - sl * 0.8);
    capGlow.visible = show; capGlow.position.copy(bp).add(V(0, H, 0)); capGlow.scale.setScalar(R * 3.2); capGlow.material.opacity = cl(0.3 + heat) * 0.75 * (1 - sl);
    const hot = (k) => tmpC.setRGB(2.2, 1.1, 0.4).lerp(COOL, cl(k));   // fireball → dark smoke-brown (reads against the dusk sky)
    cap.forEach((s, i) => { s.visible = show; const a = (i / cap.length) * Math.PI * 2 + hash(i, 21) * 0.3, rr = R * (0.55 + 0.5 * hash(i, 22)), y = H + (hash(i, 23) - 0.4) * R * 0.7;
      s.position.copy(bp).add(V(Math.cos(a + u * 0.15) * rr, y + Math.sin(a * 3 + u) * 1.2, Math.sin(a + u * 0.15) * rr));
      s.scale.setScalar((6 + 10 * e1) * (0.8 + 0.5 * hash(i, 24)) * CS); s.material.color.copy(hot(u / 1.4 - hash(i, 25) * 0.3 - (y < H ? 0.25 : 0))); s.material.opacity = cl(u * 3) * (1 - sl * 0.7); s.material.rotation = hash(i, 26) * 6 + u * 0.2 * (hash(i, 27) - 0.5); });
    stem.forEach((s, i) => { s.visible = show; const f = i / (stem.length - 1); s.position.copy(bp).add(V((hash(i, 31) - 0.5) * 2.5 * CS, f * H * 0.92, (hash(i, 32) - 0.5) * 2.5 * CS));
      s.scale.setScalar((3.5 + 6 * e1) * (1.2 - 0.5 * f) * CS); s.material.color.copy(hot(u / 1.5 - f * 0.4)); s.material.opacity = cl(u * 4 - f * 1.5) * (1 - sl * 0.7); s.material.rotation = hash(i, 33) * 6; });
    skirt.forEach((s, i) => { s.visible = show; const a = (i / skirt.length) * Math.PI * 2, rr = (6 + 55 * (1 - Math.exp(-Math.max(0, u) * 0.9))) * CS;
      s.position.copy(bp).add(V(Math.cos(a) * rr, 1.5 + 3 * hash(i, 41), Math.sin(a) * rr)); s.scale.setScalar((9 + 9 * e1) * CS); s.material.color.setRGB(0.1, 0.075, 0.06); s.material.opacity = cl(u * 2) * 0.6 * (1 - sl * 0.6); s.material.rotation = hash(i, 42) * 6; });
    // shockwave ring + dome + dust wall rolling toward (and past) the camera
    const rw = Math.max(0.01, NUKE.SPEED * u), camD = camera.position.clone().setY(bp.y).distanceTo(bp);
    ring.visible = dome.visible = show && rw < camD + 40; ring.position.copy(bp).setY(S.ground + 0.15); ring.scale.setScalar(rw); ring.material.opacity = cl(1.4 - rw / (camD + 40)) * 0.9;
    dome.position.copy(bp).setY(S.ground); dome.scale.setScalar(rw); dome.material.opacity = 0.09 * cl(1.2 - rw / (camD + 40));
    dust.forEach((s, i) => { const a = (hash(i, 51) - 0.5) * 1.3, r2 = rw - 3 - 8 * hash(i, 52); s.visible = show && r2 > 0 && r2 < camD + 25;
      const dir = S.fwd.clone().negate().multiplyScalar(Math.cos(a)).addScaledVector(S.side, Math.sin(a));
      s.position.copy(bp).addScaledVector(dir, r2).setY(S.ground + 1 + 6 * hash(i, 53)); s.scale.setScalar(8 + 10 * hash(i, 54)); s.material.color.setRGB(0.5, 0.42, 0.34);
      s.material.opacity = 0.8 * cl((camD + 25 - r2) / 20) * cl(r2 / 10); s.material.rotation = hash(i, 55) * 6 + u; });
    // debris rocks + embers
    for (let i = 0; i < ND; i++) { const d = S.deb[i], k = t - d.ta;
      if (k <= 0 || k > 3.2) { dm.position.set(0, -1e4, 0); dm.scale.setScalar(0.0001); }
      else { dm.position.copy(d.p).addScaledVector(d.away, d.v * k); dm.position.y += d.up * k - 4.9 * k * k; if (dm.position.y < S.ground - 2) dm.scale.setScalar(0.0001); else dm.scale.setScalar(d.s); dm.quaternion.setFromAxisAngle(d.ax, d.w * k); }
      dm.updateMatrix(); rock.setMatrixAt(i, dm.matrix); }
    rock.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < NP; i++) { const d = S.deb[i], k = ruinsT - S.tDeck - 0.1 + 0.08 * hash(i, 91);
      if (!S.deck || k <= 0 || k > 3.5) { dm.position.set(0, -1e4, 0); dm.scale.setScalar(0.0001); }
      else { const a = hash(i, 92) * Math.PI * 2, r0 = 1.6 + 9 * hash(i, 93);
        dm.position.copy(S.tgt).setY(S.ground).addScaledVector(S.fwd, Math.cos(a) * r0).addScaledVector(S.side, Math.sin(a) * r0);
        dm.position.addScaledVector(S.fwd, -(10 + 14 * hash(i, 94)) * k); dm.position.y += (3 + 7 * hash(i, 95)) * k - 4.9 * k * k;
        dm.scale.set(0.6 + 1.6 * hash(i, 96), 1, 1); dm.quaternion.setFromAxisAngle(d.ax, (2 + 6 * hash(i, 97)) * k); }
      dm.updateMatrix(); plank.setMatrixAt(i, dm.matrix); }
    plank.instanceMatrix.needsUpdate = true;
    patch.visible = NUKE_ENDING.patch && S.deck && ruinsT > S.tDeck + 0.12;
    // zero-g: debris bits + glowing dust motes hanging around the pair, drifting / spinning slowly
    { const zw = zeroG(t, 0).w, u2 = t - NUKE.REVEAL; bits.count = zw > 0 ? NB : 0;
      for (let i = 0; i < bits.count; i++) { const a = hash(i, 101) * Math.PI * 2, r0 = 0.7 + 2.6 * hash(i, 102), y0 = -0.3 + 2.6 * hash(i, 103);
        dm.position.copy(S.tgt).setY(S.ground + y0 + 0.08 * Math.sin(u2 * (0.3 + 0.4 * hash(i, 104)) + i)).addScaledVector(S.fwd, Math.cos(a + u2 * 0.03 * (hash(i, 105) - 0.5)) * r0 - 0.4).addScaledVector(S.side, Math.sin(a) * r0 * 1.3);
        dm.scale.setScalar((0.012 + 0.05 * hash(i, 106) ** 2) * zw); dm.quaternion.setFromAxisAngle(V(hash(i, 107) - 0.5, 1, hash(i, 108) - 0.5).normalize(), u2 * (0.3 + 0.8 * hash(i, 109)) + i);
        dm.updateMatrix(); bits.setMatrixAt(i, dm.matrix); }
      bits.instanceMatrix.needsUpdate = true;
      motes.forEach((m, i) => { m.visible = zw > 0; if (!m.visible) return; const a = hash(i, 111) * Math.PI * 2, r0 = 0.5 + 2.2 * hash(i, 112);
        m.position.copy(S.tgt).setY(S.ground + 0.1 + 2.4 * hash(i, 113) + 0.05 * Math.sin(u2 * 0.5 + i)).addScaledVector(S.fwd, Math.cos(a) * r0 - 0.3).addScaledVector(S.side, Math.sin(a) * r0 * 1.3);
        m.scale.setScalar(0.03 + 0.05 * hash(i, 114)); m.material.color.setRGB(1, 0.6, 0.3); m.material.opacity = zw * (0.35 + 0.35 * Math.sin(u2 * (0.8 + hash(i, 115)) + i * 2) ** 2); }); }
    embers.forEach((s, i) => { const d = S.deb[i * 2 % ND], k = t - d.ta - 0.05; s.visible = k > 0 && k < 2.2;
      if (!s.visible) return; s.position.copy(d.p).addScaledVector(d.away, d.v * 1.2 * k); s.position.y += d.up * 1.3 * k - 3 * k * k + 0.5; s.scale.setScalar(0.25 + 0.4 * hash(i, 61)); s.material.color.setRGB(1, 0.55, 0.2); s.material.opacity = (1 - k / 2.2) * (1 - sl); });
    // smoke: billows around the spot + the full-screen layer
    billow.forEach((s, i) => { const a = hash(i, 71) * Math.PI * 2, r0 = 1.2 + 7 * hash(i, 72), out = Math.max(0, t - NUKE.SMOKE_OUT[0]) * (1.2 + 2 * hash(i, 73));
      const lv = cl(sl * 1.3 - hash(i, 74) * 0.3); s.visible = lv > 0.005;
      s.position.copy(S.tgt).setY(S.ground + 0.4 + 2.6 * hash(i, 75) + 0.25 * (t - NUKE.SMOKE_IN[0])).addScaledVector(S.fwd, Math.cos(a) * (r0 + out) - 0.5).addScaledVector(S.side, Math.sin(a) * (r0 + out));
      s.scale.setScalar(3 + 4 * hash(i, 76) + 0.6 * (t - NUKE.SMOKE_IN[0])); s.material.color.copy(SMK).multiplyScalar(0.8 + 0.5 * hash(i, 77)); s.material.opacity = lv * 0.9; s.material.rotation = hash(i, 78) * 6 + t * 0.1 * (hash(i, 79) - 0.5); });
    smokeQuad.visible = sl > 0.003; smokeMat.uniforms.uA.value = Math.min(1, sl * 1.15); smokeMat.uniforms.uT.value = t;
    { const el = renderer.domElement; smokeMat.uniforms.uAsp.value = (el.width || 16) / (el.height || 9); smokeQuad.position.set(0, 0, -0.2); smokeQuad.scale.set(1, 1, 1); }
    return { avatars: t >= NUKE.REVEAL, smoke: sl, flash: fl };
  }
  // camera: slow sway about the orbit target + shake; apply right before the render, undo right after
  const saved = { p: V(), q: new THREE.Quaternion(), on: false };
  function camApply(t) {
    saved.p.copy(camera.position); saved.q.copy(camera.quaternion); saved.on = true;
    const tgt = ctx.target(), a = (NUKE.SWAY.deg * Math.PI / 180) * Math.sin((2 * Math.PI * t) / NUKE.SWAY.period);
    const off = camera.position.clone().sub(tgt).applyAxisAngle(V(0, 1, 0), a); camera.position.copy(tgt).add(off);
    camera.quaternion.premultiply(tmpQ.setFromAxisAngle(V(0, 1, 0), a));
    const tilt = (NUKE.TILT * Math.PI / 180) * ramp(t, NUKE.HIT - 0.05, NUKE.HIT + 0.7) * (1 - ramp(t, 4.4, 5.3));   // jolts up to the mushroom cloud
    if (tilt) camera.quaternion.multiply(tmpQ.setFromAxisAngle(V(1, 0, 0), tilt));
    const A = shakeAmp(t), d = off.length();
    if (A > 0) { camera.position.add(V(nz(t, 1) * A * d * 0.35, nz(t, 2) * A * d * 0.3, nz(t, 3) * A * d * 0.15));
      camera.quaternion.multiply(tmpQ.setFromEuler(new THREE.Euler(nz(t, 4) * A * 0.5, nz(t, 5) * A * 0.5, nz(t, 6) * A * 0.9))); }
    camera.updateMatrixWorld(true);
  }
  function camRestore() { if (!saved.on) return; camera.position.copy(saved.p); camera.quaternion.copy(saved.q); camera.updateMatrixWorld(true); saved.on = false; }
  return { update, restore, camApply, camRestore, get active() { return !!S; }, get debug() { return S; } };
}

// ── UI glitch (HTML panels / buttons): shake, RGB split, slicing, flicker + a scanline / noise-bar overlay and the white flash.
// Temporary: inline styles are removed again outside the glitch window and when the emote stops.
export function createUIGlitch(canvas) {
  let els = null, ov = null, bars = [], flash = null, on = false;
  const pick = () => [...document.querySelectorAll('[class*="lk-"], #lkCount')].filter((el) => !el.contains(canvas) && (el.parentElement === document.body || el.parentElement?.contains(canvas)) && el.getClientRects().length);
  function build() {
    ov = document.createElement('div'); ov.id = 'aoaNukeGlitch';
    ov.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483000;mix-blend-mode:screen;opacity:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.06) 0 1px,transparent 1px 3px)';
    for (let i = 0; i < 7; i++) { const b = document.createElement('div'); b.style.cssText = 'position:absolute;left:0;right:0;height:10px;opacity:0'; ov.appendChild(b); bars.push(b); }
    flash = document.createElement('div'); flash.id = 'aoaNukeFlash'; flash.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483001;background:#fff6e8;opacity:0';
    document.body.append(ov, flash);
  }
  const level = (t) => { let g = 0; for (const [s, l, k] of NUKE_BURSTS) { if (t >= s && t < s + l) g = Math.max(g, k * (0.6 + 0.4 * Math.sin(((t - s) / l) * Math.PI))); }
    if (t >= NUKE.GLITCH[0] && t < NUKE.GLITCH[1]) g = Math.max(g, 0.12 + 0.25 * shakeAmp(t) / 0.16); return g; };
  function clear() { if (els) for (const el of els) { el.style.transform = el.style.filter = el.style.clipPath = el.style.opacity = ''; } if (ov) ov.style.opacity = '0'; if (flash) flash.style.opacity = '0'; on = false; els = null; }
  function update(t) {
    const g = level(t), fl = flashLevel(t);
    if (!ov) build();
    flash.style.opacity = String(Math.min(1, fl * 0.95));
    if (g <= 0) { if (on) clear(); return 0; }
    if (!on) { els = pick(); on = true; }
    const f = Math.floor(t * 30);
    els.forEach((el, i) => {
      const r = (k) => hash(f, i, k) - 0.5, big = hash(f, i, 9) < g * 0.6;
      el.style.transform = `translate(${(r(1) * 46 * g).toFixed(1)}px,${(r(2) * 18 * g).toFixed(1)}px) skewX(${(r(3) * 10 * g).toFixed(1)}deg)`;
      const sp = (3 + 9 * g * (0.5 + hash(f, i, 4))).toFixed(1);
      el.style.filter = `drop-shadow(${sp}px 0 0 rgba(255,0,70,.85)) drop-shadow(-${sp}px 0 0 rgba(0,255,240,.85))${hash(f, i, 5) < 0.25 * g ? ` hue-rotate(${(hash(f, i, 6) * 360) | 0}deg) contrast(1.6)` : ''}`;
      if (big) { const a = hash(f, i, 7) * 70, b = hash(f, i, 8) * (90 - a); el.style.clipPath = `inset(${a.toFixed(0)}% 0 ${b.toFixed(0)}% 0)`; } else el.style.clipPath = '';
      el.style.opacity = hash(f, i, 10) < 0.12 * g ? '0.25' : '';
    });
    ov.style.opacity = String(Math.min(1, g * 1.1));
    bars.forEach((b, i) => { const k = hash(f, i, 31); b.style.opacity = k < g ? '0.85' : '0'; b.style.top = `${(hash(f, i, 32) * 100).toFixed(1)}%`; b.style.height = `${2 + (hash(f, i, 33) * 26) | 0}px`;
      b.style.background = ['#ff0046', '#00fff0', '#ffffff', '#7cff4f'][(hash(f, i, 34) * 4) | 0]; b.style.transform = `translateX(${((hash(f, i, 35) - 0.5) * 60).toFixed(0)}%)`; });
    return g;
  }
  return { update, clear: () => { clear(); if (flash) flash.style.opacity = '0'; } };
}
