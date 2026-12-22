"""Placerar träden på avstånd (skog.json) ur data/karta.json: skogar, rader längs gång- och bilvägar och enstaka träd, aldrig i hus eller vägar. Behöver shapely.
Rader: [sort, x, z, höjd] i världskoordinater. g = gran, t = tall, b = björk, r = rundkronigt."""
import json, math, os
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.prepared import prep
ROT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); K = json.load(open(f'{ROT}/data/karta.json')); g = np.random.default_rng(66); ut = []
B = dict(residential=3.3, tertiary=4.2, unclassified=3.2, service=2.6, cycleway=1.7, path=1.4, footway=1.2, pedestrian=2.5, platform=2, steps=1.5)
hus = unary_union([Polygon(b['kontur']).buffer(0) for b in K['byggnader']]); vag = unary_union([LineString(v['linje']).buffer(B.get(v['slag'], 2)) for v in K['vagar'] if len(v['linje']) > 1 and not v.get('tunnel')])
park = unary_union([Polygon(y['kontur']).buffer(0) for y in K['ytor'] if y['slag'] in ('parking', 'playground')]); hinder = unary_union([hus.buffer(2.6), vag.buffer(1.3), park.buffer(1)]); HI = prep(hinder)
hem = Point(-55, 25); bost = unary_union([Polygon(y['kontur']).buffer(0) for y in K['ytor'] if y['slag'] == 'residential']); BO = prep(bost)
tagna = {}
def fri(x, z, m):
    if HI.contains(Point(x, z)): return False
    i, j = int(x // 4), int(z // 4)
    for a in range(i - 2, i + 3):
        for b in range(j - 2, j + 3):
            for (p, q) in tagna.get((a, b), ()):
                if math.hypot(p - x, q - z) < m: return False
    tagna.setdefault((i, j), []).append((x, z)); return True
def satt(s, x, z, h, m=2.2):
    if fri(x, z, m): ut.append([s, round(x, 1), round(z, 1), round(h, 1)]); return True
H = dict(g=(13, 24), t=(14, 23), b=(9, 17), r=(6, 11))
def slag(p): return ['g', 't', 'b', 'r'][g.choice(4, p=p)]
def skog(poly, tat, p, djup=26):
    """Skog: bara randen ut till `djup` meter in behövs för att den ska se tät ut."""
    poly = poly.buffer(-1.5)
    if poly.is_empty: return
    inre = poly.buffer(-djup); rand = poly.difference(inre); x0, y0, x1, y1 = rand.bounds; R = prep(rand); n = int(rand.area * tat * (x1 - x0) * (y1 - y0) / rand.area)
    for _ in range(n):
        x, z = g.uniform(x0, x1), g.uniform(y0, y1)
        if R.contains(Point(x, z)): s = slag(p); satt(s, x, z, g.uniform(*H[s]) * (.75 if g.random() < .2 else 1), 2.4)
for y in K['ytor']:
    if y['slag'] in ('forest', 'wood'): skog(Polygon(y['kontur']).buffer(0), .075, [.52, .24, .18, .06])
# Skogen öster och sydost om den långa vägen (finns i översiktsfotot men inte som yta i kartan)
ost = Polygon([(118, 5), (150, -25), (215, -35), (330, -20), (330, 330), (70, 330), (95, 190), (75, 130), (92, 60)]); skog(ost.difference(hus.buffer(9)), .06, [.55, .25, .15, .05], 34)
# Ring som stänger horisonten bakom allt
for r0, r1, n in ((300, 350, 900),):
    for _ in range(n):
        a, r = g.uniform(0, 2 * math.pi), g.uniform(r0, r1); s = slag([.45, .25, .22, .08]); satt(s, -40 + r * math.cos(a), 20 + r * math.sin(a), g.uniform(*H[s]), 3)
# Rader av unga träd längs gångvägarna (översiktsfotot: utmed den raka gångvägen i öster)
for v in K['vagar']:
    if v['slag'] in ('path', 'cycleway', 'footway') and len(v['linje']) > 1:
        l = LineString(v['linje'])
        if l.length < 60 or l.distance(hem) > 210: continue
        for d in np.arange(6, l.length, 11):
            p, q = l.interpolate(d), l.interpolate(min(l.length, d + 1)); nx, nz = -(q.y - p.y), q.x - p.x; m = math.hypot(nx, nz) + 1e-6; s = 1 if g.random() < .8 else -1; o = s * g.uniform(3.2, 5.2)
            if g.random() < .8: satt('b' if g.random() < .7 else 'r', p.x + nx / m * o + g.normal(0, .8), p.y + nz / m * o + g.normal(0, .8), g.uniform(6, 11), 4)
# Sly och tallar på slänterna mot de stora vägarna
for v in K['vagar']:
    if v['slag'] == 'tertiary' and len(v['linje']) > 1:
        l = LineString(v['linje'])
        if l.distance(hem) > 260: continue
        for d in np.arange(0, l.length, 5):
            p = l.interpolate(d); a, o = g.uniform(0, 6.28), g.uniform(8, 26); x, z = p.x + o * math.cos(a), p.y + o * math.sin(a)
            if not BO.contains(Point(x, z)) and g.random() < .55: s = slag([.12, .2, .4, .28]); satt(s, x, z, g.uniform(3.5, 9) if s in 'br' else g.uniform(5, 14), 4)
# Trädgårdsträd: ett par per hus en bit bort
for b in K['byggnader']:
    c = Polygon(b['kontur']).centroid
    if b['slag'] not in ('house', 'residential', 'terrace', 'yes', 'apartments') or not 40 < c.distance(hem) < 330: continue
    for _ in range(2 if c.distance(hem) < 160 else 1):
        a, o = g.uniform(0, 6.28), g.uniform(11, 19); x, z = c.x + o * math.cos(a), c.y + o * math.sin(a)
        if g.random() < .6: s = slag([.06, .08, .3, .56]); satt(s, x, z, g.uniform(3.2, 7) if s in 'br' else g.uniform(6, 12), 5)
# Inget kort nära de detaljerade träden, triangeln eller tomten: där syns att de är platta
tri = Point(-50, 15); ut = [t for t in ut if Point(t[1], t[2]).distance(tri) > 42]; g.shuffle(ut)
ut.sort(key=lambda t: Point(t[1], t[2]).distance(hem)); json.dump([[t[0], float(t[1]), float(t[2]), float(t[3])] for t in ut], open(f'{ROT}/src/varld/vaxter/skog.json', 'w'), separators=(',', ':')); print(len(ut), 'träd', {k: sum(t[0] == k for t in ut) for k in 'gtbr'})
