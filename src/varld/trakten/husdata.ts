/**
 * Husen runt om som ren data utan three: tabellen data/trakten-hus.json (gjord av verktyg/trakten_hus.mjs) och måtten som både
 * ritningen (hus.ts) och spelets hinder (hinder.ts) läser. Inga y i datan utom höjder över husets golv: marken ges av hojd().
 */
import data from '../../../data/trakten-hus.json'
import type { Pt } from './hinder'

/** Husets egen ram: punkt = o + X·ex + Z·ez, med ez mot framsidan (sidan z1). */
export interface Husram { o: Pt; ex: Pt; ez: Pt }
export type Sida = 'x0' | 'x1' | 'z0' | 'z1'
/** [x0, x1, z0, z1] i husets ram. */
export type Ruta = [number, number, number, number]
export interface Kropp {
  /** Väggarna. Taket går `ut` = [vid långsidan, vid gaveln] utanför. */
  r: Ruta
  fot: number; nock: number
  slag: 'sadel' | 'pulpet' | 'platt'; langs: 'x' | 'z'
  ut: [number, number]
  /** Pulpettakets höga sida. */
  hog?: Sida
  /** Öppen del av kroppen (carport): sidan och djupet in därifrån. */
  oppen?: [Sida, number]
  /** Egen färg på höga husens kroppar, och sidorna med inglasade balkonger. */
  fasad?: string; glas?: Sida[]
  takfarg?: string
}
export interface Trakthus {
  id: number | string
  typ: string
  ram: Husram
  delar: Kropp[]
  vaningar: number
  fasad: string; tak: string
  /** Trapphusens färg på det vita lamellhuset. */
  accent?: string
  uterum?: { sida: Sida; tak: string }
  sol?: { sida: Sida; rader: number }
}

type Rad = Omit<Trakthus, 'ram'> & { ram: number[] }
export const TRAKTHUS: Trakthus[] = (data.hus as unknown as Rad[]).map((h) => {
  const [x, z, ax, az] = h.ram
  return { ...h, ram: { o: [x, z], ex: [az, -ax], ez: [ax, az] } }
})

export const tillVarlden = (r: Husram, X: number, Z: number): Pt => [r.o[0] + X * r.ex[0] + Z * r.ez[0], r.o[1] + X * r.ex[1] + Z * r.ez[1]]
export const hornen = (r: Husram, [x0, x1, z0, z1]: Ruta): Pt[] => [tillVarlden(r, x0, z0), tillVarlden(r, x1, z0), tillVarlden(r, x1, z1), tillVarlden(r, x0, z1)]

/** Uterummet ligger dikt an mot en sida av den första kroppen, en bit från ena hörnet. */
export function uterumRuta(h: Trakthus): Ruta | null {
  if (!h.uterum) return null
  const [x0, x1, z0, z1] = h.delar[0].r, s = h.uterum.sida, x = s[0] === 'x', a = x ? z0 : x0, b = x ? z1 : x1
  const bredd = Math.min(4.2, b - a - 0.6), djup = x ? 2.6 : 3.1, c = a + 0.4 + bredd / 2
  const k = h.delar[0].r[['x0', 'x1', 'z0', 'z1'].indexOf(s)], ut = s[1] === '1' ? djup : -djup
  const [m0, m1] = [Math.min(k, k + ut), Math.max(k, k + ut)]
  return x ? [m0, m1, c - bredd / 2, c + bredd / 2] : [c - bredd / 2, c + bredd / 2, m0, m1]
}

/** Väggarna man inte kan köra igenom: kropparna (inte takkanten) och uterummen. */
export function husvaggar(): Pt[][] {
  return TRAKTHUS.flatMap((h) => {
    const u = uterumRuta(h)
    return [...h.delar.map((d) => hornen(h.ram, d.r)), ...(u ? [hornen(h.ram, u)] : [])]
  })
}
