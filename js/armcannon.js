// ── AoA LIVING ARM CANNON (js/armory.js weapon) ─────────────────────────────────────────────────────────────────────
// Blender model (tools/armory/armcannon/ → assets/armory/aoa_living_armcannon.glb): the cannon swallows the right forearm
// from the elbow down (origin = elbow, barrel +Z, up +Y, outer/logo side −X, wrist at z = 0.215) plus a set of flesh
// tendrils + glow veins authored on the avatar's upper arm in bind space (they are re-skinned onto the body skeleton here,
// every AoA skin shares the rig + mesh, so the nearest body vertex's weights fit all of them).
// Equip = a "grow" front that sweeps from the elbow to the muzzle (and up the upper arm for the tendrils) with a green
// living edge; the real hand shrinks away as the front passes the wrist. Unequip runs the same front backwards.
// Organic materials (flesh, chitin, tendrils) take the alien's skin colour + metal/rough; frame/teal/logo/glow are fixed.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const CANNON_GLB = 'assets/armory/aoa_living_armcannon.glb';
export const WRIST_Z = 0.215, Z0 = -0.04, Z1 = 0.64;          // grow front range (cannon local z, metres)
const FLESH_LIN = 0.6;                                         // baked flesh albedo (linear) the skin colour is normalised against
const KI_FALLBACK = { 'au.glb': 0xffdc78, 'hulk.glb': 0xa8ff62 };
const ORGANIC = new Set(['flesh', 'chitin']);
let proto = null;

export async function loadCannon() {
  if (proto) return proto;
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(CANNON_GLB);
  let cannon = null, tend = null;
  g.scene.traverse((o) => { if (o.name === 'AoA_LivingArmCannon') cannon = o; if (o.name === 'AoA_ArmCannon_Tendrils') tend = o; });
  if (!cannon) throw new Error('arm cannon node missing');
  g.scene.updateMatrixWorld(true);
  const ud = { ...(cannon.userData || {}), ...(tend?.userData || {}) };
  return (proto = { scene: g.scene, cannon, tend, muzzles: (ud.aoa_muzzles || [[-0.0178, 0.008, 0.572], [0.0178, 0.008, 0.572]]).map((v) => new THREE.Vector3(...v)),
    elbow: new THREE.Vector3(...(ud.aoa_elbow || [-0.4277, 1.2549, -0.065])), shoulder: new THREE.Vector3(...(ud.aoa_shoulder || [-0.1898, 1.2583, -0.062])) });
}

// ── grow / dissolve shader (shared uniforms per instance) ──
function patch(m, U, mode) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFront = mode === 's' ? U.tfront : U.front; sh.uniforms.uTime = U.time;
    sh.vertexShader = (mode === 's' ? 'attribute float aoaS;\n' : '') + 'varying float vAoaS;\nvarying vec3 vAoaP;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  vAoaS = ${mode === 's' ? 'aoaS' : 'position.z'}; vAoaP = position;`);
    sh.fragmentShader = 'uniform float uFront;\nuniform float uTime;\nvarying float vAoaS;\nvarying vec3 vAoaP;\n' +
      'float aoaH(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n' +
      sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float aoaN = aoaH(vAoaP * 150.0) * 0.45 + aoaH(vAoaP * 55.0 + 3.1) * 0.55;
  float aoaD = uFront - vAoaS - aoaN * 0.02;
  if (aoaD < 0.0) discard;
  float aoaE = 1.0 - smoothstep(0.0, 0.03, aoaD);
  totalEmissiveRadiance += vec3(0.486, 1.0, 0.31) * aoaE * (2.2 + 0.8 * sin(uTime * 23.0 + vAoaP.x * 90.0));`);
  };
  m.customProgramCacheKey = () => 'aoa-grow-' + mode;
}

// average colour / metal / rough of the alien's skin material (its maps), so the organic parts read as "the same flesh"
const _avgCache = new WeakMap();
function avgMap(tex) {
  const img = tex?.image; if (!img) return null; if (_avgCache.has(img)) return _avgCache.get(img);
  let r = null;
  try { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 32, 32);
    const d = x.getImageData(0, 0, 32, 32).data; let s = [0, 0, 0], n = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++; }
    if (n) r = s.map((v) => v / n / 255); } catch (e) { r = null; }
  _avgCache.set(img, r); return r;
}
export function skinLook(bodyRoot, file) {
  let skin = null, best = 0;
  bodyRoot?.traverse((o) => { if (o.isSkinnedMesh && o.geometry.attributes.position.count > best) { best = o.geometry.attributes.position.count; skin = o; } });
  const m = skin && [].concat(skin.material)[0];
  const col = new THREE.Color(KI_FALLBACK[String(file || '').toLowerCase()] ?? 0x9aa39a);
  let metal = 0.1, rough = 0.6, env = 0.3;
  if (m) {
    const a = avgMap(m.map); if (a) col.setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace); else if (m.color) col.copy(m.color);
    if (m.map && m.color) col.multiply(m.color);
    const mr = avgMap(m.metalnessMap || m.roughnessMap);
    metal = (m.metalness ?? 0) * (mr ? mr[2] : 1); rough = (m.roughness ?? 1) * (mr ? mr[1] : 1); env = m.envMapIntensity ?? 1;
  }
  return { color: col, metal: THREE.MathUtils.clamp(metal, 0, 1), rough: THREE.MathUtils.clamp(rough, 0.18, 1), env, skin };
}

// ── one instance (player: with tendrils; rack: dormant, no tendrils) ──
export function makeCannon({ tendrils = false } = {}) {
  const P = proto, U = { front: { value: Z1 }, tfront: { value: 1 }, time: { value: 0 } };
  const group = new THREE.Group(); group.name = 'aoa-armcannon';
  const body = P.cannon.clone(true); body.position.set(0, 0, 0); body.quaternion.identity(); body.scale.setScalar(1);
  group.add(body);
  const mats = {};
  const own = (o, mode) => { o.material = [].concat(o.material).map((m) => { const c = m.clone(); c.name = m.name; patch(c, U, mode); (mats[m.name] ||= []).push(c); return c; });
    if (o.material.length === 1) o.material = o.material[0]; o.frustumCulled = false; o.castShadow = false; };
  body.traverse((o) => { if (o.isMesh) own(o, 'z'); });
  for (const m of mats.glow || []) { m.userData.e0 = m.emissiveIntensity; m.toneMapped = false; }
  for (const m of mats.glow_red || []) { m.userData.e0 = m.emissiveIntensity; m.toneMapped = false; }
  const inst = { group, body, mats, U, tendrils: null, grow: 1, muzzles: P.muzzles, tendMats: {}, bodyKey: null };
  inst.wantTendrils = tendrils;
  return inst;
}

// re-skin the authored tendrils onto the current body (sibling of the body mesh, same bind matrix)
export function attachTendrils(inst, bodyRoot) {
  const P = proto; if (!P.tend) return null;
  const look = skinLook(bodyRoot), skin = look.skin; if (!skin) return null;
  if (inst.tendrils && inst.bodyKey === skin.uuid) return inst.tendrils;
  if (inst.tendrils) { inst.tendrils.group.removeFromParent(); }
  bodyRoot.updateMatrixWorld(true);
  const rel = new THREE.Matrix4().copy(bodyRoot.matrixWorld).invert().multiply(skin.matrixWorld), inv = rel.clone().invert();
  const bp = skin.geometry.attributes.position, bi = skin.geometry.attributes.skinIndex, bw = skin.geometry.attributes.skinWeight;
  const elL = P.elbow.clone().applyMatrix4(inv), cand = [], v = new THREE.Vector3();
  for (let i = 0; i < bp.count; i++) { v.fromBufferAttribute(bp, i); if (v.distanceToSquared(elL) < 0.42 * 0.42) cand.push(i, v.x, v.y, v.z); }
  const axis = P.shoulder.clone().sub(P.elbow).normalize();
  const U = inst.U, grp = new THREE.Group(); grp.name = 'aoa-armcannon-tendrils';
  const tendMats = {}; let smax = 0;
  P.tend.updateMatrixWorld(true);
  const meshes = []; P.tend.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const src of meshes) {
    // plain float copies (the packed GLB may store quantized / interleaved attributes), in glTF scene space (= body bind space)
    const g0 = src.geometry, geo = new THREE.BufferGeometry(), n = g0.attributes.position.count, nm3 = new THREE.Matrix3().getNormalMatrix(src.matrixWorld);
    const PA = new Float32Array(n * 3), NA = new Float32Array(n * 3), UA = g0.attributes.uv ? new Float32Array(n * 2) : null, t3 = new THREE.Vector3();
    for (let i = 0; i < n; i++) { t3.fromBufferAttribute(g0.attributes.position, i).applyMatrix4(src.matrixWorld); t3.toArray(PA, i * 3);
      if (g0.attributes.normal) { t3.fromBufferAttribute(g0.attributes.normal, i).applyMatrix3(nm3).normalize(); t3.toArray(NA, i * 3); }
      if (UA) { UA[i * 2] = g0.attributes.uv.getX(i); UA[i * 2 + 1] = g0.attributes.uv.getY(i); } }
    geo.setAttribute('position', new THREE.BufferAttribute(PA, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(NA, 3)); if (UA) geo.setAttribute('uv', new THREE.BufferAttribute(UA, 2));
    if (g0.index) geo.setIndex(Array.from(g0.index.array)); for (const gr of g0.groups) geo.addGroup(gr.start, gr.count, gr.materialIndex);
    const pos = geo.attributes.position, S = new Float32Array(n), SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i); S[i] = v.clone().sub(P.elbow).dot(axis); smax = Math.max(smax, S[i]);
      v.applyMatrix4(inv); let bj = -1, bd = 1e9;
      for (let k = 0; k < cand.length; k += 4) { const dx = cand[k + 1] - v.x, dy = cand[k + 2] - v.y, dz = cand[k + 3] - v.z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bj = cand[k]; } }
      if (bj < 0) bj = 0;
      for (let c = 0; c < 4; c++) { SI[i * 4 + c] = bi.getComponent(bj, c); SW[i * 4 + c] = bw.getComponent(bj, c); }
      pos.setXYZ(i, v.x, v.y, v.z); }
    geo.setAttribute('aoaS', new THREE.BufferAttribute(S, 1)); geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
    { const nm = new THREE.Matrix3().getNormalMatrix(inv); for (let i = 0; i < n; i++) { t3.fromArray(NA, i * 3).applyMatrix3(nm).normalize(); t3.toArray(NA, i * 3); } }
    geo.computeBoundingSphere();
    const mat = [].concat(src.material).map((m) => { const c = m.clone(); c.name = m.name; patch(c, U, 's'); (tendMats[m.name] ||= []).push(c); if (m.name.startsWith('glow')) { c.userData.e0 = c.emissiveIntensity; c.toneMapped = false; } return c; });
    const sm = new THREE.SkinnedMesh(geo, mat.length === 1 ? mat[0] : mat); sm.frustumCulled = false; sm.castShadow = false;
    sm.bind(skin.skeleton, skin.bindMatrix); grp.add(sm);
  }
  // same parent + local transform as the body mesh
  skin.parent.add(grp); grp.position.copy(skin.position); grp.quaternion.copy(skin.quaternion); grp.scale.copy(skin.scale);
  for (const c of grp.children) { c.bindMatrix.copy(skin.bindMatrix); c.bindMatrixInverse.copy(skin.bindMatrixInverse); }
  inst.tendrils = { group: grp, smax }; inst.tendMats = tendMats; inst.bodyKey = skin.uuid;
  return inst.tendrils;
}

// skin tint for the organic parts (cannon flesh/chitin + tendril flesh)
export function tintCannon(inst, bodyRoot, file) {
  const L = skinLook(bodyRoot, file), lin = L.color.clone();     // THREE.Color is linear internally
  const k = 1 / FLESH_LIN, f = new THREE.Color(Math.min(1.7, lin.r * k), Math.min(1.7, lin.g * k), Math.min(1.7, lin.b * k));
  const apply = (m, dark) => { m.color.copy(f).multiplyScalar(dark); m.metalness = L.metal; m.roughness = Math.min(1, L.rough + (dark < 1 ? -0.08 : 0.04)); m.envMapIntensity = Math.max(0.3, L.env); };
  for (const m of inst.mats.flesh || []) apply(m, 1);
  for (const m of inst.mats.chitin || []) apply(m, 0.72);
  for (const m of inst.tendMats.flesh || []) apply(m, 1);
  return L;
}

// grow g ∈ [0,1]: cannon front elbow → muzzle; tendrils climb the upper arm (a little ahead of the sleeve)
export function setGrow(inst, g, time) {
  inst.grow = g; inst.U.time.value = time;
  inst.U.front.value = g >= 1 ? 9 : THREE.MathUtils.lerp(Z0, Z1, g);
  const tg = THREE.MathUtils.clamp(g / 0.7, 0, 1), sm = inst.tendrils?.smax || 0.1;
  inst.U.tfront.value = g >= 1 ? 9 : THREE.MathUtils.lerp(-0.012, sm + 0.03, tg);
  if (inst.tendrils) inst.tendrils.group.visible = g > 0.001;
  // veins: slow breathing, hard pulse while the takeover runs
  const live = g > 0 && g < 1 ? 1 : 0, pulse = 0.5 + 0.5 * Math.sin(time * (live ? 14 : 3.1));
  const e = 0.75 + 0.45 * pulse + live * 0.9 * pulse;
  for (const m of [...(inst.mats.glow || []), ...(inst.tendMats.glow || [])]) m.emissiveIntensity = (m.userData.e0 ?? 1) * e;
  for (const m of inst.mats.glow_red || []) m.emissiveIntensity = (m.userData.e0 ?? 1) * (Math.floor(time * 1.6) % 2 ? 0.35 : 1.2);
}
// hand scale while the front passes the wrist (1 → ~0)
export const handScaleFor = (g) => { const z = THREE.MathUtils.lerp(Z0, Z1, g), k = THREE.MathUtils.clamp((z - (WRIST_Z - 0.03)) / 0.09, 0, 1); return 1 - 0.965 * k * k * (3 - 2 * k); };

// place on the forearm: origin at the elbow (lowerarm_r), +Z along elbow→wrist, +Y ≈ world up (falls back to the body's
// forward when the forearm hangs straight down), scaled to the forearm length.
const _e = new THREE.Vector3(), _w = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _u = new THREE.Vector3(), _m = new THREE.Matrix4();
export function placeOnArm(inst, bones, charFwd) {
  const lo = bones.lowerarm_r, ha = bones.hand_r; if (!lo || !ha) return false;
  lo.getWorldPosition(_e); ha.getWorldPosition(_w);
  _z.subVectors(_w, _e); const len = _z.length(); if (len < 1e-4) return false; _z.divideScalar(len);
  const k = THREE.MathUtils.smoothstep(Math.abs(_z.y), 0.55, 0.95);
  _u.set(0, 1, 0).multiplyScalar(1 - k).addScaledVector(charFwd, k * (_z.y < 0 ? 1 : -1));
  _x.crossVectors(_u, _z); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x);
  _m.makeBasis(_x, _y, _z); inst.group.quaternion.setFromRotationMatrix(_m); inst.group.position.copy(_e); inst.group.scale.setScalar(len / WRIST_Z);
  return true;
}
export function cannonMuzzle(inst, i, out) { inst.group.updateMatrixWorld(true); return out.copy(inst.muzzles[i % inst.muzzles.length]).applyMatrix4(inst.body.matrixWorld); }
export function cannonPoint(inst, z, out) { inst.group.updateMatrixWorld(true); return out.set(0, 0, z).applyMatrix4(inst.body.matrixWorld); }
