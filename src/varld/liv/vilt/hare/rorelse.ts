/**
 * Hur haren rör sig. En hållning är en rad siffror som glider mjukt mot sina mål, som hos katterna, men haren har egna leder och en egen gång:
 * bakbenen trampar ihop, framtassarna sätts i en i taget, och ryggen kröks och sträcks. Samma steg blir små skutt när den går sakta och
 * galopp när det går undan: bakfötterna landar då framför framfötternas spår, och haren svävar både utsträckt och ihopdragen.
 * Fötterna står kvar i marken medan kroppen går över dem, och benen räknas ut efteråt. Därför glider inget, oavsett fart och sväng.
 * Allt i harens ram: x åt vänster, y upp, z framåt. Inga nya objekt skapas medan den rör sig.
 */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { slump } from '../../../slump'
import type { Rorelse } from '../../typer'
import type { P3 } from '../../djur/kropp'
import { B, LEDER } from './kropp'

const { abs, atan2, cos, exp, floor, hypot, max, min, sin, sqrt, PI } = Math
const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const mjuk = (a: number, b: number, v: number) => { const t = klamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mot = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - exp(-k * dt))
const brak = (v: number) => v - floor(v)

/**
 * Hållningens siffror, i meter och radianer. by bz bv = bäckenets höjd, plats och vinkel (+ = framåt uppåt), cy cz cv = bringans,
 * hals = halsens höjd (0 = rakt fram, 1,57 = rakt upp) och hl dess längd, nick = nosen uppåt, ffz ffx bfz bfx = fötternas plats framåt och brett isär (fram, bak),
 * has = mellanfotens vinkel mot marken (0 = hälen i backen), svans = roten uppåt, ora = öronen bakåt (0 = upp, 1 = längs ryggen), oraut = isär, lock = slutna ögon,
 * armb och kna = utåt, hang = framtassarna hänger fritt framför bringan, mag = magen sjunker ner mot marken (meter).
 */
const S0 = { by: 0.206, bz: -0.135, bv: 0.12, cy: 0.19, cz: 0.098, cv: 0.02, hals: 0.85, hl: 1, nick: -0.18, ffz: 0.135, ffx: 1, bfz: -0.115, bfx: 1, has: 0.62, svans: -0.35, ora: 0.12, oraut: 0, lock: 0, armb: 0.12, kna: 0.3, hang: 0, mag: 0 }
type Siffror = typeof S0
const NAMN = Object.keys(S0) as (keyof Siffror)[], N = Object.fromEntries(NAMN.map((n, i) => [n, i])) as Record<keyof Siffror, number>
const rad = (bas: Siffror, o: Partial<Siffror> = {}) => { const s = { ...bas, ...o }; return Float32Array.from(NAMN, (n) => s[n]) }
const SITT: Siffror = { ...S0, by: 0.106, bz: -0.094, bv: 0.84, cy: 0.174, cz: 0.05, cv: 0.08, hals: 1.05, hl: 0.9, nick: -0.2, mag: 0.034, ffz: 0.088, ffx: 0.6, bfz: -0.016, bfx: 1.12, has: 0.05, svans: 0.35, ora: 0.2, kna: 0.16 }
const HALL = {
  sta: rad(S0, { bv: 0.34, cv: -0.1, by: 0.2, bz: -0.118, cz: 0.088, bfz: -0.092, ffz: 0.128 }),
  ga: rad(S0, { by: 0.197, cy: 0.184, bv: 0.1, hals: 0.7, nick: -0.2, ora: 0.3, ffx: 0.8, bfx: 1.25, svans: -0.7 }),
  spring: rad(S0, { by: 0.198, cy: 0.186, bv: 0, cv: 0, hals: 0.42, nick: -0.16, ora: 0.62, ffx: 0.65, bfx: 1.25, svans: -0.95, kna: 0.4 }),
  sitt: rad(SITT),
  spana: rad(SITT, { mag: 0, by: 0.138, bz: -0.094, bv: 1.12, cy: 0.352, cz: -0.026, cv: 1.12, hals: 1.4, hl: 1.05, nick: -0.12, bfz: -0.022, bfx: 1.12, has: 0.06, svans: 0.5, ora: 0.02, hang: 1, kna: 0.2 }),
  ligg: rad(SITT, { mag: 0.02, by: 0.094, bz: -0.112, bv: 0.42, cy: 0.092, cz: 0.066, cv: -0.12, hals: 0.42, hl: 0.75, nick: -0.1, ffz: 0.128, ffx: 0.9, bfz: -0.028, has: 0.02, svans: 0, ora: 1, oraut: -0.5, lock: 0.2, armb: 0.3, kna: 0.3 }),
  beta: rad(SITT, { by: 0.142, bz: -0.112, bv: 0.42, cy: 0.133, cz: 0.072, cv: -0.3, hals: -0.6, hl: 1, nick: -1.02, ffz: 0.128, ffx: 0.95, ora: 0.3, svans: 0.2 }),
  tugga: rad(SITT, { by: 0.14, cy: 0.166, cz: 0.07, cv: -0.02, hals: 0.72, hl: 0.8, ora: 0.32, nick: -0.28, ffz: 0.12 }),
  tvatta: rad(SITT, { by: 0.128, bz: -0.112, bv: 0.75, cy: 0.236, cz: 0.028, cv: 0.55, hals: 0.85, hl: 0.85, nick: -0.55, lock: 0.45, ora: 0.35, bfz: -0.045 })
}
type Slag = keyof typeof HALL

/** En hel cykel i åtta lägen, från det att bakfötterna landar: bäckenets och bringans höjd (meter), deras vinklar, och avståndet mellan dem (1 = som i vila). */
const SKUTT = {
  by: [-0.03, -0.034, -0.02, 0, 0.012, 0.03, 0.036, 0.006], cy: [0, 0.016, 0.03, 0.024, -0.004, -0.018, -0.022, -0.01],
  bv: [0.5, 0.42, 0.2, 0, -0.08, -0.02, 0.2, 0.46], cv: [-0.1, 0.06, 0.16, 0.12, -0.04, -0.18, -0.26, -0.22], kort: [0.76, 0.8, 0.95, 1.05, 1.06, 0.98, 0.84, 0.74]
}
const GALOPP = {
  by: [-0.012, -0.018, 0.012, 0.028, 0.03, 0.036, 0.034, 0.01], cy: [0.03, 0.05, 0.05, 0.03, -0.014, -0.026, -0.004, 0.014],
  bv: [0.78, 0.3, -0.12, -0.2, -0.12, 0.12, 0.52, 0.86], cv: [-0.34, 0.02, 0.2, 0.14, -0.1, -0.34, -0.56, -0.54], kort: [0.68, 0.92, 1.1, 1.13, 1.07, 0.95, 0.77, 0.65]
}
const KURVOR = ['by', 'cy', 'bv', 'cv', 'kort'] as const, PROV = 64
/** Jämna kurvor ur de åtta lägena, färdiga att slå upp i. */
const tabell = (o: Record<(typeof KURVOR)[number], number[]>) => { const ut = new Float32Array(KURVOR.length * PROV); KURVOR.forEach((n, k) => { const P = o[n]; for (let i = 0; i < PROV; i++) { const t = (i / PROV) * 8, j = floor(t), u = t - j, a = P[(j + 7) % 8], b = P[j], c = P[(j + 1) % 8], d = P[(j + 2) % 8]; ut[k * PROV + i] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u) } }); return ut }
const T_SKUTT = tabell(SKUTT), T_GALOPP = tabell(GALOPP)
const ur = (t: Float32Array, k: number, fas: number) => { const x = brak(fas) * PROV, i = floor(x) % PROV, o = k * PROV; return mix(t[o + i], t[o + ((i + 1) % PROV)], x - floor(x)) }
/** Mellanfotens vinkel genom ett steg: i marken (0 till 1), och sedan i luften (1 till 2). Först rullar hälen upp, sedan släpar foten med sulan uppåt och svänger fram. */
const HAS_SKUTT = [0.32, 0.1, 0.12, 0.45, 1.15, 1.5, 1.15, 0.5, 0.3], HAS_GALOPP = [0.55, 0.42, 0.6, 1.05, 1.65, 2.45, 1.7, 0.55, 0.45]
/** Framtassens vinkel på samma sätt: plus = handleden går fram över tårna, i luften viks tassen bakåt. */
const HAND_SKUTT = [-0.12, 0, 0.12, 0.32, 0.65, 1.1, 0.7, -0.1, -0.2], HAND_GALOPP = [-0.35, -0.05, 0.2, 0.5, 0.85, 1.6, 1.3, 0.1, -0.5]
const steg9 = (t: readonly number[], e: number) => { const x = klamp(e, 0, 2) * 4, i = min(7, floor(x)), u = x - i, a = t[max(0, i - 1)], b = t[i], c = t[i + 1], d = t[min(8, i + 2)]; return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u) }

interface Ben { fram: boolean; sida: number; b0: number; rot: Vector3; vila: Vector3; l1: number; l2: number; q1: Quaternion; q2: Quaternion; upp: Vector3 } // rot = fästets läge mot sitt ben i vila, upp = leden över foten räknat från trampdynan
const v3 = (p: P3) => new Vector3(...p)
const _d = new Vector3(), _p = new Vector3(), _u = new Vector3(), _w = new Vector3(), _n = new Vector3(), _e = new Vector3(), _s = new Vector3(), _t = new Vector3(), _nn = new Vector3(), _bak = new Vector3(), _brost = new Vector3(), _hals = new Vector3(), _huvud = new Vector3(), _pol = new Vector3(), _ta = new Vector3(), _tb = new Vector3()
const _q = new Quaternion(), _q2 = new Quaternion(), _qb = new Quaternion(), _qc = new Quaternion(), _qh = new Quaternion(), _q1a = new Quaternion(), _bas = new Matrix4(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)
/** Vridning ur gir (åt vänster), nick (nosen upp) och rull (vänster sida upp). */
function vrid(q: Quaternion, gir: number, nick: number, rull = 0) {
  q.setFromAxisAngle(Y, gir)
  if (nick) q.multiply(_q2.setFromAxisAngle(X, -nick))
  if (rull) q.multiply(_q2.setFromAxisAngle(Z, rull))
  return q
}
const ram = (u: Vector3, n: Vector3, ut: Quaternion) => ut.setFromRotationMatrix(_bas.makeBasis(u, n, _t.crossVectors(u, n)))
/** Benets plan, vinkelrätt mot riktningen u. */
function rat(u: Vector3, n: Vector3) { _nn.copy(n).addScaledVector(u, -n.dot(u)); if (_nn.lengthSq() < 1e-8) _nn.set(1, 0, 0); _nn.normalize() }

export class Harspel {
  readonly mat = new Float32Array(B.antal * 16)
  /** Så långt åt sidan och framåt som fläcken under kroppen ligger (radjur/skugga.ts). */
  readonly vag = { x: 0, z: 0 }
  private x = new Float32Array(HALL.sta); private v = new Float32Array(NAMN.length); private mal = new Float32Array(NAMN.length)
  private ben: Ben[]; private vb: Vector3[] = LEDER.ben.map(v3)
  /** Fötterna i harens ram, var de lyftes, och hur långt i luften de har kommit (-1 = i marken). */
  private fx = new Float32Array(4); private fy = new Float32Array(4); private fz = new Float32Array(4); private ax = new Float32Array(4); private az = new Float32Array(4); private steg = new Float32Array(4).fill(-1)
  private vinkel = new Float32Array(4); private takt = new Float32Array(4)
  private fas = 0; private tid = 0; private hallit = 0; private forra = ''; private slag: Slag = 'sta'; private gick = false; private iver = 0; private svang = 0; private fart = 0; private galopp = 0; private hastig = 0
  private gir = 0; private girv = 0; private nick = 0; private nickv = 0; private snegla = 1; private snegel = 0; private snegelNick = 0
  private blunda = 2; private blund = 0.18; private orav = 2; private orm = new Float32Array([0, 0]); private orag = new Float32Array([0, 0]); private slang = 0; private slangv = 0; private forrcy = 0; private forrvy = 0
  private uppe = 0; private uppetid = 4; private nosa = 1; private nosar = 1; private tvatt = 0; private rnd: () => number; private sidan: number; private a0: number; private ls: number; private e0: number; private h0: number

  constructor(fro: number, private skala: number) {
    this.rnd = slump(fro); this.sidan = fro % 2 ? 1 : -1; this.fas = this.rnd() * 0.01; this.tid = this.rnd() * 50
    const vb = this.vb, d = vb[B.brost].clone().sub(vb[B.bak])
    this.a0 = atan2(d.y, d.z); this.ls = d.length(); this.e0 = atan2(vb[B.huvud].y - vb[B.hals].y, vb[B.huvud].z - vb[B.hals].z)
    const gor = (fram: boolean, sida: number, b0: number, S: P3, E: P3, W: P3, F: P3): Ben => {
      const s = v3(S), e = v3(E), w = v3(W), u1 = e.clone().sub(s).normalize(), u2 = w.clone().sub(e).normalize(), n = new Vector3().crossVectors(w.clone().sub(s), e.clone().sub(s)).normalize()
      return { fram, sida, b0, rot: s.clone().sub(vb[fram ? B.brost : B.bak]), vila: v3(F), l1: e.distanceTo(s), l2: w.distanceTo(e), q1: ram(u1, n, new Quaternion()).invert(), q2: ram(u2, n, new Quaternion()).invert(), upp: w.clone().sub(v3(F)) }
    }
    this.ben = [...LEDER.fram.map((l, i) => gor(true, i ? -1 : 1, i ? B.framH : B.framV, l.S, l.E, l.W, l.F)), ...LEDER.bak.map((l, i) => gor(false, i ? -1 : 1, i ? B.bakH : B.bakV, l.H, l.K, l.A, l.F))]
    this.h0 = atan2(this.ben[2].upp.y, -this.ben[2].upp.z)
    this.ben.forEach((l, i) => { this.fx[i] = l.vila.x; this.fz[i] = l.fram ? S0.ffz : S0.bfz })
    this.uppdatera(0, { fart: 0, svang: 0, hallning: 'sta', blick: [0, 0] })
  }

  /** Ställer allt genast i läge, utan övergång. */
  hoppa(r: Readonly<Rorelse>, sekunder = 3) { for (let i = 0; i < sekunder * 60; i++) this.uppdatera(1 / 60, r) }

  private valj(r: Readonly<Rorelse>, gar: boolean, dt: number): Slag {
    const h = r.hallning
    this.hallit = h === this.forra ? this.hallit + dt : 0; this.forra = h
    if (h === 'beta') {
      // Tuggar med huvudet uppe då och då, men aldrig medan den tar ett kliv
      if ((this.uppetid -= dt) < 0) { this.uppe = this.uppe ? 0 : 1; this.uppetid = this.uppe ? 1.6 + this.rnd() * 3 : 4 + this.rnd() * 7 }
      return this.uppe && !gar ? 'tugga' : 'beta'
    }
    if (gar) return h === 'spring' || abs(r.fart) > 2.4 ? 'spring' : 'ga'
    return h === 'sitt' || h === 'ligg' || h === 'spana' || h === 'tvatta' ? h : 'sta'
  }

  uppdatera(dt: number, r: Readonly<Rorelse>) {
    dt = min(dt, 0.05)
    const { x, v, mal, vb, ben, fx, fy, fz, steg, vinkel, takt } = this, fart = r.fart / this.skala, va = abs(fart), gar = va > 0.02
    this.tid += dt
    const s = (this.slag = this.valj(r, gar, dt)), t = this.tid
    this.fart = mot(this.fart, fart, 10, dt); this.svang = mot(this.svang, klamp(r.svang, -4, 4), 9, dt); this.iver = mot(this.iver, gar ? 1 : 0, gar ? 9 : 6, dt)
    const f0 = max(0, abs(this.fart)), gal = (this.galopp = mjuk(1.7, 4.2, f0)), krypa = 1 - mjuk(0.3, 0.75, f0)

    // Hållningen: varje siffra är en fjäder utan översving
    mal.set(HALL[s])
    const om = gar ? 11 : s === 'spana' ? 7 : s === 'ligg' ? 4.5 : s === 'beta' || s === 'tugga' ? 5.5 : 6.5
    for (let i = 0; i < mal.length; i++) { v[i] += ((mal[i] - x[i]) * om * om - 2 * om * v[i]) * dt; x[i] += v[i] * dt }

    // Stegets längd och takt följer farten: 0,3 m i de minsta kliven, 1,8 m i 6 m/s och 3,6 m i 14 m/s
    const langd = 0.16 + 0.36 * va ** 0.86, Ta = gar ? langd / va : 1, dbak = min(mix(0.62, 0.8, krypa), 0.45 / langd), dfram = min(mix(0.62, 0.8, krypa), 0.27 / langd)
    takt[0] = mix(0.48, 0.5, krypa); takt[1] = takt[0] + mix(mix(0.1, 0.075, gal), 0.22, krypa); takt[2] = 0; takt[3] = 0.05 * gal
    if (this.sidan < 0) { const a = takt[0]; takt[0] = takt[1]; takt[1] = a; takt[2] = takt[3]; takt[3] = 0 }
    if (gar && !this.gick) this.fas = min(takt[0], takt[1]) + dfram - 1 + 0.001 // börjar med att lyfta en framtass, bakfötterna står kvar
    if (gar) this.fas += (dt / Ta) * (fart < 0 ? -1 : 1)
    this.gick = gar

    // Fötterna. Marken rör sig bakåt under haren, som först vrider sig och sedan flyttas (som i regi.ts)
    const dz = -fart * dt, dg = -r.svang * dt, c0 = cos(dg), s0 = sin(dg)
    let ute = 0
    for (let i = 0; i < 4; i++) {
      const l = ben[i], k = l.fram ? 0 : 2, nx = abs(l.vila.x) * l.sida * (l.fram ? x[N.ffx] : x[N.bfx]), nz = l.fram ? x[N.ffz] : x[N.bfz], px = fx[i], pz = fz[i], andel = l.fram ? dfram : dbak
      fx[i] = px * c0 + pz * s0; fz[i] = pz * c0 - px * s0 + dz
      if (gar) {
        const p = brak(this.fas - takt[i]), H = l.fram ? mix(0.032, 0.085, gal) : mix(0.04, 0.115, gal)
        const st = fart * andel * Ta, mitt = nz + (l.fram ? mix(0, 0.02, gal) : mix(0, 0.015, gal)), g = (r.svang * andel * Ta) / 2, cg = cos(g), sg = sin(g), lx = nx * cg + mitt * sg, lz = mitt * cg - nx * sg + st / 2
        if (p < andel) {
          // Landade den mitt emellan två bilder har marken bara hunnit bära den en del av tiden
          if (steg[i] >= 0) { fx[i] = lx; fz[i] = lz - fart * p * Ta }
          steg[i] = -1; fy[i] = 0; const e = p / andel; vinkel[i] = l.fram ? mix(steg9(HAND_SKUTT, e), steg9(HAND_GALOPP, e), gal) : mix(steg9(HAS_SKUTT, e) * mix(1, 0.6, krypa), steg9(HAS_GALOPP, e), gal)
        } else {
          if (steg[i] < 0) { this.ax[i] = fx[i]; this.az[i] = fart > 0 ? max(fz[i], mitt - st / 2 - 0.05 * (1 - gal)) : fz[i] } // bilden kan ha missat avstampet när det går fort
          const e = (steg[i] = (p - andel) / (1 - andel))
          // Foten släpar kvar en stund där den lyftes medan kroppen svävar utsträckt, och svänger sedan fram
          const w = mix(mjuk(0, 1, e), l.fram ? mjuk(0.12, 0.86, e) : mjuk(0.2, 0.96, e), gal), slap = -min(0.1, fart * Ta * (1 - andel) * 0.12) * sin(PI * min(1, e * 1.7)) * (1 - w)
          fz[i] = mix(this.az[i], lz, w) + slap
          fx[i] = mix(this.ax[i], lx, w) + l.sida * sin(PI * e) * (l.fram ? -0.004 : 0.016 * gal)
          if (l.fram) fz[i] += gal * 0.05 * sin(PI * mjuk(0.5, 1, e)) // sträcker sig längst fram strax före marken
          fy[i] = H * sin(PI * e ** (l.fram ? mix(0.8, 1.1, gal) : 0.72)) ** mix(0.8, l.fram ? 0.55 : 0.8, gal) * mix(1, 0.45, krypa)
          vinkel[i] = l.fram ? mix(steg9(HAND_SKUTT, 1 + e), steg9(HAND_GALOPP, 1 + e), gal) : mix(steg9(HAS_SKUTT, 1 + e) * mix(1, 0.6, krypa), steg9(HAS_GALOPP, 1 + e), gal)
        }
      } else {
        const vill = l.fram ? 0 : x[N.has]
        if (steg[i] >= 0) {
          // Ett eget litet steg till där foten ska stå
          const kvar = hypot(fx[i] - nx, fz[i] - nz), e = (steg[i] = min(kvar > 0.02 ? 0.92 : 1, steg[i] + dt / (l.fram ? 0.17 : 0.2))), w = min(1 - (1 - mjuk(0, 1, e)) ** 0.6, (2.2 * dt) / max(kvar, 1e-4))
          fx[i] = mix(fx[i], nx, w); fz[i] = mix(fz[i], nz, w); fy[i] = max(fy[i] * (1 - e), sin(PI * e) * 0.022); vinkel[i] = mot(vinkel[i], vill + (l.fram ? 0.4 : 0.25) * sin(PI * e), 18, dt)
          if (e >= 1) { steg[i] = -1; fy[i] = 0 }
        } else { fy[i] = 0; vinkel[i] = mot(vinkel[i], vill, 12, dt); const d = hypot(fx[i] - nx, fz[i] - nz); if (d > (l.fram ? 0.012 : 0.018)) ute |= 1 << (k + (l.sida < 0 ? 1 : 0)) }
      }
    }
    // Stående flyttar den en framtass i taget, men bakfötterna i ett litet skutt
    if (!gar && ute) {
      const luft = max(steg[0], steg[1]) >= 0 || max(steg[2], steg[3]) >= 0
      if (!luft) { if (ute & 12) steg[2] = steg[3] = 0; else steg[ute & 1 ? 0 : 1] = 0 }
    }

    // Kroppen: ryggen kröks när bakfötterna går fram och sträcks när de skjuter ifrån
    const iv = this.iver, fas = this.fas, amp = iv * mix(mix(0.6, 1.05, mjuk(0.4, 1.6, f0)), 1, gal) * mix(1, 0.45, krypa), k = (n: number) => mix(ur(T_SKUTT, n, fas), ur(T_GALOPP, n, fas), gal)
    const kby = k(0) * amp, kcy = k(1) * amp, kbv = k(2) * amp, kcv = k(3) * amp, kort = 1 + (k(4) - 1) * amp, still = 1 - iv, andas = sin(t * mix(7.5, 13, this.hastig)), sv = this.svang * iv
    this.hastig = mot(this.hastig, gar ? gal : 0, gar ? 0.4 : 0.12, dt)
    // Lutar sig in i svängen, mer ju fortare det går
    const lut = klamp((this.fart * this.svang) / 9.81, -0.65, 0.65) * 0.7 * iv, girk = klamp(sv * 0.13, -0.4, 0.4), dyk = min(1, still * 1)
    _bak.set(0, x[N.by] + kby, x[N.bz] + (1 - kort) * 0.13)
    _brost.set(0, x[N.cy] + kcy, x[N.cz] - (1 - kort) * 0.1)
    if (girk) { const d = _brost.z - _bak.z; _brost.x += sin(girk * 0.5) * d; _bak.x -= sin(girk * 0.3) * 0.02 }
    _bak.x += lut * _bak.y; _brost.x += lut * _brost.y; _bak.y *= 1 - lut * lut * 0.4; _brost.y *= 1 - lut * lut * 0.4
    _bak.x += sin(t * 0.43) * 0.0012 * dyk
    vrid(_qb, -girk * 0.6, x[N.bv] + kbv, -lut); vrid(_qc, girk, x[N.cv] + kcv, -lut)
    this.skriv(B.bak, _bak, _qb)
    this.skriv(B.brost, _brost, _qc, 1 + andas * mix(0.006, 0.014, this.hastig))
    // Ryggen däremellan är en mjuk kurva med de två ändarnas riktning. Dras de ihop buktar den uppåt
    _ta.copy(vb[B.brost]).sub(vb[B.bak]); _tb.copy(_ta).applyQuaternion(_qc); _ta.applyQuaternion(_qb)
    for (let i = 0; i < 3; i++) {
      const e = (i + 1) / 4, e2 = e * e, e3 = e2 * e, h1 = 2 * e3 - 3 * e2 + 1, h2 = e3 - 2 * e2 + e, h3 = 3 * e2 - 2 * e3, h4 = e3 - e2, g1 = 6 * e2 - 6 * e, g2 = 3 * e2 - 4 * e + 1, g4 = 3 * e2 - 2 * e
      _p.set(0, 0, 0).addScaledVector(_bak, h1).addScaledVector(_ta, h2).addScaledVector(_brost, h3).addScaledVector(_tb, h4)
      _d.set(0, 0, 0).addScaledVector(_bak, g1).addScaledVector(_ta, g2).addScaledVector(_brost, -g1).addScaledVector(_tb, g4)
      vrid(_q, atan2(_d.x, hypot(_d.y, _d.z)), atan2(_d.y, _d.z) - this.a0, -lut)
      this.skriv(B.rygg + i, _p, _q)
      if (i === 1) { _d.copy(vb[B.mage]).sub(vb[B.rygg + 1]).applyQuaternion(_q).add(_p); _d.y = max(_d.y - x[N.mag], 0.03); this.skriv(B.mage, _d, _q, 1 + andas * mix(0.014, 0.03, this.hastig), 1 + andas * mix(0.01, 0.022, this.hastig)) }
    }

    this.huvudet(dt, r, iv, girk, kcy)
    // Svansen: släpar lite efter, och hålls ner så att den svarta ovansidan syns
    _p.copy(vb[B.svans]).sub(vb[B.bak]).applyQuaternion(_qb).add(_bak)
    this.skriv(B.svans, _p, vrid(_q, -girk * 1.2 + sin(t * 0.7) * 0.05, -(x[N.svans] - kbv * 0.6) + (x[N.bv] + kbv) * 0.35, 0))
    for (let i = 0; i < 4; i++) this.benet(i, girk)

    // Skuggan följer kroppen, och de små under fötterna krymper bort när foten lyfts
    const dx = _brost.x - _bak.x, dl = hypot(dx, _brost.z - _bak.z)
    _p.set((_bak.x + _brost.x) / 2 + this.vag.x, 0, (_bak.z + _brost.z) / 2 + this.vag.z)
    this.skriv(B.mark, _p, _q.setFromAxisAngle(Y, atan2(dx, _brost.z - _bak.z) * mjuk(0.05, 0.15, dl)), 1, 1, mix(0.62, 1, klamp(dl / this.ls)))
    for (let i = 0; i < 4; i++) { const fr = ben[i].fram ? 1 - klamp(x[N.hang] + this.tvatt) : 1, q = max(0.001, klamp(1 - fy[i] / 0.06) * fr); _p.set(fx[i], 0, fz[i]); this.skriv(B.fot + i, _p, _q.identity(), q, 1, q) }
  }

  private huvudet(dt: number, r: Readonly<Rorelse>, iv: number, girk: number, kcy: number) {
    const { x, vb, rnd, slag: s } = this, t = this.tid, tv = s === 'tvatta' && this.hallit > 0.5
    this.tvatt = mot(this.tvatt, tv ? 1 : 0, 6, dt)
    // Egna små blickar när ingen bett den titta åt något håll. Med nosen i gräset rör den sig bara lite
    const ner = s === 'beta' ? 1 : 0, lugn = tv || ner ? 0.25 : 1
    if ((this.snegla -= dt) < 0) { this.snegla = 1.6 + rnd() * 4; const a = s === 'spana' ? 0.7 : s === 'ligg' ? 0.12 : iv > 0.5 ? 0.12 : 0.4; this.snegel = (rnd() * 2 - 1) * a; this.snegelNick = (rnd() - 0.45) * 0.14 }
    const egen = (1 - klamp((abs(r.blick[0]) + abs(r.blick[1])) * 4) * 0.85) * (ner ? 1.6 : 1), vill = klamp((r.blick[0] + this.snegel * egen) * lugn + this.svang * iv * 0.12, -1.35, 1.35), villn = klamp((r.blick[1] + this.snegelNick * egen) * lugn, -0.7, 0.7), om = s === 'spana' ? 11 : 7.5
    this.girv += ((vill - this.gir) * om * om - 2 * om * this.girv) * dt; this.gir += this.girv * dt
    this.nickv += ((villn - this.nick) * om * om - 2 * om * this.nickv) * dt; this.nick += this.nickv * dt
    // Tvätten, 9 sekunder: gnider nosen med båda framtassarna, och drar sedan ett öra mellan dem
    const c = max(0, this.hallit - 0.5) % 9, dra = this.tvatt * mjuk(4.6, 5.1, c) * (1 - mjuk(8.1, 8.6, c)), gnid = this.tvatt * (1 - mjuk(4.2, 4.7, c)) * mjuk(0.2, 0.6, c), sd = this.sidan
    const tugg = s === 'beta' || s === 'tugga' ? 1 : 0, en = x[N.hals] + this.nick * 0.35 - this.galopp * iv * kcy * 3, gn = girk + this.gir * 0.4
    _hals.copy(vb[B.hals]).sub(vb[B.brost]).applyQuaternion(_qc).add(_brost)
    vrid(_q, gn, en - this.e0)
    this.skriv(B.hals, _hals, _q)
    _huvud.copy(vb[B.huvud]).sub(vb[B.hals]).multiplyScalar(x[N.hl]).applyQuaternion(_q).add(_hals)
    if (ner) _huvud.z += sin(t * 1.1) * 0.004
    // Huvudet hålls stadigt medan kroppen kastas upp och ner
    vrid(_qh, girk * 0.7 + this.gir + (ner ? sin(t * 0.8) * 0.12 : 0) - dra * sd * 0.25, x[N.nick] + this.nick * 0.9 + gnid * (0.1 * sin(t * 15) - 0.1) - dra * 0.1 + tugg * 0.012 * sin(t * 21), sin(t * 0.57) * 0.025 * (1 - iv) - this.gir * 0.05 - dra * sd * 0.5)
    this.skriv(B.huvud, _huvud, _qh)
    // Nosen rör sig nästan jämt på en vaken hare, ibland står den still en stund. Käken maler åt sidan när den tuggar
    if ((this.nosa -= dt) < 0) { this.nosar = rnd() < 0.75 ? 1 : 0.1; this.nosa = 1 + rnd() * 4 }
    const nr = (1 - iv) * this.nosar * (s === 'ligg' ? 0.5 : 1) * sin(t * 24)
    _p.copy(vb[B.nos]).sub(vb[B.huvud]); _p.y += nr * 0.0009; _p.z -= nr * 0.0003; _p.applyQuaternion(_qh).add(_huvud)
    this.skriv(B.nos, _p, _q.copy(_qh).multiply(_q2.setFromAxisAngle(X, -nr * 0.05)))
    _p.copy(vb[B.kak]).sub(vb[B.huvud]); _p.x += tugg * sin(t * 21) * 0.0016; _p.y -= tugg * (0.5 + 0.5 * sin(t * 21 + 1)) * 0.0016; _p.applyQuaternion(_qh).add(_huvud)
    this.skriv(B.kak, _p, _qh)
    // Blinkar sällan
    if ((this.blunda -= dt) < -this.blund) { this.blund = 0.16; this.blunda = 3 + rnd() * 7 }
    const slut = klamp(max(x[N.lock], this.blunda < 0 ? sin((PI * -this.blunda) / this.blund) ** 0.6 : 0))
    for (let i = 0; i < 2; i++) { _p.copy(vb[B.lockV + i]).sub(vb[B.huvud]).applyQuaternion(_qh).add(_huvud); this.skriv(B.lockV + i, _p, _q.copy(_qh).multiply(_q2.setFromAxisAngle(_n.set(i ? 0.36 : -0.36, 0, 0.93), (i ? 1 : -1) * slut * 1.48))) }

    // Öronen vrids var för sig åt det håll den lyssnar. De släpar efter när kroppen kastas uppåt, mest i topparna
    if ((this.orav -= dt) < 0) { this.orav = 0.7 + rnd() * 3; const i = rnd() < 0.5 ? 0 : 1; this.orm[i] = rnd() < 0.45 ? 0 : (rnd() * 1.9 - 0.7) * (s === 'ligg' ? 0.2 : iv > 0.5 ? 0.4 : 1) }
    const vy = dt > 0 ? (_huvud.y - this.forrcy) / dt : this.forrvy; this.forrcy = _huvud.y
    const acc = dt > 0 ? klamp((vy - this.forrvy) / dt, -40, 40) : 0; this.forrvy = vy
    if (dt > 0) { this.slangv += ((acc * 0.012 - this.slang) * 260 - 20 * this.slangv) * dt; this.slang += this.slangv * dt }
    const huvn = x[N.nick] + this.nick * 0.9, bakat = x[N.ora] + this.galopp * iv * mjuk(5, 12, abs(this.fart)) * 0.2
    for (let i = 0; i < 2; i++) {
      const sida = i ? -1 : 1, o = i ? B.oraH : B.oraV, drag = dra * (sida === sd ? 1 : 0)
      this.orag[i] = mot(this.orag[i], this.orm[i], 9, dt)
      const gir = sida * (-0.45 + this.orag[i] * (1 - bakat * 0.7) + bakat * 0.35), bak = bakat * 1.42 + klamp(-huvn - 0.15, 0, 1.2) * 0.85 * (1 - drag) + klamp(this.slang, -0.3, 0.35) + (this.orag[i] > 0.6 ? 0.12 : 0), ut = x[N.oraut] * 0.2 - bakat * 0.1
      _p.copy(vb[o]).sub(vb[B.huvud]).applyQuaternion(_qh).add(_huvud)
      // Bakåt först, sedan runt örats egen axel. Örat som tvättas dras fram och ner vid sidan av kinden
      _q.copy(_qh).multiply(_q2.setFromAxisAngle(X, -bak * (1 - drag) + drag * 1.75)).multiply(_q2.setFromAxisAngle(Z, -sida * (ut + drag * 0.3))).multiply(_q2.setFromAxisAngle(_n.set(sida * 0.19, 0.957, -0.21), gir * (1 - drag)))
      this.skriv(o, _p, _q)
      _d.copy(vb[o + 1]).sub(vb[o]).applyQuaternion(_q).add(_p)
      this.skriv(o + 1, _d, _q.multiply(_q2.setFromAxisAngle(X, -klamp(this.slang * 1.3, -0.5, 0.5) - bakat * 0.1 + drag * 0.55)))
      if (drag > 0.01 || (sida === sd && this.tvatt > 0)) this.orsp.copy(_d)
    }
    this.gnid = gnid; this.dra = dra; this.stryk = brak((c - 5) / 1.15)
  }
  private orsp = new Vector3(); private gnid = 0; private dra = 0; private stryk = 0

  private benet(i: number, girk: number) {
    const { x, fx, fy, fz, vinkel } = this, l = this.ben[i], fram = l.fram, g = girk * (fram ? 0.8 : -0.4)
    _s.copy(l.rot).applyQuaternion(fram ? _qc : _qb).add(fram ? _brost : _bak)
    const foty = l.vila.y + fy[i]
    let pitch = fram ? vinkel[i] : vinkel[i] - this.h0
    if (fram) { const d = fz[i] - _s.z; _s.z += klamp(d * 0.3, -0.035, 0.035) * (1 - x[N.hang]); _s.y += min(0.012, abs(d) * 0.05) } // skulderbladet glider med
    vrid(_q, g + l.sida * 0.04, -pitch, 0)
    _w.copy(l.upp).applyQuaternion(_q).add(_t.set(fx[i], foty, fz[i]))
    if (!fram) {
      // Når inte benet lyfter hälen, och är foten för nära sänks den, annars slår knät över
      const nar = (l.l1 + l.l2) * 0.965
      for (let n = 0; n < 4; n++) { const q = _w.distanceTo(_s), d = q > nar ? q - nar : q < 0.08 ? q - 0.08 : 0; if (!d) break; pitch += (d / 0.0976) * 1.1; vrid(_q, g + l.sida * 0.04, -pitch, 0); _w.copy(l.upp).applyQuaternion(_q).add(_t.set(fx[i], foty, fz[i])) }
    } else {
      const hang = klamp(x[N.hang])
      if (hang > 0.001) {
        // Upprätt: tassarna hänger slappt framför bringan
        _u.set(l.sida * 0.019, -0.088 + sin(this.tid * 0.9 + i) * 0.002, -0.004 - i * 0.004).applyQuaternion(_qc).add(_brost)
        _w.lerp(_u, mjuk(0, 1, hang)); pitch = mix(pitch, 0.35 + i * 0.12, hang); vrid(_q, g - l.sida * 0.15 * hang, -pitch, 0)
      }
      const tv = this.tvatt
      if (tv > 0.001) {
        // Tvätten: gnider från ögonen fram mot nosen, eller stryker längs örat med en tass på var sida
        const v = this.tid * 7.5, a = 0.5 + 0.5 * sin(v), st = mjuk(0.05, 0.9, this.stryk)
        _u.set(l.sida * mix(0.013, 0.021, a), mix(-0.03, -0.006, a) + 0.006, mix(0.107, 0.076, a)).applyQuaternion(_qh).add(_huvud)
        _pol.set(l.sida * 0.014, -0.045, 0.1).applyQuaternion(_qh).add(_huvud); _u.lerpVectors(_pol, _u, this.gnid)
        if (this.dra > 0.001) { const o = this.sidan > 0 ? B.oraV : B.oraH; _pol.copy(this.vb[o]).sub(this.vb[B.huvud]).applyQuaternion(_qh).add(_huvud); _pol.lerp(this.orsp, mix(0.35, 1.35, st)); _pol.x += l.sida * 0.012; _pol.y -= 0.012; _pol.z += 0.008; _u.lerp(_pol, this.dra) }
        _u.y -= 0.022
        _w.lerp(_u, mjuk(0, 1, tv)); pitch = mix(pitch, -2.6, tv); vrid(_q, g - l.sida * 0.35 * tv, -pitch, 0)
      }
    }
    // Två ben och en led: var hamnar armbågen eller knät? En lyft tass når inte längre än benet
    const l1 = l.l1, l2 = l.l2, fri = this.steg[i] >= 0 || (fram && !this.gick)
    if (fri) { _d.copy(_w).sub(_s); const nar = (l1 + l2) * 0.97, q = _d.length(); if (q > nar) _w.addScaledVector(_d, nar / q - 1) }
    else if (fram) { _d.copy(_w).sub(_s); const q = _d.length(), d = q - (l1 + l2) * 0.985; if (d > 0) _s.addScaledVector(_d, min(d, 0.024) / q) } // en tass som blivit efter drar med sig skulderbladet
    _d.copy(_w).sub(_s)
    const L = max(_d.length(), 1e-4), a = klamp((l1 * l1 - l2 * l2 + L * L) / (2 * L), -l1, l1), hh = sqrt(max(0, l1 * l1 - a * a))
    _d.divideScalar(L)
    if (fram) { _pol.set(l.sida * x[N.armb], 0.1, -1).applyQuaternion(_qc); if (this.tvatt > 0.001) _pol.lerp(_u.set(l.sida * 0.45, -1, -0.25), this.tvatt) } else _pol.set(l.sida * x[N.kna], -0.6, 1).applyQuaternion(_qb)
    _p.copy(_pol).addScaledVector(_d, -_pol.dot(_d)).normalize()
    _e.copy(_s).addScaledVector(_d, L > l1 + l2 ? (L * l1) / (l1 + l2) : a).addScaledVector(_p, hh)
    _e.y = max(_e.y, 0.016)
    _n.crossVectors(_d, _p).normalize()
    _u.copy(_e).sub(_s).normalize(); rat(_u, _n); this.skriv(l.b0, _s, ram(_u, _nn, _q1a).multiply(l.q1))
    _u.copy(_w).sub(_e).normalize(); rat(_u, _n); this.skriv(l.b0 + 1, _e, ram(_u, _nn, _q1a).multiply(l.q2))
    this.skriv(l.b0 + 2, _w, _q)
    // Tårna ligger platt i marken och följer med foten i luften
    if (!fram) { _p.copy(l.upp).applyQuaternion(_q).negate().add(_w); this.skriv(l.b0 + 3, _p, vrid(_q, g + l.sida * 0.04, -max(0, pitch - 0.35) * mjuk(0, 0.03, fy[i]), 0)) }
  }

  /** Benets matris: flyttar punkter från viloläget till där benet är nu, i harens egen storlek. */
  private skriv(i: number, p: Vector3, q: Quaternion, sx = 1, sy = 1, sz = sx) {
    const m = this.mat, o = i * 16, k = this.skala, r = this.vb[i], { x, y, z, w } = q, x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2
    sx *= k; sy *= k; sz *= k
    m[o] = (1 - yy - zz) * sx; m[o + 1] = (xy + wz) * sx; m[o + 2] = (xz - wy) * sx; m[o + 3] = 0
    m[o + 4] = (xy - wz) * sy; m[o + 5] = (1 - xx - zz) * sy; m[o + 6] = (yz + wx) * sy; m[o + 7] = 0
    m[o + 8] = (xz + wy) * sz; m[o + 9] = (yz - wx) * sz; m[o + 10] = (1 - xx - yy) * sz; m[o + 11] = 0
    m[o + 12] = p.x * k - (m[o] * r.x + m[o + 4] * r.y + m[o + 8] * r.z); m[o + 13] = p.y * k - (m[o + 1] * r.x + m[o + 5] * r.y + m[o + 9] * r.z); m[o + 14] = p.z * k - (m[o + 2] * r.x + m[o + 6] * r.y + m[o + 10] * r.z); m[o + 15] = 1
  }
}
