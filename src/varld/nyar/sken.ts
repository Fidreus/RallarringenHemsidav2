/**
 * Skenet från fyrverkerierna över snön, taken och husen: vilka smällar som lyser just nu, hur starkt och varifrån. Ren räkning utan three.
 * Några få platser delas av alla smällar. Kommer flera nära varandra vägs de ihop på samma plats, så att antalet lampor är fast.
 *
 * Skenet blir aldrig ett stroboskop: som mest två blixtar i sekunden stiger fort. De andra tonar in mjukt ovanpå, så att en salva lyser jämnt.
 * verktyg/tablaprov.mjs räknar blixtarna genom hela tolvslaget.
 */
import { lage, type Tabla } from './tabla'
import type { Igang, Slag } from './typer'

export interface Lampa { x: number; y: number; z: number; r: number; g: number; b: number }

/** Ljusstyrka när en smäll på 18 meter lyser som mest. Snön rakt under en smäll på 60 meters höjd blir då klart färgad. */
const FULL = 2500
const STARK: Record<Slag, number> = { pion: 1, krysantemum: 1.1, palm: 0.95, vide: 1.05, ring: 0.8, knaster: 0.95, hjarta: 0.75, komet: 0, fontan: 0, smallare: 0, snopuff: 0 }
/** Så högt över snön skenet från en smällare sitter, i meter. Tätt över snön blir det en vit fläck i stället för ett sken. */
export const SMALLHOJD = 0.9
/** En del av ljuset är vitt: krutet i smällen och hettan i stjärnorna. Snön färgas, men målas inte. */
const VITT = [1, 0.92, 0.8] as const, VITT_DEL = 0.2
/** Så många snabba blixtar ryms på en sekund. */
const SNABBA = 2
/** Det som smäller i andra delar av staden syns men lyser inte upp gatan, och får inte dra bort en lampa härifrån. */
const NARA = 270
const mjuk = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

interface Minne { nr: number; plats: number; snabb: number }

export class Sken {
  /** De stora först, sist den som lyser upp det närmaste runt fontäner, smällare och raketer som tänds. */
  readonly lampor: Lampa[]
  /** Skenet på snön under kameran, i samma mått som en bildpunkt: det som är målat och inte belyst får samma ljus (uBlixt). */
  readonly mark = { r: 0, g: 0, b: 0 }
  /** Hur mycket allt dämpas när himlen är full, 1 när det är glest: ögat och kameran ställer om, annars bränner slutet ut hela bilden. */
  damp = 1
  #minne: Minne[] = []
  #blixtar: number[] = []
  #sma: number[] = [] // smällarna i snön: en matta av dem får inte blinka den heller
  #summa: number[]
  #n: number
  #forra = 0

  /** stora = antal platser för det som smäller i luften. lugn: för den som bett om mindre rörelse. */
  constructor(stora: number, private lugn = false) {
    this.#n = stora
    this.lampor = Array.from({ length: stora + 1 }, () => ({ x: 0, y: 60, z: 0, r: 0, g: 0, b: 0 }))
    this.#summa = Array(stora + 1).fill(0)
  }

  /** Hur starkt en smäll lyser t sekunder efter att den slagit ut, 0 till 1. */
  #kurva(q: Igang, t: number, snabb: number) {
    const slut = 1 - mjuk(0.42, 1.02, t / q.langd), jamn = mjuk(0, this.lugn ? 0.9 : 0.5, t) * 0.42
    return (snabb * mjuk(0, 0.13, t) * (0.62 * Math.exp(-t / 0.42) + 0.38) + (1 - snabb) * jamn) * slut
  }

  /** Efter tabla.stega. kx, kz = kameran: det närmaste ljuset väljs efter vad som syns. */
  stega(t: Tabla, kx = 0, kz = 0) {
    const { lampor: L } = this, S = this.#summa, p = { x: 0, y: 0, z: 0 }
    for (const l of L) l.r = l.g = l.b = 0
    S.fill(0)
    for (const b of [this.#blixtar, this.#sma]) while (b.length && b[0] < t.tid - 1) b.shift()
    // Vilka som håller på står kvar på sin plats tills de slocknat, så att ljuset aldrig hoppar
    let bast = 0, nara: Igang | null = null, narl = 0
    t.igang.forEach((q, i) => {
      const u = t.tid - q.start - q.stig, m = (this.#minne[i] ??= { nr: 0, plats: 0, snabb: 0 })
      if (!q.nr) return
      if (u >= 0 && m.nr !== q.nr && (q.slag === 'smallare' || q.slag === 'snopuff')) {
        m.nr = q.nr
        m.snabb = this.#sma.length < SNABBA ? 1 : 0.12
        if (m.snabb === 1) this.#sma.push(t.tid)
      }
      const lokal = this.#lokal(q, t.tid - q.start, p) * (m.nr === q.nr && !STARK[q.slag] ? m.snabb : 1)
      if (lokal > 0) { const v = lokal / (30 + (p.x - kx) ** 2 + (p.z - kz) ** 2); if (v > bast) { bast = v; nara = q; narl = lokal } }
      if (u < 0 || !STARK[q.slag] || Math.hypot(q.mx, q.mz) > NARA) return
      if (m.nr !== q.nr) {
        m.nr = q.nr
        m.snabb = this.lugn || this.#blixtar.length >= SNABBA ? 0 : 1
        if (m.snabb) this.#blixtar.push(t.tid)
        m.plats = this.#valj(q, t)
      }
    })
    t.igang.forEach((q, i) => {
      const m = this.#minne[i]
      if (!q.nr || m.nr !== q.nr || !STARK[q.slag]) return
      const u = t.tid - q.start - q.stig, I = FULL * STARK[q.slag] * (q.storlek / 18) ** 2 * this.#kurva(q, u, m.snabb) * (this.lugn ? 0.6 : 1), l = L[m.plats], w = I + 1e-3, k = w / (S[m.plats] += w)
      if (I <= 0) return
      // Färgen går mot den andra på slutet, som stjärnorna själva
      const f = 0.5 * mjuk(0.35, 0.8, u / q.langd), y = Math.max(6, q.my - 1.6 * u), ton = (n: 0 | 1 | 2) => I * ((q.farg[n] + (q.farg2[n] - q.farg[n]) * f) * (1 - VITT_DEL) + VITT[n] * VITT_DEL)
      l.x += (q.mx - l.x) * k; l.y += (y - l.y) * k; l.z += (q.mz - l.z) * k
      l.r += ton(0); l.g += ton(1); l.b += ton(2)
    })
    const allt = S.reduce((a, b) => a + b, 0)
    this.damp += (1 / (1 + allt / (3.2 * FULL)) - this.damp) * (1 - Math.exp(-6 * Math.max(0, t.tid - this.#forra)))
    this.#forra = t.tid
    const m = this.mark
    m.r = m.g = m.b = 0
    for (const l of L) {
      l.r *= this.damp; l.g *= this.damp; l.b *= this.damp
      const d2 = (l.x - kx) ** 2 + l.y ** 2 + (l.z - kz) ** 2 + 1, k = (0.27 * l.y) / (d2 * Math.sqrt(d2)) // snöns vithet genom pi, och ljusets lutning mot marken
      m.r += l.r * k; m.g += l.g * k; m.b += l.b * k
    }
    const n = L[this.#n]
    if (nara) {
      const q = nara as Igang, tt = t.tid - q.start, varm = q.slag === 'fontan' ? q.farg : ([1, 0.72, 0.42] as const)
      this.#lokal(q, tt, p)
      n.x = p.x; n.y = p.y; n.z = p.z
      n.r = narl * varm[0]; n.g = narl * varm[1]; n.b = narl * varm[2]
    }
  }

  /** Det lilla ljuset nära marken: en fontän, en smällare, eller raketmotorn de första metrarna. Lägger platsen i p. */
  #lokal(q: Igang, t: number, p: { x: number; y: number; z: number }) {
    if (q.slag === 'fontan') {
      p.x = q.x; p.y = q.y + q.storlek * 0.5; p.z = q.z
      return 7 * mjuk(0, 0.7, t) * (1 - mjuk(q.langd - 1.2, q.langd, t)) * (0.94 + 0.04 * Math.sin(t * 23) + 0.05 * Math.sin(t * 14.3 + 1)) * (q.storlek / 2.4)
    }
    const u = t - q.stig
    if (q.slag === 'smallare' || (q.slag === 'snopuff' && !(q.vag && u < 0))) {
      p.x = q.mx; p.y = q.my + SMALLHOJD; p.z = q.mz
      return u < 0 ? 0 : (q.slag === 'smallare' ? 5 : 1.5) * (this.lugn ? 0.4 : 1) * mjuk(0, 0.035, u) * Math.exp(-u / 0.085)
    }
    if ((t > 1.1 && !q.vag) || u > 0) return 0
    lage(q, t, p)
    p.y += 0.4
    // Den som far iväg på sned över snön lyser hela vägen
    return 9 * mjuk(0, 0.06, t) * (1 - (q.vag ? mjuk(0.6, 0.8, t / q.stig) : mjuk(0.15, 1.1, t)))
  }

  /** En ledig plats, annars den som lyser närmast smällen. */
  #valj(q: Igang, t: Tabla) {
    const upptagen = Array(this.#n).fill(0), avst = Array(this.#n).fill(1e9)
    t.igang.forEach((a, i) => {
      const m = this.#minne[i]
      if (!a.nr || a === q || m?.nr !== a.nr || !STARK[a.slag] || t.tid - a.start > a.stig + a.langd * 0.9) return
      upptagen[m.plats]++
      avst[m.plats] = Math.min(avst[m.plats], Math.hypot(a.mx - q.mx, a.my - q.my, a.mz - q.mz))
    })
    const fri = upptagen.indexOf(0)
    return fri >= 0 ? fri : avst.indexOf(Math.min(...avst))
  }
}
