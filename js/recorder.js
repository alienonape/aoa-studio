// Studio RECORD encoder (js/main.js exportVideo).
//
// Why: MediaRecorder writes its MP4/WebM as a live stream. The duration in the file header is whatever the recorder knew
// when it wrote that header (fragmented MP4: moov/mvhd written up front, WebM: no Duration at all), and the sample times
// follow the capture clock. Players that trust the header show e.g. "00:06 / 00:03" (elapsed > total) on phones.
//
// Primary path: WebCodecs VideoEncoder (H.264) + mp4-muxer. Every frame is handed over with its own timestamp
// (microseconds since the first frame) and duration, and the muxer writes a finalised, non-fragmented MP4
// (fastStart 'in-memory': moov first, stts built from the real timestamps, mvhd/tkhd/mdhd = last timestamp + last duration).
// Fallback (no WebCodecs / no H.264 encoder): MediaRecorder as before, then fixMp4Duration() rewrites the duration fields
// of the produced MP4 in place from its own sample tables.
const MUX_URL = '../vendor/mp4-muxer/mp4-muxer.mjs?v=bk202612180906';
let muxLib = null;
const loadMux = () => (muxLib ||= import(MUX_URL).catch((e) => { muxLib = null; throw e; }));
// [2026-10-31] X (Twitter) compatible output: H.264 at the lowest level that fits the frame (4.0 up to 8192 macroblocks =
// 1080p, else 5.0), High → Main → Baseline, then the old high-level / low-level fallbacks for picky encoders.
const avcList = (w, h) => { const mbs = Math.ceil(w / 16) * Math.ceil(h / 16), lv = mbs <= 8192 ? '28' : '32';
  return [...new Set([`avc1.6400${lv}`, `avc1.4d00${lv}`, `avc1.42e0${lv}`, 'avc1.640034', 'avc1.4d0034', 'avc1.42e034', 'avc1.42e01f'])]; };
// AAC-LC AudioSpecificConfig (ISO 14496-3 1.6.2.1). WebKit (Safari 26/27, bug 302253) hands out a whole esds box as the
// AudioEncoder's decoder description; muxed as-is the MP4's audio track reads "22050 Hz, 0 channels" and X rejects the
// file ("Your video file could not be processed"). We always write our own 2-byte config instead.
const SR_IDX = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
export function aacConfig(sampleRate, channels) {
  const i = SR_IDX.indexOf(sampleRate); if (i < 0) return null;
  return new Uint8Array([(2 << 3) | (i >> 1), ((i & 1) << 7) | (channels << 3)]);
}
// one silent AAC-LC stereo frame (1024 samples; a CPE with no spectral data, so valid at any sample rate). Used when the
// browser has no AAC encoder (Safari <= 18, Firefox, Linux Chromium): the file still carries a proper AAC track.
const SILENT_AAC_STEREO = new Uint8Array([0x21, 0x10, 0x04, 0x60, 0x8c, 0x1c]);

export const hasWebCodecs = () => typeof window !== 'undefined' && 'VideoEncoder' in window && 'VideoFrame' in window && 'EncodedVideoChunk' in window;

// H.264 wants even dimensions; keep the longest side <= maxDim (1080p-class files, light enough for phones)
export function encodeSize(w, h, maxDim = 1920) {
  const k = Math.min(1, maxDim / Math.max(w, h));
  return [Math.max(2, Math.round((w * k) / 2) * 2), Math.max(2, Math.round((h * k) / 2) * 2)];
}
// [2026-10-31] X upload limits: landscape <= 1920x1200, portrait <= 1200x1900 (phones record portrait canvases of
// e.g. 1170x2532), even sides, aspect 1:3..3:1 (wider / taller canvases, e.g. 32:9 ultrawide, are centre-cropped to 3:1
// by the caller: main.js recordFrames draws the middle of the canvas at the returned aspect).
export function xSize(w, h) {
  if (w > 3 * h) w = 3 * h; else if (h > 3 * w) h = 3 * w;
  const [bw, bh] = w >= h ? [1920, 1200] : [1200, 1900];
  const k = Math.min(1, bw / w, bh / h);
  return [Math.max(32, Math.floor((w * k) / 2) * 2), Math.max(32, Math.floor((h * k) / 2) * 2)];
}

// Resolves to null when this browser cannot encode H.264 at this size (caller falls back to MediaRecorder).
export async function createMp4Encoder({ width, height, fps = 30, bitrate = 8e6, audio = null }) {
  if (!hasWebCodecs()) return null;
  let config = null;
  for (const codec of avcList(width, height)) {
    const c = { codec, width, height, bitrate, framerate: fps, avc: { format: 'avc' } };
    try { const s = await VideoEncoder.isConfigSupported(c); if (s?.supported) { config = { ...c, ...(s.config || {}) }; break; } } catch {}
  }
  if (!config) return null;
  let Muxer, ArrayBufferTarget;
  try { ({ Muxer, ArrayBufferTarget } = await loadMux()); } catch (e) { console.warn('[aoa] mp4 muxer failed to load', e); return null; }
  const target = new ArrayBufferTarget();
  // [2026-10-31] constant frame rate: frames arrive on an exact 1/fps grid (main.js recordFrames), track timescale = fps.
  // Always an AAC-LC audio track (X's processing fails on some video-only / Opus files): the clip's sound through the
  // browser's AAC encoder (audio = { mux: 'aac', config } from rec_audio.pickAudioCodec; PCM arrives at finish via
  // setAudio), else silence. fastStart 'in-memory' = progressive MP4 with moov before mdat.
  const aCfg = audio?.config || { sampleRate: 48000, numberOfChannels: 2 };
  const muxer = new Muxer({ target, video: { codec: 'avc', width, height, frameRate: fps }, audio: { codec: 'aac', numberOfChannels: aCfg.numberOfChannels, sampleRate: aCfg.sampleRate }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  let pcm = null;
  const durs = new Map();               // timestamp -> duration (us): some encoders drop chunk.duration
  let err = null, n = 0, closed = false;
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d);
        const dur = durs.get(chunk.timestamp) ?? (Number.isFinite(chunk.duration) ? chunk.duration : Math.round(1e6 / fps));
        durs.delete(chunk.timestamp);
        muxer.addVideoChunkRaw(d, chunk.type, chunk.timestamp, dur, meta);
      } catch (e) { err ||= e; }
    },
    error: (e) => { err ||= e; },
  });
  enc.configure(config);
  return {
    codec: config.codec,
    get frames() { return n; },
    get backlog() { return enc.encodeQueueSize; },
    get error() { return err; },
    // source: a 2D canvas of width x height already holding the frame (else anything VideoFrame accepts); t / dur in
    // microseconds. same = the source didn't change since the last call (repeated CFR slot: the I420 copy is reused).
    add(source, t, dur, same = false) {
      if (err) throw err;
      const ts = Math.round(t), d = Math.max(1, Math.round(dur));
      const f = toI420(source, width, height, same, ts, d) || new VideoFrame(source, { timestamp: ts, duration: d });
      durs.set(ts, d);
      try { enc.encode(f, { keyFrame: n % fps === 0 }); } finally { f.close(); }   // a keyframe every second
      n++;
    },
    hasAudio: true,
    setAudio(p) { pcm = p; },            // { L, R } planar float32 from t = 0 (rec_audio.js)
    async finish(type = 'video/mp4') {
      await enc.flush(); closed = true; enc.close();
      if (err) throw err;
      if (!n) throw new Error('no frames recorded');
      const vDur = n / fps;                                  // CFR: n frames on the 1/fps grid
      let aOk = false;
      if (audio) { try { await encodeAudio(muxer, audio.config, typeof pcm === 'function' ? await pcm().catch(() => null) : pcm, vDur); aOk = true; } catch (e) { console.warn('[aoa] AAC encode failed, silent track', e); } }
      if (!aOk) silentAudio(muxer, aCfg.sampleRate, vDur);
      muxer.finalize();
      return new Blob([target.buffer], { type });
    },
    cancel() { if (!closed) { closed = true; try { enc.close(); } catch {} } },
  };
}

// [2026-10-31] limited-range (TV / "video") BT.709 I420 frames. A canvas handed to VideoEncoder as-is is encoded as
// FULL-range YUV (ffprobe: yuvj420p, color_range=pc) in Chromium; X asks for yuv420p. So the 2D copy of the frame is
// converted here (2x2 chroma average) and the encoder gets I420 + an explicit limited-range BT.709 colour space.
// Returns null (caller falls back to the plain canvas frame) when the source isn't a readable 2D canvas.
let i420 = null;
function toI420(src, w, h, same, timestamp, duration) {
  if (!i420 || i420.w !== w || i420.h !== h) i420 = { w, h, buf: new Uint8Array((w * h * 3) / 2), ok: false };
  if (!same || !i420.ok) {
    let px;
    try { const g = src.getContext?.('2d'); if (!g || src.width !== w || src.height !== h) return null; px = g.getImageData(0, 0, w, h).data; } catch { return null; }
    const B = i420.buf, U0 = w * h, V0 = U0 + (w * h) / 4, cw = w >> 1;
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const a = (y * w + x) * 4, b = a + 4, c = a + w * 4, e = c + 4;
        const r0 = px[a], g0 = px[a + 1], b0 = px[a + 2], r1 = px[b], g1 = px[b + 1], b1 = px[b + 2];
        const r2 = px[c], g2 = px[c + 1], b2 = px[c + 2], r3 = px[e], g3 = px[e + 1], b3 = px[e + 2];
        B[y * w + x] = ((47 * r0 + 157 * g0 + 16 * b0 + 128) >> 8) + 16;
        B[y * w + x + 1] = ((47 * r1 + 157 * g1 + 16 * b1 + 128) >> 8) + 16;
        B[(y + 1) * w + x] = ((47 * r2 + 157 * g2 + 16 * b2 + 128) >> 8) + 16;
        B[(y + 1) * w + x + 1] = ((47 * r3 + 157 * g3 + 16 * b3 + 128) >> 8) + 16;
        const R = r0 + r1 + r2 + r3, G = g0 + g1 + g2 + g3, Bl = b0 + b1 + b2 + b3, o = (y >> 1) * cw + (x >> 1);
        B[U0 + o] = ((-26 * R - 86 * G + 112 * Bl + 512) >> 10) + 128;
        B[V0 + o] = ((112 * R - 102 * G - 10 * Bl + 512) >> 10) + 128;
      }
    }
    i420.ok = true;
  }
  return new VideoFrame(i420.buf, { format: 'I420', codedWidth: w, codedHeight: h, timestamp, duration,
    colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } });
}

// ── MediaRecorder fallback: make the MP4's header durations match its samples ──
// Handles both layouts MediaRecorder produces: fragmented (moov + moof/mdat…; durations from tfdt + trun/tfhd/trex,
// fragment times rebased so the first sample starts at 0) and progressive (moov/stbl; durations from stts).
// Only rewrites fixed-size fields in place (mvhd, tkhd, mdhd, mehd, elst, tfdt), so no offsets move.
// Returns the patched bytes, or the input unchanged when it can't parse them.
export function fixMp4Duration(buf) {
  try {
    const u8 = new Uint8Array(buf.slice ? buf.slice(0) : buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const boxes = (s, e) => { const out = []; let o = s;
      while (o + 8 <= e) { let sz = dv.getUint32(o), hdr = 8; const t = String.fromCharCode(u8[o + 4], u8[o + 5], u8[o + 6], u8[o + 7]);
        if (sz === 1) { sz = Number(dv.getBigUint64(o + 8)); hdr = 16; } else if (sz === 0) sz = e - o;
        if (sz < hdr || o + sz > e) break; out.push({ t, o, s: o + hdr, e: o + sz }); o += sz; }
      return out; };
    const kid = (b, t) => boxes(b.s, b.e).find((x) => x.t === t);
    const kids = (b, t) => boxes(b.s, b.e).filter((x) => x.t === t);
    const rd = (o, v1) => (v1 ? Number(dv.getBigUint64(o)) : dv.getUint32(o));
    const wr = (o, v1, v) => (v1 ? dv.setBigUint64(o, BigInt(Math.round(v))) : dv.setUint32(o, Math.min(0xffffffff, Math.round(v))));
    const top = boxes(0, u8.length), moov = top.find((b) => b.t === 'moov'); if (!moov) return buf;
    const mvhd = kid(moov, 'mvhd'); if (!mvhd) return buf;
    const mv1 = u8[mvhd.s] === 1, movieTs = dv.getUint32(mvhd.s + (mv1 ? 20 : 12));
    const tracks = new Map();
    for (const trak of kids(moov, 'trak')) {
      const tkhd = kid(trak, 'tkhd'), mdia = kid(trak, 'mdia'), mdhd = mdia && kid(mdia, 'mdhd'); if (!tkhd || !mdhd) continue;
      const tk1 = u8[tkhd.s] === 1, md1 = u8[mdhd.s] === 1, id = dv.getUint32(tkhd.s + (tk1 ? 20 : 12));
      const T = { id, tkhd, tk1, mdhd, md1, ts: dv.getUint32(mdhd.s + (md1 ? 20 : 12)), sum: 0, first: Infinity, end: 0, defDur: 0, elst: null };
      const edts = kid(trak, 'edts'); T.elst = edts && kid(edts, 'elst');
      const stbl = kid(mdia, 'minf') && kid(kid(mdia, 'minf'), 'stbl'), stts = stbl && kid(stbl, 'stts');
      if (stts) { const cnt = dv.getUint32(stts.s + 4); for (let i = 0; i < cnt; i++) T.sum += dv.getUint32(stts.s + 8 + i * 8) * dv.getUint32(stts.s + 12 + i * 8); }
      tracks.set(id, T);
    }
    const mvex = kid(moov, 'mvex');
    if (mvex) for (const trex of kids(mvex, 'trex')) { const T = tracks.get(dv.getUint32(trex.s + 4)); if (T) T.defDur = dv.getUint32(trex.s + 12); }
    const tfdts = [];
    for (const moof of top.filter((b) => b.t === 'moof')) for (const traf of kids(moof, 'traf')) {
      const tfhd = kid(traf, 'tfhd'); if (!tfhd) continue;
      const fl = dv.getUint32(tfhd.s) & 0xffffff, T = tracks.get(dv.getUint32(tfhd.s + 4)); if (!T) continue;
      let p = tfhd.s + 8; if (fl & 1) p += 8; if (fl & 2) p += 4; const defDur = fl & 8 ? dv.getUint32(p) : T.defDur;
      const tfdt = kid(traf, 'tfdt'); let base = T.end;
      if (tfdt) { const v1 = u8[tfdt.s] === 1; base = rd(tfdt.s + 4, v1); tfdts.push({ T, o: tfdt.s + 4, v1, base }); }
      let dur = 0;
      for (const trun of kids(traf, 'trun')) {
        const tf = dv.getUint32(trun.s) & 0xffffff, cnt = dv.getUint32(trun.s + 4); let q = trun.s + 8; if (tf & 1) q += 4; if (tf & 4) q += 4;
        const step = ((tf & 0x100) ? 4 : 0) + ((tf & 0x200) ? 4 : 0) + ((tf & 0x400) ? 4 : 0) + ((tf & 0x800) ? 4 : 0);
        for (let i = 0; i < cnt; i++) dur += tf & 0x100 ? dv.getUint32(q + i * step) : defDur;
      }
      T.first = Math.min(T.first, base); T.end = Math.max(T.end, base + dur);
    }
    let movieDur = 0;
    for (const T of tracks.values()) {
      const fragmented = T.first !== Infinity, d = fragmented ? T.end - T.first : T.sum; if (!(d > 0)) continue;
      wr(T.mdhd.s + (T.md1 ? 24 : 16), T.md1, d);
      const dm = (d * movieTs) / T.ts; movieDur = Math.max(movieDur, dm);
      wr(T.tkhd.s + (T.tk1 ? 28 : 20), T.tk1, dm);
      if (T.elst) { const v1 = u8[T.elst.s] === 1, cnt = dv.getUint32(T.elst.s + 4);
        if (cnt === 1) { wr(T.elst.s + 8, v1, dm);                                   // one edit: the whole track
          const mo = T.elst.s + 8 + (v1 ? 8 : 4), mt = v1 ? Number(dv.getBigInt64(mo)) : dv.getInt32(mo);
          if (fragmented && T.first > 0 && mt >= T.first) wr(mo, v1, mt - T.first); } }  // follow the tfdt rebase below
    }
    if (!(movieDur > 0)) return buf;
    for (const f of tfdts) if (f.T.first > 0) wr(f.o, f.v1, f.base - f.T.first);   // timeline starts at 0
    wr(mvhd.s + (mv1 ? 24 : 16), mv1, movieDur);
    const mehd = mvex && kid(mvex, 'mehd'); if (mehd) { const v1 = u8[mehd.s] === 1; wr(mehd.s + 4, v1, movieDur); }
    return u8.buffer;
  } catch (e) { console.warn('[aoa] mp4 duration fix skipped', e); return buf; }
}

// [2026-10-24] encode the clip's PCM (planar stereo float32, starting at video t = 0) and add it to the muxer's audio track.
// [2026-10-31] always exactly the video's length (no PCM = silence); our own AudioSpecificConfig (see aacConfig).
async function encodeAudio(muxer, config, pcm, seconds) {
  const sr = config.sampleRate, ch = config.numberOfChannels, F = 1024;
  // exactly the video's length: cut or zero-pad the PCM (no PCM = silence of that length)
  const N = Math.max(F, Math.round(seconds * sr)), fit = (a) => { const o = new Float32Array(N); if (a) o.set(a.subarray(0, N)); return o; };
  const L = fit(pcm?.L), R = pcm?.R ? fit(pcm.R) : L;
  const asc = aacConfig(sr, ch);
  let err = null;
  const out = [];   // packets are muxed only once the whole clip encoded, so a failure can fall back to silence cleanly
  const ae = new AudioEncoder({ output: (chunk) => { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); out.push([d, chunk.timestamp, chunk.duration]); }, error: (e) => { err ||= e; } });
  ae.configure(config);
  for (let i = 0; i < L.length; i += F) {
    const n = Math.min(F, L.length - i), buf = new Float32Array(n * ch);
    buf.set(L.subarray(i, i + n), 0); if (ch > 1) buf.set(R.subarray(i, i + n), n);
    const d = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round((i / sr) * 1e6), data: buf });
    try { ae.encode(d); } finally { d.close(); }
    if (ae.encodeQueueSize > 32) await new Promise((r) => setTimeout(r, 0));
  }
  await ae.flush(); ae.close();
  if (err) throw err;
  if (!out.length) throw new Error('AAC encoder produced no packets');
  const meta = { decoderConfig: { codec: 'mp4a.40.2', sampleRate: sr, numberOfChannels: ch, ...(asc ? { description: asc } : {}) } };
  const fd = Math.round((F / sr) * 1e6);
  out.forEach(([d, ts, dur], i) => muxer.addAudioChunkRaw(d, 'key', Math.max(0, ts), Number.isFinite(dur) && dur > 0 ? dur : fd, i ? undefined : meta));
}
// silent AAC-LC track covering `seconds` (stereo; the muxer writes the matching AudioSpecificConfig itself)
function silentAudio(muxer, sampleRate, seconds) {
  const F = 1024, frames = Math.max(1, Math.ceil((seconds * sampleRate) / F)), d = (F / sampleRate) * 1e6;
  for (let i = 0; i < frames; i++) muxer.addAudioChunkRaw(SILENT_AAC_STEREO, 'key', i * d, d);
}
