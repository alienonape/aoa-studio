// [2026-10-24] Studio RECORD audio capture (WebCodecs path).
// The emote / fren SFX all run through js/sfx.js `master`; sfx.recTap() mirrors it into an AudioWorklet that copies the raw
// PCM (stereo float) to the main thread while a clip records. On finish the samples are cut to the video's clock
// (ctx time at the first video frame → t=0), encoded with AudioEncoder (AAC, else Opus) and muxed next to the H.264 track
// (js/recorder.js). The MediaRecorder fallback uses sfx.recStream() instead (a live MediaStream audio track).
import sfx from './sfx.js?v=bk202612180906';

const WORKLET = `class AoaRecTap extends AudioWorkletProcessor {
  constructor() { super(); this.on = true; this.n = 0; this.L = new Float32Array(2048); this.R = new Float32Array(2048); this.t = 0;
    this.port.onmessage = (e) => { if (e.data === 'stop') { this.flush(); this.on = false; } }; }
  flush() { if (!this.n) return; const L = this.L.slice(0, this.n), R = this.R.slice(0, this.n); this.port.postMessage({ t: this.t, L, R }, [L.buffer, R.buffer]); this.n = 0; }
  process(inputs) {
    const i = inputs[0], m = 128;
    if (this.n === 0) this.t = currentTime;
    if (i && i.length) { this.L.set(i[0], this.n); this.R.set(i[1] || i[0], this.n); } else { this.L.fill(0, this.n, this.n + m); this.R.fill(0, this.n, this.n + m); }
    this.n += m; if (this.n >= 2048) this.flush();
    return this.on;
  }
}
registerProcessor('aoa-rec-tap', AoaRecTap);`;
let moduleP = null;

// AAC-LC only (needs a platform encoder). [2026-10-31] Opus-in-MP4 dropped: X does not process it. No AAC encoder → the
// recorder writes a silent AAC track instead (js/recorder.js), so the file always uploads.
export async function pickAudioCodec(sampleRate, numberOfChannels = 2) {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return null;
  for (const [mux, codec] of [['aac', 'mp4a.40.2']]) {
    const config = { codec, sampleRate, numberOfChannels, bitrate: 160000 };
    try { const s = await AudioEncoder.isConfigSupported(config); if (s?.supported) return { mux, config: { ...config, ...(s.config || {}) } }; } catch {}
  }
  return null;
}

// Starts tapping the SFX bus. Resolves null when there is no running AudioContext / AudioWorklet (or audio is muted).
export async function startRecAudio() {
  if (sfx.muted) return null;
  const ctx = sfx.ctx; if (!ctx) return null;
  if (ctx.state !== 'running') { try { await ctx.resume(); } catch {} }
  if (ctx.state !== 'running' || !ctx.audioWorklet) return null;
  try {
    moduleP ||= ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })));
    await moduleP;
  } catch (e) { moduleP = null; console.warn('[aoa] rec audio worklet failed', e); return null; }
  const tap = sfx.recTap(); if (!tap) return null;
  const node = new AudioWorkletNode(ctx, 'aoa-rec-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
  const sink = ctx.createGain(); sink.gain.value = 0; node.connect(sink).connect(ctx.destination);   // keeps the worklet pulled by the graph
  tap.connect(node);
  const blocks = []; let t0 = null, stopped = false;
  node.port.onmessage = (e) => blocks.push(e.data);
  return {
    sampleRate: ctx.sampleRate,
    mark() { t0 = ctx.currentTime; },                    // call at the first video frame (video t = 0)
    // stop and return planar PCM [L, R] covering exactly `seconds` from the mark (zero-padded where nothing was captured)
    async stop(seconds) {
      if (!stopped) { stopped = true; node.port.postMessage('stop'); await new Promise((r) => setTimeout(r, 80)); try { tap.disconnect(node); } catch {} node.disconnect(); sink.disconnect(); }
      const sr = ctx.sampleRate, N = Math.max(1, Math.round(seconds * sr)), L = new Float32Array(N), R = new Float32Array(N);
      const base = t0 ?? (blocks[0]?.t || 0);
      let peak = 0;
      for (const b of blocks) {
        const off = Math.round((b.t - base) * sr);
        for (let k = 0; k < b.L.length; k++) { const j = off + k; if (j < 0 || j >= N) continue; L[j] = b.L[k]; R[j] = b.R[k]; const a = Math.abs(b.L[k]); if (a > peak) peak = a; }
      }
      console.info(`[aoa] rec audio ${blocks.length} blocks, ${(blocks.length * 2048 / sr).toFixed(2)} s captured, peak ${peak.toFixed(3)}, ${sr} Hz`);
      return { L, R, sampleRate: sr, peak };
    },
  };
}
