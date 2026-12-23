/**
 * Hur mycket högre den ritade marken är än reglernas. Snön läses ur markens egna nät: `sno` runt om (gata/mark/nat.ts) och `tjocklek`
 * närmast nr 66 (mark/sno.ts). Slänten bakom timret, gården framför nr 68
 * och fläcken under den stora julgranen finns bara i mark/hojd.ts, som reglerna inte kan läsa utan three.
 * Reglerna räknar med barmark, så att det går lika lätt att köra i jul. Men kartar, halmbalar och skuggor ska stå ovanpå plogvallen
 * i stället för att försvinna i den, och då måste bilden veta hur hög den är.
 */
import { Vector3, type Mesh, type Object3D } from 'three/webgpu'
import { hojd } from '../../../varld/gata/hojd'
import { nivaVarld } from '../../../varld/mark/hojd'

const RUTA = 0.3, X0 = -105, Z0 = -145, NX = 734, NZ = 817
let djup: Float32Array | null = null

/** Läser av marken en gång per bygge. null = ingen snö. */
export function lasSnodjup(scen: Object3D | null) {
  djup = scen && new Float32Array(NX * NZ)
  const p = new Vector3()
  scen?.traverse((o) => {
    const g = (o as Mesh).geometry, t = g?.getAttribute('sno') ?? g?.getAttribute('tjocklek'), ix = g?.index, P = g?.getAttribute('position')
    if (!djup || !t || !ix || !P) return
    o.updateWorldMatrix(true, false)
    const n = P.count, v = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { p.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); v[i * 3] = (p.x - X0) / RUTA - 0.5; v[i * 3 + 1] = (p.z - Z0) / RUTA - 0.5; v[i * 3 + 2] = t.getX(i) }
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i) * 3, b = ix.getX(i + 1) * 3, c = ix.getX(i + 2) * 3, ax = v[a], az = v[a + 1], bx = v[b], bz = v[b + 1], cx = v[c], cz = v[c + 1]
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(NX - 1, Math.floor(Math.max(ax, bx, cx))), z0 = Math.max(0, Math.ceil(Math.min(az, bz, cz))), z1 = Math.min(NZ - 1, Math.floor(Math.max(az, bz, cz)))
      if (x0 > x1 || z0 > z1) continue
      const yta = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
      if (!yta) continue
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / yta, w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / yta
        if (u >= -1e-4 && w >= -1e-4 && u + w <= 1.0001) djup[z * NX + x] = Math.max(0, djup[z * NX + x], v[a + 2] + (v[b + 2] - v[a + 2]) * u + (v[c + 2] - v[a + 2]) * w)
      }
    }
  })
}

/** Meter ovanpå bana.hojd. På dagen 0 överallt utom där mark/hojd.ts lagt marken högre. */
export function snodjup(x: number, z: number) {
  const slant = x > -67 && x < -31 && z > 16 && z < 54 ? Math.max(0, nivaVarld(x, z) - hojd(x, z)) : 0
  const u = (x - X0) / RUTA - 0.5, v = (z - Z0) / RUTA - 0.5, i = Math.floor(u), j = Math.floor(v)
  if (!djup || i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return slant
  const a = u - i, b = v - j, c = j * NX + i
  return slant + (djup[c] * (1 - a) + djup[c + 1] * a) * (1 - b) + (djup[c + NX] * (1 - a) + djup[c + NX + 1] * a) * b
}
