// Lampor, husnummer, slangvinda, ventilhuvar, rökrör, stolpe.
import { bas, enhet, farg, kryss, minus, plus, ton, type Nat, type V3, type V4 } from './geo'
import { rundad } from './lister'

const Y: V3 = [0, 1, 0]
const X: V3 = [1, 0, 0]
const Z: V3 = [0, 0, 1]

/** Siffror som streck i en ruta 0..0.62 x 0..1. */
const bage = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 14): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] })
const SIFFROR: Record<string, [number, number][][]> = {
  0: [bage(0.31, 0.5, 0.27, 0.47, 0, 360, 22)],
  1: [[[0.12, 0.78], [0.36, 0.97], [0.36, 0.03]]],
  2: [[...bage(0.31, 0.7, 0.26, 0.27, 165, -30), [0.04, 0.03], [0.6, 0.03]]],
  3: [[...bage(0.29, 0.74, 0.24, 0.23, 150, -80), ...bage(0.29, 0.28, 0.28, 0.25, 80, -150)]],
  4: [[[0.46, 0.03], [0.46, 0.97], [0.04, 0.3], [0.62, 0.3]]],
  5: [[[0.54, 0.97], [0.14, 0.97], [0.09, 0.55], ...bage(0.3, 0.33, 0.27, 0.3, 125, -150)]],
  6: [[...bage(0.56, 0.42, 0.51, 0.55, 88, 178, 10), ...bage(0.31, 0.31, 0.26, 0.28, 180, -180, 22)]],
  7: [[[0.04, 0.97], [0.58, 0.97], [0.22, 0.03]]],
  8: [bage(0.31, 0.74, 0.22, 0.23, -90, 270, 18), bage(0.31, 0.27, 0.27, 0.24, 90, 450, 20)],
  9: [[...bage(0.31, 0.69, 0.26, 0.28, 0, 360, 22), ...bage(0.06, 0.58, 0.51, 0.55, 0, -90, 10)]]
}
export function husnummer(plat: Nat, text: string, x: number, y: number, z: number, hojd: number, spegel: number | null) {
  const c = farg('#15171a'), d: V4 = [0.45, 0.2, 1, 0], t = 0.0065, steg = 0.15
  ;[...text].forEach((s, k) => {
    // Vid spegling måste siffrorna speglas i förväg för att läsas rätt efteråt
    const ox = x + (k - (text.length - 1) / 2) * steg * (spegel === null ? 1 : -1)
    for (const linje of SIFFROR[s] ?? []) {
      const p = linje.map(([a, b]) => [ox + (a - 0.31) * hojd * (spegel === null ? 1 : -1), y + (b - 0.5) * hojd, z] as V3)
      plat.ror(p, t, 6, c, d, true)
    }
  })
}

/** Vägglampa vid entrén: plåtkåpa ovanpå ett opalglas. Svaret är ljuskällans plats, en bit ut från väggen så att den inte bränns ut bakom lampan. */
export function entrelampa(plat: Nat, glas: Nat, x: number, y: number, z: number): V3 {
  const c = farg('#d9d8d3'), d: V4 = [0.35, 0.1, 1, 1]
  plat.lada([x, y, z], X, Y, Z, [-0.045, 0.045, -0.06, 0.09, 0, 0.018], c, d, { fas: 0.003 })
  plat.ror(rundad([[x, y + 0.05, z + 0.01], [x, y + 0.05, z + 0.05], [x, y + 0.085, z + 0.1]], 0.03), 0.009, 7, c, d)
  plat.svarv([x, y, z + 0.1], [[0.0, 0.078], [0.088, 0.078], [0.09, 0.084], [0.07, 0.1], [0.03, 0.112], [0.0, 0.114]], 20, c, d)
  glas.svarv([x, y, z + 0.1], [[0.0, -0.085], [0.03, -0.082], [0.05, -0.06], [0.055, -0.02], [0.055, 0.04], [0.045, 0.078]], 18, [1, 1, 1], [1, 0, 0, 0])
  return [x, y - 0.12, z + 1.5]
}

/** Stallampa vid garaget: svanhals och skärm i grå plåt. */
export function garagelampa(plat: Nat, glas: Nat, x: number, y: number, z: number): V3 {
  const c = farg('#6d7173'), d: V4 = [0.42, 0.55, 1, 1], zz = z + 0.24
  plat.svarv([x, y + 0.16, z], [[0, 0.02], [0.04, 0.018], [0.045, 0]].reverse() as [number, number][], 14, c, d, [X, Z, [0, -1, 0]])
  plat.ror(rundad([[x, y + 0.16, z], [x, y + 0.16, z + 0.05], [x, y + 0.26, z + 0.16], [x, y + 0.24, zz], [x, y + 0.13, zz]], 0.07, 6), 0.01, 8, c, d)
  const ytter: [number, number][] = [[0.13, 0], [0.128, 0.012], [0.105, 0.045], [0.06, 0.085], [0.032, 0.1], [0.028, 0.15], [0, 0.155]], inner = ytter.slice(0, 5).map(([r, h]) => [Math.max(0, r - 0.004), h - 0.002] as [number, number])
  plat.svarv([x, y, zz], ytter, 22, c, d)
  plat.svarv([x, y, zz], [...inner.reverse()].map(([r, h]) => [r, h]) as [number, number][], 22, farg('#e4e2dc'), [0.5, 0, 0.8, 0])
  glas.svarv([x, y, zz], [[0, -0.012], [0.022, -0.008], [0.036, 0.012], [0.036, 0.03], [0.02, 0.06], [0.014, 0.09]], 14, [1, 1, 1], [0.9, 0, 0, 0])
  return [x, y - 0.06, zz + 0.02]
}

/** Vit kruka med vita blommor på uteplatsens bord. */
export function blomkruka(plat: Nat, o: V3, rnd: () => number) {
  const d: V4 = [0.45, 0, 1, 0], blad: V4 = [0.6, 0, 0.75, 0]
  plat.svarv(o, [[0, 0.004], [0.047, 0], [0.066, 0.095], [0.07, 0.097], [0.07, 0.108], [0.061, 0.108], [0.058, 0.09], [0, 0.088]], 18, farg('#dad8d1'), d)
  const T = plus(o, Y, 0.09)
  for (let k = 0; k < 34; k++) {
    const a = k * 2.4 + rnd() * 0.5, lut = 0.35 + rnd() * 1.05, L = 0.075 + rnd() * 0.05, u: V3 = [Math.cos(a) * Math.sin(lut), Math.cos(lut), Math.sin(a) * Math.sin(lut)], s = enhet(kryss(u, Y)), P = (t: number, b: number) => plus(plus(plus(T, u, L * t), s, b), Y, -0.05 * t * t * lut)
    const q = [P(0.15, 0), P(0.6, -0.021), P(1, 0), P(0.6, 0.021)], n = enhet(kryss(minus(q[1], q[0]), minus(q[2], q[0]))), f = farg(['#4d6b2c', '#5f7f36', '#3d5a2a'][k % 3], 0.8 + rnd() * 0.5), m: V3 = [-n[0], -n[1], -n[2]]
    plat.yta(q, n, s, u, f, blad); plat.yta(q, m, s, u, f, blad)
  }
  for (let k = 0; k < 11; k++) {
    const a = k * 2.4 + rnd(), r = 0.02 + 0.055 * Math.sqrt(k / 11), p: V3 = [T[0] + Math.cos(a) * r, T[1] + 0.125 - r * 0.55 + rnd() * 0.015, T[2] + Math.sin(a) * r], b = 0.017 + rnd() * 0.008
    plat.svarv(p, [[0, -b * 0.7], [b * 0.8, -b * 0.35], [b, b * 0.1], [b * 0.6, b * 0.6], [0, b * 0.75]], 7, farg('#f1efe6', 0.9 + rnd() * 0.1), [0.7, 0, 0.95, 0])
  }
}

/** Grön slangvinda på fot, som i drönarfotot. */
export function slangvinda(plat: Nat, x: number, y: number) {
  const g = farg('#2f9a80'), m = farg('#1d6f5c'), s = farg('#1b1d1e'), d: V4 = [0.38, 0, 1, 1], z = 0.17
  plat.ror([[x, 0.02, z], [x, y - 0.18, z]], 0.026, 12, g, d)
  plat.svarv([x, 0, z], [[0.17, 0], [0.17, 0.012], [0.15, 0.024], [0.05, 0.034], [0.026, 0.07]], 24, m, d)
  // Kåpa med rundade hörn
  const P = bas([x, y, z], X, Y, Z), n = 20
  plat.rutnat(n, 7, (i, j) => {
    const a = (-(i % n) / n) * Math.PI * 2, e = (j / 7 - 0.5) * Math.PI, q = Math.cos(e) ** 0.35, u = (v: number) => Math.sign(v) * Math.abs(v) ** 0.45
    return P(u(Math.cos(a)) * 0.125 * q, Math.sign(Math.sin(e)) * Math.abs(Math.sin(e)) ** 0.7 * 0.22, u(Math.sin(a)) * 0.095 * q)
  }, g, d, false, true)
  plat.lada(P(0, 0, 0), X, Y, Z, [-0.09, 0.09, 0.05, 0.075, 0.08, 0.1], m, d, { fas: 0.004 })
  plat.lada(P(0, 0, 0), X, Y, Z, [-0.085, 0.085, -0.13, -0.115, 0.082, 0.099], s, d)
  // Slang på golvet
  const slang: V3[] = []
  for (let i = 0; i <= 44; i++) { const a = i * 0.36, r = 0.15 + i * 0.0014; slang.push([x + 0.04 + Math.cos(a) * r, 0.03 + (i % 9) * 0.0015 + i * 0.0006, z + 0.12 + Math.sin(a) * r]) }
  slang.push([x + 0.1, 0.25, z + 0.06], [x + 0.06, y - 0.2, z + 0.03])
  plat.ror(rundad(slang, 0.05, 2), 0.008, 6, farg('#2b6a58'), [0.5, 0, 0.8, 0])
}

/** Röd ventilationshuv av plåt. mitt = punkt på takytan, framsidan mot takfoten. */
export function ventilhuv(plat: Nat, mitt: V3, upp: V3, sida: V3, tan: number, c: V3) {
  const ut: V3 = [-upp[0], 0, -upp[2]], P = bas(mitt, sida, Y, ut), d: V4 = [0.3, 0, 1, 1], t = 0.4 - 0.13 * tan
  plat.lada(P(0, 0, 0), sida, Y, ut, [-0.115, 0.115, -0.25, t - 0.13, -0.12, 0.12], c, d, { utan: 'yY' })
  // Mörk springa och överhängande kåpa
  plat.lada(P(0, 0, 0), sida, Y, ut, [-0.1, 0.1, t - 0.14, t - 0.1, -0.105, 0.105], farg('#220c0a'), [0.9, 0, 0.3, 0])
  plat.lada(P(0, 0, 0), sida, Y, ut, [-0.15, 0.15, t - 0.115, t, -0.155, 0.155], c, d, { utan: 'Y' })
  plat.yta([P(-0.155, t, -0.16), P(0.155, t, -0.16), P(0.155, t, 0.16), P(-0.155, t, 0.16)], Y, sida, ut, farg('#c58578'), [0.22, 0, 1, 1])
  plat.lada(P(0, 0, 0), sida, Y, ut, [-0.155, 0.155, t - 0.012, t - 0.0005, -0.16, 0.16], c, d, { utan: 'Y' })
  return P(0, t, 0)
}

/** Avluftningsrör genom taket. */
export function avluftning(plat: Nat, fot: V3, n: V3, c: V3) {
  const d: V4 = [0.42, 0, 1, 0.6]
  plat.ror([plus(fot, n, -0.02), plus(fot, n, 0.05), plus(fot, [0, 1, 0], 0.16)], (k) => [0.085, 0.07, 0.055][k], 14, c, d)
  plat.ror([plus(fot, Y, 0.15), plus(fot, Y, 0.22)], 0.068, 14, c, d)
  plat.svarv(plus(fot, Y, 0.18), [[0, 0], [0.06, 0.0]], 14, farg('#1a0706'), [0.9, 0, 0.3, 0])
  plat.ror([plus(fot, Y, 0.22), plus(fot, Y, 0.18)], 0.058, 14, farg('#3a100c'), [0.8, 0, 0.4, 0])
}

/** Svart rökrör med hatt och grå plåt i taket. */
export function rokror(plat: Nat, fot: V3, topp: number, n: V3, u: V3, v: V3) {
  const s = farg('#1b1c1e'), d: V4 = [0.5, 0.35, 1, 0.8], P = bas(fot, u, v, n)
  plat.yta([P(-0.27, -0.3, 0.03), P(0.27, -0.3, 0.03), P(0.27, 0.24, 0.045), P(-0.27, 0.24, 0.045)], n, u, v, farg('#a3a49f'), [0.55, 0.5, 1, 1])
  plat.lada(fot, u, v, n, [-0.27, 0.27, -0.31, -0.3, -0.03, 0.03], farg('#8b8c88'), [0.55, 0.5, 1, 1])
  plat.svarv(fot, [[0.17, -0.02], [0.12, 0.12], [0.1, 0.2]], 18, s, d)
  plat.ror([[fot[0], fot[1] + 0.1, fot[2]], [fot[0], topp - 0.12, fot[2]]], 0.088, 18, s, d)
  plat.svarv([fot[0], topp, fot[2]], [[0.09, -0.12], [0.118, -0.1], [0.12, -0.02], [0.105, 0], [0, 0.012]], 18, farg('#4b4e50'), d)
}

/** Svart stolpe på plint av betong. */
export function stolpe(tra: Nat, betong: Nat, x: number, z: number, sida: number, topp: number, c: V3, sockel: V3, r: number) {
  const s = sida / 2, p = 0.1
  tra.lada([x, 0, z], X, Y, Z, [-s, s, 0.17, topp, -s, s], c, [0.3, 0.1, 1, r], { fas: 0.004 })
  const B = bas([x, 0, z], X, Y, Z), q = p + 0.02, h = 0.17, D: V4 = [0, 0, 0.9, 0.5]
  for (const [a, b, n] of [[-1, 1, Z], [1, 1, X], [1, -1, [0, 0, -1]], [-1, -1, [-1, 0, 0]]] as [number, number, V3][]) {
    const e: V3 = n === Z || n[2] ? X : Z, [a2, b2] = n[2] ? [-a, b] : [a, -b]
    betong.yta([B(a * q, -0.05, b * q), B(a2 * q, -0.05, b2 * q), B(a2 * p, h, b2 * p), B(a * p, h, b * p)], n, e, Y, sockel, D)
  }
  betong.yta([B(-p, h, -p), B(p, h, -p), B(p, h, p), B(-p, h, p)], Y, X, Z, sockel, D)
}

/** Parabolantenn på gaveln, riktad åt söder till. */
export function parabol(plat: Nat, faste: V3, ut: V3, c: V3) {
  const s = farg('#2b2d30'), d: V4 = [0.45, 0.2, 1, 0.6], n = 26
  const mitt = plus(plus(faste, ut, 0.42), Y, 0.1), sikt: V3 = [ut[0] * 0.8, 0.42, -0.55], l = Math.hypot(...sikt), a: V3 = [sikt[0] / l, sikt[1] / l, sikt[2] / l]
  const e1: V3 = [a[2] / Math.hypot(a[0], a[2]), 0, -a[0] / Math.hypot(a[0], a[2])], e2: V3 = [a[1] * e1[2], a[2] * e1[0] - a[0] * e1[2], -a[1] * e1[0]], P = bas(mitt, e1, a, e2)
  for (const v of [false, true]) plat.rutnat(n, 4, (i, j) => { const w = (i / n) * Math.PI * 2, r = (j / 4) * 0.4; return P(Math.cos(w) * r, r * r * 0.32 + (v ? 0 : -0.006), Math.sin(w) * r) }, c, d, v, true)
  plat.ror([faste, plus(faste, ut, 0.2), plus(plus(faste, ut, 0.24), Y, 0.06), plus(mitt, a, -0.02)], 0.022, 8, s, d)
  plat.ror([P(0, 0.03, 0.36), P(0, 0.42, 0.2), P(0, 0.5, 0.02)], 0.012, 6, s, d)
  plat.svarv(P(0, 0.47, 0), [[0, 0], [0.03, 0], [0.03, 0.09], [0, 0.09]], 10, farg('#e6e6e2'), d, [e1, a, e2])
}

/** Vitt insynsskydd av glesa liggande brädor rakt ut från baksidans hörn: sänks ett steg längst ut. Benen går ner till marken, som faller två decimeter. */
export function insynsskydd(tra: Nat, x: number, z0: number, zSteg: number, z1: number, topp: [number, number], c: V3, rnd: () => number) {
  for (const [a, b, t] of [[z0, zSteg, topp[0]], [zSteg, z1, topp[1]]]) for (let y = t - 0.085; y > -0.12; y -= 0.1) tra.lada([x, 0, 0], X, Z, Y, [-0.011, 0.011, b + 0.004, a - 0.004, y, y + 0.085], ton(c, 0.93 + rnd() * 0.08), [0.3, 0.3, 0.95, 0.5], { uv0: [rnd() * 3, rnd() * 3] })
  for (const [z, t] of [[z0 - 0.04, topp[0]], [(z0 + zSteg) / 2, topp[0]], [zSteg, topp[0]], [z1 + 0.04, topp[1]]]) tra.lada([x, 0, z], X, Y, Z, [-0.075, -0.011, -0.4, t + 0.02, -0.035, 0.035], c, [0.3, 0.2, 0.95, 0.5])
}
