"""Skär ut paneler ur en implicit kaross: villkorad Delaunay i ett projektionsplan, lyft tillbaka till ytan, rundade kanter och springor."""
import bpy  # ger mathutils
import numpy as np
from mathutils.geometry import delaunay_2d_cdt
from scipy.spatial import cKDTree
from yta import Nat, inuti, jamna, normal, skjut

GROV = 1.0  # 1 = full kvalitet, större = grövre nät
ENKEL = False  # fasade i stället för rundade kanter och springor utan botten, för den lätta modellen


def bas(d):
    d = np.asarray(d, float); d = d / np.linalg.norm(d)
    h = np.array([0, 0, 1.0]) if abs(d[2]) < .9 else np.array([1.0, 0, 0])
    a = np.cross(h, d); a /= np.linalg.norm(a)
    return a, np.cross(d, a), d


def cdt(p, e, typ=0):
    r = delaunay_2d_cdt([tuple(q) for q in p], [tuple(map(int, q)) for q in e], [], typ, 1e-7, True)
    v = np.array([tuple(q) for q in r[0]]); return v, r[1], np.array([list(f) for f in r[2] if len(f) == 3], int).reshape(-1, 3), r[4]


def glesa(q, tol, langst):
    """Glesa ut en tät kurva: behåll bara punkter som behövs för att hålla toleransen, men inga segment längre än langst."""
    q = jamna(q, .002); behall = {0, len(q) - 1}; ko = [(0, len(q) - 1)]
    while ko:
        i, j = ko.pop()
        if j - i < 2: continue
        d = q[j] - q[i]; L = np.linalg.norm(d); m = q[i + 1:j] - q[i]
        e = np.linalg.norm(m - (m @ d)[:, None] * d / max(L * L, 1e-12), axis=1); k = int(np.argmax(e))
        if e[k] > tol: k += i + 1
        elif L > langst or np.sum(np.linalg.norm(np.diff(q[i:j + 1], axis=0), axis=1)) > L * 1.5: k = (i + j) // 2
        else: continue
        behall.add(k); ko += [(i, k), (k, j)]
    return q[sorted(behall)]


def slingor(t):
    """Riktade randslingor för en triangelmängd."""
    k = np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]
    s = {(a, b) for a, b in map(tuple, k)}
    nxt = {}
    for a, b in s:
        if (b, a) not in s: nxt.setdefault(a, []).append(b)
    ut = []
    while nxt:
        a = next(iter(nxt)); L = [a]
        while True:
            m = nxt.get(L[-1])
            if not m: break
            b = m.pop()
            if not m: del nxt[L[-1]]
            if b == L[0]: break
            L.append(b)
        if len(L) > 2: ut.append(L)
    return ut


def region(d, kurvor, fro, skarv=.034):
    """Slingorna (2D, moturs sett utifrån) runt det område av projektionsplanet som innehåller fröpunkten."""
    a, b, d = bas(d); P, E = [], []
    for k in kurvor:
        q = np.c_[k @ a, k @ b]; n = len(P)
        if np.linalg.norm(q[0] - q[-1]) > 1e-4:  # öppna kurvor förlängs lite så att de säkert möter sina grannar
            j = min(3, len(q) - 1); u, w = q[0] - q[j], q[-1] - q[-1 - j]
            q = np.r_[[q[0] + u / np.linalg.norm(u) * skarv], q, [q[-1] + w / np.linalg.norm(w) * skarv]]
        P += list(q); E += [(n + i, n + i + 1) for i in range(len(q) - 1)]
    P = np.array(P); lo, hi = P.min(0) - .05, P.max(0) + .05; n = len(P)
    P = np.r_[P, [[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]]]
    v, ek, t, oe = cdt(P, E)
    hinder = {tuple(sorted(k)) for k, o in zip(ek, oe) if o}
    gr = {}
    for i, f in enumerate(t):
        for j in range(3): gr.setdefault(tuple(sorted((f[j], f[(j + 1) % 3]))), []).append(i)
    s = np.array([np.dot(fro, a), np.dot(fro, b)])
    A, B, C = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    kr = lambda p, q: (q[:, 0] - p[:, 0]) * (s[1] - p[:, 1]) - (q[:, 1] - p[:, 1]) * (s[0] - p[:, 0])
    i = np.where((kr(A, B) >= 0) & (kr(B, C) >= 0) & (kr(C, A) >= 0))[0]
    if not len(i): raise ValueError('fröet ligger utanför')
    tagna, ko = {int(i[0])}, [int(i[0])]
    while ko:
        f = t[ko.pop()]
        for j in range(3):
            k = tuple(sorted((f[j], f[(j + 1) % 3])))
            if k in hinder: continue
            g = gr[k]
            if len(g) < 2: raise ValueError('området läcker ut')
            for m in g:
                if m not in tagna: tagna.add(m); ko.append(m)
    return [v[L] for L in slingor(t[sorted(tagna)])], (a, b, d)


def stada(q, minst):
    """Ta bort nästan sammanfallande punkter men behåll hörn."""
    q = list(q); i = 0
    while i < len(q) and len(q) > 4:
        a, b, c = q[i - 1], q[i], q[(i + 1) % len(q)]
        if np.linalg.norm(c - b) < minst:
            j = (i + 1) % len(q); e = q[(j + 1) % len(q)]
            v = lambda x, y, z: abs(np.arctan2(np.cross(y - x, z - y), np.dot(y - x, z - y))) if np.linalg.norm(y - x) > 1e-9 and np.linalg.norm(z - y) > 1e-9 else 0
            q.pop(j if v(a, b, c) >= v(b, c, e) else i)
        else: i += 1
    return np.array(q)


np_cross = np.cross
def _c2(a, b, *k, **kw):
    a, b = np.asarray(a), np.asarray(b)
    if a.shape[-1] == 2: return a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]
    return np_cross(a, b, *k, **kw)
np.cross = _c2


def vandkanter(F, v, p, n, t, varv=10):
    """Vänd diagonaler så att trianglarnas kanter följer veck i plåten i stället för att korsa dem. Ger lugna speglingar utan fler trianglar."""
    A = lambda a, b, c: np.cross(v[b] - v[a], v[c] - v[a]); t = np.where((A(t[:, 0], t[:, 1], t[:, 2]) < 0)[:, None], t[:, ::-1], t); minne = {}

    def fel(a, b):
        lo, hi = np.minimum(a, b), np.maximum(a, b); k = lo.astype(np.int64) * len(p) + hi; e = np.array([minne.get(q, -1.0) for q in k.tolist()]); i = np.where(e < 0)[0]
        if len(i):
            m = (p[lo[i]] + p[hi[i]]) / 2; h = n[lo[i]] + n[hi[i]]; h /= np.maximum(np.linalg.norm(h, axis=1, keepdims=True), 1e-9)
            e[i] = np.linalg.norm(h - normal(F, m), axis=1) + .25 * np.linalg.norm(n[lo[i]] - n[hi[i]], axis=1); minne.update(zip(k[i].tolist(), e[i].tolist()))
        return e
    for _ in range(varv):
        E = np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]; mot = np.r_[t[:, 2], t[:, 0], t[:, 1]]; tri = np.tile(np.arange(len(t)), 3)
        k = E.min(1).astype(np.int64) * len(p) + E.max(1); o = np.argsort(k, kind='stable'); l = np.where(k[o][:-1] == k[o][1:])[0]; i, j = o[l], o[l + 1]
        a, b, c, d = E[i, 0], E[i, 1], mot[i], mot[j]
        q = n[[a, b, c, d]]; ur = (np.linalg.norm(q - q.mean(0), axis=2).max(0) > .02) & (A(a, d, c) > 1e-9) & (A(d, b, c) > 1e-9)
        lg = lambda x, y: np.linalg.norm(p[x] - p[y], axis=1); vin = lambda x, y, z: np.linalg.norm(np_cross(p[y] - p[x], p[z] - p[x]), axis=1) / np.maximum(np.maximum(lg(x, y), lg(y, z)), lg(x, z)) ** 2
        ur &= np.minimum(vin(a, d, c), vin(d, b, c)) > .045
        a, b, c, d, i, j = [x[ur] for x in (a, b, c, d, tri[i], tri[j])]
        if not len(a): break
        g = fel(a, b) - fel(c, d); g[g < .006] = 0; anv = np.zeros(len(t), bool); t = t.copy(); antal = 0
        for x in np.argsort(-g):
            if g[x] <= 0: break
            if anv[i[x]] or anv[j[x]]: continue
            t[i[x]] = a[x], d[x], c[x]; t[j[x]] = d[x], b[x], c[x]; anv[i[x]] = anv[j[x]] = True; antal += 1
        if antal < 3: break
    return t


class Panel:
    """delar: {'yta': Nat, 'kant': Nat, 'spalt': Nat}"""

    def __init__(s, F, d, kurvor, fro, spalt=.0036, r=.0018, djup=.014, inset=None, ruta=.07, minst=.009, tol=5.2, langs=.055, botten=True, start=3.0, fria=(), kanter=True, vagg=None, bas_F=None):
        """fria: kurvor där ytan slutar utan springa. vagg = (kurvor, djup(p), radie): där blir springan i stället en lackad vägg ner i en ficka."""
        s.F0 = F
        s.vagg = None if vagg is None else (cKDTree(np.concatenate([jamna(k, .002) for k in vagg[0]])), vagg[1], vagg[2])
        s.fri = cKDTree(np.concatenate([jamna(k, .002) for k in fria])) if len(fria) else None
        B = F if bas_F is None else bas_F  # ytan kan ligga på en annan form än den kurvorna ritats på
        s.F = B if inset is None else (lambda p: B(p) + inset(p))
        g = GROV
        sl, (a, b, d) = region(d, kurvor, fro)
        s.ram = (a, b, d); s.start = start

        def lyft(q, f=s.F):
            p, ok = skjut(f, q[:, :1] * a + q[:, 1:] * b + d * start, -d)
            p[np.abs(p[:, 1]) < 4e-4, 1] = 0
            return p, ok
        s.lyft = lyft
        yttre, inre = [], []
        for q in sl:
            q = stada(q, .003)
            p3, ok = s.lyft(q, F)
            if not ok.all(): raise ValueError(f'randen missar ytan i {(~ok).sum()} punkter, t.ex. {(q[~ok][0][:, None] * np.array([a, b])).sum(0).round(3)}')
            y0 = p3[:, 1] == 0; p3[(np.abs(p3[:, 1]) < .007) & (np.roll(y0, 1) | np.roll(y0, -1)), 1] = 0  # hörnen i mittplanet ska ligga exakt där
            # jämna ut avstånden mellan hörnen
            p3 = s._omsampla(p3, langs * g)
            yttre.append(p3); inre.append(s._krymp(p3, spalt, r))
        s.yttre = yttre
        poly = [np.c_[p @ a, p @ b] for p in inre]
        inner = s._inre(poly, ruta * g, minst * g, tol * g)
        P, E, n = [], [], 0
        for q in poly:
            m = len(q); P.append(q); E += [(n + i, n + (i + 1) % m) for i in range(m)]; n += m
        v, _, t, _ = cdt(np.r_[np.concatenate(P), inner], E)
        c = v[t].mean(1); t = t[inuti(poly, c)]
        an = np.unique(t); om = np.full(len(v), -1); om[an] = np.arange(len(an)); v, t = v[an], om[t]
        p, ok = s.lyft(v)
        if not ok.all():
            raise ValueError(f'{(~ok).sum()} punkter i panelen missar ytan')
        nn = normal(s.F, p); s.yta = Nat(p, nn, vandkanter(s.F, v, p, nn, t), v)
        s.kant, s.spalt = Nat(), Nat()
        if kanter:
            for q in poly: s._kant(q, spalt, r, djup, botten)

    def _radie(s, p, spalt, r, nara=.003):
        """Springa och kantradie per hörn."""
        sp, ra, dj = np.full(len(p), float(spalt)), np.full(len(p), float(r)), np.full(len(p), np.nan)
        if s.vagg is not None:
            m = s.vagg[0].query(p)[0] < nara; d = s.vagg[1](p[m])
            sp[m] = 0; ra[m] = np.clip(np.minimum(s.vagg[2], d * .8), .0004, None); dj[m] = d + .005
        return sp, ra, dj

    def _omsampla(s, p, steg):
        """Dela slingan vid hörn och omsampla varje del."""
        n = len(p); e = np.roll(p, -1, 0) - p; e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-12)
        sv = np.degrees(np.arccos(np.clip((np.roll(e, 1, 0) * e).sum(1), -1, 1)))
        sym = s._fri(p); h = [i for i in range(n) if sv[i] > 22 or sym[i] != sym[i - 1]]
        if not h: h = [0]
        ut = []
        for i, j in zip(h, h[1:] + [h[0] + n]): ut.append(glesa(np.take(p, range(i, j + 1), axis=0, mode='wrap'), .00022 * GROV ** 2, steg)[:-1])
        return np.concatenate(ut)

    def _fri(s, p):
        """Kanter (i -> i+1) som ligger i symmetriplanet eller längs en fri kurva: ingen springa där."""
        e = np.roll(p, -1, 0); y0 = np.abs(p[:, 1]) < 4e-4; m = y0 & np.roll(y0, -1)
        if s.fri is not None:
            m = m | ((s.fri.query(p)[0] < .003) & (s.fri.query(e)[0] < .003) & (s.fri.query((p + e) / 2)[0] < .003))
        return m

    def _riktning(s, p, nrm):
        """Utåtriktning i ytan för varje hörn, med geringslängd. Kanter i symmetriplanet räknas inte."""
        n = len(p); t = np.roll(p, -1, 0) - p; t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-12)
        sym = s._fri(p)
        b = np_cross(t, nrm); b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-12)
        b1, b2 = np.roll(b, 1, 0), b
        s1, s2 = np.roll(sym, 1), sym
        m = np.where(s1[:, None], b2, np.where(s2[:, None], b1, b1 + b2))
        m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-12)
        k = 1 / np.clip((m * np.where(s1[:, None], b2, b1)).sum(1), .45, 1)
        k[s1 & s2] = 0
        # där en springa möter en fri kant glider hörnet längs den fria kanten
        for i in np.where(s1 ^ s2)[0]:
            v = -t[i - 1] if s1[i] else t[i]; c = b2[i] if s1[i] else b1[i]
            m[i] = -v; k[i] = 1 / max(.3, abs(v @ c)) * np.sign(-(v @ c)) if abs(v @ c) > 1e-3 else 0
        return m * k[:, None], sym

    def _krymp(s, p, spalt, r):
        sp, ra, _ = s._radie(p, spalt, r); a = (sp / 2 + ra)
        nrm = normal(s.F0, p); b, sym = s._riktning(p, nrm)
        q = p - b * a[:, None]
        if spalt < 0: return q
        tr = cKDTree(np.concatenate([p + (np.roll(p, -1, 0) - p) * f for f in (0, .2, .4, .6, .8)]))
        ok = (tr.query(q)[0] > a * .93) | sym | np.roll(sym, 1)
        return q[ok]

    def _inre(s, poly, ruta, minst, tol):
        al = np.concatenate(poly); lo, hi = al.min(0), al.max(0)
        nx, ny = np.maximum(1, np.ceil((hi - lo) / ruta).astype(int)); h = (hi - lo) / [nx, ny]
        gx, gy = np.meshgrid(np.arange(nx), np.arange(ny), indexing='ij')
        rut = np.c_[lo[0] + gx.ravel() * h[0], lo[1] + gy.ravel() * h[1]]; ut = []; niva = 0
        tr = cKDTree(al); hord = np.array([[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5], [.5, 0], [0, .5], [1, .5], [.5, 1]])
        while len(rut):
            p = (rut[:, None] + hord[None] * h).reshape(-1, 2)
            q, ok = s.lyft(p); n = np.full((len(p), 3), np.nan); n[ok] = normal(s.F, q[ok])
            n = n.reshape(-1, 9, 3); c = p.reshape(-1, 9, 2)
            na = inuti(poly, p).reshape(-1, 9).any(1) | (tr.query(c[:, 4])[0] < np.linalg.norm(h) * .6)
            with np.errstate(invalid='ignore'):
                dv = np.degrees(np.arccos(np.clip(np.nanmin(np.einsum('ikj,ilj->ikl', n, n).reshape(len(n), -1), 1), -1, 1)))
            dela = na & (dv > tol) & (h.max() / 2 >= minst)
            lov = na & ~dela
            ut.append(np.c_[c[lov][:, :5].reshape(-1, 2), np.full(lov.sum() * 5, h.min())])
            r = rut[dela]; h = h / 2
            rut = np.concatenate([r + [i * h[0], j * h[1]] for i in (0, 1) for j in (0, 1)]) if len(r) else r
            niva += 1
        u = np.concatenate(ut); u = u[np.argsort(u[:, 2], kind='stable')]
        _, i = np.unique(np.round(u[:, :2] / 1e-5).astype(np.int64), axis=0, return_index=True); u = u[i]
        u = u[inuti(poly, u[:, :2])]
        dens = np.concatenate([q + (np.roll(q, -1, 0) - q) * f for q in poly for f in (0, .25, .5, .75)])
        return u[cKDTree(dens).query(u[:, :2])[0] > np.minimum(u[:, 2] * .45, .008)][:, :2]

    def _kant(s, q, spalt, r, djup, botten):
        p, _ = s.lyft(q); n = normal(s.F, p); b, sym = s._riktning(p, n); m = len(p)
        bu = b / np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9)
        sp, r, dv = s._radie(p, spalt, r, .003 + .009 * (s.vagg is not None)); r = r[:, None]
        dj = np.full((m, 1), djup, float)
        k = np.sqrt(.5)
        R = [(p, n), (p + b * r * k - n * r * (1 - k), (n + bu) * k), (p + b * r - n * r, bu)]
        S = [R[2], (p + b * r - n * dj, bu)]
        botten = botten and not ENKEL
        if botten: S += [(p + b * r - n * dj, n), (p + b * (r + spalt + .006) - n * dj, n)]
        ed = np.array([i for i in range(m) if not sym[i]], int); e2 = (ed + 1) % m

        def band(ringar, par):
            v = np.concatenate([x[0] for x in ringar]); nn = np.concatenate([x[1] for x in ringar]); t = []
            for i in par:
                A, B, C, D = ed + i * m, e2 + i * m, e2 + (i + 1) * m, ed + (i + 1) * m
                t += [np.c_[A, D, C], np.c_[A, C, B]]
            return Nat(v, nn, np.concatenate(t))
        if not len(ed): return
        s.kant = s.kant + (band([R[0], R[2]], (0,)) if ENKEL else band(R, (0, 1)))
        v = ~np.isnan(dv); alla = ed
        ed = np.array([i for i in alla if v[i] and v[(i + 1) % m]], int); e2 = (ed + 1) % m
        if len(ed): s.kant = s.kant + band([R[2], (p + b * r - n * np.nan_to_num(dv)[:, None], bu)], (0,))
        ed = np.array([i for i in alla if not (v[i] and v[(i + 1) % m])], int); e2 = (ed + 1) % m
        if len(ed): s.spalt = s.spalt + band(S, (0, 2) if botten else (0,))


def projicera(F, d, pkt, steg=.012, start=3.0):
    """Lägg en polylinje på ytan längs riktningen d (utåt). Punkterna är 3D (vilket djup som helst längs d)."""
    d = np.asarray(d, float); d = d / np.linalg.norm(d); p = np.asarray(pkt, float)
    p = p - (p @ d)[:, None] * d + d * start
    q, ok = skjut(F, jamna(p, steg), -d)
    q = q[ok]
    q[np.abs(q[:, 1]) < 2e-5, 1] = 0
    return q


def kron(F, q, d=(-1, 0, 1), b=.03, s=.03):
    """Flytta kurvan q till krönet på en rundad kant: där normalen pekar närmast riktningen d. s = utjämning längs kurvan."""
    from scipy.ndimage import gaussian_filter1d
    d = np.asarray(d, float) / np.linalg.norm(d); q = jamna(q, .01); u = np.cross([0, 1., 0], d); t = np.linspace(-b, b, 81)
    o = (q[:, None] + u * t[None, :, None] + d * .4).reshape(-1, 3); p, ok = skjut(F, o, -d, 1.0); m = np.full(len(o), -1.0); m[ok] = normal(F, p[ok]) @ d
    m = m.reshape(len(q), -1); v = np.clip(m - m.max(1, keepdims=True) + .10, 0, None) ** 2; x = (v * t).sum(1) / v.sum(1)
    x = gaussian_filter1d(x, s / .01, mode='nearest'); p, ok = skjut(F, q + u * x[:, None] + d * .4, -d, 1.0)
    return p[ok]


def avstand(d, kurvor):
    """Funktion som ger avståndet i projektionsplanet till kurvorna (oberoende av djupet längs d)."""
    a, b, _ = bas(d); tr = cKDTree(np.concatenate([jamna(np.c_[k @ a, k @ b], .002) for k in kurvor]))
    return lambda p: tr.query(np.c_[p @ a, p @ b])[0]


def indrag(F, d, k, m, stangd=True):
    """Kurvan flyttad m meter inåt (vänster om färdriktningen, moturs = inåt) i projektionsplanet och lagd på ytan igen."""
    a, b, d = bas(d); q = np.c_[k @ a, k @ b]
    if stangd and np.linalg.norm(q[0] - q[-1]) < 1e-6: q = q[:-1]
    if stangd and np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]) < 0: q = q[::-1]
    t = (np.roll(q, -1, 0) - np.roll(q, 1, 0)) if stangd else np.gradient(q, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    r = q + np.c_[-t[:, 1], t[:, 0]] * m
    r = r[cKDTree(jamna(np.r_[q, q[:1]] if stangd else q, .001)).query(r)[0] > abs(m) * .97]
    if stangd: r = np.r_[r, r[:1]]
    return projicera(F, d, r[:, :1] * a + r[:, 1:] * b, .006)


# ---------- många paneler: parallellt och med mellanlagring ----------
_J = {}


def _ett(i):
    F, L, jobb = _J['F'], _J['L'], _J['jobb']; namn, mat, d, linjer, fro, k = jobb[i]
    ku = [L[n] for n in linjer.split()]
    try:
        import hashlib, os, pickle
        pr = np.concatenate(ku)[::7]; h = hashlib.sha1()
        for x in (np.array(d, float), np.array(fro, float), F(pr + [.004, .003, .002]), F(pr * .97), *ku): h.update(np.round(x, 6).tobytes())
        for n in sorted(k):
            v = k[n]
            if n == 'inset': h.update(np.round(np.r_[v(pr), v(pr + [.02, -.02, .01]), v(pr + [-.04, .01, -.02])], 6).tobytes())
            elif n == 'vagg': h.update(np.round(np.r_[np.concatenate(v[0]).ravel(), v[1](pr), v[2]], 6).tobytes())
            elif n == 'bas_F': h.update(np.round(v(pr), 6).tobytes())
            elif n == 'fria': [h.update(np.round(x, 6).tobytes()) for x in v]
            else: h.update(f'{n}{v}'.encode())
        h.update(f'{GROV}{ENKEL}'.encode()); h.update(open(__file__, 'rb').read())
        c = os.environ.get('PANELCACHE'); c = c and os.path.join(c, h.hexdigest() + '.pkl')  # sätt PANELCACHE till en egen mapp för snabbare ombyggen
        if c and os.path.exists(c): return pickle.load(open(c, 'rb'))
        P = Panel(F, d, ku, np.array(fro, float), **k); ut = (P.yta, P.kant, P.spalt)
        if c: pickle.dump(ut, open(c, 'wb'))
        return ut
    except ValueError as e:
        return f'{namn}: {e}'


def kor(F, L, jobb, n=3):
    """jobb = [(namn, material, riktning, linjer, frö, val)]. Ger {namn: (material, yta, kant, spalt)}."""
    import multiprocessing as mp
    _J.update(F=F, L=L, jobb=jobb); ut = {}
    with mp.get_context('fork').Pool(n) as p:
        for j, r in zip(jobb, p.map(_ett, range(len(jobb)), chunksize=1)):
            if isinstance(r, str): print('FEL', r)
            else: ut[j[0]] = (j[1], *r)
    return ut
