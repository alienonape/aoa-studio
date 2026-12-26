// AoA Studio · AR "Your Room" place.
// 8th Wall XR Engine binary (SLAM world tracking, self-hosted in vendor/8thwall, no app key) on iPhone Safari and
// Android Chrome: same engine + flow as the approved standalone test (/ar_test). The studio's own avatar (`stage`:
// body + wardrobe + Chesp, posed by main.js every frame) is moved into the AR scene, so token / pose / dance / speed /
// skin / wardrobe changes made in the Game Locker apply live to the placed alien.
// 8th Wall XR Engine © 2026 Niantic Spatial, Inc. Used under the XR Engine License (vendor/8thwall/xr/LICENSE).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { obstacleRects, freeSpot } from '../layouts/common.js?v=bk202612180906';

const A = () => window.aoa;
const params = new URLSearchParams(location.search);
const DEBUG = params.has('ardebug');
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
const log = (...a) => console.log('[aoa-ar]', ...a);

// Life-size = the avatar's full standing height at 5'10" (1.778 m, the mox reference rig); Toy = 30 cm tabletop.
export const SCALES = { life: { label: 'LIFE 5′10″', height: 1.778 }, toy: { label: 'TOY 30 CM', height: 0.30 } };
const CAMERA_HEIGHT = 1.4;            // responsive-scale SLAM: floor at y = 0, phone starts this high above it
const PINCH_MIN = 0.5, PINCH_MAX = 2;
export const S = { phase: 'off', scaleMode: params.get('arscale') === 'toy' ? 'toy' : 'life', pinch: 1, tracking: '-', reason: '-', recording: false, xr: null };

// ───────────────────────── engine ─────────────────────────
function loadScript(src, attrs = {}) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
    s.src = src; s.async = true; s.onload = () => res(s); s.onerror = () => rej(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}
let enginePromise = null;
export function loadEngine() {
  if (!enginePromise) enginePromise = (async () => {
    window.THREE = THREE;   // XR8.Threejs builds its renderer / scene / camera from window.THREE (same module instance as the studio)
    const xrLoaded = new Promise((r) => (window.XR8 ? r() : addEventListener('xrloaded', r, { once: true })));
    await Promise.all([loadScript('./vendor/8thwall/xr/xr.js', { 'data-preload-chunks': 'slam' }), loadScript('./vendor/8thwall/xrextras/xrextras.js')]);
    await xrLoaded;
    await window.XR8.loadChunk('slam');
    log('XR8 ready', window.XR8.version?.() || '');
    return window.XR8;
  })().catch((e) => { enginePromise = null; throw e; });
  return enginePromise;
}
// watermark font (Archivo Black, brand headline face), bundled
let fontP = null;
function loadWmFont() {
  if (!fontP) fontP = (async () => { try { const f = new FontFace('Archivo Black', 'url(./assets/fonts/archivo-black-latin.woff2)'); await f.load(); document.fonts.add(f); } catch (e) { console.warn('[aoa-ar] font', e?.message); } })();
  return fontP;
}

// ───────────────────────── watermark (photo + every video frame) ─────────────────────────
function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export function drawWatermark(ctx) {
  const W = ctx.canvas.width, H = ctx.canvas.height, s = Math.min(W, H);
  const fs = Math.max(12, Math.round(s * 0.034)), text = '@alienonape';
  ctx.save();
  ctx.font = `${fs}px "Archivo Black", "Arial Black", sans-serif`;
  const tw = ctx.measureText(text).width, padX = fs * 0.62, padY = fs * 0.42, dot = fs * 0.44, gap = fs * 0.36;
  const w = padX * 2 + dot + gap + tw, h = fs + padY * 2, x = W - w - s * 0.035, y = H - h - s * 0.035;
  ctx.fillStyle = 'rgba(11,31,30,0.62)'; roundRectPath(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = '#FF1B20'; ctx.beginPath(); ctx.arc(x + padX + dot / 2, y + h / 2, dot / 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#F5F3EE'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillText(text, x + padX + dot + gap, y + h / 2 + fs * 0.04);
  ctx.restore();
}

// ───────────────────────── HUD (Game Locker style) ─────────────────────────
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null) continue; if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); } kids.forEach((c) => c != null && e.append(c)); return e; };
let hud = null, coachEl = null, coachTimer = 0, sheet = null, flash = null, layoutIv = 0, loadEl = null, loadIv = 0;
function buildHud() {
  if (hud) return;
  const seg = el('div', { class: 'ar-seg', role: 'radiogroup', 'aria-label': 'Scale' },
    ...Object.entries(SCALES).map(([k, v]) => el('button', { type: 'button', 'data-scale': k, role: 'radio', onclick: () => setScaleMode(k) }, v.label)));
  hud = el('div', { id: 'arHud', class: 'hidden' },
    el('div', { class: 'ar-col' },
      el('button', { type: 'button', class: 'ar-b ar-exit', onclick: () => exitAR(), html: '<b>✕</b><span>EXIT AR</span>' }),
      el('button', { type: 'button', class: 'ar-b', id: 'arReplace', onclick: () => { if (S.xr && S.phase !== 'scanning') S.xr.startPlacing(); }, html: '<b>⟲</b><span>RE-PLACE</span>' }),
      el('button', { type: 'button', class: 'ar-b', id: 'arRecenter', onclick: () => { if (!S.xr) return; try { window.XR8.XrController.recenter(); } catch (e) { log('recenter', e.message); } S.xr.startScanning(); }, html: '<b>◎</b><span>RECENTER</span>' }),
      seg,
      el('a', { class: 'ar-legal', href: './vendor/8thwall/xr/LICENSE', target: '_blank', rel: 'noopener', html: 'AR: 8th Wall XR Engine &copy; Niantic Spatial, Inc.<br>XR Engine License &middot; provided as is, no warranty' })),
    coachEl = el('div', { class: 'ar-coach' }, el('span')),
    // compact, non-blocking loading pill (replaces the studio's full loading screen while in AR)
    loadEl = el('div', { id: 'arLoad', class: 'hidden', role: 'status', 'aria-live': 'polite' }, el('i', { class: 'ar-ld-spin' }), el('span'), el('em', {}, el('b'))));
  flash = el('div', { id: 'arFlash' });
  document.body.append(hud, flash);
  syncScaleUI();
}
function syncScaleUI() { hud?.querySelectorAll('[data-scale]').forEach((b) => { const on = b.dataset.scale === S.scaleMode; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); }
function coach(text, fadeMs = 0) {
  if (!coachEl) return; coachEl.querySelector('span').textContent = text; coachEl.classList.remove('fade');
  clearTimeout(coachTimer); if (fadeMs) coachTimer = setTimeout(() => coachEl.classList.add('fade'), fadeMs);
}
// keep the HUD clear of the Game Locker: column under the player card, coach line above the sheet / action bar
function layoutHud() {
  if (!hud || hud.classList.contains('hidden')) return;
  const card = document.querySelector('#lk .lk-player')?.getBoundingClientRect();
  const col = hud.querySelector('.ar-col');
  col.style.top = Math.round((card ? card.bottom : 120) + 8) + 'px';
  col.style.left = Math.round(Math.max(8, card ? card.left : 8)) + 'px';
  const lk = document.querySelector('#lk .lk-locker'), act = document.querySelector('#lk .lk-actions');
  const lr = lk && getComputedStyle(lk).display !== 'none' ? lk.getBoundingClientRect() : null, ar = act?.getBoundingClientRect();
  const narrow = innerWidth <= 760, top = narrow && lr ? lr.top : ar ? ar.top : innerHeight - 80;
  coachEl.style.top = ''; coachEl.style.bottom = Math.round(innerHeight - top + 10) + 'px';
  const rr = document.querySelector('#lk .lk-rail')?.getBoundingClientRect(), right = lr && !narrow ? lr.left : rr ? rr.left : innerWidth;
  coachEl.style.left = '0px'; coachEl.style.width = Math.round(right) + 'px';
  // preferred spot as above, but never over a control (landscape phones are tight): nearest free spot to it
  const sp = coachEl.querySelector('span'), cr = sp.getBoundingClientRect();
  if (cr.width > 1 && !coachEl.classList.contains('fade')) {
    const spot = freeSpot(Math.ceil(cr.width), Math.ceil(cr.height), obstacleRects([coachEl]), { cx: cr.left + cr.width / 2, cy: cr.top + cr.height / 2 });
    if (spot) { coachEl.style.width = 'auto'; coachEl.style.bottom = 'auto'; coachEl.style.left = spot.x + 'px'; coachEl.style.top = spot.y + 'px'; }
  } else { coachEl.style.top = ''; }
}
// mirror the studio loader (#loading, hidden in AR by a.css) into the small pill, placed off every control
function syncLoad() {
  if (!loadEl) return;
  const L = $('loading'), on = S.phase !== 'off' && L && !L.classList.contains('done');
  loadEl.classList.toggle('hidden', !on); if (!on) return;
  loadEl.querySelector('span').textContent = ($('loadingText')?.textContent || 'Loading…').replace(/…$/, '').toUpperCase();
  loadEl.querySelector('b').style.width = $('loadingFill')?.style.width || '0%';
  const col = hud?.querySelector('.ar-col')?.getBoundingClientRect(), r = loadEl.getBoundingClientRect();
  const pref = col ? { cx: col.left + r.width / 2, cy: col.bottom + 10 + r.height / 2 } : { cx: innerWidth / 2, cy: innerHeight / 2 };
  const spot = freeSpot(Math.ceil(r.width), Math.ceil(r.height), obstacleRects([loadEl, coachEl]), pref);
  if (spot) { loadEl.style.left = spot.x + 'px'; loadEl.style.top = spot.y + 'px'; }
}

// ───────────────────────── capture sheet ─────────────────────────
let sheetUrl = null, sheetFile = null;
function openSheet({ blob, kind, name, status = '' }) {
  if (!sheet) {
    sheet = el('div', { id: 'arSheet', class: 'lk-mov', role: 'dialog', 'aria-modal': 'true' },
      el('div', { class: 'lk-modal ar-sheet' },
        el('button', { type: 'button', class: 'lk-mx', 'aria-label': 'Close', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>', onclick: closeSheet }),
        el('h2', {}, 'YOUR CAPTURE'), el('div', { class: 'ar-media' }), el('div', { class: 'ar-status' }),
        el('div', { class: 'ar-acts' },
          el('button', { type: 'button', class: 'lk-cw ar-share', onclick: share }, 'SHARE'),
          el('a', { class: 'lk-cw ar-save' }, 'SAVE'))));
    document.body.append(sheet);
  }
  if (sheetUrl) URL.revokeObjectURL(sheetUrl);
  sheetUrl = URL.createObjectURL(blob);
  sheetFile = new File([blob], name, { type: blob.type || (kind === 'image' ? 'image/jpeg' : 'video/mp4') });
  const media = sheet.querySelector('.ar-media'); media.innerHTML = '';
  const m = document.createElement(kind === 'image' ? 'img' : 'video'); m.src = sheetUrl;
  if (kind === 'video') { Object.assign(m, { controls: true, loop: true, muted: true, autoplay: true, playsInline: true }); m.setAttribute('playsinline', ''); }
  media.append(m);
  const save = sheet.querySelector('.ar-save'); save.href = sheetUrl; save.download = name;
  const canShare = !!(navigator.canShare && navigator.share && navigator.canShare({ files: [sheetFile] }));
  sheet.querySelector('.ar-share').classList.toggle('hidden', !canShare);
  sheet.querySelector('.ar-status').textContent = status;
  sheet.classList.remove('hidden');
}
function setSheetStatus(t) { if (sheet) sheet.querySelector('.ar-status').textContent = t; }
function closeSheet() { if (!sheet) return; sheet.classList.add('hidden'); sheet.querySelector('video')?.pause(); }
async function share() {
  if (!sheetFile) return;
  try { await navigator.share({ files: [sheetFile], title: 'Alien on Ape in AR', text: '@alienonape' }); }
  catch (e) { if (e?.name !== 'AbortError') A().toast('Share failed. Use Save instead.', 2600); }
}

// ───────────────────────── AR scene module ─────────────────────────
function makeLights() {           // the studio's studioLights() rig (hemi + key with shadow + rim + fill)
  const g = new THREE.Group(); g.name = 'aoa-ar-lights';
  const h = new THREE.HemisphereLight(0xffffff, 0x30343a, 0.35);
  const k = new THREE.DirectionalLight(0xffffff, 1.5); k.position.set(2.2, 4, 3.5); k.castShadow = true;
  k.shadow.mapSize.set(1024, 1024); k.shadow.bias = -0.0003; k.shadow.normalBias = 0.02;
  const r = new THREE.DirectionalLight(0xbfd4ff, 1.1); r.position.set(-3, 2.5, -3);
  const f = new THREE.DirectionalLight(0xffffff, 0.3); f.position.set(-2.5, 1.2, 3);
  k.target.position.set(0, 0.9, 0); g.add(h, k, k.target, r, f); g.userData.key = k; return g;
}
function fitShadow(lights, worldHeight) {
  const c = lights.userData.key.shadow.camera, e = worldHeight * 0.9;
  Object.assign(c, { left: -e, right: e, top: e, bottom: -e, near: worldHeight * 0.05, far: worldHeight * 8 }); c.updateProjectionMatrix();
}
// camera-view gestures: the feed canvas sits UNDER the Game Locker (z-index -1), so touches on the open view land on
// <body>/#lk; listen on the document once and act only when the touch did not start on a UI control
const CAMERA_TARGETS = new Set(['lk', 'lkStage', 'arFeed', 'arHud', 'c']);
const onCameraView = (t) => !t || t === document.body || t === document.documentElement || CAMERA_TARGETS.has(t.id);
let touchBound = false;
function bindTouch() {
  if (touchBound) return; touchBound = true;
  for (const [type, k] of [['touchstart', 'onStart'], ['touchmove', 'onMove'], ['touchend', 'onEnd'], ['touchcancel', 'onEnd']]) {
    document.addEventListener(type, (e) => { const h = S.xr?.touch; if (!h || S.phase === 'off' || S.phase === 'starting' || !onCameraView(e.target)) return; h[k](e); }, { passive: false });
  }
}
function arModule(root) {
  let scene, camera, renderer, canvas, lights, reticle;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const camPos = new THREE.Vector3();
  let reticleHas = false, scanT0 = 0, last = performance.now(), pop = null;
  const easeOutBack = (x) => 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2);
  const baseScale = () => SCALES[S.scaleMode].height / A().ar.bodyHeight();
  function applyScale(animate) {
    const s = baseScale() * S.pinch;
    if (animate && root.visible) pop = { from: root.scale.x, t: 0 }; else { pop = null; root.scale.setScalar(s); }
    if (lights) fitShadow(lights, A().ar.bodyHeight() * s * 1.3);
    if (reticle) reticle.scale.setScalar(S.scaleMode === 'toy' ? 0.35 : 1);
  }
  function planeHit(nx, ny, y) {
    camera.updateMatrixWorld(); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    ndc.set(nx * 2 - 1, -(ny * 2 - 1)); ray.setFromCamera(ndc, camera); plane.constant = -y;
    const p = new THREE.Vector3(); if (!ray.ray.intersectPlane(plane, p)) return null;
    camera.getWorldPosition(camPos);
    return p.distanceTo(camPos) > (S.scaleMode === 'toy' ? 4 : 9) ? null : p;
  }
  // floor (SLAM ground plane y = 0); Toy mode prefers an 8th Wall feature-point hit on furniture (table / desk)
  function surfaceHit(nx, ny) {
    if (S.scaleMode === 'toy') {
      let hits = []; try { hits = window.XR8.XrController.hitTest(nx, ny, ['FEATURE_POINT']) || []; } catch (e) { /* not tracking yet */ }
      camera.getWorldPosition(camPos);
      const fp = hits.filter((h) => h.position.y > 0.15 && h.position.y < camPos.y - 0.2).sort((a, b) => a.distance - b.distance)[0];
      if (fp) return { p: new THREE.Vector3(fp.position.x, fp.position.y, fp.position.z), surface: 'surface' };
    }
    const g = planeHit(nx, ny, 0); return g ? { p: g, surface: 'floor' } : null;
  }
  function faceCamera(p) {        // yaw so the avatar's own forward (rig basis) points at the phone
    camera.getWorldPosition(camPos);
    const fwd = A().ar.bodyFwd() || new THREE.Vector3(0, 0, 1);
    const yaw = Math.atan2(camPos.x - p.x, camPos.z - p.z) - Math.atan2(fwd.x, fwd.z);
    A().setYaw(THREE.MathUtils.radToDeg(yaw));
  }
  function place(p) {
    root.position.copy(p); faceCamera(p); S.pinch = 1; root.visible = true;
    applyScale(false); root.scale.setScalar(0.0001); pop = { from: 0.0001, t: 0 };
    reticle.visible = false; S.phase = 'placed';
    coach('Drag to move · twist two fingers to rotate · pinch to resize', 4000);
    log('placed', p.toArray().map((v) => v.toFixed(2)).join(','), S.scaleMode);
    document.documentElement.classList.add('aoa-ar-placed');
  }
  function startPlacing() { root.visible = false; S.phase = 'placing'; reticleHas = false; coach('Point at the floor, then tap to place'); document.documentElement.classList.remove('aoa-ar-placed'); }
  function startScanning() { root.visible = false; if (reticle) reticle.visible = false; S.phase = 'scanning'; scanT0 = performance.now(); coach('Move your phone slowly to scan the floor'); document.documentElement.classList.remove('aoa-ar-placed'); }

  // gestures on the camera view: tap to place, 1-finger drag, 2-finger twist (yaw) + pinch (scale)
  const G = { mode: null, startX: 0, startY: 0, t0: 0, moved: false, off: new THREE.Vector3(), a0: 0, d0: 1, yaw0: 0, pinch0: 1 };
  const norm = (t) => { const r = canvas.getBoundingClientRect(); return [(t.clientX - r.left) / r.width, (t.clientY - r.top) / r.height]; };
  const beginDrag = (t) => { G.mode = 'drag'; const [nx, ny] = norm(t), h = planeHit(nx, ny, root.position.y); G.off.copy(root.position).sub(h || root.position); };
  const beginTwist = (a, b) => { G.mode = 'twist'; G.a0 = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX); G.d0 = Math.max(1, Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY)); G.yaw0 = A().state.yaw; G.pinch0 = S.pinch; };
  function onStart(e) {
    e.preventDefault(); const ts = e.touches;
    if (ts.length === 1) { G.startX = ts[0].clientX; G.startY = ts[0].clientY; G.t0 = performance.now(); G.moved = false; if (S.phase === 'placed') beginDrag(ts[0]); else G.mode = 'tap'; }
    else if (ts.length >= 2 && S.phase === 'placed') beginTwist(ts[0], ts[1]);
  }
  function onMove(e) {
    e.preventDefault(); const ts = e.touches;
    if (ts.length === 1 && Math.hypot(ts[0].clientX - G.startX, ts[0].clientY - G.startY) > 12) G.moved = true;
    if (G.mode === 'drag' && ts.length === 1) { const [nx, ny] = norm(ts[0]), h = planeHit(nx, ny, root.position.y); if (h) root.position.set(h.x + G.off.x, root.position.y, h.z + G.off.z); }
    else if (G.mode === 'twist' && ts.length >= 2) {
      const a = ts[0], b = ts[1], ang = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX), d = Math.max(1, Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY));
      A().setYaw(G.yaw0 - THREE.MathUtils.radToDeg(ang - G.a0));
      S.pinch = clamp(G.pinch0 * d / G.d0, PINCH_MIN, PINCH_MAX); applyScale(false);
    }
  }
  function onEnd(e) {
    e.preventDefault(); const ts = e.touches;
    if (G.mode === 'tap' && ts.length === 0 && !G.moved && performance.now() - G.t0 < 600 && S.phase === 'placing') {
      const [nx, ny] = norm(e.changedTouches[0]), hit = surfaceHit(nx, ny);
      if (hit) place(hit.p); else if (reticleHas && reticle.visible) place(reticle.position.clone()); else A().toast('Point at the floor first');
    }
    if (ts.length === 1 && S.phase === 'placed') beginDrag(ts[0]); else if (ts.length === 0) G.mode = null;
  }
  return {
    applyScale, startPlacing, startScanning, get canvas() { return canvas; }, touch: { onStart, onMove, onEnd },
    module: {
      name: 'aoa-ar',
      onStart: ({ canvas: c }) => {
        canvas = c;
        ({ scene, camera, renderer } = window.XR8.Threejs.xrScene());
        renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
        renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture; pmrem.dispose();
        // PMREM deletes its temporary programs: unbind so XR8's GL state save/restore never re-binds a deleted one
        renderer.getContext().useProgram(null); renderer.resetState();
        lights = makeLights(); root.add(lights);
        const catcher = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShadowMaterial({ opacity: 0.3 }));
        catcher.rotation.x = -Math.PI / 2; catcher.position.y = 0.002; catcher.receiveShadow = true; catcher.name = 'aoa-ar-shadow'; root.add(catcher);
        root.visible = false; scene.add(root);
        reticle = new THREE.Group(); reticle.name = 'aoa-reticle';
        const ringM = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.21, 64), new THREE.MeshBasicMaterial({ color: 0x7cff4f, transparent: true, opacity: 0.95, depthWrite: false }));
        const halo = new THREE.Mesh(new THREE.RingGeometry(0.21, 0.222, 64), new THREE.MeshBasicMaterial({ color: 0xf5f3ee, transparent: true, opacity: 0.9, depthWrite: false }));
        const dotM = new THREE.Mesh(new THREE.CircleGeometry(0.03, 32), new THREE.MeshBasicMaterial({ color: 0xff1b20, depthWrite: false }));
        for (const m of [ringM, halo, dotM]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 2; reticle.add(m); }
        reticle.visible = false; scene.add(reticle);
        applyScale(false);
        camera.position.set(0, CAMERA_HEIGHT, 0);
        window.XR8.XrController.updateCameraProjectionMatrix({ origin: camera.position, facing: camera.quaternion });
        bindTouch();
        startScanning();
        log('AR started', renderer.capabilities.isWebGL2 ? 'webgl2' : 'webgl1');
      },
      onUpdate: ({ processCpuResult }) => {
        const now = performance.now(), dt = (now - last) / 1000; last = now;
        const reality = processCpuResult && processCpuResult.reality;
        if (reality) { S.tracking = reality.trackingStatus || S.tracking; S.reason = reality.trackingReason || S.reason; }
        if (root.visible && pop) {
          pop.t = Math.min(1, pop.t + dt / 0.35);
          root.scale.setScalar(Math.max(0.0001, pop.from + (baseScale() * S.pinch - pop.from) * easeOutBack(pop.t)));
          if (pop.t >= 1) pop = null;
        }
        if (S.phase === 'scanning') { if ((S.tracking === 'NORMAL' && now - scanT0 > 1500) || now - scanT0 > 6000) startPlacing(); }
        else if (S.phase === 'placing') {
          const hit = surfaceHit(0.5, 0.55);
          if (hit) { if (!reticleHas) reticle.position.copy(hit.p); else reticle.position.lerp(hit.p, 0.3); reticleHas = true; reticle.visible = true;
            coachEl.querySelector('span').textContent = hit.surface === 'surface' ? 'Tap to place on this surface' : 'Tap to place the alien'; }
          else { reticle.visible = false; coachEl.querySelector('span').textContent = 'Point your phone at the floor'; }
        }
      },
    },
  };
}
export function setScaleMode(mode) {
  if (!SCALES[mode]) return; S.scaleMode = mode; S.pinch = 1; syncScaleUI(); S.xr?.applyScale(true);
}

// ───────────────────────── camera canvas sizing ─────────────────────────
// Replaces XRExtras.FullWindowCanvas, which (a) on iOS writes an opaque inline body background (black in dark mode,
// white in light mode) that paints OVER our z-index:-1 camera canvas -> black/white screen on iPhone; (b) on phones it
// waits (rAF loop) until the viewport shape matches window.orientation, which never happens on the unfolded Galaxy Z Fold
// (orientation 0 but the inner screen is wider than tall) -> the canvas stays at its default 300x150 in the top-left;
// (c) on phones it ignores 'resize', so folding/unfolding leaves a stretched feed with a stale drawing buffer.
// This module sizes the canvas to the current viewport in CSS px and the drawing buffer to CSS px * devicePixelRatio,
// capped to the camera resolution (as before), and re-fits on resize, orientationchange, visualViewport resize,
// screen.orientation change, and a cheap per-frame check (fold transitions can settle after the events fire).
function fitCanvasModule() {
  let canvas = null, vw = 0, vh = 0, last = '', timers = [];
  const viewport = () => {
    const vv = window.visualViewport, sc = vv && vv.scale ? vv.scale : 1;
    // layout viewport in CSS px; visualViewport only when not pinch-zoomed (it shrinks while zoomed)
    let w = innerWidth, h = innerHeight;
    if (vv && Math.abs(sc - 1) < 0.01 && vv.width > 0 && vv.height > 0) { w = vv.width; h = vv.height; }
    if (!(w > 0 && h > 0)) { w = document.documentElement.clientWidth || screen.width; h = document.documentElement.clientHeight || screen.height; }
    return [Math.round(w), Math.round(h)];
  };
  // the engine rewrites the canvas's inline width/height to its buffer size; pin the CSS size with !important
  function setCss(w, h) {
    const st = canvas.style, imp = (k, v) => st.setProperty(k, v, 'important');
    imp('position', 'fixed'); imp('left', '0px'); imp('top', '0px'); imp('width', w + 'px'); imp('height', h + 'px');
    imp('margin', '0'); imp('padding', '0'); imp('border', '0'); imp('display', 'block');
  }
  function fit() {
    if (!canvas) return;
    const [w, h] = viewport(), dpr = window.devicePixelRatio || 1;
    let bw = w * dpr, bh = h * dpr;
    // cap the buffer to the camera feed's resolution (in the viewport's orientation); never upscale beyond it
    const vl = Math.max(vw, vh) || 1920, vs = Math.min(vw, vh) || 1080;
    const k = Math.min(1, vl / Math.max(bw, bh), vs / Math.min(bw, bh));
    bw = Math.max(1, Math.round(bw * k)); bh = Math.max(1, Math.round(bh * k));
    const key = `${w}x${h}@${bw}x${bh}`; if (key === last) { if (canvas.style.width !== w + 'px' || canvas.style.height !== h + 'px') setCss(w, h); return; } last = key;
    setCss(w, h);
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    if (DEBUG) log('canvas', key, 'video', vw + 'x' + vh);
  }
  const later = () => { fit(); timers.forEach(clearTimeout); timers = [100, 300, 700].map((t) => setTimeout(fit, t)); };   // iOS reports stale sizes right after orientationchange
  const on = (add) => {
    const m = add ? 'addEventListener' : 'removeEventListener';
    window[m]('resize', later); window[m]('orientationchange', later);
    window.visualViewport?.[m]('resize', later); screen.orientation?.[m]?.('change', later);
  };
  return {
    fit,
    pipelineModule: () => ({
      name: 'aoa-fit-canvas',
      onAttach: ({ canvas: c, videoWidth, videoHeight }) => { canvas = c; vw = videoWidth || 0; vh = videoHeight || 0; last = ''; on(true); fit(); },
      onDetach: () => { on(false); timers.forEach(clearTimeout); canvas = null; last = ''; },
      onVideoSizeChange: ({ videoWidth, videoHeight }) => { vw = videoWidth; vh = videoHeight; last = ''; fit(); },
      onCameraStatusChange: ({ status, video }) => { if (status === 'hasVideo' && video) { vw = video.videoWidth; vh = video.videoHeight; last = ''; fit(); } },
      onDeviceOrientationChange: later,
      onUpdate: () => { const [w, h] = viewport(); if (!last.startsWith(`${w}x${h}@`) || canvas?.style.width !== w + 'px' || canvas?.style.height !== h + 'px') fit(); },
    }),
  };
}

// ───────────────────────── start / exit ─────────────────────────
let root = null, feed = null;
// `perms`: the iOS motion-permission promise, requested synchronously inside the user's tap by the caller
export async function startAR(perms = Promise.resolve([])) {
  if (S.phase !== 'off') return;
  S.phase = 'starting'; buildHud(); loadWmFont();
  const permRes = await perms; if (permRes?.length) log('motion permission', permRes.join(','));
  let XR8;
  try { XR8 = await loadEngine(); }
  catch (e) { S.phase = 'off'; A().toast('AR engine failed to load. Check your connection.', 3500); console.warn('[aoa-ar]', e); return false; }
  const XRExtras = window.XRExtras;
  root = new THREE.Group(); root.name = 'aoa-ar-root';
  A().ar.enter(root);
  hud.classList.remove('hidden'); layoutHud(); clearInterval(layoutIv); layoutIv = setInterval(layoutHud, 300); clearInterval(loadIv); loadIv = setInterval(syncLoad, 100);
  coach('Starting camera…');
  const ar = arModule(root); S.xr = ar;
  const fitter = fitCanvasModule();
  XR8.XrController.configure({ scale: 'responsive', disableWorldTracking: false });
  XR8.CanvasScreenshot.configure({ maxDimension: 1920, jpgCompression: 90 });
  XR8.MediaRecorder.configure({ maxDurationMs: 8000, maxDimension: 1280, enableEndCard: false, requestMic: XR8.MediaRecorder.RequestMicOptions.MANUAL, fileNamePrefix: 'alienonape-ar-' });
  XR8.addCameraPipelineModules([
    XR8.GlTextureRenderer.pipelineModule(),      // camera feed
    XR8.Threejs.pipelineModule(),                // three.js scene driven by the 6DoF camera
    XR8.XrController.pipelineModule(),           // SLAM
    XR8.CanvasScreenshot.pipelineModule(),       // photo of the composited canvas
    XR8.MediaRecorder.pipelineModule(),          // MP4 of the composited canvas
    fitter.pipelineModule(),                     // full-viewport camera canvas (replaces XRExtras.FullWindowCanvas, see fitCanvasModule)
    XRExtras.Loading.pipelineModule(),           // camera / motion permission handling + error screens
    XRExtras.RuntimeError.pipelineModule(),
    XRExtras.PauseOnHidden.pipelineModule(),
    ar.module,
    { name: 'aoa-ar-status', onCameraStatusChange: ({ status, reason }) => {
        log('camera', status, reason || '');
        if (status === 'hasVideo') { clearTimeout(camWatch); camWatch = null; hud?.classList.remove('ar-stuck'); }
        if (status === 'failed') arStuck(reason === 'NOT_ALLOWED' || /denied|permission/i.test(String(reason || '')) ? 'Camera access was denied.' : 'Camera unavailable.');
      },
      onException: (e) => { log('XR exception', e?.message || String(e)); } },
  ]);
  feed = document.createElement('canvas'); feed.id = 'arFeed';
  document.body.prepend(feed);
  { const w = innerWidth, h = innerHeight, d = devicePixelRatio || 1;   // sized before XR8.run (never the default 300x150)
    Object.assign(feed.style, { position: 'fixed', left: '0px', top: '0px', width: w + 'px', height: h + 'px' }); feed.width = Math.round(w * d); feed.height = Math.round(h * d); }
  // [2026-10-24] AR exit trap fix, part 2: if the camera never starts (denied / blocked / no device), say so in our own HUD and
  // keep EXIT on top of the 8th Wall error screen (CSS #arHud z-index) instead of leaving the user on a dead page.
  clearTimeout(camWatch); { const t0 = performance.now();
    const poll = () => {      // 8th Wall's own "permissions denied" screen → say it at once; nothing at all after 20 s → say it then
      const err = [...document.querySelectorAll('#loadingContainer, .xrextras-loading, #requestingCameraPermissions, #cameraPermissionsErrorApple, #deviceMotionErrorApple')]
        .some((n) => n.offsetParent !== null && /denied|prevented|permission|not supported/i.test(n.textContent || ''));
      if (err) { camWatch = null; arStuck('Camera or motion access was blocked.'); return; }
      if (performance.now() - t0 > 20000) { camWatch = null; arStuck('The camera didn\'t start.'); return; }
      camWatch = setTimeout(poll, 1000);
    };
    camWatch = setTimeout(poll, 1500); }
  XR8.run({ canvas: feed, allowedDevices: params.has('aranydevice') ? XR8.XrConfig.device().ANY : XR8.XrConfig.device().MOBILE_AND_HEADSETS });
  return true;
}
let camWatch = null;
function arStuck(why) {
  coach(`${why} Allow camera and motion access for this site in your browser settings, then tap EXIT and try again.`);
  hud?.classList.add('ar-stuck'); hud?.classList.remove('hidden');
}
export async function exitAR() {
  if (S.phase === 'off' || S.phase === 'starting' && !root) return;
  clearTimeout(camWatch); camWatch = null; hud?.classList.remove('ar-stuck');
  if (S.recording) { try { window.XR8.MediaRecorder.stopRecording(); } catch {} }
  try { window.XR8?.stop(); window.XR8?.clearCameraPipelineModules(); } catch (e) { console.warn('[aoa-ar] stop', e); }
  feed?.remove(); feed = null; document.querySelectorAll('#loadingContainer,.xrextras-loading').forEach((n) => n.remove?.());
  if (root) { root.parent?.remove(root); }
  A().ar.exit();
  root?.clear(); root = null; S.xr = null; S.phase = 'off'; S.pinch = 1;
  clearInterval(layoutIv); clearInterval(loadIv); loadEl?.classList.add('hidden'); hud?.classList.add('hidden'); closeSheet();
  document.documentElement.classList.remove('aoa-ar-placed');
}

// ───────────────────────── capture ─────────────────────────
async function photo() {
  if (!window.XR8 || S.recording) return null;
  flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
  try {
    await loadWmFont();
    const b64 = await window.XR8.CanvasScreenshot.takeScreenshot({ onProcessFrame: ({ ctx }) => drawWatermark(ctx) });
    const bin = atob(b64), arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const blob = new Blob([arr], { type: 'image/jpeg' });
    openSheet({ blob, kind: 'image', name: `alienonape-ar-${A().state.id}-${stamp()}.jpg` }); S.lastPhoto = blob; return blob;
  } catch (e) { A().toast('Photo failed: ' + (e?.message || e), 3000); log('photo error', String(e?.message || e)); return null; }
}
const extFor = (type) => (/mp4/.test(type) ? 'mp4' : /webm/.test(type) ? 'webm' : /quicktime/.test(type) ? 'mov' : 'mp4');
// record `seconds` (5 or 10) of the composited camera + alien; resolves with the final video blob (MP4 where possible)
function video(seconds = 5) {
  const XR8 = window.XR8; if (!XR8 || S.recording) return Promise.resolve(null);
  return new Promise((resolve) => {
    let previewBlob = null, iv = 0, done = false; const name = () => `alienonape-ar-${A().state.id}-${stamp()}`;
    const finish = (b) => { if (done) return; done = true; resolve(b); };
    S.recording = true; document.body.classList.add('aoa-recording');
    XR8.MediaRecorder.configure({ maxDurationMs: Math.round(seconds * 1000) });
    const ui = (on) => { S.recording = on; clearInterval(iv); $('rec')?.classList.toggle('hidden', !on); if (!on) document.body.classList.remove('aoa-recording'); };
    loadWmFont().then(() => XR8.MediaRecorder.recordVideo({
      onStart: () => { log('rec start', seconds + 's'); $('rec')?.classList.remove('hidden'); const t0 = performance.now(); iv = setInterval(() => { const r = $('recT'); if (r) r.textContent = Math.min(seconds, (performance.now() - t0) / 1000).toFixed(1); }, 100); },
      onProcessFrame: ({ ctx }) => drawWatermark(ctx),
      onStop: () => { ui(false); A().toast('Processing video…', 1500); },
      onPreviewReady: (r) => { previewBlob = r?.videoBlob || null; if (previewBlob) openSheet({ blob: previewBlob, kind: 'video', name: `${name()}.${extFor(previewBlob.type)}`, status: 'Finalizing MP4…' }); },
      onFinalizeProgress: ({ progress, total }) => setSheetStatus(`Finalizing MP4… ${Math.round((100 * progress) / Math.max(1, total))}%`),
      onVideoReady: (r) => { const blob = r?.videoBlob; if (!blob) return finish(previewBlob);
        openSheet({ blob, kind: 'video', name: `${name()}.${extFor(blob.type)}`, status: `${seconds}s · ${blob.type ? blob.type.split(';')[0] : ''}` }); S.lastVideo = blob; finish(blob); },
      onError: (e) => { ui(false); log('rec error', String(e?.message || e?.error || e));
        if (previewBlob) { setSheetStatus('MP4 conversion failed, this is the WebM version'); finish(previewBlob); } else { A().toast('Video failed: ' + (e?.message || 'recorder error'), 4000); finish(null); } },
    }));
  });
}
export const api = { photo, video, get recording() { return S.recording; } };
window.aoaAR = { S, SCALES, startAR, exitAR, setScaleMode, api, drawWatermark };
