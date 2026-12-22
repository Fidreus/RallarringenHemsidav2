"""Häckarna mellan tomterna (hackar.json), avlästa som linjer i översiktsfotot (docs/referens/oversikt-dronare.jpg) och projicerade ner på marken.
Kameran är inpassad mot husens konturer i data/karta.json. Bitar som hamnar i hus eller vägar klipps bort. Behöver shapely.
Rader: [vintergrön 0/1, höjd, [[x, z], ...]] i världskoordinater."""
import json, os
import numpy as np
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union
ROT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); K = json.load(open(f'{ROT}/data/karta.json'))
KAM = [41.2664, 98.4629, -229.5454, 2.9618, -0.5208, 0.0114, 1486.2387]  # x, y, z, gir, stigning, rullning, brännvidd i pixlar för 2000 x 1500
def rot(y, p, q):
    c, s = np.cos, np.sin
    return np.array([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]]) @ np.array([[1, 0, 0], [0, c(p), -s(p)], [0, s(p), c(p)]]) @ np.array([[c(q), -s(q), 0], [s(q), c(q), 0], [0, 0, 1]])
def mark(u, v):
    d = rot(*KAM[3:6]) @ np.array([(u - 1000) / KAM[6], (750 - v) / KAM[6], -1]); return (np.array(KAM[:3]) + d * (-KAM[1] / d[1]))[[0, 2]]
GRON = [
    [(993, 716), (957, 766), (982, 788), (1200, 767), (1378, 741)], [(1165, 622), (1162, 650), (1205, 690)], [(1205, 692), (1150, 707), (1188, 762)],
    [(640, 664), (560, 716), (433, 806), (440, 820), (592, 806)], [(640, 664), (673, 668), (683, 722)], [(1475, 735), (1590, 695), (1700, 655)], [(1700, 738), (1805, 695)],
    [(1530, 780), (1678, 828)], [(1590, 842), (1670, 910), (1748, 980)], [(1310, 400), (1385, 404)], [(1940, 890), (2000, 910)]]
LOV = [
    [(1326, 438), (1420, 430)], [(1412, 550), (1478, 542), (1520, 540)], [(1442, 594), (1545, 562)], [(1500, 655), (1540, 641), (1620, 606)],
    [(775, 575), (888, 598)], [(800, 535), (915, 552)], [(866, 492), (960, 511)], [(900, 462), (985, 476)], [(935, 435), (1000, 442)], [(955, 405), (1052, 416)], [(985, 378), (1088, 386)], [(700, 610), (830, 642), (880, 655)],
    [(888, 828), (905, 890), (950, 1010), (1000, 1118)], [(1072, 862), (1130, 965), (1195, 1078)], [(1237, 812), (1320, 925), (1400, 1028)], [(1480, 900), (1580, 988)],
    [(375, 960), (365, 1020), (357, 1086), (480, 1070), (610, 1052), (618, 960)], [(250, 970), (375, 964)], [(692, 1080), (692, 1220)], [(592, 1086), (690, 1080)], [(282, 1130), (255, 1285)], [(242, 948), (330, 856), (450, 846)]]
hinder = unary_union([Polygon(b['kontur']).buffer(0).buffer(.7) for b in K['byggnader']] + [LineString(v['linje']).buffer(3.4 if v['slag'] in ('residential', 'tertiary') else 1.9) for v in K['vagar'] if len(v['linje']) > 1])
ut = []
def lagg(gron, h, l):
    r = l.difference(hinder)
    for d in getattr(r, 'geoms', [r]):
        if d.length > 2.5: ut.append([gron, h, [[round(float(x), 2), round(float(z), 2)] for x, z in d.coords]])
for gron, h, L in ((1, 1.7, GRON), (0, 1.35, LOV)):
    for l in L: lagg(gron, h, LineString([mark(*p) for p in l]))
# De häckar som finns i kartan och syns från gatan
for h in K['hinder']:
    if h['slag'] == 'hedge' and LineString(h['linje']).distance(LineString([(-55, 25), (-55, 26)])) < 120: lagg(0, 1.5, LineString(h['linje']))
json.dump(ut, open(f'{ROT}/src/varld/vaxter/hackar.json', 'w'), separators=(',', ':')); print(len(ut), 'häckar,', round(sum(LineString(u[2]).length for u in ut)), 'm')
