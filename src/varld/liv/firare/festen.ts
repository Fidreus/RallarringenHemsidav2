/**
 * Vad grannarna på gräset har för sig, sekund för sekund. Ren räkning utan three, så att en hel kväll går att köra i Node (verktyg/firarprov.mjs).
 *   vem     de står på sina platser: fem i ring, två barn med tomtebloss och ett par vid elden. Bara den som tänder går någonstans
 *   gester  varje person har en rad tal 0 till 1 för vad kroppen gör. Figuren (gester.ts) glider mjukt mellan dem
 *   himlen  alla läser tablån: de följer raketen upp, tittar kvar när den slagit ut och räknar ner efter samma klocka
 */
import { AVFYRNING, FEST } from '../../nyar/platser'
import { lage as skottlage, type Tabla } from '../../nyar/tabla'
import type { Igang } from '../../nyar/typer'
import { slump } from '../../slump'

/** Vad kroppen gör, 0 till 1 var. Sådant som läggs senare i raden går före i armarna. */
export const GEST = {
  prata: 0, fickor: 1, frusen: 2, krok: 3, glas: 4, bloss: 5, peka: 6, klappa: 7, oron: 8, jubel: 9, rakna: 10, skal: 11, dricka: 12, kram: 13, //
  bara: 14, tand: 15, // armarna när man bär lådan och tänder
  boj: 16, hopp: 17, skratt: 18, nick: 19, antal: 20
} as const
export type Gest = keyof Omit<typeof GEST, 'antal'>
/** Hur blosset förs: stilla i handen, i cirklar, i åttor eller högt över huvudet. */
export const VEV = { stilla: 0, cirkel: 1, atta: 2, hogt: 3 } as const

export interface Punkt { x: number; y: number; z: number }
type P2 = { x: number; z: number }
export interface Person {
  readonly nr: number
  readonly slag: 'vuxen' | 'barn'
  /** I ringen, vid barnens plats eller i paret vid elden. */
  readonly i: 'ring' | 'barn' | 'par'
  readonly hem: { x: number; z: number; yaw: number }
  x: number; z: number; yaw: number
  /** Meter per sekund framåt, radianer per sekund åt vänster. */
  fart: number; svang: number
  gang: 'sta' | 'ga' | 'spring'
  /** Vart den tittar från kroppens riktning: [åt vänster, uppåt] i radianer. */
  blick: [number, number]
  /** Så mycket av varje gest den vill visa just nu. */
  readonly g: Float32Array
  /** Dit den pekar, och dit glaset förs i en skål. Höjden räknas från marken vid fötterna. */
  readonly peka: Punkt; readonly skal: Punkt
  /** Den den kramar eller håller om. */
  par: Person | null
  /** Hur mycket av tomteblosset som är kvar, 1 till 0. 0 = inget. */
  bloss: number
  vev: number
  /** Meter över marken till ögonen. */
  readonly oga: number
  /** Minus = den är liten, plus = lång. Skalan mot en vuxen på 1,78. */
  readonly skala: number
}
/** En låda i snön där det smäller, eller den som väntar på det. */
export interface Lada extends P2 { slag: 'tarta' | 'fontan'; yaw: number; /** Tiden då stubinen tändes, -1 = inte än. */ tand: number; /** Då den börjar skjuta och slutar. */ fran: number; till: number; syns: boolean }

const TAU = Math.PI * 2
const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const mjuk = (a: number, b: number, v: number) => { const t = klamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const vinkel = (a: number) => { const b = (a + Math.PI) % TAU; return (b < 0 ? b + TAU : b) - Math.PI }
const mot = (a: P2, b: P2) => Math.atan2(b.x - a.x, b.z - a.z)
const avst = (a: P2, b: P2) => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2)
/** 1 mellan b och c, mjukt upp från a och ner till d. */
const fonster = (t: number, a: number, b: number, c: number, d: number) => mjuk(a, b, t) * (1 - mjuk(c, d, t))

/** Ringens mitt: här möts glasen. */
export const RING = { x: FEST.x + 0.2, z: FEST.z + 0.5 } as const
/** Bordet med glas och flaskor, och lådorna med fyrverkerier bredvid. */
export const BORD = { x: FEST.x + 2.75, z: FEST.z - 1.35, yaw: -0.9 } as const
export const ELD = { x: FEST.x - 2.9, z: FEST.z + 0.35 } as const
/** Innanför staketet i gokartens fria körning, som går närmare gräset än banan i ett lopp. */
export const MARSCHALLER: readonly (readonly [number, number])[] = [[2.3, 1.9], [0.2, 4.2], [-1.9, 4.3], [-2.95, -2.4], [-0.9, -5.3], [3.6, -3.9]].map(([x, z]) => [FEST.x + x, FEST.z + z] as const)
/** Där han som tänder plockar upp lådan. */
const LAGRET = { x: BORD.x - 0.72, z: BORD.z - 0.62 }
/** Vägen till avfyrningen: runt renarna, granen och borden vid björken. Provet mäter den mot fältet i vagar.ts. */
export const VAGEN: readonly P2[] = [{ x: -30.1, z: -4.6 }, { x: -31.25, z: -7.8 }, { x: -31.35, z: -10.4 }, { x: -29.35, z: -13.5 }, { x: -28.95, z: -16.4 }]
/** De som brukar tända. Andra gången är det nästa. */
const TANDER = [0, 4]
/** Från en plats i ringen, ut bakom de andra och runt dem tills det är fri väg mot målet. */
function runtom(fran: P2, till: P2): P2[] {
  const a0 = mot(RING, fran), d = vinkel(mot(RING, till) - a0), n = Math.max(1, Math.ceil(Math.abs(d) / 0.7)), R = 1.85
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (d * i) / n; return { x: RING.x + Math.sin(a) * R, z: RING.z + Math.cos(a) * R } })
}
/** Så långt från lådan står man när man ställer ner den. */
const HOS = 0.62
/** Här ställs lådorna, en i taget. Den äldsta är borta när platsen behövs igen. */
export const LADPLATSER: readonly P2[] = [[0.1, 0.2], [-1.15, 0.75], [1.25, 0.6], [-0.55, -0.75], [0.8, -0.65]].map(([x, z]) => ({ x: AVFYRNING.x + x, z: AVFYRNING.z + z }))
/** Fontänens topp över snön, i meter. */
export const KON = 0.21
/** Sekunder från att stubinen brinner tills det första skottet går. */
export const STUBIN = 6.5
/** Närmare en låda som skjuter får ingen vara. */
export const SAKERT = 7
/** Sekunder tills en tom låda börjar snöa över. Det tar 40 till. */
export const SNOAR = 110
export const NORRUT = mot(FEST, AVFYRNING)

/** Vem som står var, i den ordning de kommer med: lag tar de fyra första, mellan sju, hog alla nio. */
const FOLK: { i: Person['i']; plats: number; langd: number }[] = [
  { i: 'ring', plats: 0, langd: 1.81 }, { i: 'ring', plats: 1, langd: 1.68 }, { i: 'barn', plats: 0, langd: 1.2 }, { i: 'ring', plats: 2, langd: 1.77 }, { i: 'ring', plats: 3, langd: 1.71 }, { i: 'barn', plats: 1, langd: 1.38 }, { i: 'ring', plats: 4, langd: 1.88 }, { i: 'par', plats: 0, langd: 1.66 }, { i: 'par', plats: 1, langd: 1.83 }
]
export const LANGD = FOLK.map((f) => f.langd)
const BARN = [{ x: FEST.x - 1.95, z: FEST.z - 2.5 }, { x: FEST.x - 0.2, z: FEST.z - 3.25 }], PAR = { x: FEST.x - 1.9, z: FEST.z + 2.75 }

type Moment = { slag: 'skal' | 'kram'; t: number; langd: number }
type Steg = 'hamta' | 'lyft' | 'dit' | 'stall' | 'tand' | 'hem' | 'ta plats'
interface Arende { /** Den som är ute. */ vem: Person; steg: Steg; t: number; lada: Lada; av: boolean; vag: P2[]; k: number }
/** Det var och en håller reda på själv. */
interface Sinne { sky: Igang | null; nr: number; till: number; fran: number; p: Punkt; nastaVev: number; blossTid: number; blossLangd: number; tand: number; peka: number; klappa: number; oron: number; vila: number; bas: Gest | null; skratt: number; tittar: Person | null; bryt: number }

export class Fest {
  readonly folk: Person[]
  readonly lador: Lada[] = LADPLATSER.map((p, i) => ({ ...p, slag: 'tarta', yaw: i * 1.3, tand: -1, fran: 0, till: 0, syns: false }))
  tid = 0
  /** Snöns höjd, som bara världen med alla nät vet. Utan den börjar fontänen spruta där tablån tror att marken är. */
  snohojd: ((x: number, z: number) => number) | null = null
  /** Vad som händer, för den som väljer vad kameran ska visa. */
  handelse: 'pratar' | 'skal' | 'bloss' | 'tander' | 'tittar' | 'raknar' | 'tolvslag' = 'pratar'
  /** Han som tänder, medan han är ute. */
  get arende() { return this.#arende }
  readonly #s: Sinne[]
  #r: () => number
  #moment: Moment | null = null
  #arende: Arende | null = null
  #lopp = false
  #tur: Person
  #nastaSkal = 0; #nastaBloss = 0; #nastaArende = 0; #talare = 0; #nastaTal = 0; #plats = 0; #hort = 0; #forra = ''; #efterTolv = 0

  constructor(antal: number, private tabla: Tabla, fro = 4711) {
    this.#r = slump(fro)
    const ring = FOLK.slice(0, antal).filter((f) => f.i === 'ring').length, R = ring < 4 ? 0.72 : 0.88, ut = mot(RING, BORD)
    this.folk = FOLK.slice(0, antal).map((f, nr) => {
      let x: number, z: number, yaw: number
      if (f.i === 'ring') { const a = ut + (f.plats / ring) * TAU + [0, 0.07, -0.05, 0.08, -0.04][f.plats], r = R + [0, 0.04, -0.03, 0.03, 0.02][f.plats]; x = RING.x + Math.sin(a) * r; z = RING.z + Math.cos(a) * r; yaw = mot({ x, z }, RING) } else if (f.i === 'barn') { ({ x, z } = BARN[f.plats]); yaw = mot({ x, z }, { x: RING.x - 0.9 + f.plats, z: RING.z }) } else { const s = f.plats ? 0.235 : -0.235; x = PAR.x + Math.cos(NORRUT) * -s; z = PAR.z + Math.sin(NORRUT) * s; yaw = NORRUT + 0.35 - s * 0.3 }
      const skala = f.langd / 1.78
      return { nr, slag: f.i === 'barn' ? 'barn' : 'vuxen', i: f.i, hem: { x, z, yaw }, x, z, yaw, fart: 0, svang: 0, gang: 'sta', blick: [0, 0], g: new Float32Array(GEST.antal), peka: { x: 0, y: 0, z: 0 }, skal: { x: 0, y: 0, z: 0 }, par: null, bloss: 0, vev: 0, oga: f.langd - 0.12, skala } satisfies Person
    })
    this.#s = this.folk.map(() => ({ sky: null, nr: 0, till: 0, fran: 0, p: { x: 0, y: 0, z: 0 }, nastaVev: 0, blossTid: 0, blossLangd: 1, tand: 0, peka: 0, klappa: 0, oron: 0, vila: 0, bas: null, skratt: 0, tittar: null, bryt: 0 }))
    this.#tur = this.folk[0]
    this.borja()
  }

  /** Alla på sina platser, som när man just har kommit dit: barnen har redan bloss i händerna. */
  borja() {
    this.#arende = null; this.#moment = null; this.#forra = ''
    for (const p of this.folk) { this.#hem(p); p.bloss = 0; p.g.fill(0); const s = this.#s[p.nr]; s.sky = null; s.till = s.tand = s.peka = s.klappa = s.oron = s.skratt = 0 }
    for (const l of this.lador) { l.syns = false; l.tand = -1; l.fran = l.till = 0 }
    this.tabla.avboj('folket') // resten av en tårta försvinner med lådan
    this.#nastaBloss = this.tid + 0.6; this.#nastaSkal = this.tid + 14 + this.#r() * 6; this.#nastaArende = this.tid + 32 + this.#r() * 12; this.#nastaTal = this.tid
    this.#hort = this.tabla.tid
  }
  /** I ett lopp går ingen någonstans: den som är ute står på sin plats igen. */
  lopp(pagar: boolean) {
    this.#lopp = pagar
    if (pagar) this.#avblas()
    this.#nastaArende = Math.max(this.#nastaArende, this.tid + 25)
  }
  /** Den som är ute står på sin plats igen, på en gång. */
  #avblas() { const a = this.#arende; if (!a) return; if (a.lada.tand < 0) a.lada.syns = false; this.#hem(a.vem); this.#arende = null }
  #hem(p: Person) { p.x = p.hem.x; p.z = p.hem.z; p.yaw = p.hem.yaw; p.fart = p.svang = 0; p.gang = 'sta' }
  /** Skjuter någon av lådorna just nu, eller brinner stubinen? */
  get skjuter() { for (const l of this.lador) if (l.tand >= 0 && this.tid < l.till) return l; return null }

  stega(dt: number) {
    this.tid += dt
    const { tid, tabla: T, folk } = this, r = this.#r, kvar = T.kvar, sk = T.skede
    if (sk !== this.#forra) {
      if (kvar !== null && kvar < 0) this.#efterTolv = tid + kvar
      // Den som kommer mitt i programmet får inte kramarna en gång till
      if (sk === 'tolvslag' && tid - this.#efterTolv < 3) { this.#moment = { slag: 'kram', t: tid + 3.6, langd: 6.4 }; this.#nastaSkal = tid + 11.5; this.#nastaBloss = tid + 19 }
      // Sov sidan förbi nedräkningen? Då ska han som tänder inte springa hem mitt i det stora fyrverkeriet
      if (sk === 'tolvslag' && this.#forra !== 'nedrakning') this.#avblas()
      // En repris tömmer kön: lådan som just fick eld skjuter aldrig
      if (T.arRepris) for (const l of this.lador) if (l.tand >= 0 && tid < l.fran) { l.tand = -1; l.till = tid }
      if (sk === 'nedrakning') { this.#moment = null; this.#nastaSkal = tid + 30; for (const p of folk) if (p.slag === 'vuxen') this.#slack(p) }
      this.#forra = sk
    }
    // Sista minuten går ingen iväg, och under det stora programmet står alla på gräset
    const lugnt = (sk === 'vanlig' || sk === 'efter') && (kvar === null || kvar > 75 || kvar < 0) && !T.arRepris
    if (lugnt && !this.#lopp && !this.#arende && !this.#moment && tid > this.#nastaArende && !this.skjuter) this.#ga()
    if (this.#moment && tid > this.#moment.t + this.#moment.langd) this.#moment = null
    if (!this.#moment && tid > this.#nastaSkal && sk !== 'nedrakning' && !(kvar !== null && kvar > 0 && kvar < 22) && this.#arende?.steg !== 'hem' && this.#arende?.steg !== 'ta plats') { this.#moment = { slag: 'skal', t: tid, langd: 8.2 }; this.#nastaSkal = tid + (sk === 'tolvslag' ? 52 : 44) + r() * 36 }
    if (tid > this.#nastaBloss && sk !== 'nedrakning') this.#tandBloss()
    if (tid > this.#nastaTal) { this.#nastaTal = tid + 2.6 + r() * 4.4; this.#talare = Math.floor(r() * folk.length); if (r() < 0.3) for (const p of folk) if (p.slag === 'vuxen' && r() < 0.7) this.#s[p.nr].skratt = tid + 0.3 + r() * 0.4 }
    this.#ljud()
    if (this.#arende) this.#utrett(dt)
    for (const p of folk) this.#stall(p, dt)
    this.#hall()
    const a = this.#arende
    this.handelse = sk === 'nedrakning' ? 'raknar' : sk === 'tolvslag' && tid - this.#efterTolv < 60 ? 'tolvslag' : a && !a.av && a.steg !== 'hem' && a.steg !== 'ta plats' ? 'tander' : this.#moment?.slag === 'skal' ? 'skal' : this.skjuter || sk === 'tolvslag' ? 'tittar' : folk.some((p) => p.bloss > 0) ? 'bloss' : 'pratar'
  }

  // Tomteblossen ---------------------------------------------------------------------------------------------------------------------------
  #slack(p: Person) { p.bloss = 0; this.#s[p.nr].tand = 0 }
  /** Barnen har alltid var sitt, och en eller två vuxna får också. De tänder på varandras, så det går en stund mellan dem. */
  #tandBloss() {
    const { tid, folk } = this, r = this.#r, vuxna = folk.filter((p) => p.slag === 'vuxen' && !(p === this.#arende?.vem || (!this.#arende && p === this.#tur && this.#nastaArende < tid + 40))), n = folk.length > 5 ? 2 + +(this.tabla.skede === 'tolvslag' && folk.length > 7) : 1
    let om = 0.1, langst = 0
    const tand = (p: Person) => { const s = this.#s[p.nr]; if (p.bloss > 0 || s.tand > tid) return; s.tand = tid + om; s.blossLangd = 38 + r() * 14; langst = Math.max(langst, om + s.blossLangd); om += 0.7 + r() * 1.1 }
    for (const p of folk) if (p.slag === 'barn') tand(p)
    for (let i = 0; i < n && vuxna.length; i++) tand(vuxna.splice(Math.floor(r() * vuxna.length), 1)[0])
    this.#nastaBloss = tid + langst + 4 + r() * 16
  }

  // Himlen ---------------------------------------------------------------------------------------------------------------------------------
  /** Nya smällar: den som inte redan följer något tittar dit. En smällare i närheten får alla att rycka till. */
  #ljud() {
    const { tabla: T, tid, folk } = this, r = this.#r
    for (const q of T.smallar) {
      if (q.tid <= this.#hort) continue // tiden och inte numret: en raket med lång väg upp smäller efter den som sköts senare
      const d = Math.hypot(q.x - FEST.x, q.z - FEST.z), nara = q.y < 12 && d < 40
      if (d > 330 || (q.styrka < 0.3 && !nara)) continue
      for (const p of folk) {
        const s = this.#s[p.nr]
        if (s.sky && T.tid - s.sky.start < s.sky.stig + 0.8) continue
        if (r() > (nara ? 0.95 : d < 120 ? 0.85 : 0.6)) continue
        s.sky = null; s.p.x = q.x; s.p.y = q.y; s.p.z = q.z; s.fran = tid + 0.16 + r() * 0.5; s.till = s.fran + 1.5 + r() * 2
        if (nara && r() < 0.5) s.skratt = tid + 0.9 + r() * 0.7
        if (p.slag === 'barn' && (nara || d < 90) && r() < 0.35) s.oron = tid + 2.4
      }
    }
    this.#hort = T.tid
  }
  /** En raket på väg upp som den kan följa med blicken. */
  #valj(p: Person, s: Sinne) {
    const { tabla: T, tid } = this, r = this.#r
    let bast: Igang | null = null, poang = 0.25
    for (const q of T.igang) {
      const t = T.tid - q.start
      if (!q.nr || t < 0.15 || t > q.stig * 0.8 || q.slag === 'smallare' || q.slag === 'snopuff') continue
      const d = Math.hypot(q.x - p.x, q.z - p.z), v = Math.abs(vinkel(mot(p, q) - p.yaw)), w = (d < 45 ? 1.2 : d < 130 ? 0.75 : 0.35) * (1 - v * 0.16) * (0.5 + r()) * (q.slag === 'komet' ? 0.5 : 1)
      if (w > poang) { poang = w; bast = q }
    }
    if (!bast) return
    s.sky = bast; s.nr = bast.nr; s.fran = tid + 0.1 + r() * 0.3; s.till = tid + (bast.start + bast.stig - T.tid) + 1 + r() * 1.6
    if (bast.slag !== 'fontan' && r() < (p.slag === 'barn' ? 0.4 : 0.2) && Math.hypot(bast.x - p.x, bast.z - p.z) < 200) { s.peka = s.till - 0.3 }
  }

  // Han som tänder ----------------------------------------------------------------------------------------------------------------------------
  /** Går iväg med en tårta eller en fontän. */
  #ga() {
    const lada = this.lador[this.#plats], r = this.#r
    this.#plats = (this.#plats + 1) % this.lador.length
    lada.slag = r() < 0.36 ? 'fontan' : 'tarta'; lada.tand = -1; lada.fran = lada.till = 0
    const vem = this.#tur
    this.#slack(vem)
    this.#arende = { vem, steg: 'hamta', t: 0, lada, av: false, k: 0, vag: [...runtom(vem.hem, LAGRET), LAGRET] }
    // Nästa gång är det någon annans tur
    const kan = this.folk.filter((p) => TANDER.includes(p.nr)); this.#tur = kan[(kan.indexOf(vem) + 1) % kan.length]
    // Den gamla lådan på samma plats är undanplockad sedan länge
    lada.syns = false
  }
  /** Följer punkterna i sin väg. Sant när den är framme. */
  #folj(p: Person, a: Arende, fart: number, dt: number, stopp = 0.06) {
    const m = a.vag[a.k], sist = a.k === a.vag.length - 1, d = avst(p, m), fel = vinkel(mot(p, m) - p.yaw)
    if (!sist && d < 0.55) { a.k++; return false }
    if (sist && d < stopp) { p.fart = 0; return true }
    p.svang += (klamp(fel * 4.2, -2.9, 2.9) - p.svang) * (1 - Math.exp(-dt * 10))
    // Bromsar in mot slutet, och svänger man skarpt går det långsamt
    const v = Math.min(fart, sist ? 0.35 + d * 1.7 : 9) * klamp(1.25 - Math.abs(fel) * 0.95, 0.06, 1)
    p.fart += klamp(v - p.fart, -dt * 4.5, dt * 3)
    p.gang = p.fart > 2 ? 'spring' : 'ga'
    const steg = Math.min(p.fart * dt, d)
    if (sist && d < 0.4) { p.x += ((m.x - p.x) / d) * steg; p.z += ((m.z - p.z) / d) * steg } else { p.x += Math.sin(p.yaw) * steg; p.z += Math.cos(p.yaw) * steg }
    p.yaw = vinkel(p.yaw + p.svang * dt)
    return false
  }
  /** Vrider sig på stället. Sant när den står rätt. */
  #vrid(p: Person, vill: number, dt: number, fort = 2.4) {
    const fel = vinkel(vill - p.yaw), v = Math.abs(fel) < 0.05 ? 0 : klamp(fel * 3.2, -fort, fort)
    p.svang += (v - p.svang) * (1 - Math.exp(-dt * 9))
    if (!v && Math.abs(p.svang) < 0.03) p.svang = 0
    p.yaw = vinkel(p.yaw + p.svang * dt)
    p.fart *= Math.exp(-dt * 12); if (p.fart < 0.03) p.fart = 0
    if (!p.fart) p.gang = 'sta'
    return Math.abs(fel) < 0.12
  }
  #till(a: Arende, steg: Steg, vag: P2[] = []) { a.steg = steg; a.t = 0; a.k = 0; a.vag = vag }
  /** Hemvägen från där han är: den närmaste punkten framåt, bordet och sin plats i ringen utifrån. */
  #hemvag(p: Person): P2[] {
    const infart = runtom(p.hem, VAGEN[0]).reverse()
    let k = -1
    for (let i = VAGEN.length - 1; i >= 0; i--) if (p.z < VAGEN[i].z - 0.4) { k = i; break }
    return [...VAGEN.slice(0, k + 1).reverse(), ...infart, { x: p.hem.x, z: p.hem.z }]
  }
  #utrett(dt: number) {
    const a = this.#arende!, p = a.vem, l = a.lada, T = this.tabla, mitt = { x: l.x, z: l.z }, fram = { x: l.x + Math.sin(NORRUT + Math.PI) * HOS, z: l.z + Math.cos(NORRUT + Math.PI) * HOS }
    a.t += dt
    // Det räknas ner, eller någon vill se tolvslaget nu: hem med en gång. Lådan han bär tar han med sig
    const bratt = T.arRepris || T.skede === 'nedrakning' || T.skede === 'tolvslag' || (T.kvar !== null && T.kvar > 0 && T.kvar < 30)
    if (bratt && !a.av && a.steg !== 'hem' && a.steg !== 'ta plats') { a.av = !l.syns && a.steg !== 'hamta'; this.#till(a, 'hem', this.#hemvag(p)) }
    const g = p.g
    switch (a.steg) {
      case 'hamta': if (this.#folj(p, a, 1.2, dt)) this.#till(a, 'lyft'); break
      case 'lyft': this.#vrid(p, mot(p, { x: BORD.x + 0.1, z: BORD.z - 0.75 }), dt); if (a.t > 1.7) this.#till(a, 'dit', [...VAGEN, fram]); break
      case 'dit': if (this.#folj(p, a, 1.35, dt, 0.05) ) this.#till(a, 'stall'); break
      case 'stall':
        this.#vrid(p, mot(p, mitt), dt)
        if (a.t > 1.55 && !l.syns) { l.syns = true; l.yaw = p.yaw }
        if (a.t > 2.3) this.#till(a, 'tand')
        break
      case 'tand':
        this.#vrid(p, mot(p, mitt), dt)
        if (a.t > 1.9 && l.tand < 0) {
          l.tand = this.tid; l.fran = this.tid + STUBIN
          if (l.slag === 'tarta') l.till = l.fran + T.tarta(l.x, l.z, 12 + Math.floor(this.#r() * 8), 'folket', STUBIN); else { const langd = 11 + this.#r() * 5; T.skjut({ slag: 'fontan', x: l.x, y: this.snohojd ? this.snohojd(l.x, l.z) + KON : undefined, z: l.z, fran: 'folket', langd, storlek: 2.6 + this.#r() }, STUBIN); l.till = l.fran + langd }
        }
        if (a.t > 2.25) this.#till(a, 'hem', this.#hemvag(p))
        break
      case 'hem': {
        const kvar = avst(p, p.hem)
        // Springer tills han är på gräset hos de andra, om det inte är bråttom hela vägen
        if (this.#folj(p, a, kvar > 5 || (bratt && kvar > 2) ? 3.1 : 1.5, dt)) this.#till(a, 'ta plats')
        break
      }
      case 'ta plats': p.x += (p.hem.x - p.x) * (1 - Math.exp(-dt * 4)); p.z += (p.hem.z - p.z) * (1 - Math.exp(-dt * 4)); if (this.#vrid(p, p.hem.yaw, dt) && a.t > 0.5) { this.#arende = null; this.#nastaArende = this.tid + 62 + this.#r() * 55 } break
    }
    const nere = a.steg === 'stall' || a.steg === 'tand'
    g[GEST.bara] = a.steg === 'lyft' ? mjuk(0.25, 0.9, a.t) : this.bar ? 1 : 0
    g[GEST.boj] = a.steg === 'lyft' ? fonster(a.t, 0, 0.6, 0.8, 1.6) * 0.45 : nere ? 1 : 0
    g[GEST.tand] = a.steg === 'tand' ? 1 : a.steg === 'stall' && l.syns ? 0.6 : 0
  }

  // Var och en -------------------------------------------------------------------------------------------------------------------------------
  /** Lådan i famnen syns från att den lyfts tills den står i snön. */
  get bar() { const a = this.#arende; return !!a && ((a.steg === 'lyft' && a.t > 0.75) || a.steg === 'dit' || (a.steg === 'stall' && !a.lada.syns) || (a.av && !a.lada.syns && a.steg === 'hem' && a.k < a.vag.length - 1)) }

  #stall(p: Person, dt: number) {
    const { tid, tabla: T, folk } = this, s = this.#s[p.nr], g = p.g, r = this.#r, sk = T.skede, ute = this.#arende?.vem === p, barn = p.slag === 'barn', m = this.#moment, tm = m ? tid - m.t : -1
    // Blosset brinner ner
    if (s.tand > 0) {
      if (tid >= s.tand) {
        if (p.bloss <= 0) { s.blossTid = tid; s.nastaVev = tid + 1.5 + r() * 2; p.vev = VEV.stilla }
        p.bloss = 1 - (tid - s.blossTid) / s.blossLangd
        if (p.bloss <= 0) this.#slack(p)
        else if (tid > s.nastaVev) { const v = T.mangd < 1 ? 0.8 + 0.2 * r() : r(); p.vev = barn ? (v < 0.4 ? VEV.cirkel : v < 0.75 ? VEV.atta : v < 0.88 ? VEV.hogt : VEV.stilla) : v < 0.52 ? VEV.stilla : v < 0.74 ? VEV.hogt : v < 0.88 ? VEV.cirkel : VEV.atta; s.nastaVev = tid + (p.vev === VEV.stilla ? 2 + r() * 3 : 3.5 + r() * 4.5) }
      }
    }
    if (!ute) { g[GEST.bara] = g[GEST.boj] = g[GEST.tand] = 0 }
    // --- Vad den tittar på ---
    if (s.sky && (s.sky.nr !== s.nr || tid > s.till)) s.sky = null
    if (!s.sky && tid > s.till - 0.4 && (sk === 'tolvslag' || this.skjuter || r() < dt * 1.2)) this.#valj(p, s)
    if (s.sky) skottlage(s.sky, T.tid - s.sky.start, s.p)
    const skalar = m?.slag === 'skal' && tm > 0 && !ute, kramas = m?.slag === 'kram' && tm > 0 && tm < m.langd, iTid = tid >= s.fran && tid < s.till, himmel = iTid && !(skalar && tm < 5.6) && !kramas
    let vill = p.hem.yaw, tx = RING.x, ty = 1.5, tz = RING.z, mal = 0 // mal = hur mycket den tittar på (tx, ty, tz)
    const a = this.#arende
    if (ute && (a!.steg === 'stall' || a!.steg === 'tand' || a!.steg === 'lyft')) { tx = a!.steg === 'lyft' ? BORD.x : a!.lada.x; tz = a!.steg === 'lyft' ? BORD.z : a!.lada.z; ty = 0.3; mal = 0.8 } else if (ute && a!.steg !== 'hem') mal = 0; else if (himmel) { tx = s.p.x; ty = s.p.y; tz = s.p.z; mal = 1 } else if (sk === 'nedrakning' || skalar) { mal = 0.6; if (skalar && tm > 2.2) { const o = this.#motpart(p); if (o) { tx = o.x; ty = o.oga; tz = o.z } mal = 0.9 } } else if (p.bloss > 0 && barn && p.vev !== VEV.hogt) { mal = 0; p.blick[0] += (-0.12 - p.blick[0]) * Math.min(1, dt * 3); p.blick[1] += (0.08 - p.blick[1]) * Math.min(1, dt * 3) } else {
      // Pratet: man tittar på den som talar, och den som talar tittar runt på de andra. Ibland mot den som är ute och tänder
      const ute0 = this.#arende && !ute && this.#arende.steg !== 'hamta' && Math.sin(tid * 0.6 + p.nr * 2.1) > -0.1
      if (tid > s.bryt) { s.bryt = tid + 1.3 + r() * 2.6; const t = folk[this.#talare]; s.tittar = t !== p && r() < 0.75 ? t : folk[Math.floor(r() * folk.length)]; if (s.tittar === p || s.tittar === this.#arende?.vem) s.tittar = null }
      const o = ute0 ? this.#arende!.vem : s.tittar
      if (o) { tx = o.x; ty = o.oga; tz = o.z; mal = 1 }
    }
    if (sk === 'tolvslag' && !skalar && !kramas && tid - this.#efterTolv > 9) vill = p.hem.yaw + vinkel(NORRUT - p.hem.yaw) * 0.72; else if (this.skjuter && tid > this.skjuter.fran - 2 && !skalar) vill = p.hem.yaw + vinkel(NORRUT - p.hem.yaw) * 0.6
    if (himmel) { const u = vinkel(mot(p, s.p) - vill); if (Math.abs(u) > 0.75) vill += u * (s.peka > tid ? 0.95 : 0.62) }
    // --- Kramen: två och två går ett halvt steg mot varandra ---
    p.par = null
    let steg = 0
    if (kramas) { const o = this.#kram(p, tm); if (o) { p.par = o; vill = mot(p.hem, o.hem); tx = o.x; ty = o.oga; tz = o.z; mal = 0.7; steg = klamp((avst(p.hem, o.hem) - 0.38) / 2, 0, 0.4) } }
    else if (skalar && p.i === 'ring' && tm < 3) steg = 0.2 // ett litet steg in i ringen när glasen möts
    const mott = !!p.par || steg > 0
    if (!ute) {
      // Aldrig längre från sin plats än ett halvt steg, och alltid tillbaka
      const nu = (p.x - p.hem.x) * Math.sin(p.yaw) + (p.z - p.hem.z) * Math.cos(p.yaw)
      this.#vrid(p, mott || nu < 0.05 ? vill : p.yaw, dt, skalar || kramas ? 2.2 : 1.5)
      if (mott) {
        // Rakt till punkten framför den andra, annars hamnar man bredvid när man nyss har kramat någon åt ett annat håll. Är det långt att vända sig går man hem så länge
        const klar = Math.abs(vinkel(vill - p.yaw)) < 0.5, mx = p.hem.x + (klar ? Math.sin(vill) * steg : 0) - p.x, mz = p.hem.z + (klar ? Math.cos(vill) * steg : 0) - p.z, l = Math.sqrt(mx * mx + mz * mz), v = Math.min(l * 3.5, 0.6), fram = l > 0.02 ? (mx * Math.sin(p.yaw) + mz * Math.cos(p.yaw)) / l : 0
        p.fart = l > 0.02 ? (fram < -0.3 ? -1 : 1) * Math.max(Math.abs(fram), 0.5) * v : 0
        if (p.fart) { p.x += (mx / l) * v * dt; p.z += (mz / l) * v * dt; p.gang = 'ga' }
      } else {
        const v = klamp(-nu * 3.5, -0.55, 0.6)
        p.fart = Math.abs(nu) < 0.02 ? 0 : v
        if (p.fart) { p.x += Math.sin(p.yaw) * p.fart * dt; p.z += Math.cos(p.yaw) * p.fart * dt; p.gang = 'ga' }
        else { const k = 1 - Math.exp(-dt * 3); p.x += (p.hem.x - p.x) * k; p.z += (p.hem.z - p.z) * k }
      }
      const d = avst(p, p.hem); if (d > 0.4) { p.x += ((p.hem.x - p.x) / d) * (d - 0.4); p.z += ((p.hem.z - p.z) / d) * (d - 0.4) }
    }
    // --- Blicken från kroppens riktning ---
    if (mal > 0) {
      const d = Math.max(0.35, Math.sqrt((tx - p.x) ** 2 + (tz - p.z) ** 2)), b0 = klamp(vinkel(Math.atan2(tx - p.x, tz - p.z) - p.yaw), -1.25, 1.25) * mal, b1 = klamp(Math.atan2(ty - p.oga, d), -0.6, 1.15) * mal, k = 1 - Math.exp(-dt * 7)
      p.blick[0] += (b0 - p.blick[0]) * k; p.blick[1] += (b1 - p.blick[1]) * k
    } else if (!(p.bloss > 0 && barn)) { const k = 1 - Math.exp(-dt * 3); p.blick[0] -= p.blick[0] * k; p.blick[1] -= p.blick[1] * k }

    // --- Gesterna ---
    const T0 = tid - this.#efterTolv, jublar = sk === 'tolvslag' ? T0 < 3.9 || (T0 > 197 && T0 < 200) : sk === 'efter' && T0 < 204
    if (tid > s.vila) { s.vila = tid + 5 + r() * 11; const v = r(); s.bas = barn ? (v < 0.25 ? 'fickor' : v < 0.5 ? 'frusen' : null) : v < 0.45 ? 'fickor' : v < 0.62 ? 'frusen' : null }
    const talar = this.#talare === p.nr && !himmel && sk !== 'nedrakning', glas = !barn && !ute
    g[GEST.prata] = talar && !skalar ? 1 : 0
    g[GEST.fickor] = !ute && s.bas === 'fickor' && !talar ? 1 : 0; g[GEST.frusen] = !ute && s.bas === 'frusen' && !talar ? 1 : 0
    g[GEST.krok] = p.i === 'par' && !kramas && folk.length > 8 ? 1 : 0
    if (g[GEST.krok]) p.par = folk[p.nr === 7 ? 8 : 7]
    g[GEST.glas] = glas ? 1 : 0
    g[GEST.bloss] = p.bloss > 0 ? 1 : 0
    if (s.peka > tid && himmel && ty > 14) { g[GEST.peka] = 1; p.peka.x = tx; p.peka.y = ty; p.peka.z = tz } else g[GEST.peka] = 0
    // Efter en tårta klappar några i händerna
    const l = this.skjuter
    if (l && l.till - tid < 0.2 && s.klappa < tid && r() < 0.05) s.klappa = tid + 2.5 + r()
    g[GEST.klappa] = s.klappa > tid && !ute && (barn ? p.bloss <= 0 : false) ? 1 : 0
    if (barn && (sk === 'tolvslag' ? T0 > 4 : !!l && tid > l.fran) && s.oron < tid && r() < dt * (p.nr === 2 ? 0.16 : 0.07)) s.oron = tid + 2.5 + r() * 4
    g[GEST.oron] = s.oron > tid && !jublar && !skalar && sk !== 'nedrakning' && !ute ? 1 : 0
    g[GEST.jubel] = jublar && !ute ? 1 : barn && skalar && tm > 1.5 && tm < 4 && p.bloss <= 0 ? 0.8 : 0
    g[GEST.rakna] = sk === 'nedrakning' && !ute ? 1 : 0
    // Den som vill ha det lugnare (prefers-reduced-motion drar ner tablån) slipper hoppandet
    g[GEST.hopp] = T.mangd < 1 ? 0 : jublar && !ute && T0 < 100 ? (barn ? 1 : p.nr % 3 === 1 ? 0.75 : 0.35) : sk === 'nedrakning' && barn ? 0.45 : 0
    if (skalar && !barn) {
      const par = p.i === 'par' && folk.length > 8, o = par ? folk[p.nr === 7 ? 8 : 7] : null, mx = o ? (p.hem.x + o.hem.x) / 2 + Math.sin(p.hem.yaw) * 0.46 : RING.x, mz = o ? (p.hem.z + o.hem.z) / 2 + Math.cos(p.hem.yaw) * 0.46 : RING.z, d = Math.max(0.1, avst(p, { x: mx, z: mz }))
      const isar = o ? 0.027 : 0.046 // så långt från mitten att glasen precis rör vid varandra
      p.skal.x = mx + ((p.x - mx) / d) * isar; p.skal.z = mz + ((p.z - mz) / d) * isar; p.skal.y = 1.36
      // In med glasen, klirr, upp igen med blicken på varandra, en klunk och ett nick
      g[GEST.skal] = fonster(tm, 0.25, 1.0, 5.9, 6.8); g[GEST.dricka] = fonster(tm, 3.2, 3.9, 5.2, 5.8); p.skal.y += 0.02 * Math.sin(p.nr)
    } else g[GEST.skal] = g[GEST.dricka] = 0
    this.klirr = skalar ? fonster(tm, 0.9, 1.8, 2.35, 3.0) : this.#moment ? this.klirr : 0
    g[GEST.kram] = p.par && kramas ? fonster(tm % 3.2, 0.55, 1.15, 2.4, 3.0) : 0
    g[GEST.skratt] = s.skratt > 0 && tid > s.skratt && tid < s.skratt + 1.8 && !himmel ? 1 : 0
    g[GEST.nick] = !talar && mal > 0 && !himmel && Math.sin(tid * 0.9 + p.nr * 1.7) > 0.72 ? 1 : 0
  }
  /** 0 till 1: glasen är inne i mitten. */
  klirr = 0
  #motpart(p: Person) { const f = this.folk.filter((o) => o.slag === 'vuxen' && o !== p && o.i === p.i && o !== this.#arende?.vem); return f.length ? f[(p.nr + Math.floor(this.tid * 0.7)) % f.length] : null }
  /** Vem den kramar: två omgångar, så att fler hinner få en kram. Paret kramar varandra båda gångerna. */
  #kram(p: Person, t: number): Person | null {
    if (p.i === 'barn') return null
    if (p.i === 'par') return this.folk.length > 8 ? this.folk[p.nr === 7 ? 8 : 7] : null
    const ring = this.folk.filter((o) => o.i === 'ring'), n = ring.length, i = ring.indexOf(p), o = t < 3.2 ? 0 : 1, j = (i - o + n) % n, k = j ^ 1
    if (k >= n || j >= n) return null
    const v = ring[(k + o) % n]
    return this.#arende && (p === this.#arende.vem || v === this.#arende.vem) ? null : v
  }
  /** Den tomma lådan står kvar i snön några minuter. Sedan har det snöat över den. */
  #hall() { for (const l of this.lador) { if (l.tand >= 0 && this.tid > l.till + 1) l.tand = -1; if (l.syns && l.till && this.tid > l.till + SNOAR + 40) l.syns = false } }

  // Till kameran -------------------------------------------------------------------------------------------------------------------------------
  gor() {
    switch (this.handelse) {
      case 'skal': return 'Grannarna på gräset skålar'
      case 'tander': { const a = this.#arende!; return a.steg === 'tand' ? 'En granne tänder stubinen' : a.lada.slag === 'fontan' ? 'En granne bär ut en fontän' : 'En granne bär ut en tårta' }
      case 'tittar': return 'Grannarna tittar på fyrverkeriet'
      case 'raknar': return 'Grannarna räknar ner'
      case 'tolvslag': return 'Grannarna önskar varandra gott nytt år'
      case 'bloss': return 'Barnen ritar i luften med tomtebloss'
      default: return 'Grannarna står på gräset och pratar'
    }
  }
  intresse() { const h = this.handelse; return h === 'tolvslag' || h === 'raknar' ? 1 : h === 'skal' || h === 'tander' || (h === 'tittar' && this.skjuter) ? 0.9 : h === 'tittar' ? 0.8 : 0.6 }
  upptagen() { const h = this.handelse, l = this.skjuter; return h === 'raknar' || h === 'skal' || h === 'tander' || !!l || (h === 'tolvslag' && this.tid - this.#efterTolv < 14) }
}
