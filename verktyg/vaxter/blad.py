"""Ritar bladatlasen för växterna: modellerade blad och kvistar, renderade rakt uppifrån med Cycles.
Eget arbete, inga lånade bilder. Kör med en Python som har bpy, numpy och Pillow:
  python verktyg/vaxter/blad.py <arbetsmapp>
Ger public/tillgangar/vaxter/blad.webp (färg + alfa), blad_nor.webp (normal xy, b = skugga) och src/varld/vaxter/atlas.json."""
import json, math, os, sys
import bpy, numpy as np
from PIL import Image

ROT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
ARB = sys.argv[1]; os.makedirs(ARB, exist_ok=True)
E = 256; W, H = 8 * E, 10 * E
rng = np.random.default_rng(66)
r = lambda a, b: float(rng.uniform(a, b))
srgb = lambda *c: np.where(np.array(c) / 255 <= .04045, np.array(c) / 255 / 12.92, ((np.array(c) / 255 + .055) / 1.055) ** 2.4)

V, F, C = [], [], []  # hörn, trianglar/fyrhörningar, färg per hörn (linjär)
antal = 0
def lagg(v, f, c):
    global antal
    V.append(v); F.append(np.asarray(f) + antal); C.append(c); antal += len(v)

def rutnat(nx, ny):
    i = np.arange(nx * ny).reshape(ny, nx)
    return np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)

def ram(pos, rikt, upp, roll):
    """Bas: y längs bladet, z = bladets ovansida."""
    y = rikt / np.linalg.norm(rikt); x = np.cross(y, upp); x /= np.linalg.norm(x) + 1e-9; z = np.cross(x, y)
    c, s = math.cos(roll), math.sin(roll)
    return pos, np.stack([c * x + s * z, y, -s * x + c * z])

FORM = {
    'oval': lambda t: np.sin(np.pi * t ** .82) ** .85 * (1 - .35 * np.clip(t - .75, 0, 1) / .25),
    'sma': lambda t: np.sin(np.pi * t ** .9) ** .62,
    'bjork': lambda t: np.where(t < .28, (t / .28) ** .62, np.clip((1 - t) / .72, 0, 1) ** 1.12),
    'smal': lambda t: np.sin(np.pi * t ** .85) ** .8,
    'hjarta': lambda t: np.clip(np.sin(np.pi * np.clip(t * .93 + .07, 0, 1) ** .62), 0, 1) ** .8,
    'rund': lambda t: np.sqrt(np.clip(1 - (2 * t - 1) ** 2, 0, 1)),
}

def blad(pos, rikt, upp, L, B, form, f1, f2, ader, roll=0., vik=.25, boj=.25, tand=0., nerver=7, skaft=.0, nx=15, ny=34, langs=False, kant=None, flack=.12):
    p0, M = ram(np.asarray(pos, float), np.asarray(rikt, float), np.asarray(upp, float), roll)
    t = np.linspace(0, 1, ny)[:, None]; u = np.linspace(-1, 1, nx)[None]
    w = FORM[form](t) * B / 2
    if tand: w = w * (1 + tand * (np.abs((t * nerver * 2.6) % 1 - .5) * 2 - .5) * np.clip(4 * t * (1 - t), 0, 1))
    x = u * w; au = np.abs(u)
    ph = (t - au * .22) * nerver if not langs else au * nerver * .7 + .5
    nerv = np.exp(-((np.abs((ph % 1) - .5) - .5) / .09) ** 2) * (au > .06) * (1 - au * .6)
    mitt = np.exp(-(x / (B * .028 + 1e-9)) ** 2)
    buckla = np.sin((ph % 1) * np.pi) * .5
    y = t * L * np.ones_like(u)
    z = vik * np.abs(x) - boj * L * t ** 2 + B * .035 * buckla * np.sin(np.pi * t) - B * .03 * mitt + r(-.12, .12) * x * t * 2 + B * .05 * np.sin(t * 9 + r(0, 6)) * au
    if skaft: y = y + skaft
    lok = np.stack([x * np.ones_like(t), y, z], -1).reshape(-1, 3)
    br = (np.sin(x / B * 9 + r(0, 9)) * np.sin(t * 7 + r(0, 9)) + np.sin(x / B * 23 + r(0, 9)) * np.sin(t * 19 + r(0, 9)) * .5) * flack
    bl = np.clip(.5 + br + .25 * (au - .5) + .2 * (t - .5), 0, 1)
    c = f1 * (1 - bl[..., None]) + f2 * bl[..., None]
    c = c * (1 + rng.normal(0, .03, c.shape[:2])[..., None])
    a = np.clip(mitt * .8 + nerv * .38, 0, 1)[..., None]
    c = c * (1 - a) + ader * a
    if kant is not None:
        k = np.clip((au - .8) / .2, 0, 1)[..., None] * .6; c = c * (1 - k) + kant * k
    lagg(p0 + lok @ M, rutnat(nx, ny), c.reshape(-1, 3))
    if skaft: ror([p0, p0 + M[1] * skaft * 1.02], [L * .012 + .0003] * 2, ader * .8)

def ror(p, rad, farg, n=6):
    p = np.asarray(p, float); m = len(p); rad = np.broadcast_to(rad, m)
    d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
    a = np.cross(d, [0, 0, 1.]); a /= np.linalg.norm(a, axis=1)[:, None] + 1e-6; b = np.cross(d, a)
    v = np.linspace(0, 2 * np.pi, n, endpoint=False)
    q = p[:, None] + rad[:, None, None] * (np.cos(v)[None, :, None] * a[:, None] + np.sin(v)[None, :, None] * b[:, None])
    i = np.arange(m * n).reshape(m, n); j = np.roll(i, -1, 1)
    lagg(q.reshape(-1, 3), np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4), np.broadcast_to(farg, (m * n, 3)) * rng.uniform(.8, 1.15, (m, 1)).repeat(n, 0))

def kurva(p, d, L, n=10, boj=(0, 0, 0), darr=.08):
    p = np.array(p, float); d = np.array(d, float); d /= np.linalg.norm(d); ut = [p.copy()]
    for _ in range(n - 1):
        d = d + np.array(boj) / n + rng.normal(0, darr, 3) * [1, 1, .5]; d /= np.linalg.norm(d); p = p + d * L / (n - 1); ut.append(p.copy())
    return np.array(ut)

def langs(k, t):
    i = min(int(t * (len(k) - 1)), len(k) - 2); f = t * (len(k) - 1) - i
    d = k[i + 1] - k[i]; return k[i] * (1 - f) + k[i + 1] * f, d / np.linalg.norm(d)

CELL = {}
def cell(namn, x, y, b, h, S):
    """Ger omräkning från kvistens meter (origo mitt i nederkanten) till atlasens pixlar/1000. S = cellens bredd i meter."""
    CELL[namn] = dict(x=x / 8, y=y / 10, b=b / 8, h=h / 10, m=S, mh=S * h / b)
    start = len(V)
    def klar():
        # Krymp det som sticker utanför cellen (2 % marginal)
        alla = np.concatenate(V[start:]); M = S * .485; k = min(1, M / np.abs(alla[:, 0]).max(), S * h / b * .97 / (alla[:, 1].max() - min(0, alla[:, 1].min())))
        ned = min(0, alla[:, 1].min()) * k - S * .004; s = b / S
        for i in range(start, len(V)):
            v = V[i] * k; v[:, 1] -= ned; v = v * s; v[:, 0] += x + b / 2; v[:, 1] += 10 - y - h; V[i] = v
    return klar

def farger(*l): return [srgb(*c) for c in l]

def vaxla(k, t0, t1, n, vinkel, fn, plan=.35):
    """Strödda blad längs en kvist, växelvis på var sida."""
    s = 1 if r(0, 1) > .5 else -1
    for i in range(n):
        p, d = langs(k, min(.999, t0 + (t1 - t0) * (i + r(-.25, .25) + .3) / n)); s = -s
        v = math.radians(vinkel + r(-14, 14)) * s
        c, q = math.cos(v), math.sin(v)
        ut = np.array([c * d[0] + q * d[1], -q * d[0] + c * d[1], d[2] * .4 + r(-plan, plan)])
        fn(p, ut, i / max(1, n - 1))
    p, d = langs(k, .999); fn(p, d + [0, 0, r(-.2, .2)], 1.)

UPP = lambda a=.5: np.array([r(-a, a), r(-a, a), 1.])

# --- Häck: små ovala blad, tätt (avenbok/häckoxbär-känsla) ---
g1, g2, ga = farger((74, 104, 38), (108, 138, 58), (142, 164, 92))
bark = srgb(92, 74, 52)
for nr in range(3):
    kl = cell(f'hack{nr + 1}', nr * 2, 0, 2, 2, .2)
    stam = kurva([r(-.01, .01), .004, -.012], [r(-.12, .12), 1, .1], .165, boj=(r(-.3, .3), 0, .1)); ror(stam, np.linspace(.0016, .0007, 10), bark)
    sido = [stam]
    for i in range(6):
        p, d = langs(stam, .1 + i * .14); s = 1 if (i + nr) % 2 else -1
        k = kurva(p, [s * r(.7, 1.1), r(.45, .9), r(-.2, .35)], r(.05, .085) * (1.15 - i * .09), 7); ror(k, np.linspace(.001, .0005, 7), bark); sido.append(k)
    for j, k in enumerate(sido):
        def ett(p, d, t, j=j):
            v = r(.75, 1.18) * (1 + .12 * t); L = r(.030, .040) * (1.05 - .25 * t)
            blad(p, d, UPP(.55), L, L * r(.52, .62), 'sma', g1 * v, g2 * v * [1 + .15 * t, 1, .9], ga * v, roll=r(-.35, .35), vik=r(.1, .45), boj=r(.05, .5), tand=.06, nerver=8, skaft=.004)
        vaxla(k, .12 if j == 0 else .3, 1, 8 if j == 0 else 4, 52, ett)
    kl()

# --- Klotbuskens blad: åtta varianter, avlånga med spets, blanka ---
l1, l2, la = farger((52, 84, 30), (84, 120, 48), (132, 158, 86))
for i in range(8):
    x, y = 6 + (i % 2), i // 2 * .5
    kl = cell(f'lager{i + 1}', x, y, 1, .5, .075)
    v = r(.85, 1.15)
    blad([-.0345, .01875, 0], [1, r(-.03, .03), 0], [0, 0, 1], .066, r(.026, .030), 'oval', l1 * v, l2 * v, la * v, vik=r(.05, .2), boj=0, nerver=7, skaft=.003, nx=41, ny=90, flack=.16)
    kl()

# --- Buskar mot 68: många små, skilda blad med luft emellan ---
b1, b2, ba = farger((62, 92, 32), (104, 134, 52), (146, 164, 92))
gren = srgb(104, 80, 58)
for nr, namn in enumerate(['buske1', 'buske2', 'blom']):
    kl = cell(namn, nr * 2, 2, 2, 2, .26)
    stam = kurva([0, .004, -.02], [r(-.15, .15), 1, .1], .205, boj=(r(-.5, .5), -.1, .1)); ror(stam, np.linspace(.0018, .0007, 10), gren)
    sido = [(stam, 0)]
    for i in range(9):
        p, d = langs(stam, .06 + i * .1); s = 1 if (i + nr) % 2 else -1
        k = kurva(p, [s * r(.7, 1.1), r(.35, .8), r(-.35, .35)], r(.075, .12) * (1.1 - i * .07), 7); ror(k, np.linspace(.0011, .0005, 7), gren); sido.append((k, 1))
        if i < 6:
            p, d = langs(k, r(.3, .6)); q = kurva(p, d + [r(-.3, .3), r(.4, .9), 0], r(.03, .055), 6); ror(q, np.linspace(.0008, .0004, 6), gren); sido.append((q, 2))
    for j, (k, led) in enumerate(sido):
        def ett(p, d, t):
            # Ljusheten skiljer mycket mellan bladen, så att varje blad syns för sig även när kortet är litet i bild
            v = r(.62, 1.36); L = r(.0145, .0235) * (1 - .2 * t); gul = 1 + max(0, r(-.5, .3))
            blad(p + [0, 0, r(-.012, .012)], d, UPP(.75), L, L * r(.46, .62), 'sma' if nr == 1 else 'oval', b1 * v * [gul, 1, 1], b2 * v * [gul, 1, .85], ba * v, roll=r(-.6, .6), vik=r(.1, .5), boj=r(.05, .5), tand=.1, nerver=5, skaft=.004, nx=9, ny=16)
        vaxla(k, .08 if led == 0 else .16, 1, (12, 7, 4)[led], 56, ett, .5)
        if nr == 2 and led == 1 and j % 2:
            p, _ = langs(k, .97)
            for _ in range(9):
                a, q = r(0, 6.28), r(0, .0095); c = p + [math.cos(a) * q, math.sin(a) * q, .02 + r(-.003, .004)]
                for z in range(5):
                    w = z * 1.2566 + a; blad(c, [math.cos(w), math.sin(w), .1], [0, 0, 1], .0036, .0033, 'rund', srgb(226, 226, 212), srgb(246, 246, 238), srgb(220, 220, 180), nx=5, ny=6, boj=.1, nerver=2)
    kl()

# --- Röd japansk lönn: flikiga, trådsmala blad ---
kl = cell('rod', 6, 2, 2, 2, .3)
r1, r2, ra = farger((112, 16, 22), (168, 34, 36), (190, 70, 60))
stam = kurva([0, .004, -.01], [.05, 1, .1], .2, boj=(.2, -.1, .1)); ror(stam, np.linspace(.0022, .0009, 10), srgb(80, 40, 36))
def rott(p, d, t):
    a0 = math.atan2(d[1], d[0]); v = r(.75, 1.2); st = p + np.array([math.cos(a0), math.sin(a0), .1]) * .018; ror([p, st], [.0006] * 2, r1)
    for q in range(-3, 4):
        a = a0 + q * .46 + r(-.08, .08); L = .062 * (1 - abs(q) * .13) * r(.85, 1.1); u = UPP(.3)
        blad(st, [math.cos(a), math.sin(a), r(-.25, .1)], u, L, L * .13, 'smal', r1 * v, r2 * v, ra * v, boj=r(.1, .4), nx=7, ny=24, tand=.6, nerver=5)
for i in range(7):
    p, d = langs(stam, .12 + i * .14); s = 1 if i % 2 else -1
    k = kurva(p, [s, r(.3, .8), r(-.1, .3)], r(.05, .09), 6); ror(k, np.linspace(.0012, .0007, 6), srgb(90, 36, 36)); vaxla(k, .55, 1, 1, 40, rott)
rott(stam[-1], [0, 1, 0], 1); kl()

# --- Björk: hängande kvistar (ritas uppåt, vänds av placeringen). Cellen är 0,85 m bred, så att bladen blir fyra centimeter i träden ---
j1, j2, ja = farger((72, 104, 36), (118, 148, 60), (150, 172, 96))
bjk = srgb(78, 54, 44)
for nr in range(2):
    kl = cell(f'bjork{nr + 1}', nr * 2, 4, 2, 2, .85)
    for g in range(14):
        k = kurva([(g - 6.5) * .05 + r(-.02, .02), .004, r(-.06, .05)], [(g - 6.5) * .015 + r(-.07, .07), 1, r(-.1, .1)], r(.52, .82), 14, boj=(-(g - 6.5) * .012, 0, 0), darr=.035); ror(k, np.linspace(.0022, .001, 14), bjk)
        def ett(p, d, t):
            v = r(.64, 1.34); L = r(.034, .048); gul = 1 + max(0, r(-.6, .35))
            blad(p + [0, 0, r(-.02, .02)], d, UPP(.8), L, L * r(.68, .82), 'bjork', j1 * v * [gul, 1, 1], j2 * v * [gul, 1, .9], ja * v, roll=r(-.8, .8), vik=r(0, .35), boj=r(0, .4), tand=.14, nerver=5, skaft=.014, nx=9, ny=14)
        vaxla(k, .04, 1, 27, 62, ett, .6)
    kl()

# --- Lönn: handflikiga blad ---
n1, n2, na = farger((62, 96, 36), (96, 130, 54), (142, 164, 92))
def lonnblad(c, a0, S, v, upp, f=(n1, n2, na)):
    p0, M = ram(np.asarray(c, float), np.array([math.cos(a0), math.sin(a0), 0]), upp, 0)
    th = np.linspace(-math.pi, math.pi, 121); fl = np.zeros_like(th)
    for m, l, b in [(0, 1, .34), (.92, .88, .32), (-.92, .88, .32), (1.95, .55, .36), (-1.95, .55, .36)]: fl = np.maximum(fl, l * np.exp(-np.abs((th - m) / b) ** 1.25))
    rad = np.clip(.34 + .7 * fl, 0, 1) * (1 + .07 * np.sign(np.sin(th * 24))) * (1 - .72 * np.exp(-((np.abs(th) - math.pi) / .3) ** 2))
    q = np.linspace(0, 1, 14)[:, None]; x = np.sin(th) * rad * q; y = np.cos(th) * rad * q
    nv = np.zeros_like(x)
    for m in (0, .92, -.92, 1.95, -1.95): nv = np.maximum(nv, np.exp(-((th - m) * q * 9) ** 2 * 6))
    z = -.18 * (x ** 2 + y ** 2) + .05 * np.sin(x * 9 + v * 9) * np.cos(y * 8) - nv * .02
    lok = np.stack([x, y, z], -1).reshape(-1, 3) * S
    bl = np.clip(.5 + .3 * np.sin(x * 7 + v * 20) * np.cos(y * 6), 0, 1)[..., None]
    col = (f[0] * (1 - bl) + f[1] * bl) * v; a = (nv * .55)[..., None]; col = col * (1 - a) + f[2] * v * a
    lagg(p0 + lok @ M, rutnat(121, 14), col.reshape(-1, 3))
for nr in range(2):
    kl = cell(f'lonn{nr + 1}', 4 + nr * 2, 4, 2, 2, .6)
    stam = kurva([0, .004, -.03], [r(-.1, .1), 1, 0], .4, boj=(r(-.4, .4), 0, 0)); ror(stam, np.linspace(.004, .0016, 10), srgb(96, 84, 70))
    for i in range(23):
        p, d = langs(stam, .12 + .87 * i / 22); a = math.pi / 2 + (1 if i % 2 else -1) * r(.35, 1.5) * (1.1 - .5 * i / 22); l = r(.05, .17)
        c = p + [math.cos(a) * l, math.sin(a) * l, r(-.03, .05)]; ror([p, c], [.0011, .0009], srgb(140, 110, 70)); lonnblad(c, a + r(-.5, .5), r(.055, .078), r(.72, 1.2), UPP(.5))
    kl()

# --- Kala vinterkvistar ---
for nr in range(2):
    kl = cell(f'vhang{nr + 1}', nr * 2, 6, 2, 2, .7)
    for g in range(9):
        k = kurva([(g - 4) * .055 + r(-.02, .02), .004, 0], [(g - 4) * .02 + r(-.12, .12), 1, 0], r(.44, .66), 14, darr=.05); ror(k, np.linspace(.0026, .0014, 14), bjk * r(.8, 1.2))
        for i in range(7):
            p, d = langs(k, r(.12, .95)); s = 1 if r(0, 1) > .5 else -1
            q = kurva(p, d + [s * r(.2, .5), 0, 0], r(.07, .2), 6, darr=.08); ror(q, np.linspace(.0016, .0011, 6), bjk * r(.8, 1.2))
            if r(0, 1) < .3: ror(kurva(q[-1], [r(-.4, .4), 1, 0], .022, 4), [.002, .003, .003, .0015], srgb(120, 92, 66))
    kl()
for nr in range(2):
    kl = cell(f'vupp{nr + 1}', 4 + nr * 2, 6, 2, 2, .5)
    fg = srgb(98, 80, 64) if nr == 0 else srgb(112, 74, 58)
    def dela(p, d, L, rad, n):
        k = kurva(p, d, L, 8, boj=(0, .3, 0), darr=.09); ror(k, np.linspace(rad, rad * .6, 8), fg * r(.8, 1.15))
        if n == 0:
            blad(k[-1], k[-1] - k[-2], [0, 0, 1], .008, .0045, 'oval', fg * .7, fg, fg, nx=5, ny=6); return
        for i in range(4 if n == 2 else 3):
            q, e = langs(k, .3 + .69 * (i + r(0, .6)) / (4 if n == 2 else 3)); s = (1 if i % 2 else -1); a = r(.4, .85) * s
            dela(q, [e[0] * math.cos(a) + e[1] * math.sin(a), -e[0] * math.sin(a) + e[1] * math.cos(a), 0], L * r(.45, .65), rad * .72, n - 1)
    for g in range(3): dela([(g - 1) * .02, .004, 0], [(g - 1) * .38 + r(-.1, .1), 1, 0], r(.25, .32), .0036, 2)
    kl()

# --- Ormbunke ---
kl = cell('ormbunke', 0, 8, 1, 2, .26)
o1, o2, oa = farger((66, 104, 34), (104, 142, 52), (130, 150, 80))
k = kurva([0, .004, 0], [0, 1, 0], .5, 16, darr=.015); ror(k, np.linspace(.003, .0008, 16), oa)
for i in range(30):
    t = .1 + .88 * i / 29; p, d = langs(k, t); L = .118 * math.sin(math.pi * min(1, (t * .82 + .16))) ** .8
    for s in (-1, 1):
        q = kurva(p, [s, .34, r(-.12, .12)], L, 9, darr=.02); ror(q, [.0007] * 9, oa); m = max(5, int(L / .0065)); v = r(.8, 1.15)
        for j in range(m):
            pp, dd = langs(q, (j + .5) / m); l = .0135 * (1 - .75 * j / m) * (L / .118) ** .4
            for z in (-1, 1): blad(pp, [dd[0] * .35 - z * dd[1], dd[1] * .35 + z * dd[0], .05], UPP(.2), l, .0062, 'smal', o1 * v, o2 * v, oa * v, nx=5, ny=8, nerver=3, boj=.15)
kl()

# --- Funkia (hosta) ---
kl = cell('hosta', 1, 8, 1, 1, .17)
blad([0, .008, 0], [0, 1, 0], [0, 0, 1], .152, .125, 'hjarta', *farger((140, 160, 48), (178, 190, 78), (190, 200, 110)), vik=.1, boj=0, nerver=9, langs=True, nx=61, ny=80, flack=.1); kl()

# --- Fallna löv ---
for i, (fo, f, brd) in enumerate([('bjork', farger((196, 150, 40), (214, 178, 70), (170, 120, 40)), .8), ('oval', farger((128, 84, 44), (158, 108, 58), (110, 76, 44)), .5), ('bjork', farger((150, 96, 40), (184, 130, 52), (120, 84, 44)), .76)]):
    kl = cell(f'fallet{i + 1}', 1 + (i % 2) * .5, 9 + i // 2 * .5, .5, .5, .06)
    blad([0, .012, 0], [r(-.1, .1), 1, 0], [0, 0, 1], .044, .044 * brd, fo, *f, vik=.2, boj=.1, tand=.12, nerver=6, skaft=.006, nx=31, ny=50, flack=.25); kl()
kl = cell('fallet4', 1.5, 9.5, .5, .5, .13); ror([[0, .004, 0], [0, .05, 0]], [.0012] * 2, srgb(150, 80, 40)); lonnblad([0, .052, 0], math.pi / 2, .062, 1., np.array([0, 0, 1.]), farger((190, 104, 34), (214, 150, 50), (150, 84, 40))); kl()

# --- Silverpil: smala gråblå blad ---
kl = cell('silver', 2, 8, 2, 2, .3)
s1, s2, sa = farger((112, 134, 116), (152, 170, 150), (176, 188, 172))
for g in range(5):
    k = kurva([(g - 2) * .012, .004, r(-.02, .02)], [(g - 2) * .22 + r(-.1, .1), 1, r(-.1, .2)], r(.18, .26), 10, boj=((g - 2) * .15, 0, 0)); ror(k, np.linspace(.0016, .0007, 10), srgb(120, 108, 86))
    def ett(p, d, t):
        v = r(.75, 1.15); L = r(.04, .058); blad(p, d, UPP(.6), L, L * .17, 'smal', s1 * v, s2 * v, sa * v, roll=r(-.6, .6), vik=.2, boj=r(0, .4), nx=7, ny=18, nerver=4)
    vaxla(k, .06, 1, 15, 38, ett, .5)
kl()

# --- Perenn: ax och långa strån ---
kl = cell('stra', 4, 8, 2, 2, .5)
for i in range(46):
    L = r(.2, .46); f = srgb(118, 142, 58) * r(.7, 1.2) * ([1, 1, 1] if r(0, 1) > .2 else [1.35, 1.02, .7]); a = r(-1, 1)
    k = kurva([a * .05, .002, r(-.03, .03)], [a * .55 + r(-.12, .12), 1, r(-.2, .3)], L, 12, boj=(a * .8, -.2, 0), darr=.03); w = np.linspace(.0032, .0004, 12)[:, None] * r(.7, 1.2)
    d = np.gradient(k, axis=0); n = np.stack([d[:, 1], -d[:, 0], np.zeros(12)], -1); n /= np.linalg.norm(n, axis=1)[:, None]
    lagg(np.stack([k - n * w, k + [0, 0, .001], k + n * w], 1).reshape(-1, 3), rutnat(3, 12), np.repeat(f[None] * np.linspace(.65, 1.2, 12)[:, None], 3, 0))
kl()

# --- Mörkröda runda blad (alunrot) ---
kl = cell('mork', 6, 8, 2, 2, .3)
m = farger((52, 20, 28), (84, 34, 40), (112, 58, 60))
for i in range(20):
    a = r(0, math.pi); l = r(.03, .21); c = np.array([math.cos(a) * l * .55, .03 + math.sin(a) * l, .02 + r(-.01, .03)]); ror([[0, .004, 0], c], [.0012] * 2, m[2]); lonnblad(c, math.pi / 2 + r(-.9, .9), r(.032, .046), r(.75, 1.25), UPP(.45), m)
kl()

# --- Rendering ---
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
v = np.concatenate(V); f = np.concatenate(F); c = np.concatenate(C)
me = bpy.data.meshes.new('blad'); me.from_pydata(v.tolist(), [], f.tolist()); me.shade_smooth()
at = me.color_attributes.new('f', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.c_[np.clip(c, 0, 1), np.ones(len(c))].ravel().astype('f4'))
ob = bpy.data.objects.new('blad', me); sc.collection.objects.link(ob)
print('hörn', len(v), 'ytor', len(f), flush=True)
ka = bpy.data.cameras.new('k'); ka.type = 'ORTHO'; ka.ortho_scale = 10; ka.clip_end = 100
ko = bpy.data.objects.new('k', ka); ko.location = (4, 5, 20); sc.collection.objects.link(ko); sc.camera = ko
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 3
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'
sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '32'
sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0; sc.cycles.transparent_max_bounces = 2; sc.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'; sc.cycles.filter_width = 1.1
def mat(slag):
    m = bpy.data.materials.new(slag); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; n.clear()
    ut, em = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission'); l.new(em.outputs[0], ut.inputs[0])
    if slag == 'farg': a = n.new('ShaderNodeVertexColor'); a.layer_name = 'f'; l.new(a.outputs[0], em.inputs[0])
    if slag == 'ao': a = n.new('ShaderNodeAmbientOcclusion'); a.samples = 1; a.inputs['Distance'].default_value = .22; a.only_local = True; l.new(a.outputs[1], em.inputs[0])
    if slag == 'nor':
        g, mu = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeVectorMath'); mu.operation = 'MULTIPLY_ADD'; mu.inputs[1].default_value = (.5,) * 3; mu.inputs[2].default_value = (.5,) * 3
        l.new(g.outputs['Normal'], mu.inputs[0]); l.new(mu.outputs[0], em.inputs[0])
    return m
ut = {}
for slag, prov in (('farg', 32), ('nor', 24), ('ao', 48)):
    me.materials.clear(); me.materials.append(mat(slag)); sc.cycles.samples = prov; sc.render.filepath = f'{ARB}/{slag}.exr'; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(sc.render.filepath); im.colorspace_settings.name = 'Non-Color'; p = np.empty(W * H * 4, 'f4'); im.pixels.foreach_get(p); ut[slag] = p.reshape(H, W, 4)[::-1]
    print(slag, 'klar', flush=True)
alfa = ut['farg'][..., 3]
from blad_fyll import fyll
d = {k: fyll(x[..., :3] / np.maximum(alfa, 1e-4)[..., None] * (alfa > .02)[..., None], np.where(alfa > .02, alfa, 0)) for k, x in ut.items()}
ts = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.clip(x, 0, 1) ** (1 / 2.4) - .055)
P = f'{ROT}/public/tillgangar/vaxter'
sp = lambda a, n, q: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(f'{P}/{n}', quality=q, method=6, exact=True)
sp(np.dstack([ts(d['farg']), alfa]), 'blad.webp', 88)
sp(np.dstack([d['nor'][..., :2], d['ao'][..., 0]]), 'blad_nor.webp', 88)
# Hur mycket alfan måste skärpas per mipnivå för att lika mycket av kortet ska klara alfatestet
for c in CELL.values():
    u = alfa[round(c['y'] * H):round((c['y'] + c['h']) * H), round(c['x'] * W):round((c['x'] + c['b']) * W)]; mal = (u > .5).mean(); q, tal, vikt = u, 0., 0.
    for m in range(1, 5):
        q = q[:len(q) // 2 * 2, :q.shape[1] // 2 * 2]; q = (q[::2, ::2] + q[1::2, ::2] + q[::2, 1::2] + q[1::2, 1::2]) / 4
        tal += m * (min(3., .5 / max(.05, float(np.quantile(q, 1 - mal)))) - 1); vikt += m * m
    c['t'] = round(max(0., tal / vikt), 3)
json.dump(CELL, open(f'{ROT}/src/varld/vaxter/atlas.json', 'w'), indent=1)
# Kontrollbild mot grå botten
Image.fromarray((np.clip(ts(d['farg'] * (.35 + .65 * d['ao'])) * alfa[..., None] + .55 * (1 - alfa[..., None]), 0, 1) * 255).astype('u1')).save(f'{ARB}/koll.png')
