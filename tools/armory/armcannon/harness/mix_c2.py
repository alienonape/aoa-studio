#!/usr/bin/env python3
"""Offline mix of the SFX events logged during the deterministic capture (same files, gains, offsets and timing the game used)."""
import json, sys, subprocess, numpy as np, glob
SR = 48000; ROOT = '/workspace/alienonape/armory_2026-10-30/'
runs = [json.load(open(f)) for f in glob.glob('/workspace/armvid/frames_c2/run_*.json')]
run = max(runs, key=lambda r: r['last']); FPS = run['fps']
INTRO, OUTRO = float(sys.argv[1]), float(sys.argv[2]); NF = int(sys.argv[3])
dur = INTRO + NF / FPS + OUTRO; out = np.zeros(int(dur * SR) + SR)
cache = {}
def load(u):
    if u not in cache:
        raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', ROOT + u, '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'])
        cache[u] = np.frombuffer(raw, np.float32).astype(float)
    return cache[u]
LOOPS = {'assets/sfx/ar_amb.mp3': (0.026, 8.026)}
def place(u, t, gain=1.0, offset=0.0, loop=False, fi=0.0, stop=None, sfade=0.25):
    x = load(u)
    if loop:
        a, b = LOOPS.get(u, (0, len(x) / SR)); seg = x[int(a * SR):int(b * SR)]
        end = (stop if stop is not None else dur) - t; n = int(max(0, end) * SR)
        x = np.concatenate([x[:int(a * SR)]] + [seg] * (n // len(seg) + 2))[:n + int(a * SR)]
    x = x[int(offset * SR):].copy()
    if fi > 0: k = min(len(x), int(fi * SR)); x[:k] *= np.linspace(0, 1, k)
    if stop is not None:
        e = int((stop - t) * SR); f = int(sfade * SR); s0 = max(0, e - f)
        if e < len(x): x = x[:max(e, 0)]
        if s0 < len(x): x[s0:] *= np.linspace(1, 0, len(x) - s0)
    i = int(t * SR)
    if i < 0: x = x[-i:]; i = 0
    m = min(len(x), len(out) - i)
    if m > 0: out[i:i + m] += x[:m] * gain
n = 0
for e in run['sfx']:
    t = e['t'] + INTRO
    if e['t'] > NF / FPS + 0.5: continue
    place(e['url'], t, e['gain'], e['offset'], e['loop'], e['fi'], None if e['stop'] is None else e['stop'] + INTRO, 1.0 if 'amb' in e['url'] else 0.25); n += 1
# card stingers (game SFX): arrival whoosh on the intro logo, UI confirm + out-whoosh on the outro
place('assets/sfx/ar_tp_in.mp3', 0.05, 0.55)
place('assets/sfx/ar_ui_pick.mp3', INTRO + NF / FPS + 0.15, 0.5)
out = out[:int(dur * SR)]
pk = np.abs(out).max(); print('events', n, 'peak', round(pk, 3), 'dur', round(dur, 2))
out = np.tanh(out * 1.1) / np.tanh(1.1) * 0.9 if pk > 0.9 else out / max(pk, 1e-9) * 0.89
st = np.stack([out, out], 1).astype(np.float32)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '/workspace/armvid/mix_c.wav'], input=st.tobytes(), check=True)
