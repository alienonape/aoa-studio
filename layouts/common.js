import { PREVIEW_OPEN } from '../js/preview_env.js?v=bk202612180906';   // [2026-12-04] previews: everything unlocked; production: gates as always
import { GATES, rankMin } from '../js/config.js?v=bk202612180906';
// Shared helpers for the AoA Studio Game Locker UI. Talks to the viewer only through window.aoa.
export const A = () => window.aoa;
export const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};
export const css = (href) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); return new Promise((r) => { l.onload = r; l.onerror = r; }); };
export const fonts = (families) => css(`https://fonts.googleapis.com/css2?family=${families}&display=swap`);
export const whenReady = () => new Promise((r) => { const t = () => (window.aoa?.state?.ready ? r() : setTimeout(t, 120)); t(); });
export const on = (type, fn) => addEventListener('aoa:' + type, fn);
export const fileName = (f) => (f || '').replace(/\.glb$/i, '');
// [2026-10-24] phone layout = narrow OR any portrait viewport (Fold unfolded upright, portrait tablets): bottom sheet + one-row card dial
export const PHONE_UI_Q = '(max-width: 760px), (orientation: portrait), (pointer:coarse) and (max-aspect-ratio:6/5)';
export const isMobile = () => matchMedia(PHONE_UI_Q).matches;

// simple alien-head mark (drawn for these mockups; not an official logo)
export const ALIEN = (cls = '') => `<svg class="alien ${cls}" viewBox="0 0 64 64" aria-hidden="true"><path class="ah" d="M32 3C16 3 6 14 6 28c0 15 14 29 26 33 12-4 26-18 26-33C58 14 48 3 32 3z"/><ellipse class="ae" cx="21" cy="31" rx="9" ry="5" transform="rotate(28 21 31)"/><ellipse class="ae" cx="43" cy="31" rx="9" ry="5" transform="rotate(-28 43 31)"/><path class="am" d="M27 48q5 3 10 0"/></svg>`;
const P = {
  info: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M5.5 17c.8-2 2-3 3.5-3s2.7 1 3.5 3M14 10h5M14 13h4"/>',
  poses: '<circle cx="12" cy="4.5" r="2"/><path d="M12 7v6M7 9l5 1 5-3M12 13l-3 7M12 13l3 7"/>',
  emotes: '<circle cx="13" cy="4" r="2"/><path d="M12.5 7l-1 6M12.5 8l4.5-3.5 1-2.5M12.5 8.5L8 10l-2-2M11.5 13l3 3-1 5M11.5 13l-3.5 3.5-3 .5"/>',   // [2026-10-25] EMOTES: dancing figure (was a music note)
  scenes: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="16" cy="8.5" r="1.6"/>',
  skin: '<path d="M12 3c-5 0-8 3.5-8 8 0 5 4.5 9.5 8 10 3.5-.5 8-5 8-10 0-4.5-3-8-8-8z"/><path d="M8 11l3 1.5M16 11l-3 1.5"/>',
  chain: '<path d="M9 15l6-6"/><path d="M10.5 6.5l1.4-1.4a4 4 0 0 1 5.7 5.7l-1.4 1.4M13.5 17.5l-1.4 1.4a4 4 0 0 1-5.7-5.7l1.4-1.4"/>',
  eyes: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  headwear: '<path d="M4 15c0-5 3.6-9 8-9s8 4 8 9"/><path d="M2 15h20M17 15c1 2 3 3 5 3"/>',
  parts: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  export: '<path d="M12 3v12m0 0l-5-5m5 5l5-5M4 19h16"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  rec: '<circle cx="12" cy="12" r="7" fill="currentColor"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>',
  prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>',
  play: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>', pause: '<path d="M7 4h4v16H7zM13 4h4v16h-4z" fill="currentColor"/>',
  restart: '<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/>', link: '<path d="M10 14l4-4M8 12l-2 2a3.5 3.5 0 0 0 5 5l2-2M16 12l2-2a3.5 3.5 0 0 0-5-5l-2 2"/>',
  spin: '<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12l5 5L20 7"/>',
  // Alien Frens: [2026-10-31] option D 'Buddies': alien figure with an arm around a round-headed fren (24x24, currentColor, stroke-width 2 from icon())
  frens: '<path d="M7 2.3c-2.1 0-3.4 1.3-3.4 3.1 0 2 1.9 3.5 3.4 3.8 1.5-.3 3.4-1.8 3.4-3.8 0-1.8-1.3-3.1-3.4-3.1z"/><circle cx="17" cy="5.2" r="2.3"/><path d="M7 9.2v6.3M7 15.5l-2.2 5.5M7 15.5l2 5.5M17 7.5v8M17 15.5l-2 5.5M17 15.5l2.2 5.5"/><path d="M7 11c3-1.6 8.5-1.8 12.5-.4M7 11.5l-3.2 3M17 12l3 2.6"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',   // [2026-10-31] full-screen stage
  gochain: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M8 6h8M8 17h8"/><circle cx="12" cy="11.5" r="3"/>',
  card: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M8 6h8M8 17h8"/><circle cx="12" cy="11.5" r="3"/>',
  ar: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M12 7.5l4 2.2v4.6l-4 2.2-4-2.2V9.7z"/><path d="M8 9.7l4 2.2 4-2.2M12 11.9v4.6"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
};
export const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;

// colours for wardrobe swatches / icons (art direction only)
export const TINT = {
  'teal.glb': ['#1fd1b0', '#0b6f66'], 'galaxyandeyes.glb': ['#7b4dff', '#120a3a', 'galaxy'], 'lavaandeyes.glb': ['#ff6a1a', '#2a0800', 'lava'],
  'GOchain.glb': ['#ffe9a8', '#d4a017'], 'Rose gold.glb': ['#f6c1a8', '#b76e5a'], 'white gold.glb': ['#ffffff', '#b9c3cf'], 'Black diamond.glb': ['#5b5f6b', '#0e0f13'], 'Gold.glb': ['#ffe066', '#c58a00'],
  'blue bandana.glb': ['#3b6cff', '#0a2a9a'], 'red bandana.glb': ['#ff3b3b', '#8a0b0b'], 'orange bandana.glb': ['#ff9a2e', '#b34d00'], 'pink bandana.glb': ['#ff7ad1', '#b0237a'], 'buckle hat.glb': ['#d9c49a', '#5d4a2a'],
  'normal.glb': ['#e8e8e8', '#202020'], 'red laser.glb': ['#ff2a2a', '#5a0000'], 'gold glow.glb': ['#ffd84a', '#7a5300'], 'laser aqua.glb': ['#2ff3ff', '#00525a'], 'green beam.glb': ['#39ff14', '#0c4a00'],
};
// decorative "rarity" tiers for the item frames: NOT real rarity data
// [2026-10-27] CHAIN tiers follow the real metadata rarity of the 'bling' trait (3333 AoA tokens; 1707 'Naked'), only
// Epic / Legendary (user): < 10 % of supply = Legendary, the rest Epic. FOR REVIEW: Rose gold / white gold / Gold were
// 'rare' (decorative regex), Black diamond was 'epic'. Epic + Legendary are holder-locked (HOLDER.lockedTiers), so without an override all
// five chains would be holder items (see CHAIN_FREE below). GOchain is not a metadata trait and stays Legendary. Exact file names only (the
// /gold/ and /diamond/ regexes below also match eyes such as 'gold glow.glb').
const CHAIN_TIER = {
  'Rose gold.glb': 'epic',          // 739 / 3333 = 22.2 %
  'white gold.glb': 'epic',         // 515 / 3333 = 15.5 %
  'Black diamond.glb': 'legendary', // 220 / 3333 = 6.6 %  (was epic)
  'Gold.glb': 'legendary',          // 152 / 3333 = 4.6 %  (metadata value 'Gold ', trailing space)
  'GOchain.glb': 'legendary',       // not in the metadata: unchanged
};
// [2026-10-27] user: GOchain + the two Epic chains (Rose gold, white gold) are OPEN to everyone (per-item free flag;
// the global tier→lock rule is unchanged, so every other Epic item stays holder-locked). Black diamond + Gold
// (Legendary) stay holders-only.
const CHAIN_FREE = new Set(['GOchain.glb', 'Rose gold.glb', 'white gold.glb']);
export const TIER = (file) => {
  if (!file || file === 'original') return 'owned';
  if (CHAIN_TIER[file]) return CHAIN_TIER[file];
  if (/teal|galaxy|lava|GOchain/i.test(file)) return 'legendary';
  if (/diamond|laser|beam|glow|buckle/i.test(file)) return 'epic';
  if (/gold/i.test(file)) return 'rare';
  return 'common';
};

// [2026-11-01] owner: these Frens cards show just 'Alien Frens' (no '· <collection>' after it; the red tag already names it).
// Cosmo Supernova Cheer ('· MCV') goes through the same line and is intentionally NOT in the list (not requested).
const FRENS_PLAIN_SUB = new Set(['mudwater', 'nana', 'mutant']);
const gateSub = (g) => GATES[g]?.lockSub || (GATES[g]?.rank ? `${GATES[g].rank} only · ${rankMin(GATES[g].rank)}+ AoA` : GATES[g]?.short);
// one source of truth for what each category offers (labels, current state, actions)
export function items(cat) {
  const a = A(), s = a.state, C = a.catalog();
  const slotItems = (slot) => {
    const def = C.slots[slot], orig = s.original[slot], cur = s.choice[slot], out = [];
    // [2026-11-23] BAYC frens can wear the alien wardrobe (fits: main.js fitBaycBoundPart). [2026-12-04] Previews: every item free;
    // production: same holder tiers as aliens (CHAIN_FREE chains open to everyone).
    // [2026-12-18] BOTB bears keep their own baked traits: AoA / BAYC wearables are not fitted to the bear rig, so the slot
    // shows only the bear's Original (nothing to pick that could break the model).
    if (s.coll === 'botb') return [{ id: 'original', label: 'Original', sub: slot === 'skin' ? 'BOTB bear' : 'none · BOTB keeps its own traits', file: s.original[slot], tier: 'owned', on: true, act: () => {} }];
    if (s.coll === 'bayc') {
      if (def.removable) out.push({ id: 'none', label: 'None', file: null, on: cur === 'none', act: () => a.setSlot(slot, 'none') });
      out.push({ id: 'original', label: 'Original', sub: slot === 'skin' ? 'BAYC fren' : (orig ? fileName(orig) : 'none'), file: orig, tier: 'owned', on: cur === 'original', act: () => a.setSlot(slot, 'original') });
      for (const o of def.options) if (o.file !== orig) out.push({ id: o.file, label: o.label, file: o.file, tier: TIER(o.file), ...(PREVIEW_OPEN || CHAIN_FREE.has(o.file) ? { free: true } : {}), on: cur === o.file, act: () => a.setSlot(slot, o.file),
        sub: slot === 'skin' && C.skinEyes[o.file] ? `eyes → ${C.skinEyes[o.file] === 'none' ? 'none' : fileName(C.skinEyes[o.file])}` : null });
      return out;
    }
    if (def.removable) out.push({ id: 'none', label: 'None', file: null, on: cur === 'none', act: () => a.setSlot(slot, 'none') });
    out.push({ id: 'original', label: 'Original', sub: orig ? fileName(orig) : 'none', file: orig, tier: 'owned', on: cur === 'original', act: () => a.setSlot(slot, 'original') });
    // [2026-12-04] previews (PREVIEW_OPEN): every alien wardrobe item free; production: only CHAIN_FREE items are free (unchanged)
    for (const o of def.options) if (o.file !== orig) out.push({ id: o.file, label: o.label, file: o.file, tier: TIER(o.file), ...(PREVIEW_OPEN || CHAIN_FREE.has(o.file) ? { free: true } : {}), on: cur === o.file, act: () => a.setSlot(slot, o.file),
      sub: slot === 'skin' && C.skinEyes[o.file] ? `eyes → ${C.skinEyes[o.file] === 'none' ? 'none' : fileName(C.skinEyes[o.file])}` : null });
    return out;
  };
  switch (cat) {
    // [2026-11-13] owner: a BAYC fren performer gets EVERY pose + emote unlocked for anyone (no holder tier, gate or rank).
    // [2026-12-04] previews (PREVIEW_OPEN): every pose + emote free for aliens too; production aliens keep their gates (unchanged).
    case 'poses': if (s.coll === 'bayc' || s.coll === 'botb' || PREVIEW_OPEN) return C.poses.map((p) => ({ id: p.id, label: p.name, ...(p.tier ? { tier: p.tier } : {}), free: true, on: s.pose === p.id, act: () => a.setPose(p.id) }));
      return C.poses.map((p) => ({ id: p.id, label: p.name, ...(p.tier ? { tier: p.tier } : {}), ...(p.gate ? { gate: p.gate, sub: gateSub(p.gate) } : {}), on: s.pose === p.id, act: () => a.setPose(p.id) }));
    // Alien Frens: companion cards (moved here from Poses). Each toggles its companion beside the alien (the alien keeps
    // its own pose); tap again to dismiss. Chesp = Epic holders gate (unchanged); Cosmo / Nana / Lil Mutant = their own `gate` (MCV / Prime8s / Lil Mutants holders).
    case 'frens': return C.frens.flatMap((p) => {
      // [2026-12-04] BAKC dog: the card summons a dog (holders: their own first; previews / keymaster: any, showcase #652) and
      // dismisses it; while a dog is out a 'Change Dog' card opens the picker (number box, random, the wallet's own dogs).
      if (p.companion === 'bakc') {
        const n = s.bakc, on = n != null, base = { tier: p.tier, gate: p.gate, free: p.free, img: p.img };
        const main = { id: p.id, label: on ? `BAKC #${n}` : p.name, sub: 'Alien Frens · BAKC', on, ...base, act: () => (on ? a.setBakc(null) : a.summonBakc()) };
        // [2026-12-18] the separate 'Change Dog' card is replaced by the # number box right on the BAKC card (layouts/a.js bakcChip)
        return [main];
      }
      const cur = s[p.companion] ?? null, set = { chesp: a.setChesp, cosmo: a.setCosmo, nana: a.setNana, mutant: a.setMutant, voids: a.setVoids, mudwater: a.setMudwater }[p.companion];
      return { id: p.id, label: p.name, tier: p.tier, gate: p.gate, free: PREVIEW_OPEN || p.free, collab: p.collab, img: p.img, sub: FRENS_PLAIN_SUB.has(p.id) ? 'Alien Frens' : p.gate ? `Alien Frens · ${GATES[p.gate]?.short || ''}` : p.collab ? `Alien Frens · ${p.collab}` : 'Alien Frens', on: cur === p.id,
        // [2026-10-31] clean restart: re-tapping the Voids nuke / Mudwater replays it from frame 0 (companions keep tap = add / remove)
        act: async () => { if (cur === p.id && (p.companion === 'voids' || p.companion === 'mudwater')) { await set(null); return set(p.id); } return set(cur === p.id ? null : p.id); } };
    });
    // [2026-10-25] EMOTES (was DANCES): every animated item. Same gate sub-line as Poses for gated emotes (Fusion Dance)
    case 'emotes': if (s.coll === 'bayc' || s.coll === 'botb' || PREVIEW_OPEN) return C.emotes.map((d) => ({ id: d.id, label: d.name, free: true, ...(d.tier ? { tier: d.tier } : {}), on: s.pose === d.id, act: () => a.setPose(d.id) }));
      return C.emotes.map((d) => ({ id: d.id, label: d.name, free: d.free, ...(d.tier ? { tier: d.tier } : {}), ...(d.gate ? { gate: d.gate, sub: gateSub(d.gate) } : {}), on: s.pose === d.id, act: () => a.setPose(d.id) }));
    // AR "Your Room" is a place like the scenes: the alien appears in the user's room (phone) / QR hand-off (desktop)
    case 'scenes': return [{ id: 'ar', label: 'Your Room', sub: 'AR · camera', swatch: 'linear-gradient(135deg,#00605D,#0B1F1E 70%)', tier: 'common', free: true, on: !!a.ar?.active, act: () => window.__aoaOpenAR?.() },
      ...C.envs.map((e) => ({ id: e.id, label: e.name, sub: e.group, swatch: e.swatch, tier: e.tier, free: PREVIEW_OPEN || e.free, on: !a.ar?.active && s.env === e.id, act: async () => { if (a.ar?.active) await window.__aoaExitAR?.(); return a.setEnv(e.id); } }))];
    case 'skin': case 'chain': case 'headwear': case 'eyes': return slotItems(cat);
    case 'parts': {
      const entries = [['skin', s.body?.file], ...[...s.parts].map(([k, p]) => [k, p.file])];
      return entries.filter(([, f]) => f).map(([slot, f]) => ({ id: slot, label: C.slots[slot].label, sub: fileName(f), on: !s.hidden.has(slot), act: () => a.toggleHidden(slot) }));
    }
    case 'export': if (a.ar?.active) return [
      { id: 'arphoto', label: 'AR Photo', sub: 'camera + alien', act: () => a.exportPNG() },
      { id: 'arvideo', label: 'AR Video', sub: 'countdown · 5s / 10s', act: () => window.__aoaRecord?.() },
      { id: 'link', label: 'Copy link', act: () => a.copyLink() },
    ];
    return [
      { id: 'png', label: 'PNG 2×', act: () => a.exportPNG() },
      { id: 'tpng', label: 'Transparent PNG', act: () => a.exportPNG({ transparent: true }) },
      { id: 'sq', label: 'Square 1080', act: () => a.exportPNG({ square: true }) },
      { id: 'tsq', label: 'Transparent square', act: () => a.exportPNG({ square: true, transparent: true }) },
      { id: 'pfp', label: '3D PFP', act: () => a.exportPFP() },
      { id: 'video', label: 'Video loop', act: () => a.exportVideo() },
      { id: 'link', label: 'Copy link', act: () => a.copyLink() },
    ];
  }
  return [];
}
export const CATS = [
  ['poses', 'Poses'], ['emotes', 'Emotes'], ['frens', 'Frens'], ['scenes', 'Scenes'], ['skin', 'Skin'], ['chain', 'Chain'], ['eyes', 'Eyes'], ['headwear', 'Head'], ['export', 'Export'],   // [2026-10-24] Parts tab removed (items('parts') kept for links/tools)
];
export const poseLabel = () => { const a = A(), C = a.catalog(); return [...C.poses, ...C.emotes].find((p) => p.id === a.state.pose)?.name || a.state.pose; };
export const envLabel = () => A().catalog().envs.find((e) => e.id === A().state.env)?.name || '';
export const traitList = () => A().traits().filter((t) => t.type !== 'Trait Count');
export const traitCount = () => A().traits().find((t) => t.type === 'Trait Count')?.value;

// pose thumbnails (real renders of the current token), cached per token+skin. Rendered one per frame, only once the
// token is ready, so a token switch never waits on ~15 synchronous thumbnail renders (was seconds on phones).
const thumbCache = new Map(), thumbQueue = [];
let thumbBusy = false;
const thumbKey = (id) => { const s = A().state; return `${s.id}|${s.body?.file}|${[...s.parts].map(([k, p]) => p.file).join(',')}|${id}`; };
function pumpThumbs() {
  if (thumbBusy || !thumbQueue.length) return;
  thumbBusy = true;
  requestAnimationFrame(() => setTimeout(async () => {
    const job = thumbQueue.shift();
    try {
      if (!A().state.ready) { thumbQueue.unshift(job); thumbBusy = false; setTimeout(pumpThumbs, 200); return; }
      const key = thumbKey(job.id);
      if (thumbCache.has(key)) job.resolve(await thumbCache.get(key));
      else { const p = A().poseThumb(job.id, 180, 230).then((b) => (b ? URL.createObjectURL(b) : null)); thumbCache.set(key, p); job.resolve(await p); }
    } catch (e) { job.resolve(null); }
    thumbBusy = false; pumpThumbs();
  }, 0));
}
// [2026-10-24] perf: pre-rendered pose thumbnails ship as static webps (assets/thumbs/poses/, made by tools/mkthumbs.mjs from the
// local build), so phones no longer render ~15 thumbnails on the main canvas (long tasks, stick figures for 10-40 s, and the
// GM mug GLB download). They show a reference alien, not the visitor's own token. ?livethumbs=1 restores the live renders.
import { STATIC_POSE_THUMBS } from '../assets/thumbs/poses/index.js?v=bk202612180906';
const LIVE_THUMBS = new URLSearchParams(location.search).has('livethumbs');
export function poseThumbURL(id) {
  if (!LIVE_THUMBS && STATIC_POSE_THUMBS.includes(id)) return Promise.resolve(`assets/thumbs/poses/${id}.webp?v=bk202612180906`);
  const key = thumbKey(id);
  if (A().state.ready && thumbCache.has(key)) return thumbCache.get(key);
  return new Promise((resolve) => { thumbQueue.push({ id, resolve }); pumpThumbs(); });
}

// ───────── 2D PFP loader ─────────
// The 2D PFPs are 4000² webps (0.7–2.2 MB) on a slow, rate-limited IPFS gateway. Rules: never show another token's
// image (clear immediately on switch → shimmer placeholder), apply a result only if the element still wants that token,
// retry with back-off forever while the token is current, and never leave the box blank
// (shimmer while loading, mascot placeholder between retries). Same URL + CORS mode as the viewer's background
// sampler, so the browser shares one download.
const pfpLoads = new Map();   // id → Promise<url>
// Pinata is the only public gateway that currently serves these (w3s.link / dweb.link / ipfs.io answer 429 without
// CORS headers, which only adds console errors), so there is one source; resilience comes from retries.
function pfpCandidates(id) { return [A().pfpUrl(id)].filter(Boolean); }   // id = alien number or 'bayc:<n>' (BAYC fren, local PFP)
function pfpTry(url, ms) {
  return new Promise((res, rej) => {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    const t = setTimeout(() => { im.onload = im.onerror = null; rej(new Error('timeout')); }, ms);
    im.onload = () => { clearTimeout(t); im.naturalWidth ? res(url) : rej(new Error('empty')); };
    im.onerror = () => { clearTimeout(t); rej(new Error('error')); };
    im.src = url;
  });
}
export function loadPfp(id, attempt = 0) {
  if (pfpLoads.has(id)) return pfpLoads.get(id);
  const urls = pfpCandidates(id).map((u, i) => (attempt && i === 0 ? `${u}?retry=${attempt}` : u));
  const p = new Promise((res, rej) => {
    let left = urls.length, done = false;
    urls.forEach((u, i) => setTimeout(() => { if (done) { left--; return; }
      pfpTry(u, 60000).then((url) => { if (!done) { done = true; res(url); } }, () => { if (--left === 0 && !done) rej(new Error('pfp failed')); }); }, i * 9000));
  });
  pfpLoads.set(id, p); p.catch(() => pfpLoads.delete(id));
  return p;
}
export function setPfp(img, id) {
  const key = id == null ? '' : String(id);
  if (img.dataset.pfp === key && img.dataset.pfpState !== 'fail') return;          // already showing / loading this token
  img.dataset.pfp = key; img.dataset.pfpState = 'wait';
  img.removeAttribute('src'); img.removeAttribute('srcset');                         // drop the previous token's pixels now
  img.classList.add('pfp-wait'); img.classList.remove('pfp-fail');
  if (!key) return;
  img.crossOrigin = 'anonymous'; img.decoding = 'async';
  const still = () => img.dataset.pfp === key;
  (async () => {
    for (let attempt = 0; still(); attempt++) {
      try {
        const url = await loadPfp(/^\d+$/.test(key) ? +key : key, attempt);
        if (!still()) return;
        img.src = url;
        await img.decode().catch(() => {});
        if (!still()) return;
        if (!img.naturalWidth) throw new Error('decode failed');
        img.dataset.pfpState = 'ok'; img.classList.remove('pfp-wait', 'pfp-fail'); return;
      } catch (e) {
        if (!still()) return;
        console.warn(`[aoa] PFP #${key} failed (attempt ${attempt + 1}), retrying`, e?.message || e);
        pfpLoads.delete(+key); img.removeAttribute('src'); img.classList.add('pfp-fail');
        await new Promise((r) => setTimeout(r, Math.min(30000, 3000 * 2 ** attempt)));
        if (still()) img.classList.remove('pfp-fail');
      }
    }
  })();
}

// ── free-space placement for transient overlays (record countdown, REC pill, AR coach / loading pill) on phones,
// tablets and in AR: find the spot nearest a preferred centre where a w×h box overlaps no visible UI control
export const UI_OBSTACLES = ['#lk .lk-player', '#lk .lk-wallet', '#lk .lk-spin', '#lk .lk-arbtn', '#lk .lk-links', '#lk .lk-rail', '#lk .lk-locker', '#lk .lk-actions',
  '#lk .lk-status', '#lk .lk-wmpill', '#byBar', '#arHud .ar-col', '#arHud .ar-coach span', '#arLoad', '#rec', '#lkCount'];
export function shown(e) {
  if (!e || !e.getClientRects().length) return false;
  if (e.checkVisibility) return e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false; }
  return true;
}
export function obstacleRects(exclude = []) {
  const out = [];
  for (const sel of UI_OBSTACLES) for (const e of document.querySelectorAll(sel)) {
    if (exclude.some((x) => x && (x === e || x.contains(e) || e.contains(x))) || !shown(e)) continue;
    const r = e.getBoundingClientRect(); if (r.width > 1 && r.height > 1) out.push(r);
  }
  return out;
}
export function freeSpot(w, h, obs, { cx = innerWidth / 2, cy = innerHeight / 2, pad = 6, step = 6 } = {}) {
  const W = innerWidth, H = innerHeight; let best = null, bd = Infinity;
  for (let y = pad; y + h <= H - pad; y += step) for (let x = pad; x + w <= W - pad; x += step) {
    let hit = false;
    for (const r of obs) if (x < r.right + pad && x + w > r.left - pad && y < r.bottom + pad && y + h > r.top - pad) { hit = true; break; }
    if (hit) continue;
    const d = (x + w / 2 - cx) ** 2 + (y + h / 2 - cy) ** 2; if (d < bd) { bd = d; best = { x, y }; }
  }
  return best;
}
