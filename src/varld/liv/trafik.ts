/**
 * Fordonen: var de är, hur fort de kör och när de bromsar. Bakaxeln följer en kurva (vagar.ts) och resten av bilen hänger med, så att inget hjul glider.
 * En resa är en rad ben: fram i filen, in på en uppfart, ut igen baklänges. Ren räkning utan three.
 * Hjullastaren har inga hjul som styr: den viks på mitten så att framaxeln går i samma spår som bakaxeln.
 */
import type { Fordon, Korning } from './typer'
import { klamp, Kurva, langd, mjuk, mot, vinkel, type Lada } from './vagar'

export type Matt = Fordon['matt']
/** Så länge de riktiga modellerna inte finns. */
export const MATT: Record<'v70' | 'lastare' | 'ladcykel' | 'besok', Matt> = {
  v70: { langd: 4.71, bredd: 1.804, hjulbas: 2.755, hojd: 1.49, fram: 1.45 }, 
  lastare: { langd: 8.11, bredd: 2.68, hjulbas: 3.05, hojd: 3.67, fram: 0.96, midja: 1.525, redskap: { bredd: 3.51, bak: 1.6 } },
  ladcykel: { langd: 2.24, bredd: 0.9, hjulbas: 1.44, hojd: 1.38, fram: 0.66 }, besok: { langd: 4.79, bredd: 1.71, hjulbas: 2.65, hojd: 1.46, fram: 1.475 }
}
/** Vikplogen: hur långt framför framaxeln vingarna sitter i sin led, hur långa de är och hur tjocka med skär och snö. Skopan på sommaren: bredden, och var den börjar och slutar. */
export const PLOG = { led: 2.205, vinge: 1.97, djup: 0.5 }, SKOPA = { bredd: 2.75, fran: 1.5, till: 2.8 }
/** Så här står vingarna, vänster och höger. V-formen är 3,28 m bred, på gatan kastas snön åt höger och på en uppfart är plogen en skopa. */
export const VINGAR = { v: [-0.61, -0.61], gata: [0.5, -0.5], skopa: [0.55, 0.55] } as const satisfies Record<string, readonly [number, number]>
/** Så mycket viks den som mest, 40 grader, och så fort: radianer per sekund. */
const VIK = 0.698, VIKFART = 0.6

/** Det bilen ser framför sig. `r` = radien, `lat` = så mycket plats den vill ha i sidled. */
export interface Hinder { x: number; z: number; r: number; lat: number; vem: unknown }
/** Här svänger någon in eller backar ut: andra väntar utanför tills det är klart. */
export interface Zon { x: number; z: number; r: number }
export interface Ben {
  k: Kurva; fran: number; till: number
  /** Högsta farten, meter per sekund. På Kungsgårdsvägen går det fortare. */
  max: number
  bak?: boolean; blad?: number; vingar?: readonly [number, number]; blink?: -1 | 0 | 1; zon?: Zon
}
/** Bakaxelns läge och bakvagnens riktning. `styr` = ledvinkeln på den som är midjestyrd. */
export interface Pose { x: number; z: number; yaw: number; krok: number; styr: number }
export const pose = (): Pose => ({ x: 0, z: 0, yaw: 0, krok: 0, styr: 0 })

/** Hur fort man kan köra i varje punkt: krökningen bestämmer, och man bromsar in före kurvan. Räknas en gång per väg och fart. */
const farter = new WeakMap<Kurva, Map<number, Float32Array>>()
function farten(k: Kurva, max: number, tung = false) {
  let m = farter.get(k)
  if (!m) farter.set(k, (m = new Map()))
  let f = m.get(tung ? -max : max)
  if (!f) {
    m.set(tung ? -max : max, (f = new Float32Array(k.n)))
    for (let i = 0; i < k.n; i++) f[i] = Math.max(0.9, Math.min(k.x[i] < -116 ? max * 1.7 : max, Math.sqrt((tung ? 1 : 1.55) / (Math.abs(k.krok[i]) + 1e-4))))
    for (let i = k.n - 2; i >= 0; i--) f[i] = Math.min(f[i], Math.sqrt(f[i + 1] * f[i + 1] + 2 * (tung ? 0.8 : 1.2) * 0.25))
  }
  return f
}

/** Lådan från `fran` till `till` meter från en punkt, åt ett håll. */
function satt(d: Lada, x: number, z: number, s: number, c: number, fran: number, till: number, b: number) { const l = (fran + till) / 2; d.x = x + s * l; d.z = z + c * l; d.s = s; d.c = c; d.l = (till - fran) / 2; d.b = b }
/** En vinge på väg till sin vinkel: ett par sekunder, mjukt på slutet. */
const vrid = (a: number, b: number, dt: number) => (Math.abs(b - a) < 0.004 ? b : a + klamp((b - a) * 3, -0.6, 0.6) * dt)

export class Bil {
  x = 0; z = 0; yaw = 0
  syns = false
  /** Vilken av besöksbilarna den är den här gången. */
  sort = 0
  /** Meter per sekund längs vägen, alltid positiv. */
  v = 0
  s = 0
  /** Kör slingan moturs, mot de flesta andra. */
  moturs = false
  /** Kör ett ben just nu (också när den står och väntar på någon). */
  igang = false
  readonly k: Korning = { fart: 0, styr: 0, broms: false, blinkers: 0, ljus: 0, blad: 0 }
  /** Från bakaxeln till främre stötfångaren, och till den bakre. */
  fram = 0; akter = 0; bakaxel = 0
  matt!: Matt
  /** Från bakaxeln till midjan där den viks. 0 = framhjulen styr. */
  led = 0
  /** Delarna den består av där de är just nu, som lådor: en för en bil, bakvagn, framvagn och plogens två vingar för lastaren. */
  readonly delar: Lada[] = []
  /** Dit plogen är på väg: benen säger till, och regin när den står. */
  readonly mal = { blad: 0, v: 0, h: 0 }
  /** Den som den har stannat för, och hur länge. */
  stoppadAv: unknown = null
  vantat = 0
  /** Sista utvägen: den som den har fått gå före, tills den är förbi. */
  fore: Bil | null = null
  /** Meter fritt framför. */
  fri = 99
  #ben: Ben[] = []
  #nr = 0
  #vila = 0
  #blink = 0 // sekunder kvar av att blinka med lyset
  #f: Float32Array | null = null
  // Skillnaden mot kurvan när den byter ben, tonas bort medan den rullar
  #ox = 0; #oz = 0; #oy = 0
  /** Går åt sidan runt någon: från, till, hur långt (positivt åt höger), på hur många meter den svänger ut och tillbaka och hur fort. */
  sidan = { fran: 0, till: 0, ut: 0, in: 5, ton: 5, fart: 1.7 }
  #p = pose()
  #q = pose()
  #r = { x: 0, z: 0, rikt: 0, krok: 0 }
  // Redskapet längst fram, räknat från midjan: halva bredden, var det börjar och var det slutar
  #halv = 0; #fran = 0; #till = 0

  constructor(readonly namn: string, matt: Matt) { this.sattMatt(matt) }
  sattMatt(m: Matt) {
    this.matt = m; this.bakaxel = m.hjulbas - m.fram; this.fram = this.bakaxel + m.langd / 2; this.akter = m.langd / 2 - this.bakaxel
    this.led = m.midja ? m.hjulbas - m.midja : 0
    this.delar.length = 0
    for (let i = this.led ? (this.k.vingar ? 4 : 3) : 1; i--;) this.delar.push({ vem: this, x: 0, z: 0, s: 0, c: 1, l: 0, b: 0 })
    this.#mat(); this.#lagg()
  }
  /** Lastaren har plogen på, eller skopan. */
  plogen(pa: boolean) { const { k } = this; k.vingar = pa ? [...VINGAR.v] : undefined; k.blad = this.mal.blad = 0; this.vika(VINGAR.v); this.sattMatt(this.matt) }
  /** Ställer vingarna. Det tar ett par sekunder. */
  vika(v: readonly [number, number]) { this.mal.v = v[0]; this.mal.h = v[1] }
  /** Hur brett och långt redskapet är: vingarna ändrar det. */
  #mat() {
    const m = this.matt, { vingar: v } = this.k
    if (!this.led) return
    const f = m.midja!
    if (!v) { this.#fran = f + SKOPA.fran; this.#till = f + SKOPA.till; this.#halv = SKOPA.bredd / 2; this.fram = this.led + this.#till; return }
    const a = Math.sin(v[0]) * PLOG.vinge, b = Math.sin(v[1]) * PLOG.vinge
    this.#halv = Math.max(Math.cos(v[0]), Math.cos(v[1])) * PLOG.vinge
    this.#till = f + PLOG.led + Math.max(0, a, b) + PLOG.djup / 2; this.#fran = f + PLOG.led + Math.min(0, a, b) - PLOG.djup / 2
    this.fram = this.led + this.#till
  }
  #lagg() { this.lador(this.nu(this.#q), this.delar) }
  /** Halva bredden där den är som bredast. */
  get halva() { return this.led ? Math.max(this.#halv, this.matt.bredd / 2) : this.matt.bredd / 2 }
  /** Var delarna är när bakaxeln är i p. */
  lador(p: Pose, D: Lada[]) {
    const m = this.matt, S = Math.sin(p.yaw), C = Math.cos(p.yaw)
    if (!this.led) { satt(D[0], p.x, p.z, S, C, -this.akter, this.fram, m.bredd / 2); return }
    const mx = p.x + S * this.led, mz = p.z + C * this.led, a = p.yaw + p.styr, s = Math.sin(a), c = Math.cos(a), v = this.k.vingar, f = m.midja!
    satt(D[0], mx, mz, S, C, -this.led - this.akter, 0, m.bredd / 2)
    satt(D[1], mx, mz, s, c, 0, v ? f + 1.1 : this.#fran, m.bredd / 2)
    if (!v) { satt(D[2], mx, mz, s, c, this.#fran, this.#till, this.#halv); return }
    // Vingarna går från leden i mitten och ut åt sidan: åt vänster är riktningen + 90 grader
    const px = mx + s * (f + PLOG.led), pz = mz + c * (f + PLOG.led)
    for (let i = 0; i < 2; i++) { const w = a + (i ? -1 : 1) * (Math.PI / 2 - v[i]); satt(D[2 + i], px, pz, Math.sin(w), Math.cos(w), 0, PLOG.vinge, PLOG.djup / 2) }
  }
  get ben(): Ben | null { return this.igang ? this.#ben[this.#nr] : null }
  get nasta(): Ben | null { return this.igang ? this.#ben[this.#nr + 1] ?? null : null }
  get backar() { return !!this.ben?.bak }
  get rullar() { return this.v > 0.15 }

  /** Ställer bilen med bakaxeln i (x, z). */
  stall(x: number, z: number, yaw: number) { this.igang = false; this.v = 0; this.yaw = yaw; this.x = x + Math.sin(yaw) * this.bakaxel; this.z = z + Math.cos(yaw) * this.bakaxel; this.#ox = this.#oz = this.#oy = 0; this.sidan.ut = 0; this.k.fart = this.k.styr = this.k.ljus = 0; this.k.broms = false; this.k.blinkers = 0; this.stoppadAv = this.fore = null; this.#lagg() }
  kor(ben: Ben[]) {
    this.#ben = ben; this.#nr = -1; this.igang = true; this.#vila = 0
    this.#byt()
  }
  blinka() { this.#blink = 1.1 }

  /** Bakaxelns läge s meter in på benet. */
  pose(s: number, ut: Pose = this.#p, ben: Ben = this.#ben[this.#nr]): Pose {
    this.#spar(s, ut, ben)
    ut.styr = 0
    if (this.led) {
      // Den viks så att framaxeln hamnar på samma kurva. På en cirkel med radien R blir det 2·atan(midja/R)
      const f = this.#spar(s + (ben.bak ? -1 : 1) * this.matt.hjulbas, this.#q, ben), S = Math.sin(ut.yaw), C = Math.cos(ut.yaw)
      ut.styr = klamp(vinkel(mot(ut.x + S * this.led, ut.z + C * this.led, f.x, f.z) - ut.yaw), -VIK, VIK)
    }
    return ut
  }
  /** Kurvan, med det som den går åt sidan. */
  #spar(s: number, ut: Pose, ben: Ben): Pose {
    const q = ben.k.bortom(s, this.#r), S = this.sidan
    ut.x = q.x; ut.z = q.z; ut.krok = q.krok; ut.yaw = q.rikt
    if (S.ut) {
      const a = klamp((s - S.fran) / S.in), b = klamp((S.till - s) / S.ton), d = S.ut * mjuk(a) * mjuk(b), e = S.ut * ((6 * a * (1 - a) * mjuk(b)) / S.in - (6 * b * (1 - b) * mjuk(a)) / S.ton)
      ut.x -= Math.cos(q.rikt) * d; ut.z += Math.sin(q.rikt) * d
      ut.yaw -= Math.atan(e)
    }
    if (ben.bak) ut.yaw += Math.PI
    return ut
  }
  #byt() {
    const forra = this.#ben[this.#nr], b = this.#ben[++this.#nr]
    if (!b) { this.igang = false; this.v = 0; this.k.fart = 0; this.k.broms = false; this.k.blinkers = 0; return }
    if (forra && !!forra.bak !== !!b.bak) { this.#vila = this.led ? 1.15 : 0.8; this.v = 0 }
    this.s = b.fran; this.#f = farten(b.k, b.max, !!this.led); this.sidan.ut = 0
    // Byter mjukt om den redan står där. Annars kommer den utifrån
    const p = this.pose(this.s)
    this.#ox = this.x - Math.sin(this.yaw) * this.bakaxel - p.x; this.#oz = this.z - Math.cos(this.yaw) * this.bakaxel - p.z; this.#oy = vinkel(this.yaw - p.yaw)
    if (langd(this.#ox, this.#oz) > 1.5) { this.#ox = this.#oz = this.#oy = 0; this.v = 0; this.k.styr = this.#stall().styr }
  }
  #stall() {
    const p = this.pose(this.s)
    this.yaw = vinkel(p.yaw + this.#oy)
    this.x = p.x + this.#ox + Math.sin(this.yaw) * this.bakaxel; this.z = p.z + this.#oz + Math.cos(this.yaw) * this.bakaxel
    return p
  }

  /** `far` = får den svänga in i nästa bens zon? Frågas bara när det är dags. */
  stega(dt: number, far: (z: Zon) => boolean, slapp: () => void) {
    const k = this.k, tung = !!this.led
    this.#redskapet(dt)
    if (!this.igang) { k.fart = 0; k.broms = false; k.ljus += (0 - k.ljus) * Math.min(1, dt * 2); k.styr *= Math.max(0, 1 - dt * 2); return }
    let b = this.#ben[this.#nr]
    const n = this.#ben[this.#nr + 1], kvar = b.till - this.s
    this.#vila = Math.max(0, this.#vila - dt)
    // Rullar vidare in på nästa ben om det går åt samma håll och är fritt
    let slut = 0
    if (n && !!n.bak === !!b.bak && kvar < 14 && (!n.zon || far(n.zon))) slut = Math.min(b.max, farten(n.k, n.max, tung)[Math.min(n.k.n - 1, Math.round(n.fran / 0.25))])
    let vill = this.#vila > 0 ? 0 : Math.min(this.#f![Math.min(b.k.n - 1, Math.floor(this.s / 0.25))], Math.sqrt(slut * slut + 2 * (tung ? 0.85 : 1.3) * Math.max(0, kvar)) + 0.04)
    if (this.sidan.ut) { vill = Math.min(vill, this.sidan.fart); if (this.s > this.sidan.till) this.sidan.ut = 0 }
    const fri = this.#vila > 0 ? 0 : this.fri
    vill = fri < 0.12 ? 0 : Math.min(vill, Math.sqrt(2 * 1.9 * fri))
    const forr = this.v
    if (this.v > vill) this.v = Math.max(vill, this.v - (fri < (this.v * this.v) / 5.2 ? 9 : 2.7) * dt)
    else this.v = Math.min(vill, this.v + (tung ? 0.65 : b.bak ? 0.7 : 1.35) * dt)
    if (!this.v && fri < 0.5 && this.stoppadAv) this.vantat += dt
    else if (this.v > 0.4) this.vantat = 0
    const ds = Math.min(this.v * dt, Math.max(0, kvar)), ton = Math.exp(-ds / 1.4)
    this.s += ds
    this.#ox *= ton; this.#oz *= ton; this.#oy *= ton
    const p = this.#stall(), stang = tung ? p.styr : klamp(Math.atan(this.matt.hjulbas * p.krok) * (b.bak ? -1 : 1), -0.7, 0.7), fort = dt * (tung ? VIKFART : 1.1)
    k.styr += klamp(stang - k.styr, -fort, fort)
    this.#lagg()
    k.fart = (b.bak ? -1 : 1) * this.v
    k.broms = this.v < forr - dt * 0.7 || (this.v < 0.05 && this.#vila <= 0)
    k.blinkers = b.blink || (n?.blink && kvar < 26 ? n.blink : 0) || 0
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

  /** Plogen upp och ner, och vingarna: tungt och mjukt. */
  #redskapet(dt: number) {
    const { k, mal } = this, b = this.ben, v = k.vingar
    if (b) { mal.blad = b.blad ?? 0; if (b.vingar) this.vika(b.vingar) }
    k.blad = (k.blad ?? 0) + klamp(mal.blad - (k.blad ?? 0), -dt * 0.6, dt * 0.6)
    if (!v || (v[0] === mal.v && v[1] === mal.h)) return
    v[0] = vrid(v[0], mal.v, dt); v[1] = vrid(v[1], mal.h, dt)
    this.#mat(); this.#lagg()
  }

  /** Ligger punkten i lådan när bakaxeln är i p? Marginaler i sidled, framåt och bakåt. */
  i(p: Pose, x: number, z: number, lat: number, fram: number, bak: number) {
    const a = x - p.x, b = z - p.z, S = Math.sin(p.yaw), C = Math.cos(p.yaw), l = a * S + b * C, t = a * C - b * S, h = this.matt.bredd / 2 + lat
    if (!this.led) return l < this.fram + fram && l > -this.akter - bak && Math.abs(t) < h
    // Vikt på mitten: bakvagnen till midjan, och framvagnen därifrån i sin egen riktning
    const u = l - this.led
    if (u > -this.led - this.akter - bak && u <= 0 && Math.abs(t) < h) return true
    const s = Math.sin(p.styr), c = Math.cos(p.styr), L = u * c + t * s, T = Math.abs(t * c - u * s)
    return L > 0 && ((L < this.#fran && T < h) || (L > this.#fran - bak && L < this.#till + fram && T < this.#halv + lat))
  }
  /** Där den är just nu, för den som ska hålla sig undan. */
  nu(ut: Pose = this.#p): Pose { ut.x = this.x - Math.sin(this.yaw) * this.bakaxel; ut.z = this.z - Math.cos(this.yaw) * this.bakaxel; ut.yaw = this.yaw; ut.styr = this.k.styr; return ut }
  /** Var den är om t sekunder om den fortsätter som nu. */
  om(t: number, ut: Pose = this.#p): Pose { const b = this.ben; return b ? this.pose(Math.min(b.till, this.s + Math.max(this.v, this.vantat ? 0 : 1.2) * t), ut) : this.nu(ut) }

  /** Har två bilar väntat länge på varandra, på själva bilen eller på en plats som den andra har bokat, kör den ene. */
  #gar(o: Bil) {
    if (this.vantat > 20 && o.igang && o.stoppadAv === this && this.namn < o.namn) this.fore = o
    return this.fore === o
  }
  /** Mäter hur långt det är fritt framför, och för vem den bromsar. */
  se(hinder: readonly Hinder[], antal: number, zoner: readonly { b: Bil; z: Zon }[]) {
    const b = this.ben
    this.stoppadAv = null; this.fri = 99
    if (!b) { this.fore = null; return }
    if (this.fore && (!this.fore.igang || langd(this.fore.x - this.x, this.fore.z - this.z) > 16)) this.fore = null
    const langt = 5 + (this.v * this.v) / 3.2, slut = Math.min(b.till, this.s + langt), fram = b.bak ? 0.2 : 0.3, bak = b.bak ? 0.5 : 0.05, lucka = b.bak ? 1.3 : 2.75
    let inne = 0
    for (let s = this.s, j = 0; s <= slut + 0.01; s += 0.6, j++) {
      const p = this.pose(s)
      if (j < 3) { p.x += this.#ox; p.z += this.#oz }
      for (let i = 0; i < antal; i++) {
        const h = hinder[i] // den som väntat länge på en parkerad bil smyger förbi med mindre marginal
        if (h.vem === this || !this.i(p, h.x, h.z, h.r + (this.sidan.ut ? Math.min(0.22, h.lat) : this.vantat > 12 && h.vem instanceof Bil && !h.vem.igang ? -0.08 : h.lat), h.r + fram, h.r + bak)) continue
        if (h.vem instanceof Bil && this.#gar(h.vem)) continue
        // Står den redan för nära (någon kom fram till bilen) räcker det att vänta
        const d = Math.max(0, s - this.s - lucka)
        if (d < this.fri) { this.fri = d; this.stoppadAv = h.vem }
      }
      for (let i = 0; i < zoner.length; i++) {
        const { b: vem, z } = zoner[i]
        if (vem === this || inne & (1 << i) || this.#gar(vem)) continue
        const fx = p.x + Math.sin(p.yaw) * this.fram - z.x, fz = p.z + Math.cos(p.yaw) * this.fram - z.z
        if (fx * fx + fz * fz >= z.r * z.r) continue
        if (!j) inne |= 1 << i // redan inne: kör klart
        else { const d = Math.max(0, s - this.s - 0.8); if (d < this.fri) { this.fri = d; this.stoppadAv = vem } }
      }
      if (this.stoppadAv) return
    }
  }
}
