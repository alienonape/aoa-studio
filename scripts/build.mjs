// Build AoA Studio for deploy: minify all client JS/CSS into dist/. No source maps.
// Sources stay in the repo; only the minified output is served (Vercel outputDirectory = dist).
import * as esbuild from 'esbuild';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const MAP_RE = /(?:\/\/[#@]\s*sourceMappingURL=|\/\*#\s*sourceMappingURL=).*$/gm;

async function walk(dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p));
    else out.push(p);
  }
  return out;
}

async function ensureDir(file) {
  await fs.mkdir(path.dirname(file), { recursive: true });
}

function stripMaps(code) {
  return String(code).replace(MAP_RE, '').replace(/\/\/[#@]\s*sourceMappingURL=\S+/g, '');
}

function looksMinifiedName(rel) {
  const b = path.basename(rel);
  if (b.includes('.min.') || b.endsWith('.bundle.js') || b.endsWith('.bundle.mjs')) return true;
  // 8th Wall XR engine, slam chunk, and media worker — compiled binaries, do not remangle
  if (rel.startsWith('vendor/8thwall/')) return true;
  // official Draco decoder / wasm wrapper — compiled binaries, do not remangle
  if (rel.includes('/libs/draco/')) return true;
  return false;
}

function shouldMinifyJs(rel) {
  if (rel === 'js/preview_env.js') return false;   // [2026-12-04] the preview switch stays un-minified (no constant folding; rewritten below)
  if (looksMinifiedName(rel)) return false;
  if (rel.startsWith('js/') || rel.startsWith('layouts/')) return true;
  if (rel.startsWith('assets/') && (rel.endsWith('.js') || rel.endsWith('.mjs'))) return true;
  if (rel.startsWith('vendor/three/examples/')) return true;
  if (rel.startsWith('vendor/mp4-muxer/')) return true;
  if (rel === 'vendor/qrcode/qrcode.js') return true;
  return false;
}

function shouldMinifyCss(rel) {
  return rel.endsWith('.css');
}

function skipVendorFile(rel) {
  const b = path.basename(rel);
  if (b === 'entry.src.js') return true;          // glyph source stub, unused at runtime
  if (b.endsWith('.md')) return true;
  return false;
}

async function minifyJs(code, rel) {
  const r = await esbuild.transform(code, {
    loader: 'js',
    minify: true,
    sourcemap: false,
    legalComments: 'none',
    target: 'es2022',
    // Do not set format — keep existing ESM / script shape. File-by-file, no bundle.
    sourcefile: rel,
  });
  const out = stripMaps(r.code);
  if (out.includes('sourceMappingURL')) throw new Error(`sourceMappingURL survived in ${rel}`);
  return out;
}

async function minifyCss(code, rel) {
  const r = await esbuild.transform(code, {
    loader: 'css',
    minify: true,
    sourcemap: false,
    legalComments: 'none',
    sourcefile: rel,
  });
  const out = stripMaps(r.code);
  if (out.includes('sourceMappingURL')) throw new Error(`sourceMappingURL survived in ${rel}`);
  return out;
}

async function replaceAsync(text, re, fn) {
  const parts = [];
  let last = 0;
  const matches = [...text.matchAll(re)];
  for (const m of matches) {
    parts.push(text.slice(last, m.index));
    parts.push(await fn(m));
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return parts.join('');
}

async function minifyHtml(code, rel) {
  let html = code;
  html = await replaceAsync(html, /<style(\s[^>]*)?>([\s\S]*?)<\/style>/gi, async (m) => {
    const attrs = m[1] || '', css = m[2];
    if (!css.trim()) return m[0];
    const out = await minifyCss(css, rel + '.inline.css');
    return `<style${attrs}>${out.trim()}</style>`;
  });
  html = await replaceAsync(html, /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi, async (m) => {
    const attrs = m[1] || '', body = m[2];
    if (/\btype\s*=\s*["']importmap["']/i.test(attrs)) return m[0];
    if (/\bsrc\s*=/i.test(attrs)) return m[0];
    if (!body.trim()) return m[0];
    const r = await esbuild.transform(body, {
      loader: 'js',
      minify: true,
      sourcemap: false,
      legalComments: 'none',
      target: 'es2018',
      sourcefile: rel + '.inline.js',
    });
    const out = stripMaps(r.code);
    if (out.includes('sourceMappingURL')) throw new Error(`sourceMappingURL survived in ${rel} inline script`);
    return `<script${attrs}>${out}</script>`;
  });
  return html;
}

async function copyDir(srcRel, { filter } = {}) {
  const src = path.join(ROOT, srcRel);
  const files = await walk(src);
  for (const f of files) {
    const rel = path.relative(ROOT, f);
    if (filter && !filter(rel)) continue;
    const dest = path.join(DIST, rel);
    await ensureDir(dest);
    await fs.copyFile(f, dest);
  }
}

const sizes = [];
function record(rel, before, after, action) {
  sizes.push({ rel, before, after, action });
}

async function writeOut(rel, before, after, action) {
  const dest = path.join(DIST, rel);
  await ensureDir(dest);
  await fs.writeFile(dest, after);
  record(rel, before, typeof after === 'string' ? Buffer.byteLength(after) : after.length, action);
}

async function main() {
  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(DIST, { recursive: true });

  // Static assets (GLBs, images, audio, etc.) — copy as-is
  await copyDir('assets');

  // Vendor: copy runtime files (skip unused source stubs / markdown)
  await copyDir('vendor', { filter: (rel) => !skipVendorFile(rel) });

  // Root HTML + CSS
  for (const rel of ['index.html', 'login.html', 'style.css']) {
    const code = await fs.readFile(path.join(ROOT, rel), 'utf8');
    if (rel.endsWith('.html')) await writeOut(rel, Buffer.byteLength(code), await minifyHtml(code, rel), 'html');
    else await writeOut(rel, Buffer.byteLength(code), await minifyCss(code, rel), 'css');
  }

  // App JS + CSS
  for (const dir of ['js', 'layouts', 'css']) {
    for (const f of await walk(path.join(ROOT, dir))) {
      const rel = path.relative(ROOT, f);
      const ext = path.extname(rel);
      if (ext !== '.js' && ext !== '.mjs' && ext !== '.css') {
        const dest = path.join(DIST, rel);
        await ensureDir(dest);
        await fs.copyFile(f, dest);
        continue;
      }
      const code = await fs.readFile(f, 'utf8');
      if (ext === '.css') await writeOut(rel, Buffer.byteLength(code), await minifyCss(code, rel), 'css');
      else if (rel === 'js/preview_env.js') await writeOut(rel, Buffer.byteLength(code), code, 'js');   // [2026-12-04] preview switch: verbatim
      else await writeOut(rel, Buffer.byteLength(code), await minifyJs(code, rel), 'js');
    }
  }

  // Minify selected already-copied vendor / assets JS (overwrite in dist)
  const extras = [
    ...(await walk(path.join(DIST, 'vendor'))).map((f) => path.relative(DIST, f)),
    ...(await walk(path.join(DIST, 'assets'))).map((f) => path.relative(DIST, f)),
  ];
  for (const rel of extras) {
    if (!rel.endsWith('.js') && !rel.endsWith('.mjs')) continue;
    const dest = path.join(DIST, rel);
    const raw = await fs.readFile(dest);
    const code = raw.toString('utf8');
    const before = raw.length;
    if (shouldMinifyJs(rel)) {
      const out = await minifyJs(code, rel);
      await fs.writeFile(dest, out);
      record(rel, before, Buffer.byteLength(out), 'js');
    } else {
      const stripped = stripMaps(code);
      if (stripped !== code) {
        await fs.writeFile(dest, stripped);
        record(rel, before, Buffer.byteLength(stripped), 'strip-map');
      } else {
        record(rel, before, before, 'copy');
      }
    }
  }

  // Asset JS already walked if under assets — thumbs index
  // (copied first, then extras loop minifies it)

  // [2026-12-04] preview switch (js/preview_env.js): "everything unlocked" ONLY for Vercel Preview builds (or a local AOA_PREVIEW_OPEN=1
  // test build). Production builds (VERCEL_ENV=production) and AOA_FORCE_GATED=1 keep the source value false = holder gates.
  {
    const env = process.env.VERCEL_ENV || '', open = !process.env.AOA_FORCE_GATED && (env === 'preview' || (!env && process.env.AOA_PREVIEW_OPEN === '1'));
    const f = path.join(DIST, 'js', 'preview_env.js'), t = await fs.readFile(f, 'utf8');
    if (!/PREVIEW_OPEN_BUILD\s*=\s*!1|PREVIEW_OPEN_BUILD\s*=\s*false/.test(t)) throw new Error('preview_env.js: switch not found');
    if (open) await fs.writeFile(f, t.replace(/PREVIEW_OPEN_BUILD\s*=\s*(!1|false)/, 'PREVIEW_OPEN_BUILD=!0'));
    console.log(`preview switch: ${open ? 'OPEN (everything unlocked)' : 'GATED'} (VERCEL_ENV=${env || 'none'})`);
  }

  // Fail the build if any sourcemap leaked into dist
  const all = await walk(DIST);
  const maps = all.filter((f) => f.endsWith('.map'));
  if (maps.length) throw new Error('sourcemap files in dist:\n' + maps.map((f) => path.relative(DIST, f)).join('\n'));
  for (const f of all) {
    if (!/\.(js|mjs|css|html)$/.test(f)) continue;
    const t = await fs.readFile(f, 'utf8');
    if (t.includes('sourceMappingURL')) throw new Error('sourceMappingURL in ' + path.relative(DIST, f));
  }

  // Report
  const interesting = sizes
    .filter((s) => s.action === 'js' || s.action === 'css' || s.action === 'html')
    .sort((a, b) => b.before - a.before);
  console.log('\nMinify sizes (bytes before → after):');
  for (const s of interesting.slice(0, 30)) {
    const pct = s.before ? Math.round(100 * s.after / s.before) : 0;
    console.log(`  ${s.rel}: ${s.before} → ${s.after} (${pct}%)`);
  }
  const js = interesting.filter((s) => s.action === 'js');
  const sum = (arr, k) => arr.reduce((n, x) => n + x[k], 0);
  console.log(`\nApp+minified JS: ${sum(js, 'before')} → ${sum(js, 'after')} bytes`);
  console.log(`dist files: ${all.length}, maps: 0`);
}

main().catch((e) => { console.error(e); process.exit(1); });
