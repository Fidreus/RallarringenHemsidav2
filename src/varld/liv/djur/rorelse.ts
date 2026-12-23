/**
 * Hur djuren rör sig. En hållning är en rad siffror (höjd, lutning, halsens vinkel, svansens båge ...) som var och en glider mjukt mot sitt mål.
 * Tassarna sätts i marken och står kvar där medan kroppen går över dem, benen räknas ut efteråt (knä och armbåge). Därför glider inga fötter,
 * oavsett fart och sväng. Allt i djurets ram: x åt vänster, y upp, z framåt. Inga nya objekt skapas medan det rör sig.
 */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { slump } from '../../slump'
import type { Hallning, Rorelse } from '../typer'
import { B, SVANSLED, type Leder, type P3 } from './kropp'
import type { Utseende } from './utseende'

const { abs, asin, atan2, cos, exp, floor, hypot, max, min, sin, sqrt, PI } = Math, TAU = PI * 2
const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const mjuk = (a: number, b: number, v: number) => { const t = klamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mot = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - exp(-k * dt))
const brak = (v: number) => v - floor(v)

/**
 * Hållningens siffror. Längder i andelar av kroppen, vinklar i radianer.
 * hojd = höften mot marken (1 = stående), fram = höften i längsled, lut = ryggens lutning (+ = bringan upp), bakv och brostv = bäckenets och bringans egen vinkel,
 * krok = ryggen välvd uppåt, kort = ihopdragen rygg, hals = halsens höjd (0 = rakt fram, 1,57 = rakt upp), nick = nosen uppåt,
 * ff fi bf bi = tassarnas plats framåt och brett isär (fram, bak), has = mellanfotens vinkel mot marken, svans = roten uppåt, skrok = böjen per led, ssida = åt sidan per led,
 * ora = bakåtstrukna, lock = slutna ögon, armb och kna = utåt.
 */
const S0 = { hojd: 1, fram: 0, lut: 0, bakv: 0, brostv: 0, krok: 0, kort: 1, hals: 0.55, nick: 0, ff: 0, fi: 1, bf: 0, bi: 1, has: 1.12, svans: -0.75, skrok: 0.1, ssida: 0, ora: 0, lock: 0, armb: 0.12, kna: 0.25 }
type Siffror = typeof S0
const NAMN = Object.keys(S0) as (keyof Siffror)[], N = Object.fromEntries(NAMN.map((n, i) => [n, i])) as Record<keyof Siffror, number>
const rad = (bas: Siffror, o: Partial<Siffror> = {}) => { const s = { ...bas, ...o }; return Float32Array.from(NAMN, (n) => s[n]) }
type Slag = 'sta' | 'ga' | 'spring' | 'smyg' | 'sitt' | 'ligg' | 'tvatta' | 'boj' | 'skjut' | 'spana' | 'sittspana'

function hallningar(u: Utseende): Record<Slag, Float32Array> {
  const lagsvans = u.pals.svans > 0.03, tung = mjuk(0.055, 0.09, u.matt.tjock) // en tjock katt kan inte sjunka lika djupt
  const s = { ...S0, svans: lagsvans ? -0.98 : -0.7, skrok: lagsvans ? 0.17 : 0.26 }, sitt = { ...s, hojd: 0.5 + tung * 0.04, fram: -0.05, lut: 0.76, kort: 0.8, bakv: 0.22, brostv: -0.12, krok: 0.05, hals: 1.05, ff: -0.36, fi: 0.8, bf: 0.34, bi: 1.3, has: 0.16, svans: -0.9, skrok: 0.05, ssida: 0.52, kna: 0.55 }
  return {
    sta: rad(s), ga: rad(s, { hojd: 0.97, hals: u.gang.huvud, nick: -0.06, fi: 0.75, bi: 0.8 }), spring: rad(s, { hojd: 0.93, hals: 0.32, svans: 0.05, skrok: 0.02, ora: 0.35, fi: 0.8, bi: 0.8 }), smyg: rad(s, { hojd: 0.74, lut: -0.05, hals: 0.12, nick: 0.03, svans: -0.45, skrok: 0.1, ora: 0.15, armb: 0.3, fi: 0.8 }),
    sitt: rad(sitt), ligg: rad(s, { hojd: 0.31 + tung * 0.25, lut: -0.02, krok: 0.06, hals: 0.85, ff: 0.4, fi: 0.8, bf: 0.42, bi: 1.45, has: 0.12, svans: -0.75, skrok: 0.06, ssida: 0.5, lock: 0.3, armb: 0.35, kna: 0.7 }), tvatta: rad(sitt, { hals: 0.75, nick: -0.5, lock: 0.5 }),
    boj: rad(s, { hojd: 1.08, lut: -0.42 + tung * 0.1, brostv: 0.12, kort: 1.05, krok: -0.03, hals: 0.75, nick: 0.12, ff: 0.58, svans: 0.9, skrok: 0.12, ora: 0.4, lock: 0.7 }), skjut: rad(s, { hojd: 1.05, krok: 0.26, kort: 0.86, ff: -0.12, bf: 0.1, hals: 0.1, nick: -0.25, svans: 0.7, skrok: -0.15, lock: 0.4 }),
    spana: rad(s, { hojd: 1.02, hals: 0.9, nick: 0.03, ora: -0.12 }), sittspana: rad(sitt, { hals: 1.25, ora: -0.12 })
  }
}

/** När tassen sätts i, som andel av steget: fram v, fram h, bak v, bak h. Skritt: höger bak, höger fram, vänster bak, vänster fram. */
const TAKT = { skritt: [0.75, 0.25, 0.5, 0], trav: [1, 0.5, 0.5, 0], galopp: [0.6, 0.47, 0.13, 0] }

interface Ben { fram: boolean; sida: number; b0: number; rot: Vector3; topp: Vector3; vila: Vector3; l1: number; l2: number; q1: Quaternion; q2: Quaternion; upp: Vector3 } // rot = fästets ben i vila, upp = leden över tassen räknat från trampdynan
const v3 = (p: P3) => new Vector3(...p)
const _d = new Vector3(), _p = new Vector3(), _u = new Vector3(), _w = new Vector3(), _n = new Vector3(), _e = new Vector3(), _s = new Vector3(), _m = new Vector3(), _t = new Vector3(), _bak = new Vector3(), _brost = new Vector3(), _hals = new Vector3(), _huvud = new Vector3(), _pol = new Vector3()
const _q = new Quaternion(), _q2 = new Quaternion(), _qb = new Quaternion(), _qc = new Quaternion(), _qh = new Quaternion(), _q1a = new Quaternion(), _q1b = new Quaternion(), _bas = new Matrix4(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)
/** Vridning ur gir (åt vänster), nick (nosen upp) och rull. */
function vrid(q: Quaternion, gir: number, nick: number, rull: number) {
  q.setFromAxisAngle(Y, gir)
  if (nick) q.multiply(_q2.setFromAxisAngle(X, -nick))
  if (rull) q.multiply(_q2.setFromAxisAngle(Z, rull))
  return q
}
const ram = (u: Vector3, n: Vector3, ut: Quaternion) => ut.setFromRotationMatrix(_bas.makeBasis(u, n, _t.crossVectors(u, n)))

export class Spel {
  readonly mat = new Float32Array(B.antal * 16)
  /** Där skuggan och kameran har kroppens mitt. */
  private pos: Record<Slag, Float32Array>
  private x = new Float32Array(NAMN.length)
  private v = new Float32Array(NAMN.length)
  private mal = new Float32Array(NAMN.length)
  private ben: Ben[]
  private fx = new Float32Array(4); private fz = new Float32Array(4); private fy = new Float32Array(4); private fp = new Float32Array(4)
  private ax = new Float32Array(4); private az = new Float32Array(4); private steg = new Float32Array(4).fill(-1)
  private takt = Float32Array.from(TAKT.skritt)
  private fas = 0; private tid = 0; private hallit = 0; private slag: Slag = 'sta'; private satt = false; private gick = false
  private galopp = 0; private trav = 0; private iver = 0; private svang = 0; private fart = 0
  private gir = 0; private girv = 0; private nick = 0; private nickv = 0; private slicka = 0; private torka = 0
  private blunda = 2; private blund = 0; private snegla = 1; private snegel = 0; private snegelNick = 0; private orav = 3; private ryck = [0, 0]; private ryckt = 0; private lag = 0; private lagv = 0; private rest = 0; private spand = 0; private ding = 0; private dingv = 0; private dingx = 0; private dingxv = 0
  private rnd: () => number
  private vb: Vector3[]
  private a0: number; private ls: number; private e0: number; private h0: number; private sidan: number

  constructor(private u: Utseende, private L: Leder, fro: number) {
    this.rnd = slump(fro)
    this.pos = hallningar(u)
    this.x.set(this.pos.sta)
    this.vb = L.ben.map(v3)
    const b = this.vb[B.bak], c = this.vb[B.brost]
    this.a0 = atan2(c.y - b.y, c.z - b.z); this.ls = hypot(c.y - b.y, c.z - b.z)
    this.e0 = atan2(this.vb[B.huvud].y - this.vb[B.hals].y, this.vb[B.huvud].z - this.vb[B.hals].z)
    this.sidan = fro % 2 ? 1 : -1
    const gor = (fram: boolean, sida: number, b0: number, S: P3, E: P3, W: P3, F: P3): Ben => {
      const s = v3(S), e = v3(E), w = v3(W), u1 = e.clone().sub(s).normalize(), u2 = w.clone().sub(e).normalize(), n = new Vector3().crossVectors(w.clone().sub(s), e.clone().sub(s)).normalize()
      return { fram, sida, b0, rot: s.clone().sub(this.vb[fram ? B.brost : B.bak]), topp: s, vila: v3(F), l1: e.distanceTo(s), l2: w.distanceTo(e), q1: ram(u1, n, new Quaternion()).invert(), q2: ram(u2, n, new Quaternion()).invert(), upp: w.clone().sub(v3(F)) }
    }
    this.ben = [...L.fram.map((l, i) => gor(true, i ? -1 : 1, i ? B.framH : B.framV, l.S, l.E, l.W, l.F)), ...L.bak.map((l, i) => gor(false, i ? -1 : 1, i ? B.bakH : B.bakV, l.H, l.K, l.A, l.F))]
    this.h0 = atan2(this.ben[2].upp.y, -this.ben[2].upp.z)
    this.ben.forEach((l, i) => { this.fx[i] = l.vila.x; this.fz[i] = l.vila.z })
    this.uppdatera(0, { fart: 0, svang: 0, hallning: 'sta', blick: [0, 0] })
  }

  /** Reser svansen rakt upp: den kommer mot någon den känner. */
  hej = false

  /** Ställer allt genast i läge, utan övergång. */
  hoppa(r: Readonly<Rorelse>, sekunder = 3) { for (let i = 0; i < sekunder * 60; i++) this.uppdatera(1 / 60, r) }

  private valj(h: Hallning, fart: number, dt: number): Slag {
    const gar = abs(fart) > 0.04
    let s: Slag = h === 'smyg' || h === 'sitt' || h === 'ligg' ? h : h === 'spring' && gar ? 'spring' : h === 'tvatta' ? 'tvatta' : h === 'spana' ? (this.satt ? 'sittspana' : 'spana') : 'sta'
    if (gar && s !== 'smyg') s = s === 'spring' ? 'spring' : 'ga'
    if (h === 'stracka' && !gar) { const t = this.hallit % 7; s = t < 2.6 ? 'boj' : t < 4.8 ? 'skjut' : 'sta' }
    if (s === 'sitt' || s === 'ligg' || s === 'tvatta') this.satt = true
    else if (s !== 'sittspana') this.satt = false
    this.hallit = h === this.forra ? this.hallit + dt : 0
    this.forra = h
    return s
  }
  private forra: Hallning = 'sta'

  uppdatera(dt: number, r: Readonly<Rorelse>) {
    dt = min(dt, 0.05)
    const { u, x, v, mal, vb, ben, fx, fz, fy, fp, steg, L } = this, m = u.matt, b = m.ben, k = m.kropp, fart = r.fart, gar = abs(fart) > 0.04
    this.tid += dt
    const s = (this.slag = this.valj(r.hallning, fart, dt)), t = this.tid
    this.fart = mot(this.fart, fart, 12, dt); this.svang = mot(this.svang, klamp(r.svang, -3, 3), 8, dt); this.iver = mot(this.iver, gar ? 1 : 0, 7, dt)

    // Hållningen: varje siffra är en fjäder utan översving
    mal.set(this.pos[s])
    const om = gar ? 10 : s === 'ligg' || s === 'boj' ? 5.5 : 7.5
    for (let i = 0; i < mal.length; i++) { v[i] += ((mal[i] - x[i]) * om * om - 2 * om * v[i]) * dt; x[i] += v[i] * dt }

    // Gångarten: skritt, trav och galopp glider över i varandra
    const vh = abs(fart) / sqrt(9.81 * b), vill = r.hallning === 'spring' && abs(fart) > 1.4 ? 1 : 0
    this.galopp = mot(this.galopp, vill, 6, dt); this.trav = mot(this.trav, vh > 0.75 ? 1 - vill : 0, 6, dt)
    for (let i = 0; i < 4; i++) this.takt[i] = mix(mix(TAKT.skritt[i], TAKT.trav[i], this.trav), TAKT.galopp[i], this.galopp)
    const langd = b * (0.95 + 1.55 * vh + 0.32 * vh * vh), T = gar ? langd / abs(fart) : 1, andel = min(klamp(0.7 - 0.17 * vh, 0.24, 0.68), (b * (1.06 + this.galopp * -0.2)) / langd)
    if (gar && !this.gick) this.fas = andel + 0.001 // börjar med att lyfta höger bak
    if (gar) this.fas += dt / T
    this.gick = gar

    // Tassarna. Marken rör sig bakåt under djuret
    const dz = -fart * dt, dg = -r.svang * dt, c0 = cos(dg), s0 = sin(dg)
    let lyfta = 0, samst = -1, fel = 0.02
    for (let i = 0; i < 4; i++) if (steg[i] >= 0) lyfta++
    for (let i = 0; i < 4; i++) {
      const l = ben[i], ute = l.fram ? x[N.fi] : x[N.bi], nx = l.vila.x * ute, nz = l.vila.z + (l.fram ? x[N.ff] : x[N.bf]) * k
      const px = fx[i], pz = fz[i] + dz
      fx[i] = px * c0 + pz * s0; fz[i] = -px * s0 + pz * c0
      const p = brak(this.fas - this.takt[i]), hojd = b * 0.15 * (1 + this.galopp * 0.9) * (l.fram ? 1.1 : 0.9)
      if (gar) {
        if (p < andel) { if (steg[i] >= 0) steg[i] = -1; fy[i] = 0; fp[i] = mjuk(0.62, 1, p / andel) * (l.fram ? 0.55 : 0.4) - mjuk(0.12, 0, p / andel) * 0.12 } else {
          if (steg[i] < 0) { this.ax[i] = fx[i]; this.az[i] = fart > 0 ? max(fz[i], nz - (fart * andel * T) / 2 - b * 0.12) : fz[i] } // bilden kan ha missat avstampet när det går fort
          const e = (steg[i] = (p - andel) / (1 - andel)), g = (r.svang * andel * T) / 2, cg = cos(g), sg = sin(g), lx = nx * cg + nz * sg, lz = nz * cg - nx * sg + (fart * andel * T) / 2, m0 = klamp(-fart * T * (1 - andel) * 0.6, -0.75 * b, 0.75 * b), e2 = e * e, e3 = e2 * e
          fz[i] = (2 * e3 - 3 * e2 + 1) * this.az[i] + (e3 - 2 * e2 + e) * m0 + (3 * e2 - 2 * e3) * lz + (e3 - e2) * m0
          fx[i] = mix(this.ax[i], lx, mjuk(0, 1, e)) - l.sida * sin(PI * e) * b * 0.02
          fy[i] = hojd * sin(PI * e ** 0.85) * min(1, vh * 1.6 + 0.35); fp[i] = mix(l.fram ? 0.55 : 0.4, -0.12, mjuk(0.45, 1, e)) + sin(PI * min(1, e * 1.35)) * (l.fram ? 0.75 : 0.45)
        }
      } else if (steg[i] >= 0) {
        // Ett eget litet steg till där tassen ska stå
        const e = (steg[i] = min(1, steg[i] + dt / 0.22)), w = mjuk(0, 1, e)
        fx[i] = mix(fx[i], nx, w); fz[i] = mix(fz[i], nz, w)
        fy[i] = sin(PI * e) * b * 0.09; fp[i] = sin(PI * e) * 0.5
        if (e >= 1) { steg[i] = -1; fy[i] = fp[i] = 0 }
      } else {
        fy[i] = fp[i] = 0
        const d = hypot(fx[i] - nx, fz[i] - nz) * (l.fram ? 1.1 : 1)
        if (d > fel) { fel = d; samst = i }
      }
    }
    if (!gar && samst >= 0 && lyfta < (fel > 0.09 ? 2 : 1)) steg[samst] = 0

    // Kroppen gungar i takt med stegen
    const f = this.fas * TAU, iv = this.iver, ga = iv * (1 - this.galopp), gal = iv * this.galopp, tr = this.trav, sv = this.svang * iv
    const gung = ga * b * mix(0.016, 0.045, tr) * sin(2 * f + mix(0.6, 2.2, tr)) + gal * b * (0.03 + 0.085 * sin(f - 0.9)), rullb = ga * 0.055 * sin(f + 0.4), girb = ga * 0.05 * sin(f - 0.6), pitch = gal * 0.17 * sin(f + 1.1), vagg = ga * b * 0.03 * sin(f + 0.5)
    const andas = sin(t * 2.6), vila = 1 - iv, tyngd = sin(t * 0.37 + 1) * vila * 0.006 * (m.tjock / 0.08)
    const lut = this.a0 + x[N.lut] - pitch * 0.4, ls = this.ls * x[N.kort] * (1 + gal * 0.05 * sin(f + 2.4)), kv = x[N.lut] * 0.85
    _bak.set(vagg + tyngd, vb[B.bak].y * x[N.hojd] + gung, vb[B.bak].z + x[N.fram] * k)
    const girk = sv * 0.16
    _brost.set(_bak.x + sin(girk * 0.5) * ls - vagg * 0.7, _bak.y + sin(lut) * ls, _bak.z + cos(lut) * ls)
    vrid(_qb, -girk * 0.6 - girb, kv + x[N.bakv] - pitch, rullb + sv * -0.02)
    vrid(_qc, girk + girb * 0.8, kv + x[N.brostv] + pitch * 0.9, -rullb * 0.8 - sv * 0.035)
    this.skriv(B.bak, _bak, _qb)
    this.skriv(B.brost, _brost, _qc, 1 + andas * 0.006)
    // Ryggen däremellan, som en mjuk kurva med de två ändarnas riktning
    for (let i = 0; i < 2; i++) {
      const e = (i + 1) / 3, e2 = e * e, e3 = e2 * e, h1 = 2 * e3 - 3 * e2 + 1, h2 = e3 - 2 * e2 + e, h3 = 3 * e2 - 2 * e3, h4 = e3 - e2
      _u.set(0, 0, ls * 0.95).applyQuaternion(_qb); _w.set(0, 0, ls * 0.95).applyQuaternion(_qc)
      _p.set(0, 0, 0).addScaledVector(_bak, h1).addScaledVector(_u, h2).addScaledVector(_brost, h3).addScaledVector(_w, h4)
      _p.y += x[N.krok] * k * 0.32 + vb[B.rygg1 + i].y - mix(vb[B.bak].y, vb[B.brost].y, e)
      _q.slerpQuaternions(_qb, _qc, e); if (x[N.krok]) _q.multiply(_q2.setFromAxisAngle(X, (i ? 0.7 : -0.7) * x[N.krok] * 1.4))
      this.skriv(B.rygg1 + i, _p, _q)
      if (i) _q1b.copy(_q); else { _q1a.copy(_q); _m.copy(_p) }
      _d.copy(vb[B.mage]).sub(vb[B.rygg1 + i]).applyQuaternion(_q).add(_p)
      if (i) _s.add(_d).multiplyScalar(0.5); else _s.copy(_d)
    }
    // Magen hänger efter och gungar åt sidorna, och andas
    _s.x += ga * m.tjock * 0.13 * m.mage * sin(f - 0.5); _s.y += ga * m.tjock * 0.06 * sin(2 * f - 0.8)
    _q.slerpQuaternions(_q1a, _q1b, 0.5)
    this.skriv(B.mage, _s, _q, 1 + andas * 0.02 * 1.2, 1 + andas * 0.012)

    this.huvudet(dt, r, f, iv, girk)
    if (L.fast.length) this.dosan(dt, iv, f)
    this.svansen(dt, s, sv, girk + girb, iv, gal, f)

    // Benen
    for (let i = 0; i < 4; i++) this.benet(i, girk)

    // Skuggan följer kroppens mitt och tunnas ut när djuret är i luften
    const dx = _brost.x - _bak.x, dy = hypot(dx, _brost.z - _bak.z)
    _p.set((_bak.x + _brost.x) / 2, 0, (_bak.z + _brost.z) / 2)
    this.skriv(B.mark, _p, _q.setFromAxisAngle(Y, atan2(dx, _brost.z - _bak.z)), 1, 1, mix(0.78, 1, klamp(dy / this.ls)))
    for (let i = 0; i < 4; i++) { _p.set(fx[i], 0, fz[i]); const q = klamp(1 - fy[i] / (b * 0.3), 0.02); this.skriv(B.fot + i, _p, _q.identity(), q, 1, q) }
  }

  private huvudet(dt: number, r: Readonly<Rorelse>, f: number, iv: number, girk: number) {
    const { x, vb, u, rnd } = this, tv = this.slag === 'tvatta'
    // Egna små blickar när ingen bett den titta åt något håll
    if ((this.snegla -= dt) < 0) { this.snegla = 1.4 + rnd() * 3.5; const a = r.hallning === 'spana' ? 0.12 : iv > 0.5 ? 0.3 : 0.55; this.snegel = (rnd() * 2 - 1) * a; this.snegelNick = (rnd() - 0.4) * 0.22 }
    const egen = tv ? 0 : 1 - klamp((abs(r.blick[0]) + abs(r.blick[1])) * 4) * 0.8, w = this.torka, vill = klamp(r.blick[0] * (tv ? 0.1 : 1) + this.snegel * egen + this.svang * iv * 0.22, -1.35, 1.35) - w * 0.3, villn = klamp(r.blick[1] * (tv ? 0.1 : 1) + this.snegelNick * egen, -0.7, 0.8)
    const om = 8.5
    this.girv += ((vill - this.gir) * om * om - 2 * om * this.girv) * dt; this.gir += this.girv * dt
    this.nickv += ((villn - this.nick) * om * om - 2 * om * this.nickv) * dt; this.nick += this.nickv * dt
    // Tvätten: slickar tassen några gånger och drar den sedan över örat
    this.slicka = mot(this.slicka, tv && this.hallit > 0.7 ? 1 : 0, 5, dt)
    const c = (this.hallit - 0.7) % 7.2, stryk = tv && c > 3.6 ? 1 : 0
    this.torka = mot(this.torka, stryk, 6, dt)
    const slick = this.slicka * (1 - this.torka) * sin(this.tid * 13), gung = sin(((c - 3.6) / 1.2) * TAU) * this.torka
    const en = x[N.hals] + this.nick * 0.35 + iv * 0.035 * sin(2 * f + 1.2) + slick * 0.02 - w * 0.12, gn = girk + this.gir * 0.42
    _hals.copy(vb[B.hals]).sub(vb[B.brost]).applyQuaternion(_qc).add(_brost)
    vrid(_q, gn, en - this.e0, 0)
    this.skriv(B.hals, _hals, _q)
    _huvud.copy(vb[B.huvud]).sub(vb[B.hals]).applyQuaternion(_q).add(_hals)
    vrid(_qh, girk * 0.6 + this.gir, x[N.nick] + this.nick * 0.9 + iv * 0.03 * sin(2 * f + 2.4) + slick * 0.13 - w * 0.12 + gung * 0.12, sin(this.tid * 0.61) * 0.03 * (1 - iv) - this.gir * 0.06 - w * 0.42)
    this.skriv(B.huvud, _huvud, _qh)
    // Blinkar: kort och kvickt, eller långsamt och nöjt när katten sitter still
    if ((this.blunda -= dt) < -this.blund) { this.blund = iv < 0.1 && rnd() < 0.3 ? 1.1 : 0.19; this.blunda = this.blund + 1.5 + rnd() * 4.5 }
    const bl = this.blunda < 0 ? sin((PI * -this.blunda) / this.blund) ** 0.6 : 0, slut = klamp(max(max(x[N.lock], u.kisar), bl))
    _p.copy(vb[B.lock]).sub(vb[B.huvud]).applyQuaternion(_qh).add(_huvud)
    this.skriv(B.lock, _p, _q.copy(_qh).multiply(_q2.setFromAxisAngle(X, slut * 1.18)))
    // Öronen vrids åt det håll den lyssnar, och rycker till ibland
    if ((this.orav -= dt) < 0) { this.orav = 1.2 + rnd() * 5; this.ryckt = rnd() < 0.5 ? 0 : 1; this.ryck[this.ryckt] = 1 }
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, ry = (this.ryck[i] = mot(this.ryck[i], 0, 7, dt)), bak = x[N.ora], lyss = klamp(this.gir * s * -0.5, -0.4, 0.5) + ry * 0.4 * sin(this.tid * 40), led = i ? B.oraH : B.oraV
      _p.copy(vb[led]).sub(vb[B.huvud]).applyQuaternion(_qh).add(_huvud)
      _q.copy(_qh).multiply(_q2.setFromAxisAngle(Y, s * (lyss + max(0, bak) * 0.7))).multiply(_q2.setFromAxisAngle(X, -bak * 0.75 - ry * 0.12 - w * (i ? 0.5 : 0))).multiply(_q2.setFromAxisAngle(Z, -s * max(0, bak) * 0.35))
      this.skriv(led, _p, _q)
    }
  }

  /** Det som sitter i halsbandet. En dosa följer halsen, en bricka hänger rakt ner, dinglar i takt med stegen och vilar mot bringan när katten sitter. */
  private dosan(dt: number, iv: number, f: number) {
    const { vb, u, L } = this, m = this.mat, r = vb[B.sak], d = u.hange!.slag === 'bricka'
    let px = 0, py = 0, pz = 0, vs = 0
    for (const [i, v] of L.fast) { const o = i * 16; px += v * (m[o] * r.x + m[o + 4] * r.y + m[o + 8] * r.z + m[o + 12]); py += v * (m[o + 1] * r.x + m[o + 5] * r.y + m[o + 9] * r.z + m[o + 13]); pz += v * (m[o + 2] * r.x + m[o + 6] * r.y + m[o + 10] * r.z + m[o + 14]); vs += v }
    _p.set(px / vs, py / vs, pz / vs)
    if (d) {
      this.dingv += ((iv * 0.5 * sin(2 * f) - this.ding) * 160 - 5 * this.dingv) * dt; this.ding += this.dingv * dt
      this.dingxv += ((iv * 0.35 * sin(f) - this.svang * iv * 0.2 - this.dingx) * 160 - 5 * this.dingxv) * dt; this.dingx += this.dingxv * dt
      _u.set(0, u.matt.ben, 0.36 * u.matt.kropp + 1.15 * u.matt.tjock + u.pals.krage).sub(vb[B.brost]).applyQuaternion(_qc).add(_brost)
      vrid(_q, this.gir * 0.35, max(this.ding * 0.6, atan2(_u.z - _p.z, max(0.01, _p.y - _u.y))), this.dingx)
    } else { _q.setFromRotationMatrix(_bas.fromArray(m, B.hals * 16)); _q2.setFromRotationMatrix(_bas.fromArray(m, B.huvud * 16)); _q.slerp(_q2, 0.4) }
    this.skriv(B.sak, _p, _q)
  }

  private svansen(dt: number, s: Slag, sv: number, girk: number, iv: number, gal: number, f: number) {
    const { x, vb, u, L } = this, l = L.svansled, lagst = 0.012 + u.pals.svans * 0.32, t = this.tid
    // Släpar efter i svängarna
    this.lagv += ((-sv * 0.2 - this.lag) * 30 - 7 * this.lagv) * dt; this.lag += this.lagv * dt
    // Rakt upp när den hälsar. När den spanar rycker det i spetsen
    this.rest = mot(this.rest, this.hej && (s === 'ga' || s === 'sta') ? 1 : 0, 2.6, dt); this.spand = mot(this.spand, s === 'spana' || s === 'sittspana' || s === 'smyg' ? 1 : 0, 3, dt)
    const rest = mjuk(0, 1, this.rest), ryck = this.spand * max(0, sin(t * 0.9) * 1.6 - 0.5) * sin(t * 7)
    _p.copy(vb[B.svans]).sub(vb[B.bak]).applyQuaternion(_qb).add(_bak)
    // Vågen går utåt i svansen, och toppen rör sig mest
    for (let i = 0; i < SVANSLED; i++) {
      const a = i / (SVANSLED - 1)
      let el = x[N.svans] + x[N.skrok] * i + 0.05 * sin(t * 0.8 - i * 0.6) * (1 - iv * 0.5) + iv * 0.06 * sin(2 * f - i * 0.7) + gal * 0.22 * sin(f - i * 0.5 + 2)
      if (rest > 0) el = mix(el, 1.46 + (i > 3 ? (i - 3) * 0.16 : 0) + 0.03 * sin(t * 1.7 - i), rest)
      const gir = girk * -0.6 + this.lag * (0.6 + i * 0.35) + this.sidan * x[N.ssida] * (i * 0.85 + 1.4) + iv * 0.09 * sin(f - i * 0.75) + (ryck * a * a * 0.4 + (1 - iv) * a * a * 0.3 * sin(t * 1.3 + 0.6 * sin(t * 0.47)))
      const ner = asin(klamp((lagst - _p.y) / l, -1, 1)); if (el < ner && el > -2) el = ner // ligger på marken
      vrid(_q, gir, -el, 0)
      this.skriv(B.svans + i, _p, _q)
      _p.add(_d.set(0, 0, -l).applyQuaternion(_q))
    }
  }

  private benet(i: number, girk: number) {
    const { x, fx, fy, fz, fp, u } = this, l = this.ben[i], b = u.matt.ben, fram = l.fram, g = girk * (fram ? 0.8 : -0.4), h = u.matt.huvud
    _s.copy(l.rot).applyQuaternion(fram ? _qc : _qb).add(fram ? _brost : _bak)
    let pitch = fp[i]
    const tassy = l.vila.y + fy[i], dz = fz[i] - _s.z
    if (fram) { _s.z += klamp(dz * 0.24, -0.16 * b, 0.16 * b); _s.y += b * 0.035 * (steglyft(this.steg[i])) } else pitch = x[N.has] - this.h0 + pitch * 0.75 + klamp(((l.vila.z - this.vb[B.bak].z) + _bak.z - fz[i]) / b, -0.4, 0.7) * 0.75 * mjuk(0.5, 0.9, x[N.hojd])
    vrid(_q, g + l.sida * 0.06, -pitch, 0)
    _w.copy(l.upp).applyQuaternion(_q).add(_t.set(fx[i], tassy, fz[i]))
    // Tvätten lyfter höger framtass till munnen och för den över örat
    const tv = fram && l.sida < 0 ? this.slicka : 0
    if (tv > 0.001) {
      const c = brak((this.hallit - 4.3) / 1.2), e = this.torka, y = mix(-0.024, mix(0.05, -0.012, mjuk(0.15, 0.8, c)), e), z = mix(0.037, mix(-0.002, 0.056, mjuk(0.1, 0.85, c)), e) + sin(this.tid * 13) * 0.003, xx = mix(-0.006, -0.03, e)
      _u.set(xx * h, (y - 0.004) * h, (z + 0.034) * h).applyQuaternion(_qh).add(_huvud); _u.y -= 0.03
      _w.lerp(_u, mjuk(0, 1, tv)); pitch = mix(pitch, -1.25 - e * 0.4, tv); vrid(_q, g + e * 0.5, -pitch, 0)
    }
    // Två ben och en led: var hamnar armbågen eller knät?
    _d.copy(_w).sub(_s)
    const L = max(_d.length(), 1e-4), l1 = l.l1, l2 = l.l2, a = klamp((l1 * l1 - l2 * l2 + L * L) / (2 * L), -l1, l1), hh = sqrt(max(0, l1 * l1 - a * a))
    _d.divideScalar(L)
    if (fram) _pol.set(l.sida * x[N.armb], 0.05 + tv * -0.6, -1); else _pol.set(l.sida * x[N.kna], 0.1 + x[N.kna], 1)
    _p.copy(_pol).addScaledVector(_d, -_pol.dot(_d)).normalize()
    _e.copy(_s).addScaledVector(_d, L > l1 + l2 ? (L * l1) / (l1 + l2) : a).addScaledVector(_p, hh)
    _e.y = max(_e.y, 0.018 * u.matt.grov)
    _n.crossVectors(_d, _p).normalize()
    _qh.w = _qh.w // huvudets vridning behövs för tvätten och rörs inte här
    _u.copy(_e).sub(_s).normalize(); rat(_u, _n); this.skriv(l.b0, _s, ram(_u, _nn, _q1a).multiply(l.q1))
    _u.copy(_w).sub(_e).normalize(); rat(_u, _n); this.skriv(l.b0 + 1, _e, ram(_u, _nn, _q1b).multiply(l.q2))
    this.skriv(l.b0 + 2, _w, _q)
    if (!fram) { _p.set(fx[i], tassy, fz[i]); this.skriv(l.b0 + 3, _p, vrid(_q, g + l.sida * 0.06, -max(0, fp[i]) * 0.8, 0)) }
  }

  /** Benets matris: flyttar punkter från viloläget till där benet är nu. */
  private skriv(i: number, p: Vector3, q: Quaternion, sx = 1, sy = 1, sz = sx) {
    const m = this.mat, o = i * 16, r = this.vb[i], { x, y, z, w } = q, x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2
    m[o] = (1 - yy - zz) * sx; m[o + 1] = (xy + wz) * sx; m[o + 2] = (xz - wy) * sx; m[o + 3] = 0
    m[o + 4] = (xy - wz) * sy; m[o + 5] = (1 - xx - zz) * sy; m[o + 6] = (yz + wx) * sy; m[o + 7] = 0
    m[o + 8] = (xz + wy) * sz; m[o + 9] = (yz - wx) * sz; m[o + 10] = (1 - xx - yy) * sz; m[o + 11] = 0
    m[o + 12] = p.x - (m[o] * r.x + m[o + 4] * r.y + m[o + 8] * r.z); m[o + 13] = p.y - (m[o + 1] * r.x + m[o + 5] * r.y + m[o + 9] * r.z); m[o + 14] = p.z - (m[o + 2] * r.x + m[o + 6] * r.y + m[o + 10] * r.z); m[o + 15] = 1
  }
}
const steglyft = (s: number) => (s >= 0 ? sin(PI * min(1, s)) : 0)
const _nn = new Vector3()
/** Benets plan, vinkelrätt mot riktningen u. */
function rat(u: Vector3, n: Vector3) { _nn.copy(n).addScaledVector(u, -n.dot(u)); if (_nn.lengthSq() < 1e-8) _nn.set(1, 0, 0); _nn.normalize() }
