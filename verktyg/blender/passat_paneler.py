"""Panelerna på förra Passat (B8): kromad grill i linje med strålkastarna, kromlister runt om och tvådelade baklyktor."""
import numpy as np
import passat as M
import passat_grund as g
from passat_grund import BD, FD, FODER, HD, LD, UNDER, ned  # noqa: F401
from yta import steg

RULLAR, SNORUTA, SKUGGA = True, .082, 700
YTOR = dict(g.YTOR, lamprod=((.26, .006, .010), .08, 0, 0, 0), lampvit=((.46, .30, .30), .15, 0, 1, 0), skal=((.36, .36, .36), .45, 0, 0, .3), dimma=((.40, .41, .42), .16, .3, 1, 0))
BB = (-1, .75, .08)


def paneler(F, L):
    def egna(p, K, skal, M_):
        # ----- fronten -----
        p('stot_fram', FD, 'mitt_fram grill_ut lykta skarm_stot hjul_f fram_under intag slot', (2.27, .2, .545), tol=9, langs=.13)
        p('grill', FD, 'mitt_fram huv_fram lykta grill_ut', (2.22, .2, .64), 'galler', inset=ned(.016), **UNDER)
        p('intag', FD, 'mitt_fram intag', (2.26, .2, .37), 'galler', inset=ned(.015), tol=14, **UNDER)
        p('slot', FD, 'mitt_fram slot', (2.25, .2, .30), 'galler', inset=ned(.010), **UNDER)
        p('dimljus', FD, 'dimljus', M_('dimljus', FD), 'dimma', inset=ned(.004), spalt=-.0005, kanter=False)
        p('drl', LD, 'drl', M_('drl', LD), 'ljus', inset=ned(.004), spalt=-.0005, kanter=False)
        for n in ('proj1', 'proj2'): p(n, LD, n, M_(n, LD), 'ljuslist', inset=ned(.012), spalt=-.0005, kanter=False)
        # ----- baken: lyktorna delas av luckans skarv -----
        p('lucka_bak', HD, 'mitt_bak glas_ner lucka_sida lampa_in veck skopa', (-2.45, .15, .95), tol=6, fria=K('veck skopa'))
        p('skopa', HD, 'mitt_bak veck skopa', (-2.44, .15, .70), inset=skal(HD, 'skopa', .001, .013, .035), fria=K('veck skopa'), spalt=-.001, kanter=False)
        p('lampa', BD, 'lampa lucka_sida', L['lampa'].mean(0), 'lamprod', inset=ned(.001), spalt=.004, r=.002)
        p('lampa_in', BD, 'lampa_in lucka_sida', L['lampa_in'].mean(0), 'lamprod', inset=ned(.001), spalt=.004, r=.002)
        p('stot_bak', BB, 'mitt_bak lucka_sida stot_skarv hjul_b bak_under', (-2.49, .2, .55))
        p('reflex', BB, 'reflex', M_('reflex', BB), 'reflex', inset=ned(-.001), spalt=-.0005, kanter=False)
    return g.paneler(F, L, egna)


def tillbehor(F, L, U, D):
    o = g.tillbehor(F, L, U, D, M); smal = lambda h, t=.003: [(-.004, -h), (t, -h), (t, h), (-.004, h)]; ribba = [(-.022, -.003), (-.004, -.006), (-.004, .006), (-.022, .007)]
    for n, m, p in (*[(f'ribba{i}', 'krom', ribba) for i in range(3)], ('krom_topp', 'krom', smal(.013)), ('krom_lykta', 'krom', smal(.006, .001)), ('krom_intag', 'krom', smal(.004, -.004)), ('krom_fram', 'krom', smal(.009, .005)), ('krom_sida', 'krom', smal(.011, .005)), ('krom_bak', 'krom', smal(.008, .005)),
                    ('veck', 'blank', smal(.002, .001)), ('rl1', 'rott', smal(.005, .001)), ('rl2', 'rott', smal(.005, .001)), ('rl3', 'lampvit', smal(.005, .001)), ('rl4', 'lampvit', smal(.005, .001)), ('broms', 'reflex', smal(.010))):
        q, s = g.rand(U, F, L[n], p); o.append((m, q, s))
    return o


def hjul(D, R, b, Rf, rs): return g.hjul(D, R, b, Rf, rs, g.falg_par, 'silver_in')


def hjulen(D): return dict(fram=(M.AXEL, .785, .334, .230, None, .2286, .160), bak=(-M.AXEL, .775, .334, .230, None, .2286, .150), ok='ok_gra')


SNOFRITT = dict(lykta=(.02, .07), huv_fram=(.02, .07), vinge=(.04, .10), lucka_sida=(.02, .07), list=(.03, .08))
SPEGLAR = [(.050, .000, .017)]


def sno_tjocklek(x, y, z, n): return steg(.50, .82, n[:, 2]) * steg(-2.09, -2.07, x) * steg(2.18, 2.14, x)  # bakrutan är för brant för att hålla snö


VINDRUTA = (1.105, .455, .76, .715, .96)  # se model3_paneler.py
