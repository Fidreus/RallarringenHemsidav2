"""
Ytor för bilkarosser. Karossen är en implicit yta F(p) = 0: runt avrundade snitt mellan släta höjdfält (sida, ovansida,
front, bak) som loftas ur längsgående nyckelkurvor. Paneler skärs ut ur ytan med projicerade kurvor. Normalerna tas ur
gradienten av F, så skärningar och skarvar stör inte reflexerna.
Ram: X framåt, Y vänster, Z upp, meter. Origo mitt mellan axlarna i marknivå.
"""
import numpy as np
from scipy.interpolate import BSpline, PchipInterpolator, RectBivariateSpline, UnivariateSpline, make_interp_spline
from scipy.spatial import cKDTree


# ---------- kurvor ----------
def kurva(pkt, s=0.0):
    """Slät funktion genom [(x, v), ...]. s = tillåten avvikelse i meter (utjämning)."""
    p = np.array(sorted(pkt), float)
    if s:
        f = UnivariateSpline(p[:, 0], p[:, 1], k=min(4, len(p) - 1), s=len(p) * s * s)
    elif len(p) > 3:
        f = make_interp_spline(p[:, 0], p[:, 1], k=3, bc_type='natural')
    else:
        f = PchipInterpolator(p[:, 0], p[:, 1])
    a, b = p[0, 0], p[-1, 0]
    da, db = float(f.derivative()(a)), float(f.derivative()(b))
    return lambda x: np.where(x < a, f(a) + da * (x - a), np.where(x > b, f(b) + db * (x - b), f(np.clip(x, a, b))))


def pch(pkt):
    p = np.array(sorted(pkt), float)
    f = PchipInterpolator(p[:, 0], p[:, 1])
    return lambda x: f(np.clip(x, p[0, 0], p[-1, 0]))


def steg(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * t * (t * (t * 6 - 15) + 10)


def bula(x, bredd):
    return np.exp(-(x / bredd) ** 2)


# ---------- loftade höjdfält ----------
class Loft:
    """Höjdfält h(u, a) ur nyckelkurvor [(a_k(u), h_k(u))]: varje tvärsnitt är en B-spline med nycklarna som styrpunkter."""

    def __init__(s, u, a, nycklar, grad=3, extra=None):
        U, A = np.arange(u[0], u[1] + u[2] / 2, u[2]), np.arange(a[0], a[1] + a[2] / 2, a[2])
        n = len(nycklar)
        kn = np.r_[[0] * grad, np.linspace(0, 1, n - grad + 1), [1] * grad]
        t = np.linspace(0, 1, 700)
        B = BSpline(kn, np.eye(n), grad)(t)
        ka = np.array([np.broadcast_to(k[0](U) if callable(k[0]) else k[0], U.shape) for k in nycklar])
        kh = np.array([np.broadcast_to(k[1](U) if callable(k[1]) else k[1], U.shape) for k in nycklar])
        sa, sh = B @ ka, B @ kh
        H = np.empty((len(U), len(A)))
        for i in range(len(U)):
            x, y = sa[:, i], sh[:, i]
            x = np.maximum.accumulate(x + np.arange(len(x)) * 1e-9)
            H[i] = np.interp(A, x, y)
            lo, hi = A < x[0], A > x[-1]
            H[i, lo] = y[0] + (A[lo] - x[0]) * (y[6] - y[0]) / (x[6] - x[0])
            H[i, hi] = y[-1] + (A[hi] - x[-1]) * (y[-1] - y[-7]) / (x[-1] - x[-7])
        if extra is not None:
            H += extra(U[:, None], A[None, :])
        s.b = (U[0], U[-1], A[0], A[-1])
        s.f = RectBivariateSpline(U, A, H, kx=3, ky=3)

    def __call__(s, u, a):
        return s.f.ev(np.clip(u, s.b[0], s.b[1]), np.clip(a, s.b[2], s.b[3]))

    def grad(s, u, a):
        u, a = np.clip(u, s.b[0], s.b[1]), np.clip(a, s.b[2], s.b[3])
        return s.f.ev(u, a, dx=1), s.f.ev(u, a, dy=1)


def spant(sp, u, a):
    """Loft ur spant {u: [(a, h), ...]} med samma antal styrpunkter i varje spant."""
    us = sorted(sp); T = np.array([sp[i] for i in us], float)
    fa = [PchipInterpolator(us, T[:, k, 0]) for k in range(T.shape[1])]
    fh = [make_interp_spline(us, T[:, k, 1], k=3, bc_type='natural') for k in range(T.shape[1])]
    c = lambda f: (lambda x: f(np.clip(x, us[0], us[-1])))
    return Loft(u, a, [(c(p), c(q)) for p, q in zip(fa, fh)])


def avst(h, v, loft, u, a, tak=3.0):
    """Ungefärligt avstånd till höjdfältet: (h - loft(u, a)) / |grad|. v = +1/-1 utåtriktning."""
    gu, ga = loft.grad(u, a)
    return v * (h - loft(u, a)) / np.sqrt(1 + np.minimum(gu * gu + ga * ga, tak * tak))


P = 2.4  # exponent > 2 ger krökningskontinuerliga avrundningar


def snitt(a, b, r):
    """Avrundat snitt av två halvrum (negativt inuti)."""
    u, v = np.maximum(a + r, 0), np.maximum(b + r, 0)
    return np.minimum(np.maximum(a, b), -r) + (u ** P + v ** P) ** (1 / P)


def union(a, b, r):
    return -snitt(-a, -b, r)


# ---------- strålar och normaler ----------
def normal(F, p, h=6e-4):
    n = np.empty_like(p)
    for i in range(3):
        d = np.zeros(3); d[i] = h
        n[:, i] = F(p + d) - F(p - d)
    n[np.abs(p[:, 1]) < 1e-6, 1] = 0
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def skjut(F, o, d, langd=6.0, varv=90):
    """Första träffen längs strålarna. Ger punkter och mask."""
    d = d / np.linalg.norm(d, axis=-1, keepdims=True)
    d = np.broadcast_to(d, o.shape)
    t, kvar, forra = np.zeros(len(o)), np.ones(len(o), bool), np.zeros(len(o))
    inne = np.zeros(len(o), bool)
    for _ in range(varv):
        i = np.where(kvar)[0]
        if not len(i): break
        f = F(o[i] + d[i] * t[i, None])
        tr = f <= 1e-5
        inne[i[tr]] = True; kvar[i[tr]] = False
        j = i[~tr]
        forra[j] = t[j]
        t[j] += np.maximum(f[~tr] * 0.8, 4e-4)
        kvar[j[t[j] > langd]] = False
    i = np.where(inne)[0]
    a, b = forra[i], t[i]
    for _ in range(24):
        m = (a + b) / 2
        f = F(o[i] + d[i] * m[:, None]) <= 0
        b = np.where(f, m, b); a = np.where(f, a, m)
    t[i] = (a + b) / 2
    return o + d * t[:, None], inne


def jamna(p, avstand):
    """Omsampla en polylinje med jämnt avstånd."""
    p = np.asarray(p, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    ok = np.r_[True, np.diff(s) > 1e-9]
    p, s = p[ok], s[ok]
    n = max(2, int(round(s[-1] / avstand)) + 1)
    q = np.linspace(0, s[-1], n)
    return np.stack([np.interp(q, s, p[:, k]) for k in range(p.shape[1])], 1)


def mjuk(pkt, hard=(), n=24, stangd=False):
    """Slät 2D/3D-kurva genom punkterna (centripetal). hard = index där kurvan får ett hörn."""
    pkt = np.asarray(pkt, float)
    if stangd:
        h = sorted(hard)
        if h:
            pkt = np.r_[pkt[h[0]:], pkt[:h[0] + 1]]; hard = [i - h[0] for i in h if i != h[0]]
        else:
            m = len(pkt); q = np.r_[pkt, pkt[:1]]
            t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1) ** 0.5)]
            f = make_interp_spline(t, q, k=3, bc_type='periodic')
            return f(np.linspace(0, t[-1], n * m))
    br, ut = [0, *sorted(hard), len(pkt) - 1], []
    for a, b in zip(br[:-1], br[1:]):
        q = pkt[a:b + 1]
        if len(q) == 2:
            c = np.linspace(q[0], q[1], n)
        else:
            t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1) ** 0.5)]
            c = make_interp_spline(t, q, k=min(3, len(q) - 1), bc_type='natural' if len(q) > 3 else None)(np.linspace(0, t[-1], n * (len(q) - 1)))
        ut.append(c if not ut else c[1:])
    return np.concatenate(ut)


def runda(pkt, r, n=8):
    """Avrunda hörnen i en sluten polygon med radie r (tal eller lista)."""
    pkt = np.asarray(pkt, float); m = len(pkt); r = np.broadcast_to(r, m); ut = []
    for i in range(m):
        a, b, c = pkt[i - 1], pkt[i], pkt[(i + 1) % m]
        u, v = a - b, c - b
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        w = np.arccos(np.clip(u @ v / lu / lv, -1, 1))
        d = min(r[i] / np.tan(w / 2), lu * .48, lv * .48) if r[i] > 0 else 0
        if d < 1e-6: ut.append(b[None]); continue
        t = np.linspace(0, 1, n)[:, None]
        p0, p2 = b + u / lu * d, b + v / lv * d
        k = np.cos((np.pi - w) / 2)
        ut.append(((1 - t) ** 2 * p0 + 2 * k * t * (1 - t) * b + t ** 2 * p2) / ((1 - t) ** 2 + 2 * k * t * (1 - t) + t ** 2))
    return np.concatenate(ut)


# ---------- nät ----------
class Nat:
    """Triangelnät med egna hörnnormaler."""

    def __init__(s, v=None, n=None, t=None, uv=None):
        s.v = np.zeros((0, 3)) if v is None else np.asarray(v, float)
        s.n = np.zeros((0, 3)) if n is None else np.asarray(n, float)
        s.t = np.zeros((0, 3), int) if t is None else np.asarray(t, int)
        s.uv = np.zeros((len(s.v), 2)) if uv is None else np.asarray(uv, float)

    def __add__(s, o):
        return Nat(np.r_[s.v, o.v], np.r_[s.n, o.n], np.r_[s.t, o.t + len(s.v)], np.r_[s.uv, o.uv])

    def spegla(s):
        f = np.array([1, -1, 1])
        return Nat(s.v * f, s.n * f, s.t[:, ::-1], s.uv)

    def bada(s):
        return s + s.spegla()

    def flytta(s, d):
        return Nat(s.v + np.asarray(d, float), s.n, s.t, s.uv)

    def vand(s):
        return Nat(s.v, -s.n, s.t[:, ::-1], s.uv)

    def matris(s, m):
        m = np.asarray(m, float); q = np.linalg.inv(m[:3, :3]).T
        n = s.n @ q.T; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        t = s.t if np.linalg.det(m[:3, :3]) > 0 else s.t[:, ::-1]
        return Nat(s.v @ m[:3, :3].T + m[:3, 3], n, t, s.uv)


def slata(v, t, vinkel=40):
    """Räkna hörnnormaler (ytviktade) och dela där vinkeln är större än angivet."""
    v, t = np.asarray(v, float), np.asarray(t, int)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    L = np.linalg.norm(fn, axis=1); ok = L > 1e-14; t, fn, L = t[ok], fn[ok], L[ok]
    fu = fn / L[:, None]
    lok = np.round(v / 1e-5).astype(np.int64)
    _, vid = np.unique(lok, axis=0, return_inverse=True); vid = vid.ravel()
    horn = t.ravel(); f = np.repeat(np.arange(len(t)), 3); g = vid[horn]
    ordn = np.argsort(g, kind='stable'); gr = np.split(ordn, np.where(np.diff(g[ordn]))[0] + 1)
    N = np.empty((len(horn), 3)); c = np.cos(np.radians(vinkel))
    for ix in gr:
        q = fu[f[ix]]; w = (q @ q.T > c) * L[f[ix]][None, :]
        N[ix] = w @ q
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    ny = np.c_[lok[horn], np.round(N * 2000).astype(np.int64)]
    _, i, inv = np.unique(ny, axis=0, return_index=True, return_inverse=True)
    return Nat(v[horn][i], N[i], inv.ravel().reshape(-1, 3))


def inuti(poly, p):
    """Jämn-udda-test för flera slingor. poly = lista av (n, 2)."""
    ute = np.zeros(len(p), bool)
    for q in poly:
        a, b = q, np.roll(q, -1, 0)
        for i in range(0, len(p), 20000):
            y, x = p[i:i + 20000, 1][:, None], p[i:i + 20000, 0][:, None]
            m = (a[None, :, 1] > y) != (b[None, :, 1] > y)
            with np.errstate(divide='ignore', invalid='ignore'):
                xs = a[None, :, 0] + (y - a[None, :, 1]) * (b[None, :, 0] - a[None, :, 0]) / (b[None, :, 1] - a[None, :, 1])
            ute[i:i + 20000] ^= (np.sum(m & (x < xs), 1) % 2).astype(bool)
    return ute
