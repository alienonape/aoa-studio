// [2026-11-19] Alien House continuous sky + day cycle.
// Sky look: Kid Goku: Beyond the Clouds (bright saturated cerulean, fluffy white cumulus, horizon mist) —
// visual target only, no game assets. Sun: the in-game Goku sky has no visible sun disc (see
// combined_2026-11-19_qc/goku_sky_ref/ingame_sky_no_sun.png), so the disc + Mie glare is a VIPER 11
// look-alike, original shader. Night: moon + stars. WebGL1-safe, cheap enough for phones.
import * as THREE from 'three';


// t ∈ [0, 1): midnight = 0, sunrise ≈ 0.25, noon = 0.5, sunset ≈ 0.75.
export const CYCLE_JUMPS = { night: 0, sunrise: 0.29, day: 0.5, sunset: 0.71, evening: 0.71 };

// Midday knobs must match the approved 'good rn' Alien House day (AH_DAY / 9slzde2sc).
export const AH_NOON = { si: 1.95, env: 0.22, exp: 0.85, bgI: 0.85, bloom: 0.04, hemi: 0.25, fillK: 0.6, sun: 0xfff1c8, fog: [0x9cc4ec, 1800, 6000] };

export function cyclePose(t, midEl = 0.84, midAzim = 0) {
  t = ((t % 1) + 1) % 1;
  const twopi = Math.PI * 2, phase = twopi * (t - 0.25);
  const elev = midEl * Math.sin(phase);
  const azim = midAzim + (Math.PI / 2) * Math.cos(phase);
  const sunDir = new THREE.Vector3(Math.cos(azim) * Math.cos(elev), Math.sin(elev), Math.sin(azim) * Math.cos(elev)).normalize();
  // Moon rides a roughly opposite path, slightly offset so it can share the dawn/dusk sky.
  const mPhase = twopi * (t - 0.75), mEl = Math.max(-0.15, 0.62 * Math.sin(mPhase));
  const mAz = midAzim + Math.PI + (Math.PI / 2) * Math.cos(mPhase) + 0.18;
  const moonDir = new THREE.Vector3(Math.cos(mAz) * Math.cos(mEl), Math.sin(mEl), Math.sin(mAz) * Math.cos(mEl)).normalize();
  const k = THREE.MathUtils.clamp(elev / midEl, 0, 1); // 0 at the horizon, 1 at noon — midday knobs stay exact
  const dayF = THREE.MathUtils.smoothstep(elev, 0.08, 0.45);
  const twilight = (1 - dayF) * THREE.MathUtils.smoothstep(elev, -0.12, 0.10);
  const nightF = 1 - Math.max(dayF, twilight * 0.35);
  // Light / exposure interpolation. Noon (k = 1) is exact AH_NOON. Night is a dark moonlit plate, not Arena's (Arena stays frozen).
  const warm = twilight * (elev >= 0 ? 1 : 0.35);
  const si = THREE.MathUtils.lerp(0.45, AH_NOON.si, k);
  const exp = THREE.MathUtils.lerp(0.68, AH_NOON.exp, k);
  const env = THREE.MathUtils.lerp(0.08, AH_NOON.env, k);
  const bgI = THREE.MathUtils.lerp(0.28, AH_NOON.bgI, k);
  const bloom = THREE.MathUtils.lerp(0.22, AH_NOON.bloom, k);
  const hemi = THREE.MathUtils.lerp(0.07, AH_NOON.hemi, k);
  const fillK = THREE.MathUtils.lerp(0.32, AH_NOON.fillK, k);
  const sunCol = new THREE.Color().setHSL(
    THREE.MathUtils.lerp(0.07, 0.12, k),
    THREE.MathUtils.lerp(0.85, 0.22, k),
    THREE.MathUtils.lerp(0.55, 0.92, k)
  );
  if (elev < 0) sunCol.setHex(0x8fb0ff).multiplyScalar(0.35);
  const fogC = new THREE.Color().setRGB(
    THREE.MathUtils.lerp(0.04, 0.61, dayF) + warm * 0.28,
    THREE.MathUtils.lerp(0.06, 0.77, dayF) + warm * 0.08,
    THREE.MathUtils.lerp(0.12, 0.925, dayF) - warm * 0.22
  );
  const fogNear = THREE.MathUtils.lerp(200, 1800, dayF);
  const fogFar = THREE.MathUtils.lerp(3500, 6000, dayF);
  return { t, elev, azim, sunDir, moonDir, dayF, twilight, nightF, sunH: k, si, exp, env, bgI, bloom, hemi, fillK, sunCol, fogC, fogNear, fogFar };
}

const VERT = /* glsl */ `
varying vec2 vNdc;
void main() {
  vNdc = position.xy;
  // fullscreen triangle on the far plane; w is constant so interpolation stays smooth (WebGL1-safe)
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uSun;
uniform vec3 uMoon;
uniform float uDay;
uniform float uTwi;
uniform float uNight;
uniform float uTime;
uniform vec3 uSunCol;
varying vec2 vNdc;
uniform mat4 uInvProj;
uniform mat4 uCamMat;

// mediump-safe hashes (no 43758*sin — that goes constant and blocky on phones / SwiftShader)
float hash(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash3(vec3 p){
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.07 + 13.17; a *= 0.5; }
  return v;
}

void main() {
  vec4 view = uInvProj * vec4(vNdc, 1.0, 1.0);
  vec3 rd = normalize(mat3(uCamMat) * (view.xyz / max(view.w, 1e-6)));
  float h = rd.y;
  // Goku day: bright saturated cerulean, paler misty horizon. Night: deep blue-black.
  // linear values; OutputPass + exposure 0.85 tone-map them to a Goku-like display cerulean
  vec3 zenDay = vec3(0.05, 0.22, 0.92);
  vec3 horDay = vec3(0.28, 0.52, 0.88);
  vec3 zenDusk = vec3(0.18, 0.16, 0.38);
  vec3 horDusk = vec3(0.95, 0.48, 0.22);
  vec3 zenNit = vec3(0.015, 0.03, 0.08);
  vec3 horNit = vec3(0.04, 0.06, 0.14);
  vec3 zen = mix(mix(zenNit, zenDusk, uTwi), zenDay, uDay);
  vec3 hor = mix(mix(horNit, horDusk, uTwi), horDay, uDay);
  // slightly warmer zenith/horizon blend at sunrise/sunset
  hor = mix(hor, uSunCol, uTwi * 0.45);
  float hz = smoothstep(-0.04, 0.38, h);
  vec3 col = mix(hor, zen, pow(clamp(hz, 0.0, 1.0), 0.75));

  // horizon mist (Goku valley-haze): tight to the horizon so mid-sky stays saturated
  float mist = exp(-max(h, 0.0) * 11.0);
  vec3 mistC = mix(vec3(0.55, 0.70, 0.88), mix(uSunCol, vec3(1.0, 0.72, 0.48), 0.45), uTwi);
  col = mix(col, mistC, mist * (0.32 + 0.22 * uDay) * (1.0 - uNight * 0.55));

  // fluffy cumulus — domain-warped fbm, brighter tops, cooler undersides
  float cloudAmt = uDay * 0.95 + uTwi * 0.35;
  if (cloudAmt > 0.02 && h > -0.04) {
    vec2 cu = rd.xz / max(0.16, h + 0.10);
    cu += uTime * vec2(0.006, 0.003);
    float warp = fbm(cu * 0.5 + 4.2);
    float n = fbm(cu * 0.32 + warp * 0.75);
    n = mix(n, fbm(cu * 0.85 + 2.1), 0.32);
    float cld = smoothstep(0.34, 0.58, n) * smoothstep(-0.02, 0.14, h);
    cld *= 1.0 - smoothstep(0.70, 0.98, h) * 0.45; // thinner near zenith, bigger mid-sky piles
    vec3 under = vec3(0.32, 0.38, 0.48);
    vec3 over = vec3(0.95, 0.93, 0.96); // slightly pink-white tops, Goku-like
    float lit = clamp(h * 1.4 + n * 0.45, 0.0, 1.0);
    vec3 ccol = mix(under, over, lit);
    ccol += uSunCol * 0.18 * max(0.0, dot(rd, uSun)) * cld;
    col = mix(col, ccol, clamp(cld * cloudAmt, 0.0, 1.0));
  }

  // VIPER-style sun: tight overexposed disc + large Mie glare (only when the sun is up)
  float mu = dot(rd, uSun);
  float sunVis = smoothstep(-0.06, 0.04, uSun.y);
  float disc = smoothstep(0.99955, 0.99982, mu);
  float glare = exp((mu - 1.0) * 140.0) * 2.4 + exp((mu - 1.0) * 22.0) * 0.7 + exp((mu - 1.0) * 6.0) * 0.22;
  col += uSunCol * (disc * 12.0 + glare) * sunVis;

  // moon + stars at night / twilight
  if (uNight > 0.05) {
    float mm = dot(rd, uMoon);
    float mVis = smoothstep(-0.02, 0.05, uMoon.y) * uNight;
    float mDisc = smoothstep(0.9994, 0.99972, mm);
    float mGlow = exp((mm - 1.0) * 80.0) * 0.55;
    col += vec3(0.82, 0.88, 1.0) * (mDisc * 3.5 + mGlow) * mVis;
    // cheap star field
    float sh = hash3(floor(rd * 220.0));
    float star = step(0.996, sh) * pow(hash3(rd * 17.0), 8.0);
    star *= smoothstep(0.05, 0.25, h) * uNight * (1.0 - cloudAmt * 0.5);
    col += vec3(0.85, 0.9, 1.0) * star * 1.4;
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

export function createAhSky() {
  const uniforms = {
    uSun: { value: new THREE.Vector3(0.3, 0.7, 0.4).normalize() },
    uMoon: { value: new THREE.Vector3(-0.3, 0.6, -0.4).normalize() },
    uDay: { value: 1 },
    uTwi: { value: 0 },
    uNight: { value: 0 },
    uTime: { value: 0 },
    uSunCol: { value: new THREE.Color(1.0, 0.95, 0.82) },
    uInvProj: { value: new THREE.Matrix4() },
    uCamMat: { value: new THREE.Matrix4() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
  // one triangle covers NDC; ray is reconstructed in the fragment — no dome faceting
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(tri, mat);
  mesh.name = 'ah_sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  const group = new THREE.Group();
  group.name = 'ah_sky_group';
  group.add(mesh);

  function update(pose, timeSec, cam) {
    uniforms.uSun.value.copy(pose.sunDir);
    uniforms.uMoon.value.copy(pose.moonDir);
    uniforms.uDay.value = pose.dayF;
    uniforms.uTwi.value = pose.twilight;
    uniforms.uNight.value = pose.nightF;
    uniforms.uTime.value = timeSec;
    uniforms.uSunCol.value.copy(pose.sunCol);
    if (cam) {
      uniforms.uInvProj.value.copy(cam.projectionMatrixInverse);
      uniforms.uCamMat.value.copy(cam.matrixWorld);
    }
    group.visible = true;
  }
  function setVisible(v) { group.visible = !!v; }
  function dispose() {
    mesh.geometry.dispose();
    mat.dispose();
  }
  return { group, mesh, uniforms, update, setVisible, dispose };
}


// Sunless environment map for the ocean (and the house). The visible sky shader draws the VIPER
// disc + Mie glare, and a stale HDRI also has its own sun — both would show up as extra suns on
// the water. This pass is the same Goku sky + clouds, no sun, no moon, no stars, rendered as an
// equirect and turned into a PMREM. Updated on time jumps and a few times while the cycle plays.
const ENV_VERT = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }
`;
const ENV_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uSun;
uniform float uDay;
uniform float uTwi;
uniform float uNight;
uniform float uTime;
uniform vec3 uSunCol;
uniform vec2 uSize;

float hash(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.07 + 13.17; a *= 0.5; }
  return v;
}

void main() {
  // Inverse of three.js EquirectangularReflectionMapping: u = atan(z,x)/2π+0.5, v = asin(y)/π+0.5
  vec2 uv = gl_FragCoord.xy / uSize;
  float lon = (uv.x - 0.5) * 6.28318530718;
  float lat = (uv.y - 0.5) * 3.14159265359;
  vec3 rd = normalize(vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon)));
  float h = rd.y;
  vec3 zenDay = vec3(0.05, 0.22, 0.92);
  vec3 horDay = vec3(0.28, 0.52, 0.88);
  vec3 zenDusk = vec3(0.18, 0.16, 0.38);
  vec3 horDusk = vec3(0.95, 0.48, 0.22);
  vec3 zenNit = vec3(0.015, 0.03, 0.08);
  vec3 horNit = vec3(0.04, 0.06, 0.14);
  vec3 zen = mix(mix(zenNit, zenDusk, uTwi), zenDay, uDay);
  vec3 hor = mix(mix(horNit, horDusk, uTwi), horDay, uDay);
  hor = mix(hor, uSunCol, uTwi * 0.45);
  float hz = smoothstep(-0.04, 0.38, h);
  vec3 col = mix(hor, zen, pow(clamp(hz, 0.0, 1.0), 0.75));
  float mist = exp(-max(h, 0.0) * 11.0);
  vec3 mistC = mix(vec3(0.55, 0.70, 0.88), mix(uSunCol, vec3(1.0, 0.72, 0.48), 0.45), uTwi);
  col = mix(col, mistC, mist * (0.32 + 0.22 * uDay) * (1.0 - uNight * 0.55));
  float cloudAmt = uDay * 0.95 + uTwi * 0.35;
  if (cloudAmt > 0.02 && h > -0.04) {
    vec2 cu = rd.xz / max(0.16, h + 0.10);
    cu += uTime * vec2(0.006, 0.003);
    float warp = fbm(cu * 0.5 + 4.2);
    float n = fbm(cu * 0.32 + warp * 0.75);
    n = mix(n, fbm(cu * 0.85 + 2.1), 0.32);
    float cld = smoothstep(0.34, 0.58, n) * smoothstep(-0.02, 0.14, h);
    cld *= 1.0 - smoothstep(0.70, 0.98, h) * 0.45;
    vec3 under = vec3(0.32, 0.38, 0.48);
    vec3 over = vec3(0.95, 0.93, 0.96);
    float lit = clamp(h * 1.4 + n * 0.45, 0.0, 1.0);
    vec3 ccol = mix(under, over, lit);
    ccol += uSunCol * 0.18 * max(0.0, dot(rd, uSun)) * cld;
    col = mix(col, ccol, clamp(cld * cloudAmt, 0.0, 1.0));
  }
  // no sun disc, no Mie glare, no moon, no stars — one reflection comes from the water shader
  gl_FragColor = vec4(col, 1.0);
}
`;

export function createAhSkyEnv(renderer, pmrem) {
  const W = 256, H = 128;
  const uniforms = {
    uSun: { value: new THREE.Vector3(0.3, 0.7, 0.4).normalize() },
    uDay: { value: 1 },
    uTwi: { value: 0 },
    uNight: { value: 0 },
    uTime: { value: 0 },
    uSunCol: { value: new THREE.Color(1.0, 0.95, 0.82) },
    uSize: { value: new THREE.Vector2(W, H) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: ENV_VERT, fragmentShader: ENV_FRAG,
    depthWrite: false, depthTest: false, fog: false,
  });
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(tri, mat);
  mesh.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(mesh);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const rt = new THREE.WebGLRenderTarget(W, H, {
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
  });
  rt.texture.mapping = THREE.EquirectangularReflectionMapping;
  rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
  let envRT = null, lastTex = null, lastQ = -1, lastTimeQ = -1;

  function capture(pose, timeSec, force) {
    const q = (pose.t * 24 + 0.5) | 0;
    const tq = (timeSec / 8) | 0; // clouds drift slowly; refresh every 8s
    if (!force && q === lastQ && tq === lastTimeQ && lastTex) return lastTex;
    lastQ = q; lastTimeQ = tq;
    uniforms.uSun.value.copy(pose.sunDir);
    uniforms.uDay.value = pose.dayF;
    uniforms.uTwi.value = pose.twilight;
    uniforms.uNight.value = pose.nightF;
    uniforms.uTime.value = timeSec;
    uniforms.uSunCol.value.copy(pose.sunCol);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt);
    renderer.render(sc, cam);
    renderer.setRenderTarget(prev);
    const next = pmrem.fromEquirectangular(rt.texture);
    if (envRT && envRT !== next) envRT.dispose();
    envRT = next;
    lastTex = next.texture;
    lastTex.userData.ahSkyEnv = 1;
    return lastTex;
  }
  function dispose() {
    rt.dispose(); mat.dispose(); tri.dispose();
    if (envRT) envRT.dispose();
    envRT = lastTex = null;
  }
  return { capture, dispose };
}
