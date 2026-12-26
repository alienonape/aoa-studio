// Shared helpers for the GOchain READ-ONLY functions (Vercel Node runtime). Not a function itself (leading underscore).
// Every endpoint: GET only, strict input validation, FIXED upstream hosts (never a URL from the client except the
// static.courtyard.io image path, which is regex-allowlisted), per-request timeouts and response size caps. Nothing is stored.
export const CY_CONTRACT = '0x251BE3A17Af4892035C37ebf5890F4a4D889dcAD';                 // Courtyard (Polygon)
export const POLY_RPCS = ['https://polygon-bor-rpc.publicnode.com', 'https://1rpc.io/matic', 'https://polygon.drpc.org'];
export const MW_COLLECTION = '2Qa62ZQoytj3TL4BtRpj8Eujta3zpG93gqXtBg7C5g3p';            // Mudwater Cards (Metaplex Core)
export const CORE = 'CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d';
export const SOL_RPCS = ['https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'];
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

export class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

// fetch with a hard timeout and a byte cap (the body is read incrementally and aborted past `limit`)
export async function fetchCapped(url, { method = 'GET', body, ctype, limit = 4 << 20, timeout = 12000, accept = '*/*' } = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetch(url, { method, body, signal: ac.signal, redirect: 'error', headers: { 'User-Agent': UA, Accept: accept, ...(ctype ? { 'Content-Type': ctype } : {}) } });
    if (!r.ok) throw new HttpError(502, `upstream HTTP ${r.status}`);
    const len = +r.headers.get('content-length') || 0; if (len > limit) throw new HttpError(502, 'upstream too large');
    const rd = r.body.getReader(), chunks = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > limit) { ac.abort(); throw new HttpError(502, 'upstream too large'); } chunks.push(value); }
    return { status: r.status, ctype: r.headers.get('content-type') || '', buf: Buffer.concat(chunks.map((c) => Buffer.from(c))) };
  } catch (e) { if (e.name === 'AbortError') throw new HttpError(504, 'upstream timeout'); throw e; }
  finally { clearTimeout(t); }
}
export async function rpc(urls, method, params, opt = {}) {
  let last;
  for (const url of urls) {
    try {
      const { buf } = await fetchCapped(url, { method: 'POST', ctype: 'application/json', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), accept: 'application/json', ...opt });
      const j = JSON.parse(buf.toString('utf8'));
      if (j.result !== undefined && j.result !== null) return j.result;
      last = new HttpError(502, 'rpc: ' + (j.error?.message || 'no result'));
    } catch (e) { last = e; }
  }
  throw last;
}
export function handler(fn) {
  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); return sendJson(res, 405, { error: 'GET only' }); }
    const q = new URL(req.url, 'http://x').searchParams;
    try { await fn(q, res); }
    catch (e) { const code = e instanceof HttpError ? e.code : 502; console.warn('[gochain api]', req.url.split('?')[0], e.message); sendJson(res, code, { error: String(e.message || e).slice(0, 200) }); }
  };
}
export function sendJson(res, code, obj, cache = 'no-store') {
  const b = Buffer.from(JSON.stringify(obj));
  res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', cache); res.setHeader('Content-Length', b.length); res.end(b);
}
