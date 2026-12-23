"""
Mjuka figurer ur avståndsfunktioner f(P) -> avstånd (negativt inuti). Ytan nätas, glesas till önskat antal trianglar,
dras tillbaka till f = 0 och får normaler ur gradienten, så att den ser rund ut även med få trianglar. Färgfält skärs in
i nätet längs g = 0 så att gränserna blir skarpa. Ram: x höger, y upp, z bakåt (nosen mot -z), meter.
"""
import numpy as np
from yta import slata

A = lambda *p: np.array(p, float)


# ---------- former ----------
def ellipsoid(c, r, vrid=None):
    c, r = np.array(c, float), np.broadcast_to(np.array(r, float), 3)

    def f(P):
        p = P - c
        if vrid is not None: p = p @ vrid  # världen -> formens egna axlar
        a = np.sqrt(((p / r) ** 2).sum(1)); b = np.sqrt(((p / r ** 2) ** 2).sum(1))
        return a * (a - 1) / np.maximum(b, 1e-9)
    return f


def kapsel(a, b, ra, rb=None):
    a, b = np.array(a, float), np.array(b, float); rb = ra if rb is None else rb; d = b - a; L = d @ d

    def f(P):
        t = np.clip((P - a) @ d / L, 0, 1); return np.linalg.norm(P - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)
    return f


def bana(pkt, radier, n=24):
    """Slät slang genom punkterna med varierande radie. radier = tal per punkt, eller (rx, ry) för platt tvärsnitt sett ur banans ram."""
    p = kurva(pkt, n); t = np.linspace(0, 1, len(p)); r = np.interp(t, np.linspace(0, 1, len(radier)), radier) if len(radier) < 4 else _mjuk1(t, radier)

    def f(P):
        ut = np.full(len(P), 9.)
        for i in range(len(p) - 1):
            a, d = p[i], p[i + 1] - p[i]; u = np.clip((P - a) @ d / (d @ d), 0, 1)
            ut = np.minimum(ut, np.linalg.norm(P - a - u[:, None] * d, axis=1) - (r[i] + (r[i + 1] - r[i]) * u))
        return ut
    return f


def _mjuk1(t, v):
    from scipy.interpolate import PchipInterpolator
    return PchipInterpolator(np.linspace(0, 1, len(v)), v)(t)


def kurva(pkt, n=24):
    """Slät kurva med n + 1 jämnt fördelade punkter."""
    from scipy.interpolate import make_interp_spline
    q = np.asarray(pkt, float)
    if len(q) > 2:
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1) ** .5)]; q = make_interp_spline(s, q, k=min(3, len(q) - 1), bc_type='natural' if len(q) > 3 else None)(np.linspace(0, s[-1], 300))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; u = np.linspace(0, s[-1], n + 1)
    return np.stack([np.interp(u, s, q[:, k]) for k in range(3)], 1)


def lada(c, s, r=.01, vrid=None):
    """Låda med hela måtten s och rundning r."""
    c, h = np.array(c, float), np.array(s, float) / 2; r = min(r, *h) * .999

    def f(P):
        p = P - c
        if vrid is not None: p = p @ vrid
        q = np.abs(p) - (h - r); return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
    return f


def cylinder(c, axel, h, R, r=.004):
    c, axel = np.array(c, float), np.array(axel, float) / np.linalg.norm(axel)

    def f(P):
        p = P - c; y = p @ axel; x = np.linalg.norm(p - y[:, None] * axel, axis=1); q = np.c_[x - (R - r), np.abs(y) - (h / 2 - r)]
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
    return f


def plan(p, n):
    """Negativt på baksidan av planet (mot -n)."""
    n = np.array(n, float) / np.linalg.norm(n); p = np.array(p, float); return lambda P: (P - p) @ n


def vrid(x=0, y=0, z=0):
    """Vridning i grader, först z, sedan x, sedan y. Kolumnerna är formens axlar i världen."""
    x, y, z = np.radians([x, y, z]); c, s = np.cos, np.sin
    X = A([1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]); Y = A([c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]); Z = A([c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1])
    return Y @ X @ Z


def ihop(*fs, k=0.):
    """Union. k = hur mjukt formerna flyter ihop, meter."""
    def f(P):
        a = fs[0](P)
        for g in fs[1:]:
            b = g(P)
            if k: h = np.maximum(k - np.abs(a - b), 0) / k; a = np.minimum(a, b) - h * h * k * .25
            else: a = np.minimum(a, b)
        return a
    return f


def mjmin(a, b, k):
    """Samma mjuka union för redan uträknade avstånd."""
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25


def mjmax(a, b, k): return -mjmin(-a, -b, k)


def gemensamt(a, b, k=0.):
    g = ihop(lambda P: -a(P), lambda P: -b(P), k=k); return lambda P: -g(P)


def utan(a, b, k=0.): return gemensamt(a, lambda P: -b(P), k)


def spegel(f): return lambda P: f(np.c_[np.abs(P[:, 0]), P[:, 1:]])


def flytt(f, d=(0, 0, 0), R=None, s=1.):
    d = np.array(d, float); return lambda P: f(((P - d) if R is None else (P - d) @ R) / s) * s


def tjockare(f, d): return lambda P: f(P) - d


# ---------- nät ----------
class Bit:
    """Trianglar med normaler, stil per hörn och benvikter."""

    def __init__(s, v, n, t, stil, ben, vikt):
        s.v, s.n, s.t, s.stil, s.ben, s.vikt = v, n, t, stil, ben, vikt  # stil = (n, 8): r g b råhet metall mönster färgplats lampa

    def __add__(s, o):
        return Bit(np.r_[s.v, o.v], np.r_[s.n, o.n], np.r_[s.t, o.t + len(s.v)], np.r_[s.stil, o.stil], np.r_[s.ben, o.ben], np.r_[s.vikt, o.vikt])

    def matris(s, R=None, d=(0, 0, 0)):
        R = np.eye(3) if R is None else R; t = s.t if np.linalg.det(R) > 0 else s.t[:, ::-1]
        return Bit(s.v @ R.T + np.array(d, float), s.n @ R.T, t, s.stil, s.ben, s.vikt)

    def spegla(s, byt=None):
        b = s.matris(np.diag([-1., 1, 1]))
        if byt is not None: b = Bit(b.v, b.n, b.t, b.stil, byt[b.ben], b.vikt)
        return b


def summa(l):
    u = l[0]
    o = np.cumsum([0] + [len(b.v) for b in l]); return Bit(*(np.concatenate([getattr(b, a) for b in l]) for a in ('v', 'n')), np.concatenate([b.t + k for b, k in zip(l, o)]), *(np.concatenate([getattr(b, a) for b in l]) for a in ('stil', 'ben', 'vikt'))) if len(l) > 1 else u


def _stil(s, n):
    """stil = dict(farg=(r,g,b) linjärt eller plats 1/2, ra=, metall=, monster=, lampa=)"""
    f = s.get('farg', (.5, .5, .5)); p = 0
    if isinstance(f, (int, np.integer)): p = f; f = (s.get('ton', 1.),) * 3
    return np.tile(np.r_[f, s.get('ra', .5), s.get('metall', 0), s.get('monster', 0), p, s.get('lampa', 0)], (n, 1)).astype(float)


def _vikter(ben, v):
    """ben = nummer, eller funktion P -> [(nummer, vikt), ...]."""
    B, W = np.zeros((len(v), 4), int), np.zeros((len(v), 4))
    if callable(ben):
        l = [(np.broadcast_to(b, len(v)), np.broadcast_to(w, len(v))) for b, w in ben(v)]
        b, w = np.stack([x[0] for x in l], 1), np.stack([x[1] for x in l], 1).astype(float)
        i = np.argsort(-w, 1, kind='stable')[:, :4]; b, w = np.take_along_axis(b, i, 1), np.take_along_axis(w, i, 1)  # tyngsta benet först
        B[:, :b.shape[1]], W[:, :b.shape[1]] = b, w; W /= np.maximum(W.sum(1, keepdims=True), 1e-9); B[W == 0] = 0
    else: B[:, 0] = ben; W[:, 0] = 1
    return B, W


def bit(v, t, stil, ben=0, vinkel=40, n=None):
    """Vanligt nät med uträknade normaler, delade där vinkeln är skarpare än angivet."""
    if n is None: o = slata(v, t, vinkel); v, n, t = o.v, o.n, o.t
    return Bit(v, n, t, _stil(stil, len(v)), *_vikter(ben, v))


def _natning(f, lo, hi, h):
    ax = [np.arange(a - h, b + 2 * h, h) for a, b in zip(lo, hi)]; S = tuple(len(a) for a in ax)
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3); D = np.concatenate([f(G[i:i + 200000]) for i in range(0, len(G), 200000)]).reshape(S); I = D < 0
    sm, an, Q = np.zeros((np.prod(S), 3)), np.zeros(np.prod(S)), []; ix = np.arange(np.prod(S)).reshape(S); st = [S[1] * S[2], S[2], 1]
    for a in range(3):
        s0, s1 = [slice(None)] * 3, [slice(None)] * 3; s0[a], s1[a] = slice(0, -1), slice(1, None)
        m = I[tuple(s0)] != I[tuple(s1)]; e = ix[tuple(s0)][m]; d0, d1 = D[tuple(s0)][m], D[tuple(s1)][m]; p = G[e].copy(); p[:, a] += h * d0 / (d0 - d1)
        b, c = (a + 1) % 3, (a + 2) % 3; cell = np.stack([e, e - st[b], e - st[b] - st[c], e - st[c]], 1)
        for k in range(4): np.add.at(sm, cell[:, k], p); np.add.at(an, cell[:, k], 1)
        ut = d0 < 0; Q.append(np.where(ut[:, None], cell, cell[:, ::-1]))
    Q = np.concatenate(Q); u, inv = np.unique(Q, return_inverse=True); return sm[u] / an[u][:, None], inv.reshape(-1, 4)


def grad(f, P, h=.0012):
    g = np.stack([f(P + d) - f(P - d) for d in np.eye(3) * h], 1); return g / (2 * h)


def _till(f, v, tak, varv=3):
    for _ in range(varv):
        d, g = f(v), grad(f, v); st = -d[:, None] * g / np.maximum((g * g).sum(1, keepdims=True), .05); L = np.linalg.norm(st, axis=1, keepdims=True)
        v = v + st * np.minimum(1, tak / np.maximum(L, 1e-9))
    return v


def _glesa(v, q, tri, sym):
    import bpy
    me = bpy.data.meshes.new('g'); me.from_pydata(v.tolist(), [], q.tolist()); ob = bpy.data.objects.new('g', me); bpy.context.scene.collection.objects.link(ob)
    n = sum(len(p) - 2 for p in q.tolist()); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tri / n); m.use_collapse_triangulate = True
    if sym: m.use_symmetry = True; m.symmetry_axis = 'X'
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', v); e.calc_loop_triangles(); t = np.empty(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', t)
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return v.reshape(-1, 3), t.reshape(-1, 3).astype(int)


def _skar(f, v, t, g):
    """Delar trianglarna längs g = 0. Hörn nära gränsen flyttas dit i stället, så att det inte blir flisor."""
    e = np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], 1); e = np.unique(e, axis=0); L = np.full(len(v), 9.); l = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1); np.minimum.at(L, e[:, 0], l); np.minimum.at(L, e[:, 1], l)
    d = g(v); G = grad(g, v); gn = np.linalg.norm(G, axis=1); nara = np.abs(d) < .22 * L * np.maximum(gn, .05)
    if nara.any():
        p = v[nara] - d[nara, None] * G[nara] / np.maximum((G[nara] ** 2).sum(1, keepdims=True), 1e-4); st = p - v[nara]; q = np.linalg.norm(st, axis=1); ok = q < .3 * L[nara]; i = np.where(nara)[0][ok]; v = v.copy(); v[i] = _till(f, p[ok], .01, 2); d[i] = 0
    s = np.sign(d).astype(int); m = s[e[:, 0]] * s[e[:, 1]] < 0; c = e[m]; a, b = v[c[:, 0]].copy(), v[c[:, 1]].copy(); da = d[c[:, 0]]
    for _ in range(14):
        k = (a + b) / 2; dk = g(k); u = np.sign(dk) == np.sign(da); a[u] = k[u]; b[~u] = k[~u]
    ny = _till(f, (a + b) / 2, .02, 2); nr = {tuple(x): i + len(v) for i, x in enumerate(c)}; v = np.r_[v, ny]; ut, sida = [], []
    for tr in t:
        s3 = s[tr]
        if (s3 >= 0).all() or (s3 <= 0).all(): ut.append(tr); sida.append(s3.sum()); continue
        # vrid så att hörnet som ligger ensamt på sin sida kommer först
        z = np.where(s3 == 0)[0]
        if len(z): i = z[0]; a0, b0, c0 = np.roll(tr, -i); q = nr[tuple(sorted((b0, c0)))]; ut += [(a0, b0, q), (a0, q, c0)]; sida += [s[b0], s[c0]]; continue
        i = next(i for i in range(3) if s3[i] != s3[(i + 1) % 3] and s3[i] != s3[(i + 2) % 3]); a0, b0, c0 = np.roll(tr, -i); p, q = nr[tuple(sorted((a0, b0)))], nr[tuple(sorted((a0, c0)))]
        ut += [(a0, p, q)]; sida.append(s[a0])
        if np.linalg.norm(v[p] - v[c0]) < np.linalg.norm(v[b0] - v[q]): ut += [(p, b0, c0), (p, c0, q)]
        else: ut += [(p, b0, q), (b0, c0, q)]
        sida += [s[b0]] * 2
    return v, np.array(ut, int), np.array(sida)


GLES = [1.]  # alla kroppars mål för antalet trianglar gånger det här


def kropp(f, lo, hi, h, tri, stil, falt=(), bort=(), ben=0, sym=False, ngrad=.0015):
    """Nätar f inom lådan. falt = [(g, stil)]: där g < 0 gäller den stilen, sista vinner. bort = [g]: där g < 0 tas ytan bort. stil None = bara ett snitt, så att smala band runt det säkert träffar."""
    v, q = _natning(f, lo, hi, h); v = _till(f, v, h, 3); v, t = _glesa(v, q, int(tri * GLES[0]), sym); v = _till(f, v, h * 1.5, 3); vilken = np.zeros(len(t), int)
    for k, g in enumerate([*bort, *(x[0] for x in falt)]):
        # följ med varje gammal triangels stil genom delningen: räkna om ur mittpunkten i stället för att hålla reda på arv
        v, t, _ = _skar(f, v, t, g)
    m = v[t].mean(1); kvar = np.ones(len(t), bool)
    falt = [x for x in falt if x[1] is not None]
    for g in bort: kvar &= g(m) >= 0
    t, m = t[kvar], m[kvar]; vilken = np.zeros(len(t), int)
    for k, (g, _) in enumerate(falt): vilken[g(m) < 0] = k + 1
    ar = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1) > 1e-9; t, vilken = t[ar], vilken[ar]
    nyck = np.c_[t.ravel(), np.repeat(vilken, 3)]; u, inv = np.unique(nyck, axis=0, return_inverse=True); v2 = v[u[:, 0]]; t2 = inv.reshape(-1, 3)
    n = grad(f, v2, ngrad); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    fn = np.cross(v2[t2[:, 1]] - v2[t2[:, 0]], v2[t2[:, 2]] - v2[t2[:, 0]]); fel = (fn * n[t2].sum(1)).sum(1) < 0; t2[fel] = t2[fel][:, ::-1]
    S = np.stack([_stil(s, 1)[0] for s in [stil, *(x[1] for x in falt)]])[u[:, 1]]
    return Bit(v2, n, t2, S, *_vikter(ben, v2))


def block(c, s, stil, R=None, ben=0):
    """Enkel låda med tolv trianglar."""
    q = np.array([(x, y, z) for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)]) * np.array(s, float); t = np.array([(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)])
    return bit((q if R is None else q @ R.T) + np.array(c, float), t, stil, ben, vinkel=30)


def ror(pkt, r, sidor, stil, n=0, ben=0, lock=True, mjuk=True):
    """Rör längs en kurva. r = radie eller lista (jämnt fördelad). n = antal steg."""
    p = kurva(pkt, n) if n else np.asarray(pkt, float); m = len(p); R = np.interp(np.linspace(0, 1, m), np.linspace(0, 1, len(r)), r) if np.ndim(r) else np.full(m, r)
    T = np.gradient(p, axis=0) if m > 2 else np.tile(p[1] - p[0], (2, 1)); T /= np.linalg.norm(T, axis=1, keepdims=True); a = A(0, 1, 0) if abs(T[0, 1]) < .9 else A(1, 0, 0); U = []
    for d in T: a = a - (a @ d) * d; a /= np.linalg.norm(a); U.append(a)
    U = np.array(U); W = np.cross(T, U); w = np.linspace(0, 2 * np.pi, sidor + 1)[:-1]; N = U[:, None] * np.cos(w)[None, :, None] + W[:, None] * np.sin(w)[None, :, None]
    V = p[:, None] + N * R[:, None, None]; i, j = (x.ravel() for x in np.meshgrid(np.arange(m - 1), np.arange(sidor), indexing='ij')); k = (j + 1) % sidor
    t = np.r_[np.c_[i * sidor + j, i * sidor + k, (i + 1) * sidor + k], np.c_[i * sidor + j, (i + 1) * sidor + k, (i + 1) * sidor + j]]; v, nn = V.reshape(-1, 3), N.reshape(-1, 3)
    if lock:
        for e, s in ((0, -1), (m - 1, 1)):
            o = len(v); v = np.r_[v, V[e]]; nn = np.r_[nn, np.tile(T[e] * s, (sidor, 1))]; x = np.arange(1, sidor - 1); q = np.c_[np.full(len(x), o), o + x, o + x + 1]; t = np.r_[t, q if s > 0 else q[:, ::-1]]
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); fel = (fn * nn[t].sum(1)).sum(1) < 0; t[fel] = t[fel][:, ::-1]
    return bit(v, t, stil, ben, n=nn)


def svarv(prof, seg, stil, c=(0, 0, 0), axel=(1, 0, 0), ben=0, vinkel=38, fas=0.):
    """Rotationskropp. prof = [(radie, längs axeln)] eller med ett tredje värde: egen stil från den punkten till nästa."""
    axel = np.array(axel, float) / np.linalg.norm(axel); a = np.cross(axel, A(0, 0, 1) if abs(axel[2]) < .9 else A(0, 1, 0)); a /= np.linalg.norm(a); b = np.cross(axel, a); w = np.linspace(0, 2 * np.pi, seg + 1)[:-1] + fas; ut = []
    ring = lambda r, x: np.array(c, float) + axel * x + (a * np.cos(w)[:, None] + b * np.sin(w)[:, None]) * r; j = np.arange(seg); k = (j + 1) % seg; V, T, St = [], [], []
    for i in range(len(prof) - 1):
        q = np.r_[ring(*prof[i][:2]), ring(*prof[i + 1][:2])]; t = []
        if prof[i][0] > 1e-6: t.append(np.c_[j, k, seg + k])
        if prof[i + 1][0] > 1e-6: t.append(np.c_[j, seg + k, seg + j])
        t = np.concatenate(t) + 2 * seg * i; V.append(q); T.append(t); St += [prof[i][2] if len(prof[i]) > 2 else stil] * len(t)
    V, T = np.concatenate(V), np.concatenate(T); o = slata(V, T, vinkel)
    # utåt = bort från profilens inre: avgörs av riktningen, profilen ritas med utsidan till höger sett längs axeln
    ar = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1) > 1e-14; St = [s for s, x in zip(St, ar) if x]
    ut = {}
    for i, s in enumerate(St): ut.setdefault(id(s), (s, []))[1].append(i)
    l = []
    for s, ix in ut.values(): u, inv = np.unique(o.t[ix], return_inverse=True); l.append(Bit(o.v[u], o.n[u], inv.reshape(-1, 3), _stil(s, len(u)), *_vikter(ben, o.v[u])))
    return summa(l)


def vand(b): return Bit(b.v, -b.n, b.t[:, ::-1], b.stil, b.ben, b.vikt)


def pa_yta(f, pkt, bredd, stil, ben=0, n=14, hojd=.0015, spets=True, mitt=False):
    """Ett band som ligger på ytan: en mun, en rand, ett reflexband. bredd = tal eller lista längs bandet. mitt = böjer sig även på tvären, med så många spalter."""
    p = _till(f, kurva(pkt, n), .05, 6); N = grad(f, p); N /= np.linalg.norm(N, axis=1, keepdims=True); T = np.gradient(p, axis=0); S = np.cross(N, T); S /= np.linalg.norm(S, axis=1, keepdims=True); w = np.interp(np.linspace(0, 1, n + 1), np.linspace(0, 1, np.size(bredd)), np.atleast_1d(bredd)) / 2
    if spets: w = w * np.sqrt(np.clip(1 - np.linspace(-1, 1, n + 1) ** 4, .02, 1))
    V, M = [], []
    for k in np.linspace(-1, 1, (2 if mitt is True else mitt) + 1) if mitt else (-1, 1): q = _till(f, p + S * (w * k)[:, None], .05, 4); g = grad(f, q); g /= np.linalg.norm(g, axis=1, keepdims=True); V.append(q + g * hojd); M.append(g)
    i = np.arange(n); m = n + 1; t = np.concatenate([np.r_[np.c_[i, i + 1, m + i + 1], np.c_[i, m + i + 1, m + i]] + k * m for k in range(len(V) - 1)]); v, nn = np.concatenate(V), np.concatenate(M)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); fel = (fn * nn[t].sum(1)).sum(1) < 0; t[fel] = t[fel][:, ::-1]; return bit(v, t, stil, ben, n=nn)


def dekal(f, c, hoger, upp, kant, stil, hojd=.002, ringar=(.55, 1), ben=0):
    """Rund eller avrundad skylt som följer ytan f. kant = (n, 2) punkter runt mitten c."""
    c, x, y = np.array(c, float), np.array(hoger, float), np.array(upp, float); z = np.cross(x, y); kant = np.asarray(kant, float); m = len(kant); v = np.concatenate([[c]] + [c + (kant[:, :1] * x + kant[:, 1:] * y) * r for r in ringar]); j = np.arange(m); k = (j + 1) % m
    t = [np.c_[np.zeros(m, int), 1 + j, 1 + k]]
    for i in range(len(ringar) - 1): a, b = 1 + i * m, 1 + (i + 1) * m; t += [np.c_[a + j, b + j, b + k], np.c_[a + j, b + k, a + k]]
    return _pa(f, v, np.concatenate(t), z, stil, hojd, ben)


def _pa(f, v, t, z, stil, hojd, ben=0):
    """Lägger platta trianglar på ytan, sett längs -z."""
    v = v + z * .03
    for _ in range(40): v = v - f(v)[:, None] * z * .9
    n = grad(f, v); n /= np.linalg.norm(n, axis=1, keepdims=True); v = v + n * hojd; fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); fel = fn @ z < 0; t[fel] = t[fel][:, ::-1]; return bit(v, t, stil, ben, n=n)


def rundrekt(b, h, r, n=3):
    a = np.concatenate([np.linspace(k, k + 1, n + 1) for k in range(4)]) * np.pi / 2; s = np.repeat(A([1, 1], [-1, 1], [-1, -1], [1, -1]), n + 1, 0); return s * A(b / 2 - r, h / 2 - r) + r * np.c_[np.cos(a), np.sin(a)]


def rund(r, n): a = np.arange(n) * 2 * np.pi / n; return r * np.c_[np.cos(a), np.sin(a)]


def skymning(delar, mottagare, stralar=64, langd=.7, mark=.45, fro=5):
    """Hur mycket av omgivningen varje hörn ser, 0..1. delar = nät som skymmer."""
    from mathutils.bvhtree import BVHTree
    alla = summa(delar); tr = BVHTree.FromPolygons(alla.v.tolist(), alla.t.tolist()); g = np.random.default_rng(fro); u = (np.arange(stralar) + .5) / stralar; fi = np.arange(stralar) * 2.39996; r = np.sqrt(u); lok = np.c_[r * np.cos(fi), r * np.sin(fi), np.sqrt(1 - u)]
    v, n = mottagare.v, mottagare.n; a = np.where(np.abs(n[:, :1]) < .8, A(1, 0, 0), A(0, 1, 0)); s = np.cross(n, a); s /= np.linalg.norm(s, axis=1, keepdims=True); q = np.cross(n, s); ut = np.zeros(len(v)); kast = tr.ray_cast
    for i in range(len(v)):
        w = g.uniform(0, 6.28); c, z = np.cos(w), np.sin(w); d = lok[:, :1] * (s[i] * c + q[i] * z) + lok[:, 1:2] * (q[i] * c - s[i] * z) + lok[:, 2:] * n[i]; o = (v[i] + n[i] * .003).tolist(); k = 0.
        for e in d.tolist():
            tr_ = kast(o, e, langd)[3]
            if tr_ is not None: k += max(0., 1 - (tr_ / langd) ** .7)
            elif e[1] < -.02: k += mark * max(0., 1 - o[1] / -e[1] / .8)
        ut[i] = 1 - k / stralar
    return ut
