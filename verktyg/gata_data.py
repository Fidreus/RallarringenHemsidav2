"""Slår ihop avläsningarna i data/matning/ till data/gata.json, som husen, marken, växterna och spelet läser. Kör sedan verktyg/gata_hojd.py.
Egenheterna per hus skrivs till docs/HUSEN.md (för den som bygger, följer inte med på sidan)."""
import json, math, os, sys
import gata_kant
R = os.path.join(os.path.dirname(__file__), '..'); las = lambda n: json.load(open(f'{R}/data/matning/{n}.json'))
PLATS, NIVA = las('plats'), las('niva')['tomter']
HUS, TOMT, FAS, GEM = {}, {}, {}, []
for o in ('soder', 'mitten', 'nordvast', 'nordost'):
    d = las('tomter-' + o); GEM.append(d['gemensamt'])
    HUS.update({h['nr']: h for h in d['hus']}); TOMT.update({t['nr']: t for t in d['tomter']})
for f in ('norr', 'vaster', 'nr66-64', 'ovriga'): FAS.update({h['nr']: h for h in las('fasader-' + f)['hus']})
# Husens flytt mot kartan: fasadavläsningen först, för västra raden ortofotots avläsning
VAST = {58: (-.1, -.4, -.6), 60: (-.1, 0, .1), 62: (0, 0, 0), 68: (0, 0, 0), 70: (0, 0, 0)}

def rund(v, n=2):
    if isinstance(v, float): v = round(v, n); return int(v) if v == int(v) else v
    if isinstance(v, dict): return {k: rund(x, 4 if k in ('ex', 'ez') else n) for k, x in v.items() if x is not None and x != [] and x != {}}
    if isinstance(v, (list, tuple)): return [rund(x, n) for x in v]
    return v
def valj(d, *namn): return {k: d[k] for k in namn if d.get(k) is not None}
def plats(nr):
    p, f = PLATS[str(nr)], FAS[nr].get('plats'); dx, dz, g = VAST[nr] if nr in VAST else (f['dx'], f['dz'], f['grader'])
    a = math.radians(g); C, S = math.cos(a), math.sin(a); vrid = lambda v: [v[0] * C - v[1] * S, v[0] * S + v[1] * C]; s = p['s']
    m = [p['o'][i] + 5 * s * p['ex'][i] - 5 * p['ez'][i] for i in (0, 1)]; ex, ez = vrid(p['ex']), vrid(p['ez'])
    return dict(o=[m[0] + dx - 5 * s * ex[0] + 5 * ez[0], m[1] + dz - 5 * s * ex[1] + 5 * ez[1]], ex=ex, ez=ez, s=s)
SPROJS = {None: None, 'ingen': None, 'kors': [2, 2], '2x3': [2, 3], '1x2': [1, 2], 'vågrät post': [1, 2], 'solfjäder': 'sol'}
def farg(v): return v if isinstance(v, str) and v.startswith('#') else None
GRANS = {'vit': '#F2F2EF', 'ljus ring': '#F2F2EF', 'svart': '#17181A', 'mörk': '#3A3F45', 'mörkgrå, trälist upptill': '#434d54', 'ljus trälist upptill, 3,8 bred': '#ab6f38'}
def oppning(o, h):
    r = valj(o, 'vagg', 'slag', 'mitt', 'y', 'b', 'h', 'luft', 'foderbredd', 'farg', 'bleck', 'smyg'); s = SPROJS.get(o.get('sprojs'))
    if s == 'sol': r['form'] = 'sol'
    elif s: r['sprojs'] = s
    elif 'en vågrät post' in (o.get('post') or ''): r['sprojs'] = [1, 2]
    f = o.get('form')
    if f: r['form'] = 'rund' if f in ('rund', 'runt') else 'halv'
    fo = o.get('foder')
    if fo == 'grå som väggen': r['foder'] = h['farger']['fasad']
    elif GRANS.get(fo, h['farger'].get('foder')) != h['farger'].get('foder') and fo != 'vit' and fo is not None: r['foder'] = GRANS.get(fo, h['farger'].get('foder'))
    if o.get('karm') == 'svart': r['karm'] = '#17181A'
    if o.get('plan'): r['plan'] = [o['plan']['axel'], o['plan']['varde']]
    r['gissat'] = 1 if o.get('sakerhet') == 'lag' else None
    return r
def tak(t, h):
    t = t or {}
    return dict(farg=farg(t.get('farg')) or h.get('tak'), takfonster=[valj(q, 'sida', 'X', 'Z', 'antal', 'b', 'l') for q in t.get('takfonster', h.get('takfonster') or []) if isinstance(q, dict)],
                skorsten=[valj(q, 'X', 'Z', 'x', 'z', 'slag', 'farg', 'antal', 'over_nock') for q in t.get('skorsten', h.get('skorsten') or []) if isinstance(q, dict)], solceller=h.get('solceller'))
def varld(l, X, Z): return [l['o'][0] + X * l['ex'][0] + Z * l['ez'][0], l['o'][1] + X * l['ex'][1] + Z * l['ez'][1]]

ut, md = {'_om': 'Skapad av verktyg/gata_data.py ur data/matning/. Ändra inte för hand.', 'husA': [], 'husB': [], 'tomter': [], 'gemensamt': {}}, ['# Husen på Rallarringen: det som skiljer dem åt', '', 'Skapad av `verktyg/gata_data.py` ur `data/matning/`. Måtten är i husramen (se `src/varld/hus/matt.ts`) för typ A och i världen för typ B och C.', '']
for nr in sorted(HUS):
    h = HUS[nr]; f = FAS.get(nr) or {}; fa = f.get('farger') or {}
    fg = {k: farg(v) for k, v in fa.items() if farg(v) and k in ('fasad', 'foder', 'vindskiva', 'sockel', 'dorr', 'port', 'stupror', 'stolpe', 'bleck', 'tra', 'markis')}
    if nr == 68: fg['fasad'] = '#232426'
    fg.setdefault('fasad', h['hex']); fg.setdefault('foder', '#F2F2EF'); fg.setdefault('vindskiva', '#F2F2EF' if h.get('vindskivor') != 'mörk' else '#3B3F45')
    r = dict(nr=nr, typ=h['typ'], niva=NIVA.get(str(nr), 0), farger=fg, tak=tak(f.get('tak'), h)); e = f.get('entre') or {}
    if h['typ'] == 'A':
        r['plats'] = plats(nr); r['egen'] = True if nr in (64, 66, 68) else None
        g = h.get('garage') or {}; r['garage'] = valj(g, 'slag', 'X0', 'Z0', 'Z1', 'tak')
        if nr in (60,): r['garage']['slag'] = 'carport'
        r['kupa'] = h.get('kupaBak'); r['bakut'] = valj(h['utbyggnadBak'], 'X0', 'X1', 'djup', 'tak', 'farg') if h.get('utbyggnadBak') else None
        r['tillbyggt'] = h.get('tillbyggt')
        r['oppningar'] = [oppning(o, r) for o in f.get('oppningar', [])]
        r['entre'] = dict(stolpar=[q[:2] + [farg(q[2]) or q[2]] for q in e.get('stolpar', []) if isinstance(q, list)])
    else:
        a = [d for d in f.get('avvikelser', []) if isinstance(d, dict) and 'delar' in d]
        r['delar'] = [valj(d, 'poly', 'nock', 'nockhojd', 'takfot', 'slag', 'anvandning', 'valmad') for d in (a[0]['delar'] if a else h['delar'])]
        l = f.get('lokaltSystem'); O = []
        for o in f.get('oppningar', []):
            q = oppning(o, r); q.pop('plan', None); q.pop('mitt', None)
            if l:
                ax, v = o['plan']['axel'], o['plan']['varde']; q['p'] = varld(l, o['mitt'], v) if ax == 'Z' else varld(l, v, o['mitt'])
                q['n'] = l['ez'] if ax == 'Z' else l['ex']
            else:
                q['p'] = [o['x'], o['z']]; w = f['vagglinjer'][o['vagg']]; dx, dz = w[1][0] - w[0][0], w[1][1] - w[0][1]; k = math.hypot(dx, dz); q['n'] = [dz / k, -dx / k]
            # Normalen ska peka ut från huset
            cx = sum(p[0] for p in r['delar'][0]['poly']) / 4; cz = sum(p[1] for p in r['delar'][0]['poly']) / 4
            if q['n'][0] * (q['p'][0] - cx) + q['n'][1] * (q['p'][1] - cz) < 0: q['n'] = [-q['n'][0], -q['n'][1]]
            O.append(q)
        r['oppningar'] = O; r['entre'] = dict(p=(varld(l, *e['mitt']) if l and e.get('mitt') else e.get('mitt_varld') or h.get('entre')), stolpar=[(varld(l, q[0], q[1]) if l else q[:2]) + [q[2]] for q in e.get('stolpar', []) + e.get('stolpar_varld', [])])
        r['port'] = h.get('port')
    (ut['husA'] if h['typ'] == 'A' else ut['husB']).append(r)
    md += [f'## Nr {nr} (typ {h["typ"]})', ''] + ['- ' + a for a in f.get('avvikelser', []) if isinstance(a, str)] + ([f'- Panel: {f["panel"]}'] if f.get('panel') else []) + ([f'- Entré: {json.dumps({k: v for k, v in e.items() if k in ("skarmtak", "dorr", "trapp", "om")}, ensure_ascii=False)}'] if e else [])
    if h.get('anm'): md.append('- ' + h['anm'])
    ff = f.get('framfor') or {}
    md += ['- Framför: ' + a for a in ff.get('annat', []) if isinstance(a, str)] + ['']
    # Tomten: ytor framför ur fasadavläsningen där den är noggrannare, resten ur ortofotot
    t = TOMT[nr]; T = dict(nr=nr); nara = ff.get('ytor') if f in [FAS.get(n) for n in (5, 7, 8, 10, 12, 14, 48, 50, 56, 58, 60, 62, 64, 66, 68, 70)] else None
    slag = {'stenlagt': 'sten', 'platta': 'sten', 'marksten': 'marksten', 'trä': 'tra', 'gräs': 'gras'}
    yt = lambda L, kalla: [dict(poly=y['poly'], slag=slag.get(y['slag'], y['slag']), farg=farg(y.get('farg')), fram=1 if kalla else None) for y in L or [] if len(y.get('poly', [])) > 2]
    T['ytor'] = yt(t.get('ytor'), 0) + yt(nara, 1)
    T['hackar'] = [valj(q, 'linje', 'hojd', 'bredd', 'vintergron', 'art') for q in t.get('hackar', [])]
    T['staket'] = [dict(valj(q, 'linje', 'hojd'), slag=q['slag'], farg=farg(q.get('farg'))) for q in t.get('staket', []) + [s for s in ff.get('staket') or [] if not t.get('staket')]]
    T['murar'] = [valj(q, 'linje', 'hojd', 'bredd', 'slag') for q in ff.get('murar') or []]
    T['trad'] = [valj(q, 'x', 'z', 'kronradie', 'hojd', 'slag') for q in t.get('trad', [])]
    for q in ff.get('buskar') or []:
        if 'xz' in q: q.update(x=q['xz'][0], z=q['xz'][1], radie=q['r'], hojd=q['h'])
    T['buskar'] = [valj(q, 'x', 'z', 'radie', 'hojd', 'farg', 'art') for q in (ff.get('buskar') if nara and ff.get('buskar') else t.get('buskar', []))]
    T['bodar'] = [valj(q, 'poly', 'tak', 'hojd', 'farg', 'nock', 'nockhojd', 'takfarg') for q in t.get('bodar', [])]
    T['stenar'] = [s[:3] for s in ff.get('stenar') or [] if isinstance(s, list)]
    b = ff.get('brevlada'); T['brevlada'] = b if isinstance(b, list) and len(b) == 2 and isinstance(b[0], (int, float)) else None
    ut['tomter'].append(T)
g = ut['gemensamt']; g['lyktstolpar'] = [p for q in GEM for p in q.get('lyktstolpar', [])]
g['trad'] = [valj(p, 'x', 'z', 'kronradie', 'hojd', 'slag') for q in GEM for p in q.get('trad', [])]
g['hackar'] = [valj(p, 'linje', 'hojd', 'bredd', 'vintergron', 'art') for q in GEM for p in q.get('hackar', [])]
g['ytor'] = [dict(poly=y['poly'], slag={'gräs': 'gras', 'platta': 'sten', 'trä': 'tra'}.get(y['slag'], y['slag'])) for q in GEM for y in q.get('ytor', [])]
g['lagningar'] = [p for q in GEM for p in q.get('lagningar', [])]
for q in GEM: md += ['- ' + s for s in q.get('ovrigt', []) if isinstance(s, str)]
gata_kant.ratta(ut['tomter'], g) # tomterna går rakt mot asfalten
if '--flyttat' in sys.argv:
    for q in gata_kant.logg: print(*q)
json.dump(rund(ut), open(f'{R}/data/gata.json', 'w'), ensure_ascii=False, separators=(',', ':')); open(f'{R}/docs/HUSEN.md', 'w').write('\n'.join(md) + '\n')
print(len(ut['husA']), 'typ A,', len(ut['husB']), 'övriga,', sum(len(h['oppningar']) for h in ut['husA'] + ut['husB']), 'öppningar,', os.path.getsize(f'{R}/data/gata.json') // 1024, 'kB; lyktstolpar', len(g['lyktstolpar']))
