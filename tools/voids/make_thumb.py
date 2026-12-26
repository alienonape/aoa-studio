#!/usr/bin/env python3
"""Original Voids · Nuke card thumbnail (200x250): a hand-built radiation trefoil, drawn in code (PIL), AoA teal glow on dark,
red used sparingly (core + hazard ticks). Usage: python3 tools/voids/make_thumb.py <out.png>"""
import sys, math
from PIL import Image, ImageDraw, ImageFilter, ImageChops
S = 4; W, H = 200 * S, 250 * S; cx, cy = W / 2, H * 0.47
TEAL, RED = (31, 163, 156), (255, 27, 32)
bg = Image.new('RGB', (W, H))
d = ImageDraw.Draw(bg)
for y in range(H):   # dark radial-ish vertical gradient
    k = y / H; d.line([(0, y), (W, y)], fill=(int(6 + 8 * (1 - k)), int(14 + 22 * (1 - abs(k - 0.45) * 2)), int(16 + 20 * (1 - abs(k - 0.45) * 2))))
def trefoil(r0, r1, rc, gap=0):
    m = Image.new('L', (W, H)); g = ImageDraw.Draw(m)
    for a in (-90, 30, 150):   # three 60° blades
        g.pieslice([cx - r1, cy - r1, cx + r1, cy + r1], a - 30 + gap, a + 30 - gap, fill=255)
    g.ellipse([cx - r0, cy - r0, cx + r0, cy + r0], fill=0)
    g.ellipse([cx - rc, cy - rc, cx + rc, cy + rc], fill=255)
    return m
R = 78 * S
shape = trefoil(R * 0.30, R, R * 0.19)
ring = Image.new('L', (W, H)); g = ImageDraw.Draw(ring)
g.ellipse([cx - R * 1.22, cy - R * 1.22, cx + R * 1.22, cy + R * 1.22], outline=255, width=int(4 * S))
for i in range(24):   # hazard ticks around the ring
    a = math.radians(i * 15); r1, r2 = R * 1.3, R * (1.38 if i % 2 else 1.44)
    g.line([(cx + r1 * math.cos(a), cy + r1 * math.sin(a)), (cx + r2 * math.cos(a), cy + r2 * math.sin(a))], fill=255, width=int(2.2 * S))
def glow(mask, col, rad, gain):
    bl = mask.filter(ImageFilter.GaussianBlur(rad)).point(lambda v: min(255, int(v * gain)))
    return Image.composite(Image.new('RGB', (W, H), col), Image.new('RGB', (W, H)), bl)
out = bg
for m, col, r, gn in [(shape, TEAL, 40 * S, 1.6), (shape, (90, 255, 220), 10 * S, 1.3), (ring, TEAL, 8 * S, 1.6)]:
    out = ImageChops.add(out, glow(m, col, r, gn))
# solid fills: blades light teal-white with a teal edge, ring teal, red core
edge = shape.filter(ImageFilter.MaxFilter(2 * S + 1))
out.paste(TEAL, (0, 0), edge); out.paste((200, 255, 245), (0, 0), shape.filter(ImageFilter.MinFilter(2 * S + 1)))
out.paste(TEAL, (0, 0), ring)
core = Image.new('L', (W, H)); ImageDraw.Draw(core).ellipse([cx - R * 0.12, cy - R * 0.12, cx + R * 0.12, cy + R * 0.12], fill=255)
out = ImageChops.add(out, glow(core, RED, 9 * S, 2.2)); out.paste(RED, (0, 0), core)
# red ticks at 12 / 4 / 8 o'clock (sparingly)
tk = Image.new('L', (W, H)); g = ImageDraw.Draw(tk)
for a in (-90, 30, 150):
    ar = math.radians(a); g.line([(cx + R * 1.3 * math.cos(ar), cy + R * 1.3 * math.sin(ar)), (cx + R * 1.5 * math.cos(ar), cy + R * 1.5 * math.sin(ar))], fill=255, width=int(4 * S))
out = ImageChops.add(out, glow(tk, RED, 5 * S, 2)); out.paste(RED, (0, 0), tk)
# faint scanlines (AoA screen feel)
sl = Image.new('L', (W, H)); g = ImageDraw.Draw(sl)
for y in range(0, H, 3 * S): g.line([(0, y), (W, y)], fill=26, width=S)
out = ImageChops.subtract(out, Image.merge('RGB', (sl, sl, sl)))
out.resize((200, 250), Image.LANCZOS).save(sys.argv[1], optimize=True)
