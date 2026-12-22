"""Uträknade kameror till referensbilder. En utritad bildkurva blir strålar som träffar karossen, så att linjerna hamnar rätt."""
import numpy as np
from yta import jamna, mjuk, skjut

# läge (3), rotationsvektor (3), brännvidd i px, huvudpunktens förskjutning (2), bildstorlek
KAM = {}


def _r(v):
    a = np.linalg.norm(v); k = v / a; K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


def stralar(kam, uv):
    p = np.array(KAM[kam][:9]); wh = KAM[kam][9:]; uv = np.atleast_2d(uv).astype(float)
    d = np.c_[(uv[:, 0] - wh[0] / 2 - p[7]) / p[6], (uv[:, 1] - wh[1] / 2 - p[8]) / p[6], np.ones(len(uv))] @ _r(p[3:6])
    return p[:3], d / np.linalg.norm(d, axis=1, keepdims=True)


def linje(F, kam, uv, hard=(), sida=1, stangd=False, steg=.008, ra=False):
    """uv i bildpunkter -> slät kurva på ytan. sida=-1: linjen ligger på bilens högra sida och speglas."""
    q = np.asarray(uv, float) if ra else mjuk(uv, hard, 16, stangd)
    o, d = stralar(kam, q)
    p, ok = skjut(F, o + d * 1.5, d, 9.0)
    p = p[ok]; p[:, 1] *= sida
    return jamna(p, steg)


def utsnitt(x0, y0, skala):
    """Punkter avlästa i en förstorad beskärning -> bildpunkter."""
    return lambda *p: [(x / skala + x0, y / skala + y0) for x, y in p]
