// Testvägg runt öppningarna tills huset finns: studio.html?modul=oppningar  (utan vägg om modul=hus också är med, eller med vagg=0)
import { BoxGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardNodeMaterial, Path, Shape } from 'three/webgpu'
import { MATT, OPPNINGAR, TAKFONSTER, oppningsMatris, takhojd, type Vagg } from '../hus/matt'
import { placera66 } from '../plats'
import type { Del, Sammanhang, StudioScen } from '../typer'
import { skapaOppningar } from './index'

function testvagg(): Del {
  const grupp = placera66(new Group()), m = new MeshStandardNodeMaterial({ color: 0xa9a294, roughness: 0.8 }), tak = new MeshStandardNodeMaterial({ color: 0x8f4433, roughness: 0.8 })
  const { bredd: W, djup: D, utbygg: U, garage: G } = MATT
  // [vägg, från, till, höjd] i öppningarnas längdkoordinat
  const vaggar: [Vagg, number, number, number][] = [['fram', U.bredd - 0.25, W, 2.5], ['utbygg-fram', 0, U.bredd, 2.5], ['utbygg-syd', 0, U.djup, 2.5], ['utbygg-nord', 0, U.djup, 2.5], ['gavel-nord', -D, 0, 5], ['gavel-syd', -D, 0, 5], ['bak', 0, W, 2.5], ['garage-fram', -G.bredd, 0, 2.5], ['garage-syd', -G.langd, 0, 2.5]]
  for (const [v, a, b, h] of vaggar) {
    const bas = oppningsMatris({ vagg: v, mitt: 0, y: 0 } as never), s = v === 'bak' || v.endsWith('nord') ? -1 : 1
    const form = new Shape().moveTo(Math.min(a * s, b * s), 0).lineTo(Math.max(a * s, b * s), 0).lineTo(Math.max(a * s, b * s), h).lineTo(Math.min(a * s, b * s), h).closePath()
    for (const o of OPPNINGAR.filter((o) => o.vagg === v)) {
      const x0 = o.mitt * s - o.b / 2, x1 = x0 + o.b
      form.holes.push(new Path().moveTo(x0, o.y).lineTo(x0, o.y + o.h).lineTo(x1, o.y + o.h).lineTo(x1, o.y).closePath() as Path)
    }
    const o = new Mesh(new ExtrudeGeometry(form, { depth: 0.25, bevelEnabled: false }).translate(0, 0, -0.25).applyMatrix4(bas), m)
    o.castShadow = o.receiveShadow = true
    grupp.add(o)
  }
  const lada = (x: number, y: number, z: number, b: number, h: number, d: number, rx = 0) => { const o = new Mesh(new BoxGeometry(b, h, d), tak); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; grupp.add(o) }
  lada(W / 2, 2.55, -D / 2 + 0.38, W + 1, 0.08, D + 0.76)
  lada(MATT.frontespis.bredd / 2, 2.55, U.djup / 2, MATT.frontespis.bredd + 1, 0.08, U.djup + 0.98)
  lada(-G.bredd / 2, 2.55, -G.langd / 2, G.bredd, 0.08, G.langd)
  const L = (MATT.lutning * Math.PI) / 180
  for (const t of TAKFONSTER) lada(t.x, takhojd(t.z) - 0.05 * Math.cos(L), t.z - 0.05 * Math.sin(L), 2.4, 0.1, 2.6, L)
  return { grupp, kasta() {} }
}

export default async (ctx: Sammanhang): Promise<StudioScen> => {
  const q = new URLSearchParams(location.search), medHus = (q.get('modul') ?? '').split(',').includes('hus')
  const del: Del[] = [await skapaOppningar(ctx)]
  if (!medHus && q.get('vagg') !== '0') del.push(testvagg())
  return { del }
}
