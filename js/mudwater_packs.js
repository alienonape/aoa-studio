// [2026-10-31] Mudwater (Alien Frens emote: BAYC #9094 Adam's ape + the alien open Mudwater packs).
// Card art = the REAL sealed Mudwater pack (assets/frens/mudwater/pack_front.png = an unedited copy of the emote's
// tex_real/pack_front_crop_384x618.png, itself a crop of mudwater_brandkit/pack_front_screenshot.png). Same pattern as the
// Voids nuke button (js/nuke_button.js): the art is live, the card's own tap only nudges it.
// Flow: SWIPE ACROSS THE TOP of the pack (either direction) → the top strip tears along the jagged line and follows the
// pointer (pivots on the far end, pulled toward the finger) → past `snap` of the width it rips off (tear SFX + a short
// vibration on phones) and launch() starts the emote; shorter swipes spring back. Idle: a light shimmer + chevron runs
// along the tear line. Touch: only the top strip takes horizontal swipes (touch-action: pan-y), so vertical page scroll and
// the phone row's horizontal scroll (anywhere else on the card) keep working. prefers-reduced-motion: no shimmer, no
// spring / fly-off animation, no vibration. Keyboard: Enter / Space on the card rips it (no swipe needed).
import sfx from './sfx.js?v=bk202612180906';
const U = (p) => new URL(p, import.meta.url).href;
export const MUDWATER = {
  // GLB path: ONE place to swap (v5.2 now). Locally this file is a symlink to the
  // deliverable (gitignored); one clip, played once per rip.
  glb: './assets/frens/mudwater/mudwater_packs.glb', clip: 'AlienFrens_MudwaterPacks',
  fxJson: './assets/frens/mudwater/mudwater_packs_fx.json', fxArt: './assets/frens/mudwater/fx/',   // v5.2 FX data + real card art (fronts + back)
  pack: U('../assets/frens/mudwater/pack_front.png'),
  sfx: { tear: U('../assets/sfx/mw_tear.mp3'), rain: U('../assets/sfx/mw_cardrain.mp3'), reveal: U('../assets/sfx/mw_reveal.mp3'), slide: U('../assets/sfx/mw_slide.mp3'), beam: U('../assets/sfx/it_beam_v2.mp3'), zap: U('../assets/sfx/it_zap_v4.mp3') },
  tear: 0.095,        // tear line, × pack height (just under the top crimp)
  snap: 0.55,         // swipe distance (× pack width) that commits the rip
  zone: 0.36,         // touch zone height from the top, × pack height (taller than the strip: small cards on phones)
};
const M = MUDWATER;
// [2026-11-05] Emote SFX (Mudwater only; mw_tear still on the rip):
// beams at punch frames f26/f56/f83 @ 24 fps (it_beam_v2, gains 0.9/0.9/1.0 — trailer assemble.py),
// card rain at rain spawn (f33 = 1.375 s → mw_cardrain.mp3, gain ~0.6; mw_rain.mp3 left unused),
// zap near f87 (it_zap_v4, gain 0.5 — trailer assemble.py), reveal at slap emerge (f91 = 3.792 s),
// slide at clip end + UNSTICK.hold (176/24 + 0.14 = 7.473 s). [emote seconds, key, gain];
// played by main.js mudSfxTick() on the emote clock (same rules as the NUKE cues: after a user gesture, never when muted / paused /
// recording-hold / setTime; stopped + re-armed on every clean restart, re-tap, dismiss or tab switch: never stacked or carried over).
export const MUD_CUES = [
  [26 / 24, 'beam', 0.9],
  [33 / 24, 'rain', 0.6],
  [56 / 24, 'beam', 0.9],
  [83 / 24, 'beam', 1.0],
  [87 / 24, 'zap', 0.5],
  [91 / 24, 'reveal', 0.7],
  [176 / 24 + 0.14, 'slide', 0.65],
];
// jagged tear line (fixed seed: the strip and the body fit together exactly), points in % of the pack box
const EDGE = (() => { let s = 9094; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); const pts = [];
  for (let i = 0; i <= 24; i++) pts.push([i / 24 * 100, (M.tear + (i % 2 ? 0.008 : -0.004) + (r() - 0.5) * 0.008) * 100]); return pts; })();
const poly = (pts) => `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(',')})`;
const STRIP = poly([[0, -40], [100, -40], ...EDGE.slice().reverse()]), BODY = poly([...EDGE, [100, 100], [0, 100]]);
const CSS = `
#lk .lk-art.mwr-art{overflow:visible;background:radial-gradient(circle at 50% 70%,rgba(212,175,90,.18),transparent 66%)}
.mwr{position:relative;height:92%;aspect-ratio:384/618;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.mwr>div{position:absolute;inset:0}
.mwr-body,.mwr-strip{background:url(${M.pack}) center/100% 100% no-repeat;filter:drop-shadow(0 3px 4px #000a)}
.mwr-body{clip-path:${BODY}}
.mwr-strip{clip-path:${STRIP};transform-origin:var(--px,100%) ${M.tear * 100}%;will-change:transform}
.mwr-gap{top:${(M.tear - 0.02) * 100}%!important;bottom:auto!important;height:5%;margin:0 2%;border-radius:40%;opacity:0;
  background:radial-gradient(ellipse at 50% 50%,#fff6d8 0,#d9b25c 35%,rgba(217,178,92,0) 72%);mix-blend-mode:screen;pointer-events:none}
.mwr-hint{top:${(M.tear - 0.035) * 100}%!important;bottom:auto!important;height:7%;overflow:hidden;pointer-events:none;opacity:.9;z-index:4}   /* [2026-11-01] z 4: the shimmer + chevron draw over the card's red collab tag (z 3) instead of hiding under it */
.mwr-hint::before{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 35%,rgba(255,236,180,.85) 50%,transparent 65%) no-repeat;
  background-size:60% 100%;background-position:-80% 0;animation:mwrShine 3.2s ease-in-out infinite;mix-blend-mode:screen}
.mwr-hint::after{content:"";position:absolute;top:50%;left:6%;width:9%;aspect-ratio:1;border:solid #f3d98c;border-width:0 2px 2px 0;
  transform:translateY(-50%) rotate(-45deg);opacity:0;animation:mwrArrow 3.2s ease-in-out infinite;filter:drop-shadow(0 0 3px #000)}
@keyframes mwrShine{0%,30%{background-position:-80% 0}75%,100%{background-position:180% 0}}
@keyframes mwrArrow{0%,30%{left:6%;opacity:0}40%{opacity:1}70%{opacity:1}80%,100%{left:82%;opacity:0}}
.mwr:not(.idle) .mwr-hint,.mwr.reduced .mwr-hint::after{display:none}
.mwr.reduced .mwr-hint::before{animation:none;background:repeating-linear-gradient(90deg,rgba(255,236,180,.7) 0 6%,transparent 6% 10%);background-size:100% 2px;background-position:0 50%}
.mwr-zone{bottom:auto!important;height:${M.zone * 100}%;left:-18%!important;right:-18%!important;touch-action:pan-y;cursor:grab;z-index:3}
.mwr.drag .mwr-zone{cursor:grabbing}
.mwr.drag .mwr-strip,.mwr.torn .mwr-strip{filter:drop-shadow(0 1px 0 #f4ecd6) drop-shadow(0 -1px 0 #f4ecd6) drop-shadow(0 0 3px rgba(255,226,150,.9)) drop-shadow(0 4px 5px #000c)}
.lk-card:hover .mwr-hint::before{animation-duration:1.6s}.lk-card:hover .mwr-hint::after{animation-duration:1.6s}
.mwr.nudge .mwr-strip{animation:mwrNudge .3s ease-out}
@keyframes mwrNudge{0%,100%{transform:none}35%{transform:translateY(-3%) rotate(-2deg)}70%{transform:translateY(-1%) rotate(1deg)}}
.mwr.torn .mwr-body{filter:drop-shadow(0 3px 4px #000a) brightness(1.08)}`;
let cssOn = false;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// art element for the card. launch(): start the emote. Returns the element (the card's own tap only nudges it).
export function mudwaterPackArt(launch) {
  if (!cssOn) { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); cssOn = true; }
  for (const u of Object.values(M.sfx)) sfx.preload?.(u);
  const el = document.createElement('div'); el.className = 'mwr idle' + (reduced() ? ' reduced' : '');
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Sealed Mudwater pack: swipe across the top to tear it open');
  el.innerHTML = '<div class="mwr-body"></div><div class="mwr-gap"></div><div class="mwr-strip"></div><div class="mwr-hint"></div><div class="mwr-zone"></div>';
  const [, gap, strip, , zone] = el.children;
  let state = 'sealed', p = 0, dir = 1, drag = null, anim = 0, pull = [0, 0], sz = [50, 80];   // sz: on-screen pack size (px, zoom-safe)
  const ev = (k) => window.dispatchEvent(new CustomEvent('aoa:mwrip', { detail: { k, t: Date.now(), p } }));   // preview capture / analytics
  // strip pose: pivots on the far end of the tear line, lifted by the torn fraction p, pulled toward the pointer (dx, dy in px)
  function pose(dx = pull[0], dy = pull[1], extra = 0) {
    const [w, h] = sz;
    const rot = -dir * (p * 12 + extra), tx = clamp(dx / w, -0.9, 0.9) * 80, ty = clamp(dy / h, -0.05, 0.2) * 100;   // the flap's free end tracks the pointer and droops over the pack front (stays inside the card on small phone cards)
    strip.style.transform = `translate(${tx.toFixed(2)}%,${ty.toFixed(2)}%) rotate(${rot.toFixed(2)}deg)`;
    gap.style.opacity = (clamp(p * 1.8) * 0.95).toFixed(3);
  }
  const tween = (ms, step, done) => { cancelAnimationFrame(anim); if (ms <= 0) { step(1); done?.(); return; } const t0 = performance.now();
    const st = (n) => { const k = clamp((n - t0) / ms); step(k); if (k < 1) anim = requestAnimationFrame(st); else done?.(); }; anim = requestAnimationFrame(st); };
  function snapBack() {
    state = 'sealed'; const p0 = p, d0 = pull.slice(), back = (k) => { const s = reduced() ? 1 : k;   // ease-out-back: a small springy overshoot
      const e = 1 + 2.2 * Math.pow(s - 1, 3) + 1.2 * Math.pow(s - 1, 2); p = p0 * (1 - e); pull = [d0[0] * (1 - e), d0[1] * (1 - e)]; pose(); };
    tween(reduced() ? 0 : 300, back, () => { p = 0; pull = [0, 0]; strip.style.transform = ''; gap.style.opacity = 0; el.classList.add('idle'); ev('snapback'); });
  }
  function rip() {
    if (state === 'torn') return; if (!drag && !p) { const r = el.getBoundingClientRect(); sz = [r.width || 50, r.height || 80]; } state = 'torn'; el.classList.remove('idle', 'drag'); el.classList.add('torn'); ev('rip');
    sfx.play?.(M.sfx.tear, { gain: 0.9 });   // silent before a user gesture / when muted (sfx.js)
    if (!reduced()) try { navigator.vibrate?.([14, 40, 22]); } catch {}
    const p0 = p, d0 = pull.slice(), rm = reduced();
    tween(rm ? 160 : 420, (k) => {
      if (rm) { strip.style.opacity = 1 - k; gap.style.opacity = 0.95; return; }
      const e = 1 - Math.pow(1 - k, 2.4); p = p0 + (1 - p0) * e;
      pose(d0[0] + dir * e * sz[0] * 0.9, d0[1] + e * sz[1] * 0.18, e * 28); strip.style.opacity = 1 - k * k;
    }, () => setTimeout(() => { ev('launch'); launch(); }, rm ? 0 : 60));
  }
  // [2026-10-31] row lock: while this pack is held / being ripped (pointerdown on the tear zone → pointerup / cancel), the Frens
  // card row must not scroll sideways. Locks ONLY the row this card sits in, ONLY for that gesture; a vertical swipe hands the
  // page back at once (unlock), and everything is restored exactly (inline styles + scroll position) on release.
  let lockRow = null;
  const rowOf = () => { for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (/(auto|scroll)/.test(cs.overflowX) && n.scrollWidth > n.clientWidth) return n; } return null; };
  function lock() { if (lockRow) return; const r = rowOf(); if (!r) return;
    lockRow = { r, ox: r.style.overflowX, ta: r.style.touchAction, sl: r.scrollLeft }; r.style.overflowX = 'hidden'; r.style.touchAction = 'pan-y'; r.scrollLeft = lockRow.sl;
    for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, unlock, { once: true, capture: true }); }   // never left locked
  function unlock() { if (!lockRow) return; const { r, ox, ta, sl } = lockRow; lockRow = null; r.style.overflowX = ox; r.style.touchAction = ta; r.scrollLeft = sl; }
  zone.addEventListener('touchmove', (e) => { if (lockRow && drag?.on && e.cancelable) e.preventDefault(); }, { passive: false });   // iOS: no sideways pan mid-rip
  zone.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); if (state !== 'sealed' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    lock();
    cancelAnimationFrame(anim); const r = el.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, w: r.width || 50, on: false }; sz = [r.width || 50, r.height || 80];
    dir = e.clientX < r.left + r.width / 2 ? 1 : -1; el.style.setProperty('--px', dir > 0 ? '100%' : '0%');
  });
  zone.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {   // decide: a mostly-horizontal swipe tears; a vertical one is left to the page (scroll)
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag = null; unlock(); return; }
      if (Math.abs(dx) < 6) return;
      if (Math.sign(dx) !== dir) dir = Math.sign(dx), el.style.setProperty('--px', dir > 0 ? '100%' : '0%');
      drag.on = true; zone.setPointerCapture?.(e.pointerId); el.classList.remove('idle', 'nudge'); el.classList.add('drag'); ev('start');
    }
    e.preventDefault(); p = clamp((dx * dir) / (drag.w * 0.9)); pull = [dx, dy]; pose();
    if (p >= 1) { drag = null; unlock(); rip(); }
  });
  const end = (e) => { unlock(); if (!drag || e.pointerId !== drag.id) return; const on = drag.on; drag = null; el.classList.remove('drag');
    if (!on) return; if (p >= M.snap && e.type === 'pointerup') rip(); else snapBack(); };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => e.stopPropagation());   // the card's own click never launches from a swipe
  el.mwr = { get state() { return state; }, rip, nudge() { if (state !== 'sealed') return; el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); } };
  return el;
}
