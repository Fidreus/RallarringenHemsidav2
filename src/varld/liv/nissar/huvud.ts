/** Huvudet med luva, hår och skägg. Samma form till nissarna och, förstorad, till tomten. Måtten är nissens: hakan på 0,45 m och tofsen på 0,70. */
import { blandyta, kurva, kurvtal, steg, yta, type Form, type P3, type Yta } from './form'

/** Platserna i paletten. */
export const P_LUVA = 1, P_ROCK = 2, P_STRUMPA = 3, P_RAND = 4, P_HAR = 5, P_VANTE = 6
export const ur = (s: number, k = 1, g = 0.97): Yta => ({ f: [k, k, k], g, s })
/** Luvans tofs i vilohållningen. */
export const TOFS: P3 = [0.084, 0.704, -0.126]

export interface Huvudval {
  huvud: number; luva: number; topp: number; skagg: number; ogon: number
  /** Utelämnas flätornas led blir det inga flätor. */
  flator?: number
  /** Luvans kant i en annan färg än luvan: vit päls på tomten. */
  kant?: (k: number) => Yta
  /** Så mycket större är skägget. */
  langt?: number
  /** Så långt ut buktar det nertill, för en rejäl mage och en tjock krage. */
  ut?: number
}

export function huvudform(f: Form, { huvud: HUVUD, luva: LUVA, topp: TOPP, skagg: SKAGG, ogon: OGON, flator: FLATOR, kant, langt = 1, ut = 0 }: Huvudval) {
  const n = (x: number, minst = 3) => f.delar(x, minst), fin = f.d > 0.6, hud = yta(0xe0a584, 0.62), rosig = yta(0xc9553f, 0.62), svart = yta(0x0b0807, 0.16)
  for (const s of [1, -1] as const) {
    // Ansiktet på den här sidan: kind, öra, öga, ögonbryn
    f.klot([s * 0.04, 0.513, 0.059], [0.027, 0.024, 0.021], n(9, 5), (e) => blandyta(hud, rosig, steg(-0.1, 0.9, e[2] * 0.8 + e[0] * s * 0.25) * 0.85), HUVUD)
    if (f.d > 0.47) f.klot([s * 0.087, 0.53, -0.004], [0.01, 0.022, 0.015], n(7, 4), blandyta(hud, rosig, 0.55), HUVUD, (e) => 1 + Math.max(0, e[1]) * 0.35)
    f.klot([s * 0.0305, 0.5415, 0.0782], [0.0108, 0.0142, 0.007], n(9, 5), svart, OGON)
    if (fin) f.klot([s * 0.0305 + 0.0035, 0.547, 0.0846], 0.003, 4, yta(0xffffff, 0.09, 20), OGON)
    if (fin) f.ror(kurva([[s * 0.015, 0.561, 0.0835], [s * 0.031, 0.567, 0.081], [s * 0.048, 0.56, 0.0705]], n(5)), (t) => [0.0062 * (1 - t * 0.5), 0.0045], 5, { yta: ur(P_HAR, 0.95), ben: HUVUD, lock: 3, axel: [0, 1, 0] })
    // Flätan med rosett
    if (FLATOR !== undefined) {
      const fp = kurva([[s * 0.076, 0.522, 0.004], [s * 0.094, 0.488, 0.018], [s * 0.1, 0.445, 0.034], [s * 0.098, 0.4, 0.04]], fin ? n(16) : 3)
      f.ror(fp, (t) => 0.0155 - t * 0.004, n(8, 4), { yta: (t) => ur(P_HAR, 0.75 + 0.3 * Math.abs(Math.sin(t * Math.PI * 6))), ben: FLATOR, form: (t, v) => 0.8 + 0.34 * Math.abs(Math.sin(t * Math.PI * 6 + (Math.cos(v) > 0 ? 0 : 0.5))) })
      if (fin) f.klot([s * 0.098, 0.393, 0.04], [0.019, 0.009, 0.011], n(6, 4), ur(P_LUVA), FLATOR); f.klot([s * 0.098, 0.375, 0.041], [0.011, 0.02, 0.011], n(6, 4), ur(P_HAR), FLATOR)
    }
    // Mustaschen följer skägget
    f.ror(kurva([[s * 0.002, 0.509, 0.092], [s * 0.022, 0.506, 0.09], [s * 0.043, 0.496, 0.078], [s * 0.056, 0.499, 0.066]], fin ? n(6) : 2), (t) => kurvtal([0.009, 0.0125, 0.009, 0.002], t), n(7, 4), { yta: ur(P_HAR, 1.08), ben: SKAGG, lock: 3 })
  }
  // Huvudet: rund haka, lite plattare bak, röda kinder
  f.klot([0, 0.53, 0.002], [0.086, 0.091, 0.082], n(20, 8), (e) => blandyta(hud, rosig, 0.5 * steg(0.75, 0.97, e[0] * 0.55 * Math.sign(e[0]) + e[2] * 0.75 - e[1] * 0.18)), HUVUD, (e) => 1 - Math.max(0, -e[1]) ** 3 * 0.1)
  f.klot([0, 0.523, 0.089], [0.0165, 0.0155, 0.0165], n(9, 5), blandyta(hud, rosig, 0.6), HUVUD)
  if (fin) f.ror(kurva([[-0.021, 0.496, 0.0775], [0, 0.488, 0.0835], [0.021, 0.496, 0.0775]], n(6, 3)), (t) => 0.0036 * Math.sin(Math.PI * (0.15 + t * 0.7)), 4, { yta: yta(0x5e1a17, 0.6), ben: HUVUD, lock: 3 })
  // Håret i nacken och en lugg under luvan
  f.klot([0, 0.528, -0.014], [0.09, 0.084, 0.081], n(14, 7), ur(P_HAR, 0.8), HUVUD, (e) => (e[2] > 0.15 || e[1] < -0.72 ? 0.86 : 1))
  if (fin) for (let k = -2; k <= 2; k++) f.ror(kurva([[k * 0.02, 0.6, 0.066 - k * k * 0.004], [k * 0.021 + 0.004, 0.582, 0.081 - k * k * 0.005], [k * 0.022 + 0.009, 0.567, 0.0815 - k * k * 0.0055]], 3), (t) => [0.012 * (1 - t * 0.75), 0.006], 5, { yta: ur(P_HAR, 1), ben: HUVUD, lock: 2, axel: [1, 0, 0] })
  // Luvan: rullad kant, veck, och en topp som viker sig bakåt
  const lp = kurva([[0, 0.577, 0], [0, 0.618, -0.007], [0, 0.662, -0.017], [0.007, 0.702, -0.034], [0.026, 0.731, -0.062], [0.053, 0.732, -0.093], [0.078, 0.712, -0.119]], n(14, 6))
  f.ror(lp, (t) => kurvtal([0.093, 0.082, 0.064, 0.047, 0.033, 0.021, 0.01], t), n(18, 7), {
    axel: [1, 0, 0], ben: (t) => (t < 0.24 ? [HUVUD, LUVA, steg(0.04, 0.24, t)] : [LUVA, TOPP, steg(0.38, 0.62, t)]),
    yta: (t, v) => ur(P_LUVA, 0.92 + 0.14 * Math.sin(v * 3 + t * 9)), form: (t, v) => 1 + 0.045 * Math.sin(v * 3 + t * 9) * steg(0.1, 0.4, t) + 0.03 * Math.sin(t * 34) * steg(0.3, 0.6, t)
  })
  f.ror(fin ? [[0, 0.5665, 0.003], [0, 0.5705, 0.002], [0, 0.584, 0], [0, 0.598, -0.003], [0, 0.601, -0.004]] : [[0, 0.566, 0.003], [0, 0.584, 0], [0, 0.601, -0.004]], (t) => { const r = (fin ? [0.088, 0.099, 0.104, 0.098, 0.088] : [0.092, 0.106, 0.09])[Math.round(t * (fin ? 4 : 2))]; return [r, r * 0.97] }, n(20, 8), { axel: [1, 0, 0], ben: HUVUD, yta: (_t, v) => (kant ?? ((k) => ur(P_LUVA, k * 0.72)))(0.94 + 0.12 * Math.sin(v * 20)) })
  f.klot(TOFS, 0.026, n(11, 5), (e) => ({ ...yta(0xe9e3d6, 0.98), f: [0.78 + e[1] * 0.12, 0.74 + e[1] * 0.12, 0.66 + e[1] * 0.12] }), TOPP, (e) => 1 + 0.12 * Math.sin(e[0] * 23 + e[1] * 17) * Math.cos(e[2] * 21))
  // Skägget: brett över hakan, spetsigt längst ner
  f.ror(kurva([[0, 0.512, 0.062], [0, 0.492, 0.07 + ut * 0.25], [0, 0.462, 0.08 + ut * 0.75], [0, 0.462 - 0.034 * langt, 0.09 + ut], [0, 0.462 - 0.069 * langt, 0.096 + ut * 1.15], [0, 0.462 - 0.096 * langt, 0.096 + ut * 1.2]], n(9, 4)), (t) => [kurvtal([0.05, 0.066, 0.063, 0.05, 0.03, 0.005], t) * (1 + ut * 5 * t), kurvtal([0.012, 0.027, 0.033, 0.03, 0.02, 0.004], t) * (1 + ut * 9 * Math.sin(Math.PI * t))], n(16, 7), {
    axel: [1, 0, 0], lock: 2, ben: SKAGG, form: (t, v) => 1 + 0.07 * Math.sin(v * 8 + t * 7), yta: (t, v) => ur(P_HAR, 0.86 + 0.16 * Math.sin(v * 8 + t * 7) + 0.12 * t)
  })
}
