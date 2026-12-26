// Layout A: "Character Select / Game Locker"
import { A, h, css, fonts, whenReady, on, icon, items, CATS, TINT, TIER, fileName, poseLabel, envLabel, traitList, traitCount, poseThumbURL, isMobile, setPfp, obstacleRects, freeSpot, shown } from './common.js?v=bk202612180906';

document.body.classList.add('layout', 'layout-a');
// brand: approved AoA mascot (white/red colourway, reads on the dark navy UI) replaces the generic alien icon + favicon. Colours/fonts unchanged.
document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]').forEach((l) => l.remove());
for (const [rel, size] of [['icon', 32], ['icon', 180], ['apple-touch-icon', 180]]) document.head.append(h('link', { rel, type: 'image/png', sizes: `${size}x${size}`, href: `./assets/brand/aoa_mascot_badge_teal_${size}.png` }));
fonts('Russo+One&family=Rajdhani:wght@500;600;700');
await css('./layouts/a.css?v=bk202612180906');
import { nukeButtonArt } from '../js/nuke_button.js?v=bk202612180906';
import { mudwaterPackArt } from '../js/mudwater_packs.js?v=bk202612180906';
import { SOCIAL_LINKS, SOCIAL_ICONS, HOLDER, GATES, rankFor, rankMin, ID_MIN, ID_MAX } from '../js/config.js?v=bk202612180906';
const MARK = (cls) => `<img class="lk-mark ${cls}" src="./assets/brand/aoa_mascot_white.svg" alt="" draggable="false">`;

const RAIL = [...CATS];   // [2026-10-25] INFO tab removed (user request); ?cat=info falls back to Poses in renderGrid
// GOchain tab (card picture swap, js/gochain.js), right after CHAIN. Its code + CSS load the first time the tab opens.
RAIL.splice(RAIL.findIndex(([k]) => k === 'chain') + 1, 0, ['gochain', 'GOchain']);
let gcMod = null;
const loadGochain = () => (gcMod ||= Promise.all([import('../js/gochain.js?v=bk202612180906'), css('./layouts/gochain.css?v=bk202612180906')]).then(([m]) => m).catch((e) => { gcMod = null; throw e; }));
let cat = A().params.get('cat') || 'poses', open = true, spin = false;
if (cat === 'dances') cat = 'emotes';   // [2026-10-25] DANCES tab renamed EMOTES: old ?cat=dances links keep working
if (!RAIL.some(([k]) => k === cat)) cat = 'poses';   // [2026-10-25] old ?cat=info (INFO tab removed) / unknown tab links open on Poses
let infoImg = null;   // INFO tab's 'Original 2D PFP' image (re-created by renderGrid)

const stage = h('div', { id: 'lkStage' });
// pedestal rings + floor glow are rendered in the 3D scene (aoa.setPedestal) so the avatar's feet occlude them
const pfp = h('img', { class: 'lk-pfp pfp-wait', alt: '', decoding: 'async' });   // 2D PFP: loaded by setPfp() once the GLB downloads have started
// [2026-10-31] token-id input: iPhone's numeric keypad has no Enter/Go key, so the typed id now also loads on its own
// ~700 ms after the last keystroke (valid, in-range, not already shown), plus a GO button (loads now + closes the keyboard).
// Enter / the keyboard's Go key still submit via the form. Fast typing only loads the final id (debounce + loadSeq in main.js).
const ID_DEBOUNCE = 700;
let idTimer = 0, idWant = null;   // idWant: last id this input asked for (state.id lags until its metadata arrives)
// [2026-11-13] BAYC frens share the same box (js/config.js BAYC_FRENS). A number resolves to: an alien only → loads it (as before);
// a BAYC fren only (e.g. 5813, above the alien supply) → loads the ape; BOTH (a future fren whose number is also an alien) → a small
// chooser replaces the name lines INSIDE the header (never over the scene) until a pick / another number / Esc / tap elsewhere.
// Numbers that are neither: GO / Enter shows a friendly toast (> supply: 'BAYC #n not available yet').
const parseId = (v) => { const t = String(v ?? '').trim().replace(/^#/, ''); if (!/^\d{1,5}$/.test(t)) return null; const n = +t;
  return A().isAlienId(n) || A().isBaycId(n) ? n : null; };
const idCancel = () => { clearTimeout(idTimer); idTimer = 0; };
const wantKey = (n, coll) => `${coll}:${n}`;
function idLoad(n, coll) { chooserClose(); const s = A().state; if (n === s.id && coll === s.coll && (idWant == null || idWant === wantKey(n, coll))) return;
  if (idWant === wantKey(n, coll) && !s.ready) return; idWant = wantKey(n, coll); return A().loadToken(n, coll === 'bayc' || coll === 'botb' ? { coll } : {}); }
// [2026-12-18] Collection pill (AoA / BAYC) beside the # input. The number typed in the box always means the SELECTED
// collection, so shared numbers 0–3333 load directly (no "which one?" chooser). The pill remembers the last token shown per
// collection; first switch loads the hero token (Alien #656 / BAYC #88). Add future collections (MAYC…) to COLLS.
const COLLS = [{ id: 'aoa', label: 'AoA', name: 'Alien on Ape', range: '0–3333', hero: 656, ok: (n) => A().isAlienId(n) },
  { id: 'bayc', label: 'BAYC', name: 'Bored Ape Yacht Club', range: '0–9999', hero: 88, ok: (n) => A().isBaycId(n) },
  { id: 'botb', label: 'BOTB', name: 'Bears On The Block', range: '0–9999', hero: 1483, ok: () => true }];   // [GB-72] BOTB: whole collection 0–9999 from metadata; any typed number is passed on, main.js loadBotb toasts ids outside 0–9999
const collOf = (id) => COLLS.find((c) => c.id === id) || COLLS[0];
const LAST = (() => { try { return JSON.parse(localStorage.getItem('aoa:lastTok') || '{}') || {}; } catch { return {}; } })();
let uiColl = null;   // the pill's collection (follows the loaded token)
function rememberTok(coll, id) { if (!Number.isInteger(id)) return; LAST[coll] = id; try { localStorage.setItem('aoa:lastTok', JSON.stringify(LAST)); } catch {} }
function idCommit(fromUser) {
  idCancel();
  const raw = String(idIn.value ?? '').trim().replace(/^#/, ''), s = A().state, c = collOf(uiColl || s.coll);
  const n = /^\d{1,5}$/.test(raw) ? +raw : null;
  if (n == null || !c.ok(n)) { if (fromUser) { if (n != null) A().toast(c.id === 'aoa' && A().isBaycId(n) ? `AoA #${n} doesn't exist (AoA 0–3333) · pick BAYC in the collection pill` : `${c.label} #${n} is not available (${c.range})`, 2600); idIn.value = s.id ?? ''; } chooserClose(); return; }
  return idLoad(n, c.id);
}
// shared-number chooser (two pills in the header's name area; the header keeps its size, the scene is never covered)
const chooser = h('div', { class: 'lk-chooser', role: 'group', 'aria-label': 'Which one?' });
let chooserN = null;
function chooserOpen(n, fren) {
  chooserN = n; chooser.innerHTML = '';
  chooser.append(h('span', { class: 'lk-chq' }, `#${n} is shared:`),
    h('button', { class: 'lk-chb', type: 'button', onclick: () => idLoad(n, 'aoa') }, `👽 Alien #${n}`),
    h('button', { class: 'lk-chb bayc', type: 'button', onclick: () => idLoad(n, 'bayc') }, `🦍 ${(fren?.name || 'BAYC')} BAYC #${n}`));
  player.classList.add('choosing');
}
function chooserClose() { if (chooserN == null) return; chooserN = null; player.classList.remove('choosing'); chooser.innerHTML = ''; }
addEventListener('keydown', (e) => { if (e.key === 'Escape') chooserClose(); });
addEventListener('pointerdown', (e) => { if (chooserN != null && !e.target.closest?.('.lk-chooser, .lk-idform')) chooserClose(); }, true);
const idIn = h('input', { class: 'lk-id', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', enterkeyhint: 'go', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '5', 'aria-label': 'Token ID', placeholder: '0–9999',
  oninput: () => { idCancel(); chooserClose(); if (/^#?\d{1,5}$/.test(idIn.value.trim())) idTimer = setTimeout(() => idCommit(false), ID_DEBOUNCE); } });
const idGo = h('button', { class: 'lk-ib lk-go', type: 'submit', title: 'Load this token', 'aria-label': 'Load token', html: '<span>GO</span>' });
// [2026-12-18] collection pill + dropdown (menu lives on <body>: the player card clips its children with clip-path)
const collBtn = h('button', { class: 'lk-ib lk-coll', type: 'button', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', title: 'Change collection' });
const collMenu = h('div', { class: 'lk-collmenu', role: 'listbox', 'aria-label': 'Collection', hidden: true });
document.body.appendChild(collMenu);
function collMenuClose() { if (collMenu.hidden) return; collMenu.hidden = true; collBtn.setAttribute('aria-expanded', 'false'); collBtn.classList.remove('open'); }
function collMenuOpen() {
  const cur = collOf(uiColl).id; collMenu.innerHTML = '';
  for (const c of COLLS) collMenu.append(h('button', { class: 'lk-collopt' + (c.id === cur ? ' on' : ''), type: 'button', role: 'option', 'aria-selected': c.id === cur ? 'true' : 'false', onclick: () => { collMenuClose(); switchColl(c.id); } },
    h('b', {}, c.label), h('span', {}, `${c.name} · #${c.range}`)));
  const r = collBtn.getBoundingClientRect(); collMenu.hidden = false;
  collMenu.style.left = Math.max(6, Math.min(r.left, innerWidth - collMenu.offsetWidth - 6)) + 'px'; collMenu.style.top = (r.bottom + 4) + 'px';
  collBtn.setAttribute('aria-expanded', 'true'); collBtn.classList.add('open');
}
collBtn.onclick = (e) => { e.stopPropagation(); collMenu.hidden ? collMenuOpen() : collMenuClose(); };
addEventListener('pointerdown', (e) => { if (!collMenu.hidden && !e.target.closest?.('.lk-collmenu, .lk-coll')) collMenuClose(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') collMenuClose(); });
addEventListener('resize', collMenuClose);
function switchColl(id) {
  const s = A().state, cur = collOf(s.coll).id;   // [2026-12-18] aoa / bayc / botb
  idCancel(); chooserClose();
  if (id === cur) { uiColl = id; syncCollUI(); return; }
  if (s.ready) rememberTok(cur, s.id);
  const c = collOf(id), last = LAST[id], n = Number.isInteger(last) && c.ok(last) ? last : c.hero;
  uiColl = id; syncCollUI();
  return idLoad(n, id);
}
function syncCollUI() {
  const s = A().state, loaded = collOf(s.coll).id;
  if (uiColl == null || (s.ready && uiColl !== loaded && document.activeElement !== idIn)) uiColl = loaded;   // URL / arrows / RANDOM changed the token
  if (s.ready) rememberTok(loaded, s.id);
  const c = collOf(uiColl);
  collBtn.innerHTML = '<span>' + c.label + '</span><i aria-hidden="true">▾</i>'; collBtn.dataset.coll = c.id;
  collBtn.setAttribute('aria-label', 'Collection: ' + c.name + '. Change collection');
  idIn.placeholder = c.range; idIn.setAttribute('aria-label', c.label + ' token ID (' + c.range + ')');
}
const idForm = h('form', { class: 'lk-idform', autocomplete: 'off', novalidate: true, onsubmit: (e) => { e.preventDefault(); idCommit(true); idIn.blur(); } }, idIn, idGo);
// [2026-12-18] BOTB: an id that is not live is refused synchronously while the box still has focus, so the render keeps the typed
// number; once the box loses focus, show the bear that is actually loaded (#1483) again.
idIn.addEventListener('blur', () => { const s = A().state; if (s.coll === 'botb' && s.ready && !idTimer) idIn.value = s.id; });
on('loadstart', (e) => { if (e.detail?.id != null) idWant = wantKey(e.detail.id, e.detail.coll || 'aoa'); });   // arrows / RANDOM / URL loads: keep idWant in step with the viewer
const pname = h('div', { class: 'lk-pname' }), psub = h('div', { class: 'lk-psub' });
const player = h('header', { class: 'lk-player' },
  h('div', { class: 'lk-avatar' }, pfp),
  h('div', { class: 'lk-pinfo' }, h('div', { class: 'lk-tag', html: `${MARK('lk-mini')}<span class="lk-tagt">PLAYER · ALIEN ON APE</span>` }), pname, psub, chooser),
  h('div', { class: 'lk-idrow' },
    h('button', { class: 'lk-ib', title: 'Previous token', html: icon('prev'), onclick: () => { idCancel(); A().prev(); } }), collBtn, idForm,
    h('button', { class: 'lk-ib', title: 'Next token', html: icon('next'), onclick: () => { idCancel(); A().next(); } }),
    h('button', { class: 'lk-ib lk-dice', title: 'Randomize', html: icon('dice') + '<span>RANDOM</span>', onclick: () => { idCancel(); A().random(); } })));
const status = h('div', { class: 'lk-status' });
const rail = h('nav', { class: 'lk-rail' });
const lockTitle = h('div', { class: 'lk-ltitle' }), lockCount = h('div', { class: 'lk-lcount' });
const transport = h('div', { class: 'lk-transport' });
const grid = h('div', { class: 'lk-grid' });
// [2026-10-24] #6: phones: pull handle on the bottom sheet. Drag down (or tap) → peek (title row only, scene almost free);
// drag up (or tap again) → the full 38%-height sheet. Opening a tab from the rail always shows it full.
let peek = false;
const grab = h('div', { class: 'lk-grab', role: 'button', 'aria-label': 'Resize panel', title: 'Drag to resize' });
{ let y0 = null, moved = false;
  grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; moved = false; grab.setPointerCapture?.(e.pointerId); });
  grab.addEventListener('pointermove', (e) => { if (y0 != null && Math.abs(e.clientY - y0) > 6) moved = true; });
  grab.addEventListener('pointerup', (e) => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null;
    const want = moved ? dy > 24 : !peek; if (want !== peek) { peek = want; render(); frame(); } });
  grab.addEventListener('pointercancel', () => { y0 = null; }); }
const locker = h('section', { class: 'lk-locker' },
  grab,
  h('div', { class: 'lk-lhead' }, h('div', {}, lockTitle, lockCount), h('div', { class: 'lk-lslot' }), h('button', { class: 'lk-ib lk-x', title: 'Close', html: icon('close'), onclick: () => { open = false; render(); frame(); } })),
  transport, grid);
// RECORD: 3-2-1 countdown, then a 5 s or 10 s clip; same flow in the studio and in AR. Clip length: the 5S/10S chips inside the
// countdown (every size: press RECORD, pick 5S or 10S while it counts), plus the small toggle by RECORD on phones and in AR
// (desktop / tablet studio keep the original action bar untouched)
let clipLen = 5, counting = null;
const CLIP_LENS = [5, 10];   // [2026-11-01] owner: 8S -> 10S (main RECORD bar, countdown chips, full-screen stage toggle)
const recBtn = h('button', { class: 'lk-rec', onclick: () => recordFlow(), html: `${icon('rec')}<span>RECORD</span>` });
const lenTog = h('div', { class: 'lk-len', role: 'radiogroup', 'aria-label': 'Clip length' },
  ...CLIP_LENS.map((n) => h('button', { type: 'button', 'data-len': n, role: 'radio', title: `${n}-second clip`, onclick: () => setLen(n) }, `${n}S`)));
const cdLen = h('div', { class: 'lk-cdlen', role: 'radiogroup', 'aria-label': 'Clip length' },
  ...CLIP_LENS.map((n) => h('button', { type: 'button', 'data-len': n, role: 'radio', title: `${n}-second clip`, onclick: () => setLen(n) }, `${n}S`)));
function setLen(n) { if (recBusy() || !CLIP_LENS.includes(n)) return; clipLen = n; syncLen(); }
const actions = h('div', { class: 'lk-actions' },
  h('button', { class: 'lk-snap', onclick: () => A().exportPNG(), html: `${icon('camera')}<span>SNAP</span>` }),
  recBtn,
  h('button', { class: 'lk-pfpbtn', onclick: () => A().exportPFP(), html: '<span>3D PFP</span>' }), lenTog);
const countEl = h('div', { id: 'lkCount', class: 'hidden', 'aria-live': 'assertive' }, h('span'), h('b'), cdLen, h('i', {}, 'TAP RECORD TO CANCEL'));
document.body.appendChild(countEl);
const recBusy = () => !!(A().recording || A().ar?.api?.recording);
function syncLen() {
  for (const g of [lenTog, cdLen]) g.querySelectorAll('[data-len]').forEach((b) => { const on = +b.dataset.len === clipLen; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  lenTog.classList.toggle('busy', recBusy()); countEl.querySelector('span').textContent = `${clipLen}S CLIP STARTS IN`; if (counting) placeCount();
}
// keep the countdown / REC pill off every control (phones, tablets, AR); desktop studio keeps the original centred spots
const DESK = () => !document.documentElement.classList.contains('aoa-ar') && innerWidth > 1180 && innerHeight > 500 && !isMobile();   // [2026-10-25] a wide coarse-pointer portrait/near-square screen uses the phone UI
function placeBox(el, prefer) {
  for (const sz of ['', 'sm', 'xs']) {
    el.dataset.size = sz; el.style.left = '0px'; el.style.top = '0px'; el.style.transform = 'none';
    const r = el.getBoundingClientRect(), spot = freeSpot(Math.ceil(r.width), Math.ceil(r.height), obstacleRects([el]), prefer(r));
    if (spot) { el.style.left = spot.x + 'px'; el.style.top = spot.y + 'px'; el.dataset.placed = '1'; return true; }
  }
  el.dataset.placed = '0'; return false;
}
function placeCount() {
  if (countEl.classList.contains('hidden')) return;
  if (DESK()) { for (const k of ['left', 'top', 'transform']) countEl.style[k] = ''; countEl.dataset.size = ''; delete countEl.dataset.placed; return; }
  placeBox(countEl, () => ({ cx: innerWidth / 2, cy: innerHeight * 0.4 }));
}
function placeRec() {
  const r = document.getElementById('rec'); if (!r || r.classList.contains('hidden')) return;
  if (DESK()) { for (const k of ['left', 'top', 'right', 'transform']) r.style[k] = ''; delete r.dataset.placed; return; }
  r.style.right = 'auto'; placeBox(r, () => ({ cx: innerWidth - 80, cy: 110 }));
}
setInterval(() => { lenTog.classList.toggle('busy', recBusy()); cdLen.classList.toggle('busy', recBusy()); placeCount(); placeRec(); }, 250);
addEventListener('resize', () => { placeCount(); placeRec(); });
function countdown(n) {
  return new Promise((res) => {
    let k = n, t = 0;
    const end = (ok) => { clearTimeout(t); counting = null; countEl.classList.add('hidden'); document.body.classList.remove('aoa-counting'); recBtn.querySelector('span').textContent = 'RECORD'; syncLen(); res(ok); };
    const step = () => { if (k === 0) return end(true); const b = countEl.querySelector('b'); b.textContent = k; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); k--; placeCount(); t = setTimeout(step, 1000); };
    counting = { cancel: () => { end(false); A().toast('Recording cancelled'); } };
    countEl.querySelector('span').textContent = `${clipLen}S CLIP STARTS IN`;
    countEl.classList.remove('hidden'); document.body.classList.add('aoa-counting'); recBtn.querySelector('span').textContent = 'CANCEL'; syncLen(); step(); placeCount();
  });
}
// [2026-11-01] owner: RECORD opens a small picker first: NORMAL VIEW (records exactly as before) or FULL SCREEN (9:16 / 16:9,
// default = device orientation) which opens the full-screen stage at that aspect and starts the stage REC there. 5S / 10S chips
// inside (same clip length as everywhere). X / tap outside / Esc closes. AR keeps its direct flow (camera clip, no stage).
const recPick = h('div', { id: 'lkRecPick', class: 'hidden', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Record' });
let pickAR = '16:9';
function recPickBuild() {
  const lenRow = h('div', { class: 'rp-seg', role: 'radiogroup', 'aria-label': 'Clip length' }, ...CLIP_LENS.map((n) => h('button', { type: 'button', 'data-len': n, class: n === clipLen ? 'on' : '', role: 'radio', 'aria-checked': n === clipLen, onclick: () => { setLen(n); recPickBuild(); } }, `${n}S`)));
  const arRow = h('div', { class: 'rp-seg', role: 'radiogroup', 'aria-label': 'Full-screen aspect' }, ...['9:16', '16:9'].map((a) => h('button', { type: 'button', 'data-ar': a, class: a === pickAR ? 'on' : '', role: 'radio', 'aria-checked': a === pickAR, onclick: () => { pickAR = a; recPickBuild(); } }, a)));
  recPick.replaceChildren(h('div', { class: 'rp-card' },
    h('div', { class: 'rp-head' }, h('b', {}, 'RECORD'), lenRow, h('button', { type: 'button', class: 'rp-x', 'aria-label': 'Close', title: 'Close', html: icon('close'), onclick: () => recPickClose() })),
    h('button', { type: 'button', class: 'rp-opt', 'data-pick': 'normal', onclick: () => { recPickClose(); recordNormal(); } }, h('b', {}, 'NORMAL VIEW'), h('span', {}, 'Record the studio as you see it')),
    h('div', { class: 'rp-opt rp-fs' }, h('button', { type: 'button', class: 'rp-go', 'data-pick': 'fullscreen', onclick: () => { recPickClose(); if (!A().stageRecordAt?.(pickAR)) recordNormal(); } }, h('b', {}, 'FULL SCREEN'), h('span', {}, 'Frame only, no UI')), arRow)));
}
function recPickOpen() { pickAR = innerWidth >= innerHeight ? '16:9' : '9:16'; recPickBuild(); recPick.classList.remove('hidden'); recPick.querySelector('.rp-opt')?.focus({ preventScroll: true }); }
function recPickClose() { recPick.classList.add('hidden'); }
recPick.addEventListener('pointerdown', (e) => { if (e.target === recPick) { e.preventDefault(); recPickClose(); } });   // tap outside the card
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !recPick.classList.contains('hidden')) recPickClose(); });
document.body.appendChild(recPick);
async function recordFlow() {
  if (counting) { counting.cancel(); return; }
  if (recBusy()) { A().toast('Already recording…'); return; }
  if (A().ar?.active || window.__aoaRecDirect) return recordNormal();
  if (!recPick.classList.contains('hidden')) return recPickClose();
  recPickOpen();
}
async function recordNormal() {
  if (counting || recBusy()) return;
  if (!(await countdown(3))) return;
  window.__aoaCountdownEnd = performance.now();
  return A().exportVideo(clipLen);
}
window.__aoaRecord = recordFlow;
window.__aoaClip = { get len() { return clipLen; }, set len(n) { if (CLIP_LENS.includes(n)) { clipLen = n; syncLen(); } } };
syncLen();
const spinBtn = h('button', { class: 'lk-spin', title: 'Turntable', html: icon('spin') + '<span>SPIN</span>', onclick: () => { spin = !spin; render(); } });
// ── AR "Your Room": phones / tablets start the camera AR place; desktop shows a QR to open the same token + look on a phone
const AR_DEVICE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || A().params.has('aranydevice');
const arBtn = h('button', { class: 'lk-arbtn', title: 'View in your room (AR)', 'aria-label': 'View in your room (AR)', html: icon('ar') + '<span>AR</span>', onclick: () => openAR() });
// [2026-10-31] FULL SCREEN: clean framed stage (9:16 / 16:9, move / zoom the alien, own RECORD); js/main.js setStage. The tap itself
// is the gesture the browser needs for real fullscreen (iPhone Safari: CSS full-viewport stage).
const fsBtn = h('button', { class: 'lk-fsbtn', title: 'Full screen (F)', 'aria-label': 'Full screen', html: icon('full') + '<span>FULL</span>', onclick: () => { closeModal(); spin = false; render(); A().stage(true); } });
let arMod = null;
// ── ARMORY (js/armory.js): Instant Transmission into a playable bunker, no page load. EMOTE: the 8-slot hold-slide wheel
// (js/wheel.js; also B on a keyboard). Phones: both sit in the left column under the links (clear of the avatar); landscape /
// desktop: in the SPIN / AR row. Both modules load lazily (the wheel right after start-up, the bunker on the first tap).
const armBtn = h('button', { class: 'lk-armbtn', title: 'Enter the Armory', 'aria-label': 'Enter the Armory', html: '<img class="lk-armufo" src="./assets/armory/aoa_ufo_logo_reverse.svg" alt="" draggable="false"><span>ARMORY</span>', onclick: () => openArmory() });
const emoBtn = h('button', { class: 'lk-emobtn', title: 'Emote wheel: hold, slide, release (B)', 'aria-label': 'Emote wheel', html: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1.9 2 5.1 2 7 0"/><circle cx="9" cy="10" r=".6" fill="currentColor"/><circle cx="15" cy="10" r=".6" fill="currentColor"/></svg><span>EMOTE</span>' });
const armPhase = () => document.documentElement.dataset.armory || 'studio';
function openArmory() {
  if (A().ar?.active || A().armory?.active || armPhase() !== 'studio') return;
  closeModal(); spin = false; render();
  import('../js/armory.js?v=bk202612180906').then((m) => m.default.enter())
    .catch((e) => { console.error('[aoa] Armory failed', e); A().toast('Armory failed to load', 3000); });
}
window.__aoaOpenArmory = openArmory;
whenReady().then(() => import('../js/wheel.js?v=bk202612180906')).then((m) => {
  const w = (window.__aoaWheel ||= m.createWheel(A()));
  w.blocked = () => !!(A().ar?.active || A().armory?.busy || armPhase() !== 'studio');
  w.bindButton(emoBtn, 'studio'); w.preloadDefaults();
}).catch((e) => console.warn('[aoa] emote wheel', e));
function motionPerms() {           // iOS 13+: must be requested synchronously inside the tap
  const ps = [];
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') ps.push(DeviceMotionEvent.requestPermission().catch((e) => 'error:' + e?.name));
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') ps.push(DeviceOrientationEvent.requestPermission().catch((e) => 'error:' + e?.name));
  } catch (e) { /* ignore */ }
  return Promise.all(ps);
}
function openAR() {
  if (A().ar?.active) return;
  if (!AR_DEVICE) { arQR(); return; }
  closeModal();
  const perms = motionPerms();
  spin = false; open = false; render(); frame();
  import('../js/ar.js?v=bk202612180906').then((m) => { arMod = m; A().ar.api = m.api; return m.startAR(perms); })
    .catch((e) => { console.error('[aoa] AR failed', e); A().toast('AR failed to start', 3000); });
}
window.__aoaOpenAR = openAR;
window.__aoaExitAR = () => arMod?.exitAR();
// desktop: QR to this exact token / pose / wardrobe on the phone (?ar=1 opens the AR prompt there)
let qrLib = null;
const loadQR = () => (qrLib ||= new Promise((res, rej) => { if (window.qrcode) return res(window.qrcode); const sc = document.createElement('script'); sc.src = './vendor/qrcode/qrcode.js?v=bk202612180906'; sc.onload = () => res(window.qrcode); sc.onerror = () => { qrLib = null; rej(new Error('qr')); }; document.head.appendChild(sc); }));
function arLink() { const u = new URL(location.href); u.searchParams.delete('ar'); u.searchParams.set('ar', '1'); return u.toString(); }
async function arQR() {
  let svg = '';
  try {
    const qr = (await loadQR())(0, 'M'); qr.addData(arLink()); qr.make();
    const n = qr.getModuleCount(), m = 2; let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + m} ${y + m}h1v1h-1z`;
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#F5F3EE"/><path d="${d}" fill="#0B1F1E"/></svg>`;
  } catch (e) { svg = ''; }
  closeModal();
  modal = h('div', { class: 'lk-mov', id: 'arQr', role: 'dialog', 'aria-modal': 'true', onclick: (e) => { if (e.target === modal) closeModal(); } });
  modal.append(h('div', { class: 'lk-modal lk-arqr' },
    h('button', { class: 'lk-mx', title: 'Close', 'aria-label': 'Close', html: icon('close'), onclick: closeModal }),
    h('div', { class: 'lk-mbig lk-mbig-ar', html: icon('ar') }), h('h2', {}, 'VIEW IN YOUR ROOM'),
    h('p', {}, `Scan with your phone to open ${A().tokenLabel()} in AR, with this pose and wardrobe.`),
    h('div', { class: 'lk-qr', html: svg || '<span>QR unavailable. Copy the link instead.</span>' }),
    h('button', { class: 'lk-cw', onclick: () => navigator.clipboard?.writeText(arLink()).then(() => A().toast('AR link copied'), () => A().toast('Copy failed')), html: `${icon('link')}<span>COPY AR LINK</span>` }),
    h('div', { class: 'lk-msm' }, 'iPhone Safari · Android Chrome · sign in on your phone if asked')));
  document.body.appendChild(modal);
}
// phone opened from the QR (?ar=1): one tap starts the camera (the browser needs a tap for the motion permission)
function arIntro() {
  closeModal();
  modal = h('div', { class: 'lk-mov', id: 'arIntro', role: 'dialog', 'aria-modal': 'true', onclick: (e) => { if (e.target === modal) closeModal(); } });
  modal.append(h('div', { class: 'lk-modal' },
    h('button', { class: 'lk-mx', title: 'Close', 'aria-label': 'Close', html: icon('close'), onclick: closeModal }),
    h('div', { class: 'lk-mbig lk-mbig-ar', html: icon('ar') }), h('h2', {}, 'VIEW IN YOUR ROOM'),
    h('p', {}, `Put ${A().tokenLabel()} in your room. Allow the camera when asked, scan the floor, then tap to place.`),
    h('button', { class: 'lk-cw', id: 'arStart', onclick: () => openAR(), html: `${icon('ar')}<span>START AR</span>` })));
  document.body.appendChild(modal);
}
addEventListener('aoa:ar', (e) => { if (e.detail.active) { spin = false; } render(); frame(); });

// social links: slim column on the left edge (DOM only, so never part of PNG/PFP/video exports, which render the canvas)
const links = h('nav', { class: 'lk-links', 'aria-label': 'Alien on Ape links' }, h('div', { class: 'lk-ltag' }, 'LINKS'),
  ...SOCIAL_LINKS.map((l) => h('a', { class: 'lk-lnk' + (l.highlight ? ' hl' : ''), href: l.url, target: '_blank', rel: 'noopener noreferrer', title: l.label, 'aria-label': l.label,
    html: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${SOCIAL_ICONS[l.id] || ''}"/></svg>` })));
// ── holder lock UI (wallet chip / holder badge, watermark pill, Holders Only modal) ──
const W = () => A().wallet;
const LOCK_SOLID = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1a5 5 0 0 0-5 5v4H5v13h14V10h-2V6a5 5 0 0 0-5-5zm-3 9V6a3 3 0 0 1 6 0v4z"/></svg>';
const FOX = '<svg class="lk-fox" width="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#E2761B" d="M21 2l-8 6 1.5-3.5zM3 2l8 6-1.4-3.6zM18 16l-2 3.3 4.5 1.2 1.3-4.4zM2.2 16.1l1.3 4.4 4.5-1.2L6 16zM7.8 10.5L6.5 12.4l4.4.2-.1-4.8zM16.2 10.5l-3-2.8-.1 4.9 4.4-.2zM8 19.3l2.7-1.3-2.3-1.8zM13.3 18l2.7 1.3-.4-3.1z"/><path fill="#F6851B" d="M7.8 10.5l3 .1.1 2zM16.2 10.5l-3 .1-.1 2zM10.9 12.6L8 19.3l2.7-1.3zM13.1 12.6l2.9 6.7-2.7-1.3z"/></svg>';
const walletBar = h('div', { class: 'lk-wallet' });
const wmPill = h('button', { class: 'lk-wmpill', onclick: () => holdersModal('export'), html: `${LOCK_SOLID}<span class="lg">Connect wallet to remove watermark</span><span class="sm">Remove watermark</span><b>CONNECT</b>` });
let modal = null, modalKind = 'item';
const NOUN = { poses: 'pose', emotes: 'emote', frens: 'Alien Frens card', skin: 'skin', chain: 'chain', eyes: 'eyes', headwear: 'headwear', export: 'export' };
function holdersModal(kind = 'item') { modalKind = kind; if (!modal) { modal = h('div', { class: 'lk-mov', role: 'dialog', 'aria-modal': 'true', onclick: (e) => { if (e.target === modal) closeModal(); } }); document.body.appendChild(modal); } renderModal(); }
function closeModal() { modal?.remove(); modal = null; picking = false; }
// [2026-10-25] wallet chooser: the modal's existing button (same text) opens this list (injected/MetaMask, WalletConnect,
// Glyph) styled like the GOchain chooser.
// [2026-10-31] the list always shows, also on phones with an injected wallet: an injected wallet is never connected
// without the user picking it (on a phone, WalletConnect is the way to MetaMask; inside MetaMask's own browser, pick MetaMask).
let picking = false;
function pickWallet(w) {
  picking = true; w.error = null; w.preloadGlyph?.().catch((e) => console.warn('[aoa] Glyph preload failed', e)); renderModal();
}
const WICON = {
  wc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#3B99FC" d="M6.1 8.6c3.3-3.2 8.6-3.2 11.8 0l.4.4c.2.2.2.4 0 .6l-1.4 1.3c-.1.1-.2.1-.3 0l-.5-.5c-2.3-2.2-6-2.2-8.3 0l-.6.5c-.1.1-.2.1-.3 0L5.5 9.6c-.2-.2-.2-.4 0-.6zm14.6 2.7 1.2 1.2c.2.2.2.4 0 .6l-5.5 5.4c-.2.2-.4.2-.6 0l-3.9-3.8h-.1l-3.9 3.8c-.2.2-.4.2-.6 0L1.9 13.1c-.2-.2-.2-.4 0-.6l1.2-1.2c.2-.2.4-.2.6 0l3.9 3.8h.1l3.9-3.8c.2-.2.4-.2.6 0l3.9 3.8h.1l3.9-3.8c.2-.2.4-.2.6 0z"/></svg>',   // same mark as js/gochain.js
  glyph: '<img src="vendor/glyph/glyph-icon.png?v=bk202612180906" width="22" height="22" alt="" aria-hidden="true">',   // official icon from @use-glyph/sdk-react
};
function renderPicker(w, st) {
  const opt = (id, ic, name, sub, fn, href, same) => h(href ? 'a' : 'button', { class: `gc-w${id === 'wc' ? ' gc-wc' : ''}`, 'data-w': id, ...(href ? (same ? { href } : { href, target: '_blank', rel: 'noopener noreferrer' }) : { onclick: fn }), html: `${ic}<span><b>${name}</b><small>${sub}</small></span>` });
  // [2026-10-25] no injected MetaMask on a computer: link to the extension. WalletConnect off alienonape.com: a note instead of
  // a modal that can't pair. [2026-11-01] no injected MetaMask on a phone: WalletConnect straight to the MetaMask APP
  // (w.connectMetaMaskWc: metamask://wc?uri=…), then back to this browser. It used to be a metamask.app.link/dapp/<site> link,
  // which opened the Studio INSIDE MetaMask's in-app browser: players must stay in Chrome/Safari (X logged in).
  const mobile = w.device ? w.device.mobile : matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);   // [2026-10-31] touch screen or phone UA (Chrome 'Desktop site' too)
  if (mobile && !w.hasProvider()) w.preloadWc?.();   // [2026-11-01] MetaMask over WalletConnect: bundle ready before the tap
  const wcOff = () => { w.error = `WalletConnect only works on alienonape.com (not on ${location.hostname}). Use MetaMask or Glyph here.`; renderModal(); };
  // [2026-12-18] keep the wallet list up while the connect attempt runs: dropping back to HOLDERS ONLY right on the tap
  // hid the MetaMask / WalletConnect step (phone) and looked like the tap did nothing (desktop). Back to the dialog when it settles.
  const go = (fn) => () => { const r = fn(); renderModal(); Promise.resolve(r).catch(() => false).then((ok) => { if (ok === false && w.error) return; picking = false; }).finally(() => renderModal());   // [2026-12-18] a failed attempt (e.g. MetaMask -32002) keeps the chooser up with its error
    return r; };   // fn first: Glyph's popup must open inside the tap
  const glyphUsed = st.address && !st.holder && !st.checking && w.via?.() === 'glyph';
  // [2026-11-01] in-app browser (MetaMask / X / Facebook… webview): Glyph can't connect there (Privy blocks webviews)
  const wv = w.webview, glyphSub = wv ? 'needs Chrome or Safari' : 'ApeChain · Yuga Labs';
  const glyphGo = (mode) => wv ? () => { w.error = w.glyphWebviewMsg(); renderModal(); } : go(() => w.connectGlyph(mode));
  const dim = (el) => { if (wv && el) el.classList.add('gc-off'); return el; };
  const list = h('div', { class: 'lk-wsel' },
    w.hasProvider() ? opt('injected', FOX, 'MetaMask', st.connecting === 'injected' ? 'Opening MetaMask…' : wv ? 'detected in this browser' : 'browser wallet', go(() => w.connect()))   // [2026-12-18] connecting feedback while eth_requestAccounts is pending
      : mobile ? opt('injected', FOX, 'MetaMask', w.wcAllowed?.() ? 'opens the MetaMask app' : 'alienonape.com only', w.wcAllowed?.() && w.connectMetaMaskWc ? go(() => w.connectMetaMaskWc()) : wcOff)
      : opt('injected', FOX, 'MetaMask', 'get MetaMask', null, 'https://metamask.io/download/'),
    dim(opt('glyph', WICON.glyph, 'Glyph', glyphSub, glyphGo('eoa'))),
    glyphUsed ? dim(opt('glyph-smart', WICON.glyph, 'Glyph smart wallet', wv ? glyphSub : 'if your AoA sits there', glyphGo('smart'))) : null,
    opt('wc', WICON.wc, 'WalletConnect', w.wcAllowed?.() ? 'any wallet · QR' : 'alienonape.com only', w.wcAllowed?.() ? go(() => w.connectWalletConnect()) : wcOff));
  const err = st.error && st.error !== 'no-wallet' ? h('div', { class: 'lk-merr', role: 'alert' }, st.error) : st.connectHint ? h('div', { class: 'lk-merr lk-mhint', role: 'status' }, st.connectHint) : null;   // [2026-12-18] 3.5 s toolbar hint while MetaMask is pending
  modal.innerHTML = '';
  modal.append(h('div', { class: 'lk-modal' },
    h('button', { class: 'lk-mx', title: 'Close', 'aria-label': 'Close', html: icon('close'), onclick: closeModal }),
    h('h2', {}, 'CONNECT WALLET'), err, list, wv ? inAppBox(w) : null,
    h('button', { class: 'lk-wback', onclick: () => { picking = false; renderModal(); } }, '‹ Back'),
    h('div', { class: 'lk-msm', html: 'Read-only · address only · no signatures · no transactions' })));
}
function renderModal() {
  if (!modal || modal.id) return; const w = W(), st = w.status();   // (AR QR / intro dialogs carry an id and are left alone)
  if (picking) { renderPicker(w, st); return; }
  const gate = modalKind.startsWith('gate:') ? GATES[modalKind.slice(5)] : null;
  if (gate) { renderGateModal(w, st, modalKind.slice(5), gate); return; }
  if (st.holder) { closeModal(); A().toast(`Holder verified · ${st.balance} AoA 👽`, 2200); return; }
  const noun = NOUN[modalKind] || 'item';
  let body, btn;
  // [2026-10-25] no injected wallet: same states, text and CONNECT WALLET button as with one (the chooser offers Glyph /
  // WalletConnect, and MetaMask's get-the-app link)
  if (st.checking) {
    body = `Checking ${w.short(st.address)} on ApeChain…`;
    btn = h('button', { class: 'lk-cw', disabled: true, html: `${FOX}<span>CHECKING…</span>` });
  } else if (st.address && !st.error) {
    body = `No Alien on Ape found in ${w.short(st.address)}. Switch to the wallet that holds your AoA, or pick one up.`;
    btn = h('button', { class: 'lk-cw', onclick: () => pickWallet(w), html: `${FOX}<span>TRY ANOTHER WALLET</span>` });
  } else {
    body = modalKind === 'export' ? 'Holders export without the watermark.<br>Connect the wallet that holds your AoA to remove it.' : `This ${noun} is unlocked for Alien on Ape holders.<br>Connect the wallet that holds your AoA to equip it.`;
    btn = h('button', { class: 'lk-cw', onclick: () => pickWallet(w), html: `${FOX}<span>CONNECT WALLET</span>` });
  }
  const err = st.error && st.error !== 'no-wallet' ? h('div', { class: 'lk-merr', role: 'alert' }, st.error) : null;
  modal.innerHTML = '';
  modal.append(h('div', { class: 'lk-modal' },
    h('button', { class: 'lk-mx', title: 'Close', 'aria-label': 'Close', html: icon('close'), onclick: closeModal }),
    h('div', { class: 'lk-mbig', html: LOCK_SOLID }), h('h2', {}, 'HOLDERS ONLY'), h('p', { html: body }), err, btn,
    h('div', { class: 'lk-msm', html: `Read-only · no gas · no transactions · <a href="${HOLDER.getUrl}" target="_blank" rel="noopener noreferrer">Get an AoA</a>` })));
}
// item gate (e.g. Cosmo = Mars Cats Voyage holders): same dialog, wallet flow and buttons as HOLDERS ONLY, own copy + OpenSea links
function renderGateModal(w, st, id, g) {
  if (g.rank) { renderRankModal(w, st, id, g); return; }
  if (w.gateOk(id) && !st.checking) { closeModal(); A().toast(`${g.short} holder verified ${g.emoji || '✅'}`, 2200); return; }
  const chains = g.contracts.map((c) => c.chain).join(' or ');
  let body, btn;
  if (!w.hasProvider()) {
    body = `No wallet found in this browser. Install MetaMask, then connect the wallet that holds your ${g.name} NFT.`;
    btn = h('button', { class: 'lk-cw', onclick: () => pickWallet(w), html: `${FOX}<span>GET METAMASK</span>` });
  } else if (st.checking) {
    body = `Checking ${w.short(st.address)} on ${chains}…`;
    btn = h('button', { class: 'lk-cw', disabled: true, html: `${FOX}<span>CHECKING…</span>` });
  } else if (st.address && !st.error) {
    body = `No ${g.name} NFT found in ${w.short(st.address)} on ${chains}. Switch to the wallet that holds one, or pick one up.`;
    btn = h('button', { class: 'lk-cw', onclick: () => pickWallet(w), html: `${FOX}<span>TRY ANOTHER WALLET</span>` });
  } else {
    body = `This Alien Frens card is unlocked for ${g.name} holders (${chains}).<br>Connect the wallet that holds your ${g.short} to equip it.`;
    btn = h('button', { class: 'lk-cw', onclick: () => pickWallet(w), html: `${FOX}<span>CONNECT WALLET</span>` });
  }
  const err = st.error && st.error !== 'no-wallet' ? h('div', { class: 'lk-merr', role: 'alert' }, st.error) : null;
  const links = `Get one on OpenSea: ${g.buy.map((b) => `<a href="${b.url}" target="_blank" rel="noopener noreferrer">${b.label}</a>`).join(' / ')}`;
  modal.innerHTML = '';
  modal.append(h('div', { class: 'lk-modal' },
    h('button', { class: 'lk-mx', title: 'Close', 'aria-label': 'Close', html: icon('close'), onclick: closeModal }),
    h('div', { class: 'lk-mbig', html: LOCK_SOLID }), h('h2', {}, `${g.short} HOLDERS ONLY`), h('p', { html: body }), err, btn,
    h('div', { class: 'lk-msm', html: `Read-only · no gas · no transactions · ${links}` })));
}
// rank gate (e.g. Fusion Dance = AoA whales): same dialog + wallet flow, gated on the AoA balance against config RANKS
function renderRankModal(w, st, id, g) {
  const min = rankMin(g.rank), r = rankFor(st.balance);
  const tr = st.traits || {}, trait = tr.au > 0 ? 'an Au alien' : tr.ti > 0 ? 'a Titanium alien' : '';
  const route = g.traits ? `${min}+ AoA or an Au/Titanium alien` : `${min}+ AoA`;   // trait route (config GATES.whale.traits)
  if (w.gateOk(id)) { closeModal(); A().toast(st.balance >= min || !trait ? `${r.emoji} ${r.name} verified · ${st.balance} AoA` : `🐳 Whale verified · ${trait}`, 2200); return; }
  let body, btn;
  if (st.checking) {
    body = `Checking ${w.short(st.address)} on ApeChain…`;
    btn = h('button', { class: 'lk-cw', disabled: true, html: `${FOX}<span>CHECKING…</span>` });
  } else if (st.address && !st.error) {                               // a connected wallet below Whale: show its count + rank
    body = `${w.short(st.address)} holds ${st.balance} AoA (${r.emoji} ${r.name}). This Legendary emote is for whales only: ${route}.`;
    btn = h('button', { class: 'lk-cw', onclick: () => pickWallet(w), html: `${FOX}<span>TRY ANOTHER WALLET</span>` });
  } else if (!w.hasProvider()) {
    body = `This Legendary emote is for whales only (${route}). No wallet found in this browser: install MetaMask, then connect the wallet that holds your Alien on Ape.`;
    btn = h('button', { class: 'lk-cw', onclick: () => pickWallet(w), html: `${FOX}<span>GET METAMASK</span>` });
  } else {
    body = `This Legendary emote is for Alien on Ape whales only (${route} ${g.emoji || ''}).<br>Connect the wallet that holds your AoA to equip it.`;
    btn = h('button', { class: 'lk-cw', onclick: () => pickWallet(w), html: `${FOX}<span>CONNECT WALLET</span>` });
  }
  const err = st.error && st.error !== 'no-wallet' ? h('div', { class: 'lk-merr', role: 'alert' }, st.error) : null;
  const links = `Get more on OpenSea: ${g.buy.map((b) => `<a href="${b.url}" target="_blank" rel="noopener noreferrer">${b.label}</a>`).join(' / ')}`;
  modal.innerHTML = '';
  modal.append(h('div', { class: 'lk-modal' },
    h('button', { class: 'lk-mx', title: 'Close', 'aria-label': 'Close', html: icon('close'), onclick: closeModal }),
    h('div', { class: 'lk-mbig', html: LOCK_SOLID }), h('h2', {}, `WHALES ONLY ${g.emoji || ''}`.trim()), h('p', { html: body }), err, btn,
    h('div', { class: 'lk-msm', html: `Read-only · no gas · no transactions · ${links}` })));
}
// [2026-10-31] WalletConnect on a phone (js/wallet.js sets wcStep): one step at a time above AppKit's own sheet,
// "STEP 1 OF 2 · Approve “Connect” in MetaMask" + a big OPEN METAMASK button that re-opens the same connect request, then
// "STEP 2 OF 2 · Checking your AoA on ApeChain" (read-only, nothing to sign). Start over drops the attempt and shows the list.
let stepEl = null;
// [2026-11-01] in-app browser note under the wallet list: Copy link + Open in Chrome / Safari (where the player is logged into X)
function inAppBox(w) {
  const wv = w.webview, where = wv === 'this app' ? 'an in-app browser' : `${wv}'s in-app browser`, url = location.origin + '/';
  const inj = w.hasProvider() && /wallet|MetaMask|Coinbase|Trust|Rainbow|Rabby/.test(wv);
  const p = h('p', {}, `You're in ${where}. ${inj ? 'MetaMask above connects right here. ' : ''}Glyph needs Chrome or Safari: open `);
  p.append(h('b', {}, location.host), ' there (where you\'re logged into X).');
  const copy = h('button', { class: 'lk-wback lk-inlink', onclick: async () => {
    let ok = false; try { await navigator.clipboard.writeText(url); ok = true; } catch {}
    if (!ok) { try { const t = h('textarea', {}); t.value = url; document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove(); } catch {} }
    copy.textContent = ok ? 'Link copied' : url; } }, 'Copy link');
  const link = w.browserLink?.(), dev = w.device || {};
  const open = link ? h('button', { class: 'lk-wback lk-inlink', onclick: () => { if (/^(intent:\/\/|x-safari-https:\/\/)/.test(link)) location.href = link; } }, dev.ios ? 'Open in Safari' : 'Open in Chrome') : null;
  return h('div', { class: 'lk-inapp', role: 'note' }, p, h('div', { class: 'lk-inbtns' }, copy, open));
}
const openWalletApp = (href) => { if (href && /^(?!(javascript|data|vbscript|file|blob|about|http):)[a-z][a-z0-9+.-]*:/i.test(href)) location.href = href; };
function renderWcStep() {
  const w = W(), s = w.wcStep;
  if (!s) { stepEl?.remove(); stepEl = null; return; }
  const first = !stepEl;
  if (first) { stepEl = h('div', { class: 'lk-mov lk-wcstep', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lkWcT' }); document.body.appendChild(stepEl); }
  const mm = /metamask/i.test(s.wallet || '');
  const big = s.checking
    ? h('button', { class: 'lk-cw lk-wcbig', disabled: true, html: `${FOX}<span>CHECKING…</span>` })
    : s.glyph   // [2026-11-01] Glyph: the tap on this button opens Glyph's window (browsers block it without a fresh tap)
    ? h('button', { class: 'lk-cw lk-wcbig', id: 'lkWcOpen', disabled: !s.action, onclick: () => s.action?.(), html: `${WICON.glyph}<span>${s.action ? 'OPEN GLYPH' : 'WAITING FOR GLYPH…'}</span>` })
    : h('button', { class: 'lk-cw lk-wcbig', id: 'lkWcOpen', disabled: !s.href, onclick: () => openWalletApp(s.href), html: `${mm ? FOX : ''}<span>${s.href ? `OPEN ${String(s.wallet || 'wallet').toUpperCase()}` : `OPEN ${String(s.wallet || 'your wallet').toUpperCase()} APP`}</span>` });
  stepEl.innerHTML = '';
  stepEl.append(h('div', { class: 'lk-modal' },
    h('div', { class: 'lk-wcn' }, `STEP ${s.n} OF 2`),
    h('h2', { id: 'lkWcT', class: 'lk-wct' }, s.title), big,
    h('p', { class: 'lk-wcmsg' + (s.hint ? ' hint' : ''), role: 'status', 'aria-live': 'polite' }, s.msg || ''),
    s.checking ? null : h('button', { class: 'lk-wback lk-wcreset', onclick: async () => { await w.wcStartOver(); if (!modal) holdersModal(modalKind); pickWallet(w); } }, 'Start over'),
    h('div', { class: 'lk-msm' }, 'Read-only · address only · no signatures · no transactions')));
  if (first) stepEl.querySelector('.lk-wcbig:not([disabled])')?.focus({ preventScroll: true });
}
addEventListener('aoa:wcstep', renderWcStep);
function renderWallet() {
  const w = W(), st = w.status();
  walletBar.innerHTML = '';
  if (st.address && !st.checking) {
    // trait whales (config WHALE_TRAITS): Au skin → WHALE · GOLD (wins if both), else Titanium skin → WHALE · TITANIUM, with the
    // AoA count (also for 100+ wallets that own a trait alien); everyone else keeps the plain rank badge
    const r = rankFor(st.balance), tr = st.traits || {}, tw = tr.au > 0 ? 'gold' : tr.ti > 0 ? 'ti' : null;
    if (tw) walletBar.append(h('span', { class: `lk-hold lk-tw ${tw}`, title: tw === 'gold' ? 'Whale · owns an Au-skin alien' : 'Whale · owns a Titanium-skin alien' },
      h('span', { class: 'lk-twin', html: `${st.balance >= rankMin('Humpback') ? r.emoji : '🐳'} WHALE · ${tw === 'gold' ? 'GOLD' : 'TITANIUM'} <small>· ${st.balance} AoA</small>` })));
    else walletBar.append(h('span', { class: 'lk-hold' + (st.holder ? '' : ' nh'), title: 'Holder rank' }, `${r.emoji} ${r.name.toUpperCase()} · ${st.balance} AoA`));
  }
  if (st.address) walletBar.append(h('span', { class: 'lk-wchip' + (st.holder ? '' : ' nh') }, h('i'), w.short(st.address),
    h('button', { class: 'lk-wdis', title: 'Disconnect wallet', 'aria-label': 'Disconnect wallet', html: icon('close'), onclick: () => w.disconnect() })));
  else walletBar.append(h('button', { class: 'lk-wconn', onclick: () => holdersModal('item'), html: `${FOX}<span>CONNECT</span>` }));
  wmPill.classList.toggle('show', cat === 'export' && open && !st.holder);
}
addEventListener('aoa:wallet', () => { renderWallet(); renderModal(); render(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

player.append(walletBar);   // CONNECT / rank badge / wallet chip live in the player card
const root = h('div', { id: 'lk' }, stage, h('div', { class: 'lk-fx' }), player, status, spinBtn, arBtn, fsBtn, armBtn, emoBtn, links, rail, locker, actions, wmPill);
document.body.appendChild(root);

// links column size for the current viewport: 'l' (desktop 44px) / 'm' (34px) / 's' (28px) / 'off' (not enough height)
function linksSize(W, H) {
  if (LAND()) return 'off';            // landscape layout (phones, foldables unfolded): no links column, like the short landscape phones
  const n = SOCIAL_LINKS.length, need = (b, g) => n * b + (n - 1) * g;
  if (isMobile()) { const top = 208, bottom = (open ? Math.round(H * 0.56) - 8 : H - 78) - 10;
    return bottom - top >= need(34, 6) ? 'm' : bottom - top >= need(28, 4) ? 's' : bottom - top >= need(24, 3) ? 'xs' : 'off'; }
  const top = 250, bottom = H - 62 - 34 - 16;                 // above SPIN
  return bottom - top >= need(44, 8) ? 'l' : bottom - top >= need(34, 6) ? 'm' : bottom - (top - 28) >= need(28, 4) ? 's' : 'off';
}
// landscape phones (short + wide): compact layout in a.css (same media query); the panel is 400px wide
// also touch landscape up to 1180x760 (foldables unfolded, small tablets): same query as the a.css landscape blocks
const LAND = () => matchMedia('(orientation:landscape) and (max-height:500px) and (min-width:761px) and (min-aspect-ratio:1201/1000), (orientation:landscape) and (max-height:500px) and (min-width:761px) and (pointer:fine), (orientation:landscape) and (max-height:500px) and (min-width:761px) and (pointer:none), (orientation:landscape) and (pointer:coarse) and (min-width:761px) and (max-width:1180px) and (min-height:501px) and (max-height:760px) and (min-aspect-ratio:1201/1000)').matches;
// [2026-11-13] phones, BAYC fren performers only (alien framing unchanged): they are ~11% taller, so keep the head below the
// SPIN / AR / FULL / reset row under the header. Only buttons in the top half count (layouts that move the row down are unaffected).
function topBtnsBottom(H) { let b = 0; for (const el of [spinBtn, arBtn, fsBtn, document.getElementById('byReset')]) { if (!el || !el.isConnected || el.hidden) continue;
  const r = el.getBoundingClientRect(); if (r.height && r.top < H / 2) b = Math.max(b, r.bottom); } return Math.round(b); }
function insets(W, H) {
  const lw = { l: 74, m: 50, s: 44, xs: 40, off: 0 }[linksSize(W, H)];   // keep the avatar clear of the links column
  if (LAND()) return { top: 90, right: 92 + (open ? 412 : 0) + 20, bottom: open ? 175 : 150, left: Math.max(30, lw), fill: 1.0 };
  if (isMobile()) { const sheet = open ? (ROW_MQ.matches ? (locker.offsetHeight || lastLkh || 236) : peek ? 132 : Math.round(Math.min(400, Math.max(240, (window.visualViewport?.height || H) * 0.38)))) : 70; /* [2026-10-24] #6: matches #lk --lkh (a.css) */ return { top: A().state.coll === 'bayc' ? Math.max(148, topBtnsBottom(H) + 6) : 148, right: 58, bottom: sheet + 8, left: Math.max(8, lw), fill: 1.0 }; }
  const right = 92 + (open ? 470 : 0) + 20;
  const tab = W <= 1180 && H > 500 && !LAND();            // tablets: EVENING/NIGHT row sits bottom-middle (a.css), keep the feet above it
  return { top: 120, right, bottom: tab ? 290 : 46, left: Math.max(30, lw), fill: 1.0 };
}
// [2026-10-24] #7: rail overflow hint (fade + green edge while icons are hidden below; gone once scrolled to the end)
const railOvf = () => rail.classList.toggle('ovf', rail.scrollHeight > rail.clientHeight + 2 && rail.scrollTop + rail.clientHeight < rail.scrollHeight - 2);
rail.addEventListener('scroll', railOvf, { passive: true });
// [2026-10-24] #6: whole rows only. The phone sheet is ~38% of the visible height, so the row height is fitted to the space the
// grid actually gets: as many rows as fit at >= 68 px, stretched to fill it exactly (scroll-snap then always lands on a row).
let lastLkh = 0;
function fitRows() {
  const g = root.querySelector('.lk-grid');
  if (isMobile() && ROW_MQ.matches) { root.style.removeProperty('--row'); root.classList.remove('lk-compact');
    const lh = open ? locker.offsetHeight : 0; if (lh) { root.style.setProperty('--lkh', lh + 'px'); if (Math.abs(lh - (lastLkh || 0)) > 2) { lastLkh = lh; A().setInsets(insets); } } return; }
  root.style.removeProperty('--lkh');
  if (!isMobile() || !g || !open || peek) { root.style.removeProperty('--row'); root.classList.remove('lk-compact'); return; }
  const cs = getComputedStyle(g), gap = parseFloat(cs.rowGap) || 8;
  const G = g.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
  if (G < 60) return;
  const n = Math.max(1, Math.floor((G + gap) / (68 + gap))), row = Math.floor((G - (n - 1) * gap) / n);
  root.style.setProperty('--row', Math.min(row, 140) + 'px'); root.classList.toggle('lk-compact', row < 96);
}
addEventListener('resize', () => requestAnimationFrame(fitRows));
function frame() {
  requestAnimationFrame(() => setTimeout(railOvf, 220));
  requestAnimationFrame(fitRows); setTimeout(fitRows, 260);   // again after the sheet's height transition
  root.classList.toggle('peek', open && peek && isMobile());
  A().setInsets(insets); A().setPedestal(true, isMobile() ? 1.35 : 1);
  const W = innerWidth, H = innerHeight, I = insets(W, H);
  root.classList.toggle('closed', !open);
  links.dataset.size = linksSize(W, H);
  arBtn.style.left = (spinBtn.offsetLeft + spinBtn.offsetWidth + 8) + 'px';
  Object.assign(fsBtn.style, { left: (arBtn.offsetLeft + arBtn.offsetWidth + 8) + 'px', top: arBtn.offsetTop + 'px', bottom: 'auto', height: (arBtn.offsetHeight || 34) + 'px' });   // same row as AR in every layout
  placeArmory(H);
}
// ARMORY + EMOTE placement: phone portrait → left column under the links (or under the SPIN row when the links are off);
// if the open sheet leaves no room there, they join the SPIN / AR / ⟲ row. Landscape / desktop → right after AR in that row.
// [2026-11-05] the FULL button (fsBtn) now sits right after AR, so the Armory buttons start after whichever is last in that row
const rowRight = () => Math.max(arBtn.offsetLeft + arBtn.offsetWidth, fsBtn.offsetWidth ? fsBtn.offsetLeft + fsBtn.offsetWidth : 0);
function placeArmory(H) {
  const col = isMobile() && !LAND(), bs = [armBtn, emoBtn];
  for (const b of bs) { b.classList.toggle('col', col); b.style.top = b.style.bottom = ''; }
  if (col) {
    const lv = links.offsetHeight > 0, top = lv ? links.offsetTop + links.offsetHeight + 12 : spinBtn.offsetTop + spinBtn.offsetHeight + 12;
    const sheet = open ? (locker.getBoundingClientRect().top || Math.round(H * 0.56)) : H - 78;
    if (top + 2 * 50 + 8 <= sheet - 6) { armBtn.style.left = emoBtn.style.left = '8px'; armBtn.style.top = top + 'px'; emoBtn.style.top = (top + 58) + 'px'; return; }
    // [2026-11-05] no room under the links: the SPIN / AR / FULL / ⟲ row is already full on phones (the rail covers its right end),
    // so the column moves beside the links instead (same 46x50 column buttons, never under the rail)
    if (lv) { const x = links.offsetLeft + links.offsetWidth + 8, y = links.offsetTop; armBtn.style.left = emoBtn.style.left = x + 'px'; armBtn.style.top = y + 'px'; emoBtn.style.top = (y + 58) + 'px'; return; }
    for (const b of bs) b.classList.remove('col');
    const rs = document.getElementById('byReset'), r0 = Math.max(rowRight(), rs && !rs.hidden && rs.offsetWidth ? rs.getBoundingClientRect().right : 0);
    armBtn.style.left = (r0 + 8) + 'px'; emoBtn.style.left = (r0 + 8 + armBtn.offsetWidth + 8) + 'px'; return;
  }
  const x = rowRight() + 8; armBtn.style.left = x + 'px'; emoBtn.style.left = (x + armBtn.offsetWidth + 8) + 'px';
}
addEventListener('aoa:armory', () => frame());

// [2026-10-31] CLEAN RESTART (user rule): before any pick, tear the previous state down (aoa.cleanStart); after it, every clock /
// FX / sfx starts from frame 0 (aoa.restartAll). Re-picking the same item therefore restarts it. Export + part visibility are not picks.
const NOPICK = new Set(['export', 'parts']);
const pickRun = async (it, kind) => { const a = A(); if (NOPICK.has(kind) || it.id === 'bakc-pick') return it.act();   /* [2026-12-04] the BAKC picker only opens a dialog */
  await a.cleanStart?.(kind, it.id); const r = await it.act(); a.restartAll?.(); return r; };
// ── [2026-12-04] BAKC picker (Frens → Change Dog): number box + GO, RANDOM, and the wallet's own dogs as chips. Previews and the
// keymaster can load any dog 0–9999; BAKC holders only their own (main.js pickBakc enforces it). Same modal frame as the holders dialog.
function bakcPicker() {
  document.getElementById('bk-pick')?.remove();
  const a = A(), box = h('div', { class: 'lk-modal bk-modal' }), ov = h('div', { class: 'lk-mov', id: 'bk-pick', role: 'dialog', 'aria-modal': 'true', onclick: (e) => { if (e.target === ov) close(); } }, box);
  const close = () => ov.remove();
  const go = async (n) => { const ok = await a.pickBakc(n); if (ok) { close(); render(); } };
  const inp = h('input', { class: 'lk-id bk-id', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', enterkeyhint: 'go', autocomplete: 'off', maxlength: '4', 'aria-label': 'BAKC number', placeholder: '#' });
  const form = h('form', { class: 'bk-form', autocomplete: 'off', novalidate: true, onsubmit: (e) => { e.preventDefault(); const v = inp.value.trim(); if (/^\d{1,4}$/.test(v)) go(+v); else a.toast('BAKC numbers are 0–9999'); } },
    inp, h('button', { class: 'lk-ib lk-go', type: 'submit', title: 'Load this dog', 'aria-label': 'Load this dog', html: '<span>GO</span>' }));
  const chips = h('div', { class: 'bk-chips' }, h('span', { class: 'bk-note' }, 'Reading your dogs…'));
  const rnd = h('button', { class: 'bk-rnd', type: 'button' }, '🎲 RANDOM');
  box.append(h('button', { class: 'lk-mx', title: 'Close', 'aria-label': 'Close', html: icon('close'), onclick: close }), h('h2', {}, 'BAKC DOG'), form, rnd, h('div', { class: 'bk-lbl' }, 'YOUR DOGS'), chips);
  document.body.appendChild(ov); if (!isMobile()) inp.focus();
  a.bakcChoices().then((c) => {
    inp.placeholder = c.any ? '0–9999' : 'your dog #';
    chips.innerHTML = '';
    if (c.own.length) for (const n of c.own) chips.append(h('button', { class: 'bk-chip' + (a.state.bakc === n ? ' on' : ''), type: 'button', onclick: () => go(n) }, `#${n}`));
    else chips.append(h('span', { class: 'bk-note' }, W().address ? 'No BAKC found in this wallet.' : 'Connect a wallet to list your dogs.'));
    rnd.onclick = () => { const pool = c.any ? null : c.own; if (pool && !pool.length) { a.toast('No BAKC in this wallet'); return; }
      let n; do { n = pool ? pool[Math.floor(Math.random() * pool.length)] : Math.floor(Math.random() * 10000); } while ((pool ? pool.length > 1 : true) && n === a.state.bakc);
      go(n); };
  });
}
window.__aoaBakcPicker = bakcPicker;
// [2026-12-18] BAKC # chip ON the single BAKC card ('#652 ✎' while a dog is out, '# ▾' when off). Tapping the chip opens the
// quick picker (number + GO, random, your dogs) without toggling the dog; tapping the rest of the card summons / dismisses as before.
function bakcChip(it, locked) {
  const n = A().state.bakc, on = n != null;
  const open = (e) => { e.preventDefault(); e.stopPropagation(); if (locked) { holdersModal('gate:bakc'); return; } bakcPicker(); };
  return h('span', { class: 'bk-chip-n' + (on ? ' on' : ''), role: 'button', tabindex: '0', title: 'Change BAKC dog #',
    'aria-label': on ? 'BAKC #' + n + '. Change dog number' : 'Pick a BAKC dog number',
    onpointerdown: (e) => e.stopPropagation(), onclick: open,
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') open(e); } },
    h('b', {}, on ? '#' + n : '#'), h('i', { 'aria-hidden': 'true' }, on ? '✎' : '▾'));
}
function card(it, kind) {
  const tier = it.tier || { poses: 'rare', emotes: 'epic', scenes: 'common', parts: 'owned', export: 'common' }[kind] || 'common';
  const art = h('div', { class: 'lk-art' });
  const tint = TINT[it.file];
  if ((kind === 'poses' || kind === 'emotes' || kind === 'frens') && it.img) art.append(h('img', { src: it.img, alt: '' }));
  else if (kind === 'poses' || kind === 'emotes') { art.innerHTML = icon(kind, 'lk-fallback'); poseThumbURL(it.id).then((u) => { if (u) { art.innerHTML = ''; art.append(h('img', { src: u, alt: '' })); } }); }
  else if (kind === 'scenes') { art.style.background = it.swatch; if (it.id === 'ar') art.innerHTML = icon('ar'); }
  else if (kind === 'skin') { art.classList.add('skin'); if (tint?.[2]) art.classList.add(tint[2]); art.style.setProperty('--c1', tint?.[0] || '#4b4b4b'); art.style.setProperty('--c2', tint?.[1] || '#1a1a1a'); art.innerHTML = MARK('lk-skinhead'); }
  else if (['chain', 'eyes', 'headwear'].includes(kind)) { art.style.setProperty('--c1', tint?.[0] || '#9aa3b2'); art.style.setProperty('--c2', tint?.[1] || '#2b3140'); art.classList.add('metal'); art.innerHTML = it.id === 'none' ? icon('close') : icon(kind); }
  else art.innerHTML = icon({ parts: 'parts', export: { png: 'camera', tpng: 'camera', sq: 'camera', tsq: 'camera', pfp: 'skin', video: 'rec', link: 'link', arphoto: 'camera', arvideo: 'video' }[it.id] }[kind] || kind);
  // own item gate (it.gate, e.g. Cosmo → 'mcv') replaces the tier lock; everything else keeps the AoA holders tier lock
  const isLocked = () => !it.free && !it.on && (it.gate ? !W().gateOk(it.gate) : W().isLocked(tier)), locked = isLocked();
  // [2026-10-27] The Voids · Nuke: the art is a live launch button (swipe the cover up, push to launch); the card's own tap does nothing
  if (kind === 'frens' && it.id === 'voids-nuke' && !it.on && !locked) { art.innerHTML = ''; art.classList.add('nkb-art'); art.append(nukeButtonArt(async () => { await pickRun(it, kind); render(); })); }
  // [2026-10-31] Mudwater: the art is the real sealed pack; swipe across its top to rip it open → the emote starts (same lock rule as every card)
  if (kind === 'frens' && it.id === 'mudwater' && !it.on && !locked) { art.innerHTML = ''; art.classList.add('mwr-art'); art.append(mudwaterPackArt(async () => { await pickRun(it, kind); render(); })); }
  return h('button', { class: `lk-card t-${tier}${it.on ? ' on' : ''}${kind === 'parts' && !it.on ? ' off' : ''}${locked ? ' lk-locked' : ''}`, 'data-tier': tier,
    onclick: async (e) => { if (isLocked()) { holdersModal(it.gate ? `gate:${it.gate}` : kind); return; }
      if (art.classList.contains('mwr-art')) { const m = art.querySelector('.mwr')?.mwr; if (e?.detail === 0) m?.rip(); else m?.nudge(); return; }   /* keyboard (Enter / Space) rips; a tap only nudges */ if (art.classList.contains('nkb-art')) { const n = art.querySelector('.nkb'); n?.classList.remove('nudge'); void n?.offsetWidth; n?.classList.add('nudge'); return; } await pickRun(it, kind); render(); } },
    art, locked ? h('div', { class: 'lk-hlock', html: LOCK_SOLID }) : null, locked ? h('div', { class: 'lk-hbadge' }, it.gate ? (GATES[it.gate]?.badge || (isMobile() && GATES[it.gate]?.short) || `${GATES[it.gate]?.short || ''} HOLDERS`.trim()) : 'HOLDERS') : it.collab ? h('div', { class: 'lk-hbadge' }, it.collab) : null,   /* [2026-10-31] open collab cards (Mudwater) keep their collab badge, no lock */   /* [2026-10-24] #15: phones show the short collection name (the lock already says holders-only) */ kind === 'frens' && it.id === 'bakc' ? bakcChip(it, locked) : null, h('div', { class: 'lk-cname' }, it.label), it.sub ? h('div', { class: 'lk-csub' }, it.sub) : null,
    h('div', { class: 'lk-tier' }, it.on ? (kind === 'parts' ? 'VISIBLE' : 'EQUIPPED') : kind === 'parts' ? 'HIDDEN' : tier.toUpperCase()));
}
function renderGrid() {
  const label = RAIL.find(([k]) => k === cat)?.[1] || (cat = 'poses', 'Poses');
  if (cat === 'gochain') { renderGochain(); return; }
  lockTitle.textContent = { info: 'PLAYER INFO', export: 'EXPORT & SHARE', headwear: 'HEADWEAR', frens: 'ALIEN FRENS' }[cat] || label.toUpperCase();
  const keep = rowKeep(); grid.innerHTML = ''; transport.innerHTML = ''; grid.className = 'lk-grid g-' + cat; grid._setW = 0;
  if (cat === 'info') {
    const a = A(); lockCount.textContent = `${traitList().length} traits${traitCount() ? ` · Trait Count ${traitCount()}` : ''}`;
    grid.append(h('div', { class: 'lk-infocard' }, (() => { const im = h('img', { class: 'pfp-wait', alt: '' }); if (a.state.ready) setPfp(im, a.pfpKey()); infoImg = im; return im; })(), h('div', {}, h('b', {}, a.state.meta?.name || `Alien on Ape #${a.state.id}`), h('span', {}, 'Original 2D PFP · ApeChain'))));
    for (const t of traitList()) grid.append(h('div', { class: 'lk-stat' }, h('span', {}, t.type), h('b', {}, t.label)));
    return;
  }
  const list = items(cat);
  lockCount.textContent = cat === 'export' ? (A().ar?.active ? 'AR photo · AR video' : 'PNG · PFP · video') : cat === 'parts' ? 'tap to show / hide' : cat === 'frens' ? 'Alien Frens · tap to add / remove' : `${list.length} items${cat === 'skin' ? ' · eyes auto-pair' : ''}`;
  if (cat === 'emotes' || cat === 'poses') {
    const s = A().state;
    transport.append(
      h('button', { class: 'lk-tb', html: icon(s.paused ? 'play' : 'pause'), onclick: () => { A().setPaused(!s.paused); render(); } }),
      h('button', { class: 'lk-tb', html: icon('restart'), onclick: () => A().restart() }),
      ...[0.5, 1, 1.5, 2].map((sp) => h('button', { class: 'lk-tb sp' + (s.speed === sp ? ' on' : ''), onclick: () => { A().setSpeed(sp); render(); } }, `${sp}×`)));
  }
  const build = () => { const out = list.map((it) => card(it, cat));
    if (cat === 'skin') for (const t of SOON) out.push(soonCard(t));
    if (cat === 'poses') SOON_POSES.forEach((t, i) => out.push(soonCard(t, 'pose', i)));
    return out; };
  grid.append(...build());
  if (rowMode()) rowLoop(build, keep);
}
// ── [2026-10-24] portrait phones: every card panel is ONE horizontal row, an endless dial ──
// Native scrolling (momentum + scroll-snap stay the browser's own, smooth on iOS Safari). When the set is wider than the row,
// it is repeated 2c+1 times (c sets of clones each side, >= ~1600 px of runway) and, once scrolling settles, scrollLeft is moved
// by whole set widths back into the middle copy: the content under the finger is identical, so there is no visible jump.
// Clones are built by the same card() (same handlers, same EQUIPPED state); their images are the same URLs / cached thumbnail
// blobs, so nothing is rendered or downloaded twice. The active card is centred and highlighted.
const ROW_MQ = matchMedia('(orientation:portrait), (pointer:coarse) and (max-aspect-ratio:6/5)');   // any portrait viewport, whatever its width
const rowMode = () => isMobile() && ROW_MQ.matches && cat !== 'info';
let rowTap = null;   // child index of the tapped card → re-centred after the re-render
function rowKeep() {   // scroll position relative to the middle copy, kept across re-renders of the same tab
  if (!grid.classList.contains('g-row') || grid.dataset.cat !== cat) { rowTap = null; return null; }
  return { rel: grid.scrollLeft - (grid._c || 0) * (grid._setW || 0), w: grid._setW || 0 };
}
function rowLoop(build, keep) {
  grid.classList.add('g-row'); grid.dataset.cat = cat;
  const n0 = grid.children.length, tap = rowTap; rowTap = null;
  requestAnimationFrame(() => {
    if (!grid.isConnected || grid.dataset.cat !== cat || grid.children.length !== n0) return;
    if (grid.scrollWidth <= grid.clientWidth + 4) { centreOn(firstOn(0, n0), false); return; }   // fits: no dial needed
    const w = grid.children[1] ? (grid.children[1].offsetLeft - grid.children[0].offsetLeft) * n0 : 0; if (!w) return;
    const c = Math.max(1, Math.ceil(1600 / w));
    for (let k = 0; k < c; k++) { const pre = build(), post = build();
      for (const e of [...pre, ...post]) { e.classList.add('lk-clone'); e.setAttribute('aria-hidden', 'true'); e.tabIndex = -1; }
      grid.prepend(...pre); grid.append(...post); }
    grid.classList.add('g-loop'); grid._setW = w; grid._c = c; grid._n = n0;
    snapOff(() => { grid.scrollLeft = c * w + (keep && keep.w === w ? keep.rel : 0); });
    if (tap != null) centreOn(grid.children[tap], true);              // the card just tapped glides to the centre
    else if (!keep) centreOn(firstOn(c * n0, n0), false);              // tab opened: the active item starts centred
    if (tap == null) rowWrap();                                         // always sit in the middle copy (max runway both ways)
  });
}
const firstOn = (i0, n) => { for (let i = i0; i < i0 + n; i++) if (grid.children[i]?.classList.contains('on')) return grid.children[i]; return null; };
function snapOff(fn) { grid.style.scrollSnapType = 'none'; fn(); requestAnimationFrame(() => { grid.style.scrollSnapType = ''; }); }
function centreOn(el, smooth) {
  if (!el) return; const er = el.getBoundingClientRect(), gr = grid.getBoundingClientRect(), x = grid.scrollLeft + (er.left - gr.left) - (gr.width - er.width) / 2;
  if (smooth) grid.scrollTo({ left: x, behavior: 'smooth' }); else snapOff(() => { grid.scrollLeft = x; });
}
function rowWrap() {   // back into the middle copy (whole set widths only)
  const w = grid._setW, c = grid._c; if (!w || !grid.classList.contains('g-loop')) return;
  const rel = ((grid.scrollLeft - c * w) % w + w) % w, x = c * w + rel;
  if (Math.abs(x - grid.scrollLeft) > 1) snapOff(() => { grid.scrollLeft = x; });
}
{ let tm = 0;
  grid.addEventListener('scroll', () => { clearTimeout(tm); tm = setTimeout(rowWrap, 160); }, { passive: true });
  if ('onscrollend' in window) grid.addEventListener('scrollend', () => { clearTimeout(tm); rowWrap(); });
  grid.addEventListener('click', (e) => { const c = e.target.closest?.('.lk-card'); if (c && grid.classList.contains('g-row')) rowTap = [...grid.children].indexOf(c); }, true);
  // mouse wheel / trackpad on the row scrolls it sideways (touch is native pan-x; the row is outside the 3D canvas, so no orbit)
  grid.addEventListener('wheel', (e) => { if (!grid.classList.contains('g-row') || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; grid.scrollLeft += e.deltaY; e.preventDefault(); }, { passive: false });
  ROW_MQ.addEventListener?.('change', () => { if (open) { render(); frame(); } });
  // [2026-10-25] belt and braces for foldables: Chrome's bars / taskbar / desktop-site mode can flip the viewport between
  // portrait, near-square and landscape without a clean MQ change; re-check row vs grid on every size/orientation signal
  const reMode = () => requestAnimationFrame(() => { fitRows(); if (open && grid.classList.contains('g-row') !== rowMode()) { render(); frame(); } });
  for (const [t, ev] of [[window, 'resize'], [window, 'orientationchange'], [window.visualViewport, 'resize'], [screen.orientation, 'change']]) t?.addEventListener?.(ev, reMode);
}
// GOchain tab: one persistent panel (keeps inputs / wallet cards across re-renders); opening it wears the GOchain
function renderGochain() {
  lockTitle.textContent = 'GOCHAIN CARD'; lockCount.textContent = 'put a picture on the card'; transport.innerHTML = '';
  grid.className = 'lk-grid g-gochain';
  if (!grid.querySelector('#gcPanel')) grid.innerHTML = '<div class="lk-stat"><b>Loading GOchain…</b></div>';
  const fresh = gcFresh; gcFresh = false;                    // first render since the tab opened → GOchain default pose
  loadGochain().then((m) => { if (cat !== 'gochain') return; if (grid.firstChild !== m.panel) { grid.innerHTML = ''; grid.append(m.panel); } m.openPanel({ fresh: !!fresh, boot: fresh === 'boot' }); })
    .catch((e) => { console.error('[aoa] GOchain panel failed', e); grid.innerHTML = '<div class="lk-stat"><b>GOchain failed to load. Check your connection.</b></div>'; });
}
// SKIN tab hype: locked "coming soon" mystery skins (decorative only; tapping never changes the skin)
const SOON = ['Classified', 'Signal detected', 'Encrypted', 'Drop pending'];
const LOCK = '<svg class="lk-lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="16" r="1.2" fill="currentColor"/></svg>';
const SOON_POSES = ['Classified move', 'Signal detected', 'Encrypted', 'Drop pending'];
const MYSTERY_FROM = ['flex', 'cheer', 'hype', 'power'];   // real poses rendered as blacked-out, blurred silhouettes
function soonCard(teaser, kind = 'skin', i = 0) {
  const art = h('div', { class: 'lk-art' + (kind === 'skin' ? ' skin' : ' lk-mysterypose'), html: (kind === 'skin' ? MARK('lk-skinhead lk-mystery') : icon('poses', 'lk-fallback')) + LOCK });
  if (kind === 'pose') { const ids = A().catalog().poses.map((p) => p.id), pid = ids.find((x) => x.includes(MYSTERY_FROM[i])) || ids[(ids.length - 1 - i + ids.length) % ids.length];
    poseThumbURL(pid).then((u) => { if (u) { art.querySelector('.lk-fallback')?.remove(); art.prepend(h('img', { src: u, alt: '', class: 'lk-mystery' })); } }); }
  return h('button', { class: `lk-card t-legendary lk-soon${kind === 'pose' ? ' lk-soonpose' : ''}`, title: 'Coming soon', onclick: () => A().toast('Coming soon. Stay tuned 👽') },
    art,
    h('div', { class: 'lk-cname' }, '???'), h('div', { class: 'lk-csub' }, teaser),
    h('div', { class: 'lk-tier lk-ribbon' }, kind === 'pose' ? 'LEGENDARY · COMING SOON' : 'COMING SOON'));
}
let gcWas = false, gcFresh = false, gcBoot = true;
function render() {
  const a = A(), s = a.state; if (!s.meta) return;
  if (s.ready) setPfp(pfp, a.pfpKey()); pname.textContent = s.coll === 'botb' ? `BOTB #${s.id}` : s.coll === 'bayc' ? `BAYC #${s.id}` : `AOA #${s.id}`;
  const tagt = player.querySelector('.lk-tagt'); if (tagt) tagt.textContent = s.coll === 'botb' ? 'PLAYER · BOTB · BEARS ON THE BLOCK' : s.coll === 'bayc' ? `PLAYER · ${(a.baycFren(s.id)?.name || 'BAYC').toUpperCase()} · BAYC FREN` : 'PLAYER · ALIEN ON APE';
  psub.textContent = s.coll === 'botb' ? [a.trait('fur') && (a.trait('fur') + ' fur'), a.trait('clothes')].filter(Boolean).join(' · ')
    : s.coll === 'bayc' ? [a.trait('fur') && `${a.trait('fur')} fur`, a.trait('clothes')].filter(Boolean).join(' · ')
    : [a.trait('skin') && `${a.trait('skin')} skin`, a.trait('bling') && a.trait('bling') !== 'Naked' && a.trait('bling')].filter(Boolean).join(' · ') || '1/1';
  if (document.activeElement !== idIn) idIn.value = s.id;
  syncCollUI();   // [2026-12-18] collection pill follows the loaded token
  status.innerHTML = `<b>LOADOUT</b><span>${poseLabel()}</span><span>${envLabel()}</span><span>${s.coll === 'bayc' || s.coll === 'botb' ? a.tokenLabel() : fileName(s.body?.file)}</span>`;
  const gcNow = open && cat === 'gochain'; if (gcNow && !gcWas) gcFresh = gcBoot ? 'boot' : 'open'; gcWas = gcNow; gcBoot = false;   // GOchain tab opened (not every re-render); 'boot' = open at page load (?cat=gochain)
  rail.innerHTML = '';
  for (const [k, label] of RAIL) rail.append(h('button', { class: 'lk-rb' + (k === cat && open ? ' on' : ''), onclick: () => { if (cat === k && open && !peek) open = false; else { if (k !== cat && k !== 'export') A().tabSwitch?.();   /* [2026-10-31] tab switch = clean restart (nuke / Mudwater cleared, everything from frame 0); Export keeps the scene so it can be saved */ cat = k; open = true; peek = false; } render(); frame(); }, html: `${icon(k)}<span>${label}</span>` }));
  spinBtn.classList.toggle('on', spin);
  if (open) renderGrid();
  renderWallet();
}
let last = performance.now();
(function turn(t) { if (spin) A().setYaw(A().state.yaw + (t - last) * 0.03); last = t; requestAnimationFrame(turn); })(last);

on('loadstart', () => { setPfp(pfp, null); if (infoImg) setPfp(infoImg, null); chooserClose(); });                       // never show the previous token's PFP
on('tokenmeta', (e) => { const k = e.detail.pfp ?? e.detail.id; setPfp(pfp, k); if (infoImg?.isConnected) setPfp(infoImg, k); });   // models are downloading now
if (A().state.meta && A().state.id != null) setPfp(pfp, A().pfpKey());   // first token: its GLBs are already in flight
await whenReady();
A().attach(stage, insets); A().setPedestal(true, isMobile() ? 1.35 : 1);
on('update', render); on('token', render);
addEventListener('resize', frame);
render(); frame();
// [2026-10-31] deep link to an Alien Frens card: ?fren=<card id>, e.g. ?cat=frens&fren=mudwater. Opens the FRENS tab and starts
// that fren's emote directly once the first token is shown. Same lock rule as tapping the card: while the wallet is being
// checked it waits; if the card stays locked the holders dialog opens, and the emote starts as soon as the wallet unlocks it.
{ const fid = A().params.get('fren'), it = fid && items('frens').find((x) => x.id === fid);
  if (it) {
    if (cat !== 'frens' || !open) { cat = 'frens'; open = true; peek = false; render(); frame(); }
    let started = false;
    const reveal = () => { const el = [...grid.children].find((c) => !c.classList.contains('lk-clone') && c.textContent.includes(it.label)); if (!el) return;
      if (grid.classList.contains('g-row')) centreOn(el, false); else el.scrollIntoView({ block: 'nearest' }); };   // phone dial: centre the real (middle-copy) card
    for (const ms of [0, 700, 2500]) setTimeout(reveal, ms);   // bring the card into view in the strip / grid (again after late re-renders)
    const locked = () => !it.free && (it.gate ? !W().gateOk(it.gate) : W().isLocked(it.tier));
    const start = async () => { if (started) return; started = true; if (A().state[A().catalog().frens.find((f) => f.id === fid)?.companion] !== fid) await it.act(); render(); requestAnimationFrame(reveal); };
    const settle = () => { const st = W().status(); if (st.checking) return; if (!locked()) { start(); return true; } return false; };
    if (!settle()) {
      addEventListener('aoa:wallet', function wl() { if (settle()) removeEventListener('aoa:wallet', wl); });
      const ask = () => { if (!started && !W().status().checking && locked()) holdersModal(it.gate ? `gate:${it.gate}` : 'frens'); };
      if (W().status().address) setTimeout(ask, 6000); else ask();
    }
  }
}
if (A().params.get('ar') === '1' && AR_DEVICE) arIntro();
