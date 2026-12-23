/** Tomtens släde med säck, paket och lyktor, och tomten själv. Origo mitt under medarna, +z framåt, meter. */
import { bland, Form, kurva, kurvtal, steg, ton, yta, type P3, type Yta } from './form'
import { huvudform, P_HAR, P_LUVA, TOFS } from './huvud'
import { Fjader, LAMPA, mot, PALETT, RADER, REGLAGE, Skelett } from './skelett'

const SLADE = 0, BAL = 1, HUV = 2, LUVA = 3, TOPP = 4, SKAGG = 5, OGON = 6, OARM = 7, SACK = 11
/** Huvudet är nissarnas, förstorat och flyttat upp på tomtens axlar. */
const HK = 1.34, NHALS: P3 = [0, 0.452, 0.004], HALS: P3 = [0, 1.45, -0.05], upp = (p: P3): P3 => [HALS[0] + (p[0] - NHALS[0]) * HK, HALS[1] + (p[1] - NHALS[1]) * HK, HALS[2] + (p[2] - NHALS[2]) * HK], TOFSEN = upp(TOFS)
const AX = 0.27, OL = 0.28, UL = 0.27
const LED: readonly P3[] = [[0, 0, 0], [0, 0.9, -0.12], HALS, upp([0, 0.625, -0.008]), upp([0.006, 0.7, -0.033]), upp([0, 0.505, 0.075]), upp([0, 0.541, 0.072]), [AX, 1.32, -0.1], [AX, 1.04, -0.1], [-AX, 1.32, -0.1], [-AX, 1.04, -0.1], [0, 0.95, -0.72]]
const { sin, cos, PI, abs, max, min, hypot } = Math, TVA = PI * 2
/** Fästet för draglinorna: på var sida om mitten, framför släden. */
export const FASTE: P3 = [0.4, 0.66, 1.46]

const KOL: readonly P3[] = [[0, 1.3, -1.28], [0, 0.88, -1.17], [0, 0.52, -0.88], [0, 0.4, -0.32], [0, 0.41, 0.34], [0, 0.58, 0.78], [0, 0.9, 1.03], [0, 1.16, 1.12]], RAND: readonly P3[] = [[0, 1.38, -1.31], [0, 1.27, -1.04], [0, 1.08, -0.64], [0, 0.95, -0.16], [0, 0.93, 0.3], [0, 1.02, 0.66], [0, 1.16, 0.95], [0, 1.22, 1.16]]
const pa = (k: readonly P3[], u: number, i: 1 | 2) => kurvtal(k.map((p) => p[i]), u)
/** Slädens skrov: u från bakre kanten till den främre, v från höger relingskant under botten till den vänstra. `in` = så långt innanför ytan. */
function skrov(u: number, v: number, inn = 0): P3 {
  const a = v * 2 - 1, q = abs(a), h = max(0, (q - 0.55) / 0.45) ** 1.5, bred = kurvtal([0.5, 0.56, 0.61, 0.62, 0.62, 0.6, 0.53, 0.46], u), x = q < 0.6 ? (q / 0.6) * bred * 0.76 : bred * (0.76 + 0.24 * ((q - 0.6) / 0.4) ** 0.8)
  const y = bland(pa(KOL, u, 1), pa(RAND, u, 1), h), z = bland(pa(KOL, u, 2), pa(RAND, u, 2), h), lang = steg(0.3, 0.05, u) - steg(0.72, 0.95, u)
  return [Math.sign(a) * (x - inn * (q > 0.55 ? 0.6 : 0.3)), y + inn * (1 - h) * (1 - abs(lang) * 0.5), z + inn * lang]
}
/** En punkt på slädens sida, h = 0 vid botten och 1 vid relingen, lite utanför ytan. */
const sidan = (s: number, u: number, h: number, ut = 0.016): P3 => skrov(u, 0.5 + s * 0.5 * (0.55 + 0.45 * min(1, max(0, h)) ** (1 / 1.5)), -ut)

export function sladform(d: number) {
  const f = new Form(d), n = (x: number, minst = 3) => f.delar(x, minst), fin = d > 0.6, lack = yta(0x97090f, 0.2), morklack = yta(0x4a0508, 0.35), guld = yta(0xe0a63a, 0.25, 10), sammet = yta(0x4b0b12, 0.95), rod = yta(0xab1219, 0.95), pals = yta(0xe9e4da, 0.98), svart = yta(0x0c0a09, 0.4), lader = yta(0x241610, 0.5), jute = yta(0x86663f, 0.95)
  // Skrovet, utsida och insida, och en guldlist runt hela relingen
  f.flata((u, v) => skrov(u, v), n(20, 9), n(18, 10), (_u, v) => (abs(v * 2 - 1) < 0.5 ? morklack : ton(lack, 0.75 + 0.35 * steg(0.5, 1, abs(v * 2 - 1)))), SLADE, 1)
  f.flata((u, v) => skrov(u, v, 0.075), n(16, 9), n(14, 10), (_u, v) => ton(sammet, 0.6 + 0.5 * steg(0.4, 1, abs(v * 2 - 1))), SLADE, -1)
  const m = n(26, 10), kant: P3[] = []
  for (let i = 0; i < m; i++) kant.push(skrov(i / m, 1, 0.016))
  for (let i = 0; i < 4; i++) kant.push(skrov(1, 1 - i / 4, 0.01))
  for (let i = 0; i < m; i++) kant.push(skrov(1 - i / m, 0, 0.016))
  for (let i = 0; i <= 4; i++) kant.push(skrov(0, i / 4, 0.01))
  f.ror(kant, (t) => 0.026 + (fin ? 0.004 * sin(t * 400) : 0), n(7, 4), { yta: guld, ben: SLADE })
  /** Snirkel: från en punkt på sidan in mot spiralens mitt. */
  const snirkel = (s: number, u: number, h: number, r: number, a0: number, varv: number, rakt: P3[], tj: number) => {
    const p: P3[] = [...rakt], k = n(18, 7)
    for (let i = 0; i <= k; i++) { const t = i / k, a = a0 + t * varv * TVA, q = r * (1 - t * 0.82); p.push(sidan(s, u + (cos(a) * q) / 2.35, h + (sin(a) * q) / 0.52)) }
    f.ror(p, (t) => tj * (1 - t * 0.45), tj > 0.015 ? n(6, 3) : n(5, 3), { yta: guld, ben: SLADE })
  }
  for (const s of [1, -1] as const) {
    // Målade fält med snirklar: ett stort S och två små
    snirkel(s, 0.3, 0.58, 0.14, -PI / 2, 1.35, [0.52, 0.47, 0.41, 0.35].map((u, i) => sidan(s, u, 0.62 - i * 0.12)), 0.017)
    snirkel(s, 0.7, 0.52, 0.14, PI / 2, 1.35, [0.52, 0.56, 0.62, 0.67].map((u, i) => sidan(s, u, 0.62 + i * 0.09)), 0.017)
    if (fin) { snirkel(s, 0.49, 0.28, 0.06, 0, -1.2, [], 0.011); snirkel(s, 0.57, 0.28, 0.06, PI, 1.2, [], 0.011); snirkel(s, 0.13, 0.66, 0.085, 0.6, 1.2, [], 0.012); snirkel(s, 0.87, 0.62, 0.085, 2.4, -1.2, [], 0.012) }
    f.klot(sidan(s, 0.52, 0.66, 0.012), [0.02, 0.05, 0.05], n(10, 5), guld, SLADE)
    f.ror(Array.from({ length: n(18, 7) }, (_, i, a = i / (n(18, 7) - 1)) => sidan(s, 0.06 + a * 0.88, 0.08)), 0.011, 4, { yta: guld, ben: SLADE })
    // Medarna slutar i en snäcka framtill
    const X = s * 0.47
    f.ror(kurva([[X, 0.16, -1.42], [X, 0.04, -1.16], [X, 0.022, -0.6], [X, 0.022, 0.5], [X, 0.06, 1.05], [X, 0.24, 1.42], [X, 0.58, 1.58], [X, 0.9, 1.46], [X, 0.95, 1.22], [X, 0.78, 1.12], [X, 0.67, 1.24], [X, 0.74, 1.32]], n(38, 14)), (t) => [0.021, 0.03 - t * 0.012], n(6, 4), { axel: [1, 0, 0], lock: 3, ben: SLADE, yta: (t) => (t < 0.5 ? ton(guld, 0.8) : guld) })
    for (const z of [-0.78, -0.05, 0.66]) {
      f.ror(kurva([[X, 0.03, z], [X + s * 0.05, 0.17, z + 0.07], [X - s * 0.02, 0.32, z], [X - s * 0.08, 0.47, z - 0.03]], n(7, 3)), (t) => 0.017 + 0.008 * sin(PI * t), n(6, 4), { ben: SLADE, yta: guld })
      if (fin) f.klot([X + s * 0.045, 0.17, z + 0.065], 0.033, 7, guld, SLADE)
    }
    // Lyktan på främre hörnet
    const L: P3 = [s * 0.6, 1.16, 0.86], lv = (hh: number[], rr: number[], y: Yta, seg = 6) => f.ror(hh.map((h): P3 => [L[0], L[1] + h, L[2]]), (t) => rr[Math.round(t * (hh.length - 1))], seg, { yta: y, ben: SLADE, axel: [1, 0, 0] })
    lv([-0.02, 0.05, 0.06, 0.075], [0.014, 0.014, 0.07, 0.07], guld); lv([0.075, 0.15, 0.225], [0.05, 0.053, 0.05], yta(0xffa850, 0.42, 20)); lv([0.225, 0.23, 0.29, 0.31, 0.34], [0.05, 0.076, 0.035, 0.012, 0.004], guld)
    if (fin) for (let k = 0; k < 4; k++) { const a = (k / 4) * TVA + PI / 4; f.ror([[L[0] + cos(a) * 0.062, L[1] + 0.07, L[2] + sin(a) * 0.062], [L[0] + cos(a) * 0.062, L[1] + 0.23, L[2] + sin(a) * 0.062]], 0.006, 4, { yta: guld, ben: SLADE }) }
    // Granris och små ljus längs relingen
    const g = n(22, 10)
    f.ror(Array.from({ length: g + 1 }, (_, i) => sidan(s, 0.08 + (i / g) * 0.74, 0.93 - 0.17 * abs(sin((i / g) * PI * 3)), 0.03)), 0.036, n(6, 3), { yta: (t, v) => ton(yta(0x1f3d22, 0.95), 0.7 + 0.6 * abs(sin(t * 90 + v * 3))), ben: SLADE, form: (t, v) => 1 + 0.35 * sin(t * 140 + v * 5), lock: 3 })
    const lj = fin ? 13 : 7
    for (let i = 0; i < lj; i++) { const t = (i + 0.5) / lj; f.klot(sidan(s, 0.08 + t * 0.74, 0.93 - 0.17 * abs(sin(t * PI * 3)), 0.07), fin ? 0.017 : 0.022, 4, yta(0xffb765, 0.5, 20), SLADE) }
    if (fin) for (const u of [0.08, 0.327, 0.573, 0.82]) f.klot(sidan(s, u, 0.86, 0.075), [0.03, 0.045, 0.045], 6, yta(0x9c0f14, 0.4), SLADE)
  }
  for (const z of [-0.78, 0.66]) f.ror([[-0.47, 0.2, z], [0.47, 0.2, z]], 0.018, 5, { yta: lader, ben: SLADE })
  f.ror([[-0.68, 0.62, 1.44], [0.68, 0.62, 1.44]], 0.024, 6, { yta: lader, ben: SLADE, lock: 3 }); f.ror([[0, 0.45, 0.75], [0, 0.55, 1.1], [0, 0.62, 1.44]], 0.022, 5, { yta: lader, ben: SLADE })
  // Sätet
  f.lada([0, 0.66, -0.14], [1.0, 0.24, 0.52], sammet, SLADE); f.ror([[0, 0.8, -0.44], [0, 1.05, -0.48], [0, 1.2, -0.52]], (t) => [0.5 - t * 0.06, 0.05], n(12, 6), { axel: [1, 0, 0], lock: 2, yta: sammet, ben: SLADE })

  // Säcken, knuten med rep, och paketen som tittar upp
  f.klot([0, 1.17, -0.8], [0.44, 0.52, 0.33], n(16, 8), (e) => ton(jute, 0.78 + 0.25 * e[1] + 0.12 * sin(e[0] * 13 + e[2] * 9)), SACK, (e) => 1 + 0.05 * sin(e[0] * 9 + e[1] * 7) + 0.04 * sin(e[2] * 11 - e[1] * 6))
  f.ror([[0, 1.55, -0.8], [0, 1.64, -0.8], [0, 1.72, -0.81], [0, 1.71, -0.81]], (t) => [[0.26, 0.2], [0.25, 0.19], [0.33, 0.26], [0.2, 0.15]][Math.round(t * 3)] as [number, number], n(16, 8), { axel: [1, 0, 0], yta: (t, v) => ton(jute, t > 0.9 ? 0.3 : 0.9 + 0.15 * sin(v * 7)), ben: SACK, form: (_t, v) => 1 + 0.06 * sin(v * 7) })
  if (fin) f.ror(Array.from({ length: 17 }, (_, i): P3 => [cos((i / 16) * TVA) * 0.265, 1.63, -0.8 + sin((i / 16) * TVA) * 0.205]), 0.016, 5, { yta: guld, ben: SACK })
  const paket = (c: P3, matt: P3, y: Yta, band: Yta, ben: number, x: P3, u: P3) => {
    f.lada(c, matt, y, ben, x, u); f.lada(c, [matt[0] + 0.006, matt[1] + 0.006, matt[2] * 0.16], band, ben, x, u)
    if (fin) { f.lada(c, [matt[0] * 0.16, matt[1] + 0.007, matt[2] + 0.007], band, ben, x, u); const k = matt[1] / 2 + 0.02, l = hypot(...u) || 1; for (const s of [-1, 1]) f.klot([c[0] + (u[0] / l) * k + x[0] * s * 0.03, c[1] + (u[1] / l) * k, c[2] + (u[2] / l) * k + x[2] * s * 0.03], [0.034, 0.018, 0.022], 5, band, ben) }
  }
  const gron = yta(0x1d5a37, 0.5), bla = yta(0x274a7c, 0.5), vit = yta(0xe4ddcd, 0.6), gul = yta(0xcf9a2f, 0.4), brun = yta(0x9a7648, 0.75), rodp = yta(0xa3161c, 0.5)
  paket([0.12, 1.83, -0.74], [0.26, 0.22, 0.24], gron, rodp, SACK, [0.95, 0.12, 0.3], [-0.12, 1, 0.1]); paket([-0.15, 1.8, -0.82], [0.22, 0.3, 0.2], vit, rodp, SACK, [0.9, -0.2, -0.35], [0.22, 1, 0.05])
  paket([0.02, 1.86, -0.95], [0.3, 0.16, 0.18], bla, gul, SACK, [1, 0.25, 0.1], [-0.25, 1, -0.2]); paket([0.33, 0.78, 0.4], [0.22, 0.22, 0.24], brun, rodp, SLADE, [0.96, 0, 0.25], [0, 1, 0]); paket([-0.32, 0.75, 0.42], [0.26, 0.17, 0.2], rodp, gul, SLADE, [0.95, 0, -0.3], [0, 1, 0])
  if (fin) { // En polkagriskäpp och en nalle
    f.ror(kurva([[-0.02, 1.7, -0.62], [-0.03, 2.02, -0.6], [-0.02, 2.12, -0.58], [0.05, 2.15, -0.56], [0.1, 2.08, -0.55]], n(18)), 0.021, 6, { yta: (t) => (Math.floor(t * 13) % 2 ? pals : rodp), ben: SACK, lock: 3 })
    f.klot([-0.3, 1.8, -0.72], 0.085, 9, brun, SACK); for (const s of [1, -1]) f.klot([-0.3 + s * 0.06, 1.87, -0.72], 0.033, 6, brun, SACK)
    f.klot([-0.3, 1.785, -0.64], [0.036, 0.03, 0.03], 6, ton(brun, 1.7), SACK); for (const s of [1, -1]) f.klot([-0.3 + s * 0.03, 1.82, -0.645], 0.01, 4, svart, SACK)
  }

  // Tomten: magen, bältet, pälskanterna
  const fz = (y: number) => kurvtal([0.24, 0.27, 0.275, 0.21, 0.13, 0.07], (y - 0.82) / 0.62)
  f.ror(kurva([[0, 0.78, -0.1], [0, 0.9, -0.08], [0, 1.03, -0.06], [0, 1.16, -0.08], [0, 1.28, -0.1], [0, 1.39, -0.1], [0, 1.46, -0.08]], n(12, 6)), (t) => [kurvtal([0.3, 0.335, 0.345, 0.325, 0.295, 0.235, 0.1], t), kurvtal([0.31, 0.345, 0.345, 0.3, 0.245, 0.195, 0.1], t)], n(20, 9), { axel: [1, 0, 0], ben: BAL, yta: (t, v) => ton(rod, 0.9 + 0.12 * sin(v * 6 + t * 5)) })
  f.ror([[0, 1.03, -0.06], [0, 1.025, -0.06], [0, 0.955, -0.07], [0, 0.95, -0.07]], (t) => [[0.34, 0.34], [0.356, 0.358], [0.354, 0.36], [0.335, 0.34]][Math.round(t * 3)] as [number, number], n(20, 9), { axel: [1, 0, 0], ben: BAL, yta: svart })
  f.lada([0, 0.99, 0.3], [0.13, 0.1, 0.02], guld, BAL); if (fin) f.lada([0, 0.99, 0.306], [0.075, 0.05, 0.02], svart, BAL)
  f.ror(kurva([[0, 1.4, fz(1.4) - 0.01], [0, 1.28, fz(1.28) - 0.0], [0, 1.16, fz(1.16)], [0, 1.05, fz(1.05) + 0.02]], n(6, 3)), [0.045, 0.02], n(7, 4), { axel: [1, 0, 0], yta: pals, ben: BAL, form: (t, v) => 1 + 0.1 * sin(t * 60 + v * 3) })
  f.ror([[0, 1.36, -0.09], [0, 1.4, -0.085], [0, 1.45, -0.075], [0, 1.48, -0.07]], (t) => { const r = [0.225, 0.25, 0.21, 0.14][Math.round(t * 3)]; return [r, r * 0.86] }, n(16, 8), { axel: [1, 0, 0], yta: (_t, v) => ton(pals, 0.9 + 0.1 * sin(v * 9)), ben: BAL })
  // Fäll över knäna
  f.ror(kurva([[0, 0.84, 0.08], [0, 0.93, 0.26], [0, 0.88, 0.46], [0, 0.78, 0.6], [0, 0.7, 0.64]], n(9, 4)), (t) => [kurvtal([0.36, 0.39, 0.38, 0.35, 0.31], t), kurvtal([0.08, 0.12, 0.11, 0.07, 0.04], t)], n(14, 7), { axel: [1, 0, 0], ben: SLADE, lock: 2, yta: (t, v) => (t > 0.86 || t < 0.1 ? pals : ton(yta(0x1d4a33, 0.96), 0.85 + 0.2 * sin(v * 8 + t * 9))), form: (t, v) => 1 + 0.05 * cos(v * 2) * sin(PI * t) })
  f.flytta(NHALS, HALS, HK)
  huvudform(f, { huvud: HUV, luva: LUVA, topp: TOPP, skagg: SKAGG, ogon: OGON, kant: (k) => ton(pals, k), langt: 1.75, ut: 0.062 })
  f.flytta()
  for (const s of [1, -1] as const) {
    const a = OARM + (s > 0 ? 0 : 2), x = AX * s
    f.ror(kurva([[x * 0.72, 1.38, -0.1], [x * 0.96, 1.31, -0.1], [x, 1.18, -0.1], [x, 1.04, -0.1], [x, 0.93, -0.1], [x, 0.84, -0.1]], n(9, 5)), (t) => kurvtal([0.09, 0.105, 0.1, 0.088, 0.085, 0.09], t), n(12, 6), { lock: 1, axel: [1, 0, 0], ben: (_, p) => (p[1] > 1.27 ? [a, BAL, steg(1.27, 1.37, p[1]) * 0.7] : [a, a + 1, steg(1.1, 0.98, p[1])]), yta: (t, v) => ton(rod, 0.88 + 0.14 * sin(v * 3 + t * 8)) })
    f.ror([[x, 0.88, -0.1], [x, 0.87, -0.1], [x, 0.82, -0.1], [x, 0.81, -0.1]], (t) => [0.08, 0.112, 0.112, 0.05][Math.round(t * 3)], n(12, 6), { axel: [1, 0, 0], ben: a + 1, yta: (_t, v) => ton(pals, 0.92 + 0.08 * sin(v * 7)) })
    f.klot([x, 0.765, -0.095], [0.052, 0.068, 0.06], n(9, 5), lader, a + 1); if (fin) f.klot([x - s * 0.035, 0.785, -0.05], [0.022, 0.04, 0.024], 6, lader, a + 1)
    // Tömmen: från handen över framkanten till fästet
    const h: P3 = [x, 0.76, -0.07], r: P3 = [s * 0.34, 1.25, 1.12], e: P3 = [s * FASTE[0], 0.9, 1.56], k = fin ? 6 : 3
    f.ror([...Array.from({ length: k }, (_, i): P3 => { const t = i / k; return [bland(h[0], r[0], t), bland(h[1], r[1], t) - 0.1 * sin(PI * t), bland(h[2], r[2], t)] }), r, e], 0.008, fin ? 4 : 3, { yta: yta(0x2a1610, 0.6), ben: (t) => [a + 1, SLADE, min(1, (t * (k + 1)) / k)] })
  }
  return f
}

const pt = new Float64Array(6), rk = new Float64Array(3), hd = new Float64Array(6)
export class Slade {
  readonly sk = new Skelett(LED)
  readonly #tofs = new Fjader(70, 5.5, 2)
  readonly #palett = new Float32Array(24)
  #kik = 0
  #vink = 0
  #blink = 2
  constructor() { const lagg = (i: number, h: number) => { const y = yta(h).f; this.#palett.set([y[0], y[1], y[2], 0], (i - 1) * 4) }; lagg(P_LUVA, 0xab1219); lagg(P_HAR, 0xefebe3) }
  borja() { this.#tofs.borja(); this.#kik = this.#vink = 0 }
  /** kik = hur långt ut över kanten han lutar sig, -1 (höger) till 1 (vänster). vink = 0 till 1. */
  rakna(dt: number, t: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, s: number, kik: number, vink: number, skak: number) {
    const k = this.sk
    this.#kik = mot(this.#kik, kik, 1.9, dt); this.#vink = mot(this.#vink, vink, 3, dt)
    const K = this.#kik, a = abs(K), w = this.#vink, andas = sin(t * 1.5) * 0.5 + 0.5, letar = sin(t * 0.55) * 0.35, sida = K < 0 ? -1 : 1
    k.rot(SLADE, x, y, z, yaw, pitch, roll, s)
    k.hang(SACK, SLADE, skak * 0.05, 0, -roll * 0.12 + skak * 0.03, 1, 1 + skak * 0.03, 1)
    // Han lutar sig ut, håller emot i svängen och kikar ner
    k.hang(BAL, SLADE, 0.04 + a * 0.16 - pitch * 0.4 + skak * 0.03, K * 0.35, -K * 0.42 - roll * 0.35, 1, 1 + andas * 0.012, 1 + andas * 0.02, K * 0.1, 0, 0)
    k.hang(HUV, BAL, 0.02 + a * (0.5 + 0.1 * sin(t * 0.9)) - pitch * 0.3, K * (0.75 + letar) + (1 - a) * letar, -K * 0.1 + (1 - a) * sin(t * 0.7) * 0.05)
    k.punkt(HUV, TOFSEN[0] - HALS[0], TOFSEN[1] - HALS[1], TOFSEN[2] - HALS[2], pt)
    // Fartvinden pressar luvan bakåt. Fjädern får bara släpa en bit, annars vore den kvar i förra kommunen.
    const T = this.#tofs
    k.riktning(SLADE, 0, 0, -0.09, rk)
    T.folj(pt[0] + rk[0], pt[1] + rk[1], pt[2] + rk[2], dt, 0.2 * s)
    k.tillbaka(HUV, T.p[0] - pt[0], T.p[1] - pt[1], T.p[2] - pt[2], rk)
    for (const [led, f, del] of LUVLED) { const p = LED[led], X = TOFSEN[0] - p[0], Y = TOFSEN[1] - p[1], Z = TOFSEN[2] - p[2], q = del / (X * X + Y * Y + Z * Z); k.hang(led, f, (Y * rk[2] - Z * rk[1]) * q, (Z * rk[0] - X * rk[2]) * q, (X * rk[1] - Y * rk[0]) * q) }
    k.hang(SKAGG, HUV, max(-0.4, min(0.4, 0.12 - a * 0.5 + rk[1])), 0, rk[0] * 1.2 + sin(t * 3.1) * 0.03, 1.12, 1.05, 1.05)
    this.#blink -= dt; if (this.#blink < -0.14) this.#blink = 2 + (sin(t * 77) + 1) * 1.6
    k.hang(OGON, HUV, 0, 0, 0, 1, this.#blink < 0 ? 0.12 : 1, 1)
    for (let j = 0; j < 2; j++) {
      const y0 = j ? -1 : 1, A = OARM + j * 2, ute = y0 === sida ? a : 0, v = y0 === sida ? w * a : w * (1 - a)
      const gung = sin(t * 6.5 + j) * 0.012 + skak * 0.05
      // Tömmarna i båda händerna. Den yttre handen tar tag i kanten när han lutar sig ut, eller vinkar.
      let hx = y0 * 0.17, hy = 1.12 + gung, hz = 0.34
      hx = bland(hx, y0 * 0.6, ute); hy = bland(hy, 1.0, ute); hz = bland(hz, 0.2, ute)
      hx = bland(hx, y0 * (0.62 + sin(t * 8) * 0.13), v); hy = bland(hy, 1.72 - abs(sin(t * 8)) * 0.03, v); hz = bland(hz, 0.16, v)
      k.punkt(BAL, LED[A][0], LED[A][1] - LED[BAL][1], LED[A][2] - LED[BAL][2], pt); k.punkt(SLADE, hx, hy, hz, pt, 3); k.riktning(SLADE, y0 * 0.7, -0.7, -0.45, rk)
      k.boj(A, A + 1, pt, 0, pt[3], pt[4], pt[5], rk[0], rk[1], rk[2], OL * s, UL * s, s, -1, hd, j * 3)
    }
  }
  skriv(b: Float32Array, i: number, lx: number, ly: number, lz: number, lampa: number, natt: number) {
    const r = i * RADER, o = (r + LAMPA) * 4, q = (r + REGLAGE) * 4
    this.sk.skriv(b, r); b.set(this.#palett, (r + PALETT) * 4)
    b[o] = lx; b[o + 1] = ly; b[o + 2] = lz; b[o + 3] = lampa
    b[q] = 0; b[q + 1] = 0.25; b[q + 2] = 0.12 * natt; b[q + 3] = 0
  }
}
const LUVLED = [[LUVA, HUV, 0.45], [TOPP, LUVA, 0.62]] as const
