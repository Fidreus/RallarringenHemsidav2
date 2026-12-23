"""
Bilder av gokartarna med Cycles.
gokart_portratt.py portratt utmapp [rav,alg] [jul]   förarnas porträtt till menyn: 256 px webp med genomskinlig bakgrund, dag och jul
gokart_portratt.py visa ut.png rav,alg fram|bak|sida|sned|ansikte [luva] [vast] [kopp] [lag] [px=480] [prov=24]    snabb titt på modellen
"""
import re
import sys
import bpy
import numpy as np
import gokart_forare as F
import gokart_kart as K
from mjukform import GLES, summa

FARGER = {m[0]: (K.lin(m[1]), K.lin(m[2])) for m in re.findall(r"(\w+): \{ namn: .*?farg: '(#\w+)', farg2: '(#\w+)'", open(__file__.rsplit('/verktyg', 1)[0] + '/src/spel/gokart/typer.ts').read())}


def material():
    m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'farg'; d = t.nodes.new('ShaderNodeVertexColor'); d.layer_name = 'yta'; s = t.nodes.new('ShaderNodeSeparateColor')
    t.links.new(a.outputs[0], b.inputs['Base Color']); t.links.new(d.outputs[0], s.inputs[0]); t.links.new(s.outputs[0], b.inputs['Roughness']); t.links.new(s.outputs[1], b.inputs['Metallic']); e = t.nodes.new('ShaderNodeMath'); e.operation = 'MULTIPLY'; e.inputs[1].default_value = 1.5; t.links.new(s.outputs[2], e.inputs[0]); t.links.new(e.outputs[0], b.inputs['Emission Strength']); t.links.new(a.outputs[0], b.inputs['Emission Color']); return m


def ob(b, namn, mat, plats=(0, 0, 0), vrid=0.):
    f1, f2 = FARGER[namn]; f = b.stil[:, :3].copy()
    for k, c in ((1, f1), (2, f2)): i = b.stil[:, 6] == k; f[i] = f[i] * np.array(c)
    v = b.v[:, [0, 2, 1]] * (1, -1, 1); n = b.n[:, [0, 2, 1]] * (1, -1, 1); me = bpy.data.meshes.new('k'); me.from_pydata(v.tolist(), [], b.t.tolist()); me.normals_split_custom_set_from_vertices(n.tolist())
    for nm, a in (('farg', np.c_[f, np.ones(len(f))]), ('yta', np.c_[b.stil[:, 3:5], b.stil[:, 7] == 1, np.ones(len(f))])): c = me.color_attributes.new(nm, 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', a.astype(np.float32).ravel())
    me.materials.append(mat); o = bpy.data.objects.new('k', me); o.location = (plats[0], -plats[2], plats[1]); o.rotation_euler = (0, 0, vrid); bpy.context.scene.collection.objects.link(o); return o


def scen(px, prov, genomskinlig, hojd=None):
    s = bpy.context.scene; [bpy.data.objects.remove(o) for o in list(s.objects)]; s.render.engine = 'CYCLES'; s.cycles.samples = prov; s.cycles.use_denoising = True; s.cycles.max_bounces = 5; s.render.resolution_x, s.render.resolution_y = px, hojd or px; s.render.film_transparent = genomskinlig; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.render.threads_mode = 'FIXED'; s.render.threads = 2
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .74, .92, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
    def ljus(typ, l, rikt, styrka, farg, strl):
        d = bpy.data.lights.new('l', typ); d.energy = styrka; d.color = farg; setattr(d, 'angle' if typ == 'SUN' else 'size', strl); o = bpy.data.objects.new('l', d); o.location = l; o.rotation_euler = rikt; s.collection.objects.link(o)
    ljus('SUN', (0, 0, 5), (.75, .1, .75), 4.2, (1, .93, .82), .12); ljus('SUN', (0, 0, 5), (1.1, 0, -2.2), 1.3, (.8, .9, 1), .5); return s


def kamera(s, fran, mot, bildvinkel):
    from mathutils import Vector
    g = lambda p: Vector((p[0], -p[2], p[1])); c = bpy.data.cameras.new('c'); c.angle = np.radians(bildvinkel); o = bpy.data.objects.new('c', c); o.location = g(fran); o.rotation_euler = (g(mot) - g(fran)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o); s.camera = o


def nat(namn, grov=False, luva=False, vast=False, kopp=False, kart=True, sprot=True, svans=True):
    GLES[0] = .80 if grov else .97  # som i gokart_bygg.py
    dolj = [K.B[x] for x, pa in (('luva1', luva), ('luva2', luva), ('vast', vast), ('antenn1', sprot), ('antenn2', sprot), *((f'svans{i}', svans) for i in (1, 2, 3))) if not pa]; l = F.forare(namn, grov)[0] + ([K.nummer(F.ORDNING.index(namn) + 1, grov)] if kart else [])
    if kart: nat.k = getattr(nat, 'k', None) or K.kart(grov); l = l + nat.k + ([K.kopp(grov).matris(None, (0, 1.62, .15))] if kopp else [])
    return summa([b for b in l if not np.isin(b.ben[:, 0], dolj).all()])


if __name__ == '__main__':
    if sys.argv[1] == 'portratt':
        from PIL import Image
        import os, tempfile
        for n in F.ORDNING if len(sys.argv) < 4 else sys.argv[3].split(','):
            for jul in (False, True) if 'jul' not in sys.argv else (True,):
                s = scen(512, 96, True); b = nat(n, luva=jul, sprot=False, svans=n != 'rav'); ob(b, n, material()); m = F.Matt(n); hog = n == 'alg'
                kamera(s, (-.62, 1.12, -1.75), (-.055 if hog else .015, .985 if hog else .945, .10), 35 if hog else 27); s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; f = f'{tempfile.gettempdir()}/portratt_{os.getpid()}.png'; s.render.filepath = f; bpy.ops.render.render(write_still=True)
                ut = f'{sys.argv[2]}/{n}{"_jul" if jul else ""}.webp'; bild = Image.open(f).convert('RGBA').resize((256, 256), Image.LANCZOS); bild.save(ut, quality=86, method=6, alpha_quality=90); os.remove(f); print(ut, os.path.getsize(ut))
    else:
        ut, vilka, vy, *val = sys.argv[2:]; vilka = vilka.split(','); tal = dict(v.split('=') for v in val if '=' in v); px = int(tal.get('px', 480)); s = scen(px * len(vilka) if len(vilka) > 1 else px, int(tal.get('prov', 24)), False, px); mat = material(); g = bpy.data.meshes.new('g'); g.from_pydata([(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)]); gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.10, .10, .11, 1); g.materials.append(gm); s.collection.objects.link(bpy.data.objects.new('g', g))
        w = 1.75
        for i, n in enumerate(vilka): b = nat(n, 'lag' in val, 'luva' in val, 'vast' in val, 'kopp' in val); print(n, len(b.t), 'trianglar'); ob(b, n, mat, ((i - (len(vilka) - 1) / 2) * w, 0, 0))
        fran, mot, fov = dict(fram=((-.9, 1.25, -3.4), (0, .62, 0), 32), bak=((.7, 1.75, 3.6), (0, .68, 0), 32), sida=((3.7, 1.0, .1), (0, .62, 0), 32), sned=((-2.4, 1.5, -2.6), (0, .6, 0), 32), ansikte=((-.55, 1.12, -1.9), (0, .92, .05), 28), nacke=((.9, 1.5, 1.9), (0, .85, .3), 32), ovan=((.0, 4.2, .6), (0, .3, 0), 30))[vy]; k = 1 if len(vilka) == 1 else 1.05
        kamera(s, tuple(np.array(fran) * (k if len(vilka) == 1 else 1) + (0, 0, 0)), mot, fov if len(vilka) == 1 else 2 * np.degrees(np.arctan(np.tan(np.radians(fov / 2)) * len(vilka) * 1.02))); s.render.filepath = ut; bpy.ops.render.render(write_still=True)
