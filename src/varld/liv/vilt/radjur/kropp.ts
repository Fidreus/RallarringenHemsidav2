/**
 * Bygger ett rådjur: leder, hud, huvud, öron, klövar och bockens horn i ett enda nät, på samma sätt som katterna (djur/kropp.ts): mjukt hoplagda klot
 * och koner, med rutnät utanpå. Båda pälsarna räknas ut på en gång. De delar allt utom färgen, pälsens längd och den form som ritas på håll.
 * Ram: x åt djurets vänster, y upp, z framåt, origo på marken mellan klövarna. Vilolägets hals pekar 40 grader uppåt, mitt emellan spanande och betande.
 */
import { BufferAttribute, InstancedBufferGeometry, IntType } from 'three/webgpu'
import type { Kvalitet } from '../../../typer'
import { agg, enhet, farg, ihop, klamp, kon, kryss, kurva, lutning, mix, mix3, mjuk, Nat, plus, prick, smin, YTA, type Avst, type Horn, type P3, type Vikt } from '../../djur/kropp'
import { FAST, type Pals, type Utseende } from './utseende'

/** Ben i skelettet. V = djurets vänster (+x). */
export const B = {
  bak: 0, rygg1: 1, rygg2: 2, brost: 3, hals: 4, huvud: 7, kake: 8, lockV: 9, lockH: 10, oraV: 11, oraH: 12, // tre halsleder, 4 till 6
  framV: 13, framH: 17, // överarm, underarm, skenben, klöv
  bakV: 21, bakH: 25, //   lår, skank, skenben, klöv
  mage: 29, spegel: 30, mark: 31, ligg: 32, fot: 33, // skuggan under en stående och en liggande kropp, och en liten under varje klöv: fram v, fram h, bak v, bak h
  antal: 37
} as const
export const HALSLED = 3, HALS = 0.325

const { abs, cos, hypot, max, min, sin, sqrt, PI } = Math
/** Leder från kroppen och neråt: bog, armbåge, framknä, kota, klövspets. Bak: höft, knä, has, kota, klövspets. */
export type Benled = [P3, P3, P3, P3, P3]
export interface Leder { ben: P3[]; fram: [Benled, Benled]; bak: [Benled, Benled]; huvud: P3; nos: P3 }

const HALSRIKT = enhet([0, sin(0.7), cos(0.7)]), HALSROT: P3 = [0, 0.59, 0.217]
export const OGA: P3 = [0.0262, 0.0205, 0.0755], OGONRIKT = (s: number) => enhet([s * 0.9, 0.06, 0.42]), OGAR = 0.0119

export function leder(): Leder {
  const ut: P3[] = Array.from({ length: B.antal }, () => [0, 0, 0])
  ut[B.bak] = [0, 0.615, -0.25]; ut[B.brost] = [0, 0.578, 0.157]
  ut[B.rygg1] = plus(mix3(ut[B.bak], ut[B.brost], 0.34), [0, 0.008, 0]); ut[B.rygg2] = plus(mix3(ut[B.bak], ut[B.brost], 0.67), [0, 0.008, 0])
  for (let i = 0; i < HALSLED; i++) ut[B.hals + i] = plus(HALSROT, HALSRIKT, (HALS * i) / HALSLED)
  const topp = (ut[B.huvud] = plus(HALSROT, HALSRIKT, HALS)), C = plus(topp, [0, 0.012, 0])
  ut[B.kake] = plus(C, [0, -0.008, 0.035])
  const fram = [1, -1].map((s): Benled => [[s * 0.062, 0.52, 0.247], [s * 0.061, 0.432, 0.181], [s * 0.052, 0.234, 0.2], [s * 0.048, 0.072, 0.196], [s * 0.047, 0, 0.241]]) as [Benled, Benled]
  const bak = [1, -1].map((s): Benled => [[s * 0.055, 0.6, -0.265], [s * 0.07, 0.456, -0.17], [s * 0.052, 0.302, -0.329], [s * 0.048, 0.076, -0.3], [s * 0.047, 0, -0.254]]) as [Benled, Benled]
  ;[1, -1].forEach((s, i) => {
    ut[i ? B.lockH : B.lockV] = plus(C, [s * OGA[0], OGA[1], OGA[2]]); ut[i ? B.oraH : B.oraV] = plus(C, [s * 0.0275, 0.042, 0.01])
    for (let j = 0; j < 4; j++) { ut[(i ? B.framH : B.framV) + j] = fram[i][j]; ut[(i ? B.bakH : B.bakV) + j] = bak[i][j] }
    ut[B.fot + i] = [fram[i][4][0], 0, fram[i][4][2]]; ut[B.fot + 2 + i] = [bak[i][4][0], 0, bak[i][4][2]]
  })
  ut[B.mage] = [0, 0.5, -0.055]; ut[B.spegel] = [0, 0.585, -0.34]
  return { ben: ut, fram, bak, huvud: C, nos: plus(C, [0, -0.01, 0.19]) }
}

// Nätet ------------------------------------------------------------------------------------------------

/** En hörnpunkt med båda pälsarna: `farg`, `langd` och `yta` är sommarens, `v` vinterns. */
interface Tva extends Horn { v?: { farg: P3; langd: number; yta: number } }
class Nat2 extends Nat {
  f2: number[] = []; d2: number[] = []
  override horn(p: P3, n: P3, h: Tva) {
    super.horn(p, n, h)
    const { farg: c, langd, yta } = h.v ?? h
    for (const v of c) this.f2.push(Math.round(255 * sqrt(klamp(v))))
    this.f2.push(Math.round(255 * klamp(h.rand)))
    this.d2.push(langd, yta, h.fas, h.ao)
  }
}
interface Farger { rygg: P3; sida: P3; mage: P3; hals: P3; strupe: P3; spegel: P3; lar: P3; ben: P3; benfram: P3; ansikte: P3; panna: P3; kind: P3; ora: P3; oraskant: P3; orainne: P3 }

/** Rutnätens täthet: runt och längs kroppen med halsen, runt och längs benen, runt och längs huvudet, öronen, runt och längs hornen. Alla jämna. */
const TATHET: Record<Kvalitet, number[]> = { lag: [14, 22, 6, 14, 14, 14, 4, 6, 6], mellan: [20, 30, 8, 18, 20, 20, 6, 6, 10], hog: [28, 40, 12, 24, 28, 28, 8, 10, 22] }

export interface Radjursnat {
  leder: Leder
  /** Det som är lika i alla fyra geometrierna, och det som skiljer: [sommar, vinter], nära (med pälslager) och på håll (pälsen inräknad i formen). */
  lika: Record<string, BufferAttribute>; nara: Record<string, BufferAttribute>[]; hall: Record<string, BufferAttribute>[]
  index: BufferAttribute; fin: [number, number]; grov: [number, number]; /** Den grova kroppen utan fläckarna på marken. */ kropp: [number, number]
}

export function byggRadjur(u: Utseende, kval: Kvalitet): Radjursnat {
  const [su, sv, bu, bv, hu, hv, on, au, av] = TATHET[kval], L = leder(), J = L.ben, C = L.huvud, nat = new Nat2(), par = <T>(f: (s: number) => T): T[] => [f(1), f(-1)]
  const palsar = [u.sommar, u.vinter], FG = palsar.map((p) => Object.fromEntries(Object.entries(p.farg).map(([n, v]) => [n, farg(v)])) as unknown as Farger), K = Object.fromEntries(Object.entries(FAST).map(([n, v]) => [n, farg(v)])) as Record<keyof typeof FAST, P3>
  /** Samma hörn i båda pälsarna. */
  const bada = (h: Omit<Horn, 'farg' | 'langd' | 'yta'>, f: (c: Pals, F: Farger, i: number) => { farg: P3; langd: number; yta: number }): Tva => ({ ...h, ...f(palsar[0], FG[0], 0), v: f(palsar[1], FG[1], 1) })
  const hud = (f: P3, kind: number, vikt: Vikt, o: Partial<Horn> = {}): Horn => ({ farg: f, rand: 0, langd: 0, yta: kind, fas: 0, ao: 1, kam: [0, 0, 1], vikt, ...o })

  // Kroppen: bäcken, mage, bröstkorg, bog, manke och hals
  const topp = J[B.huvud], br = u.bringa, hg = u.hals, halsen = kon([0, 0.602, 0.197], plus(topp, HALSRIKT, 0.01), 0.082 * hg, 0.0365 * (0.55 + 0.45 * hg))
  const hudKropp = ihop(0.07, agg([0, 0.602, -0.25], [0.08, 0.096, 0.134]), agg([0, 0.561, -0.07], [0.099, 0.117, 0.225]), agg([0, 0.538, 0.095], [0.094 * br, 0.148, 0.172]), agg([0, 0.546, 0.203], [0.075 * br, 0.114, 0.088]), agg([0, 0.6, -0.08], [0.066, 0.093, 0.2]), agg([0, 0.656, 0.12], [0.024, 0.028, 0.09]), (x, y, z) => halsen(x / 0.8, y, z) * 0.9)

  // Benens väg: mitten, halva bredden i sidled och längs
  const vagFram = (s: number) => [
    [0.026, 0.632, 0.18, 0.016, 0.036], [0.06, 0.552, 0.218, 0.03, 0.054], [0.066, 0.478, 0.211, 0.028, 0.047], [0.062, 0.425, 0.191, 0.0215, 0.034], [0.058, 0.365, 0.193, 0.0172, 0.0245], [0.054, 0.285, 0.198, 0.0122, 0.0152], [0.052, 0.232, 0.202, 0.0143, 0.0162],
    [0.05, 0.19, 0.1985, 0.0102, 0.0124], [0.049, 0.125, 0.197, 0.0089, 0.0111], [0.048, 0.072, 0.195, 0.0122, 0.0139], [0.0475, 0.041, 0.208, 0.0102, 0.0114], [0.047, 0.021, 0.218, 0.0128, 0.0152]
  ].map((p) => [s * p[0], ...p.slice(1)])
  const vagBak = (s: number) => [
    [0.016, 0.632, -0.25, 0.016, 0.036], [0.051, 0.582, -0.26, 0.036, 0.079], [0.065, 0.512, -0.246, 0.0345, 0.084], [0.069, 0.442, -0.241, 0.0265, 0.067], [0.061, 0.386, -0.271, 0.0185, 0.043], [0.054, 0.337, -0.317, 0.0128, 0.0255], [0.052, 0.298, -0.331, 0.0138, 0.0205],
    [0.05, 0.25, -0.323, 0.0106, 0.0144], [0.049, 0.165, -0.312, 0.0093, 0.0123], [0.048, 0.076, -0.301, 0.0122, 0.0141], [0.0475, 0.042, -0.287, 0.0102, 0.0115], [0.047, 0.021, -0.277, 0.0128, 0.0152]
  ].map((p) => [s * p[0], ...p.slice(1)])
  const vagar = [vagFram(1), vagFram(-1), vagBak(1), vagBak(-1)]
  const benhud = vagar.map((v) => ihop(0.006, ...v.slice(1, 6).map((p, i) => kon(p.slice(0, 3) as P3, v[i + 2].slice(0, 3) as P3, (p[3] * 1.4 + p[4] * 0.6) / 2, (v[i + 2][3] * 1.4 + v[i + 2][4] * 0.6) / 2))))

  // Huvudet i egna mått runt C: kort nos med rak rygg, breda ögonbågar, djup kind
  const nosen = kon([0, 0.007, 0.078], [0, -0.0085, 0.166], 0.0305, 0.0165)
  const skalle = ihop(0.015, agg([0, 0.017, 0.04], [0.0345, 0.038, 0.057]), ...par((s) => agg([s * 0.0145, -0.012, 0.046], [0.0205, 0.033, 0.044])), ...par((s) => agg([s * 0.0245, 0.02, 0.073], [0.0125, 0.0165, 0.026])), (x, y, z) => nosen(x / 0.86, y, z) * 0.92, ...par((s) => agg([s * 0.0078, -0.0085, 0.172], [0.0108, 0.0125, 0.0155])), kon([0, -0.026, 0.055], [0, -0.0265, 0.158], 0.0165, 0.0088))
  const hala = par((s) => agg(plus([s * OGA[0], OGA[1], OGA[2]], OGONRIKT(s), 0.0035), [OGAR * 1.02, OGAR * 0.96, OGAR * 1.06]))
  const hudHuvud: Avst = (x, y, z) => { x -= C[0]; y -= C[1]; z -= C[2]; let d = skalle(x, y, z); for (const o of hala) d = -smin(-d, o(x, y, z), 0.006); return d }

  /** Hur öppet det är runt en punkt, i vila: 1 = fritt, 0 = instängt. */
  const oppet = (p: P3, n: P3, utom = -1) => {
    let s = 0
    for (const [a, v] of [[0.03, 0.45], [0.08, 0.35], [0.17, 0.2]]) { const q = plus(p, n, a); let d = min(hudKropp(...q), hudHuvud(...q)); if (q[1] < 0.72) benhud.forEach((f, i) => { if (i !== utom) d = min(d, f(...q)) }); s += v * klamp((a - max(0, d)) / a) }
    return klamp(1 - s * 0.85) * mix(0.66, 1, mjuk(-0.1, 0.55, p[1] + (n[1] < 0 ? 0 : 0.25)))
  }
  const kamma = (r: P3, n: P3): P3 => enhet(plus(r, n, -prick(r, n)))
  const mot = (p: P3, n: P3, andra: Avst, k2: number): P3 => { const d = andra(...p), h = klamp(0.5 - (0.5 * d) / k2); return h <= 0 ? n : enhet(mix3(n, lutning(andra, p), h * 0.9)) }

  /** Var på kroppen en punkt är, och pälsen där. Benens fästen får samma, så att skarven inte syns. */
  const halsT = (p: P3) => prick(plus(p, HALSROT, -1), HALSRIKT) / HALS
  const kroppspals = (p: P3, n: P3) => {
    const t = halsT(p), hals = mjuk(-0.1, 0.3, t), under = mjuk(0.05, -0.75, n[1]) * (1 - hals), sid = mjuk(0.85, 0.05, n[1]), fr = -prick(n, enhet([0, cos(0.7), -sin(0.7)])), strupe = hals * mjuk(0.15, 0.85, fr), bringan = mjuk(0.225, 0.3, p[2] + n[2] * 0.03) * (1 - hals) * mjuk(0.62, 0.5, p[1])
    const lapp = max(mjuk(0.17, 0.09, abs(t - 0.68)), mjuk(0.11, 0.05, abs(t - 0.22)) * 0.45) * strupe * mjuk(0.05, 0.02, abs(p[0])), upp = mjuk(0.75, 1, t) * strupe
    return (c: Pals, F: Farger, i = 0) => {
      const [rx, ry, styrka] = c.spegel, yr = (p[1] - 0.582) / ry, a = Math.atan2(p[0], yr + 0.001), q = hypot(p[0] / (rx * mix(1.06, 0.74, mjuk(0.1, -1, yr))), yr < 0 ? yr / 1.15 : yr + 0.16 * mjuk(0.03, 0, abs(p[0])) * yr) * (1 + 0.045 * sin(a * 5 + 1) + 0.035 * sin(a * 11)), vit = max(mjuk(1.22, 0.86, q), i ? mjuk(1.3, 0.7, hypot(p[0] / 0.02, (p[1] - 0.505) / 0.035)) : 0) * mjuk(-0.12, -0.5, n[2]) * mjuk(-0.3, -0.345, p[2]) * styrka
      let f = mix3(mix3(F.rygg, F.sida, sid), F.hals, hals)
      f = mix3(mix3(f, F.mage, max(under, bringan * 0.25)), F.strupe, strupe * 0.75); f = mix3(f, K.lapp, max(lapp * c.haklapp * 0.75, upp * 0.3)); f = mix3(mix3(f, F.ansikte, mjuk(0.6, 1.05, t) * 0.9), F.spegel, vit)
      return { farg: f, vit, langd: mix(mix(mix(c.langd.kropp, c.langd.mage, under), c.langd.hals * mix(1, 0.62, mjuk(0.7, 1.02, t)), hals), c.langd.spegel, vit), yta: min(0.95, c.tofs * (1 + strupe * 0.8)) }
    }
  }
  /** Lederna som en punkt på kroppen följer: längs ryggen, magen andas, halsen i tre leder till huvudet, och spegeln kan resa sig. */
  const lz = [J[B.bak][2], J[B.rygg1][2], J[B.rygg2][2], J[B.brost][2]]
  const kroppsvikt = (p: P3, vit = 0): Vikt => {
    let a = 0; while (a < 2 && p[2] > lz[a + 1]) a++
    const z = p[2], s = mjuk(0, 1, klamp((z - lz[a]) / (lz[a + 1] - lz[a]))), t = halsT(p), h = [mjuk(-0.04, 0.3, t), mjuk(0.22, 0.52, t), mjuk(0.5, 0.82, t), mjuk(0.86, 1.06, t)], mg = 0.7 * mjuk(0.56, 0.45, p[1]) * mjuk(-0.25, -0.13, z) * mjuk(0.11, 0, z), sp = vit * 0.9 * mjuk(-0.32, -0.36, z), rest = (1 - h[0]) * (1 - mg) * (1 - sp)
    return [[a, (1 - s) * rest], [a + 1, s * rest], [B.mage, mg * (1 - h[0])], [B.spegel, sp * (1 - h[0])], [B.hals, h[0] - h[1]], [B.hals + 1, h[1] - h[2]], [B.hals + 2, h[2] - h[3]], [B.huvud, h[3]]]
  }

  /** Varv runt en axel. Först (och sist) en solfjäder, så att änden sluts. Varje punkt kastas utifrån in mot formen. */
  const svep = (nu: number, nv: number, axel: P3[], d: Avst, fran: number, start: number, slut: number, skjut: ((p: P3, n: P3) => number) | null, yta: (p: P3, n: P3) => Horn, normal: (p: P3) => P3) => {
    const V: P3[][] = [], O: P3[] = [], sista = axel.length - 1
    for (let j = 0; j <= nv; j++) {
      const s = klamp((j - start) / (nv - start - slut)) * sista, o = kurva(axel, s) as P3, tang = enhet(plus(kurva(axel, min(sista, s + 0.03)) as P3, kurva(axel, max(0, s - 0.03)) as P3, -1)), upp = enhet(kryss(tang, [1, 0, 0]))
      const vink = j < start ? (j / start) * (PI / 2) : j > nv - slut ? PI / 2 + ((j - nv + slut) / slut) * (PI / 2) : PI / 2
      O.push(o)
      V.push(Array.from({ length: nu }, (_, i) => {
        const f = (i / nu) * 2 * PI, r = enhet(plus(plus([-tang[0] * cos(vink), -tang[1] * cos(vink), -tang[2] * cos(vink)], [sin(f), 0, 0], sin(vink)), upp, cos(f) * sin(vink)))
        let l = fran
        for (let k = 0; k < 26; k++) { const v = d(o[0] + r[0] * l, o[1] + r[1] * l, o[2] + r[2] * l); l -= v * 0.88; if (abs(v) < 3e-5) break }
        return plus(o, r, max(l, 0.001))
      }))
    }
    nat.rutnat(nu, nv, true, (i, j) => { const p = V[j][i]; if (!skjut) return p; const n = lutning(d, p); return plus(p, n, skjut(p, n)) }, (p, _, j) => plus(p, O[j], -1), (p, n) => yta(p, n), { normal: (p) => normal(p) })
  }

  svep(su, sv, [[0, 0.602, -0.28], [0, 0.57, -0.06], [0, 0.565, 0.115], [0, 0.61, 0.23], plus(HALSROT, HALSRIKT, 0.18), plus(topp, HALSRIKT, 0.018)], hudKropp, 0.17, Math.round(sv * 0.17), 0, (p) => {
    let ut = 0
    if (p[1] < 0.72) for (const f of benhud) { const d = f(...p); ut += min(0, d) - smin(0, d, 0.035) }
    return min(ut, 0.012) // benens fästen välver ut kroppen
  }, (p, n) => {
    const f = kroppspals(p, n), vit = f(palsar[1], FG[1], 1).vit, hals = mjuk(-0.05, 0.3, halsT(p))
    return bada({ rand: 0.12 * (1 - vit), fas: 0, ao: oppet(p, n), kam: kamma(plus([0, -0.35 - 0.6 * mjuk(0.75, 0.1, n[1]), -1], HALSRIKT, -hals * 0.8), n), vikt: kroppsvikt(p, vit) }, f)
  }, (p) => { let n = lutning(hudKropp, p); if (p[1] < 0.72) for (const f of benhud) n = mot(p, n, f, 0.034); return n })

  // Benen: muskler upptill, senor och skinn nertill
  vagar.forEach((v, nr) => {
    const bak = nr > 1, s = nr % 2 ? -1 : 1, b0 = [B.framV, B.framH, B.bakV, B.bakH][nr], n0 = v.length - 1, ring = (j: number) => kurva(v, (j / bv) * n0), tang = (j: number) => enhet(plus(ring(min(bv, j + 0.4)) as P3, ring(max(0, j - 0.4)) as P3, -1))
    nat.rutnat(bu, bv, true, (i, j) => {
      const r = ring(j), T = tang(j), a = enhet(plus([1, 0, 0], T, -T[0])), c = kryss(T, a), f = ((i + 0.5) / bu) * 2 * PI, slut = j === bv ? 0.3 : 1, p = plus(plus(r.slice(0, 3) as P3, a, cos(f) * r[3] * slut), c, sin(f) * r[4] * slut)
      if (p[1] < 0.4) return p
      const n = enhet(plus(p, r.slice(0, 3) as P3, -1)), d = hudKropp(...p)
      return plus(p, n, d > -0.014 ? min(d, 0) - smin(d, 0, 0.036) : 0)
    }, (p, _, j) => plus(p, ring(j).slice(0, 3) as P3, -1), (p, n, _, j) => {
      const x = (j / bv) * n0, fast = mjuk(bak ? 3.6 : 3.2, bak ? 1.6 : 1.3, x), ner = mjuk(3.4, 5.6, x), kp = kroppspals(p, n), inat = mjuk(0.1, -0.7, n[0] * s), m = (a: number, b: number) => mjuk(a, b, x)
      const vikt: Vikt = bak
        ? [[B.bak, m(1.8, 0.2)], [b0, 1 - m(2.4, 3.9) - m(1.8, 0.2)], [b0 + 1, m(2.4, 3.9) - m(5.5, 6.5)], [b0 + 2, m(5.5, 6.5) - m(8.6, 9.5)], [b0 + 3, m(8.6, 9.5)]]
        : [[B.brost, m(3.4, 0.7)], [b0, 1 - m(2.7, 4) - m(3.4, 0.7)], [b0 + 1, m(2.7, 4) - m(5.5, 6.5)], [b0 + 2, m(5.5, 6.5) - m(8.6, 9.5)], [b0 + 3, m(8.6, 9.5)]]
      return bada({ rand: 0.12 * (1 - ner), fas: 0, ao: mix(mix(1, 0.7, mjuk(0, -0.6, n[0] * s)), oppet(p, n, nr), 0.5), kam: kamma(plus(tang(j), [0, 0, -0.3]), n), vikt }, (c, F, i) => {
        const k = kp(c, F, i), f = mix3(mix3(mix3(F.lar, F.ben, ner), F.benfram, mjuk(0.2, 0.8, n[2]) * mjuk(4, 6.5, x) * 0.7), F.mage, inat * 0.55 * mjuk(6, 3, x))
        return { farg: mix3(mix3(f, k.farg, max(fast, k.vit)), K.klov, mjuk(10.3, 10.9, x) * 0.7), langd: mix(mix(mix(c.langd.larben, c.langd.ben, ner), k.langd, max(fast, k.vit)), 0.0012, mjuk(10, 11, x)), yta: c.tofs * (1 - ner) }
      })
    }, { normal: (p, n) => (p[1] < 0.4 ? n : mot(p, n, hudKropp, 0.036)) })

    // Klövarna: två smala, spetsiga halvor, och lättklövarna bakom kotan
    const F0 = L[bak ? 'bak' : 'fram'][nr % 2][4]
    for (const k of [1, -1]) {
      const mitt: P3 = [F0[0] + k * 0.0076, 0, F0[2] - 0.0192]
      nat.rutnat(8, 4, true, (i, j) => { const f = (i / 8) * 2 * PI, [r, y, bakat] = [[0, 0.001, 0], [1, 0.0012, 0], [0.93, 0.013, -0.006], [0.78, 0.0265, -0.0125], [0, 0.029, -0.014]][j], sp = max(0, cos(f)); return plus(mitt, [sin(f) * 0.0074 * r * (1 - 0.7 * sp ** 2) - k * 0.004 * sp ** 2 * r, y, cos(f) * 0.0192 * r + bakat]) }, (p) => plus(p, plus(mitt, [0, 0.01, 0]), -1), () => hud(K.klov, YTA.hud, [[b0 + 3, 1]], { ao: 0.85 }))
      if (kval !== 'lag') { const T = L[bak ? 'bak' : 'fram'][nr % 2][3], o = plus(T, [k * 0.0062, -0.008, -0.0108]); nat.rutnat(6, 2, true, (i, j) => { const f = (i / 6) * 2 * PI; return plus(o, [sin(f) * 0.0042 * (j === 1 ? 1 : 0), (1 - j) * 0.007, cos(f) * 0.004 * (j === 1 ? 1 : 0)]) }, (p) => plus(p, o, -1), () => hud(K.klov, YTA.hud, [[b0 + 2, 0.7], [b0 + 3, 0.3]], { ao: 0.7 }), { barafin: true }) }
    }
  })

  // Huvudet, från nosen och bakåt
  const lok = (p: P3) => plus(p, C, -1)
  svep(hu, hv, [plus(C, [0, -0.0125, 0.17]), plus(C, [0, -0.0085, 0.125]), plus(C, [0, 0, 0.08]), plus(C, [0, 0.008, 0.04]), plus(C, [0, 0.012, 0.018])], hudHuvud, 0.07, Math.round(hv * 0.2), Math.round(hv * 0.2), (p) => { const d = hudKropp(...p); return d > -0.012 ? min(min(d, 0) - smin(d, 0, 0.022), 0.006) : 0 }, (p, n) => {
    const [x, y, z] = lok(p), ax = abs(x), oga = hypot(ax - OGA[0], y - OGA[1], z - OGA[2]), bakre = mjuk(0.05, -0.006, z - y * 0.25), panna = mjuk(0.012, 0.03, y + max(0, z - 0.08) * 0.32) * mjuk(0.034, 0.012, ax), kake = mjuk(-0.0185, -0.0265, y) * mjuk(0.04, 0.095, z)
    const nosrygg = mjuk(0.075, 0.13, z) * mjuk(0, 0.7, n[1]), haka = mjuk(-0.0165, -0.0225, y - max(0, 0.16 - z) * 0.06) * mjuk(0.115, 0.14, z), mus = mjuk(0.0125, 0.007, abs(z - 0.1495 - (y + 0.012) * 0.35)) * mjuk(0.004, -0.004, y) * mjuk(-0.031, -0.025, y), vit = mjuk(0.0085, 0.0045, hypot((z - 0.1665) * 0.9, y + 0.0165)) * mjuk(0.004, 0.009, ax), spets = mjuk(0.1735, 0.1785, z + y * 0.12) * mjuk(-0.0205, -0.0155, y)
    const kr = kroppspals(p, n)
    return bada({ rand: 0, fas: 0, ao: mix(1, oppet(p, n), 0.6), kam: kamma([x * 6, (y - 0.01) * 5, -0.55], n), vikt: [[B.huvud, 1 - kake], [B.kake, kake]] }, (c, F, i) => {
      let f = mix3(mix3(F.ansikte, F.kind, mjuk(0.012, -0.02, y)), F.panna, max(panna, nosrygg * 0.75))
      f = mix3(f, F.kind, mjuk(0.025, 0.0165, oga) * 0.6); f = mix3(f, K.ogonkant, max(mjuk(OGAR * 1.3, OGAR * 1.08, oga), mjuk(0.006, 0.002, hypot(z - OGA[2] - 0.0145, y - OGA[1] + 0.0055))) * 0.9)
      f = mix3(f, F.strupe, mjuk(-0.024, -0.036, y) * 0.6); f = mix3(f, kr(c, F, i).farg, bakre * 0.8)
      f = mix3(f, K.mustasch, mus * 0.85); f = mix3(mix3(f, K.lapp, max(haka * 0.95, vit)), K.nos, spets)
      return { farg: f, langd: mix(mix(c.langd.ansikte, c.langd.hals * 0.62, bakre), 0.0004, max(spets, mjuk(OGAR * 1.5, OGAR * 1.1, oga))) * mix(1, 0.55, mjuk(0.1, 0.16, z)), yta: c.tofs * bakre }
    })
  }, (p) => mot(p, lutning(hudHuvud, p, 0.0013), hudKropp, 0.022))

  for (const s of [1, -1]) {
    // Öronen: stora och ovala, skålade framåt. Baksidan med kort päls och mörk kant, insidan med långa ljusa hår
    const led = s > 0 ? B.oraV : B.oraH, upp = enhet([s * 0.6, 1, -0.16]), fr = enhet([s * 0.62, -0.05, 1]), tv = enhet(kryss(upp, fr)), fram = enhet(kryss(tv, upp)), h = 0.138, rot = plus(J[led], upp, -0.012)
    for (const inne of [false, true]) nat.rutnat(on, on, false, (i, j) => {
      const a = (i / on) * 2 - 1, v = j / on, bred = 0.036 * (kurva([[0.44], [0.74], [0.97], [1], [0.86], [0.56], [0.02]], v * 6)[0]), kup = 1.15 - 0.75 * mjuk(0, 0.75, v), vk = a * kup // kanterna böjer sig framåt, mest nertill där örat är ett rör
      return plus(plus(plus(rot, upp, v * h), tv, (sin(vk) / kup) * bred * 1.08), fram, ((1 - cos(vk)) / kup) * bred * 1.5 - 0.012 * sin(PI * v) + 0.01 * v + (inne ? 0.0016 * (1 - a * a) : 0))
    }, () => (inne ? fram : plus([0, 0, 0], fram, -1)), (_, n, i, j) => {
      const a = abs((i / on) * 2 - 1), v = j / on, kant = max(mjuk(0.72, 0.98, a) * mjuk(0.08, 0.3, v), mjuk(0.8, 0.98, v))
      return bada({ rand: 0, fas: 0, ao: inne ? mix(0.5, 1, max(v, a)) : 1, kam: kamma(inne ? plus(upp, tv, -Math.sign((i / on) * 2 - 1) * 0.5) : upp, n), vikt: [[led, 1]] }, (c, F) => ({ farg: inne ? mix3(mix3(F.orainne, F.ora, mjuk(0.25, 0, v) * 0.4 + 0.25 * (1 - a) * mjuk(0.9, 0.5, v)), F.oraskant, kant * 0.75) : mix3(mix3(F.ansikte, F.ora, mjuk(0, 0.3, v)), F.oraskant, kant * 0.9), langd: inne ? c.langd.ora * mix(3.4, 0.6, max(v ** 2, a ** 3)) : c.langd.ora, yta: inne ? 0.5 : 0.05 }))
    })

    // Ögat: en stor mörk kupa åt sidan (kam = platsen på kupan), och två ögonlock
    const o = plus(C, [s * OGA[0], OGA[1], OGA[2]]), ox = OGONRIKT(s), ov = enhet(kryss([0, 1, 0], ox)), oy = kryss(ox, ov), bagar = 1.35
    nat.rutnat(10, 4, true, (i, j) => { const a = (j / 4) * bagar, f = (i / 10) * 2 * PI; return plus(plus(plus(o, ov, sin(a) * cos(f) * OGAR), oy, sin(a) * sin(f) * OGAR), ox, cos(a) * OGAR) }, (p) => plus(p, o, -1), (_, __, i, j) => { const a = (j / 4) * bagar, f = (i / 10) * 2 * PI; return hud(K.oga, YTA.oga, [[B.huvud, 1]], { kam: [sin(a) * cos(f), sin(a) * sin(f), 1] }) }, { normal: (p) => enhet(plus(p, o, -1)) })
    for (const over of [true, false]) nat.rutnat(8, 4, false, (i, j) => {
      const a = ((i / 8) * 2 - 1) * 1.35, e0 = (over ? 0.52 : -0.62) - a * 0.12 * s, e = e0 + ((over ? 1 : -1) * j * 1) / 4, r = OGAR * (1.05 - (j / 4) ** 2 * 0.05 + (j ? 0 : 0.04)), w = cos(a)
      return plus(plus(plus(o, ov, sin(a) * r), oy, sin(e) * w * r), ox, cos(e) * w * r)
    }, (p) => plus(p, o, -1), (_, __, ___, j) => bada({ rand: 0, fas: 0, ao: 0.9, kam: [0, 0, 1], vikt: [[over ? (s > 0 ? B.lockV : B.lockH) : B.huvud, 1]] }, (_c, F) => ({ farg: mix3(K.ogonkant, F.ansikte, mjuk(0, 2.4, j)), langd: 0, yta: YTA.hud })), { normal: (p) => enhet(plus(p, o, -1)), barafin: true })

    // Munnen: ett mörkt streck från nosen bakåt
    if (kval !== 'lag') {
      const P: P3[] = [[0.0005, -0.0195, 0.187], [0.006, -0.0215, 0.181], [0.011, -0.0215, 0.168], [0.0145, -0.0212, 0.152], [0.017, -0.0205, 0.134]]
      nat.rutnat(1, 4, false, (i, j) => { let p = plus(C, [s * P[j][0], P[j][1], P[j][2]]); const n = lutning(hudHuvud, p); for (let k = 0; k < 3; k++) p = plus(p, n, -hudHuvud(...p) * 0.9); return plus(plus(p, n, 0.0017), [0, (i - 0.5) * 0.0013 * (1.2 - j * 0.15), 0]) }, () => [s, 0, 0.3], () => hud([0.008, 0.006, 0.006], YTA.hud, [[B.huvud, 0.7], [B.kake, 0.3]]), { barafin: true })
    }

    // Bockens horn: rosenkrans, knölig stång och tre taggar med ljusa spetsar
    if (u.bock) {
      const bas = plus(C, [s * 0.0185, 0.046, 0.036]), ax = (P: number[][], r: (v: number) => number, nu: number, nv: number, ljus: (v: number) => number, knol: number, bf = false) => {
        const N0 = P.length - 1, W = P.map((q) => plus(bas, [s * q[0], q[1], q[2]]))
        nat.rutnat(nu, nv, true, (i, j) => {
          const v = j / nv, o = kurva(W, v * N0) as P3, T = enhet(plus(kurva(W, min(N0, v * N0 + 0.05)) as P3, kurva(W, max(0, v * N0 - 0.05)) as P3, -1)), a = enhet(plus([1, 0, 0], T, -T[0])), c = kryss(T, a), f = (i / nu) * 2 * PI
          const rr = r(v) * (1 + knol * mjuk(0.75, 0.25, v) * (0.1 * sin((i / nu) * 19 + v * 41) + 0.08 * sin((i / nu) * 31 - v * 67)))
          return plus(plus(o, a, cos(f) * rr), c, sin(f) * rr)
        }, (p, _, j) => plus(p, kurva(W, (j / nv) * N0) as P3, -1), (_, __, i, j) => { const v = j / nv; return hud(mix3(plus([0, 0, 0], K.horn, 1 + 0.3 * sin((i / nu) * 19 + v * 41) * (1 - v)), K.hornljus, ljus(v)), YTA.hud, [[B.huvud, 1]], { ao: mix(0.8, 1, mjuk(0, 0.2, v)) }) }, { barafin: bf })
      }
      ax([[0, 0, 0], [0.003, 0.03, -0.004], [0.011, 0.07, -0.006], [0.02, 0.112, 0], [0.024, 0.152, 0.004], [0.022, 0.2, -0.002]], (v) => (v < 0.09 ? 0.0095 : v < 0.17 ? 0.0165 : mix(0.0105, 0.0052, mjuk(0.17, 0.85, v)) * sqrt(max(0.004, 1 - max(0, (v - 0.8) / 0.2) ** 2))), au, av, (v) => mjuk(0.8, 1, v) * 0.6, 1)
      ax([[0.011, 0.082, -0.002], [0.013, 0.096, 0.02], [0.013, 0.118, 0.036], [0.012, 0.137, 0.042]], (v) => mix(0.0068, 0.0008, v ** 1.3), kval === 'hog' ? 8 : 6, 4, (v) => mjuk(0.5, 1, v) * 0.65, 0.2)
      ax([[0.022, 0.132, 0], [0.024, 0.142, -0.018], [0.025, 0.16, -0.032], [0.025, 0.177, -0.037]], (v) => mix(0.006, 0.0008, v ** 1.3), kval === 'hog' ? 8 : 6, 4, (v) => mjuk(0.5, 1, v) * 0.65, 0.2)
    }
  }
  // Mulen: bred, svart och blöt, med näsborrar som kommatecken
  {
    const o = plus(C, [0, -0.0062, 0.1785]), nu = kval === 'hog' ? 14 : 8, nv = kval === 'hog' ? 6 : 4
    nat.rutnat(nu, nv, true, (i, j) => { const a = (j / nv) * (PI * 0.56), f = (i / nu) * 2 * PI, x = sin(a) * sin(f), y = sin(a) * cos(f), hal = mjuk(0.42, 0.12, hypot(abs(x) - 0.6, (y + 0.08) * 1.25)); return plus(o, [x * 0.0118 * (1 + y * 0.25), y * 0.0083, cos(a) * 0.0072 - hal * 0.004]) }, (p) => plus(p, plus(o, [0, 0, -0.006]), -1), (_, __, i, j) => {
      const a = (j / nv) * (PI * 0.56), f = (i / nu) * 2 * PI, x = sin(a) * sin(f), y = sin(a) * cos(f)
      return hud(mix3(K.nos, [0.0008, 0.0006, 0.0006], mjuk(0.46, 0.24, hypot(abs(x) - 0.6, (y + 0.08) * 1.25))), YTA.vat, [[B.huvud, 1]])
    })
  }

  // Skuggan: en vid och svag under den stående kroppen, en mörkare under den liggande, och en liten under varje klöv. kam = platsen på fläcken
  const grovkropp = nat.grov.length
  const flack = (led: number, x: number, z: number, rx: number, rz: number, styrka: number, y = 0.003) => nat.rutnat(12, 2, true, (i, j) => { const f = (i / 12) * 2 * PI, r = j / 2; return [x + sin(f) * r * rx, y, z + cos(f) * r * rz] }, () => [0, 1, 0], (_, __, i, j) => { const f = (i / 12) * 2 * PI; return hud([0, 0, 0], YTA.skugga, [[led, 1]], { kam: [(sin(f) * j) / 2, (cos(f) * j) / 2, 0], ao: styrka }) }, { normal: () => [0, 1, 0] })
  flack(B.mark, 0, 0, 0.3, 0.6, kval === 'lag' ? 0.62 : 0.45, 0.03); flack(B.ligg, 0, 0, 0.27, 0.56, 0.7, 0.008) // de stora ligger en bit upp, annars skär ojämn snö av dem
  for (let i = 0; i < 4; i++) flack(B.fot + i, J[B.fot + i][0], J[B.fot + i][2] - 0.02, 0.05, 0.062, 0.6)

  const n = nat.antal, vikt = new BufferAttribute(new Uint8Array(nat.b), 4), p0 = new Float32Array(nat.p)
  if (n > 65535) throw new Error('För många hörn i rådjuret')
  vikt.gpuType = IntType // heltal hela vägen in i shadern
  const position = new BufferAttribute(p0, 3), par2 = [[nat.f, nat.d], [nat.f2, nat.d2]].map(([f, d]) => {
    const c = new BufferAttribute(new Uint8Array(f), 4, true), pals = new Float32Array(d), ut = new Float32Array(p0), slat = new Float32Array(d)
    for (let i = 0; i < n; i++) if (d[i * 4 + 1] < 1) { for (let k = 0; k < 3; k++) ut[i * 3 + k] += nat.n[i * 3 + k] * d[i * 4] * 0.62; slat[i * 4] = 0 }
    return [{ position, farg: c, pals: new BufferAttribute(pals, 4) }, { position: new BufferAttribute(ut, 3), farg: c, pals: new BufferAttribute(slat, 4) }]
  })
  return {
    leder: L, lika: { normal: new BufferAttribute(new Float32Array(nat.n), 3), tangent: new BufferAttribute(new Float32Array(nat.k), 4), skinIndex: vikt, skinWeight: new BufferAttribute(new Uint8Array(nat.w), 4, true) },
    nara: par2.map((q) => q[0]), hall: par2.map((q) => q[1]), index: new BufferAttribute(new Uint16Array([...nat.fin, ...nat.grov]), 1), fin: [0, nat.fin.length], grov: [nat.fin.length, nat.grov.length], kropp: [nat.fin.length, grovkropp]
  }
}

/** En egen geometri per djur (antalet lager är geometrins), men alla av samma slag delar det som ligger på grafikkortet. */
export function geometri(nat: Radjursnat, vinter: boolean, hall: boolean) {
  const g = new InstancedBufferGeometry()
  for (const [namn, a] of Object.entries({ ...nat.lika, ...(hall ? nat.hall : nat.nara)[vinter ? 1 : 0] })) g.setAttribute(namn, a)
  g.setIndex(nat.index)
  return g
}
