"""Det som sitter på och i karossen: speglar, torkare, skyltar, läppar, vinge, underrede, inredning och snö."""
import numpy as np
from scipy.spatial import cKDTree
from delar import ellips, form, galler, kudde, lada, plugg, svarv, svep, vrid
from yta import Nat, jamna, mjuk, normal, pch, skjut, slata, steg

SY = np.array([1, -1, 1])


def ned(F, x, y, z0=3.0):
    """Punkter på ytan rakt under (x, y)."""
    p, _ = skjut(F, np.c_[x, y, 0 * np.asarray(x) + z0], np.array([0, 0, -1.])); return p


def remsa(F, k, m, inset=.005, mot=(0, 0, 1.2), steg_=.03):
    """Band på insidan av ytan längs kurvan k. m = avstånd från kurvan, positivt åt 'mot'."""
    k = jamna(k, steg_); t = np.gradient(k, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); n = normal(F, k); b = np.cross(t, n)
    b *= np.sign(np.sum(b * (np.asarray(mot) - k)))
    R = []
    for a in m:
        p = k + b * a
        for _ in range(4): p = p - normal(F, p) * (F(p) + inset)[:, None]
        R.append(p)
    R = np.stack(R, 1); o = Nat(R.reshape(-1, 3), normal(F, R.reshape(-1, 3)), galler(R))
    f = np.cross(o.v[o.t[:, 1]] - o.v[o.t[:, 0]], o.v[o.t[:, 2]] - o.v[o.t[:, 0]])
    if np.sum(f * o.n[o.t[:, 0]]) < 0: o.t = o.t[:, ::-1]
    return o


# ---------- spegel ----------
def spegel(x=0., y=0., z=0.):
    """Vänster ytterspegel: kåpa i lack, svart fot, glas."""
    Y = np.array([.846, .851, .862, .882, .91, .95, .985, 1.012, 1.030, 1.041, 1.0455]); f = lambda *p: pch(p)(Y)
    zt = f((.846, .972), (.851, 1.000), (.862, 1.027), (.882, 1.044), (.91, 1.050), (.95, 1.047), (.985, 1.039), (1.012, 1.025), (1.030, 1.006), (1.041, .985), (1.0455, .966))
    xf = f((.846, .690), (.862, .706), (.90, .709), (.95, .704), (1.0, .682), (1.03, .652), (1.0455, .610)); xb = f((.846, .540), (.862, .524), (.90, .515), (1.0, .507), (1.03, .512), (1.0455, .545)); zb = .944
    R = []
    for yy, a, b, t in zip(Y, xf, xb, zt):
        h = t - zb; w = a - b
        q = mjuk([(b, zb), (b + .004, zb + h * .5), (b + .012, zb + h * .82), (b + min(.034, w * .3), t - h * .02), (b + w * .46, t), (b + w * .68, zb + h * .86), (b + w * .87, zb + h * .50), (a - .002, zb + h * .12), (a - .006, zb)], (), 3)
        R.append(np.c_[q[:, 0], 0 * q[:, 0] + yy, q[:, 1]])
    kapa = form(np.array(R), 50, stangd_v=True); c = kapa.v.mean(0); kapa = kapa if np.sum((kapa.v - c) * kapa.n) > 0 else kapa.vand()
    kapa = kapa + plugg(R[0], [0, -1, 0]) + plugg(R[-1], [0, 1, 0])
    # glas och ram på baksidan
    i = slice(1, -1); br = lambda m: np.array([[b - .0015 - m[2], yy + (.955 - yy) * m[0], zb + m[1] + (t - zb) * u] for yy, b, t in zip(Y[i], xb[i], zt[i]) for u in (.06, .86 - m[0])]).reshape(-1, 2, 3)
    def platta(m):
        r = br(m); q = np.r_[r[:, 0], r[::-1, 1]]; q[:, 0] = q[:, 0].min() - .001 + (q[:, 2] - zb) * .02
        return plugg(q, [-1, 0, .02])
    ram, glas = platta((.0, .0, .0)), platta((.09, .006, .0015))
    # fot
    pl = np.c_[np.r_[xf, xb[::-1]], np.r_[Y, Y[::-1]]]; c = np.array([.605, .945]); r = []
    for k, zz in ((.985, zb + .001), (.985, zb - .004), (.93, zb - .016), (.80, zb - .027), (.5, zb - .031), (.02, zb - .032)): r.append(np.c_[c + (pl - c) * k, np.full(len(pl), zz)])
    fot = form(np.array(r), 50, stangd_v=True); fot = fot if np.sum((fot.v - fot.v.mean(0)) * fot.n) > 0 else fot.vand()
    e = ellips(14, 3); arm = []
    for yy, xx, a, zz, h in ((.905, .635, .058, .930, .013), (.87, .66, .062, .926, .015), (.83, .70, .072, .918, .018), (.795, .735, .090, .908, .020), (.765, .745, .10, .902, .020)): arm.append(np.c_[xx + e[:, 0] * a, 0 * e[:, 0] + yy, zz + e[:, 1] * h])
    d = (x, y, z)
    return dict(lack=kapa.flytta(d), plast=(fot + kudde(arm) + ram).flytta(d), spegel=glas.flytta(d), topp=(np.array([.6, .95, 1.045]) + d))


# ---------- torkare, emblem, skyltar, bokstäver ----------
def torkare(F, blad):
    """blad = [(x0, y0, x1, y1, fäste_x, fäste_y)] i plan."""
    o = Nat()
    for x0, y0, x1, y1, fx, fy in blad:
        t = np.linspace(0, 1, 16); y = y0 + (y1 - y0) * t; x = x0 + (x1 - x0) * t; b = ned(F, x, y); n = normal(F, b)
        o = o + svep(b + n * .011, [(-.0045, 0), (.0045, 0), (.003, .009), (-.003, .009)], n) + svep(b + n * .004, [(-.001, -.004), (.001, -.004), (.0025, .008), (-.0025, .008)], n, lock=False)
        m = np.array([x0 + (x1 - x0) * .45, y0 + (y1 - y0) * .45]); q = np.array([[fx, fy]]) + (m - [fx, fy]) * np.linspace(0, 1, 9)[:, None]; b = ned(F, q[:, 0], q[:, 1]); n = normal(F, b)
        o = o + svep(b + n * np.interp(np.linspace(0, 1, 9), [0, .3, 1], [.012, .026, .021])[:, None], [(-.009, 0), (.009, 0), (.006, .008), (-.006, .008)], n, skala=lambda s: 1 - .45 * s)
    return o


BOK = dict(R=[[(0, 0), (0, 1), (.42, 1), (.58, .88), (.58, .64), (.42, .5), (0, .5)], [(.3, .5), (.6, 0)]], A=[[(0, 0), (.3, 1), (.6, 0)], [(.1, .3), (.5, .3)]], L=[[(0, 1), (0, 0), (.52, 0)]],
           T=[[(0, 1), (.7, 1)], [(.35, .84), (.35, 0)]], E=[[(0, 1), (.62, 1)], [(0, .5), (.62, .5)], [(0, 0), (.62, 0)]], S=[[(.62, 1), (0, 1), (0, .5), (.62, .5), (.62, 0), (0, 0)]], a=[[(0, 1), (.64, 1)], [(0, 0), (0, .62), (.64, .62), (.64, 0)]])


def text(s, hojd, tjock, mellan=.28, djup=.0008):
    """Enkel streckad text i yz-planet (utåt +x, läses framifrån: växande bokstäver åt -... höger = +y). Centrerad."""
    o, x = Nat(), 0
    for ch in s:
        if ch == ' ': x += .5; continue
        w = 0
        for l in BOK[ch]:
            q = np.array(l, float) * hojd; q[:, 0] += x * hojd; w = max(w, max(a for a, _ in l)); t = np.diff(q, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); n = np.c_[-t[:, 1], t[:, 0]]
            m = np.r_[n[:1], (n[:-1] + n[1:]) / (1 + np.sum(n[:-1] * n[1:], 1))[:, None], n[-1:]]
            a, b = q + m * tjock / 2, q - m * tjock / 2; v = np.concatenate([np.c_[0 * a[:, 0] + djup, a], np.c_[0 * a[:, 0] + djup, b]]); k = len(q); i = np.arange(k - 1)
            o = o + Nat(v, np.tile([1., 0, 0], (2 * k, 1)), np.r_[np.c_[i, i + k, i + k + 1], np.c_[i, i + k + 1, i + 1]])
        x += w + mellan
    o.v[:, 1] -= (x - mellan) * hojd / 2; o.v[:, 2] -= hojd / 2
    return o


def paskrift(F, txt, z, hojd=.024, tjock=.0043, mellan=1.75, lyft=.0016, djup=None):
    """Bokstäver på baken, lagda mot ytan bakifrån. djup(p) = hur långt innanför F ytan ligger."""
    t = text(txt, hojd, tjock, mellan, 0); q = np.c_[0 * t.v[:, 0] - 3, -t.v[:, 1], t.v[:, 2] + z]; p, _ = skjut(F if djup is None else lambda x: F(x) + djup(x), q, np.array([1., 0, 0]))
    t.v = p - [lyft, 0, 0]; t.n = np.tile([-1., 0, .1], (len(q), 1)); return t


def skylt(p, lut=0., bak=False, txt='RALLAR'):
    """Skylt 520 x 110 mm med ram. p = mittpunkt, lut = bakåtlutning i grader, bak = vänd bakåt."""
    r = lambda w, h, c: np.array([(sx * (w / 2 - c) + c * np.cos(a), sz * (h / 2 - c) + c * np.sin(a)) for sx, sz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for a in np.radians(np.linspace(a0, a0 + 90, 4))])
    k = lambda q, x: np.c_[np.full(len(q), x), q]
    a, b = r(.532, .124, .010), r(.520, .110, .008)
    ram = form(np.array([k(a, -.016), k(a, .001), k(a * .994, .0025), k(b, .0025), k(b, .0005)]), 40, stangd_v=True); ram = ram if np.sum((ram.v - [-.01, 0, 0]) * ram.n) > 0 else ram.vand()
    vit = plugg(k(b, .001), [1, 0, 0]); eu = plugg(k(np.array([(-.256, -.050), (-.214, -.050), (-.214, .050), (-.256, .050)]), .0014), [1, 0, 0]); tx = text(txt, .074, .0095, .30).flytta((.0016, .021, 0))
    ut = {}
    for n, o in dict(ram=ram, skylt=vit, eu=eu, text=tx).items():
        o = vrid(o, 'y', -lut); o = vrid(o, 'z', 180) if bak else o; ut[n] = o.flytta(p)
    return ut


def emblem(p, n, s=.052):
    """Litet enkelt märke: svagt böjd balk och en kil. p = mittpunkt, n = normal; uppåt i märket är bakåt längs huven."""
    n = np.asarray(n, float); n /= np.linalg.norm(n); u = np.array([-1., 0, 0]) if abs(n[0]) < .8 else np.array([0, 0, 1.]); u = u - n * (u @ n); u /= np.linalg.norm(u); h = np.cross(u, n)
    y = np.linspace(-.5, .5, 11); b1 = np.r_[np.c_[y, .5 - .22 * y ** 2 * 1.2], np.c_[y[::-1] * .94, .40 - .22 * y[::-1] ** 2 * 1.2]]; y = np.linspace(-.40, .40, 9)
    b2 = np.r_[np.c_[y, .345 - .22 * y ** 2 * 1.2], [(.33, .22), (.13, .245), (.0, -.5), (-.13, .245), (-.33, .22)]]; o = Nat()
    for q in (b1, b2):
        a = p + (q[:, :1] * h + q[:, 1:] * u) * s; m = len(a); w = form(np.stack([a - n * .002, a + n * .0016]), 30, stangd_v=True); w = w if np.sum((w.v - w.v.mean(0)) * w.n) > 0 else w.vand(); o = o + plugg(a + n * .0016, n) + w
    return o


# ---------- läppar, vinge, underrede ----------
def lapp(bana, prof, vinkel=30):
    """Svep där profilen anges som (utåt, upp) och banan ligger i plan."""
    b = np.asarray(bana, float); t = np.gradient(b, axis=0); t[:, 2] = 0; t /= np.linalg.norm(t, axis=1, keepdims=True); u = np.c_[t[:, 1], -t[:, 0], 0 * t[:, 0]]
    if np.sum(u * (b - [0, 0, 0])) < 0: u = -u
    p = np.asarray(prof, float); p = np.broadcast_to(p, (len(b), *p.shape[-2:]))
    R = b[:, None] + u[:, None] * p[:, :, :1] + np.array([0, 0, 1.]) * p[:, :, 1:]
    o = form(R, vinkel, stangd_v=True); c = R.mean(1)
    k = np.argmin(np.linalg.norm(o.v[:, None] - c[None], axis=2), 1); o = o if np.sum((o.v - c[k]) * o.n) > 0 else o.vand()
    return o + plugg(R[0], -t[0]) + plugg(R[-1], t[-1])


def vinge(F, L, slut=.665, hojd=.017, langd=.075, ut=.010):
    """Tunn läpp i kolfiber längs bakluckans kant, spetsig i ändarna."""
    k = L['lapp']; k = k[k[:, 1] <= slut]; k = jamna(np.r_[(k * SY)[::-1][:-1], k], .032); t = np.gradient(k, axis=0); t[:, 2] = 0; t /= np.linalg.norm(t, axis=1, keepdims=True); o = np.c_[-t[:, 1], t[:, 0], 0 * t[:, 0]]; o *= np.sign(-o[:, :1])
    s = np.sin(np.clip((slut + .012 - np.abs(k[:, 1])) / .30, 0, 1) * np.pi / 2)[:, None]; R = []
    for a, h in ((-1, .02), (-.75, .10), (-.5, .27), (-.25, .54), (-.06, .82)):
        q = k + o * a * langd * (.12 + .88 * s); b = ned(F, q[:, 0], q[:, 1]); b[:, 2] = np.minimum(b[:, 2], k[:, 2] + .03); R.append(b + [0, 0, .0008] + np.array([0, 0, hojd]) * h * s)
    for a, h in ((.6, 1.0), (1, .97), (1, .86), (.3, .66), (-.3, .1), (-.4, -.12)): R.append(k + o * a * ut * s + np.array([0, 0, hojd]) * h * s)
    R = np.stack(R, 1); g = form(R, 32, stangd_v=True); c = R.mean(1); i = np.argmin(np.linalg.norm(g.v[:, None] - c[None], axis=2), 1)
    return g if np.sum((g.v - c[i]) * g.n) > 0 else g.vand()


def hjulhus(k, y1=.50, ut=.004):
    """Mörkt innerhus längs hjulhuskanten k."""
    c = np.array([k[:, 0].mean(), 0, .30]); r = k - c; r[:, 1] = 0; r /= np.linalg.norm(r, axis=1, keepdims=True); a = k + r * ut; a[:, 1] -= .010; R = [a, a + r * .02 - [0, .05, 0]]
    b = a + r * .02; b[:, 1] = y1; R.append(b); o = form(np.array(R), 60); m = o.v - c; m[:, 1] = 0
    o = o if np.sum(m * o.n) < 0 else o.vand()
    return o + plugg(b, [0, 1, 0])


# ---------- inredning ----------
def stol(x, y, z, rygg=.62, bredd=.50, lut=17):
    """Framstol med hel rygg och inbyggt nackstöd. x = sitsens bakkant."""
    e = ellips(16, 3.2); s = []
    for t, w, h, u in ((0, .78, .060, -.005), (.10, .92, .080, .0), (.45, 1, .080, .0), (.80, 1, .080, .018), (.97, .90, .060, .028)): s.append(np.c_[np.full(16, x + .04 + t * .50), y + e[:, 0] * bredd / 2 * w, z - .02 + u + e[:, 1] * h])
    r = []
    for t, w, h in ((0, .86, .070), (.10, .98, .080), (.35, 1.0, .080), (.62, .97, .072), (.80, .74, .060), (.87, .50, .052), (.93, .47, .055), (1.06, .46, .052), (1.13, .40, .040)):
        a = np.radians(lut); d = np.array([-np.sin(a), 0, np.cos(a)]); f = np.array([np.cos(a), 0, np.sin(a)]); m = np.array([x + .06, y, z + .02]) + d * t * rygg + f * (.02 * np.sin(min(t, .8) * 4)); r.append(m + e[:, :1] * np.array([0, bredd / 2 * w, 0]) + e[:, 1:] * f * h)
    dyna = kudde(s) + kudde(r)
    for sg in (-1, 1):  # sidostöd
        q = [(m0 + np.array([.0, sg * bredd * .43, 0])) for m0 in ([x + .12, y, z + .045], [x + .30, y, z + .055], [x + .48, y, z + .050])]; dyna = dyna + kudde([c + np.c_[0 * e[:, 0], e[:, 0] * .035, e[:, 1] * .035] for c in q])
    return dyna


def ratt(p, r=.183, lut=24):
    a = np.linspace(0, 2 * np.pi, 40, endpoint=False); e = 2.35; c, s = np.cos(a), np.sin(a); q = np.c_[0 * a, np.sign(c) * np.abs(c) ** (2 / e) * r, np.sign(s) * np.abs(s) ** (2 / e) * r * .93]
    n = ellips(8, 2) * .0145; o = svep(q, n, (1, 0, 0), stangd=True, vinkel=80); o = o + lada((.035, .13, .10), .025, 3, (.015, 0, -.004)) + lada((.018, .33, .030), .008, 2, (.008, 0, .004)) + lada((.018, .034, .15), .008, 2, (.008, 0, -.09)) + lada((.20, .07, .07), .02, 2, (.11, 0, -.01))
    return vrid(o, 'y', lut).flytta(p)


def inredning(F, m):
    """m = mått: cowl_x, cowl_z, golv, stol_x, stol_y, stol_z, bak_x, bak_z, bredd, ratt."""
    ut = {}; B = m['bredd']; i, t = Nat(), Nat()
    # instrumentbräda: svept ovansida med mjuk framkant och ljus list
    y = np.linspace(-1, 1, 25); R = []
    for u, z in ((.13, -.02), (.0, .0), (-.14, -.008), (-.26, -.022), (-.315, -.040), (-.325, -.062), (-.30, -.082), (-.25, -.10), (-.24, -.28), (-.20, -.52)): R.append(np.c_[m['cowl_x'] + u - .16 * np.abs(y) ** 2.4 * (.5 if u < -.2 else 1), y * B, np.full(25, m['cowl_z'] + z)])
    d = form(np.array(R), 50); i = i + (d if np.sum(d.n[:, 2]) > 0 else d.vand())
    q = np.c_[m['cowl_x'] - .318 - .08 * np.abs(y) ** 2.4, y * B, np.full(25, m['cowl_z'] - .064)]; ut['list_inne'] = svep(q, [(-.006, -.006), (.006, -.006), (.006, .006), (-.006, .006)], (0, 0, 1))
    # skärm
    ut['skarm'] = vrid(lada((.006, .345, .215), .003, 1), 'y', 8).flytta((m['cowl_x'] - .375, 0, m['cowl_z'] + .055)); i = i + vrid(lada((.012, .355, .225), .006, 2), 'y', 8).flytta((m['cowl_x'] - .366, 0, m['cowl_z'] + .054)) + lada((.10, .05, .05), .01, 1, (m['cowl_x'] - .31, 0, m['cowl_z'] - .03))
    i = i + ratt((m['cowl_x'] - .48, m['stol_y'], m['cowl_z'] - .035))
    # mittkonsol, golv, mattor
    i = i + lada((.95, .25, .28), .03, 2, (m['stol_x'] + .38, 0, m['golv'] + .19)) + lada((.30, .22, .07), .03, 2, (m['stol_x'] + .13, 0, m['golv'] + .355))
    g = np.array([(1.05, -B), (1.05, B), (m['bak_x'] - .05, B), (m['bak_x'] - .05, -B)]); i = i + plugg(np.c_[g, np.full(4, m['golv'])], [0, 0, 1])
    fw = np.array([(-B, m['golv']), (B, m['golv']), (B, m['cowl_z'] - .05), (-B, m['cowl_z'] - .05)]); i = i + plugg(np.c_[np.full(4, 1.02), fw], [-1, 0, 0])
    # stolar
    s = stol(m['stol_x'], m['stol_y'], m['stol_z']); t = t + s + Nat(s.v * SY, s.n * SY, s.t[:, ::-1])
    e = ellips(14, 3.5); bx, bz = m['bak_x'], m['bak_z']; b = B * .94
    t = t + kudde([np.c_[bx + .20 + e[:, 0] * .27, np.full(14, yy), bz + e[:, 1] * .075 * h] for yy, h in zip(np.linspace(-b, b, 9), (.8, 1, 1.05, 1, .92, 1, 1.05, 1, .8))])
    a = np.radians(m.get('bak_lut', 27)); dr, f = np.array([-np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, np.sin(a)])
    t = t + kudde([np.array([bx, yy, bz + .02]) + dr * (.30 + e[:, :1] * .31) + f * (e[:, 1:] * .065 * h) for yy, h in zip(np.linspace(-b, b, 9), (.8, 1, 1.05, 1, .92, 1, 1.05, 1, .8))])
    for yy in (-.36, .36, 0): t = t + kudde([np.array([bx, yy, bz + .02]) + dr * (.70 + e[:, :1] * (.075 if yy else .055)) + f * (e[:, 1:] * .042) + [0, w * .125, 0] for w in (-1, -.5, .5, 1)])
    hp = np.array([bx, 0, bz + .02]) + dr * .60; hy = np.array([(hp[0], -B), (hp[0], B), (m['hylla_x'], B * .82), (m['hylla_x'], -B * .82)]); i = i + plugg(np.c_[hy, np.full(4, hp[2] - .015)], [0, 0, 1])
    # inre backspegel
    i = i + lada((.030, .235, .062), .014, 2, (m['spegel'][0], 0, m['spegel'][1])) + lada((.07, .09, .035), .012, 2, (m['spegel'][0] + .06, 0, m['spegel'][1] + .045))
    ut['inre'] = i; ut['klads'] = t
    return ut


# ---------- snö ----------
def sno(F, T, h=.036, x0=-2.5, x1=2.4, b=1.0, undvik=(), fro=3, tjock=.030):
    """Snötäcke som höjdfält ovanpå karossen. T(x, y, z, n) ger mängden 0..1 och täcket klipps längs en slät nivålinje.
    undvik = [(kurva, a, b)]: ingen snö närmare än a, full snö från b. Slutna kurvor hålls fria även inuti."""
    from scipy.interpolate import RectBivariateSpline
    from scipy.ndimage import distance_transform_edt, gaussian_filter, label
    from scipy.spatial import cKDTree
    from yta import inuti
    ner = lambda x, y: skjut(F, np.c_[x, y, 0 * x + 2.2], np.array([0, 0, -1.]))
    X, Y = np.arange(x0, x1, h), np.arange(-b, b + h / 2, h); gx, gy = np.meshgrid(X, Y, indexing='ij'); W = gx.shape; p, ok = ner(gx.ravel(), gy.ravel()); n = np.zeros_like(p); n[ok] = normal(F, p[ok])
    r = np.random.default_rng(fro); br = [gaussian_filter(r.standard_normal(W), q, mode='nearest') for q in (1.6, 3.5, 9)]; br = [q / q.std() for q in br]; t0 = t = np.where(ok, T(p[:, 0], p[:, 1], p[:, 2], n), 0); a = p * [1, 0, 1] + np.abs(p) * [0, 1, 0]; nara = np.full(len(p), .55)
    for k, d0, d1 in undvik:
        d = cKDTree(jamna(k, .008)).query(a)[0]; d = np.where(inuti([k[:-1, :2]], a[:, :2]), -d, d) if np.linalg.norm(k[0] - k[-1]) < 1e-3 else d; t = t * steg(d0, d1, d)
        nara = np.minimum(nara, (d - d0 - .45 * (d1 - d0)) / (2.5 * h))  # rakt avstånd, så att kanten blir slät fast rutnätet är grovt
    t, t0 = (gaussian_filter(q.reshape(W), .6) for q in (t, t0)); f = np.minimum(t0 + br[0] * .05 + br[1] * .04 - .45, nara.reshape(W) + (br[0] + br[1]) * .06); z = p[:, 2].reshape(W); f[~ok.reshape(W)] = -1
    for q, w in ((z[1:], z[:-1]), (z[:, 1:], z[:, :-1])):  # stup i karossen: den lägre sidan lämnas bar
        for u, v, m in ((q, w, f[1:] if q.shape[0] < W[0] else f[:, 1:]), (w, q, f[:-1] if q.shape[0] < W[0] else f[:, :-1])): m[v - u > h * 1.6] = -1
    oar = label(f > 0)[0]; f = np.where((f > 0) & (np.bincount(oar.ravel())[oar] < 14), -np.abs(f), f)  # inga lösa flisor
    fin = lambda s: np.linspace(s[0], s[-1], (len(s) - 1) * 4 + 1); m = RectBivariateSpline(X, Y, f, kx=1, ky=1)(fin(X), fin(Y)) > 0; d = distance_transform_edt(m)[::4, ::4] * h / 4
    tj = tjock * (.6 + .4 * np.clip(t, 0, 1)) * np.sqrt(1 - (1 - np.clip(d / .07, 0, 1)) ** 2) * (1 + .08 * br[1] + .15 * br[2]); tj = tj.ravel(); V = [p + (np.array([0, 0, .8]) + n * .35) * tj[:, None] + n * .0015]; f = f.ravel()
    i = np.arange((W[0] - 1) * W[1]).reshape(-1, W[1])[:, :-1].ravel(); tr = np.r_[np.c_[i, i + W[1], i + W[1] + 1], np.c_[i, i + W[1] + 1, i + 1]]; antal = (f[tr] > 0).sum(1); ut = [tr[antal == 3]]; snitt, ny, xy = {}, [], []

    def kant(u, v):
        k = (min(u, v), max(u, v))
        if k not in snitt: s = f[u] / (f[u] - f[v]); snitt[k] = len(f) + len(xy); xy.append(p[u, :2] + (p[v, :2] - p[u, :2]) * np.clip(s, .06, .94))
        return snitt[k]
    for q in tr[(antal > 0) & (antal < 3)]:
        q = list(q); g = [f[j] > 0 for j in q]; j = g.index(sum(g) == 1); a0, b0, c0 = q[j], q[(j + 1) % 3], q[(j + 2) % 3]
        if sum(g) == 1: ny.append((a0, kant(a0, b0), kant(a0, c0)))
        else: e1, e2 = kant(b0, a0), kant(c0, a0); ny += [(b0, c0, e1), (c0, e2, e1)]
    xy = np.array(xy); q, k = ner(xy[:, 0], xy[:, 1]); V.append(q - normal(F, q) * .0004); ut.append(np.array(ny)); v, t = np.concatenate(V), np.concatenate(ut)
    t = t[(np.r_[ok, k][t]).all(1)]; an = np.unique(t); om = np.full(len(v), -1); om[an] = np.arange(len(an)); return slata(v[an], om[t], 88)
