/**
 * Hur krigarna rör sig. Gången, springstegen och andningen är gatans (varld/liv/manniska/rorelse.ts). Här läggs krigets rörelser ovanpå:
 * sikta, dra armen bakåt, kasta, huka, krama bollar, laga muren, bli träffad, frysa, jubla och hänga med huvudet.
 * Allt räknas i figurens egna mått: +z framåt, +x åt vänster, vänster arm är 0. Höfterna vänder sig dit man går och bröstet dit man siktar.
 */
import { Quaternion, Vector3 } from 'three/webgpu'
import { abs, brus, cos, exp, klamp, kurva, lin, max, min, mjuk, PI, pow, sin, TAU, type P3 } from '../../../varld/liv/manniska/form'
import { LED } from '../../../varld/liv/manniska/kropp'
import { ARM, blanda, FOT, handram, I, iHanden, nahojd, nyPose, type Bal, type Pose } from '../../../varld/liv/manniska/pose'
import { Rorelser, type Tillagg } from '../../../varld/liv/manniska/rorelse'
import type { Match, Spelare } from '../typer'

const mot = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - exp(-k * dt))
export const vinkel = (a: number) => { const b = (a + PI) % TAU; return (b < 0 ? b + TAU : b) - PI }

// Armarnas hållningar -------------------------------------------------------------------------------------------

/** En hand: platsen, dit fingrarna pekar, dit tummen pekar, armbågens håll, fingrarnas och tummens grepp. */
interface Hand { p: P3; q: Quaternion; pol: P3; grepp: number; tumme: number }
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _q = new Quaternion(), _q2 = new Quaternion(), _q3 = new Quaternion(), _Y = new Vector3(0, 1, 0), _X = new Vector3(1, 0, 0), BROST = new Vector3(...LED.brost)
function hand(i: number, p: P3, d: P3, f: P3, pol: P3, grepp: number, tumme = 0.5): Hand {
  _a.set(...d).normalize(); _b.set(...f); _b.addScaledVector(_a, -_b.dot(_a)).normalize()
  return { p, q: handram(_a, _b, i, new Quaternion()), pol, grepp, tumme }
}
const H = {
  // Kastet: höger hand bakom huvudet, över det, fram genom släppet och ner förbi vänster höft. Vänster pekar mot målet och dras sedan in.
  spannH: hand(1, [-0.43, 1.66, -0.33], [-0.25, 0.75, -0.6], [0.9, 0.2, 0], [-0.7, -0.3, -0.6], 0.5, 0.7), spannV: hand(0, [0.13, 1.5, 0.5], [-0.1, 0.25, 1], [-0.3, 1, 0], [0.8, -0.6, 0], 0.2),
  overH: hand(1, [-0.33, 1.84, 0.12], [-0.05, 0.9, 0.35], [0.9, 0.1, -0.1], [-0.9, -0.1, -0.3], 0.3), slappH: hand(1, [-0.1, 1.42, 0.58], [0.15, -0.2, 1], [0.8, 0.3, 0], [-0.8, -0.5, 0], 0.15), nerH: hand(1, [0.1, 1.02, 0.42], [0.4, -0.75, 0.5], [0.75, 0.4, 0.2], [-0.9, -0.3, 0.2], 0.3),
  slappV: hand(0, [0.36, 1.02, -0.16], [0.1, -0.9, -0.2], [0, 0, 1], [0.5, 0, -1], 0.4),
  // Redo: bollen vid bröstet
  redoH: hand(1, [-0.27, 1.13, 0.25], [0.05, 0.8, 0.55], [0.9, 0, 0.1], [-0.3, -1, -0.25], 0.55, 0.7), redoV: hand(0, [0.25, 1.04, 0.26], [-0.35, 0.1, 1], [-0.4, 1, 0], [0.35, -1, -0.3], 0.4),
  // Hukande: underarmen över knät, bollen framför magen
  hukV: hand(0, [0.19, 0.53, 0.45], [-0.6, -0.35, 0.7], [0, 1, 0.3], [1, -0.1, -0.2], 0.4), hukH: hand(1, [-0.24, 0.66, 0.43], [0.25, 0.55, 0.8], [0.9, -0.1, -0.2], [-0.6, -1, -0.2], 0.55, 0.7),
  // Frusen: armarna om sig själv, den ena över den andra
  frysV: hand(0, [-0.13, 1.225, 0.215], [-1, 0.12, -0.25], [0.1, 1, 0.1], [0.8, -0.8, 0.45], 0.25), frysH: hand(1, [0.13, 1.1, 0.225], [1, 0.1, -0.25], [-0.1, 1, 0.1], [-0.8, -0.8, 0.45], 0.25),
  traffV: hand(0, [0.36, 1.42, 0.3], [0.3, 0.85, 0.4], [-0.6, 0, -0.3], [0.9, -0.4, 0], 0.05), traffH: hand(1, [-0.44, 1.3, 0.22], [-0.5, 0.7, 0.4], [0.6, 0.2, 0], [-0.7, -0.8, -0.2], 0.1),
  jubelV: hand(0, [0.33, 1.87, 0.08], [0.25, 1, 0.1], [-0.3, 0, 1], [0.8, 0, -0.4], 0.12, 0.05), jubelH: hand(1, [-0.33, 1.87, 0.08], [-0.25, 1, 0.1], [0.3, 0, 1], [-0.8, 0, -0.4], 0.12, 0.05),
  hoftV: hand(0, [0.3, 1.0, 0.02], [-0.55, -0.6, 0.5], [0.3, 0.3, 1], [1, 0, -0.5], 0.3)
} as const
const KAST = [H.spannH, H.overH, H.slappH, H.nerH]
/** Händerna som kramar och klappar: fingrarna framåt och handflatorna mot varandra, eller uppåt med handflatorna framåt. */
const KRAMA = [hand(0, [0, 0, 0], [-0.55, -0.35, 0.75], [0, 1, 0.45], [1, 0.1, -0.3], 0.45), hand(1, [0, 0, 0], [0.55, -0.35, 0.75], [0, 1, 0.45], [-1, 0.1, -0.3], 0.45)], SKOPA = [hand(0, [0, 0, 0], [-0.35, -0.75, 0.55], [0, 0.6, 1], [1, 0.2, -0.3], 0.35), hand(1, [0, 0, 0], [0.35, -0.75, 0.55], [0, 0.6, 1], [-1, 0.2, -0.3], 0.35)], KLAPPA = [hand(0, [0, 0, 0], [0.05, 0.9, 0.4], [-1, 0, 0], [0.9, -0.6, -0.2], 0.15, 0.1), hand(1, [0, 0, 0], [-0.05, 0.9, 0.4], [1, 0, 0], [-0.9, -0.6, -0.2], 0.15, 0.1)]

// Kastets kurvor, sekunder sedan bollen gick
/** Bröstets vridning och lutning framåt, och hur mycket höfterna är med. */
const KASTVRID = kurva(0, -0.82, 0.1, 0.5, 0.24, 0.55, 0.6, 0), KASTLUT = kurva(0, -0.14, 0.1, 0.26, 0.22, 0.34, 0.6, 0), KASTTID = 0.6
/** Hur långt armen har kommit: 0 bakom huvudet, 1 över det, 2 framme, 3 nere. */
const KASTARM = kurva(0, 0, 0.045, 1, 0.11, 2, 0.24, 3)
/** Ny boll i handen så långt efter kastet. */
const NYBOLL = 0.5

/** Flyttar en fot till en ny plats med ett riktigt kliv, så att den inte glider. */
class Kliv {
  readonly nu = [0, 0, 0]; y = 0
  private fran = [0, 0, 0]; private t = 1
  steg(dt: number, x: number, z: number, gir: number, far: boolean, genast: boolean) {
    const n = this.nu, f = this.fran
    if (genast) { this.t = 1; n[0] = mot(n[0], x, 14, dt); n[1] = mot(n[1], z, 14, dt); n[2] = mot(n[2], gir, 14, dt); this.y = mot(this.y, 0, 14, dt); return }
    if (this.t >= 1) { if (!far || abs(x - n[0]) + abs(z - n[1]) + abs(gir - n[2]) * 0.15 < 0.05) { this.y = 0; return } this.t = 0; f[0] = n[0]; f[1] = n[1]; f[2] = n[2] }
    this.t = min(1, this.t + dt / 0.2)
    const e = mjuk(0, 1, this.t)
    n[0] = lin(f[0], x, e); n[1] = lin(f[1], z, e); n[2] = lin(f[2], gir, e)
    this.y = 0.075 * sin(PI * this.t)
  }
  get igang() { return this.t < 1 }
}

export class Krigare implements Tillagg {
  /** Bollen i handen eller mellan händerna, i figurens mått. `r` = 0 ingen. */
  readonly boll = { p: new Vector3(), r: 0, kramas: false }
  /** Hopp av glädje: hela figuren lyfts, meter. */
  hopp = 0
  /** Hur högt det ligger något att kliva på under punkten (x, z), allt i figurens mått. */
  under: ((x: number, z: number) => number) | null = null
  /** Så mycket underlaget lyfter var och en av fötterna och hela figuren, meter. */
  readonly steg = [0, 0]; lyft = 0
  /** Åt vilket håll bröstet är vänt, från kroppens riktning. */
  brost = 0
  /** Höfternas riktning från siktet, radianer åt vänster. */
  hoft = 0
  private back = false; private tid = 0; private gar = 0
  private w = { spann: 0, drag: 0, huk: 0, boll: 0, mur: 0, frys: 0, mugg: 0, redo: 0, jubel: 0, hang: 0, ror: 0 }
  private sikt = 0; private lut = 0; private sist = 9; private slappt = 0; private traff = 9; private traffhall = 0; private kraft = 1; private u = 0; private harboll = false; private fart = 0
  private kliv = [new Kliv(), new Kliv()]; private arm = nyPose(); private bollr = 0
  /** Hur mycket av kastet som är kvar: den som laddar nästa boll direkt avbryter svingen mjukt. */
  private kv = 1
  /** `mossa` = så mycket högre än de andras mössan är, meter: den som har en stor tofs får huka djupare. */
  constructor(private nr: number, private radie: number, private mossa: number) { this.tid = nr * 3.7 }

  /** Nästa bild börjar om, som när en ny match ställs upp. */
  borjaOm() { for (const k of Object.keys(this.w) as (keyof typeof this.w)[]) this.w[k] = 0; this.sist = this.traff = 9; this.hoft = 0; this.hopp = this.lyft = this.steg[0] = this.steg[1] = 0; this.bollr = 0; this.kliv = [new Kliv(), new Kliv()] }

  /** Läser av spelaren. `kropp` = figurens riktning i världen, `fart` och `gang` = hur fort och åt vilket håll från siktet den går. */
  las(m: Match, s: Spelare, kropp: number, fart: number, dt: number) {
    const w = this.w, slut = m.fas === 'slut', spanner = s.spann > 0 && !slut, gor = slut || s.nersnoad ? null : s.gor
    this.fart = fart; this.sikt = vinkel(s.rikt - kropp); this.lut = mot(this.lut, slut ? 0 : s.lut, 20, dt)
    if (spanner) this.slappt = w.spann
    w.spann = mot(w.spann, +spanner, spanner ? 13 : 9, dt); w.drag = mot(w.drag, spanner ? lin(0.45, 1, pow(s.spann, 0.7)) : 0, 16, dt)
    w.huk = mot(w.huk, slut ? 0 : max(s.huk, +!!gor), 20, dt); w.boll = mot(w.boll, +(gor === 'boll'), 11, dt); w.mur = mot(w.mur, +(gor === 'mur'), 11, dt)
    const vid = s.nersnoad && s.varm > 0
    w.mugg = mot(w.mugg, +vid, 6, dt); w.frys = mot(w.frys, +(s.nersnoad && !vid && !slut), 5, dt)
    w.jubel = mot(w.jubel, +(slut && m.vinnare === s.lag), 5, dt); w.hang = mot(w.hang, +(slut && m.vinnare !== null && m.vinnare !== s.lag), 2.5, dt)
    this.sist = m.tid - s.kastade; this.kv = this.sist >= 0 && this.sist < 0.12 ? 1 : mot(this.kv, +!spanner, 13, dt); this.traff = m.tid - s.traffades; this.traffhall = vinkel(s.traffVinkel - kropp); this.kraft = s.nersnoad ? 1.35 : 1
    this.u = s.gorAndel
    this.harboll = s.bollar > 0 && !s.nersnoad && !slut && (spanner || (!gor && this.sist > NYBOLL))
    w.redo = mot(w.redo, +this.harboll, 9, dt)
    // Bollen växer fram i handen, och mellan händerna medan den kramas
    const mal = gor === 'boll' ? mjuk(0.14, 0.9, this.u) : this.harboll ? 1 : 0
    this.bollr = mal === 0 ? 0 : gor === 'boll' ? mal : mot(this.bollr, 1, 16, dt)
    this.boll.r = this.bollr * this.radie; this.boll.kramas = gor === 'boll'
  }
  /** Mjukar höfterna mot dit man går: framåt och snett vänds de ditåt, bakåt går man baklänges. Ger riktningen från siktet. */
  hofter(gang: number, fart: number, dt: number) {
    const a = abs(gang)
    if (fart > 0.3) { if (this.back ? a < 1.75 : a > 2.05) this.back = !this.back } else this.back = false
    const g = this.back ? vinkel(gang + PI) : gang, mest = lin(1.02, 0.55, max(this.w.spann, this.w.huk * 0.6)), mal = klamp(g, -mest, mest) * mjuk(0.2, 1.1, fart)
    this.hoft = mot(this.hoft, mal, 9, dt)
    return this.hoft
  }

  private kast(t: number) { return t < 0 || t > KASTTID ? 0 : this.kv }

  kropp(P: Pose, dt: number) {
    const w = this.w, t = (this.tid += dt), F = I.fot, kt = this.sist, k = this.kast(kt), gar = (this.gar = mot(this.gar, klamp(this.fart / 0.5), 14, dt)), stilla = 1 - gar, huk = w.huk, sp = w.drag * (1 - k)
    // Bröstet mot siktet, och kastets vridning ovanpå. Höfterna tar sin del när man står
    const vrid = -0.82 * sp + k * (KASTVRID(kt) * (kt < 0.1 ? lin(max(0.45, this.slappt), 1, kt / 0.1) : 1)) + w.redo * (1 - max(k, sp)) * -0.12, h = P[4]
    P[4] += vrid * 0.28 * stilla
    P[7] += this.sikt + vrid - (P[4] - h)
    P[6] += sp * -0.14 + k * KASTLUT(kt) - this.lut * 0.42 * (1 - huk * 0.5); P[2] += (sp * -0.05 + k * 0.05 * mjuk(0, 0.12, kt)) * stilla; P[8] += 0.1 * sp - 0.08 * k * mjuk(0.4, 0.15, kt)
    // Baklänges lutar man sig inte framåt, och foten landar på tån
    if (this.back) { const b = gar; P[3] -= 0.07 * b; P[6] -= 0.06 * b; for (const o of [F, F + FOT]) { P[o + 4] *= lin(1, 0.35, b); P[o + 6] *= lin(1, 0.35, b) } }

    // Fötterna när man står: ett steg isär i kastet, ett knä ner när man hukar
    const fram = max(w.spann, k * mjuk(KASTTID, KASTTID - 0.15, kt)) * (1 - huk), K = this.kliv, gaende = this.fart > 0.35, stot = mjuk(0.9, 0.5, this.traff) * +(this.traff >= 0) * (1 - huk) * 0.2
    const vx = 0.02 * fram + 0.03 * huk - sin(this.traffhall) * stot * 0.5, vz = 0.24 * fram + 0.16 * huk, hx = -0.02 * fram - 0.03 * huk - sin(this.traffhall) * stot * 0.5, hz = -0.2 * fram - 0.15 * huk - cos(this.traffhall) * stot
    K[0].steg(dt, gaende ? 0 : vx, gaende ? 0 : vz, 0, !K[1].igang, gaende); K[1].steg(dt, gaende ? 0 : hx, gaende ? 0 : hz, gaende ? 0 : -0.45 * fram, !K[0].igang, gaende)
    for (let i = 0; i < 2; i++) { const o = F + i * FOT, n = K[i].nu; P[o] += n[0]; P[o + 1] += K[i].y; P[o + 2] += n[1]; P[o + 3] += n[2] }
    P[F + FOT + 4] += (0.25 * sp + 0.6 * k * mjuk(0.02, 0.12, kt) * mjuk(0.5, 0.3, kt)) * stilla * (1 - huk) + 0.62 * huk * stilla; P[F + FOT + 6] -= (0.55 * k * mjuk(0.02, 0.12, kt) * mjuk(0.5, 0.3, kt) * (1 - huk) + 0.6 * huk) * stilla
    P[F + 5] += 0.3 * huk; P[F + FOT + 5] += 0.35 * huk
    P[1] -= 0.045 * sp + 0.05 * k * mjuk(0.3, 0.1, kt)

    // Hukande: bäckenet ner till en bestämd höjd, ryggen fram. Alltid lägre än muren, också när man går
    if (huk > 0.001) {
      const ner = max(w.boll, 0), topp = min(nahojd(P, 0), nahojd(P, 1)), mal = lin(lin(-0.535, -0.49, gar), -0.55, ner) - this.mossa * 0.35
      P[1] += huk * (mal - topp); P[2] -= huk * lin(0.1, 0.13, ner) * lin(1, 0.5, gar)
      P[3] += huk * lin(lin(0.3, 0.42, gar), 0.45, ner); P[6] += huk * (lin(lin(0.42, 0.5, gar), 0.62, ner * mjuk(0.55, 0.3, this.u)) + 0.08 * ner + 0.1 * w.mur + this.mossa * 1.6)
      P[5] *= 1 - huk; P[0] *= 1 - 0.7 * huk
    }
    if (w.mur > 0.01) { const a = sin(t * 15); P[7] += 0.07 * a * w.mur; P[6] += (0.05 + 0.03 * abs(a)) * w.mur }

    // Träffad: bollen kommer från ett håll och överkroppen far åt det andra, med en liten studs tillbaka
    if (this.traff >= 0 && this.traff < 1.2) {
      const q = this.traff, e = mjuk(0, 0.05, q) * exp(-6.5 * max(0, q - 0.05)) * cos(7.5 * max(0, q - 0.05)) * this.kraft, c = cos(this.traffhall), s = sin(this.traffhall)
      P[6] -= 0.46 * e * c; P[3] -= 0.12 * e * c; P[8] += 0.36 * e * s; P[5] += 0.1 * e * s; P[7] += 0.34 * e * (s >= 0 ? -1 : 1) * (0.4 + 0.6 * abs(c)); P[2] -= 0.07 * e * c; P[0] -= 0.06 * e * s; P[1] -= 0.05 * abs(e)
    }
    // Frusen: hopkurad, axlarna uppe vid öronen, och hela kroppen skakar
    const fr = w.frys
    if (fr > 0.01) { const d = sin(t * 47) * 0.6 + sin(t * 61 + 1) * 0.4, v = 0.4 + 0.6 * mjuk(-0.3, 0.4, brus(t * 0.9, this.nr)); P[6] += 0.27 * fr; P[3] += 0.05 * fr; P[1] -= 0.05 * fr; P[7] += 0.022 * d * v * fr; P[8] += 0.012 * d * v * fr; P[I.axlar] += 0.034 * fr; P[I.axlar + 1] += 0.034 * fr }
    // Vinsten: hoppar i otakt. Förlusten: allt hänger
    const j = w.jubel, s = t * 2.05 + this.nr * 0.37, f = s - Math.floor(s), luft = f < 0.55 ? sin((f / 0.55) * PI) : 0, mark = f >= 0.55 ? sin(((f - 0.55) / 0.45) * PI) : 0, hoppar = this.nr % 4 === 3 ? 0.25 : 1
    this.hopp = 0.17 * luft * j * hoppar * stilla
    if (j > 0.01) { P[1] -= 0.075 * mark * j * hoppar; P[6] += (0.1 * mark - 0.1) * j; P[7] += 0.1 * sin(t * 3.1 + this.nr) * j; for (const o of [F, F + FOT]) { P[o + 4] += 0.5 * luft * j * hoppar * stilla; P[o + 6] -= 0.3 * luft * j * hoppar * stilla } }
    if (w.hang > 0.01) { P[6] += 0.24 * w.hang; P[3] += 0.04 * w.hang; P[1] -= 0.02 * w.hang; P[I.axlar] -= 0.022 * w.hang; P[I.axlar + 1] -= 0.022 * w.hang }
    this.brost = P[4] + P[7]
    this.klivOver(P, dt)
  }

  /** Foten lyfts över det som ligger under den eller strax framför tån, och sätts ner ovanpå. Kroppen följer efter de båda, och knäna tar resten. */
  private klivOver(P: Pose, dt: number) {
    const h = this.steg, hogt = this.under, F = I.fot
    for (let i = 0; i < 2; i++) {
      const o = F + i * FOT, s = sin(P[o + 3]), c = cos(P[o + 3]), x = P[o], z = P[o + 2], mal = hogt ? max(hogt(x - 0.04 * s, z - 0.04 * c), hogt(x + 0.16 * s, z + 0.16 * c)) : 0
      h[i] = mot(h[i], mal, mal > h[i] ? 38 : 20, dt)
    }
    this.lyft = mot(this.lyft, lin(min(h[0], h[1]), max(h[0], h[1]), 0.35), 13, dt)
    if (this.lyft + h[0] + h[1] < 1e-4) return
    for (let i = 0; i < 2; i++) P[F + i * FOT + 1] += h[i] - this.lyft
  }

  /** Lägger handen mot en hållning. `ram` = vridningen den är given i, `fran` = punkten den är given från och var den är nu. */
  private till(P: Pose, i: number, h: Hand, vikt: number, ram: Quaternion | null, fran: Vector3 | null, nu: Vector3 | null, dx = 0, dy = 0, dz = 0) {
    if (vikt < 0.002) return
    const A = this.arm, o = I.arm + i * ARM
    _a.set(h.p[0] + dx, h.p[1] + dy, h.p[2] + dz); if (fran) _a.sub(fran)
    _b.set(...h.pol); _q2.copy(h.q)
    if (ram) { _a.applyQuaternion(ram); _b.applyQuaternion(ram); _q2.premultiply(ram) }
    if (nu) _a.add(nu)
    _a.toArray(A, o); _q2.toArray(A, o + 3); _b.toArray(A, o + 7); A[o + 10] = h.grepp; A[o + 11] = h.tumme
    blanda(P, P, A, min(1, vikt), o, o + ARM)
  }

  armar(P: Pose, B: Bal) {
    const w = this.w, t = this.tid, kt = this.sist, k = this.kast(kt), huk = w.huk, nosikt = max(w.frys, w.mugg)
    // Huvudet: dit man siktar, rakt upp, vad ryggen än gör
    const ner = lin(-this.lut * 0.75, 0.42, w.boll) + 0.3 * w.frys + 0.52 * w.hang - 0.24 * w.jubel + 0.14 * huk, gir = this.sikt * (1 - w.hang * 0.5) + 0.05 * brus(t * 0.5, this.nr + 2) + 0.35 * w.hang * brus(t * 0.25, this.nr)
    const q = this.traff >= 0 && this.traff < 1 ? mjuk(0, 0.06, this.traff) * exp(-7 * this.traff) * 0.7 : 0
    const muggen = w.mugg
    P[9] = lin(klamp(ner - P[3] - P[6], -1.05, 0.7), P[9], muggen) + q * cos(this.traffhall); P[10] = lin(klamp(gir - P[4] - P[7], -1.2, 1.2), P[10], muggen) + q * 0.5 * sin(this.traffhall); P[11] = lin(-(P[5] + P[8]) * 0.85, P[11], muggen) - q * 0.4 * sin(this.traffhall)
    B.stall(P)
    const C = B.pBrost, sikt = _q.setFromAxisAngle(_Y, this.sikt), fri = 1 - huk
    if (muggen < 0.98) {
      const ladda = (1 - k) * w.drag
      // Bollen redo: lägre vikt när man springer, då pendlar armen med bollen i
      const redo = w.redo * (1 - w.spann) * (1 - k) * fri * (1 - nosikt)
      this.till(P, 1, H.redoH, redo * lin(0.9, 0.55, this.gar * mjuk(1.8, 3, this.fart)), sikt, BROST, C, 0, 0.012 * sin(t * 1.7)); this.till(P, 0, H.redoV, redo * lin(0.62, 0.15, this.gar), sikt, BROST, C)
      if (huk > 0.01) { this.till(P, 0, H.hukV, huk, null, null, null); this.till(P, 1, H.hukH, huk, null, null, null) }
      // Armen bakåt. Siktar man uppåt följer bägge armarna med
      if (w.spann > 0.002) {
        _c.copy(_X).applyQuaternion(sikt); const upp = _q3.setFromAxisAngle(_c, -klamp(this.lut, -0.5, 0.9) * 0.6).multiply(sikt)
        this.till(P, 1, H.overH, w.spann * 0.9, sikt, BROST, C, -0.06, -0.2, -0.1); this.till(P, 1, H.spannH, mjuk(0, 1, ladda), sikt, BROST, C, 0, 0.006 * sin(t * 21) * w.drag); this.till(P, 0, H.spannV, mjuk(0, 1, w.spann), upp, BROST, C)
      }
      if (k) {
        const s = KASTARM(kt), ut = mjuk(KASTTID, 0.27, kt) * k, n = min(2, Math.floor(s))
        this.till(P, 1, KAST[n], ut, sikt, BROST, C); this.till(P, 1, KAST[n + 1], ut * (s - n), sikt, BROST, C)
        this.till(P, 0, H.spannV, k * mjuk(0.12, 0, kt), sikt, BROST, C); this.till(P, 0, H.slappV, k * mjuk(0, 0.14, kt) * mjuk(0.5, 0.25, kt), sikt, BROST, C)
      }
      if (w.boll > 0.01) this.kramar(P)
      if (w.mur > 0.01) for (let i = 0; i < 2; i++) {
        const a = sin(t * 15 + i * PI), y = C.y - 0.14 + 0.12 * sin(t * 1.9 + i)
        this.till(P, i, KLAPPA[i], w.mur, null, null, null, (i ? -1 : 1) * (0.12 + 0.04 * sin(t * 1.3)), y, C.z + 0.37 + 0.07 * a)
      }
      if (w.frys > 0.01) { const d = 0.006 * sin(t * 53); this.till(P, 0, H.frysV, w.frys, B.qBrost, BROST, C, d); this.till(P, 1, H.frysH, w.frys, B.qBrost, BROST, C, -d) }
      if (q > 0.01) { const a = min(1, q * 1.6) * (1 - 0.5 * huk); this.till(P, 0, H.traffV, a, B.qBrost, BROST, C); this.till(P, 1, H.traffH, a * 0.85, B.qBrost, BROST, C) }
      if (w.jubel > 0.01) {
        const s = t * 4.1 * PI + this.nr, nave = this.nr % 4 === 1, pump = 0.09 * sin(s)
        this.till(P, 0, nave ? H.hoftV : H.jubelV, w.jubel, B.qBrost, BROST, C, 0, nave ? 0 : pump * 0.6); this.till(P, 1, H.jubelH, w.jubel, B.qBrost, BROST, C, 0, pump * (nave ? 1.6 : -0.6))
      }
    }
    // Bollen i handen följer med vad armen än gör. Bollen man kramar ligger mellan händerna
    if (this.boll.r > 0 && !this.boll.kramas) { iHanden(P, B, 1, this.radie, _a, _b); this.boll.p.copy(_a) }
  }
  /** Skopar upp snö från marken, lyfter den och trycker ihop den till en boll som växer. */
  private kramar(P: Pose) {
    const u = this.u, w = this.w.boll, upp = mjuk(0.3, 0.5, u), t = this.tid, r = max(0.03, this.boll.r), tryck = 0.012 * sin(t * 19) * upp, y = lin(lin(0.17, 0.1, mjuk(0, 0.2, u)), 0.44, upp), z = lin(0.5, 0.47, upp), bred = lin(lin(0.23, 0.1, mjuk(0.02, 0.28, u)), r + 0.058, upp) + tryck, vick = 0.022 * sin(t * 9.5) * upp
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; this.till(P, i, SKOPA[i], w, null, null, null, s * bred, y + s * vick, z); this.till(P, i, KRAMA[i], w * upp, null, null, null, s * bred, y + s * vick, z - s * vick * 0.5) }
    this.boll.p.set(0, y + lin(-0.045, -0.02, upp), z + lin(0.05, 0.066, upp))
  }
}
/** Gångarten bestäms av farten här, utan att hållningen blandas om varje gång någon börjar springa: det skulle göra armarna sega mitt i ett kast. */
export function gangart(r: Rorelser, springer: boolean) { const h = springer ? 'spring' : 'ga'; if (r['hall'] !== null && r['hall'] !== 'fika') r['hall'] = h; return h as 'spring' | 'ga' }
