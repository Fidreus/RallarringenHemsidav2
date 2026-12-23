"""Panelerna och de lösa delarna på Mini Cooper. Bara en lätt modell: få, stora paneler och smådelar med så få sidor som ögat godtar på fem meters håll."""
import numpy as np
from model3_paneler import mitt
from paneler import avstand
from yta import jamna, normal, slata, steg

TAK = 'lack'  # taket, spoilern och spegelkåporna i bilens kulör, 'blank' ger svart tak
RULLAR = True  # hjulens hörn märks i TEXCOORD_1.x
SKUGGA, SKALBREDD, SNORUTA = 450, .80, .08
G = lambda v: (v,) * 3
UTAN_SKUGGA = 'antenn'.split()  # så smal att skuggkroppen bara får en pigg av den
YTOR = dict(antenn=(G(.02), .5, 0, 0, 0), kantplast=(G(.024), .62, 0, 0, 0), falgsilver=((.40, .41, .42), .34, .75, 0, .1), falgmork=(G(.03), .6, .3, 0, .6), bakljus=((.40, .006, .010), .16, 0, 1, 0), bakmork=((.12, .004, .008), .12, 0, 1, 0), nat=(G(.006), .7, 0, 0, .55), krom2=((.66, .67, .69), .12, 1, 0, 0))


def paneler(F, L):
    J = []

    def p(namn, d, linjer, fro, mat='lack', **k): J.append((namn, mat, d, linjer, fro, {'botten': False, 'tol': 6.5, **k}))
    ned = lambda m: (lambda q: 0 * q[:, 0] + m)
    skal = lambda d, linjer, d0, d1, ramp, r0=0: (lambda av: lambda q: d0 + (d1 - d0) * steg(r0, ramp, av(q)))(avstand(d, [L[n] for n in linjer.split()]))
    under = dict(spalt=-.008, kanter=False); M = lambda n, d: mitt(L[n], d)

    # ----- plåt -----
    p('huv', (.55, .5, .9), 'mitt_topp balte huvskarv kant_f stot_skarv grill_y lykta', (1.4, .3, .9), start=3.4)
    p('skarm', (0, 1, .25), 'huvskarv kant_f troskel dorr_fram balte skopa', (.76, .83, .55))
    p('dorr', (0, 1, .2), 'dorr_fram dorr_bak troskel balte', (.1, .83, .6))
    p('sida', (-.35, .85, .35), 'dorr_bak balte lucksida lampa stotb_skarv kant_b troskel', (-.75, .84, .75))
    fd, bd = (1, .75, .1), (-1, .75, .08)
    p('stot_fram', fd, 'mitt_fram grill_y stot_skarv kant_f svart_upp intag dimma', (1.85, .60, .55), spalt=.002, r=.0012)
    p('stot_bak', bd, 'mitt_bak lucka_nere lampa stotb_skarv kant_b svartb_upp', (-1.8, .3, .5))
    p('lucka', (-1, .3, .15), 'mitt_bak balte lucksida lampa lucka_nere', (-1.74, .2, .75))
    p('tak', (0, .05, 1), 'mitt_topp taklist', (-.3, .2, 1.41), TAK, inset=ned(-.004), djup=.012, tol=8)
    # ----- svart plast: ligger 4 mm utanpå, men möter mittplanet utan springa -----
    vid = lambda q: -.004 * steg(.0, .10, np.abs(q[:, 1]))
    p('kant_f', (0, 1, .1), 'kant_f', M('kant_f', (0, 1, .1)), 'kantplast', inset=ned(-.011), r=.004, spalt=0)
    p('kant_b', (0, 1, .1), 'kant_b', M('kant_b', (0, 1, .1)), 'kantplast', inset=ned(-.011), r=.004, spalt=0)
    p('troskel', (0, 1, 0), 'troskel', (0, .82, .23), 'kantplast', inset=ned(-.009), r=.004, spalt=0)
    p('svart_fram', fd, 'mitt_fram svart_upp inner_f kant_f golv_f', (1.95, .3, .19), 'kantplast', inset=vid, spalt=0)
    p('svart_bak', bd, 'mitt_bak svartb_upp inner_b kant_b golv_b', (-1.78, .2, .30), 'kantplast', inset=vid, spalt=0)
    # ----- glas och svarta stolpar: hela kupén är ett mörkt band under taket -----
    sd = (.0, 1, .4); upp = (.5, .1, .8)
    p('vindruta', upp, 'mitt_topp balte rutkant taklist', (.7, .2, 1.15), 'vindruta', spalt=0, kanter=False)
    p('band', sd, 'rutkant taklist bakkant balte ruta_f ruta_b', (-.55, .68, 1.15), 'blank', spalt=0, kanter=False)
    p('ruta_f', sd, 'ruta_f', (0, .68, 1.15), 'ruta', inset=ned(.004), **under)
    p('ruta_b', sd, 'ruta_b', (-.9, .67, 1.15), 'bakruta', inset=ned(.003), **under)
    p('bakruta', (-.9, .35, .6), 'mitt_bak bakkant taklist balte', (-1.55, .2, 1.15), 'bakruta', spalt=0, kanter=False)
    # ----- grill, luftintag, lyktor: ses rakt framifrån så att halvorna möts i mitten -----
    rf = (1, 0, .05)
    p('grillram', rf, 'grill_y grill_i mitt_fram', L['grill_y'][len(L['grill_y']) // 2] * .5 + L['grill_i'][len(L['grill_i']) // 2] * .5, 'krom2', inset=ned(-.008), r=.004, spalt=.001)
    p('grill', rf, 'grill_i mitt_fram grilldel', (1.95, .2, .62), 'nat', inset=ned(.022), ruta=.2, **under)
    p('grillbalk', rf, 'grill_i mitt_fram grilldel', (1.98, .2, .48), 'blank', inset=skal(rf, 'grill_i grilldel', .008, -.001, .07), **under)
    p('intag', rf, 'intag mitt_fram', (1.98, .2, .31), 'nat', inset=ned(.022), ruta=.2, **under)
    ld = (1, .5, .8)
    p('lyktram', ld, 'lykta lykta_in', L['lykta'][3] * .5 + L['lykta_in'][np.argmin(np.linalg.norm(L['lykta_in'] - L['lykta'][3], axis=1))] * .5, 'krom2', inset=ned(-.006), r=.003, spalt=.001)
    p('lyktglas', ld, 'lykta_in', M('lykta_in', ld), 'lyktglas', tol=12, **under)
    p('lykthus', ld, 'lykta_in', M('lykta_in', ld), 'lykthus', inset=skal(ld, 'lykta_in', .006, .070, .040), tol=14, **under)
    p('dimhus', fd, 'dimma', M('dimma', fd), 'lack', inset=skal(fd, 'dimma', .002, .024, .022), tol=14, **under)
    p('lampram', bd, 'lampa lampa_in', L['lampa'][3] * .5 + L['lampa_in'][np.argmin(np.linalg.norm(L['lampa_in'] - L['lampa'][3], axis=1))] * .5, 'krom2', inset=ned(-.006), r=.003, spalt=.001)
    p('bakljus', bd, 'lampa_in lampkarna backljus', L['lampa_in'][2] * .5 + L['lampkarna'][np.argmin(np.linalg.norm(L['lampkarna'] - L['lampa_in'][2], axis=1))] * .5, 'bakljus', **under)
    p('bakkarna', bd, 'lampkarna', M('lampkarna', bd), 'bakmork', inset=ned(-.003), spalt=0, kanter=False)  # utanpå det ljusa glaset, annars skär de i varandra
    p('backljus', bd, 'backljus', M('backljus', bd), 'ljus', inset=ned(-.003), spalt=0, kanter=False)
    # ----- blinkersgluggen på skärmen -----
    p('skopram', (0, 1, .2), 'skopa skopa_in', (L['skopa'][0] + L['skopa_in'][np.argmin(np.linalg.norm(L['skopa_in'] - L['skopa'][0], axis=1))]) / 2, 'krom2', inset=ned(-.003), spalt=.001, kanter=False)
    p('skopa', (0, 1, .2), 'skopa_in', M('skopa_in', (0, 1, .2)), 'nat', inset=ned(.004), ruta=.2, **under)
    return J


def tillbehor(F, L, U, D):
    """Lösa delar. Ger lista av (material, nät, spegla till höger sida?)."""
    from mini import AXEL
    o = []; lagg = lambda m, n, s=False: o.append((m, n, s)); ut = lambda n, c: n if np.sum((n.v - c) * n.n) > 0 else n.vand()
    # kromlisten runt midjan: tre smala ytor längs hela bilen
    k = L['balte']; k = np.r_[k[:1], jamna(k, .14)[1:-1], k[-1:]]; t = np.gradient(k, axis=0); h = np.c_[-t[:, 1], t[:, 0], 0 * t[:, 0]]; h /= np.linalg.norm(h, axis=1, keepdims=True); h *= np.sign(np.sum(h * k * [1, 1, 0], axis=1, keepdims=True)); h[[0, -1], 1] = 0; u = np.array([0, 0, 1.])
    lagg('krom2', ut(D.form(np.stack([k + h * a + u * b for a, b in ((.002, -.005), (.0085, .000), (.003, .014), (-.012, .016))], 1), 50), k.mean(0)), True)
    # svart plast vid torkarna, längs rutans fot
    q = L['cowl']; q = q[q[:, 1] < .69]; q = np.r_[q[:1], jamna(q, .1)[1:-1], q[-1:]]; r = U.ned(F, q[:, 0] - .055, q[:, 1] * .955); lagg('nat', (lambda n: n if n.n[:, 2].sum() > 0 else n.vand())(D.form(np.stack([q + [-.004, 0, .010], r + [0, 0, .004]], 1), 60)), True)
    lagg('plast', U.torkare(F, [(.880, .50, .952, -.04, .982, .34), (.952, -.10, .868, -.54, .986, -.28)]))
    # grillens tre kromribbor
    fr = F.delar['front']
    for z, w in ((.650, .372), (.617, .432), (.583, .462)):
        y = np.linspace(-w, w, 11); s = np.sqrt(np.clip(1.02 - (y / w) ** 4, .02, 1)); x = fr(np.abs(y), 0 * y + z) - .010; q = np.stack([np.c_[x + dx, y, z + dz * s] for dx, dz in ((-.014, .010), (.004, .003), (.001, -.008), (-.014, -.008))], 1); lagg('krom2', ut(D.form(q, 25), [1.5, 0, z]))
    # strålkastarens reflektor: skål och lins vända framåt, något uppåt
    ld = (1, .5, .8); c = mitt(L['lykta_in'], ld); c = c + [0, 0, .006]; n = normal(F, c[None])[0]; a = n * .55 + np.array([1, .12, .0]) * .45; a /= np.linalg.norm(a)
    lagg('ljus', riktad(D.svarv([(.0005, .004), (.026, .004), (.040, .000), (.074, .022)][::-1], 14, 40), a, c - n * .050), True); lagg('krom2', riktad(D.svarv([(.074, .022), (.080, .026), (.084, .016)][::-1], 16, 40), a, c - n * .050), True)
    c = L['dimma'][:-1].mean(0); n = normal(F, c[None])[0]; c = c - n * F(c[None])[0]; a = n * .5 + np.array([.5, 0, 0]); lagg('ljus', riktad(D.svarv([(.0005, .010), (.030, .008), (.041, .002)][::-1], 10, 50), a, c - n * .014), True); lagg('blank', riktad(D.svarv([(.040, .001), (.047, .008), (.056, .004), (.058, -.02)][::-1], 14, 40), a, c - n * .014), True)
    # bakljusets ring
    c = L['lampkarna'][:-1].mean(0) + [0, 0, .015]; n = normal(F, c[None])[0]; c = c - n * (F(c[None])[0] - .003); lagg('bakljus', riktad(D.svarv([(.036, .001), (.040, .006), (.046, .001)][::-1], 14, 60), n, c), True)
    # skyltar utan text, kromhandtag, dimljus, avgasrör
    for p, lut, bak in (((2.004, 0, .470), 0, False), ((-1.772, 0, .752), 4, True)):
        e = -1 if bak else 1; r = np.array([(e * .0065, y, z) for y, z in ((.258, .053), (-.258, .053), (-.258, -.053), (.258, -.053))])
        for m, q in (('ram', D.lada((.012, .532, .122), .002, 1)), ('skylt', D.plugg(r, [e, 0, 0]))): lagg(m, D.vrid(q, 'y', lut * -e).flytta(p))
    y = np.linspace(-.325, .325, 9); x = F.delar['bak'](np.abs(y), 0 * y + .885); e = np.where(np.abs(y) > .3, .80, 1.)
    lagg('krom2', ut(D.form(np.stack([np.c_[x + dx, y, .885 + dz * e] for dx, dz in ((.01, .036), (-.016, .032), (-.024, .010), (-.018, -.030), (.01, -.034))], 1), 40), [-1.6, 0, .885]))
    r = lambda w, h, c, x, z: np.array([(x, sy * (w - c) + c * np.cos(v), z + sz * (h - c) + c * np.sin(v)) for sy, sz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for v in np.radians(np.linspace(a0, a0 + 90, 3))])
    xb = float(F.delar['bak'](0, .31)) - .004; lagg('krom2', ut(D.form(np.stack([r(.155, .037, .03, xb + .004, .31), r(.152, .034, .03, xb - .008, .31), r(.130, .022, .02, xb - .006, .31)]), 40, stangd_v=True), [-1.6, 0, .31])); lagg('reflex', D.plugg(r(.130, .022, .02, xb - .005, .31), [-1, 0, 0]))
    lagg('krom2', riktad(D.svarv([(.036, -.10), (.040, -.10), (.040, .0), (.034, .001), (.033, -.10)][::-1], 12, 40), [-1, 0, -.05], (-1.805, .43, .300)))
    lagg('mork', riktad(D.svarv([(.0005, -.05), (.034, -.05)][::-1], 10, 40), [-1, 0, -.05], (-1.805, .43, .300)))
    # dörrhandtag, spegel, antenn
    b = np.array([(-.232, .826, .814), (-.262, .846, .816), (-.36, .852, .819), (-.455, .848, .821), (-.488, .828, .822)]); e = D.ellips(6, 2); lagg('krom2', ut(D.form(np.stack([p + np.c_[0 * e[:, 0], e[:, 0] * .007 * w, e[:, 1] * .013 * w] for p, w in zip(b, (.35, .9, 1, .9, .35))]), 60, stangd_v=True), [-.36, .845, .819]), True)
    y = [(-.250, .810), (-.300, .826), (-.36, .833), (-.42, .826), (-.470, .812)]; lagg('nat', ut(D.form(np.array([[(x, float(F.delar['sida'](x, zz)) + .0012, zz) for x, _ in y] for zz in (.834, .804)]), 60), [-.36, .7, .82]), True)  # skuggan i handtagets grop
    for m, n in spegel(D).items(): lagg(m, n, True)
    lagg('antenn', riktad(D.svarv([(.0008, .27), (.0028, .0), (.020, -.002), (.024, -.012)][::-1], 5, 60), [-.16, 0, 1], (-1.17, 0, 1.414)))
    # takets förlängning över bakrutan
    y = np.linspace(0, .50, 9); w = steg(.53, .36, y); q = L['taklist']; q = q[q[:, 0] < -1.25]; x = np.interp(y, q[::-1][:, 1][np.argsort(q[::-1][:, 1])], q[::-1][:, 0][np.argsort(q[::-1][:, 1])]); z = np.interp(y, np.sort(q[:, 1]), q[np.argsort(q[:, 1]), 2])
    from utrustning import ned as rakt
    a = rakt(F, x + .075, y); v = w[:, None] * [0, 0, 1]; R = [a + v * .006 - (1 - v) * [0, 0, .003], np.c_[x + .02, y, (a[:, 2] + z + .030 * w) / 2 + .008 * w], np.c_[x - .035 * w - .006, y, z + .004 + .014 * w], np.c_[x - .040 * w - .007, y, z + .002 + .006 * w], np.c_[x + .012, y, z - .004]]; lagg(TAK, ut(D.form(np.stack(R, 1), 35), [-1.2, 0, 1.2]), True)
    # underrede, kupé
    for n in 'fb': lagg('nat', hjulhus(L['inner_' + n], D), True)
    pl = np.array([(1.92, 0), (1.88, .44), (1.64, .64), (1.60, .50), (.88, .50), (.86, .78), (-.88, .78), (-.88, .50), (-1.60, .50), (-1.60, .62), (-1.74, .40), (-1.77, 0)]); lagg('nat', D.plugg(np.c_[pl, 0 * pl[:, :1] + .19], [0, 0, -1]), True)
    for m, n, s in kupe(F, U, D): lagg(m, n, s)
    return o


def riktad(o, n, p):
    """Vrid en kropp kring Y-axeln så att +Y pekar längs n, och ställ den i p."""
    n = np.asarray(n, float) / np.linalg.norm(n); h = np.array([0, 0, 1.]) if abs(n[2]) < .9 else np.array([1., 0, 0]); a = np.cross(n, h); a /= np.linalg.norm(a); b = np.cross(a, n); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = a, n, b, p
    return o.matris(M)


def hjulhus(k, D):
    """Mörkt innerhus längs den inre skärmkanten, med få sidor."""
    k = k[k[:, 2] > .19]; k = np.r_[k[:1], jamna(k, .16)[1:-1], k[-1:]]; c = np.array([k[:, 0].mean(), 0, .30]); r = (k - c) * [1, 0, 1]; r /= np.linalg.norm(r, axis=1, keepdims=True); a = k + r * .012 + [0, .004, 0]; b = a.copy(); b[:, 1] = .50
    o = D.form(np.array([a, b]), 60); m = (o.v - c) * [1, 0, 1]; o = o if np.sum(m * o.n) < 0 else o.vand(); return o + D.plugg(b, [0, 1, 0])


def spegel(D):
    """Äggformad kåpa i takets färg på en svart fot, spegelglas bakåt."""
    e = D.ellips(10, 2.15); c = np.array([.345, .868, .997]); s = np.array([[0, .100, .001], [0, -.012, .074]]); R = []
    for x, f in ((0, .97), (.030, 1), (.075, .93), (.115, .78), (.148, .52), (.163, .22), (.166, .01)): R.append(c + [x, -.004 * x / .16, -.010 * x / .16] + (e[:, :1] * s[0] + e[:, 1:] * s[1]) * f)
    lack = D.form(np.array(R), 60, stangd_v=True); lack = lack if np.sum((lack.v - c) * lack.n) > 0 else lack.vand(); ram = D.plugg(R[0], [-1, 0, 0]); glas = D.plugg(c + [-.002, 0, 0] + (R[0] - c) * .88, [-1, 0, 0])
    f = D.ellips(8, 2.4); fot = D.form(np.array([p + np.c_[f[:, 0] * a, 0 * f[:, 0], f[:, 1] * b] for p, a, b in (((.455, .800, .872), .072, .022), ((.445, .826, .884), .062, .024), ((.420, .846, .925), .040, .022), ((.405, .858, .955), .030, .020))]), 60, stangd_v=True); m = fot.v.mean(0)
    return dict(inre=ram, **{TAK: lack}, spegel=glas, plast=fot if np.sum((fot.v - m) * fot.n) > 0 else fot.vand())


def kupe(F, U, D):
    """Det som anas genom rutorna: innersidor, instrumentbräda, ratt, stolar och baksäte."""
    o = []; B = .70; lada = D.lada
    pl = np.array([(.92, -.36), (.72, -.64), (-1.05, -.64), (-1.50, -.40), (-1.50, .40), (-1.05, .64), (.72, .64), (.92, .36)]); r = np.stack([np.c_[pl, 0 * pl[:, :1] + z] for z in (.25, .930)]); v = D.form(r, 20, stangd_v=True); v = v if np.sum(v.n[:, :2] * v.v[:, :2]) < 0 else v.vand(); o += [('inre', v + D.plugg(r[0], [0, 0, 1]), False)]
    B = .62; y = np.linspace(-B, B, 7); R = [np.c_[.87 + a - .19 * np.abs(y / B) ** 2.4, y, 0 * y + z] for a, z in ((.09, .925), (-.12, .950), (-.24, .925), (-.26, .86), (-.18, .66), (-.10, .40))]; d = D.form(np.array(R), 50); o += [('inre', d if d.n[:, 2].sum() > 0 else d.vand(), False)]
    n = D.ellips(4, 2) * .014; a = np.linspace(0, 2 * np.pi, 14, endpoint=False); q = np.c_[0 * a, np.cos(a) * .18, np.sin(a) * .18]; w = D.svep(q, n, (1, 0, 0), stangd=True, vinkel=80) + lada((.03, .34, .05), .008, 1); o += [('inre', D.vrid(w, 'y', 24).flytta((.50, .34, .92)), False)]
    e = D.ellips(8, 3.2)
    for s in (1, -1):
        r = [np.array([-.02 - .17 * t * 3.0 * .62, s * .34, .50 + .62 * t]) + e[:, :1] * np.array([0, .24 * w, 0]) + e[:, 1:] * np.array([.055, 0, .02]) for t, w in ((0, .95), (.45, 1), (.78, .82), (.90, .50), (1.18, .46))]; dy = [np.c_[0 * e[:, 0] + x, s * .34 + e[:, 0] * .24, .45 + z + e[:, 1] * .07] for x, z in ((.0, .0), (.25, .01), (.48, .04))]
        o += [('klads', D.kudde(r) + D.kudde(dy), False)]
    r = [np.array([-1.05 - .30 * t, 0, .46 + .52 * t]) + e[:, :1] * np.array([0, .60, 0]) + e[:, 1:] * np.array([.06, 0, .02]) for t in (0, 1)]; o += [('klads', D.kudde(r) + lada((.46, 1.2, .16), .03, 1, (-.82, 0, .45)), False)]
    for y in (-.30, .30): o += [('klads', lada((.07, .24, .16), .03, 1, (-1.36, y, 1.04)), False)]
    o += [('inre', lada((.03, .22, .06), .012, 1, (.44, 0, 1.235)), False)]
    return o


def hjulen(D):
    """(x, y, däckradie, bredd, fälg, fälgradie, bromsskiva): 195/55 R 16"""
    return dict(fram=(1.2475, .7505, .3105, .195, None, .2095, .145), bak=(-1.2475, .7505, .3105, .195, None, .2095, .135), ok='mork')


def hjul(D, R, b, Rf, rs):
    """Lätt hjul i silver med fem breda ekrar, navet i origo och yttersidan mot +y."""
    w = b / 2; n = 24; ut = lambda o: o if np.sum(o.n[:, 1]) > 0 else o.vand()
    gummi = D.svarv([(Rf - .002, w * .84), (Rf + (R - Rf) * .45, w * 1.02), (R - .012, w * .93), (R, w * .74), (R, -w * .78), (R - .014, -w * .97)][::-1], n, 38)
    y = w * .84; kant = D.svarv([(Rf, y - .002), (Rf - .007, y + .003), (Rf - .014, y - .012)][::-1], n, 50); bana = D.svarv([(Rf - .014, y - .010), (Rf - .022, y - .05), (Rf - .022, -w * .8)][::-1], 14, 60); bana = bana if np.sum(bana.n[:, [0, 2]] * bana.v[:, [0, 2]]) < 0 else bana.vand()
    skiva = D.svarv([(.0005, y - .055), (.075, y - .055), (.078, y - .070), (rs, y - .070)][::-1], 14, 40); V, T = [], []
    for k in range(5):  # en eker: åsar längs kanterna, vek mitt, sidor inåt
        a = np.pi / 2 + 2 * np.pi * k / 5; ra = np.array([-np.cos(a), 0, np.sin(a)]); tv = np.array([np.sin(a), 0, np.cos(a)]); m = sum(len(v) for v in V); r = np.array([.045, .10, .155, Rf - .011]); hb = np.array([.030, .030, .038, .054]); yy = y + np.array([-.022, -.010, -.006, -.009])
        q = np.stack([ra * rr + tv * hh * f + np.array([0, h0 + d, 0]) for rr, hh, h0 in zip(r, hb, yy) for f, d in ((-1.04, -.034), (-1, -.004), (-.72, 0), (0, -.004), (.72, 0), (1, -.004), (1.04, -.034))]); V.append(q); T.append(D.galler(q.reshape(4, 7, 3)) + m)
    ek = slata(np.concatenate(V), np.concatenate(T), 28); nav = D.svarv([(.026, y - .010), (.050, y - .016), (.060, y - .034)][::-1], 10, 30); kapsel = D.svarv([(.0005, y - .0065), (.029, y - .010)][::-1], 10, 30)
    return dict(gummi=ut(gummi), falgsilver=ut(kant) + ut(ek) + ut(nav), falgmork=bana, skiva=ut(skiva), blank=ut(kapsel))


FODER = 'tak vindruta ruta_f ruta_b bakruta'
SPEGLAR = []
SNOFRITT = dict(lykta=(.012, .05), stot_skarv=(.10, .20), balte=(.010, .04), taklist=(.012, .045), snokant=(.0, .035))


def sno_tjocklek(x, y, z, n): return np.where((z > .975) & (z < 1.29), 0, steg(.58, .82, n[:, 2]) * steg(-1.50, -1.46, x) * steg(1.86, 1.78, x))  # stolpar och rutor hålls bara


VINDRUTA = (.93, .475, .59, .66, .96)
