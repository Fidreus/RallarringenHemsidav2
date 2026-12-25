/**
 * Lövblåsen som han på 7 har på ryggen när det inte är snö: enheten (fläkt, motor och tank på en ryggplatta med remmar), den veckade slangen
 * runt höger höft och röret som han håller i. Och hörselkåporna som hör till.
 * Allt ligger i kroppens nät. Skyffeln, snön på bladet, muggen, halsduken och huvan finns inte på sommaren, så deras ben bär enheten, slangen och röret.
 * Hur röret hålls bestäms i rorelse.ts, efter samma munstycke() i ../blas.ts som regin och löven räknar med.
 */
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { munstycke, ROR } from '../blas'
import { abs, atan2, Bygge, cos, fast, floor, hypot, klamp, kurva, lin, max, min, mjuk, oval, PI, pow, sign, sin, TAU, TYP, type P3, type Stil, type Vikt } from './form'
import { B, HAKA, LED, SLANGBEN, type Tathet, type Verkstad } from './kropp' // bara inne i funktionerna: kropp.ts läser också den här filen

/** En plats och en riktning. För slangen och röret pekar z längs dem, mot munstycket. */
export interface Ram { p: Vector3; q: Quaternion }
const ram = (p: P3, q = new Quaternion()): Ram => ({ p: new Vector3(...p), q })
const _m = new Matrix4(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3(), _t = new Vector3(), _q = new Quaternion(), _a = new Vector3(), _b = new Vector3(), _Z = new Vector3(0, 0, 1)
/** Vridningen med z åt d och y så nära uppåt som det går. */
export function langsmed(d: Vector3, ut: Quaternion) {
  _z.copy(d).normalize(); _x.set(_z.z, 0, -_z.x).normalize(); _y.crossVectors(_z, _x)
  return ut.setFromRotationMatrix(_m.makeBasis(_x, _y, _z))
}

// Var allt sitter i vila ---------------------------------------------------------------------------------

/** Enhetens mitt på ryggen. Den skakar runt den. */
const ENHET: P3 = [0, 1.21, -0.28]
/** Där slangen går ut ur fläkthuset nere till höger, och där den går in i röret bakom handtaget (i rörets egna mått). */
const UT: { p: P3; d: P3 } = { p: [-0.17, 1.012, -0.236], d: [-0.84, 0.02, 0.54] }, IN: { p: P3; d: P3 } = { p: [0, -0.092, -0.11], d: [0, 0, 1] }
const UTQ = langsmed(new Vector3(...UT.d), new Quaternion()), INQ = langsmed(new Vector3(...IN.d), new Quaternion())
/** Handtaget: handen håller om origo, tummen pekar uppåt längs y och röret går längs z. */
export const HANDTAG = 0.0165
/** Röret i vila: rakt fram. Nätet byggs så, och benen räknar hur det har flyttats därifrån. */
const RORVILA: Ram = (() => { const m = munstycke(0, 0, 0, { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 }), r = ram(ROR.hand); langsmed(new Vector3(m.x, m.y, m.z).sub(r.p), r.q); return r })()

const _P1 = new Vector3(), _P2 = new Vector3()
/**
 * Slangen från A till B vid t 0..1. Den är lika lång hela tiden, så är ändarna nära varandra buktar den ut i stället.
 * Samma funktion ger nätet i vila och benen i rörelse.
 */
export function slang(A: Ram, C: Ram, t: number, ut: Ram) {
  const l = A.p.distanceTo(C.p), k = max(0.36 * l, 0.17 - 0.26 * l), u = 1 - t
  _P1.copy(_Z).applyQuaternion(A.q).multiplyScalar(k).add(A.p); _P2.copy(_Z).applyQuaternion(C.q).multiplyScalar(-k).add(C.p)
  ut.p.copy(A.p).multiplyScalar(u * u * u).addScaledVector(_P1, 3 * u * u * t).addScaledVector(_P2, 3 * u * t * t).addScaledVector(C.p, t * t * t)
  _t.subVectors(_P1, A.p).multiplyScalar(u * u).addScaledVector(_a.subVectors(_P2, _P1), 2 * u * t).addScaledVector(_a.subVectors(C.p, _P2), t * t).normalize()
  ut.q.copy(A.q).slerp(C.q, t)
  ut.q.premultiply(_q.setFromUnitVectors(_b.copy(_Z).applyQuaternion(ut.q), _t))
  return ut
}
const slangA: Ram = { p: new Vector3(), q: new Quaternion() }, slangB: Ram = { p: new Vector3(), q: new Quaternion() }
/** Benens ramar när bröstet, enheten och röret är ställda: ut = slangens tre ben. */
export function slangben(enhet: Ram, ror: Ram, ut: readonly Ram[]) {
  slangA.p.set(UT.p[0] - ENHET[0], UT.p[1] - ENHET[1], UT.p[2] - ENHET[2]).applyQuaternion(enhet.q).add(enhet.p); slangA.q.copy(enhet.q).multiply(UTQ)
  slangB.p.set(...IN.p).applyQuaternion(ror.q).add(ror.p); slangB.q.copy(ror.q).multiply(INQ)
  ut.forEach((r, i) => slang(slangA, slangB, (i + 1) / (ut.length + 1), r))
}
/** Knuffar ut slangen dit den får plats utanför höften, när röret vrids in mot kroppen. */
export function utanpa(enhet: Ram, delar: readonly Ram[]) {
  for (const r of delar) {
    _a.copy(r.p).sub(enhet.p).applyQuaternion(_q.copy(enhet.q).invert())
    const x = _a.x, z = _a.z + ENHET[2] - 0.005, k = hypot(x / 0.213, z / 0.172)
    if (k < 1) { _a.x = x / max(k, 0.3); _a.z += z / max(k, 0.3) - z; r.p.copy(_a).applyQuaternion(enhet.q).add(enhet.p) }
  }
}
/** Enhetens plats för ett bröst i (p, q). */
export const enhetRam = (p: Vector3, q: Quaternion, ut: Ram) => { ut.p.set(ENHET[0] - LED.brost[0], ENHET[1] - LED.brost[1], ENHET[2] - LED.brost[2]).applyQuaternion(q).add(p); ut.q.copy(q); return ut }
/** Benen i vila: enheten, röret och slangen däremellan. */
export const BLASVILA = (() => { const enhet = ram(ENHET), delar = [0, 1, 2].map(() => ram([0, 0, 0])); slangben(enhet, RORVILA, delar); return { enhet, ror: RORVILA, slang: delar } })()

// Nätet --------------------------------------------------------------------------------------------------

const slat = (r: number, g: number, bl: number, ra: number): Stil => ({ farg: [r, g, bl], ra, typ: TYP.slat })
const SVART = slat(0.02, 0.021, 0.024, 0.5), GRAFIT = slat(0.05, 0.053, 0.058, 0.46), HUS = slat(0.13, 0.135, 0.14, 0.5), KAPA = slat(0.026, 0.092, 0.088, 0.36), GUMMI = slat(0.017, 0.017, 0.019, 0.62), PLAST = slat(0.014, 0.0145, 0.016, 0.36), GALLER: Stil = { farg: [0.34, 0.33, 0.32], ra: 0.42, typ: TYP.metall, metall: 1 }, REM: Stil = { farg: [0.02, 0.021, 0.024], ra: 0.8, typ: TYP.nylon, veck: 0.25 }
/** Finaste nätet? */
const mest = (T: Tathet) => T.runt > 24
const kryss = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const X: P3 = [1, 0, 0], Y: P3 = [0, 1, 0], Z: P3 = [0, 0, 1], BAK: P3 = [0, 0, -1]

/** Som på en svarv, fast med valfri omkrets. En rad = [meter längs axeln d, indrag från omkretsen], och null i stället för indrag går ihop i mitten. */
type Rad = readonly [number, number | null]
function svarv(b: Bygge, m: P3, d: P3, u: P3, omkrets: Omkrets, rader: readonly Rad[], n: number, stil: Stil | ((p: Vector3, a: number, v: number) => Stil), vikt: Vikt, ao: number | ((a: number, v: number) => number) = 1) {
  const w = kryss(d, u), N = rader.length - 1
  b.rut({
    yta: (a, v, ut) => {
      const x = klamp(v) * N, i = min(N - 1, floor(x)), f = x - i, q = omkrets.vink?.(a * TAU) ?? a * TAU, R = omkrets(q), [t0, i0] = rader[i], [t1, i1] = rader[i + 1], r = lin(i0 === null ? 0 : R - i0, i1 === null ? 0 : R - i1, f), t = lin(t0, t1, f), c = cos(q) * r, s = sin(q) * r
      ut.set(m[0] + d[0] * t + u[0] * c + w[0] * s, m[1] + d[1] * t + u[1] * c + w[1] * s, m[2] + d[2] * t + u[2] * c + w[2] * s)
    }, a: n, v: N, stil, vikt, matt: [0.3, 0.1], ao
  })
}
/** Formen runt om: radien i en riktning, och var hörnen i nätet ska ligga så att de rundade hörnen får flest. */
type Omkrets = ((a: number) => number) & { vink?: (q: number) => number }
/** Rundad låda: halva bredden åt w och halva höjden åt u. */
const ruta = (b: number, h: number, n = 4): Omkrets => Object.assign((a: number) => oval(sin(a), cos(a), b, h, n), { vink: (q: number) => { const s = sin(q), c = cos(q), e = 2 / n; return atan2(b * sign(s) * pow(abs(s), e), h * sign(c) * pow(abs(c), e)) } }), rund = (r: number): Omkrets => () => r

/** Hörselkåpor över kepsen, med bygel och en kort antenn: han har radion på. */
function kapor(b: Bygge, T: Tathet) {
  const pa = fast(B.huvud, 1), n = mest(T) ? 17 : T.fin ? 11 : 6, y0 = HAKA[1] + 0.084
  for (const s of [1, -1]) {
    const m: P3 = [s * 0.066, y0, -0.012], d: P3 = [s, 0, 0], form = ruta(0.031, 0.041, 2.5)
    if (T.smatt) svarv(b, m, d, Y, form, [[0, 0.004], [0.006, 0], [0.014, 0], [0.019, 0.006]], n, GUMMI, pa)
    svarv(b, m, d, Y, form, T.fin ? [[0.014, 0.006], [0.017, 0.001], [0.027, 0.001], [0.036, 0.007], [0.0405, 0.017], [0.0415, 0.026], [0.0415, null]] : [[0.012, 0.002], [0.032, 0.004], [0.041, 0.016], [0.041, null]], n, KAPA, pa)
    if (T.fin) svarv(b, [s * 0.1045, y0, -0.012], d, Y, ruta(0.015, 0.02, 2.5), [[0, 0], [0.0035, 0.0015], [0.0035, null]], n, GRAFIT, pa)
  }
  b.snore((v) => { const w = (v - 0.5) * PI; return [0.0985 * sin(w), y0 + 0.012 + 0.158 * cos(w), -0.012] }, () => 0.0085, T.fin ? 5 : 4, mest(T) ? 20 : T.fin ? 13 : 9, GRAFIT, pa, { platt: 0.32, upp: Z, langd: 0.4 })
  if (T.fin) b.snore((v) => [0.094 + 0.004 * v, y0 + lin(0.03, 0.082, v), -0.03 - 0.008 * v], () => 0.0021, 4, 1, GUMMI, pa, { lock: true, upp: Z })
}

/** Remmarna följer skjortan: över axlarna, ner på bröstet och in under armarna. */
function remmar(b: Bygge, V: Verkstad) {
  const { T, jyta, jackvikt } = V, p = new Vector3(), sok = (f: (t: number) => number, a: number, c: number, mal: number) => { for (let i = 0; i < 18; i++) { const m = (a + c) / 2; if (f(m) < mal) a = m; else c = m } return (a + c) / 2 }
  const vinkel = (v: number, x: number) => sok((a) => jyta(a, v, p).x, 0, PI / 2, x), upp = (a: number, x: number) => sok((v) => -jyta(a, v, p).x, 0.54, 0.7, -x)
  const nere = 0.4, brytning = 0.55, XB = 0.108
  /** Punkten på axelremmen: c = -1..1 tvärs över, u = 0 nere på bröstet till 1 bakom axeln. */
  const axelrem = (s: number, c: number, u: number, ut: Vector3, ex: number) => {
    const x = XB + 0.012 * (1 - u) + c * 0.0265
    if (u < 0.45) { const v = lin(nere, brytning, u / 0.45); return jyta(s * vinkel(v, x), v, ut, ex) }
    const a = lin(vinkel(brytning, x), 2.62, (u - 0.45) / 0.55)
    return jyta(s * a, upp(a, x), ut, ex)
  }
  for (const s of [1, -1]) {
    b.rut({ yta: (a, v, ut) => { const c = a * 2 - 1; axelrem(s, c, v, ut, (mest(T) ? 0.002 : 0.0065) + 0.0115 * pow(1 - pow(abs(c), 5), 0.6) * mjuk(-0.02, 0.05, v)) }, a: mest(T) ? 6 : T.fin ? 4 : 2, v: mest(T) ? 18 : T.fin ? 13 : T.smatt ? 9 : 6, stil: REM, vikt: jackvikt, matt: [0.055, 0.45], oppen: true, vand: s < 0 })
    // Det smala bandet under armen till plattans nederkant
    const a0 = vinkel(nere, XB + 0.012)
    if (T.smatt) b.rut({ yta: (a, v, ut) => { jyta(s * lin(a0, 2.45, v), lin(nere + 0.012, 0.275, v) + (a - 0.5) * 0.024, ut, 0.0045) }, a: 1, v: T.fin ? 10 : 6, stil: REM, vikt: jackvikt, matt: [0.024, 0.35], oppen: true, vand: s > 0 })
    if (T.fin) { axelrem(s, 0, 0.0, p, 0.011); const m: P3 = [p.x, p.y, p.z - 0.004]; svarv(b, m, [s * 0.5, 0, 0.866], Y, ruta(0.02, 0.011, 5), [[0, 0], [0.007, 0], [0.009, 0.002], [0.009, null]], 8, GRAFIT, jackvikt) } // spännet
  }
  // Bröstremmen med sitt spänne
  if (!T.smatt) return
  const vb = 0.492, ab = vinkel(vb, XB - 0.012)
  b.rut({ yta: (a, v, ut) => { jyta(lin(-ab, ab, a), vb + (v - 0.5) * 0.023, ut, 0.0065 + 0.005 * mjuk(0.75, 1, abs(a * 2 - 1))) }, a: T.fin ? 12 : 6, v: 1, stil: REM, vikt: jackvikt, matt: [0.25, 0.023], oppen: true })
  jyta(0, vb, p, 0.004)
  svarv(b, [p.x, p.y, p.z], Z, Y, ruta(0.0265, 0.0165, 5), [[0, 0], [0.008, 0], [0.011, 0.003], [0.011, null]], T.fin ? 12 : 6, GRAFIT, jackvikt)
}

/** Enheten på ryggen, inifrån och ut: platta, fläkthus, motor under sin kåpa, tank längst ner. */
function enheten(b: Bygge, T: Tathet) {
  const pa = fast(B.mugg, 1), n = T.runt, fin = T.fin, smatt = T.smatt, hog = mest(T)
  if (hog) for (const s of [1, -1]) svarv(b, [s * 0.07, 1.225, -0.162], Z, Y, ruta(0.04, 0.17, 3), [[0, 0], [0.018, 0.002], [0.027, 0.012], [0.027, null]], 12, REM, pa, 0.7) // dynor mot ryggen
  svarv(b, [0, 1.215, -0.158], BAK, Y, ruta(0.148, 0.228, 5), [[0, null], [0, 0.012], [0.005, 0.002], [0.018, 0], [0.026, 0.008], [0.026, null]], n, PLAST, pa)
  // Fläkthuset: en snäcka som vidgar sig mot utloppet nere till höger
  const snacka = (a: number) => { const u = (((a - PI) / TAU) % 1 + 1) % 1; return 0.148 + 0.034 * (u < 0.07 ? 1 - u / 0.07 : (u - 0.07) / 0.93) }
  const ring: Rad[] = [0.034, 0.054].flatMap((r): Rad[] => [[0.108, r - 0.004], [0.101, r], [0.101, r + 0.006], [0.108, r + 0.009]])
  svarv(b, [0, 1.205, -0.18], BAK, Y, snacka, [[0, 0.02], [0.006, 0.004], [0.014, 0], [0.036, 0], [0.042, 0.007], [0.064, 0.007], [0.07, 0], ...(hog ? [[0.093, 0]] : []), [0.102, 0.003], [0.108, 0.014], ...(hog ? ring : []), [0.108, null]] as Rad[], n, HUS, pa, (_, v) => (fin ? lin(0.75, 1, mjuk(0, 0.2, v)) : 1))
  // Utloppet, med en gummimuff som slangen vrids i
  b.snore((v) => [lin(0.035, UT.p[0], v), 1.041 - 0.029 * mjuk(0, 1, v), -0.234 - 0.012 * sin(v * PI) - 0.002 * v], (v) => lin(0.05, 0.045, v), hog ? 16 : smatt ? 9 : 5, fin ? 5 : 3, HUS, pa, { langd: 0.2, upp: Z })
  if (smatt) { const d = _z.set(...UT.d).normalize().toArray() as P3; svarv(b, UT.p, d, Y, rund(0.0515), [[-0.042, 0.012], [-0.03, 0], [0.012, 0], [0.024, 0.01]], hog ? 14 : fin ? 9 : 6, GUMMI, pa) }
  // Motorn: svart kärna, blågrön kåpa med galler, startsnöre åt vänster och ljuddämpare åt höger
  svarv(b, [0, 1.2, -0.285], BAK, Y, ruta(0.1, 0.112, 4), smatt ? [[0, 0], [0.05, 0], [0.06, 0.012], [0.06, null]] : [[0, 0], [0.05, 0]], n - (fin ? 6 : 2), PLAST, pa, 0.7)
  const kmitt: P3 = [0, 1.253, -0.312], kform = ruta(0.114, 0.104, 3.4), krad: Rad[] = fin ? [[0, 0.016], [0.002, 0.004], [0.008, 0], [0.05, 0.002], [0.082, 0.01], [0.1, 0.022], [0.112, 0.04], [0.118, 0.06], [0.12, 0.08], [0.12, null]] : [[0, 0.004], [0.06, 0.003], [0.1, 0.022], [0.118, 0.055], [0.12, null]]
  svarv(b, kmitt, BAK, Y, kform, krad, n, KAPA, pa)
  /** Kåpans yta rakt bakifrån. */
  const kapz = (x: number, y: number) => { const dy = y - kmitt[1], r = hypot(x, dy), i = kform(atan2(x, dy)) - r; for (let k = 3; k < krad.length - 1; k++) { const a = krad[k][1]!, c = krad[k + 1][1] ?? 9; if (i < c) return kmitt[2] - lin(krad[k][0], krad[k + 1][0], klamp((i - a) / (c - a))) } return kmitt[2] - 0.12 }
  if (fin) {
    // En upphöjd rygg över kåpan, och springor för luften på var sin sida
    b.rut({ yta: (a, v, ut) => { const c = a * 2 - 1, y = lin(1.335, 1.168, v), x = c * lin(0.021, 0.028, v); ut.set(x, y, kapz(x, y) - 0.006 * pow(max(0, 1 - pow(abs(c), 6)), 0.5) * mjuk(0, 0.08, v) * mjuk(1, 0.92, v)) }, a: 6, v: 10, stil: GRAFIT, vikt: pa, matt: [0.05, 0.17], oppen: true })
    for (const s of [1, -1]) for (let k = 0; k < (hog ? 5 : 4); k++) { const y = 1.285 - k * (hog ? 0.0175 : 0.023); b.snore((v) => { const x = s * lin(0.036, 0.08 - k * 0.002, v), yy = y - 0.006 * v; return [x, yy, kapz(x, yy) + 0.0012] }, () => (hog ? 0.0042 : 0.005), hog ? 5 : 3, 3, SVART, pa, { lock: true, upp: Y, langd: 0.05, ao: 0.4 }) }
  }
  if (smatt) {
    const S: P3 = [0.092, 1.187, -0.342], sn = fin ? 14 : 8
    svarv(b, S, X, Y, rund(0.054), fin ? [[0, 0], [0.028, 0], [0.034, 0.005], [0.035, 0.013], [0.031, 0.017], [0.031, 0.031], [0.036, 0.034], [0.037, 0.04], [0.037, null]] : [[0, 0], [0.028, 0], [0.036, 0.01], [0.036, null]], sn, GRAFIT, pa)
    b.snore((v) => [0.133, 1.236 + 0.004 * sin(v * PI), lin(-0.322, -0.366, v)], () => 0.0078, fin ? 6 : 4, 4, PLAST, pa, { lock: true, upp: Y, langd: 0.04 })
    // Avgasgallret
    svarv(b, [-0.09, 1.192, -0.348], [-1, 0, 0], Y, ruta(0.044, 0.05, 4), fin ? [[0, 0], [0.034, 0], [0.041, 0.005], [0.042, 0.012], [0.042, null]] : [[0, 0], [0.04, 0.003], [0.042, null]], sn, GALLER, pa)
    if (fin) for (let k = 0; k < 5; k++) b.snore((v) => [-0.1325, 1.222 - k * 0.015, lin(-0.317, -0.379, v)], () => 0.0036, 4, 2, SVART, pa, { lock: true, upp: Y, ao: 0.3 })
    b.snore((v) => [-0.115 - 0.012 * v, 1.165 - 0.012 * v, lin(-0.37, -0.425, v)], () => 0.0115, fin ? 7 : 4, 2, GALLER, pa, { langd: 0.06 })
  }
  // Tanken: mjölkig plast där man anar hur mycket som är kvar
  const tank = (p: Vector3): Stil => { const k = mjuk(1.07, 1.03, p.y); return slat(lin(0.33, 0.25, k), lin(0.33, 0.23, k), lin(0.29, 0.17, k), 0.42) }
  svarv(b, [0, 1.052, -0.288], BAK, Y, ruta(0.128, 0.058, 5), fin ? [[0, 0.006], [0.006, 0], [0.108, 0], [0.126, 0.008], [0.134, 0.02], [0.135, 0.032], [0.135, null]] : [[0, 0], [0.11, 0], [0.135, 0.022], [0.135, null]], n, tank, pa)
  if (smatt) svarv(b, [0.116, 1.066, -0.352], X, Y, (a) => 0.0235 + (hog ? 0.0011 * cos(a * 10) : 0), [[0, 0], [0.022, 0], [0.026, 0.004], [0.026, null]], hog ? 30 : 8, PLAST, pa) // tanklocket
  if (smatt) {
    // Ramen som den står på när den är av, och bärhandtaget
    const hx = 0.128, bz = -0.418, rail = (v: number): P3 => { const k = abs(v * 2 - 1), s = v < 0.5 ? -1 : 1; return k > 0.36 ? [s * hx, 0.983 + 0.03 * pow(mjuk(0.75, 1, k), 1.5), lin(bz + 0.02, -0.165, (k - 0.36) / 0.64)] : [s * hx * pow(k / 0.36, 0.7), 0.983, bz + 0.02 * pow(k / 0.36, 4)] }
    b.snore(rail, () => 0.0095, hog ? 6 : 4, hog ? 20 : 14, PLAST, pa, { langd: 0.8 })
    b.snore((v) => [lin(-0.055, 0.055, v), 1.428 + 0.042 * pow(max(0, sin(v * PI)), 0.45), -0.171], () => 0.0085, fin ? 6 : 4, fin ? 10 : 5, PLAST, pa, { upp: Z, langd: 0.16 })
  }
}

/** Rörets mittlinje i handtagets mått: rakt under handen, och böjt uppåt längst ut så att luften går längs marken. */
function ror(b: Bygge, T: Tathet, langd: number) {
  const pa = fast(B.skyffel, 1), { p: O, q: Q } = RORVILA, h = new Vector3(), fin = T.fin, n = fin ? (mest(T) ? 14 : 10) : T.smatt ? 6 : 5
  const till = (x: number, y: number, z: number): P3 => { h.set(x, y, z).applyQuaternion(Q).add(O); return [h.x, h.y, h.z] }, rikt = (d: P3): P3 => { h.set(...d).applyQuaternion(Q); return [h.x, h.y, h.z] }
  const YR = rikt(Y), ZR = rikt(Z), XR = rikt(X), yr = IN.p[1], mitt = kurva(-0.11, yr, 0.1, yr - 0.001, 0.55, yr + 0.002, 0.86, yr + 0.016, 1.0, yr + 0.046, langd, 0), z0 = IN.p[2]
  const lang = (za: number, zb: number) => (v: number) => { const z = lin(za, zb, v); return till(0, mitt(z), z) }
  const skarv = 0.46, platt = 0.93
  // Inre delen, med krage mot slangen och bajonettfattning i skarven
  const r1 = kurva(z0, 0.0425, z0 + 0.03, 0.0425, z0 + 0.036, 0.0335, skarv - 0.05, 0.0335, skarv - 0.044, 0.039, skarv, 0.039, skarv + 0.004, 0.032)
  const rader = (za: number, zb: number, m: number[]) => m.map((z) => klamp((z - za) / (zb - za)))
  const del = (za: number, zb: number, m: number[], r: (z: number) => number, stil: Stil, form?: (a: number, z: number) => number) => {
    const p = lang(za, zb), u = new Vector3(), f = new Vector3(), g = new Vector3(), x = new Vector3(...XR), y = new Vector3()
    b.rut({ yta: (a, v, ut) => { const z = lin(za, zb, v), q = a * TAU, k = r(z) * (form?.(q, z) ?? 1); u.set(...p(v)); f.set(...p(v - 0.004)); g.set(...p(v + 0.004)).sub(f).normalize(); y.crossVectors(g, x); ut.copy(u).addScaledVector(x, cos(q) * k).addScaledVector(y, sin(q) * k) }, a: n, v: rader(za, zb, m), stil, vikt: pa, matt: [0.2, zb - za] })
  }
  del(z0, skarv + 0.004, fin ? [z0, z0 + 0.012, z0 + 0.028, z0 + 0.034, z0 + 0.04, 0.12, 0.27, skarv - 0.052, skarv - 0.047, skarv - 0.041, skarv - 0.02, skarv - 0.002, skarv + 0.004] : [z0, 0.12, skarv + 0.004], fin ? r1 : () => 0.034, PLAST)
  // Yttre delen: smalnar av och blir platt och bred i mynningen
  const bred = (z: number) => lin(0.0315, 0.049, mjuk(platt - 0.08, langd - 0.01, z)), hog = (z: number) => lin(0.0315, 0.0185, mjuk(platt - 0.06, langd - 0.02, z)), kant = (z: number) => 0.0022 * mjuk(langd - 0.016, langd - 0.012, z)
  const oval2 = (a: number, z: number) => oval(sin(a), cos(a), hog(z) + kant(z), bred(z) + kant(z), lin(2, 3.2, mjuk(platt - 0.05, langd, z)))
  del(skarv, langd, fin ? [skarv, 0.62, 0.78, 0.86, 0.91, 0.95, 0.99, 1.03, 1.065, langd - 0.017, langd - 0.012, langd] : [skarv, 0.8, 0.95, langd], () => 1, PLAST, oval2)
  // Inuti mynningen: mörkt
  const ut0 = till(0, 0, langd), mrikt = new Vector3(...till(0, mitt(langd - 0.02), langd - 0.02)).sub(h.set(...ut0)).normalize(), md: P3 = [mrikt.x, mrikt.y, mrikt.z]
  svarv(b, ut0, md, XR, (a) => oval(sin(a), cos(a), hog(langd), bred(langd), 3.2), T.smatt ? [[0, -0.0022], [0.001, 0.003], [0.05, 0.006], [0.05, null]] : [[0, 0], [0.02, null]], n, (_, __, v) => (v < 0.3 ? PLAST : slat(0.002, 0.002, 0.002, 0.9)), pa, (_, v) => (v < 0.3 ? 1 : 0.25))
  if (fin) for (const s of [1, -1]) b.snore((v) => till(s * 0.0385, mitt(skarv) + 0.004, lin(skarv - 0.034, skarv - 0.012, v)), () => 0.0055, 5, 2, GRAFIT, pa, { lock: true, upp: YR }) // bajonettens klackar
  // Handtaget: fäste runt röret, pistolgrepp, gasreglage med bygel och en stoppknapp överst
  svarv(b, till(0, yr, -0.038), ZR, YR, (a) => 0.0395 + (T.smatt ? 0.018 * pow(max(0, cos(a)), 6) : 0), fin ? [[0, 0.007], [0.004, 0], [0.07, 0], [0.074, 0.007]] : [[0, 0], [0.074, 0]], n + 2, GRAFIT, pa)
  b.snore((v) => till(0, lin(-0.066, 0.07, v), lin(-0.003, 0.002, v)), (v) => HANDTAG * (1 + 0.24 * mjuk(0.18, 0, v) + 0.16 * mjuk(0.86, 1, v)), mest(T) ? 9 : fin ? 7 : 5, mest(T) ? 9 : fin ? 6 : 3, GUMMI, pa, { lock: true, upp: XR, langd: 0.14, form: (a, v) => (fin ? 1 + 0.03 * sin(v * 60) * max(0, sin(a)) : 1) })
  if (!T.smatt) return
  if (fin) {
    b.snore((v) => till(0, lin(0.034, 0.002, v), 0.0245 + 0.007 * sin(v * PI * 0.8)), () => 0.0048, 5, 4, GRAFIT, pa, { lock: true, upp: XR, platt: 1.3 })
    b.snore((v) => till(0, 0.052 - 0.118 * v, 0.012 + 0.052 * pow(max(0, sin(lin(0.1, 0.86, v) * PI)), 0.6)), () => 0.0048, 5, 10, PLAST, pa, { upp: XR, platt: 1.4 })
    svarv(b, till(0, 0.066, 0.002), YR, ZR, rund(0.0085), [[0, 0], [0.011, 0], [0.013, 0.003], [0.013, null]], 8, slat(0.36, 0.025, 0.02, 0.4), pa)
  }
}

/** Slangen, och gasvajern som följer den. Vikterna går mjukt från ben till ben, då böjs den som en riktig slang. */
function slangen(b: Bygge, T: Tathet) {
  const A: Ram = { p: new Vector3(...UT.p), q: UTQ }, C: Ram = { p: new Vector3(...IN.p).applyQuaternion(RORVILA.q).add(RORVILA.p), q: RORVILA.q.clone().multiply(INQ) }, R: Ram = { p: new Vector3(), q: new Quaternion() }, ben = [B.mugg, ...SLANGBEN, B.skyffel], n = ben.length - 1
  let v0 = 0
  const vikt: Vikt = (_, bi, w) => { const x = klamp(v0) * n, i = min(n - 1, floor(x)), t = mjuk(0, 1, x - i); bi[0] = ben[i]; w[0] = 1 - t; bi[1] = ben[i + 1]; w[1] = t; bi[2] = bi[3] = 0; w[2] = w[3] = 0 }
  const veck = mest(T) ? 17 : T.fin ? 11 : 0, per = mest(T) ? 4 : 3, rader = veck ? veck * per : T.smatt ? 8 : 4
  const r = (v: number) => (veck ? lin(0.046, 0.0405 + 0.0045 * cos((v * veck + 0.5) * TAU), mjuk(0.012, 0.03, v) * mjuk(1, 0.98, v)) : 0.044)
  // rut frågar efter ytan och strax efter vikten för samma hörn: v0 minns var på slangen det är
  b.rut({ yta: (a, v, ut) => { slang(A, C, klamp(v), R); const q = a * TAU, k = r(v); ut.set(cos(q) * k, sin(q) * k, 0).applyQuaternion(R.q).add(R.p) }, a: mest(T) ? 12 : T.fin ? 9 : T.smatt ? 6 : 5, v: rader, stil: (_, __, v) => { v0 = v; return GUMMI }, vikt, matt: [0.25, 0.32], ao: (_, v) => (veck ? 0.62 + 0.38 * mjuk(-0.9, 0.5, cos((v * veck + 0.5) * TAU)) : 0.9) })
  if (T.fin) b.rut({ yta: (a, v, ut) => { slang(A, C, klamp(v), R); const q = a * TAU; ut.set(0.012 + cos(q) * 0.0035, 0.0485 + sin(q) * 0.0035 + 0.004 * sin(v * 9), 0).applyQuaternion(R.q).add(R.p) }, a: 4, v: mest(T) ? 16 : 10, stil: (_, __, v) => { v0 = v; return SVART }, vikt, matt: [0.02, 0.32] })
}

/** Allt som hör till lövblåsen. langd = från handen till munstycket i kroppens mått. */
export function lovblas(b: Bygge, V: Verkstad, langd: number) {
  b.del('blås')
  enheten(b, V.T); remmar(b, V); slangen(b, V.T); ror(b, V.T, langd); kapor(b, V.T)
}
