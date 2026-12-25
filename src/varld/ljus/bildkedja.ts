/**
 * Efterbehandling. Världen ritas en enda gång per bild på alla nivåer.
 * hog: skymning (AO) i omgivningsljuset, TRAA med lite skärpa, glöd, vinjett, korn. mellan: MSAA, skymning, glöd, vinjett. lag: inga pass.
 *
 * Skymningen i 'hog' räknas ur djupet efter att bilden ritats och används i nästa bild, flyttad dit samma punkt syntes då.
 * På så vis behövs inget eget pass för djup och normaler, som skulle rita alla trianglar en gång till.
 */
import { BlendMode, NormalBlending, RenderPipeline, Vector2, Vector3, VelocityNode, type Camera, type Node, type PerspectiveCamera, type Scene, type Texture, type WebGPURenderer } from 'three/webgpu'
import { builtinAOContext, context, float, Fn, hash, max, min, mix, modelViewMatrix, mrt, pass, positionLocal, renderGroup, renderOutput, screenCoordinate, screenSize, screenUV, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import type { Bildkedja, Lage, Sammanhang } from '../typer'
import { uSkuggbrus } from './skuggor'
import { Utjamning } from './utjamning'

type V4 = Node<'vec4'>

/**
 * Rörelse per bildpunkt för TRAA. Till skillnad från threes egen räknas vindens och andra förskjutningar i positionNode som stilla
 * (de rör sig millimeter per bild), och himlen flyttar sig inte med kameran. Genomskinliga saker skriver ingenting: det som ligger
 * bakom behåller sin rörelse. Ett material som rör sig själv eller far förbi sätter egen `velocity` i sin mrtNode, se jul/luft.ts.
 */
class Rorelse extends VelocityNode {
  constructor() {
    super()
    ;(this as unknown as { nodeType: string }).nodeType = 'vec4'
  }
  setup(b?: unknown) {
    const m = (b as { material: { name: string; transparent: boolean } }).material, p = vec4(positionLocal, m.name === 'Background.material' ? 0 : 1)
    const v = this as unknown as Record<'currentProjectionMatrix' | 'previousProjectionMatrix' | 'previousCameraViewMatrix' | 'previousModelWorldMatrix', Node<'mat4'>>
    const nu = v.currentProjectionMatrix.mul(modelViewMatrix.mul(p)), da = v.previousProjectionMatrix.mul(v.previousCameraViewMatrix.mul(v.previousModelWorldMatrix.mul(p)))
    return (m.transparent ? vec4(0) : vec4(nu.xy.div(nu.w).sub(da.xy.div(da.w)), 0, 1)) as never
  }
}

/** Skymningen räknas i halv storlek. Fyra grannar runt mitten, i dess bildpunkter. */
const GRANNAR = [[1.5, 0.5], [-0.5, 1.5], [-1.5, -0.5], [0.5, -1.5]] as const

/** Så långt får kameran flytta (meter) och vrida sig (radianer) på en bild innan det kan vara ett hopp. Kom den redan i full fart är det ingen överraskning. */
const HOPP = 1, HOPPVINKEL = (10 * Math.PI) / 180, RYCK = 2.5

export interface LjusBild extends Bildkedja {
  /** Nästa bild börjar om utan historik. Kamerahopp och ny storlek märks av sig själva. */
  borjaOm(): void
}

export function skapaBild(r: WebGPURenderer, scen: Scene, kamera: Camera, ctx: Sammanhang): LjusBild {
  if (ctx.kvalitet === 'lag') return { rendera: () => r.render(scen, kamera), kompilera: () => r.compileAsync(scen, kamera), borjaOm() {}, sattLage() {}, sattNyar() {}, kasta() {} }
  const hog = ctx.kvalitet === 'hog', kasta: (() => void)[] = []
  const uTroskel = uniform(1), uGlod = uniform(0.1), uTak = uniform(40), uBild = uniform(0), uAo = uniform(1)
  let bild: V4, ljusbild: V4
  const farg = pass(scen, kamera, { samples: hog ? 0 : 4 }) // TRAA tål inte flera prov per punkt
  farg.name = 'Färg'
  let slat: Utjamning | null = null, bilder = 0 // bilder sedan historiken kastades
  const uSkymd = uniform(0).setGroup(renderGroup)

  if (hog) {
    const fart = new Rorelse()
    farg.setMRT(mrt({ velocity: fart }).setBlendMode('velocity', new BlendMode(NormalBlending)))
    const djup = farg.getTextureNode('depth'), skymd = ao(djup, null as never, kamera)
    skymd.resolutionScale = 0.5
    skymd.radius.value = 1.1
    skymd.thickness.value = 0.7
    skymd.samples.value = 12
    skymd.useTemporalFiltering = true
    // Texturen läses direkt, inte genom skymningens nod: då väntar färgpasset inte på den, och får förra bildens.
    const forra = texture((skymd as unknown as { _aoRenderTarget: { texture: Texture } })._aoRenderTarget.texture)
    // Skymningen har få prov och är kornig. Tidsfiltret räcker inte på släta ytor i halvskugga, som en kind: där jämnas den ut mellan grannarna, som i mellan.
    const jamn = Fn(() => {
      const mitt = screenUV.sub(fart.xy.mul(vec2(0.5, -0.5))).toVar(), p = vec2(2).div(screenSize)
      let s = forra.sample(mitt).r.mul(2)
      for (const [x, y] of GRANNAR) s = s.add(forra.sample(mitt.add(p.mul(vec2(x, y)))).r)
      return s.div(6)
    })
    farg.contextNode = builtinAOContext(mix(float(1), jamn(), uSkymd))
    slat = new Utjamning(farg.getTextureNode('output') as never, djup as never, farg.getTextureNode('velocity') as never, kamera, skymd.getTextureNode() as never)
    ljusbild = farg.getTextureNode('output') as unknown as V4
    // TRAA mjukar upp fina linjer (springor i panelen, fogar). Lite skärpa tillbaka, begränsad så att kanter inte får ljusa ränder.
    const klar = slat.textur(), SKARPA = 0.7
    bild = context(Fn(() => {
      const p = vec2(1).div(screenSize), las = (x: number, y: number) => { const f = klar.sample(screenUV.add(p.mul(vec2(x, y)))).rgb; return f.div(max(f.r, max(f.g, f.b)).add(1)).toVar() }
      const c = las(0, 0), grannar = [las(1, 0), las(-1, 0), las(0, 1), las(0, -1)]
      const lagst = grannar.reduce((a, b) => min(a, b) as never, c).toVar(), hogst = grannar.reduce((a, b) => max(a, b) as never, c).toVar()
      const snitt = grannar[0].add(grannar[1]).add(grannar[2]).add(grannar[3]).mul(0.25), spann = hogst.sub(lagst).mul(0.5)
      const ut = max(c.add(c.sub(snitt).mul(SKARPA).clamp(spann.negate(), spann)), 0).toVar()
      return vec4(ut.div(max(ut.r, max(ut.g, ut.b)).oneMinus().max(0.01)), 1)
    })() as never, { velocity: fart }) as unknown as V4
    kasta.push(() => { farg.dispose(); skymd.dispose(); slat?.dispose() })
  } else {
    ljusbild = farg.getTextureNode('output') as unknown as V4
    // Enkel AO ur djupet. Den mörkar även solljus, därför svag på dagen.
    const skymd = ao(farg.getTextureNode('depth'), null as never, kamera)
    skymd.resolutionScale = 0.5
    skymd.radius.value = 0.9
    skymd.thickness.value = 0.7
    skymd.samples.value = 6
    const jamn = Fn(() => {
      const t = skymd.getTextureNode(), p = vec2(2).div(screenSize)
      let s = t.sample(screenUV).r.mul(2)
      for (const [x, y] of GRANNAR) s = s.add(t.sample(screenUV.add(p.mul(vec2(x, y)))).r)
      return s.div(6)
    })
    bild = Fn(() => { const c = ljusbild.toVar(), l = max(c.r, max(c.g, c.b)); return vec4(c.rgb.mul(mix(float(1), jamn(), uAo.mul(smoothstep(1, 0.5, l)))), 1) })() as unknown as V4
    kasta.push(() => { farg.dispose(); skymd.dispose() })
  }

  // Bara det som är ljusare än en solbelyst vit vägg glöder, med mjuk övergång. En trasig bildpunkt (NaN) är aldrig större än noll och kan inte spridas till en fläck.
  const ljust = Fn(() => {
    const c = ljusbild.rgb.min(uTak).toVar(), l = c.r.add(c.g).add(c.b).greaterThan(0).select(max(c.r, max(c.g, c.b)), 0).toVar(), over = l.sub(uTroskel).max(0)
    return vec4(over.greaterThan(0).select(c.mul(over.div(l.add(1e-4))), vec3(0)), 1)
  })()
  const glod = bloom(ljust as never, uGlod as never, 0.55, 0)
  glod.setResolutionScale(hog ? 0.5 : 0.25)
  kasta.push(() => glod.dispose())

  const kedja = new RenderPipeline(r)
  kedja.outputColorTransform = false
  kedja.outputNode = Fn(() => {
    const p = screenUV.sub(0.5), vinjett = smoothstep(1.05, 0.25, p.length().mul(1.15)).mul(0.16).add(0.84)
    const c = renderOutput(vec4(bild.rgb.add((glod as unknown as V4).rgb).mul(vinjett), 1)).toVar()
    if (hog) {
      const korn = hash(screenCoordinate.x.add(screenCoordinate.y.mul(4096)).add(uBild.mul(7919))).sub(0.5)
      c.rgb.addAssign(korn.mul(float(0.016)))
    }
    return c
  })()

  let natt = !!ctx.nyar, nu = ctx.lage
  const satt = (lage: Lage) => {
    nu = lage
    uTroskel.value = lage === 'dag' ? 3 : 1.1
    uAo.value = lage === 'dag' ? 0.5 : 0.9
    uGlod.value = lage === 'dag' ? 0.05 : 0.4
    uTak.value = 40
    // I mörkret syns glöden mycket mer. Högre tröskel, så att bara lampor och fyrverkerier glöder och inte snön under dem, och lägre tak, så att en enda bildpunkt långt bort inte blir ett stort moln
    if (natt && lage === 'jul') { uTroskel.value = 1.6; uGlod.value = 0.25; uTak.value = 12 }
  }
  satt(ctx.lage)

  // Märker när kameran hoppat, bildvinkeln bytts tvärt eller bilden fått ny storlek.
  const forr = { plats: new Vector3(1e9, 0, 0), blick: new Vector3(), zoom: 0, storlek: new Vector2(), flytt: 0, vrid: 0 }, plats = new Vector3(), blick = new Vector3(), storlek = new Vector2()
  const hopp = () => {
    kamera.updateMatrixWorld()
    plats.setFromMatrixPosition(kamera.matrixWorld)
    blick.set(0, 0, -1).transformDirection(kamera.matrixWorld)
    r.getDrawingBufferSize(storlek)
    const zoom = (kamera as PerspectiveCamera).projectionMatrix.elements[5], flytt = plats.distanceTo(forr.plats), vrid = blick.angleTo(forr.blick)
    const ut = flytt > Math.max(HOPP, forr.flytt * RYCK) || vrid > Math.max(HOPPVINKEL, forr.vrid * RYCK) || Math.abs(zoom / forr.zoom - 1) > 0.06 || !storlek.equals(forr.storlek)
    forr.plats.copy(plats); forr.blick.copy(blick); forr.storlek.copy(storlek); forr.zoom = zoom; forr.flytt = Math.min(flytt, 2); forr.vrid = Math.min(vrid, 0.3)
    return ut
  }
  return {
    rendera() {
      uBild.value = (uBild.value + 1) % 512
      if (slat) {
        uSkuggbrus.value = uBild.value % 32
        if (hopp()) bilder = 0
        // Första bilden saknar skymning, så den får inte heller bli historik.
        slat.uKasta.value = bilder ? 0 : 1
        uSkymd.value = bilder ? 1 : 0
        bilder++
      }
      kedja.render()
    },
    borjaOm() { bilder = 0 },
    sattLage(lage) { satt(lage); bilder = 0 },
    sattNyar(pa) { natt = pa; satt(nu); bilder = 0 },
    kompilera: () => farg.compileAsync(r),
    kasta() { uSkuggbrus.value = 0; kasta.forEach((f) => f()); kedja.dispose() }
  }
}
