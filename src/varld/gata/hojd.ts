/** Markens höjd längs hela gatan i världskoordinater, uppmätt i drönarfilmen, med vallen mot Kungsgårdsvägen (vall.ts). 0 = gatan utanför nr 66. Ren räkning utan three, så att även spelets regler kan läsa den. */
import data from '../../../data/hojd.json'
import { vall } from './vall'

const { x0, z0, steg, nx, nz } = data
const mm = new Int16Array(Uint8Array.from(atob(data.mm), (c) => c.charCodeAt(0)).buffer)
const klamp = (v: number, hogst: number) => (v < 0 ? 0 : v > hogst ? hogst : v)

/** Marken utan vallen: mjuk yta (kubisk B-spline) genom mätnätet, inga veck i lutningen. Utanför nätet gäller kantens höjd. Kameror som flyger högt följer den här. */
export function grundhojd(x: number, z: number): number {
  const u = klamp((x - x0) / steg, nx - 1), v = klamp((z - z0) / steg, nz - 1), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
  const a2 = a * a, a3 = a2 * a, b2 = b * b, b3 = b2 * b
  const wx0 = (1 - 3 * a + 3 * a2 - a3) / 6, wx1 = (4 - 6 * a2 + 3 * a3) / 6, wx2 = (1 + 3 * a + 3 * a2 - 3 * a3) / 6, wx3 = a3 / 6
  const i0 = i > 0 ? i - 1 : 0, i2 = i + 1 < nx ? i + 1 : nx - 1, i3 = i + 2 < nx ? i + 2 : nx - 1
  let y = 0
  for (let k = 0; k < 4; k++) {
    const r = klamp(j + k - 1, nz - 1) * nx, w = k === 0 ? (1 - 3 * b + 3 * b2 - b3) / 6 : k === 1 ? (4 - 6 * b2 + 3 * b3) / 6 : k === 2 ? (1 + 3 * b + 3 * b2 - 3 * b3) / 6 : b3 / 6
    y += w * (wx0 * mm[r + i0] + wx1 * mm[r + i] + wx2 * mm[r + i2] + wx3 * mm[r + i3])
  }
  return y / 1000
}
/** Marken som den ligger: grunden med vallen ovanpå. */
export function hojd(x: number, z: number): number { const y = grundhojd(x, z); return y + vall(x, z, y) }

/** Lutningen [dy/dx, dy/dz]. */
export function lutning(x: number, z: number, e = 0.5): [number, number] {
  return [(hojd(x + e, z) - hojd(x - e, z)) / (2 * e), (hojd(x, z + e) - hojd(x, z - e)) / (2 * e)]
}
