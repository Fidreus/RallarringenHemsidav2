/** Var det långa gräset växer: på mattan i matt.ts, men aldrig ut över plattorna, kantstenen eller gatan som marken ritar dem. Utan three. Marken måste vara byggd först. */
import { gronska } from '../../gata/mark/former'
import { ur12 } from '../vagar'
import { RAMEN, RUTA, innanfor } from './grasrutor'

/** Ger meter in från gräsets kant i ramen för nr 12, negativt utanför och aldrig mer än LANGST. */
export const LANGST = 0.5
export function skapaYta(): (X: number, Z: number) => number {
  const S = RUTA, nx = Math.ceil((RAMEN.x1 - RAMEN.x0) / S) + 1, nz = Math.ceil((RAMEN.z1 - RAMEN.z0) / S) + 1, inne = new Float32Array(nx * nz).fill(LANGST), ute = new Float32Array(nx * nz).fill(LANGST), snett = S * Math.SQRT2
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const X = RAMEN.x0 + i * S, Z = RAMEN.z0 + j * S, d = innanfor(X, Z), n = j * nx + i
    if (d < -0.2) { inne[n] = 0; continue }
    // Gräset tonar ut på tolv centimeter i kartan, sex på var sida om kanten
    const g = (gronska(...ur12(X, Z)) - 0.5) * 0.12, v = Math.min(d, g < 0.055 ? g : LANGST)
    inne[n] = Math.max(0, v); ute[n] = v > 0 ? 0 : v > -0.055 ? -v : LANGST
  }
  // Avståndet sprids i två svep
  for (const a of [inne, ute]) for (const h of [1, -1]) for (let q = 0; q < nx * nz; q++) {
    const n = h > 0 ? q : nx * nz - 1 - q, i = n % nx, j = (n - i) / nx, fi = i - h >= 0 && i - h < nx, fj = j - h >= 0 && j - h < nz
    if (fi) a[n] = Math.min(a[n], a[n - h] + S)
    if (fj) { a[n] = Math.min(a[n], a[n - h * nx] + S); if (fi) a[n] = Math.min(a[n], a[n - h * nx - h] + snett); if (i + h >= 0 && i + h < nx) a[n] = Math.min(a[n], a[n - h * nx + h] + snett) }
  }
  return (X, Z) => {
    const u = Math.min(nx - 1.001, Math.max(0, (X - RAMEN.x0) / S)), w = Math.min(nz - 1.001, Math.max(0, (Z - RAMEN.z0) / S)), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, v = (n: number) => inne[n] - ute[n], n = j * nx + i
    return (v(n) * (1 - a) + v(n + 1) * a) * (1 - b) + (v(n + nx) * (1 - a) + v(n + nx + 1) * a) * b
  }
}
