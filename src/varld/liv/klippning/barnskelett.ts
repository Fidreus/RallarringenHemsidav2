/**
 * Benens matriser för barnet på 12, ur samma rad av tal som de andra människornas hållningar (manniska/pose.ts) men med barnets mått (barnkropp.ts).
 * Ledernas ordning och namn är desamma, så nätet ritas med de vuxnas material. Raden slang är här axlarnas väg framåt, vänster och höger.
 */
import { Bone, Matrix4, Quaternion, Skeleton, Vector3 } from 'three/webgpu'
import { abs, cos, klamp, lin, max, sin, sqrt, type P3 } from '../manniska/form'
import { ARMSTEG, B, BENSTEG, ca, HAKA, LED, sa } from '../manniska/kropp'
import { ARM, FOT, handram, I, skrivArm, vrid, type Pose } from '../manniska/pose'
import { ANSIKTE, BB, BLED, HAND, OVER, SKALLE, UNDER } from './barnkropp'

const v = (p: P3) => new Vector3(...p), vs = (p: P3, s: number) => new Vector3(p[0] * s, p[1], p[2])
const VILA = { back: v(BLED.back), rygg: v(BLED.rygg), brost: v(BLED.brost), hals: v(BLED.hals), huvud: v(BLED.huvud) }, STORT = v(LED.huvud)
const par = (p: P3) => [vs(p, 1), vs(p, -1)], AXEL = par(BLED.axel), HOFT = par(BLED.hoft), KNA = par(BLED.kna), ANKEL = par(BLED.ankel), TA = par(BLED.ta)
const LAR = HOFT[0].distanceTo(KNA[0]), SMAL = KNA[0].distanceTo(ANKEL[0])
export const BENL = LAR + SMAL, ARML = OVER + UNDER
/** Tårnas och hälens plats från vristen: där vrider sig foten mot marken. */
export const TAN = BLED.ta[2] - BLED.ankel[2], HALEN = -0.047
const _m = new Matrix4(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _q = new Quaternion(), _X = new Vector3(1, 0, 0), _Z = new Vector3(0, 0, 1), ETT = new Vector3(1, 1, 1)
const ram = (d: Vector3, f: Vector3, ut: Quaternion) => ut.setFromRotationMatrix(_m.makeBasis(d, f, _c.crossVectors(d, f)))
const ARMD = [new Vector3(sa, -ca, 0), new Vector3(-sa, -ca, 0)], BAK = new Vector3(0, 0, -1)
const ARMVILA = ARMD.map((d) => ram(d, _a.crossVectors(BAK, d), new Quaternion()).invert()), benvila = (a: Vector3[], b: Vector3[]) => [0, 1].map((i) => { const d = b[i].clone().sub(a[i]).normalize(); return ram(d, _a.crossVectors(_Z, d).normalize(), new Quaternion()).invert() }), LARVILA = benvila(HOFT, KNA), SMALVILA = benvila(KNA, ANKEL)

/** Bålen: ställs innan armarna kan placeras. */
class Barnbal {
  pBack = new Vector3(); qBack = new Quaternion(); pRygg = new Vector3(); qRygg = new Quaternion(); pBrost = new Vector3(); qBrost = new Quaternion(); pHals = new Vector3(); qHals = new Quaternion(); pHuvud = new Vector3(); qHuvud = new Quaternion()
  axel = [new Vector3(), new Vector3()]
  stall(P: Pose) {
    const led = (p: Vector3, q: Quaternion, fran: Vector3, pf: Vector3, qf: Quaternion, vila: Vector3, k: number, n: number, g: number, r: number) => { p.subVectors(vila, fran).applyQuaternion(qf).add(pf); q.copy(qf).multiply(vrid(n * k, g * k, r * k, _q)) }
    this.pBack.set(P[0], P[1], P[2]).add(VILA.back); vrid(P[3], P[4], P[5], this.qBack)
    led(this.pRygg, this.qRygg, VILA.back, this.pBack, this.qBack, VILA.rygg, 0.45, P[6], P[7], P[8]); led(this.pBrost, this.qBrost, VILA.rygg, this.pRygg, this.qRygg, VILA.brost, 0.55, P[6], P[7], P[8])
    led(this.pHals, this.qHals, VILA.brost, this.pBrost, this.qBrost, VILA.hals, 0.4, P[9], P[10], P[11]); led(this.pHuvud, this.qHuvud, VILA.hals, this.pHals, this.qHals, VILA.huvud, 0.6, P[9], P[10], P[11])
    for (let i = 0; i < 2; i++) this.axel[i].copy(AXEL[i]).sub(VILA.brost).add(_a.set(0, P[I.axlar + i], P[I.slang + i])).applyQuaternion(this.qBrost).add(this.pBrost)
  }
  /** En punkt på huvudet, given i den vuxna skallens mått som nätet är byggt i. */
  pahuvud(x: number, y: number, z: number, ut: Vector3) { ut.set(x, y, z).sub(STORT); ut.x *= SKALLE[0]; ut.y *= SKALLE[1]; ut.z *= SKALLE[2]; return ut.applyQuaternion(this.qHuvud).add(this.pHuvud) }
}

/** Vristens plats när foten nickar: hälen upp svänger runt tårna, tårna upp runt hälen. */
export function vrist(P: Pose, i: number, ut: Vector3) {
  const o = I.fot + i * FOT, nick = P[o + 4], pz = nick > 0 ? TAN : HALEN, c = cos(nick), s = sin(nick), y = BLED.ankel[1], ry = y * c + pz * s, rz = y * s - pz * c + pz, g = P[o + 3]
  return ut.set(P[o] + rz * sin(g), P[o + 1] + ry, P[o + 2] + rz * cos(g))
}
/** Hur högt bäckenet kan vara utan att benet i blir för kort. Höften följer med när bäckenet vrids. */
export function nahojd(P: Pose, i: number, langd = BENL * 0.994) {
  vrist(P, i, _a); _b.subVectors(HOFT[i], VILA.back).applyQuaternion(vrid(P[3], P[4], P[5], _q))
  const dx = _a.x - P[0] - _b.x, dz = _a.z - P[2] - _b.z
  return _a.y + sqrt(max(0.004, langd * langd - dx * dx - dz * dz)) - _b.y - VILA.back.y
}

// Armarna --------------------------------------------------------------------------------------------------------
const _u = new Vector3(), _w = new Vector3(), _k = new Vector3(), _f = new Vector3(), _g = new Vector3(), _h = new Vector3(), _q3 = new Quaternion()
/** Fri arm: lyft framåt, ut åt sidan, böjd armbåge och underarmen inåt, i radianer från bröstkorgen. */
export function friArm(P: Pose, bal: Barnbal, i: number, fram: number, ut: number, boj: number, inat = 0.25, grepp = 0.4, vridH = 0) {
  const s = i ? -1 : 1
  _u.set(s * sin(ut), -cos(fram) * cos(ut), sin(fram) * cos(ut))
  _k.set(-s * sin(inat), sin(fram) * 0.6, cos(fram) * cos(inat)); _k.addScaledVector(_u, -_k.dot(_u)).normalize()
  _w.copy(_u).multiplyScalar(cos(boj)).addScaledVector(_k, sin(boj)); _f.copy(_k).multiplyScalar(cos(boj)).addScaledVector(_u, -sin(boj))
  if (vridH) _f.applyAxisAngle(_w, vridH * s)
  for (const x of [_u, _w, _f, _k]) x.applyQuaternion(bal.qBrost)
  _g.copy(bal.axel[i]).addScaledVector(_u, OVER).addScaledVector(_w, UNDER)
  skrivArm(P, i, _g, handram(_w, _f, i, _q3), _k.negate(), grepp, 0.3)
}
/** Handen runt ett rör: g = mitten av röret i handen, f = rörets riktning dit tummen pekar, d = ungefär dit fingrarna pekar, r = rörets radie. */
export function barngrepp(P: Pose, i: number, g: Vector3, f: Vector3, d: Vector3, pol: Vector3, r: number, oppen = 0) {
  handledFor(i, g, f, d, r, _g)
  skrivArm(P, i, _g, handram(_w, _f, i, _q3), pol, klamp(1.14 - (r / HAND) * 20) * (1 - 0.8 * oppen), klamp(1.05 - (r / HAND) * 9) * (1 - oppen))
}
/** Handledens plats när handen håller om röret. */
export function handledFor(i: number, g: Vector3, f: Vector3, d: Vector3, r: number, ut: Vector3) {
  _f.copy(f).normalize(); _w.copy(d).addScaledVector(_f, -d.dot(_f)).normalize(); _h.crossVectors(_w, _f).multiplyScalar(i ? -1 : 1) // handflatans riktning
  return ut.copy(g).addScaledVector(_w, -0.074 * HAND).addScaledVector(_h, -0.0175 * HAND - r)
}

const _s = new Vector3(), _qa = new Quaternion(), _qb = new Quaternion(), _qh = new Quaternion(), _e = new Vector3(), _S = new Vector3(), _W = new Vector3(), _E = new Vector3(), _T = new Vector3(), _n = new Vector3()
/** Två leder från S mot W, leden åt e. Ger ledens plats i _E, och flyttar W om den är för långt bort. */
function tvaLeder(S: Vector3, W: Vector3, e: Vector3, l1: number, l2: number) {
  _T.subVectors(W, S)
  let l = _T.length() || 1e-3
  _T.multiplyScalar(1 / l)
  const l0 = klamp(l, abs(l1 - l2) + 0.02, (l1 + l2) * 0.9988)
  if (l0 !== l) { l = l0; W.copy(S).addScaledVector(_T, l) }
  e.addScaledVector(_T, -e.dot(_T)).normalize()
  const a = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = sqrt(max(0, l1 * l1 - a * a))
  _E.copy(S).addScaledVector(_T, a).addScaledVector(e, h); _n.crossVectors(e, _T).normalize()
}

/** Halvvägs mellan bröstkorgen och överarmen. slerp tar alltid kortaste vägen, och slår om ett halvt varv när armen går förbi rakt upp: då hoppar vecket i ärmen. Här räknas armen alltid som lyft framåt. */
function halvvags(b: Quaternion, a: Quaternion, ut: Quaternion) {
  _q3.copy(b).conjugate().multiply(a)
  const s = _q3.w < _q3.x ? -1 : 1
  return ut.set(b.x + a.x * s, b.y + a.y * s, b.z + a.z * s, b.w + a.w * s).normalize()
}

/** Armbågens plats när axeln och handen står som de gör. */
export function armbage(P: Pose, bal: Barnbal, i: number, ut: Vector3) {
  const a = I.arm + i * ARM
  tvaLeder(_S.copy(bal.axel[i]), _W.fromArray(P, a), _e.fromArray(P, a + 7), OVER, UNDER)
  return ut.copy(_E)
}

export class Barnskelett {
  readonly skelett: Skeleton
  readonly bal = new Barnbal()
  /** Hur mycket barnet ler, 0 till 1, och hur kåporna gungar på huvudet: framåt, åt sidan (radianer) och uppåt (meter). */
  leende = 0.5; readonly gung = [0, 0, 0]
  private ben: Bone[]; private vila: Vector3[]
  constructor() {
    const vila = (this.vila = Array.from({ length: B.antal }, () => new Vector3())), K = HAND, H = (p: P3) => new Vector3(HAKA[0] + p[0], HAKA[1] + p[1], HAKA[2] + p[2])
    vila[B.back].copy(VILA.back); vila[B.rygg].copy(VILA.rygg); vila[B.brost].copy(VILA.brost); vila[B.hals].copy(VILA.hals); vila[B.huvud].copy(STORT)
    for (let i = 0; i < 2; i++) {
      const o = i * ARMSTEG, k = i * BENSTEG, s = i ? -1 : 1, d = ARMD[i], A = AXEL[i], W = A.clone().addScaledVector(d, ARML), n = new Vector3(-ca * s, -sa, 0)
      vila[B.axel + o].copy(A); vila[B.over + o].copy(A); vila[B.armbage + o].copy(A).addScaledVector(d, OVER); vila[B.under + o].copy(vila[B.armbage + o]); vila[B.hand + o].copy(W)
      vila[B.fing1 + o].copy(W).addScaledVector(d, 0.086 * K).addScaledVector(n, 0.004 * K); vila[B.fing2 + o].copy(W).addScaledVector(d, 0.122 * K).addScaledVector(n, 0.005 * K); vila[B.tumme + o].copy(W).addScaledVector(d, 0.04 * K); vila[B.tumme + o].z += 0.045 * K
      vila[B.larH + k].copy(HOFT[i]); vila[B.lar + k].copy(HOFT[i]); vila[B.knaH + k].copy(KNA[i]); vila[B.smal + k].copy(KNA[i]); vila[B.fot + k].copy(ANKEL[i]); vila[B.ta + k].copy(TA[i])
    }
    const O = ANSIKTE.oga
    vila[BB.ogaV].copy(H(O)); vila[BB.ogaH].copy(H([-O[0], O[1], O[2]])); vila[BB.mun].copy(H(ANSIKTE.mun)); vila[BB.leende].copy(H(ANSIKTE.mun)); vila[BB.kapor].copy(H([0, 0.09, -0.012]))
    this.ben = vila.map(() => new Bone())
    this.skelett = new Skeleton(this.ben, vila.map((p) => new Matrix4().makeTranslation(-p.x, -p.y, -p.z)))
  }
  private satt(i: number, p: Vector3, q: Quaternion, s: Vector3 = ETT) { this.ben[i].matrixWorld.compose(p, q, s) }

  stall(P: Pose) {
    const L = this.bal, V = this.vila
    L.stall(P)
    this.satt(B.back, L.pBack, L.qBack); this.satt(B.rygg, L.pRygg, L.qRygg); this.satt(B.brost, L.pBrost, L.qBrost); this.satt(B.hals, L.pHals, L.qHals); this.satt(B.huvud, L.pHuvud, L.qHuvud, _s.set(...SKALLE))
    // Ansiktet: större ögon, mindre mun och mungiporna uppåt
    const del = (n: number, x: number, y: number, z: number, sx: number, sy: number, q = L.qHuvud) => { const p = V[n]; L.pahuvud(p.x + x, p.y + y, p.z + z, _d); this.satt(n, _d, q, _s.set(SKALLE[0] * sx, SKALLE[1] * sy, SKALLE[2])) }, le = this.leende
    del(BB.ogaV, 0.0015, -0.006, 0, 1.36, 1.52 - 0.12 * le); del(BB.ogaH, -0.0015, -0.006, 0, 1.36, 1.52 - 0.12 * le); del(BB.mun, 0, 0.003, 0, 0.78 + 0.08 * le, 1); del(BB.leende, 0, 0.0035 + 0.0045 * le, 0.0005, 0.84 + 0.1 * le, 1)
    const G = this.gung; del(BB.kapor, 0, G[2], 0, 1, 1, _qa.copy(L.qHuvud).multiply(vrid(G[0], 0, G[1], _q)))
    for (let i = 0; i < 2; i++) {
      const o = i * ARMSTEG, k = i * BENSTEG, a = I.arm + i * ARM, s = i ? -1 : 1
      // Armen
      _S.copy(L.axel[i]); _W.fromArray(P, a); _e.fromArray(P, a + 7); tvaLeder(_S, _W, _e, OVER, UNDER)
      ram(_a.subVectors(_E, _S).normalize(), _n, _qa).multiply(ARMVILA[i]); ram(_a.subVectors(_W, _E).normalize(), _n, _qb).multiply(ARMVILA[i])
      this.satt(B.axel + o, _S, halvvags(L.qBrost, _qa, _qh)); this.satt(B.over + o, _S, _qa); this.satt(B.armbage + o, _E, _qh.copy(_qa).slerp(_qb, 0.5)); this.satt(B.under + o, _E, _qb)
      _qh.fromArray(P, a + 3); this.satt(B.hand + o, _W, _qh)
      const g = P[a + 10], t = P[a + 11]
      _qa.copy(_qh).multiply(_q.setFromAxisAngle(_Z, -s * lin(0.06, 1.35, g))); _d.subVectors(V[B.fing1 + o], V[B.hand + o]).applyQuaternion(_qh).add(_W); this.satt(B.fing1 + o, _d, _qa)
      _d.add(_b.subVectors(V[B.fing2 + o], V[B.fing1 + o]).applyQuaternion(_qa)); _qa.multiply(_q.setFromAxisAngle(_Z, -s * lin(0.1, 1.75, g))); this.satt(B.fing2 + o, _d, _qa)
      _d.subVectors(V[B.tumme + o], V[B.hand + o]).applyQuaternion(_qh).add(_W); _qa.copy(_qh).multiply(_q.setFromAxisAngle(ARMD[i], s * 0.95 * t)).multiply(_q.setFromAxisAngle(_Z, -s * 0.35 * t)); this.satt(B.tumme + o, _d, _qa)
      // Benet
      const f = I.fot + i * FOT, gir = P[f + 3], kg = gir * 0.7 + P[f + 5] * s
      _S.subVectors(HOFT[i], VILA.back).applyQuaternion(L.qBack).add(L.pBack); vrist(P, i, _W); tvaLeder(_S, _W, _e.set(sin(kg), 0.12, cos(kg)), LAR, SMAL)
      ram(_a.subVectors(_E, _S).normalize(), _n, _qa).multiply(LARVILA[i]); ram(_a.subVectors(_W, _E).normalize(), _n, _qb).multiply(SMALVILA[i])
      this.satt(B.larH + k, _S, _qh.copy(L.qBack).slerp(_qa, 0.5)); this.satt(B.lar + k, _S, _qa); this.satt(B.knaH + k, _E, _qh.copy(_qa).slerp(_qb, 0.5)); this.satt(B.smal + k, _E, _qb)
      vrid(P[f + 4] + P[I.skyffelS + i], gir, P[I.rull + i], _qh); this.satt(B.fot + k, _W, _qh) // I.skyffelS och I.last: hur marken lutar under foten
      _d.subVectors(TA[i], ANKEL[i]).applyQuaternion(_qh).add(_W); this.satt(B.ta + k, _d, _qh.multiply(_q.setFromAxisAngle(_X, P[f + 6])))
    }
  }
}
