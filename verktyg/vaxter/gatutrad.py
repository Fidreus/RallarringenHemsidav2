"""Träden till resten av gatan, med samma växtregler som trad.py men fler former och färdiga glesare nivåer för avstånd. Bara numpy.
  python verktyg/vaxter/gatutrad.py   ->  public/tillgangar/vaxter/gatutrad.bin + src/varld/gata/vaxter/gatutrad.json"""
import json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__)); from trad import ROT, Trad, bjork, langs, nrm, rund, ut_fran, fardig
# Varje rör sparas med antal ringar och sidor, så att glesare nivåer kan plockas ur samma hörn
gammal = Trad.ror
def ror(s, p, rad, sidor, niva): s.__dict__.setdefault('ror_', []).append((s.antal, len(p), sidor, niva, float(np.max(rad)))); gammal(s, p, rad, sidor, niva)
Trad.ror = ror

def hog(fro, H, bredd, fot, bas, n1, branta, kvist=.62, stammar=1, tat=1.):
    """Högt lövträd med genomgående stam och uppåtsträvande grova grenar (ask, asp). stammar = 2 ger en tvillingstam från samma rot."""
    s = Trad(fro); st0 = None
    for m in range(stammar):
        lut = (m - .5) * .13 if stammar > 1 else 0; h = H * (1 - .1 * m); st = s.gren([(m - .5) * .5 if stammar > 1 else 0, -.15, 0], [lut + s.r(-.03, .03), 1, s.r(-.05, .05)], h, 26, .03, lambda t: .05); st0 = st if st0 is None else st0
        t = np.linspace(0, 1, 26); rs = fot * (1 - .16 * m) * (1 - t) ** .8 * (1 + .5 * np.exp(-t * h / .3)) + .01; s.ror(st, rs, 12, 0); az = s.r(0, 6)
        for i in range(n1):
            q = (i + s.r(-.3, .3)) / n1; tt = bas + (.985 - bas) * min(1, max(0, q)); p, d = langs(st, tt); az += 2.4 + s.r(-.35, .35); prof = math.sin(math.pi * min(1, .22 + .78 * max(0, q)) ** .8) ** .6; L = bredd * prof * s.r(.7, 1.12) * 1.15 + .5
            r0 = min(.55 * np.interp(tt, t, rs), .01 + .012 * L); k = s.gren(p, ut_fran(d, math.radians(branta - 22 * q + s.r(-10, 10)), az), L, 10, .2, lambda u: .28 - .12 * u); s.ror(k, np.linspace(r0, .006, 10), 6, 1)
            for j in range(int(L * 2.6 * tat) + 1):
                u = s.r(.25, 1) ** .8; p2, d2 = langs(k, u); L2 = min(2.1, .36 * L * (1.12 - u) + s.r(.4, .9)); k2 = s.gren(p2, ut_fran(d2, s.r(.45, .95), s.r(0, 6.28)), L2, 5, .35, lambda u: .25); s.ror(k2, np.linspace(max(.006, r0 * .36), .0032, 5), 3, 1 if L2 > 1.3 else 2)
                for v in range(int(L2 / .34 * tat) + 1): p3, d3 = langs(k2, 1 if v == 0 else s.r(.15, 1)); s.kvist(p3, nrm(ut_fran(d3, s.r(0, .9), s.r(0, 6.28)) + [0, .12, 0]), s.r(.8, 1.25) * kvist, 1)
    s.mitt = lambda y: st0[np.clip(np.searchsorted(st0[:, 1], y), 0, 25)] * [0, 1, 0]; return s
def frukt(fro, H, bredd, fot):
    """Fruktträd: kort stam, öppen skål av knotiga grenar med beskurna toppar."""
    s = Trad(fro); hs = H * .3; st = s.gren([0, -.08, 0], [s.r(-.1, .1), 1, s.r(-.1, .1)], hs + .08, 9, .12, lambda t: .05); s.ror(st, np.linspace(fot * 1.25, fot * .85, 9), 9, 0); az = s.r(0, 6)
    for i in range(6):
        az += 1.05 + s.r(-.25, .25); L = bredd * s.r(.95, 1.3); k = s.gren(langs(st, s.r(.82, 1))[0], ut_fran(np.array([0, 1., 0]), math.radians(s.r(38, 66)), az), L, 10, .42, lambda u: .55 - .1 * u); s.ror(k, np.linspace(fot * .52, .009, 10), 6, 0)
        for j in range(int(L * 6.5)):
            u = s.r(.2, 1); p2, d2 = langs(k, u); L2 = s.r(.3, .8) * (1.15 - .4 * u) * H / 4; k2 = s.gren(p2, ut_fran(d2, s.r(.5, 1.15), s.r(0, 6.28)), L2, 5, .6, lambda u: .9); s.ror(k2, np.linspace(.0105, .0036, 5), 3, 1)
            for v in range(int(L2 / .11) + 1): p3, d3 = langs(k2, 1 if v == 0 else s.r(.15, 1)); s.kvist(p3, nrm(ut_fran(d3, s.r(.2, 1.1), s.r(0, 6.28)) + [0, .3, 0]), s.r(.3, .5), 1)
    s.mitt = lambda y: np.array([0, H * .5, 0]); return s
def ungt(fro, H, bredd, fot):
    """Ungt gatuträd: rak pinnstam och en gles, uppåtstående krona."""
    s = Trad(fro); st = s.gren([0, -.08, 0], [s.r(-.03, .03), 1, s.r(-.03, .03)], H * .96, 14, .016, lambda t: .05); t = np.linspace(0, 1, 14); rs = fot * (1 - t) ** .8 + .006; s.ror(st, rs, 8, 0); az = 0.
    for i in range(12):
        q = i / 11; tt = .42 + .56 * q; p, d = langs(st, tt); az += 2.4; L = bredd * (1.15 - .75 * q) * s.r(.8, 1.2); k = s.gren(p, ut_fran(d, math.radians(s.r(34, 56)), az), L, 7, .35, lambda u: .5); s.ror(k, np.linspace(.6 * np.interp(tt, t, rs), .004, 7), 4, 1)
        for j in range(int(L * 9) + 2): p3, d3 = langs(k, 1 if j == 0 else s.r(.2, 1)); s.kvist(p3, nrm(ut_fran(d3, s.r(.1, .9), s.r(0, 6.28)) + [0, .2, 0]), s.r(.36, .58), 1)
    s.mitt = lambda y: np.array([0, H * .6, 0]); return s
def tall(fro, H, bredd, fot, bas, varv):
    """Tall: raka stammen, våningar av vågräta grenar med barrkuddar uppåt i ytterändarna."""
    s = Trad(fro); st = s.gren([0, -.12, 0], [s.r(-.04, .04), 1, s.r(-.04, .04)], H, 22, .035, lambda t: .05); t = np.linspace(0, 1, 22); rs = fot * (1 - t) ** .8 * (1 + .4 * np.exp(-t * H / .25)) + .012; s.ror(st, rs, 11, 0)
    for v in range(varv):
        q = v / (varv - 1); tt = bas + (.97 - bas) * q ** .95; az = s.r(0, 6)
        for i in range(5):
            p, d = langs(st, min(.99, tt + s.r(-.012, .012))); az += 1.257 + s.r(-.3, .3); L = bredd * (1 - q ** 1.7) ** .6 * min(1, .72 + 1.4 * q) * s.r(.6, 1.15) + .3; k = s.gren(p, ut_fran(d, math.radians(78 - 34 * q + s.r(-9, 9)), az), L, 9, .24, lambda u: .12 + .35 * u); s.ror(k, np.linspace(min(.5 * np.interp(tt, t, rs), .012 + .011 * L), .008, 9), 5, 1)
            for j in range(int(L * 4.4) + 2):
                u = s.r(.34, 1) ** .7; p2, d2 = langs(k, u); L2 = s.r(.25, .6) * (.7 + .3 * L / bredd); k2 = s.gren(p2, nrm(ut_fran(d2, s.r(.4, 1.), s.r(0, 6.28)) * [1, .5, 1] + [0, .25, 0]), L2, 4, .3, lambda u: .8); s.ror(k2, np.linspace(.008, .005, 4), 3, 2)
                for w in range(4): p3, d3 = langs(k2, [1, 1, .6, .3][w]); s.kvist(p3, nrm(d3 * .7 + [s.r(-.7, .7), s.r(.2, .9), s.r(-.7, .7)]), s.r(.4, .56), 0)
    s.mitt = lambda y: np.array([0, max(H * bas, y - .5), 0]); return s

SORTER = {  # blad och vinterkvist = artens nummer i arter.json, bark 0 = grå, 1 = björk, 2 = tall
    'bjork1': (lambda: bjork(11, 16.5, .30, 3.6, .165), 1), 'bjork2': (lambda: bjork(23, 13.0, .20, 3.1, .125), 1), 'ask': (lambda: hog(41, 19, 5.6, .27, .2, 24, 58, stammar=2, tat=.8), 0), 'asp': (lambda: hog(52, 11.5, 2.7, .12, .24, 24, 50, .55), 0),
    'rund': (lambda: rund(5, 6.0, 2.3, .11, .22), 0), 'frukt': (lambda: frukt(8, 3.8, 1.7, .075), 0), 'ungt': (lambda: ungt(14, 4.2, .95, .035), 0), 'tall': (lambda: tall(31, 12.5, 3.2, .16, .34, 13), 2), 'talltat': (lambda: tall(37, 6.0, 2.6, .12, .1, 11), 2)
}
buf = bytearray(); meta = {}
def lagg(a):
    while len(buf) % 4: buf.append(0)
    o = len(buf); buf.extend(a.tobytes()); return o
def glest(s, val):
    """Trianglar för en nivå. val(tubens nivå, största radie) ger [ringsteg, antal sidor] eller None."""
    ut = []
    for a, m, sid, niva, rad in s.ror_:
        w = val(niva, rad)
        if not w: continue
        ri = np.unique(np.r_[np.arange(0, m - 1, w[0]), m - 1]); si = np.unique(np.round(np.linspace(0, sid, min(sid, w[1]) + 1)).astype(int)); g = a + ri[:, None] * (sid + 1) + si[None]
        ut.append(np.stack([g[:-1, :-1], g[1:, 1:], g[1:, :-1], g[:-1, :-1], g[:-1, 1:], g[1:, 1:]], -1).reshape(-1))
    return np.concatenate(ut) if ut else np.zeros(0, int)
for namn, (f, bark) in SORTER.items():
    s = f(); k = fardig(s); v = np.concatenate(s.v); n = np.concatenate(s.n); uv = np.concatenate(s.uv); rad = np.concatenate(s.rad); topp = float(max(v[:, 1].max(), (k['p'] + k['y'] * k['l'][:, None])[:, 1].max())); krona = float(np.quantile(np.linalg.norm(k['p'][:, [0, 2]], axis=1), .97))
    # nära, mellan, långt bort med grenar, bara stam (under lövverket)
    niv = [glest(s, lambda q, r: (1, 99) if q < 2 else None if bark == 2 else (2, 3)), glest(s, lambda q, r: (2, 7 if q == 0 else 3) if q < 2 else None), glest(s, lambda q, r: (3, 5) if q == 0 else (4, 2) if q == 1 and r > .012 else None), glest(s, lambda q, r: (4, 5) if q == 0 else None)]
    kvar = np.unique(np.concatenate(niv)); ny = np.full(len(v), -1); ny[kvar] = np.arange(len(kvar)); v, n, uv, rad = v[kvar], n[kvar], uv[kvar], rad[kvar]; niv = [ny[i] for i in niv]
    sk = float(np.abs(v).max()) * 1.01; q = lambda a, m: np.round(np.clip(a / m, -1, 1) * 32767).astype('<i2'); assert len(v) < 65536
    meta[namn] = dict(bark=bark, skala=sk, hojd=round(topp, 2), krona=round(krona, 2), horn=len(v), kort=len(k['p']), index=[len(i) for i in niv], p=lagg(np.c_[q(v, sk), q(np.minimum(rad, .3)[:, None], .3)]), n=lagg(np.c_[np.round(n * 127), np.full(len(n), bark * 60)].astype('i1')), uv=lagg(np.round(np.c_[uv[:, 0] % 8 * 8000, np.minimum(uv[:, 1], 32) * 2000]).astype('<u2')), i=lagg(np.concatenate(niv).astype('<u2')),
        kp=lagg(np.c_[q(k['p'], sk), q(k['l'][:, None], 2)]), kx=lagg(np.c_[np.round(k['x'] * 127), np.round(k['ao'] * 127)].astype('i1')), ky=lagg(np.c_[np.round(k['y'] * 127), np.zeros(len(k['p']))].astype('i1')), kn=lagg(np.c_[np.round(k['n'] * 127), np.zeros(len(k['p']))].astype('i1')))
    print(namn, 'höjd', round(topp, 1), 'krona', round(krona, 1), 'hörn', len(v), 'trianglar', [len(i) // 3 for i in niv], 'kort', len(k['p']))
open(f'{ROT}/public/tillgangar/vaxter/gatutrad.bin', 'wb').write(buf); json.dump(meta, open(f'{ROT}/src/varld/gata/vaxter/gatutrad.json', 'w')); print(len(buf) // 1024, 'kB')
