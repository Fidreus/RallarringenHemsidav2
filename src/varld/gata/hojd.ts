/**
 * Markens höjd i världskoordinater, uppmätt i drönarfilmen och drönarfotona. 0 = gatan utanför nr 66. Rallarringen, tomterna och infarten läses ur ett nät på två
 * meter (data/hojd.json, verktyg/gata_hojd.py), vägarna och kvarteren runt om ur ett på fyra (data/hojd-ute.json, verktyg/hojd_ute.mjs). Ovanpå ligger vallen
 * mot Kungsgårdsvägen (vall.ts), jorden bakom stödmuren vid nr 5 (stodmur.ts) och skärningarna ner till gångtunnlarna (skarning.ts). Ren räkning utan three,
 * så att även spelets regler kan läsa den.
 */
import ute from '../../../data/hojd-ute.json'
import data from '../../../data/hojd.json'
import { skarning, skarningTackt } from './skarning'
import { bakomMuren } from './stodmur'
import { vall } from './vall'

const { x0, z0, steg, nx, nz } = data
const klamp = (v: number, hogst: number) => (v < 0 ? 0 : v > hogst ? hogst : v), tal = (s: string) => new Int16Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer)
const mm = tal(data.mm), mmUte = tal(ute.mm), { x0: ux0, z0: uz0, steg: usteg, nx: unx, nz: unz } = ute
/** Hur mycket av ytan runt om som gäller, 0 till 255 i samma nät som hojd.json: 0 på gatan och tomterna. Packad som antal och värde. */
const vikt = new Int16Array(nx * nz)
{ const p = new Uint16Array(tal(ute.vikt).buffer); for (let i = 0, n = 0; i < p.length; i += 2) { vikt.fill(p[i + 1], n, n + p[i]); n += p[i] } }
/** Per ruta: 0 = bara gatans nät räknas, 1 = övergången, 2 = bara nätet runt om. */
const vilket = new Uint8Array(nx * nz)
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  let minst = 255, storst = 0
  for (let b = j > 0 ? j - 1 : 0; b <= j + 2 && b < nz; b++) for (let a = i > 0 ? i - 1 : 0; a <= i + 2 && a < nx; a++) { const v = vikt[b * nx + a]; if (v < minst) minst = v; if (v > storst) storst = v }
  vilket[j * nx + i] = storst === 0 ? 0 : minst === 255 ? 2 : 1
}

/** Mjuk yta (kubisk B-spline) genom ett nät, inga veck i lutningen. Utanför nätet gäller kantens värde. */
function yta(d: Int16Array, nx: number, nz: number, u: number, v: number): number {
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
  const a2 = a * a, a3 = a2 * a, b2 = b * b, b3 = b2 * b
  const wx0 = (1 - 3 * a + 3 * a2 - a3) / 6, wx1 = (4 - 6 * a2 + 3 * a3) / 6, wx2 = (1 + 3 * a + 3 * a2 - 3 * a3) / 6, wx3 = a3 / 6
  const i0 = i > 0 ? i - 1 : 0, i2 = i + 1 < nx ? i + 1 : nx - 1, i3 = i + 2 < nx ? i + 2 : nx - 1
  let y = 0
  for (let k = 0; k < 4; k++) {
    const r = klamp(j + k - 1, nz - 1) * nx, w = k === 0 ? (1 - 3 * b + 3 * b2 - b3) / 6 : k === 1 ? (4 - 6 * b2 + 3 * b3) / 6 : k === 2 ? (1 + 3 * b + 3 * b2 - 3 * b3) / 6 : b3 / 6
    y += w * (wx0 * d[r + i0] + wx1 * d[r + i] + wx2 * d[r + i2] + wx3 * d[r + i3])
  }
  return y
}
const runtom = (x: number, z: number) => yta(mmUte, unx, unz, klamp((x - ux0) / usteg, unx - 1), klamp((z - uz0) / usteg, unz - 1)) / 1000
/** Marken utan vallen och skärningarna. Kameror som flyger högt följer den här. */
export function grundhojd(x: number, z: number): number {
  const u = (x - x0) / steg, v = (z - z0) / steg
  if (!(u >= 0 && v >= 0 && u <= nx - 1 && v <= nz - 1)) return runtom(x, z)
  const slag = vilket[Math.floor(v) * nx + Math.floor(u)]
  if (slag === 2) return runtom(x, z)
  const y = yta(mm, nx, nz, u, v) / 1000
  if (slag === 0) return y
  return y + (runtom(x, z) - y) * (yta(vikt, nx, nz, u, v) / 255)
}
/** Marken som den ligger: den översta ytan. Över en tunnel är det vägen, i skärningen utanför är det stigen. Det som är nere i röret står i tunnel.ts. */
export function hojd(x: number, z: number): number { return hojdMark(x, z, -0.3) }
/** Som hojd, men bakom stödmuren stiger marken först `fran` meter in från framsidan. Den som ritar marken lägger stigningen inne i muren, så att nätets rutor inte sticker ut. */
export function hojdMark(x: number, z: number, fran: number): number { const y = grundhojd(x, z); return skarning(x, z, y + vall(x, z, y)) + bakomMuren(x, z, fran) }
/** Som hojd, men med slänten rakt över tunnlarnas mynningar. Bara för den som ritar marken runt dem. */
export function hojdTackt(x: number, z: number): number { const y = grundhojd(x, z); return skarningTackt(x, z, y + vall(x, z, y)) }

/** Lutningen [dy/dx, dy/dz]. */
export function lutning(x: number, z: number, e = 0.5): [number, number] {
  return [(hojd(x + e, z) - hojd(x - e, z)) / (2 * e), (hojd(x, z + e) - hojd(x, z - e)) / (2 * e)]
}
