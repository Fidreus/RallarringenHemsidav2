/**
 * Fåglarnas liv: var de är, vad de gör och vad de är rädda för. Ren räkning utan three, provas i node med verktyg/fagelprov.mjs.
 * De lever i flockar som sitter på en nock, ett plank eller en gräsmatta en stund och sedan flyger vidare. Skräms en lyfter hela flocken nästan samtidigt. Småfåglarna byter dessutom plats inom flocken hela tiden.
 * En flykt är en färdig båge: bägge ändarna är riktiga platser, och höjden däremellan är räknad över allt som står i vägen (platser.ts) innan de lyfter. Därför flyger ingen genom ett hus eller ett träd.
 * De väljer helst ställen som syns från kameran, men bara när ingen annan flock redan syns: då märks de utan att bli fler. Kommer det någon till stället de är på väg till byter de mål i luften.
 * Tornseglarna landar aldrig. De svänger runt en punkt högt över taken.
 */
import { gronska, ytslag } from '../../../gata/mark/former'
import { hojd } from '../../../gata/hojd'
import { slump } from '../../../slump'
import type { Kvalitet, Lage } from '../../../typer'
import { klamp, mjuk, skapaFalt, vinkel, type Falt } from '../../vagar'
import type { Omgivning } from '../matt'
import { MATT, type Art, type Matt } from './arter'
import { Platser, type Stang } from './platser'
import { nyPose, type Pose } from './pose'

const { sin, cos, sqrt, abs, min, max, exp, PI, atan2, hypot, floor, ceil } = Math, TVA = PI * 2
type Slump = () => number
const mellan = (r: Slump, a: number, b: number) => a + (b - a) * r()
/** Så stor del av vägen till målet på h sekunder. */
const m1 = (h: number, tau: number) => 1 - exp(-h / tau)

/** Hur en art beter sig. */
interface Vana {
  /** Meter per sekund i flykten. bage = slår, fäller ihop vingarna och slår igen. jamn = slår hela tiden, med korta glid. */
  fart: number; flykt: 'bage' | 'jamn'
  /** Längsta stigning, och luften över det den flyger över, och över öppen mark. */
  stig: number; luft: number; lagst: number
  /** Skuttets längd, höjd och tid. gar = farten när den går, 0 = den hoppar bara. */
  hopp: readonly [langd: number, hojd: number, tid: number]; gar: number
  /** Hur gärna den väljer mark, nock, plank och lykta. */
  val: readonly [mark: number, nock: number, plank: number, lykta: number]
  /** Sekunder på samma ställe: på marken och uppe. */
  stannar: readonly [mark: readonly [number, number], uppe: readonly [number, number]]
  /** Så nära får en människa komma. En katt får inte komma lika nära. */
  skygg: number
  /** Meter mellan flockens fåglar: tätast, och ungefär så utspridda på marken. */
  tatt: number; spridd: number
  /** Sekunder mellan de egna småflygningarna i flocken, 0 = inga. */
  egen: number
}
const TRASTVANA: Vana = { fart: 9.5, flykt: 'jamn', stig: 0.8, luft: 0.9, lagst: 0.9, hopp: [0.2, 0.035, 0.2], gar: 0, val: [0.74, 0.1, 0.12, 0.04], stannar: [[24, 60], [10, 28]], skygg: 4.6, tatt: 0.6, spridd: 3, egen: 0 }
const SMAVANA: Vana = { fart: 8.2, flykt: 'bage', stig: 0.95, luft: 0.8, lagst: 1.2, hopp: [0.085, 0.018, 0.13], gar: 0, val: [0.44, 0.1, 0.46, 0], stannar: [[14, 34], [10, 26]], skygg: 3.4, tatt: 0.14, spridd: 1.6, egen: 8 }
const VANA: Record<Exclude<Art, 'tornseglare'>, Vana> = {
  koltrast: TRASTVANA, koltrasthona: TRASTVANA,
  skata: { fart: 8.5, flykt: 'jamn', stig: 0.62, luft: 1.2, lagst: 2, hopp: [0.42, 0.09, 0.27], gar: 0.42, val: [0.56, 0.36, 0.04, 0.04], stannar: [[24, 60], [16, 45]], skygg: 6.2, tatt: 0.9, spridd: 4, egen: 0 },
  talgoxe: SMAVANA, 'gråsparv': SMAVANA, 'gråsparvhona': SMAVANA,
  kaja: { fart: 10, flykt: 'jamn', stig: 0.6, luft: 1.4, lagst: 3, hopp: [0.3, 0.06, 0.24], gar: 0.5, val: [0.25, 0.75, 0, 0], stannar: [[22, 45], [35, 90]], skygg: 6, tatt: 0.42, spridd: 3, egen: 0 },
  domherre: { ...SMAVANA, val: [0.68, 0.06, 0.26, 0], stannar: [[30, 75], [16, 40]], egen: 16, spridd: 1.2 }, domherrehona: { ...SMAVANA, val: [0.68, 0.06, 0.26, 0], stannar: [[30, 75], [16, 40]], egen: 16, spridd: 1.2 }
}

/** Alla fåglar som finns, flock för flock, och i vilka lägen och från vilken kvalitet var och en är med. 0 = aldrig, 1 = bara hög, 2 = mellan och hög, 3 = alla. */
const ALLA: readonly { art: Art; flock: number; dag: number; jul: number }[] = [
  { art: 'koltrast', flock: 0, dag: 3, jul: 3 }, { art: 'koltrasthona', flock: 1, dag: 3, jul: 0 }, { art: 'koltrast', flock: 2, dag: 1, jul: 0 },
  { art: 'skata', flock: 3, dag: 3, jul: 2 }, { art: 'skata', flock: 3, dag: 1, jul: 0 },
  { art: 'talgoxe', flock: 4, dag: 3, jul: 3 }, { art: 'talgoxe', flock: 4, dag: 2, jul: 3 }, { art: 'talgoxe', flock: 4, dag: 1, jul: 1 },
  { art: 'gråsparv', flock: 4, dag: 3, jul: 0 }, { art: 'gråsparvhona', flock: 4, dag: 2, jul: 0 }, { art: 'gråsparv', flock: 4, dag: 1, jul: 0 },
  { art: 'kaja', flock: 5, dag: 3, jul: 0 }, { art: 'kaja', flock: 5, dag: 2, jul: 0 }, { art: 'kaja', flock: 5, dag: 1, jul: 0 },
  { art: 'domherre', flock: 6, dag: 0, jul: 3 }, { art: 'domherrehona', flock: 6, dag: 0, jul: 2 },
  ...[3, 3, 3, 3, 2, 1, 1].map((dag) => ({ art: 'tornseglare' as Art, flock: 7, dag, jul: 0 }))
]
const NIVA: Record<Kvalitet, number> = { hog: 1, mellan: 2, lag: 3 }
export const fagellista = (kval: Kvalitet) => ALLA.filter((a) => max(a.dag, a.jul) >= NIVA[kval])

const PUNKTER = 80
export class Fagel {
  readonly p: Pose = nyPose()
  readonly m: Matt; readonly v: Vana; readonly r: Slump
  /** Vingslag i sekunden: lite olika för var och en, annars slår två i samma flock i takt. */
  readonly hz: number
  med = false
  /** 'borta' = inte framme alls just nu. */
  var: 'mark' | 'uppe' | 'luft' | 'borta' = 'borta'
  gor = ''
  /** Flyttad utan att flyga sedan förra bilden. */
  ny = true
  stang: Stang | null = null
  // Flykten: bågens tre punkter, längden, så långt den kommit, farten och höjderna
  readonly b = new Float64Array(6); readonly h = new Float32Array(PUNKTER + 1); n = 0; L = 1; s = 0; fart = 0; vanta = -1; malstang: Stang | null = null
  // Vad den håller på med på marken
  tid = 0; langd = 1; kvar = 0; x0 = 0; y0 = 0; z0 = 0; x1 = 0; y1 = 0; z1 = 0; yaw1 = 0
  // Vingarna och blicken
  fas = 0; bob = 0; amp = 0; glid = 0; blick = 0; hy = 0; hp = 0; hr = 0; vaken = 0; egen = 5; stj = 0; radd = 0
  /** Har den bytt mål i luften, och tills den får försöka igen. */
  svangt = false; prova = 0; gupp = 0
  constructor(readonly nr: number, readonly art: Art, readonly flock: number, readonly dag: number, readonly jul: number) { this.m = MATT[art]; this.v = art === 'tornseglare' ? SMAVANA : VANA[art]; this.r = slump(8200 + nr * 37); this.fas = this.r() * TVA; this.hz = this.m.slag.hz * (0.93 + ((nr * 0.618) % 1) * 0.14) }
}
interface Flock { f: Fagel[]; tid: number; x: number; z: number; skramd: number }
/** Kamerans blick: riktningen (längd 1) och halva bildvinkeln som tangens, lodrätt och vågrätt. */
export interface Blick { x: number; y: number; z: number; v: number; h: number }
interface Mal { x: number; y: number; z: number; stang: Stang | null }
/** Seglarnas ring: de svänger åt samma håll kring en punkt som långsamt flyttar sig. */
interface Ring { x: number; z: number; hall: number; jakt: number; nasta: number }

/** Längre bort från kameran än så kommer de tillbaka. */
const BORT = 88
/** Så många sekunder i rad får besökaren vara utan en enda fågel i bilden innan en flock kommer förbi. I snön är de färre och kommer mer sällan. */
const UTAN: Record<Lage, number> = { dag: 4, jul: 10 }
/** Så ofta väljer en flock som flyttar sig ett ställe som syns, när ingen, en eller fler andra flockar redan syns. */
const HELST = [0.95, 0.4, 0]
const kartor = new Map<Lage, { falt: Falt; platser: Platser }>()
/** Kartorna för en årstid. Tar en tiondels sekund första gången, så de räknas i förväg när det finns tid. */
export function kartorna(lage: Lage) { let k = kartor.get(lage); if (!k) kartor.set(lage, (k = { falt: skapaFalt(lage), platser: new Platser(lage) })); return k }

export class Fagelsim {
  readonly alla: Fagel[]
  readonly #kval: Kvalitet
  readonly #mark: (x: number, z: number) => number
  #lage: Lage; #falt!: Falt; #platser!: Platser
  #flockar: Flock[] = []
  readonly #seglare: Fagel[]
  readonly #ring: Ring = { x: 0, z: 0, hall: 1, jakt: 0, nasta: 20 }
  readonly #r = slump(4711)
  #lopp = false; #borta = false; #forsta = true
  #kx = 0; #ky = 0; #kz = 0; #kfart = 0; #bx = 0; #bz = 0
  #blick: Blick | null = null
  /** Väljer flocken just nu bara bland ställen som syns? Sekunder utan en fågel i bilden, och tills det kontrolleras igen. */
  #syns = false; #utan = 0; #koll = 0; #synliga = 0
  #o: Omgivning | null = null
  tid = 0
  /** För provet: så många gånger de lyft, landat och blivit skrämda. */
  lyft = 0; landat = 0; skramda = 0

  constructor(lage: Lage, kval: Kvalitet, mark: (x: number, z: number) => number) {
    this.#lage = lage; this.#kval = kval; this.#mark = mark
    this.alla = fagellista(kval).map((a, i) => new Fagel(i, a.art, a.flock, a.dag, a.jul))
    this.#seglare = this.alla.filter((f) => f.art === 'tornseglare')
    this.sattLage(lage)
  }
  sattLage(lage: Lage) {
    const k = kartorna(lage), niva = NIVA[this.#kval]
    this.#lage = lage; this.#falt = k.falt; this.#platser = k.platser
    for (const f of this.alla) { f.med = (lage === 'jul' ? f.jul : f.dag) >= niva; f.p.burr = lage === 'jul' && f.art !== 'tornseglare' ? 1.09 : 1 }
    this.#flockar = [0, 1, 2, 3, 4, 5, 6].map((n) => ({ f: this.alla.filter((f) => f.med && f.flock === n), tid: 0, x: 0, z: 0, skramd: 0 })).filter((q) => q.f.length)
    this.borja()
  }
  borja() { this.#forsta = true; for (const f of this.alla) { f.var = 'borta'; f.ny = true } }
  lopp(pagar: boolean) {
    if (pagar === this.#lopp) return
    this.#lopp = pagar
    // Den som står på marken eller ett plank ger sig av, den som är på väg dit byter mål när den landat
    if (pagar) for (const q of this.#flockar) if (q.f.some((f) => f.var === 'mark' || (f.stang && f.stang.slag !== 'nock'))) q.tid = 0
  }
  borta(ja: boolean) { if (ja !== this.#borta) { this.#borta = ja; this.borja() } }
  get lage() { return this.#lage }
  get platser() { return this.#platser }
  get falt() { return this.#falt }

  // --- Platserna ---------------------------------------------------------------------------------------------------------------------

  /** Småfåglarna pickar gärna på uppfarter och gångar på sommaren. I det höga gräset på grönytorna syns de knappt. */
  #platta(f: Fagel, x: number, z: number) { if (f.m.langd > 0.2 || this.#lage !== 'dag') return false; const y = ytslag(x, z); return y === 'marksten' || y === 'grus' }
  /** Går det att stå på marken här? Intill en häck går bra, men tätt intill en trädkrona eller ett hus kommer den inte upp i luften igen. */
  #markOk(f: Fagel, x: number, z: number, landa: boolean) {
    const F = this.#falt
    return F.fritt(x, z) >= (landa ? 1.25 : 0.55) && F.gata(x, z) >= (landa ? 1.3 : 0.9) && (landa ? this.#platser.topp1(x, z) < -50 : this.#platser.topp(x, z) < -50 && this.#platser.topp1(x, z) < hojd(x, z) + 3) && (gronska(x, z) > 0.75 || this.#platta(f, x, z))
  }
  /** Är platsen ledig och lugn? Fågeln själv räknas inte. */
  #ledig(f: Fagel, x: number, y: number, z: number) {
    for (const o of this.alla) if (o !== f && o.med && o.var !== 'borta') { const q = o.var === 'luft' || o.vanta >= 0 ? o.b : null, dx = (q ? q[4] : o.p.x) - x, dz = (q ? q[5] : o.p.z) - z, d = o.m.langd * 0.5 + f.m.langd * 0.5 + 0.04; if (dx * dx + dz * dz < d * d) return false }
    return this.#rakna(f, x, y, z, 1.35, HX) <= 0
  }
  /** Hur skrämmande det är här: över 0 = den flyr. `k` = så många gånger längre bort än vanligt. Det värsta läggs i `hot`. */
  #rakna(f: Fagel, x: number, y: number, z: number, k: number, hot: { x: number; z: number }) {
    const o = this.#o, s = f.v.skygg * k
    if (!o) return -1
    MATS.x = x; MATS.y = y; MATS.z = z; MATS.varst = -1
    for (const a of o.alla) if (a.syns && abs(a.x - x) < 14 && abs(a.z - z) < 14) mats(a.x, a.y ?? y, a.z, s * (0.62 + min(0.65, a.ror.fart * 0.4)), hot)
    for (const b of o.bilar) if (b.syns && abs(b.x - x) < 16 && abs(b.z - z) < 16) { const v = abs(b.v); if (v > 0.3 || k > 1) { const r = k * (3.4 + min(6, v * 0.45)), fram = v > 0.3 ? (1.4 + min(3, v * 0.6)) * (b.v < 0 ? -1 : 1) : 0; mats(b.x, hojd(b.x, b.z) + 1, b.z, r, hot); if (fram) mats(b.x + sin(b.yaw) * fram, hojd(b.x, b.z) + 1, b.z + cos(b.yaw) * fram, r, hot) } }
    if (o.buller) mats(o.buller.x, hojd(o.buller.x, o.buller.z) + 1, o.buller.z, s * 1.5, hot)
    // En kamera som hänger still märks knappt, en som far fram gör det
    if (!o.kamera.foljd) mats(this.#kx, this.#ky, this.#kz, k * (0.7 + 0.18 * f.v.skygg + min(1, this.#kfart / 5) * f.v.skygg * 0.9), hot)
    return MATS.varst
  }

  /** Syns en fågel här i bilden, stor nog att märkas och utan hus, häck eller träd emellan? Utan känd blick syns allt. */
  #iBild(f: Fagel, x: number, y: number, z: number) {
    const B = this.#blick
    if (!B) return true
    const dx = x - this.#kx, dy = y + 0.05 - this.#ky, dz = z - this.#kz, d = sqrt(dx * dx + dy * dy + dz * dz), djup = dx * B.x + dy * B.y + dz * B.z
    if (djup < 2 || (f.m.langd * 540) / (B.v * d) < 6.5) return false
    // Kamerans högeraxel ligger vågrätt, uppaxeln vinkelrätt mot den och blicken
    const l = hypot(B.x, B.z) || 1, hx = -B.z / l, hz = B.x / l, sida = dx * hx + dz * hz, upp = dy * l - (B.y * (dx * B.x + dz * B.z)) / l
    if (abs(sida) > B.h * djup * 0.9 || abs(upp) > B.v * djup * 0.9) return false
    for (let s = 1; s < d - 1.2; s += 0.5) { const u = s / d, X = this.#kx + dx * u, Y = this.#ky + dy * u, Z = this.#kz + dz * u; if (this.#platser.topp(X, Z) > Y || hojd(X, Z) > Y) return false }
    return true
  }
  /** Har ingen fågel synts på ett tag kommer en flock till ett ställe som syns. Då märks det att de finns, var kameran än är, utan att de blir fler. */
  #visaSig(dt: number) {
    this.#utan += dt
    if (!this.#blick || (this.#koll -= dt) > 0) return
    this.#koll = 0.5
    this.#synliga = 0
    for (const q of this.#flockar) if (q.f.some((f) => f.var !== 'borta' && this.#iBild(f, f.p.x, f.p.y, f.p.z))) this.#synliga++
    if (this.#synliga) { this.#utan = 0; return }
    if (this.#utan < UTAN[this.#lage] || this.#lopp || this.#kfart > 6) return
    const n = this.#flockar.length, fran = floor(this.#r() * n)
    for (let i = 0; i < n; i++) {
      const q = this.#flockar[(fran + i) % n], { tid, x, z } = q
      if (q.f.some((f) => f.var === 'luft' || f.vanta >= 0 || f.var === 'borta')) continue
      this.#syns = true
      if (hypot(x - this.#kx, z - this.#kz) > 62) this.#in(q); else this.#vidare(q, false, false)
      this.#syns = false
      // På väg: ge dem några sekunder innan nästa flock försöker
      if (q.f.some((f) => f.var === 'luft' || f.vanta >= 0)) { this.#utan = UTAN[this.#lage] - 6; return }
      q.tid = tid; q.x = x; q.z = z
    }
    // Ingen bra plats syns härifrån, som när kameran ser rakt in i en vägg. Då får de vara i fred
    this.#koll = 1
  }

  /** Ett förslag på plats för flockens första fågel, eller för en till nära den. */
  #forslag(f: Fagel, q: Flock, forsta: Mal | null, ut: Mal): boolean {
    const r = this.#r, v = f.v, P = this.#platser
    if (forsta) {
      if (forsta.stang && r() < 0.86) {
        // Bredvid på samma nock eller plank
        const S = forsta.stang, stanger = P.stanger, i = stanger.indexOf(S), t = stanger[i + floor(mellan(r, -1, 2))], T = t && t.nr === S.nr && abs(t.ax - S.ax) + abs(t.az - S.az) < 8 ? t : S, bas = T === S ? this.#t(S, forsta.x, forsta.z) : r()
        if (S.l < 0.5) return false
        return this.#paStang(T, bas + (r() < 0.5 ? -1 : 1) * mellan(r, v.tatt, v.tatt * 4) / max(1, T.l), ut)
      }
      const a = r() * TVA, d = mellan(r, v.tatt * 2, v.spridd) * (forsta.stang ? 1.6 : 1)
      return !this.#lopp && this.#paMark(f, forsta.x + sin(a) * d, forsta.z + cos(a) * d, ut)
    }
    const [vm, vn, vp, vl] = v.val, w = r() * (this.#lopp ? vn + 0.2 : vm + vn + vp + (q.f.length > 1 ? 0 : vl)), sort = this.#lopp ? 'nock' : w < vm ? 'mark' : w < vm + vn ? 'nock' : w < vm + vn + vp ? 'plank' : 'lykta'
    // Hellre framför kameran än bakom, men inte alltid. Gräs som ligger fritt är sällsyntare än nockar, så där får den leta längre
    // Från en kamera högt upp är det marken framför den som syns. Små fåglar syns bara på nära håll
    const hogt = max(0, this.#ky - hojd(this.#kx, this.#kz) - 6), mx = this.#kx + this.#bx * hogt, mz = this.#kz + this.#bz * hogt, langst = min(46, 14 + f.m.langd * 95)
    let x = 0, z = 0
    const smatt = f.m.langd < 0.2 && this.#lage === 'dag'
    for (let i = 0; i < (sort === 'mark' ? 24 : 1); i++) {
      const a = r() < 0.62 && (this.#bx || this.#bz) ? atan2(this.#bx, this.#bz) + mellan(r, -0.6, 0.6) : r() * TVA, d = mellan(r, 7, langst); x = mx + sin(a) * d; z = mz + cos(a) * d
      if (sort === 'mark' && this.#paMark(f, x, z, ut) && (i > 15 || !smatt || this.#platta(f, x, z)) && (!this.#syns || this.#iBild(f, x, ut.y, z))) return true
    }
    if (sort === 'mark') return false
    let bast: Stang | null = null, bd = 18
    for (const s of P.stanger) if (s.slag === sort) { const e = hypot((s.ax + s.bx) / 2 - x, (s.az + s.bz) / 2 - z) * mellan(r, 0.8, 1.2); if (e < bd) { bd = e; bast = s } }
    return !!bast && this.#paStang(bast, r(), ut) && (!this.#syns || this.#iBild(f, ut.x, ut.y, ut.z))
  }
  #t(s: Stang, x: number, z: number) { return s.l < 0.01 ? 0 : ((x - s.ax) * (s.bx - s.ax) + (z - s.az) * (s.bz - s.az)) / (s.l * s.l) }
  #paStang(s: Stang, t: number, ut: Mal) { if (t < 0 || t > 1) { if (s.l > 0.01) return false; t = 0 } ut.x = s.ax + (s.bx - s.ax) * t; ut.y = s.ay + (s.by - s.ay) * t; ut.z = s.az + (s.bz - s.az) * t; ut.stang = s; return true }
  #paMark(f: Fagel, x: number, z: number, ut: Mal) { if (!this.#markOk(f, x, z, true)) return false; ut.x = x; ut.z = z; ut.y = this.#mark(x, z); ut.stang = null; return true }

  // --- Flykten -----------------------------------------------------------------------------------------------------------------------

  /** Lägger en båge från där fågeln är till målet. Svarar med hur bra den är, lägst bäst, eller Infinity när den inte går. */
  #bage(f: Fagel, m: Mal, sida: number, brant: number) {
    const p = f.p, b = f.b, dx = m.x - p.x, dz = m.z - p.z, L = hypot(dx, dz), v = f.v, P = this.#platser
    if (L < 0.3) return Infinity
    b[0] = p.x; b[1] = p.z; b[2] = (p.x + m.x) / 2 + dz * sida; b[3] = (p.z + m.z) / 2 - dx * sida; b[4] = m.x; b[5] = m.z
    f.L = L * (1 + sida * sida * 1.3)
    const n = (f.n = klamp(ceil(f.L / 0.7), 6, PUNKTER)), ds = f.L / n, h = f.h, kort = klamp(f.L / 9), stig = v.stig
    let hogst = -1e9
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = this.#bx_(b, u), z = this.#bz_(b, u), t = P.topp1(x, z), a = u * f.L, kant = min(a, f.L - a)
      let y = p.y + (m.y - p.y) * u + min(1.6, f.L * 0.07)
      if (kant > 0.55) y = max(y, P.topp(x, z) + 0.12)
      if (kant > 1.45) { y = max(y, t > -50 ? t + v.luft : hojd(x, z) + 0.25 + v.lagst * kort); if (this.#falt.gata(x, z) < 0.6) y = max(y, hojd(x, z) + (this.#bilNara(x, z) ? 4.6 : 2.7)) }
      // Inte rakt i ansiktet på den som tittar
      const kx = x - this.#kx, kz = z - this.#kz; if (kx * kx + kz * kz < 6 && a > 3 && abs(y - this.#ky) < 1.6) y = this.#ky + 1.8
      h[i] = y
    }
    h[0] = p.y; h[n] = m.y
    // Aldrig brantare än den orkar: höj före och efter allt som är högt, och kapa det som skulle kräva en lodrät start
    for (let i = 1; i < n; i++) h[i] = max(h[i], (i > 1 ? h[i - 1] : -1e9) - stig * ds)
    for (let i = n - 1; i > 0; i--) h[i] = max(h[i], (i < n - 1 ? h[i + 1] : -1e9) - stig * ds)
    let kapat = 0
    for (let i = 1; i < n; i++) { const tak = min(p.y + brant * i * ds, m.y + brant * (n - i) * ds); if (h[i] > tak) { kapat = max(kapat, h[i] - tak); h[i] = tak } }
    for (let varv = 0; varv < 3; varv++) for (let i = 1, forra = h[0]; i < n; i++) { const nu = h[i]; h[i] = nu * 0.5 + (forra + h[i + 1]) * 0.25; forra = nu }
    // Bågen ska fortfarande gå fri
    for (let i = 1; i < n; i++) { const u = i / n, a = u * f.L, kant = min(a, f.L - a), x = this.#bx_(b, u), z = this.#bz_(b, u); hogst = max(hogst, h[i]); if (kant > 0.55 && h[i] < (kant > 1.45 ? P.topp1(x, z) + 0.25 : P.topp(x, z) - 0.05)) return Infinity }
    return hogst - max(p.y, m.y) + f.L * 0.05 + kapat * 2 + abs(sida) * 2
  }
  #bx_(b: Float64Array, u: number) { const v = 1 - u; return v * v * b[0] + 2 * u * v * b[2] + u * u * b[4] }
  #bz_(b: Float64Array, u: number) { const v = 1 - u; return v * v * b[1] + 2 * u * v * b[3] + u * u * b[5] }
  #bilNara(x: number, z: number) { for (const b of this.#o?.bilar ?? []) if (b.syns && abs(b.x - x) < 13 && abs(b.z - z) < 13) return true; return false }

  /** Hittar en ny plats åt en fågel och lägger bågen dit. `fran` = det den flyr från. */
  #nyttMal(f: Fagel, q: Flock, forsta: Mal | null, forsok: number, fran: boolean, nara = false, brant = 1.5, framat = false): boolean {
    const r = f.r, m = MAL, sx = sin(f.p.yaw), sz = cos(f.p.yaw)
    let bast = Infinity, bs = 0
    for (let i = 0; i < forsok; i++) {
      if (!(nara ? this.#nara(f, q, m) : this.#forslag(f, q, forsta, m)) || !this.#ledig(f, m.x, m.y, m.z)) continue
      const dx = m.x - f.p.x, dz = m.z - f.p.z, d = hypot(dx, dz)
      if (!nara && (d < (fran ? 9 : 5) || d > 70)) { if (!forsta || (fran && d < 5.5)) continue }
      if (fran) { const hx = HOT.x - f.p.x, hz = HOT.z - f.p.z, hl = hypot(hx, hz) || 1; if ((dx * hx + dz * hz) / (d * hl) > (d < 14 ? 0 : 0.45)) continue }
      // Den som redan flyger svänger mjukt mot det nya målet
      if (framat && dx * sx + dz * sz < d * 0.45) continue
      const sida = framat ? klamp((dx * -sz + dz * sx) / max(0.1, dx * sx + dz * sz), -1, 1) / 2 : mellan(r, -0.16, 0.16), k = this.#bage(f, m, sida, brant) + r() * 2
      if (k < bast) { bast = k; bs = sida; BAST.x = m.x; BAST.y = m.y; BAST.z = m.z; BAST.stang = m.stang; if (k < 1.2 && i > 3) break }
    }
    if (bast === Infinity) return false
    this.#bage(f, BAST, bs, brant); f.malstang = BAST.stang
    return true
  }
  /** Dit flocken ska: helst dit där de syns, om inga andra gör det. */
  #flytta(f: Fagel, q: Flock, forsta: Mal | null, fran: boolean): boolean {
    const maste = this.#syns
    if (!forsta && this.#blick && (maste || this.#r() < HELST[min(2, this.#synliga)])) {
      this.#syns = true
      const ok = this.#nyttMal(f, q, null, fran ? 14 : 18, fran)
      this.#syns = maste
      if (ok || maste) return ok
    }
    // Den som är instängd mellan hus och häckar får gå brantare upp, hellre än att stå kvar när någon kommer eller ett lopp börjar
    return this.#nyttMal(f, q, forsta, forsta ? 14 : fran ? 26 : 16, fran) || ((fran || this.#lopp) && (this.#nyttMal(f, q, null, 40, false, false, 2.8) || this.#nyttMal(f, q, null, 30, false, false, 5))) || (fran && this.#nyttMal(f, q, null, 40, true, true, 5))
  }
  /** En plats till i närheten av flocken: ner från planket, upp igen, eller några meter bort. */
  #nara(f: Fagel, q: Flock, ut: Mal): boolean {
    const r = f.r, a = r() * TVA, d = mellan(r, 0.7, 5), x = q.x + sin(a) * d, z = q.z + cos(a) * d
    if (!this.#lopp && r() < 0.55) return this.#paMark(f, x, z, ut)
    let bast: Stang | null = null, bd = 5
    for (const s of this.#platser.stanger) if (abs(s.ax - x) < 12 && abs(s.az - z) < 12 && (s.slag === 'plank' ? !this.#lopp : s.slag === 'nock' && f.stang?.slag === 'nock')) { const e = hypot((s.ax + s.bx) / 2 - x, (s.az + s.bz) / 2 - z); if (e < bd) { bd = e; bast = s } }
    return !!bast && this.#paStang(bast, r(), ut)
  }
  #flyg(f: Fagel, om: number) { f.vanta = om; f.gor = 'ska lyfta' }

  /** Hela flocken ger sig av, eller placeras direkt (`stall`). */
  #vidare(q: Flock, fran: boolean, stall: boolean) {
    const F = q.f, leda = F[floor(this.#r() * F.length)], hx = HOT.x, hz = HOT.z
    let forsta: Mal | null = null
    for (const f of [leda, ...F.filter((g) => g !== leda)]) {
      if (stall) {
        for (let i = 0; i < (forsta ? 30 : 90); i++) if (this.#forslag(f, q, i < 20 ? forsta : null, MAL) && this.#ledig(f, MAL.x, MAL.y, MAL.z) && hypot(MAL.x - this.#kx, MAL.z - this.#kz) > 5) { this.#stall(f, MAL); break }
        if (f.var === 'borta') continue
        forsta ??= { x: f.p.x, y: f.p.y, z: f.p.z, stang: f.stang }
      } else {
        if (fran && f.vanta > 0.3) f.vanta = mellan(f.r, 0.05, 0.3)
        if (f.var === 'luft' || (this.#lopp && !fran && f.stang?.slag === 'nock')) continue
        // Skulle den just hoppa över till ett ställe bredvid får den välja om när det kommer någon
        if (f.vanta >= 0) { if (!fran || this.#rakna(f, f.b[4], f.h[f.n], f.b[5], 1.2, HX) <= 0) continue; f.vanta = -1 }
        HOT.x = hx; HOT.z = hz
        if (!this.#flytta(f, q, forsta, fran)) { if (fran) q.skramd = 0.1; continue }
        forsta ??= { x: BAST.x, y: BAST.y, z: BAST.z, stang: BAST.stang }
        this.#flyg(f, fran ? mellan(f.r, 0.02, 0.3) : f === leda ? 0.1 : mellan(f.r, 0.2, 1.6))
      }
    }
    if (!forsta) { q.tid = fran ? 0.4 : mellan(this.#r, 2, 5); return }
    q.x = forsta.x; q.z = forsta.z
    const [a, b] = leda.v.stannar[forsta.stang ? 1 : 0]; q.tid = mellan(this.#r, a, b) * (stall ? this.#r() * 0.8 + 0.1 : 1)
  }
  #stall(f: Fagel, m: Mal) {
    const p = f.p
    p.x = m.x; p.y = m.y; p.z = m.z; f.stang = m.stang; f.ny = true; f.vanta = -1
    p.yaw = m.stang && m.stang.l > 0.01 ? atan2(m.stang.bz - m.stang.az, -(m.stang.bx - m.stang.ax)) + (f.r() < 0.5 ? PI : 0) + mellan(f.r, -0.5, 0.5) : f.r() * TVA
    p.vik = 1; p.ben = 1; p.spr = 0; p.slag = p.hand = p.svep = p.roll = 0; p.lut = f.m.lut[0]; p.hojd = 1; p.mask = 0; p.vy = p.hfy = 0; f.amp = 0; f.glid = 0
    f.var = m.stang ? 'uppe' : 'mark'; f.egen = mellan(f.r, 0.3, 1) * f.v.egen; this.#vila(f, mellan(f.r, 0.2, 2))
  }

  // --- Varje steg --------------------------------------------------------------------------------------------------------------------

  /** `bx`, `bz` = åt vilket håll kameran tittar, om det är känt. `blick` = hela blicken, så att de kan välja ställen som syns. */
  uppdatera(dt: number, o: Omgivning, bx = 0, bz = 0, blick: Blick | null = null) {
    const k = o.kamera, d = hypot(k.x - this.#kx, k.y - this.#ky, k.z - this.#kz), klipp = d > 25
    this.#o = o; this.#bx = bx; this.#bz = bz; this.#blick = blick
    this.#kfart += ((klipp || dt <= 0 ? 0 : min(20, d / dt)) - this.#kfart) * (1 - exp(-dt / 0.25))
    this.#kx = k.x; this.#ky = k.y; this.#kz = k.z
    for (const f of this.alla) if (f.var !== 'borta') f.ny = false
    if (this.#borta) return
    if (this.#forsta || klipp) {
      for (const q of this.#flockar) if (this.#forsta || hypot(q.x - k.x, q.z - k.z) > 58) { for (const f of q.f) f.var = 'borta'; this.#vidare(q, false, true) }
      this.#seglarna0(this.#forsta || hypot(this.#ring.x - k.x, this.#ring.z - k.z) > 75)
      this.#forsta = false
    }
    const n = max(1, ceil(min(dt, 0.6) * 30 - 1e-6)), h = min(dt, 0.6) / n
    for (const q of this.#flockar) this.#lugn(q, min(dt, 0.6))
    this.#visaSig(min(dt, 0.6))
    if (h > 0) for (let i = 0; i < n; i++) { this.tid += h; for (const q of this.#flockar) for (const f of q.f) this.#steg(f, h); if (this.#lage === 'dag') this.#segla(h) }
  }

  /** Flocken bestämmer sig: stanna, dra vidare, eller fly. */
  #lugn(q: Flock, dt: number) {
    let hot = -1
    for (const f of q.f) {
      // Har det kommit någon till stället den är på väg till väljer den ett annat redan i luften
      if (f.var === 'luft' && (f.prova -= dt) < 0 && f.L - f.s > 2.6 && f.s > 2.6) { f.prova = 0.25; if (this.#rakna(f, f.b[4], f.h[f.n], f.b[5], 1.1, HX) > 0) this.#svang(f, q) }
      if (f.var !== 'mark' && f.var !== 'uppe') continue
      const v = this.#rakna(f, f.p.x, f.p.y, f.p.z, 1, HX); f.radd = v
      if (v > hot && f.vanta < 0) { hot = v; HOT.x = HX.x; HOT.z = HX.z }
      if (v > 0 && f.vanta > 0.3) f.vanta = 0.15
      f.vaken = v > -0.5 ? 1 : max(0, f.vaken - dt)
    }
    if (hot > 0 && (q.skramd -= dt) <= 0) { q.skramd = 0.5; this.skramda++; this.#vidare(q, true, false); return }
    q.tid -= dt
    if (this.#lopp && q.tid > 1 && q.f.some((f) => f.vanta < 0 && (f.var === 'mark' || (f.var === 'uppe' && f.stang?.slag !== 'nock')))) q.tid = 1
    if (q.tid > 0) {
      // Småfåglarna byter plats sinsemellan
      for (const f of q.f) if (f.v.egen && (f.var === 'mark' || f.var === 'uppe') && f.vanta < 0 && (f.egen -= dt) < 0) { f.egen = mellan(f.r, 0.5, 1.6) * f.v.egen; if (this.#nyttMal(f, q, null, 6, false, true)) this.#flyg(f, 0.05) }
      return
    }
    if (q.f.some((f) => f.var === 'luft' || f.vanta >= 0)) { q.tid = 1; return }
    // Har kameran flyttat sig långt bort kommer de flygande därifrån
    if (hypot(q.x - this.#kx, q.z - this.#kz) > BORT) this.#in(q); else this.#vidare(q, false, false)
  }
  /** Kommer in från håll: sätts i luften en bit bort, och flyger till en plats nära kameran. */
  #in(q: Flock) {
    let forsta: Mal | null = null
    for (const f of q.f) {
      for (let i = 0; i < 24; i++) {
        if (!this.#forslag(f, q, forsta, MAL) || !this.#ledig(f, MAL.x, MAL.y, MAL.z)) continue
        const a = forsta ? atan2(q.x - MAL.x, q.z - MAL.z) : f.r() * TVA, d = forsta ? mellan(f.r, -2, 2) : mellan(f.r, 44, 56), x = forsta ? q.x + mellan(f.r, -2.5, 2.5) : MAL.x + sin(a) * d, z = forsta ? q.z + mellan(f.r, -2.5, 2.5) : MAL.z + cos(a) * d
        if (hypot(x - this.#kx, z - this.#kz) < 55) continue
        const p = f.p, X = p.x, Y = p.y, Z = p.z; p.x = x; p.z = z; p.y = max(this.#platser.topp1(x, z), hojd(x, z) + 4) + 3
        if (this.#bage(f, MAL, mellan(f.r, -0.1, 0.1), 1.5) === Infinity) { p.x = X; p.y = Y; p.z = Z; continue }
        f.malstang = MAL.stang; f.ny = true; this.#lyft(f, true); if (!forsta) { q.x = x; q.z = z } forsta ??= { ...MAL }
        break
      }
    }
    if (forsta) { q.x = forsta.x; q.z = forsta.z; q.tid = mellan(this.#r, 20, 50) } else q.tid = 3
  }

  /** Byter mål i luften. Går det inte att hitta något får den landa och lyfta igen. */
  #svang(f: Fagel, q: Flock) {
    BAGE.set(f.b); HOJD.set(f.h); const { L, n } = f, { y } = f.p
    f.p.y -= f.gupp // guppet läggs till igen i nästa steg
    const ok = this.#nyttMal(f, q, null, 24, false, false, 1.5, true)
    f.p.y = y
    if (ok) { f.s = 0; f.svangt = true; return }
    f.b.set(BAGE); f.h.set(HOJD); f.L = L; f.n = n
  }
  #lyft(f: Fagel, iLuften = false) {
    f.svangt = iLuften; f.var = 'luft'; f.vanta = -1; f.s = 0; f.fart = iLuften ? f.v.fart : 1.6; f.gor = 'flyger'; f.bob = 0; f.stang = null; f.p.mask = 0
    if (iLuften) { f.p.vik = 0; f.p.ben = 0; f.amp = 1; f.p.yaw = atan2(f.b[2] - f.b[0], f.b[3] - f.b[1]) }
    this.lyft++
  }

  #steg(f: Fagel, h: number) {
    if (f.var === 'borta') return
    if (f.vanta >= 0 && f.var !== 'luft') { f.vanta -= h; if (f.vanta < 0) { if (hypot(f.b[0] - f.p.x, f.b[1] - f.p.z) > 0.001) this.#omstart(f); this.#lyft(f) } }
    if (f.var === 'luft') this.#iLuften(f, h); else this.#paFoten(f, h)
  }
  /** Har den hoppat vidare sedan bågen lades börjar den där den står nu. */
  #omstart(f: Fagel) { f.b[0] = f.p.x; f.b[1] = f.p.z; f.h[0] = f.p.y }

  #iLuften(f: Fagel, h: number) {
    const p = f.p, b = f.b, v = f.v, m = f.m, n = f.n, kvar = f.L - f.s, u0 = f.s / f.L
    // Farten: upp på några meter, och ner igen så att den nästan står still när den tar i
    const broms = v.flykt === 'bage' ? 13 : 9.5, i0 = min(n - 1, floor(u0 * n)), lut0 = ((f.h[i0 + 1] - f.h[i0]) * n) / f.L, tak = min(v.fart * (0.75 + 0.25 * klamp(f.L / 12)), sqrt(1.1 + 2 * broms * max(0, kvar))) / sqrt(1 + lut0 * lut0)
    f.fart += klamp(tak - f.fart, -26 * h, 11 * h); f.s = min(f.L, f.s + f.fart * h)
    const u = f.s / f.L, q = u * n, i = min(n - 1, floor(q)), t = q - i, a = f.h[max(0, i - 1)], y0 = f.h[i], y1 = f.h[i + 1], d = f.h[min(n, i + 2)], t2 = t * t, t3 = t2 * t
    const dy0 = i ? (y1 - a) / 2 : y1 - y0, dy1 = i < n - 1 ? (d - y0) / 2 : y1 - y0, y = (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * dy0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * dy1
    const w = 1 - u, dx = 2 * w * (b[2] - b[0]) + 2 * u * (b[4] - b[2]), dz = 2 * w * (b[3] - b[1]) + 2 * u * (b[5] - b[3]), lutar = (((6 * t2 - 6 * t) * y0 + (3 * t2 - 4 * t + 1) * dy0 + (6 * t - 6 * t2) * y1 + (3 * t2 - 2 * t) * dy1) * n) / f.L
    // Småfåglarnas båge: de stiger medan de slår och faller med vingarna ihop
    const mitt = klamp((f.svangt ? f.L - f.s : min(f.s, f.L - f.s)) / 2.6), bage = v.flykt === 'bage'
    f.bob += h * TVA * (bage ? 1.75 : 0.42)
    const slar = bage ? sin(f.bob) > -0.25 || mitt < 0.9 : sin(f.bob + f.nr) > -0.72 || mitt < 0.6 || lutar > 0.25, gupp = bage ? 0.15 * mitt * -cos(f.bob) + 0.15 * mitt : 0
    p.x = this.#bx_(b, u); p.z = this.#bz_(b, u); p.y = y + gupp; f.gupp = gupp
    const land = mjuk(1 - (f.L - f.s) / (0.5 + m.langd * 3.2)), start = f.svangt ? 0 : mjuk(1 - f.s / 1.2), yaw = atan2(dx, dz), vy = vinkel(yaw - p.yaw), dyaw = vy * (1 - exp(-h / 0.07))
    p.yaw = vinkel(p.yaw + dyaw)
    const S = m.slag, amp = slar ? 1 + 0.25 * start : 0
    f.amp += (amp - f.amp) * m1(h, 0.045); f.fas = (f.fas + h * TVA * f.hz * (1 + 0.25 * max(start, land))) % TVA
    const c = cos(f.fas), s = sin(f.fas)
    p.slag = f.amp * ((c * (S.upp + S.ner)) / 2 + (S.upp - S.ner) / 2) + (1 - f.amp) * (bage ? 0 : 0.14); p.hand = f.amp * s * 0.34 - 0.03
    const vikt = slar ? S.vik * max(0, -s) * f.amp : bage ? 0.94 : 0.04; p.vik += (vikt - p.vik) * m1(h, 0.03)
    p.svep += ((slar ? 0.1 : bage ? 0.3 : 0.22) * (1 - land) - p.svep) * m1(h, 0.08)
    p.lut += (klamp(Math.atan(lutar) * 0.62 + 0.06, -0.55, 0.8) * (1 - land) + land * 0.92 - p.lut) * m1(h, 0.06); p.roll += (klamp(-(dyaw / h) * f.fart * 0.07, -0.8, 0.8) - p.roll) * m1(h, 0.09)
    p.spr += (max(land, start * 0.7) - p.spr) * m1(h, 0.06); p.stj += (land * -0.45 - p.stj) * m1(h, 0.06); p.stjy = klamp(vy, -0.4, 0.4) * 0.5; if (f.L - f.s < 1.5) this.#stjarten(f, p.y - f.h[n]); else if (f.s < 1 && !f.svangt) this.#stjarten(f, p.y - f.h[0])
    p.ben += ((f.s < 0.25 && !f.svangt ? 0.5 : land) - p.ben) * m1(h, 0.05); p.vz = p.hz = m.ben.tars * 0.7 * land; p.vy = p.hfy = 0; p.hojd += (1 - p.hojd) * m1(h, 0.05)
    p.hals += (0.25 * (1 - land) - p.hals) * m1(h, 0.1); p.hy += (0 - p.hy) * m1(h, 0.06); p.hr += (0 - p.hr) * m1(h, 0.06); p.hp += (klamp(Math.atan(lutar) * 0.5, -0.5, 0.4) * (1 - land) - land * 0.25 - p.hp) * m1(h, 0.06)
    if (f.s >= f.L) this.#landa(f)
  }
  #landa(f: Fagel) {
    const p = f.p
    p.x = f.b[4]; p.z = f.b[5]; p.y = f.h[f.n]; f.stang = f.malstang; f.var = f.stang ? 'uppe' : 'mark'; f.stj = f.art.startsWith('koltrast') ? 0.75 : f.art === 'skata' ? 0.5 : 0.1; f.vaken = 1; f.egen = mellan(f.r, 0.4, 1.4) * f.v.egen
    this.landat++; this.#vila(f, mellan(f.r, 0.4, 1.4))
    if (this.#lopp && (!f.stang || f.stang.slag !== 'nock')) { const q = this.#flockar.find((g) => g.f.includes(f)); if (q) q.tid = 0 }
  }

  /** Stjärten får inte gå ner i det den står på. `luft` = meter mellan fötterna och underlaget. */
  #stjarten(f: Fagel, luft: number) {
    const p = f.p, S = f.m.stjart, k = (f.m.hojd * p.hojd + max(0, luft) + S.rot[2] * sin(max(0, p.lut)) - 0.01) / S.l
    p.stj = max(p.stj, p.lut - Math.asin(klamp(k, -0.5, 1)))
  }

  // --- På foten ----------------------------------------------------------------------------------------------------------------------

  #vila(f: Fagel, sek: number) { f.gor = 'står'; f.tid = 0; f.langd = sek }
  /** Vad härnäst? */
  #nasta(f: Fagel) {
    const r = f.r, v = f.v, x = r(), mark = f.var === 'mark', trast = f.art.startsWith('koltrast')
    f.tid = 0
    if (f.vanta >= 0 || f.vaken > 0.6) return this.#vila(f, mellan(r, 0.3, 0.9))
    if (!mark) {
      const S = f.stang!
      if (x < 0.14) { f.gor = 'putsar sig'; f.langd = mellan(r, 1.4, 3.6); return }
      if (x < 0.3 && S.l > 1) {
        // Några steg åt sidan längs nocken eller planket
        const t = klamp(this.#t(S, f.p.x, f.p.z)), gar = v.gar > 0 && S.slag === 'nock', d = (r() < 0.5 ? -1 : 1) * (gar ? mellan(r, 0.4, 1.8) : v.hopp[0]), t1 = t + d / S.l
        if (t1 > 0 && t1 < 1 && this.#paStang(S, t1, MAL) && this.#ledigt(f, MAL.x, MAL.z)) { this.#mot(f, MAL.x, MAL.y, MAL.z, gar ? 'går' : 'hoppar', 1); return }
      }
      if (x < 0.4) { f.gor = 'vänder sig'; f.langd = 0.24; f.yaw1 = vinkel(f.p.yaw + (S.l > 0.01 ? PI : mellan(r, -2, 2))); return }
      return this.#vila(f, mellan(r, 0.8, 4))
    }
    if (x < (trast ? 0.46 : 0.42)) return this.#hoppa(f, 1 + floor(r() * (trast ? 5 : 4)))
    if (x < (trast ? 0.56 : 0.86)) { f.gor = 'pickar'; f.kvar = 1 + floor(r() * 4); f.langd = mellan(r, 0.34, 0.5); return }
    if (trast && x < 0.72) { f.gor = 'lyssnar'; f.hr = (r() < 0.5 ? -1 : 1) * mellan(r, 0.4, 0.7); f.hy = f.hr * 0.6; f.langd = mellan(r, 0.7, 1.6); return }
    if (trast && x < 0.8 && this.#lage === 'dag') { f.gor = 'drar mask'; f.langd = mellan(r, 1.7, 2.6); return }
    this.#vila(f, trast ? mellan(r, 0.8, 3.2) : mellan(r, 0.3, 1.4))
  }
  #hoppa(f: Fagel, antal: number) {
    const v = f.v, r = f.r, q = this.#flockar.find((g) => g.f.includes(f)), gar = v.gar > 0 && r() < 0.7, l = gar ? mellan(r, 0.5, 1.8) : v.hopp[0] * mellan(r, 0.6, 1.15)
    for (let i = 0; i < 7; i++) {
      // Framåt helst, och tillbaka mot flocken när den kommit för långt bort
      const hem = q && hypot(f.p.x - q.x, f.p.z - q.z) > v.spridd + 2.5 && i < 4, a = (hem ? atan2(q!.x - f.p.x, q!.z - f.p.z) : f.p.yaw) + mellan(r, -0.5, 0.5) * (1 + i), x = f.p.x + sin(a) * l, z = f.p.z + cos(a) * l
      if (this.#markOk(f, x, z, false) && (!gar || (this.#markOk(f, (f.p.x + x) / 2, (f.p.z + z) / 2, false) && this.#markOk(f, f.p.x + (x - f.p.x) * 0.75, f.p.z + (z - f.p.z) * 0.75, false))) && this.#ledigt(f, x, z)) { this.#mot(f, x, this.#mark(x, z), z, gar ? 'går' : 'hoppar', gar ? 1 : antal); return }
    }
    this.#vila(f, mellan(r, 0.4, 1.2))
  }
  #ledigt(f: Fagel, x: number, z: number) { for (const o of this.alla) if (o !== f && o.med && o.var !== 'borta' && o.var !== 'luft' && hypot(o.p.x - x, o.p.z - z) < (o.m.langd + f.m.langd) * 0.45) return false; return true }
  #mot(f: Fagel, x: number, y: number, z: number, gor: 'går' | 'hoppar', antal: number) {
    const p = f.p, l = hypot(x - p.x, z - p.z)
    f.x0 = p.x; f.y0 = p.y; f.z0 = p.z; f.x1 = x; f.y1 = y; f.z1 = z; f.yaw1 = atan2(x - p.x, z - p.z); f.gor = gor; f.kvar = antal; f.tid = 0; f.langd = gor === 'går' ? l / f.v.gar : f.v.hopp[2] * mellan(f.r, 0.9, 1.15)
  }

  #paFoten(f: Fagel, h: number) {
    const p = f.p, m = f.m, v = f.v, r = f.r, [lugn, vaken] = m.lut, upp = f.vaken > 0.3 || f.radd > -0.35 ? 1 : 0
    f.tid += h
    let lut = lugn + (vaken - lugn) * upp, hojden = 1 + 0.05 * upp, hals = upp * 0.9, hp = 0.02, snabb = 0.09, stj = f.stj, vz = m.ben.ta * 0.12, hz = -vz, vy = 0, hfy = 0, ben = 1
    const u = klamp(f.tid / f.langd)
    f.stj += (0 - f.stj) * m1(h, f.art.startsWith('koltrast') ? 0.7 : 0.4)
    if (f.gor === 'hoppar') {
      // Hukar, skjuter ifrån och landar mjukt. Fötterna är alltid ihop
      const s = mjuk((u - 0.12) / 0.76); p.x = f.x0 + (f.x1 - f.x0) * s; p.z = f.z0 + (f.z1 - f.z0) * s; p.y = f.y0 + (f.y1 - f.y0) * s + v.hopp[1] * 4 * s * (1 - s)
      p.yaw = vinkel(p.yaw + vinkel(f.yaw1 - p.yaw) * m1(h, 0.05)); lut = lugn * 0.8 + 0.12 * sin(u * PI); hojden = 1 - 0.2 * (u < 0.12 ? u / 0.12 : u > 0.88 ? (1 - u) / 0.12 : 0) + 0.08 * sin(s * PI); vz = hz = -m.ben.ta * 0.7 * sin(s * PI); ben = 1 - 0.25 * sin(s * PI); snabb = 0.035
      if (u >= 1) { if (--f.kvar > 0) { const l = v.hopp[0] * mellan(r, 0.6, 1.15), a = p.yaw + mellan(r, -0.3, 0.3), x = p.x + sin(a) * l, z = p.z + cos(a) * l; if (f.var === 'mark' && this.#markOk(f, x, z, false) && this.#ledigt(f, x, z)) this.#mot(f, x, this.#mark(x, z), z, 'hoppar', f.kvar); else this.#nasta(f) } else this.#nasta(f) }
    } else if (f.gor === 'går') {
      const l = hypot(f.x1 - f.x0, f.z1 - f.z0), steg = (m.ben.lar + m.ben.tars) * 1.05, s = u * l, k = s / (steg * 2), ut = min(1, 6 * u, 6 * (1 - u))
      p.x = f.x0 + (f.x1 - f.x0) * u; p.z = f.z0 + (f.z1 - f.z0) * u; p.y = f.stang || u >= 1 ? f.y0 + (f.y1 - f.y0) * u : p.y + (this.#mark(p.x, p.z) - p.y) * m1(h, 0.06); p.yaw = vinkel(p.yaw + vinkel(f.yaw1 - p.yaw) * m1(h, 0.09))
      // En fot står stilla medan kroppen går över den, den andra svingar fram
      const a = k - floor(k), b = k + 0.5 - floor(k + 0.5)
      vz = fotfram(a) * steg * 1.2 * ut; vy = fotupp(a) * m.ben.tars * 0.32 * ut; hz = fotfram(b) * steg * 1.2 * ut; hfy = fotupp(b) * m.ben.tars * 0.32 * ut; snabb = 0.02; p.roll = 0.05 * sin(k * TVA) * ut; hp = 0.05 * sin(k * TVA * 2)
      if (u >= 1) { p.y = f.y1; this.#nasta(f) }
    } else if (f.gor === 'pickar') {
      const s = sin(u * PI) ** 0.7; lut = lugn + (-0.55 - lugn) * s; hp = -1.25 * s; hals = 0.8 * s; hojden = 1 - 0.14 * s; stj = 0.45 * s; snabb = 0.03; f.hy = f.hr = 0
      if (u >= 1) { if (--f.kvar > 0) { f.tid = 0; f.langd = mellan(r, 0.28, 0.5) } else this.#nasta(f) }
    } else if (f.gor === 'lyssnar') { lut = lugn * 0.75; hp = -0.3; hals = 0.25; snabb = 0.05; if (u >= 1) { f.hr = 0; if (r() < 0.6) { f.gor = 'pickar'; f.kvar = 1; f.tid = 0; f.langd = 0.4 } else this.#nasta(f) } } else if (f.gor === 'drar mask') {
      // Ner med näbben, luta sig bakåt och dra med ryck, och så släpper den
      const ner = mjuk(u / 0.12) * (1 - mjuk((u - 0.86) / 0.1)), dra = mjuk((u - 0.16) / 0.66); lut = lugn + (-0.5 + dra * 0.62 + 0.09 * sin(f.tid * 17) * dra - lugn) * ner; hp = (-1.15 + dra * 0.75) * ner; hojden = 1 - 0.14 * ner; hals = 0.85 * ner; snabb = 0.04; vz = m.ben.ta * 0.5 * ner; hz = -m.ben.ta * 0.2; f.hy = f.hr = 0; stj = 0.35 * ner
      p.mask = u > 0.16 && u < 0.86 ? 0.12 + 0.88 * dra : 0
      if (u >= 1) { p.mask = 0; this.#nasta(f) }
    } else if (f.gor === 'putsar sig') { const s = mjuk(u * 6) * mjuk((1 - u) * 6); f.hy = (f.nr & 1 ? 1 : -1) * 2.35 * s; hp = (-0.55 + 0.12 * sin(f.tid * 21)) * s; lut = lugn + 0.1 * s; hals = 0.3 * s; if (u >= 1) this.#nasta(f) } else if (f.gor === 'vänder sig') { p.yaw = vinkel(p.yaw + vinkel(f.yaw1 - p.yaw) * m1(h, 0.05)); hojden = 1.05; if (u >= 1) this.#nasta(f) } else if (u >= 1) this.#nasta(f)
    if (f.gor === 'står') {
      // Blicken hoppar från punkt till punkt, som fåglar gör. Skatan och koltrasten vippar på stjärten
      if ((f.blick -= h) < 0) { f.blick = mellan(r, 0.25, upp ? 0.8 : 1.7); f.hy = mellan(r, -1.15, 1.15); f.hr = r() < 0.25 ? mellan(r, -0.35, 0.35) : 0; f.hp = mellan(r, -0.12, 0.25); if (r() < 0.12) f.stj = 0.45 }
      hp = f.hp
    }
    if (f.vanta >= 0 && f.vanta < 0.12) { hojden = 0.78; lut = 0.25; snabb = 0.03 }
    p.lut += (lut - p.lut) * m1(h, snabb); p.hojd += (hojden - p.hojd) * m1(h, snabb * 0.8); p.hals += (hals - p.hals) * m1(h, 0.07); p.hp += (hp - p.hp) * m1(h, min(snabb, 0.045)); p.hy += (f.hy - p.hy) * m1(h, 0.04); p.hr += (f.hr - p.hr) * m1(h, 0.05); p.stj += (p.lut * (f.art === 'skata' ? 0.85 : f.stang ? 0.2 : 0.55) + stj - p.stj) * m1(h, 0.05); if (f.stang?.slag !== 'plank' && f.stang?.slag !== 'lykta') this.#stjarten(f, 0)
    p.vz += (vz - p.vz) * m1(h, 0.02); p.hz += (hz - p.hz) * m1(h, 0.02); p.vy += (vy - p.vy) * m1(h, 0.015); p.hfy += (hfy - p.hfy) * m1(h, 0.015); p.ben += (ben - p.ben) * m1(h, 0.03)
    p.vik += (1 - p.vik) * m1(h, 0.07); p.spr += (0 - p.spr) * m1(h, 0.12); p.svep += (0 - p.svep) * m1(h, 0.08); p.slag += (0 - p.slag) * m1(h, 0.06); p.hand += (0 - p.hand) * m1(h, 0.06); p.stjy += (0 - p.stjy) * m1(h, 0.1); if (f.gor !== 'går') p.roll += (0 - p.roll) * m1(h, 0.06); f.amp = 0
  }

  // --- Tornseglarna -------------------------------------------------------------------------------------------------------------------

  #seglarna0(om: boolean) {
    if (!om) return
    const R = this.#ring, r = this.#r; R.x = this.#kx + this.#bx * 34; R.z = this.#kz + this.#bz * 34; R.hall = r() < 0.5 ? 1 : -1; R.jakt = 0; R.nasta = mellan(r, 12, 30)
    this.#seglare.forEach((f, i) => {
      if (!f.med || this.#lage !== 'dag') { f.var = 'borta'; return }
      const a = (i / this.#seglare.length) * TVA + f.r(), d = mellan(f.r, 15, 32), p = f.p; f.L = d; f.h[0] = mellan(f.r, 13, 25)
      p.x = R.x + sin(a) * d; p.z = R.z + cos(a) * d; p.y = max(hojd(p.x, p.z) + f.h[0], this.#platser.topp1(p.x, p.z) + 4); p.yaw = vinkel(a + (PI / 2) * R.hall); p.lut = 0; p.roll = 0; p.vik = 0; p.ben = 0; p.svep = 0.15; f.fart = 12; f.s = 0; f.var = 'luft'; f.gor = 'seglar'; f.ny = true; f.tid = mellan(f.r, 0, 2); f.bob = 0
    })
  }
  #segla(h: number) {
    const R = this.#ring, r = this.#r, mx = this.#kx + this.#bx * 34 - R.x, mz = this.#kz + this.#bz * 34 - R.z, d = hypot(mx, mz) || 1, v = min(d, 3.5 * h) / d
    R.x += mx * v; R.z += mz * v
    // Ibland jagar de varandra lågt över taken, tätt ihop
    if (R.jakt > 0) R.jakt -= h; else if ((R.nasta -= h) < 0) { R.nasta = mellan(r, 22, 50); R.jakt = mellan(r, 5, 9); if (r() < 0.4) R.hall = -R.hall }
    this.#seglare.forEach((f, i) => {
      if (f.var !== 'luft') return
      const p = f.p, jakt = R.jakt > 0 ? 1 : 0, vag = this.tid * 0.13 + i * 1.7, rr = jakt ? 21 + i * 0.9 : f.L * (1 + 0.3 * sin(vag)), dx = p.x - R.x, dz = p.z - R.z, D = hypot(dx, dz) || 1, a = atan2(dx, dz)
      // Rakt mot ringen: längs den när den är på den, inåt när den är för långt ut
      const mal = a + R.hall * (PI / 2 + klamp((D - rr) / 14, -1.1, 1.25)), fel = vinkel(mal - p.yaw), vill = klamp(fel * 1.5, -1.25, 1.25) + 0.22 * sin(vag * 5.3)
      f.s += (vill - f.s) * m1(h, 0.28); p.yaw = vinkel(p.yaw + f.s * h)
      const P = this.#platser; let tak = P.topp1(p.x, p.z)
      // Allt som är högt framför den, åt det håll den svänger och lite åt sidorna
      for (let j = 0; j < 9; j++) { const w = p.yaw + f.s * 0.4 + ((j % 3) - 1) * 0.42, l = 6 + 6.5 * floor(j / 3); tak = max(tak, P.topp1(p.x + sin(w) * l, p.z + cos(w) * l)) }
      const y = max(hojd(p.x, p.z) + (jakt ? 10.5 + (i % 3) * 0.6 : f.h[0] + 3 * sin(vag * 1.9)), tak + 3), vy = klamp((y - p.y) * 0.6, -4.5, p.y < tak + 2 ? 7 : 3.5)
      f.x0 += (vy - f.x0) * m1(h, 0.35); f.fart += ((jakt ? 15 : 11.5) - f.x0 * 0.55 - f.fart) * m1(h, 0.8)
      p.x += sin(p.yaw) * f.fart * h; p.z += cos(p.yaw) * f.fart * h; p.y += f.x0 * h
      // Några snabba slag och sedan ett långt glid. Uppför slår de mer
      if ((f.tid -= h) < 0) { f.glid = f.glid ? 0 : 1; f.tid = f.glid ? mellan(f.r, 0.9, 2.8) * (jakt ? 0.5 : 1) : mellan(f.r, 0.7, 1.8) }
      const S = f.m.slag, slar = !f.glid || f.x0 > 1.6 ? 1 : 0; f.amp += (slar - f.amp) * m1(h, 0.08); f.fas = (f.fas + h * TVA * f.hz) % TVA
      p.slag = f.amp * ((cos(f.fas) * (S.upp + S.ner)) / 2 + 0.03) + (1 - f.amp) * -0.08; p.hand = f.amp * sin(f.fas) * 0.25 - (1 - f.amp) * 0.05; p.vik = 0; p.svep += ((slar ? 0.05 : 0.22) + jakt * 0.12 - p.svep) * m1(h, 0.2)
      p.roll = klamp(-Math.atan((f.fart * f.s) / 9.81), -1.15, 1.15); p.lut = Math.atan2(f.x0, f.fart) * 0.9; p.spr += (min(1, abs(f.s) * 0.9) - p.spr) * m1(h, 0.15); p.hp = p.lut * 0.5; p.hy = klamp(f.s * 0.25, -0.3, 0.3)
    })
  }
}
/** Foten i ett steg, a från 0 till 1: på marken bakåt i sex tiondelar, och sedan fram genom luften. */
const fotfram = (a: number) => (a < 0.6 ? 0.5 - a / 0.6 : -0.5 + mjuk((a - 0.6) / 0.4)), fotupp = (a: number) => (a < 0.6 ? 0 : sin(((a - 0.6) / 0.4) * PI))
/** Hur nära något skrämmande är, 0 på avståndet r och 1 intill. Höjdskillnad räknas dubbelt. */
const MATS = { x: 0, y: 0, z: 0, varst: -1 }
function mats(hx: number, hy: number, hz: number, r: number, hot: { x: number; z: number }) {
  const dy = (hy - MATS.y) * 2, v = 1 - sqrt((hx - MATS.x) ** 2 + dy * dy + (hz - MATS.z) ** 2) / r
  if (v > MATS.varst) { MATS.varst = v; hot.x = hx; hot.z = hz }
}
const BAGE = new Float64Array(6), HOJD = new Float32Array(PUNKTER + 1)
const HOT = { x: 0, z: 0 }, HX = { x: 0, z: 0 }, MAL: Mal = { x: 0, y: 0, z: 0, stang: null }, BAST: Mal = { x: 0, y: 0, z: 0, stang: null }
