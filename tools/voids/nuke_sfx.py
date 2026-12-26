#!/usr/bin/env python3
"""The Voids NUKE emote SFX: ORIGINAL, procedurally synthesized (numpy/scipy), no samples.
Writes assets/sfx/nuke_{rumble,boom,glitch,debris,wind}.mp3 (44.1 kHz mono, ffmpeg libmp3lame).
The glitch crackles follow NUKE_BURSTS from js/voids_nuke.js (read through node) so they land on the UI glitch bursts.
Usage: python3 tools/voids/nuke_sfx.py  (from the site root)"""
import json, subprocess, os, numpy as np
from scipy.signal import butter, sosfilt
SR = 44100
rng = np.random.default_rng(20261027)
M = json.loads(subprocess.check_output(['node', '-e', "import('./js/voids_nuke.js').then(m=>console.log(JSON.stringify({N:m.NUKE,B:m.NUKE_BURSTS,C:m.NUKE_CUES})))"]))
N, BURSTS, CUES = M['N'], M['B'], M['C']
cue = {k: t for t, k, g in CUES}
def T(d): return np.arange(int(d * SR)) / SR
def lp(x, f, o=4): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=4): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=3): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x)
def norm(x, peak=0.9): return x / (np.max(np.abs(x)) + 1e-9) * peak
def fade(x, i=0.01, o=0.05):
    n = len(x); a = np.ones(n); ni, no = int(i * SR), int(o * SR)
    if ni: a[:ni] = np.linspace(0, 1, ni)
    if no: a[-no:] *= np.linspace(1, 0, no)
    return x * a
def sat(x, k=2.0): return np.tanh(k * x) / np.tanh(k)
def save(name, x):
    os.makedirs('assets/sfx', exist_ok=True); wav = f'/tmp/{name}.wav'
    import wave
    y = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with wave.open(wav, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(y.tobytes())
    subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '128k', f'assets/sfx/{name}.mp3'])
    print(name, f'{len(x)/SR:.2f}s')

# 1) rumble build: from the rumble cue to the boom; deep brown-noise rumble + sub swell, sucked in just before the blast
d = N['BOOM'] - cue['rumble'] + 0.12; t = T(d)
brown = np.cumsum(rng.standard_normal(len(t))); brown = hp(brown, 18); brown = lp(brown, 140)
sub = np.sin(2 * np.pi * np.cumsum(32 + 22 * (t / d) ** 2) / SR)
env = (t / d) ** 1.6; env[-int(0.12 * SR):] *= np.linspace(1, 0.05, int(0.12 * SR))   # brief "inhale" right before the boom
crack = bp(rng.standard_normal(len(t)), 300, 1200) * (rng.random(len(t)) < 0.0009) * 6
rumble = norm(sat(norm(brown) * 0.8 + sub * 0.6, 1.5) * env + lp(crack, 2000) * env * 0.3, 0.85)
save('nuke_rumble', fade(rumble, 0.3, 0.02))

# 2) boom: crack transient + sub drop + long rolling tail
d = 5.0; t = T(d)
wn = rng.standard_normal(len(t))
trans = hp(wn, 900) * np.exp(-t / 0.035) * 1.2
body = lp(wn, 900) * np.exp(-t / 0.35)
sub = np.sin(2 * np.pi * np.cumsum(70 * np.exp(-t / 0.5) + 24) / SR) * np.exp(-t / 1.4)
roll = lp(np.cumsum(rng.standard_normal(len(t))), 220); roll = hp(roll, 20); roll = norm(roll) * (1 - np.exp(-t / 0.08)) * np.exp(-t / 1.6)
amod = 1 + 0.35 * np.sin(2 * np.pi * 3.1 * t + 1) * np.sin(2 * np.pi * 1.3 * t)     # rolling thunder
boom = sat(trans * 0.6 + body * 0.9 + sub * 1.1 + roll * 0.9 * amod, 2.2)
save('nuke_boom', fade(norm(boom, 0.95), 0.001, 0.4))

# 3) glitch crackles on the UI glitch bursts (t0 = glitch cue)
t0 = cue['glitch']; d = max(s + l for s, l, k in BURSTS) - t0 + 0.25; t = T(d); g = np.zeros(len(t))
for i, (s, l, k) in enumerate(BURSTS):
    a, n = int((s - t0) * SR), int(l * SR); seg = np.zeros(n)
    # bit-crushed noise + stuttered square chirps + digital clicks
    nz = rng.standard_normal(n); hold = max(2, int(SR / (1800 + 2500 * rng.random())))
    nz = np.repeat(nz[::hold], hold)[:n]; nz = np.round(nz * 3) / 3
    tt = np.arange(n) / SR; f0 = 300 + 1600 * rng.random()
    sq = np.sign(np.sin(2 * np.pi * (f0 + 900 * np.sin(2 * np.pi * 23 * tt)) * tt))
    gate = (np.sin(2 * np.pi * (35 + 40 * rng.random()) * tt) > -0.2).astype(float)
    clicks = (rng.random(n) < 0.004) * rng.choice([-1, 1], n) * 2.5
    seg = (0.6 * nz + 0.35 * sq * gate + clicks) * k
    seg *= np.minimum(1, np.minimum(tt / 0.004, (l - tt) / 0.01))
    g[a:a + n] += seg[:max(0, min(n, len(g) - a))]
g = hp(g, 250) + 0.08 * hp(rng.standard_normal(len(t)), 3000) * (np.abs(g) > 0.01)
save('nuke_glitch', fade(norm(sat(g, 1.5), 0.8), 0.001, 0.05))

# 4) debris: rocks / wood / metal raining down and rattling (starts with the shockwave)
d = 3.2; t = T(d); db = np.zeros(len(t))
for i in range(170):
    s = rng.gamma(1.6, 0.42); s = min(s, d - 0.3); a = int(s * SR); dur = 0.03 + 0.25 * rng.random(); n = int(dur * SR); tt = np.arange(n) / SR
    kind = rng.random(); nz = rng.standard_normal(n)
    if kind < 0.55: x = bp(nz, 120 + 300 * rng.random(), 900 + 1500 * rng.random()) * np.exp(-tt / (0.02 + 0.05 * rng.random()))   # rock thud / crack
    elif kind < 0.85: x = bp(nz, 1500, 6000) * np.exp(-tt / 0.012)                                                                 # gravel tick
    else: f = 600 + 2400 * rng.random(); x = (np.sin(2 * np.pi * f * tt) + 0.5 * np.sin(2 * np.pi * f * 2.76 * tt)) * np.exp(-tt / 0.08) * 0.5   # metal clank
    amp = (0.2 + 0.8 * rng.random()) * np.exp(-s / 1.4)
    db[a:a + n] += x[:max(0, min(n, len(db) - a))] * amp
hiss = lp(hp(rng.standard_normal(len(t)), 400), 5000) * np.exp(-t / 0.9) * 0.15
save('nuke_debris', fade(norm(db + hiss, 0.85), 0.002, 0.3))

# 5) wind: low, hollow, slowly breathing wind for the reveal → near-silence
d = 4.8; t = T(d)
wn = rng.standard_normal(len(t))
w1 = bp(wn, 180, 700) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.23 * t + 0.4))
w2 = bp(rng.standard_normal(len(t)), 600, 1600) * 0.35 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.41 * t + 2))
env = np.minimum(1, t / 1.0) * np.exp(-np.maximum(0, t - 1.8) / 1.4)
save('nuke_wind', fade(norm((w1 + w2) * env, 0.5), 0.2, 0.6))
