#!/usr/bin/env python3
"""Gör markens egna texturer i public/tillgangar/mark/ av CC0-material från Poly Haven (och ritar gräset själv).
python3 bygg_texturer.py <arbetsmapp>     Kräver numpy och Pillow. Källbilderna (1k) hämtas till arbetsmappen om de saknas.
Färgbilderna är utjämnade: medelvärde 0,5 (linjärt), ingen skiftning större än ~15 cm. Nyansen läggs på i materialet.
Normalbilderna har x,y i R,G och höjd i B."""
import sys, os, json, urllib.request
import numpy as np
from PIL import Image, ImageDraw
kalla, ut = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/tillgangar/mark')
os.makedirs(ut, exist_ok=True)
def hamta(url): return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'texture-fetch/1.0'})).read()
for id in ('gravel_floor_03', 'gravel_floor_02', 'granular_concrete', 'rough_concrete', 'rock_boulder_dry', 'snow_02'):
    f = None
    for k, n in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Displacement', 'disp')):
        fil = f'{kalla}/{id}_{n}.jpg'
        if os.path.exists(fil): continue
        f = f or json.loads(hamta(f'https://api.polyhaven.com/files/{id}'))
        open(fil, 'wb').write(hamta(f[k]['1k']['jpg']['url']))
lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 0, 1) ** (1 / 2.4) - .055)
las = lambda n: np.asarray(Image.open(f'{kalla}/{n}.jpg').convert('RGB')).astype(np.float32) / 255
def oskarp(a, s):
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None], np.fft.fftfreq(a.shape[1])[None]
    g = np.exp(-2 * (np.pi * s) ** 2 * (fx * fx + fy * fy))
    return np.real(np.fft.ifft2(np.fft.fft2(a, axes=(0, 1)) * (g[..., None] if a.ndim == 3 else g), axes=(0, 1)))
spara = lambda n, a, q=82, **k: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{ut}/{n}.jpg', quality=q, **k)
def farg(id, namn, slata=70, kontrast=1.0, mattnad=1.0):
    a = lin(las(id + '_diff'))
    a = a / np.maximum(oskarp(a, slata), 1e-3) * .5 if slata else a / a.mean((0, 1)) * .5
    g = a.mean(-1, keepdims=True)
    a = g + (a - g) * mattnad
    spara(namn + '_f', srgb(np.clip(.5 + (a - .5) * kontrast, 0, 1)))
def normal(id, namn, hojdslata=80):
    n, h = las(id + '_nor'), las(id + '_disp')[..., 0]
    h = h - oskarp(h, hojdslata)
    h = np.clip(.5 + h / (h.std() * 6), 0, 1)
    spara(namn + '_n', np.dstack([n[..., 0], n[..., 1], h]), 80, subsampling=0)
farg('gravel_floor_03', 'asfalt', 60, 1.15, .7); normal('gravel_floor_03', 'asfalt')
farg('gravel_floor_02', 'grus', 60, 1.0); normal('gravel_floor_02', 'grus')
farg('granular_concrete', 'betong', 60, 1.2, .8); normal('granular_concrete', 'betong')
normal('rough_concrete', 'hugget')
farg('rock_boulder_dry', 'berg', 140, 1.0, .75); normal('rock_boulder_dry', 'berg')
normal('snow_02', 'sno')

# Gräsmatta sedd uppifrån, 1,2 x 1,2 m, ritad strå för strå
N, r = 2048, np.random.default_rng(66)
bild, hojd = Image.new('RGB', (N, N), (22, 24, 10)), Image.new('L', (N, N), 0)
db, dh = ImageDraw.Draw(bild), ImageDraw.Draw(hojd)
antal = 62000
def stra(i):
    t = i / antal
    x, y, v, l, b = r.random() * N, r.random() * N, r.random() * 2 * np.pi, r.uniform(26, 78) * (1.1 - .35 * t), r.uniform(2.5, 5.2)
    k = r.normal(0, .5)
    if r.random() < .035 + .1 * (1 - t): c = np.array([168, 150, 92]) * r.uniform(.6, 1)  # torrt
    else: c = np.array([r.uniform(62, 112), r.uniform(104, 142), r.uniform(24, 48)]) * r.uniform(.75, 1.12)
    p, seg = [(x, y)], 4
    for s in range(seg): v2 = v + k * s / seg; p.append((p[-1][0] + np.cos(v2) * l / seg, p[-1][1] + np.sin(v2) * l / seg))
    for s in range(seg):
        f = (.32 + .68 * t) * (.62 + .5 * (s + 1) / seg)
        w = max(1, int(round(b * (1 - .75 * (s / seg) ** 2))))
        z = int(60 * t + 190 * t * (s + 1) / seg)
        for ox in (0, N if p[s][0] < 90 else -N if p[s][0] > N - 90 else None):
            for oy in (0, N if p[s][1] < 90 else -N if p[s][1] > N - 90 else None):
                if ox is None or oy is None: continue
                q = [(p[s][0] + ox, p[s][1] + oy), (p[s + 1][0] + ox, p[s + 1][1] + oy)]
                db.line(q, fill=tuple(int(min(255, u * f)) for u in c), width=w); dh.line(q, fill=z, width=w)
for i in range(antal): stra(i)
f = lin(np.asarray(bild.resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255)
f = f / np.maximum(oskarp(f, 50), 1e-3)
spara('gras_f', srgb(np.clip(f * .38, 0, 1)), 84)
h = oskarp(np.asarray(hojd.resize((1024, 1024), Image.BOX)).astype(np.float32) / 255, .8)
gx, gy = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) * 2.2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 2.2
m = np.sqrt(gx * gx + gy * gy + 1)
spara('gras_n', np.dstack([gx / m * .5 + .5, gy / m * .5 + .5, np.clip((h - h.min()) / (h.max() - h.min()), 0, 1)]), 80, subsampling=0)
