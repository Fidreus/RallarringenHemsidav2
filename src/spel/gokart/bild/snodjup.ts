/**
 * Hur mycket högre den ritade marken är än reglernas. Snön läses ur markens egna nät: `sno` runt om (gata/mark/nat.ts) och `tjocklek`
 * närmast nr 66 (mark/sno.ts). Slänten bakom timret, gården framför nr 68
 * och fläcken under den stora julgranen finns bara i mark/hojd.ts, som reglerna inte kan läsa utan three.
 * Reglerna räknar med barmark, så att det går lika lätt att köra i jul. Men kartar, halmbalar och skuggor ska stå ovanpå plogvallen
 * i stället för att försvinna i den, och då måste bilden veta hur hög den är.
 *
 * Djupet ligger i rutor: över hela gatan, där de som bor där också läser det (varld/liv), och längs banan så långt den går. Under ett tak ligger
 * ingen snö, så den som kan vara nere i en tunnel skickar med sin höjd.
 */
import { Vector3, type Mesh, type Object3D } from 'three/webgpu'
import { hojd } from '../../../varld/gata/hojd'
import { nivaVarld } from '../../../varld/mark/hojd'
import type { Bit } from '../../../varld/gata/samnat'
import type { Bana } from '../typer'

const STEG = 0.3, X0 = -105, Z0 = -145 //   rutnätets steg och var det räknas ifrån
const S = 54, BIT = STEG * S, KANT = S + 1 // steg per ruta, 16,2 m. Varje ruta har sina grannars första rad också
const GATAN = [14, 16] //                   så många rutor som täcker gatan, från X0 och Z0
const NARA = 32, VAGG = 6 //                så långt från mittlinjen och från det man kan köra emot finns djupet, meter
const VANING = 1 //                         skiljer två nät mer än så i höjd ligger det ena under det andra: då gäller det översta

let banan: Bana | null = null, djup: Float32Array | null = null, tabell = new Int32Array(0), tx = 0, tz = 0, bredd = 0, langd = 0, tak: Bana['tak'] | null = null

/** Vilka rutor som behövs: en tabell över dem, och hur många de är. */
function rutor(bana: Bana | null) {
  const alla = new Set<string>(), runt = (x: number, z: number, r: number) => { for (let i = Math.floor((x - r - X0) / BIT); i <= Math.floor((x + r - X0) / BIT); i++) for (let j = Math.floor((z - r - Z0) / BIT); j <= Math.floor((z + r - Z0) / BIT); j++) alla.add(`${i},${j}`) }
  for (let i = 0; i < GATAN[0]; i++) for (let j = 0; j < GATAN[1]; j++) alla.add(`${i},${j}`)
  for (const p of bana?.punkter ?? []) runt(p.x, p.z, NARA)
  for (const { a, b } of bana?.vaggar ?? []) for (let t = 0, n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / BIT) || 1; t <= n; t++) runt(a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n, VAGG)
  const par = [...alla].map((n) => n.split(',').map(Number)), x = par.map((p) => p[0]), z = par.map((p) => p[1])
  tx = Math.min(...x); tz = Math.min(...z); bredd = Math.max(...x) - tx + 1; langd = Math.max(...z) - tz + 1
  tabell = new Int32Array(bredd * langd).fill(-1)
  par.forEach(([i, j], nr) => { tabell[(j - tz) * bredd + i - tx] = nr * KANT * KANT })
  return par.length
}

/** Läser av marken en gång per bygge, och när banan byts. null = ingen snö. Den som inte vet något om banan låter den vara: då gäller den senaste. */
export function lasSnodjup(scen: Object3D | null, bana: Bana | null = banan) {
  banan = bana
  tak = bana?.dack.length ? bana.tak : null
  djup = null
  if (!scen) return
  const d = (djup = new Float32Array(rutor(bana) * KANT * KANT)), hog = new Float32Array(d.length).fill(-1e9), p = new Vector3()
  scen.traverse((o) => {
    const g = (o as Mesh).geometry, t = g?.getAttribute('sno') ?? g?.getAttribute('tjocklek'), ix = g?.index, P = g?.getAttribute('position')
    if (!t || !ix || !P) return
    o.updateWorldMatrix(true, false)
    const n = P.count, v = new Float32Array(n * 3), y = new Float32Array(n)
    for (let i = 0; i < n; i++) { p.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); v[i * 3] = (p.x - X0) / STEG - 0.5; v[i * 3 + 1] = (p.z - Z0) / STEG - 0.5; v[i * 3 + 2] = t.getX(i); y[i] = p.y }
    // Ett samlat nät har bara det som är i bild i sin indexlista (gata/samnat.ts)
    for (const l of (o.userData.bitar as Bit[] | undefined)?.flatMap((b) => b.ix) ?? [ix.array]) for (let i = 0; i < l.length; i += 3) {
      const ia = l[i], ib = l[i + 1], ic = l[i + 2], a = ia * 3, b = ib * 3, c = ic * 3, ax = v[a], az = v[a + 1], bx = v[b], bz = v[b + 1], cx = v[c], cz = v[c + 1]
      const x0 = Math.ceil(Math.min(ax, bx, cx)), x1 = Math.floor(Math.max(ax, bx, cx)), z0 = Math.ceil(Math.min(az, bz, cz)), z1 = Math.floor(Math.max(az, bz, cz))
      if (x0 > x1 || z0 > z1) continue
      const yta = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
      if (!yta) continue
      // Grannens första rad ligger också i rutan före, därför börjar letandet ett steg tidigare
      for (let rj = Math.max(tz, Math.floor((z0 - 1) / S)); rj <= Math.min(tz + langd - 1, Math.floor(z1 / S)); rj++) for (let ri = Math.max(tx, Math.floor((x0 - 1) / S)); ri <= Math.min(tx + bredd - 1, Math.floor(x1 / S)); ri++) {
        const bas = tabell[(rj - tz) * bredd + ri - tx]
        if (bas < 0) continue
        for (let z = Math.max(z0, rj * S); z <= Math.min(z1, rj * S + S); z++) for (let x = Math.max(x0, ri * S); x <= Math.min(x1, ri * S + S); x++) {
          const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / yta, w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / yta
          if (u < -1e-4 || w < -1e-4 || u + w > 1.0001) continue
          const k = bas + (z - rj * S) * KANT + x - ri * S, h = y[ia] + (y[ib] - y[ia]) * u + (y[ic] - y[ia]) * w
          if (h < hog[k] - VANING) continue
          if (h > hog[k] + VANING) d[k] = 0
          hog[k] = Math.max(hog[k], h)
          d[k] = Math.max(0, d[k], v[a + 2] + (v[b + 2] - v[a + 2]) * u + (v[c + 2] - v[a + 2]) * w)
        }
      }
    }
  })
}

/** Meter ovanpå bana.hojd. På dagen 0 överallt utom där mark/hojd.ts lagt marken högre. `y` = höjden hos den som frågar: 0 under ett tak. */
export function snodjup(x: number, z: number, y?: number) {
  if (tak && y !== undefined && tak(x, z, y) !== Infinity) return 0
  const slant = x > -67 && x < -31 && z > 16 && z < 54 ? Math.max(0, nivaVarld(x, z) - hojd(x, z)) : 0
  if (!djup) return slant
  const u = (x - X0) / STEG - 0.5, v = (z - Z0) / STEG - 0.5, i = Math.floor(u), j = Math.floor(v), ri = Math.floor(i / S), rj = Math.floor(j / S)
  if (ri < tx || rj < tz || ri >= tx + bredd || rj >= tz + langd) return slant
  const bas = tabell[(rj - tz) * bredd + ri - tx]
  if (bas < 0) return slant
  const a = u - i, b = v - j, c = bas + (j - rj * S) * KANT + i - ri * S
  return slant + (djup[c] * (1 - a) + djup[c + 1] * a) * (1 - b) + (djup[c + KANT] * (1 - a) + djup[c + KANT + 1] * a) * b
}
