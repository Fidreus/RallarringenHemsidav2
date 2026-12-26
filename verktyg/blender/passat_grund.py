"""Gemensam grund för två VW Passat Variant (passatgte.py och passat.py): kaross ur måttkurvor, linjerna de har lika, fälgar, takräcken och utrustning."""
import numpy as np
from scipy.interpolate import RectBivariateSpline
import foto
from paneler import avstand, glesa, indrag, projicera
from yta import Loft, Nat, avst, inuti, jamna, kurva, mjuk, normal, pch, skjut, slata, snitt, spant, steg, union


def spantlista(W, zc, d, ner):
    """Ett spant: W = halv bredd vid midjelinjen, zc = linjens höjd, d = [(z - zc, dy)] uppåt från linjen, ner = [(z, dy)] nerifrån."""
    return [(z, W + y) for z, y in ner] + [(zc + z, W + y) for z, y in d]


def bak_front(kurvor, nycklar, x0, tecken, z1):
    """Loft x = f(y, z). nycklar = [(z, dx, planform)], kurvor = {namn: [(y, dx)]} hur mycket formen drar sig undan mot hörnen."""
    H = {n: kurva(v) for n, v in kurvor.items()}
    return Loft((0, 1.0, .02), (0, z1, .005), [(z, (lambda y, d=d, h=H[n]: x0 - tecken * (h(y) + d))) for z, d, n in nycklar])


def karossen(m):
    """m = modulen med måtten. Karossen är sida, ovansida, front och bak avrundade mot varandra, och kupén är glasplanen skurna med taket. Bakrutan ligger i samma yta som luckan."""
    sida = spant(m.SPANT, (-2.65, 2.55, .02), (0, 1.7, .005)); zb, zm, zu = kurva(m.MIDJA), kurva(m.OVAN), pch(m.UNDER)
    topp = Loft((-2.65, 2.55, .02), (-.02, 1.1, .008), [(y, (lambda x, f=(d if callable(d) else (lambda x, d=d: d + 0 * x)): zm(x) - f(x))) for y, d in m.TVAR])
    front, bak = bak_front(m.FRONTPLAN, m.FRONT, m.NOS, 1, 1.3), bak_front(m.BAKPLAN, m.BAKSIDA, m.BAK, -1, 1.7)
    R = kurva(m.TAK, s=.0012); svep = pch(m.SVEP); kron = lambda y: .036 * (np.abs(y) / .6) ** 2.2 + .012 * (np.abs(y) / .6) ** 6
    xs, ys, zz = np.arange(-2.65, 1.8, .02), np.arange(0, 1.0, .01), np.arange(.7, 1.8, .02); X, Y, d = xs[:, None], ys[None], zz[None] - 1.0
    TT = Loft.__new__(Loft); TT.b = (xs[0], xs[-1], 0, ys[-1]); TT.f = RectBivariateSpline(xs, ys, R(X + svep(X) * (Y / .66) ** 2.2) - kron(Y) * (1 - .45 * steg(-.1, .8, X)))
    sg = Loft.__new__(Loft); sg.b = (xs[0], xs[-1], zz[0], zz[-1]); sg.f = RectBivariateSpline(xs, zz, kurva(m.GLASBREDD)(X) - kurva(m.LUT)(X) * d - .10 * d * np.abs(d))
    rk, ru = pch(m.TAKRADIE), pch(m.MIDJERADIE)

    def hjulband(x, z):
        """Utställd kant runt hjulhusen."""
        u = 0
        for cx, cz, r, h in m.HJULHUS:
            a = (np.hypot((x - cx) / r, (z - cz) / h) - 1) * r; u = u + m.SKARMKANT * steg(m.SKARMBAND, .012, a) * steg(.10, .32, z)
        return u

    def F(p):
        x, y, z = p[:, 0], np.abs(p[:, 1]), p[:, 2]
        s = avst(y - hjulband(x, z), 1, sida, x, z); t = avst(z, 1, topp, x, y); fr = avst(x, 1, front, y, z); ba = avst(x, -1, bak, y, z)
        a = snitt(s, t, .05); a = snitt(a, fr, .035); a = snitt(a, ba, .035); a = snitt(a, zu(x) - z, .03)
        ka = snitt(avst(y, 1, sg, x, z), avst(z, 1, TT, x, y), rk(x)); ka = snitt(ka, ba, .030 - .018 * steg(1.24, 1.31, z))
        ka = ka + .05 * steg(zb(x), zb(x) - .11, z); ka = np.maximum(np.maximum(ka, zb(x) - .16 - z), x - 1.45)
        return union(a, ka, np.maximum(ru(x) * steg(-.02, -.10, ba), .002))
    glasplan = lambda p: snitt(avst(np.abs(p[:, 1]), 1, sg, p[:, 0], p[:, 2]), avst(p[:, 2], 1, TT, p[:, 0], np.abs(p[:, 1])), rk(p[:, 0]))
    F.delar = dict(glasplan=glasplan, sida=sida, topp=topp, front=front, bak=bak, tak=TT, glas=sg)
    return F


# ---------- linjer ----------

def linje(F, kam, uv, hard=(), sida=1, stangd=False, steg=.008, ra=False):
    """Som foto.linje, men strålarna börjar strax utanför bilen: pressbilderna är tagna med långt objektiv på upp till 26 meters håll."""
    q = np.asarray(uv, float) if ra else mjuk(uv, hard, 12, stangd)
    if ra and stangd: q = np.r_[q, q[:1]]
    o, d = foto.stralar(kam, q); p, ok = skjut(F, o + d * max(np.linalg.norm(o) - 3.4, 0), d, 7.0); p = p[ok]; p[:, 1] *= sida
    return jamna(p, steg)


def linjer(F, m):
    """Linjerna ur modulens mått: SIDA = {namn: (punkter (x, z) rakt från sidan, val)}, PX = [(namn, kamera, bildpunkter, val)]. Resten räknas ur dem."""
    L = {}; x, z = np.linspace(-2.6, 2.6, 400), np.linspace(0, 1.5, 260); o, w = 0 * x, 0 * z
    L['mitt_topp'] = projicera(F, (0, 0, 1), np.c_[x, o, o]); L['mitt_fram'] = projicera(F, (1, 0, 0), np.c_[w, w, z]); L['mitt_bak'] = projicera(F, (-1, 0, 0), np.c_[w, w, z])
    for n, (p, k) in m.SIDA.items():
        q = mjuk(p, k.get('hard', ()), 12, k.get('stangd', False)); L[n] = projicera(F, (0, 1, 0), np.c_[q[:, 0], 0 * q[:, 0], q[:, 1]], .008)
    for n, kam, px, k in m.PX: L[n] = linje(F, kam, px, **k)
    if hasattr(m, 'SKARV'):  # takets bakkant uppifrån, när bilden ser den i för flack vinkel
        L['skarv_b'] = projicera(F, (0, 0, 1), mjuk(m.SKARV, (), 10) @ np.eye(2, 3)); L['lucka_sida'] = np.r_[L['skarv_b'][-1:], L['lucka_sida']]
    L['ring'] = indrag(F, (0, 1, .35), L['list'], .017)
    for n, (cx, cz, r, h) in zip(('hjul_f', 'hjul_b'), m.HJULHUS):
        a = np.linspace(0, np.pi, 70); q = np.c_[cx + r * np.cos(a), 0 * a, cz + h * np.sin(a)]
        L[n] = projicera(F, (0, 1, 0), np.r_[[[cx + r - .010, 0, .165], [cx + r - .002, 0, .22]], q, [[cx - r + .002, 0, .22], [cx - r + .010, 0, .165]]], .01)
    # rutans nederkant och sidkant, sedan takets fals under räcket fram till hörnet mot bakluckan
    y = np.linspace(-.05, m.RUTA_N[1], 60); L['cowl'] = projicera(F, (0, 0, 1), np.c_[m.RUTA_MITT[0] - (m.RUTA_MITT[0] - m.RUTA_N[0]) * (np.abs(y) / m.RUTA_N[1]) ** 2.2, y, 0 * y], .01)
    c = L['skarv_b']; c = c[np.argmax(c[:, 1])]; L['glaskant'] = projicera(F, (0, 0, 1), mjuk(np.r_[[m.RUTA_N], m.RUTA_SIDA, [m.RUTA_O], m.FALS, [c[:2]]]) @ np.eye(2, 3), .012)
    L['stolpfot'] = projicera(F, (0, .6, 1), np.array([L['cowl'][-1], L['list'][0]]), .01)
    # skarvar som ska mötas exakt: huvens sida i rutans hörn, framdörren i listens hörn och stötfångarna i hjulhusen
    mot = lambda n, h, i=-1: L.__setitem__(n, (lambda k, e: np.r_[k, [e + (e - k[-1]) * .15]])(L[n], L[h][np.argmin(np.linalg.norm(L[h] - L[n][i], axis=1))]))
    for n, h in (('skarm_stot', 'hjul_f'), ('fram_under', 'hjul_f'), ('stot_skarv', 'hjul_b')): mot(n, h)
    L['bak_under'] = L['bak_under'][::-1]; mot('bak_under', 'hjul_b')
    h = L['huv_sida']; h = h[h[:, 0] > 1.12]; L['huv_sida'] = projicera(F, (0, .3, 1), mjuk(np.r_[h[:1], h[8:-1:12], [L['cowl'][-1] + [.002, .004, 0]]]))
    q = L['dorr_fram']; L['dorr_fram'] = projicera(F, (0, 1, .2), np.r_[L['list'][:1] - [0, 0, .001], q[q[:, 2] < .965]], .008)
    y = np.linspace(-.05, .72, 60); f = m.RUTA_MITT[1] - (m.RUTA_MITT[1] - m.RUTA_O[0]) * (y / m.RUTA_O[1]) ** 2; L['takskarv_f'] = projicera(F, (0, 0, 1), np.c_[f, y, 0 * y])
    # kanten på takvingen: strax ovanför underskärningen mot bakrutan
    v = mjuk(m.VINGE, (), 10); L['vinge'] = projicera(F, (-1, 0, 0), np.c_[0 * v[:, 0], v], .01)
    for n, u, d in (('botten_fram', 'fram_under', FD), ('botten_bak', 'bak_under', (-1, .75, .08))): L[n] = projicera(F, d, L[u] - [0, 0, .032], .01)
    return L


# ---------- paneler ----------
def mitt(k, d):
    """En punkt säkert innanför en sluten kurva."""
    from model3_paneler import mitt as f
    return f(k if np.linalg.norm(k[0] - k[-1]) < 1e-6 else np.r_[k, k[:1]], d)


ned = lambda a: (lambda q: 0 * q[:, 0] + a)
UNDER = dict(spalt=-.008, kanter=False)  # ytor som fortsätter in under grannen
FD, LD, BD, HD = (1, .75, .12), (1, .7, .5), (-1, .8, .1), (-1, .3, .02)


def paneler(F, L, egna):
    """Panelerna som är lika på båda bilarna. egna(p, K, skal) lägger till front, bak och lyktor."""
    J = []

    def p(namn, d, linjer, fro, mat='lack', **k): J.append((namn, mat, d, linjer, fro, {'botten': False, 'minst': .022, 'tol': 7.4, 'langs': .11, 'ruta': .12, **k}))
    K = lambda s: [L[n] for n in s.split()]
    skal = lambda d, linjer, d0, d1, ramp, r0=0: (lambda av: lambda q: d0 + (d1 - d0) * steg(r0, ramp, av(q)))(avstand(d, K(linjer)))
    G = F.delar['glasplan']
    p('huv', (.12, 0, 1), 'mitt_topp huv_fram lykta huv_sida cowl', (1.7, .2, 1))
    p('skarm', (.2, .8, .6), 'huv_sida lykta skarm_stot hjul_f dorr_under dorr_fram stolpfot cowl glaskant', (1.3, .9, .85))
    sid, sk = (0, 1, .15), dict(tol=9, langs=.13)
    if 'linje' in L:  # skarp midjelinje: plåten delas längs vecket, och den smala ytan under vecket lutar ner mot marken
        v = lambda q: .55 * (np.interp(q[:, 0], L['linje'][:, 0][::-1], L['linje'][:, 2][::-1]) - .013 - q[:, 2]); fri = dict(fria=K('linje linje2'), langs=.16, minst=.040)
        for n, li, fr, fa in (('dorr_f', 'dorr_fram dorr_mitt', (.4, .9, .6), (.4, .9, .92)), ('dorr_b', 'dorr_bak dorr_mitt', (-.7, .9, .6), (-.7, .9, .975))): p(n, sid, li + ' dorr_under linje2', fr, **fri); p(n + '_o', sid, li + ' list linje', fa, **fri)
        p('sida', (-.05, .8, .5), 'dorr_fram dorr_under dorr_bak hjul_f hjul_b troskel_under linje2 lucka_sida lampa stot_skarv', (-1.75, .9, .84), **{**fri, **sk})
        p('sida_o', (-.05, .8, .5), 'stolpfot dorr_fram dorr_bak list glaskant cowl skarv_b lucka_sida lampa linje', (-1.75, .85, 1.0), **{**fri, **sk})
        for n, li, x in (('f', 'dorr_fram dorr_mitt', .4), ('b', 'dorr_mitt dorr_bak', -.7), ('s', 'dorr_bak lampa', -1.7)): p('fals_' + n, (0, 1, 0), 'linje linje2 ' + li, (x, .9, float(np.interp(-x, -L['linje'][:, 0], L['linje'][:, 2])) - .012), inset=v, spalt=-.001, kanter=False)
    else:
        p('dorr_f', sid, 'dorr_fram dorr_mitt dorr_under list', (.4, .9, .6)); p('dorr_b', sid, 'dorr_bak dorr_mitt dorr_under list', (-.7, .9, .6))
        p('sida', (-.05, .8, .5), 'stolpfot dorr_fram dorr_under dorr_bak list hjul_f hjul_b troskel_under glaskant cowl skarv_b lucka_sida lampa stot_skarv', (-1.75, .9, .88), **sk)
    p('tak', (0, .02, 1), 'mitt_topp takskarv_f glaskant skarv_b', (-.8, .2, 1.5), tol=9, langs=.13)
    p('vinge', (-.6, .05, 1), 'mitt_topp skarv_b lucka_sida vinge', L['vinge'][len(L['vinge']) // 3] * .5 + L['skarv_b'][len(L['skarv_b']) // 3] * .5, fria=K('vinge'))
    p('vindruta', (0, .02, 1), 'mitt_topp cowl glaskant takskarv_f', (.8, .2, 1.2), 'vindruta', spalt=.006, djup=.008)
    p('flik', HD, 'vinge lucka_sida glas_bak glas_ner', (L['glas_bak'][len(L['glas_bak']) // 2] + L['lucka_sida'][np.argmin(np.abs(L['lucka_sida'][:, 2] - L['glas_bak'][len(L['glas_bak']) // 2][2]))]) / 2, 'blank', inset=ned(.002), fria=K('vinge'), spalt=.003)
    p('bakruta', HD, 'mitt_bak vinge glas_bak glas_ner', (-2.2, .2, 1.18), 'bakruta', inset=ned(.004), fria=K('vinge'), **UNDER)
    # sidorutor: blank list runt om, mörka stolpar och glas en bit in
    sd = (0, 1, .35); q = L['list'][20]
    p('list', sd, 'list ring', q * .5 + L['ring'][np.argmin(np.linalg.norm(L['ring'] - q, axis=1))] * .5, 'krom', inset=ned(-.0025), spalt=0, kanter=False)
    p('ruta_f', sd, 'ring b_fram', (.25, .7, 1.15), 'ruta', inset=ned(.0045), bas_F=G, **UNDER)
    p('stolpe_b', sd, 'ring b_fram b_bak', (L['b_fram'].mean(0) + L['b_bak'].mean(0)) / 2, 'blank', inset=ned(.0025), spalt=.003, djup=.01, bas_F=G)
    p('ruta_b', sd, 'ring b_bak c_fram', (-.75, .7, 1.2), 'bakruta', inset=ned(.0045), bas_F=G, **UNDER)
    p('stolpe_c', sd, 'ring c_fram c_bak', (L['c_fram'].mean(0) + L['c_bak'].mean(0)) / 2, 'blank', inset=ned(.0025), spalt=.003, djup=.01, bas_F=G)
    p('kvartsruta', sd, 'ring c_bak', L['c_bak'].mean(0) - [.2, 0, 0], 'bakruta', inset=ned(.0045), bas_F=G, **UNDER)
    # lyktor och det svarta längst ner
    p('lyktglas', LD, 'lykta', mitt(L['lykta'], LD), 'lyktglas', inset=ned(.001), spalt=.004, r=.0015, djup=.02, tol=9)
    p('lykthus', LD, 'lykta', mitt(L['lykta'], LD), 'lykthus', inset=skal(LD, 'lykta', .007, .040, .045, .004), tol=11, **UNDER)
    p('svart_fram', FD, 'mitt_fram fram_under hjul_f botten_fram', L['fram_under'][len(L['fram_under']) // 3] - [0, 0, .02], 'plast', inset=skal(FD, 'fram_under', .003, .012, .03, .006), kanter=False, spalt=-.002)
    p('svart_bak', (-1, .75, .08), 'mitt_bak bak_under hjul_b botten_bak', L['bak_under'][len(L['bak_under']) * 2 // 3] - [0, 0, .02], 'plast', inset=skal((-1, .75, .08), 'bak_under', .003, .020, .03, .006), kanter=False, spalt=-.002)
    egna(p, K, skal, lambda n, d: mitt(L[n], d)); return J


FODER = 'dorr_f dorr_b sida dorr_f_o dorr_b_o sida_o fals_f fals_b fals_s tak vindruta bakruta ruta_f ruta_b kvartsruta stolpe_b stolpe_c'


# ---------- utrustning ----------
def rand(U, F, k, prof, langst=.20, lyft=0., mitt_=True):
    """Smal list längs kurvan k: kromlist, lamell eller ljusrand. prof = [(utåt, upp)], spegelvänd i mitten om kurvan når dit."""
    k = glesa(k[k[:, 1] > -.002], .0040, langst); n = normal(F, k); k = k + n * lyft
    if mitt_ and k[0, 1] > k[-1, 1]: k = k[::-1]
    if mitt_ and k[0, 1] < .03: k = np.r_[(k * [1, -1, 1])[::-1][:-1] if k[0, 1] < 1e-3 else (k * [1, -1, 1])[::-1], k]; return U.lapp(k, prof, 40), False
    return U.lapp(k, prof, 40), True


def racke(D, F, pkt, y0, y1, b=.016, h=.011):
    """Takräcke: rundad stång som dyker ner i taket i båda ändar. pkt = [(x, z)] rakt från sidan."""
    q = glesa(mjuk(pkt, (), 8), .004, .5); s = (q[:, 0] - q[0, 0]) / (q[-1, 0] - q[0, 0]); k = np.c_[q[:, 0], y0 + (y1 - y0) * s ** 1.6, q[:, 1] - .004]; e = D.ellips(6, 3.0)
    o = D.svep(k, e * [b, h], (0, 0, 1), skala=lambda t: .55 + .45 * np.clip(np.minimum(s, 1 - s) / .08, 0, 1) ** .6)
    return o


def handtag(D, F, m, lut, skal, langd=.215, hojd=.032, delad=False):
    """Bygelhandtag framför en mörk skål. m = (x, z) mitt på, skal = skålens halvaxlar. delad: skålen ligger i två halvor, en på var sida om midjelinjens veck."""
    x, z = m; s = np.linspace(-1, 1, 7); u = np.radians(lut); k = np.c_[x + s * langd / 2, 0 * s + 2, z - s * langd / 2 * np.tan(u)]; p, _ = skjut(F, k, np.array([0, -1., 0])); n = normal(F, p); e = D.ellips(8, 2.6)
    b = D.svep(p + n * (.017 - .020 * np.abs(s[:, None]) ** 3.2), e * [hojd / 2, .008], n, skala=lambda t: np.c_[1 - .35 * np.abs(2 * t - 1) ** 3, 1 - .3 * np.abs(2 * t - 1) ** 3])
    sk = Nat()
    for a, dz in ((np.linspace(0, np.pi, 9), .014), (np.linspace(np.pi, 2 * np.pi, 9), -.014)) if delad else ((np.linspace(0, 2 * np.pi, 18, endpoint=False), 0),):
        q = np.c_[x + np.cos(a) * skal[0], 0 * a + 2, z + np.sin(a) * skal[1] - np.cos(a) * skal[0] * np.tan(u)]; q[:, 2] = np.maximum(q[:, 2], z + dz - (q[:, 0] - x) * np.tan(u)) if dz > 0 else np.minimum(q[:, 2], z + dz - (q[:, 0] - x) * np.tan(u)) if dz else q[:, 2]
        q, _ = skjut(F, q, np.array([0, -1., 0])); nn = normal(F, q).mean(0); sk = sk + D.plugg(q + nn * (.0022 if delad else .0012), nn)
    return b, sk


def fonsterband(L, F, U, lagg):
    """Svarta kanter runt vind- och bakruta, på insidan av glaset."""
    g = L['glaskant']; t = L['takskarv_f']; t = t[(t[:, 1] > -.01) & (t[:, 1] < .585)]; f = g[(g[:, 0] > t[-1, 0] - .02) & (g[:, 0] < L['cowl'][-1, 0])]
    lagg('frit', U.remsa(F, f, (.0, .03), steg_=.08), True); lagg('frit', U.remsa(F, t, (-.045, .05), steg_=.08), True); c = L['cowl']; lagg('frit', U.remsa(F, c[c[:, 1] > -.01], (-.004, .055), steg_=.08), True)
    v = L['vinge']; v = v[(v[:, 1] > -.01) & (v[:, 1] < .56)]; lagg('frit', U.remsa(F, v, (-.075, .02), steg_=.10), True)  # svart kant överst på bakrutan


def tillbehor(F, L, U, D, m):
    """Lösa delar som är lika på båda bilarna. Ger lista av (material, nät, spegla till höger sida?)."""
    from bygg import glesna
    o = []; lagg = lambda a, n, s=False: o.append((a, n, s))
    fonsterband(L, F, U, lagg)
    lagg('plast', U.torkare(F, [(m.RUTA_N[0] + .045, .60, m.RUTA_MITT[0] - .015, -.02, m.RUTA_MITT[0] - .02, .46), (m.RUTA_N[0] + .06, -.56, m.RUTA_MITT[0] - .010, -.10, m.RUTA_MITT[0] - .005, -.20), m.BAKTORKARE]))
    for (p, v), bak in zip(m.SKYLTAR, (False, True)):
        for n, q in U.skylt(p, v, bak).items():
            if n in ('ram', 'skylt', *getattr(m, 'SKYLTFALT', ())): lagg(n, glesna(q, .4, 40) if n == 'ram' else q)  # tom vit skylt
    k = m.SPEGEL; s = U.spegel()
    for n, a in (('lack', .30), ('plast', .4), ('spegel', 1)): q = glesna(s[n], a, 50) if a < 1 else s[n]; lagg(n, Nat(q.v * [1, 1, k[3]] + [k[0], k[1], k[2] - .944 * (k[3] - 1)], q.n, q.t), True)
    lagg(m.RACKE_YTA, racke(D, F, m.RACKE, *m.RACKE_Y, *m.RACKE_B), True)
    for a, lut in m.HANDTAG: b, c = handtag(D, F, a, lut, m.SKAL, delad='linje' in L); lagg('lack', b, True); lagg('skal', c, True)
    e = D.ellips(8, 2); lagg('blank', D.kudde([np.c_[m.FENA[0] - .062 * u + e[:, 0] * w, e[:, 1] * w * .30, 0 * e[:, 0] + m.FENA[1] + u * .060] for u, w in ((-.15, .075), (.1, .060), (.6, .032), (1, .014))]))  # antennfenan
    # märkets plats fram och bak: en slät rund bricka
    for p, r, d in m.BRICKA:
        q = D.svarv([(.0005, .008), (r * .80, .0075), (r, .009), (r * 1.02, -.012)][::-1], 18); q = D.vrid(q, 'z', -90 if d > 0 else 90); q = D.vrid(q, 'y', -m.BRICKLUT[d < 0]) ; q = q.flytta(p); i = np.hypot(q.v[q.t].mean(1)[:, 1], q.v[q.t].mean(1)[:, 2] - p[2]) > r * .80
        lagg('krom', slata(q.v, q.t[i], 40)); lagg('blank', slata(q.v, q.t[~i], 40))
    # underrede och hjulhus
    for n in ('hjul_f', 'hjul_b'): lagg('mork', U.hjulhus(jamna(L[n], .07)), True)
    a, (fx, _, r, _), (bx, _, rb, _) = np.array, *m.HJULHUS; e1, e2 = m.NOS - .16, m.BAK + .16
    pl = a([(e1, 0), (e1, .42), (e1 - .12, .64), (fx + r + .03, .66), (fx + r + .03, .50), (fx - r - .03, .50), (fx - r - .03, .84), (bx + rb + .03, .84), (bx + rb + .03, .50), (bx - rb - .03, .50), (bx - rb - .03, .72), (e2 + .16, .62), (e2, .35), (e2, 0)])
    lagg('mork', D.plugg(np.c_[pl, 0 * pl[:, 0]][::-1] + [0, 0, .20], [0, 0, -1]), True)
    for n, q in U.inredning(F, m.INREDNING).items(): lagg(n, glesna(q, .38, 50) if len(q.t) > 180 else q)
    return o


# ---------- hjul ----------
YTOR = dict(silver=((.46, .46, .47), .30, .80, 0, .05), silver_in=((.25, .25, .255), .45, .7, 0, .5), alu=((.52, .52, .53), .30, .9, 0, 0), falgsvart=((.012, .012, .013), .28, .1, 0, .1), galler=((.006, .006, .006), .62, 0, 0, .5), skal=((.09, .09, .095), .5, .3, 0, .4))


def hjul(D, R, b, Rf, rs, falg, bana, kvot=.62):
    """Lätt hjul: däck, fälg i en eller två färger, fälgbana och bromsskiva. falg(D, Rf) ger {material: nät} med framsidan kring y = 0."""
    w = b / 2; y = w * .80 - .004; fr = Rf + .008; h = R - fr
    dk = D.svarv([(fr, w * .84), (fr + .008, w * .96), (fr + h * .50, w * 1.02), (R - .014, w * .93), (R - .001, w * .70), (R - .001, -w * .72), (R - .020, -w * .95)][::-1], 28, 50)
    kant = D.svarv([(Rf - .001, y - .003), (Rf + .005, y + .004), (Rf + .011, y - .002)][::-1], 28, 60)
    ba = D.svarv([(Rf - .002, y - .008), (Rf - .021, y - .05), (Rf - .022, -w * .8)], 20, 60); ba = ba if np.sum(ba.n[:, [0, 2]] * ba.v[:, [0, 2]]) < 0 else ba.vand()
    sk = D.svarv([(.060, y - .058), (rs, y - .062), (rs, y - .080)][::-1], 18, 30)
    from bygg import glesna
    ut = {k: glesna(o, kvot if len(o.t) > 60 else 1, 34).flytta((0, y, 0)) for k, o in falg(D, Rf).items()}; ut['silver'] = ut['silver'] + kant if 'silver' in ut else kant
    ut.update(gummi=dk, skiva=sk); ut[bana] = ut[bana] + ba if bana in ut else ba; return ut


def _nav(D, z, r=.030):
    a, b = D.svarv([(.0005, z + .003), (r - .006, z + .003)][::-1], 14), D.svarv([(r - .006, z + .003), (r - .003, z + .005), (r, z - .002)][::-1], 14); return a, b


def _ring(r, n): a = np.linspace(0, 2 * np.pi, n, endpoint=False); return np.c_[r * np.cos(a), r * np.sin(a)]


def falg_aero(D, R):
    """18 tum: svart femarmad stjärna i mitten och en silverfärgad ring av skovlar ytterst."""
    P = lambda l: np.array([(r * R * np.cos(np.radians(a)), r * R * np.sin(np.radians(a))) for a, r in l]); hal, kil, skov = [], [], []
    for k in range(5):
        v = 72 * k; hal.append(P([(v + a, r) for a, r in ((14, .34), (30, .33), (46, .34), (54, .52), (56, .635), (40, .655), (22, .645), (6, .62), (8, .5))]))
        kil += [P([(v + a, r) for a, r in ((2, .955), (13, .965), (24, .955), (20, .85), (15, .745), (8, .86))]), P([(v + a, r) for a, r in ((44, .955), (56, .955), (55, .87))])]
        skov.append(P([(v + a, r) for a, r in ((15, .74), (28, .80), (44, .86), (55, .87))]))
    def h(p):
        r = np.linalg.norm(p, axis=1) / R; a = np.degrees(np.arctan2(p[:, 1], p[:, 0])) % 72; yta = np.interp(r, [0, .14, .30, .62, .69, .80, .97, 1], [-.014, -.014, -.024, -.021, -.010, -.004, -.004, -.006])
        i = np.any([inuti([q], p) for q in kil], 0); b = np.interp(r, [.14, .22, .55, .66], [0, 1, 1, 0]) * np.minimum(np.abs((a + 31) % 72 - 0), 72 - (a + 31) % 72) / 18
        return yta - .014 * i - .004 * np.clip(b, 0, 1.5) * (r < .66) - .006 * np.clip((a - 15) % 72 / 72, 0, 1) * ((r > .69) & (r < .97))
    rg = _ring(.685 * R, 40); yr = _ring(.972 * R, 40); s = lambda q: np.r_[q, q[:1]]
    o = D.falgskiva(h, [_ring(R, 32), _ring(.030, 14)], hal, [], .034, .022, [_tat(s(q)) for q in (rg, *kil)], 34)
    c = o.v[o.t].mean(1); q = np.c_[-c[:, 0], c[:, 2]]; r = np.linalg.norm(q, axis=1); ljus = (r > .685 * R) & ~np.any([inuti([k], q) for k in kil], 0); a, b = _nav(D, float(h(np.array([[.03, 0]]))[0]))
    return dict(falgsvart=slata(o.v, o.t[~ljus], 34) + a, silver=slata(o.v, o.t[ljus], 34) + b)


def _tat(q): return np.repeat(q, 2, 0)  # falgskiva tar varannan punkt i den lätta varianten


def falg_par(D, R):
    """18 tum: fem par slanka ekrar som möts vid navet, allt i silver."""
    P = lambda l: np.array([(r * R * np.cos(np.radians(a)), r * R * np.sin(np.radians(a))) for a, r in l]); hal, rygg = [], []
    for k in range(5):
        v = 72 * k + 18  # paret sitter på v, det stora fönstret mitt emellan två par
        hal.append(P([(v + a, r) for a, r in ((36, .25), (27, .34), (20.5, .55), (17.5, .80), (18, .90), (24, .93), (36, .935), (48, .93), (54, .90), (54.5, .80), (51.5, .55), (45, .34))]))
        hal.append(P([(v + a, r) for a, r in ((0, .40), (-3.8, .60), (-6, .84), (-3.5, .905), (0, .91), (3.5, .905), (6, .84), (3.8, .60))]))
        for s in (-1, 1): rygg.append(P([(v + s * a, r) for a, r in ((9, .24), (9.8, .40), (11, .60), (12, .80), (12.4, .94))]))
    def h(p):
        r = np.linalg.norm(p, axis=1) / R; a = np.degrees(np.arctan2(p[:, 1], p[:, 0])); u = np.abs((a - 18 + 36) % 72 - 36); m = np.interp(r, [.2, .4, .6, .8, 1], [9, 9.8, 11, 12, 12.4]); d = np.abs(u - m) * np.radians(1) * r * R
        return np.interp(r, [0, .13, .25, .45, .75, .94, .97, 1], [-.020, -.020, -.022, -.016, -.008, -.008, -.010, -.006]) - .010 * np.clip(d / .014, 0, 1) * np.interp(r, [.14, .24, .9, .955], [0, 1, 1, 0])
    o = D.falgskiva(h, [_ring(R, 32), _ring(.030, 14)], hal, [], .05, .026, [_tat(q) for q in rygg], 28); a, b = _nav(D, -.020); return dict(silver=o + b, blank=a)
