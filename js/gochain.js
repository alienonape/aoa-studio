// AoA Studio · GOchain tab: put a picture on the GOchain's card (ported from gochain_rig/test_site, approved 2026-10-21).
//  1 · samples (Original, Mascot badge, Courtyard, Mudwater; bundled, look-only QR)
//  2 · My cards: Courtyard (Polygon, full real slab photo) and Mudwater Cards (Solana, AoA slab + rarity label, real OpenSea QR)
//  3 · My AoA (by id, real OpenSea QR)   (sections 2 and 3 swapped 2026-10-22: My cards now comes before My AoA)
// READ-ONLY wallets: MetaMask / Phantom / WalletConnect (Reown AppKit) are only asked for the ADDRESS. No signatures, no
// transactions, no chain switching, nothing stored by this code.
// NO user uploads (user decision 2026-10-21, safety): pictures only come from the bundled samples, AoA token images and
// the wallet's own Courtyard / Mudwater cards, each from a fixed host. There is no file input or local-image path.
// Upstreams that block browsers go through this deploy's
// own allowlisted functions under /api/ (see api/). Talks to the studio only through window.aoa.gochain.
import { G, makeCardTexture, setCardMap } from './gochain/card.js?v=bk202612180906';
import { PFP_URL, META_URL } from './config.js?v=bk202612180906';
import { MW_POOL, MW_ART } from './gochain/mudwater_pool.js?v=bk202612180906';

const A = () => window.aoa;
const API = './api';                                                                  // Vercel functions (same origin)
const WC_PROJECT_ID = '8d346f9560d43fa1958f51dcc9bab5fa';                             // Reown project (allowlist: alienonape.com, www.alienonape.com)
const WC_BUNDLE = '../vendor/walletconnect/walletconnect.bundle.js?v=bk202612180906';      // Reown AppKit 1.8.24 core, loaded on first tap only
const AOA_CONTRACT = '0xf32af230cb32db30e81dcc8fc88b88dbe989cae6';                   // Alien on Ape, ApeChain (33139)
const OS_ITEM_AOA = (id) => `https://opensea.io/item/ape_chain/${AOA_CONTRACT}/${id}`;
const OS_ITEM_SOL = (assetId) => `https://opensea.io/item/solana/${assetId}`;
const MW_HOLO_SHARE = 0.5;
function mudwaterPick() {
  const holo = Math.random() < MW_HOLO_SHARE, set = MW_POOL.filter((r) => (r[6] === 'Foil') === holo), pool = set.length ? set : MW_POOL;
  const [ed, inst, asset, num, name, rarity, finish, art] = pool[Math.floor(Math.random() * pool.length)], url = MW_ART + art;
  return { id: 'mudwater', label: 'Mudwater', url, thumb: url, mw: { ed, finish },
    card: { title: `#${parseInt(num, 10)} - ${name}`, sub: 'MUDWATER', gradeTop: rarity, gradeBig: finish, serialText: `${ed}-${inst}`, serialSeed: 'mw' + asset, fit: 'contain' } };
}
const PICKS = [
  { id: 'original', label: 'Original', url: './assets/gochain/cards/original_thumb.jpg' },
  { id: 'badge', slab: 'AoA Mascot Badge', label: 'Mascot badge', url: './assets/gochain/cards/sample_aoa_mascot_badge_teal.png' },
  // Courtyard sample: a real Courtyard slab photo from the test wallet 0x96e4…5f5f (2024 Don!! Card, PSA 9, cert 144285809),
  // bundled from https://static.courtyard.io/graded-cards-scans/PSA%20144285809/slab_front.jpg. Rendered exactly like a
  // Courtyard 'My cards' card: no AoA slab or label, the photo fills the card (only backdrop / case plastic trimmed).
  { id: 'courtyard', label: 'Courtyard', url: './assets/gochain/cards/sample_courtyard_psa144285809_slab_front.jpg', thumb: './assets/gochain/cards/sample_courtyard_thumb.jpg',
    card: { title: '2024 Don!! Card', sub: 'COURTYARD', gradeTop: 'PSA MINT', gradeBig: '9', serialText: '144285809', serialSeed: 'cy0x4477d387c7ae2d2b921fa119c6a88745b9d5d6f1ff7a18ab686421747e7f65dc', fit: 'contain', fullsize: true, grader: 'PSA' } },
  // [2026-10-27] Mudwater sample (user): a RANDOM real Mudwater card on every page load, drawn from the collection metadata
  // (js/gochain/mudwater_pool.js, 240 editions). Holo (Finish 'Foil') cards are pushed: MW_HOLO_SHARE of picks are Foil
  // (their natural share of the 95,840 minted cards is ~10 %). Art loaded straight from assets.mudwater.bayc.com (CORS *),
  // like 'My cards'. The tile and the card it puts on the GOchain use the same pick. Rendered like a Mudwater 'My cards'
  // card (AoA slab, Layout 3 label) with the decorative look-only QR (no qrUrl), like every sample.
  mudwaterPick(),
];
const CY = { contract: '0x251be3a17af4892035c37ebf5890f4a4d889dcad', rpcs: ['https://polygon-bor-rpc.publicnode.com', 'https://1rpc.io/matic'] };
const MY_MAX = 24;

// ---------- DOM ----------
const ICON = {   // small inline marks (no requests); the MetaMask fox is the same drawing the Game Locker CONNECT button uses
  fox: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#E2761B" d="M21 2l-8 6 1.5-3.5zM3 2l8 6-1.4-3.6zM18 16l-2 3.3 4.5 1.2 1.3-4.4zM2.2 16.1l1.3 4.4 4.5-1.2L6 16zM7.8 10.5L6.5 12.4l4.4.2-.1-4.8zM16.2 10.5l-3-2.8-.1 4.9 4.4-.2zM8 19.3l2.7-1.3-2.3-1.8zM13.3 18l2.7 1.3-.4-3.1z"/><path fill="#F6851B" d="M7.8 10.5l3 .1.1 2zM16.2 10.5l-3 .1-.1 2zM10.9 12.6L8 19.3l2.7-1.3zM13.1 12.6l2.9 6.7-2.7-1.3z"/></svg>',
  phantom: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#AB9FF2" d="M12 3C7 3 3 7 3 12v7.2c0 .9 1 1.3 1.6.7l1.3-1.3c.4-.4 1-.4 1.4 0l1.3 1.3c.4.4 1 .4 1.4 0l1.3-1.3c.4-.4 1-.4 1.4 0l1.3 1.3c.4.4 1 .4 1.4 0l1.3-1.3c.4-.4 1-.4 1.4 0l1.3 1.3c.6.6 1.6.2 1.6-.7V12c0-5-4-9-9-9z"/><ellipse cx="9.3" cy="11" rx="1.3" ry="1.9" fill="#1a1238"/><ellipse cx="14.7" cy="11" rx="1.3" ry="1.9" fill="#1a1238"/></svg>',
  wc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#3B99FC" d="M6.1 8.6c3.3-3.2 8.6-3.2 11.8 0l.4.4c.2.2.2.4 0 .6l-1.4 1.3c-.1.1-.2.1-.3 0l-.5-.5c-2.3-2.2-6-2.2-8.3 0l-.6.5c-.1.1-.2.1-.3 0L5.5 9.6c-.2-.2-.2-.4 0-.6zm14.6 2.7 1.2 1.2c.2.2.2.4 0 .6l-5.5 5.4c-.2.2-.4.2-.6 0l-3.9-3.8h-.1l-3.9 3.8c-.2.2-.4.2-.6 0L1.9 13.1c-.2-.2-.2-.4 0-.6l1.2-1.2c.2-.2.4-.2.6 0l3.9 3.8h.1l3.9-3.8c.2-.2.4-.2.6 0l3.9 3.8h.1l3.9-3.8c.2-.2.4-.2.6 0z"/></svg>',
};
const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (html) e.innerHTML = html; return e; };
const panel = el('div', { class: 'gc', id: 'gcPanel' }, `
  <div class="gc-intro">Put a picture on the GOchain card. Only the card changes; your alien and the chain stay the same.</div>
  <div class="gc-row"><button class="gc-b" data-act="zoom">Zoom to card</button><button class="gc-b" data-act="reset">Reset view</button></div>
  <div class="gc-row"><button class="gc-b gc-p" data-act="puton">Put on (emote)</button><button class="gc-b" data-act="point">Point at chain</button></div>
  <div class="gc-status" id="gcStatus"></div>
  <h3>1 · Pick a picture</h3>
  <div class="gc-grid" id="gcPicks"></div>
  <h3>2 · My cards</h3>
  <div class="gc-sub">Your tokenized cards: Courtyard (Polygon) and Mudwater Cards (Solana). Read only: the wallet is asked for its address, never for a signature or a transaction, and nothing is stored.</div>
  <div class="gc-wallets">
    <button class="gc-w" id="gcEvm">${ICON.fox}<span><b>MetaMask</b><small>Courtyard · Polygon</small></span></button>
    <button class="gc-w" id="gcSol">${ICON.phantom}<span><b>Phantom</b><small>Mudwater · Solana</small></span></button>
    <button class="gc-w gc-wc" id="gcWc">${ICON.wc}<span><b>WalletConnect</b><small>any wallet · QR</small></span></button>
  </div>
  <div class="gc-row"><button class="gc-b" id="gcWcOff" hidden>Disconnect</button></div>
  <div class="gc-sub" id="gcWcInfo" hidden></div>
  <div class="gc-row"><input id="gcAddr" class="gc-in gc-addr" type="text" spellcheck="false" autocomplete="off" placeholder="or paste an address (0x… or Solana)"/><button class="gc-b" id="gcAddrB">Load</button></div>
  <div class="gc-msg" id="gcMcMsg"></div>
  <div class="gc-grid gc-my" id="gcMy"></div>
  <h3>3 · My AoA</h3>
  <div class="gc-row"><input id="gcTok" class="gc-in" type="number" min="1" max="3333" placeholder="1–3333" inputmode="numeric"/><button class="gc-b gc-p" id="gcTokB">Put on card</button></div>
  <div class="gc-sub">Uses the token's own image. The label QR opens the token on OpenSea.</div>
  <div class="gc-msg" id="gcMsg"></div>`);
const $ = (s) => panel.querySelector(s);
const msg = (t, cls = '') => { const m = $('#gcMsg'); m.textContent = t; m.className = 'gc-msg ' + cls; };
const mcMsg = (t, cls = '') => { const m = $('#gcMcMsg'); m.textContent = t; m.className = 'gc-msg ' + cls; };
G.onSwap = (label) => msg(`Card: ${label}`, 'ok');

// ---------- the card mesh (re-applied after token / skin switches, which rebuild the GOchain part) ----------
let current = { tex: null, label: 'Original' };
function syncMesh() {
  const gc = A().gochain; G.mesh = gc.mesh; G.origMap = gc.origMap; G.maxAniso = gc.maxAnisotropy;
  const b = gc.bind; $('#gcStatus').textContent = gc.worn ? 'GOchain worn ✓' : 'GOchain not worn';   // [audit] the bone-bind debug counts are now only in the console
  if (gc.worn && b && (b.chain.missing || b.card.missing)) console.warn('[aoa] GOchain bind: missing bones', b.chain.missing, b.card.missing);
}
function onCard() { syncMesh(); if (G.mesh && current.tex) { G.customTex = current.tex; G.mesh.material.map = current.tex; G.mesh.material.needsUpdate = true; } }
function apply(tex, label) { syncMesh(); if (!G.mesh) throw new Error('GOchain is not worn'); setCardMap(tex, label); current = { tex: tex === G.origMap ? null : tex, label }; }
const mark = (key) => panel.querySelectorAll('.gc-pick').forEach((e) => e.classList.toggle('on', e.dataset.id === key));
const loadImg = (src, cors = true) => new Promise((res, rej) => { const i = new Image(); if (cors) i.crossOrigin = 'anonymous'; i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => rej(new Error('image failed: ' + src)); i.src = src; });
async function ensureWorn() { if (!A().gochain.worn) { msg('Putting on the GOchain…'); await A().gochain.wear(); } syncMesh(); if (!G.mesh) throw new Error('GOchain did not load'); }

async function pick(id) {
  await A().cleanStart?.('gochain', id); queueMicrotask(() => A().restartAll?.());   // [2026-10-31] clean restart rule
  const p = PICKS.find((x) => x.id === id); mark(id);
  try { await ensureWorn();
    if (id === 'original') return apply(G.origMap, 'Original');
    apply(await makeCardTexture(await loadImg(p.url), p.card ? { ...p.card } : { title: p.slab, sub: 'Sample picture', serialSeed: p.id }), p.label);
  } catch (e) { msg(e.message, 'err'); }
}
async function myAoA() {
  const n = Math.floor(+$('#gcTok').value);
  if (!(n >= 1 && n <= 3333)) return msg('Enter a token number from 1 to 3333.', 'err');
  $('#gcTokB').disabled = true; msg(`Loading AoA #${n}…`);
  try {
    await ensureWorn();
    let img;
    try { img = await loadImg(PFP_URL(n)); }
    catch (e) { const meta = await (await fetch(META_URL(n))).json(); if (!/^https:\/\//.test(meta.image || '')) throw e; img = await loadImg(meta.image); }   // fallback: the token metadata's image
    apply(await makeCardTexture(img, { title: `Alien on Ape #${n}`, sub: 'ApeChain', serialSeed: 'aoa' + n, fit: 'contain', qrUrl: OS_ITEM_AOA(n) }), `AoA #${n}`); mark(null);
  } catch (e) { console.warn('[gochain]', e); msg(`Couldn't load the image for AoA #${n}. Try again.`, 'err'); }
  $('#gcTokB').disabled = false;
}
// ---------- 2 · My cards ----------
async function fetchT(url, opt = {}, ms = 10000) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { return await fetch(url, { ...opt, signal: c.signal }); } finally { clearTimeout(t); } }
async function polyCall(data) {
  let last; for (const url of CY.rpcs) {
    try { const r = await fetchT(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: CY.contract, data }, 'latest'] }) });
      const j = await r.json(); if (j.result) return j.result; last = new Error(j.error?.message || 'rpc error'); } catch (e) { last = e; } }
  throw last;
}
const pad32 = (h) => h.replace(/^0x/, '').toLowerCase().padStart(64, '0');
const attr = (meta, k) => (meta.attributes || []).find((a) => (a.trait_type || '').toLowerCase() === k.toLowerCase())?.value;
async function pool(items, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } })); return out; }
function courtyardLabel(meta, tid) {
  const grader = attr(meta, 'Grader'), grade = String(attr(meta, 'Grade') || ''), cert = attr(meta, 'Serial');
  const gm = grade.match(/^([0-9]+(?:\.[0-9])?)\s*(.*)$/);
  const subject = attr(meta, 'Title/Subject'), num = attr(meta, 'Card Number'), year = attr(meta, 'Year'), set = attr(meta, 'Set');
  const title = subject ? (num ? `${subject} #${num}` : subject) : (meta.name || 'Courtyard card').replace(/\s*\((PSA|CGC|BGS|SGC)[^)]*\)\s*$/, '');
  let setTxt = [year && !String(subject || '').includes(year) ? year : '', set].filter(Boolean).join(' ').replace(/\b(\S+)(\s+\1\b)+/gi, '$1').trim();
  if (setTxt.length > 34) setTxt = setTxt.slice(0, 33).replace(/[\s,:;-]+\S*$/, '') + '…';
  return { title, sub: ['COURTYARD', setTxt].filter(Boolean).join(' · '),
    gradeTop: gm ? [grader, gm[2]].filter(Boolean).join(' ') || 'GRADE' : (grade || undefined), gradeBig: gm ? gm[1] : undefined,
    serialText: cert ? String(cert) : undefined, serialSeed: 'cy' + tid, fit: 'contain', fullsize: true, grader };   // fullsize: real slab photo, no label
}
function mudwaterLabel(meta, asset) {
  const id = meta.identity || {}, num = id.printedNumber || attr(meta, 'Card Number');
  const title = num ? `#${parseInt(num, 10)} - ${meta.name}` : meta.name;
  const rarity = attr(meta, 'Rarity'), finish = attr(meta, 'Finish') || id.finish, set = attr(meta, 'Set');
  const serial = id.printedSerial || (id.onchainEditionId != null && id.instanceIndex != null ? `${id.onchainEditionId}-${id.instanceIndex}` : null);
  return { title, sub: ['MUDWATER', set].filter(Boolean).join(' · '),
    gradeTop: rarity ? String(rarity) : 'MUDWATER', gradeBig: rarity ? String(finish || '') : '',
    serialText: serial || undefined, serialSeed: 'mw' + asset.id, fit: 'contain', qrUrl: OS_ITEM_SOL(asset.id) };
}
let myCards = [];
function addThumb(card) {
  const d = el('div', { class: 'gc-pick mc', 'data-id': card.key, role: 'button', tabindex: '0' }, '<img loading="lazy" alt="" referrerpolicy="no-referrer"/><div class="cap"></div>'); d.style.order = card.order;
  const im = d.querySelector('img'); im.src = card.thumb; d.querySelector('.cap').textContent = card.caption;
  if (card.kind === 'courtyard') im.addEventListener('error', () => { if (!im.dataset.relay) { im.dataset.relay = 1; im.src = `${API}/courtyard/img?u=` + encodeURIComponent(card.thumb); } });
  d.addEventListener('click', () => pickMyCard(card)); $('#gcMy').appendChild(d); myCards.push(card);
}
async function courtyardIds(addr) {
  try { const r = await fetchT(`${API}/courtyard/owned?owner=` + addr, {}, 30000), j = await r.json(); if (r.ok && Array.isArray(j.tokenIds)) return { bal: j.count, tids: j.tokenIds }; console.warn('[gochain] courtyard api', j.error); }
  catch (e) { console.warn('[gochain] courtyard api failed, trying public RPCs directly', e.message); }
  const bal = parseInt(await polyCall('0x70a08231' + pad32(addr)), 16);
  const idx = Array.from({ length: Math.min(bal, MY_MAX) }, (_, i) => i);
  return { bal, tids: await pool(idx, 4, async (i) => '0x' + pad32(await polyCall('0x2f745c59' + pad32(addr) + pad32(i.toString(16))))) };
}
async function loadCourtyard(addr) {
  const { bal, tids } = await courtyardIds(addr);
  if (!bal) return 0;
  await pool(tids.slice(0, MY_MAX), 3, async (tid, order) => {
    try { const r = await fetchT(`${API}/courtyard/meta?id=` + tid, {}, 30000); const j = await r.json(); if (!r.ok) throw new Error(j.error);
      const meta = j.meta, label = courtyardLabel(meta, tid);
      addThumb({ order, key: 'cy:' + tid, kind: 'courtyard', tid, meta, label, thumb: meta.image, caption: label.title,
        picture: (meta.item_info?.asset_pictures || [])[0] || meta.image, fallback: meta.image });
    } catch (e) { console.warn('[gochain] courtyard token skipped', tid, e.message); }
  });
  return bal;
}
async function loadMudwater(addr) {
  const r = await fetchT(`${API}/mudwater/owned?owner=` + encodeURIComponent(addr), {}, 30000); const j = await r.json(); if (!r.ok) throw new Error(j.error);
  await pool(j.assets.slice(0, MY_MAX), 4, async (a, order) => {
    try { const meta = await (await fetchT(a.uri, {}, 15000)).json(), label = mudwaterLabel(meta, a);
      addThumb({ order, key: 'mw:' + a.id, kind: 'mudwater', asset: a, meta, label, thumb: meta.image, caption: label.title, picture: meta.image });
    } catch (e) { console.warn('[gochain] mudwater asset skipped', a.id, e.message); }
  });
  return j.count;
}
let loadSeq = 0;
async function loadMyCards(addr) {
  addr = (addr || '').trim(); $('#gcMy').innerHTML = ''; myCards = []; const seq = ++loadSeq;
  const evm = /^0x[0-9a-fA-F]{40}$/.test(addr), sol = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr);
  if (!evm && !sol) return mcMsg('That is not a 0x… (Polygon) or Solana address.', 'err');
  const what = evm ? 'Courtyard (Polygon)' : 'Mudwater Cards (Solana)'; mcMsg(`Reading ${what} cards for ${addr.slice(0, 6)}…${addr.slice(-4)}…`);
  try { const n = evm ? await loadCourtyard(addr) : await loadMudwater(addr); if (seq !== loadSeq) return; const shown = myCards.length;
    mcMsg(n ? `${what}: ${n} owned${n > shown ? `, showing the first ${shown}` : ''}. Tap one to put it on the card.` : `No ${what} cards in this wallet.`, n ? 'ok' : '');
  } catch (e) { if (seq === loadSeq) mcMsg(`Could not read ${what} cards: ${e.message}`, 'err'); }
}
async function pickMyCard(card) {
  await A().cleanStart?.('gochain', card.key); queueMicrotask(() => A().restartAll?.());   // [2026-10-31] clean restart rule
  mark(card.key); msg(`Loading ${card.caption}…`);
  try {
    await ensureWorn();
    let img;
    if (card.kind === 'courtyard') { try { img = await loadImg(`${API}/courtyard/img?u=` + encodeURIComponent(card.picture)); } catch { img = await loadImg(`${API}/courtyard/img?u=` + encodeURIComponent(card.fallback)); } }
    else if (/^https:\/\/assets\.mudwater\.bayc\.com\//.test(card.picture)) img = await loadImg(card.picture);
    else throw new Error('picture is not on the Mudwater host');
    apply(await makeCardTexture(img, card.label), `My card: ${card.caption}`);
  } catch (e) { msg(`Could not load that card's picture: ${e.message}`, 'err'); }
}
async function connectEvm() {
  const eth = window.ethereum; if (!eth) return mcMsg('No MetaMask found. Open this page in the MetaMask app browser, use WalletConnect, or paste an address below.', 'err');
  try { const [a] = await eth.request({ method: 'eth_requestAccounts' }); $('#gcAddr').value = a; loadMyCards(a); }   // address only
  catch (e) { mcMsg('Wallet connection was cancelled.', 'err'); }
}
async function connectSol() {
  const p = window.phantom?.solana || (window.solana?.isPhantom ? window.solana : null);
  if (!p) return mcMsg('No Phantom found. Open this page in the Phantom app browser, use WalletConnect, or paste an address below.', 'err');
  try { const r = await p.connect(); const a = r.publicKey.toString(); $('#gcAddr').value = a; loadMyCards(a); }      // connect only
  catch (e) { mcMsg('Wallet connection was cancelled.', 'err'); }
}

// ---------- WalletConnect (Reown AppKit, READ-ONLY, lazy) ----------
// Reown only serves origins on the project's allowlist (alienonape.com, www.alienonape.com; localhost for dev). Anywhere
// else (e.g. *.vercel.app previews) the relay / config calls are rejected: we then show a clear message instead.
const WC_ALLOWED = /^(www\.)?alienonape\.com$|^localhost$|^127\.0\.0\.1$/;
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
let wc = null, wcLoading = null, wcAddr = null;
const wcNotAllowedMsg = () => `WalletConnect only works on alienonape.com (this address, ${location.hostname}, is not on the WalletConnect allowlist). Use MetaMask / Phantom, or paste your address below.`;
function wcShow() {
  $('#gcWcOff').hidden = !wcAddr; const i = $('#gcWcInfo'); i.hidden = !wcAddr;
  i.textContent = wcAddr ? `Connected via WalletConnect: ${wcAddr.ns === 'solana' ? 'Solana' : 'Polygon'} ${short(wcAddr.a)}` : '';
}
async function wcInit() {
  const m = await import(WC_BUNDLE);
  return m.initWalletConnect({
    projectId: WC_PROJECT_ID,
    onAddress: (ns, a) => { wcAddr = { ns, a }; wcShow(); $('#gcAddr').value = a; loadMyCards(a); try { wc?.close(); } catch {} },
    onDisconnect: () => { if (!wcAddr) return; wcAddr = null; wcShow(); mcMsg('WalletConnect disconnected.'); },
    onProblem: (m) => { console.warn('[gochain] WalletConnect:', m); mcMsg(/origin|allow/i.test(m) ? wcNotAllowedMsg() : `WalletConnect: ${m}`, 'err'); },
  });
}
async function openWc() {
  const b = $('#gcWc'); b.disabled = true;
  if (!WC_ALLOWED.test(location.hostname)) mcMsg(`Heads-up: ${wcNotAllowedMsg()}`, 'err');
  else mcMsg('Opening WalletConnect…');
  try {
    wc ||= await (wcLoading ||= wcInit().catch((e) => { wcLoading = null; throw e; }));
    await wc.open();
    if (WC_ALLOWED.test(location.hostname)) mcMsg('Pick your wallet in the WalletConnect window (address only, no signature).');
  } catch (e) { console.warn('[gochain] WalletConnect failed', e); mcMsg(`WalletConnect could not start (${e.message || e}). Use MetaMask / Phantom, or paste your address below.`, 'err'); }
  b.disabled = false;
}
async function wcDisconnect() { wcAddr = null; wcShow(); $('#gcMy').innerHTML = ''; myCards = []; $('#gcAddr').value = ''; mcMsg('Disconnected.'); try { await wc?.disconnect(); } catch (e) { console.warn(e); } }

// ---------- wiring ----------
$('#gcPicks').innerHTML = PICKS.map((p) => `<div class="gc-pick${p.id === 'original' ? ' on' : ''}" data-id="${p.id}"${p.mw ? ` data-mw="${p.mw.ed}" title="${p.card.title} · ${p.card.gradeTop} ${p.card.gradeBig}"` : ''} role="button" tabindex="0"><img src="${p.thumb || p.url}" alt="${p.label}"${p.mw ? ' referrerpolicy="no-referrer"' : ''}/><div class="cap">${p.label}</div></div>`).join('');
panel.querySelectorAll('#gcPicks .gc-pick').forEach((e) => e.addEventListener('click', () => pick(e.dataset.id)));
$('#gcTokB').addEventListener('click', myAoA); $('#gcTok').addEventListener('keydown', (e) => { if (e.key === 'Enter') myAoA(); });
$('#gcEvm').addEventListener('click', connectEvm); $('#gcSol').addEventListener('click', connectSol);
$('#gcWc').addEventListener('click', openWc); $('#gcWcOff').addEventListener('click', wcDisconnect);
$('#gcAddrB').addEventListener('click', () => loadMyCards($('#gcAddr').value));
$('#gcAddr').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadMyCards($('#gcAddr').value); });
panel.addEventListener('click', (e) => { const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'zoom') { ensureWorn().then(() => A().gochain.zoomToCard()).catch((er) => msg(er.message, 'err')); } else if (a === 'reset') A().gochain.resetView();
  else if (a === 'puton') A().setPose('gc-puton');          // emote (loops): chain in the hands → put on → worn → reset → repeat
  else if (a === 'point') A().setPose('gc-point'); });
A().gochain.onCard = onCard;
addEventListener('aoa:gochain', syncMesh);

// called by the Game Locker on every render of the GOchain tab: wear the GOchain (free in this tab) and hand back the panel.
// `fresh` = the tab was just opened: switch to the animated both-hands "Point at Chain" pose (the GOchain tab's default;
// the site-wide default pose is unchanged). `boot` = the tab was already open at page load (?cat=gochain): an explicit
// ?pose= in the URL wins then.
export async function openPanel({ fresh = false, boot = false } = {}) {
  if (fresh) {
    const keep = boot && A().params?.get('pose');
    if (!keep && !['gc-point', 'gc-puton'].includes(A().state.pose)) A().setPose('gc-point');
  }
  if (!$('#gcTok').value && A().state.id) $('#gcTok').value = A().state.id;
  syncMesh();
  if (!A().gochain.worn && !wearing) {
    wearing = A().gochain.wear().catch((e) => msg(`GOchain failed to load: ${e.message || e}`, 'err')).finally(() => { wearing = null; syncMesh(); });
  }
  return wearing;
}
let wearing = null;
export { panel };
window.__gochain = { G, pick, myAoA, loadMyCards, pickMyCard, openWc, get myCards() { return myCards; }, get wc() { return wc; } };
