import { Quaternion, Vector3, type BufferGeometry, type InstancedMesh, type Mesh } from 'three/webgpu'
import { skapaMark } from '../../mark'
import type { Sammanhang, StudioScen } from '../../typer'
import { skapaGatumark } from './index'
import { hojdRam } from './nat'

/** `&fardig=1` visar även den färdiga marken runt nr 66, lyft till hojd(x, z) och utan sin gamla omgivning (omrade() i mark/ytor.ts), som den här marken ersätter. */
export default async (ctx: Sammanhang): Promise<StudioScen> => {
  const del = await skapaGatumark(ctx)
  if (!new URLSearchParams(location.search).has('fardig')) return { del, golv: false }
  const mark = await skapaMark(ctx), bort: Mesh[] = [], lyfta = new Set<BufferGeometry>()
  mark.grupp.traverse((o) => {
    const m = o as Mesh, noll = new Vector3()
    if (!m.isMesh) return
    m.geometry.computeBoundingSphere()
    if (m.geometry.boundingSphere!.radius > 200) { bort.push(m); return }
    if ((m as unknown as InstancedMesh).isInstancedMesh || lyfta.has(m.geometry) || m.position.distanceTo(noll) > 0 || m.quaternion.angleTo(new Quaternion()) > 0) return
    lyfta.add(m.geometry)
    const p = m.geometry.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + hojdRam(p.getX(i), p.getZ(i)))
  })
  bort.forEach((m) => m.removeFromParent())
  return { del: [del, mark], golv: false }
}
