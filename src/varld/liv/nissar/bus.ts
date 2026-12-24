/**
 * Nissarnas bus på nyår: vad de har i händerna, var det får ställas och hur en raket som har vält far iväg.
 * Ren räkning utan three, som regin. Vem som gör vad står i liv/nyar.ts, och hur det ser ut i prylar.ts.
 */
import { GEMENSAMT, TOMTER } from '../../gata/data'
import { hojd } from '../../gata/hojd'
import { AVFYRNING, FEST } from '../../nyar/platser'
import type { V3 } from '../../nyar/typer'
import { snodjup } from '../../../spel/gokart/bild/snodjup'
import type { Vagg } from '../../gata/vaggar'
import { VAGEN } from '../firare/festen'
import { klamp, langd, mjuk, type Falt } from '../vagar'

/** En raket rakt upp, en som välter och far iväg på sned, en rad smällare, en smällare i drivan bredvid en kompis, och hjärtat. */
export type Bussort = 'raket' | 'sned' | 'rad' | 'snopuff' | 'hjarta'
/** Kortleken de drar ur: alla sorter kommer med, men hjärtat är lite finare än de andra. */
export const LEK: readonly Bussort[] = ['raket', 'sned', 'rad', 'snopuff', 'hjarta', 'sned', 'raket', 'snopuff', 'rad']

/** En raket eller en smällare: i handen, i snön eller på väg. */
export interface Pryl {
  slag: 'raket' | 'smallare'
  syns: boolean
  /** Där den står: raketens pinne i snön, eller smällaren på den. På väg: raketens mitt. */
  x: number; y: number; z: number
  /** Lutningen från lodlinjen i radianer, och åt vilket håll. */
  lut: number; yaw: number; snurr: number
  /** Nissen som bär den, -1 = ingen. `ner` går från 0 i handen till 1 på sin plats. */
  bar: number; ner: number
  /** Tändstickan är framme vid stubinen. */
  tand: boolean
  /** 0 = inte tänd, sedan hur mycket av stubinen som har brunnit. */
  stubin: number
  /** 0 = (x, y, z) är där den står, 1 = det är mitten av raketen på väg. */
  mitt: number
  /** Skottet i tablån som den följer, 0 = inget. */
  nr: number
  farg: V3; farg2: V3
}
export const pryl = (): Pryl => ({ slag: 'raket', syns: false, x: 0, y: 0, z: 0, lut: 0, yaw: 0, snurr: 0, bar: -1, ner: 0, tand: false, stubin: 0, mitt: 0, nr: 0, farg: [1, 0.1, 0.05], farg2: [1, 0.6, 0.2] })
/** Raketens mått från pinnens ände: hur långt ner i snön den står, där handen tar, där hylsan börjar, hur lång och tjock den är. Och smällarens. */
export const RAKET = { ner: 0.055, grepp: 0.17, kropp: 0.29, hylsa: 0.16, radie: 0.027 }, SMALLARE = { langd: 0.12, radie: 0.021 }
/** Så många ryms: två bus samtidigt, det ena en rad smällare. */
export const PRYLAR = 20
/** Smällarna i en rad: hur många, och hur långt det är mellan dem. */
export const RAD = { antal: 7, glugg: 0.42 }

/** Vägen från grannarna till avfyrningen, som den ena av dem går med en låda i famnen (firare/festen.ts), och så långt från den de andra håller sig. */
export const GANGEN: readonly { x: number; z: number }[] = VAGEN.slice(1).flatMap((q, i) => [{ x: (q.x + VAGEN[i].x) / 2, z: (q.z + VAGEN[i].z) / 2 }, q]), GANGBREDD = 1.3
/** Snöns yta. */
export const mark = (x: number, z: number) => hojd(x, z) + Math.max(0, snodjup(x, z))

/** Det ingen raket får komma nära: någon som står eller går där, med så många meter runt om. */
export interface Fredad { x: number; z: number; r: number }
export interface Bana { vag: number[]; langd: number; sek: number; x: number; z: number }

// Var det får ställas: fritt runt om, meter till gatan (minst och mest) och meter till närmaste husvägg
const KRAV: Record<Bussort, { fritt: number; gata: [number, number]; hus: number; upp: boolean }> = {
  raket: { fritt: 1.15, gata: [0.9, 11], hus: 4.2, upp: true }, hjarta: { fritt: 1.15, gata: [0.9, 11], hus: 4.2, upp: true }, sned: { fritt: 1.1, gata: [0.8, 9], hus: 4, upp: false },
  rad: { fritt: 0.75, gata: [0.8, 8], hus: 3.4, upp: false }, snopuff: { fritt: 0.8, gata: [0.6, 2.6], hus: 3, upp: false }
}

const RUTA = 6
const tillVagg = ({ a, b }: Vagg, x: number, z: number) => { const ex = b[0] - a[0], ez = b[1] - a[1], u = klamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)); return langd(x - a[0] - ex * u, z - a[1] - ez * u) }

export class Busmark {
  #hus: Vagg[]
  #nara = new Map<number, Vagg[]>()
  #kronor: { x: number; z: number; r: number }[]
  #bilar: { x: number; z: number; r: number }[]
  constructor(readonly falt: Falt) {
    this.#hus = falt.vaggar.filter((w) => w.slag === 'hus')
    this.#kronor = [...TOMTER.flatMap((t) => t.trad), ...GEMENSAMT.trad].map((q) => ({ x: q.x, z: q.z, r: q.kronradie }))
    this.#bilar = falt.stolpar.filter((s) => s.slag === 'bil')
  }
  /** Meter till närmaste husvägg, exakt upp till fem meter. Banan för en sned raket frågar tusentals gånger på en bild, så varje ruta minns vilka väggar som är nära. */
  hus(x: number, z: number) {
    const i = Math.round(x / RUTA), j = Math.round(z / RUTA), nr = i * 4096 + j
    let l = this.#nara.get(nr), d = 1e9
    if (!l) this.#nara.set(nr, (l = this.#hus.filter((w) => tillVagg(w, i * RUTA, j * RUTA) < RUTA * 0.71 + 5)))
    for (const w of l) d = Math.min(d, tillVagg(w, x, z))
    return d
  }
  /** Fri himmel: inga grenar över. */
  himmel(x: number, z: number) { return !this.#kronor.some((q) => langd(q.x - x, q.z - z) < q.r + 0.7) }
  /** Grannarnas plats på gräset, där de skjuter från och vägen dit. */
  gillet(x: number, z: number, m: number) { return langd(x - FEST.x, z - FEST.z) < FEST.r + m || langd(x - AVFYRNING.x, z - AVFYRNING.z) < AVFYRNING.r + m || GANGEN.some((q) => langd(x - q.x, z - q.z) < GANGBREDD + m) }
  /** Får det ställas här? `gata` = minsta avstånd till vägen, om det ska vara längre än vanligt. */
  duger(x: number, z: number, sort: Bussort, gata = 0) {
    const k = KRAV[sort], g = this.falt.gata(x, z)
    if (g < Math.max(k.gata[0], gata) || g > Math.max(k.gata[1], gata + 6) || this.falt.fritt(x, z) < k.fritt || this.gillet(x, z, 6)) return false
    if (this.#bilar.some((b) => langd(b.x - x, b.z - z) < b.r + 1.8) || (k.upp && !this.himmel(x, z))) return false
    return this.hus(x, z) >= k.hus
  }
  /** Är hela raden fri? */
  rad(x: number, z: number, dx: number, dz: number, gata = 0.7) {
    for (let i = 0; i < RAD.antal; i++) { const a = x + dx * RAD.glugg * i, b = z + dz * RAD.glugg * i; if (this.falt.fritt(a, b) < 0.5 || this.falt.gata(a, b) < gata || this.gillet(a, b, 5)) return false }
    if (this.hus(x + dx * RAD.glugg * (RAD.antal - 1), z + dz * RAD.glugg * (RAD.antal - 1)) < 3.4) return false
    return true
  }

  /**
   * Banan för en raket som har vält: lågt över snön i sick-sack, runt allt som står i vägen, och rakt in i en driva.
   * `h` = åt vilket håll den ligger. null om det inte finns plats, och då får den hellre gå rakt upp.
   */
  sned(x: number, z: number, h: number, fredade: readonly Fredad[], r: () => number, antal = 8): Bana | null {
    const { falt } = this, STEG = 0.4, klart = (a: number, b: number) => {
      if (falt.fritt(a, b) < 0.8 || this.gillet(a, b, 3)) return false
      for (const q of fredade) if (langd(q.x - a, q.z - b) < q.r) return false
      if (this.hus(a, b) < 1.9) return false
      for (const q of falt.bilar) { const X = a - q.x, Z = b - q.z; if (Math.abs(X * q.s + Z * q.c) < q.l + 1 && Math.abs(X * q.c - Z * q.s) < q.b + 1) return false }
      return true
    }
    for (let forsok = 0; forsok < antal; forsok++) {
      const p: number[] = [x, z], minst = 8 + r() * 3, mest = 15 + r() * 7
      let px = x, pz = z, a = h + (forsok ? (r() - 0.5) * 0.9 : 0), s = 0, at = r() < 0.5 ? 1 : -1, till = 1.4 + r(), slut = false
      while (s < mest) {
        // Sick-sack: några meter åt ena hållet, sedan ett kast åt det andra
        if (s > till) { a += at * (0.7 + r() * 0.75); at = -at; till = s + 1.5 + r() * 1.7 }
        let nasta: number | null = null
        for (let i = 0; i < 13 && nasta === null; i++) { const b = a + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * 0.28; if (klart(px + Math.sin(b) * STEG, pz + Math.cos(b) * STEG) && klart(px + Math.sin(b) * STEG * 3, pz + Math.cos(b) * STEG * 3)) nasta = b }
        if (nasta === null) break
        a = nasta; px += Math.sin(a) * STEG; pz += Math.cos(a) * STEG; s += STEG; p.push(px, pz)
        const g = falt.gata(px, pz)
        if (s > minst && g > 0.45 && g < 3.2) { slut = true; break }
      }
      if (!slut) continue
      // Lika lång tid mellan punkterna: tungt i starten, sedan full fart. Höjden studsar, och sist dyker den
      const n = p.length / 2 - 1, N = Math.max(12, Math.round(s * 1.5)), vag: number[] = [], h0 = 0.3 + r() * 0.25, v = 2 + r() * 1.5
      for (let i = 0; i <= N; i++) {
        const u = i / N, w = Math.pow(u, 1.35) * n, k = Math.min(n - 1, Math.floor(w)), f = w - k, X = p[k * 2] + (p[k * 2 + 2] - p[k * 2]) * f, Z = p[k * 2 + 1] + (p[k * 2 + 3] - p[k * 2 + 1]) * f
        vag.push(X, mark(X, Z) + 0.12 + (h0 + 0.42 * Math.abs(Math.sin(u * Math.PI * v))) * mjuk(u * 5) * mjuk((1 - u) * 6), Z)
      }
      return { vag, langd: s, sek: 0.55 + s / 8.5, x: p[p.length - 2], z: p[p.length - 1] }
    }
    return null
  }
  /** Tre varv på stället, som en propp som fräser runt i snön, och så en puff. */
  snurra(x: number, z: number, h: number, r: () => number): Bana {
    const vag: number[] = [], N = 26, at = r() < 0.5 ? 1 : -1, varv = 2.4 + r()
    for (let i = 0; i <= N; i++) { const u = i / N, a = h + at * u * varv * Math.PI * 2, R = 0.62 * mjuk(u * 3) * (1 - 0.5 * u), X = x + Math.sin(a) * R, Z = z + Math.cos(a) * R; vag.push(X, mark(X, Z) + 0.1 + 0.16 * Math.abs(Math.sin(u * 9)), Z) }
    return { vag, langd: 0, sek: 2.1, x: vag[N * 3], z: vag[N * 3 + 2] }
  }
}
