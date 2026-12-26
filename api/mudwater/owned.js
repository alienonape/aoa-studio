// GET /api/mudwater/owned?owner=<base58>  ->  { owner, count, assets:[{id,name,uri}] }   Mudwater Cards (Metaplex Core
// collection) assets owned by a wallet: Solana getProgramAccounts on the FIXED Core program with owner (@1) + collection (@34)
// filters. Only metadata URIs on https://assets.mudwater.bayc.com/ are passed back. Read-only, no API key.
import { handler, sendJson, rpc, SOL_RPCS, CORE, MW_COLLECTION, HttpError } from '../_lib.js';
export default handler(async (q, res) => {
  const owner = String(q.get('owner') || '');
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(owner)) throw new HttpError(400, 'not a Solana address');
  const accts = await rpc(SOL_RPCS, 'getProgramAccounts', [CORE, { encoding: 'base64', filters: [{ memcmp: { offset: 1, bytes: owner } }, { memcmp: { offset: 34, bytes: MW_COLLECTION } }] }], { limit: 24 << 20, timeout: 20000 });
  const out = [];
  for (const a of accts) {
    const d = Buffer.from(a.account.data[0], 'base64');
    if (d.length < 74 || d[0] !== 1 || d[33] !== 2) continue;                     // Key::AssetV1, UpdateAuthority::Collection
    let o = 66, n = d.readUInt32LE(o); const name = d.subarray(o + 4, o + 4 + n).toString('utf8'); o += 4 + n;
    n = d.readUInt32LE(o); const uri = d.subarray(o + 4, o + 4 + n).toString('utf8');
    if (!uri.startsWith('https://assets.mudwater.bayc.com/')) continue;
    out.push({ id: a.pubkey, name, uri });
  }
  out.sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0));
  sendJson(res, 200, { owner, count: out.length, assets: out }, 'public, max-age=30, s-maxage=60');
});
