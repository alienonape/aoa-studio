#!/usr/bin/env python3
"""Offline mix of the NUKE SFX cues (NUKE_CUES, same gains as in Studio) → wav for the preview video. Run from the site root."""
import json, subprocess, sys, numpy as np
SR = 44100
M = json.loads(subprocess.check_output(['node', '-e', "import('./js/voids_nuke.js').then(m=>console.log(JSON.stringify({C:m.NUKE_CUES,F:m.NUKE_SFX_FILES})))"]))
dur = float(sys.argv[2]) if len(sys.argv) > 2 else 9.0
out = np.zeros(int(dur * SR) + SR)
for t, k, g in M['C']:
    raw = subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-i', M['F'][k], '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'])
    x = np.frombuffer(raw, np.int16).astype(np.float64) / 32768 * g
    a = int(t * SR); n = min(len(x), len(out) - a); out[a:a + n] += x[:n]
out = out[:int(dur * SR)]
pk = np.max(np.abs(out)); out = np.tanh(out * 1.05) * 0.97   # soft limiter (boom + glitch + debris overlap)
out[-int(0.3 * SR):] *= np.linspace(1, 0, int(0.3 * SR))
import wave
with wave.open(sys.argv[1], 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 32767).astype(np.int16).tobytes())
print('peak', pk)
