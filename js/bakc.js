// [2026-12-04] BAKC dogs as Alien Frens: where a dog's files come from + which dogs a wallet holds. Read-only, no signatures.
//  - Files: the per-token MML (Mml/<id>.mml) lists the fur GLB (<m-character src>) and its trait GLBs (<m-model src class>), all
//    on the private AoA BAKC CDN, which only answers alienonape.com. On alienonape.com the browser loads them directly; on this
//    project's protected Vercel previews + localhost they go through the same-origin /bakc-cdn/* function (api/bakc-cdn.js,
//    preview-only, it refuses to run in production).
//  - Holder dogs: Ethereum original = ERC721Enumerable (balanceOf + tokenOfOwnerByIndex). ApeChain shadow = not enumerable,
//    so ownerOf(0..9999) is read in JSON-RPC batches until the shadow balance is found. Results are cached per address.
import { BAKC, GATES } from './config.js?v=bk202612180906';

const DIRECT = typeof location !== 'undefined' && /^(www\.)?alienonape\.com$/.test(location.hostname);
const CDN_PATH = /^(Mml\/\d{1,4}\.mml|Glb\/bakc(\+[A-Za-z0-9'().%-]+)+\.glb)$/;
export const isBakcId = (n) => Number.isInteger(n) && n >= 0 && n < BAKC.supply;
export const bakcUrl = (path) => { if (!CDN_PATH.test(path)) throw new Error('bad BAKC path'); return DIRECT ? `${BAKC.cdn}/${path}` : `./bakc-cdn/${path}`; };

// one dog's parts from its MML: { id, name, fur, parts: [{ cls, url }] }. Only GLBs on the BAKC CDN's Glb/ folder are accepted.
const mmlCache = new Map();
export function bakcMml(id) {
  if (!isBakcId(id)) return Promise.reject(new Error('BAKC ids are 0–9999'));
  if (!mmlCache.has(id)) mmlCache.set(id, (async () => {
    const r = await fetch(bakcUrl(`Mml/${id}.mml`));
    if (r.status === 404 || r.status === 403) { const e = new Error(`BAKC #${id} has no 3D dog`); e.missing = true; throw e; }
    if (!r.ok) throw new Error(`BAKC #${id}: HTTP ${r.status}`);
    const t = await r.text(), pre = `${BAKC.cdn}/Glb/`;
    const src = (s) => { if (!s.startsWith(pre)) throw new Error('unexpected MML source'); return bakcUrl('Glb/' + s.slice(pre.length)); };
    const ch = t.match(/<m-character\b[^>]*\bsrc="([^"]+)"[^>]*>/); if (!ch) throw new Error(`BAKC #${id}: no fur in MML`);
    const name = (ch[0].match(/\bname="([^"]*)"/) || [])[1] || `Bored Ape Kennel Club #${id}`;
    const parts = [...t.matchAll(/<m-model\b([^>]*)>/g)].map((m) => ({ url: src((m[1].match(/\bsrc="([^"]+)"/) || [])[1] || ''), cls: (m[1].match(/\bclass="([^"]*)"/) || [])[1] || '' }));
    return { id, name, fur: src(ch[1]), parts };
  })().catch((e) => { mmlCache.delete(id); throw e; }));
  return mmlCache.get(id);
}

// ── holder dogs ──
const C = GATES.bakc.contracts, ETH = C.find((c) => c.chainId === 1), APE = C.find((c) => c.chainId === 33139);
const pad = (x) => x.toString(16).padStart(64, '0');
async function rpcBatch(rpc, calls, timeout = 15000) {
  const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeout) : undefined;
  const r = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(calls), signal });
  if (!r.ok) throw new Error(`RPC ${r.status}`);
  const j = await r.json(); if (!Array.isArray(j)) throw new Error('RPC batch error');
  return j;
}
const call = (id, to, data) => ({ jsonrpc: '2.0', id, method: 'eth_call', params: [{ to, data }, 'latest'] });
async function balance(c, owner) { const [x] = await rpcBatch(c.rpc, [call(0, c.contract, '0x70a08231' + owner)]); if (x.error) throw new Error(x.error.message); return Number(BigInt(x.result && x.result !== '0x' ? x.result : '0x0')); }
async function ethDogs(owner) {
  const n = Math.min(await balance(ETH, owner), BAKC.supply), ids = [];
  for (let s = 0; s < n; s += 100) {
    const calls = []; for (let i = s; i < Math.min(n, s + 100); i++) calls.push(call(i, ETH.contract, '0x2f745c59' + owner + pad(i)));
    for (const x of await rpcBatch(ETH.rpc, calls)) { if (x.error || !x.result || x.result === '0x') throw new Error(x.error?.message || 'RPC error'); ids.push(Number(BigInt(x.result))); }
  }
  return ids;
}
async function apeDogs(owner) {
  const n = await balance(APE, owner), ids = []; if (!n) return ids;
  const want = owner.slice(-40), B = 500;
  for (let s = 0; s < BAKC.supply && ids.length < n; s += B * 4) {
    await Promise.all([0, 1, 2, 3].map(async (k) => { const a = s + k * B; if (a >= BAKC.supply) return;
      const calls = []; for (let i = a; i < Math.min(BAKC.supply, a + B); i++) calls.push(call(i, APE.contract, '0x6352211e' + pad(i)));
      for (const x of await rpcBatch(APE.rpc, calls)) if (x.result && x.result.length >= 66 && x.result.slice(-40).toLowerCase() === want) ids.push(x.id); }));
  }
  return ids;
}
const ownCache = new Map();
// sorted unique token ids the address holds on Ethereum or ApeChain (a chain whose read fails contributes nothing)
export function bakcOwned(address) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address || '')) return Promise.resolve([]);
  const a = address.toLowerCase(), owner = a.slice(2).padStart(64, '0');
  if (!ownCache.has(a)) ownCache.set(a, Promise.all([
    ethDogs(owner).catch((e) => { console.warn('[aoa] BAKC Ethereum dogs read failed', e); return []; }),
    apeDogs(owner).catch((e) => { console.warn('[aoa] BAKC ApeChain dogs read failed', e); return []; }),
  ]).then(([e, p]) => { const ids = [...new Set([...e, ...p])].sort((x, y) => x - y); if (!ids.length) ownCache.delete(a); return ids; }));
  return ownCache.get(a);
}
