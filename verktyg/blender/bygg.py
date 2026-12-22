"""Bygger en bil och skriver GLB: bygg.py model3|modely [hog|lag] utfil. Körs med python som har bpy, numpy och scipy."""
import importlib
import json
import struct
import sys
import numpy as np
import paneler
import delar as D
import utrustning as U
from yta import Nat, slata, steg

SY = np.array([1, -1, 1])
# (albedo, råhet, metall, lampa 0/1, skymd 0..1 = hur lite av himlen ytan ser)
G = lambda v: (v,) * 3
YTA = dict(spalt=(G(.004), .9, 0, 0, 1), plast=(G(.021), .56, 0, 0, 0), blank=((.006, .006, .007), .06, 0, 0, 0), list=(G(.012), .34, 0, 0, 0), lykthus=((.050, .052, .056), .32, .3, 0, .2), ljus=((.40, .42, .44), .24, 0, 1, .2),
           ljuslist=((.30, .31, .325), .24, 0, 1, 0), ledare=(G(.11), .25, 0, 1, .2), lins=((.02, .022, .03), .07, 0, 0, 0), rott=((.50, .006, .012), .20, 0, 1, 0), reflex=((.34, .005, .010), .22, 0, 0, 0), handtag=(G(.014), .30, 0, 0, 0),
           gummi=(G(.020), .80, 0, 0, 0), falg=((.070, .070, .074), .36, .6, 0, .1), kant=((.060, .060, .064), .24, .8, 0, 0), bana=(G(.02), .5, .5, 0, .7), skiva=(G(.40), .32, 1, 0, .5), ok=((.50, .010, .010), .32, 0, 0, .3), ok_gra=((.10, .10, .105), .5, .5, 0, .5),
           krom=((.72, .72, .74), .14, 1, 0, 0), spegel=((.80, .82, .84), .02, 1, 0, 0), ram=(G(.014), .45, 0, 0, 0), skylt=((.76, .77, .76), .34, 0, 0, 0), eu=((.012, .045, .34), .34, 0, 0, 0), text=(G(.010), .35, 0, 0, 0), kol=((.016, .016, .017), .20, 0, 0, 0), frit=(G(.004), .40, 0, 0, 0),
           plast2=(G(.017), .48, 0, 0, .3), skopa=((.030, .030, .033), .36, .2, 0, .3), mork=(G(.007), .9, 0, 0, 1), inre=(G(.022), .62, 0, 0, .9), klads=((.045, .044, .044), .55, 0, 0, .88), skarm=((.004, .004, .005), .05, 0, 0, .8), list_inne=(G(.14), .4, .4, 0, .85))
GLAS = dict(ruta=(.80, .86, .84), bakruta=(.22, .24, .25), takglas=(.06, .065, .07), lyktglas=(.94, .95, .96), lampglas=(.86, .82, .82), dimglas=(.42, .43, .44))  # hur mycket ljus som går igenom


def bada(n): return n + Nat(n.v * SY, n.n * SY, n.t[:, ::-1], n.uv)


def bygg(namn, grov=False, panelgrov=None):
    M, Q = importlib.import_module(namn), importlib.import_module(namn + '_paneler'); F = M.kaross(); L = M.linjer(F)
    paneler.GROV = panelgrov or (3.2 if grov else 1.75); jobb = Q.paneler(F, L)
    P = paneler.kor(F, L, jobb); ut = {}

    def lagg(m, n):
        if len(n.t): ut.setdefault(m, []).append(n)
    for k, (m, y, ka, sp) in P.items(): lagg(m, bada(y + ka)); lagg('spalt', bada(sp))
    # insidor så att man inte ser rakt igenom bilen
    paneler.GROV = 4; fo = [(a, b, c, d, e, {**k, 'kanter': False}) for a, b, c, d, e, k in jobb if a in Q.FODER.split()]
    fod = paneler.kor(F, L, [x for x in fo if x[0] != 'takbalk']); paneler.GROV = 2.2; fod.update(paneler.kor(F, L, [x for x in fo if x[0] == 'takbalk']))
    for k, (m, y, ka, sp) in fod.items():
        if m in GLAS: lagg(m + '_in', bada(Nat(y.v - y.n * .005, -y.n, y.t[:, ::-1])))  # rutans insida, så att den tonar även det man ser tvärs igenom bilen
        else: lagg('inre', bada(Nat(y.v - y.n * (.009 if k == 'takbalk' else .030 if m == 'lack' else .012), -y.n, y.t[:, ::-1])))
    for m, n, s in Q.tillbehor(F, L, U, D): lagg(m, bada(n) if s else n)
    # hjul: egna noder, origo i navet, yttersidan mot +y. Höger sida är samma hjul vridet ett halvt varv.
    H = Q.hjulen(D); hj = {}
    for n in ('fram', 'bak'):
        x, y, R, b, falg, Rf, rs = H[n]; d = D.hjul(R, b, falg, Rf, rs, grov=grov, slitbana=H.get('dack', 'sommar'))
        hj[n] = dict(x=x, y=y, r=R, delar=dict(gummi=d['dack'], falg=d['falg'], kant=d['kant'], bana=d['bana'], skiva=d['skiva']))
        o = D.ok(rs - .032, b / 2 * .8 - .006 - .078, b=.090 if n == 'fram' else .078)
        lagg(H['ok'], bada(o.flytta((x, y, R))))
    sno = U.sno(F, Q.sno_tjocklek, h=.065 if grov else .041, undvik=[(L[k], *v) for k, v in Q.SNOFRITT.items()])
    for s in (Q.SPEGLAR if hasattr(Q, 'SPEGLAR') else [(0, 0, 0)]): sno = sno + bada(spegelsno(s))
    ut = {m: summa(v) for m, v in ut.items()}
    if grov:
        for m, k in dict(inre=.38, klads=.40, mork=.45, plast=.42, ok=.5, ok_gra=.5, frit=.6, list=.7, kol=.6, lins=.5).items():
            if m in ut: ut[m] = glesna(ut[m], k)
    return F, L, ut, hj, sno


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
        if extra is not None: at['TEXCOORD_0'] = s.acc(np.c_[extra[i], np.zeros((len(i), 2))].astype(np.uint8), 'VEC2', 5121, True, steg=4)
        ix = t.astype(np.uint16 if len(i) < 65535 else np.uint32).ravel()
        s.j['meshes'].append(dict(name=namn, primitives=[dict(attributes=at, indices=s.acc(ix, 'SCALAR', 5123 if ix.dtype == np.uint16 else 5125, mal=34963), material=s.material(mat))])); s.tri = getattr(s, 'tri', 0)
        return len(s.j['meshes']) - 1, S, len(t)

    def nod(s, **k): s.j['nodes'].append(k); return len(s.j['nodes']) - 1

    def skriv(s, fil):
        s.j['buffers'] = [dict(byteLength=len(s.b))]; j = json.dumps(s.j, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); s.b += b'\0' * (-len(s.b) % 4); b = bytes(s.b)
        open(fil, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(b)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(b), 0x004E4942) + b)


def packa(d):
    """Alla täta småmaterial i ett nät: färg (roten ur, 8 bit) + råhet i COLOR_0, metall och skymning (0..100) eller lampa (255) i TEXCOORD_0."""
    n = summa(list(d.values())); f, e = [], []
    for m, o in d.items():
        a, r, me, la, sk = YTA[m]; f.append(np.tile(np.round(255 * np.r_[np.sqrt(a), r]), (len(o.v), 1))); sk = np.full(len(o.v), float(sk))
        if m == 'gummi': R = np.hypot(o.v[:, 0], o.v[:, 2]); sk = .72 * steg(R.max() - .030, R.max() - .012, R) + .15  # slitbanan sitter alltid inne i hjulhuset
        e.append(np.c_[np.full(len(o.v), 255 * me), np.full(len(o.v), 255) if la else sk * 100].round())
    return n, np.concatenate(f), np.concatenate(e)


def exportera(namn, fil, grov=False):
    F, L, d, hj, sno = bygg(namn, grov); g = Glb(); barn = []; tri = {}
    rot = g.nod(name=namn, children=barn)

    def ut(n, o, mat, *k):
        m, S, t = g.nat(n, o, mat, *k); barn.append(g.nod(name=n, mesh=m, scale=[S] * 3)); tri[n] = t
    ut('lack', d.pop('lack'), 'lack'); gl = {m: d.pop(m) for m in sorted(d, key=lambda m: not m.endswith('_in')) if m.removesuffix('_in') in GLAS}  # insidorna ritas först
    ut('detalj', *(lambda n, f, e: (n, 'detalj', f, e))(*packa(d)))
    ut('glas', summa(list(gl.values())), 'glas', np.concatenate([np.tile(np.round(255 * np.r_[np.sqrt(GLAS[m.removesuffix('_in')]), 0 if m.endswith('_in') else 1]), (len(o.v), 1)) for m, o in gl.items()]))
    ut('sno', sno, 'sno')
    mm = {}
    for n in ('fram', 'bak'): mm[n] = g.nat('hjul_' + n, *(lambda n, f, e: (n, 'detalj', f, e))(*packa(hj[n]['delar'])))
    for n, k, s in (('hjul_fv', 'fram', 1), ('hjul_fh', 'fram', -1), ('hjul_bv', 'bak', 1), ('hjul_bh', 'bak', -1)):
        m, S, t = mm[k]; h = hj[k]; i = g.nod(name=n + '_nat', mesh=m, scale=[S] * 3, **({} if s > 0 else dict(rotation=[0, 1, 0, 0]))); tri[n] = t
        barn.append(g.nod(name=n, translation=[s * h['y'], h['r'], h['x']], children=[i]))
    g.skriv(fil); import os
    print(namn, 'grov' if grov else 'fin', 'trianglar', sum(tri.values()), 'utan snö', sum(tri.values()) - tri['sno'], tri, 'MB', round(os.path.getsize(fil) / 1e6, 2)); return tri


if __name__ == '__main__':
    exportera(sys.argv[1], sys.argv[3], sys.argv[2] == 'lag')
