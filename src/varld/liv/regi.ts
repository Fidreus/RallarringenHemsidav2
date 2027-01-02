/**
 * Regin: vilka som finns på gatan, var de är och vad de vill. Ren räkning utan three, så att en timme går att prova i node (verktyg/livprov.mjs).
 * Var och en har ett manus: en generator som säger "gå dit", "vänta så länge" och "gör så här". Manuset körs bara när något är klart, inte varje bild.
 * Reaktionerna (en bil kommer, Vegas dyker upp, kameran är för nära) byter manus, och sedan börjar den om med sitt eget.
 */
import { hojd } from '../gata/hojd'
import { motKanten } from '../gatukant'
import { slump } from '../slump'
import { munstycke, type Blas } from './blas'
import { nyKlippning, type Klippning } from './klippning/matt'
import { Klippregi } from './klippning/regi'
import { Kaffestund } from './kaffestund'
import { snodjup } from '../../spel/gokart/bild/snodjup'
import type { Kvalitet, Lage } from '../typer'
import { Hang, harLykta, HOPPAR, nisskala } from './nissar/hang'
import { Bil, MATT, pose, VINGAR, type Ben, type Hinder, type Matt, type Zon } from './trafik'
import type { Kattfonster } from './djur/fonster'
import type { Nyarsregi } from './nyar'
import type { Hallning, Rorelse } from './typer'
import { fonsterplatser, HANGHOJD, husram, husut, infart, klamp, Kurva, langd, lastarvagar, mjuk, mot, plogvarvet, skapaFalt, SLINGA, slingan, Sokare, ur12, ur66, UTE12, varvet, vinkel, type Falt, type Ficka, type Fonsterplats, type Fraga, type Hall, type Lada, type Vana } from './vagar'

type Slump = () => number
/** Vänta så många sekunder, tills man är framme, eller tills något är sant. */
export type Steg = number | 'framme' | (() => boolean)
export type Manus = Generator<Steg, void, void>
/** sx och sz: åt vilket håll den ser, om någon talar om det. */
export interface Kamera { x: number; y: number; z: number; sx?: number; sz?: number }
interface Punkt { x: number; z: number }
/** En resa med ett stopp på en uppfart: vägen dit, vägen därifrån, och kurvorna in och ut. */
interface Resa { in_: Ben[]; ut: Ben[]; ivag: ReturnType<typeof infart> }

const TVA = Math.PI * 2, UTE66 = 1.647 // uppfarten vid 66 och 64 pekar åt det hållet
const val = <T>(r: Slump, l: readonly T[]): T => l[Math.min(l.length - 1, Math.floor(r() * l.length))]
const mellan = (r: Slump, a: number, b: number) => a + (b - a) * r()

export interface Kropp { r: number; vana: Vana; acc: number; sno: number; ogon: number }
const KROPP = {
  katt: { r: 0.17, vana: { r: 0.3, gata: 1 }, acc: 2.6, sno: 4.6, ogon: 0.28 },
  hemkatt: { r: 0.17, vana: { r: 0.3, gata: 4 }, acc: 2.6, sno: 4.6, ogon: 0.26 },
  vaktkatt: { r: 0.18, vana: { r: 0.32, gata: 2.2 }, acc: 3.4, sno: 4.4, ogon: 0.32 },
  nisse: { r: 0.19, vana: { r: 0.3, gata: 3 }, acc: 4, sno: 5, ogon: 0.55 },
  barn: { r: 0.2, vana: { r: 0.3, gata: 3 }, acc: 2.4, sno: 3.6, ogon: 0.95 },
  folk: { r: 0.28, vana: { r: 0.38, gata: 2 }, acc: 3, sno: 3.4, ogon: 1.6 }
} satisfies Record<string, Kropp>

/** En som lever: läge, riktning, vart den är på väg och hur den håller sig. */
export class Varelse {
  x = 0; z = 0; yaw = 0
  /** Höjden i världen när den är på ett tak eller en stege. null = på marken. */
  y: number | null = null
  syns = false
  readonly ror: Rorelse = { fart: 0, svang: 0, hallning: 'sta', blick: [0, 0] }
  /** Hållningen när den går, och när den är stilla. */
  gang: Hallning = 'ga'
  stilla: Hallning = 'sta'
  /** Högsta farten på väg till målet. */
  vill = 1
  framme = true
  /** Kom inte fram till det senaste målet. */
  missade = false
  manus: Manus | null = null
  steg: Steg = 0
  /** Vad den gör, för provet och för kameran. */
  gor = ''
  /** Hur viktigt manuset är: ett viktigare får avbryta. */
  vikt = 0
  vag: Float32Array | null = null
  i = 0
  fraga: Fraga | null = null
  slutyaw: number | null = null
  /** Dit den tittar, i världen. */
  mal: { x: number; y: number; z: number } | null = null
  readonly malPunkt = { x: 0, y: 0, z: 0 }
  vantar = false // står still för en bil
  snurr = 0
  /** Rörelsen på taket, stegen och ner från hytten, där ingen sökare behövs. Säger till när den är klar. */
  fard: (() => boolean) | null = null
  rakt = false // går utan att bry sig om hinder: stegen och taket
  segt = 0
  kvarForra = 1e9
  omtag = 0
  /** Sekunder på väg, den längsta vägen dit som sökaren har gett, det minsta som varit kvar och hur länge sedan det minskade. */
  restid = 0; resa = 0; minst = 1e9; tappat = 0
  skuld = 0 // tid som inte är räknad än när den är långt bort
  omkring = 0 // när den får bli rädd nästa gång
  hoger = 0
  klamd = 0 // sekunder mellan en bil och en vägg
  vantVid = 0 // efter att ha gömt sig för kameran en gång vänjer den sig
  /** Bara nissar: hoppet upp i fönstret. Medan det pågår rör sig inget annat. */
  hang: Hang | null = null
  // Bara på nyår: fönstret som katten sitter i, busen nissen är med i, och hur länge den har stannat upp för att titta på himlen, och vart
  inne: Kattfonster | null = null
  bus: object | null = null
  paus = 0; pausat = 0
  readonly upp = { x: 0, y: 0, z: 0 }
  constructor(readonly namn: string, readonly k: Kropp, readonly slump: Slump) {}
  stall(x: number, z: number, yaw: number) { this.x = x; this.z = z; this.yaw = yaw; this.y = null; this.vag = null; this.framme = true; this.ror.fart = this.ror.svang = 0; this.vantar = false; this.rakt = false; this.fard = null; if (this.fraga) this.fraga.avbruten = true; this.fraga = null; this.hang?.nolla() }
  avst(o: { x: number; z: number }) { return langd(o.x - this.x, o.z - this.z) }
}

export interface Lag { medlemmar: Varelse[]; hus: number }
export interface Gomma { x: number; z: number; r: number; bx: number; bz: number }
/** Det av regin som nyåret (nyar.ts) bygger vidare på. */
export interface Inre {
  notera(vad: string, v?: Varelse | null): void
  hus(nr: number, X: number, Z: number, r?: number): Punkt
  parkering(x: number, z: number): boolean
  far(v: Varelse, p: Punkt): boolean
  nyfiken(v: Varelse): { x: number; y: number; z: number } | null
  /** Tar över trafiken: bara de här manusen gäller. */
  trafik(m: Manus[], nasta: number): void
  lastaren(): Manus; besokarna(): Manus
  nissen(l: Lag, k: number): Manus; askadare(v: Varelse): Manus; skottaren(): Manus
  /** Rör sig ett steg framåt, för den som saktar in. */
  fram(v: Varelse, dt: number): void
  vrid(v: Varelse, dt: number, takt: number): void
  blick(v: Varelse, dt: number): void
  readonly gommor: readonly Gomma[]
  readonly upptagna: Map<Varelse, Punkt>
}
export type { Punkt }

/** Sju: stegen står mot takfoten bredvid fönstret. */
export const STEGE7 = { X: 8.75, fot: 1.45, lut: 0.25, takfot: 0.77, y0: 2.5 }
/** Så många sekunder efter skottningen är fältet på taket vitt igen. */
export const SNOAT = 150
const LUT7 = (38.2 * Math.PI) / 180, TAK = Math.tan(LUT7), NIVA7 = -0.25, SNO7 = 0.1

/** Fälten han skottar på taket: [X0, X1, Z0, Z1] i husets ram, och var han står: [X, Z, fältet eller -1, hur långt ner det är skottat efteråt]. */
export const TAK7 = {
  lut: LUT7,
  falt: [[8.75, 9.7, -3, 0.72], [7.65, 8.65, -2.8, 0.72], [6.6, 7.5, -2.2, 0.1], [6.05, 7, -4.1, -2.5], [3.7, 4.7, -4.15, -2.7], [1.5, 2.5, -4.1, -2.65], [0.2, 1.1, -3.9, -2.2]] as [number, number, number, number][],
  turer: [[[8.8, -1.2, -1, 0], [9.2, -3.4, 0, 0.6], [8.1, -3.2, 1, 0.6], [7, -2.6, 2, 0.6], [7, -1, 2, 1], [8.1, -1.6, 1, 1], [9.25, -0.6, 0, 1]], [[8.6, -1.4, -1, 0], [8.4, -4.4, -1, 0], [6.5, -4.5, 3, 1], [4.2, -4.55, 4, 1], [2, -4.5, 5, 1], [0.65, -4.3, 6, 1]]] as [number, number, number, number][][]
}
/** Snöns höjd på takets framsida på 7, Z meter ut mot gatan. */
export const takhojd7 = (Z: number) => NIVA7 + STEGE7.y0 + TAK * (STEGE7.takfot - Z) + SNO7
/** Den minsta av två, med en rundad övergång där de är nästan lika. */
const rundmin = (a: number, b: number, k: number) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - (h * h * k) / 4 }
/** Frontespisens nock och takfoten på baksidan av 7, i husets ram (gata/husA/form.ts). */
const NOCK7 = 3.16, BAK7 = -11.16
/** Två fall som möts i en nock med nockpannor på. */
const nocken = (a: number, b: number) => rundmin(a, b, 0.5) + 0.065 * Math.max(0, 1 - (a - b) * (a - b)) ** 2
/** Takets översida på 7 utan snö, i världens höjd: båda fallen och frontespisen. Nockarna och ränndalen är lite rundade, så att han inte hackar till när han går över dem. */
export const takyta7 = (X: number, Z: number) => {
  const huvud = nocken(STEGE7.takfot - Z, Z - BAK7)
  return NIVA7 + STEGE7.y0 + TAK * (Z < -5 ? huvud : -rundmin(-huvud, -nocken(X + STEGE7.takfot, 2 * NOCK7 + STEGE7.takfot - X), 0.4)) // bakom huvudnocken finns ingen frontespis
}
/** Takets yta under en sko, i världens höjd: fallen möts skarpt, och på nockarna ligger pannorna som en rund rygg. takyta7 är vägen hans kropp tar över samma tak. */
export const fotyta7 = (X: number, Z: number) => {
  const kam = (a: number, b: number) => { const d = Math.abs(a - b) / 2; return TAK * Math.min(a, b) + (0.07 + TAK * d - 5.5 * d * d) * mjuk((0.19 - d) / 0.09) }, huvud = kam(STEGE7.takfot - Z, Z - BAK7)
  return NIVA7 + STEGE7.y0 + (Z < -5 ? huvud : Math.max(huvud, kam(X + STEGE7.takfot, 2 * NOCK7 + STEGE7.takfot - X)))
}
/** Hur han blåser från den punkten: 0 = går bara, 1 = snett nerför, 2 = åt båda sidor. */
type Takvag = readonly (readonly [X: number, Z: number, blas: 0 | 1 | 2])[]
/** Hans väg över taket med lövblåsen. Röret är i höger hand, så taket ska falla åt höger: framsidan åt +X, över nocken vid gaveln, baksidan åt -X, och ett varv till lite längre ner. Sist ut på frontespisen. */
const TAKVAG: Record<'varvet' | 'ner', Takvag> = {
  varvet: [
    [9.2, -0.7, 0], [7.4, -2.1, 0], [7.1, -2.9, 1], [9.3, -3, 1], [9.7, -5.2, 1], [9.4, -6.2, 1], [4.9, -6.3, 1], [3.4, -7.1, 1], [1.9, -6.3, 1], [0.5, -6.2, 1], [0.2, -5.2, 1], [0.6, -4.6, 1],
    [9.2, -4.6, 1], [9.7, -5.4, 1], [9.5, -8.5, 1], [0.6, -8.5, 1], [0.2, -7, 1], [0.4, -4.7, 1], [2.4, -4.1, 0], [NOCK7, -3.5, 2], [NOCK7, 2.2, 0]],
  ner: [[NOCK7, -3.3, 0], [4.3, -4, 0], [6.3, -3.8, 0], [6.9, -1.4, 0]]
}
/** Dit han ställer sig längst ner på framsidan och blåser ut över takfoten. */
const TAKFOTEN = [[6.9, -1.4], [8.1, -1.1], [9.5, -1.2]] as const
/** Så håller han röret: mitten av svepet i radianer åt vänster, hur långt det går åt varje håll, och varv i sekunden. Längs taket pekar det snett ner för fallet, på frontespisens nock åt båda sidor. Smalt mellan häckarna. */
const SVEP = { mark: [0, 0.55, 0.9], smal: [0.2, 0.32, 0.9], tak: [-0.5, 0.5, 0.9], nock: [0, 0.9, 0.5], takfot: [0, 0.45, 0.9], still: [0, 0.1, 0.6] } as const satisfies Record<string, readonly [number, number, number]>
/** Så många nissar. Fler än 13 ryms inte i flockens buffert (FLEST i nissar/skelett.ts): de skulle springa omkring utan att ritas. */
export const NISSAR: Record<Kvalitet, number> = { lag: 8, mellan: 12, hog: 13 }

export class Regi {
  readonly lage: Lage
  readonly falt: Falt
  readonly sokare: Sokare
  readonly sigge = new Varelse('sigge', KROPP.katt, slump(14))
  readonly katt12 = new Varelse('katt12', KROPP.hemkatt, slump(141))
  readonly vegas = new Varelse('vegas', KROPP.vaktkatt, slump(66))
  readonly skottare = new Varelse('skottare', KROPP.folk, slump(7))
  /** Barnet på 12 som klipper gräset på sommaren, och klipparen. */
  readonly klippare = new Varelse('klippare', KROPP.barn, slump(12))
  readonly klippning: Klippning = nyKlippning()
  readonly klippregi: Klippregi | null
  /** Han som ibland tar sitt kaffe framför 66 på sommaren. */
  readonly njutare = new Varelse('njutare', KROPP.folk, slump(66))
  readonly kaffe: Kaffestund | null
  /** Han på 64 som kör hjullastaren. */
  readonly forare = new Varelse('förare', KROPP.folk, slump(64))
  readonly cyklist = new Varelse('cyklist', KROPP.folk, slump(62))
  readonly nissar: Varelse[] = []
  readonly lag: Lag[] = []
  /** Alla som går på marken. */
  readonly alla: Varelse[]
  readonly v70 = new Bil('v70', MATT.v70)
  readonly lastare = new Bil('lastare', MATT.lastare)
  readonly ladcykel = new Bil('ladcykel', MATT.ladcykel)
  readonly besok: Bil[]
  readonly bilar: Bil[]
  /** Får besöksbil nummer i komma nu? En granne kan inte köra förbi medan bilen syns på uppfarten. */
  farKora: (i: number) => boolean = () => true
  /** Hur långt ner varje fält på taket på 7 är skottat, och när det skedde. */
  readonly takfalt = TAK7.falt.map(() => ({ u: 0, nar: -1e3 }))
  /** Luften ur lövblåsen på 7, i världen. Bara när det inte är snö: annars är styrkan 0. */
  readonly blas: Blas = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, styrka: 0 }
  readonly #svep = { vill: SVEP.mark as readonly [number, number, number], mitt: 0, ut: 0, takt: 0.9, fas: 0, gas: 0, varvar: 0, undan: 0 }
  readonly #prov7: Blas = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, styrka: 0 }
  /** Hur långt på varvet han har kommit. Den som måste kliva undan för en bil tar om samma rad, inte allt. */
  #blasrad = 0
  readonly #pataket = { lutning: 0, kant: 0, fall: STEGE7.y0, gir: 0 }
  /** Lastaren jobbar på uppfarten på 64, eller är på väg in till kanten. */
  get lastarenVid64() { return this.#jobbar && !!this.lastare.ben?.zon }
  /** Vem som sitter i sätet just nu. */
  readonly sitter = { lastare: false, ladcykel: false }
  readonly kamera: Kamera = { x: 0, y: 1000, z: 0 }
  tid = 0
  lopp = false
  /** Nyår: katterna är inne, nissarna busar och nästan ingen kör. null = det vanliga livet. */
  readonly nyar: Nyarsregi | null
  /** Åker kameran stadigt genom området? Hur länge, hur fort och åt vilket håll. */
  readonly aker = { t: 0, v: 0, x: 0, z: 0 }
  #nastaAkt = 0
  #siggeAkt = 0
  #sa = slump(77)
  /** Följer kameran en nisse? Då är den inte rädd för den. */
  foljs: string | null = null
  /** Händelser, räknade för provet. */
  readonly rakning: Record<string, number> = {}
  #bild = 0
  #manus: { m: Manus; steg: Steg }[] = [] // trafiken
  #zoner: { b: Bil; z: Zon }[] = []
  #hinder: Hinder[] = Array.from({ length: 80 }, () => ({ x: 0, z: 0, r: 0, lat: 0, vem: null }))
  #antal = 0
  #lador = new Map<Bil, number>() // stillastående bilar som sökaren går runt
  #fonster = new Map<number, Fonsterplats[]>()
  #upptagna = new Map<Varelse, Punkt>()
  #gommor: Gomma[] = []
  #varv: Record<Hall, Kurva>
  // Utflykter till 64, och alla: minst varannan går dit
  #vegasUt = 0
  #vegasAlla = 0
  #sedanRundan = 0
  #nasta = 0
  #ut = { x: 0, z: 0 }
  #sg = slump(2024)
  #nisse = 0
  #nisseTid = 0
  #halsade = 40
  /** Måtten på besöksbilarna som finns. */
  #sorter: Matt[]
  #fikaplats: Punkt = { x: 0, z: 0 } // där föraren kliver i och ur
  /** Ställen som ingen väg leder till, lärda under gång. */
  #onabart: Punkt[] = []
  /** Platserna på 62 och 64: mitt, halva längden och halva bredden med marginal. */
  #stallen: [number, number, number, number][] = []
  /** Har fått plats på gatan men inte börjat rulla än. */
  #bokade = new Set<Bil>()
  // Var på slingan Sigges runda är, åt vilket håll och hur många stopp som är kvar. En bil i vägen får inte börja om den
  #rundan = { u: 0.86, at: 1, kvar: 4 }
  #dt = 0
  /** Lastarens varv i filen, och dess vägar vid 64. */
  #plogvag: Kurva | null = null
  #vid64: ReturnType<typeof lastarvagar> | null = null
  /** Från att lastaren kommer tills den har ställt sig: då får ingen annan ge sig ut, för den backar och svänger över hela gatan. */
  #jobbar = false

  constructor(lage: Lage, kvalitet: Kvalitet, matt: Partial<Record<'v70' | 'lastare' | 'ladcykel', Matt>> & { besok?: Matt[] } = {}, falt = skapaFalt(lage), nyar: ((r: Regi, i: Inre) => Nyarsregi) | null = null, /** Vintervyn har inga. */ nissar = true) {
    this.lage = lage; this.falt = falt; this.sokare = new Sokare(falt); this.sokare.forbered(0.3, 0.32, 0.38)
    this.v70.sattMatt(matt.v70 ?? MATT.v70); this.lastare.sattMatt(matt.lastare ?? MATT.lastare); this.lastare.plogen(lage === 'jul'); this.ladcykel.sattMatt(matt.ladcykel ?? MATT.ladcykel)
    this.#sorter = matt.besok?.length ? matt.besok : [MATT.besok]
    this.besok = [new Bil('besok1', this.#sorter[0]), new Bil('besok2', this.#sorter[1 % this.#sorter.length])]
    this.besok[1].sort = 1 % this.#sorter.length
    this.bilar = [this.v70, this.lastare, this.ladcykel, ...this.besok]
    const jul = lage === 'jul', antal = jul && nissar ? NISSAR[kvalitet] : 0
    for (let i = 0; i < antal; i++) { const v = new Varelse(`nisse${i}`, KROPP.nisse, slump(900 + i * 17)); v.hang = v.ror.fonster = new Hang(nisskala(i), harLykta(i)); this.nissar.push(v) }
    this.skottare.ror.takt = 2
    this.alla = [this.sigge, this.katt12, this.vegas, this.forare, this.cyklist, this.skottare, ...this.nissar, this.klippare, this.njutare]
    this.#varv = { medurs: varvet('medurs', 'norr', 'soder'), moturs: varvet('moturs', 'soder', 'norr') }
    // Bara fönster som går att nå från gatan: en trädgård med stängd grind får vara ifred
    const p0 = slingpunkt(0.3)
    for (const f of fonsterplatser(falt)) if (this.sokare.nar(p0.x, p0.z, f.x, f.z, KROPP.nisse.vana.r) || this.sokare.utvag(f.x, f.z, p0.x, p0.z, KROPP.nisse.vana.r, KROPP.nisse.r + 0.06)) (this.#fonster.get(f.nr) ?? this.#fonster.set(f.nr, []).get(f.nr)!).push(f)
    // Att gömma sig bakom: stammar, granar, snögubbar, stora stenar och häckar
    for (const s of falt.stolpar) if (s.slag !== 'bil' && s.slag !== 'lykta' && s.r > 0.17 && s.r < 3) this.#gommor.push({ x: s.x, z: s.z, r: s.r, bx: s.x, bz: s.z })
    for (const w of falt.vaggar) if (w.slag === 'hack') this.#gommor.push({ x: w.a[0], z: w.a[1], bx: w.b[0], bz: w.b[1], r: w.tjock ?? 0.4 })
    const [vx, vz] = this.#ficka62.v70, [cx, cz] = this.#ficka62.cykel, S = Math.sin(this.#in62), C = Math.cos(this.#in62), [tx, tz] = ur66(22.8, 8.67), mitt = (b: Bil, x: number, z: number): [number, number, number, number] => [x + S * b.bakaxel, z + C * b.bakaxel, b.matt.langd / 2 + 0.6, b.matt.bredd / 2 + 0.6]
    this.#stallen = [mitt(this.v70, vx, vz), mitt(this.ladcykel, cx, cz), [tx, tz, 2.2, 4.4]] // lastaren står längs gatan
    this.ladcykel.moturs = true
    this.klippregi = lage === 'dag' ? new Klippregi(this, this.klippare, this.klippning, { notera: (vad) => this.#notera(vad), omigen: (v) => (v === this.katt12 ? this.satt(v, this.#katt12(false), 0) : this.#omigen(v)) }) : null
    this.kaffe = lage === 'dag' ? new Kaffestund(this.njutare, { notera: (vad) => this.#notera(vad), hus: (X, Z, r) => this.#hus(66, X, Z, r), ga: (v, x, z, fart, yaw) => this.ga(v, x, z, fart, 'ga', yaw) }) : null
    this.nyar = nyar && nyar(this, {
      notera: (vad, v) => this.#notera(vad, v), hus: (nr, X, Z, r) => this.#hus(nr, X, Z, r), parkering: (x, z) => this.#parkering(x, z), far: (v, p) => this.#far(v, p), nyfiken: (v) => this.#nyfiken(v),
      trafik: (m, nasta) => { this.#manus = m.map((q) => ({ m: q, steg: 0 })); this.#nasta = nasta }, lastaren: () => this.#lastaren(), besokarna: () => this.#besokarna(),
      nissen: (l, k) => this.#nissen(l, k), askadare: (v) => this.#askadare(v), skottaren: () => this.#skottaren(),
      fram: (v, dt) => this.#fram(v, dt), vrid: (v, dt, takt) => this.#vrid(v, dt, takt), blick: (v, dt) => this.#blick(v, dt), gommor: this.#gommor, upptagna: this.#upptagna
    })
    this.borja()
  }

  /** Ställer alla på plats som när världen visas. */
  borja() {
    this.tid = 0; this.#manus = []; this.#zoner = []; this.#bokade.clear(); Object.assign(this.#rundan, { u: 0.86, at: 1, kvar: 4 }); this.#upptagna.clear(); this.#lador.clear(); this.falt.bilar.length = 0; this.sitter.lastare = this.sitter.ladcykel = this.#jobbar = false
    for (const v of this.alla) { v.manus = null; v.steg = 0; v.vikt = 0; v.syns = false; v.mal = null; v.omkring = 0; v.snurr = 0; v.ror.hallning = 'sta'; v.inne = null; v.paus = v.pausat = 0 }
    for (const b of this.bilar) { b.stall(-150, -100, 0); b.syns = false; b.k.blad = b.mal.blad = 0 }
    const { sigge, katt12, vegas, skottare } = this
    // Sigge sitter mitt på vägen snett framför 14, Vegas vid uppfarten på 66
    sigge.stall(-24.9, 17.2, -2.4); sigge.syns = true; sigge.ror.hallning = 'sitt'; this.satt(sigge, this.#sigge(true), 0)
    const t = this.#vid12(0.1, 0.75); katt12.stall(t.x, t.z, UTE12); katt12.syns = true; katt12.ror.hallning = 'ligg'; this.satt(katt12, this.#katt12(), 0)
    const [vx, vz] = HEM66; vegas.stall(vx, vz, UTE66); vegas.syns = true; vegas.ror.hallning = 'sitt'; this.satt(vegas, this.#vegas(), 0)
    { const p = this.lage === 'jul' ? this.#vid7(-4.6, 1.3) : this.#vid7(-1, 0.75); skottare.stall(p.x, p.z, husut(7)); skottare.syns = true; this.satt(skottare, this.#pa7(), 0) }
    this.blas.styrka = this.#svep.gas = this.#svep.varvar = this.#svep.undan = this.#blasrad = 0
    if (this.klippregi) { this.satt(this.klippare, this.klippregi.manus(), 3); this.klippregi.borja() }
    if (this.kaffe) { this.kaffe.borja(); this.satt(this.njutare, this.kaffe.manus(), 3) }
    this.#delaIn()
    const [cx, cz] = this.#ficka62.v70; this.v70.stall(cx, cz, this.#in62); this.v70.syns = true
    const [bx, bz] = this.#ficka62.cykel; this.ladcykel.stall(bx, bz, this.#in62); this.ladcykel.syns = true
    for (const f of this.takfalt) { f.u = 0; f.nar = -1e3 }
    this.#nasta = 34; this.#nastaAkt = this.#siggeAkt = 0
    for (const m of [this.#lastaren(), this.#v70ut(), this.#cykeln(), this.#besokarna()]) this.#manus.push({ m, steg: 0 })
    this.nyar?.borja()
  }

  // --- Det alla kan ---------------------------------------------------------------------------------------------------------------------
  satt(v: Varelse, m: Manus, vikt: number) {
    v.manus = m; v.steg = 0; v.vikt = vikt; v.snurr = 0; v.bus = null
    // Hänger den i ett fönster släpper den på en gång, och landar innan den gör något nytt
    if (v.hang?.igang) { v.hang.slapp(); this.#notera('nisse släpper') }
  }
  /** Provet kan lyssna. */
  logg: ((vad: string, v: Varelse | null) => void) | null = null
  #notera(vad: string, v: Varelse | null = null) { this.rakning[vad] = (this.rakning[vad] ?? 0) + 1; this.logg?.(vad, v) }
  /** Skicka iväg någon. Svaret kommer när sökaren har hunnit. */
  sand(v: Varelse, x: number, z: number, fart: number, gang: Hallning = 'ga', yaw: number | null = null) {
    if (v.fraga) v.fraga.avbruten = true
    v.framme = false; v.missade = false; v.vill = fart; v.gang = gang; v.slutyaw = yaw; v.vag = null; v.segt = 0; v.kvarForra = 1e9; v.omtag = v.restid = v.resa = v.tappat = 0; v.minst = 1e9; v.rakt = false
    v.malPunkt.x = x; v.malPunkt.z = z
    if (langd(x - v.x, z - v.z) < 0.15) { v.vag = new Float32Array([x, z]); v.i = 0; return }
    this.#sok(v)
  }
  #sok(v: Varelse, ut: Punkt | null = null) {
    const vana = this.lopp && this.falt.gata(v.x, v.z) >= 1.5 ? { ...v.k.vana, hinder: 2 } : v.k.vana, m = v.malPunkt
    const f = (v.fraga = this.sokare.fraga({
      ax: ut?.x ?? v.x, az: ut?.z ?? v.z, bx: m.x, bz: m.z, vana, svar: (l) => {
        if (v.fraga !== f) return
        // Rutnätet är för grovt för en smal grind: den som gått in genom en letar sig rakt ut igen
        let p = l || ut ? null : this.sokare.utvag(v.x, v.z, m.x, m.z, vana.r, v.k.r + 0.06)
        if (!p && !l && !ut && this.nyar) p = this.sokare.utvag(v.x, v.z, m.x, m.z, vana.r, 0.17) // och den som har krupit in i en trång vrå kliver ut med sidan före
        if (p) return this.#sok(v, p)
        v.fraga = null; v.i = 0; v.vag = l
        if (l && ut) { v.vag = new Float32Array(l.length + 2); v.vag[0] = ut.x; v.vag[1] = ut.z; v.vag.set(l, 2) }
        if (l) return
        v.framme = v.missade = true; this.#notera('ingenväg', v)
        if (this.#onabart.length < 60 && !this.falt.bilar.some((q) => langd(q.x - m.x, q.z - m.z) < 4)) this.#onabart.push({ x: m.x, z: m.z })
      }
    }))
  }
  *ga(v: Varelse, x: number, z: number, fart: number, gang: Hallning = 'ga', yaw: number | null = null): Manus { this.sand(v, x, z, fart, gang, yaw); yield 'framme' }
  *gor(v: Varelse, h: Hallning, sek: number, blick: { x: number; y: number; z: number } | null = null): Manus { v.stilla = h; v.mal = blick; yield sek; v.mal = null }
  /** Här står en bil, eller ska strax stå en, eller så går det inte att komma dit. */
  #parkering(x: number, z: number) {
    for (const q of this.#onabart) if (Math.abs(q.x - x) < 1.1 && Math.abs(q.z - z) < 1.1) return true
    for (const [px, pz, l, b] of this.#stallen) { const S = Math.sin(this.#in62), C = Math.cos(this.#in62), dx = x - px, dz = z - pz; if (Math.abs(dx * S + dz * C) < l && Math.abs(dx * C - dz * S) < b) return true }
    for (const q of this.falt.bilar) { const dx = x - q.x, dz = z - q.z; if (Math.abs(dx * q.s + dz * q.c) < q.l + 0.6 && Math.abs(dx * q.c - dz * q.s) < q.b + 0.6) return true }
    return false
  }
  /** Närmaste lediga plats. */
  #plats(x: number, z: number, r = 0.34, langst = 3, gata = -99): Punkt { return this.falt.plats(x, z, r, langst, this.lopp ? Math.max(1.6, gata) : gata) ?? { x, z } }
  #hus(nr: number, X: number, Z: number, r = 0.36): Punkt { const p = (nr === 66 || nr === 64 ? ur66 : husram(nr)!)(X, Z); return this.#plats(p[0], p[1], r) }
  #vid12(X: number, Z: number) { const p = ur12(X, Z); return this.#plats(p[0], p[1], 0.3) }
  #vid7(X: number, Z: number) { return this.#hus(7, X, Z, 0.36) }
  /** Framför ett hus på gatan, där man kan stå. */
  #framfor(nr: number, r: Slump): Punkt {
    for (let i = 0; i < 6; i++) { const p = this.#framfor1(nr, r); if (!this.#parkering(p.x, p.z)) return p }
    return this.#framfor1(nr, r)
  }
  #framfor1(nr: number, r: Slump): Punkt {
    const f = this.#fonster.get(nr)
    if (nr === 64) return this.#hus(64, mellan(r, 18, 27.5), mellan(r, 3.2, 5))
    if (nr === 66) return this.#hus(66, mellan(r, 1, 9), mellan(r, 3.4, 5.6))
    const ram = husram(nr)
    if (ram) return this.#hus(nr, mellan(r, -3, 9), mellan(r, 1.5, 4.5))
    const p = f?.length ? val(r, f) : { x: this.sigge.x, z: this.sigge.z, yaw: 0 }
    return this.#plats(p.x - Math.sin(p.yaw) * 1.5, p.z - Math.cos(p.yaw) * 1.5)
  }
  /** Får den gå dit i ett lopp? Ingen ska över gatan. */
  #far(v: Varelse, p: Punkt) { return !this.lopp || this.falt.sida(p.x, p.z) === this.falt.sida(v.x, v.z) }

  // --- Sigge ------------------------------------------------------------------------------------------------------------------------------
  *#sitterPaVagen(v: Varelse, sek: number): Manus {
    const r = v.slump, slut = this.tid + sek
    v.gor = 'vagen'
    this.#notera('sigge på vägen')
    while (this.tid < slut) {
      const vad = r()
      if (vad < 0.36) yield* this.gor(v, 'tvatta', mellan(r, 4, 9))
      else if (vad < 0.8) { v.stilla = 'sitt'; v.mal = this.#nyfiken(v); yield mellan(r, 2.5, 7); v.mal = null }
      else yield* this.gor(v, 'ligg', mellan(r, 7, 14))
    }
    yield* this.gor(v, 'stracka', 1.8)
    v.stilla = 'sta'
  }
  *#sigge(forst = false): Manus {
    const v = this.sigge, r = v.slump, hem = this.klippregi ? this.#vid12(-0.8, 2.6) : this.#vid12(1, 3.6), q = this.#rundan // på sommaren på gången, bredvid gräset som blir klippt
    if (forst) { v.stilla = 'sitt'; yield* this.#sitterPaVagen(v, 48) }
    for (;;) {
      // En runda: några stopp längs slingan, på vägen eller vid ett hus, och hem igen
      while (q.kvar-- > 0) {
        q.u = (q.u + q.at * mellan(r, 0.07, 0.19) + 1) % 1
        const p = slingpunkt(q.u)
        if (r() < 0.52 && !this.lopp) {
          const s = mellan(r, -0.5, 0.5), x = p.x + Math.cos(p.yaw) * s, z = p.z - Math.sin(p.yaw) * s
          yield* this.ga(v, x, z, mellan(r, 0.9, 1.5), 'ga', r() * TVA)
          if (!v.missade) yield* this.#sitterPaVagen(v, mellan(r, 20, 60))
        } else {
          const f = this.#framfor(this.#narmastHus(p.x, p.z), r)
          yield* this.ga(v, f.x, f.z, mellan(r, 1, 1.9), 'ga')
          this.#notera('sigge hälsar på')
          v.gor = `hos ${this.#narmastHus(v.x, v.z)}`
          yield* this.gor(v, 'sta', mellan(r, 1.5, 4), this.#nyfiken(v))
          yield* this.gor(v, val(r, ['sitt', 'tvatta', 'spana', 'ligg'] as const), mellan(r, 6, 16), this.#nyfiken(v))
          v.stilla = 'sta'
        }
      }
      yield* this.ga(v, hem.x, hem.z, 1.4, 'ga', UTE12)
      this.#notera('sigge hemma')
      v.gor = 'hem'
      yield* this.gor(v, 'sitt', mellan(r, 8, 18)); yield* this.gor(v, 'tvatta', mellan(r, 5, 9)); yield* this.gor(v, 'ligg', mellan(r, 8, 25)); yield* this.gor(v, 'stracka', 1.8)
      v.stilla = 'sta'
      q.u = 0.94; q.at = r() < 0.5 ? 1 : -1; q.kvar = 2 + Math.floor(r() * 4)
    }
  }
  /** En bil står och väntar. Han har inte bråttom. */
  *#moterBil(b: Bil): Manus {
    const v = this.sigge, r = v.slump, runt = r() < 0.34 && b !== this.lastare, slut = this.tid + mellan(r, 6, 15)
    v.gor = 'bil'
    this.#notera('sigge stoppar')
    v.stilla = v.ror.hallning === 'ligg' ? 'ligg' : 'sitt'
    v.mal = { x: b.x, y: hojd(b.x, b.z) + 0.9, z: b.z }
    yield 1.6
    b.blinka()
    yield mellan(r, 1.2, 2.6)
    v.mal = null
    yield* this.gor(v, 'tvatta', mellan(r, 2.2, 4.5))
    if (runt && this.#runt(b, v)) {
      this.#notera('bilen runt sigge')
      yield* this.gor(v, 'sitt', 4, { x: b.x, y: hojd(b.x, b.z) + 0.8, z: b.z })
      const T = this.tid + 14
      yield () => !b.igang || v.avst(b) > 9 || this.tid > T || (!b.sidan.ut && b.stoppadAv === v)
      if (v.avst(b) > 8) { yield* this.gor(v, 'sitt', 3); this.satt(v, this.#sigge(), 0); return }
    }
    if (slut - this.tid > 3) { b.blinka(); yield* this.gor(v, 'sitt', Math.max(0.5, slut - this.tid - 1.7), { x: b.x, y: hojd(b.x, b.z) + 0.8, z: b.z }) }
    yield* this.gor(v, 'stracka', 1.6)
    v.stilla = 'sta'
    const p = this.#ur(v, b)
    yield* this.#urVagen(v, p, mellan(r, 0.9, 1.3), 'ga')
    if (this.#instangd(v, b)) return
    yield* this.gor(v, 'sitt', mellan(r, 4, 9), { x: b.x, y: hojd(b.x, b.z) + 0.8, z: b.z })
    v.stilla = 'sta'
    this.satt(v, this.#sigge(), 0)
  }
  /** Så smalt får det vara dit. Den som står klämd mellan bilen och en häck får gå ut därifrån: med fasta två decimeter fanns ingen väg alls, och då väntade de på varandra. Bara på sommaren. */
  #smalt(v: Punkt) { return this.lage === 'dag' ? klamp(this.falt.fritt(v.x, v.z) - 0.03, 0.02, 0.2) : 0.2 }
  /** Ut åt sidan från bilens väg, dit det är närmast. */
  #ur(v: Punkt, b: Bil): Punkt {
    const smalt = this.#smalt(v)
    let bast: Punkt | null = null, d = 1e9
    for (let r = 1.2; r < 9 && d > r; r += 0.6) for (let a = 0; a < TVA; a += 0.35) {
      const x = v.x + Math.sin(a) * r, z = v.z + Math.cos(a) * r
      if (this.falt.fritt(x, z) < 0.42 || this.falt.gata(x, z) < 0.7 || !this.falt.rakt(v.x, v.z, x, z, smalt) || this.#parkering(x, z)) continue
      // Inte tvärs över framför bilen
      const e = langd(x - v.x, z - v.z) + (langd(x - b.x, z - b.z) < b.matt.langd / 2 + 1.6 ? 6 : 0) + (this.#over(b, x, z) ? 9 : 0)
      if (e < d) { d = e; bast = { x, z } }
    }
    return bast ?? this.#plats(v.x, v.z, 0.4, 9, 0.8)
  }
  /** Dit. Den som står tätt intill bilen hittar ingen väg i rutnätet och går då rakt ut. */
  *#urVagen(v: Varelse, p: Punkt, fart: number, gang: Hallning): Manus {
    yield* this.ga(v, p.x, p.z, fart, gang)
    if (!v.missade || !this.falt.rakt(v.x, v.z, p.x, p.z, this.#smalt(v))) return
    v.vag = new Float32Array([p.x, p.z]); v.i = 0; v.framme = v.missade = false
    yield 'framme'
  }
  /**
   * Sommar: varken den eller bilen har kommit någonstans på länge. Den är instängd mellan bilen och en häck, eller går mot plåten på väg till något på andra sidan.
   * Då kliver den ut närmaste öppna väg, utan sökaren och utan att knuffas, och väntar där tills bilen har åkt. Så kan två aldrig bli stående för varandra.
   */
  *#smiter(v: Varelse, b: Bil): Manus {
    const l = this.#lucka(v, b)
    v.gor = v === this.sigge ? 'bil' : 'undan'; this.#notera('smiter')
    this.sand(v, v.x, v.z, 1); if (v.fraga) v.fraga.avbruten = true
    v.fraga = v.vag = v.mal = null; v.framme = v.rakt = true; v.stilla = 'ga'
    let i = 0
    v.fard = () => {
      const p = l[i], d = langd(p.x - v.x, p.z - v.z), at = d > 0.05 ? mot(v.x, v.z, p.x, p.z) : v.yaw, s = Math.min(d, 1.3 * this.#dt * mjuk((1.3 - Math.abs(vinkel(at - v.yaw))) / 0.9))
      v.slutyaw = at; v.ror.fart = s / Math.max(1e-3, this.#dt); if (d > 1e-6) { v.x += ((p.x - v.x) * s) / d; v.z += ((p.z - v.z) * s) / d }
      if (d - s > 0.01 || ++i < l.length) return false
      v.rakt = false; v.stilla = 'sitt'; v.slutyaw = mot(v.x, v.z, b.x, b.z); return true
    }
    yield () => !v.fard
    const T = this.tid + 14
    v.stilla = v.k === KROPP.folk ? 'sta' : 'sitt'; v.mal = { x: b.x, y: hojd(b.x, b.z) + 0.8, z: b.z }
    yield () => !b.igang || v.avst(b) > 9 || this.tid > T
    v.mal = null
    this.#omigen(v)
  }
  /** Vägen ut för den som smiter: ett eller två raka steg förbi väggar och bilar till en plats där bilen inte kommer. Finns ingen sådan kryper den under bilen. */
  #lucka(v: Varelse, b: Bil): Punkt[] {
    const F = this.falt, r = v.k.r, lador = this.bilar.flatMap((q) => (q.syns && v.avst(q) < 20 ? q.delar : [])), smalt = this.#smalt(v)
    const till = (x: number, z: number) => { let d = 9; for (const e of lador) d = Math.min(d, Math.max(Math.abs((x - e.x) * e.s + (z - e.z) * e.c) - e.l, Math.abs((x - e.x) * e.c - (z - e.z) * e.s) - e.b)); return d }
    const nara = Math.min(r, till(v.x, v.z)) - 0.02
    const fritt = (a: Punkt, p: Punkt, bil: boolean) => { const l = langd(p.x - a.x, p.z - a.z), n = Math.ceil(l / 0.1); for (let i = 1; i <= n; i++) { const x = a.x + ((p.x - a.x) * i) / n, z = a.z + ((p.z - a.z) * i) / n; if (F.fritt(x, z) < smalt || (bil && till(x, z) < nara)) return false } return true }
    const kommer = (x: number, z: number) => { const e = b.ben; if (e) for (let s = b.s, slut = Math.min(e.till, s + 30); s < slut; s += 0.7) if (b.i(b.pose(s), x, z, r + 0.42, r + 0.4, r + 0.15)) return true; return false }
    const mal: { p: Punkt; d: number }[] = [], via: Punkt[] = []
    for (let l = 0.6; l < 12; l += 0.45) for (let a = 0; a < 26; a++) {
      const p = { x: v.x + Math.sin(a * 0.2417) * l, z: v.z + Math.cos(a * 0.2417) * l }
      if (F.fritt(p.x, p.z) < r + 0.1 || till(p.x, p.z) < 0.25) continue
      if (l < 6) via.push(p)
      if (!kommer(p.x, p.z)) mal.push({ p, d: l + (F.gata(p.x, p.z) < 0.7 ? 5 : 0) })
    }
    mal.sort((a, c) => a.d - c.d)
    const rakt = mal.find((q) => fritt(v, q.p, true))
    if (rakt) return [rakt.p]
    for (const q of via) if (fritt(v, q, true)) { const m = mal.find((o) => fritt(q, o.p, true)); if (m) return [q, m.p] }
    return [(mal.find((q) => fritt(v, q.p, false)) ?? mal[0])?.p ?? { x: v.x, z: v.z }]
  }
  /** Skulle ur vägen för bilen men kom ingenstans? Då smiter den. */
  #instangd(v: Varelse, b: Bil) {
    const ja = this.lage === 'dag' && v.missade && v.avst(b) < 9 && (b.stoppadAv === v || !b.igang)
    if (ja) this.satt(v, this.#smiter(v, b), 4)
    return ja
  }
  /** Hur nära punkten ligger bilens väg de närmaste tjugo metrarna, med allt den har framför bakaxeln. */
  #vagar(b: Bil, x: number, z: number, langt = 22) {
    const e = b.ben
    let d = 1e9
    if (e) for (let s = b.s; s < Math.min(e.till, b.s + langt); s += 1) { const p = b.pose(s), S = Math.sin(p.yaw), C = Math.cos(p.yaw), l = klamp((x - p.x) * S + (z - p.z) * C, 0, b.fram); d = Math.min(d, langd(p.x + S * l - x, p.z + C * l - z)) }
    return d
  }
  /** Kommer bilen att gå över punkten de närmaste tjugo metrarna? Räknar med midjan och plogen. */
  #over(b: Bil, x: number, z: number) {
    if (b.ben) for (let s = b.s, slut = Math.min(b.ben.till, b.s + 22); s < slut; s += 1) if (b.i(b.pose(s), x, z, 0.5, 0.6, 0.3)) return true
    return false
  }
  /** Prövar att köra förbi någon med bilen flyttad i sidled. */
  #runt(b: Bil, v: Punkt) {
    const e = b.ben
    if (!e || e.bak || b.v > 0.2) return false
    let d = 0
    for (let s = b.s, m = 1e9; s < b.s + 14; s += 0.5) { const p = b.pose(s), q = langd(p.x - v.x, p.z - v.z); if (q < m) { m = q; d = s - b.s } }
    const mote = this.bilar.some((o) => o !== b && o.syns && o.igang && o.v > 0.3 && langd(o.x - b.x, o.z - b.z) < 50)
    const delar = b.delar.map((d) => ({ ...d }))
    // En lång bil svänger tillbaka på en längre sträcka, annars går nosen ut i kanten. Har den väntat länge får hjulen gå i snön
    const kant = b.vantat > 8 ? 0.45 : 0.12, vagg = b.vantat > 20 ? 0.16 : 0.27
    for (const ton of [5, 8, 12, 17]) for (const ut of [0.5, 0.8, 1.1, 1.35, -1.6, -2, -2.4, -2.8, -3.1]) {
      if (ut < 0 && mote) continue
      b.sidan.fran = b.s; b.sidan.till = b.s + d + 1.5 + ton; b.sidan.ton = ton; b.sidan.ut = ut; b.sidan.in = 5; b.sidan.fart = ut < -2.4 ? 1.4 : 1.7
      let fritt = b.sidan.till < e.till - 2
      for (let s = b.s + 0.5; fritt && s < b.sidan.till; s += 0.6) {
        const p = b.pose(s)
        for (const o of this.alla) if (o.syns && o.y === null && b.i(p, o.x, o.z, o.k.r + 0.32, o.k.r + 0.2, o.k.r + 0.1)) { fritt = false; break }
        for (let i = 0; i < this.#antal; i++) { const h = this.#hinder[i]; if (h.vem !== b && h.vem instanceof Bil && b.i(p, h.x, h.z, h.r + 0.16, h.r + 0.35, h.r + 0.1)) fritt = false }
        b.lador(p, delar)
        for (const d of delar) for (const u of [-1, -0.4, 0.4, 1]) for (const h of [-1, 1]) { const x = d.x + d.s * u * d.l + d.c * h * d.b, z = d.z + d.c * u * d.l - d.s * h * d.b; if (this.falt.gata(x, z) > kant || this.falt.fritt(x, z) < vagg) fritt = false }
      }
      if (fritt) return true
    }
    b.sidan.ut = 0
    return false
  }
  /** Något värt att titta på i närheten. */
  #nyfiken(v: Varelse): { x: number; y: number; z: number } | null {
    let bast: Punkt | null = null, d = 26, h = 0.5
    for (const b of this.bilar) if (b.syns && b.igang && v.avst(b) < d + 14) { bast = b; d = v.avst(b) - 14; h = 0.9 }
    for (const o of this.alla) if (o !== v && o.syns && v.avst(o) < d * (o.ror.fart > 0.4 ? 1.6 : 0.8)) { bast = o; d = v.avst(o); h = o.k.ogon }
    if (!bast) { const a = v.yaw + mellan(v.slump, -1.1, 1.1); return { x: v.x + Math.sin(a) * 9, y: hojd(v.x, v.z) + mellan(v.slump, 0.1, 2.4), z: v.z + Math.cos(a) * 9 } }
    return { x: bast.x, y: hojd(bast.x, bast.z) + h, z: bast.z }
  }
  #narmastHus(x: number, z: number) {
    let nr = 14, d = 1e9
    for (const [n, f] of this.#fonster) { const e = langd(f[0].x - x, f[0].z - z); if (e < d) { d = e; nr = n } }
    return nr
  }

  // --- Katten på 12 -------------------------------------------------------------------------------------------------------------------
  *#katt12(hemma = true): Manus {
    const v = this.katt12, r = v.slump, ute = UTE12
    // Trappan, uppfarten framför bilen, gräset framför den vita muren, gången längs carporten och tomten bakom den
    const trappa = this.#vid12(0.1, 0.75), uppfart = this.#vid12(-7.4, 3.5), mur = this.#vid12(7, 1.3), gard = this.#vid12(-8.75, -8), bak = this.#vid12(-7, -15)
    for (let forst = hemma; ; forst = false) {
      const vad = forst ? 0 : r()
      if (vad < 0.34) {
        if (!forst) yield* this.ga(v, trappa.x, trappa.z, 0.9, 'ga', ute + mellan(r, -0.5, 0.5))
        v.gor = 'trappan'; this.#notera('katt12 på trappan')
        yield* this.gor(v, 'ligg', mellan(r, 22, 60)); yield* this.gor(v, 'tvatta', mellan(r, 5, 9)); yield* this.gor(v, 'stracka', 1.8)
        if (this.klippregi && !this.lopp) { v.gor = 'tittar på klipparen'; yield* this.gor(v, 'sitt', mellan(r, 15, 40), this.klippregi.blick) }
      } else if (vad < 0.52) {
        yield* this.ga(v, uppfart.x + mellan(r, -0.8, 0.8), uppfart.z + mellan(r, -0.8, 0.8), 0.9, 'ga', ute)
        v.gor = 'uppfarten'; this.#notera('katt12 på uppfarten')
        yield* this.gor(v, 'sitt', mellan(r, 10, 30), this.#nyfiken(v))
        if (r() < 0.5) { v.snurr = r() < 0.5 ? 4.6 : -4.6; v.stilla = 'ga'; yield mellan(r, 1.8, 3.2); v.snurr = 0; yield* this.gor(v, 'sitt', 4); this.#notera('katt12 jagar svansen') }
      } else if (vad < 0.68) {
        yield* this.ga(v, mur.x, mur.z, 1, 'ga', ute)
        v.gor = 'muren'; this.#notera('katt12 vid muren')
        yield* this.gor(v, 'sitt', mellan(r, 12, 30), this.#nyfiken(v)); yield* this.gor(v, 'tvatta', mellan(r, 4, 8))
      } else {
        // Smyger längs huset, stannar till, och rusar mot något
        const m = r() < 0.6 ? gard : bak
        yield* this.ga(v, m.x + mellan(r, -0.6, 0.6), m.z + mellan(r, -0.6, 0.6), 0.45, 'smyg')
        v.gor = 'smyger'; this.#notera('katt12 smyger')
        yield* this.gor(v, 'spana', mellan(r, 4, 9), this.#nyfiken(v))
        const a = r() * TVA, p = this.#plats(v.x + Math.sin(a) * 3.4, v.z + Math.cos(a) * 3.4, 0.32, 2, 1)
        if (v.avst(p) < 5 && this.falt.rakt(v.x, v.z, p.x, p.z, 0.3)) { yield* this.ga(v, p.x, p.z, 4.2, 'spring'); this.#notera('katt12 jagar') }
        yield* this.gor(v, 'spana', mellan(r, 2, 4)); yield* this.gor(v, 'sitt', mellan(r, 4, 10))
      }
      v.stilla = 'sta'
    }
  }
  /** De två från 12 möts: nos mot nos en stund, och ibland jagar den ena den andra. */
  *#halsa(v: Varelse, o: Varelse, kommer: boolean, tillbaka: () => Manus): Manus {
    v.gor = 'hälsar'
    if (kommer) {
      const a = mot(o.x, o.z, v.x, v.z), p = this.#plats(o.x + Math.sin(a) * 0.62, o.z + Math.cos(a) * 0.62, 0.42, 0.8)
      yield* this.ga(v, p.x, p.z, 1.1, 'ga', mot(p.x, p.z, o.x, o.z))
      this.#notera('katterna hälsar')
    } else { v.slutyaw = mot(v.x, v.z, o.x, o.z); yield () => o.framme || v.avst(o) < 0.9 }
    v.slutyaw = mot(v.x, v.z, o.x, o.z)
    yield* this.gor(v, 'sta', 2.6, { x: o.x, y: hojd(o.x, o.z) + 0.24, z: o.z })
    yield* this.gor(v, 'sitt', 4 + v.slump() * 3, { x: o.x, y: hojd(o.x, o.z) + 0.3, z: o.z })
    v.stilla = 'sta'
    this.satt(v, tillbaka(), 0)
  }

  // --- Vegas -----------------------------------------------------------------------------------------------------------------------------
  *#vegas(hemma = true): Manus {
    const v = this.vegas, r = v.slump
    for (;;) {
      if (!hemma) yield* this.ga(v, HEM66[0], HEM66[1], 1.2, 'ga', UTE66)
      hemma = false
      v.gor = 'vaktar'; this.#notera('vegas vaktar')
      for (let slut = this.tid + mellan(r, 18, 48); this.tid < slut;) yield* this.gor(v, r() < 0.75 ? 'sitt' : 'spana', mellan(r, 3, 9), this.#nyfiken(v))
      v.stilla = 'sta'
      if (r() < 0.27 || (this.#sedanRundan > 5 && !this.lopp)) {
        this.#sedanRundan = 0
        v.gor = 'rundan'
        for (const [X, Z] of [[11.9, 3.2], [11.6, -5], [9, -13.4], [2, -16.6], [-5.2, -12.4], [-5.3, -2]] as const) {
          const p = this.#hus(66, X, Z, 0.42)
          yield* this.ga(v, p.x, p.z, mellan(r, 0.8, 1.2), 'ga')
          if (r() < 0.45) yield* this.gor(v, 'spana', mellan(r, 1.5, 3.5))
          v.stilla = 'sta'
        }
        this.#notera('vegas går rundan')
      } else if (!this.lopp) {
        this.#vegasAlla++; this.#sedanRundan++
        const nr = r() < 0.62 || this.#vegasUt * 2 < this.#vegasAlla + 1 ? 64 : val(r, [62, 68, 14, 16, 7, 60, 12])
        v.gor = `till ${nr}`; this.#notera(`vegas till ${nr}`); this.#notera('vegas utflykter')
        if (nr === 64) this.#vegasUt++
        let p = this.#framfor(nr, r)
        yield* this.ga(v, p.x, p.z, mellan(r, 3.4, 4.2), 'spring')
        if (!v.missade) this.#notera(`vegas framme ${nr === 64 ? 64 : 'annat'}`)
        for (let i = 0, n = 2 + Math.floor(r() * 2); i < n; i++) {
          yield* this.gor(v, i ? 'sta' : 'spana', mellan(r, 2, 5), i ? { x: v.x + Math.sin(v.yaw), y: hojd(v.x, v.z), z: v.z + Math.cos(v.yaw) } : this.#nyfiken(v))
          v.stilla = 'sta'
          p = this.#framfor(nr, r)
          yield* this.ga(v, p.x, p.z, 0.9, 'ga')
        }
        yield* this.gor(v, 'sitt', mellan(r, 3, 9), this.#nyfiken(v))
        v.stilla = 'sta'; v.gor = 'hem'
        yield* this.ga(v, HEM66[0], HEM66[1], mellan(r, 3.4, 4.2), 'spring', UTE66)
        hemma = true
      }
    }
  }
  /** Hjullastaren kommer: fram till häcken mot 64, och sedan sällskap med kaffet. */
  *#vegasLastare(): Manus {
    const v = this.vegas, r = v.slump, p = this.#hus(66, 9.4, 3.1, 0.42), t = this.lastare
    v.gor = 'häcken'; this.#notera('vegas till häcken')
    yield* this.ga(v, p.x, p.z, 4.2, 'spring', UTE66 + 0.6)
    const slut = this.tid + 110
    while (t.igang && this.tid < slut) yield* this.gor(v, 'spana', 0.7, { x: t.x, y: hojd(t.x, t.z) + 2, z: t.z })
    if (!t.igang && r() < 0.8) {
      yield 7 // han ska hinna ner från hytten
      const o = this.forare
      if (o.syns && o.gor === 'fika') {
        const a = o.yaw + 1.15, q = this.#plats(o.x + Math.sin(a) * 0.95, o.z + Math.cos(a) * 0.95, 0.38, 1.2)
        yield* this.ga(v, q.x, q.z, 3.6, 'spring', o.yaw)
        this.#notera('vegas fikar'); v.gor = 'fika'
        while (o.syns && o.gor === 'fika') yield* this.gor(v, 'sitt', mellan(r, 1.5, 4), r() < 0.6 ? { x: o.x, y: hojd(o.x, o.z) + 1.5, z: o.z } : this.#nyfiken(v))
        yield 1.2
      }
    }
    v.stilla = 'sta'
    this.satt(v, this.#vegas(false), 0)
  }

  // --- Nissarna ----------------------------------------------------------------------------------------------------------------------------
  #delaIn() {
    this.lag.length = 0
    const n = this.nissar.length, hem = [14, 64, 7, 18, 10, 48]
    for (let i = 0; i < n;) {
      const kvar = n - i, m = kvar === 4 || kvar === 2 ? 2 : Math.min(3, kvar), l: Lag = { medlemmar: this.nissar.slice(i, i + m), hus: hem[this.lag.length % hem.length] }
      this.lag.push(l)
      l.medlemmar.forEach((v, k) => { let p = this.#platsVid(l.hus, k, v.slump); if (this.nyar) for (let j = 0; j < 12 && !this.sokare.nar(HEM66[0], HEM66[1], p.x, p.z, v.k.vana.r); j++) p = this.#platsVid(l.hus, j < 8 ? k : 0, v.slump); v.stall(p.x, p.z, p.yaw); v.syns = true; this.#upptagna.set(v, p); this.satt(v, this.#nissen(l, k, this.lag.length % 2 > 0), 0) })
      i += m
    }
  }
  /** Plats nummer k vid ett hus: ett fönster som ingen annan tittar i, en husknut eller en häck. */
  #platsVid(nr: number, k: number, r: Slump, v?: Varelse): Fonsterplats {
    const f = this.#fonster.get(nr) ?? [], ledig = (p: Punkt) => { for (const [o, q] of this.#upptagna) if (o !== v && langd(q.x - p.x, q.z - p.z) < 0.75) return false; return !this.#parkering(p.x, p.z) && !(nr === 7 && iSkottet(p)) && (!v || (this.#far(v, p) && this.sokare.nar(v.x, v.z, p.x, p.z, v.k.vana.r))) }
    const i0 = Math.floor(r() * f.length), forst = v && k ? this.lag.find((l) => l.medlemmar.includes(v))?.medlemmar[0] : null, w = forst ? (this.#upptagna.get(forst) as Fonsterplats | undefined) : undefined
    // Ibland ställer sig en kompis bredvid den första, för att hålla utkik medan den hänger
    if (w?.hang && w.nr === nr && r() < 0.4) for (const s of r() < 0.5 ? [1, -1] : [-1, 1]) {
      const a = w.yaw, d = s * mellan(r, 0.95, 1.25), b = mellan(r, 0.1, 0.45), x = w.x + Math.cos(a) * d - Math.sin(a) * b, z = w.z - Math.sin(a) * d - Math.cos(a) * b
      if (this.falt.fritt(x, z) > 0.34 && ledig({ x, z })) return { nr, x, z, yaw: mot(x, z, w.x + Math.sin(a) * 0.35, w.z + Math.cos(a) * 0.35) }
    }
    if (r() < 0.72 || k === 0) for (let i = 0; i < f.length; i++) { const p = f[(i0 + i) % f.length]; if (ledig(p)) return p }
    const ram = husram(nr)
    if (ram) for (let n = 0; n < 6; n++) {
      const [X, Z, dx, dz] = val(r, [[4.23, 2.72, 1, 1], [0, 2.72, -1, 1], [9.97, 0, 1, 1], [9.97, -10.39, 1, -1]] as const), a = ram(X + dx * 0.42, Z + dz * 0.42), b = ram(X - dx, Z + dz * 0.3)
      if (this.falt.fritt(a[0], a[1]) > 0.3 && ledig({ x: a[0], z: a[1] })) return { nr, x: a[0], z: a[1], yaw: mot(a[0], a[1], b[0], b[1]) }
    }
    const c = f[0] ?? { x: v?.x ?? 0, z: v?.z ?? 0, yaw: 0 }
    for (let n = 0; n < 40; n++) { const a = r() * TVA, d = mellan(r, 1.2, 4.5 + n * 0.2), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; if (this.falt.fritt(x, z) > 0.36 && this.falt.gata(x, z) > 1 && ledig({ x, z })) return { nr, x, z, yaw: mot(x, z, c.x, c.z) } }
    const p = this.#plats(c.x, c.z, 0.34, 6, 1)
    return { nr, x: p.x, z: p.z, yaw: 0 }
  }
  *#nissen(l: Lag, k: number, forst = false): Manus {
    const v = l.medlemmar[k], r = v.slump
    for (; ; forst = false) {
      if (!forst) {
        // Den första i laget väljer hus, de andra hänger på strax efter
        if (k === 0) l.hus = this.#nyttHus(l.hus, v)
        else yield mellan(r, 0.4, 1.6)
        const p = this.#platsVid(l.hus, k, r, v)
        this.#upptagna.set(v, p)
        v.gor = 'springer'
        const langt = v.avst(p)
        yield* this.ga(v, p.x, p.z, mellan(r, 2.3, 3), langt > 4 ? 'spring' : 'smyg', p.yaw)
        if (!v.missade) this.#notera('nisse framme')
        else if (v.avst(p) > 2) { this.#upptagna.delete(v); yield mellan(r, 0.3, 1); continue } // kom inte fram: hellre ett annat fönster än att spana ut i luften
      }
      const p = this.#upptagna.get(v)!, inat = { x: p.x + Math.sin('yaw' in p ? (p as Fonsterplats).yaw : v.yaw) * 2.5, y: hojd(v.x, v.z) + 1.3, z: p.z + Math.cos('yaw' in p ? (p as Fonsterplats).yaw : v.yaw) * 2.5 }
      v.gor = 'spanar'
      const w = (p as Fonsterplats).hang ? (p as Fonsterplats) : null, kant = klamp(((p as Fonsterplats).kant ?? 0) - 0.48, 0, 0.45) // ögonen sitter en halv meter upp
      for (let i = 0, n = 1 + Math.floor(r() * 2.6); i < n; i++) {
        // Varannan gång hoppar den upp och hänger i blecket, oftare när någon ser på
        const upp = w && !this.nyar?.samlas(l) && r() < (this.#ses(v) ? 0.88 : 0.55)
        v.gor = upp ? 'siktar' : 'spanar'
        v.ror.hopp = upp ? 0 : kant
        yield* this.gor(v, 'spana', upp ? mellan(r, 1.6, 3.4) : mellan(r, 3, 7), inat)
        const sett = upp && (yield* this.#hanger(v, w))
        v.ror.hopp = 0
        if (sett || r() < 0.7) { v.gor = 'antecknar'; this.#notera('nisse antecknar'); if (sett) this.#notera('nisse antecknar vad den såg'); yield* this.gor(v, 'anteckna', mellan(r, 3.5, 7)) }
        if (!sett) yield* this.#tittarPa(v, l)
        const o = l.medlemmar[(k + 1) % l.medlemmar.length]
        if (r() < 0.4 && v.avst(o) < 25) {
          v.gor = 'vinkar'; this.#notera('nisse vinkar')
          const a = v.yaw
          v.slutyaw = mot(v.x, v.z, o.x, o.z); v.stilla = 'sta'
          yield 0.7
          yield* this.gor(v, 'vinka', mellan(r, 1.8, 3), { x: o.x, y: hojd(o.x, o.z) + 0.6, z: o.z })
          v.slutyaw = a
        }
      }
      v.stilla = 'sta'
      v.ror.hopp = 0
      // Laget går vidare tillsammans
      v.gor = 'väntar'
      const slut = this.tid + 9
      yield () => this.tid > slut || l.medlemmar.every((o) => o.gor === 'väntar' || o.gor === 'springer')
      yield mellan(r, 0, 0.7)
    }
  }
  /** Tittar någon på just den? Då bjuder den till lite extra. */
  #ses(v: Varelse) { const k = this.kamera; return (this.foljs === 'nisse' && this.nissar[this.#nisse] === v) || (langd(k.x - v.x, k.z - v.z) < 25 && k.y - hojd(v.x, v.z) < 12) }
  /** Kameran ska visa just den, men har inte kommit fram än. */
  #pavag(v: Varelse) { const k = this.kamera; return this.foljs === 'nisse' && this.nissar[this.#nisse] === v && Math.hypot(k.x - v.x, k.y - hojd(v.x, v.z), k.z - v.z) > 11 }
  /** Fönstret som nissen står vid eller hänger i, om det går att hoppa upp i. */
  fonstret(v: Varelse): Fonsterplats | null { const p = this.#upptagna.get(v) as Fonsterplats | undefined; return p?.hang && v.framme && v.avst(p) < 0.5 ? p : null }
  /** Hoppar upp, håller sig i fönsterblecket och tittar in en stund. Svarar om den fick se något. Hang sköter hela rörelsen, och #lev låter inget annat hända under tiden. */
  *#hanger(v: Varelse, p: Fonsterplats): Generator<Steg, boolean, void> {
    const r = v.slump, h = v.hang!, w = p.hang!, x0 = v.x, z0 = v.z, l = langd(p.x - x0, p.z - z0), slut = this.tid + 2
    if (!v.framme || l > 0.4) return false
    // Ett litet steg så att den står mitt för rutan, rakt mot väggen
    let t = 0
    v.slutyaw = p.yaw
    if (l > 0.015) {
      v.stilla = 'ga'
      v.fard = () => { t += this.#dt; const u = mjuk((t * 0.32) / l); v.x = x0 + (p.x - x0) * u; v.z = z0 + (p.z - z0) * u; v.ror.fart = u < 1 ? 0.3 : 0; return u >= 1 }
      yield () => !v.fard
    }
    v.stilla = 'sta'
    yield () => v.slutyaw === null || this.tid > slut
    const kant = w.y + (this.lage === 'jul' ? 0.018 : 0.002) - hojd(v.x, v.z) - snodjup(v.x, v.z)
    if (!v.framme || v.avst(p) > 0.05 || Math.abs(vinkel(p.yaw - v.yaw)) > 0.1 || kant < HANGHOJD[0] - 0.09 || kant > HANGHOJD[1] + 0.05) return false
    v.gor = 'hänger'; this.#notera('nisse hänger')
    h.borja({ hojd: kant, vagg: w.vagg, bleck: w.bleck, yaw: v.yaw }, mellan(r, 3, 7), h.raka > 1 && r() < 0.6, r)
    yield () => !h.igang
    this.#notera('nisse landar')
    return true
  }
  /** En i laget hänger i ett fönster: titta på, och vinka kanske. */
  *#tittarPa(v: Varelse, l: Lag): Manus {
    const o = l.medlemmar.find((q) => q !== v && (q.gor === 'hänger' || q.gor === 'siktar') && v.avst(q) < 9)
    if (!o) return
    const a = v.yaw, r = v.slump, dit = { x: o.x + Math.sin(o.yaw) * 0.35, y: hojd(o.x, o.z) + 0.9, z: o.z + Math.cos(o.yaw) * 0.35 }
    v.gor = 'tittar på'; this.#notera('nisse tittar på'); v.stilla = 'sta'; v.slutyaw = mot(v.x, v.z, dit.x, dit.z); v.mal = dit
    for (const slut = this.tid + 11; this.tid < slut && (o.gor === 'hänger' || o.gor === 'siktar');) { v.stilla = o.gor === 'hänger' && r() < 0.35 ? 'vinka' : 'sta'; yield mellan(r, 1, 2) }
    v.stilla = 'sta'; v.mal = null
    yield 0.4
    v.slutyaw = a
  }
  #nyttHus(forra: number, v: Varelse) {
    let bast = forra, b = -1e9
    for (const [nr, f] of this.#fonster) {
      if (nr === forra || this.lag.some((l) => l.hus === nr) || !this.#far(v, f[0])) continue
      const p = -Math.abs(v.avst(f[0]) - 24) / 20 - (langd(f[0].x + 38, f[0].z - 5) > 75 ? 1.6 : 0) + v.slump() * 2.2
      if (p > b) { b = p; bast = nr }
    }
    return bast
  }
  /** Bakom närmaste häck, träd eller snögubbe, på andra sidan sett från det som kommer. */
  #gom(v: Varelse, fran: Punkt): Punkt | null {
    let bast: Punkt | null = null, d = 17
    for (const g of this.#gommor) {
      if (Math.min(Math.abs(g.x - v.x), Math.abs(g.bx - v.x)) > 24) continue
      const ex = g.bx - g.x, ez = g.bz - g.z, l2 = ex * ex + ez * ez, u = l2 ? klamp(((v.x - g.x) * ex + (v.z - g.z) * ez) / l2, 0.08, 0.92) : 0, cx = g.x + ex * u, cz = g.z + ez * u
      if (langd(cx - v.x, cz - v.z) > d) continue
      let nx = cx - fran.x, nz = cz - fran.z
      if (l2) { const l = Math.sqrt(l2), s = Math.sign(-ez * nx + ex * nz) || 1; nx = (-ez / l) * s; nz = (ex / l) * s }
      const l = langd(nx, nz) || 1, x = cx + (nx / l) * (g.r + 0.36), z = cz + (nz / l) * (g.r + 0.36), e = v.avst({ x, z }) + (langd(x - fran.x, z - fran.z) < v.avst(fran) - 1 ? 8 : 0) + Math.max(0, 6 - langd(x - fran.x, z - fran.z)) * 1.5
      if (e >= d || this.falt.fritt(x, z) < 0.31 || this.falt.gata(x, z) < 0.8 || !this.#far(v, { x, z })) continue
      let ledig = true
      for (const [o, q] of this.#upptagna) if (o !== v && langd(q.x - x, q.z - z) < 0.6) { ledig = false; break }
      if (ledig && !this.#parkering(x, z) && this.sokare.nar(v.x, v.z, x, z, v.k.vana.r)) { d = e; bast = { x, z } }
    }
    return bast
  }
  *#gommer(v: Varelse, fran: () => Punkt | null, langt: number): Manus {
    const f = fran()!, p = this.#gom(v, f), l = this.lag.find((q) => q.medlemmar.includes(v))!, r = v.slump
    v.gor = 'gömmer sig'; this.#notera('nisse gömmer sig'); v.mal = null; v.ror.hopp = 0
    if (p) { this.#upptagna.set(v, p); yield* this.ga(v, p.x, p.z, 3.3, 'spring', mot(p.x, p.z, f.x, f.z)) }
    if (!p || v.missade) { const a = mot(f.x, f.z, v.x, v.z), q = this.#plats(v.x + Math.sin(a) * 5, v.z + Math.cos(a) * 5, 0.36, 4, 1); this.#upptagna.set(v, q); yield* this.ga(v, q.x, q.z, 3.3, 'spring', a + Math.PI) }
    for (let slut = this.tid + (this.nyar ? 9 : 22); this.tid < slut;) { const q = fran(); if (!q || v.avst(q) > langt) break; yield* this.gor(v, 'spana', 0.8, { x: q.x, y: hojd(q.x, q.z) + 0.8, z: q.z }) }
    yield* this.gor(v, 'spana', mellan(r, 1.2, 3))
    v.stilla = 'sta'
    v.omkring = this.tid + 6
    this.satt(v, this.#nissen(l, l.medlemmar.indexOf(v)), 0)
  }
  #radda() {
    const k = this.kamera
    for (let i = this.#bild % 4; i < this.nissar.length; i += 4) {
      const v = this.nissar[i]
      if (v.vikt > 0 || this.tid < v.omkring) continue
      for (const b of this.bilar) if (b.syns && b.rullar && b !== this.ladcykel && v.avst(b) < 12 && this.falt.gata(v.x, v.z) < 6) { this.satt(v, this.#gommer(v, () => (b.syns && b.igang ? b : null), 17), 1); break }
      if (!v.vikt && this.vegas.syns && !this.vegas.inne && v.avst(this.vegas) < 5.5) { this.#notera('vegas ser nisse'); if (!this.vegas.vikt) this.satt(this.vegas, this.#vegasStirrar(v), 1); this.satt(v, this.#gommer(v, () => this.vegas, 8), 1) }
      const ky = k.y - hojd(k.x, k.z)
      if (!v.vikt && ky < 3 && this.foljs !== 'nisse' && this.tid > v.vantVid && langd(k.x - v.x, k.z - v.z) < 4) { v.vantVid = this.tid + 90; this.satt(v, this.#gommer(v, () => k, 6.5), 1) }
    }
  }
  *#vegasStirrar(o: Varelse): Manus {
    const v = this.vegas
    this.sand(v, v.x, v.z, 1)
    v.gor = 'stirrar'
    for (let i = 0; i < 5; i++) yield* this.gor(v, 'spana', 0.9, { x: o.x, y: hojd(o.x, o.z) + 0.5, z: o.z })
    v.stilla = 'sta'
    this.satt(v, this.#vegas(false), 0)
  }

  // --- För den som åker förbi ------------------------------------------------------------------------------------------------------------
  /** Kameran far genom området av sig själv i åkturerna. Då händer det något en bit framför den, så att gatan aldrig är tom. */
  #aker(dt: number, k: Kamera) {
    const a = this.aker, vx = (k.x - this.kamera.x) / dt, vz = (k.z - this.kamera.z) / dt, s = 1 - Math.exp(-dt * 1.2)
    if (langd(vx, vz) > 14 || this.foljs || this.lopp) { a.t = a.v = a.x = a.z = 0; return }
    a.x += (vx - a.x) * s; a.z += (vz - a.z) * s; a.v = langd(a.x, a.z)
    a.t = a.v > 1 && a.v < 9 ? a.t + dt : 0
    if (a.t < 1.5) return
    if (!this.nyar) this.#nasta = Math.min(this.#nasta, this.tid + 30) // fler bilar än annars
    if (this.tid < this.#nastaAkt) return
    this.#nastaAkt = this.tid + (k.y - hojd(k.x, k.z) < 20 && this.#handelse(k) ? mellan(this.#sa, 4, 7) : 0.7)
  }
  #handelse(k: Kamera): boolean {
    const a = this.aker, F = this.falt, m = MITT.narmast(k.x, k.z), p0 = MITT.punkt(m.s, mp), at = Math.sin(p0.rikt) * a.x + Math.cos(p0.rikt) * a.z > 0 ? 1 : -1, L = MITT.langd, nara = langd(p0.x - k.x, p0.z - k.z)
    const fram = (d: number) => MITT.punkt((((m.s + at * d) % L) + L) % L, mp), tomt = (x: number, z: number, r: number) => !this.bilar.some((b) => b.syns && langd(b.x - x, b.z - z) < r)
    // Ser den åt sidan, som runt granen, är det dit de springer. Annars över gatan
    const sl = langd(k.sx ?? 0, k.sz ?? 0), sx = sl > 0.1 ? k.sx! / sl : a.x / a.v, sz = sl > 0.1 ? k.sz! / sl : a.z / a.v, sida = (sx * a.x + sz * a.z) / a.v < 0.45
    if (nara > 26 && !sida) return false
    // Sigge har hunnit före och satt sig mitt på vägen, bortom kröken där ingen såg honom komma
    const s = this.sigge
    if (!sida && this.tid > this.#siggeAkt && !s.vikt && !this.nyar && s.avst(k) > 48) for (let d = 40; d < 90; d += 5) {
      const q = fram(d), x = q.x, z = q.z, rikt = q.rikt
      if ((d < 66 && F.rakt(k.x, k.z, x, z, 0)) || !tomt(x, z, 24)) continue
      this.#siggeAkt = this.tid + 50; this.#rundan.u = (m.s + at * d) / L; this.#rundan.u -= Math.floor(this.#rundan.u)
      this.satt(s, this.#dykerUpp(x, z, rikt + (at > 0 ? Math.PI : 0)), 0); this.#notera('sigge före åkturen')
      return true
    }
    // En nisse som hinner fram till kanten väntar in kameran och kilar över framför den
    let bast: Varelse | null = null, kort = 1e9, A: Punkt | null = null, B: Punkt | null = null
    for (let d = sida ? 8 : 22; d <= (sida ? 9 : 62) && !bast; d += 4) {
      const q = sida ? null : fram(d), x = q ? q.x : k.x + sx * d, z = q ? q.z : k.z + sz * d, hx = q ? Math.cos(q.rikt) : -sz, hz = q ? -Math.sin(q.rikt) : sx, T = sida ? 14 : (d - 13) / Math.max(1.5, a.v)
      if (!tomt(x, z, 9)) continue
      for (const v of this.nissar) {
        if (v.vikt || !v.syns || v.hang?.igang || v.gor === 'siktar' || v.fard) continue
        const l = langd(v.x - x, v.z - z)
        if (l > kort || l > 38 || l / 2.5 + 0.9 > T) continue
        const h = (v.x - x) * hx + (v.z - z) * hz > 0 ? 1 : -1, ut = sida ? 4 : 4.3, a1 = F.plats(x + hx * h * ut, z + hz * h * ut, 0.36, 2.4, sida ? 0 : 0.7), b1 = F.plats(x - hx * h * ut, z - hz * h * ut, 0.36, 2.4, sida ? 0 : 0.7)
        if (!a1 || !b1 || langd(a1.x - b1.x, a1.z - b1.z) < 4 || !this.sokare.nar(v.x, v.z, a1.x, a1.z, v.k.vana.r) || !F.rakt(a1.x, a1.z, b1.x, b1.z, 0.24)) continue
        bast = v; kort = l; A = a1; B = b1
      }
    }
    if (!bast) return false
    this.satt(bast, this.#kilarOver(bast, A!, B!), 1)
    return true
  }
  *#dykerUpp(x: number, z: number, yaw: number): Manus {
    const v = this.sigge
    v.syns = false; v.gor = 'vagen'
    yield 0.15
    v.stall(x, z, yaw); v.syns = true; v.stilla = v.ror.hallning = 'sitt'
    yield* this.#sitterPaVagen(v, mellan(v.slump, 35, 55))
    this.satt(v, this.#sigge(), 0)
  }
  *#kilarOver(v: Varelse, a: Punkt, b: Punkt): Manus {
    const l = this.lag.find((q) => q.medlemmar.includes(v))!, r = v.slump, k = this.kamera, till = mot(a.x, a.z, b.x, b.z)
    v.gor = 'springer'; v.mal = null; v.ror.hopp = 0; this.#upptagna.set(v, b)
    yield* this.ga(v, a.x, a.z, 3.4, 'spring', till)
    if (!v.missade) {
      const slut = this.tid + 9
      v.stilla = 'spana'; v.gor = 'spanar'
      yield () => v.avst(k) < 15.5 || this.tid > slut
      if (v.avst(k) < 34) {
        this.#notera('nisse kilar över')
        v.stilla = 'sta'; v.gor = 'springer'
        const fri = !this.bilar.some((q) => q.syns && q.igang && v.avst(q) < 32), u = mellan(r, 0.42, 0.6)
        if (fri && r() < 0.6) { // får syn på den som tittar, mitt på vägen
          yield* this.ga(v, a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u, 3, 'spring')
          v.slutyaw = mot(v.x, v.z, k.x, k.z)
          yield* this.gor(v, r() < 0.5 ? 'vinka' : 'sta', mellan(r, 0.8, 1.3), { x: k.x, y: k.y, z: k.z })
          v.stilla = 'sta'
        }
        yield* this.ga(v, b.x, b.z, 3.3, 'spring', mot(b.x, b.z, k.x, k.z))
        yield* this.gor(v, 'spana', mellan(r, 1.5, 3), { x: k.x, y: k.y, z: k.z })
      }
    }
    v.stilla = 'sta'; v.vantVid = this.tid + 20
    this.satt(v, this.#nissen(l, l.medlemmar.indexOf(v)), 0)
  }

  // --- Han på 7 -----------------------------------------------------------------------------------------------------------------------------
  /** Med snö skottar han, utan snö blåser han löv. */
  #pa7() { return this.lage === 'jul' ? this.#skottaren() : this.#blasaren() }
  /** En punkt på takets framsida: X längs huset, Z ut mot gatan. */
  #tak(X: number, Z: number) { const p = husram(7)!(X, Z); return { x: p[0], y: takhojd7(Z), z: p[1] } }
  *#paTak(v: Varelse, X: number, Z: number, fart: number, yaw: number | null, fran: [number, number]): Manus {
    const l = langd(X - fran[0], Z - fran[1]), T = l / fart, a = this.#tak(...fran), b = this.#tak(X, Z)
    if (l < 0.05) return
    let t = 0
    v.rakt = true; v.framme = true; v.vag = null
    v.slutyaw = mot(a.x, a.z, b.x, b.z)
    v.fard = () => { t += this.#dt; const u = mjuk(Math.min(1, t / T)), p = this.#tak(fran[0] + (X - fran[0]) * u, fran[1] + (Z - fran[1]) * u); v.ror.fart = langd(p.x - v.x, p.z - v.z) / Math.max(1e-3, this.#dt); v.x = p.x; v.y = p.y; v.z = p.z; return t >= T }
    v.stilla = 'ga'
    yield () => !v.fard
    v.ror.fart = 0; v.slutyaw = yaw; v.stilla = 'sta'
    if (yaw !== null) yield 0.45
  }
  *#skottaren(): Manus {
    const v = this.skottare, r = v.slump, ute = husut(7), R = (X: number, Z: number) => husram(7)!(X, Z)
    const rad = function* (this: Regi, X: number, Z0: number, Z1: number, dX = 0, vad = 'uppfarten'): Manus {
      const a = this.#vid7(X, Z0), q = R(X + dX, Z1), b = this.#plats(q[0], q[1], 0.36, 1.2, 0.5)
      if (!this.falt.rakt(a.x, a.z, b.x, b.z, 0.32)) return
      yield* this.ga(v, a.x, a.z, 3.4, 'spring', mot(a.x, a.z, b.x, b.z))
      if (v.missade) return
      v.gor = vad
      yield* this.gor(v, 'skotta', mellan(r, 0.5, 1.1))
      yield* this.ga(v, b.x, b.z, 0.85, 'skotta')
      yield* this.gor(v, 'skotta', mellan(r, 0.4, 1))
      v.stilla = 'sta'
    }.bind(this)
    for (let varv = 0; ; varv++) {
      // Han kastar åt vänster. Rad för rad från husväggen och utåt, inåt mot porten: då hamnar snön på nästa rad och till sist på gräset, aldrig på väggen
      for (let X = -0.75; X > -4.9; X -= 0.95) yield* rad(X, 5.4, 1.3, mellan(r, -0.2, 0.2))
      this.#notera('7 uppfarten')
      yield* rad(5.2, 1.5, 5.4, 0, 'gången'); yield* rad(4.7, 5.6, 3.4, 0, 'gången')
      this.#notera('7 gången')
      if (varv % 2) for (const [X, Z0, Z1, dX] of [[9.2, 3.9, 3.6, -2.2], [15.6, 2.6, 2.4, -3], [16.8, 1.6, 1.4, -3.4]] as const) yield* rad(X, Z0, Z1, dX, 'gräsmattan')
      if (varv % 2) this.#notera('7 gräsmattan')
      if (this.nyar && !this.nyar.lugnt(200)) { const p = this.#vid7(-2, 6.2); yield* this.ga(v, p.x, p.z, 2.4, 'ga', ute); v.gor = 'pustar'; yield () => this.nyar!.lugnt(200); continue } // ingen står på ett tak vid tolvslaget
      if (r() < 0.4) { const p = this.#vid7(-2, 6.2); yield* this.ga(v, p.x, p.z, 2.4, 'ga', ute); v.gor = 'pustar'; yield* this.gor(v, 'sta', mellan(r, 2, 4), this.#nyfiken(v)) }
      // Upp på taket
      const S = STEGE7, { fot, Z1, langs, klattra, avSteget } = this.#stegen(v, SNO7)
      yield* this.ga(v, fot.x, fot.z, 3.2, 'spring', langs)
      if (v.missade || v.avst(fot) > 0.6) { yield* this.gor(v, 'sta', 1); continue }
      v.gor = 'stegen'; klattra(true)
      yield () => !v.fard
      v.gor = 'taket'; this.#notera('7 taket')
      let har: [number, number] = [S.X, Z1]
      v.ror.tak = undefined
      const till = function* (this: Regi, X: number, Z: number, yaw: number | null): Manus { yield* this.#paTak(v, X, Z, 1.25, yaw, har); har = [X, Z] }.bind(this)
      for (const [X, Z, i, u1] of TAK7.turer[varv % 2]) {
        yield* till(X, Z, ute)
        v.ror.tak = { lutning: LUT7, kant: S.takfot - Z, fall: S.y0 }
        const f = this.takfalt[i], T = mellan(r, 3.2, 5.2), t0 = this.tid - v.pausat
        if (f && this.tid - f.nar > SNOAT) f.u = 0 // det har snöat igen sedan sist
        const u0 = f?.u ?? 0
        v.stilla = 'skottatak'
        yield () => { const u = klamp((this.tid - v.pausat - t0) / T); if (f) { f.u = Math.max(f.u, u0 + (u1 - u0) * u); f.nar = this.tid } return u >= 1 }
      }
      yield* till(8.6, -3.4, null); yield* till(S.X, Z1, langs)
      v.gor = 'stegen'; klattra(false)
      yield () => !v.fard
      avSteget()
      yield () => !v.fard
      v.rakt = false; v.ror.fart = 0; v.stilla = 'sta'
    }
  }
  /** Stegen mot takfoten. Klättraren är 12 cm utanför den, och den lutar mot taket. Där linjen når takets lutning, med så mycket snö på, kliver han över: Z1. */
  #stegen(v: Varelse, sno: number) {
    const S = STEGE7, R = husram(7)!, Z0 = S.fot + 0.12, fot = this.#vid7(S.X, Z0 + 0.35), F = R(S.X, Z0), y0 = hojd(F[0], F[1]), t0 = Math.tan(S.lut), H = (NIVA7 + S.y0 + sno - y0 + TAK * (S.takfot - Z0)) / (1 - TAK * t0), langs = husut(7) + Math.PI
    const klattra = (upp: boolean) => {
      let t = 0
      const N = H / Math.cos(S.lut) / 0.95
      v.rakt = true; v.vag = null; v.framme = true; v.slutyaw = langs; v.stilla = 'klattra'; v.ror.tak = { lutning: S.lut }
      v.fard = () => { t += this.#dt; const u = klamp(t / N), h = H * (upp ? u : 1 - u), p = R(S.X, Z0 - h * t0), e = 1 - Math.exp(-this.#dt * 9); v.x += (p[0] - v.x) * e; v.z += (p[1] - v.z) * e; v.y = y0 + h; v.ror.fart = upp ? 0.95 : -0.95; return u >= 1 }
    }
    /** Kliver ner och åt sidan, dit det finns plats att gå. */
    const avSteget = () => { let t = 0; const x = v.x, z = v.z; v.y = null; v.stilla = 'ga'; v.fard = () => { t += this.#dt * 2.4; const u = mjuk(t); v.x = x + (fot.x - x) * u; v.z = z + (fot.z - z) * u; v.ror.fart = 0.5; return t >= 1 } }
    return { fot, Z1: Z0 - H * t0, langs, klattra, avSteget }
  }
  /**
   * Sommar: samma man, med en lövblås på ryggen och lika bråttom. Uppfarten och gången ut mot gatan, upp på taket och runt det, och sedan runt hela huset,
   * bakåt till vänster, åt höger på baksidan och framåt på gräset, så att allt samlas vid häcken i främre högra hörnet. Det som kom ner från taket följer med.
   */
  *#blasaren(): Manus {
    const v = this.skottare, r = v.slump, ute = husut(7), S = STEGE7, blast = this.#svep
    const P = (X: number, Z: number) => this.#vid7(X, Z)
    /** Mellan husväggen och muren står stegen: den som ska förbi går runt på utsidan. */
    const dit = function* (this: Regi, p: Punkt, yaw: number): Manus {
      const a = i7(v), b = i7(p)
      if (Math.min(a[1], b[1]) > -4 && Math.max(a[1], b[1]) < 5 && (a[0] > 9.6 ? b[0] < 8.2 && b[0] > 4.3 : a[0] < 8.2 && a[0] > 4.3 && b[0] > 9.6)) { const q = P(8.9, 3.75); yield* this.ga(v, q.x, q.z, 3.4, 'spring') }
      yield* this.ga(v, p.x, p.z, 3.4, 'spring', yaw)
      v.slutyaw = yaw // stod han redan åt det hållet innan han sprang är den glömd
    }.bind(this)
    /** Har vänt sig dit han ska: först då drar han på. */
    const vand = () => (v.slutyaw === null || Math.abs(vinkel(v.slutyaw - v.yaw)) < 0.45) && Math.abs(v.ror.svang) < 1.5
    /** En rad: springer dit den börjar, drar på och går den med röret svepande framför sig. Står något i vägen hoppar han över den. */
    const rad = function* (this: Regi, vad: string, ...hor: [number, number][]): Manus {
      const l = hor.map(([X, Z]) => P(X, Z))
      for (let i = 1; i < l.length; i++) if (!this.falt.rakt(l[i - 1].x, l[i - 1].z, l[i].x, l[i].z, 0.32)) return
      v.gor = vad
      yield* dit(l[0], mot(l[0].x, l[0].z, l[1].x, l[1].z))
      if (v.missade) return
      blast.vill = vad === 'gången' ? SVEP.smal : SVEP.mark
      yield vand
      yield* this.gor(v, 'blas', mellan(r, 0.35, 0.7))
      this.#langs(v, l.slice(1), mellan(r, 1.28, 1.42), 'blas')
      yield 'framme'
      yield* this.gor(v, 'blas', mellan(r, 0.2, 0.5))
      v.stilla = 'sta'
      yield () => blast.gas < 0.2 // släpper gasen innan han vänder, annars går röret genom häcken
    }.bind(this)
    /** Mellan stegen och taket kliver han runt stegens topp med ansiktet mot nocken: bakåt när han ska ner. */
    const kliv = function* (this: Regi, X: number, Z: number): Manus {
      const [X0, Z0] = i7(v), R = husram(7)!, y0 = v.y! - takyta7(X0, Z0), fram = Math.sign(Z0 - Z)
      let t = 0
      v.stilla = 'ga'
      v.fard = () => { t += this.#dt / 1.1; const u = mjuk(t), x = X0 + (X - X0) * u, z = Z0 + (Z - Z0) * u, p = R(x, z), l = langd(p[0] - v.x, p[1] - v.z); v.x = p[0]; v.z = p[1]; v.y = takyta7(x, z) + y0 * (1 - u); v.ror.fart = (fram * l * 0.75) / Math.max(1e-3, this.#dt); return t >= 1 }
      yield () => !v.fard
      v.ror.fart = 0; v.stilla = 'sta'
    }.bind(this)
    const taket = function* (this: Regi): Manus {
      const { fot, Z1, langs, klattra, avSteget } = this.#stegen(v, 0)
      yield* this.ga(v, fot.x, fot.z, 3.2, 'spring', langs)
      if (v.missade || v.avst(fot) > 0.6) return
      v.gor = 'stegen'; v.slutyaw = langs
      yield vand
      klattra(true)
      yield () => !v.fard
      v.gor = 'taket'; this.#notera('7 taket')
      yield* kliv(9.3, 0.3)
      yield* this.#overTaket(v, TAKVAG.varvet)
      // Längst ut på frontespisen, mitt för gatan
      blast.vill = SVEP.nock; v.slutyaw = ute
      yield* this.gor(v, 'blas', mellan(r, 2.4, 3.4))
      yield* this.#overTaket(v, TAKVAG.ner)
      for (const [X, Z] of TAKFOTEN) {
        yield* this.#overTaket(v, [[X, Z, 0]])
        blast.vill = SVEP.takfot; v.slutyaw = ute; v.stilla = 'sta'
        yield vand
        yield* this.gor(v, 'blas', mellan(r, 1.8, 2.6))
      }
      yield* this.#overTaket(v, [[9.45, 0.3, 0]])
      // Vänder sig utåt mot gaveln, bort från stegen: åt andra hållet går röret genom den
      v.slutyaw = ute + 1.9
      yield () => Math.abs(vinkel(v.slutyaw! - v.yaw)) < 0.7
      v.slutyaw = langs
      yield vand
      yield* kliv(S.X, Z1)
      v.gor = 'stegen'; klattra(false)
      yield () => !v.fard
      avSteget()
      yield () => !v.fard
      v.rakt = false; v.ror.fart = 0; v.stilla = 'sta'
    }.bind(this)
    /** Varvar upp den ett par gånger först, som alla gör. */
    const igang = function* (this: Regi): Manus { yield* dit(P(-1, 0.95), ute); v.gor = 'uppfarten'; yield vand; blast.vill = SVEP.still; blast.varvar = this.tid + 1.7; yield* this.gor(v, 'blas', 1.9) }.bind(this)
    const klart = function* (this: Regi, vad: string, vila = 0): Manus { this.#notera(vad); if (r() < vila) yield* this.#pustar(v) }.bind(this)
    const varvet: (() => Manus)[] = [
      // Först längs porten, sedan ut mot gatan rad för rad
      igang, () => rad('uppfarten', [-0.9, 0.9], [-3.7, 0.9]), () => rad('uppfarten', [-4.8, 0.95], [-4.6, 6]), () => rad('uppfarten', [-2.8, 1], [-2.8, 6.1]),
      // Det som ligger mellan köket och häcken får komma ut på uppfarten innan den sista raden tar det
      () => rad('uppfarten', [4.4, 3.7], [0.6, 3.7]), () => rad('uppfarten', [-1, 1], [-1.1, 6.1]), () => klart('7 uppfarten'),
      () => rad('gången', [5.1, 1], [5.1, 4.9]), () => klart('7 gången'),
      taket,
      () => rad('baksidan', [-4.8, 2.8], [-5.4, -0.6], [-5.4, -7], [-5.3, -14.1]), () => rad('baksidan', [-5.2, -14.6], [6, -14.4], [13.1, -14.3], [16.6, -12.3]),
      () => rad('baksidan', [0.9, -12.9], [6.2, -12.8], [8.2, -11.5], [12, -11.4]), () => rad('baksidan', [0.8, -11.3], [8.5, -11.35], [12.6, -11.2], [17, -10.6]), () => rad('baksidan', [10.7, -9.5], [11.8, -8.2], [16.2, -8.2]), () => klart('7 baksidan', 0.4),
      () => rad('gräsmattan', [15.6, -12], [15.5, -4], [15.4, 2.6]), () => rad('gräsmattan', [17.2, -12.2], [17.1, 2.4]), () => rad('gräsmattan', [18.9, -11.4], [18.6, -4.6], [18.2, -2.4], [18.1, 2]),
      () => rad('gräsmattan', [5.4, 3.2], [7.4, 3.35], [9.6, 3.65], [11, 2.3], [14.4, 2.05], [17, 3.1]),
      // Under stegen, sådan är han
      () => rad('gräsmattan', [5.4, 0.65], [9.7, 0.65], [10.6, 1.1], [14.9, 1.2], [16.9, 2.6]), () => klart('7 gräsmattan', 0.45)
    ]
    for (;; this.#blasrad = (this.#blasrad + 1) % varvet.length) yield* varvet[this.#blasrad]()
  }
  *#pustar(v: Varelse): Manus { v.gor = 'pustar'; yield* this.gor(v, 'sta', mellan(v.slump, 2, 4), this.#nyfiken(v)) }
  /** Går en väg som redan är känd, hörn för hörn, i stället för den som sökaren hade valt. */
  #langs(v: Varelse, l: Punkt[], fart: number, gang: Hallning) {
    const m = l[l.length - 1]
    this.sand(v, m.x, m.z, fart, gang)
    if (v.fraga) v.fraga.avbruten = true
    v.fraga = null; v.i = 0; v.vag = new Float32Array(l.flatMap((p) => [p.x, p.z]))
  }
  /** Går en väg på taket på 7 med rundade hörn, och blåser där vägen säger det. Uppför går det lite saktare. */
  *#overTaket(v: Varelse, vag: Takvag): Manus {
    const R = husram(7)!, blast = this.#svep, l: [number, number, number][] = [], p: Takvag = [[...i7(v), 0], ...vag]
    for (let i = 0; i < p.length; i++) {
      const [X, Z, b] = p[i]
      if (!i || i === p.length - 1) { l.push([X, Z, i ? p[i - 1][2] : b]); continue }
      const [ax, az, f] = p[i - 1], [bx, bz] = p[i + 1], a = langd(ax - X, az - Z), c = langd(bx - X, bz - Z), ra = Math.min(0.6, a / 2) / (a || 1), rc = Math.min(0.6, c / 2) / (c || 1)
      for (let n = 0; n <= 6; n++) { const t = n / 6, u = (1 - t) * (1 - t) * ra, w = t * t * rc; l.push([X + (ax - X) * u + (bx - X) * w, Z + (az - Z) * u + (bz - Z) * w, t < 0.5 ? f : b]) }
    }
    const S = [0]
    for (let i = 1; i < l.length; i++) S.push(S[i - 1] + langd(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]))
    const L = S[S.length - 1], y0 = (v.y ?? 0) - takyta7(l[0][0], l[0][1])
    if (L < 0.05) return
    let s = 0, i = 1, fart = 0, t = 0
    const vid = (s: number, i: number) => { while (i < l.length - 1 && S[i] < s) i++; const u = klamp((s - S[i - 1]) / (S[i] - S[i - 1] || 1)); return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * u, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * u, i] as const }
    v.rakt = true; v.framme = true; v.vag = null
    v.fard = () => {
      const [X, Z, n] = vid(s, i), [fx, fz] = vid(Math.min(L, s + 0.35), n), a = R(X, Z), b = R(fx, fz), brant = klamp((takyta7(fx, fz) - takyta7(X, Z)) / (0.35 * TAK)), at = L - s > 0.1 ? mot(a[0], a[1], b[0], b[1]) : v.slutyaw ?? v.yaw
      const vill = Math.min(1.35 * (1 - 0.22 * brant) * (1 - 0.88 * mjuk((Math.abs(vinkel(at - v.yaw)) - 0.5) / 0.9)), Math.sqrt(3 * (L - s)) + 0.06)
      i = n; v.slutyaw = at; t += this.#dt
      fart += klamp(vill - fart, -4 * this.#dt, 2.4 * this.#dt); s = Math.min(L, s + fart * this.#dt)
      const [x, z] = vid(s, i), q = R(x, z), h = l[i][2]
      v.ror.fart = langd(q[0] - v.x, q[1] - v.z) / Math.max(1e-3, this.#dt)
      v.x = q[0]; v.z = q[1]; v.y = takyta7(x, z) + y0 * Math.exp(-t * 6)
      v.stilla = h ? 'blas' : 'ga'
      if (h) blast.vill = h === 2 ? SVEP.nock : SVEP.tak
      return s >= L - 0.01
    }
    yield () => !v.fard
    v.ror.fart = 0; v.stilla = 'sta'
  }
  /** Lövblåsen: hur taket lutar under honom, vart röret pekar, och var i världen det blåser. Inget av det hoppar, för både figuren och löven följer det. */
  /** Så långt åt sidan han måste hålla röret för att inte stöta i en vägg, när någon har trängt honom intill den. null = det går inte alls. */
  #fritt7(sving: number) {
    const v = this.skottare, P = this.#prov7, s = Math.sin(v.yaw), c = Math.cos(v.yaw), at = this.#svep.undan < 0 ? -1 : 1
    for (let i = 0; i < 17; i++) {
      const u = Math.ceil(i / 2) * 0.13 * (i & 1 ? at : -at)
      if (i && Math.abs(sving + u) > 1.1) continue
      munstycke(sving + u, 0, 0, P)
      if (this.falt.fritt(v.x + P.x * c + P.z * s, v.z - P.x * s + P.z * c) > 0.14) return u
    }
    return null
  }
  #luften(dt: number) {
    const v = this.skottare, R = v.ror, S = this.#svep, B = this.blas, pa = v.syns && R.hallning === 'blas', [mitt, ut, takt] = S.vill, e = 1 - Math.exp(-dt * 3.6)
    let lx = 0, lz = 0
    if (v.y !== null && v.gor === 'taket') {
      // Lutningen räknas över ett steg, som fötterna står
      const T = this.#pataket, [X, Z] = i7(v), a = (takyta7(X - 0.3, Z) - takyta7(X + 0.3, Z)) / 0.6, b = (takyta7(X, Z - 0.3) - takyta7(X, Z + 0.3)) / 0.6, l = langd(a, b)
      T.lutning = Math.atan(l); if (l > 0.03) T.gir = vinkel(husut(7) + Math.atan2(a, b))
      T.kant = Math.max(0, (takyta7(X, Z) - NIVA7 - STEGE7.y0) / TAK)
      R.tak = T; lx = l * Math.sin(T.gir - v.yaw); lz = l * Math.cos(T.gir - v.yaw)
    } else if (v.y === null) R.tak = undefined
    S.mitt += ((pa ? mitt : 0) - S.mitt) * e; S.ut += ((pa ? ut : 0) - S.ut) * e; S.takt += (takt - S.takt) * e
    S.fas = (S.fas + dt * S.takt * TVA) % TVA
    const sving = S.mitt + S.ut * Math.sin(S.fas), u = pa && v.y === null ? this.#fritt7(sving) : 0
    if (u !== null) S.undan += (u - S.undan) * (1 - Math.exp(-dt * 10))
    R.svep = (R.svep ?? 0) + klamp(sving + S.undan - (R.svep ?? 0), -5 * dt, 5 * dt)
    // Gasen: på och av på ett par tiondelar, och den går aldrig riktigt jämnt
    S.gas = klamp(S.gas + (pa && u !== null ? dt / 0.3 : -dt / 0.4))
    const varv = (0.93 + 0.07 * Math.sin(this.tid * 2.1) * Math.sin(this.tid * 0.77 + 1)) * (this.tid < S.varvar ? 0.3 + 0.7 * Math.cos((S.varvar - this.tid) * 5.5) ** 2 : 1)
    B.styrka = v.syns ? mjuk(S.gas) * varv : 0
    munstycke(R.svep, lx, lz, B)
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw), { x, z, dx, dz } = B
    B.x = v.x + x * c + z * s; B.z = v.z - x * s + z * c; B.y += v.y ?? hojd(v.x, v.z)
    B.dx = dx * c + dz * s; B.dz = -dx * s + dz * c
  }

  // --- Trafiken ----------------------------------------------------------------------------------------------------------------------------
  #in62 = husut(62) + Math.PI
  #ficka62 = (() => { const f = (X: number, nos: number, m: Matt) => husram(62)!(X, nos + m.langd / 2 + m.hjulbas - m.fram); return { get v70() { return f(-3.6, 0.9, MATT.v70) }, get cykel() { return f(-1.15, 0.7, MATT.ladcykel) } } })()
  #rorliga() { let n = 0; for (const b of this.bilar) if ((b.syns && b.igang) || this.#bokade.has(b)) n++; return n }
  /** Plats för en till på gatan. */
  #ledigt = () => !this.lopp && !this.#jobbar && this.#rorliga() < (this.nyar ? 1 : 2) && (!this.nyar || this.nyar.lugnt(200))
  /** Kör någon slingan åt andra hållet? Så länge lastaren är här, med sin fyra meter breda plog, kör alla åt samma håll. */
  #motstroms = () => this.bilar.some((q) => q !== this.lastare && q.moturs && ((q.syns && q.igang) || this.#bokade.has(q)))
  /** Ingen kör där bilarna dyker upp ute på Kungsgårdsvägen. */
  #tomtUte = () => { const k = this.#varv.medurs; return !this.bilar.some((q) => q.syns && q.igang && langd(q.x - k.x[0], q.z - k.z[0]) < 40) }
  #far2(b: Bil) {
    return (z: Zon) => {
      for (const q of this.#zoner) if (q.z === z) return true
      for (const q of this.#zoner) if (q.b !== b && langd(q.z.x - z.x, q.z.z - z.z) < q.z.r + z.r) return false
      for (const o of this.bilar) {
        if (o === b || !o.syns || !o.igang || o.stoppadAv === b) continue
        const d = langd(o.x - z.x, o.z - z.z), p = o.om(1, pose()), bort = langd(p.x - z.x, p.z - z.z) > langd(o.x - z.x, o.z - z.z) + 0.5
        if (d < z.r + 2.5 || (!bort && d < z.r + 8 + o.v * 2.6)) return false
      }
      // Ingen backar eller svänger över ett djur eller en nisse
      this.#zoner.push({ b, z })
      return true
    }
  }
  /** För provet: vem som har bokat vilken plats i gatan. */
  zonlista() { return this.#zoner.map((q) => `${q.b.namn} ${q.z.x.toFixed(0)},${q.z.z.toFixed(0)} r${q.z.r}`).join('; ') }
  /** Där infarten möter slingan är det trångt, och vid 64 när lastaren står längs gatan eller svänger in och ut där: en i taget. */
  #trangt(plats: Zon, galler: boolean) {
    const Z = this.#zoner
    for (let i = 0; i < Z.length; i++) {
      if (Z[i].z !== plats) continue
      const { b } = Z[i], fx = b.x - plats.x, fz = b.z - plats.z
      if (!galler || !b.igang || (fx * fx + fz * fz > (plats.r + b.matt.langd / 2 + 0.6) ** 2 && Math.sin(b.yaw) * fx + Math.cos(b.yaw) * fz > 0)) Z.splice(i, 1)
      return
    }
    if (!galler) return
    let bast: Bil | null = null, d = plats.r + 15
    for (const b of this.bilar) {
      if (!b.syns || !b.igang) continue
      const fx = b.x - plats.x, fz = b.z - plats.z, l = langd(fx, fz)
      // Bara den som är på väg dit: på andra sidan slingan är det nära fågelvägen men långt att köra
      if (l < d && (l < plats.r || (Math.sin(b.yaw) * fx + Math.cos(b.yaw) * fz < 0 && this.#vagar(b, plats.x, plats.z, l + 8) < plats.r))) { d = l; bast = b }
    }
    if (bast) Z.push({ b: bast, z: plats })
  }
  #slapp(b: Bil) { for (let i = this.#zoner.length; i--;) if (this.#zoner[i].z !== KORS && this.#zoner[i].z !== UTE && this.#zoner[i].z !== SMAL && this.#zoner[i].b === b) this.#zoner.splice(i, 1) }
  /** Bygger benen för ett varv, med ett stopp på en uppfart om det finns en ficka. */
  #resa(k: Kurva, max: number, blad = 0): Ben[] { return [{ k, fran: 0, till: k.langd, max, blad }] }
  #stopp(k: Kurva, f: Ficka, radie: number, max: number, blad = 0): Resa {
    const n = k.narmast(f.x, f.z, 200, k.langd - 120), i = infart(k, f, radie, n.s - 16, n.s + 16), v = vinkel(f.in_ - k.punkt(i.s, { x: 0, z: 0, rikt: 0, krok: 0 }).rikt) > 0 ? 1 : -1
    const p = k.punkt(i.s + radie, { x: 0, z: 0, rikt: 0, krok: 0 }), zon: Zon = { x: p.x, z: p.z, r: 11.5 }, zut: Zon = { x: p.x, z: p.z, r: 12.5 }
    return {
      in_: [{ k, fran: 0, till: i.s - 6, max, blad }, { k: i.in_, fran: 0, till: i.in_.langd, max: 2.3, blad, blink: v, zon }] as Ben[],
      ut: [{ k: i.ut, fran: 0, till: i.ut.langd, max: 1.35, bak: true, zon: zut, blink: -v as -1 | 1 }, { k, fran: i.sut, till: k.langd, max, blad }] as Ben[],
      ivag: i
    }
  }
  *#kor(b: Bil, ben: Ben[]): Manus {
    const z = ben[0].zon
    if (z) { this.#fraga(b); this.#bokade.add(b); yield () => this.#fragor.get(b)!(z) }
    this.#bokade.delete(b)
    b.kor(ben)
    yield () => !b.igang
  }

  /**
   * Hjullastaren: in från Kungsgårdsvägen, plogar gatan fram till 64 och gör ett riktigt jobb på den egna uppfarten: två tag med plogen som en skopa.
   * Sedan backar den ut, ställer sig intill kanten utanför huset och han går in till sitt kaffe. Efteråt plogar den resten av slingan. På sommaren har den skopa och bara fikar.
   */
  *#lastaren(): Manus {
    const b = this.lastare, r = this.#sg, o = this.forare, jul = this.lage === 'jul', fart = jul ? 4.4 : 5
    const k = (this.#plogvag ??= plogvarvet(this.#varv.medurs, this.falt)), W = (this.#vid64 ??= lastarvagar(k)), { v: V, gata: G, skopa: S } = VINGAR
    const [zx, zz] = ur66(19, 10.5), [ux, uz] = ur66(28, 10), zon: Zon = { x: zx, z: zz, r: 15.5 }, zut: Zon = { x: ux, z: uz, r: 12 }
    // Plogen går ner där infarten börjar, och upp igen innan den svänger ut
    const ner = k.narmast(-110, 83, 0, k.langd / 2).s, upp = k.narmast(-106, 83, k.langd / 2).s, tag = 5
    const in_: Ben[] = jul ? [
      { k, fran: 0, till: ner, max: fart, vingar: V }, { k, fran: ner, till: W.sin, max: fart, blad: 1, vingar: G },
      { k: W.in_, fran: 0, till: 1.5, max: 2.2, blad: 1, vingar: G, zon, blink: 1 }, { k: W.in_, fran: 1.5, till: W.djup, max: 1.8, blad: 1, vingar: S, zon, blink: 1 },
      { k: W.bak, fran: W.inne, till: W.inne + tag, max: 1.5, bak: true, vingar: S, zon }, { k: W.in_, fran: W.djup - tag, till: W.djup, max: 1.6, blad: 1, vingar: S, zon },
      { k: W.bak, fran: W.inne, till: W.inne + tag, max: 1.8, bak: true, vingar: S, zon }, { k: W.bak, fran: W.inne + tag, till: W.bak.langd, max: 1.8, bak: true, vingar: V, zon },
      { k: W.intill, fran: 0, till: W.intill.langd, max: 2.2, vingar: V, zon, blink: 1 }
    ] : [{ k, fran: 0, till: W.sbak, max: fart }, { k: W.intill, fran: 0, till: W.intill.langd, max: 2.4, zon, blink: 1 }]
    const ut: Ben[] = [
      { k: W.ivag, fran: 0, till: W.ivag.langd, max: 2.6, vingar: V, zon: zut, blink: -1 }, { k, fran: W.sut, till: upp, max: fart, blad: jul ? 1 : 0, vingar: G }, { k, fran: upp, till: k.langd, max: fart, vingar: V }
    ]
    // Svänger inte ut mitt för någon som redan är på väg förbi
    const tomt = () => !this.#motstroms() && !this.bilar.some((q) => q !== b && q.syns && q.igang && langd(q.x - SMAL.x, q.z - SMAL.z) < 26)
    for (let forst = true; ; forst = false) {
      const star = forst && !!this.nyar // på nyår har han redan ställt sig och kaffet är hällt
      if (star) { const q = W.intill.punkt(W.intill.langd, { x: 0, z: 0, rikt: 0, krok: 0 }); b.stall(q.x, q.z, q.rikt); b.syns = true; b.vika(V); b.mal.blad = b.k.blad = 1 }
      else {
        yield forst ? 9 : this.nyar ? mellan(r, 60, 140) : mellan(r, 380, 600)
        yield () => this.#ledigt() && !this.#motstroms() && this.#tomtUte()
        b.syns = true; this.sitter.lastare = this.#jobbar = true; this.#bokade.add(b); b.vika(V); b.mal.blad = 0
        // Första gången börjar den redan på infarten, så att den syns inom en halv minut
        const till = [...in_]
        if (forst) till.splice(0, 2, { ...in_[0], fran: k.narmast(-112, 83, 0, k.langd / 2).s }, ...in_.slice(1, 2))
        this.#notera('lastaren kommer')
        yield* this.#kor(b, till)
        this.#jobbar = false
        if (jul) this.#notera('lastaren plogat uppfarten')
        // Redskapet sänks ner på marken innan han kliver ur
        b.mal.blad = 1
        yield 2.4
      }
      // Ut på plattformen, baklänges nerför stegen mellan hjulen och ett steg bort från den
      const S0 = Math.sin(b.yaw), C0 = Math.cos(b.yaw), L = b.led - 0.42 - b.bakaxel, vid = (t: number): [number, number] => [b.x + S0 * L + C0 * t, b.z + C0 * L - S0 * t], n = vid(1.86), p = this.#plats(n[0], n[1], 0.36, 1)
      const kliv = (upp: boolean) => {
        const y = hojd(p.x, p.z), mark = Math.max(0, snodjup(p.x, p.z)), H = 1.5; let t = 0
        o.rakt = true; o.framme = true; o.vag = null; o.stilla = 'klattra'; o.slutyaw = b.yaw - Math.PI / 2; o.ror.tak = { lutning: 0.1 }
        o.fard = () => {
          t += this.#dt / 3.6
          // u = 0 i dörren, 1 på marken. Först ett steg ut, sedan rakt ner, och sist ett steg bort
          const u = klamp(upp ? 1 - t : t), ner = klamp((u - 0.14) / 0.72), h = 1.72 - 0.2 * klamp(u / 0.14) - H * ner, a = vid(0.85 + 0.6 * mjuk(u / 0.16) + 0.1 * ner), q = mjuk((u - 0.84) / 0.16)
          o.x = a[0] + (p.x - a[0]) * q; o.z = a[1] + (p.z - a[1]) * q; o.y = y + Math.max(mark, h)
          o.ror.fart = ner > 0 && ner < 1 ? (upp ? 1 : -1) * (H / 0.72 / 3.6) : 0
          return t >= 1
        }
      }
      const dorr = vid(0.85)
      if (star) { const q = this.#hus(64, 21.6, 4.1, 0.42); o.stall(q.x, q.z, UTE66 + 0.25); o.syns = true; o.stilla = o.ror.hallning = 'fika'; o.gor = 'fika' }
      else {
        o.stall(dorr[0], dorr[1], b.yaw - Math.PI / 2); o.y = hojd(p.x, p.z) + 1.72; o.syns = true; this.sitter.lastare = false; o.gor = 'kliver ur'; o.manus = null
        kliv(false)
        yield () => !o.fard
        o.y = null; o.rakt = false; o.ror.fart = 0; o.ror.tak = undefined; o.stilla = 'sta'
      }
      this.#fikaplats = p
      this.satt(o, this.nyar ? this.nyar.johnny(p) : this.#fikar(p), 0)
      yield () => o.gor === 'klar'
      o.manus = null; kliv(true)
      yield () => !o.fard
      o.y = null; o.rakt = false; o.ror.tak = undefined; o.syns = false; this.sitter.lastare = true
      this.#notera('lastaren fikat')
      yield 1.2
      b.mal.blad = 0
      yield 2
      yield () => this.#ledigt() && tomt()
      yield* this.#kor(b, ut)
      b.syns = false; this.sitter.lastare = false
      this.#notera('lastaren åkt')
    }
  }
  *#fikar(tillbaka: Punkt): Manus {
    const o = this.forare, r = o.slump, p = this.#hus(64, 21.6, 4.1, 0.42)
    yield 0.9
    yield* this.ga(o, p.x, p.z, 1.35, 'ga', UTE66 + 0.25)
    o.gor = 'fika'
    for (let slut = this.tid + mellan(r, 40, 80); this.tid < slut;) yield* this.gor(o, 'fika', mellan(r, 5, 11), this.vegas.avst(o) < 2 && r() < 0.5 ? { x: this.vegas.x, y: hojd(this.vegas.x, this.vegas.z) + 0.25, z: this.vegas.z } : this.#nyfiken(o))
    o.stilla = 'sta'; o.gor = 'går tillbaka'
    yield 0.6
    yield* this.ga(o, tillbaka.x, tillbaka.z, 1.4, 'ga', this.lastare.yaw - Math.PI / 2)
    for (let n = 0; n < 5 && o.avst(tillbaka) > 0.5; n++) { yield 0.7; yield* this.ga(o, tillbaka.x, tillbaka.z, 1.4) } // någon satt i vägen
    yield 0.8
    o.gor = 'klar'
  }

  *#v70ut(): Manus {
    const b = this.v70, r = slump(6270), k = this.#varv.medurs, [x, z] = this.#ficka62.v70, V = this.#stopp(k, { nr: 62, x, z, in_: this.#in62 }, 4.6, 6.3)
    for (let forst = true; ; forst = false) {
      yield forst ? 170 : mellan(r, 200, 420)
      yield () => this.#ledigt() && !this.ladcykel.igang && !this.lastare.syns
      this.#notera('v70 åker')
      yield* this.#kor(b, V.ut)
      b.syns = false
      yield mellan(r, 110, 260)
      yield () => this.#ledigt() && !this.lastare.syns && this.#tomtUte()
      b.syns = true
      yield* this.#kor(b, V.in_)
      this.#notera('v70 hem')
    }
  }
  *#cykeln(): Manus {
    const b = this.ladcykel, r = slump(6211), o = this.cyklist, k = slingan('moturs'), [x, z] = this.#ficka62.cykel, n = k.narmast(x, z, 0, k.langd / 2), i = infart(k, { nr: 62, x, z, in_: this.#in62 }, 2, n.s - 9, n.s + 9), zon: Zon = { x: x + 6, z, r: 8 }, zut: Zon = { ...zon }
    // Samma ställe ett varv senare
    const q = k.punkt(i.s - 6, { x: 0, z: 0, rikt: 0, krok: 0 }), hem = k.narmast(q.x, q.z, i.s + 60).s
    const ben: Ben[] = [{ k: i.ut, fran: 0, till: i.ut.langd, max: 0.95, bak: true, zon: zut }, { k, fran: i.sut, till: hem, max: 4.4 }, { k: i.in_, fran: 0, till: i.in_.langd, max: 2.2, zon, blink: -1 }]
    const dorr = husram(62)!(4.88, 0.62), sida = this.#hus(62, -0.2, 2.7, 0.36)
    for (let forst = true; ; forst = false) {
      yield forst ? 75 : mellan(r, 330, 560)
      yield () => this.#ledigt() && !this.lastare.syns
      this.#bokade.add(b)
      const d = this.#plats(dorr[0], dorr[1], 0.36, 2)
      o.stall(d.x, d.z, husut(62)); o.syns = true; o.gor = 'till cykeln'
      this.satt(o, this.ga(o, sida.x, sida.z, 1.4, 'ga', this.#in62), 0)
      yield () => o.framme
      yield 0.8
      o.syns = false; this.sitter.ladcykel = true
      yield 1.2
      yield* this.#kor(b, ben)
      this.#notera('lådcykeln en runda')
      yield 1
      o.stall(sida.x, sida.z, this.#in62); o.syns = true; this.sitter.ladcykel = false
      this.satt(o, this.ga(o, d.x, d.z, 1.4, 'ga'), 0)
      yield () => o.framme
      o.syns = false
    }
  }
  *#besokarna(): Manus {
    const r = slump(4711), fickor = new Map<string, Resa>(), upptagna = new Set<number>()
    for (;;) {
      yield () => this.tid > this.#nasta && this.#ledigt() && this.besok.some((b) => !b.syns)
      this.#nasta = this.tid + mellan(r, 40, 90) * (this.nyar ? 5 : 1)
      const b = this.besok.find((q) => !q.syns)!, hall: Hall = r() < 0.6 || this.lastare.syns ? 'medurs' : 'moturs', k = this.#varv[hall], nr = val(r, hall === 'medurs' ? [16, 18, 20, 50, 60, 70] : [3, 5, 0]), stannar = r() < 0.55 && nr in PARK && ![...upptagna].some((q) => Math.abs(q - nr) < 3) // den som svänger in får inte bli stående för grannens besök som ska ut
      if (this.bilar.some((q) => q.syns && q !== b && q.matt.langd > 3 && langd(q.x - k.x[0], q.z - k.z[0]) < 25)) { this.#nasta = this.tid + 6; continue }
      // En annan bil än förra gången, om det finns någon
      const ledig = this.#sorter.map((_, i) => i).filter((i) => i !== b.sort && this.farKora(i) && !this.besok.some((q) => q !== b && q.syns && q.sort === i))
      if (ledig.length) { b.sort = val(r, ledig); b.sattMatt(this.#sorter[b.sort]) }
      b.syns = true; b.moturs = hall === 'moturs'; this.#bokade.add(b)
      this.#notera('besöksbil')
      if (stannar) {
        const nyckel = `${b.sort} ${nr}`, f = husram(nr)!, h = PARK[nr], p = f(h, 0.9 + b.matt.langd / 2 + b.bakaxel)
        let F = fickor.get(nyckel)
        if (!F) fickor.set(nyckel, (F = this.#stopp(k, { nr, x: p[0], z: p[1], in_: husut(nr) + Math.PI }, 4.7, 6.2)))
        // En lång bil kommer inte in på en kort uppfart, eller blir stående med bakdelen ute på gatan (den stannar upp till tre decimeter för tidigt), så den kör förbi
        if (F.ivag.snavast < b.matt.hjulbas * 1.35 || [-1, 1].some((s) => motKanten(...f(h + (s * b.matt.bredd) / 2, 1.2 + b.matt.langd)) < 0)) { this.#manus.push({ steg: 0, m: this.#forbi(b, k) }); continue }
        upptagna.add(nr)
        this.#manus.push({ steg: 0, m: this.#paBesok(b, F, r, () => upptagna.delete(nr)) })
      } else this.#manus.push({ steg: 0, m: this.#forbi(b, k) })
    }
  }
  *#forbi(b: Bil, k: Kurva): Manus { yield* this.#kor(b, this.#resa(k, 6.2)); b.syns = false; this.#notera('besöksbil ut') }
  *#paBesok(b: Bil, F: Resa, r: Slump, ledig: () => void): Manus {
    yield* this.#kor(b, F.in_)
    this.#notera('besök parkerar')
    yield mellan(r, 45, 130)
    yield () => this.#ledigt() && !(b.moturs && this.lastare.syns)
    yield* this.#kor(b, F.ut)
    ledig()
    b.syns = false; this.#notera('besöksbil ut')
  }

  // --- Varje bild ----------------------------------------------------------------------------------------------------------------------------
  #klar(s: Steg, dt: number, v: Varelse | null): Steg | null {
    if (typeof s === 'number') return s - dt > 0 ? s - dt : null
    if (s === 'framme') return !v || v.framme ? null : s
    return s() ? null : s
  }

  stega(dt: number, kamera: Kamera) {
    dt = Math.min(dt, 0.25)
    if (dt <= 0) return
    this.#aker(dt, kamera)
    Object.assign(this.kamera, kamera)
    const n = Math.ceil(dt / 0.07)
    for (let i = 0; i < n; i++) this.#steg(dt / n)
  }
  #steg(dt: number) {
    this.tid += dt; this.#bild++; this.#dt = dt
    this.nyar?.stega(dt)
    this.kaffe?.stega(dt)
    this.sokare.stega(Math.max(60, Math.round(19200 * dt))) // lika mycket letande per sekund hur fort skärmen än ritar
    // Trafiken
    for (let i = 0; i < this.#manus.length; i++) {
      const q = this.#manus[i], s = this.#klar(q.steg, dt, null)
      if (s !== null) { q.steg = s; continue }
      const nu = q.m.next()
      if (nu.done) this.#manus.splice(i--, 1)
      else q.steg = nu.value
    }
    let antal = 0
    const H = this.#hinder
    for (const v of this.alla) if (v.syns && v.y === null) { const h = H[antal++]; h.x = v.x; h.z = v.z; h.r = v.k.r; h.lat = v === this.sigge && v.framme && v.vikt < 4 ? 1.05 : 0.34; h.vem = v }
    // Varje del av en bil blir en rad cirklar längs dess längsta sida
    for (const b of this.bilar) if (b.syns) for (const d of b.delar) {
      const langs = d.l >= d.b, r = langs ? d.b : d.l, l = (langs ? d.l : d.b) - r * 0.84, n = Math.min(5, Math.ceil((langs ? d.l : d.b) / r)), s = langs ? d.s : d.c, c = langs ? d.c : -d.s
      for (let i = 0; i < n; i++) { const h = H[antal++], u = n > 1 ? l * ((2 * i) / (n - 1) - 1) : 0; h.x = d.x + s * u; h.z = d.z + c * u; h.r = r; h.lat = b.igang ? 0.2 : 0.1; h.vem = b }
    }
    this.#antal = antal
    this.#trangt(KORS, true); this.#trangt(UTE, true); this.#trangt(SMAL, this.lastare.syns && langd(this.lastare.x - SMAL.x, this.lastare.z - SMAL.z) < 12)
    for (const b of this.bilar) {
      if (!b.syns) continue
      if (b.igang && this.#bild % 10 === 0) this.#mote(b)
      if (b.igang) b.se(H, antal, this.#zoner)
      if (b.igang && this.nyar?.haller(b)) { b.fri = Math.min(b.fri, (b.v * b.v) / 5); b.stoppadAv = null } // stannar till och tittar
      b.stega(dt, this.#fragor.get(b) ?? this.#fraga(b), this.#slappare.get(b)!)
      if (!b.igang) this.#slapp(b)
      if (b.stoppadAv instanceof Varelse) this.#stoppar(b, b.stoppadAv)
      // Någon står parkerad med rumpan ute i gatan: kör runt om det går
      else if (b.stoppadAv instanceof Bil && !b.stoppadAv.igang && b.vantat > 1.5 && !b.sidan.ut && this.#bild % 30 === 0 && this.#runt(b, b.stoppadAv)) this.#notera('runt en bil')
      this.#lada(b)
    }
    if (this.nissar.length) this.#radda()
    if (this.#bild % 16 === 0) this.#moten()
    for (let i = 0; i < this.alla.length; i++) {
      const v = this.alla[i]
      if (!v.syns && !v.manus) continue
      // Långt bort räknas den var fjärde bild
      v.skuld += dt
      if ((this.#bild + i) & 3 && langd(v.x - this.kamera.x, v.z - this.kamera.z) + Math.max(0, this.kamera.y - 20) > 120) continue
      const d = v.skuld
      v.skuld = 0
      // På nyår springer nissarna ofta och fort: då delas ett långt steg, så att ingen hamnar i en vägg eller i en kompis
      const n = this.nyar && v.hang && !v.fard && !v.hang.igang ? Math.ceil(d / 0.09) : 1
      for (let j = 0; j < n; j++) this.#lev(v, d / n)
    }
    if (this.lage === 'dag') this.#luften(dt)
    this.klippregi?.stega(dt)
  }
  /** Möter någon lastaren på infarten saktar den in och håller ut åt höger: plogen är bredare än filen. */
  #mote(b: Bil) {
    const t = this.lastare, e = b.ben
    // Bara på infarten: runt själva slingan kör alla åt samma håll så länge lastaren är här
    if (b === t || !t.syns || !t.igang || !e || e.bak || e.zon || b.sidan.ut || b.z < 48 || t.z < 60 || Math.cos(b.yaw - t.yaw) > -0.5) return
    const S = Math.sin(b.yaw), C = Math.cos(b.yaw), l = (t.x - b.x) * S + (t.z - b.z) * C, ut = (t.x - b.x) * C - (t.z - b.z) * S
    if (l < 8 || l > 34 || Math.abs(ut) > 9 || b.s + 26 > e.till) return
    Object.assign(b.sidan, { fran: b.s, till: b.s + l * 0.55 + 14, ut: 0.45, in: 7, ton: 7, fart: 3 })
    for (let s = b.s; s < b.sidan.till; s += 1) { const p = b.pose(s), x = p.x - Math.cos(p.yaw) * b.halva, z = p.z + Math.sin(p.yaw) * b.halva; if (this.falt.fritt(x, z) < 0.3) { b.sidan.ut = 0; return } }
  }
  #fragor = new Map<Bil, (z: Zon) => boolean>()
  #slappare = new Map<Bil, () => void>()
  #fraga(b: Bil) { const f = this.#far2(b); this.#fragor.set(b, f); this.#slappare.set(b, () => this.#slapp(b)); return f }
  /** Bilar som står still är hinder för den som letar väg, och en uppfart som någon svänger in på räknas som upptagen redan då. */
  #lada(b: Bil) {
    const e = b.ben, in_ = e?.zon && !e.bak && !b.nasta ? e : null, t = b.syns && (b.v < 0.02 || in_) ? (this.#lador.get(b) ?? 0) + this.#dt : 0, L = this.falt.bilar
    this.#lador.set(b, t)
    let har: Lada | null = null
    for (const q of L) if (q.vem === b) har = q
    if (har && (!t || (in_ && !har.dit))) { for (let j = L.length; j--;) if (L[j].vem === b) L.splice(j, 1); har = null }
    if (har || !(in_ || t > 1.2)) return
    const D = b.delar.map((d) => ({ ...d, dit: !!in_ }))
    if (in_) b.lador(b.pose(in_.till), D)
    L.push(...D)
    // Den som var på väg igenom får leta en ny väg
    for (const v of this.alla) {
      if (v.fraga) { this.#sok(v); continue }
      if (!v.syns || !v.vag || v.framme || v.rakt) continue
      let x = v.x, z = v.z
      for (let k = v.i; k < v.vag.length / 2; k++) { const a = v.vag[k * 2], c = v.vag[k * 2 + 1]; if (langd(a - b.x, c - b.z) < 20 && !this.falt.rakt(x, z, a, c, v.k.vana.r - 0.06)) { v.vag = null; this.#sok(v); break } x = a; z = c }
    }
  }
  #stoppar(b: Bil, v: Varelse) {
    if (b.fri > 9) return
    if (this.lage === 'dag' && b.vantat > (!v.framme && v.tappat > 4 ? 10 : 40) && v.vikt < 4 && v.y === null && !v.rakt) { this.satt(v, this.#smiter(v, b), 4); return }
    if (v === this.sigge) { if (v.vikt < 2 && b.v < 0.4 && b.fri < 2 && v.framme && v.y === null) this.satt(v, this.#moterBil(b), 2) }
    else if (v.vikt < 3 && v.framme && this.tid > v.hoger && b.v < 3) { v.hoger = this.tid + 4; this.satt(v, this.#undan(v, b), 3) }
  }
  /** Stod i vägen: hoppar undan och fortsätter med sitt. */
  *#undan(v: Varelse, b: Bil): Manus {
    const p = this.#ur(v, b)
    v.gor = 'undan'; this.#notera('undan')
    yield* this.#urVagen(v, p, v.k === KROPP.folk ? 2 : 3, v.k === KROPP.folk ? 'ga' : 'spring')
    if (this.#instangd(v, b)) return
    yield* this.gor(v, 'sta', 1.5, { x: b.x, y: hojd(b.x, b.z) + 0.8, z: b.z })
    this.#omigen(v)
  }
  #omigen(v: Varelse) {
    const l = this.lag.find((q) => q.medlemmar.includes(v))
    v.stilla = 'sta'
    if (this.nyar?.omigen(v)) return
    if (l) this.satt(v, this.#nissen(l, l.medlemmar.indexOf(v)), 0)
    else if (v === this.vegas) this.satt(v, this.#vegas(false), 0)
    else if (v === this.katt12) this.satt(v, this.#katt12(), 0)
    else if (v === this.sigge) this.satt(v, this.#sigge(), 0)
    else if (v === this.skottare) this.satt(v, this.#pa7(), 0)
    else if (v === this.forare) this.satt(v, this.nyar ? this.nyar.johnny(this.#fikaplats) : this.#fikar(this.#fikaplats), 0)
  }
  /** Fick luften från lövblåsen på sig: springer undan med vinden, sätter sig och blänger, och tvättar sig noga. */
  *#puffad(v: Varelse): Manus {
    const m = this.skottare, a = mot(m.x, m.z, v.x, v.z)
    let p: Punkt | null = null
    for (const d of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) { const q = this.falt.plats(v.x + Math.sin(a + d) * 5, v.z + Math.cos(a + d) * 5, 0.34, 1); if (q && this.falt.rakt(v.x, v.z, q.x, q.z, 0.3)) { p = q; break } }
    v.gor = 'blåst'; v.stilla = 'sta'; this.#notera('katt i blåsten')
    if (p) yield* this.ga(v, p.x, p.z, 4.2, 'spring', mot(p.x, p.z, m.x, m.z))
    yield* this.gor(v, 'sitt', mellan(v.slump, 2.5, 4), { x: m.x, y: hojd(m.x, m.z) + 1.5, z: m.z }); yield* this.gor(v, 'tvatta', mellan(v.slump, 3, 6))
    this.#omigen(v)
  }
  /** Hör han en bil och är nära gatan går han gärna och sätter sig mitt i den. */
  *#satterSig(b: Bil): Manus {
    const v = this.sigge, p = slingnara(v.x, v.z), s = mellan(v.slump, -0.4, 0.4), x = p.x + Math.cos(p.rikt) * s, z = p.z - Math.sin(p.rikt) * s
    yield* this.ga(v, x, z, 1.5, 'ga', mot(x, z, b.x, b.z))
    if (!v.missade) { this.#notera('sigge sätter sig för en bil'); yield* this.#sitterPaVagen(v, mellan(v.slump, 20, 40)) }
    this.satt(v, this.#sigge(), 0)
  }
  /** Det som händer mellan två: katterna hälsar, Vegas får syn på lastaren eller Sigge. */
  #moten() {
    const { sigge: s, katt12: k, vegas: v, lastare: t } = this
    if (this.lopp || this.nyar) return
    if (this.blas.styrka > 0.6) for (const q of [s, k, v]) {
      const B = this.blas, x = q.x - B.x, z = q.z - B.z, l = x * B.dx + z * B.dz
      if (q.syns && !q.vikt && q.y === null && this.skottare.y === null && l > 0 && l < 3 && Math.abs(x * B.dz - z * B.dx) < 0.45 + l * 0.5) this.satt(q, this.#puffad(q), 1)
    }
    if (s.syns && !s.vikt && !k.vikt && this.tid > this.#halsade && s.avst(k) < 7.5 && this.falt.gata(s.x, s.z) > 0.8 && this.falt.gata(k.x, k.z) > 0.8 && this.falt.fritt(s.x, s.z) > 0.9) { // inte med nosen i häcken
      this.#halsade = this.tid + 110
      this.sand(s, s.x, s.z, 1); s.stilla = 'sta'
      this.satt(k, this.#halsa(k, s, true, () => this.#katt12()), 1); this.satt(s, this.#halsa(s, k, false, () => this.#sigge()), 1)
    }
    if (!s.vikt && this.tid > s.hoger && s.gor !== 'vagen' && s.gor !== 'bil') for (const b of this.bilar) {
      if (!b.igang || b === this.ladcykel || b.v < 3 || b.x < -100) continue
      // Bara den som kommer på gatan utanför, i endera filen: räknat från mitten, för gatan är olika bred
      const d = s.avst(b), g = this.falt.gata(s.x, s.z), m = slingnara(s.x, s.z)
      if (d < 26 || d > 62 || g < 0 || g > 7 || this.#vagar(b, s.x, s.z, d + 12) > langd(m.x - s.x, m.z - s.z) + 1.75) continue
      s.hoger = this.tid + 50
      if (s.slump() < 0.8) this.satt(s, this.#satterSig(b), 0)
      break
    }
    if (!v.vikt && t.syns && t.igang && v.avst(t) < 48 && langd(v.x - HEM66[0], v.z - HEM66[1]) < 14 && this.#jobbar) this.satt(v, this.#vegasLastare(), 1)
    else if (!v.vikt && s.syns && v.avst(s) < 7 && this.tid > v.omkring) { v.omkring = this.tid + 45; this.#notera('vegas ser sigge'); this.satt(v, this.#vegasStirrar(s), 1) }
  }

  #lev(v: Varelse, dt: number) {
    // Stannar upp och tittar mot en smäll: manuset får vänta
    if (this.tid < v.paus && !v.fard) { this.nyar!.stannarUpp(v, dt); return }
    if (v.manus) {
      const s = this.#klar(v.steg, dt, v)
      if (s !== null) v.steg = s
      else { const m = v.manus, nu = m.next(); if (v.manus === m) { if (nu.done) v.manus = null; else v.steg = nu.value } }
    }
    const R = v.ror, H = v.hang
    // I fönstret: stilla på sin punkt tills den har landat, vad manuset än vill
    if (H?.igang) { H.vanta = this.#pavag(v); H.stega(dt); R.fart = R.svang = 0; R.hallning = H.igang ? 'hanga' : 'sta'; this.#blick(v, dt); return }
    if (v.fard) { if (v.fard()) v.fard = null; this.#vrid(v, dt, 5); R.hallning = v.stilla; this.#blick(v, dt); return }
    if (v.rakt) { R.fart = 0; this.#vrid(v, dt, 4); R.hallning = v.stilla; this.#blick(v, dt); return }
    this.#flytta(v, dt)
    this.#blick(v, dt)
  }
  /** Vrider sig på stället mot slutriktningen. */
  #vrid(v: Varelse, dt: number, takt: number) {
    const d = v.slutyaw === null ? 0 : vinkel(v.slutyaw - v.yaw), w = klamp(d * 4, -takt, takt)
    if (v.slutyaw !== null && Math.abs(d) < 0.02) v.slutyaw = null
    v.ror.svang += klamp(w - v.ror.svang, -dt * 20, dt * 20)
    v.yaw = vinkel(v.yaw + v.ror.svang * dt)
  }
  #flytta(v: Varelse, dt: number) {
    const R = v.ror, F = this.falt, w = v.vag, acc = v.k.acc
    if (!w || v.framme) {
      // Stilla, eller väntar på svar om vägen
      R.fart = Math.max(0, R.fart - acc * 1.8 * dt)
      if (v.snurr) { R.fart = 0.5; R.svang += klamp(v.snurr - R.svang, -dt * 16, dt * 16); v.yaw = vinkel(v.yaw + R.svang * dt) } else this.#vrid(v, dt, 2.6)
      const b = v.framme ? this.#iBil(v) : null
      if (R.fart > 0.01 || b) this.#fram(v, dt)
      if (b && (v.klamd += dt) > 0.15) { v.klamd = 0; this.satt(v, this.#undan(v, b), 3) } else if (!b) v.klamd = 0
      // Står två för nära varandra tar den ene ett steg åt sidan
      if (v.framme && (this.#bild + ((v.k.r * 100 + v.x) | 0)) % 20 === 0) for (const o of this.alla) if (o !== v && o.syns && o.y === null && o.framme && v.avst(o) < v.k.r + o.k.r - 0.03) { this.#maka(v, v.x, v.z); break }
      R.hallning = v.snurr ? 'ga' : R.fart > 0.25 && !v.snurr ? v.gang : v.framme ? v.stilla : v.gang === 'blas' ? 'blas' : 'sta'
      return
    }
    const n = w.length / 2
    // Nästa hörn, eller det efter om det syns härifrån
    while (v.i < n - 1 && (langd(w[v.i * 2] - v.x, w[v.i * 2 + 1] - v.z) < 0.3 + R.fart * 0.12 || (!this.lopp && (this.#bild + v.k.r * 100) % 5 < 1 && F.rakt(v.x, v.z, w[v.i * 2 + 2], w[v.i * 2 + 3], v.k.vana.r) && langd(w[v.i * 2 + 2] - v.x, w[v.i * 2 + 3] - v.z) < langd(w[v.i * 2 + 2] - w[v.i * 2], w[v.i * 2 + 3] - w[v.i * 2 + 1]) + 0.6))) v.i++
    const tx = w[v.i * 2], tz = w[v.i * 2 + 1]
    let kvar = langd(tx - v.x, tz - v.z)
    const narmast = kvar
    for (let i = v.i + 1; i < n; i++) kvar += langd(w[i * 2] - w[i * 2 - 2], w[i * 2 + 1] - w[i * 2 - 1])
    let d = vinkel(mot(v.x, v.z, tx, tz) - v.yaw)
    if (kvar < 0.1 + R.fart * 0.06 || (v.i === n - 1 && kvar < 0.34 && Math.abs(d) > 1.3)) { v.framme = true; R.hallning = v.gang; return }
    // Bilar: stanna vid kanten, eller skynda ur vägen
    let vill = v.vill, bradska = false
    v.vantar = false
    if (F.gata(v.x, v.z) < 1.6 + v.vill * 0.8 || this.#vidUppfart(v)) for (const b of this.bilar) {
      // En bil som redan har stannat för den väntar tills den gått över, och en som står i kö går man förbi: annars kan alla vänta på varandra i en ring
      if (!b.syns || !b.igang || v.avst(b) > 34 || (b.v < 0.2 && (b.stoppadAv === v || b.vantat > 2))) continue
      const h = this.#bilfara(v, b, d, narmast)
      if (h === 1 && !(v === this.sigge && b.v < 0.3)) v.vantar = true
      if (h === 2 && v !== this.sigge) bradska = true
    }
    if (bradska) { v.vantar = false; vill = Math.max(vill, v.k === KROPP.folk ? 2.2 : 3.6) }
    if (v.vantar) vill = 0
    // Andra i vägen: håll undan åt sidan
    let hall = 0
    const S = Math.sin(v.yaw), C = Math.cos(v.yaw), langt = 0.9 + R.fart * 0.5, m = this.#mitt
    for (const o of this.alla) {
      if (o === v || !o.syns || o.y !== null) continue
      const ut = this.#kroppen(o, v.x, v.z)
      // För en människa som är på väg någonstans väjer de små i god tid, och stannar hellre än att springa in i benen
      const x = m.x - v.x, z = m.z - v.z, stor = o.k === KROPP.folk && v.k !== KROPP.folk && o.ror.fart > 0.5, nar = stor ? langt + 1.1 : langt
      if (Math.abs(x) > nar || Math.abs(z) > nar) continue
      const l = x * S + z * C, t = x * C - z * S, plats = v.k.r + o.k.r + (stor ? 0.3 : 0.16)
      if (stor && l > -0.05 && l < plats + 0.6 && Math.abs(t) < plats) vill = 0
      if (l > -0.05 && l < nar && Math.abs(t) < plats && kvar > l - 0.25) { const a = ut ? m.ux * C - m.uz * S : 0; hall += (Math.abs(a) > 0.25 ? Math.sign(a) : t >= 0 ? -1 : 1) * (1.15 - l / nar) * 1.1; if (l < plats + 0.12) vill = Math.min(vill, 0.5) }
    }
    for (const q of F.bilar) {
      const x = q.x - v.x, z = q.z - v.z, l = x * S + z * C, t = x * C - z * S
      if (l > -1 && l < q.l + 1.3 && Math.abs(t) < q.b + 0.5 && langd(x, z) < q.l + 1.4 && kvar > 1) hall += (t >= 0 ? -1 : 1) * 0.25
    }
    d = vinkel(d + klamp(hall, -1.2, 1.2))
    const sno = v.k.sno, svang = klamp(d * 4.2, -sno, sno)
    R.svang += klamp(svang - R.svang, -dt * 26, dt * 26)
    v.yaw = vinkel(v.yaw + R.svang * dt)
    vill = Math.min(vill * (1 - 0.86 * mjuk((Math.abs(d) - 0.35) / 1)), Math.sqrt(2 * acc * 0.8 * Math.max(0, kvar - 0.05)) + 0.12)
    // Vid ett skarpt hörn: sakta in så att svängen ryms
    if (v.i < n - 1 && R.fart > 1.6) { const a = Math.abs(vinkel(mot(tx, tz, w[v.i * 2 + 2], w[v.i * 2 + 3]) - mot(v.x, v.z, tx, tz))); if (a > 0.5) vill = Math.min(vill, Math.sqrt(1.4 * 1.4 + 2 * acc * narmast)) }
    R.fart += klamp(vill - R.fart, -acc * 1.7 * dt, acc * dt)
    this.#fram(v, dt)
    R.hallning = R.fart < 0.12 ? (v.vantar ? 'spana' : v.gang === 'skotta' || v.gang === 'blas' ? v.gang : 'sta') : v.gang === 'spring' && R.fart < 1.5 && v.k !== KROPP.nisse ? 'ga' : v.gang
    // Har den kört fast? Ny väg, och till slut ett nytt mål
    if (v.vantar) return
    v.segt += dt; v.restid += dt; v.tappat += dt; if (kvar > v.resa) v.resa = kvar
    if (kvar < v.minst - 0.1) { v.minst = kvar; v.tappat = 0 }
    if (v.segt > 1) {
      // Den som studsar mot ett hörn rör sig hela tiden men kommer aldrig fram: då får det räcka där den är
      if ((kvar < 1.5 && v.tappat > 4) || v.restid > 4 + (2.5 * v.resa) / Math.max(0.4, v.vill)) { v.framme = v.missade = true; this.#notera('fast', v) }
      else if (v.kvarForra - kvar >= 0.12) v.omtag = 0
      else if (kvar < 0.65) v.framme = true // nära nog, någon står där
      else if (v.omtag++ > 4) { v.framme = v.missade = true; this.#notera('fast', v) }
      else if (this.nyar && v.hang && v.omtag > 1 && this.#backar(v, tx, tz)) v.omtag = 0
      else if (!this.#maka(v, tx, tz) && v.omtag > 1) { v.vag = null; this.#sok(v, this.nyar ? this.sokare.utvag(v.x, v.z, v.malPunkt.x, v.malPunkt.z, v.k.vana.r, 0.17) : null) } // på nyår först ett kliv ut från knuten den har fastnat på
      v.segt = 0; v.kvarForra = kvar
    }
  }
  /** Två nissar möts där bara en ryms, och båda ska fram: den ene backar till närmaste ställe där de går förbi varandra, och väntar där. Bara på nyår, då de springer om varandra mest. */
  #backar(v: Varelse, tx: number, tz: number): boolean {
    const F = this.falt, i = this.nissar.indexOf(v), o = this.nissar.find((q, k) => k < i && !q.framme && !q.fard && q.vag && v.avst(q) < 1.2 && (q.vag[q.i * 2] - q.x) * (tx - v.x) + (q.vag[q.i * 2 + 1] - q.z) * (tz - v.z) < 0)
    if (!o) return false
    const bak = mot(tx, tz, v.x, v.z)
    for (let s = 0.5; s < 3.2; s += 0.25) for (const d of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.5, -1.5]) {
      const x0 = v.x, z0 = v.z, x = x0 + Math.sin(bak + d) * s, z = z0 + Math.cos(bak + d) * s, forr = v.slutyaw, dit = mot(x0, z0, x, z)
      if (F.fritt(x, z) < 0.5 || !F.rakt(x0, z0, x, z, v.k.r + 0.02) || this.nissar.some((q) => q !== v && langd(q.x - x, q.z - z) < 0.5)) continue
      let t = 0
      v.slutyaw = dit; v.stilla = 'ga'; this.#notera('nisse backar')
      v.fard = () => {
        const u = Math.min(1, ((t += this.#dt) * 1.1) / s)
        v.x = x0 + (x - x0) * u; v.z = z0 + (z - z0) * u; v.ror.fart = u < 1 ? 1.1 : 0
        if (u < 1) return false
        v.stilla = 'sta'
        if (t < s / 1.1 + 3 && !o.framme && v.avst(o) < 1.7) return false
        if (v.slutyaw === dit || v.slutyaw === null) v.slutyaw = forr
        return true
      }
      return true
    }
    return false
  }
  /** Någon står i vägen där det är trångt: den makar på sig. */
  #maka(v: Varelse, tx: number, tz: number) {
    for (const o of this.alla) {
      if (o === v || !o.syns || o.y !== null || o.rakt || o.hang?.igang || o.fraga || v.avst(o) > v.k.r + o.k.r + 0.35) continue
      if (!o.framme && o.ror.fart > 0.3) continue
      let bast: Punkt | null = null, d = 1e9
      const l = langd(tx - v.x, tz - v.z) || 1, ex = (tx - v.x) / l, ez = (tz - v.z) / l
      for (let r = 0.4; r < 1.7; r += 0.25) for (let a = 0; a < TVA; a += 0.4) {
        const x = o.x + Math.sin(a) * r, z = o.z + Math.cos(a) * r, u = klamp((x - v.x) * ex + (z - v.z) * ez, 0, l), fri = langd(x - v.x - ex * u, z - v.z - ez * u)
        if (r < d && fri > v.k.r + o.k.r + 0.16 && this.falt.fritt(x, z) > o.k.r + 0.12 && this.falt.gata(x, z) > (o === this.sigge ? -9 : 1) && this.falt.rakt(o.x, o.z, x, z, o.k.r + 0.02)) { d = r; bast = { x, z } }
      }
      if (bast) { this.sand(o, bast.x, bast.z, 1.1, 'ga', o.yaw); this.#notera('makar på sig'); return true }
    }
    return false
  }
  #vidUppfart(v: Varelse) { for (const q of this.#zoner) if (langd(q.z.x - v.x, q.z.z - v.z) < q.z.r + 3) return true; return false }
  /** En bil har parkerat så nära att den som står där måste flytta på sig. */
  #iBil(v: Varelse): Bil | null {
    for (const b of this.bilar) {
      if (!b.syns || b.v > 1.5 || Math.abs(b.x - v.x) > b.matt.langd / 2 + 1.2 || Math.abs(b.z - v.z) > b.matt.langd / 2 + 1.2) continue
      for (const d of b.delar) { const x = v.x - d.x, z = v.z - d.z; if (Math.abs(x * d.s + z * d.c) < d.l + v.k.r && Math.abs(x * d.c - z * d.s) < d.b + v.k.r) return b }
    }
    return null
  }
  readonly #mitt = { x: 0, z: 0, ux: 0, uz: 0 }
  /**
   * Var o är, sett från x, z: `#mitt.x` och `.z`. Den som är på väg upp i ett fönster tar upp hela vägen från sin plats in till väggen, så att ingen springer in under den.
   * Då svarar den true, och `#mitt.ux` och `.uz` pekar ut från väggen.
   */
  #kroppen(o: Varelse, x: number, z: number) {
    const m = this.#mitt, h = o.hang
    m.x = o.x; m.z = o.z
    if (!h?.igang) return false
    m.ux = -Math.sin(h.yaw); m.uz = -Math.cos(h.yaw)
    const u = klamp((o.x - x) * m.ux + (o.z - z) * m.uz, 0, h.vagg)
    m.x -= m.ux * u; m.z -= m.uz * u
    return true
  }
  /** Ett steg framåt, aldrig in i något. */
  #fram(v: Varelse, dt: number) {
    const F = this.falt, s = v.ror.fart * dt, m = this.#mitt
    let x = v.x + Math.sin(v.yaw) * s, z = v.z + Math.cos(v.yaw) * s
    for (const o of this.alla) {
      if (o === v || !o.syns || o.y !== null) continue
      const ut = this.#kroppen(o, x, z), a = x - m.x, b = z - m.z, r = v.k.r + o.k.r, d2 = a * a + b * b
      if (d2 < r * r && d2 > 1e-6) {
        const d = Math.sqrt(d2), u = Math.min(r - d, 0.012 + (1 + v.ror.fart * 1.7) * dt)
        x += (a / d) * u; z += (b / d) * u
        // Runt den som hänger går det bara på utsidan
        if (ut) { const w = 0.004 + (0.5 + v.ror.fart * 0.7) * dt; x += m.ux * w; z += m.uz * w }
        // Är det trångt får nissen som står still också flytta på sig
        else if (d < r - 0.06 && v.hang && o.hang && !o.hang.igang && (o.framme || (this.nyar && o.ror.fart < 0.5))) { const q = 0.8 * dt, ox = o.x - (a / d) * q, oz = o.z - (b / d) * q; if (F.fritt(ox, oz) > o.k.r + 0.02) { o.x = ox; o.z = oz } }
      }
    }
    for (const b of this.bilar) {
      if (!b.syns || b.v > 1.5 || Math.abs(b.x - x) > b.matt.langd / 2 + 1.7 || Math.abs(b.z - z) > b.matt.langd / 2 + 1.7) continue
      for (const e of b.delar) {
        const S = e.s, C = e.c, l = (x - e.x) * S + (z - e.z) * C, t = (x - e.x) * C - (z - e.z) * S, dl = e.l + v.k.r + 0.06 - Math.abs(l), dt_ = e.b + v.k.r + 0.06 - Math.abs(t)
        if (dl <= 0 || dt_ <= 0) continue
        const u = 0.012 + (2 + v.ror.fart * 1.3) * dt // fortare än den springer, annars hinner den in i plåten
        if (dt_ < dl) { const q = Math.min(dt_, u) * Math.sign(t || 1); x += C * q; z -= S * q } else { const q = Math.min(dl, u) * Math.sign(l || 1); x += S * q; z += C * q }
      }
    }
    F.putta(x, z, v.k.r + 0.05, this.#ut)
    { const dx = this.#ut.x - v.x, dz = this.#ut.z - v.z, l = langd(dx, dz), h = 0.02 + (0.5 + v.ror.fart) * dt; if (l > h) { this.#ut.x = v.x + (dx / l) * h; this.#ut.z = v.z + (dz / l) * h; if (F.fritt(this.#ut.x, this.#ut.z) < v.k.r && F.fritt(v.x, v.z) > F.fritt(this.#ut.x, this.#ut.z)) return } }
    // Knuffar väggen in den i någon som står i samma trånga vrå tar den som står ett litet kliv åt sidan
    if (this.nyar && v.hang) for (const o of this.nissar) {
      if (o === v || !o.framme || !o.syns || o.hang?.igang || o.fard) continue
      const a = o.x - this.#ut.x, b = o.z - this.#ut.z, d = langd(a, b)
      if (d < v.k.r + o.k.r - 0.06 && d > 1e-3) { const q = (0.8 * dt) / d; if (F.fritt(o.x + a * q, o.z + b * q) > o.k.r + 0.02) { o.x += a * q; o.z += b * q } }
    }
    // I ett lopp går ingen närmare gatan än en och en halv meter
    if (this.lopp) { const g = F.gata(this.#ut.x, this.#ut.z); if (g < 1.55 && g < F.gata(v.x, v.z)) return }
    v.x = this.#ut.x; v.z = this.#ut.z
  }
  #pb = pose()
  /** 0 = ingen fara, 1 = vänta här, 2 = står redan i bilens väg. */
  #bilfara(v: Varelse, b: Bil, d: number, narmast: number): 0 | 1 | 2 {
    const r = v.k.r, a = v.yaw + d, S = Math.sin(a), C = Math.cos(a), fart = Math.max(v.vill * 0.8, v.ror.fart)
    let krock = false
    for (let t = 0; t <= 4.2; t += 0.35) {
      const l = Math.min(narmast, Math.max(0, t - 0.15) * fart), p = b.om(t, this.#pb)
      if (b.i(p, v.x + S * l, v.z + C * l, r + 0.75, r + 1.2 + b.v * 0.75, r + 0.7)) { krock = true; break }
    }
    if (!krock) return 0
    for (let t = 0; t <= 4.2; t += 0.35) if (b.i(b.om(t, this.#pb), v.x, v.z, r + 0.42, r + 0.6, r)) return 2
    return 1
  }
  #blick(v: Varelse, dt: number) {
    let a = 0, u = 0
    const m = this.tid < v.paus ? v.upp : v.mal, b = v.ror.blick
    if (m) { const d = Math.max(0.3, langd(m.x - v.x, m.z - v.z)); a = klamp(vinkel(mot(v.x, v.z, m.x, m.z) - v.yaw), -1.25, 1.25); u = klamp(Math.atan2(m.y - (v.y ?? hojd(v.x, v.z)) - v.k.ogon, d), -0.6, 0.8) }
    else if (v.ror.fart > 0.3) a = klamp(v.ror.svang * 0.16, -0.5, 0.5)
    const s = 1 - Math.exp(-dt * 5)
    b[0] += (a - b[0]) * s; b[1] += (u - b[1]) * s
  }

  /** Lopp: gatan är kartarnas. Alla utom han på 7 går av vägen, och bilarna är borta. */
  sattLopp(pagar: boolean) {
    if (pagar === this.lopp) return
    this.lopp = pagar
    if (!pagar) { this.borja(); return }
    for (const b of this.bilar) { b.stall(-150, -100, 0); b.syns = false }
    this.#manus = []; this.#zoner = []; this.#bokade.clear(); this.falt.bilar.length = 0
    this.sigge.syns = false; this.sigge.manus = null
    this.forare.syns = this.cyklist.syns = false; this.forare.manus = this.cyklist.manus = null
    for (const v of [this.katt12, this.vegas, ...this.nissar]) {
      if (v.inne) continue // den som sitter inne sitter kvar
      // Den som står på gatan när loppet börjar ställs vid sidan direkt
      // Mitt på ett slagfält kan det vara långt till kanten
      if (this.falt.gata(v.x, v.z) < 1.5) { const p = this.falt.plats(v.x, v.z, 0.36, 16, 1.7); if (p) v.stall(p.x, p.z, v.yaw) }
      this.satt(v, this.#askadare(v), 1)
    }
    this.klippregi?.lopp()
    this.kaffe?.lopp()
    // Han på 7 skottar eller blåser vidare, men inte ända ut till banan
    const s = this.skottare
    if (s.syns && s.y === null && !s.fard) {
      if (this.falt.gata(s.x, s.z) < 1.6) { const p = this.falt.plats(s.x, s.z, 0.36, 9, 1.7); if (p) s.stall(p.x, p.z, s.yaw) }
      this.satt(s, this.#pa7(), 0)
    }
  }
  /** Åskådare: väljer en plats vid kanten på sin sida av gatan och följer kartarna med blicken. */
  *#askadare(v: Varelse): Manus {
    const r = v.slump
    for (let forst = true; ; forst = false) {
      if (!forst || r() < 0.7) for (let n = 0; n < 14; n++) {
        const p = slingpunkt(r()), s = (r() < 0.5 ? -1 : 1) * mellan(r, 5.1, 6.6), x = p.x + Math.cos(p.yaw) * s, z = p.z - Math.sin(p.yaw) * s
        if (v.avst({ x, z }) > 45 || this.falt.fritt(x, z) < 0.4 || this.falt.gata(x, z) < 1.6 || !this.#far(v, { x, z })) continue
        yield* this.ga(v, x, z, 2.4, 'spring', mot(x, z, p.x, p.z))
        break
      }
      v.gor = 'åskådare'
      const p = slingnara(v.x, v.z)
      v.slutyaw = mot(v.x, v.z, p.x, p.z)
      for (let i = 0; i < 5; i++) { const a = v.slutyaw ?? v.yaw; yield* this.gor(v, v.k === KROPP.nisse ? val(r, ['vinka', 'sta', 'spana', 'anteckna'] as const) : 'sitt', mellan(r, 2, 6), { x: v.x + Math.sin(a + mellan(r, -1, 1)) * 7, y: hojd(v.x, v.z) + 0.5, z: v.z + Math.cos(a) * 7 }) }
      v.stilla = 'sta'
    }
  }

  /** Den nisse som kameran får följa: byts var 40:e sekund mot en som gör något, men inte medan någon tittar på den. */
  foljdNisse(): Varelse | null {
    if (!this.nissar.length) return null
    // På nyår den som är på väg att busa, om ingen redan följer en annan
    if (this.nyar && this.foljs !== 'nisse') { const v = this.nyar.busar(); if (v) { this.#nisse = this.nissar.indexOf(v); this.#nisseTid = this.tid + 8; return v } }
    const nu = this.nissar[this.#nisse], k = this.kamera, ses = nu.syns && (this.foljs === 'nisse' || (langd(k.x - nu.x, k.z - nu.z) < 22 && k.y - hojd(nu.x, nu.z) < 9))
    // En som ska hoppa upp i ett fönster, eller hänger där, får gå före om ingen tittar på den förra. Helst en som inte har hoppat än
    if (!ses && (this.tid > this.#nisseTid || (this.tid > this.#nisseTid - 37 && !snart(nu) && (nu.gor === 'hänger' ? this.nissar.some(snart) : this.nissar.some((v) => v.gor === 'siktar' || v.gor === 'hänger'))))) {
      const kul = (v: Varelse) => (v.syns ? 1 : -9) + (snart(v) ? 7.5 : v.gor === 'hänger' ? 5 : v.gor === 'tittar på' ? 2.6 : v.gor === 'antecknar' || v.gor === 'vinkar' ? 3 : v.gor === 'springer' ? 2.4 : v.gor === 'spanar' ? 2 : 0) + v.slump() - (v === this.nissar[this.#nisse] ? 2 : 0)
      let b = -99
      this.nissar.forEach((v, i) => { const k = kul(v); if (k > b) { b = k; this.#nisse = i } })
      this.#nisseTid = this.tid + 40
    }
    return this.nissar[this.#nisse]
  }
}
/** Siktar på ett fönster, men har inte hoppat än. */
const snart = (v: Varelse) => v.gor === 'siktar' || (!!v.hang?.igang && v.hang.fas < HOPPAR)
/** Portens mitt på husen där en besökare kan parkera, i husets ram. */
const PARK: Record<number, number> = { 3: -3.7, 16: -2.7, 18: -2.7, 50: -3.1, 60: -2.8, 70: -3.1 }
/** Där infarten möter slingan. */
const KORS: Zon = { x: -37.5, z: 35, r: 18.5 }
/** Där infarten möter Kungsgårdsvägen. */
const UTE: Zon = { x: -115, z: 82, r: 11 }
/** Gatan framför 64. */
const SMAL: Zon = (() => { const [x, z] = ur66(22.8, 10.5); return { x, z, r: 9.5 } })()
/** Där Vegas sitter: mellan bilarnas nosar och gatan. */
const HEM66 = ur66(-3.1, 6.35)
/** Uppfarten och gången på 7, där han skottar: där står ingen nisse i vägen. */
const SKOTT7 = (() => { const h = husram(7)!, o = h(0, 0), x = h(1, 0), z = h(0, 1); return { o, x: [x[0] - o[0], x[1] - o[1]], z: [z[0] - o[0], z[1] - o[1]] } })()
/** En punkt i världen till ramen för 7: X längs huset, Z ut mot gatan. */
export function i7(p: Punkt): [number, number] { const { o, x, z } = SKOTT7, a = p.x - o[0], b = p.z - o[1]; return [a * x[0] + b * x[1], a * z[0] + b * z[1]] }
function iSkottet(p: Punkt) { const [X, Z] = i7(p); return X > -6 && X < 10 && Z > -0.2 && Z < 7 }
/** Slingan medurs, 0 till 1. */
const MITT = new Kurva(SLINGA, 1.5)
const mp = { x: 0, z: 0, rikt: 0, krok: 0 }
function slingpunkt(u: number) { MITT.punkt(u * MITT.langd, mp); return { x: mp.x, z: mp.z, yaw: mp.rikt } }
function slingnara(x: number, z: number) { MITT.punkt(MITT.narmast(x, z).s, mp); return mp }
