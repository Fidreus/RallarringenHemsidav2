/**
 * Kroppens mått, leder och kläder. Alla roller byggs på samma skelett, så att rörelserna passar alla: bara kläderna, tjockleken
 * och färgerna skiljer. Ansiktet är allmänt och målas i shadern (yta.ts), här finns bara dess form.
 */
import { Vector3 } from 'three/webgpu'
import type { Kvalitet } from '../../typer'
import { ROR } from '../blas'
import { lovblas } from './blasare'
import { abs, atan2 as atan2v, brus, brus2, Bygge, cos, exp, fast, hypot, klamp, kurva, lin, max, min, mjuk, oval, PI, pow, Ror, sign, sin, sqrt, TAU, TYP, varvbrus, type Farg, type P3, type Rut, type Stil, type Vikt } from './form'

export type Roll = 'skottare' | 'lastare' | 'cyklist' | 'granne' | 'forare' | 'njutare'

// Skelettet ------------------------------------------------------------------------------------------

/** Benens nummer. Sidor: vänster (+x) först, sedan höger med SIDA steg till. De halva lederna håller tyget runt i armbåge, knä, axel och höft. */
export const B = {
  back: 0, rygg: 1, brost: 2, hals: 3, huvud: 4,
  axel: 5, over: 6, armbage: 7, under: 8, hand: 9, fing1: 10, fing2: 11, tumme: 12,
  larH: 21, lar: 22, knaH: 23, smal: 24, fot: 25, ta: 26,
  skyffel: 33, last: 34, mugg: 35, halsduk: 36, huva: 37, antal: 38
} as const
export const ARMSTEG = 8, BENSTEG = 6
/** Lövblåsens slang har lånat de tre ben som är lediga på sommaren, enheten har muggens och röret skyffelns. */
export const SLANGBEN = [B.last, B.halsduk, B.huva] as const
export const ARM_V = (35 * PI) / 180

export const sa = sin(ARM_V), ca = cos(ARM_V)
/** Ledernas plats i vila, vänster sida. Höger är spegelvänd. */
export const LED = {
  back: [0, 0.97, 0], rygg: [0, 1.08, -0.01], brost: [0, 1.24, -0.018], hals: [0, 1.475, -0.022], huvud: [0, 1.555, -0.004],
  axel: [0.176, 1.41, -0.015], armbage: [0.176 + sa * 0.29, 1.41 - ca * 0.29, -0.015], hand: [0.176 + sa * 0.545, 1.41 - ca * 0.545, -0.015],
  hoft: [0.092, 0.925, 0], kna: [0.099, 0.505, 0.012], ankel: [0.106, 0.105, -0.022], ta: [0.112, 0.03, 0.105]
} as const satisfies Record<string, P3>
export const OVERARM = 0.29, UNDERARM = 0.255
/** Skyffeln i sina egna mått: handtaget i origo, skaftet längs +z, bärande sidan mot +y. */
export const SKYFFEL = { langd: 1.2, blad: [0, 0.035, 1.22] as P3, lutning: 0.5 }
export const MUGG = { radie: 0.041, hojd: 0.115 }
/** Cigarren ligger på skyffelns ben: origo där fingrarna håller om den, änden i munnen åt -z och glöden åt +z. */
export const CIGARR = { mun: 0.047, glod: 0.083, radie: 0.0092 }
/** Skallens nedre kant (hakan) i vila. Shadern målar ansiktet härifrån. */
export const HAKA: P3 = [0, 1.548, 0.006]

const spegla = (p: P3, s: number): P3 => [p[0] * s, p[1], p[2]]

// Vikter ---------------------------------------------------------------------------------------------

/** Ryggraden: bäcken, rygg, bröst, hals efter höjden. Skriver tre vikter i w[0..2] och benen i b. */
function ryggrad(y: number, b: number[], w: number[]) {
  const s1 = mjuk(1.0, 1.14, y), s2 = mjuk(1.16, 1.32, y), s3 = mjuk(1.465, 1.535, y)
  if (y > 1.33) { b[0] = B.brost; w[0] = 1 - s3; b[1] = B.hals; w[1] = s3 } else if (y > 1.15) { b[0] = B.rygg; w[0] = 1 - s2; b[1] = B.brost; w[1] = s2 } else { b[0] = B.back; w[0] = 1 - s1; b[1] = B.rygg; w[1] = s1 }
}
const axelandel = (x: number, y: number) => mjuk(0.115, 0.235, abs(x)) * mjuk(1.27, 1.42, y)
/** Jackan: ryggraden, axlarna, och nederkanten som följer låren när man sitter eller böjer sig. */
const jackvikten = (medLar: boolean): Vikt => (p, b, w) => {
  const s = p.x >= 0 ? 0 : 1, a = axelandel(p.x, p.y), h = +medLar * 0.74 * mjuk(0.985, 0.8, p.y) * mjuk(0, 0.08, abs(p.x))
  ryggrad(p.y, b, w)
  if (h > 0) { b[2] = B.lar + BENSTEG * s; w[2] = h; b[3] = 0; w[3] = 0; w[0] *= 1 - h; w[1] *= 1 - h; return }
  const t = mjuk(0.04, 0.17, abs(p.x) - 0.12)
  b[2] = B.axel + ARMSTEG * s; w[2] = a * (1 - t); b[3] = B.over + ARMSTEG * s; w[3] = a * t; w[0] *= 1 - a; w[1] *= 1 - a
}
const armvikt = (s: number): Vikt => {
  const o = s > 0 ? 0 : ARMSTEG, S = spegla(LED.axel, s)
  return (p, b, w) => {
    const q = (p.x - S[0]) * sa * s - (p.y - S[1]) * ca + 0, e = q - OVERARM
    if (q < 0.17) {
      const a = max(axelandel(p.x, p.y), mjuk(0, 0.12, q)), t = mjuk(0.02, 0.17, q)
      b[0] = B.brost; w[0] = 1 - a; b[1] = B.axel + o; w[1] = a * (1 - t); b[2] = B.over + o; w[2] = a * t; b[3] = 0; w[3] = 0
    } else {
      const u = mjuk(0.075, 0.005, -e) - mjuk(0.005, 0.075, e), f = mjuk(-0.005, 0.075, e)
      b[0] = B.over + o; w[0] = max(0, 1 - max(u, 0) - f) * +(e < 0.02); b[1] = B.armbage + o; w[1] = max(0, u); b[2] = B.under + o; w[2] = f; b[3] = 0; w[3] = 0
    }
  }
}
/** bar = byxorna syns ända upp: insidan av låret går mjukt över från bäckenet till benet. Under en jacka spelar det ingen roll. */
const benvikt = (s: number, bar = false): Vikt => {
  const o = s > 0 ? 0 : BENSTEG
  return (p, b, w) => {
    const e = LED.kna[1] - p.y
    if (p.y > 0.72) {
      const in2 = mjuk(-0.035, 0.05, p.x * s), a = mjuk(0.97, 0.8, p.y) * (bar ? lin(1, in2, mjuk(0.72, 0.84, p.y)) : in2), t = mjuk(0.93, 0.76, p.y)
      b[0] = B.back; w[0] = 1 - a; b[1] = B.larH + o; w[1] = a * (1 - t); b[2] = B.lar + o; w[2] = a * t; b[3] = 0; w[3] = 0
    } else {
      const u = mjuk(0.095, 0.005, -e) - mjuk(0.005, 0.095, e), f = mjuk(-0.005, 0.095, e)
      b[0] = B.lar + o; w[0] = max(0, 1 - max(u, 0) - f) * +(e < 0.02); b[1] = B.knaH + o; w[1] = max(0, u); b[2] = B.smal + o; w[2] = f; b[3] = 0; w[3] = 0
    }
  }
}

// Kläder ---------------------------------------------------------------------------------------------

export interface Garderob {
  langd: number //  meter, med kängor men utan mössa
  tjock: number //  jackans och byxornas omfång
  jacka: Stil; nedtill?: Stil; tack: boolean; huva: boolean; detalj: Stil; reflex: boolean; vast?: Stil
  byxa: Stil; benreflex: boolean; hangslen?: boolean
  mossa: 'mossa' | 'tofs' | 'oron' | 'hjalm' | 'keps' | 'stra'; mossfarg: Stil; mossdetalj: Stil
  halsduk?: Stil; upp?: number // hur högt halsduken går
  handske: Stil; kanga: Stil; har: Farg; skagg?: number // skäggstubb, 0..1
  skyffel?: boolean; mugg?: boolean; ben?: boolean
  hud?: Stil
  /** Arbetsskjorta: nervikt krage, knappar och ärmarna uppkavlade till strax under armbågen. Och knäskydd på byxorna. */
  skjorta?: boolean
  /** Ledig: samma skjorta men med smalare ärmar, vanliga byxor utan knäskydd och benfickor, och öron som syns. */
  ledig?: boolean
  /** En cigarr mellan högerhandens fingrar. */
  cigarr?: boolean
  /** Lövblås på ryggen, röret i höger hand och hörselkåpor. */
  blas?: boolean
  /** Fler delar på samma kropp: hår, kjol, festhatt. De som firar nyår har sina i firare/garderob.ts. */
  mer?(b: Bygge, v: Verkstad): void
}
/** Det som `mer` behöver: tätheten, jackans yta (vinkel, meter från nederkanten) och hur den följer benen. */
export interface Verkstad { G: Garderob; T: Tathet; jyta(a: number, v: number, ut: Vector3, extra?: number): Vector3; jackvikt: Vikt; langd: number }
export const ny = (r: number, g: number, b: number, veck = 0.5, ra = 0.42): Stil => ({ farg: [r, g, b], ra, typ: TYP.nylon, veck })
export const vav = (r: number, g: number, b: number, veck = 0.6): Stil => ({ farg: [r, g, b], ra: 0.86, typ: TYP.vav, veck })
export const stick = (r: number, g: number, b: number): Stil => ({ farg: [r, g, b], ra: 0.95, typ: TYP.stickat, veck: 0.2 })
export const lad = (r: number, g: number, b: number, ra = 0.6): Stil => ({ farg: [r, g, b], ra, typ: TYP.lader, veck: 0.4 })
export const slat = (r: number, g: number, b: number, ra = 0.5, metall = 0): Stil => ({ farg: [r, g, b], ra, typ: TYP.slat, metall })
export const REFLEX: Stil = { farg: [0.62, 0.65, 0.68], ra: 0.35, typ: TYP.reflex, veck: 0.3 }, KAFFE = slat(0.035, 0.014, 0.006, 0.08), SULA = slat(0.022, 0.022, 0.024, 0.85), SVART = slat(0.02, 0.021, 0.024, 0.5), ALU: Stil = { farg: [0.72, 0.74, 0.77], ra: 0.36, typ: TYP.metall, metall: 1 }, TRA = slat(0.42, 0.25, 0.12, 0.55), STAL: Stil = { farg: [0.6, 0.61, 0.62], ra: 0.3, typ: TYP.metall, metall: 1 }

/** Bara händer, hud som i ansiktet. */
const HUD: Stil = { farg: [0.6, 0.36, 0.26], ra: 0.55, typ: TYP.hud, veck: 0 }
const GARDEROB: Record<Roll, Garderob> = {
  skottare: { langd: 1.79, skagg: 0.6, tjock: 1, jacka: ny(0.46, 0.022, 0.02), tack: true, huva: true, detalj: slat(0.03, 0.03, 0.034, 0.6), reflex: false, byxa: ny(0.03, 0.034, 0.042, 0.7, 0.62), benreflex: true, mossa: 'mossa', mossfarg: stick(0.055, 0.075, 0.12), mossdetalj: stick(0.5, 0.48, 0.44), halsduk: stick(0.09, 0.1, 0.115), upp: -0.012, handske: lad(0.05, 0.045, 0.042), kanga: lad(0.055, 0.04, 0.03), har: [0.09, 0.055, 0.03], skyffel: true, mugg: true, ben: true },
  lastare: { langd: 1.84, skagg: 1, tjock: 1.07, jacka: { farg: [0.62, 0.72, 0.02], ra: 0.6, typ: TYP.varsel, veck: 0.7 }, nedtill: vav(0.018, 0.026, 0.055, 0.7), tack: false, huva: false, detalj: slat(0.03, 0.032, 0.04, 0.6), reflex: true, byxa: vav(0.018, 0.026, 0.055, 0.9), benreflex: true, mossa: 'oron', mossfarg: vav(0.05, 0.055, 0.04, 0.4), mossdetalj: { farg: [0.25, 0.225, 0.2], ra: 1, typ: TYP.pals }, handske: lad(0.32, 0.2, 0.08, 0.75), kanga: lad(0.13, 0.075, 0.035), har: [0.12, 0.1, 0.085], halsduk: stick(0.05, 0.056, 0.075), mugg: true, ben: true },
  cyklist: { langd: 1.77, skagg: 0.35, tjock: 0.9, jacka: ny(0.022, 0.032, 0.052, 0.55, 0.5), tack: false, huva: false, detalj: slat(0.03, 0.032, 0.036, 0.5), reflex: false, vast: { farg: [0.62, 0.74, 0.02], ra: 0.7, typ: TYP.varsel, veck: 0.6 }, byxa: vav(0.035, 0.037, 0.045, 0.6), benreflex: false, mossa: 'hjalm', mossfarg: slat(0.55, 0.57, 0.58, 0.32), mossdetalj: stick(0.03, 0.032, 0.036), halsduk: stick(0.03, 0.05, 0.075), upp: 0.0, handske: lad(0.022, 0.022, 0.025), kanga: lad(0.03, 0.028, 0.027), har: [0.16, 0.09, 0.045], mugg: true, ben: true },
  granne: { langd: 1.69, tjock: 0.9, jacka: ny(0.035, 0.1, 0.085, 0.5, 0.5), tack: true, huva: true, detalj: slat(0.03, 0.035, 0.034, 0.5), reflex: false, byxa: vav(0.03, 0.045, 0.085, 0.6), benreflex: false, mossa: 'tofs', mossfarg: stick(0.62, 0.57, 0.48), mossdetalj: stick(0.42, 0.06, 0.05), halsduk: stick(0.42, 0.06, 0.05), upp: 0.006, handske: { ...stick(0.42, 0.06, 0.05) }, kanga: lad(0.1, 0.055, 0.028), har: [0.2, 0.12, 0.06], mugg: true, ben: true },
  forare: { langd: 1.76, skagg: 0.5, tjock: 0.88, jacka: vav(0.07, 0.075, 0.085, 0.6), tack: false, huva: false, detalj: slat(0.03, 0.03, 0.034, 0.5), reflex: false, byxa: vav(0.03, 0.035, 0.05), benreflex: false, mossa: 'mossa', mossfarg: stick(0.09, 0.085, 0.08), mossdetalj: stick(0.09, 0.085, 0.08), halsduk: stick(0.2, 0.18, 0.15), upp: -0.018, handske: lad(0.04, 0.03, 0.025), kanga: lad(0.03, 0.03, 0.03), har: [0.1, 0.065, 0.04], ben: false },
  // Han som tar det lugnt framför 66 på sommaren: linneskjorta, stråhatt med mörkt band, kaffe och cigarr. Finns bara i Sommar
  njutare: { langd: 1.8, skagg: 0.25, tjock: 0.9, jacka: vav(0.44, 0.54, 0.62, 0.8), tack: false, huva: false, detalj: slat(0.03, 0.03, 0.034, 0.5), reflex: false, byxa: vav(0.36, 0.29, 0.2, 0.6), benreflex: false, mossa: 'stra', mossfarg: vav(0.68, 0.52, 0.28, 0.05), mossdetalj: vav(0.022, 0.021, 0.026, 0.1), handske: HUD, kanga: lad(0.15, 0.075, 0.032), har: [0.11, 0.075, 0.048], skjorta: true, ledig: true, cigarr: true, mugg: true, ben: true }
}
/** På sommaren: skjorta i stället för jacka, keps i stället för mössa, inga handskar och ingen halsduk. De som bara finns på vintern står inte här. */
const SOMMAR: Partial<Record<string, Partial<Garderob>>> = {
  // Samma man som på vintern, i samma röda, fast nu är det löven som ska bort
  skottare: { jacka: vav(0.33, 0.026, 0.022, 0.7), tack: false, huva: false, skjorta: true, byxa: vav(0.075, 0.072, 0.064, 0.8), mossa: 'keps', mossfarg: vav(0.045, 0.062, 0.1, 0.3), mossdetalj: vav(0.045, 0.062, 0.1, 0.3), halsduk: undefined, handske: lad(0.3, 0.19, 0.085, 0.75), tjock: 0.9, skyffel: false, mugg: false, blas: true },
  cyklist: { jacka: vav(0.2, 0.3, 0.42, 0.7), vast: undefined, byxa: vav(0.26, 0.21, 0.14, 0.6), mossdetalj: { farg: [0.16, 0.09, 0.045], ra: 0.75, typ: TYP.pals }, halsduk: undefined, handske: HUD, tjock: 0.86 },
  forare: { jacka: vav(0.3, 0.34, 0.4, 0.6), mossa: 'keps', halsduk: undefined, handske: HUD, tjock: 0.84 }
}
// Han på 64: samma varselgula överdel året runt, men utan öronlappar, halsduk och handskar. Rollen byter namn när hjullastaren kommer
SOMMAR.traktor = SOMMAR.lastare = { mossa: 'keps', mossfarg: vav(0.03, 0.045, 0.09, 0.3), mossdetalj: vav(0.03, 0.045, 0.09, 0.3), halsduk: undefined, handske: HUD, byxa: vav(0.05, 0.06, 0.085, 0.9), tjock: 1 }
/** Klär rollen om sig till sommaren? */
export const harSommar = (roll: Roll) => !!SOMMAR[roll]
/** Kroppens skala: nätet byggs för 1,78 m. */
export const skalaFor = (roll: Roll) => GARDEROB[roll].langd / 1.78
export const harSkyffel = (roll: Roll) => !!GARDEROB[roll].skyffel
export const harBlas = (roll: Roll) => !!SOMMAR[roll]?.blas

/** Hur tätt nätet är. Den glesa formen används långt bort. */
export interface Tathet { runt: number; per: number; liten: number; fin: boolean; smatt: boolean }
const TATHET: Record<Kvalitet | 'fjarran', Tathet> = { hog: { runt: 28, per: 4, liten: 8, fin: true, smatt: true }, mellan: { runt: 18, per: 3, liten: 6, fin: true, smatt: true }, lag: { runt: 12, per: 1.5, liten: 4, fin: false, smatt: true }, fjarran: { runt: 8, per: 0.8, liten: 3, fin: false, smatt: false } }

const X: P3 = [1, 0, 0], Y: P3 = [0, 1, 0], Z: P3 = [0, 0, 1]
const kryss = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** Smälter ihop röret med sina grannar: ytan knuffas utåt där de möts, så att axeln och grenen blir runda. */
export function smalt(r: Ror, grannar: readonly Ror[], k: number) {
  return (a: number, v: number, ut: Vector3, extra = 0) => {
    r.yta(a, v, ut, extra)
    let e = 0
    for (const g of grannar) { const h = klamp(0.5 + (0.5 * g.falt(ut.x, ut.y, ut.z)) / k); e += k * h * (1 - h) }
    return e > 0 ? r.yta(a, v, ut, extra + e) : ut
  }
}

/** `roll` = en av rollerna på gatan, eller egna kläder. */
export function byggManniska(roll: Roll | Garderob, kvalitet: Kvalitet | 'fjarran', sommar = false) {
  const jackvikt = jackvikten(roll !== 'forare') // föraren har inga ben, bara överkroppen syns
  const namn = typeof roll === 'string' ? roll : 'egna', G: Garderob = typeof roll !== 'string' ? roll : sommar ? { ...GARDEROB[roll], ...SOMMAR[roll] } : GARDEROB[roll], T = TATHET[kvalitet], b = new Bygge(), tj = G.tjock, fro = namn.length * 3.1 + namn.charCodeAt(0)
  const steg = (l: number, per = T.per) => max(3, Math.round((l / 0.068) * per))

  // Bålen: jackan från nederkant till krage. Skjortan är instoppad och påsar sig lite över skärpet.
  const jy0 = 0.795, jy1 = 1.5, TACK = 0.069, MIDJA = [0.157, 0.112, 0.128] // halva bredden, framåt och bakåt
  const jb = kurva(0.795, 0.196, 0.9, 0.197, 1.0, 0.19, 1.1, 0.182, 1.22, 0.19, 1.32, 0.199, 1.38, 0.193, 1.42, 0.17, 1.45, 0.128, 1.475, 0.092, 1.5, 0.08)
  const jf = kurva(0.795, 0.148, 0.9, 0.152, 1.0, 0.147, 1.1, 0.142, 1.22, 0.145, 1.32, 0.142, 1.4, 0.118, 1.45, 0.095, 1.5, 0.084)
  const jr = kurva(0.795, 0.152, 0.9, 0.158, 1.0, 0.142, 1.1, 0.132, 1.22, 0.14, 1.32, 0.143, 1.4, 0.128, 1.45, 0.1, 1.5, 0.082)
  /** Täckjackans korvar: rundade valkar mellan sömmarna, lite ojämna runt om. */
  const korv = (v: number, a: number, h: number, f: number) => { const u = v / TACK + 0.09 * varvbrus(a, 1.6, 0, 0, f), s = abs(sin(u * PI)); return h * (pow(s, 0.62) - 0.62) * (1 + 0.3 * varvbrus(a, 3.4, floorv(u) * 5.3, 0, f)) }
  /** Sömmarna är mörkare än valkarna: dit når lite ljus. */
  const tackstil = (langd: number, bort: number, f: number) => (!T.fin || !G.tack ? G.jacka : (_: Vector3, a: number, v: number): Stil => {
    const s = pow(abs(sin(((v * langd - bort) / TACK + 0.09 * varvbrus(a * TAU, 1.6, 0, 0, f)) * PI)), 0.62), k = lin(0.42, 1.06, mjuk(0.1, 0.85, s))
    return { ...G.jacka, farg: [G.jacka.farg[0] * k, G.jacka.farg[1] * k, G.jacka.farg[2] * k] }
  })
  const tygveck = (a: number, v: number, f: number, h: number) => h * (varvbrus(a, 1.8, v * 5, v * 16, f) * 0.6 + varvbrus(a, 3.4, v * -9, v * 34, f + 5) * 0.4)
  const bal = new Ror([0, jy0, 0], [0, jy1, 0], Z, X, (a, v) => {
    const y = jy0 + v, r = oval(sin(a), cos(a), jb(y) * tj, (cos(a) > 0 ? jf : jr)(y) * tj, 2.35)
    const kant = mjuk(0, 0.05, v) * mjuk(1.44, 1.36, y)
    if (G.skjorta) return lin(oval(sin(a), cos(a), MIDJA[0] - 0.004, (cos(a) > 0 ? MIDJA[1] : MIDJA[2]) - 0.004), r, mjuk(0.965, 1.05, y)) + (T.fin ? tygveck(a, v, fro, 0.0085) * mjuk(1.42, 1.3, y) * mjuk(0.975, 1.02, y) : 0)
    return r + (T.fin ? (G.tack ? korv(v, a, 0.0105, fro) * kant : tygveck(a, v, fro, 0.0075) * mjuk(1.42, 1.3, y)) : 0) - 0.008 * mjuk(0.03, 0, v)
  }, (v) => [lin(0.0, -0.012, mjuk(0.3, 0.6, v)), 0])

  // Ärmarna
  const ar = kurva(-0.07, 0.045, 0.0, 0.064, 0.07, 0.071, 0.2, 0.068, 0.29, 0.064, 0.4, 0.061, 0.5, 0.052, 0.545, 0.046)
  const armar = [1, -1].map((s) => {
    const d: P3 = [sa * s, -ca, 0], S = spegla(LED.axel, s), fran: P3 = [S[0] - d[0] * 0.075, S[1] - d[1] * 0.075, S[2]], till: P3 = [S[0] + d[0] * 0.525, S[1] + d[1] * 0.525, S[2]]
    return new Ror(fran, till, Z, kryss(d, Z), (a, w) => {
      const v = w - 0.075, e = v - OVERARM, inne = cos(a) // framsidan veckas mest i armbågen
      let r = ar(v) * lin(1, tj, 0.7) * (G.ledig ? 0.85 : 1) * (1 + 0.05 * cos(2 * a))
      if (T.fin) r += G.tack ? korv(v, a, 0.0085, fro + s) * mjuk(0.0, 0.05, v) * mjuk(0.525, 0.49, v) : tygveck(a, v, fro + s * 2, 0.005) + 0.0055 * exp(-(e * e) / 0.006) * sin(v * 190 + varvbrus(a, 1.6, 0, 0, 3) * 2.4) * (0.6 + 0.4 * inne) + 0.004 * mjuk(0.4, 0.5, v) * sin(v * 150 + varvbrus(a, 2, 0, 0, 8) * 3)
      return r
    }, (w) => [0, s * 0.075 * mjuk(0.125, 0, w)]) // ärmen börjar inne i bålen, så att axeln sluttar från halsen
  })
  const jyta = smalt(bal, armar, 0.06), langd = jy1 - jy0
  const vikterA = [armvikt(1), armvikt(-1)]
  const nedre = G.nedtill
  // Vågräta delar av bålen, med egen färg var
  const balband: [number, number, Stil][] = nedre ? [[0, 0.16, nedre], [0.16, langd, G.jacka]] : G.skjorta ? [[0.18, langd, G.jacka]] : G.vast ? [[0, 0.12, G.jacka], [0.56, langd, G.jacka]] : [[0, langd, G.jacka]] // under västen syns inget
  // Bröstet täcks av tätare rader upptill, där axlarna viker in
  for (const [v0, v1, stil] of balband) {
    const rader: number[] = [], topp = max(v0, min(v1, 0.56)), n1 = topp > v0 ? steg(topp - v0) : 0, n2 = v1 > topp ? max(4, Math.round(T.per * 2.4)) : 0
    for (let k = 0; k <= n1; k++) rader.push(lin(v0, topp, k / max(1, n1)) / langd)
    for (let k = 1; k <= n2; k++) rader.push(lin(topp, v1, k / n2) / langd)
    b.rut({ yta: (a, v, ut) => { jyta(a * TAU, v * langd, ut) }, a: T.runt + 2, v: rader, stil: stil === G.jacka ? tackstil(langd, 0, fro) : stil, vikt: jackvikt, matt: [1.05, langd], grannar: armar })
  }
  // Fållen viks in under, så att man inte ser rakt in i jackan
  if (!G.skjorta) b.rut({ yta: (a, v, ut) => { jyta(a * TAU, 0, ut, -0.045 * v); ut.y += 0.03 * v }, a: T.runt + 2, v: 1, stil: { ...(nedre ?? G.jacka), farg: [0.012, 0.012, 0.014] }, vikt: jackvikt, matt: [1, 0.05], vand: true, ao: 0.4 })
  // Kragen, stående runt halsen
  const krage = (a: number, v: number, ut: Vector3, ex = 0) => { const s = sin(a), c = cos(a), r = oval(s, c, 0.083, c > 0 ? 0.09 : 0.082, 2.2) + ex + 0.006 * sin(v * PI); return ut.set(s * r, lin(1.472, 1.545, v) + 0.012 * -c * v, c * r - 0.012 - 0.006 * v) }
  if (G.skjorta) {
    // Skjortkragen: viker sig utåt från halsen och är öppen framtill, med två snibbar
    const kant = (a: number) => lin(1.478, 1.432, mjuk(0.35, 0.97, cos(a))) - jy0, kv: Vikt = (p, i, w) => { const t = 0.35 * mjuk(1.46, 1.52, p.y); fast(B.brost, 1 - t, B.hals, t)(p, i, w) }, varvet = (a: number, v: number) => lin(0.026 + 0.034 * v, 0.974 - 0.034 * v, a) * TAU
    b.rut({ yta: (a, v, ut) => { const q = varvet(a, v); jyta(q, lin(1.524 - jy0, kant(q), v), ut, lin(-0.012, 0.013, pow(v, 0.55)) + 0.003 * sin(v * PI)) }, a: T.runt - (T.fin ? 4 : 0), v: T.fin ? 4 : 2, stil: G.jacka, vikt: kv, matt: [0.5, 0.07], oppen: true, vand: true })
    if (T.smatt) b.rut({ yta: (a, v, ut) => { jyta(varvet(a, 0), lin(1.524, 1.485, v) - jy0, ut, -0.012 - 0.004 * v) }, a: T.runt - 4, v: 1, stil: G.jacka, vikt: kv, matt: [0.5, 0.05], oppen: true, ao: 0.6 })
  } else b.rut({ yta: (a, v, ut) => { krage(a * TAU, v, ut) }, a: T.runt, v: T.fin ? 4 : 2, stil: G.jacka, vikt: (p, i, w) => { fast(B.brost, 0.55, B.hals, 0.45)(p, i, w) }, matt: [0.5, 0.07] })
  if (T.smatt && !G.skjorta) b.rut({ yta: (a, v, ut) => { krage(a * TAU, 1, ut, -0.014 * v); ut.y -= 0.03 * v * v }, a: T.runt, v: 2, stil: G.detalj, vikt: fast(B.brost, 0.55, B.hals, 0.45), matt: [0.5, 0.03], ao: 0.6 })

  armar.forEach((r, i) => {
    const y = smalt(r, [bal], 0.06), l = G.skjorta ? 0.4 : r.langd, na = max(T.smatt ? 8 : 6, T.runt - 6)
    b.rut({ yta: (a, v, ut) => { y(a * TAU, v * l, ut) }, a: na, v: steg(l), stil: tackstil(l, 0.075, fro + (i ? -1 : 1)), vikt: vikterA[i], matt: [0.42, l], grannar: [bal] })
    if (G.skjorta) { underarm(b, T, G, r, vikterA[i], i ? -1 : 1, na); return }
    // Mudden
    b.rut({ yta: (a, v, ut) => { r.yta(a * TAU, l - 0.012 + v * 0.03, ut, -0.004 - 0.008 * v) }, a: na, v: 1, stil: G.detalj, vikt: vikterA[i], matt: [0.3, 0.03], ao: 0.75 })
  })

  // Lappar som följer jackan: blixtlås, fickor, reflexer, väst
  const lapp = (yta: (a: number, v: number, ut: Vector3, ex?: number) => unknown, a0: number, a1: number, v0: number, v1: number, ut0: number, na: number, nv: number, stil: Stil, vikt: Vikt, matt: [number, number], vand = false) => {
    b.rut({ yta: (a, v, ut) => { yta(lin(a0, a1, a) * TAU, lin(v0, v1, v), ut, ut0) }, a: na, v: nv, stil, vikt, matt, oppen: abs(a1 - a0) < 0.99, vand })
  }
  const varv = T.runt + 2, dv = varv
  if (G.skjorta) {
    if (T.smatt) lapp(jyta, -0.021, 0.021, 0.19, 0.655, 0.0035, 2, T.fin ? 12 : 6, G.jacka, jackvikt, [0.035, langd]) // knappslån
    const kp = new Vector3()
    if (T.fin) for (const w of [0.235, 0.32, 0.405, 0.58]) { jyta(0, w, kp, 0.0035); const [kx, ky, kz] = [kp.x, kp.y, kp.z]; b.rut({ yta: (a, v, ut) => { const q = a * TAU, k = 0.0062 * min(1, 2.2 * (1 - v)); ut.set(kx + sin(q) * k, ky + cos(q) * k, kz + 0.0022 * min(1, v * 2.2)) }, a: 7, v: 2, stil: slat(0.5, 0.46, 0.4, 0.35), vikt: jackvikt, matt: [0.03, 0.01], vand: true }) }
  }
  if (T.smatt && !G.vast && !G.skjorta) lapp(jyta, -0.006, 0.006, 0.015, langd - 0.03, 0.0065, 1, T.fin ? steg(langd) : 8, G.detalj, jackvikt, [0.014, langd])
  if (T.fin && !G.vast && !G.reflex && !G.skjorta) for (const s of [-1, 1]) { // ficklock
    lapp(jyta, s * 0.105, s * 0.19, 0.205, 0.255, 0.004, 5, 4, G.jacka, jackvikt, [0.14, 0.05], s < 0)
    lapp(jyta, s * 0.105, s * 0.19, 0.196, 0.205, 0.005, 5, 1, G.detalj, jackvikt, [0.14, 0.01], s < 0)
  }
  if (G.reflex) {
    for (const v of [0.235, 0.4]) lapp(jyta, 0, 1, v, v + 0.05, 0.0035, dv, 2, REFLEX, jackvikt, [1.05, 0.05])
    armar.forEach((r, i) => { for (const v of [0.2, 0.42]) lapp((a, w, ut, ex) => r.yta(a, w, ut, ex), 0, 1, v, v + 0.045, 0.004, max(8, varv - 8), 2, REFLEX, vikterA[i], [0.42, 0.045]) })
  }
  if (G.vast) {
    const by = (a: number, v: number, ut: Vector3, ex = 0) => jyta(a, v, ut, ex + 0.004 * sin(v * 60 + varvbrus(a, 2, 0, 0, 4) * 3))
    lapp(by, 0, 1, 0.1, 0.665, 0.013, dv, T.fin ? 20 : 8, G.vast, jackvikt, [1.05, 0.56])
    for (const v of [0.24, 0.38]) lapp(by, 0, 1, v, v + 0.05, 0.0165, dv, 2, REFLEX, jackvikt, [1.05, 0.05])
    for (const s of [-1, 1]) lapp(by, s * 0.075, s * 0.115, 0.43, 0.63, 0.0165, 2, 6, REFLEX, jackvikt, [0.05, 0.2], s < 0)
  }

  // Benen
  if (G.ben) {
    const lr = kurva(-0.08, 0.07, 0, 0.082, 0.08, 0.09, 0.14, 0.093, 0.3, 0.079, 0.42, 0.071, 0.55, 0.069, 0.68, 0.07, 0.76, 0.074)
    const ben = [1, -1].map((s) => {
      const H = spegla(LED.hoft, s), A = spegla(LED.ankel, s), d0: P3 = [A[0] - H[0], A[1] - H[1], A[2] - H[2]], l = hypot(...d0), d: P3 = [d0[0] / l, d0[1] / l, d0[2] / l]
      const e2 = kryss(d, Z)
      return new Ror([H[0] - d[0] * 0.08, H[1] - d[1] * 0.08, H[2] - d[2] * 0.08], [H[0] + d[0] * 0.765, H[1] + d[1] * 0.765, H[2] + d[2] * 0.765], Z, e2, (a, w) => {
        const v = w - 0.08, e = v - 0.42
        let r = (lr(v) - (G.skjorta ? 0.036 * mjuk(0.17, 0.05, w) : 0)) * lin(1, tj, 0.6) * (1 + 0.04 * cos(2 * a) - 0.025 * sin(a) * s * mjuk(0.25, 0.05, v))
        if (T.fin) r += tygveck(a, v, fro + s * 7, 0.0055) + 0.0055 * exp(-(e * e) / 0.009) * sin(v * 120 + varvbrus(a, 1.6, 0, 0, 13) * 2.4) * (0.55 - 0.45 * cos(a)) + 0.0075 * mjuk(0.58, 0.72, v) * sin(v * 95 + varvbrus(a, 2, 0, 0, 18 + s) * 3)
        return r
      }, (w) => [0.012 * sin(klamp((w - 0.08) / 0.42) * PI) - 0.012 * sin(klamp((w - 0.5) / 0.34) * PI), 0])
    })
    // Under jackan syns inte mycket av byxornas bak. Till skjortan är den hel: rund i grenen och slät upp mot skärpet
    const gb = kurva(0.797, 0.02, 0.815, 0.07, 0.85, 0.122, 0.9, 0.152, 0.95, MIDJA[0], 0.986, MIDJA[0], 0.992, MIDJA[0] - 0.018), gf = kurva(0.797, 0.012, 0.815, 0.05, 0.85, 0.083, 0.9, 0.102, 0.95, MIDJA[1], 0.986, MIDJA[1], 0.992, MIDJA[1] - 0.018), gr = kurva(0.797, 0.012, 0.815, 0.056, 0.85, 0.095, 0.9, 0.12, 0.95, MIDJA[2], 0.986, MIDJA[2], 0.992, MIDJA[2] - 0.018)
    const stuss = G.skjorta ? new Ror([0, 0.797, 0], [0, 0.992, 0], Z, X, (a, v) => oval(sin(a), cos(a), gb(0.797 + v), (cos(a) > 0 ? gf : gr)(0.797 + v)) + (T.fin ? tygveck(a, v, fro + 4, 0.004) * mjuk(0.17, 0.12, v) * mjuk(0, 0.05, v) : 0)) : new Ror([0, 0.835, 0], [0, 1.01, 0], Z, X, (a, v) => oval(sin(a), cos(a), 0.15 * tj, (cos(a) > 0 ? 0.105 : 0.125) * tj) * lin(0.82, 1, mjuk(0, 0.09, v)))
    if (G.skjorta) { // skärp med spänne
      const skarp = (a: number, w: number, ut: Vector3, ex = 0) => stuss.yta(a, w, ut, ex), bv = fast(B.back, 1), lader = lad(0.05, 0.03, 0.018, 0.5), p = new Vector3()
      b.rut({ yta: (a, v, ut) => { skarp(a * TAU, lin(0.15, 0.189, v), ut, 0.0005 + 0.0045 * pow(max(0, sin(v * PI)), 0.3)) }, a: T.runt, v: T.fin ? 3 : 1, stil: lader, vikt: bv, matt: [0.9, 0.04] })
      stuss.yta(0, 0.1695, p); const sy = p.y, sz = p.z
      if (T.smatt) b.rut({ yta: (a, v, ut) => { const q = a * TAU, k = v < 0.5 ? 1 : 0.86, r = oval(sin(q), cos(q), 0.026 * k, 0.0215 * k, 6); ut.set(sin(q) * r, sy + cos(q) * r, sz + 0.0035 + 0.0055 * sin(v * PI)) }, a: 12, v: 2, stil: STAL, vikt: bv, matt: [0.1, 0.02], vand: true })
    }
    // Ihopsmält med låren, men inte uppe vid skärpet
    const ihop = smalt(stuss, ben, 0.06), slat0 = new Vector3(), bak = G.skjorta ? (a: number, v: number, ut: Vector3) => ihop(a, v, ut).lerp(stuss.yta(a, v, slat0), mjuk(0.1, 0.155, v)) : (a: number, v: number, ut: Vector3) => stuss.yta(a, v, ut)
    b.rut({ yta: (a, v, ut) => { bak(a * TAU, v * stuss.langd, ut) }, a: T.runt, v: T.fin ? (G.skjorta ? 7 : 4) : G.skjorta && T.smatt ? 4 : 2, stil: G.byxa, matt: [0.9, 0.2], ao: G.skjorta ? (_, v) => lin(0.7, 1, mjuk(0, 0.4, v)) : 0.55,
      vikt: G.skjorta ? (p, i, w) => { const k = 0.8 * mjuk(0.95, 0.8, p.y), t = mjuk(-0.07, 0.07, p.x); fast(B.back, 1 - k, B.larH, k * t, B.larH + BENSTEG, k * (1 - t))(p, i, w) } : (p, i, w) => benvikt(p.x >= 0 ? 1 : -1)(p, i, w) })
    ben.forEach((r, i) => {
      const s = i ? -1 : 1, vikt = benvikt(s, G.skjorta), y = smalt(r, [stuss, ben[1 - i]], G.skjorta ? 0.06 : 0.03), l = r.langd, na = max(8, T.runt - 4)
      const w0 = G.skjorta ? 0.06 : 0 // under skärpet
      b.rut({ yta: (a, v, ut) => { y(a * TAU, G.skjorta ? lin(w0, l, v) : v * l, ut); if (ut.x * s < 0.003) ut.x = 0.003 * s }, a: na, v: steg(l, T.per * 0.6), stil: G.byxa, vikt, matt: [0.5, l], grannar: G.skjorta ? [ben[1 - i]] : [ben[1 - i], bal] })
      b.rut({ yta: (a, v, ut) => { r.yta(a * TAU, l, ut, -0.02 * v); ut.y += 0.03 * v }, a: na, v: 1, stil: { ...G.byxa, farg: [0.01, 0.01, 0.012] }, vikt, matt: [0.5, 0.03], ao: 0.35, vand: false })
      if (G.benreflex) for (const v of nedre ? [0.6, 0.69] : [0.63]) lapp((a, w, ut, ex) => r.yta(a, w, ut, ex), 0, 1, v, v + (nedre ? 0.045 : 0.022), 0.004, na, 2, REFLEX, vikt, [0.45, 0.045])
      if (G.skjorta && !G.ledig && T.smatt) { // arbetsbyxor: knäskydd fram och en benficka på utsidan, båda med mjuka kanter
        const tyg = (h: number) => (a: number, w: number, ut: Vector3, ex = 0) => r.yta(a, w, ut, ex * h), rund = (a: number, v: number) => pow(max(0, (1 - pow(abs(a * 2 - 1), 6)) * (1 - pow(abs(v * 2 - 1), 8))), 0.4), F = G.byxa.farg, mork: Stil = { ...G.byxa, farg: [F[0] * 0.42, F[1] * 0.42, F[2] * 0.46], typ: TYP.nylon, ra: 0.7 }
        b.rut({ yta: (a, v, ut) => { tyg(1)(lin(-0.145, 0.145, a) * TAU, lin(0.385, 0.6, v), ut, (T.runt > 24 ? -0.002 : 0.0015) + 0.0085 * rund(a, v)) }, a: T.runt > 24 ? 8 : T.fin ? 6 : 4, v: T.runt > 24 ? 9 : T.fin ? 7 : 4, stil: mork, vikt, matt: [0.14, 0.21], oppen: true })
        b.rut({ yta: (a, v, ut) => { r.yta((-s * 0.265 + lin(-0.105, 0.105, a)) * TAU, lin(0.225, 0.37, v), ut, -0.002 + (0.013 + 0.004 * mjuk(0.24, 0.2, v)) * rund(a, v)) }, a: T.fin ? 7 : 3, v: T.fin ? [0, 0.06, 0.2, 0.26, 0.5, 0.75, 0.93, 1] : 3, stil: G.byxa, vikt, matt: [0.12, 0.15], oppen: true })
      }
      // Kängan: skaft, fot med tåhätta, sula och snörning
      const [ax, , az] = spegla(LED.ankel, s), fv: Vikt = (p, bi, w) => { const t = mjuk(0.075, 0.135, p.z), o = s > 0 ? 0 : BENSTEG; bi[0] = B.fot + o; w[0] = 1 - t; bi[1] = B.ta + o; w[1] = t; bi[2] = bi[3] = 0; w[2] = w[3] = 0 }
      const kb = kurva(-0.1, 1e-4, -0.092, 0.026, -0.06, 0.037, 0, 0.038, 0.06, 0.045, 0.11, 0.051, 0.16, 0.047, 0.195, 0.031, 0.208, 1e-4), kh = kurva(-0.1, 0.03, -0.092, 0.075, -0.06, 0.098, 0, 0.112, 0.045, 0.094, 0.09, 0.07, 0.15, 0.062, 0.19, 0.045, 0.208, 0.02)
      const kang = (a: number, v: number, ut: Vector3, ex = 0, y0 = 0.02, hh = 1) => {
        const z = lin(-0.1, 0.208, 0.5 - 0.5 * cos(klamp(v) * PI)), bb = kb(z) + ex, h = kh(z) * hh, r = oval(sin(a), cos(a), 1, 1, 2.9), utat = z > 0 ? 0.012 * mjuk(0, 0.15, z) * s : 0
        return ut.set(ax + utat + sin(a) * r * bb, y0 + h / 2 + cos(a) * r * (h / 2), z)
      }
      // Längs +z: för rätt sida utåt går vinkeln från +y mot +x
      const kn = max(6, T.runt - 8)
      b.rut({ yta: (a, v, ut) => { kang(a * TAU, v, ut) }, a: kn, v: T.fin ? 14 : 8, stil: (p) => (p.z > 0.13 && p.y < 0.075 && T.fin ? { ...G.kanga, farg: [G.kanga.farg[0] * 0.6, G.kanga.farg[1] * 0.6, G.kanga.farg[2] * 0.6] } : G.kanga), vikt: fv, matt: [0.3, 0.3], vand: true, ao: (a) => 0.65 + 0.35 * mjuk(-0.6, 0.4, cos(a * TAU)) })
      b.rut({ yta: (a, v, ut) => { kang(a * TAU, v, ut, 0.0045 * mjuk(0, 0.08, min(v, 1 - v)), 0, 0); ut.y = 0.014 + cos(a * TAU) * 0.014 * oval(sin(a * TAU), cos(a * TAU), 1, 1, 5) }, a: 6, v: T.fin ? 12 : 7, stil: SULA, vikt: fv, matt: [0.2, 0.3], vand: true, ao: 0.6 })
      {
        b.rut({ yta: (a, v, ut) => { const r = 0.055 + 0.003 * sin(v * 9) - 0.017 * mjuk(0.25, 0.8, v), c = cos(-a * TAU), k = sin(-a * TAU); ut.set(ax + k * r, lin(0.07, 0.235, v), az + 0.006 + c * r * 1.12) }, a: kn, v: T.smatt ? 3 : 1, stil: G.kanga, vikt: (p, bi, w) => { const t = mjuk(0.1, 0.19, p.y), o = s > 0 ? 0 : BENSTEG; bi[0] = B.fot + o; w[0] = 1 - t; bi[1] = B.smal + o; w[1] = t; bi[2] = bi[3] = 0; w[2] = w[3] = 0 }, matt: [0.35, 0.16], vand: true, ao: 0.7 })
        if (T.fin) for (let k = 0; k < 4; k++) { const z = 0.052 + k * 0.017; b.rut({ yta: (a, v, ut) => { kang((a - 0.5) * 0.24 * TAU, 0.5, ut); const z1 = z + (v - 0.5) * 0.006, yy = kh(z1) + 0.0225 - 0.012 * pow((a - 0.5) * 2, 2); ut.set(ax + 0.004 * s + (a - 0.5) * 0.046, yy, z1) }, a: 4, v: 1, stil: slat(0.3, 0.24, 0.14, 0.8), vikt: fv, matt: [0.05, 0.006], oppen: true, vand: true }) }
      }
    })
  }

  // Händerna, i handske
  const hogt = T.runt > 24
  for (const s of [1, -1]) {
    const o = s > 0 ? 0 : ARMSTEG, d: P3 = [sa * s, -ca, 0], W = spegla(LED.hand, s), n: P3 = [-ca * s, -sa, 0] // d = fingrarna, z = tummen, n = handflatan
    const H = (u: number, f: number, k: number, ut: Vector3) => ut.set(W[0] + d[0] * u + n[0] * k, W[1] + d[1] * u + n[1] * k, W[2] + f + d[2] * u)
    const vand = s < 0, stil = G.handske, hf = fast(B.hand + o, 1)
    // En handske är vid i kragen, en bar hand smalnar av in i handleden
    const hb = G.ledig ? kurva(-0.05, 0.02, -0.02, 0.0285, 0.0, 0.031, 0.03, 0.039, 0.07, 0.0445, 0.09, 0.043, 0.1, 0.033) : kurva(-0.05, 0.041, -0.02, 0.035, 0.02, 0.041, 0.07, 0.047, 0.09, 0.045, 0.1, 0.034), ht = G.ledig ? kurva(-0.05, 0.015, -0.02, 0.0215, 0.02, 0.0215, 0.07, 0.0175, 0.09, 0.015, 0.1, 0.008) : kurva(-0.05, 0.037, -0.02, 0.03, 0.02, 0.022, 0.07, 0.019, 0.09, 0.016, 0.1, 0.008)
    b.rut({ yta: (a, v, ut) => { const u = lin(-0.05, 0.1, v), q = a * TAU, r = oval(sin(q), cos(q), hb(u), ht(u), 2.6); H(u, sin(q) * r, -cos(q) * r + 0.004 * mjuk(0, 0.06, u), ut) }, a: max(8, T.liten + 5), v: T.fin ? 8 : 5, stil, vikt: hf, matt: [0.2, 0.15], vand, ao: G.ledig ? 1 : (_, v) => lin(0.65, 1, mjuk(0, 0.3, v)) })
    b.rut({ yta: (a, v, ut) => { const q = a * TAU, r = oval(sin(q), cos(q), hb(0.1), ht(0.1), 2.6) * (1 - v); H(0.1 + 0.004 * v, sin(q) * r, -cos(q) * r + 0.004, ut) }, a: max(8, T.liten + 5), v: 1, stil, vikt: hf, matt: [0.1, 0.02], vand })
    const finger = (f0: number, u0: number, l: number, r0: number) => {
      const led = u0 + l * 0.48
      b.rut({
        yta: (a, v, ut) => { const q = a * TAU, u = lin(-0.012, l, v), sl = u > l - r0 ? sqrt(max(0, 1 - pow((u - l + r0) / r0, 2))) : 1, r = r0 * sl * (1 - 0.12 * (u / l)) * (1 + 0.07 * cos((u / l) * TAU * 2)); H(u0 + u, f0 + sin(q) * r, 0.004 - cos(q) * r * 0.94, ut) },
        a: max(4, T.liten), v: hogt ? 7 : T.fin ? 5 : 4, stil, vand, matt: [0.07, l], ao: 0.92,
        vikt: (p, bi, w) => { const u = (p.x - W[0]) * d[0] + (p.y - W[1]) * d[1], t1 = mjuk(u0 - 0.014, u0 + 0.012, u), t2 = mjuk(led - 0.011, led + 0.011, u); bi[0] = B.hand + o; w[0] = 1 - t1; bi[1] = B.fing1 + o; w[1] = t1 * (1 - t2); bi[2] = B.fing2 + o; w[2] = t1 * t2; bi[3] = 0; w[3] = 0 }
      })
    }
    if (T.smatt) { finger(0.0325, 0.088, 0.071, 0.0118); finger(0.011, 0.092, 0.079, 0.0122); finger(-0.011, 0.09, 0.073, 0.0118); finger(-0.0315, 0.083, 0.058, 0.0108) } else finger(0, 0.085, 0.075, 0.036)
    // Tummen: snett framåt från handleden
    b.rut({ yta: (a, v, ut) => { const q = a * TAU, l = 0.074, u = lin(-0.018, l, v), r0 = 0.0145, r = r0 * (u > l - r0 ? sqrt(max(0, 1 - pow((u - l + r0) / r0, 2))) : 1) * lin(1.12, 0.92, v), c = 0.74, k = 0.67; H(0.03 + u * c - sin(q) * r * k, 0.03 + u * k + sin(q) * r * c, 0.01 - cos(q) * r, ut) }, a: T.liten, v: T.fin ? 6 : 4, stil, vand, matt: [0.08, 0.09], vikt: (p, bi, w) => { const t = mjuk(0.036, 0.056, p.z - W[2]); fast(B.hand + o, 1 - t, B.tumme + o, t)(p, bi, w) } })
  }

  huvud(b, G, T, fro)

  b.del('halsduk')
  if (G.halsduk) {
    // Halsduken: två varv som ligger om lott, och en ände som hänger ner på bröstet
    const upp = G.upp ?? 0, hv: Vikt = (p, i, w) => { const t = mjuk(1.47, 1.55, p.y); fast(B.brost, 0.62 * (1 - t), B.hals, 0.38 + 0.42 * t, B.huvud, 0.2 * t)(p, i, w) }
    for (const [hojd, lut, rad, tj2, f] of T.smatt ? [[1.492, 0.02, 0.092, 0.03, 1], [1.528, -0.024, 0.083, 0.027, 2]] : [[1.51, 0, 0.09, 0.036, 1]]) b.snore((v) => { const q = v * TAU + PI, c = cos(q), k = sin(q), r = rad + 0.006 * brus(v * 5, f + fro) * sin(v * PI); return [k * r, hojd + upp + lut * k + 0.016 * -c + 0.006 * brus(v * 6, f) * sin(v * PI), c * r * 1.08 - 0.012] }, (v) => tj2 * (0.86 + 0.16 * brus(v * 7, f * 3 + fro) * sin(v * PI)), hogt ? 16 : T.fin ? 11 : max(5, T.liten), hogt ? 26 : T.smatt ? 16 : 9, G.halsduk, hv, { platt: 1.32, form: (a, v) => (T.fin ? 1 + 0.13 * sin(4 * a + TAU * 2 * v + f) + 0.08 * sin(7 * a - TAU * v) + 0.1 * varvbrus(v * TAU, 4, 0, 0, f) : 1), langd: 0.6, ao: (a, v) => 0.62 + 0.38 * mjuk(-0.7, 0.3, sin(a * TAU + 0.4)) - (T.fin ? 0.16 * mjuk(0.2, -1, sin(4 * a * TAU + TAU * 2 * v + f)) : 0) })
    if (T.smatt && roll !== 'forare' && roll !== 'lastare') { // de två har en varm halsduk utan hängande ände
      const pu = new Vector3()
      b.rut({ yta: (a, v, ut) => { const w = lin(0.695, 0.36, v); jyta(0.42 + (a - 0.5) * (0.62 - 0.1 * v) + 0.03 * sin(v * 5), w, pu, 0.016 + 0.012 * cos((a - 0.5) * PI) + 0.02 * mjuk(0.25, 0, v)); ut.copy(pu) }, a: T.fin ? 6 : 3, v: T.fin ? 12 : 6, stil: G.halsduk, vikt: (p, i, w) => { const t = 0.75 * mjuk(1.42, 1.16, p.y); fast(B.brost, 1 - t, B.halsduk, t)(p, i, w) }, matt: [0.09, 0.34], oppen: true, vand: true })
      if (T.fin) for (let k = 0; k < 7; k++) b.rut({ yta: (a, v, ut) => { jyta(0.42 + (k - 3) * 0.075 + (a - 0.5) * 0.045, lin(0.362, 0.325, v), ut, 0.018) }, a: 1, v: 1, stil: G.halsduk, vikt: fast(B.brost, 0.25, B.halsduk, 0.75), matt: [0.01, 0.04], oppen: true, vand: true })
    }
  }
  b.del('huva')
  if (G.huva && T.smatt) { // Huvan ligger nerfälld: en påse mot ryggen och en rullad kant runt nacken
    const hv = fast(B.brost, 0.75, B.huva, 0.25)
    b.rut({ yta: (a, v, ut) => { const k = pow(max(0, sin(a * PI)), 0.55), w = lin(0.705, 0.47 + 0.09 * pow(abs(a * 2 - 1), 2), v); jyta(lin(0.29, 0.71, a) * TAU, w, ut, -0.004 + k * (0.042 * pow(max(0, sin(lin(0.42, 1, v) * PI)), 0.55) + 0.004 * sin(v * 17 + a * 5))) }, a: T.fin ? 12 : 6, v: T.fin ? 8 : 4, stil: G.jacka, vikt: hv, matt: [0.4, 0.22], oppen: true, vand: true })
    b.snore((v) => { const q = lin(-0.34, 0.34, v) * TAU + PI, bak = pow(sin(v * PI), 0.7); return [sin(q) * (0.088 + 0.022 * bak), 1.492 + 0.016 * bak, cos(q) * (0.085 + 0.032 * bak) - 0.012] }, (v) => 0.008 + 0.017 * pow(sin(v * PI), 0.55), max(6, T.liten), 12, G.jacka, hv, { platt: 1.5, langd: 0.55, ao: 0.85 })
  }

  if (G.skyffel) skyffel(b, T)
  if (G.cigarr) cigarr(b, T)
  b.del('mugg')
  if (G.mugg) mugg(b, T)
  if (G.blas) lovblas(b, { G, T, jyta, jackvikt, langd }, ROR.langd / (G.langd / 1.78))
  G.mer?.(b, { G, T, jyta, jackvikt, langd })
  return b
}
const floorv = (v: number) => Math.floor(v)

/** Under en uppkavlad ärm: vecket i två varv, bar underarm och handskens krage. r = ärmen, som börjar 7,5 cm ovanför axeln. */
function underarm(b: Bygge, T: Tathet, G: Garderob, r: Ror, vikt: Vikt, s: number, na: number) {
  const veck: [number, number][] = T.runt > 24 ? [[0.362, 0.001], [0.367, 0.0065], [0.382, 0.0075], [0.387, 0.0045], [0.391, 0.0095], [0.41, 0.0105], [0.416, 0.006], [0.415, -0.008]] : [[0.362, 0.001], [0.372, 0.009], [0.408, 0.0095], [0.415, -0.008]], N = veck.length - 1
  b.rut({ yta: (a, v, ut) => { const x = klamp(v) * N, i = min(N - 1, floorv(x)), q = a * TAU; r.yta(q, lin(veck[i][0], veck[i + 1][0], x - i) + 0.005 * sin(q + s), ut, lin(veck[i][1], veck[i + 1][1], x - i) + (T.fin ? 0.0016 * varvbrus(q, 5, 0, v * 4, 3) : 0)) }, a: na, v: N, stil: G.jacka, vikt, matt: [0.4, 0.05], ao: (_, v) => (v > 0.9 ? 0.4 : 1) })
  // Underarmen är tjockast strax under armbågen och plattare mot handleden
  const ur = kurva(0.37, 0.0455, 0.43, 0.047, 0.5, 0.0405, 0.55, 0.033, 0.6, 0.0285), arm = new Ror(r.fran, [r.fran[0] + r.d[0] * 0.6, r.fran[1] + r.d[1] * 0.6, r.fran[2] + r.d[2] * 0.6], r.e1, r.e2, (a, w) => oval(sin(a), cos(a), ur(w) * lin(0.98, 0.8, mjuk(0.42, 0.6, w)), ur(w) * 1.04, 2.2))
  // Närmast handen följer både armen och kragen med när handleden böjs
  const o = s > 0 ? 0 : ARMSTEG, vrist = (langs: number): Vikt => (p, i, w) => { const v = (p.x - r.fran[0]) * r.d[0] + (p.y - r.fran[1]) * r.d[1], t = mjuk(langs, 0.585, v); vikt(p, i, w); if (t <= 0) return; fast(B.under + o, 1 - t, B.hand + o, t)(p, i, w) }
  b.rut({ yta: (a, v, ut) => { arm.yta(a * TAU, lin(0.4, G.ledig ? 0.622 : 0.58, v), ut, -0.004 * mjuk(0.9, 1, v)) }, a: T.fin ? na - 6 : max(5, na - 3), v: T.fin ? 7 : 2, stil: HUD, vikt: vrist(0.53), matt: [0.27, 0.19], ao: (_, v) => lin(0.6, 1, mjuk(0, 0.22, v)) * (G.ledig ? 1 : lin(0.7, 1, mjuk(1, 0.88, v))) })
  if (T.smatt && G.handske !== HUD) { const kr: [number, number][] = [[0.58, 0.0405], [0.556, 0.0435], [0.5525, 0.042], [0.5525, 0.03]]; b.rut({ yta: (a, v, ut) => { const x = klamp(v) * 3, i = min(2, floorv(x)), q = a * TAU, k = lin(kr[i][1], kr[i + 1][1], x - i); arm.yta(q, lin(kr[i][0], kr[i + 1][0], x - i), ut, oval(sin(q), cos(q), k * 0.93, k, 2.4) - arm.radie(q, 0.57)) }, a: T.fin ? na - 6 : 7, v: 3, stil: { ...G.handske, farg: [G.handske.farg[0] * 0.5, G.handske.farg[1] * 0.5, G.handske.farg[2] * 0.5] }, vikt: vrist(0.52), matt: [0.25, 0.03], vand: true }) }
}

// Huvudet --------------------------------------------------------------------------------------------

const hB = kurva(0, 0.018, 0.01, 0.034, 0.03, 0.05, 0.055, 0.0605, 0.085, 0.067, 0.118, 0.071, 0.15, 0.0755, 0.18, 0.072, 0.21, 0.052, 0.228, 0.026, 0.235, 1e-4)
const hF = kurva(0, 0.055, 0.007, 0.0765, 0.02, 0.084, 0.032, 0.0815, 0.05, 0.085, 0.07, 0.0855, 0.09, 0.085, 0.112, 0.084, 0.135, 0.0905, 0.165, 0.0885, 0.195, 0.071, 0.22, 0.039, 0.235, 1e-4)
const hR = kurva(0, 0.02, 0.02, 0.03, 0.05, 0.06, 0.09, 0.089, 0.13, 0.102, 0.165, 0.1, 0.2, 0.077, 0.225, 0.037, 0.235, 1e-4)
const g2 = (x: number, y: number, a: number, c: number) => exp(-(x * x) / (a * a) - (y * y) / (c * c))

/** Skallens yta vid höjden y över hakan och vinkeln a från näsan. Näsa, ögonhålor, kindben, läppar och haka är mjuka knölar på en oval. */
export function skalle(a: number, y: number, ut: Vector3, extra = 0) {
  const s = sin(a), c = cos(a), r = oval(s, c, hB(y), (c > 0 ? hF : hR)(y), 2.12) + extra
  let x = s * r, z = c * r
  if (c > 0) {
    const ax = abs(x), nb = lin(0.0085, 0.0135, mjuk(0.125, 0.085, y))
    // Näsryggen växer nedåt och slutar tvärt under nästippen
    const rygg = kurvaNasa(y)
    z += rygg * exp(-pow(ax / nb, 2.2))
    z += 0.0075 * g2(ax - 0.0125, y - 0.0785, 0.0062, 0.007) //           näsvingar
    z -= 0.0125 * g2(ax - 0.031, y - 0.1135, 0.0165, 0.0125) //           ögonhålor
    z += 0.0045 * g2(ax - 0.03, y - 0.1355, 0.022, 0.0085) //             ögonbryn
    z += 0.004 * g2(ax - 0.043, y - 0.083, 0.018, 0.015) //               kindben
    x += sign(x) * 0.002 * g2(ax - 0.055, y - 0.088, 0.02, 0.018)
    z += 0.0042 * g2(ax, y - 0.0515, 0.019, 0.0055) - 0.0035 * g2(ax, y - 0.0455, 0.022, 0.0022) + 0.0045 * g2(ax, y - 0.0395, 0.0155, 0.0055) // läpparna
    z -= 0.0035 * g2(ax, y - 0.0275, 0.016, 0.006) //                     gropen under läppen
    z += 0.004 * g2(ax, y - 0.013, 0.014, 0.01) //                        hakspetsen
    // Ögonen buktar ut i sina hålor
    const e = hypot((ax - 0.0315) / 0.0135, (y - 0.1125) / 0.0078)
    if (e < 1) z += 0.0048 * sqrt(1 - e * e)
  }
  return ut.set(HAKA[0] + x, HAKA[1] + y, HAKA[2] + z)
}
const kurvaNasa = kurva(0.055, 0, 0.066, 0.001, 0.0715, 0.013, 0.078, 0.0215, 0.084, 0.0215, 0.1, 0.0145, 0.118, 0.007, 0.13, 0.003, 0.145, 0)

function huvud(b: Bygge, G: Garderob, T: Tathet, fro: number) {
  const pa = fast(B.huvud, 1), hud: Stil = G.hud ?? { farg: [0.6, 0.36, 0.26], ra: 0.52, typ: TYP.hud, veck: G.skagg ?? 0 }, har: Stil = { farg: G.har, ra: 0.72, typ: TYP.pals, fack: G.hud ? 8 : 0 }
  // Tätast i ansiktet, glest under mössan
  const hogt = T.runt > 24, n = T.fin ? (hogt ? 42 : 28) : T.smatt ? 18 : 9, k = T.fin ? 0.78 : 0.55
  const vink = (a: number) => { const u = a * 2 - 1; return PI * (k * pow(abs(u), 1.9) * sign(u) + (1 - k) * u) }
  const rader = T.fin ? (hogt ? [0, 0.006, 0.013, 0.02, 0.0265, 0.032, 0.0365, 0.04, 0.0435, 0.0465, 0.05, 0.054, 0.059, 0.064, 0.068, 0.0715, 0.075, 0.0785, 0.083, 0.088, 0.0935, 0.099, 0.104, 0.108, 0.112, 0.116, 0.1205, 0.126, 0.132, 0.138, 0.146, 0.158, 0.172] : [0, 0.012, 0.024, 0.034, 0.041, 0.0465, 0.053, 0.062, 0.0675, 0.0725, 0.078, 0.086, 0.096, 0.105, 0.1125, 0.12, 0.129, 0.138, 0.15, 0.172]) : T.smatt ? [0, 0.02, 0.04, 0.052, 0.068, 0.078, 0.092, 0.112, 0.135, 0.172] : [0, 0.03, 0.075, 0.115, 0.17] // resten täcks alltid av mössan
  const harkant = (p: Vector3) => { const y = p.y - HAKA[1], z = p.z - HAKA[2]; return z < 0.012 + 0.012 * brus(p.y * 60, 4) - 0.05 * mjuk(0.1, 0.05, y) && y > 0.045 }
  b.rut({ yta: (a, v, ut) => { skalle(vink(a), v * 0.235, ut) }, a: n, v: rader.map((r) => r / 0.235), stil: (p) => (harkant(p) ? har : hud), vikt: pa, matt: [0.5, 0.235] })
  b.rut({ yta: (a, v, ut) => { const q = a * TAU; const r = G.ledig ? lin(0.053, 0.043, mjuk(0.45, 1, v)) : 0.054; ut.set(sin(q) * r, lin(1.47, G.ledig ? 1.632 : 1.585, v), cos(q) * (r + 0.001) - 0.022 + 0.012 * v) }, a: max(8, T.liten + 4), v: G.ledig ? 4 : 2, stil: G.skjorta ? { ...hud, veck: 0 } : hud, vikt: fast(B.hals, 0.6, B.huvud, 0.4), matt: [0.35, 0.1], ao: G.skjorta ? 0.75 : 0.5 }) // i en öppen krage syns halsgropen: ingen skäggstubb där
  if (G.ledig && T.smatt) for (const s of [1, -1]) { // öronen: insidan med sin grop ut till kanten, runt den och in bakom
    const ox = HAKA[0] + s * (hB(0.1) - 0.0015), oy = HAKA[1] + 0.098, oz = HAKA[2] - 0.012, djup = kurva(0, -0.001, 0.2, -0.0005, 0.33, 0.004, 0.43, 0.0055, 0.5, 0.003, 0.58, -0.004, 0.75, -0.011, 1, -0.016)
    b.rut({ yta: (a, v, ut) => {
      const q = a * TAU, c = cos(q), k = sin(q), R = v < 0.5 ? v * 2 : lin(1, 0.55, v * 2 - 1), bred = 0.0175 * lin(0.72, 1.08, mjuk(-1, 0.3, k)) * R, f = c * bred, u = k * 0.031 * R, d = djup(v) + 0.42 * max(0, -f) - 0.35 * max(0, f)
      ut.set(ox + s * d, oy + u + 0.12 * f, oz + f - 0.16 * u)
    }, a: T.fin ? 16 : 9, v: T.fin ? [0, 0.2, 0.33, 0.43, 0.5, 0.58, 0.75, 1] : [0, 0.33, 0.5, 1], stil: { ...hud, farg: [0.6, 0.33, 0.24], veck: 0 }, vikt: pa, matt: [0.1, 0.06], vand: s < 0, ao: (_, v) => lin(0.62, 1, mjuk(0.1, 0.42, v)) })
  }
  b.del('mossa')
  mossan(b, G, T, fro)
}

/** Ett skal utanpå skallen från en nederkant som beror på vinkeln. */
export const skal = (kant: (a: number) => number, ut0: number, topp: number, bula: (a: number, t: number) => number) => (a: number, v: number, ut: Vector3) => {
  const q = a * TAU, y0 = kant(q), t = 1 - pow(1 - v, 1.6), y = lin(y0, 0.2349, t), over = topp * mjuk(0.35, 1, t)
  const ex = (ut0 + bula(q, t)) * sqrt(klamp((1 - v) * 7)) // går ihop i en punkt högst upp
  skalle(q, y, ut, ex)
  ut.y += over + ut0 * mjuk(0.7, 1, t)
  if (cos(q) > 0) { const z0 = HAKA[2] + cos(q) * (oval(sin(q), cos(q), hB(y), hF(y), 2.12) + ex); ut.z = z0 } // näsa och bryn syns inte genom mössan
}
/** Skallens omkrets utan ansiktets former, meter från mitten. */
export const skallrund = (q: number, y: number) => oval(sin(q), cos(q), hB(y), (cos(q) > 0 ? hF : hR)(y), 2.12)

function mossan(b: Bygge, G: Garderob, T: Tathet, fro: number) {
  const pa = fast(B.huvud, 1), varv = T.runt, hogt = T.runt > 24
  const mosskant = (a: number) => lin(0.078, 0.1465, mjuk(-0.25, 0.8, cos(a))) + 0.006 * mjuk(-0.6, -1, cos(a))
  if (G.mossa === 'mossa' || G.mossa === 'tofs') {
    const lost = G.mossa === 'tofs' ? 0.016 : 0.006
    b.rut({ yta: skal(mosskant, 0.0075, lost, (a, t) => (0.006 * sin(t * PI) + 0.0024 * varvbrus(a, 2, 0, t * 5, fro)) * +T.smatt), a: varv, v: T.fin ? 10 : 5, stil: G.mossfarg, vikt: pa, matt: [0.56, 0.19] })
    // Uppviket: en tjock kant med tydlig ribba
    const uv = (v: number) => (v < 0.12 ? lin(-0.0095, 0.0065, v / 0.12) : v > 0.88 ? lin(0.0065, 0, (v - 0.88) / 0.12) : 0.0065)
    b.rut({ yta: (a, v, ut) => { const q = a * TAU, y = mosskant(q) - 0.002 + 0.048 * v; skalle(q, y, ut, 0.0095 + uv(v)); if (cos(q) > 0) ut.z = HAKA[2] + cos(q) * (oval(sin(q), cos(q), hB(y), hF(y), 2.12) + 0.0095 + uv(v)) }, a: varv, v: T.fin ? [0, 0.12, 0.5, 0.88, 1] : [0, 0.12, 0.88, 1], stil: G.mossdetalj === G.mossfarg ? G.mossfarg : G.mossa === 'tofs' ? G.mossfarg : G.mossfarg, vikt: pa, matt: [0.6, 0.05] })
    b.del('tofs')
    if (G.mossa === 'tofs' && T.smatt) b.rut({ yta: (a, v, ut) => { const q = a * TAU, l = v * PI, r = 0.034 * (1 + 0.14 * varvbrus(q, 5, 0, v * 9, 3)); ut.set(HAKA[0] + sin(q) * sin(l) * r, HAKA[1] + 0.235 + 0.05 - cos(l) * r, HAKA[2] - 0.004 + cos(q) * sin(l) * r) }, a: T.liten + 5, v: T.fin ? 8 : 5, stil: { ...G.mossdetalj, typ: TYP.pals }, vikt: pa, matt: [0.2, 0.1] })
  } else if (G.mossa === 'keps') {
    // Kepsen: en slät kulle och en välvd skärm över pannan
    b.rut({ yta: skal((a) => lin(0.112, 0.15, mjuk(-0.5, 0.6, cos(a))), 0.006, 0.004, (_, t) => 0.004 * sin(t * PI)), a: varv, v: T.fin ? 9 : 5, stil: G.mossfarg, vikt: pa, matt: [0.56, 0.14] })
    const rand = new Vector3()
    for (const under of [0, 1]) b.rut({ yta: (a, v, ut) => { const q = (a - 0.5) * 2.1, s = sin(q * 1.35); skalle(q, 0.152, rand, 0.0045); ut.set(HAKA[0] + rand.x - HAKA[0], rand.y, HAKA[2] + cos(q) * (oval(sin(q), cos(q), hB(0.152), hF(0.152), 2.12) + 0.0045)); ut.z += v * 0.068 * pow(max(0, cos(q * 1.36)), 0.6); ut.y += -v * 0.012 - 0.011 * s * s * v - under * 0.0025 }, a: T.fin ? 14 : 8, v: T.fin ? 4 : 2, stil: G.mossdetalj, vikt: pa, matt: [0.2, 0.07], oppen: true, vand: !!under, ao: under ? 0.6 : 1 })
  } else if (G.mossa === 'oron') {
    // Öronlappsmössa: tygkulle, päls runt pannan och lappar ner över öronen
    const kant = (a: number) => (cos(a) > 0 ? 0.148 : 0.1)
    b.rut({ yta: skal(kant, 0.009, -0.002, (_, t) => 0.012 * pow(sin(pow(t, 1.35) * PI), 0.8)), a: varv, v: T.fin ? 10 : 6, stil: G.mossfarg, vikt: pa, matt: [0.56, 0.16] })
    const lugg = (a: number, ut: Vector3, v: number, h0: number, h1: number, tjock: number) => { const y = lin(h0, h1, v), r = tjock * pow(max(0, sin(v * PI)), 0.5) * (1 + 0.16 * brus2(a * 5, v * 6, 7)); const b0 = 0.001 + 0.5 * r; skalle(a, y, ut, b0 + r); if (cos(a) > 0) ut.z = HAKA[2] + cos(a) * (oval(sin(a), cos(a), hB(y), hF(y), 2.12) + b0 + r) }
    b.rut({ yta: (a, v, ut) => { lugg((a - 0.5) * 0.44 * TAU, ut, v, 0.14, 0.2, 0.0185) }, a: varv - 6, v: T.fin ? 7 : 4, stil: G.mossdetalj, vikt: pa, matt: [0.3, 0.06], oppen: true })
    for (const s of [1, -1]) b.rut({ yta: (a, v, ut) => { lugg(s * lin(0.2, 0.36, a) * TAU - s * 0.03 * TAU * (1 - v), ut, v, 0.018 + 0.05 * pow(abs(a * 2 - 1), 3), 0.165, 0.0145 * pow(max(0, sin(a * PI)), 0.35)) }, a: T.fin ? 9 : 5, v: T.fin ? 9 : 5, stil: G.mossdetalj, vikt: pa, matt: [0.1, 0.13], oppen: true, vand: s < 0 })
    b.rut({ yta: (a, v, ut) => { lugg(lin(0.34, 0.66, a) * TAU, ut, v, 0.06, 0.13, 0.011) }, a: T.fin ? 10 : 5, v: T.fin ? 6 : 3, stil: G.mossdetalj, vikt: pa, matt: [0.2, 0.07], oppen: true })
  } else if (G.mossa === 'stra') {
    // Stråhatt med mörkt band: kullen har ett veck uppe längs mitten och två fingernyp framtill, brättet går ner lite fram och upp bak
    const satt = (q: number) => lin(0.127, 0.1535, mjuk(-1, 1, cos(q))), H = 0.104, kr = kurva(0, 1, 0.45, 0.955, 0.62, 0.9, 0.72, 0.8, 0.8, 0.62, 1, 1e-3), kh = kurva(0, 0, 0.45, 0.72, 0.62, 0.94, 0.72, 1, 0.8, 1, 1, 0.985)
    const kulle = (a: number, v: number, ut: Vector3, ex = 0) => {
      const q = a * TAU, s = sin(q), c = cos(q), h = kh(v), nyp = 0.0155 * exp(-pow((abs(atan2v(s, c)) - 0.62) / 0.3, 2)) * mjuk(0.3, 0.8, h), r = (skallrund(q, 0.15) + 0.0045) * kr(v) - nyp * mjuk(1, 0.7, v) + ex, x = s * r, z = c * r
      return ut.set(HAKA[0] + x, HAKA[1] + satt(q) + H * h - 0.019 * exp(-pow(x / 0.02, 2)) * mjuk(0.7, 0.86, v) * mjuk(0.1, 0.045, abs(z)), HAKA[2] + z)
    }
    const F = G.mossfarg.farg, flata = (_: Vector3, a: number, v: number): Stil => { const k = 0.93 + (T.fin ? 0.13 * varvbrus(a * TAU, 7, 0, v * 23, 5) : 0); return { ...G.mossfarg, farg: [F[0] * k, F[1] * k, F[2] * k] } }
    b.rut({ yta: (a, v, ut) => { kulle(a, v, ut) }, a: varv + (T.fin ? 6 : 0), v: T.fin ? [0, 0.24, 0.45, 0.56, 0.62, 0.67, 0.72, 0.76, 0.8, 0.86, 0.93, 1] : T.smatt ? [0, 0.45, 0.67, 0.8, 1] : [0, 0.62, 1], stil: flata, vikt: pa, matt: [0.58, 0.2] })
    b.rut({ yta: (a, v, ut) => { kulle(a, lin(-0.005, 0.2, v), ut, 0.0026) }, a: varv + (T.fin ? 6 : 0), v: T.fin ? 3 : 1, stil: G.mossdetalj, vikt: pa, matt: [0.58, 0.036] })
    // Brättet ut på ovansidan, runt kanten och in igen under
    b.rut({ yta: (a, v, ut) => { const q = a * TAU, s = sin(q), c = cos(q), u = 1 - abs(v * 2 - 1), t = u * u * (3 - 2 * u), r = skallrund(q, 0.15) + 0.002 + lin(0.058, 0.064, abs(c)) * u; ut.set(HAKA[0] + s * r, HAKA[1] + satt(q) + (v < 0.5 ? 0.0028 : 0) * mjuk(1, 0.94, u) + t * (c > 0 ? lin(0.004, -0.015, mjuk(0, 1, c)) : lin(0.004, 0.02, mjuk(0, -1, c))), HAKA[2] + c * r) }, a: varv + (T.fin ? 6 : 0), v: T.fin ? [0, 0.17, 0.33, 0.45, 0.5, 0.55, 0.67, 0.83, 1] : [0, 0.5, 1], stil: flata, vikt: pa, matt: [0.8, 0.13], vand: true, ao: (_, v) => (v > 0.5 ? 0.62 : lin(0.8, 1, mjuk(0, 0.12, v))) })
  } else {
    // Cykelhjälm över en tunn mössa
    b.rut({ yta: skal((a) => mosskant(a) - 0.004, 0.005, 0, () => 0), a: varv, v: T.fin ? 8 : 5, stil: G.mossdetalj, vikt: pa, matt: [0.56, 0.19] })
    // Skalet: en ellipsoid med längsgående åsar och hål emellan
    const hk = (a: number) => lin(-0.06, 0.1, mjuk(-0.4, 0.95, cos(a))), hal = (X: number, z: number, e: number) => mjuk(0.35, 0.75, cos(X * PI * 3.2 + PI)) * mjuk(-0.1, 0.35, sin(z * 38 - 0.4 + abs(X) * 2)) * mjuk(0.32, 0.5, e) * mjuk(0.85, 0.65, abs(X))
    const hjalm = (a: number, v: number, ut: Vector3) => {
      const q = a * TAU, e = lin(hk(q), PI / 2, v), ce = cos(e), x = sin(q) * ce, z = cos(q) * ce, d = 1 - (T.fin ? 0.1 * hal(x, z * 0.12, e) : 0) + 0.02 * cos(x * PI * 3.2) * mjuk(0.2, 0.6, e) + 0.05 * mjuk(0.35, 0, v) * mjuk(0, 0.08, v)
      return ut.set(HAKA[0] + x * 0.096 * d, HAKA[1] + 0.155 + sin(e) * 0.104 * d, HAKA[2] - 0.012 + z * (z > 0 ? 0.124 : 0.132) * d)
    }
    b.rut({ yta: hjalm, a: hogt ? varv * 2 : T.fin ? 34 : varv, v: hogt ? 16 : T.fin ? 10 : 5, stil: (_, a, v) => { const q = a * TAU, e = lin(hk(q), PI / 2, v); const h = T.fin ? mjuk(0.25, 0.8, hal(sin(q) * cos(e), cos(q) * cos(e) * 0.12, e)) : 0, f = G.mossfarg.farg; return h > 0 ? { ...G.mossfarg, farg: [lin(f[0], 0.01, h), lin(f[1], 0.01, h), lin(f[2], 0.011, h)] } : G.mossfarg }, vikt: pa, matt: [0.6, 0.15] })
    const inre = new Vector3()
    b.rut({ yta: (a, v, ut) => { hjalm(a, 0, ut); skalle(a * TAU, 0.15 + 0.1 * hk(a * TAU), inre, 0.006); ut.lerp(inre, v) }, a: varv, v: 1, stil: SVART, vikt: pa, matt: [0.6, 0.02], vand: true, ao: 0.5 })
    if (T.smatt) for (const s of [1, -1]) b.snore((v) => { const u = new Vector3(); skalle(s * lin(1.35, 0.5, v), lin(0.15, 0.002, v), u, 0.0065); return [u.x, u.y, u.z] }, () => 0.006, 4, 6, SVART, pa, { platt: 0.35, upp: Z })
    if (T.smatt) b.snore((v) => [0, HAKA[1] + 0.175 + 0.012 * sin(v * PI), HAKA[2] - 0.128 - 0.008 * v], () => 0.016, 6, 2, { farg: [0.6, 0.02, 0.015], ra: 0.3, typ: TYP.reflex }, pa, { lock: true, upp: Z, platt: 0.8 })
  }
}

// Redskapen ------------------------------------------------------------------------------------------

function skyffel(b: Bygge, T: Tathet) {
  const v1 = fast(B.skyffel, 1), l = SKYFFEL.langd, a = T.liten + 1, lu = SKYFFEL.lutning, cl = cos(lu), sl = sin(lu)
  b.snore((v) => [0, 0, lin(0.035, l - 0.12, v)], (v) => (v > 0.93 ? 0.019 : 0.0155), a, 3, TRA, v1, { langd: 1.1, upp: Y })
  // D-handtaget: tvärpinne och bygel
  b.snore((v) => [lin(-0.062, 0.062, v), 0, 0], () => 0.0145, a, 4, SVART, v1, { lock: true, langd: 0.12, upp: Y })
  for (const s of [1, -1]) b.snore((v) => [s * lin(0.06, 0.006, pow(v, 1.4)), 0, lin(0, 0.085, v)], () => 0.0105, T.fin ? 6 : 4, 5, SVART, v1, { langd: 0.1, upp: Y })
  // Bladet: aluminium, skålat, med stålkant längst fram. Skaftet går in bakom bladet.
  const [bx, by, bz] = SKYFFEL.blad, BR = 0.24, LG = 0.39
  const blad = (u: number, v: number, ut: Vector3, under: number) => { const x = (u * 2 - 1) * BR * lin(0.94, 1, v), w = (v - 0.42) * LG, kant = pow(abs(u * 2 - 1), 6), y = 0.05 * kant * lin(1, 0.25, v) + 0.075 * pow(1 - v, 5) + 0.012 * pow(u * 2 - 1, 2) - under; return ut.set(bx + x, by + y * cl + w * sl, bz + w * cl - y * sl) }
  const na = T.fin ? 14 : 8, nv = T.fin ? 8 : 4, u0 = (a: number) => 0.5 + 0.5 * sign(a - 0.5) * pow(abs(a * 2 - 1), 0.6)
  b.rut({ yta: (a, v, ut) => { blad(u0(a), 1 - v, ut, 0) }, a: na, v: nv, stil: ALU, vikt: v1, matt: [0.48, 0.39], oppen: true, vand: false })
  b.rut({ yta: (a, v, ut) => { blad(u0(a), 1 - v, ut, 0.004) }, a: na, v: nv, stil: ALU, vikt: v1, matt: [0.48, 0.39], oppen: true, vand: true, ao: 0.8 })
  b.rut({ yta: (a, v, ut) => { blad(u0(a), lin(1.02, 0.955, v), ut, -0.0035) }, a: na, v: 1, stil: STAL, vikt: v1, matt: [0.48, 0.02], oppen: true })
  if (T.fin) for (const x of [-0.09, 0, 0.09]) b.rut({ yta: (a, v, ut) => { blad(0.5 + x / (2 * BR) + (a - 0.5) * 0.03, lin(0.9, 0.12, v), ut, -0.005 * sin(a * PI)) }, a: 3, v: 6, stil: ALU, vikt: v1, matt: [0.02, 0.3], oppen: true })
  b.snore((v) => [0, lin(-0.002, by + 0.0 + 0.012, v), lin(l - 0.14, bz - 0.02, v)], (v) => lin(0.021, 0.013, v), a, 2, ALU, v1, { platt: 0.7, upp: Y })
  // Snön på bladet: en ojämn klump som regin aldrig ser, skalas fram när skyffeln går in i snön
  b.rut({ yta: (a, v, ut) => { const q = a * TAU, r = 1 + 0.16 * varvbrus(q, 4, 0, v * 5, 2) + 0.1 * varvbrus(q, 9, 0, v * 11, 5), l1 = sin(v * PI * 0.5), h = cos(v * PI * 0.5), x = sin(q) * l1 * 0.2 * r, w = cos(q) * l1 * 0.165 * r, y = 0.01 + h * 0.125 * r; ut.set(bx + x, by + y * cl + w * sl, bz + w * cl - y * sl) }, a: T.fin ? 14 : 8, v: T.fin ? 7 : 4, stil: { farg: [0.83, 0.87, 0.93], ra: 0.9, typ: TYP.sno }, vikt: fast(B.last, 1), matt: [1, 0.2], vand: true })
}

/** Cigarren: täckblad, en enkel ring, ett smalt glödande band och en bit aska. */
function cigarr(b: Bygge, T: Tathet) {
  const v = fast(B.skyffel, 1), { mun, glod, radie: r } = CIGARR, a = T.liten + 2, blad = lad(0.12, 0.054, 0.025, 0.55), aska = slat(0.42, 0.41, 0.4, 0.95), ask = glod - 0.013
  const bit = (z0: number, z1: number, rad: (t: number) => number, n: number | number[], stil: Stil) => b.rut({ yta: (q, t, ut) => { const k = q * TAU, R = rad(t); ut.set(sin(k) * R, cos(k) * R, lin(z0, z1, t)) }, a, v: n, stil, vikt: v, matt: [TAU * r, z1 - z0], vand: true })
  bit(-mun, ask, (t) => r * (t < 0.001 ? 1e-3 : 0.42 + 0.58 * sqrt(1 - pow(1 - min(1, t / 0.13), 2))), T.smatt ? [0, 0.004, 0.025, 0.06, 0.13, 0.55, 1] : [0, 0.1, 1], blad)
  bit(ask, glod, (t) => (t > 0.999 ? 1e-3 : r * lin(0.99, 0.86, t * t)), T.smatt ? 5 : 2, aska)
  if (!T.smatt) return
  bit(-0.022, -0.012, () => r * 1.05, 1, slat(0.3, 0.05, 0.03, 0.4))
  bit(ask - 0.0022, ask + 0.0012, () => r * 1.035, 1, { farg: [1, 0.2, 0.03], ra: 0.9, typ: TYP.varsel })
}

function mugg(b: Bygge, T: Tathet) {
  const v = fast(B.mugg, 1), { radie: r, hojd: h } = MUGG, n = T.liten + 6, stal: Stil = { ...STAL, ra: 0.42 }
  const varv = (rad: (v: number) => number, y: (v: number) => number, vs: number[], stil: Stil, ao = 1) => b.rut({ yta: (a, w, ut) => { const q = a * TAU; ut.set(sin(q) * rad(w), y(w), cos(q) * rad(w)) }, a: n, v: vs, stil, vikt: v, matt: [0.23, h], ao })
  const m = slat(0.72, 0.7, 0.66, 0.3) // vit emalj: en mörk mugg försvinner mot handskar och jacka
  varv(kurva(0, 0, 0.12, r * 0.84, 0.2, r * 0.88, 1, r), kurva(0, -h / 2, 0.12, -h / 2, 1, h / 2 - 0.014), [0, 0.12, 0.2, 0.6, 1], m)
  varv(() => r * 1.015, (w) => h / 2 - 0.014 + 0.014 * w, [0, 1], stal)
  varv((w) => lin(r * 1.015, r * 0.9, w), () => h / 2, [0, 1], stal)
  varv(() => r * 0.9, (w) => h / 2 - 0.02 * w, [0, 1], { ...stal, farg: [0.3, 0.3, 0.31] }, 0.6)
  varv((w) => r * 0.9 * (1 - w), () => h / 2 - 0.016, [0, 1], KAFFE)
}

/** Aluminiumstege, 5 m: två balkar och en pinne var 28:e centimeter. Längs +y, trappan mot -z. */
export const STEGE = { langd: 5, bredd: 0.4, steg: 0.28 }
export function byggStege(kvalitet: Kvalitet) {
  const b = new Bygge(), v = fast(0, 1), a = kvalitet === 'lag' ? 4 : 8, { langd: l, bredd: w, steg } = STEGE
  for (const s of [1, -1]) {
    const lada = (x: number, z: number) => { const p = [[-1, 1], [1, 1], [1, -1], [-1, -1]]; for (let k = 0; k < 4; k++) { const [x0, z0] = p[k], [x1, z1] = p[(k + 1) % 4]; b.rut({ yta: (a, t, ut) => { ut.set(s * w * 0.5 + lin(x0, x1, a) * x, t * l, lin(z0, z1, a) * z) }, a: 1, v: 1, stil: ALU, vikt: v, matt: [0.06, l], oppen: true }) } }
    lada(0.0125, 0.034)
    b.snore((t) => [s * w * 0.5, lin(-0.012, 0.05, t), 0], () => 0.024, 6, 2, SVART, v, { lock: true, upp: Z })
    b.snore((t) => [s * w * 0.5, lin(l - 0.03, l + 0.012, t), 0], () => 0.022, 6, 2, SVART, v, { lock: true, upp: Z })
  }
  for (let y = steg; y < l - 0.1; y += steg) b.snore((t) => [lin(-w / 2, w / 2, t), y, 0], () => 0.0145, a, 1, ALU, v, { langd: w })
  return b.geometri()
}

/** Ett skottat fält på ett tak: från X0 till X1 längs huset, och från Z0 ner till Z1 längs lutningen. Meter på takytan. */
export type Falt = readonly [number, number, number, number]
/** Pannorna där snön är bortskottad, med en ojämn snökant runt om. Ett ben per fält, så att de kan växa ett i taget. */
export function byggTakfalt(kvalitet: Kvalitet, falt: readonly Falt[], panna: Farg) {
  const b = new Bygge(), fin = kvalitet !== 'lag', SNO: Stil = { farg: [0.8, 0.85, 0.92], ra: 0.92, typ: TYP.sno }
  // Snön på taket buktar, och ligger högst 9 cm (hög) eller 7 cm (annars) över regins plan. Fälten ligger strax ovanför, och vallen runt om döljer skarven
  const upp = kvalitet === 'hog' ? 0.123 : 0.1
  falt.forEach(([x0, x1, z0, z1], k) => {
    const v1 = fast(k, 1), kant = (z: number, s: number) => 0.09 * brus(z * 2.3 + s * 7, k) + 0.035 * brus(z * 7, k + s * 3)
    // Betongpannor: vågor i sidled, trappsteg neråt. Lite snö ligger kvar i rännorna
    b.rut({
      yta: (a, v, ut) => { const z = lin(z0, z1, v), x = lin(x0 + kant(z, 1), x1 + kant(z, 2), a); ut.set(x, upp + 0.017 * cos((x / 0.3) * TAU) - 0.018 * (((z / 0.34) % 1) + 1) % 1, z) },
      a: fin ? Math.round((x1 - x0) / (kvalitet === 'hog' ? 0.05 : 0.075)) : 7, v: Math.round((z1 - z0) / (kvalitet === 'hog' ? 0.085 : fin ? 0.17 : 0.34)),
      stil: (p) => { const r = mjuk(0.16, 0.55, brus2(p.x * 3.1, p.z * 2.3, k + 3) + 0.22 * cos((p.x / 0.3) * TAU + PI) + 0.14 * brus2(p.x * 13, p.z * 11, k)), m = 0.9 + 0.16 * brus2(Math.floor(p.x / 0.3) * 3.7, Math.floor(p.z / 0.34) * 5.1, k); return { farg: [lin(panna[0] * m, 0.74, r), lin(panna[1] * m, 0.8, r), lin(panna[2] * m, 0.88, r)], ra: lin(0.5, 0.92, r), typ: TYP.slat } },
      vikt: v1, matt: [x1 - x0, z1 - z0], oppen: true, vand: true
    })
    // Kanten: upptill och längs sidorna, som en låg vall
    const om = (v: number): [number, number] => { const l = z1 - z0, h = x1 - x0, s = v * (2 * l + h); if (s < l) { const z = z1 - s; return [x0 + kant(z, 1), z] } if (s < l + h) { const u = (s - l) / h; return [lin(x0 + kant(z0, 1), x1 + kant(z0, 2), u), z0 - 0.06 * sin(u * PI)] } const z = z0 + s - l - h; return [x1 + kant(z, 2), z] }
    b.snore((v) => { const [x, z] = om(v); return [x, upp - 0.04, z] }, (v) => 0.095 + 0.03 * brus(v * 31, k) + 0.02 * brus(v * 90, k + 1), fin ? 7 : 5, kvalitet === 'hog' ? 36 : fin ? 24 : 14, SNO, v1, { platt: 0.95, upp: Y, lock: true, langd: 7 })
    // Den som inte når takfoten slutar i en hög
    if (z1 < 0) b.snore((v) => [lin(x0 - 0.12, x1 + 0.12, v), upp - 0.03 + 0.03 * sin(v * PI), z1 + 0.1 * sin(v * PI) + kant(v * 3, 3)], (v) => (0.13 + 0.05 * brus(v * 9, k + 5)) * pow(max(0.02, sin(v * PI)), 0.35), fin ? 8 : 5, fin ? 12 : 6, SNO, v1, { platt: 0.9, upp: Y, lock: true, langd: 1.2 })
  })
  return b.geometri()
}
export type { Rut }
