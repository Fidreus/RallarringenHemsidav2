/**
 * Solens skuggor i två nivåer: en skarp ruta som följer kameran och en stor som ligger nästan still. En karta ritas bara om när rutan
 * flyttas, när något ändrats (ritaOm) och, för den nära, var tredje bild för vindens skull. Aldrig båda i samma bild.
 * I skymningen finns ingen sol som skuggar: då ritas inget och materialen läser inget.
 * 'hog' mäter avståndet till det som skuggar, så att skuggan är skarp intill och mjuknar längre bort (som på riktigt).
 */
import { BasicShadowMap, DirectionalLight, Matrix4, Object3D, PCFShadowMap, ShadowNode, Vector2, Vector3, type Camera, type DepthTexture, type Node, type UniformNode, type WebGPURenderer } from 'three/webgpu'
import { float, Fn, If, int, interleavedGradientNoise, lightShadowMatrix, Loop, max, mix, normalWorldGeometry, positionWorld, property, renderGroup, screenCoordinate, smoothstep, step, texture, uniform, vec2, vec4, vogelDiskSample } from 'three/tsl'
import { hojd, HUSA, HUSB, iVarlden, type HusA, type P2 } from '../gata/data'
import { MATT } from '../hus/matt'
import { rorelse, SKUGGLAGER } from '../miljo'
import { tillVarld } from '../plats'
import type { Kvalitet } from '../typer'

type F = Node<'float'>
const DJUP = 300 // meter mellan skuggkamerans när- och fjärrplan

/** Delas av alla material per bild. Objektens egna uniformer uppdateras inte för enkla material som står stilla. */
const delad = <T>(v: T) => uniform(v as never).setGroup(renderGroup)

/** Räknas upp av bildkedjan när den jämnar ut brus över tid. Annars 0. */
export const uSkuggbrus = delad(0) as unknown as UniformNode<'float', number>

const PLAN = {
  hog: { nara: { sidor: [26, 40, 60], karta: 2048 }, fjarr: { sidor: [170, 240, 340], karta: 4096 } },
  mellan: { nara: { sidor: [30, 46, 66], karta: 2048 }, fjarr: { sidor: [140, 210, 320], karta: 2048 } },
  lag: { nara: null, fjarr: { sidor: [96, 170, 300], karta: 2048 } }
} as const
const VIND = 3 // den nära kartan ritas om minst var tredje bild, så att lövens skuggor rör sig
const STEG = 1 // meter som den nära rutan flyttas i taget

/** Husens väggar i världen, [x, z, x, z]. De skymmer det bakom: den skarpa rutan behöver inte nå längre än dit man ser. */
const VAGGAR: { x: number; z: number; r: number; linjer: [number, number, number, number][] }[] = []
{
  const lagg = (p: P2[]) => {
    const x = p.reduce((s, q) => s + q[0], 0) / p.length, z = p.reduce((s, q) => s + q[1], 0) / p.length
    VAGGAR.push({ x, z, r: Math.max(...p.map((q) => Math.hypot(q[0] - x, q[1] - z))), linjer: p.map((q, i) => [...q, ...p[(i + 1) % p.length]]) })
  }
  const lada = (h: HusA, x0: number, x1: number, z0: number, z1: number) => lagg([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([X, Z]) => iVarlden(h.plats, X, Z)))
  for (const h of HUSA) { lada(h, 0, MATT.bredd, -MATT.djup, 0); lada(h, 0, MATT.utbygg.bredd, 0, MATT.utbygg.djup); if (h.garage?.X0) lada(h, h.garage.X0, 0, h.garage.Z0 ?? -10, h.garage.Z1 ?? 0) }
  for (const h of HUSB) for (const d of h.delar) if (d.anvandning === 'bostad' || d.anvandning === 'garage') lagg(d.poly)
}
/** Meter till närmaste husvägg längs blicken r, `langst` om ingen är så nära. */
function tillVagg(p: Vector3, r: Vector3, langst: number) {
  let narmast = langst
  for (const v of VAGGAR) {
    if (Math.hypot(v.x - p.x, v.z - p.z) - v.r > narmast) continue
    for (const [ax, az, bx, bz] of v.linjer) {
      const ex = bx - ax, ez = bz - az, n = r.x * ez - r.z * ex
      if (Math.abs(n) < 1e-9) continue
      const t = ((ax - p.x) * ez - (az - p.z) * ex) / n, u = ((ax - p.x) * r.z - (az - p.z) * r.x) / n
      if (t > 0 && t < narmast && u >= 0 && u <= 1) narmast = t
    }
  }
  return narmast
}

/** Kartornas rader ligger längs husets fasad, så att takfotens och listernas skuggor inte blir sågtandade. */
const UPP = tillVarld(1, 0, 0).sub(tillVarld(0, 0, 0)).normalize()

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
  /** steg = hur många meter rutan flyttas i taget. */
  constructor(readonly karta: number, private steg: number, uSolvidd: F, mjuk: boolean, stor: boolean) {
    const l = this.ljus, s = new DirectionalLight().shadow
    l.target = new Object3D()
    l.castShadow = true
    l.shadow = s
    s.mapSize.set(karta, karta)
    s.camera.near = 0.5
    s.camera.far = DJUP
    s.camera.up.copy(UPP)
    s.camera.layers.enable(SKUGGLAGER)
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

  /** Rutans plats när den ska täcka `mitt`: jämna steg, som alltid är hela kartpunkter, så att skuggkanter inte kryper. */
  private lage(mitt: Vector3, sida: number, ljusVarld: Matrix4, varldLjus: Matrix4) {
    const punkt = sida / this.karta, steg = Math.max(1, Math.round(this.steg / punkt)) * punkt, p = mitt.clone().applyMatrix4(varldLjus)
    return p.set(Math.round(p.x / steg) * steg, Math.round(p.y / steg) * steg, Math.round(p.z / 4) * 4).applyMatrix4(ljusVarld)
  }
  /** Ligger rutan fel för den här mittpunkten? */
  fel(mitt: Vector3, sida: number, ljusVarld: Matrix4, varldLjus: Matrix4) {
    return sida !== this.sida || this.lage(mitt, sida, ljusVarld, varldLjus).distanceToSquared(this.mitt) > 1e-4
  }
  glom() { this.mitt.set(1e9, 0, 0) }

  /** Flyttar rutan och ritar om kartan i nästa bild. */
  rita(mitt: Vector3, sida: number, sol: Vector3, ljusVarld: Matrix4, varldLjus: Matrix4) {
    this.ljus.shadow.needsUpdate = true
    if (!this.fel(mitt, sida, ljusVarld, varldLjus)) return
    const p = this.mitt.copy(this.lage(mitt, sida, ljusVarld, varldLjus))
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
    const rad = avst.mul(uSolvidd).div(uSida).clamp(punkt * 2.2, sok.mul(1.6)).toVar()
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
  /** Ny ljusriktning. solvidd = tangens för ljuskällans halva vinkel. pa = false: ljuset är för svagt för att skugga. */
  riktning(sol: Vector3, solvidd: number, pa: boolean): void
  uppdatera(kamera: Camera): void
  /** Ritar om kartorna, till exempel när något nytt lagts till. genast = båda i nästa bild, även i skymningen. */
  ritaOm(genast?: boolean): void
  kasta(): void
}

export function skapaSkuggor(sol: DirectionalLight, r: WebGPURenderer, kvalitet: Kvalitet): Skuggor {
  const plan = PLAN[kvalitet], mjuk = kvalitet === 'hog'
  r.shadowMap.enabled = true
  r.shadowMap.type = mjuk ? BasicShadowMap : PCFShadowMap
  const uSolvidd = delad(0.005) as unknown as UniformNode<'float', number>
  const [uR, uU, uD] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map((v) => delad(v) as unknown as UniformNode<'vec3', Vector3>)
  const fjarr = new Niva(plan.fjarr.karta, 20, uSolvidd as never, mjuk, true)
  const nara = plan.nara ? new Niva(plan.nara.karta, STEG, uSolvidd as never, mjuk, false) : null
  const uPa = delad(1) as unknown as UniformNode<'float', number>

  sol.castShadow = true
  sol.shadow.shadowNode = Fn(() => {
    const ut = float(1).toVar()
    If(uPa.greaterThan(0.5), () => {
      const n = normalWorldGeometry.toVar(), nd = max(n.dot(uD), 0.08).toVar()
      nR.assign(n.dot(uR).div(nd)); nU.assign(n.dot(uU).div(nd))
      if (!nara) { ut.assign(fjarr.nod as never); return }
      const k = (lightShadowMatrix(nara.ljus as never) as unknown as Node<'mat4'>).mul(vec4(positionWorld, 1)).xy.sub(0.5).abs().toVar()
      const kant = smoothstep(0.49, 0.43, max(k.x, k.y)).toVar()
      If(kant.lessThan(1), () => { ut.assign(fjarr.nod as never) })
      If(kant.greaterThan(0), () => { ut.assign(mix(ut, nara.nod as never, kant)) })
    })
    return ut
  })() as never

  const ljusVarld = new Matrix4(), varldLjus = new Matrix4(), solR = new Vector3(0, 1, 0), noll = new Vector3()
  const fram = new Vector3(), plats = new Vector3(), mitt = new Vector3(), stor = new Vector3(), _v2 = new Vector2(), GRANSER = [11, 24], HOJDER = [16, 45]
  let bild = 0, sidval = 0, omNara = true, omFjarr = true, genast = true, tvinga = false, vantat = 0, over = 0, hogt = 0 // over = kamerans höjd över marken

  /** Mittpunkt och storlek för den nära rutan: så liten som möjligt runt det kameran tittar på. */
  const valjNara = (sidor: readonly number[]) => {
    _v2.set(fram.x, fram.z)
    const platt = _v2.length() || 1e-3, tillMark = fram.y < -0.02 ? Math.max(0, over - 0.5) / -fram.y : 1e3
    const vagg = over < 9 ? tillVagg(plats, fram, 60) : Infinity
    const avst = Math.min(Math.max(Math.min(tillMark, vagg), 5), 48), val = avst < GRANSER[0] ? 0 : avst < GRANSER[1] ? 1 : 2
    // Lite tröghet, så att storleken inte hoppar fram och tillbaka på gränsen.
    if (val > sidval ? avst > GRANSER[val - 1] * 1.08 : avst < (GRANSER[val] ?? 1e9) * 0.92) sidval = val
    const sida = sidor[sidval], langs = Math.min(tillMark * platt, vagg * platt, sida * 0.4)
    mitt.set(plats.x + (fram.x / platt) * langs, 0, plats.z + (fram.z / platt) * langs); mitt.y = hojd(mitt.x, mitt.z)
    return sida
  }
  /** Den stora rutan ligger framför kameran, där husen man ser står. Från luften följer den punkten man tittar på och blir större. */
  const valjFjarr = (sidor: readonly number[]) => {
    const platt = Math.hypot(fram.x, fram.z) || 1e-3, tillMark = fram.y < -0.02 ? Math.max(0, over) / -fram.y : 1e3
    while (hogt < 2 && over > HOJDER[hogt]) hogt++
    while (hogt > 0 && over < HOJDER[hogt - 1] * 0.85) hogt--
    const sida = sidor[hogt], langs = Math.min(tillMark * platt, sida * (over > 12 ? 0.55 : 0.3))
    stor.set(plats.x + (fram.x / platt) * langs, 0, plats.z + (fram.z / platt) * langs); stor.y = hojd(stor.x, stor.z)
    return sida
  }
  return {
    riktning(s, vidd, pa) {
      solR.copy(s).normalize()
      ljusVarld.lookAt(solR, noll, UPP)
      varldLjus.copy(ljusVarld).invert()
      ljusVarld.extractBasis(uR.value, uU.value, uD.value)
      uSolvidd.value = vidd
      uPa.value = pa ? 1 : 0
      fjarr.glom(); nara?.glom()
      omNara = omFjarr = genast = true
    },
    ritaOm(nu = false) { omNara = omFjarr = true; if (nu) genast = tvinga = true },
    uppdatera(kamera) {
      bild++
      if (!uPa.value && !tvinga) return
      kamera.updateMatrixWorld()
      plats.setFromMatrixPosition(kamera.matrixWorld)
      fram.set(0, 0, -1).transformDirection(kamera.matrixWorld)
      over = plats.y - hojd(plats.x, plats.z)
      const sida = plan.nara ? valjNara(plan.nara.sidor) : 0, storSida = valjFjarr(plan.fjarr.sidor)
      const naraFel = !!nara && (omNara || nara.fel(mitt, sida, ljusVarld, varldLjus)), fjarrFel = omFjarr || fjarr.fel(stor, storSida, ljusVarld, varldLjus)
      if (genast) {
        nara?.rita(mitt, sida, solR, ljusVarld, varldLjus)
        fjarr.rita(stor, storSida, solR, ljusVarld, varldLjus)
        genast = tvinga = omNara = omFjarr = false
        return
      }
      // Bara en karta per bild. Den stora får vänta, men inte hur länge som helst.
      if (fjarrFel && (!naraFel || vantat >= 3)) {
        fjarr.rita(stor, storSida, solR, ljusVarld, varldLjus)
        omFjarr = false
        vantat = 0
      } else if (nara && (naraFel || rorelse.skuggor || bild % VIND === 0)) {
        nara.rita(mitt, sida, solR, ljusVarld, varldLjus)
        omNara = false
        if (fjarrFel) vantat++
      }
    },
    kasta() { fjarr.kasta(); nara?.kasta() }
  }
}
