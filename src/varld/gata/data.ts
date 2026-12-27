/** Hela gatans mått: husen, tomterna och det gemensamma. Skapat ur fotona av verktyg/gata_data.py. Världskoordinater i meter om inget annat sägs. */
import ra from '../../../data/gata.json'
import karta from '../../../data/karta.json'
import type { Plats } from '../grannar/plan'
import { hojd } from './hojd'

export type P2 = [number, number]
export type Hex = string

/**
 * En öppning i husramen (se hus/matt.ts). `mitt` räknas längs väggen: X för fram, bak, kupa och utbygg-fram, Z för gavlar och sidor.
 * utbygg-syd är alltid väggen vid X = 0 och gavel-garage gaveln vid X = 0, även på spegelvända hus.
 */
export interface OppningA {
  vagg: 'fram' | 'utbygg-fram' | 'utbygg-gata' | 'utbygg-syd' | 'utbygg-nord' | 'gavel-garage' | 'gavel-fri' | 'bak' | 'kupa' | 'garage-fram' | 'garage-sida' | 'bakutbygg' | (string & {})
  slag: 'fonster' | 'dorr' | 'altandorr' | 'port' | 'glasparti'
  mitt: number; y: number; b: number; h: number
  luft?: number
  /** [kolumner, rader] per luft. */
  sprojs?: P2
  form?: 'rund' | 'halv' | 'sol'
  foder?: Hex; foderbredd?: number; karm?: Hex; farg?: Hex; bleck?: Hex; smyg?: Hex
  /** Väggens läge när det är avläst: ['X' eller 'Z', värde]. */
  plan?: ['X' | 'Z', number]
  gissat?: 1
}
/** Samma sak på hus av typ B och C: punkten mitt under öppningen på väggen, och väggens normal utåt. */
export interface OppningB extends Omit<OppningA, 'mitt' | 'plan'> { p: P2; n: P2 }

export interface Farger { fasad: Hex; foder: Hex; vindskiva: Hex; sockel?: Hex; dorr?: Hex; port?: Hex; stupror?: Hex; stolpe?: Hex; bleck?: Hex }
export interface Tak {
  farg: Hex
  takfonster?: { sida: 'gata' | 'bak'; X: number; Z: number; antal?: number }[]
  skorsten?: { X?: number; Z?: number; x?: number; z?: number; slag: string; farg?: string; antal?: number; over_nock?: number }[]
  solceller?: { sida?: 'gata' | 'bak' | 'garage' | 'frontespis' | 'kupa'; X0?: number; X1?: number; Z0?: number; Z1?: number; poly?: P2[] }[]
}
export interface HusA {
  nr: number; typ: 'A'; niva: number; farger: Farger; tak: Tak; plats: Plats
  /** Byggt för sig (64, 66 och 68). */
  egen?: true
  garage?: { slag: 'garage' | 'carport' | 'inget'; X0?: number; Z0?: number; Z1?: number; tak?: string }
  /** Takkupan på baksidan. */
  kupa?: { X0: number; X1: number }
  bakut?: { X0: number; X1: number; djup: number; tak: 'sadel' | 'pulpet' | 'platt'; farg?: string }
  tillbyggt?: { poly: P2[]; slag: 'uterum' | 'altantak' | 'pergola' | 'förråd'; tak: string; hojd: number }[]
  oppningar?: OppningA[]
  /** Stolpar under frontespisen: [X, Z, färg eller ord]. */
  entre?: { stolpar?: [number, number, string][] }
}
export interface Takdel { poly: P2[]; nock: [P2, P2]; nockhojd: number; takfot: number; slag: 'sadel' | 'pulpet' | 'platt'; anvandning: 'bostad' | 'garage' | 'carport' | 'uterum' | 'entré'; valmad?: true }
export interface HusB { nr: number; typ: 'B' | 'C'; niva: number; farger: Farger; tak: Tak; delar: Takdel[]; oppningar?: OppningB[]; entre?: { p?: P2; stolpar?: [number, number, string][] }; port?: [P2, P2] }

export type Yta = 'asfalt' | 'marksten' | 'sten' | 'grus' | 'tra' | 'rabatt' | 'gras'
export interface Ytbit { poly: P2[]; slag: Yta; farg?: Hex; fram?: 1 }
export interface Hack { linje: P2[]; hojd: number; bredd?: number; vintergron?: boolean; art?: string }
export interface Trad { x: number; z: number; kronradie: number; hojd: number; slag?: string }
export interface Buske { x: number; z: number; radie: number; hojd: number; farg?: string; art?: string }
export interface Tomt {
  nr: number
  /** Ritas i ordning: senare ytor ligger ovanpå. `fram` = noggrannare avläst ur filmen. */
  ytor: Ytbit[]
  hackar: Hack[]
  staket: { linje: P2[]; hojd: number; slag: string; farg?: Hex }[]
  murar: { linje: P2[]; hojd: number; bredd?: number; slag: string }[]
  trad: Trad[]
  buskar: Buske[]
  bodar: { poly: P2[]; tak: string; hojd: number; farg?: Hex; nock?: [P2, P2]; nockhojd?: number; takfarg?: Hex }[]
  stenar: [number, number, number][]
  brevlada?: P2
}
export interface Gemensamt {
  lyktstolpar: P2[]; trad: Trad[]; hackar: Hack[]; ytor: Ytbit[]; lagningar: P2[][]
  /** Rallarringens räta kant mot tomterna (data/matning/gatukant.json, läses genom ../gatukant.ts). sidor = öns tre sidor, mitt = rättade punkter på mittlinjen: vägens id, punktens nummer. */
  gatan: { ute: P2[]; o: P2[]; sidor: [P2, P2][]; armering: number; mitt: Record<string, Record<string, P2>> }
}

const tomt = (t: Partial<Tomt>): Tomt => ({ nr: 0, ytor: [], hackar: [], staket: [], murar: [], trad: [], buskar: [], bodar: [], stenar: [], ...t })
export const HUSA = ra.husA as unknown as HusA[]
export const HUSB = ra.husB as unknown as HusB[]
export const TOMTER = (ra.tomter as unknown as Partial<Tomt>[]).map(tomt)
export const GEMENSAMT = ra.gemensamt as unknown as Gemensamt
export interface Kartvag { id: number; slag: string; namn?: string; tunnel?: boolean; yta?: string; linje: number[][] }
/** Kartans vägar, med Rallarringens mittlinje lagd mitt emellan de räta kanterna. */
export const KARTVAGAR: Kartvag[] = (karta.vagar as Kartvag[]).map((v) => { const m = GEMENSAMT.gatan.mitt[v.id]; return m ? { ...v, linje: v.linje.map((p, i) => m[i] ?? p) } : v })
/** Dammen bakom nr 64, i samma läge i två drönarfoton. */
export const DAMM: P2[] = [[-85.4, 8.25], [-85.6, 7.15], [-86.0, 6.12], [-86.6, 5.18], [-87.4, 4.35], [-88.4, 3.65], [-89.5, 3.17], [-90.7, 2.92], [-91.9, 2.95], [-93.1, 3.25], [-94.03, 3.9], [-94.67, 4.9], [-95.03, 6.1], [-95.07, 7.5], [-94.72, 8.8], [-93.97, 10.0], [-93.0, 10.77], [-91.8, 11.13], [-90.55, 11.23], [-89.25, 11.07], [-88.07, 10.85], [-87.03, 10.55], [-86.2, 10.0], [-85.6, 9.2]]

/** Punkt i ett typ A-hus ram till världen. */
export const iVarlden = (p: Plats, X: number, Z: number): P2 => [p.o[0] + X * p.s * p.ex[0] + Z * p.ez[0], p.o[1] + X * p.s * p.ex[1] + Z * p.ez[1]]

/** Det som redan är byggt i full detalj runt nr 66: tomterna 64, 66 och 68 och gatan utanför. Husramen för nr 66: X -25..38, Z -14..22 (NARA i mark/former.ts). */
export const EGNA = new Set([64, 66, 68])

/** Gatan delas i rutor om 50 m, så att det som är utom synhåll slipper ritas. */
export const RUTA = 50
export const ruta = (x: number, z: number) => `${Math.floor(x / RUTA)},${Math.floor(z / RUTA)}`
export { hojd }
