/** Skuggor från husets utelampor i julläget: en kubkarta per lampa som ritas en gång och sedan ligger still. Bara i 'hog'. */
import type { DepthTexture, Node, Object3D, PointLight } from 'three/webgpu'
import { abs, cross, cubeTexture, float, Fn, If, int, interleavedGradientNoise, Loop, max, normalize, screenCoordinate, vec3, vogelDiskSample } from 'three/tsl'
import { uNatt } from '../miljo'
import { uSkuggbrus } from './skuggor'

type F = Node<'float'>
type V3 = Node<'vec3'>
const NARA = 0.2 //    närmare än så ligger själva armaturen
const VIDD = 0.022 //  halva glaskupans bredd sedd från det som lyses upp, ger skuggan mjuk kant
const PROV = 7

const mjuk = (fjarran: number) => Fn(({ depthTexture, bd3D, distance }: { depthTexture: DepthTexture; bd3D: V3; distance: F }) => {
  const ut = float(1).toVar()
  If(uNatt.greaterThan(0.01), () => {
    const a = abs(bd3D), t = normalize(cross(bd3D, a.x.greaterThan(a.z).select(vec3(0, 1, 0), vec3(1, 0, 0)))).toVar(), u = cross(bd3D, t).toVar()
    const vrid = interleavedGradientNoise(screenCoordinate.xy.add(uSkuggbrus.mul(5.588238))).mul(Math.PI * 2).toVar(), summa = float(0).toVar()
    Loop({ start: int(0), end: int(PROV), type: 'int', condition: '<' }, ({ i }: { i: Node<'int'> }) => {
      const p = vogelDiskSample(i, int(PROV), vrid), r = bd3D.add(t.mul(p.x).add(u.mul(p.y)).mul(VIDD)).toVar(), b = abs(r)
      const djup = float(1).sub(float(NARA).div(distance.mul(0.988).sub(0.015).mul(max(b.x, max(b.y, b.z))))).mul(fjarran / (fjarran - NARA))
      summa.addAssign(cubeTexture(depthTexture as never, r).compare(djup))
    })
    ut.assign(summa.div(PROV))
  })
  return ut
})

/** Låter lamporna i en grupp skugga. Måste göras innan materialen byggs. Ger en funktion som ritar om kartorna i nästa bild. */
export function skuggaLampor(grupp: Object3D) {
  const lampor: PointLight[] = []
  grupp.traverse((o) => { if ((o as PointLight).isPointLight) lampor.push(o as PointLight) })
  for (const l of lampor) {
    const s = l.shadow
    l.castShadow = true
    s.mapSize.set(512, 512)
    s.camera.near = NARA
    s.camera.far = l.distance
    s.camera.updateProjectionMatrix()
    s.autoUpdate = false
    s.filterNode = mjuk(l.distance) as never
  }
  return () => lampor.forEach((l) => { l.shadow.needsUpdate = true })
}
