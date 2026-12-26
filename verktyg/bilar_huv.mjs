// Huven och framskärmarna på Model 3 Highland, uppmätta i foton rakt framifrån och från sidan. Körs av bilar_fin.mjs, före fronten.
// Bilens egna mått: x i sidled, y uppåt, z framåt, i meter. Vindrutans nederkant ligger vid z 0.9 till 1.1, lyktorna börjar vid z 1.7.
//   Fogen mellan huv och skärm gick in som en midja. Plåten glider längs sin egen yta tills fogen är den jämna linjen ut mot vindrutans hörn.
import { kurva, mjuk } from './bilar_matt.mjs'

const omvand = (P) => [...P].sort((a, b) => a[0] - b[0])
/** Fogens x vid varje z, som den var och som den ska vara. */
const FOG = kurva(omvand([[2.13, 0.433], [2.08, 0.451], [2.01, 0.468], [1.95, 0.479], [1.9, 0.4835], [1.78, 0.486], [1.6, 0.482], [1.43, 0.482], [1.25, 0.4975], [1.15, 0.5145], [1.08, 0.5345], [1.045, 0.548], [1.01, 0.5635], [0.972, 0.587], [0.93, 0.612], [0.9, 0.625]]))
export const NYFOG = kurva(omvand([[2.13, 0.433], [2.08, 0.451], [2.01, 0.469], [1.95, 0.487], [1.9, 0.502], [1.78, 0.534], [1.6, 0.58], [1.38, 0.638], [1.22, 0.674], [1.07, 0.698], [0.97, 0.706], [0.9, 0.7]]))
/** Så långt ut glider plåten: innanför lyktan framtill, dörrhörnet baktill. */
const UTE = kurva(omvand([[2.1, 0.53], [2, 0.6], [1.9, 0.67], [1.8, 0.73], [1.7, 0.79], [1.6, 0.84], [1, 0.84], [0.9, 0.775]])), INNE = 0.28
/** Plåtens bakkant mot vindrutan och dörren, z vid varje x. */
const BAK = kurva([[0, 1.108], [0.3, 1.094], [0.342, 1.081], [0.384, 1.063], [0.418, 1.047], [0.459, 1.026], [0.501, 1.002], [0.534, 0.982], [0.573, 0.957], [0.612, 0.93], [0.632, 0.908], [0.668, 0.901], [0.71, 0.892], [0.8, 0.892]])
/** Så mycket skärmens krön höjs vid varje z. Görs i flytten i bilar_front.mjs, tillsammans med lyktorna, så att ytan blir slät. */
export const HOJD = kurva([[0.86, 0], [0.92, 0.014], [1, 0.034], [1.1, 0.046], [1.2, 0.052], [1.3, 0.056], [1.42, 0.056], [1.52, 0.053], [1.62, 0.048], [1.72, 0.038], [1.82, 0.023], [1.95, 0]])
/** Var en punkt på plåten hamnar när den glider. */
function glid(x, z) {
  if (z > 2.1 || x <= INNE) return [x, z]
  const a = FOG(z), b = NYFOG(z), u = UTE(z); if (x >= u) return [x, z]
  const X = kurva([[0, 0], [INNE, INNE], [a, b], [u, u], [1.2, 1.2]])(x), d = z - BAK(x)
  return [X, z + (BAK(X) - BAK(x)) * mjuk(0.16, 0, d)]
}

/** Den gamla plåtens höjd som ett rutnät, där springorna är ifyllda. */
function hojdkarta(lack) {
  const D = 0.008, NX = 125, NZ = 190, Z0 = 0.7, H = new Float64Array(NX * NZ).fill(-1), { p, ix } = lack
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
  const Y = (x, z) => { const u = Math.max(0, Math.min(NX - 1.001, x / D)), v = Math.max(0, Math.min(NZ - 1.001, (z - Z0) / D)), a = Math.floor(u), b = Math.floor(v), s = u - a, t = v - b, q = b * NX + a; return (H[q] * (1 - s) + H[q + 1] * s) * (1 - t) + (H[q + NX] * (1 - s) + H[q + NX + 1] * s) * t }
  const e = 0.006, lut = (x, z) => [(Y(x + e, z) - Y(Math.abs(x - e), z)) / (2 * e), (Y(x, z + e) - Y(x, z - e)) / (2 * e)]
  return { Y, lut }
}
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l) }

/** `karta` räknas ut på den noggranna modellen och används på båda. */
export const matHuv = (nat) => hojdkarta(nat.lack)
export function huv(nat, { Y, lut }) {
  for (const [namn, o] of Object.entries(nat)) for (let i = 0; i < o.p.length; i += 3) {
    let [x, y, z] = o.p.slice(i, i + 3), n = o.n.slice(i, i + 3); const sg = x < 0 ? -1 : 1; x *= sg; n[0] *= sg
    if (z < 0.86 || z > 2.12 || y < 0.6 || x > 0.95) continue
    const c = o.c?.slice((i / 3) * 4, (i / 3) * 4 + 4), h = y - Y(x, z), springa = namn === 'detalj' && c[0] === 16 && c[3] === 230
    // Lacken och det svarta i springorna glider. Allt som ligger bakom plåtens bakkant hör till vindrutan eller dörren
    if ((namn === 'lack' && h > -0.02 && z > BAK(x) - 0.003) || (springa && Math.abs(h) < 0.03 && z > BAK(x) - 0.03)) {
      const [X, Z] = glid(x, z); if (X !== x) { if (n[1] > 0.3) { const a = lut(x, z), b = lut(X, Z); n = norm([n[0] / n[1] + a[0] - b[0], 1, n[2] / n[1] + a[1] - b[1]]) } y = Y(X, Z) + h; x = X; z = Z }
    }
    o.p.splice(i, 3, x * sg, y, z); o.n.splice(i, 3, n[0] * sg, n[1], n[2])
  }
}
