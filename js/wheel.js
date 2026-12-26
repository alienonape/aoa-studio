// ── EMOTE WHEEL (Studio + Armory) ────────────────────────────────────────────────────────────────────────────────
// 8 slots on a radial wheel. Hold the wheel button (or B on a keyboard), slide toward a slot, release = play it.
// A short tap (or B released without a direction) keeps the wheel open: tap a slot to play, tap outside to close.
// EDIT: tap a slot, pick any emote from the Emotes catalog. Slots persist in localStorage ('aoa:wheel:v1').
// Locks are the layout's own rule (layouts/a.js card()): !free && !on && (gate ? !gateOk(gate) : isLocked(tier)), with the
// Emotes default tier 'epic' (wallet.isLocked → epic/legendary need an AoA holder).
const KEY = 'aoa:wheel:v1';
export const WHEEL_DEFAULT = ['instant-transmission', 'ki-charge', 'dance-hype', 'dance-floss', 'dance-shrug', 'dance-dab', 'gm-sip', 'dance-victory'];
const SHORT = { 'instant-transmission': 'Instant Trans.', 'ki-charge': 'Ki-Charge', 'yuga-idle': 'OS' };
const ICO = {
  emote: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1.9 2 5.1 2 7 0"/><circle cx="9" cy="10" r=".6" fill="currentColor"/><circle cx="15" cy="10" r=".6" fill="currentColor"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 10V8a5 5 0 0 1 10 0v2h1.2c.4 0 .8.4.8.8v9.4c0 .4-.4.8-.8.8H5.8c-.4 0-.8-.4-.8-.8v-9.4c0-.4.4-.8.8-.8H7zm2 0h6V8a3 3 0 0 0-6 0v2z"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
export { ICO as WHEEL_ICONS };
const h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); } for (const c of kids) e.append(c); return e; };

export function createWheel(A) {
  const W = () => A.wallet;
  let slots = load();
  function load() { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (Array.isArray(s) && s.length === 8) return s; } catch (e) {} return WHEEL_DEFAULT.slice(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(slots)); } catch (e) {} }
  const items = () => { const c = A.catalog().emotes; return new Map(c.map((it) => [it.id, it])); };
  const isLocked = (it) => !it || (!it.free && !it.on && (it.gate ? !W().gateOk(it.gate) : W().isLocked(it.tier || 'epic')));

  if (!document.querySelector('link[data-aoa-wheel]')) { const v = document.querySelector('meta[name="aoa-build"]')?.content || 'dev'; document.head.append(h('link', { rel: 'stylesheet', href: `css/wheel.css?v=${v}`, 'data-aoa-wheel': '1' })); }
  const root = h('div', { id: 'aoaWheel', class: 'aw', 'aria-hidden': 'true' });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '-100 -100 200 200'); svg.classList.add('aw-svg');
  const center = h('div', { class: 'aw-center' }, h('b', {}, 'EMOTES'), h('span', {}, 'SLIDE + RELEASE'));
  const editBtn = h('button', { class: 'aw-edit', type: 'button', title: 'Edit wheel', html: ICO.edit + '<span>EDIT</span>' });
  const labels = h('div', { class: 'aw-labels' });
  const picker = h('div', { class: 'aw-picker hidden' });
  const ring = h('div', { class: 'aw-ring' }, svg, labels, center, editBtn);
  root.append(ring, picker);
  document.body.appendChild(root);
  const wedges = [], labs = [];
  const P = (r, a) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
  for (let i = 0; i < 8; i++) {
    const a0 = (i - 0.5) * Math.PI / 4 + 0.025, a1 = (i + 0.5) * Math.PI / 4 - 0.025, R = 97, r = 44;
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', `M ${P(r, a0)} L ${P(R, a0)} A ${R} ${R} 0 0 1 ${P(R, a1)} L ${P(r, a1)} A ${r} ${r} 0 0 0 ${P(r, a0)} Z`);
    p.dataset.i = i; svg.appendChild(p); wedges.push(p);
    const a = i * Math.PI / 4, l = h('div', { class: 'aw-lab' }); l.style.left = (50 + 35.5 * Math.sin(a)) + '%'; l.style.top = (50 - 35.5 * Math.cos(a)) + '%';
    labels.appendChild(l); labs.push(l);
  }
  let open = false, sel = -1, origin = null, acc = null, sticky = false, editing = false, mode = 'studio';
  const S = { onPlay: null, onOpen: null, onClose: null };
  function paint() {
    const m = items();
    for (let i = 0; i < 8; i++) {
      const it = m.get(slots[i]), lk = isLocked(it);
      labs[i].innerHTML = `${lk ? `<i class="aw-lk">${ICO.lock}</i>` : ''}<b>${(it ? SHORT[it.id] || it.name : '—').replace(/</g, '&lt;')}</b>`;
      labs[i].classList.toggle('locked', lk); wedges[i].classList.toggle('locked', lk);
      wedges[i].classList.toggle('on', i === sel); labs[i].classList.toggle('on', i === sel);
    }
    const it = sel >= 0 ? m.get(slots[sel]) : null;
    center.innerHTML = editing ? '<b>EDIT</b><span>TAP A SLOT</span>' : it ? `<b>${(SHORT[it.id] || it.name).replace(/</g, '&lt;')}</b><span>${isLocked(it) ? 'HOLDERS ONLY' : sticky ? 'TAP TO PLAY' : 'RELEASE TO PLAY'}</span>` : `<b>EMOTES</b><span>${sticky ? 'TAP A SLOT' : 'SLIDE + RELEASE'}</span>`;
    editBtn.classList.toggle('on', editing);
  }
  function show(m = 'studio') {
    mode = m; slots = load(); open = true; sel = -1; sticky = false; editing = false; picker.classList.add('hidden');
    root.classList.add('show'); root.classList.toggle('armory', m === 'armory'); root.setAttribute('aria-hidden', 'false'); paint();
    A.armory?.sfx?.play('assets/sfx/ar_ui_open.mp3', { gain: 0.35 }); S.onOpen?.();
  }
  function hide() { if (!open) return; open = false; origin = null; acc = null; root.classList.remove('show'); root.setAttribute('aria-hidden', 'true'); picker.classList.add('hidden'); S.onClose?.(); }
  function pickDir(dx, dy) {
    const d = Math.hypot(dx, dy); if (d < 26) { sel = -1; paint(); return; }
    let a = Math.atan2(dx, -dy); if (a < 0) a += Math.PI * 2;
    const i = Math.round(a / (Math.PI / 4)) % 8; if (i !== sel) { sel = i; paint(); A.armory?.sfx?.play('assets/sfx/ar_ui_open.mp3', { gain: 0.12 }); }
  }
  function play(i) {
    const id = slots[i], it = items().get(id);
    if (!it) { A.toast('Empty slot · tap EDIT'); return; }
    if (isLocked(it)) { A.toast('🔒 Holders only · connect wallet'); return hide(); }
    hide(); A.armory?.sfx?.play('assets/sfx/ar_ui_pick.mp3', { gain: 0.4 });
    if (S.onPlay) S.onPlay(id); else A.setPose(id);
  }
  // hold-slide API (button press / B key): begin at a screen point, move, end
  function begin(x, y, m) { show(m); origin = { x, y }; acc = { x: 0, y: 0 }; }
  function move(x, y) { if (!open || !origin || sticky) return; pickDir(x - origin.x, y - origin.y); }
  function moveDelta(dx, dy) { if (!open || !acc || sticky) return; acc.x += dx; acc.y += dy; const d = Math.hypot(acc.x, acc.y); if (d > 120) { acc.x *= 120 / d; acc.y *= 120 / d; } pickDir(acc.x, acc.y); }
  function end() { if (!open || sticky) return; if (sel >= 0) play(sel); else { sticky = true; origin = null; paint(); } }
  // sticky mode: tap slots directly
  svg.addEventListener('pointerdown', (e) => { const p = e.target.closest('path'); if (!p || !sticky && origin) return; e.preventDefault(); e.stopPropagation();
    const i = +p.dataset.i; if (editing) return openPicker(i); sel = i; paint(); play(i); });
  root.addEventListener('pointerdown', (e) => { if (sticky && e.target === root) { e.preventDefault(); hide(); } });
  editBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); sticky = true; origin = null; editing = !editing; sel = -1; picker.classList.add('hidden'); paint(); });
  function openPicker(i) {
    const m = items(); picker.innerHTML = '';
    picker.append(h('div', { class: 'aw-ph' }, h('b', {}, `SLOT ${i + 1}`), h('button', { type: 'button', class: 'aw-x', html: ICO.close, onpointerdown: (e) => { e.preventDefault(); e.stopPropagation(); picker.classList.add('hidden'); } })));
    const list = h('div', { class: 'aw-list' });
    for (const it of m.values()) {
      const lk = isLocked(it);
      list.append(h('button', { type: 'button', class: `aw-opt${slots[i] === it.id ? ' on' : ''}${lk ? ' locked' : ''}`, html: `${lk ? `<i class="aw-lk">${ICO.lock}</i>` : ''}<span>${it.name.replace(/</g, '&lt;')}</span>`,
        onpointerdown: (e) => { e.preventDefault(); e.stopPropagation(); slots[i] = it.id; save(); picker.classList.add('hidden'); A.armory?.preload?.(it.id); paint(); } }));
    }
    picker.append(list); picker.classList.remove('hidden');
  }
  // keyboard: hold B (Studio: cursor direction from the screen centre; Armory feeds pointer-lock deltas via moveDelta)
  let bDown = false;
  addEventListener('keydown', (e) => {
    if (e.repeat || e.target.closest?.('input,textarea,select') || (e.key !== 'b' && e.key !== 'B')) return;
    if (S.blocked?.()) return;
    bDown = true; if (open) return hide();
    begin(innerWidth / 2, innerHeight / 2, mode === 'armory' && document.documentElement.classList.contains('aoa-armory') ? 'armory' : document.documentElement.classList.contains('aoa-armory') ? 'armory' : 'studio');
  });
  addEventListener('keyup', (e) => { if ((e.key === 'b' || e.key === 'B') && bDown) { bDown = false; end(); } });
  addEventListener('pointermove', (e) => { if (open && origin && e.pointerType === 'mouse' && !document.pointerLockElement) move(e.clientX, e.clientY); });
  // a hold button: press = open at the press point, slide, release
  function bindButton(btn, m) {
    let pid = null;
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (S.blocked?.()) return; if (open) { hide(); return; } pid = e.pointerId; try { btn.setPointerCapture(pid); } catch (er) {} begin(e.clientX, e.clientY, m); });
    btn.addEventListener('pointermove', (e) => { if (e.pointerId === pid) move(e.clientX, e.clientY); });
    const up = (e) => { if (e.pointerId !== pid) return; pid = null; end(); };
    btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
  }
  addEventListener('aoa:wallet', () => open && paint());
  Object.defineProperties(S, { open: { get: () => open }, slots: { get: () => slots.slice() } });   // getters must not go through Object.assign (it would copy a frozen value)
  return Object.assign(S, { el: root, setSlots(s) { slots = s.slice(0, 8); save(); paint(); }, show, hide, begin, move, moveDelta, end, play, bindButton, isLocked, items, preloadDefaults() { for (const id of slots) A.armory?.preload?.(id); } });
}
