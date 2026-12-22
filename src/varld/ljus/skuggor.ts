/**
 * Solens skuggor i två nivåer: en skarp ruta som följer kameran och en stor som ligger nästan still och sällan ritas om.
 * 'hog' mäter avståndet till det som skuggar, så att skuggan är skarp intill och mjuknar längre bort (som på riktigt).
 */
import { BasicShadowMap, DirectionalLight, Matrix4, Object3D, PCFShadowMap, ShadowNode, Vector2, Vector3, type Camera, type DepthTexture, type Node, type UniformNode, type WebGPURenderer } from 'three/webgpu'
import { float, Fn, If, int, interleavedGradientNoise, lightShadowMatrix, Loop, max, mix, normalWorldGeometry, positionWorld, property, renderGroup, screenCoordinate, smoothstep, step, texture, uniform, vec2, vec4, vogelDiskSample } from 'three/tsl'
import type { Kvalitet } from '../typer'

type F = Node<'float'>
const DJUP = 300 // meter mellan skuggkamerans när- och fjärrplan

/** Delas av alla material per bild. Objektens egna uniformer uppdateras inte för enkla material som står stilla. */
const delad = <T>(v: T) => uniform(v as never).setGroup(renderGroup)

/** Räknas upp av bildkedjan när den jämnar ut brus över tid. Annars 0. */
export const uSkuggbrus = delad(0) as unknown as UniformNode<'float', number>

const PLAN = {
  hog: { nara: { sidor: [26, 40, 60], karta: 2048, varje: 1 }, fjarr: { sida: 160, karta: 4096 } },
  mellan: { nara: { sidor: [30, 46, 66], karta: 2048, varje: 2 }, fjarr: { sida: 140, karta: 2048 } },
  lag: { nara: null, fjarr: { sida: 76, karta: 2048 } }
} as const

const nR = property('float', 'skuggLutX'), nU = property('float', 'skuggLutY') // hur djupet ändras i sidled på den mottagande ytan

/** Djupet läses rått, utan inbyggd jämförelse. */
class RaSkugga extends ShadowNode {
  setupRenderTarget(s: unknown, b: unknown) {
    const ut = (ShadowNode.prototype as unknown as { setupRenderTarget(s: unknown, b: unknown): { depthTexture: DepthTexture } }).setupRenderTarget.call(this, s, b)
    ut.depthTexture.compareFunction = null
    return ut
  }
}

class Niva {
  readonly ljus = new Object3D() as Object3D & { target: Object3D; shadow: DirectionalLight['shadow']; castShadow: boolean }
  readonly uSida = delad(1) as unknown as UniformNode<'float', number>
  readonly nod: ShadowNode
  private mitt = new Vector3(1e9, 0, 0)
  private sida = 0
  constructor(readonly karta: number, uSolvidd: F, mjuk: boolean, stor: boolean) {
    const l = this.ljus, s = new DirectionalLight().shadow
    l.target = new Object3D()
    l.castShadow = true
    l.shadow = s
    s.mapSize.set(karta, karta)
    s.camera.near = 0.5
    s.camera.far = DJUP
    s.autoUpdate = false
    const skugga = l as unknown as DirectionalLight
    if (mjuk) {
      this.nod = new RaSkugga(skugga, s)
      s.filterNode = mjukSkugga(this.uSida, karta, uSolvidd, stor) as never
    } else {
      this.nod = new ShadowNode(skugga, s)
      s.filterNode = jamnSkugga(this.uSida, karta) as never
    }
  }

  /** Flyttar rutan. Ger true om den måste ritas om. */
  placera(mitt: Vector3, sida: number, sol: Vector3, ljusVarld: Matrix4, varldLjus: Matrix4) {
    const punkt = sida / this.karta, p = mitt.clone().applyMatrix4(varldLjus)
    p.x = Math.round(p.x / punkt) * punkt
    p.y = Math.round(p.y / punkt) * punkt
    p.applyMatrix4(ljusVarld)
    if (sida === this.sida && p.distanceToSquared(this.mitt) < 1e-6) return false
    this.mitt.copy(p)
    this.sida = this.uSida.value = sida
    const { ljus } = this, k = ljus.shadow.camera, h = sida / 2, punktM = sida / this.karta
    Object.assign(k, { left: -h, right: h, top: h, bottom: -h })
    k.updateProjectionMatrix()
    // Filtren räknar med ytans lutning, så det räcker med millimeter. Då blir det ingen glipa där saker möter marken.
    ljus.shadow.normalBias = punktM * 0.15
    ljus.shadow.bias = -0.002 / DJUP
    ljus.position.copy(p).addScaledVector(sol, DJUP / 2)
    ljus.target.position.copy(p)
    ljus.updateMatrixWorld()
    ljus.target.updateMatrixWorld()
    return true
  }
  kasta() { this.nod.dispose() }
}

/** Hur mycket djupet på en plan mottagande yta ändras per uv i kartan. */
const lutning = (uSida: F) => vec2(nR, nU.negate()).mul(uSida).div(DJUP)

/** Jämn utjämning med inbyggd jämförelse, utan brus (3x3 fält med viktade läsningar). */
const jamnSkugga = (uSida: F, karta: number) => Fn(({ depthTexture, shadowCoord }: { depthTexture: DepthTexture; shadowCoord: Node<'vec3'> }) => {
  const lut = lutning(uSida).toVar(), marginal = lut.length().mul(0.7 / karta).toVar()
  const las = (x: F, y: F) => { const p = vec2(x, y); return texture(depthTexture, p).compare(shadowCoord.z.add(p.sub(shadowCoord.xy).dot(lut)).sub(marginal)) as unknown as F }
  const uv = shadowCoord.xy.mul(karta).toVar(), bas = uv.add(0.5).floor().toVar(), s = uv.x.add(0.5).sub(bas.x).toVar(), t = uv.y.add(0.5).sub(bas.y).toVar()
  bas.subAssign(0.5)
  const u0 = float(4).sub(s.mul(3)).toVar(), u1 = float(7), u2 = s.mul(3).add(1).toVar(), v0 = float(4).sub(t.mul(3)).toVar(), v1 = float(7), v2 = t.mul(3).add(1).toVar()
  const x0 = float(3).sub(s.mul(2)).div(u0).sub(2), x1 = float(3).add(s).div(u1), x2 = s.div(u2).add(2)
  const y0 = float(3).sub(t.mul(2)).div(v0).sub(2), y1 = float(3).add(t).div(v1), y2 = t.div(v2).add(2)
  const X = [x0, x1, x2].map((v) => bas.x.add(v).div(karta).toVar() as unknown as F), Y = [y0, y1, y2].map((v) => bas.y.add(v).div(karta).toVar() as unknown as F), U = [u0, u1, u2], V = [v0, v1, v2]
  let summa = float(0) as unknown as F
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) summa = summa.add(las(X[i], Y[j]).mul(U[i]).mul(V[j])) as unknown as F
  return summa.div(144)
})

/** Skugga med halvskugga: hur långt borta det som skuggar är styr hur mjuk kanten blir. */
const mjukSkugga = (uSida: Node<'float'>, karta: number, uSolvidd: F, stor: boolean) => Fn(({ depthTexture, shadowCoord }: { depthTexture: DepthTexture; shadowCoord: Node<'vec3'> }) => {
  const SOK = stor ? 5 : 7, PROV = stor ? 8 : 12
  const punkt = 1 / karta
  const lut = lutning(uSida).toVar()
  /** Avläst djup, och mottagarens djup, i samma kartpunkts mitt. */
  const las = (o: Node<'vec2'>) => {
    const p = shadowCoord.xy.add(o).mul(karta).floor().add(0.5).div(karta).toVar()
    return [texture(depthTexture, p).level(float(0)).r, shadowCoord.z.add(p.sub(shadowCoord.xy).dot(lut))] as unknown as [F, F]
  }
  const vrid = interleavedGradientNoise(screenCoordinate.xy.add(uSkuggbrus.mul(5.588238))).mul(Math.PI * 2).toVar()
  const sok = max(uSolvidd.mul(9).div(uSida), punkt * 2.5).toVar()
  const summa = float(0).toVar(), antal = float(0).toVar()
  Loop({ start: int(0), end: int(SOK), type: 'int', condition: '<' }, ({ i }: { i: Node<'int'> }) => {
    const [z, egen] = las(vogelDiskSample(i, int(SOK), vrid).mul(sok) as never), fore = step(z, egen).toVar()
    summa.addAssign(egen.sub(z).mul(fore)); antal.addAssign(fore)
  })
  const ut = float(1).toVar()
  If(antal.greaterThan(0), () => {
    const avst = summa.div(antal).mul(DJUP)
    const rad = avst.mul(uSolvidd).div(uSida).clamp(punkt * 1.1, sok.mul(1.6)).toVar()
    ut.assign(0)
    Loop({ start: int(0), end: int(PROV), type: 'int', condition: '<' }, ({ i }: { i: Node<'int'> }) => {
      const [z, egen] = las(vogelDiskSample(i, int(PROV), vrid.add(1.7)).mul(rad) as never)
      ut.addAssign(step(egen, z))
    })
    ut.divAssign(PROV)
  })
  return ut
})

export interface Skuggor {
  /** Ny ljusriktning. solvidd = tangens för ljuskällans halva vinkel. */
  riktning(sol: Vector3, solvidd: number): void
  uppdatera(kamera: Camera): void
  /** Ritar om den stora kartan, till exempel när något nytt lagts till. */
  ritaOm(): void
  kasta(): void
}

export function skapaSkuggor(sol: DirectionalLight, r: WebGPURenderer, kvalitet: Kvalitet): Skuggor {
  const plan = PLAN[kvalitet], mjuk = kvalitet === 'hog'
  r.shadowMap.enabled = true
  r.shadowMap.type = mjuk ? BasicShadowMap : PCFShadowMap
  const uSolvidd = delad(0.005) as unknown as UniformNode<'float', number>
  const [uR, uU, uD] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map((v) => delad(v) as unknown as UniformNode<'vec3', Vector3>)
  const fjarr = new Niva(plan.fjarr.karta, uSolvidd as never, mjuk, true)
  const nara = plan.nara ? new Niva(plan.nara.karta, uSolvidd as never, mjuk, false) : null

  sol.castShadow = true
  sol.shadow.shadowNode = Fn(() => {
    const n = normalWorldGeometry.toVar(), nd = max(n.dot(uD), 0.08).toVar()
    nR.assign(n.dot(uR).div(nd)); nU.assign(n.dot(uU).div(nd))
    if (!nara) return fjarr.nod
    const k = (lightShadowMatrix(nara.ljus as never) as unknown as Node<'mat4'>).mul(vec4(positionWorld, 1)).xy.sub(0.5).abs().toVar()
    const kant = smoothstep(0.49, 0.43, max(k.x, k.y)).toVar(), ut = float(1).toVar()
    If(kant.lessThan(1), () => { ut.assign(fjarr.nod as never) })
    If(kant.greaterThan(0), () => { ut.assign(mix(ut, nara.nod as never, kant)) })
    return ut
  })() as never

  const ljusVarld = new Matrix4(), varldLjus = new Matrix4(), solR = new Vector3(0, 1, 0), upp = new Vector3(0, 1, 0), noll = new Vector3()
  let bild = 0, omrit = 0, sidval = 0
  const fram = new Vector3(), plats = new Vector3(), mitt = new Vector3(), _v2 = new Vector2()
  return {
    riktning(s, vidd) {
      solR.copy(s).normalize()
      ljusVarld.lookAt(solR, noll, upp)
      varldLjus.copy(ljusVarld).invert()
      ljusVarld.extractBasis(uR.value, uU.value, uD.value)
      uSolvidd.value = vidd
      omrit = 1
    },
    ritaOm() { omrit = 1 },
    uppdatera(kamera) {
      kamera.updateMatrixWorld()
      plats.setFromMatrixPosition(kamera.matrixWorld)
      fram.set(0, 0, -1).transformDirection(kamera.matrixWorld)
      // Den stora rutan flyttas i steg om 20 m, så att den nästan aldrig behöver ritas om.
      mitt.set(Math.round(plats.x / 20) * 20, 0, Math.round(plats.z / 20) * 20)
      const flyttad = fjarr.placera(mitt, plan.fjarr.sida, solR, ljusVarld, varldLjus)
      // De första bilderna kan sakna texturer. Sedan räcker det att titta till den ibland.
      if (flyttad || omrit || bild === 4 || bild === 40 || bild % 600 === 599) { fjarr.ljus.shadow.needsUpdate = true }
      if (nara && plan.nara) {
        _v2.set(fram.x, fram.z)
        const platt = _v2.length() || 1e-3, tillMark = fram.y < -0.02 ? (plats.y - 0.5) / -fram.y : 1e3
        const avst = Math.min(Math.max(tillMark, 5), 48), S = plan.nara.sidor, granser = [15, 28]
        const val = avst < granser[0] ? 0 : avst < granser[1] ? 1 : 2
        // Lite tröghet, så att storleken inte hoppar fram och tillbaka på gränsen.
        if (val > sidval ? avst > granser[val - 1] * 1.08 : avst < (granser[val] ?? 1e9) * 0.92) sidval = val
        const sida = S[sidval], langs = Math.min(tillMark * platt, sida * 0.4)
        mitt.set(plats.x + (fram.x / platt) * langs, 0, plats.z + (fram.z / platt) * langs)
        const ny = nara.placera(mitt, sida, solR, ljusVarld, varldLjus)
        if (ny || omrit || bild % plan.nara.varje === 0) nara.ljus.shadow.needsUpdate = true
      }
      omrit = 0
      bild++
    },
    kasta() { fjarr.kasta(); nara?.kasta() }
  }
}
