/**
 * Hur människan rör sig: gångcykel med fötter som står kvar där de satts ner, och en funktion per hållning som skriver en pose.
 * Vikten bärs av benen: bäckenet hänger så högt som det stödjande benet räcker, resten av kroppen följer efter.
 */
import { Quaternion, Vector3 } from 'three/webgpu'
import { slump } from '../../slump'
import { munstycke, ROR } from '../blas'
import { STEGET } from '../kaffestund'
import type { Hallning, Rorelse } from '../typer'
import { HANDTAG } from './blasare'
import { abs, atan2, brus, cos, exp, floor, hypot, klamp, lin, max, min, mjuk, PI, sin, sqrt, TAU } from './form'
import { B, BENSTEG, CIGARR, LED, MUGG, STEGE } from './kropp'
import { Njutning } from './njutning'
import { ankel, ARM, blanda, cigarrIHanden, cigarrTill, FOT, friArm, grepp, I, iHanden, laggMugg, laggSkyffel, nahojd, nyPose, paSkaft, skaftaxel, skrivArm, handram, Skelett, vrid, type Pose } from './pose'

const mot = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - exp(-k * dt))
const rest = (x: number) => x - floor(x)

/** Mjuk kurva genom nycklar [tid 0..1, värde ...] som går runt. En rad per nyckel, samma antal tal i varje. */
class Slinga {
  constructor(private n: number[][]) {}
  las(u: number, ut: number[]) {
    const n = this.n, m = n.length
    u = rest(u)
    let i = m - 1
    while (i > 0 && n[i][0] > u) i--
    const a = n[i], b = n[(i + 1) % m], z = n[(i + m - 1) % m], c = n[(i + 2) % m], tid = (x: number[], y: number[]) => { const d = y[0] - x[0]; return d <= 0 ? d + 1 : d }
    const h = tid(a, b), hz = tid(z, a), hc = tid(b, c), t = (u - a[0] + (u < a[0] ? 1 : 0)) / h, t2 = t * t, t3 = t2 * t
    for (let k = 1; k < a.length; k++) {
      const m0 = ((b[k] - z[k]) / (h + hz)) * h, m1 = ((c[k] - a[k]) / (h + hc)) * h
      ut[k - 1] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * m1
    }
    return ut
  }
}

/** Fötterna: står still i världen tills det är deras tur att flytta sig. */
class Fotter {
  fas = 0.06
  x = [0.115, -0.115]; z = [-0.02, -0.02]; gir = [0.12, -0.12]; y = [0, 0]; nick = [0, 0]; ta = [0, 0]; svav = [-1, -1]
  private fx = [0, 0]; private fz = [0, 0]; private fg = [0, 0]
  /** Stegtakten just nu, hela steg (två fötter) per sekund. */
  takt = 0
  /** fart och svang är mjukade och styr takten. mark och markvrid är exakt så fort som gruppen flyttas just nu: det som står på marken följer dem. hem = [x, z, gir] för vänster och höger fot, `hog` = hur högt foten lyfts (snö). sida och marksida är detsamma åt vänster, för den som viker av utan att ha hunnit vända sig. */
  steg(dt: number, fart: number, svang: number, hem: readonly number[], sprang: number, hog: number, mark: number, markvrid: number, tatt = 1, sida = 0, marksida = 0) {
    const v = hypot(fart, sida), stod = lin(0.62, 0.37, sprang), f0 = tatt * lin(0.52 + 0.31 * min(v, 2.2), 1.22 + 0.07 * v, sprang), kraft = klamp(v / 1.15)
    let fel = 0
    for (let i = 0; i < 2; i++) if (this.svav[i] < 0) fel = max(fel, abs(this.x[i] - hem[i * 3]) + abs(this.z[i] - hem[i * 3 + 1]), abs(this.gir[i] - hem[i * 3 + 2]) * 0.25)
    const dubbel = rest(this.fas) < stod && rest(this.fas + 0.5) < stod, behov = v > 0.05 || abs(mark) > 0.05 || abs(svang) > 0.2 || fel > 0.07
    // Står den och ska börja gå: hoppa fram till ögonblicket då nästa fot lyfts, så att det inte dröjer
    if (behov && !this.takt && dubbel) this.fas = rest(this.fas) < stod - 0.5 ? stod - 0.5 : rest(this.fas) < stod ? stod : this.fas
    // Hinner foten på marken för långt efter innan den får lyftas går stegen fortare en stund
    let f = f0
    for (let i = 0; i < 2; i++) { const kvar = stod - rest(this.fas + i * 0.5); if (this.svav[i] < 0 && kvar > 0) f = max(f, (abs(mark) * kvar) / max(0.04, (this.z[i] - hem[i * 3 + 1]) * (mark < 0 ? -1 : 1) + (v * stod * 0.54) / f0 + 0.03)) }
    f = min(f, f0 * 2.6)
    const Ts = stod / f0, Tsv = (1 - stod) / f0
    this.takt = behov || !dubbel ? f : 0
    this.fas += dt * this.takt
    for (let i = 0; i < 2; i++) {
      const fi = rest(this.fas + i * 0.5)
      // Det som står på marken rör sig bakåt under kroppen, exakt så fort som kroppen rör sig framåt
      if (fi < stod) {
        if (this.svav[i] >= 0) { this.svav[i] = -1; this.y[i] = 0 }
        const x = this.x[i], z = this.z[i], u = fi / stod
        this.x[i] = x - (markvrid * z + marksida) * dt; this.z[i] = z + (-mark + markvrid * x) * dt; this.gir[i] -= markvrid * dt
        this.nick[i] = kraft * (lin(-0.34, -0.1, sprang) * (1 - mjuk(0, 0.17, u)) + 0.78 * mjuk(0.6, 1, u))
        this.ta[i] = -max(0, this.nick[i])
      } else {
        const s = (fi - stod) / (1 - stod)
        if (this.svav[i] < 0) { this.fx[i] = this.x[i]; this.fz[i] = this.z[i]; this.fg[i] = this.gir[i] }
        this.svav[i] = s
        const w = svang * Ts * 0.5, hx = hem[i * 3], hz = hem[i * 3 + 1] + fart * Ts * 0.46, mx = hx + sin(w) * hz + sida * Ts * 0.46, mz = hz - w * hx, s2 = s * s, s3 = s2 * s, m = -fart * Tsv
        const e = 3 * s2 - 2 * s3, m0 = (s3 - 2 * s2 + s) * m * 0.7, m1 = (s3 - s2) * m
        this.x[i] = lin(this.fx[i], mx, e); this.z[i] = lin(this.fz[i], mz, e) + m0 + m1; this.gir[i] = lin(this.fg[i], hem[i * 3 + 2] + w, e)
        this.y[i] = sin(PI * s) * (lin(0.028, hog, klamp(v / 0.9)) + 0.05 * sprang) + sprang * 0.16 * mjuk(0, 0.3, s) * mjuk(0.75, 0.3, s)
        this.nick[i] = kraft * lin(0.78 + sprang * 0.55 * mjuk(0, 0.3, s), lin(-0.34, -0.1, sprang), mjuk(0.12, 0.88, s))
        this.ta[i] = -max(0, this.nick[i]) * mjuk(0.35, 0, s)
      }
    }
  }
  skriv(P: Pose, kna = 0.05) { for (let i = 0; i < 2; i++) { const o = I.fot + i * FOT; P[o] = this.x[i]; P[o + 1] = this.y[i]; P[o + 2] = this.z[i]; P[o + 3] = this.gir[i]; P[o + 4] = this.nick[i]; P[o + 5] = kna; P[o + 6] = this.ta[i] } }
  fran(P: Pose) { for (let i = 0; i < 2; i++) { const o = I.fot + i * FOT; this.x[i] = P[o]; this.z[i] = P[o + 2]; this.gir[i] = P[o + 3]; this.y[i] = this.nick[i] = 0; this.svav[i] = -1 } this.fas = 0.06 }
  /** 1 när foten bär kroppens vikt. */
  bar(i: number) { return this.svav[i] < 0 ? 1 : 0 }
}

/** Det som händer i en bild och som ska synas i luften. */
export interface Handelser { /** Andas ut: styrka 0..1 */ ande: number; /** Snö lämnar bladet: styrka 0..1 */ kast: number; /** Snö som skjuts nerför taket */ skjut: number; /** Kaffet ryker */ rok: boolean; /** Lövblåsen blåser: 0..1 */ blast: number; /** Cigarren: 0 = ingen, 1 = den ligger och glöder, 2 = han drar */ glod: number; /** Cigarröken ur munnen: 0..1 */ bloss: number }

/** Egna rörelser ovanpå de vanliga, för en som står, går eller springer: skåla, peka, vinka med ett tomtebloss (firare/gester.ts). */
export interface Tillagg {
  /** Innan bäckenet hängs i benen: ryggen, knäna, fötterna. P[1] = hur långt ner det sjunker. */
  kropp(P: Pose, dt: number): void
  /** Efter armarnas vanliga pendling. Bålen är ställd. */
  armar(P: Pose, B: Skelett['bal'], dt: number): void
}

const STAENDE: ReadonlySet<Hallning> = new Set<Hallning>(['ga', 'spring', 'sta', 'smyg', 'spana', 'anteckna', 'vinka', 'fika', 'skotta', 'skottatak', 'blas'])
/** Fötternas plats i vila: [x, z, gir] vänster, höger. */
const HEM: Partial<Record<Hallning, number[]>> = { ga: [0.085, -0.02, 0.09, -0.085, -0.02, -0.09], spring: [0.06, -0.02, 0.05, -0.06, -0.02, -0.05], sta: [0.125, -0.01, 0.2, -0.125, -0.035, -0.24], skotta: [0.15, 0.17, 0.12, -0.17, -0.2, -0.42], skottatak: [0.17, 0.13, 0.12, -0.17, -0.12, -0.3], fika: [0.12, 0.0, 0.18, -0.13, -0.03, -0.26], blas: [0.17, 0.09, 0.2, -0.16, -0.13, -0.42] }
/** Vad han gör i stället när lövblåsen är på: den ena sysslan finns bara med snö, den andra bara utan. */
const UTAN_SNO: Partial<Record<Hallning, Hallning>> = { skotta: 'blas', skottatak: 'blas', fika: 'sta' }
const STAHEM = HEM.sta!
/** Sitsens höjd på stolen framför 66 (mark/prylar.ts), där han sjunker ner i tyget. */
const SITS = 0.42
/** Här provas sulan mot taket, meter framåt och åt sidan från foten, och röret mot benet, meter från handen. */
const SULA = [[-0.08, -0.03], [-0.08, 0.03], [0.02, 0], [0.09, -0.03], [0.09, 0.03]] as const, BENPROV = [0.15, 0.25, 0.4, 0.55, 0.7, 0.85, 1.05] as const

const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _e = new Vector3(), _f = new Vector3(), _q = new Quaternion(), _e2 = new Quaternion(), _X = new Vector3(1, 0, 0), BROST = new Vector3(...LED.brost), _t: number[] = []

/**
 * Ett tag med skyffeln, kastet går åt vänster. Per nyckel: bäckenet x, y, z, nick, gir, rull, ryggen nick, gir, rull,
 * handtaget x, y, z, bladet x, y, z, bladets tippning, snö på bladet.
 */
const TAG = new Slinga([
  //         bäcken                               rygg                 handtag              blad                 tipp   snö
  [0.00, 0.00, -0.16, -0.06, 0.46, -0.10, -0.04, 0.52, -0.14, -0.10, -0.15, 0.76, -0.03, 0.02, 0.10, 1.00, 0.00, 0.0],
  [0.15, 0.01, -0.25, 0.06, 0.58, -0.14, -0.05, 0.62, -0.18, -0.14, -0.13, 0.60, 0.11, 0.03, 0.05, 1.22, 0.00, 1.0],
  [0.27, 0.01, -0.26, 0.02, 0.58, -0.06, -0.05, 0.58, -0.10, -0.14, -0.17, 0.56, 0.03, 0.05, 0.17, 1.17, 0.00, 1.0],
  [0.44, 0.00, -0.10, -0.04, 0.32, 0.12, 0.00, 0.36, 0.06, -0.10, -0.25, 0.82, -0.07, 0.20, 0.64, 1.02, 0.05, 1.0],
  [0.57, 0.02, -0.03, -0.03, 0.12, 0.42, 0.03, 0.16, 0.28, -0.02, -0.28, 0.93, 0.02, 0.66, 1.00, 0.76, -0.30, 1.0],
  [0.66, 0.04, -0.02, -0.01, 0.08, 0.58, 0.02, 0.10, 0.42, 0.00, -0.26, 0.98, 0.10, 0.84, 1.16, 0.55, -1.15, 0.0],
  [0.80, 0.02, -0.07, -0.03, 0.24, 0.28, 0.00, 0.28, 0.14, -0.04, -0.23, 0.95, 0.00, 0.50, 0.64, 0.92, -0.70, 0.0]
])
/** Skjuter snön nerför taket: långt grepp, böjda knän, hela kroppen bakom. Bäcken och rygg som ovan, bladets z, handtagets z. */
const TAKTAG = new Slinga([
  [0.00, 0.00, -0.12, -0.08, 0.30, 0.06, 0.00, 0.40, 0.04, -0.06, 0.62, -0.02],
  [0.42, 0.01, -0.20, 0.08, 0.56, -0.10, -0.03, 0.62, -0.12, -0.14, 0.96, 0.22],
  [0.55, 0.01, -0.19, 0.08, 0.54, -0.08, -0.03, 0.60, -0.10, -0.14, 0.98, 0.23],
  [0.80, 0.00, -0.11, -0.04, 0.32, 0.05, 0.00, 0.42, 0.02, -0.06, 0.70, 0.02]
])

/** En hand eller fot på stegen: y = höjd längs den, z = hur långt ut från den i svävfasen. S = meter mellan pinnarna. */
function pinne(fas: number, bas: number, S: number, ut: Vector3) {
  const u = rest(fas), stod = 0.66
  if (u < stod) return ut.set(0, bas - 2 * S * u, 0)
  const w = (u - stod) / (1 - stod)
  return ut.set(0, lin(bas - 2 * S * stod, bas, mjuk(0, 1, w)), sin(w * PI))
}

export class Rorelser {
  readonly ut = nyPose()
  readonly h: Handelser = { ande: 0, kast: 0, skjut: 0, rok: false, blast: 0, glod: 0, bloss: 0 }
  readonly fotter = new Fotter()
  readonly liv = [0, 0, 0]
  /** Fordonets vev och ratt, om människan sitter i ett (sate.userData.vev och .ratt i radianer). */
  vev: number | null = null
  ratt: number | null = null
  tillagg: Tillagg | null = null
  private lyftfot = false
  /** Åt vilket håll taket sluttar, radianer åt vänster från kroppens riktning, och lutningen åt vänster och framåt just nu (mjukad). */
  fallgir = 0
  /** 0..1, om det finns någon snö att skotta. */
  sno = 1
  readonly lut = [0, 0]
  private ny = nyPose(); private fran = nyPose(); private hall: Hallning | null = null; private over = 1; private tid = 0; private halltid = 0
  private fart = 0; private svang = 0; private sprang = 0; private hojd = 0; private blick = [0, 0]; private snegel = [0, 0]; private nastaSnegel = 1.5; private blinkTid = 2; private tag = 0; private vevfas = 0; private klatt = 0; private anda: number; private fj = [0, 0, 0, 0]
  private rnd: () => number
  /** Lövblåsen på ryggen i stället för skyffeln i handen. */
  private blasare = false
  /** Så fort gruppen verkligen flyttades sedan förra bilden, framåt och åt vänster, m/s. null = r.fart rakt fram. */
  mark: [fram: number, vanster: number] | null = null
  private sida = 0
  /** Kaffe i vänster hand och cigarr i höger, hela tiden. */
  cigarr = false
  private njutning: Njutning
  /** Takets höjd under en punkt i kroppens ram, från gruppens origo räknat: där står skorna, också på en nock där fallet byter håll under honom. */
  takyta: ((x: number, z: number) => number) | null = null
  /** Röret har hängt på ryggen och har långt fram till handen: det får ta lite längre tid. */
  private franstege = false
  /** Lutningen exakt som regin säger den, det som är kvar av ett hopp i den, och svepet som kroppen följer med i. */
  private fall = [0, 0]; private hopp = [0, 0]; private svep = 0; private digg = 0
  /** 0..1, på ett tak bär han röret högre: där reser sig nästa takfall framför honom. */
  private patak = 0
  /** skala = hur mycket större figuren ritas än skelettet. Mått ute i världen (farten, marken, sadeln, stegen) delas med den. */
  constructor(private s: Skelett, private skyffel: boolean, fro: number, private skala = 1) { this.rnd = slump(fro); this.anda = this.rnd(); this.njutning = new Njutning(this.rnd) }

  /** Redskapet följer kläderna. Byts de under gång ställs han om på en gång, för det gör kläderna också. */
  redskap(skyffel: boolean, blas: boolean) {
    if (blas !== this.blasare) this.hall = null
    this.skyffel = skyffel; this.blasare = blas; this.s.redskap(blas)
  }

  /** Nästa bild är den första: hållningen tas på en gång i stället för att glida över från den förra. */
  borjaOm() { this.hall = null }

  uppdatera(dt: number, r: Readonly<Rorelse>) {
    const h = this.blasare ? UTAN_SNO[r.hallning] ?? r.hallning : r.hallning === 'blas' ? 'sta' : r.hallning, forst = this.hall === null, { ny, ut } = this
    if (h !== this.hall) {
      // Reser den sig, kliver av eller ner: fötterna börjar där de är och kliver själva på plats. Annars står de kvar.
      this.lyftfot = !forst && (!STAENDE.has(this.hall!) || this.hall === 'skottatak' || h === 'skottatak')
      if (!forst && STAENDE.has(h) && !STAENDE.has(this.hall!)) this.fotter.fran(ut)
      this.fran.set(ut); this.over = forst ? 1 : 0; this.franstege = this.blasare && this.hall === 'klattra'; this.hall = h; this.halltid = 0; if (h === 'skotta' || h === 'skottatak') this.tag = 0.86; if (h === 'klattra') this.klatt = 0; if (h === 'njut') this.njutning.borja((r.stol?.nere ?? 1) > 0.999)
    }
    this.tid += dt; this.halltid += dt
    const stelt = h === 'cykla' || h === 'kora' || h === 'klattra' || h === 'sitt' || h === 'njut'
    this.over = min(1, this.over + dt / (stelt || this.franstege ? 0.6 : 0.42))
    this.fart = forst ? r.fart : mot(this.fart, r.fart, 14, dt); this.svang = forst ? r.svang : mot(this.svang, r.svang, 10, dt)
    this.sprang = mot(this.sprang, klamp(max(h === 'spring' ? mjuk(0.8, 1.6, abs(r.fart)) : 0, mjuk(2.1, 2.7, abs(r.fart)))), forst ? 1e3 : 6, dt)
    this.titta(dt, r)
    const k = this.h; k.kast = k.skjut = k.ande = 0; k.rok = h === 'fika'; k.blast = h === 'blas' ? mjuk(0.05, 0.4, this.halltid) : 0; k.glod = +this.cigarr; k.bloss = 0
    ny.fill(0, 0, I.arm); ny[I.skyffelS] = ny[I.last] = ny[I.muggS] = ny[I.rull] = ny[I.rull + 1] = ny[I.hall] = 0
    if (this.blasare) this.taklutning(dt, r, forst)
    if (STAENDE.has(h) || !(stelt)) this.staende(dt, h, r)
    else if (h === 'cykla') this.cykla(dt, r)
    else if (h === 'klattra') this.klattra(dt, r)
    else if (h === 'njut') this.njuter(dt, r)
    else this.sitter(h, r)
    if (this.blasare) { if (!ny[I.skyffelS]) this.hangRor(ny); this.skaka(h) }
    // Den nya hållningen tar över mjukt. Fötterna på marken sköter sig själva när bägge hållningarna står.
    if (this.over < 1) {
      const t = mjuk(0, 1, this.over)
      blanda(ut, this.fran, ny, t)
      if (STAENDE.has(h)) for (let i = 0; i < 2 * FOT; i++) if (!this.lyftfot || i % FOT === 0 || i % FOT === 2 || i % FOT === 3) ut[I.fot + i] = ny[I.fot + i]
      if (STAENDE.has(h) && !this.lyftfot) { ut[I.rull] = ny[I.rull]; ut[I.rull + 1] = ny[I.rull + 1] }
      for (const [q, s] of [[I.skyffel, I.skyffelS], [I.mugg, I.muggS]]) if (this.fran[s] < 0.01) { for (let i = q; i < s; i++) ut[i] = ny[i] } else if (ny[s] < 0.01) for (let i = q; i < s; i++) ut[i] = this.fran[i]
      if (this.blasare) {
        this.overYtan(ut, this.franstege || h === 'klattra' ? sin(PI * t) : 0, h !== 'klattra')
        if (this.fran[I.hall] === 1 && ny[I.hall] === 1) this.taHandtag(ut) // handen släpper inte på vägen
      }
      if (this.cigarr) cigarrIHanden(ut, this.s.bal, 1) // bålen är den nyas, och den skiljer sig inte mycket
    } else ut.set(ny)
    this.andas(dt, h)
    // Halsdukens ände: en fjäder som luftdraget och svängen drar i
    const f = this.fj, d = min(dt, 0.034)
    f[1] += ((-0.03 + 0.05 * sin(this.tid * 2.3 + 1.3 * sin(this.tid * 3.1)) * klamp(this.fart) - max(0, ut[3] + ut[6]) * 0.8 - f[0]) * 60 - f[1] * 7) * d; f[0] += f[1] * d
    f[3] += ((-this.svang * 0.12 - f[2]) * 60 - f[3] * 7) * d; f[2] += f[3] * d
    ut[I.slang] = klamp(f[0], -1.1, 0.03); ut[I.slang + 1] = klamp(f[2], -0.4, 0.4)
    this.s.stall(ut)
    if (this.blasare && this.undanBenet(ut, dt)) this.s.stall(ut)
  }

  private titta(dt: number, r: Readonly<Rorelse>) {
    this.nastaSnegel -= dt
    if (this.nastaSnegel < 0) { const g = this.rnd(); this.nastaSnegel = 1.2 + this.rnd() * 3.4; this.snegel[0] = g < 0.35 ? 0 : (this.rnd() - 0.5) * 1.5; this.snegel[1] = (this.rnd() - 0.45) * 0.3 }
    const lugn = klamp(1 - abs(this.fart) * 0.45), arbetar = this.hall === 'skotta' || this.hall === 'skottatak' || this.hall === 'klattra' ? 0.15 : this.hall === 'blas' ? 0 : 1, egen = klamp(1 - (abs(r.blick[0]) + abs(r.blick[1])) * 3) * arbetar
    let mx = klamp(r.blick[0], -1.25, 1.25) + this.snegel[0] * egen * lin(0.35, 1, lugn), my = klamp(r.blick[1], -0.6, this.tillagg ? 1.15 : 0.7) + this.snegel[1] * egen
    if (this.hall === 'blas') { mx = klamp(this.mal[0] + r.blick[0] * 0.4, -1.2, 1.2); my = klamp(this.mal[1] + r.blick[1] * 0.5, -0.75, 0.3) }
    // Ögonen är framme först, huvudet kommer efter
    const kx = mx - this.blick[0], ky = my - this.blick[1]
    this.liv[1] = mot(this.liv[1], klamp(kx * 1.6, -1, 1), 18, dt); this.liv[2] = mot(this.liv[2], klamp(ky * 1.6, -1, 1), 18, dt)
    if (this.hall === 'blas') this.liv[2] = min(this.liv[2], -0.75) // blicken sänks mer än huvudet, annars syns bara kepsen
    this.blick[0] = mot(this.blick[0], mx, 4.2, dt); this.blick[1] = mot(this.blick[1], my, 4.2, dt)
    this.blinkTid -= dt
    if (this.blinkTid < -0.16) this.blinkTid = 1.4 + this.rnd() * 3.8
    this.liv[0] = this.blinkTid < 0 ? sin((-this.blinkTid / 0.16) * PI) : 0
  }
  /** Lägger blicken på huvudet, och lite på bröstet. `fri` = hur mycket huvudet får följa. */
  private huvud(P: Pose, fri = 1, upp = 0.72) {
    // Huvudet håller sig upprätt: det tar tillbaka det mesta av ryggens lutning
    const n = P[3] + P[6], g = P[4] + P[7], u = P[5] + P[8]
    P[9] += -n * upp - this.blick[1] * fri; P[10] += -g * upp + this.blick[0] * 0.82 * fri; P[11] += -u * 0.8 - this.blick[0] * 0.06
    P[7] += this.blick[0] * 0.18 * fri
  }

  /** Taket under lövblåsaren, som fall per meter åt vänster och framåt. Hoppar det till, som när han kliver av stegen, jämnas det ut. */
  private taklutning(dt: number, r: Readonly<Rorelse>, forst: boolean) {
    const l = r.tak?.gir === undefined ? 0 : Math.tan(r.tak.lutning), x = l * sin(this.fallgir), z = l * cos(this.fallgir), { fall: f, hopp: d } = this, k = exp(-9 * dt), sparat = f[0] - d[0], sparat2 = f[1] - d[1]
    if (forst) d[0] = d[1] = 0
    else if (hypot(x - sparat, z - sparat2) > 0.1 + 6 * dt) { // fortare än så vänder han sig aldrig
      d[0] += sparat - x; d[1] += sparat2 - z
    }
    d[0] *= k; d[1] *= k; f[0] = x + d[0]; f[1] = z + d[1]
    this.patak = mot(this.patak, +(r.tak?.gir !== undefined), forst ? 1e3 : 4, dt)
  }
  /** Lägger hela sulan mot taket, åt vilket håll det än faller. Gångens egen lutning i foten läggs ovanpå takets. */
  private sulor(P: Pose) {
    const [lx, lz] = this.fall, L = this.lut, yta = this.patak > 1e-3 ? this.takyta : null
    L[0] = lx; L[1] = lz
    if (!yta && abs(lx) + abs(lz) < 0.004) return
    const n = 1 / sqrt(1 + lx * lx + lz * lz)
    for (let i = 0; i < 2; i++) {
      const o = I.fot + i * FOT, g = P[o + 3], s = sin(g), c = cos(g), nick = P[o + 4], lyft = P[o + 1], f = lx * s + lz * c, m = 1 / sqrt(1 + f * f)
      // Vristen mot sulan som på plan mark, men i takets plan: _a framåt, _b ut från taket
      P[o + 1] = 0; ankel(P, i, _c)
      let h = 0
      // Sulan vilar på det högsta den når, från hälen till tån
      if (yta) { h = -1; for (const [d, e] of SULA) { const x = P[o] + d * s + e * c, z = P[o + 2] + d * c - e * s; h = max(h, yta(x, z) + lx * x + lz * z) } h = abs(h) < 0.5 ? klamp(h, -0.15, 0.2) * this.patak : 0 } // i studion står han på ett annat tak
      const fram = (_c.x - P[o]) * s + (_c.z - P[o + 2]) * c, upp = _c.y
      _a.set(s * m, -f * m, c * m); _b.set(lx * n, n, lz * n)
      _d.set(P[o], lyft + h - lx * P[o] - lz * P[o + 2], P[o + 2]).addScaledVector(_a, fram).addScaledVector(_b, upp)
      _e.crossVectors(_b, _a) // åt vänster
      _c.copy(_a).multiplyScalar(cos(nick)).addScaledVector(_b, -sin(nick)); _b.multiplyScalar(cos(nick)).addScaledVector(_a, sin(nick))
      const gir = atan2(_c.x, _c.z)
      P[o + 3] = g + (((gir - g + PI) % TAU) + TAU) % TAU - PI; P[o + 4] = Math.asin(klamp(-_c.y, -1, 1)); P[I.rull + i] = atan2(_e.y, _b.y)
      P[o] = P[o + 1] = P[o + 2] = 0; ankel(P, i, _c); P[o] = _d.x - _c.x; P[o + 1] = _d.y - _c.y; P[o + 2] = _d.z - _c.z
    }
  }

  /** Står den på ett tak följer varje fot lutningen. Vet bara var takfoten är sedan den senast skottade ditåt, se `fallgir`. */
  private luta(P: Pose, dt: number, h: Hallning, r: Readonly<Rorelse>) {
    const pa = h === 'skottatak' || r.tak?.kant !== undefined, l = pa ? Math.tan(r.tak?.lutning ?? 0.45) : 0, q = h === 'skottatak' ? 0 : this.fallgir, L = this.lut
    L[0] = mot(L[0], l * sin(q), 9, dt); L[1] = mot(L[1], l * cos(q), 9, dt)
    if (abs(L[0]) + abs(L[1]) < 0.004) { L[0] = L[1] = 0; return }
    for (let i = 0; i < 2; i++) {
      const o = I.fot + i * FOT, bar = this.fotter.bar(i) ? 0.85 : 0.4
      P[o + 1] -= L[0] * P[o] + L[1] * (P[o + 2] + 0.02)
      P[o + 4] += Math.atan(L[1]) * bar
    }
  }

  private staende(dt: number, h: Hallning, r: Readonly<Rorelse>) {
    const P = this.ny, { fotter: F, tid: t } = this, B = this.s.bal, v = abs(this.fart), gar = klamp(v / 0.35), arbete = h === 'skotta' || h === 'skottatak', blaser = h === 'blas'
    const hem = arbete ? HEM[h]! : lerpHem(blaser ? HEM.blas! : h === 'fika' || h === 'vinka' ? HEM.fika! : STAHEM, lerpHem2(HEM.ga!, HEM.spring!, this.sprang), gar)
    let tatt = 1
    if (blaser) {
      // På ett tak står fötterna tätare, och svänger röret in framför benen tar han kortare steg och håller högerbenet undan
      const t = 1 - 0.4 * min(1, hypot(this.fall[0], this.fall[1])) * (1 - gar), v = max(0, this.svep) * gar
      for (const i of [0, 1, 3, 4]) hem[i] *= t
      hem[4] -= 0.16 * v; hem[1] -= 0.05 * v; hem[3] -= 0.03 * v; tatt += 0.45 * v
    }
    const m = this.mark
    this.sida = m ? mot(this.sida, m[1] / this.skala, 14, dt) : 0
    // Långa bilder delas upp, så att en fot aldrig hinner släpa efter. I backe tas kortare och fler steg.
    for (let i = 0, n = klamp(Math.ceil(dt / 0.034), 1, 12); i < n; i++) F.steg(dt / n, this.fart, this.svang, hem, this.sprang, 0.1, (m ? m[0] : r.fart) / this.skala, r.svang, this.blasare ? tatt + 0.8 * hypot(this.lut[0], this.lut[1]) : 1 + 1.1 * abs(this.lut[1]), this.sida, m ? m[1] / this.skala : 0)
    F.skriv(P, arbete ? 0.28 : blaser ? lin(0.2, 0.06, gar) : 0.06)
    if (this.blasare) this.sulor(P); else this.luta(P, dt, h, r)
    const fas = F.fas * TAU, kr = klamp(v / 1.3) * (arbete ? 0.3 : 1), sp = this.sprang, c0 = cos(fas), cs = cos(fas - 0.31 * TAU), dubbel = cos(fas * 2 - 0.62 * TAU)
    // Gången: vikten över den fot som står, höften följer benet, bröstet vrider emot
    P[0] = 0.024 * cs * kr * (1 - 0.6 * sp); P[2] = 0.0; P[4] = -0.10 * c0 * kr; P[5] = 0.05 * cs * kr; P[3] = 0.03 * kr + 0.11 * sp
    P[6] = 0.05 * kr + 0.12 * sp + klamp(this.fart * 0.012, -0.03, 0.06); P[7] = 0.2 * c0 * kr * (1 + 0.5 * sp); P[8] = -0.055 * cs * kr
    P[4] += klamp(this.svang * 0.06, -0.12, 0.12); P[8] -= klamp(this.svang * v * 0.05, -0.12, 0.12)
    // I vila: vikten flyttas från ben till ben, hela kroppen följer med andningen
    const still = (1 - gar) * +!arbete, vikt = brus(t * 0.21, 3) * 1.5, sida = klamp(vikt, -1, 1) * still, and = sin(this.anda * TAU)
    P[0] += 0.042 * sida; P[5] += 0.055 * sida; P[8] -= 0.075 * sida; P[4] += 0.05 * sida; P[2] += 0.01 * brus(t * 0.33, 5) * still
    P[I.fot + 5] += 0.14 * max(0, -sida); P[I.fot + FOT + 5] += 0.14 * max(0, sida)
    P[6] += 0.012 * and; P[I.axlar] = P[I.axlar + 1] = 0.004 + 0.004 * and + 0.006 * still // lite frusna axlar

    if (h === 'skotta') this.skotta(dt, P, r.takt ?? 1)
    else if (h === 'skottatak') this.skottatak(dt, P, r)
    if (this.blasare) this.balans(dt, P, blaser, r.svep ?? 0, gar)
    this.tillagg?.kropp(P, dt)
    // Bäckenet hänger så högt som benen räcker
    const lagt = P[1], topp = min(nahojd(P, 0) + (F.bar(0) ? 0 : 0.03), nahojd(P, 1) + (F.bar(1) ? 0 : 0.03)), spr = -0.055 + 0.045 * dubbel
    const mal = min(topp - 0.008 - 0.016 * abs(sida) * 0.5, lin(0, spr, sp)) + lagt
    this.hojd = this.halltid === 0 && this.over === 1 ? mal : min(mot(this.hojd, mal, arbete ? 30 : 22, dt), topp + 0.012)
    P[1] = this.hojd
    if (blaser) this.sikta(r.svep ?? 0)
    if (h === 'spana') { P[6] += 0.1; P[7] += 0.5 * sin(t * 0.7) }
    if (h === 'fika') this.fika(P)
    this.huvud(P, arbete ? 0.3 : 1, arbete ? 0.42 : 0.72)
    B.stall(P)
    if (arbete) { this.hallSkyffel(P, h === 'skotta' ? 0.7 : 0.62); return }

    // Armarna: pendlar mot benen
    const pend = lin(0.42, 0.72, sp) * kr, bas = lin(-0.02, 0.05, sp), boj = lin(lin(0.24, 0.34, kr), 1.55, sp), inat = lin(0.3, 0.55, sp)
    const a0 = -c0 * pend, a1 = c0 * pend, lugn = still * 0.05
    friArm(P, B, 0, bas + a0 + lugn * brus(t * 0.5, 11), 0.2 + 0.02 * and, boj + 0.3 * max(0, a0) + 0.05 * still, inat, 0.5)
    friArm(P, B, 1, bas + a1 + lugn * brus(t * 0.47, 12), 0.2 + 0.02 * and, boj + 0.3 * max(0, a1) + 0.05 * still, inat, 0.5)
    const fri = +!this.blasare // handen som inte håller i lövblåsens rör
    if (h === 'fika') this.fikaArmar(P)
    else if (h === 'vinka') this.vinka(P, fri)
    else if (h === 'spana' && this.blasare) this.skugga(P)
    else if (h === 'spana') { friArm(this.arm2, B, fri, 1.25, 0.75, 2.15, 1.15, 0.12); blanda(P, P, this.arm2, 1, I.arm + fri * ARM, I.arm + (fri + 1) * ARM) }
    if (blaser) this.blasArmar(P, gar)
    else if (this.blasare) this.barRor(P, gar, a1, bas, boj, inat)
    if (this.skyffel && h !== 'fika') this.barSkyffel(P, h, gar, a1)
    if (this.cigarr) this.barKaffe(P, gar)
    this.tillagg?.armar(P, B, dt)
  }
  private arm2 = nyPose()
  /** Handen mot kepsens skärm, som när man kisar bort mot något. */
  private skugga(P: Pose) {
    const o = I.arm
    this.s.bal.pahuvud(0.222, 1.676, 0.035, _a).toArray(P, o); _b.set(0.9, -0.35, 0.35).toArray(P, o + 7)
    handmot(_c.set(-0.82, 0.1, 0.5).applyQuaternion(this.s.bal.qHuvud), _d.set(0.1, -1, 0.25), 0, _q); _q.toArray(P, o + 3); P[o + 10] = 0.12; P[o + 11] = 0
  }

  // Lövblåsen ------------------------------------------------------------------------------------------

  /** Munstycket senast han blåste, i kroppens ram. */
  readonly mynning = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1 }; private mal = [0, 0]
  /** Kroppen med tolv kilo på ryggen: den lutar sig mot tyngden och mot taket, och när han blåser mot trycket också. */
  private balans(dt: number, P: Pose, blaser: boolean, svep: number, gar: number) {
    const [lx, lz] = this.fall, t = this.tid, gammal = this.svep, still = 1 - gar
    this.svep = this.halltid < 0.02 ? svep : mot(this.svep, blaser ? svep : 0, 9, dt)
    P[6] += 0.05 - 0.13 * lz; P[3] += 0.02 - 0.05 * lz
    P[0] -= 0.055 * lx; P[2] -= 0.05 * lz; P[5] += 0.05 * lx; P[8] -= 0.09 * lx; P[1] -= 0.03 * min(1, hypot(lx, lz))
    // Hörselkåporna har radio, och ibland är det en bra låt: han diggar i takt med hela kroppen
    this.digg = mot(this.digg, blaser || still > 0.5 ? mjuk(-0.05, 0.4, brus(t * 0.11, 21)) * lin(0.55, 1, still) : 0, 2, dt)
    const slag = t * TAU * 1.9, d = this.digg * (1 - 0.6 * min(1, hypot(lx, lz)))
    P[1] -= 0.016 * d * still * (0.5 - 0.5 * cos(slag)); P[9] += 0.085 * d * cos(slag - 0.5); P[11] += 0.05 * d * sin(slag / 2); P[5] += 0.03 * d * still * sin(slag / 2); P[8] -= 0.035 * d * sin(slag / 2)
    if (!blaser) return
    const sv = this.svep, fart = dt > 0 ? klamp((sv - gammal) / dt, -3, 3) : 0, stot = exp(-this.halltid * 5) * mjuk(0, 0.12, this.halltid) // gasen på: det knuffar till
    P[4] += sv * lin(0.02, 0.2, sv < 0 ? 1 : still); P[7] += 0.4 * sv; P[8] -= 0.07 * sv; P[0] += -0.007 * fart * still + 0.055 * max(0, -sv); P[2] -= 0.06 * max(0, sv)
    P[3] += 0.05; P[6] += 0.1 - 0.16 * stot + 0.02 * brus(t * 1.7, 31); P[2] += 0.015 - 0.03 * stot; P[1] -= 0.022 * still
    P[I.axlar + 1] += 0.012
  }
  /** Blicken ligger dit luften far, en bit framför munstycket, i kroppens ram. */
  private sikta(svep: number) {
    const m = munstycke(svep, this.fall[0], this.fall[1], this.mynning), x = m.x + m.dx, y = m.y + m.dy, z = m.z + m.dz
    this.mal[0] = atan2(x, z); this.mal[1] = atan2(y - 1.6, hypot(x, z)) * 0.62
  }
  private blasArmar(P: Pose, gar: number) {
    const k = 1 / this.skala, [hx, hy, hz] = ROR.hand, m = this.mynning, B = this.s.bal
    laggSkyffel(P, hx * k, hy * k, hz * k, m.x * k, m.y * k, m.z * k)
    // Är det trångt mellan axeln och handen åker armbågen utåt, bort från slangen
    const ut = mjuk(0.5, 0.36, _a.set(hx * k, hy * k, hz * k).distanceTo(B.axel[1]))
    _d.set(lin(-0.8, -1, ut), lin(-0.35, 0.35, ut), lin(-0.75, -0.3, ut)).toArray(P, I.arm + ARM + 7)
    this.taHandtag(P); P[I.hall] = 1
    // Den andra handen vilar ibland på axelremmen
    const w = (1 - gar) * mjuk(-0.1, 0.25, brus(this.tid * 0.19 + 0.6, 17))
    if (w > 0) { this.remhand(this.arm2, B); blanda(P, P, this.arm2, w, I.arm, I.arm + ARM) }
  }
  /** Vänster hand om axelremmen, strax under nyckelbenet. */
  private remhand(P: Pose, B: Skelett['bal']) {
    _a.set(0.119, 1.285, 0.142).sub(BROST).applyQuaternion(B.qBrost).add(B.pBrost); _b.set(-0.12, 1, 0.05).applyQuaternion(B.qBrost); _c.set(-0.9, 0.35, -0.12).applyQuaternion(B.qBrost); _d.set(0.75, -1, 0.1)
    grepp(P, 0, _a, _b, _c, _d, 0.012)
  }
  /** Högerhanden om handtaget, var röret än är. Når inte armen fram följer röret med handen i stället. */
  private taHandtag(P: Pose) {
    const o = I.arm + ARM
    _d.fromArray(P, o + 7); _a.fromArray(P, I.skyffel); skaftaxel(P, 0, 1, 0, _b); skaftaxel(P, 0, -0.12, 1, _c)
    grepp(P, 1, _a, _b, _c, _d, HANDTAG)
    _e.fromArray(P, o); iHanden(P, this.s.bal, 1, HANDTAG, _a, _b); _c.fromArray(P, o)
    if (_c.distanceToSquared(_e) > 1e-8) for (let i = 0; i < 3; i++) P[I.skyffel + i] += _c.getComponent(i) - _e.getComponent(i)
  }
  /** Bär röret vid sidan när gasen är av: handen hänger och röret pekar snett ner framåt, strax över marken. */
  private barRor(P: Pose, gar: number, a1: number, bas: number, boj: number, inat: number) {
    const B = this.s.bal, sp = this.sprang, [lx, lz] = this.fall, L = ROR.langd / this.skala, sv = -0.1 + 0.05 * sin(this.fotter.fas * TAU) * gar + P[4] * 0.6 + 0.03 * brus(this.tid * 0.4, 8) * (1 - gar)
    friArm(P, B, 1, bas + a1 * 0.4 + 0.02, 0.23, lin(boj * 0.6 + 0.16, 1.1, sp), inat * 0.4, 0.5)
    iHanden(P, B, 1, HANDTAG, _a, _b)
    _a.x = min(_a.x, -0.29) - 0.01
    // Som munstycke() i blas.ts, men från där handen råkar vara
    const s = sin(sv), c = cos(sv), g = lx * s + lz * c, over = lin(0.13, 0.36, sp) + 0.3 * max(this.patak, klamp(g / 0.7)), h = _a.y - over + lx * _a.x + lz * _a.z, a = 1 + g * g, r = (-h * g + sqrt(max(0.0004, h * h * g * g - a * (h * h - L * L)))) / a, x = _a.x + s * r, z = _a.z + c * r
    laggSkyffel(P, _a.x, _a.y, _a.z, x, over - lx * x - lz * z, z)
    _d.set(-0.55, -0.25, -0.9).toArray(P, I.arm + ARM + 7)
    this.taHandtag(P); P[I.hall] = 1
  }
  /** Bägge händerna behövs till annat: röret hänger från slangen längs höger sida, bakom armen. */
  private hangRor(P: Pose) {
    const B = this.s.bal, gung = 0.05 * sin(this.klatt * 9) + 0.03 * brus(this.tid * 0.8, 9)
    _a.set(-0.315, 1.17, -0.18).sub(BROST).applyQuaternion(B.qBrost).add(B.pBrost).toArray(P, I.skyffel)
    _q.setFromAxisAngle(_X, 1.98 + gung).toArray(P, I.skyffel + 3); P[I.skyffelS] = 1
  }
  /** På väg mellan två hållningar kan röret svepa genom taket: lyft mynningen så att den går strax ovanför. sida = hur mycket den svänger utåt åt höger. */
  private overYtan(P: Pose, sida: number, yta: boolean) {
    const [lx, lz] = this.fall, L = ROR.langd / this.skala, n = sqrt(1 + lx * lx + lz * lz)
    _a.fromArray(P, I.skyffel); skaftaxel(P, 0, 0, 1, _d); _b.copy(_d); _b.x -= 0.9 * sida; _b.normalize(); _c.set(lx / n, 1 / n, lz / n)
    const u = _b.dot(_c), h = _a.dot(_c), vill = klamp((0.1 - h) / L, -1, 0.9) // så brant ner mot taket får det peka från den här höjden
    if (u >= vill && !sida) return
    if (yta && u < vill) _b.addScaledVector(_c, -u).normalize().multiplyScalar(sqrt(1 - vill * vill)).addScaledVector(_c, vill)
    _q.setFromUnitVectors(_d, _b).multiply(_e2.fromArray(P, I.skyffel + 3)).toArray(P, I.skyffel + 3)
  }
  /**
   * Mellan två hållningar, och när han vänder tvärt, kommer högerbenet i vägen för röret: då viker det undan utåt, runt handen. Räknas från benet som det nyss ställdes.
   * När han blåser ligger röret redan rätt, och där regin säger. true = röret flyttades.
   */
  private undanBenet(P: Pose, dt: number) {
    const kvar = P[I.hall] !== 1 || this.hall === 'klattra' ? 0 : this.hall === 'blas' ? 1 - mjuk(0.6, 1, this.over) : 1, led = (i: number, ut: Vector3) => ut.setFromMatrixPosition(this.s.skelett.bones[i + BENSTEG].matrixWorld)
    let v = 0, vid = 0
    if (kvar) {
      led(B.lar, _a); led(B.smal, _b); led(B.fot, _c); _q.fromArray(P, I.skyffel + 3)
      for (const s of BENPROV) for (const [p, q, r] of [[_a, _b, 0.135], [_b, _c, 0.12]] as const) {
        _d.set(0, s < 0.86 ? -0.09 : -0.03, s).applyQuaternion(_q); for (let i = 0; i < 3; i++) _d.setComponent(i, _d.getComponent(i) + P[I.skyffel + i])
        _e.subVectors(q, p); _f.subVectors(_d, p).addScaledVector(_e, -klamp(_f.dot(_e) / _e.lengthSq())) // från benet till röret
        const h = r * r - _f.y * _f.y - _f.z * _f.z
        // Så långt åt höger ska det: upptill flyttas handen, längre ner räcker det att röret vrids
        if (h > 0) { const d = _f.x + sqrt(h); if (s < 0.3) vid = max(vid, min(d, 0.07)); v = max(v, (d - vid) / s) }
      }
    }
    const u = this.undan
    u[0] = max(min(v, u[0] + 6 * dt), u[0] * exp(-7 * dt)); u[1] = max(min(vid, u[1] + 0.6 * dt), u[1] * exp(-7 * dt))
    if (u[0] * kvar < 1e-3 && u[1] * kvar < 1e-3) return false
    P[I.skyffel] -= u[1] * kvar
    skaftaxel(P, 0, 0, 1, _d); _e.copy(_d); _e.x -= min(u[0], 0.9) * kvar; _e.normalize()
    _q.setFromUnitVectors(_d, _e).multiply(_e2.fromArray(P, I.skyffel + 3)).toArray(P, I.skyffel + 3)
    this.taHandtag(P)
    return true
  }
  /** Så mycket viker det undan just nu: vridet, och handen åt sidan. */
  private undan = [0, 0]
  /** Enheten gungar i stegen, och skakar så länge gasen är på. */
  private skaka(h: Hallning) {
    const k = this.s.skak, t = this.tid, v = klamp(abs(this.fart) / 1.3) * +(h !== 'klattra'), b = this.h.blast, u = cos(this.fotter.fas * 2 * TAU - 0.9 * TAU)
    k[0] = 0.0011 * b * sin(t * 211); k[1] = (0.004 + 0.006 * this.sprang) * v * u + 0.0009 * b * sin(t * 173); k[2] = -0.003 * v * abs(u)
    k[3] = 0.012 * v * u + 0.003 * b * sin(t * 97); k[4] = 0.014 * v * sin(this.fotter.fas * TAU) + 0.004 * b * sin(t * 131)
  }

  /** Går med skyffeln i handen, eller står och lutar sig på den. */
  private barSkyffel(P: Pose, h: Hallning, gar: number, a1: number) {
    const Q = this.arm2
    if (h === 'vinka') { // skyffeln står bredvid i vänster hand
      laggSkyffel(P, 0.33, 1.16, 0.2, 0.37, 0.0, 0.42)
      paSkaft(P, 0.13, _a); skaftaxel(P, 0, 0, -1, _b); _c.set(-0.35, 0.1, 1); _d.set(0.8, -0.8, -0.3)
      grepp(P, 0, _a, _b, _c, _d, 0.0155)
      return
    }
    // Lutad: bladet i marken snett fram, bägge händerna på handtaget
    laggSkyffel(Q, -0.17, 1.13, 0.27, -0.3, 0.04, 0.72)
    skaftaxel(Q, 1, 0, 0, _b); _a.fromArray(Q, I.skyffel); _c.set(0.25, -0.35, 1); _d.set(-0.7, -0.8, -0.3)
    grepp(Q, 1, _a, _b, _c, _d, 0.0145)
    paSkaft(Q, 0.15, _a); skaftaxel(Q, 0, 0, -1, _b); _c.set(-1, 0.1, 0.35); _d.set(0.5, -1, -0.1)
    grepp(Q, 0, _a, _b, _c, _d, 0.0155)
    if (gar > 0) {
      // Buren: högra handen mitt på skaftet, bladet framåt utmed benet
      const g = this.arm3
      g.set(P)
      _a.fromArray(P, I.arm + ARM); _q.fromArray(P, I.arm + ARM + 3)
      const hx = min(_a.x, -0.27) - 0.03, hy = _a.y - 0.085, hz = _a.z + 0.02, lut = -0.2 + a1 * 0.22
      laggSkyffel(g, hx - 0.01, hy - lut * 0.62, hz - 0.6, hx - 0.03, hy + lut * 0.62, hz + 0.6, PI / 2)
      paSkaft(g, 0.6, _a); skaftaxel(g, 0, 0, 1, _b); _c.set(0.05, -1, 0.1); _d.set(-0.25, -0.1, -1)
      grepp(g, 1, _a, _b, _c, _d, 0.0155)
      const m = mjuk(0, 1, gar)
      blanda(P, Q, g, m, I.arm, I.fot); blanda(P, Q, g, m, I.skyffel, I.skyffelS)
    } else { blanda(P, Q, Q, 0, I.arm, I.fot); blanda(P, Q, Q, 0, I.skyffel, I.skyffelS) }
    P[I.skyffelS] = 1
  }
  private arm3 = nyPose()

  private vinka(P: Pose, i = 1) {
    const B = this.s.bal, t = this.halltid, a = sin(t * TAU * 1.75), ut = 0.95 + 0.05 * sin(t * 1.3), s = i ? 1 : -1
    friArm(P, B, i, 0.62, ut, 1.75, 0.2, 0.06)
    // Underarmen svänger från sida till sida, handen släpar efter
    const o = I.arm + i * ARM
    _a.copy(B.axel[i]).add(_b.set(-0.2 * s, 0.03, 0.13)) //  armbågen
    _c.set((-0.10 + 0.4 * a) * s, 1, 0.12).normalize()
    _d.copy(_a).addScaledVector(_c, 0.255)
    _d.toArray(P, o); _b.set(-0.6 * s, -0.75, 0.1).toArray(P, o + 7)
    // Handflatan framåt, fingrarna uppåt med lite eftersläng
    const e = sin(t * TAU * 1.75 - 0.7) * 0.32
    handmot(_c.set((-0.05 + e) * s, 1, 0.05), _e.set(0, 0, 1), i, _q); _q.toArray(P, o + 3); P[o + 10] = 0.05; P[o + 11] = 0
  }

  /** Ett tag = 2,3 s vid takt 1: ner, lyft och kast, som en människa orkar. Han på 7 har takt 2. */
  private skotta(dt: number, P: Pose, takt: number) {
    const f = this.tag, n = f + (dt * takt) / 2.3
    this.tag = rest(n)
    const k = TAG.las(this.tag, _t)
    for (let i = 0; i < 9; i++) P[i] += k[i]
    laggSkyffel(P, k[9], k[10], k[11], k[12], k[13], k[14], k[15])
    P[I.last] = this.sno * klamp(mjuk(0.02, 0.16, this.tag) * (this.tag < 0.6 ? 1 : mjuk(0.66, 0.6, this.tag)))
    if (f < 0.67 && n > 0.585) this.h.kast = klamp(takt, 0.6, 1.5)
  }
  private skottatak(dt: number, P: Pose, r: Readonly<Rorelse>) {
    const takt = r.takt ?? 1, lut = Math.tan(r.tak?.lutning ?? 0.45)
    this.tag = rest(this.tag + (dt * takt) / 2.9)
    const k = TAKTAG.las(this.tag, _t), gz = k[10], gy = 0.05 - 0.483 * k[9] + sqrt(max(0.1, 1.44 - (k[9] - gz) * (k[9] - gz)))
    // Handtaget är där armarna vill ha det. Bladet ligger mot taket 1,2 m bort, vilken lutning taket än har.
    const c = 0.05 - gy, A = 1 + lut * lut, H = gz + lut * c, bz = (H + sqrt(max(0, H * H - A * (gz * gz + c * c - 1.44)))) / A, by = 0.05 - lut * bz
    for (let i = 0; i < 9; i++) P[i] += k[i]
    laggSkyffel(P, -0.13, gy, gz, 0.03, by, bz, 0)
    P[I.last] = this.sno * (0.25 + 0.6 * mjuk(0.02, 0.35, this.tag) * mjuk(0.62, 0.5, this.tag))
    if (this.tag > 0.1 && this.tag < 0.52) this.h.skjut = klamp(takt, 0.6, 1.5)
  }
  /** Punkten på skaftet s meter från handtaget, eller den närmaste som vänsterarmen når: handen glider längs skaftet i kastet. */
  private narmast(P: Pose, s: number) {
    const R = 0.585, S = this.s.bal.axel[0]
    paSkaft(P, 0, _a); skaftaxel(P, 0, 0, 1, _b)
    const m = _b.dot(_c.subVectors(S, _a)), d = max(0, R * R - (_c.lengthSq() - m * m)), l = sqrt(d)
    paSkaft(P, klamp(s, max(0.2, m - l), max(0.2, m + l)), _a)
  }
  private hallSkyffel(P: Pose, nere: number) {
    _a.fromArray(P, I.skyffel); skaftaxel(P, 1, 0, 0, _b); skaftaxel(P, 0, -0.45, 1, _c); _d.set(-0.75, -0.35, -0.75)
    grepp(P, 1, _a, _b, _c, _d, 0.0145)
    // Den nedre handen håller underifrån, tummen mot bladet
    this.narmast(P, nere); skaftaxel(P, 0, 0, 1, _b); skaftaxel(P, -0.28, 0.04, 0, _c); _c.add(_a).sub(this.s.bal.axel[0]); _d.set(0.55, -1, -0.35)
    grepp(P, 0, _a, _b, _c, _d, 0.0155)
  }

  // Kaffe: 11 sekunder med håll, blås, klunk och skratt
  private f = { upp: 0, blas: 0, klunk: 0, skratt: 0, bada: 1, tid: 0 }
  private fika(P: Pose) {
    const f = this.f, t = (f.tid = (this.halltid + 1.2) % 11), in2 = (a: number, b: number, c: number, d: number) => mjuk(a, b, t) * mjuk(d, c, t)
    f.upp = in2(2.6, 3.4, 6.9, 7.7); f.klunk = in2(5.2, 5.8, 6.6, 7.1); f.blas = in2(3.4, 3.7, 4.7, 5.1); f.skratt = in2(7.9, 8.3, 9.1, 9.9); f.bada = 1 - in2(5.0, 5.6, 9.8, 10.7)
    const sk = f.skratt * sin(this.tid * TAU * 4.6)
    P[6] += 0.05 * f.blas - 0.10 * f.skratt - 0.03 * f.klunk + 0.018 * sk; P[I.axlar] += 0.012 * f.skratt + 0.008 * sk; P[I.axlar + 1] += 0.012 * f.skratt + 0.008 * sk + 0.012 * f.klunk
    P[9] += 0.13 * f.blas - 0.17 * f.klunk - 0.2 * f.skratt + 0.02 * sk; P[11] += 0.06 * f.skratt
    const lugn = 1 - max(f.upp, f.skratt * 0.4)
    P[10] -= this.blick[0] * 0.82 * (1 - lugn); P[7] -= this.blick[0] * 0.18 * (1 - lugn)
  }
  private fikaArmar(P: Pose) {
    const f = this.f, B = this.s.bal, Q = this.arm2
    // Muggens plats: framför bröstet, och vid läpparna när han dricker
    _e.set(-0.055, 0.02 + 0.006 * sin(this.anda * TAU), 0.31).applyQuaternion(B.qBrost).add(B.pBrost)
    const tipp = -0.16 * f.blas - f.klunk * (0.62 + 0.25 * mjuk(5.8, 6.6, f.tid)), c = cos(tipp), s = sin(tipp)
    B.pahuvud(0, 1.5945, 0.1, _a); _a.x -= 0.004
    _a.y += -0.0575 * c - 0.037 * s - 0.02; _a.z += -0.0575 * s + 0.037 * c - 0.008 // kanten ligger mot läpparna
    _b.copy(_a).add(_c.set(-0.01, -0.055, 0.075)) // när han blåser hålls den strax framför
    _b.lerp(_a, f.klunk); _e.lerp(_b, f.upp)
    laggMugg(P, _e, tipp)
    vrid(tipp, 0, 0, _q)
    _b.set(0, 1, 0).applyQuaternion(_q); _c.set(0.42, 0.12, 0.9); _d.set(-0.75, -0.9, 0.05)
    grepp(P, 1, _e, _b, _c, _d, 0.034)
    if (f.bada > 0) { _c.set(-0.42, 0.1, 0.9); _d.set(0.75, -0.9, 0.05); _a.copy(_e).addScaledVector(_b, -0.012); grepp(Q, 0, _a, _b, _c, _d, 0.036); blanda(P, P, Q, mjuk(0, 1, f.bada), I.arm, I.arm + ARM) }
  }

  /** På väg med kaffet i ena handen och cigarren i den andra. */
  private barKaffe(P: Pose, gar: number) {
    const B = this.s.bal, o = I.arm + ARM
    this.kopp(this.koppfram(_e, 0.004 * gar * cos(this.fotter.fas * 2 * TAU)), 0, 1, P)
    friArm(this.arm2, B, 1, 0.1, 0.2, 0.75, 0.3, 0.2); blanda(P, P, this.arm2, 0.55, o, o + ARM)
    P[o + 10] = 0.2; P[o + 11] = 0.15
    cigarrIHanden(P, B, 1)
  }
  /** Koppen framför bröstet, lite åt vänster. */
  private koppfram(ut: Vector3, gung = 0) { const B = this.s.bal; return ut.set(0.115, -0.045 + 0.005 * sin(this.anda * TAU) + gung, 0.3).applyQuaternion(B.qBrost).add(B.pBrost) }
  /** Koppen i punkten p och vänsterhanden om den. nara = 1 framför kroppen, 0 ute åt sidan på bordet. */
  private kopp(p: Vector3, tipp: number, nara: number, P: Pose) {
    laggMugg(P, p, tipp); vrid(tipp, 0, 0, _q)
    _b.set(0, 1, 0).applyQuaternion(_q); _c.set(lin(0.55, -0.42, nara), lin(-0.05, 0.12, nara), 0.85); _d.set(0.75, -0.9, lin(-0.25, 0.05, nara))
    grepp(P, 0, p, _b, _c, _d, 0.034)
  }
  /** Sätter sig, sitter och reser sig med kaffe och cigarr. Stolen är låg och ryggen lutar: han sitter en bit bakåtlutad med underarmarna på armstöden. */
  private njuter(dt: number, r: Readonly<Rorelse>) {
    const P = this.ny, Q = this.arm2, B = this.s.bal, N = this.njutning, m = 1 / this.skala, s = klamp(r.stol?.nere ?? 1), t = this.tid, and = sin(this.anda * TAU), mitt = sin(s * PI), ner = mjuk(0.06, 1, s), S = STAHEM
    N.stega(dt, s, !!r.stol?.upp)
    this.h.bloss = N.ut; this.h.glod = 1 + N.drar
    // Fötterna står kvar där de stod framför stolen. När han har kommit till rätta skjuter han fram den ena
    for (let i = 0; i < 2; i++) { const o = I.fot + i * FOT, j = i * 3, fram = i * N.lugn; P[o] = S[j] + (i ? -0.02 : 0.02) * fram; P[o + 1] = 0.03 * sin(PI * fram); P[o + 2] = S[j + 1] + STEGET * m * s + 0.13 * fram; P[o + 3] = S[j + 2]; P[o + 4] = 0; P[o + 5] = lin(0.06, 0.13, s) }
    P[2] = lin(0, -0.075, ner); P[3] = lin(0, -0.2, ner) + 0.34 * mitt; P[6] = lin(0, -0.03, ner) + 0.4 * mitt + 0.014 * and - 0.03 * N.njuter + 0.02 * N.drar
    P[1] = min(lin(min(nahojd(P, 0), nahojd(P, 1)) - 0.01, SITS * m + 0.09 - LED.back[1], ner), min(nahojd(P, 0), nahojd(P, 1)))
    P[4] = 0.03 * brus(t * 0.13, 7) * N.lugn; P[8] = 0.03 * brus(t * 0.17, 9) * N.lugn; P[I.axlar] = P[I.axlar + 1] = 0.004 * and + 0.01 * N.drar - 0.006 * N.njuter
    this.huvud(P, 1 - 0.75 * max(N.upp, N.lyft))
    P[9] += 0.05 * N.upp - 0.17 * N.njuter - 0.12 * N.klunk
    P[10] = lin(P[10], 0.62, N.njuter) // röken ut åt sidan, så att den inte skymmer ansiktet från gatan
    this.liv[0] = max(this.liv[0], 0.4 * N.njuter + 0.25 * N.drar)
    B.stall(P)

    // Högerhanden: hänger när han står, vilar på armstödet när han sitter, och för cigarren till munnen
    const a = I.arm + ARM, vila = mjuk(0.35, 1, s)
    friArm(P, B, 1, 0.05, 0.2, 0.52, 0.3, 0.2)
    if (vila > 0) { this.armstod(Q, 1, m); blanda(P, P, Q, vila, a, a + ARM) }
    P[a + 10] = 0.2; P[a + 11] = 0.15
    if (N.upp > 0) {
      _b.set(-0.34, -0.1, 0.94).normalize().applyQuaternion(B.qHuvud); B.pahuvud(0, 1.5945, 0.093, _a).addScaledVector(_b, CIGARR.mun)
      cigarrTill(Q, 1, _a, _b, _c.set(0.5, 0.8, 0.2).applyQuaternion(B.qHuvud), _d.set(-0.75, -0.8, 0.05), 0.2)
      blanda(P, P, Q, N.upp, a, a + ARM)
    }
    cigarrIHanden(P, B, 1)

    // Koppen: framför bröstet, på bordet eller vid munnen. Handen följer den, eller vilar
    const k = r.stol?.kopp ?? [0.6, 0.72, 0.11], tipp = -N.klunk * 0.72, c = cos(tipp), z = sin(tipp)
    _e.set(k[0] * m, k[1] * m + MUGG.hojd / 2, k[2] * m).lerp(this.koppfram(_f), N.bar); _e.y += 0.07 * sin(PI * N.bar)
    B.pahuvud(0, 1.5945, 0.1, _a); _a.y += -0.0575 * c - 0.037 * z - 0.02; _a.z += -0.0575 * z + 0.037 * c - 0.008
    _e.lerp(_a, N.lyft)
    this.kopp(_a.copy(_e), tipp, max(N.bar, N.lyft), P)
    if (N.hand < 1) { this.armstod(Q, 0, m); blanda(P, Q, P, N.hand, I.arm, I.arm + ARM) }
  }
  /** Underarmen på stolens armstöd, med handen över framkanten. */
  private armstod(P: Pose, i: number, m: number) {
    const k = i ? -1 : 1
    _a.set(0.288 * k * m, 0.683 * m, 0.19 * m); _d.set(0.5 * k, -1, -0.2)
    if (i) handmot(_c.set(0, -0.28, 0.96), _b.set(0.5, -0.85, 0.1), 1, _q); else handmot(_c.set(-0.08, -0.5, 0.86), _b.set(-0.25, -0.95, 0), 0, _q) // glöden uppåt och utåt
    skrivArm(P, i, _a, _q, _d, 0.28, 0.25)
  }

  private cykla(dt: number, r: Readonly<Rorelse>) {
    const P = this.ny, B = this.s.bal
    // Vevens fas följer fordonet om det säger den, annars farten: utväxling 2,2 på 26 tum
    this.vevfas = this.vev ?? this.vevfas + (r.fart * dt) / (0.33 * 2.2)
    const a = this.vevfas, m = 1 / this.skala, luta = 0.27 + 0.03 * sin(a * 2), g = cos(a)
    P[0] = 0.012 * g; P[1] = 0.95 * m + 0.068 - 0.97; P[2] = 0.02; P[3] = luta * 0.6; P[5] = 0.03 * g; P[4] = 0.03 * sin(a)
    P[6] = luta; P[8] = -0.035 * g - klamp(this.svang * 0.12, -0.15, 0.15); P[7] = -P[4]
    for (let i = 0; i < 2; i++) {
      const o = I.fot + i * FOT, w = a + i * PI
      P[o] = i ? -0.125 : 0.125; P[o + 1] = (0.312 + 0.17 * cos(w)) * m; P[o + 2] = (0.18 + 0.17 * sin(w)) * m - 0.127; P[o + 3] = i ? -0.06 : 0.06; P[o + 4] = 0.3 + 0.24 * sin(w - 2.4); P[o + 5] = 0.02; P[o + 6] = -0.04 // trampan sitter under trampdynan
    }
    this.huvud(P); B.stall(P)
    const st = klamp(this.ratt ?? this.svang * 0.5, -0.6, 0.6), c = cos(st), s = sin(st)
    for (let i = 0; i < 2; i++) { // styrets handtag vrids runt styrstammen
      const k = i ? -1 : 1, x = 0.28 * k, z = -0.1
      _a.set(x * c + z * s, 1.1, 0.65 - x * s + z * c).multiplyScalar(m); _b.set(-0.92 * k, 0.05, 0.3); _b.set(_b.x * c + _b.z * s, _b.y, -_b.x * s + _b.z * c); _c.set(0.1 * k, -0.35, 1); _d.set(0.9 * k, -0.8, -0.2)
      grepp(P, i, _a, _b, _c, _d, 0.016)
    }
  }

  /** Sitter: i en hytt med händerna på ratten, eller på en bänk med händerna på knäna. Sitsen är 0,45 m över origo. */
  private sitter(h: Hallning, r: Readonly<Rorelse>) {
    const P = this.ny, B = this.s.bal, kor = h === 'kora', t = this.tid, and = sin(this.anda * TAU), skak = kor ? klamp(abs(this.fart) * 0.2) : 0, m = 1 / this.skala
    P[1] = 0.45 * m + 0.09 - 0.97 + 0.004 * skak * sin(t * 31); P[2] = -0.02; P[3] = kor ? -0.2 : -0.06; P[6] = (kor ? 0.12 : 0.16) + 0.015 * and; P[8] = -klamp(this.svang * 0.18, -0.16, 0.16) + 0.01 * skak * sin(t * 17)
    for (let i = 0; i < 2; i++) { const o = I.fot + i * FOT, k = i ? -1 : 1; P[o] = 0.13 * k; P[o + 1] = 0.0; P[o + 2] = kor ? 0.56 : 0.4; P[o + 3] = 0.15 * k; P[o + 4] = kor ? -0.22 : 0; P[o + 5] = 0.12 }
    this.huvud(P); B.stall(P)
    if (!kor) { for (let i = 0; i < 2; i++) friArm(P, B, i, 0.62, 0.12, 0.72, 0.35, 0.25); return }
    const v = klamp(this.ratt ?? (this.svang / max(1.5, abs(r.fart))) * 9, -2, 2), lut = 0.55
    for (let i = 0; i < 2; i++) {
      const w = (i ? -1 : 1) * 1.15 + klamp(v, -0.7, 0.7), x = sin(w), y = cos(w)
      _a.set(0.18 * x, 0.83 + 0.18 * y * cos(lut), 0.4 + 0.18 * y * sin(lut)).multiplyScalar(m) // ratten lutar bort från föraren upptill
      const k = i ? 1 : -1
      _b.set(k * y, -k * x * cos(lut), -k * x * sin(lut)); _c.set(-0.15 * x, 0.25, 1); _d.set(i ? -0.8 : 0.8, -1, -0.1)
      grepp(P, i, _a, _b, _c, _d, 0.016)
    }
  }

  /** Stegen lutar framåt, och fot och hand står still på var sin pinne medan kroppen går uppåt. fart = meter längs stegen. */
  private klattra(dt: number, r: Readonly<Rorelse>) {
    const P = this.ny, B = this.s.bal, lut = r.tak?.lutning ?? 0.26, c = cos(lut), s = sin(lut), S = STEGE.steg / this.skala
    this.klatt += (r.fart * dt) / this.skala
    const fas = this.klatt / (2 * S)
    P[1] = -0.05 + 0.012 * cos(fas * 2 * TAU); P[2] = -0.13; P[3] = lut * 0.7; P[0] = 0.025 * cos(fas * TAU - 1.2); P[5] = 0.06 * cos(fas * TAU - 1.2); P[6] = 0.06; P[4] = 0.05 * sin(fas * TAU)
    for (let i = 0; i < 2; i++) {
      const o = I.fot + i * FOT, l = pinne(fas + i * 0.5, S, S, _a), y = l.y * c, z = 0.12 + l.y * s
      P[o] = 0.1 * (i ? -1 : 1); P[o + 1] = y + 0.012 + 0.05 * l.z; P[o + 2] = z - 0.13 - 0.1 * l.z; P[o + 3] = 0; P[o + 4] = 0.12 + 0.2 * l.z; P[o + 5] = 0.25; P[o + 6] = -0.1
    }
    this.blick[1] = mot(this.blick[1], 0.3, 2, dt)
    this.huvud(P, 0.6); B.stall(P)
    for (let i = 0; i < 2; i++) {
      const l = pinne(fas + i * 0.5 + 0.52, 6 * S, S, _e), k = i ? -1 : 1, y = l.y * c, z = 0.12 + l.y * s - 0.09 * l.z
      _a.set(0.15 * k, y + 0.03 * l.z, z); _b.set(-k, 0, 0); _c.set(0, 0.55, 1); _d.set(0.55 * k, -1, -0.35)
      const g = l.z
      grepp(P, i, _a, _b, _c, _d, 0.0145); P[I.arm + i * ARM + 10] *= 1 - 0.75 * g
    }
    if (this.skyffel) { laggSkyffel(P, 0.29, 1.5, -0.24, -0.3, 0.5, -0.35, 0.1); P[I.skyffelS] = 1 } // på ryggen
  }

  /** Andningen: snabbare när man arbetar. Utandningen syns i kylan. */
  private andas(dt: number, h: Hallning) {
    const jobb = h === 'skotta' || h === 'skottatak' ? 1 : h === 'blas' ? 0.6 : klamp(abs(this.fart) * 0.3), f = 1 / lin(3.7, 1.9, jobb), n = rest(this.anda + dt * f), blas = h === 'fika' ? this.f.blas : 0
    this.anda = n
    this.h.ande = h === 'fika' && this.f.klunk > 0.1 ? 0 : max(blas * 0.55, n > 0.42 && n < 0.72 ? sin(((n - 0.42) / 0.3) * PI) : 0)
  }
}

/** Hand med fingrarna åt d och handflatan åt n. */
export function handmot(d: Vector3, n: Vector3, i: number, ut: Quaternion) {
  d.normalize(); n.addScaledVector(d, -n.dot(d)).normalize()
  // handflatan = d × f för vänster, f × d för höger
  return handram(d, i ? _f.crossVectors(d, n) : _f.crossVectors(n, d), i, ut)
}
const _hem = [0, 0, 0, 0, 0, 0], _hem2 = [0, 0, 0, 0, 0, 0]
const lerpHem = (a: number[], b: number[], t: number) => { for (let i = 0; i < 6; i++) _hem[i] = lin(a[i], b[i], t); return _hem }
const lerpHem2 = (a: number[], b: number[], t: number) => { for (let i = 0; i < 6; i++) _hem2[i] = lin(a[i], b[i], t); return _hem2 }
