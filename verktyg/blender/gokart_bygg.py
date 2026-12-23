"""
Bygger gokartens modellfiler: gokart_bygg.py utmapp [hog] [lag]. Körs med python som har bpy, numpy och scipy.
En fil per nivå med karten (gemensam), startnumren och de sex förarna som egna nät. bild/kart.ts sätter ihop dem till ett skinnat nät per förare.
Hörndata: COLOR_0 = roten ur färgen + råhet, _DATA = metall, skymning, mönster, färgplats + 16 * lampa. Ledernas lägen ligger i extras.
"""
import json
import os
import struct
import sys
import numpy as np
import gokart_forare as F
import gokart_kart as K
from mjukform import GLES, skymning, summa


def har(b, *ben): return np.isin(b.ben[:, 0], [K.B[n] for n in ben]).all()


def bygg(grov=False, vilka=F.ORDNING, stralar=64):
    """Ger {namn: (Bit, skymning per hörn, leder)}. Varje förare får luva och väst som egna nät."""
    GLES[0] = .80 if grov else .97
    kart = K.kart(grov); hjul = [b for b in kart if har(b, 'hjul_fv', 'hjul_fh', 'hjul_bv', 'hjul_bh')]; fast = [b for b in kart if b not in hjul]; ut = {}
    djur = {n: F.forare(n, grov) for n in vilka}; skymmer = lambda l: [b for b in l if not har(b, 'luva1', 'luva2', 'vast')]
    d0 = skymmer(djur[vilka[0]][0]); s = []
    for b in kart:
        if b in hjul: s.append(skymning([b], b, stralar, .3, 0)); continue  # hjulen snurrar: bara sin egen skymning
        s.append(skymning(fast + hjul + d0, b, stralar))
    ut['kart'] = (summa(kart), np.concatenate(s), {})
    b = K.kopp(grov); ut['kopp'] = (b, skymning([b], b, stralar, .3, 0), {})
    for n in range(1, 7): b = K.nummer(n, grov); ut[f'siffra_{n}'] = (b, np.full(len(b.v), .9), {})
    for n, (l, leder) in djur.items():
        sk = skymmer(l); s = [skymning(fast + hjul + (sk if b in sk else sk + [b]), b, stralar) for b in l]
        for namn, ben in ((n, None), (n + '_luva', ('luva1', 'luva2')), (n + '_vast', ('vast',))):
            i = [k for k, b in enumerate(l) if (b in sk if ben is None else har(b, *ben))]; ut[namn] = (summa([l[k] for k in i]), np.concatenate([s[k] for k in i]), leder if ben is None else {})
    return ut


class Glb:
    def __init__(s): s.b = bytearray(); s.j = dict(asset=dict(version='2.0', generator='rallarringen/gokart_bygg.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], materials=[dict(name='gokart')])

    def acc(s, a, typ, komp, norm=False, index=False, **k):
        while len(s.b) % 4: s.b.append(0)
        s.j['bufferViews'].append(dict(buffer=0, byteOffset=len(s.b), byteLength=a.nbytes, target=34963 if index else 34962, **({} if index else dict(byteStride=a.strides[0])))); s.b += a.tobytes()
        s.j['accessors'].append(dict(bufferView=len(s.j['bufferViews']) - 1, componentType=komp, count=a.size if index else len(a), type=typ, **(dict(normalized=True) if norm else {}), **k)); return len(s.j['accessors']) - 1

    def nat(s, namn, b, sk, leder):
        S = float(np.abs(b.v).max()) * 1.0001; n0 = np.zeros((len(b.v), 1)); q = np.round(np.c_[b.v / S * 32767, n0]).astype(np.int16); n = np.round(np.c_[b.n * 127, n0]).astype(np.int8); st = b.stil
        c = np.round(255 * np.c_[np.sqrt(np.clip(st[:, :3], 0, 1)), st[:, 3]]).astype(np.uint8); d = np.round(np.c_[st[:, 4] * 255, np.clip(sk, 0, 1) * 255, st[:, 5], st[:, 6] + 16 * st[:, 7]]).astype(np.uint8)
        w = np.round(b.vikt * 255).astype(int); w[:, 0] += 255 - w.sum(1); kol = np.concatenate([q, n, c, d, b.ben, w], 1).astype(int); u, i, inv = np.unique(kol, axis=0, return_index=True, return_inverse=True); t = inv.ravel()[b.t]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        _, forst = np.unique(t.ravel(), return_index=True); an = t.ravel()[np.sort(forst)]; ny = np.zeros(len(i), int); ny[an] = np.arange(len(an)); t = ny[t]; i = i[an]; p = q[i][:, :3]
        at = dict(POSITION=s.acc(q[i], 'VEC3', 5122, True, min=[int(x) for x in p.min(0)], max=[int(x) for x in p.max(0)]), NORMAL=s.acc(n[i], 'VEC3', 5120, True), COLOR_0=s.acc(c[i], 'VEC4', 5121, True), _DATA=s.acc(d[i], 'VEC4', 5121, True), JOINTS_0=s.acc(b.ben[i].astype(np.uint8), 'VEC4', 5121), WEIGHTS_0=s.acc(w[i].astype(np.uint8), 'VEC4', 5121, True))
        s.j['meshes'].append(dict(name=namn, primitives=[dict(attributes=at, indices=s.acc(t.astype(np.uint16).ravel(), 'SCALAR', 5123, index=True), material=0)])); s.j['nodes'].append(dict(name=namn, mesh=len(s.j['meshes']) - 1, scale=[S] * 3, extras=dict(leder=leder))); s.j['scenes'][0]['nodes'].append(len(s.j['nodes']) - 1); return len(t), len(i)

    def skriv(s, fil):
        s.b += b'\0' * (-len(s.b) % 4); s.j['buffers'] = [dict(byteLength=len(s.b))]; j = json.dumps(s.j, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        open(fil, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(s.b)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(s.b), 0x004E4942) + bytes(s.b))


if __name__ == '__main__':
    ut = sys.argv[1]
    for niva in sys.argv[2:] or ['hog', 'lag']:
        g = Glb(); g.j['scenes'][0]['extras'] = dict(ben=K.BEN, leder=dict(chassi=[0, .10, .10], hjul_fv=[-.487, K.R_F, K.AXEL_F], hjul_fh=[.487, K.R_F, K.AXEL_F], hjul_bv=[-.495, K.R_B, K.AXEL_B], hjul_bh=[.495, K.R_B, K.AXEL_B], ratt=K.RATT_C.tolist(), antenn1=[-.40, .20, .765], antenn2=[-.40, .85, .80]), rattaxel=K.RATT_N.tolist(), avgas=K.AVGAS.tolist())
        tri = {n: g.nat(n, *x) for n, x in bygg(niva == 'lag').items()}; fil = f'{ut}/gokart_{niva}.glb'; g.skriv(fil)
        print(niva, 'kart med förare:', {n: tri['kart'][0] + tri['siffra_2'][0] + tri[n][0] + tri[n + '_luva'][0] + tri[n + '_vast'][0] for n in F.ORDNING}, 'trianglar (hörn) per nät:', tri, round(os.path.getsize(fil) / 1e3), 'kB')
