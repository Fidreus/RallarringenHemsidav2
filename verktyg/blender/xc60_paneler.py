"""Panelerna och de lösa delarna på Volvo XC60 Recharge. Bara en lätt modell: få och stora paneler, listverk och lyktor läggs ovanpå plåten i stället för att skäras ur den."""
import numpy as np
from scipy.interpolate import RectBivariateSpline

import paneler as pl
from model3_paneler import mitt
from paneler import avstand
from utrustning import ned as rakt
from xc60 import HJULHUS
from yta import Nat, jamna, normal, pch, slata, steg

RULLAR = True  # hjulens hörn märks i TEXCOORD_1.x
SKUGGA, SNORUTA, PLATGROV = 1500, .098, 5.4
G = lambda v: (v,) * 3
# egna namn på småytorna, så att bygg.py inte glesar ut det som redan har få sidor
YTOR = dict(svart=(G(.020), .55, 0, 0, 0), svartblank=((.006, .006, .007), .08, 0, 0, 0), hal=(G(.005), .9, 0, 0, 1), rum=(G(.022), .62, 0, 0, .9), stoltyg=((.045, .044, .044), .55, 0, 0, .88), alu=((.56, .56, .57), .30, .9, 0, 0), falgsilver=((.60, .60, .61), .26, .9, 0, 0), falgsvart=(G(.012), .30, 0, 0, .15),
            falgbana=(G(.02), .5, .5, 0, .7), linsglas=((.085, .09, .10), .10, .6, 0, 0), halvljus=((.085, .09, .10), .10, .6, 1, 0), lyktbotten=((.020, .021, .024), .22, .3, 0, .1), bakljus=((.27, .004, .008), .12, 0, 0, 0), bakmork=((.022, .002, .003), .10, 0, 0, 0), bakvit=((.50, .40, .40), .2, 0, 0, 0), skugglinje=(G(.012), .8, 0, 0, .5), skal=((.17, .17, .175), .5, .4, 0, .3), varsel=((.80, .82, .85), .2, 0, 1, 0))


class Panel(pl.Panel):
    """Som den vanliga, men med hörn längs pressveck i plåten: då syns de fast nätet är glest. veck = punkter på ytan."""
    def __init__(s, *a, veck=(), **k): s.veck = np.array(veck, float).reshape(-1, 3); super().__init__(*a, **k)

    def _inre(s, poly, *v):
        u = super()._inre(poly, *v)
        if not len(s.veck): return u
        a, b, _ = s.ram; q = np.c_[s.veck @ a, s.veck @ b]; q = q[pl.inuti(poly, q)]; rand = np.concatenate([jamna(np.r_[p, p[:1]], .01) for p in poly])
        q = q[pl.cKDTree(rand).query(q)[0] > .010]; return np.r_[u[pl.cKDTree(q).query(u)[0] > .035], q] if len(q) else u


def vecken(F):
    """Pressvecken: det utställda bandet runt hjulhusen och vecket nertill på dörrarna."""
    P = []
    for cx, cz, r, h in HJULHUS:
        for a in (.049, .0675, .087): v = np.radians(np.arange(14, 168, 9.5)); P += [np.c_[cx + (r + a) * np.cos(v), cz + h * (1 + a / r) * np.sin(v)]]
    x = np.arange(.86, -.96, -.13); z = np.interp(-x, [-.9, -.4, .25, .75, .95], [.475, .485, .525, .572, .585]); P += [np.c_[x, z + .004], np.c_[x, z * .5 + .21]]
    q = np.concatenate(P); p, ok = pl.skjut(F, np.c_[q[:, 0], 0 * q[:, 0] + 2, q[:, 1]], np.array([0, -1.0, 0])); return tuple(map(tuple, p[ok].round(4)))


def lappen(F):
    """Läppen under bakrutan: hörn längs krönet och på båda sidor om det."""
    y, z = map(np.ravel, np.meshgrid(np.arange(.065, .64, .095), (1.046, 1.0085, .984))); p, ok = pl.skjut(F, np.c_[0 * y - 4, y, z], np.array([1.0, 0, 0])); return tuple(map(tuple, p[ok].round(4)))


def paneler(F, L):
    pl.GROV = PLATGROV; pl.Panel = Panel; J = []; vk = vecken(F)  # luckornas nät: glesare än Teslorna, bilen har ingen fin nivå

    def p(namn, d, linjer, fro, mat='lack', **k): J.append((namn, mat, d, linjer, fro, {'botten': False, **k}))
    ned = lambda m: (lambda q: 0 * q[:, 0] + m)
    skal = lambda d, linjer, d0, d1, ramp, r0=0: (lambda av: lambda q: d0 + (d1 - d0) * steg(r0, ramp, av(q)))(avstand(d, [L[n] for n in linjer.split()]))
    under = dict(spalt=-.008, kanter=False); M = lambda n, d: mitt(L[n], d)
    vid = lambda n, i: L[n][np.argmin(np.abs(L[n][:, i[0]] - i[1]))]; mellan = lambda a, b, ax, v: (vid(a, (ax, v)) + vid(b, (ax, v))) / 2

    # ----- plåt -----
    sida = dict(ruta=.030, tol=5, veck=vk); fd, bd, ut = (1, .75, .12), (-1, .75, .08), (0, 1, .15)
    p('huv', (.25, 0, 1), 'mitt_topp grill lykta huv_sida cowl', (1.6, .2, 1.08), tol=4.6)
    p('skarm', (.2, .8, .6), 'huv_sida lykta skarm_stot kant_f ranna dorr_fram stolpfot glaskant list cowl', (1.2, .9, .95), **sida)
    p('skarm_ned', ut, 'kant_f ranna dorr_fram dorr_under', (.90, .9, .35), veck=vk)
    p('dorr_f', ut, 'dorr_fram dorr_mitt ranna list', (.3, .9, .7), **sida)
    p('dorr_b', ut, 'dorr_bak dorr_mitt ranna list kant_b', (-.7, .9, .7), **sida)
    p('ned_f', ut, 'dorr_fram dorr_mitt ranna dorr_under', (.3, .9, .35))
    p('ned_b', ut, 'dorr_mitt ranna dorr_under kant_b', (-.7, .9, .35), veck=vk)
    p('sida', (0, .8, .6), 'dorr_bak list kant_b stot_skarv lampa lucka_kort glaskant stolpfot', (-1.6, .9, 1.0), **sida)
    p('tak', (0, 0, 1), 'mitt_topp takskarv_f glaskant takskarv_b', (-.7, .2, 1.6), tol=7.5)
    p('lucka', (-1, .35, .05), 'mitt_bak bakruta lampa lucka_sida lucka_nere', (-2.35, .2, .9), veck=lappen(F))
    p('stot_bak', bd, 'mitt_bak lucka_nere lucka_sida lampa stot_skarv kant_b bak_under', (-2.2, .8, .7), **sida)
    p('stot_fram', fd, 'mitt_fram grill lykta skarm_stot kant_f ranna_f lapp_slut lapp_upp nedre vent', (2.2, .6, .67), **sida)
    p('stot_ned', fd, 'lapp_ner lapp_slut ranna_f kant_f fram_under', mellan('lapp_ner', 'fram_under', 1, .72))
    # ----- svart plast och hål -----
    p('troskel', (0, 1, -.1), 'dorr_under kant_f kant_b troskel_under', (0, .88, .25), 'svart', inset=ned(.010), spalt=0, r=.004)
    p('svart_fram', fd, 'mitt_fram lapp_ner fram_under kant_f golv_f', mellan('lapp_ner', 'golv_f', 1, .2), 'svart', inset=ned(.022), spalt=0, r=.004)
    p('grillhal', fd, 'mitt_fram grill_i', (2.28, .2, .73), 'hal', inset=ned(.045), ruta=.2, tol=12, **under)
    p('nedrehal', fd, 'mitt_fram nedre lapp_upp', (2.28, .2, .43), 'hal', inset=ned(.045), ruta=.2, tol=12, **under)
    p('vent', fd, 'vent', M('vent', fd), 'svart', inset=skal(fd, 'vent', .004, .022, .03), ruta=.1, **under)
    # ----- blankt: grillens ram, läppen, tröskellisten, fenorna i sidointagen -----
    p('grillram', (1, .02, .08), 'mitt_fram grill grill_i', (L['grill'][-20] + L['grill_i'][-20]) / 2, 'krom', inset=ned(-.008), r=.004, spalt=.001)
    p('lapp', fd, 'mitt_fram lapp_upp lapp_ner lapp_slut', mellan('lapp_upp', 'lapp_ner', 1, .3), 'krom', inset=ned(-.004), r=.003, spalt=.001)
    p('sargk', ut, 'sargk', M('sargk', ut), 'krom', inset=ned(-.006), r=.004, spalt=0, ruta=.3)
    p('fena', fd, 'fena', M('fena', fd), 'svartblank', inset=ned(-.004), r=.003, spalt=0, ruta=.1)
    for n in ('fena1', 'fena2'): p(n, fd, n, M(n, fd), 'krom', inset=ned(-.010), r=.004, spalt=0, ruta=.1)
    p('krom_bak', bd, 'mitt_bak krom_upp krom_ner', mellan('krom_upp', 'krom_ner', 1, .3), 'krom', inset=ned(-.004), r=.003, spalt=0)
    # ----- glas -----
    sd, upp = (0, 1, .35), (0, .02, 1)
    p('list', sd, 'list ring', L['list'][30] * .5 + L['ring'][np.argmin(np.linalg.norm(L['ring'] - L['list'][30], axis=1))] * .5, 'krom', inset=ned(-.003), spalt=.002, r=.003)
    p('triangel', sd, 'ring tri', (.62, .84, 1.12), 'svartblank', inset=ned(.003), **under)
    p('ruta_f', sd, 'ring tri b_fram', (.1, .75, 1.3), 'ruta', inset=ned(.006), **under)
    p('stolpe_b', sd, 'ring b_fram b_bak', (-.38, .7, 1.35), 'svartblank', inset=ned(.004), **under)
    p('ruta_b', sd, 'ring b_bak c_fram', (-.75, .7, 1.35), 'bakruta', inset=ned(.006), **under)
    p('stolpe_c', sd, 'ring c_fram c_bak', (-1.07, .7, 1.35), 'svartblank', inset=ned(.004), **under)
    p('kvartsruta', sd, 'ring c_bak', (-1.35, .7, 1.35), 'bakruta', inset=ned(.006), **under)
    p('vindruta', upp, 'mitt_topp cowl glaskant takskarv_f', (.6, .2, 1.3), 'vindruta', tol=8, inset=ned(.002), spalt=.004, kanter=False)
    p('bakruta', (-.8, 0, .6), 'mitt_bak rutatopp lampa bakruta', (-2.12, .2, 1.3), 'bakruta', inset=ned(.002), spalt=.004, kanter=False)
    # ----- framljus: mörkt hus, Tors hammare och linser -----
    ld = (1, .8, .3)
    p('lyktglas', ld, 'lykta', M('lykta', ld), 'lyktglas', inset=ned(.001), spalt=.003, kanter=False)
    p('lykthus', ld, 'lykta', M('lykta', ld), 'lyktbotten', inset=skal(ld, 'lykta', .006, .030, .035, .004), ruta=.06, **under)
    p('drl', ld, 'drl', M('drl', ld), 'varsel', inset=ned(.004), spalt=0, r=.002, djup=.016, ruta=.1)
    for i in range(4): p(f'lins{i}', ld, f'lins{i}', L[f'lins{i}'][:-1].mean(0), 'halvljus' if i < 2 else 'linsglas', inset=ned(.014), ruta=.2, **under)
    # ----- bakljus -----
    a = (-1, .8, .1); bm = vid('lampgrans', (2, 1.28)); q = L['lampa']; q = q[(np.abs(q[:, 2] - bm[2]) < .012) & (q[:, 0] > bm[0])]; bm = (bm + q.mean(0)) / 2
    p('bakljus', a, 'lampa lampgrans', L['lampgrans'][len(L['lampgrans']) // 2] + [-.05, -.05, -.05], 'bakljus', inset=ned(-.003), r=.003, spalt=.003)
    p('bakmork', a, 'lampa lampgrans', bm, 'bakmork', inset=ned(-.003), r=.003, spalt=.003)
    p('bakvit', a, 'lampvit', M('lampvit', a), 'bakvit', inset=ned(-.006), r=.002, spalt=0, ruta=.2)
    p('reflex', bd, 'reflex', M('reflex', bd), 'reflex', inset=ned(-.002), r=.002, spalt=0, ruta=.2)
    for n in 'fb': p('grep_' + n, ut, 'grep_' + n, L['grep_' + n].mean(0), 'skal', inset=ned(-.0010), ruta=.1, **under)
    return J


def spoiler(F):
    """Spoilerns bakkant x(y) och ovansida z(x, y): från taksömmen ut till en tunn kant, på sidorna ner till lyktornas överkant."""
    Y = np.linspace(0, .62, 32); g = np.linspace(-2.05, -1.70, 36); Z = np.array([rakt(F, 0 * Y + x, Y)[:, 2] for x in g]); yta_ = RectBivariateSpline(g, Y, Z, kx=1, ky=1); hud = lambda x, a: yta_.ev(np.clip(x, g[0], g[-1]), np.clip(a, 0, .62))
    kant = lambda y: -1.990 + .028 * (np.abs(y) / .59) ** 2 + .030 * steg(.40, .592, np.abs(y))

    def over(x, y):
        a = np.abs(y); u = steg(.40, .592, a); xt = kant(y); t = np.clip((x + 1.70) / (xt + 1.70), 0, 1); za = hud(-1.70, a); zt = (1.532 - .012 * (a / .59) ** 2) * (1 - u) + (hud(xt, a) + .004) * u
        return np.maximum(za * (1 - t) ** 2 + 2 * t * (1 - t) * (za - .016) + zt * t * t, hud(x, a) + .003)
    return kant, over


def utat(n, c): return n if np.sum((n.v - c) * n.n) > 0 else n.vand()


def tillbehor(F, L, U, D):
    """Lösa delar. Ger lista av (material, nät, spegla till höger sida?)."""
    o = []; lagg = lambda m, n, s=False: o.append((m, n, s)); fr, ba = F.delar['front'], F.delar['bak']
    # grillens lodräta ribbor och järnmärkets snedstreck
    g = L['grill_i']; g = g[g[:, 1] > -.02]; k = np.argmax(g[:, 1]); over, under = g[:k + 1], g[k:]
    ribba = lambda a, b, w, dj: (lambda q, s: D.form(np.stack([q + s * x + np.array([d, 0, 0]) for x, d in ((-w, -dj), (-w * .5, 0), (w * .5, 0), (w, -dj))], 1), 20))(np.stack([a, (a + b) / 2, b]), (lambda t: np.array([0, t[2], -t[1]]) / np.hypot(t[1], t[2]))(b - a))
    fx = lambda y, z: float(fr(abs(y), z)) - .010
    for y in np.arange(-10, 11) * .0418:
        z1, z0 = np.interp(abs(y), over[:, 1], over[:, 2]) + .004, np.interp(abs(y), under[::-1, 1], under[::-1, 2]) - .004
        n = ribba(np.array([fx(y, z0), y, z0]), np.array([fx(y, z1), y, z1]), .0056, .011); lagg('krom', n if n.n[:, 0].sum() > 0 else n.vand())
    a, b = np.array([fx(0, .64) + .014, -.262, .632]), np.array([fx(0, .86) + .014, .262, .862]); n = ribba(a, b, .012, .012); lagg('krom', n if n.n[:, 0].sum() > 0 else n.vand())
    # kromlisterna möts mitt på bilen: panelerna slutar några millimeter från mittplanet
    for u, n, f_, s in ((L['lapp_upp'], L['lapp_ner'], fr, 1), (L['krom_upp'], L['krom_ner'], ba, -1)): z = np.linspace(u[np.argmin(np.abs(u[:, 1])), 2] - .002, n[np.argmin(np.abs(n[:, 1])), 2] + .002, 4); x = np.array([float(f_(0, v)) for v in z]) + s * .0038; q = D.form(np.stack([np.c_[x, 0 * z + y, z] for y in (-.009, .009)], 1), 40); lagg('krom', q if q.n[:, 0].sum() * s > 0 else q.vand())
    # nedre luftintagets lameller
    for z, w in ((.468, .39), (.435, .43), (.400, .47)):
        y = np.linspace(-w, w, 9); x = fr(np.abs(y), 0 * y + z) - .014; lagg('svart', utat(D.form(np.stack([np.c_[x + d, y, 0 * y + z + h] for d, h in ((-.03, .006), (0, .004), (0, -.004), (-.03, -.006))], 1), 40), [2.0, 0, z]))
    # skyltar utan text
    r = lambda w, h, c: np.array([(sy * (w - c) + c * np.cos(v), sz * (h - c) + c * np.sin(v)) for sy, sz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for v in np.radians([a0, a0 + 45, a0 + 90])])
    for s, x0, x1, zc in ((1, fr(0, .47) + .012, fr(0, .58) + .012, .525), (-1, ba(0, .855) - .008, ba(0, .965) - .008, .910)):
        for m, w, h, d in (('svart', .266, .062, 0), ('skylt', .260, .055, .003)): q = r(w, h, .008); v = np.c_[x0 + (x1 - x0) * (q[:, 1] + .055) / .11 + s * d, q[:, 0], zc + q[:, 1]]; lagg(m, D.plugg(v, [s * 1.0, 0, -(x1 - x0) / .11 * s]))
    # takrails, antennfena och spoiler
    x = np.array([.150, .10, .02, -.12, -.35, -.65, -.95, -1.25, -1.50, -1.62, -1.672]); y = pch([(-1.70, .545), (-1.3, .556), (-.8, .565), (-.3, .575), (.05, .600), (.16, .628)])(x)
    z = pch([(.151, 1.520), (.10, 1.548), (.02, 1.580), (-.136, 1.608), (-.427, 1.630), (-.654, 1.633), (-.912, 1.623), (-1.235, 1.603), (-1.557, 1.577), (-1.672, 1.548)])(x); b = rakt(F, x, y); h = np.maximum(z - b[:, 2], .003)
    lagg('alu', utat(D.form(np.stack([b + np.c_[0 * x, 0 * x + dy, h * f - .003] for dy, f in ((-.016, 0), (-.015, .80), (-.007, 1), (.007, .97), (.015, .70), (.017, 0))], 1), 40), b.mean(0) + [0, 0, -.2]), True)
    lagg('lack', utat(D.form(np.array([np.c_[xx + dx * u, u * 0 + w * v, zb + hh * u] for xx, w, hh, dx, zb in ((-1.515, .006, .004, 0, 1.590), (-1.565, .027, .042, -.012, 1.586), (-1.625, .034, .059, -.012, 1.581), (-1.680, .030, .062, -.006, 1.575), (-1.708, .018, .038, -.002, 1.571)) for u, v in [(np.array([-.15, .40, .88, 1, .88, .40, -.15]), np.array([-1, -.88, -.42, 0, .42, .88, 1]))]]), 60), [-1.62, 0, 1.59]))
    # spoilern är tunn och löper ut i lyktornas överkant på sidorna
    y = .59 * np.array([-1, -.94, -.84, -.70, -.45, -.15, .15, .45, .70, .84, .94, 1]); bak_, over_ = spoiler(F); z0 = lambda x: rakt(F, 0 * y + x, y)[:, 2]; xt = bak_(y); u = steg(.40, .592, np.abs(y))
    top = [np.c_[-1.70 + (xt + 1.70) * t, y, over_(-1.70 + (xt + 1.70) * t, y) - .004 * (t in (0, 1))] for t in (0, .35, .68, .93, 1)]; top.append(np.c_[xt + .010, y, np.maximum(top[-1][:, 2] - .013 * (1 - u), z0(xt + .010) + .001)]); und = [top[-1], np.c_[0 * y - 1.945, y, z0(-1.945) + .003], np.c_[0 * y - 1.90, y, z0(-1.90) - .01]]
    n = D.form(np.stack(top, 1), 40); lagg('lack', n if n.n[:, 2].sum() > 0 else n.vand()); n = D.form(np.stack(und, 1), 35); lagg('svartblank', n if n.n[:, 2].sum() < 0 else n.vand())
    # speglar
    for m, n in spegel(D).items(): lagg(m, n, True)
    # dörrhandtag i lack
    e = D.ellips(5, 2.4)
    for x0, x1, z0_, z1 in ((.051, -.201, .982, .992), (-.896, -1.150, 1.016, 1.025)):
        x = x0 + (x1 - x0) * np.array([0, .10, .32, .68, .90, 1]); z = z0_ + (z1 - z0_) * (x - x0) / (x1 - x0); p = np.c_[x, F.delar['sida'](x, z), z] + np.c_[0 * x, [.0, .020, .032, .032, .022, .0], 0 * x]
        lagg('lack', utat(D.form(np.stack([q + np.c_[0 * e[:, 0], e[:, 0] * .009, e[:, 1] * w] for q, w in zip(p, (.012, .016, .013, .013, .016, .012))]), 60, stangd_v=True), p.mean(0) - [0, .001, 0]), True)
    # svarta kanter på rutorna och plåten under torkarna
    def remsa(m, k, w, **a): lagg(m, U.remsa(F, k, w, steg_=.09, **a), True)
    c = L['cowl']; c = c[c[:, 1] > -.01]; remsa('svart', c, (-.006, .030, .062), inset=.0005)
    q = L['glaskant']; q = q[(q[:, 0] > .165) & (q[:, 0] < .88)]; remsa('svartblank', q, (.0, .040), inset=.0005); t = L['takskarv_f']; t = t[t[:, 1] > -.01]; remsa('svartblank', t, (.0, .045), inset=.0005, mot=(.9, 0, 1.2))
    t = L['bakruta']; t = t[t[:, 1] > -.01]; remsa('svartblank', t, (.0, .030), inset=.0005, mot=(-1.9, 0, 1.4))
    for n, w in (('lampband', .009), ('lampband2', .007)): lagg('rott', U.remsa(F, L[n], (-w, w), inset=-.0050, steg_=.07), True)  # det som lyser när bakljusen är tända
    blad = lambda x0, y0, x1, y1, h=.010: (lambda b: utat(D.form(np.stack([b + n * h + np.array(d) for d in ((-.007, 0, 0), (0, 0, .009), (.007, 0, 0))], 1), 40), b.mean(0) - [0, 0, .1]))((b := rakt(F, np.linspace(x0, x1, 5), np.linspace(y0, y1, 5)))) if (n := normal(F, rakt(F, np.linspace(x0, x1, 5), np.linspace(y0, y1, 5)))) is not None else None
    lagg('svart', blad(.895, .62, .900, -.02)); lagg('svart', blad(.895, -.10, .895, -.62)); lagg('svart', blad(-2.200, .06, -2.170, -.36, .014)); lagg('svart', blad(-2.205, .08, -2.200, .04, .022))
    # laddluckan på vänster framskärm och tankluckan på höger bakskärm: bara springan
    for n in ('laddlucka', 'tanklucka'): lagg('skugglinje', U.remsa(F, L[n], (-.0018, .0018), inset=-.0008, mot=L[n].mean(0), steg_=.04))
    lagg('skal', U.remsa(F, L['stot_delning'], (-.0018, .0018), inset=-.0008, steg_=.06), True)
    # underrede, hjulhus, kupé
    for n in 'fb': lagg('hal', hjulhus(L['kant_' + n], D), True)
    # Bottnen måste vara hel ända ut till stötfångarna, annars blir kroppen som kastar skuggan ihålig och sticker upp genom huven
    halv = lambda k: jamna((lambda k: np.r_[[k[0] * [1, 0, 1]], k])((lambda k: k[np.argsort(k[:, 1])])(k[k[:, 1] > .001])), .13); ner = lambda *r: (lambda n: n if n.n[:, 2].sum() < 0 else n.vand())(D.form(np.stack(r, 1), 40))
    k = halv(L['bak_under']); lagg('hal', ner(k + [.006, 0, .004], np.c_[k[:, 0] * .5 - .98, k[:, 1] * .86, k[:, 2] + .02], np.c_[0 * k[:, 0] - 1.90, np.minimum(k[:, 1] * .86, .52), 0 * k[:, 0] + .215]), True)
    k = halv(L['golv_f'][L['golv_f'][:, 0] > 1.88]); lagg('hal', ner(k + [-.022, 0, .003], np.c_[0 * k[:, 0] + 1.90, np.minimum(k[:, 1], .52), 0 * k[:, 0] + .215]), True)
    q = np.array([(1.90, 0), (1.90, .52), (.95, .52), (.93, .84), (-.94, .84), (-.94, .52), (-1.90, .52), (-1.90, 0)]); lagg('hal', D.plugg(np.c_[q, 0 * q[:, :1] + .215], [0, 0, -1]), True)
    for m, n, s in kupe(D): lagg(m, n, s)
    F.paa = lambda p: (lambda x, y, z, h: np.maximum(np.maximum(z - h, h - .025 - z), np.maximum(np.abs(y) - .585, np.maximum(bak_(y) - x, x + 1.70))))(p[:, 0], p[:, 1], p[:, 2], over_(p[:, 0], p[:, 1]))
    return o


def hjulhus(k, D):
    """Mörkt innerhus längs skärmkanten, med få sidor."""
    k = k[k[:, 2] > .25]; k = np.r_[k[:1], jamna(k, .15)[1:-1], k[-1:]]; c = np.array([k[:, 0].mean(), 0, .35]); r = (k - c) * [1, 0, 1]; r /= np.linalg.norm(r, axis=1, keepdims=True)
    a = k - [0, .004, 0]; b = k + r * .020 - [0, .03, 0]; d = b.copy(); d[:, 1] = .52; o = D.form(np.array([a, b, d]), 60); m = (o.v - c) * [1, 0, 1]; o = o if np.sum(m * o.n) < 0 else o.vand(); return o + D.plugg(d, [0, 1, 0])


def spegel(D):
    """Kantig kåpa i lack med rundad framsida, svart underdel och fot, glas bakåt. Mått ur bilderna från sidan och framifrån."""
    k = np.array([(.866, 1.128), (.853, 1.165), (.854, 1.215), (.866, 1.247), (.90, 1.262), (.95, 1.261), (1.00, 1.249), (1.034, 1.227), (1.050, 1.190), (1.048, 1.155), (1.036, 1.132), (.95, 1.122)]); c = np.array([.95, 1.17]); R = []
    for x, f, dz in ((.385, .985, 0), (.40, 1, 0), (.455, 1, -.002), (.505, .96, -.006), (.540, .84, -.010), (.558, .60, -.014), (.564, .02, -.016)): R.append(np.c_[np.full(12, x), c + (k - c) * f + [0, dz]])
    R = np.array(R); m = R[:6].reshape(-1, 3).mean(0); lack = utat(D.form(R, 55, stangd_v=True), m); ram = D.plugg(R[0], [-1, 0, 0]); gl = D.plugg((lambda q: q - [.002, 0, 0])((R[0] - m) * [1, .90, .88] + m), [-1, 0, 0])
    e = D.ellips(8, 4); under = utat(D.form(np.stack([np.c_[.470 + e[:, 0] * a, .945 + e[:, 1] * b, 0 * e[:, 0] + z] for a, b, z in ((.080, .088, 1.142), (.076, .084, 1.112), (.060, .066, 1.106), (.001, .001, 1.105))]), 50, stangd_v=True), [.47, .945, 1.13])
    fot = utat(D.form(np.stack([np.c_[.497 + e[:, 0] * a, y + e[:, 1] * b * .3, z + e[:, 1] * b] for a, b, y, z in ((.050, .040, .870, 1.060), (.049, .038, .895, 1.062), (.046, .022, .918, 1.085), (.044, .014, .935, 1.112))]), 60, stangd_v=True), [.497, .90, 1.075])
    return dict(lack=lack, svart=under + fot, svartblank=ram, spegel=gl)


def kupe(D):
    """Det som anas genom rutorna: golv och sidor, instrumentbräda, ratt, stolar och baksäte."""
    o = []; B = .74; lada = D.lada
    q = np.array([(1.05, -.66), (.80, -B), (-1.70, -B), (-2.10, -.58), (-2.10, .58), (-1.70, B), (.80, B), (1.05, .66)]); v = D.form(np.stack([np.c_[q, 0 * q[:, :1] + z] for z in (.32, 1.05)]), 20, stangd_v=True); o.append(('rum', v if np.sum(v.n[:, :2] * v.v[:, :2]) < 0 else v.vand(), False)); o.append(('rum', D.plugg(np.c_[q, 0 * q[:, :1] + .42], [0, 0, 1]), False))
    y = np.linspace(-B, B, 7); R = [np.c_[.86 + a - .10 * np.abs(y / B) ** 2.4, y, 0 * y + z] for a, z in ((.16, 1.105), (-.10, 1.110), (-.26, 1.080), (-.29, 1.01), (-.20, .80), (-.10, .50))]; d = D.form(np.array(R), 50); o.append(('rum', d if d.n[:, 2].sum() > 0 else d.vand(), False)); o.append(('svartblank', D.vrid(lada((.012, .20, .27), .004, 1), 'y', 10).flytta((.575, 0, 1.02)), False))
    a = np.linspace(0, 2 * np.pi, 14, endpoint=False); w = D.svep(np.c_[0 * a, np.cos(a) * .185, np.sin(a) * .185], D.ellips(4, 2) * .015, (1, 0, 0), stangd=True, vinkel=80) + lada((.03, .34, .06), .008, 1); o.append(('rum', D.vrid(w, 'y', 24).flytta((.42, .37, 1.02)), False)); o.append(('rum', lada((1.1, .24, .30), .03, 1, (.10, 0, .56)), False))
    for s in (1, -1): o.append(('rum', D.form(np.array([[(-1.50, s * .79, 1.08), (-1.50, s * .60, 1.48)], [(-2.16, s * .60, 1.08), (-1.86, s * .50, 1.44)]]), 30), False))  # stolparnas insida, annars syns baklyktorna inifrån
    e = D.ellips(6, 3)
    for s in (1, -1):
        r = [np.array([-.06 - .19 * t, s * .37, .66 + .62 * t]) + e[:, :1] * np.array([0, .25 * w, 0]) + e[:, 1:] * np.array([.055, 0, .02]) for t, w in ((0, .95), (.62, 1), (.88, .50), (1.16, .46))]; dy = [np.c_[0 * e[:, 0] + x, s * .37 + e[:, 0] * .25, .64 + e[:, 1] * .075] for x in (-.02, .46)]; o.append(('stoltyg', D.kudde(r) + D.kudde(dy), False))
    r = [np.array([-1.02 - .26 * t, 0, .66 + .58 * t]) + e[:, :1] * np.array([0, .66, 0]) + e[:, 1:] * np.array([.06, 0, .02]) for t in (0, 1)]; o.append(('stoltyg', D.kudde(r) + lada((.50, 1.3, .16), .03, 1, (-.78, 0, .62)), False))
    for y in (-.36, 0, .36): o.append(('stoltyg', lada((.07, .24, .15), .03, 0, (-1.31, y, 1.30)), False))
    o.append(('rum', D.plugg(np.array([(-1.30, -.70, 1.13), (-1.30, .70, 1.13), (-2.16, .56, 1.13), (-2.16, -.56, 1.13)]), [0, 0, 1]), False)); o.append(('rum', lada((.03, .24, .06), .012, 1, (.33, 0, 1.44)), False)); return o


def hjulen(D):
    """(x, y, däckradie, bredd, fälg, fälgradie, bromsskiva): 255/45 R 20 vinterdäck, 5 mm sammantryckta"""
    return dict(fram=(1.4325, .8265, .358, .255, None, .2630, .175), bak=(-1.4325, .8285, .358, .255, None, .2630, .165), ok='ok_gra')


def hjul(D, R, b, Rf, rs):
    """Tjugotums fälg med fem dubbla ekrar, slipade framsidor och svarta fickor. Navet i origo och yttersidan mot +y."""
    w = b / 2; n = 28; y = w * .90 + .004; ut = lambda o: o if np.sum(o.n[:, 1]) > 0 else o.vand()
    gummi = D.svarv([(Rf + .006, w * .86), (Rf + .016, w * .96), (Rf + (R - Rf) * .5, w * 1.01), (R - .014, w * .94), (R, w * .78), (R, -w * .80), (R - .014, -w * .97)][::-1], n, 38)
    kant = D.svarv([(Rf + .010, y - .006), (Rf + .007, y + .003), (Rf - .002, y + .001), (Rf - .007, y - .010)][::-1], n, 40); bana = D.svarv([(Rf - .005, y - .008), (Rf - .018, y - .055), (Rf - .020, -w * .8)][::-1], 18, 50); bana = bana if np.sum(bana.n[:, [0, 2]] * bana.v[:, [0, 2]]) < 0 else bana.vand()
    skiva = D.svarv([(.0005, y - .060), (.078, y - .060), (.080, y - .076), (rs, y - .076)][::-1], 18, 40); T = [[], []]
    # ekrarnas framsidor i plan (längs ekern, tvärs den) som andel av fälgradien: den ena viker av mot kanten, den andra går rakt ut
    A = [(.17, .012), (.80, .020), (.975, .165), (.945, .315), (.765, .150), (.19, .085)]; B_ = [(.17, -.012), (.19, -.080), (.80, -.112), (.968, -.165), (.985, -.035), (.80, -.020)]; h = lambda r: y - .030 + .026 * steg(.10, .75, r / Rf)
    for k in range(5):
        a = np.pi / 2 + 2 * np.pi * k / 5; ra, tv = np.array([-np.cos(a), 0, np.sin(a)]), np.array([np.sin(a), 0, np.cos(a)])
        for q in (A, B_):
            q = np.array(q) * Rf; p = q[:, :1] * ra + q[:, 1:] * tv; p[:, 1] = h(np.linalg.norm(q, axis=1)); i, j = (0, 1, 2, 3, 4, 5), len(p); t = np.array([(0, 1, 4), (0, 4, 5), (1, 2, 3), (1, 3, 4)] if q is not None and q[0, 1] > 0 else [(0, 1, 2), (0, 2, 5), (5, 2, 3), (5, 3, 4)]); f = Nat(p, 0 * p + [0, 1, 0], t); T[0].append(slata(f.v, f.t, 10))
            c = p.mean(0); T[1].append(D.form(np.stack([p + [0, -.001, 0], c + (p - c) * 1.06 - [0, .034, 0]]), 30, stangd_v=True))
        b2 = a + np.radians(36); ra, tv = np.array([-np.cos(b2), 0, np.sin(b2)]), np.array([np.sin(b2), 0, np.cos(b2)]); q = np.array([(.14, .045), (.96, .035), (.96, -.035), (.14, -.045)]) * Rf; p = q[:, :1] * ra + q[:, 1:] * tv + [0, y - .046, 0]; T[1].append(slata(p, np.array([(0, 1, 2), (0, 2, 3)]), 10))
    rak = lambda l, s=1: (lambda o: Nat(o.v, np.where((o.n[:, 1:2] < 0) & (np.abs(o.n[:, 1:2]) > .9), -o.n, o.n), o.t))(sum(l[1:], l[0]))
    fram = rak(T[0]); f = np.cross(fram.v[fram.t[:, 1]] - fram.v[fram.t[:, 0]], fram.v[fram.t[:, 2]] - fram.v[fram.t[:, 0]])[:, 1] < 0; fram.t[f] = fram.t[f][:, ::-1]; fram.n = np.abs(fram.n) * [0, 1, 0] + fram.n * [1, 0, 1]
    sido = T[1]; svart = Nat()
    for m in sido: c = m.v.mean(0); svart = svart + (m if len(m.t) == 2 else m if np.sum((m.v - c) * m.n) > 0 else m.vand())
    f = np.cross(svart.v[svart.t[:, 1]] - svart.v[svart.t[:, 0]], svart.v[svart.t[:, 2]] - svart.v[svart.t[:, 0]]); s = np.sum(f * svart.n[svart.t[:, 0]], 1) < 0; svart.t[s] = svart.t[s][:, ::-1]
    nav = D.svarv([(.0005, y - .022), (.030, y - .022), (.034, y - .026), (.052, y - .030), (.066, y - .052)][::-1], 15, 30)
    return dict(gummi=ut(gummi), falgsilver=ut(kant) + fram, falgsvart=svart + ut(nav), falgbana=bana, skiva=ut(skiva))


FODER = 'vindruta ruta_f ruta_b kvartsruta bakruta tak'
SPEGLAR = [(-.110, .010, .222)]
SNOFRITT = dict(lykta=(.045, .09), grill=(.040, .08), lampa=(.01, .04))


def sno_tjocklek(x, y, z, n): return steg(.55, .84, n[:, 2]) * steg(-2.30, -2.26, x) * steg(2.20, 2.12, x)


VINDRUTA = (.945, .215, .83, .73, 1.10)  # nederkant och överkant längs bilen, glasets längd, halv bredd, midjans höjd
