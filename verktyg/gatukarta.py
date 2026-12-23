"""Gör data/gatukarta.json: den lilla kartan under "Hitta ditt hus", och en bra kameraplats för varje hus.
Kameran ställs helst på gatan, snett framför huset, där inget hus, träd eller hög häck står i vägen. Kräver shapely."""
import json, math, os
from shapely.geometry import Point, Polygon, LineString, box
from shapely.ops import unary_union
from shapely.strtree import STRtree
R = os.path.join(os.path.dirname(__file__), '..'); las = lambda n: json.load(open(f'{R}/data/{n}.json'))
G, K = las('gata'), las('karta')
hus = {h['nr']: h for h in G['husA'] + G['husB']}; ram = lambda p, X, Z: (p['o'][0] + X * p['s'] * p['ex'][0] + Z * p['ez'][0], p['o'][1] + X * p['s'] * p['ex'][1] + Z * p['ez'][1])
hel = lambda q: Polygon(q).buffer(0)

def kropp(h):
    """Husets delar sedda uppifrån."""
    if h['typ'] != 'A': return [hel(d['poly']) for d in h['delar']]
    p = h['plats']; r = lambda a, b, c, d: Polygon([ram(p, a, c), ram(p, b, c), ram(p, b, d), ram(p, a, d)]); g = h.get('garage', {}); D = [r(-.57, 10.54, -11.16, .77), r(-.77, 7.09, 0, 3.2)]
    if g.get('X0') is not None: D.append(r(g['X0'], .2, g['Z0'], g['Z1']))
    b = h.get('bakut')
    if b: D.append(r(b['X0'], b['X1'], -10.4 - b['djup'], -10))
    return D + [hel([ram(p, *q) for q in t['poly']]) for t in h.get('tillbyggt', [])]
form = {nr: unary_union(kropp(h)).buffer(.05).buffer(-.05) for nr, h in hus.items()}

# Vägen: linjerna i kartan runt husen
vag = unary_union([LineString(v['linje']).buffer(3.25, cap_style=2, join_style=1) for v in K['vagar'] if v.get('namn') == 'Rallarringen'])
mitt = unary_union([LineString(v['linje']) for v in K['vagar'] if v.get('namn') == 'Rallarringen'])
A = [G['gemensamt']] + G['tomter']
hack = [(LineString(q['linje']).buffer(q.get('bredd', 1) / 2 + .1), q['hojd']) for t in A for q in t.get('hackar', []) if len(q['linje']) > 1]
hack += [(LineString(q['linje']).buffer(.15), q['hojd']) for t in A for q in t.get('staket', []) + t.get('murar', []) if len(q['linje']) > 1]
trad = [(Point(q['x'], q['z']).buffer(max(.5, q['kronradie'] * (.95 if q['hojd'] < 6 else .55))), q['hojd']) for t in A for q in t.get('trad', [])]
busk = [(Point(q['x'], q['z']).buffer(q['radie']), q['hojd']) for t in A for q in t.get('buskar', [])]
hinder = hack + trad + busk; trd = STRtree([h[0] for h in hinder])

def kamera(nr):
    h = hus[nr]; f = form[nr]
    if h['typ'] == 'A': F = ram(h['plats'], 4.2, 1.5); n = h['plats']['ez']; garage = -1
    else:
        c = f.centroid; v = mitt.interpolate(mitt.project(c)); d = h['delar'][0]; (ax, az), (bx, bz) = d['nock']; l = math.hypot(bx - ax, bz - az); u = ((bx - ax) / l, (bz - az) / l)
        val = [u, (-u[0], -u[1]), (-u[1], u[0]), (u[1], -u[0])]; w = (v.x - c.x, v.y - c.y); n = max(val, key=lambda q: q[0] * w[0] + q[1] * w[1])
        ut = LineString([(c.x, c.y), (c.x + 60 * n[0], c.y + 60 * n[1])]).intersection(f.exterior if f.geom_type == 'Polygon' else f.boundary)
        F = max(ut.geoms if hasattr(ut, 'geoms') else [ut], key=lambda q: (q.x - c.x) * n[0] + (q.y - c.y) * n[1]); F = (F.x - n[0], F.y - n[1])
    andra = unary_union([form[k] for k in hus if k != nr]); bast = None; langd = 24 if h["typ"] == "C" else 14
    s = h['plats']['s'] if h['typ'] == 'A' else 1
    for hojd in (1.7, 3.2, 6):
        for g in range(-44, 45, 4):
            a = math.radians(g); r = (n[0] * math.cos(a) - n[1] * math.sin(a), n[0] * math.sin(a) + n[1] * math.cos(a))
            for i in range(20, 60):
                L = i * .5; p = Point(F[0] + r[0] * L, F[1] + r[1] * L)
                if andra.distance(p) < 2.5 or f.distance(p) < 6: continue
                sikt = LineString([p, F]); straff = 0
                if sikt.intersects(andra): continue
                for j in trd.query(p.buffer(1.4)):
                    if hinder[j][0].distance(p) < .9 and hinder[j][1] > hojd - .6: straff += 30
                kil = Polygon([p, (F[0] - n[1] * 4, F[1] + n[0] * 4), (F[0] + n[1] * 4, F[1] - n[0] * 4)])
                for j in trd.query(kil):
                    o = hinder[j][0].intersection(kil)
                    if o.is_empty: continue
                    t = p.distance(o) / L; siktlinje = hojd + (1.4 - hojd) * t
                    if hinder[j][1] > siktlinje: straff += min(14, 3 + o.area * (hinder[j][1] - siktlinje) * (1.6 - t))
                P = -straff - abs(L - langd) * .7 - abs(abs(g) - 20) * .22 - (0 if vag.contains(p) else 3) - (hojd - 1.7) * 2.2
                if bast is None or P > bast[0]: bast = (P, hojd, g, L, p)
    P, hojd, g, L, p = bast
    # Målet en bit upp på fasaden. Långt bort räcker en smalare vinkel
    return dict(fran=[round(p.x, 2), hojd, round(p.y, 2)], mot=[round(F[0], 2), 2.5 if h['typ'] == 'A' else 2, round(F[1], 2)], fov=round(min(58, math.degrees(2 * math.atan((5.4 if h['typ'] == 'A' else 5) / L)) + 6))), round(P, 1), g, L
ut = []
for nr in sorted(hus):
    k, P, g, L = kamera(nr); f = form[nr].simplify(.25); r = f if f.geom_type == 'Polygon' else max(f.geoms, key=lambda q: q.area); c = r.representative_point() if not r.contains(r.centroid) else r.centroid
    ut.append(dict(nr=nr, farg=hus[nr]['farger']['fasad'], form=[[round(v, 1) for v in q] for q in r.exterior.coords[:-1]], text=[round(c.x, 1), round(c.y, 1)], kam=k)); print(nr, P, g, L, k['fran'][1], end=' | ')
vagar = [[[round(a, 1) for a in p] for p in v['linje']] for v in K['vagar'] if v.get('namn') == 'Rallarringen']
json.dump(dict(_om='Skapad av verktyg/gatukarta.py', hus=ut, vagar=vagar), open(f'{R}/data/gatukarta.json', 'w'), ensure_ascii=False, separators=(',', ':')); print('\n', os.path.getsize(f'{R}/data/gatukarta.json') // 1024, 'kB')
