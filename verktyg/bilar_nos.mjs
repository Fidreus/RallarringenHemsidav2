// Det som de två stötfångarna på Model 3 delar: noslinjen, nosvecket, hjulhusets kant och formen ovanför vecket. Används av bilar_front.mjs (Performance) och bilar_lr.mjs (Long Range).
// En punkt på stötfångaren anges som (s, y, o): s är hur långt ut längs noslinjen den ligger, y höjden och o hur långt utanför linjen.
import { kryss, kurva, norm } from './bilar_matt.mjs'

export const AXEL = 1.4375, NAV = 0.3365
export const SVART = [16, 16, 16, 230], PLAST = [26, 26, 27, 120], RIBBA = [17, 17, 18, 235], HAL = [5, 5, 5, 245]

export const smin = (a, b, w) => { const h = Math.max(0, 1 - Math.abs(a - b) / w); return Math.min(a, b) - (h * h * w) / 4 }
/** Nosveckets linje uppifrån: nästan rak ut till lyktorna, sedan runt hörnet och bak till hjulhuset. */
const PLAN = [[0, 2.303], [0.1, 2.302], [0.2, 2.298], [0.3, 2.288], [0.4, 2.266], [0.5, 2.224], [0.6, 2.156], [0.7, 2.067], [0.78, 1.978], [0.835, 1.902], [0.868, 1.843], [0.888, 1.785], [0.898, 1.73], [0.903, 1.67], [0.905, 1.6], [0.905, 1.5]]
export const BAS = (() => {
  const Q = [[-PLAN[1][0], PLAN[1][1]], ...PLAN, [0.905, 1.4]], ut = []
  for (let i = 1; i < Q.length - 2; i++) for (let k = 0; k < 24; k++) { const t = k / 24, [a, b, c, d] = [Q[i - 1], Q[i], Q[i + 1], Q[i + 2]], f = (j) => { const la = Math.hypot(b[0] - a[0], b[1] - a[1]), lb = Math.hypot(c[0] - b[0], c[1] - b[1]), lc = Math.hypot(d[0] - c[0], d[1] - c[1]), m0 = ((c[j] - b[j]) / lb * la + (b[j] - a[j]) / la * lb) / (la + lb) * lb, m1 = ((d[j] - c[j]) / lc * lb + (c[j] - b[j]) / lb * lc) / (lb + lc) * lb, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[j] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[j] + (t3 - t2) * m1 }; ut.push([f(0), f(1)]) }
  const S = [0]; for (let i = 1; i < ut.length; i++) S.push(S[i - 1] + Math.hypot(ut[i][0] - ut[i - 1][0], ut[i][1] - ut[i - 1][1]))
  const L = S.at(-1), N = 1200, P = [], j = { i: 0 }
  for (let k = 0; k <= N; k++) { const s = (L * k) / N; while (j.i < S.length - 2 && S[j.i + 1] < s) j.i++; const t = (s - S[j.i]) / (S[j.i + 1] - S[j.i]); P.push([ut[j.i][0] + (ut[j.i + 1][0] - ut[j.i][0]) * t, ut[j.i][1] + (ut[j.i + 1][1] - ut[j.i][1]) * t]) }
  const n = P.map((_, k) => { const a = P[Math.max(0, k - 14)], b = P[Math.min(N, k + 14)]; return k < 14 ? norm([(-(P[k + 14][1] - P[0][1]) * k) / 14, P[k + 14][0]]) : norm([-(b[1] - a[1]), b[0] - a[0]]) })
  return { L, N, P, n }
})()
export const bas = (s) => { const u = (Math.max(0, Math.min(BAS.L, s)) / BAS.L) * BAS.N, i = Math.min(BAS.N - 1, Math.floor(u)), t = u - i, m = (A, c) => A[i][c] + (A[i + 1][c] - A[i][c]) * t; return [m(BAS.P, 0), m(BAS.P, 1), m(BAS.n, 0), m(BAS.n, 1)] }
export const vid = (x) => { let a = 0, b = BAS.N; while (b - a > 1) { const m = (a + b) >> 1; if (BAS.P[m][0] < x) a = m; else b = m } return ((a + (x - BAS.P[a][0]) / (BAS.P[b][0] - BAS.P[a][0] || 1)) / BAS.N) * BAS.L }
/** Närmaste ställe på linjen och hur långt utanför den punkten ligger. */
export const fot = (x, z) => { let bast = 1e9, k = 0; for (let i = 0; i <= BAS.N; i++) { const d = (BAS.P[i][0] - x) ** 2 + (BAS.P[i][1] - z) ** 2; if (d < bast) { bast = d; k = i } } return [(k / BAS.N) * BAS.L, (x - BAS.P[k][0]) * BAS.n[k][0] + (z - BAS.P[k][1]) * BAS.n[k][1]] }
export const tab = (...P) => kurva(P.map(([x, y]) => [vid(x), y]))
export const lage = (s, y, o) => { const [x, z, a, b] = bas(s); return [x + a * o, y, z + b * o] }

export const YVECK = tab([0, 0.576], [0.2, 0.579], [0.4, 0.584], [0.55, 0.589], [0.7, 0.597], [0.8, 0.608], [0.87, 0.619], [0.9, 0.626]) // nosvecket
const LUT = tab([0, 1.24], [0.4, 1.2], [0.5, 1.05], [0.6, 0.78], [0.7, 0.55], [0.78, 0.5], [0.84, 0.56], [0.88, 0.6], [0.905, 0.5]) // hur ytan ovanför vecket lutar
export const RUND = tab([0, 0.01], [0.7, 0.01], [0.78, 0.013], [0.82, 0.022], [0.86, 0.05], [0.89, 0.08], [0.905, 0.1]) // vecket är skarpt fram och mjuknar först intill hjulhuset
const UTAT = tab([0, 0.012], [0.83, 0.012], [0.9, 0.004])
/** Hjulhuset, i grader runt navet: 0 rakt fram, 90 rakt upp. Kantens avstånd från navet, och bredden på den plana läppen utanför den. Uppmätt i fem foton. */
export const HJUL = kurva([[-60, 0.404], [0, 0.404], [20, 0.403], [30, 0.4], [40, 0.3975], [50, 0.395], [60, 0.391], [75, 0.389], [90, 0.388], [105, 0.385], [120, 0.386], [135, 0.391], [150, 0.398], [160, 0.4015], [170, 0.404], [180, 0.405]])
export const LAPP = kurva([[-60, 0.036], [15, 0.036], [30, 0.038], [40, 0.041], [50, 0.042], [62, 0.046], [75, 0.046], [90, 0.043], [110, 0.04], [130, 0.032], [150, 0.026], [170, 0.022]])
export const vinkel = (y, z) => { const v = (Math.atan2(y - NAV, z - AXEL) * 180) / Math.PI; return v < -90 ? v + 360 : v }
/** Avståndet från hjulhusets kant utåt på plåten. Framför hjulet, under navets höjd, går kanten rakt ner. */
export const franHjul = (y, z) => (y < NAV && z > AXEL ? z - AXEL - HJUL(0) : Math.hypot(y - NAV, z - AXEL) - HJUL(vinkel(y, z)))

/** Ytan ovanför vecket, som avstånd från noslinjen. */
const ovan = (s, y) => -LUT(s) * (y - YVECK(s))
const topp0 = (w, d) => (w / 4) * Math.exp(-((d / (1.3 * w + 0.004)) ** 2)) // rundningen får inte flytta själva vecket
/** Hörnet framför hjulhuset. `fena` ger hur långt det står ut under vecket. */
export const hornet = (fena) => (s, y) => {
  const yv = YVECK(s), w = RUND(s), f = fena(s, Math.min(y, yv))
  return smin(ovan(s, y) + UTAT(s), y < yv ? f : f + 0.15 * (y - yv), w) + topp0(w, y - yv)
}
/** Panelen mellan vecket och yg, som är inbuktad g meter längst ner. */
export const panelen = (s, y, yg, g) => { const yv = YVECK(s), w = Math.min(0.016, RUND(s)), t = (yv - y) / (yv - yg); return smin(ovan(s, y), -g * (0.75 * t + 0.25 * t * t), w) + topp0(w, y - yv) }
/** Mjuk övergång från mittpartiet till hörnet mellan x = a och a + b. */
export const tillHorn = (mitt, horn, a, b) => (s, y) => { const t = Math.max(0, Math.min(1, (bas(s)[0] - a) / b)), g = t * t * t * (t * (6 * t - 15) + 10); return g <= 0 ? mitt(s, y) : g >= 1 ? horn(s, y) : mitt(s, y) * (1 - g) + horn(s, y) * g }
/** Läppen runt hjulhuset är planare än kroppen, så att det blir ett veck där den börjar. */
export const medLapp = (kropp) => (s, y) => { const o = kropp(s, y); if (bas(s)[0] < 0.82) return o; const q = lage(s, y, o), d = franHjul(y, q[2]) - LAPP(vinkel(y, q[2])); return d < 0 ? o + 0.2 * Math.max(d, -0.06) : o }

// --- Linjer i (s, y) ---
/** Jämnt fördelade punkter längs en mjuk linje genom punkterna [x, y]. */
export const linje = (P, n) => { const K = P.map(([x, y]) => [vid(x), y]), L = [0]; for (let i = 1; i < K.length; i++) L.push(L[i - 1] + Math.hypot(K[i][0] - K[i - 1][0], K[i][1] - K[i - 1][1])); const a = kurva(K.map((k, i) => [L[i] + 1, k[0]])), b = kurva(K.map((k, i) => [L[i] + 1, k[1]])); return Array.from({ length: n + 1 }, (_, i) => { const l = (L.at(-1) * i) / n + 1; return [a(l), b(l)] }) }
/** Avstånd till en linje, och hur långt längs den (0..1) den närmaste punkten ligger. */
export const till = (L, s, y) => { let bast = 1e9, q = 0; for (let i = 0; i < L.length - 1; i++) { const [a, b] = [L[i], L[i + 1]], ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((s - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy))), d = Math.hypot(s - a[0] - t * ux, y - a[1] - t * uy); if (d < bast) { bast = d; q = (i + t) / (L.length - 1) } } return [bast, q] }
/** Ligger punkten inne i ytan? */
export const inom = (F) => (s, y) => { let r = false; for (let i = 0, j = F.length - 1; i < F.length; j = i++) { const [a, b] = [F[i], F[j]]; if (a[1] > y !== b[1] > y && s < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) r = !r } return r }

// --- Nät ---
export const hornpunkt = (o, p, n, c, skugga = 0) => { o.p.push(...p); o.n.push(...n); if (o.c) o.c.push(...(c ?? [255, 255, 255, 255])); if (o.uv) o.uv.push(0, skugga); return o.p.length / 3 - 1 }
/** En triangel vänd åt samma håll som sina normaler. */
export const triangel = (o, a, b, c) => { const P = [a, b, c].map((i) => o.p.slice(i * 3, i * 3 + 3)), g = kryss(P[1].map((v, k) => v - P[0][k]), P[2].map((v, k) => v - P[0][k])); if (Math.hypot(...g) < 1e-10) return; const n = [0, 1, 2].map((k) => o.n[a * 3 + k] + o.n[b * 3 + k] + o.n[c * 3 + k]); o.ix.push(...(g[0] * n[0] + g[1] * n[1] + g[2] * n[2] >= 0 ? [a, b, c] : [a, c, b])) }
