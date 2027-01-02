"""Gatans räta kanter (data/matning/gatukant.json): rundar hörnen och drar tomternas ytor, häckar, staket och murar till kanten, så att de går rakt mot asfalten.
Används av verktyg/gata_data.py, som med --flyttat skriver ut hur långt varje sak flyttas."""
import json, math, os
K = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'data', 'matning', 'gatukant.json')))

def rundad(p):
    """Hörnen med radie blir bågar."""
    ut, n = [], len(p)
    for i, q in enumerate(p):
        x, z = q[:2]
        if len(q) < 3: ut.append([x, z]); continue
        a, b = p[i - 1], p[(i + 1) % n]; la, lb = math.hypot(a[0] - x, a[1] - z), math.hypot(b[0] - x, b[1] - z)
        ua, ub = ((a[0] - x) / la, (a[1] - z) / la), ((b[0] - x) / lb, (b[1] - z) / lb); v = math.acos(max(-1, min(1, ua[0] * ub[0] + ua[1] * ub[1]))); r = q[2]; t = r / math.tan(v / 2)
        if t > min(la, lb): raise SystemExit(f'gatukant.json: radien i hörnet {q} får inte plats')
        m = (ua[0] + ub[0], ua[1] + ub[1]); lm = math.hypot(*m); h = r / math.sin(v / 2); o = (x + m[0] / lm * h, z + m[1] / lm * h)
        a0 = math.atan2(z + ua[1] * t - o[1], x + ua[0] * t - o[0]); d = (math.atan2(z + ub[1] * t - o[1], x + ub[0] * t - o[0]) - a0 + math.pi) % (2 * math.pi) - math.pi; k = max(2, math.ceil(abs(d) / 0.13))
        ut += [[o[0] + math.cos(a0 + d * s / k) * r, o[1] + math.sin(a0 + d * s / k) * r] for s in range(k + 1)]
    return ut
UTE, O = rundad(K['ute']), rundad(K['o']); ARM = K['armering']
inuti = lambda p, x, z: sum((a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(p, p[1:] + p[:1])) % 2 == 1

def kant(x, z):
    """(meter utanför gatan, närmaste punkt på kanten, normalen in mot tomten, om det är ön)."""
    bast = None
    for o, p in ((False, UTE), (True, O)):
        for a, b in zip(p, p[1:] + p[:1]):
            ex, ez = b[0] - a[0], b[1] - a[1]; l = ex * ex + ez * ez
            if l < 1e-9: continue
            t = max(0, min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / l)); q = (a[0] + ex * t, a[1] + ez * t); d = math.hypot(x - q[0], z - q[1])
            if bast is None or d < bast[0]: bast = (d, q, o, (-ez / math.sqrt(l), ex / math.sqrt(l)))
    d, q, o, n = bast; ute = not inuti(UTE, x, z) or inuti(O, x, z)
    if d > 1e-6: n = ((x - q[0]) / d, (z - q[1]) / d) if ute else ((q[0] - x) / d, (q[1] - z) / d)
    elif (lambda u, v: inuti(UTE, u, v) and not inuti(O, u, v))(x + n[0] * 0.01, z + n[1] * 0.01): n = (-n[0], -n[1])
    return (d if ute else -d), q, n, o
def till(x, z, d):
    """Punkten flyttad vinkelrätt mot kanten så att den ligger d meter utanför gatan."""
    _, q, n, _ = kant(x, z); return [q[0] + n[0] * d, q[1] + n[1] * d]

#: Så långt från kanten får en yta sluta och ändå höra ihop med den. Gräs och rabatter ligger oftare en bit in på riktigt.
RACK = {'asfalt': 1.7, 'marksten': 1.7, 'sten': 1.5, 'tra': 0, 'grus': 1.2, 'rabatt': 0.75, 'gras': 1.2}
#: Häckarna mot gatan vid nr 28 och 42 är avlästa vid roten på fel sida: i fotona från norr står de i kanten.
HACKRACK = {28: 3.2, 42: 2.4}
logg = [] # (nr, vad, x, z, meter)
def not_(nr, vad, x, z, p): logg.append((nr, vad, round(x, 1), round(z, 1), round(math.hypot(p[0] - x, p[1] - z), 2)))
def korsar(a, b, c, d):
    s = lambda p, q, r: (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    return s(a, b, c) * s(a, b, d) < 0 and s(c, d, a) * s(c, d, b) < 0
def yta(t, y):
    """Hörnen närmast gatan läggs strax ute i den: asfalten ritas överst och skär av ytan precis längs den räta kanten."""
    p, nr, ut = y['poly'], t['nr'], []; d = [kant(*q) for q in p]
    andra = [q['poly'] for q in t['ytor'] if q['slag'] != y['slag'] and q['poly'] is not p]
    hackar = [] if y['slag'] in ('gras', 'rabatt') else [s for h in t['hackar'] for s in zip(h['linje'], h['linje'][1:])]
    for i, (x, z) in enumerate(p):
        m, o = d[i][0], d[i][3]; r = RACK[y['slag']]; ny = None
        if o: r = ARM + 0.45 if y['slag'] == 'marksten' and nr not in (5, 7) else 0   # på ön ligger den armerade remsan emellan, eller asfalten vid nr 5 och 7, utom vid uppfarterna till nr 1 och 3
        # Ett hörn i ytans sida, där nästa hörn redan är närmare gatan, ligger rätt. Likaså där ytan själv eller en annan yta ligger emellan
        sida = any(m - d[j][0] > 0.6 * math.hypot(p[j][0] - x, p[j][1] - z) for j in (i - 1, (i + 1) % len(p)))
        if -0.3 < m <= 0 or 0 < m < r and not sida: ny = till(x, z, -0.3)
        if ny and m > 0.3 and any(inuti(q, (x + ny[0]) / 2, (z + ny[1]) / 2) for q in [p, *andra]): ny = None
        # Sten och grus innanför en häck slutar där: häcken står i jord, och på vintern i snö
        if ny and m > 0.3 and any(korsar((x, z), ny, *s) for s in hackar): ny = None
        if ny: not_(nr, y['slag'], x, z, ny)
        ut.append(ny or [x, z])
    return ut
def linje(nr, l, halv, slag):
    """Häckar, staket och murar: de som följer gatan ställs med framsidan precis i kanten, de som går vinkelrätt mot den slutar där."""
    fri, rack = {'hack': (0.04, 1.3), 'staket': (0.06, 1.0), 'mur': (0.01, 0.6)}[slag]; ut = []
    if slag == 'hack': rack = HACKRACK.get(nr, rack)
    for i, (x, z) in enumerate(l):
        d, _, n, o = kant(x, z); langs = kvar = False; snett = 0
        for q in l[max(0, i - 1):i] + l[i + 1:i + 2]:
            u = (q[0] - x, q[1] - z); lu = math.hypot(*u)
            rakt = abs(u[0] * n[0] + u[1] * n[1]) / lu if lu > 0 else 1; snett = max(snett, math.sqrt(max(0, 1 - rakt * rakt)))
            if rakt < 0.45: langs = True; kvar = kvar or kant(*q)[0] > halv + fri + rack
        mal = None
        if x > 94: rack = min(rack, 1.3)
        if o and slag == 'hack' and langs and 1 < d - halv < ARM + 1.3: mal = ARM + (-0.1 if n[1] > 0.9 else 0.1) + halv   # innanför den armerade remsan, i norr ovanpå stödmuren
        # Norra änden på nr 3 blir kvar: där smalnar remsan av i flygfotona, och häcken når asfalten
        elif langs and d < halv + fri + rack and not (d > halv + fri and (o or kvar and d > halv + 0.5)): mal = halv + fri
        elif not langs and d < (0.15 if slag == 'mur' else 1.1): mal = 0.12 if slag != 'hack' else max(0.2, 0.04 + halv * snett)   # möter häcken gatan snett är det hörnet som ska stanna i kanten
        if mal is not None and abs(mal - d) > 0.005: p = till(x, z, mal); not_(nr, slag, x, z, p); ut.append(p)
        else: ut.append([x, z])
    return ut
def punkt(nr, vad, x, z, r=0.35):
    """Lyktstolpar, brevlådor, buskar och stenar ska inte stå ute i gatan."""
    if kant(x, z)[0] >= r: return x, z
    p = till(x, z, r); not_(nr, vad, x, z, p); return p[0], p[1]
def ratta(tomter, gem):
    for t in tomter:
        nr = t['nr']
        if nr in (64, 66): continue   # den färdiga marken i src/varld/mark/
        for y, p in [(y, yta(t, y)) for y in t['ytor']]: y['poly'] = p
        for h in t['hackar']: h['linje'] = linje(nr, h['linje'], h.get('bredd', 1.2) / 2, 'hack')
        for s in t['staket']: s['linje'] = linje(nr, s['linje'], 0.05 if s['slag'] != 'mur' else 0.15, 'mur' if s['slag'] == 'mur' else 'staket')
        for m in t['murar']: m['linje'] = linje(nr, m['linje'], m.get('bredd', 0.24) / 2, 'mur')
        for v, r in (('trad', 0.4), ('buskar', None)):
            for q in t[v]: q['x'], q['z'] = punkt(nr, v, q['x'], q['z'], r or q.get('radie', 0.4))
        t['stenar'] = [[*punkt(nr, 'sten', s[0], s[1], s[2]), *s[2:]] for s in t['stenar']]
        if t.get('brevlada'): t['brevlada'] = list(punkt(nr, 'brevlåda', *t['brevlada'], 0.3))
    gem['lyktstolpar'] = [list(punkt(0, 'lyktstolpe', *p, 0.3)) for p in gem['lyktstolpar']]
    for q in gem['trad']: q['x'], q['z'] = punkt(0, 'träd', q['x'], q['z'], 0.4)
    # De äldre avläsningarna av gatan, den armerade remsan runt triangeln och triangelns gräs har hörnen vid kanten. De ersätts av den
    def ersatt(y):
        d = [kant(*p) for p in y['poly']]; vid = sum(abs(q[0]) < (ARM + 1.6 if q[3] else 2.2) for q in d) / len(d)
        return y['slag'] == 'asfalt' and vid > 0.85 or y['slag'] in ('sten', 'gras') and all(q[3] and q[0] > -2 for q in d)
    logg.extend((0, 'ersatt ' + y['slag'], *y['poly'][0], len(y['poly'])) for y in gem['ytor'] if ersatt(y)); gem['ytor'] = [y for y in gem['ytor'] if not ersatt(y)]
    gem['gatan'] = dict(ute=UTE, o=O, sidor=[[a[:2], b[:2]] for a, b in zip(K['o'], K['o'][1:] + K['o'][:1])], armering=ARM, mitt=K['mitt'])
