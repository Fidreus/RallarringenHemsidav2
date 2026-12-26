// Fronten på Model 3 Highland Performance, uppmätt i flera foton på samma bilmodell. Körs av bilar_fin.mjs.
// Bilens egna mått: x i sidled, y uppåt, z framåt, i meter. Ena halvan beskrivs och speglas.
//   boj(hog)    räknar ut hur huvens framkant, lyktorna och skärmarna flyttas till de uppmätta linjerna. Samma flytt används på alla delar, så springor och glas följer plåten.
//   front(...)  tar bort den gamla stötfångaren under nosvecket och bygger en ny: skarpt veck, plan panel, hylla, fickor i hörnen, luftintag och läpp.
import { HOJD, NYFOG } from './bilar_huv.mjs'
import { kurva, mjuk } from './bilar_matt.mjs'

const AXEL = 1.4375, NAV = 0.3365
const SVART = [16, 16, 16, 230], PLAST = [26, 26, 27, 120], RIBBA = [17, 17, 18, 235], HAL = [5, 5, 5, 245]

const smin = (a, b, w) => { const h = Math.max(0, 1 - Math.abs(a - b) / w); return Math.min(a, b) - (h * h * w) / 4 }
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l) }
const kryss = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
// --- Måtten ------------------------------------------------------------------------------------------------------------------------------
/** Nosveckets linje uppifrån: nästan rak ut till lyktorna, sedan runt hörnet och bak till hjulhuset. */
const PLAN = [[0, 2.303], [0.1, 2.302], [0.2, 2.298], [0.3, 2.288], [0.4, 2.266], [0.5, 2.224], [0.6, 2.156], [0.7, 2.067], [0.78, 1.978], [0.835, 1.902], [0.868, 1.843], [0.888, 1.785], [0.898, 1.73], [0.903, 1.67], [0.905, 1.6], [0.905, 1.5]]
const BAS = (() => {
  const Q = [[-PLAN[1][0], PLAN[1][1]], ...PLAN, [0.905, 1.4]], ut = []
  for (let i = 1; i < Q.length - 2; i++) for (let k = 0; k < 24; k++) { const t = k / 24, [a, b, c, d] = [Q[i - 1], Q[i], Q[i + 1], Q[i + 2]], f = (j) => { const la = Math.hypot(b[0] - a[0], b[1] - a[1]), lb = Math.hypot(c[0] - b[0], c[1] - b[1]), lc = Math.hypot(d[0] - c[0], d[1] - c[1]), m0 = ((c[j] - b[j]) / lb * la + (b[j] - a[j]) / la * lb) / (la + lb) * lb, m1 = ((d[j] - c[j]) / lc * lb + (c[j] - b[j]) / lb * lc) / (lb + lc) * lb, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[j] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[j] + (t3 - t2) * m1 }; ut.push([f(0), f(1)]) }
  const S = [0]; for (let i = 1; i < ut.length; i++) S.push(S[i - 1] + Math.hypot(ut[i][0] - ut[i - 1][0], ut[i][1] - ut[i - 1][1]))
  const L = S.at(-1), N = 1200, P = [], j = { i: 0 }
  for (let k = 0; k <= N; k++) { const s = (L * k) / N; while (j.i < S.length - 2 && S[j.i + 1] < s) j.i++; const t = (s - S[j.i]) / (S[j.i + 1] - S[j.i]); P.push([ut[j.i][0] + (ut[j.i + 1][0] - ut[j.i][0]) * t, ut[j.i][1] + (ut[j.i + 1][1] - ut[j.i][1]) * t]) }
  const n = P.map((_, k) => { const a = P[Math.max(0, k - 14)], b = P[Math.min(N, k + 14)]; return k < 14 ? norm([(-(P[k + 14][1] - P[0][1]) * k) / 14, P[k + 14][0]]) : norm([-(b[1] - a[1]), b[0] - a[0]]) })
  return { L, N, P, n }
})()
const bas = (s) => { const u = (Math.max(0, Math.min(BAS.L, s)) / BAS.L) * BAS.N, i = Math.min(BAS.N - 1, Math.floor(u)), t = u - i, m = (A, c) => A[i][c] + (A[i + 1][c] - A[i][c]) * t; return [m(BAS.P, 0), m(BAS.P, 1), m(BAS.n, 0), m(BAS.n, 1)] }
const vid = (x) => { let a = 0, b = BAS.N; while (b - a > 1) { const m = (a + b) >> 1; if (BAS.P[m][0] < x) a = m; else b = m } return ((a + (x - BAS.P[a][0]) / (BAS.P[b][0] - BAS.P[a][0] || 1)) / BAS.N) * BAS.L }
/** Närmaste ställe på linjen och hur långt utanför den punkten ligger. */
const fot = (x, z) => { let bast = 1e9, k = 0; for (let i = 0; i <= BAS.N; i++) { const d = (BAS.P[i][0] - x) ** 2 + (BAS.P[i][1] - z) ** 2; if (d < bast) { bast = d; k = i } } return [(k / BAS.N) * BAS.L, (x - BAS.P[k][0]) * BAS.n[k][0] + (z - BAS.P[k][1]) * BAS.n[k][1]] }
const tab = (...P) => kurva(P.map(([x, y]) => [vid(x), y]))
const lage = (s, y, o) => { const [x, z, a, b] = bas(s); return [x + a * o, y, z + b * o] }

const YVECK = tab([0, 0.576], [0.2, 0.579], [0.4, 0.584], [0.55, 0.589], [0.7, 0.597], [0.8, 0.608], [0.87, 0.619], [0.9, 0.626]) // nosvecket
const YGROP = tab([0, 0.401], [0.2, 0.404], [0.4, 0.411], [0.59, 0.428], [0.69, 0.438], [0.78, 0.448], [0.9, 0.455]) // där panelen slutar och hyllan börjar
const YHYLLA = tab([0, 0.339], [0.2, 0.341], [0.4, 0.347], [0.49, 0.356], [0.57, 0.371], [0.654, 0.395], [0.735, 0.421], [0.79, 0.44], [0.9, 0.449]) // hyllans framkant
const YNER = tab([0, 0.328], [0.2, 0.325], [0.34, 0.324], [0.433, 0.322], [0.495, 0.314], [0.528, 0.292], [0.552, 0.268], [0.59, 0.24], [0.625, 0.216], [0.7, 0.206], [0.8, 0.197], [0.866, 0.189], [0.9, 0.185]) // plåtens nederkant: intagets överkant och sneda ände
const GROP = tab([0, 0.018], [0.45, 0.017], [0.6, 0.013], [0.7, 0.008], [0.8, 0.005], [0.9, 0.005]), UT = tab([0, 0.013], [0.4, 0.012], [0.5, 0.015], [0.58, 0.018], [0.65, 0.012], [0.735, 0.004], [0.79, -0.002], [0.9, -0.004]) // panelens inbuktning och hur långt hyllan sticker ut
const UNDER = tab([0, 0.9], [0.4, 0.8], [0.48, 0.5], [0.55, 0.36], [0.62, 0.25], [0.9, 0.25])
const LUT = tab([0, 1.24], [0.4, 1.2], [0.5, 1.05], [0.6, 0.78], [0.7, 0.55], [0.78, 0.5], [0.84, 0.56], [0.88, 0.6], [0.905, 0.5]) // hur ytan ovanför vecket lutar
const RUND = tab([0, 0.01], [0.7, 0.01], [0.78, 0.013], [0.82, 0.022], [0.86, 0.05], [0.89, 0.08], [0.905, 0.1]) // vecket är skarpt fram och mjuknar först intill hjulhuset
const HJUL = kurva([[-60, 0.404], [0, 0.404], [24, 0.415], [40, 0.43], [50, 0.429], [60, 0.42], [75, 0.402], [90, 0.388], [105, 0.379]]) // hjulhusets kant från navet, i grader

/** Ytan ovanför vecket, som avstånd från noslinjen. */
const ovan = (s, y) => -LUT(s) * (y - YVECK(s))
const topp0 = (w, d) => (w / 4) * Math.exp(-((d / (1.3 * w + 0.004)) ** 2)) // rundningen får inte flytta själva vecket
/** Mittpartiet: vecket, panelen, hyllan och undersidan, hela vägen ut i fickan. */
function mitt(s, y) {
  const yv = YVECK(s), yg = YGROP(s), yh = YHYLLA(s), g = GROP(s), a = UT(s) + g, w = Math.min(0.016, RUND(s))
  if (y >= yg) { const t = (yv - y) / (yv - yg); return smin(ovan(s, y), -g * (0.75 * t + 0.25 * t * t), w) + topp0(w, y - yv) }
  return smin(-g + a * ((yg - y) / (yg - yh)) ** 1.7, -g + a - UNDER(s) * (yh - y), 0.006)
}
/** Hörnet utanför fickan står ut som en fena och går rakt ner till läppen. */
const FENA = kurva([[0.17, 0.002], [0.2, 0.006], [0.25, 0.017], [0.3, 0.028], [0.35, 0.032], [0.42, 0.0315], [0.49, 0.025], [0.56, 0.0175], [0.6, 0.0125], [0.63, 0.01]]), UTAT = tab([0, 0.012], [0.83, 0.012], [0.9, 0.004])
function horn(s, y) {
  const yv = YVECK(s), w = RUND(s), f = FENA(Math.min(y, yv)) * (1 - 0.35 * mjuk(vid(0.835), vid(0.88), s))
  return smin(ovan(s, y) + UTAT(s), y < yv ? f : f + 0.15 * (y - yv), w) + topp0(w, y - yv)
}
const X0 = 0.585, ytter = (s, y) => { const t = Math.max(0, Math.min(1, (bas(s)[0] - X0) / 0.2)), g = t * t * t * (t * (6 * t - 15) + 10); return g <= 0 ? mitt(s, y) : g >= 1 ? horn(s, y) : mitt(s, y) * (1 - g) + horn(s, y) * g }

// Fickan i (s, y): överkanten och ytterkanten, som går från hyllans spets runt hörnet nertill och upp till den skarpa spetsen
const linje = (P, n) => { const K = P.map(([x, y]) => [vid(x), y]), L = [0]; for (let i = 1; i < K.length; i++) L.push(L[i - 1] + Math.hypot(K[i][0] - K[i - 1][0], K[i][1] - K[i - 1][1])); const a = kurva(K.map((k, i) => [L[i] + 1, k[0]])), b = kurva(K.map((k, i) => [L[i] + 1, k[1]])); return Array.from({ length: n + 1 }, (_, i) => { const l = (L.at(-1) * i) / n + 1; return [a(l), b(l)] }) }
const OVER = linje([[X0, 0.443], [0.62, 0.452], [0.66, 0.463], [0.7, 0.471], [0.785, 0.481], [0.829, 0.49]], 24)
const YTTER = linje([[X0, 0.248], [0.64, 0.248], [0.7, 0.248], [0.738, 0.25], [0.757, 0.256], [0.769, 0.267], [0.78, 0.285], [0.7885, 0.31], [0.7965, 0.342], [0.8055, 0.383], [0.816, 0.433], [0.829, 0.49]], 48)
// Panelens kant i fickan: springans raka innerkant ner till ett skarpt hörn, och hyllans överkant därifrån inåt
const SPALT = linje([[0.7745, 0.284], [0.782, 0.31], [0.79, 0.34], [0.8, 0.38], [0.8085, 0.42], [0.8145, 0.45], [0.8205, 0.4883]], 24), HYLLK = linje([[X0, 0.2485], [0.633, 0.251], [0.68, 0.258], [0.73, 0.2705], [0.7745, 0.284]], 24), HORN = SPALT[0], DELA = [vid(0.7775), 0.281]
/** Avstånd till en linje, och hur långt längs den (0..1) den närmaste punkten ligger. */
const till = (L, s, y) => { let bast = 1e9, q = 0; for (let i = 0; i < L.length - 1; i++) { const [a, b] = [L[i], L[i + 1]], ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((s - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy))), d = Math.hypot(s - a[0] - t * ux, y - a[1] - t * uy); if (d < bast) { bast = d; q = (i + t) / (L.length - 1) } } return [bast, q] }
const FICKA = [...OVER, ...YTTER.slice(0, -1).reverse()], PANEL = [...OVER.filter((p) => p[0] < SPALT.at(-1)[0]), ...[...SPALT].reverse(), ...HYLLK.slice(0, -1).reverse()]
const inom = (F) => (s, y) => { let r = false; for (let i = 0, j = F.length - 1; i < F.length; j = i++) { const [a, b] = [F[i], F[j]]; if (a[1] > y !== b[1] > y && s < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) r = !r } return r }
const inne = inom(FICKA), iPanel = inom(PANEL), BRYN = 0.01 // brynet under fickans överkant
/** Avstånd till panelens kant, minus utanför den. Och till strecket mellan hyllan och springans spets, minus på springans sida. */
const tillPanel = (s, y) => (iPanel(s, y) ? 1 : -1) * Math.min(till(SPALT, s, y)[0], till(HYLLK, s, y)[0]), delning = (s, y) => { const [a, b] = [HORN, DELA], ux = b[0] - a[0], uy = b[1] - a[1], l = Math.hypot(ux, uy); return Math.min(((s - a[0]) * uy - (y - a[1]) * ux) / l, a[1] - y) }
/** Panelen i fickan rullar in i springan. */
const RULL = 0.014, panel = (s, y) => { const [d] = till(SPALT, s, y); return mitt(s, y) + 0.01 * mjuk(0.16, 0, Math.hypot(s - HORN[0], y - HORN[1])) - (d < RULL ? 0.005 * (1 - d / RULL) ** 2.4 : 0) }

// --- Flytten av det som finns kvar ----------------------------------------------------------------------------------------------------------
/** Var plåten eller glaset ligger rakt framifrån respektive från sidan. */
function traff(delar, a, b, fram) {
  const [u, v, d] = fram ? [0, 1, 2] : [2, 1, 0]; let bast = -1e9
  for (const o of delar) for (let t = 0; t < o.ix.length; t += 3) {
    const [i, j, k] = [o.ix[t] * 3, o.ix[t + 1] * 3, o.ix[t + 2] * 3], p = o.p, ya = (p[j + u] - p[i + u]) * (p[k + v] - p[i + v]) - (p[k + u] - p[i + u]) * (p[j + v] - p[i + v]); if (Math.abs(ya) < 1e-9) continue
    const e = ((a - p[i + u]) * (p[k + v] - p[i + v]) - (p[k + u] - p[i + u]) * (b - p[i + v])) / ya, f = ((p[j + u] - p[i + u]) * (b - p[i + v]) - (a - p[i + u]) * (p[j + v] - p[i + v])) / ya
    if (e < -0.02 || f < -0.02 || e + f > 1.02) continue
    bast = Math.max(bast, p[i + d] + e * (p[j + d] - p[i + d]) + f * (p[k + d] - p[i + d]))
  }
  return bast
}
/** Punkten på den nya ytan vid givet x eller z och höjd. */
const nyFram = (x, y) => { let a = 0, b = vid(0.905); for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (lage(m, y, ytter(m, y))[0] < x) a = m; else b = m } return lage(a, y, ytter(a, y)) }
const nySida = (z, y) => { let a = 0, b = BAS.L; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (lage(m, y, ytter(m, y))[2] > z) a = m; else b = m } return lage(a, y, ytter(a, y)) }
const MJUKT = 0.05, STRAMT = 0.003 // hur mjukt flytten rundas av runt en mätpunkt och hur mycket den får missa den
export function boj(nat, { Y }) {
  const skal = [nat.lack, nat.glas], F = [], T = [], M = [], C = [], par = (a, b, slapp = STRAMT, mjukt = MJUKT) => { if (!a.every((v) => Number.isFinite(v) && Math.abs(v) < 5)) throw new Error('ingen yta vid ' + a); F.push(a); M.push(slapp); C.push(mjukt); T.push(b.map((v, i) => v - a[i])); if (a[0] > 0.005) { M.push(slapp); C.push(mjukt); F.push([-a[0], a[1], a[2]]); T.push([-(b[0] - a[0]), b[1] - a[1], b[2] - a[2]]) } }
  // En punkt mitt i en springa träffar ingenting: då gäller närmaste plåt eller glas bredvid
  const zFram = (x, y) => { for (const d of [0, 0.004, 0.008, 0.012]) for (const [i, j] of d ? [[0, d], [0, -d], [d, 0], [-d, 0]] : [[0, 0]]) { const z = traff(skal, x + i, y + j, true); if (z > 1.3) return z } throw new Error(`ingen yta framifrån vid ${x} ${y}`) }
  const fram = (x, y) => [x, y, zFram(x, y)], sida = (z, y) => [traff(skal, z, y, false), y, z]
  // Överkanten: huvens framkant ut till hörnet, sedan lyktans underkant. Gammal höjd, ny höjd
  const GK = kurva([[0, 0.632], [0.15, 0.632], [0.3, 0.631], [0.385, 0.639]]), NK = kurva([[0, 0.634], [0.16, 0.637], [0.28, 0.64], [0.385, 0.65]]), GL = kurva([[0.443, 0.606], [0.5, 0.609], [0.6, 0.618], [0.7, 0.63], [0.76, 0.64], [0.8, 0.655]]), NL = kurva([[0.443, 0.616], [0.5, 0.62], [0.6, 0.628], [0.7, 0.637], [0.763, 0.646], [0.805, 0.66]])
  for (const x of [0, 0.08, 0.16, 0.24, 0.32, 0.385, 0.443, 0.5, 0.56, 0.62, 0.68, 0.74]) {
    const [g, n] = x < 0.42 ? [GK(x), NK(x)] : [GL(x), NL(x)], v = YVECK(vid(x)) + 0.004
    for (const t of [0, 0.5, 1]) { const yg = 0.583 + (g - 0.0015 - 0.583) * t, yn = v + (n - 0.0015 - v) * t; par(fram(x, yg), nyFram(x, yn)) }
  }
  // Lyktans yttre och övre kant och huvens hörn och sida: gammal x, y och ny plats. Ett tal i stället för z är hur mycket längre fram än i dag
  for (const [x, y, nx, ny, nz, d] of [[0.812, 0.69, 0.828, 0.7, 1.812], [0.819, 0.73, 0.834, 0.741, 1.735], [0.56, 0.673, 0.555, 0.692, 2.066], [0.64, 0.692, 0.64, 0.715, 1.992], [0.73, 0.715, 0.735, 0.735, 1.875], [0.485, 0.655, 0.484, 0.667, 2.126], [0.43, 0.664, 0.415, 0.666, 0, 0.016], [0.465, 0.695, 0.445, 0.694, 0, 0.012], [0.483, 0.725, 0.472, 0.724, 0, 0.01], [0, 0.69, 0, 0.69, 0, 0.004], [0.2, 0.69, 0.2, 0.69, 0, 0.006], [0.35, 0.695, 0.35, 0.697, 0, 0.01]]) par(fram(x, y), [nx, ny, nz || zFram(nx, ny) + d])
  // Hörnet bakom lyktan och skärmen ner mot hjulhuset
  for (const [z, y, k] of [[1.93, 0.6, 1], [1.93, 0.63, 1], [1.87, 0.6, 1], [1.87, 0.63, 1], [1.81, 0.6, 1], [1.81, 0.64, 1], [1.75, 0.62, 1], [1.75, 0.66, 1], [1.71, 0.65, 1], [1.77, 0.7, 0.95], [1.69, 0.71, 0.8]]) { const a = sida(z, y), b = nySida(z, y); par(a, [a[0] + (b[0] - a[0]) * k, y, z], k < 1 ? 0.02 : STRAMT, k < 1 ? 0.12 : MJUKT) }
  // Hjulhusets framkant: större öppning framåt uppåt, som på den riktiga
  for (const v of [48, 58, 68, 78, 88, 100, 112]) { const c = Math.cos((v * Math.PI) / 180), s = Math.sin((v * Math.PI) / 180), r0 = 1 / Math.hypot(c / 0.389, s / 0.377), a = sida(1.4145 + r0 * c, 0.336 + r0 * s + 0.004), k = mjuk(112, 60, v), r = r0 + (HJUL(v) - r0) * mjuk(112, 78, v); par(a, [a[0] + (Math.min(0.903, a[0] + 0.03) - a[0]) * k, NAV + r * s, AXEL + r * c]) }
  // Skärmarna höjs över hjulen, så att huven ligger i en dal mellan dem: still på huven, högst i krönet utanför fogen, nästan still ytterst
  for (const z of [0.98, 1.1, 1.26, 1.42, 1.58, 1.7]) { const f = NYFOG(z); for (const [x, k] of [[f - 0.12, 0], [f + 0.045, 1], [Math.max(0.8, f + 0.16), 0.1]]) if (z < 1.6 || k !== 0.1) par([x, Y(x, z), z], [x, Y(x, z) + 1.15 * HOJD(z) * k, z], 0.02, 0.16) }
  // Det som ska stå still
  for (const x of [0, 0.25, 0.5]) par([x, Y(x, 1.13), 1.13], [x, Y(x, 1.13), 1.13])
  for (const z of [1.98, 1.85, 1.65, 1.4]) for (const x of [0, 0.22, 0.42]) { const y = [0.735, 0.765, 0.805, 0.85][[1.98, 1.85, 1.65, 1.4].indexOf(z)]; par([x, y, z], [x, y, z]) }
  for (const [x, y, z] of [[0.86, 0.75, 1.2], [0.87, 0.6, 1.0], [0.87, 0.75, 1.0], [0.4, 0.3, 1.5], [0.4, 0.3, 1.9], [0.5, 0.5, 1.4], [0.5, 0.5, 1.75], [0, 0.4, 1.6]]) par([x, y, z], [x, y, z])
  const n = F.length, A = Array.from({ length: n + 1 }, (_, i) => Float64Array.from({ length: n + 4 }, (_, j) => (i < n && j < n ? -Math.hypot(F[i][0] - F[j][0], F[i][1] - F[j][1], F[i][2] - F[j][2], C[j]) + (i === j ? M[i] : 0) : j > n ? (i < n ? T[i][j - n - 1] : 0) : i === j ? 0 : 1)))
  for (let i = 0; i <= n; i++) { let p = i; for (let r = i + 1; r <= n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; for (let r = 0; r <= n; r++) if (r !== i) { const q = A[r][i] / A[i][i]; if (q) for (let c = i; c < n + 4; c++) A[r][c] -= q * A[i][c] } }
  const V = A.map((r, i) => [r[n + 1] / r[i], r[n + 2] / r[i], r[n + 3] / r[i]])
  const W = (x, y, z) => {
    const w = mjuk(0.86, 1.1, z); if (!w || (Math.hypot(y - NAV, z - AXEL) < 0.3435 && Math.abs(x) > 0.5)) return [x, y, z]
    const u = [...V[n]]; for (let i = 0; i < n; i++) { const r = -Math.hypot(x - F[i][0], y - F[i][1], z - F[i][2], C[i]); for (let c = 0; c < 3; c++) u[c] += V[i][c] * r }
    return [x + u[0] * w, y + u[1] * w, z + u[2] * w]
  }
  const kvar = F.map((p, i) => { const q = W(...p); return Math.hypot(...q.map((v, c) => v - p[c] - T[i][c])) * 1000 }).sort((a, b) => a - b); console.log('  flytten:', n, 'mätpunkter, avvikelse i mitten', kvar[n >> 1].toFixed(1), 'mm, störst', kvar.at(-1).toFixed(1), 'mm')
  return W
}
/** Flyttar en del. Normalen vrids med ytan. */
function flytta(o, W) {
  const e = 0.002
  for (let i = 0; i < o.p.length; i += 3) {
    const p = o.p.slice(i, i + 3); if (p[2] < 0.86) continue
    const n = o.n.slice(i, i + 3), h = Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], a = norm(kryss(n, h)), b = kryss(n, a), f = (d, k) => W(p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k), [a1, a0, b1, b0] = [f(a, e), f(a, -e), f(b, e), f(b, -e)], m = norm(kryss(a1.map((v, c) => v - a0[c]), b1.map((v, c) => v - b0[c])))
    o.p.splice(i, 3, ...W(...p)); if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.2) o.n.splice(i, 3, ...m)
  }
}

/** Lägger den gamla plåten närmast ovanför nosvecket exakt på den nya ytan, så att remsan mellan vecket och lyktorna blir slät. */
function slipa(o) {
  const plats = (i) => o.p.slice(i, i + 3).map((v) => Math.round(v * 2e4)).join(), flytt = new Map(), fore = Array.from({ length: o.p.length / 3 }, (_, i) => plats(i * 3))
  for (let i = 0; i < o.p.length; i += 3) {
    const [x, y, z] = o.p.slice(i, i + 3); if (z < 1.62 || y < 0.57 || y > 0.76) continue
    const [s, a] = fot(Math.abs(x), z), m = bas(s), d = y - YVECK(s), ut = mjuk(vid(0.76), vid(0.86), s), sg = x < 0 ? -1 : 1, n = o.n.slice(i, i + 3); let w = mjuk(0.075 + 0.05 * ut, 0.05 + 0.01 * ut, d) * mjuk(1.62, 1.72, z); if (!w) continue
    const mal = ytter(s, y); if (n[0] * sg * m[2] + n[2] * m[3] < 0.15) continue; w *= mjuk(0.035, 0.015, Math.abs(a - mal)); if (!w) continue
    const f = (u, v) => lage(u, v, ytter(u, v)), A = f(s + 0.004, y), B = f(Math.max(0, s - 0.004), y), C = f(s, y + 0.001), D = f(s, y - 0.001); if (s < 0.004) A[2] = B[2]
    let k = norm(kryss(A.map((v, c) => v - B[c]), C.map((v, c) => v - D[c]))); if (k[0] * m[2] + k[2] * m[3] < 0) k = k.map((v) => -v); k[0] *= sg; const q = lage(s, y, a + (mal - a) * w)
    flytt.set(fore[i / 3], [q[0] * sg, y, q[2]]); o.p.splice(i, 3, q[0] * sg, y, q[2]); o.n.splice(i, 3, ...norm(n.map((v, c) => v + (k[c] - v) * w)))
  }
  fore.forEach((k, i) => { const q = flytt.get(k); if (q) o.p.splice(i * 3, 3, ...q) }) // hörn på samma plats följer med
}

// --- Nät ---------------------------------------------------------------------------------------------------------------------------------
const hornpunkt = (o, p, n, c, skugga = 0) => { o.p.push(...p); o.n.push(...n); if (o.c) o.c.push(...(c ?? [255, 255, 255, 255])); if (o.uv) o.uv.push(0, skugga); return o.p.length / 3 - 1 }
/** En triangel vänd åt samma håll som sina normaler. */
const triangel = (o, a, b, c) => { const P = [a, b, c].map((i) => o.p.slice(i * 3, i * 3 + 3)), g = kryss(P[1].map((v, k) => v - P[0][k]), P[2].map((v, k) => v - P[0][k])); if (Math.hypot(...g) < 1e-10) return; const n = [0, 1, 2].map((k) => o.n[a * 3 + k] + o.n[b * 3 + k] + o.n[c * 3 + k]); o.ix.push(...(g[0] * n[0] + g[1] * n[1] + g[2] * n[2] >= 0 ? [a, b, c] : [a, c, b])) }
/** Behåller delen av nätet där f > 0 och skär trianglarna längs f = 0. Ger snittets punkter. */
function skar(o, f, med) {
  const v = Array.from({ length: o.p.length / 3 }, (_, i) => f(o.p[i * 3], o.p[i * 3 + 1], o.p[i * 3 + 2])), ny = new Map(), ix = [], snitt = []
  const pa = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (ny.has(k)) return ny.get(k); let t = v[a] / (v[a] - v[b]), l = 0, h = 1; const P = (t) => [0, 1, 2].map((c) => o.p[a * 3 + c] + (o.p[b * 3 + c] - o.p[a * 3 + c]) * t); for (let i = 0; i < 24; i++) { t = (l + h) / 2; if (f(...P(t)) > 0 === v[a] > 0) l = t; else h = t }
    const n = norm([0, 1, 2].map((c) => o.n[a * 3 + c] + (o.n[b * 3 + c] - o.n[a * 3 + c]) * t)), i = hornpunkt(o, P(t), n, o.c?.slice(a * 4, a * 4 + 4)); if (o.uv) { o.uv[i * 2] = o.uv[a * 2]; o.uv[i * 2 + 1] = o.uv[a * 2 + 1] } ny.set(k, i); return i }
  for (let t = 0; t < o.ix.length; t += 3) {
    const T = [o.ix[t], o.ix[t + 1], o.ix[t + 2]], over = T.map((i) => v[i] > 0), k = over.filter(Boolean).length
    if (k === 3 || (med && !med(T.map((i) => o.p.slice(i * 3, i * 3 + 3)), T))) { ix.push(...T); continue } if (!k) continue
    const e = over.findIndex((q) => q === (k === 1)), [a, b, c] = [T[e], T[(e + 1) % 3], T[(e + 2) % 3]], ab = pa(a, b), ca = pa(c, a); snitt.push([ab, ca]); if (k === 1) ix.push(a, ab, ca); else ix.push(ab, b, c, ab, c, ca)
  }
  o.ix = ix; return snitt
}
/** Tar bort hörn som ingen triangel använder. */
function stada(o) {
  const ny = new Map(), q = { p: [], n: [], c: o.c && [], uv: o.uv && [] }
  o.ix = o.ix.map((i) => { if (!ny.has(i)) { ny.set(i, ny.size); q.p.push(...o.p.slice(i * 3, i * 3 + 3)); q.n.push(...o.n.slice(i * 3, i * 3 + 3)); if (o.c) q.c.push(...o.c.slice(i * 4, i * 4 + 4)); if (o.uv) q.uv.push(...o.uv.slice(i * 2, i * 2 + 2)) } return ny.get(i) })
  o.p = q.p; o.n = q.n; if (o.c) o.c = q.c; if (o.uv) o.uv = q.uv
}
/** Sammanhängande bitar i ett nät: listor med trianglar och bitens mått. */
function bitar(o) {
  const n = o.p.length / 3, far = Int32Array.from({ length: n }, (_, i) => i), rot = (i) => { while (far[i] !== i) i = far[i] = far[far[i]]; return i }, H = new Map(), G = new Map()
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((c) => Math.round(o.p[i * 3 + c] * 1e4)).join(); if (H.has(k)) far[rot(i)] = rot(H.get(k)); else H.set(k, i) }
  for (let t = 0; t < o.ix.length; t += 3) { far[rot(o.ix[t])] = rot(o.ix[t + 1]); far[rot(o.ix[t + 2])] = rot(o.ix[t + 1]) }
  for (let t = 0; t < o.ix.length; t += 3) { const r = rot(o.ix[t]); let g = G.get(r); if (!g) G.set(r, (g = { t: [], a: [9, 9, 9], b: [-9, -9, -9], c: o.c?.slice(o.ix[t] * 4, o.ix[t] * 4 + 4) })); g.t.push(t); for (let q = 0; q < 3; q++) for (let c = 0; c < 3; c++) { const v = o.p[o.ix[t + q] * 3 + c]; g.a[c] = Math.min(g.a[c], v); g.b[c] = Math.max(g.b[c], v) } }
  return [...G.values()]
}
const lika = (a, b) => a && b.every((v, i) => a[i] === v)

/** Stötfångarens kant mot hjulhuset, från nosvecket upp till fogen mot skärmen: den gamla remsan byts mot en slät yta med en invikt kant. */
const vinkel = (y, z) => (Math.atan2(y - NAV, z - AXEL) * 180) / Math.PI, franHjul = (y, z) => Math.hypot(y - NAV, z - AXEL) - HJUL(vinkel(y, z)), REMSA = 0.042, FOGVINKEL = 68.8
const KANTX = kurva([[30, 0.899], [46, 0.901], [58, 0.903], [FOGVINKEL, 0.904]])
function kantremsa(o, hel, fin) {
  const snitt = skar(o, (x, y, z) => (z < 1.55 ? 1 : franHjul(y, z) - REMSA), (P, T) => P.every((p) => p[2] > 1.55) && T.every((i) => hel.has(i)))
  for (const sg of [1, -1]) {
    const K = [...new Set(snitt.flat())].map((i) => ({ i, p: o.p.slice(i * 3, i * 3 + 3), n: o.n.slice(i * 3, i * 3 + 3) })).filter((k) => k.p[0] * sg > 0.7 && k.n[0] * sg > 0.15).map((k) => ({ ...k, v: vinkel(k.p[1], k.p[2]) })).filter((k) => k.v > 34).sort((a, b) => a.v - b.v).filter((k, i, A) => !i || k.v - A[i - 1].v > 0.02), slut = K.at(-1).v, N = fin ? 8 : 3
    // Raden från punkt k ut till kanten. Mot fogen viker riktningen av, och formen går över i skärmens uppvikta kant
    const rad = (k) => { const ve = k.v + (FOGVINKEL - slut) * mjuk(46, slut, k.v), r1 = HJUL(ve), r0 = Math.hypot(k.p[1] - NAV, k.p[2] - AXEL), a = (k.v * Math.PI) / 180, lut = (k.n[1] * Math.sin(a) + k.n[2] * Math.cos(a)) / (Math.abs(k.n[0]) + 0.05), x0 = k.p[0] * sg, x1 = KANTX(ve), L = r0 - r1, m0 = Math.min(lut * L, 2.5 * (x1 - x0)), m1 = 0.9 * (x1 - x0)
      return Array.from({ length: N + 1 }, (_, j) => { const t = j / N, q = ((k.v + (ve - k.v) * (t + 0.35 * t * t * (1 - t))) * Math.PI) / 180, r = r0 + (r1 - r0) * t, h = t * t * (3 - 2 * t), jamn = (x1 - x0) * h + m0 * t * (1 - t) ** 2 - m1 * t * t * (1 - t), f = mjuk(47, slut, k.v); return [(x0 + jamn * (1 - f) + (x1 - x0) * t * t * f) * sg, NAV + r * Math.sin(q), AXEL + r * Math.cos(q)] }) }
    const G = K.map(rad), nor = (i, j) => { const u = G[Math.min(G.length - 1, i + 1)][j].map((v, c) => v - G[Math.max(0, i - 1)][j][c]), w = G[i][Math.min(N, j + 1)].map((v, c) => v - G[i][Math.max(0, j - 1)][c]), n = norm(kryss(u, w)); return n[0] * sg < 0 ? n.map((v) => -v) : n }
    let f = null; K.forEach((k, i) => {
      const r = G[i].map((p, j) => (j ? hornpunkt(o, p, norm(nor(i, j).map((v, c) => v + (k.n[c] - v) * (1 - j / N) ** 2))) : k.i)), e = G[i][N], a = Math.atan2(e[1] - NAV, e[2] - AXEL), n = [0, -Math.sin(a), -Math.cos(a)], l = [hornpunkt(o, e, n), hornpunkt(o, [e[0] - 0.035 * sg, e[1] + 0.003 * Math.sin(a), e[2] + 0.003 * Math.cos(a)], n)]
      if (f) { for (let j = 0; j < N; j++) { triangel(o, f.r[j], f.r[j + 1], r[j]); triangel(o, r[j], f.r[j + 1], r[j + 1]) } triangel(o, f.l[0], f.l[1], l[0]); triangel(o, l[0], f.l[1], l[1]) } f = { r, l }
    })
  }
}

/** Bygger om fronten. `fin` ger tätare nät (hög kvalitet). */
export function front(nat, W, fin) {
  const { lack, detalj, sno } = nat
  const skylt = new Set()
  for (const b of bitar(detalj)) if (b.a[0] > -0.3 && b.b[0] < 0.3 && b.a[1] > 0.33 && b.b[1] < 0.52 && b.a[2] > 2.2) for (const t of b.t) for (const i of detalj.ix.slice(t, t + 3)) skylt.add(i)
  const fore = [...skylt].map((i) => [i, detalj.p.slice(i * 3, i * 3 + 3), detalj.n.slice(i * 3, i * 3 + 3)]), langst = Math.max(...fore.map((f) => f[1][2]))
  for (const o of Object.values(nat)) flytta(o, W)
  for (const [i, q, n] of fore) { detalj.p.splice(i * 3, 3, q[0], q[1], q[2] < langst - 0.012 ? 2.264 : q[2] + 2.324 - langst); detalj.n.splice(i * 3, 3, ...n) }
  const hel = new Set(bitar(lack).filter((b) => b.b[2] > 2.1 && b.a[1] < 0.4 && b.b[0] - b.a[0] > 1).flatMap((b) => b.t.flatMap((t) => lack.ix.slice(t, t + 3))))
  slipa(lack); kantremsa(lack, hel, fin)
  // Mitt på bilen var stötfångarens överkant uppdragen över springan mot huven: de punkterna får samma läge som grannarna intill
  { const niva = (test) => { const H = new Map(); for (const i of hel) { const [x, y, z] = lack.p.slice(i * 3, i * 3 + 3); if (z > 2.2 && z < 2.26 && y > 0.6275 && y < 0.636 && test(Math.abs(x))) { const k = Math.round(z * 1e4); H.set(k, [...(H.get(k) ?? []), i]) } } return [...H].sort((a, b) => b[0] - a[0]).map((h) => h[1]) }
    const mitten = niva((x) => x < 0.001).filter((h) => lack.p[h[0] * 3 + 1] > 0.631), intill = niva((x) => x > 0.003 && x < 0.005); mitten.forEach((h, k) => { const g = intill[Math.min(k, intill.length - 1)][0]; for (const i of h) for (const c of [1, 2]) lack.p[i * 3 + c] = lack.p[g * 3 + c] }) }
  // 1. Det gamla under nosvecket bort. Skyltens delar följer med fram till den nya hyllan.
  const YSNITT = (s) => YVECK(s) + 0.014 + 0.016 * mjuk(vid(0.8), vid(0.895), s), under = (x, y, z) => (z < 1.62 ? 1 : y - YSNITT(fot(Math.abs(x), z)[0]))
  const snitt = skar(lack, under, (P) => P.some((p) => p[2] > 1.62) && P.every((p) => p[2] > 1.5)); skar(sno, under, (P) => P.every((p) => p[2] > 1.62))
  const bort = new Set()
  for (const b of bitar(detalj)) {
    if (b.a[2] > 1.75 && b.b[1] < 0.53 && !skylt.has(detalj.ix[b.t[0]])) for (const t of b.t) bort.add(t)
  }
  detalj.ix = detalj.ix.filter((_, i) => !bort.has(i - (i % 3)))
  // Den svarta insidan får inte sticka fram i fickan eller intaget
  for (let i = 0; i < detalj.p.length; i += 3) { const [x, y, z] = detalj.p.slice(i, i + 3); if (z < 1.8 || y > 0.56 || skylt.has(i / 3)) continue; const [s, o] = fot(Math.abs(x), z); if (o > -0.1 && lika(detalj.c.slice((i / 3) * 4, (i / 3) * 4 + 4), SVART)) { const q = lage(s, y, -0.1 * mjuk(1.8, 1.88, z) + o * (1 - mjuk(1.8, 1.88, z))); detalj.p[i] = Math.sign(x) * q[0]; detalj.p[i + 2] = q[2] } }

  for (const sg of [1, -1]) {
    // Snittets kant på den gamla plåten, från mitten och utåt: dit ska den nya plåten ansluta
    const kant = [...new Set(snitt.flat())].map((i) => ({ p: lack.p.slice(i * 3, i * 3 + 3), n: lack.n.slice(i * 3, i * 3 + 3) })).filter((k) => k.p[0] * sg > -1e-4).map((k) => ({ p: [k.p[0] * sg, k.p[1], k.p[2]], n: [k.n[0] * sg, k.n[1], k.n[2]] })).map((k) => ({ ...k, f: fot(k.p[0], k.p[2]) })).filter((k) => k.f[1] > -0.02 && k.n[0] * bas(k.f[0])[2] + k.n[2] * bas(k.f[0])[3] > 0.2).sort((a, b) => a.f[0] - b.f[0]).filter((k, i, A) => !i || k.f[0] - A[i - 1].f[0] > 1e-4)
    const vidKant = (s) => { let i = 0; while (i < kant.length - 2 && kant[i + 1].f[0] < s) i++; const [a, b] = [kant[i], kant[i + 1]], t = Math.max(0, Math.min(1, (s - a.f[0]) / (b.f[0] - a.f[0]))), m = (u, v) => u.map((q, c) => q + (v[c] - q) * t); return { p: m(a.p, b.p), n: norm(m(a.n, b.n)) } }
    const fel = Array.from({ length: 201 }, (_, i) => { const s = (kant.at(-1).f[0] * i) / 200, k = vidKant(s), q = lage(s, k.p[1], ytter(s, k.p[1])); return k.p.map((v, c) => v - q[c]) }), felVid = (s) => { const u = Math.min(200, (s / kant.at(-1).f[0]) * 200), i = Math.min(199, Math.floor(u)); return fel[i].map((v, c) => v + (fel[i + 1][c] - v) * (u - i)) }
    if (sg > 0) console.log('  anslutningen till huven och lyktorna: största skillnad', (Math.max(...fel.map((f) => Math.hypot(...f))) * 1000).toFixed(1), 'mm')
    const topp = (s) => vidKant(s).p[1], punkt = (F) => (s, y) => { const q = lage(s, y, F(s, y)), h = topp(s), w = mjuk(h - 0.012 - 0.11 * mjuk(vid(0.74), vid(0.88), s), h, y), e = w ? felVid(s) : [0, 0, 0]; return [(q[0] + e[0] * w) * sg, q[1] + e[1] * w, q[2] + e[2] * w] }
    const normal = (F, s, y) => { const a = 0.002, b = 0.0006, s0 = Math.max(0, s - a), P = punkt(F), u = P(s + a, y), v = P(s0, y), h = P(s, y + b), l = P(s, y - b); if (s < a) { u[2] = v[2] = 0 } return norm(kryss(h.map((q, c) => q - l[c]), u.map((q, c) => (q - v[c]) * -sg))).map((q) => -q) }

    // 2. Rutnätet i (s, y). Raderna följer vecket, hyllan och nederkanten, kolumnerna hjulhusets kant
    const S0 = vid(0.8), slut = kurva([[0, 0], [1, 1]]), hjul = (y) => { let a = S0, b = BAS.L; for (let i = 0; i < 36; i++) { const m = (a + b) / 2, q = lage(m, y, ytter(m, y)), v = (Math.atan2(y - NAV, q[2] - AXEL) * 180) / Math.PI; if (y < NAV ? q[2] - AXEL > HJUL(0) : Math.hypot(y - NAV, q[2] - AXEL) > HJUL(v)) a = m; else b = m } return a }
    const YA = Array.from({ length: 41 }, (_, i) => 0.17 + i * 0.0125).map((y) => [y, hjul(y)]), hjulA = kurva(YA), kn = kant.at(-1), hjulKant = (y) => hjulA(y) + (kn.f[0] - hjulA(kn.p[1])) * mjuk(kn.p[1] - 0.14, kn.p[1], y), stegS = fin ? 0.017 : 0.045, k0 = Math.round(S0 / stegS), k1 = fin ? 18 : 7
    const rader = (s) => {
      const t = topp(s), v = YVECK(s), g = YGROP(s), h = YHYLLA(s), n = YNER(s), m = Math.min((t - v) / 0.0068, Math.max(1, RUND(s) / 0.012)), d = g - h, r = fin ? [t, v + 0.0062 * m, v + 0.0036 * m, v + 0.0014 * m, v - 0.0014 * m, v - 0.0036 * m, v - 0.0066 * m] : [t, v + 0.003 * m, v - 0.003 * m], p0 = r.at(-1), np = fin ? 7 : 3, nu = fin ? 9 : 4
      for (let i = 1; i <= np; i++) r.push(p0 + (g - p0) * (i / np)); for (const q of fin ? [0.14, 0.32, 0.5, 0.66, 0.8, 0.9, 0.96, 1] : [0.45, 0.85, 1]) r.push(g - d * q); const l = Math.max(n + 0.002, h - 0.0035); r.push(l); for (let i = 1; i <= nu; i++) r.push(l + (n - l) * (i / nu)); return r
    }
    const kol = [...Array.from({ length: k0 + 1 }, (_, i) => ({ s: (S0 * i) / k0, t: 0 })), ...Array.from({ length: k1 }, (_, i) => ({ s: S0, t: slut((i + 1) / k1) }))], H = [], T = []
    const nr = rader(0).length
    for (const { s, t } of kol) { const r = rader(t ? S0 + (kant.at(-1).f[0] - S0) * t : s); r.forEach((y, j) => { let q = t ? S0 + ((j ? hjulKant(y) : kant.at(-1).f[0]) - S0) * t : s, yy = y; if (t) { yy = rader(q)[j]; q = S0 + ((j ? hjulKant(yy) : kant.at(-1).f[0]) - S0) * t; yy = rader(q)[j] } H.push([q, yy]) }) }
    for (let i = 0; i < kol.length - 1; i++) for (let j = 0; j < nr - 1; j++) { const a = i * nr + j, b = a + nr; T.push(...((i + j) % 2 ? [[a, b, b + 1], [a, b + 1, a + 1]] : [[a, b, a + 1], [b, b + 1, a + 1]])) }
    let TR = T
    /** Delar trianglarna i fickans närhet i fyra. */
    const dela = (med) => { const M = new Map(), m = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (!M.has(k)) { M.set(k, H.length); H.push([(H[a][0] + H[b][0]) / 2, (H[a][1] + H[b][1]) / 2]) } return M.get(k) }, val = new Set(), ut = []; for (const t of TR) if (med(t.map((i) => H[i]))) for (let k = 0; k < 3; k++) val.add([t[k], t[(k + 1) % 3]].sort((a, b) => a - b).join())
      for (const [a, b, c] of TR) { const e = [[a, b], [b, c], [c, a]].map((q) => val.has([...q].sort((x, y) => x - y).join())), n = e.filter(Boolean).length; if (!n) ut.push([a, b, c]); else if (n === 3) { const [x, y, z] = [m(a, b), m(b, c), m(c, a)]; ut.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]) } else { const r = n === 1 ? e.indexOf(true) : (e.indexOf(false) + 1) % 3, [p, q, w] = [[a, b, c], [b, c, a], [c, a, b]][r], x = m(p, q); if (n === 1) ut.push([p, x, w], [x, q, w]); else { const y = m(q, w); ut.push([x, q, y], [p, x, y], [p, y, w]) } } } TR = ut }
    const klyv = (f, med = () => true) => { const v = H.map((h) => f(...h)), M = new Map(), ut = [], pa = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (!M.has(k)) { let l = 0, h = 1; for (let i = 0; i < 22; i++) { const t = (l + h) / 2; if (f(H[a][0] + (H[b][0] - H[a][0]) * t, H[a][1] + (H[b][1] - H[a][1]) * t) > 0 === v[a] > 0) l = t; else h = t } M.set(k, H.length); H.push([H[a][0] + (H[b][0] - H[a][0]) * l, H[a][1] + (H[b][1] - H[a][1]) * l]) } return M.get(k) }
      for (const t of TR) { const o = t.map((i) => v[i] > 0), n = o.filter(Boolean).length; if (!n || n === 3 || !med(t.map((i) => H[i]))) { ut.push(t); continue } const e = o.findIndex((q) => q === (n === 1)), [a, b, c] = [t[e], t[(e + 1) % 3], t[(e + 2) % 3]], x = pa(a, b), y = pa(c, a); ut.push([a, x, y], [x, b, c], [x, c, y]) } TR = ut }
    const nara = (P) => P.some(([s, y]) => s > vid(X0) - 0.02 && s < vid(0.86) + 0.01 && y > 0.235 && y < 0.515); const kantnara = (r) => (P) => nara(P) && [...P, [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3]].some(([s, y]) => Math.min(till(OVER, s, y)[0], till(YTTER, s, y)[0], till(SPALT, s, y)[0]) < r)
    dela(kantnara(fin ? 0.022 : 0.035)); if (fin) dela(kantnara(0.008))
    for (const h of [HORN, OVER.at(-1)]) { let i = 0, d = 1; H.forEach(([s, y], k) => { const e = Math.hypot(s - h[0], y - h[1]); if (e < d) { d = e; i = k } }); if (d < (fin ? 0.01 : 0.02)) H[i] = [...h] } // nätet får ett hörn exakt i fickans båda hörn
    const djup = (s, y) => (inne(s, y) ? 1 : -1) * Math.min(till(OVER, s, y)[0], till(YTTER, s, y)[0]); klyv(djup, nara)
    const inuti = (P) => { const s = (P[0][0] + P[1][0] + P[2][0]) / 3, y = (P[0][1] + P[1][1] + P[2][1]) / 3; return nara(P) && inne(s, y) }
    klyv(tillPanel, inuti); const iP = (P) => inuti(P) && iPanel((P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3)
    klyv((s, y) => till(OVER, s, y)[0] - BRYN, iP); klyv(delning, (P) => inuti(P) && !iP(P))

    // 3. Vilken yta varje triangel hör till
    const bryn = (s, y) => { const a = ytter(s, y); return a + (panel(s, y) - a) * (till(OVER, s, y)[0] / BRYN) * (inne(s, y) ? 1 : -1) }, hylla = (s, y) => { const d = till(YTTER, s, y)[0] * (inne(s, y) ? 1 : -1), k = -tillPanel(s, y), a = ytter(s, y); return a + (panel(s, y) - a) * Math.max(-0.3, Math.min(1.3, d / (d + k || 1e-6))) }, YTOR = { ytter, panel, bryn, hylla }, cache = new Map()
    const hp = (namn, i) => { const k = namn + i; if (!cache.has(k)) { const [s, y] = H[i], P = punkt(YTOR[namn])(s, y); let n = normal(YTOR[namn], s, y); if (namn === 'ytter' && y > topp(s) - 1e-5) { const q = vidKant(s); n = [q.n[0] * sg, q.n[1], q.n[2]]; P.splice(0, 3, q.p[0] * sg, q.p[1], q.p[2]) } if (n[0] * sg * bas(s)[2] + n[2] * bas(s)[3] < 0) n = n.map((v) => -v); if (s < 1e-6) { n = norm([0, n[1], n[2]]); P[0] = 0 } cache.set(k, hornpunkt(lack, P, n)) } return cache.get(k) }
    for (const t of TR) {
      const s = (H[t[0]][0] + H[t[1]][0] + H[t[2]][0]) / 3, y = (H[t[0]][1] + H[t[1]][1] + H[t[2]][1]) / 3; let namn = 'ytter'
      if (nara(t.map((i) => H[i])) && inne(s, y)) { if (iPanel(s, y)) namn = till(OVER, s, y)[0] < BRYN ? 'bryn' : 'panel'; else if (delning(s, y) > 0) namn = 'hylla'; else continue }
      triangel(lack, ...t.map((i) => hp(namn, i)))
    }
    // En smal remsa in under den gamla plåten, så att skarven är tät
    { let f = null; for (let i = 0; i <= 60; i++) { const s = (kant.at(-1).f[0] * i) / 60, k = vidKant(s), P = (d, o) => [(k.p[0] - k.n[0] * o) * sg, k.p[1] + d, k.p[2] - k.n[2] * o - d * 0.8], n = [k.n[0] * sg, k.n[1], k.n[2]], r = [hornpunkt(lack, P(0.004, 0.0012), n), hornpunkt(lack, P(-0.003, 0.0012), n)]; if (f) { triangel(lack, f[0], f[1], r[0]); triangel(lack, r[0], f[1], r[1]) } f = r } }
    // Plåtens invikning vid hjulhuset
    { let f = null; for (let i = 0; i <= (fin ? 24 : 9); i++) { const y = YNER(vid(0.9)) + (topp(kant.at(-1).f[0]) - YNER(vid(0.9))) * (i / (fin ? 24 : 9)), s = i === (fin ? 24 : 9) ? kant.at(-1).f[0] : hjulKant(y), q = punkt(ytter)(s, y), n = norm([0.1 * sg, -0.3 * mjuk(0.34, 0.6, y), -1]), r = [hornpunkt(lack, q, n), hornpunkt(lack, [q[0] - 0.035 * sg, q[1] + 0.004, q[2] + 0.002], n)]; if (f) { triangel(lack, f[0], f[1], r[0]); triangel(lack, r[0], f[1], r[1]) } f = r } }

    // 4. Svarta delar. Ett svep är en lista tvärsnitt [s, [[avstånd, höjd], ...]]
    const svep = (snitt, farg, vand = 1, skugga = 0) => { for (let j = 0; j < snitt[0][1].length - 1; j++) { let f = null; for (const [s, P] of snitt) { const [a, b] = [P[j], P[j + 1]], [, , nx, nz] = bas(s), do_ = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(do_, dy) || 1, u = (-dy / l) * vand, v = (do_ / l) * vand, n = [nx * u * sg, v, nz * u], A = lage(s, a[1], a[0]), B = lage(s, b[1], b[0]), r = [hornpunkt(detalj, [A[0] * sg, A[1], A[2]], n, farg, skugga), hornpunkt(detalj, [B[0] * sg, B[1], B[2]], n, farg, skugga)]; if (f) { triangel(detalj, f[0], f[1], r[0]); triangel(detalj, r[0], f[1], r[1]) } f = r } } }
    const rad = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n), tat = fin ? 1 : 0.45, SI = vid(0.655), SL = hjulKant(0.2) - 0.004
    // Läppen: framkanten går upp i en båge mitt på bilen och ligger tätt under plåten i hörnen
    const YL = tab([0, 0.242], [0.2, 0.242], [0.4, 0.24], [0.47, 0.239], [0.524, 0.232], [0.555, 0.219], [0.6, 0.204], [0.7, 0.197], [0.8, 0.192], [0.85, 0.188], [0.9, 0.183]), OL = tab([0, 0.004], [0.4, 0.004], [0.5, 0.006], [0.57, 0.017], [0.65, 0.024], [0.78, 0.028], [0.84, 0.022], [0.885, 0.008])
    svep(rad(0, SL, Math.round(64 * tat)).map((s) => { const y = YL(s), o = OL(s), u = mjuk(vid(0.56), vid(0.64), s), v = mjuk(vid(0.6), vid(0.82), s), n = YNER(s); return [s, [[-0.1, y + 0.012], [-0.03, y + 0.009 + (Math.min(0.02, n - y + 0.004) - 0.009) * u], [o - 0.004, y + 0.0055], [o, y + 0.0015], [o - 0.002, y - 0.004], [o - 0.012, y - 0.015 + 0.005 * v], [o - 0.05, y - 0.028 + 0.012 * v], [-0.2, 0.172]]] }), PLAST, -1)
    { const s = SL, y = YL(s), o = OL(s), n = bas(s), A = [[-0.1, y + 0.002], [o - 0.004, y + 0.0055], [o, y + 0.0015], [o - 0.002, y - 0.004], [o - 0.012, y - 0.01], [o - 0.05, y - 0.016], [-0.1, y - 0.016]].map(([d, h]) => { const q = lage(s, h, d); return hornpunkt(detalj, [q[0] * sg, q[1], q[2]], [n[3] * 0.3 * sg, 0, -1], PLAST) }); for (let i = 1; i < A.length - 1; i++) triangel(detalj, A[0], A[i], A[i + 1]) }
    // Intaget: kanten in, mörk baksida och fem ribbor
    svep(rad(0, SI, Math.round(44 * tat)).map((s) => { const y = YNER(s), o = ytter(s, y); return [s, [[o, y], [o - 0.012, y + 0.001], [-0.095, y + 0.004]]] }), PLAST, -1)
    svep(rad(0, SI, Math.round(20 * tat)).map((s) => [s, [[-0.095, 0.36], [-0.1, 0.19]]]), SVART, 1, 105)
    for (const y of fin ? [0.314, 0.299, 0.284, 0.269, 0.254] : [0.305, 0.27]) { let e = SI; while (e > 0 && YNER(e) < y + 0.004) e -= 0.004; svep(rad(0, e, Math.round(20 * tat)).map((s) => [s, [[-0.09, y + 0.004], [-0.055, y + 0.002], [-0.055, y - 0.002], [-0.09, y - 0.003]]]), RIBBA, -1, 100) }
    // Springan ytterst i fickan: vägg, botten och panelens kant, från spetsen under hörnet och upp
    { const N = fin ? 36 : 14, q0 = till(YTTER, ...DELA)[1], langs = (L, t) => { const u = Math.max(0, Math.min(1, t)) * (L.length - 1), i = Math.min(L.length - 2, Math.floor(u)), f = u - i; return [L[i][0] + (L[i + 1][0] - L[i][0]) * f, L[i][1] + (L[i + 1][1] - L[i][1]) * f] }, HU = 0.06, P3 = (h, o) => { const q = lage(h[0], h[1], o); return [q[0] * sg, q[1], q[2]] }
      const rr = Array.from({ length: N + 1 }, (_, i) => { const u = i / N, a = langs(YTTER, q0 + (1 - q0) * u), b = u < HU ? langs([DELA, HORN], u / HU) : langs(SPALT, (u - HU) / (1 - HU)), d = 0.08; return [punkt(ytter)(...a), P3(a, ytter(...a) - d), P3(b, ytter(...a) - d), punkt(u < HU ? hylla : panel)(...b)] })
      const yta = (A, inre) => { let g = norm(kryss(A[1].map((v, c) => v - A[0][c]), A[2].map((v, c) => v - A[0][c]))); if (g.reduce((q, v, c) => q + v * (inre[c] - (A[0][c] + A[2][c]) / 2), 0) < 0) g = g.map((v) => -v); const i = A.map((p) => hornpunkt(detalj, p, g, HAL, 112)); triangel(detalj, i[0], i[1], i[2]); triangel(detalj, i[0], i[2], i[3]) }
      for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) yta([rr[i][k], rr[i][k + 1], rr[i + 1][k + 1], rr[i + 1][k]], [0, 1, 2].map((c) => (rr[i][0][c] + rr[i][3][c]) / 2 - [0, 0, 0.02][c]))
      yta([rr[N][0], rr[N][1], rr[N][2], rr[N][3]], rr[N - 3][1]) }
  }
  // Locket över dragöglan sitter bara på bilens vänstra sida
  if (fin) { const c = vid(0.459), y0 = 0.4545, ring = Array.from({ length: 33 }, (_, i) => { const v = (i / 32) * Math.PI * 2; return [0.0287, 0.0303].map((r) => { const s = c + Math.cos(v) * r, y = y0 + Math.sin(v) * r, q = lage(s, y, mitt(s, y) + 0.0005), b = bas(s); return hornpunkt(detalj, q, norm([b[2], -0.1, b[3]]), SVART) }) }); for (let i = 0; i < 32; i++) { triangel(detalj, ring[i][0], ring[i][1], ring[i + 1][0]); triangel(detalj, ring[i + 1][0], ring[i][1], ring[i + 1][1]) } }
  for (const o of [lack, detalj, sno]) stada(o)
}
