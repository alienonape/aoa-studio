#!/usr/bin/env python3
"""[2026-10-30] NUKE SFX in the sound language of the AoA GLOBAL EMERGENCY ALERT teaser (teaser_emergency_2026-10-27,
tools/audio_v2.py + audio_v4.py, approved v4 master). Same synthesis recipes and constants, re-rendered as one-shot cues
for the Studio emote:  alarm = the teaser's alternating 932/698 Hz alarm through the 'TV speaker' room;  launch = the
teaser's text-slam impact (sub drop + metal + transient) on top of the button clunk;  rumble = the teaser's tension drone +
accelerating pulses + riser, ending in the reverse suck + 2-frame dropout before the cut;  boom = the teaser's BRAAM
(filter-opening saw stack + sub drop + crack, long verb) layered on the original detonation;  glitch = the teaser's digital
stutters (grains of nuke_glitch.mp3, exactly like the teaser) on the NUKE_BURSTS + the pitch-dropping alarm fragment from the
teaser breakup;  wind = static hiss of 'signal lost' clearing into the teaser's calm Studio bed, over the original wind.
Writes assets/sfx/em_*.mp3 (new names: /assets is cached immutable). Run from the site root.  Deterministic (fixed seeds)."""
import numpy as np, subprocess, json, os, sys, scipy.signal as ss
SR = 44100
rng = np.random.default_rng(21)
def lp(x, fc, o=2): b, a = ss.butter(o, min(fc, SR / 2 * 0.98) / (SR / 2)); return ss.lfilter(b, a, x)
def hp(x, fc, o=2): b, a = ss.butter(o, fc / (SR / 2), 'high'); return ss.lfilter(b, a, x)
def bp(x, f1, f2, o=2): b, a = ss.butter(o, [f1 / (SR / 2), f2 / (SR / 2)], 'band'); return ss.lfilter(b, a, x)
def T(d): return np.arange(int(d * SR)) / SR
def fade(x, fi=0.005, fo=0.02):
    x = x.copy(); a = int(fi * SR); b = int(fo * SR)
    if a: x[:a] *= np.linspace(0, 1, a)
    if b: x[-b:] *= np.linspace(1, 0, b)
    return x
def ir(dur, dec, seed):
    r = np.random.default_rng(seed); m = int(dur * SR); x = np.arange(m) / SR
    return lp(r.standard_normal(m), 6000) * np.exp(-x / dec) * 0.02
IRL = ir(3.5, 0.7, 1)
def verb(x, wet=0.5, tail=True):   # mono version of the teaser room (L impulse)
    w = ss.fftconvolve(x, IRL); pad = np.concatenate([x, np.zeros(len(w) - len(x))]); y = pad + wet * w
    return y if tail else y[:len(x)]
def load(path):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', path, '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'])
    return np.frombuffer(raw, np.float32).astype(float)
def put(buf, x, at, g=1.0):
    i = int(at * SR); m = min(len(x), len(buf) - i)
    if m > 0: buf[i:i + m] += x[:m] * g
def norm(x, peak=0.89): return x / (np.abs(x).max() + 1e-9) * peak
GL = load('assets/sfx/nuke_glitch.mp3')                     # the teaser's glitch grains come from this same file
ALARM_HI, ALARM_LO, ALARM_SEG = 932.0, 698.0, 0.25         # teaser timeline_v2: original alternating tone (not EAS)
def alarm(dur, start_hi=True):
    t = T(dur); seg = (t // ALARM_SEG).astype(int); fq = np.where(seg % 2 == (0 if start_hi else 1), ALARM_HI, ALARM_LO)
    ph = 2 * np.pi * np.cumsum(fq) / SR
    tone = np.tanh(2.0 * (np.sin(ph) + 0.3 * np.sin(3 * ph) + 0.15 * np.sin(5 * ph))); tone = bp(tone, 300, 5000)
    return fade(verb(tone, 0.35)[:len(t)], 0.004, 0.08)
def stutter(dur, grain, amp, r):
    m = int(dur * SR); gsz = int(grain * SR); s = r.integers(0, len(GL) - gsz)
    piece = GL[s:s + gsz] * np.hanning(gsz) ** 0.2
    hold = int(r.integers(6, 40)); nzz = np.repeat(r.uniform(-1, 1, gsz // hold + 1), hold)[:gsz]
    piece = np.round((piece * 0.8 + nzz * 0.4) * 5) / 5
    rep = np.tile(piece, m // gsz + 1)[:m]
    if r.random() < 0.5: rep = rep * np.sign(np.sin(2 * np.pi * r.uniform(30, 90) * np.arange(m) / SR)).clip(0, 1)
    return fade(rep, 0.001, 0.004) * amp
def impact(amp=1.0, f=50, r=rng):
    x = T(2.2)
    sub = np.sin(2 * np.pi * np.cumsum(f * 0.6 + f * 1.4 * np.exp(-x * 8)) / SR) * np.exp(-x / 0.6) * np.minimum(x / 0.003, 1)
    metal = sum(np.sin(2 * np.pi * fq * x) * np.exp(-x / d) for fq, d in [(211, .5), (347, .35), (523, .25), (1290, .08)]) * 0.25
    tr = hp(r.standard_normal(len(x)), 2000) * np.exp(-x / 0.025) * 0.6
    y = verb(metal + tr, 0.8)[:len(x)] * 0.5 + sub; return y * amp
def braam(dur=5.5, r=rng):
    x = T(dur); envb = np.minimum(x / 0.01, 1) * np.exp(-x / 1.6)
    br = sum(ss.sawtooth(2 * np.pi * f * x * (1 + 0.003 * k)) * a for k, (f, a) in enumerate([(36.71, 1), (36.9, .8), (55.0, .7), (73.42, .6), (77.78, .35), (110, .3), (146.8, .2)]))
    cut = 200 + 1800 * np.exp(-x / 0.35); brf = np.zeros(len(x)); z = None
    for k in range(0, len(x), 1200):
        b_, a_ = ss.butter(2, cut[k] / (SR / 2)); seg, z = ss.lfilter(b_, a_, br[k:k + 1200], zi=z if z is not None else ss.lfilter_zi(b_, a_) * 0); brf[k:k + 1200] = seg
    brf = np.tanh(brf * 1.8) * envb
    subd = np.sin(2 * np.pi * np.cumsum(28 + 52 * np.exp(-x * 3)) / SR) * np.exp(-x / 2.2) * np.minimum(x / 0.004, 1)
    crack = hp(r.standard_normal(len(x)), 1500) * np.exp(-x / 0.04)
    return verb(brf * 0.7 + crack * 0.5, 0.9)[:len(x)] * 0.9 + subd * 1.3
def rev_hit(dur, body_f=80, r=rng):
    x = T(dur); hit = r.standard_normal(len(x)) * np.exp(-x / 0.25) + np.sin(2 * np.pi * body_f * x) * np.exp(-x / 0.4)
    return verb(lp(hit, 5000), 1.2)[:len(x)][::-1]
def calm_bed(dur, r):   # teaser section 1: the calm Studio ambience (room noise + soft pad + crickets)
    t = T(dur)
    pad = sum(np.sin(2 * np.pi * f * t + p) * a for f, a, p in [(110, .4, 0), (220, .5, 0), (261.63, .35, 1), (329.63, .3, 2), (392, .2, .5)])
    cr = np.sin(2 * np.pi * 4300 * t) * ((np.sin(2 * np.pi * 22 * t) > 0.3) * (np.sin(2 * np.pi * 1.6 * t) > 0.55))
    return lp(hp(r.standard_normal(len(t)), 150), 1800) * 0.09 + lp(pad, 1200) * 0.11 + lp(cr, 6000) * 0.02
def hiss(dur, r): return hp(r.standard_normal(int(dur * SR)), 900) * 0.22 + bp(r.standard_normal(int(dur * SR)), 2500, 7000) * 0.18

def build(sfx_dir='assets/sfx'):
    sys.path.insert(0, 'js'); M = json.loads(subprocess.check_output(['node', '-e', "import('./js/voids_nuke.js').then(m=>console.log(JSON.stringify({N:m.NUKE,B:m.NUKE_BURSTS})))"]))
    N, B = M['N'], M['B']; out = {}
    # ---- button: alarm (ARM window 3.6 s, stopped on push / disarm)
    out['em_alarm'] = norm(alarm(3.7), 0.8)
    # ---- launch: original clunk + teaser slam impact
    r = np.random.default_rng(54); x = np.zeros(int(2.3 * SR)); put(x, load(f'{sfx_dir}/nukebtn_clunk.mp3'), 0, 0.9); put(x, impact(0.9, r=r), 0.02)
    out['em_launch'] = norm(x, 0.9)
    # ---- rumble: cue 0.35 → boom (teaser tension drone + accelerating pulses + riser, reverse suck, 80 ms dropout)
    r = np.random.default_rng(120); d = N['BOOM'] - 0.35; t = T(d + 0.02); n = len(t)
    dr = sum(ss.sawtooth(2 * np.pi * f * t + p) * a for f, a, p in [(36.71, .6, 0), (73.42, .4, 1), (77.78, .25, 2), (110, .15, .3)])
    x = lp(dr, 280, 4) * 0.22 * np.clip(t / 0.5, 0, 1)
    pt, k = 0.08, 0
    while pt < d - 0.12:
        y = T(0.25); s = np.sin(2 * np.pi * (45 + 40 * np.exp(-y * 30)) * y) * np.exp(-y / 0.12) + hp(r.standard_normal(len(y)), 3000) * np.exp(-y / 0.01) * 0.15
        put(x, s, pt, 0.45 + 0.03 * k); pt += max(0.36 - 0.05 * k, 0.12); k += 1
    ri = np.zeros(n)
    for kk in range(5): ri += np.sin(2 * np.pi * np.cumsum(110 * 2 ** kk * 2 ** (t / d)) / SR) * np.exp(-((kk - 2) / 1.5) ** 2)
    x += ri * (t / d) ** 2 * 0.16 + hp(r.standard_normal(n), 2000) * 0.25 * (t / d) ** 2 * 0.16
    put(x, rev_hit(0.42, 60, r) * 0.22, d - 0.42 - 0.08)
    x[int((d - 0.08) * SR):] = 0                                          # the teaser's 2-frame dropout right before the cut
    out['em_rumble'] = fade(norm(x, 0.85), 0.05, 0.004)
    # ---- boom: teaser BRAAM + sub + crack over the original detonation
    r = np.random.default_rng(225); x = np.zeros(int(5.6 * SR)); put(x, braam(5.5, r), 0, 1.0); put(x, load(f'{sfx_dir}/nuke_boom.mp3'), 0, 0.7)
    put(x, fade(lp(r.standard_normal(int(0.3 * SR)), 3000) * np.exp(-T(0.3) / 0.06) * 0.4), 0)   # big first glitch impact
    out['em_boom'] = norm(np.tanh(x * 0.9), 0.92)
    # ---- glitch: stutters on the UI glitch bursts (relative to the cue at GLITCH[0]) + breakup alarm fragment
    r = np.random.default_rng(26); g0 = N['GLITCH'][0]; x = np.zeros(int((N['GLITCH'][1] - g0 + 0.4) * SR))
    for (s, l, st) in B:
        u = s - g0; put(x, stutter(l, r.uniform(0.008, 0.03), 0.3 + 0.4 * st, r), u)
        if st > 0.8: put(x, stutter(0.05, 0.012, 0.35, r), u + l * 0.6)
    u0 = 3.28 - g0; y = T(0.7); af = np.sin(2 * np.pi * np.cumsum(ALARM_HI * (1 - 0.6 * y / y[-1])) / SR) * (np.sin(2 * np.pi * 14 * y) > 0)
    put(x, fade(bp(np.tanh(2 * af), 300, 5000) * 0.14), u0)
    out['em_glitch'] = norm(x, 0.8)
    # ---- reveal (cue 5.0): signal-lost hiss clears into the calm Studio bed, over the original wind
    r = np.random.default_rng(500); d = 6.0; t = T(d); x = np.zeros(len(t))
    put(x, load(f'{sfx_dir}/nuke_wind.mp3'), 0, 0.8)
    put(x, hiss(d, r) * np.clip(1 - t / 1.6, 0, 1) ** 1.6 * 0.8, 0)
    put(x, calm_bed(d, r) * np.clip((t - 0.6) / 1.8, 0, 1) * np.clip((d - t) / 1.5, 0, 1) * 2.4, 0)
    out['em_reveal'] = fade(norm(x, 0.75), 0.02, 0.4)
    for k, v in out.items():
        wav = f'/tmp/{k}.wav'; from scipy.io import wavfile; wavfile.write(wav, SR, np.clip(v, -1, 1).astype(np.float32))
        subprocess.check_call(['ffmpeg', '-y', '-v', 'error', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '160k', f'{sfx_dir}/{k}.mp3']); print(k, f'{len(v)/SR:.2f}s')
if __name__ == '__main__': build()
