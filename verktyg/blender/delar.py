"""Gemensamma byggstenar för bilarna: rotationskroppar, svep, hjul, bromsar, speglar, inredning, underrede."""
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree
from paneler import cdt, glesa, vandkanter
from yta import Nat, inuti, jamna, mjuk, normal, runda, slata, steg


# ---------- former ----------
def galler(R, stangd_u=False, stangd_v=False):
    """Trianglar för ett rutnät av punkter (n, m, 3). Utsidan är åt du x dv."""
    n, m = R.shape[:2]; i = np.arange(n if stangd_u else n - 1); j = np.arange(m if stangd_v else m - 1); I, J = (q.ravel() for q in np.meshgrid(i, j, indexing='ij'))
    a, b = I * m + J, ((I + 1) % n) * m + J; c, d = ((I + 1) % n) * m + (J + 1) % m, I * m + (J + 1) % m
    return np.r_[np.c_[a, b, c], np.c_[a, c, d]]


def form(R, vinkel=35, **k):
    R = np.asarray(R, float); return slata(R.reshape(-1, 3), galler(R, **k), vinkel)


def svarv(prof, n=64, vinkel=35, a0=0, a1=2 * np.pi):
    """prof = [(radie, y)]. Kropp kring Y-axeln, utsidan till vänster om profilens riktning sedd med y åt höger."""
    p = np.asarray(prof, float); hel = abs(a1 - a0 - 2 * np.pi) < 1e-6
    t = np.linspace(a0, a1, n + 1)[:-1] if hel else np.linspace(a0, a1, n + 1)
    R = np.stack([p[:, None, 0] * np.cos(t), np.broadcast_to(p[:, None, 1], (len(p), len(t))), p[:, None, 0] * np.sin(t)], -1)
    return form(R, vinkel, stangd_v=hel)


def svep(bana, prof, upp=(0, 0, 1), stangd=False, lock=True, vinkel=35, skala=None):
    """Profil [(sida, upp)] längs en bana. skala = funktion av 0..1."""
    b, p = np.asarray(bana, float), np.asarray(prof, float); n = len(b)
    t = np.roll(b, -1, 0) - np.roll(b, 1, 0) if stangd else np.gradient(b, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True); upp = np.broadcast_to(np.asarray(upp, float), t.shape)
    s = np.cross(upp, t); s /= np.linalg.norm(s, axis=1, keepdims=True); u = np.cross(t, s)
    k = np.ones(n) if skala is None else np.asarray(skala(np.linspace(0, 1, n)), float); k = k if k.ndim == 2 else np.c_[k, k]
    R = b[:, None] + s[:, None] * p[None, :, :1] * k[:, None, :1] + u[:, None] * p[None, :, 1:] * k[:, None, 1:]
    o = form(R, vinkel, stangd_u=stangd, stangd_v=True)
    if np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]) > 0: o = o.vand()
    if lock and not stangd: o = o + plugg(R[0], -t[0]) + plugg(R[-1], t[-1])
    return o


def plugg(q, n):
    """Plan yta inuti en slinga."""
    n = np.asarray(n, float) / np.linalg.norm(n); h = np.array([0, 0, 1.]) if abs(n[2]) < .9 else np.array([1., 0, 0]); a = np.cross(h, n); a /= np.linalg.norm(a); b = np.cross(n, a)
    p = np.c_[q @ a, q @ b]; m = len(p)
    v, _, t, _ = cdt(p, [(i, (i + 1) % m) for i in range(m)])
    t = t[inuti([p], v[t].mean(1))]; return Nat(v[:, :1] * a + v[:, 1:] * b + (q @ n).mean() * n, np.tile(n, (len(v), 1)), t)


def lada(s, r=.01, n=3, mitt=(0, 0, 0)):
    """Låda med rundade kanter. s = storlek (x, y, z)."""
    s = np.asarray(s, float) / 2; r = min(r, *(s * .98)); c = s - r
    g = np.r_[-1 * np.ones(1), 1 * np.ones(1)]; V, T, k = [], [], 0
    w = np.tan(np.linspace(-np.pi / 4, np.pi / 4, 2 * n + 1)[:n + 1]); w = np.r_[w, -w[::-1]]; e = np.r_[-np.ones(n + 1), np.ones(n + 1)]
    for ax in range(3):
        for sg in (-1, 1):
            a, b = (ax + 1) % 3, (ax + 2) % 3
            U, W = np.meshgrid(np.arange(2 * n + 2), np.arange(2 * n + 2), indexing='ij'); q = np.zeros((*U.shape, 3)); d = q.copy()
            d[..., ax] = sg; d[..., a] = w[U]; d[..., b] = w[W]; d /= np.linalg.norm(d, axis=-1, keepdims=True)
            q[..., ax] = sg * c[ax]; q[..., a] = e[U] * c[a]; q[..., b] = e[W] * c[b]; q += d * r
            t = galler(q); V.append(np.c_[q.reshape(-1, 3), d.reshape(-1, 3)]); T.append((t if sg > 0 else t[:, ::-1]) + k); k += U.size
    V = np.concatenate(V); return Nat(V[:, :3] + mitt, V[:, 3:], np.concatenate(T))


def kudde(ringar, vinkel=60, lock=True):
    """Loft genom slutna ringar (lista av (m, 3)) med kupade ändar."""
    R = np.asarray(ringar, float)
    if lock:
        a, b = R[0].mean(0), R[-1].mean(0)
        R = np.concatenate([(a + (R[0] - a) * .02)[None], (a + (R[0] - a) * .7 + (R[0].mean(0) - R[1].mean(0)) * .12)[None], R, (b + (R[-1] - b) * .7 + (R[-1].mean(0) - R[-2].mean(0)) * .12)[None], (b + (R[-1] - b) * .02)[None]])
    o = form(R, vinkel, stangd_v=True); c = o.v.mean(0)
    return o if np.sum((o.v - c) * o.n) > 0 else o.vand()


def ellips(m=16, e=2.6):
    a = np.linspace(0, 2 * np.pi, m, endpoint=False); c, s = np.cos(a), np.sin(a)
    return np.c_[np.sign(c) * np.abs(c) ** (2 / e), np.sign(s) * np.abs(s) ** (2 / e)]


def vrid(o, axel, grader, kring=(0, 0, 0)):
    a = np.radians(grader); k = np.zeros(3); k['xyz'.index(axel)] = 1; K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    R = np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K; kring = np.asarray(kring, float); M = np.eye(4); M[:3, :3] = R; M[:3, 3] = kring - R @ kring
    return o.matris(M)


# ---------- hjul. Lokal ram: Y utåt, origo i navet ----------
def dack(R, b, fr, sp=56, n=96, slitbana='sommar'):
    """R = ytterradie, b = bredd, fr = fälgradie. Yttersidan är åt +Y."""
    w = b / 2; h = R - fr
    sida = [(fr - .004, w * .80), (fr + .004, w * .90), (fr + .010, w * .965), (fr + h * .20, w * 1.005), (fr + h * .40, w * 1.022), (fr + h * .58, w * 1.018), (fr + h * .62, w * 1.026), (fr + h * .72, w * 1.008), (fr + h * .86, w * .96), (R - .010, w * .905), (R - .0045, w * .86)]
    ut = svarv(sida[::-1], n)
    # mittribbor med spår runt om
    k = w * .60; g = .0045 if slitbana == 'sommar' else .003; dj = .0065
    sp_y = [-k, -k * .34, k * .34, k]; prof = []; pil = lambda y: R - .0012 * (y / w) ** 2 * 2
    for i, y in enumerate(sp_y): prof += [(pil(y), y - g), (R - dj, y - g + .0012), (R - dj, y + g - .0012), (pil(y), y + g)]
    mitt = svarv(prof[1:-1][::-1] if n > 40 else [(pil(-w * .86) - .006, -w * .86), (pil(-k), -k), (pil(0), 0), (pil(k), k + g)][::-1], n * 3 // 4, 30)
    # skulderblock med tvärspår
    sk = []
    P = sp; f = np.array([0, .14, .20, .94]); t = (np.arange(P)[:, None] + f).ravel() / P * 2 * np.pi; nere = np.tile([1, 1, 0, 0], P).astype(bool)
    ys = np.array([k + g, w * .72, w * .86, w * .90]); r0 = np.array([pil(k), R - .0018, R - .0045, R - .0085])
    r = np.where(nere, r0[:, None] - np.array([.004, .005, .005, .002])[:, None], r0[:, None])
    for s in (1,):
        q = np.stack([r * np.cos(t), np.broadcast_to(ys[:, None] * s, r.shape), r * np.sin(t)], -1)
        o = form(q, 30, stangd_v=True); sk.append(o if s < 0 else o.vand())
    return ut + mitt + sk[0]  # insidan syns aldrig på en parkerad bil


GLES = False  # glesare fälgar i den lätta varianten


def falgskiva(h, ringar, hal, linjer, steg_=.012, djup=.03, veck=(), vinkel=None):
    """Fälgens framsida som höjdfält y = h(u, v): yttre och inre ring, hål med väggar och linjer som nätet följer. u = -x, v = z."""
    if GLES: hal = [glesa(np.r_[q, q[:1]], .0007, .05)[:-1] for q in hal]; ringar = [glesa(np.r_[q, q[:1]], .0009, .05)[:-1] for q in ringar]; linjer = [q[::2] for q in linjer]; steg_ *= 1.7
    P, E, n = [], [], 0
    for q in [*ringar, *hal]:
        m = len(q); P.append(q); E += [(n + i, n + (i + 1) % m) for i in range(m)]; n += m
    for q in veck: q = q[::2] if GLES else q; P.append(q); E += [(n + i, n + i + 1) for i in range(len(q) - 1)]; n += len(q)
    fasta = np.concatenate([*P, *linjer]) if linjer else np.concatenate(P)
    Ro = np.linalg.norm(ringar[0], axis=1).max(); g = np.arange(-Ro, Ro, steg_); U, V = np.meshgrid(g, g); U = U + (np.arange(len(g))[:, None] % 2) * steg_ / 2
    p = np.c_[U.ravel(), V.ravel()]; p = p[inuti([*ringar, *hal], p)]; p = p[cKDTree(fasta).query(p)[0] > steg_ * .5]
    li = [q[inuti([*ringar, *hal], q)] for q in linjer]; li = np.concatenate(li) if li else np.zeros((0, 2))
    if len(li):
        kant = np.concatenate([q + (np.roll(q, -1, 0) - q) * f for q in P for f in (0, .5)]); li = li[cKDTree(kant).query(li)[0] > .0018]
        b = np.ones(len(li), bool)
        for i, j in cKDTree(li).query_pairs(.0016):
            if b[i]: b[j] = False
        li = li[b]
    v, _, t, _ = cdt(np.r_[np.concatenate(P), li, p], E); t = t[inuti([*ringar, *hal], v[t].mean(1))]
    e = 4e-4; ff = lambda q: q[:, 2] - h(q[:, :2]); q = np.c_[v, h(v)]; t = vandkanter(ff, v, q, normal(ff, q), t); hx = (h(v + [e, 0]) - h(v - [e, 0])) / 2 / e; hy = (h(v + [0, e]) - h(v - [0, e])) / 2 / e
    N = np.c_[-hx, -hy, np.ones(len(v))]; N /= np.linalg.norm(N, axis=1, keepdims=True); z = h(v)
    ut = lambda a, b: np.c_[-a[:, 0], b, a[:, 1]]
    o = Nat(ut(v, z), np.c_[-N[:, 0], N[:, 2], N[:, 1]], t)
    if np.sum(np.cross(o.v[o.t[:, 1]] - o.v[o.t[:, 0]], o.v[o.t[:, 2]] - o.v[o.t[:, 0]])[:, 1]) < 0: o.t = o.t[:, ::-1]
    if vinkel: o = slata(o.v, o.t, vinkel)
    for q in hal:
        m = len(q); zz = h(q); c = q.mean(0)
        A = ut(q, zz); B = ut(q + (q - c) * .02, zz - djup); w = form(np.stack([A, B]), 40, stangd_v=True)
        o = o + (w if np.sum(w.n[:, [0, 2]] * (np.array([-c[0], c[1]]) - w.v[:, [0, 2]])) > 0 else w.vand())
    t = o.t; o.t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    return o


def pol(r, a): return np.c_[r * np.cos(a), r * np.sin(a)]


def falg_warp(R=.254):
    """20 tum, fem breda blad med försänkt yta och vassa kantryggar, öppet mellan bladen (Performance)."""
    g, n = np.radians, 5; P = lambda *v: PchipInterpolator(np.array([.16, .26, .40, .57, .78, 1.0]) * R, v); m = lambda x: np.degrees(1 / x)
    fa, fb = P(50, 56, 54, 50, 43, 36), P(43, 35, 20, 9.5, 3.5, .5)  # bladets två kanter i grader
    rl = np.linspace(.17, .953, 33) * R; r = np.linspace(.30, .845, 15) * R; hal, lin, veck = [], [], []
    for k in range(n):
        v = 72 * k + 8; veck += [pol(rl, g(fa(rl) + v)), pol(rl, g(fb(rl) + v))]
        for o in (.0042, .0095): lin += [pol(rl[3:], g(fa(rl[3:]) - o * m(rl[3:]) + v)), pol(rl[3:], g(fb(rl[3:]) + o * m(rl[3:]) + v))]
        u = np.r_[rl[rl < .31 * R], rl[rl > .84 * R]]; lin += [pol(u, g(fa(u) + .0035 * m(u) + v)), pol(u, g(fb(u) - .0035 * m(u) + v))]
        e = np.interp(np.linspace(0, 1, 15), [0, .08, .9, 1], [.004, .0022, .0022, .005]) * m(r); q = pol(r, g(fb(r) - e + v)), pol(r, g(fa(r) - 72 + e + v)); hal.append(runda(np.r_[q[0][::2], q[1][::-1][::2]], .005, 3))

    def h(p):
        rr = np.linalg.norm(p, axis=1); a = np.degrees(np.arctan2(p[:, 1], p[:, 0])); x = np.clip(rr, .16 * R, R); s = x * np.radians(1); u = (a - 8 - fb(x)) % 72; w = fa(x) - fb(x)
        d = np.where(u < w, np.minimum(u, w - u), -np.minimum(u - w, 72 - u)) * s  # avstånd till närmaste kant, plus på bladet
        yta = -.017 + .013 * np.sin(np.clip(rr / R, 0, 1) * np.pi * .86); in_ = steg(.20 * R, .36 * R, rr) * steg(.985 * R, .93 * R, rr)
        rygg = np.interp(d, [-.0035, 0, .0042, .0095, .016], [0, .0010, .0024, -.0022, -.0040])
        return -.007 + (yta + rygg * in_ - .020 * np.clip(-d / .0035, 0, 1) * steg(.19 * R, .27 * R, rr) * steg(.985 * R, .955 * R, rr) + .007) * steg(R, R - .010, rr)
    a = np.linspace(0, 2 * np.pi, 90, endpoint=False); veck += [pol(R * k, np.r_[a, a[:1]]) for k in (.955, .985)]
    skiva = falgskiva(h, [pol(R, a), pol(.031, np.linspace(0, 2 * np.pi, 24, endpoint=False))], hal, lin, .021, .026, veck, 30)
    z = float(h(np.array([[.031, 0]]))[0])
    nav = svarv([(.0005, z + .0035), (.022, z + .0035), (.0265, z + .002), (.028, z - .004), (.031, z - .001)][::-1], 24)
    return skiva, nav


def falg_crossflow(R=.2413):
    """19 tum aerofälg (Model Y): fem stora släta blad, mellan dem ett spår med springa, blank rygg och sluttande yta."""
    g, n = np.radians, 5; P = lambda *v: PchipInterpolator(np.array([.18, .30, .45, .62, .80, 1.0]) * R, v)
    fA, fC, fB = P(84, 88, 86, 82, 76, 69), P(75, 78, 70, 62.5, 57, 53), P(70, 60, 50, 42, 37, 33)  # bladets bakkant, ryggen och nästa blads framkant
    r = np.linspace(.27, .90, 17) * R; dr = np.interp(np.linspace(0, 1, 17), [0, .12, .85, 1], [2.2, 0, 0, 1.8]); rl = np.linspace(.20, .965, 40) * R; m = lambda x: np.degrees(1 / x); hal, lin, veck = [], [], []
    for k in range(n):
        v = 72 * k; a, c = pol(r, g(fA(r) + v - dr)), pol(r, g(np.minimum(fC(r), fA(r) - .006 * m(r)) + v + dr)); hal.append(runda(np.r_[a[::2], c[::-1][::2]], .004, 3))
        veck += [pol(rl, g(f(rl) + o * m(rl) + v)) for f, o in ((fC, -.0065), (fB, .0026), (fB, 0))]

    def h(p):
        rr = np.linalg.norm(p, axis=1); a = np.degrees(np.arctan2(p[:, 1], p[:, 0])); x = np.clip(rr, .18 * R, R); u = (fA(x) - a) % 72; s = x * np.radians(1)
        c, b = (fA(x) - fC(x)) * s, (fA(x) - fB(x)) * s; u = u * s; t = np.clip((u - c - .0065) / np.maximum(b - .0026 - c - .0065, 1e-3), 0, 1)
        yta = -.016 + .011 * np.sin(np.clip(rr / R, 0, 1) * np.pi * .92)
        d = np.where(u < c, .012 * steg(0, 1, u / np.maximum(c, 1e-3)), np.where(u < c + .0065, .012 - .008 * np.clip((u - c) / .0065, 0, 1), .004 + .012 * t)) * np.clip((b - u) / .0026, 0, 1)
        return -.007 + (yta - d * steg(.20 * R, .32 * R, rr) * steg(.975 * R, .92 * R, rr) + .007) * steg(R, R - .012, rr)
    a = np.linspace(0, 2 * np.pi, 84, endpoint=False); lin += [pol(R * k, a[::2]) for k in (.92, .975)]
    skiva = falgskiva(h, [pol(R, a), pol(.030, np.linspace(0, 2 * np.pi, 24, endpoint=False))], hal, lin, .017, .024, veck, 26)
    z = float(h(np.array([[.030, 0]]))[0])
    return skiva, svarv([(.0005, z + .002), (.026, z + .002), (.0285, z + .001), (.0292, z - .002), (.030, z - .001)][::-1], 24)


def hjul(R, b, falg, Rf, skiva_r=.1775, slitbana='sommar', grov=False):
    """Delar i hjulets ram: däck, fälg, fälgbana, nav, bromsskiva."""
    global GLES
    GLES = grov; w = b / 2; sk, nav = falg(Rf); y = w * .80 - .006; g = .5 if grov else 1
    lapp = svarv([(Rf - .001, y - .008), (Rf + .001, y + .001), (Rf + .005, y + .005), (Rf + .010, y + .0045), (Rf + .012, y - .001), (Rf + .010, y - .008)][::-1], int(80 * g))
    bana = svarv([(Rf - .002, y - .010), (Rf - .012, y - .035), (Rf - .022, y - .06), (Rf - .024, -w * .5), (Rf - .012, -w * .75), (Rf + .008, -w * .82), (Rf + .010, -w * .80)], int(48 * g))
    bana = Nat(bana.v, -bana.n, bana.t[:, ::-1]) if np.sum(bana.n[:, [0, 2]] * bana.v[:, [0, 2]]) > 0 else bana
    dk = dack(R, b, Rf + .010, slitbana=slitbana, n=32 if grov else 60, sp=15 if grov else 34)
    d = svarv([(.070, y - .040), (.078, y - .042), (.080, y - .062), (skiva_r, y - .062), (skiva_r, y - .094), (.08, y - .094)][::-1], int(56 * g), 30)
    return dict(gummi=dk, falg=sk.flytta((0, y, 0)) + nav.flytta((0, y, 0)), kant=lapp, bana=bana, skiva=d)


def ok(R, y, b=.062, h=.058, a0=-34, a1=34, stor=True):
    """Bromsok kring skivan, i hjulets ram men fast i bilen. Sitter bakom navet (mot -x)."""
    a = np.radians(np.linspace(a0, a1, 14)); m = np.pi - a; w = b / 2
    p = np.array([(-h * .72, -w), (h * .28, -w), (h * .44, -w * .6), (h * .44, w * .6), (h * .28, w), (-h * .30, w), (-h * .72, w * .82)])
    k = 1 - .22 * (np.abs(np.linspace(-1, 1, 14)) ** 6)
    q = np.stack([[(R + r * kk) * np.cos(v), y + yy * (1 if kk > .9 else .9), (R + r * kk) * np.sin(v)] for v, kk in zip(m, k) for r, yy in p]).reshape(14, len(p), 3)
    o = form(q, 32, stangd_v=True); c = q.reshape(-1, 3).mean(0)
    o = o if np.sum((o.v - c) * o.n) > 0 else o.vand()
    return o + plugg(q[0], [np.sin(m[0]), 0, -np.cos(m[0])]) + plugg(q[-1], [-np.sin(m[-1]), 0, np.cos(m[-1])])
