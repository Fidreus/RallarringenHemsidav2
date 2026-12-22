"""Fotograferar träd till kort för skogsridån. Granar och tallar: Poly Haven fir_tree_01 och pine_tree_01 (CC0). Björk och rundkronigt: trad.py.
  python verktyg/vaxter/skog.py <arbetsmapp> <mapp med fir_tree_01/ och pine_tree_01/ (blend, 1k)>
Ger public/tillgangar/vaxter/skog.webp (färg med inbakad skugga + alfa) och skog_nor.webp, samt mått i src/varld/vaxter/skogkort.json."""
import json, math, os, sys
import bpy, numpy as np, OpenEXR
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__)); import trad
ROT = trad.ROT; ARB, PH = sys.argv[1:3]; os.makedirs(ARB, exist_ok=True); PX, PY = 256, 512
def scen():
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 3
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = PX, PY, 100; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'; sc.view_settings.exposure = 0
    sc.render.image_settings.media_type = 'MULTI_LAYER_IMAGE'; sc.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; sc.render.image_settings.color_depth = '32'
    sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 3; sc.cycles.transparent_max_bounces = 160; sc.view_layers[0].use_pass_normal = True; sc.view_layers[0].use_pass_diffuse_color = True
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    c = bpy.data.cameras.new('k'); c.type = 'ORTHO'; c.clip_end = 500; k = bpy.data.objects.new('k', c); sc.collection.objects.link(k); sc.camera = k
    return sc, k
def ta(sc, k, namn, hojd, az, mitt=(0, 0)):
    k.data.ortho_scale = hojd; k.data.sensor_fit = 'VERTICAL'; a = math.radians(az); k.location = (mitt[0] + 100 * math.sin(a), mitt[1] - 100 * math.cos(a), hojd / 2 - .02 * hojd); k.rotation_euler = (math.pi / 2, 0, a)
    sc.render.filepath = f'{ARB}/{namn}.exr'
    if not os.path.exists(sc.render.filepath): bpy.ops.render.render(write_still=True)
    f = OpenEXR.File(sc.render.filepath); K = f.channels()
    print(namn, 'klar', flush=True)
    def h(l, komp): 
        for n, c in K.items():
            if l in n and len(getattr(c, 'pixels').shape) == 3: return c.pixels
        if not any(l in n for n in K): return np.zeros((PY, PX, len(komp)))  # saknas passet räcker den beräknade normalen
        return np.stack([next(c.pixels for n, c in K.items() if l in n and n.endswith('.' + q)) for q in komp], -1)
    rgb, n, d = h('Combined', 'RGBA'), h('Normal', 'XYZ'), h('Diffuse Color', 'RGB')
    c, s = math.cos(a), math.sin(a); nx, ny, nz = n[..., 0], n[..., 1], n[..., 2]; return rgb, np.stack([nx * c + ny * s, nz, nx * s - ny * c], -1), d
bilder = {}
for m, kort in (('fir_tree_01', 'gran'), ('pine_tree_01', 'tall')):
    bpy.ops.wm.open_mainfile(filepath=f'{PH}/{m}/{m}.blend', use_scripts=False); sc, k = scen()
    huvud = bpy.data.objects[m + '_geometry_nodes']
    for o in sc.objects: o.hide_render = o is not huvud and o is not k
    huvud.location = (0, 0, 0); H = 20.2 if kort == 'gran' else 22
    for j, az in enumerate((0, 110, 235)): bilder[f'{kort}{j + 1}'] = (*ta(sc, k, f'{kort}{j + 1}', H, az), H)
ATLAS = json.load(open(f'{ROT}/src/varld/vaxter/atlas.json')); g = np.random.default_rng(3)
def material(namn, farg=None):
    m = bpy.data.materials.new(namn); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; n.clear(); ut = n.new('ShaderNodeOutputMaterial'); d = n.new('ShaderNodeBsdfDiffuse')
    if farg == 'attr': a = n.new('ShaderNodeVertexColor'); a.layer_name = 'f'; l.new(a.outputs[0], d.inputs[0]); l.new(d.outputs[0], ut.inputs[0]); return m
    t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{ROT}/public/tillgangar/vaxter/blad.webp', check_existing=True); t.image.alpha_mode = 'CHANNEL_PACKED'
    tr, mx, tl, m2 = n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeBsdfTranslucent'), n.new('ShaderNodeMixShader'); m2.inputs[0].default_value = .35
    l.new(t.outputs[0], d.inputs[0]); l.new(t.outputs[0], tl.inputs[0]); l.new(d.outputs[0], m2.inputs[1]); l.new(tl.outputs[0], m2.inputs[2]); l.new(t.outputs[1], mx.inputs[0]); l.new(tr.outputs[0], mx.inputs[1]); l.new(m2.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], ut.inputs[0]); return m
def nat(namn, v, f, mat, uv=None, farg=None):
    me = bpy.data.meshes.new(namn); me.from_pydata((v[:, [0, 2, 1]] * [1, -1, 1]).tolist(), [], f.tolist()); me.materials.append(mat)
    if uv is not None: me.uv_layers.new().data.foreach_set('uv', uv[f.reshape(-1)].ravel().astype('f4'))
    if farg is not None: me.color_attributes.new('f', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[farg, np.ones(len(farg))].ravel().astype('f4'))
    o = bpy.data.objects.new(namn, me); bpy.context.scene.collection.objects.link(o); return o
for namn, sommar, vinter, H, azs in (('bjork1', ('bjork1', 'bjork2'), ('vhang1', 'vhang2'), 17.6, (0, 120)), ('bjork2', ('bjork1', 'bjork2'), ('vhang1', 'vhang2'), 13.8, (40,)), ('rund', ('lonn1', 'lonn2'), ('vupp1', 'vupp2'), 11.6, (0, 140))):
    s, K = trad.bygg(namn); v = np.concatenate(s.v); i = np.concatenate([np.concatenate(q) for q in s.i if q]).reshape(-1, 3); rad = np.concatenate(s.rad)
    vit = np.clip((rad - .02) / .03, 0, 1)[:, None] if 'bjork' in namn else np.zeros((len(v), 1)); br = g.normal(1, .12, (len(v), 1)); bark = np.array([.07, .05, .042]) * (1 - vit) + np.array([.55, .53, .49]) * vit * (.4 + .6 * np.clip(v[:, 1:2] / 1.5, 0, 1)); bark = np.clip(bark * br, 0, 1)
    for arstid, celler in (('s', sommar), ('v', vinter)):
        bpy.ops.wm.read_factory_settings(use_empty=True); sc, k = scen(); nat('stam', v, i, material('bark', 'attr'), farg=bark)
        n = len(K['p']) if arstid == 's' else int(len(K['p']) * .5); KK = {q: w[:n] for q, w in K.items()}; c = [ATLAS[celler[q % 2]] for q in range(n)]; asp = np.array([q['m'] / q['mh'] for q in c]); L = KK['l'][:, None]
        q = np.stack([KK['p'] + KK['x'] * (a * .5 * asp)[:, None] * L + KK['y'] * b * L for a, b in ((-1, 0), (1, 0), (1, 1), (-1, 1))], 1).reshape(-1, 3)
        uv = np.stack([np.stack([[z['x'] + a * z['b'], 1 - z['y'] - z['h'] * (1 - b)] for z in c]) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))], 1).reshape(-1, 2)
        nat('kort', q, np.arange(n * 4).reshape(n, 4), material('blad'), uv=uv)
        for j, az in enumerate(azs): bilder[f'{namn}{arstid}{j + 1}'] = (*ta(sc, k, f'{namn}{arstid}{j + 1}', H, az), H)
from blad_fyll import fyll
W = 8; rader = math.ceil(len(bilder) / W); A = np.zeros((rader * PY, W * PX, 4)); N = np.zeros((rader * PY, W * PX, 3)); N[:] = [.5, .5, 1]; meta = {}
for j, (namn, (rgb, n, d, H)) in enumerate(bilder.items()):
    x, y = j % W * PX, j // W * PY; a = rgb[..., 3]; c = rgb[..., :3] / np.maximum(a, 1e-3)[..., None]
    kol = np.linspace(-1, 1, PX); rad = np.array([np.average(np.abs(kol), weights=r + 1e-6) * 2 for r in a]); rad = np.convolve(np.pad(rad, 12, 'edge'), np.ones(25) / 25, 'valid')
    ax = np.clip(kol[None] / np.maximum(rad[:, None], .06), -1, 1); an = np.stack([ax * .85, np.full_like(ax, .38), np.sqrt(np.maximum(.05, 1 - ax ** 2 * .72))], -1); nn = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-3); nn = an + nn * .55; nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    A[y:y + PY, x:x + PX, :3] = fyll(c * (a > .03)[..., None], np.where(a > .03, a, 0)); A[y:y + PY, x:x + PX, 3] = a; N[y:y + PY, x:x + PX] = nn * .5 + .5
    meta[namn] = dict(x=x / (W * PX), y=y / (rader * PY), b=1 / W, h=1 / rader, m=H / 2, mh=H)
ts = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.clip(x, 0, 1) ** (1 / 2.4) - .055); P = f'{ROT}/public/tillgangar/vaxter'
A[..., :3] = ts(A[..., :3]); sp = lambda a, n, q: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(f'{P}/{n}', quality=q, method=6, exact=True); sp(A, 'skog.webp', 86); sp(N, 'skog_nor.webp', 82)
json.dump(meta, open(f'{ROT}/src/varld/vaxter/skogkort.json', 'w'), indent=1); a = A[..., 3:]; Image.fromarray(((A[..., :3] * a + .72 * (1 - a)) * 255).astype('u1')).save(f'{ARB}/koll.png')
