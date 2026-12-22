// Mätmodell: enkla kroppar ur matt.ts, för att kontrollera måtten mot fotona.
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardNodeMaterial, DoubleSide } from 'three/webgpu'
import { MATT as M, OPPNINGAR, TAKFONSTER, placeraOppning, takhojd } from '../hus/matt'
import { placera66 } from '../plats'
import type { StudioScen } from '../typer'

export default (): StudioScen => {
  const g = placera66(new Group()), vagg = new MeshStandardNodeMaterial({ color: 0xb5ac9b }), tak = new MeshStandardNodeMaterial({ color: 0xb5523c, side: DoubleSide }), rod = new MeshStandardNodeMaterial({ color: 0x2060ff })
  const lada = (x: number, y: number, z: number, b: number, h: number, d: number, m = vagg) => { const o = new Mesh(new BoxGeometry(b, h, d), m); o.position.set(x + b / 2, y + h / 2, z + d / 2); o.castShadow = o.receiveShadow = true; g.add(o); return o }
  const yta = (p: number[][]) => { const b = new BufferGeometry(); b.setAttribute('position', new Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => p[i]), 3)); b.computeVertexNormals(); const o = new Mesh(b, tak); o.castShadow = o.receiveShadow = true; g.add(o) }
  const { bredd: W, djup: D, takfotUtsprang: u, gavelUtsprang: q, frontespis: f } = M, fz = M.utbygg.djup + f.utsprang
  lada(0, 0, -D, W, M.takfot, D); lada(0, 0, 0, M.utbygg.bredd, M.takfot, M.utbygg.djup); lada(-M.garage.bredd, 0, -M.garage.langd, M.garage.bredd, M.garage.takfot, M.garage.langd)
  yta([[-q, M.takfot, u], [W + q, M.takfot, u], [W + q, M.nock, -D / 2], [-q, M.nock, -D / 2]])
  yta([[-q, M.takfot, -D - u], [W + q, M.takfot, -D - u], [W + q, M.nock, -D / 2], [-q, M.nock, -D / 2]])
  yta([[-u, M.takfot, fz], [f.bredd / 2, f.nock, fz], [f.bredd / 2, f.nock, f.nockMoterTak], [-u, M.takfot, u]])
  yta([[f.bredd + u, M.takfot, fz], [f.bredd / 2, f.nock, fz], [f.bredd / 2, f.nock, f.nockMoterTak], [f.bredd + u, M.takfot, u]])
  const G = M.garage; yta([[-G.bredd - 0.3, G.takfot, 0.4], [0, G.takfot, 0.4], [0, G.nock, G.nockZ], [-G.bredd - 0.3, G.nock, G.nockZ]])
  lada(M.stolpe.x - 0.07, 0, M.stolpe.z - 0.07, 0.14, 2.4, 0.14, rod)
  for (const o of OPPNINGAR) { const m = new Mesh(new BoxGeometry(o.b, o.h, 0.06), rod); m.geometry.translate(0, o.h / 2, 0); g.add(placeraOppning(m, o)) }
  for (const t of TAKFONSTER) { const m = new Mesh(new BoxGeometry(t.b, 0.1, t.l), rod); m.position.set(t.x, takhojd(t.z), t.z); m.rotation.x = (M.lutning * Math.PI) / 180; g.add(m) }
  return { del: { grupp: g, kasta() {} } }
}
