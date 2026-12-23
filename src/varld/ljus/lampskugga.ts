/**
 * Skuggor från husets utelampor i julläget. I 'hog' en kubkarta per lampa som ritas en gång och sedan ligger still.
 * På de andra nivåerna räknas bara husets egna väggar och tak, som några plan: annars lyser lamporna rakt genom huset.
 */
import { Vector3, Vector4, type DepthTexture, type Material, type Node, type Object3D, type PointLight } from 'three/webgpu'
import { abs, cross, cubeTexture, float, Fn, If, int, interleavedGradientNoise, Loop, max, normalize, positionWorld, screenCoordinate, vec3, vec4, vogelDiskSample } from 'three/tsl'
import { MATT } from '../hus/matt'
import { uNatt } from '../miljo'
import { tillHus66, tillVarld } from '../plats'
import { uSkuggbrus } from './skuggor'

type F = Node<'float'>
type V3 = Node<'vec3'>
const NARA = 0.2 //    närmare än så ligger själva armaturen
const VIDD = 0.022 //  halva glaskupans bredd sedd från det som lyses upp, ger skuggan mjuk kant
const PROV = 7

/** Ytor som ligger för långt bort för att få någon skugga av lamporna. De slipper då två av de 16 texturer som ett grafikkort tillåter per shader. */
export const utanLampskugga = <M extends Material>(m: M): M => { m.userData.utanLampskugga = true; return m }

const mjuk = (fjarran: number) => Fn(({ depthTexture, bd3D, distance }: { depthTexture: DepthTexture; bd3D: V3; distance: F }, bygge: { material: Material | null }) => {
  if (bygge.material?.userData.utanLampskugga) return float(1)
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

/** Plan i husramen som ett plan i världen, delat med hur bred övergången är: 0 på planet, 1 när man kommit `mjuk` meter in i skuggan. */
function plan(n: [number, number, number], genom: [number, number, number], mjuk: number) {
  const o = tillVarld(...genom), r = tillVarld(genom[0] + n[0], genom[1] + n[1], genom[2] + n[2]).sub(o).normalize().divideScalar(mjuk)
  return vec4(new Vector4(r.x, r.y, r.z, -r.dot(o)) as never)
}

/** Var husets kropp skymmer en lampa på framväggen. Varje kil är det som ligger bakom två plan: ett hörn och strålen från lampan förbi det. */
function skymmer(l: Vector3) {
  const { utbygg: u, frontespis: f, skarmtakHojd: h } = MATT, sida = l.x > u.bredd / 2 ? 1 : -1, hx = sida > 0 ? u.bredd : 0
  const dx = hx - l.x, dz = u.djup - l.z, uz = u.djup + f.utsprang - l.z, uy = h + 0.06 - l.y
  return [
    [plan([-sida, 0, 0], [hx - sida * 0.02, 0, 0], 0.05), plan([-sida * dz, 0, sida * dx], [hx, 0, u.djup], 0.12)], //  köksutbyggnaden
    [plan([0, 1, 0.07], [0, h + 0.05, u.djup], 0.05), plan([0, uz, -uy], [0, h + 0.06, u.djup + f.utsprang], 0.12)], //   innertaket och taksprånget
    [plan([0, 0, -1], [0, 0, -0.15], 0.08)] //                                                                             framväggen
  ]
}

/** Husets skugga utan karta. Billig nog för en telefon. Måste göras innan materialen byggs. */
export function skymLampor(grupp: Object3D) {
  grupp.updateWorldMatrix(true, true)
  grupp.traverse((o) => {
    const l = o as PointLight
    if (!l.isPointLight) return
    const kilar = skymmer(tillHus66(l.getWorldPosition(new Vector3())))
    l.castShadow = true
    l.shadow.autoUpdate = false
    l.shadow.shadowNode = Fn(() => {
      const ut = float(1).toVar()
      If(uNatt.greaterThan(0.01), () => {
        const p = vec4(positionWorld, 1).toVar()
        const morkt = kilar.map((k) => k.map((v) => p.dot(v).saturate()).reduce((a, b) => a.mul(b) as never)).reduce((a, b) => max(a, b) as never)
        ut.assign(float(1).sub(morkt))
      })
      return ut
    })() as never
  })
}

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
