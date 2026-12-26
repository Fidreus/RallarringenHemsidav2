// Fronten på Model 3 Highland Performance, uppmätt i flera foton på samma bilmodell. Körs av bilar_fin.mjs.
// Bilens egna mått: x i sidled, y uppåt, z framåt, i meter. Ena halvan beskrivs och speglas.
//   boj(hog, karta)  räknar ut hur huvens framkant, lyktorna och skärmarna flyttas till de uppmätta linjerna. Samma flytt används på alla delar, så springor och glas följer plåten.
//   front(...)  tar bort den gamla stötfångaren under nosvecket och bygger en ny: skarpt veck, plan panel, hylla, fickor i hörnen, luftintag och läpp.
import { HOJD, KRON } from './bilar_huv.mjs'
import { bitar, finare, flytta, kryss, kurva, mjuk, narmast, norm, platar, utanVikta } from './bilar_matt.mjs'

const AXEL = 1.4375, NAV = 0.3365
const SVART = [16, 16, 16, 230], PLAST = [26, 26, 27, 120], RIBBA = [17, 17, 18, 235], HAL = [5, 5, 5, 245]

const smin = (a, b, w) => { const h = Math.max(0, 1 - Math.abs(a - b) / w); return Math.min(a, b) - (h * h * w) / 4 }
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
/** Hjulhuset, i grader runt navet: 0 rakt fram, 90 rakt upp. Kantens avstånd från navet, och bredden på den plana läppen utanför den. Uppmätt i fem foton. */
const HJUL = kurva([[-60, 0.404], [0, 0.404], [20, 0.403], [30, 0.4], [40, 0.3975], [50, 0.395], [60, 0.391], [75, 0.389], [90, 0.388], [105, 0.385], [120, 0.386], [135, 0.391], [150, 0.398], [160, 0.4015], [170, 0.404], [180, 0.405]])
const LAPP = kurva([[-60, 0.036], [15, 0.036], [30, 0.038], [40, 0.041], [50, 0.042], [62, 0.046], [75, 0.046], [90, 0.043], [110, 0.04], [130, 0.032], [150, 0.026], [170, 0.022]])
const vinkel = (y, z) => { const v = (Math.atan2(y - NAV, z - AXEL) * 180) / Math.PI; return v < -90 ? v + 360 : v }
/** Avståndet från hjulhusets kant utåt på plåten. Framför hjulet, under navets höjd, går kanten rakt ner. */
const franHjul = (y, z) => (y < NAV && z > AXEL ? z - AXEL - HJUL(0) : Math.hypot(y - NAV, z - AXEL) - HJUL(vinkel(y, z)))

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
const X0 = 0.585, kropp = (s, y) => { const t = Math.max(0, Math.min(1, (bas(s)[0] - X0) / 0.2)), g = t * t * t * (t * (6 * t - 15) + 10); return g <= 0 ? mitt(s, y) : g >= 1 ? horn(s, y) : mitt(s, y) * (1 - g) + horn(s, y) * g }
/** Hela utsidan. Läppen runt hjulhuset är planare än kroppen, så att det blir ett veck där den börjar. */
const ytter = (s, y) => { const o = kropp(s, y); if (bas(s)[0] < 0.82) return o; const q = lage(s, y, o), d = franHjul(y, q[2]) - LAPP(vinkel(y, q[2])); return d < 0 ? o + 0.2 * Math.max(d, -0.06) : o }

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
/** Huvens kant runt främre hörnet, uppmätt rakt framifrån: var den ligger efter att plåten glidit [x, y, z], och bågen den ska följa. Raderna hör ihop två och två. */
const HUVKANT = [[0.5159, 0.7414, 1.9013], [0.4943, 0.728, 1.9606], [0.4626, 0.7012, 2.0432], [0.4494, 0.6875, 2.0767], [0.4401, 0.6733, 2.1055], [0.431, 0.6588, 2.1343], [0.409, 0.6501, 2.155], [0.3935, 0.6424, 2.1713], [0.3816, 0.6385, 2.1806], [0.3679, 0.6362, 2.1879], [0.3461, 0.6341, 2.1972], [0.3237, 0.6326, 2.2052], [0.3008, 0.6317, 2.2118]]
const BAGE = [[0.5165, 0.7556, 1.905], [0.4915, 0.7335, 1.972], [0.458, 0.702, 2.06], [0.4445, 0.6895, 2.092], [0.4315, 0.6778, 2.12], [0.4165, 0.6666, 2.1465], [0.4027, 0.6592, 2.1655], [0.3905, 0.6543, 2.1787], [0.379, 0.6508, 2.187], [0.3655, 0.6482, 2.1937], [0.3455, 0.6457, 2.2003], [0.3237, 0.6438, 2.2058], [0.3008, 0.6424, 2.2115]]
/** Likadant för stötfångarens kant mot lyktan, från huven ner till lyktans inre spets. */
const LYKTKANT = [[0.4843, 0.6521, 2.1268], [0.4769, 0.6478, 2.1357], [0.4681, 0.6399, 2.1494], [0.456, 0.6247, 2.1719], [0.4426, 0.6059, 2.1958]], LYKTBAGE = [[0.4843, 0.6635, 2.1289], [0.4774, 0.6587, 2.1385], [0.4687, 0.6509, 2.1536], [0.4563, 0.6354, 2.1799], [0.445, 0.6163, 2.2105]]
/** Fogen från lyktan bak mot hjulhuset: skärmens kant och stötfångarens. Kanterna är invikta, så springan man ser är ett par millimeter. Uppmätt i tre foton. */
const SKARMKANT = [[0.8079, 0.7355, 1.7431], [0.818, 0.738, 1.7183], [0.8253, 0.7385, 1.6997], [0.8327, 0.7391, 1.6812], [0.8415, 0.7383, 1.6588], [0.8478, 0.7362, 1.6442]], SKARMBAGE = [[0.8209, 0.7482, 1.7484], [0.8317, 0.7484, 1.7253], [0.8388, 0.7485, 1.7067], [0.8466, 0.7485, 1.688], [0.8556, 0.748, 1.6664], [0.8631, 0.7469, 1.6529]]
const FANGKANT = [[0.8205, 0.7349, 1.7188], [0.8318, 0.7362, 1.6894], [0.8404, 0.7358, 1.6672], [0.8486, 0.7336, 1.6471]], FANGBAGE = [[0.8345, 0.7472, 1.7245], [0.844, 0.748, 1.6955], [0.8526, 0.7477, 1.6735], [0.8622, 0.7464, 1.654]]
const MJUKT = 0.05, STRAMT = 0.003 // hur mjukt flytten rundas av runt en mätpunkt och hur mycket den får missa den
export function boj(nat, { Y }) {
  const skal = [nat.lack, nat.glas], F = [], T = [], M = [], C = [], par = (a, b, slapp = STRAMT, mjukt = MJUKT) => { if (!a.every((v) => Number.isFinite(v) && Math.abs(v) < 5)) throw new Error('ingen yta vid ' + a); F.push(a); M.push(slapp); C.push(mjukt); T.push(b.map((v, i) => v - a[i])); if (a[0] > 0.005) { M.push(slapp); C.push(mjukt); F.push([-a[0], a[1], a[2]]); T.push([-(b[0] - a[0]), b[1] - a[1], b[2] - a[2]]) } }
  // En punkt mitt i en springa träffar ingenting: då gäller närmaste plåt eller glas bredvid
  const zFram = (x, y) => { for (const d of [0, 0.004, 0.008, 0.012]) for (const [i, j] of d ? [[0, d], [0, -d], [d, 0], [-d, 0]] : [[0, 0]]) { const z = traff(skal, x + i, y + j, true); if (z > 1.3) return z } throw new Error(`ingen yta framifrån vid ${x} ${y}`) }
  const fram = (x, y) => [x, y, zFram(x, y)], sida = (z, y) => [traff(skal, z, y, false), y, z]
  // Överkanten: huvens framkant ut till hörnet, sedan lyktans underkant. Gammal höjd, ny höjd
  const GK = kurva([[0, 0.632], [0.15, 0.632], [0.3, 0.631], [0.385, 0.639]]), NK = kurva([[0, 0.634], [0.16, 0.637], [0.2426, 0.6396], [0.287, 0.6415], [0.385, 0.6503]]), GL = kurva([[0.443, 0.606], [0.5, 0.609], [0.6, 0.618], [0.7, 0.63], [0.76, 0.64], [0.8, 0.655]]), NL = kurva([[0.443, 0.616], [0.5, 0.62], [0.6, 0.628], [0.7, 0.637], [0.763, 0.646], [0.805, 0.66]])
  for (const x of [0, 0.08, 0.16, 0.24, 0.32, 0.385, 0.443, 0.5, 0.56, 0.62, 0.68, 0.74]) {
    const [g, n] = x < 0.42 ? [GK(x), NK(x)] : [GL(x), NL(x)], v = YVECK(vid(x)) + 0.004
    for (const t of [0, 0.5, 1]) { const yg = 0.583 + (g - 0.0015 - 0.583) * t, yn = v + (n - 0.0015 - v) * t; par(fram(x, yg), nyFram(x, yn)) }
  }
  // Huvens kant och lyktans innerkant: punkter tätt längs den gamla linjen, var och en till samma andel av bågen
  const langs = (A, B) => { for (let i = 0; i < A.length - 1; i++) { const [a, b, c, d] = [B[Math.max(0, i - 1)], B[i], B[i + 1], B[Math.min(B.length - 1, i + 2)]], m = (t) => b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t ** 3)), n = Math.max(1, Math.round(Math.hypot(...b.map((v, k) => v - c[k])) / 0.014)); for (let q = i ? 1 : 0; q <= n; q++) { const t = q / n; par(A[i].map((v, k) => v + (A[i + 1][k] - v) * t), m(t), 0.001, 0.015) } } }
  langs(HUVKANT, BAGE); langs(LYKTKANT, LYKTBAGE); langs(SKARMKANT, SKARMBAGE); langs(FANGKANT, FANGBAGE)
  // Lyktans yttre och övre kant och huvens yta innanför: gammal x, y och ny plats. Ett tal i stället för z är hur mycket längre fram än i dag
  for (const [x, y, nx, ny, nz, d] of [[0.812, 0.69, 0.828, 0.7, 1.812], [0.819, 0.73, 0.834, 0.741, 1.735], [0.56, 0.673, 0.555, 0.692, 2.066], [0.64, 0.692, 0.64, 0.715, 1.992], [0.73, 0.715, 0.735, 0.735, 1.875], [0.485, 0.655, 0.484, 0.667, 2.126], [0, 0.69, 0, 0.69, 0, 0.004], [0.2, 0.69, 0.2, 0.69, 0, 0.006], [0.35, 0.695, 0.35, 0.697, 0, 0.01]]) par(fram(x, y), [nx, ny, nz || zFram(nx, ny) + d])
  // Hörnet bakom lyktan och skärmen ner mot hjulhuset
  for (const [z, y, k] of [[1.93, 0.6, 1], [1.93, 0.63, 1], [1.87, 0.6, 1], [1.87, 0.63, 1], [1.81, 0.6, 1], [1.81, 0.64, 1], [1.75, 0.62, 1], [1.75, 0.66, 1], [1.71, 0.65, 1], [1.77, 0.7, 0.95], [1.69, 0.71, 0.8]]) { const a = sida(z, y), b = nySida(z, y); par(a, [a[0] + (b[0] - a[0]) * k, y, z], k < 1 ? 0.02 : STRAMT, k < 1 ? 0.12 : MJUKT) }
  // Hjulhusets framkant
  for (const v of [48, 58, 68, 78, 88, 100, 112]) { const c = Math.cos((v * Math.PI) / 180), s = Math.sin((v * Math.PI) / 180), r0 = 1 / Math.hypot(c / 0.389, s / 0.377), a = sida(1.4145 + r0 * c, 0.336 + r0 * s + 0.004), k = mjuk(112, 60, v), r = r0 + (HJUL(v) - r0) * mjuk(112, 78, v); par(a, [a[0] + (Math.min(0.903, a[0] + 0.03) - a[0]) * k, NAV + r * s, AXEL + r * c]) }
  // Skärmarna höjs över hjulen, så att huven ligger i en dal mellan dem: still på huven, högst i krönet utanför fogen, nästan still ytterst
  for (const z of [0.98, 1.1, 1.26, 1.42, 1.58, 1.7]) { const m = KRON(z); for (const [x, k] of [[m - 0.165, 0], [m, 1], [Math.max(0.8, m + 0.115), 0.1]]) if (z < 1.6 || k !== 0.1) par([x, Y(x, z), z], [x, Y(x, z) + HOJD(z) * k, z], 0.02, 0.16) }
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
const lika = (a, b) => a && b.every((v, i) => a[i] === v)

/** Hjulhusets kant från nosvecket, över fogen mot skärmen och bak till SLUTV: den gamla plåten närmast hjulet byts mot en slät yta, ett veck och en plan läpp med invikt kant. */
const REMSA = 0.095, SLUTV = 170
/** Fogen mellan stötfångaren och skärmen: vinkeln vid varje avstånd från navet. Uppmätt i tre foton. */
const FOGV = kurva([[0.3916, 70.1], [0.396, 69.7], [0.412, 68.4], [0.432, 66.9], [0.4425, 65.8], [0.4525, 64.5], [0.462, 62.8], [0.4704, 61.1], [0.487, 57.9], [0.4977, 55.9]])
/** Kantens avstånd från bilens mitt, och hur mycket läppen lutar in till vecket. */
const KANTX = kurva([[26, 0.8985], [40, 0.8985], [55, 0.8995], [70, 0.9], [90, 0.899], [110, 0.896], [120, 0.894], [135, 0.892], [150, 0.8885], [160, 0.884], [170, 0.877]]), LUTAR = kurva([[26, 0.001], [40, 0.0025], [55, 0.004], [72, 0.007], [90, 0.01], [130, 0.01], [170, 0.004]])
function kantremsa(lack, detalj, P, fin) {
  // Plåtens gamla svarta kanter ligger där läppen ska vara
  const svart = (i) => { const [x, y, z] = detalj.p.slice(i * 3, i * 3 + 3), d = franHjul(y, z), v = vinkel(y, z); return detalj.c[i * 4] === 16 && Math.abs(x) > 0.78 && z > 1.05 && v > 20 && v < SLUTV && d > -0.05 && d < REMSA - 0.003 }
  detalj.ix = detalj.ix.filter((_, q, A) => { const t = q - (q % 3); return !(svart(A[t]) && svart(A[t + 1]) && svart(A[t + 2])) })
  const punkt = (i) => lack.p.slice(i * 3, i * 3 + 3), granser = (y, z) => Math.max(franHjul(y, z) - REMSA, (vinkel(y, z) - SLUTV) * 0.0075), E = 0.001, F = fin ? [0.14, 0.28, 0.42, 0.56, 0.7, 0.84] : [0.45], TAT = fin ? 2 : 5
  for (const sg of [1, -1]) {
    // Bakåt går läppen över i den gamla plåtens egen kant: var den ligger på en stråle från sidan, och var den börjar
    const skarm = sg > 0 ? P.vanster : P.hoger, gamla = []; for (let t = 0; t < lack.ix.length; t += 3) if (skarm.has(lack.ix[t])) { const T = lack.ix.slice(t, t + 3).map((i) => ({ p: punkt(i), n: lack.n.slice(i * 3, i * 3 + 3) })); if (T.every(({ p: [x, y, z] }) => x * sg > 0.7 && franHjul(y, z) < 0.25 && vinkel(y, z) > 95 && vinkel(y, z) < SLUTV + 12)) gamla.push(T) }
    const gammal = (r, v) => { const y = NAV + r * Math.sin((v * Math.PI) / 180), z = AXEL + r * Math.cos((v * Math.PI) / 180); let b = null; for (const [A, B, C] of gamla) { const ya = (B.p[2] - A.p[2]) * (C.p[1] - A.p[1]) - (C.p[2] - A.p[2]) * (B.p[1] - A.p[1]); if (Math.abs(ya) < 1e-10) continue; const e = ((z - A.p[2]) * (C.p[1] - A.p[1]) - (C.p[2] - A.p[2]) * (y - A.p[1])) / ya, f = ((B.p[2] - A.p[2]) * (y - A.p[1]) - (z - A.p[2]) * (B.p[1] - A.p[1])) / ya; if (e < -1e-3 || f < -1e-3 || e + f > 1.001) continue; const m = (q, c) => A[q][c] + e * (B[q][c] - A[q][c]) + f * (C[q][c] - A[q][c]); if (!b || m('p', 0) * sg > b.x) b = { x: m('p', 0) * sg, n: norm([m('n', 0), m('n', 1), m('n', 2)]) } } return b }
    const borjan = new Map(), start = (v) => { const k = Math.round(v * 10); if (!borjan.has(k)) { let r = 0.36; while (r < 0.44 && !(gammal(r, v)?.n[0] * sg > 0.5)) r += 0.0005; borjan.set(k, r + 0.0003) } return borjan.get(k) }
    const andel = (v) => mjuk(125, SLUTV, v), kant = (v) => { const w = andel(v); return w ? HJUL(v) + (start(v) - HJUL(v)) * w : HJUL(v) }
    /** Hur långt ut plåten ligger på avståndet r från navet. k är punkten där den gamla plåten tar vid. */
    const profil = (k, r, v) => {
      const r0 = kant(v), rv = r0 + LAPP(v), x0 = KANTX(v), xv = x0 - LUTAR(v); let x
      if (r <= rv) x = x0 - (LUTAR(v) * (r - r0)) / LAPP(v); else { const h = k.r - rv, t = (r - rv) / h, u = 1 - t, c = (k.x - xv) / h, m = Math.max(1.6 * c, Math.min(0.4 * c, 2 * c - k.m)); x = xv * (1 + 2 * t) * u * u + h * m * t * u * u + k.x * t * t * (3 - 2 * t) - h * k.m * t * t * u }
      const w = andel(v), g = w ? gammal(Math.max(r, r0 + 0.0002), v) : null; return g ? x + (g.x - x) * w : x
    }
    const ror = {}
    for (const del of ['stot', 'skarm']) {
      const plat = del === 'stot' ? P.stot : skarm, snitt = skar(lack, (x, y, z) => (z < 0.9 || x * sg < 0 ? 1 : granser(y, z)), (Q, T) => Q.every((p) => p[0] * sg > 0.6) && T.every((i) => plat.has(i)))
      let K = [...new Set(snitt.flat())].map((i) => ({ i, p: punkt(i), n: lack.n.slice(i * 3, i * 3 + 3) })).filter((k) => k.p[0] * sg > 0.7 && k.n[0] * sg > 0.15 && Math.abs(franHjul(k.p[1], k.p[2]) - REMSA) < 0.002).map((k) => ({ ...k, v: vinkel(k.p[1], k.p[2]) })).filter((k) => k.v > 26).sort((a, b) => a.v - b.v).filter((k, i, A) => !i || k.v - A[i - 1].v > 0.02)
      // Läppen slutar längs en stråle: sista raden ligger på den gamla plåten
      if (del === 'skarm') { const r = HJUL(SLUTV) + REMSA, a = (SLUTV * Math.PI) / 180, g = gammal(r, SLUTV), p = [g.x * sg, NAV + r * Math.sin(a), AXEL + r * Math.cos(a)]; K = [...K.filter((k) => k.v < SLUTV - 0.05), { i: hornpunkt(lack, p, g.n), p, n: g.n, v: SLUTV }] }
      // Långa kanter får fler punkter, på samma räta linje
      K = K.flatMap((k, i) => { const q = K[i + 1], n = q ? Math.max(1, Math.ceil((q.v - k.v) / TAT)) : 1; return [k, ...Array.from({ length: n - 1 }, (_, j) => { const t = (j + 1) / n, p = k.p.map((v, c) => v + (q.p[c] - v) * t), nn = norm(k.n.map((v, c) => v + (q.n[c] - v) * t)); return { i: hornpunkt(lack, p, nn), p, n: nn, v: vinkel(p[1], p[2]) } })] })
      for (const k of K) { const a = (k.v * Math.PI) / 180; k.r = Math.hypot(k.p[1] - NAV, k.p[2] - AXEL); k.x = k.p[0] * sg; k.m = -(k.n[1] * Math.sin(a) + k.n[2] * Math.cos(a)) / Math.max(0.25, Math.abs(k.n[0])) }
      // Vid fogen följer raderna fogens kurva ner till kanten
      const kf = del === 'stot' ? K.at(-1) : K[0], sida = del === 'stot' ? -0.12 : 0.12, rader = K.map((k) => {
        const andelF = del === 'stot' ? mjuk(40, kf.v, k.v) : mjuk(kf.v + 36, kf.v, k.v), vrid = (r) => { const t = Math.max(0, Math.min(1, (r - 0.391) / (kf.r - 0.391))); return andelF * (FOGV(r) + sida * (1 - t) - kf.v + (kf.v - FOGV(kf.r)) * t) }, v1 = k.v + vrid(HJUL(70)), r0 = kant(v1), rv = r0 + LAPP(v1), R = [k.r, ...F.map((f) => k.r + (rv + 0.0025 - k.r) * f), rv + 0.0025, ...(fin ? [rv] : []), rv - 0.0025, ...(fin ? [rv - 0.4 * LAPP(v1), rv - 0.75 * LAPP(v1)] : []), r0]
        return R.map((r, j) => { const v = k.v + (j ? vrid(kf.r + ((r - k.r) * (kf.r - HJUL(70))) / (k.r - r0)) : 0), a = (v * Math.PI) / 180, x = j ? profil(k, r, v) : k.x, m = j ? (r === r0 ? (profil(k, r + 2 * E, v) - x) / (2 * E) : (profil(k, r + E, v) - profil(k, r - E, v)) / (2 * E)) : k.m; return { p: [x * sg, NAV + r * Math.sin(a), AXEL + r * Math.cos(a)], w: [m * sg, Math.sin(a), Math.cos(a)], v, r } })
      })
      // Den gamla plåtens normaler tas en bit innanför kanten: ytterst är de vikta in mot hjulet
      const N = rader[0].length, hel = rader.map((R, i) => R.map((q, j) => {
        if (!j) return K[i].i
        const u = rader[Math.min(rader.length - 1, i + 1)][j].p.map((v, c) => v - rader[Math.max(0, i - 1)][j].p[c]); let n = norm(kryss(u, q.w)); if (n[0] * sg < 0) n = n.map((v) => -v)
        const w = andel(q.v), g = w ? gammal(Math.max(q.r, kant(q.v) + (fin ? 0.004 : 0.03)), q.v) : null, b = Math.max(0, (q.r - kant(q.v) - LAPP(q.v)) / (K[i].r - kant(q.v) - LAPP(q.v))) ** 2; q.n = norm(n.map((v, c) => { const s = g ? v + (g.n[c] - v) * w : v; return s + (K[i].n[c] - s) * b })); return hornpunkt(lack, q.p, q.n)
      }))
      const inat = rader.map((R) => { const { p, w } = R[N - 1], n = [0, -w[1], -w[2]]; const v = R[N - 1].v, d = 0.002 + 0.033 * (1 - mjuk(SLUTV - 45, SLUTV - 4, v)), in_ = (d) => [p[0] - d * sg, p[1] + 0.003 * w[1], p[2] + 0.003 * w[2]]; return [hornpunkt(lack, p, n), hornpunkt(lack, in_(d), n), ...(d < 0.034 ? [d, 0.036].map((d) => hornpunkt(detalj, in_(d), n, SVART, 90)) : [])] })
      // En smal remsa under skarven mot den gamla plåten, så att den är tät. Inte ända fram till fogen, där kanten är invikt
      const skarv = K.map((k) => { const a = (k.v * Math.PI) / 180; return [0.004, -0.004].map((d) => hornpunkt(lack, [k.p[0] + (k.m * d) * sg - k.n[0] * 0.0012, k.p[1] + d * Math.sin(a) - k.n[1] * 0.0012, k.p[2] + d * Math.cos(a) - k.n[2] * 0.0012], k.n)) })
      for (let i = 1; i < hel.length; i++) { if (Math.abs(K[i].v - kf.v) < 2.5 || Math.abs(K[i - 1].v - kf.v) < 2.5) continue; const f = skarv[i - 1], h = skarv[i]; triangel(lack, f[0], f[1], h[0]); triangel(lack, h[0], f[1], h[1]) }
      // Och en under läppens slut baktill, längs strålen
      if (del === 'skarm') { const a = (SLUTV * Math.PI) / 180, t = [0, Math.cos(a), -Math.sin(a)]; let f = null; for (const [q, d] of [[K.at(-1), 0.006], ...rader.at(-1).map((q, j) => [{ p: q.p, n: j ? q.n : K.at(-1).n }, 0])]) { const h = [0.004, -0.004].map((b) => hornpunkt(lack, [q.p[0] - q.n[0] * 0.0012, q.p[1] + d * Math.sin(a) + b * t[1] - q.n[1] * 0.0012, q.p[2] + d * Math.cos(a) + b * t[2] - q.n[2] * 0.0012], q.n)); if (f) { triangel(lack, f[0], f[1], h[0]); triangel(lack, h[0], f[1], h[1]) } f = h } }
      for (let i = 1; i < hel.length; i++) { const f = hel[i - 1], h = hel[i]; for (let j = 0; j < N - 1; j++) { triangel(lack, f[j], f[j + 1], h[j]); triangel(lack, h[j], f[j + 1], h[j + 1]) } triangel(lack, inat[i - 1][0], inat[i - 1][1], inat[i][0]); triangel(lack, inat[i][0], inat[i - 1][1], inat[i][1]); const [f2, h2] = [inat[i - 1], inat[i]].map((q) => q.slice(2)); if (f2.length && h2.length) { triangel(detalj, f2[0], f2[1], h2[0]); triangel(detalj, h2[0], f2[1], h2[1]) } }
      ror[del] = del === 'stot' ? rader.at(-1) : rader[0]
    }
    // Svart under fogen mellan stötfångaren och skärmen
    let f = null; ror.stot.forEach((a, j) => { const b = ror.skarm[j], v = (((a.v + b.v) / 2) * Math.PI) / 180, m = a.p.map((q, c) => (q + b.p[c]) / 2), n = b.n ?? a.n ?? [sg, 0, 0], r = [-0.006, 0.006].map((d) => hornpunkt(detalj, [m[0] - 0.0035 * sg, m[1] + d * Math.cos(v), m[2] - d * Math.sin(v)], n, SVART, 60)); if (f) { triangel(detalj, f[0], f[1], r[0]); triangel(detalj, r[0], f[1], r[1]) } f = r })
  }
}

/** Snön över framhjulen läggs om efter den nya plåten: den tunnas ut mot läppens veck, slutar där och är i övrigt lika tjock som förut. `forr` är plåtens yta före läppen. */
function snoRunt(sno, forr, nu, fin) {
  const over = (y, z) => franHjul(y, z) - LAPP(vinkel(y, z)) - 0.004, med = ([x, y, z]) => Math.abs(x) > 0.7 && z > 0.95 && franHjul(y, z) < REMSA + 0.03, P = (i) => sno.p.slice(i * 3, i * 3 + 3)
  skar(sno, (x, y, z) => (med([x, y, z]) ? over(y, z) : 1), (Q) => Q.some(med) && Q.every((p) => Math.abs(p[0]) > 0.6))
  finare(sno, (m) => (med(m) ? (fin ? 0.018 : 0.03) : 9))
  const rorda = []
  for (let i = 0; i < sno.p.length / 3; i++) {
    const p = P(i); if (!med(p)) continue
    const a = forr(p).p, b = nu(a).p, q = p.map((v, c) => v + b[c] - a[c]), y = nu(q), ut = (q[0] - y.p[0]) * y.n[0] + (q[1] - y.p[1]) * y.n[1] + (q[2] - y.p[2]) * y.n[2]
    const tunn = 0.1 + 0.9 * mjuk(0, 0.04, over(p[1], p[2])), h = ut * tunn, kvar = mjuk(REMSA + 0.03, REMSA, franHjul(p[1], p[2])), mal = y.p.map((v, c) => v + y.n[c] * Math.max(0.0015, h))
    sno.p.splice(i * 3, 3, ...p.map((v, c) => v + (mal[c] - v) * kvar)); rorda.push([i, kvar])
  }
  // Nya normaler där ytan ändrats
  const S = new Map(), nyckel = (i) => P(i).map((v) => Math.round(v * 1e4)).join()
  for (let t = 0; t < sno.ix.length; t += 3) { const T = sno.ix.slice(t, t + 3), [a, b, c] = T.map(P); if (!T.some((i) => med(P(i)))) continue; const g = kryss(b.map((v, k) => v - a[k]), c.map((v, k) => v - a[k])); for (const i of T) { const k = nyckel(i), s = S.get(k) ?? [0, 0, 0]; S.set(k, s.map((v, c) => v + g[c])) } }
  for (const [i, w] of rorda) { const s = S.get(nyckel(i)); if (s) { const g = norm(s); sno.n.splice(i * 3, 3, ...norm(sno.n.slice(i * 3, i * 3 + 3).map((v, c) => v + (g[c] - v) * w))) } }
}

/** Bygger om fronten. `fin` ger tätare nät (hög kvalitet). */
export function front(nat, W, fin) {
  const { lack, detalj, sno } = nat
  const skylt = new Set()
  for (const b of bitar(detalj)) if (b.a[0] > -0.3 && b.b[0] < 0.3 && b.a[1] > 0.33 && b.b[1] < 0.52 && b.a[2] > 2.2) for (const t of b.t) for (const i of detalj.ix.slice(t, t + 3)) skylt.add(i)
  const fore = [...skylt].map((i) => [i, detalj.p.slice(i * 3, i * 3 + 3), detalj.n.slice(i * 3, i * 3 + 3)]), langst = Math.max(...fore.map((f) => f[1][2]))
  // Runt huvens hörn är kanterna långa och raka: de delas, så att de kan följa bågen
  for (const o of [lack, detalj]) finare(o, ([x, y, z], i) => ((o === lack || o.c[i * 4] === 16) && Math.abs(x) > 0.29 && Math.abs(x) < 0.53 && y > 0.61 && y < 0.77 && z > 1.88 && z < 2.23 ? (o === detalj ? 0.034 : fin ? 0.011 : 0.022) : 9))
  if (!fin) finare(lack, ([x, y, z]) => (Math.abs(x) > 0.76 && Math.abs(x) < 0.9 && y > 0.68 && y < 0.8 && z > 1.56 && z < 1.82 ? 0.022 : 9)) // springan bakom lyktan
  for (const o of Object.values(nat)) flytta(o, W)
  for (const [i, q, n] of fore) { detalj.p.splice(i * 3, 3, q[0], q[1], q[2] < langst - 0.012 ? 2.264 : q[2] + 2.324 - langst); detalj.n.splice(i * 3, 3, ...n) }
  const P = platar(lack), hel = P.stot; slipa(lack)
  { const omrade = ([x, y, z]) => Math.abs(x) > 0.62 && z > 0.9 && y > NAV + 0.1 && franHjul(y, z) < REMSA + 0.08, forr = narmast(lack, omrade); kantremsa(lack, detalj, P, fin); snoRunt(sno, forr, narmast(lack, omrade), fin) }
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
    const S0 = vid(0.8), langs = (med, k) => { const A = kurva(Array.from({ length: 41 }, (_, i) => 0.17 + i * 0.0125).map((y) => { let a = S0, b = BAS.L; for (let i = 0; i < 36; i++) { const m = (a + b) / 2, z = lage(m, y, ytter(m, y))[2]; if (franHjul(y, z) > (med ? LAPP(vinkel(y, z)) : 0)) a = m; else b = m } return [y, a] })); return (y) => A(y) + (k.f[0] - A(k.p[1])) * mjuk(k.p[1] - 0.14, k.p[1], y) }
    // Hjulhusets kant och läppens veck. Upptill möter de den gamla plåtens snitt
    const kn = kant.at(-1), hjulKant = langs(false, kn), lappKant = langs(true, kant.reduce((a, k) => { const d = (q) => Math.abs(franHjul(q.p[1], q.p[2]) - LAPP(vinkel(q.p[1], q.p[2]))); return d(k) < d(a) ? k : a })), stegS = fin ? 0.017 : 0.045, k0 = Math.round(S0 / stegS)
    const TV = 0.62, ut = (t, y) => (t <= TV ? S0 + ((lappKant(y) - S0) * t) / TV : lappKant(y) + ((hjulKant(y) - lappKant(y)) * (t - TV)) / (1 - TV)), TT = fin ? [0.06, 0.12, 0.18, 0.24, 0.3, 0.36, 0.42, 0.48, 0.54, 0.6, 0.62, 0.645, 0.75, 0.875, 1] : [0.15, 0.3, 0.45, 0.6, 0.65, 1]
    const rader = (s) => {
      const t = topp(s), v = YVECK(s), g = YGROP(s), h = YHYLLA(s), n = YNER(s), m = Math.min((t - v) / 0.0068, Math.max(1, RUND(s) / 0.012)), d = g - h, r = fin ? [t, v + 0.0062 * m, v + 0.0036 * m, v + 0.0014 * m, v - 0.0014 * m, v - 0.0036 * m, v - 0.0066 * m] : [t, v + 0.003 * m, v - 0.003 * m], p0 = r.at(-1), np = fin ? 7 : 3, nu = fin ? 9 : 4
      for (let i = 1; i <= np; i++) r.push(p0 + (g - p0) * (i / np)); for (const q of fin ? [0.14, 0.32, 0.5, 0.66, 0.8, 0.9, 0.96, 1] : [0.45, 0.85, 1]) r.push(g - d * q); const l = Math.max(n + 0.002, h - 0.0035); r.push(l); for (let i = 1; i <= nu; i++) r.push(l + (n - l) * (i / nu)); return r
    }
    const kol = [...Array.from({ length: k0 + 1 }, (_, i) => ({ s: (S0 * i) / k0, t: 0 })), ...TT.map((t) => ({ s: S0, t }))], H = [], T = []
    const nr = rader(0).length
    for (const { s, t } of kol) { const r = rader(t ? ut(t, kn.p[1]) : s); r.forEach((y, j) => { let q = s, yy = y; if (t) for (let v = 0; v < 3; v++) { q = ut(t, yy); yy = rader(q)[j] } H.push([q, yy]) }) }
    for (let i = 0; i < kol.length - 1; i++) for (let j = 0; j < nr - 1; j++) { const a = i * nr + j, b = a + nr; T.push(...((i + j) % 2 ? [[a, b, b + 1], [a, b + 1, a + 1]] : [[a, b, a + 1], [b, b + 1, a + 1]])) }
    let TR = T
    /** Delar trianglarna i fickans närhet i fyra. */
    const dela = (med) => { const M = new Map(), m = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (!M.has(k)) { M.set(k, H.length); H.push([(H[a][0] + H[b][0]) / 2, (H[a][1] + H[b][1]) / 2]) } return M.get(k) }, val = new Set(), ut = []; for (const t of TR) if (med(t.map((i) => H[i]))) for (let k = 0; k < 3; k++) val.add([t[k], t[(k + 1) % 3]].sort((a, b) => a - b).join())
      for (const [a, b, c] of TR) { const e = [[a, b], [b, c], [c, a]].map((q) => val.has([...q].sort((x, y) => x - y).join())), n = e.filter(Boolean).length; if (!n) ut.push([a, b, c]); else if (n === 3) { const [x, y, z] = [m(a, b), m(b, c), m(c, a)]; ut.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]) } else { const r = n === 1 ? e.indexOf(true) : (e.indexOf(false) + 1) % 3, [p, q, w] = [[a, b, c], [b, c, a], [c, a, b]][r], x = m(p, q); if (n === 1) ut.push([p, x, w], [x, q, w]); else { const y = m(q, w); ut.push([x, q, y], [p, x, y], [p, y, w]) } } } TR = ut }
    const klyv = (f, med = () => true) => { const v = H.map((h) => f(...h)), M = new Map(), ut = [], pa = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (!M.has(k)) { let l = 0, h = 1; for (let i = 0; i < 22; i++) { const t = (l + h) / 2; if (f(H[a][0] + (H[b][0] - H[a][0]) * t, H[a][1] + (H[b][1] - H[a][1]) * t) > 0 === v[a] > 0) l = t; else h = t } M.set(k, H.length); H.push([H[a][0] + (H[b][0] - H[a][0]) * l, H[a][1] + (H[b][1] - H[a][1]) * l]) } return M.get(k) }
      for (const t of TR) { const o = t.map((i) => v[i] > 0), n = o.filter(Boolean).length; if (!n || n === 3 || !med(t.map((i) => H[i]))) { ut.push(t); continue } const e = o.findIndex((q) => q === (n === 1)), [a, b, c] = [t[e], t[(e + 1) % 3], t[(e + 2) % 3]], x = pa(a, b), y = pa(c, a); ut.push([a, x, y], [x, b, c], [x, c, y]) } TR = ut }
    const nara = (P) => P.some(([s, y]) => s > vid(X0) - 0.02 && s < vid(0.86) + 0.01 && y > 0.235 && y < 0.515); const kantnara = (r) => (P) => nara(P) && [...P, [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3]].some(([s, y]) => Math.min(till(OVER, s, y)[0], till(YTTER, s, y)[0], till(SPALT, s, y)[0]) < r)
    dela(kantnara(fin ? 0.022 : 0.035)); dela(fin ? kantnara(0.008) : (P) => P.some(([s, y]) => Math.hypot(s - OVER.at(-1)[0], y - OVER.at(-1)[1]) < 0.03))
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
    // Plåtens invikning vid hjulhuset, från rutnätets sista kolumn, så att den inte sticker fram mellan hörnen. Innanför den en svart vägg, så att man inte ser in bakom plåten från sidan
    { let f = null, g = null; for (let j = nr - 1; j >= 0; j--) {
      const [s, y] = H[(kol.length - 1) * nr + j], q = punkt(ytter)(s, y), n = norm([0.1 * sg, -0.3 * mjuk(0.34, 0.6, y), -1]), b = [q[0] - 0.035 * sg, q[1] + 0.004, q[2] + 0.002], r = [hornpunkt(lack, q, n), hornpunkt(lack, b, n)], v = [hornpunkt(detalj, [b[0] + 0.012 * sg, b[1], b[2] + 0.001], [sg, 0, 0], SVART, 90), hornpunkt(detalj, [b[0] - 0.03 * sg, b[1], b[2] - 0.016], [sg, 0, 0], SVART, 90)]
      if (f) { triangel(lack, f[0], f[1], r[0]); triangel(lack, r[0], f[1], r[1]); triangel(detalj, g[0], g[1], v[0]); triangel(detalj, v[0], g[1], v[1]) } f = r; g = v
    } }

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
  // Kroppen som bara kastar bilens skugga får inte sticka ut framför den nya stötfångaren. Under den når läppen längre fram, så där får kroppen vara som den är
  { const o = nat.skuggkropp; for (let i = 0; i < o.p.length; i += 3) { const [x, y, z] = o.p.slice(i, i + 3); if (z < 1.8 || y > 0.6 || y < 0.31) continue; const [s, d] = fot(Math.abs(x), z), mal = ytter(s, y) - 0.012; if (d > mal) { const q = lage(s, y, mal); o.p[i] = Math.sign(x) * q[0]; o.p[i + 2] = q[2] } } }
  utanVikta(lack); for (const o of [lack, detalj, sno]) stada(o)
}
