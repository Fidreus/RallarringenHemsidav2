"""Gör data/gatukarta.json: den lilla kartan under "Hitta ditt hus", och två kameraplatser för varje hus, en för breda och en för höga skärmar.
Varje tänkbar plats på gatan prövas med siktlinjer till husets väggar och tak mot allt som kan skymma: hus, bodar, häckar, buskar, träd, staket,
stolpar och julpynt. Det som står på gatan läses ur sidans egen kod, så kör om skriptet när något flyttats. Kräver shapely, numpy och node.
  python3 verktyg/gatukarta.py [--visa]     --visa skriver ut hur mycket av varje hus som syns och vad som skymmer"""
import json, math, os, subprocess, sys, tempfile
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); las = lambda n: json.load(open(f'{R}/data/{n}.json'))
G, K = las('gata'), las('karta'); VISA = '--visa' in sys.argv; TOMT = {t['nr']: t for t in G['tomter']}
hus = {h['nr']: h for h in G['husA'] + G['husB']}; ram = lambda p, X, Z: (p['o'][0] + X * p['s'] * p['ex'][0] + Z * p['ez'][0], p['o'][1] + X * p['s'] * p['ex'][1] + Z * p['ez'][1])
hel = lambda q: Polygon(q).buffer(0)

def kropp(h):
    """Husets delar sedda uppifrån."""
    if h['typ'] != 'A': return [hel(d['poly']) for d in h['delar']]
    p = h['plats']; r = lambda a, b, c, d: Polygon([ram(p, a, c), ram(p, b, c), ram(p, b, d), ram(p, a, d)]); g = h.get('garage') or {}; D = [r(-.57, 10.54, -11.16, .77), r(-.77, 7.09, 0, 3.2)]
    if g.get('X0') is not None: D.append(r(g['X0'], .2, g['Z0'], g['Z1']))
    # Nr 64, 66 och 68 är byggda för sig och har garaget bara i kartan
    if h.get('egen'): D += [hel(b['kontur']).buffer(.3, join_style=2) for b in K['byggnader'] if b.get('horTill') == h['nr']]
    b = h.get('bakut')
    if b: D.append(r(b['X0'], b['X1'], -10.4 - b['djup'], -10))
    return D + [hel([ram(p, *q) for q in t['poly']]) for t in h.get('tillbyggt', [])]
form = {nr: unary_union(kropp(h)).buffer(.05).buffer(-.05) for nr, h in hus.items()}

# --- Det som sidan själv räknar ut: växter, prylar, julpynt, marknivån och hur lågt kameran får vara (app/titta/hinder.ts) ---
X0, Z0, STEG, NX, NZ = -150, -170, .5, 581, 701
ur_koden = '''
import { createServer } from 'vite'
const [rot, lager, x0, z0, steg, nx, nz] = process.argv.slice(1).map((v, i) => (i < 2 ? v : Number(v)))
const v = await createServer({ root: rot, configFile: false, cacheDir: lager, logLevel: 'error', appType: 'custom', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, ws: false, hmr: false, watch: null } })
const hamta = (f) => v.ssrLoadModule('/src/' + f), { planera } = await hamta('varld/gata/vaxter/plan.ts'), { tradmatt } = await hamta('varld/gata/vaxter/moduler.ts'), { HINDER } = await hamta('varld/gata/prylar/hinder.ts')
const { PLATSER } = await hamta('varld/gata/jul/platser.ts'), { hojd } = await hamta('varld/gata/hojd.ts'), { begransaKamera } = await hamta('app/titta/hinder.ts'), { SOL } = await hamta('varld/ljus/himmel.ts'), { solriktning, tillVarld } = await hamta('varld/plats.ts')
const { GATLYKTA, KLOTBUSKE, BILAR } = await hamta('varld/tomt.ts'), { GRANPLATS } = await hamta('varld/mark/hojd.ts'), plan = planera(), trad = []
for (const [slag, { data }] of plan.ex) for (let i = 0; i < data.length; i += 16) {
  const [x, , z, , dx, dy] = data.slice(i, i + 6)
  if (slag === 'buske') trad.push({ slag, x, z, r: dx, h: dy }); else if (slag === 'gras') trad.push({ slag, x, z, r: dx, h: data[i + 7] })
  else if (!/hack|gavel|klot|kon|ort|sly/.test(slag)) { const m = tradmatt(slag); trad.push({ slag: 'trad', x, z, r: (dx / m.skala) * m.krona, h: (dy / m.skala) * m.hojd }) }
}
const mark = [], lagst = [], p = tillVarld(0, 0, 0), granen = tillVarld(GRANPLATS[0], 0, GRANPLATS[1])
// Det som är byggt för sig på nr 66
const eget = [{ slag: 'lykta', r: 0.1, ...GATLYKTA }, { slag: 'buske', ...KLOTBUSKE }, ...Object.values(BILAR).flatMap(({ x, z }) => [-1.3, 0, 1.3].map((d) => ({ slag: 'bil', x, z: z + d, r: 0.95, h: 1.3 })))]
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  const x = x0 + i * steg, z = z0 + j * steg, y = hojd(x, z); begransaKamera(p.set(x, y, z), true)
  mark.push(+y.toFixed(3)); lagst.push(Math.hypot(p.x - x, p.z - z) > 0.02 ? 99 : +(p.y - y).toFixed(2))
}
process.stdout.write(JSON.stringify({ raka: plan.raka.map(({ a, b, w, h }) => ({ a, b, w, h })), kroppar: plan.kroppar.map(({ x, z, r, y0, h, form }) => ({ x, z, r, y0, h, form })), trad, prylar: [...HINDER, ...eget.map((e) => { const q = tillVarld(e.x, 0, e.z); return { ...e, form: 'cirkel', x: q.x, z: q.z } })], jul: [...PLATSER, [0, 'gran', granen.x, granen.z, 7]], sol: solriktning(SOL.dag.azimut, SOL.dag.hojd).toArray(), mark, lagst }))
await v.close()'''
with tempfile.TemporaryDirectory() as lager:
    S = json.loads(subprocess.run(['node', '--input-type=module', '-e', ur_koden, R, lager, *map(str, (X0, Z0, STEG, NX, NZ))], cwd=R, check=True, capture_output=True, text=True).stdout)
mark, lagst = (np.array(S[k]).reshape(NZ, NX) for k in ('mark', 'lagst'))
def niva(x, z): u = np.clip((np.asarray(x) - X0) / STEG, 0, NX - 1.01); v = np.clip((np.asarray(z) - Z0) / STEG, 0, NZ - 1.01); i, j = u.astype(int), v.astype(int); a, b = u - i, v - j; return (mark[j, i] * (1 - a) + mark[j, i + 1] * a) * (1 - b) + (mark[j + 1, i] * (1 - a) + mark[j + 1, i + 1] * a) * b

# --- Allt som kan skymma, som väggar mellan två höjder: (kontur, från, till, hur tätt, vad) ---
HINDER = []
def hinder(p, y0, y1, tatt, vad): HINDER.append((list(p.exterior.coords), y0, y1, tatt, vad))
rund = lambda x, z, r: Point(x, z).buffer(r, 2)
for q in S['raka']: hinder(LineString([q['a'], q['b']]).buffer(q['w'] / 2, cap_style=2), 0, q['h'] + .06, 1, 'häck')
for q in S['kroppar']: hinder(rund(q['x'], q['z'], q['r'] * (.75 if q['form'] == 'kon' else .95)), q['y0'], q['y0'] + q['h'], 1, 'buske')
for q in S['trad'] + [dict(slag='trad' if s == 'trad' else 'buske', x=b['x'], z=b['z'], r=b.get('kronradie', b.get('radie')), h=b['hojd']) for nr in (64, 66, 68) for s in ('trad', 'buskar') for b in TOMT[nr].get(s, [])]:
    if q['slag'] == 'trad': hinder(rund(q['x'], q['z'], q['r'] * .85), max(.9, q['h'] * .3), q['h'], .8, 'träd'); hinder(rund(q['x'], q['z'], .22), 0, max(.9, q['h'] * .3), 1, 'stam')
    else: hinder(rund(q['x'], q['z'], q['r'] * .9), 0, q['h'], .9, 'buske')
for nr in (64, 66, 68):
    for q in TOMT[nr].get('hackar', []): hinder(LineString(q['linje']).buffer(q.get('bredd', 1) / 2, cap_style=2), 0, q['hojd'], 1, 'häck')
# En smal stolpe mitt för huset stör mer än den skymmer, så den räknas som bredare än den är
for q in S['prylar']:
    if q['h'] > .35: hinder(rund(q['x'], q['z'], max(.4 if q['slag'] in ('lykta', 'flaggstang') else .3, q['r'])) if q['form'] == 'cirkel' else (lambda c, s: LineString([(q['x'] - c, q['z'] - s), (q['x'] + c, q['z'] + s)]))(math.cos(q['v']) * q['l'] / 2, math.sin(q['v']) * q['l'] / 2).buffer(max(.05, q['b'] / 2), cap_style=2), 0, q['h'], 1, q['slag'])
JUL = {'gran': lambda m: (m * .27, m, 1), 'ren': lambda m: (.5 * m, 1.5 * m, .7), 'renbetar': lambda m: (.5 * m, 1.1 * m, .7), 'snogubbe': lambda m: (.45, 1.6, 1), 'ljustrad': lambda m: (.6, m, .4), 'brevlada': lambda m: (.35, 1.4, 1), 'bock': lambda m: (.35, m, .7)}
for _, slag, x, z, m, *_ in S['jul']:
    if slag in JUL: r, h, t = JUL[slag](m); hinder(rund(x, z, r), 0, h, t, 'jul: ' + slag)
for nr, t in TOMT.items():
    for b in t.get('bodar', []): hinder(hel(b['poly']), 0, b.get('nockhojd', b['hojd'] + (.1 if b['tak'] == 'platt' else .5)), 1, f'bod {nr}')
for nr, f in form.items():
    for p in getattr(f, 'geoms', [f]): hinder(p, 0, 5.4 if hus[nr]['typ'] == 'A' else 4.2, 1, f'hus {nr}')
for b in K['byggnader']:
    if b.get('nr') not in hus and b.get('horTill') not in hus: hinder(hel(b['kontur']), 0, 2.6 if b['slag'] == 'shed' else 5.4, 1, 'grannhus')
KANT = np.array([(*p, *q, y0, y1, t, i) for i, (P, y0, y1, t, _) in enumerate(HINDER) for p, q in zip(P, P[1:])]); KANT[:, 4:6] += niva((KANT[:, 0] + KANT[:, 2]) / 2, (KANT[:, 1] + KANT[:, 3]) / 2)[:, None]

mitt = unary_union([LineString(v['linje']) for v in K['vagar'] if v.get('namn') == 'Rallarringen'])
# Nr 2 till 6 ligger en bit från gatan, runt sin egen infart och sina gångar
infart = unary_union([mitt, *(LineString(v['linje']) for v in K['vagar'] if v['slag'] in ('service', 'footway') and all(-95 < x < -50 and 80 < z < 145 for x, z in v['linje']))])
def fram(nr):
    """Mitten av husets framsida och riktningen ut från den."""
    h, f = hus[nr], form[nr]
    if h['typ'] == 'A': return ram(h['plats'], 3.8, 1.5), h['plats']['ez']
    c = f.centroid; v = mitt.interpolate(mitt.project(c)); (ax, az), (bx, bz) = h['delar'][0]['nock']; l = math.hypot(bx - ax, bz - az); u = ((bx - ax) / l, (bz - az) / l)
    n = max([u, (-u[0], -u[1]), (-u[1], u[0]), (u[1], -u[0])], key=lambda q: q[0] * (v.x - c.x) + q[1] * (v.y - c.y))
    ut = LineString([(c.x, c.y), (c.x + 60 * n[0], c.y + 60 * n[1])]).intersection(f.exterior if f.geom_type == 'Polygon' else f.boundary)
    F = max(getattr(ut, 'geoms', [ut]), key=lambda q: (q.x - c.x) * n[0] + (q.y - c.y) * n[1]); return (F.x - n[0], F.y - n[1]), n
def huvudkropp(nr):
    """Huset utan garage, carport och uterum: på en telefon får de hamna utanför bilden, annars blir huset för litet."""
    h = hus[nr]; return unary_union(kropp(h)[:2] if h['typ'] == 'A' else [hel(d['poly']) for d in h['delar'] if d['anvandning'] in ('bostad', 'entré')]).buffer(.4)
def prickar(nr):
    """Punkter att se: väggarna runt om på tre höjder (x, z, höjd, normal, längd) och takens nockar (utan normal)."""
    h, f, V, T = hus[nr], form[nr], [], []
    for p in getattr(f, 'geoms', [f]):
        q = p if p.exterior.is_ccw else Polygon(list(p.exterior.coords)[::-1])
        for a, b in zip(list(q.exterior.coords), list(q.exterior.coords)[1:]):
            l = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, round(l / .8)); N = ((b[1] - a[1]) / l, -(b[0] - a[0]) / l) if l > .05 else (0, 0)
            for i in range(n): t = (i + .5) / n; V += [(a[0] + (b[0] - a[0]) * t + N[0] * .06, a[1] + (b[1] - a[1]) * t + N[1] * .06, y, *N, l / n) for y in (.5, 1.3, 2.1)]
    nock = [((ram(h['plats'], *a), ram(h['plats'], *b)), y) for a, b, y in [((-.6, -5.2), (10.5, -5.2), 7.15), ((3.16, 3.1), (3.16, -3), 5.55)]] if h['typ'] == 'A' else [(d['nock'], d['nockhojd']) for d in h['delar']]
    for ((ax, az), (bx, bz)), y in nock: T += [(ax + (bx - ax) * t, az + (bz - az) * t, y, 0, 0, .8) for t in np.linspace(0, 1, 9)]
    return np.array(V), np.array(T)

def dorren(nr, n):
    """Punkter på och bredvid entrédörren, väggens riktning utåt, och köksutbyggnaden på typ A som kan skymma den från sidan."""
    h, hojder = hus[nr], (.5, 1.3, 2)
    if h['typ'] == 'A':
        p = h['plats']; a, b, c = ram(p, 4.23, 0), ram(p, 4.23, 2.72), ram(p, 0, 2.72)
        return np.array([(*ram(p, X, .05), y) for X in (4.5, 5, 5.5, 6.2) for y in hojder]), p['ez'], np.array([(*a, *b, -9, 9, 1, -1), (*b, *c, -9, 9, 1, -1)])
    x, z = h['entre']['p']; n = next((o['n'] for o in h.get('oppningar', []) if o['slag'] == 'dorr' and math.hypot(o['p'][0] - x, o['p'][1] - z) < 1), n)
    return np.array([(x + n[0] * .1 - n[1] * s, z + n[1] * .1 + n[0] * s, y) for s in (-.5, 0, .5) for y in hojder]), n, KANT[:0]

def siktlinjer(p, P, kant):
    """Var linjerna från p till punkterna P korsar kanterna: andelen av vägen, eller oändligt."""
    dx, dz = P[:, :1] - p[0], P[:, 1:2] - p[1]; ex, ez = kant[:, 2] - kant[:, 0], kant[:, 3] - kant[:, 1]; ax, az = kant[:, 0] - p[0], kant[:, 1] - p[1]
    with np.errstate(divide='ignore', invalid='ignore'): D = dx * ez - dz * ex; t = (ax * ez - az * ex) / D; u = (ax * dz - az * dx) / D
    return np.where((u >= 0) & (u <= 1) & (t > 0) & (t < .998), t, np.inf)
def skyms(t, kant, y, yP):
    """Vilka kanter som skymmer vilka punkter, med ögat på höjden y och punkterna på yP: linjen ska korsa kanten mellan dess under- och överkant."""
    h = y + (yP[:, None] - y) * np.where(np.isfinite(t), t, 0); return np.isfinite(t) & (h > kant[:, 4]) & (h < kant[:, 5])
def fria(t, kant, y, yP):
    """Hur mycket av varje punkt som syns, 0 till 1."""
    s = skyms(t, kant, y, yP); ut = np.ones(len(yP))
    for i in np.unique(kant[s.any(0), 7]): k = kant[:, 7] == i; ut *= 1 - kant[k][0, 6] * s[:, k].any(1)
    return ut

SOL = np.array([S['sol'][0], S['sol'][2]]) / math.hypot(S['sol'][0], S['sol'][2])
def kamera(nr, hog):
    """Bästa platsen för ett hus. hog = för en stående telefon, där huset får fylla hela bredden och kameran stå längre bort och högre, så att gatan inte tar halva bilden."""
    h, f = hus[nr], form[nr]; F, n = fram(nr); V, T = prickar(nr); P = np.vstack([V, T]); y0 = h['niva']; D, dn, kok = dorren(nr, n)
    vagen = infart if h['typ'] == 'C' else mitt; bildform = .52 if hog else 16 / 9; stor = np.hypot(P[:, 0] - F[0], P[:, 1] - F[1]).max()
    eget = np.isin(KANT[:, 7], [i for i, q in enumerate(HINDER) if q[4] == f'hus {nr}']); egna, andra = KANT[eget], KANT[~eget]; till = lambda x, z: np.hypot((andra[:, 0] + andra[:, 2]) / 2 - x, (andra[:, 1] + andra[:, 3]) / 2 - z); bort = till(*F); provade = {}
    k = huvudkropp(nr); med = np.array([not hog or k.contains(Point(p[:2])) for p in P])
    linjer = lambda p, kant: np.vstack([np.repeat(siktlinjer(p, V[::3], kant), 3, 0), siktlinjer(p, T, kant)]) # väggens tre höjder delar linje
    def prova(x, z):
        if (x, z) in provade: return
        provade[x, z] = (-1e9,); d = math.hypot(x - F[0], z - F[1]); i, j = round((x - X0) / STEG), round((z - Z0) / STEG)
        if d < 9 or lagst[j, i] > 5 or f.distance(Point(x, z)) < 6: return
        r = ((x - F[0]) / d, (z - F[1]) / d); snett = math.degrees(math.acos(max(-1, min(1, r[0] * n[0] + r[1] * n[1]))))
        if snett > 62: return
        # Väggar som vetter hitåt och inte skyms av huset självt. Taken syns alltid
        v = np.hypot(P[:, 0] - x, P[:, 1] - z); mot = ((x - P[:, 0]) * P[:, 3] + (z - P[:, 1]) * P[:, 4]) / v; syns = (mot > .05) & ~np.isfinite(linjer((x, z), egna)).any(1); syns[len(V):] = True
        w = np.where(P[:, 3:5].any(1), mot, .9)[syns] * P[syns, 5]; kant = andra[till(x, z) + bort < d + 2 * stor]; t = linjer((x, z), kant)[syns]; kor = np.isfinite(t).any(0); t, vid = t[:, kor], kant[kor]; yP = y0 + P[:, 2]
        kd = np.vstack([kant, kok]); td = siktlinjer((x, z), D, kd); framfor = (x - D[0, 0]) * dn[0] + (z - D[0, 1]) * dn[1] > .4 * math.hypot(x - D[0, 0], z - D[0, 1])
        # Husets kanter i sidled, som vinklar från linjen mot framsidans mitt
        rakt = math.atan2(F[1] - z, F[0] - x); a = (np.arctan2(P[med, 1] - z, P[med, 0] - x) - rakt + math.pi) % (2 * math.pi) - math.pi; halv = math.tan(min(1.3, (a.max() - a.min()) / 2))
        for ogon in (1.7, 2.1, 2.6, 3.2, 4, 5):
            if ogon < lagst[j, i] + .02: continue
            y = mark[j, i] + ogon; sikt = float((fria(t, vid, y, yP[syns]) * w).sum() / w.sum()); dorr = float(fria(td, kd, y, y0 + D[:, 2]).mean()) if framfor else 0
            # Utsnittet i tangenter: huset fyller tre fjärdedelar av bredden och högst två tredjedelar av höjden
            upp, ner = ((yP - y) / v).max(), ((y0 - y) / v[syns]).min(); lod = max(halv / (.96 if hog else .76) / bildform, (upp - ner) / 1.32); vidast = math.tan(math.radians(33 if hog else 27)); beskuret = max(0, lod / vidast - 1); lod = max(.25, min(lod, vidast)); fov = 2 * math.degrees(math.atan(lod))
            at, lut = rakt + (a.min() + a.max()) / 2, (upp + ner) / 2 + (.1 if hog else .04) * lod
            # Förgrunden: hur mycket av bilden som en häck eller buske nära kameran fyller, även när den står bredvid huset
            strale = at + np.arctan(np.linspace(-.95, .95, 9) * lod * bildform); tf = siktlinjer((x, z), np.c_[x + np.cos(strale) * d * .75, z + np.sin(strale) * d * .75], kant)
            nedre, ovre = (np.clip((kant[:, k] - y) / (tf * d * .75), lut - lod, lut + lod) for k in (4, 5)); traff = np.isfinite(tf); fyllt = np.maximum(0, np.where(traff, ovre, -9).max(1) - np.where(traff, nedre, 9).min(1)).mean() / 2 / lod
            poang = 100 * sikt + 22 * dorr - (45 if hog else 15) * fyllt + 4 * float(np.dot(r, SOL)) - beskuret * (60 if hog else 110) - abs(snett - 22) * .25 - max(0, snett - 34) * .7 - max(0, vagen.distance(Point(x, z)) - 3.2) * (.8 if hog else .6) - max(0, d - 20) * .25
            poang -= (ogon - 1.7) * (1 if hog else 3.2) + max(0, ogon - 3.2) * (1 if hog else 5) + max(0, (32 if hog else 36) - fov) * .5 + max(0, fov - (60 if hog else 44)) * .5
            provade[x, z] = max(provade[x, z], (poang, ogon, x, z, d, at, lut, fov, f'sikt {sikt:.2f} dörr {dorr:.2f} höjd {ogon} avstånd {d:.0f} snett {snett:.0f} fov {fov:.0f} beskuret {beskuret:.2f} förgrund {fyllt:.2f}'))
    rad = 46 if hog else 36
    for x in range(int(F[0] - rad), int(F[0] + rad), 2):
        for z in range(int(F[1] - rad), int(F[1] + rad), 2):
            if (x - F[0]) * n[0] + (z - F[1]) * n[1] > 4 and vagen.distance(Point(x, z)) < 16: prova(x, z)
    # Finare steg runt de bästa
    for steg in (1, .5):
        for q in sorted(provade.values(), reverse=True)[:12]: [prova(q[2] + a * steg, q[3] + c * steg) for a in (-1, 0, 1) for c in (-1, 0, 1)]
    poang, ogon, x, z, d, at, lut, fov, text = max(provade.values()); m = (x + math.cos(at) * d, z + math.sin(at) * d); y = float(niva(x, z)) + ogon
    if VISA: print(nr, 'hög ' if hog else 'bred', f'{poang:.1f}', text, sorted({(HINDER[int(i)][4], *map(round, HINDER[int(i)][0][0])) for i in andra[skyms(linjer((x, z), andra), andra, y, y0 + P[:, 2]).any(0), 7]})[:7])
    return dict(fran=[round(x, 2), ogon, round(z, 2)], mot=[round(m[0], 2), round(y + lut * d - float(niva(*m)), 2), round(m[1], 2)], fov=round(fov, 1))
# Valda för hand, där det räkningen väljer ser sämre ut.
# Nr 14: på en telefon hamnar stora granen eller husets egen buske framför dörren, utom härifrån, där bilden i gengäld får vara lite vidare.
# Nr 44: sopskåpet står mitt framför huset. Uppifrån gatan blir det ett litet skåp på tomten i stället för ett lock över hela förgrunden.
KROK = {
    (14, 'hog'): dict(fran=[-31.6, 4.2, 16.4], mot=[-19.6, 3.7, 26.67], fov=70),
    (44, 'kam'): dict(fran=[22, 4.5, -76], mot=[16.8, 1.8, -90.5], fov=42), (44, 'hog'): dict(fran=[24.5, 5, -69], mot=[16.6, 3.4, -90.5], fov=60)
}
ut = []
for nr in sorted(hus):
    f = form[nr].simplify(.25); r = f if f.geom_type == 'Polygon' else max(f.geoms, key=lambda q: q.area); c = r.representative_point() if not r.contains(r.centroid) else r.centroid
    ut.append(dict(nr=nr, farg=hus[nr]['farger']['fasad'], form=[[round(v, 1) for v in q] for q in r.exterior.coords[:-1]], text=[round(c.x, 1), round(c.y, 1)], **{k: KROK.get((nr, k)) or kamera(nr, k == 'hog') for k in ('kam', 'hog')}))
vagar = [[[round(a, 1) for a in p] for p in v['linje']] for v in K['vagar'] if v.get('namn') == 'Rallarringen']
json.dump(dict(_om='Skapad av verktyg/gatukarta.py', hus=ut, vagar=vagar), open(f'{R}/data/gatukarta.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(os.path.getsize(f'{R}/data/gatukarta.json') // 1024, 'kB')
