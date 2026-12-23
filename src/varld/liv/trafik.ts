/**
 * Fordonen: var de är, hur fort de kör och när de bromsar. Bakaxeln följer en kurva (vagar.ts) och resten av bilen hänger med, så att inget hjul glider.
 * En resa är en rad ben: fram i filen, in på en uppfart, ut igen baklänges. Ren räkning utan three.
 */
import type { Fordon, Korning } from './typer'
import { klamp, Kurva, langd, mjuk, vinkel } from './vagar'

export type Matt = Fordon['matt']
/** Så länge de riktiga modellerna inte finns. */
export const MATT: Record<'v70' | 'traktor' | 'ladcykel' | 'besok', Matt> = {
  v70: { langd: 4.71, bredd: 1.804, hjulbas: 2.755, hojd: 1.49, fram: 1.45 }, traktor: { langd: 5, bredd: 2.15, hjulbas: 2.5, hojd: 2.95, fram: 0.98 },
  ladcykel: { langd: 2.24, bredd: 0.9, hjulbas: 1.44, hojd: 1.38, fram: 0.66 }, besok: { langd: 4.79, bredd: 1.71, hjulbas: 2.65, hojd: 1.46, fram: 1.475 }
}

/** Det bilen ser framför sig. `r` = radien, `lat` = så mycket plats den vill ha i sidled. */
export interface Hinder { x: number; z: number; r: number; lat: number; vem: unknown }
/** Här svänger någon in eller backar ut: andra väntar utanför tills det är klart. */
export interface Zon { x: number; z: number; r: number }
export interface Ben {
  k: Kurva; fran: number; till: number
  /** Högsta farten, meter per sekund. På Kungsgårdsvägen går det fortare. */
  max: number
  bak?: boolean; blad?: number; blink?: -1 | 0 | 1; zon?: Zon
}
interface Pose { x: number; z: number; yaw: number; krok: number }

/** Hur fort man kan köra i varje punkt: krökningen bestämmer, och man bromsar in före kurvan. Räknas en gång per väg och fart. */
const farter = new WeakMap<Kurva, Map<number, Float32Array>>()
function farten(k: Kurva, max: number) {
  let m = farter.get(k)
  if (!m) farter.set(k, (m = new Map()))
  let f = m.get(max)
  if (!f) {
    m.set(max, (f = new Float32Array(k.n)))
    for (let i = 0; i < k.n; i++) f[i] = Math.max(0.9, Math.min(k.x[i] < -116 ? max * 1.7 : max, Math.sqrt(1.55 / (Math.abs(k.krok[i]) + 1e-4))))
    for (let i = k.n - 2; i >= 0; i--) f[i] = Math.min(f[i], Math.sqrt(f[i + 1] * f[i + 1] + 2 * 1.2 * 0.25))
  }
  return f
}

export class Bil {
  x = 0; z = 0; yaw = 0
  syns = false
  /** Vilken av besöksbilarna den är den här gången. */
  sort = 0
  /** Meter per sekund längs vägen, alltid positiv. */
  v = 0
  s = 0
  /** Kör ett ben just nu (också när den står och väntar på någon). */
  igang = false
  readonly k: Korning = { fart: 0, styr: 0, broms: false, blinkers: 0, ljus: 0, blad: 0 }
  /** Från bakaxeln till främre stötfångaren, och till den bakre. */
  fram = 0; akter = 0; bakaxel = 0
  matt!: Matt
  /** Den som den har stannat för, och hur länge. */
  stoppadAv: unknown = null
  vantat = 0
  /** Meter fritt framför. */
  fri = 99
  #ben: Ben[] = []
  #nr = 0
  #vila = 0
  #blink = 0 // sekunder kvar av att blinka med lyset
  #f: Float32Array | null = null
  // Skillnaden mot kurvan när den byter ben, tonas bort medan den rullar
  #ox = 0; #oz = 0; #oy = 0
  /** Går åt sidan runt någon: från, till, hur långt (positivt åt höger) och på hur många meter den svänger tillbaka. */
  sidan = { fran: 0, till: 0, ut: 0, ton: 5 }
  #p: Pose = { x: 0, z: 0, yaw: 0, krok: 0 }
  #r = { x: 0, z: 0, rikt: 0, krok: 0 }

  constructor(readonly namn: string, matt: Matt) { this.sattMatt(matt) }
  sattMatt(m: Matt) { this.matt = m; this.bakaxel = m.hjulbas - m.fram; this.fram = this.bakaxel + m.langd / 2; this.akter = m.langd / 2 - this.bakaxel }
  get ben(): Ben | null { return this.igang ? this.#ben[this.#nr] : null }
  get nasta(): Ben | null { return this.igang ? this.#ben[this.#nr + 1] ?? null : null }
  get backar() { return !!this.ben?.bak }
  get rullar() { return this.v > 0.15 }

  /** Ställer bilen med bakaxeln i (x, z). */
  stall(x: number, z: number, yaw: number) { this.igang = false; this.v = 0; this.yaw = yaw; this.x = x + Math.sin(yaw) * this.bakaxel; this.z = z + Math.cos(yaw) * this.bakaxel; this.#ox = this.#oz = this.#oy = 0; this.sidan.ut = 0; this.k.fart = this.k.styr = this.k.ljus = 0; this.k.broms = false; this.k.blinkers = 0; this.stoppadAv = null }
  kor(ben: Ben[]) {
    this.#ben = ben; this.#nr = -1; this.igang = true; this.#vila = 0
    this.#byt()
  }
  blinka() { this.#blink = 1.1 }

  /** Bakaxelns läge s meter in på benet. */
  pose(s: number, ut: Pose = this.#p, ben: Ben = this.#ben[this.#nr]): Pose {
    const q = ben.k.punkt(s, this.#r), S = this.sidan
    ut.x = q.x; ut.z = q.z; ut.krok = q.krok; ut.yaw = q.rikt
    if (S.ut) {
      const a = klamp((s - S.fran) / 5), b = klamp((S.till - s) / S.ton), d = S.ut * mjuk(a) * mjuk(b), e = S.ut * ((6 * a * (1 - a) * mjuk(b)) / 5 - (6 * b * (1 - b) * mjuk(a)) / S.ton)
      ut.x -= Math.cos(q.rikt) * d; ut.z += Math.sin(q.rikt) * d
      ut.yaw -= Math.atan(e)
    }
    if (ben.bak) ut.yaw += Math.PI
    return ut
  }
  #byt() {
    const forra = this.#ben[this.#nr], b = this.#ben[++this.#nr]
    if (!b) { this.igang = false; this.v = 0; this.k.fart = 0; this.k.broms = false; this.k.blinkers = 0; return }
    if (forra && !!forra.bak !== !!b.bak) { this.#vila = 0.8; this.v = 0 }
    this.s = b.fran; this.#f = farten(b.k, b.max); this.sidan.ut = 0
    // Byter mjukt om den redan står där. Annars kommer den utifrån
    const p = this.pose(this.s)
    this.#ox = this.x - Math.sin(this.yaw) * this.bakaxel - p.x; this.#oz = this.z - Math.cos(this.yaw) * this.bakaxel - p.z; this.#oy = vinkel(this.yaw - p.yaw)
    if (langd(this.#ox, this.#oz) > 1.5) { this.#ox = this.#oz = this.#oy = 0; this.v = 0; this.#stall() }
  }
  #stall() {
    const p = this.pose(this.s)
    this.yaw = vinkel(p.yaw + this.#oy)
    this.x = p.x + this.#ox + Math.sin(this.yaw) * this.bakaxel; this.z = p.z + this.#oz + Math.cos(this.yaw) * this.bakaxel
    return p
  }

  /** `far` = får den svänga in i nästa bens zon? Frågas bara när det är dags. */
  stega(dt: number, far: (z: Zon) => boolean, slapp: () => void) {
    const k = this.k
    if (!this.igang) { k.fart = 0; k.broms = false; k.ljus += (0 - k.ljus) * Math.min(1, dt * 2); k.styr *= Math.max(0, 1 - dt * 2); return }
    let b = this.#ben[this.#nr]
    const n = this.#ben[this.#nr + 1], kvar = b.till - this.s
    this.#vila = Math.max(0, this.#vila - dt)
    // Rullar vidare in på nästa ben om det går åt samma håll och är fritt
    let slut = 0
    if (n && !!n.bak === !!b.bak && kvar < 14 && (!n.zon || far(n.zon))) slut = Math.min(b.max, farten(n.k, n.max)[Math.min(n.k.n - 1, Math.round(n.fran / 0.25))])
    let vill = this.#vila > 0 ? 0 : Math.min(this.#f![Math.min(b.k.n - 1, Math.floor(this.s / 0.25))], Math.sqrt(slut * slut + 2 * 1.3 * Math.max(0, kvar)) + 0.04)
    if (this.sidan.ut) { vill = Math.min(vill, 1.7); if (this.s > this.sidan.till) this.sidan.ut = 0 }
    const fri = this.#vila > 0 ? 0 : this.fri
    vill = fri < 0.12 ? 0 : Math.min(vill, Math.sqrt(2 * 1.9 * fri))
    const forr = this.v
    if (this.v > vill) this.v = Math.max(vill, this.v - (fri < (this.v * this.v) / 5.2 ? 9 : 2.7) * dt)
    else this.v = Math.min(vill, this.v + (b.bak ? 0.7 : 1.35) * dt)
    if (!this.v && fri < 0.5 && this.stoppadAv) this.vantat += dt
    else if (this.v > 0.4) this.vantat = 0
    const ds = Math.min(this.v * dt, Math.max(0, kvar)), ton = Math.exp(-ds / 1.4)
    this.s += ds
    this.#ox *= ton; this.#oz *= ton; this.#oy *= ton
    const p = this.#stall(), stang = klamp(Math.atan(this.matt.hjulbas * p.krok) * (b.bak ? -1 : 1), -0.7, 0.7)
    k.styr += klamp(stang - k.styr, -dt * 1.1, dt * 1.1)
    k.fart = (b.bak ? -1 : 1) * this.v
    k.broms = this.v < forr - dt * 0.7 || (this.v < 0.05 && this.#vila <= 0)
    k.blinkers = b.blink || (n?.blink && kvar < 26 ? n.blink : 0) || 0
    k.blad = (k.blad ?? 0) + klamp((b.blad ?? 0) - (k.blad ?? 0), -dt * 0.9, dt * 0.9)
    // Två blink med lyset: två tiondelar släckt i taget
    this.#blink = Math.max(0, this.#blink - dt)
    k.ljus = this.#blink > 0 && this.#blink % 0.55 > 0.3 ? 0.12 : Math.min(1, Math.max(k.ljus, 0.12) + dt * 3)
    if (kvar - ds < 0.04) {
      if (n?.zon && !far(n.zon)) { this.v = 0; return }
      if (b.zon && b.zon !== n?.zon) slapp()
      b = n
      this.#byt()
    }
  }

  /** Ligger punkten i lådan när bakaxeln är i p? Marginaler i sidled, framåt och bakåt. */
  i(p: Pose, x: number, z: number, lat: number, fram: number, bak: number) {
    const a = x - p.x, b = z - p.z, S = Math.sin(p.yaw), C = Math.cos(p.yaw), l = a * S + b * C
    return l < this.fram + fram && l > -this.akter - bak && Math.abs(a * C - b * S) < this.matt.bredd / 2 + lat
  }
  /** Där den är just nu, för den som ska hålla sig undan. */
  nu(ut: Pose = this.#p): Pose { ut.x = this.x - Math.sin(this.yaw) * this.bakaxel; ut.z = this.z - Math.cos(this.yaw) * this.bakaxel; ut.yaw = this.yaw; return ut }
  /** Var den är om t sekunder om den fortsätter som nu. */
  om(t: number, ut: Pose = this.#p): Pose { const b = this.ben; return b ? this.pose(Math.min(b.till, this.s + Math.max(this.v, this.vantat ? 0 : 1.2) * t), ut) : this.nu(ut) }

  /** Mäter hur långt det är fritt framför, och för vem den bromsar. */
  se(hinder: readonly Hinder[], antal: number, zoner: readonly { b: Bil; z: Zon }[]) {
    const b = this.ben
    this.stoppadAv = null; this.fri = 99
    if (!b) return
    const langt = 5 + (this.v * this.v) / 3.2, slut = Math.min(b.till, this.s + langt), fram = b.bak ? 0.2 : 0.3, bak = b.bak ? 0.5 : 0.05, lucka = b.bak ? 1.3 : 2.75
    let inne = 0
    for (let s = this.s, j = 0; s <= slut + 0.01; s += 0.6, j++) {
      const p = this.pose(s)
      if (j < 3) { p.x += this.#ox; p.z += this.#oz }
      for (let i = 0; i < antal; i++) {
        const h = hinder[i] // den som väntat länge på en parkerad bil smyger förbi med mindre marginal
        if (h.vem === this || !this.i(p, h.x, h.z, h.r + (this.sidan.ut ? Math.min(0.22, h.lat) : this.vantat > 12 && h.vem instanceof Bil && !h.vem.igang ? -0.08 : h.lat), h.r + fram, h.r + bak)) continue
        // Sista utvägen om två bilar väntat länge på varandra: den ene kör
        if (this.vantat > 20 && h.vem instanceof Bil && h.vem.igang && h.vem.stoppadAv === this && this.namn < h.vem.namn) continue
        // Står den redan för nära (någon kom fram till bilen) räcker det att vänta
        const d = Math.max(0, s - this.s - lucka)
        if (d < this.fri) { this.fri = d; this.stoppadAv = h.vem }
      }
      for (let i = 0; i < zoner.length; i++) {
        const { b: vem, z } = zoner[i]
        if (vem === this || inne & (1 << i)) continue
        const fx = p.x + Math.sin(p.yaw) * this.fram - z.x, fz = p.z + Math.cos(p.yaw) * this.fram - z.z
        if (fx * fx + fz * fz >= z.r * z.r) continue
        if (!j) inne |= 1 << i // redan inne: kör klart
        else { const d = Math.max(0, s - this.s - 0.8); if (d < this.fri) { this.fri = d; this.stoppadAv = vem } }
      }
      if (this.stoppadAv) return
    }
  }
}
