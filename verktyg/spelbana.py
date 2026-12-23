"""Ritar gokartbanan uppifrån ur en fil från spelprovet: väggar, saker, bästa spåret och en förares spår.
  node verktyg/spelprov.mjs --karta .foto/spel/bana.json
  python3 verktyg/spelbana.py .foto/spel/bana.json .foto/spel/bana.png [--ruta x z bredd] [--px 1400] [--bild orto.jpg --hor -150 -240 --m 0.16]
--bild lägger banan över ett kartfoto (vänstra övre hörnet i meter och meter per bildpunkt). Fotot är bara till för att mäta mot."""
import argparse, json, math
from PIL import Image, ImageDraw, ImageFont
a = argparse.ArgumentParser(); a.add_argument('fran'); a.add_argument('till'); a.add_argument('--ruta', nargs=3, type=float); a.add_argument('--px', type=int, default=1400)
a.add_argument('--bild'); a.add_argument('--hor', nargs=2, type=float, default=[-150, -240]); a.add_argument('--m', type=float, default=.16); a.add_argument('--tyst', action='store_true', help='utan text')
A = a.parse_args(); D = json.load(open(A.fran)); B = D['bana']; P = B['punkter']
x0 = min(p['x'] for p in P); x1 = max(p['x'] for p in P); z0 = min(p['z'] for p in P); z1 = max(p['z'] for p in P)
X, Z, W = A.ruta or ((x0 + x1) / 2, (z0 + z1) / 2, max(x1 - x0, z1 - z0) + 34); N = A.px; q = N / W; F = ImageFont.load_default(13)
f = lambda x, z: ((x - X + W / 2) * q, (z - Z + W / 2) * q)
MARK = {'asfalt': (120, 122, 126), 'sten': (165, 160, 150), 'grus': (178, 166, 140), 'rabatt': (120, 104, 78), 'gras': (112, 140, 86)}
if A.bild:
    o = Image.open(A.bild).convert('RGB'); u, v = (X - W / 2 - A.hor[0]) / A.m, (Z - W / 2 - A.hor[1]) / A.m; bild = o.crop((round(u), round(v), round(u + W / A.m), round(v + W / A.m))).resize((N, N), Image.LANCZOS)
else:
    m = D['mark']; bild = Image.new('RGB', (m['nx'], m['nz'])); bild.putdata([MARK[m['slag'][int(c)]] for c in m['rutor']]); r = m['ruta']
    bild = bild.transform((N, N), Image.AFFINE, (1 / q / r, 0, (X - W / 2 - m['x0']) / r, 0, 1 / q / r, (Z - W / 2 - m['z0']) / r))
d = ImageDraw.Draw(bild)
def linje(l, farg, b=1, stangd=False): w = [f(*p[:2]) for p in l]; d.line(w + ([w[0]] if stangd else []), fill=farg, width=max(1, round(b)))
def prick(x, z, r, farg, kant=None): c = f(x, z); r = max(2, r * q); d.ellipse((c[0] - r, c[1] - r, c[0] + r, c[1] + r), fill=farg, outline=kant)
def lada(o, farg):
    c, s = math.cos(o['rikt']), math.sin(o['rikt']); h = lambda u, v: f(o['x'] + u * c - v * s, o['z'] - u * s - v * c); b, l = o['bredd'] / 2, o['langd'] / 2
    d.polygon([h(-b, -l), h(b, -l), h(b, l), h(-b, l)], fill=farg, outline='black'); d.line([h(-b, 0), h(0, l), h(b, 0)], fill='black', width=2)
kant = lambda t: [(p['x'] - p['tz'] * (p['hoger'] if t > 0 else -p['vanster']), p['z'] + p['tx'] * (p['hoger'] if t > 0 else -p['vanster'])) for p in P]
for t in (-1, 1): linje(kant(t), (250, 250, 250), 1, True)
FARG = {'hus': (200, 70, 40), 'hack': (30, 95, 35), 'mur': (90, 90, 90), 'staket': (240, 230, 200), 'halm': (240, 200, 60), 'grans': (255, 40, 90)}; TJ = {'hus': .15, 'hack': .45, 'mur': .15, 'staket': .05, 'halm': .3, 'grans': .05}
for w in B['vaggar']: linje([w['a'], w['b']], FARG[w['slag']], max(1.5, 2 * q * w.get('tjock', TJ[w['slag']])))
for w in B['vaggar']:
    if w['slag'] == 'grans': prick(*w['a'], .1, (255, 255, 255))
for s in B['stolpar']: prick(s['x'], s['z'], s['r'], {'trad': (80, 50, 25), 'lykta': (255, 255, 160), 'sten': (190, 190, 190), 'bil': (60, 60, 200), 'buske': (40, 130, 50)}.get(s['slag'], (20, 20, 20)), 'black')
for t in B['turbo']: lada(t, (60, 200, 255))
for r in B['ramper']: lada(r, (222, 184, 120))
linje([(p['x'], p['z']) for p in P], (255, 255, 255), 1, True)
for i, p in enumerate(P): # bästa spåret: röd = sakta, grön = full fart
    n = P[(i + 1) % len(P)]; g = max(0, min(1, (p['fart'] - 7) / 8)); linje([(p['x'] - p['tz'] * p['spar'], p['z'] + p['tx'] * p['spar']), (n['x'] - n['tz'] * n['spar'], n['z'] + n['tx'] * n['spar'])], (round(255 * (1 - g)), round(220 * g), 30), 3)
    if i % 5 == 0 and not A.tyst: d.text(f(p['x'] - p['tz'] * 4, p['z'] + p['tx'] * 4), str(round(p['s'])), fill='white', font=F, stroke_width=2, stroke_fill='black')
for s in D.get('spar', []): linje(s['punkter'], s.get('farg', 'blue'), 2)
for s in B['start']: lada({**s, 'bredd': 1.2, 'langd': 1.75}, (255, 255, 255))
for p in B['paket']: prick(p['x'], p['z'], .4, (190, 120, 50), 'white')
for l in B['losa']: prick(l['x'], l['z'], .3, {'kon': (255, 110, 0), 'kartong': (200, 160, 100), 'boll': (230, 40, 160), 'sopkarl': (30, 30, 30), 'snogubbe': (255, 255, 255)}[l['slag']], 'black')
for i, g in enumerate(B['gomda']): prick(*g, .5, (255, 0, 255), 'white'); d.text(f(*g), str(i + 1), fill='white', font=F, stroke_width=2, stroke_fill='black')
bild.save(A.till)
