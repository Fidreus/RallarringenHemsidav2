/**
 * studio.html?modul=liv/firare&lage=nyar&kvalitet=mellan&kam=-31,1.6,4.5,-31,1,-1,45   Sällskapet på bar snö, kameran i världens mått.
 * t=SEK låter festen gå så länge innan bilden tas. Verktygen kan köra den vidare med prov.steg i index.ts.
 */
import { BufferAttribute, Group, Mesh, MeshStandardNodeMaterial, PlaneGeometry } from 'three/webgpu'
import { hojd } from '../../gata/hojd'
import { SNOFARG } from '../../miljo'
import { FEST } from '../../nyar/platser'
import { tabla } from '../../nyar/tabla'
import type { Sammanhang, StudioScen } from '../../typer'
import { skapaFirare } from './index'

export default async (ctx: Sammanhang): Promise<StudioScen> => {
  const grupp = new Group(), t0 = performance.now(), f = await skapaFirare(ctx), g = new PlaneGeometry(90, 90, 180, 180).rotateX(-Math.PI / 2), P = g.getAttribute('position') as BufferAttribute, sek = Number(new URLSearchParams(location.search).get('t') ?? 0)
  console.info(`firare: byggda på ${Math.round(performance.now() - t0)} ms`)
  for (let i = 0; i < P.count; i++) { const x = P.getX(i) + FEST.x, z = P.getZ(i) + FEST.z; P.setXYZ(i, x, hojd(x, z), z) }
  g.computeVertexNormals()
  const mark = new Mesh(g, new MeshStandardNodeMaterial({ color: SNOFARG, roughness: 0.9 }))
  mark.receiveShadow = true
  grupp.add(mark, f.grupp)
  f.borja()
  let kord = false
  return {
    golv: false, kamera: [-31, 1.7, 4.4, -30.9, 1.05, -0.4, 45],
    del: [{ grupp, uppdatera(dt, tid, k) { if (!kord) { kord = true; for (let t = 0; t < sek; t += 1 / 30) { tabla.stega(1 / 30); f.uppdatera(1 / 30, tid, k.position) } } f.uppdatera(dt, tid, k.position) }, kasta() { f.kasta(); g.dispose() } }]
  }
}
