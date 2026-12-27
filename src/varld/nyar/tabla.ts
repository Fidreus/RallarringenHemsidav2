/** Tablån: allt som smäller på nyår, var och när. Ren räkning utan three, så att den går att prova i Node. Se typer.ts för vem som använder den. */
import { hojd } from '../gata/hojd'
import { slump } from '../slump'
import { klocka, narmasteTolvslag, nyttAr } from './klocka'
import { AVFYRNING } from './platser'
import { LANGTBORT, RUNTOM, TRADGARDAR } from './ramper'
import type { Fran, Igang, Skede, Skott, Slag, Small, V3 } from './typer'

/** Så många skott kan vara igång samtidigt. Den som ritar kan sänka det (tabla.tak). */
export const FLEST = 40
/** Sekunder av nedräkning före en repris, och hur långt det stora fyrverkeriet är. */
export const REPRIS = 12, PROGRAM = 200
const EFTER = 1800, ANDRUM = 10

export const FARG = {
  rod: [1, 0.09, 0.05], gron: [0.1, 1, 0.22], bla: [0.12, 0.3, 1], guld: [1, 0.62, 0.2], vit: [1, 0.95, 0.86], lila: [0.62, 0.16, 1], rosa: [1, 0.2, 0.5], turkos: [0.08, 0.85, 0.9], orange: [1, 0.34, 0.06], silver: [0.8, 0.88, 1]
} as const satisfies Record<string, V3>
const FARGER = Object.values(FARG) as V3[]

/** Vanliga mått per slag: [storlek, langd]. */
const VANLIGT: Record<Slag, readonly [number, number]> = {
  pion: [17, 2.2], krysantemum: [20, 2.9], palm: [19, 3.4], vide: [21, 5.2], ring: [15, 2.2], knaster: [16, 3], hjarta: [12, 2.6], komet: [1, 0.6], fontan: [2.4, 9], smallare: [0.8, 0.5], snopuff: [1.6, 1.6]
}
const STYRKA: Record<Slag, number> = { pion: 0.8, krysantemum: 0.9, palm: 0.85, vide: 1, ring: 0.7, knaster: 0.8, hjarta: 0.6, komet: 0, fontan: 0, smallare: 0.16, snopuff: 0.1 }
/** Längre bort än så här (meter) hörs smällen bara som ett dovt muller, och ingen på gatan bryr sig om den. */
const FJARRAN = 300
export const smaller = (s: Slag) => s !== 'komet' && s !== 'fontan'
/** Långsammare och tyngre högre upp: ungefär som en riktig raket. */
const stigtid = (h: number) => 0.55 + Math.sqrt(Math.max(1, h)) * 0.24

/** Det som måste anges. Resten får vanliga värden. */
export type Bestallning = Pick<Skott, 'slag' | 'x' | 'z'> & Partial<Omit<Skott, 'slag' | 'x' | 'z'>>

const ledig = (): Igang => ({ slag: 'pion', fran: 'himlen', x: 0, y: 0, z: 0, mx: 0, my: 0, mz: 0, stig: 1, vag: null, farg: FARG.guld, farg2: FARG.vit, storlek: 1, langd: 1, fro: 0, nr: 0, start: -1e6 })

/** Var raketen är t sekunder efter att den gått iväg: snabb i början, nästan stilla när den smäller. */
export function lage(s: Skott, t: number, ut: { x: number; y: number; z: number }) {
  const u = Math.min(1, Math.max(0, t / s.stig))
  if (s.vag) {
    const n = s.vag.length / 3 - 1, i = Math.min(n - 1, Math.floor(u * n)), f = u * n - i, P = (k: number, a: number) => s.vag![Math.min(n, Math.max(0, k)) * 3 + a]
    const kurva = (a: number) => { const p0 = P(i - 1, a), p1 = P(i, a), p2 = P(i + 1, a), p3 = P(i + 2, a); return p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0))) }
    ut.x = kurva(0); ut.y = kurva(1); ut.z = kurva(2)
    return ut
  }
  const h = 1 - (1 - u) * (1 - u)
  ut.x = s.x + (s.mx - s.x) * (u * 0.6 + h * 0.4); ut.y = s.y + (s.my - s.y) * h; ut.z = s.z + (s.mz - s.z) * (u * 0.6 + h * 0.4)
  return ut
}

type Vantar = { nar: number; s: Bestallning }

export class Tabla {
  /** Sekunder sedan tablån började. */
  tid = 0
  /** Fast antal platser som återanvänds. nr = 0 är en ledig plats. */
  readonly igang: Igang[] = Array.from({ length: FLEST }, ledig)
  /** De senaste smällarna, äldst först. */
  readonly smallar: Small[] = []
  /** Så många samtidigt, sätts av den som ritar. */
  tak = FLEST
  /** Den som bett om mindre rörelse får färre, och gokarten kan be om lugn runt starten. 1 = som vanligt. */
  mangd = 1
  /** Där folk kör gokart får ingen raket skjutas upp: ger närmaste plats som går bra. Sätts av spelet på banor utanför gatan. null = överallt går bra. */
  flytta: ((x: number, z: number) => { x: number; z: number }) | null = null
  skede: Skede = 'vanlig'
  /** Sekunder till tolvslaget, minus efter. null när det är mer än en timme bort. */
  kvar: number | null = null
  /** Året som önskas. */
  ar: number
  #nr = 0
  #ko: Vantar[] = []
  #r: () => number
  #nasta = 4
  #repris = 0 // klockslaget för en repris, 0 = ingen
  #program: { om: number; s: Bestallning }[] | null = null
  #i = 0
  #smallt = new Int32Array(FLEST) // numret på det skott som senast smällde på varje plats. Att bara jämföra tiderna missade ibland en smäll i avrundningen

  constructor(fro = 20270101, private nu: () => number = () => klocka.nu()) { this.#r = slump(fro); this.ar = nyttAr(narmasteTolvslag(nu())) }

  get arRepris() { return this.#repris > 0 }
  /** Sista minuten, siffrorna och önskan: då får världen inte stanna för att byggas om. */
  get raknar() { return this.kvar !== null && this.kvar < 60 && this.kvar > -12 }
  /** Räknar ner och visar det stora fyrverkeriet nu. */
  repris() { this.#repris = this.nu() + REPRIS * 1000; this.#program = null; this.#ko.length = 0 }
  /** Avbryter reprisen. Det som redan är i luften får slockna. */
  stoppaRepris() { this.#repris = 0; this.#program = null; this.#ko.length = 0; this.#nasta = this.tid + 4 }

  /** Skjuter upp något nu, eller om `om` sekunder. Ger skottets nummer, eller 0 om luften är full eller den väntar. */
  skjut(b: Bestallning, om = 0): number {
    if (om > 0) { this.#ko.push({ nar: this.tid + om, s: b }); return 0 }
    const fran = b.fran ?? 'himlen', mark = b.slag === 'fontan' || b.slag === 'smallare' || b.slag === 'snopuff'
    if (this.flytta && !mark) {
      const { x, z } = this.flytta(b.x, b.z)
      if (x !== b.x || z !== b.z) {
        if (fran === 'folket' || fran === 'nisse') return 0 // någon som står där hen står
        b = { ...b, x, z, y: undefined }
      }
    }
    let plats: Igang | null = null, antal = 0
    for (const q of this.igang) if (!q.nr) plats ??= q; else antal++
    if (!plats || (antal >= this.tak && fran !== 'nisse' && fran !== 'malet')) return 0
    const r = slump((b.fro ?? this.#nr * 7919 + 17) >>> 0), [storlek, langd] = VANLIGT[b.slag], y = b.y ?? hojd(b.x, b.z), h = mark ? 0 : 42 + r() * 34
    Object.assign(plats, {
      slag: b.slag, fran, x: b.x, y, z: b.z, mx: b.mx ?? b.x + (mark ? 0 : (r() - 0.5) * 9), my: b.my ?? y + h, mz: b.mz ?? b.z + (mark ? 0 : (r() - 0.5) * 9), vag: b.vag ?? null,
      farg: b.farg ?? FARGER[Math.floor(r() * FARGER.length)], stig: b.stig ?? 1, farg2: b.farg2 ?? FARGER[Math.floor(r() * FARGER.length)], storlek: b.storlek ?? storlek * (0.85 + r() * 0.35), langd: b.langd ?? langd * (0.9 + r() * 0.25),
      fro: b.fro ?? Math.floor(r() * 1e6), nr: ++this.#nr, start: this.tid
    } satisfies Igang)
    plats.stig = b.stig ?? (mark ? (b.slag === 'fontan' ? 0.05 : 1.5) : stigtid(plats.my - y))
    if (b.vag) { const n = b.vag.length; plats.mx = b.vag[n - 3]; plats.my = b.vag[n - 2]; plats.mz = b.vag[n - 1] }
    return plats.nr
  }
  /** En tårta på marken: kometer och små bomber i rad, solfjäder eller rakt upp. Ger hur många sekunder den håller på. */
  tarta(x: number, z: number, antal = 14, fran: Fran = 'folket', om = 0) {
    const r = this.#r, y = hojd(x, z) + 0.3, takt = 0.42 + r() * 0.25, bred = r() < 0.5 ? 0 : 7 + r() * 8, v = r() * Math.PI, a = FARGER[Math.floor(r() * FARGER.length)], b = FARGER[Math.floor(r() * FARGER.length)], slag: Slag = r() < 0.4 ? 'knaster' : r() < 0.6 ? 'pion' : 'krysantemum'
    for (let i = 0; i < antal; i++) {
      const u = antal > 1 ? ((i % 7) / 6 - 0.5) * 2 : 0, sist = i >= antal - 3, h = sist ? 40 : 24 + r() * 8
      this.skjut({ slag: !sist && i % 3 === 2 ? 'komet' : slag, fran, x, y, z, mx: x + Math.cos(v) * u * bred, my: y + h, mz: z + Math.sin(v) * u * bred, farg: i % 2 ? a : b, farg2: i % 2 ? b : a, storlek: sist ? 13 : 7 + r() * 2, langd: sist ? 2.6 : 1.7 }, om + 0.01 + i * takt - (sist ? takt * 0.5 * (i - antal + 3) : 0))
    }
    return antal * takt + 3
  }
  /** Fyrverkeri vid gokartens mål. kraft 0 till 1: en seger får mer. */
  salut(x: number, z: number, kraft = 1) {
    const r = this.#r, n = Math.round(3 + kraft * 8)
    for (let i = 0; i < n; i++) {
      const v = r() * 7, d = 9 + r() * 14
      this.skjut({ slag: (['pion', 'krysantemum', 'ring', 'knaster', 'palm'] as const)[Math.floor(r() * 5)], fran: 'malet', x: x + Math.cos(v) * d, z: z + Math.sin(v) * d, my: hojd(x, z) + 30 + r() * 22, storlek: 10 + r() * 7 }, 0.05 + i * (0.5 - kraft * 0.15) + r() * 0.2)
    }
  }
  /** Tystar det som väntar i kön från någon, till exempel när ett lopp avbryts. */
  avboj(fran: Fran) { this.#ko = this.#ko.filter((v) => (v.s.fran ?? 'himlen') !== fran) }

  /** Hur tätt det smäller runt om, gånger per minut. Efter svensk tid. */
  takt(nu = this.nu()) {
    const d = (nu - narmasteTolvslag(nu)) / 3600e3
    return d >= 0 && d < 0.5 ? 13 : d >= 0.5 && d < 2.5 ? 7 : d < 0 && d > -1 ? 9 : d < 0 && d > -7 ? 6 : 3.4
  }

  stega(dt: number) {
    this.tid += dt
    const nu = this.nu(), riktigt = narmasteTolvslag(nu)
    // Reprisen är slut, eller så har det riktiga tolvslaget hunnit ikapp den
    if (this.#repris && ((nu - this.#repris) / 1000 > PROGRAM + 6 || (riktigt - nu > -5000 && riktigt - nu < 60e3))) this.stoppaRepris()
    const T = (nu - (this.#repris || riktigt)) / 1000, forra = this.skede
    this.kvar = Math.abs(T) < 3600 ? -T : null
    this.ar = nyttAr(this.#repris && riktigt < nu - 48 * 3600e3 ? this.#repris : riktigt)
    this.skede = T > -ANDRUM && T < 0 ? 'nedrakning' : T >= 0 && T < PROGRAM ? 'tolvslag' : T >= PROGRAM && T < (this.#repris ? PROGRAM + 6 : EFTER) ? 'efter' : 'vanlig'
    if (this.skede === 'tolvslag') {
      if (!this.#program) { this.#program = program(); this.#i = 0; while (this.#i < this.#program.length && this.#program[this.#i].om < T - 1) this.#i++ }
      // Det som skulle gått iväg medan bilden stod still hoppas över, annars far allt på en gång
      for (; this.#i < this.#program.length && this.#program[this.#i].om <= T; this.#i++) if (this.#program[this.#i].om > T - 1.5 && (this.mangd >= 1 || this.#i % 2 === 0)) this.skjut(this.#program[this.#i].s)
    } else if (forra === 'tolvslag') this.#program = null
    for (let i = this.#ko.length - 1; i >= 0; i--) if (this.#ko[i].nar <= this.tid) { const { s } = this.#ko[i]; this.#ko.splice(i, 1); this.skjut(s) }
    // Grannkvarteren. Alla håller andan medan det räknas ner
    if (this.tid >= this.#nasta && this.mangd > 0) {
      this.#nasta = this.tid + (60 / (this.takt(nu) * this.mangd)) * (0.35 + this.#r() * 1.3)
      if (this.skede !== 'nedrakning' && this.skede !== 'tolvslag') this.#runtom()
    }
    for (const [i, q] of this.igang.entries()) {
      if (!q.nr) continue
      const t = this.tid - q.start
      if (t >= q.stig && this.#smallt[i] !== q.nr && smaller(q.slag)) {
        this.#smallt[i] = q.nr
        this.smallar.push({ nr: q.nr, tid: this.tid, x: q.mx, y: q.my, z: q.mz, slag: q.slag, fran: q.fran, farg: q.farg, styrka: Math.min(1, STYRKA[q.slag] * Math.min(1.2, q.storlek / VANLIGT[q.slag][0])) * (Math.hypot(q.mx, q.mz) > FJARRAN ? 0.25 : 1) })
        if (this.smallar.length > 40) this.smallar.shift()
      }
      if (t > q.stig + q.langd + 0.3) q.nr = 0
    }
  }
  /** Någon i närheten skjuter upp en raket, några i rad eller en liten tårta: ibland i en trädgård längs gatan, oftast i kvarteren runt om, någon gång långt bort i staden. */
  #runtom() {
    const r = this.#r, d = r(), platser = d < 0.4 ? TRADGARDAR : d < 0.86 ? RUNTOM : LANGTBORT, [x, z] = platser[Math.floor(r() * platser.length)], v = r()
    if (v < 0.09) return void this.tarta(x, z, 8 + Math.floor(r() * 5), 'himlen')
    const n = v < 0.58 ? 1 : 2 + Math.floor(r() * 3), slag = VANLIGA[Math.floor(r() * VANLIGA.length)], samma = r() < 0.5, farg = FARGER[Math.floor(r() * FARGER.length)], guld = slag === 'palm' || slag === 'vide'
    for (let i = 0; i < n; i++) this.skjut({ slag: samma ? slag : VANLIGA[Math.floor(r() * VANLIGA.length)], x: x + (r() - 0.5) * 4, z: z + (r() - 0.5) * 4, ...(guld && r() < 0.8 ? { farg: FARG.guld } : samma ? { farg } : {}) }, i ? i * (0.7 + r() * 1.5) : 0)
  }
}
const VANLIGA = ['pion', 'krysantemum', 'palm', 'ring', 'knaster', 'vide', 'krysantemum', 'pion'] as const

type Rad = { om: number; s: Bestallning }
/**
 * Det stora fyrverkeriet: samma för alla, sekund för sekund. Från gräset i mitten i sju akter med eget tema, och runt om av grannkvarteren hela tiden.
 * Skotten går iväg `om` sekunder efter tolvslaget och smäller när de kommit upp, så en salva som ska smälla samtidigt räknas baklänges (small).
 */
export function program(): Rad[] {
  const r = slump(311224), ut: Rad[] = [], F = FARG, { x: mx, z: mz } = AVFYRNING, ur = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)]
  const upp = (om: number, slag: Slag, x: number, z: number, h: number, o: Partial<Bestallning> = {}) => ut.push({ om, s: { slag, fran: 'tolvslag', x, z, mx: x + (r() - 0.5) * 6, mz: z + (r() - 0.5) * 6, my: hojd(x, z) + h, fro: Math.floor(r() * 1e6), ...o } })
  /** Från mitten till dx, dz meter vid sidan om, h meter upp. */
  const mitt = (om: number, slag: Slag, dx: number, h: number, dz = 0, o: Partial<Bestallning> = {}) => upp(om, slag, mx + Math.sign(dx) * Math.min(2.4, Math.abs(dx) * 0.08), mz + (r() - 0.5) * 2, h, { mx: mx + dx, mz: mz + dz, ...o })
  /** Som mitt, men smäller vid `nar`. */
  const small = (nar: number, slag: Slag, dx: number, h: number, dz = 0, o: Partial<Bestallning> = {}) => mitt(Math.max(0, nar - stigtid(h)), slag, dx, h, dz, o)
  /** En solfjäder av kometer, från ena sidan till den andra eller alla på en gång. */
  const fjader = (om: number, n: number, bredd: number, h: number, farg: V3, takt = 0.07) => { for (let i = 0; i < n; i++) { const u = (i / (n - 1)) * 2 - 1; mitt(om + i * takt, 'komet', u * bredd, h * (1 - 0.28 * u * u), 0, { farg, langd: 0.7 }) } }
  /** Två lika, en på var sida. */
  const par = (nar: number, slag: Slag, dx: number, h: number, o: Partial<Bestallning> = {}) => { const fro = Math.floor(r() * 1e6), dz = (r() - 0.5) * 24; for (const s of [-1, 1]) small(nar, slag, s * dx, h, dz, { fro, ...o }) }
  /** En våg av små bomber tvärs över himlen, en i taget. */
  const vag = (nar: number, n: number, slag: Slag, bredd: number, h: number, o: Partial<Bestallning>) => { for (let i = 0; i < n; i++) { const u = (i / (n - 1)) * 2 - 1; small(nar + i * 0.24, slag, u * bredd, h + 8 * (1 - u * u), 0, { storlek: 10, langd: 1.9, ...o }) } }

  // 1. Klockan slår: en solfjäder i guld, och sedan smäller det i hela himlen
  fjader(0, 9, 26, 30, F.guld, 0); fjader(1.4, 7, 18, 26, F.silver, 0)
  small(2.6, 'vide', 0, 66, 0, { farg: F.guld, farg2: F.vit, storlek: 26 })
  par(4.2, 'krysantemum', 26, 56, { farg: F.guld, farg2: F.rod, storlek: 21 }); par(6, 'krysantemum', 36, 48, { farg: F.vit, farg2: F.guld }); small(6.6, 'pion', 0, 74, 6, { farg: F.rod, farg2: F.vit, storlek: 24 })
  par(9, 'palm', 22, 60, { farg: F.guld, farg2: F.orange }); small(11, 'krysantemum', -8, 78, -8, { farg: F.vit, farg2: F.bla, storlek: 25 }); par(13, 'pion', 32, 52, { farg: F.guld, farg2: F.gron })
  fjader(14.5, 7, 24, 28, F.guld)
  // 2. Färgerna, en i taget: bollar och ringar i två våningar, och kometer under dem
  ;[F.rod, F.gron, F.bla, F.lila, F.turkos, F.rod, F.gron, F.rosa, F.bla].forEach((a, i) => {
    const t = 17.6 + i * 2.7, b = [F.vit, F.rosa, F.silver, F.gron, F.guld, F.bla, F.lila, F.turkos, F.vit][i]
    par(t, i % 2 ? 'pion' : 'ring', 14 + (i % 3) * 10, 48 + (i % 4) * 6, { farg: a, farg2: b }); small(t + 1.2, i % 2 ? 'krysantemum' : 'pion', (r() - 0.5) * 30, 68 + r() * 14, (r() - 0.5) * 26, { farg: a, farg2: b, storlek: 20 + r() * 5 })
    if (i % 3 === 1) fjader(t + 0.2, 7, 24, 24, a, i % 2 ? 0.1 : 0)
  })
  // 3. Lugnt och stort: palmer och tårpilar som får hänga, och en våg från ena sidan till den andra
  for (let i = 0; i < 10; i++) { const t = 43.6 + i * 2.75; small(t, i % 2 ? 'vide' : 'palm', (i % 2 ? 1 : -1) * (5 + r() * 30), 54 + r() * 26, (r() - 0.5) * 34, { farg: i % 3 === 2 ? F.orange : F.guld, farg2: F.vit, storlek: 21 + r() * 6 }); if (i % 4 === 1) fjader(t + 1.2, 7, 18, 22, F.silver, 0.12) }
  vag(60, 7, 'pion', 44, 42, { farg: F.guld, farg2: F.orange }); vag(68, 7, 'pion', -44, 44, { farg: F.orange, farg2: F.vit })
  // 4. Fontäner på gräset, hjärtan och ringar
  for (const dx of [-2.6, 0, 2.6]) ut.push({ om: 73.5, s: { slag: 'fontan', fran: 'tolvslag', x: mx + dx, z: mz, storlek: 3.4, langd: 13, farg: dx ? F.guld : F.silver, fro: 77 + dx * 10 } })
  for (let i = 0; i < 12; i++) {
    const t = 75 + i * 2.45, a = [F.rosa, F.lila, F.turkos][i % 3], b = [F.vit, F.rosa, F.lila][i % 3], stort = i === 6
    if (i % 3 === 0) small(t, 'hjarta', stort ? 0 : (i % 2 ? 1 : -1) * (8 + r() * 10), 50 + r() * 10, 0, { farg: stort ? F.rod : F.rosa, farg2: F.vit, storlek: stort ? 17 : 13 }); else par(t, i % 3 === 1 ? 'ring' : 'pion', 16 + r() * 18, 48 + r() * 22, { farg: a, farg2: b })
    small(t + 1.2, i % 2 ? 'krysantemum' : 'palm', (r() - 0.5) * 40, 70 + r() * 12, 10, { farg: a, farg2: b })
  }
  // 5. Is och silver som sprakar
  for (let t = 105.5; t < 139; t += 1.05 + r() * 0.6) { const a = ur([F.silver, F.vit, F.bla, F.turkos]); small(t, r() < 0.55 ? 'knaster' : r() < 0.6 ? 'krysantemum' : 'pion', (r() - 0.5) * 70, 42 + r() * 40, (r() - 0.5) * 44, { farg: a, farg2: ur([F.vit, F.silver, F.bla]) }); if (r() < 0.2) fjader(t + 0.5, 7, 20, 24, F.silver, 0.09) }
  vag(118, 9, 'knaster', 52, 46, { farg: F.silver, farg2: F.vit }); vag(130, 9, 'pion', -52, 46, { farg: F.bla, farg2: F.vit })
  // 6. Alla färger, tätare och tätare, i två våningar
  for (let t = 141.5, i = 0; t < 172; t += 1.4 - (t - 141.5) * 0.023, i++) {
    const a = ur([F.rod, F.gron, F.guld, F.lila, F.turkos, F.rosa, F.bla]), b = ur([F.vit, F.guld, F.rosa, F.gron])
    small(t, ur(['pion', 'krysantemum', 'palm', 'ring', 'knaster'] as const), (i % 2 ? 1 : -1) * (6 + r() * 34), 58 + r() * 26, (r() - 0.5) * 44, { farg: a, farg2: b })
    if (i % 2) { const dx = (r() - 0.5) * 50; small(t + 0.5, 'pion', dx, 28 + r() * 8, 0, { farg: b, farg2: a, storlek: 9, langd: 1.6 }) }
  }
  // 7. Andhämtning, och så slutet: allt i guld på en gång
  fjader(173.5, 9, 28, 30, F.guld, 0.13); fjader(175.5, 9, -28, 30, F.guld, 0.13)
  par(180, 'krysantemum', 18, 50, { farg: F.guld, farg2: F.rod }); par(181.4, 'krysantemum', 34, 58, { farg: F.guld, farg2: F.vit }); par(182.8, 'knaster', 24, 66, { farg: F.guld, farg2: F.vit }); fjader(183.4, 9, 30, 32, F.vit, 0)
  for (let i = 0; i < 11; i++) small(186.6 + (i % 2) * 0.35 + Math.abs(i - 5) * 0.24, i % 3 === 1 ? 'palm' : 'vide', (i - 5) * 9.5, 56 + (5 - Math.abs(i - 5)) * 4.5 + r() * 6, (r() - 0.5) * 18, { farg: F.guld, farg2: F.vit, storlek: 23 + r() * 4, langd: i % 3 === 1 ? 4 : 6.5 })
  small(191.5, 'vide', 0, 88, 0, { farg: F.guld, farg2: F.vit, storlek: 34, langd: 7.5 }); par(192, 'knaster', 30, 46, { farg: F.vit, farg2: F.guld, storlek: 18 })

  // Runt om: alla tänder samtidigt vid tolv, sedan jämnt hela vägen, och en sista våg med slutet
  for (let t = 0.2; t < PROGRAM - 7; t += t < 22 ? 0.7 + r() * 0.7 : t > 176 ? 1 + r() * 0.8 : 1.1 + r() * 1.3) {
    const v = r(), hemma = v < 0.28, [x, z] = ur(hemma ? TRADGARDAR : v > 0.8 ? LANGTBORT : RUNTOM), slag = t > 176 ? ur(['vide', 'palm', 'krysantemum'] as const) : ur(VANLIGA)
    upp(t, slag, x + (r() - 0.5) * 4, z + (r() - 0.5) * 4, (hemma ? 44 : 50) + r() * 32, slag === 'palm' || slag === 'vide' || t > 176 ? { farg: F.guld, farg2: F.vit } : {})
  }
  return ut.sort((a, b) => a.om - b.om)
}

/** Den enda tablån på sidan. Världen stegar den när nyårstemat är på (varld.ts). */
export const tabla = new Tabla()
