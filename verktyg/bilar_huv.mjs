// Huven och framskärmarna på Model 3 Highland, uppmätta i foton rakt framifrån och från sidan. Körs av bilar_fin.mjs, före fronten.
// Bilens egna mått: x i sidled, y uppåt, z framåt, i meter. Vindrutans nederkant ligger vid z 0.9 till 1.1, lyktorna börjar vid z 1.7.
//   Fogen mellan huv och skärm gick in som en midja. Plåten glider längs sin egen yta tills fogen är den jämna linjen ut mot vindrutans hörn.
import { bitar, finare, flytta, kurva, mjuk, platar } from './bilar_matt.mjs'

const omvand = (P) => [...P].sort((a, b) => a[0] - b[0])
/** Fogens x vid varje z, som den var och som den ska vara. */
const FOG = kurva(omvand([[2.13, 0.433], [2.08, 0.451], [2.01, 0.468], [1.95, 0.479], [1.9, 0.4835], [1.78, 0.486], [1.6, 0.482], [1.43, 0.482], [1.25, 0.4975], [1.15, 0.5145], [1.08, 0.5345], [1.045, 0.548], [1.01, 0.5635], [0.972, 0.587], [0.93, 0.612], [0.9, 0.625]]))
const NYFOG = kurva(omvand([[2.13, 0.433], [2.08, 0.451], [2.01, 0.477], [1.95, 0.5], [1.9, 0.518], [1.78, 0.555], [1.6, 0.608], [1.42, 0.65], [1.32, 0.671], [1.2, 0.69], [1.07, 0.703], [0.97, 0.706], [0.9, 0.7]]))
/** Så långt ut glider plåten: innanför lyktan framtill, dörrhörnet baktill. */
const UTE = kurva(omvand([[2.1, 0.53], [2, 0.6], [1.9, 0.67], [1.8, 0.73], [1.7, 0.79], [1.6, 0.84], [1, 0.84], [0.9, 0.775]])), INNE = 0.28
/** Plåtens bakkant mot vindrutan och dörren, z vid varje x. */
const BAK = kurva([[0, 1.108], [0.3, 1.094], [0.342, 1.081], [0.384, 1.063], [0.418, 1.047], [0.459, 1.026], [0.501, 1.002], [0.534, 0.982], [0.573, 0.957], [0.612, 0.93], [0.632, 0.908], [0.668, 0.901], [0.71, 0.8935], [0.733, 0.889], [0.748, 0.8895], [0.768, 0.895], [0.786, 0.899]])
/** Skärmens krön: hur långt ut det ligger och hur mycket plåten dras uppåt där. Görs i flytten i bilar_front.mjs, tillsammans med lyktorna, så att ytan blir slät. Flytten är mjuk och når inte ända fram: krönet hamnar 1 till 2 cm lägre än talen. */
export const KRON = kurva([[0.98, 0.751], [1.1, 0.74], [1.26, 0.711], [1.42, 0.673], [1.58, 0.63], [1.7, 0.6]]), HOJD = kurva([[0.98, 0.034], [1.1, 0.053], [1.26, 0.063], [1.42, 0.064], [1.58, 0.058], [1.7, 0.046]])
/** Var en punkt på plåten hamnar när den glider. */
function glid(x, z) {
  if (z > 2.1 || x <= INNE) return [x, z]
  const a = FOG(z), b = NYFOG(z), u = UTE(z); if (x >= u) return [x, z]
  const X = kurva([[0, 0], [INNE, INNE], [a, b], [u, u], [1.2, 1.2]])(x), d = z - BAK(x)
  return [X, z + (BAK(X) - BAK(x)) * mjuk(0.16, 0, d)]
}

/** Huvens och skärmarnas höjd som ett rutnät, där springorna är ifyllda och ytan fortsätter en bit utanför kanterna. Stolparna räknas inte. */
function hojdkarta(lack) {
  const D = 0.008, NX = 125, NZ = 190, Z0 = 0.7, H = new Float64Array(NX * NZ).fill(-1), { p } = lack, P = platar(lack), ix = lack.ix.filter((_, q, A) => (P.huv.has(A[q - (q % 3)]) || P.vanster.has(A[q - (q % 3)]) || P.stot.has(A[q - (q % 3)])))
  for (let t = 0; t < ix.length; t += 3) {
    const [i, j, k] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3], ya = (p[j] - p[i]) * (p[k + 2] - p[i + 2]) - (p[k] - p[i]) * (p[j + 2] - p[i + 2]); if (Math.abs(ya) < 1e-10) continue
    const x = [p[i], p[j], p[k]], z = [p[i + 2], p[j + 2], p[k + 2]]
    for (let b = Math.max(0, Math.ceil((Math.min(...z) - Z0) / D)); b <= Math.min(NZ - 1, Math.floor((Math.max(...z) - Z0) / D)); b++) for (let a = Math.max(0, Math.ceil(Math.min(...x) / D)); a <= Math.min(NX - 1, Math.floor(Math.max(...x) / D)); a++) {
      const X = a * D, Z = Z0 + b * D, e = ((X - p[i]) * (p[k + 2] - p[i + 2]) - (p[k] - p[i]) * (Z - p[i + 2])) / ya, f = ((p[j] - p[i]) * (Z - p[i + 2]) - (X - p[i]) * (p[j + 2] - p[i + 2])) / ya
      if (e < 0 || f < 0 || e + f > 1) continue
      const y = p[i + 1] + e * (p[j + 1] - p[i + 1]) + f * (p[k + 1] - p[i + 1]); if (y > 0.6 && y > H[b * NX + a]) H[b * NX + a] = y
    }
  }
  for (let v = 0; v < 60; v++) { const G = H.slice(); let kvar = 0; for (let b = 0; b < NZ; b++) for (let a = 0; a < NX; a++) { if (G[b * NX + a] >= 0) continue; let s = 0, n = 0; for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const A = a + i, B = b + j; if (A < 0 || B < 0 || A >= NX || B >= NZ || G[B * NX + A] < 0) continue; s += G[B * NX + A]; n++ } if (n) H[b * NX + a] = s / n; else kvar++ } if (!kvar) break }
  for (let v = 0; v < 3; v++) { const G = H.slice(); for (let b = 1; b < NZ - 1; b++) for (let a = 0; a < NX - 1; a++) H[b * NX + a] = (4 * G[b * NX + a] + G[b * NX + Math.abs(a - 1)] + G[b * NX + a + 1] + G[(b - 1) * NX + a] + G[(b + 1) * NX + a]) / 8 }
  // Mjuk yta genom rutnätet (kubisk spline), så att plåten inte får spår av rutorna
  const vikt = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6]
  const Y = (x, z) => { const u = Math.min(NX - 2.001, Math.abs(x) / D), v = Math.max(1, Math.min(NZ - 2.001, (z - Z0) / D)), a = Math.floor(u), b = Math.floor(v), U = vikt(u - a), V = vikt(v - b); let y = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) y += U[i] * V[j] * H[(b + j - 1) * NX + Math.abs(a + i - 1)]; return y }
  return { Y }
}

/** Huvens två veck, från vindrutans hörn mot nosen: så mycket en mjuk dal sänker plåten. */
const dal = (x, z) => { const d = Math.abs(x) - NYFOG(z) + 0.035; return -0.0085 * mjuk(0.93, 1.2, z) * mjuk(2.2, 1.85, z) * (d < 0 ? mjuk(-0.2, 0, d) : mjuk(0.085, 0, d)) }

/** `karta` räknas ut på den noggranna modellen och används på båda. */
export const matHuv = (nat) => hojdkarta(nat.lack)
export function huv(nat, { Y }, fin) {
  const { lack, detalj } = nat, P = platar(lack), plat = new Set([...P.huv, ...P.vanster, ...P.hoger]), langst = ([x, , z]) => { const a = Math.abs(x); return z < 0.88 || z > 2.12 || a < 0.26 || a > 0.86 ? 9 : (!fin && a > 0.4 && a < 0.78 && z - BAK(a) < 0.06 ? 0.02 : z < 1.3 && a > 0.58 ? 0.02 : Math.abs(a - FOG(z)) < 0.05 ? 0.032 : 0.07) * (fin ? 1 : 1.6) }
  // Lacken och plåtarnas svarta kanter i springorna glider längs den gamla ytan. Vindrutan, stolparna och dörrarna är andra delar och står still
  const hojd = (i, o) => o.p[i * 3 + 1] - Y(o.p[i * 3], o.p[i * 3 + 2]), svart = new Set(bitar(detalj).filter((b) => detalj.c[detalj.ix[b.t[0]] * 4] === 16 && b.a[2] > 0.86 && b.b[2] > 2.05).flatMap((b) => b.t.flatMap((t) => detalj.ix.slice(t, t + 3))))
  finare(lack, (m) => (m[1] - Y(m[0], m[2]) > -0.03 ? langst(m) : 9), (a, i) => { if (plat.has(a)) plat.add(i) })
  const W = (x, y, z) => { const sg = x < 0 ? -1 : 1, [X, Z] = glid(x * sg, z); return [X * sg, y + Y(X, Z) - Y(x, z), Z] }
  flytta(lack, W, (i) => plat.has(i) && hojd(i, lack) > -0.03); flytta(detalj, W, (i) => svart.has(i) && Math.abs(hojd(i, detalj)) < 0.03)
  // Den enkla modellen har inget svart under fogen: en smal remsa, så att man inte ser igenom
  if (!fin) for (const sg of [1, -1]) { let f = null; for (let z = 0.93; z < 2.12; z += 0.034) { const x = NYFOG(z), n = [0, 1, 0], r = [x - 0.008, x + 0.008].map((q) => { detalj.p.push(q * sg, Y(q, z) - 0.007, z); detalj.n.push(...n); detalj.c.push(16, 16, 16, 230); detalj.uv.push(0, 0); return detalj.p.length / 3 - 1 }); if (f) detalj.ix.push(...(sg > 0 ? [f[0], r[0], f[1], r[0], r[1], f[1]] : [f[0], f[1], r[0], r[0], f[1], r[1]])); f = r } }
  // Vecken. Allt på huven (plåt, springor, snö) sänks lika mycket
  for (const o of [lack, detalj, nat.sno]) flytta(o, (x, y, z) => [x, y + dal(x, z) * mjuk(0.6, 0.66, y), z], (i) => { const [x, y, z] = o.p.slice(i * 3, i * 3 + 3); return z > 0.9 && z < 2.25 && Math.abs(x) < 0.8 && y > 0.6 })
}
