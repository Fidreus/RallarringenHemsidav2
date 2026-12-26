/**
 * Hur rådjuren rör sig. En hållning är en rad siffror som var och en glider mjukt mot sitt mål. Klövarna sätts i marken och står kvar där medan kroppen
 * går över dem, och benen räknas ut efteråt. Frambenet är rakt som en stolpe när det bär och viker framknäet när det svingas. I bakbenet följs knä och has åt,
 * som hos alla klövdjur: lårbenet och skenbenet är nästan parallella. Allt i djurets ram: x åt vänster, y upp, z framåt. Inget nytt skapas medan det rör sig.
 */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { slump } from '../../../slump'
import type { Hallning, Rorelse } from '../../typer'
import type { P3 } from '../../djur/kropp'
import { B, HALSLED, OGONRIKT, type Leder } from './kropp'

const { abs, atan2, cos, exp, floor, hypot, max, min, sin, sqrt, PI } = Math, TAU = PI * 2
const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const mjuk = (a: number, b: number, v: number) => { const t = klamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mot = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - exp(-k * dt))
const brak = (v: number) => v - floor(v)
/** Mjuk kurva genom nio jämnt lagda värden, v från 0 till 1. */
const tabell = (T: readonly number[], v: number) => { const x = klamp(v) * 8, i = min(7, floor(x)), u = x - i, a = T[max(0, i - 1)], b = T[i], c = T[i + 1], d = T[min(8, i + 2)]; return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u) }

/**
 * bh och ch = bäckenets och bringans höjd (1 = stående), fram = kroppen framåt i meter, bv och cv = deras egen lutning, krok = ryggen välvd uppåt,
 * hals = halsens lutning (0 = rakt fram, 1,57 = rakt upp), boj = hur mycket brantare den är upptill, nick = nosen uppåt mot vågrätt,
 * ff och bf = klövarna framåt i meter, sax = ena frambenet framför det andra, fi och bi = brett isär, ora = bakåtstrukna öron, lock = slutna ögon, kna = knäna utåt, rull = tyngden på ena höften.
 */
const S0 = { bh: 1, ch: 1, fram: 0, bv: 0, cv: 0, krok: 0, hals: 0.98, boj: 0.12, nick: -0.36, ff: 0, sax: 0, bf: 0, fi: 1, bi: 1, ora: 0.1, lock: 0, kna: 0.16, rull: 0 }
type Siffror = typeof S0
const NAMN = Object.keys(S0) as (keyof Siffror)[], N = Object.fromEntries(NAMN.map((n, i) => [n, i])) as Record<keyof Siffror, number>
const rad = (o: Partial<Siffror> = {}) => { const s = { ...S0, ...o }; return Float32Array.from(NAMN, (n) => s[n]) }
const LIGG: Partial<Siffror> = { bh: 0.262, ch: 0.298, bf: 0.2, bi: 1.2, kna: 0.3, rull: 0.13, hals: 1.02, boj: 0.16, nick: -0.28, ora: 0.18 }
const POS = {
  sta: rad(), ga: rad({ hals: 0.78, boj: 0.1, nick: -0.34, bh: 0.985, ch: 0.985, fi: 0.8, bi: 0.8 }), spana: rad({ hals: 1.2, boj: 0.14, nick: -0.2, ch: 1.012, bh: 1.004, ora: -0.12, fram: 0.012 }),
  beta: rad({ hals: -0.72, boj: -0.3, nick: -1.12, ch: 0.89, bh: 0.98, fram: 0.012, sax: 0.09, cv: -0.09, fi: 1.12, ora: 0.22 }),
  trav: rad({ hals: 0.88, boj: 0.1, nick: -0.24, bh: 0.98, ch: 0.985, fi: 0.7, bi: 0.7, ora: 0.15 }), galopp: rad({ hals: 0.74, boj: 0.08, nick: -0.14, bh: 0.985, ch: 0.99, fi: 0.75, bi: 0.85, ora: 0.5 }),
  ligg: rad(LIGG), knaa: rad({ ch: 0.52, bh: 0.93, bf: 0.05, hals: 0.7, nick: -0.45 }), resa: rad({ ch: 0.5, bh: 0.92, hals: 0.45, nick: -0.35, bf: 0.03 })
}
type Slag = keyof typeof POS

/** När klöven sätts i, som andel av steget: fram v, fram h, bak v, bak h. I sprången landar frambenen nästan samtidigt, och bakbenen likadant. */
const TAKT = { skritt: [0.75, 0.25, 0.5, 0], trav: [1, 0.5, 0.5, 0], sprang: [0.57, 0.5, 0.055, 0] }
/** Språngets sving, från avstamp till landning: hur långt fram klöven kommit, och hur högt den är. Frambenen viks in under bringan, bakbenen sträcks först ut bakåt. */
const FRAMZ = [0, 0.05, 0.3, 0.46, 0.52, 0.57, 0.74, 1.04, 1], FRAMY = [0, 0.62, 1, 1.12, 1.14, 1.08, 0.82, 0.36, 0], BAKZ = [0, -0.1, 0.04, 0.3, 0.55, 0.79, 0.98, 1.07, 1], BAKY = [0, 0.42, 0.86, 1.04, 1.02, 0.9, 0.7, 0.36, 0]

interface Ben {
  fram: boolean; sida: number; b0: number; rot: Vector3; vila: Vector3; /** Kotan räknad från klövspetsen. */ upp: Vector3
  l1: number; l2: number; l3: number; q1: Quaternion; q2: Quaternion; q3: Quaternion
  /** Fram: armbågen till kotan med rakt ben. Bak: vinkeln mellan lår och skenben. */ rak: number
}
const v3 = (p: P3) => new Vector3(...p)
const _d = new Vector3(), _p = new Vector3(), _u = new Vector3(), _w = new Vector3(), _n = new Vector3(), _e = new Vector3(), _s = new Vector3(), _m = new Vector3(), _t = new Vector3(), _k = new Vector3(), _f = new Vector3(), _nn = new Vector3(), _bak = new Vector3(), _brost = new Vector3(), _hals = new Vector3(), _huvud = new Vector3(), _pol = new Vector3()
const _q = new Quaternion(), _q2 = new Quaternion(), _qb = new Quaternion(), _qc = new Quaternion(), _qh = new Quaternion(), _qa = new Quaternion(), _q1a = new Quaternion(), _q1b = new Quaternion(), _bas = new Matrix4(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)
/** Vridning ur gir (åt vänster), nick (nosen upp) och rull. */
function vrid(q: Quaternion, gir: number, nick: number, rull: number) {
  q.setFromAxisAngle(Y, gir)
  if (nick) q.multiply(_q2.setFromAxisAngle(X, -nick))
  if (rull) q.multiply(_q2.setFromAxisAngle(Z, rull))
  return q
}
const ram = (u: Vector3, n: Vector3, ut: Quaternion) => ut.setFromRotationMatrix(_bas.makeBasis(u, n, _t.crossVectors(u, n)))
/** Benets plan, vinkelrätt mot riktningen u. */
function rat(u: Vector3, n: Vector3) { _nn.copy(n).addScaledVector(u, -n.dot(u)); if (_nn.lengthSq() < 1e-8) _nn.set(1, 0, 0); return _nn.normalize() }
/** Leden mellan a och b när benen är l1 och l2 långa och viker sig åt `pol`. Når de inte fram blir det en rak linje. */
function led(a: Vector3, b: Vector3, l1: number, l2: number, pol: Vector3, ut: Vector3) {
  _d.copy(b).sub(a)
  const L = max(_d.length(), 1e-4), k = L > l1 + l2 ? (L * l1) / (l1 + l2) : klamp((l1 * l1 - l2 * l2 + L * L) / (2 * L), -l1, l1), h = sqrt(max(0, l1 * l1 - k * k))
  _d.divideScalar(L)
  _t.copy(pol).addScaledVector(_d, -pol.dot(_d)).normalize()
  return ut.copy(a).addScaledVector(_d, k).addScaledVector(_t, L > l1 + l2 ? 0 : h)
}

/** Så lång är språnget i tid: höga och långa vid 6 m/s, tätare när det går undan. */
const sprangtid = (v: number) => mix(0.62, 0.5, mjuk(6.5, 12, v)) * mix(0.84, 1, mjuk(3, 5.5, v))

export class Radjursspel {
  readonly mat = new Float32Array(B.antal * 16)
  /** Sommar: flugor att vifta bort, och gräs som mulen når ner i. */
  sommar = true
  /** Så långt åt sidan och framåt som fläcken under kroppen ligger (skugga.ts). */
  readonly vag = { x: 0, z: 0 }
  private x = POS.sta.slice(); private v = new Float32Array(NAMN.length)
  private ben: Ben[]; private vb: Vector3[]; private rnd: () => number
  private fx = new Float32Array(4); private fz = new Float32Array(4); private fy = new Float32Array(4); private fp = new Float32Array(4); private vik = new Float32Array(4); private sken = new Float32Array(4)
  private ax = new Float32Array(4); private az = new Float32Array(4); private ox = new Float32Array(4); private oz = new Float32Array(4); private oy = new Float32Array(4); private lx = new Float32Array(4); private lz = new Float32Array(4); private e0 = new Float32Array(4); private egen = new Uint8Array(4); private steg = new Float32Array(4).fill(-1); private takt = Float32Array.from(TAKT.skritt)
  private fas = 0; private tid = 0; private slag: Slag = 'sta'; private forra: Hallning = 'sta'; private hallit = 0; private gick = false
  private nere = 0; private start = 0; private galopp = 0; private trav = 0; private iver = 0; private svang = 0; private farten = 0; private hojt = 1; private forrfas = 0
  private gir = 0; private girv = 0; private nick = 0; private nickv = 0; private dyk = 0; private bete = 0; private tugg = 0; private mums = 0
  private snegla = 1; private snegel = 0; private snegelNick = 0; private blunda = 2; private flug = 3; private skak = 0; private pust = 0; private andtid = 0
  private orat = [0.3, 0.5]; private oraMal = [0.3, 0.5]; private oraNast = [1, 2]; private ryck = [0, 0]
  private stamp = 3; private stampben = 0; private lyft = 0; private oro = 0
  private a0: number; private ls: number; private nosen: Vector3; private lockax: Vector3[]; private oraax: Vector3[]; private sidan: number

  constructor(L: Leder, fro: number) {
    this.rnd = slump(fro)
    this.sidan = fro % 2 ? 1 : -1
    const vb = (this.vb = L.ben.map(v3)), b = vb[B.bak], c = vb[B.brost]
    this.a0 = atan2(c.y - b.y, c.z - b.z); this.ls = hypot(c.y - b.y, c.z - b.z)
    this.nosen = v3(L.nos).sub(vb[B.huvud])
    this.lockax = [1, -1].map((s) => new Vector3().crossVectors(Y, v3(OGONRIKT(s))).normalize()); this.oraax = [1, -1].map((s) => new Vector3(s * 0.6, 1, -0.16).normalize())
    const gor = (fram: boolean, i: number, P: P3[]): Ben => {
      const [s, e, w, t, f] = P.map(v3), n = new Vector3().crossVectors(t.clone().sub(s), (fram ? s.clone().sub(e) : e.clone().sub(s))).normalize(), q = (a: Vector3, b2: Vector3) => ram(b2.clone().sub(a).normalize(), rat(b2.clone().sub(a).normalize(), n).clone(), new Quaternion()).invert()
      const u = e.clone().sub(s), u2 = t.clone().sub(w)
      return { fram, sida: i ? -1 : 1, b0: fram ? (i ? B.framH : B.framV) : i ? B.bakH : B.bakV, rot: s.clone().sub(fram ? c : b), vila: f, upp: t.clone().sub(f), l1: e.distanceTo(s), l2: w.distanceTo(e), l3: t.distanceTo(w), q1: q(s, e), q2: q(e, w), q3: q(w, t), rak: fram ? t.distanceTo(e) : u.angleTo(u2) }
    }
    this.ben = [...L.fram.map((l, i) => gor(true, i, l)), ...L.bak.map((l, i) => gor(false, i, l))]
    this.ben.forEach((l, i) => { this.fx[i] = l.vila.x; this.fz[i] = l.vila.z })
    this.uppdatera(0, { fart: 0, svang: 0, hallning: 'sta', blick: [0, 0] })
  }

  /** Ställer allt genast i läge, utan övergång. */
  hoppa(r: Readonly<Rorelse>, sekunder = 4) { for (let i = 0; i < sekunder * 60; i++) this.uppdatera(1 / 60, r) }

  private valj(h: Hallning, fart: number, gar: boolean, dt: number): Slag {
    this.hallit = h === this.forra ? this.hallit + dt : 0; this.forra = h
    // Lägger sig: först ner på framknäna, sedan bakdelen. Reser sig: bakdelen först. Är det bråttom går det fort
    if (h === 'ligg' && !gar) { this.nere = min(1, this.nere + dt / 1.5); return this.nere < 0.45 ? 'knaa' : 'ligg' }
    if (this.nere > 0) { this.nere = max(0, this.nere - dt / (h === 'spring' ? 0.35 : h === 'spana' ? 0.8 : 1.3)); if (this.nere > 0.4) return 'resa' }
    if (h === 'beta' && abs(fart) < 0.7) return 'beta'
    // Farten bestämmer gångarten: den som saktar in från språng ska inte gå med långa steg i sex meter i sekunden
    if (gar) return this.galopp > 0.5 || abs(fart) > 3.8 ? 'galopp' : abs(fart) > (h === 'spring' ? 1.2 : 1.9) ? 'trav' : 'ga'
    return h === 'spana' || h === 'spring' ? 'spana' : 'sta'
  }

  uppdatera(dt: number, r: Readonly<Rorelse>) {
    dt = min(dt, 0.05)
    const { x, v, vb, ben, fx, fz, fy, fp, steg, vik } = this, fart = r.fart, av = max(abs(fart), abs(r.svang) * 0.3), gar = av > 0.02, b = 0.6
    this.tid += dt
    const s = (this.slag = this.valj(r.hallning, fart, gar, dt)), t = this.tid, mal = POS[s]
    this.svang = mot(this.svang, klamp(r.svang, -3, 3), 6, dt); this.iver = mot(this.iver, gar ? 1 : 0, 6, dt); this.farten = mot(this.farten, fart, 8, dt)
    this.oro = mot(this.oro, s === 'spana' || s === 'galopp' ? 1 : s === 'trav' ? 0.5 : 0, 2.5, dt)

    // Hållningen: varje siffra är en fjäder utan översving. Ner till gräset går det lugnt, upp för att spana går det fort
    const om = s === 'spana' || s === 'galopp' ? 9.5 : s === 'beta' ? 4.2 : s === 'ligg' || s === 'knaa' ? 4.6 : s === 'resa' ? 6.5 : 6.5
    for (let i = 0; i < x.length; i++) { v[i] += ((mal[i] - x[i]) * om * om - 2 * om * v[i]) * dt; x[i] += v[i] * dt }

    // Gångarten: skritt, trav och språng glider över i varandra
    const vh = av / sqrt(9.81 * b), vill = av > (this.galopp > 0.5 ? 3.3 : 3.9) ? 1 : 0
    this.galopp = mot(this.galopp, vill, 7, dt); this.trav = mot(this.trav, av > 1.75 ? 1 - vill : 0, 6, dt)
    const G = this.galopp, tr = this.trav
    for (let i = 0; i < 4; i++) this.takt[i] = mix(mix(TAKT.skritt[i], TAKT.trav[i], tr), TAKT.sprang[i], G)
    // Vart tredje språng, ungefär, går högre och längre
    if (floor(this.fas) !== this.forrfas) { this.forrfas = floor(this.fas); this.hojt = this.rnd() < 0.36 ? 1.28 : 0.94 + this.rnd() * 0.1 }
    const lang = mix(b * (0.82 + 1.35 * vh + 0.3 * vh * vh), av * sprangtid(av) * sqrt(this.hojt), G), T = gar ? lang / av : 1
    // Så stor del av steget klöven står i marken. När det går riktigt sakta tas stegen ett i taget, i vanlig takt
    const andel = mix(max(min(klamp(0.69 - 0.2 * vh, 0.4, 0.68), 0.53 / lang), 1 - 0.55 / T), min(0.2, 0.56 / lang), G)
    if (gar && !this.gick) this.fas = floor(this.fas) + (r.hallning === 'spring' ? 0.74 : andel - 0.1)
    if (gar && !this.gick) this.start = 1
    if (gar) { const d = (dt / T) * (1 + this.start * 0.8); this.fas += d; this.start = max(0, this.start - d) } // det första steget tas fortare, för klövarna står redan mitt under kroppen
    this.gick = gar

    const f = this.fas * TAU, iv = this.iver, ga = iv * (1 - G), gal = iv * G, sv = this.svang * iv
    // Språnget: hela kroppen lyfter efter bakbenens avstamp (hopp), och bringa och bäcken går ner var för sig när deras ben bär (tryck)
    const kraft = gal * mix(0.6, 1, mjuk(3, 6, av)), hopp = kraft * 0.068 * this.hojt * cos(f - TAU * 0.37), tryck = kraft * 0.046, pb = f - TAU * (0.027 + andel / 2), pc = f - TAU * (0.535 + andel / 2)
    const liten = mjuk(0, 0.7, av), gungb = ga * mix(0.011 * liten * cos(2 * (f - TAU * 0.3)), -0.024 * cos(2 * f - TAU * 0.42), tr) + hopp - tryck * (cos(pb) + 0.12 * cos(2 * pb)), gungc = ga * mix(0.012 * liten * cos(2 * (f - TAU * 0.05)), -0.022 * cos(2 * f - TAU * 0.42), tr) + hopp - tryck * (cos(pc) + 0.12 * cos(2 * pc))

    // Spanar: lyfter ett framben och stampar ibland
    if (s === 'spana' && !gar) {
      if ((this.stamp -= dt) < -1.5) { this.stamp = 3.5 + this.rnd() * 7; this.stampben = this.rnd() < 0.5 ? 0 : 1 }
      this.lyft = this.stamp < 0 && this.stamp > -1.32 ? mot(this.lyft, 1, 5, dt) : mot(this.lyft, 0, 26, dt)
    } else { this.stamp = 1.5 + this.rnd() * 3; this.lyft = mot(this.lyft, 0, 14, dt) }

    // Klövarna. Marken rör sig bakåt under djuret
    const dz = -fart * dt, dg = -r.svang * dt, c0 = cos(dg), s0 = sin(dg), nerf = mjuk(0.62, 0.36, x[N.ch]), nerb = mjuk(0.6, 0.33, x[N.bh]), nerlagd = min(nerf, nerb), fram = fart >= 0 ? 1 : -1
    let lyfta = 0, samst = -1, fel = 0.03
    for (let i = 0; i < 4; i++) if (steg[i] >= 0) lyfta++
    for (let i = 0; i < 4; i++) {
      const l = ben[i], ute = l.fram ? x[N.fi] : x[N.bi], nx = l.vila.x * ute, nz = l.vila.z + (l.fram ? x[N.ff] + x[N.sax] * (i ? -1 : 1) * this.sidan * (gar ? 0.3 : 1) : x[N.bf]) + x[N.fram] * 0.5
      const px = fx[i], pz = fz[i] + dz
      fx[i] = px * c0 + pz * s0; fz[i] = -px * s0 + pz * c0
      if (gar && this.egen[i]) { this.egen[i] = 0; steg[i] = -1 }
      const p = brak(this.fas - this.takt[i]), ef = (p - andel) / (1 - andel), ny = steg[i] < 0, eg = steg[i] + dt / min(0.55, T * (1 - andel)), e = ny || (ef > 0 && abs(ef - eg) < 0.1) ? ef : eg // den som är i luften när takten ändras svingar klart i sin egen
      let my = 0, mp = 0, mv = 0 // hit ska klövens höjd, klövens vinkel och framknäet
      if (gar && e < 1 && (ny ? p >= andel && e < 0.6 : !(p < andel * 0.5 && steg[i] > 0.6))) {
        // Svingen: från där klöven stod till där den ska sättas i. `oz` och `ox` jämnar ut när steget börjar mitt i, som när det sätter fart
        const g = klamp((r.svang * andel * T) / 2, -0.32, 0.32), cg = cos(g), sg = sin(g), kv = ny ? 1e4 : 18, lx = (this.lx[i] = mot(this.lx[i], nx * cg + nz * sg, kv, dt)), lz = (this.lz[i] = mot(this.lz[i], nz * cg - nx * sg + (fart * andel * T) / 2, kv, dt)), m0 = klamp(-fart * T * (1 - andel) * 0.5, -0.34, 0.34), e2 = e * e, e3 = e2 * e
        if (ny) { this.ax[i] = fx[i]; this.az[i] = fram > 0 ? max(fz[i], nz - (fart * andel * T) / 2 - 0.06) : fz[i] } // bilden kan ha missat avstampet när det går fort
        const zg = (2 * e3 - 3 * e2 + 1) * this.az[i] + (e3 - 2 * e2 + e) * m0 + (3 * e2 - 2 * e3) * lz + (e3 - e2) * m0 * 0.7, hojd = (l.fram ? 0.064 : 0.066) * mix(0.8, 1, liten) + tr * (l.fram ? 0.036 : 0.045)
        const z = mix(zg, mix(this.az[i], lz, tabell(l.fram ? FRAMZ : BAKZ, e)), G), sx = mix(this.ax[i], lx, mjuk(0, 1, e))
        if (ny || e > steg[i] + 0.25) { const o = ny && e < 0.14 ? 0 : 1; this.e0[i] = e; this.oz[i] = (fz[i] - z) * o; this.ox[i] = (fx[i] - sx) * o; this.oy[i] = NaN }
        const kvar = (1 - e) / (1 - this.e0[i])
        steg[i] = e; fz[i] = z + this.oz[i] * kvar; fx[i] = sx + this.ox[i] * kvar
        // I luften följer klövarna med kroppen uppåt
        my = mix(hojd * sin(PI * e ** 0.8), tabell(l.fram ? FRAMY : BAKY, e) * (l.fram ? 0.3 : 0.26) + max(0, l.fram ? gungc : gungb) * sin(PI * e) * 0.8, G)
        if (this.oy[i] !== this.oy[i]) this.oy[i] = ny && e < 0.14 ? 0 : fy[i] - my // börjar steget mitt i lyfts klöven mjukt därifrån den är
        my = max(0, my + this.oy[i] * kvar)
        mv = min(1, sin(PI * e ** 0.85) * 1.5) * mix(0.8, 1, max(tr, G))
        mp = mix(mix(l.fram ? 0.5 : 0.42, 0.75, G), -0.1, mjuk(0.5, 0.97, e)) * (1 - mv) + (this.sken[i] + 0.38) * mv * mjuk(1, 0.82, e)
      } else if (gar) {
        // I marken. Sätts i där den ska, hur glest bilderna än kommer, och den som hamnat långt efter när farten ändrades dras med
        if (steg[i] > 0.6 && p < andel * 0.5 && fram > 0) { const k = andel / 2 - p, g = r.svang * T * k, z = nz * cos(g) - nx * sin(g) + fart * T * k; if (z < fz[i] - dz * (1 - steg[i]) || z - fz[i] < -dz) fz[i] = z }
        const q = p < andel ? p / andel : 0.5
        steg[i] = -1; fz[i] = max(fz[i], nz - 0.36)
        mp = mjuk(0.66, 1, q) * mix(l.fram ? 0.5 : 0.42, 0.75, G) - mjuk(0.14, 0, q) * 0.1 - sin(PI * q) * 0.05 * (tr + G)
      } else if (steg[i] >= 0) {
        // Ett eget litet steg till där klöven ska stå. Den som var i luften när djuret stannade går raka vägen ner
        if (!this.egen[i]) { this.egen[i] = 1; steg[i] = max(0.4, min(steg[i], 0.7)) }
        const h = (steg[i] = min(1, steg[i] + dt / 0.36)), k = min(1, dt * 20) * mjuk(0.05, 1, h)
        fx[i] = mix(fx[i], nx, k); fz[i] = mix(fz[i], nz, k)
        my = sin(PI * h) * 0.055; mv = sin(PI * h) * 0.8; mp = sin(PI * h) * 0.6
        if (h >= 1) { steg[i] = -1; this.egen[i] = 0 }
      } else {
        const d = hypot(fx[i] - nx, fz[i] - nz), ner = l.fram ? nerf : nerb
        if (d > fel) { fel = d; samst = i }
        if (l.fram && i === this.stampben && this.lyft > 0.001) { my = 0.17 * this.lyft; mv = this.lyft; mp = (this.sken[i] + 0.3) * this.lyft }
        if (ner > 0) { fx[i] = mix(fx[i], nx, ner * min(1, dt * 12)); fz[i] = mix(fz[i], nz, ner * min(1, dt * 12)); if (!l.fram) mp = -0.92 * ner }
      }
      fy[i] = mot(fy[i], my, mix(50, 160, G), dt); if (my === 0 && fy[i] < 0.0015) fy[i] = 0
      fp[i] = mot(fp[i], mp, mix(38, 70, G), dt); vik[i] = mot(vik[i], mv, mix(38, 70, G), dt)
    }
    if (!gar && samst >= 0 && lyfta < (fel > 0.12 ? 2 : 1)) { steg[samst] = 0; this.egen[samst] = 1 }

    // Kroppen: bäcken och bringa var för sig, och ryggen som en mjuk kurva emellan
    const stillhet = 1 - iv, tyngd = sin(t * 0.31 + 1) * stillhet * 0.006 * (1 - nerlagd), vagg = ga * (1 - tr) * 0.011 * liten * sin(f + 0.5), rullb = ga * 0.03 * (1 - tr) * sin(f + 0.4), girb = ga * 0.035 * (1 - tr * 0.6) * sin(f - 0.6), luta = klamp(-sv * this.farten * 0.035, -0.3, 0.3)
    this.pust = mot(this.pust, G, G > this.pust ? 0.25 : 0.09, dt); this.andtid += dt * mix(1.5, 9, this.pust)
    const andas = sin(this.andtid), yb = vb[B.bak].y * x[N.bh] + gungb, yc = vb[B.brost].y * x[N.ch] + gungc + andas * 0.0008, ls = this.ls * (1 + gal * 0.03 * cos(f - TAU * 0.3)), dy = klamp(yc - yb, -ls * 0.85, ls * 0.85), lz = sqrt(ls * ls - dy * dy), girk = sv * mix(0.2, 0.09, G)
    const pitch = atan2(dy, lz) - this.a0, krok = x[N.krok] + gal * 0.2 * cos(f - TAU * 0.87)
    _bak.set(vagg + tyngd, yb, vb[B.bak].z + x[N.fram] + (this.ls - lz) * 0.4)
    _brost.set(_bak.x + sin(girk * 0.5) * ls - vagg * 0.6, yc, _bak.z + lz)
    vrid(_qb, -girk * 0.6 - girb, pitch + x[N.bv] - krok * 0.5, rullb + luta + x[N.rull] * this.sidan)
    vrid(_qc, girk + girb * 0.8, pitch + x[N.cv] + krok * 0.35, -rullb * 0.8 + luta + x[N.rull] * this.sidan * 0.35)
    this.skriv(B.bak, _bak, _qb); this.skriv(B.brost, _brost, _qc, 1 + andas * mix(0.006, 0.02, this.pust))
    for (let i = 0; i < 2; i++) {
      const e = (i + 1) / 3, e2 = e * e, e3 = e2 * e, h1 = 2 * e3 - 3 * e2 + 1, h2 = e3 - 2 * e2 + e, h3 = 3 * e2 - 2 * e3, h4 = e3 - e2
      _u.set(0, sin(this.a0), cos(this.a0)).multiplyScalar(ls * 0.95).applyQuaternion(_qb); _w.set(0, sin(this.a0), cos(this.a0)).multiplyScalar(ls * 0.95).applyQuaternion(_qc)
      _p.set(0, 0, 0).addScaledVector(_bak, h1).addScaledVector(_u, h2).addScaledVector(_brost, h3).addScaledVector(_w, h4)
      _p.y += krok * 0.13 + vb[B.rygg1 + i].y - mix(vb[B.bak].y, vb[B.brost].y, e)
      _q.slerpQuaternions(_qb, _qc, e)
      this.skriv(B.rygg1 + i, _p, _q)
      if (i) _q1b.copy(_q); else _q1a.copy(_q)
      _d.copy(vb[B.mage]).sub(vb[B.rygg1 + i]).applyQuaternion(_q).add(_p)
      if (i) _s.add(_d).multiplyScalar(0.5); else _s.copy(_d)
    }
    _s.y += ga * 0.004 * sin(2 * f - 0.8) - nerlagd * 0.004
    this.skriv(B.mage, _s, _q.slerpQuaternions(_q1a, _q1b, 0.5), 1 + andas * mix(0.02, 0.05, this.pust) + nerlagd * 0.05, 1 + andas * 0.012)
    // Spegeln reser sig när det är oroligt eller flyr
    _p.copy(vb[B.spegel]).sub(vb[B.bak]).applyQuaternion(_qb).add(_bak)
    this.skriv(B.spegel, _p, _qb, 1 + this.oro * 0.22, 1 + this.oro * 0.16, 1 + this.oro * 0.3)

    this.huvudet(dt, r, f, iv, girk, gal)
    for (let i = 0; i < 4; i++) this.benet(i, girk, i > 1 ? nerb : mjuk(0.83, 0.56, x[N.ch]) * (1 - G))

    // Skuggan följer kroppens mitt och tunnas ut i luften
    const uppe = klamp(((yb + yc) / 2 - 0.6) * 2.2, 0, 0.45)
    _q.setFromAxisAngle(Y, atan2(_brost.x - _bak.x, _brost.z - _bak.z)); _p.set((_bak.x + _brost.x) / 2 + this.vag.x, 0, (_bak.z + _brost.z) / 2 + 0.02 + this.vag.z)
    this.skriv(B.mark, _p, _q, max(0.001, (1 - nerlagd) * (1 - uppe))); _p.x -= this.vag.x * 0.7; _p.z -= this.vag.z * 0.7; this.skriv(B.ligg, _p, _q, max(0.001, nerlagd))
    for (let i = 0; i < 4; i++) { _p.set(fx[i], 0, fz[i] - 0.018); const q = klamp((1 - fy[i] / 0.16) * (1 - nerlagd), 0.002); this.skriv(B.fot + i, _p, _q.identity(), q) }
  }

  private huvudet(dt: number, r: Readonly<Rorelse>, f: number, iv: number, girk: number, gal: number) {
    const { x, vb, rnd } = this, t = this.tid, s = this.slag, beta = s === 'beta', still = 1 - iv
    // Egna små blickar när ingen bett den titta åt något håll. I gräset söker mulen sig från tuva till tuva
    if ((this.snegla -= dt) < 0) { this.snegla = beta ? 0.9 + rnd() * 1.8 : 1.6 + rnd() * 4; const a = beta ? 0.34 : s === 'spana' ? 0.07 : iv > 0.5 ? 0.16 : 0.6; this.snegel = (rnd() * 2 - 1) * a; this.snegelNick = beta ? 0 : (rnd() - 0.45) * 0.2 }
    this.bete = mot(this.bete, beta ? 1 : 0, 2.2, dt)
    const bb = this.bete, blick = 1 - bb * 0.75, egen = 1 - klamp((abs(r.blick[0]) + abs(r.blick[1])) * 4) * 0.85 * blick, vill = klamp(r.blick[0] * blick + this.snegel * egen + this.svang * iv * 0.2, -1.7, 1.7), villn = klamp(r.blick[1] * blick + this.snegelNick * egen, -0.6, 0.7), om = beta ? 4 : s === 'spana' ? 9 : 6
    this.girv += ((vill - this.gir) * om * om - 2 * om * this.girv) * dt; this.gir += this.girv * dt
    this.nickv += ((villn - this.nick) * om * om - 2 * om * this.nickv) * dt; this.nick += this.nickv * dt
    // Betar: griper, sliter av med ett litet ryck, och tuggar
    const bett = brak(t * 1.05 + 0.15 * sin(t * 0.7)), slit = bb * (mjuk(0.5, 0.6, bett) * mjuk(0.86, 0.62, bett)), ga = iv * (1 - gal)
    // Flugor: viftar med öronen och skakar på huvudet
    if ((this.flug -= dt) < 0) { const h = this.sommar && s !== 'galopp' && s !== 'trav' && rnd() < 0.2; this.flug = (this.sommar ? 1.4 : 5) + rnd() * (this.sommar ? 4.5 : 9); if (h) this.skak = 0.7; else this.ryck[rnd() < 0.5 ? 0 : 1] = 0.42 }
    this.skak = max(0, this.skak - dt)
    const sk = this.skak > 0 ? sin(this.skak * TAU * 5.4) * mjuk(0, 0.16, this.skak) * mjuk(0.7, 0.58, this.skak) : 0
    // Halsen: tre leder från bringan. I skritt nickar huvudet i takt med frambenen, i språng hålls det stilla medan kroppen gungar
    const nicka = ga * (1 - this.trav * 0.7) * mjuk(0, 0.6, abs(this.farten)) * (1 - bb * 0.8), en = x[N.hals] + this.nick * 0.32 + this.dyk + nicka * 0.05 * sin(2 * f + 0.6) + gal * 0.06 * sin(f - 2.2) + slit * 0.035 + still * 0.008 * sin(this.andtid + 1)
    _hals.copy(vb[B.hals]).sub(vb[B.brost]).applyQuaternion(_qc).add(_brost)
    for (let i = 0; i < HALSLED; i++) {
      const j = B.hals + i, a = (i + 1) / HALSLED
      vrid(_q, girk + this.gir * 0.62 * a, en + x[N.boj] * (i - 1) - 0.7, sk * 0.12 * a)
      this.skriv(j, _hals, _q)
      _hals.add(_d.copy(vb[i + 1 < HALSLED ? j + 1 : B.huvud]).sub(vb[j]).applyQuaternion(_q))
    }
    _huvud.copy(_hals)
    vrid(_qh, girk * 0.5 + this.gir + sk * 0.12, x[N.nick] + this.nick * 0.8 + this.dyk * 0.3 + nicka * 0.045 * sin(2 * f + 1.9) - slit * 0.12, sin(t * 0.53) * 0.025 * still + sk * 0.42 + bb * 0.12 * sin(t * 0.9) - this.gir * 0.05)
    this.skriv(B.huvud, _huvud, _qh)
    // Mulen ska precis nå ner i gräset, eller till snön, hur kroppen än står
    if (dt > 0) { _p.copy(this.nosen).applyQuaternion(_qh).add(_huvud); this.dyk = beta && x[N.hals] < -0.2 ? klamp(this.dyk + klamp(((this.sommar ? 0.035 : 0.014) - _p.y) / 0.34, -0.3, 0.3) * min(1, dt * 5), -0.5, 0.4) : mot(this.dyk, 0, 3, dt) }

    // Tuggar: malande åt sidan. Idisslar när det ligger, med en paus när det sväljer
    this.mums = beta ? 9 : max(0, this.mums - dt)
    const tuggar = s === 'ligg' && this.nere >= 1 ? (t % 41 < 36 ? 1 : 0) : beta ? 0.75 : s === 'sta' && this.mums > 0 ? 0.85 : 0
    this.tugg = mot(this.tugg, tuggar, 4, dt)
    const tf = t * TAU * (beta ? 1.9 : 1.25), gap = this.tugg * (0.5 - 0.5 * cos(tf))
    _p.copy(vb[B.kake]).sub(vb[B.huvud]).applyQuaternion(_qh).add(_huvud)
    this.skriv(B.kake, _p, _q.copy(_qh).multiply(_q2.setFromAxisAngle(X, gap * 0.075 + this.pust * 0.04)).multiply(_q2.setFromAxisAngle(Y, this.tugg * 0.055 * sin(tf + 0.7))))
    if ((this.blunda -= dt) < -0.22) this.blunda = 1.8 + rnd() * 5
    const bl = klamp(max(x[N.lock], this.blunda < 0 ? sin((PI * -this.blunda) / 0.22) : 0, abs(sk) * 1.5))
    for (let i = 0; i < 2; i++) {
      _p.copy(vb[B.lockV + i]).sub(vb[B.huvud]).applyQuaternion(_qh).add(_huvud)
      this.skriv(B.lockV + i, _p, _q.copy(_qh).multiply(_q2.setFromAxisAngle(this.lockax[i], bl * 1.2)))
    }
    // Öronen lyssnar åt var sitt håll. Spanar det pekar båda mot det som hörs
    const riktad = s === 'spana' ? 1 : 0
    for (let i = 0; i < 2; i++) {
      if ((this.oraNast[i] -= dt) < 0) { this.oraNast[i] = riktad ? 1.5 + rnd() * 3 : 0.9 + rnd() * 3.2; this.oraMal[i] = riktad ? -0.25 + rnd() * 0.15 : beta || s === 'ligg' ? -0.1 + rnd() * 1.5 : -0.2 + rnd() * 1.2 }
      const sd = i ? -1 : 1, m = riktad && this.oraMal[i] > 0 ? -0.2 : this.oraMal[i]; this.orat[i] = mot(this.orat[i], m, 9, dt); this.ryck[i] = max(0, this.ryck[i] - dt)
      const ry = this.ryck[i] > 0 ? sin(this.ryck[i] * TAU * 7) * mjuk(0, 0.12, this.ryck[i]) : 0, bak = x[N.ora], lyss = mix(this.orat[i], 1.5, max(0, bak) * gal)
      _p.copy(vb[B.oraV + i]).sub(vb[B.huvud]).applyQuaternion(_qh).add(_huvud)
      _q.copy(_qh).multiply(_q2.setFromAxisAngle(X, -bak * 0.95 - ry * 0.3 - gal * 0.12 * sin(f + 1))).multiply(_q2.setFromAxisAngle(Z, -sd * (max(0, bak) * 0.3 + bb * 0.22 + ry * 0.35) - sk * 0.5)).multiply(_q2.setFromAxisAngle(this.oraax[i], sd * (lyss + ry * 0.7)))
      this.skriv(B.oraV + i, _p, _q)
    }
  }

  private benet(i: number, girk: number, nerlagd: number) {
    const { x, fx, fy, fz, fp } = this, l = this.ben[i], fram = l.fram, sd = l.sida, g = girk * (fram ? 0.7 : -0.3) + sd * 0.05
    _s.copy(l.rot).applyQuaternion(fram ? _qc : _qb).add(fram ? _brost : _bak)
    // Kotan över klöven. Klöven vrids kring spetsen, som står kvar
    vrid(_qa, g, -fp[i], 0)
    _f.set(fx[i], l.vila.y + fy[i], fz[i]); _w.copy(l.upp).applyQuaternion(_qa).add(_f) // _w = kotan
    if (fram) {
      _s.z += klamp((_w.z - _s.z + 0.05) * 0.24, -0.055, 0.055) // bogbladet glider med benet
      const D = _d.copy(_w).sub(_s).length(), over = D - (l.l1 + l.rak) * 0.998
      if (over > 0) { _s.addScaledVector(_d, min(over, 0.035) / D); _w.addScaledVector(_d, -max(0, over - 0.035) / D) } // räcker inte det följer klöven med
      // Rakt ben: armbågen hamnar där den måste. Svingat: armbågen väljer själv och framknäet viker sig
      _pol.set(sd * 0.1, 0.05, -1); led(_s, _w, l.l1, l.rak, _pol, _e)
      const a = klamp(0.62 - (_w.z - _s.z + 0.05) * 1.9, 0.05, 1.05), vk = this.vik[i]
      _k.set(sd * 0.06, -cos(a), -sin(a)).applyQuaternion(_q.setFromAxisAngle(Y, g)).multiplyScalar(l.l1).add(_s) // fri armbåge
      const fritt = vk * mjuk(1, 0.93, _k.distanceTo(_w) / l.rak)
      _e.lerp(_k, fritt).sub(_s).setLength(l.l1).add(_s)
      _pol.set(-sd * 0.03, 0.15, 1); led(_e, _w, l.l2, l.l3, _pol, _m) // _m = framknäet
      const w = nerlagd
      if (w > 0) {
        // På knä och liggande: underarmen framåt längs marken, skenbenet vikt bakåt under den
        _k.copy(_e).sub(_s).divideScalar(l.l1); _u.set(sd * 0.12, -0.62, -0.78).normalize(); _e.copy(_s).addScaledVector(_k.lerp(_u, w).normalize(), l.l1); _e.y = max(_e.y, 0.034)
        const ned = klamp((_e.y - 0.03) / l.l2, 0, 0.995)
        _k.copy(_m).sub(_e).normalize(); _u.set(-sd * 0.1, -ned, sqrt(1 - ned * ned)); _t.copy(_w).sub(_m).normalize(); _m.copy(_e).addScaledVector(_k.lerp(_u, w).normalize(), l.l2)
        _u.set(-sd * 0.2, -0.05, -1).normalize(); _w.copy(_m).addScaledVector(_t.lerp(_u, w).normalize(), l.l3); _w.y = max(_w.y, 0.02)
        vrid(_qa, g, -mix(fp[i], 1.72, w), 0)
      }
    } else {
      // Bakbenet: lår och skenben följs åt, så att de tre benen räknas som två
      const vinkel = l.rak * mix(1, 0.35, nerlagd), k = hypot(l.l1 + l.l3 * cos(vinkel), l.l3 * sin(vinkel)), beta = atan2(l.l3 * sin(vinkel), l.l1 + l.l3 * cos(vinkel))
      _d.copy(_w).sub(_s)
      const D = _d.length(), over = D - (k + l.l2) * 0.998
      if (over > 0) { _s.addScaledVector(_d, min(over, 0.03) / D); _w.addScaledVector(_d, -max(0, over - 0.03) / D); _d.copy(_w).sub(_s) }
      const L = max(1e-4, _d.length()), a = Math.acos(klamp((k * k + L * L - l.l2 * l.l2) / (2 * k * L), -1, 1))
      _d.divideScalar(L); _pol.set(sd * x[N.kna], 0.05, 1); _p.copy(_pol).addScaledVector(_d, -_pol.dot(_d)).normalize()
      _e.copy(_s).addScaledVector(_d, l.l1 * cos(a + beta)).addScaledVector(_p, l.l1 * sin(a + beta))
      const c = a + beta - vinkel; _m.copy(_w).addScaledVector(_d, -l.l3 * cos(c)).addScaledVector(_p, -l.l3 * sin(c))
      if (nerlagd > 0) _m.y = max(_m.y, 0.03)
    }
    _n.crossVectors(_k.copy(_w).sub(_s), fram ? _pol.set(sd * 0.1, 0.05, 1) : _pol).normalize()
    if (fram) _n.lerp(_t.set(-1, 0, 0), nerlagd).normalize()
    _u.copy(_e).sub(_s).normalize(); this.skriv(l.b0, _s, ram(_u, rat(_u, _n), _q1a).multiply(l.q1))
    _u.copy(_m).sub(_e).normalize(); this.skriv(l.b0 + 1, _e, ram(_u, rat(_u, _n), _q1a).multiply(l.q2))
    _u.copy(_w).sub(_m).normalize(); this.sken[i] = klamp(atan2(-_u.z, -_u.y) + (fram ? -0.025 : 0.128), -1, 2.6); this.skriv(l.b0 + 2, _m, ram(_u, rat(_u, _n), _q1a).multiply(l.q3))
    this.skriv(l.b0 + 3, _w, _qa)
  }

  /** Benets matris: flyttar punkter från viloläget till där benet är nu. */
  private skriv(i: number, p: Vector3, q: Quaternion, sx = 1, sy = sx, sz = sx) {
    const m = this.mat, o = i * 16, r = this.vb[i], { x, y, z, w } = q, x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2
    m[o] = (1 - yy - zz) * sx; m[o + 1] = (xy + wz) * sx; m[o + 2] = (xz - wy) * sx; m[o + 3] = 0
    m[o + 4] = (xy - wz) * sy; m[o + 5] = (1 - xx - zz) * sy; m[o + 6] = (yz + wx) * sy; m[o + 7] = 0
    m[o + 8] = (xz + wy) * sz; m[o + 9] = (yz - wx) * sz; m[o + 10] = (1 - xx - yy) * sz; m[o + 11] = 0
    m[o + 12] = p.x - (m[o] * r.x + m[o + 4] * r.y + m[o + 8] * r.z); m[o + 13] = p.y - (m[o + 1] * r.x + m[o + 5] * r.y + m[o + 9] * r.z); m[o + 14] = p.z - (m[o + 2] * r.x + m[o + 6] * r.y + m[o + 10] * r.z); m[o + 15] = 1
  }
}
