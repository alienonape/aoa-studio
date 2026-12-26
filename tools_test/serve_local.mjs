// Local static server for browser tests (localhost is on the Reown allowlist). Mirrors vercel.json: cleanUrls + the
// read-only /s3/* proxy to the public asset bucket (GET only, same as any page visit). Usage: PORT=3027 node tools_test/serve_local.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), PORT = +process.env.PORT || 3027;
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.hdr': 'image/vnd.radiance', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  if (u.pathname.startsWith('/s3/')) {
    try { const r = await fetch('https://alienonape.s3.us-east-2.amazonaws.com/' + u.pathname.slice(4) + u.search); res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'application/octet-stream' }); return res.end(Buffer.from(await r.arrayBuffer())); }
    catch { res.writeHead(502); return res.end(); }
  }
  let f = path.join(ROOT, decodeURIComponent(u.pathname)); if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  for (const c of [f, f + '.html', path.join(f, 'index.html')]) { try { if (fs.statSync(c).isFile()) { res.writeHead(200, { 'content-type': T[path.extname(c)] || 'application/octet-stream', 'cache-control': 'no-cache' }); return fs.createReadStream(c).pipe(res); } } catch {} }
  res.writeHead(404); res.end('not found');
}).listen(PORT, () => console.log('serving', ROOT, 'on http://localhost:' + PORT));
