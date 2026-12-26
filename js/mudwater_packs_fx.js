// Mudwater Packs emote v5.2 - FX rebuild for the three.js site (REFERENCE MODULE, not yet wired into / tested in the site).
// Characters + packs (incl. flap hinge + seam glow) come from BAYC9094_AoA656_mudwater_packs.glb (ONE clip
// "AlienFrens_MudwaterPacks", 24 fps, fx.frames frames). Beams / sparks / cards / the end "slap" card are rebuilt here as
// real 3D objects so they follow the live camera on every screen (phone portrait/landscape, foldable, tablet, desktop, 32:9).
// fx json (mudwater_packs_fx.json) is in Blender coords (Z up, -Y = front): three = (x, z, -y).
import * as THREE from 'three';
// v5.2: 6 packs (2 single throws + a 4-pack heave released together at fx.throws[k].RL, cut one after another, f83-90).
// fx.burstPerPack is per pack (array). fx.floorKeepOut (Blender coords) = the floor strip between the two characters: burst cards of
// packs >= 1 and rain cards are re-aimed so they don't pile up there (same rule as lands_between() in the Blender build).
const B2T = (v) => new THREE.Vector3(v[0], v[2], -v[1]);
// [2026-11-01] end-beat 'unstick' timing (s): hold on the glass, creep / let go, gravity slide out of the bottom. total = 0.8 s
export const UNSTICK = { hold: 0.14, creep: 0.2, fall: 0.46, get total() { return this.hold + this.creep + this.fall; } };

export function createMudwaterFX({ scene, camera, fx, cardTextures /* index = fx.cardArt index */, backTexture /* tex_real/card_back_photo_1200x1669_rounded.png */, slabMaterial /* GLB material named after the slab image on Adam's Mudchain */, root, safeRect /* optional () => {x0,x1,y0,y1} NDC of the UNCOVERED part of the view (UI panels excluded) */ }) {
  const group = new THREE.Group(); (root || scene).add(group);
  // ---- beams: core + glow + halo cylinders in the EXACT Blue Beams trait colour of BAYC #9094 (#18F6D1 glow/halo, same-hue
  //      brighter tint #9EFFEF core; fx.beam.* are linear RGB), only on frames listed in fx.events(type='beam')
  const beamMat = (c, o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), transparent: true, opacity: o,
                                                          blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true).translate(0, 0.5, 0);
  const layers = [[fx.beam.core, 1.0, fx.beam.coreRadius], [fx.beam.glow, 0.85, fx.beam.glowRadius], [fx.beam.halo, 0.35, fx.beam.haloRadius]];
  const beams = ['L', 'R'].map(() => layers.map(([c, o, r]) => { const m = new THREE.Mesh(cyl, beamMat(c, o)); m.userData.r = r; return m; }));
  beams.flat().forEach((m) => { m.visible = false; group.add(m); });
  const beamByFrame = new Map(fx.events.filter((e) => e.type === 'beam').map((e) => [e.frame, e]));
  const up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
  function setBeam(set, a, b) {
    const d = tmp.subVectors(b, a), len = d.length(); d.normalize();
    set.forEach((m) => { const r = m.userData.r; m.position.copy(a); m.quaternion.setFromUnitVectors(up, d); m.scale.set(r, len, r); m.visible = true; });
  }
  // ---- cards: front + back InstancedMesh per card art (real fronts, real kit card back), simulated in the CURRENT camera frustum
  const CW = fx.card[0], CH = fx.card[1];
  const geoF = new THREE.PlaneGeometry(CW, CH), geoB = new THREE.PlaneGeometry(CW, CH).rotateY(Math.PI);
  const backMat = new THREE.MeshStandardMaterial({ map: backTexture, roughness: 0.4 });
  const mats = cardTextures.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 }));
  const BPP = (k) => (Array.isArray(fx.burstPerPack) ? fx.burstPerPack[k] : fx.burstPerPack) || 0;
  const BURST_TOTAL = fx.throws.reduce((a, _, k) => a + BPP(k), 0);
  const perMat = Math.ceil((fx.rain.count * 4 + BURST_TOTAL) / mats.length);   // [2026-11-01] room for wide views (rain scales with visible width, max 4x)
  const KO = fx.floorKeepOut;                          // {x:[min,max], y:[min,max]} Blender floor coords
  const inKO = (p) => KO && p.x > KO.x[0] && p.x < KO.x[1] && -p.z > KO.y[0] && -p.z < KO.y[1];   // group space -> Blender (x, -z)
  function predictLand(p0, v0, kind) {                 // deterministic forward sim (no sway) -> rough rest point in group space
    const p = p0.clone(), v = v0.clone(), dt = 1 / 24; let t = 0;
    for (let i = 0; i < 240; i++) { t += dt; const kdr = kind === 'burst' ? 0.9 + 6.9 * Math.min(1, t / 0.8) : 3.2 + 4.6 * Math.min(1, t / 0.45);
      v.y -= 9.81 * dt; v.multiplyScalar(Math.max(0, 1 - kdr * dt)); p.addScaledVector(v, dt); if (p.y < 0.05 && v.y < 0) break; }
    return p;
  }
  const meshes = mats.map((m) => { const f = new THREE.InstancedMesh(geoF, m, perMat), b = new THREE.InstancedMesh(geoB, backMat, perMat);
    [f, b].forEach((x) => { x.frustumCulled = false; x.count = 0; group.add(x); }); return { f, b, n: 0 }; });
  let cards = [];
  let rng = mulberry32((Math.random() * 2 ** 32) >>> 0);
  const tanV = () => Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  // [2026-11-01] rain spawn FIX (owner: rain only fell in a narrow band around the characters). The old mapping used camera.fov +
  // camera.aspect only, but the site frames the pair with camera.zoom (often < 1 = wider view) + setViewOffset (layout / full-screen
  // stage), so 'NDC ±1.12' landed in a strip around the characters. Now NDC is unprojected through the LIVE projection matrix
  // (zoom + view offset included) -> spawn spans the whole visible width just above the top edge on every aspect / layout.
  const _fp = new THREE.Vector3();
  function frustumPoint(ndcX, ndcY, depth) {          // camera-space point at `depth` for a screen NDC, then to world
    camera.updateMatrixWorld();
    _fp.set(ndcX, ndcY, 0.5).applyMatrix4(camera.projectionMatrixInverse); _fp.multiplyScalar(-depth / _fp.z);
    return _fp.clone().applyMatrix4(camera.matrixWorld);
  }
  function visibleWidthK() {                          // visible width at unit depth vs the Blender build's 16:9 zoom-1 frame
    const a = new THREE.Vector3(-1, 0, 0.5).applyMatrix4(camera.projectionMatrixInverse), b = new THREE.Vector3(1, 0, 0.5).applyMatrix4(camera.projectionMatrixInverse);
    const w = Math.abs(a.x / -a.z - b.x / -b.z), ref = 2 * tanV() * (16 / 9);
    return Math.min(4, Math.max(0.35, w / ref));
  }
  function spawnRain(frame) {
    const area = visibleWidthK();                      // density follows the VISIBLE width (zoom + aspect) -> same look on every aspect
    const n = fx.rain.count / (fx.rain.frames[1] - fx.rain.frames[0]) * area;
    for (let i = 0; i < Math.floor(n) + (rng() < n % 1 ? 1 : 0); i++) {
      const [d0, d1] = fx.rain.depthRange, u = rng();
      const d = Math.cbrt(d0 ** 3 + u * (d1 ** 3 - d0 ** 3));
      let p, v;
      for (let k = 0; k < 8; k++) {                     // v5.2: re-aim rain that would rest between the characters (keep ~5%)
        p = group.worldToLocal(frustumPoint((rng() * 2 - 1) * 1.12, 1.0, d)); p.y += 0.12 + rng() * 0.38;
        v = new THREE.Vector3((rng() - .5) * .4, -(0.9 + rng() * 0.6), (rng() - .5) * .4);
        if (!inKO(predictLand(p, v, 'rain')) || rng() < 0.05) break;
      }
      addCard(p, v, frame, 'rain');
    }
  }
  function burst(packWorldTop, packUp, frame, pack) {
    for (let i = 0; i < BPP(pack); i++) {               // sideways / away from the camera (behind the bodies), stays under the top edge
      let v;
      for (let k = 0; k < 8; k++) {                     // v5.2: packs >= 1 re-aim cards that would rest between the characters (keep ~4%)
        const a = (0.08 + rng() * 0.84) * Math.PI, hd = new THREE.Vector3(Math.cos(a) * 1.3, 0, -Math.sin(a) * 1.0).normalize();
        v = packUp.clone().multiplyScalar(0.3 + rng() * 0.7).addScaledVector(hd, 0.9 + rng() * 1.5);
        if (pack === 0 || !inKO(predictLand(packWorldTop, v, 'burst')) || rng() < 0.04) break;
      }
      addCard(packWorldTop.clone(), v, frame + Math.floor(rng() * 6), 'burst');
    }
  }
  function addCard(p, v, f0, kind) {
    const M_ = meshes[Math.floor(rng() * meshes.length)]; if (M_.n >= perMat) return;
    cards.push({ m: M_, idx: M_.n++, p, v, f0, kind, t: 0, q: new THREE.Quaternion().random(),
                 ax: new THREE.Vector3(rng() - .5, rng() - .5, rng() - .5).normalize(), w: kind === 'burst' ? 5 + rng() * 6 : 2.5 + rng() * 3.5,
                 ph: rng() * 6.28, sway: 0.6 + rng() * 0.8, swf: 3.5 + rng() * 2.5, landed: false, floorY: 0.0012 + rng() * 0.004 });
  }
  const M = new THREE.Matrix4(), S1 = new THREE.Vector3(1, 1, 1), dq = new THREE.Quaternion();
  function stepCards(dt, frame) {
    for (const c of cards) {
      if (frame < c.f0) { M.makeScale(0, 0, 0); } else {
        if (!c.landed) {
          c.t += dt; const kdr = c.kind === 'burst' ? 0.9 + 6.9 * Math.min(1, c.t / 0.8) : 3.2 + 4.6 * Math.min(1, c.t / 0.45);
          c.v.y -= 9.81 * dt; c.v.multiplyScalar(Math.max(0, 1 - kdr * dt));
          c.v.x += Math.sin(c.t * c.swf + c.ph) * c.sway * dt; c.v.z += Math.cos(c.t * c.swf * .8 + c.ph) * c.sway * dt;
          c.p.addScaledVector(c.v, dt); c.q.premultiply(dq.setFromAxisAngle(c.ax, c.w * dt));
          if (c.p.y < c.floorY + 0.05 && c.v.y < 0) { c.landed = true; c.p.y = c.floorY; c.q.setFromEuler(new THREE.Euler(-Math.PI / 2, rng() * 6.28, 0, 'YXZ')); }
        }
        M.compose(c.p, c.q, S1);
      }
      c.m.f.setMatrixAt(c.idx, M); c.m.b.setMatrixAt(c.idx, M);
    }
    meshes.forEach((x) => { x.f.count = x.b.count = x.n; x.f.instanceMatrix.needsUpdate = x.b.instanceMatrix.needsUpdate = true; });
  }
  // ---- end beat: ONE random real card (local fronts only, see below).
  // v4: it comes OUT OF THE LAST SLICED PACK: frames fx.slap.emerge[0]..launch-1 follow fx.slap.track (world pos/quat/scale
  // baked in Blender: slides out of pack fx.slap.fromPack's cut opening, rises + grows to fx.slap.hoverScale, hovers between the heads
  // with one slow turn), then from fx.slap.launch it flies from fx.slap.startWorld at the camera and sticks to the glass. It lives in CAMERA SPACE (child of the camera, not a 2D overlay) and its size is
  // recomputed from camera.fov + camera.aspect every frame, so it always fits inside the visible frustum with margin (never cropped).
  if (!camera.parent) scene.add(camera);                 // camera children only render when the camera is in the scene graph
  const slapF = new THREE.Mesh(geoF, mats[0]), slapB = new THREE.Mesh(geoB, backMat);
  const slap = new THREE.Group(); slap.add(slapF, slapB); slap.visible = false; camera.add(slap);
  [slapF, slapB].forEach((m) => { m.renderOrder = 10; m.frustumCulled = false; });
  // Slap card = one of the LOCAL real card fronts (cardTextures: real Mudwater kit art bundled with the site), uniform pick, new
  // pick on every loop. STANDING RULE: nothing is ever loaded from mudwater.bayc.com / assets.mudwater.bayc.com.
  const slapMat = new THREE.MeshStandardMaterial({ map: null, roughness: 0.35, transparent: false });
  let slapCard = null;
  function loadSlap() { const i = Math.floor(Math.random() * cardTextures.length); slapCard = { index: i, art: fx.cardArt[i] }; slapMat.map = cardTextures[i]; slapMat.needsUpdate = true; }
  const _c0 = new THREE.Vector3(), _c1 = new THREE.Vector3();
  function ndcAt(nx, ny, d, out) { out.set(nx, ny, 0.5).applyMatrix4(camera.projectionMatrixInverse); return out.multiplyScalar(-d / out.z); }   // camera space at depth d (honours view offset + zoom)
  function slapRect() {                                   // centre + size (camera space, depth fx.slap.distance) of the visible / uncovered area
    const d = fx.slap.distance, r = (safeRect && safeRect()) || { x0: -1, x1: 1, y0: -1, y1: 1 };
    ndcAt(r.x0, r.y0, d, _c0); ndcAt(r.x1, r.y1, d, _c1);
    return { cx: (_c0.x + _c1.x) / 2, cy: (_c0.y + _c1.y) / 2, w: Math.abs(_c1.x - _c0.x), h: Math.abs(_c1.y - _c0.y) };
  }
  function slapScale() {                                  // slap_scale() of the Blender build, fitted to the UNCOVERED rect (safeRect) when given
    const m = fx.slap.margin, R = slapRect();
    return Math.min(R.h * m / CH, R.w * m / CW);
  }
  // Blender camera-local axes == three camera-local axes (-Z forward, +Y up), and Blender's Q_FACE == the B2T basis change, so the
  // camera-space spin axis is used as is.
  const ax = new THREE.Vector3(...fx.slap.spinAxisCam).normalize(), qs = new THREE.Quaternion(), wq = new THREE.Quaternion(), Yax = new THREE.Vector3(0, 1, 0);
  const start = new THREE.Vector3(), end = new THREE.Vector3(), tq = new THREE.Quaternion(), rq = new THREE.Quaternion(), cq = new THREE.Quaternion();
  const TRACK = new Map((fx.slap.track || []).map((t) => [t.frame, t]));
  const B2Tq = (q) => new THREE.Quaternion(q[1], q[3], -q[2], q[0]);   // Blender (w,x,y,z) -> three (x,y,z,w) with the (x,z,-y) basis change
  function updateSlap(frame, un) {
    const { launch, hit } = fx.slap, fi = Math.floor(frame);
    if (fi < fx.slap.emerge[0]) { slap.visible = false; return; }
    camera.updateMatrixWorld();
    if (fi < launch) {                                    // emerge + hover: baked world track -> camera space
      const t = TRACK.get(fi); if (!t) { slap.visible = false; return; }
      const R0 = root || scene; R0.updateMatrixWorld();
      slap.position.copy(B2T(t.pos)); R0.localToWorld(slap.position); camera.worldToLocal(slap.position);
      R0.getWorldQuaternion(rq); camera.getWorldQuaternion(cq);
      slap.quaternion.copy(cq.invert().multiply(rq).multiply(B2Tq(t.quat)));
      slap.scale.setScalar(t.scale || 1); slap.visible = !!slapMat.map; return;
    }
    start.copy(B2T(fx.slap.startWorld)); (root || scene).localToWorld(start); camera.worldToLocal(start);
    { const R = slapRect(); end.set(R.cx, R.cy, -fx.slap.distance); }
    const u = Math.min(1, (frame - (launch - 1)) / (hit - (launch - 1))), e = 1 - (1 - u) ** 3;   // same easing as the Blender bake (starts at the last hover frame)
    slap.position.lerpVectors(start, end, e);
    const wob = frame < hit ? 0 : THREE.MathUtils.degToRad(4) * Math.exp(-(frame - hit) / 2) * Math.cos((frame - hit) * 1.9);
    slap.quaternion.copy(qs.setFromAxisAngle(ax, 2 * Math.PI * fx.slap.spinTurns * (1 - e))).multiply(wq.setFromAxisAngle(Yax, wob));
    const sq = frame < hit ? 1 : 1 + 0.06 * Math.exp(-(frame - hit) / 1.5);
    const hs = fx.slap.hoverScale || 1, k = (hs + (slapScale() - hs) * e) * sq; slap.scale.setScalar(k); slap.visible = !!slapMat.map;   // never show an untextured card
    if (un > 0) unstickSlap(un, k);
  }
  // [2026-11-01] END BEAT 'UNSTICK' (owner request): when the clip has finished, the stuck card peels off the glass and drops out of
  // the bottom of the view instead of staying on screen. `un` = seconds since the clip's last frame (main.js passes it only on the
  // live clock, never in exports / setTime). Brief hold, a slight downward creep with a small wobble as it lets go, then a
  // gravity (ease-in) slide down and out with a little tilt. Total UNSTICK.total s; main.js then dismisses the emote (all clear, idle).
  const _cb = new THREE.Vector3(), uq = new THREE.Quaternion(), Zax = new THREE.Vector3(0, 0, 1), Xax = new THREE.Vector3(1, 0, 0);
  function unstickSlap(t, k) {
    const { hold, creep, fall } = UNSTICK;
    ndcAt(0, -1, fx.slap.distance, _cb);                                  // bottom edge of the view at the card's depth
    const halfH = CH * k / 2, drop = (slap.position.y - _cb.y) + halfH * 1.25 + 0.01;   // fully below the bottom edge (tilt incl.)
    let dy = 0, rz = 0, rx = 0;
    if (t > hold) {
      const c = Math.min(1, (t - hold) / creep), creepY = halfH * 0.06;  // let go: ~3% of the card height + a decaying wobble
      dy = creepY * (1 - (1 - c) ** 2); rz = THREE.MathUtils.degToRad(1.6) * Math.sin(c * Math.PI * 2.2) * (1 - 0.6 * c);
      if (t > hold + creep) {                                            // fall: ease-in (gravity), tilt grows as it drops
        const f = Math.min(1, (t - hold - creep) / fall), g = f * f;
        dy = creepY + (drop - creepY) * g; rz += THREE.MathUtils.degToRad(7) * g; rx = THREE.MathUtils.degToRad(-10) * g;
      }
    }
    slap.position.y -= dy;
    slap.quaternion.premultiply(uq.setFromAxisAngle(Zax, rz)).multiply(uq.setFromAxisAngle(Xax, rx));
    if (t >= hold + creep + fall) slap.visible = false;
  }
  // ---- Mudchain slab: random REAL Legendary serialized 1/1 from fx.slab.serialized_1of1 (uniform), texture swap only, geometry untouched.
  // Each image is the FULL AoA graded slab texture (1148x1978, same UV layout as the original slab map) rendered by the site's own
  // slab renderer js/gochain/card.js makeCardTexture (Layout 3 label: '#N - Name', MUDWATER, LEGENDARY / 1/1 / No. 1/1, QR, UFO, holo alien).
  function pickSlab() {
    const L = (fx.slab && fx.slab.serialized_1of1) || []; if (!slabMaterial || !L.length) return;
    const c = L[Math.floor(Math.random() * L.length)], flipY = slabMaterial.map ? slabMaterial.map.flipY : false;
    new THREE.TextureLoader().load(c.image, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.flipY = flipY; slabMaterial.map = t; slabMaterial.needsUpdate = true; });
  }
  function reset() {                                      // call when the clip loops: new random burst/rain + new slap card
    cards = []; meshes.forEach((x) => { x.n = 0; }); rng = mulberry32((Math.random() * 2 ** 32) >>> 0);
    slapF.material = slapMat; loadSlap(); slap.visible = false; pickSlab();
  }
  reset();
  // ---- per-frame update: call with the clip's current frame (mixer time * fx.fps) and the posed GLB nodes
  let lastFrame = -1;
  function update(frame, dt, { lensL, lensR, packTops /* [{pos: Vector3 (group space), up: Vector3}] */, unstick = 0 /* s since the clip ended (live only) */ }) {
    const fi = Math.floor(frame);
    if (fi < lastFrame) reset();                          // looped
    const e = beamByFrame.get(fi);
    beams.flat().forEach((m) => (m.visible = false));
    if (e) { const h = B2T(e.hit); setBeam(beams[0], lensL, h); setBeam(beams[1], lensR, h); }
    for (const ev of fx.events) if (ev.type === 'cut' && ev.frame1 > lastFrame && ev.frame1 <= fi && packTops[ev.pack]) burst(packTops[ev.pack].pos, packTops[ev.pack].up, ev.frame1, ev.pack);
    if (fi >= fx.rain.frames[0] && fi <= fx.rain.frames[1] && fi !== lastFrame) spawnRain(fi);
    stepCards(dt, fi); updateSlap(frame, unstick); lastFrame = fi;
  }
  // test probe (read-only): screen NDC of the live rain / burst cards + slap visibility
  function probe() { const v = new THREE.Vector3(), out = { rain: [], burst: [], slap: slap.visible };
    for (const c of cards) { if (c.t <= 0) continue; v.copy(c.p); group.localToWorld(v); v.project(camera); out[c.kind].push([+v.x.toFixed(2), +v.y.toFixed(2)]); }
    return out; }
  return { group, update, reset, slapScale, UNSTICK, probe, dispose() { group.removeFromParent(); slap.removeFromParent(); geoF.dispose(); geoB.dispose(); cyl.dispose(); mats.forEach((m) => m.dispose()); backMat.dispose(); slapMat.dispose(); }, get slapCard() { return slapCard; } };
}
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
