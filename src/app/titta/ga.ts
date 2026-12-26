/** Att gå på gatan: ögonhöjd, blicken med mus eller finger, och väggar, häckar och bilar som man inte går igenom. */
import type { PerspectiveCamera, Vector3 } from 'three/webgpu'
import karta from '../../../data/gatukarta.json'
import { tomma } from '../../varld/bilar/platser'
import { hojd } from '../../varld/gata/hojd'
import type { Stolpe, Vagg } from '../../varld/gata/vaggar'
import type { Lage } from '../../varld/typer'
import type { Tomt7 } from './tomt7'

export const OGON = 1.68
export const GAFOV = 62
const GANG = 2.6, SPRING = 6.5, VRID = 1.7, KROPP = 0.32
/** Halva tjockleken när väggen inte själv anger den. */
const TJOCK: Record<Vagg['slag'], number> = { hus: 0.05, hack: 0.45, mur: 0.15, staket: 0.05 }
/** Så högt skymmer den för en kamera, meter. */
const SKYMMER: Record<Vagg['slag'], number> = { hus: 5, hack: 1.7, mur: 0.9, staket: 0.9 }
/** Så långt utanför husen går det att gå. */
const UT = 22, RUTA = 4, KANT = (() => { const p = karta.hus.flatMap((h) => h.form), x = p.map((q) => q[0]), z = p.map((q) => q[1]); return { x0: Math.min(...x) - UT, x1: Math.max(...x) + UT, z0: Math.min(...z) - UT, z1: Math.max(...z) + UT } })()
type Ruta = { vaggar: Vagg[]; stolpar: Stolpe[] }
const TOM: Ruta = { vaggar: [], stolpar: [] }
const klam = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
type P = { x: number; z: number }
const nyckel = (i: number, j: number) => i * 4096 + j

function narmastPa(ax: number, az: number, bx: number, bz: number, x: number, z: number): P {
  const dx = bx - ax, dz = bz - az, t = klam(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1)
  return { x: ax + t * dx, z: az + t * dz }
}
/** Närmaste punkt mitt på gatan, och gatans riktning där. */
export function narmasteGata(x: number, z: number): P & { yaw: number } {
  let bast = { x, z, yaw: 0 }, minst = Infinity
  for (const v of karta.vagar) for (let i = 1; i < v.length; i++) {
    const [ax, az] = v[i - 1], [bx, bz] = v[i], p = narmastPa(ax, az, bx, bz, x, z), d = Math.hypot(p.x - x, p.z - z)
    if (d < minst) { minst = d; bast = { ...p, yaw: Math.atan2(bx - ax, bz - az) } }
  }
  return bast
}

const inne = (k: number[][], x: number, z: number) => {
  let i = false
  for (let a = 0, b = k.length - 1; a < k.length; b = a++) if (k[a][1] > z !== k[b][1] > z && x < ((k[b][0] - k[a][0]) * (z - k[a][1])) / (k[b][1] - k[a][1]) + k[a][0]) i = !i
  return i
}
/** Husens höjd, ungefär. */
const TAK = 7
/** Var en blick från o i riktning d (längd 1) träffar gatan eller ett hus. */
export function traffa(o: Vector3, d: Vector3, langst = 420): (P & { hus: number | null; langd: number }) | null {
  // Den som står under ett entrétak är redan innanför husets kontur: huset räknas först när blicken varit utanför det
  let under = o.y - hojd(o.x, o.z) < 3 ? karta.hus.find((h) => inne(h.form, o.x, o.z)) : undefined
  for (let t = 0.5, steg = 0.25; t < langst; t += steg) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, over = y - hojd(x, z)
    if (over <= 0) return { x, z, hus: null, langd: t }
    if (under && !inne(under.form, x, z)) under = undefined
    if (over < TAK) for (const h of karta.hus) if (h !== under && Math.abs(h.text[0] - x) < 18 && Math.abs(h.text[1] - z) < 18 && inne(h.form, x, z)) return { x, z, hus: h.nr, langd: t }
    steg = klam(over * 0.12, 0.12, 2)
  }
  return null
}

/** Var den som går är på väg: framåt, i sidled och vridning, -1 till 1. */
export interface Vilja { fram: number; sida: number; vrid: number; spring: boolean }

export class Gang {
  x = 0
  z = 0
  /** 0 = söderut (z), växer åt öster (x). */
  yaw = 0
  pitch = 0
  mal: P | null = null
  #y = 0
  #vx = 0
  #vz = 0
  #vrid = 0
  #kast: [number, number] = [0, 0]
  #fast = 0
  /** Hindren sorterade i rutor om fyra meter. */
  #rutor: Map<number, Ruta> | null = null
  /** Slutna rum. Husen utanför gatan går inte att peka på, så ett klick på dem hamnar härinne. */
  #rum: number[][][] = []
  #lage: Lage | 'vinter' | null = null
  /** Vintervyn: tomtenissarna i trädgårdarna är borta och står inte i vägen. */
  vinter = false
  #vantaTill = 0
  /** Tomten på 7 med taken, för kameran som följer han som blåser löv. Bara utan snö. */
  tomt7: Tomt7 | null = null

  /** Hämtar husen, häckarna och allt annat som står i vägen. Tills det kommit går det att gå överallt. */
  async laddaVaggar(arstid: Lage) {
    const lage = arstid === 'jul' && this.vinter ? 'vinter' : arstid
    if (this.#lage === lage || performance.now() < this.#vantaTill) return
    this.#lage = lage
    this.tomt7 = null
    try {
      const { vaggarOchStolpar } = await import('../../varld/gata/vaggar')
      const tomt = lage === 'dag' ? await (await import('./tomt7')).tomt7() : null
      if (this.#lage !== lage) return
      this.tomt7 = tomt
      const { vaggar, stolpar, husytor } = vaggarOchStolpar(arstid, lage !== 'vinter'), rutor = new Map<number, Ruta>()
      const lagg = (x0: number, x1: number, z0: number, z1: number, gor: (r: Ruta) => void) => {
        for (let i = Math.floor((x0 - 1) / RUTA); i <= (x1 + 1) / RUTA; i++) for (let j = Math.floor((z0 - 1) / RUTA); j <= (z1 + 1) / RUTA; j++) {
          const n = nyckel(i, j), r = rutor.get(n) ?? { vaggar: [], stolpar: [] }
          rutor.set(n, r); gor(r)
        }
      }
      for (const w of vaggar) { const t = w.tjock ?? TJOCK[w.slag]; lagg(Math.min(w.a[0], w.b[0]) - t, Math.max(w.a[0], w.b[0]) + t, Math.min(w.a[1], w.b[1]) - t, Math.max(w.a[1], w.b[1]) + t, (r) => r.vaggar.push(w)) }
      for (const s of stolpar) lagg(s.x - s.r, s.x + s.r, s.z - s.r, s.z + s.r, (r) => r.stolpar.push(s))
      this.#rutor = rutor
      this.#rum = husytor
      const p = this.#plats(this.x, this.z)
      this.x = p.x; this.z = p.z
    } catch { if (this.#lage === lage) { this.#lage = null; this.#vantaTill = performance.now() + 5000 } }
  }

  /** Finns väggarna, så att fri() vet vad som står i vägen? */
  get redo() { return !!this.#rutor }
  /** Går det att stå här? */
  ledig(x: number, z: number) {
    const p = this.#plats(x, z)
    return Math.hypot(p.x - x, p.z - z) < 0.05
  }
  /** Står en lyktstolpe eller en julpryl i siktlinjen, eller tätt intill där kameran ska stå? `prylar` = räkna även det låga, som ljusträden. */
  stolpe(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, prylar: boolean) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.15)
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, h = y0 + (y1 - y0) * t - hojd(x, z)
      for (const s of this.#rutor?.get(nyckel(Math.floor(x / RUTA), Math.floor(z / RUTA)))?.stolpar ?? []) if (h < (s.slag === 'lykta' ? 6.2 : s.slag === 'annat' && prylar ? 2 : 0) && Math.hypot(s.x - x, s.z - z) < s.r + (i === n ? 0.7 : 0.1)) return true
    }
    return false
  }
  /** Så mycket en kamera som skär ett hushörn ska flyttas för att vara `luft` meter utanför väggen. Vid själva hörnet vägs väggarna ihop, så att den rundar det mjukt. */
  utanfor(x: number, z: number, luft: number, ut: { x: number; z: number }) {
    ut.x = ut.z = 0
    for (const r of this.#rum) {
      if (Math.abs(r[0][0] - x) > 30 || Math.abs(r[0][1] - z) > 30) continue
      const i = inne(r, x, z)
      let nx = 0, nz = 0, minst = Infinity
      for (let j = 0; j < r.length; j++) {
        const a = r[j], b = r[(j + 1) % r.length], p = narmastPa(a[0], a[1], b[0], b[1], x, z), l = Math.hypot(p.x - x, p.z - z)
        minst = Math.min(minst, l)
        if (l > 0.9 || l < 1e-6) continue
        const v = Math.exp(-l / 0.09) * ((i ? 1 : -1) / l)
        nx += (p.x - x) * v; nz += (p.z - z) * v
      }
      const l = Math.hypot(nx, nz), d = i ? minst + luft : luft - minst
      if (l > 1e-9 && d > 0) { ut.x += (nx / l) * d; ut.z += (nz / l) * d }
    }
    return ut
  }
  /** Hur långt en rak linje går fri från hus, häckar och bilar, 0 till 1. Höjderna räknas över havet som hojd(). vaxter = granar, tujor, stammar och buskar skymmer också. */
  fri(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, vaxter = false) {
    if (!this.#rutor) return 1
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.3)
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, h = y0 + (y1 - y0) * t - hojd(x, z), r = this.#rutor.get(nyckel(Math.floor(x / RUTA), Math.floor(z / RUTA)))
      if (!r) continue
      for (const w of r.vaggar) {
        if (h > SKYMMER[w.slag]) continue
        const p = narmastPa(w.a[0], w.a[1], w.b[0], w.b[1], x, z)
        if (Math.hypot(p.x - x, p.z - z) < (w.tjock ?? TJOCK[w.slag]) + 0.2) return t
      }
      for (const s of r.stolpar) {
        const bred = s.slag === 'bil' ? (h < 1.6 ? s.r + 0.1 : 0) : !vaxter ? 0 : s.slag === 'trad' ? (s.r > 0.55 ? s.r * 1.35 + 0.2 : s.r + 0.08) : s.slag === 'buske' && h < 1.5 ? s.r + 0.2 : 0
        if (Math.hypot(s.x - x, s.z - z) < bred) return t
      }
    }
    return 1
  }

  borja(x: number, z: number, yaw: number) {
    const p = this.#plats(x, z)
    this.x = p.x; this.z = p.z; this.yaw = yaw; this.pitch = -0.03
    this.#vx = this.#vz = this.#vrid = 0
    this.#kast = [0, 0]
    this.mal = null
    this.#y = hojd(p.x, p.z) + OGON
  }
  /** Var ögonen är och vart de ser. */
  blick(fran: Vector3, mot: Vector3) {
    fran.set(this.x, this.#y, this.z)
    const c = Math.cos(this.pitch) * 6
    mot.set(this.x + Math.sin(this.yaw) * c, this.#y + Math.sin(this.pitch) * 6, this.z + Math.cos(this.yaw) * c)
  }
  /** Drar bilden: det man tar tag i följer med fingret. */
  dra(dx: number, dy: number, dt: number) {
    this.yaw += dx
    this.pitch = klam(this.pitch + dy, -1.2, 1.2)
    if (dt > 0) this.#kast = [klam(dx / dt, -3, 3), klam(dy / dt, -2, 2)]
  }
  stanna() { this.#kast = [0, 0]; this.mal = null }
  gaTill(p: P) { this.mal = { x: p.x, z: p.z }; this.#fast = 0 }

  stega(dt: number, v: Vilja, k: PerspectiveCamera, drar: boolean) {
    dt = Math.min(dt, 0.25)
    if (!dt) return this.#stall(k)
    // Blicken glider ut en kort stund när man släpper
    if (!drar) {
      this.yaw += this.#kast[0] * dt
      this.pitch = klam(this.pitch + this.#kast[1] * dt, -1.2, 1.2)
      const ner = Math.exp(-dt * 7)
      this.#kast = [this.#kast[0] * ner, this.#kast[1] * ner]
    } else this.#kast = [this.#kast[0] * Math.exp(-dt * 20), this.#kast[1] * Math.exp(-dt * 20)]
    this.#vrid += (v.vrid * VRID - this.#vrid) * (1 - Math.exp(-dt * 10))
    this.yaw -= this.#vrid * dt

    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), l = Math.max(1, Math.hypot(v.fram, v.sida)), fart = v.spring ? SPRING : GANG
    let mx = ((v.fram * s - v.sida * c) / l) * fart, mz = ((v.fram * c + v.sida * s) / l) * fart
    if (v.fram || v.sida) this.mal = null
    if (this.mal) {
      const dx = this.mal.x - this.x, dz = this.mal.z - this.z, d = Math.hypot(dx, dz), f = Math.min(d * 2.2, klam(d * 0.55, GANG, SPRING))
      if (d < 0.12) this.mal = null
      else { mx = (dx / d) * f; mz = (dz / d) * f }
    }
    const mjuk = 1 - Math.exp(-dt * (mx || mz ? 9 : 12)), x0 = this.x, z0 = this.z
    this.#vx += (mx - this.#vx) * mjuk
    this.#vz += (mz - this.#vz) * mjuk
    // Korta steg, så att ingen vägg hinner hoppas över
    const steg = Math.ceil((Math.hypot(this.#vx, this.#vz) * dt) / 0.12) || 1
    for (let i = 0; i < steg; i++) {
      const p = this.#fri(this.x + (this.#vx * dt) / steg, this.z + (this.#vz * dt) / steg)
      this.x = p.x; this.z = p.z
    }
    // Står man stilla mot en häck på väg till ett mål är det lika bra att stanna
    if (this.mal) { this.#fast = Math.hypot(this.x - x0, this.z - z0) < dt * 0.5 ? this.#fast + dt : 0; if (this.#fast > 0.5) this.mal = null }
    this.#stall(k, 1 - Math.exp(-dt * 9))
  }

  #stall(k: PerspectiveCamera, mjuk = 1) {
    this.#y += (hojd(this.x, this.z) + OGON - this.#y) * mjuk
    k.position.set(this.x, this.#y, this.z)
    k.rotation.set(this.pitch, this.yaw + Math.PI, 0, 'YXZ')
  }

  /** Var man hamnar om man vill stå på en viss plats: ute, och på gatan om platsen är inne i ett hus. */
  #plats(x: number, z: number): P {
    const p = this.#fri(x, z)
    if (!this.#rum.some((r) => inne(r, p.x, p.z))) return p
    const n = narmasteGata(p.x, p.z)
    return this.#fri(n.x, n.z)
  }
  /** Närmaste plats där en människa får plats. */
  #fri(x: number, z: number): P {
    const rutor = this.#rutor
    x = klam(x, KANT.x0, KANT.x1); z = klam(z, KANT.z0, KANT.z1)
    if (!rutor) return { x, z }
    for (let varv = 0; varv < 4; varv++) {
      let flyttad = false
      const { vaggar, stolpar } = rutor.get(nyckel(Math.floor(x / RUTA), Math.floor(z / RUTA))) ?? TOM
      const ut = (nx: number, nz: number, r: number) => {
        const dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz)
        if (d >= r || d < 1e-6) return
        x = nx + (dx / d) * r; z = nz + (dz / d) * r; flyttad = true
      }
      for (const w of vaggar) { const p = narmastPa(w.a[0], w.a[1], w.b[0], w.b[1], x, z); ut(p.x, p.z, KROPP + (w.tjock ?? TJOCK[w.slag])) }
      for (const o of stolpar) if (!o.bil || !tomma.has(o.bil)) ut(o.x, o.z, KROPP + o.r)
      if (!flyttad) break
    }
    return { x, z }
  }
}
