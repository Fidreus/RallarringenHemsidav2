"""Panelerna på Model 3: vilka linjer som skär ut dem, från vilket håll de projiceras och hur kanten ser ut."""
import numpy as np
from paneler import avstand, bas
from yta import steg


UTAN = 'skarm dorr_b lucka_topp takbalk ruta_f stolpe_b'.split()  # grannen har redan botten i springan


def paneler(F, L):
    J = []

    def p(namn, d, linjer, fro, mat='lack', **k): J.append((namn, mat, d, linjer, fro, {'botten': namn not in UTAN, **k}))
    K = lambda s: [L[n] for n in s.split()]
    skal = lambda d, linjer, d0, d1, ramp, r0=0: (lambda av: lambda q: d0 + (d1 - d0) * steg(r0, ramp, av(q)))(avstand(d, K(linjer)))
    G = F.delar['glasplan']  # sidorutorna är plana ner i dörren i stället för att följa rundningen vid midjan
    under = dict(spalt=-.008, kanter=False)  # ytor som fortsätter in under grannen

    # ----- plåt -----
    p('huv', (.12, 0, 1), 'mitt_topp huv_fram huv_sida cowl', (1.7, .2, .8))
    p('skarm', (.2, .8, .6), 'huv_sida huvhorn lykta skarm_stot hjul_f dorr_under dorr_fram stolpfot cowl glaskant vent', (1.3, .8, .8))
    fd = (1, .75, .12); am, au = avstand(fd, K('ficka_mjuk')), avstand(fd, K('ficka_skarp'))
    djup = lambda q: .046 * steg(-.05, 1, (lambda a, b: a / (a + b + 1e-6))(am(q), au(q)) - .05 * 0) * steg(0, .05, am(q))
    a, b, _ = bas(fd); yt = L['ficka_skarp']; inn, ut = L['ficka_mjuk'].mean(0) @ a, yt[np.argmax(yt[:, 1])] @ a
    djup = lambda q: .050 * (lambda t: t * t * (3 - 2 * t))(np.clip((q @ a - inn) / (ut - inn), 0, 1)) * steg(0, .06, am(q))
    p('stot_fram', fd, 'mitt_fram mitt_topp huv_fram huvhorn lykta skarm_stot hjul_f fram_under ficka_skarp ficka_mjuk dragogla', (2.25, .2, .5), fria=K('ficka_mjuk'), vagg=(K('ficka_skarp'), djup, .006))
    p('ficka', fd, 'ficka_skarp ficka_mjuk', (2.05, .66, .36), inset=djup, fria=K('ficka_mjuk'), spalt=-.012, kanter=False, ruta=.03)
    p('dragogla', fd, 'dragogla', L['dragogla'].mean(0))
    p('dorr_f', (0, 1, .15), 'dorr_fram dorr_mitt dorr_under list handtag_f', (.4, .85, .6))
    p('dorr_b', (0, 1, .15), 'dorr_bak dorr_mitt dorr_under list handtag_b', (-.7, .85, .6))
    p('sida', (-.05, .85, .5), 'stolpfot dorr_fram dorr_under dorr_bak list hjul_f hjul_b troskel_under glaskant cowl lucka_sida lucka_kort lampa stot_skarv', (-1.7, .85, .75))
    p('takbalk', (-.05, .7, .7), 'stolpfot dorr_fram list glaskant cowl lucka_kort lucka_sida', (0, .59, 1.335))
    p('stot_bak', (-1, .75, .08), 'mitt_bak stot_skarv lampa lucka_nere hjul_b bak_under', (-2.35, .3, .55))
    p('lucka_topp', (-.35, .1, 1), 'mitt_topp glaskant lucka_kort lucka_sida lapp', (-2.25, .3, 1.05), fria=[L['lapp']], langs=.026, ruta=.05, tol=4.4)
    p('lucka_bak', (-1, .35, -.02), 'mitt_bak lapp lucka_sida lampa lucka_nere', (-2.3, .2, .8), fria=[L['lapp']], langs=.026, ruta=.05, tol=4.4)
    # ----- handtag, kameralucka -----
    hd = (0, 1, .15)
    for n in 'fb': p('handtag_' + n, hd, 'handtag_' + n, L['handtag_' + n].mean(0), 'handtag', inset=lambda q: 0 * q[:, 0] + .0008, spalt=.003, r=.0012, ruta=.03)
    p('vent', hd, 'vent', L['vent'].mean(0), 'blank', inset=skal(hd, 'vent', .001, .011, .016, .003), spalt=.002, ruta=.02)
    # ----- glas: vindruta, tak och bakruta i ett svep, sedan sidorutor -----
    upp = (0, .02, 1)
    p('vindruta', upp, 'mitt_topp cowl glaskant takskarv_f', (.7, .2, 1.1), 'ruta', spalt=.006, djup=.008)
    p('takglas', upp, 'mitt_topp glaskant takskarv_f takskarv_b', (-.2, .2, 1.4), 'takglas', spalt=.006, djup=.008)
    p('bakruta', upp, 'mitt_topp glaskant takskarv_b', (-1.4, .2, 1.3), 'bakruta', spalt=.006, djup=.008)
    sd = (0, 1, .35)
    p('list', sd, 'list ring', L['list'][20] * .5 + L['ring'][np.argmin(np.linalg.norm(L['ring'] - L['list'][20], axis=1))] * .5, 'list', spalt=.002, r=.0025, djup=.02, ruta=.04)
    ned = lambda m: (lambda q: 0 * q[:, 0] + m)
    p('ruta_f', sd, 'ring b_fram', (.3, .7, 1.1), 'ruta', inset=ned(.0045), **under, bas_F=G)
    p('stolpe_b', sd, 'ring b_fram b_bak', (-.36, .7, 1.15), 'blank', inset=ned(.0025), spalt=.003, djup=.01, bas_F=G)
    p('ruta_b', sd, 'ring b_bak c_bak', (-.8, .7, 1.15), 'bakruta', inset=ned(.0045), **under, bas_F=G)
    p('kvart', sd, 'ring c_bak kvart', (-1.27, .69, 1.05), 'blank', inset=ned(.0035), spalt=.003, djup=.01, bas_F=G)
    p('kvartsruta', sd, 'kvart', (-1.36, .67, 1.12), 'bakruta', inset=ned(.004), **under, bas_F=G)
    # ----- lyktor -----
    p('lyktglas', (1, .7, .5), 'lykta', L['lykta'].mean(0), 'lyktglas', inset=ned(.001), spalt=.004, r=.0015, djup=.02, ruta=.04)
    ld = (1, .7, .5)
    p('lykthus', ld, 'lykta', L['lykta'].mean(0), 'lykthus', inset=skal(ld, 'lykta', .007, .042, .045, .004), ruta=.03, **under)
    p('drl', ld, 'drl', L['drl'][len(L['drl']) // 4] * .5 + L['drl'][3 * len(L['drl']) // 4] * .5, 'ljus', inset=ned(.0035), spalt=0, r=.001, djup=.03, botten=False, ruta=.03)
    for n in ('proj1', 'proj2'): p(n, ld, n, L[n][:-1].mean(0), 'lins', inset=ned(.022), spalt=0, r=.002, djup=.045, botten=False, ruta=.03)
    bd = (-1, .8, .1)
    p('bakglas1', bd, 'lampa lampdelning', (-2.0, .78, .92), 'lampglas', inset=ned(.0008), spalt=.004, r=.0015, djup=.02, ruta=.04)
    p('bakglas2', bd, 'lampa lampdelning', L['rott'][10], 'lampglas', inset=ned(.0008), spalt=.004, r=.0015, djup=.02, ruta=.04)
    p('lamphus', bd, 'lampa', (-2.0, .78, .92), 'lykthus', inset=ned(.016), ruta=.04, **under)
    p('rott', bd, 'rott', mitt(L['rott'], bd), 'rott', inset=ned(.007), spalt=0, r=.002, djup=.016, botten=False, ruta=.03)
    p('back', bd, 'back', mitt(L['back'], bd), 'ljus', inset=ned(.006), spalt=0, r=.001, djup=.016, botten=False, ruta=.03)
    p('reflex', bd, 'reflex', mitt(L['reflex'], bd), 'reflex', inset=ned(.008), spalt=0, r=.001, djup=.016, botten=False, ruta=.03)
    # ----- svart plast fram och bak -----
    p('svart_fram', fd, 'mitt_fram fram_under hjul_f botten_fram', (2.25, .2, .24), 'plast', inset=skal(fd, 'fram_under', .003, .055, .05, .012), **under)
    rd = (-1, .75, .08); rf = avstand(rd, K('reflex2'))
    p('svart_bak', rd, 'mitt_bak bak_under hjul_b botten_bak reflex2', (-2.3, .2, .30), 'plast', inset=(lambda s: lambda q: s(q) * steg(.0, .02, rf(q) - .004))(skal(rd, 'bak_under', .002, .032, .042, .022)), **under)
    p('reflex2', rd, 'reflex2', mitt(L['reflex2'], rd), 'reflex', inset=ned(.0025), spalt=.003, r=.001, djup=.01, ruta=.03)
    return J


def mitt(k, d):
    """En punkt säkert innanför en sluten kurva."""
    from mathutils.geometry import tessellate_polygon  # noqa: F401
    from yta import inuti, jamna
    a, b, d = bas(d); q = np.c_[k @ a, k @ b]; lo, hi = q.min(0), q.max(0)
    g = np.stack(np.meshgrid(np.linspace(lo[0], hi[0], 90), np.linspace(lo[1], hi[1], 90)), -1).reshape(-1, 2); g = g[inuti([q[:-1]], g)]
    from scipy.spatial import cKDTree
    c = g[np.argmax(cKDTree(jamna(q, .001)).query(g)[0])]
    return c[0] * a + c[1] * b + (k @ d).mean() * d


def tillbehor(F, L, U, D):
    """Lösa delar. Ger lista av (material, nät, spegla till höger sida?)."""
    from model3 import HJUL, NOS
    from yta import normal, pch
    o = []; lagg = lambda m, n, s=False: o.append((m, n, s))
    pf = lambda y: F.delar['front'](np.abs(y), 0 * y + .31)
    y = np.linspace(-.80, .80, 61); z = pch([(0, .230), (.40, .230), (.47, .224), (.55, .203), (.66, .194), (.80, .172)])(np.abs(y))
    lagg('plast', U.lapp(np.c_[pf(y) - .020 - .05 * steg(.68, .80, np.abs(y)), y, z], [(-.13, -.012), (.0, -.016), (.014, -.010), (.016, -.003), (.010, .002), (-.13, .008)]))
    for h in (.250, .275, .300):  # lameller i luftintaget
        y2 = np.linspace(-.50, .50, 21); lagg('plast', U.lapp(np.c_[pf(y2) - .040, y2, 0 * y2 + h], [(-.022, .004), (.0, -.002), (.0, .002), (-.022, .008)]))
    y = np.linspace(-.74, .74, 75); z = pch([(0, .268), (.10, .266), (.17, .246), (.30, .242), (.45, .252), (.56, .258), (.64, .245), (.74, .205)])(np.abs(y)); xb = F.delar['bak'](np.abs(y), z)
    lagg('plast', U.lapp(np.c_[xb + .012, y, z], [(-.09, -.020), (.0, -.016), (.012, -.008), (.013, .002), (.004, .008), (-.05, .012)]))
    lagg('kol', U.vinge(F, L))
    # rutornas svarta kanter
    g = L['glaskant']; f = g[(g[:, 0] > .10) & (g[:, 0] < .905)]; b = g[g[:, 0] < -.70]
    lagg('frit', U.remsa(F, f, (.0, .018, .036)), True); lagg('frit', U.remsa(F, b, (.0, .02, .04), mot=(-1.3, 0, 1.3)), True)
    c = L['cowl']; c = c[c[:, 1] > -.01]; lagg('frit', U.remsa(F, c, (-.004, .03, .062)), True)
    for n in ('takskarv_f', 'takskarv_b'):
        t = L[n]; t = t[(t[:, 1] > -.01) & (t[:, 1] < .53)]; lagg('frit', U.remsa(F, t, (-.05, 0, .05)), True)
    lagg('plast', U.torkare(F, [(.948, .52, 1.090, -.05, 1.075, .40), (.965, -.50, 1.092, -.13, 1.125, -.20)]))
    # skyltar, märke, text
    for n, q in U.skylt((NOS + .012, 0, .418), 0).items(): lagg(n, q)
    for n, q in U.skylt((-2.338, 0, .758), 9, True).items(): lagg(n, q)
    p = U.ned(F, [2.165], [0.]); lagg('krom', U.emblem(p[0], normal(F, p)[0]))
    lagg('blank', U.paskrift(F, 'TESLa', .905))
    # kameror
    lins = lambda p, d, r: D.vrid(D.svarv([(.0004, .0014), (r * .55, .0014), (r * .6, .0006), (r, .0008), (r * 1.12, -.001)], 16), 'x', 0).flytta(p) if d == 'y' else None
    G = F.delar['glas']; lagg('lins', lins((-.425, float(G(-.425, 1.285)) - .001, 1.285), 'y', .013), True)
    w = L['vent'].mean(0); lagg('lins', lins(w + [-.01, -.008, .004], 'y', .010), True)
    # spegel
    s = U.spegel()
    for m in ('lack', 'plast', 'spegel'): lagg(m, s[m], True)
    # underrede
    for n in ('hjul_f', 'hjul_b'): lagg('mork', U.hjulhus(L[n]), True)
    pl = [(2.13, 0), (2.13, .42), (2.02, .60), (1.84, .62), (1.84, .50), (.99, .50), (.99, .79), (-1.0, .79), (-1.0, .50), (-1.84, .50), (-1.84, .66), (-2.06, .60), (-2.18, .30), (-2.18, 0)]; pl = np.array(pl)
    lagg('mork', D.plugg(np.c_[pl, np.where(pl[:, 0] > 1.9, .20, np.where(pl[:, 0] < -1.9, .235, .150))][::-1] * [1, 1, 0] + [0, 0, .150], [0, 0, -1]), True)
    # inredning
    for n, q in U.inredning(F, dict(cowl_x=.90, cowl_z=.905, golv=.26, stol_x=-.33, stol_y=.37, stol_z=.46, bak_x=-1.14, bak_z=.50, bredd=.67, hylla_x=-1.95, spegel=(.44, 1.185))).items(): lagg(n, q)
    return o


def hjulen(D):
    """(namn, x, y, däckradie, bredd, fälg, fälgradie, bromsskiva)"""
    return dict(fram=(1.4375, .792, .3365, .235, D.falg_warp, .254, .1775), bak=(-1.4375, .774, .3365, .275, D.falg_warp, .254, .1675), ok='ok')


FOTO = {'sida': '3_sida.jpg', 'fram': '3p_f.jpg', 'bak': '3p_h.jpg'}
FODER = 'takbalk dorr_f dorr_b sida lucka_topp takglas bakruta vindruta ruta_f ruta_b kvart kvartsruta list stolpe_b'


SNOFRITT = dict(lykta=(.012, .05), huv_fram=(.012, .05), lapp=(.078, .11))  # snön slutar så här långt från kurvorna (från, till)


def sno_tjocklek(x, y, z, n):
    t = steg(.50, .82, n[:, 2]) * steg(-2.36, -2.34, x) * steg(2.26, 2.24, x)
    rand = lambda v, a, b, m=.05: steg(a - m, a + m, v) * steg(b + m, b - m, v)
    skrap = rand(x + .10 * np.abs(y), .22, 1.03) * np.maximum(rand(y, .02, .56), .92 * rand(y, -.46, -.12) * steg(.38, .62, x))  # förarsidan fri, passagerarsidan halvt skrapad
    return t * (1 - skrap)
