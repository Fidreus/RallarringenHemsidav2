"""Panelerna på Model Y."""
import numpy as np
from paneler import avstand, bas
from model3_paneler import mitt
from yta import steg

UTAN = 'skarm dorr_b takbalk ruta_f stolpe_b lucka_topp'.split()


def paneler(F, L):
    J = []

    def p(namn, d, linjer, fro, mat='lack', **k): J.append((namn, mat, d, linjer, fro, {'botten': namn not in UTAN, **k}))
    K = lambda s: [L[n] for n in s.split()]
    skal = lambda d, linjer, d0, d1, ramp, r0=0: (lambda av: lambda q: d0 + (d1 - d0) * steg(r0, ramp, av(q)))(avstand(d, K(linjer)))
    ned = lambda m: (lambda q: 0 * q[:, 0] + m)
    G = F.delar['glasplan']; under = dict(spalt=-.008, kanter=False); fin = dict(langs=.026, ruta=.05, tol=4.4)
    M = lambda n, d: mitt(L[n], d)

    # ----- plåt -----
    p('huv', (.12, 0, 1), 'mitt_topp huv_fram huv_sida cowl', (1.7, .2, 1.0))
    p('skarm', (.2, .8, .6), 'huv_sida lykta skarm_stot kant_f dorr_under dorr_fram stolpfot cowl glaskant vent', (1.3, .88, .88))
    # fickan med dimljuset: plan inåt mitten, 30 mm djup mot den skarpa kanten. Ljuset sitter nere i den
    fd = (1, .75, .12); a, b, _ = bas(fd); q = L['dimlykta']; w = q @ a; h = L['ficka_skarp'] @ a; tecken = np.sign(h.max() + h.min() - 2 * L['ficka_mjuk'].mean(0) @ a)
    spets = int(np.argmin(w * tecken)); inn, ut = w[spets] + (w[0] - w[spets]) * .30, w[0]; nere = int(np.argmin(np.linalg.norm(q[spets:] - L['ficka_skarp'][0], axis=1))) + spets
    djup = lambda p: .030 * (lambda t: t * t * (3 - 2 * t))(np.clip((p @ a - inn) / (ut - inn), 0, 1)); D = lambda m: (lambda p: djup(p) + (m(p) if callable(m) else m))
    p('stot_fram', fd, 'mitt_fram bar_ner lykta barskarv skarm_stot kant_f fram_under grill dimlykta ficka_skarp ficka_mjuk', (2.3, .2, .6), fria=K('ficka_mjuk'), vagg=(K('ficka_skarp') + [q[:spets + 1], q[max(nere - 2, 0):]], djup, .006))
    p('ficka', fd, 'ficka_skarp ficka_mjuk dimlykta', (2.12, .75, .45), inset=djup, fria=K('ficka_mjuk'), spalt=-.012, kanter=False, ruta=.03)
    p('dorr_f', (0, 1, .15), 'dorr_fram dorr_mitt dorr_under list handtag_f', (.4, .88, .7))
    p('dorr_b', (0, 1, .15), 'dorr_bak dorr_mitt dorr_under list handtag_b kant_b', (-.7, .88, .7))
    p('sida', (-.05, .85, .5), 'dorr_bak list kant_b lucka_sida lampa stot_skarv', (-1.7, .92, .95))
    p('takbalk', (-.05, .7, .7), 'stolpfot dorr_fram list glaskant cowl lucka_kort', (0, .63, 1.545))
    p('lucka_topp', (-.35, .1, 1), 'mitt_topp bakruta glaskant lucka_kort list lucka_sida lapp', (-2.28, .3, 1.24), fria=[L['lapp']], **fin)
    p('lucka_mitt', (-1, .35, .05), 'mitt_bak lapp lucka_sida panel_upp', (-2.33, .2, 1.17), fria=[L['lapp']], **fin)
    p('lucka_bak', (-1, .35, -.02), 'mitt_bak panel_ner lins_ner lucka_nere lucka_under', (-2.37, .2, .8))
    p('stot_bak', (-1, .75, .08), 'stot_skarv lampa lins_ner lucka_nere bakhorn bak_under kant_b', (-2.15, .82, .65))
    # ----- handtag, kameralucka -----
    hd = (0, 1, .15)
    for n in 'fb': p('handtag_' + n, hd, 'handtag_' + n, L['handtag_' + n].mean(0), 'handtag', inset=ned(.0008), spalt=.003, r=.0012, ruta=.03)
    p('vent', hd, 'vent', L['vent'].mean(0), 'blank', inset=skal(hd, 'vent', .001, .011, .016, .003), spalt=.002, ruta=.02)
    # ----- glas -----
    upp = (0, .02, 1)
    p('vindruta', upp, 'mitt_topp cowl glaskant takskarv_f', (.7, .2, 1.3), 'ruta', spalt=.006, djup=.008)
    p('takglas', upp, 'mitt_topp glaskant takskarv_f takskarv_b', (-.4, .2, 1.6), 'takglas', spalt=.006, djup=.008)
    p('bakruta', upp, 'mitt_topp glaskant takskarv_b bakruta', (-1.8, .2, 1.4), 'bakruta', spalt=.006, djup=.008)
    sd = (0, 1, .35)
    p('list', sd, 'list ring', L['list'][20] * .5 + L['ring'][np.argmin(np.linalg.norm(L['ring'] - L['list'][20], axis=1))] * .5, 'list', spalt=.002, r=.0025, djup=.02, ruta=.04)
    p('triangel', sd, 'ring tri', (.78, .76, 1.10), 'blank', inset=ned(.0025), spalt=.003, djup=.01, bas_F=G)
    p('ruta_f', sd, 'ring b_fram tri', (.3, .7, 1.25), 'ruta', inset=ned(.0045), **under, bas_F=G)
    p('stolpe_b', sd, 'ring b_fram b_bak', (-.34, .7, 1.3), 'blank', inset=ned(.0025), spalt=.003, djup=.01, bas_F=G)
    p('ruta_b', sd, 'ring b_bak c_bak', (-.8, .7, 1.3), 'bakruta', inset=ned(.0045), **under, bas_F=G)
    p('kvartsruta', sd, 'ring c_bak', (-1.38, .66, 1.31), 'bakruta', inset=ned(.004), **under, bas_F=G)
    # ----- framljus -----
    p('ljuslist', (1, .3, .1), 'mitt_fram huv_fram bar_ner barskarv', (2.28, .2, .728), 'ljuslist', inset=ned(.006), spalt=.002, r=.003, djup=.02, langs=.03)
    ld = (1, .7, .5)
    p('lyktglas', ld, 'lykta', M('lykta', ld), 'lyktglas', inset=ned(.001), spalt=.004, r=.0015, djup=.02, ruta=.04)
    p('lykthus', ld, 'lykta', M('lykta', ld), 'lykthus', inset=skal(ld, 'lykta', .006, .030, .035, .004), ruta=.03, **under)
    for n in ('drl', 'drl2'): p(n, ld, n, M(n, ld), 'ljus', inset=ned(.005 if n == 'drl' else .008), spalt=0, r=.001, djup=.022, botten=False, ruta=.03)
    p('dimglas', fd, 'dimlykta', M('dimlykta', fd), 'dimglas', inset=D(.003), spalt=.003, r=.002, djup=.02, ruta=.04)
    p('dimhus', fd, 'dimlykta', M('dimlykta', fd), 'lykthus', inset=D(skal(fd, 'dimlykta', .008, .036, .04, .004)), ruta=.03, **under)
    p('dimlins', fd, 'dimlins', M('dimlins', fd), 'lins', inset=D(.022), spalt=0, r=.003, djup=.02, botten=False, ruta=.03)
    # ----- bakljus: lampa i hörnet, glasat band runt den försänkta panelen -----
    bd, ba = (-1, .8, .1), (-1, .45, .05)
    p('bakglas1', bd, 'lampa', M('lampa', bd), 'lampglas', inset=ned(.0008), spalt=.004, r=.0015, djup=.02, ruta=.04)
    p('lamphus1', bd, 'lampa', M('lampa', bd), 'lykthus', inset=ned(.016), ruta=.05, **under)
    p('reflex', bd, 'reflex', M('reflex', bd), 'reflex', inset=ned(.008), spalt=0, r=.001, djup=.016, botten=False, ruta=.03)
    ram = 'mitt_bak panel_upp lampdelning lins_ner skopa skopa_ner'; q = L['lampdelning'][-12] * .5 + L['skopa'][-1] * .5
    p('bakglas2', ba, ram, q, 'lampglas', inset=ned(.0008), spalt=.003, r=.0015, djup=.02, ruta=.045, langs=.035)
    p('lamphus2', ba, ram, q, 'lykthus', inset=ned(.014), ruta=.05, **under)
    p('back', ba, 'back', M('back', ba), 'ljus', inset=ned(.007), spalt=0, r=.002, djup=.014, botten=False, ruta=.03)
    p('ljusledare', ba, 'ledare', M('ledare', ba), 'ledare', inset=ned(.006), spalt=0, r=.002, djup=.014, botten=False, ruta=.03)
    sk = avstand(ba, K('skopa')); F.skopa = lambda q: .002 + .052 * steg(.085, .012, sk(q))
    p('skopa', ba, 'mitt_bak skopa skopa_ner panel_ner', (-2.31, .2, 1.03), 'skopa', inset=F.skopa, spalt=-.004, kanter=False, ruta=.03, langs=.035)
    # ----- svart plast -----
    p('klads_f', (0, 1, .05), 'kant_f hjul_f snitt_f', L['kant_f'][len(L['kant_f']) // 2] * .5 + L['hjul_f'][len(L['hjul_f']) // 2] * .5, 'plast', inset=ned(-.004), spalt=.0, r=.004, djup=.02, ruta=.05)
    p('klads_b', (0, 1, .05), 'kant_b hjul_b snitt_b', L['kant_b'][len(L['kant_b']) // 2] * .5 + L['hjul_b'][len(L['hjul_b']) // 2] * .5, 'plast', inset=ned(-.004), spalt=.0, r=.004, djup=.02, ruta=.05)
    p('troskel', (0, 1, -.1), 'dorr_under kant_f kant_b troskel_under', (0, .84, .24), 'plast', inset=ned(-.003), spalt=.0, r=.004, djup=.02)
    p('svart_fram', fd, 'mitt_fram fram_under kant_f botten_fram', (2.3, .2, .255), 'plast', inset=ned(-.004), spalt=.0, r=.004, djup=.03)
    p('grillhus', fd, 'mitt_fram grill fram_under', (2.3, .2, .34), 'mork', inset=skal(fd, 'grill fram_under', .004, .060, .045, .004), spalt=-.006, kanter=False)
    rd = (-1, .75, .08)
    p('svart_bak', rd, 'mitt_bak lucka_under bakhorn bak_under kant_b botten_bak bak_in', (-2.40, .3, .60), 'plast', inset=ned(-.003), spalt=.001, r=.005, vagg=(K('bak_in'), ned(.026), .004))
    p('svart_in', rd, 'mitt_bak bak_in', (-2.42, .2, .52), 'plast2', inset=ned(.026), spalt=-.006, kanter=False)
    p('reflex2', rd, 'reflex2', M('reflex2', rd), 'reflex', inset=ned(.016), spalt=0, r=.002, djup=.012, botten=False, ruta=.03)
    return J


SPEGLAR = [(.030, .019, .120)]


def tillbehor(F, L, U, D):
    from yta import normal, pch
    o = []; lagg = lambda m, n, s=False: o.append((m, n, s))
    pf = lambda y, z: F.delar['front'](np.abs(y), 0 * y + z)
    for h in (.312, .334, .356, .378):  # lameller i luftintaget
        b = np.interp(h, [.30, .40], [.585, .47]) - .012; y = np.linspace(-b, b, 25); lagg('plast', U.lapp(np.c_[pf(y, h) - .018, y, 0 * y + h], [(-.030, .005), (.0, -.0015), (.0, .0015), (-.030, .009)]))
    for y0 in (-.42, -.28, -.14, 0, .14, .28, .42): lagg('plast', D.lada((.004, .006, .085), .001, 1, (float(pf(np.array([y0]), .345)[0]) - .034, y0, .345)))
    y = np.linspace(-.86, .86, 71); z = pch([(0, .222), (.5, .222), (.7, .214), (.86, .200)])(np.abs(y))  # underläpp
    lagg('plast', U.lapp(np.c_[pf(y, .235) - .022 - .11 * steg(.40, .86, np.abs(y)), y, z], [(-.14, -.010), (.0, -.014), (.016, -.008), (.018, -.001), (.010, .008), (-.14, .012)]))
    # diffusor med upphöjt mittparti
    y = np.linspace(-.80, .80, 81); z = pch([(0, .262), (.8, .250)])(np.abs(y)); xb = F.delar['bak'](np.abs(y), 0 * z + .33)
    lagg('plast', U.lapp(np.c_[xb + .015, y, z], [(-.12, -.012), (.0, -.008), (.014, .0), (.014, .012), (.0, .018), (-.05, .02)]))
    y = np.linspace(-.50, .50, 61); b = steg(.50, .31, np.abs(y)); xb = F.delar['bak'](np.abs(y), 0 * y + .36); z0 = .285; h = .012 + .105 * b
    prof = np.stack([np.stack([-.045 + 0 * h, 0 * h - .01], 1), np.stack([-.004 + 0 * h, 0 * h - .006], 1), np.stack([.004 - .0 * h, h * .3], 1), np.stack([-.002 - .004 * b, h * .9], 1), np.stack([-.010 - .004 * b, h], 1), np.stack([-.05 + 0 * h, h + .004], 1)], 1)
    lagg('plast', U.lapp(np.c_[xb + .002, y, 0 * y + z0], prof))
    t = L['c_bak']; lagg('list', U.remsa(F.delar['glasplan'], t, (-.005, 0, .005), .003), True)  # listen mellan bakdörrens rutor
    # rutornas svarta kanter
    g = L['glaskant']; f = g[(g[:, 0] > .10) & (g[:, 0] < 1.055)]; b = g[g[:, 0] < -1.34]
    lagg('frit', U.remsa(F, f, (.0, .024, .048)), True); lagg('frit', U.remsa(F, b, (.0, .02, .04), mot=(-1.8, 0, 1.4)), True); g = g[(g[:, 0] < .16) & (g[:, 0] > -1.40)]; lagg('frit', U.remsa(F, g, (.0, .02, .04), mot=(-.5, 0, 1.6)), True)
    c = L['cowl']; c = c[c[:, 1] > -.01]; lagg('frit', U.remsa(F, c, (-.004, .035, .075)), True)
    for n in ('takskarv_f', 'takskarv_b'):
        t = L[n]; t = t[(t[:, 1] > -.01) & (t[:, 1] < (.60 if n[-1] == 'f' else .52))]; lagg('frit', U.remsa(F, t, (-.05, 0, .055)), True)
    t = L['bakruta']; t = t[t[:, 1] > -.01]; lagg('frit', U.remsa(F, t, (.0, .025, .05), mot=(-1.6, 0, 1.5)), True)
    lagg('plast', U.torkare(F, [(1.098, .56, 1.150, -.06, 1.135, .44), (1.108, -.52, 1.152, -.16, 1.175, -.24)]))
    # skyltar, text, sensorlucka
    for n, q in U.skylt((2.362, 0, .505), 0).items(): lagg(n, q)
    for n, q in U.skylt((-2.428, 0, .515), 2, True).items(): lagg(n, q)
    lagg('blank', U.paskrift(F, 'TESLa', 1.030, .026, .0046, 2.35, .0022, F.skopa))
    a = np.linspace(0, 2 * np.pi, 49)
    for d, m, r in (((1, 0, 0), (2.33, -.465, .545), .031), ((-1, 0, 0), (-2.40, -.40, .43), .030)):  # bogseröglans lock, bara på höger sida
        from paneler import projicera
        k = projicera(F, d, np.array(m) + np.c_[0 * a, np.cos(a) * r, np.sin(a) * r], .005); n = normal(F, k); s = np.sign(d[0])
        if s > 0: lagg('spalt', D.svep(k[:-1] + n[:-1] * .0002, [(-.0009, 0), (.0009, 0), (.0004, .0002), (-.0004, .0002)], n[:-1], stangd=True))
    # kameror
    lins = lambda p, r: D.vrid(D.svarv([(.0004, .0014), (r * .55, .0014), (r * .6, .0006), (r, .0008), (r * 1.12, -.001)], 16), 'x', 0).flytta(p)
    G = F.delar['glas']; lagg('lins', lins((-.405, float(G(-.405, 1.455)) - .001, 1.455), .013), True)
    w = L['vent'].mean(0); lagg('lins', lins(w + [-.01, -.008, .004], .010), True)
    lagg('plast', D.kudde([np.c_[2.335 + 0 * a[:-1] + dx, np.cos(a[:-1]) * r, .392 + np.sin(a[:-1]) * r * .8] for dx, r in ((-.02, .02), (.0, .02), (.008, .014))])); lagg('lins', D.vrid(D.svarv([(.0004, .0014), (.006, .0014), (.010, .0004)], 16), 'z', -90).flytta((2.344, 0, .392)))
    s = U.spegel()
    for m in ('lack', 'plast', 'spegel'): lagg(m, s[m].flytta(SPEGLAR[0]), True)
    # underrede
    for n in ('hjul_f', 'hjul_b'): lagg('mork', U.hjulhus(L[n]), True)
    pl = np.array([(2.16, 0), (2.16, .42), (2.05, .60), (1.88, .64), (1.88, .50), (1.00, .50), (1.00, .82), (-1.02, .82), (-1.02, .50), (-1.89, .50), (-1.89, .70), (-2.10, .62), (-2.25, .30), (-2.25, 0)])
    lagg('mork', D.plugg(np.c_[pl, 0 * pl[:, 0]][::-1] + [0, 0, .195], [0, 0, -1]), True)
    for n, q in U.inredning(F, dict(cowl_x=1.03, cowl_z=1.055, golv=.36, stol_x=-.30, stol_y=.375, stol_z=.60, bak_x=-1.16, bak_z=.64, bredd=.70, hylla_x=-2.0, spegel=(.36, 1.365))).items(): lagg(n, q)
    return o


def hjulen(D):
    return dict(fram=(1.445, .818, .356, .255, D.falg_crossflow, .2413, .1775), bak=(-1.445, .818, .356, .255, D.falg_crossflow, .2413, .1675), ok='ok_gra', dack='vinter')


FOTO = {'yf': 'y_f.jpg', 'yh': 'y_h.jpg', 'yfram': 'y_fram.jpg', 'ybak': 'y_bak.jpg', 'yh2': 'y_h2.jpg'}
FODER = 'takbalk dorr_f dorr_b sida lucka_topp takglas bakruta vindruta ruta_f ruta_b kvartsruta list stolpe_b triangel'


SNOFRITT = dict(lykta=(.012, .05), huv_fram=(.012, .05), lapp=(.010, .045))  # snön slutar så här långt från kurvorna (från, till)


def sno_tjocklek(x, y, z, n):
    t = steg(.50, .82, n[:, 2]) * steg(-2.35, -2.33, x) * steg(2.26, 2.24, x)
    rand = lambda v, a, b, m=.05: steg(a - m, a + m, v) * steg(b + m, b - m, v)
    skrap = rand(x + .10 * np.abs(y), .27, 1.13) * np.maximum(rand(y, .02, .59), .92 * rand(y, -.48, -.12) * steg(.45, .70, x))
    return t * (1 - skrap)
