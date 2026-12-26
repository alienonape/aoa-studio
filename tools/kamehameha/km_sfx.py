# Kamehameha SFX (ORIGINAL, procedural; numpy only, no samples, no AI): km_charge (hum + crackle swell, 2.6 s) and
# km_fire (blast thump + whoosh + roaring beam with tremolo, 3.2 s). Writes assets/sfx/km_*.mp3 (44.1 kHz mono) via ffmpeg.
import numpy as np, subprocess, os, wave
SR = 44100
rng = np.random.default_rng(5813656)
def lp(x, a):  # one-pole low-pass, a in (0,1): higher = brighter
    y = np.empty_like(x); acc = 0.0
    for i in range(len(x)): acc += a * (x[i] - acc); y[i] = acc
    return y
def bp(x, f, q=4.0):  # simple biquad band-pass (RBJ), constant f
    w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); b0, b2 = al, -al; a0, a1, a2 = 1 + al, -2 * np.cos(w), 1 - al
    y = np.zeros_like(x); x1 = x2 = y1 = y2 = 0.0
    for i in range(len(x)):
        v = (b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2, x1 = x1, x[i]; y2, y1 = y1, v; y[i] = v
    return y
def env(n, a, r):
    e = np.ones(n); ia, ir = int(a * SR), int(r * SR); e[:ia] = np.linspace(0, 1, ia) ** 2; e[n - ir:] *= np.linspace(1, 0, ir) ** 1.5; return e
def write(name, x, pk=0.89):
    x = x / (np.max(np.abs(x)) + 1e-9) * pk
    tmp = f'/tmp/{name}.wav'
    with wave.open(tmp, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype('<i2').tobytes())
    out = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'sfx', f'{name}.mp3')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-ac', '1', '-ar', '44100', '-b:a', '96k', out], check=True); print('wrote', out)
# ── charge: rising hum (sub + harmonics, pitch 70 → 150 Hz), a rising band of airy noise, and electric crackles that get denser
T = 2.6; n = int(T * SR); t = np.arange(n) / SR; u = t / T
f0 = 70 + 80 * u ** 1.6; ph = 2 * np.pi * np.cumsum(f0) / SR
hum = np.sin(ph) + 0.5 * np.sin(2 * ph + 0.3) + 0.28 * np.sin(3 * ph + 1.1) + 0.12 * np.sign(np.sin(4 * ph)) * 0.5
hum *= 0.55 * (0.35 + 0.65 * u) * (1 + 0.12 * np.sin(2 * np.pi * (5 + 9 * u) * t))
air = rng.standard_normal(n); air = lp(air, 0.25) - lp(air, 0.03); air *= 0.6 * u ** 1.3
crk = np.zeros(n)
for k in range(int(70)):
    at = (rng.random() ** 0.55) * (T - 0.1); i0 = int(at * SR); L = int((0.004 + 0.012 * rng.random()) * SR)
    burst = rng.standard_normal(L) * np.exp(-np.linspace(0, 6, L)); crk[i0:i0 + L] += burst * (0.3 + 0.7 * at / T)
crk = crk - lp(crk, 0.2)
charge = (hum + air + 0.55 * crk) * env(n, 0.25, 0.18)
write('km_charge', charge, 0.6)
# ── fire: low thump + bright whoosh on the shot, then a sustained roar (filtered noise + detuned saws, tremolo) that fades
T = 3.2; n = int(T * SR); t = np.arange(n) / SR
thump = np.sin(2 * np.pi * np.cumsum(110 * np.exp(-t * 7) + 38) / SR) * np.exp(-t * 6.5) * 1.2
nz = rng.standard_normal(n); whoosh = (nz - lp(nz, 0.08)) * np.exp(-t * 5) * np.minimum(1, t / 0.015) * 0.9
roar_n = lp(rng.standard_normal(n), 0.12); roar_n = roar_n - lp(roar_n, 0.01)
saw = lambda f: 2 * ((t * f) % 1) - 1
roar = roar_n * 1.6 + 0.22 * lp(saw(92) + saw(93.7) + 0.6 * saw(138.5), 0.15)
roar *= (0.78 + 0.14 * np.sin(2 * np.pi * 11 * t) + 0.08 * np.sin(2 * np.pi * 23.3 * t)) * np.minimum(1, t / 0.12)
sus = np.where(t < 2.5, 1.0, np.clip(1 - (t - 2.5) / 0.65, 0, 1) ** 1.6)
fire = (thump + whoosh + roar * 0.75 * sus) * env(n, 0.004, 0.08)
write('km_fire', fire, 0.8)
