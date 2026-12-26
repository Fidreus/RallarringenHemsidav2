/**
 * Bygger ett fyrfotadjur ur sina mått: leder, hud och allt smått i ansiktet, i ett enda nät. Kroppen formas av mjukt hoplagda klot och koner,
 * och näten läggs som rutnät utanpå (varv runt ryggraden, benen, svansen och huvudet), så att de följer formen och böjer sig fint.
 * Rutnäten har ett grovt index också, med varannan rad, som används på håll. Pälsen läggs på i hörnshadern, se pals.ts.
 * Ram: x åt djurets vänster, y upp, z framåt, origo på marken mellan tassarna.
 */
import { BufferAttribute, InstancedBufferGeometry, IntType } from 'three/webgpu'
import { slump } from '../../slump'
import type { Kvalitet } from '../../typer'
import type { Utseende } from './utseende'

export type P3 = [number, number, number]
/** Ben i skelettet. V = djurets vänster (+x). */
export const B = {
  bak: 0, rygg1: 1, rygg2: 2, brost: 3, hals: 4, huvud: 5, lock: 6, oraV: 7, oraH: 8, svans: 9, // sex stycken, 9 till 14
  framV: 15, framH: 18, //  överarm, underarm, tass
  bakV: 21, bakH: 25, //   lår, skank, mellanfot, tår
  mage: 29, mark: 30, fot: 31, // skuggfläcken, och en liten under varje tass: fram v, fram h, bak v, bak h
  sak: 35, // dosan eller brickan i halsbandet
  antal: 36
} as const
export const SVANSLED = 6
/** Vad en yta är. Under 1 = päls, där bråkdelen säger hur mycket den delar sig i tofsar. */
export const YTA = { oga: 1.5, vat: 2.5, band: 3.5, har: 4.5, skugga: 5.5, hud: 6.5 } as const

const { abs, cos, hypot, max, min, sin, sqrt, PI } = Math
export const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const mjuk = (a: number, b: number, v: number) => { const t = klamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const mix3 = (a: P3, b: P3, t: number): P3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const plus = (a: P3, b: P3, s = 1): P3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
export const kryss = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const prick = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const enhet = (a: P3): P3 => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
/** Färgen linjär. Den sparas som roten ur, så att de mörka tonerna räcker till med åtta bitar. */
export const farg = (s: string): P3 => [1, 3, 5].map((i) => (parseInt(s.slice(i, i + 2), 16) / 255) ** 2.2) as P3

export interface Benled { S: P3; E: P3; W: P3; F: P3 } //  bog, armbåge, handled, trampdyna
export interface Bakled { H: P3; K: P3; A: P3; F: P3 } //  höft, knä, has, trampdyna
export interface Leder { ben: P3[]; fram: [Benled, Benled]; bak: [Bakled, Bakled]; svansled: number; huvudmitt: P3; oga: P3; /** Lederna som dosan eller brickan följer, med vikt. */ fast: [number, number][] }

/** Ledernas platser i vila, stående. */
export function leder(u: Utseende): Leder {
  const { ben: b, kropp: k, tjock: t, huvud: hs, svans, grov, rak } = u.matt, ut: P3[] = Array.from({ length: B.antal }, () => [0, 0, 0])
  const bak: P3 = [0, b + 0.12 * t, -0.58 * k], brost: P3 = [0, b + 0.06 * t, 0.36 * k], hals: P3 = [0, b + 0.35 * t, 0.36 * k + 0.5 * t], huvud = plus(hals, [0, 0.036 * hs, 0.05 * hs])
  ut[B.bak] = bak; ut[B.rygg1] = mix3(bak, brost, 0.34); ut[B.rygg2] = mix3(bak, brost, 0.67); ut[B.brost] = brost; ut[B.hals] = hals; ut[B.huvud] = huvud
  const mitt = plus(huvud, [0, 0.01 * hs, 0.03 * hs]), oga: P3 = [0.0192 * hs, 0.0035 * hs, 0.0305 * hs]
  ut[B.lock] = plus(mitt, [0, oga[1], oga[2]])
  for (const s of [1, -1]) ut[s > 0 ? B.oraV : B.oraH] = plus(mitt, [s * (0.027 + 0.005 * u.matt.oronut) * hs, (0.029 - 0.007 * u.matt.oronut) * hs, (0.014 * u.matt.oronut - 0.008) * hs])
  for (let i = 0; i < SVANSLED; i++) ut[B.svans + i] = [0, b + 0.5 * t, -0.58 * k - 0.82 * t - (i * svans) / SVANSLED]
  const fram = [1, -1].map((s): Benled => {
    const z = 0.36 * k + 0.28 * t, W: P3 = [s * 0.56 * t, 0.195 * b, z - 0.12 * b]
    return { S: [s * 0.6 * t, 0.95 * b, z], E: [s * 0.64 * t, 0.53 * b, z - mix(0.26, 0.17, rak) * b], W, F: [s * 0.56 * t, 0, W[2] + 0.02 * grov] }
  }) as [Benled, Benled]
  const bakb = [1, -1].map((s): Bakled => {
    const z = -0.56 * k
    return { H: [s * 0.58 * t, 0.98 * b, z], K: [s * 0.74 * t, 0.6 * b, z + mix(0.3, 0.19, rak) * b], A: [s * 0.62 * t, 0.37 * b, z - mix(0.14, 0.11, rak) * b], F: [s * 0.6 * t, 0.085 * b, z + 0.02 * b] }
  }) as [Bakled, Bakled]
  fram.forEach((l, i) => { const n = i ? B.framH : B.framV; ut[n] = l.S; ut[n + 1] = l.E; ut[n + 2] = l.W })
  bakb.forEach((l, i) => { const n = i ? B.bakH : B.bakV; ut[n] = l.H; ut[n + 1] = l.K; ut[n + 2] = l.A; ut[n + 3] = l.F })
  ut[B.mage] = [0, b - 0.3 * t, -0.08 * k]
  ;[fram[0].F, fram[1].F, bakb[0].F, bakb[1].F].forEach((p, i) => (ut[B.fot + i] = [p[0], 0, p[2]]))
  return { ben: ut, fram, bak: bakb, svansled: svans / SVANSLED, huvudmitt: mitt, oga, fast: [] }
}

// Formen ----------------------------------------------------------------------------------------------

export type Avst = (x: number, y: number, z: number) => number
export const agg = (c: P3, r: P3): Avst => (x, y, z) => {
  const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k0 = sqrt(a * a + b * b + d * d), k1 = hypot(a / r[0], b / r[1], d / r[2])
  return k0 < 1e-4 ? -min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1
}
export const kon = (a: P3, b: P3, ra: number, rb: number): Avst => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], t = klamp((px * bx + py * by + pz * bz) / l2)
    return hypot(px - bx * t, py - by * t, pz - bz * t) - ra - (rb - ra) * t
  }
}
export const smin = (a: number, b: number, k: number) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25 }
export const ihop = (k: number, ...d: Avst[]): Avst => (x, y, z) => { let r = d[0](x, y, z); for (let i = 1; i < d.length; i++) r = smin(r, d[i](x, y, z), k); return r }
export function lutning(d: Avst, p: P3, e = 0.0015): P3 {
  const a = d(p[0] + e, p[1] - e, p[2] - e), b = d(p[0] - e, p[1] - e, p[2] + e), c = d(p[0] - e, p[1] + e, p[2] - e), f = d(p[0] + e, p[1] + e, p[2] + e)
  return enhet([a - b - c + f, -a - b + c + f, -a + b - c + f])
}

// Nätet ------------------------------------------------------------------------------------------------

/** Det som en hörnpunkt bär. */
export interface Horn { farg: P3; rand: number; langd: number; yta: number; fas: number; ao: number; kam: P3; vikt: [number, number][] }
export type Vikt = [number, number][]

export class Nat {
  p: number[] = []; n: number[] = []; f: number[] = []; d: number[] = []; k: number[] = []; b: number[] = []; w: number[] = []
  fin: number[] = []; grov: number[] = []
  get antal() { return this.p.length / 3 }
  horn(p: P3, n: P3, h: Horn) {
    this.p.push(...p); this.n.push(...n); this.k.push(...h.kam, 1)
    for (const v of h.farg) this.f.push(Math.round(255 * sqrt(klamp(v))))
    this.f.push(Math.round(255 * klamp(h.rand)))
    this.d.push(h.langd, h.yta, h.fas, h.ao)
    const v = h.vikt.filter((q) => q[1] > 0.004).sort((x, y) => y[1] - x[1]).slice(0, 4), s = v.reduce((x, q) => x + q[1], 0)
    let kvar = 255
    for (let i = 0; i < 4; i++) { const q = i < v.length ? (i === v.length - 1 ? kvar : min(kvar, Math.round((v[i][1] / s) * 255))) : 0; kvar -= q; this.b.push(i < v.length ? v[i][0] : 0); this.w.push(q) }
  }
  /**
   * Rutnät med nu gånger nv rutor. `varv` = u går runt och möts. `ut` ger ungefär åt vilket håll ytan vetter, så att den hamnar rättvänd.
   * Normalerna räknas ur rutnätet om `yta` inte ger egna. `barafin` = visas inte på håll.
   */
  rutnat(nu: number, nv: number, varv: boolean, plats: (i: number, j: number) => P3, ut: (p: P3, i: number, j: number) => P3, yta: (p: P3, n: P3, i: number, j: number) => Horn, o: { normal?: (p: P3, n: P3, i: number, j: number) => P3; barafin?: boolean } = {}) {
    const bas = this.antal, rad = varv ? nu : nu + 1, P: P3[] = []
    for (let j = 0; j <= nv; j++) for (let i = 0; i < rad; i++) P.push(plats(i, j))
    const q = (i: number, j: number) => P[klamp(j, 0, nv) * rad + (varv ? (i + nu) % nu : klamp(i, 0, nu))], N: P3[] = []
    let sida = 0
    for (let j = 0; j <= nv; j++) for (let i = 0; i < rad; i++) {
      let n = kryss(plus(q(i + 1, j), q(i - 1, j), -1), plus(q(i, j + 1), q(i, j - 1), -1))
      if (hypot(...n) < 1e-12) n = [0, 0, 0]
      n = enhet(n); N.push(n)
      sida += prick(n, ut(q(i, j), i, j))
    }
    const v = sida < 0 ? -1 : 1
    for (let j = 0; j <= nv; j++) for (let i = 0; i < rad; i++) {
      const p = q(i, j)
      let n = N[j * rad + i]
      n = hypot(...n) < 0.5 ? enhet(ut(p, i, j)) : [n[0] * v, n[1] * v, n[2] * v]
      if (o.normal) n = o.normal(p, n, i, j)
      this.horn(p, n, yta(p, n, i, j))
    }
    const lagg = (l: number[], s: number) => {
      for (let j = 0; j < nv; j += s) for (let i = 0; i < nu; i += s) {
        const a = bas + j * rad + i, b = bas + j * rad + (varv ? (i + s) % nu : i + s), c = a + s * rad, e = b + s * rad
        const tri = (x: number, y: number, z: number) => { if (hypot(this.p[x * 3] - this.p[y * 3], this.p[x * 3 + 1] - this.p[y * 3 + 1], this.p[x * 3 + 2] - this.p[y * 3 + 2]) > 1e-7 && hypot(this.p[z * 3] - this.p[y * 3], this.p[z * 3 + 1] - this.p[y * 3 + 1], this.p[z * 3 + 2] - this.p[y * 3 + 2]) > 1e-7 && hypot(this.p[z * 3] - this.p[x * 3], this.p[z * 3 + 1] - this.p[x * 3 + 1], this.p[z * 3 + 2] - this.p[x * 3 + 2]) > 1e-7) { if (v > 0) l.push(x, y, z); else l.push(x, z, y) } }
        tri(a, b, c); tri(b, e, c)
      }
    }
    lagg(this.fin, 1)
    if (!o.barafin) lagg(this.grov, nu % 2 || nv % 2 ? 1 : 2)
  }
}

/** Mjuk kurva genom punkterna (Catmull-Rom), t från 0 till antal - 1. */
export function kurva(P: number[][], t: number): number[] {
  const i = klamp(Math.floor(t), 0, P.length - 2), u = t - i, a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)]
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u))
}

/** Rutnätens täthet: runt kroppen, längs kroppen, runt benen, längs benen, runt och längs huvudet, runt och längs svansen. Alla jämna. */
const TATHET: Record<Kvalitet, number[]> = { lag: [14, 14, 6, 12, 16, 12, 6, 8], mellan: [18, 18, 8, 14, 22, 16, 8, 10], hog: [26, 26, 12, 20, 32, 24, 12, 14] }

export interface Djurnat { geometri: InstancedBufferGeometry; leder: Leder; /** Var det fina och det grova indexet börjar och hur långt de är. */ fin: [number, number]; grov: [number, number]; radie: number }

export function byggDjur(u: Utseende, kval: Kvalitet): Djurnat {
  const [su, sv, bu, bv, hu, hv, tu, tv] = TATHET[kval], L = leder(u), m = u.matt, { ben: b, kropp: k, tjock: t, huvud: hs, grov: g } = m, nat = new Nat(), J = L.ben, C = L.huvudmitt, Q = u.pals
  const F = Object.fromEntries(Object.entries(u.farg).map(([n, v]) => [n, v ? farg(v) : null])) as Record<string, P3>, rnd = slump(977), yvig = mjuk(0.02, 0.045, Q.svans), strak = u.strak ?? 0

  // Kroppen: bäcken, mage, bringa och hals
  const magy = b + max(0, 1 - m.mage) * 0.9 * t + (m.mage > 1 ? 0.12 : -0.04) * t, bringa: P3 = [0, b - 0.02 * t, 0.36 * k]
  const hudKropp = ihop(0.6 * t, agg([0, b + 0.08 * t, -0.58 * k - 0.05 * t], [0.88 * t, 0.94 * t, 0.98 * t]), agg([0, magy, -0.12 * k], [1.03 * t * m.mage, 0.98 * t * m.mage, 0.6 * k]), agg(bringa, [0.92 * t, 1.02 * t, 1.05 * t]), kon([0, b + 0.22 * t, 0.36 * k + 0.35 * t], J[B.huvud], 0.68 * t, 0.038 * hs))
  // Benen, som väg med halva bredden i sidled och längs
  const vagFram = (l: Benled, s: number) => { const { S, E, W } = l, z = W[2], x = W[0]; return [
    [S[0] - s * 0.012 * g, S[1] + 0.3 * t, S[2] - 0.1 * t, 0.018 * g, 0.03 * g], [S[0], S[1], S[2], 0.022 * g, 0.034 * g], [...mix3(S, E, 0.55), 0.0195 * g, 0.027 * g], [...plus(E, [0, 0, 0.004 * g]), 0.0165 * g, 0.0195 * g], [...mix3(E, W, 0.5), 0.0142 * g, 0.0155 * g],
    [x, W[1], z, 0.0128 * g, 0.0135 * g], [x, max(0.02 * g, W[1] * 0.5), z + 0.005 * g, 0.0145 * g, 0.0145 * g], [x, 0.0125 * g, z + 0.018 * g, 0.0168 * g, 0.0122 * g], [x, 0.0108 * g, z + 0.032 * g, 0.0148 * g, 0.0104 * g], [x, 0.0095 * g, z + 0.0395 * g, 0.007 * g, 0.005 * g]] }
  const vagBak = (l: Bakled, s: number) => { const { H, K, A, F: T } = l, z = T[2], x = T[0]; return [
    [H[0] - s * 0.02 * g, H[1] + 0.34 * t, H[2], 0.02 * g, 0.036 * g], [H[0], H[1], H[2] + 0.02 * b, 0.027 * g, 0.045 * g], [...plus(mix3(H, K, 0.6), [0, 0, -0.06 * b]), 0.0255 * g, 0.038 * g], [...plus(K, [0, -0.04 * b, -0.06 * b]), 0.02 * g, 0.026 * g], [...mix3(K, A, 0.58), 0.0142 * g, 0.018 * g],
    [A[0], A[1], A[2] + 0.004 * g, 0.0108 * g, 0.0128 * g], [...mix3(A, [x, 0.018 * g, z], 0.5), 0.0112 * g, 0.0118 * g], [x, 0.0125 * g, z + 0.002 * g, 0.0152 * g, 0.0125 * g], [x, 0.0108 * g, z + 0.021 * g, 0.0148 * g, 0.0104 * g], [x, 0.0095 * g, z + 0.0295 * g, 0.007 * g, 0.005 * g]] }
  const vagar = [vagFram(L.fram[0], 1), vagFram(L.fram[1], -1), vagBak(L.bak[0], 1), vagBak(L.bak[1], -1)]
  const benhud = vagar.map((v) => ihop(0.004, ...v.slice(1, -1).map((p, i) => kon(p.slice(0, 3) as P3, v[i + 2].slice(0, 3) as P3, (p[3] + p[4]) / 2, (v[i + 2][3] + v[i + 2][4]) / 2)).slice(0, 5)))

  // Huvudet, i egna mått runt mitten
  const H = (d: Avst): Avst => (x, y, z) => d(x - C[0], y - C[1], z - C[2])
  const q = (x: number, y: number, z: number): P3 => [x * hs, y * hs, z * hs], par = (f: (s: number) => Avst): Avst[] => [f(1), f(-1)], ogar = 0.0099 * hs * m.oga
  const ansikte = ihop(0.012 * hs, agg(q(0, 0.004, -0.006), q(0.041, 0.037, 0.043)), ...par((s) => agg(q(s * 0.021, -0.011, 0.009), q(0.0225, 0.0205, 0.0245))), ...par((s) => agg(q(s * 0.0088, -0.0165, 0.0375), q(0.0118, 0.0098, 0.0112))), kon(q(0, 0.013, 0.027), q(0, -0.0065, 0.0425), 0.0115 * hs, 0.0072 * hs), agg(q(0, -0.0265, 0.0325), q(0.0085, 0.007, 0.009)), ...par((s) => agg(q(s * 0.018, 0.0155, 0.0225), q(0.013, 0.007, 0.01))))
  const hala = par((s) => agg([s * L.oga[0], L.oga[1], L.oga[2] + 0.004 * hs], [ogar * 1.02, ogar * 0.98, ogar * 0.95]))
  const hudHuvud = H((x, y, z) => { let d = ansikte(x, y, z); for (const o of hala) d = -smin(-d, o(x, y, z), 0.005 * hs); return d })

  /** Hur öppet det är runt en punkt: 1 = fritt, 0 = instängt. Bakas in i hörnen, i vila. */
  const allt = (p: P3, utom: number) => { let d = utom === 9 ? hudHuvud(...p) : min(hudKropp(...p), hudHuvud(...p)); benhud.forEach((f, i) => { if (i !== utom) d = min(d, f(...p)) }); return d }
  const oppet = (p: P3, n: P3, utom = -1) => {
    let s = 0
    for (const [a, v] of [[0.02, 0.45], [0.05, 0.35], [0.1, 0.2]]) s += v * klamp((a - max(0, allt(plus(p, n, a), utom))) / a)
    return klamp(1 - s * 0.85) * mix(0.62, 1, mjuk(-0.02, 0.5 * b, p[1] + (n[1] < 0 ? 0 : b * 0.4)))
  }
  /** Kamriktning längs ytan. */
  const kamma = (r: P3, n: P3): P3 => { const d = prick(r, n), v = enhet(plus(r, n, -d)); return v }
  /** Mjuk övergång mellan två former: ytan trycks ut där de möts, och normalen blandas. */
  const mot = (p: P3, n: P3, andra: Avst, k2: number): P3 => { const d = andra(...p), h = klamp(0.5 - (0.5 * d) / k2); return h <= 0 ? n : enhet(mix3(n, lutning(andra, p), h * 0.9)) }

  /** Färgen på kroppen. Benens fästen får samma, så att skarven inte syns. */
  const kroppsyta = (p: P3, n: P3) => {
    const fram = mjuk(0.16 * k, 0.36 * k + 0.45 * t, p[2] + (n[2] * 0.3 - n[1] * 0.12) * t), under = mjuk(0.15, -0.75, n[1]), bakat = mjuk(-0.1, 0.75, -n[2]) * mjuk(0.5, -0.4, n[1])
    const krage = fram * (u.rander ? mjuk(0.75, 0.05, n[1] - n[2] * 0.25) : 1), sid = mjuk(0.75, 0.1, n[1]), S = J[B.svans]
    // Svansens färg tonar in över rumpan
    const rumpa = yvig * 0.8 * mjuk(1.05 * t, 0.22 * t, hypot(p[0], (p[1] - S[1]) * 0.8, p[2] - S[2]))
    return { fram, under, bakat, krage, sid, farg: mix3(mix3(mix3(mix3(F.rygg, F.sida, sid), F.mage, under), F.krage, krage), F.svans, rumpa) }
  }

  /** Vilka leder en punkt på kroppen följer: längs ryggen, magen får gunga, halsen följer huvudet. */
  const lz = [J[B.bak][2], J[B.rygg1][2], J[B.rygg2][2], J[B.brost][2]]
  const kroppsvikt = (p: P3): Vikt => {
    let a = 0; while (a < 2 && p[2] > lz[a + 1]) a++
    const z = p[2], s = mjuk(0, 1, klamp((z - lz[a]) / (lz[a + 1] - lz[a]))), h1 = mjuk(J[B.brost][2] + 0.1 * t, J[B.hals][2] + 0.15 * t, z + (p[1] - J[B.hals][1]) * 0.35), h2 = mjuk(J[B.hals][2], J[B.huvud][2] + 0.01, z + (p[1] - J[B.huvud][1]) * 0.6) * h1, mg = 0.75 * mjuk(magy + 0.35 * t, magy - 0.7 * t, p[1]) * mjuk(-0.62 * k, -0.3 * k, z) * mjuk(0.32 * k, 0.05 * k, z), rest = (1 - h1) * (1 - mg)
    return [[a, (1 - s) * rest], [a + 1, s * rest], [B.mage, mg * (1 - h1)], [B.hals, h1 - h2], [B.huvud, h2]]
  }

  // Kroppen läggs som varv längs en axel från ändan till nacken
  {
    const axel = [[0, b + 0.08 * t, -0.58 * k - 0.1 * t], [0, magy + 0.1 * t, -0.2 * k], [0, magy + 0.12 * t, 0.12 * k], [0, bringa[1] + 0.12 * t, 0.36 * k], [...J[B.hals]], [...plus(J[B.huvud], [0, 0.004 * hs, 0.012 * hs])]]
    const solfjader = max(2, Math.round(sv * 0.17)), V: P3[][] = []
    const kastat = (o: P3, r: P3): P3 => { let l = 0.3 * t; for (let i = 0; i < 22; i++) { const d = hudKropp(o[0] + r[0] * l, o[1] + r[1] * l, o[2] + r[2] * l); l -= d * 0.85; if (abs(d) < 2e-5) break } return plus(o, r, max(l, 0.001)) }
    for (let j = 0; j <= sv; j++) {
      const a = max(0, j - solfjader) / (sv - solfjader), s = a * (axel.length - 1), o = kurva(axel, s) as P3, e = 0.02, tang = j <= solfjader ? ([0, 0, 1] as P3) : enhet(plus(kurva(axel, min(axel.length - 1, s + e)) as P3, kurva(axel, max(0, s - e)) as P3, -1)), upp = enhet(kryss(tang, [1, 0, 0])), vink = j < solfjader ? (j / solfjader) * (PI / 2) : PI / 2
      V.push(Array.from({ length: su }, (_, i) => { const f = (i / su) * 2 * PI, r: P3 = [sin(f), 0, 0], c = cos(f), rikt = enhet(plus(plus([0, 0, 0], tang, -cos(vink)), plus(plus([0, 0, 0], r), upp, c), sin(vink))); return kastat(o, rikt) }))
    }
    nat.rutnat(su, sv, true, (i, j) => {
      const p = V[j][i], n = lutning(hudKropp, p)
      let ut = 0
      for (const f of benhud) ut += min(0, f(...p)) - smin(0, f(...p), 0.03 * g) + (f(...p) > 0 ? 0 : 0) // benens fästen välver ut kroppen
      return plus(p, n, min(ut, 0.012 * g))
    }, (p, _, j) => plus(p, kurva(axel, (max(0, j - solfjader) / (sv - solfjader)) * (axel.length - 1)) as P3, -1), (p, n) => {
      const z = p[2], { fram, under, bakat, krage, farg: c } = kroppsyta(p, n), nacke = mjuk(J[B.hals][2] - 0.4 * t, J[B.hals][2] + 0.3 * t, z)
      const langd = mix(mix(mix(Q.kropp, Q.mage, under * mjuk(0, 0.4 * k, 0.45 * k - z)), Q.byxor, bakat), Q.krage * mix(1, 0.75, mjuk(0.3, 1, n[1])), fram)
      return { farg: c, rand: u.rander * (1 - krage) * (1 - under * 0.7), langd, yta: mix(u.tofs.kropp, u.tofs.krage, fram), fas: z / 0.026 + abs(p[0]) * 9, ao: mix(oppet(p, n, 9), 1, nacke * 0.5), kam: kamma([0, -0.35 - 0.8 * mjuk(0.75, 0.1, n[1]) - fram * 0.7, -1 + fram * 0.75], n), vikt: kroppsvikt(p) }
    }, { normal: (p) => { let n = lutning(hudKropp, p); for (const f of benhud) n = mot(p, n, f, 0.03 * g); return n } })
  }

  // Benen
  vagar.forEach((v, nr) => {
    const bak = nr > 1, s = nr % 2 ? -1 : 1, b0 = (bak ? B.bakV : B.framV) + (nr % 2) * (bak ? 4 : 3), n0 = v.length - 1, ring = (j: number) => { const x = (j / bv) * n0; return kurva(v, x) }
    const tang = (j: number) => enhet(plus(ring(min(bv, j + 0.4)) as P3, ring(max(0, j - 0.4)) as P3, -1))
    nat.rutnat(bu, bv, true, (i, j) => {
      const r = ring(j), T = tang(j), a = enhet(plus([1, 0, 0], T, -T[0])), c = kryss(T, a), f = ((i + 0.5) / bu) * 2 * PI, slut = j === bv ? 0.02 : 1
      const p = plus(plus(r.slice(0, 3) as P3, a, cos(f) * r[3] * slut), c, sin(f) * r[4] * slut), n = enhet(plus(p, r.slice(0, 3) as P3, -1)), d = hudKropp(...p)
      const q2 = plus(p, n, d > -0.012 ? min(d, 0) - smin(d, 0, 0.032 * g) : 0)
      if (q2[1] < 0.0015) q2[1] = 0.0015
      return q2
    }, (p, _, j) => plus(p, ring(j).slice(0, 3) as P3, -1), (p, n, _, j) => {
      const x = (j / bv) * n0, ned = tang(j), pals = mjuk(4.2, bak ? 2.4 : 1.8, x), tass = mjuk(4.6, 6, x), kr = kroppsyta(p, n), faste = mjuk(bak ? 4.3 : 3.1, bak ? 2.7 : 1.5, x), c0 = mix3(F.ben, kr.farg, faste)
      const byx = bak ? mjuk(0.1, -0.7, n[2]) * mjuk(5, 3, x) : mjuk(0.2, -0.8, n[2]) * mjuk(4.6, 2.6, x) * 0.25
      const tar = mjuk(6.6, 7.4, x) * mjuk(-0.2, 0.5, n[1] + n[2] * 0.6), mitt = ring(j)[0]
      const w: Vikt = bak
        ? x < 3.3 ? [[B.bak, mjuk(1.2, 0, x) * 0.7], [b0, 1 - mjuk(2.5, 3.5, x) - mjuk(1.2, 0, x) * 0.7], [b0 + 1, mjuk(2.5, 3.5, x)]] : x < 6 ? [[b0, 1 - mjuk(2.5, 3.5, x)], [b0 + 1, min(mjuk(2.5, 3.5, x), 1 - mjuk(4.5, 5.4, x))], [b0 + 2, mjuk(4.5, 5.4, x)]] : [[b0 + 2, 1 - mjuk(6.5, 7.5, x)], [b0 + 3, mjuk(6.5, 7.5, x)]]
        : x < 4 ? [[B.brost, mjuk(1.1, 0, x) * 0.6], [b0, 1 - mjuk(2.5, 3.5, x) - mjuk(1.1, 0, x) * 0.6], [b0 + 1, mjuk(2.5, 3.5, x)]] : [[b0 + 1, 1 - mjuk(4.4, 5.6, x)], [b0 + 2, mjuk(4.4, 5.6, x)]]
      return { farg: mix3(c0, F.tass, tass), rand: x > 6.3 ? tar * 0.2 : u.rander * (1 - tass) * (1 - kr.krage * faste), langd: mix(mix(mix(Q.ben, mix(Q.kropp, Q.krage, kr.fram * faste), pals), Q.byxor, byx), Q.ansikte * 0.9, tass), yta: u.tofs.kropp * pals, fas: x > 6.3 ? ((p[0] - mitt) / (0.0168 * g)) * 1.7 + 0.25 : p[1] / 0.021, ao: mix(mix(1, 0.72, mjuk(0, -0.6, n[0] * s)), oppet(p, n, nr), 0.45), kam: kamma(plus(ned, [0, 0, bak ? -0.4 : -0.25]), n), vikt: w }
    }, { normal: (p, n) => mot(p, n, hudKropp, 0.032 * g) })
  })

  // Svansen, rakt bakåt i vila
  {
    const l = m.svans, z0 = J[B.svans][2], y0 = J[B.svans][1], r = (a: number) => (0.0105 + Q.svans * 0.06) * sqrt(g) * mix(mix(1.25, 0.95, yvig), 0.75, a) * sqrt(max(0.03, 1 - max(0, (a - 0.86) / 0.145) ** 2))
    const lage = (j: number) => { const a = -0.06 + 1.06 * (1 - (1 - j / tv) ** 1.5); return { a: max(0, a), z: z0 - a * l } }
    nat.rutnat(tu, tv, true, (i, j) => { const { a, z } = lage(j), f = (i / tu) * 2 * PI; return [sin(f) * r(a), y0 + cos(f) * r(a), z] }, (p) => [p[0], p[1] - y0, 0], (p, n, _, j) => {
      const { a } = lage(j), x = a * SVANSLED, i = klamp(Math.floor(x - 0.5), 0, SVANSLED - 2), w = mjuk(0, 1, klamp(x - 0.5 - i)), rot = mjuk(0.09, 0, a) * 0.6
      // En yvig svans är smal vid fästet, tjockast på mitten och har längst päls på undersidan
      const lang = Q.svans * mix(mix(0.55, 0.34, yvig), 1, mjuk(0, mix(0.45, 0.6, yvig), a)) * mix(1, mix(0.8, 0.62, yvig), mjuk(0.8, 1, a)) * (1 + yvig * (0.12 - 0.3 * n[1]) * mjuk(0.05, 0.4, a))
      return { farg: mix3(mix3(F.rygg, F.svans, mix(1, mix(0.45, 1, mjuk(0, 0.3, a)), yvig)), F.svanstopp, mjuk(0.55, 0.9, a)), rand: u.rander * mjuk(0, 0.2, a), langd: lang, yta: mix(u.tofs.kropp * 0.7, 0.7, yvig), fas: p[2] / 0.034, ao: mix(0.7, 1, mjuk(0, 0.2, a)), kam: kamma([0, 0, -1], n), vikt: [[B.bak, rot], [B.svans + i, (1 - w) * (1 - rot)], [B.svans + i + 1, w * (1 - rot)]] }
    }, { normal: (p, _, __, j) => (j === tv ? enhet([p[0] * 20, (p[1] - y0) * 20, -0.3]) : enhet([p[0], p[1] - y0, 0])) })
  }

  // Huvudet: varv runt nosens riktning, tätast framtill
  {
    const riktning = (i: number, j: number): P3 => { const a = PI * 0.94 * (j / hv) ** 1.35, f = ((i + 0.5) / hu) * 2 * PI; return [sin(a) * sin(f), sin(a) * cos(f), cos(a)] }
    const mitt: P3 = plus(C, q(0, -0.006, 0)), V = new Map<number, P3>()
    const kant = (r: P3) => { let l = 0.13 * hs; for (let i = 0; i < 40; i++) { const d = hudHuvud(mitt[0] + r[0] * l, mitt[1] + r[1] * l, mitt[2] + r[2] * l); l -= d * 0.8; if (abs(d) < 3e-5) break } return plus(mitt, r, l) }
    nat.rutnat(hu, hv, true, (i, j) => { const n = j * hu + i; let p = V.get(n); if (!p) V.set(n, (p = kant(riktning(i, j)))); return p }, (p) => plus(p, mitt, -1), (p, n) => {
      const [x, y, z] = plus(p, C, -1).map((v) => v / hs), ax = abs(x), oga = hypot(ax - L.oga[0] / hs, y - L.oga[1] / hs, z - L.oga[2] / hs) * hs, bakre = mjuk(0.022, -0.02, z + y * 0.42 - max(0, ax - 0.02) * 0.3)
      let c: P3, langd = Q.ansikte
      const topp = mjuk(-0.016, 0.008, z) * mjuk(-0.004, 0.014, y), mask = mjuk(1.3, 0.5, hypot(x / 0.034, (y - 0.002) / 0.025)) * mjuk(0.012, 0.026, z), nospartie = mjuk(-0.008, -0.0135, y + max(0, 0.012 - ax) * 0.25)
      c = mix3(mix3(F.kind, F.hjassa, topp), F.mask, mask * (1 - nospartie * 0.85) * (1 - strak * 0.9)) // stråken är för smala för nätet, de ritas i pals.ts
      // Mörkare streck från pannan bakåt
      c = mix3(c, F.mask, topp * 0.42 * (1 - strak) * mjuk(0.35, 0.85, sin(x * 640) * 0.5 + 0.5) * mjuk(0.03, 0.01, ax))
      langd *= mix(1, 0.55, mjuk(0.03, 0.042, z)) * mix(0.1, 1, mjuk(0.005, 0.0105, hypot(x, y + 0.0085, z - 0.0478)))
      c = mix3(c, F.krage, bakre * (u.rander ? mjuk(0.012, -0.012, y) : 1))
      const runt = mjuk(ogar * 1.55, ogar * 1.12, oga)
      c = mix3(c, mix3(F.mask, [0.01, 0.008, 0.008], 0.75), runt * 0.8 * (1 - strak * 0.55))
      langd = mix(mix(langd, Q.krage * 0.72, bakre * mjuk(0.036, 0.012, y)), Q.ansikte * 0.25, runt)
      return { farg: c, rand: u.rander * (1 - bakre) * mjuk(-0.012, 0.004, y) * 0.75, langd, yta: u.tofs.krage * bakre, fas: ax / 0.0105 + 0.25 + bakre, ao: mix(1, oppet(p, n, 9), 0.55), kam: kamma([x * 14, (y - 0.016) * 11, -0.55], n), vikt: [[B.huvud, 1]] }
    }, { normal: (p) => lutning(hudHuvud, p, 0.0012) })
  }

  const hud = (f: P3, kind: number, vikt: Vikt, o: Partial<Horn> = {}): Horn => ({ farg: f, rand: 0, langd: 0, yta: kind, fas: 0, ao: 1, kam: [0, 0, 1], vikt, ...o })
  for (const s of [1, -1]) {
    // Öronen: en baksida med päls och en framsida med hud, som en skål
    const led = s > 0 ? B.oraV : B.oraH, bas = plus(J[led], q(0, -0.006, 0)), upp = enhet([s * (0.36 + 0.6 * m.oronut), 1, -0.05 - 0.2 * m.oronut]), fr = enhet([s * (0.45 + 0.35 * m.oronut), 0.1, 1]), tv2 = enhet(kryss(upp, fr)), fram = enhet(kryss(tv2, upp)), h = m.oron, bred = h * (0.54 + 0.1 * m.oronut)
    for (const inne of [false, true]) nat.rutnat(kval === 'hog' ? 6 : 4, kval === 'hog' ? 6 : 4, false, (i, j) => {
      const n = kval === 'hog' ? 6 : 4, a = (i / n) * 2 - 1, v = j / n, w = bred * (1 - v * 0.98) ** 0.72 * (1 - 0.12 * (1 - v)), skal = (1 - a * a) * (1 - v * 0.8) * h * 0.34
      return plus(plus(plus(bas, upp, v * h), tv2, a * w), fram, -skal + (inne ? 0.0012 : -0.0012 * (1 - a * a)) + abs(a) * 0.1 * h * (1 - v))
    }, () => (inne ? fram : plus([0, 0, 0], fram, -1)), (_, n, i, j) => {
      const m2 = kval === 'hog' ? 6 : 4, a = abs((i / m2) * 2 - 1), v = j / m2, c = inne ? mix3(mix3(F.orainne, F.ora, max(mjuk(0.5, 1, a), mjuk(0.6, 1, v))), F.krage, strak * 0.75 * mjuk(0.55, 0.1, v)) : mix3(mix3(F.ora, F.hjassa, mjuk(0.5, 0, v) * 0.5), [0.02, 0.017, 0.015], v * mix(0.25, 0.08, strak))
      return { farg: c, rand: 0, langd: inne ? Q.ansikte * mix(2.4 + strak, 0.4, v) * mix(1.2, 0.5, a) : Q.ansikte * 0.8, yta: inne ? 0.8 : 0.1, fas: 0, ao: inne ? mix(0.45, 0.95, max(v, a)) : 1, kam: kamma(upp, n), vikt: [[led, 1]] }
    })

    // Ögat: en kupa med iris i shadern (kam = platsen på kupan), och två ögonlock
    const o = plus(C, [s * L.oga[0], L.oga[1], L.oga[2]]), ox = enhet([s * 0.24, 0.02, 1]), ov = enhet(kryss([0, 1, 0], ox)), oy = kryss(ox, ov)
    nat.rutnat(8, 4, true, (i, j) => { const a = (j / 4) * 1.45, f = (i / 8) * 2 * PI; return plus(plus(plus(o, ov, sin(a) * cos(f) * ogar), oy, sin(a) * sin(f) * ogar), ox, cos(a) * ogar) }, (p) => plus(p, o, -1), (_, __, i, j) => { const a = (j / 4) * 1.45, f = (i / 8) * 2 * PI; return hud(F.ogon, YTA.oga, [[B.huvud, 1]], { kam: [sin(a) * cos(f) * s, sin(a) * sin(f), 1] }) }, { normal: (p) => enhet(plus(p, o, -1)) })
    for (const over of [true, false]) nat.rutnat(6, 4, false, (i, j) => {
      const a = ((i / 6) * 2 - 1) * 1.3, sned = a * s * u.strang, e0 = (over ? 0.6 : -0.66) + sned, e = e0 + ((over ? 1 : -1) * j * 1.15) / 4, r = ogar * (1.06 - (j / 4) ** 2 * 0.04 + (j ? 0 : 0.03)), w = cos(a)
      return plus(plus(plus(o, ov, sin(a) * r), [0, 1, 0], sin(e) * w * r), enhet([ox[0], 0, ox[2]]), cos(e) * w * r)
    }, (p) => plus(p, o, -1), (_, __, ___, j) => hud(j ? mix3(F.mask, F.hjassa, max(strak * 0.35, over ? j * 0.12 : 0)) : [0.012, 0.01, 0.01], YTA.hud, [[over ? B.lock : B.huvud, 1]], { ao: 0.8 }), { normal: (p) => enhet(plus(p, o, -1)), barafin: true })

    // Morrhår
    if (kval !== 'lag') for (let i = 0; i < (kval === 'hog' ? 9 : 6); i++) {
      const y = -0.0125 - (i % 3) * 0.0032, z = 0.0445 - Math.floor(i / 3) * 0.0035, rot = plus(C, q(s * 0.0165, y - 0.0015, z)), l = 0.052 * hs * (0.75 + rnd() * 0.4), r = enhet([s, 0.12 - (i % 3) * 0.2 + rnd() * 0.12, 0.28 - rnd() * 0.45]), bredd = 0.0003
      nat.rutnat(1, 3, false, (a, j) => { const v = j / 3; return plus(plus(rot, r, v * l), [0, (a - 0.5) * 2 * bredd * (1 - v * 0.85) - v * v * l * 0.34, 0]) }, () => [0, 0, 1], (_, __, a, j) => hud([0.85, 0.83, 0.8], YTA.har, [[B.huvud, 1]], { langd: (a - 0.5) * 2 * (1 - (j / 3) * 0.85) }), { normal: () => [0, 0.4, 0.9], barafin: true })
    }
  }
  // Nosen: rundad trekant, bredast upptill
  {
    const nz = q(0, -0.0085, 0.0484), rx = 0.0056 * hs, ry = 0.0041 * hs, rz = 0.0034 * hs, o = plus(C, nz)
    nat.rutnat(8, 4, true, (i, j) => { const a = (j / 4) * (PI * 0.62), f = (i / 8) * 2 * PI, y = sin(a) * sin(f); return plus(o, [sin(a) * cos(f) * rx * (1 + y * 0.42), y * ry, cos(a) * rz]) }, (p) => plus(p, o, -1), (_, __, i, j) => hud(mix3(F.nos, [0.01, 0.006, 0.006], j === 1 && (i === 5 || i === 7) ? 0.55 : 0), YTA.vat, [[B.huvud, 1]]))
    // Munnen: ett kort streck ner från nosen och två bågar
    const strimma = (P: P3[], bredd: number) => nat.rutnat(1, P.length - 1, false, (i, j) => {
      const a = plus(C, q(...P[j])), n = lutning(hudHuvud, a); let p = a
      for (let k2 = 0; k2 < 3; k2++) p = plus(p, n, -hudHuvud(...p) * 0.9)
      return plus(plus(p, n, Q.ansikte * 0.62), P[j][0] === 0 ? [(i - 0.5) * bredd, 0, 0] : [0, (i - 0.5) * bredd, 0])
    }, () => [0, 0, 1], () => hud(mix3(F.nos, [0, 0, 0], mix(0.94, 0.72, strak)), YTA.hud, [[B.huvud, 1]]), { barafin: true })
    const b2 = 0.0014 * hs
    strimma([[0, -0.0118, 0.049], [0, -0.0172, 0.048]], b2 * 0.8); for (const s of [1, -1]) strimma([[0.0001 * s, -0.0172, 0.048], [s * 0.0036, -0.0198, 0.047], [s * mix(0.0078, 0.0064, strak), -0.0208, 0.0445]], b2 * mix(0.7, 0.6, strak))
  }
  // Halsbandet ligger nere i pälsen och skymtar där den delar sig. Under hakan sitter en gps-dosa eller hänger en bricka
  if (u.farg.halsband) {
    const a = J[B.hals], T = enhet(plus(J[B.huvud], a, -1)), o = plus(a, T, hypot(...plus(J[B.huvud], a, -1)) * 0.72), upp = enhet(kryss(T, [1, 0, 0])), n = kval === 'hog' ? 24 : 16, bredd = u.band ?? 0.007, gps = u.hange?.slag === 'gps', ut = gps ? 0.42 : 0.6
    const runt = (f: number, utat: number) => { const r = enhet(plus([sin(f), 0, 0], upp, cos(f))); let l = 0.02; for (let x = 0; x < 16; x++) l -= hudKropp(...plus(o, r, l)) * 0.85; return plus(o, r, l + utat) }
    nat.rutnat(n, 1, true, (i, j) => plus(runt((i / n) * 2 * PI, Q.krage * ut), T, (j - 0.5) * bredd), (p) => plus(p, o, -1), (_, __, i) => hud(F.halsband, YTA.band, kroppsvikt(runt((i / n) * 2 * PI, 0))), { barafin: true })
    if (u.hange) {
      // En rundad platta: x tvärs över halsen, ner längs strupen, utsidan bort från den
      const [sb, shj, sd] = gps ? [0.03, 0.021, 0.014] : [0.0115, 0.034, 0.003], fast = runt(PI, Q.krage * ut), ner: P3 = gps ? plus([0, 0, 0], T, -1) : [0, -1, 0], utat: P3 = gps ? plus([0, 0, 0], upp, -1) : [0, 0, 1], mitt = plus(plus(fast, ner, gps ? 0 : shj * 0.5), utat, gps ? sd * 0.75 : 0.002), fs = farg(u.hange.farg)
      const hornig = (v: number) => Math.sign(v) * abs(v) ** 0.45
      J[B.sak] = fast; L.fast = kroppsvikt(runt(PI, 0)).filter((v) => v[1] > 0.02)
      nat.rutnat(12, 4, true, (i, j) => { const f = (i / 12) * 2 * PI, [k2, z] = [[0, 0.5], [0.82, 0.5], [1, 0.25], [1, -0.3], [0.7, -0.5]][j]; return plus(plus(plus(mitt, [1, 0, 0], hornig(sin(f)) * sb * 0.5 * k2), ner, hornig(cos(f)) * shj * 0.5 * k2), utat, z * sd) }, (p) => plus(p, plus(mitt, utat, -sd * 0.2), -1), () => hud(fs, YTA.band, [[B.sak, 1]]), { barafin: true })
    }
  }
  // Skuggan: en fläck under kroppen och en liten under varje tass. kam = platsen på fläcken
  const flack = (led: number, x: number, z: number, rx: number, rz: number, styrka: number) => nat.rutnat(12, 2, true, (i, j) => { const f = (i / 12) * 2 * PI, r = j / 2; return [x + sin(f) * r * rx, 0.003, z + cos(f) * r * rz] }, () => [0, 1, 0], (_, __, i, j) => { const f = (i / 12) * 2 * PI; return hud([0, 0, 0], YTA.skugga, [[led, 1]], { kam: [(sin(f) * j) / 2, (cos(f) * j) / 2, 0], ao: styrka }) }, { normal: () => [0, 1, 0] })
  flack(B.mark, 0, 0, 1.95 * t + Q.kropp, 0.92 * k + 0.6 * t, 0.62)
  for (let i = 0; i < 4; i++) { const p = J[B.fot + i]; flack(B.fot + i, p[0], p[2] + 0.004 * g, 0.034 * g, 0.042 * g, 0.55) }

  const geo = new InstancedBufferGeometry(), n = nat.antal, vikt = new BufferAttribute(new Uint8Array(nat.b), 4)
  if (n > 65535) throw new Error('För många hörn i djuret')
  vikt.gpuType = IntType // heltal hela vägen in i shadern
  geo.setAttribute('position', new BufferAttribute(new Float32Array(nat.p), 3))
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(nat.n), 3))
  geo.setAttribute('tangent', new BufferAttribute(new Float32Array(nat.k), 4)) // kamriktningen: som tangent vrids den med benen av sig själv
  geo.setAttribute('farg', new BufferAttribute(new Uint8Array(nat.f), 4, true))
  geo.setAttribute('pals', new BufferAttribute(new Float32Array(nat.d), 4))
  geo.setAttribute('skinIndex', vikt)
  geo.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(nat.w), 4, true))
  geo.setIndex(new BufferAttribute(new Uint16Array([...nat.fin, ...nat.grov]), 1))
  return { geometri: geo, leder: L, fin: [0, nat.fin.length], grov: [nat.fin.length, nat.grov.length], radie: 0.75 * k + 2 * t + m.svans }
}
