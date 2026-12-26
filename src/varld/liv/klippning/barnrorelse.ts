/**
 * Hur barnet på 12 rör sig. Fötterna står kvar i världen där de satts ner, hur kroppen än flyttas och vrids: när klipparen vänds går barnet i en båge runt den.
 * Händerna räknas sist, ur greppet() i matt.ts för just den här bilden, och kroppen sträcker sig dit armarna inte räcker. Så sitter de fast hur klipparen än rör sig.
 */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { slump } from '../../slump'
import type { Hallning, Rorelse } from '../typer'
import { HAKA } from '../manniska/kropp'
import { abs, atan2, cos, exp, floor, hypot, klamp, lin, max, min, mjuk, PI, sin, TAU } from '../manniska/form'
import { ARM, blanda, FOT, handram, I, nyPose, skrivArm, type Pose } from '../manniska/pose'
import { ARML, armbage, barngrepp, Barnskelett, friArm, handledFor, nahojd, TAN } from './barnskelett'
import { greppet, type Klippning } from './matt'

const mot = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - exp(-k * dt)), rest = (x: number) => x - floor(x), runt = (a: number) => a - TAU * Math.round(a / TAU)
/** Styrets tjocklek, halva. */
const STYRE = 0.0155
/** Punkter på huvudet, från hakan, och så nära får mitten av armen komma: kåpan och skärmens hörn. */
const UNDAN = [[0.083, 0.088, -0.012, 0.084], [0.088, 0.153, 0.105, 0.038]] as const
/** Markens lutning under varje fot ligger i två rader som är lediga här: skyffeln finns inte. */
const FOTLUT = [I.skyffelS, I.last] as const

/** Var barnet står, och marken runt omkring. */
export interface Plats { x: number; y: number; z: number; yaw: number; mark(x: number, z: number): number }

/** Fötternas plats i vila: halva bredden, framåt, och hur mycket tårna pekar utåt. */
const HEM: Partial<Record<Hallning, readonly [number, number, number]>> = { sta: [0.066, 0, 0.2], ga: [0.054, 0, 0.1], spring: [0.05, 0, 0.06], klipp: [0.068, -0.075, 0.12], vinka: [0.075, 0, 0.22], jubla: [0.07, 0, 0.16], sitt: [0.075, 0.455, 0.3] }

/** Korta, ivriga steg. */
class Barnfotter {
  /** 0..1 för ett helt steg med båda fötterna. Vänster sätts ner vid 0, höger vid 0,5. */
  fas = 0.1; stod = 0.6; gar = 0
  /** Så mycket benen är vända mot det håll barnet går, när kroppen är vänd åt ett annat. */
  bg = 0
  /** I världen för den som står, och i kroppens ram just nu för bägge. */
  private wx = [0, 0]; private wz = [0, 0]; private wg = [0, 0]; readonly x = [0, 0]; readonly z = [0, 0]; readonly gir = [0, 0]; readonly y = [0, 0]; readonly nick = [0, 0]; readonly svav = [-1, -1]
  private fx = [0, 0]; private fz = [0, 0]; private fg = [0, 0]
  private satt(i: number, V: Plats) { const c = cos(V.yaw), s = sin(V.yaw); this.wx[i] = V.x + this.x[i] * c + this.z[i] * s; this.wz[i] = V.z + this.z[i] * c - this.x[i] * s; this.wg[i] = V.yaw + this.gir[i] }
  private las(i: number, V: Plats) { const c = cos(V.yaw), s = sin(V.yaw), a = this.wx[i] - V.x, b = this.wz[i] - V.z; this.x[i] = a * c - b * s; this.z[i] = a * s + b * c; this.gir[i] = runt(this.wg[i] - V.yaw) }
  /** Rakt ner där de ska stå, utan att gå dit. */
  hem(V: Plats, [b, z, g]: readonly [number, number, number]) { for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; this.x[i] = b * s; this.z[i] = z; this.gir[i] = g * s; this.y[i] = this.nick[i] = 0; this.svav[i] = -1; this.satt(i, V) } this.gar = 0 }
  /** fram, sida, vrid = så fort kroppen rör sig, i sin egen ram. lyft = hur högt fötterna lyfts. */
  steg(dt: number, V: Plats, fram: number, sida: number, vrid: number, [b, zh, g]: readonly [number, number, number], sprang: number, lyft: number) {
    const v = hypot(fram, sida), fort = mjuk(0.8, 1.5, v) * (1 - sprang), z0 = zh * (1 - 0.7 * fort), { x, z, gir, svav } = this, tvars = mjuk(0.35, 1, abs(sida)), stod = (this.stod = lin(0.6, 0.4, sprang) - 0.08 * max(tvars, fort) * (1 - sprang)), f0 = max(lin(1.3 + 1.1 * min(v, 1.5) + 0.25 * tvars, 2.15 + 0.16 * v, sprang), 1.3 + abs(vrid) * 0.45)
    // Går barnet åt sidan vänds benen åt det hållet, så att de inte korsas
    const bg = (this.bg = mot(this.bg, atan2(sida, abs(fram) + 0.22) * 0.75 * mjuk(0.08, 0.5, abs(sida)) * lin(-1, 1, mjuk(-0.85, -0.55, fram / (v + 0.1))), 12, dt)), cb = cos(bg), sb = sin(bg), Ts = stod / f0, Tsv = (1 - stod) / f0, kraft = klamp(v / 0.8), at = lin(-1, 1, mjuk(-0.18, 0.12, fram * cb + sida * sb))
    let fel = 0, langst = 0, samst = 0
    for (let i = 0; i < 2; i++) {
      if (svav[i] >= 0) continue
      this.las(i, V)
      const s = i ? -1 : 1, d = hypot(x[i] - b * s * cb - z0 * sb, z[i] - z0 * cb + b * s * sb), e = d + abs(runt(gir[i] - g * s - bg)) * 0.09
      if (e > fel) { fel = e; samst = i }
      langst = max(langst, d - v * Ts * 0.5)
    }
    const bada = rest(this.fas) < stod && rest(this.fas + 0.5) < stod, vill = v > 0.045 || abs(vrid) > 0.25 || fel > 0.042
    if (vill && !this.gar && bada) { // den som står sämst går först
      if (v > 0.1) samst = (x[0] * sida + z[0] * fram) < (x[1] * sida + z[1] * fram) ? 0 : 1
      this.fas = stod - samst * 0.5
    }
    this.gar = vill || !bada ? f0 * (1 + 1.5 * mjuk(0.02, 0.11, langst)) : 0
    this.fas = rest(this.fas + dt * this.gar)
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, fi = rest(this.fas + i * 0.5)
      let n = 0
      if (fi < stod) {
        if (svav[i] >= 0) { svav[i] = -1; this.satt(i, V) }
        const u = fi / stod
        n = this.gar ? kraft * lin(0.26 * (1 - mjuk(0, 0.3, u)) - 0.12 * mjuk(0.7, 1, u), lin(-0.3, -0.06, sprang) * (1 - mjuk(0, 0.2, u)) + 0.72 * mjuk(0.58, 1, u), (at + 1) / 2) : 0
        this.y[i] = 0
      } else {
        const t = (fi - stod) / (1 - stod)
        if (svav[i] < 0) { this.fx[i] = x[i]; this.fz[i] = z[i]; this.fg[i] = gir[i] }
        svav[i] = t
        // Dit foten ska: så långt fram att den är mitt under kroppen när halva tiden på marken har gått
        const hx = b * s * cb + z0 * sb, hz = z0 * cb - b * s * sb, j = 1 - i
        let mx = hx + (sida + vrid * hz) * Ts * 0.5, mz = hz + (fram - vrid * hx) * Ts * 0.5
        if (svav[j] < 0) { // och inte på den andra
          const q = (1 - t) * Tsv, ox = x[j] - (sida + vrid * z[j]) * q, oz = z[j] - (fram - vrid * x[j]) * q, e = 0.088 - ((mx - ox) * cb - (mz - oz) * sb) * s
          if (e > 0) { mx += cb * e * s; mz -= sb * e * s }
        }
        const t2 = t * t, t3 = t2 * t, e = 3 * t2 - 2 * t3, m0 = (t3 - 2 * t2 + t) * Tsv, m1 = (t3 - t2) * Tsv, fx = this.fx[i], fz = this.fz[i]
        x[i] = lin(fx, mx, e) - (sida + vrid * fz) * m0 - (sida + vrid * mz) * m1; z[i] = lin(fz, mz, e) - (fram - vrid * fx) * m0 - (fram - vrid * mx) * m1; gir[i] = this.fg[i] + runt(g * s + bg + vrid * Ts * 0.5 - this.fg[i]) * e
        this.y[i] = sin(PI * t) * lyft * lin(0.7, 1, kraft) + sprang * 0.11 * mjuk(0, 0.35, t) * mjuk(0.85, 0.35, t)
        n = kraft * lin(lin(-0.12, 0.26, t), lin(0.72 + 0.5 * sprang * mjuk(0, 0.3, t), lin(-0.3, -0.06, sprang), mjuk(0.1, 0.85, t)), (at + 1) / 2) + (1 - kraft) * 0.3 * sin(PI * t)
      }
      this.nick[i] = mot(this.nick[i], n, 40, dt)
    }
  }
  /** Skriver raden. Marken under foten säger hur högt sulan är och hur den lutar. */
  skriv(P: Pose, V: Plats, plant: boolean) {
    const c = cos(V.yaw), s = sin(V.yaw)
    for (let i = 0; i < 2; i++) {
      const o = I.fot + i * FOT, x = this.x[i], z = this.z[i] + 0.012, X = V.x + x * c + z * s, Z = V.z + z * c - x * s, h = V.mark(X, Z), w = V.yaw + this.gir[i], cw = cos(w), sw = sin(w)
      P[o] = x; P[o + 1] = h - V.y + this.y[i]; P[o + 2] = this.z[i]; P[o + 3] = this.gir[i]; P[o + 4] = this.nick[i]; P[o + 5] = 0.06
      P[FOTLUT[i]] = plant ? 0 : atan2(h - V.mark(X + sw * 0.1, Z + cw * 0.1), 0.1); P[I.rull + i] = plant ? 0 : atan2(V.mark(X + cw * 0.06, Z - sw * 0.06) - h, 0.06)
    }
  }
}

const _a = new Vector3(), _b = new Vector3(), _d = new Vector3(), _f = new Vector3(), _u = new Vector3(), _w = new Vector3(), _q = new Quaternion(), _pol = new Vector3(), _m = new Matrix4(), UPP = new Vector3(0, 1, 0)
const varst = new Vector3(), G = [new Vector3(), new Vector3()], D = [new Vector3(), new Vector3()], W = [new Vector3(), new Vector3()]
const KAN: ReadonlySet<Hallning> = new Set<Hallning>(['klipp', 'ga', 'spring', 'sta', 'sitt', 'vinka', 'jubla'])

export class Barnrorelser {
  readonly ut = nyPose(); readonly fotter = new Barnfotter()
  /** Till ansiktet i shadern: blundar, blicken åt vänster och uppåt. */
  readonly liv = [0, 0, 0]
  /** För proven: hur långt från greppet händerna hamnade i förra bilden, meter. */
  readonly miss = [0, 0]
  private ny = nyPose(); private fran = nyPose(); private grund = nyPose(); private arm = nyPose()
  private hall: Hallning | null = null; private over = 1; private lang = 0.45; private satt = false; private tid = 0; private halltid = 0
  private px = 0; private pz = 0; private pyaw = 0; private fram = 0; private sida = 0; private vrid = 0; private sprang = 0; private g = 0; private bak = 0
  private blick = [0, 0]; private snegel = [0, 0]; private nastaSnegel = 1; private blinkTid = 1.5; private kik = 0; private kikmal = 1; private nastaKik = 1.5; private ta = 0; private sank = 0; private ratt = [0, 0, 0, 0]; private nytt = true
  private bage = [new Vector3(1, 0, -1), new Vector3(-1, 0, -1)]; private fj = [0, 0, 0, 0, 0, 0]; private hy = 0; private hv = 0
  /** Så mycket huvudet lutar undan för armarna just nu. */
  private lutar = 0
  /** Så högt hopp och sparkar lyfter varje fot, utöver stegen. */
  private luft = [0, 0]
  private readonly delvis: Plats = { x: 0, y: 0, z: 0, yaw: 0, mark: () => 0 }
  private rnd: () => number
  constructor(private s: Barnskelett, fro: number) { this.rnd = slump(fro) }

  uppdatera(dt: number, r: Readonly<Rorelse>, k: Readonly<Klippning>, V: Plats, varlden: Matrix4) {
    const h: Hallning = KAN.has(r.hallning) ? r.hallning : 'sta', forst = this.hall === null, { ny, grund } = this, hem = HEM[h]!
    // Så fort som gruppen verkligen flyttas. Ett språng är ett språng: då står fötterna på plats på en gång
    const dx = V.x - this.px, dz = V.z - this.pz, dg = runt(V.yaw - this.pyaw), hopp = forst || hypot(dx, dz) > 0.3 + 6 * dt || abs(dg) > 0.5 + 8 * dt
    this.px = V.x; this.pz = V.z; this.pyaw = V.yaw
    if (hopp) { this.fram = r.fart; this.sida = 0; this.vrid = r.svang; this.hall = h; this.over = 1; this.halltid = 9; this.satt = false; this.fotter.hem(V, HEM[h === 'sitt' ? 'sta' : h]!) } else if (dt > 0) {
      const c = cos(V.yaw), s = sin(V.yaw), m = min(1, 0.05 / dt) // en enda sen bild får inte bli ett ryck
      this.fram = mot(this.fram, (dx * s + dz * c) / dt, 16 * m, dt); this.sida = mot(this.sida, (dx * c - dz * s) / dt, 16 * m, dt); this.vrid = mot(this.vrid, dg / dt, 16 * m, dt)
    }
    if (h !== this.hall) { this.fran.set(grund); this.over = 0; this.lang = h === 'sitt' || this.hall === 'sitt' ? 0.85 : h === 'jubla' ? 0.38 : 0.45; this.satt = this.hall === 'sitt'; if (this.satt) this.fotter.hem(V, HEM.sta!); this.hall = h; this.halltid = 0 }
    this.tid += dt; this.halltid += dt; this.over = min(1, this.over + dt / this.lang)
    const fart = hypot(this.fram, this.sida)
    this.sprang = mot(this.sprang, h === 'spring' ? mjuk(0.7, 1.4, fart) : mjuk(1.7, 2.3, fart), hopp ? 1e3 : 7, dt)
    this.g = mot(this.g, klamp(fart / 0.55), 10, dt); this.bak = mot(this.bak, mjuk(-0.05, -0.3, this.fram), 6, dt)
    this.titta(dt, r, h)
    const hang = h === 'klipp' ? mjuk(0.02, 0.16, k.tipp) : 0
    if (h !== 'sitt') { // i låg bildtakt delas bilden upp: annars är den ena foten på väg upp innan den andra har satts ner, och barnet svävar
      const n = hopp ? 1 : max(1, min(12, Math.ceil(dt * 30 - 0.01))), S = this.delvis
      S.y = V.y; S.mark = V.mark
      for (let i = n; i-- > 0;) { S.x = V.x - (dx * i) / n; S.z = V.z - (dz * i) / n; S.yaw = V.yaw - (dg * i) / n; this.fotter.steg(dt / n, S, this.fram, this.sida, this.vrid, hem, this.sprang, 0.042) }
    }

    // Hållningen
    ny.fill(0, 0, I.arm); ny[I.slang] = ny[I.slang + 1] = 0; this.luft[0] = this.luft[1] = 0
    if (h === 'sitt') this.sitter(ny, V)
    else {
      this.fotter.skriv(ny, V, false)
      if (h === 'klipp') this.klipper(ny, hang, dt)
      else if (h === 'jubla') this.jublar(ny, dt)
      else this.gar(ny, h, dt)
    }
    const t = mjuk(0, 1, this.over)
    if (t < 1) {
      blanda(grund, this.fran, ny, t)
      if (h !== 'sitt') for (let i = 0; i < 2; i++) for (const n of [0, 1, 2, 3, 4, 5, 6]) { const o = I.fot + i * FOT + n; if (!this.satt) { if (n !== 1 && n !== 4) grund[o] = ny[o] } else if (n === 1) grund[o] += sin(PI * t) * 0.05 }
      this.hojden(grund); for (let i = 0; i < 2; i++) grund[I.arm + i * ARM + 7] += (i ? -4 : 4) * t * (1 - t) // armbågarna går utåt, inte tvärs genom kroppen
    } else grund.set(ny)

    // Händerna på styret, och kroppen dit
    const { ut } = this, hall = k.syns ? mjuk(0, 1, k.haller) : 0
    ut.set(grund); this.miss[0] = this.miss[1] = 0
    this.nytt ||= hopp
    if (hall > 1e-3) { this.griper(ut, k, hall, hang, varlden, dt); this.nytt = false } else this.nytt = true
    this.armbagar(ut, dt, hopp); this.undan(ut, dt, hopp)
    // Tårna ligger kvar mot marken när hälen är uppe, vem som än lyfte den. I luften pekar de nästan rakt fram
    if (h !== 'sitt') for (let i = 0; i < 2; i++) { const o = I.fot + i * FOT; ut[o + 6] = -max(0, ut[o + 4]) * lin(0.92, 0.3, max(mjuk(0, 0.3, this.fotter.svav[i]), klamp(this.luft[i] * 40))) }
    this.ler(dt, h, hang)
    this.s.stall(ut)
    this.gungar(dt, V)
  }

  /** Fram på vägen med blicken, runt sidan av styret eller under det, och ibland dit regin säger. */
  private titta(dt: number, r: Readonly<Rorelse>, h: Hallning) {
    if ((this.nastaSnegel -= dt) < 0) { const g = this.rnd(); this.nastaSnegel = 0.9 + this.rnd() * 2.6; this.snegel[0] = g < 0.3 ? 0 : (this.rnd() - 0.5) * 1.5; this.snegel[1] = (this.rnd() - 0.4) * 0.45 }
    if ((this.nastaKik -= dt) < 0) { this.nastaKik = 1.8 + this.rnd() * 3; const g = this.rnd(); this.kikmal = g < 0.36 ? 1 : g < 0.72 ? -1 : 0 }
    this.kik = mot(this.kik, h === 'klipp' ? this.kikmal : 0, 3.2, dt)
    const klipp = h === 'klipp', styrd = klamp((abs(r.blick[0]) + abs(r.blick[1])) * 3), egen = (1 - styrd) * (klipp ? 0.12 : h === 'spring' ? 0.25 : 1)
    const mx = klamp(klamp(r.blick[0], -1.2, 1.2) + this.snegel[0] * egen - (klipp ? 0.1 * this.kik * (1 - styrd) : 0), -1.2, 1.2), my = klamp(klamp(r.blick[1], -0.7, 0.8) + this.snegel[1] * egen - (klipp ? 0.3 * (1 - styrd) : 0), -0.8, 0.9), kx = mx - this.blick[0], ky = my - this.blick[1]
    this.liv[1] = mot(this.liv[1], klamp(kx * 1.6, -1, 1), 18, dt); this.liv[2] = mot(this.liv[2], klamp(ky * 1.6 - (klipp ? 0.3 : 0), -1, 1), 18, dt)
    this.blick[0] = mot(this.blick[0], mx, 4.6, dt); this.blick[1] = mot(this.blick[1], my, 4.6, dt)
    if ((this.blinkTid -= dt) < -0.15) this.blinkTid = 1.2 + this.rnd() * 3.4
    this.liv[0] = this.blinkTid < 0 ? sin((-this.blinkTid / 0.15) * PI) : 0
  }
  private huvud(P: Pose, upp = 0.85) {
    P[9] += -(P[3] + P[6]) * upp - this.blick[1]; P[10] += -(P[4] + P[7]) * 0.75 + this.blick[0] * 0.8; P[11] += -(P[5] + P[8]) * 0.8 - this.blick[0] * 0.05; P[7] += this.blick[0] * 0.2
  }
  /** Så högt bäckenet kan vara för benen, som foten står nu. En fot i luften håller inte ner det. */
  private taket(P: Pose, i: number) { const s = this.fotter.svav[i]; return nahojd(P, i) + (s < 0 || this.hall === 'sitt' ? 0 : 0.2 * mjuk(0, 0.35, s) * mjuk(1, 0.65, s)) }
  /** Når benen inte ner går hälarna upp först. Sedan sjunker bäckenet, mjukt om dt finns, men inte hur långt som helst. */
  private hojden(P: Pose, dt = 0) {
    let ner = 0
    for (let i = 0; i < 2; i++) {
      const o = I.fot + i * FOT + 4
      let e = P[1] - this.taket(P, i)
      if (e > 0 && P[o] > -0.02) { P[o] = min(0.85, P[o] + e / TAN); e = P[1] - this.taket(P, i) }
      ner = max(ner, e)
    }
    ner = min(ner, 0.07)
    P[1] -= dt ? (this.sank = mot(this.sank, ner, ner > this.sank ? 40 : 14, dt)) : ner
  }
  /** Vaggandet: vikten över foten som står, höfterna vrids med benen. */
  private vagg(P: Pose, k: number) {
    const f = this.fotter, a = TAU * (f.fas - f.stod / 2), w = cos(a) * this.g * k, c = cos(TAU * f.fas) * this.g * k, s = this.sprang
    P[4] += 0.45 * f.bg; P[7] -= 0.4 * f.bg
    P[0] += 0.013 * w * (1 - 0.6 * s); P[5] += 0.045 * w; P[8] -= 0.1 * w; P[4] -= 0.13 * c * lin(1, -1, this.bak); P[7] += 0.24 * c * lin(1, -1, this.bak)
    P[1] += lin(0.004, -0.024, s) * cos(2 * a) * this.g
  }
  private gar(P: Pose, h: Hallning, dt: number) {
    const T = this.tid, s = this.sprang, g = this.g, still = 1 - g, V = h === 'vinka' ? mjuk(0, 0.35, this.halltid) : 0, sta = still * (1 - V), n = sin(T * 1.55), B = this.s.bal
    // Står: gungar från fot till fot och vrider sig så att armarna slänger
    P[0] = 0.012 * n * still; P[1] = -0.008 - 0.012 * s - 0.004 * still * (1 - n * n); P[2] = 0.01 * s
    P[3] = lin(0.02, 0.06, g) + 0.13 * s - 0.03 * V; P[5] = -0.05 * n * still; P[6] = 0.03 * g + 0.1 * s - 0.05 * V; P[8] = 0.05 * n * still - 0.16 * V; P[4] = 0.05 * sin(T * 1.55 + 0.7) * sta; P[7] = 0.2 * sin(T * 1.55 + 0.9) * sta - 0.1 * this.vrid * g
    this.vagg(P, 1)
    if (V) { const u = V * still * (0.2 + 0.25 * mjuk(-0.4, 0.8, sin(T * 3.4))); P[1] += TAN * u; for (let i = 0; i < 2; i++) { const o = I.fot + i * FOT + 4; P[o] = max(P[o], u) } } // upp på tå för att synas
    this.huvud(P)
    this.hojden(P, dt); B.stall(P)
    const c = cos(TAU * this.fotter.fas) * g, sl = sin(T * 1.55 + 0.5) * sta
    for (let i = 0; i < 2; i++) {
      const q = i ? 1 : -1, sv = c * q * lin(1, -1, this.bak) // armen går mot benet på samma sida
      friArm(P, B, i, lin(0.1, 0.16, g) + sv * lin(0.5, 0.95, s) + sl * q * -0.22, lin(0.2, 0.26, g) + 0.2 * s + 0.1 * sta * sl * -q, lin(0.22, 0.42, g) + 1.05 * s + 0.12 * sv, 0.2 + 0.25 * s, lin(0.35, 0.55, s))
    }
    if (V) { // överarmen ut åt sidan, underarmen upp, och handen stort fram och tillbaka med flatan framåt
      const a = sin(T * 8.4)
      friArm(this.arm, B, 1, 2.05, 0.95 + 0.08 * a, 1.15 - 0.36 * a, 0.3, 0.05, 0.35); blanda(P, P, this.arm, V, I.arm + ARM, I.arm + 2 * ARM); P[I.axlar + 1] += 0.012 * V
    }
  }
  /** Ett hopp i taget: ner i knäna, upp med armarna, och ner igen. */
  private jublar(P: Pose, dt: number) {
    const u = rest(this.halltid / 0.62), n = floor(this.halltid / 0.62), ner = mjuk(0, 0.16, u) * mjuk(0.3, 0.17, u) + 0.75 * mjuk(0.78, 0.86, u) * mjuk(1, 0.87, u), luft = klamp((u - 0.24) / 0.54), y = 0.135 * 4 * luft * (1 - luft), upp = mjuk(0.1, 0.32, u) * mjuk(1.02, 0.74, u), hall = 0.55 + 0.45 * upp, B = this.s.bal
    P[3] = 0.16 * ner - 0.06 * upp; P[6] = 0.2 * ner - 0.1 * upp; P[7] = (n % 2 ? 0.16 : -0.16) * upp; P[1] = -0.012 - 0.075 * ner; P[8] = (n % 2 ? 0.07 : -0.07) * upp
    this.blick[1] = max(this.blick[1], 0.12 * upp)
    this.huvud(P)
    for (let i = 0; i < 2; i++) { const o = I.fot + i * FOT; P[o + 4] = max(P[o + 4], 0.62 * mjuk(0.17, 0.26, u) * mjuk(0.9, 0.72, u)) }
    this.hojden(P, dt)
    for (let i = 0; i < 2; i++) P[I.fot + i * FOT + 1] += this.luft[i] = y * (1 + (i === n % 2 ? 0.35 : 0)) // benen dras upp lite olika
    P[1] += y
    B.stall(P)
    for (let i = 0; i < 2; i++) friArm(P, B, i, lin(0.5, PI - 0.1, hall), lin(0.42, 0.72, upp) + 0.1 * sin(this.tid * 13 + i * 2), lin(1.5, 0.3, upp), lin(0.2, 0.5, upp), 0.75, 0)
  }
  /** På gräset med benen rakt fram. Stövlarna vickar, och händerna stöder bakom. */
  private sitter(P: Pose, V: Plats) {
    const T = this.tid, B = this.s.bal, n = sin(T * 0.9), [b, z, g] = HEM.sitt!, c = cos(V.yaw), si = sin(V.yaw), mark = (x: number, z: number) => klamp(V.mark(V.x + x * c + z * si, V.z + z * c - x * si) - V.y, -0.06, 0.06)
    P[1] = -0.394; P[3] = -0.21; P[6] = 0.1 + 0.02 * n; P[8] = 0.012 * n; P[I.axlar] = P[I.axlar + 1] = -0.014
    this.huvud(P)
    for (let i = 0; i < 2; i++) { const o = I.fot + i * FOT, s = i ? -1 : 1, v = sin(T * 5.2 + i * 2.2) * mjuk(-0.2, 0.5, sin(T * 0.7 + i)); P[o] = b * s; P[o + 1] = mark(b * s, z) + 0.011; P[o + 2] = z; P[o + 3] = s * (g + 0.24 * v); P[o + 4] = -1.28 + 0.12 * v; P[o + 5] = 0.05; P[o + 6] = 0; P[FOTLUT[i]] = P[I.rull + i] = 0 }
    B.stall(P)
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; _w.set(s * 0.45, -0.18, -0.87).normalize(); _f.set(s * 0.87, 0, 0.45).normalize(); _f.addScaledVector(_w, -_f.dot(_w)).normalize(); skrivArm(P, i, _a.set(s * 0.15, 0.012 + mark(s * 0.175, -0.19), -0.13), handram(_w, _f, i, _q), _pol.set(s * 0.5, 0.2, -1), 0.05, 0.1) }
  }
  /** Lutar sig mot styret och tar i med hela kroppen. hang = 1 när hela tyngden hänger i det och nosen är uppe. */
  private klipper(P: Pose, hang: number, dt: number) {
    const T = this.tid, g = this.g, bak = this.bak, k = this.kik * (1 - hang), B = this.s.bal, still = 1 - g, tar = g * (1 - bak)
    this.ta = mot(this.ta, max(hang, 0.55 * mjuk(0.35, 0.85, sin(T * 0.83) * sin(T * 0.31 + 1)) * (1 - 0.5 * g)), 7, dt)
    P[1] = -0.006 - 0.006 * tar + 0.046 * this.ta; P[2] = lin(0.012 + 0.02 * tar - 0.05 * bak, -0.03, hang); P[3] = lin(0.12 + 0.07 * tar - 0.2 * bak, -0.16, hang); P[6] = lin(0.12 + 0.05 * tar - 0.04 * bak + 0.05 * (1 - abs(k)), 0.2, hang)
    P[0] = 0.012 * k + 0.007 * sin(T * 1.9) * still; P[8] = -0.06 * k + 0.02 * sin(T * 1.9) * still; P[4] = -0.08 * this.vrid * hang
    this.vagg(P, lin(0.7, 0.5, hang))
    P[11] -= 0.08 * k
    this.huvud(P, lin(0.8, 1, hang))
    for (let i = 0; i < 2; i++) {
      const o = I.fot + i * FOT, sp = hang * max(0, sin(T * 6.1 + i * PI)) * mjuk(0.9, 0.2, g) // sparkar i luften, en i taget
      P[o + 4] = max(P[o + 4], 0.75 * this.ta); P[o + 1] += this.luft[i] = 0.055 * sp; P[o + 5] += 0.12 * hang; P[o + 2] -= 0.05 * sp
    }
    this.hojden(P, dt); B.stall(P)
    for (let i = 0; i < 2; i++) friArm(P, B, i, 0.55 - 0.1 * bak, 0.16, 1.05, 0.12, 0.3) // på väg mot styret, om händerna inte redan är där
  }

  /** Händerna på styret. Räcker armarna inte till går axlarna, ryggen och höfterna med, och hälarna upp. Är styret för nära backar kroppen. */
  private griper(P: Pose, k: Readonly<Klippning>, h: number, hang: number, varlden: Matrix4, dt: number) {
    const B = this.s.bal, inv = _m.copy(varlden).invert(), A = this.arm
    for (let i = 0; i < 2; i++) greppet(k, i ? -1 : 1, G[i]).applyMatrix4(inv)
    const ax = _f.subVectors(G[0], G[1]).normalize(), sned = atan2(-ax.z, ax.x), x0 = P[0], y0 = P[1], z0 = P[2], n0 = P[3], golv = y0 - 0.05
    P[4] += sned * 0.3 * h; P[7] += sned * 0.35 * h; P[8] += klamp(ax.y, -0.4, 0.4) * 0.5 * h; P[10] -= sned * 0.35 * h
    P[2] += ((G[0].z + G[1].z) / 2 - 0.215 - P[2]) * hang * h // hänger tätt intill styret
    const plan = () => { // fingrarnas riktning och handledens plats, från där axlarna är nu
      let brist = 0
      _u.set(0, 0, 0)
      for (let i = 0; i < 2; i++) {
        const d = D[i].subVectors(G[i], B.axel[i]); d.addScaledVector(ax, -d.dot(ax)).normalize()
        _a.copy(UPP).addScaledVector(ax, -ax.y).addScaledVector(d, -d.dot(UPP)); if (_a.lengthSq() > 1e-6) _a.normalize()
        const w = lin(0.4, 0.85, hang); d.multiplyScalar(cos(w)).addScaledVector(_a, sin(w)).normalize()
        handledFor(i, G[i], _b.copy(ax).multiplyScalar(i ? 1 : -1), d, STYRE, W[i])
        _a.subVectors(W[i], B.axel[i]); const l = _a.length(), e = l - ARML * 0.965
        if (e > brist) { brist = e; varst.copy(_a).divideScalar(l) }
        _u.addScaledVector(_a, 0.5 / l)
      }
      return brist
    }
    for (let n = 0; n < 7; n++) {
      B.stall(P)
      // Bröstet och ansiktet går inte in i styret
      _a.addVectors(G[0], G[1]).multiplyScalar(0.5).sub(B.pBrost).applyQuaternion(_q.copy(B.qBrost).invert())
      const plats = lin(0.112, 0.168, mjuk(0.17, 0.25, _a.y)) * mjuk(-0.3, -0.18, _a.y) * mjuk(0.46, 0.4, _a.y), for_ = plats - _a.z
      if (for_ > 0) P[2] -= for_ * h
      const e = plan() * h
      if (e > 1e-5) {
        if (n === 0) for (let i = 0; i < 2; i++) { P[I.axlar + i] += min(0.022, max(0, _u.y) * e); P[I.slang + i] += min(0.026, max(0, _u.z) * e) }
        else if (n === 1) P[3] += min(0.25, (_u.z * e) / 0.3) * 0.6
        else { P[0] += _u.x * e; P[1] += _u.y * e; P[2] += _u.z * e }
      } else if (for_ <= 0 && n > 1) break
      // Upp på tå så långt det behövs, och aldrig längre än benen räcker
      this.hojden(P); P[1] = max(P[1], golv)
    }
    // Rättningen kommer mjukt, annars rycker det när en fot lyfts och bäckenet får resa sig
    for (const [i, n, v] of [[0, 0, x0], [1, 1, y0], [2, 2, z0], [3, 3, n0]] as const) P[n] = v + (this.ratt[i] = this.nytt ? P[n] - v : mot(this.ratt[i], P[n] - v, 26, dt))
    // Det sista är händernas: hellre en fot som glider än en hand som släpper
    B.stall(P)
    for (let n = 0, e = plan(); n < 4 && e * h > 0.004; n++) { P[0] += varst.x * e * h; P[1] += varst.y * e * h; P[2] += varst.z * e * h; B.stall(P); e = plan() }
    const flytt = _d.set(P[0] - x0, P[1] - y0, P[2] - z0), oppen = mjuk(0.98, 0.7, h)
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, o = I.arm + i * ARM
      P[o] += flytt.x; P[o + 1] += flytt.y; P[o + 2] += flytt.z
      barngrepp(A, i, G[i], _b.copy(ax).multiplyScalar(-s), D[i], _pol.set(s * lin(0.75, 1.25, hang), lin(-1, -0.75, hang), lin(-0.25, -0.5, hang)), STYRE, oppen)
      this.miss[i] = max(0, W[i].distanceTo(B.axel[i]) - ARML * 0.9988)
    }
    blanda(P, P, A, h, I.arm, I.arm + 2 * ARM)
    for (let i = 0; i < 2; i++) P[I.arm + i * ARM + 7] += (i ? -3 : 3) * h * (1 - h)
  }

  /** Armbågen får svänga runt linjen mellan axeln och handen, men inte hur fort som helst. Handen märker inget av det. */
  private armbagar(P: Pose, dt: number, hopp: boolean) {
    const B = this.s.bal
    B.stall(P)
    for (let i = 0; i < 2; i++) {
      const o = I.arm + i * ARM, f = this.bage[i]
      _a.set(P[o], P[o + 1], P[o + 2]).sub(B.axel[i]).normalize(); _b.set(P[o + 7], P[o + 8], P[o + 9]); _b.addScaledVector(_a, -_b.dot(_a))
      if (_b.lengthSq() < 1e-6) _b.copy(f)
      _b.normalize(); _d.copy(f).addScaledVector(_a, -f.dot(_a))
      if (!hopp && _d.lengthSq() > 1e-4) {
        const v = atan2(_u.crossVectors(_d.normalize(), _b).dot(_a), _d.dot(_b)), m = 9 * dt
        if (abs(v) > m) _b.copy(_d).applyAxisAngle(_a, v > 0 ? m : -m)
      }
      f.copy(_b); P[o + 7] = _b.x; P[o + 8] = _b.y; P[o + 9] = _b.z
    }
  }

  /** Huvudet lutar undan från den arm som är på väg in i kåpan eller kinden. */
  private undan(P: Pose, dt: number, hopp: boolean) {
    const B = this.s.bal, r0 = P[11]
    for (let n = 0; n < 3; n++) {
      let vill = 0
      B.stall(P)
      for (let i = 0; i < 2; i++) {
        const s = i ? -1 : 1
        let e = 0
        armbage(P, B, i, _b); _w.set(P[I.arm + i * ARM], P[I.arm + i * ARM + 1], P[I.arm + i * ARM + 2])
        for (const [x, y, z, r] of UNDAN) {
          B.pahuvud(HAKA[0] + s * x, HAKA[1] + y, HAKA[2] + z, _a)
          for (const [p, q] of [[B.axel[i], _b], [_b, _w]]) { _d.subVectors(q, p); const u = klamp(_u.subVectors(_a, p).dot(_d) / _d.lengthSq()); e = max(e, r - _u.addScaledVector(_d, -u).length()) }
        }
        vill += s * e
      }
      if (abs(vill) < 1e-4) break
      P[11] += vill / 0.11
    }
    P[11] = r0 + (this.lutar = hopp ? klamp(P[11] - r0, -0.45, 0.45) : mot(this.lutar, klamp(P[11] - r0, -0.45, 0.45), 16, dt))
  }

  private ler(dt: number, h: Hallning, hang: number) {
    const { s } = this, glad = h === 'jubla' || h === 'vinka' ? 1 : h === 'spring' ? 0.9 : h === 'klipp' ? lin(0.8, 0.35, hang) : 0.85
    s.leende = mot(s.leende, glad, 5, dt)
  }
  /** Kåporna är för stora: de släpar efter när huvudet studsar och vänds. */
  private gungar(dt: number, V: Plats) {
    const f = this.fj, d = min(dt, 0.03), y = V.y + this.s.bal.pHuvud.y
    if (dt <= 0) return
    const v = klamp((y - this.hy) / dt, -2, 2), a = klamp((v - this.hv) * 14, -14, 14)
    this.hy = y; this.hv = mot(this.hv, v, 14, dt)
    for (const [i, kraft] of [[0, a * 0.55], [2, -this.vrid * 5], [4, -a * 0.075]] as const) { f[i + 1] += (kraft - f[i] * 260 - f[i + 1] * 13) * d; f[i] += f[i + 1] * d }
    const g = this.s.gung; g[0] = klamp(f[0], -0.07, 0.07); g[1] = klamp(f[2], -0.05, 0.05); g[2] = klamp(f[4], -0.004, 0.008)
  }
}
