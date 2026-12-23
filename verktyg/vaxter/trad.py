"""Växer fram träden: grenverk som rör, kvistar som kort. Bara numpy.
  python verktyg/vaxter/trad.py   ->  public/tillgangar/vaxter/trad.bin + src/varld/vaxter/trad.json
bygg(namn) används också av skog.py, som fotograferar träden till kort för avståndet. Björkarna behövs bara där."""
import json, math, os, sys
import numpy as np
ROT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
nrm = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
UPP = np.array([0, 1., 0])

class Trad:
    def __init__(s, fro):
        s.g = np.random.default_rng(fro); s.v = []; s.n = []; s.uv = []; s.rad = []; s.i = [[], [], []]; s.antal = 0; s.kort = []
    def r(s, a, b): return float(s.g.uniform(a, b))
    def ror(s, p, rad, sidor, niva):
        p = np.asarray(p); rad = np.asarray(rad); m = len(p); d = nrm(np.gradient(p, axis=0))
        a = np.empty_like(p); a[0] = nrm(np.cross(d[0], [.13, .2, 1])) # parallelltransport så att barken inte vrider sig
        for k in range(1, m): a[k] = nrm(a[k - 1] - d[k] * (a[k - 1] @ d[k]))
        b = np.cross(d, a); v = np.linspace(0, 2 * math.pi, sidor + 1); n = np.cos(v)[None, :, None] * a[:, None] + np.sin(v)[None, :, None] * b[:, None]
        l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        s.v.append((p[:, None] + n * rad[:, None, None]).reshape(-1, 3)); s.n.append(n.reshape(-1, 3))
        varv = max(1, round(2 * math.pi * rad.max() / .5))
        s.uv.append(np.stack([np.broadcast_to(v / (2 * math.pi) * varv, (m, sidor + 1)), np.broadcast_to(l[:, None], (m, sidor + 1))], -1).reshape(-1, 2)); s.rad.append(rad.repeat(sidor + 1))
        i = np.arange(m * (sidor + 1)).reshape(m, sidor + 1) + s.antal; q = np.stack([i[:-1, :-1], i[1:, 1:], i[1:, :-1], i[:-1, :-1], i[:-1, 1:], i[1:, 1:]], -1).reshape(-1)
        s.i[niva].append(q); s.antal += m * (sidor + 1)
    def gren(s, p, d, L, n, darr, drag):
        """drag(t) = hur mycket riktningen dras uppåt (+) eller nedåt (-) per meter."""
        p = np.array(p, float); d = nrm(np.array(d, float)); ut = [p.copy()]; h = L / (n - 1)
        for k in range(n - 1):
            d = nrm(d + s.g.normal(0, darr, 3) * math.sqrt(h) + UPP * drag(k / (n - 1)) * h); p = p + d * h; ut.append(p.copy())
        return np.array(ut)
def langs(k, t):
    x = min(t, .9999) * (len(k) - 1); i = int(x); f = x - i; return k[i] * (1 - f) + k[i + 1] * f, nrm(k[i + 1] - k[i])
def ut_fran(d, vinkel, az):
    a = nrm(np.cross(d, UPP if abs(d[1]) < .95 else [1, 0, 0])); b = np.cross(d, a); return nrm(d * math.cos(vinkel) + (a * math.cos(az) + b * math.sin(az)) * math.sin(vinkel))

def bjork(fro, H, krona, bredd, fot):
    """Vårtbjörk: smal stam, uppåtsträvande grenar med hängande kvistar."""
    s = Trad(fro); st = s.gren([0, -.1, 0], [s.r(-.04, .04), 1, s.r(-.04, .04)], H, 30, .028, lambda t: .05)
    t = np.linspace(0, 1, 30); rs = fot * (1 - t) ** .9 * (1 + .55 * np.exp(-t * H / .22)) + .008; s.ror(st, rs, 12, 0)
    az = s.r(0, 6); n1 = int(H * 3.4)
    for i in range(n1):
        q = (i + s.r(-.3, .3)) / n1; tt = krona + (.985 - krona) * max(0, q) ** .92; p, d = langs(st, tt); az += 2.4 + s.r(-.35, .35)
        prof = max(0, 1 - q) ** .62 * min(1, .6 + 1.9 * max(0, q)); L = bredd * prof * s.r(.5, 1.3) + .4
        r0 = min(.5 * np.interp(tt, t, rs), .007 + .0085 * L)
        k = s.gren(p, ut_fran(d, math.radians(66 - 36 * q + s.r(-12, 12)), az), L, 9, .16, lambda u: .45 - 1.5 * u * u); s.ror(k, np.linspace(r0, .0035, 9), 6 if L > 1.4 else 5, 1)
        for j in range(int(L * 3.6) + 1):
            u = s.r(.3, 1); p2, d2 = langs(k, u); L2 = (.34 * L * (1.05 - u) + s.r(.25, .6)); k2 = s.gren(p2, ut_fran(d2, s.r(.5, .95), s.r(0, 6.28)), L2, 5, .3, lambda u: -.9 - u); s.ror(k2, np.linspace(max(.0035, r0 * .36), .0022, 5), 3, 2)
            for m in range(int(L2 / .19) + 1):
                p3, d3 = langs(k2, 1 if m == 0 else s.r(.1, 1)); s.kvist(p3, nrm(d3 * .55 + [s.r(-.3, .3), -1.05, s.r(-.3, .3)]), s.r(.4, .66), 0)
        for _ in range(2): s.kvist(k[-1], nrm(langs(k, 1)[1] + [0, -.9, 0]), s.r(.45, .7), 0)
    s.mitt = lambda y: st[np.clip(np.searchsorted(st[:, 1], y), 0, 29)]
    return s
def rund(fro, H, bredd, fot, delning):
    """Rundkronigt lövträd (lönn/oxel): kort stam som delar sig i flera grova grenar."""
    s = Trad(fro); hs = H * delning; st = s.gren([0, -.1, 0], [s.r(-.05, .05), 1, s.r(-.05, .05)], H * .8, 20, .05, lambda t: .05)
    t = np.linspace(0, 1, 20); rs = fot * (1 - t) ** .75 * (1 + .5 * np.exp(-t * H / .2)) + .01; s.ror(st, rs, 12, 0); az = s.r(0, 6); mitt = np.array([0, H * .62, 0])
    def inne(p): return np.linalg.norm((p - mitt) / [bredd, H * .4, bredd])
    n1 = 13
    for i in range(n1):
        q = i / (n1 - 1); tt = delning + (.99 - delning) * q; p, d = langs(st, tt); az += 2.4 + s.r(-.3, .3); L = (bredd * 1.12 * math.sqrt(max(.08, 1 - (q * .92) ** 2)) + .3) * s.r(.88, 1.08)
        r0 = min(.6 * np.interp(tt, t, rs), .012 + .013 * L); k = s.gren(p, ut_fran(d, math.radians(58 - 30 * q + s.r(-8, 8)), az), L, 11, .22, lambda u: .32 - .2 * u); s.ror(k, np.linspace(r0, .006, 11), 7, 1)
        for j in range(int(L * 4.2)):
            u = s.r(.22, 1) ** .8; p2, d2 = langs(k, u); L2 = min(1.7, (.42 * L * (1.1 - u) + s.r(.3, .7))); k2 = s.gren(p2, ut_fran(d2, s.r(.5, 1.05), s.r(0, 6.28)), L2, 6, .4, lambda u: .35); s.ror(k2, np.linspace(max(.005, r0 * .36), .0028, 6), 4, 1 if L2 > 1.2 else 2)
            for m in range(int(L2 / .16) + 1):
                p3, d3 = langs(k2, 1 if m == 0 else s.r(.2, 1)); d4 = ut_fran(d3, s.r(0, .9), s.r(0, 6.28)); s.kvist(p3, nrm(d4 + [0, .15, 0]), s.r(.42, .7), 1)
    s.mitt = lambda y: np.array([0, H * .5, 0]); s.inne = inne
    return s
def kvist(s, p, d, l, slag):
    s.kort.append((p, d, l, slag))
Trad.kvist = kvist

def fardig(s):
    """Ger kortens ramar: läge, x-axel, y-axel (växtriktning), utåtböjd normal, skugga."""
    P = np.array([k[0] for k in s.kort]); D = np.array([k[1] for k in s.kort]); L = np.array([k[2] for k in s.kort]); M = np.array([s.mitt(p[1]) for p in P]); g = s.g
    ut = P + D * L[:, None] * .5 - M; ut[:, 1] = ut[:, 1] * .3 + .35 * np.linalg.norm(ut[:, [0, 2]], axis=1); R = np.linalg.norm(ut[:, [0, 2]], axis=1)
    n = nrm(nrm(ut) + g.normal(0, .55, P.shape)); x = nrm(np.cross(D, n)); 
    y = P[:, 1]; hull = np.array([np.quantile(R[np.abs(y - a) < 1.0], .93) for a in y]); ao = np.clip(.42 + .62 * (R / (hull + 1e-6)) ** 1.3, .4, 1)
    o = g.permutation(len(P)); return dict(p=P[o], x=x[o], y=D[o], n=nrm(ut)[o], l=L[o], ao=ao[o], slag=np.array([k[3] for k in s.kort])[o])

SORTER = {
    'bjork1': lambda: bjork(11, 16.5, .38, 3.5, .155),
    'bjork2': lambda: bjork(23, 13.0, .20, 3.1, .125),
    'rund': lambda: rund(5, 8.5, 2.85, .15, .22),
}
def bygg(namn): s = SORTER[namn](); return s, fardig(s)

if __name__ == '__main__':
    buf = bytearray(); meta = {}
    def lagg(a):
        while len(buf) % 4: buf.append(0)
        o = len(buf); buf.extend(a.tobytes()); return o
    for namn in ['rund']:
        s, k = bygg(namn); v = np.concatenate(s.v); n = np.concatenate(s.n); uv = np.concatenate(s.uv); r = np.concatenate(s.rad); nivaer = [np.concatenate(i) if i else np.zeros(0, int) for i in s.i]; i = np.concatenate(nivaer)
        sk = float(np.abs(v).max()); q = lambda a, m: np.round(np.clip(a / m, -1, 1) * 32767).astype('<i2')
        Q = np.stack([k['x'], k['y'], np.cross(k['x'], k['y'])], -1); w = np.sqrt(np.maximum(0, 1 + Q[:, 0, 0] + Q[:, 1, 1] + Q[:, 2, 2])) / 2
        # Kvaternion ur rotationsmatrisen (robust variant)
        K = np.empty((len(Q), 4))
        for j, m in enumerate(Q):
            T = np.trace(m)
            if T > 0: a = math.sqrt(T + 1) * 2; K[j] = [(m[2, 1] - m[1, 2]) / a, (m[0, 2] - m[2, 0]) / a, (m[1, 0] - m[0, 1]) / a, a / 4]
            else:
                z = int(np.argmax(np.diag(m))); a1, a2 = (z + 1) % 3, (z + 2) % 3; a = math.sqrt(1 + m[z, z] - m[a1, a1] - m[a2, a2]) * 2
                K[j, z] = a / 4; K[j, a1] = (m[a1, z] + m[z, a1]) / a; K[j, a2] = (m[a2, z] + m[z, a2]) / a; K[j, 3] = (m[a2, a1] - m[a1, a2]) / a
        meta[namn] = dict(skala=sk, horn=len(v), index=[len(a) for a in nivaer], kort=len(k['p']),
            p=lagg(np.c_[q(v, sk), q(r[:, None], 1)]), n=lagg(np.c_[np.round(n * 127), np.zeros(len(n))].astype('i1')), uv=lagg(uv.astype('<f4')), i=lagg(i.astype('<u4' if len(v) > 65535 else '<u2')), i32=len(v) > 65535,
            kp=lagg(np.c_[q(k['p'], sk), q(k['l'][:, None], 4)]), kq=lagg(q(K, 1)), kn=lagg(np.c_[np.round(k['n'] * 127), np.round(k['ao'] * 127)].astype('i1')))
        print(namn, 'trianglar', [len(a) // 3 for a in nivaer], 'kort', len(k['p']), 'höjd', round(v[:, 1].max(), 1), 'bredd', round(np.ptp(v[:, 0]), 1))
    open(f'{ROT}/public/tillgangar/vaxter/trad.bin', 'wb').write(buf); json.dump(meta, open(f'{ROT}/src/varld/vaxter/trad.json', 'w')); print(len(buf) // 1024, 'kB')
