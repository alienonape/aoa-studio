// GET /api/courtyard/meta?id=0x<64 hex>  ->  { source, meta }   Courtyard token metadata (read-only).
// Tries api.courtyard.io; if that refuses (it answers 403 to some servers) falls back to the token's public page
// courtyard.io/asset/<id> (og:title / og:image) and derives grader, grade, cert and the slab photo from it.
import { handler, sendJson, fetchCapped, CY_CONTRACT, HttpError } from '../_lib.js';
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
export default handler(async (q, res) => {
  const tid = String(q.get('id') || '').toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(tid)) throw new HttpError(400, 'id must be 0x + 64 hex');
  let apiErr;
  try {
    const { buf } = await fetchCapped(`https://api.courtyard.io/index/token/polygon/${CY_CONTRACT}/${tid}/metadata.json`, { limit: 1 << 20, timeout: 8000, accept: 'application/json' });
    return sendJson(res, 200, { source: 'api.courtyard.io', meta: JSON.parse(buf.toString('utf8')) }, 'public, max-age=3600, s-maxage=86400');
  } catch (e) { apiErr = e.message; }
  const { buf } = await fetchCapped(`https://courtyard.io/asset/${tid.slice(2)}`, { limit: 4 << 20, timeout: 12000, accept: 'text/html' });
  const s = buf.toString('utf8');
  const og = (p) => { const m = s.match(new RegExp(`<meta property="og:${p}" content="([^"]*)"`)); return m ? unesc(m[1]) : null; };
  const title = og('title'), image = og('image');
  if (!title || !image) throw new HttpError(502, 'asset page has no og:title/og:image');
  const meta = { name: title, image, attributes: [], item_info: { asset_pictures: [] } };
  const m = image.match(/\/graded-cards-renders\/([A-Za-z]+)%20([0-9A-Za-z-]+)\//);
  if (m) {
    meta.attributes.push({ trait_type: 'Grader', value: m[1] }, { trait_type: 'Serial', value: m[2] });
    meta.item_info.asset_pictures = [image.replace('/graded-cards-renders/', '/graded-cards-scans/').replace('/nft_image.jpg', '/slab_front.jpg')];
  }
  const g = title.match(/\b(PSA|CGC|BGS|SGC|TAG|Beckett|BVG|CSG)\s+([0-9]+(?:\.[0-9])?)\s*(.*)$/);
  if (g) meta.attributes.push({ trait_type: 'Grade', value: (g[2] + ' ' + g[3]).trim() });
  const head = g ? title.slice(0, g.index).trim() : title, parts = head.split(' - ');
  meta.attributes.push({ trait_type: 'Title/Subject', value: parts[0].trim() });
  if (parts.length > 1) meta.attributes.push({ trait_type: 'Set', value: parts.slice(1).join(' - ').trim() });
  sendJson(res, 200, { source: `courtyard.io asset page (api.courtyard.io: ${String(apiErr).slice(0, 60)})`, meta }, 'public, max-age=3600, s-maxage=86400');
});
