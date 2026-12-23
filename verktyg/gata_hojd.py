"""Räknar fram gatans markhöjder till data/hojd.json ur uppmätta nivåer (data/matning/niva.json, ur drönarfilmen).
Vägar och tomter hålls på sina nivåer, marken emellan spänns som en duk (Laplace). Allt vid nr 66 är exakt 0, för där är världen byggd plan."""
import base64, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
R = os.path.join(os.path.dirname(__file__), '..')
K = json.load(open(f'{R}/data/karta.json')); N = json.load(open(f'{R}/data/matning/niva.json'))
S, X0, Z0, X1, Z1 = 1.0, -200, -220, 190, 200          # räknenät
n, m = int((X1 - X0) / S) + 1, int((Z1 - Z0) / S) + 1
xs, zs = X0 + np.arange(n) * S, Z0 + np.arange(m) * S; XX, ZZ = np.meshgrid(xs, zs)
y, last = np.zeros((m, n)), np.zeros((m, n), bool)
def mask(poly):
    b = Image.new('1', (n, m)); ImageDraw.Draw(b).polygon([((x - X0) / S, (z - Z0) / S) for x, z in poly], fill=1); return np.array(b)
def satt(q, v): y[q] = v[q] if isinstance(v, np.ndarray) else v; last[q] = True
# Vägar: höjd ur närmaste mätpunkter, vägda efter avstånd
def langs(l, steg=1.0):
    l = np.array(l, float)
    for p, q in zip(l, l[1:]):
        d = np.hypot(*(q - p))
        for t in np.arange(0, d, steg): yield p + (q - p) * t / d
avst, hoj = np.full((m, n), 1e9), np.zeros((m, n))
# Mätlinjerna i ordning: höjden är linjär mellan två grannpunkter som hör ihop
def spar(linje):
    for (ax, az, ay), (bx, bz, by) in zip(linje, linje[1:]):
        for t in np.linspace(0, 1, max(2, int(np.hypot(bx - ax, bz - az)))):
            x, z, h = ax + (bx - ax) * t, az + (bz - az) * t, ay + (by - ay) * t; d = np.hypot(XX - x, ZZ - z); q = d < avst; avst[q] = d[q]; hoj[q] = h
for l in N['gatlinjer']: spar(l)
vag = np.zeros((m, n), bool)
for v in K['vagar']:
    if v.get('slag') in ('footway', 'cycleway', 'path', 'steps'): continue
    for x, z in langs(v['linje']): vag |= np.hypot(XX - x, ZZ - z) < 3.4
satt(vag & (avst < 9), hoj)          # smågator utan mätning följer med marken
for nr, h in N['tomter'].items():
    b = [b for b in K['byggnader'] if b.get('nr') == int(nr)]
    if not b: continue
    k = np.array(b[0]['kontur']); c = k.mean(0); satt(mask((k - c) * 1.12 + c) & ~vag, h)
C, D = np.cos(1.647), np.sin(1.647)
H = lambda X, Z: (-53.092 + X * C + Z * D, 29.774 - X * D + Z * C)     # husramen för nr 66
satt(mask([H(-6.6, 13.6), H(16, 13.6), H(13.4, -10.6), H(-4.4, -10.6), H(-6.6, -4)]), 0.0)
for x, z, h in N['punkter']: satt(np.hypot(XX - x, ZZ - z) < 1.2, h)
rand = np.zeros_like(last); rand[[0, -1]] = True; rand[:, [0, -1]] = True
# Utanför mätningarna: följ närmaste kända höjd, mjukt
from scipy.ndimage import distance_transform_edt, gaussian_filter
i = distance_transform_edt(~last, return_distances=False, return_indices=True); fyll = gaussian_filter(y[tuple(i)], 9)
yy = np.where(last, y, fyll); yy[rand] = fyll[rand]; fri = ~(last | rand); rod = ((np.add.outer(np.arange(m), np.arange(n))) % 2).astype(bool)
for it in range(1500):
    for f in (rod, ~rod):
        s = np.zeros_like(yy); s[1:-1, 1:-1] = (yy[:-2, 1:-1] + yy[2:, 1:-1] + yy[1:-1, :-2] + yy[1:-1, 2:]) / 4
        q = fri & f; yy[q] += 1.9 * (s[q] - yy[q]) + 0.0
# Lutningen får inte bli brantare än 1:2,2
ut = yy[::2, ::2]; print('min/max', ut.min().round(2), ut.max().round(2), 'brantast', np.abs(np.diff(yy, axis=0)).max().round(2), np.abs(np.diff(yy, axis=1)).max().round(2))
d = np.round(ut * 1000).astype('<i2'); json.dump({'x0': X0, 'z0': Z0, 'steg': 2, 'nx': d.shape[1], 'nz': d.shape[0], 'mm': base64.b64encode(d.tobytes()).decode()}, open(f'{R}/data/hojd.json', 'w'))
if len(sys.argv) > 1: np.save(sys.argv[1], yy) # hela rutnätet, för den som vill räkna vidare
