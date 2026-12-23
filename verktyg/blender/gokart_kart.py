"""Gokarten: ram, kaross, säte, motor, hjul, ratt, skyltar och kaffekoppen. Mått ur KARTMATT i src/spel/gokart/typer.ts."""
import numpy as np
from mjukform import *
from mjukform import _pa

BEN = 'chassi hjul_fv hjul_fh hjul_bv hjul_bh ratt bal huvud ora_v ora_h ogon svans1 svans2 svans3 arm_v under_v hand_v arm_h under_h hand_h luva1 luva2 vast antenn1 antenn2'.split()
B = {n: i for i, n in enumerate(BEN)}
BYT = np.array([B[n[:-1] + {'v': 'h', 'h': 'v'}[n[-1]]] if n[-2:] in ('_v', '_h') else B[n.replace('_fv', '_fx').replace('_fh', '_fv').replace('_fx', '_fh').replace('_bv', '_bx').replace('_bh', '_bv').replace('_bx', '_bh')] for n in BEN])
FARG, FARG2 = 1, 2  # förarens två färger, fylls i när karten sätts ihop


def lin(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255; return tuple(np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4))


G = lambda v: (v,) * 3
S = dict(
    lack=dict(farg=FARG, ra=.24, monster=1), lack2=dict(farg=FARG2, ra=.26, monster=1), ram=dict(farg=FARG2, ra=.3, metall=.25), svart=dict(farg=G(.018), ra=.42, monster=1), matt=dict(farg=G(.012), ra=.75),
    krom=dict(farg=G(.74), ra=.16, metall=1), stal=dict(farg=G(.42), ra=.34, metall=1), alu=dict(farg=G(.58), ra=.42, metall=.9), gjut=dict(farg=G(.30), ra=.55, metall=.7), gummi=dict(farg=G(.022), ra=.82, monster=2), sida=dict(farg=G(.020), ra=.68), falg=dict(farg=G(.62), ra=.28, metall=.85), hal=dict(farg=G(.010), ra=.8),
    skylt=dict(farg=G(.80), ra=.34, monster=1), siffra=dict(farg=G(.010), ra=.4), kylare=dict(farg=G(.30), ra=.5, metall=.8, monster=8), slang=dict(farg=G(.012), ra=.5), koppar=dict(farg=(.55, .22, .07), ra=.35, metall=.9), rod=dict(farg=(.55, .02, .015), ra=.4),
    sate=dict(farg=G(.026), ra=.36), dyna=dict(farg=FARG, ra=.8, monster=4, ton=.75), fram=dict(farg=(.75, .74, .68), ra=.12, lampa=1), bak=dict(farg=(.50, .006, .010), ra=.16, lampa=2), pipa=dict(farg=G(.10), ra=.5, metall=.8, lampa=3), golv=dict(farg=G(.12), ra=.5, metall=.75),
    vit=dict(farg=(.80, .78, .73), ra=.25), kaffe=dict(farg=(.045, .017, .006), ra=.08), bla=dict(farg=(.03, .10, .33), ra=.25))

AXEL_F, AXEL_B, R_F, R_B = -.55, .55, .13, .14
RATT_C, RATT_N, RATT_R = A(0, .50, -.17), A(0, .60, .80), .132  # nav, axel mot föraren
RATT_U = np.cross(RATT_N, A(1, 0, 0))  # uppåt i rattens plan
AVGAS = A(.300, .360, .950)  # mynningen
LAMPOR_F, LAMPOR_B = A(.285, .135, -.868), A(.345, .165, .862)

BAN = {1: [[(-.16, .26), (.06, .5), (.06, -.5)]], 2: [[(-.28, .22), (-.2, .43), (0, .5), (.21, .43), (.28, .22), (.2, .0), (-.28, -.5)], [(-.28, -.5), (.31, -.5)]],
       3: [[(-.27, .5), (.27, .5)], [(.27, .5), (-.03, .1)], [(-.03, .1), (.2, .04), (.3, -.18), (.2, -.42), (-.02, -.5), (-.22, -.44), (-.31, -.27)]], 4: [[(.08, .5), (-.32, -.17)], [(-.32, -.17), (.36, -.17)], [(.15, .14), (.15, -.5)]],
       5: [[(.27, .5), (-.2, .5)], [(-.2, .5), (-.25, .04)], [(-.25, .04), (0, .13), (.23, .03), (.3, -.18), (.2, -.42), (-.03, -.5), (-.3, -.38)]], 6: [[(.2, .5), (-.12, .26), (-.28, -.08), (-.24, -.37), (0, -.5), (.24, -.37), (.28, -.16), (.18, .03), (-.02, .08), (-.24, -.06)]]}


def siffra(n, c, hoger, upp, hojd, f, grov=False):
    """Startnumret som platta band ovanpå ytan f."""
    c, x, y = np.array(c, float), np.array(hoger, float), np.array(upp, float); z = np.cross(x, y); V, T, k, w = [], [], 0, .115
    for p in BAN[n]:
        q = np.array([(a, b, 0) for a, b in p], float); q = kurva(q, (10 if grov else 18) if len(p) > 6 else (7 if grov else 12))[:, :2] if len(p) > 3 else q[:, :2]
        t = np.gradient(q, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); s = np.c_[-t[:, 1], t[:, 0]]
        if len(q) == 3: d0, d1 = q[1] - q[0], q[2] - q[1]; d0 /= np.linalg.norm(d0); d1 /= np.linalg.norm(d1); m = d0 + d1; m /= np.linalg.norm(m); s[1] = np.array([-m[1], m[0]]) / max(.5, m @ d0)
        a, b = q + s * w, q - s * w; m = len(q); i = np.arange(m - 1); V.append(np.r_[a, b]); T.append(np.r_[np.c_[i, m + i, m + i + 1], np.c_[i, m + i + 1, i + 1]] + k); k += 2 * m
        for e, sg in ((0, -1), (-1, 1)):  # runda ändar
            an = np.linspace(0, np.pi, 4 if grov else 6); r = q[e] + w * (np.cos(an)[:, None] * s[e] + np.sin(an)[:, None] * t[e] * sg); j = np.arange(1, len(an) - 1); V.append(r); T.append((np.c_[np.zeros(len(j), int), j + 1, j] if sg > 0 else np.c_[np.zeros(len(j), int), j, j + 1]) + k); k += len(r)
    q, t = np.concatenate(V), np.concatenate(T); v = c + (q[:, :1] * x + q[:, 1:] * y) * hojd
    return _pa(f, v, t, z, S['siffra'], .0062)


def hjul(x, z, r, b, grov):
    """Ett hjul på höger sida (utsidan mot +x), i läge."""
    n = 11 if grov else 18; h = b / 2; c = (x, r, z); rf = r * .56; g, sd, f2 = S['gummi'], S['sida'], S['lack2']; w = np.pi / n
    prof = [(rf, -h * .80, sd), (r * .95, -h * .98, g), (r, -h * .66, g), (r, h * .66, g), (r * .94, h * .98, sd), (r * .82, h * 1.01, f2), (r * .75, h * .98, sd), (rf, h * .80)]
    if grov: prof = [(r * .7, -h * .97, sd), (r * .96, -h * .97, g), (r, h * .6, g), (r * .95, h * .97, sd), (rf, h * .80)]
    l = [svarv(prof, n, g, c, fas=w, vinkel=50)]
    # fälg: skål med fem fingrar
    m = 7 if grov else 13; l.append(svarv([(rf * 1.02, h * .84, S['falg']), (rf * .86, h * .80, S['hal']), (rf * .80, h * .22, S['hal']), (.0, h * .22)] if not grov else [(rf * 1.02, h * .84, S['falg']), (rf * .84, h * .60, S['hal']), (0, h * .40)], m, S['falg'], c, vinkel=30))
    l.append(svarv([(rf * 1.02, -h * .74), (.0, -h * .5)][::-1], m if not grov else 6, S['hal'], c)); l[-1] = l[-1] if (l[-1].n[:, 0].sum() < 0) else vand(l[-1])
    for i in range(5):
        a = i * 2 * np.pi / 5; d = A(0, np.cos(a), np.sin(a)); s = A(0, -np.sin(a), np.cos(a)); p0, p1 = d * rf * .16, d * rf * .88; w0, w1 = .017, .011; y0, y1 = h * .74, h * .66; C = A(*c)
        q = C + np.array([p0 - s * w0 + (y0, 0, 0), p0 + s * w0 + (y0, 0, 0), p1 + s * w1 + (y1, 0, 0), p1 - s * w1 + (y1, 0, 0), (p0 + p1) / 2 + (y0 + .006, 0, 0)])
        T = np.array([(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)] if not grov else [(0, 1, 2), (0, 2, 3)]); fn = np.cross(q[T[0, 1]] - q[T[0, 0]], q[T[0, 2]] - q[T[0, 0]])
        l.append(bit(q, T if fn[0] > 0 else T[:, ::-1], S['falg'], vinkel=60))
    l.append(svarv([(rf * .30, h * .45), (rf * .30, h * .90, S['lack']), (0, h * 1.0)], 6 if grov else 9, S['falg'], c, vinkel=30))
    return summa(l)


def med_ben(b, k): b.ben[:] = 0; b.ben[:, 0] = k; b.vikt[:] = 0; b.vikt[:, 0] = 1; return b


# ---------- kaross ----------
def nos_f():
    """Nosspoilern: bred, svept bakåt i ändarna, med läpp längst ner."""
    def f(P):
        x = np.abs(P[:, 0]); p = P.copy(); p[:, 0] = x; p[:, 2] = P[:, 2] + .815 - .62 * np.maximum(x - .05, 0) ** 2 - .10 * np.clip(P[:, 1] - .05, 0, .3) ; p[:, 1] = P[:, 1] + .035 * steg3(.30, .52, x)
        kr = lada((0, .122, 0), (1.03, .155, .125), .045)(p); la = lada((0, .052, -.028), (.96, .024, .15), .011)(p)
        up = lada((0, .175, .05), (.40, .13, .13), .05, vrid(x=-24))(p)
        return mjmin(mjmin(kr, up, .07), la, .02) * .8
    return f


def steg3(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def pod_f():
    """Sidokåpan på höger sida: lägre och smalare framtill, uppdragen baktill, med insvängd överkant."""
    def f(P):
        z = P[:, 2]; p = P.copy(); k = steg3(.10, -.40, z); y = np.clip((P[:, 1] - .03) / .2, 0, 1); p[:, 1] = P[:, 1] + (.085 * k - .022 * steg3(.05, .36, z)) * y; p[:, 0] = P[:, 0] + .060 * steg3(-.02, -.42, z) ** 1.5
        o = lada((.462, .135, .0), (.235, .205, .76), .068)(p); midja = kapsel((.628, .245, -.5), (.628, .222, .5), .058)(P)
        return mjmax(o, -midja, .05) * .8
    return f


def bakre_f():
    def f(P):
        x = np.abs(P[:, 0]); p = P.copy(); p[:, 0] = x; p[:, 2] = P[:, 2] + .55 * np.maximum(x - .22, 0) ** 2
        return mjmin(lada((0, .150, .800), (1.0, .125, .105), .045)(p), lada((0, .215, .806), (.40, .17, .066), .022)(p), .035) * .85
    return f


PLAT_V = vrid(x=-24)  # frampanelens lutning: överkanten bakåt
PLAT_C = A(0, .345, -.555)


def panel_f():
    def f(P):
        p = (P - PLAT_C) @ PLAT_V; b = 1 + .55 * (-p[:, 1] - .02); q = p.copy(); q[:, 0] = p[:, 0] / b; q[:, 2] = p[:, 2] - 1.4 * p[:, 0] ** 2
        return lada((0, 0, 0), (.255, .36, .040), .018)(q) * .85
    return f


def sate_f():
    def f(P):
        p = P.copy(); lut = .34 * np.clip(P[:, 1] - .16, 0, 1); p[:, 2] = P[:, 2] - lut
        ute = lada((0, .33, .185), (.385, .50, .40), .10)(p); inne = mjmin(lada((0, .42, .150), (.325, .60, .385), .08)(p), lada((0, .36, -.1), (.30, .44, .5), .08)(p), .03)
        kant = plan((0, .50, .2), (0, 1, .75))(P)  # skålen är lägre framtill
        return mjmax(mjmax(ute, kant, .03), -inne, .018) * .85
    return f


def kart(grov=False):
    N = lambda a, b: b if grov else a; l = []; add = lambda *b: l.extend(b)
    # ---- hjul
    for z, r, b, x, fv, fh in ((AXEL_F, R_F, .125, .487, 'hjul_fv', 'hjul_fh'), (AXEL_B, R_B, .195, .495, 'hjul_bv', 'hjul_bh')):
        h = hjul(x, z, r, b, grov); add(med_ben(h.spegla(), B[fv]), med_ben(h, B[fh]))
    # ---- ram
    for s in (-1, 1):
        add(ror([(s * .20, .078, -.73), (s * .235, .075, -.60), (s * .25, .073, -.42), (s * .305, .073, -.18), (s * .31, .073, .15), (s * .31, .075, .74)], .0165, N(6, 4), S['ram'], N(8, 5)))
        add(ror([(s * .27, .10, AXEL_F), (s * .43, R_F, AXEL_F)], .013, N(6, 4), S['stal'], mjuk=False), ror([(s * .25, .105, -.49), (s * .40, .115, -.475)], .007, N(5, 3), S['stal']))
        add(ror([(s * .30, .08, -.27), (s * .52, .085, -.24), (s * .53, .085, .24), (s * .30, .08, .27)], .012, N(6, 3), S['krom'], N(6, 4)))  # bågen under sidokåpan
        add(ror([(s * .285, .08, .30), (s * .215, .25, .36)], .009, N(5, 3), S['stal']))  # sätesstag
        add(ror([(s * .30, .08, .72), (s * .30, .11, .79)], .011, N(5, 3), S['krom']))
    for z, w in ((-.62, .235), (-.02, .31), (.70, .31)): add(ror([(-w, .074, z), (w, .074, z)], .0145, N(6, 4), S['ram']))
    add(ror([(-.42, R_B, AXEL_B), (.42, R_B, AXEL_B)], .018, N(6, 4), S['stal']))
    add(block((0, .058, -.33), (.50, .008, .62), S['golv']))
    # ---- kaross
    f = nos_f(); l.append(kropp(f, (-.54, .03, -.92), (.54, .30, -.58), .0105, N(330, 120), S['lack'], [(lambda P: P[:, 1] - .068, S['svart'])], bort=[lambda P: -(P[:, 2] + .635)], sym=True))
    add(pa_yta(f, [(0, .072, -.90), (0, .13, -.90), (0, .22, -.84), (0, .24, -.72), (0, .24, -.66)], [.115, .115, .15], S['lack2'], n=N(9, 5), hojd=.002, spets=False, mitt=True), dekal(f, (0, .118, -.86), (-1, 0, 0), (0, 1, 0), rundrekt(.27, .044, .022, N(4, 2)), S['svart'], .004, (1,)))
    f = pod_f(); p = kropp(f, (.33, .02, -.40), (.60, .26, .40), .011, N(190, 72), S['lack'], [(lambda P: P[:, 1] - .058, S['svart'])], bort=[lambda P: P[:, 0] - .352])
    p = summa([p, pa_yta(f, [(.56, .070, -.28), (.58, .095, -.14), (.58, .135, .04), (.58, .180, .19), (.56, .225, .33)], [.015, .05, .09], S['lack2'], n=N(9, 5), hojd=.002, spets=False, mitt=True), dekal(f, (.57, .132, .05), (0, 0, -1), (0, 1, 0), rund(.078, N(18, 12)), S['svart'], .003, N((.5, 1), (1,))), dekal(f, (.57, .132, .05), (0, 0, -1), (0, 1, 0), rund(.070, N(18, 12)), S['skylt'], .0045, N((.5, 1), (1,)))]); add(p, p.spegla())
    f = bakre_f(); add(kropp(f, (-.52, .07, .68), (.52, .31, .87), .0105, N(230, 90), S['lack'], sym=True)); add(dekal(f, (0, .222, .84), (1, 0, 0), (0, 1, 0), rundrekt(.25, .108, .03, N(4, 2)), S['skylt'], .003, (.6, 1)))
    for s in (-1, 1): add(pa_yta(f, [(s * .14, .128, .85), (s * .26, .128, .85), (s * .42, .135, .80)], .026, S['lack2'], n=N(6, 3), hojd=.002, spets=False))
    f = panel_f(); add(kropp(f, (-.18, .14, -.68), (.18, .54, -.42), .0095, N(110, 60), S['lack'], sym=True)); add(dekal(f, PLAT_C + PLAT_V @ A(0, .055, 0), (-1, 0, 0), PLAT_V @ A(0, 1, 0), rund(.094, N(18, 12)), S['skylt'], .003, N((.5, 1), (1,))))
    add(pa_yta(f, [PLAT_C + PLAT_V @ A(x, -.105, -.03) for x in (-.10, 0, .10)], .034, S['lack2'], n=4, hojd=.002, spets=False))
    # ---- lampor
    for s in (-1, 1):
        for (x, y, z), st, d, r in ((LAMPOR_F, 'fram', -1, .036), (LAMPOR_B, 'bak', 1, .030)):
            o = svarv([(r * 1.28, -.03), (r * 1.22, .010, S[st]), (r * .80, .021, S[st]), (0, .025)], N(10, 6), S['krom'], (s * x, y, z), (s * d * -.22 if st == 'bak' else s * .28, .02, d), vinkel=48); add(o)
    # ---- säte
    add(kropp(sate_f(), (-.21, .07, -.06), (.21, .64, .56), .0115, N(260, 100), S['sate'], sym=True, bort=[lambda P: P[:, 1] - .082]))
    # ---- motor: vevhus, cylinder med kylflänsar, luftburk, avgasrör
    m = [kropp(ihop(lada((.405, .145, .33), (.155, .15, .20), .03), cylinder((.33, .13, .33), (1, 0, 0), .06, .075, .01), k=.02), (.28, .05, .20), (.50, .24, .45), .011, N(90, 50), S['gjut'])]
    for i in range(N(4, 3)): m.append(block((.40, .232 + i * N(.024, .034), .325), (.128 - .004 * i, .010, .135 - .004 * i), S['alu']))
    m.append(kropp(lada((.40, .335, .325), (.118, .030, .125), .012), (.33, .315, .25), (.47, .355, .40), .009, N(40, 20), S['lack'])); m.append(ror([(.40, .24, .325), (.40, .33, .325)], .046, N(8, 5), S['gjut'], lock=False))
    m.append(ror([(.40, .35, .325), (.40, .378, .325), (.385, .385, .29), (.35, .33, .24), (.34, .22, .235)], .0065, N(4, 3), S['rod'], N(7, 4), lock=False))  # tändkabel
    m.append(svarv([(.050, -.055), (.056, .040), (.045, .052), (0, .055)], N(10, 6), S['svart'], (.415, .275, .165), (.15, .25, -1), vinkel=40)); m.append(ror([(.41, .27, .20), (.405, .235, .26)], .024, N(7, 5), S['slang'], lock=False))
    m.append(ror([(.40, .275, .385), (.402, .285, .44), (.395, .325, .50), (.378, .352, .56), (.365, .357, .62)], [.020, .021, .024, .030, .034], N(7, 5), S['koppar'], N(6, 4), lock=False))
    m.append(svarv([(.030, -.01), (.052, .016), (.054, .195, S['stal']), (.046, .214, S['stal']), (.018, .222)], N(12, 7), S['krom'], (.367, .357, .610), AVGAS - A(.367, .357, .610), vinkel=30)); m.append(ror([AVGAS - A(-.024, 0, .125), AVGAS], .019, N(8, 5), S['pipa'], lock=False)); m.append(vand(ror([AVGAS - A(-.012, 0, .06), AVGAS], .0165, N(8, 5), S['hal'], lock=False)))
    m.append(ror([(.35, .10, .70), (.345, .33, .72)], .008, N(4, 3), S['stal'], lock=False))
    # drev, kedja och bromsskiva
    m.append(svarv([(.0, -.004), (.088, -.004), (.088, .004), (0, .004)], N(14, 9), S['stal'], (.262, R_B, AXEL_B), vinkel=30)); m.append(svarv([(.0, -.004), (.076, -.004), (.076, .004), (0, .004)], N(12, 8), S['stal'], (-.24, R_B, AXEL_B), vinkel=30))
    m.append(ror([(.262, .225, .55), (.29, .155, .335)], .007, N(4, 3), S['matt'], lock=False)); m.append(ror([(.262, .056, .53), (.29, .10, .32)], .007, N(4, 3), S['matt'], lock=False)); add(*m)
    # kylare på andra sidan
    R = vrid(x=12, y=8); add(kropp(lada((-.425, .265, .19), (.042, .235, .215), .008, R), (-.48, .12, .05), (-.37, .41, .33), .0105, N(60, 30), S['svart'], [(lambda P: lada((-.425, .265, .19), (.20, .195, .175), .004, R)(P), S['kylare'])]))
    for y, z in ((.36, .23), (.18, .25)): add(ror([(-.42, y, z), (-.36, y + .01, .40), (-.20, y * .6 + .06, .50), (.15, y * .5 + .08, .50), (.33, .20, .42)], .010, N(4, 3), S['slang'], N(7, 4), lock=False))
    # ---- styrning
    add(ror([(0, .10, -.55), RATT_C - RATT_N * .02], .0115, N(7, 4), S['stal'])); add(ror([(-.10, .08, -.47), (0, .255, -.42), (.10, .08, -.47)], .008, N(4, 3), S['stal'], N(4, 3), lock=False))
    r = []; a = np.linspace(0, 2 * np.pi, N(18, 10) + 1); krans = RATT_C + RATT_R * (np.cos(a)[:, None] * A(1, 0, 0) + np.sin(a)[:, None] * RATT_U * .92); r.append(_ring(krans[:-1], .0145, N(5, 4), S['svart']))
    for v in (180, 0, -90): v = np.radians(v); r.append(ror([RATT_C, RATT_C + (RATT_R - .008) * (np.cos(v) * A(1, 0, 0) + np.sin(v) * RATT_U * .92)], [.013, .009], N(5, 4), S['stal'], lock=False))
    r.append(svarv([(.046, -.006), (.046, .010), (.040, .016, S['lack']), (0, .018)], N(10, 6), S['svart'], RATT_C, RATT_N, vinkel=30)); add(*[med_ben(x, B['ratt']) for x in r])
    # pedaler
    for s in (-1, 1): add(block((s * .15, .155, -.545), (.055, .11, .010), S['krom'], vrid(x=-20)))
    # ---- vimpel på spröt, vänster bakkant
    p0 = A(-.40, .20, .765); bn = lambda P: [(B['antenn1'], 1 - steg3(.55, .95, P[:, 1])), (B['antenn2'], steg3(.55, .95, P[:, 1]))]
    add(ror([p0, p0 + (0, .45, .02), p0 + (0, .95, .06)], [.0065, .005, .0035], N(4, 3), S['svart'], N(5, 3), ben=bn, lock=False))
    q = [p0 + (0, .955, .060), p0 + (0, .80, .046), p0 + (.0, .905, .20), p0 + (.0, .865, .20)]; V = np.array([q[0], q[1], (q[0] + q[2]) / 2 + (.012, 0, 0), (q[1] + q[3]) / 2 + (.012, 0, 0), q[2], q[3]], float); T = np.array([(0, 1, 3), (0, 3, 2), (2, 3, 5), (2, 5, 4)])
    add(bit(V + (.0012, 0, 0), T, S['lack'], bn), bit(V - (.0012, 0, 0), T[:, ::-1], S['lack'], bn))
    return l


def kopp(grov=False):
    """Kaffekoppen som svävar över karten vid fikapaus. Origo i fatets mitt."""
    N = lambda a, b: b if grov else a; c = A(0, .022, 0)
    return summa([svarv([(.075, 0), (.092, .012), (.118, .070, S['vit']), (.122, .092, S['lack']), (.130, .165, S['vit']), (.124, .171), (.116, .160), (.113, .146, S['kaffe']), (0, .146)], N(20, 11), S['lack'], c, (0, 1, 0), vinkel=35),
        ror([c + (.112, .140, 0), c + (.180, .148, 0), c + (.205, .095, 0), c + (.170, .042, 0), c + (.095, .036, 0)], .017, N(6, 4), S['lack'], N(9, 5), lock=False), svarv([(0, -.022), (.09, -.022), (.158, .002), (.155, .010), (.08, -.008), (0, -.008)], N(20, 11), S['vit'], c, (0, 1, 0), vinkel=35)])


def _ring(p, r, sidor, stil):
    """Sluten slang genom punkterna."""
    m = len(p); T = np.roll(p, -1, 0) - np.roll(p, 1, 0); T /= np.linalg.norm(T, axis=1, keepdims=True); U = np.tile(RATT_N, (m, 1)); W = np.cross(T, U); w = np.linspace(0, 2 * np.pi, sidor + 1)[:-1]
    N = U[:, None] * np.cos(w)[None, :, None] + W[:, None] * np.sin(w)[None, :, None]; V = p[:, None] + N * r; i, j = (x.ravel() for x in np.meshgrid(np.arange(m), np.arange(sidor), indexing='ij')); k, i2 = (j + 1) % sidor, (i + 1) % m
    t = np.r_[np.c_[i * sidor + j, i * sidor + k, i2 * sidor + k], np.c_[i * sidor + j, i2 * sidor + k, i2 * sidor + j]]; v, n = V.reshape(-1, 3), N.reshape(-1, 3); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); fel = (fn * n[t].sum(1)).sum(1) < 0; t[fel] = t[fel][:, ::-1]
    return bit(v, t, stil, 0, n=n)


def nummer(n, grov=False):
    p = PLAT_C + PLAT_V @ A(0, .055, 0); pod = pod_f(); l = [siffra(n, p, (-1, 0, 0), PLAT_V @ A(0, 1, 0), .115, panel_f(), grov), siffra(n, (0, .222, .84), (1, 0, 0), (0, 1, 0), .083, bakre_f(), grov)]
    return summa([*l, siffra(n, (.57, .132, .05), (0, 0, -1), (0, 1, 0), .095, pod, grov), siffra(n, (-.57, .132, .05), (0, 0, 1), (0, 1, 0), .095, lambda P: pod(P * A(-1, 1, 1)), grov)])
