"""Panelerna på Passat laddhybrid (B9): fronten med ljusband och stort nedre luftintag, baken med genomgående lyktrad."""
import numpy as np
import passat_grund as g
import passatgte as M
from passat_grund import BD, FD, FODER, HD, LD, UNDER, YTOR, ned  # noqa: F401
import paneler as P_
from paneler import glesa, projicera
from yta import inuti, normal, slata, steg

RULLAR, SNORUTA, SKUGGA = True, .082, 700
YTOR = {**YTOR, 'natverk': ((.045, .046, .048), .30, .3, 0, .2), 'lykthus': ((.022, .023, .027), .22, .3, 0, .2), 'silver': ((.66, .66, .67), .46, .45, 0, .02), 'satin': ((.23, .235, .245), .34, .6, 0, 0)}  # mörkare lyktor än på den andra kombin
BB = (-1, .75, .08)


def paneler(F, L):
    def egna(p, K, skal, M_):
        # ----- fronten -----
        p('stot_fram', FD, 'mitt_fram band_ner lykta skarm_stot hjul_f fram_under grill', (2.38, .2, .615))
        p('band', FD, 'mitt_fram huv_fram lykta band_ner', (2.36, .2, .705), 'blank', inset=ned(.005), **UNDER)
        p('grill', FD, 'mitt_fram grill', (2.41, .2, .42), 'galler', inset=ned(.020), ruta=.08, tol=12, **UNDER)
        p('drl', LD, 'drl', M_('drl', LD), 'ljus', inset=ned(.004), spalt=-.0005, kanter=False)
        for n in ('proj1', 'proj2'): p(n, LD, n, M_(n, LD), 'lins', inset=ned(.014), spalt=-.0005, kanter=False)
        # ----- baken -----
        p('lucka_upp', HD, 'mitt_bak glas_ner lucka_sida band_upp', (-2.4, .2, 1.01))
        p('lucka_ner', HD, 'mitt_bak band_ner_b lucka_sida', (-2.45, .3, .70))
        p('bandbak', HD, 'mitt_bak band_upp lucka_sida band_ner_b', (-2.44, .2, .94), 'blank', inset=ned(.0015), spalt=.003, r=.002)
        p('lampa', BD, 'lampa lucka_sida', L['lampa'].mean(0), 'blank', inset=ned(.0015), spalt=.003, r=.002)
        p('stot_bak', BB, 'mitt_bak lucka_sida lampa stot_skarv hjul_b bak_under bakband', (-2.45, .3, .54))
        p('bakband', BB, 'mitt_bak bakband', (-2.48, .2, .45), 'blank', inset=ned(.007), **UNDER)
        for n in ('rod_ut', 'rod_a', 'rod_b'): p(n, BD, n, M_(n, BD), 'rott', inset=ned(-.0022), spalt=-.0005, kanter=False)
        p('reflex', BB, 'reflex', M_('reflex', BB), 'reflex', inset=ned(.005), spalt=-.0005, kanter=False)
    J = g.paneler(F, L, egna)
    if not P_.ENKEL:  # nära: tätare nät, så att speglingarna blir släta och vecken skarpa
        P_.GROV = 1.35
    for namn, _, _, _, _, k in J:
        if namn == 'huv': k.update(fria=[L['veck']], ruta=.035, langs=.03, minst=.008, tol=3)
    return J


def tillbehor(F, L, U, D):
    o = g.tillbehor(F, L, U, D, M); krom = [(-.026, -.002), (.002, -.005), (.002, .005), (-.026, .006)]; smal = lambda h, t=.003: [(-.004, -h), (t, -h), (t, h), (-.004, h)]
    o += front(F, L, U)
    for n, m, p in (('ljusrand', 'ljuslist', smal(.003, -.001)), ('ljus1', 'rott', smal(.0045)), ('ljus2', 'rott', smal(.0045)), ('krom1', 'krom', smal(.0045)), ('krom2', 'krom', smal(.0035, -.001)), ('broms', 'reflex', smal(.008))): q, s = g.rand(U, F, L[n], p); o.append((m, q, s))
    return o


def remsa(U, F, k, prof, djup=0.):
    """Smal list längs kurvan k, en på var sida."""
    k = glesa(k, .004, .06); return U.lapp(k + normal(F, k) * djup, prof, 40)


def front(F, L, U):
    """Den sportigare fronten: rutnät, fenor, ljust blad, svart springa, list längst ner, radarlucka och laddlucka på vänster framskärm."""
    o = []; smal = lambda h, t=.003: [(-.004, -h), (t, -h), (t, h), (-.004, h)]
    def lagg(m, pkt, prof, djup=0., spegla=True, bredd=None):  # bredd = hur profilen växer längs listen
        k = glesa(M.framifran(F, pkt), .004, .03); pr = np.array(prof, float)
        if bredd: pr = pr * np.interp(np.linspace(0, 1, len(k)), np.linspace(0, 1, len(bredd)), bredd)[:, None, None]
        o.append((m, U.lapp(k + normal(F, k) * djup, pr, 40), spegla))
    halv = np.array(M.NAT, float); hel = np.r_[halv, (halv * [-1, 1])[::-1]]
    y = np.linspace(-.48, .48, 481)
    for lut in (.95, -.95):
        for z0 in np.arange(-.3, 1.1, .085):
            q = np.c_[y, z0 + lut * y]; i = np.flatnonzero(inuti([hel], q))
            for d in np.split(i, np.flatnonzero(np.diff(i) > 1) + 1):
                if len(d) > 12: lagg('natverk', [q[d[0]], q[d[len(d) // 2]], q[d[-1]]], smal(.0035, .002), -.017, False)
    for p in M.FENOR: lagg('list', p, [(-.030, -.028), (.008, -.006), (.008, .008), (-.030, .013)], -.004, bredd=(.08, .55, 1, 1))
    lagg('satin', M.UNDERLIST, [(-.004, -.038), (.008, -.016), (.008, .008), (-.004, .016)], -.008, bredd=(.2, .7, 1.1, 1))
    lagg('satin', M.BLAD, smal(.026, .009), bredd=(.45, 1.1, 1, .6))
    for n, br in (('sig1', .011), ('sig2', .011), ('lyktkant', .0050)): o.append(('alu', remsa(U, F, L[n], smal(br, .0015), -.002), True))
    # linsen: en rund, mörk kupa med kromring längst ut i lyktan
    mitt = projicera(F, (1, .7, .5), L['proj2'].mean(0)[None])[0]; nn = normal(F, mitt[None])[0]; u = np.cross(nn, [0, 0, 1.]); u /= np.linalg.norm(u); v = np.cross(u, nn); a = np.linspace(0, 2 * np.pi, 33)
    ring = mitt + np.outer(np.cos(a), u) * .030 + np.outer(np.sin(a), v) * .030; o.append(('alu', U.lapp(ring - nn * .002, smal(.007, .002), 40), True))
    o.append(('skiva', U.lapp(mitt + (ring - mitt) * .45 - nn * .002, smal(.006, .001), 40), True))
    lagg('blank', M.FALS_F, smal(.012, .002))
    lagg('alu', M.LIST_F, smal(.010, .009))
    lagg('blank', [(0, .300), (.075, .300)], smal(.048, .002), -.012)  # radarluckan bakom skylten
    k = L['ladd']; o.append(('spalt', U.lapp(glesa(k, .003, .05), smal(.0022, .0012), 40), False))
    x = np.linspace(1.02, -1.02, 60); k = projicera(F, (0, 1, 0), np.c_[x, 0 * x, 0 * x + .238], .05); o.append(('alu', remsa(U, F, k, smal(.008, .006)), True))  # tröskellisten
    k = projicera(F, (0, 1, 0), np.c_[x, 0 * x, 0 * x + .210], .05); o.append(('blank', remsa(U, F, k, smal(.021, .004)), True))  # den svarta kjolen under den
    return o


def falg_blad(D, R):
    """19 tum: fem V-formade par av slipade blad mot svart botten."""
    P = lambda l: np.array([(r * R * np.cos(np.radians(a)), r * R * np.sin(np.radians(a))) for a, r in l]); hal, blad = [], []
    for k in range(5):
        v = 72 * k + 90
        hal.append(P([(v + a, r) for a, r in ((0, .34), (5, .58), (7.5, .86), (4, .915), (-4, .915), (-7.5, .86), (-5, .58))]))
        hal.append(P([(v + a, r) for a, r in ((36, .33), (45, .52), (50, .84), (46, .92), (36, .935), (26, .92), (22, .84), (27, .52))]))
        for s in (-1, 1): blad.append(P([(v + s * a, r) for a, r in ((3, .17), (7, .55), (10, .945), (20, .945), (14, .56), (11, .20))]))
    def h(p):
        r = np.linalg.norm(p, axis=1) / R; yta = np.interp(r, [0, .14, .30, .62, .80, .97, 1], [-.016, -.014, -.022, -.014, -.008, -.006, -.008])
        return yta - .006 * ~np.any([inuti([q], p) for q in blad], 0) * ((r > .2) & (r < .95))
    yr = g._ring(.955 * R, 40); s = lambda q: np.r_[q, q[:1]]
    o = D.falgskiva(h, [g._ring(R, 32), g._ring(.030, 14)], hal, [], .034, .022, [g._tat(s(q)) for q in (yr, *blad)], 34)
    c = o.v[o.t].mean(1); q = np.c_[-c[:, 0], c[:, 2]]; r = np.linalg.norm(q, axis=1); ljus = (r > .955 * R) | np.any([inuti([k], q) for k in blad], 0); a, b = g._nav(D, float(h(np.array([[.03, 0]]))[0]))
    return dict(falgsvart=slata(o.v, o.t[~ljus], 34) + a, silver=slata(o.v, o.t[ljus], 34) + b)


def hjul(D, R, b, Rf, rs):
    fin = not P_.ENKEL; d = g.hjul(D, R, b, Rf, rs, falg_blad, 'falgsvart', 1 if fin else .9)
    if fin:  # nära: runt däck med mönster och sidor, och en slät fälgkant
        w = b / 2; y = w * .80 - .004
        d['gummi'] = D.dack(R, b, Rf + .010, sp=44, n=88)
        d['silver'] = d['silver'] + D.svarv([(Rf - .001, y - .003), (Rf + .005, y + .0045), (Rf + .011, y - .002)][::-1], 88, 60)
    return d


def hjulen(D): return dict(fram=(M.AXEL, .790, .334, .230, None, .2430, .160), bak=(-M.AXEL, .780, .334, .230, None, .2430, .150), ok='ok_gra')


SNOFRITT = dict(lykta=(.03, .09), huv_fram=(.03, .09), vinge=(.05, .12), lucka_sida=(.02, .07), list=(.03, .08))
SPEGLAR = [(-.012, .001, .055)]


def sno_tjocklek(x, y, z, n): return steg(.50, .82, n[:, 2]) * steg(-2.07, -2.05, x) * steg(2.36, 2.35, x)  # bakrutan är för brant för att hålla snö


VINDRUTA = (1.155, .423, .84, .725, .99)  # se model3_paneler.py
