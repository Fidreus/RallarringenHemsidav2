/**
 * En kroppshållning som en rad tal, och lösaren som gör benens matriser av den: ryggrad framåt, armar och ben med
 * inverskinematik i två leder. Hållningarna i rorelse.ts skriver bara talen, så att två hållningar kan blandas tal för tal.
 */
import { Bone, Matrix4, Quaternion, Skeleton, Vector3 } from 'three/webgpu'
import { cos, klamp, lin, max, sin, sqrt, type P3 } from './form'
import { ARMSTEG, B, BENSTEG, ca, CIGARR, LED, MUGG, OVERARM, sa, SKYFFEL, SLANGBEN, UNDERARM } from './kropp'
import { BLASVILA, enhetRam, slangben, utanpa, type Ram } from './blasare'

/** Var i raden allt ligger. Armar: handled 3, handens vridning 4, armbågens riktning 3, fingrar, tumme. Fötter: ankelns x, sulans y, ankelns z när foten står platt, gir, nick (hälen upp), knä utåt, tå.
 *  skyffel = det som bärs i händerna, lövblåsens rör på sommaren. rull = fötternas lutning åt sidan på ett tak, hall = 1 när högerhanden håller om rörets handtag. */
export const I = { bak: 0, bakV: 3, rygg: 6, huvud: 9, axlar: 12, arm: 14, fot: 38, skyffel: 52, skyffelS: 59, last: 60, mugg: 61, muggS: 68, slang: 69, rull: 71, hall: 73, antal: 74 } as const
export const ARM = 12, FOT = 7
/** Var i raden vridningar (kvaternioner) ligger: de blandas på sitt eget sätt. */
const KVAT = [I.arm + 3, I.arm + ARM + 3, I.skyffel + 3, I.mugg + 3]
export type Pose = Float32Array
export const nyPose = (): Pose => { const p = new Float32Array(I.antal); for (const k of KVAT) p[k + 3] = 1; return p }

const kvat = new Uint8Array(I.antal)
for (const k of KVAT) kvat[k] = 4
/** ut = a till b, t 0..1, från plats fran till plats till. */
export function blanda(ut: Pose, a: Pose, b: Pose, t: number, fran = 0, till: number = I.antal) {
  for (let i = fran; i < till; i++) {
    if (!kvat[i]) { ut[i] = a[i] + (b[i] - a[i]) * t; continue }
    const s = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3] < 0 ? -1 : 1
    let l = 0
    for (let k = i; k < i + 4; k++) { ut[k] = a[k] + (b[k] * s - a[k]) * t; l += ut[k] * ut[k] }
    l = 1 / sqrt(l || 1)
    for (let k = i; k < i + 4; k++) ut[k] *= l
    i += 3
  }
}

const v = (p: P3) => new Vector3(...p), vs = (p: P3, s: number) => new Vector3(p[0] * s, p[1], p[2])
const VILA = { back: v(LED.back), rygg: v(LED.rygg), brost: v(LED.brost), hals: v(LED.hals), huvud: v(LED.huvud) }
const AXEL = [vs(LED.axel, 1), vs(LED.axel, -1)], HOFT = [vs(LED.hoft, 1), vs(LED.hoft, -1)], KNA = [vs(LED.kna, 1), vs(LED.kna, -1)], ANKEL = [vs(LED.ankel, 1), vs(LED.ankel, -1)], TA = [vs(LED.ta, 1), vs(LED.ta, -1)]
const LAR = HOFT[0].distanceTo(KNA[0]), SMAL = KNA[0].distanceTo(ANKEL[0])
export const BENLANGD = LAR + SMAL
const _m = new Matrix4(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _q = new Quaternion(), _q2 = new Quaternion(), _X = new Vector3(1, 0, 0), _Y = new Vector3(0, 1, 0), _Z = new Vector3(0, 0, 1)
/** Vridning vars axlar är d, f och d × f. d och f ska vara vinkelräta och ha längden ett. */
const ram = (d: Vector3, f: Vector3, ut: Quaternion) => ut.setFromRotationMatrix(_m.makeBasis(d, f, _c.crossVectors(d, f)))
const ARMD = [new Vector3(sa, -ca, 0), new Vector3(-sa, -ca, 0)], BAK = new Vector3(0, 0, -1)
const ARMVILA = ARMD.map((d) => ram(d, _a.crossVectors(BAK, d), new Quaternion()).invert()), HANDVILA = ARMD.map((d) => ram(d, _Z, new Quaternion()).invert())
const LARVILA = [0, 1].map((i) => { const d = KNA[i].clone().sub(HOFT[i]).normalize(); return ram(d, _a.crossVectors(_Z, d).normalize(), new Quaternion()).invert() }), SMALVILA = [0, 1].map((i) => { const d = ANKEL[i].clone().sub(KNA[i]).normalize(); return ram(d, _a.crossVectors(_Z, d).normalize(), new Quaternion()).invert() })

/** Lutning framåt, gir åt vänster och rullning (vänster sida upp), i den ordning ryggen gör det. */
export function vrid(nick: number, gir: number, rull: number, ut: Quaternion) {
  const a = cos(nick / 2), b = sin(nick / 2), c = cos(gir / 2), d = sin(gir / 2), e = cos(rull / 2), f = sin(rull / 2)
  return ut.set(b * c * e + a * d * f, a * d * e - b * c * f, a * c * f - b * d * e, a * c * e + b * d * f) // YXZ
}

/** Bålens läge för en hållning: behövs innan armarna kan placeras. */
export class Bal {
  pBack = new Vector3(); qBack = new Quaternion(); pRygg = new Vector3(); qRygg = new Quaternion(); pBrost = new Vector3(); qBrost = new Quaternion(); pHals = new Vector3(); qHals = new Quaternion(); pHuvud = new Vector3(); qHuvud = new Quaternion()
  axel = [new Vector3(), new Vector3()]
  /** Hur stort huvudet är mot kroppen, på bredden, höjden och djupet: barn har större och rundare. */
  readonly huvudet = new Vector3(1, 1, 1)
  stall(P: Pose) {
    this.pBack.set(P[0], P[1], P[2]).add(VILA.back)
    vrid(P[3], P[4], P[5], this.qBack)
    this.pRygg.subVectors(VILA.rygg, VILA.back).applyQuaternion(this.qBack).add(this.pBack)
    this.qRygg.copy(this.qBack).multiply(vrid(P[6] * 0.45, P[7] * 0.4, P[8] * 0.45, _q))
    this.pBrost.subVectors(VILA.brost, VILA.rygg).applyQuaternion(this.qRygg).add(this.pRygg)
    this.qBrost.copy(this.qRygg).multiply(vrid(P[6] * 0.55, P[7] * 0.6, P[8] * 0.55, _q))
    this.pHals.subVectors(VILA.hals, VILA.brost).applyQuaternion(this.qBrost).add(this.pBrost)
    this.qHals.copy(this.qBrost).multiply(vrid(P[9] * 0.4, P[10] * 0.4, P[11] * 0.4, _q))
    this.pHuvud.subVectors(VILA.huvud, VILA.hals).applyQuaternion(this.qHals).add(this.pHals)
    this.qHuvud.copy(this.qHals).multiply(vrid(P[9] * 0.6, P[10] * 0.6, P[11] * 0.6, _q))
    for (let i = 0; i < 2; i++) this.axel[i].copy(AXEL[i]).sub(VILA.brost).add(_a.set(0, P[I.axlar + i], 0)).applyQuaternion(this.qBrost).add(this.pBrost)
  }
  /** En punkt på huvudet, given i vila. */
  pahuvud(x: number, y: number, z: number, ut: Vector3) { return ut.set(x, y, z).sub(VILA.huvud).multiply(this.huvudet).applyQuaternion(this.qHuvud).add(this.pHuvud) }
}

// Hjälp för hållningarna: skriver en arm eller ett redskap ------------------------------------------------
const _u = new Vector3(), _w = new Vector3(), _k = new Vector3(), _f = new Vector3(), _g = new Vector3(), _h = new Vector3()
export const skrivArm = (P: Pose, i: number, p: Vector3, q: Quaternion, pol: Vector3, grepp: number, tumme: number) => { const o = I.arm + i * ARM; p.toArray(P, o); q.toArray(P, o + 3); pol.toArray(P, o + 7); P[o + 10] = grepp; P[o + 11] = tumme }

/** Fri arm: lyft framåt, ut åt sidan, böjd armbåge och underarmen inåt över magen, allt i radianer från bröstkorgen. */
export function friArm(P: Pose, bal: Bal, i: number, fram: number, ut: number, boj: number, inat = 0.25, grepp = 0.45, vridH = 0) {
  const s = i ? -1 : 1
  _u.set(s * sin(ut), -cos(fram) * cos(ut), sin(fram) * cos(ut))
  _k.set(-s * sin(inat), sin(fram) * 0.6, cos(fram) * cos(inat)); _k.addScaledVector(_u, -_k.dot(_u)).normalize()
  _w.copy(_u).multiplyScalar(cos(boj)).addScaledVector(_k, sin(boj))
  _f.copy(_k).multiplyScalar(cos(boj)).addScaledVector(_u, -sin(boj))
  if (vridH) _f.applyAxisAngle(_w, vridH * s)
  for (const x of [_u, _w, _f, _k]) x.applyQuaternion(bal.qBrost)
  _g.copy(bal.axel[i]).addScaledVector(_u, OVERARM).addScaledVector(_w, UNDERARM)
  ram(_w, _f, _q).multiply(HANDVILA[i])
  skrivArm(P, i, _g, _q, _k.negate(), grepp, 0.3)
}
/** Handen runt ett skaft: g = punkten den håller om, f = skaftets riktning dit tummen pekar, d = ungefär dit fingrarna pekar, r = skaftets radie. */
export function grepp(P: Pose, i: number, g: Vector3, f: Vector3, d: Vector3, pol: Vector3, r: number) {
  _f.copy(f).normalize(); _w.copy(d).addScaledVector(_f, -d.dot(_f)).normalize()
  _h.crossVectors(_w, _f).multiplyScalar(i ? -1 : 1) // handflatans riktning
  _g.copy(g).addScaledVector(_w, -0.074).addScaledVector(_h, -0.016 - r)
  ram(_w, _f, _q).multiply(HANDVILA[i])
  skrivArm(P, i, _g, _q, pol, klamp(1.12 - r * 12), klamp(1.05 - r * 9))
}
/** Baklänges: punkten som handen håller om och skaftets riktning, för den hand som redan är ställd. Det man håller i följer då med vad armen än gör. */
export function iHanden(P: Pose, bal: Bal, i: number, r: number, punkt: Vector3, skaft: Vector3) {
  const o = I.arm + i * ARM
  // Når armen inte fram stannar handen på vägen, som lösaren gör
  _g.fromArray(P, o); _h.subVectors(_g, bal.axel[i])
  const l = _h.length(), l0 = klamp(l, OVERARM - UNDERARM + 0.03, (OVERARM + UNDERARM) * 0.9985)
  if (l0 !== l) { _g.copy(bal.axel[i]).addScaledVector(_h, l0 / (l || 1)); _g.toArray(P, o) }
  _q.fromArray(P, o + 3).multiply(_q2.copy(HANDVILA[i]).invert())
  _w.set(1, 0, 0).applyQuaternion(_q); skaft.set(0, 1, 0).applyQuaternion(_q)
  punkt.copy(_g).addScaledVector(_w, 0.074).addScaledVector(_h.crossVectors(_w, skaft).multiplyScalar(i ? -1 : 1), 0.016 + r)
}
/** Så långt är pekfingret och långfingret böjda från handen när hela greppet är g (som i lösaren nedan). */
const krokt = (g: number) => lin(0.06, 1.35, g)
/** Springan mellan pekfingret och långfingret, i handens mått: knogen längs fingrarna och in mot handflatan, vidare längs fingret, och åt tummen till. */
const SPRINGA = [0.088, 0.004, 0.042, 0.0218] as const
/** Lägger cigarren mellan pekfingret och långfingret på den hand som redan är ställd, med munänden på handflatans sida. Den följer då med vad armen än gör. */
export function cigarrIHanden(P: Pose, bal: Bal, i: number) {
  iHanden(P, bal, i, 0, _u, _k) // stannar handen på vägen om armen inte når
  const o = I.arm + i * ARM, a = krokt(P[o + 10]), [k, inn, u, t] = SPRINGA
  _q.fromArray(P, o + 3).multiply(_q2.copy(HANDVILA[i]).invert())
  _w.set(1, 0, 0).applyQuaternion(_q); _f.set(0, 1, 0).applyQuaternion(_q); _h.crossVectors(_w, _f).multiplyScalar(i ? -1 : 1)
  _g.fromArray(P, o).addScaledVector(_w, k + u * cos(a)).addScaledVector(_h, inn + u * sin(a)).addScaledVector(_f, t)
  _g.toArray(P, I.skyffel); _q.setFromUnitVectors(_Z, _k.copy(_w).multiplyScalar(sin(a)).addScaledVector(_h, -cos(a))).toArray(P, I.skyffel + 3)
  P[I.skyffelS] = 1
}
/** Tvärtom: handen ställs så att cigarren hamnar i punkten p med glöden åt `glod`. finger = ungefär dit fingrarna pekar. */
export function cigarrTill(P: Pose, i: number, p: Vector3, glod: Vector3, finger: Vector3, pol: Vector3, grepp: number) {
  const a = krokt(grepp), [k, inn, u, t] = SPRINGA
  _k.copy(glod).normalize(); _u.copy(finger).addScaledVector(_k, -finger.dot(_k)).normalize()
  _w.copy(_u).multiplyScalar(cos(a)).addScaledVector(_k, sin(a)); _h.copy(_k).multiplyScalar(-cos(a)).addScaledVector(_u, sin(a)) // handens riktning och handflatans
  _f.crossVectors(_h, _w).multiplyScalar(i ? -1 : 1)
  _g.copy(p).addScaledVector(_f, -t).addScaledVector(_u, -u).addScaledVector(_w, -k).addScaledVector(_h, -inn)
  skrivArm(P, i, _g, ram(_w, _f, _q).multiply(HANDVILA[i]), pol, grepp, 0.15)
}
/** Handens vridning när fingrarna pekar åt d och tummen åt f. */
export const handram = (d: Vector3, f: Vector3, i: number, ut: Quaternion) => ram(d, f, ut).multiply(HANDVILA[i])
/** Platsen på skaftet s meter från handtaget. */
export const paSkaft = (P: Pose, s: number, ut: Vector3) => ut.set(0, 0, s).applyQuaternion(_q2.fromArray(P, I.skyffel + 3)).add(_a.fromArray(P, I.skyffel))
/** Riktningen av en av skyffelns axlar. */
export const skaftaxel = (P: Pose, x: number, y: number, z: number, ut: Vector3) => ut.set(x, y, z).applyQuaternion(_q2.fromArray(P, I.skyffel + 3))
/** Lägger skyffeln med handtaget i (gx, gy, gz) och bladet åt (bx, by, bz). rull tippar bladet åt vänster (negativt) eller höger. */
export function laggSkyffel(P: Pose, gx: number, gy: number, gz: number, bx: number, by: number, bz: number, rull = 0) {
  _w.set(bx - gx, by - gy, bz - gz).normalize()
  _u.crossVectors(_Y, _w)
  if (_u.lengthSq() < 0.0004) _u.copy(_X)
  _u.normalize(); _k.crossVectors(_w, _u)
  _q.setFromRotationMatrix(_m.makeBasis(_u, _k, _w)).multiply(_q2.setFromAxisAngle(_Z, rull))
  P[I.skyffel] = gx; P[I.skyffel + 1] = gy; P[I.skyffel + 2] = gz
  _q.toArray(P, I.skyffel + 3); P[I.skyffelS] = 1
}
export function laggMugg(P: Pose, p: Vector3, nick: number, rull = 0) { p.toArray(P, I.mugg); vrid(nick, 0, rull, _q).toArray(P, I.mugg + 3); P[I.muggS] = 1 }
export { ANKEL, HOFT }

// Lösaren ----------------------------------------------------------------------------------------------

/** Ankelns plats när foten nickar: hälen upp svänger runt tårna, tårna upp runt hälen. */
export function ankel(P: Pose, i: number, ut: Vector3) {
  const o = I.fot + i * FOT, nick = P[o + 4], pz = nick > 0 ? 0.127 : -0.07, c = cos(nick), s = sin(nick), y = ANKEL[0].y, z = -pz
  const ry = y * c - z * s, rz = y * s + z * c + pz, g = P[o + 3]
  return ut.set(P[o] + rz * sin(g), P[o + 1] + ry, P[o + 2] + rz * cos(g))
}

const ETT = new Vector3(1, 1, 1), _s = new Vector3(), _qa = new Quaternion(), _qb = new Quaternion(), _qh = new Quaternion(), _e = new Vector3(), _S = new Vector3(), _W = new Vector3(), _E = new Vector3(), _T = new Vector3(), _n = new Vector3()
/** Två leder: från S mot W med längderna l1 och l2, leden åt e. Ger ledens plats i _E, flyttar W om den är för långt bort. */
function tvaLeder(S: Vector3, W: Vector3, e: Vector3, l1: number, l2: number) {
  _T.subVectors(W, S)
  let l = _T.length() || 1e-3
  _T.multiplyScalar(1 / l)
  const l0 = klamp(l, Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.9985)
  if (l0 !== l) { l = l0; W.copy(S).addScaledVector(_T, l) }
  e.addScaledVector(_T, -e.dot(_T)).normalize()
  const a = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = sqrt(max(0, l1 * l1 - a * a))
  _E.copy(S).addScaledVector(_T, a).addScaledVector(e, h)
  _n.crossVectors(e, _T).normalize()
}

export class Skelett {
  readonly skelett: Skeleton
  readonly bal = new Bal()
  /** Mynnen för snö, ånga och rök, i kroppens mått: munnen, muggens kant, skyffelns blad, cigarrens glöd. */
  readonly glod = new Vector3(); readonly mun = new Vector3(); readonly kopp = new Vector3(); readonly blad = new Vector3(); readonly framat = new Vector3()
  private ben: Bone[]
  constructor() {
    const vila: Vector3[] = Array.from({ length: B.antal }, () => new Vector3())
    vila[B.back].copy(VILA.back); vila[B.rygg].copy(VILA.rygg); vila[B.brost].copy(VILA.brost); vila[B.hals].copy(VILA.hals); vila[B.huvud].copy(VILA.huvud)
    for (let i = 0; i < 2; i++) {
      const o = i * ARMSTEG, k = i * BENSTEG, s = i ? -1 : 1, d = ARMD[i], H = vs(LED.hand, s), n = new Vector3(-ca * s, -sa, 0)
      vila[B.axel + o].copy(AXEL[i]); vila[B.over + o].copy(AXEL[i]); vila[B.armbage + o].copy(vs(LED.armbage, s)); vila[B.under + o].copy(vila[B.armbage + o]); vila[B.hand + o].copy(H)
      vila[B.fing1 + o].copy(H).addScaledVector(d, 0.088).addScaledVector(n, 0.004); vila[B.fing2 + o].copy(H).addScaledVector(d, 0.126).addScaledVector(n, 0.005); vila[B.tumme + o].copy(H).addScaledVector(d, 0.04); vila[B.tumme + o].z += 0.045
      vila[B.larH + k].copy(HOFT[i]); vila[B.lar + k].copy(HOFT[i]); vila[B.knaH + k].copy(KNA[i]); vila[B.smal + k].copy(KNA[i]); vila[B.fot + k].copy(ANKEL[i]); vila[B.ta + k].copy(TA[i])
    }
    vila[B.last].set(...SKYFFEL.blad); vila[B.halsduk].set(0.05, 1.44, 0.11); vila[B.huva].set(0, 1.47, -0.09)
    this.vila = vila
    this.ben = vila.map(() => new Bone())
    this.skelett = new Skeleton(this.ben, vila.map((p) => new Matrix4().makeTranslation(-p.x, -p.y, -p.z)))
  }
  private vila: Vector3[]
  /** Lövblåsen på ryggen: hur enheten skakar och gungar mot bröstet, meter och radianer. */
  readonly skak = [0, 0, 0, 0, 0]
  private blas = false
  private enhet: Ram = { p: new Vector3(), q: new Quaternion() }; private ror: Ram = { p: new Vector3(), q: new Quaternion() }; private delar: Ram[] = SLANGBEN.map(() => ({ p: new Vector3(), q: new Quaternion() }))
  /** Byter mellan vinterns redskap och lövblåsen. Den är byggd på plats, så benen som bär den vilar på andra ställen. */
  redskap(blas: boolean) {
    this.blas = blas
    const inv = this.skelett.boneInverses, V = BLASVILA
    for (const [i, r] of [[B.mugg, V.enhet], [B.skyffel, V.ror], ...SLANGBEN.map((n, k) => [n, V.slang[k]] as const)] as const) { if (blas) inv[i].compose(r.p, r.q, ETT).invert(); else inv[i].makeTranslation(-this.vila[i].x, -this.vila[i].y, -this.vila[i].z) }
  }
  private stallBlas(P: Pose) {
    const L = this.bal, { enhet: E, ror: R, delar: D, skak: k } = this
    enhetRam(L.pBrost, L.qBrost, E)
    E.p.add(_a.set(k[0], k[1], k[2]).applyQuaternion(L.qBrost)); E.q.multiply(vrid(k[3], 0, k[4], _q))
    R.p.fromArray(P, I.skyffel); R.q.fromArray(P, I.skyffel + 3)
    slangben(E, R, D); utanpa(E, D)
    this.satt(B.mugg, E.p, E.q); this.satt(B.skyffel, R.p, R.q); SLANGBEN.forEach((n, i) => this.satt(n, D[i].p, D[i].q))
  }
  private satt(i: number, p: Vector3, q: Quaternion, s: Vector3 = ETT) { this.ben[i].matrixWorld.compose(p, q, s) }

  stall(P: Pose) {
    const L = this.bal, V = this.vila
    L.stall(P)
    this.satt(B.back, L.pBack, L.qBack); this.satt(B.rygg, L.pRygg, L.qRygg); this.satt(B.brost, L.pBrost, L.qBrost); this.satt(B.hals, L.pHals, L.qHals); this.satt(B.huvud, L.pHuvud, L.qHuvud, L.huvudet)
    for (let i = 0; i < 2; i++) {
      const o = i * ARMSTEG, k = i * BENSTEG, a = I.arm + i * ARM, s = i ? -1 : 1
      // Armen
      _S.copy(L.axel[i]); _W.fromArray(P, a); _e.fromArray(P, a + 7)
      tvaLeder(_S, _W, _e, OVERARM, UNDERARM)
      ram(_a.subVectors(_E, _S).normalize(), _n, _qa).multiply(ARMVILA[i])
      ram(_a.subVectors(_W, _E).normalize(), _n, _qb).multiply(ARMVILA[i])
      this.satt(B.axel + o, _S, _qh.copy(L.qBrost).slerp(_qa, 0.5)); this.satt(B.over + o, _S, _qa)
      this.satt(B.armbage + o, _E, _qh.copy(_qa).slerp(_qb, 0.5)); this.satt(B.under + o, _E, _qb)
      _qh.fromArray(P, a + 3); this.satt(B.hand + o, _W, _qh)
      const g = P[a + 10], t = P[a + 11]
      _qa.copy(_qh).multiply(_q.setFromAxisAngle(_Z, -s * lin(0.06, 1.35, g)))
      _d.subVectors(V[B.fing1 + o], V[B.hand + o]).applyQuaternion(_qh).add(_W); this.satt(B.fing1 + o, _d, _qa)
      _d.add(_b.subVectors(V[B.fing2 + o], V[B.fing1 + o]).applyQuaternion(_qa)); _qa.multiply(_q.setFromAxisAngle(_Z, -s * lin(0.1, 1.75, g))); this.satt(B.fing2 + o, _d, _qa)
      _d.subVectors(V[B.tumme + o], V[B.hand + o]).applyQuaternion(_qh).add(_W); _qa.copy(_qh).multiply(_q.setFromAxisAngle(ARMD[i], s * 0.95 * t)).multiply(_q.setFromAxisAngle(_Z, -s * 0.35 * t)); this.satt(B.tumme + o, _d, _qa)
      // Benet
      const f = I.fot + i * FOT, gir = P[f + 3], nick = P[f + 4]
      _S.subVectors(HOFT[i], VILA.back).applyQuaternion(L.qBack).add(L.pBack); ankel(P, i, _W)
      const kg = gir * 0.7 + P[f + 5] * s
      _e.set(sin(kg), 0.12, cos(kg))
      tvaLeder(_S, _W, _e, LAR, SMAL)
      ram(_a.subVectors(_E, _S).normalize(), _n, _qa).multiply(LARVILA[i])
      ram(_a.subVectors(_W, _E).normalize(), _n, _qb).multiply(SMALVILA[i])
      this.satt(B.larH + k, _S, _qh.copy(L.qBack).slerp(_qa, 0.5)); this.satt(B.lar + k, _S, _qa)
      this.satt(B.knaH + k, _E, _qh.copy(_qa).slerp(_qb, 0.5)); this.satt(B.smal + k, _E, _qb)
      vrid(nick, gir, P[I.rull + i], _qh); this.satt(B.fot + k, _W, _qh)
      _d.subVectors(TA[i], ANKEL[i]).applyQuaternion(_qh).add(_W); this.satt(B.ta + k, _d, _qh.multiply(_q.setFromAxisAngle(_X, P[f + 6])))
    }
    L.pahuvud(0, 1.595, 0.105, this.mun); this.framat.set(0, 0, 1).applyQuaternion(L.qHuvud)
    // Redskapen
    if (this.blas) { this.stallBlas(P); return }
    const sk = I.skyffel
    _d.fromArray(P, sk); _qh.fromArray(P, sk + 3); this.satt(B.skyffel, _d, _qh, _s.setScalar(max(1e-4, P[I.skyffelS])))
    this.glod.set(0, 0, CIGARR.glod).applyQuaternion(_qh).add(_d)
    this.blad.set(...SKYFFEL.blad).applyQuaternion(_qh).add(_d); this.satt(B.last, this.blad, _qh, _s.setScalar(max(1e-4, P[I.last])))
    _d.fromArray(P, I.mugg); _qh.fromArray(P, I.mugg + 3); this.satt(B.mugg, _d, _qh, _s.setScalar(max(1e-4, P[I.muggS])))
    this.kopp.set(0, MUGG.hojd / 2, 0).applyQuaternion(_qh).add(_d)
    // Halsdukens ände och huvan släpar efter lite, och hänger rakare än ryggen
    _qa.copy(L.qBrost).multiply(vrid(P[I.slang], 0, P[I.slang + 1], _q)); _d.subVectors(V[B.halsduk], VILA.brost).applyQuaternion(L.qBrost).add(L.pBrost); this.satt(B.halsduk, _d, _qa)
    _qa.copy(L.qBrost).multiply(vrid(-P[I.slang] * 0.5, 0, 0, _q)); _d.subVectors(V[B.huva], VILA.brost).applyQuaternion(L.qBrost).add(L.pBrost); this.satt(B.huva, _d, _qa)
  }
}
/** Hur högt bäckenet kan vara utan att benet i foten i blir för kort. */
export function nahojd(P: Pose, i: number, langd = BENLANGD * 0.992) {
  ankel(P, i, _a)
  const dx = _a.x - (P[0] + HOFT[i].x), dz = _a.z - P[2]
  return _a.y + sqrt(max(0.1, langd * langd - dx * dx - dz * dz)) - HOFT[0].y
}
