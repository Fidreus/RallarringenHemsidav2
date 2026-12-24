/**
 * Kroppens del av festen: läser personens gester i festen.ts och lägger dem ovanpå de vanliga rörelserna (manniska/rorelse.ts), lager på lager i armarna.
 * Glaset och tomteblosset sitter i handen och följer med vad armen än gör. Bara tal, inget nät: samma sak i alla nivåer.
 */
import { Quaternion, Vector3 } from 'three/webgpu'
import { slump } from '../../slump'
import { abs, brus, cos, floor, klamp, lin, max, mjuk, sin, TAU } from '../manniska/form'
import { ARM, blanda, FOT, friArm, grepp, I, iHanden, laggMugg, nyPose, skrivArm, type Pose, type Skelett } from '../manniska/pose'
import { handmot, type Tillagg } from '../manniska/rorelse'
import { SKYFFEL } from '../manniska/kropp'
import type { Tabla } from '../../nyar/tabla'
import { type Fest, GEST, type Person } from './festen'
import { BLOSS, LADA } from './garderob'

const _g = new Vector3(), _f = new Vector3(), _d = new Vector3(), _p = new Vector3(), _u = new Vector3(), _q = new Quaternion(), _z = new Vector3(0, 0, 1), G = GEST
/** Hur fort varje gest kommer och går, per sekund. */
const FORT = new Float32Array(G.antal).fill(7)
FORT[G.kram] = 5; FORT[G.boj] = 6; FORT[G.peka] = 9; FORT[G.oron] = 11; FORT[G.jubel] = 10; FORT[G.rakna] = 9; FORT[G.nick] = 9; FORT[G.fickor] = 5; FORT[G.bara] = 8; FORT[G.hopp] = 12

export class Gester implements Tillagg {
  /** Det som syns just nu, mjukt på väg mot personens g. */
  readonly w = new Float32Array(G.antal)
  private v = new Float32Array(G.antal)
  private vev = new Float32Array(4)
  /** Blossets spets och trådens riktning i kroppens mått, för gnistorna. */
  readonly spets = new Vector3(); readonly trad = new Vector3()
  private Q: Pose = nyPose()
  private t: number
  private fas: number
  private hopp = 0
  /** Handen med glaset, och handen med blosset hos den som inte har något glas. 0 = vänster. */
  readonly glas: number; readonly fri: number
  private egen: number[]
  private barn: boolean
  constructor(readonly p: Person, private fest: Fest, private tabla: Tabla, private bred: number) {
    const r = slump(p.nr * 77 + 5)
    this.barn = p.slag === 'barn'; this.glas = p.nr === 7 ? 0 : 1; this.fri = 1 - this.glas // hon i paret har sin man till höger
    this.t = r() * 50; this.fas = r(); this.egen = [r(), r(), r(), r()]
    this.vev[0] = 1
  }
  /** Handen som håller blosset: barnen högra, de vuxna den som är fri från glaset. */
  get blosshand() { return this.barn ? 1 : this.fri }
  /** Allt på plats direkt, när festen börjar om. */
  genast() { this.w.set(this.p.g); this.v.set(this.p.g) }

  /** En punkt i världen i kroppens mått. Höjden räknas från fötterna. */
  private hit(x: number, y: number, z: number, ut: Vector3) {
    const p = this.p, dx = x - p.x, dz = z - p.z, c = cos(p.yaw), s = sin(p.yaw), b = p.skala * this.bred
    return ut.set((dx * c - dz * s) / b, y / p.skala, (dx * s + dz * c) / b)
  }

  kropp(P: Pose, dt: number) {
    const { w, v, p } = this, g = p.g, t = (this.t += dt)
    for (let i = 0; i < G.antal; i++) { const k = 1 - Math.exp(-dt * FORT[i] * 2); v[i] += (g[i] - v[i]) * k; w[i] += (v[i] - w[i]) * k }
    for (let i = 0; i < 4; i++) this.vev[i] += ((p.vev === i ? 1 : 0) - this.vev[i]) * (1 - Math.exp(-dt * 6))
    const hand = this.glas ? 1 : -1 // vrids åt det håll som för glaset framåt
    // Ner på huk: ena hälen lyfter, knäna isär
    const b = w[G.boj]
    if (b > 0.002) {
      P[1] -= 0.47 * b; P[3] += 0.34 * b; P[6] += 0.5 * b; P[2] -= 0.05 * b
      P[I.fot + 2] += 0.1 * b; P[I.fot + FOT + 2] -= 0.16 * b; P[I.fot + FOT + 4] += 0.62 * b; P[I.fot + FOT + 6] -= 0.6 * b; P[I.fot + 5] += 0.25 * b; P[I.fot + FOT + 5] += 0.3 * b
    }
    // Tittar man högt böjs hela överkroppen lite bakåt, inte bara nacken
    const upp = max(0, p.blick[1] - 0.25); P[6] -= 0.15 * upp; P[1] -= 0.005 * upp
    const klirr = this.fest.klirr * w[G.skal], klunk = w[G.dricka]
    P[6] += 0.15 * klirr - 0.05 * klunk; P[7] += 0.34 * klirr * hand; P[2] += 0.03 * klirr; P[9] -= 0.15 * klunk; P[I.axlar + this.glas] += 0.02 * klirr
    const kram = w[G.kram]
    if (kram > 0.002) { const gung = sin(t * 2.1) * 0.03; P[3] += 0.05 * kram; P[6] += 0.1 * kram; P[0] += 0.045 * kram; P[8] -= (0.06 + gung) * kram; P[5] += gung * kram; P[11] -= 0.22 * kram; P[10] += 0.3 * kram; P[I.axlar] += 0.02 * kram }
    const krok = w[G.krok] * (1 - kram); P[8] += 0.05 * krok * (this.fri ? 1 : -1); P[11] += 0.09 * krok * (this.fri ? 1 : -1)
    // Skratt och prat
    const sk = w[G.skratt], skak = sin(t * TAU * 4.4) * sk; P[6] -= 0.09 * sk - 0.016 * skak; P[9] -= 0.13 * sk - 0.02 * skak; P[I.axlar] += 0.012 * sk + 0.008 * skak; P[I.axlar + 1] += 0.012 * sk + 0.008 * skak
    const pr = w[G.prata]; P[9] += pr * (0.045 * brus(t * 1.9, 3 + p.nr) + 0.03 * sin(t * 5.3)); P[11] += pr * 0.06 * brus(t * 0.9, 7 + p.nr); P[7] += pr * 0.1 * brus(t * 0.7, 13 + p.nr); P[6] += 0.03 * pr
    P[9] += w[G.nick] * 0.1 * max(0, sin(t * 7.5))
    // Fryser: axlarna uppe, gungar lite på fötterna
    const fr = w[G.frusen] * (1 - b); P[I.axlar] += 0.016 * fr; P[I.axlar + 1] += 0.016 * fr; P[1] -= 0.012 * fr * (0.5 + 0.5 * sin(t * 6.1)); P[9] += 0.05 * fr
    const or = w[G.oron]; P[9] += 0.13 * or; P[6] += 0.08 * or; P[1] -= 0.03 * or; P[I.axlar] += 0.03 * or; P[I.axlar + 1] += 0.03 * or
    const ju = w[G.jubel]; P[6] -= 0.09 * ju; P[9] -= 0.16 * ju
    P[7] += w[G.peka] * (this.pekhand ? 0.16 : -0.16); P[6] -= 0.05 * w[G.peka]
    P[7] += w[G.bloss] * (this.vev[1] * 0.07 + this.vev[2] * 0.16) * sin(this.fas * TAU) * (this.blosshand ? 1 : -1)
    // Räknar ner: hela kroppen med på varje sekund
    const ra = w[G.rakna] * this.puls(); P[1] -= 0.028 * ra; P[6] += 0.045 * ra; P[9] -= 0.06 * ra
    // Hoppar av glädje: ner i knäna, upp, och mjukt ner igen. De som inte orkar gungar bara i takt
    const ho = w[G.hopp]
    if (ho > 0.02) {
      this.hopp += dt / lin(0.7, 0.56, +this.barn)
      const f = this.hopp - floor(this.hopp), luft = klamp((f - 0.36) / 0.5), h = 4 * luft * (1 - luft) * max(0, ho - 0.35) * lin(0.17, 0.24, +this.barn), knix = f < 0.36 ? sin((f / 0.36) * Math.PI) : sin(max(0, (f - 0.86) / 0.14) * Math.PI) * 0.3
      P[1] -= 0.12 * knix * ho; P[6] += 0.14 * knix * ho; P[3] += 0.05 * knix * ho
      for (let i = 0; i < 2; i++) { const o = I.fot + i * FOT; P[o + 1] += h; P[o + 4] += 0.7 * mjuk(0, 0.05, h) }
    } else this.hopp = this.p.nr * 0.31
  }
  /** Ett slag i sekunden, i takt med klockan: 1 när sekunden slår, sedan ner. */
  private puls() { const k = this.tabla.kvar; if (k === null) return 0; const u = 1 - (k - floor(k)); return mjuk(0, 0.13, u) * (1 - mjuk(0.16, 0.75, u)) }
  private get pekhand() { return this.barn ? (this.p.bloss > 0 ? 0 : 1) : this.fri }

  private lager(P: Pose, i: number, w: number) { blanda(P, P, this.Q, w > 0.998 ? 1 : mjuk(0, 1, w), I.arm + i * ARM, I.arm + (i + 1) * ARM) }
  /** Handen fri: handled, fingrarnas riktning, handflatan och armbågen. */
  private hand(i: number, x: number, y: number, z: number, fx: number, fy: number, fz: number, nx: number, ny: number, nz: number, ex: number, ey: number, ez: number, knuten: number) { skrivArm(this.Q, i, _g.set(x, y, z), handmot(_d.set(fx, fy, fz), _f.set(nx, ny, nz), i, _q), _p.set(ex, ey, ez), knuten, 0.3) }
  /** Handen runt något: punkten, tummens riktning. */
  private hall(i: number, x: number, y: number, z: number, fx: number, fy: number, fz: number, r: number, din = 0.42, dy = 0.1) { const s = i ? -1 : 1; grepp(this.Q, i, _g.set(x, y, z), _f.set(fx, fy, fz), _d.set(-s * din, dy, 0.9), _p.set(s * 0.75, -0.9, -0.05), r) }

  armar(P: Pose, B: Skelett['bal'], dt: number) {
    const { w, p, Q, t, egen: e, barn } = this, b = B.pBrost, ute = w[G.bara], tand = w[G.tand], ledig = 1 - max(ute, tand)
    const glasvikt = barn ? 0 : w[G.glas], jubel = w[G.jubel], kram = w[G.kram], klirr = this.fest.klirr, gung = brus(t * 0.6, 21 + p.nr), krok = w[G.krok] * (1 - w[G.boj])
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, A = B.axel[i], hallerGlas = !barn && i === this.glas, hallerBloss = i === this.blosshand, bl = hallerBloss ? w[G.bloss] : 0
      if (!hallerGlas) {
        // Den fria handen: i fickan, runt den andra armbågen, eller med i pratet
        if (w[G.fickor] > 0.002) { this.hand(i, s * 0.168, 1.065 + 0.004 * gung, 0.055, -s * 0.38, -0.85, 0.3, -s, 0, -0.3, s * 0.9, 0.1, -0.8, 0.2); this.lager(P, i, w[G.fickor]) }
        if (w[G.frusen] > 0.002) {
          if (barn) this.hand(i, s * 0.05, b.y - 0.02 + s * 0.02 * sin(t * 9), 0.27 + s * 0.012, -s * 0.5, 0.65, 0.4, -s, 0, 0, s * 0.8, -0.8, -0.1, 0.25) // gnuggar händerna
          else this.hand(i, -s * 0.05, b.y - 0.125, 0.25, -s, 0.06, 0.12, 0, 0, -1, s * 0.75, -0.75, 0.1, 0.35)
          this.lager(P, i, w[G.frusen])
        }
        if (w[G.prata] > 0.002 && !bl) { const a = brus(t * 1.1, 31 + p.nr), c = brus(t * 1.7, 41 + p.nr); friArm(Q, B, i, 0.34 + 0.22 * a, 0.24 + 0.06 * c, 1.35 + 0.42 * c, 0.28, 0.15 + 0.1 * a, -0.5 + 0.5 * a); this.lager(P, i, w[G.prata] * mjuk(-0.35, 0.05, brus(t * 0.42, 51 + p.nr))) }
        // Han håller om henne, och hon har handen mot hans jacka: han står snett bakom, så bakom honom når hon inte
        if (krok > 0.002) { p.nr === 7 ? this.hand(i, s * 0.3, 1.06, 0.12, s, 0.4, -0.1, 0, 0, -1, s * 0.1, -1, 0, 0.25) : this.hand(i, s * (0.36 + 0.05 * e[0]), 1.17, -0.17, s * 0.9, -0.1, 0.25, 0, 0, 1, s * 0.3, -0.6, -0.8, 0.25); this.lager(P, i, krok) }
        if (w[G.klappa] > 0.002) { const k = abs(sin(t * TAU * 1.9)); this.hand(i, s * (0.035 + 0.1 * k), b.y + 0.02, 0.3, -s * 0.25, 0.6, 0.75, -s, 0.1, 0, s * 0.8, -0.8, 0, 0.05); this.lager(P, i, w[G.klappa]) }
      } else if (glasvikt > 0.002) {
        // Glaset framför bröstet, och lite olika högt hos var och en
        _g.set(s * (0.1 + 0.05 * e[1]), -0.08 + 0.09 * e[2] + 0.012 * gung, 0.3 + 0.03 * e[3]).applyQuaternion(B.qBrost).add(b)
        this.hall(i, _g.x, _g.y, _g.z, 0.05 * gung, 1, 0.06 * gung, 0.012); this.lager(P, i, glasvikt)
        if (w[G.skal] > 0.002) { // upp i ögonhöjd, in till de andras och tillbaka
          this.hit(p.skal.x, p.skal.y, p.skal.z, _u); _g.set(s * 0.1, 1.45, 0.4).lerp(_u, mjuk(0, 1, klirr))
          const lut = 0.22 * klirr; this.hall(i, _g.x, _g.y - 0.07, _g.z, 0, 1, lut, 0.012, 0.3); this.lager(P, i, w[G.skal])
        }
        if (w[G.dricka] > 0.002) {
          const tipp = -0.5 - 0.65 * mjuk(0.4, 1, w[G.dricka]), c = cos(tipp), n = sin(tipp)
          B.pahuvud(0, 1.5945, 0.1, _u); _u.y += -0.106 * c - 0.0235 * n; _u.z += -0.106 * n + 0.0235 * c - 0.006
          this.hall(i, _u.x, _u.y, _u.z, 0, c, n, 0.012); this.lager(P, i, w[G.dricka])
        }
      }
      // Med båda händerna
      const arm = hallerGlas ? 1 : 1 - krok // paret går arm i arm: de jublar med glaset, för den andra armen har de runt varandra
      if (jubel * arm > 0.002) {
        const h = 0.44 + 0.05 * sin(t * 7.3 + i * 1.9 + p.nr), ut = 0.2 + 0.05 * sin(t * 4.1 + i + p.nr)
        if (hallerGlas) this.hall(i, A.x + s * ut * 0.8, A.y + h - 0.06, A.z + 0.2, 0, 1, 0.05, 0.012, 0.2, 0.3); else this.hand(i, A.x + s * ut, A.y + h, A.z + 0.1, s * 0.3, 1, 0.12, -s * 0.3, 0, 1, s, -0.2, -0.3, e[i] > 0.5 ? 0.95 : 0.15)
        this.lager(P, i, jubel * arm)
      }
      if (w[G.rakna] * arm > 0.002 && !hallerGlas) { const k = this.puls(); this.hand(i, A.x + s * 0.12, A.y + 0.14 + 0.29 * k, A.z + 0.27 - 0.13 * k, s * 0.1, 1, 0.15 - 0.3 * k, -s * 0.5, 0, 1, s * 0.8, -0.7, -0.2, 0.95); this.lager(P, i, w[G.rakna] * arm) }
      if (kram > 0.002 && p.par) {
        this.hit(p.par.x, 0, p.par.z, _u)
        // Runt den andra: händerna ligger utanpå jackan med fingrarna mot ryggen, och glaset hålls bredvid. En rak arm hade gått tvärs genom den andra
        const y = i ? 1.13 : 1.33
        if (hallerGlas) this.hall(i, _u.x + s * 0.31, y, _u.z + 0.04, 0, 1, 0, 0.012, 1, 0); else if (i) this.hand(i, _u.x + s * 0.27, y, _u.z, -s * 0.45, 0.12, 1, -s, 0, -0.3, s, -0.1, -0.05, 0.2)
        else this.hand(i, _u.x + 0.28, 1.3, _u.z + 0.08, -0.8, -0.1, 0.6, -0.7, 0, -0.7, 1, -0.7, 0, 0.2)
        this.lager(P, i, kram)
      }
      if (w[G.oron] > 0.002) {
        if (hallerBloss && w[G.bloss] > 0.3) this.hall(i, A.x + s * 0.34, 1.18, 0.34, s * 0.6, 0.7, 0.45, 0.003); else { B.pahuvud(s * 0.105, 1.6, -0.005, _u); this.hand(i, _u.x + s * 0.01, _u.y, _u.z + 0.005, -s * 0.12, 1, -0.05, -s, 0, 0, s, -0.35, 0.25, 0.12) }
        this.lager(P, i, w[G.oron])
      }
      if (w[G.peka] > 0.002 && i === this.pekhand) {
        this.hit(p.peka.x, p.peka.y, p.peka.z, _u); _u.sub(A).normalize()
        const vikt = w[G.peka] * mjuk(-0.6, -0.15, _u.x * s) * mjuk(-0.2, 0.25, _u.z) // inte tvärs över ansiktet, och inte bakåt
        if (bl > 0.3) grepp(Q, i, _g.copy(A).addScaledVector(_u, 0.6), _f.copy(_u).add(_p.set(0, 0.35, 0)), _d.set(-s * 0.3, -0.4, 1), _p.set(s * 0.6, -0.8, 0), 0.003)
        else this.hand(i, A.x + _u.x * 0.54, A.y + _u.y * 0.54, A.z + _u.z * 0.54, _u.x, _u.y, _u.z, -s * 0.4, -1, 0, s * 0.6, -0.8, 0, 0.34)
        this.lager(P, i, vikt)
      }
      if (bl > 0.002 && !(w[G.peka] > 0.3 && i === this.pekhand)) this.blosset(P, i, bl * (1 - w[G.oron]) * (1 - w[G.rakna]), dt, A)
      // Lådan bärs mot magen och ställs ner i snön framför fötterna
      if (ute > 0.002) { this.ladan(_u); this.hand(i, _u.x + s * 0.158, _u.y - 0.02, _u.z - 0.07, -s * 0.12, -0.1, 1, -s, 0.1, 0, s * 0.85, -0.6, -0.4, 0.12); this.lager(P, i, ute) }
      if (tand > 0.002) {
        // Tändaren mot stubinen i höger hand, den andra vilar på knät
        if (i) this.hand(i, -0.1, 0.2 + 0.006 * sin(t * 11), HOSB - 0.17, 0.15, -0.5, 0.85, 0.9, 0.2, 0, -0.8, -0.3, -0.2, 0.75); else this.hand(i, 0.225, 0.535, 0.17, 0.05, -0.25, 0.9, 0, -1, -0.25, 0.9, 0.2, -0.4, 0.3)
        this.lager(P, i, tand)
      }
    }
    // Det som sitter i händerna följer med
    P[I.muggS] = glasvikt > 0.5 && ledig > 0.5 ? 1 : 0
    if (P[I.muggS]) { iHanden(P, B, this.glas, 0.012, _g, _f); laggMugg(P, _g, 0); _q.setFromUnitVectors(_u.set(0, 1, 0), _f).toArray(P, I.mugg + 3) }
    P[I.skyffelS] = 0; P[I.last] = 0
    if (this.fest.bar && this.fest.arende?.vem === p) { // lådan hänger i skyffelns ben, så att inget extra ben behövs
      this.ladan(_u); P[I.skyffel] = _u.x - SKYFFEL.blad[0]; P[I.skyffel + 1] = _u.y - SKYFFEL.blad[1]; P[I.skyffel + 2] = _u.z - SKYFFEL.blad[2]
      P[I.skyffel + 3] = P[I.skyffel + 4] = P[I.skyffel + 5] = 0; P[I.skyffel + 6] = 1; P[I.last] = 1
    } else {
      iHanden(P, B, this.blosshand, 0.003, _g, _f); _g.toArray(P, I.skyffel); _q.setFromUnitVectors(_z, _f).toArray(P, I.skyffel + 3)
      P[I.skyffelS] = p.bloss > 0 ? 1 : 0
      this.trad.copy(_f); this.spets.copy(_g).addScaledVector(_f, lin(0.07, BLOSS, klamp(p.bloss)))
    }
  }
  /** Lådans mitt: vid magen, eller på väg ner mot marken när han hukar sig. */
  private ladan(ut: Vector3) { const n = mjuk(0.15, 0.97, this.w[G.boj]); return ut.set(0, lin(0.99, (LADA.h / 2 - 0.02) / this.p.skala, n), lin(0.36, HOSB, n)) }

  private blosset(P: Pose, i: number, w: number, dt: number, A: Vector3) {
    const s = i ? -1 : 1, t = this.t, V = this.vev, { egen: e, p } = this
    this.fas += dt * (V[2] > V[1] ? 0.72 : 1.18 + 0.2 * e[0])
    const a = this.fas * TAU * (e[1] > 0.5 ? 1 : -1), L = V[0] + V[1] + V[2] + V[3] || 1
    // Fyra sätt att föra det, vägda mot varandra så att bytet blir en rörelse och inte ett hopp
    let x = 0, y = 0, z = 0, fx = 0, fy = 0, fz = 0
    const lagg = (k: number, px: number, py: number, pz: number, qx: number, qy: number, qz: number) => { const n = V[k] / L; x += px * n; y += py * n; z += pz * n; fx += qx * n; fy += qy * n; fz += qz * n }
    lagg(0, s * 0.2 + 0.02 * brus(t * 0.7, 61 + p.nr), 1.2 + 0.03 * brus(t * 0.9, 67 + p.nr), 0.43, s * 0.22, 0.8, 0.62)
    lagg(1, s * 0.27 + 0.14 * cos(a), 1.38 + 0.14 * sin(a), 0.43, 0.8 * cos(a), 0.8 * sin(a), 0.72)
    lagg(2, s * 0.17 + 0.22 * sin(a), 1.35 + 0.1 * sin(a * 2), 0.44, 0.75 * sin(a + 0.25), 0.25 + 0.55 * sin(a * 2 + 0.25), 0.72)
    lagg(3, A.x + s * 0.12 + 0.07 * sin(t * 2.3), A.y + 0.45 + 0.03 * sin(t * 3.1), 0.2, s * 0.15 + 0.42 * sin(t * 2.3 - 0.4), 1, 0.25)
    // När glasen möts hålls blosset högt, över de andras huvuden
    const u = this.w[G.skal]; if (u > 0.002) { x = lin(x, A.x + s * 0.17, u); y = lin(y, A.y + 0.43, u); z = lin(z, 0.12, u); fx = lin(fx, s * 0.3, u); fy = lin(fy, 1, u); fz = lin(fz, 0.05, u) }
    this.hall(i, x, y, z, fx, fy, fz, 0.003, 0.32, -0.15); this.lager(P, i, w)
  }
}
/** Så långt framför fötterna lådan står, i kroppens mått för honom som tänder. */
const HOSB = 0.6
/** Tändarens låga vid fingrarna på den som sitter på huk vid lådan. */
export const LAGAN = [-0.065, 0.265, HOSB - 0.07] as const
