"""Läser ut trädens lägen i slänterna och dungarna runt gatan ur ortofotot: bara punkter och storlekar, bilden används inte till något annat.
  python verktyg/vaxter/gata_skog.py <orto.jpg> [kontrollbild.jpg]   (behöver numpy och cv2)
orto.jpg = 0,16 m per bildpunkt med övre vänstra hörnet i (-150, -240). Ger src/varld/gata/vaxter/skogsrand.json: [sort, x, z, höjd, kronradie], sort b björk, r lövträd, t tall, g gran, s buske.
Träd som hamnat på vägar, stigar, hus och den långa gokartbanan är borttagna ur filen efteråt: kör inte om utan att göra det igen."""
import json, os, sys
import cv2, numpy as np
ROT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); M = .16; g = np.random.default_rng(12)
im = cv2.imread(sys.argv[1]).astype('f4'); B, G, R = cv2.split(im); H, W = G.shape; px = lambda x, z: (int((x + 150) / M), int((z + 240) / M))
ljus = cv2.GaussianBlur((R + G + B) / 3, (0, 0), 6); gron = cv2.GaussianBlur(2 * G - R - B, (0, 0), 6); grov = np.sqrt(np.maximum(0, cv2.GaussianBlur(G * G, (0, 0), 5) - cv2.GaussianBlur(G, (0, 0), 5) ** 2))
krona = ((gron > 6) & (ljus < 98) & (grov > 9)).astype('u1')
krona = cv2.morphologyEx(krona, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
bort = np.zeros((H, W), 'u1'); K = json.load(open(f'{ROT}/data/karta.json')); D = json.load(open(f'{ROT}/data/gata.json'))
# Själva kvarteret har sina träd avlästa ett och ett
KVARTER = [(-103, -129), (24, -135), (50, -143), (62, -154), (119, -153), (119, -118), (62, -27), (-18, 112), (-58, 84), (-102, 79), (-102, -12), (-99, -65), (-104, -110)]
cv2.fillPoly(bort, [np.array([px(*p) for p in KVARTER])], 1)
for b in K['byggnader']: q = np.array([px(*p) for p in b['kontur']]); cv2.fillPoly(bort, [q], 1); cv2.polylines(bort, [q], True, 1, 30)
fasta = [(q['x'], q['z'], q['kronradie']) for t in D['tomter'] + [D['gemensamt']] for q in t.get('trad', [])]
for x, z, r in fasta: cv2.circle(bort, px(x, z), int((r + 1.2) / M), 1, -1)
# Skogen sydost om vägen finns redan i vaxter/skog.json, med rätt andel gran och tall
cv2.fillPoly(bort, [np.array([px(*p) for p in [(166, -61), (55, 112), (37, 141), (171, 141)]])], 1)
nara = np.ones((H, W), 'u1'); cv2.fillPoly(nara, [np.array([px(*p) for p in KVARTER])], 0); nara = cv2.distanceTransform(nara, cv2.DIST_L2, 5) * M
fri = krona & (1 - bort); djup = cv2.distanceTransform(fri, cv2.DIST_L2, 5) * M
ut = []; tagna = np.zeros((H, W), 'u1'); ordn = np.argwhere(fri[::4, ::4]) * 4; g.shuffle(ordn)
for i, j in ordn:
    if tagna[i, j]: continue
    x, z = j * M - 150, i * M - 240; vast, norr, u = x < -84 and z > -14, z < -150, g.random()
    if not .8 < z + 240 < 379: continue
    d = djup[i, j]; mork = ljus[i, j] < 62
    if vast and x < -131: sort, h, r = ('t', g.uniform(8, 13), 2.8) if u < .55 else ('b', g.uniform(8, 13), 2.6) if u < .75 else ('r', g.uniform(6, 10), 2.8)
    elif vast: sort, h, r = ('s', g.uniform(1.3, 3.0), g.uniform(1.4, 2.6)) if u < .86 else ('r', g.uniform(3.8, 6.2), g.uniform(1.6, 2.4)) if u < .95 else ('b', g.uniform(5, 8.5), 1.9)  # slänten mot Kungsgårdsvägen: mest sly och buskar (foto 3)
    elif x > -18 and z > -60: sort, h, r = ('b', g.uniform(8, 13), 2.5) if u < .4 else ('r', g.uniform(6, 11), 2.8) if u < .75 else ('t', g.uniform(9, 14), 2.8) if u < .88 else ('s', g.uniform(1.5, 2.6), g.uniform(1.2, 2))
    elif norr: sort, h, r = ('r', g.uniform(5, 10), 2.8) if u < .5 else ('b', g.uniform(8, 13), 2.4) if u < .75 else ('t', g.uniform(8, 12), 2.7) if u < .83 else ('s', g.uniform(1.6, 2.8), g.uniform(1.4, 2.2))
    else: sort, h, r = ('r', g.uniform(6, 11), 2.9) if u < .45 else ('b', g.uniform(9, 14), 2.5) if u < .85 else ('s', g.uniform(1.6, 2.8), g.uniform(1.4, 2.2))
    if d < 1.1 and sort != 's' and g.random() < .6: sort, h, r = 's', g.uniform(1.4, 2.4), g.uniform(1.1, 1.7)
    if sort == 's' and nara[i, j] > (34 if vast else 22): continue  # låga buskar långt bort syns inte
    if mork and sort == 'r' and g.random() < .3: h *= 1.2
    cv2.circle(tagna, (int(j), int(i)), int((1.9 if sort == 's' else 3.9) / M), 1, -1); ut.append([sort, round(float(x), 1), round(float(z), 1), round(float(h), 1), round(float(r), 1)])
json.dump(ut, open(f'{ROT}/src/varld/gata/vaxter/skogsrand.json', 'w'), separators=(',', ':')); print(len(ut), {s: sum(q[0] == s for q in ut) for s in 'brtgs'})
if len(sys.argv) > 2:
    im[bort > 0] *= .6
    for s, x, z, h, r in ut: cv2.circle(im, px(x, z), int(r / M), dict(b=(255, 255, 255), r=(255, 60, 200), t=(0, 140, 255), g=(0, 90, 0), s=(0, 255, 255))[s], 3)
    cv2.imwrite(sys.argv[2], cv2.resize(im, None, fx=.5, fy=.5))
