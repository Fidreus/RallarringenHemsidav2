"""Bladatlasen för resten av gatan: 16 arter, två varianter var, och sex täta häckytor till kärnorna. Eget arbete.
Kvistar som redan finns lånas ur blad.webp, tuja, granbarr och tallbarr modelleras här. Kör efter blad.py, med en Python som har bpy, numpy och Pillow:
  python verktyg/vaxter/gata_blad.py <arbetsmapp>
Ger public/tillgangar/vaxter/gata.webp (färg + alfa), gata_nor.webp (normal xy, b = skugga), hackyta.webp, hackyta_nor.webp och src/varld/gata/vaxter/arter.json."""
import json, math, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__)); from blad_fyll import fyll
ROT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); ARB = sys.argv[1]; os.makedirs(ARB, exist_ok=True); P = f'{ROT}/public/tillgangar/vaxter'
rng = np.random.default_rng(7); r = lambda a, b: float(rng.uniform(a, b)); C = 512  # cellen i arbetet, halva i den färdiga atlasen
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); ts = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.clip(x, 0, 1) ** (1 / 2.4) - .055); srgb = lambda *c: lin(np.array(c) / 255)

# --- Nya kvistar, renderade rakt uppifrån med samma hjälp som blad.py (allt före första cellen där) ---
def nya():
    fil = f'{ARB}/barr.npz'
    if os.path.exists(fil): return np.load(fil)['a']
    ram = {'__file__': os.path.join(os.path.dirname(__file__), 'blad.py'), '__name__': 'hjalp'}
    exec(open(ram['__file__']).read().split('# --- Häck:')[0], ram); import bpy
    ram['rng'] = rng; cell, kurva, ror, langs, V, F, K = (ram[k] for k in ('cell', 'kurva', 'ror', 'langs', 'V', 'F', 'C'))
    for nr in range(2):  # tuja: platta solfjädrar av fjäll
        kl = cell(f't{nr}', nr * 2, 0, 2, 2, .2); a, b = srgb(66, 96, 36), srgb(122, 150, 66); st = kurva([0, .004, 0], [r(-.1, .1), 1, 0], .172, 14, boj=(r(-.4, .4), 0, 0), darr=.03); ror(st, np.linspace(.0024, .0012, 14), srgb(110, 96, 52))
        for i in range(30):
            t = .04 + .93 * i / 29; p, d = langs(st, t); s = 1 if i % 2 else -1; w = r(.62, .95); L = (.095 - .062 * t) * r(.75, 1.15); q = kurva(p + [0, 0, r(-.006, .008)], [s * math.sin(w) + d[0], math.cos(w), r(-.15, .2)], L, 10, boj=(-s * .35, .45, 0), darr=.05); f = r(.75, 1.2); ror(q, np.linspace(.0017, .0011, 10), a * f)
            for j in range(max(5, int(L / .0052))):
                p2, d2 = langs(q, .06 + .93 * r(0, 1)); s2 = 1 if j % 2 else -1; l = r(.011, .024) * (1.1 - .5 * t); w2 = r(.5, .85); e = [d2[0] * math.cos(w2) + s2 * d2[1] * math.sin(w2), -s2 * d2[0] * math.sin(w2) + d2[1] * math.cos(w2), r(-.2, .25)]; g = r(.8, 1.25)
                k = kurva(p2, e, l, 5, darr=.05); ror(k, [.0011, .0016, .0016, .0013, .0005], a * f * g * .8 + b * .2 * g); K[-1] = np.array(K[-1]) * (1 - np.linspace(0, .5, 5).repeat(6)[:, None]) + b * g * np.linspace(0, .5, 5).repeat(6)[:, None]
        kl()
    for nr in range(2):  # gran och idegran: korta barr runt kvisten
        kl = cell(f'g{nr}', 4 + nr * 2, 0, 2, 2, .3); a, b = srgb(38, 66, 34), srgb(74, 106, 50); st = kurva([0, .004, 0], [r(-.1, .1), 1, 0], .27, 14, darr=.03); kv = [st]; ror(st, np.linspace(.003, .0014, 14), srgb(96, 74, 48))
        for i in range(11): p, d = langs(st, .08 + i * .082); s = 1 if i % 2 else -1; q = kurva(p, [s * r(.8, 1.1), r(.55, .9), r(-.2, .2)], r(.08, .125) * (1.15 - i * .07), 8, boj=(0, .3, 0)); ror(q, np.linspace(.0018, .001, 8), srgb(104, 84, 50)); kv.append(q)
        for q in kv:
            L = np.linalg.norm(np.diff(q, axis=0), axis=1).sum()
            for j in range(int(L / .0011)):
                t = (j + r(0, 1)) / int(L / .0011); p, d = langs(q, min(.998, t)); s = 1 if j % 2 else -1; w = r(.65, 1.15); l = r(.013, .019) * (1 - .3 * t ** 6); v = r(.7, 1.3); u = min(1, max(0, t - .6) * 1.5)
                e = np.array([d[0] * math.cos(w) + s * d[1] * math.sin(w), -s * d[0] * math.sin(w) + d[1] * math.cos(w), r(-.35, .6)]); ror([p, p + e * l * .6, p + e * l], [.0011, .001, .0003], (a * (1 - u) + b * u) * v, 4)
        kl()
    for nr in range(2):  # tall: långa barr i tofsar framåt
        kl = cell(f'f{nr}', nr * 2, 2, 2, 2, .42); a, b = srgb(58, 82, 50), srgb(104, 126, 78); st = kurva([0, .004, 0], [r(-.1, .1), 1, 0], .3, 12, darr=.04); kv = [st]; ror(st, np.linspace(.0055, .003, 12), srgb(120, 92, 62))
        for i in range(5): p, d = langs(st, .3 + i * .14); s = 1 if i % 2 else -1; q = kurva(p, [s * r(.7, 1.), r(.7, 1.), r(-.2, .2)], r(.1, .15), 7, boj=(0, .5, 0)); ror(q, np.linspace(.0036, .0024, 7), srgb(128, 98, 64)); kv.append(q)
        for q in kv:
            for j in range(150):
                t = r(.25, 1); p, d = langs(q, min(.998, t)); a0 = r(-1.05, 1.05) * (1.1 - .3 * t); l = r(.045, .07); v = r(.7, 1.3); u = r(0, .7)
                e = np.array([d[0] * math.cos(a0) + d[1] * math.sin(a0), -d[0] * math.sin(a0) + d[1] * math.cos(a0), r(-.3, .6)]); ror(kurva(p, e, l, 5, darr=.06), [.0012, .0012, .0011, .0009, .0004], (a * (1 - u) + b * u) * v, 4)
        kl()
    W, H = 4 * C, 2 * C; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    me = bpy.data.meshes.new('b'); me.from_pydata(np.concatenate(V).tolist(), [], [list(map(int, f)) for f in np.concatenate(F)]); me.shade_smooth(); c = np.concatenate([np.asarray(k, float).reshape(-1, 3) for k in K])
    me.color_attributes.new('f', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[np.clip(c, 0, 1), np.ones(len(c))].ravel().astype('f4')); sc.collection.objects.link(bpy.data.objects.new('b', me)); print('hörn', len(c), flush=True)
    ka = bpy.data.cameras.new('k'); ka.type = 'ORTHO'; ka.ortho_scale = 8; ka.clip_end = 100; ko = bpy.data.objects.new('k', ka); ko.location = (4, 8, 20); sc.collection.objects.link(ko); sc.camera = ko
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '32'; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0
    def mat(slag):
        m = bpy.data.materials.new(slag); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; n.clear(); ut, em = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission'); l.new(em.outputs[0], ut.inputs[0])
        if slag == 'farg': a = n.new('ShaderNodeVertexColor'); a.layer_name = 'f'; l.new(a.outputs[0], em.inputs[0])
        if slag == 'ao': a = n.new('ShaderNodeAmbientOcclusion'); a.samples = 1; a.inputs['Distance'].default_value = .2; a.only_local = True; l.new(a.outputs[1], em.inputs[0])
        if slag == 'nor': g, mu = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeVectorMath'); mu.operation = 'MULTIPLY_ADD'; mu.inputs[1].default_value = (.5,) * 3; mu.inputs[2].default_value = (.5,) * 3; l.new(g.outputs['Normal'], mu.inputs[0]); l.new(mu.outputs[0], em.inputs[0])
        return m
    ut = []
    for slag, prov in (('farg', 24), ('nor', 16), ('ao', 32)):
        me.materials.clear(); me.materials.append(mat(slag)); sc.cycles.samples = prov; sc.render.filepath = f'{ARB}/barr_{slag}.exr'; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(sc.render.filepath); im.colorspace_settings.name = 'Non-Color'; p = np.empty(W * H * 4, 'f4'); im.pixels.foreach_get(p); ut.append(p.reshape(H, W, 4)[::-1]); print(slag, 'klar', flush=True)
    f, n, a = ut; ap = f[..., 3:]; arr = np.dstack([f[..., :3], n[..., :2], a[..., :1], ap]).astype('f4'); np.savez_compressed(fil, a=arr); return arr  # allt förmultiplicerat med alfan

gam = np.dstack([lin(np.asarray(Image.open(f'{P}/blad.webp').convert('RGBA'), 'f4') / 255)[..., :3], np.asarray(Image.open(f'{P}/blad_nor.webp').convert('RGB'), 'f4') / 255, np.asarray(Image.open(f'{P}/blad.webp').convert('RGBA'), 'f4')[..., 3:] / 255]).astype('f4'); gam[..., :6] *= gam[..., 6:]
A0 = json.load(open(f'{ROT}/src/varld/vaxter/atlas.json')); g = lambda n: gam[round(A0[n]['y'] * 2560):][:C, round(A0[n]['x'] * 2048):][:, :C].copy()
ny = nya(); n_ = lambda x, y: ny[y * C:y * C + C, x * C:x * C + C].copy(); tom = lambda: np.zeros((C, C, 7), 'f4')
farga = lambda c, m, f=None: np.dstack([(c[..., :3] @ np.array([.3, .6, .1]))[..., None] * np.array(m) if f is None else c[..., :3] * f, c[..., 3:]]).astype('f4')
def vriden(c, s, v):
    """Kvisten skalad och vriden v radianer moturs. Normalernas riktning vrids med."""
    m = max(8, round(C * s)); q = np.dstack([np.asarray(Image.fromarray(c[..., k]).resize((m, m), Image.BOX if s < .5 else Image.BILINEAR).rotate(math.degrees(v), Image.BILINEAR, expand=True)) for k in range(7)]); a = q[..., 6]; x, y = q[..., 3] * 2 - a, q[..., 4] * 2 - a
    q[..., 3], q[..., 4] = (x * math.cos(v) - y * math.sin(v) + a) / 2, (x * math.sin(v) + y * math.cos(v) + a) / 2; return q
def klistra(d, q, x, y, djup=1., ton=1., runt=False, lut=0.):
    """Lägger q med mitten i (x, y). djup 0..1 mörkar skuggan. lut = hur mycket hela kvisten får vicka, så att den fångar ljuset olika."""
    h, b = q.shape[:2]; i, j = np.arange(h) + round(y - h / 2), np.arange(b) + round(x - b / 2); q = q.copy(); q[..., :3] *= ton; q[..., 5] *= djup; q[..., 3:5] += q[..., 6:] * np.array([r(-lut, lut), r(-lut, lut)]) if lut else 0; H, B = d.shape[:2]
    if runt: i %= H; j %= B
    else: vi, vj = (i >= 0) & (i < H), (j >= 0) & (j < B); q = q[vi][:, vj]; i, j = i[vi], j[vj]
    ix = np.ix_(i, j); d[ix] = d[ix] * (1 - q[..., 6:]) + q
def fast(d, q, x, y, v, s, **k):
    """Som klistra, men (x, y) är kvistens fäste."""
    l = C * s * .48; klistra(d, vriden(q, s, v), x - math.sin(v) * l, y - math.cos(v) * l, **k)

kant = lambda d: d * np.clip(np.minimum(np.arange(C), C - 1 - np.arange(C)) / 10 - .3, 0, 1)[None, :, None].astype('f4')
hack = [g(f'hack{i}') for i in (1, 2, 3)]; vupp = [g('vupp1'), g('vupp2')]; vhang = [g('vhang1'), g('vhang2')]; rost = lambda c: farga(c, np.array([.72, .335, .15]) * 1.15)
grabrun = lambda c: farga(c, np.array([1.32, 1.12, .9]))  # björkens rödbruna ris blir gråbrunt
def kal(nr):  # kal, klippt häck: fina upprätta kvistar tätt ihop
    d = tom()
    for i in range(9): k = i % 3; fast(d, vhang[(i + nr) % 2] if k else vupp[(i + nr) % 2], C * (.5 + r(-.13, .13)), C * .995, r(-.1, .1), r(.8, .98) if k else r(.86, .98), djup=.6 + .4 * i / 8, ton=np.array([1.3, 1.22, 1.12]) * r(.8, 1.35))
    return grabrun(kant(d))
def sma(nr):  # liguster, buxbom och andra småbladiga: glesa småkvistar huller om buller, så att kortets form aldrig syns
    d = tom(); L = [(x, y) for y in range(4) for x in range(4)]; rng.shuffle(L)
    for i, (x, y) in enumerate(L[:13]): t = i / 12; klistra(d, vriden(hack[(i + nr) % 3], r(.27, .4), r(-1.5, 1.5)), C * (.16 + x * .227 + r(-.05, .05)), C * (.16 + y * .227 + r(-.05, .05)), djup=.35 + .65 * t, ton=r(.6, 1.35), lut=.28)
    return kant(d)
def tuja(nr):  # klippt tuja: flera små solfjädrar över varandra, mest uppåt
    d = tom(); L = [(x, y) for y in range(4) for x in range(4)]; rng.shuffle(L)
    for i, (x, y) in enumerate(L[:14]): t = i / 13; klistra(d, vriden(n_((i + nr) % 2, 0), r(.34, .5), r(-1.0, 1.0)), C * (.17 + x * .22 + r(-.05, .05)), C * (.17 + y * .22 + r(-.05, .05)), djup=.35 + .65 * t, ton=r(.65, 1.35), lut=.26)
    return kant(d)
def lov(nr):  # lövträd: en ojämn solfjäder av smågrenar med luft emellan
    d = tom(); fast(d, vriden(vupp[nr], 1, 0)[:C, :C], C * .5, C * .99, 0, .85, djup=.6, ton=.7); G = []
    for i in range(7):
        a = -1.05 + i * .35 + r(-.14, .14); l = C * r(.5, .98) * (1.05 - abs(a) * .28); x0, y0 = C * .5, C * (.97 - .22 * (i % 2))
        for k in range(6): t = .28 + .72 * k / 5; G.append((x0 - math.sin(a) * l * t * .72, y0 - math.cos(a) * l * t * .9, a + (r(.35, 1.1) * (1 if k % 2 else -1) if k < 5 else 0)))
    rng.shuffle(G)
    for i, (x, y, v) in enumerate(G): fast(d, hack[(i + nr) % 3], x, y + C * .06, v, r(.15, .23), djup=.35 + .65 * i / len(G), ton=r(.6, 1.35), lut=.28)
    return kant(d)
def glest(nr):  # kalt lövträd
    d = tom()
    for i in range(4): v = (-.78, -.24, .3, .82)[i] + r(-.1, .1); fast(d, vupp[(i + nr) % 2], C * (.5 - v * .06), C * .995, v, r(.62, .78) if abs(v) > .5 else r(.8, .98), ton=r(1.0, 1.4))
    return grabrun(kant(d))
vand = lambda c: np.dstack([c[:, ::-1, :3], c[:, ::-1, 6:] - c[:, ::-1, 3:4], c[:, ::-1, 4:]])
halm = lambda c: farga(c, np.array([1.55, 1.12, .52]))
# Ordningen är artens nummer i koden (moduler.ts). `kal` = tunna kvistar som läses skarpare. m = kvistens höjd i meter.
ARTER = [('hack', .2, 0, [hack[0], hack[2]]), ('brun', .2, 0, [rost(hack[0]), rost(hack[2])]), ('kal', .5, 1, [kal(0), kal(1)]), ('tuja', .2, 0, [tuja(0), tuja(1)]), ('sma', .2, 0, [sma(0), sma(1)]), ('barr', .3, 0, [n_(2, 0), n_(3, 0)]), ('tall', .42, 0, [n_(0, 1), n_(1, 1)]),
         ('buske', .26, 0, [g('buske1'), g('buske2')]), ('silver', .3, 0, [g('silver'), vand(g('silver'))]), ('rod', .26, 0, [farga(g('buske1'), [1.0, .13, .16]), farga(g('buske2'), [.8, .11, .17])]), ('bjork', .85, 0, [g('bjork1'), g('bjork2')]), ('bjorkkal', .7, 1, [g('vhang1'), g('vhang2')]),
         ('lov', .6, 0, [lov(0), lov(1)]), ('lovkal', .5, 1, [glest(0), glest(1)]), ('stra', .5, 1, [g('stra'), vand(g('stra'))]), ('halm', .5, 1, [halm(g('stra')), halm(vand(g('stra')))])]
def halv(a): return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
def spara(A, namn, q1, q2, alfa=True):
    a = A[..., 6]; k = lambda x: fyll(x / np.maximum(a, 1e-4)[..., None] * (a > .02)[..., None], np.where(a > .02, a, 0)); sp = lambda x, n, q: Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype('u1')).save(f'{P}/{n}', quality=q, method=6, exact=True)
    f = ts(k(A[..., :3])); sp(np.dstack([f, a]) if alfa else f, f'{namn}.webp', q1); sp(k(A[..., 3:6]), f'{namn}_nor.webp', q2); Image.fromarray((np.clip(ts(k(A[..., :3]) * (.4 + .6 * k(A[..., 5:6]))) * a[..., None] + .6 * (1 - a[..., None]), 0, 1) * 255).astype('u1')).save(f'{ARB}/{namn}.png')
A = np.concatenate([np.concatenate([halv(c) for _, _, _, v in ARTER[i:i + 2] for c in v], 1) for i in range(0, 16, 2)]); meta = []
for namn, m, tunn, v in ARTER:
    # Hur mycket alfan måste skärpas per mipnivå för att lika mycket av kortet ska klara alfatestet
    u = np.concatenate([halv(c)[..., 6] for c in v], 1); mal = (u > .5).mean(); q, tal, vikt = u, 0., 0.
    for k in range(1, 5): q = halv(q); tal += k * (min(3., .5 / max(.05, float(np.quantile(q, 1 - mal)))) - 1); vikt += k * k
    meta.append(dict(namn=namn, m=m, kal=tunn, t=round(max(0., tal / vikt), 3), tackning=round(float(mal), 2)))
spara(A, 'gata', 88, 84); json.dump(meta, open(f'{ROT}/src/varld/gata/vaxter/arter.json', 'w'), indent=1); print(meta)

# --- Täta häckytor, 1 x 1 m, två i bredd: hack, brun / kal, tuja / sma, barr. Speglas i kanterna av materialet ---
def yta(celler, m, antal, upp, ton=(.72, 1.25), botten=(.03, .03, .02), bl=(.8, 1.15)):
    d = np.zeros((C, C, 7), 'f4'); d[..., :3] = botten; d[..., 3:5] = .5; d[..., 5] = .05; d[..., 6] = 1
    K = [[vriden(c, m * r(*bl), v + r(-.1, .1)) for v in np.linspace(-upp, upp, 11)] for c in celler for _ in range(2)]
    for i in range(antal): t = i / antal; q = K[int(r(0, len(K)))][int(r(0, 11))]; klistra(d, q, r(0, C), r(0, C), djup=.12 + .88 * t ** 1.5, ton=r(*ton), runt=True)
    return d
Y = [yta(ARTER[0][3], .15, 900, 2.0), yta(ARTER[1][3], .15, 900, 2.6, botten=(.03, .02, .012)), yta(ARTER[2][3], .4, 420, .75, botten=(.022, .017, .013)), yta(ARTER[3][3], .15, 950, 1.5), yta(ARTER[4][3], .16, 850, 1.8), yta(ARTER[5][3], .2, 700, 1.7)]
spara(np.concatenate([np.concatenate(Y[i:i + 2], 1) for i in (0, 2, 4)]), 'hackyta', 84, 80, False)
