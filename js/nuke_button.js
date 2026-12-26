// [2026-10-27] The Voids · Nuke card art = a launch button under a clear safety cover (pre-rendered 3D frames, transparent).
// Flow: SWIPE UP on the cover to lift it (follows the drag with hinge resistance; past 60 % it snaps open with a latch click,
// below it falls back) → WARNING + alarm, teal LED lit → TAP the exposed button (press-in travel + clunk) → launch().
// Not pushed within ARM_MS → the cover drops shut and it disarms. Plain taps on the closed cover only rattle it slightly (no hint text: the swipe is for users to discover).
import sfx from './sfx.js?v=bk202612180906';
export const NUKE_BTN = {
  sprite: new URL('../assets/frens/voids/nukebtn_sprite.webp', import.meta.url).href, thumb: new URL('../assets/frens/voids/voids_thumb.png', import.meta.url).href,
  // sprite frames: 0..11 cover angle (closed → open), 12 open + LED armed, 13/14 button half / fully pressed
  angles: [0, 6, 13, 21, 30, 40, 50, 60, 70, 80, 90, 98], ARMED: 12, PRESS: [13, 14], N: 15,
  snap: 0.6, swipe: 0.75, ARM_MS: 3600, // swipe: drag distance (× art height) for a full lift
  // [2026-10-30] alarm = the emergency-alert teaser's alternating alarm; clunk = button clunk + the teaser's slam impact (launch)
  sfx: { ...Object.fromEntries(['latch', 'drop'].map((k) => [k, new URL(`../assets/sfx/nukebtn_${k}.mp3`, import.meta.url).href])),
    clunk: new URL('../assets/sfx/em_launch.mp3', import.meta.url).href, alarm: new URL('../assets/sfx/em_alarm.mp3', import.meta.url).href },
};
const B = NUKE_BTN;
const CSS = `
#lk .lk-art.nkb-art{overflow:visible;background:radial-gradient(circle at 50% 75%,rgba(255,27,32,.16),transparent 65%)}
.nkb{position:relative;height:128%;margin-top:-14%;aspect-ratio:1;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab}
.nkb-spr{position:absolute;inset:0;background-image:url(${B.sprite});background-size:${B.N * 100}% 100%;background-repeat:no-repeat;
  animation:nkbGlow 2.4s ease-in-out infinite;transition:filter .2s}
@keyframes nkbGlow{0%,100%{filter:drop-shadow(0 0 2px rgba(255,27,32,.25)) drop-shadow(0 3px 4px #0008)}50%{filter:drop-shadow(0 0 9px rgba(255,27,32,.6)) drop-shadow(0 3px 4px #0008)}}
.lk-card:hover .nkb-spr,.nkb.drag .nkb-spr{filter:drop-shadow(0 0 12px rgba(255,27,32,.75)) drop-shadow(0 0 4px rgba(31,163,156,.5)) drop-shadow(0 3px 4px #0008);animation-play-state:paused}
.nkb.armed .nkb-spr{animation:nkbArm .5s steps(2) infinite}
@keyframes nkbArm{0%{filter:drop-shadow(0 0 14px rgba(255,27,32,.95)) drop-shadow(0 3px 4px #0008)}100%{filter:drop-shadow(0 0 4px rgba(255,27,32,.4)) drop-shadow(0 3px 4px #0008)}}
.nkb-warn{position:absolute;left:-6%;right:-6%;top:16%;padding:2px 1px;background:repeating-linear-gradient(-45deg,#FF1B20 0 6px,#a00 6px 12px);color:#fff;
  font:900 7.5px/1.15 system-ui,sans-serif;letter-spacing:.06em;white-space:nowrap;text-align:center;text-shadow:0 1px 1px #000;box-shadow:0 0 12px rgba(255,27,32,.8);
  border-top:1px solid #ffd2d2;border-bottom:1px solid #600;pointer-events:none;opacity:0;z-index:2}
.nkb-warn b{display:block;font-size:10px;letter-spacing:.14em}
.nkb.armed .nkb-warn{opacity:1;transform:none;animation:nkbFlash .5s steps(2) infinite}
@keyframes nkbFlash{0%{filter:none}100%{filter:brightness(.55)}}
.nkb-bar{position:absolute;left:12%;right:12%;bottom:3%;height:3px;background:#0008;border-radius:2px;overflow:hidden;opacity:0;pointer-events:none}
.nkb-bar>i{position:absolute;inset:0;background:linear-gradient(90deg,#FF1B20,#ff8a40);transform-origin:left;transform:scaleX(1)}
.nkb.armed .nkb-bar{opacity:1}.nkb.armed .nkb-bar>i{transition:transform linear var(--arm);transform:scaleX(0)}
.nkb.pressing .nkb-spr{transform:translateY(2.5%) scale(.975);transition:transform .06s}
.nkb.nudge .nkb-spr{animation:nkbRattle .22s linear}   /* plain tap on the closed cover: tiny rattle, no text — users discover the swipe */
@keyframes nkbRattle{0%,100%{transform:none}25%{transform:translateY(-1.2%) rotate(-.6deg)}50%{transform:translateY(0) rotate(.5deg)}75%{transform:translateY(-.5%) rotate(-.2deg)}}
.nkb.armed{cursor:pointer}`;
let cssOn = false;
const ease = (x) => 1 - Math.pow(1 - x, 2.2);
// art element for the card. launch(): start the emote. Returns the element (card's own click is ignored while it is used).
export function nukeButtonArt(launch) {
  if (!cssOn) { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); cssOn = true; }
  for (const u of Object.values(B.sfx)) sfx.preload?.(u);
  const el = document.createElement('div'); el.className = 'nkb idle'; el.style.setProperty('--arm', B.ARM_MS + 'ms');
  el.innerHTML = `<div class="nkb-spr"></div><div class="nkb-warn"><b>WARNING</b>NUKE ARMED<br>PUSH TO LAUNCH</div><div class="nkb-bar"><i></i></div>`;
  const spr = el.firstChild; let state = 'closed', lift = 0, drag = null, timer = 0, anim = 0, alarm = null;
  const show = (i) => { spr.style.backgroundPosition = `${(i / (B.N - 1)) * 100}% 0`; };
  const showLift = (p) => show(Math.round(Math.max(0, Math.min(1, p)) * (B.angles.length - 1)));
  const tween = (from, to, ms, done, curve = ease) => { cancelAnimationFrame(anim); const t0 = performance.now();
    const st = (n) => { const k = Math.min(1, (n - t0) / ms); lift = from + (to - from) * curve(k); showLift(lift); if (k < 1) anim = requestAnimationFrame(st); else done?.(); }; anim = requestAnimationFrame(st); };
  const play = (k, o) => { window.dispatchEvent(new CustomEvent('aoa:nukebtn', { detail: { k, t: Date.now(), gain: o?.gain ?? 1 } })); return sfx.play?.(B.sfx[k], o); };   // event: preview capture / analytics
  // the instant the lift passes the snap point: warning banner + alarm + latch on the same frame; the cover finishes swinging
  // open under it. Nothing here touches the button — it only presses in push(), from a tap while armed.
  function arm() {
    state = 'armed'; el.classList.remove('idle'); el.classList.add('armed'); play('latch'); alarm = play('alarm', { gain: 0.7 });
    tween(lift, 1, 90, () => { if (state === 'armed') show(B.ARMED); }, (x) => x);
    setTimeout(() => { if (state === 'armed') { cancelAnimationFrame(anim); lift = 1; show(B.ARMED); } }, 130);   // fully open even if frames are slow
    void el.querySelector('.nkb-bar>i').offsetWidth; clearTimeout(timer); timer = setTimeout(disarm, B.ARM_MS);
  }
  function disarm() {
    if (state !== 'armed') return; state = 'closing'; el.classList.remove('armed'); alarm?.stop?.(0.1);
    tween(1, 0, 260, () => { state = 'closed'; el.classList.add('idle'); play('drop'); }, (x) => x * x);   // falls shut with weight
  }
  function push() {
    clearTimeout(timer); cancelAnimationFrame(anim); state = 'pressing'; alarm?.stop?.(0.15); play('clunk');
    el.classList.remove('armed'); el.classList.add('pressing'); show(B.PRESS[0]); setTimeout(() => show(B.PRESS[1]), 50);
    setTimeout(() => { window.dispatchEvent(new CustomEvent('aoa:nukebtn', { detail: { k: 'launch', t: Date.now() } })); launch(); }, 300);
    setTimeout(() => { el.classList.remove('pressing'); show(B.ARMED); tween(1, 0, 320, () => { state = 'closed'; el.classList.add('idle'); }, (x) => x * x); }, 900);
  }
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); if (state === 'armed') { e.preventDefault(); push(); return; }
    if (state !== 'closed') return; cancelAnimationFrame(anim);
    drag = { y: e.clientY, id: e.pointerId, h: el.getBoundingClientRect().height || 80 }; el.setPointerCapture?.(e.pointerId); el.classList.add('drag');
  });
  el.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return;
    const d = (drag.y - e.clientY) / (drag.h * B.swipe);   // up = positive
    lift = d <= 0 ? 0 : Math.min(1, 0.85 * Math.pow(d, 1.35)); showLift(lift); });   // resistance: the hinge is stiff at first
  const end = (e) => { if (!drag || e.pointerId !== drag.id) return; drag = null; el.classList.remove('drag');
    if (lift >= B.snap) arm();   // snaps the rest of the way: armed at once
    else if (lift > 0.02) tween(lift, 0, 200, () => play('drop', { gain: 0.5 }), (x) => x * x);   // falls back closed
    else { el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); lift = 0; showLift(0); } };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => e.stopPropagation());   // the card's own click never launches
  show(0); el.nkb = { get state() { return state; } };
  return el;
}
