"""Bygger en bil och skriver GLB: bygg.py model3|modely [hog|lag] utfil. Körs med python som har bpy, numpy och scipy."""
import importlib
import json
import struct
import sys
import numpy as np
import paneler
import delar as D
import utrustning as U
from yta import Nat, jamna, slata, steg

SY = np.array([1, -1, 1])
# (albedo, råhet, metall, lampa 0/1, skymd 0..1 = hur lite av himlen ytan ser)
G = lambda v: (v,) * 3
YTA = dict(spalt=(G(.004), .9, 0, 0, 1), plast=(G(.021), .56, 0, 0, 0), blank=((.006, .006, .007), .06, 0, 0, 0), list=(G(.012), .34, 0, 0, 0), lykthus=((.050, .052, .056), .32, .3, 0, .2), ljus=((.40, .42, .44), .24, 0, 1, .2),
           ljuslist=((.30, .31, .325), .24, 0, 1, 0), ledare=(G(.11), .25, 0, 1, .2), lins=((.02, .022, .03), .07, 0, 0, 0), rott=((.50, .006, .012), .20, 0, 1, 0), reflex=((.34, .005, .010), .22, 0, 0, 0), handtag=(G(.014), .30, 0, 0, 0),
           gummi=(G(.020), .80, 0, 0, 0), falg=((.070, .070, .074), .36, .6, 0, .1), kant=((.060, .060, .064), .24, .8, 0, 0), bana=(G(.02), .5, .5, 0, .7), skiva=(G(.40), .32, 1, 0, .5), ok=((.50, .010, .010), .32, 0, 0, .3), ok_gra=((.10, .10, .105), .5, .5, 0, .5),
           krom=((.72, .72, .74), .14, 1, 0, 0), spegel=((.80, .82, .84), .02, 1, 0, 0), ram=(G(.014), .45, 0, 0, 0), skylt=((.76, .77, .76), .34, 0, 0, 0), eu=((.012, .045, .34), .34, 0, 0, 0), text=(G(.010), .35, 0, 0, 0), kol=((.016, .016, .017), .20, 0, 0, 0), frit=(G(.004), .40, 0, 0, 0),
           plast2=(G(.017), .48, 0, 0, .3), skopa=((.030, .030, .033), .36, .2, 0, .3), mork=(G(.007), .9, 0, 0, 1), inre=(G(.022), .62, 0, 0, .9), klads=((.045, .044, .044), .55, 0, 0, .88), skarm=((.004, .004, .005), .05, 0, 0, .8), list_inne=(G(.14), .4, .4, 0, .85))
GLAS = dict(vindruta=(.80, .86, .84), ruta=(.80, .86, .84), bakruta=(.22, .24, .25), takglas=(.06, .065, .07), lyktglas=(.94, .95, .96), lampglas=(.86, .82, .82), dimglas=(.42, .43, .44))  # hur mycket ljus som går igenom


def bada(n): return n + Nat(n.v * SY, n.n * SY, n.t[:, ::-1], n.uv)


def bygg(namn, grov=False, panelgrov=None):
    M, Q = importlib.import_module(namn), importlib.import_module(namn + '_paneler'); F = M.kaross(); L = M.linjer(F); YTA.update(getattr(Q, 'YTOR', {})); eget = getattr(Q, 'hjul', None)  # bilen kan ha egna ytor och hjul
    paneler.ENKEL = grov; paneler.GROV = panelgrov or (3.6 if grov else 1.75); jobb = Q.paneler(F, L)
    P = paneler.kor(F, L, jobb); ut = {}

    def lagg(m, n):
        if len(n.t): ut.setdefault(m, []).append(n)
    for k, (m, y, ka, sp) in P.items(): lagg(m, bada(y + ka)); lagg('spalt', bada(sp))
    # insidor så att man inte ser rakt igenom bilen
    paneler.GROV = 5 if grov else 4; fo = [(a, b, c, d, e, {**k, 'kanter': False}) for a, b, c, d, e, k in jobb if a in Q.FODER.split()]
    fod = paneler.kor(F, L, [x for x in fo if x[0] != 'takbalk']); paneler.GROV = 2.2; fod.update(paneler.kor(F, L, [x for x in fo if x[0] == 'takbalk']))
    for k, (m, y, ka, sp) in fod.items():
        if m in GLAS: lagg(m + '_in', bada(Nat(y.v - y.n * .005, -y.n, y.t[:, ::-1])))  # rutans insida, så att den tonar även det man ser tvärs igenom bilen
        else: lagg('inre', bada(Nat(y.v - y.n * (.009 if k == 'takbalk' else .030 if m == 'lack' else .012), -y.n, y.t[:, ::-1])))
    for m, n, s in Q.tillbehor(F, L, U, D): lagg(m, bada(n) if s else n)
    # hjul: byggda med navet i origo och yttersidan mot +y. Höger sida är samma hjul vridet ett halvt varv.
    H = Q.hjulen(D); hj = {}
    for n in ('fram', 'bak'):
        x, y, R, b, falg, Rf, rs = H[n]; d = eget(D, R, b, Rf, rs) if eget else D.hjul(R, b, falg, Rf, rs, grov=grov, slitbana=H.get('dack', 'sommar'))
        if grov and not eget: d = {m: glesna(o, dict(gummi=.65, kant=.5, falg=.5).get(m, .4), 40) for m, o in d.items()}
        nav = np.array((x, y, R)); hj[n] = dict(nav=nav, delar=[(m, o.flytta(nav) if s > 0 else Nat(o.v * [-1, -1, 1] + nav * [1, -1, 1], o.n * [-1, -1, 1], o.t)) for s in (1, -1) for m, o in d.items()])
        o = D.ok(rs - .032, b / 2 * .8 - .006 - .078, b=.090 if n == 'fram' else .078)
        lagg(H['ok'], bada(o.flytta((x, y, R))))
    sno = U.sno(F, Q.sno_tjocklek, h=getattr(Q, 'SNORUTA', .065) if grov else .041, undvik=[(L[k], *v) for k, v in Q.SNOFRITT.items()] + [(vindrutekant(L), .004, .06)])
    for s in (Q.SPEGLAR if hasattr(Q, 'SPEGLAR') else [(0, 0, 0)]): sno = sno + bada(spegelsno(s))
    ut = {m: summa(v) for m, v in ut.items()}
    if grov:
        ut.pop('spalt', None)
    for m, k in (dict(inre=.26, klads=.28, mork=.30, plast=.34, plast2=.4, ok=.35, ok_gra=.35, frit=.5, list=.6, kol=.4, lins=.3, lykthus=.5, blank=.6, skopa=.5, handtag=.5) if grov else dict(inre=.55, klads=.6, mork=.5, spalt=.5)).items():
        if m in ut: ut[m] = glesna(ut[m], k)
    return F, L, ut, hj, sno


def vindrutekant(L):
    """Halva vindrutan som sluten kurva, något inåt och ojämn: så långt når snön från tak, stolpar och huv."""
    c, t, g = L['cowl'], L['takskarv_f'], L['glaskant']; c, t = c[c[:, 1] >= -.02], t[t[:, 1] >= -.02]; t = t[t[:, 1] < .54]
    g = g[(g[:, 0] < c[-1, 0]) & (g[:, 0] > t[-1, 0] + .03)]; k = jamna(np.r_[c, g, t[::-1], c[:1]], .02); m = np.array([(c[0, 0] + t[0, 0]) / 2, 0, 0])
    a = np.arange(len(k)) * .02; b = .024 + .012 * np.sin(a * 9.1 + 1) + .009 * np.sin(a * 23.7) + .005 * np.sin(a * 51 + 2); d = (m - k) * [1, 1, 0]; k = k + d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6) * b[:, None] * np.where(k[:, 1:2] < .02, [[1, 0, 0]], 1.); k[-1] = k[0]; return k


def skuggkropp(delar, h=.03, antal=1500, in_=.022, inre=.055, bredd=.9):
    """Sluten, grov kropp innanför karossen som bara används till skuggan: skärningen av bilens tre silhuetter med taket och underredet som höjdfält.
    Skuggkartan ritar baksidorna. Därför ligger ett vänt skal längre in, som stoppar solen innan den når kupén. Det ligger så djupt att det aldrig sticker ut genom lacken."""
    import bpy
    from scipy.ndimage import binary_closing, binary_fill_holes, maximum_filter, minimum_filter
    P = []
    for o in delar:
        a, b, c = (o.v[o.t[:, i]] for i in range(3)); n = np.maximum(1, np.ceil(np.maximum(np.linalg.norm(b - a, axis=1), np.linalg.norm(c - a, axis=1)) / (h * .5))).astype(int)
        for k in np.unique(n): q = n == k; P += [a[q] + (b[q] - a[q]) * (i / k) + (c[q] - a[q]) * (j / k) for i in range(k + 1) for j in range(k + 1 - i)]
    P = np.concatenate(P); lo = np.array([-2.5, -1.2, -.06]); N = np.array([5.0, 2.4, 1.8]); N = np.round(N / h).astype(int); i = np.floor((P - lo) / h).astype(int); V = np.zeros(N, bool); V[tuple(i.T)] = True
    fyll = lambda b: binary_fill_holes(binary_closing(b, iterations=2)); z = np.arange(N[2]); topp = np.where(V.any(2), N[2] - 1 - V[:, :, ::-1].argmax(2), -1); bott = np.where(V.any(2), V.argmax(2), N[2])
    m = fyll(V.any(2)); topp = np.where(V.any(2), topp, maximum_filter(topp, 5)); bott = np.where(V.any(2), bott, minimum_filter(bott, 5))
    K = m[:, :, None] & (z <= topp[:, :, None]) & (z >= bott[:, :, None]) & fyll(V.any(1))[:, None, :] & fyll(V.any(0))[None]
    yt = np.abs(np.arange(N[1]) + .5 - N[1] / 2); br = np.where(V, yt[None, :, None], -1).max(1); K &= yt[None, :, None] <= maximum_filter(br, 3)[:, None, :]
    v, t = [], []; K = np.pad(K, 1)
    for ax in range(3):
        for s in (1, -1):
            c = np.argwhere(K & ~np.roll(K, -s, ax)); u, w = (np.eye(3, dtype=int)[(ax + k) % 3] for k in (1, 2)); b = c + (np.eye(3, dtype=int)[ax] if s > 0 else 0); q = np.stack([b, b + u, b + u + w, b + w], 1); q = q if s > 0 else q[:, ::-1]; t.append(np.arange(q.shape[0] * 4).reshape(-1, 4) + sum(len(x) for x in v)); v.append(q.reshape(-1, 3))
    v, t = np.concatenate(v), np.concatenate(t); v, inv = np.unique(v, axis=0, return_inverse=True); t = inv.ravel()[t]; v = (v - 1) * h + lo
    me = bpy.data.meshes.new('k'); me.from_pydata(v.tolist(), [], t.tolist()); ob = bpy.data.objects.new('k', me); bpy.context.scene.collection.objects.link(ob)
    q = ob.modifiers.new('s', 'SMOOTH'); q.factor = .5; q.iterations = 6; q = ob.modifiers.new('d', 'DECIMATE'); q.ratio = min(1, antal / (len(t) * 2)); q.use_collapse_triangulate = True
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', v); n = np.empty(len(e.vertices) * 3); e.vertex_normals.foreach_get('vector', n); e.calc_loop_triangles(); t = np.empty(len(e.loop_triangles) * 3, int); e.loop_triangles.foreach_get('vertices', t)
    bpy.data.objects.remove(ob); v, n, t = v.reshape(-1, 3), n.reshape(-1, 3), t.reshape(-1, 3); skal = t[(np.abs(v[t][:, :, 1]) < bredd).all(1)]  # utan speglarna
    return Nat(v - n * in_, n, t) + Nat(v - n * (in_ + inre), -n, skal[:, ::-1])


def glesna(o, kvot, vinkel=32):
    """Förenkla smådelar för den lätta varianten."""
    import bpy
    _, i, inv = np.unique(np.round(o.v, 5), axis=0, return_index=True, return_inverse=True); t = inv.ravel()[o.t]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    me = bpy.data.meshes.new('g'); me.from_pydata(o.v[i].tolist(), [], t.tolist()); ob = bpy.data.objects.new('g', me); bpy.context.scene.collection.objects.link(ob); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = kvot; m.use_collapse_triangulate = True
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', v); e.calc_loop_triangles(); t = np.empty(len(e.loop_triangles) * 3, int); e.loop_triangles.foreach_get('vertices', t)
    bpy.data.objects.remove(ob); return slata(v.reshape(-1, 3), t.reshape(-1, 3), vinkel)


def spegelsno(d):
    e = D.ellips(18, 2.4); k = U.spegel()['lack']; t = k.v[k.n[:, 2] > .55]; r = []
    from scipy.interpolate import griddata
    c = np.array([.585, .940])
    for f, h in ((1, -.002), (.97, .008), (.86, .017), (.6, .024), (.3, .026), (.01, .027)):
        q = c + e * [.050 * f, .078 * f]; z = griddata(t[:, :2], t[:, 2], q, 'nearest'); r.append(np.c_[q, z + h])
    o = D.form(np.array(r), 80, stangd_v=True); return (o if o.n[:, 2].sum() > 0 else o.vand()).flytta(d)


def summa(l):
    o = [0]; [o.append(o[-1] + len(n.v)) for n in l]
    return Nat(np.concatenate([n.v for n in l]), np.concatenate([n.n for n in l]), np.concatenate([n.t + k for n, k in zip(l, o)]))


# ---------- GLB ----------
def tre(p): return np.c_[p[:, 1], p[:, 2], p[:, 0]]  # X fram, Y vänster, Z upp -> Y upp, nosen mot +Z, vänster sida mot +X


class Glb:
    def __init__(s): s.b = bytearray(); s.j = dict(asset=dict(version='2.0', generator='rallarringen/bygg.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[0])], nodes=[], meshes=[], accessors=[], bufferViews=[], materials=[]); s.m = {}

    def vy(s, a, mal, steg=None):
        while len(s.b) % 4: s.b.append(0)
        v = dict(buffer=0, byteOffset=len(s.b), byteLength=a.nbytes, target=mal)
        if steg: v['byteStride'] = steg
        s.b += a.tobytes(); s.j['bufferViews'].append(v); return len(s.j['bufferViews']) - 1

    def acc(s, a, typ, komp, norm=False, mal=34962, steg=None, **k):
        s.j['accessors'].append(dict(bufferView=s.vy(a, mal, steg), componentType=komp, count=len(a) if typ != 'SCALAR' else a.size, type=typ, **(dict(normalized=True) if norm else {}), **k)); return len(s.j['accessors']) - 1

    def material(s, n):
        if n not in s.m: s.j['materials'].append(dict(name=n)); s.m[n] = len(s.j['materials']) - 1
        return s.m[n]

    def nat(s, namn, o, mat, farg=None, extra=None):
        """Slår ihop lika hörn, ordnar för hörncachen och kvantiserar. Läget packas i int16 och skalas upp av noden."""
        v, n = tre(o.v), tre(o.n); S = float(np.abs(v).max()) * 1.0001
        q = np.round(v / S * 32767).astype(np.int16); m = np.round(np.clip(n, -1, 1) * 32767).astype(np.int16); kol = [q, m]
        if farg is not None: kol += [farg.astype(np.int16)]
        if extra is not None: kol += [extra.astype(np.int16)]
        _, i, inv = np.unique(np.concatenate(kol, 1), axis=0, return_index=True, return_inverse=True); t = inv.ravel()[o.t]
        t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        _, forst = np.unique(t.ravel(), return_index=True); ny = np.empty(len(i), int); an = t.ravel()[np.sort(forst)]; ny[an] = np.arange(len(an)); t = ny[t]; i = i[an]
        at = dict(POSITION=s.acc(np.c_[q[i], np.zeros(len(i), np.int16)].astype(np.int16), 'VEC3', 5122, True, steg=8, min=(q[i].min(0) / 32767).tolist(), max=(q[i].max(0) / 32767).tolist()), NORMAL=s.acc(np.c_[m[i], np.zeros(len(i), np.int16)].astype(np.int16), 'VEC3', 5122, True, steg=8))
        at['POSITION'] = at['POSITION']; s.j['accessors'][at['POSITION']]['min'] = [int(x) for x in q[i].min(0)]; s.j['accessors'][at['POSITION']]['max'] = [int(x) for x in q[i].max(0)]
        if farg is not None: at['COLOR_0'] = s.acc(farg[i].astype(np.uint8), 'VEC4', 5121, True, steg=4)
        if extra is not None: at['TEXCOORD_0'] = s.acc(np.c_[extra[i], np.zeros((len(i), 2))][:, :4].astype(np.uint8), 'VEC2', 5121, True, steg=4)
        if extra is not None and extra.shape[1] == 4: s.j['accessors'].append({**s.j['accessors'][at['TEXCOORD_0']], 'byteOffset': 2}); at['TEXCOORD_1'] = len(s.j['accessors']) - 1  # ligger i utfyllnaden och kostar inget
        ix = t.astype(np.uint16 if len(i) < 65535 else np.uint32).ravel()
        s.j['meshes'].append(dict(name=namn, primitives=[dict(attributes=at, indices=s.acc(ix, 'SCALAR', 5123 if ix.dtype == np.uint16 else 5125, mal=34963), material=s.material(mat))])); s.tri = getattr(s, 'tri', 0)
        return len(s.j['meshes']) - 1, S, len(t)

    def nod(s, **k): s.j['nodes'].append(k); return len(s.j['nodes']) - 1

    def skriv(s, fil):
        s.j['buffers'] = [dict(byteLength=len(s.b))]; j = json.dumps(s.j, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); s.b += b'\0' * (-len(s.b) % 4); b = bytes(s.b)
        open(fil, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(b)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(b), 0x004E4942) + b)


def packa(d, nav=(), rulla=None):
    """Alla täta småmaterial i ett nät: färg (roten ur, 8 bit) + råhet i COLOR_0, metall och skymning (0..100) eller lampa (255) i TEXCOORD_0.
    rulla = {material: antal hörn sist i nätet som hör till hjulen}: de får 255 i TEXCOORD_1.x, så att en shader kan snurra dem kring navet."""
    n = summa(list(d.values())); f, e = [], []
    for m, o in d.items():
        a, r, me, la, sk = YTA[m]; f.append(np.tile(np.round(255 * np.r_[np.sqrt(a), r]), (len(o.v), 1))); sk = np.full(len(o.v), float(sk))
        if m == 'gummi': R = np.min([np.hypot(o.v[:, 0] - x, o.v[:, 2] - z) for x, z in nav], 0); sk = .72 * steg(nav[0][1] - .030, nav[0][1] - .012, R) + .15  # slitbanan sitter alltid inne i hjulhuset
        e.append(np.c_[np.full(len(o.v), 255 * me), np.full(len(o.v), 255) if la else sk * 100].round())
        if rulla is not None: e[-1] = np.c_[e[-1], np.where(np.arange(len(o.v)) >= len(o.v) - rulla.get(m, 0), 255, 0), 0 * sk]
    return n, np.concatenate(f), np.concatenate(e)


def exportera(namn, fil, grov=False):
    F, L, d, hj, sno = bygg(namn, grov); g = Glb(); barn = []; tri = {}
    rot = g.nod(name=namn, children=barn)

    def ut(n, o, mat, *k, **extra):
        m, S, t = g.nat(n, o, mat, *k); barn.append(g.nod(name=n, mesh=m, scale=[S] * 3, **(dict(extras=extra) if extra else {}))); tri[n] = t
    if '-v' in sys.argv: print({m: len(o.t) for m, o in sorted(d.items(), key=lambda q: -len(q[1].t))}, {n: {m: len(o.t) for m, o in h['delar']} for n, h in hj.items()})
    nav = [(H[0], H[2]) for H in (h['nav'] for h in hj.values())]
    Q = importlib.import_module(namn + '_paneler'); rulla = {} if getattr(Q, 'RULLAR', False) else None
    for h in hj.values():
        for m, o in h['delar']:
            d[m] = d[m] + o if m in d else o
            if rulla is not None: rulla[m] = rulla.get(m, 0) + len(o.v)
    ut('skuggkropp', skuggkropp([o for m, o in d.items() if m not in getattr(Q, 'UTAN_SKUGGA', ())], antal=getattr(Q, 'SKUGGA', 1500), bredd=getattr(Q, 'SKALBREDD', .9)), 'skuggkropp'); ut('lack', d.pop('lack'), 'lack'); gl = {m: d.pop(m) for m in sorted(d, key=lambda m: not m.endswith('_in')) if m.removesuffix('_in') in GLAS}  # insidorna ritas först
    ut('detalj', *(lambda n, f, e: (n, 'detalj', f, e))(*packa(d, nav, rulla)))
    ut('glas', summa(list(gl.values())), 'glas', np.concatenate([np.tile(np.round(255 * np.r_[np.sqrt(GLAS[m.removesuffix('_in')]), 0 if m.endswith('_in') else 1 if m == 'vindruta' else .6]), (len(o.v), 1)) for m, o in gl.items()]), vindruta=importlib.import_module(namn + '_paneler').VINDRUTA)
    ut('sno', sno, 'sno')
    g.skriv(fil); import os
    print(namn, 'grov' if grov else 'fin', 'trianglar', sum(tri.values()) - tri['skuggkropp'], 'utan snö', sum(tri.values()) - tri['sno'] - tri['skuggkropp'], tri, 'MB', round(os.path.getsize(fil) / 1e6, 2)); return tri


if __name__ == '__main__':
    exportera(sys.argv[1], sys.argv[3], sys.argv[2] == 'lag')
