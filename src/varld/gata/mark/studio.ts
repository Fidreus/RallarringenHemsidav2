import type { Mesh } from 'three/webgpu'
import { skapaMark } from '../../mark'
import type { Sammanhang, StudioScen } from '../../typer'
import { skapaGatumark } from './index'

/** `&fardig=1` visar även den färdiga marken runt nr 66, utan dess gamla omgivning (omrade() i mark/ytor.ts), som den här marken ersätter. */
export default async (ctx: Sammanhang): Promise<StudioScen> => {
  const del = await skapaGatumark(ctx)
  if (!new URLSearchParams(location.search).has('fardig')) return { del, golv: false }
  const mark = await skapaMark(ctx), bort: Mesh[] = []
  mark.grupp.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; m.geometry.computeBoundingSphere(); if (m.geometry.boundingSphere!.radius > 200) bort.push(m) })
  bort.forEach((m) => m.removeFromParent())
  return { del: [del, mark], golv: false }
}
