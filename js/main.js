// AoA Studio — Game Locker 3D studio for the Alien on Ape collection.
// Private dev build. S3 URLs are fine in code but don't show them in public posts.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { FreeOrbitControls } from './free_orbit.js?v=bk202612180906';
import { createUnderwater } from './underwater.js?v=bk202612180906';
import { createAhLife } from './ah_life.js?v=bk202612180906';   // [2026-11-19] Alien House sea life, birds, audio
import { createAhSky, createAhSkyEnv, cyclePose, CYCLE_JUMPS, AH_NOON } from './ah_sky.js?v=bk202612180906';  // [2026-11-19] Goku sky + VIPER sun + day cycle
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { S3, PROXY, META_URL, MML_URL, GLB_URL, GOCHAIN, GOCHAIN_URL, PFP_URL, ID_MIN, ID_MAX, TRAIT_BACKGROUNDS, traitBackground, DEFAULT_BG, SLOTS, SKIN_EYES, YUGA_IDLE, GM_MUG_URL, BAYC_FRENS, baycFren, isAlienId, isBaycId, BAYC_SUPPLY, BAYC_GLB_URL, BAYC_TRAITS_URL, BAKC , BAYC_PFP_INDEX_URL, BAYC_IPFS, baycBackground, BOTB_TOKENS, BOTB_DEFAULT, botbToken, BOTB_MIN, BOTB_MAX, isBotbId, BOTB_META_BASE, BOTB_MML_BASE, BOTB_ARWEAVE, botbBackground } from './config.js?v=bk202612180906';
import { Poser, POSES, KI_WIND, KI_LOOP, kiState, KF_STAND, KF_RISE, KF_LOOP, KF_HOVER, kfState, restArms } from './poses.js?v=bk202612180906';
import { cosmoCheer, cosmoIdle, cosmoStars, COSMO_CHEER_DURATION, nanaFloat } from './cosmo_moves.js?v=bk202612180906';
import { DANCES, bakeDance } from './dances.js?v=bk202612180906';
import { hasWebCodecs, xSize, createMp4Encoder, fixMp4Duration } from './recorder.js?v=bk202612180906';
import { GM_POSES, MUG_OFFSET, MUG_OFFSET_BAYC_ADD } from './gm_poses.js?v=bk202612180906';
import { bakeSpline } from './gm_spline.js?v=bk202612180906';
import wallet from './wallet.js?v=bk202612180906';
import sfx from './sfx.js?v=bk202612180906';
import { startRecAudio, pickAudioCodec } from './rec_audio.js?v=bk202612180906';   // [2026-10-24] SFX into recordings   // shared sound-FX helper (Nana ki-float SFX; reuse for other emotes)
import { fdApply, fdLegs, fdState, fdParams, kiFloat, kmState, KM_FIRE } from './poses.js?v=bk202612180906';
import { NUKE, NUKE_CUES, NUKE_SFX_FILES, NUKE_ENDING, nukeHover, zeroG, zeroGLimbs, voidsRename, voidsIdle, createNuke, createUIGlitch } from './voids_nuke.js?v=bk202612180906';
import { MUDWATER, MUD_CUES } from './mudwater_packs.js?v=bk202612180906';
import { bakcMml, bakcOwned, isBakcId } from './bakc.js?v=bk202612180906';
import { PREVIEW_OPEN } from './preview_env.js?v=bk202612180906';   // [2026-12-04] previews: everything unlocked   // [2026-12-04] BAKC dogs (Alien Frens)
import { createMudwaterFX, UNSTICK } from './mudwater_packs_fx.js?v=bk202612180906';   // [2026-10-31] v5.2 Mudwater FX (beams / card burst + rain / slap card)   // [2026-10-31] Mudwater packs emote (Alien Frens): GLB path + clip name   // [2026-10-27] The Voids fren + NUKE emote
let ahSky = null, ahSkyEnv = null, ahEnvStep = -1, ahRig = null, ahSign = null, ahCycleHold = null;   // [2026-11-20] shared AH sky + day cycle on every Boneyard scene

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const FORCE_PROXY = params.get('proxy') === '1';
if (params.get('ui') === '0') document.body.classList.add('noui');

// ───────────────────────── renderer / scene ─────────────────────────
const canvas = $('c');
// viewport: the window by default; the Game Locker hosts the canvas in its own stage element (aoa.attach)
let host = null, layoutInsets = null;
// [2026-10-31] FULL-SCREEN STAGE (owner request; ported from the local 'cinema' view used for the Mudwater trailer, never shipped).
// Clean full-screen view: only the 3D canvas, letterboxed to the chosen FRAME (9:16 or 16:9) and centred on black, plus a
// small control bar (DOM, never drawn on the canvas, so never in a recording) placed in the free letterbox space beside or
// below the frame: EXIT · 9:16/16:9 · MOVE/TURN · RESET · 5S/10S · RECORD (MOVE/TURN removed 2026-11-01). The canvas IS the frame, so RECORD (the normal
// exportVideo: WebCodecs H.264 yuv420p + AAC, CFR 30, faststart MP4, X-sized; non-holder watermark) records exactly it.
// 'Auto': ?fs=1 (or ?full=1) opens straight into the stage; the browser's real Fullscreen API needs a user gesture, so it is
// requested by the FULL SCREEN button tap itself and, for a stage opened by link, on the first tap inside it. iPhone Safari has
// no element fullscreen: the stage is then a CSS full-viewport view (same layout, browser bars stay). Default frame follows
// the device: portrait → 9:16, landscape → 16:9. F toggles, Esc leaves. Nothing outside the stage changes (no new touch,
// scroll or swipe handling on the page; the canvas keeps its existing touch-action).
let stageFS = false, stageAR = innerWidth >= innerHeight ? 16 / 9 : 9 / 16, stageSaved = null, stageWantFS = false, stageRealFS = false, stageEl = null, stageCd = null, stageSide = 'bottom';
const STAGE_BAR = 60;                          // px kept free for the control bar (beside or below the frame)
const fsApi = () => document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
function stageFit(W, H) { return W / H > stageAR ? [Math.round(H * stageAR), H] : [W, Math.round(W / stageAR)]; }
function stageBox() {                          // largest frame of the chosen aspect that leaves room for the bar (below or beside)
  const W = innerWidth, H = innerHeight, m = 6, a = stageFit(W - 2 * m, H - STAGE_BAR - 2 * m), b = stageFit(W - STAGE_BAR - 2 * m, H - 2 * m);
  stageSide = a[0] * a[1] >= b[0] * b[1] ? 'bottom' : 'right';
  return (stageSide === 'bottom' ? a : b).map((v) => Math.max(32, v));
}
const vw = () => (stageFS ? stageBox()[0] : host ? Math.max(1, host.clientWidth) : innerWidth), vh = () => (stageFS ? stageBox()[1] : host ? Math.max(1, host.clientHeight) : innerHeight);
function placeStage() {
  if (!stageFS) {
    if (canvas.dataset.stage) { delete canvas.dataset.stage; canvas.style.cssText = host ? 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none' : ''; }
    return;
  }
  const [w, h] = stageBox(), W = innerWidth, H = innerHeight, m = 6;
  const left = stageSide === 'bottom' ? (W - w) / 2 : Math.max(m, (W - STAGE_BAR - w) / 2), top = stageSide === 'bottom' ? Math.max(m, (H - STAGE_BAR - h) / 2) : (H - h) / 2;
  canvas.dataset.stage = '1';
  for (const [k, v] of [['position', 'fixed'], ['inset', 'auto'], ['left', left + 'px'], ['top', top + 'px'], ['width', w + 'px'], ['height', h + 'px'], ['z-index', '9000'], ['outline', '1px solid rgba(255,255,255,.16)']]) canvas.style.setProperty(k, v, 'important');
  if (stageEl) {
    stageEl.dataset.side = stageSide;
    if (stageSide === 'bottom') Object.assign(stageEl.style, { left: '50%', top: Math.min(H - STAGE_BAR + 4, top + h + 6) + 'px', transform: 'translateX(-50%)', right: 'auto', bottom: 'auto' });
    else Object.assign(stageEl.style, { left: Math.min(W - STAGE_BAR + 4, left + w + 6) + 'px', top: '50%', transform: 'translateY(-50%)', right: 'auto', bottom: 'auto' });
  }
}
// [2026-11-01] owner: the MOVE / TURN toggle is gone; the full-screen stage uses exactly the normal Studio camera controls (same
// controls.touches / mouseButtons / pan / zoom / distance limits as set by frameCamera + byCamera). setStage still snapshots and
// restores them on exit (no-op now, kept as a safety net). stageControls() stays as a no-op hook for older callers.
function stageControls() {}
function stageReqFS() {                        // real Fullscreen API (needs a user gesture); iPhone Safari: no API → CSS stage only
  const f = fsApi(); if (!f || fsEl()) return;
  try { const p = f.call(document.documentElement, { navigationUI: 'hide' }); stageWantFS = false; p?.catch?.(() => {}); } catch (e) { /* not allowed now */ }
}
function stageFirstTap() { if (stageFS && stageWantFS) stageReqFS(); }
addEventListener('pointerdown', stageFirstTap, { capture: true, passive: true });
const onFsChange = () => { const on = !!fsEl(); if (stageRealFS && !on && stageFS && !recording) setStage(false); stageRealFS = on; setTimeout(onResize, 60); };
document.addEventListener('fullscreenchange', onFsChange); document.addEventListener('webkitfullscreenchange', onFsChange);
function stageUi() {
  if (!stageFS) { stageEl?.remove(); stageEl = null; return; }
  if (!stageEl) {
    stageEl = document.createElement('div'); stageEl.id = 'stageUi'; stageEl.setAttribute('role', 'toolbar'); stageEl.setAttribute('aria-label', 'Full screen controls');
    stageEl.innerHTML = '<button data-x title="Exit full screen (Esc)" aria-label="Exit full screen">✕</button><button data-ar title="Frame: 9:16 / 16:9"></button>'
      + '<button data-reset title="Reset framing" aria-label="Reset framing">⟲</button>'
      + '<button data-len title="Clip length"></button><button data-rec class="rec" title="Record the frame"><i></i><span>REC</span></button>';
    const q = (s) => stageEl.querySelector(s);
    q('[data-x]').onclick = () => { if (!recording && !stageCd) setStage(false); };
    q('[data-ar]').onclick = () => { if (recording || stageCd) return; stageAR = stageAR > 1 ? 9 / 16 : 16 / 9; stageRelayout(); };
    q('[data-reset]').onclick = () => { if (!recording) { frameCamera(); needRender(10); } };
    q('[data-len]').onclick = () => { if (recording || stageCd) return; const c = window.__aoaClip; if (c) c.len = c.len === 5 ? 10 : 5;   /* [2026-11-01] 8S -> 10S */ stageUi(); };
    q('[data-rec]').onclick = () => stageRecord();
    document.body.appendChild(stageEl);
  }
  const q = (s) => stageEl.querySelector(s), len = window.__aoaClip?.len || 5;
  q('[data-ar]').textContent = stageAR > 1 ? '16:9' : '9:16';
  q('[data-len]').textContent = len + 'S';
  const busy = recording || !!stageCd; stageEl.classList.toggle('busy', busy);
  q('[data-rec] span').textContent = stageCd ? 'CANCEL' : recording ? 'REC…' : 'REC';
  placeStage();
}
async function stageRecord() {
  if (stageCd) { stageCd.cancel(); return; }
  if (recording) return;
  const len = window.__aoaClip?.len || 5;
  const go = await new Promise((res) => {                      // 3-2-1 over the frame (DOM, not recorded)
    const el = document.createElement('div'); el.id = 'stageCount'; document.body.appendChild(el);
    let k = 3, t = 0; const end = (ok) => { clearTimeout(t); el.remove(); stageCd = null; stageUi(); res(ok); };
    stageCd = { cancel: () => { end(false); toast('Recording cancelled'); } };
    const step = () => { if (k === 0) return end(true); const r = canvas.getBoundingClientRect(); Object.assign(el.style, { left: r.left + r.width / 2 + 'px', top: r.top + r.height / 2 + 'px' }); el.innerHTML = `<b>${k}</b><span>${len}S CLIP</span>`; k--; t = setTimeout(step, 1000); };
    stageUi(); step();
  });
  if (!go) return;
  const p = exportVideo(len); stageUi(); await p; stageUi();
}
// [2026-11-01] main RECORD bar -> 'Full screen' choice (layouts/a.js record picker): open the stage at the picked aspect and run
// the stage's own REC (same countdown / encoder / output as the stage REC button). Call from the tap handler (fullscreen needs the gesture).
function stageRecordAt(aspect) {
  if (recording || stageCd) return false;
  setStage(true); if (!stageFS) return false;
  stageAR = aspect === '9:16' ? 9 / 16 : aspect === '16:9' ? 16 / 9 : stageAR; stageRelayout();
  stageRecord(); return true;
}
function stageRelayout() { applyPixelRatio(); onResize(); frameCamera(); stageUi(); needRender(20); }
function setStage(on, { fs = true } = {}) {
  on = !!on; if (on === stageFS) return stageFS;
  if (!on && (recording || stageCd)) return stageFS;
  stageFS = on;
  if (on) {
    stageAR = innerWidth >= innerHeight ? 16 / 9 : 9 / 16;
    stageSaved = { touches: { ...controls.touches }, mouseButtons: { ...controls.mouseButtons }, enablePan: controls.enablePan, screenSpacePanning: controls.screenSpacePanning, enableZoom: controls.enableZoom, minDistance: controls.minDistance, maxDistance: controls.maxDistance };
    document.body.classList.add('aoa-stage', 'noui');
    if (fs) stageReqFS(); else stageWantFS = !!fsApi();
  } else {
    document.body.classList.remove('aoa-stage'); if (params.get('ui') !== '0') document.body.classList.remove('noui');
    stageWantFS = false; if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
    if (stageSaved) { Object.assign(controls, { enablePan: stageSaved.enablePan, screenSpacePanning: stageSaved.screenSpacePanning, enableZoom: stageSaved.enableZoom, minDistance: stageSaved.minDistance, maxDistance: stageSaved.maxDistance }); controls.touches = stageSaved.touches; controls.mouseButtons = stageSaved.mouseButtons; stageSaved = null; }
  }
  stageUi(); stageRelayout(); emit('stage', { on });
  return stageFS;
}
addEventListener('aoa:recording', () => stageUi());
addEventListener('keydown', (e) => {
  if (e.target?.closest?.('input,textarea,[contenteditable]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'f' || e.key === 'F') { setStage(!stageFS); return; }
  if (e.key === 'Escape' && stageFS && !fsEl()) setStage(false);
});
const emit = (type, detail) => { needRender(8); dispatchEvent(new CustomEvent('aoa:' + type, { detail })); };
// [perf 2026-10-24] render on demand: the frame loop keeps running (clocks, SFX, controls), but the GPU only draws when
// something can change on screen: an animated pose / dance / frens / FX, camera or yaw movement, input, a state update,
// loading, recording or AR. Otherwise: the spinning pedestal rings tick at ~30 fps, a fully still scene refreshes at 4 fps
// (safety net for async texture/GLB arrivals). ?alwaysrender restores the old every-frame loop.
var rodDirty = 4;
// [2026-10-24] Record: every clock is reset to 0 and held there (no dt, no SFX) until the first video frame is captured,
// so frame 0 of the file is animation frame 0 and the sounds start with it.
var recHold = false;
function needRender(n = 2) { rodDirty = Math.max(rodDirty, n); }
for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchmove', 'resize']) addEventListener(ev, () => needRender(ev === 'pointermove' ? 3 : 20), { passive: true, capture: true });
document.addEventListener('visibilitychange', () => needRender(10));
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
// [perf audit 2026-10-24] touch devices (phones, foldables) render at <=1.5x instead of 2x: ~44% fewer pixels per frame (and per bloom pass)
const LOW_GPU = (matchMedia('(pointer: coarse)').matches || params.has('lowgpu')) && !params.has('higpu');
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));   // capped per scene in applyPixelRatio() (1.5x on phones in Boneyard only)
renderer.setSize(vw(), vh(), false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, vw() / vh(), 0.03, 400);
camera.position.set(0, 1.0, 5);
const controls = new FreeOrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 0.6; controls.maxDistance = 12;
controls.target.set(0, 0.9, 0);

const pmrem = new THREE.PMREMGenerator(renderer);
const roomEnv = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
scene.environment = roomEnv;

const stage = new THREE.Group(); stage.name = 'stage'; scene.add(stage);      // avatar container (yaw + lift)
const envGroup = new THREE.Group(); envGroup.name = 'env'; scene.add(envGroup); // env props (floor, grid…)
const lightGroup = new THREE.Group(); scene.add(lightGroup);
// ── AR ("Your Room" place, js/ar.js): while AR runs, `stage` (avatar + wardrobe + Chesp) is re-parented into the 8th Wall
// scene under a placed/scaled root. Poses, dances and bakes measure bones in world space at the avatar's natural size,
// so every pose evaluation runs with `stage` briefly detached (world = its own transform, exactly as in the studio).
const AR = { active: false, saved: null, api: null };
// ── ARMORY (js/armory.js): same idea as AR: `stage` moves into the bunker scene under the player root; the armory module
// renders its own scene + camera from tickBody(). `hook(dt)` runs every frame (teleport sequencing, also in the studio).
const ARM = { active: false, saved: null, api: null, hook: null, manual: false, noRaf: false, fixedDt: null, noRender: false };
function withDetached(fn) {
  const p = stage.parent;
  if ((!AR.active && !ARM.active) || !p || p === scene) return fn();
  p.remove(stage);
  try { return fn(); } finally { p.add(stage); }
}
// run fn with the avatar back in the studio scene (pose thumbnails while AR runs); synchronous only
function inStudio(fn) {
  const p = stage.parent;
  if ((!AR.active && !ARM.active) || p === scene) return fn();
  const a = AR.active, m = ARM.active, px = stage.position.x, pz = stage.position.z;
  scene.add(stage); AR.active = false; ARM.active = false; stage.position.x = 0; stage.position.z = 0;
  try { return fn(); } finally { AR.active = a; ARM.active = m; stage.position.x = px; stage.position.z = pz; p.add(stage); }
}

// ───────────────────────── loading helpers ─────────────────────────
// Network layer shared with the inline preboot script in index.html (window.__aoaPre): it starts the first token's
// metadata/MML/GLB downloads before this module has even loaded; we reuse those in-flight requests here.
const PRE = window.__aoaPre || (() => {           // fallback when index.html's preboot is missing (e.g. embedded)
  const P = { id: null, bufs: new Map(), texts: new Map(), track: null, shown: 0 };
  P.buf = (url, opt = {}) => { let e = P.bufs.get(url); if (e) return e; e = { loaded: 0, total: 0, done: false, prefetch: !!opt.prefetch, abort() {} };
    e.p = fetch(opt.via || url).then((r) => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.arrayBuffer(); }).then((b) => { e.loaded = e.total = b.byteLength; e.done = true; return b; });
    e.p.catch(() => P.bufs.delete(url)); P.bufs.set(url, e); return e; };
  P.text = (url) => { if (!P.texts.has(url)) { const t = fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.text(); }); t.catch(() => P.texts.delete(url)); P.texts.set(url, t); } return P.texts.get(url); };
  P.frac = () => (P.track?.done ? 1 : 0.5); P.begin = () => { P.track = { urls: [], step: 0, have: new Set() }; P.shown = 0; };
  return (window.__aoaPre = P);
})();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('./vendor/three/examples/jsm/libs/draco/gltf/');
const ktx2Loader = new KTX2Loader();
ktx2Loader.setTranscoderPath('./vendor/three/examples/jsm/libs/basis/');
ktx2Loader.detectSupport(renderer);
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setDRACOLoader(dracoLoader).setKTX2Loader(ktx2Loader);   // [perf audit] meshopt-compressed GLBs (cosmo, GOchain, future S3 parts); Draco for Alien House / Arena spots; KTX2 for AH life
const glbCache = new Map();                      // url -> Promise<gltf> (parsed once, cloned per use; small LRU, see trimGlbCache)
const toProxy = (url) => url.startsWith(S3) ? PROXY + url.slice(S3.length) : url;
async function fetchText(url) {
  if (!FORCE_PROXY) { try { return await PRE.text(url); } catch (e) { console.warn('[aoa] direct fetch failed, trying proxy', e.message); } }
  const r = await fetch(toProxy(url)); if (!r.ok) throw new Error(`${r.status} ${toProxy(url)}`); return r.text();
}
// raw bytes (shared, progress-tracked, de-duplicated): direct S3 first, then the same-origin /s3 proxy
async function fetchBuf(url, opt = {}) {
  try { return await PRE.buf(url, opt).p; }
  catch (e) {
    if (e?.name === 'AbortError' || url === toProxy(url)) throw e;
    console.warn('[aoa] glb direct fetch failed, trying proxy', e?.message || e);
    return PRE.buf(url, { ...opt, via: toProxy(url) }).p;
  }
}
function rawGLB(url) {
  if (!glbCache.has(url)) {
    const p = (async () => {
      const buf = await fetchBuf(url);
      const g = await gltfLoader.parseAsync(buf, url.slice(0, url.lastIndexOf('/') + 1));
      PRE.bufs.delete(url);                      // the parsed scene is cached; drop the raw bytes
      return g;
    })();
    p.catch((e) => { glbCache.delete(url); PRE.bufs.delete(url); console.warn('[aoa] glb load failed', url, e?.message || e); });
    glbCache.set(url, p);
  } else { const p = glbCache.get(url); glbCache.delete(url); glbCache.set(url, p); }   // LRU touch
  return glbCache.get(url);
}
function loadGLB(url) {
  return rawGLB(url).then((g) => ({ scene: SkeletonUtils.clone(g.scene), animations: g.animations || [] }));
}
// keep at most GLB_CACHE parsed GLBs; evicted ones that aren't on stage are disposed (GPU memory on phones)
const GLB_CACHE = 14;
function trimGlbCache() {
  const inUse = new Set([state.body?.file, ...[...state.parts.values()].map((p) => p.file)].filter(Boolean).map(GLB_URL));
  if ([...state.parts.values()].some((p) => p.file === GOCHAIN.slotFile)) { const gf = gcFiles(); inUse.add(GOCHAIN_URL(gf.chain)); inUse.add(GOCHAIN_URL(gf.card)); }   // GOchain GLBs
  for (const [url, p] of glbCache) {
    if (glbCache.size <= GLB_CACHE) break;
    if (inUse.has(url) || (PRE.track?.urls || []).includes(url)) continue;
    glbCache.delete(url);
    p.then((g) => g.scene.traverse((o) => { if (!o.isMesh) return; o.geometry?.dispose(); for (const m of [].concat(o.material)) { if (!m) continue; for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); } }), () => {});
  }
}
// loader overlay: text + real byte progress (the bar itself is driven by the preboot ticker from PRE.track)
function showLoading(text, urls = []) {
  if ($('loading').classList.contains('done')) PRE.pickLoader?.();   // a fresh overlay gets a random loader (A or B)
  $('loading').classList.remove('done'); $('loadingText').textContent = text;
  PRE.begin(); PRE.track.step = 1; PRE.track.urls = urls.slice(); $('loadingFill').style.width = '0%';
}
function trackUrls(urls) { if (!PRE.track) PRE.begin(); for (const u of urls) { if (!PRE.track.urls.includes(u)) PRE.track.urls.push(u); if (glbCache.has(u) && !PRE.bufs.has(u)) PRE.track.have.add(u); } }
function hideLoading() { if (PRE.track) PRE.track.done = true; $('loadingFill').style.width = '100%'; $('loading').classList.add('done'); }
function toast(msg, ms = 1800) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms); }

// ───────────────────────── avatar state ─────────────────────────
const state = {
  id: null, coll: 'aoa', meta: null, mml: null, chesp: null, cosmo: null, nana: null, mutant: null, voids: null, mudwater: null, bakc: null,
  original: { skin: null, chain: null, headwear: null, eyes: null }, // filenames from the token's MML
  choice: { skin: 'original', chain: 'original', headwear: 'original', eyes: 'original' },
  body: null,          // { file, scene, bones, rest, basis, poser, animations }
  parts: new Map(),    // slot -> { file, scene, visible }
  hidden: new Set(),   // slots hidden via PARTS toggles (incl. 'skin')
  pose: (() => { const p = params.get('pose') || 'idle'; /* [2026-10-27] ?pose=ki-charge = the new solo Ki-Charge emote (the old Ki Charge card was removed 2026-10-24) */ return POSES.some((x) => x.id === p) || GM_POSES.some((x) => x.id === p) || DANCES.some((x) => x.id === p) || p === 'yuga-idle' ? p : 'idle'; })(),
  env: params.get('env') || 'boneyard-deck', time: (() => { const t = params.get('time'); if (t === 'day' || t === 'evening' || t === 'night' || t === 'sunrise' || t === 'sunset') return t; return 'sunset'; })(), bg: null,   // [2026-12-18] default time of day is always SET (sunset) unless ?time= is given (was night; Alien House was day)
  yaw: params.has('yaw') ? +params.get('yaw') : 20,
  clips: [],           // [{id,name,clip,source}]
  paused: false, speed: 1,
  ready: false,
};
const fileOf = (url) => decodeURIComponent(url.split('/Glb/').pop().replace(/\+/g, ' '));
function classToSlot(c) { return Object.entries(SLOTS).find(([, s]) => s.mmlClass === c)?.[0]; }

function parseMML(text) {
  const doc = new DOMParser().parseFromString(`<root>${text}</root>`, 'text/html');
  const ch = doc.querySelector('m-character');
  const out = { body: ch?.getAttribute('src'), name: ch?.getAttribute('name'), parts: [] };
  doc.querySelectorAll('m-model').forEach((m) => out.parts.push({ src: m.getAttribute('src'), cls: m.getAttribute('class') || '' }));
  if (!out.body) { const all = [...text.matchAll(/src="([^"]+)"/g)].map((m) => m[1]); out.body = all[0]; out.parts = all.slice(1).map((src) => ({ src, cls: '' })); }
  return out;
}

function prepMeshes(root) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      // RoomEnvironment is a bright IBL; keep it for metals (chains) but tame it on skin so the
      // AoA skins read like the official 2D renders instead of washing out.
      for (const m of [].concat(o.material)) if (m && m.metalness < 0.5) { m.envMapIntensity = 0.3; if (m.specularIntensity !== undefined) m.specularIntensity = 0.35; }
    }
  });
}
function collectBones(root) {
  const bones = {};
  root.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.bones.forEach((b) => { bones[b.name] ||= b; }); });
  if (!Object.keys(bones).length) root.traverse((o) => { if (o.isBone) bones[o.name] ||= o; });
  return bones;
}
// Re-bind a part's skinned meshes onto the body skeleton (by bone name). All AoA GLBs share the
// same inverse-bind matrices, so this is exact and lets a single pose drive body + wearables.
function bindToBody(partScene, bodyBones) {
  let n = 0, miss = 0;
  partScene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const bones = o.skeleton.bones.map((b) => { const t = bodyBones[b.name] || (b.name.startsWith('gc_') ? gcNode(bodyBones, b.name) : null); if (!t) miss++; return t || b; });
    o.bind(new THREE.Skeleton(bones, o.skeleton.boneInverses.map((m) => m.clone())), o.bindMatrix);
    n++;
  });
  return { meshes: n, missing: miss };
}

const ALIEN_H = 1.7775;                       // standing height of every AoA alien body (one rig)
const perfK = () => state.body?.k || 1;       // [2026-11-13] performer scale (BAYC frens are taller than the aliens)
function mugFit(h) {
  if (h.userData.s0 == null) h.userData.s0 = h.scale.x;
  if (h.userData.p0 == null) h.userData.p0 = h.position.clone();
  if (h.userData.r0 == null) h.userData.r0 = h.rotation.clone();
  h.scale.setScalar(h.userData.s0 * perfK());
  // aliens: exact approved MUG_OFFSET (p0/r0). BAYC only: additive clearance for the snout / cigarette.
  if (state.coll === 'bayc') {
    const a = MUG_OFFSET_BAYC_ADD;
    h.position.set(h.userData.p0.x + a.posCm[0] / 100, h.userData.p0.y + a.posCm[1] / 100, h.userData.p0.z + a.posCm[2] / 100);
    h.rotation.set(h.userData.r0.x + a.rotDeg[0] * Math.PI / 180, h.userData.r0.y + a.rotDeg[1] * Math.PI / 180, h.userData.r0.z + a.rotDeg[2] * Math.PI / 180);
  } else {
    h.position.copy(h.userData.p0);
    h.rotation.copy(h.userData.r0);
  }
}
// [2026-12-18] BOTB bears have no middle-finger bones (81-bone rig). The pose code reads middle_01/02/03 for the hand
// direction and palm frame, so add weightless proxy bones (children of the hand, never skinned) midway between the index
// and ring fingers, following the index finger's joints. No effect on any rig that already has middle fingers.
function addMiddleFingerProxies(bones) {
  for (const s of ['l', 'r']) {
    if (bones['middle_01_' + s]) continue;
    const hand = bones['hand_' + s], idx = [1, 2, 3].map((j) => bones['index_0' + j + '_' + s]), ring1 = bones['ring_01_' + s];
    if (!hand || !ring1 || idx.some((b) => !b)) continue;
    hand.updateWorldMatrix(true, true);
    const wp = (b) => b.getWorldPosition(new THREE.Vector3());
    const mid1 = wp(idx[0]).add(wp(ring1)).multiplyScalar(0.5);
    const d1 = wp(idx[1]).sub(wp(idx[0])), d2 = wp(idx[2]).sub(wp(idx[1]));
    const pts = [mid1, mid1.clone().add(d1), mid1.clone().add(d1).add(d2)];
    let parent = hand; const made = [];
    ['middle_metacarpal', 'middle_01', 'middle_02', 'middle_03'].forEach((n, i) => {
      const b = new THREE.Bone(); b.name = n + '_' + s; b.userData.proxy = true;
      parent.add(b); parent.updateWorldMatrix(true, false);
      if (i > 0) b.position.copy(parent.worldToLocal(pts[i - 1].clone()));
      b.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(idx[Math.max(0, i - 1)].getWorldQuaternion(new THREE.Quaternion())));
      bones[b.name] = b; parent = b; made.push(b.name);
    });
    hand.updateWorldMatrix(true, true);
    console.log('[aoa] BOTB proxy middle-finger bones', s, made.join(','));
  }
}
async function setBody(file) {
  const g = await loadGLB(GLB_URL(file));
  prepMeshes(g.scene);
  const bones = collectBones(g.scene);
  if (state.coll === 'botb') addMiddleFingerProxies(bones);   // [2026-12-18] BOTB: 81-bone bear rig
  if (state.body) stage.remove(state.body.scene);
  stage.add(g.scene);
  withDetached(() => {
  stage.updateMatrixWorld(true);
  const rest = {};
  for (const [k, b] of Object.entries(bones)) rest[k] = { q: b.quaternion.clone(), p: b.position.clone() };
  // character frame from the rig itself (left = upperarm_r → upperarm_l)
  const savedQ = stage.quaternion.clone(); stage.quaternion.identity(); stage.updateMatrixWorld(true);
  const pl = new THREE.Vector3().setFromMatrixPosition(bones.upperarm_l.matrixWorld);
  const pr = new THREE.Vector3().setFromMatrixPosition(bones.upperarm_r.matrixWorld);
  const left = pl.sub(pr).setY(0).normalize(), up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3().crossVectors(left, up).normalize();
  const poser = new Poser(bones, { left, up, fwd });
  poser.bayc = state.coll === 'bayc' || state.coll === 'botb';          // [2026-11-18] Kamehameha: aliens get the v3 arms, BAYC frens keep v2
  poser.computeHinges();                       // elbow/knee hinge axes, measured in the rest pose
  // [2026-12-18] BOTB #1483: its 81-bone bind pose has flat soles, but the standing poses leave both feet pitched ~20° up on the
  // heels (toes in the air). Remember each foot's bind orientation (stage un-rotated) so standing poses can put the soles flat again.
  if (state.coll === 'botb') {
    const bind = {};
    for (const sd of ['l', 'r']) { const f = bones['foot_' + sd], bl = bones['ball_' + sd]; if (!f || !bl) continue;
      const toe = bl.getWorldPosition(new THREE.Vector3()).sub(f.getWorldPosition(new THREE.Vector3())); toe.y = 0;
      bind[sd] = { q: f.getWorldQuaternion(new THREE.Quaternion()), toe: toe.normalize() }; }
    poser.botbFootBind = bind;
  }
  stage.quaternion.copy(savedQ); stage.updateMatrixWorld(true);
  // [2026-11-13] performer scale: rest height vs the shared alien rig (1.7775 m). Props / FX that are not already fitted to the
  // posed body (Instant Transmission FX, GM mug, AR real-size) multiply by it, so a taller BAYC fren gets matching FX.
  const rb = skinnedBox([g.scene]), hgt = rb.isEmpty() ? ALIEN_H : rb.max.y - rb.min.y;
  state.body = { file, scene: g.scene, bones, rest, poser, animations: g.animations, basis: { left, up, fwd }, baked: new Map(), height: hgt, k: THREE.MathUtils.clamp(hgt / ALIEN_H, 0.7, 1.5), bayc: state.coll === 'bayc' };
  });
  if (mugHolder) mugFit(mugHolder);   // (Instant Transmission FX: NOT a group scale; itAt() scales its alien-height offsets by perfK and the fingertip spark reads the real bones)
  const bones2 = state.body.bones; for (const p of state.parts.values()) bindToBody(p.scene, bones2);
  console.log('[aoa] body', file, 'bones', Object.keys(bones).length, 'fwd', state.body.basis.fwd.toArray().map((v) => v.toFixed(2)).join(','));
}
async function setPart(slot, file) {
  const cur = state.parts.get(slot);
  if (cur && cur.file === file && (file !== GOCHAIN.slotFile || !!cur.bayc === (state.coll === 'bayc'))) return;
  if (cur) { stage.remove(cur.scene); state.parts.delete(slot); }
  if (!file) return;
  if (file === GOCHAIN.slotFile) return setGOchain(slot);
  const g = await loadGLB(GLB_URL(file));
  prepMeshes(g.scene);
  // [ar202611190900] regular chains are worn exactly as authored (as on prod: own skin weights, pendant welded to the chest).
  // The rig prep only gives the pendant (authored 100 % spine_05) its own node at the bail, identical at rest, so on a frame
  // where the body would fold into it (jump tuck, crouch) it can swing out just far enough, then settles back to rest
  if (slot === 'chain') { try { gcPrepRig(g.scene, new THREE.Group()); GC.spring.init = false; } catch (e) { console.warn('[aoa] chain pendant prep failed', e); } }
  const r = bindToBody(g.scene, state.body.bones);
  if (r.missing) console.warn('[aoa] part', file, 'missing bones', r.missing);
  stage.add(g.scene);
  state.parts.set(slot, { file, scene: g.scene, animations: g.animations });
}
// GOchain: the re-rigged chain and its card are two GLBs (same 89-bone rig), worn together as one part. The card
// mesh gets its own material, so js/gochain.js can swap the picture without touching the cached GLB.
const gochain = { mesh: null, origMap: null, bind: null, apply: null };
const gcFiles = () => (state.coll === 'bayc' ? { chain: GOCHAIN.baycChain, card: GOCHAIN.baycCard, bayc: true } : { chain: GOCHAIN.chain, card: GOCHAIN.card, bayc: false });
async function setGOchain(slot) {
  const gf = gcFiles();
  const [ch, cd] = await Promise.all([loadGLB(GOCHAIN_URL(gf.chain)), loadGLB(GOCHAIN_URL(gf.card))]);
  if (state.parts.has(slot)) return;                       // superseded while loading
  const group = new THREE.Group(); group.name = 'GOchain'; group.add(ch.scene, cd.scene);
  prepMeshes(group);
  let mesh = null; cd.scene.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
  if (mesh) { mesh.material = mesh.material.clone(); gochain.origMap = mesh.material.map; }
  gochain.mesh = mesh;
  const bones = state.body.bones;
  gcPrepRig(ch.scene, cd.scene, gf.bayc);                  // GOchain rig: carry proxies + swinging pendant (see gcRigUpdate)
  GC.spring.init = false;
  gochain.bind = { chain: bindToBody(ch.scene, bones), card: bindToBody(cd.scene, bones) };
  if (gochain.bind.chain.missing || gochain.bind.card.missing) console.warn('[aoa] GOchain missing bones', gochain.bind);
  stage.add(group);
  state.parts.set(slot, { file: GOCHAIN.slotFile, scene: group, animations: [], bayc: gf.bayc });
  try { gochain.apply?.(mesh); } catch (e) { console.warn('[aoa] GOchain card re-apply failed', e); }   // keep the picked picture across token switches
  emit('gochain', { on: true });
}

// ── GOchain rig (put-on emote + slab spring) ──
// The chain GLB is skinned to spine_05 + both clavicles, the card to spine_05. On first use the chain/card skeletons are
// re-pointed (once; the cached GLB is flagged) at helper nodes that live under the body's own bones:
//   gc_spine_05 / gc_clavicle_l / gc_clavicle_r: children of the real bones with local = realW⁻¹ · D · realW, so they
//     follow the body exactly (D = identity, no pop) and, while the alien holds the chain, the whole loop is moved,
//     tilted and widened (x/z only, so it clears the head) by D to sit in the hands;
//   gc_pendant: child of spine_05, pivot at the bail, carrying the slab frame + card picture. It follows D's
//     translation (never its scale) and swings on a damped spring (pitch + roll, clamped).
// Everything is evaluated inside updatePose (after the pose / clip), so it works for every pose, dance and clip.
const GC = {
  pivot: new THREE.Vector3(0, 1.212, 0.066),          // bind-space pivot (bail ring at the bottom of the chain loop)
  gripL: new THREE.Vector3(0.127, 1.32, -0.045),      // chain side points the hands hold (mirrored for the right hand)
  center: new THREE.Vector3(0, 1.32, -0.011),         // widening centre (middle of the worn loop)
  spineInv: null, pl: null,
  spring: { init: false, th: 0, ph: 0, vth: 0, vph: 0, prev: new THREE.Vector3(), vel: new THREE.Vector3(), acc: new THREE.Vector3() },
  K: 60, ZETA: 0.25, LAMBDA: 0.6, GAIN: 1.6, FWD: 15, BACK: 2, SIDE: 10,   // spring constants, clamps in degrees
  FWD_CHAIN: 32,   // regular chains: the small pendant may hang further off a leaning chest (BACK 2° = never into the chest)
};
function gcNode(bodyBones, name) {
  const base = name === 'gc_pendant' ? 'spine_05' : name.slice(3), parent = bodyBones[base]; if (!parent) return null;
  const st = parent.userData.gcNodes || (parent.userData.gcNodes = {});
  if (!st[name]) { const o = new THREE.Object3D(); o.name = name; o.matrixAutoUpdate = false; o.userData.gc = true; parent.add(o);
    if (name === 'gc_pendant' && GC.pl) o.matrix.makeTranslation(GC.pl.x, GC.pl.y, GC.pl.z);
    o.updateMatrixWorld(true); st[name] = o; }
  return st[name];
}
const GC_RIG_ALIEN = { pivot: new THREE.Vector3(0, 1.212, 0.066), gripL: new THREE.Vector3(0.127, 1.32, -0.045), center: new THREE.Vector3(0, 1.32, -0.011), pendY: 1.2115 };
const GC_RIG_BAYC  = { pivot: new THREE.Vector3(0, 1.430, 0.103), gripL: new THREE.Vector3(0.088, 1.592, -0.020), center: new THREE.Vector3(0, 1.515, 0.009), pendY: 1.4295 };
function gcPrepRig(chScene, cdScene, isBayc = false) {
  const cfg = isBayc ? GC_RIG_BAYC : GC_RIG_ALIEN;
  GC.pivot.copy(cfg.pivot); GC.gripL.copy(cfg.gripL); GC.center.copy(cfg.center); GC.bindQ = null;
  const prep = (o, isCard) => {
    const sk = o.skeleton, names = sk.bones.map((b) => b.name);
    if (names.includes('gc_pendant')) {                      // already prepared (cached GLB re-used): restore rig pivot/spineInv
      if (o.userData.gcMeta) { GC.pl = o.userData.gcMeta.pl.clone(); GC.spineInv = o.userData.gcMeta.spineInv.clone(); }
      return;
    }
    const iS = names.indexOf('spine_05'); if (iS < 0) return;
    const spineInv = sk.boneInverses[iS].clone();
    const pl = cfg.pivot.clone().applyMatrix4(o.bindMatrix).applyMatrix4(spineInv);
    GC.pl = pl.clone(); GC.spineInv = spineInv.clone();
    o.userData.gcMeta = { pl: pl.clone(), spineInv: spineInv.clone() };
    const pendInv = new THREE.Matrix4().makeTranslation(-pl.x, -pl.y, -pl.z).multiply(spineInv);
    const dummy = (n) => { const d = new THREE.Object3D(); d.name = n; return d; };
    const bones = sk.bones.slice(), inv = sk.boneInverses.map((m) => m.clone());
    if (isCard) { bones[iS] = dummy('gc_pendant'); inv[iS] = pendInv; }     // the picture is all spine_05: it rides the pendant
    else {
      for (const n of ['spine_05', 'clavicle_l', 'clavicle_r']) { const i = names.indexOf(n); if (i >= 0) bones[i] = dummy('gc_' + n); }
      bones.push(dummy('gc_pendant')); inv.push(pendInv);
      const ip = bones.length - 1, g = o.geometry;
      if (!g.userData.gcPendant) {                          // slab frame, poké ball, bail: below the chain's lowest link, in front
        const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, v = new THREE.Vector3(); let n = 0;
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.bindMatrix);
          if (v.y < cfg.pendY && v.z > 0.03 && Math.abs(v.x) < 0.06) { SI.setXYZW(i, ip, 0, 0, 0); SW.setXYZW(i, 1, 0, 0, 0); n++; } }
        SI.needsUpdate = SW.needsUpdate = true; g.userData.gcPendant = n;
      }
    }
    o.bind(new THREE.Skeleton(bones, inv), o.bindMatrix);
  };
  chScene.traverse((o) => { if (o.isSkinnedMesh) prep(o, false); });
  cdScene.traverse((o) => { if (o.isSkinnedMesh) prep(o, true); });
}
const _gm = { D: new THREE.Matrix4(), M: new THREE.Matrix4(), N: new THREE.Matrix4(), B: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), s: new THREE.Vector3(), p: new THREE.Vector3() };
function gcRigUpdate(dt) {
  const b = state.body, cf0 = state.parts.get('chain')?.file; if (!b || !cf0) return;
  GC.regular = cf0 !== GOCHAIN.slotFile;
  // GOchain: prod rig (carry transform D while the hands hold it, pendant on its spring). Regular chains: as authored.
  const rig = !!GC.pl, nd = rig ? ['gc_spine_05', 'gc_clavicle_l', 'gc_clavicle_r', 'gc_pendant'].map((n) => gcNode(b.bones, n)) : null;
  if (rig && nd.some((n) => !n)) return;
  stage.updateMatrixWorld(true);
  const P = b.poser, SWm = b.bones.spine_05.matrixWorld;
  const toW = (v) => v.clone().applyMatrix4(GC.spineInv).applyMatrix4(SWm);
  const left = P.w(1, 0, 0), up = P.w(0, 1, 0), fwd = P.w(0, 0, 1);
  const D = _gm.D.identity(), carry = mixer || GC.regular ? null : P.gcCarry, w = carry ? Math.min(1, Math.max(0, carry.w)) : 0;
  if (w > 0) {
    const grip = (s) => P.pos(`hand_${s}`, new THREE.Vector3()).add(P.pos(`middle_01_${s}`, new THREE.Vector3())).multiplyScalar(0.5);
    const HL = grip('l'), HR = grip('r'), hand = HL.clone().add(HR).multiplyScalar(0.5);
    const gL = toW(GC.gripL), gR = toW(new THREE.Vector3(-GC.gripL.x, GC.gripL.y, GC.gripL.z)), C = toW(GC.center);
    let sx = THREE.MathUtils.clamp(HL.clone().sub(HR).dot(left) / Math.max(0.05, gL.clone().sub(gR).dot(left)), 1, 1.9);
    let sz = THREE.MathUtils.clamp(1 + 1.2 * (sx - 1), 1, 1.9); sx = 1 + (sx - 1) * w; sz = 1 + (sz - 1) * w;
    const Bm = _gm.B.makeBasis(left, up, fwd);
    const Ms = new THREE.Matrix4().makeTranslation(C.x, C.y, C.z).multiply(Bm).multiply(_gm.M.makeScale(sx, 1, sz)).multiply(_gm.N.copy(Bm).transpose()).multiply(new THREE.Matrix4().makeTranslation(-C.x, -C.y, -C.z));
    const gm = gL.add(gR).multiplyScalar(0.5).applyMatrix4(Ms), to = gm.clone().lerp(hand, w);
    D.makeTranslation(to.x, to.y, to.z).multiply(new THREE.Matrix4().makeRotationAxis(left, THREE.MathUtils.degToRad((carry.tilt || 0) * w)))
      .multiply(new THREE.Matrix4().makeTranslation(-gm.x, -gm.y, -gm.z)).multiply(Ms);
  }
  // [2026-11-23] BAYC only: scale the alien-authored chain around spine_05 and push it up/forward so it sits over a turtleneck.
  // Aliens keep D unchanged (identity unless carrying). Tuned on Tclaws #5813.
  if (state.coll === 'bayc' && !state.parts.get('chain')?.bayc) {
    const k = state.body?.k || 1, r = k / 1.11085, F0 = GC.BAYC_FIT, F = { s: F0.s * r, ty: F0.ty * r, tz: F0.tz * r }, C = _gm.p.setFromMatrixPosition(SWm);
    const Bm = _gm.B.makeBasis(left, up, fwd);
    const Fit = _gm.M.makeTranslation(C.x, C.y, C.z).multiply(Bm).multiply(_gm.N.makeTranslation(0, F.ty, F.tz)).multiply(new THREE.Matrix4().makeScale(F.s, F.s, F.s)).multiply(_gm.B.clone().invert()).multiply(new THREE.Matrix4().makeTranslation(-C.x, -C.y, -C.z));
    D.premultiply(Fit);
  }
  if (rig) for (let i = 0; i < 3; i++) { const o = nd[i], rw = o.parent.matrixWorld; o.matrix.copy(rw).invert().multiply(D).multiply(rw); o.updateMatrixWorld(true); }
  // [ar202611190900] body collision, Armory and Studio: the chain stays exactly where it is worn (prod rest position); only
  // the loop sectors that would be inside the skin on this frame slide out, just to the surface (+1.5 mm), and settle back
  GC.defLive = false;
  const col = w > 0 ? null : gcColPrep(dt);
  if (!col) gcDefClear();
  else {
    // a body folding forward into the front of the loop (jump tuck, landing, crouch): only on those frames the loop tilts
    // forward about the back of the neck, to the first angle that clears the front links (bisection 0.5°); eased back
    const a = rig ? gcLoopTilt(col, b, left) : 0, k = 1 - Math.exp(-(dt > 0 ? dt : 0) / 0.12);
    col.a = a >= col.a || !(dt > 0) ? a : col.a + (a - col.a) * k;
    if (col.a > 0.05) {
      const pv = col.pv, R = new THREE.Matrix4().makeRotationAxis(left, -col.a * Math.PI / 180);
      D.premultiply(new THREE.Matrix4().makeTranslation(-pv.x, -pv.y, -pv.z)).premultiply(R).premultiply(new THREE.Matrix4().makeTranslation(pv.x, pv.y, pv.z));
      for (let i = 0; i < 3; i++) { const o = nd[i], rw = o.parent.matrixWorld; o.matrix.copy(rw).invert().multiply(D).multiply(rw); o.updateMatrixWorld(true); }
    }
    gcDeform(col, dt);   // then every loop sector that is still inside slides out to the surface
  }
  if (!rig) return;
  // pendant: follows D's translation of the pivot, swings on the spring
  const piv0 = toW(GC.pivot), piv = piv0.clone().applyMatrix4(D);
  // chest up = character up carried by spine_05's rotation relative to its bind pose (0 tilt when standing straight)
  if (!GC.bindQ) { GC.bindQ = new THREE.Quaternion(); new THREE.Matrix4().copy(GC.spineInv).invert().decompose(_gm.p, GC.bindQ, _gm.s); }
  SWm.decompose(_gm.p, _gm.q2, _gm.s);
  const qRel = _gm.q2.clone().multiply(stage.getWorldQuaternion(new THREE.Quaternion()).multiply(GC.bindQ).invert());
  const cu = new THREE.Vector3(0, 1, 0).applyQuaternion(qRel).normalize();
  const cf = fwd.clone().addScaledVector(cu, -fwd.dot(cu)).normalize(), cl = new THREE.Vector3().crossVectors(cu, cf);
  const S = GC.spring, DEG = Math.PI / 180;
  if (GC.regular) {   // welded as on prod: only a push-out angle, easing back to rest (0.15 s)
    S.ph = 0; S.vth = S.vph = 0; S.th = dt > 0 ? S.th * Math.exp(-dt / 0.15) : 0; if (S.th < 0.05) S.th = 0;
  } else gcSpring(dt, piv, cu, cf, cl);
  SWm.decompose(_gm.p, _gm.q2, _gm.s); const qS = _gm.q2.clone();
  const d = piv.sub(piv0), o = nd[3];
  const place = (th) => {
    const Rw = _gm.q.setFromAxisAngle(cf, S.ph * DEG).multiply(new THREE.Quaternion().setFromAxisAngle(cl.clone().negate(), th * DEG));
    const Rloc = qS.clone().invert().multiply(Rw).multiply(qS);
    o.matrix.copy(SWm).invert().multiply(new THREE.Matrix4().makeTranslation(d.x, d.y, d.z)).multiply(SWm)
      .multiply(new THREE.Matrix4().makeTranslation(GC.pl.x, GC.pl.y, GC.pl.z)).multiply(new THREE.Matrix4().makeRotationFromQuaternion(Rloc));
    o.updateMatrixWorld(true); GC.fid++;
  };
  place(S.th);
  // pendant / slab never inside the body: only when part of it would be, it swings out (pitch away from the chest) to the
  // first clear angle (bisection, 1°) and carries on from there (spring / eased return)
  if (col && !gcPendOK(col, GC.PEND_HIT)) {
    const ok = (th) => { place(th); return gcPendOK(col, GC.PEND_MARGIN); };
    let lo = S.th, hi = Math.min(80, Math.max(S.th + 1, (GC.pendPrev || 0) + 0.5, S.th + 3 * (GC.pendPrev > S.th ? 0 : 1)));   // last frame's angle first
    if (!ok(hi)) { lo = hi; hi = Math.min(80, hi + 4); if (!ok(hi)) { lo = hi; hi = 80; if (!ok(hi)) lo = hi; } }
    while (hi - lo > 1) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
    place(hi); S.th = hi; S.vth = Math.max(0, S.vth);
  }
  GC.pendPrev = S.th;
  // [2026-12-18] BAYC bulky coats: the push-out above swings the pendant + card out in front of a fur collar. When it was
  // swung out (th > 0), lay it back against the coat (-5 deg arms-up cheer, +3 deg otherwise, so the card stays outside the #88 fur lapel).
  if (col && state.parts.get('chain')?.bayc && S.th > 0.5) {
    const lay = state.pose === 'cheer' ? -5 : 3; place(lay); S.th = lay; S.vth = 0;
  }
}
// ── chain ↔ body collision (ar202611181900) ──
// Probes: ~700 chain vertices (front links + pendant / slab) and the body skin vertices around them (bind-space box of the
// chain + 8 cm), skinned on the CPU each frame (both meshes are skinned to the live body bones, so the probes follow the
// real deformation of the chest / belly / neck). Signed distance = offset along the nearest skin vertex's normal.
GC.PEND_MARGIN = 0.004; GC.PEND_HIT = 0.0015;  // pendant / slab: pushed out to this much air, only when it would be inside (probe spacing)
GC.BAYC_FIT = { s: 1.12, ty: 0.045, tz: 0.04 };  // [2026-11-23] BAYC only, Tclaws #5813 reference (k≈1.11085); gcRigUpdate scales by body.k / 1.11085. Unused on aliens.
GC.HIT = 0.0025;        // a probe this close counts as touching (the probes are a subsample: covers the links between them)
const _cv = new THREE.Vector3(), _cn = new THREE.Vector3(), _cmx = new THREE.Matrix4();
// fast CPU skinning (ar202611181900): per solve step every bone's full world skinning matrix is built once per mesh
// (matrixWorld · bindMatrix⁻¹ · bone · boneInverse · bindMatrix); probe sets keep their rest position + 4 influences in
// typed arrays, so a probe costs 4 mat-vec instead of three's per-vertex matrix products. GC.fid bumps whenever a chain
// node moves (tilt / lift / pendant), which invalidates the cached chain matrices.
GC.fid = 0;
const _gmA = new THREE.Matrix4(), _gmB = new THREE.Matrix4();
function gcMats(me) {
  const sk = me.skeleton, nb = sk.bones.length; let c = me.userData._gcM;
  if (!c || c.n !== nb) c = me.userData._gcM = { n: nb, f: -1, M: new Float32Array(nb * 16) };
  if (c.f === GC.fid) return c.M;
  _gmA.multiplyMatrices(me.matrixWorld, me.bindMatrixInverse);
  for (let j = 0; j < nb; j++) { _gmB.multiplyMatrices(sk.bones[j].matrixWorld, sk.boneInverses[j]).premultiply(_gmA).multiply(me.bindMatrix); c.M.set(_gmB.elements, j * 16); }
  c.f = GC.fid; return c.M;
}
function gcSet(list, stride, normals) {
  const n = list.length / stride, meshes = [], mi = new Uint8Array(n), LP = new Float32Array(n * 3), IX = new Uint16Array(n * 4), WT = new Float32Array(n * 4);
  const LN = normals ? new Float32Array(n * 3) : null, DB = normals ? new Uint16Array(n) : null;
  for (let j = 0; j < n; j++) { const me = list[j * stride], i = list[j * stride + 1]; let k = meshes.indexOf(me); if (k < 0) { k = meshes.length; meshes.push(me); } mi[j] = k;
    const g = me.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    LP[j * 3] = P.getX(i); LP[j * 3 + 1] = P.getY(i); LP[j * 3 + 2] = P.getZ(i); let best = -1;
    for (let c = 0; c < 4; c++) { IX[j * 4 + c] = SI.getComponent(i, c); WT[j * 4 + c] = SW.getComponent(i, c); if (normals && WT[j * 4 + c] > best) { best = WT[j * 4 + c]; DB[j] = IX[j * 4 + c]; } }
    if (normals) { const N = g.attributes.normal; LN[j * 3] = N.getX(i); LN[j * 3 + 1] = N.getY(i); LN[j * 3 + 2] = N.getZ(i); } }
  return { n, meshes, mi, LP, IX, WT, LN, DB, out: new Float32Array(n * 3), nrm: normals ? new Float32Array(n * 3) : null };
}
function gcSkinSet(S, nMax) {
  const Ms = S.meshes.map(gcMats), { mi, LP, IX, WT, out, LN, DB, nrm } = S, n = nMax == null ? S.n : Math.min(S.n, nMax);
  for (let j = 0; j < n; j++) { const M = Ms[mi[j]], x = LP[j * 3], y = LP[j * 3 + 1], z = LP[j * 3 + 2]; let ox = 0, oy = 0, oz = 0;
    for (let c = 0; c < 4; c++) { const w = WT[j * 4 + c]; if (!w) continue; const o = IX[j * 4 + c] * 16;
      ox += w * (M[o] * x + M[o + 4] * y + M[o + 8] * z + M[o + 12]); oy += w * (M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13]); oz += w * (M[o + 2] * x + M[o + 6] * y + M[o + 10] * z + M[o + 14]); }
    out[j * 3] = ox; out[j * 3 + 1] = oy; out[j * 3 + 2] = oz;
    if (nrm) { const o = DB[j] * 16, a = LN[j * 3], bq = LN[j * 3 + 1], cq = LN[j * 3 + 2];
      const nx = M[o] * a + M[o + 4] * bq + M[o + 8] * cq, ny = M[o + 1] * a + M[o + 5] * bq + M[o + 9] * cq, nz = M[o + 2] * a + M[o + 6] * bq + M[o + 10] * cq, l = Math.hypot(nx, ny, nz) || 1;
      nrm[j * 3] = nx / l; nrm[j * 3 + 1] = ny / l; nrm[j * 3 + 2] = nz / l; } }
  return out;
}
function gcColPrep(dt) {
  const b = state.body, part = state.parts.get('chain'); if (!b || !part?.scene) return null;
  let col = GC.col;
  if (!col || col.body !== b.scene || col.part !== part.scene) {
    const chM = [], bodyM = []; part.scene.traverse((o) => { if (o.isSkinnedMesh) chM.push(o); }); b.scene.traverse((o) => { if (o.isSkinnedMesh) bodyM.push(o); });
    const pend = [], pendC = [], loop = [], bail = [], bb = new THREE.Box3(), bd = gcBindDist();
    for (const me of chM) {
      const g = me.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, ip = me.skeleton.bones.findIndex((x) => x.name === 'gc_pendant');
      const isP = (i) => ip >= 0 && SI.getX(i) === ip && SW.getX(i) > 0.99;
      // probes: per 6 mm voxel the vertex closest to the body (bind pose), so every bit of the surface facing the skin is
      // covered with a few hundred probes instead of thousands (the collision cost is per probe)
      const vox = new Map(), VX = 0.008;
      for (let i = 0; i < P.count; i++) {
        _cv.fromBufferAttribute(P, i).applyMatrix4(me.bindMatrix); bb.expandByPoint(_cv);
        const kind = isP(i) ? 1 : _cv.z > 0.02 ? 2 : 0; if (!kind) continue;   // 1 pendant / slab (swung clear), 2 front links (loop tilt)
        const vx = kind === 1 ? 0.0045 : VX, key = `${kind},${Math.floor(_cv.x / vx)},${Math.floor(_cv.y / vx)},${Math.floor(_cv.z / vx)}`, d = bd(_cv.x, _cv.y, _cv.z), cur = vox.get(key);
        if (!cur || d < cur[1]) vox.set(key, [i, d, kind]);
      }
      for (const [, [i, , kind]] of vox) (kind === 1 ? pend : loop).push(me, i);
      { const cv = new Map(); for (let k = 0; k < pend.length; k += 2) { if (pend[k] !== me) continue; _cv.fromBufferAttribute(P, pend[k + 1]).applyMatrix4(me.bindMatrix);   // coarse pendant set (1 cm)
        const key = `${Math.floor(_cv.x / 0.01)},${Math.floor(_cv.y / 0.01)},${Math.floor(_cv.z / 0.01)}`; if (!cv.has(key)) { cv.set(key, 1); pendC.push(me, pend[k + 1]); } } }
      if (ip >= 0) for (let i = 0; i < P.count; i += 3) if (isP(i)) { _cv.fromBufferAttribute(P, i).applyMatrix4(me.bindMatrix); if (_cv.distanceTo(GC.pivot) < 0.022) bail.push(_cv.x, _cv.y, _cv.z); }
    }
    bb.expandByScalar(0.08); bb.min.y -= 0.12;   // + the belly: a swinging slab / pendant reaches it when the torso folds (jump tuck)
    const skin = [], skinA = [], tb = [];
    // body skin near the chain in the bind pose, plus every arm / hand vertex (crossed arms, a hand on the chest, a gun held
    // in front can come up against the loop or the pendant)
    const ARMV = /^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/, skinU = [];   // upper-arm skin near the chain first (always tested)
    for (const me of bodyM) { const P = me.geometry.attributes.position, SI = me.geometry.attributes.skinIndex, SW = me.geometry.attributes.skinWeight, bn = me.skeleton.bones;
      for (let i = 0; i < P.count; i++) { _cv.fromBufferAttribute(P, i).applyMatrix4(me.bindMatrix);
        let best = 0, bi = 0; for (let c = 0; c < 4; c++) { const wv = SW.getComponent(i, c); if (wv > best) { best = wv; bi = SI.getComponent(i, c); } }
        const arm = ARMV.test(bn[bi]?.name || '');
        if (arm) (/^upperarm/.test(bn[bi].name) && bb.containsPoint(_cv) ? skinU : skinA).push(me, i); else if (bb.containsPoint(_cv)) { skin.push(me, i); tb.push(_cv.x, _cv.y, _cv.z); } } }
    col = GC.col = { body: b.scene, part: part.scene, a: 0, pv: new THREE.Vector3(), skinS: gcSet(skin, 2, true), armS: gcSet(skinU.concat(skinA), 2, true), nU: skinU.length / 2, tb: Float32Array.from(tb),
      ag: null, tg: null, bail: Float32Array.from(bail) };
    col.pendS = gcSet(pend, 2); col.pendC = gcSet(pendC, 2); col.loopS = gcCand(col, gcSet(loop, 2));
  }
  // torso / neck / head skin → world positions + normals: the loop probes test their own bind-space neighbours (gcCand);
  // the pendant / slab (it swings far from where it was bound) and the arms / hands (they move freely: crossed arms, a held
  // cannon) use 2.5 cm grids (linked lists per cell)
  GC.fid++;
  col.TP = gcSkinSet(col.skinS); col.TN = col.skinS.nrm; col.C = 0.025;
  // forearms / hands only matter when one is near the chest (crossed arms, a held cannon): otherwise only the upper arms' skin
  const bb5 = state.body.bones, sp5 = bb5.spine_05.getWorldPosition(_cn); let near = false;
  for (const k of ['lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r']) if (bb5[k] && bb5[k].getWorldPosition(_cv).distanceTo(sp5) < 0.42) near = true;
  col.SP = gcSkinSet(col.armS, near ? col.armS.n : col.nU); col.SN = col.armS.nrm;
  col.ag = gcGrid(col.ag, col.SP, near ? col.armS.n : col.nU, col.C); col.tg = gcGrid(col.tg, col.TP, col.skinS.n, col.C);
  return col;
}
// per probe: its torso-skin neighbours in the bind pose (both meshes ride the same skeleton, so the skin that can reach a link
// is the skin around it): the 12 nearest within 7 cm plus one vertex per 2 cm cell out to 7 cm (chin, collarbone, belly
// folding in from further away). Stored as indices into col.skinS, -1 padded (GC.KC per probe).
GC.KC = 24;
function gcCand(col, S) {
  const K = GC.KC, n = S.n, CA = new Int32Array(n * K).fill(-1), tb = col.tb, nt = tb.length / 3, G = new Map(), GCs = 0.02, R2 = 0.07 * 0.07, v = new THREE.Vector3();
  for (let i = 0; i < nt; i++) { const k = `${Math.floor(tb[i * 3] / GCs)},${Math.floor(tb[i * 3 + 1] / GCs)},${Math.floor(tb[i * 3 + 2] / GCs)}`; let a = G.get(k); if (!a) G.set(k, a = []); a.push(i); }
  for (let j = 0; j < n; j++) {
    v.set(S.LP[j * 3], S.LP[j * 3 + 1], S.LP[j * 3 + 2]).applyMatrix4(S.meshes[S.mi[j]].bindMatrix);
    const cx = Math.floor(v.x / GCs), cy = Math.floor(v.y / GCs), cz = Math.floor(v.z / GCs), near = [], cell = new Map();
    for (let X = cx - 4; X <= cx + 4; X++) for (let Y = cy - 4; Y <= cy + 4; Y++) for (let Z = cz - 4; Z <= cz + 4; Z++) { const a = G.get(`${X},${Y},${Z}`); if (!a) continue;
      for (const i of a) { const e = (tb[i * 3] - v.x) ** 2 + (tb[i * 3 + 1] - v.y) ** 2 + (tb[i * 3 + 2] - v.z) ** 2; if (e > R2) continue; near.push([e, i]);
        const ck = `${X},${Y},${Z}`, c = cell.get(ck); if (!c || e < c[0]) cell.set(ck, [e, i]); } }
    near.sort((p, q) => p[0] - q[0]); const pick = new Set(near.slice(0, 12).map((x) => x[1]));
    for (const [, [, i]] of [...cell].sort((p, q) => p[1][0] - q[1][0])) { if (pick.size >= K) break; pick.add(i); }
    let c = 0; for (const i of pick) CA[j * K + c++] = i;
  }
  S.CA = CA; return S;
}
function gcGrid(g, P, n, C) {
  g ||= { head: new Int32Array(0), next: new Int32Array(n), g0: [0, 0, 0], gn: [0, 0, 0] }; if (g.next.length < n) g.next = new Int32Array(n);
  g.n = n; if (!n) return g;
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (let j = 0; j < n; j++) { const x = P[j * 3], y = P[j * 3 + 1], z = P[j * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const ox = x0 - C, oy = y0 - C, oz = z0 - C, nx = Math.floor((x1 - ox) / C) + 2, ny = Math.floor((y1 - oy) / C) + 2, nz = Math.floor((z1 - oz) / C) + 2, sz = nx * ny * nz;
  if (g.head.length < sz) g.head = new Int32Array(sz); const H = g.head, NX = g.next; H.fill(-1, 0, sz);
  for (let j = 0; j < n; j++) { const c = (Math.floor((P[j * 3] - ox) / C) * ny + Math.floor((P[j * 3 + 1] - oy) / C)) * nz + Math.floor((P[j * 3 + 2] - oz) / C); NX[j] = H[c]; H[c] = j; }
  g.g0[0] = ox; g.g0[1] = oy; g.g0[2] = oz; g.gn[0] = nx; g.gn[1] = ny; g.gn[2] = nz; return g;
}
function gcSD(col, x, y, z, CA, jp) {   // signed distance (m) of a point (probe jp of a set with candidates CA) to the skin; 1 = no skin within 2.5 cm
  // nearest skin vertex, normal averaged over the 4 nearest (a single vertex normal flips sign in creases). Indices: ≥ 0 torso
  // skin (col.TP), < 0 arm skin (-1 - j in col.SP)
  const C = col.C, T = _sdT, TI = _sdI; let nT = 0, t3 = 1e9;
  if (CA) { const TP = col.TP, K = GC.KC, o = jp * K;
    for (let c = 0; c < K; c++) { const i = CA[o + c]; if (i < 0) break; const dx = TP[i * 3] - x, dy = TP[i * 3 + 1] - y, dz = TP[i * 3 + 2] - z, e = dx * dx + dy * dy + dz * dz;
      if (e < t3) { let q = nT < 4 ? nT++ : 3; while (q > 0 && T[q - 1] > e) { T[q] = T[q - 1]; TI[q] = TI[q - 1]; q--; } T[q] = e; TI[q] = i; if (nT === 4) t3 = T[3]; } } }
  const SP = col.SP;
  for (let gi = CA ? 1 : 0; gi < 2; gi++) {   // 0: torso grid (no candidate list), 1: arm grid
    const g = gi ? col.ag : col.tg; if (!g.n) continue; const g0 = g.g0, gn = g.gn, H = g.head, NX = g.next, PP = gi ? SP : col.TP;
    const ix = Math.floor((x - g0[0]) / C), iy = Math.floor((y - g0[1]) / C), iz = Math.floor((z - g0[2]) / C);
    if (ix < -1 || iy < -1 || iz < -1 || ix > gn[0] || iy > gn[1] || iz > gn[2]) continue;
    for (let X = Math.max(0, ix - 1); X <= Math.min(gn[0] - 1, ix + 1); X++) for (let Y = Math.max(0, iy - 1); Y <= Math.min(gn[1] - 1, iy + 1); Y++) for (let Z = Math.max(0, iz - 1); Z <= Math.min(gn[2] - 1, iz + 1); Z++)
      for (let j = H[(X * gn[1] + Y) * gn[2] + Z]; j >= 0; j = NX[j]) { if (gi && j >= _sdArmN) continue; const dx = PP[j * 3] - x, dy = PP[j * 3 + 1] - y, dz = PP[j * 3 + 2] - z, e = dx * dx + dy * dy + dz * dz;
        if (e < t3) { let q = nT < 4 ? nT++ : 3; while (q > 0 && T[q - 1] > e) { T[q] = T[q - 1]; TI[q] = TI[q - 1]; q--; } T[q] = e; TI[q] = gi ? -1 - j : j; if (nT === 4) t3 = T[3]; } }
  }
  if (!nT || T[0] > C * C) return 1;   // no skin vertex within 2.5 cm: clear (a link that deep inside would have been caught on the way in)
  const TP = col.TP, TN = col.TN, SN = col.SN;
  let nx = 0, ny = 0, nz = 0; for (let q = 0; q < nT; q++) { const j = TI[q]; if (j >= 0) { nx += TN[j * 3]; ny += TN[j * 3 + 1]; nz += TN[j * 3 + 2]; } else { const k = (-1 - j) * 3; nx += SN[k]; ny += SN[k + 1]; nz += SN[k + 2]; } }
  const bj = TI[0], nl = Math.hypot(nx, ny, nz) || 1; let bx, by, bz;
  if (bj >= 0) { bx = TP[bj * 3]; by = TP[bj * 3 + 1]; bz = TP[bj * 3 + 2]; } else { const k = (-1 - bj) * 3; bx = SP[k]; by = SP[k + 1]; bz = SP[k + 2]; }
  _sdN[0] = nx / nl; _sdN[1] = ny / nl; _sdN[2] = nz / nl;
  return ((x - bx) * nx + (y - by) * ny + (z - bz) * nz) / nl;
}
let _sdArmN = 1e9;   // arm-skin probes past this index (forearms / hands) are ignored (the welded pendant: under crossed forearms as on prod)
const _sdT = new Float64Array(4), _sdI = new Int32Array(4), _sdN = new Float32Array(3);
function gcLoopTilt(col, b, left) {   // smallest forward tilt (deg, ≤ 30) about the back of the neck that clears the front links
  GC.fid++; const L = gcSkinSet(col.loopS), n = col.loopS.n; if (!n) return 0;
  b.bones.neck_01.getWorldPosition(col.pv);
  const q = new THREE.Quaternion(), p = new THREE.Vector3();
  // bail (the pendant's top, at its pivot): swinging cannot move it, so it is cleared here, at rest pose of the pendant
  const BW = col.bailW || (col.bailW = new Float32Array(col.bail.length)), Mb = _gmA.multiplyMatrices(b.bones.spine_05.matrixWorld, GC.spineInv || _gmB.identity());
  for (let j = 0; j < col.bail.length; j += 3) { p.set(col.bail[j], col.bail[j + 1], col.bail[j + 2]).applyMatrix4(Mb); BW[j] = p.x; BW[j + 1] = p.y; BW[j + 2] = p.z; }
  const T = GC.TILT_MARGIN, TB = state.parts.get('chain')?.bayc ? 0.0005 : GC.BAIL_MARGIN;
  const minAt = (deg, thr = -1) => { q.setFromAxisAngle(left, -deg * Math.PI / 180); let m = 1;
    for (let j = 0; j < n; j++) { p.set(L[j * 3], L[j * 3 + 1], L[j * 3 + 2]).sub(col.pv).applyQuaternion(q).add(col.pv); const s = gcSD(col, p.x, p.y, p.z, col.loopS.CA, j); if (s < m) { m = s; if (m < thr) return m; } } return m; };
  const bailAt = (deg) => { q.setFromAxisAngle(left, -deg * Math.PI / 180); let m = 1;
    for (let j = 0; j < BW.length; j += 3) { p.set(BW[j], BW[j + 1], BW[j + 2]).sub(col.pv).applyQuaternion(q).add(col.pv); const s = gcSD(col, p.x, p.y, p.z, null, 0); if (s < m) { m = s; if (m < TB) return m; } } return m; };
  const ok = (deg) => minAt(deg, T) >= T && bailAt(deg) >= TB;
  // shallow contact is left to the sector push-out (it moves only the links that touch); the whole loop tilts only when the
  // body folds deep into the front (> 1 cm) or reaches the bail, and only as far as that
  if (!(col.a > 0.05) && col.frontMin > T + 0.006 && bailAt(0) >= TB) return 0;   // untilted, last frame's front links well clear (< 6 mm / frame)
  if (ok(0)) return 0;
  if (!ok(30)) { let bestD = 30, bestM = -9; for (let deg = 5; deg <= 30; deg += 5) { const m = Math.min(minAt(deg) - T, bailAt(deg) - TB); if (m > bestM) { bestM = m; bestD = deg; } } return bestD; }
  let lo = 0, hi = 30; const a0 = col.a || 0;                 // bracket around last frame's tilt first (2 checks instead of 6)
  if (a0 > 0.5) { if (ok(a0)) { hi = a0; if (!ok(Math.max(0, a0 - 1.5))) lo = Math.max(0, a0 - 1.5); } else { lo = a0; if (ok(Math.min(30, a0 + 2))) hi = Math.min(30, a0 + 2); } }
  while (hi - lo > 0.5) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
  return hi;
}
GC.TILT_MARGIN = -0.01; GC.BAIL_MARGIN = 0.005;   // bail probes are every 3rd vertex: 5 mm covers the ones between
// pendant clear by thr? coarse probes (1 cm) first: clear by thr + 5 mm there settles it; otherwise the fine set (4.5 mm) decides
function gcPendOK(col, thr) { GC.fid++; _sdArmN = GC.regular && !ARM.active ? col.nU : 1e9;   // Studio poses only (Armory: a swinging hand still pushes it)
  try { return gcPendMin(col, thr + 0.005, col.pendC) >= thr + 0.005 || gcPendMin(col, thr) >= thr; } finally { _sdArmN = 1e9; } }
function gcPendMin(col, thr = -1, set = col.pendS) {
  const A = gcSkinSet(set), n = set.n;
  let m = 1; for (let j = 0; j < n; j++) { const s = gcSD(col, A[j * 3], A[j * 3 + 1], A[j * 3 + 2], null, j); if (s < m) { m = s; if (m < thr) return m; } }   // pass / fail: stop at the first miss
  return m;
}
// [ar202611181900] residual push-out: the loop (not the pendant) is split into GC.NC sectors by angle around the neck;
// each sector carries an offset (world m, applied in the vertex shader after skinning and in getVertexPosition, so CPU
// reads match the picture). Every frame, after the tilt / side lifts, each sector moves just far enough along the skin
// normal that its probe links sit >= GC.DEF_MARGIN outside the skin (dilated over neighbours so the linear blend between
// two sectors never under-shoots). The loop slides over a rising collarbone / trapezius / chin instead of sinking in.
GC.NC = 48; GC.DEF_MARGIN = 0.003; GC.defLive = false;
const _gcBaseVP = THREE.SkinnedMesh.prototype.getVertexPosition;
// squared bind-space distance (m²) from a point to the nearest body vertex (1 cm grid, built once per body)
function gcBindDist() {
  if (GC._bd && GC._bdBody === state.body.scene) return GC._bd;
  GC._bdBody = state.body.scene; const v = new THREE.Vector3();
  const BG = new Map(), BC = 0.01; const bpos = [];
  state.body.scene.traverse((o) => { if (!o.isSkinnedMesh) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.bindMatrix); const j = bpos.length / 3; bpos.push(v.x, v.y, v.z); const k = `${Math.floor(v.x / BC)},${Math.floor(v.y / BC)},${Math.floor(v.z / BC)}`; let a = BG.get(k); if (!a) BG.set(k, a = []); a.push(j); } });
  return (GC._bd = (x, y, z) => { let m = 1e9; const cx = Math.floor(x / BC), cy = Math.floor(y / BC), cz2 = Math.floor(z / BC);
    for (let r = 1; r <= 3 && m > 1e8; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) { const a = BG.get(`${cx + dx},${cy + dy},${cz2 + dz}`); if (!a) continue; for (const j of a) { const e = (bpos[j * 3] - x) ** 2 + (bpos[j * 3 + 1] - y) ** 2 + (bpos[j * 3 + 2] - z) ** 2; if (e < m) m = e; } }
    return m; });
}
function gcDefPrep(col) {
  const chM = []; col.part.traverse((o) => { if (o.isSkinnedMesh) chM.push(o); });
  const NC = GC.NC, cz = GC.center.z, v = new THREE.Vector3();
  const bd = gcBindDist();
  const probes = [], vox = new Map(), VX = 0.007;
  for (const me of chM) {
    const g = me.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, ip = me.skeleton.bones.findIndex((x) => x.name === 'gc_pendant');
    const isP = (i) => ip >= 0 && SI.getX(i) === ip && SW.getX(i) > 0.99;
    let all = true; for (let i = 0; i < P.count && all; i += 97) if (!isP(i)) all = false; if (all) continue;   // card / slab-only mesh
    if (!g.attributes.gcC) {
      const C = new Float32Array(P.count * 2), W = new Float32Array(P.count);
      for (let i = 0; i < P.count; i++) { if (isP(i)) { C[i * 2] = C[i * 2 + 1] = 0; W[i] = 0; continue; }
        v.fromBufferAttribute(P, i).applyMatrix4(me.bindMatrix);
        const f = (Math.atan2(v.x, v.z - cz) + Math.PI) / (2 * Math.PI) * NC, k0 = Math.floor(f) % NC; C[i * 2] = k0; C[i * 2 + 1] = (k0 + 1) % NC; W[i] = 1 - (f - Math.floor(f)); }
      g.setAttribute('gcC', new THREE.BufferAttribute(C, 2)); g.setAttribute('gcW', new THREE.BufferAttribute(W, 1)); g.userData.gcNoTail = true;
    }
    if (!me.userData.gcDef) {
      const U = { value: Array.from({ length: NC }, () => new THREE.Vector3()) }; me.userData.gcDef = U;
      const mats = Array.isArray(me.material) ? me.material : [me.material];
      for (const m of mats) { const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
        m.onBeforeCompile = function (sh, r) { prev && prev.call(this, sh, r); sh.uniforms.gcOff = U;
          // [2026-11-23] preview: skip if gcC/gcW/gcOff are already in this shader (regular-chain → GOchain recompile). Dedupe only; look unchanged.
          if (!sh.vertexShader.includes('attribute vec2 gcC')) {
            sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 gcC; attribute float gcW; uniform vec3 gcOff[${NC}];`)
            .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n\ttransformed += gcOff[int(gcC.x + 0.5)] * gcW + gcOff[int(gcC.y + 0.5)] * (1.0 - gcW);');
          } };
        m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|gcdef' + NC; }; m.needsUpdate = true; }
      const CA = g.attributes.gcC.array, WA = g.attributes.gcW.array, L = U.value;
      me.getVertexPosition = function (i, t) { _gcBaseVP.call(this, i, t); if (!GC.defLive) return t; const w = WA[i]; if (w === 0 && CA[i * 2] === 0 && CA[i * 2 + 1] === 0) return t;
        const a = L[CA[i * 2]], b = L[CA[i * 2 + 1]]; t.x += a.x * w + b.x * (1 - w); t.y += a.y * w + b.y * (1 - w); t.z += a.z * w + b.z * (1 - w); return t; };
    }
    const CA = g.attributes.gcC.array, WA = g.attributes.gcW.array;
    for (let i = 0; i < P.count; i++) { if (isP(i)) continue; v.fromBufferAttribute(P, i).applyMatrix4(me.bindMatrix);
      const key = `${chM.indexOf(me)},${Math.floor(v.x / VX)},${Math.floor(v.y / VX)},${Math.floor(v.z / VX)}`, d = bd(v.x, v.y, v.z), cur = vox.get(key);
      if (!cur || d < cur[2]) vox.set(key, [me, i, d]); }
    col.defMeshes = (col.defMeshes || []).concat([me]);
    for (const [, [m2, i]] of vox) if (m2 === me) probes.push(m2, i, CA[i * 2], CA[i * 2 + 1], WA[i]);
  }
  col.dp = probes; col.dn = probes.length / 5; col.dS = gcCand(col, gcSet(probes, 5));
  col.dF = new Uint8Array(col.dn); for (let j = 0; j < col.dn; j++) { const me = probes[j * 5], i = probes[j * 5 + 1]; col.dF[j] = v.fromBufferAttribute(me.geometry.attributes.position, i).applyMatrix4(me.bindMatrix).z > 0.02 ? 1 : 0; }   // front links
  col.off = new Float32Array(NC * 3); col.offS = new Float32Array(NC * 3); col.defMeshes ||= [];
}
function gcDeform(col, dt) {
  if (!col.dp) gcDefPrep(col);
  GC.defLive = false; GC.fid++;
  const NC = GC.NC, n = col.dn, B = gcSkinSet(col.dS), D = col.dp, off = col.off, M = GC.DEF_MARGIN;
  off.fill(0);
  const acc = new Float32Array(NC * 3), need = [];
  let worst = 1, front = 1;
  for (let pass = 0; pass < 5; pass++) {
    acc.fill(0); need.length = 0; let any = false;
    for (let j = 0; j < n; j++) { const k0 = D[j * 5 + 2], k1 = D[j * 5 + 3], w = D[j * 5 + 4];
      if (pass && off[k0 * 3] === 0 && off[k0 * 3 + 1] === 0 && off[k0 * 3 + 2] === 0 && off[k1 * 3] === 0 && off[k1 * 3 + 1] === 0 && off[k1 * 3 + 2] === 0) continue;   // unmoved: was clear in pass 0
      const x = B[j * 3] + off[k0 * 3] * w + off[k1 * 3] * (1 - w), y = B[j * 3 + 1] + off[k0 * 3 + 1] * w + off[k1 * 3 + 1] * (1 - w), z = B[j * 3 + 2] + off[k0 * 3 + 2] * w + off[k1 * 3 + 2] * (1 - w);
      const s = gcSD(col, x, y, z, col.dS.CA, j); if (pass === 0) { if (s < worst) worst = s; if (col.dF[j] && s < front) front = s; } if (s >= (pass ? M * 0.5 : GC.HIT)) continue; any = true;
      const d = M - s, nx = _sdN[0], ny = _sdN[1], nz = _sdN[2]; need.push(k0, k1, d, nx, ny, nz);
      for (const k of [k0, k1]) { acc[k * 3] += nx * d; acc[k * 3 + 1] += ny * d; acc[k * 3 + 2] += nz * d; } }
    if (!any) break;
    // per sector: direction = depth-weighted mean normal (dilated to neighbours), magnitude = max need along each probe normal
    const dir = new Float32Array(NC * 3), mag = new Float32Array(NC);
    for (let k = 0; k < NC; k++) { const a = (k + NC - 1) % NC, c = (k + 1) % NC; let x = acc[k * 3] * 2 + acc[a * 3] + acc[c * 3], y = acc[k * 3 + 1] * 2 + acc[a * 3 + 1] + acc[c * 3 + 1], z = acc[k * 3 + 2] * 2 + acc[a * 3 + 2] + acc[c * 3 + 2]; const l = Math.hypot(x, y, z); if (l > 0) { dir[k * 3] = x / l; dir[k * 3 + 1] = y / l; dir[k * 3 + 2] = z / l; } }
    for (let q = 0; q < need.length; q += 6) { const d = need[q + 2] + 0.0005;
      for (const k of [need[q], need[q + 1]]) for (const kk of [(k + NC - 1) % NC, k, (k + 1) % NC]) { const c = dir[kk * 3] * need[q + 3] + dir[kk * 3 + 1] * need[q + 4] + dir[kk * 3 + 2] * need[q + 5]; if (c <= 0.4) continue; const m = d / c; if (m > mag[kk]) mag[kk] = m; } }
    for (let k = 0; k < NC; k++) if (mag[k] > 0) { const m = Math.min(mag[k], 0.06); off[k * 3] += dir[k * 3] * m; off[k * 3 + 1] += dir[k * 3 + 1] * m; off[k * 3 + 2] += dir[k * 3 + 2] * m; }
  }
  // cap the total push (6 cm), instant attack, eased release
  const S = col.offS, kk = dt > 0 ? 1 - Math.exp(-dt / 0.1) : 1;
  for (let k = 0; k < NC; k++) { let x = off[k * 3], y = off[k * 3 + 1], z = off[k * 3 + 2]; const l = Math.hypot(x, y, z); if (l > 0.06) { x *= 0.06 / l; y *= 0.06 / l; z *= 0.06 / l; }
    const ls = Math.hypot(S[k * 3], S[k * 3 + 1], S[k * 3 + 2]);
    if (l >= ls || !(dt > 0)) { S[k * 3] = x; S[k * 3 + 1] = y; S[k * 3 + 2] = z; }
    else { // keep at least what is needed now: ease towards the target, but never below it along its own direction
      S[k * 3] += (x - S[k * 3]) * kk; S[k * 3 + 1] += (y - S[k * 3 + 1]) * kk; S[k * 3 + 2] += (z - S[k * 3 + 2]) * kk;
      if (l > 0) { const along = (S[k * 3] * x + S[k * 3 + 1] * y + S[k * 3 + 2] * z) / l; if (along < l) { const f = (l - along) / l; S[k * 3] += x * f; S[k * 3 + 1] += y * f; S[k * 3 + 2] += z * f; } } } }
  if (state.parts.get('chain')?.bayc) gcSettle(col, S, dt);
  gcDefUpload(col, S);
  col.defWorst = worst; col.frontMin = front;
}
// [2026-12-18] BAYC: the loop rests ON the clothing. Sectors hovering over the collar / shoulders (bulky coats) drop straight
// down onto it, and sectors standing off the chest / back slide back along the surface normal, until ~2 mm of air.
function gcSettle(col, S, dt) {
  // per sector: median signed distance of its probes + mean normal; probes with no skin within 2.5 cm count as 25 mm
  const NC = GC.NC, n = col.dn, B = gcSkinSet(col.dS), D = col.dp;
  const vals = Array.from({ length: NC }, () => []), nn = new Float32Array(NC * 3), ncnt = new Float32Array(NC);
  for (let j = 0; j < n; j++) { const k0 = D[j * 5 + 2], k1 = D[j * 5 + 3], w = D[j * 5 + 4];
    const x = B[j * 3] + S[k0 * 3] * w + S[k1 * 3] * (1 - w), y = B[j * 3 + 1] + S[k0 * 3 + 1] * w + S[k1 * 3 + 1] * (1 - w), z = B[j * 3 + 2] + S[k0 * 3 + 2] * w + S[k1 * 3 + 2] * (1 - w);
    const s = gcSD(col, x, y, z, col.dS.CA, j), k = w >= 0.5 ? k0 : k1;
    vals[k].push(s >= 1 ? 0.025 : s);
    if (s < 1) { ncnt[k]++; nn[k * 3] += _sdN[0]; nn[k * 3 + 1] += _sdN[1]; nn[k * 3 + 2] += _sdN[2]; } }
  const T = 0.002, MAXD = 0.03, med = new Float32Array(NC).fill(NaN);
  for (let k = 0; k < NC; k++) if (vals[k].length) { vals[k].sort((a, b) => a - b); med[k] = vals[k][Math.floor(vals[k].length / 2)]; }
  // sectors without probes: interpolate from nearest neighbours
  for (let k = 0; k < NC; k++) if (Number.isNaN(med[k])) { let a = 1; while (a < NC && Number.isNaN(med[(k - a + NC) % NC]) && Number.isNaN(med[(k + a) % NC])) a++;
    const L = med[(k - a + NC) % NC], R = med[(k + a) % NC]; med[k] = Number.isNaN(L) ? R : Number.isNaN(R) ? L : (L + R) / 2;
    const src = !Number.isNaN(L) ? (k - a + NC) % NC : (k + a) % NC; if (!ncnt[k] && ncnt[src]) { ncnt[k] = ncnt[src]; for (let c = 0; c < 3; c++) nn[k * 3 + c] = nn[src * 3 + c]; } }
  const tgt = new Float32Array(NC * 3);
  for (let k = 0; k < NC; k++) {
    if (!(med[k] > 0.0045) || !ncnt[k]) continue;
    let nx = nn[k * 3], ny = nn[k * 3 + 1], nz = nn[k * 3 + 2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const gap = Math.min(MAXD, med[k] - T);
    if (ny > 0.45) tgt[k * 3 + 1] -= Math.min(MAXD, gap / Math.max(0.45, ny));   // collar / shoulder top: drop down onto it
    else { tgt[k * 3] -= nx * gap; tgt[k * 3 + 1] -= ny * gap; tgt[k * 3 + 2] -= nz * gap; }
  }
  // smooth around the loop (keep the chain continuous), then apply
  for (let k = 0; k < NC; k++) { const a = (k + NC - 1) % NC, c = (k + 1) % NC;
    for (let q = 0; q < 3; q++) S[k * 3 + q] += 0.5 * tgt[k * 3 + q] + 0.25 * tgt[a * 3 + q] + 0.25 * tgt[c * 3 + q]; }
}
function gcDefUpload(col, S) {
  let any = false; for (let k = 0; k < S.length; k++) if (S[k] !== 0) { any = true; break; }
  for (const me of col.defMeshes || []) { const L = me.userData.gcDef?.value; if (!L) continue; _m3.setFromMatrix4(_cmx.copy(me.matrixWorld).invert());
    for (let k = 0; k < GC.NC; k++) L[k].set(S[k * 3], S[k * 3 + 1], S[k * 3 + 2]).applyMatrix3(_m3); }
  GC.defLive = any;
}
const _m3 = new THREE.Matrix3();
function gcDefClear() {
  const col = GC.col; GC.defLive = false; if (!col || !col.offS || !col.offS.some((x) => x !== 0)) return;
  col.offS.fill(0); gcDefUpload(col, col.offS); GC.defLive = false;
}
// damped spring on the pendant angles (deg): th = pitch (+ = slab bottom swings forward, away from the chest),
// ph = roll (towards the alien's left). Driven by gravity relative to the chest and the pivot's acceleration.
function gcSpring(dt, pivot, cu, cf, cl) {
  const S = GC.spring;
  if (!S.init || dt > 0.25) { S.prev.copy(pivot); S.vel.set(0, 0, 0); S.acc.set(0, 0, 0); if (!S.init) { S.th = S.ph = S.vth = S.vph = 0; } S.init = true; return; }
  if (!(dt > 0)) return;
  const v = pivot.clone().sub(S.prev).divideScalar(dt), a = v.clone().sub(S.vel).divideScalar(dt);
  if (a.length() > 30) a.setLength(30);
  S.acc.lerp(a, Math.min(1, dt * 25)); S.prev.copy(pivot); S.vel.copy(v);
  const g = new THREE.Vector3(0, -9.81, 0), ge = g.clone().addScaledVector(S.acc, -GC.GAIN);
  const ang = (x, y) => Math.atan2(x, y) * 180 / Math.PI;
  const st = [ang(g.dot(cf), -g.dot(cu)), ang(g.dot(cl), -g.dot(cu))], dy = [ang(ge.dot(cf), -ge.dot(cu)), ang(ge.dot(cl), -ge.dot(cu))];
  const tTh = GC.LAMBDA * st[0] + (dy[0] - st[0]), tPh = GC.LAMBDA * st[1] + (dy[1] - st[1]);
  const c = 2 * GC.ZETA * Math.sqrt(GC.K), n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
  for (let i = 0; i < n; i++) {
    S.vth += (-GC.K * (S.th - tTh) - c * S.vth) * h; S.th += S.vth * h;
    S.vph += (-GC.K * (S.ph - tPh) - c * S.vph) * h; S.ph += S.vph * h;
    const FWD = GC.regular ? GC.FWD_CHAIN : GC.FWD;
    if (S.th > FWD) { S.th = FWD; S.vth = Math.min(0, S.vth); } if (S.th < -GC.BACK) { S.th = -GC.BACK; S.vth = Math.max(0, S.vth) * 0.3; }
    if (Math.abs(S.ph) > GC.SIDE) { S.ph = Math.sign(S.ph) * GC.SIDE; S.vph = 0; }
  }
}
// timed poses (gc-puton) hand over to their `next` pose, keeping the overshoot so the blend is seamless
function poseNext() {
  if (timeOverride != null) return;
  const p = POSES.find((x) => x.id === state.pose);
  if (p?.duration && p.loop && poseTime >= p.duration) { poseTime %= p.duration; return; }   // [2026-10-24] looping emotes restart at 0 (their SFX re-trigger on the clock restart)
  // [2026-10-25] while RECORD runs a one-shot emote (GOchain 'Put on') loops from frame 0 for the whole clip; the slab spring
  // re-seeds on each wrap so the chain starts in the hands again, never stuck on / missing / flung
  if (p?.duration && p.next && recording && poseTime >= p.duration) { poseTime %= p.duration; GC.spring.init = false; return; }
  if (p?.duration && p.next && poseTime >= p.duration) { const over = poseTime - p.duration, root = p.id; setPose(p.next); poseTime = over; oneShotRoot = root; }
}
function resolvedFile(slot) {
  const c = state.choice[slot];
  if (c === 'original') return state.original[slot];
  if (c === 'none') return null;
  return c;
}
let gcBootWear = !!POSES.find((p) => p.id === state.pose)?.needsGochain && params.get('coll') !== 'botb' || (state.pose === 'gc-point' && params.get('coll') === 'bayc');   // ?pose=gc-puton: start wearing the GOchain (apes: Point at Chain too)
// [2026-11-23] BAYC preview wardrobe: bind existing alien-fitted GLBs onto the ape rig. Never replace the fren body
// with a 1/1 skin (setBody would swap Tclaws for an alien). Failures skip that slot, log, and do not crash.
let baycSkinOverlay = null;
// [2026-12-04] Ape fit for the alien headwear / eyes GLBs (BAYC only; aliens never reach this code). The old fit scaled the part
// about the floor origin (×1.12 lifted the hat ~20 cm) and then moved the part's root, which an attached SkinnedMesh ignores, so hats
// and eyes floated above the ape. Now each part is mapped in bind space: alien crown point → this ape's crown point (hats), alien
// eye box → this ape's eyeballs (eyes), then re-expressed through the ape-head ← alien-IBM pair so the head bone carries it.
// Alien reference = the one shared alien body (bind space; identical on every alien). Files are not modified.
const ALIEN_HAT_REF = [0, 1.553, -0.043];                   // alien skull centre (x, z of the top 12 cm) at the alien eye-top height
const ALIEN_EYES = { c: [0.0005, 1.5055, 0.0785], w: 0.219 };  // every alien eyes GLB shares this box
const BAYC_PART_FIT = {
  headwear: { s: 1.1, dy: 0, dz: 0, gap: 0.004, brow: 0.008 },            // uniform scale (wide enough to cover the ape's ears), offset (m), rest gap
  eyes: { dz: 0.003 },                                       // sits just in front of the ape's eyeballs
};
let baycRefCache = null;
function baycHeadRef() {
  const b = state.body; if (!b || state.coll !== 'bayc') return null;
  if (baycRefCache?.body === b) return baycRefCache;
  let m = null, eyeM = null;
  b.scene.traverse((o) => { if (!o.isSkinnedMesh) return; const n = o.material?.name || '';
    if (!m && /^body/i.test(n)) m = o; if (!eyeM && /^eyes_main/i.test(n)) eyeM = o; });
  if (!m) return null;
  const hi = m.skeleton.bones.findIndex((x) => x.name === 'head'); if (hi < 0) return null;
  const v = new THREE.Vector3(), P = m.geometry.attributes.position, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, pts = [];
  for (let i = 0; i < P.count; i++) { let bi = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; bi = si.getComponent(i, k); } }
    if (bi === hi) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(m.bindMatrix).clone()); }
  if (!pts.length) return null;
  const top = Math.max(...pts.map((p) => p.y)), cb = new THREE.Box3(); for (const p of pts) if (p.y > top - 0.12) cb.expandByPoint(p);
  let eyes = null;
  if (eyeM) { const eb = new THREE.Box3(), E = eyeM.geometry.attributes.position; for (let i = 0; i < E.count; i++) eb.expandByPoint(v.fromBufferAttribute(E, i).applyMatrix4(eyeM.bindMatrix));
    eyes = { c: eb.getCenter(new THREE.Vector3()), w: eb.max.x - eb.min.x, top: eb.max.y }; }
  // hat anchor: skull centre (x, z) at the eye-top height (no eyeballs mesh: 9 cm under the crown, the median ape)
  const hat = new THREE.Vector3((cb.min.x + cb.max.x) / 2, eyes ? eyes.top : top - 0.065, (cb.min.z + cb.max.z) / 2);
  // skull height map (1 cm cells, ears excluded: |x − centre| < 13 cm): headwear is lowered / raised until it rests on it
  const hm = new Map(); for (const p of pts) { if (Math.abs(p.x - hat.x) > 0.13) continue; const k = Math.round(p.x * 100) + ',' + Math.round(p.z * 100); if (!(hm.get(k) >= p.y)) hm.set(k, p.y); }
  return (baycRefCache = { body: b, headBind: m.skeleton.boneInverses[hi].clone().invert(), hat, eyes, hm });
}
function fitBaycBoundPart(scene, slot) {
  const ref = baycHeadRef(), cfg = BAYC_PART_FIT[slot]; if (!ref || !cfg || !scene) return;
  let A;   // desired bind-space map: alien placement → this ape
  if (slot === 'headwear') {
    const c = ref.hat, a = ALIEN_HAT_REF;
    A = new THREE.Matrix4().makeTranslation(c.x, c.y + cfg.dy, c.z + cfg.dz).multiply(new THREE.Matrix4().makeScale(cfg.s, cfg.s, cfg.s)).multiply(new THREE.Matrix4().makeTranslation(-a[0], -a[1], -a[2]));
    // rest on the skull: the lowest clearance between the item and the head (same x/z cell) becomes cfg.gap, so it neither
    // floats (bandanas sized for the tall alien dome) nor cuts into the head
    // and never lower than the brow: whatever hangs in front of the eyes stays cfg.brow above the eye tops (eyes stay visible)
    let gap = Infinity, brow = Infinity; const v = new THREE.Vector3(), M = new THREE.Matrix4(), e = ref.eyes;
    scene.traverse((o) => { if (!o.isSkinnedMesh) return; M.multiplyMatrices(A, o.bindMatrix); const P = o.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); const h = ref.hm.get(Math.round(v.x * 100) + ',' + Math.round(v.z * 100)); if (h != null && v.y - h < gap) gap = v.y - h;
        if (e && Math.abs(v.x - e.c.x) < e.w / 2 + 0.01 && v.z > e.c.z && v.y < brow) brow = v.y; } });
    const dy = Math.max(Number.isFinite(gap) ? cfg.gap - gap : -Infinity, Number.isFinite(brow) ? e.top + cfg.brow - brow : -Infinity);
    if (Number.isFinite(dy)) A.premultiply(new THREE.Matrix4().makeTranslation(0, dy, 0));
  } else {
    if (!ref.eyes) return; const e = ref.eyes, s = e.w / ALIEN_EYES.w, a = ALIEN_EYES.c;
    A = new THREE.Matrix4().makeTranslation(e.c.x, e.c.y, e.c.z + cfg.dz).multiply(new THREE.Matrix4().makeScale(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-a[0], -a[1], -a[2]));
  }
  scene.traverse((o) => {
    if (!o.isSkinnedMesh || o.userData.baycFit) return;
    const hi = o.skeleton.bones.findIndex((x) => x.name === 'head'); if (hi < 0) return;
    const G = ref.headBind.clone().multiply(o.skeleton.boneInverses[hi]);   // ape head (bind) × alien head IBM
    o.bindMatrix.premultiply(G.invert().multiply(A));
    o.bind(o.skeleton, o.bindMatrix);
    o.userData.baycFit = true;
  });
}
// The ape's own hat / eyewear (trait meshes inside the merged ape GLB, named by material) step aside while an alien headwear /
// eyes item is worn, or when the slot is set to None, so two hats or two pairs of eyes never overlap. 'Original' shows the ape's own.
function baycOwnTraitVis() {
  if (state.coll !== 'bayc' || !state.body) return;
  const hw = state.choice.headwear !== 'original', ey = state.choice.eyes !== 'original', eyNone = state.choice.eyes === 'none';
  state.body.scene.traverse((o) => { if (!o.isMesh) return; const n = o.material?.name || '';
    if (/^hat_/i.test(n)) o.visible = !hw;
    else if (/^(glasses_|eyewear_)/i.test(n)) o.visible = !ey;
    else if (/^eyes_/i.test(n)) o.visible = !ey || eyNone; });
}
async function setBaycSkinOverlay(file) {
  if (baycSkinOverlay) { stage.remove(baycSkinOverlay.scene); baycSkinOverlay = null; }
  if (!file) return;
  const g = await loadGLB(GLB_URL(file));
  prepMeshes(g.scene);
  const r = bindToBody(g.scene, state.body.bones);
  if (r.missing) console.warn('[aoa] BAYC skin overlay', file, 'missing bones', r.missing);
  if (!r.meshes) { console.warn('[aoa] BAYC skin overlay skipped (no skinned meshes)', file); return; }
  fitBaycBoundPart(g.scene, 'skin');
  stage.add(g.scene);
  baycSkinOverlay = { file, scene: g.scene };
}
async function applyBaycWardrobe() {
  if (gcBootWear) { gcBootWear = false; state.choice.chain = GOCHAIN.slotFile; }
  const bodyFile = state.original.skin;
  const skinChoice = state.choice.skin === 'original' ? null : resolvedFile('skin');
  const partFiles = ['chain', 'headwear', 'eyes'].map(resolvedFile);
  const files = [bodyFile, skinChoice, ...partFiles].filter(Boolean);
  const urls = files.map((f) => f === GOCHAIN.slotFile ? GOCHAIN_URL(GOCHAIN.baycChain) : GLB_URL(f)); if (files.includes(GOCHAIN.slotFile)) urls.push(GOCHAIN_URL(GOCHAIN.baycCard));
  trackUrls(urls); urls.forEach((u) => rawGLB(u).catch(() => {}));
  if (!state.body || state.body.file !== bodyFile) await setBody(bodyFile);
  try { await setBaycSkinOverlay(skinChoice); }
  catch (e) { console.warn('[aoa] BAYC skin overlay failed', skinChoice, e); state.choice.skin = 'original'; try { await setBaycSkinOverlay(null); } catch (e2) {} }
  for (const s of ['chain', 'headwear', 'eyes']) {
    try {
      await setPart(s, resolvedFile(s));
      const sc = state.parts.get(s)?.scene;
      if (sc && (s === 'headwear' || s === 'eyes')) fitBaycBoundPart(sc, s);
    } catch (e) {
      console.warn('[aoa] BAYC part failed, skipping', s, resolvedFile(s), e);
      state.choice[s] = 'original';
      try { await setPart(s, resolvedFile(s)); } catch (e2) { console.warn('[aoa] BAYC part rollback failed', s, e2); }
    }
  }
  applyVisibility();
  collectClips();
  if (isClipId(state.pose) && (!mixer || mixer.getRoot() !== state.body.scene)) await setPose(state.pose);
  updateLabels();
  trimGlbCache();
}
// [2026-12-18] BOTB: the bear keeps its own baked traits. AoA / BAYC wearables (skins, chains, GOchain, eyes, headwear) are
// fitted to the alien / ape rigs, so they are never loaded onto a bear; the bear body alone is shown.
async function applyBotbWardrobe() {
  const bodyFile = state.original.skin;
  if (!state.body || state.body.file !== bodyFile) await setBody(bodyFile);
  for (const [slot, p] of [...state.parts]) { stage.remove(p.scene); state.parts.delete(slot); }
  state.choice = { skin: 'original', chain: 'original', headwear: 'original', eyes: 'original' };
  applyVisibility();
  collectClips();
  if (isClipId(state.pose) && (!mixer || mixer.getRoot() !== state.body.scene)) await setPose(state.pose);
  updateLabels();
  trimGlbCache();
}
async function applyWardrobe() {
  if (state.coll === 'botb') return applyBotbWardrobe();
  if (state.coll === 'bayc') return applyBaycWardrobe();
  if (gcBootWear) { gcBootWear = false; state.choice.chain = GOCHAIN.slotFile; }
  const skin = resolvedFile('skin');
  // start every GLB download at once (body + parts in parallel); previously the parts waited for the body
  const files = [skin, ...['chain', 'headwear', 'eyes'].map(resolvedFile)].filter(Boolean);
  const urls = files.map(GLB_URL); if (files.includes(GOCHAIN.slotFile)) urls.push(GOCHAIN_URL(GOCHAIN.card));
  trackUrls(urls); urls.forEach((u) => rawGLB(u).catch(() => {}));
  if (!state.body || state.body.file !== skin) await setBody(skin);
  // 1/1 bodies with baked-in eyes: suppress the separate eyes slot unless explicitly chosen
  await Promise.all(['chain', 'headwear', 'eyes'].map((s) => setPart(s, resolvedFile(s))));
  applyVisibility();
  collectClips();
  if (isClipId(state.pose) && (!mixer || mixer.getRoot() !== state.body.scene)) await setPose(state.pose);
  updateLabels();
  trimGlbCache();
}
function applyVisibility() {
  if (state.body) {
    state.body.scene.visible = !state.hidden.has('skin');
    // galaxy/lava 1/1 bodies ship an 'eyes' mesh; hide it when separate eyes are worn so they don't z-fight
    const wearsEyes = state.parts.has('eyes') && !state.hidden.has('eyes');
    state.body.scene.traverse((o) => { if (o.isMesh && /^eyes/i.test(o.name)) o.visible = !wearsEyes; });
  }
  for (const [slot, p] of state.parts) p.scene.visible = !state.hidden.has(slot);
  // [2026-11-23] BAYC only: a 1/1 skin is bound onto the ape rig as an overlay (never setBody). Hide the fren body to avoid z-fight.
  if (state.coll === 'bayc' && baycSkinOverlay) {
    if (state.body) state.body.scene.visible = false;
    baycSkinOverlay.scene.visible = !state.hidden.has('skin');
  }
  baycOwnTraitVis();   // BAYC only (returns at once for aliens)
}

// ───────────────────────── token loading ─────────────────────────
let loadSeq = 0;
// [2026-11-23] opts.coll === 'bayc': any official BAYC id 0–9999. Named frens (Tclaws #5813) keep their local merged GLB;
// every other ape loads ./bayc-glb/:id (same-origin rewrite/proxy to the public per-token GCS GLB). Same shared-rig pipeline
// as an alien (poses / emotes / wardrobe / frens). Missing or failed GLB: toast + log, no crash. Out-of-range: friendly toast.
let _baycTraits = null, _baycTraitsP = null;
function loadBaycTraits() {
  if (_baycTraits) return Promise.resolve(_baycTraits);
  return _baycTraitsP ||= fetch(BAYC_TRAITS_URL).then((r) => r.ok ? r.json() : {}).then((d) => (_baycTraits = d || {})).catch((e) => { console.warn('[aoa] bayc traits index failed', e); return (_baycTraits = {}); });
}
let _baycPfp = null, _baycPfpP = null;   // generic apes: token id → official image CID (BAYC_PFP_INDEX_URL)
function loadBaycPfps() {
  if (_baycPfp) return Promise.resolve(_baycPfp);
  return _baycPfpP ||= fetch(BAYC_PFP_INDEX_URL).then((r) => r.ok ? r.json() : {}).then((d) => (_baycPfp = d || {})).catch((e) => { console.warn('[aoa] bayc pfp index failed', e); _baycPfpP = null; return {}; });
}
const baycPfpUrl = (n) => baycFren(n)?.pfp || (_baycPfp?.[String(n)] ? BAYC_IPFS(_baycPfp[String(n)]) : null);
const tokenLabel = (s = state) => (s.coll === 'botb' ? 'BOTB #' + s.id : s.coll === 'bayc' ? `${baycFren(s.id)?.name || 'BAYC'} · BAYC #${s.id}` : `AOA #${s.id}`);
const pfpKey = (s = state) => (s.coll === 'botb' ? 'botb:' + s.id : s.coll === 'bayc' ? `bayc:${s.id}` : s.id);
async function loadToken(id, opts = {}) {
  if (opts.coll === 'botb') return loadBotb(id, opts);
  const wantBayc = opts.coll === 'bayc';
  const n = Math.round(+id || 0);
  const bf = wantBayc ? baycFren(n) : null;
  if (wantBayc && !isBaycId(n)) { toast(`BAYC #${n} is not available yet 🦍`, 2600); emit('update'); return; }
  if (!wantBayc) id = Math.max(ID_MIN, Math.min(ID_MAX, n));
  else id = n;
  const seq = ++loadSeq, coll = wantBayc ? 'bayc' : 'aoa', label = wantBayc ? `${bf?.name || 'BAYC'} · BAYC #${id}` : `AOA #${id}`;
  state.ready = false;
  kiCarry = false; kiLit = false; kiCarryT = 0;   // token switch: full FX reset (Ki-Charge carry does not span tokens)
  if (seq > 1 || PRE.id !== id || wantBayc) { showLoading(`Loading ${label}`); PRE.track.step = 0; }   // first load: keep the preboot's progress
  else $('loadingText').textContent = `Loading ${label}`;
  emit('loadstart', { id, coll, pfp: wantBayc ? `bayc:${id}` : id });
  try {
    let meta, mml;
    if (wantBayc) {
      const traitsObj = bf ? Object.fromEntries(bf.traits) : ((await Promise.all([loadBaycTraits(), loadBaycPfps()]))[0][String(id)] || {});
      if (seq !== loadSeq) return;
      const attrs = Object.entries(traitsObj).map(([trait_type, value]) => ({ trait_type, value }));
      meta = { name: `${bf?.name || 'Bored Ape'} · Bored Ape Yacht Club #${id}`, bayc: true, attributes: attrs };
      mml = { body: bf?.glb || BAYC_GLB_URL(id), name: meta.name, parts: [] };
    } else {
      const [metaText, mmlText] = await Promise.all([
        id === 0 ? Promise.resolve('null') : fetchText(META_URL(id)).catch(() => 'null'),
        fetchText(MML_URL(id)),
      ]);
      if (seq !== loadSeq) return;
      meta = JSON.parse(metaText) || { name: 'Alien on Ape #0', attributes: [{ trait_type: 'skin', value: 'chrome (1/1)' }] };
      mml = parseMML(mmlText);
    }
    PRE.track.step = 1;
    state.id = id; state.coll = coll; state.meta = meta; state.mml = mml;
    state.bg = bf ? { ...bf.bg, source: 'bayc' } : (wantBayc ? { ...(baycBackground(meta.attributes.find((a) => a.trait_type === 'Background')?.value) || DEFAULT_BG), source: 'bayc' } : resolveTokenBackground(id, meta));           // Token BG colour for THIS token (trait map, else PFP sample)
    if (state.env === 'token') applyTokenBackground();     // recolour right away, even before the GLBs arrive
    state.original = { skin: fileOf(mml.body), chain: null, headwear: null, eyes: null };
    for (const p of mml.parts) { const slot = classToSlot(p.cls); if (slot) state.original[slot] = fileOf(p.src); }
    if (!opts.keepChoices || wantBayc) state.choice = { skin: 'original', chain: 'original', headwear: 'original', eyes: 'original' };
    if (!wantBayc) for (const s of Object.keys(SLOTS)) { const v = params.get(s); if (v && !opts.keepChoices && seq === 1) state.choice[s] = v; }
    state.hidden.clear();
    // drop low-priority neighbour prefetches this token doesn't need, so they don't steal bandwidth
    const need = new Set(['skin', 'chain', 'headwear', 'eyes'].map(resolvedFile).filter(Boolean).map(GLB_URL)); need.add(GOCHAIN_URL(GOCHAIN.card));
    for (const [u, e] of PRE.bufs) if (e.prefetch && !e.done && !need.has(u)) { e.abort(); PRE.bufs.delete(u); }
    const wardrobe = applyWardrobe();       // GLB downloads start here…
    emit('tokenmeta', { id, coll, pfp: pfpKey() });   // …then the UI may start the (big, slow IPFS) 2D PFP at normal priority
    await wardrobe;
    if (seq !== loadSeq) return;
    renderTraits();
    frameCamera();
    applyEnvForToken();
    history.replaceState(null, '', `?${buildQuery()}`);
    state.ready = true;
    hideLoading();
    document.documentElement.classList.add('booted');
    rebuildPanel();
    if (!wantBayc) prefetchNeighbours(id, seq);
  } catch (e) {
    console.error(e);
    if (seq === loadSeq) {
      $('loadingText').textContent = `Failed to load ${label}: ${e.message || e}`;
      if (wantBayc) toast(`BAYC #${id} couldn't load 🦍`, 2800);
    }
  }
}
// [GB-72 2026-12-18] BOTB performer: every token #0-#9999 loads from BOTB's metadata (like AoA / BAYC).
//   metadata JSON (BOTB_META_BASE + id) and its MML (deterministic BOTB_MML_BASE + id + '.mml') are fetched in parallel; the MML's
//   <m-character src> is the rigged GLB on Arweave (CORS *). #1483 uses its bundled GLB + PFP (no network wait for the model).
//   Out-of-range ids: friendly toast, the current bear stays (or #1483 when arriving from a link / another collection).
//   A failed download restores the bear that was on stage before (never a blank scene). Never console.error (clean console).
const botbMetaCache = new Map();   // id -> Promise<{ meta, glb }>
const botbPfp = new Map();         // id -> 2D PFP url (metadata.image)
for (const t of BOTB_TOKENS) if (t.pfp) botbPfp.set(t.id, t.pfp);
async function botbFetchText(url, ms = 30000) {
  let last;
  for (let k = 0; k < 2; k++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); if (r.status === 404) throw Object.assign(new Error('404 ' + url), { notFound: true }); if (!r.ok) throw new Error(r.status + ' ' + url); return await r.text(); }
    catch (e) { if (e.notFound) throw e; last = e; }
  }
  throw last;
}
function botbResolve(id) {
  if (!botbMetaCache.has(id)) {
    const p = (async () => {
      const local = botbToken(id);
      const metaP = botbFetchText(BOTB_META_BASE + id).then((t) => JSON.parse(t));
      let meta = null, glb = local?.glb || null;
      if (local) { meta = await metaP.catch(() => null); }   // bundled model: metadata only for traits / PFP, never blocks
      else {
        const mmlP = botbFetchText(BOTB_MML_BASE + id + '.mml');
        const [mr, xr] = await Promise.allSettled([metaP, mmlP]);
        if (mr.status === 'fulfilled') meta = mr.value;
        let x = xr.status === 'fulfilled' ? xr.value : null;
        if (!x && meta?.mml) x = await botbFetchText(String(meta.mml).replace(/^http:/, 'https:'));
        if (!x) throw (xr.reason || new Error('BOTB MML unavailable'));
        const src = (x.match(/<m-character[^>]*\ssrc="([^"]+)"/) || [])[1];
        const h = src && src.match(/(?:arweave\.net\/|^)([A-Za-z0-9_-]{43})\/?$/);
        if (!h) throw new Error('BOTB MML has no GLB');
        glb = BOTB_ARWEAVE + h[1];
      }
      if (meta?.image && !botbPfp.has(id)) botbPfp.set(id, String(meta.image));
      const attributes = Array.isArray(meta?.attributes) ? meta.attributes.filter((a) => a && a.trait_type != null).map((a) => ({ trait_type: String(a.trait_type), value: String(a.value ?? '') }))
        : (local ? local.traits.map(([trait_type, value]) => ({ trait_type, value })) : []);
      return { meta: { name: 'Bears On The Block #' + id, botb: true, attributes }, glb };
    })();
    p.catch(() => botbMetaCache.delete(id));
    botbMetaCache.set(id, p);
  }
  return botbMetaCache.get(id);
}
let botbShown = null;   // last BOTB bear fully on stage
async function loadBotb(id, opts = {}) {
  const raw = String(id ?? '').trim().replace(/^#/, '');
  const n = /^\d{1,6}$/.test(raw) ? +raw : NaN;
  if (!isBotbId(n)) {
    toast(Number.isFinite(n) ? 'BOTB #' + n + " doesn't exist (BOTB 0–9999) 🐻" : 'Enter a BOTB token # (0–9999) 🐻', 2800);
    if (state.ready && state.body) { emit('update'); return; }   // keep whatever is on stage
    id = BOTB_DEFAULT;                                           // bad link on boot → #1483
  } else id = n;
  // what is on stage now (any collection), restored if this bear fails to load
  const prev = state.body ? { id: state.id, coll: state.coll, meta: state.meta, mml: state.mml, bg: state.bg, original: { ...state.original }, choice: { ...state.choice } } : null;
  const seq = ++loadSeq, coll = 'botb', label = 'BOTB #' + id;
  state.ready = false;
  kiCarry = false; kiLit = false; kiCarryT = 0;
  showLoading('Loading ' + label); PRE.track.step = 0;
  emit('loadstart', { id, coll, pfp: 'botb:' + id });
  let swapped = false;
  try {
    const res = await botbResolve(id);
    if (seq !== loadSeq) return;
    const meta = res.meta;
    const mml = { body: res.glb, name: meta.name, parts: [] };
    swapped = true;
    state.id = id; state.coll = coll; state.meta = meta; state.mml = mml;
    const bgName = meta.attributes.find((a) => String(a.trait_type).trim().toLowerCase() === 'background')?.value;
    state.bg = { ...botbBackground(bgName), source: 'botb' };
    if (state.env === 'token') applyTokenBackground();
    state.original = { skin: fileOf(mml.body), chain: null, headwear: null, eyes: null };
    state.choice = { skin: 'original', chain: 'original', headwear: 'original', eyes: 'original' };
    state.hidden.clear();
    const wardrobe = applyWardrobe();
    emit('tokenmeta', { id, coll, pfp: pfpKey() });
    await wardrobe;
    if (seq !== loadSeq) return;
    botbShown = { id };
    renderTraits();
    frameCamera();
    applyEnvForToken();
    history.replaceState(null, '', '?' + buildQuery());
    state.ready = true;
    hideLoading();
    document.documentElement.classList.add('booted');
    rebuildPanel();
  } catch (e) {
    console.warn('[aoa] BOTB load failed', id, e?.message || e);
    if (seq !== loadSeq) return;
    toast('BOTB #' + id + " couldn't load — try again 🐻", 2800);
    if (prev && swapped) {
      Object.assign(state, { id: prev.id, coll: prev.coll, meta: prev.meta, mml: prev.mml, bg: prev.bg, original: prev.original, choice: prev.choice });
      try { await applyWardrobe(); } catch {}
      if (seq !== loadSeq) return;
      if (state.env === 'token') applyTokenBackground();
      renderTraits(); applyEnvForToken();
      history.replaceState(null, '', '?' + buildQuery());
    } else if (!prev && id !== BOTB_DEFAULT && !opts.fallback) {
      return loadBotb(BOTB_DEFAULT, { fallback: true });
    }
    if (seq !== loadSeq) return;
    if (state.body) { state.ready = true; hideLoading(); rebuildPanel(); emit('tokenmeta', { id: state.id, coll: state.coll, pfp: pfpKey() }); emit('update'); }
    else $('loadingText').textContent = 'Failed to load ' + label;
  }
}
// light prefetch after a token is shown: metadata + MML of the previous/next ids (a few KB); on a fast connection
// also the next token's GLBs (low priority, aborted if the user goes elsewhere).
function prefetchNeighbours(id, seq) {
  setTimeout(async () => {
    if (seq !== loadSeq || params.get('prefetch') === '0') return;
    const next = id >= ID_MAX ? ID_MIN : id + 1, prev = id <= ID_MIN ? ID_MAX : id - 1;
    for (const n of [next, prev]) { if (n) PRE.text(META_URL(n)).catch(() => {}); PRE.text(MML_URL(n)).catch(() => {}); }
    const c = navigator.connection;
    if (!c || c.saveData || !/4g/.test(c.effectiveType || '') || (c.downlink && c.downlink < 5)) return;
    try {
      const mml = parseMML(await PRE.text(MML_URL(next)));
      if (seq !== loadSeq) return;
      for (const src of [mml.body, ...mml.parts.map((p) => p.src)]) { const u = GLB_URL(fileOf(src)); if (src && !glbCache.has(u)) PRE.buf(u, { prefetch: true }).p.catch(() => {}); }
    } catch {}
  }, 1200);
}
let RANDOM_DEFAULT_ID = null;   // [2026-10-27] the random default token while it is unpinned: left out of the URL so a reload rolls a new alien
function buildQuery() {
  const q = new URLSearchParams({ id: state.id, pose: state.pose, env: state.env });
  if (state.coll === 'bayc' || state.coll === 'botb') q.set('coll', state.coll);   // [2026-11-13] BAYC fren performer (links reopen the ape, not the alien with the same number)
  if (RANDOM_DEFAULT_ID != null && state.id === RANDOM_DEFAULT_ID) q.delete('id');
  if (state.env.startsWith('boneyard-')) q.set('time', state.time);
  for (const s of Object.keys(SLOTS)) if (state.choice[s] !== 'original') q.set(s, state.choice[s]);
  if (params.get('proxy')) q.set('proxy', params.get('proxy'));
  if (params.get('ui')) q.set('ui', params.get('ui'));
  if (params.get('place') === '1') q.set('place', '1');
  return q.toString();
}
function trait(name) { return String(state.meta?.attributes?.find((a) => String(a.trait_type || '').toLowerCase() === name.toLowerCase())?.value ?? '').trim(); }

function renderTraits() { emit('token'); }   // the Game Locker renders the player card / INFO tab on this event

// ───────────────────────── camera framing ─────────────────────────
const bodyBox = new THREE.Box3();
let frameW = 0.62 * 852 / 393 * 0.5;
// v6 Ki Float (Nana out only; other frens keep the shared framing): frame the ground-standing alien plus the hover
// lift + aura tips, and Nana's spot, so both stay fully in the free area (panel open) and nothing clips at the top.
function kfFrameBox() {
  const g = bodyBox.min.y - stage.position.y, hgt = bodyBox.max.y - bodyBox.min.y;
  bodyBox.min.y = g; bodyBox.max.y = g + hgt + KF_HOVER + 0.3;
  if (!state.nana) return;                                             // solo Ki-Charge: hover headroom only
  const o = nanaSpot(), n = stage.localToWorld(new THREE.Vector3(o[0], 0, o[2]));
  bodyBox.expandByPoint(n.clone().add(new THREE.Vector3(0.3, 0, 0))); bodyBox.expandByPoint(n.clone().add(new THREE.Vector3(-0.3, 0, 0)));
}
function frameCamera() {
  if (!state.body || exportCam) return;
  const env = ENVS[state.env];
  if (env?.camera) return applyFixedCamera(env.camera);
  // [2026-10-24] #5: frame the POSED body. At load this ran before the first pose tick, so the box was the arms-out bind pose
  // (iPhone: 1.73 m wide → camera 8 m away, alien ~130 px tall). Apply the pose, then measure the skinned vertices.
  updatePose(0); stage.updateMatrixWorld(true);
  bodyBox.copy(skinnedBox([state.body.scene])); if (bodyBox.isEmpty()) bodyBox.setFromObject(state.body.scene);
  if (state.voids && voids) { const a = stage.localToWorld(new THREE.Vector3(VOIDS.alienX + 0.35, 0, 0)), v = stage.localToWorld(new THREE.Vector3(VOIDS.offset[0] - 0.35, 0, VOIDS.offset[2])); bodyBox.expandByPoint(a); bodyBox.expandByPoint(v); bodyBox.min.y -= 0.12; }   // Voids: frame the pair (+ floor room)
  if (mudOn()) { const mb = skinnedBox([mud.scene]); if (!mb.isEmpty()) bodyBox.copy(mb); mudFrameBox(); }   // Mudwater: frame the GLB's pair (the avatar is hidden) + throw apexes
  if ((state.nana && state.pose === NANA.pose && nanaGroup.parent === stage) || state.pose === KI_SOLO) kfFrameBox();   // v6: Nana's Ki Float frames the pair + hover headroom
  const size = bodyBox.getSize(new THREE.Vector3()), c = bodyBox.getCenter(new THREE.Vector3());
  const h = Math.max(size.y, 1.2) * 1.12;
  camera.fov = 30; camera.aspect = vw() / vh(); camera.updateProjectionMatrix();
  const vfov = camera.fov * Math.PI / 180;
  let dist = (h / 2) / Math.tan(vfov / 2);
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
  // [2026-10-24] with a layout, the width is fitted to the FREE rect by applyViewOffset (frameW); without one, to the canvas
  const wx = Math.max(size.x, 0.5) * 1.15;
  if (!layoutInsets || stageFS) dist = Math.max(dist, (wx / 2) / Math.tan(hfov / 2));   // full-screen stage: fit the frame width too
  frameW = (wx / 2) / (dist * Math.tan(hfov / 2));   // body width as a fraction of the canvas width at zoom 1
  controls.target.set(c.x, c.y, c.z);
  camera.position.set(c.x, c.y + h * 0.05, c.z + dist); controls.level();
  controls.enabled = true; controls.enableRotate = true;
  applyViewOffset();
  byCamera(c, h);
  stageControls();   // [2026-11-01] no-op: the stage uses the normal view controls (MOVE / TURN toggle removed)
  controls.update();
}
// free camera in Boneyard scenes (zoom / orbit / pan around the avatar's chest), app defaults elsewhere
const CTL0 = { minDistance: controls.minDistance, maxDistance: controls.maxDistance, maxPolarAngle: controls.maxPolarAngle, enablePan: controls.enablePan, enableZoom: controls.enableZoom };
let byChest = null, byShiftM = 0, byZoomK = 1;
// [2026-10-24] #5 Boneyard framing: the orbit pivot stays on the chest, but instead of backing the camera off (which made the
// alien small) the view offset puts the BODY centre in the middle of the free area (byShiftM, applyViewOffset); the camera
// stays level with the chest (no top-down look). Thin / see-through decor no longer counts as an occluder, and when the
// camera does have to step in front of a wall the zoom widens by the same ratio (byZoomK) so the full body stays in frame.
const BY_THIN = /bunting|flag|banner|leaf|leaves|foliage|grass|plant|palm|tree|rope|wire|string|cable|chain|light|lamp|bulb|glow|fx|particle|smoke|net|fence|ocean|water|beach|sand|sea|shore/i;
const byOccludes = (o) => { if (!o.visible) return false; const m = Array.isArray(o.material) ? o.material[0] : o.material;
  if (m && (m.transparent || m.alphaTest > 0 || m.opacity < 1 || m.side === THREE.DoubleSide && m.alphaMap || m.blending === THREE.AdditiveBlending)) return false;
  for (let p = o; p; p = p.parent) if (BY_THIN.test(p.name || '') || p.userData?.noOcclude) return false;
  return true; };
function byCamera(c, h) {
  const on = state.env?.startsWith('boneyard-');
  const house = state.env === 'boneyard-alien-house';
  syncTimeUI();
  byShiftM = 0; byZoomK = 1;
  if (!on) { Object.assign(controls, CTL0); byChest = null; camera.far = 400; camera.updateProjectionMatrix(); return; }
  // Island looks out to a 4 km ocean; the default 400 m clip would cut the horizon
  camera.far = house ? 6000 : 400; camera.updateProjectionMatrix();
  byChest = new THREE.Vector3(c.x, bodyBox.min.y + h / 1.12 * 0.72, c.z);
  controls.target.copy(byChest);
  camera.position.y += byChest.y - c.y;
  byShiftM = byChest.y - c.y;
  Object.assign(controls, { enableZoom: true, enablePan: true, screenSpacePanning: true, minDistance: 1.2, maxDistance: house ? 80 : 12, zoomSpeed: 0.9, rotateSpeed: 0.8 });
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  // narrow (portrait) screens frame from further back: keep the camera in front of any wall between it and the avatar
  const root = envGroup.children[0];
  if (root) { byFeet(); root.updateMatrixWorld(true); const to = camera.position.clone().sub(byChest), d0 = to.length(); to.normalize();
    const feet = bodyBox.min.y, rc = new THREE.Raycaster(), pts = [byChest.clone(), new THREE.Vector3(c.x, bodyBox.max.y - 0.04, c.z), new THREE.Vector3(c.x, feet + 0.45, c.z), new THREE.Vector3(c.x, feet + 0.04, c.z)];
    // step the camera in along its view line until chest, knees and feet are all in clear view (dunes/rocks/walls)
    const clear = (cam) => pts.every((q) => { const dir = q.clone().sub(cam), L = dir.length(); rc.set(cam, dir.normalize()); rc.near = 0.05; rc.far = L - 0.12; return !rc.intersectObject(root, true).some((x) => byOccludes(x.object) && !byBackHit(x, rc.ray.direction)); });
    let found = false;
    for (let d = d0; d >= controls.minDistance; d -= 0.15) { const cam = byChest.clone().addScaledVector(to, d); if (clear(cam)) { camera.position.copy(cam); found = true; break; } }
    if (!found) camera.position.copy(byChest).addScaledVector(to, d0);            // nothing clear anywhere: keep the framed distance
    const d1 = camera.position.distanceTo(byChest); byZoomK = Math.max(0.35, d1 / d0); }
  // Alien House: peek at the west shallows so the turtle (and near-shore fish) sit in the
  // default view. Portrait phones pull further back to show the whole island.
  if (house && byChest) {
    const portrait = vw() / Math.max(1, vh()) < 0.72;
    const back = camera.position.clone().sub(byChest);
    if (back.lengthSq() < 1e-6) back.set(0, 0.3, 1);
    back.y += portrait ? 3.2 : 0.85;
    back.applyAxisAngle(new THREE.Vector3(0, 1, 0), portrait ? 0.58 : 0.48);
    back.setLength(portrait ? 16.8 : 7.2);
    camera.position.copy(byChest).add(back);
    controls.target.copy(byChest).add(new THREE.Vector3(portrait ? -2.3 : -1.7, portrait ? -0.55 : -0.25, portrait ? -1.4 : -0.35));
    camera.lookAt(controls.target);
    controls.update();
  }
  applyViewOffset();
}
function byClampPan() {
  if (!byChest) return;
  const d = controls.target.clone().sub(byChest); let moved = false;
  const house = state.env === 'boneyard-alien-house', R = house ? 16 : 6, yMin = house ? -14 : 0.3;   // [2026-11-19] Alien House: pan down under the water too
  if (d.length() > R) { d.setLength(R); moved = true; }
  if (byChest.y + d.y < yMin) { d.y = yMin - byChest.y; moved = true; }
  if (moved) { const nt = byChest.clone().add(d), delta = nt.clone().sub(controls.target); controls.target.copy(nt); camera.position.add(delta); }
}
// Boneyard camera/lighting bar: [EVENING|NIGHT] [RESET VIEW] in one compact row, kept off the avatar and the UI.
// Desktop: top-right corner of the scene area (left of the 562px Poses panel + rail, below nothing else).
// Mobile: along the bottom edge of the scene, just above the Poses sheet (44vh), centred between the side columns;
// it steps up above the watermark pill when that is showing.
{ const st = document.createElement('style'); st.textContent = '#byBar{position:fixed;top:16px;right:calc(562px + 16px);z-index:50;display:none;gap:8px;align-items:stretch}#byBar.on{display:flex}'
    + '#byBar button{white-space:nowrap;font:600 11px/1 system-ui,sans-serif;letter-spacing:.08em;color:#cfffbf;cursor:pointer}#byReset{padding:6px 12px;background:#0b1410cc;border:1px solid #7cff4f88;border-radius:4px}'
    + '#byTime{display:flex;border:1px solid #7cff4f88;border-radius:4px;overflow:hidden;background:#0b1410cc}#byTime button{padding:6px 12px;background:transparent;border:0}#byTime button.sel{background:#7cff4f;color:#071002}'
    + '@media (max-width:760px), (orientation:portrait), (pointer:coarse) and (max-aspect-ratio:6/5){#byBar{top:auto;right:auto;left:50%;transform:translateX(-50%);bottom:calc(44vh + 8px);gap:6px}#byBar button{font-size:10px}#byReset,#byTime button{padding:6px 9px}'
    + 'body:has(#lk .lk-wmpill.show) #byBar{bottom:calc(44vh + 54px)}}';
  document.head.appendChild(st);
  const bar = document.createElement('div'); bar.id = 'byBar';
  const tg = document.createElement('div'); tg.id = 'byTime';
  for (const rec of [
    { t: 'sunrise', label: 'RISE' }, { t: 'day', label: 'DAY' }, { t: 'evening', label: 'EVENING' },
    { t: 'sunset', label: 'SET' }, { t: 'night', label: 'NIGHT' },
  ]) {
    const x = document.createElement('button'); x.type = 'button'; x.dataset.t = rec.t; x.textContent = rec.label;
    x.title = rec.t.toUpperCase(); x.addEventListener('click', (e) => { e.stopPropagation(); setTime(rec.t); }); tg.appendChild(x);
  }
  const play = document.createElement('button'); play.type = 'button'; play.id = 'byPlay'; play.dataset.t = 'play'; play.textContent = '▶'; play.title = 'Play day cycle';
  play.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!ahRig || !state.env?.startsWith('boneyard-')) return;
    ahRig.playing = !ahRig.playing; play.textContent = ahRig.playing ? '❚❚' : '▶'; play.title = ahRig.playing ? 'Pause day cycle' : 'Play day cycle';
  });
  tg.appendChild(play);
  const per = document.createElement('button'); per.type = 'button'; per.id = 'byPeriod'; per.dataset.t = 'period'; per.title = 'Cycle length';
  const PERIODS = [60, 120, 240];
  const syncPer = () => { const sec = ahRig?.period || 120; per.textContent = sec % 60 === 0 ? `${sec / 60}m` : `${sec}s`; };
  syncPer();
  per.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!ahRig || !state.env?.startsWith('boneyard-')) return;
    const i = PERIODS.indexOf(ahRig.period); ahRig.period = PERIODS[(i + 1) % PERIODS.length]; syncPer();
  });
  tg.appendChild(per);
  const b = document.createElement('button'); b.type = 'button'; b.id = 'byReset'; b.textContent = 'RESET VIEW'; b.addEventListener('click', (e) => { e.stopPropagation(); frameCamera(); });
  bar.append(tg, b); document.body.appendChild(bar); }
{ const st = document.createElement('style'); st.textContent = '#lk .lk-lslot{flex:1;display:flex;justify-content:flex-end;align-items:flex-end;padding:0 10px 0 6px;min-width:0}'
    + '#lk .lk-lslot #byTime button{font:700 10px/1 system-ui,sans-serif;letter-spacing:.08em;padding:7px 9px;color:#cfffbf}#lk .lk-lslot #byTime button.sel{color:#071002}'
    + '#byReset.m{position:fixed;z-index:50;padding:0;display:grid;place-items:center;font:700 18px/1 system-ui,sans-serif;letter-spacing:0;background:#0b1222cc;border:1px solid #ffffff22;border-radius:0;color:#cfffbf}'
    + '#byReset[hidden],#byTime[hidden]{display:none!important}html.aoa-ar #byReset,html.aoa-ar #lk .lk-lslot{display:none!important}'
    + '@media (max-width:760px), (orientation:portrait), (pointer:coarse) and (max-aspect-ratio:6/5){#byBar{display:none!important}}';
  document.head.appendChild(st); }
// [2026-11-20] Every Boneyard scene uses the approved Alien House sky + day cycle (RISE / DAY / SET / NIGHT).
function isByCycle() { return !!state.env?.startsWith('boneyard-'); }
function syncTimeUI() { const tg = document.getElementById('byTime'); if (!tg) return; document.getElementById('byBar').classList.toggle('on', isByCycle());
  const cyc = isByCycle();
  for (const x of tg.children) {
    const k = x.dataset.t;
    if (k === 'day' || k === 'sunrise' || k === 'sunset' || k === 'play' || k === 'period') x.hidden = !cyc;
    else if (k === 'evening') x.hidden = cyc;   // cycle uses SET instead of EVENING
    const selT = (cyc && state.time === 'evening') ? 'sunset' : state.time;
    x.classList.toggle('sel', k === selT);
  }
  const play = document.getElementById('byPlay');
  if (play) { play.textContent = ahRig?.playing ? '❚❚' : '▶'; play.title = ahRig?.playing ? 'Pause day cycle' : 'Play day cycle'; }
  const per = document.getElementById('byPeriod');
  if (per) { const sec = ahRig?.period || 120; per.textContent = sec % 60 === 0 ? `${sec / 60}m` : `${sec}s`; }
  placeByBar(); }
// [2026-10-24] #9: on phones the Boneyard controls leave the scene: EVENING / NIGHT goes into the bottom sheet's header (next to
// the panel title), RESET VIEW becomes a ⟲ icon in the SPIN / AR row. Desktop keeps the top-right bar (it never covered the body).
var BY_MQ = matchMedia('(max-width:760px), (orientation:portrait), (pointer:coarse) and (max-aspect-ratio:6/5)');   // same as layouts/common.js PHONE_UI_Q
function placeByBar() {
  const bar = document.getElementById('byBar'), tg = document.getElementById('byTime'), rs = document.getElementById('byReset'); if (!bar || !tg || !rs) return;
  const on = !!state.env?.startsWith('boneyard-'), slot = document.querySelector('#lk .lk-lslot'), ar = document.querySelector('#lk .lk-fsbtn') || document.querySelector('#lk .lk-arbtn');   // [2026-10-31] ⟲ sits after FULL
  if (BY_MQ.matches && slot && ar) {
    if (tg.parentNode !== slot) slot.appendChild(tg);
    if (rs.parentNode !== document.body) document.body.appendChild(rs);
    tg.hidden = rs.hidden = !on; rs.classList.add('m'); rs.textContent = '⟲'; rs.title = rs.ariaLabel = 'Reset view';
    const r = ar.getBoundingClientRect(); Object.assign(rs.style, { left: Math.round(r.right + 6) + 'px', top: Math.round(r.top) + 'px', height: Math.round(r.height || 34) + 'px', width: Math.round(r.height || 34) + 'px' });
  } else {
    if (tg.parentNode !== bar) bar.prepend(tg);
    if (rs.parentNode !== bar) bar.appendChild(rs);
    tg.hidden = rs.hidden = false; rs.classList.remove('m'); rs.textContent = 'RESET VIEW'; rs.removeAttribute('style');
  }
}
BY_MQ.addEventListener?.('change', () => placeByBar());
addEventListener('aoa:update', () => requestAnimationFrame(placeByBar));
function setTime(t) {
  if (t === 'evening' && isByCycle()) t = 'sunset';
  if (isByCycle() && (t === 'sunrise' || t === 'day' || t === 'sunset' || t === 'night')) {
    state.time = t;
    if (ahRig) { ahRig.t = CYCLE_JUMPS[t] ?? 0.5; ahRig.playing = false; applyAhCycle(ahRig.t); }
    syncTimeUI(); history.replaceState(null, '', `?${buildQuery()}`); emit('update');
    return;
  }
  if (t !== 'day' && t !== 'evening' && t !== 'night') t = 'night';
  if (state.time === t) return; state.time = t; syncTimeUI(); if (state.env?.startsWith('boneyard-')) setEnv(state.env);
}
// feet on the ground: ground height under the avatar from a downward ray into the spot GLB; the lowest foot/ball bone
// world Y is matched to it by moving the BACKDROP (the avatar and its skeleton are never offset or scaled)
// Feet on the ground, evaluated EVERY frame from the skinned foot mesh itself (not bone joints, not a one-off
// measurement): the foot/toe vertices are skinned on the CPU, the ground directly under each of the lowest ones is
// raycast into the spot GLB (only meshes near the avatar; cached per 1 cm cell), and the BACKDROP is moved so the
// smallest foot-to-ground gap is 0. The avatar, its skeleton and the glow ring are never offset or scaled.
// a ray hit on one of the dark 360 back faces (see byBackfaces): ignored so framing / ground snap behave exactly as before
function byBackHit(h, dir) { return !!(h.object.material?.userData?.byBack && h.face && _byN.copy(h.face.normal).transformDirection(h.object.matrixWorld).dot(dir) > 0); }
const _byN = new THREE.Vector3(), byRay = new THREE.Raycaster(), byDown = new THREE.Vector3(0, -1, 0); let byGround = null;
function byFootVerts(body) {
  const out = [];
  body.traverse((m) => { if (!m.isSkinnedMesh) return; const sw = m.geometry.attributes.skinWeight, si = m.geometry.attributes.skinIndex, names = m.skeleton.bones.map((x) => x.name);
    for (let i = 0; i < sw.count; i++) { let k0 = 0; for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, k0)) k0 = k;
      if (/^(foot|ball|toe)/i.test(names[si.getComponent(i, k0)] || '')) out.push([m, i]); } });
  return out;
}
function byFeet() {
  if (AR.active) return;
  if (!state.env?.startsWith('boneyard-') || !state.body || !envGroup.children.length) return;
  const root = envGroup.children[0];
  if (!byGround || byGround.root !== root) {
    const c = new THREE.Vector3(stage.position.x, 0, stage.position.z), near = [];
    root.position.y = 0; root.updateMatrixWorld(true);
    const box = new THREE.Box3(c.clone().add(new THREE.Vector3(-1.5, -2, -1.5)), c.clone().add(new THREE.Vector3(1.5, 2, 1.5)));
    root.traverse((o) => { if (!o.isMesh || !o.visible) return; const m = o.material; if (m && m.transparent && m.opacity < 0.5) return;
      if (o.isInstancedMesh || new THREE.Box3().setFromObject(o).intersectsBox(box)) near.push(o); });
    byGround = { root, near, cells: new Map() };
  }
  if (byFeet.body !== state.body.scene) { byFeet.body = state.body.scene; byFeet.verts = byFootVerts(state.body.scene); }
  const verts = byFeet.verts; if (!verts.length) return;
  // The backdrop's height is settled from the pose's WHOLE cycle, never from the live frame: it used to follow the animated
  // feet every frame, so jumps / bounces (Cheering lifts 7 cm, dance clips) moved the entire map with the character.
  // Foot samples are cached per body + pose in the stage's own frame; the ground lookup per place / yaw is cheap.
  const S = byFeetSamples(verts);
  const ry = root.position.y, G = byGround;
  const ground = (x, z) => { const key = Math.round(x * 100) + ',' + Math.round(z * 100); let g = G.cells.get(key);
    if (g === undefined) { byRay.set(new THREE.Vector3(x, 1.0 + ry, z), byDown); byRay.far = 3;
      const hit = byRay.intersectObjects(G.near, false).find((h) => h.object.visible && !byBackHit(h, byDown)); g = hit ? hit.point.y - ry : null; G.cells.set(key, g); }
    return g; };
  const yaw = THREE.MathUtils.degToRad(state.yaw), cy = Math.cos(yaw), sy = Math.sin(yaw), sx = stage.position.x, sz = stage.position.z;
  const pkey = [S.key, root.uuid, sx.toFixed(3), sz.toFixed(3), Math.round(state.yaw)].join('|');   // 1° yaw steps: ≤3 mm at the feet
  if (byFeet.pkey !== pkey || byFeet.G !== G) {
    // lowest contact over the cycle: smallest (foot vertex - ground beneath it) across every sample = the gap to close
    let gap = Infinity;
    for (const pts of S.samples) for (const [x, y, z] of pts) {
      const wx = sx + x * cy + z * sy, wz = sz - x * sy + z * cy, g = ground(wx, wz); if (g !== null) gap = Math.min(gap, y - g); }
    if (!isFinite(gap)) return;
    byFeet.pkey = pkey; byFeet.G = G; byFeet.gap = gap;
  }
  const gap = byFeet.gap;
  root.position.y = gap;
  // Chesp stands on the ground under his own spot too (same cached ground lookup), not on the avatar's plane
  if (state.chesp && chespGroup.children.length) { const w = chespGroup.getWorldPosition(new THREE.Vector3()), g = ground(w.x, w.z);
    if (g !== null) chespGroup.position.y = CHESP.offset[1] - stage.position.y + g + gap; }
  // …and so does Cosmo (its jump lift is on cosmo.scene, so the ground offset stays put)
  if (state.cosmo && cosmoGroup.children.length) { const w = cosmoGroup.getWorldPosition(new THREE.Vector3()), g = ground(w.x, w.z);
    if (g !== null) cosmoGroup.position.y = cosmoSpot()[1] - stage.position.y + g + gap; }
  // …and Nana hovers over the ground under its own spot (the glow sits on that ground)
  // (highest ground in a small ring under Nana: a single ray can drop through a gap between deck planks)
  if (state.nana && nanaGroup.children.length) { const w = nanaGroup.getWorldPosition(new THREE.Vector3());
    let g = null; for (const [dx, dz] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) { const v = ground(w.x + dx, w.z + dz); if (v !== null && (g === null || v > g)) g = v; }
    if (g !== null) nanaGroup.position.y = nanaSpot()[1] - stage.position.y + g + gap; }
  // …and Lil Mutant (its slime puddle sits on that ground)
  if (state.mutant && mutantGroup.children.length) { const w = mutantGroup.getWorldPosition(new THREE.Vector3()), g = ground(w.x, w.z);
    if (g !== null) mutantGroup.position.y = mutantSpot()[1] - stage.position.y + g + gap; }
  // …and the BAKC dog (its paws on the ground under its own spot)
  if (state.bakc != null && bakcGroup.children.length) { const w = bakcGroup.getWorldPosition(new THREE.Vector3()), g = ground(w.x, w.z);
    if (g !== null) bakcGroup.position.y = bakcSpot()[1] - stage.position.y + g + gap; }
  // …and the Voids fren
  if (state.voids && voidsGroup.children.length) { const w = voidsGroup.getWorldPosition(new THREE.Vector3()), g = ground(w.x, w.z);
    if (g !== null) voidsGroup.position.y = VOIDS.offset[1] - stage.position.y + g + gap; }
  window.__byFeet = { ground: -gap, samples: S.samples.length, verts: verts.length };
}
// lowest foot vertices (stage frame: x/z relative to the stage spot, un-yawed; world y) at evenly spaced times over the
// current pose / dance cycle; static poses take one sample. Restores the live pose afterwards.
function byFeetSamples(verts) {
  const pose = POSES.find((p) => p.id === state.pose);
  const clip = mixer ? activeAction?.getClip() : null;
  const key = [state.body.scene.uuid, state.pose, clip ? clip.uuid : '', state.chesp ? 1 : 0, state.cosmo ? 1 : 0, state.nana ? 1 : 0, state.nana ? nanaSpot().join(',') : '', state.mutant ? mutantSpot().join(',') + ':' + itSide : ''].join('|');
  const cache = byFeetSamples.cache || (byFeetSamples.cache = new Map());
  if (cache.has(key)) return cache.get(key);
  const v = new THREE.Vector3(), inv = new THREE.Matrix4(), base = new THREE.Object3D();
  const sampleNow = () => {
    stage.updateMatrixWorld(true);
    // stage base frame = the stage spot + yaw at y 0 (the pose's own lift stays in the sampled heights)
    base.position.set(stage.position.x, 0, stage.position.z); base.rotation.set(0, stage.rotation.y, 0); base.updateMatrixWorld(true); inv.copy(base.matrixWorld).invert();
    const pts = [];
    for (const [m, i] of verts) { if (!m.visible) continue; v.fromBufferAttribute(m.geometry.attributes.position, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld);
      const y = v.y; v.applyMatrix4(inv); pts.push([v.x, y, v.z]); }
    pts.sort((p, q) => p[1] - q[1]); return pts.slice(0, 12);
  };
  const samples = [];
  const d = clip ? clip.duration : pose?.animated ? 4.8 : 0;
  if (!d) samples.push(sampleNow());
  else {
    const prevT = timeOverride, mt = mixer?.time ?? 0, n = clip ? Math.min(72, Math.max(16, Math.ceil(d / 0.08))) : 60;
    try { for (let i = 0; i < n; i++) { timeOverride = (d * i) / n; updatePose(0); samples.push(sampleNow()); } }
    finally { timeOverride = prevT; if (mixer) mixer.setTime(mt); updatePose(0); }
  }
  const S = { key, samples }; cache.set(key, S); if (cache.size > 40) cache.delete(cache.keys().next().value);
  return S;
}
// keep the avatar centred in the free area the layout leaves around its panels:
// shift the projection centre instead of moving the camera, so orbiting stays centred.
function applyViewOffset() {
  if (exportCam) return;                       // a video export owns the camera (centred, no UI insets) until it ends
  const noui = document.body.classList.contains('noui');
  const W = vw(), H = vh();
  if (noui) { camera.clearViewOffset(); return; }
  if (layoutInsets) {                          // alternative layouts: centre the avatar in the free rect inside the host
    let I = typeof layoutInsets === 'function' ? layoutInsets(W, H) : layoutInsets;
    if (mudOn()) I = mudInsets(I);               // Mudwater: also clear the profile header / SPIN row (heads, throws, beams, slap card)
    // mobile Boneyard: keep the avatar above the EVENING/NIGHT · RESET VIEW row that sits on the sheet's top edge
    if (BY_MQ.matches && document.querySelector('#lk .lk-wmpill.show')) I = { ...I, bottom: I.bottom + 46 };   // [2026-10-24] the Boneyard bar left the scene (#9); only the watermark pill still sits there
    const fw = W - I.left - I.right, fh = H - I.top - I.bottom;
    camera.zoom = Math.min(I.maxZoom ?? 1, Math.max(0.3, Math.min(fh / H, (fw / W) / Math.max(frameW, 0.05)) * (I.fill ?? 1.02))) * byZoomK;
    let dx = Math.round(W / 2 - (I.left + fw / 2)), dy = Math.round(H / 2 - (I.top + fh / 2));
    if (byChest && byShiftM) { const D = Math.max(0.3, camera.position.distanceTo(controls.target)); dy += Math.round(byShiftM * H * camera.zoom / (2 * D * Math.tan(camera.fov * Math.PI / 360))); }
    camera.setViewOffset(W, H, dx, dy, W, H);
    camera.updateProjectionMatrix(); return;
  }
  camera.clearViewOffset(); camera.zoom = 1; camera.updateProjectionMatrix();   // before the layout has attached
}
function applyFixedCamera(cam) {
  camera.fov = cam.fov; camera.aspect = vw() / vh(); camera.updateProjectionMatrix();
  camera.position.fromArray(cam.position); controls.target.fromArray(cam.target);
  camera.clearViewOffset(); camera.zoom = 1; camera.updateProjectionMatrix();
  controls.enableRotate = false; // the plate is 2D: orbiting would break the composite; drag turns the avatar instead
  controls.update();
}

// precise bounds of the posed (skinned) meshes; Box3 uses SkinnedMesh.getVertexPosition in r160
function skinnedBox(objs) {
  const box = new THREE.Box3();
  for (const root of objs) { if (!root.visible) continue; root.updateMatrixWorld(true); root.traverse((m) => { if (m.isMesh && m.visible) box.expandByObject(m, true); }); }
  return box;
}

// ───────────────────────── poses / clips ─────────────────────────
function collectClips() {
  state.clips = state.clips.filter((c) => c.source === 'yuga');
  const add = (anims, src) => anims.forEach((clip, i) => state.clips.push({ id: `clip-${src}-${i}`, name: `Clip: ${clip.name || i}`, clip, source: src }));
  if (state.body) add(state.body.animations, 'body');
  for (const [slot, p] of state.parts) add(p.animations || [], slot);
}
let yugaIdlePromise = null;
async function ensureYugaIdle() {
  if (!yugaIdlePromise) yugaIdlePromise = gltfLoader.loadAsync(YUGA_IDLE).then((g) => {
    const clip = g.animations[0];
    // rotation-only bind; root/pelvis translation/scale tracks are dropped
    clip.tracks = clip.tracks.filter((t) => t.name.endsWith('.quaternion') && !t.name.startsWith('root.'));
    return clip;
  });
  return yugaIdlePromise;
}
// ── Chesp companion (holders-only Epic cards in the Poses tab). Lives in `stage` so it turns with the avatar and is in
// every snap / recording / export, stands on the ground to the avatar's side at natural scale, and has its own mixer,
// so the alien keeps its own pose. Idle = Yuga idle (rotation tracks only, as ensureYugaIdle); 'chesp-flip' = backflip
// (all rotation tracks + pelvis.position), then one idle cycle, repeated.
const CHESP = { url: GLB_URL('minichespie.glb'), flip: './assets/anim/chesp_backflip.glb', offset: [0.85, 0, 0.05], blend: 0.25 };
const chespGroup = new THREE.Group(); chespGroup.name = 'chesp'; chespGroup.position.fromArray(CHESP.offset); stage.add(chespGroup);
let chesp = null, chespPromise = null, chespTime = 0;
function ensureChesp() {
  if (!chespPromise) chespPromise = Promise.all([gltfLoader.loadAsync(CHESP.url), gltfLoader.loadAsync(CHESP.flip), ensureYugaIdle()]).then(([g, f, idleClip]) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const flipClip = f.animations[0].clone();
    flipClip.tracks = flipClip.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name === 'pelvis.position');
    const mx = new THREE.AnimationMixer(g.scene), idle = mx.clipAction(idleClip), flip = mx.clipAction(flipClip);
    for (const a of [idle, flip]) { a.play(); a.paused = true; }
    return { scene: g.scene, mixer: mx, idle, flip, Di: idleClip.duration, Df: flipClip.duration };
  }).catch((e) => { chespPromise = null; throw e; });
  return chespPromise;
}
// evaluate Chesp at time t in the current mode (deterministic, so exports/recordings sample it like the avatar)
function chespAt(t) {
  const c = chesp; if (!c || !state.chesp) return;
  let wf = 0, tf = 0, ti = t % c.Di;
  if (state.chesp === 'chesp-flip') {
    const p = t % (c.Df + c.Di), B = CHESP.blend;
    if (p < c.Df) { tf = p; wf = p > c.Df - B ? (c.Df - p) / B : 1; ti = 0; }
    else { tf = c.Df; ti = p - c.Df; wf = p > c.Df + c.Di - B ? 1 - (c.Df + c.Di - p) / B : 0; if (wf > 0) { tf = 0; ti = p - c.Df; } }
  }
  c.flip.time = tf; c.flip.setEffectiveWeight(wf); c.idle.time = ti; c.idle.setEffectiveWeight(1 - wf);
  c.mixer.update(0);
}
async function setChesp(id) {
  state.chesp = id || null;
  if (!state.chesp) { if (chesp) chespGroup.remove(chesp.scene); emit('update'); return; }
  showLoading('Loading Chesp');
  try { chesp = await ensureChesp(); if (state.chesp) { chespGroup.add(chesp.scene); chespTime = 0; chespAt(0); } }
  catch (e) { console.warn('[aoa] Chesp failed', e); toast('Chesp failed to load'); state.chesp = null; }
  hideLoading(); emit('update');
}
// ── Cosmo companion (Mars Cats Voyage; Alien Frens tab, MCV-holders gate). Same companion pattern as Chesp: lives in
// `stage` (turns with the avatar, in every snap / recording / export / AR), stands on the ground at natural scale on the
// avatar's right (screen side away from the LINKS column): on Chesp's spot when alone, one step further out (`pair`) when
// Chesp is out too. Cosmo's GLB has a skinned UE-mannequin rig but no clips, so it gets its own Poser and is
// posed procedurally every frame: 'cosmo-cheer' (Supernova Cheer, js/cosmo_moves.js) is its only move: one card, no
// separate idle, like Prime8 Nana / Lil Mutant (any truthy state.cosmo plays the cheer).
// Served from the deploy (assets/anim), like chesp_backflip.glb; not from the bucket.
const COSMO = { url: './assets/anim/cosmo_mcv.glb', offset: [0.85, 0, 0.05], pair: [1.62, 0, -0.2] };
const cosmoSpot = () => (state.chesp ? COSMO.pair : COSMO.offset);
const cosmoGroup = new THREE.Group(); cosmoGroup.name = 'cosmo'; cosmoGroup.position.fromArray(COSMO.offset); stage.add(cosmoGroup);
let cosmo = null, cosmoPromise = null, cosmoTime = 0;
function starTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(32, 2); x.lineTo(36, 28); x.lineTo(62, 32); x.lineTo(36, 36); x.lineTo(32, 62); x.lineTo(28, 36); x.lineTo(2, 32); x.lineTo(28, 28); x.closePath(); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Alien Frens rig (Cosmo, Nana: skinned UE-mannequin GLBs without clips): bones, rest pose and an own Poser in the fren's
// frame, turned to face the same way as the avatar (frame from its own rig: left = upperarm_r → upperarm_l)
function frenRig(root, group) {
  const bones = collectBones(root);
  if (state.coll === 'botb') { root.traverse((o) => { if (o.isBone && o.userData.proxy) bones[o.name] ||= o; }); addMiddleFingerProxies(bones); }   // [2026-12-18] BOTB: Fusion Dance twin = clone of the bear (keeps the proxy middle fingers)
  let poser;
  withDetached(() => {
    const savedQ = stage.quaternion.clone(); stage.quaternion.identity(); stage.updateMatrixWorld(true);
    const fr = () => { root.updateMatrixWorld(true); const pl = new THREE.Vector3().setFromMatrixPosition(bones.upperarm_l.matrixWorld), pr = new THREE.Vector3().setFromMatrixPosition(bones.upperarm_r.matrixWorld);
      const left = pl.sub(pr).setY(0).normalize(); return { left, up: new THREE.Vector3(0, 1, 0), fwd: new THREE.Vector3().crossVectors(left, new THREE.Vector3(0, 1, 0)).normalize() }; };
    group.add(root);
    const want = state.body?.basis.fwd || new THREE.Vector3(0, 0, 1), f0 = fr().fwd;
    root.rotation.y = Math.atan2(want.x, want.z) - Math.atan2(f0.x, f0.z);
    poser = new Poser(bones, fr()); poser.computeHinges();
    group.remove(root);
    stage.quaternion.copy(savedQ); stage.updateMatrixWorld(true);
  });
  const rest = {}; for (const [k, b] of Object.entries(bones)) rest[k] = { q: b.quaternion.clone(), p: b.position.clone() };
  return { bones, poser, rest };
}
function frenReset(c) { for (const [k, r] of Object.entries(c.rest)) { c.bones[k].quaternion.copy(r.q); c.bones[k].position.copy(r.p); } }
function ensureCosmo() {
  if (!cosmoPromise) cosmoPromise = gltfLoader.loadAsync(COSMO.url).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const { bones, poser, rest } = frenRig(g.scene, cosmoGroup);
    // supernova star burst (cheer apex): a ring of additive sparkles in Cosmo's frame
    const tex = starTexture(), stars = new THREE.Group(); stars.name = 'cosmo-stars'; stars.visible = false;
    const COLS = [0xfff3b0, 0x9fe8ff, 0xd9b8ff, 0xffffff];
    for (let i = 0; i < 14; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: COLS[i % 4], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      m.userData.a = (i / 14) * Math.PI * 2 + (i % 2) * 0.2; m.userData.r = 0.75 + 0.35 * ((i * 7) % 5) / 4; m.userData.s = 0.07 + 0.05 * ((i * 3) % 4) / 3; stars.add(m); }
    return { scene: g.scene, bones, rest, poser, stars };
  }).catch((e) => { cosmoPromise = null; throw e; });
  return cosmoPromise;
}
// evaluate Cosmo at time t in the current mode (deterministic, so exports / recordings sample it like the avatar)
function cosmoAt(t) {
  const c = cosmo; if (!c || !state.cosmo) return;
  for (const [k, r] of Object.entries(c.rest)) { c.bones[k].quaternion.copy(r.q); c.bones[k].position.copy(r.p); }
  const P = c.poser; P.lift = 0; P.stageQ.copy(stage.quaternion);
  c.scene.position.y = 0; cosmoGroup.updateMatrixWorld(true);
  cosmoCheer(P, t);
  P.finalize();
  c.scene.position.y = P.lift;
  const st = cosmoStars(t);
  c.stars.visible = st.a > 0.01;
  if (c.stars.visible) {
    const h = 1.05 + P.lift;                         // chest height (m), Cosmo frame
    for (const m of c.stars.children) { const r = 0.12 + m.userData.r * 0.62 * st.e, a = m.userData.a + st.e * 0.6;
      m.position.set(Math.cos(a) * r, h + Math.sin(a) * r * 0.9, 0.12); m.scale.setScalar(m.userData.s * (0.6 + 0.8 * st.e)); m.material.opacity = st.a; }
  }
}
async function setCosmo(id) {
  state.cosmo = id ? 'cosmo-cheer' : null;   // old 'cosmo' (idle) id → the cheer
  if (!state.cosmo) { if (cosmo) { cosmoGroup.remove(cosmo.scene); cosmoGroup.remove(cosmo.stars); } emit('update'); return; }
  showLoading('Loading Cosmo');
  try { cosmo = await ensureCosmo(); if (state.cosmo) { cosmoGroup.add(cosmo.scene); cosmoGroup.add(cosmo.stars); cosmoTime = 0; cosmoAt(0); } }
  catch (e) { console.warn('[aoa] Cosmo failed', e); toast('Cosmo failed to load'); state.cosmo = null; }
  hideLoading(); emit('update');
}
// ── Prime8 Nana (Prime8s; Alien Frens tab, own Prime8s gate). Same companion pattern, but Nana FLOATS: hovers on the
// avatar's right with a slow bob, drift and tilt, limbs dangling with a lagged sway (js/cosmo_moves.js nanaFloat), over a
// soft glow on the ground that shrinks / brightens as Nana dips. While Nana is out the alien powers up: its pose switches
// to 'Ki Charge' (back to the previous pose when Nana is dismissed, unless the pose was changed meanwhile).
// Loaded from Prime8's public S3 (CORS *; byte-identical to the old assets/anim/prime8_nana.glb, md5 279a2900…); load errors → toast. Nana is a smaller buddy (0.78x). The GLB's metalness factor is 1.6 (out of glTF range, reads as chrome fur): tamed to 0.45.
const NANA = { url: 'https://prime8s.s3.us-east-2.amazonaws.com/GLB/NanaGOLD.glb', offset: [1.1, 0, -0.3], pair: [1.62, 0, -0.2], trio: [1.22, 0, -0.85], scale: 0.78, pose: 'ki-float' };   // v5: summoning Nana → both stand, lift off together, ki auras ignite
// [2026-10-25] solo spot 0.8 → 1.1 (a bit more room: the two auras no longer run into each other). On the alien's right like Cosmo (the left side runs off-screen with the panel open): first free spot after Chesp / Cosmo
const nanaSpot = () => { const n = (state.chesp ? 1 : 0) + (state.cosmo ? 1 : 0); return n === 0 ? NANA.offset : n === 1 ? NANA.pair : NANA.trio; };
const nanaGroup = new THREE.Group(); nanaGroup.name = 'nana'; nanaGroup.position.fromArray(NANA.offset); nanaGroup.scale.setScalar(NANA.scale); stage.add(nanaGroup);
let nana = null, nanaPromise = null, nanaTime = 0, nanaPrevPose = null;
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,236,150,0.9)'); g.addColorStop(0.35, 'rgba(255,214,90,0.35)'); g.addColorStop(1, 'rgba(255,200,60,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function ensureNana() {
  if (!nanaPromise) nanaPromise = gltfLoader.loadAsync(NANA.url).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; for (const m of [].concat(o.material)) if (m && m.metalness > 0.45) m.metalness = 0.45; } });
    const rig = frenRig(g.scene, nanaGroup);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.01; glow.name = 'nana-glow'; glow.renderOrder = 2;
    return { scene: g.scene, ...rig, glow };
  }).catch((e) => { nanaPromise = null; throw e; });
  return nanaPromise;
}
function nanaAt(t) {
  const c = nana; if (!c || !state.nana) return;
  frenReset(c);
  const P = c.poser; P.lift = 0; P.stageQ.copy(stage.quaternion); c.scene.position.set(0, 0, 0); c.scene.rotation.set(0, c.yaw0, 0); nanaGroup.updateMatrixWorld(true);
  // v5 (alien in 'ki-float'): Nana STANDS on the deck first, then lifts off with the alien (same pose clock) into its
  // usual float; the stand → float limb change is a per-bone slerp so the take-off is smooth. Otherwise unchanged.
  const kf = state.pose === 'ki-float' ? kfState(timeOverride ?? poseTime) : null;
  if (kf) t = Math.max(0, (timeOverride ?? poseTime) - KF_STAND);   // float clock starts at take-off (bob in sync with the alien)
  let A = null;
  if (kf && kf.r < 1) { restArms(P); P.leg('l', [0.08, -1, 0.02], [0.05, -1, -0.02]); P.leg('r', [0.08, -1, 0.02], [0.05, -1, -0.02]);
    A = {}; for (const [k, b] of Object.entries(c.bones)) A[k] = b.quaternion.clone(); frenReset(c); }
  const f = nanaFloat(P, t);
  if (A) for (const [k, b] of Object.entries(c.bones)) b.quaternion.slerpQuaternions(A[k], b.quaternion.clone(), kf.r);
  P.finalize();
  if (kf) { const r = kf.r; f.y *= r; f.x *= r; f.z *= r; f.pitch *= r; f.roll *= r; f.yaw *= r; }
  c.scene.position.set(f.x, f.y, f.z); c.scene.rotation.x = f.pitch; c.scene.rotation.z = f.roll; c.scene.rotation.y = c.yaw0 + f.yaw;
  const k = (0.58 - f.y) / 0.16;                      // 0 high … 1 low
  c.glow.position.set(f.x, 0.025, f.z); c.glow.scale.setScalar(0.62 + 0.18 * k); c.glow.material.opacity = 0.5 + 0.4 * k;
}
// Ki Charge aura v3/v4 (after the user's refs/goku_ref.gif + back_ref.mp4: "the ki is transparent and bigger and pointy"): a SEE-THROUGH,
// layered flame envelope ~1.8x the body width rising to ~1.5x the body height, made of sharp, thin, tapered gold→orange
// spikes that lick upward continuously along an egg-shaped contour (leaning outward), a few tall faint crown spikes over
// the head, a hollow (rim-lit, see-through centre) flame shell, a faint warm core (no white-out), thin rising streaks,
// ground glow + shock ring, and rising embers. Sprites + 2 ground planes only (additive, no depth write, no
// postprocessing) → cheap, and it lives in `stage` so AR and recordings get it too. Driven by kiState(poseTime):
// I = intensity (ramps in during the wind-up), b = burst envelope (every KI_LOOP / 2 s): the spikes flare ~1.6x on each.
// Everything is loop-harmonic → seamless with the pose loop.
// v4: the aura is built per wearer: the ALIEN wears a WHITE / pale blue-white one (kiAura, in `stage`), Prime8 Nana a GOLDEN
// one (nanaKiG, in nanaGroup so it follows the float and hides with Nana). Both are driven by the same pose time → the
// bursts are in sync. Shells are wider (bright rim, see-through interior, like the back-view ref) and low-opacity flame
// tongues lick up IN FRONT of the body so the fire wraps the wearer instead of being a backdrop.
const kiAura = new THREE.Group(); kiAura.name = 'ki-aura'; kiAura.visible = false; stage.add(kiAura);
let KA = null, NKA = null; const nanaKiG = new THREE.Group(); nanaKiG.name = 'nana-ki'; nanaKiG.visible = false; nanaGroup.add(nanaKiG);
const nanaKiBB = new THREE.Group(); nanaKiBB.name = 'nana-ki-bb'; nanaKiG.add(nanaKiBB);   // [2026-10-25] camera-facing sprite layer
const KIT = {};
function kiCanvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function kiTextures(white) {
  if (KIT[white]) return KIT[white];
  const C = (r, g, b, a) => (white ? `rgba(${Math.round(215 + r * 0.157)},${Math.round(225 + g * 0.118)},255,${a})` : `rgba(${r},${g},${b},${a})`);   // gold → pale blue-white
  const spikeG = (x, h, a = 1) => { const g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, C(255, 214, 96, 0.0)); g.addColorStop(0.08, C(255, 222, 110, 0.85 * a));
    g.addColorStop(0.45, C(255, 178, 48, 0.6 * a)); g.addColorStop(0.85, C(255, 128, 24, 0.32 * a)); g.addColorStop(1, C(255, 110, 20, 0)); return g; };
  const spike = kiCanvas(64, 512, (x, w, h) => {              // one tall, thin, tapered spike: wide-ish base, needle-sharp tip, slight S-curve
    x.filter = 'blur(0.8px)'; x.fillStyle = spikeG(x, h); x.beginPath(); x.moveTo(w * 0.12, h);
    x.quadraticCurveTo(w * 0.22, h * 0.45, w * 0.52, h * 0.01); x.quadraticCurveTo(w * 0.62, h * 0.5, w * 0.88, h); x.closePath(); x.fill();
    x.globalCompositeOperation = 'lighter'; x.fillStyle = spikeG(x, h, 0.5); x.beginPath(); x.moveTo(w * 0.38, h); x.quadraticCurveTo(w * 0.44, h * 0.5, w * 0.52, h * 0.12); x.quadraticCurveTo(w * 0.55, h * 0.5, w * 0.62, h); x.closePath(); x.fill(); });
  const crown = kiCanvas(128, 512, (x, w, h) => {             // cluster of 3 spikes from one base (ragged, DBZ-style flame tongue)
    x.filter = 'blur(0.8px)'; x.fillStyle = spikeG(x, h); x.beginPath(); x.moveTo(w * 0.08, h);
    x.quadraticCurveTo(w * 0.16, h * 0.55, w * 0.2, h * 0.36); x.lineTo(w * 0.32, h * 0.5); x.quadraticCurveTo(w * 0.4, h * 0.25, w * 0.5, h * 0.01);
    x.lineTo(w * 0.6, h * 0.42); x.quadraticCurveTo(w * 0.72, h * 0.3, w * 0.8, h * 0.22); x.quadraticCurveTo(w * 0.82, h * 0.6, w * 0.92, h); x.closePath(); x.fill(); });
  const shellT = (hollow) => kiCanvas(256, 384, (x, w, h) => {  // egg of flame with a spiky top edge: bright rim, see-through centre (hollow = how much the centre is cut)
    x.filter = 'blur(1px)'; const g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, C(255, 214, 100, 0.9)); g.addColorStop(0.5, C(255, 176, 50, 0.6)); g.addColorStop(1, C(255, 120, 24, 0));
    x.fillStyle = g; x.beginPath(); x.moveTo(w * 0.5, h * 0.98);
    x.bezierCurveTo(w * 0.04, h * 0.98, w * 0.0, h * 0.62, w * 0.1, h * 0.42);
    const N = 13; for (let i = 0; i <= N; i++) { const u = i / N, xx = w * (0.1 + 0.8 * u), base = h * (0.42 - 0.16 * Math.sin(Math.PI * u)); x.lineTo(xx, base);
      if (i < N) { const xm = w * (0.1 + 0.8 * (u + 0.5 / N)); x.lineTo(xm, base - h * (0.08 + 0.3 * Math.pow(Math.sin(Math.PI * (u + 0.5 / N)), 2)) * (i % 2 ? 0.7 : 1.15)); } }
    x.bezierCurveTo(w * 1.0, h * 0.62, w * 0.96, h * 0.98, w * 0.5, h * 0.98); x.closePath(); x.fill();
    x.globalCompositeOperation = 'destination-out'; x.filter = 'blur(10px)'; const r = x.createRadialGradient(w * 0.5, h * 0.66, 0, w * 0.5, h * 0.66, w * 0.42);
    r.addColorStop(0, `rgba(0,0,0,${0.95 * hollow})`); r.addColorStop(0.7, `rgba(0,0,0,${0.75 * hollow})`); r.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = r; x.fillRect(0, 0, w, h); });
  const shell = shellT(1), veil = shellT(0.35);
  const streak = kiCanvas(32, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, C(255, 240, 200, 0)); g.addColorStop(0.2, C(255, 236, 170, 0.9)); g.addColorStop(1, C(255, 190, 70, 0));
    x.filter = 'blur(1px)'; x.fillStyle = g; x.beginPath(); x.moveTo(w * 0.5, 0); x.lineTo(w * 0.62, h); x.lineTo(w * 0.38, h); x.closePath(); x.fill(); });
  const core = kiCanvas(128, 128, (x, w) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, C(255, 226, 140, 0.7)); g.addColorStop(0.5, C(255, 190, 70, 0.25)); g.addColorStop(1, C(255, 160, 40, 0)); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  const ring = kiCanvas(128, 128, (x, w) => { const g = x.createRadialGradient(64, 64, 30, 64, 64, 64); g.addColorStop(0, C(255, 220, 140, 0)); g.addColorStop(0.75, C(255, 214, 120, 0.8)); g.addColorStop(1, C(255, 180, 60, 0)); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  const dot = white ? kiCanvas(64, 64, (x, w) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, C(255, 236, 150, 0.9)); g.addColorStop(0.35, C(255, 214, 90, 0.35)); g.addColorStop(1, C(255, 200, 60, 0)); x.fillStyle = g; x.fillRect(0, 0, w, w); }) : glowTexture();
  // [2026-10-25] small DBZ-style lightning bolts (3 jagged variants) that flicker inside the aura
  const bolts = [0, 1, 2].map((v) => kiCanvas(64, 128, (x, w, h) => { let sd = 7 + v * 13; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const pts = [[w * 0.5, 2]]; for (let i = 1; i <= 6; i++) pts.push([w * (0.5 + (rnd() - 0.5) * 0.7), (h - 4) * i / 6]);
    const path = () => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); };
    x.lineCap = x.lineJoin = 'round'; x.filter = 'blur(2px)'; x.strokeStyle = C(255, 200, 80, 0.8); x.lineWidth = 7; path(); x.stroke();
    x.filter = 'none'; x.strokeStyle = white ? 'rgba(245,250,255,1)' : 'rgba(255,248,210,1)'; x.lineWidth = 2.2; path(); x.stroke();
    const [bx, by] = pts[3]; x.lineWidth = 1.4; x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + (v - 1 || 1) * w * 0.28, by + h * 0.12); x.stroke(); }));
  return (KIT[white] = { spike, crown, shell, veil, streak, core, ring, dot, bolts });
}
function kiBuild(G, white) {
  const T = kiTextures(white), add = (o) => { G.add(o); return o; }, WC = [0xffffff, 0xe6efff, 0xd6e4ff]; let wn = 0;
  const spr = (map, color = 0xffffff, order = 3, base = false) => { if (white) color = WC[wn++ % 3]; const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    if (base) m.center.set(0.5, 0); m.renderOrder = order; return add(m); };                       // base-anchored: rotates around its root
  const plane = (map) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; return add(m); };
  const k = { core: spr(T.core, 0xffd890, 1), shells: [spr(T.shell, 0xffd27a, 1, true), spr(T.shell, 0xffb84a, 1, true), spr(T.veil, 0xffe0a0, 5, true)],
    ground: plane(T.core), ring: plane(T.ring), spikes: [], wraps: [], crowns: [], streaks: [], sparks: [] };
  const SC = [0xffd060, 0xffb840, 0xffe08a, 0xffa030];
  for (let i = 0; i < 44; i++) k.spikes.push(spr(i % 3 ? T.spike : T.crown, SC[i % 4], 2, true));
  for (let i = 0; i < 18; i++) k.wraps.push(spr(i % 3 ? T.spike : T.crown, SC[(i + 1) % 4], 5, true));   // in FRONT of the body
  for (let i = 0; i < 7; i++) k.crowns.push(spr(T.spike, i % 2 ? 0xff9a2a : 0xffc050, 1, true));
  for (let i = 0; i < 10; i++) k.streaks.push(spr(T.streak, i % 3 ? 0xffe6a8 : 0xfff2d0, 4));
  for (let i = 0; i < 26; i++) k.sparks.push(spr(T.dot, i % 3 ? 0xffc050 : 0xffe6a0, 4));
  k.bolts = []; for (let i = 0; i < 5; i++) { const m = spr(T.bolts[i % 3], white ? 0xd8e8ff : 0xffe070, 6); m.material.color.set(white ? 0xd8e8ff : 0xffe070); k.bolts.push(m); }   // [2026-10-25]
  return k;
}
// v5: 'ki-float' (the alien's default while Nana is out) also wears the auras: they ignite from the ground as both lift off
// and grow upward (inner-group y scale), then flicker with soft pulses (kfState). 'ki-charge' is unchanged.
// [2026-10-25] both auras are on whenever Prime8 Nana is out, whatever pose / dance plays (outside 'ki-float' they burn
// steadily: the ki-float hover loop, fully lit). The alien now also wears the full 360° 3D ki shell (fdBuildAura, like
// Nana's, in its own white / pale blue-white), and each wearer's sprite flames sit in a layer that turns to face the camera.
const KI_SOLO = 'ki-charge';                                          // [2026-10-27] solo Ki-Charge emote: the alien's Ki Float, no Nana
const isKiGmId = (id) => id === KI_SOLO || id === 'gm-sip' || id === 'gm-sleepy';
// [2026-11-13] exception to "every selection fully resets FX": Ki-Charge aura carries across both GM emotes (either
// order) for everyone. Re-tapping the active Ki-Charge / GM card toggles the aura off; any other pose still resets it.
let kiCarry = false, kiCarryT = 0, kiLit = false;
const fdBaycReveal = () => (state.coll === 'bayc' || state.coll === 'botb') && state.pose === 'fusion-dance' && (timeOverride ?? poseTime) >= 5.05;
const kiFloatPose = () => state.pose === 'ki-float' || state.pose === KI_SOLO || fdBaycReveal()
  || (kiCarry && isKiGmId(state.pose) && kiCarryT < KF_STAND + KF_RISE);   // GM carry: rise-from-0 after Record, then hover
const kiOn = () => !!state.body && (fdBaycReveal() || (!!state.nana && !!nana && nana.scene.parent === nanaGroup) || (kiCarry && isKiGmId(state.pose)));
const kiAuraIn = new THREE.Group(); kiAuraIn.name = 'ki-aura-in'; kiAura.add(kiAuraIn);
const kiAuraBB = new THREE.Group(); kiAuraBB.name = 'ki-aura-bb'; kiAuraIn.add(kiAuraBB);
const kiSt = (t) => { if (!kiFloatPose()) { const k = kfState(Math.max(0, t) + KF_STAND + KF_RISE); return { st: k, W: 0, L: KF_LOOP, gy: 1 }; }
  const k = kfState(t); return { st: k, W: KF_STAND, L: KF_LOOP, gy: 0.25 + 0.75 * k.r }; };
// turn a sprite layer to face the camera around Y; returns e = 0 side-on … 1 top-down
const _kv = new THREE.Vector3();
function kiFace(g, cy) {
  g.rotation.y = 0; g.parent.updateMatrixWorld(true); _kv.copy(camera.position); g.parent.worldToLocal(_kv);
  g.rotation.y = Math.atan2(_kv.x, _kv.z);
  return THREE.MathUtils.smoothstep(Math.atan2(_kv.y - cy, Math.hypot(_kv.x, _kv.z)) * 180 / Math.PI, 35, 70);
}
function kiFade(KA, e) {   // toward a top view the flat front/back billboards (core, shells, tongues, crown, streaks) fade; spikes ring + 3D shell stay
  if (e <= 0) return; const k = 1 - e; for (const m of [KA.core, ...KA.shells, ...KA.wraps, ...KA.crowns, ...KA.streaks]) m.material.opacity *= k;
}
let ASH = null;
const ALIEN_KI = new THREE.Color(0.80, 0.90, 1.0), ALIEN_SPARK = new THREE.Color(0.92, 0.96, 1.0);
// [2026-10-25] the alien's aura takes a SOFT tint of his skin colour, keyed by the body GLB file (= the metadata 'skin'
// trait + the 1/1 showcase skins). x (dark slate), graY and light gray keep the original white aura exactly (no entry).
// Nana's gold aura is untouched. Tints are pastel so they read next to her gold without clashing.
const KI_SKIN_TINT = { 'aqua.glb': 0x72e6ff, 'red.glb': 0xff7468, 'hulk.glb': 0xa8ff62, 'blue.glb': 0x7898ff, 'green.glb': 0x62ff96,
  'titanium.glb': 0xb4cce4, 'au.glb': 0xffdc78, 'teal.glb': 0x4ff0d2, 'galaxyandeyes.glb': 0xb08aff, 'lavaandeyes.glb': 0xff8a3a };
const KI_TINTS = {};
function kiTintFor(file) {
  const k = String(file || '').toLowerCase(), hex = KI_SKIN_TINT[k]; if (hex === undefined) return null;
  if (!KI_TINTS[k]) { const c = new THREE.Color(hex); KI_TINTS[k] = { key: k, sprite: new THREE.Color(1, 1, 1).lerp(c, 0.7), ki: c.clone(), spark: new THREE.Color(1, 1, 1).lerp(c, 0.45) }; }
  return KI_TINTS[k];
}
function kiTintSprites(KA, tint) {   // multiplies every sprite's built colour (kept in userData.c0) → null restores it exactly
  const key = tint ? tint.key : ''; if (KA.tintKey === key) return; KA.tintKey = key;
  for (const m of [KA.core, ...KA.shells, ...KA.spikes, ...KA.wraps, ...KA.crowns, ...KA.streaks, ...KA.sparks, ...(KA.bolts || []), KA.ground, KA.ring]) {
    const c = m.material.color; m.userData.c0 ||= c.clone(); c.copy(m.userData.c0); if (tint) c.multiply(tint.sprite); }
}
function kiAuraClock() {
  const t = timeOverride ?? poseTime;
  if (fdBaycReveal()) return Math.max(0, t - FD_BAYC_KI_SHIFT);           // same clock as kiFloat; hover is on as the flash fades
  // Ki-Charge itself follows poseTime (Record zeroes it and the body, aura, and SFX all restart).
  // On GM carry, follow kiCarryT: rise from 0 after a Record restart, then hold the hover loop.
  if (kiCarry && isKiGmId(state.pose) && state.pose !== KI_SOLO) {
    if (kiCarryT < KF_STAND + KF_RISE) return Math.max(0, kiCarryT);
    return Math.max(kiCarryT, KF_STAND + KF_RISE);
  }
  return t;
}
function kiAuraAt(t, opts) {                                          // the alien's WHITE aura
  // BAYC fusion reveal: fusionAt re-poses the body as Ki-Charge, then calls us with afterFusion
  if (fdBaycReveal() && !opts?.afterFusion) { kiAura.visible = false; return; }
  if (fdBaycReveal() && opts?.afterFusion) { if (KFIT && KFIT.fit !== 'fusion-ki') KFIT = null; t = kiAuraClock(); }
  else if (kiCarry && isKiGmId(state.pose)) t = kiAuraClock();
  const on = kiOn();
  kiAura.visible = on; if (!on) return;
  if (!KA) KA = kiBuild(kiAuraBB, true);
  const tint = kiTintFor(state.body?.file); kiTintSprites(KA, tint);
  const S = kiSt(t), F = kiFit(); if (opts?.afterFusion && KFIT) KFIT.fit = 'fusion-ki';
  // [2026-10-25] fitted to the alien's real size (like Nana's): base ~1 inch under the soles, riding the lift (so when
  // he rises the aura's bottom clears the floor), top clearly above the skull (spikes / crown / streaks capped in kiDrive)
  if (F) { kiAuraIn.position.y = F.base; kiAuraIn.scale.set(F.s, F.s * S.gy, F.s); } else { kiAuraIn.position.y = -stage.position.y; kiAuraIn.scale.set(1, S.gy, 1); }
  const pv = state.body.bones?.pelvis; if (pv) { pv.getWorldPosition(_kv); stage.worldToLocal(_kv); kiAuraIn.position.x = _kv.x; kiAuraIn.position.z = _kv.z; }   // follows a travelling dance
  const e = kiFace(kiAuraBB, 1.0);
  kiDrive(KA, t, 0, 1.0 * (1 - 0.5 * (itGlowK() < 1 ? 1 - itGlowK() : 0)), S, F ? { ...KI_TIGHT, top: F.top } : KI_TIGHT, e);   // tight see-through white flames (no milky dome)
  kiFade(KA, e);
  ASH = kiShell((ASH ||= fdBuildAura(kiAuraIn, 'alien-ki-shell')), t, S, 1.0, 1.5, tint ? tint.ki : ALIEN_KI, tint ? tint.spark : ALIEN_SPARK);
  if (F) ASH.grp.scale.y = F.shellTop / 2.09;                         // lathe top (1.3 x 1.07 x H 1.5 = 2.09) → visible top above the skull
}
// [2026-10-25] the alien's aura fit, in kiAuraIn's (stage-local, unscaled) units: once per body + pose the posed skinned
// mesh is scanned for its sole vertices (within 12 cm of the lowest point) and skull-top vertices (within 12 cm of the
// highest point); every frame only those few hundred vertices are re-skinned (cheap), so the base tracks the real lowest
// sole (pointed / dangling toes included) and the top the real top of the elongated skull, lift and head tilt included
let KFIT = null; const _kf = new THREE.Vector3();
function kiExt(sets, hi) { let y = hi ? -Infinity : Infinity; for (const [o, ids] of sets) for (const i of ids) { o.getVertexPosition(i, _kf); stage.worldToLocal(_kf.applyMatrix4(o.matrixWorld)); y = hi ? Math.max(y, _kf.y) : Math.min(y, _kf.y); } return y; }   // stage-local
function kiFit() {
  const bd = state.body; if (!bd) return null;
  stage.updateMatrixWorld(true);                                      // fresh pose + lift
  if (KFIT?.body !== bd || KFIT.pose !== state.pose) {
    const ms = []; let lo = Infinity, hi = -Infinity;
    bd.scene.traverse((o) => { if (!o.isSkinnedMesh || !o.visible || /^Glow/.test(o.material?.name || '')) return; const n = o.geometry.attributes.position.count, ys = new Float32Array(n);
      for (let i = 0; i < n; i++) { o.getVertexPosition(i, _kf); ys[i] = _kf.applyMatrix4(o.matrixWorld).y; lo = Math.min(lo, ys[i]); hi = Math.max(hi, ys[i]); } ms.push([o, ys]); });
    const h = hi - lo; if (!(h > 0.3) || !isFinite(h)) return null;
    const pick = (f) => ms.map(([o, ys]) => { const ids = []; ys.forEach((y, i) => f(y) && ids.push(i)); return [o, ids.length > 400 ? ids.filter((_, k) => k % Math.ceil(ids.length / 400) === 0) : ids]; }).filter(([, ids]) => ids.length);
    KFIT = { body: bd, pose: state.pose, soles: pick((y) => y < lo + 0.12), heads: pick((y) => y > hi - 0.12), h, s: h / 1.75 };   // kiDrive / kiShell are laid out for a 1.75 m wearer
  }
  const F = KFIT, inch = F.h / 69;                                    // 1 inch on a ~5'9" figure
  F.base = kiExt(F.soles, false) - inch;                              // ~1 inch under the lowest sole, in stage space (rides the lift)
  F.skull = kiExt(F.heads, true) - F.base;                            // skull top above the aura base (m)
  // the shell's flame tongues fade out at ~85% of the lathe height (shader), so the lathe is sized for a VISIBLE top
  // ~0.23 h (~0.41 m) over the skull; spikes / crown / streaks are capped ~0.33 h (~0.59 m) over it (local, before gy)
  F.shellTop = (F.skull + 0.23 * F.h) / 0.85 / F.s; F.top = (F.skull + 0.33 * F.h) / F.s;
  return F;
}
function kiNanaAt(t) {                                                // Prime8 Nana's GOLDEN aura (same time base → bursts in sync)
  const on = kiOn() && !!nana && !!state.nana && nana.scene.parent === nanaGroup;
  nanaKiG.visible = on; if (nana) nana.scene.scale.setScalar(1);
  if (!on) return;
  if (!NKA) NKA = kiBuild(nanaKiBB, false);
  const p = nana.scene.position, S = kiSt(t), fl = true;                // [2026-10-25] the same full aura in every pose
  const ks = fl ? 0.86 : 0.62;                                        // v6 ki-float: bigger gold aura rooted at Nana's FEET (rides the float), wraps her whole body
  nanaKiG.position.set(p.x, Math.max(0.005, p.y + (fl ? -0.02 - 0.24 * S.st.r : -0.06)), p.z);   // never below the deck nanaKiG.scale.set(ks, ks * S.gy * (fl ? 1.1 : 1), ks);   // v7: base ~0.15 m below her dangling toes → feet inside the flames all through the bob
  const e = kiFace(nanaKiBB, 0.9);
  kiDrive(NKA, t, 0, fl ? 1.1 : 1, S, fl ? KI_NANA : null, e); kiFade(NKA, e);
  if (fl) kiNanaShell(t, S, 1.1); else if (NSH) NSH.grp.visible = false;
  if (!fl) { const { I, b } = S.st; nana.scene.scale.setScalar(1 + I * (0.012 + 0.035 * b)); }   // ki-charge only: tense pulse on each burst
}
// v6 ki-float white aura: no dome shells, flames hug the body (~1.5x body width) so the scene stays visible through it (bloom on)
const KI_NANA = { wx: 0.78, sh: 0, veil: 0.12, sp: 0.7, gr: 0.8, core: 0.45, wr: 0.45 };   // [2026-10-24] v8: the flat billboard shells are replaced by the 3D shell below; spikes / ground glow stay as the ragged edge
// [2026-10-24] v8 Nana gold aura: a real all-around 3D ki shell (the Dragon Ball Daima fusion-aura look: two counter-rotating
// lathe shells with scrolling flame tongues, bright silhouette, see-through front, rising sparks). Same shader as the Fusion
// aura (fdBuildAura), parented to nanaKiG so it rides her float / grow-in, and driven by the shared ki clock (kiSt → I, b) so
// its flare-ups land on the same beats as the alien's white aura and the ki-float SFX.
let NSH = null;
const NANA_GOLD = new THREE.Color(1.0, 0.76, 0.22), NANA_SPARK = new THREE.Color(1.0, 0.9, 0.6);
function kiNanaShell(t, S, om) { NSH = kiShell((NSH ||= fdBuildAura(nanaKiG, 'nana-ki-shell')), t, S, om, 1.75, NANA_GOLD, NANA_SPARK); }
function kiShell(NSH, t, S, om, H, C, SP) {   // [2026-10-25] shared by Nana (gold) and the alien (white / pale blue-white); Nana's numbers unchanged
  const { b } = S.st, I = Math.min(1.2, S.st.I * om), K = itGlowK();
  NSH.grp.visible = I > 0.004; if (!NSH.grp.visible) return NSH;
  const f = 1 + 0.07 * b + 0.02 * Math.sin(t * 13.0);
  NSH.shells.forEach((m, i) => {
    const r = H * (i ? 0.84 : 0.94) * f; m.scale.set(r, H * (i ? 0.98 : 1.07) * f, r); m.rotation.y = i ? -t * 0.7 : t * 0.45;
    const u = m.material.uniforms; u.uT.value = t * 1.1; u.uC.value.copy(C); u.uFront.value = 0.16; u.uA.value = I * (i ? 0.5 : 0.72) * (1 + 0.5 * b) * K;
  });
  NSH.sparks.forEach((p, i) => { const ph = ((t * (0.7 + (i % 5) * 0.14) + i * 0.137) % 1 + 1) % 1, a = i * 2.39996 + t * 0.4, r = H * (0.24 + 0.12 * ((i * 0.618) % 1)) * (1 - 0.45 * ph);
    p.position.set(Math.cos(a) * r, 0.05 + ph * H * 1.25, Math.sin(a) * r); p.scale.setScalar(0.035 + 0.03 * (1 - ph)); p.material.color.copy(SP);
    p.material.opacity = Math.min(1, I) * Math.sin(Math.PI * ph) * (0.6 + 0.4 * b) * K; });
  return NSH;
}
const KI_TIGHT = { wx: 0.5, sh: 0, veil: 0.3, sp: 1.0, gr: 0.55, core: 0.4, wr: 0.6 };
function kiDrive(KA, t, lo, om, S, K = null, e = 0) {   // e: 0 side-on … 1 top-down view (kiFace)
  K = { wx: 1, sh: 1, veil: 1, sp: 1, gr: 1, core: 1, wr: 1, ...(K || {}) };
  const TOP = K.top ?? Infinity, capA = (y) => (TOP === Infinity ? 1 : 1 - THREE.MathUtils.smoothstep(y, TOP - 0.15, TOP));   // [2026-10-25] alien: nothing past TOP
  const cap = (m, lean) => { if (TOP === Infinity) return; m.position.y = Math.min(m.position.y, TOP - 0.12); m.scale.y = Math.min(m.scale.y, Math.max(0.08, (TOP - m.position.y) / Math.max(0.45, Math.abs(Math.cos(lean))))); };
  let { I, b } = S.st; I *= om; const W = S.W, tt = Math.max(0, t - W), L = S.L, fr = (x) => x - Math.floor(x), H = 1.75, P2 = Math.PI * 2;
  const cyc = (n, ph) => fr((tt * n) / L + ph);                       // n cycles per loop → seamless
  const fl = (k, ph) => 0.5 + 0.5 * Math.sin((P2 * k * tt) / L + ph); // flicker, also loop-harmonic
  const B = 1 + 0.6 * b;                                              // burst flare
  // faint warm core behind the chest (toned way down: no white-out)
  KA.core.position.set(0, lo + 1.0, -0.32); KA.core.scale.set(1.1 + 0.3 * b, 1.7 + 0.4 * b, 1); KA.core.material.opacity = K.core * I * (0.07 + 0.07 * b + 0.02 * fl(29, 0)); KA.core.scale.x *= K.wx + (1 - K.wx) * 0.4;
  // hollow flame shells: two behind the body (counter-flickering), one faint in front so the alien sits INSIDE a ball of fire
  KA.shells.forEach((m, i) => { const z = i === 2 ? 0.32 : -0.3 - 0.08 * i, w = (2.1 + 0.12 * i) * (i === 2 ? Math.max(K.wx, 0.5) * 1.3 : 1) * (1 + 0.18 * b) * (0.96 + 0.06 * fl(19 + 5 * i, i)), h = (2.55 + 0.15 * i) * (1 + 0.3 * b) * (0.94 + 0.1 * fl(23 + 3 * i, 2 * i));
    m.position.set(0.02 * Math.sin(P2 * (7 + i) * tt / L), lo - 0.06, z); m.scale.set(w, h, 1); m.material.rotation = 0.015 * Math.sin(P2 * (11 + i) * tt / L);
    m.material.opacity = I * (i === 2 ? K.veil * (0.1 + 0.05 * b) : K.sh * (0.26 + 0.1 * b)) * (0.85 + 0.15 * fl(31 + i, i)); });
  KA.ground.position.set(0, lo + 0.015, 0); KA.ground.scale.setScalar((2.0 + 0.6 * b + 0.08 * fl(23, 1)) * (0.5 + 0.5 * K.wx)); KA.ground.material.opacity = K.gr * I * (0.14 + 0.14 * b);
  { const r = L / 2, x = fr(tt / r);                            // shock ring: expands from each burst
    KA.ring.position.set(0, lo + 0.02, 0); KA.ring.scale.setScalar(0.8 + 3.4 * x); KA.ring.material.opacity = t < W ? 0 : I * Math.pow(1 - x, 2) * 0.4; }
  // spikes: rooted on an egg contour around the body (θ = 0 at the top), pointing outward + up; each one licks upward
  // (root rises, grows to full length, thins and fades) on its own phase, so the edge is always a ragged row of needles
  const N = KA.spikes.length, CX = 0.82 * K.wx, CY = 1.05, cy = lo + 0.95;
  KA.spikes.forEach((m, i) => {
    const th = (-1 + 2 * ((i * 0.618034) % 1)) * 1.95, f = cyc(4 + (i % 4), (i * 0.37) % 1), s = Math.sin(th), c = Math.cos(th);
    const up = Math.max(0, c);                                        // top spikes are the tallest (the envelope rises over the head)
    const len = (0.32 + 0.5 * up * up + 0.18 * ((i * 0.382) % 1)) * B * (0.55 + 0.65 * Math.sin(Math.PI * Math.min(1, f * 1.25))) * (0.9 + 0.2 * fl(37 + i, i));
    const rx = s * CX * (1 + 0.08 * f), ry = cy + c * CY * (0.92 + 0.1 * f) + 0.22 * f * len;
    const zs = i % 2 ? 0.3 + 0.1 * Math.abs(c) : -0.26 - 0.12 * Math.abs(c);                  // half in FRONT, half behind → encloses the alien
    // [2026-10-25] the layer turns to face the camera (kiFace), so from any side the spikes keep this front look; toward a
    // top-down view they slide onto a full ring around the wearer and point radially outward (no flat two-arch look)
    const ps = i * 2.39996, R = CX * (0.75 + 0.35 * Math.abs(s)) * (1 + 0.08 * f), rgx = Math.cos(ps) * R, rgz = Math.sin(ps) * R;
    m.position.set(rx + (rgx - rx) * e, Math.max(lo, ry), zs + (rgz - zs) * e);
    m.scale.set((i % 3 ? 0.15 : 0.26) * (1.15 - 0.45 * f) * (0.9 + 0.25 * b) * (0.6 + 0.4 * K.wx), len * (1 - 0.35 * e), 1);
    const rs = -th * 0.3 * (0.4 + 0.6 * K.wx) - 0.05 * Math.sin(P2 * (9 + i % 3) * tt / L + i);   // lean outward, wobble
    const rt = Math.atan2(-m.position.x, -m.position.z); let dr = rt - rs; dr -= P2 * Math.round(dr / P2);
    m.material.rotation = rs + dr * e; cap(m, m.material.rotation * (1 - e));
    m.material.opacity = K.sp * I * Math.pow(Math.sin(Math.PI * f), 0.7) * (0.55 + 0.2 * b) * (0.75 + 0.25 * fl(41 + i, 2 * i));
  });
  KA.wraps.forEach((m, i) => {                                        // v4: low-opacity flame tongues licking up IN FRONT of the legs,
    const f = cyc(3 + (i % 3), (i * 0.618) % 1), xr = -1 + 2 * ((i * 0.382 + 0.1) % 1);   // torso and arms, so the fire wraps him
    const len = (0.45 + 0.35 * ((i * 0.27) % 1)) * B * (0.6 + 0.5 * Math.sin(Math.PI * f));
    m.position.set(xr * 0.55 * (0.4 + 0.6 * K.wx), lo + 0.05 + 1.25 * ((i * 0.53) % 1) * (0.6 + 0.4 * f) + 0.3 * f, 0.42 + 0.05 * (i % 3));
    m.scale.set((i % 3 ? 0.13 : 0.22) * (1.1 - 0.4 * f), len, 1); m.material.rotation = -xr * 0.25 - 0.04 * Math.sin(P2 * (7 + i % 3) * tt / L + i);
    m.material.opacity = K.wr * I * Math.pow(Math.sin(Math.PI * f), 0.8) * (0.2 + 0.1 * b);
  });
  KA.crowns.forEach((m, i) => {                                       // tall faint spikes over the head (the ref's dark-flame crown)
    const f = cyc(3 + (i % 3), i * 0.29), x = (i - 3) * 0.13;
    const len = (0.7 + 0.3 * ((i * 0.618) % 1) - 0.1 * Math.abs(i - 3)) * B * (0.6 + 0.5 * Math.sin(Math.PI * f));
    m.position.set(x, lo + 1.75 + 0.25 * f, -0.4); m.scale.set(0.13 * (1.1 - 0.4 * f), len, 1); m.material.rotation = -x * 0.5;
    if (TOP !== Infinity) { m.position.y = Math.min(m.position.y, TOP - 0.3); cap(m, m.material.rotation); }
    m.material.opacity = I * Math.sin(Math.PI * f) * (0.16 + 0.14 * b);
  });
  KA.streaks.forEach((m, i) => {                                      // thin energy streaks shooting up and outward
    const f = cyc(6 + (i % 3), i * 0.29), a = (i / KA.streaks.length) * P2, sx = Math.sin(a), dir = [sx * 0.5, 1];
    const d = f * (1.3 + 0.9 * b);
    m.position.set((sx * 0.45 + dir[0] * d) * (0.4 + 0.6 * K.wx), lo + 0.25 + (i % 4) * 0.25 + dir[1] * d, -0.15 - Math.abs(Math.cos(a)) * 0.15);
    m.scale.set(0.05, 0.5 + 0.5 * b, 1); m.material.rotation = -Math.atan2(dir[0], dir[1]); m.material.opacity = I * (1 - f) * Math.min(1, f * 8) * (0.18 + 0.4 * b) * capA(m.position.y + m.scale.y * 0.5);
  });
  if (KA.bolts) KA.bolts.forEach((m, i) => {                         // [2026-10-25] small lightning bolts: a few at a time, each zips along its own random 3D direction
    const sd = KA.boltSeed ??= Math.random() * 97, rate = 3.2 + i * 0.55, o = i * 0.37 + sd, ep = Math.floor(tt * rate + o), hh = (k) => { const v = Math.sin(ep * 12.9898 + i * 78.233 + k * 37.719 + sd) * 43758.5453; return v - Math.floor(v); };   // own seed per aura (alien ≠ Nana)
    const on = hh(0) < 0.3 + 0.12 * b, ph = fr(tt * rate + o);
    m.visible = on && I > 0.05; if (!m.visible) return;
    const a = hh(1) * P2, r = 0.08 + 0.26 * hh(2) * K.wx / 0.8;
    const da = hh(7) * P2, dz = hh(8) * 2 - 1, dr = Math.sqrt(1 - dz * dz), d = 0.34 * ph;   // any direction: up, down, around, in/out
    m.position.set(Math.cos(a) * r + Math.cos(da) * dr * d, lo + 0.35 + 1.15 * hh(3) + dz * d, Math.sin(a) * r + Math.sin(da) * dr * d);
    m.scale.set(0.11 + 0.07 * hh(4), 0.22 + 0.16 * hh(5), 1); m.material.rotation = (hh(6) - 0.5) * 2.6 + (fr(tt * 23 + i) < 0.5 ? 0 : 0.35);
    m.material.opacity = I * (fr(tt * 19 + i * 0.3) < 0.6 ? 0.95 : 0.4) * Math.min(1, (1 - ph) * 6) * (0.75 + 0.25 * b);
  });
  KA.sparks.forEach((m, i) => {                                       // embers + dust rising from the ground
    const f = cyc(2 + (i % 2), (i * 0.618) % 1), r = (0.4 + 0.45 * ((i * 0.382) % 1)) * (1 + 0.4 * f) * (0.4 + 0.6 * K.wx), a = i * 2.4 + 0.9 * f;
    m.position.set(Math.sin(a) * r, lo + (0.03 + f * 1.4) * H, Math.cos(a) * r * 0.8);
    m.material.opacity = Math.sin(Math.PI * f) * I * (0.3 + 0.45 * b) * capA(m.position.y); m.scale.setScalar((0.035 + 0.035 * ((i * 7) % 3) / 2) * (0.8 + 0.6 * b));
  });
}
async function setNana(id) {
  const was = state.nana; state.nana = id || null;
  if (state.nana) for (const u of Object.values(KF_SFX)) sfx.preload(u);   // ki-float SFX: warm up while the GLB loads
  if (!state.nana) {
    if (nana) { nanaGroup.remove(nana.scene); nanaGroup.remove(nana.glow); }
    if (was && state.pose === NANA.pose && nanaPrevPose) { const p = nanaPrevPose; nanaPrevPose = null; await setPose(p); } else nanaPrevPose = null;
    if (was) frameCamera();                                             // back to the shared framing
    emit('update'); return;
  }
  showLoading('Loading Nana');
  try {
    nana = await ensureNana();
    if (state.nana) { if (nana.yaw0 === undefined) nana.yaw0 = nana.scene.rotation.y; nanaGroup.add(nana.scene); nanaGroup.add(nana.glow); nanaTime = 0; nanaAt(0);
      if (!was && state.pose !== NANA.pose) { nanaPrevPose = state.pose; await setPose(NANA.pose); }
      frameCamera(); }
  } catch (e) { console.warn('[aoa] Nana failed', e); toast('Nana failed to load'); state.nana = null; }
  hideLoading(); emit('update');
}
// Prime8 Nana 'ki-float' SFX (ORIGINAL, procedurally synthesized: tools/sfx/ki_float_sfx.py → assets/sfx/nana_kf_*.mp3),
// driven by the pose clock with the kfState timings: low rising hum from pose t 0.5 (swells through the lift-off
// KF_STAND → KF_STAND + KF_RISE), a crackling power-up burst whose hit lands at t ≈ 1.12 (the auras visibly ignite: kfState.I
// ramps from KF_STAND - 0.1, flames read from ~1.1 s), then a quiet aura crackle/hum loop from KF_STAND + KF_RISE (period 4 s = KF_LOOP, swells on the
// aura pulses; the file is periodic, any 4 s window loops seamlessly). Faded out when Nana is dismissed, the pose changes,
// the app pauses or a recording/export drives the clock; restarted if the pose clock restarts. Silent until a user gesture
// (js/sfx.js; tapping the Nana card unlocks it) and when muted (localStorage 'aoa:sfx' = 'off' or ?sfx=0).
const KF_SFX = { rise: 'assets/sfx/nana_kf_rise.mp3', ignite: 'assets/sfx/nana_kf_ignite.mp3', loop: 'assets/sfx/nana_kf_loop.mp3' };
const KF_SFX_AT = { rise: 0.5, ignite: KF_STAND + 0.09, hit: 0.03, loop: KF_STAND + KF_RISE, loopStart: 0.25 };
let kfSfx = null;
function kfSfxTick() {
  // Ki-Charge SFX follows the aura exactly: on while the aura is on (including GM carry), off the moment the aura is.
  const family = kiCarry && isKiGmId(state.pose) && kiOn();
  const on = ((!!state.nana && state.pose === NANA.pose && !!nana && nana.scene.parent === nanaGroup) || family) && timeOverride == null && !state.paused && !recHold && !sfx.muted && (state.pose !== KI_SOLO || !mixer);
  const now = family ? kiAuraClock() : poseTime;
  if (kfSfx && (!on || now + 0.05 < kfSfx.t)) { for (const h of kfSfx.h) h?.stop(on ? 0.25 : 0.05); kfSfx = null; }   // dismissed / aura off / clock restarted
  if (!on || kfSfx || !sfx.ready) return;
  const A = KF_SFX_AT, lt = now - A.loop, h = [];
  if (now < A.rise + 1.2) h.push(sfx.play(KF_SFX.rise, { when: Math.max(0, A.rise - now), offset: Math.max(0, now - A.rise), gain: 0.8 }));
  if (now < A.ignite + A.hit + 0.05) h.push(sfx.play(KF_SFX.ignite, { when: Math.max(0, A.ignite - now), offset: Math.max(0, now - A.ignite), gain: 0.85, maxLate: 0.2 }));
  h.push(sfx.play(KF_SFX.loop, { loop: true, loopStart: A.loopStart, loopEnd: A.loopStart + KF_LOOP, when: Math.max(0, -lt), offset: A.loopStart + (lt > 0 ? lt % KF_LOOP : 0), gain: 0.7, fadeIn: lt > 0 ? 0.8 : 0.3 }));
  kfSfx = { t: now, h };
}
// ── The Voids (Alien Frens tab) + its NUKE emote (js/voids_nuke.js) ──
// Picking the Voids card plays the nuke once: the scene with NO avatars (camera sways), the nuke destroys the scene (props blown
// apart, scorched; heavy shake; the HTML UI glitches), smoke fills everything, the smoke clears: the alien and the Voids fren just
// stand there, deadpan. The Voids GLB (Blender export, 48-bone humanoid, T-pose, no clips) is renamed onto the UE-mannequin bone
// names (voidsRename) and posed by its own Poser like the other frens (voidsIdle). Served from the deploy (assets/frens/voids/,
// webp textures + meshopt, from the 23 MB source). Tap again to dismiss (scene + UI restored, alien back on its previous pose).
const VOIDS = { url: './assets/frens/voids/voids_alien.glb', offset: [-0.8, 0, 0.04], alienX: 0 };   // Voids on the alien's right (screen-left: clear of the desktop panel)
const voidsGroup = new THREE.Group(); voidsGroup.name = 'voids'; voidsGroup.position.fromArray(VOIDS.offset); stage.add(voidsGroup);
let voids = null, voidsPromise = null, voidsTime = 0, voidsPrevPose = null, voidsShown = null, voidsSfx = null, nukeFx = null, nukeUI = null;
function ensureVoids() {
  if (!voidsPromise) voidsPromise = gltfLoader.loadAsync(VOIDS.url).then((g) => {
    const n = voidsRename(g.scene); if (n < 20) console.warn('[aoa] Voids rig: only', n, 'bones mapped');
    const morph = [];
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (o.morphTargetDictionary) morph.push(o); } });
    const { bones, poser, rest } = frenRig(g.scene, voidsGroup);
    return { scene: g.scene, bones, poser, rest, morph };
  }).catch((e) => { voidsPromise = null; throw e; });
  return voidsPromise;
}
const nukeT = () => timeOverride ?? voidsTime;
function voidsOn() { return !!state.voids && !!voids && voids.scene.parent === voidsGroup; }
function voidsAt(t) {
  const c = voids; if (!c || !voidsOn()) return;
  frenReset(c);
  const P = c.poser; P.lift = 0; P.stageQ.copy(stage.quaternion); c.scene.position.set(0, 0, 0); voidsGroup.updateMatrixWorld(true);
  voidsIdle(P, t + 0.4);
  // deadpan blink(s) (Tats BlinkL / BlinkR morphs) in the ending hold
  const bl = NUKE_ENDING.blinks.reduce((m, b) => Math.max(m, 1 - Math.min(1, Math.abs(t - b) / 0.09)), 0);
  for (const m of c.morph) for (const k of ['BlinkL', 'BlinkR']) { const i = m.morphTargetDictionary[k]; if (i !== undefined) m.morphTargetInfluences[i] = bl; }
}
// the emote: scene FX + avatar visibility + the alien's spot (runs after every other fren / emote in updatePose)
function nukeAt() {
  if (!voidsOn() || AR.active) { if (nukeFx?.active) nukeFx.restore(); nukeUI?.clear(); if (voidsShown === false) applyVisibility(); voidsShown = null; syncPedestal(); for (const [o, q] of zgBase) o.quaternion.copy(q); zgBase.clear(); return; }
  nukeFx ||= createNuke({ THREE, scene, camera, envGroup, renderer, target: () => controls.target.clone(), ground: () => 0 });
  nukeUI ||= createUIGlitch(canvas);
  const t = nukeT(), r = nukeFx.update(t);
  if (exportCam) nukeUI.clear(); else nukeUI.update(t);
  const show = r.avatars;
  if (show !== voidsShown) {
    voidsShown = show;
    if (show) applyVisibility(); else { state.body.scene.visible = false; for (const p of state.parts.values()) if (p.scene) p.scene.visible = false; }
  }
  voidsGroup.visible = show; for (const g of [chespGroup, cosmoGroup, nanaGroup, mutantGroup, bakcGroup]) g.visible = show;
  // v2 ending: nothing is left under them → both float (gentle bob), and Studio's floor rings go (they'd imply ground)
  const hv = nukeHover(t);
  if (state.body && (VOIDS.alienX || hv)) { state.body.scene.position.x += VOIDS.alienX; state.body.scene.position.y += hv; state.body.scene.updateMatrixWorld(true); }
  if (voids) { voids.scene.position.y = hv; voids.scene.updateMatrixWorld(true); }
  // v3: zero gravity — weightless limbs (blended over the idles), slow independent drift + tumble about the body centre
  nukeZeroG(state.body, 0, t); if (voids) nukeZeroG(voids, 1, t);
  pedestal.visible = pedestalOn && !pedestalHold && (NUKE_ENDING.pedestal || t < NUKE.REVEAL);   // side by side in the middle
}
const zgBase = new Map(), zgQ = new THREE.Quaternion(), zgE = new THREE.Euler(), zgC = new THREE.Vector3(), zgV = new THREE.Vector3();
function nukeZeroG(av, k, t) {
  if (!av?.scene) return;
  const o = av.scene, z = zeroG(t, k);
  if (!(z.w > 0)) { if (zgBase.has(o)) { o.quaternion.copy(zgBase.get(o)); zgBase.delete(o); o.updateMatrixWorld(true); } return; }
  if (!zgBase.has(o)) zgBase.set(o, o.quaternion.clone());
  const base = zgBase.get(o); o.quaternion.copy(base); o.updateMatrixWorld(true);
  if (av.poser && NUKE_ENDING.zeroG.limbs) { av.poser.stageQ.copy(stage.quaternion); zeroGLimbs(av.poser, t, k, z.w * NUKE_ENDING.zeroG.limbs); }
  const D = Math.PI / 180; zgQ.setFromEuler(zgE.set(z.r[0] * D, z.r[1] * D, z.r[2] * D, 'YXZ'));
  zgC.set(0, 0.95, 0);   // tumble about the body centre (~hip / chest), not the feet
  o.quaternion.copy(base).multiply(zgQ);
  zgV.copy(zgC).applyQuaternion(base).sub(zgV.clone().copy(zgC).applyQuaternion(o.quaternion));
  o.position.add(zgV).add(zgC.set(z.p[0], z.p[1], z.p[2]));
  o.updateMatrixWorld(true);
}
// ── v4 reveal framing: keep both floating avatars clear of every UI box ──
let nrc = null;   // cache { key, clear: {l,t,r,b} (canvas px), box: Box3 (world), ui: [rects] }
function nukeUIRects() {
  const cv = renderer.domElement, cr = cv.getBoundingClientRect(), A = cr.width * cr.height, out = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el === cv || el.contains(cv) || el.closest('.aoaNukeFlash')) continue;
    const pe = el.parentElement; if (!(pe === document.body || pe?.contains(cv))) continue;   // top-level UI boxes of the layout
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    const b = el.getBoundingClientRect(); if (b.width < 4 || b.height < 4 || b.width * b.height > A * 0.6) continue;   // full-screen fx layers are not UI
    const r = { l: b.left - cr.left, t: b.top - cr.top, r: b.right - cr.left, b: b.bottom - cr.top, n: (el.className + '' || el.id).slice(0, 24) };
    if (r.r > 0 && r.b > 0 && r.l < cr.width && r.t < cr.height) out.push(r);
  }
  return { out, W: cr.width, H: cr.height };
}
function nukeClearRect(ui, W, H, aspect, m) {   // largest-scale empty rect for a box of aspect w/h
  const xs = [...new Set([0, W, ...ui.flatMap((r) => [r.l, r.r])])].sort((a, b) => a - b), ys = [...new Set([0, H, ...ui.flatMap((r) => [r.t, r.b])])].sort((a, b) => a - b);
  let best = null, bs = -1;
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) for (let k = 0; k < ys.length; k++) for (let q = k + 1; q < ys.length; q++) {
    const R = { l: xs[i] + m, r: xs[j] - m, t: ys[k] + m, b: ys[q] - m }; if (R.r - R.l < 40 || R.b - R.t < 40) continue;
    if (ui.some((u) => u.l < R.r + m && u.r > R.l - m && u.t < R.b + m && u.b > R.t - m)) continue;
    const sc = Math.min((R.r - R.l) / aspect, R.b - R.t); if (sc > bs + 0.5) { bs = sc; best = R; } }
  return best;
}
const _nv = new THREE.Vector3(), _nr = new THREE.Vector3(), _nu = new THREE.Vector3(), _nf = new THREE.Vector3();
function nukeProj(box, W, H) {   // screen rect (canvas px) of a world box's 8 corners with the current camera
  camera.updateMatrixWorld(true); const R = { l: 1e9, t: 1e9, r: -1e9, b: -1e9 };
  for (let i = 0; i < 8; i++) { _nv.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
    const x = (_nv.x + 1) / 2 * W, y = (1 - _nv.y) / 2 * H; R.l = Math.min(R.l, x); R.r = Math.max(R.r, x); R.t = Math.min(R.t, y); R.b = Math.max(R.b, y); }
  return R;
}
function nukeRevealCam(t) {
  const F = NUKE_ENDING.frame; if (!F?.on || NUKE_ENDING.patch || t < F.ease[0] || bodyBox.isEmpty()) return;
  const { out: ui, W, H } = nukeUIRects(), key = W + 'x' + H + ui.map((u) => [u.l, u.t, u.r, u.b].map(Math.round).join(',')).join('|');
  if (!nrc || nrc.key !== key) {
    const P = F.pad, sp = NUKE_ENDING.zeroG?.on ? NUKE_ENDING.zeroG.spread || 0 : 0, box = bodyBox.clone(); box.min.x -= P.x + sp; box.max.x += P.x + sp; box.max.y += P.top; box.min.y -= P.bottom; box.min.z -= P.z; box.max.z += P.z;   // v5: x pad + the zero-g spread
    const r0 = nukeProj(box, W, H); nrc = { key, box, ui, W, H, clear: nukeClearRect(ui, W, H, (r0.r - r0.l) / Math.max(1, r0.b - r0.t), F.margin) };
  }
  const C = nrc.clear; if (!C) return;
  const e = Math.min(1, (t - F.ease[0]) / (F.ease[1] - F.ease[0])), w = e * e * (3 - 2 * e);
  const p0 = camera.position.clone(); camera.updateMatrixWorld(true);
  _nr.setFromMatrixColumn(camera.matrixWorld, 0); _nu.setFromMatrixColumn(camera.matrixWorld, 1); _nf.setFromMatrixColumn(camera.matrixWorld, 2);   // right, up, back
  const ctr = nrc.box.getCenter(new THREE.Vector3()), tanH = Math.tan(camera.fov * Math.PI / 360) / camera.zoom;
  for (let it = 0; it < 6; it++) {   // dolly so the box fits, then pan so it is centred in the clear rect
    const R = nukeProj(nrc.box, W, H), s = Math.max((R.r - R.l) / (C.r - C.l), (R.b - R.t) / (C.b - C.t));
    const D = _nv.copy(ctr).sub(camera.position).dot(_nf) * -1;
    camera.position.addScaledVector(_nf, D * (s - 1) * 0.9);
    const R2 = nukeProj(nrc.box, W, H), mpp = (2 * Math.max(0.1, -_nv.copy(ctr).sub(camera.position).dot(_nf)) * tanH) / H;
    camera.position.addScaledVector(_nr, ((R2.l + R2.r) / 2 - (C.l + C.r) / 2) * mpp).addScaledVector(_nu, -((R2.t + R2.b) / 2 - (C.t + C.b) / 2) * mpp);
  }
  camera.position.lerpVectors(p0, camera.position.clone(), w); camera.updateMatrixWorld(true);
}
function nukeCheck() {   // debug: real per-avatar screen rects vs UI boxes (window.__nukeCheckOut)
  const { out: ui, W, H } = nukeUIRects(), av = [['alien', state.body?.scene], ['voids', voids?.scene]].filter((a) => a[1]);
  const res = av.map(([n, o]) => { const r = nukeProj(skinnedBox([o]), W, H); return { n, r: [r.l, r.t, r.r, r.b].map(Math.round),
    hits: ui.filter((u) => u.l < r.r && u.r > r.l && u.t < r.b && u.b > r.t).map((u) => u.n), offscreen: r.l < 0 || r.t < 0 || r.r > W || r.b > H }; });
  window.__nukeCheckOut = { t: nukeT(), clear: nrc?.clear && Object.values(nrc.clear).map(Math.round), res };
}
async function setVoids(id) {
  const was = state.voids; state.voids = id || null;
  if (state.voids) for (const u of Object.values(NUKE_SFX_FILES)) sfx.preload(u);   // warm up while the GLB loads
  if (!state.voids) {
    if (voids) voidsGroup.remove(voids.scene);
    nukeAt(); voidsSfxStop();
    for (const g of [chespGroup, cosmoGroup, nanaGroup, mutantGroup, bakcGroup]) g.visible = true; voidsGroup.visible = true;
    if (was && state.pose === NUKE_ENDING.alienPose && voidsPrevPose) { const p = voidsPrevPose; voidsPrevPose = null; await setPose(p); } else voidsPrevPose = null;
    frameCamera(); emit('update'); return;
  }
  showLoading('Loading The Voids');
  try {
    voids = await ensureVoids();
    if (state.voids) {
      voidsGroup.add(voids.scene); voidsTime = 0; voidsSfxStop(); voidsShown = null; voidsAt(0);
      if (!was && state.pose !== NUKE_ENDING.alienPose) { voidsPrevPose = state.pose; await setPose(NUKE_ENDING.alienPose); }
      frameCamera();
    }
  } catch (e) { console.warn('[aoa] Voids failed', e); toast('The Voids failed to load'); state.voids = null; }
  hideLoading(); emit('update');
}
// [2026-10-31] clear the Voids NUKE (scene, smoke / haze, ruins, sfx, UI glitch) when the user moves on: another tab, or another
// pose / emote / fren / scene. restorePose=false: the user just picked a new pose/emote, so don't put the pre-nuke pose back over it.
// Picking the Voids card again replays the nuke from the start (setVoids resets voidsTime and re-captures the scene).
async function clearNuke(restorePose = true) { if (!state.voids) return false; if (!restorePose) voidsPrevPose = null; await setVoids(null); needRender(20); return true; }
// [2026-10-31] CLEAN RESTART rule (user): every pick (pose, emote, fren, scene, skin, chain, GOchain, eyes, head) and every tab
// switch tears the previous state down and starts the new one from frame 0. cleanStart(kind, id) runs BEFORE the pick: the
// scene-takeover frens (Voids nuke: smoke / ruins / glitch / sfx; Mudwater: pack scene that hides the alien) are dismissed
// unless they ARE the pick. restartAll() runs AFTER it: every clock (pose, clip, frens, nuke, Mudwater) back to 0, every
// emote SFX stopped, Instant Transmission FX / fade state reset. Companion frens (Chesp, Cosmo, Nana, Lil Mutant) stay out
// and restart from 0 with everything else.
async function cleanStart(kind, id) {
  const pick = kind === 'frens' ? id : null;
  if (pick !== 'voids-nuke') await clearNuke(!(kind === 'poses' || kind === 'emotes'));
  if (pick !== 'mudwater' && state.mudwater) await setMudwater(null);
}
function itClear() {   // Instant Transmission: body back on its spot, full opacity, no streak / beam / melt left over
  itFxNow = null; itSide = 0; if (ITX) itFxG.visible = false;
  const b = state.body; if (b) { b.scene.position.set(0, 0, 0); b.scene.scale.set(1, 1, 1); itFade(b.scene, 1); for (const p of state.parts.values()) if (p.scene) itFade(p.scene, 1); b.scene.visible = true; b.scene.updateMatrixWorld(true); }
  if (mutant) { itFade(mutant.scene, 1); mutant.scene.visible = true; mutant.scene.scale.set(1, 1, 1); if (mutant.U) { mutant.U.uMelt.value = 0; mutant.U.uGlow.value = 0; } if (mutant.S?.fx) mutant.S.fx.visible = false; }
}
function restartAll() { if (oneShotRoot && !mixer) setPose(oneShotRoot);   // a finished one-shot (Put on GOchain) replays from frame 0
  restartAllClocks(); mudTime = 0; if (mud && state.mudwater) mudAt(0); itClear(); needRender(20); }
async function tabSwitch() { await clearNuke(true); if (state.mudwater) await setMudwater(null); restartAll(); }
// ── [2026-10-31] Mudwater (Alien Frens tab): BAYC #9094 Adam's ape + the alien rip open Mudwater packs. ONE baked GLB
// (characters + packs, ONE clip MUDWATER.clip; path in js/mudwater_packs.js MUDWATER.glb, swap it there for v5.2). The GLB has
// its own alien, so the user's avatar (+ parts) is hidden while it plays and restored on dismiss. Started by ripping the
// card's pack (js/mudwater_packs.js); plays once, then the slap card unsticks + slides off and the emote ends by itself (2026-11-01; was: held the last frame until the card was tapped).
// FX (v5.2, wired with the v5.2 GLB): js/mudwater_packs_fx.js + assets/frens/mudwater/mudwater_packs_fx.json (copies of
// gochain_bayc_2026-10-30/deliverables/emote_mudwater_packs/v5_2_preview/). Beams (#18F6D1, only on the json's beam/cut frames),
// card bursts per pack + rain, and the slap card from the last ripped pack; real card art in assets/frens/mudwater/fx/.
// fx json is in Blender coords, the GLB is exported y-up with its root at mudGroup's origin, so FX group space == GLB space.
// Lens points come from the json's beam events; pack tops from the GLB nodes mudwater_pack_<k> (+ fx.cutLineLocalZ).
// The Mudchain slab keeps the GLB's baked 1/1 (slabMaterial not passed).
const mudGroup = new THREE.Group(); mudGroup.name = 'mudwater'; stage.add(mudGroup);
let mud = null, mudPromise = null, mudTime = 0;
function ensureMud() {
  if (!mudPromise) mudPromise = gltfLoader.loadAsync(MUDWATER.glb).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const clip = g.animations.find((a) => a.name === MUDWATER.clip) || g.animations[0], mixer = new THREE.AnimationMixer(g.scene);
    if (clip) { const a = mixer.clipAction(clip); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.play(); } else console.warn('[aoa] Mudwater GLB has no clip');
    return { scene: g.scene, mixer, dur: clip?.duration || 0 };
  }).catch((e) => { mudPromise = null; throw e; });
  return mudPromise;
}
let mudFx = null, mudFxPromise = null;
function ensureMudFx() {
  if (!mudFxPromise) mudFxPromise = (async () => {
    const fx = await (await fetch(MUDWATER.fxJson)).json(), tl = new THREE.TextureLoader();
    const tex = async (u) => { const t = await tl.loadAsync(u); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const [cardTextures, backTexture] = await Promise.all([Promise.all(fx.cardArt.map((a) => tex(MUDWATER.fxArt + a.split('/').pop()))), tex(MUDWATER.fxArt + 'card_back_photo_1200x1669_rounded.png')]);
    const api = createMudwaterFX({ scene, camera, fx, cardTextures, backTexture, slabMaterial: null, root: mudGroup, safeRect: mudSafeNdc });
    const beams = new Map(fx.events.filter((e) => e.type === 'beam').map((e) => [e.frame, e]));
    return { fx, api, beams, nodes: null };
  })().catch((e) => { mudFxPromise = null; console.warn('[aoa] Mudwater FX failed', e); return null; });
  return mudFxPromise;
}
const B2T_ = (v) => new THREE.Vector3(v[0], v[2], -v[1]), _mv = new THREE.Vector3(), _L0 = new THREE.Vector3(), _R0 = new THREE.Vector3();
function mudFxAt(t, dt) {
  const F = mudFx; if (!F) return;
  const on = mudOn(); F.api.group.visible = on;
  if (!on) { if (F.wasOn) { F.api.reset(); F.wasOn = false; } return; }
  F.wasOn = true;
  if (!F.nodes) F.nodes = F.fx.throws.map((_, k) => mud.scene.getObjectByName('mudwater_pack_' + k) || null);
  mud.scene.updateMatrixWorld(true); mudGroup.updateMatrixWorld(true);
  const packTops = F.nodes.map((n) => { if (!n) return null;
    const pos = mudGroup.worldToLocal(n.localToWorld(new THREE.Vector3(0, F.fx.cutLineLocalZ, 0)));
    const up = mudGroup.worldToLocal(n.localToWorld(new THREE.Vector3(0, 1, 0))).sub(mudGroup.worldToLocal(n.localToWorld(_mv.set(0, 0, 0)))).normalize();
    return { pos, up }; });
  const frame = Math.min(t, mud.dur) * F.fx.fps, e = F.beams.get(Math.floor(frame));
  const lensL = e ? B2T_(e.lensL) : _L0, lensR = e ? B2T_(e.lensR) : _R0;
  const unstick = timeOverride == null && t > mud.dur ? t - mud.dur : 0;   // [2026-11-01] live clock only (never exports / setTime)
  F.api.update(frame, Math.min(Math.max(dt, 0), 0.1), { lensL, lensR, packTops, unstick });
}
// [2026-11-01] END OF EMOTE (owner): the clip no longer holds its last frame with the slap card stuck on the glass. After the clip,
// the card 'unsticks' and slides off the bottom (mudwater_packs_fx.js UNSTICK, ~0.8 s), then the emote is dismissed exactly like a
// tap-to-dismiss: GLB pair + packs + rain / burst cards + beams + slap card cleared (FX reset), the user's alien shown again and back
// on idle, card re-renders sealed (rip it again = replay from frame 0). Live clock only; paused / exports / setTime never end it.
// Any pick / tab switch mid-emote still clears instantly (cleanStart / tabSwitch). No loop.
let mudEnding = false;
function mudEndCheck() {
  if (mudEnding || !mudOn() || !mudFx || timeOverride != null || recHold || mudTime < mud.dur + UNSTICK.total) return;
  mudEnding = true;
  (async () => { try { await setMudwater(null); if (state.pose !== 'idle' && !state.mudwater) await setPose('idle'); } finally { mudEnding = false; } })();
}
const mudOn = () => !!state.mudwater && !!mud && mud.scene.parent === mudGroup;
// Mudwater framing (same mechanism as the other frens: bodyBox → frameCamera → applyViewOffset centres it in the layout's free
// rect). The pair's box at t=0 is grown to the throw apexes (fx.throws[].apex, the highest point the packs + beams reach) and the
// free rect's top is pushed below the top-left profile header (+ the phone SPIN / AR row), which the layout insets leave partly
// inside the free rect. The slap card is fitted to the same rect (safeRect → mudwater_packs_fx.js slapScale).
function mudFrameBox() {
  if (!mudFx) return; mudGroup.updateMatrixWorld(true);
  for (const t of mudFx.fx.throws) { const a = mudGroup.localToWorld(B2T_(t.apex)); bodyBox.expandByPoint(a.clone().add(new THREE.Vector3(0, 0.14, 0))); bodyBox.expandByPoint(a.clone().add(new THREE.Vector3(-0.12, 0, 0))); }
}
function mudInsets(I) {
  let top = I.top;
  for (const el of document.querySelectorAll('#lk .lk-player, #lk .lk-spin, #lk .lk-arbtn')) { const r = el.getBoundingClientRect();
    if (r.width && r.height && r.bottom < vh() * 0.5) top = Math.max(top, Math.round(r.bottom) + 10); }
  return { ...I, top };
}
function mudSafeNdc() {                                // NDC rect of the uncovered 3D area (for the slap card)
  if (!layoutInsets || document.body.classList.contains('noui')) return null;
  const W = vw(), H = vh(), I = mudInsets(typeof layoutInsets === 'function' ? layoutInsets(W, H) : layoutInsets);
  return { x0: I.left / W * 2 - 1, x1: (W - I.right) / W * 2 - 1, y0: 1 - (H - I.bottom) / H * 2, y1: 1 - I.top / H * 2 };
}
function mudAt(t) {
  if (!mudOn()) return;
  mud.mixer.setTime(Math.min(t, Math.max(0, mud.dur - 1e-3)));
  if (state.body) state.body.scene.visible = false; for (const p of state.parts.values()) if (p.scene) p.scene.visible = false;
}
async function setMudwater(id) {
  const was = state.mudwater; state.mudwater = id || null;
  mudSfxStop(0.1); mudSfxFired = [];
  if (!state.mudwater) { if (mud) mudGroup.remove(mud.scene); if (was) { applyVisibility(); frameCamera(); } emit('update'); return; }
  showLoading('Loading Mudwater');
  try {
    [mud, mudFx] = await Promise.all([ensureMud(), ensureMudFx()]);
    if (state.mudwater) { mudGroup.add(mud.scene); mudTime = 0; mudAt(0); frameCamera(); }
  } catch (e) { console.warn('[aoa] Mudwater failed', e); toast('Mudwater failed to load'); state.mudwater = null; }
  hideLoading(); emit('update');
}
// [2026-11-05] MUDWATER SFX: MUD_CUES (js/mudwater_packs.js) on the Mudwater emote clock, same scheduler + rules as the NUKE cues (fresh-start lookback relative to first cue).
// mudSfxFired: test probe (one entry per cue played; cleared on every restart).
let mudSfx = null, mudSfxFired = [];
function mudSfxStop(f = 0.25) { if (mudSfx) { for (const h of mudSfx.h) h?.stop(f); mudSfx = null; } }
function mudSfxTick() {
  const on = mudOn() && timeOverride == null && !state.paused && !recHold && !sfx.muted, t = mudTime;
  if (mudSfx && (!on || t + 0.05 < mudSfx.t)) mudSfxStop();
  if (!on || !sfx.ready) return;
  // Fresh-start lookback is relative to the FIRST cue (beam @ 1.083), not hard-coded to t=0: a slow first
  // frame still catches that cue within 0.4 s of it; mid-emote resumes keep the 0.03 s window.
  if (!mudSfx) { const t0 = MUD_CUES[0]?.[0] ?? 0, back = (t < t0 + 0.4) ? Math.max(t - t0, t, 0) : 0.03, i = MUD_CUES.findIndex((c) => c[0] >= t - back); mudSfx = { t, i: i < 0 ? MUD_CUES.length : i, h: [] }; if (t < 0.03) mudSfxFired = []; }
  const sp = state.speed || 1;
  while (mudSfx.i < MUD_CUES.length && MUD_CUES[mudSfx.i][0] <= t + 0.06) {
    const [c, k, g] = MUD_CUES[mudSfx.i++];
    const h = sfx.play(MUDWATER.sfx[k], { when: Math.max(0, (c - t) / sp), offset: Math.max(0, t - c), gain: g, maxLate: 0.25 }); if (h) { mudSfx.h.push(h); mudSfxFired.push(k); }
  }
  mudSfx.t = t; mudSfx.h = mudSfx.h.filter((h) => !h.dead);
}
// NUKE SFX: cues on the emote clock (NUKE_CUES), scheduled ~60 ms ahead like the other emotes; silent before a user gesture,
// when muted ('aoa:sfx' = 'off' / ?sfx=0), paused, or in setTime / export evaluation. Replays from 0 when the Voids card is picked again.
function voidsSfxStop(f = 0.4) { if (voidsSfx) { for (const h of voidsSfx.h) h?.stop(f); voidsSfx = null; } }
function voidsSfxTick() {
  const on = voidsOn() && timeOverride == null && !state.paused && !recHold && !sfx.muted, t = voidsTime;
  if (voidsSfx && (!on || t + 0.05 < voidsSfx.t)) voidsSfxStop();
  if (!on || !sfx.ready) return;
  if (!voidsSfx) { const i = NUKE_CUES.findIndex((c) => c[0] >= t - 0.03); voidsSfx = { t, i: i < 0 ? NUKE_CUES.length : i, h: [] }; }
  const sp = state.speed || 1;
  while (voidsSfx.i < NUKE_CUES.length && NUKE_CUES[voidsSfx.i][0] <= t + 0.06) {
    const [c, k, g] = NUKE_CUES[voidsSfx.i++];
    const h = sfx.play(NUKE_SFX_FILES[k], { when: Math.max(0, (c - t) / sp), offset: Math.max(0, t - c), gain: g }); if (h) voidsSfx.h.push(h);
  }
  voidsSfx.t = t; voidsSfx.h = voidsSfx.h.filter((h) => !h.dead);
}
// ── Lil Mutant (Lil Mutants holders, Alien Frens tab) + the alien's "Instant Transmission" emote ──
// Lil Mutant stands just behind the alien, on the viewer's LEFT (stage -x; was the viewer's right / +x). Summoning it plays Instant Transmission (poses.js): the alien vanishes
// in a vertical streak and pops back in right on the far side of Lil Mutant (start → Lil Mutant → landing on one line),
// while Lil Mutant melts into a puddle of glowing green slime and re-forms on the same spot. Every finished (or
// interrupted after the jump) emote flips the alien's side (itSide); dismissing Lil Mutant puts him back on his spot.
// Loaded from lilmutants.com (from lilmutants.com/mml/6945.mml; CORS *; byte-identical to the old assets/anim/lil_mutant.glb); load errors → toast.
const MUTANT = { url: 'https://lilmutants.com/glb/M2Tan.glb', offset: [-0.858, 0, -0.385], back: [-0.33, 0, -0.935], pose: 'instant-transmission' };   // 2026-10-27 (user): moved to screen-left (-x) and 10 % farther out (was offset [0.78, 0, -0.35], back [0.3, 0, -0.85])
// other frens out (they stand on +x) → step back, so the alien's landing (2 × spot) stays clear of them and inside the frame
const mutantSpot = () => (state.chesp || state.cosmo || state.nana ? MUTANT.back : MUTANT.offset);
const mutantGroup = new THREE.Group(); mutantGroup.name = 'mutant'; mutantGroup.position.fromArray(MUTANT.offset); stage.add(mutantGroup);
let mutant = null, mutantPromise = null, mutantTime = 0, itSide = 0, itFxNow = null;
const SLIME = 0x39ff5a;
// live Boneyard view renders through the bloom pass (night = strong): dim the emote's additive / emissive FX there so
// it reads like the bloom-free stills instead of washing the frame out
const itGlowK = () => (byComposer && state.env.startsWith('boneyard-') && window.__byReady === state.env ? 1 - 0.7 * (byBloom?.strength || 0) : 1);
const itE = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// melt shader: collapses the skinned mesh onto the ground from the top down (noisy front = drips) and spreads it out,
// tinting it slime green + emissive. One extra uniform set on the cloned material; nothing changes when uMelt/uGlow are 0.
function slimeMaterial(src, U) {
  const m = src.clone();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'uniform float uMelt; uniform float uTime; varying float vSlime;\n' + sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>
      vSlime = 0.0;
      if (uMelt > 0.0) {
        float h = clamp(transformed.y / 1.2, 0.0, 1.0);
        float n = 0.5 + 0.5 * sin(transformed.x * 29.0 + uTime * 2.3) * sin(transformed.z * 23.0 - uTime * 1.7 + transformed.y * 9.0);
        float k = clamp(uMelt * 1.35 + (h - 0.5) * 0.5 * (1.0 - uMelt) + (n - 0.5) * 0.25 * (1.0 - uMelt), 0.0, 1.0);
        k = k * k * (3.0 - 2.0 * k);
        transformed.xz *= 1.0 + k * (1.1 + 0.9 * (1.0 - h)) * (0.8 + 0.4 * n);
        transformed.y = max(transformed.y, 0.0) * (1.0 - k) + 0.012 * k * n;
        vSlime = k;
      }`);
    sh.fragmentShader = 'uniform float uGlow; uniform float uMelt; uniform float uEmis; varying float vSlime;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.78, 0.2), clamp(uGlow * 0.45 + vSlime * 0.75, 0.0, 0.95));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(0.2, 1.0, 0.3) * uGlow * uEmis * (0.22 + 0.9 * vSlime);');
  };
  m.customProgramCacheKey = () => 'aoa-slime';
  return m;
}
function slimeGlowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(170,255,170,0.95)'); g.addColorStop(0.3, 'rgba(70,255,100,0.5)'); g.addColorStop(1, 'rgba(40,255,80,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function ensureMutant() {
  if (!mutantPromise) mutantPromise = gltfLoader.loadAsync(MUTANT.url).then((g) => {
    const U = { uMelt: { value: 0 }, uGlow: { value: 0 }, uTime: { value: 0 }, uEmis: { value: 1 } }, meshes = [];
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = slimeMaterial(o.material, U); meshes.push(o); } });
    const { bones, poser, rest } = frenRig(g.scene, mutantGroup);
    // slime FX (Lil Mutant's frame): glossy goo puddle (dome + lobes), drips, bubbles, additive ground glow + aura
    const fx = new THREE.Group(); fx.name = 'mutant-slime'; fx.visible = false;
    const goo = new THREE.MeshStandardMaterial({ color: 0x2bd648, emissive: SLIME, emissiveIntensity: 0.75, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.95 });
    const dome = new THREE.SphereGeometry(1, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2), ball = new THREE.SphereGeometry(1, 14, 10);
    const mk = (geo) => { const m = new THREE.Mesh(geo, goo); m.renderOrder = 3; fx.add(m); return m; };
    const tex = slimeGlowTexture();
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    glow.rotation.x = -Math.PI / 2; glow.renderOrder = 2; fx.add(glow);
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x9dffb0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); aura.renderOrder = 4; fx.add(aura);
    const S = { fx, goo, glow, aura, core: mk(dome), lobes: [], drips: [], bubbles: [] };
    for (let i = 0; i < 7; i++) S.lobes.push(mk(dome));
    for (let i = 0; i < 9; i++) S.drips.push(mk(ball));
    for (let i = 0; i < 6; i++) S.bubbles.push(mk(dome));
    // v3: slime globs falling from the sky onto the puddle (own material: they stay opaque while the puddle fades) + splats
    S.skyGoo = goo.clone(); S.sky = []; S.splats = [];
    for (let i = 0; i < 18; i++) { const g1 = new THREE.Mesh(ball, S.skyGoo), g2 = new THREE.Mesh(dome, S.skyGoo); g1.renderOrder = g2.renderOrder = 3; fx.add(g1); fx.add(g2); S.sky.push(g1); S.splats.push(g2); }
    S.beam = itBeamBuild(fx, 0xb8ffc8, 18);
    return { scene: g.scene, bones, rest, poser, U, meshes, S };
  }).catch((e) => { mutantPromise = null; throw e; });
  return mutantPromise;
}
// evaluate Lil Mutant at time t (idle sway) + the melt from the alien's Instant Transmission timings (itFxNow, poseTime)
function mutantAt(t) {
  const c = mutant; if (!c || !state.mutant) return;
  frenReset(c);
  const P = c.poser; P.lift = 0; P.stageQ.copy(stage.quaternion);
  c.scene.position.y = 0; c.scene.scale.set(1, 1, 1); mutantGroup.updateMatrixWorld(true);
  cosmoIdle(P, t + 0.7);
  P.finalize();
  c.scene.position.y = P.lift + (itFxNow ? itFxNow.rise : 0);
  const f = itFxNow, pt = timeOverride ?? poseTime, m = f ? f.melt : 0, gl = f ? f.glow : 0, wob = f ? f.wob : 0;
  const K = itGlowK(); c.U.uMelt.value = m; c.U.uGlow.value = gl; c.U.uTime.value = pt; c.U.uEmis.value = K;
  c.scene.scale.set(1 - wob * 0.5, 1 + wob, 1 - wob * 0.5);
  for (const o of c.meshes) o.castShadow = m < 0.02;
  const al = f ? f.alpha : 1; itFade(c.scene, al); c.scene.visible = al > 0.005;
  const S = c.S; S.fx.visible = !!f && (gl > 0.003 || m > 0.003 || f.beam > 0.003 || (f.pk > 0 && f.pk < 1.4) || f.back > 0.003);
  if (!S.fx.visible) { if (S.beam) S.beam.g.visible = false; return; }
  if (S.beam) itBeamAt(S.beam, f, 0, 0.02, 0, 1.1, K, pt);
  // slime from the sky: globs drop in from above the frame and splat onto the puddle, building Lil Mutant back up
  S.sky.forEach((o, i) => {
    const t0 = 1.95 + i * 0.065, u = (pt - t0) / 0.7, v = (pt - t0 - 0.7) / 0.3, a = i * 2.4 + 0.3, r = 0.04 + 0.13 * ((i * 0.618) % 1), sz = 0.05 + 0.035 * ((i * 0.37) % 1);
    const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.8 + 0.03;
    o.visible = u > 0 && u < 1; if (o.visible) { o.position.set(x, 0.05 + 4.5 * (1 - u * u), z); o.scale.set(sz, sz * (1.4 + 3.5 * u), sz); }
    const sp = S.splats[i]; sp.visible = v > 0 && v < 1; if (sp.visible) { const w = sz * (1.6 + 2.2 * itE(v * 2)); sp.position.set(x, 0, z); sp.scale.set(w, sz * 0.9 * (1 - v), w); }
  });
  S.skyGoo.emissiveIntensity = 0.75 * K;
  const R = 0.06 + 0.4 * itE(m * 1.25 - 0.1), H = 0.045 + 0.02 * Math.sin(pt * 5.3);
  const pv = m > 0.12;                               // puddle: grows under the melting body, shrinks back into the re-forming one
  S.core.visible = pv; S.core.position.set(0, 0, 0.02); S.core.scale.set(R * 0.78, H, R * 0.7);
  S.lobes.forEach((o, i) => { const a = (i / 7) * Math.PI * 2 + 0.5 * Math.sin(i * 2.1), r = R * (0.5 + 0.12 * Math.sin(i * 3.7)), s = R * (0.38 + 0.1 * Math.sin(i * 1.3 + pt * 2.1));
    o.visible = pv; o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r * 0.85 + 0.02); o.scale.set(s, H * 0.75, s); });
  S.goo.opacity = 0.95 * itE((m - 0.08) / 0.15); S.goo.emissiveIntensity = (0.55 + 0.35 * gl) * K;
  S.glow.position.set(0, 0.012, 0.02); S.glow.scale.setScalar(1.1 + 0.6 * m); S.glow.material.opacity = gl * (0.55 + 0.35 * m) * K;
  S.aura.position.set(0, 0.62 * (1 - m) + 0.08, 0.05); S.aura.scale.set(1.0 + 0.4 * m, 1.5 * (1 - m) + 0.35, 1); S.aura.material.opacity = (gl * 0.4 * (1 - 0.5 * m) * (0.85 + 0.15 * Math.sin(pt * 31)) + (f ? f.back * 0.5 : 0)) * K;
  // drips: run off the melting body and fall into the puddle; on the re-form they fly back up into it (time-mirrored)
  S.drips.forEach((o, i) => {
    const a = i * 2.4 + 0.6, y0 = 0.45 + 0.45 * ((i * 0.618) % 1), r0 = 0.13 + 0.05 * ((i * 0.382) % 1);
    const t0 = 1.34 + i * 0.05, u = pt < 2.3 ? pt - t0 : -1;   // (v3: the re-form is fed from the sky instead)
    const y = y0 * (1 - 0.4 * m) - 4.9 * u * u, r = r0 + 0.22 * Math.max(u, 0);
    o.visible = !!f && u > 0 && y > 0.02; if (!o.visible) return;
    const s = 0.022 + 0.014 * ((i * 0.73) % 1);
    o.position.set(Math.cos(a) * r, y, Math.sin(a) * r * 0.8 + 0.04); o.scale.set(s, s * (1.3 + 2.5 * u), s);
  });
  // bubbles: swell and pop on the puddle while it sits
  S.bubbles.forEach((o, i) => {
    const p = (pt * 1.7 + i * 0.37) % 1, a = i * 2.4 + 1.1, r = R * (0.15 + 0.55 * ((i * 0.618) % 1));
    o.visible = m > 0.75 && p < 0.88; if (!o.visible) return;
    const s = (0.012 + 0.03 * p) * itE((m - 0.75) / 0.2);
    o.position.set(Math.cos(a) * r, H * 0.7, Math.sin(a) * r * 0.8 + 0.02); o.scale.set(s, s * 0.8, s);
  });
}
async function setMutant(id) {
  const was = state.mutant; state.mutant = id || null;
  if (!state.mutant) { if (mutant) { mutantGroup.remove(mutant.scene); mutantGroup.remove(mutant.S.fx); } itSide = 0; emit('update'); return; }
  showLoading('Loading Lil Mutant');
  try {
    for (const u of Object.values(IT_SFX)) sfx.preload(u);   // Instant Transmission SFX: warm up while the GLB loads
    mutant = await ensureMutant();
    if (state.mutant) { mutantGroup.add(mutant.scene); mutantGroup.add(mutant.S.fx); mutantTime = 0; mutantAt(0);
      if (!was) { itSide = 0; await setPose(MUTANT.pose); } }   // say hi: Instant Transmission over to the other side of it
  } catch (e) { console.warn('[aoa] Lil Mutant failed', e); toast('Lil Mutant failed to load'); state.mutant = null; }
  hideLoading(); emit('update');
}
// ── [2026-12-04] BAKC dog (Bored Ape Kennel Club holders; Alien Frens tab, own BAKC gate) ──
// Any BAKC token 0–9999: its MML (js/bakc.js) names the fur GLB (shared 33-bone rig + the owner-approved idle_playful_v4 clip,
// 2026-10-23) and its trait GLBs, which are re-bound onto the fur's skeleton by bone name, so the one clip drives the whole dog.
// Nothing is bundled: files load per dog from the private BAKC CDN, cached per file (shared traits load once). The approved
// files are used as they are (no reshaping, natural scale). Same companion pattern as Lil Mutant: lives in `stage`, stands on
// the ground on Lil Mutant's spot (viewer's left, +10 %); with Lil Mutant out too it takes the front-left spot instead. Faces
// the same way as the avatar; the idle is deterministic (exports / recordings sample it like the avatar). No emote, the
// alien keeps its own pose. Holders pick from their own dogs; previews (PREVIEW_UNLOCK) + the keymaster can pick any dog.
// [2026-12-18] user: the dog stands on the avatar's LEFT (screen right, +X) — every spot is Lil Mutant's spot mirrored in X.
const BAKC_SPOT = { offset: [-MUTANT.offset[0], MUTANT.offset[1], MUTANT.offset[2]], front: [0.62, 0, 0.42] };
// portrait phones (Fold folded / 390 px): Lil Mutant's spot falls behind the left rail, so the dog steps in closer (dog only)
BAKC_SPOT.phone = [0.46, 0, -0.18]; BAKC_SPOT.phoneFront = [0.46, 0, -0.18];   // [2026-12-18] mirrored to the avatar's left   // Lil Mutant stays off-frame on phones, so one spot
const bakcPortrait = () => vw() / Math.max(1, vh()) < 0.75;
const bakcSpot = () => (bakcPortrait() ? (state.mutant ? BAKC_SPOT.phoneFront : BAKC_SPOT.phone) : (state.mutant ? BAKC_SPOT.front : BAKC_SPOT.offset));
const bakcGroup = new THREE.Group(); bakcGroup.name = 'bakc'; bakcGroup.position.fromArray(BAKC_SPOT.offset); stage.add(bakcGroup);
let bakcDog = null, bakcTime = 0, bakcReq = 0;
const bakcGlb = new Map();   // file url -> Promise<gltf> (raw; every dog clones from it)
function bakcLoad(url) { if (!bakcGlb.has(url)) bakcGlb.set(url, gltfLoader.loadAsync(url).catch((e) => { bakcGlb.delete(url); throw e; })); const p = bakcGlb.get(url); bakcGlb.delete(url); bakcGlb.set(url, p); return p; }
// keep at most ~60 cached files: the oldest ones the current dog doesn't use are dropped and their GPU data freed
function bakcEvict() {
  const keep = new Set(bakcDog ? bakcDog.urls : []);
  for (const [u, p] of bakcGlb) { if (bakcGlb.size <= 60) break; if (keep.has(u)) continue; bakcGlb.delete(u);
    p.then((g) => g.scene.traverse((o) => { if (!o.isMesh) return; o.geometry?.dispose(); for (const m of [].concat(o.material)) { if (!m) continue; for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); } }), () => {}); }
}
async function buildBakc(id) {
  const m = await bakcMml(id), urls = [m.fur, ...m.parts.map((p) => p.url)];
  const [fur, ...parts] = await Promise.all(urls.map(bakcLoad));
  const scene = SkeletonUtils.clone(fur.scene), bones = collectBones(scene), pivot = new THREE.Group(), lift = new THREE.Group(); pivot.name = 'bakc-' + id; pivot.add(lift); lift.add(scene);
  let missing = 0;
  for (const g of parts) { g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => { if (!o.isSkinnedMesh) return;
      const c = o.clone(); o.matrixWorld.decompose(c.position, c.quaternion, c.scale);
      c.bind(new THREE.Skeleton(o.skeleton.bones.map((b) => bones[b.name] || (missing++, b)), o.skeleton.boneInverses.map((q) => q.clone())), o.bindMatrix.clone());
      lift.add(c); }); }
  if (missing) console.warn(`[aoa] BAKC #${id}: ${missing} trait bones not on the fur rig`);
  pivot.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  const clip = fur.animations.find((a) => a.name === 'idle_playful_v4') || fur.animations[0];
  const mixer = new THREE.AnimationMixer(scene), action = clip ? mixer.clipAction(clip) : null;
  if (action) { action.play(); action.paused = true; }
  // feet traits that reach below the paws (Rollerblades wheels ~4 cm, Flippers ~2 cm): lift the whole dog so its lowest point over
  // the idle cycle sits on the ground (placement only; the files are untouched). Dogs already on the ground get no lift.
  const d = { id, name: m.name, pivot, lift, scene, mixer, action, D: clip ? clip.duration : 1, urls, missing };
  const lows = bakcLows(d, 16, 2), lo = Math.min(...lows); lift.position.y = lo < -0.005 ? -lo : 0;
  return d;
}
// evaluate the dog at time t (looping idle; deterministic)
function bakcAt(t) {
  const d = bakcDog; if (!d || state.bakc == null) return;
  const f = state.body?.basis?.fwd; d.pivot.rotation.y = f ? Math.atan2(f.x, f.z) : 0;
  if (d.action) { d.action.time = ((t % d.D) + d.D) % d.D; d.mixer.update(0); }
}
// lowest skinned vertex (m, dog pivot frame) at n evenly spaced times over the idle cycle (every `step`-th vertex)
function bakcLows(d, n, step) {
  const v = new THREE.Vector3(), inv = new THREE.Matrix4(), out = [];
  for (let k = 0; k < n; k++) { if (d.action) { d.action.time = (k / n) * d.D; d.mixer.update(0); }
    d.pivot.updateMatrixWorld(true); inv.copy(d.pivot.matrixWorld).invert(); let lo = Infinity;
    d.pivot.traverse((o) => { if (!o.isSkinnedMesh) return; const P = o.geometry.attributes.position;
      for (let i = 0; i < P.count; i += step) { v.fromBufferAttribute(P, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (v.y < lo) lo = v.y; } });
    out.push(lo); }
  return out;
}
// QC probe (tests only, no UI): lowest skinned vertex of the dog (m, dog frame = its ground) at n samples over the idle cycle
function bakcProbe(n = 40) {
  const d = bakcDog; if (!d) return null; const v = new THREE.Vector3(), inv = new THREE.Matrix4(), out = [];
  for (let k = 0; k < n; k++) { const t = (k / n) * d.D; if (d.action) { d.action.time = t; d.mixer.update(0); }
    d.pivot.updateMatrixWorld(true); inv.copy(d.pivot.matrixWorld).invert(); let lo = Infinity, hi = -Infinity;
    d.pivot.traverse((o) => { if (!o.isSkinnedMesh) return; const P = o.geometry.attributes.position;
      for (let i = 0; i < P.count; i += 3) { v.fromBufferAttribute(P, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (v.y < lo) lo = v.y; if (v.y > hi) hi = v.y; } });
    out.push([+t.toFixed(2), +lo.toFixed(4), +hi.toFixed(3)]); }
  bakcAt(bakcTime); return out;
}
async function setBakc(id) {
  const req = ++bakcReq;
  if (id == null || id === false || id === '') { state.bakc = null; if (bakcDog) bakcGroup.remove(bakcDog.pivot); emit('update'); return true; }
  const n = Number(id);
  if (!isBakcId(n)) { toast('BAKC numbers are 0–9999'); return false; }
  if (bakcDog && bakcDog.id === n) { state.bakc = n; if (!bakcDog.pivot.parent) bakcGroup.add(bakcDog.pivot); bakcTime = 0; bakcAt(0); emit('update'); return true; }
  showLoading(`Loading BAKC #${n}`);
  try {
    const d = await buildBakc(n);
    if (req !== bakcReq) return false;   // a newer pick won
    if (bakcDog) bakcGroup.remove(bakcDog.pivot);
    bakcDog = d; state.bakc = n; bakcGroup.add(d.pivot); bakcTime = 0; bakcAt(0); bakcEvict();
    return true;
  } catch (e) { console.warn('[aoa] BAKC failed', e); if (req === bakcReq) toast(e.missing ? `BAKC #${n} has no 3D dog` : `BAKC #${n} failed to load`); return false; }
  finally { hideLoading(); emit('update'); }
}
// who may load which dog: previews (everything unlocked) + the keymaster: any dog (own dogs listed first); BAKC holders: their own dogs
const bakcAny = () => true;   // [2026-12-18] BAKC dogs open for everyone: no lock, no wallet needed (was previews / keymaster / own dogs only)
async function bakcChoices() {
  const own = wallet.address && (bakcAny() || wallet.gateOk('bakc')) ? await bakcOwned(wallet.address) : [];
  return { any: bakcAny(), own };
}
async function summonBakc() {
  const c = await bakcChoices(), id = c.own[0] ?? (c.any ? BAKC.showcase : null);
  if (id == null) { toast(wallet.gateOk('bakc') ? 'Could not read your BAKC dogs. Try again.' : 'BAKC holders only 🐶'); return false; }
  return setBakc(id);
}
async function pickBakc(n) {
  n = Number(n); if (!isBakcId(n)) { toast('BAKC numbers are 0–9999'); return false; }
  const c = await bakcChoices(); if (!c.any && !c.own.includes(n)) { toast(`BAKC #${n} isn't in your wallet`); return false; }
  return setBakc(n);
}
// Instant Transmission body + FX: the body (+ its parts, skinned to it) moves to the landing spot while invisible and is
// squeezed into a thin vertical streak on the vanish / arrival (after the ref); flashes + ground rings on both spots,
// a flickering energy spark at the fingertips during the hold. Lives in `stage`, so AR / recordings get it too.
const itFxG = new THREE.Group(); itFxG.name = 'it-fx'; itFxG.visible = false; stage.add(itFxG);
let ITX = null;
const itLanding = () => { if (!(state.mutant && mutant)) return [0, 0]; const s = mutantSpot(); return [2 * s[0], 2 * s[2]]; };
// leaving the emote after the jump (finished → `next`, or another pose picked) keeps the alien where he landed
function itLeave(next) {
  // v3: the emote ends with both beamed up and rematerialized on their default spots, so the side no longer flips
}
function itBuild() {
  const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const streak = cv(64, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(160,230,255,0)'); g.addColorStop(0.42, 'rgba(200,245,255,0.8)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(0.58, 'rgba(200,245,255,0.8)'); g.addColorStop(1, 'rgba(160,230,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-in'; const v = x.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.15, 'rgba(0,0,0,1)'); v.addColorStop(0.85, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = v; x.fillRect(0, 0, w, h); });
  const flare = cv(128, 128, (x, w) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(210,248,255,0.75)'); g.addColorStop(0.6, 'rgba(120,220,255,0.22)'); g.addColorStop(1, 'rgba(100,200,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  const ring = cv(128, 128, (x, w) => { const g = x.createRadialGradient(64, 64, 34, 64, 64, 64); g.addColorStop(0, 'rgba(180,240,255,0)'); g.addColorStop(0.75, 'rgba(200,245,255,0.9)'); g.addColorStop(1, 'rgba(150,230,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  const spr = (map, color, order) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.renderOrder = order; itFxG.add(m); return m; };
  const plane = (map) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; itFxG.add(m); return m; };
  return { spots: [0, 1].map(() => ({ streak: spr(streak, 0xffffff, 5), flare: spr(flare, 0xd8f6ff, 5), ring: plane(ring) })), spark: spr(flare, 0xc8f4ff, 6), halo: spr(flare, 0x8fe3ff, 6), back: spr(flare, 0xd8f6ff, 5), beam: itBeamBuild(itFxG, 0xbfefff, 26) };
}
const itV = new THREE.Vector3(), itV2 = new THREE.Vector3();
function itAt() {
  const b = state.body; if (!b) return;
  const fx = !mixer && state.pose === MUTANT.pose ? b.poser.itFx : null; itFxNow = fx;
  itSfxTick(fx);                                                          // Instant Transmission SFX (pose-clock synced)
  const L = itLanding(), a = itSide, sd = fx && fx.move ? 1 - a : a;
  b.scene.position.set(sd * L[0], fx ? fx.rise : 0, sd * L[1]);
  const al = fx ? fx.alpha : 1; itFade(b.scene, al); for (const p of state.parts.values()) if (p.scene) itFade(p.scene, al);
  const s = fx ? Math.max(fx.s, 1e-4) : 1; b.scene.scale.set(s, fx ? fx.stretch : 1, s); b.scene.updateMatrixWorld(true);
  itFxG.visible = !!fx; if (!fx) return;
  if (!ITX) ITX = itBuild();
  const lo = -stage.position.y, pt = timeOverride ?? poseTime, K = itGlowK(), pk = perfK();   // pk: performer height / alien height (1 for every alien)
  [[a, fx.out, pt - 1.3], [1 - a, fx.in, pt - 1.95]].forEach(([side, e, u], i) => {
    const o = ITX.spots[i], x = side * L[0], z = side * L[1] + 0.06;
    o.streak.position.set(x, lo + 1.0 * pk, z); o.streak.scale.set((0.05 + 0.5 * e * (1 - Math.min(1, Math.abs(u) * 3))) * pk, (2.3 + 0.6 * e) * pk, 1); o.streak.material.opacity = Math.min(1, e * 1.3) * K;
    o.flare.position.set(x, lo + 0.95 * pk, z + 0.05); o.flare.scale.set((0.5 + 1.1 * e) * pk, (0.8 + 1.6 * e) * pk, 1); o.flare.material.opacity = e * 0.75 * K;
    const rr = itE(u / 0.45); o.ring.position.set(x, lo + 0.02, z - 0.06); o.ring.scale.setScalar((0.3 + 1.6 * rr) * pk); o.ring.material.opacity = u > 0 ? (1 - rr) * 0.7 * K : 0;
  });
  // fingertip spark (between the index + middle tips, in stage space)
  const ti = b.bones.index_03_l, tm = b.bones.middle_03_l;
  if (ti && tm && fx.fl > 0.002) {
    ti.getWorldPosition(itV); tm.getWorldPosition(itV2); itV.add(itV2).multiplyScalar(0.5); stage.worldToLocal(itV);
    ITX.spark.visible = ITX.halo.visible = true;
    ITX.spark.position.copy(itV); ITX.spark.scale.setScalar((0.07 + 0.05 * fx.fl) * pk); ITX.spark.material.opacity = Math.min(1, fx.fl * 1.2) * K;
    ITX.halo.position.copy(itV); ITX.halo.scale.setScalar((0.22 + 0.12 * fx.fl) * pk); ITX.halo.material.opacity = fx.fl * 0.45 * K;
  } else ITX.spark.visible = ITX.halo.visible = false;
  // v3 beam-up on the landing spot, then the rematerialize flash back on his own spot
  itBeamAt(ITX.beam, fx, (1 - a) * L[0], (1 - a) * L[1] + 0.02, lo, 1.7 * pk, K, pt);
  ITX.back.visible = fx.back > 0.003; ITX.back.position.set(a * L[0], lo + 0.95 * pk, a * L[1] + 0.1); ITX.back.scale.set((0.5 + 0.6 * fx.back) * pk, (1.2 + 1.2 * fx.back) * pk, 1); ITX.back.material.opacity = fx.back * 0.6 * K;
}
// [2026-11-18] Kamehameha FX: a blue ki ball between the cupped palms (grows while charging, energy specks drawn in), then a
// white flash + shock ring at the palms and a big blue beam along the arms (camera-facing core + glow, rings along it so it
// still reads end-on), plus a blue light on the body. Everything is anchored to the REAL palm / shoulder bones every frame
// (no group scale) and sized by perfK, so it fits aliens and the taller BAYC frens. Pure function of the pose clock and only
// while 'kamehameha' is the pose: any other selection hides it (Record / re-tap restart it from frame 0 with the clock).
const KM_POSE = 'kamehameha';
const kmFxG = new THREE.Group(); kmFxG.name = 'km-fx'; kmFxG.visible = false; stage.add(kmFxG);
const kmLight = new THREE.PointLight(0x5aaeff, 0, 3.5, 2); kmLight.name = 'km-light'; stage.add(kmLight);   // always in the scene (intensity 0 when off: no shader recompile)
let KMX = null;
function kmBuild() {
  const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const flare = cv(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(225,250,255,0.92)'); g.addColorStop(0.5, 'rgba(90,215,255,0.38)'); g.addColorStop(1, 'rgba(30,140,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
  const ring = cv(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 30, 64, 64, 64); g.addColorStop(0, 'rgba(150,230,255,0)'); g.addColorStop(0.72, 'rgba(210,248,255,0.95)'); g.addColorStop(1, 'rgba(70,190,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
  const bolt = cv(128, 32, (x, w, h) => { x.strokeStyle = 'rgba(235,252,255,1)'; x.lineWidth = 2.2; x.shadowColor = 'rgba(120,220,255,1)'; x.shadowBlur = 5; x.beginPath(); x.moveTo(4, h / 2);
    for (let i = 1; i <= 8; i++) x.lineTo(4 + i * (w - 8) / 8, h / 2 + (i < 8 ? ((i * 7919) % 13 - 6) * 1.6 : 0)); x.stroke(); });   // a little jagged arc (crackle)
  const beamT = (kind) => { const t = cv(512, 128, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h);
      if (kind === 'core') { g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.18, 'rgba(230,252,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(0.82, 'rgba(230,252,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); return; }
      if (kind === 'glow') { g.addColorStop(0, 'rgba(10,90,255,0)'); g.addColorStop(0.25, 'rgba(20,140,255,0.45)'); g.addColorStop(0.5, 'rgba(60,200,255,0.9)'); g.addColorStop(0.75, 'rgba(20,140,255,0.45)'); g.addColorStop(1, 'rgba(10,90,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); return; }
      // 'field': jagged swirling cyan / blue energy (sheared tongues along the beam, ragged top + bottom edges)
      for (let i = 0; i < 70; i++) { const x0 = (i * 137) % w, len = 40 + (i * 61) % 120, y0 = h / 2 + (((i * 0.618) % 1) - 0.5) * h * 0.9, th = 4 + (i * 29) % 10, sh = (((i * 0.37) % 1) - 0.5) * 40;
        x.fillStyle = i % 3 ? `rgba(0,${110 + (i * 37) % 80},255,${0.35 + ((i * 0.41) % 1) * 0.45})` : `rgba(90,225,255,${0.3 + ((i * 0.53) % 1) * 0.35})`;
        x.beginPath(); x.moveTo(x0, y0); x.lineTo(x0 + len * 0.5, y0 - th + sh * 0.3); x.lineTo(x0 + len, y0 + sh); x.lineTo(x0 + len * 0.5, y0 + th + sh * 0.3); x.closePath(); x.fill();
        if (x0 + len > w) { x.save(); x.translate(-w, 0); x.beginPath(); x.moveTo(x0, y0); x.lineTo(x0 + len * 0.5, y0 - th + sh * 0.3); x.lineTo(x0 + len, y0 + sh); x.lineTo(x0 + len * 0.5, y0 + th + sh * 0.3); x.closePath(); x.fill(); x.restore(); } }
      x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.12, 'rgba(0,0,0,0.6)'); g.addColorStop(0.5, 'rgba(0,0,0,1)'); g.addColorStop(0.88, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillRect(0, 0, w, h); });
    t.wrapS = THREE.RepeatWrapping; return t; };
  const add = (o, order) => { o.renderOrder = order; kmFxG.add(o); return o; };
  const sm = (map, color, order) => add(new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })), order);
  const quad = (map, order) => { const g = new THREE.PlaneGeometry(1, 1, KM_SEG, 1); g.translate(0.5, 0, 0);   // x 0..1 along the beam
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));   // per-vertex fade along the beam (1 = untouched)
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); m.matrixAutoUpdate = false; m.frustumCulled = false; return add(m, order); };
  const rm = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ring, color: 0xbff2ff, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })), 7);
  return { core: sm(flare, 0xffffff, 9), glow: sm(flare, 0x7fe0ff, 8), outer: sm(flare, 0x2a8cff, 6), flash: sm(flare, 0xeefcff, 10), tip: sm(flare, 0x9fe6ff, 8),
    specks: Array.from({ length: 12 }, () => sm(flare, 0xd6f6ff, 8)), arcs: Array.from({ length: 7 }, () => sm(bolt, 0xdff8ff, 9)), rings: Array.from({ length: 8 }, () => sm(ring, 0x7fdcff, 6)),
    bField: quad(beamT('field'), 6), bField2: quad(beamT('field'), 6), bGlow: quad(beamT('glow'), 5), bCore: quad(beamT('core'), 8), shock: rm };
}
const kmV = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3()), _kmM = new THREE.Matrix4();
function kmPalm(b, s, out) {   // palm centre: between the wrist and the middle knuckle (real bones), stage space
  const h = b.bones[`hand_${s}`], m = b.bones[`middle_01_${s}`]; if (!h || !m) return null;
  h.getWorldPosition(out); m.getWorldPosition(kmV[5]); out.lerp(kmV[5], 0.55); return stage.worldToLocal(out);
}
const KM_SEG = 24;
// [2026-11-19] aliens: the beam's back end fades in over `fade` (world units) from the palms instead of starting on a hard cut
// (additive blending: vertex colour 0 = invisible). fade 0 = colour 1 everywhere (Tclaws: unchanged look).
function kmBeamFade(q, len, fade) {
  const c = q.geometry.attributes.color, p = q.geometry.attributes.position; if (q.userData.fade === fade && q.userData.len === len) return;
  q.userData.fade = fade; q.userData.len = len;
  for (let i = 0; i < c.count; i++) { const x = p.getX(i) * len, k = fade > 0 ? Math.min(1, x / fade) : 1, v = k * k * (3 - 2 * k); c.setXYZ(i, v, v, v); }
  c.needsUpdate = true;
}
function kmBeamQuad(q, o, d, len, wid, cam, op, scroll, flip = 1) {   // quad along d from o, turned about the beam axis to face the camera
  const mid = kmV[3].copy(o).addScaledVector(d, len * 0.5), side = kmV[4].copy(cam).sub(mid).cross(d);
  if (side.lengthSq() < 1e-8) side.set(0, 1, 0).cross(d); side.normalize(); const n = mid.copy(d).cross(side);
  _kmM.makeBasis(kmV[2].copy(d).multiplyScalar(len), side.multiplyScalar(wid * flip), n); _kmM.setPosition(o); q.matrix.copy(_kmM); q.matrixWorldNeedsUpdate = true;
  q.material.opacity = op; q.visible = op > 0.003; if (q.material.map) { q.material.map.repeat.x = Math.max(1, len / (wid * 2.2)); q.material.map.offset.x = scroll; }
}
const kmRnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };   // per-frame jitter (deterministic)
let kmFxNow = null, kmShake = 0;
function kmAt() {
  const b = state.body, on = !!b && !mixer && state.pose === KM_POSE;
  const pt = timeOverride ?? poseTime, f = on ? kmState(pt) : null; kmFxNow = f; kmShake = 0;
  kmSfxTick(on);
  kmFxG.visible = on && (f.ball > 0.002 || f.beam > 0.002 || f.fire > 0.002); kmLight.intensity = 0;
  if (!kmFxG.visible) return;
  if (!KMX) KMX = kmBuild();
  b.scene.updateMatrixWorld(true);
  const pl = kmPalm(b, 'l', kmV[0]), pr = kmPalm(b, 'r', kmV[1]); if (!pl || !pr) { kmFxG.visible = false; return; }
  const C = pl.clone().add(pr).multiplyScalar(0.5), pk = perfK(), K = itGlowK();
  if (b.poser.kmBallOff) C.copy(stage.worldToLocal(stage.localToWorld(C.clone()).add(b.poser.kmBallOff)));   // aliens: ball centred in the gap between the hands
  const ua = b.bones.upperarm_l, ub = b.bones.upperarm_r, sh = new THREE.Vector3();
  if (ua && ub) { ua.getWorldPosition(sh); ub.getWorldPosition(kmV[2]); sh.add(kmV[2]).multiplyScalar(0.5); stage.worldToLocal(sh); } else sh.copy(C).add(new THREE.Vector3(0, 0.3, -0.3));
  const d = C.clone().sub(sh); d.y *= 0.3; d.normalize();                                    // fires along the arms (kept near level)
  const cam = camera.getWorldPosition(new THREE.Vector3()); stage.worldToLocal(cam);
  const X = KMX, fr = Math.floor(pt * 30), fl = 0.8 + 0.2 * Math.sin(pt * 53) * Math.sin(pt * 19 + 1), pulse = 0.5 + 0.5 * Math.sin(pt * 14);
  // ball: a tiny white-hot core that grows into a big cyan sphere with a crackling edge → the huge muzzle ball while firing
  const bk = f.ball, firing = f.beam > 0.01, br = (0.012 + 0.11 * bk * bk + (firing ? 0.12 * f.beam : 0)) * pk * (0.92 + 0.16 * pulse);
  const Cb = C.clone().addScaledVector(d, f.kt * 0.05 * pk);
  X.core.position.copy(Cb); X.core.scale.setScalar(br * 1.25); X.core.material.opacity = Math.min(1, 0.4 + bk * 1.4) * K;
  X.glow.position.copy(Cb); X.glow.scale.setScalar(br * (firing ? 2.3 : 3.0) * fl); X.glow.material.opacity = Math.min(1, bk * 1.2) * (firing ? 0.7 : 0.9) * K;
  X.outer.position.copy(Cb); X.outer.scale.setScalar(br * (firing ? 3.4 : 5.5) * (0.9 + 0.2 * fl)); X.outer.material.opacity = bk * (firing ? 0.3 : 0.45) * K;
  X.specks.forEach((m, i) => {   // energy drawn into the ball while charging
    const u = (pt * 1.4 + i / X.specks.length) % 1, r = (0.42 * (1 - u) + 0.03) * pk, a = i * 2.39996, e = i * 1.3;
    m.visible = f.chg > 0.02 && !firing; if (!m.visible) return;
    m.position.set(Cb.x + r * Math.cos(a) * Math.cos(e), Cb.y + r * Math.sin(e) * 0.8, Cb.z + r * Math.sin(a) * Math.cos(e));
    m.scale.setScalar(0.03 * pk * (0.6 + u)); m.material.opacity = f.chg * Math.sin(Math.PI * u) * 0.9 * K;
  });
  X.arcs.forEach((m, i) => {     // crackling edge: short jagged arcs flicking around the rim, re-rolled every frame
    const on2 = (f.chg > 0.25 || firing) && kmRnd(i, fr) > 0.35; m.visible = on2; if (!on2) return;
    const a = kmRnd(i + 9, fr) * Math.PI * 2, e = (kmRnd(i + 17, fr) - 0.5) * 2.4, r = br * (1.05 + 0.5 * kmRnd(i + 3, fr));
    m.position.set(Cb.x + r * Math.cos(a) * Math.cos(e), Cb.y + r * Math.sin(e), Cb.z + r * Math.sin(a) * Math.cos(e));
    m.material.rotation = a + Math.PI / 2 + (kmRnd(i, fr + 1) - 0.5); const L = Math.min(br, 0.07 * pk) * (0.9 + 0.8 * kmRnd(i + 5, fr)); m.scale.set(L, L * 0.22, 1); m.material.opacity = (0.55 + 0.45 * kmRnd(i + 7, fr)) * K;
  });
  // the shot: flash + shock ring at the palms
  X.flash.visible = f.fire > 0.003; X.flash.position.copy(Cb); X.flash.scale.setScalar((0.4 + 1.1 * f.fire) * pk); X.flash.material.opacity = f.fire * 0.85 * K;
  const su = (pt - KM_FIRE) / 0.6, sk = su > 0 && su < 1;
  X.shock.visible = sk; if (sk) { X.shock.position.copy(Cb).addScaledVector(d, 0.12 * pk); X.shock.lookAt(kmV[2].copy(X.shock.position).add(d)); X.shock.scale.setScalar((0.3 + 2.2 * itE(su)) * pk); X.shock.material.opacity = (1 - su) * 0.9 * K; }
  // the beam: thick (dwarfs the hands), blown-out white core, two counter-scrolling jagged cyan fields + a wide glow
  const L = 7 * f.len, w = (0.4 + 0.05 * Math.sin(pt * 37) + 0.03 * (kmRnd(1, fr) - 0.5)) * pk * (0.3 + 0.7 * f.beam), o = Cb.clone().addScaledVector(d, 0.04 * pk), Lm = Math.max(L, 1e-3);
  kmBeamQuad(X.bGlow, o, d, Lm, w * 2.5, cam, f.beam * 0.45 * K, -pt * 1.5);
  kmBeamQuad(X.bField, o, d, Lm, w * 1.9, cam, f.beam * 0.9 * K, -pt * 6.5);
  kmBeamQuad(X.bField2, o, d, Lm, w * 1.55, cam, f.beam * 0.7 * K, -pt * 4.3 + 0.37, -1);
  kmBeamQuad(X.bCore, o, d, Lm, w * 0.75, cam, f.beam * K, -pt * 2);
  { const soft = true, fw = Math.min(Lm * 0.5, 0.55 * pk);   // [2026-11-23] preview: same soft beam / muzzle glow for BAYC as aliens (was off for coll==='bayc')
    kmBeamFade(X.bGlow, Lm, fw * 1.15); kmBeamFade(X.bField, Lm, fw); kmBeamFade(X.bField2, Lm, fw); kmBeamFade(X.bCore, Lm, fw * 0.8);
    if (soft && firing) { X.glow.scale.setScalar(br * 3.2 * fl); X.outer.scale.setScalar(br * 4.6 * (0.9 + 0.2 * fl)); X.outer.material.opacity = Math.max(X.outer.material.opacity, f.beam * 0.42 * K); } }
  X.tip.visible = f.beam > 0.003 && f.len < 0.999; X.tip.position.copy(o).addScaledVector(d, L); X.tip.scale.setScalar(w * 3.5); X.tip.material.opacity = f.beam * K;
  X.rings.forEach((m, i) => {   // energy rings racing down the beam (read as a tube from any angle, end-on too)
    const u = ((pt - KM_FIRE) * 1.3 + i / X.rings.length) % 1, at = u * L;
    m.visible = f.beam > 0.003 && at > 0.25 * pk; if (!m.visible) return;
    m.position.copy(o).addScaledVector(d, at); m.scale.setScalar(w * (2.3 + 0.7 * Math.sin(i * 1.7 + pt * 9))); m.material.opacity = f.beam * 0.25 * (1 - u) * K;
  });
  // blue light on the face / chest: grows with the ball, blazes while firing
  kmLight.position.copy(Cb).addScaledVector(d, 0.06 * pk).add(kmV[2].set(0, 0.12 * pk, 0)); kmLight.intensity = (0.9 * bk * bk + 2.2 * f.beam + 3 * f.fire) * pk * pk * K;
  // camera: subtle rumble while charging, violent erratic shake for the whole beam hold (render-only, see kmCamApply)
  kmShake = 0.0025 * f.chg + 0.022 * f.beam + 0.03 * f.fire;
}
// render-only camera shake (like the NUKE's camApply): offsets the camera in its own right / up plane, restored after the frame
const _kmCam = { p: new THREE.Vector3(), q: new THREE.Quaternion(), on: false };
function kmCamApply() {
  if (!(kmShake > 0) || timeOverride != null) return;   // (also in Record: the shake is part of the clip)
  const t = poseTime, n = (k) => Math.sin(t * (47 + k * 13) + k) * 0.5 + Math.sin(t * (91 + k * 7) + k * 2.1) * 0.3 + (kmRnd(k, Math.floor(t * 40)) - 0.5) * 0.4;
  const dist = camera.position.distanceTo(controls.target), a = kmShake * dist;
  _kmCam.p.copy(camera.position); _kmCam.q.copy(camera.quaternion); _kmCam.on = true;
  camera.position.addScaledVector(kmV[0].set(1, 0, 0).applyQuaternion(camera.quaternion), n(1) * a).addScaledVector(kmV[1].set(0, 1, 0).applyQuaternion(camera.quaternion), n(2) * a);
  camera.rotateZ(n(3) * kmShake * 0.6); camera.updateMatrixWorld(true);
}
function kmCamRestore() { if (!_kmCam.on) return; camera.position.copy(_kmCam.p); camera.quaternion.copy(_kmCam.q); camera.updateMatrixWorld(true); _kmCam.on = false; }
// Kamehameha SFX (ORIGINAL, procedurally synthesized with numpy: tools/kamehameha/km_sfx.py → assets/sfx/km_charge.mp3 +
// km_fire.mp3; no AI). Cues on the pose clock: charge hum + crackle from 0.4 s, blast + beam roar on the shot. Same sfx.js
// rules as Instant Transmission: silent before a gesture, when muted / paused / in exports; restarts with the pose clock.
const KM_SFX = { charge: 'assets/sfx/km_charge.mp3', fire: 'assets/sfx/km_fire.mp3' };
const KM_CUES = [[0.35, 'charge', 0.6, 2.3], [KM_FIRE - 0.03, 'fire', 0.75, 3.1]];   // [cue s, sound, gain, audible length s]
let kmSfx = null;
function kmSfxStop(f = 0.1) { if (kmSfx) { for (const h of kmSfx.h) h?.stop(f); kmSfx = null; } }
function kmSfxTick(fxOn) {
  const on = fxOn && timeOverride == null && !state.paused && !recHold && !sfx.muted, pt = poseTime;
  if (kmSfx && (!on || pt + 0.05 < kmSfx.t)) kmSfxStop(on ? 0.1 : 0.12);   // pose left / paused / muted / restarted (loop wrap, Record, re-tap)
  if (!on || !sfx.ready) return;
  if (!kmSfx) { const i = KM_CUES.findIndex((c) => c[0] + c[3] > pt + 0.05); kmSfx = { t: pt, i: i < 0 ? KM_CUES.length : i, h: [] }; }   // joining mid-sound (unmute / unpause): play it from the current offset
  const sp = state.speed || 1;
  while (kmSfx.i < KM_CUES.length && KM_CUES[kmSfx.i][0] <= pt + 0.06) {
    const [c, k, g] = KM_CUES[kmSfx.i++];
    const h = sfx.play(KM_SFX[k], { when: Math.max(0, (c - pt) / sp), offset: Math.max(0, pt - c), gain: g }); if (h) kmSfx.h.push(h);
  }
  kmSfx.t = pt; kmSfx.h = kmSfx.h.filter((h) => !h.dead);
}
// Instant Transmission SFX (ORIGINAL, procedurally synthesized: tools/mutant/sfx_synth.py → assets/sfx/it_*.mp3). Cues on
// the pose clock (itState timings): metallic "shwing" on the vanish (1.32) + the reappear (1.95), melt squelch 1.38, a wet
// splat per sky glob landing (2.65 + i·0.065, 18 globs), re-form slurp 2.72, beam-up hum + sparkle 3.9 (zap = it_zap_v4, beam = it_beam_v2, water-like slime _v3). Slime cues only with Lil Mutant out. Scheduled ~60 ms ahead on the AudioContext clock; silent before a user gesture
// (js/sfx.js; tapping the Lil Mutant card unlocks it), when muted ('aoa:sfx' = 'off' / ?sfx=0), paused, or in evalAt/exports.
const IT_SFX = Object.fromEntries(['zap_v4', 'melt_v3', 'splat1_v3', 'splat2_v3', 'splat3_v3', 'slurp_v3', 'beam_v2'].map((k) => [k, `assets/sfx/it_${k}.mp3`]));
const IT_CUES = [[1.32, 'zap_v4', 0.5], [1.38, 'melt_v3', 0.5, 1], [1.95, 'zap_v4', 0.45], [2.72, 'slurp_v3', 0.42, 1], [3.9, 'beam_v2', 0.45],
  ...Array.from({ length: 18 }, (_, i) => [2.65 + i * 0.065, `splat${(i % 3) + 1}_v3`, 0.2 + 0.12 * ((i * 0.618) % 1), 1])].sort((x, y) => x[0] - y[0]);
let itSfx = null;
function itSfxTick(fx) {
  const on = !!fx && timeOverride == null && !state.paused && !recHold && !sfx.muted, pt = poseTime;
  if (itSfx && (!on || pt + 0.05 < itSfx.t)) { for (const h of itSfx.h) h.stop(0.25); itSfx = null; }   // pose left / paused / muted / restarted
  if (!on || !sfx.ready) return;
  if (!itSfx) { const i = IT_CUES.findIndex((c) => c[0] >= pt - 0.03); itSfx = { t: pt, i: i < 0 ? IT_CUES.length : i, h: [] }; }
  const sp = state.speed || 1;
  while (itSfx.i < IT_CUES.length && IT_CUES[itSfx.i][0] <= pt + 0.06) {
    const [c, k, g, m] = IT_CUES[itSfx.i++]; if (m && !(state.mutant && mutant)) continue;
    const h = sfx.play(IT_SFX[k], { when: Math.max(0, (c - pt) / sp), offset: Math.max(0, pt - c), gain: g }); if (h) itSfx.h.push(h);
  }
  itSfx.t = pt; itSfx.h = itSfx.h.filter((h) => !h.dead);
}
// v3 beam-up (alien-UFO style): a light column from the sky, a ground glow, and glowing particles the body dissolves into,
// drifting up and out of the frame. The body itself rises (fx.rise) and fades (itFade on all its materials).
let itBeamTex = null;
function itBeamBuild(parent, color, n) {
  if (!itBeamTex) { const cv = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    itBeamTex = { col: cv((x) => { const h = x.createLinearGradient(0, 0, 128, 0); h.addColorStop(0, 'rgba(255,255,255,0)'); h.addColorStop(0.2, 'rgba(255,255,255,0.35)'); h.addColorStop(0.5, 'rgba(255,255,255,1)'); h.addColorStop(0.8, 'rgba(255,255,255,0.35)'); h.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = h; x.fillRect(0, 0, 128, 128);
      x.globalCompositeOperation = 'destination-in'; const v = x.createLinearGradient(0, 0, 0, 128); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.5, 'rgba(0,0,0,0.55)'); v.addColorStop(0.97, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0.6)'); x.fillStyle = v; x.fillRect(0, 0, 128, 128); }),
      dot: cv((x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }) }; }
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
  const g = new THREE.Group(); g.name = 'it-beam'; g.visible = false; parent.add(g);
  const cone = new THREE.Sprite(new THREE.SpriteMaterial({ map: itBeamTex.col, color, ...add })); cone.center.set(0.5, 0); cone.scale.set(0.8, 7, 1); cone.renderOrder = 3; g.add(cone);
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: itBeamTex.dot, color, ...add })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.015; disc.renderOrder = 2; g.add(disc);
  const parts = []; for (let i = 0; i < n; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: itBeamTex.dot, color, ...add })); m.renderOrder = 5; g.add(m); parts.push(m); }
  return { g, cone, disc, parts };
}
function itBeamAt(B, f, x, z, lo, hTop, K, pt) {
  B.g.visible = f.beam > 0.003 || (f.pk > 0 && f.pk < 1.4); if (!B.g.visible) return;
  B.g.position.set(x, lo, z);
  B.cone.material.opacity = f.beam * 0.75 * K * (0.9 + 0.1 * Math.sin(pt * 41)); B.cone.visible = f.beam > 0.003;
  B.disc.scale.setScalar(0.9 + 0.2 * Math.sin(pt * 7)); B.disc.material.opacity = f.beam * 0.6 * K;
  B.parts.forEach((m, i) => {
    const k = f.pk - 0.35 * ((i * 0.618) % 1); m.visible = k > 0 && k < 1; if (!m.visible) return;
    const r = 0.1 + 0.16 * ((i * 0.73) % 1) + 0.04 * k, a = i * 2.4 + k * 3;
    m.position.set(Math.cos(a) * r, 0.1 + hTop * ((i * 0.382) % 1) + f.rise + k * 1.8, Math.sin(a) * r);
    m.scale.setScalar(0.03 + 0.03 * ((i * 0.31) % 1)); m.material.opacity = Math.sin(Math.PI * k) * K;
  });
}
// fade a model (all its materials) to `a`: originals are kept and restored at a = 1
function itFade(root, a) {
  root.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (!m) continue;
    if (a < 0.999) { if (!m.userData.itO) { m.userData.itO = { t: m.transparent, o: m.opacity, d: m.depthWrite }; m.transparent = true; m.needsUpdate = true; }
      m.opacity = m.userData.itO.o * a; m.depthWrite = a > 0.5; }
    else if (m.userData.itO) { const o0 = m.userData.itO; m.transparent = o0.t; m.opacity = o0.o; m.depthWrite = o0.d; delete m.userData.itO; m.needsUpdate = true; } } });
}
// ── Fusion Dance (LEGENDARY · AoA whales): a mirrored twin of the alien + the fusion flash ──
// The twin is a SkeletonUtils clone of the current body (same skin) with the visible wearables re-skinned onto its bones,
// posed every frame by its own Poser with the mirrored keys (fdApply(..., true)). It splits out of the alien in a small
// flash, dances mirrored, and disappears inside the white-out of the fusion burst: one alien remains, on its own spot.
// Shares no materials state (never faded), so special skins stay intact; the flash is dimmed under bloom like IT.
const FUSION = { pose: 'fusion-dance', mid: [-0.06, 1.75] };            // dance centre: m to screen-right, m away from the camera (in frame, clear of the cards)
const fdGroup = new THREE.Group(); fdGroup.name = 'fusion'; fdGroup.visible = false; stage.add(fdGroup);
let fdTwin = null, FDX = null, fdYaw = null, fdYawT = Infinity;
// v5: the two dancers are the user's fused-form GLBs at their native height (no scaling): daima1 dances in the alien's slot,
// daima2 in the twin's. They replace the alien (and the twin) from the split flash until the fusion white-out, then the
// user's own alien is back. Preloaded when the emote starts (the first play waits up to 6 s for them at t=0); if either
// GLB fails, or isn't ready, that play is the v4 one (alien + mirrored twin).
const FD_HOLD = 4.85, FD_GLOW = 0.1, FD_DANCERS = ['daima1.glb', 'daima2.glb'], FD_IN = 0.15, FD_OUT = 5.05, FD_GAP = 0.07, FD_DOPTS = { leanK: 0.75, headK: 0.3, fistUp: 0.26, fistZ: 0, fistOut: 0, fistHi: 0.2, fistArch: 0.35, point: 40, pointT: 0.75, armUp: 25, armZ: 0.8, foreTilt: 0, archK: 0.25, b: { armUp: -10, armZ: 0.6, clavDrop: -10, clavFwd: 30, headNod: -10, headYaw: 10 } };   // pointing at the partner before the Ha: each hand stays ≥7 cm off the centre line (no overlapping arms)
// regular (shipping default): the user's alien + its mirror twin dance (v4 arch, fists high), hold the Ha until the white-out,
// then ONE fused result appears at random (daima1 / daima2, 50/50 per play) at native height in the centre, in the idle stance;
// both GLBs preload during the dance; if the pick failed to load, the user's alien stays. ?fdmode=daima = the v6 daima dancers.
const FD_MODE = new URLSearchParams(location.search).get('fdmode') === 'daima' ? 'daima' : 'regular';
let fdPick = 'a';
const FD_ROPTS = { rPoint: 10, pointT: 0.75, rPointY: 0.015, rGap: -0.004 }; // regular: per-pair fdApply tweaks for the alien + twin (v4 arch; 8:17 AM: overhead hands POINT 👉👈, index tips meet 10° above the line; 9:36 AM: natural v4 arm/hand orientation, no forearm roll — the REAL index straightens toward the partner from where it sits)
const fdDA = new THREE.Group(); fdDA.name = 'fusion-a'; fdDA.visible = false; stage.add(fdDA);
let fdD = null, fdUse = false, fdSwapped = false, fdWait = 0, fdToast = false;
// v5 sound (ORIGINAL, tools/sfx/fusion_sfx.py): procedural whooshes / 'HA!' impact / white-out boom + a two-voice Piper-TTS
// 'Fuuu… sion… HA!' shout; both tracks start at emote t=0 (played from the current offset). Shared sfx.js rules: silent until
// a user gesture unlocks audio, muted by localStorage 'aoa:sfx' = 'off' / ?sfx=0; stops on pose change / pause / scrub.
// 10:07 AM: natural pre-flash bed (tools/sfx/fusion_sfx_natural.py): footsteps from the rig's real landings (√(2gh)), hand-speed air; impact + boom kept.
// The file is normalised to ≈ -1 dBTP (no clipping), so the cue gain is 0.795 (was 0.6) → the impact + boom play at their old level.
const FD_SFX = { sfx: 'assets/sfx/fusion_sfx_natural_v1.mp3' }, FD_SFX_GAIN = 0.795, FD_SFX_END = 6.2;
// regular reveal: ki charge-up as the fused result appears (aura in the daima's own Glow.001 emissive colour; teal on the alien fallback)
// + Nana's approved ki-float SFX (nana_kf_rise / _ignite / _loop, see fdSfxTick), through sfx.js (respects mute)
const FD_KI0 = 5.45, FD_KI_END = 6.95, FD_KI_TEAL = new THREE.Color(0x2fe6d0);   // aura: flares at FD_KI0, holds, fades 6.95 → 7.2 (emote end → back to the alien)
// [2026-11-13] BAYC fused reveal: Ki-Charge clock is shifted so the stand happens inside the white-out and he is
// already hovering (tKi ≥ KF_STAND+KF_RISE) as the flash fades around 5.6 s. Shared by kiFloat + kiAuraClock.
const FD_BAYC_KI_SHIFT = 5.6 - (KF_STAND + KF_RISE);   // 3.6
// ki charge SFX = Nana's approved ki-float set (KF_SFX, same files/gains pattern as kfSfxTick): rise → ignite (hit ~ the flare) → quiet loop while the aura holds
const FD_KIS = { rise: 4.98, ignite: 5.57, loop: 6.0, loopStart: 0.25 };
let fdKi = null, fdAura = null;   // (voice shout dropped: whooshes / contact impact / white-out boom only)
let fdSnd = null;
function fdSfxStop() { if (fdSnd) { for (const h of fdSnd) h?.stop(0.3); fdSnd = null; } if (fdKi) { for (const h of fdKi) h?.stop(0.25); fdKi = null; } }
let fdLastT = -1;
function fdSfxTick(on, t) {
  if (t + 0.05 < fdLastT) { fdSfxStop(); fdKi = null; }   // [2026-10-24] looped / restarted → replay the emote's sound from 0
  fdLastT = t;
  if (!on || timeOverride != null || state.paused || recHold || sfx.muted) return fdSfxStop();
  if (FD_MODE === 'regular' && !fdKi && sfx.ready && t >= FD_KIS.rise - 0.05 && t < FD_KI_END) { const A = FD_KIS, lt = t - A.loop, h = [];
    if (t < A.rise + 1.2) h.push(sfx.play(KF_SFX.rise, { when: Math.max(0, A.rise - t), offset: Math.max(0, t - A.rise), gain: 0.7 }));
    if (t < A.ignite + 0.08) h.push(sfx.play(KF_SFX.ignite, { when: Math.max(0, A.ignite - t), offset: Math.max(0, t - A.ignite), gain: 0.8, maxLate: 0.2 }));
    h.push(sfx.play(KF_SFX.loop, { loop: true, loopStart: A.loopStart, loopEnd: A.loopStart + KF_LOOP, when: Math.max(0, -lt), offset: A.loopStart + (lt > 0 ? lt % KF_LOOP : 0), gain: 0.55, fadeIn: 0.5 }));
    fdKi = h; }
  if (fdKi && fdKi.length && t >= FD_KI_END) { for (const h of fdKi) h?.stop(0.25); fdKi = []; }   // fades out with the aura (stays [] → no restart this play)
  if (fdSnd || !sfx.ready || t > FD_SFX_END || (FD_MODE === 'daima' && !fdD && t < 0.1 && performance.now() - fdWait < 6000)) return;   // (daima mode: waiting at t=0 for the dancers)
  fdSnd = [sfx.play(FD_SFX.sfx, { offset: t, gain: FD_SFX_GAIN })];
}
// [2026-10-25] phone crash fix (Fusion Dance on boneyard-deck, AoA #656): both 11 MB fused GLBs (8 × 1000² textures each,
// ≈ 42 MB of GPU memory per model with mipmaps) used to load at once and upload in the single frame of the white-out on top
// of the Boneyard + bloom → GPU memory spike → WebGL context lost (white flash, 'LOADING', grey models while the Boneyard
// reloaded; a second loss at the next reveal left the canvas frozen). Now: the regular reveal loads ONLY this play's pick,
// uploads its textures one per frame right after loading (long before the flash, same full-size textures), and the
// model that isn't on stage gives its GPU memory back (texture / geometry dispose: the parsed GLB stays cached, so a later
// play re-uploads it without a download). Leaving Fusion Dance frees both.
const fdMk = (g, group) => {
  prepMeshes(g.scene);
  // the GLBs' outline glow = an inverted-hull shell with the 'Glow.001' material (black base, emissive × KHR emissive_strength
  // 25.6 on daima1 / 15.6 on daima2, picked up by the bloom): user asked for 10% of it → emissiveIntensity × 0.1 (own copy)
  g.scene.traverse((o) => { if (o.isMesh && /^Glow/.test(o.material?.name || '')) { o.material = o.material.clone(); o.material.userData.fdGlow0 = o.material.emissiveIntensity; if (!g.fdGlowC) g.fdGlowC = o.material.emissive.clone(); o.material.emissiveIntensity *= FD_GLOW; } });
  const ry = group.rotation.y, gp = group.position.clone(); group.rotation.y = 0; group.position.set(0, 0, 0); group.updateMatrixWorld(true);
  const rig = frenRig(g.scene, group); group.add(g.scene); group.rotation.y = ry; group.position.copy(gp); group.updateMatrixWorld(true);
  return { scene: g.scene, glowC: g.fdGlowC || null, ...rig };
};
const fdDPs = {};
const fdReady = () => !!fdD && !fdD.failed && (FD_MODE === 'daima' ? !!(fdD.a && fdD.b) : true);
function fdEnsureDancers(pick = 'a') {
  for (const u of [...Object.values(FD_SFX), ...Object.values(KF_SFX)]) sfx.preload(u);
  fdD ||= { a: null, b: null };
  const keys = FD_MODE === 'daima' ? ['a', 'b'] : [pick];
  const ps = keys.map((k) => (fdDPs[k] ||= loadGLB(GLB_URL(FD_DANCERS[k === 'a' ? 0 : 1])).then((g) => {
    if (fdD[k]) return fdD[k];
    const R = fdD[k] = fdMk(g, k === 'a' ? fdDA : fdGroup); if (k === 'b') R.scene.visible = false; if (FD_MODE === 'daima' || k === fdPick) fdWarm(R);   // a stale pick stays off the GPU
    console.log('[aoa] fusion model ready', FD_DANCERS[k === 'a' ? 0 : 1]); return R;
  }).catch((e) => { delete fdDPs[k]; console.warn('[aoa] fusion GLB failed', FD_DANCERS[k === 'a' ? 0 : 1], e?.message || e); return null; })));
  return Promise.all(ps).then(() => {
    if (FD_MODE === 'daima') { if (!(fdD.a && fdD.b)) { fdD.failed = true; console.warn('[aoa] fusion dancers failed, alien + twin instead'); return; }
      const o = window.__fdOpts || FD_DOPTS; fdD.a.poser.fdOpts = { ...o, ...o.a }; fdD.b.poser.fdOpts = { ...o, ...o.b }; }
    if (window.__fdOpts || window.__fdTest) window.__fdD = fdD;
  });
}
const fdTexOf = (R) => { const out = new Set(); R.scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m) for (const v of Object.values(m)) if (v?.isTexture) out.add(v); }); return [...out]; };
function fdWarm(R) {   // one texture upload per frame (no burst), skipped once the model was freed again
  const list = fdTexOf(R); R.gpu = true; let i = 0;
  const step = () => { if (!R.gpu || i >= list.length) return; try { renderer.initTexture(list[i++]); } catch {} requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function fdFree(R) {
  if (!R || !R.gpu) return; R.gpu = false;
  R.scene.traverse((o) => { if (o.isMesh) o.geometry?.dispose(); }); for (const t of fdTexOf(R)) t.dispose();
}
const fdQ = new THREE.Quaternion(), fdUp = new THREE.Vector3(0, 1, 0);
const fdV = new THREE.Vector3(), fdV2 = new THREE.Vector3();
const fdPartsKey = () => [state.body?.file, ...[...state.parts.entries()].filter(([s, p]) => p.scene && p.file !== GOCHAIN.slotFile && !state.hidden.has(s)).map(([s, p]) => s + ':' + p.file)].join('|');
function fdBuildTwin() {
  const b = state.body; if (fdTwin) fdGroup.remove(fdTwin.scene);
  const sp = b.scene.position.clone(), ss = b.scene.scale.clone(); b.scene.position.set(0, 0, 0); b.scene.scale.set(1, 1, 1);
  const root = SkeletonUtils.clone(b.scene); b.scene.position.copy(sp); b.scene.scale.copy(ss);
  const bones = collectBones(root);
  for (const [k, r] of Object.entries(b.rest)) if (bones[k]) { bones[k].quaternion.copy(r.q); bones[k].position.copy(r.p); }
  for (const [slot, p] of state.parts) {                             // wearables: same geometry/material, the twin's bones
    if (!p.scene || p.file === GOCHAIN.slotFile || state.hidden.has(slot)) continue;
    p.scene.traverse((o) => { if (!o.isSkinnedMesh || !o.visible) return;
      const m = new THREE.SkinnedMesh(o.geometry, o.material); m.bindMode = o.bindMode; m.castShadow = o.castShadow; m.frustumCulled = false; m.renderOrder = o.renderOrder;
      m.bind(new THREE.Skeleton(o.skeleton.bones.map((x) => bones[x.name] || x), o.skeleton.boneInverses.map((q) => q.clone())), o.bindMatrix.clone());
      root.add(m); });
  }
  root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  const rig = frenRig(root, fdGroup); fdGroup.add(root);
  return { scene: root, ...rig, body: b.scene, key: fdPartsKey() };
}
function fdBuildFx() {
  const cv = (w, draw) => { const c = document.createElement('canvas'); c.width = c.height = w; draw(c.getContext('2d'), w); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const rad = (stops) => cv(128, (x, w) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(([o, c]) => g.addColorStop(o, c)); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  const core = rad([[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,252,235,0.95)'], [0.75, 'rgba(255,240,190,0.5)'], [1, 'rgba(255,230,150,0)']]);
  const glow = rad([[0, 'rgba(255,255,240,1)'], [0.2, 'rgba(255,236,150,0.8)'], [0.55, 'rgba(255,190,80,0.25)'], [1, 'rgba(255,170,60,0)']]);
  const rays = cv(256, (x, w) => { x.translate(128, 128); for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2 + (i % 3) * 0.07, L = 70 + ((i * 37) % 58), wd = 0.03 + ((i * 13) % 5) * 0.012;
      const g = x.createLinearGradient(0, 0, Math.cos(a) * L, Math.sin(a) * L); g.addColorStop(0, 'rgba(255,250,220,0.95)'); g.addColorStop(1, 'rgba(255,200,120,0)'); x.fillStyle = g;
      x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a - wd) * L, Math.sin(a - wd) * L); x.lineTo(Math.cos(a + wd) * L, Math.sin(a + wd) * L); x.closePath(); x.fill(); } });
  const ring = rad([[0, 'rgba(255,240,180,0)'], [0.62, 'rgba(255,240,180,0)'], [0.82, 'rgba(255,248,215,0.95)'], [1, 'rgba(255,220,150,0)']]);
  const spr = (map, color, add, order) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, depthTest: order < 8, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false })); m.renderOrder = order; m.visible = false; fdGroup.add(m); return m; };
  const gring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ring, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); gring.rotation.x = -Math.PI / 2; gring.renderOrder = 2; gring.visible = false; fdGroup.add(gring);
  return { split: spr(glow, 0xfff4c8, true, 6), spark: spr(glow, 0xffffff, true, 7), halo: spr(glow, 0xffd27a, true, 7), rays: spr(rays, 0xffefc0, true, 8), glow: spr(glow, 0xffe9a8, true, 8), core: spr(core, 0xffffff, false, 9), wide: spr(rays, 0xfff0d0, true, 8), ring: gring };
}
const fdMinV = new THREE.Vector3(); let fdFootDY = 0;
function fdMinY(root) { let y0 = Infinity; root.traverse((o) => { if (!o.isSkinnedMesh || !o.visible || /^Glow/.test(o.material?.name || '')) return; const n = o.geometry.attributes.position.count;
  for (let i = 0; i < n; i++) { o.getVertexPosition(i, fdMinV); fdMinV.applyMatrix4(o.matrixWorld); if (fdMinV.y < y0) y0 = fdMinV.y; } }); return y0 === Infinity ? 0 : y0; }
function fdBuildAura(parent = stage, name = 'fusion-ki') {   // [2026-10-24] also builds Nana's gold ki shell (kiNanaShell)
  const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const dot = cv(32, 32, (x) => { const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); });
  const grp = new THREE.Group(); grp.name = name; grp.visible = false; parent.add(grp);
  // 360° anime ki aura: lathe shells (wide at the body, pointed flame crown) with scrolling flame tongues in a shader,
  // additive, both faces: the far wall (inner faces) is full strength, the near wall (outer faces toward the camera) is
  // faint except at the silhouette (fresnel), so the face/body read clearly through the front
  const prof = [[0.26, 0], [0.36, 0.12], [0.40, 0.4], [0.37, 0.75], [0.27, 1.0], [0.14, 1.18], [0.02, 1.3]].map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(prof, 48);
  const sh = (lay) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color() }, uA: { value: 0 }, uFront: { value: 0.22 }, uLay: { value: lay } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT, uA, uFront, uLay; uniform vec3 uC; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float u = vUv.x * 9.0 + uLay * 3.7, y = vUv.y;
        float sway = 0.35 * sin(y * 7.0 - uT * 5.0 + uLay * 2.0);
        float tongue = clamp(0.5 + 0.5 * sin((u + sway) * 6.2831), 0.0, 1.0);
        float nz = n(vec2(u * 1.6, y * 5.0 - uT * (3.2 + uLay))) * 0.6 + n(vec2(u * 3.4, y * 11.0 - uT * 6.0)) * 0.4;
        float top = 0.45 + 0.5 * tongue * nz + 0.15 * nz;            // flame tips at different heights
        float a = smoothstep(0.0, 0.06, y) * (1.0 - smoothstep(top - 0.25, top, y)) * (0.35 + 0.65 * pow(tongue, 1.5)) * (0.55 + 0.6 * nz);
        float rim = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.6);   // clamped: phone GPUs can give dot() a hair over 1, and pow(negative) = NaN (bloom turned it into black blocks)
        a *= gl_FrontFacing ? mix(uFront, 1.0, rim) : 1.0;            // near wall subtle (silhouette edges stronger)
        vec3 col = mix(uC, vec3(1.0), 0.18 + 0.3 * (1.0 - y) * nz);
        gl_FragColor = vec4(col * a * uA, 1.0); }` });
  const shells = [0, 1].map((i) => { const m = new THREE.Mesh(geo, sh(i)); m.renderOrder = 3 + i; m.frustumCulled = false; grp.add(m); return m; });
  const sparks = Array.from({ length: 28 }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false })); m.renderOrder = 5; grp.add(m); return m; });
  return { grp, shells, sparks };
}
function fdAuraAt(t, pos, height, color) {
  if (!fdAura) fdAura = fdBuildAura();
  // flare up ~0.35 s (overshoot), settle to a steady ~85-90% with a gentle flicker, HOLD while the daima is on stage, quick fade 6.95 → 7.2
  const A = fdAura, k = t - FD_KI0, env = itE(k / 0.35) * (1 - 0.12 * itE((k - 0.35) / 0.5)) * (1 - itE((t - FD_KI_END) / 0.25)) * (1 + 0.05 * Math.sin(t * 17) * itE((k - 0.35) / 0.3));
  A.grp.visible = env > 0.004; if (!A.grp.visible) return;
  A.grp.position.copy(pos); A.grp.rotation.y = 0;
  const c = color.clone(), mx = Math.max(c.r, c.g, c.b) || 1; c.multiplyScalar(1 / mx);   // full-brightness hue of the glow
  const H = height || 1.5, sc = 0.85 + 0.15 * Math.min(1, env);
  A.shells.forEach((m, i) => { const r = H * (i ? 0.92 : 1.0) * sc; m.scale.set(r, H * (i ? 1.0 : 1.08) * sc, r); m.rotation.y = i ? -t * 0.6 : t * 0.4;
    const u = m.material.uniforms; u.uT.value = t; u.uC.value.copy(c); u.uA.value = env * (i ? 0.55 : 0.75) * itGlowK(); });
  A.sparks.forEach((p, i) => { const ph = ((k * (0.8 + (i % 5) * 0.15) + i * 0.137) % 1 + 1) % 1, a = i * 2.39996 + k * 0.3, r = H * (0.26 + 0.1 * ((i * 0.618) % 1)) * (1 - 0.5 * ph);
    p.position.set(Math.cos(a) * r, 0.04 + ph * H * 1.3, Math.sin(a) * r); p.scale.setScalar(0.03 + 0.03 * (1 - ph)); p.material.color.copy(c).lerp(new THREE.Color(1, 1, 1), 0.5); p.material.opacity = Math.min(1, env) * Math.sin(Math.PI * ph) * itGlowK(); });
}
function fusionAt() {
  const b = state.body, on = !!b && !mixer && state.pose === FUSION.pose;
  fdGroup.visible = on; if (!on) { if (b && b.scene.rotation.y) { b.scene.rotation.y = 0; b.scene.updateMatrixWorld(true); } fdYawT = Infinity; fdSfxStop(); fdDA.visible = false; if (fdAura) fdAura.grp.visible = false; if (fdSwapped) { fdSwapped = false; applyVisibility(); } if (fdD) { fdFree(fdD.a); fdFree(fdD.b); } return; }
  const t = timeOverride ?? poseTime, fx = fdState(t), q = fdParams(t), K = itGlowK();
  const reg = FD_MODE === 'regular', tH = reg ? Math.min(t, FD_HOLD) : t, qH = reg ? fdParams(tH) : q, fxH = reg ? fdState(tH) : fx;   // regular: the pair HOLDS the Ha from FD_HOLD to the white-out
  if (!fdTwin || fdTwin.body !== b.scene || fdTwin.key !== fdPartsKey()) fdTwin = fdBuildTwin();
  if (!FDX) FDX = fdBuildFx();
  // the pair dances on a line parallel to the screen (same depth, same size) and faces the camera like the refs: the yaw
  // that turns stage +x onto the camera's right is taken once per play (re-taken when the clock goes back / restarts)
  if (t < fdYawT) { const r = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).applyQuaternion(stage.quaternion.clone().invert()); fdYaw = Math.atan2(-r.z, r.x);
    fdPick = window.__fdPick || (Math.random() < 0.5 ? 'a' : 'b');
    if (FD_MODE !== 'daima' && fdD) fdFree(fdD[fdPick === 'a' ? 'b' : 'a']);           // the other fused model gives its GPU memory back
    if (state.coll !== 'bayc' && state.coll !== 'botb') { fdEnsureDancers(fdPick); if (fdD?.[fdPick] && !fdD[fdPick].gpu) fdWarm(fdD[fdPick]); }   // [2026-11-13] BAYC fren: no alien fused form (see RS)
    fdUse = fdReady(); fdWait = performance.now(); fdSfxStop(); }
  if (!fdUse && t < 0.1 && fdReady()) fdUse = true;            // the dancers are only switched on at the start of a play
  if (FD_MODE === 'daima' && !fdD && t < 0.1 && timeOverride == null && performance.now() - fdWait < 6000) { poseTime = 0; if (!fdToast) { fdToast = true; toast('Loading the fusion dancers…'); } }
  fdSfxTick(true, t);
  fdYawT = t;
  const e = itE(t / 0.55) * (1 - itE((t - 5.0) / 0.55)), yaw = fdYaw * e;   // drift onto the dance line and back to the alien's spot
  const u = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), v = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  // re-solve the main alien in the turned frame (same keys as updatePoseBody ran, plus the yaw)
  const baycKi = (state.coll === 'bayc' || state.coll === 'botb') && t >= FD_OUT;
  const tKi = Math.max(0, t - FD_BAYC_KI_SHIFT);   // [2026-11-13] BAYC: fused reveal = HIM doing Ki-Charge (stand in the flash, hovering as it fades)
  b.scene.rotation.y = yaw; b.scene.position.set(0, 0, 0); b.scene.updateMatrixWorld(true);
  { const P = b.poser; resetPose(); P.lift = 0; P.stageQ.copy(stage.quaternion).multiply(fdQ.setFromAxisAngle(fdUp, yaw)); stage.updateMatrixWorld(true);
    P.gcCarry = null; P.itFx = null;
    if (baycKi) kiFloat(P, tKi);
    else { if (reg) P.fdOpts = window.__fdROpts || FD_ROPTS; fdApply(P, tH, false); }
    P.finalize(); stage.position.y = P.lift; stage.updateMatrixWorld(true); }
  // fingertip contact: measure how far the inner index tip reaches along the dance line
  const tip = stage.worldToLocal(b.bones.index_03_l.getWorldPosition(fdV)), reach = tip.dot(u) + 0.02;
  const d = baycKi ? 0 : Math.max(qH.d + (reach - qH.d) * fxH.ha, reach + FD_GAP * (1 - fxH.ha)) * (1 - fxH.merge) * (reg ? 1 - itE((t - FD_OUT) / 0.3) : 1);   // regular: the alien (fallback) slides to the centre under the white-out
  if (!baycKi) fdLegs(b.poser, tH, false, d, qH);                           // plant the feet against the measured spacing
  const c = u.clone().multiplyScalar(FUSION.mid[0] * e).addScaledVector(v, -FUSION.mid[1] * e), cx = c.x, cz = c.z;
  b.scene.position.copy(c).addScaledVector(u, -d); b.scene.updateMatrixWorld(true);
  // v5 dancers: each solved like the alien / the twin on its own rig, each placed from its OWN fingertip reach (different
  // arm lengths), so the index tips (and the overhead fists, aimed at the centre) meet at the centre line
  const dz = !reg && fdUse && fdD?.a && state.coll !== 'bayc' && state.coll !== 'botb' ? fdD : null; let dB = d;
  // [2026-11-13] owner: 'fusion dance is 2 tclaws': with a BAYC fren performer the pair is him + his own twin (the twin is always a
  // clone of the current body) and the white-out leaves HIM, not the alien fused form (daima1/2)
  const RS = reg && t >= FD_OUT && state.coll !== 'bayc' && state.coll !== 'botb' && fdD && !fdD.failed ? fdD[fdPick] : null;
  if (RS && !RS.gpu) fdWarm(RS);   // regular: the fused result (null → the alien stays)
  if (RS) { dB = 0; const PR = RS.poser, g = RS === fdD.a ? fdDA : fdGroup; g.position.copy(c); g.rotation.y = yaw; g.updateMatrixWorld(true);
    frenReset(RS); PR.lift = 0; PR.stageQ.copy(stage.quaternion).multiply(fdQ.setFromAxisAngle(fdUp, yaw)); fdApply(PR, Math.max(t, 5.6), false); PR.finalize();
    // grounding: the daima lives in `stage`, which carries the ALIEN's held-crouch lift (≈ -0.17 m), and its own pose lift is not
    // applied → measure its lowest skinned vertex (world) every frame and shift the group so the soles sit on the deck (world y 0)
    g.updateMatrixWorld(true); g.position.y += (0 - fdMinY(RS.scene)) / (stage.matrixWorld.elements[5] || 1); g.updateMatrixWorld(true); fdFootDY = window.__fdFootDY = g.position.y; }
  if (dz) {
    const A = dz.a, PA = A.poser, B2 = dz.b, PB = B2.poser, sq = () => fdQ.setFromAxisAngle(fdUp, yaw);
    fdDA.position.set(0, 0, 0); fdDA.rotation.y = yaw; fdDA.updateMatrixWorld(true);
    // v6: the dancers HOLD the Ha pose from FD_HOLD until the white-out (no release / slide together: no head or inner-arm collisions)
    const tD = Math.min(t, FD_HOLD), qD = fdParams(tD), fxD = fdState(tD);
    frenReset(A); PA.lift = 0; PA.stageQ.copy(stage.quaternion).multiply(sq()); fdApply(PA, tD, false); PA.finalize();
    const ra = stage.worldToLocal(A.bones.index_03_l.getWorldPosition(fdV)).dot(u) + 0.02, dA = Math.max(qD.d + (ra - qD.d) * fxD.ha, ra + FD_GAP * (1 - fxD.ha)) * (1 - fxD.merge);
    fdLegs(PA, tD, false, dA, qD);
    fdDA.position.copy(c).addScaledVector(u, -dA); fdDA.updateMatrixWorld(true);
    fdGroup.position.set(0, 0, 0); fdGroup.rotation.y = yaw; fdGroup.updateMatrixWorld(true);
    frenReset(B2); PB.lift = 0; PB.stageQ.copy(stage.quaternion).multiply(sq()); fdApply(PB, tD, true, dA); PB.finalize();
    const rb = 0.02 - stage.worldToLocal(B2.bones.index_03_r.getWorldPosition(fdV)).dot(u); dB = Math.max(qD.d + (rb - qD.d) * fxD.ha, rb + FD_GAP * (1 - fxD.ha)) * (1 - fxD.merge);
    frenReset(B2); fdApply(PB, tD, true, dB); PB.finalize();
  }
  const show = !!dz && t >= FD_IN && t < FD_OUT, hideA = show || !!RS;
  fdDA.visible = show || (!!RS && RS === fdD.a); if (fdD?.b) fdD.b.scene.visible = show || (!!RS && RS === fdD.b);
  if (hideA !== fdSwapped) { fdSwapped = hideA; if (hideA) { b.scene.visible = false; for (const p of state.parts.values()) p.scene.visible = false; } else applyVisibility(); }
  // twin: mirrored pose on its own rig, on the other side of the centre
  const tw = fdTwin; tw.scene.visible = !dz && t > 0.04 && fx.twin > 0.02 && t < 5.1;
  frenReset(tw); const P2 = tw.poser; P2.lift = 0; P2.stageQ.copy(stage.quaternion);
  P2.stageQ.multiply(fdQ.setFromAxisAngle(fdUp, yaw));
  fdGroup.position.copy(c).addScaledVector(u, dB); if (RS && RS === fdD.b) fdGroup.position.y = fdFootDY; fdGroup.rotation.y = yaw; fdGroup.updateMatrixWorld(true);   // (daima2 lives in fdGroup: keep its grounding)
  if (!dz) { if (reg) P2.fdOpts = window.__fdROpts || FD_ROPTS; fdApply(P2, tH, true, d); P2.finalize(); }
  // FX live in fdGroup (twin frame): convert stage points into it
  const toG = (v) => fdGroup.worldToLocal(stage.localToWorld(v));
  const F = FDX, pt = t;
  F.split.visible = fx.split > 0.01; if (F.split.visible) { F.split.position.copy(toG(fdV.copy(c).addScaledVector(u, -d * 0.5).addScaledVector(v, 0.2).setY(1.0))); F.split.scale.setScalar(0.8 + 1.4 * fx.split); F.split.material.opacity = fx.split * 0.85 * K; }
  const tb = dz ? dz.a.bones.index_03_l : b.bones.index_03_l;
  const mid = toG(fdV2.copy(c).addScaledVector(v, stage.worldToLocal(tb.getWorldPosition(fdV)).dot(v) + 0.05).setY(stage.worldToLocal(tb.getWorldPosition(fdV)).y)).clone();
  F.spark.visible = F.halo.visible = fx.spark > 0.01;
  if (F.spark.visible) { const fl = 0.85 + 0.15 * Math.sin(pt * 53); F.spark.position.copy(mid); F.spark.scale.setScalar((0.12 + 0.18 * fx.spark) * fl); F.spark.material.opacity = Math.min(1, fx.spark * 1.3) * K;
    F.halo.position.copy(mid); F.halo.scale.setScalar(0.4 + 0.5 * fx.spark); F.halo.material.opacity = fx.spark * 0.6 * K; }
  const B = fx.burst; F.core.visible = F.glow.visible = F.rays.visible = F.wide.visible = B > 0.005;
  if (B > 0.005) { const c = mid.clone(); c.y = Math.max(c.y, 1.05);
    F.core.position.copy(c); F.core.scale.setScalar(0.5 + 2.1 * B); F.core.material.opacity = Math.min(1, B * 1.15);                      // opaque white-out (hides the swap)
    F.glow.position.copy(c); F.glow.scale.setScalar(1.5 + 3.5 * B); F.glow.material.opacity = B * 0.9 * K;
    F.rays.position.copy(c); F.rays.scale.setScalar(1.4 + 3.4 * B); F.rays.material.rotation = pt * 0.9; F.rays.material.opacity = B * 0.85 * K;
    F.wide.position.copy(c); F.wide.scale.setScalar(2.5 + 2.5 * B); F.wide.material.rotation = -pt * 0.5 + 0.4; F.wide.material.opacity = B * 0.45 * K; }
  const r = fx.ring; F.ring.visible = r > 0 && r < 1;
  if (F.ring.visible) { F.ring.position.copy(toG(fdV.set(cx, 0.02 - stage.position.y, cz))); F.ring.scale.setScalar(0.4 + 4.2 * itE(r)); F.ring.material.opacity = (1 - r) * 0.8 * K; }
  // regular reveal: ki charge around the fused result (or the alien when the pick failed)
  // [2026-11-13] BAYC fren: no daima / teal fdAura — the real Ki-Charge aura (kiAuraAt, fitted to his height) is the reveal FX
  if (reg && t >= FD_KI0 - 0.05 && state.coll !== 'bayc' && state.coll !== 'botb') { const RZ = RS || null, ht = RZ ? (RZ === fdD.a ? 1.52 : 1.43) : 1.6;
    fdAuraAt(t, RZ ? (RZ === fdD.a ? fdDA : fdGroup).position : b.scene.position, ht, RZ?.glowC || FD_KI_TEAL); window.__fdKiC = '#' + (RZ?.glowC || FD_KI_TEAL).getHexString(); } else if (fdAura) fdAura.grp.visible = false;
  if (baycKi) kiAuraAt(tKi, { afterFusion: true });
}
let mixer = null, activeAction = null;
function stopClip() { if (mixer) { mixer.stopAllAction(); mixer.uncacheRoot(mixer.getRoot()); } mixer = null; activeAction = null; }
function danceClip(id) {
  const b = state.body, gm = GM_POSES.find((d) => d.id === id), def = gm || DANCES.find((d) => d.id === id); if (!b || !def) return null;
  if (!b.baked.has(id)) { const t0 = performance.now(); b.baked.set(id, withDetached(() => (gm ? bakeSpline(def, b) : bakeDance(def, b)))); console.log('[aoa] baked', id, Math.round(performance.now() - t0) + 'ms'); }
  return b.baked.get(id);
}
const isGmId = (id) => GM_POSES.some((d) => d.id === id);
const isClipId = (id) => id === 'yuga-idle' || id.startsWith('clip-') || id.startsWith('dance-') || isGmId(id);
// ── GM mug prop: loaded once (own loader call, separate from the token GLB cache), parented to the body's hand_l
// only while a GM pose is active; removed on every other pose.
let mugPromise = null, mugHolder = null;
function ensureMug() {
  if (!mugPromise) mugPromise = gltfLoader.loadAsync(GM_MUG_URL).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    const holder = new THREE.Group(); holder.name = 'gm-mug';
    holder.position.fromArray(MUG_OFFSET.posCm.map((v) => v / 100));
    holder.rotation.set(...MUG_OFFSET.rotDeg.map((d) => THREE.MathUtils.degToRad(d)));
    holder.add(g.scene); return holder;
  }).catch((e) => { mugPromise = null; throw e; });
  return mugPromise;
}
function detachMug() { if (mugHolder?.parent) mugHolder.parent.remove(mugHolder); }
async function attachMug() {
  const holder = await ensureMug(); mugHolder = holder;
  const hand = state.body?.bones.hand_l;
  if (!hand || !isGmId(state.pose)) return detachMug();
  if (holder.parent !== hand) hand.add(holder);
  mugFit(holder);
}
let oneShotRoot = null;   // [2026-10-25] the one-shot emote (gc-puton) that handed over to the current pose → RECORD replays it
async function setPose(id) {
  oneShotRoot = null;
  itLeave();
  const wasKiSolo = state.pose === KI_SOLO, prev = state.pose;
  // [2026-11-13] Ki-Charge ↔ GM Sip / GM Sleepy Idle: keep the aura (either order). Re-tapping the ACTIVE card toggles
  // it off (pose stays). Any other emote or pose still fully resets FX.
  if (id === prev && isKiGmId(id) && kiCarry) {
    kiCarry = false; kiLit = false;
    kiAura.visible = false; if (ASH) ASH.grp.visible = false;
    if (kfSfx) { for (const h of kfSfx.h) h?.stop(0.05); kfSfx = null; }
    needRender(8); updateLabels(); refreshPosePanel(); emit('update'); return;
  }
  if (id === prev && isKiGmId(id) && !kiCarry) {
    if (id === KI_SOLO) { kiCarry = true; kiCarryT = poseTime; kiLit = false; needRender(8); kfSfxTick(); updateLabels(); refreshPosePanel(); emit('update'); return; }
    // re-tap a GM emote with aura off: fall through and restart the sip (existing behaviour)
  }
  if (isKiGmId(id) && isKiGmId(prev)) { if (id === KI_SOLO) kiCarry = true; }
  else if (isKiGmId(id)) { kiCarry = id === KI_SOLO; kiCarryT = 0; kiLit = false; }
  else { kiCarry = false; kiLit = false; kiCarryT = 0; if (kfSfx) { for (const h of kfSfx.h) h?.stop(0.05); kfSfx = null; } }
  if (prev === KM_POSE || id === KM_POSE) kmSfxStop(0.05);   // [2026-11-18] Kamehameha: leaving / re-tapping cuts its sound at once (not on the next frame)
  state.pose = id;
  if (id === KI_SOLO) for (const u of Object.values(KF_SFX)) sfx.preload(u);   // Ki-Charge SFX: warm up
  if (id === KM_POSE) for (const u of Object.values(KM_SFX)) sfx.preload(u);   // Kamehameha SFX: warm up
  stopClip();
  if (isGmId(id)) { try { await attachMug(); } catch (e) { console.warn('[aoa] mug failed', e); toast('Mug failed to load'); } }
  else detachMug();
  if (POSES.find((p) => p.id === id)?.needsGochain && state.body && state.coll !== 'bayc' && state.coll !== 'botb' && state.parts.get('chain')?.file !== GOCHAIN.slotFile) {   // [2026-11-13] BAYC fren: the alien GOchain is not fitted to apes, the emote plays without it   // put-on emote: wear the GOchain first
    try { await setSlot('chain', GOCHAIN.slotFile); } catch (e) { console.warn('[aoa] GOchain wear failed', e); }
  }
  // [2026-11-23] BAYC only: wear + fit the GOchain over the turtleneck. Does not use setSlot (alien wardrobe path stays as-is).
  // [2026-12-04] apes have no chain of their own, so Point at Chain wears the GOchain too (BAYC only; aliens point at their own chain as before)
  if ((POSES.find((p) => p.id === id)?.needsGochain || id === 'gc-point') && state.body && state.coll === 'bayc') {
    try { await wearBaycGochain(); } catch (e) { console.warn('[aoa] BAYC GOchain wear failed', e); }
  }
  if (state.pose !== id) return;   // a newer pose was picked while the mug (or the GOchain) loaded
  poseTime = 0;
  if (isClipId(id)) {
    try {
      const clip = id === 'yuga-idle' ? await ensureYugaIdle() : (id.startsWith('dance-') || isGmId(id)) ? danceClip(id) : state.clips.find((c) => c.id === id)?.clip;
      if (clip && state.body) { resetPose(); mixer = new THREE.AnimationMixer(state.body.scene); activeAction = mixer.clipAction(clip); activeAction.setLoop(THREE.LoopRepeat, Infinity).play(); }
    } catch (e) { console.warn('[aoa] clip failed', e); toast('Clip failed to load'); state.pose = 'idle'; }
  }
  if ((id === KI_SOLO) !== wasKiSolo && state.body) frameCamera();   // [2026-10-27] Ki-Charge: frame the hover headroom (and back)
  updateLabels();
  refreshPosePanel();
  if (!id.startsWith('ar-')) history.replaceState(null, '', `?${buildQuery()}`);   // armory locomotion poses stay out of the URL
  emit('update');
}
function resetPose() {
  const b = state.body; if (!b) return;
  for (const [k, r] of Object.entries(b.rest)) { const bone = b.bones[k]; bone.quaternion.copy(r.q); bone.position.copy(r.p); }
}
const clock = new THREE.Clock();
let poseTime = 0, timeOverride = null;
function updatePose(dt) {
  const b = state.body; if (!b) return;
  withDetached(() => {
  if (chesp && state.chesp) { chespTime += dt; chespAt(timeOverride ?? chespTime); }
  if (state.body) state.body.scene.scale.set(1, 1, 1);   // Instant Transmission squash: pose on an unscaled body
  updatePoseBody(dt);
  gcRigUpdate(dt);
  chespGroup.position.y = CHESP.offset[1] - stage.position.y;
  { const o = cosmoSpot(); cosmoGroup.position.set(o[0], o[1] - stage.position.y, o[2]); }
  if (cosmo && state.cosmo) { cosmoTime += dt; cosmoAt(timeOverride ?? cosmoTime); }
  { const o = nanaSpot(); nanaGroup.position.set(o[0], o[1] - stage.position.y, o[2]); }
  kiAuraAt(timeOverride ?? poseTime);
  if (nana && state.nana) { nanaTime += dt; nanaAt(timeOverride ?? nanaTime); }
  kiNanaAt(timeOverride ?? poseTime);                                   // Nana's golden ki aura (after nanaAt: follows the float)
  itAt();
  kmAt();                                                               // [2026-11-18] Kamehameha ball + beam (palm bones)
  fusionAt();                                                           // Fusion Dance twin + flash (after itAt: owns the body offset)
  { const o = mutantSpot(); mutantGroup.position.set(o[0], o[1] - stage.position.y, o[2]); }
  if (mutant && state.mutant) { mutantTime += dt; mutantAt(timeOverride ?? mutantTime); }
  { const o = bakcSpot(); bakcGroup.position.set(o[0], o[1] - stage.position.y, o[2]); }
  if (bakcDog && state.bakc != null) { bakcTime += dt; bakcAt(timeOverride ?? bakcTime); }
  { const o = VOIDS.offset; voidsGroup.position.set(o[0], o[1] - stage.position.y, o[2]); }
  if (voids && state.voids) { voidsTime += dt; voidsAt(nukeT()); }
  nukeAt();                                                             // Voids NUKE emote (scene FX, UI glitch, avatar visibility)
  mudGroup.position.set(0, -stage.position.y, 0);
  if (mud && state.mudwater) { mudTime += dt; mudAt(timeOverride ?? mudTime); }   // Mudwater packs emote (hides the avatar while on)
  if (mudFx) mudFxAt(timeOverride ?? mudTime, dt);                     // v5.2 FX (beams / cards / slap); hidden + reset when off
  mudEndCheck();                                                        // [2026-11-01] card unsticks + emote ends -> idle
  });
}
// [2026-12-18] BOTB flat feet: grounded standing poses only (AoA / BAYC untouched, dance clips / airborne emotes untouched).
const BOTB_FLAT_POSES = new Set(['idle', 'wave', 'flex', 'power', 'point', 'peace', 'crossed', 'cheer', 'hype', 'chill', 'gc-point', 'gc-puton']);
const _bfStageQ = new THREE.Quaternion(), _bfInv = new THREE.Quaternion(), _bfToe = new THREE.Vector3(), _bfYaw = new THREE.Quaternion(), _bfWant = new THREE.Quaternion(), _bfPar = new THREE.Quaternion();
const _bfUp = new THREE.Vector3(0, 1, 0);
function botbFlatFeet(b) {
  const bind = b.poser.botbFootBind; if (!bind) return;
  stage.updateMatrixWorld(true);
  stage.getWorldQuaternion(_bfStageQ); _bfInv.copy(_bfStageQ).invert();
  for (const sd of ['l', 'r']) {
    const bd = bind[sd], foot = b.bones['foot_' + sd], ball = b.bones['ball_' + sd]; if (!bd || !foot || !ball || !foot.parent) continue;
    // keep the pose's own toe heading (stage frame), take pitch + roll from the bind pose where the sole is flat
    _bfToe.copy(ball.getWorldPosition(new THREE.Vector3())).sub(foot.getWorldPosition(_bfWant0())).applyQuaternion(_bfInv); _bfToe.y = 0;
    if (_bfToe.lengthSq() < 1e-8) continue;
    _bfToe.normalize();
    const yaw = Math.atan2(bd.toe.z * _bfToe.x - bd.toe.x * _bfToe.z, bd.toe.x * _bfToe.x + bd.toe.z * _bfToe.z);
    _bfYaw.setFromAxisAngle(_bfUp, yaw);
    _bfWant.copy(_bfStageQ).multiply(_bfYaw).multiply(bd.q);          // desired world orientation
    foot.parent.getWorldQuaternion(_bfPar);
    foot.quaternion.copy(_bfPar.invert()).multiply(_bfWant);
    foot.updateMatrixWorld(true);
  }
}
const _bfTmp = new THREE.Vector3();
function _bfWant0() { return _bfTmp; }
function updatePoseBody(dt) {
  const b = state.body;
  stage.rotation.y = THREE.MathUtils.degToRad(state.yaw);
  stage.updateMatrixWorld(true);
  if (mixer) { if (timeOverride != null) mixer.setTime(timeOverride); else mixer.update(dt);
    // [2026-12-18] BOTB: baked dance / GM emote clips keep the bear's pitched-up feet (mixer path skipped the standing-pose fix)
    if (state.coll === 'botb' && b.poser?.botbFootBind) botbFlatFeet(b);
    stage.position.y = 0; return; }
  const pose = POSES.find((p) => p.id === state.pose) || POSES[0];
  resetPose();
  const P = b.poser; P.lift = 0; P.stageQ.copy(stage.quaternion);
  stage.updateMatrixWorld(true);
  P.gcCarry = null; P.itFx = null;
  pose.apply(P, timeOverride ?? poseTime);
  if (state.pfpPitch) P.head([1, 0, 0], -state.pfpPitch);   // PFP: lift the chin so the face looks into the lens
  P.finalize();
  if (state.coll === 'botb' && P.botbFootBind && (BOTB_FLAT_POSES.has(pose.id) || (pose.id === 'ki-charge' && P.lift < 0.01))) botbFlatFeet(b);   // [2026-12-18] BOTB only: soles flat on the deck in standing poses
  stage.position.y = P.lift;
}

// ───────────────────────── environments ─────────────────────────
const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.22 }));
shadowCatcher.rotation.x = -Math.PI / 2; shadowCatcher.receiveShadow = true;
// generated background textures are disposed when replaced (onResize re-applies studio/token on every phone resize)
let genBg = null;
function setGeneratedBackground(tex) { if (genBg && genBg !== tex) genBg.dispose(); genBg = tex; scene.background = tex; }
const bgSwatch = (bg) => `radial-gradient(circle at 50% 45%, ${bg.inner}, ${bg.outer})`;
function applyTokenBackground() {
  const bg = state.bg || DEFAULT_BG;
  setGeneratedBackground(gradientTexture([[0, bg.inner], [1, bg.outer]], { radial: true }));
}
// Token background = metadata `background` trait mapped to the colours sampled from the PFPs (all 4 values in the
// collection are mapped). Unknown/missing trait → sample the token's 2D PFP (CORS-enabled IPFS gateway) once, async.
const sampledBg = new Map();
function resolveTokenBackground(id, meta) {
  const raw = (meta?.attributes || []).find((a) => String(a.trait_type || '').trim().toLowerCase() === 'background')?.value;
  const mapped = traitBackground(raw);
  if (mapped) return { ...mapped, source: 'trait' };
  if (sampledBg.has(id)) return sampledBg.get(id);
  if (id > 0) samplePfpBackground(id).then((bg) => {
    if (!bg) return; sampledBg.set(id, bg);
    if (state.id === id) { state.bg = bg; if (state.env === 'token') applyTokenBackground(); emit('update'); }
  });
  if (raw) console.warn('[aoa] unknown background trait', raw, '- sampling the PFP');
  return { ...DEFAULT_BG, source: 'default' };
}
function samplePfpBackground(id) {
  return new Promise((resolve) => {
    const img = new Image(); img.crossOrigin = 'anonymous'; img.decoding = 'async';
    const t = setTimeout(() => resolve(null), 20000);
    img.onload = () => {
      clearTimeout(t);
      try {
        const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 64, 64);
        const avg = (pts) => { const a = [0, 0, 0]; for (const [x, y] of pts) { const d = g.getImageData(x, y, 1, 1).data; a[0] += d[0]; a[1] += d[1]; a[2] += d[2]; } return '#' + a.map((v) => Math.round(v / pts.length).toString(16).padStart(2, '0')).join(''); };
        const outer = avg([[1, 1], [62, 1], [1, 20], [62, 20]]), inner = avg([[10, 6], [53, 6], [32, 2]]);
        resolve({ key: null, name: 'Sampled', inner, outer, source: 'pfp' });
      } catch (e) { console.warn('[aoa] PFP sampling blocked', e?.message); resolve(null); }
    };
    img.onerror = () => { clearTimeout(t); resolve(null); };
    img.src = PFP_URL(id);
  });
}
// ── Game Locker pedestal: glow rings drawn IN the 3D scene on the floor plane (depth-tested), so the avatar's feet
// occlude them. (It used to be a CSS overlay above the canvas, which painted the rings + green glow over the feet.)
const pedestal = new THREE.Group(); pedestal.name = 'pedestal'; pedestal.visible = false; scene.add(pedestal);
function ringTexture(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); draw(g, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function arcSeg(g, R, a0, a1, color, width, glow) {
  g.save(); g.strokeStyle = color; g.lineWidth = width; g.shadowColor = glow || color; g.shadowBlur = glow ? 18 : 0;
  g.beginPath(); g.arc(256, 256, R, a0, a1); g.stroke(); g.restore();
}
function buildPedestal() {
  const D = Math.PI / 180, mk = (radius, tex, spin, order, opacity = 1) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.004 + order * 0.0005; m.renderOrder = order; m.userData.spin = spin; pedestal.add(m); return m;
  };
  // green floor glow (was .lk-fx / .lk-ped b radial gradients)
  mk(0.62, ringTexture((g) => { const gr = g.createRadialGradient(256, 256, 0, 256, 256, 256); gr.addColorStop(0, '#7cff4f55'); gr.addColorStop(0.55, '#7cff4f22'); gr.addColorStop(1, '#7cff4f00'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512); }), 0, 1);
  // outer green ring: bright right arc, faint top/bottom, gap on the left (CSS border-left transparent / right solid), 9 s spin
  mk(0.6, ringTexture((g) => { const R = 232; arcSeg(g, R, -45 * D, 45 * D, '#7cff4f', 7, '#7cff4f'); arcSeg(g, R, 45 * D, 135 * D, '#7cff4f99', 6, '#7cff4f88'); arcSeg(g, R, 225 * D, 315 * D, '#7cff4f99', 6, '#7cff4f88'); }), 2 * Math.PI / 9, 2);
  // inner blue ring with a gap at the top, 6 s reverse
  mk(0.5, ringTexture((g) => { const R = 226; arcSeg(g, R, -45 * D, 225 * D, '#2f8cffcc', 7, '#2f8cff'); }), -2 * Math.PI / 6, 3);
  // faint dashed outer ring, 20 s
  mk(0.7, ringTexture((g) => { g.setLineDash([14, 12]); arcSeg(g, 236, 0, 2 * Math.PI, '#ffffff40', 4); }), 2 * Math.PI / 20, 4);
}
function updatePedestal(dt) {
  if (!pedestal.visible) return;
  pedestal.position.set(stage.position.x, 0, stage.position.z);
  if (state.body?.scene.position.x || state.body?.scene.position.z) pedestal.position.add(itV.copy(state.body.scene.position).setY(0).applyQuaternion(stage.quaternion));   // follows the alien's Instant Transmission
  for (const m of pedestal.children) m.rotation.z += m.userData.spin * dt;
}
function gradientTexture(stops, { radial = false, w = 1024, h = 1024 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const grad = radial ? g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.hypot(w, h) * 0.55) : g.createLinearGradient(0, 0, 0, h);
  stops.forEach(([o, col]) => grad.addColorStop(o, col)); g.fillStyle = grad; g.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function studioLights({ hemi = [0xffffff, 0x30343a, 0.35], key = [0xffffff, 1.5], rim = [0xbfd4ff, 1.1], fill = [0xffffff, 0.3] } = {}) {
  lightGroup.clear();
  const h = new THREE.HemisphereLight(hemi[0], hemi[1], hemi[2]);
  const k = new THREE.DirectionalLight(key[0], key[1]); k.position.set(2.2, 4, 3.5); k.castShadow = true;
  Object.assign(k.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.1, far: 20 }); k.shadow.mapSize.set(1024, 1024); k.shadow.bias = -0.0003; k.shadow.normalBias = 0.02; k.shadow.radius = 5;
  const r = new THREE.DirectionalLight(rim[0], rim[1]); r.position.set(-3, 2.5, -3);
  const f = new THREE.DirectionalLight(fill[0], fill[1]); f.position.set(-2.5, 1.2, 3);
  lightGroup.add(h, k, k.target, r, f);
  k.target.position.set(0, 0.9, 0);
}
const hdrCache = new Map();
function loadHDR(url) {
  if (!hdrCache.has(url)) hdrCache.set(url, import('three/addons/loaders/RGBELoader.js').then(({ RGBELoader }) => new RGBELoader().loadAsync(url)).then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; return t; }));
  return hdrCache.get(url);
}
const ENVS = {
  studio: { name: 'Studio', group: 'Studio', hidden: true, swatch: '#151515', async apply() {   // [2026-10-24] hidden (internal fallback only)
      setGeneratedBackground(gradientTexture([[0, '#2a2a2a'], [0.55, '#121212'], [1, '#050505']], { radial: true }));
      scene.environment = roomEnv; studioLights(); envGroup.add(shadowCatcher); shadowCatcher.material.opacity = 0.35;
    } },
  // [2026-11-19] hidden from the Scenes list (owner: no flat-colour cards); still reachable internally (?env=token, PFP export)
  // Token BG: the CURRENT token's own PFP background (state.bg, resolved per token in loadToken); the swatch follows it
  token: { name: 'Token BG', group: 'Studio', hidden: true, get swatch() { return bgSwatch(state.bg || DEFAULT_BG); }, async apply() {
      applyTokenBackground();
      scene.environment = roomEnv; studioLights(); envGroup.add(shadowCatcher); shadowCatcher.material.opacity = 0.25;
    } },
  // [2026-10-25] Solid plates (Green Screen, Blue Screen, AoA Orange) removed; old links → Boneyard Deck (ENV_ALIASES)
  abduction: { name: 'Abduction', group: 'Gradient', hidden: true, swatch: 'linear-gradient(#0a1a12,#39ff88)', async apply() {
      scene.background = gradientTexture([[0, '#03070a'], [0.6, '#0b2a1d'], [1, '#2ee67a']]);
      scene.environment = roomEnv; studioLights({ hemi: [0x9dffc4, 0x061009, 0.7], key: [0xc8ffd9, 2.4], rim: [0x39ff88, 2.5] });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.1, 6, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0x5dff9d, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      beam.position.y = 3; envGroup.add(beam, shadowCatcher); shadowCatcher.material.opacity = 0.4;
    } },
  grid: { name: 'Grid Floor', group: 'Floor', hidden: true, swatch: '#334', async apply() {
      scene.background = new THREE.Color('#0d0f14'); scene.fog = new THREE.Fog('#0d0f14', 6, 18);
      scene.environment = roomEnv; studioLights();
      const floor = new THREE.Mesh(new THREE.CircleGeometry(20, 64), new THREE.MeshStandardMaterial({ color: '#15181f', roughness: 0.85 }));
      floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
      const grid = new THREE.GridHelper(40, 80, 0x4a5568, 0x262b36); grid.position.y = 0.002;
      envGroup.add(floor, grid);
    } },
};
// ── Boneyard GLB scene backdrops (spot GLB behind the avatar, Evening/Night lighting) ──
const BY_TIMES = {
  day: { hdr: './assets/boneyard/clear_day_puresky_1k.hdr', u: 0.90283, el: 52, sun: 0xfff1c8, si: 3.2, env: 1.05, exp: 1.0, fog: [0xb8d4f0, 80, 2500], emis: 1, bloom: 0.1, bgI: 1.05 },
  evening: { hdr: './assets/boneyard/belfast_sunset_puresky_1k.hdr', u: 0.6094, el: 9, sun: 0xffa060, si: 2.6, env: 0.8, exp: 0.85, fog: [0xd9a080, 90, 420], emis: 2, bloom: 0.25, bgI: 1 },
  night: { hdr: './assets/boneyard/dikhololo_night_1k.hdr', u: 0.4521, el: 61.2, sun: 0x8fb0ff, si: 0.35, env: 0.35, exp: 1.1, fog: [0x0b1020, 40, 200], emis: 3, bloom: 0.8, bgI: 0.6 } };
const byTime = () => (BY_TIMES[state.time] ? state.time : 'night');
// [2026-11-19] Alien House day (owner: scene was washed white and foggy): its own sunny sky like the teaser shot. CC0 Poly Haven
// kloofendal_48d_partly_cloudy_puresky (blue sky with clouds, ~4x darker plate than clear_day), lower exposure, environment
// and background, softer hemisphere, no near haze (fog starts past the horizon so the ocean stays blue).
// [2026-11-19] Arena night is user-approved on hqmnsejwv — do not change night numbers.
// Arena day uses the approved Alien House day rig (9slzde2sc): same kloofendal sky, sun, exposure, env, fill and
// open-horizon fog. Evening: just push the haze back. Night: unchanged.
const ARENA_K = { evening: { exp: 0.85, si: 0.7, env: 0.7, bgI: 0.85, bloom: 0.6, hemiK: 0.55, fillK: 0.85, fog: [0xd9a080, 300, 2500] },
  night: { exp: 0.85, si: 0.8, env: 0.75, bgI: 0.9, bloom: 0.5, hemiK: 0.7, fillK: 1.1 } };
const arenaTimes = (b) => { const k = ARENA_K[byTime()]; return { ...b, exp: b.exp * k.exp, si: b.si * k.si, env: b.env * k.env, bgI: b.bgI * k.bgI, bloom: b.bloom * k.bloom, hemiK: k.hemiK, fillK: k.fillK, fog: k.fog || b.fog, floorK: k.floorK, standK: k.standK }; };
function arenaDayMaterials(root, dayF = 0) {
  const day = dayF > 0.4;
  root.traverse((o) => {
    const n = ((o.material && o.material.name) || '') + ' ' + (o.name || '');
    if (/skybox/i.test(n)) { if (o.userData.arenaVis0 === undefined) o.userData.arenaVis0 = o.visible; o.visible = false; }
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m) continue;
      if (!m.userData.arenaMat0) m.userData.arenaMat0 = { env: m.envMapIntensity, rough: m.roughness, metal: m.metalness };
      m.envMapIntensity = m.userData.arenaMat0.env; m.roughness = m.userData.arenaMat0.rough; m.metalness = m.userData.arenaMat0.metal;
      const nm = (m.name || '') + (o.name || '');
      const court = /ground1/i.test(nm), ground = /ground2|floor|pitch|field/i.test(nm), stand = /stand|sign/i.test(nm);
      const kind = court ? 1 : ground ? 2 : stand ? 3 : 0;
      if (day && kind) { m.envMapIntensity = (m.userData.arenaMat0.env ?? 1) * (kind === 1 ? 0.1 : 0.2); m.roughness = Math.max(m.roughness ?? 1, 0.95); m.metalness = 0; }
      if (!kind) continue;
      if (!m.userData.arenaGrade) {
        const uG = { value: 0 }, prev = m.onBeforeCompile;
        m.onBeforeCompile = (shader) => {
          prev?.(shader);
          shader.uniforms.uArenaG = uG;
          shader.uniforms.uArenaK = { value: kind };
          shader.fragmentShader = 'uniform float uArenaG; uniform float uArenaK;\n' + shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
              if (uArenaG > 0.0) {
                vec3 s = pow(max(diffuseColor.rgb, 0.0), vec3(0.45454545));
                float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
                if (uArenaK < 1.5) { s = mix(s, vec3(l), 0.92); s *= vec3(1.02, 1.00, 0.99); s = (s - 0.52) * 3.2 + 0.46; }
                else if (uArenaK < 2.5) { s = mix(s, vec3(l), 0.5); s *= vec3(1.02, 1.00, 0.98); s = (s - 0.50) * 1.5 + 0.44; }
                else { s = mix(s, vec3(l) * vec3(1.01, 1.00, 0.98), 0.2); s = (s - 0.58) * 1.25 + 0.44; }
                diffuseColor.rgb = pow(clamp(s, 0.0, 1.0), vec3(2.2));
              }`);
        };
        m.customProgramCacheKey = () => 'arenaGrade5';
        m.userData.arenaGrade = uG; m.needsUpdate = true;
      }
      m.userData.arenaGrade.value = day ? 1 : 0;
    }
  });
}
// Day sky: Poly Haven "syferfontein_18d_clear_puresky" (CC0). 18.6° sun — low enough to sit in the default
// phone view over the left-hand ocean, aligned with the directional light, the disc, the glint and the shadows.
// Exposure / env / background / sun intensity stay the 9slzde2sc numbers so the island does not wash out.
const AH_DAY = { ...BY_TIMES.day, hdr: './assets/boneyard/syferfontein_18d_clear_puresky_1k.hdr', u: 0.59961, el: 18.63, skyYaw: 0.838, si: 1.95, env: 0.22, exp: 0.85, bgI: 0.85, bloom: 0.04, hemi: 0.25, fillK: 0.6 };
// Arena day uses the approved 9slzde2sc Alien House daylight (kloofendal sky, same exposure/env/fill and far-horizon fog).
// Kept explicit so in-progress Alien House sun/sky work does not change the Arena.
const ARENA_DAY = { ...BY_TIMES.day, hdr: './assets/boneyard/kloofendal_48d_partly_cloudy_puresky_1k.hdr', u: 0.59473, el: 48.2, si: 1.95, env: 0.22, exp: 0.85, bgI: 0.85, bloom: 0.04, hemi: 0.25, fillK: 0.5, fog: [0x7f8f9c, 5000, 16000] };
function rollTex(t,ang){if(!ang)return t;const W=t.image.width,H=t.image.height,d=t.image.data,C=d.length/(W*H),s=Math.round((((ang/(2*Math.PI))%1)+1)%1*W),o=new d.constructor(d.length);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const a=(y*W+x)*C,b=(y*W+(x+s)%W)*C;for(let c=0;c<C;c++)o[a+c]=d[b+c];}
const n=new THREE.DataTexture(o,W,H,t.format,t.type);n.mapping=THREE.EquirectangularReflectionMapping;n.colorSpace=t.colorSpace;n.minFilter=n.magFilter=THREE.LinearFilter;n.generateMipmaps=false;n.flipY=t.flipY;n.needsUpdate=true;return n;}
const byRolled = new Map();
// [2026-11-19] Sun / moon disc (owner: "sun glint on the ocean but no sun in the sky"). A camera-facing glow quad kept at the far
// end of the view along the sun light's direction, so the disc, the specular glint and the shadows always agree from any angle.
// Day: white-gold disc + soft glow; evening: lower, larger, orange; night: small pale moon, faint halo. Drawn with depth test so
// scenery hides it, no fog, additive (no sorting issues), one draw call.
let bySunM = null;
function ensureAhSky() {
  if (!ahSky) { ahSky = createAhSky(); scene.add(ahSky.group); }
  if (!ahSkyEnv) ahSkyEnv = createAhSkyEnv(renderer, pmrem);
  ahSky.setVisible(true);
}
function ahMarkFillLayer(root) {
  // fill + rim live on layer 1 so their specular never draws extra suns / a green glow on the ocean
  if (!root) return;
  root.traverse((o) => { if (o.isMesh && o.name !== 'ah_ocean') o.layers.enable(1); });
}
function hideAhSky() { if (ahRig) ahCycleHold = { t: ahRig.t, playing: ahRig.playing, period: ahRig.period }; ahSky?.setVisible(false); ahRig = null; }
// [2026-11-20] ALIEN HOUSE sign: even face glow from the start of sunset through night.
// Thick extruded letters — only the readable front faces emit; sides/backs stay unlit so they
// don't pick up a patchy half-lit look. Scene bloom strength is unchanged (faces exceed the
// existing 0.85 threshold for a soft red bloom).
function ahSignGlowAmt(t) {
  t = ((t % 1) + 1) % 1;
  // dayF leaves 1 at t≈0.66 (sunset starts); SET is 0.71; RISE is 0.29; day is 0.5.
  if (t >= 0.650 && t < 0.680) return THREE.MathUtils.smoothstep(t, 0.650, 0.680);
  if (t >= 0.680 || t < 0.200) return 1;
  if (t >= 0.200 && t < 0.285) return 1 - THREE.MathUtils.smoothstep(t, 0.200, 0.285);
  return 0;
}
function hookAhSign(root) {
  if (!root) return;
  let mesh = null;
  root.traverse((o) => { if (!mesh && o.isMesh && (o.name === 'alienhouse_sign_ALIEN' || o.material?.name === 'AH_letter')) mesh = o; });
  if (!mesh) { ahSign = null; return; }
  const mat = mesh.material;
  if (!mat.userData.ahSignGlow) {
    const uGlow = { value: 0 }, uFront = { value: new THREE.Vector3(0, 0, 1) };
    mat.userData.ahSignGlow = uGlow;
    mat.userData.ahSignFront = uFront;
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, renderer) => {
      if (prev) prev(sh, renderer);
      sh.uniforms.uAhSignGlow = uGlow;
      sh.uniforms.uAhSignFront = uFront;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAhWN;')
        .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n  vAhWN = normalize((modelMatrix * vec4(objectNormal, 0.0)).xyz);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uAhSignGlow;\nuniform vec3 uAhSignFront;\nvarying vec3 vAhWN;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float ahFace = smoothstep(0.42, 0.78, dot(normalize(vAhWN), uAhSignFront));
  vec3 ahNeon = vec3(1.55, 0.26, 0.22);
  totalEmissiveRadiance += ahNeon * (uAhSignGlow * ahFace);`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  float ahG = uAhSignGlow;
  float ahFaceL = smoothstep(0.42, 0.78, dot(normalize(vAhWN), uAhSignFront));
  vec3 ahNeonL = vec3(1.55, 0.26, 0.22);
  // Mute sun lighting on the letters while they glow so thick sides don't read as half-lit neon
  // and front faces stay even instead of catching a low-sun gradient.
  reflectedLight.directDiffuse *= (1.0 - 0.88 * ahG);
  reflectedLight.directSpecular *= (1.0 - 0.92 * ahG);
  reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, ahNeonL * 0.08 * ahFaceL, ahG);
`);
    };
    mat.customProgramCacheKey = () => 'ah_sign_glow_v3';
    mat.needsUpdate = true;
  }
  root.updateMatrixWorld(true);
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion()));
  fwd.y = 0;
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1); else fwd.normalize();
  mat.userData.ahSignFront.value.copy(fwd);
  if (!mat.userData.ahSignHalo) {
    const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
    const mid = box.getCenter(new THREE.Vector3());
    const uGlow = mat.userData.ahSignGlow, uFront = mat.userData.ahSignFront;
    const halo = new THREE.Mesh(mesh.geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, fog: false, toneMapped: true,
      uniforms: {
        uAhSignGlow: uGlow,
        uAhSignFront: uFront,
        uMid: { value: mid },
        uColor: { value: new THREE.Color(0.95, 0.16, 0.13) },
      },
      vertexShader: /* glsl */ `
        uniform vec3 uMid;
        uniform vec3 uAhSignFront;
        varying vec3 vAhWN;
        void main() {
          vAhWN = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
          vec3 f = normalize((modelMatrix * vec4(uAhSignFront, 0.0)).xyz);
          // if front was already world-space, modelMatrix would double-transform — pass object-space mid only;
          // expand in the sign plane around the letter centroid
          vec3 d = position - uMid;
          vec3 fObj = vec3(0.0, 0.0, 1.0);
          d -= fObj * dot(d, fObj);
          vec3 p = position + d * 0.045;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uAhSignGlow;
        uniform vec3 uAhSignFront;
        uniform vec3 uColor;
        varying vec3 vAhWN;
        void main() {
          float face = smoothstep(0.35, 0.75, dot(normalize(vAhWN), uAhSignFront));
          float a = uAhSignGlow * face * 0.28;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor * a, a);
        }
      `,
    }));
    halo.name = 'ah_sign_halo';
    halo.renderOrder = mesh.renderOrder + 1;
    halo.frustumCulled = false;
    mesh.add(halo);
    mat.userData.ahSignHalo = halo;
  }
  ahSign = mat;
}
function applyAhCycle(t) {
  if (!ahRig || !state.env?.startsWith('boneyard-')) return;
  const pose = cyclePose(t, ahRig.midEl, ahRig.midAzim);
  ahRig.t = ((t % 1) + 1) % 1;
  const { sun, fill, rim, hemi } = ahRig;
  sun.position.copy(pose.sunDir).multiplyScalar(40);
  sun.color.copy(pose.sunCol);
  sun.intensity = pose.si;
  const twi = pose.twilight, day = pose.dayF;
  // nightF is also used for stars, so it stays high at sunset — do not key fill/rim off it or the
  // brand-green rim (0x7cff4f) paints a neon glow on the waves at dusk.
  const dark = day < 0.05 && twi < 0.2;
  fill.color.setHex(dark ? 0xbcd0ff : twi > 0.35 ? 0xffd2b0 : 0xfff0d4);
  fill.intensity = (dark ? 1.6 : day > 0.5 ? 1.35 : 1.1) * pose.fillK;
  rim.color.setHex(dark ? 0x7cff4f : twi > 0.35 ? 0xffa060 : 0xffe0a8);
  rim.intensity = (dark ? 0.9 : day > 0.5 ? 0.55 : 0.8) * pose.fillK;
  fill.layers.set(1); rim.layers.set(1); sun.layers.set(0);
  ahMarkFillLayer(envGroup); ahMarkFillLayer(stage);
  hemi.color.setHex(day > 0.5 ? 0xb7d8ff : 0x9fb4ff);
  hemi.groundColor.setHex(day > 0.5 ? 0x8a7a55 : 0x3a2c22);
  hemi.intensity = pose.hemi;
  if (scene.fog) { scene.fog.color.copy(pose.fogC); scene.fog.near = pose.fogNear; scene.fog.far = pose.fogFar; }
  renderer.toneMappingExposure = pose.exp;
  scene.environmentIntensity = pose.env;
  scene.backgroundIntensity = pose.bgI;
  if (byBloom) byBloom.strength = pose.bloom * (BY_MQ.matches ? 0.7 : 1);
  const glow = ahSignGlowAmt(ahRig.t);
  if (ahSign?.userData.ahSignGlow) ahSign.userData.ahSignGlow.value = glow;
  if (ahRig.emis) for (const m of ahRig.emis) m.emissiveIntensity = (m.userData.e0 || 1) * (1 + 2 * glow);
  if (ahRig.spot === 'arena' && ahRig.root) arenaDayMaterials(ahRig.root, pose.dayF);
  const now = performance.now() / 1000;
  ahSky?.update(pose, now, camera);
  if (ahSkyEnv) {
    const tex = ahSkyEnv.capture(pose, now, false);
    if (tex && scene.environment !== tex) scene.environment = tex;
  }
  const wu = ahUW?.water?.material?.userData;
  if (wu?.ahSun) {
    wu.ahSun.value.copy(pose.sunDir);
    wu.ahMoon.value.copy(pose.moonDir);
    const sunVis = THREE.MathUtils.smoothstep(pose.elev, -0.04, 0.06);
    wu.ahSunVis.value = sunVis;
    wu.ahMoonVis.value = (1 - sunVis) * THREE.MathUtils.smoothstep(pose.moonDir.y, -0.02, 0.05);
  }
}
function bySunDisc(dir, tod) {
  if (!bySunM) {
    bySunM = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uCore: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uR: { value: 0.1 }, uG: { value: 3 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uCore; uniform vec3 uGlow; uniform float uR; uniform float uG; varying vec2 vU; void main(){ float d = length(vU); if (d > 1.0) discard; float core = 1.0 - smoothstep(uR * 0.82, uR, d); float glow = exp(-d * uG) * (1.0 - d); gl_FragColor = vec4(uCore * core + uGlow * glow, 1.0); }' }));
    bySunM.name = 'by_sun'; bySunM.frustumCulled = false; bySunM.renderOrder = -1; bySunM.userData.dir = new THREE.Vector3();
  }
  const u = bySunM.material.uniforms;
  if (tod === 'night') { u.uCore.value.setRGB(0.9, 0.95, 1.1); u.uGlow.value.setRGB(0.12, 0.16, 0.24); u.uR.value = 0.11; u.uG.value = 6; bySunM.userData.size = 0.06; }
  else if (tod === 'evening') { u.uCore.value.setRGB(4.0, 2.2, 1.0); u.uGlow.value.setRGB(1.1, 0.45, 0.15); u.uR.value = 0.07; u.uG.value = 3.2; bySunM.userData.size = 0.2; }
  else { u.uCore.value.setRGB(8.0, 7.2, 5.4); u.uGlow.value.setRGB(1.5, 1.05, 0.55); u.uR.value = 0.09; u.uG.value = 2.35; bySunM.userData.size = 0.38; }
  bySunM.userData.dir.copy(dir).normalize(); lightGroup.add(bySunM); bySunPlace();
}
function bySunPlace() {
  if (!bySunM?.parent) return;
  const D = camera.far * 0.9; bySunM.position.copy(camera.position).addScaledVector(bySunM.userData.dir, D);
  bySunM.quaternion.copy(camera.quaternion); bySunM.scale.setScalar(D * bySunM.userData.size * 2);
}
const byCache = new Map(); let byComposer = null, byBloom = null; window.__byLoad = {};
// [2026-11-19] Alien House island (owner: "the grass looks like Minecraft"): hide the blocky grass slab, the stair-stepped sand
// dome / beach / yard plug and the voxel water, and build ONE smooth mound traced from their outline (same as the approved
// teaser): radial outline of the grass and of the dry sand, smoothed, organic wavy edge; grass plateau -> smoothstep slope ->
// beach that runs under the ocean. Shader: mottled natural grass blending softly into sand, darker wet sand at the waterline.
// Built in the glb's own (unscaled) coordinates, so the 1.9x scale and the spot transform apply to it like to the house.
const AH_RISE = 0.736;   // water rise in glb units (33% of the 2.23-unit beach height)
let ahWaves = false, ahUW = null;
// [2026-11-19] 360° orbit: from under the ground a spot showed the sky through the single-sided terrain. Close it with a dark
// earth cap facing down just under the lowest scenery (skybox meshes ignored), sized to the spot. Invisible from above.
function byUnderside(sc) {
  sc.updateMatrixWorld(true); const b = new THREE.Box3(), mb = new THREE.Box3();
  sc.traverse((o) => { if (!o.isMesh || /sky/i.test((o.material?.name || '') + o.name)) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); mb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); b.union(mb); });
  if (b.isEmpty()) return;
  const c = b.getCenter(new THREE.Vector3()), R = Math.min(900, Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 0.75);
  const cap = new THREE.Mesh(new THREE.CircleGeometry(R, 64).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ name: 'BY_underside', color: 0x2b2118, roughness: 1, metalness: 0 }));
  cap.name = 'by_underside'; cap.position.set(c.x, b.min.y - 0.05, c.z); sc.add(cap);
}
// [2026-11-19] 360° orbit: single-sided terrain / walls / roofs turned invisible from behind or below (you saw the sky through
// the island or a wall). Opaque scenery is drawn double-sided and its back faces shade as dark rock, so every underside and
// backside reads as solid. Front faces render exactly as before (no change to the scene's look or exposure from the normal view).
// Skipped: transparent / alpha cards, sky domes (huge or named sky), the Alien House ocean (own underside) and the underwater set.
const BY_BACK_GLSL = 'if (!gl_FrontFacing) gl_FragColor.rgb = vec3(0.035, 0.03, 0.026);\n#include <fog_fragment>';
function byBackfaces(sc) {
  sc.updateMatrixWorld(true); const seen = new Set(), bb = new THREE.Box3(), sz = new THREE.Vector3();
  sc.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || /sky|ah_ocean|by_underside/i.test(o.name) || o.parent?.name === 'ah_underwater') return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); if (bb.getSize(sz).length() > 1500) return;
    for (const m of [].concat(o.material)) {
      const ground = sz.y < 0.1 * Math.max(sz.x, sz.z) && Math.max(sz.x, sz.z) > 20;   // big flat floor: its underside goes dark even if it was already double-sided
      if (!m || seen.has(m) || (m.side !== THREE.FrontSide && !(ground && m.side === THREE.DoubleSide)) || m.transparent || m.alphaTest > 0 || /sky/i.test(m.name) || !(m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial || m.isMeshBasicMaterial)) continue;
      seen.add(m); if (m.shadowSide == null && m.side === THREE.FrontSide) m.shadowSide = THREE.BackSide; m.side = THREE.DoubleSide; m.userData.byBack = true; const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
      m.onBeforeCompile = function (sh, r) { prev?.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', BY_BACK_GLSL); };
      m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|byback'; }; m.needsUpdate = true;
    }
  });
}
function ahIsland(sc) {
  sc.updateMatrixWorld(true);
  const G0 = [], S0 = []; let water = null, oceanTop = null, ocean = null;
  sc.traverse((o) => { if (!o.isMesh) return; const n = o.material?.name || '';
    if (/^AH_grass/.test(n)) G0.push(o); else if (/^AH_sand/.test(n)) S0.push(o); else if (o.name === 'BossOutput') water = o;
    else if (n === 'AH_ocean_v2') { ocean = o; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); oceanTop = new THREE.Box3().copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).max.y; } });
  if (!G0.length || !S0.length) return;
  const WL = oceanTop != null ? oceanTop - 0.2 : -2.23, N = 256, gB = new THREE.Box3(); for (const o of G0) gB.expandByObject(o);
  const cx = (gB.min.x + gB.max.x) / 2, cz = (gB.min.z + gB.max.z) / 2, Rg = new Float32Array(N), Rs = new Float32Array(N), v = new THREE.Vector3();
  const scan = (o, R, test) => { const pa = o.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); if (!test(v)) continue;
    const dx = v.x - cx, dz = v.z - cz, r = Math.hypot(dx, dz), k = ((Math.round(Math.atan2(dz, dx) / (2 * Math.PI) * N) % N) + N) % N; if (r > R[k]) R[k] = r; } };
  for (const o of G0) scan(o, Rg, () => true); for (const o of S0) if (o.material.name === 'AH_sand_v2') scan(o, Rs, (p) => p.y > WL + 0.02);
  const fill = (R) => { for (let it = 0; it < N; it++) for (let k = 0; k < N; k++) if (!R[k]) R[k] = R[(k + N - 1) % N] || R[(k + 1) % N]; };
  const smooth = (R, w) => { const o = new Float32Array(N); for (let k = 0; k < N; k++) { let s = 0, c = 0; for (let j = -w; j <= w; j++) { const q = Math.cos(j / w * Math.PI / 2); s += R[(k + j + N) % N] * q; c += q; } o[k] = s / c; } return o; };
  fill(Rg); fill(Rs); const G = smooth(Rg, 14), Sb = smooth(Rs, 12), Sd = new Float32Array(N); for (let k = 0; k < N; k++) Sd[k] = Math.max(Sb[k], G[k]) + 3.6;   // ~7 m of gently sloping beach (scaled) all round
  const top = 0.0, bump = 0.05, M = 76, pos = [], uv = [], idx = [], SEA = WL + AH_RISE - 5.0;   // seabed 5 units (9.5 m) under the raised surface
  for (let k = 0; k <= N; k++) { const th = k / N * 2 * Math.PI, kk = k % N; for (let m = 0; m <= M; m++) { const rg = G[kk], rs = Sd[kk], r = m / M * (rs + 10); let y;
    if (r <= rg) y = top + bump * (1 - (r / rg) ** 2); else if (r <= rs) { const u = (r - rg) / (rs - rg); y = top + (WL - top) * (u * u * (3 - 2 * u)) ** 0.9; } else { const u = Math.min(1, (r - rs) / 8); y = WL + (SEA - 0.3 - WL) * (u * u * (3 - 2 * u)); }
    pos.push(cx + r * Math.cos(th), y, cz + r * Math.sin(th)); uv.push(r / rs, k / N); } }
  for (let k = 0; k < N; k++) for (let m = 0; m < M; m++) { const a = k * (M + 1) + m, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const sandMap = (S0.find((o) => o.material.map) || S0[0]).material.map;
  const sm = new THREE.MeshStandardMaterial({ name: 'AH_island', map: sandMap ? sandMap.clone() : null, roughness: 0.95, metalness: 0 }); if (sm.map) { sm.map.wrapS = sm.map.wrapT = THREE.RepeatWrapping; sm.map.needsUpdate = true; }
  const K = 1.9;   // noise in metres of the scaled scene
  sm.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vLp;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p){ return n2(p) * .5 + n2(p * 2.03) * .25 + n2(p * 4.1) * .125 + n2(p * 8.3) * .0625; }`).replace('#include <map_fragment>', `
vec2 wp = vLp.xz * ${K.toFixed(2)};
vec3 sandc = ${sm.map ? 'texture2D(map, wp * 0.35).rgb' : 'vec3(0.9)'} * vec3(0.66, 0.54, 0.38);
float wet = smoothstep(${(WL + AH_RISE + 0.42).toFixed(3)}, ${(WL + AH_RISE + 0.03).toFixed(3)}, vLp.y); sandc *= 1.0 - 0.4 * wet;
float t = fb(wp * 0.9), tf = fb(wp * 7.0);
vec3 g1 = vec3(0.012, 0.075, 0.006), g2 = vec3(0.035, 0.14, 0.012), g3 = vec3(0.085, 0.17, 0.02);
vec3 gcol = mix(mix(g1, g2, t), g3, smoothstep(.55, .9, tf) * .5) * (0.85 + 0.3 * tf);
float gm = 1.0 - smoothstep(${(top - 0.05).toFixed(3)}, ${(top - 0.24).toFixed(3)}, vLp.y + (fb(wp * 1.3) - .5) * 0.18);
diffuseColor.rgb *= mix(sandc, gcol, gm);`); };
  const isl = new THREE.Mesh(geo, sm); isl.name = 'ah_island'; isl.receiveShadow = true; isl.castShadow = false;
  for (const o of [...G0, ...S0]) o.visible = false; if (water) water.visible = false;
  sc.add(isl);
  // [2026-11-19] Ocean (owner: "the water needs motion", "raise the water ~33%"). The original wave mesh is faceted and cut the
  // smooth beach into a saw-tooth, so it is replaced by our own polar grid around the island (dense at the shore, ~5k verts).
  // Water level: the old waterline sat WL below the grass plateau (2.23 glb units = 4.24 m at 1.9x); it rises by 33% of that
  // (AH_RISE = 0.736 units = 1.40 m), the wet-sand band moves up with it, the grass edge stays 1.25 units (2.4 m) above the water.
  // Waves: KEEP the current motion (3 long Gerstner-style swells + 8 short normal waves, spectrum idea from
  // mrdoob Codevember 2026 #17 "Kelp", MIT). Surface look aims at Three.js Water Pro (visual target only — no
  // paid code): Beer-Lambert depth (turquoise shallows to deep blue), shore + crest foam, sun glitter, SSS glow,
  // Snell window from below. Open-source shading, one material, no extra passes, WebGL1-safe on phones.
  if (ocean) { const ob = ocean.geometry.boundingBox, om = ocean.material.clone(), S = Math.max(ob.max.x - ob.min.x, ob.max.z - ob.min.z) / 2, WLw = WL + AH_RISE;
    const RING = 56, SEG = 96, r0 = Math.max(...Sd) * 0.55, pos = [], uvs = [], idx = []; let uS = 0; const ua = ocean.geometry.attributes.uv;
    if (ua) { let u0 = Infinity, u1 = -Infinity; for (let i = 0; i < ua.count; i++) { const u = ua.getX(i); if (u < u0) u0 = u; if (u > u1) u1 = u; } uS = (u1 - u0) / Math.max(1e-3, ob.max.x - ob.min.x); }
    if (!uS) uS = 0.25;
    for (let j = 0; j <= RING; j++) { const r = j === 0 ? 0 : r0 * Math.pow(S / r0, (j - 1) / (RING - 1)) * (j === 1 ? 1 : 1); for (let k = 0; k <= SEG; k++) { const th = k / SEG * 2 * Math.PI, x = cx + r * Math.cos(th), z = cz + r * Math.sin(th); pos.push(x, 0, z); uvs.push(x * uS, -z * uS); } }
    for (let j = 0; j < RING; j++) for (let k = 0; k < SEG; k++) { const A = j * (SEG + 1) + k, B = A + SEG + 1; idx.push(A, A + 1, B, B, A + 1, B + 1); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); pg.setIndex(idx); pg.computeVertexNormals();
    pg.boundingBox = new THREE.Box3(new THREE.Vector3(cx - S, -1, cz - S), new THREE.Vector3(cx + S, 1, cz + S)); pg.boundingSphere = pg.boundingBox.getBoundingSphere(new THREE.Sphere());
    if (om.map) { om.map = om.map.clone(); om.map.wrapS = om.map.wrapT = THREE.RepeatWrapping; om.map.needsUpdate = true; }
    // waves in metres of the scaled scene (K = 1.9 m per glb unit); wind roughly along +x/-z
    const g = 9.81, W0 = Math.atan2(-0.55, 0.84), sw = [], ch = [];
    const wave = (L, ang, slope, ph) => { const k = 2 * Math.PI / L; return [Math.cos(ang) * k, Math.sin(ang) * k, slope / k, Math.sqrt(g * k) * 0.75, ph]; };
    sw.push(wave(14, W0 + 0.45, 0.022, 0.7), wave(9, W0 + 0.2, 0.026, 2.1), wave(6, W0 - 0.3, 0.024, 4.0));
    for (let i = 0; i < 8; i++) { const t = i / 7, L = 4.5 * (0.35 / 4.5) ** t, u = ((i * 0.6180339887 + 0.31) % 1) * 2 - 1; ch.push(wave(L, W0 + (0.3 + 1.25 * t) * u, 0.05, i * 2.3999632 + 0.7)); }
    const glsl = (arr, name) => `const int ${name}_N = ${arr.length}; const vec4 ${name}_A[${arr.length}] = vec4[${arr.length}](${arr.map((w) => `vec4(${w[0].toFixed(5)}, ${w[1].toFixed(5)}, ${w[2].toFixed(5)}, ${w[3].toFixed(5)})`).join(', ')}); const float ${name}_P[${arr.length}] = float[${arr.length}](${arr.map((w) => w[4].toFixed(4)).join(', ')});`;
    const uT = { value: 0 }, uSun = { value: new THREE.Vector3(0.4, 0.32, -0.85).normalize() };
    const uMoon = { value: new THREE.Vector3(-0.3, 0.6, -0.4).normalize() }, uSunVis = { value: 1 }, uMoonVis = { value: 0 };
    om.userData.ahWaveT = uT; om.userData.ahSun = uSun; om.userData.ahMoon = uMoon; om.userData.ahSunVis = uSunVis; om.userData.ahMoonVis = uMoonVis;
    // Visual target: Three.js Water Pro + Surf Terrarium (look only, no code): Gerstner XZ displacement and
    // near-shore shoaling on top of the existing swell timing (the user likes this motion), brighter turquoise
    // shallows, more transparency so life shows through, thicker shore foam. WebGL1-safe on phones.
    om.roughness = 0.16; om.metalness = 0; om.envMapIntensity = 0.7; om.transparent = true;
    if (om.specularIntensity !== undefined) om.specularIntensity = 0;
    // Shoreline = where the island mesh sits at the raised waterline (WLw), in metres (K).
    // Old RSH used 0.55*max(Sd), which put the foam band under the land.
    const WLw0 = WL + AH_RISE, sT = Math.pow(Math.max(0.001, WLw0 / (WL || -1e-3)), 1 / 0.9);
    let lo = 0, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (m * m * (3 - 2 * m) < sT) lo = m; else hi = m; }
    const uW = (lo + hi) / 2;
    let shoreSum = 0; for (let k = 0; k < N; k++) shoreSum += G[k] + uW * (Sd[k] - G[k]);
    const RSH = ((shoreSum / N) * K).toFixed(2);
    om.onBeforeCompile = (sh) => { sh.uniforms.uAhT = uT; sh.uniforms.uAhSun = uSun; sh.uniforms.uAhMoon = uMoon; sh.uniforms.uAhSunVis = uSunVis; sh.uniforms.uAhMoonVis = uMoonVis;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uAhT; varying vec2 vAhP; varying float vAhFade; varying float vAhH; varying vec3 vAhW;
${glsl(sw, 'SW')}`).replace('#include <begin_vertex>', `#include <begin_vertex>
vec2 ahp = position.xz * ${K.toFixed(2)}; vAhP = ahp; float ahd = length(position.xz - vec2(${cx.toFixed(3)}, ${cz.toFixed(3)})) * ${K.toFixed(2)};
vAhFade = 1.0 - smoothstep(60.0, 260.0, ahd);
float dep0 = max(0.0, ahd - ${RSH});
float Q = mix(0.78, 0.36, smoothstep(0.6, 16.0, dep0));
float Aboost = mix(1.22, 1.0, smoothstep(0.8, 14.0, dep0));
float ahh = 0.0; vec2 ahdsp = vec2(0.0);
for (int i = 0; i < SW_N; i++) {
  float A = SW_A[i].z * Aboost;
  float ph = dot(SW_A[i].xy, ahp) - SW_A[i].w * uAhT + SW_P[i];
  ahh += A * sin(ph);
  float klen = length(SW_A[i].xy);
  ahdsp += (SW_A[i].xy / max(1e-5, klen)) * (Q * A * cos(ph));
}
transformed.xz += ahdsp * vAhFade / ${K.toFixed(2)};
transformed.y += ahh * vAhFade / ${K.toFixed(2)}; vAhH = ahh; vAhW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uAhT; uniform vec3 uAhSun; uniform vec3 uAhMoon; uniform float uAhSunVis; uniform float uAhMoonVis; varying vec2 vAhP; varying float vAhFade; varying float vAhH; varying vec3 vAhW;
${glsl(sw, 'SW')}
${glsl(ch, 'CH')}
float ahN2(vec2 p){ return sin(p.x)*sin(p.y); }`).replace('#include <map_fragment>', `{
  float ahd = length(vAhP - vec2(${(cx * K).toFixed(3)}, ${(cz * K).toFixed(3)}));
  float dep = max(0.0, ahd - ${RSH});
  vec3 colS = vec3(0.10, 0.55, 0.50), colM = vec3(0.015, 0.14, 0.34), colD = vec3(0.004, 0.03, 0.12);
  vec3 waterC = mix(colS, colM, 1.0 - exp(-dep * 0.085)); waterC = mix(waterC, colD, 1.0 - exp(-dep * 0.02));
#ifdef USE_MAP
  vec4 ahm = mix(texture2D(map, vMapUv + uAhT * vec2(0.0045, 0.0021)), texture2D(map, vMapUv * 1.37 + uAhT * vec2(-0.0031, 0.0038)), 0.5);
  waterC *= mix(vec3(1.0), ahm.rgb, 0.12);
#endif
  diffuseColor.rgb = waterC; diffuseColor.a = dep < 8.0 ? mix(0.16, 0.50, smoothstep(0.4, 8.0, dep)) : mix(0.50, 0.96, smoothstep(8.0, 16.0, dep));
}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec2 gd = vec2(0.0); float pxw = fwidth(vAhP.x) + fwidth(vAhP.y);
  for (int i = 0; i < SW_N; i++) { float a = dot(SW_A[i].xy, vAhP) - SW_A[i].w * uAhT + SW_P[i]; gd += SW_A[i].xy * SW_A[i].z * cos(a); }
  for (int i = 0; i < CH_N; i++) { float kk = length(CH_A[i].xy); float aa = 1.0 - smoothstep(0.6, 1.6, pxw * kk); float a = dot(CH_A[i].xy, vAhP) - CH_A[i].w * uAhT + CH_P[i]; gd += CH_A[i].xy * CH_A[i].z * cos(a) * aa; }
  vec3 nw = normalize(vec3(-gd.x, 1.0, -gd.y) * vec3(vAhFade * 0.8 + 0.2, 1.0, vAhFade * 0.8 + 0.2));
  if (!gl_FrontFacing) nw = -nw;
  vec3 sun = normalize(uAhSun), viewW = normalize(cameraPosition - vAhW);
  float ahd = length(vAhP - vec2(${(cx * K).toFixed(3)}, ${(cz * K).toFixed(3)})); float dep = max(0.0, ahd - ${RSH});
  vec2 np1 = vAhP * 0.45 + vec2(uAhT * 0.16, -uAhT * 0.11), np2 = vAhP * 1.4 + vec2(-uAhT * 0.21, uAhT * 0.17);
  float nfoam = 0.5 + 0.5 * ahN2(np1) * ahN2(np2);
  nfoam = clamp(nfoam * 0.7 + (0.5 + 0.5 * ahN2(vAhP * 3.1 + vec2(uAhT * 0.4, uAhT * 0.2))) * 0.3, 0.0, 1.0);
  float shoreF = max(smoothstep(3.2, 0.0, dep) * mix(0.55, 1.0, nfoam), smoothstep(0.65, 0.0, dep) * 0.9);
  float crestF = smoothstep(0.03, 0.10, length(gd)) * smoothstep(0.008, 0.055, vAhH) * vAhFade * mix(0.55, 1.0, nfoam);
  float foam = clamp(max(shoreF, crestF * 1.2), 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.98, 1.0), foam);
  // subsurface wrap: deep-blue only (no green) so dusk waves never pick up a neon tint
  float wrap = pow(clamp(dot(-nw, sun) * 0.55 + 0.45, 0.0, 1.0), 1.6) * pow(clamp(dot(viewW, sun) * 0.5 + 0.5, 0.0, 1.0), 2.0);
  vec3 sss = vec3(0.05, 0.14, 0.28) * wrap * (1.0 - foam) * vAhFade * uAhSunVis;
  // ONE celestial glitter, aligned with the visible sun (day) or the moon (night). Standard light
  // specular is zeroed below so fill/rim/env never add a second or third sun.
  vec3 bodyDir = normalize(uAhSun * uAhSunVis + uAhMoon * uAhMoonVis + vec3(0.0, 1e-4, 0.0));
  vec3 bodyCol = mix(vec3(0.72, 0.80, 1.0), vec3(1.0, 0.95, 0.85), uAhSunVis);
  float tight = mix(70.0, 200.0, uAhSunVis), loose = mix(14.0, 32.0, uAhSunVis), gain = mix(0.55, 2.6, uAhSunVis);
  vec3 h = normalize(bodyDir + viewW); float spec = pow(max(0.0, dot(nw, h)), tight) * gain + pow(max(0.0, dot(nw, h)), loose) * mix(0.10, 0.18, uAhSunVis);
  spec *= step(0.0, dot(nw, bodyDir)) * vAhFade * clamp(uAhSunVis + uAhMoonVis, 0.0, 1.0);
  totalEmissiveRadiance += sss + bodyCol * spec + vec3(0.10, 0.12, 0.13) * foam;
  if (!gl_FrontFacing) { diffuseColor.rgb *= 0.2; totalEmissiveRadiance = vec3(0.0); }
}`).replace('#include <fog_fragment>', `if (!gl_FrontFacing) {   // underside: Snell's window (critical ~48.6°) + a hint of the sun, dark teal around it
  vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vec3 vw = normalize(-vViewPosition);
  float cu = dot(vw, upV); float win = smoothstep(0.60, 0.78, cu);
  vec3 sunV = normalize((viewMatrix * vec4(normalize(uAhSun), 0.0)).xyz);
  float sunW = pow(max(0.0, dot(vw, sunV)), 80.0) * win;
  float sh = 0.85 + 0.3 * sin(dot(vAhP, vec2(0.9, 0.4)) + uAhT * 1.3) * sin(dot(vAhP, vec2(-0.3, 1.1)) - uAhT);
  gl_FragColor.rgb = mix(vec3(0.015, 0.08, 0.12), vec3(0.28, 0.58, 0.72), win) * sh + vec3(1.0, 0.95, 0.8) * sunW;
}
#include <fog_fragment>`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 gd = vec2(0.0); float pxw = fwidth(vAhP.x) + fwidth(vAhP.y);
  for (int i = 0; i < SW_N; i++) { float a = dot(SW_A[i].xy, vAhP) - SW_A[i].w * uAhT + SW_P[i]; gd += SW_A[i].xy * SW_A[i].z * cos(a); }
  for (int i = 0; i < CH_N; i++) { float kk = length(CH_A[i].xy); float aa = 1.0 - smoothstep(0.6, 1.6, pxw * kk); float a = dot(CH_A[i].xy, vAhP) - CH_A[i].w * uAhT + CH_P[i]; gd += CH_A[i].xy * CH_A[i].z * cos(a) * aa; }
  vec3 nw = normalize(vec3(-gd.x, 1.0, -gd.y) * vec3(vAhFade * 0.8 + 0.2, 1.0, vAhFade * 0.8 + 0.2)) * (gl_FrontFacing ? 1.0 : -1.0);
  normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.directSpecular *= 0.0;`); };
    om.customProgramCacheKey = () => 'ah_ocean_waves_v6';
    const flat = new THREE.Mesh(pg, om); flat.name = 'ah_ocean'; flat.position.y = WLw; flat.receiveShadow = true; flat.frustumCulled = false;
    flat.onBeforeRender = () => { uT.value = performance.now() / 1000; const L = lightGroup.children.find((c) => c.isDirectionalLight && c.castShadow); if (L) uSun.value.copy(L.position).normalize(); };
    om.side = THREE.DoubleSide;   // seen from below too (the underwater view)
    ocean.visible = false; sc.add(flat); ahWaves = true;
    // underwater world (separate module, see underwater.js): seabed, kelp, light shafts, caustics, blue fog below the surface
    const islandR = Sd.reduce((a, b) => a + b, 0) / N;
    const uw = createUnderwater({ cx, cz, waterY: WLw, seabedY: SEA, islandR, lowGPU: LOW_GPU, sandMap, K });
    uw.addCaustics(sm, 1.4); sc.add(uw.group);
    const life = createAhLife({ cx, cz, waterY: WLw, seabedY: SEA, islandR, lowGPU: LOW_GPU, addCaustics: uw.addCaustics, sfx, loader: gltfLoader });
    sc.add(life.group); ahUW = { uw, water: flat, life }; }
}
function byLoad(spot) {
  if (!byCache.has(spot)) byCache.set(spot, (async () => {
    const t0 = performance.now();
    const ld = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setDRACOLoader(dracoLoader).setKTX2Loader(ktx2Loader);
    const [g, j] = await Promise.all([ld.loadAsync(`./assets/boneyard/spots/${spot}.glb`), fetch(`./assets/boneyard/spots/${spot}.json`).then((r) => r.json())]);
    const AN = renderer.capabilities.getMaxAnisotropy(), emis = [];
    g.scene.traverse((o) => { if (!o.isMesh) return; o.castShadow = !LOW_GPU; o.receiveShadow = true; const m = o.material;   // [perf audit] phones: scenery doesn't cast
      for (const k of ['map', 'normalMap', 'aoMap', 'roughnessMap', 'emissiveMap']) if (m[k]) m[k].anisotropy = AN;
      if (m.emissiveMap || m.emissive?.getHex()) { m.userData.e0 = m.emissiveIntensity || 1; emis.push(m); }
      if (m.alphaTest > 0 || m.transparent) m.side = THREE.DoubleSide; });
    if (spot === 'alien-house') ahIsland(g.scene); else byUnderside(g.scene);
    byBackfaces(g.scene);
    // put the spot's alien position at the origin (where the app's avatar stands) and turn the spot so its
    // hand-placed camera direction lines up with the app camera (+Z), i.e. the same view behind the avatar
    const a = new THREE.Vector3(...j.alien), c = new THREE.Vector3(...j.cam), yaw = Math.atan2(c.x - a.x, c.z - a.z);
    const root = new THREE.Group(), inner = g.scene; inner.position.copy(a).negate(); root.add(inner); root.rotation.y = -yaw;
    // [2026-12-18] user: no start camera behind the wood. On the Deck the authored camera side looks through the overhead
    // beams / bunting, so the spot turns 180° and the camera opens on the clear side (railing behind the avatar).
    if (spot === 'deck') root.rotation.y += Math.PI;
    // [2026-11-19] Alien House 1.9x around the avatar (owner: dollhouse-sized): door 1.12 m -> 2.13 m, ~1.2x the alien's 1.78 m, island with it (same as the teaser)
    if (spot === 'alien-house') root.scale.setScalar(1.9);
    // [2026-11-19] Alien House colours (owner: washed out): saturated grass, blue ocean (less sky glare), warm sand
    if (spot === 'alien-house') { const AH_TINT = { AH_grass_v2: [0x86c75a], AH_ocean_v2: [0x3f8fd6, 0.5], AH_sand_v2: [0xd8b483], AH_sand: [0xd8b483] };
      g.scene.traverse((o) => { const t = o.isMesh && AH_TINT[o.material?.name]; if (!t || o.material.userData.ahTint) return; o.material.userData.ahTint = true; o.material.color.multiply(new THREE.Color(t[0])); if (t[1] != null) o.material.envMapIntensity = t[1]; }); }
    if (spot === 'arena') root.scale.setScalar(1.5);   // crowd ~alien height, wall ~shoulder; scale around the avatar (origin)
    window.__byLoad[spot] = Math.round(performance.now() - t0);
    const released = byReleaseImages(g.scene);
    return { root, emis, j, inner, spot, released };
  })());
  return byCache.get(spot);
}
// [2026-10-25 memory] iOS crash fix. A Boneyard spot carries 44–68 WebP textures (mostly 2048²); decoded they are
// ~0.6–1 GB of RGBA held in the WEB CONTENT process for as long as three.js keeps texture.image. In iOS in-app browsers
// (MetaMask, X, …) the user agent has no 'Safari' token, so GLTFLoader decodes them as ImageBitmaps, which WebKit never
// purges → the content process hits its memory limit and iOS kills it (white page + reload) on the next allocation
// (opening a modal, a pose, a wallet prompt). Fix without touching what is drawn: upload each scenery texture to the GPU
// now (same size / format / mips as before), then drop the CPU copy (ImageBitmap.close()). The GPU texture is unchanged.
// Avatar textures are NOT touched. If the WebGL context is lost and restored, released spots are reloaded (HTTP cache).
function byReleaseImages(root) {
  if (params.has('keepimages')) return 0;
  const seen = new Set(); let n = 0;
  root.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (!m) continue; for (const v of Object.values(m)) if (v?.isTexture && !seen.has(v)) seen.add(v); } });
  for (const t of seen) { try { renderer.initTexture(t); } catch (e) { console.warn('[aoa] initTexture', e); return 0; } }   // all uploaded before any release
  for (const t of seen) {
    const im = t.source?.data; if (!im || typeof im.width !== 'number' || im.isReleased) continue;
    const w = im.width, h = im.height;
    if (typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap) im.close();
    t.source.data = { width: w, height: h, isReleased: true };   // three never re-reads it unless the texture changes (needsUpdate) or the context is restored
    n++;
  }
  return n;
}
// keep only the Boneyard spot on screen in memory: switching spots frees the previous one's GPU textures + geometry
function byEvictOthers(keep) {
  for (const [spot, p] of byCache) {
    if (spot === keep) continue;
    byCache.delete(spot);
    p.then((b) => { b.root.parent?.remove(b.root); b.root.traverse((o) => { if (!o.isMesh) return; o.geometry?.dispose(); for (const m of [].concat(o.material)) { if (!m) continue; for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); } }); }, () => {});
  }
}
renderer.domElement.addEventListener('webglcontextrestored', () => {   // released CPU images can't be re-uploaded: reload the spots
  for (const [spot, p] of [...byCache]) p.then((b) => { if (b.released) byCache.delete(spot); }, () => {});
  setTimeout(() => { if (state.env?.startsWith('boneyard-')) setEnv(state.env); }, 50);
});
// Standing rule: previews have EVERYTHING unlocked for testing (poses, emotes, Frens, Scenes). [2026-12-04] driven by the build-time
// switch js/preview_env.js: true only on Vercel Preview builds (never on alienonape.com); production builds = empty set = gates as always.
const PREVIEW_UNLOCK = PREVIEW_OPEN ? new Set(['house', 'dj', 'cliff', 'deck', 'alien-house', 'arena']) : new Set();
if (PREVIEW_UNLOCK.size) {
  for (const p of POSES) p.free = true;   // [previews only: PREVIEW_OPEN] all poses / emotes (Ki-Charge, Fusion Dance, Instant Transmission, Kamehameha, …)
}
for (const spot of ['house', 'dj', 'cliff', 'deck', 'alien-house', 'arena']) ENVS['boneyard-' + spot] = { tier: spot === 'deck' ? 'epic' : 'legendary', free: spot === 'deck' || PREVIEW_UNLOCK.has(spot), name: ({ dj: 'Boneyard DJ', house: 'Boneyard House', cliff: 'Boneyard Cliff', deck: 'Boneyard Deck', 'alien-house': 'Alien House', arena: 'Arena' })[spot], group: 'Boneyard', swatch: 'linear-gradient(#1a1030,#e8b48c)', async apply() {
    ahUW?.uw.reset();
    const T = AH_DAY, key = 'boneyard-' + spot;
    const b = await byLoad(spot);
    if (state.env !== key) return;
    byEvictOthers(spot);
    lightGroup.clear();
    const e = THREE.MathUtils.degToRad(T.el), ph = (T.u - 0.5) * 2 * Math.PI, yaw = b.root.rotation.y + (T.skyYaw || 0);
    const dir = new THREE.Vector3(Math.cos(ph) * Math.cos(e), Math.sin(e), Math.sin(ph) * Math.cos(e)).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const sun = new THREE.DirectionalLight(T.sun, T.si); sun.position.copy(dir).multiplyScalar(40); sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 1, far: 120 }); sun.shadow.mapSize.setScalar(LOW_GPU ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    lightGroup.add(sun, sun.target);
    // avatar fill: the app's studio-style key from the camera side so the alien reads against the sky plate
    const tod = byTime(), night = tod === 'night', day = tod === 'day';
    const fill = new THREE.DirectionalLight(night ? 0xbcd0ff : day ? 0xfff0d4 : 0xffd2b0, (night ? 1.6 : day ? 1.35 : 1.1) * (T.fillK ?? 1)); fill.position.set(1.5, 2.5, 4); fill.target.position.set(0, 0.9, 0);
    const rim = new THREE.DirectionalLight(night ? 0x7cff4f : day ? 0xffe0a8 : 0xffa060, (night ? 0.9 : day ? 0.55 : 0.8) * (T.fillK ?? 1)); rim.position.set(-2.5, 2.5, -3); rim.target.position.set(0, 1, 0);
    const hemi = new THREE.HemisphereLight(day ? 0xb7d8ff : 0x9fb4ff, day ? 0x8a7a55 : 0x3a2c22, (T.hemi ?? (night ? 0.9 : day ? 0.7 : 0.35)) * (T.hemiK ?? 1));
    lightGroup.add(fill, fill.target, rim, rim.target, hemi);
    envGroup.add(b.root);
    if (typeof b.j.alienYaw === 'number' && !b.yawApplied) { b.yawApplied = true; state.yaw = b.j.alienYaw; }
    if (spot === 'arena') arenaDayMaterials(b.root, cyclePose(CYCLE_JUMPS[state.time] ?? CYCLE_JUMPS.day, 0.84).dayF);
    scene.background = new THREE.Color(0x9cc4ec);
    scene.fog = new THREE.Fog(0x9cc4ec, 1800, 6000);
    renderer.toneMappingExposure = T.exp;
    scene.environmentIntensity = T.env;
    scene.backgroundIntensity = T.bgI;
    if (!byComposer) { byComposer = new EffectComposer(renderer); byComposer.addPass(new RenderPass(scene, camera)); byBloom = new UnrealBloomPass(new THREE.Vector2(vw(), vh()), 1, 0.5, 0.85); byComposer.addPass(byBloom); byComposer.addPass(new OutputPass()); }
    byBloom.strength = T.bloom * (BY_MQ.matches ? 0.7 : 1); byComposer.setPixelRatio(renderer.getPixelRatio()); byComposer.setSize(vw(), vh());   // [2026-10-24] #5: phones: softer bloom so the glow doesn't wash over the body
    // Shared Alien House sky + VIPER sun + day cycle on every Boneyard scene. Midday knobs stay AH_NOON.
    // midAzim comes from the approved AH_DAY sun heading, rotated by this spot's camera-align yaw.
    const midEl = 0.84, midAzim = Math.atan2(dir.z, dir.x);
    const t0 = ahCycleHold?.t ?? (CYCLE_JUMPS[state.time === 'evening' ? 'sunset' : state.time] ?? CYCLE_JUMPS.day);
    if (bySunM?.parent) bySunM.parent.remove(bySunM);
    ensureAhSky();
    if (spot === 'alien-house') hookAhSign(b.root); else ahSign = null;
    ahRig = { sun, fill, rim, hemi, midEl, midAzim, t: t0, playing: ahCycleHold?.playing ?? false, period: ahCycleHold?.period ?? 120, emis: b.emis, root: b.root, spot };
    applyAhCycle(t0);
    window.__byReady = key;
  } };
let lockedLinkEnv = null;
addEventListener('aoa:wallet', (e) => { if (e.detail.holder && lockedLinkEnv && state.env === 'boneyard-deck') { const k = lockedLinkEnv; lockedLinkEnv = null; setEnv(k); } });
let envSeq = 0, pedestalOn = false, pedestalHold = 0;
function syncPedestal() { pedestal.visible = pedestalOn && !pedestalHold; }
const ENV_ALIASES = { greenscreen: 'boneyard-deck', bluescreen: 'boneyard-deck', orange: 'boneyard-deck', green: 'boneyard-deck', chroma: 'boneyard-deck', blue: 'boneyard-deck', 'hdri-studio': 'token', studio: 'token', abduction: 'token', grid: 'token', 'hdri-sky': 'boneyard-deck' };   // old share links ([2026-10-24] Studio + Abduction removed from the list → Token BG)   // old share links
async function setEnv(key) {
  key = ENV_ALIASES[key] || key;
  if (!ENVS[key]) key = 'token';
  // holder lock also applies to direct links: a locked scene falls back to Deck on SET; it opens once a holder wallet connects
  if (ENVS[key].tier && !ENVS[key].free && wallet.isLocked(ENVS[key].tier)) { lockedLinkEnv = key; key = 'boneyard-deck'; if (state.time !== 'sunset') { state.time = 'sunset'; syncTimeUI(); } }   // [2026-12-18] locked-scene fallback opens on SET, not night
  else if (key !== 'boneyard-deck') lockedLinkEnv = null;
  // Keep the shared cycle time when moving between Boneyard scenes. Alien House still opens on day when you
  // arrive from a non-Boneyard env (or first load with no time=). Evening maps to sunset now that every spot has SET.
  if (key.startsWith('boneyard-') && state.time === 'evening') { state.time = 'sunset'; syncTimeUI(); }
  if (key === 'boneyard-alien-house' && state.env && !state.env.startsWith('boneyard-')) { state.time = 'day'; syncTimeUI(); }
  hideAhSky();
  const seq = ++envSeq;
  state.env = key; applyPixelRatio();
  envGroup.clear(); scene.fog = null; scene.backgroundBlurriness = 0;
  renderer.toneMappingExposure = 0.9; scene.environmentIntensity = 1; scene.backgroundIntensity = 1;
  const so = ENVS[key].stageOffset || [0, 0, 0]; stage.position.x = so[0]; stage.position.z = so[2];
  try { await ENVS[key].apply(); } catch (e) { console.warn('[aoa] env failed', key, e); toast(`${ENVS[key].name} failed to load`); if (seq === envSeq) { await ENVS.studio.apply(); } }
  if (seq !== envSeq) return;
  frameCamera();
  updateLabels();
  history.replaceState(null, '', `?${buildQuery()}`);
  state.envReady = key;
  emit('update');
}
function applyEnvForToken() { if (state.env === 'token') setEnv('token'); }

// drag-to-turn when the camera is locked (fixed-camera envs)
let drag = null;
canvas.addEventListener('pointerdown', (e) => { if (!controls.enableRotate) drag = { x: e.clientX, yaw: state.yaw }; });
addEventListener('pointermove', (e) => { if (drag) state.yaw = drag.yaw + (e.clientX - drag.x) * 0.4; });
addEventListener('pointerup', () => { drag = null; });

// ───────────────────────── export ─────────────────────────
// Delivery. Exports finish asynchronously (render → encode, or a 4 s recording), so by then the tap's user
// activation is often gone. Desktop/Android: a plain <a download> click works without activation; the blob URL is
// kept alive for a minute (revoking it after 1 s could kill slow/large downloads). iOS/iPadOS: Safari's <a download>
// lands silently in Files › Downloads (or is dropped), so prefer the share sheet ("Save Image" / "Save Video");
// navigator.share needs a fresh tap, so when the activation has expired we show a "tap to save" button instead.
// The success toast only appears once the download/share was actually triggered; failures show an error toast.
const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function anchorDownload(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener'; a.style.display = 'none';
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 60000);
}
function openBlob(blob) {                        // last resort (old iOS without download/share): show it, long-press to save
  const url = URL.createObjectURL(blob), w = window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 120000);
  return !!w;
}
let savePromptEl = null;
function savePrompt(label, onTap) {             // fresh-gesture fallback for the iOS share sheet
  savePromptEl?.remove();
  const box = document.createElement('div'); box.id = 'aoaSave';
  box.style.cssText = 'position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 96px);transform:translateX(-50%);z-index:50;display:flex;gap:6px;align-items:stretch;font:800 15px/1 system-ui,-apple-system,sans-serif;filter:drop-shadow(0 6px 18px #0009)';
  const go = document.createElement('button'); go.type = 'button'; go.textContent = `⬇ Tap to save ${label}`;
  go.style.cssText = 'padding:15px 20px;border:0;border-radius:12px;background:#7cff4f;color:#071002;font:inherit;letter-spacing:.02em;white-space:nowrap;cursor:pointer';
  const x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Dismiss');
  x.style.cssText = 'padding:0 14px;border:0;border-radius:12px;background:#111a2d;color:#fff;font:inherit;cursor:pointer';
  const close = () => { clearTimeout(t); box.remove(); if (savePromptEl === box) savePromptEl = null; };
  go.onclick = () => { close(); onTap(); }; x.onclick = close;
  box.append(go, x); document.body.appendChild(box); savePromptEl = box;
  const t = setTimeout(close, 60000);
}
async function shareFile(file, okMsg, label, blob) {
  try { await navigator.share({ files: [file] }); toast(okMsg); return true; }
  catch (e) {
    if (e?.name === 'AbortError') { toast('Save cancelled'); return false; }
    if (e?.name === 'NotAllowedError') return 'gesture';
    console.warn('[aoa] share failed, falling back to download', e);
    try { anchorDownload(blob, file.name); toast(okMsg); return true; } catch { return openBlob(blob) ? (toast(okMsg), true) : (toast(`${label} export failed`), false); }
  }
}
async function deliver(blob, name, okMsg = 'Saved', label = 'File') {
  try {
    if (!blob || !blob.size) throw new Error('empty export');
    if (IS_IOS) {
      const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
      if (navigator.canShare?.({ files: [file] })) {
        const active = navigator.userActivation ? navigator.userActivation.isActive : true;
        const r = active ? await shareFile(file, okMsg, label, blob) : 'gesture';
        if (r !== 'gesture') return r;
        return await new Promise((res) => savePrompt(label, () => shareFile(file, okMsg, label, blob).then((r2) => {
          if (r2 === 'gesture') { anchorDownload(blob, name); toast(okMsg); res(true); } else res(r2);
        })));
      }
    }
    anchorDownload(blob, name); toast(okMsg); return true;
  } catch (e) { console.error('[aoa] export delivery failed', e); toast(`${label} export failed`, 3000); return false; }
}
const download = (blob, name, okMsg = `Saved ${name}`) => deliver(blob, name, okMsg, 'File');

// Export framing: independent of the on-screen camera offset (layout insets that make room for side panels / sheets).
// The avatar is centred horizontally, full body, ~10 % headroom and ~7 % floor room, seen from the current orbit angle.
// `sample` evaluates the active clip/pose over its loop so a dance never leaves the frame; `spin` reserves room for yaw.
let exportCam = false;
function exportFraming(aspect, { sample = false, spin = false } = {}) {
  if (!state.body || ENVS[state.env]?.camera) return null;     // fixed-camera plates keep their composite framing
  const objs = [state.body.scene, ...[...state.parts.values()].map((p) => p.scene), ...(state.chesp && chesp ? [chesp.scene] : []), ...(state.cosmo && cosmo ? [cosmo.scene] : []), ...(state.nana && nana ? [nana.scene] : []), ...(state.mutant && mutant ? [mutant.scene] : []), ...(state.bakc != null && bakcDog ? [bakcDog.pivot] : [])];
  stage.updateMatrixWorld(true);
  const box = skinnedBox(objs);
  if (sample) {
    const prevT = timeOverride, mt = mixer?.time ?? 0, d = Math.max(activeAction?.getClip().duration || 4, state.chesp && chesp ? chesp.Df + chesp.Di : 0, state.cosmo ? COSMO_CHEER_DURATION : 0);
    for (let i = 1; i <= 10; i++) { timeOverride = (d * i) / 10; updatePose(0); box.union(skinnedBox(objs)); }
    timeOverride = prevT; if (mixer) mixer.setTime(mt); updatePose(0);
  }
  if (box.isEmpty()) return null;
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const dir = camera.position.clone().sub(controls.target); if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1); dir.normalize();
  const flat = new THREE.Vector3(dir.x, 0, dir.z).normalize();
  const wb = spin ? Math.hypot(size.x, size.z) : Math.abs(flat.z) * size.x + Math.abs(flat.x) * size.z;
  const TOP = 0.10, BOT = 0.07, hb = Math.max(size.y, 0.5), need = hb / (1 - TOP - BOT);
  const V = Math.max(need, wb / 0.8 / aspect);                 // visible world height at the target plane
  const target = new THREE.Vector3(c.x, c.y + ((TOP - BOT) / 2) * need, c.z);
  const vfov = (camera.fov * Math.PI) / 180, depth = (Math.abs(flat.x) * size.x + Math.abs(flat.z) * size.z) / 2;
  const dist = V / 2 / Math.tan(vfov / 2) + depth * 0.5;
  return { target, pos: target.clone().addScaledVector(dir, dist) };
}
// `view`: keep the on-screen camera (angle, distance, pan, zoom), centred on the orbit target (no UI view offset)
async function renderStill({ transparent = false, width, height, square = false, centered = false, view = false } = {}) {
  if (state.body) { updatePose(0); byFeet(); }   // pose/time and feet snap current even if no frame has rendered since (slow GPUs)
  const prevSize = renderer.getSize(new THREE.Vector2()), prevPR = renderer.getPixelRatio();
  const prevBg = scene.background, prevAspect = camera.aspect;
  const w = width || (square ? 1080 : Math.round(vw() * 2)), h = height || (square ? 1080 : Math.round(vh() * 2));
  const hiddenEnv = [];
  const pedWas = pedestal.visible; pedestal.visible = false;   // UI decoration: never in exports
  if (transparent) { scene.background = null; envGroup.children.forEach((c) => { if (c.visible) { hiddenEnv.push(c); c.visible = false; } }); if (bySunM?.visible) { hiddenEnv.push(bySunM); bySunM.visible = false; } renderer.setClearColor(0x000000, 0); }
  const prevView = camera.view ? { ...camera.view } : null, prevZoom = camera.zoom;
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  camera.clearViewOffset(); camera.zoom = view ? prevZoom : 1;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const prevPos = camera.position.clone(), prevTarget = controls.target.clone();
  const fr = centered ? exportFraming(w / h) : null;            // exports ignore the UI's view offset / zoom
  const prevUp = camera.up.clone(); if (fr) camera.up.set(0, 1, 0);   // [2026-11-19] free orbit: exports are always level
  if (fr) { camera.position.copy(fr.pos); camera.lookAt(fr.target); }
  // render twice: the first render after a pose/light/material change can draw skinned meshes with the previous
  // frame's bone matrices (seen as a stale yaw in PFP exports); the second one is always current
  renderer.render(scene, camera); renderer.render(scene, camera);
  // synchronous snapshot: canvas.toBlob may read the canvas after later rAF renders
  const dataURL = canvas.toDataURL('image/png');
  // restore (synchronously, before any await, so overlapping calls / rAF renders never see the temporary size)
  scene.background = prevBg; hiddenEnv.forEach((c) => (c.visible = true)); pedestal.visible = pedWas;
  camera.up.copy(prevUp); if (fr) { camera.position.copy(prevPos); camera.lookAt(prevTarget); }
  renderer.setPixelRatio(prevPR); renderer.setSize(prevSize.x, prevSize.y, false); needRender(2);
  camera.aspect = prevAspect; camera.zoom = prevZoom;
  if (prevView && prevView.enabled) camera.setViewOffset(prevView.fullWidth, prevView.fullHeight, prevView.offsetX, prevView.offsetY, prevView.width, prevView.height);
  camera.updateProjectionMatrix();
  return (await fetch(dataURL)).blob();
}
const fname = (suffix, ext = 'png') => `${state.coll === 'bayc' || state.coll === 'botb' ? state.coll : 'aoa'}-${state.id}-${state.pose}-${state.env}${suffix ? '-' + suffix : ''}.${ext}`;
// non-holder exports: small semi-transparent 'AoA STUDIO' mark burned into the pixels, bottom-right
function drawWatermark(g, w, h) {
  const fs = Math.max(11, Math.round(Math.min(w, h) * 0.024)), pad = Math.round(fs * 1.1);
  g.save(); g.globalAlpha = 0.42; g.font = `700 ${fs}px Rajdhani, "Arial Narrow", Arial, sans-serif`;
  g.textBaseline = 'alphabetic'; g.textAlign = 'right';
  const txt = 'AoA STUDIO', sp = fs * 0.22; let tw = 0; for (const ch of txt) tw += g.measureText(ch).width + sp; tw -= sp;
  const x0 = w - pad - tw, y = h - pad;
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = fs * 0.2; g.shadowOffsetY = 1;
  g.fillStyle = '#F5F3EE'; g.textAlign = 'left'; let x = x0; for (const ch of txt) { g.fillText(ch, x, y); x += g.measureText(ch).width + sp; }
  // [2026-10-25] the mark left of the text is the AoA UFO Logo 2.0 (straight-wing take C) in brand red #FF1B20 at 78 %
  // (it replaces the plain red dot; one mark only). Falls back to the dot only if the SVG hasn't decoded yet.
  const lg = wmLogo(Math.round(fs * 1.05));
  if (lg) { g.globalAlpha = 0.78; g.shadowColor = 'rgba(0,0,0,.35)'; g.drawImage(lg, x0 - fs * 0.4 - lg.width, y - fs * 0.36 - lg.height / 2); }
  else { const r = fs * 0.3; g.fillStyle = '#FF1B20'; g.beginPath(); g.arc(x0 - r - fs * 0.45, y - fs * 0.36, r, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
const WM_LOGO = Object.assign(new Image(), { src: 'assets/brand/aoa_ufo_2_0_take_c_mono.svg?v=bk202612180906', decoding: 'async' }), wmLogoC = new Map();
function wmLogo(hgt) {   // tinted, size-cached canvas of the logo (drawn every recorded frame → no per-frame tinting)
  if (!WM_LOGO.complete || !WM_LOGO.naturalWidth) return null;
  let c = wmLogoC.get(hgt); if (c) return c;
  const ar = WM_LOGO.naturalWidth / WM_LOGO.naturalHeight; c = document.createElement('canvas'); c.width = Math.max(1, Math.round(hgt * ar)); c.height = hgt;
  const x = c.getContext('2d'); x.drawImage(WM_LOGO, 0, 0, c.width, c.height); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#FF1B20'; x.fillRect(0, 0, c.width, c.height);
  if (wmLogoC.size > 6) wmLogoC.clear(); wmLogoC.set(hgt, c); return c;
}
const needsWatermark = () => !wallet.holder;
async function stampBlob(blob) {
  if (!blob || !needsWatermark()) return blob;
  try { await document.fonts?.load?.('700 20px Rajdhani'); } catch {}
  const img = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0); drawWatermark(g, c.width, c.height); img.close?.();
  return new Promise((r) => c.toBlob((b) => r(b || blob), 'image/png'));
}
async function exportPNG(opts = {}) {
  if (AR.active && AR.api) return AR.api.photo();
  // SNAP / PNG 2x / transparent PNG: the user's framing (KEEP_USER_FRAMING); square exports keep the centred full-body framing
  const view = KEEP_USER_FRAMING && !opts.square;
  let b; try { b = await stampBlob(await renderStill({ centered: !view, view, ...opts })); } catch (e) { console.error('[aoa] PNG export failed', e); toast('PNG export failed', 3000); return null; }
  await deliver(b, fname(opts.transparent ? 'transparent' : opts.square ? 'pfp' : ''), 'PNG saved', 'PNG'); return b;
}
// ── 3D front-facing PFP (NFT-style bust) ──
// Square, straight-on telephoto camera, the whole head + headwear with headroom, centred, down to the upper
// chest; token Background-trait colour; soft even studio light with no floor shadow; neutral idle pose.
const PFP = { size: 1080, fov: 16, shoulderLine: 0.75, headroom: 0.12, hwHeadroom: 0.06, pitch: 9, exposure: 0.9 };
function pfpFraming() {
  stage.updateMatrixWorld(true);
  const P = state.body.poser, parts = [...state.parts].filter(([s]) => !state.hidden.has(s)).map(([, p]) => p.scene);
  const crown = skinnedBox([state.body.scene]).max.y, top = skinnedBox([state.body.scene, ...parts]).max.y;
  const head = P.pos('head', new THREE.Vector3());
  const shoulderY = (P.pos('upperarm_l', new THREE.Vector3()).y + P.pos('upperarm_r', new THREE.Vector3()).y) / 2;
  // frame height: crown at `headroom` from the top edge, shoulders at `shoulderLine`; grow if headwear needs it
  const H = Math.max((crown - shoulderY) / (PFP.shoulderLine - PFP.headroom), (top - shoulderY) / (PFP.shoulderLine - PFP.hwHeadroom));
  const frameTop = shoulderY + PFP.shoulderLine * H, cy = frameTop - H / 2;
  const fwd = state.body.basis.fwd.clone().applyQuaternion(stage.quaternion);
  const dist = (H / 2) / Math.tan(THREE.MathUtils.degToRad(PFP.fov / 2));
  const target = new THREE.Vector3(head.x, cy, head.z);
  return { H, target, pos: target.clone().addScaledVector(fwd, dist), crown, top, shoulderY };
}
function pfpLights(center) {
  lightGroup.clear();
  const at = (x, y, z) => center.clone().add(new THREE.Vector3(x, y, z));
  const hemi = new THREE.HemisphereLight(0xffffff, 0x3a3a3a, 1.0);
  const key = new THREE.DirectionalLight(0xffffff, 0.95); key.position.copy(at(1.4, 1.8, 4)); key.target.position.copy(center);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.copy(at(-2.4, 0.6, 3)); fill.target.position.copy(center);
  const rim = new THREE.DirectionalLight(0xffffff, 0.4); rim.position.copy(at(0, 2.2, -3)); rim.target.position.copy(center);
  lightGroup.add(hemi, key, key.target, fill, fill.target, rim, rim.target);
}
// tame very glossy skins (e.g. titanium: specularColor 1.86, ior 2.8) and mirror-chrome metals for the PFP only
function softenMaterials() {
  const saved = [];
  for (const root of [state.body.scene, ...[...state.parts.values()].map((p) => p.scene)]) root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m || saved.some((x) => x.m === m)) continue;
      saved.push({ m, env: m.envMapIntensity, spec: m.specularIntensity, ior: m.ior, rough: m.roughness, rmap: m.roughnessMap });
      if (m.metalness >= 0.5) { m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.6); m.roughness = Math.max(m.roughness, 0.3); continue; }
      // "glossy" dielectric skins (titanium & co. ship ior 2.8 / specularColor 1.86 over a near-mirror roughness map)
      const glossy = (m.ior ?? 1.5) > 1.6 || (m.specularColor && Math.max(m.specularColor.r, m.specularColor.g, m.specularColor.b) > 1.2);
      m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, 0.25);
      if (m.specularIntensity !== undefined) m.specularIntensity = Math.min(m.specularIntensity, 0.18);
      if (m.ior !== undefined) m.ior = Math.min(m.ior, 1.5);
      if (glossy && m.roughnessMap) { m.roughnessMap = null; m.roughness = 0.4; m.needsUpdate = true; }
    }
  });
  return () => saved.forEach(({ m, env, spec, ior, rough, rmap }) => {
    m.envMapIntensity = env; if (spec !== undefined) m.specularIntensity = spec; if (ior !== undefined) m.ior = ior; m.roughness = rough;
    if (m.roughnessMap !== rmap) { m.roughnessMap = rmap; m.needsUpdate = true; }
  });
}
async function renderPFP(size = PFP.size) {
  const prev = { env: state.env, yaw: state.yaw, pose: state.pose, p: camera.position.clone(), t: controls.target.clone(), fov: camera.fov, up: camera.up.clone() };
  if (prev.pose !== 'idle') await setPose('idle');
  state.yaw = 0; timeOverride = 0; state.pfpPitch = PFP.pitch; updatePose(0);
  const fr = pfpFraming();
  pfpLights(fr.target); envGroup.visible = false; chespGroup.visible = false; cosmoGroup.visible = false; nanaGroup.visible = false; mutantGroup.visible = false; bakcGroup.visible = false; itFxG.scale.setScalar(0); kiAura.scale.setScalar(0); scene.fog = null;   // PFP: avatar bust only (no Alien Frens)
  const bg = state.bg || DEFAULT_BG;
  setGeneratedBackground(gradientTexture([[0, bg.inner], [1, bg.outer]], { radial: true })); scene.environment = roomEnv; scene.backgroundBlurriness = 0;
  renderer.toneMappingExposure = PFP.exposure;
  const restoreMats = softenMaterials();
  camera.fov = PFP.fov; camera.up.set(0, 1, 0); camera.position.copy(fr.pos); controls.target.copy(fr.target); camera.lookAt(fr.target); camera.updateProjectionMatrix();
  let blob;
  try { blob = await renderStill({ width: size, height: size }); }
  finally {
    restoreMats(); envGroup.visible = true; chespGroup.visible = true; cosmoGroup.visible = true; nanaGroup.visible = true; mutantGroup.visible = true; bakcGroup.visible = true; itFxG.scale.setScalar(1); kiAura.scale.setScalar(1); timeOverride = null; state.pfpPitch = 0; state.yaw = prev.yaw;
    if (prev.pose !== state.pose) await setPose(prev.pose);
    await setEnv(prev.env);
    camera.fov = prev.fov; camera.up.copy(prev.up); camera.position.copy(prev.p); controls.target.copy(prev.t); camera.updateProjectionMatrix(); controls.update();
  }
  return blob;
}
async function exportPFP() {
  if (AR.active) { toast('3D PFP is made in the studio. Exit AR first', 2600); return null; }
  let blob; try { blob = await stampBlob(await renderPFP()); } catch (e) { console.error('[aoa] PFP export failed', e); toast('3D PFP export failed', 3000); return null; }
  await deliver(blob, fname('pfp'), '3D PFP saved', '3D PFP'); return blob;
}
let recording = false, recFrame = null;
// SNAP / RECORD keep the user's framing (orbit angle, distance, pan and zoom of the on-screen camera). Only the UI view
// offset (which shifts the avatar into the free area beside the panels) is dropped, so the shot is centred on the orbit
// target in the full frame. false = the earlier behaviour: re-framed to the centred full-body export framing.
const KEEP_USER_FRAMING = true;
// WebCodecs path (js/recorder.js). [2026-10-31] constant 30 fps (X wants CFR): the clip is exactly N = seconds*30 frames
// on a 1/30 s grid. Each rendered frame fills the grid slot nearest its real time; slots the renderer missed (slow device,
// busy encoder, hidden tab) repeat the previous picture, and the tail is held to frame N. Called from tick() after the render.
function recordFrames(enc, w, h, seconds, wm, onStart) {
  const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
  const g = c2.getContext('2d', { alpha: false, willReadFrequently: true });   // read back per frame (limited-range I420, js/recorder.js)
  const FPS = 30, FD = 1e6 / FPS, N = Math.max(15, Math.round(seconds * FPS));   // >= 0.5 s (X minimum)
  return new Promise((resolve, reject) => {
    let t0 = null, k = 0, done = false, drawn = false;
    const draw = () => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      const sw = canvas.width, sh = canvas.height, s = Math.min(sw / w, sh / h), cw = w * s, ch = h * s;   // centre crop to the clip's aspect (only differs past 3:1)
      g.drawImage(canvas, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, h); if (wm) drawWatermark(g, w, h); drawn = true; fresh = true; };
    let fresh = false;
    const put = () => { enc.add(c2, k * FD, FD, !fresh); fresh = false; k++; };
    const finish = () => {
      if (done) return; done = true; recFrame = null; clearTimeout(guard);
      try { if (!drawn) draw(); while (k < N) put(); } catch (e) { /* keep what was recorded */ }
      enc.finish().then(resolve, reject);
    };
    const guard = setTimeout(finish, seconds * 1000 + 4000);     // frames too slow or none (hidden tab): stop anyway
    recFrame = () => {
      if (done) return;
      try {
        const now = performance.now();
        if (t0 === null) { t0 = now; onStart?.(t0); }
        const slot = Math.min(N - 1, Math.round(((now - t0) * 1000) / FD));
        if (slot < k) return;                                    // 60/120 Hz screens: wait for the next 1/30 s slot
        if (drawn) while (k < slot) put();                       // missed slots: repeat the last picture
        if (k > 0 && k < N - 1 && enc.backlog > 6) return;      // encoder behind: this slot gets repeated later
        draw(); put();
        if (k >= N) finish();
      } catch (e) { done = true; recFrame = null; clearTimeout(guard); enc.cancel(); reject(e); }
    };
  });
}
async function exportVideo(seconds, { spin = false } = {}) {
  if (AR.active && AR.api) return AR.api.video(seconds || 5);
  if (recording) { toast('Already recording…'); return null; }
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const aTypes = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=opus'];
  const mrOk = (t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t);
  let mime = types.find(mrOk);
  const aMime = aTypes.find(mrOk);
  if (!hasWebCodecs() && (!mime || !canvas.captureStream)) { toast('Video recording not supported in this browser', 3000); return null; }
  if (seconds == null) {
    const d = activeAction?.getClip().duration;
    seconds = d ? d * Math.max(1, Math.round(4 / d)) / state.speed : 4;     // whole loops of the active dance, ~4 s
    state.paused = false;
  }
  if (oneShotRoot && !mixer) { const r = oneShotRoot; await setPose(r); }   // [2026-10-25] the finished 'Put on GOchain' replays from frame 0
  if (state.pose === 'gc-puton') GC.spring.init = false;   // 'Put on GOchain' restarts with the chain in the hands
  recording = true;
  // the video records the live canvas. While it runs the export owns the camera (exportCam: no frameCamera() /
  // applyViewOffset() resets) and it is centred (no UI view offset). KEEP_USER_FRAMING: position / target / zoom stay
  // exactly as the user framed them; otherwise the centred full-body export framing is used and restored afterwards.
  const prev = { p: camera.position.clone(), t: controls.target.clone(), zoom: camera.zoom };
  const fr = KEEP_USER_FRAMING || ENVS[state.env]?.camera ? null : exportFraming(vw() / vh(), { sample: true, spin });
  const ownCam = !!state.body && !ENVS[state.env]?.camera;    // fixed-camera plates keep their composite camera
  restartAllClocks();                                       // [2026-10-24] Record starts every animation (pose, dance, frens, FX) and its sound at frame 0
  recHold = true;                                           // …held at 0 until the first frame is in the file (startTimer)
  if (ownCam) {
    exportCam = true; camera.clearViewOffset();
    if (fr) { camera.zoom = 1; camera.up.set(0, 1, 0); controls.target.copy(fr.target); camera.position.copy(fr.pos); }
    camera.updateProjectionMatrix(); controls.update();
  }
  document.body.classList.add('aoa-recording'); emit('recording');
  let blob = null, iv = null, ext = mime?.includes('webm') ? 'webm' : 'mp4';
  let cap = null;
  const startTimer = (t0) => { recHold = false; cap?.mark(); $('rec').classList.remove('hidden'); iv = setInterval(() => { $('recT').textContent = Math.min(seconds, (performance.now() - t0) / 1000).toFixed(1); }, 100); };
  try {
    const wm = needsWatermark();
    const [w, h] = xSize(canvas.width, canvas.height);   // [2026-10-31] X limits (<= 1920x1200 / 1200x1900, even)
    // [2026-10-24] audio: tap the SFX bus. WebCodecs path → AudioEncoder (AAC, else Opus) muxed into the MP4; if this browser
    // can't encode audio that way but MediaRecorder can record canvas + audio, use MediaRecorder so the clip keeps its sound.
    cap = !hasWebCodecs() ? null : await startRecAudio().catch((e) => { console.warn('[aoa] rec audio unavailable', e); return null; });
    const ac = cap && hasWebCodecs() ? await pickAudioCodec(cap.sampleRate).catch(() => null) : null;
    // [2026-10-31] WebCodecs always wins when it exists (H.264 + AAC MP4, CFR 30, X-sized). MediaRecorder (canvas-sized,
    // variable-rate, fragmented MP4 or WebM) is only the last resort for browsers without WebCodecs.
    const preferMR = false;
    let enc = hasWebCodecs() && !preferMR ? await createMp4Encoder({ width: w, height: h, fps: 30, bitrate: 8e6, audio: ac }).catch((e) => { console.warn('[aoa] WebCodecs recorder unavailable', e); return null; }) : null;
    if (enc && ac) { const c = cap; enc.setAudio(() => c.stop(seconds)); }
    if ((!enc || !ac) && cap) { cap.stop(0).catch(() => {}); cap = null; }    // no AAC encoder: silent AAC track; MediaRecorder path: the live MediaStream track carries the sound
    const recAudio = !enc && aMime ? sfx.recStream() : null;
    if (recAudio) { mime = aMime; ext = mime.includes('webm') ? 'webm' : 'mp4'; }
    console.info('[aoa] record', enc ? `webcodecs ${enc.codec} ${w}x${h}${ac ? ' + ' + ac.config.codec : ' + silent aac'}` : `mediarecorder ${mime}${recAudio ? ' + audio' : ''}`);
    pedestalHold++; syncPedestal();
    try {
      if (enc) { blob = await recordFrames(enc, w, h, seconds, wm, startTimer); ext = 'mp4'; }
      else {
        if (!mime || !canvas.captureStream) throw new Error('no video encoder');
        let src = canvas;
        if (wm) {                       // record a 2D copy of the live canvas with the mark burned in
          const c2 = document.createElement('canvas'); c2.width = canvas.width; c2.height = canvas.height; const g = c2.getContext('2d');
          recFrame = () => { if (c2.width !== canvas.width || c2.height !== canvas.height) { c2.width = canvas.width; c2.height = canvas.height; } g.clearRect(0, 0, c2.width, c2.height); g.drawImage(canvas, 0, 0); drawWatermark(g, c2.width, c2.height); };
          recFrame(); src = c2;
        }
        const stream = src.captureStream(30);
        if (recAudio) for (const t of recAudio.getAudioTracks()) stream.addTrack(t.clone());
        const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 }), chunks = [];
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        const done = new Promise((r, j) => { rec.onstop = r; rec.onerror = (e) => j(e.error || e); });
        // exact clip length: start the clock only once the recorder runs and a first frame is in the stream, and stop only after
        // a frame at/after the deadline is in it (the file's duration is first→last frame, so slow first/last frames shortened it)
        const frame2 = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        try {
          const started = new Promise((r) => { rec.onstart = r; }); rec.start(250);
          // [2026-10-25] never hang on a recorder that doesn't report 'start' (seen headless): go on once it is recording, else fail cleanly
          await Promise.race([started, new Promise((r) => setTimeout(r, 2500))]); if (rec.state !== 'recording') throw new Error('MediaRecorder did not start'); await Promise.race([frame2(), new Promise((r) => setTimeout(r, 1000))]);
          startTimer(performance.now());
          await new Promise((r) => setTimeout(r, seconds * 1000)); await Promise.race([frame2(), new Promise((r) => setTimeout(r, 120))]); rec.stop(); await done; }
        finally { stream.getTracks().forEach((t) => t.stop()); }
        const type = mime.split(';')[0];
        blob = new Blob(chunks, { type });
        // MediaRecorder MP4s can carry a header duration that doesn't match their samples: rewrite it from the samples
        if (type === 'video/mp4') blob = new Blob([fixMp4Duration(await blob.arrayBuffer())], { type });
      }
    } finally { pedestalHold--; syncPedestal(); }
  } catch (e) { console.error('[aoa] video export failed', e); toast('Video export failed', 3000); blob = null; }
  finally {
    clearInterval(iv); recFrame = null; $('rec').classList.add('hidden');
    if (ownCam) {
      exportCam = false;
      if (fr) { camera.position.copy(prev.p); controls.target.copy(prev.t); }   // KEEP_USER_FRAMING: the camera stays where the user has it
      camera.zoom = prev.zoom; applyViewOffset(); controls.update();
    }
    recHold = false;
    recording = false; document.body.classList.remove('aoa-recording'); emit('recording');
  }
  if (blob) await deliver(blob, fname('loop', ext), 'Video saved', 'Video');
  return blob;
}

// ───────────────────────── UI hooks ─────────────────────────
// The Game Locker (layouts/a.js) owns all UI; the viewer only tells it when to re-render.
function rebuildPanel() { queueMicrotask(() => emit('update')); }
function refreshPosePanel() {}
// [2026-11-23] BAYC fren only: load the same GOchain GLBs onto the ape rig (no setSlot / no wardrobe UI).
async function wearBaycGochain() {
  if (state.coll !== 'bayc' || !state.body) return;
  if (state.parts.get('chain')?.file === GOCHAIN.slotFile) return;
  state.hidden.delete('chain');
  await setGOchain('chain');
}
async function setSlot(slot, value) {
  // [2026-11-23] preview: BAYC wardrobe is unlocked for testing. This guard was BAYC-only; the alien path below is unchanged.
  state.choice[slot] = value;
  state.hidden.delete(slot);
  if (slot === 'skin') {                      // auto-pair the eyes with the skin (see SKIN_EYES in config.js)
    const pair = value === 'original' ? 'original' : SKIN_EYES[value];
    if (pair !== undefined) { state.choice.eyes = pair; state.hidden.delete('eyes'); }
  }
  showLoading(`Loading ${SLOTS[slot].label}`);
  try { await applyWardrobe(); } catch (e) { console.error(e); toast(`Failed: ${e.message || e}`); }
  hideLoading(); rebuildPanel(); history.replaceState(null, '', `?${buildQuery()}`);
}
function updateLabels() {}

// [2026-10-24] one restart for everything that animates: pose clock, mixer clip, frens, and the SFX tied to them
// (the SFX ticks see the clock go back and re-trigger from 0; stopping them here makes the restart immediate + clean)
function restartAllClocks() {
  poseTime = 0; clock.getDelta();
  if (activeAction) { activeAction.time = 0; mixer?.update(0); }
  // [2026-11-13] Record / Restart: replay Ki-Charge (and a carried aura on GM) from frame 0 — kiLit/kiCarryT must not keep the hover clock
  if (kiCarry && isKiGmId(state.pose)) { kiCarryT = 0; kiLit = false; }
  chespTime = 0; cosmoTime = 0; nanaTime = 0; mutantTime = 0; bakcTime = 0; voidsTime = 0; voidsSfxStop(0.05); mudSfxStop(0.05); mudSfxFired = [];
  if (kfSfx) { for (const h of kfSfx.h) h?.stop(0.05); kfSfx = null; }
  if (itSfx) { for (const h of itSfx.h) h?.stop(0.05); itSfx = null; }
  kmSfxStop(0.05);
  fdSfxStop(); fdLastT = -1;
  needRender();
}
// [perf 2026-10-24] pixel-ratio cap: phones draw the heavy Boneyard scenes at 1.5x; every light scene (and desktop) keeps 2x → the avatar stays crisp
function applyPixelRatio() {
  let pr = Math.min(devicePixelRatio, LOW_GPU && state.env?.startsWith('boneyard-') ? 1.5 : 2);
  if (stageFS) { const b = stageBox(); pr = Math.min(3, Math.max(pr, 1440 / Math.max(b[0], b[1]))); }   // [2026-10-31] stage: >= 1440 px long side
  if (renderer.getPixelRatio() === pr) return;
  renderer.setPixelRatio(pr); renderer.setSize(vw(), vh(), false);
  if (byComposer) { byComposer.setPixelRatio(pr); byComposer.setSize(vw(), vh()); }
}
function onResize() {
  if (stageFS) applyPixelRatio();
  placeStage();   // [2026-10-31] full-screen stage frame (also re-applied after aoa.attach resets the canvas style)
  requestAnimationFrame(() => placeByBar());
  renderer.setSize(vw(), vh(), false); camera.aspect = vw() / vh(); camera.updateProjectionMatrix();
  if (byComposer) { byComposer.setPixelRatio(renderer.getPixelRatio()); byComposer.setSize(vw(), vh()); }   // [audit] the bloom composer kept its old size after fold/unfold/rotate
  if (controls.enableRotate) applyViewOffset();
  clearTimeout(onResize._t); onResize._t = setTimeout(() => { if (['studio', 'token'].includes(state.env)) setEnv(state.env); }, 150);
}
addEventListener('resize', onResize);

// ───────────────────────── loop ─────────────────────────
let frames = 0, rodLast = 0, rodYaw = null, draws = 0;
const rodCam = new THREE.Matrix4(), rodAlways = params.has('alwaysrender');
function rodActive() {
  if (rodAlways || recording || recFrame || exportCam || AR.active || ARM.active || ARM.hook || !$('loading').classList.contains('done')) return true;
  if (state.paused) return false;
  if (ahWaves && state.env === 'boneyard-alien-house') return true;   // [2026-11-19] the ocean waves keep moving
  if (mixer) return true;
  if (POSES.find((p) => p.id === state.pose)?.animated) return true;
  return !!(state.chesp || state.cosmo || state.nana || state.mutant || state.voids || state.mudwater) || state.bakc != null;
}
function rodShouldDraw() {
  const now = performance.now();
  camera.updateMatrixWorld();
  const camMoved = !camera.matrixWorld.equals(rodCam) || rodYaw !== state.yaw;
  let draw = camMoved || rodDirty > 0 || rodActive();
  if (!draw) draw = now - rodLast >= (pedestal.visible && pedestalOn ? 33 : 250);
  if (!draw) return false;
  if (rodDirty > 0) rodDirty--;
  rodCam.copy(camera.matrixWorld); rodYaw = state.yaw; rodLast = now; draws++;
  return true;
}
// [2026-10-25] the render loop can't die: one exception in a frame used to stop requestAnimationFrame for good (frozen
// scene, as after the fusion reveal on phones); now it is logged (once per message) and the next frame is scheduled.
const tickErrs = new Set();
const raf = (f) => { if (!ARM.noRaf) requestAnimationFrame(f); };   // ARMORY manual stepping (preview capture) runs frames synchronously
function tick() {
  if (ARM.manual && !ARM.noRaf) { clock.getDelta(); requestAnimationFrame(tick); return; }
  try { tickBody(); } catch (e) { const m = String(e?.message || e); if (!tickErrs.has(m)) { tickErrs.add(m); console.error('[aoa] frame error', e); } raf(tick); }
}
function tickBody() {
  const raw = ARM.fixedDt ?? Math.min(clock.getDelta(), 0.05);
  const dt = (state.paused || recHold) ? 0 : raw * state.speed;
  if (state.paused || recHold) clock.getDelta();
  poseTime += dt;
  if (kiCarry && dt) { kiCarryT += dt; if (kiCarryT >= KF_STAND) kiLit = true; }
  ARM.hook?.(raw);                                                      // ARMORY teleport sequencing (may set poseTime / pose)
  poseNext();
  updatePose(dt);
  kfSfxTick(); if (kfSfx) kfSfx.t = (kiCarry && isKiGmId(state.pose)) ? kiAuraClock(poseTime) : poseTime;                         // Nana ki-float SFX (pose-clock synced)
  voidsSfxTick();                                                       // Voids NUKE SFX (emote-clock synced)
  mudSfxTick();                                                         // Mudwater SFX (emote-clock synced)
  if (AR.active) { frames++; raf(tick); return; }   // the 8th Wall renderer draws the avatar (js/ar.js)
  if (ARM.active && ARM.api) { ARM.api.frame(raw, dt, ARM.noRender); frames++; draws++; raf(tick); return; }   // ARMORY: bunker scene + follow camera (js/armory.js)
  updatePedestal(Math.min(1 / 20, performance.now() / 1000 - (tick._t || performance.now() / 1000))); tick._t = performance.now() / 1000;
  byClampPan();
  controls.update();
  bySunPlace();
  if (ahRig && state.env?.startsWith('boneyard-')) {
    if (ahRig.playing && dt > 0) { ahRig.t = (ahRig.t + dt / ahRig.period) % 1; }
    applyAhCycle(ahRig.t);
  }
  if (ahUW && state.env === 'boneyard-alien-house' && envGroup.children.length) {
    const sunL = lightGroup.children.find((c) => c.isDirectionalLight && c.castShadow), sunD = sunL ? sunL.position : null;
    const sub = ahUW.uw.update(scene, camera, ahUW.water, performance.now() / 1000, sunD);
    if (ahUW.life) { const paused = !!state.paused || recHold || !!sfx.muted; if (paused) ahUW.life.silence(); else ahUW.life.update(Math.min(0.05, (typeof dt === 'number' ? dt : 1 / 60)), performance.now() / 1000, camera, sunD, sub); }
  } else { ahUW?.life?.silence(); }
  byFeet();
  if (!rodShouldDraw()) { raf(tick); return; }
  const nk = voidsOn() && !!nukeFx; if (nk) nukeFx.camApply(nukeT());  if (nk) { nukeRevealCam(nukeT()); if (window.__nukeCheck) nukeCheck(); }   // NUKE: camera sway + shake (render only; the orbit camera is untouched)
  kmCamApply();                                                         // [2026-11-18] Kamehameha rumble / beam shake (render only)
  if (ARM.noRender) {} else if (byComposer && state.env.startsWith('boneyard-') && window.__byReady === state.env) byComposer.render(); else renderer.render(scene, camera);
  recFrame?.();
  kmCamRestore();
  if (nk) nukeFx.camRestore();
  frames++;
  raf(tick);
}

// small transparent render of the current avatar in pose `id` (static poses only), restoring state afterwards
// [2026-10-25] EMOTES thumbnails: every clip-based emote (dances, OS, token clips, GM) samples its clip at a mid-move frame;
// `heavy` (tools/mkthumbs only) also allows Fusion Dance, whose live thumbnail stays off (it would pull the 21 MB dancers).
const POSE_THUMB_T = { 'fusion-dance': 3.4, 'ki-charge': 3.6, 'kamehameha': 3.2 };   // kamehameha: firing (arms out)   // fusion: the lunge, both arms pointing at the twin
async function poseThumb(id, w = 200, h = 250, { heavy = false, t = null } = {}) {
  if (isClipId(id)) return gmThumb(id, w, h);
  if (mixer || !POSES.some((p) => p.id === id)) return null;
  if (id === FUSION.pose && !heavy) return null;   // [perf audit] the Fusion thumbnail pulled the 21 MB fusion dancers (daima1/2.glb) on every page load
  const prev = state.pose, prevT = timeOverride, prevYaw = state.yaw;
  state.pose = id; timeOverride = t ?? POSE_THUMB_T[id] ?? 0.6; state.yaw = 18; updatePose(0);
  const cv = chespGroup.visible, cv2 = cosmoGroup.visible, cv3 = nanaGroup.visible, cv4 = mutantGroup.visible, cv5 = bakcGroup.visible; chespGroup.visible = false; cosmoGroup.visible = false; nanaGroup.visible = false; mutantGroup.visible = false; bakcGroup.visible = false; kiAura.scale.setScalar(0);
  let p; try { p = inStudio(() => renderStill({ width: w, height: h, transparent: true })); }  // renders + restores synchronously
  finally { chespGroup.visible = cv; cosmoGroup.visible = cv2; nanaGroup.visible = cv3; mutantGroup.visible = cv4; bakcGroup.visible = cv5; kiAura.scale.setScalar(1); state.pose = prev; timeOverride = prevT; state.yaw = prevYaw; updatePose(0); }
  return p;
}
// GM pose thumbnail: the baked clip sampled at a characteristic moment with the mug on hand_l, then restored
const GM_THUMB_T = { 'gm-sip': 2.1, 'gm-sleepy': 2.5 };
async function gmThumb(id, w, h) {
  if (mixer || !state.body) return null;
  const gm = isGmId(id);   // only the GM poses hold the mug
  let holder = null; if (gm) { try { holder = await ensureMug(); } catch (e) { return null; } }
  if (mixer || !state.body) return null;
  let clip; try { clip = id === 'yuga-idle' ? await ensureYugaIdle() : (id.startsWith('dance-') || gm) ? danceClip(id) : state.clips.find((c) => c.id === id)?.clip; } catch (e) { return null; }
  if (!clip || mixer || !state.body) return null;
  if (!(id in GM_THUMB_T)) GM_THUMB_T[id] = clip.duration * 0.5;   // mid-move frame
  const prevYaw = state.yaw, hand = state.body.bones.hand_l, had = holder?.parent;
  const m = new THREE.AnimationMixer(state.body.scene); m.clipAction(clip).play(); m.setTime(GM_THUMB_T[id] ?? 1);
  if (holder && !had) hand.add(holder);
  state.yaw = 18; stage.rotation.y = THREE.MathUtils.degToRad(18); stage.updateMatrixWorld(true);
  const cv = chespGroup.visible, cv2 = cosmoGroup.visible, cv3 = nanaGroup.visible, cv4 = mutantGroup.visible, cv5 = bakcGroup.visible; chespGroup.visible = false; cosmoGroup.visible = false; nanaGroup.visible = false; mutantGroup.visible = false; bakcGroup.visible = false; kiAura.scale.setScalar(0);
  // [2026-10-25] renderStill() re-runs updatePose(0), which re-applied the procedural pose over the sampled clip (thumbnail =
  // rest pose with the mug floating at the hip). Lend it this mixer + time for the render so the clip frame is what it draws.
  const pm = mixer, pt = timeOverride; mixer = m; timeOverride = GM_THUMB_T[id] ?? 1;
  let p; try { p = inStudio(() => { stage.updateMatrixWorld(true); return renderStill({ width: w, height: h, transparent: true }); }); }
  finally { mixer = pm; timeOverride = pt; chespGroup.visible = cv; cosmoGroup.visible = cv2; nanaGroup.visible = cv3; mutantGroup.visible = cv4; bakcGroup.visible = cv5; kiAura.scale.setScalar(1); m.stopAllAction(); m.uncacheRoot(state.body.scene); if (holder && !had) hand.remove(holder); state.yaw = prevYaw; resetPose(); updatePose(0); }
  return p;
}
// animated POSES entries listed under EMOTES (GM_POSES go there too)
const EMOTE_POSE_IDS = ['gc-point', 'gc-puton', 'instant-transmission', 'fusion-dance', 'ki-charge', 'kamehameha'];
const catalog = () => ({
  // [2026-10-25] POSES = still poses only; every animated item lives in EMOTES (was DANCES). Moved items keep their tier
  // (Poses default 'rare' made explicit so they do not pick up the Emotes default 'epic'); ?pose= ids are unchanged.
  poses: POSES.filter((p) => !p.hidden && !EMOTE_POSE_IDS.includes(p.id)).map((p) => ({ id: p.id, name: p.name, ...(p.tier ? { tier: p.tier } : {}), ...(p.gate ? { gate: p.gate } : {}) })),
  // Alien Frens tab: companions beside the alien. Chesp keeps its Epic holders gate; Cosmo has its own MCV gate (gate: 'mcv')
  frens: [{ id: 'chesp', name: 'Chesp', tier: 'epic', companion: 'chesp', img: './assets/anim/chesp_thumb.png', ...(PREVIEW_UNLOCK.size ? { free: true } : {}) }, { id: 'chesp-flip', name: 'Chesp Backflip', tier: 'epic', companion: 'chesp', img: './assets/anim/chesp_flip_thumb.png', ...(PREVIEW_UNLOCK.size ? { free: true } : {}) },
    { id: 'cosmo-cheer', name: 'Cosmo Supernova Cheer', tier: 'epic', gate: 'mcv', companion: 'cosmo', img: './assets/anim/cosmo_cheer_thumb.png', ...(PREVIEW_UNLOCK.size ? { free: true } : {}) },
    { id: 'nana', name: 'Prime8 Nana', tier: 'epic', gate: 'prime8', companion: 'nana', img: './assets/anim/nana_thumb.png', ...(PREVIEW_UNLOCK.size ? { free: true } : {}) },
    { id: 'mutant', name: 'Lil Mutant', tier: 'epic', gate: 'lilmutants', companion: 'mutant', img: './assets/anim/mutant_thumb.png', ...(PREVIEW_UNLOCK.size ? { free: true } : {}) },
    // [2026-12-04] BAKC dog: own BAKC holders gate (any BAKC on previews / keymaster). The card summons a dog; 'Change Dog' opens the picker (layouts/a.js)
    { id: 'bakc', name: 'BAKC Dog', tier: 'epic', companion: 'bakc', img: './assets/frens/bakc/bakc_thumb.png', free: true },   // [2026-12-18] open for everyone: no BAKC holders gate / lock badge
    { id: 'voids-nuke', name: 'The Voids · Nuke', tier: 'epic', free: true, companion: 'voids', img: './assets/frens/voids/voids_thumb.png' },
    // [2026-10-31] Mudwater packs emote: OPEN TO EVERYONE (owner): free (no lock, no holders dialog, logged out works), collab badge 'Mudwater'
    // like MCV / Prime8s (shown even though it is unlocked); card art = rip-open pack (layouts/a.js)
    { id: 'mudwater', name: 'Mudwater', tier: 'epic', free: true, collab: 'Mudwater', companion: 'mudwater', img: './assets/frens/mudwater/pack_front.png' }],
  emotes: [...DANCES.map((d) => ({ id: d.id, name: d.name, free: PREVIEW_UNLOCK.size ? true : d.id === 'dance-shrug' })), ...state.clips.filter((c) => c.source !== 'yuga').map((c) => ({ id: c.id, name: c.name, ...(PREVIEW_UNLOCK.size ? { free: true } : {}) })), { id: 'yuga-idle', name: 'OS', free: true },
    ...GM_POSES.map((p) => ({ id: p.id, name: p.name, tier: 'epic', ...(PREVIEW_UNLOCK.size ? { free: true } : {}) })),
    ...POSES.filter((p) => !p.hidden && EMOTE_POSE_IDS.includes(p.id)).map((p) => ({ id: p.id, name: p.name, tier: p.tier || 'rare', ...(p.free || PREVIEW_UNLOCK.size ? { free: true } : {}), ...(p.gate ? { gate: p.gate } : {}) }))],
  envs: Object.entries(ENVS).filter(([, e]) => !e.hidden).map(([id, e]) => ({ id, name: e.name, group: e.group, swatch: e.swatch, tier: e.tier, free: e.free })),
  slots: Object.fromEntries(Object.entries(SLOTS).map(([k, d]) => [k, { label: d.label, removable: d.removable, options: d.options.map(([label, file]) => ({ label, file })) }])),
  skinEyes: SKIN_EYES,
});

function botbStep(dir) {   // [GB-72] arrows step through the whole BOTB collection 0-9999 (wraps)
  const n = BOTB_MAX - BOTB_MIN + 1, cur = isBotbId(state.id) ? state.id : BOTB_DEFAULT;
  return loadToken(BOTB_MIN + (((cur - BOTB_MIN + dir) % n) + n) % n, { coll: 'botb' });
}
function baycStep(dir) {
  const n = ((state.id + dir) % BAYC_SUPPLY + BAYC_SUPPLY) % BAYC_SUPPLY;
  return loadToken(n, { coll: 'bayc' });
}
// test / automation hooks (used by tools/test_app.js)
window.aoa = {
  // [2026-11-18] Kamehameha probe (tests, read-only): FX group / light / beam + ball envelopes / live SFX handles
  kmProbe() { return { pose: state.pose, fx: kmFxG.visible, light: +kmLight.intensity.toFixed(3), ball: kmFxNow ? +kmFxNow.ball.toFixed(3) : 0, beam: kmFxNow ? +kmFxNow.beam.toFixed(3) : 0, sfx: kmSfx ? kmSfx.h.length : 0, sfxCue: kmSfx ? kmSfx.i : -1, poseTime: +poseTime.toFixed(3), kfSfx: kfSfx ? kfSfx.h.length : 0, aura: kiAura.visible, sfxReady: sfx.ready }; },
  // [2026-10-25] memory probe (tests): decoded image bytes still held on the CPU side vs released after GPU upload
  memProbe() { const seen = new Set(); let live = 0, rel = 0; scene.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (!m) continue; for (const v of Object.values(m)) { if (!v?.isTexture || seen.has(v.source)) continue; seen.add(v.source); const d = v.source.data; if (!d?.width) continue; if (d.isReleased) rel += d.width * d.height * 4; else live += d.width * d.height * 4; } } });
    return { cpuImagesMB: Math.round(live / 1e6), releasedMB: Math.round(rel / 1e6), spots: [...byCache.keys()], env: state.env, gpuTex: renderer.info.memory.textures, gpuGeo: renderer.info.memory.geometries, poseTime: +poseTime.toFixed(2), fd: fdD ? { a: fdD.a ? (fdD.a.gpu ? 'gpu' : 'freed') : null, b: fdD.b ? (fdD.b.gpu ? 'gpu' : 'freed') : null, pick: fdPick } : null }; },
  // [2026-10-24] framing probe (tests): the posed body's on-screen rect in CSS px + the layout's free rect
  frameProbe() {
    if (!state.body) return null; const bx = skinnedBox([state.body.scene]), W = vw(), H = vh(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) { const p = new THREE.Vector3(i & 1 ? bx.max.x : bx.min.x, i & 2 ? bx.max.y : bx.min.y, i & 4 ? bx.max.z : bx.min.z).project(camera);
      const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const I = typeof layoutInsets === 'function' ? layoutInsets(W, H) : layoutInsets;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    return { W, H, body: [x0, y0, x1, y1].map(Math.round), free: I && [I.left, I.top, W - I.right, H - I.bottom], pitchDeg: +(Math.asin(-dir.y) * 180 / Math.PI).toFixed(1), fb: bodyBox.getSize(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)), pb: bx.getSize(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2)), pose: state.pose, id: state.id, nana: state.nana, dist: +camera.position.distanceTo(controls.target).toFixed(2), zoom: +camera.zoom.toFixed(3), env: state.env };
  },
  // layout API (alternative UIs under ./layouts/)
  params, catalog, poseThumb, toast, trait, isClipId: (id) => isClipId(id),
  attach(el, insets = null) {                  // move the canvas into `el` (null = back to the window)
    host = el; layoutInsets = insets; (el || document.body).appendChild(canvas);
    canvas.style.cssText = el ? 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none' : '';
    onResize(); frameCamera();
  },
  setInsets(insets) { layoutInsets = insets; frameCamera(); },
  setPedestal(on, scale = 1) { if (on && !pedestal.children.length) buildPedestal(); pedestal.scale.setScalar(scale); pedestalOn = !!on; syncPedestal(); },
  relayout() { onResize(); if (controls.enableRotate) frameCamera(); },
  stage(on = !stageFS, opts) { return setStage(on, opts); }, stageRecordAt, get stageOn() { return stageFS; }, get stageAspect() { return stageAR > 1 ? '16:9' : '9:16'; }, get nukeTime() { return voidsTime; }, clearNuke, cleanStart, restartAll, tabSwitch,
  // test probe (read-only): clocks + anything that could be left over from the previous pick
  get clean() { const b = state.body; let op = 1; b?.scene.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m && m.userData.itO) op = Math.min(op, m.opacity); });
    return { pose: state.pose, poseTime: +poseTime.toFixed(2), clip: !!mixer, voids: state.voids, voidsTime: +voidsTime.toFixed(2), nukeActive: !!nukeFx?.active, mudwater: state.mudwater, mudTime: +mudTime.toFixed(2),
      mutant: state.mutant, mutantTime: +mutantTime.toFixed(2), itFx: !!itFxNow, itFxG: itFxG.visible, bodyFadeMin: +op.toFixed(2), bodyVisible: b ? b.scene.visible : null,
      bodyPos: b ? b.scene.position.toArray().map((v) => +v.toFixed(2)) : null, bodyScale: b ? b.scene.scale.toArray().map((v) => +v.toFixed(2)) : null, env: state.env, sfx: { voids: !!voidsSfx, it: !!itSfx, kf: !!kfSfx, mud: !!mudSfx, mudLive: mudSfx ? mudSfx.h.length : 0, mudFired: mudSfxFired.slice() } }; },   // test probe: Voids nuke clock (s)
  // [2026-11-23] while a BAYC ape performs, the arrows step through official ids 0–9999
  prev() { return state.coll === 'botb' ? botbStep(-1) : state.coll === 'bayc' ? baycStep(-1) : loadToken(state.id <= ID_MIN ? ID_MAX : state.id - 1); },
  next() { return state.coll === 'botb' ? botbStep(1) : state.coll === 'bayc' ? baycStep(1) : loadToken(state.id >= ID_MAX ? ID_MIN : state.id + 1); },
  tokenLabel: () => tokenLabel(), pfpKey: () => pfpKey(), BAYC_FRENS, BOTB_TOKENS, botbToken, BOTB_DEFAULT, isBotbId, baycFren, isAlienId, isBaycId, BAYC_SUPPLY,
  random() { return state.coll === 'botb' ? loadToken(BOTB_MIN + Math.floor(Math.random() * (BOTB_MAX - BOTB_MIN + 1)), { coll: 'botb' }) : state.coll === 'bayc' ? loadToken(Math.floor(Math.random() * BAYC_SUPPLY), { coll: 'bayc' }) : loadToken(1 + Math.floor(Math.random() * 3333)); },
  restart() { restartAllClocks(); },
  toggleHidden(slot) { state.hidden.has(slot) ? state.hidden.delete(slot) : state.hidden.add(slot); applyVisibility(); emit('update'); },
  traits() { return (state.meta?.attributes || []).map((a) => ({ type: a.trait_type, value: a.value, label: String(a.trait_type).toLowerCase() === 'background' && traitBackground(a.value) ? traitBackground(a.value).name : a.value })); },
  background() { return state.bg; },
  pfpUrl: (id) => (/^botb:/.test(String(id)) ? (botbPfp.get(+String(id).slice(5)) || null) : /^bayc:/.test(String(id)) ? baycPfpUrl(String(id).slice(5)) : PFP_URL(id)), ID_MIN, ID_MAX, download, deliver, exportFraming, get recording() { return recording; },
  copyLink() { return navigator.clipboard?.writeText(location.href).then(() => toast('Link copied'), () => toast('Copy failed')); },
  wallet, stampBlob, drawWatermark,
  baycSkin: () => (baycSkinOverlay ? { file: baycSkinOverlay.file, visible: !!baycSkinOverlay.scene?.visible, parent: !!baycSkinOverlay.scene?.parent, meshes: (() => { let n = 0; baycSkinOverlay.scene.traverse((o) => { if (o.isMesh) n++; }); return n; })() } : null),
  state, loadToken, setPose, setChesp, setCosmo, setNana, setMutant, setBakc, summonBakc, pickBakc, bakcChoices, bakcScene: () => (state.bakc != null && bakcDog ? bakcDog.pivot : null), bakcProbe, bakcRect: () => { if (!(bakcDog && state.bakc != null)) return null; const bx = skinnedBox([bakcDog.pivot]); let x0 = 1, y0 = 1, x1 = -1, y1 = -1; for (let i = 0; i < 8; i++) { const p = new THREE.Vector3(i & 1 ? bx.max.x : bx.min.x, i & 2 ? bx.max.y : bx.min.y, i & 4 ? bx.max.z : bx.min.z).project(camera); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } return [x0, y0, x1, y1]; },   /* QC: dog's screen box (NDC) */ bakcInfo: () => (bakcDog ? { id: bakcDog.id, name: bakcDog.name, parts: bakcDog.urls.length, missing: bakcDog.missing, on: state.bakc != null } : null), setVoids, setMudwater, mudScene: () => (state.mudwater && mud ? mud.scene : null), mudFxProbe: () => (mudFx && mudOn() ? mudFx.api.probe() : null),   /* [2026-11-01] test probe */ setTime, setByTime: setTime, voidsScene: () => (state.voids && voids ? voids.scene : null), nukeT: () => voidsTime, nukeFx: () => nukeFx, chespScene: () => (state.chesp && chesp ? chesp.scene : null), cosmoScene: () => (state.cosmo && cosmo ? cosmo.scene : null), nanaScene: () => (state.nana && nana ? nana.scene : null), mutantScene: () => (state.mutant && mutant ? mutant.scene : null), setEnv, setSlot, exportPNG, exportPFP, renderPFP, pfpFraming, PFP, exportVideo, renderStill, frameCamera,
  setTime(t) { timeOverride = t; }, poses: POSES.map((p) => p.id), dances: DANCES.map((d) => d.id), envs: Object.keys(ENVS), get frames() { return frames; }, get draws() { return draws; }, needRender,
  setPaused(v) { state.paused = v; }, setSpeed(v) { state.speed = v; }, get kiCarry() { return kiCarry; }, setKiCarry(v) { kiCarry = !!v; if (v) { if (isKiGmId(state.pose) || state.pose === KI_SOLO) { kiLit = true; if (kiCarryT < KF_STAND + KF_RISE) kiCarryT = KF_STAND + KF_RISE; } } else { kiLit = false; } },
  setYaw(y) { state.yaw = y; },
  // AR place (js/ar.js). enter(root): the avatar moves into the AR scene; exit(): back to the studio, view restored
  ar: {
    get active() { return AR.active; }, set api(v) { AR.api = v; }, get api() { return AR.api; },
    enter(root) {
      if (AR.active) return;
      AR.saved = { yaw: state.yaw, x: stage.position.x, z: stage.position.z, paused: state.paused };
      AR.active = true; root.add(stage); stage.position.x = 0; stage.position.z = 0;
      document.documentElement.classList.add('aoa-ar'); emit('ar', { active: true });
    },
    exit() {
      if (!AR.active) return;
      AR.active = false; scene.add(stage);
      if (AR.saved) { state.yaw = AR.saved.yaw; stage.position.x = AR.saved.x; stage.position.z = AR.saved.z; }
      document.documentElement.classList.remove('aoa-ar');
      onResize(); frameCamera(); emit('ar', { active: false }); emit('update');
    },
    // standing height of the current body in metres at its natural size (rest pose; all AoA bodies share one rig ≈ 1.78 m)
    bodyHeight() { return state.body?.height || ALIEN_H; },   // [2026-11-13] real rest height of the current performer (BAYC frens are taller)
    bodyFwd() { return state.body?.basis.fwd.clone(); },
  },
  // ARMORY (js/armory.js): enter(root) moves the avatar into the bunker scene; exit() brings it back with the studio view
  armory: {
    get active() { return ARM.active; }, set api(v) { ARM.api = v; }, get api() { return ARM.api; },
    set hook(fn) { ARM.hook = fn; }, get hook() { return ARM.hook; },
    get poseTime() { return poseTime; }, set poseTime(v) { poseTime = v; },
    get busy() { return !!(recording || recFrame || exportCam || AR.active); },
    three: { THREE, scene, camera, renderer, stage, canvas, controls, roomEnv },
    size: () => [vw(), vh()], low: LOW_GPU, sfx,
    preload(id) {                        // warm an emote up (bake the dance / GM spline, fetch OS, warm SFX) so the wheel plays instantly
      try { if (id.startsWith('dance-') || isGmId(id)) danceClip(id); if (isGmId(id)) ensureMug().catch(() => {}); if (id === 'yuga-idle') ensureYugaIdle().catch(() => {});
        if (id === KI_SOLO) for (const u of Object.values(KF_SFX)) sfx.preload(u); if (id === MUTANT.pose) for (const u of Object.values(IT_SFX)) sfx.preload(u); } catch (e) { console.warn('[aoa] preload', id, e); }
    },
    enter(root) {
      if (ARM.active || AR.active) return false;
      ARM.saved = { yaw: state.yaw, x: stage.position.x, z: stage.position.z, env: envGroup.visible };
      ARM.active = true; root.add(stage); stage.position.x = 0; stage.position.z = 0; controls.enabled = false;
      document.documentElement.classList.add('aoa-armory'); emit('armory', { active: true }); return true;
    },
    exit() {
      if (!ARM.active) return;
      ARM.active = false; scene.add(stage); controls.enabled = true;
      if (ARM.saved) { state.yaw = ARM.saved.yaw; stage.position.x = ARM.saved.x; stage.position.z = ARM.saved.z; }
      stage.position.y = 0; document.documentElement.classList.remove('aoa-armory');
      applyPixelRatio?.(); onResize(); frameCamera(); needRender(30); emit('armory', { active: false }); emit('update');
    },
    // preview capture: manual(true) stops the rAF clock; step(dt) runs one full frame synchronously with a fixed dt
    manual(on) { ARM.manual = !!on; clock.getDelta(); },
    step(dt = 1 / 30, render = true) { ARM.noRaf = true; ARM.fixedDt = dt; ARM.noRender = !render; try { tickBody(); } finally { ARM.noRaf = false; ARM.fixedDt = null; ARM.noRender = false; } return poseTime; },   // render=false: simulate only (capture shards fast-forward)
  },
  boneReport() { return Object.keys(state.body?.bones || {}); },
  // GOchain card (js/gochain.js): card mesh / original texture / bind report, a re-apply hook for token switches, camera helpers
  gochain: {
    get worn() { return state.parts.get('chain')?.file === GOCHAIN.slotFile; },
    get mesh() { return this.worn ? gochain.mesh : null; }, get origMap() { return gochain.origMap; }, get bind() { return gochain.bind; },
    set onCard(fn) { gochain.apply = fn; }, maxAnisotropy: () => renderer.capabilities.getMaxAnisotropy(),
    wear() { return state.choice.chain === GOCHAIN.slotFile && this.worn ? Promise.resolve() : setSlot('chain', GOCHAIN.slotFile); },
    zoomToCard() {                       // close-up of the card (front), orbit around it; frameCamera() restores the normal view
      const p = state.parts.get('chain'); if (!p || p.file !== GOCHAIN.slotFile || !gochain.mesh) return false;
      stage.updateMatrixWorld(true); const b = skinnedBox([gochain.mesh.parent]), c = b.getCenter(new THREE.Vector3());
      const fwd = state.body.basis.fwd.clone().applyQuaternion(stage.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
      controls.minDistance = 0.12; controls.enableZoom = true; controls.target.copy(c);
      // centre the card in the free area between the UI panels (same insets as the avatar framing), card ~85% of that area
      const W = vw(), H = vh(); let fw = W, fh = H;
      if (layoutInsets && !document.body.classList.contains('noui')) {
        const I0 = typeof layoutInsets === 'function' ? layoutInsets(W, H) : layoutInsets;
        const I = BY_MQ.matches ? { ...I0, top: I0.top + 70, bottom: I0.bottom + 30 } : I0;        // phones: clear the SPIN/AR row and the EVENING/NIGHT row
        fw = W - I.left - I.right; fh = H - I.top - I.bottom;
        camera.setViewOffset(W, H, Math.round(W / 2 - (I.left + fw / 2)), Math.round(H / 2 - (I.top + fh / 2)), W, H);
      } else camera.clearViewOffset?.();
      camera.zoom = 1; camera.updateProjectionMatrix();
      const sz = b.getSize(new THREE.Vector3()), t = Math.tan(camera.fov * Math.PI / 360);
      const d = Math.max(0.12, sz.y * H / (1.9 * Math.max(fh, 60) * t), Math.max(sz.x, sz.z) * W / (1.7 * Math.max(fw, 60) * t * camera.aspect));
      camera.position.copy(c).addScaledVector(fwd, d); controls.update(); return true;
    },
    resetView() { Object.assign(controls, { minDistance: CTL0.minDistance }); frameCamera(); },
  },
  // dev/test helpers: evaluate the current pose/clip at time t synchronously; skinned bounds
  evalAt(t) { timeOverride = t; updatePose(0); stage.updateMatrixWorld(true); return true; },
  // dev/test helper: advance the live pose clock by dt (spring physics + timed-pose hand-over included); deterministic frames
  simStep(dt = 1 / 30) { timeOverride = null; poseTime += dt; poseNext(); updatePose(dt); stage.updateMatrixWorld(true); return { pose: state.pose, t: poseTime, spring: { th: GC.spring.th, ph: GC.spring.ph } }; },
  skinnedBox(which = 'all') { const objs = which === 'body' ? [state.body.scene] : [state.body.scene, ...[...state.parts.values()].map((p) => p.scene)]; const b = skinnedBox(objs); return { min: b.min.toArray(), max: b.max.toArray() }; },
  get poser() { return state.body?.poser; },
  get gcPushState() { const c = GC.col, S = c?.offS; let m = 0, mf = 0; if (S && GC.defLive) for (let k = 0; k < S.length; k += 3) { const l = Math.hypot(S[k], S[k + 1], S[k + 2]); m = Math.max(m, l); const q = k / 3; if (q >= GC.NC / 4 && q < GC.NC * 3 / 4) mf = Math.max(mf, l); }   // dev/test: how far the chain is pushed off its rest this frame
    return { tiltDeg: c ? +(c.a || 0).toFixed(2) : 0, offMaxCm: +(m * 100).toFixed(2), offFrontCm: +(mf * 100).toFixed(2), pendDeg: +GC.spring.th.toFixed(2), regular: !!GC.regular }; },
  get gcSpringState() { return { th: GC.spring.th, ph: GC.spring.ph, regular: !!GC.regular }; },   // dev/test: pendant pitch/roll (deg)
  // dev helper: camera at world point `pos` looking at world point `target` (e.g. Cosmo close-ups)
  lookAtPoint(target, pos) { controls.level(); controls.target.set(...target); camera.position.set(...pos); camera.clearViewOffset?.(); camera.zoom = 1; camera.updateProjectionMatrix(); controls.update(); return true; },
  // dev helper: close-up of a bone, e.g. aoa.lookAtBone('hand_r', [0,0,0.45])
  lookAtBone(name, off = [0, 0, 0.5]) {
    const b = state.body?.bones[name]; if (!b) return false;
    const p = b.getWorldPosition(new THREE.Vector3());
    controls.target.copy(p); camera.position.copy(p).add(new THREE.Vector3(...off)); camera.clearViewOffset?.(); camera.zoom = 1; camera.updateProjectionMatrix(); controls.update(); return true;
  },
};

// ── DEV ONLY: Boneyard placement mode (?place=1). Not reachable without the flag; the save endpoint only exists in
// tools/place_server.js (local), never on the deployed site.
if (params.get('place') === '1') {
  const cur = () => { const k = state.env?.startsWith('boneyard-') ? state.env.slice(9) : null; return k && byCache.has(k) ? k : null; };
  let B = null, lastSave = ''; const rc = new THREE.Raycaster(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const st = document.createElement('style'); st.textContent = '#plc{position:fixed;left:50%;top:60px;transform:translateX(-50%);z-index:9999;display:flex;gap:8px;align-items:center;padding:10px 14px;background:#000d;border:2px solid #ff4200;border-radius:8px;font:700 14px system-ui,sans-serif;color:#fff}#plc button{font:800 15px system-ui,sans-serif;padding:10px 14px;border-radius:6px;border:0;cursor:pointer;background:#333;color:#fff}#plc #plcSave{background:#7cff4f;color:#071002;font-size:20px;padding:12px 28px}#plc #plcMsg{min-width:260px;font:600 12px ui-monospace,monospace;white-space:pre}';
  document.head.appendChild(st);
  const box = document.createElement('div'); box.id = 'plc';
  box.innerHTML = '<span>PLACE</span><button id="plcL" title="rotate left (Q)">⟲ Q</button><button id="plcR" title="rotate right (E)">E ⟳</button><button id="plcSave">SAVE</button><span id="plcMsg"></span>';
  document.body.appendChild(box);
  const msg = (t) => { document.getElementById('plcMsg').textContent = t; };
  const info = () => { if (!B) return msg('waiting for a Boneyard spot…'); const a = B.j.alien; msg(`${B.spot}  alien ${a.map((v) => v.toFixed(3)).join(', ')}\nyaw ${state.yaw.toFixed(1)}°   click ground = move · arrows = 2 cm · Q/E = 5°${lastSave ? '\n' + lastSave : ''}`); };
  const sync = async () => { const k = cur(); B = k ? await byCache.get(k) : null; info(); };
  addEventListener('aoa:update', sync);
  // move the alien to a world xz on the ground: the hit point becomes the spot's alien position (GLB coordinates)
  function placeAt(x, z) {
    if (!B) return; B.root.position.y = 0; B.root.updateMatrixWorld(true);
    rc.set(V(x, 3, z), V(0, -1, 0)); rc.far = 10; rc.near = 0;
    const hit = rc.intersectObject(B.root, true).find((h) => h.object.visible); if (!hit) return msg('no ground there');
    const glb = B.inner.worldToLocal(hit.point.clone());   // GLB coordinates of the hit
    B.j.alien = [glb.x, glb.y, glb.z].map((v) => +v.toFixed(4));
    B.inner.position.copy(glb).negate(); B.root.updateMatrixWorld(true); byGround = null;
    info();
  }
  const canvasEl = renderer.domElement; let down = null;
  canvasEl.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvasEl.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 || !B) return; down = null;
    const r = canvasEl.getBoundingClientRect(), ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    rc.setFromCamera(ndc, camera); rc.near = 0; rc.far = 200;
    const hit = rc.intersectObject(B.root, true).find((h) => h.object.visible); if (hit) placeAt(hit.point.x, hit.point.z);
  });
  const turn = (d) => { state.yaw = ((state.yaw + d) % 360 + 360) % 360; info(); };
  document.getElementById('plcL').onclick = () => turn(-5); document.getElementById('plcR').onclick = () => turn(5);
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea')) return;
    const k = e.key, s = 0.02;
    if (k === 'q' || k === 'Q') turn(-5); else if (k === 'e' || k === 'E') turn(5);
    else if (k.startsWith('Arrow')) { e.preventDefault(); e.stopPropagation();
      // screen-relative nudge on the ground plane
      const f = camera.getWorldDirection(V(0, 0, 0)).setY(0).normalize(), rt = V(-f.z, 0, f.x);
      const d = k === 'ArrowUp' ? f : k === 'ArrowDown' ? f.clone().negate() : k === 'ArrowRight' ? rt : rt.clone().negate();
      placeAt(d.x * s, d.z * s); }
  }, true);
  document.getElementById('plcSave').onclick = async () => {
    if (!B) return msg('no spot');
    const toGlb = (w) => { const q = B.inner.worldToLocal(w.clone()); return [q.x, q.y, q.z].map((v) => +v.toFixed(4)); };
    const out = { ...B.j, cam: toGlb(camera.position), target: toGlb(controls.target) }, a = B.j.alien;
    // facing in GLB space, re-expressed for the scene turn the app derives from the saved camera on load
    const yawGlb = THREE.MathUtils.degToRad(state.yaw) + B.root.rotation.y, rootNew = -Math.atan2(out.cam[0] - a[0], out.cam[2] - a[2]);
    out.alienYaw = +(((THREE.MathUtils.radToDeg(yawGlb - rootNew) % 360) + 360) % 360).toFixed(2);
    out.face = [a[0] + Math.sin(yawGlb), a[1], a[2] + Math.cos(yawGlb)].map((v) => +v.toFixed(4));
    try { const r = await fetch('/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ spot: B.spot, data: out }) });
      const t = await r.text(); lastSave = r.ok ? `SAVED ${B.spot}.json  ${new Date().toLocaleTimeString()}` : `SAVE FAILED: ${r.status} ${t}`; info(); }
    catch (err) { lastSave = 'SAVE FAILED: ' + err.message; info(); }
  };
  sync();
}

setEnv(state.env);
rebuildPanel();
tick();
// [2026-10-27] default token when the URL has no (valid) id: a RANDOM alien 1–3333 (metadata 1..3333 all exist, each with an MML),
// the same pick the index.html preboot already started fetching (PRE.id) so nothing loads twice. Was the fixed #656.
const DEFAULT_ID = Number.isInteger(PRE.id) && PRE.id >= 1 && PRE.id <= 3333 && !(params.get('id') ?? '').trim() ? PRE.id : 1 + Math.floor(Math.random() * 3333);
const rawId = params.get('id');
const ID_IN_URL = rawId != null && rawId.trim() !== '' && Number.isFinite(+rawId);
if (!ID_IN_URL) RANDOM_DEFAULT_ID = DEFAULT_ID;   // an explicit ?id= (or any token picked later) stays in the URL as before
// [2026-11-13] ?coll=bayc&id=<n> (or an id outside the alien range that is a BAYC fren, e.g. ?id=5813) opens that ape as the performer
const BOOT_BAYC = ID_IN_URL && isBaycId(+rawId) && (params.get('coll') === 'bayc' || !isAlienId(+rawId));
const BOOT_BOTB = params.get('coll') === 'botb';   // [2026-12-18] ?coll=botb(&id=<n>): BOTB bear (unknown / missing id → #1483)
if (BOOT_BOTB) RANDOM_DEFAULT_ID = null;
loadToken(BOOT_BOTB ? (ID_IN_URL ? +rawId : BOTB_DEFAULT) : ID_IN_URL ? +rawId : DEFAULT_ID, BOOT_BOTB ? { coll: 'botb' } : BOOT_BAYC ? { coll: 'bayc' } : {});
// The Game Locker UI. There is no other UI to fall back to: retry the import a few times (flaky network / cold edge),
// then show an error with a reload button inside the Game Locker shell.
const BUILD = document.querySelector('meta[name="aoa-build"]')?.content || 'dev';
async function loadLayout() {
  for (let i = 0; i < 3; i++) {
    try { await import(`../layouts/a.js?v=${BUILD}${i ? `&retry=${i}` : ''}`); return; }
    catch (e) { console.error(`[aoa] Game Locker failed to load (attempt ${i + 1}/3)`, e); await new Promise((r) => setTimeout(r, 600 * (i + 1))); }
  }
  document.documentElement.classList.add('lk-failed');
  const box = document.createElement('div'); box.id = 'lkFail'; box.setAttribute('role', 'alert');
  box.innerHTML = '<b>AoA Studio could not finish loading.</b><span>Check your connection and try again.</span><button type="button">Reload</button>';
  box.querySelector('button').onclick = () => location.reload();
  document.body.appendChild(box);
}
loadLayout();
if (params.get('fs') === '1' || params.get('full') === '1') setStage(true, { fs: false });   // [2026-10-31] open straight into the full-screen stage (real fullscreen on the first tap)
window.__ki = { get KA() { return KA; }, get NKA() { return NKA; }, get NSH() { return NSH; }, get ASH() { return ASH; }, kiAura, nanaKiG };   // [2026-10-25] aura probe (tests)
window.__cam = { camera, controls, get chest() { return byChest; }, feetBones() { const v = new THREE.Vector3(); return Object.entries(state.body?.bones || {}).filter(([n]) => /foot|ball|toe|ankle/i.test(n)).map(([n, b]) => [n, +b.getWorldPosition(v).y.toFixed(3)]); } };
window.aoa.setAhCycle = (t) => { if (!ahRig) return; ahRig.t = ((t % 1) + 1) % 1; ahRig.playing = false; applyAhCycle(ahRig.t); };
// QC only (?qc=1): camera access for scripted close-ups (side / front / 3/4). Not used by the UI.
if (params.get('qc') === '1') window.aoa.qc = { THREE, camera, controls, scene, look(p, t) { camera.position.set(...p); controls.target.set(...t); camera.updateProjectionMatrix(); controls.update(); needRender?.(); } };
window.aoa.renderCycle = () => { if (byComposer && state.env?.startsWith('boneyard-') && window.__byReady === state.env) byComposer.render(); else renderer.render(scene, camera); };
