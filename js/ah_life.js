// [2026-11-19] Alien House life — downloaded, licensed, rigged/animated models (scale + placement
// only; no mesh edits). Turtle, reef fish and manta: tevy CC0. Blue tang + butterfly fish:
// Quaternius CC0 via Poly Pizza. Birds: three.js Stork (mirada / ROME), morph-target flap.
// See assets/boneyard/life/CREDITS.txt.
// Underwater look is inspired by mrdoob and spite Codevember 2026 #17 (MIT) — no demo code copied.
// Sounds are CC0 (OpenGameArt); see assets/sfx/AH_SFX_CREDITS.txt.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const LIFE = {
  turtle: { url: './assets/boneyard/life/sea-turtle.glb', fwd: '+Z', clips: ['swim', 'glide'], len: 1.55 },
  reef: { url: './assets/boneyard/life/reef-fish.glb', fwd: '+Z', clips: ['swim', 'swim_fast'], len: 0.55 },
  tang: { url: './assets/boneyard/life/blue-tang.glb', fwd: '+Z', clips: ['Swimming_Normal', 'Swimming_Fast'], len: 0.48 },
  butterfly: { url: './assets/boneyard/life/butterfly-fish.glb', fwd: '+Z', clips: ['Swimming_Normal', 'Swimming_Fast'], len: 0.46 },
  manta: { url: './assets/boneyard/life/manta-ray.glb', fwd: '+Z', clips: ['swim', 'glide'], len: 3.2 },
  gull: { url: './assets/boneyard/life/stork.glb', fwd: '+Z', clips: ['storkFly_B_', 'fly', 'flap', 'Fly'], len: 0.95 },
};

function mergeGeos(geos) {
  const g = new THREE.BufferGeometry();
  const pos = [], nrm = [], idx = []; let base = 0;
  for (const geo of geos) {
    geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal, ix = geo.index;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0); }
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + base); else for (let i = 0; i < p.count; i++) idx.push(base + i);
    base += p.count; geo.dispose();
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx); return g;
}
function rockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(0.5, 1); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 0.7 + ((Math.sin(seed * 13.1 + i * 2.7) * 0.5 + 0.5) * 0.6); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); }
  g.computeVertexNormals(); return g;
}
function coralGeo(seed) {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const h = 0.4 + ((seed + i * 17) % 10) / 20, c = new THREE.CylinderGeometry(0.04, 0.07, h, 5);
    const a = (i / 4) * Math.PI * 2 + seed; c.rotateZ(0.35 * Math.sin(a)); c.rotateX(0.25 * Math.cos(a)); c.translate(Math.cos(a) * 0.08, h * 0.4, Math.sin(a) * 0.08);
    parts.push(c);
  }
  return mergeGeos(parts);
}

function pickClip(anims, names) {
  if (!anims?.length) return null;
  for (const n of names) {
    const hit = anims.find((c) => c.name === n || c.name.endsWith('|' + n) || c.name.toLowerCase() === n.toLowerCase() || c.name.toLowerCase().includes(n.toLowerCase()));
    if (hit) return hit;
  }
  return anims[0];
}
function scaleToLen(obj, len) {
  const b = new THREE.Box3().setFromObject(obj);
  const s = b.getSize(new THREE.Vector3());
  const L = Math.max(s.x, s.y, s.z);
  if (L > 1e-5) obj.scale.multiplyScalar(len / L);
}
// Three.js lookAt aims the local -Z axis. Rotate a +Z-forward model so lookAt and +X boid math work.
function face(obj, modelFwd, want) {
  const g = new THREE.Group();
  const map = { '+Z': 0, '-Z': Math.PI, '+X': -Math.PI / 2, '-X': Math.PI / 2 };
  const have = map[modelFwd] ?? 0, need = map[want] ?? Math.PI;
  obj.rotation.y += need - have;
  g.add(obj);
  return g;
}
function prepRoot(gltf, spec, want, addCaustics) {
  const root = SkeletonUtils.clone(gltf.scene);
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    const mats = [].concat(o.material || []);
    for (const m of mats) {
      if (!m) continue;
      if (m.envMapIntensity == null) m.envMapIntensity = 0.35;
      if (o.morphTargetInfluences) m.morphTargets = true;
      if (addCaustics && !m.userData.uwCaustic) addCaustics(m, 1.1, 'vec3(0.7, 0.95, 1.0)');
    }
  });
  const wrap = face(root, spec.fwd, want);
  scaleToLen(wrap, spec.len);
  // Center the pivot on the visual body so pathing/banking rotate around the bird, not a corner.
  wrap.updateMatrixWorld(true);
  const mid = new THREE.Box3().setFromObject(wrap).getCenter(new THREE.Vector3());
  const pivot = new THREE.Group();
  wrap.position.set(-mid.x, -mid.y, -mid.z);
  pivot.add(wrap);
  return { wrap: pivot, root, animations: gltf.animations || [] };
}
function play(root, animations, names, mixers, timeScale = 1, offset = 0) {
  const clip = pickClip(animations, names);
  if (!clip) return null;
  const mixer = new THREE.AnimationMixer(root);
  const act = mixer.clipAction(clip);
  act.timeScale = timeScale;
  if (offset) act.time = offset % Math.max(0.01, clip.duration);
  act.play();
  mixers.push(mixer);
  return { mixer, act, clip };
}

export function createAhLife({ cx, cz, waterY, seabedY, islandR, lowGPU, addCaustics, sfx, loader }) {
  const group = new THREE.Group(); group.name = 'ah_life';
  const under = new THREE.Group(); under.name = 'ah_life_under';
  const shallow = new THREE.Group(); shallow.name = 'ah_life_shallow';
  const sky = new THREE.Group(); sky.name = 'ah_life_sky';
  group.add(under, shallow, sky);

  const midY = (waterY + seabedY) * 0.5, depth = waterY - seabedY;
  const rnd = (s) => { let x = s | 0; return () => (x = (x * 16807) % 2147483647) / 2147483647; };
  const mat = (color, em = 0x000000, rough = 0.7) => { const m = new THREE.MeshStandardMaterial({ color, emissive: em, roughness: rough, metalness: 0, envMapIntensity: 0.35 }); if (addCaustics) addCaustics(m, 1.1, 'vec3(0.7, 0.95, 1.0)'); return m; };

  const mixers = [];
  const fishes = [];
  const shallowF = [];
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpZ = new THREE.Vector3();
  const _fwd = new THREE.Vector3();

  function spawnFish(gltf, spec, n, dest, near, seed, list) {
    const r = rnd(seed);
    for (let i = 0; i < n; i++) {
      const a = near ? Math.PI + (r() - 0.5) * 2.2 : r() * Math.PI * 2;
      const rad = islandR + (near ? 1.15 + r() * 2.8 : 2 + r() * 18);
      const y = near ? waterY - 0.12 - r() * 0.22 : midY + (r() - 0.5) * depth * 0.5;
      const { wrap, root, animations } = prepRoot(gltf, spec, '+X', addCaustics);
      const ts = 0.85 + r() * 0.5;
      wrap.scale.multiplyScalar(ts);
      const ph = r() * 6;
      play(root, animations, spec.clips, mixers, 0.85 + r() * 0.5, ph);
      dest.add(wrap);
      list.push({
        wrap, near, ph, big: near,
        x: cx + Math.cos(a) * rad, y, z: cz + Math.sin(a) * rad,
        vx: Math.cos(a + 1.2) * 0.8, vy: 0, vz: Math.sin(a + 1.2) * 0.8,
      });
    }
  }

  function boidStep(list, t, dt) {
    const N = list.length;
    for (let i = 0; i < N; i++) {
      const f = list[i], fx = f.x, fy = f.y, fz = f.z;
      let ax = 0, ay = 0, az = 0, cxm = 0, cym = 0, czm = 0, cN = 0;
      for (let j = 0; j < N; j += 2) {
        if (i === j) continue;
        const o = list[j], dx = o.x - fx, dy = o.y - fy, dz = o.z - fz, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 0.9) { ax -= dx; ay -= dy; az -= dz; }
        else if (d2 < 8) { cxm += o.x; cym += o.y; czm += o.z; ax += o.vx * 0.15; ay += o.vy * 0.15; az += o.vz * 0.15; cN++; }
      }
      if (cN) { ax += (cxm / cN - fx) * 0.15; ay += (cym / cN - fy) * 0.15; az += (czm / cN - fz) * 0.15; }
      const dx = fx - cx, dz = fz - cz, rad = Math.hypot(dx, dz) || 1;
      const inR = islandR + (f.near ? 1.2 : 6), outR = islandR + (f.near ? 5.2 : 22);
      if (rad < inR) { ax += dx / rad * 2; az += dz / rad * 2; }
      if (rad > outR) { ax -= dx / rad * 2; az -= dz / rad * 2; }
      const yLo = f.near ? waterY - 0.40 : seabedY + 0.8, yHi = f.near ? waterY - 0.05 : waterY - 1.0;
      if (fy < yLo) ay += 1.2; if (fy > yHi) ay -= 1.2;
      ax += -dz / rad * 0.5; az += dx / rad * 0.5;
      f.vx += ax * dt; f.vy += ay * dt; f.vz += az * dt;
      const sp = Math.hypot(f.vx, f.vy, f.vz) || 1, maxS = f.near ? 1.1 : 1.6;
      if (sp > maxS) { f.vx *= maxS / sp; f.vy *= maxS / sp; f.vz *= maxS / sp; }
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      f.wrap.position.set(f.x, f.y + Math.sin(t * 4 + f.ph) * 0.04, f.z);
      tmpZ.set(f.vx, f.vy, f.vz); if (tmpZ.lengthSq() < 1e-6) tmpZ.set(1, 0, 0);
      f.wrap.lookAt(f.x + tmpZ.x, f.y + tmpZ.y, f.z + tmpZ.z);
      // lookAt aims -Z; our wrapper faces +X, so yaw it back to +X = lookAt
      f.wrap.rotateY(-Math.PI / 2);
    }
  }

  // Default camera looks at the house (near local 0,0) from +Z, ocean on -X.
  // Swim a short path in the west shallows of that view, just under the surface,
  // and periodically breach to breathe. Waypoints are ah_life_under / scene-local,
  // converted via parent.worldToLocal from world (-15.4, wy+0.12, -9.7) and
  // (-15.4, wy+0.12, -15.4) — left of the character, in clear turquoise water.
  const tA = { x: -10.39, z: 4.19 }, tB = { x: -11.51, z: 1.41 };
  const turtlePath = { u: 0, s: 1, y: waterY - 0.05 }, rayPath = { a: 1.7, r: islandR + 16, y: midY - 0.6 };
  let turtle = null, manta = null;

  // ── coral + rocks (still original low-poly set dressing) ──
  const NC = lowGPU ? 16 : 28, NR = lowGPU ? 12 : 22;
  const coral = new THREE.InstancedMesh(coralGeo(3), mat(0xc45a4a, 0x2a0a08, 0.8), NC);
  const coral2 = new THREE.InstancedMesh(coralGeo(9), mat(0xd4a04a, 0x2a1a04, 0.8), NC);
  const rocks = new THREE.InstancedMesh(rockGeo(4), mat(0x6a6058, 0x000000, 0.95), NR);
  const rC = rnd(44);
  const plant = (mesh, n, scale) => {
    for (let i = 0; i < n; i++) {
      const a = rC() * Math.PI * 2, rad = islandR + 1 + rC() * 12;
      tmpP.set(cx + Math.cos(a) * rad, seabedY, cz + Math.sin(a) * rad);
      tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rC() * 6);
      tmpS.setScalar(scale * (0.7 + rC() * 0.8));
      mesh.setMatrixAt(i, tmpM.compose(tmpP, tmpQ, tmpS));
    }
    mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = false; under.add(mesh);
  };
  plant(coral, NC, 1.1); plant(coral2, NC, 0.9); plant(rocks, NR, 1.6);

  const NG = lowGPU ? 4 : 7;
  const gulls = [];
  const beach = new THREE.Vector3(cx, waterY + 0.15, cz + islandR * 0.15);
  const roof = new THREE.Vector3(cx - 0.4, waterY + 3.1, cz - 1.2);

  const GULL_URLS = ['./assets/sfx/ah_gull1.mp3', './assets/sfx/ah_gull2.mp3', './assets/sfx/ah_gull3.mp3'];
  const WING_URL = './assets/sfx/ah_wing.mp3', OCEAN_URL = './assets/sfx/ah_ocean.mp3';
  let oceanH = null, armed = false, silenced = true;
  if (sfx) { for (const u of [...GULL_URLS, WING_URL, OCEAN_URL]) sfx.preload(u); }
  function ensureAudio() {
    if (!sfx || sfx.muted || silenced) return false;
    if (!armed) { armed = true; }
    if (!sfx.ready) { sfx.unlock(); return false; }
    if (!oceanH || oceanH.dead) oceanH = sfx.play(OCEAN_URL, { loop: true, gain: 0.18, fadeIn: 1.2, maxLate: 20 });
    return sfx.ready;
  }
  function silence() {
    silenced = true;
    if (oceanH) { oceanH.stop(0.4); oceanH = null; }
    for (const g of gulls) { g.call?.stop(0.2); g.call = null; g.whoosh?.stop(0.2); g.whoosh = null; }
  }

  async function loadAll() {
    if (!loader) { console.warn('[aoa] ah_life: no GLTF loader'); return; }
    const grab = async (spec) => {
      try { return await loader.loadAsync(spec.url); }
      catch (e) { console.warn('[aoa] ah_life failed', spec.url, e); return null; }
    };
    const [gTurtle, gReef, gTang, gFly, gManta, gGull] = await Promise.all([
      grab(LIFE.turtle), grab(LIFE.reef), grab(LIFE.tang), grab(LIFE.butterfly), grab(LIFE.manta), grab(LIFE.gull),
    ]);
    if (gReef) spawnFish(gReef, LIFE.reef, lowGPU ? 8 : 12, shallow, true, 91, shallowF);
    if (gTang) spawnFish(gTang, LIFE.tang, lowGPU ? 8 : 12, under, false, 11, fishes);
    if (gFly) spawnFish(gFly, LIFE.butterfly, lowGPU ? 6 : 10, under, false, 29, fishes);
    if (gTurtle) {
      const { wrap, root, animations } = prepRoot(gTurtle, LIFE.turtle, '-Z', addCaustics);
      wrap.name = 'ah_turtle'; under.add(wrap); turtle = wrap;
      play(root, animations, LIFE.turtle.clips, mixers, 1, 0);
    }
    if (gManta) {
      const { wrap, root, animations } = prepRoot(gManta, LIFE.manta, '-Z', addCaustics);
      wrap.name = 'ah_ray'; under.add(wrap); manta = wrap;
      play(root, animations, LIFE.manta.clips, mixers, 0.9, 0.4);
    }
    if (gGull) {
      for (let i = 0; i < NG; i++) {
        const { wrap, root, animations } = prepRoot(gGull, LIFE.gull, '-Z', null);
        wrap.name = 'ah_gull'; sky.add(wrap);
        const played = play(root, animations, LIFE.gull.clips, mixers, 1, i * 0.37);
        const a = (i / NG) * Math.PI * 2, rad = 7 + (i % 3) * 2.8;
        const canLand = !!(played && /idle|stand|land|peck/i.test(played.clip.name));
        gulls.push({
          g: wrap, mode: 'circle', a, rad, y: waterY + 4.2 + (i % 4) * 0.85, bank: 0, pitch: 0,
          landT: canLand ? 10 + i * 7 : 1e9, i, callT: 2 + i * 1.7, wingT: 0, whoosh: null, call: null, canLand,
          flapT: i * 0.37, flapOn: i % 2 === 0, glideFor: 1.2 + (i % 3) * 0.6, flapFor: 0.7 + (i % 2) * 0.25,
          act: played?.act, t: 0,
        });
      }
    }
  }
  const ready = loadAll();

  function update(dt, t, camera, sunDir, submerged) {
    under.visible = true;
    for (const m of mixers) m.update(dt);
    boidStep(fishes, t, dt);
    boidStep(shallowF, t, dt);

    if (turtle) {
      turtlePath.u += dt * 0.14 * turtlePath.s;
      if (turtlePath.u > 1) { turtlePath.u = 1; turtlePath.s = -1; }
      if (turtlePath.u < 0) { turtlePath.u = 0; turtlePath.s = 1; }
      // slow bob just under the surface; every few seconds the shell/head breaks it
      const breath = Math.sin(t * 0.42);
      const yOff = breath > 0.55 ? (breath - 0.55) * 0.72 : -0.06 + breath * 0.06;
      const tx = tA.x + (tB.x - tA.x) * turtlePath.u;
      const tz = tA.z + (tB.z - tA.z) * turtlePath.u;
      turtle.position.set(tx, turtlePath.y + yOff, tz);
      const uLook = Math.max(0, Math.min(1, turtlePath.u + 0.12 * turtlePath.s));
      turtle.lookAt(tA.x + (tB.x - tA.x) * uLook, turtle.position.y, tA.z + (tB.z - tA.z) * uLook);
    }
    if (manta) {
      rayPath.a += dt * 0.22;
      manta.position.set(cx + Math.cos(rayPath.a) * rayPath.r, rayPath.y + Math.sin(t * 1.1) * 0.2, cz + Math.sin(rayPath.a) * rayPath.r);
      manta.lookAt(cx + Math.cos(rayPath.a + 0.2) * rayPath.r, manta.position.y, cz + Math.sin(rayPath.a + 0.2) * rayPath.r);
    }

    silenced = false;
    if (sfx && !sfx.muted) { ensureAudio(); if (camera && Number.isFinite(camera.position.x) && Number.isFinite(camera.position.y)) sfx.setListener(camera); }
    else if (oceanH) { oceanH.stop(0.3); oceanH = null; }
    for (const u of gulls) {
      u.t += dt; u.landT -= dt; u.callT -= dt; u.wingT -= dt;
      const landSpot = (u.i % 2) ? roof : beach;
      if (u.mode === 'circle' && u.landT < 0) { u.mode = 'land'; u.landT = 6 + (u.i % 3) * 2; }
      else if (u.mode === 'land' && u.landT < 0) { u.mode = 'takeoff'; u.landT = 1.6; }
      else if (u.mode === 'takeoff' && u.landT < 0) { u.mode = 'circle'; u.landT = 14 + u.i * 3; u.a = Math.atan2(u.g.position.z - cz, u.g.position.x - cx); }

      u.flapT -= dt;
      if (u.flapT < 0) {
        u.flapOn = !u.flapOn;
        u.flapT = u.flapOn ? u.flapFor : u.glideFor;
        if (u.act) u.act.timeScale = u.flapOn ? 1.05 : 0.35;
      }
      if (u.mode === 'circle' || u.mode === 'takeoff') {
        u.a += dt * 0.35;
        const y = u.mode === 'takeoff' ? THREE.MathUtils.lerp(u.g.position.y, u.y, 1 - Math.exp(-dt * 1.8)) : u.y + Math.sin(t * 0.7 + u.i) * 0.25;
        const x = cx + Math.cos(u.a) * u.rad, z = cz + Math.sin(u.a) * u.rad;
        u.g.position.set(x, y, z);
        u.g.lookAt(cx + Math.cos(u.a + 0.18) * u.rad, y + (u.flapOn ? 0.05 : -0.04), cz + Math.sin(u.a + 0.18) * u.rad);
        const wantBank = 0.28 + (u.flapOn ? 0 : 0.1);
        u.bank += (wantBank - u.bank) * Math.min(1, dt * 3);
        u.g.rotateZ(u.bank);
        u.g.rotateX(u.flapOn ? -0.06 : 0.08);
      } else {
        u.g.position.lerp(landSpot, 1 - Math.exp(-dt * 2.2));
        u.g.lookAt(landSpot.x, landSpot.y, landSpot.z - 1);
        u.bank += (0 - u.bank) * Math.min(1, dt * 4);
        if (u.act) u.act.timeScale = 0.15;
      }
      const gp = u.g.position;
      if (sfx && !sfx.muted && sfx.ready) {
        if (u.callT < 0) { u.call?.stop(0.05); u.call = sfx.play3d(GULL_URLS[u.i % 3], { gain: 0.55, x: gp.x, y: gp.y, z: gp.z, refDistance: 4, maxDistance: 55, maxLate: 2 }); u.callT = 4 + (u.i * 1.3 + t * 0.01) % 6; }
        else u.call?.setPosition(gp.x, gp.y, gp.z);
        if ((u.mode === 'circle' || u.mode === 'takeoff') && u.wingT < 0) { u.whoosh?.stop(0.05); u.whoosh = sfx.play3d(WING_URL, { gain: 0.22, x: gp.x, y: gp.y, z: gp.z, refDistance: 3, maxDistance: 28, maxLate: 1 }); u.wingT = 2.4; }
        else u.whoosh?.setPosition(gp.x, gp.y, gp.z);
      }
    }
  }

  return { group, update, silence, shallow, under, sky, ready };
}
