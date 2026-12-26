// GET /api/courtyard/img?u=<https://static.courtyard.io/graded-cards-(renders|scans)/...jpg>  ->  image bytes.
// Needed because static.courtyard.io sends no CORS header (WebGL textures need one). ONLY that host + path pattern;
// image content types only; 4 MB cap (Vercel's response limit is 4.5 MB; real files are ~0.1–0.5 MB). Not an open proxy.
import { handler, fetchCapped, HttpError } from '../_lib.js';
const OK = /^https:\/\/static\.courtyard\.io\/graded-cards-(renders|scans)\/[A-Za-z0-9%._/ -]+\.(jpg|jpeg|png|webp)$/;
export default handler(async (q, res) => {
  const u = String(q.get('u') || '');
  if (!OK.test(u) || u.includes('..')) throw new HttpError(400, 'only static.courtyard.io graded-cards images');
  const { ctype, buf } = await fetchCapped(u.replace(/ /g, '%20'), { limit: 4 << 20, timeout: 15000, accept: 'image/*' });
  if (!/^image\/(jpeg|png|webp)/.test(ctype)) throw new HttpError(502, 'not an image');
  res.statusCode = 200; res.setHeader('Content-Type', ctype.split(';')[0]); res.setHeader('Content-Length', buf.length);
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, immutable'); res.end(buf);
});
