"""De sex förarna: samma sittande kropp i olika storlek, eget huvud, egen hjälm och svans. Huvudets mått anges från dess mitt, ansiktet mot -z."""
import numpy as np
from gokart_kart import B, BYT, FARG, FARG2, G, RATT_C, RATT_N, RATT_R, RATT_U, S, _ring, lin, steg3
from mjukform import *
from mjukform import _stil, _till, _vikter

ORDNING = 'rav alg igelkott skata ekorre gravling'.split()
P_ = lambda c, ra=.78, **k: dict(farg=c if isinstance(c, (int, tuple)) else lin(c), ra=ra, monster=3, **k)  # päls
T_ = lambda c, ra=.72, **k: dict(farg=c if isinstance(c, (int, tuple)) else lin(c), ra=ra, monster=4, **k)  # tyg
SVART, VIT = lin('#1a1614'), lin('#f3ece0')
NOS = dict(farg=(.010, .008, .008), ra=.16)
KLO = dict(farg=(.012, .012, .014), ra=.55, monster=4)  # handskar
FORARE = dict(
    rav=dict(pals='#d4581c', hals='#f7efe2', bredd=1., huvud=1., drakt=T_(FARG2), ok=T_(FARG), byx=T_(lin('#34495e')), sko=T_(lin('#2b2b30'))),
    alg=dict(pals='#6b4426', bredd=1.17, huvud=1.08, drakt=T_(FARG2), ok=T_(FARG), byx=T_(lin('#4a5a3c')), sko=T_(lin('#3a2a1c'))),
    igelkott=dict(pals='#d9bd92', bredd=1.06, huvud=.97, drakt=T_(FARG), ok=T_(FARG2), byx=T_(lin('#5b4632')), sko=T_(lin('#8c2f23'))),
    skata=dict(pals='#14161c', bredd=.92, huvud=.96, drakt=T_(FARG2), ok=T_(FARG), byx=T_(FARG), sko=T_(lin('#25272e'))),
    ekorre=dict(pals='#a8441c', hals='#f8e9d4', bredd=.90, huvud=.96, drakt=T_(FARG2), ok=T_(FARG), byx=T_(lin('#3f5e58')), sko=T_(lin('#f0e6d6'))),
    gravling=dict(pals='#f1ede4', hals='#2a2a2d', bredd=1.14, huvud=1.04, drakt=T_(FARG), ok=T_(FARG2), byx=T_(lin('#23262c')), sko=T_(lin('#6a2a24'))))


class Matt:
    """Ledernas lägen för en förare."""

    def __init__(s, namn):
        d = FORARE[namn]; b = s.b = d['bredd']; s.hs = d['huvud']; s.namn = namn; s.d = d
        s.huvud = A(0, .915 + .05 * (s.hs - 1), .235); s.nacke = A(0, .715, .262); s.bal = A(0, .17, .21); s.axel = A(.142 * b, .598, .255)
        a = np.radians(12); s.hand = RATT_C + RATT_R * (np.cos(a) * A(1, 0, 0) + np.sin(a) * RATT_U * .92)
        s.L = (.262 * (1 + (b - 1) * .3), .262 * (1 + (b - 1) * .3)); s.handled = s.hand + RATT_N * .035 + A(.022, -.012, 0)
        v = s.handled - s.axel; D = np.linalg.norm(v); v /= D; p = A(.55, -.80, .12); p -= (p @ v) * v; p /= np.linalg.norm(p); L1, L2 = s.L; x = (L1 ** 2 - L2 ** 2 + D * D) / (2 * D); s.armbage = s.axel + v * x + p * np.sqrt(max(L1 ** 2 - x * x, 1e-6))


def h(m, *p): return m.huvud + A(*p) * m.hs


def oga(m, x, y, z, r, iris, N, ut=.22, ner=0., pupill=.50, hojd=1.16, vita=.86):
    """Ett öga på höger sida: kupol med vita, iris, pupill och blänk."""
    ax = A(ut, -ner, -1); ax /= np.linalg.norm(ax); r *= m.hs; w = lambda g: (r * np.sin(np.radians(g)), r * .80 * np.cos(np.radians(g))); V = dict(farg=(vita, vita, vita * .97), ra=.10); I = dict(farg=lin(iris), ra=.08); P = dict(farg=(.006, .005, .005), ra=.06)
    b = svarv([(*w(94), V), (*w(66), V), (*w(47), I), (*w(47 * (pupill + .1)), P), (*w(12), P), (0, r * .80)], N(13, 8), V, h(m, x, y, z), ax, vinkel=80)
    e = A(.30, .34, 0) * r; g = svarv([(r * .20, 0), (0, r * .06)], N(7, 5), dict(farg=G(.95), ra=.2), h(m, x, y, z) + ax * r * .775 + e * A(-1, 1, 1), ax + A(-.30, .34, 0) * .8, vinkel=80)
    b = b + g; c = h(m, x, y, z); b.v = c + (b.v - c) * A(1, hojd, 1); b.ben[:, 0] = B['ogon']; return b


def lock(m, x, y, z, r, stil, N, ut=.22, ner=0., hojd=1.16, ner_=.42, lut=-.22):
    """Övre ögonlock: en skiva av kupolen. ner_ = hur långt ner kanten går (1 = ögats överkant, 0 = mitten), lut = lägre mot nosen ger beslutsam min."""
    ax = A(ut, -ner, -1); ax /= np.linalg.norm(ax); r *= m.hs * 1.05; hg = np.cross(A(0, 1, 0), ax); hg /= np.linalg.norm(hg); hg = hg if hg[0] > 0 else -hg; up = A(0, 1, 0) - ax[1] * ax; up /= np.linalg.norm(up); n = N(8, 5); V = []
    w0, w1 = np.arcsin(np.clip(ner_ - lut * .9, -1, 1)), np.pi - np.arcsin(np.clip(ner_ + lut * .9, -1, 1)); w = np.linspace(w1, w0, n + 1)  # var kanten möter ögats rand
    kant = np.c_[np.cos(w), np.sin(w)]; a = np.linspace(kant[0, 0], kant[-1, 0], n + 1); botten = np.c_[a, np.interp(a, [kant[0, 0], kant[-1, 0]], [kant[0, 1], kant[-1, 1]])]
    for t in N((0, .5, 1), (0, 1)): q = botten * (1 - t) + kant * t; d = np.sqrt(np.clip(1 - (q ** 2).sum(1), 0, 1)); V.append((q[:, :1] * hg + q[:, 1:] * up + d[:, None] * ax * .82) * r)
    k = len(V); V = np.concatenate(V); i = np.arange(n); m_ = n + 1; T = np.concatenate([np.r_[np.c_[i + j * m_, i + 1 + j * m_, i + 1 + (j + 1) * m_], np.c_[i + j * m_, i + 1 + (j + 1) * m_, i + (j + 1) * m_]] for j in range(k - 1)])
    nn = V / A(1, 1, 1); nn = nn / np.linalg.norm(nn, axis=1, keepdims=True); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); fel = (fn * nn[T].sum(1)).sum(1) < 0; T[fel] = T[fel][:, ::-1]
    x = bit(h(m, x, y, z) + V * A(1, hojd, 1), T, stil, B['ogon'], n=nn); return [x, x.spegla(BYT)]


def kropp_(m, N):
    d, b = m.d, m.b; l = []; ax = m.axel
    f = ihop(ihop(ellipsoid((0, .30, .225), (.158 * b, .185, .140 * b)), ellipsoid((0, .50, .255), (.148 * b, .165, .118 * b)), k=.06), kapsel(ax * A(-.78, 1, 1), ax * A(.78, 1, 1), .060), k=.07); m.fbal = f
    ok = lambda P: -(P[:, 1] - .535 - .06 * np.cos(np.clip(np.abs(P[:, 0]) / .15, 0, 1) * np.pi))
    l.append(kropp(f, (-.27, .02, .03), (.27, .74, .42), .012, N(230, 110), d['drakt'], [(ok, d['ok']), (lambda P: P[:, 1] - .240, d['byx'])], ben=B['bal'], sym=True, bort=[lambda P: P[:, 1] - .10]))
    l.append(pa_yta(f, [(0, .30, .0), (0, .42, .05), (0, .52, .08), (0, .655, .12)], .016, dict(farg=G(.45), ra=.35, metall=.8), B['bal'], N(7, 4), .002, False))  # dragkedja
    # krage
    l.append(svarv([(.098 * b, -.045), (.100, -.01), (.094, .030, d['ok']), (.074, .034)], N(12, 7), d['ok'], (0, .682, .258), (0, 1, -.06), B['bal'], vinkel=50))
    # halsen följer huvudet upptill och bålen nertill
    l.append(ror([(0, .655, .262), (0, .700, .258), (0, .745, .252), (0, .805, .245)], [.076 * b ** .5, .070 * b ** .5, .072 * b ** .5, .096], N(10, 6), P_(d.get('hals', d['pals'])), ben=lambda P: [(B['bal'], 1 - steg3(.69, .77, P[:, 1])), (B['huvud'], steg3(.69, .77, P[:, 1]))], lock=False))
    # armar
    S0, E, H = ax, m.armbage, m.handled; u, v = (E - S0) / np.linalg.norm(E - S0), (H - E) / np.linalg.norm(H - E); q = u + v; q /= np.linalg.norm(q); r = .055 * (.5 + .5 * b)
    fa = ihop(kapsel(S0, E, r * 1.06, r * .90), kapsel(E, H - v * .012, r * .90, r * .74), k=.03); vk = lambda P: [(B['arm_h'], 1 - steg3(-.05, .05, (P - E) @ q)), (B['under_h'], steg3(-.05, .05, (P - E) @ q))]
    lo, hi = np.minimum(np.minimum(S0, E), H) - .08, np.maximum(np.maximum(S0, E), H) + .08
    band = lambda P: np.abs((P - E) @ v - .075) - .013
    a = kropp(fa, lo, hi, .0105, N(100, 56), d['drakt'], [(lambda P: (P - S0) @ u - .085, d['ok']), (band, d['ok'])], ben=vk); l += [a, a.spegla(BYT)]
    # handske: knuten näve kring rattkransen, tumme och krage
    R = np.stack([A(1, 0, 0), RATT_U, RATT_N], 1); s = 1.12 if b > 1.1 else 1.04
    fh = flytt(ihop(lada((.004, 0, .002), (.074, .088, .072), .034), *[kapsel((-.030, y, .020), (.030, y * 1.1, -.026), .0165) for y in (-.030, 0., .030)], kapsel((-.012, .030, .030), (-.034, .058, .004), .0155), k=.012), m.hand, R, s)
    x = kropp(fh, m.hand - .085, m.hand + .085, .008, N(104, 50), KLO, [(lambda P: np.maximum(np.linalg.norm((P - m.hand) @ R / s - A(.022, 0, .040), axis=1) - .020, -((P - m.hand) @ RATT_N) + .01), d['ok'])], ben=B['hand_h']); l += [x, x.spegla(BYT)]
    c = svarv([(r * .74, -.034), (r * 1.02, -.028), (r * 1.08, .014), (r * .8, .018)], N(8, 5), KLO, H - v * .010, v, B['under_h'], vinkel=50); l += [c, c.spegla(BYT)]
    # ben och skor
    kn = A(.168, .345 + .02 * (b - 1), -.150); fot = A(.152, .165, -.425); f = ihop(kapsel((.082 * b, .195, .13), kn, .078 * b, .060), kapsel(kn, fot, .060, .046), k=.03)
    x = kropp(f, (.0, .10, -.50), (.27, .44, .20), .0125, N(92, 48), d['byx'], [(lambda P: np.linalg.norm((P - kn - A(.0, .055, -.03)) / A(1, 1, 1), axis=1) - .048, d['ok'])], ben=0, bort=[lambda P: .10 - P[:, 2]]); l += [x, x.spegla()]
    R = vrid(x=38, y=-6); f = flytt(ihop(ellipsoid((0, .0, .012), (.056, .058, .070)), ellipsoid((0, -.012, -.070), (.061, .050, .070)), k=.04), fot + (0, -.022, -.030), R); sula = lambda P: (P - fot - (0, -.022, -.030)) @ R[:, 1] + .038
    x = kropp(utan(f, lambda P: sula(P) + .020, k=.008), fot - .16, fot + .12, .0105, N(84, 40), d['sko'], [(sula, dict(farg=(.72, .70, .64), ra=.6))]); l += [x, x.spegla()]
    # reflexväst: ett skal utanför bålen
    fv = tjockare(m.fbal, .016); hal = lambda P: np.linalg.norm((P - ax * A(1, 1, 1) - A(.035, .02, 0)) * A(1, .95, .9), axis=1) - .088
    ram = [lambda P: P[:, 1] - .20, lambda P: hal(P * A(1, 1, 1)), lambda P: hal(P * A(-1, 1, 1)), lambda P: -(P[:, 1] - .640 + .30 * np.maximum(.24 - P[:, 2], 0)), lambda P: np.maximum(np.abs(P[:, 0]) - .012 - .35 * np.maximum(P[:, 1] - .5, 0), P[:, 2] - .2)]
    gul, refl, orange = dict(farg=(.62, .95, .02), ra=.7, monster=7), dict(farg=G(.72), ra=.32, monster=6), dict(farg=(.95, .22, .01), ra=.7, monster=7)
    l.append(kropp(fv, (-.29, .16, .02), (.29, .76, .45), .0135, N(130, 70), gul, ben=B['vast'], sym=True, bort=ram)); w = np.radians(np.linspace(-14, 194, 9)); runt = [(.3 * np.cos(x), .315, .24 + .3 * np.sin(x)) for x in w]
    l.append(pa_yta(fv, runt, .070, orange, B['vast'], N(16, 9), .002, False)); l.append(pa_yta(fv, runt, .042, refl, B['vast'], N(16, 9), .004, False))
    for s in (-1, 1): l.append(pa_yta(fv, [(s * .082, .34, .40), (s * .085, .50, .40), (s * .085, .62, .34), (s * .085, .67, .27), (s * .085, .60, .14), (s * .080, .48, .08), (s * .075, .34, .05)], .036, refl, B['vast'], N(11, 6), .003, False))
    return l


def hjalm(m, N, stil, falt=(), r=(.236, .226, .250), c=(0, .014, .014), oppning=.088, tri=230, kant=None, rander=(), skarm=S['lack'], sidor=.178):
    """Öppen hjälm med list runt ansiktet och en kort skärm."""
    y = ellipsoid(h(m, *c), A(*r) * m.hs); lok = lambda P: (P - m.huvud) / m.hs
    def hal(P):
        p = lok(P); q = np.stack([np.abs(p[:, 0]) - (sidor - .05), p[:, 1] - (oppning - .05) + .10 * np.abs(p[:, 0]) + .15 * np.clip(p[:, 2] + .2, 0, 1), p[:, 2] + .050 + .05 - .25 * np.clip(-p[:, 1] - .05, 0, .3)], 1)
        return (np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - .05) * m.hs
    inne = ellipsoid(h(m, *c), (A(*r) - N(.026, .046)) * m.hs); f = utan(utan(y, hal, k=.012), lambda P: lok(P)[:, 1] + .165, k=.02)
    k = kant or dict(farg=G(.016), ra=.45)
    l = [kropp(f, m.huvud - .29 * m.hs, m.huvud + .29 * m.hs, .0125, N(tri, int(tri * .52)), stil, [*falt, (lambda P: hal(P) - .013 * m.hs, k)], ben=B['huvud'], sym=True, bort=[inne, lambda P: np.maximum(hal(P) + .004, y(P) + .02)])]
    if skarm:
        a = np.radians(np.linspace(-46, 46, N(9, 6))); R = A(*r); q0 = [h(m, R[0] * np.sin(w) * 1.0, oppning + .040 + .012 * np.cos(w * 2), c[2] - R[2] * np.cos(w) * .93) for w in a]; q1 = [h(m, (R[0] + .025) * np.sin(w), oppning + .022 - .004 * np.cos(w), c[2] - (R[2] + .080 * np.cos(w * 1.6) ** .8 if np.cos(w * 1.6) > 0 else R[2]) * np.cos(w)) for w in a]
        q0, q1 = np.array(q0), np.array(q1); n = len(a); V = np.r_[q0 + (0, .011, 0), q1 + (0, .004, 0), q1 - (0, .004, 0), q0 - (0, .006, 0)]; i = np.arange(n - 1); T = np.concatenate([np.r_[np.c_[i + k_ * n, i + 1 + k_ * n, i + 1 + (k_ + 1) * n], np.c_[i + k_ * n, i + 1 + (k_ + 1) * n, i + (k_ + 1) * n]] for k_ in range(3)])
        b = bit(V, T, {**skarm, 'ra': .45}, B['huvud'], vinkel=50)
        if b.n[0, 1] < 0: b = vand(b)
        l.append(b)
    m.hjalm = y; m.hal = hal
    for x, bredd, st in rander: l.append(pa_yta(y, [h(m, x, *q) for q in ((oppning + .035, -.23), (.24, -.09), (.26, .06), (.15, .24), (-.02, .28), (-.13, .22))], bredd, st, B['huvud'], N(15, 8), N(.0032, .0075), False, 0 if np.max(bredd) < .06 else 2 if np.max(bredd) < .10 else N(4, 2)))
    return l


def ansikte(m, N, f, tri, stil, falt, lo=(-.24, -.24, -.42), hi=(.24, .22, .16)):
    """Ansiktet, utan det som ligger dolt i hjälmen."""
    bak = lambda P: (P[:, 2] - m.huvud[2]) / m.hs * -1 - .015  # allt bakom öppningen
    dold = lambda P: np.maximum(m.hjalm(P) + .006, -(m.hal(P) - .004))
    return kropp(f, h(m, *lo), h(m, *hi), .0105, N(int(tri * .85), int(tri * .42)), stil, falt, ben=B['huvud'], sym=True, bort=[dold, bak])


def ora(m, N, pkt, radier, platt, stil, falt, tri, n, sida='ora_h'):
    """Öra: en slang som plattas till i riktningen n."""
    n = np.array(n, float) / np.linalg.norm(n); p = np.array([h(m, *q) for q in pkt]); f0 = bana(p, [r * m.hs for r in radier], 10); mitt = p[0]
    f = lambda P: f0(P + ((P - mitt) @ n)[:, None] * n * (platt - 1)) / (platt * .6 + .4)
    lo, hi = p.min(0) - max(radier) * 1.2 * m.hs, p.max(0) + max(radier) * 1.2 * m.hs
    b = kropp(f, lo, hi, .0075, N(int(tri * .55), int(tri * .30)), stil, falt(p, n) if callable(falt) else falt, ben=B[sida]); return [b, b.spegla(BYT)]


def _ben3(t): return [(B['svans1'], 1 - steg3(.18, .48, t)), (B['svans2'], steg3(.18, .48, t) * (1 - steg3(.50, .80, t))), (B['svans3'], steg3(.50, .80, t))]


def svans(N, pkt, radier, tri, stil):
    """Kort slät svansstump."""
    p = np.array(pkt, float); f = bana(p, radier, 22); q = kurva(p, 60); from scipy.spatial import cKDTree; tr = cKDTree(q); R = max(radier) + .03
    return [kropp(f, p.min(0) - R, p.max(0) + R, .0125, N(int(tri * .75), int(tri * .46)), stil, ben=lambda P: _ben3(tr.query(P)[1] / 60), ngrad=.004)], [q[0], q[20], q[40]]


def yvig(pkt, radier, varv, sidor, stil, topp, grans, tofsar, tofsstil, platt=1.15, rafflor=.05, flik=.05):
    """Yvig svans: en slang med mjuka räfflor, en ljusare spets som börjar i flikar vid t = grans, och pälstofsar som bryter konturen. tofsar = [(t, vinkel i grader, längd)]."""
    p = np.array(pkt, float); q = kurva(p, 120); T = np.gradient(q, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); from scipy.interpolate import PchipInterpolator, CubicSpline
    Q, TT, R = CubicSpline(np.linspace(0, 1, 121), q), CubicSpline(np.linspace(0, 1, 121), T), PchipInterpolator(np.linspace(0, 1, len(radier)), radier)

    def yta_(t, w, k=1.):
        d = TT(t); d = d / np.linalg.norm(d, axis=-1, keepdims=True); x = A(1, 0, 0) - d[..., :1] * d; x = x / np.linalg.norm(x, axis=-1, keepdims=True); u = np.cross(x, d)
        r = R(t) * (1 + k * rafflor * np.cos(w * sidor / 2) * np.sin(np.pi * np.clip(t, 0, 1)) ** .5); return Q(t) + (x * np.cos(w)[..., None] * platt + u * np.sin(w)[..., None]) * r[..., None]
    def normal(t, w, e=.004): n = np.cross(yta_(np.minimum(t + e, 1), w, .4) - yta_(np.maximum(t - e, 0), w, .4), yta_(t, w + e, .4) - yta_(t, w - e, .4)); return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-12)
    g = int(round(grans * varv)); ti = np.r_[np.linspace(0, grans, g + 1), np.linspace(grans, 1, varv - g + 1)[1:]]; j = np.arange(sidor); w = j * 2 * np.pi / sidor; l = []
    t = np.repeat(ti[:, None], sidor, 1); t[g] += flik * np.where(j % 2, 1, -.6)
    for a, b, st in ((0, g, stil), (g, varv, topp)):
        tt = t[a:b + 1].ravel(); ww = np.tile(w, b - a + 1); v = yta_(tt, ww); n = normal(tt, ww); i, k = (x.ravel() for x in np.meshgrid(np.arange(b - a), j, indexing='ij')); m = (k + 1) % sidor; c = i * sidor
        # delar varje ruta längs räfflans rygg, så att konturen blir jämn
        tri = np.where((k % 2 == 0)[:, None, None], np.stack([np.c_[c + k, c + m, c + sidor + k], np.c_[c + m, c + sidor + m, c + sidor + k]], 1), np.stack([np.c_[c + k, c + m, c + sidor + m], np.c_[c + k, c + sidor + m, c + sidor + k]], 1)).reshape(-1, 3)
        fn = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]); fel = (fn * n[tri].sum(1)).sum(1) < 0; tri[fel] = tri[fel][:, ::-1]; ar = np.linalg.norm(fn, axis=1) > 1e-10; l.append(Bit(v, n, tri[ar], _stil(st, len(v)), *_vikter(lambda P: _ben3(tt), v)))
    for t0, gr, langd in tofsar:
        t0, w0 = np.array([t0]), np.array([np.radians(gr)]); p0 = yta_(t0, w0)[0]; n0 = normal(t0, w0)[0]; d = TT(t0)[0]; d /= np.linalg.norm(d); s0 = np.cross(n0, d); c = p0 - n0 * langd * .16; spets_ = p0 + d * langd + n0 * langd * .34; mitt = p0 + d * langd * .5 + n0 * langd * .22; r0 = langd * .30
        ring = np.array([c + s0 * r0, c + n0 * r0 * .9 + d * r0 * .2, c - s0 * r0, c - n0 * r0 * .3 - d * r0 * .5]); r2 = np.array([mitt + s0 * r0 * .62, mitt + n0 * r0 * .5, mitt - s0 * r0 * .62, mitt - n0 * r0 * .45]); v = np.r_[ring, r2, [spets_]]; m = np.arange(4); k = (m + 1) % 4
        tri = np.r_[np.c_[m, k, 4 + k], np.c_[m, 4 + k, 4 + m], np.c_[4 + m, 4 + k, np.full(4, 8)]]; nn = v - np.r_[np.tile(c, (4, 1)), np.tile(mitt, (4, 1)), [mitt]]; nn /= np.linalg.norm(nn, axis=1, keepdims=True); nn = nn * .45 + n0 * .75; nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        fn = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]); ut = v[tri].mean(1) - (c + mitt) / 2; fel = (fn * (ut - (ut @ d)[:, None] * d)).sum(1) < 0; tri[fel] = tri[fel][:, ::-1]; l.append(Bit(v, nn, tri, _stil(tofsstil if t0[0] < grans else topp, 9), *_vikter(lambda P: _ben3(np.full(len(P), t0[0])), v)))
    return l, [q[0], q[40], q[80]]


def tomteluva(m, N, y=.100, topp=(.0, .335, .03), slut=(-.225, .165, .125), r=.226):
    """Röd luva över hjälmen med vit fuskpäls och boll. Spetsen viker sig åt sidan och är ett eget ben."""
    k = m.hs; c = h(m, 0, y, .022); ax = A(0, 1, .10); ax /= np.linalg.norm(ax); l = []; ROD, LUDD = T_('#c01818', .85), dict(farg=(.80, .79, .76), ra=.95, monster=3)
    p = [h(m, 0, y, .022), h(m, 0, y + .11, .026), h(m, *topp), h(m, topp[0] + (slut[0] - topp[0]) * .55, topp[1] - .005, topp[2] + (slut[2] - topp[2]) * .55), h(m, *slut)]; q = kurva(p, 48); n = N(12, 8); R = np.interp(np.linspace(0, 1, 49), [0, .20, .38, .52, .66, .84, 1], np.array([r + .012, .200, .138, .092, .066, .046, .022]) * k)
    i = np.unique(np.round(np.linspace(0, 1, N(11, 7)) ** 1.1 * 48).astype(int)); from scipy.spatial import cKDTree; tr = cKDTree(q); w = lambda P: (lambda t: [(B['luva1'], 1 - steg3(.40, .66, t)), (B['luva2'], steg3(.40, .66, t))])(tr.query(P)[1] / 48)
    l.append(ror(q[i], [float(x) for x in R[i]], n, ROD, ben=w, lock=False))
    t = np.linspace(0, 2 * np.pi, N(15, 10) + 1)[:-1]; a = np.cross(ax, A(0, 0, 1)); a /= np.linalg.norm(a); b = np.cross(ax, a); ring = c + ax * .004 + (np.cos(t)[:, None] * a * .985 + np.sin(t)[:, None] * b * 1.05) * (r + .012) * k; x = _ring(ring, .030 * k, N(5, 4), LUDD); x.ben[:, 0] = B['luva1']; l.append(x)
    f = lambda P: np.linalg.norm(P - h(m, *slut), axis=1) - .050 * k; l.append(kropp(f, h(m, *slut) - .07, h(m, *slut) + .07, .011, N(48, 26), LUDD, ben=B['luva2'])); m.luva = (h(m, 0, y, .022), q[22]); return l


# ---------- djuren ----------
def rav(m, N):
    O, V, Sv = P_('#d4581c'), P_('#f7efe2'), P_('#2a1c18'); L = lambda P: (P - m.huvud) / m.hs; l = []
    l += hjalm(m, N, S['lack2'], rander=[(0, .080, S['lack']), (-.062, .014, S['lack']), (.062, .014, S['lack'])])
    f = flytt(ihop(ellipsoid((0, .0, -.01), (.190, .175, .185)), spegel(ellipsoid((.095, -.065, -.075), (.092, .080, .095))), kapsel((0, -.055, -.13), (0, -.082, -.292), .082, .036), k=.055), m.huvud, None, m.hs)
    spets = flytt(spegel(kapsel((.135, -.085, -.07), (.226, -.125, -.075), .048, .006)), m.huvud, None, m.hs); f = ihop(f, spets, k=.03)
    mask = lambda P: (lambda p: p[:, 1] + .042 + .30 * (p[:, 2] + .17) - .52 * np.maximum(np.abs(p[:, 0]) - .055, 0) - .045 * np.exp(-((np.abs(p[:, 0]) - .14) / .05) ** 2))(L(P))
    l.append(ansikte(m, N, f, 470, O, [(mask, V)])); l.append(kropp(ellipsoid(h(m, 0, -.066, -.330), A(.031, .025, .022) * m.hs), h(m, -.05, -.1, -.37), h(m, .05, -.03, -.29), .007, N(44, 20), NOS, ben=B['huvud']))
    l += _mun(m, f, [(-.066, -.098, -.235), (-.030, -.121, -.275), (0, -.108, -.310), (.030, -.121, -.275), (.066, -.098, -.235)], N)
    e = oga(m, .078, .022, -.168, .046, '#7a3b10', N); l += [e, e.spegla(BYT), *lock(m, .078, .022, -.168, .046, P_('#b9481a'), N)]
    l += ora(m, N, [(.118, .14, .02), (.150, .24, .03), (.178, .345, .045)], [.072, .055, .006], 2.6, O, lambda p, n: [(lambda P: np.maximum(np.linalg.norm((P - (p[0] + p[1]) / 2 - A(.005, .01, 0)) * A(1.5, .8, .3), axis=1) - .062, (p[0] - P) @ n + .004), V), (lambda P: m.huvud[1] + .275 * m.hs - P[:, 1], Sv)], 150, (.18, 0, -1)); m.orafot = h(m, .125, .17, .02)
    t, m.svans = yvig([(.02, .19, .50), (.07, .23, .665), (.15, .42, .75), (.19, .67, .70), (.18, .88, .69), (.13, 1.07, .80)], [.030, .078, .122, .128, .092, .004], N(13, 8), N(12, 8), O, V, .66, [(.30, 2, .13), (.38, 178, .13), (.50, -4, .13), (.57, 184, .13), (.74, 6, .11), (.80, 174, .10)][:N(6, 4)], O); l += t
    return l


def _mun(m, f, pkt, N, bredd=.0085):
    return [pa_yta(f, [h(m, *p) for p in pkt], bredd * m.hs, dict(farg=(.018, .008, .006), ra=.6), B['huvud'], N(14, 8))]


def alg(m, N):
    O, M, H_, Sv = P_('#6b4426'), P_('#a58a6c'), dict(farg=lin('#d9b98a'), ra=.58), P_('#2b1d14'); L = lambda P: (P - m.huvud) / m.hs; l = []
    l += hjalm(m, N, S['lack2'], rander=[(-.070, .050, S['lack']), (.070, .050, S['lack'])])
    f = flytt(ihop(ellipsoid((0, .0, -.01), (.185, .170, .175)), kapsel((0, -.040, -.12), (0, -.085, -.285), .112, .098), ellipsoid((0, -.070, -.330), (.112, .088, .078)), ellipsoid((0, -.165, -.290), (.080, .040, .070)), k=.05), m.huvud, None, m.hs)
    l.append(ansikte(m, N, f, 450, O, [(lambda P: (lambda p: p[:, 2] + .262 + .35 * np.maximum(p[:, 1] + .06, 0) - .10 * np.abs(p[:, 0]))(L(P)), M)], lo=(-.24, -.26, -.46)))
    n = kropp(lambda P: ellipsoid((.048, -.052, -.392), (.022, .017, .020), vrid(z=-25))(L(P)) * m.hs, h(m, .015, -.09, -.43), h(m, .085, -.01, -.35), .006, N(34, 16), dict(farg=(.012, .008, .007), ra=.35), ben=B['huvud']); l += [n, n.spegla()]
    l += _mun(m, f, [(-.088, -.118, -.300), (-.050, -.142, -.355), (0, -.148, -.372), (.050, -.142, -.355), (.088, -.118, -.300)], N)
    e = oga(m, .088, .035, -.160, .042, '#4a2a12', N, ut=.35); l += [e, e.spegla(BYT), *lock(m, .088, .035, -.160, .042, P_('#553318'), N, ut=.35, ner_=.30, lut=.10)]
    l.append(kropp(flytt(bana(np.array([(0, -.185, -.17), (0, -.245, -.185), (0, -.315, -.165)]), [.042, .036, .006], 8), m.huvud, None, m.hs), h(m, -.06, -.36, -.24), h(m, .06, -.12, -.1), .0095, N(60, 28), Sv, ben=B['huvud']))
    l += ora(m, N, [(.215, .045, .03), (.300, .070, .045), (.375, .060, .055)], [.022, .046, .006], 2.2, O, lambda p, n: [(lambda P: np.maximum(np.linalg.norm((P - p[1]) * A(.62, 1.35, .3), axis=1) - .034, (p[1] - P) @ n + .003), P_('#d8c2a4'))], 90, (.15, .15, -1)); m.orafot = h(m, .225, .05, .03)
    # hornen: stång, skovel och taggar, går genom hjälmen
    k = [((.215, .360), (.175, .470)), ((.275, .410), (.262, .528)), ((.345, .430), (.362, .550)), ((.410, .405), (.462, .505)), ((.440, .345), (.532, .405))]
    f = lambda P: (lambda p: ihop(ihop(kapsel((.105, .165, .02), (.215, .262, .035), .031, .026), lambda Q: ellipsoid((.325, .350, .055), (.150, .098, .024), vrid(z=20, y=-14))(Q), k=.06), *[kapsel((a[0], a[1], .05), (b[0], b[1], .055 + .05 * i % .04), .028, .010) for i, (a, b) in enumerate(k)], k=.024)(p) * m.hs)(L(P))
    x = kropp(f, h(m, .06, .12, -.04), h(m, .57, .59, .14), .0105, N(330, 150), H_, ben=B['huvud']); l += [x, x.spegla()]
    t, m.svans = svans(N, [(0, .22, .49), (0, .27, .57), (0, .36, .61), (0, .44, .60)], [.03, .045, .045, .01], 80, O); l += t
    return l


def taggar(N, f, pkt, langd, bas, stil, spets, ben, fro=3, lut=(0, -.15, .5)):
    """Igelkottens taggar: smala trekantiga koner som lutar bakåt."""
    n = grad(f, pkt); n /= np.linalg.norm(n, axis=1, keepdims=True); g = np.random.default_rng(fro); d = n + A(*lut) * (.6 + .4 * g.random((len(n), 1))) + g.normal(0, .10, n.shape); d /= np.linalg.norm(d, axis=1, keepdims=True); L_ = langd * (.8 + .4 * g.random(len(n))); V, T, St, Nn, k = [], [], [], [], 0
    s0, s1 = _stil(stil, 1)[0], _stil(spets, 1)[0]
    for p, e, L1, w in zip(pkt, d, L_, g.uniform(0, 6, len(n))):
        a = np.cross(e, A(.3, .8, .1)); a /= np.linalg.norm(a); b = np.cross(e, a); x = w + np.arange(3) * 2 * np.pi / 3; r = np.cos(x)[:, None] * a + np.sin(x)[:, None] * b; p = p - e * .012; q0 = p + r * bas; j = np.arange(3); k_ = (j + 1) % 3; nn = r * .95 + e * .2; nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        if N(1, 0): q1 = p + e * L1 * .60 + r * bas * .52; V += [q0, q1, q1, (p + e * L1)[None]]; Nn += [nn, nn, nn, e[None]]; St += [s0] * 6 + [s1] * 4; T += [np.c_[j, k_, 3 + k_] + k, np.c_[j, 3 + k_, 3 + j] + k, np.c_[6 + j, 6 + k_, np.full(3, 9)] + k]; k += 10
        else: V += [q0, (p + e * L1)[None]]; Nn += [nn, e[None]]; St += [s0] * 3 + [s1]; T += [np.c_[j, k_, np.full(3, 3)] + k]; k += 4
    v = np.concatenate(V); b = bit(v, np.concatenate(T), stil, ben, n=np.concatenate(Nn)); b.stil = np.array(St); return b


def _sprid(f, n, urval, lo, hi, fro):
    """Jämnt spridda punkter på ytan där urval > 0."""
    g = np.random.default_rng(fro); p = _till(f, g.uniform(lo, hi, (9000, 3)), .05, 10); p = p[(np.abs(f(p)) < .002) & urval(p)]; ut = [p[0]]; d = np.linalg.norm(p - p[0], axis=1)
    for _ in range(n - 1): i = d.argmax(); ut.append(p[i]); d = np.minimum(d, np.linalg.norm(p - p[i], axis=1))
    return np.array(ut)


def igelkott(m, N):
    O, M = P_('#d9bd92'), P_('#f0dfc0'); BR, SP = dict(farg=lin('#5a3f28'), ra=.6), dict(farg=lin('#f1dfb8'), ra=.55); L = lambda P: (P - m.huvud) / m.hs; l = []
    l += hjalm(m, N, S['lack'], )
    f = flytt(ihop(ellipsoid((0, -.01, -.01), (.190, .175, .185)), spegel(ellipsoid((.092, -.070, -.090), (.090, .078, .088))), kapsel((0, -.052, -.15), (0, -.030, -.290), .066, .024), k=.06), m.huvud, None, m.hs)
    l.append(ansikte(m, N, f, 420, O, [(lambda P: L(P)[:, 1] + .062 + .25 * (L(P)[:, 2] + .2) - .25 * np.abs(L(P)[:, 0]), M)])); l.append(kropp(ellipsoid(h(m, 0, -.022, -.318), A(.033, .029, .026) * m.hs), h(m, -.05, -.07, -.36), h(m, .05, .03, -.27), .007, N(44, 20), NOS, ben=B['huvud']))
    l += _mun(m, f, [(-.070, -.088, -.200), (-.038, -.108, -.225), (0, -.115, -.245), (.038, -.108, -.225), (.070, -.088, -.200)], N); e = oga(m, .080, .026, -.165, .045, '#241509', N, vita=.88); l += [e, e.spegla(BYT), *lock(m, .080, .026, -.165, .045, P_('#b8966a'), N, lut=-.10, ner_=.5)]
    k = kropp(lambda P: spegel(ellipsoid((.128, -.050, -.158), (.030, .022, .012), vrid(y=-38)))(L(P)) * m.hs, h(m, .08, -.09, -.20), h(m, .18, -.01, -.11), .0065, N(24, 12), P_('#e39a78'), ben=B['huvud']); l += [k, k.spegla()]
    l += ora(m, N, [(.205, .085, -.02), (.240, .125, -.022), (.252, .148, -.022)], [.036, .040, .022], 2.0, O, lambda p, n: [(lambda P: np.maximum(np.linalg.norm(P - p[1], axis=1) - .024, (p[1] - P) @ n + .002), P_('#c98a6a'))], 60, (.3, 0, -1)); m.orafot = h(m, .205, .09, -.02)
    # taggar genom hjälmen och över ryggen
    hj = m.hjalm; u = lambda P: (L(P)[:, 2] > -.10 + .5 * np.maximum(.09 - L(P)[:, 1], 0)) & (L(P)[:, 1] > -.12) & (m.hal(P) > .035); p = _sprid(hj, N(84, 52), u, m.huvud - .27, m.huvud + .27, 4); l.append(taggar(N, hj, p, .125, .020, BR, SP, B['huvud'], lut=(0, .12, .55)))
    u = lambda P: (P[:, 2] > .30) & (P[:, 1] > .40) & (P[:, 1] < .69); p = _sprid(m.fbal, N(34, 22), u, (-.24, .38, .24), (.24, .72, .44), 5); l.append(taggar(N, m.fbal, p, .125, .021, BR, SP, B['bal'], lut=(0, .1, .3)))
    t, m.svans = svans(N, [(0, .20, .49), (0, .22, .545), (0, .26, .59), (0, .30, .61)], [.028, .032, .026, .008], 40, O); l += t
    return l


def fjader(p0, p1, bredd, buk, stil, kant, ben, n, upp, spets=.35):
    """En stjärtfjäder: smalt blad med lätt välvning och ljus kant."""
    p0, p1, upp = A(*p0), A(*p1), A(*upp); d = p1 - p0; s = np.cross(d, upp); s /= np.linalg.norm(s); z = np.cross(s, d); z /= np.linalg.norm(z); t = np.linspace(0, 1, n + 1); w = bredd / 2 * np.minimum(1, .55 + t * 1.2) * np.sqrt(np.clip(1 - np.maximum((t - (1 - spets)) / spets, 0) ** 2, .0, 1)); m = p0 + t[:, None] * d + z * (buk * np.sin(t * np.pi))[:, None]
    l = []
    for sg in (1, -1):
        V = np.r_[m - s * w[:, None], m + z * .012 * sg, m + s * w[:, None]] + z * .002 * sg; i = np.arange(n); k = n + 1; T = np.r_[np.c_[i, k + i, k + i + 1], np.c_[i, k + i + 1, i + 1], np.c_[k + i, 2 * k + i, 2 * k + i + 1], np.c_[k + i, 2 * k + i + 1, k + i + 1]]
        fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); ok = np.linalg.norm(fn, axis=1) > 1e-10; T = T[ok]
        if (fn[ok] @ z).mean() * sg < 0: T = T[:, ::-1]
        l.append(bit(V, T, stil, ben, vinkel=70))
    b = summa(l)
    if kant: b.stil[:, :3] = np.where((np.linalg.norm(b.v - (p0 + p1) / 2, axis=1) > 9)[:, None], kant, b.stil[:, :3])
    return b


def skata(m, N):
    O, V = dict(farg=lin('#14161c'), ra=.45, monster=5), P_('#f4f4f2'); NB = dict(farg=(.016, .016, .020), ra=.28); L = lambda P: (P - m.huvud) / m.hs; l = []; FJ = dict(farg=(.012, .022, .040), ra=.34, monster=5); VF = P_('#eef1f4')
    l += hjalm(m, N, S['lack2'], rander=[(0, [.05, .11, .19], S['lack'])])
    f = flytt(ihop(ellipsoid((0, .0, -.01), (.188, .178, .185)), spegel(ellipsoid((.085, -.070, -.080), (.090, .080, .092))), k=.05), m.huvud, None, m.hs)
    l.append(ansikte(m, N, f, 280, O, [(lambda P: L(P)[:, 1] + .135 - .3 * np.abs(L(P)[:, 0]), V)]))
    nb = lambda P: (lambda p: ihop(kapsel((0, -.030, -.165), (0, -.062, -.365), .054, .009), kapsel((0, -.062, -.165), (0, -.075, -.320), .038, .008), k=.012)(p * A(1.18, 1, 1)) * .85 * m.hs)(L(P)); l.append(kropp(nb, h(m, -.08, -.14, -.40), h(m, .08, .05, -.12), .0075, N(150, 70), NB, [(lambda P: np.abs(L(P)[:, 1] + .068 - .10 * (L(P)[:, 2] + .2)) - .0035, dict(farg=G(.10), ra=.5))], ben=B['huvud'], sym=True, bort=[f]))
    e = oga(m, .084, .034, -.164, .048, '#3a2408', N); l += [e, e.spegla(BYT), *lock(m, .084, .034, -.164, .048, dict(farg=(.03, .045, .09), ra=.5, monster=5), N, ner_=.36, lut=-.28)]
    # tofs i nacken genom hjälmen
    for i, (x, y, z) in enumerate([(0, .36, .17), (-.045, .32, .19), (.045, .32, .19)]): l.append(fjader(h(m, x * .4, .20, .05), h(m, x, y, z), .058, .012, FJ, None, B['huvud'], N(5, 3), (0, .6, 1)))
    m.orafot = h(m, .2, .1, 0)
    # stjärten: lång, trappad, med blågrönt skimmer
    tj = []; vk = lambda P: (lambda t: [(B['svans1'], 1 - steg3(.15, .5, t)), (B['svans2'], steg3(.15, .5, t) * (1 - steg3(.5, .9, t))), (B['svans3'], steg3(.5, .9, t))])(np.clip((P[:, 1] - .24) / .75, 0, 1))
    for x, y, z, w, o in [(0, 1.12, .97, .135, 0), (-.080, 1.01, .955, .125, -.010), (.080, 1.01, .955, .125, -.010), (-.145, .87, .925, .110, -.020), (.145, .87, .925, .110, -.020)]: tj.append(fjader((x * .22, .24, .50 + o), (x, y, z + o), w, .050, FJ, None, vk, N(7, 4), (0, -.4, 1)))
    for x in (-.175, .175): tj.append(fjader((x * .28, .24, .485), (x, .62, .80), .070, .02, VF, None, vk, N(5, 3), (0, -.4, 1)))
    tj.append(kropp(ellipsoid((0, .235, .500), (.070, .055, .060)), (-.09, .17, .42), (.09, .30, .58), .012, N(50, 24), O, ben=B['svans1'])); l += tj; q = kurva([(0, .24, .50), (0, .68, .78), (0, 1.12, .97)], 60); m.svans = [q[0], q[20], q[40]]
    # vingpennor från armbågen
    E = m.armbage
    for i in range(3): x = fjader(E + (0, .012, -.02 + .03 * i), E + A(.045 + .012 * i, -.085 - .012 * i, .070 + .045 * i), .046, .008, FJ if i else VF, None, B['arm_h'], N(4, 3), (1, .4, .2)); l += [x, x.spegla(BYT)]
    return l


def ekorre(m, N):
    O, V, Sv = P_('#a8441c'), P_('#f8e9d4'), P_('#5e220e'); L = lambda P: (P - m.huvud) / m.hs; l = []
    l += hjalm(m, N, S['lack'], rander=[(0, .075, S['lack2'])], skarm=S['lack2'])
    x = dekal(m.hjalm, h(m, .22, .0, .05), (0, 0, -1), (0, 1, 0), rund(.058 * m.hs, N(14, 9)), S['lack2'], .002, (1,), B['huvud']); l += [x, x.spegla()]
    f = flytt(ihop(ellipsoid((0, .0, -.01), (.188, .175, .182)), spegel(ellipsoid((.088, -.078, -.095), (.088, .072, .082))), kapsel((0, -.045, -.15), (0, -.055, -.225), .068, .044), k=.045), m.huvud, None, m.hs)
    l.append(ansikte(m, N, f, 420, O, [(lambda P: (lambda p: p[:, 1] + .052 + .18 * (p[:, 2] + .2) - .32 * np.maximum(np.abs(p[:, 0]) - .05, 0))(L(P)), V), (lambda P: spegel(ellipsoid((.080, .022, -.17), (.060, .066, .06)))(L(P)), P_('#d98a52'))]))
    l.append(kropp(ellipsoid(h(m, 0, -.038, -.262), A(.022, .017, .016) * m.hs), h(m, -.04, -.07, -.29), h(m, .04, -.01, -.23), .006, N(36, 18), dict(farg=lin('#4a2018'), ra=.22), ben=B['huvud'])); l += _mun(m, f, [(-.062, -.090, -.225), (-.030, -.104, -.245), (0, -.088, -.262), (.030, -.104, -.245), (.062, -.090, -.225)], N, .0075)
    for x in (-.0115, .0115): l.append(kropp(lada(h(m, x, -.110, -.250), A(.021, .036, .012) * m.hs, .005), h(m, x - .02, -.14, -.27), h(m, x + .02, -.08, -.23), .006, 14, dict(farg=(.85, .82, .72), ra=.2), ben=B['huvud']))
    e = oga(m, .080, .024, -.170, .050, '#1c0e06', N, vita=.88); l += [e, e.spegla(BYT), *lock(m, .080, .024, -.170, .050, P_('#8f3a18'), N, ner_=.62, lut=-.08)]
    l += ora(m, N, [(.120, .15, .02), (.140, .235, .025), (.150, .30, .035)], [.050, .046, .020], 2.0, O, lambda p, n: [(lambda P: np.maximum(np.linalg.norm((P - p[1] + (0, .012, 0)) * A(1.3, .72, .3), axis=1) - .034, (p[1] - P) @ n + .003), V)], 90, (.18, 0, -1)); m.orafot = h(m, .122, .17, .02)
    for dx, dy, dz in [(.012, .135, .03), (-.018, .115, .02), (.040, .105, .045)]: b = ror([h(m, .149, .285, .034), h(m, .149 + dx * .5, .285 + dy * .55, .034 + dz * .4), h(m, .149 + dx, .285 + dy, .034 + dz)], [.020 * m.hs, .013 * m.hs, .002], N(5, 3), Sv, N(4, 2), ben=B['ora_h'], lock=False); l += [b, b.spegla(BYT)]
    Lj = P_('#dd8440'); t, m.svans = yvig([(0, .20, .50), (.03, .25, .65), (.11, .46, .78), (.17, .74, .745), (.19, 1.00, .67), (.20, 1.24, .72), (.20, 1.37, .88), (.19, 1.30, 1.05), (.18, 1.16, 1.09)], [.030, .074, .116, .142, .150, .150, .128, .088, .004], N(18, 10), N(12, 8), O, Lj, .74, [(.22, 178, .13), (.27, 2, .14), (.36, 172, .16), (.42, 8, .16), (.50, 184, .16), (.55, -4, .16), (.62, 176, .15), (.66, 4, .15), (.80, 24, .12), (.85, 156, .12)][:N(10, 7)], P_('#b4501e')); l += t
    return l


def gravling(m, N):
    V, Sv, Gr = P_('#f4f0e8'), P_('#17171a'), P_('#77797c'); L = lambda P: (P - m.huvud) / m.hs; l = []
    rand = lambda P: np.abs(np.abs(L(P)[:, 0]) - .083 - .06 * np.clip(L(P)[:, 2] + .15, -.2, .2)) - .036 - .06 * np.clip(L(P)[:, 2] + .22, -.12, .1)
    l += hjalm(m, N, S['lack2'], rander=[(-.095, [.070, .085, .080], dict(farg=G(.014), ra=.24, monster=1)), (.095, [.070, .085, .080], dict(farg=G(.014), ra=.24, monster=1))])
    f = flytt(ihop(ellipsoid((0, .0, -.01), (.190, .172, .182)), spegel(ellipsoid((.092, -.075, -.075), (.092, .076, .090))), kapsel((0, -.050, -.13), (0, -.070, -.310), .084, .044), k=.055), m.huvud, None, m.hs)
    l.append(ansikte(m, N, f, 460, V, [(lambda P: np.maximum(rand(P), -L(P)[:, 1] - .055 - .15 * (L(P)[:, 2] + .3)), Sv), (lambda P: L(P)[:, 1] + .125 + .05 * np.abs(L(P)[:, 0]), Sv)], lo=(-.24, -.24, -.44))); l.append(kropp(ellipsoid(h(m, 0, -.052, -.350), A(.038, .029, .024) * m.hs), h(m, -.06, -.1, -.39), h(m, .06, -.01, -.31), .007, N(44, 20), NOS, ben=B['huvud']))
    l += _mun(m, f, [(-.070, -.088, -.250), (-.038, -.106, -.295), (0, -.113, -.335), (.038, -.106, -.295), (.070, -.088, -.250)], N); e = oga(m, .082, .026, -.168, .044, '#5a3a1c', N, vita=.92); l += [e, e.spegla(BYT), *lock(m, .082, .026, -.168, .044, P_('#2c2c31'), N, ner_=.34, lut=-.26)]
    l += ora(m, N, [(.165, .135, .02), (.198, .185, .02), (.212, .212, .02)], [.044, .046, .026], 2.0, Sv, lambda p, n: [(lambda P: p[1][1] + .010 * m.hs + .3 * (p[1][0] - P[:, 0]) - P[:, 1], V)], 70, (.25, 0, -1)); m.orafot = h(m, .170, .14, .02)
    t, m.svans = yvig([(.01, .20, .49), (.03, .23, .60), (.06, .36, .69), (.07, .52, .70), (.05, .66, .77)], [.035, .066, .082, .066, .004], N(8, 5), N(10, 6), Gr, V, .66, [(.40, 4, .09), (.47, 176, .09)][:N(2, 0)], Gr); l += t
    return l


LUVA = dict(rav={}, alg=dict(y=.112, r=.222), igelkott=dict(y=.112, r=.222), skata=dict(y=.104), ekorre=dict(y=.104), gravling={})


def forare(namn, grov=False):
    m = Matt(namn); N = lambda a, b: b if grov else a; l = kropp_(m, N) + globals()[namn](m, N) + tomteluva(m, N, **LUVA[namn])
    leder = dict(bal=m.bal, huvud=m.nacke, ogon=h(m, 0, .026, -.165), ora_h=m.orafot, ora_v=m.orafot * A(-1, 1, 1), svans1=m.svans[0], svans2=m.svans[1], svans3=m.svans[2], luva1=m.luva[0], luva2=m.luva[1], vast=A(0, .42, .24))
    for s, k in (('h', A(1, 1, 1)), ('v', A(-1, 1, 1))): leder.update({f'arm_{s}': m.axel * k, f'under_{s}': m.armbage * k, f'hand_{s}': m.hand * k, f'handled_{s}': m.handled * k})
    return l, {k: [round(float(x), 5) for x in v] for k, v in leder.items()}
