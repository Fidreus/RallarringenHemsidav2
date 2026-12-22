/** Efterbehandling. hog: AO i omgivningsljuset, TRAA med lite skärpa, glöd, vinjett, korn. mellan: MSAA, glöd, vinjett. lag: inga pass. */
import { Lighting, RenderPipeline, UnsignedByteType, type Camera, type Node, type Scene, VelocityNode, type WebGPURenderer } from 'three/webgpu'
import { builtinAOContext, context, float, Fn, hash, max, min, mix, modelViewMatrix, mrt, normalView, packNormalToRGB, pass, positionLocal, renderOutput, sample, screenCoordinate, screenSize, screenUV, smoothstep, uniform, unpackRGBToNormal, vec2, vec4 } from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import type { Bildkedja, Lage, Sammanhang } from '../typer'
import { uSkuggbrus } from './skuggor'
import { Utjamning } from './utjamning'

type V4 = Node<'vec4'>

/**
 * Rörelse per bildpunkt för TRAA. Till skillnad från threes egen räknas vindens och andra förskjutningar i positionNode som stilla
 * (de rör sig millimeter per bild), och himlen flyttar sig inte med kameran.
 */
class Rorelse extends VelocityNode {
  setup(b?: unknown) {
    const w = (b as { material: { name: string } }).material.name === 'Background.material' ? 0 : 1, p = vec4(positionLocal, w)
    const v = this as unknown as Record<'currentProjectionMatrix' | 'previousProjectionMatrix' | 'previousCameraViewMatrix' | 'previousModelWorldMatrix', Node<'mat4'>>
    const nu = v.currentProjectionMatrix.mul(modelViewMatrix.mul(p)), da = v.previousProjectionMatrix.mul(v.previousCameraViewMatrix.mul(v.previousModelWorldMatrix.mul(p)))
    return nu.xy.div(nu.w).sub(da.xy.div(da.w)) as never
  }
}

export interface LjusBild extends Bildkedja {
  /** Bygger shaders för alla pass i förväg. Finns inte i 'lag', där räcker renderer.compileAsync. */
  kompilera?(framsteg?: (e: { loaded: number; total: number }) => void): Promise<void>
}

export function skapaBild(r: WebGPURenderer, scen: Scene, kamera: Camera, ctx: Sammanhang): LjusBild {
  if (ctx.kvalitet === 'lag') return { rendera: () => r.render(scen, kamera), sattLage() {}, kasta() {} }
  const hog = ctx.kvalitet === 'hog', kasta: (() => void)[] = []
  const uTroskel = uniform(1), uGlod = uniform(0.1), uBild = uniform(0), uAo = uniform(1)
  let bild: V4, ljusbild: V4
  const passen: ReturnType<typeof pass>[] = []

  if (hog) {
    // Djup, normaler och rörelse först, utan ljus: billigt.
    const for_ = pass(scen, kamera, { samples: 0 }) // TRAA tål inte flera prov per punkt, även om renderaren har det
    for_.name = 'Förpass'
    for_.transparent = false
    const fart = new Rorelse(), utanLjus = new Lighting()
    utanLjus.enabled = false
    for_.lighting = utanLjus
    for_.setMRT(mrt({ output: packNormalToRGB(normalView), velocity: fart }))
    for_.getTexture('output').type = UnsignedByteType
    const normaler = for_.getTextureNode('output'), djup = for_.getTextureNode('depth'), rorelse = for_.getTextureNode('velocity')
    const skymd = ao(djup, sample((uv: Node<'vec2'>) => unpackRGBToNormal(normaler.sample(uv))) as never, kamera)
    skymd.resolutionScale = 0.5
    skymd.radius.value = 1.1
    skymd.thickness.value = 0.7
    skymd.samples.value = 12
    skymd.useTemporalFiltering = true
    const farg = pass(scen, kamera, { samples: 0 })
    farg.name = 'Färg'
    passen.push(for_, farg)
    farg.contextNode = builtinAOContext(skymd.getTextureNode().sample(screenUV).r)
    const slat = new Utjamning(farg.getTextureNode('output') as never, djup as never, rorelse as never, kamera)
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
    kasta.push(() => { for_.dispose(); farg.dispose(); skymd.dispose(); slat.dispose() })
  } else {
    const farg = pass(scen, kamera, { samples: 4 })
    farg.name = 'Färg'
    passen.push(farg)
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
      for (const [x, y] of [[1.5, 0.5], [-0.5, 1.5], [-1.5, -0.5], [0.5, -1.5]]) s = s.add(t.sample(screenUV.add(p.mul(vec2(x, y)))).r)
      return s.div(6)
    })
    bild = Fn(() => { const c = ljusbild.toVar(), l = max(c.r, max(c.g, c.b)); return vec4(c.rgb.mul(mix(float(1), jamn(), uAo.mul(smoothstep(1, 0.5, l)))), 1) })() as unknown as V4
    kasta.push(() => { farg.dispose(); skymd.dispose() })
  }

  // Bara det som är ljusare än en solbelyst vit vägg glöder, med mjuk övergång.
  const ljust = Fn(() => {
    const c = ljusbild.rgb.min(40), l = max(c.r, max(c.g, c.b)), over = l.sub(uTroskel).max(0)
    return vec4(c.mul(over.div(l.add(1e-4))), 1)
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

  const satt = (lage: Lage) => {
    uTroskel.value = lage === 'dag' ? 3 : 1.1
    uAo.value = lage === 'dag' ? 0.5 : 0.9
    uGlod.value = lage === 'dag' ? 0.05 : 0.4
  }
  satt(ctx.lage)
  return {
    rendera() {
      uBild.value = (uBild.value + 1) % 512
      if (hog) uSkuggbrus.value = uBild.value % 32
      kedja.render()
    },
    sattLage: satt,
    async kompilera(framsteg) {
      for (let i = 0; i < passen.length; i++) {
        const p = passen[i], fore = { l: r.lighting, t: r.transparent }
        if (p.lighting) r.lighting = p.lighting
        r.transparent = p.transparent
        const klart = p.compileAsync(r) // listan över vad som ska byggas görs direkt, resten löper i bakgrunden
        r.lighting = fore.l; r.transparent = fore.t
        await klart
        framsteg?.({ loaded: i + 1, total: passen.length })
      }
    },
    kasta() { uSkuggbrus.value = 0; kasta.forEach((f) => f()); kedja.dispose() }
  }
}
