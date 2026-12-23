"""Panelerna på Passat laddhybrid (B9): fronten med ljusband och stort nedre luftintag, baken med genomgående lyktrad."""
import numpy as np
import passat_grund as g
import passatgte as M
from passat_grund import BD, FD, FODER, HD, LD, UNDER, YTOR, ned  # noqa: F401
from yta import steg

RULLAR, SNORUTA, SKUGGA = True, .082, 700
BB = (-1, .75, .08)


def paneler(F, L):
    def egna(p, K, skal, M_):
        # ----- fronten -----
        p('stot_fram', FD, 'mitt_fram band_ner lykta skarm_stot hjul_f fram_under grill slits', (2.38, .2, .615))
        p('band', FD, 'mitt_fram huv_fram lykta band_ner', (2.36, .2, .705), 'blank', inset=ned(.005), **UNDER)
        p('grill', FD, 'mitt_fram grill', (2.41, .2, .42), 'galler', inset=skal(FD, 'grill', .014, .040, .035, .003), ruta=.08, tol=12, **UNDER)
        p('slits', FD, 'slits', M_('slits', FD), 'blank', inset=ned(.010), **UNDER)
        p('drl', LD, 'drl', M_('drl', LD), 'ljus', inset=ned(.004), spalt=-.0005, kanter=False)
        for n in ('proj1', 'proj2'): p(n, LD, n, M_(n, LD), 'ljuslist', inset=ned(.012), spalt=-.0005, kanter=False)
        # ----- baken -----
        p('lucka_upp', HD, 'mitt_bak glas_ner lucka_sida band_upp', (-2.4, .2, 1.01))
        p('lucka_ner', HD, 'mitt_bak band_ner_b lucka_sida', (-2.45, .3, .70))
        p('bandbak', HD, 'mitt_bak band_upp lucka_sida band_ner_b', (-2.44, .2, .94), 'blank', inset=ned(.0015), spalt=.003, r=.002)
        p('lampa', BD, 'lampa lucka_sida', L['lampa'].mean(0), 'blank', inset=ned(.0015), spalt=.003, r=.002)
        p('stot_bak', BB, 'mitt_bak lucka_sida lampa stot_skarv hjul_b bak_under bakband', (-2.45, .3, .54))
        p('bakband', BB, 'mitt_bak bakband', (-2.48, .2, .45), 'blank', inset=ned(.007), **UNDER)
        for n in ('rod_ut', 'rod_a', 'rod_b'): p(n, BD, n, M_(n, BD), 'rott', inset=ned(-.0022), spalt=-.0005, kanter=False)
        p('reflex', BB, 'reflex', M_('reflex', BB), 'reflex', inset=ned(.005), spalt=-.0005, kanter=False)
    return g.paneler(F, L, egna)


def tillbehor(F, L, U, D):
    o = g.tillbehor(F, L, U, D, M); krom = [(-.026, -.002), (.002, -.005), (.002, .005), (-.026, .006)]; smal = lambda h, t=.003: [(-.004, -h), (t, -h), (t, h), (-.004, h)]
    for i in range(4): n, s = g.rand(U, F, L[f'lamell{i}'], krom, lyft=-.006); o.append(('krom', n, s))
    for n, m, p in (('ljusrand', 'ljuslist', smal(.003, -.001)), ('ljus1', 'rott', smal(.0045)), ('ljus2', 'rott', smal(.0045)), ('krom1', 'krom', smal(.0045)), ('krom2', 'krom', smal(.0035, -.001)), ('broms', 'reflex', smal(.008))): q, s = g.rand(U, F, L[n], p); o.append((m, q, s))
    return o


def hjul(D, R, b, Rf, rs): return g.hjul(D, R, b, Rf, rs, g.falg_aero, 'falgsvart', .86)


def hjulen(D): return dict(fram=(M.AXEL, .790, .334, .230, None, .2286, .160), bak=(-M.AXEL, .780, .334, .230, None, .2286, .150), ok='ok_gra')


SNOFRITT = dict(lykta=(.03, .09), huv_fram=(.03, .09), vinge=(.05, .12), lucka_sida=(.02, .07), list=(.03, .08))
SPEGLAR = [(-.012, .001, .055)]


def sno_tjocklek(x, y, z, n): return steg(.50, .82, n[:, 2]) * steg(-2.07, -2.05, x) * steg(2.36, 2.35, x)  # bakrutan är för brant för att hålla snö


VINDRUTA = (1.155, .423, .84, .725, .99)  # se model3_paneler.py
