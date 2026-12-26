#!/usr/bin/env python3
"""NUKE launch-button SFX (original, synthesized): plastic latch click (cover snaps open), cover drop (closes),
heavy button clunk, two-tone alarm. Writes assets/sfx/nukebtn_{latch,drop,clunk,alarm}.mp3. Run from the site root."""
import numpy as np, sys, os
import json, subprocess, os
from scipy.signal import butter, sosfilt
SR = 44100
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
rng = np.random.default_rng(1027)
def env(t, a, d): return np.where(t < a, t / max(a, 1e-6), np.exp(-(t - a) / d))
def click(t0, dur, f1, f2, k):   # short plastic tick: band-limited noise + resonant body
    t = T(dur); n = bp(rng.standard_normal(len(t)), f1, f2) * env(t, 0.0004, k)
    body = np.sin(2 * np.pi * (f1 * 0.6) * t) * env(t, 0.0003, k * 1.6) * 0.5
    out = np.zeros(int((t0 + dur) * SR)); out[int(t0 * SR):int(t0 * SR) + len(t)] += n + body; return out
def mix(*xs):
    n = max(len(x) for x in xs); o = np.zeros(n)
    for x in xs: o[:len(x)] += x
    return o
# latch: two quick plastic ticks + a hollow hinge knock
lt = T(0.32); knock = np.sin(2 * np.pi * 420 * lt) * env(lt, 0.001, 0.035) * 0.35 + lp(rng.standard_normal(len(lt)), 1800) * env(lt, 0.001, 0.02) * 0.3
latch = mix(click(0, 0.08, 2500, 7500, 0.006) * 1.0, click(0.028, 0.1, 1800, 6000, 0.01) * 0.8, knock)
save('nukebtn_latch', fade(sat(norm(latch, 0.85), 1.4), 0, 0.05))
# drop: cover falls shut — soft thud + rattle
dt = T(0.4); thud = lp(rng.standard_normal(len(dt)), 600) * env(dt, 0.002, 0.05) + np.sin(2 * np.pi * 180 * dt) * env(dt, 0.001, 0.06) * 0.6
drop = mix(thud, click(0.01, 0.08, 2000, 6000, 0.008) * 0.6, click(0.07, 0.06, 2500, 6500, 0.006) * 0.25)
save('nukebtn_drop', fade(norm(drop, 0.7), 0, 0.08))
# clunk: heavy button bottoming out — metal impact + spring buzz + low body
ct = T(0.6); low = np.sin(2 * np.pi * (75 + 40 * np.exp(-ct / 0.03)) * ct) * env(ct, 0.002, 0.12)
metal = sum(np.sin(2 * np.pi * f * ct) * env(ct, 0.0005, d) * a for f, d, a in [(1130, 0.05, 0.25), (1730, 0.035, 0.18), (2650, 0.02, 0.12)])
imp = lp(rng.standard_normal(len(ct)), 3000) * env(ct, 0.0005, 0.012) * 0.9
spring = np.sin(2 * np.pi * 310 * ct) * np.sin(2 * np.pi * 23 * ct) * env(ct, 0.01, 0.09) * 0.12
clunk = mix(click(0, 0.05, 1500, 5000, 0.004) * 0.5, np.concatenate([np.zeros(int(0.035 * SR)), low + metal + imp + spring]))
save('nukebtn_clunk', fade(sat(norm(clunk, 0.95), 1.8), 0, 0.1))
# alarm: klaxon-ish two-tone square-ish, 3 pulses (~1.6 s)
at = T(1.65); f = np.where((at * 2.4) % 1 < 0.5, 880, 660); ph = 2 * np.pi * np.cumsum(f) / SR
tone = sat(np.sin(ph) + 0.3 * np.sin(3 * ph), 2.5) * (0.6 + 0.4 * ((at * 2.4) % 0.5 < 0.42))
alarm = bp(tone, 400, 5000) * np.minimum(1, at / 0.02) * np.where(at > 1.45, np.maximum(0, 1 - (at - 1.45) / 0.2), 1)
save('nukebtn_alarm', norm(alarm, 0.55))
