/** Det som står vid gatan: lyktstolpar, brevlådor, elskåp, skyltar och flaggstången. */
import { slump } from '../../slump'
import { hojd } from '../data'
import { hex, HOPPA, i, inre, ljushet, ram, type Nat, type Ram, type Snonat, type V3, type Yta } from './form'
import type { Brevlada, Lykta, Skap } from './lista'
import { BAGAR, FLAGGSTANG, GATUSKYLTAR, TAVLA } from './lista'
import { TEXT } from './material'

/** Stål som på lyktan vid nr 66 (mark/prylar.ts). */
const STAL: Yta = { farg: [0.42, 0.43, 0.435], ra: 0.5, metall: 0.55, slag: 3 }, LUCKA: Yta = { farg: [0.36, 0.37, 0.375], ra: 0.5, metall: 0.55, slag: 3 }, HUV: Yta = { farg: [0.2, 0.205, 0.21], ra: 0.45, metall: 0.4, slag: 0 }, GLAS: Yta = { farg: [1, 0.76, 0.5], ra: 0.25, slag: 7 }
const GALV: Yta = { farg: [0.5, 0.51, 0.52], ra: 0.42, metall: 0.7, slag: 3 }, SVART: Yta = { farg: [0.02, 0.021, 0.022], ra: 0.5, slag: 0 }, BETONG: Yta = { farg: [0.4, 0.39, 0.37], ra: 0.92, slag: 5 }

export interface Ljus { p: V3; n: [number, number]; /** Där pölen har sin mitt. */ m: [number, number]; r: number; styrka: number }
export function lykta(l: Lykta, m: Nat, sno: Snonat, fin: boolean): Ljus {
  const r = ram(l.x, l.z, l.n), h = l.h, s = fin ? 18 : 8
  m.mark = r.o[1]; m.ton = Math.abs(l.x * 0.37) % 1
  if (l.slag === 'gard') {
    // Låg gårdslykta: smal stolpe med en flat rund huv över glaset
    m.svarv(r, [[0.09, -0.05], [0.09, 0.015], [0.055, 0.025], [0.042, 0.05], [0.034, h - 0.32]], { ...STAL, farg: [0.1, 0.105, 0.11], metall: 0.2 }, s)
    m.svarv(r, [[0.06, h - 0.33], [0.075, h - 0.3], [0.075, h - 0.285]], HUV, s)
    m.svarv(r, [[0.07, h - 0.285], [0.082, h - 0.2], [0.082, h - 0.12]], { ...GLAS, farg: [0.5, 0.36, 0.22] }, s)
    m.svarv(r, [[0.05, h - 0.125], [0.2, h - 0.115], [0.21, h - 0.095], [0.12, h - 0.04], [0.02, h], [0, h]], HUV, s)
    sno.mossa(r, 0, h - 0.07, 0, 0.36, 0.36, 0.11, 12, 1)
    return { p: i(r, 0, h - 0.18, 0), n: l.n, m: [l.x, l.z], r: 5, styrka: 4 }
  }
  m.svarv(r, [[0.13, -0.05], [0.13, 0.015], [0.085, 0.02], [0.082, 0.035], [0.076, 1.2], [0.045, h - 0.05], [0.04, h], [0, h + 0.005]], STAL, s)
  m.lada(r, 0, 0.75, -0.072, 0.075, 0.3, 0.02, LUCKA, fin ? 0.003 : 0)
  if (fin) for (let k = 0; k < 4; k++) m.svarv(inre(r, Math.cos(k * 1.571 + 0.78) * 0.105, 0.012, Math.sin(k * 1.571 + 0.78) * 0.105), [[0.012, 0], [0.012, 0.014], [0, 0.016]], STAL, 6)
  m.ror([i(r, 0, h - 0.02, 0), i(r, 0, h + 0.05, 0.36), i(r, 0, h + 0.12, 0.75)], 0.026, STAL, fin ? 10 : 6)
  const a = inre(r, 0, h + 0.135, 1.02, -0.06)
  m.lada(a, 0, 0, 0, 0.24, 0.07, 0.62, HUV, 0.02); m.lada(a, 0, 0.045, -0.06, 0.17, 0.03, 0.36, HUV, 0.008); m.lada(a, 0, -0.036, 0.05, 0.19, 0.012, 0.42, GLAS)
  sno.mossa(a, 0, 0.05, 0, 0.23, 0.6, 0.085, 12)
  const q = i(r, 0, 0, 1.9)
  return { p: i(a, 0, -0.05, 0.05), n: l.n, m: [q[0], q[2]], r: 9.5, styrka: 7 }
}

function siffror(m: Nat, r: Ram, nr: number, x: number, y: number, z: number, h: number, yta: Yta, ljus: boolean) {
  const s = String(nr), b = h * TEXT.siffra(0).b
  ;[...s].forEach((c, k) => m.text(r, x + (k - (s.length - 1) / 2) * b * 0.72, y, z, b * 0.72, h, inkapad(TEXT.siffra(Number(c)).uv), yta, ljus))
}
/** Siffran fyller mitten av sin ruta: klipp luften i sidled. */
const inkapad = ([a, b, c, d]: readonly number[]): [number, number, number, number] => { const k = (c - a) * 0.14; return [a + k, b, c - k, d] }

export function brevlada(b: Brevlada, m: Nat, sno: Snonat, fin: boolean) {
  const s = slump(b.nr * 71 + 5), r0 = ram(b.x, b.z, b.n), r = inre(r0, 0, 0, 0, (s() - 0.5) * 0.03, (s() - 0.5) * 0.14, (s() - 0.5) * 0.035), F = hex(b.farg), y: Yta = { farg: F, ra: 0.42, slag: 0 }, mork: Yta = { farg: [F[0] * 0.55, F[1] * 0.55, F[2] * 0.55], ra: 0.5, slag: 0 }, ljus = ljushet(F) < 0.3, fas = 0.006
  m.mark = r.o[1]; m.ton = s()
  if (b.stil === 'stolpe') {
    const H = 0.98 + s() * 0.1, B = 0.36, D = 0.21, tra = s() < 0.35 && b.nr !== 10 && b.nr !== 12
    if (tra) m.lada(r, 0, H / 2 - 0.2, -0.03, 0.09, H + 0.3, 0.09, { farg: [0.2, 0.17, 0.135], ra: 0.9, slag: 2 }, 0.005, HOPPA.ner)
    else { m.ror([i(r, 0, -0.2, -0.03), i(r, 0, H + 0.02, -0.03)], 0.025, GALV, fin ? 12 : 7) }
    m.lada(r, 0, H + 0.0, 0, 0.2, 0.012, 0.15, GALV)
    // Lådan: lägre fram än bak, med lock som skjuter ut och en springa under
    m.lada(r, 0, H + 0.165, 0, B, 0.31, D, y, fas, HOPPA.upp)
    const l = inre(r, 0, H + 0.352, 0.004, 0.27)
    m.lada(r, 0, H + 0.33, -0.035, B - 0.004, 0.05, D - 0.075, mork, 0)
    m.lada(l, 0, 0, 0, B + 0.03, 0.014, D + 0.05, y, 0.005); m.lada(l, 0, -0.014, D / 2 + 0.018, B + 0.03, 0.03, 0.012, y, 0.004)
    m.lada(r, 0, H + 0.302, D / 2 + 0.0015, B - 0.05, 0.006, 0.002, SVART, 0, HOPPA.bak)
    m.lada(r, B / 2 - 0.045, H + 0.2, D / 2 + 0.004, 0.018, 0.022, 0.008, GALV)
    siffror(m, r, b.nr, 0, H + 0.13, D / 2 + 0.002, 0.095, y, ljus)
    sno.mossa(l, 0, 0.007, 0, B + 0.03, D + 0.05, 0.115)
  } else if (b.stil === 'pelare') {
    const H = b.h ?? 1, B = 0.3, D = 0.34
    m.lada(r, 0, 0.0, 0, B + 0.03, 0.09, D + 0.03, { farg: [0.06, 0.06, 0.06], ra: 0.7, slag: 0 }, 0, HOPPA.ner)
    if (b.bage) {
      // Välvt plåttak
      m.lada(r, 0, (H - 0.05) / 2, 0, B, H - 0.05, D, y, fas, HOPPA.upp + HOPPA.ner)
      const n = fin ? 9 : 5
      for (let k = 0; k < n; k++) {
        const v0 = Math.PI * (k / n), v1 = Math.PI * ((k + 1) / n), q = (v: number, z: number, R = 1): V3 => i(r, -Math.cos(v) * (B / 2 + 0.012) * R, H - 0.07 + Math.sin(v) * 0.085 * R, z), nn = (v: number): V3 => { const a = i({ ...r, o: [0, 0, 0] }, -Math.cos(v) * 0.5, Math.sin(v), 0), l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l] }, z = D / 2 + 0.02
        m.ruta(m.horn(q(v0, z), nn(v0), v0 * 0.1, z, y), m.horn(q(v1, z), nn(v1), v1 * 0.1, z, y), m.horn(q(v1, -z), nn(v1), v1 * 0.1, -z, y), m.horn(q(v0, -z), nn(v0), v0 * 0.1, -z, y))
        for (const t of [1, -1]) { const a = m.horn(i(r, 0, H - 0.07, z * t), [r.Z[0] * t, 0, r.Z[2] * t], 0, 0, y), c = m.horn(q(v0, z * t), [r.Z[0] * t, 0, r.Z[2] * t], 0, 0, y), d = m.horn(q(v1, z * t), [r.Z[0] * t, 0, r.Z[2] * t], 0, 0, y); if (t > 0) m.tri(a, d, c); else m.tri(a, c, d) }
      }
      sno.mossa(r, 0, H - 0.01, 0, B * 0.86, D + 0.02, 0.13)
    } else { m.lada(r, 0, H / 2, 0, B, H, D, y, fas, HOPPA.ner); m.lada(r, 0, H + 0.008, 0, B + 0.03, 0.018, D + 0.03, y, 0.005); sno.mossa(r, 0, H + 0.016, 0, B + 0.02, D + 0.02, 0.13) }
    // Inkast, lucka och lås
    m.lada(r, 0, H - 0.17, D / 2 + 0.005, B - 0.06, 0.05, 0.012, mork, 0.003); m.lada(r, 0, H - 0.19, D / 2 + 0.0118, B - 0.09, 0.008, 0.002, SVART, 0, HOPPA.bak)
    for (const [x, yy, bb, hh] of [[0, H - 0.235, B - 0.04, 0.005], [0, 0.32, B - 0.04, 0.005], [B / 2 - 0.02, (H + 0.085) / 2, 0.005, H - 0.555], [0.02 - B / 2, (H + 0.085) / 2, 0.005, H - 0.555]] as const) m.lada(r, x, yy, D / 2 + 0.001, bb, hh, 0.002, SVART, 0, HOPPA.bak)
    m.lada(r, B / 2 - 0.05, H - 0.4, D / 2 + 0.004, 0.018, 0.026, 0.008, GALV)
    siffror(m, r, b.nr, 0, H - 0.33, D / 2 + 0.002, 0.105, y, ljus)
  } else {
    // Bred låda på två ben
    const H = b.h ?? 1, B = 0.5, D = 0.36, h = 0.42
    for (const x of [-1, 1]) m.lada(r, x * (B / 2 - 0.05), (H - h) / 2 - 0.1, 0, 0.04, H - h + 0.2, 0.04, GALV, 0)
    m.lada(r, 0, H - h / 2, 0, B, h, D, y, 0.01)
    const l = inre(r, 0, H + 0.03, 0.005, 0.16)
    m.lada(r, 0, H + 0.01, -0.03, B - 0.01, 0.05, D - 0.08, mork); m.lada(l, 0, 0.012, 0, B + 0.03, 0.02, D + 0.05, y, 0.006)
    m.lada(r, 0, H - 0.055, D / 2 + 0.002, B - 0.08, 0.012, 0.003, SVART, 0, HOPPA.bak); siffror(m, r, b.nr, 0, H - 0.2, D / 2 + 0.002, 0.13, y, ljus)
    sno.mossa(l, 0, 0.02, 0, B + 0.03, D + 0.05, 0.13)
  }
}

export function skap(s: Skap, m: Nat, sno: Snonat, k: number) {
  // Det breda skåpet lutar lite, som på filmen
  const r = inre(ram(s.x, s.z, s.n), 0, 0, 0, k === 1 ? -0.03 : 0.008, 0, k === 1 ? 0.018 : 0), y: Yta = { farg: [0.47, 0.485, 0.47], ra: 0.55, slag: 0 }, { b, d, h } = s, dorrar = b > 1 ? 3 : b > 0.6 ? 2 : 1
  m.mark = r.o[1]; m.ton = 0.3 + k * 0.17
  m.lada(r, 0, 0.0, 0, b - 0.02, 0.2, d - 0.02, { farg: [0.2, 0.2, 0.19], ra: 0.9, slag: 5 }, 0, HOPPA.ner)
  m.lada(r, 0, h / 2 + 0.04, 0, b, h - 0.12, d, y, 0.006, HOPPA.ner); m.lada(inre(r, 0, h - 0.005, 0.005, 0.03), 0, 0, 0, b + 0.05, 0.03, d + 0.05, y, 0.008)
  for (let q = 0; q <= dorrar; q++) m.lada(r, -b / 2 + 0.02 + ((b - 0.04) * q) / dorrar, h / 2 + 0.03, d / 2 + 0.001, 0.005, h - 0.2, 0.002, SVART, 0, HOPPA.bak)
  for (const v of [0.13, h - 0.07]) m.lada(r, 0, v, d / 2 + 0.001, b - 0.04, 0.005, 0.002, SVART, 0, HOPPA.bak)
  for (let q = 0; q < dorrar; q++) {
    const x = -b / 2 + 0.02 + ((b - 0.04) * (q + 0.86)) / dorrar
    m.lada(r, x, h * 0.55, d / 2 + 0.006, 0.02, 0.1, 0.014, { farg: [0.12, 0.12, 0.12], ra: 0.5, slag: 0 }, 0.003)
    for (let a = 0; a < 5; a++) m.lada(r, x - ((b - 0.04) * 0.36) / dorrar, h - 0.14 - a * 0.022, d / 2 + 0.002, Math.min(0.2, b * 0.4), 0.007, 0.003, { farg: [0.1, 0.1, 0.1], ra: 0.8, slag: 0 }, 0, HOPPA.bak)
  }
  // Varningsskylten: gul med svart kant
  m.lada(r, b / 2 - (b - 0.04) / dorrar / 2, h * 0.72, d / 2 + 0.0015, 0.09, 0.075, 0.002, { farg: [0.75, 0.52, 0.02], ra: 0.5, slag: 0 }, 0, HOPPA.bak)
  sno.mossa(inre(r, 0, h + 0.01, 0.005, 0.03), 0, 0, 0, b + 0.04, d + 0.04, 0.13)
}

export function skyltar(m: Nat, sno: Snonat, fin: boolean) {
  const s = fin ? 14 : 8
  for (const g of GATUSKYLTAR) {
    // Blå skylt med vita bokstäver på två stolpfästen, läsbar från båda hållen
    const r = ram(g.x, g.z, g.n), H = 2.55, h = 0.18, b = h * TEXT.gatan.b, bla: Yta = { farg: [0.004, 0.075, 0.3], ra: 0.34, slag: 0 }
    m.mark = r.o[1]; m.ton = 0.4
    m.svarv(r, [[0.15, -0.1], [0.15, 0.02], [0.11, 0.05], [0.035, 0.055]], BETONG, s)
    m.ror([i(r, 0, 0, 0), i(r, 0, H, 0)], 0.03, GALV, s, true)
    m.lada(r, 0, H - 0.16, 0.043, b, h, 0.004, bla, 0, HOPPA.fram + HOPPA.bak)
    m.text(r, 0, H - 0.16, 0.0452, b, h, TEXT.gatan.uv, bla, true)
    m.text({ o: r.o, X: [-r.X[0], 0, -r.X[2]], Y: r.Y, Z: [-r.Z[0], 0, -r.Z[2]] }, 0, H - 0.16, -0.0408, b, h, TEXT.gatan.uv, bla, true)
    for (const y of [-0.045, 0.045]) m.lada(r, 0, H - 0.16 + y, 0, 0.1, 0.022, 0.078, GALV, 0.004)
    sno.mossa(r, 0, H, 0, 0.065, 0.065, 0.05, 8); sno.strang(Array.from({ length: 5 }, (_, k) => i(r, (k / 4 - 0.5) * b * 0.96, H - 0.07, 0.043)), 0.012, () => 0.02)
  }
  for (const g of BAGAR) {
    // Galvad båge med rostbrun platta upptill
    const r = ram(g.x, g.z, g.n), H = 1.28, B = 0.36, P: V3[] = [i(r, -B / 2, -0.1, 0), i(r, -B / 2, H - B / 2, 0)], n = fin ? 12 : 7
    m.mark = r.o[1]; m.ton = 0.6
    for (let k = 1; k <= n; k++) { const v = (Math.PI * k) / n; P.push(i(r, -Math.cos(v) * (B / 2), H - B / 2 + Math.sin(v) * (B / 2), 0)) }
    P.push(i(r, B / 2, -0.1, 0))
    m.ror(P, 0.024, { farg: [0.62, 0.63, 0.62], ra: 0.42, metall: 0.3, slag: 3 }, fin ? 10 : 6)
    const plat: Yta = { farg: [0.2, 0.066, 0.034], ra: 0.6, slag: 0 }, kant: V3[] = [i(r, B / 2 - 0.015, H - 0.62, 0), ...Array.from({ length: n + 1 }, (_, k) => i(r, Math.cos((Math.PI * k) / n) * (B / 2 - 0.015), H - B / 2 + Math.sin((Math.PI * k) / n) * (B / 2 - 0.015), 0)), i(r, 0.015 - B / 2, H - 0.62, 0)]
    for (const t of [1, -1]) { const N: V3 = [r.Z[0] * t, 0, r.Z[2] * t], id = kant.map((p) => m.horn([p[0] + N[0] * 0.003, p[1], p[2] + N[2] * 0.003], N, p[0], p[1], plat)); for (let k = 1; k < id.length - 1; k++) if (t > 0) m.tri(id[0], id[k], id[k + 1]); else m.tri(id[0], id[k + 1], id[k]) }
    sno.strang(Array.from({ length: 6 }, (_, k) => { const v = Math.PI * (0.26 + (0.48 * k) / 5); return i(r, -Math.cos(v) * (B / 2), H - B / 2 + Math.sin(v) * (B / 2 + 0.02), 0) }), 0.05, () => 0.04)
  }
  {
    // Den vita tavlan: två stolpar och en ram
    const { a, b, h, over } = TAVLA, L = Math.hypot(b[0] - a[0], b[1] - a[1]), xm = (a[0] + b[0]) / 2, zm = (a[1] + b[1]) / 2, r = ram(xm, zm, [0, -1]), vit: Yta = { farg: [0.78, 0.78, 0.76], ra: 0.45, slag: 0 }
    m.mark = r.o[1]; m.ton = 0.5
    for (const t of [-1, 1]) { m.lada(r, t * (L / 2 - 0.25), (over + h) / 2 - 0.1, -0.05, 0.08, over + h + 0.2, 0.08, GALV, 0.005); sno.mossa(r, t * (L / 2 - 0.25), over + h, -0.05, 0.08, 0.08, 0.05, 8) }
    m.lada(r, 0, over + h / 2, 0.01, L, h, 0.03, vit, 0.005, HOPPA.fram); m.lada(r, 0, over + h / 2, 0.0235, L - 0.012, h - 0.012, 0.004, vit, 0, HOPPA.bak)
    const tb = L * 0.72; m.text(r, 0, over + h * 0.52, 0.0265, tb, tb / TEXT.tavla.b, TEXT.tavla.uv, vit, false)
    sno.strang(Array.from({ length: 11 }, (_, k) => i(r, (k / 10 - 0.5) * L * 0.99, over + h, 0.005)), 0.05, (k) => 0.035 + 0.01 * (k % 3))
  }
  {
    // Flaggstången i sin runda rabatt: vit, avsmalnande, med fot, lina och knopp
    const { x, z, h, ring } = FLAGGSTANG, r = ram(x, z, [0, -1]), vit: Yta = { farg: [0.8, 0.8, 0.79], ra: 0.32, slag: 0 }
    m.mark = r.o[1]; m.ton = 0.5
    m.svarv(r, [[0.2, -0.1], [0.2, 0.12], [0.075, 0.13]], BETONG, s); for (const t of [-1, 1]) m.lada(r, t * 0.085, 0.4, 0, 0.02, 0.75, 0.09, GALV, 0.004)
    m.svarv(r, [[0.066, 0.1], [0.064, h * 0.3], [0.052, h * 0.65], [0.034, h - 0.1], [0.03, h]], vit, fin ? 18 : 10)
    m.svarv(r, [[0.03, h], [0.05, h + 0.02], [0.05, h + 0.03], [0.02, h + 0.04], [0.045, h + 0.06], [0.06, h + 0.1], [0.045, h + 0.14], [0, h + 0.16]], { farg: [0.6, 0.38, 0.08], ra: 0.3, metall: 0.75, slag: 0 }, s)
    m.ror(Array.from({ length: 8 }, (_, k) => i(r, 0.075 - 0.03 * (k / 7) + 0.012 * Math.sin((k / 7) * Math.PI), 1.15 + ((h - 1.3) * k) / 7, 0)), 0.004, { farg: [0.6, 0.6, 0.58], ra: 0.8, slag: 6 }, 4)
    m.lada(r, 0.078, 1.15, 0, 0.03, 0.16, 0.02, GALV, 0.004)
    // Ringen av kantsten
    const n = 26, sl = slump(44)
    for (let k = 0; k < n; k++) { const v = (k / n) * Math.PI * 2, c = Math.cos(v), e = Math.sin(v), px = x + c * ring, pz = z + e * ring, q = ram(px, pz, [c, e]), t = 0.8 + sl() * 0.4; m.mark = q.o[1]; m.ton = sl(); m.lada(q, 0, 0.02, 0, (Math.PI * 2 * ring) / n - 0.012, 0.22, 0.11, { farg: [0.3 * t, 0.295 * t, 0.28 * t], ra: 0.92, slag: 5 }, 0.01, HOPPA.ner); if (hojd(px, pz) > -99) sno.mossa(q, 0, 0.13, 0, 0.43, 0.12, 0.06, 8) }
  }
}
