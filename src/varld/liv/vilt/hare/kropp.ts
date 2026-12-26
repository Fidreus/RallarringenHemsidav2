/**
 * Harens kropp: leder, hud och ansikte i ett enda nät, byggt med samma redskap som katternas (djur/kropp.ts) men med eget skelett.
 * Alla harar delar nätet. Det har tre index: det fina, det grova (varannan rad) och det längst bort, där pälsen redan är inbakad i formen.
 * Färgen och pälsens längd finns både för sommar och vinter. Ram: x åt vänster, y upp, z framåt, origo på marken mellan tassarna.
 */
import { BufferAttribute, IntType } from 'three/webgpu'
import { slump } from '../../../slump'
import type { Kvalitet, Lage } from '../../../typer'
import { YTA, agg, enhet, farg, ihop, klamp, kon, kryss, kurva, lutning, mix, mix3, mjuk, Nat, plus, prick, smin, type Avst, type Bakled, type Benled, type Horn, type P3, type Vikt } from '../../djur/kropp'
import { DRAKT, NOS, OGA, PALS, SVART, VIT, type Drakt } from './utseende'

const { abs, cos, hypot, max, min, sin, sqrt, PI } = Math
/** Ben i skelettet. V = djurets vänster (+x). */
export const B = {
  bak: 0, rygg: 1, brost: 4, hals: 5, huvud: 6, nos: 7, kak: 8, lockV: 9, lockH: 10, // ryggen är tre stycken, 1 till 3
  oraV: 11, oraH: 13, //   örats rot och mitt
  svans: 15, framV: 16, framH: 19, //  överarm, underarm, tass
  bakV: 22, bakH: 26, //   lår, skank, mellanfot, tår
  mage: 30, mark: 31, fot: 32, antal: 36 // skuggfläcken, och en liten under varje tass: fram v, fram h, bak v, bak h
} as const
/** Lederna i vila: en hare som står med lätt böjda ben. Harens bakben är långa, och mellanfoten är lika lång som huvudet. */
const BAK: P3 = [0, 0.212, -0.135], BROST: P3 = [0, 0.187, 0.1], HALS: P3 = [0, 0.208, 0.15], HUVUD: P3 = [0, 0.236, 0.203], MITT = plus(HUVUD, [0, 0.006, 0.036])
const OGAT: P3 = [0.0208, 0.0062, 0.0085], OGAR = 0.0098, ORA = 0.115
const oraxel = (s: number) => enhet([s * 0.2, 1, -0.22])
const oralage = (s: number): P3 => plus(MITT, [s * 0.0115, 0.0215, -0.0235])
export const LEDER = (() => {
  const ben: P3[] = Array.from({ length: B.antal }, () => [0, 0, 0])
  ben[B.bak] = BAK; ben[B.brost] = BROST; ben[B.hals] = HALS; ben[B.huvud] = HUVUD
  for (let i = 0; i < 3; i++) ben[B.rygg + i] = mix3(BAK, BROST, (i + 1) / 4)
  ben[B.nos] = plus(MITT, [0, -0.0095, 0.05]); ben[B.kak] = plus(MITT, [0, -0.012, 0])
  const fram = [1, -1].map((s): Benled => ({ S: [s * 0.031, 0.18, 0.138], E: [s * 0.035, 0.122, 0.09], W: [s * 0.0275, 0.034, 0.126], F: [s * 0.0265, 0, 0.138] })) as [Benled, Benled]
  const bak = [1, -1].map((s): Bakled => ({ H: [s * 0.034, 0.2, -0.14], K: [s * 0.05, 0.132, -0.048], A: [s * 0.046, 0.082, -0.178], F: [s * 0.045, 0.012, -0.11] })) as [Bakled, Bakled]
  ;[1, -1].forEach((s, i) => {
    ben[B.lockV + i] = plus(MITT, [s * OGAT[0], OGAT[1], OGAT[2]])
    const o = i ? B.oraH : B.oraV, f = i ? B.framH : B.framV, b = i ? B.bakH : B.bakV
    ben[o] = oralage(s); ben[o + 1] = plus(oralage(s), oraxel(s), ORA * 0.42)
    ;[fram[i].S, fram[i].E, fram[i].W].forEach((p, j) => (ben[f + j] = p)); [bak[i].H, bak[i].K, bak[i].A, bak[i].F].forEach((p, j) => (ben[b + j] = p))
    ben[B.fot + i] = [fram[i].F[0], 0, fram[i].F[2]]; ben[B.fot + 2 + i] = [bak[i].F[0], 0, bak[i].F[2]]
  })
  ben[B.svans] = [0, 0.214, -0.203]; ben[B.mage] = [0, 0.16, -0.02]
  return { ben, fram, bak, oraxel }
})()

/** Rutnätens täthet: runt och längs kroppen, runt och längs benen, runt och längs huvudet, runt och längs svansen, över och längs öronen. Alla jämna. */
const TATHET: Record<Kvalitet, number[]> = { lag: [14, 16, 6, 14, 14, 12, 6, 4, 4, 6], mellan: [18, 20, 8, 18, 20, 16, 8, 6, 6, 8], hog: [26, 28, 10, 24, 30, 22, 10, 8, 8, 12] }

export interface Harnat {
  attribut: Record<string, BufferAttribute>; index: BufferAttribute
  /** Var det fina, det grova och det bortersta indexet börjar och hur långa de är. */
  del: [number, number][]
  /** Den grova kroppen utan fläckarna på marken. */
  kropp: [number, number]
  /** Byter mellan sommar- och vinterpäls: nya värden i samma buffertar. */
  satt(l: Lage): void
}
type H2 = Horn & { /** Vinterns färg, om den är en annan. */ vf?: P3 }

export function byggHare(kval: Kvalitet, lage: Lage): Harnat {
  const [su, sv, bu, bv, hu, hv, tu, tv, ou, ov] = TATHET[kval], nat = new Nat(), J = LEDER.ben, C = MITT, rnd = slump(2718)
  const F = Object.fromEntries((Object.keys(DRAKT) as Lage[]).map((l) => [l, Object.fromEntries(Object.entries(DRAKT[l]).map(([n, v]) => [n, typeof v === 'string' ? farg(v) : [0, 0, 0]]))])) as Record<Lage, Record<Exclude<keyof Drakt, 'pals'>, P3>>
  const svart = farg(SVART), vit = farg(VIT), nosf = farg(NOS), vinter: number[] = []
  /** Lägger undan vinterns färg i samma ordning som hörnen kommer. */
  const med = (o: H2): Horn => { const c = o.vf ?? o.farg; for (const v of c) vinter.push(Math.round(255 * sqrt(klamp(v)))); return o }
  /** Samma blandning för båda dräkterna. */
  const bada = (f: (D: (typeof F)['dag']) => P3) => ({ farg: f(F.dag), vf: f(F.jul) })

  // Formen utan päls: rumpa, länd, bröstkorg och hals. Smal midja och djup bringa
  const hudKropp = ihop(0.05, agg([0, 0.207, -0.142], [0.05, 0.057, 0.066]), agg([0, 0.197, -0.04], [0.045, 0.05, 0.11]), agg([0, 0.182, 0.085], [0.041, 0.057, 0.078]), kon([0, 0.198, 0.115], plus(HUVUD, [0, -0.002, 0.002]), 0.041, 0.024))
  // Benen, som väg med halva bredden i sidled och längs
  const vagFram = (l: Benled, s: number) => { const { S, E, W, F: T } = l, x = T[0]; return [
    [S[0] - s * 0.012, S[1] + 0.03, S[2] - 0.022, 0.014, 0.026], [S[0], S[1], S[2] - 0.004, 0.0165, 0.029], [...plus(mix3(S, E, 0.55), [0, 0, 0.003]), 0.0145, 0.022], [...plus(E, [0, 0, 0.003]), 0.0115, 0.0145], [...mix3(E, W, 0.4), 0.0077, 0.0094],
    [...mix3(E, W, 0.75), 0.0062, 0.0072], [W[0], W[1], W[2], 0.0067, 0.0073], [x, 0.0165, T[2] - 0.004, 0.0086, 0.0082], [x, 0.0088, T[2] + 0.008, 0.0094, 0.0072], [x, 0.0068, T[2] + 0.019, 0.0072, 0.0052], [x, 0.0056, T[2] + 0.026, 0.0034, 0.003]] }
  const vagBak = (l: Bakled, s: number) => { const { H, K, A, F: T } = l, x = T[0], z = T[2]; return [
    [H[0] - s * 0.014, H[1] + 0.034, H[2] - 0.004, 0.018, 0.042], [H[0], H[1] + 0.004, H[2] + 0.006, 0.0245, 0.056], [...plus(mix3(H, K, 0.5), [0, -0.005, -0.014]), 0.0265, 0.051], [...plus(K, [0, 0.001, -0.025]), 0.0205, 0.0305], [...plus(mix3(K, A, 0.42), [0, 0.004, 0.002]), 0.014, 0.021],
    [...mix3(K, A, 0.78), 0.0092, 0.0115], [A[0], A[1], A[2] + 0.002, 0.0085, 0.0098], [...mix3(A, T, 0.35), 0.0088, 0.0086], [...mix3(A, T, 0.75), 0.0102, 0.0084], [x, 0.0115, z + 0.002, 0.0122, 0.0086], [x, 0.0088, z + 0.018, 0.0118, 0.0074], [x, 0.0068, z + 0.031, 0.0086, 0.0054], [x, 0.0056, z + 0.038, 0.004, 0.003]] }
  const vagar = [vagFram(LEDER.fram[0], 1), vagFram(LEDER.fram[1], -1), vagBak(LEDER.bak[0], 1), vagBak(LEDER.bak[1], -1)]
  const benhud = vagar.map((v) => ihop(0.004, ...v.slice(1, 6).map((p, i) => kon(p.slice(0, 3) as P3, v[i + 2].slice(0, 3) as P3, (p[3] + p[4]) / 2, (v[i + 2][3] + v[i + 2][4]) / 2))))

  // Huvudet, i mått från dess mitt: långt och smalt med rak panna, djupa kinder och trubbig nos
  const par = (f: (s: number) => Avst): Avst[] => [f(1), f(-1)], fr = (d: Avst): Avst => (x, y, z) => d(x - C[0], y - C[1], z - C[2])
  const ansikte = ihop(0.012, agg([0, 0.003, -0.015], [0.0215, 0.0235, 0.032]), agg([0, 0.0105, 0.012], [0.0158, 0.0125, 0.032]), kon([0, 0.003, 0.016], [0, -0.0058, 0.0485], 0.0168, 0.0118), ...par((s) => agg([s * 0.0112, -0.0125, -0.001], [0.0118, 0.0185, 0.027])), kon([0, -0.019, 0.004], [0, -0.0215, 0.04], 0.0105, 0.0075), ...par((s) => agg([s * 0.0062, -0.0132, 0.0495], [0.0086, 0.0092, 0.0122])), agg([0, -0.0252, 0.0415], [0.0066, 0.005, 0.0095]), ...par((s) => agg([s * 0.0152, 0.0162, 0.0065], [0.0078, 0.0055, 0.0135])))
  const hala = par((s) => agg([s * (OGAT[0] + 0.0035), OGAT[1], OGAT[2] + 0.0012], [OGAR * 0.92, OGAR * 0.92, OGAR * 1.04]))
  const hudHuvud = fr((x, y, z) => { let d = ansikte(x, y, z); for (const o of hala) d = -smin(-d, o(x, y, z), 0.004); return d })

  /** Hur öppet det är runt en punkt: 1 = fritt, 0 = instängt. Bakas in i hörnen, i vila. */
  const allt = (p: P3, utom: number) => { let d = utom === 9 ? hudHuvud(...p) : min(hudKropp(...p), hudHuvud(...p)); benhud.forEach((f, i) => { if (i !== utom) d = min(d, f(...p)) }); return d }
  const oppet = (p: P3, n: P3, utom = -1) => {
    let s = 0
    for (const [a, v] of [[0.02, 0.45], [0.05, 0.35], [0.1, 0.2]]) s += v * klamp((a - max(0, allt(plus(p, n, a), utom))) / a)
    return klamp(1 - s * 0.8) * mix(0.66, 1, mjuk(-0.02, 0.1, p[1] + (n[1] < 0 ? 0 : 0.08)))
  }
  const kamma = (r: P3, n: P3): P3 => enhet(plus(r, n, -prick(r, n)))
  /** Mjuk övergång mellan två former: normalen blandas där de möts. */
  const mot = (p: P3, n: P3, andra: Avst, k: number): P3 => { const h = klamp(0.5 - (0.5 * andra(...p)) / k); return h <= 0 ? n : enhet(mix3(n, lutning(andra, p), h * 0.9)) }

  /** Färgen på kroppen: gulbrun spräcklig rygg, rostig flank och bringa, vit buk. Benens fästen får samma, så att skarven inte syns. */
  const kroppsyta = (p: P3, n: P3) => {
    const hel = mjuk(0.145, 0.19, p[2] + (p[1] - 0.2) * 0.4), fram = mjuk(0.06, 0.15, p[2] + n[2] * 0.03), under = mjuk(-0.5, -0.86, n[1]) * (1 - mjuk(0.06, 0.12, p[2])), sid = mjuk(0.7, 0.15, n[1]), lag = mjuk(0.2, -0.35, n[1]), rumpa = mjuk(-0.09, -0.17, p[2])
    return { fram, under, hel, prick: mix(mix(1, 0.6, sid), 0.12, max(lag * 0.8, under)) * (1 - 0.65 * hel * lag), ...bada((D) => mix3(mix3(mix3(mix3(mix3(D.rygg, D.sida, sid), D.lar, rumpa * 0.85), D.flank, lag * (1 - rumpa * 0.4)), mix3(D.nacke, D.bringa, mjuk(0.4, -0.3, n[1])), max(fram * lag, hel * 0.8)), D.mage, under)) }
  }
  /** Vilka leder en punkt på kroppen följer: längs ryggen, magen får gunga, halsen följer huvudet. */
  const lz = [BAK[2], J[B.rygg][2], J[B.rygg + 1][2], J[B.rygg + 2][2], BROST[2]]
  const kroppsvikt = (p: P3): Vikt => {
    let a = 0; while (a < 3 && p[2] > lz[a + 1]) a++
    const z = p[2], s = mjuk(0, 1, klamp((z - lz[a]) / (lz[a + 1] - lz[a]))), h1 = mjuk(0.108, 0.178, z + (p[1] - HALS[1]) * 0.45), h2 = mjuk(0.156, 0.208, z + (p[1] - HUVUD[1]) * 0.6) * h1, mg = 0.7 * mjuk(0.185, 0.145, p[1]) * mjuk(-0.13, -0.07, z) * mjuk(0.08, 0.02, z), rest = (1 - h1) * (1 - mg)
    return [[a, (1 - s) * rest], [a + 1, s * rest], [B.mage, mg * (1 - h1)], [B.hals, h1 - h2], [B.huvud, h2]]
  }

  // Kroppen läggs som varv längs en axel från ändan till nacken
  {
    const axel = [[0, 0.205, -0.158], [0, 0.202, -0.085], [0, 0.193, 0], [0, 0.187, 0.075], [0, 0.2, 0.132], [...plus(HUVUD, [0, 0.003, 0.004])]], solfjader = max(2, Math.round(sv * 0.17)), V: P3[][] = []
    const kastat = (o: P3, r: P3): P3 => { let l = 0.03; for (let i = 0; i < 24; i++) { const d = hudKropp(o[0] + r[0] * l, o[1] + r[1] * l, o[2] + r[2] * l); l -= d * 0.85; if (abs(d) < 2e-5) break } return plus(o, r, max(l, 0.001)) }
    const pa = (j: number) => (max(0, j - solfjader) / (sv - solfjader)) * (axel.length - 1)
    for (let j = 0; j <= sv; j++) {
      const s = pa(j), o = kurva(axel, s) as P3, tang = j <= solfjader ? ([0, 0, 1] as P3) : enhet(plus(kurva(axel, min(axel.length - 1, s + 0.02)) as P3, kurva(axel, max(0, s - 0.02)) as P3, -1)), upp = enhet(kryss(tang, [1, 0, 0])), vink = j < solfjader ? (j / solfjader) * (PI / 2) : PI / 2
      V.push(Array.from({ length: su }, (_, i) => { const f = (i / su) * 2 * PI, rikt = enhet(plus(plus([0, 0, 0], tang, -cos(vink)), plus([sin(f), 0, 0], upp, cos(f)), sin(vink))); return kastat(o, rikt) }))
    }
    nat.rutnat(su, sv, true, (i, j) => {
      const p = V[j][i]; let ut = 0
      for (const f of benhud) { const d = f(...p); ut += min(0, d) - smin(0, d, 0.028) } // benens fästen välver ut kroppen
      return plus(p, lutning(hudKropp, p), min(ut, 0.01))
    }, (p, _, j) => plus(p, kurva(axel, pa(j)) as P3, -1), (p, n) => {
      const { fram, under, hel, prick: pr, farg: f, vf } = kroppsyta(p, n), byx = mjuk(-0.17, -0.2, p[2])
      return med({ farg: f, vf, rand: pr, langd: mix(mix(mix(PALS.rygg, PALS.mage, max(under, byx)), PALS.bringa, fram), PALS.nacke, hel), yta: 0.3 + 0.3 * under + 0.15 * fram, fas: 0.75, ao: mix(oppet(p, n, 9), 1, hel * 0.5), kam: kamma([0, -0.35 - 0.6 * mjuk(0.75, 0.1, n[1]), -1 + fram * 0.45], n), vikt: kroppsvikt(p) })
    }, { normal: (p) => { let n = lutning(hudKropp, p); for (const f of benhud) n = mot(p, n, f, 0.03); return n } })
  }

  // Benen
  vagar.forEach((v, nr) => {
    const bak = nr > 1, s = nr % 2 ? -1 : 1, b0 = (bak ? B.bakV : B.framV) + (nr % 2) * (bak ? 4 : 3), n0 = v.length - 1, ring = (j: number) => kurva(v, (j / bv) * n0)
    const tang = (j: number) => enhet(plus(ring(min(bv, j + 0.4)) as P3, ring(max(0, j - 0.4)) as P3, -1))
    nat.rutnat(bu, bv, true, (i, j) => {
      const r = ring(j), T = tang(j), a = enhet(plus([1, 0, 0], T, -T[0])), c = kryss(T, a), f = ((i + 0.5) / bu) * 2 * PI, slut = j === bv ? 0.02 : 1
      const p = plus(plus(r.slice(0, 3) as P3, a, cos(f) * r[3] * slut), c, sin(f) * r[4] * slut), n = enhet(plus(p, r.slice(0, 3) as P3, -1)), d = hudKropp(...p), q = plus(p, n, d > -0.012 ? min(d, 0) - smin(d, 0, 0.026) : 0)
      if (q[1] < 0.0015) q[1] = 0.0015
      return q
    }, (p, _, j) => plus(p, ring(j).slice(0, 3) as P3, -1), (p, n, _, j) => {
      const x = (j / bv) * n0, kr = kroppsyta(p, n), pals = bak ? mjuk(5.4, 3.2, x) : mjuk(4.4, 1.8, x), tass = bak ? mjuk(6, 7.2, x) : mjuk(5.6, 7, x), faste = bak ? mjuk(3.4, 1.2, x) : mjuk(3, 1, x), inre = mjuk(0.2, -0.75, n[0] * s) * (1 - tass * 0.6)
      const f = bada((D) => { const c = mix3(mix3(bak ? mix3(D.bakben, D.lar, mjuk(5.2, 2.6, x) * mjuk(-0.5, 0.35, n[1] - n[2] * 0.3)) : D.framben, D.tass, tass), D.mage, inre * (bak ? 0.1 * mjuk(8, 4, x) : 0.3 * mjuk(5, 2, x))); return mix3(c, faste > 0 ? kroppsfarg(kr, D) : c, faste) })
      const kroppsfarg0 = kr.prick
      const w: Vikt = bak
        ? x < 4.2 ? [[B.bak, mjuk(1.4, 0, x) * 0.7], [b0, 1 - mjuk(2.5, 3.6, x) - mjuk(1.4, 0, x) * 0.7], [b0 + 1, mjuk(2.5, 3.6, x)]] : x < 7.2 ? [[b0 + 1, 1 - mjuk(5.5, 6.5, x)], [b0 + 2, mjuk(5.5, 6.5, x)]] : [[b0 + 2, 1 - mjuk(8.6, 9.5, x)], [b0 + 3, mjuk(8.6, 9.5, x)]]
        : x < 4.5 ? [[B.brost, mjuk(1.1, 0, x) * 0.6], [b0, 1 - mjuk(2.5, 3.5, x) - mjuk(1.1, 0, x) * 0.6], [b0 + 1, mjuk(2.5, 3.5, x)]] : [[b0 + 1, 1 - mjuk(5.5, 6.5, x)], [b0 + 2, mjuk(5.5, 6.5, x)]]
      return med({ ...f, rand: mix(bak ? 0.55 * mjuk(5, 2.5, x) : 0.2, kroppsfarg0, faste), langd: mix(mix(PALS.ben, bak ? PALS.lar : mix(PALS.rygg, PALS.bringa, 0.5), pals), PALS.tass, tass) * (x > n0 - 0.6 ? 0.6 : 1), yta: 0.25 * pals + 0.1, fas: 0.75, ao: mix(mix(1, bak ? 0.42 : 0.68, mjuk(0.1, -0.6, n[0] * s)), oppet(p, n, nr), bak ? 0.35 : 0.5), kam: kamma(plus(tang(j), [0, 0, bak ? -0.4 : -0.25]), n), vikt: w })
    }, { normal: (p, n) => mot(p, n, hudKropp, 0.028) })
  })
  function kroppsfarg(kr: ReturnType<typeof kroppsyta>, D: (typeof F)['dag']): P3 { return D === F.dag ? kr.farg : kr.vf }

  // Svansen: kort och yvig, svart ovanpå och vit under
  {
    const S = J[B.svans], l = 0.05, r = (a: number) => 0.0095 * sqrt(max(0.02, 1 - max(0, (a - 0.45) / 0.56) ** 2)) * mix(0.8, 1, mjuk(0, 0.4, a)), lage = (j: number) => 1 - (1 - j / tv) ** 1.4
    nat.rutnat(tu, tv, true, (i, j) => { const a = lage(j), f = (i / tu) * 2 * PI; return [sin(f) * r(a) * 1.25, S[1] + 0.006 + cos(f) * r(a) - a * a * 0.006, S[2] + 0.008 - a * l] }, (p) => [p[0], p[1] - S[1], 0], (_, n, __, j) => {
      const a = lage(j), ovan = mjuk(-0.3, 0.3, n[1]), f = bada((D) => mix3(mix3(vit, svart, ovan), D.lar, mjuk(0.22, 0, a) * 0.8))
      return med({ ...f, rand: 0, langd: PALS.svans * mix(0.4, 1, mjuk(0, 0.5, a)), yta: 0.6, fas: 0.75, ao: mix(0.7, 1, mjuk(0, 0.3, a)), kam: kamma([0, -0.1, -1], n), vikt: [[B.bak, mjuk(0.2, 0, a) * 0.6], [B.svans, 1 - mjuk(0.2, 0, a) * 0.6]] })
    }, { normal: (p, _, __, j) => (j === tv ? [0, 0, -1] : enhet([p[0], p[1] - S[1] - 0.006, -0.002])) })
  }

  // Huvudet: varv runt nosens riktning, tätast framtill
  {
    const riktning = (i: number, j: number): P3 => { const a = PI * 0.95 * (j / hv) ** 1.22, f = ((i + 0.5) / hu) * 2 * PI; return [sin(a) * sin(f), sin(a) * cos(f), cos(a)] }
    const mitt: P3 = plus(C, [0, -0.005, 0.006]), V = new Map<number, P3>()
    const kant = (r: P3) => { let l = 0.09; for (let i = 0; i < 44; i++) { const d = hudHuvud(mitt[0] + r[0] * l, mitt[1] + r[1] * l, mitt[2] + r[2] * l); l -= d * 0.8; if (abs(d) < 3e-5) break } return plus(mitt, r, l) }
    nat.rutnat(hu, hv, true, (i, j) => { const n = j * hu + i; let p = V.get(n); if (!p) V.set(n, (p = kant(riktning(i, j)))); return p }, (p) => plus(p, mitt, -1), (p, n) => {
      const [x, y, z] = plus(p, C, -1), ax = abs(x), oga = hypot(ax - OGAT[0], (y - OGAT[1]) * 1.12, (z - OGAT[2]) * 0.86), bakre = mjuk(-0.008, -0.03, z - y * 0.35), topp = mjuk(-0.004, 0.012, y - max(0, z - 0.02) * 0.05), under = mjuk(-0.016, -0.026, y + ax * 0.1), nosp = mjuk(0.04, 0.053, z), runt = mjuk(OGAR * 1.18, OGAR * 1.02, oga), ring = mjuk(OGAR * 1.95, OGAR * 1.35, oga)
      // Ljust stråk från ögat fram mot morrhåren och bakåt mot örat
      const strak = mjuk(0.0075, 0.002, abs(y - OGAT[1] + (z > OGAT[2] ? (z - OGAT[2]) * 0.24 : (OGAT[2] - z) * -0.1))) * mjuk(0.012, 0.018, ax + max(0, z - 0.02) * 0.3) * mjuk(-0.03, -0.012, z) * mjuk(0.05, 0.036, z)
      const f = bada((D) => { let c = mix3(D.kind, D.panna, max(topp, mjuk(0.012, 0.004, ax) * mjuk(-0.01, 0, y) * 0.8)); c = mix3(c, D.ring, max(ring * 0.8, strak * 0.6)); c = mix3(c, D.haka, max(under, nosp * mjuk(-0.006, -0.012, y) * 0.75)); c = mix3(c, mix3(D.nacke, D.bringa, mjuk(0.4, -0.3, n[1])), bakre); return mix3(c, svart, runt * 0.92) })
      const kak = mjuk(-0.018, -0.0235, y) * mjuk(-0.005, 0.02, z), ns = mjuk(0.036, 0.05, z) * mjuk(-0.022, -0.014, y) * (1 - kak)
      return med({ ...f, rand: (0.75 * topp + 0.2) * (1 - under) * (1 - ring) * (1 - nosp * 0.7), langd: mix(mix(PALS.ansikte, PALS.nacke * 0.75, bakre), PALS.ansikte * 0.3, max(runt, mjuk(0.0085, 0.0045, hypot(x, y + 0.0085, z - 0.0605)))) * mix(1, 0.7, nosp), yta: 0.12 + bakre * 0.2, fas: 0.75, ao: mix(1, oppet(p, n, 9), 0.55), kam: kamma([x * 14, (y - 0.01) * 9, -0.6], n), vikt: [[B.nos, ns * 0.85], [B.kak, kak * 0.9], [B.huvud, 1 - ns * 0.85 - kak * 0.9]] })
    }, { normal: (p) => lutning(hudHuvud, p, 0.0011) })
  }

  const hud = (f: P3, kind: number, vikt: Vikt, o: Partial<Horn> = {}): Horn => med({ farg: f, rand: 0, langd: 0, yta: kind, fas: 0, ao: 1, kam: [0, 0, 1], vikt, ...o })
  const W = [[0.0125], [0.0195], [0.0228], [0.0222], [0.0165], [0.0035]], VID = [[2.55], [1.75], [1.35], [1.15], [1], [0.85]]
  ;[1, -1].forEach((s, si) => {
    // Öronen: ett blad som är hoprullat till ett rör längst ner och öppnar sig framåt och utåt. Svart spets, ljus bakkant
    const led = si ? B.oraH : B.oraV, bas = oralage(s), upp = oraxel(s), fr2 = enhet([s * 0.72, 0.05, 0.69]), tv2 = enhet(kryss(upp, fr2)), fram = enhet(kryss(tv2, upp))
    const lagen = (i: number, j: number) => { const v = j / ov, a = (i / ou) * 2 - 1, w = kurva(W, v * 5)[0] * (v > 0.9 ? sqrt(max(0.004, 1 - ((v - 0.9) / 0.1) ** 2)) : 1), f = kurva(VID, v * 5)[0], R = w / f; return { v, a, R, f } }
    for (const inne of [false, true]) nat.rutnat(ou, ov, false, (i, j) => {
      const { v, a, R, f } = lagen(i, j)
      return plus(plus(plus(plus(bas, upp, (v - 0.04) * ORA), tv2, R * sin(a * f)), fram, R * (1 - cos(a * f)) - 0.006 * (1 - v) + 0.007 * v * v), plus([0, 0, 0], plus(plus([0, 0, 0], tv2, -sin(a * f)), fram, cos(a * f))), (inne ? 0.0007 : -0.0007) * (1 - a * a * 0.9))
    }, (_, i, j) => { const { a, f } = lagen(i, j); return plus([0, 0, 0], plus(plus([0, 0, 0], tv2, -sin(a * f)), fram, cos(a * f)), inne ? 1 : -1) }, (_, n, i, j) => {
      const { v, a } = lagen(i, j), bak = a * s, kant = mjuk(0.6, 1, abs(a)), spets = mjuk(0.74, 0.83, v + (inne ? -0.1 : 0) - bak * 0.03), m = mjuk(0.3, 0.55, v)
      const f = bada((D) => mix3(inne ? mix3(mix3(D.orainne, D.orabak, kant * 0.8), D.panna, mjuk(0.35, 0, v) * 0.3) : mix3(mix3(D.ora, D.orabak, mjuk(-0.05, 0.45, bak)), D.nacke, mjuk(0.22, 0, v) * 0.7), svart, spets))
      return med({ ...f, rand: inne ? 0 : 0.35 * (1 - spets), langd: PALS.ora * mjuk(1, 0.86, v) * (inne ? mix(0.7, 2, kant) : mix(2.2, 1, mjuk(0, 0.25, v))), yta: 0.12, fas: 0.75, ao: inne ? mix(0.5, 1, max(mjuk(0.1, 0.6, v), kant)) : mix(0.75, 1, v), kam: kamma(upp, n), vikt: [[led, 1 - m], [led + 1, m]] })
    })

    // Ögat: stort, högt på sidan av huvudet och riktat utåt. En kupa med iris i shadern (kam = platsen på kupan), och två ögonlock.
    // Det övre fortsätter en bit in i huvudet, så att det räcker över hela ögat när det dras ner
    const o = plus(C, [s * OGAT[0], OGAT[1], OGAT[2]]), ox = enhet([s * 0.93, 0.1, 0.36]), oz = enhet(kryss([0, 1, 0], ox)), oy = kryss(ox, oz), lock = B.lockV + si
    nat.rutnat(10, 4, true, (i, j) => { const a = (j / 4) * 1.4, f = (i / 10) * 2 * PI; return plus(plus(plus(o, oz, sin(a) * cos(f) * OGAR), oy, sin(a) * sin(f) * OGAR), ox, cos(a) * OGAR) }, (p) => plus(p, o, -1), (_, __, i, j) => { const a = (j / 4) * 1.4, f = (i / 10) * 2 * PI; return hud(farg(OGA), YTA.oga, [[B.huvud, 1]], { kam: [sin(a) * cos(f), sin(a) * sin(f), 1] }) }, { normal: (p) => enhet(plus(p, o, -1)) })
    for (const over of [true, false]) nat.rutnat(8, over ? 6 : 4, false, (i, j) => {
      const a = ((i / 8) * 2 - 1) * 1.35, e0 = over ? 0.72 : -0.78, e = e0 + (over ? j * 0.34 : j * -0.2625), r = OGAR * (1.05 - min(1, j / 4) ** 2 * 0.03 + (j ? 0 : 0.025)), w = cos(a)
      return plus(plus(plus(o, oz, sin(a) * r), oy, sin(e) * w * r), ox, cos(e) * w * r)
    }, (p) => plus(p, o, -1), (_, __, ___, j) => { const f = bada((D) => (j ? over ? mix3(mix3(svart, D.ring, 0.55), D.kind, mjuk(1, 2.5, j)) : mix3(svart, D.ring, mjuk(1.2, 3.4, j) * 0.8) : svart)); return hud(f.farg, YTA.hud, [[over ? lock : B.huvud, 1]], { ao: 0.9 }) }, { normal: (p) => enhet(plus(p, o, -1)), barafin: true })

    // Morrhår: långa, ljusa och mörka om vartannat
    if (kval !== 'lag') for (let i = 0; i < (kval === 'hog' ? 9 : 6); i++) {
      const rot = plus(C, [s * 0.0128, -0.0105 - (i % 3) * 0.0032, 0.0505 - Math.floor(i / 3) * 0.004]), l = 0.058 * (0.7 + rnd() * 0.45), r = enhet([s, 0.12 - (i % 3) * 0.24 + rnd() * 0.12, 0.05 - rnd() * 0.5]), c: P3 = i % 4 === 1 ? [0.03, 0.025, 0.02] : [0.8, 0.77, 0.72]
      nat.rutnat(1, 3, false, (a, j) => { const v = j / 3; return plus(plus(rot, r, v * l), [0, (a - 0.5) * 0.0006 * (1 - v * 0.85) - v * v * l * 0.3, 0]) }, () => [0, 0, 1], (_, __, a, j) => hud(c, YTA.har, [[B.nos, 0.85], [B.huvud, 0.15]], { langd: (a - 0.5) * 2 * (1 - (j / 3) * 0.85) }), { normal: () => [0, 0.4, 0.9], barafin: true })
    }
  })
  // Nosen: två sneda näsborrar som ett Y, och den kluvna läppen under
  {
    const strimma = (P: P3[], bredd: number, c: P3, ut = 0.0011) => nat.rutnat(1, P.length - 1, false, (i, j) => {
      const a = plus(C, P[j]), n = lutning(hudHuvud, a); let p = a
      for (let k = 0; k < 3; k++) p = plus(p, n, -hudHuvud(...p) * 0.9)
      const q = P[max(0, j - 1)], r = P[min(P.length - 1, j + 1)], t = enhet(kryss(enhet(plus(r, q, -1)), n))
      return plus(plus(p, n, PALS.ansikte * 0.24 + ut), t, (i - 0.5) * bredd * (j === 0 || j === P.length - 1 ? 0.35 : 1))
    }, () => [0, 0, 1], () => hud(c, YTA.hud, [[B.nos, 0.9], [B.huvud, 0.1]]), { barafin: true })
    const o = plus(C, [0, -0.0078, 0.0592])
    nat.rutnat(8, 4, true, (i, j) => { const a = (j / 4) * (PI * 0.6), f = (i / 8) * 2 * PI, y = sin(a) * sin(f); return plus(o, [sin(a) * cos(f) * 0.0052 * (1 + y * 0.45), y * 0.0036, cos(a) * 0.0034]) }, (p) => plus(p, o, -1), () => hud(nosf, YTA.hud, [[B.nos, 0.9], [B.huvud, 0.1]]))
    const mork: P3 = [0.012, 0.007, 0.006]
    for (const s of [1, -1]) strimma([[s * 0.0052, -0.0052, 0.0585], [s * 0.0038, -0.0072, 0.061], [s * 0.0016, -0.0095, 0.062]], 0.0017, mork, 0.0016)
    strimma([[0, -0.0098, 0.062], [0, -0.0135, 0.0612], [0, -0.0178, 0.0575]], 0.0011, mork)
    for (const s of [1, -1]) strimma([[0.0002 * s, -0.0178, 0.0575], [s * 0.004, -0.0198, 0.0535], [s * 0.0085, -0.0205, 0.047]], 0.0009, mork, 0.0006)
  }
  // Skuggan: en fläck under kroppen och en liten under varje tass. kam = platsen på fläcken
  const grovkropp = nat.grov.length
  const flack = (led: number, x: number, z: number, rx: number, rz: number, styrka: number, y = 0.003) => nat.rutnat(12, 2, true, (i, j) => { const f = (i / 12) * 2 * PI, r = j / 2; return [x + sin(f) * r * rx, y, z + cos(f) * r * rz] }, () => [0, 1, 0], (_, __, i, j) => { const f = (i / 12) * 2 * PI; return hud([0, 0, 0], YTA.skugga, [[led, 1]], { kam: [(sin(f) * j) / 2, (cos(f) * j) / 2, 0], ao: styrka }) }, { normal: () => [0, 1, 0] })
  flack(B.mark, 0, 0, 0.125, 0.235, 0.62, 0.016) // en bit upp, annars skär ojämn snö av den
  for (let i = 0; i < 4; i++) { const p = J[B.fot + i]; flack(B.fot + i, p[0], p[2] + (i > 1 ? -0.012 : 0.006), 0.021, i > 1 ? 0.05 : 0.026, 0.55) }

  // Längst bort räcker ett lager: det grova nätet en gång till, utbuktat så att pälsen är med i formen
  const bort: number[] = [], ny = new Map<number, number>(), n1 = nat.antal
  for (const i of nat.grov) {
    let k = ny.get(i)
    if (k === undefined) {
      ny.set(i, (k = nat.antal))
      const [l, yta, fas, ao] = nat.d.slice(i * 4, i * 4 + 4), ut = yta < 1 ? l * 0.62 : 0
      for (let c = 0; c < 3; c++) { nat.p.push(nat.p[i * 3 + c] + nat.n[i * 3 + c] * ut); nat.n.push(nat.n[i * 3 + c]) }
      nat.k.push(...nat.k.slice(i * 4, i * 4 + 4)); nat.f.push(...nat.f.slice(i * 4, i * 4 + 4)); vinter.push(...vinter.slice(i * 3, i * 3 + 3))
      nat.d.push(yta < 1 ? 0 : l, yta, fas, ao); nat.b.push(...nat.b.slice(i * 4, i * 4 + 4)); nat.w.push(...nat.w.slice(i * 4, i * 4 + 4))
    }
    bort.push(k)
  }
  const n = nat.antal
  if (n > 65535) throw new Error('För många hörn i haren')
  const sf = new Uint8Array(nat.f), jf = Uint8Array.from(sf), sd = new Float32Array(nat.d), jd = Float32Array.from(sd)
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) jf[i * 4 + c] = vinter[i * 3 + c]; if (jd[i * 4 + 1] < 1) jd[i * 4] *= mix(1, DRAKT.jul.pals, i < n1 ? mjuk(0.004, 0.009, sd[i * 4]) : 0) }
  const vikt = new BufferAttribute(new Uint8Array(nat.b), 4), fa = new BufferAttribute(new Uint8Array(n * 4), 4, true), da = new BufferAttribute(new Float32Array(n * 4), 4)
  vikt.gpuType = IntType // heltal hela vägen in i shadern
  let nu: Lage | null = null
  const satt = (l: Lage) => { if (l === nu) return; nu = l; (fa.array as Uint8Array).set(l === 'jul' ? jf : sf); (da.array as Float32Array).set(l === 'jul' ? jd : sd); fa.needsUpdate = da.needsUpdate = true }
  satt(lage)
  return {
    attribut: { position: new BufferAttribute(new Float32Array(nat.p), 3), normal: new BufferAttribute(new Float32Array(nat.n), 3), tangent: new BufferAttribute(new Float32Array(nat.k), 4), farg: fa, pals: da, skinIndex: vikt, skinWeight: new BufferAttribute(new Uint8Array(nat.w), 4, true) },
    index: new BufferAttribute(new Uint16Array([...nat.fin, ...nat.grov, ...bort]), 1),
    del: [[0, nat.fin.length], [nat.fin.length, nat.grov.length], [nat.fin.length + nat.grov.length, bort.length]], kropp: [nat.fin.length, grovkropp], satt
  }
}
