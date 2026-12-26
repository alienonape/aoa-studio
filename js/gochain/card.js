// AoA Studio · GOchain card picture (ported 1:1 from gochain_rig/test_site/main.js, the approved test page, 2026-10-21):
// generic AoA graded slab + Layout 3 label (UFO take C logo, seal, guilloche, holo alien badge), centring / fit rules,
// Courtyard full-size slab photo, real OpenSea QR only when label.qrUrl is set (My AoA, Mudwater). No network here.
import * as THREE from 'three';
import qrcode from '../../vendor/gochain/qrcode.esm.min.js';   // qrcode-generator 1.5.2 (MIT), vendored locally

// G: the card mesh + its original texture (set by js/gochain.js from window.aoa.gochain), plus callbacks
export const G = { mesh: null, origMap: null, customTex: null, lastSwap: null, maxAniso: () => 8, onSwap: null };

// ---------- card texture ----------
// The card quad's physical aspect (width/height from its bind-pose geometry) and the UV rectangle it samples.
export function cardFrame() {
  const g = G.mesh.geometry, p = g.attributes.position, uv = g.attributes.uv; g.computeBoundingBox();
  const bb = g.boundingBox, aspect = (bb.max.x - bb.min.x) / (bb.max.y - bb.min.y);
  let u0 = 1, u1 = 0, v0 = 1, v1 = 0; for (let i = 0; i < uv.count; i++) { u0 = Math.min(u0, uv.getX(i)); u1 = Math.max(u1, uv.getX(i)); v0 = Math.min(v0, uv.getY(i)); v1 = Math.max(v1, uv.getY(i)); }
  return { aspect, u0, u1, v0, v1 };
}
// ---------- generic graded slab (no third-party branding) ----------
// The slab is designed in the card's PHYSICAL proportions (width/height of the card quad) and then drawn over the UV
// rectangle of a canvas with the original texture's size (1148x1978, ~580:1000). The original Electabuzz texture gets the
// same stretch, so the slab occupies the card exactly like it, and label text/picture stay undistorted on screen.
// glTF UVs have v=0 at the image top and the loader uses flipY=false, so the canvas is drawn upright with flipY=false.
const FONT = 'AoASlab';
// Slab label centre group = [mascot badge][text-logo slot]. Drop the approved AoA text logo in later by setting
// SLAB_LABEL.textLogoUrl (transparent PNG/SVG; it is fit inside the slot, aspect kept). Until then the slot shows a plain 'AoA'.
const SLAB_LABEL = { mascotUrl: './assets/gochain/cards/sample_aoa_mascot.png', textLogoUrl: './assets/gochain/aoa_ufo_4_compact_straight_c_level_axis_color.svg', textLogoPlaceholder: 'AoA',   // FINAL logo: UFO #4 straight-wing take C 'Level centreline' (brand teal #00605D); was aoa_ufo_4_compact_color.svg
  // label code look (decorative only unless label.qrUrl is set: AoA tokens + Mudwater get a REAL OpenSea QR in layouts 1-3): 'qr' (variant A, DEFAULT) | 'barcode' | 'barcode+qr' (variant B). Override with ?code=barcode / ?code=barcode-qr
  codeStyle: ({ qr: 'qr', barcode: 'barcode', 'barcode-qr': 'barcode+qr' })[new URLSearchParams(location.search).get('code')] || 'qr',
  // Balanced label layouts (?layout=1|2|3). Layout 3 is the DEFAULT (chosen 2026-10-21). Layouts always use the look-only QR.
  // ?layout=old shows the previous (pre-layout) label.
  layout: (() => { const v = new URLSearchParams(location.search).get('layout'); return v === 'old' ? null : ({ 1: 1, 2: 2, 3: 3 })[v] || 3; })() };
const fontReady = new FontFace(FONT, 'url(./assets/gochain/RobotoCondensed.ttf)', { weight: '100 900' }).load().then((f) => { document.fonts.add(f); }).catch((e) => console.warn('font', e));
const optImg = (url) => new Promise((res) => { if (!url) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => { console.warn('slab asset failed', url); res(null); }; i.src = url; });
let mascotImg = null, textLogoImg = null;
let logoTrim = null;   // the text logo cropped to its visible ink, so it centres optically (the SVG viewBox has padding)
function trimImage(img, W = 1800) {
  const H = Math.round(W * img.naturalHeight / img.naturalWidth), c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) if (d[(y * W + i) * 4 + 3] > 8) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return c; const t = document.createElement('canvas'); t.width = x1 - x0 + 1; t.height = y1 - y0 + 1; t.getContext('2d').drawImage(c, -x0, -y0); return t;
}
const mascotReady = Promise.all([optImg(SLAB_LABEL.mascotUrl), optImg(SLAB_LABEL.textLogoUrl)]).then(([m, t]) => { mascotImg = m; textLogoImg = t; if (t) logoTrim = trimImage(t); });
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rr = (cx, x, y, w, h, r) => { cx.beginPath(); cx.roundRect(x, y, w, h, r); };
function fitText(cx, text, maxW, size, weight = 700) { let s = size; do { cx.font = `${weight} ${s}px ${FONT}, 'Roboto Condensed', 'Arial Narrow', sans-serif`; if (cx.measureText(text).width <= maxW) break; s -= 1; } while (s > 8); return s; }
function drawBars(cx, x0, y, x1, h, bits) { let x = x0; for (let i = 0; i < 60 && x < x1; i++) { const w = ((bits >>> (i % 29)) & 3) + 1; if (i % 2 === 0) cx.fillRect(x, y, Math.min(w * 2.2, x1 - x), h); x += w * 2.2 + 1.6; } }
// QR-LOOKING decoration: three finder squares + seeded random modules. No timing pattern, no format/version info and no
// error correction, so it is not a valid QR code and no scanner can read a link from it.
function drawFakeQR(cx, x, y, size, seed) {
  const N = 21, m = size / N; let h = hash(seed);
  const rnd = () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
  const inFinder = (r, c) => (r < 8 && c < 8) || (r < 8 && c >= N - 8) || (r >= N - 8 && c < 8);
  cx.save(); cx.fillStyle = '#fff'; cx.fillRect(x, y, size, size); cx.fillStyle = '#111';
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!inFinder(r, c) && rnd() < 0.47) cx.fillRect(x + c * m, y + r * m, m + 0.4, m + 0.4);
  for (const [r0, c0] of [[0, 0], [0, N - 7], [N - 7, 0]]) {
    cx.fillRect(x + c0 * m, y + r0 * m, 7 * m, 7 * m); cx.fillStyle = '#fff'; cx.fillRect(x + (c0 + 1) * m, y + (r0 + 1) * m, 5 * m, 5 * m);
    cx.fillStyle = '#111'; cx.fillRect(x + (c0 + 2) * m, y + (r0 + 2) * m, 3 * m, 3 * m); }
  cx.restore();
}
// REAL QR (qrcode-generator, byte mode, EC level M), with a 4-module white quiet zone INSIDE the size x size box.
// Module edges are snapped to whole canvas pixels, so there are no hairline gaps or overlaps between modules.
function drawRealQR(cx, x, y, size, text) {
  const q = qrcode(0, 'M'); q.addData(text, 'Byte'); q.make();
  const N = q.getModuleCount(), Q = 4, T = N + 2 * Q, m = size / T, e = (i) => Math.round(i * m);
  const X = Math.round(x), Y = Math.round(y);
  cx.save(); cx.fillStyle = '#fff'; cx.fillRect(X, Y, e(T), e(T)); cx.fillStyle = '#000';
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (q.isDark(r, c)) cx.fillRect(X + e(c + Q), Y + e(r + Q), e(c + Q + 1) - e(c + Q), e(r + Q + 1) - e(r + Q));
  cx.restore();
  window.__qr = { text, modules: N, version: (N - 17) / 4, ec: 'M', quiet: Q, box: { x: X, y: Y, size: e(T) }, modulePx: +m.toFixed(2) };
}
function drawMascotBadge(cx, x, y, size) {
  const r = size * 0.11, g = cx.createLinearGradient(x, y, x + size, y + size);
  ['#e9f6ff', '#d6c9ff', '#c9fff0', '#fff3c4', '#ffd6ec', '#d9ecff'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
  cx.fillStyle = g; rr(cx, x, y, size, size, r); cx.fill();
  cx.lineWidth = 3; cx.strokeStyle = 'rgba(110,120,140,0.6)'; rr(cx, x, y, size, size, r); cx.stroke();
  if (mascotImg) { const mh = size * 0.84, mw = mh * mascotImg.naturalWidth / mascotImg.naturalHeight; cx.imageSmoothingQuality = 'high'; cx.drawImage(mascotImg, x + (size - mw) / 2, y + (size - mh) / 2, mw, mh); }
}
function drawTextLogoSlot(cx, x, y, w, h) {
  if (textLogoImg) {   // approved logo image: fit inside the slot, aspect kept, centred
    const k = Math.min(w / textLogoImg.naturalWidth, h / textLogoImg.naturalHeight), lw = textLogoImg.naturalWidth * k, lh = textLogoImg.naturalHeight * k;
    cx.imageSmoothingQuality = 'high'; cx.drawImage(textLogoImg, x + (w - lw) / 2, y + (h - lh) / 2, lw, lh); return;
  }
  const t = SLAB_LABEL.textLogoPlaceholder; cx.save(); cx.fillStyle = '#0f5f5a'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  fitText(cx, t, w * 0.92, h * 0.55, 900); cx.fillText(t, x + w / 2, y + h / 2); cx.restore();
}
// ---------- balanced label layouts (?layout=1|2|3) ----------
// Every element is measured by its INK bounds (text via actualBoundingBox*, the UFO logo trimmed to its visible pixels,
// QR and badge are exact squares) so the centring below is optical, not just box-based.
const TEAL = '#00605D';
function textItem(cx, text, size, weight, color, maxW) {
  let s = size; const set = () => { cx.font = `${weight} ${s}px ${FONT}, 'Roboto Condensed', sans-serif`; };
  set(); while (maxW && s > 8) { const m = cx.measureText(text); if (m.actualBoundingBoxLeft + m.actualBoundingBoxRight <= maxW) break; s -= 1; set(); }
  const m = cx.measureText(text), font = cx.font, asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent;
  return { w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h: asc + desc, size: s,
    draw(x, y) { cx.save(); cx.font = font; cx.fillStyle = color; cx.textAlign = 'left'; cx.textBaseline = 'alphabetic'; cx.fillText(text, x + m.actualBoundingBoxLeft, y + asc); cx.restore(); } };
}
const boxItem = (w, h, draw) => ({ w, h, draw });
function stack(items, gap, align = 'left') {       // vertical stack; align = left | center | right
  const w = Math.max(...items.map((i) => i.w)), h = items.reduce((a, i) => a + i.h, 0) + gap * (items.length - 1);
  return { w, h, draw(x, y) { let yy = y; for (const i of items) { const dx = align === 'left' ? 0 : align === 'right' ? w - i.w : (w - i.w) / 2; i.draw(x + dx, yy); yy += i.h + gap; } } };
}
function row(items, gap) {                           // horizontal row, vertically centred
  const h = Math.max(...items.map((i) => i.h)), w = items.reduce((a, i) => a + i.w, 0) + gap * (items.length - 1);
  return { w, h, draw(x, y) { let xx = x; for (const i of items) { i.draw(xx, y + (h - i.h) / 2); xx += i.w + gap; } } };
}
const badgeItem = (cx, s) => boxItem(s, s, (x, y) => drawMascotBadge(cx, x, y, s));
const qrItem = (cx, s, seed, url) => boxItem(s, s, (x, y) => (url ? drawRealQR(cx, x, y, s, url) : drawFakeQR(cx, x, y, s, seed)));   // url: real QR, else look-only
function logoItem(cx, maxW, maxH) {
  if (!logoTrim) { const t = textItem(cx, SLAB_LABEL.textLogoPlaceholder, maxH, 900, TEAL, maxW); return t; }
  const k = Math.min(maxW / logoTrim.width, maxH / logoTrim.height), w = logoTrim.width * k, h = logoTrim.height * k;
  return boxItem(w, h, (x, y) => { cx.imageSmoothingQuality = 'high'; cx.drawImage(logoTrim, x, y, w, h); });
}
function nameLines(cx, name, maxW, size) {           // one line if it fits at >= 80% size, else wrap at the last space
  const one = textItem(cx, name, size, 800, '#111', maxW);
  if (one.size >= size * 0.8 || !name.includes(' ')) return [one];
  const cut = name.lastIndexOf(' '), a = name.slice(0, cut), b = name.slice(cut + 1);
  const s = Math.min(textItem(cx, a, size, 800, '#111', maxW).size, textItem(cx, b, size, 800, '#111', maxW).size);
  return [textItem(cx, a, s, 800, '#111'), textItem(cx, b, s, 800, '#111')];
}
// name line with a small UFO #4 logo in front: logo height = cap height of the name font, sitting on the baseline (brand teal
// colours from the logo file). Shrinks together until the whole line fits maxW.
function nameWithLogo(cx, name, size, maxW) {
  for (let s = size; ; s -= 1) {
    const t = textItem(cx, name, s, 800, '#111'); cx.font = `800 ${s}px ${FONT}, 'Roboto Condensed', sans-serif`;
    const m = cx.measureText(name), capH = cx.measureText('H').actualBoundingBoxAscent, asc = m.actualBoundingBoxAscent;
    const lw = logoTrim ? capH * logoTrim.width / logoTrim.height : 0, g = logoTrim ? s * 0.28 : 0, w = lw + g + t.w;
    if (w <= maxW || s <= 8) return { w, h: t.h, size: s, capH,
      draw(x, y) { if (logoTrim) { cx.imageSmoothingQuality = 'high'; cx.drawImage(logoTrim, x, y + asc - capH, lw, capH); } t.draw(x + lw + g, y); } };
  }
}
// Banknote-style security background: fine wave guilloche across the label + a circular seal (rosette, microline rings,
// (v3: ring/rosette seal removed) one big faint UFO #4 watermark over the label. Kept at low opacity so the content stays crisp.
function drawSecurityBackground(cx, L) {
  if (new URLSearchParams(location.search).get('seal') === '0') return;
  cx.save(); rr(cx, L.x, L.y, L.w, L.h, L.h * 0.04); cx.clip();
  cx.lineWidth = 1.1; cx.strokeStyle = 'rgba(0,96,93,0.085)';
  const step = L.h / 34;
  for (let k = -2; k < 38; k++) {                    // interlaced sine microlines
    for (const ph of [0, Math.PI]) { cx.beginPath();
      for (let x = 0; x <= L.w; x += 3) { const y = L.y + k * step + Math.sin((x / L.w) * Math.PI * 10 + ph + k * 0.35) * step * 0.9; x === 0 ? cx.moveTo(L.x + x, y) : cx.lineTo(L.x + x, y); }
      cx.stroke(); } }
  // no ring/rosette seal (removed 2026-10-21 v3): only the fine guilloche lines above + one big faint UFO watermark over the label
  const sx = L.x + L.w / 2, sy = L.y + L.h / 2;
  if (logoTrim) { const k = Math.min(L.w * 0.94 / logoTrim.width, L.h * 0.9 / logoTrim.height), w = logoTrim.width * k, h = logoTrim.height * k;
    cx.globalAlpha = 0.08; cx.imageSmoothingQuality = 'high'; cx.drawImage(logoTrim, sx - w / 2, sy - h / 2, w, h); }
  cx.restore();
}
function drawLabelLayout(cx, layout, L, label) {
  window.__qr = null;
  drawSecurityBackground(cx, L);
  const H = L.h, pad = Math.round(H * 0.085), innerH = H - 2 * pad, midX = L.x + L.w / 2;
  const name = label.title.toUpperCase(), sub = label.sub.toUpperCase();
  const serial = String(hash(label.serialSeed || name) % 100000000).padStart(8, '0'), seed = 'qr' + serial;
  // optional real data from a card's metadata (My cards): grade top line / big grade / cert or serial; else the generic look
  const serialTxt = 'No. ' + (label.serialText || serial), gTop = (label.gradeTop || 'GEM MINT').toUpperCase(), gBig = label.gradeBig ?? '10';   // '' = no big line
  const placed = [];                                   // ink boxes for the centring report
  const put = (blk, x, y, tag) => { blk.draw(x, y); placed.push({ tag, x, y, w: blk.w, h: blk.h }); };
  const vc = (blk) => L.y + (L.h - blk.h) / 2;          // vertical centring: equal space above and below
  // grade block (GEM MINT / 10 / No.) built at scale k; fitWidth() picks k so its INK width matches a target width
  const gradeAt = (k, align) => stack([textItem(cx, gTop, innerH * 0.2 * k, 800, '#111'), ...(gBig ? [textItem(cx, String(gBig).toUpperCase(), innerH * 0.46 * k, 900, '#111')] : []), textItem(cx, serialTxt, innerH * 0.15 * k, 700, '#222')], innerH * 0.08 * k, align);
  const fitWidth = (build, target, maxH) => { let lo = 0.2, hi = 3; for (let i = 0; i < 24; i++) { const k = (lo + hi) / 2, t = build(k); if (t.w > target || t.h > maxH) hi = k; else lo = k; } return build(lo); };
  if (layout === 1 || layout === 2) {
    // centre unit at the label's exact horizontal centre; left/right blocks with EQUAL ink widths and equal outer margins,
    // so the two gaps to the centre unit are equal too
    const center = layout === 1
      ? row([badgeItem(cx, innerH * 0.78), logoItem(cx, H * 1.05, innerH * 0.62)], H * 0.07)
      : stack([logoItem(cx, H * 0.95, innerH * 0.36), badgeItem(cx, innerH * 0.52)], innerH * 0.07, 'center');
    const gapMin = H * 0.1, colW = (L.w - 2 * pad - center.w - 2 * gapMin) / 2;
    const align = layout === 1 ? ['left', 'right'] : ['center', 'center'];
    const leftAt = (cw) => {
      const nl = nameLines(cx, name, cw, innerH * 0.2), subI = textItem(cx, sub, innerH * 0.13, 600, '#333', cw);
      const textH = nl.reduce((a, i) => a + i.h, 0) + innerH * 0.05 * nl.length + subI.h;
      return stack([...nl, subI, qrItem(cx, Math.max(innerH * 0.2, Math.min(innerH - textH - innerH * 0.05, cw)), seed, label.qrUrl)], innerH * 0.05, align[0]); };
    let left = leftAt(colW), right = fitWidth((k) => gradeAt(k, align[1]), left.w, innerH);
    if (right.w < left.w - 0.5) { left = leftAt(right.w); right = fitWidth((k) => gradeAt(k, align[1]), left.w, innerH); }
    put(left, L.x + pad, vc(left), 'left'); put(center, midX - center.w / 2, vc(center), 'center'); put(right, L.x + L.w - pad - right.w, vc(right), 'right');
  } else {
    // layout 3 (DEFAULT): QR far left and grade block far right with the SAME ink width S; centre column = [small UFO logo +
    // name] / sub-line / holo badge, centred on the label's vertical centre line. The big front logo is gone; the full-label
    // watermark replaces it.
    const S = innerH, gapC = H * 0.1, cw = L.w - 2 * pad - 2 * S - 2 * gapC;
    const grade = fitWidth((k) => gradeAt(k, 'center'), S, innerH);
    const nm = nameWithLogo(cx, name, innerH * 0.2, cw), subI = textItem(cx, sub, innerH * 0.12, 600, '#333', cw);
    const gap = innerH * 0.06, badge = badgeItem(cx, innerH - nm.h - subI.h - 2 * gap);
    const center = stack([nm, subI, badge], gap, 'center');
    put(qrItem(cx, S, seed, label.qrUrl), L.x + pad, vc({ h: S }), 'left'); put(center, midX - center.w / 2, vc(center), 'center'); put(grade, L.x + L.w - pad - grade.w, vc(grade), 'right');
  }
  // centring report (ink boxes, in slab design pixels)
  const c = placed.find((p) => p.tag === 'center'), l = placed.find((p) => p.tag === 'left'), r = placed.find((p) => p.tag === 'right');
  const all = placed.reduce((a, p) => ({ x0: Math.min(a.x0, p.x), x1: Math.max(a.x1, p.x + p.w), y0: Math.min(a.y0, p.y), y1: Math.max(a.y1, p.y + p.h) }), { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 });
  window.__labelMetrics = { layout, label: L, blocks: placed,
    centerMidMinusLabelMid: +(c.x + c.w / 2 - midX).toFixed(2),
    leftMargin: +(l.x - L.x).toFixed(2), rightMargin: +(L.x + L.w - (r.x + r.w)).toFixed(2),
    gapLeftToCenter: +(c.x - (l.x + l.w)).toFixed(2), gapCenterToRight: +(r.x - (c.x + c.w)).toFixed(2),
    inkTop: +(all.y0 - L.y).toFixed(2), inkBottom: +(L.y + L.h - all.y1).toFixed(2),
    perBlockTopBottom: placed.map((p) => [p.tag, +(p.y - L.y).toFixed(2), +(L.y + L.h - p.y - p.h).toFixed(2)]) };
}
function drawLabelDefault(cx, lx, ly, lw, lh, bw, label) {
  const ix = lx + bw * 2.2, iy = ly + bw * 1.6, iw = lw - bw * 4.4, ih = lh - bw * 3.2;
  const badge = ih * 0.76, logoW = ih * 1.12, gap = ih * 0.07, group = badge + gap + logoW;  // left column | badge + logo slot | right column
  const colL = (iw - group) / 2 - gap;
  cx.fillStyle = '#111'; cx.textBaseline = 'alphabetic'; cx.textAlign = 'left';
  const name = label.title.toUpperCase(), maxW = colL - bw, want = ih * 0.25;
  let lines = [name], fs = fitText(cx, name, maxW, want, 800);
  if (fs < want * 0.8 && name.includes(' ')) {           // wrap long names onto two lines (e.g. "ALIEN ON APE" / "#39")
    const cut = name.lastIndexOf(' '); lines = [name.slice(0, cut), name.slice(cut + 1)];
    fs = Math.min(...lines.map((l) => fitText(cx, l, maxW, ih * 0.22, 800)));
  }
  cx.font = `800 ${fs}px ${FONT}, 'Roboto Condensed', sans-serif`;
  lines.forEach((l, i) => cx.fillText(l, ix, iy + fs * 0.92 + i * fs * 1.0));
  const subY = iy + fs * 0.92 + (lines.length - 1) * fs + ih * 0.17;
  cx.fillStyle = '#333'; fitText(cx, label.sub.toUpperCase(), maxW, ih * 0.13, 600); cx.fillText(label.sub.toUpperCase(), ix, subY);
  // generic code block + serial (decorative only: random bars / a QR-LOOKING pattern that encodes nothing)
  const serial = String(hash(label.serialSeed || name) % 100000000).padStart(8, '0'), serialTxt = 'No. ' + serial;
  const by = subY + ih * 0.05, bottom = iy + ih * 0.985;
  cx.fillStyle = '#111';
  if (SLAB_LABEL.codeStyle === 'qr') {                 // variant A: fake QR square, serial beside it
    const q = Math.min(bottom - by + ih * 0.01, colL - bw); drawFakeQR(cx, ix, by, q, 'qr' + serial);   // serial goes to the right column
  } else {
    const bh = Math.max(ih * 0.1, iy + ih * 0.84 - by), qs = SLAB_LABEL.codeStyle === 'barcode+qr' ? bh : 0;
    const barEnd = ix + colL * 0.78 - (qs ? qs + bw : 0);
    drawBars(cx, ix, by, barEnd, bh, hash('bc' + serial));
    if (qs) drawFakeQR(cx, barEnd + bw * 0.8, by, qs, 'qr' + serial);   // variant B: tiny QR-style square next to the bars
    fitText(cx, serialTxt, colL - bw, ih * 0.14, 600); cx.fillText(serialTxt, ix, bottom);
  }
  // right column: GEM MINT / 10
  cx.textAlign = 'right'; const rx = ix + iw;
  if (SLAB_LABEL.codeStyle === 'qr') {               // GEM MINT / 10 / serial (cert-number style, right-aligned, readable)
    fitText(cx, 'GEM MINT', colL * 0.9, ih * 0.21, 800); cx.fillText('GEM MINT', rx, iy + ih * 0.24);
    cx.font = `900 ${Math.round(ih * 0.5)}px ${FONT}, 'Roboto Condensed', sans-serif`; cx.fillText('10', rx, iy + ih * 0.72);
    cx.fillStyle = '#222'; fitText(cx, serialTxt, colL * 0.95, ih * 0.17, 700); cx.fillText(serialTxt, rx, iy + ih * 0.985);
  } else {
    fitText(cx, 'GEM MINT', colL * 0.9, ih * 0.22, 800); cx.fillText('GEM MINT', rx, iy + ih * 0.30);
    cx.font = `900 ${Math.round(ih * 0.62)}px ${FONT}, 'Roboto Condensed', sans-serif`; cx.fillText('10', rx, iy + ih * 0.97);
  }
  // centre group: hologram-style badge with the approved AoA chibi mascot, then the text-logo slot
  const gx = ix + (iw - group) / 2, byc = iy + ih / 2;
  drawMascotBadge(cx, gx, byc - badge / 2, badge);
  drawTextLogoSlot(cx, gx + badge + gap, byc - badge / 2, logoW, badge);
}
function drawSlab(img, label) {
  const H = 1978, f = cardFrame(), W = Math.round(H * f.aspect);       // physical design space (~1044x1978)
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d');
  const m = Math.round(W * 0.035);                                      // case margin
  // --- clear plastic case
  let g = cx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#eef2f6'); g.addColorStop(0.5, '#d9e0e7'); g.addColorStop(1, '#c9d2db');
  cx.fillStyle = g; cx.fillRect(0, 0, W, H);
  cx.lineWidth = m * 0.5; cx.strokeStyle = 'rgba(255,255,255,0.9)'; rr(cx, m * 0.35, m * 0.35, W - m * 0.7, H - m * 0.7, m * 0.9); cx.stroke();
  cx.lineWidth = 3; cx.strokeStyle = 'rgba(120,135,150,0.55)'; rr(cx, m * 0.75, m * 0.75, W - m * 1.5, H - m * 1.5, m * 0.7); cx.stroke();
  // --- label: white with a red border
  const lx = m * 1.25, ly = m * 1.25, lw = W - 2 * lx, lh = Math.round(H * 0.15), bw = Math.round(lh * 0.065);
  cx.fillStyle = '#c8102e'; rr(cx, lx, ly, lw, lh, bw * 1.2); cx.fill();
  cx.fillStyle = '#ffffff'; rr(cx, lx + bw, ly + bw, lw - 2 * bw, lh - 2 * bw, bw * 0.6); cx.fill();
  if (SLAB_LABEL.layout) drawLabelLayout(cx, SLAB_LABEL.layout, { x: lx + bw, y: ly + bw, w: lw - 2 * bw, h: lh - 2 * bw }, label);
  else drawLabelDefault(cx, lx, ly, lw, lh, bw, label);
  // --- picture window with an inner card frame. The picture is always centred EXACTLY on the window centre (float coords).
  // fit 'contain' (My AoA, Mudwater): the whole picture is visible; the rest of the window is a blurred, dimmed copy of the
  // picture. If the picture's aspect is within 4% of the window's, it is cover-fitted (centred) instead, so no thin bands.
  // fit 'cover' (samples): centred crop-to-fill.
  const wy = ly + lh + m * 1.1, wx = m * 1.6, ww = W - 2 * wx, wh = H - wy - m * 1.6;
  cx.fillStyle = 'rgba(70,80,95,0.35)'; rr(cx, wx - 10, wy - 10, ww + 20, wh + 20, 18); cx.fill();
  cx.fillStyle = '#101317'; cx.fillRect(wx, wy, ww, wh);
  const iw0 = img.naturalWidth || img.width, ih0 = img.naturalHeight || img.height, A = ww / wh, iA = iw0 / ih0;
  const mode = (label.fit === 'contain' && Math.abs(iA / A - 1) > 0.04) ? 'contain' : 'cover';
  const coverK = Math.max(ww / iw0, wh / ih0), containK = Math.min(ww / iw0, wh / ih0), k = mode === 'contain' ? containK : coverK;
  const dw = iw0 * k, dh = ih0 * k, dx = wx + (ww - dw) / 2, dy = wy + (wh - dh) / 2;
  cx.save(); cx.beginPath(); cx.rect(wx, wy, ww, wh); cx.clip(); cx.imageSmoothingQuality = 'high';
  if (mode === 'contain') {   // backdrop: cover-fitted copy, blurred by down/up-scaling (works on iOS Safari, no ctx.filter), dimmed
    const t = document.createElement('canvas'); t.width = 24; t.height = Math.max(1, Math.round(24 * wh / ww)); const tc = t.getContext('2d');
    const bw2 = iw0 * coverK, bh2 = ih0 * coverK; tc.imageSmoothingQuality = 'high'; tc.drawImage(img, (ww - bw2) / 2 * 24 / ww, (wh - bh2) / 2 * 24 / ww, bw2 * 24 / ww, bh2 * 24 / ww);
    cx.drawImage(t, wx, wy, ww, wh); cx.fillStyle = 'rgba(10,12,16,0.6)'; cx.fillRect(wx, wy, ww, wh);
  }
  cx.drawImage(img, 0, 0, iw0, ih0, dx, dy, dw, dh); cx.restore();
  window.__picWindow = { W, H, wx, wy, ww, wh, dx, dy, dw, dh, mode, imgAspect: iA, windowAspect: A,
    imgCenterMinusWindowCenter: [+(dx + dw / 2 - (wx + ww / 2)).toFixed(3), +(dy + dh / 2 - (wy + wh / 2)).toFixed(3)] };
  cx.lineWidth = 4; cx.strokeStyle = 'rgba(60,70,85,0.5)'; cx.strokeRect(wx, wy, ww, wh);
  // --- plastic sheen over everything below the label
  g = cx.createLinearGradient(0, wy, W, wy + wh * 0.6); g.addColorStop(0, 'rgba(255,255,255,0.0)'); g.addColorStop(0.42, 'rgba(255,255,255,0.0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.16)'); g.addColorStop(0.58, 'rgba(255,255,255,0.0)');
  cx.fillStyle = g; cx.fillRect(0, wy - 20, W, H - wy + 20);
  return cv;
}
// Courtyard cards (user decision 2026-10-21): no AoA slab/label at all. The owner's real slab photo FILLS the whole card face
// (user feedback: no empty bands), but the card and the grader label are never cut:
//  1. slab box  = the photo minus any near-uniform backdrop rows/columns at its edges (Courtyard scans are usually already tight);
//  2. protected = card + grader label, from standard slab geometry relative to the slab box (they sit >= ~7.3% (PSA label) /
//     ~8.6% (CGC) of the slab width in from the sides, >= ~3.5% from top/bottom) minus a safety margin -> 7% (PSA) / 8% (others)
//     horizontally, 3% vertically;
//  3. pixel guard: any strip that would be cut is scanned for colourful pixels (labels, card art); a side stops at the first
//     column/row with > 2% colourful pixels (minus 6 px), so a crop can never run into coloured content;
//  4. the crop rectangle has the card's exact aspect (cover-fit), centred on the slab box and shifted only if needed to keep the
//     protected box inside. If even that is impossible, the crop is shrunk to the protected box and contain-fit is used, so a
//     small blurred band remains (reported in window.__picWindow.band).
function slabFillCrop(img, A, grader) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, aw = 400, ah = Math.max(1, Math.round(ih * aw / iw));
  const c = document.createElement('canvas'); c.width = aw; c.height = ah; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, aw, ah);
  const d = x.getImageData(0, 0, aw, ah).data, sx = iw / aw, sy = ih / ah;
  const lum = (i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const colourful = (i) => { const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx > 90 && (mx - mn) / mx > 0.35; };
  const lineStd = (get, n) => { let m = 0, q = 0; for (let k = 0; k < n; k++) { const v = get(k); m += v; q += v * v; } m /= n; return Math.sqrt(Math.max(0, q / n - m * m)); };
  // 1. slab box (trim near-uniform backdrop, at most 25% per side)
  let t = 0, b = 0, l = 0, r = 0;
  while (t < ah / 4 && lineStd((k) => lum((t * aw + k) * 4), aw) < 8) t++;
  while (b < ah / 4 && lineStd((k) => lum(((ah - 1 - b) * aw + k) * 4), aw) < 8) b++;
  while (l < aw / 4 && lineStd((k) => lum((k * aw + l) * 4), ah) < 8) l++;
  while (r < aw / 4 && lineStd((k) => lum((k * aw + aw - 1 - r) * 4), ah) < 8) r++;
  const S = { x0: l * sx, y0: t * sy, x1: iw - r * sx, y1: ih - b * sy }, SW = S.x1 - S.x0, SH = S.y1 - S.y0;
  // 2. protected box from standard slab geometry
  const mx = (String(grader || '').toUpperCase() === 'PSA' ? 0.07 : 0.08) * SW, my = 0.03 * SH;
  const P = { x0: S.x0 + mx, y0: S.y0 + my, x1: S.x1 - mx, y1: S.y1 - my };
  // 3. pixel guard on the strips that may be cut
  const colFrac = (ax) => { let n = 0; for (let y = t; y < ah - b; y++) if (colourful((y * aw + ax) * 4)) n++; return n / Math.max(1, ah - b - t); };
  const rowFrac = (ay) => { let n = 0; for (let k = l; k < aw - r; k++) if (colourful((ay * aw + k) * 4)) n++; return n / Math.max(1, aw - r - l); };
  for (let ax = l; ax < P.x0 / sx; ax++) if (colFrac(ax) > 0.02) { P.x0 = Math.max(S.x0, ax * sx - 6); break; }
  for (let ax = aw - 1 - r; ax > P.x1 / sx; ax--) if (colFrac(ax) > 0.02) { P.x1 = Math.min(S.x1, (ax + 1) * sx + 6); break; }
  for (let ay = t; ay < P.y0 / sy; ay++) if (rowFrac(ay) > 0.02) { P.y0 = Math.max(S.y0, ay * sy - 6); break; }
  for (let ay = ah - 1 - b; ay > P.y1 / sy; ay--) if (rowFrac(ay) > 0.02) { P.y1 = Math.min(S.y1, (ay + 1) * sy + 6); break; }
  // 4. crop with the card's aspect A, centred on the slab, constrained to contain P
  let cw, ch, cx0, cy0, band = false;
  if (SW / SH > A) { ch = SH; cw = SH * A; cy0 = S.y0;
    if (cw < P.x1 - P.x0) { cw = P.x1 - P.x0; band = true; cx0 = P.x0; }
    else { cx0 = S.x0 + (SW - cw) / 2; cx0 = Math.min(Math.max(cx0, P.x1 - cw), P.x0); } }
  else { cw = SW; ch = SW / A; cx0 = S.x0;
    if (ch < P.y1 - P.y0) { ch = P.y1 - P.y0; band = true; cy0 = P.y0; }
    else { cy0 = S.y0 + (SH - ch) / 2; cy0 = Math.min(Math.max(cy0, P.y1 - ch), P.y0); } }
  return { slab: S, protect: P, crop: { x: cx0, y: cy0, w: cw, h: ch }, band, shift: [+(cx0 + cw / 2 - (S.x0 + S.x1) / 2).toFixed(2), +(cy0 + ch / 2 - (S.y0 + S.y1) / 2).toFixed(2)] };
}
function drawFullPhoto(img, label) {
  const H = 1978, f = cardFrame(), W = Math.round(H * f.aspect);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d');
  cx.fillStyle = '#101317'; cx.fillRect(0, 0, W, H);
  const iw0 = img.naturalWidth || img.width, ih0 = img.naturalHeight || img.height;
  const fit = slabFillCrop(img, W / H, label && label.grader), C = fit.crop;
  const k = Math.min(W / C.w, H / C.h), dw = C.w * k, dh = C.h * k, dx = (W - dw) / 2, dy = (H - dh) / 2;
  if (fit.band) {   // only when filling would cut the card: blurred, dimmed copy behind (same as the slab window fill)
    const coverK = Math.max(W / iw0, H / ih0), t = document.createElement('canvas'); t.width = 24; t.height = Math.max(1, Math.round(24 * H / W)); const tc = t.getContext('2d');
    const bw2 = iw0 * coverK, bh2 = ih0 * coverK; tc.drawImage(img, (W - bw2) / 2 * 24 / W, (H - bh2) / 2 * 24 / W, bw2 * 24 / W, bh2 * 24 / W);
    cx.drawImage(t, 0, 0, W, H); cx.fillStyle = 'rgba(10,12,16,0.6)'; cx.fillRect(0, 0, W, H);
  }
  cx.imageSmoothingQuality = 'high'; cx.drawImage(img, C.x, C.y, C.w, C.h, dx, dy, dw, dh);
  // where the protected box (card + label) lands on the card face, for the checks
  const map = (px, py) => [dx + (px - C.x) * k, dy + (py - C.y) * k], p0 = map(fit.protect.x0, fit.protect.y0), p1 = map(fit.protect.x1, fit.protect.y1);
  window.__picWindow = { W, H, wx: 0, wy: 0, ww: W, wh: H, dx, dy, dw, dh, mode: fit.band ? 'slab-crop-band' : 'slab-crop-fill', imgAspect: iw0 / ih0, windowAspect: W / H,
    imgCenterMinusWindowCenter: [+(dx + dw / 2 - W / 2).toFixed(3), +(dy + dh / 2 - H / 2).toFixed(3)],
    bands: { left: +dx.toFixed(2), right: +(W - dx - dw).toFixed(2), top: +dy.toFixed(2), bottom: +(H - dy - dh).toFixed(2) },
    source: { w: iw0, h: ih0 }, slab: fit.slab, crop: fit.crop, protect: fit.protect, band: fit.band, cropShiftFromSlabCentre: fit.shift,
    protectOnCard: { x0: +p0[0].toFixed(2), y0: +p0[1].toFixed(2), x1: +p1[0].toFixed(2), y1: +p1[1].toFixed(2) } };
  window.__labelMetrics = null;   // no label on full-size photo cards
  return cv;
}
export async function makeCardTexture(img, label) {
  await Promise.all([fontReady, mascotReady]);
  const W = G.origMap.image.width || 1148, H = G.origMap.image.height || 1978, f = cardFrame();
  const slab = label.fullsize ? drawFullPhoto(img, label) : drawSlab(img, label);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d');
  cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, W, H);
  cx.imageSmoothingQuality = 'high'; cx.drawImage(slab, f.u0 * W, f.v0 * H, (f.u1 - f.u0) * W, (f.v1 - f.v0) * H);
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = G.maxAniso(); t.needsUpdate = true;
  window.__lastSlab = slab; return t;
}
export function setCardMap(tex, label) {
  const m = G.mesh.material;
  if (G.customTex && G.customTex !== tex) G.customTex.dispose();
  G.customTex = tex === G.origMap ? null : tex;
  m.map = tex; m.needsUpdate = true; G.lastSwap = { label, at: Date.now() }; G.onSwap?.(label);
}
