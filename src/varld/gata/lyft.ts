/**
 * Lyfter det som är byggt på platt mark till markens uppmätta höjd. Allt räknas i den egna ramen hos `rot` (husramen eller världen), och `h` svarar i samma ram.
 *   lyft(rot, h)      allt under rot. Det som har ett eget läge (position) är en sak och flyttas hel. Nät i ramens egna mått följer marken hörn för hörn, instanser en och en.
 *   lyftNat(p, h)     en lista med hörn (x, y, z, x, y, z …) innan den blir ett nät
 */
import { Box3, Vector3, type BufferAttribute, type BufferGeometry, type InstancedMesh, type Light, type Mesh, type Object3D, type Sphere, type SpotLight } from 'three/webgpu'

export type Hojd = (x: number, z: number) => number
/** Instansattribut som bär läget i de egna instansierade näten (korten, stråna och skogen). */
const LAGEN = ['iP', 'gP', 'sP']

export function lyftNat(p: number[], h: number | Hojd) { for (let i = 0; i < p.length; i += 3) p[i + 1] += typeof h === 'number' ? h : h(p[i], p[i + 2]); return p }

/** Flyttar ett klot efter marken och låter det växa så mycket som marken skiljer inom det. */
function lyftKlot({ center: c, radius: r }: Sphere, h: Hojd) {
  const y = h(c.x, c.z)
  let mest = 0
  for (const k of [0.5, 1]) for (let i = 0; i < 8; i++) mest = Math.max(mest, Math.abs(h(c.x + Math.cos(i * 0.785) * r * k, c.z + Math.sin(i * 0.785) * r * k) - y))
  c.y += y
  return mest
}
const E = 0.12
function lyftGeometri(g: BufferGeometry, h: Hojd, klara: Set<unknown>, lutning: boolean) {
  if (klara.has(g)) return
  klara.add(g)
  if (g.boundingSphere) g.boundingSphere.radius += lyftKlot(g.boundingSphere, h)
  const namn = LAGEN.find((n) => g.getAttribute(n)), p = g.getAttribute(namn ?? 'position') as BufferAttribute
  if (klara.has(p)) return
  klara.add(p)
  const n = lutning && !namn ? (g.getAttribute('normal') as BufferAttribute | undefined) : undefined, bas = namn ? undefined : (g.getAttribute('bas') as BufferAttribute | undefined)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = h(x, z)
    p.setY(i, p.getY(i) + y)
    if (bas) bas.setX(i, bas.getX(i) + y)
    if (!n) continue
    const ny = n.getY(i), ax = n.getX(i) - ((h(x + E, z) - h(x - E, z)) / (2 * E)) * ny, az = n.getZ(i) - ((h(x, z + E) - h(x, z - E)) / (2 * E)) * ny, l = Math.hypot(ax, ny, az) || 1
    n.setXYZ(i, ax / l, ny / l, az / l)
  }
  if (g.boundingBox) g.computeBoundingBox()
}
const egetLage = (o: Object3D) => { const e = o.matrix.elements; return Math.abs(e[12]) + Math.abs(e[13]) + Math.abs(e[14]) + Math.abs(e[0] - 1) + Math.abs(e[5] - 1) + Math.abs(e[10] - 1) > 1e-6 }

export function lyft<T extends Object3D>(rot: T, h: Hojd, { lutning = true, hoppa }: { /** Vrid normalerna med marken. */ lutning?: boolean; /** Grenar som redan ligger rätt. */ hoppa?: (o: Object3D) => boolean } = {}): T {
  const klara = new Set<unknown>(), v = new Vector3()
  const hel = (o: Object3D) => { if (klara.has(o)) return; klara.add(o); const p = o.position; if (p.x || p.z) v.copy(p); else new Box3().setFromObject(o).getCenter(v); p.y += h(v.x, v.z); o.updateMatrix() }
  const ga = (o: Object3D) => {
    if (klara.has(o) || hoppa?.(o)) return
    if (o.matrixAutoUpdate) o.updateMatrix()
    // Lampor flyttas med sitt mål
    if ((o as Light).isLight) { if ((o as SpotLight).target) hel((o as SpotLight).target); return hel(o) }
    if (egetLage(o)) return hel(o)
    if ((o as InstancedMesh).isInstancedMesh) {
      const { instanceMatrix: m, boundingSphere, boundingBox } = o as InstancedMesh, a = m.array
      for (let i = 0; i < a.length; i += 16) a[i + 13] += h(a[i + 12], a[i + 14])
      if (boundingSphere) (o as InstancedMesh).computeBoundingSphere()
      if (boundingBox) (o as InstancedMesh).computeBoundingBox()
    } else if ((o as Mesh).isMesh) lyftGeometri((o as Mesh).geometry, h, klara, lutning)
    o.children.forEach(ga)
  }
  rot.children.forEach(ga)
  return rot
}
