// GET /bakc-cdn/<Mml/<id>.mml | Glb/bakc+….glb>  (vercel.json rewrite → /api/bakc-cdn?p=…)   [2026-12-04] PREVIEW / LOCAL ONLY.
// The private AoA BAKC CDN only answers alienonape.com pages, so this project's protected Vercel previews load BAKC dogs through
// this same-origin pass-through. It never runs in production (alienonape.com loads the CDN directly, js/bakc.js), only accepts
// the two fixed path shapes, only same-origin browser requests, GET/HEAD, and streams the file back with a size cap.
const CDN = 'https://d33mphn1t8yixd.cloudfront.net/';
const PATH = /^(Mml\/\d{1,4}\.mml|Glb\/bakc(\+[A-Za-z0-9'().%-]+)+\.glb)$/;
const LIMIT = 24 << 20;
export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const no = (code, msg) => { res.statusCode = code; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(msg); };
  if (process.env.VERCEL_ENV === 'production') return no(404, 'not found');
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); return no(405, 'GET only'); }
  const site = String(req.headers['sec-fetch-site'] || '');
  if (site !== 'same-origin') return no(403, 'same-origin only');
  // raw query value ('+' in trait file names must stay '+': URLSearchParams would turn it into a space)
  const raw = (String(req.url).split('?')[1] || '').split('&').find((x) => x.startsWith('p=')) || '';
  let p = ''; try { p = decodeURIComponent(raw.slice(2)); } catch { return no(400, 'bad path'); }
  if (!PATH.test(p) || p.includes('..')) return no(400, 'bad path');
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000);
  try {
    const get = () => fetch(CDN + p, { signal: ac.signal, redirect: 'error', headers: { Referer: 'https://www.alienonape.com/', Origin: 'https://www.alienonape.com' } });
    let r; try { r = await get(); } catch (e) { if (e.name === 'AbortError') throw e; r = null; }
    if (!r || r.status >= 500) r = await get();   // one retry on a network error / CDN 5xx
    if (!r.ok) return no(r.status === 403 || r.status === 404 ? 404 : 502, 'upstream ' + r.status);
    const len = +r.headers.get('content-length') || 0; if (len > LIMIT) return no(502, 'too large');
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > LIMIT) return no(502, 'too large');
    res.statusCode = 200;
    res.setHeader('Content-Type', p.endsWith('.glb') ? 'model/gltf-binary' : 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('Content-Length', buf.length);
    res.end(req.method === 'HEAD' ? undefined : buf);
  } catch (e) { no(e.name === 'AbortError' ? 504 : 502, 'upstream error'); }
  finally { clearTimeout(t); }
}
