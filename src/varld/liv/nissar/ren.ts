/** Renen: nätet med seldon, och galoppen i luften. Mankhöjd 1,15 m. Vilohållningen står rakt upp och ner, +z framåt. */
import { bland, blandyta, Form, kurva, kurvtal, steg, ton, yta, type Ben, type P3, type Yta } from './form'
import { ur } from './huvud'
import { LAMPA, PALETT, RADER, REGLAGE, Skelett } from './skelett'

const BAK = 0, FRAM = 1, HALS = 2, HUV = 3, HORN = 4, BEN = 5, SVANS = 17, ORON = 18, DRAG = 19, BJALLRA = 20, ROT = 21
/** Så långt bakom drar nästa par: linorna räcker dit. */
export const PARAVSTAND = 2.7
const LED: readonly P3[] = [
  [0, 1.02, -0.42], [0, 1.04, 0.32], [0, 1.14, 0.5], [0, 1.47, 0.79], [0, 1.57, 0.79],
  [0.125, 0.92, 0.4], [0.125, 0.52, 0.4], [0.125, 0.11, 0.4], [-0.125, 0.92, 0.4], [-0.125, 0.52, 0.4], [-0.125, 0.11, 0.4],
  [0.125, 0.97, -0.52], [0.125, 0.55, -0.52], [0.125, 0.11, -0.52], [-0.125, 0.97, -0.52], [-0.125, 0.55, -0.52], [-0.125, 0.11, -0.52],
  [0, 1.15, -0.8], [0, 1.56, 0.76], [0, 1.04, 0.32 - PARAVSTAND], [0, 0.84, 0.6], [0, 0, 0]
]
const { sin, cos, PI, max } = Math, TVA = PI * 2
/** Palett: 1 pälsen, 2 den ljusa manen, 6 nosen (lyser). */
const PALS = 1, MAN = 2, NOS = 6
const kropp = (z: number): Ben => [BAK, FRAM, steg(-0.3, 0.18, z)]

export function renform(d: number) {
  const f = new Form(d), n = (x: number, minst = 3) => f.delar(x, minst), fin = d > 0.6, ben = ur(PALS, 0.42, 0.93), klov = yta(0x14100d, 0.45), horn = yta(0x8d7355, 0.75), hornljus = yta(0xcbb592, 0.7), rod = yta(0x9c1216, 0.55), guld = yta(0xd6a23c, 0.28, 10), svart = yta(0x070504, 0.14)
  // Kroppen: mörk rygg, ljus buk och vit spegel bak
  f.ror(kurva([[0, 1.08, -0.82], [0, 1.05, -0.68], [0, 1.03, -0.45], [0, 1.0, -0.15], [0, 0.985, 0.15], [0, 1.01, 0.38], [0, 1.07, 0.55], [0, 1.12, 0.64]], n(15, 6)), (t) => [kurvtal([0.05, 0.165, 0.205, 0.205, 0.21, 0.195, 0.15, 0.06], t), kurvtal([0.07, 0.19, 0.225, 0.235, 0.25, 0.255, 0.215, 0.1], t)], n(18, 7), {
    axel: [1, 0, 0], lock: 3, ben: (_, p) => kropp(p[2]),
    yta: (t, v) => { const h = sin(v), g = blandyta(ur(PALS, 1.12), ur(PALS, 0.62), steg(-0.4, 0.9, h)); return t < 0.1 || (h < -0.75 && t < 0.75) ? ur(MAN, 0.95) : g }
  })
  // Halsen med den ljusa manen som hänger ner mot bringan
  f.ror(kurva([[0, 1.04, 0.44], [0, 1.18, 0.56], [0, 1.33, 0.675], [0, 1.47, 0.77]], n(9, 4)), (t) => [kurvtal([0.15, 0.125, 0.1, 0.082], t), kurvtal([0.21, 0.165, 0.125, 0.095], t)], n(14, 6), {
    axel: [1, 0, 0], ben: (t) => (t < 0.4 ? [FRAM, HALS, steg(0, 0.4, t)] : [HALS, HUV, steg(0.62, 1, t)]), form: (t, v) => 1 + max(0, -sin(v)) * 0.42 * sin(PI * Math.min(1, t * 1.15 + 0.1)) + 0.05 * sin(v * 9 + t * 11) * (fin ? 1 : 0),
    yta: (_t, v) => (sin(v) > 0.55 ? ur(PALS, 0.95) : ur(MAN, 0.88 + 0.16 * sin(v * 9)))
  })
  f.ror(kurva([[0, 1.22, 0.66], [0, 1.1, 0.7], [0, 0.98, 0.66], [0, 0.9, 0.6]], n(6, 3)), (t) => [kurvtal([0.06, 0.09, 0.075, 0.01], t), kurvtal([0.05, 0.075, 0.06, 0.01], t)], n(9, 5), { axel: [1, 0, 0], ben: HALS, yta: (t, v) => ur(MAN, 0.9 + 0.2 * sin(v * 4 + t * 5)), form: (t, v) => 1 + 0.12 * sin(v * 5 + t * 6) })
  // Huvudet: lång nos, mörk panna, ljus mule
  f.ror(kurva([[0, 1.505, 0.73], [0, 1.51, 0.85], [0, 1.455, 0.98], [0, 1.4, 1.1], [0, 1.375, 1.165]], n(10, 5)), (t) => [kurvtal([0.075, 0.095, 0.079, 0.068, 0.054], t), kurvtal([0.085, 0.108, 0.086, 0.07, 0.053], t)], n(14, 6), {
    axel: [1, 0, 0], lock: 3, ben: HUV, yta: (t, v) => (t > 0.86 ? ur(MAN, 0.8) : blandyta(ur(PALS, 0.95), ur(PALS, 0.5), steg(-0.5, 0.8, sin(v))))
  })
  f.klot([0, 1.4, 1.202], [0.05, 0.043, 0.041], n(11, 6), { f: [1, 1, 1], g: 0.45, s: 20 + NOS }, HUV)
  for (const s of [1, -1] as const) {
    f.klot([s * 0.084, 1.525, 0.905], [0.012, 0.018, 0.02], n(8, 4), svart, HUV)
    f.ror(kurva([[s * 0.06, 1.55, 0.76], [s * 0.15, 1.585, 0.73], [s * 0.225, 1.57, 0.715]], n(5)), (t) => [kurvtal([0.02, 0.042, 0.004], t), 0.014 * (1 - t * 0.7)], n(7, 4), { axel: [0, 0.5, 1], ben: ORON, yta: (_t, v) => (cos(v) > 0.4 ? ur(MAN, 0.7) : ur(PALS, 0.6)) })
    // Hornen: en lång svängd stam och taggar framåt, bakåt och uppåt
    const X = (p: P3): P3 => [p[0] * s, p[1], p[2]], stam = kurva(([[0.042, 1.55, 0.78], [0.12, 1.69, 0.63], [0.25, 1.87, 0.51], [0.37, 2.06, 0.55], [0.41, 2.25, 0.73], [0.36, 2.39, 0.92]] as P3[]).map(X), n(14, 6)), hy = (t: number): Yta => blandyta(horn, hornljus, t)
    f.ror(stam, (t) => 0.031 * (1 - t * 0.66), n(7, 4), { ben: HORN, lock: fin ? 2 : 0, yta: hy })
    const tagg = (p: P3[], r: number) => f.ror(kurva(p.map(X), fin ? n(6) : 2), (t) => r * (1 - t * 0.78), n(6, 3), { ben: HORN, yta: (t) => hy(0.35 + t * 0.65) })
    tagg([[0.055, 1.6, 0.77], [0.07, 1.68, 0.93], [0.045, 1.79, 1.06]], 0.022)
    tagg([[0.15, 1.73, 0.6], [0.22, 1.8, 0.79], [0.2, 1.94, 0.93]], 0.022)
    tagg([[0.4, 2.18, 0.66], [0.47, 2.33, 0.62], [0.47, 2.47, 0.65]], 0.019)
    if (fin) { tagg([[0.33, 1.98, 0.52], [0.39, 2.04, 0.39], [0.4, 2.14, 0.31]], 0.017); tagg([[0.4, 2.31, 0.81], [0.44, 2.45, 0.83], [0.41, 2.55, 0.9]], 0.015); tagg([[0.056, 1.73, 0.99], [0.012, 1.78, 1.09], [0.01, 1.87, 1.12]], 0.013); tagg([[0.215, 1.88, 0.88], [0.27, 1.94, 0.98], [0.26, 2.04, 1.03]], 0.013) }
    // Benen
    const x = 0.125 * s, o = s > 0 ? 0 : 3
    for (const [z, b, topp, R] of [[0.4, BEN + o, 1.0, [[0.085, 0.13], [0.07, 0.095], [0.048, 0.058], [0.043, 0.046], [0.029, 0.032], [0.031, 0.035]]], [-0.52, BEN + 6 + o, 1.05, [[0.085, 0.17], [0.092, 0.15], [0.055, 0.078], [0.04, 0.048], [0.03, 0.034], [0.033, 0.037]]]] as const) {
      const Y = [topp, 0.84, 0.64, 0.53, 0.3, 0.11], p = kurva(Y.map((y): P3 => [x, y, z]), n(10, 5)), r = (k: 0 | 1, t: number) => kurvtal(R.map((q) => q[k]), t), knä = b < BEN + 6 ? 0.52 : 0.55
      f.ror(p, (t) => [r(0, t), r(1, t)], n(9, 5), { axel: [1, 0, 0], ben: (_, q) => (q[1] > 0.8 ? [b, z > 0 ? FRAM : BAK, steg(0.82, 1.02, q[1]) * 0.75] : [b, b + 1, steg(knä + 0.06, knä - 0.06, q[1])]), yta: (_t, _v, q) => (q[1] > 0.66 ? blandyta(ben, ur(PALS, 0.8), steg(0.62, 0.95, q[1])) : ben) })
      f.ror([[x, 0.15, z], [x, 0.1, z + 0.004], [x, 0.045, z + 0.018], [x, 0.004, z + 0.026]], (t) => 0.031 + t * 0.014, n(8, 5), { axel: [1, 0, 0], ben: b + 2, lock: 2, yta: (t) => (t < 0.45 ? ur(MAN, 0.7) : klov) })
    }
    // Draglinan längs sidan och tömmen över ryggen, bak till nästa par eller till släden
    const lina = (p: P3[], r: number, y: Yta, b: (z: number, i: number) => Ben) => f.ror(p, r, fin ? 4 : 3, { yta: y, ben: (t, q) => b(q[2], Math.round(t * (p.length - 1))) })
    const z1 = 0.45 - PARAVSTAND
    lina([[s * 0.215, 1.0, 0.45], [s * 0.232, 0.96, 0.1], [s * 0.228, 0.95, -0.4], [s * 0.225, 0.96, -0.8], [s * 0.225, 0.95, (z1 - 0.8) / 2], [s * 0.222, 1.0, z1]], 0.011, ton(rod, 0.7), (z) => (z > -0.6 ? kropp(z) : [BAK, DRAG, (-0.6 - z) / (-0.6 - z1)]))
    if (fin) lina([[s * 0.075, 1.42, 1.0], [s * 0.1, 1.36, 0.74], [s * 0.15, 1.27, 0.42], [s * 0.16, 1.235, 0], [s * 0.15, 1.25, -0.5], [s * 0.15, 1.22, (z1 - 0.5) / 2], [s * 0.15, 1.26, z1]], 0.007, yta(0x2a1610, 0.6), (z, i) => (i === 0 ? HUV : i === 1 ? HALS : z > -0.55 ? kropp(z) : [BAK, DRAG, (-0.5 - z) / (-0.5 - z1)]))
  }
  f.ror(kurva([[0, 1.17, -0.8], [0, 1.16, -0.9], [0, 1.06, -0.95]], n(4)), (t) => [kurvtal([0.03, 0.045, 0.012], t), kurvtal([0.03, 0.036, 0.01], t)], n(7, 4), { axel: [1, 0, 0], ben: SVANS, lock: 2, yta: (_t, v) => (sin(v) > 0.3 ? ur(PALS, 0.6) : ur(MAN, 1)) })
  // Seldonet: bogträ, sadelgjord och täcke i rött med guld, och små bjällror
  const varv = (cy: number, cz: number, rx: number, ry: number, lut: number, bredd: number, tjock: number, y: Yta, seg: number, b: Ben) => f.ror(Array.from({ length: seg + 1 }, (_, i): P3 => { const a = (i / seg) * TVA; return [cos(a) * rx, cy + sin(a) * ry, cz + sin(a) * lut] }), [bredd, tjock], 4, { axel: [0, 0, 1], yta: y, ben: b })
  varv(1.06, 0.5, 0.2, 0.282, -0.1, 0.042, 0.018, rod, n(18, 8), FRAM)
  if (fin) varv(1.06, 0.5, 0.205, 0.287, -0.1, 0.013, 0.02, guld, n(18, 8), FRAM)
  varv(0.99, 0.12, 0.22, 0.262, 0, 0.026, 0.01, rod, n(16, 7), kropp(0.12))
  for (let k = 0; k < (fin ? 7 : 3); k++) { const a = -PI / 2 + (k - (fin ? 3 : 1)) * (fin ? 0.36 : 0.7); f.klot([cos(a) * 0.222, 1.05 + sin(a) * 0.31, 0.515 - sin(a) * 0.1], fin ? 0.026 : 0.034, fin ? n(7, 5) : 4, guld, BJALLRA) }
  const Q = (u: number, v: number): P3 => { const a = PI / 2 + (v - 0.5) * 2.5, k = 1 + 0.05 * sin(PI * v); return [cos(a) * 0.226 * k, 0.995 + sin(a) * 0.268, bland(-0.62, 0.04, u)] }, tacke = (u: number, v: number): Yta => (u < 0.13 || u > 0.87 || v < 0.1 || v > 0.9 ? guld : rod)
  f.flata(Q, n(8, 4), n(12, 5), (u, v) => ({ ...tacke(u, v), g: tacke(u, v) === guld ? 0.4 : 0.92 }), kropp(-0.25), -1)
  if (fin) { // Grimman
    for (const [y, z, rx, ry, l] of [[1.435, 1.03, 0.066, 0.071, 0.03], [1.5, 0.83, 0.09, 0.101, -0.02]] as const) varv(y, z, rx, ry, l, 0.012, 0.005, rod, n(12, 6), HUV)
    for (const s of [1, -1]) f.klot([s * 0.07, 1.435, 1.03], 0.013, 5, guld, HUV)
  }
  return f
}

const palett = [0x7a6552, 0x6b5849, 0x87725e, 0x5c4b3f, 0x75675a, 0x806a51, 0x665548, 0x8b7a69], man = [0xcabfae, 0xb9ab98, 0xd6cdbf, 0xc2b5a2]
const H = new Float64Array(3), ut = new Float64Array(3), pol = new Float64Array(3)
/** Tassens väg i galoppen, u = 0 till 1: ett drag bakåt, sedan hopvikt fram igen. Skriver z och y från benets fäste. */
function sprang(u: number, fram: number, bak: number, lyft: number) {
  const b = 0.42
  if (u < b) { const s = u / b, h = s * s * (3 - 2 * s); ut[0] = bland(fram, bak, h); ut[1] = -0.05 * sin(PI * s) + 0.1 * (1 - s) ** 2 + 0.1 * s * s; ut[2] = bland(-0.5, 0.9, h) } else { const s = (u - b) / (1 - b), h = s * s * (3 - 2 * s); ut[0] = bland(bak, fram, h); ut[1] = 0.1 + lyft * sin(PI * s ** 0.85); ut[2] = bland(0.9, -0.5, h) + sin(PI * s) * 1.1 }
}

export class Ren {
  readonly sk = new Skelett(LED)
  readonly #palett = new Float32Array(24)
  readonly #fas: number
  /** Nosens plats i världen. */
  readonly nos = new Float64Array(3)
  readonly klovar = new Float64Array(12)
  /** Första renen är nummer 0, och bär den röda nosen. */
  constructor(readonly nr: number) {
    this.#fas = [0, 0.13, 0.46, 0.6, 0.28, 0.41, 0.8, 0.93][nr % 8]
    const lagg = (i: number, h: number, w = 0) => { const y = yta(h).f; this.#palett.set([y[0], y[1], y[2], w], (i - 1) * 4) }
    lagg(PALS, palett[nr % 8]); lagg(MAN, man[nr % 4]); lagg(NOS, nr ? 0x15100e : 0xff1c0c, nr ? 0.02 : 1)
  }
  /** u = galoppens fas. x, y, z = marken under renen, om den hade stått. `drag` är de tolv talen för fästet bakom. */
  rakna(u: number, t: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, s: number, svang: number) {
    const k = this.sk, g = (u + this.#fas) % 1, a = TVA * g, f = this.#fas * 9
    k.rot(ROT, x, y, z, yaw, pitch, roll, s)
    // Kroppen gungar: fram upp när bakbenen skjuter ifrån, och ryggen kröker sig när benen samlas
    const gung = sin(a + 0.5), krok = cos(a * 1 - 0.7)
    k.hang(BAK, ROT, -0.1 * gung + krok * 0.07, -svang * 0.12, 0, 1, 1, 1, 0, 0.035 * cos(a + 1.2), 0)
    k.hang(FRAM, BAK, -krok * 0.12, svang * 0.22, 0)
    k.hang(HALS, FRAM, 0.14 + 0.13 * gung + sin(t * 0.7 + f) * 0.03, svang * 0.2 + sin(t * 0.5 + f) * 0.05, 0)
    k.hang(HUV, HALS, -0.06 - 0.09 * sin(a - 0.3), svang * 0.2 + sin(t * 0.5 + f) * 0.08, sin(t * 0.8 + f) * 0.05)
    k.hang(HORN, HUV, 0, 0, 0, 0.94 + ((this.nr * 0.37) % 1) * 0.12)
    const ora = max(0, sin(t * 1.3 + f)) ** 12
    k.hang(ORON, HUV, 0.05 * sin(a) - ora * 0.4, 0, 0)
    k.hang(SVANS, BAK, 0.5 + 0.3 * sin(a + 2), 0.12 * sin(t * 5 + f), 0)
    k.hang(BJALLRA, FRAM, 0.14 * sin(a * 2 + 1), 0, 0.09 * sin(a + 1.7))
    for (let i = 0; i < 4; i++) {
      const l = BEN + i * 3, bak = i > 1, sida = i % 2, u0 = (g + (bak ? 0 : 0.55) + sida * 0.11) % 1, L = LED[l]
      if (bak) sprang(u0, 0.38, -0.6, 0.26); else sprang(u0, 0.52, -0.36, 0.34)
      const kr = bak ? BAK : FRAM, j = LED[kr]
      k.punkt(kr, L[0] - j[0], L[1] - j[1], L[2] - j[2], H)
      // Målet räknas i kroppens ram, knäna fram och hasorna bakåt
      const y0 = 0.16 + ut[1], z0 = L[2] + ut[0], ta = ut[2], m = k.m, o = ROT * 12, X = L[0] * 0.85
      const wx = m[o] * X + m[o + 1] * y0 + m[o + 2] * z0 + m[o + 3], wy = m[o + 4] * X + m[o + 5] * y0 + m[o + 6] * z0 + m[o + 7], wz = m[o + 8] * X + m[o + 9] * y0 + m[o + 10] * z0 + m[o + 11]
      k.riktning(ROT, 0, bak ? 0.1 : 0.25, bak ? -1 : 1, pol)
      k.boj(l, l + 1, H, 0, wx, wy, wz, pol[0], pol[1], pol[2], (L[1] - LED[l + 1][1]) * s, (LED[l + 1][1] - LED[l + 2][1]) * s, s, bak ? -1 : 1, this.klovar, i * 3)
      // Klöven viks bakåt i luften och sträcks fram inför nästa steg
      k.riktning(ROT, 0, -cos(ta * 0.8), -sin(ta * 0.8), pol)
      const px = pol[0], py = pol[1], pz = pol[2]
      k.riktning(ROT, 0, 0, 1, pol)
      k.lem(l + 2, this.klovar[i * 3], this.klovar[i * 3 + 1], this.klovar[i * 3 + 2], px, py, pz, pol[0], pol[1], pol[2], s)
    }
    k.punkt(HUV, 0, 1.39 - LED[HUV][1], 1.2 - LED[HUV][2], this.nos)
  }
  /** Fästet för linorna: framför bringan på renen bakom, eller slädens främre kant. */
  drag(fran: Skelett, led: number, dx: number, dy: number, dz: number) {
    const m = this.sk.m, q = fran.m, o = DRAG * 12, p = led * 12
    for (let r = 0; r < 12; r += 4) { m[o + r] = q[p + r]; m[o + r + 1] = q[p + r + 1]; m[o + r + 2] = q[p + r + 2]; m[o + r + 3] = q[p + r] * dx + q[p + r + 1] * dy + q[p + r + 2] * dz + q[p + r + 3] }
  }
  dragren(bakom: Ren) { this.drag(bakom.sk, FRAM, 0, 0, 0) }
  skriv(b: Float32Array, i: number, lx: number, ly: number, lz: number, lampa: number, natt: number) {
    const r = i * RADER, o = (r + LAMPA) * 4, q = (r + REGLAGE) * 4
    this.sk.skriv(b, r); b.set(this.#palett, (r + PALETT) * 4)
    b[o] = lx; b[o + 1] = ly; b[o + 2] = lz; b[o + 3] = lampa
    b[q] = 0; b[q + 1] = 0.3; b[q + 2] = 0.2 * natt; b[q + 3] = 0
  }
}
