// [2026-11-19] Alien House underwater world (owner: loved mrdoob's Codevember 2026 #17 "Kelp" and wants that feel below the
// waterline). Inspired by that demo (MIT, (c) 2026 mrdoob, github.com/mrdoob/codevember-2026): golden kelp swaying in a current,
// sunlight shafts and caustics from above, blue water fog, a sandy seabed. The demo is WebGPU (meshlets, photon-mapped caustics,
// volumetrics); none of its code is used here. This is a separate, WebGL1-cheap module so swimming can be added later:
//  - its own group (seabed, instanced kelp, light shafts), only visible while the camera is under the surface (zero cost above);
//  - analytic procedural caustics (one shared GLSL chunk), no render targets or extra passes;
//  - kelp: one InstancedMesh (capped: 70 on phones, 150 elsewhere), sway in the vertex shader.
// Coordinates are the island glb's own (unscaled) units; the parent applies the 1.9x scale and spot transform.
import * as THREE from 'three';

export const CAUSTIC_GLSL = `
float uwH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float uwN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(uwH(i), uwH(i + vec2(1, 0)), f.x), mix(uwH(i + vec2(0, 1)), uwH(i + vec2(1, 1)), f.x), f.y); }
// ridged difference of two drifting noise layers: a bright moving web like sunlight focused by surface waves
float uwCaustic(vec2 p, float t){
  float a = uwN(p * 1.1 + vec2(t * 0.31, t * 0.17)) + 0.5 * uwN(p * 2.3 - vec2(t * 0.23, -t * 0.29));
  float b = uwN(p * 1.3 - vec2(t * 0.19, t * 0.27) + 7.3) + 0.5 * uwN(p * 2.1 + vec2(-t * 0.33, t * 0.21) + 3.1);
  float c = 1.0 - abs(a - b) * 2.2; return pow(clamp(c, 0.0, 1.0), 7.0);
}`;

export function createUnderwater({ cx, cz, waterY, seabedY, islandR, lowGPU, sandMap, K = 1.9 }) {
  const group = new THREE.Group(); group.name = 'ah_underwater'; group.visible = false;
  const uT = { value: 0 }, uW = { value: waterY };
  const addCaustics = (mat, strength, tint = 'vec3(0.75, 0.95, 1.0)') => {
    if (mat.userData.uwCaustic) return;
    mat.userData.uwCaustic = 1;
    const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
    mat.onBeforeCompile = (sh, r) => { prev?.call(mat, sh, r); sh.uniforms.uUwT = uT; sh.uniforms.uUwY = uW;
      if (!/varying vec3 vUwP;/.test(sh.vertexShader)) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vUwP;').replace('#include <project_vertex>', '#include <project_vertex>\nvUwP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      if (!/uniform float uUwT;/.test(sh.fragmentShader)) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uUwT; uniform float uUwY; varying vec3 vUwP;\n${CAUSTIC_GLSL}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ float dep = uUwY - vUwP.y; if (dep > 0.0) { float c = uwCaustic(vUwP.xz * 0.55, uUwT * 0.9); totalEmissiveRadiance += ${tint} * c * ${strength.toFixed(3)} * exp(-dep * 0.06) * diffuseColor.rgb * 2.0; } }`); };
    mat.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|uw_caustic_' + strength; };
  };
  // world-space water height for the caustic depth: updated by update() (parent moves with byFeet)
  // seabed: big sandy disc
  const sbM = new THREE.MeshStandardMaterial({ name: 'AH_seabed', color: 0xb59a6a, roughness: 1, metalness: 0, map: sandMap ? sandMap.clone() : null });
  if (sbM.map) { sbM.map.wrapS = sbM.map.wrapT = THREE.RepeatWrapping; sbM.map.repeat.set(60, 60); sbM.map.needsUpdate = true; }
  addCaustics(sbM, 1.6);
  const sb = new THREE.Mesh(new THREE.CircleGeometry(160, 48).rotateX(-Math.PI / 2), sbM); sb.position.set(cx, seabedY, cz); sb.receiveShadow = true; group.add(sb);
  // underside: from below the seabed (free 360 orbit) show dark rock, not the sky or a lit caustic floor
  const cap = new THREE.Mesh(new THREE.CircleGeometry(160, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ name: 'AH_seabed_under', color: 0x10161a })); cap.position.set(cx, seabedY - 0.3, cz); group.add(cap);
  // kelp: dark olive ribbons in deeper water only; tops stay well below the surface so from above
  // you get a hint of dark shapes, never pale sticks poking through. Sway is original (feel inspired by
  // the MIT Codevember kelp demo — no code copied).
  const depth = waterY - seabedY, H = depth * 0.48, SEGS = 12, bg = new THREE.PlaneGeometry(0.38, H, 1, SEGS); bg.translate(0, H / 2, 0);
  { const p = bg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / H; p.setX(i, p.getX(i) * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, y * 1.15))) + 0.05 * Math.sin(y * 9.0)); } bg.computeVertexNormals(); }
  const kM = new THREE.MeshStandardMaterial({ name: 'AH_kelp', color: 0x2a3a16, emissive: 0x081006, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const kH = H.toFixed(3);
  kM.onBeforeCompile = (sh) => { sh.uniforms.uKT = uT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uKT;').replace('#include <begin_vertex>', `#include <begin_vertex>
float ky = clamp(position.y / ${kH}, 0.0, 1.0); vec2 kb = vec2(instanceMatrix[3][0], instanceMatrix[3][2]); float kph = dot(kb, vec2(0.37, 0.61));
float sw = sin(uKT * 0.7 + kph + ky * 2.4) * 0.6 + sin(uKT * 1.3 + kph * 1.7 + ky * 4.1) * 0.25;
transformed.x += sw * pow(ky, 1.6) * 0.9; transformed.z += cos(uKT * 0.5 + kph) * pow(ky, 1.8) * 0.5;`); };
  addCaustics(kM, 0.18, 'vec3(0.22, 0.32, 0.14)');
  const prevKelp = kM.onBeforeCompile;
  kM.onBeforeCompile = (sh, r) => {
    prevKelp?.(sh, r);
    if (!/kdep/.test(sh.fragmentShader)) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{ float kdep = max(0.0, uUwY - vUwP.y); diffuseColor.rgb *= (0.40 + 0.60 * exp(-kdep * 0.28)); }`);
    }
  };
  const N = lowGPU ? 70 : 150, kelp = new THREE.InstancedMesh(bg, kM, N); kelp.name = 'ah_kelp'; kelp.frustumCulled = false;
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) { // clumps in a ring around the island's underwater slope
      const a = rnd() * Math.PI * 2, r = islandR + 9 + Math.pow(rnd(), 0.85) * 18, k = 0.72 + rnd() * 0.28;
      p.set(cx + Math.cos(a) * r, seabedY, cz + Math.sin(a) * r); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * Math.PI * 2); s.set(0.8 + rnd() * 0.5, k, 1);
      kelp.setMatrixAt(i, m.compose(p, q, s)); } kelp.instanceMatrix.needsUpdate = true; }
  group.add(kelp);
  // light shafts: straight down from the surface to the bed (owner: god rays go straight down). Brightness
  // still follows the sun (brighter at midday, warm at dusk, off at night). Caustic-modulated, cheap shared material.
  const uSun = { value: new THREE.Vector3(0.2, 0.95, 0.2) };
  const uGain = { value: 1 };
  const rayM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uT, uSun, uGain },
    vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT; uniform vec3 uSun; varying vec2 vU; varying vec3 vW; ${CAUSTIC_GLSL}
uniform float uGain;
void main(){ float x = vU.x, y = vU.y; float band = uwN(vec2(x * 6.0 + uT * 0.07, uT * 0.05)) * 0.65 + uwN(vec2(x * 18.0 - uT * 0.09, 2.4)) * 0.35;
  float core = smoothstep(0.0, 0.22, x) * smoothstep(1.0, 0.78, x) * pow(1.0 - abs(y - 0.5) * 1.6, 1.2);
  float cau = 0.55 + 0.45 * uwCaustic(vW.xz * 0.35, uT * 0.8);
  float a = core * smoothstep(0.25, 0.85, band) * cau * uGain; gl_FragColor = vec4(vec3(0.70, 0.92, 1.0) * a * 0.42, 1.0); }` });
  const RAYS = lowGPU ? 6 : 11, rayH = waterY - seabedY, shafts = [];
  for (let i = 0; i < RAYS; i++) {
    const w = 3.5 + (i % 4) * 1.8, pl = new THREE.Mesh(new THREE.PlaneGeometry(w, 1, 1, 1), rayM);
    pl.frustumCulled = false; pl.renderOrder = 3; pl.userData.ahShaft = { i, a: i / RAYS * Math.PI * 2 + 0.35, r: islandR + 0.6 + (i * 7.3 % 14) };
    group.add(pl); shafts.push(pl);
  }
  const _sun = new THREE.Vector3(), _foot = new THREE.Vector3(), _look = new THREE.Vector3(), _upS = new THREE.Vector3();
  function placeShafts(sun) {
    if (sun) uSun.value.copy(sun).normalize();
    // shafts always hang straight down; gain follows how high the sun is
    const el = sun ? Math.max(0, sun.y) : 1;
    uGain.value = THREE.MathUtils.smoothstep(el, 0.04, 0.35);
    _sun.set(0, 1, 0);
    const len = rayH * 1.02;
    for (const pl of shafts) {
      const s = pl.userData.ahShaft, x = cx + Math.cos(s.a) * s.r, z = cz + Math.sin(s.a) * s.r;
      _foot.set(x, waterY, z);
      pl.position.copy(_foot).addScaledVector(_sun, -len * 0.5);
      pl.scale.set(1, len, 1);
      _look.copy(pl.position).addScaledVector(_sun, -1);
      pl.up.set(Math.cos(s.a + 1.2), 0, Math.sin(s.a + 1.2));
      pl.lookAt(_look);
      pl.visible = uGain.value > 0.02;
    }
  }
  placeShafts(new THREE.Vector3(0.2, 0.95, 0.2));
  // fog / background swap while submerged (blended over a short band at the surface: no hard pop)
  const deep = new THREE.Color(0x0a3c55), shallow = new THREE.Color(0x17708a), tmp = new THREE.Color();
  let saved = null;
  const wp = new THREE.Vector3();
  function update(scene, camera, waterMesh, t, sunDir) {
    uT.value = t; waterMesh.getWorldPosition(wp); uW.value = wp.y;
    if (sunDir) placeShafts(sunDir);
    const d = wp.y - camera.position.y;                  // metres below the surface (world)
    const s = THREE.MathUtils.smoothstep(d, 0.05, 0.45); // only start the under-fog once we are clearly below the surface
    // fish/kelp stay in the graph so they can read through shallow water; shafts are underwater-only
    group.visible = true;
    for (const pl of shafts) pl.visible = s > 0.05 && uGain.value > 0.02;
    if (s > 0) {
      if (!saved) saved = { bg: scene.background, fog: scene.fog ? { c: scene.fog.color.clone(), n: scene.fog.near, f: scene.fog.far } : null, bgI: scene.backgroundIntensity };
      if (scene.fog) { const deepK = Math.min(1, d / 12); tmp.copy(shallow).lerp(deep, deepK); scene.fog.color.copy(saved.fog.c).lerp(tmp, s); scene.fog.near = Math.exp(THREE.MathUtils.lerp(Math.log(saved.fog.n), Math.log(0.5), s)); scene.fog.far = Math.exp(THREE.MathUtils.lerp(Math.log(saved.fog.f), Math.log(34 - 12 * deepK), s)); }
      if (s > 0.5) { if (!(scene.background && scene.background.isColor)) scene.background = new THREE.Color(); scene.background.copy(scene.fog ? scene.fog.color : deep); }
      else if (saved.bg !== scene.background) scene.background = saved.bg;
      return true;
    }
    if (saved) { scene.background = saved.bg; if (scene.fog && saved.fog) { scene.fog.color.copy(saved.fog.c); scene.fog.near = saved.fog.n; scene.fog.far = saved.fog.f; } saved = null; }
    return false;
  }
  // forget the saved above-water state (the scene's sky / fog were rebuilt, e.g. a time-of-day change)
  function reset() { saved = null; }
  return { group, update, reset, addCaustics, placeShafts, uniforms: { uT, uW, uSun } };
}
