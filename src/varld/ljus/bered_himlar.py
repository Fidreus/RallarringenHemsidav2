#!/usr/bin/env python3
"""Gör de två himmelsbilderna public/tillgangar/himlar/{dag,jul}.jpg ur Poly Havens HDRI:er (CC0). Kräver numpy och Pillow.
python3 src/varld/ljus/bered_himlar.py <mapp med .hdr> [tittmapp]
  kloofendal_48d_partly_cloudy_puresky_4k.hdr  dag: molnen. Solen tas bort och sätts på solljusets plats.
  qwantani_dusk_2_puresky_2k.hdr, belfast_sunset_puresky_2k.hdr  jul: bara molnens struktur, färgerna är egna.
Bilden: u = azimut (0 = norr, 0,25 = öster), överkant = zenit, underkant = EL_MIN. sRGB-kodad strålning delad med MAX."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

EL_MIN, MAX_DAG, MAX_JUL = -4.0, 2.6, 1.3
SOL_AZ, SOL_EL, SOL_EL_KALLA = 115.0, 40.0, 47.99
GLOD_AZ = 230.0  # där solen gick ner
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)
kalla, titt = Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None
ut = Path(__file__).resolve().parents[3] / 'public/tillgangar/himlar'
steg = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def las(fil):
    b = open(fil, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); d = b[i:j].split(); H, W, p = int(d[1]), int(d[3]), j + 1
    a = np.frombuffer(b, np.uint8); u = np.empty((H, W, 4), np.uint8)
    for y in range(H):
        p += 4
        for c in range(4):
            x, rad = 0, u[y, :, c]
            while x < W:
                n = int(a[p]); p += 1
                if n > 128: n -= 128; rad[x:x + n] = a[p]; p += 1
                else: rad[x:x + n] = a[p:p + n]; p += n
                x += n
    return u[..., :3].astype(np.float32) * np.exp2(u[..., 3].astype(np.float32) - 136)[..., None]


def prova(L, az, el):
    """Bilinjär avläsning i en ekvirektangulär bild. az i andelar av ett varv, el i grader."""
    H, W = L.shape[:2]; x = (az % 1) * W - 0.5; y = np.clip((90 - el) / 180 * H - 0.5, 0, H - 1.001)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = (x - x0)[..., None].astype(np.float32), (y - y0)[..., None].astype(np.float32); a, b = x0 % W, (x0 + 1) % W
    return (L[y0, a] * (1 - fx) + L[y0, b] * fx) * (1 - fy) + (L[y0 + 1, a] * (1 - fx) + L[y0 + 1, b] * fx) * fy


def rutnat(W):
    H = round(W * (90 - EL_MIN) / 360); az = (np.arange(W) + 0.5) / W; el = 90 - (np.arange(H) + 0.5) / H * (90 - EL_MIN)
    return np.meshgrid(az, el)


def irr(L, az, el):
    """Bestrålning på en vågrät yta från bildens övre halva."""
    h = np.radians(el); w = np.where(el > 0, np.sin(h) * np.cos(h), 0) * (2 * np.pi / L.shape[1]) * np.radians((90 - EL_MIN) / L.shape[0]); return (L * w[..., None]).sum((0, 1))


def spara(L, m, namn, q):
    c = np.clip(L / m, 0, 1); s = np.where(c < 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055) * 255
    s += np.random.default_rng(1).normal(0, 0.45, s.shape[:2])[..., None]  # lite brus mot ränder i jämna toningar
    ut.mkdir(parents=True, exist_ok=True); Image.fromarray(np.clip(s + 0.5, 0, 255).astype(np.uint8)).save(ut / namn, quality=q, subsampling=0, optimize=True, progressive=True)
    print(namn, L.shape, (ut / namn).stat().st_size // 1024, 'kB, max', L.max().round(2))


def dag(W=4096):
    L = las(kalla / 'kloofendal_48d_partly_cloudy_puresky_4k.hdr'); sol_u = np.unravel_index((L @ LUM).argmax(), L.shape[:2])[1] / L.shape[1]
    az, el = rutnat(W)
    lyft = np.where(el < SOL_EL, steg(0, SOL_EL, el), 1 - steg(SOL_EL, 90, el))
    B = prova(L, az - SOL_AZ / 360 + sol_u, el + (SOL_EL_KALLA - SOL_EL) * lyft)
    B *= 0.98  # skala: vit solbelyst fasad ger strålning runt 1
    l = B @ LUM; k = 1.1  # mjukt tak: solskivan och molnkanten närmast den
    l2 = np.where(l < k, l, k + (MAX_DAG * 0.92 - k) * (1 - np.exp(-(l - k) / (MAX_DAG * 0.92 - k)))); B *= (l2 / np.maximum(l, 1e-6))[..., None]
    vit = (l2[..., None] / 1.02) * np.array([1.03, 1.0, 0.94]); t = steg(1.3, 2.2, l2)[..., None]; B = B * (1 - t) + vit * t
    print('dag: bestrålning från himlen', irr(B, az, el).round(3))
    spara(B, MAX_DAG, 'dag.jpg', 88); return B


def oskarpa(g, sx, sy):
    """Gaussisk oskärpa (grader), runt varvet i sidled och speglad i höjdled."""
    H, W = g.shape; p = np.concatenate([g[::-1], g, g[::-1]]); fy, fx = np.fft.fftfreq(3 * H)[:, None], np.fft.rfftfreq(W)[None]
    k = np.exp(-2 * np.pi ** 2 * ((fx * sx / 360 * W) ** 2 + (fy * sy / (90 - EL_MIN) * H) ** 2)); return np.fft.irfft2(np.fft.rfft2(p) * k, s=p.shape)[H:2 * H].astype(np.float32)


def jul(W=2048):
    az, el = rutnat(W); d = np.abs((az * 360 - GLOD_AZ + 180) % 360 - 180); e = np.maximum(el, 0)
    f = lambda *c: np.array(c, np.float32)
    blanda = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]
    G = blanda(f(0.120, 0.195, 0.420), f(0.014, 0.040, 0.172), 1 - np.exp(-e / 21))  # ljusare blått nedtill, djupblått i zenit
    mot = np.exp(-(((d - 180) / 75) ** 2)); G = blanda(G, f(0.120, 0.150, 0.300), mot * np.exp(-e / 7) * 0.8)  # jordskuggan i öster
    G += (mot * np.exp(-(((e - 13) / 7) ** 2)))[..., None] * f(0.075, 0.035, 0.045)  # svagt rosa band ovanför den
    nara, vid = np.exp(-((d / 62) ** 2)), np.exp(-((d / 105) ** 2))
    G += (vid * np.exp(-e / 16))[..., None] * f(0.055, 0.070, 0.090)
    G += (nara * np.exp(-e / 8.5))[..., None] * f(0.360, 0.170, 0.030)
    G += (np.exp(-((d / 38) ** 2)) * np.exp(-e / 4.8))[..., None] * f(0.780, 0.270, 0.000)
    # Moln: låga band ur skymningsbilden, tunna slöjor ur den andra. Bara struktur, som kvoten mot en oskarp kopia.
    M = las(kalla / 'qwantani_dusk_2_puresky_2k.hdr') @ LUM; m = prova(M[..., None], az - GLOD_AZ / 360 + 0.59, el + 1.0)[..., 0]; r = m / oskarpa(m, 14, 5)
    N = las(kalla / 'belfast_sunset_puresky_2k.hdr') @ LUM; n = prova(N[..., None], az - GLOD_AZ / 360 + 0.72, el * 0.97 + 1.5)[..., 0]; s = n / oskarpa(n, 16, 8)
    band = np.clip(1 - r, 0, 1) * 2.4 * (1 - steg(12, 26, el)); G = blanda(G, G * 0.42 + f(0.030, 0.035, 0.055), np.clip(band, 0, 0.75))
    sloja = np.clip(s - 1, -0.35, 0.6) * steg(5, 14, el) * (1 - 0.6 * steg(50, 80, el)); G *= 1 + (sloja * 0.55)[..., None] * f(1.15, 1.0, 0.85)
    G *= 0.86
    print('jul: bestrålning från himlen', irr(G, az, el).round(3), 'max', G.max((0, 1)).round(2))
    spara(np.maximum(G, 0), MAX_JUL, 'jul.jpg', 92); return G


if __name__ == '__main__':
    for namn, B in (('dag', dag()), ('jul', jul())):
        if titt:
            sys.path.insert(0, str(titt)); from hdr import visa
            visa(B, str(titt / f'b_{namn}.png'), 1.0, 1400)
