/**
 * Barnet på 12: måtten, lederna och nätet. Samma byggstenar, benens nummer och material som de andra människorna (manniska/), men ett barns proportioner:
 * stort huvud, korta ben, liten mage och små händer. En påhittad figur med ett allmänt ansikte.
 * Kroppen byggs i sina riktiga mått, stående med armarna 35 grader ut. Huvudet byggs i den vuxna skallens mått, för det är där shadern målar ansiktet (manniska/yta.ts),
 * och benen i barnskelett.ts flyttar det på plats, gör ögonen större, munnen mindre och drar upp mungiporna.
 */
import { Vector3 } from 'three/webgpu'
import type { Kvalitet } from '../../typer'
import { abs, brus, brus2, Bygge, cos, exp, fast, floor, hypot, klamp, kurva, lin, max, min, mjuk, oval, PI, pow, Ror, sign, sin, sqrt, TAU, TYP, varvbrus, type P3, type Stil, type Vikt } from '../manniska/form'
import { ARMSTEG, B, BENSTEG, ca, HAKA, sa, slat, smalt, stick, vav, type Tathet } from '../manniska/kropp'

/** Ledernas plats i vila, vänster sida, i meter. Hakan sitter 0,83 m upp och kepsens topp 1,08. */
export const BLED = {
  back: [0, 0.468, 0], rygg: [0, 0.532, -0.004], brost: [0, 0.612, -0.008], hals: [0, 0.785, -0.012], huvud: [0, 0.833, -0.002],
  axel: [0.099, 0.762, -0.008], hoft: [0.053, 0.452, 0], kna: [0.0565, 0.262, 0.006], ankel: [0.06, 0.072, -0.012], ta: [0.064, 0.02, 0.064]
} as const satisfies Record<string, P3>
export const OVER = 0.166, UNDER = 0.149
/** Händerna är så här stora mot de vuxnas. */
export const HAND = 0.6
/** Huvudet mot den vuxna skallen, på bredden, höjden och djupet. */
export const SKALLE: P3 = [1.07, 0.985, 1]
/** Skyffeln, snön, muggen, halsduken och huvan finns inte här, så deras ben gör ansiktet till ett barns och bär hörselkåporna. */
export const BB = { ogaV: B.skyffel, ogaH: B.last, mun: B.mugg, leende: B.halsduk, kapor: B.huva } as const
/** Mitten av det som benen i ansiktet drar i, från hakan. */
export const ANSIKTE = { oga: [0.0315, 0.1122, 0.078], mun: [0, 0.046, 0.08] } as const

const X: P3 = [1, 0, 0], Z: P3 = [0, 0, 1]
const kryss = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const spegla = (p: P3, s: number): P3 => [p[0] * s, p[1], p[2]]
const mal = (s: Stil, k: number): Stil => ({ ...s, farg: [s.farg[0] * k, s.farg[1] * k, s.farg[2] * k] })

// Färgerna -------------------------------------------------------------------------------------------------
const HUD: Stil = { farg: [0.66, 0.41, 0.31], ra: 0.55, typ: TYP.hud, veck: 0 }, HAR: Stil = { farg: [0.23, 0.125, 0.05], ra: 0.72, typ: TYP.pals }
const TROJA = vav(0.8, 0.47, 0.035, 0.5), RAND = vav(0.76, 0.73, 0.65, 0.5), SHORTS = vav(0.04, 0.085, 0.2, 0.7), STRUMPA = stick(0.6, 0.57, 0.5)
const STOVEL = slat(0.5, 0.028, 0.02, 0.26), GUMMIKANT = slat(0.78, 0.7, 0.55, 0.5), KEPS = vav(0.06, 0.24, 0.42, 0.25), SKARM = vav(0.045, 0.1, 0.24, 0.25)
const KAPA = slat(0.62, 0.13, 0.015, 0.3), DYNA = slat(0.018, 0.018, 0.02, 0.6), BYGEL = slat(0.03, 0.031, 0.035, 0.45)

// Vikterna: som på de vuxna (manniska/kropp.ts), i barnets mått ----------------------------------------------
function ryggrad(y: number, b: number[], w: number[]) {
  const s1 = mjuk(0.485, 0.57, y), s2 = mjuk(0.572, 0.67, y), s3 = mjuk(0.775, 0.822, y)
  if (y > 0.671) { b[0] = B.brost; w[0] = 1 - s3; b[1] = B.hals; w[1] = s3 } else if (y > 0.571) { b[0] = B.rygg; w[0] = 1 - s2; b[1] = B.brost; w[1] = s2 } else { b[0] = B.back; w[0] = 1 - s1; b[1] = B.rygg; w[1] = s1 }
}
const axelandel = (x: number, y: number) => mjuk(0.062, 0.13, abs(x)) * mjuk(0.675, 0.768, y)
/** Tröjan: ryggraden, axlarna, och fållen som följer låren. */
const trojvikt: Vikt = (p, b, w) => {
  const s = p.x >= 0 ? 0 : 1, a = axelandel(p.x, p.y), h = 0.62 * mjuk(0.475, 0.4, p.y) * mjuk(0, 0.05, abs(p.x)) * lin(0.12, 1, mjuk(-0.07, 0.05, p.z))
  ryggrad(p.y, b, w)
  if (h > 0) { b[2] = B.lar + BENSTEG * s; w[2] = h; b[3] = 0; w[3] = 0; w[0] *= 1 - h; w[1] *= 1 - h; return }
  const t = mjuk(0.022, 0.096, abs(p.x) - 0.066)
  b[2] = B.axel + ARMSTEG * s; w[2] = a * (1 - t); b[3] = B.over + ARMSTEG * s; w[3] = a * t; w[0] *= 1 - a; w[1] *= 1 - a
}
/** Hur långt ner längs armen från axeln. */
const langsArm = (p: Vector3, s: number) => (p.x - BLED.axel[0] * s) * sa * s - (p.y - BLED.axel[1]) * ca
const armvikt = (s: number): Vikt => {
  const o = s > 0 ? 0 : ARMSTEG
  return (p, b, w) => {
    const q = langsArm(p, s), e = q - OVER
    if (q < 0.1) {
      const a = max(axelandel(p.x, p.y), mjuk(0, 0.068, q)), t = mjuk(0.012, 0.098, q)
      b[0] = B.brost; w[0] = 1 - a; b[1] = B.axel + o; w[1] = a * (1 - t); b[2] = B.over + o; w[2] = a * t; b[3] = 0; w[3] = 0
    } else {
      const u = mjuk(0.042, 0.003, -e) - mjuk(0.003, 0.042, e), f = mjuk(-0.003, 0.042, e), h = mjuk(OVER + UNDER - 0.035, OVER + UNDER + 0.002, q)
      b[0] = B.over + o; w[0] = max(0, 1 - max(u, 0) - f) * +(e < 0.012); b[1] = B.armbage + o; w[1] = max(0, u); b[2] = B.under + o; w[2] = f * (1 - h); b[3] = B.hand + o; w[3] = f * h
    }
  }
}
const benvikt = (s: number): Vikt => {
  const o = s > 0 ? 0 : BENSTEG
  return (p, b, w) => {
    const e = BLED.kna[1] - p.y
    if (p.y > 0.345) {
      const in2 = mjuk(-0.02, 0.028, p.x * s), a = mjuk(0.475, 0.385, p.y) * lin(1, in2, mjuk(0.345, 0.41, p.y)), t = mjuk(0.455, 0.36, p.y)
      b[0] = B.back; w[0] = 1 - a; b[1] = B.larH + o; w[1] = a * (1 - t); b[2] = B.lar + o; w[2] = a * t; b[3] = 0; w[3] = 0
    } else {
      const u = mjuk(0.045, 0.002, -e) - mjuk(0.002, 0.045, e), f = mjuk(-0.002, 0.045, e)
      b[0] = B.lar + o; w[0] = max(0, 1 - max(u, 0) - f) * +(e < 0.012); b[1] = B.knaH + o; w[1] = max(0, u); b[2] = B.smal + o; w[2] = f; b[3] = 0; w[3] = 0
    }
  }
}
/** Ansiktet: ögonen, munnen och mungiporna har egna ben som går mjukt över i huvudets. */
const ansiktsvikt: Vikt = (p, b, w) => {
  const x = abs(p.x), y = p.y - HAKA[1], fram = +(p.z > 0.02), { oga: O, mun: M } = ANSIKTE
  const e = fram * mjuk(1, 0.6, hypot((x - O[0]) / 0.0258, (y - O[1]) / 0.0225)), l = fram * 0.92 * exp(-(((x - 0.0215) / 0.0095) ** 2) - ((y - 0.047) / 0.0095) ** 2), m = fram * mjuk(1, 0.55, hypot(x / 0.044, (y - M[1]) / 0.021)) * (1 - l)
  b[0] = B.huvud; w[0] = max(0, 1 - e - l - m); b[1] = p.x >= 0 ? BB.ogaV : BB.ogaH; w[1] = e; b[2] = BB.mun; w[2] = m; b[3] = BB.leende; w[3] = l
}

// Huvudets form -----------------------------------------------------------------------------------------------
const hB = kurva(0, 0.016, 0.007, 0.036, 0.022, 0.0545, 0.045, 0.069, 0.068, 0.0755, 0.105, 0.0765, 0.15, 0.0775, 0.18, 0.073, 0.21, 0.053, 0.228, 0.027, 0.235, 1e-4)
const hF = kurva(0, 0.05, 0.007, 0.0695, 0.02, 0.077, 0.034, 0.0775, 0.05, 0.0815, 0.07, 0.0835, 0.09, 0.084, 0.112, 0.0845, 0.135, 0.0895, 0.165, 0.09, 0.195, 0.073, 0.22, 0.04, 0.235, 1e-4)
const hR = kurva(0, 0.02, 0.02, 0.034, 0.05, 0.064, 0.09, 0.092, 0.13, 0.104, 0.165, 0.102, 0.2, 0.079, 0.225, 0.038, 0.235, 1e-4)
const nasa = kurva(0.0615, 0, 0.069, 0.0012, 0.0735, 0.0098, 0.0795, 0.0142, 0.086, 0.013, 0.097, 0.006, 0.112, 0.002, 0.128, 0)
const g2 = (x: number, y: number, a: number, c: number) => exp(-(x * x) / (a * a) - (y * y) / (c * c))
/** Rund panna, runda kinder, liten haka och en liten uppnäsa. a = vinkeln från näsan, y = höjden över hakan. */
function skalle(a: number, y: number, ut: Vector3, extra = 0, nos = 1) {
  const s = sin(a), c = cos(a), r = oval(s, c, hB(y), (c > 0 ? hF : hR)(y), 2.1) + extra
  let x = s * r, z = c * r
  if (c > 0) {
    const ax = abs(x)
    z += nos * nasa(y) * exp(-pow(ax / lin(0.0098, 0.013, mjuk(0.12, 0.082, y)), 2.1))
    z += 0.0052 * g2(ax - 0.0105, y - 0.077, 0.0058, 0.0062) - 0.0078 * g2(ax - 0.031, y - 0.1135, 0.018, 0.0135) // näsvingar, ögonhålor
    z += 0.0078 * g2(ax - 0.044, y - 0.061, 0.022, 0.02); x += sign(x) * 0.0035 * g2(ax - 0.062, y - 0.058, 0.02, 0.021) // kinderna
    z += 0.0034 * g2(ax, y - 0.0515, 0.017, 0.0052) - 0.0028 * g2(ax, y - 0.0458, 0.02, 0.0022) + 0.0038 * g2(ax, y - 0.0398, 0.0145, 0.0052) - 0.0024 * g2(ax, y - 0.0275, 0.016, 0.006) + 0.003 * g2(ax, y - 0.013, 0.013, 0.01) // läpparna och hakan
    const e = hypot((ax - 0.0315) / 0.0145, (y - 0.1125) / 0.0088)
    if (e < 1) z += 0.0046 * sqrt(1 - e * e)
  }
  return ut.set(HAKA[0] + x, HAKA[1] + y, HAKA[2] + z)
}

/** Hur tätt nätet är: ungefär 12, 7, 3 och 1,2 tusen trianglar. */
export const TATT: Record<Kvalitet | 'fjarran', Tathet> = { hog: { runt: 25, per: 2.2, liten: 8, fin: true, smatt: true }, mellan: { runt: 17, per: 1.9, liten: 6, fin: true, smatt: true }, lag: { runt: 11, per: 1.2, liten: 4, fin: false, smatt: true }, fjarran: { runt: 7, per: 0.7, liten: 3, fin: false, smatt: false } }

export function byggBarn(niva: Kvalitet | 'fjarran') {
  const T = TATT[niva], b = new Bygge(), hogt = T.runt > 24, steg = (l: number, per = T.per) => max(2, Math.round((l / 0.041) * per))
  const veck = (a: number, v: number, f: number, h: number) => (T.fin ? h * (varvbrus(a, 1.8, v * 8, v * 26, f) * 0.6 + varvbrus(a, 3.4, v * -15, v * 55, f + 5) * 0.4) : 0)
  kladerna(b, T, steg, veck, hogt)
  for (const s of [1, -1]) { handen(b, T, s, hogt); stoveln(b, T, s) }
  huvudet(b, T, hogt)
  return b
}

// Kroppen och kläderna -------------------------------------------------------------------------------------------
function kladerna(b: Bygge, T: Tathet, steg: (l: number, per?: number) => number, veck: (a: number, v: number, f: number, h: number) => number, hogt: boolean) {
  // Tröjan: lite för stor, rund över magen och vid i fållen
  const y0 = 0.4, y1 = 0.799, L = y1 - y0
  const jb = kurva(0.4, 0.124, 0.45, 0.12, 0.5, 0.112, 0.56, 0.107, 0.62, 0.106, 0.68, 0.107, 0.72, 0.106, 0.745, 0.1, 0.765, 0.085, 0.784, 0.063, 0.799, 0.05)
  const jf = kurva(0.4, 0.094, 0.45, 0.099, 0.5, 0.101, 0.55, 0.096, 0.62, 0.084, 0.68, 0.079, 0.73, 0.068, 0.765, 0.053, 0.785, 0.047, 0.799, 0.046)
  const jr = kurva(0.4, 0.103, 0.45, 0.098, 0.5, 0.084, 0.56, 0.073, 0.62, 0.076, 0.68, 0.078, 0.73, 0.07, 0.765, 0.055, 0.785, 0.048, 0.799, 0.046)
  const bal = new Ror([0, y0, 0], [0, y1, 0], Z, X, (a, v) => oval(sin(a), cos(a), jb(y0 + v), (cos(a) > 0 ? jf : jr)(y0 + v), 2.25) + veck(a, v, 3, 0.0055) * mjuk(0.36, 0.28, v) + (T.fin ? 0.0045 * mjuk(0.13, 0, v) * sin(a * 6 + 1.3 + 1.2 * sin(a * 2)) : 0), (v) => [lin(0, -0.008, mjuk(0.15, 0.32, v)), 0])
  const arm = [1, -1].map((s) => {
    const d: P3 = [sa * s, -ca, 0], S = spegla(BLED.axel, s), r = kurva(-0.045, 0.022, 0, 0.0365, 0.04, 0.0435, 0.08, 0.047, 0.125, 0.0495)
    return new Ror([S[0] - d[0] * 0.045, S[1] - d[1] * 0.045, S[2]], [S[0] + d[0] * 0.122, S[1] + d[1] * 0.122, S[2]], Z, kryss(d, Z), (a, w) => r(w - 0.045) * (1 + 0.05 * cos(2 * a)) + veck(a, w, 9 + s * 2, 0.004) * mjuk(0, 0.05, w), (w) => [0, s * 0.05 * mjuk(0.08, 0, w)])
  })
  const jyta0 = smalt(bal, arm, 0.05), halsen = new Vector3(), jyta = (a: number, v: number, ut: Vector3, ex = 0) => { jyta0(a, v, ut, ex); const t = mjuk(0.345, 0.388, v); return t > 0 ? ut.lerp(bal.yta(a, v, halsen, ex), t) : ut }, RANDER = [[0.186, 0.214], [0.234, 0.262]] // två vita ränder över bröstet
  const rader = [...Array.from({ length: steg(L) + 1 }, (_, k) => (k / steg(L)) * L), ...(T.smatt ? RANDER.flat().flatMap((v) => [v - 0.0005, v + 0.0005]) : [])].sort((p, q) => p - q).filter((v, i, l) => !i || v - l[i - 1] > 0.0009 || RANDER.flat().some((r) => abs(r - v) < 0.0006))
  const randig = (v: number) => (T.smatt && RANDER.some(([p, q]) => v > p && v < q) ? RAND : TROJA)
  b.rut({ yta: (a, v, ut) => { jyta(a * TAU, v * L, ut) }, a: T.runt + (T.fin ? 2 : 1), v: rader.map((v) => v / L), stil: (_, __, v) => randig(v * L), vikt: trojvikt, matt: [0.68, L], grannar: arm })
  b.rut({ yta: (a, v, ut) => { jyta(a * TAU, 0, ut, -0.03 * v); ut.y += 0.02 * v }, a: T.runt + (T.fin ? 2 : 1), v: 1, stil: mal(TROJA, 0.3), vikt: trojvikt, matt: [0.68, 0.03], vand: true, ao: 0.4 }) // fållen viks in, så att man inte ser rakt upp i tröjan
  if (T.smatt) b.snore((v) => { const q = v * TAU + PI, c = cos(q); const o = oval(sin(q), c, 0.0505, 0.0468, 2.25); return [sin(q) * o, 0.7995, c * o - 0.008] }, () => 0.0062, T.fin ? 6 : 3, T.fin ? T.runt : 9, RAND, fast(B.brost, 0.75, B.hals, 0.25), { platt: 1.25, langd: 0.29, upp: [0, 1, 0] })
  arm.forEach((r, i) => {
    const s = i ? -1 : 1, y = smalt(r, [bal], 0.05), na = max(6, T.runt - 6), vikt = armvikt(s), l = r.langd, m = l - 0.011
    b.rut({ yta: (a, v, ut) => { y(a * TAU, v * m, ut) }, a: na, v: steg(m), stil: TROJA, vikt, matt: [0.29, m], grannar: [bal] })
    b.rut({ yta: (a, v, ut) => { const q = klamp(v) * 3; r.yta(a * TAU, q < 1 ? m : q < 2 ? lin(m, l, q - 1) : lin(l, l - 0.02, q - 2), ut, q < 1 ? lin(-0.002, 0.0012, q) : q < 2 ? 0.0012 : lin(0.0012, -0.0085, q - 2)) }, a: na, v: T.smatt ? 3 : [0, 0.67, 1], stil: T.smatt ? RAND : TROJA, vikt, matt: [0.29, 0.03], ao: (_, v) => (v > 0.9 ? 0.35 : 1) })
    // Den bara armen, rund och utan muskler
    const ur = kurva(0.13, 0.0315, 0.175, 0.0295, 0.21, 0.028, 0.245, 0.029, 0.29, 0.0262, 0.315, 0.0228, 0.333, 0.0205, 0.346, 0.0165, 0.36, 0.008), hud = new Ror(r.fran, [r.fran[0] + r.d[0] * 0.362, r.fran[1] + r.d[1] * 0.362, r.fran[2]], r.e1, r.e2, (a, w) => oval(sin(a), cos(a), ur(w) * lin(1, 0.88, mjuk(0.28, 0.36, w)), ur(w), 2.1))
    b.rut({ yta: (a, v, ut) => { hud.yta(a * TAU, lin(0.13, 0.36, v), ut) }, a: T.fin ? 12 : T.smatt ? 8 : 4, v: hogt ? [0, 0.1, 0.2, 0.3, 0.42, 0.55, 0.68, 0.8, 0.88, 0.94, 1] : T.fin ? [0, 0.16, 0.32, 0.5, 0.68, 0.82, 0.91, 1] : T.smatt ? [0, 0.3, 0.6, 0.86, 1] : 3, stil: HUD, vikt, matt: [0.17, 0.24], ao: (_, v) => lin(0.55, 1, mjuk(0.05, 0.25, v)) })
  })

  // Shortsen: byxbak under tröjan och två vida ben till strax ovanför knät
  // Under tröjan smalnar den av, annars tränger den fram genom magen när barnet sitter och springer
  const sb = kurva(0.383, 0.012, 0.392, 0.05, 0.412, 0.084, 0.44, 0.088, 0.48, 0.074), sf = kurva(0.383, 0.008, 0.392, 0.03, 0.412, 0.056, 0.44, 0.05, 0.48, 0.034), sr = kurva(0.383, 0.008, 0.392, 0.036, 0.412, 0.066, 0.44, 0.066, 0.48, 0.056)
  const stuss = new Ror([0, 0.383, 0], [0, 0.48, 0], Z, X, (a, v) => oval(sin(a), cos(a), sb(0.383 + v), (cos(a) > 0 ? sf : sr)(0.383 + v)))
  const lr = kurva(-0.03, 0.028, 0, 0.0445, 0.05, 0.0595, 0.1, 0.062, 0.168, 0.0655), ben = [1, -1].map((s) => {
    const H = spegla(BLED.hoft, s), A = spegla(BLED.ankel, s), q: P3 = [A[0] - H[0], A[1] - H[1], A[2] - H[2]], l = hypot(...q), d: P3 = [q[0] / l, q[1] / l, q[2] / l], ut = 0.168
    return new Ror([H[0] - d[0] * 0.03, H[1] - d[1] * 0.03, H[2] - d[2] * 0.03], [H[0] + d[0] * ut, H[1] + d[1] * ut, H[2] + d[2] * ut], Z, kryss(d, Z), (a, w) => lr(w - 0.03) * (1 + 0.03 * cos(2 * a)) + veck(a, w, 20 + s * 7, 0.005) + (T.fin ? 0.003 * mjuk(0.13, 0.19, w) * sin(a * 5 + s) : 0))
  })
  const bak = smalt(stuss, ben, 0.036)
  b.rut({ yta: (a, v, ut) => { bak(a * TAU, v * stuss.langd, ut) }, a: T.runt, v: T.fin ? 5 : 2, stil: SHORTS, matt: [0.55, 0.1], ao: 0.7, vikt: (p, i, w) => { const k = 0.8 * mjuk(0.465, 0.385, p.y), t = mjuk(-0.04, 0.04, p.x); fast(B.back, 1 - k, B.larH, k * t, B.larH + BENSTEG, k * (1 - t))(p, i, w) } })
  ben.forEach((r, i) => {
    const s = i ? -1 : 1, vikt = benvikt(s), y = smalt(r, [stuss, ben[1 - i]], 0.03), l = r.langd, na = max(7, T.runt - 5)
    b.rut({ yta: (a, v, ut) => { y(a * TAU, v * l, ut); if (ut.x * s < 0.002) ut.x = 0.002 * s }, a: na, v: steg(l, T.per * 0.75), stil: SHORTS, vikt, matt: [0.38, l], grannar: [ben[1 - i]], ao: 1 })
    b.rut({ yta: (a, v, ut) => { y(a * TAU, l, ut, -0.026 * v); if (ut.x * s < 0.002) ut.x = 0.002 * s; ut.y += 0.02 * v - 0.001 }, a: na, v: 1, stil: mal(SHORTS, 0.55), vikt, matt: [0.38, 0.03], ao: 0.6 })
    if (T.fin) b.rut({ yta: (a, v, ut) => { y(a * TAU, l - 0.014 + 0.0145 * v, ut, 0.0016 * pow(max(0, sin(v * PI)), 0.4)); if (ut.x * s < 0.0015) ut.x = 0.0015 * s }, a: na, v: 3, stil: mal(SHORTS, 1.25), vikt, matt: [0.38, 0.015] }) // fållen
    // Knäna och vaderna. Utan strumpa är vaden smalare, annars tränger den ut genom stövelns kant
    const br = kurva(0.14, 0.047, 0.18, 0.0425, 0.205, 0.0405, 0.222, 0.0395, 0.245, 0.0365, 0.28, 0.0385, 0.33, 0.036), hud = new Ror(r.fran, [r.fran[0] + r.d[0] * 0.33, r.fran[1] + r.d[1] * 0.33, r.fran[2] + r.d[2] * 0.33], r.e1, r.e2, (a, w) => br(w) * (T.fin ? 1 : 1 - 0.2 * mjuk(0.25, 0.29, w)) * (cos(a) > 0 ? 1 + 0.09 * exp(-(((w - 0.219) / 0.017) ** 2)) * cos(a) : 1 - 0.1 * cos(a) * exp(-(((w - 0.285) / 0.03) ** 2))))
    b.rut({ yta: (a, v, ut) => { hud.yta(a * TAU, lin(0.15, 0.325, v), ut) }, a: hogt ? 15 : T.fin ? 11 : T.smatt ? 7 : 5, v: hogt ? 10 : T.fin ? 7 : T.smatt ? 4 : 3, stil: HUD, vikt, matt: [0.24, 0.17], ao: (_, v) => lin(0.5, 1, mjuk(0.05, 0.38, v)) * lin(0.7, 1, mjuk(1, 0.9, v)) })
  })
}

/** Gummistöveln med ljus sula och kant, och strumpan som sticker upp. */
function stoveln(b: Bygge, T: Tathet, s: number) {
  const o = s > 0 ? 0 : BENSTEG, [ax, ay, az] = spegla(BLED.ankel, s), [kx, ky, kz] = spegla(BLED.kna, s), kn = max(5, T.runt - 8)
  const fv: Vikt = (p, i, w) => { const t = mjuk(0.045, 0.08, p.z); fast(B.fot + o, 1 - t, B.ta + o, t)(p, i, w) }
  const kb = kurva(-0.062, 1e-4, -0.058, 0.017, -0.04, 0.0275, 0, 0.03, 0.035, 0.0335, 0.07, 0.0375, 0.1, 0.034, 0.117, 0.0215, 0.124, 1e-4), kh = kurva(-0.062, 0.02, -0.058, 0.046, -0.04, 0.066, 0, 0.08, 0.028, 0.068, 0.055, 0.053, 0.09, 0.048, 0.113, 0.034, 0.124, 0.014)
  const foten = (a: number, v: number, ut: Vector3) => { const z = lin(-0.062, 0.124, 0.5 - 0.5 * cos(klamp(v) * PI)), r = oval(sin(a), cos(a), 1, 1, cos(a) < 0 ? 5 : 2.6), h = kh(z); return ut.set(ax + (z > 0 ? 0.008 * mjuk(0, 0.09, z) * s : 0) + sin(a) * r * kb(z), 0.011 + h / 2 + cos(a) * r * (h / 2), z) }
  b.rut({ yta: (a, v, ut) => { foten(a * TAU, v, ut) }, a: kn, v: T.runt > 24 ? 13 : T.fin ? 10 : T.smatt ? 6 : 4, stil: STOVEL, vikt: fv, matt: [0.18, 0.19], vand: true, ao: (a) => 0.88 + 0.12 * mjuk(-0.6, 0.4, cos(a * TAU)) })
  // Sulan: runt om foten, med en rak kant
  if (T.smatt) {
    const bred = kurva(-0.066, 0.0315, -0.03, 0.0315, 0.02, 0.0345, 0.07, 0.0408, 0.1, 0.0395, 0.129, 0.036), KANT = [[0.01, 0], [0.96, 0], [1, 0.003], [1, 0.0145], [0.97, 0.0165], [0.7, 0.0165]] as const
    b.rut({ yta: (a, v, ut) => { const q = a * TAU, c = cos(q), sq = sin(q), z = 0.0315 + 0.0968 * c, x = klamp(v) * (KANT.length - 1), n = min(KANT.length - 2, floor(x)), f = x - n, k = lin(KANT[n][0], KANT[n + 1][0], f), zk = 0.0315 + 0.0968 * c * k; ut.set(ax + 0.008 * mjuk(0, 0.09, zk) * s + sign(sq) * pow(abs(sq), 0.6) * bred(z) * k, lin(KANT[n][1], KANT[n + 1][1], f), zk) }, a: T.runt > 24 ? 22 : T.fin ? 16 : 9, v: KANT.length - 1, stil: GUMMIKANT, vikt: fv, matt: [0.44, 0.04], ao: 0.85 })
  }
  // Skaftet följer smalbenet och är vidare än vaden
  const topp = 0.184, r0 = kurva(0.045, 0.034, 0.08, 0.038, 0.12, 0.0415, topp, 0.0465), mitt = (y: number): [number, number] => { const t = (y - ay) / (ky - ay); return [lin(ax, kx, t), lin(az, kz, t) + 0.003] }
  const sv: Vikt = (p, i, w) => { const t = mjuk(0.066, 0.122, p.y); fast(B.fot + o, 1 - t, B.smal + o, t)(p, i, w) }, ring = (a: number, y: number, r: number, ut: Vector3) => { const [x, z] = mitt(y), c = cos(a * TAU); return ut.set(x - sin(a * TAU) * r, y, z + c * r * (1.05 + 0.05 * mjuk(0.12, 0.05, y))) }
  b.rut({ yta: (a, v, ut) => { const y = lin(0.05, topp - 0.004, v); ring(a, y, r0(y) + (T.fin ? 0.0016 * exp(-(((y - 0.085) / 0.016) ** 2)) * sin(y * 420 + 2 * sin(a * TAU)) : 0), ut) }, a: kn, v: T.runt > 24 ? 8 : T.fin ? 6 : 2, stil: STOVEL, vikt: sv, matt: [0.27, 0.13], vand: true })
  if (T.smatt) b.rut({ yta: (a, v, ut) => { const q = klamp(v) * 4, r = r0(topp); ring(a, q < 1 ? topp - 0.013 : q < 2 ? topp - 0.002 : q < 3 ? topp : topp - 0.012, r + (q < 1 ? lin(-0.001, 0.0026, q) : q < 2 ? 0.0026 : q < 3 ? lin(0.0026, -0.0022, q - 2) : lin(-0.0022, -0.012, q - 3)), ut); if (q > 1 && q < 2) ut.y = lin(topp - 0.013, topp - 0.002, q - 1); if (q > 2 && q < 3) ut.y = topp - 0.002 + 0.002 * sin((q - 2) * PI) }, a: kn, v: 4, stil: (_, __, v) => (v > 0.9 ? mal(STOVEL, 0.2) : GUMMIKANT), vikt: sv, matt: [0.29, 0.03], vand: true, ao: (_, v) => (v > 0.9 ? 0.4 : 1) })
  if (T.fin) b.rut({ yta: (a, v, ut) => { const y = lin(0.165, 0.207, v); ring(a, y, 0.0385 + 0.0032 * pow(max(0, sin(lin(0.25, 1, v) * PI)), 0.5) + 0.0008 * sin(a * TAU * 3), ut) }, a: kn, v: 4, stil: STRUMPA, vikt: benvikt(s), matt: [0.25, 0.042], vand: true, ao: (_, v) => lin(0.55, 1, mjuk(0.2, 0.7, v)) })
}

/** Handen: som de vuxnas men 0,6 gånger så stor, och lite rundare. */
function handen(b: Bygge, T: Tathet, s: number, hogt: boolean) {
  const K = HAND, o = s > 0 ? 0 : ARMSTEG, d: P3 = [sa * s, -ca, 0], W: P3 = [BLED.axel[0] * s + d[0] * (OVER + UNDER), BLED.axel[1] + d[1] * (OVER + UNDER), BLED.axel[2]], n: P3 = [-ca * s, -sa, 0], vand = s < 0, hf = fast(B.hand + o, 1)
  const H = (u: number, f: number, k: number, ut: Vector3) => ut.set(W[0] + (d[0] * u + n[0] * k) * K, W[1] + (d[1] * u + n[1] * k) * K, W[2] + f * K)
  const hb = kurva(-0.05, 0.026, -0.022, 0.0345, 0.02, 0.042, 0.07, 0.0485, 0.09, 0.0465, 0.1, 0.035), ht = kurva(-0.05, 0.023, -0.022, 0.0305, 0.02, 0.0255, 0.07, 0.0225, 0.09, 0.0185, 0.1, 0.009), na = T.fin ? 12 : max(6, T.liten + 4)
  b.rut({ yta: (a, v, ut) => { const u = lin(-0.05, 0.1, v), q = a * TAU, r = oval(sin(q), cos(q), hb(u), ht(u), 2.4); H(u, sin(q) * r, -cos(q) * r + 0.004 * mjuk(0, 0.06, u), ut) }, a: na, v: T.fin ? 7 : 4, stil: HUD, vikt: (p, i, w) => { const t = mjuk(-0.045, 0.012, ((p.x - W[0]) * d[0] + (p.y - W[1]) * d[1]) / K); fast(B.under + o, 1 - t, B.hand + o, t)(p, i, w) }, matt: [0.12, 0.09], vand })
  b.rut({ yta: (a, v, ut) => { const q = a * TAU, r = oval(sin(q), cos(q), hb(0.1), ht(0.1), 2.4) * (1 - v); H(0.1 + 0.004 * v, sin(q) * r, -cos(q) * r + 0.004, ut) }, a: na, v: 1, stil: HUD, vikt: hf, matt: [0.06, 0.01], vand })
  const finger = (f0: number, u0: number, l: number, r0: number) => {
    const led = u0 + l * 0.48
    b.rut({
      yta: (a, v, ut) => { const q = a * TAU, u = lin(-0.012, l, v), sl = u > l - r0 ? sqrt(max(0, 1 - pow((u - l + r0) / r0, 2))) : 1, r = r0 * sl * (1 - 0.1 * (u / l)); H(u0 + u, f0 + sin(q) * r, 0.004 - cos(q) * r * 0.96, ut) },
      a: max(4, T.liten - 1), v: hogt ? 6 : T.fin ? 5 : 4, stil: HUD, vand, matt: [0.05, l * K], ao: 0.92,
      vikt: (p, i, w) => { const u = ((p.x - W[0]) * d[0] + (p.y - W[1]) * d[1]) / K, t1 = mjuk(u0 - 0.014, u0 + 0.012, u), t2 = mjuk(led - 0.011, led + 0.011, u); fast(B.hand + o, 1 - t1, B.fing1 + o, t1 * (1 - t2), B.fing2 + o, t1 * t2)(p, i, w) }
    })
  }
  if (T.smatt && T.liten > 4) { finger(0.034, 0.086, 0.066, 0.0136); finger(0.0115, 0.09, 0.073, 0.0139); finger(-0.0115, 0.088, 0.068, 0.0136); finger(-0.0335, 0.08, 0.054, 0.0126) } else if (T.smatt) { finger(0.022, 0.085, 0.07, 0.0235); finger(-0.022, 0.083, 0.064, 0.0235) } else finger(0, 0.085, 0.07, 0.036)
  if (T.smatt) b.rut({ yta: (a, v, ut) => { const q = a * TAU, l = 0.07, u = lin(-0.018, l, v), r0 = 0.0162, r = r0 * (u > l - r0 ? sqrt(max(0, 1 - pow((u - l + r0) / r0, 2))) : 1) * lin(1.12, 0.92, v), c = 0.74, k = 0.67; H(0.03 + u * c - sin(q) * r * k, 0.03 + u * k + sin(q) * r * c, 0.01 - cos(q) * r, ut) }, a: T.liten, v: T.fin ? 5 : 4, stil: HUD, vand, matt: [0.05, 0.05], vikt: (p, i, w) => { const t = mjuk(0.036, 0.056, (p.z - W[2]) / K); fast(B.hand + o, 1 - t, B.tumme + o, t)(p, i, w) } })
}

// Huvudet, håret, kepsen och hörselkåporna ----------------------------------------------------------------------------
/** Kepsen sitter lite på sned, med skärmen uppåt. */
const cg = cos(0.17), sg = sin(0.17), cr = cos(0.05), sr = sin(0.05), cn = cos(-0.07), sn = sin(-0.07), KY = HAKA[1] + 0.15
const sned = (ut: Vector3) => { const y = ut.y - KY, y1 = y * cn - ut.z * sn, z1 = y * sn + ut.z * cn, x2 = ut.x * cr - y1 * sr, y2 = ut.x * sr + y1 * cr; return ut.set(x2 * cg + z1 * sg, KY + y2, -x2 * sg + z1 * cg) }
const pa = fast(B.huvud, 1), pk = fast(BB.kapor, 1)

function huvudet(b: Bygge, T: Tathet, hogt: boolean) {
  // Tätast i ansiktet, glest under kepsen
  const n = T.fin ? (hogt ? 40 : 28) : T.smatt ? 16 : 8, k = T.fin ? 0.78 : 0.5, vink = (a: number) => { const u = a * 2 - 1; return PI * (k * pow(abs(u), 1.9) * sign(u) + (1 - k) * u) }
  const rader = T.fin ? (hogt ? [0, 0.006, 0.013, 0.021, 0.028, 0.0345, 0.0395, 0.0435, 0.047, 0.0515, 0.057, 0.0625, 0.068, 0.0725, 0.0765, 0.081, 0.0865, 0.092, 0.0975, 0.1025, 0.107, 0.1115, 0.116, 0.1205, 0.126, 0.132, 0.139, 0.148, 0.16, 0.175] : [0, 0.012, 0.024, 0.034, 0.041, 0.047, 0.054, 0.062, 0.0695, 0.0755, 0.082, 0.09, 0.098, 0.105, 0.1122, 0.119, 0.127, 0.136, 0.148, 0.172]) : T.smatt ? [0, 0.022, 0.042, 0.052, 0.068, 0.079, 0.095, 0.112, 0.13, 0.172] : [0, 0.03, 0.075, 0.115, 0.17]
  b.rut({ yta: (a, v, ut) => { skalle(vink(a), v * 0.235, ut, 0, T.fin ? 1 : T.smatt ? 0.75 : 0.3) }, a: n, v: rader.map((r) => r / 0.235), stil: HUD, vikt: T.smatt ? ansiktsvikt : pa, matt: [0.5, 0.235] })
  b.rut({ yta: (a, v, ut) => { const q = a * TAU; const y = lin(0.768, 0.862, v), w = mjuk(0.803, 0.768, y); ut.set(sin(q) * (0.036 + 0.02 * w), y, cos(q) * (0.035 + 0.008 * w) - 0.009) }, a: max(6, T.liten + 5), v: [0, 0.18, 0.37, 1], stil: HUD, vikt: (p, i, w) => { const t = mjuk(0.78, 0.825, p.y); fast(B.brost, 0.6 * (1 - t), B.hals, 0.4 + 0.6 * t)(p, i, w) }, matt: [0.23, 0.09], ao: (_, v) => lin(0.4, 0.72, mjuk(0.1, 0.5, v)) })
  haret(b, T, hogt)
  kepsen(b, T, hogt)
  kaporna(b, T, hogt)
}

function haret(b: Bygge, T: Tathet, hogt: boolean) {
  const kant = (q: number) => lin(0.022, 0.098, mjuk(-0.85, 0.42, cos(q))) + (T.fin ? 0.0055 * sin(q * 19) + 0.004 * sin(q * 33 + 1) : 0)
  b.rut({ yta: (a, v, ut) => { const q = lin(0.165, 0.835, a) * TAU, inne = pow(max(0, sin(a * PI)), 0.3) * mjuk(0, 0.4, v); skalle(q, lin(0.148, kant(q), v), ut, 0.0015 + inne * ((T.smatt ? 0.0095 : 0.003) * pow(max(0, sin(lin(0.25, 1, v) * PI)), 0.6) + (T.fin ? 0.0014 * sin(q * 40 + v * 4) : 0))) }, a: hogt ? 34 : T.fin ? 22 : T.smatt ? 11 : 7, v: T.fin ? 6 : 3, stil: (_, a, v) => mal(HAR, 0.85 + 0.35 * brus2(a * 40, v * 3, 9)), vikt: pa, matt: [0.4, 0.12], oppen: true, vand: true, ao: (_, v) => lin(0.7, 1, mjuk(0, 0.35, v)) })
  if (!T.smatt) return
  // Luggen tittar fram under kepsen: små tofsar åt var sitt håll
  const p = new Vector3(), LUGG = [[-0.62, 0.021, 0.2], [-0.34, 0.026, 0.13], [-0.08, 0.024, 0.16], [0.2, 0.028, 0.1], [0.5, 0.022, -0.12], [0.86, 0.034, 0.12], [-0.95, 0.036, -0.1]]
  LUGG.slice(0, T.fin ? 7 : 5).forEach(([q, l, dra], i) => b.snore((v) => { skalle(q + dra * v * v, 0.1465 - l * v, p, 0.0035 + 0.004 * sin(v * PI)); return [p.x, p.y, p.z] }, (v) => 0.0105 * pow(max(0.02, 1 - pow(v, 1.7)), 0.8), T.fin ? 5 : 3, hogt ? 7 : 4, (_, a) => mal(HAR, 0.92 + 0.3 * brus(a * 9 + i, 5)), pa, { platt: 0.32, langd: 0.04, upp: [cos(q), 0, -sin(q)] }))
  // Och en i nacken
  if (T.fin) for (const [q, l] of [[2.7, 0.03], [3.2, 0.036], [3.7, 0.028]]) b.snore((v) => { skalle(q, 0.045 - l * v, p, 0.007 + 0.006 * v * v); return [p.x, p.y, p.z] }, (v) => 0.011 * pow(max(0.02, 1 - v * v), 0.8), 4, 4, HAR, pa, { platt: 0.4, langd: 0.04, upp: [cos(q), 0, -sin(q)] })
}

/** Kepsens yta: v = 0 vid kanten till 1 i toppen. Rak vägg nertill och rund kulle ovanför. */
function kulle(q: number, v: number, ut: Vector3, ex = 0) {
  const c = cos(q), s = sin(q), y0 = lin(0.112, 0.147, mjuk(-0.7, 0.75, c)), vagg = 0.16, u = klamp((v - vagg) / (1 - vagg)), e = u * PI * 0.5, ce = pow(max(0, cos(e)), 0.9), r = (oval(s, c, 0.0885, c > 0 ? 0.1 : 0.1165, 2.15) + ex) * ce
  return ut.set(HAKA[0] + s * r, HAKA[1] + (v < vagg ? lin(y0, 0.158, v / vagg) : 0.158 + (0.0875 + ex) * sin(e)), HAKA[2] + c * r)
}
function kepsen(b: Bygge, T: Tathet, hogt: boolean) {
  const n = T.runt, som = (q: number, v: number) => (hogt ? -0.0016 * exp(-(((((q / TAU) * 6 + 6.5) % 1) - 0.5) ** 2) / 0.0012) * mjuk(1, 0.85, v) : 0) // sömmarna mellan de sex våderna
  b.rut({ yta: (a, v, ut) => { kulle(a * TAU, v, ut, som(a * TAU, v)); sned(ut) }, a: hogt ? 36 : n, v: hogt ? 11 : T.fin ? 8 : T.smatt ? 5 : 3, stil: KEPS, vikt: pa, matt: [0.58, 0.17] })
  if (T.fin) b.rut({ yta: (a, v, ut) => { const q = a * TAU, w = v * PI * 0.5; ut.set(HAKA[0] + sin(q) * 0.0085 * cos(w), HAKA[1] + 0.2445 + 0.0055 * sin(w), HAKA[2] + cos(q) * 0.0085 * cos(w)); sned(ut) }, a: 7, v: 3, stil: SKARM, vikt: pa, matt: [0.05, 0.01] })
  // Skärmen: bred, välvd och lite uppåtböjd så att ansiktet syns
  const skarm = (a: number, v: number, ut: Vector3, under: number) => { const q = (a - 0.5) * 2.2, s = sin(q * 1.3), l = 0.064 * pow(max(0, cos(q * 1.38)), 0.55); kulle(q, 0.02, ut, -0.001); ut.x += sin(q) * l * v * 0.35; ut.z += cos(q * 0.6) * l * v; ut.y += 0.0055 * v - 0.013 * s * s * v - 0.004 * v * v - under; sned(ut) }
  const na = hogt ? 16 : T.fin ? 12 : T.smatt ? 7 : 4, nv = T.fin ? 4 : 2
  for (const u of T.smatt ? [0, 1] : [0]) b.rut({ yta: (a, v, ut) => { skarm(a, v, ut, u * 0.0032) }, a: na, v: nv, stil: u ? mal(SKARM, 0.7) : SKARM, vikt: pa, matt: [0.2, 0.07], oppen: true, vand: !u, ao: u ? 0.65 : 1 })
  if (T.fin) b.rut({ yta: (a, v, ut) => { skarm(a, 1, ut, v * 0.0032) }, a: na, v: 1, stil: SKARM, vikt: pa, matt: [0.2, 0.004], oppen: true, vand: true })
}

/** Hörselkåporna är gjorda för någon större: kåporna sticker ut och bygeln når en bit ovanför kepsen. De gungar lite för sig. */
function kaporna(b: Bygge, T: Tathet, hogt: boolean) {
  const y0 = 0.09, z0 = -0.012, n = hogt ? 18 : T.fin ? 13 : T.smatt ? 7 : 5
  /** Skivor utåt från örat: [meter ut från skallen, indrag]. */
  const kapa = (s: number, rader: readonly (readonly [number, number])[], stil: Stil, ao = 1) => b.rut({ yta: (a, v, ut) => { const x = klamp(v) * (rader.length - 1), i = min(rader.length - 2, floor(x)), f = x - i, q = a * TAU, in_ = lin(rader[i][1], rader[i + 1][1], f), r = rader[i + 1][1] > 0.9 ? (oval(sin(q), cos(q), 0.0365, 0.0465, 2.5) - rader[i][1]) * max(0.004, 1 - f) : max(0, oval(sin(q), cos(q), 0.0365, 0.0465, 2.5) - in_); ut.set(s * (0.0665 + lin(rader[i][0], rader[i + 1][0], f)), HAKA[1] + y0 + cos(q) * r, HAKA[2] + z0 + sin(q) * r * s) }, a: n, v: rader.length - 1, stil, vikt: pk, matt: [0.26, 0.05], ao })
  for (const s of [1, -1]) {
    if (T.smatt) kapa(s, [[0, 0.005], [0.006, 0], [0.013, 0], [0.018, 0.006]], DYNA, 0.8)
    kapa(s, hogt ? [[0.013, 0.007], [0.016, 0.001], [0.026, 0.001], [0.036, 0.005], [0.043, 0.013], [0.0465, 0.024], [0.0475, 1]] : T.fin ? [[0.014, 0.002], [0.028, 0.001], [0.04, 0.008], [0.0465, 0.022], [0.0475, 1]] : [[0.01, 0.002], [0.034, 0.004], [0.0465, 0.02], [0.0475, 1]], KAPA)
    if (T.fin) b.snore((v) => [s * lin(0.1, 0.098, v), HAKA[1] + lin(0.1, 0.142, v), HAKA[2] + z0], () => 0.0065, 5, 3, BYGEL, pk, { lock: true, upp: Z, platt: 0.6, langd: 0.05 })
  }
  b.snore((v) => { const w = (v - 0.5) * PI, q = sin(w); return [0.1 * sign(q) * pow(abs(q), 0.86), HAKA[1] + 0.13 + 0.128 * pow(max(0, cos(w)), 0.82), HAKA[2] + z0] }, (v) => 0.0095 + 0.004 * exp(-(((v - 0.5) / 0.13) ** 4)), T.fin ? 6 : 4, hogt ? 22 : T.fin ? 15 : T.smatt ? 9 : 6, BYGEL, pk, { platt: 0.42, upp: Z, langd: 0.45 })
}
