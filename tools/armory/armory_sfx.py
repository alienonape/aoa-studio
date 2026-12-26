#!/usr/bin/env python3
"""[2026-10-30] Armory v1 SFX, all ORIGINAL + procedurally synthesized (numpy/scipy, fixed seeds), in the sound language
of the AoA GLOBAL EMERGENCY ALERT teaser (tools/voids/emergency_sfx.py): same room verb, same glitch grains (em_glitch.mp3).
Writes assets/sfx/ar_*.mp3 (new names: /assets is cached immutable). Run from the site root."""
import numpy as np, subprocess, scipy.signal as ss
SR = 44100
rng = np.random.default_rng(30)
def lp(x, fc, o=2): b, a = ss.butter(o, min(fc, SR / 2 * 0.98) / (SR / 2)); return ss.lfilter(b, a, x)
def hp(x, fc, o=2): b, a = ss.butter(o, fc / (SR / 2), 'high'); return ss.lfilter(b, a, x)
def bp(x, f1, f2, o=2): b, a = ss.butter(o, [f1 / (SR / 2), f2 / (SR / 2)], 'band'); return ss.lfilter(b, a, x)
def T(d): return np.arange(int(d * SR)) / SR
def env(t, a, d): return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / d)
def ir(dur, dec, seed):
    r = np.random.default_rng(seed); m = int(dur * SR); x = np.arange(m) / SR
    return lp(r.standard_normal(m), 6000) * np.exp(-x / dec) * 0.02
def verb(x, dec=0.45, wet=0.35): w = ss.fftconvolve(x, ir(2.0, dec, 1)); p = np.concatenate([x, np.zeros(len(w) - len(x))]); return p + wet * w
def norm(x, peak=0.89): return x / (np.abs(x).max() + 1e-9) * peak
def fade(x, fo=0.02): x = x.copy(); b = int(fo * SR); x[-b:] *= np.linspace(1, 0, b); return x
def load(path):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', path, '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'])
    return np.frombuffer(raw, np.float32).astype(float)
def write(name, x, peak=0.89):
    x = norm(fade(x), peak).astype(np.float32)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '128k', f'assets/sfx/{name}.mp3'], input=x.tobytes(), check=True)
    print(name, round(len(x) / SR, 2), 's')
GL = load('assets/sfx/em_glitch.mp3')

# gunshot: transient crack + body thump + sub + bunker slap-back (sci-fi rifle, punchy, short)
t = T(0.9); n = rng.standard_normal(len(t))
crack = hp(n, 1800) * env(t, 0.0005, 0.018)
body = lp(n, 1400) * env(t, 0.001, 0.06)
sub = np.sin(2 * np.pi * (140 * np.exp(-t * 18) + 45) * t) * env(t, 0.001, 0.09)
zap = np.sin(2 * np.pi * np.cumsum(1900 * np.exp(-t * 30) + 300) / SR) * env(t, 0.0005, 0.03) * 0.35
shot = crack * 1.0 + body * 0.8 + sub * 1.1 + zap
write('ar_shot', verb(shot, 0.35, 0.5)[:int(0.9 * SR)])

# hit: metal target ping (inharmonic partials) + small thud
t = T(0.8); ping = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in [(1240, 1, 0.22), (1873, 0.6, 0.15), (2911, 0.4, 0.09), (3620, 0.25, 0.06)])
thud = lp(rng.standard_normal(len(t)), 600) * env(t, 0.001, 0.03)
write('ar_hit', verb(ping * 0.6 + thud * 0.8, 0.3, 0.3)[:int(0.8 * SR)], 0.7)

# reload: two mechanical clicks + slide
t = T(0.75); out = np.zeros(len(t))
def click(at, f, g):
    i = int(at * SR); tt = T(0.05); c = bp(rng.standard_normal(len(tt)), f, f * 2.2) * env(tt, 0.0003, 0.008) + np.sin(2 * np.pi * f * 0.6 * tt) * env(tt, 0.0005, 0.012) * 0.4
    out[i:i + len(c)] += c * g
click(0.02, 2200, 0.8); slide_t = T(0.18); out[int(0.18 * SR):int(0.18 * SR) + len(slide_t)] += bp(rng.standard_normal(len(slide_t)), 900, 4000) * np.sin(np.pi * slide_t / 0.18) * 0.25
click(0.42, 1600, 1.0); click(0.5, 3000, 0.7)
write('ar_reload', verb(out, 0.25, 0.25)[:int(0.75 * SR)], 0.7)

# jump: short airy whoosh up
t = T(0.45); n = rng.standard_normal(len(t)); f = 500 + 2200 * (t / 0.45)
w = np.zeros(len(t)); seg = 1024
for i in range(0, len(t), seg): w[i:i + seg] = bp(n[i:i + seg], f[i] * 0.7, min(f[i] * 1.6, 19000), 1)
write('ar_jump', w * np.sin(np.pi * t / 0.45) ** 1.5, 0.5)

# teleport: rising whoosh → bright flash zing + teaser glitch grains (out); reversed for arrival (in)
t = T(1.4); n = rng.standard_normal(len(t)); sweep = 300 * (12 ** (t / 1.1))
w = np.zeros(len(t)); seg = 512
for i in range(0, len(t), seg): w[i:i + seg] = bp(n[i:i + seg], min(sweep[i], 15000) * 0.6, min(sweep[i] * 1.5, 20000), 1)
wenv = np.where(t < 1.1, (t / 1.1) ** 2, np.exp(-(t - 1.1) / 0.06))
zing = np.sin(2 * np.pi * np.cumsum(600 * (8 ** np.clip((t - 0.9) / 0.25, 0, 1))) / SR) * np.where(t > 0.9, np.exp(-np.maximum(0, t - 1.12) / 0.12), 0) * 0.5
flash = hp(n, 3000) * np.exp(-np.maximum(0, t - 1.1) / 0.05) * (t > 1.1)
sub = np.sin(2 * np.pi * 55 * t) * np.exp(-np.maximum(0, t - 1.1) / 0.25) * (t > 1.1) * 0.8
x = w * wenv * 0.9 + zing + flash * 0.9 + sub
gi = int(1.12 * SR)
for k in range(5):   # glitch stutter grains from the teaser file
    s = int((0.3 + 0.37 * k) * SR) % (len(GL) - 4000); g = GL[s:s + 2600] * np.hanning(2600)
    j = gi + k * 2400; m = min(len(g), len(x) - j)
    if m > 0: x[j:j + m] += g[:m] * 0.8
x = verb(x, 0.5, 0.45)[:int(1.9 * SR)] if len(verb(x)) > int(1.9 * SR) else verb(x, 0.5, 0.45)
write('ar_tp_out', x)
# arrival: flash first, then a falling whoosh settling (time-reversed sweep, own seed)
t = T(1.2); n = rng.standard_normal(len(t)); sweep = 9000 * (0.06 ** (t / 1.0))
w = np.zeros(len(t))
for i in range(0, len(t), seg): w[i:i + seg] = bp(n[i:i + seg], max(sweep[i] * 0.6, 60), min(sweep[i] * 1.5, 20000), 1)
x = hp(n, 2500) * env(t, 0.001, 0.05) * 1.0 + w * env(t, 0.01, 0.35) * 0.9 + np.sin(2 * np.pi * (90 * np.exp(-t * 4) + 40) * t) * env(t, 0.002, 0.3) * 0.9
for k in range(3):
    s = int((1.1 + 0.29 * k) * SR) % (len(GL) - 4000); g = GL[s:s + 2200] * np.hanning(2200); j = int(0.01 * SR) + k * 2000
    x[j:j + len(g)] += g * 0.6
write('ar_tp_in', verb(x, 0.5, 0.45)[:int(1.6 * SR)])

# emote wheel: soft UI blip (open) + select confirm
t = T(0.12); write('ar_ui_open', np.sin(2 * np.pi * (700 + 500 * t / 0.12) * t) * env(t, 0.003, 0.04), 0.35)
t = T(0.25); write('ar_ui_pick', (np.sin(2 * np.pi * 1320 * t) + 0.5 * np.sin(2 * np.pi * 1980 * t)) * env(t, 0.002, 0.07), 0.4)
# dry fire (empty mag)
t = T(0.12); write('ar_dry', bp(rng.standard_normal(len(t)), 2500, 6000) * env(t, 0.0003, 0.01), 0.5)

# bunker ambience: seamless 8 s loop (every component periodic in 8 s): mains hum + vent air + far-off two-tone alert whoop
L = 8.0; t = T(L); r2 = np.random.default_rng(88)
hum = sum(a * np.sin(2 * np.pi * f * t + p) for f, a, p in [(50, 1, 0), (100, 0.5, 1.1), (150, 0.22, 2.0), (200, 0.1, 0.4)]) * (0.85 + 0.15 * np.sin(2 * np.pi * t / L))
air = lp(hp(np.tile(r2.standard_normal(int(L * SR)), 3), 120), 900)[int(L * SR):2 * int(L * SR)]   # filtered with warm-up → circular
air = air[:len(t)]
wh = np.zeros(len(t))
for k in range(2):   # one whoop per 4 s, low and distant
    tt = (t - 4 * k) % L; on = (tt < 1.6); f = 520 + 260 * np.sin(np.pi * np.clip(tt / 1.6, 0, 1))
    ph = 2 * np.pi * np.cumsum(f) / SR; wh += np.sin(ph) * on * np.sin(np.pi * np.clip(tt / 1.6, 0, 1)) ** 2
wh = lp(wh, 1400)
amb = hum * 0.35 + air * 0.5 + wh * 0.12
amb = amb / (np.abs(amb).max() + 1e-9) * 0.6
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '128k', 'assets/sfx/ar_amb.mp3'], input=amb.astype(np.float32).tobytes(), check=True)
print('ar_amb', L, 's (mp3: loop it from ~0.026 s for 8 s to skip the encoder delay)')
