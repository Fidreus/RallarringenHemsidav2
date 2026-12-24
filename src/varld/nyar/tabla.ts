/** Tablån: allt som smäller på nyår, var och när. Ren räkning utan three, så att den går att prova i Node. Se typer.ts för vem som använder den. */
import { hojd } from '../gata/hojd'
import { slump } from '../slump'
import { klocka, narmasteTolvslag, nyttAr } from './klocka'
import { AVFYRNING } from './platser'
import type { Fran, Igang, Skede, Skott, Slag, Small, V3 } from './typer'

/** Så många skott kan vara igång samtidigt. Den som ritar kan sänka det (tabla.tak). */
export const FLEST = 28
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

  constructor(fro = 20270101, private nu: () => number = () => klocka.nu()) { this.#r = slump(fro); this.ar = nyttAr(narmasteTolvslag(nu())) }

  get arRepris() { return this.#repris > 0 }
  /** Räknar ner och visar det stora fyrverkeriet nu. */
  repris() { this.#repris = this.nu() + REPRIS * 1000; this.#program = null; this.#ko.length = 0 }
  /** Avbryter reprisen. Det som redan är i luften får slockna. */
  stoppaRepris() { this.#repris = 0; this.#program = null; this.#ko.length = 0; this.#nasta = this.tid + 4 }

  /** Skjuter upp något nu, eller om `om` sekunder. Ger skottets nummer, eller 0 om luften är full eller den väntar. */
  skjut(b: Bestallning, om = 0): number {
    if (om > 0) { this.#ko.push({ nar: this.tid + om, s: b }); return 0 }
    const fran = b.fran ?? 'himlen'
    let plats: Igang | null = null, antal = 0
    for (const q of this.igang) if (!q.nr) plats ??= q; else antal++
    if (!plats || (antal >= this.tak && fran !== 'nisse' && fran !== 'malet')) return 0
    const r = slump((b.fro ?? this.#nr * 7919 + 17) >>> 0), [storlek, langd] = VANLIGT[b.slag], y = b.y ?? hojd(b.x, b.z), mark = b.slag === 'fontan' || b.slag === 'smallare' || b.slag === 'snopuff', h = mark ? 0 : 42 + r() * 34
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
      for (; this.#i < this.#program.length && this.#program[this.#i].om <= T; this.#i++) if (this.mangd >= 1 || this.#i % 2 === 0) this.skjut(this.#program[this.#i].s)
    } else if (forra === 'tolvslag') this.#program = null
    for (let i = this.#ko.length - 1; i >= 0; i--) if (this.#ko[i].nar <= this.tid) { const { s } = this.#ko[i]; this.#ko.splice(i, 1); this.skjut(s) }
    // Grannkvarteren. Alla håller andan medan det räknas ner
    if (this.tid >= this.#nasta && this.mangd > 0) {
      this.#nasta = this.tid + (60 / (this.takt(nu) * this.mangd)) * (0.35 + this.#r() * 1.3)
      if (this.skede !== 'nedrakning' && this.skede !== 'tolvslag') this.#runtom()
    }
    for (const q of this.igang) {
      if (!q.nr) continue
      const t = this.tid - q.start
      if (t >= q.stig && t - dt < q.stig && smaller(q.slag)) {
        this.smallar.push({ nr: q.nr, tid: this.tid, x: q.mx, y: q.my, z: q.mz, slag: q.slag, fran: q.fran, farg: q.farg, styrka: Math.min(1, STYRKA[q.slag] * Math.min(1.2, q.storlek / VANLIGT[q.slag][0])) })
        if (this.smallar.length > 40) this.smallar.shift()
      }
      if (t > q.stig + q.langd + 0.3) q.nr = 0
    }
  }
  /** Någon i närheten skjuter upp en raket eller några stycken. */
  #runtom() {
    const r = this.#r, v = r() * Math.PI * 2, d = 62 + r() * r() * 190, x = -8 + Math.cos(v) * d, z = -8 + Math.sin(v) * d, n = r() < 0.55 ? 1 : 2 + Math.floor(r() * 4), slag = (['pion', 'krysantemum', 'palm', 'ring', 'knaster', 'vide'] as const)[Math.floor(r() * 6)]
    for (let i = 0; i < n; i++) this.skjut({ slag, x: x + (r() - 0.5) * 5, z: z + (r() - 0.5) * 5 }, i ? i * (0.8 + r() * 1.6) : 0)
  }
}

/** Det stora fyrverkeriet: samma för alla, sekund för sekund. */
export function program(): { om: number; s: Bestallning }[] {
  const r = slump(311224), ut: { om: number; s: Bestallning }[] = [], F = FARG, { x: mx, z: mz } = AVFYRNING
  const upp = (om: number, slag: Slag, x: number, z: number, h: number, o: Partial<Bestallning> = {}) => ut.push({ om, s: { slag, fran: 'tolvslag', x, z, mx: x + (r() - 0.5) * 6, mz: z + (r() - 0.5) * 6, my: hojd(x, z) + h, fro: Math.floor(r() * 1e6), ...o } })
  const runt = (d: number) => { const v = r() * Math.PI * 2; return [-8 + Math.cos(v) * d, -8 + Math.sin(v) * d] as const }
  const VAGOR: [number, number, readonly Slag[], readonly V3[]][] = [
    [0, 14, ['krysantemum', 'pion'], [F.guld, F.vit]], [18, 40, ['pion', 'ring', 'krysantemum'], [F.rod, F.gron, F.bla, F.guld]], [44, 70, ['palm', 'vide'], [F.guld, F.orange]], [74, 104, ['ring', 'hjarta', 'pion'], [F.rosa, F.lila, F.turkos]],
    [108, 140, ['knaster', 'krysantemum'], [F.silver, F.bla, F.vit]], [144, 172, ['pion', 'krysantemum', 'palm', 'knaster', 'ring'], [F.rod, F.gron, F.guld, F.lila, F.turkos, F.rosa]], [174, 190, ['vide', 'palm'], [F.guld, F.vit]]
  ]
  // Från gräset i mitten: vågor med eget tema, spridda över himlen. Runt om smäller grannkvarteren hela tiden
  for (const [a, b, slag, farger] of VAGOR) for (let t = a; t < b; t += 0.75 + r() * 0.9) upp(t, slag[Math.floor(r() * slag.length)], mx + (r() - 0.5) * 4, mz + (r() - 0.5) * 4, 44 + r() * 40, { mx: mx + (r() - 0.5) * 60, mz: mz + (r() - 0.5) * 50, farg: farger[Math.floor(r() * farger.length)], farg2: farger[Math.floor(r() * farger.length)] })
  for (let t = 0; t < PROGRAM - 8; t += 0.9 + r() * 1.7) { const [x, z] = runt(75 + r() * 170); upp(t, (['pion', 'krysantemum', 'palm', 'ring', 'knaster'] as const)[Math.floor(r() * 5)], x, z, 46 + r() * 36) }
  // Slutet: allt i guld samtidigt
  for (let i = 0; i < 9; i++) upp(190 + i * 0.28, 'vide', mx + (i - 4) * 0.5, mz + (r() - 0.5) * 3, 62 + r() * 18, { mx: mx + (i - 4) * 9, mz: mz + (r() - 0.5) * 16, farg: F.guld, farg2: F.vit, storlek: 24, langd: 6 })
  return ut.sort((a, b) => a.om - b.om)
}

/** Den enda tablån på sidan. Världen stegar den när nyårstemat är på (varld.ts). */
export const tabla = new Tabla()
