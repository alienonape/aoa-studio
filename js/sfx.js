// Tiny shared sound-FX helper (Web Audio). Shared by emotes (Prime8 Nana 'ki-float', Fusion Dance, ...): reuse it, don't fork it.
//  • One AudioContext, created lazily and resumed on the first user gesture (pointer / touch / key) → iOS/Android-safe:
//    nothing plays before a gesture (play() is a silent no-op while the context isn't running).
//  • Mute: sfx.muted (persisted in localStorage 'aoa:sfx' = 'off' | 'on'; '?sfx=0' in the URL also mutes). Muting fades
//    out everything that's playing. No UI here (wire a toggle to sfx.setMuted() if/when wanted).
//  • play(url, { when, gain, loop, loopStart, loopEnd, offset, fadeIn, maxLate }) → handle { stop(fade = 0.25) } (or null).
//    `when` = seconds from now (≥ 0); if decoding finishes late it starts late, skipping ahead (or not at all past maxLate s). Buffers are fetched + decoded once (preload(url) to warm up).
//  • Pauses with the tab (visibilitychange → suspend/resume).
const LS = 'aoa:sfx';
let ctx = null, master = null; const bufs = new Map(), live = new Set();
const qMute = (() => { try { return new URLSearchParams(location.search).get('sfx') === '0'; } catch { return false; } })();
let muted = qMute || (() => { try { return localStorage.getItem(LS) === 'off'; } catch { return false; } })();
function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
  return ctx;
}
function unlock() { const c = ensure(); if (c && c.state === 'suspended' && !document.hidden) c.resume().catch(() => {}); }
for (const ev of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(ev, unlock, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else if (ctx.state === 'suspended') ctx.resume().catch(() => {}); });
function preload(url) {
  if (!bufs.has(url)) bufs.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then((a) => new Promise((res, rej) => { const c = ensure(); if (!c) return rej(new Error('no WebAudio')); const p = c.decodeAudioData(a, res, rej); if (p?.then) p.then(res, rej); }))
    .catch((e) => { bufs.delete(url); console.warn('[aoa] sfx load failed', url, e); return null; }));
  return bufs.get(url);
}
const ready = () => !!ctx && ctx.state === 'running' && !muted;
function play(url, o = {}) {
  if (!ready()) return null;
  const h = { src: null, g: null, dead: false, stop(f = 0.25) { if (h.dead) return; h.dead = true; live.delete(h); if (!h.src) return;
    const n = ctx.currentTime; h.g.gain.cancelScheduledValues(n); h.g.gain.setValueAtTime(h.g.gain.value, n); h.g.gain.linearRampToValueAtTime(0, n + f); try { h.src.stop(n + f + 0.02); } catch {} } };
  const t0 = ctx.currentTime + Math.max(0, o.when || 0); live.add(h);
  preload(url).then((b) => {
    if (!b || h.dead || !ready()) { live.delete(h); h.dead = true; return; }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.connect(g); g.connect(master);
    if (o.loop) { s.loop = true; s.loopStart = o.loopStart ?? 0; s.loopEnd = o.loopEnd ?? b.duration; }
    const at = Math.max(t0, ctx.currentTime), late = at - t0, gain = o.gain ?? 1, fi = o.fadeIn || 0;   // decoded late → start late, skipping ahead
    if (late > (o.maxLate ?? Infinity) || (!o.loop && late > b.duration - (o.offset || 0) - 0.05)) { live.delete(h); h.dead = true; return; }   // too late to be in sync → skip
    let off = (o.offset || 0) + late; if (o.loop && off >= s.loopEnd) off = s.loopStart + ((off - s.loopStart) % (s.loopEnd - s.loopStart));
    g.gain.setValueAtTime(fi ? 0 : gain, at); if (fi) g.gain.linearRampToValueAtTime(gain, at + fi);
    s.start(at, off); s.onended = () => { live.delete(h); h.dead = true; };   // ended → dead (callers prune finished handles)
    h.src = s; h.g = g;   // [2026-11-18] was swallowed into the comment above (7d95492): stop() could not stop / fade anything (loops never ended)
  });
  return h;
}
function setMuted(m) {
  muted = !!m; try { localStorage.setItem(LS, muted ? 'off' : 'on'); } catch {}
  if (master) { const n = ctx.currentTime; master.gain.cancelScheduledValues(n); master.gain.setValueAtTime(master.gain.value, n); master.gain.linearRampToValueAtTime(muted ? 0 : 1, n + 0.15); }
  if (muted) for (const h of [...live]) h.stop(0.15);
}
// [2026-10-24] recording tap: everything that goes through `master` (all emote / fren SFX) also feeds this node, so the
// Studio RECORD can put the sound into the video (js/rec_audio.js). Post-master → muting also mutes the recording.
let tap = null, tapStream = null;
function recTap() { const c = ensure(); if (!c) return null; if (!tap) { tap = c.createGain(); master.connect(tap); } return tap; }
function recStream() { const t = recTap(); if (!t) return null; if (!tapStream) { tapStream = ctx.createMediaStreamDestination(); t.connect(tapStream); } return tapStream.stream; }
// Positional 3D (gulls, wing whooshes): equal-power panner, inverse rolloff, follows setPosition on the handle.
// Listener is the camera (setListener). Respects mute, tab suspend, and the rec tap (same master).
function setListener(cam) {
  const c = ensure(); if (!c?.listener || !cam) return;
  const l = c.listener, p = cam.position, e = cam.matrixWorld.elements;
  // camera looks down -Z in its local space
  const fx = -e[8], fy = -e[9], fz = -e[10], ux = e[4], uy = e[5], uz = e[6];
  if (![p.x, p.y, p.z, fx, fy, fz, ux, uy, uz].every(Number.isFinite)) return;
  if (l.positionX) {
    l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z;
    l.forwardX.value = fx; l.forwardY.value = fy; l.forwardZ.value = fz;
    l.upX.value = ux; l.upY.value = uy; l.upZ.value = uz;
  } else {
    if (l.setPosition) l.setPosition(p.x, p.y, p.z);
    if (l.setOrientation) l.setOrientation(fx, fy, fz, ux, uy, uz);
  }
}
function play3d(url, o = {}) {
  if (!ready()) return null;
  const h = { src: null, g: null, pan: null, dead: false,
    setPosition(x, y, z) { if (!h.pan) { h._x = x; h._y = y; h._z = z; return; } if (h.pan.positionX) { h.pan.positionX.value = x; h.pan.positionY.value = y; h.pan.positionZ.value = z; } else if (h.pan.setPosition) h.pan.setPosition(x, y, z); },
    stop(f = 0.25) { if (h.dead) return; h.dead = true; live.delete(h); if (!h.src) return;
      const n = ctx.currentTime; h.g.gain.cancelScheduledValues(n); h.g.gain.setValueAtTime(h.g.gain.value, n); h.g.gain.linearRampToValueAtTime(0, n + f); try { h.src.stop(n + f + 0.02); } catch {} } };
  const t0 = ctx.currentTime + Math.max(0, o.when || 0); live.add(h);
  preload(url).then((b) => {
    if (!b || h.dead || !ready()) { live.delete(h); h.dead = true; return; }
    const s = ctx.createBufferSource(), g = ctx.createGain(), pan = ctx.createPanner();
    pan.panningModel = 'equalpower'; pan.distanceModel = 'inverse';
    pan.refDistance = o.refDistance ?? 3; pan.maxDistance = o.maxDistance ?? 70; pan.rolloffFactor = o.rolloff ?? 1.15;
    s.buffer = b; s.connect(g); g.connect(pan); pan.connect(master);
    if (o.loop) { s.loop = true; s.loopStart = o.loopStart ?? 0; s.loopEnd = o.loopEnd ?? b.duration; }
    const at = Math.max(t0, ctx.currentTime), late = at - t0, gain = o.gain ?? 1, fi = o.fadeIn || 0;
    if (late > (o.maxLate ?? Infinity) || (!o.loop && late > b.duration - (o.offset || 0) - 0.05)) { live.delete(h); h.dead = true; return; }
    let off = (o.offset || 0) + late; if (o.loop && off >= s.loopEnd) off = s.loopStart + ((off - s.loopStart) % (s.loopEnd - s.loopStart));
    g.gain.setValueAtTime(fi ? 0 : gain, at); if (fi) g.gain.linearRampToValueAtTime(gain, at + fi);
    s.start(at, off); s.onended = () => { live.delete(h); h.dead = true; };
    h.src = s; h.g = g; h.pan = pan;
    h.setPosition(o.x ?? h._x ?? 0, o.y ?? h._y ?? 0, o.z ?? h._z ?? 0);
  });
  return h;
}
export const sfx = { play, play3d, setListener, preload, setMuted, get muted() { return muted; }, get ready() { return ready(); }, get ctx() { return ensure(); }, unlock, recTap, recStream };
export default sfx;
