// GET /api/courtyard/owned?owner=0x<40 hex>  ->  { owner, count, tokenIds[≤24] }   (read-only eth_call on the FIXED
// Courtyard contract: balanceOf + tokenOfOwnerByIndex, via public Polygon RPCs with timeouts and fallbacks)
import { handler, sendJson, rpc, POLY_RPCS, CY_CONTRACT, HttpError } from '../_lib.js';
const pad = (h) => h.toLowerCase().replace(/^0x/, '').padStart(64, '0');
const call = (data) => rpc(POLY_RPCS, 'eth_call', [{ to: CY_CONTRACT, data }, 'latest'], { limit: 1 << 16, timeout: 8000 });
export default handler(async (q, res) => {
  const owner = String(q.get('owner') || '').toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(owner)) throw new HttpError(400, 'not a 0x address');
  const count = parseInt(await call('0x70a08231' + pad(owner)), 16) || 0, n = Math.min(count, 24), ids = new Array(n);
  let i = 0; await Promise.all(Array.from({ length: Math.min(4, n) }, async () => { while (i < n) { const k = i++; ids[k] = '0x' + pad(await call('0x2f745c59' + pad(owner) + pad(k.toString(16)))); } }));
  sendJson(res, 200, { owner, count, tokenIds: ids }, 'public, max-age=30, s-maxage=60');
});
