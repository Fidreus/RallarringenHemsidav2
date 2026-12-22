/**
 * TRAA med egen sammanvägning. Threes klipper bort allt i historiken som inte syns i just den här bilden, och då försvinner
 * fina svaga linjer (panelens springor, fogar) som bara träffas ibland. Här får det som står stilla behålla små avvikelser.
 * Stora skillnader (snöflingor, lampor, löv) klipps som förut, så att de inte lämnar spår.
 */
import { type Node, type NodeBuilder, type NodeMaterial, type TextureNode, type UniformNode, type Vector2 } from 'three/webgpu'
import { float, Fn, ivec2, luminance, max, mix, smoothstep, uv } from 'three/tsl'
import TRAANode from 'three/addons/tsl/display/TRAANode.js'
// @ts-expect-error saknar typer
import { clipAABB, flickerReduction, sampleCurrentDepth } from 'three/addons/tsl/utils/TAAUtils.js'

type F = Node<'float'>
type V2 = Node<'vec2'>
type V4 = Node<'vec4'>
interface Inre {
  beautyNode: { size(): Node<'ivec2'>; load(p: unknown): V4; sample(p: V2): V4 }
  depthNode: TextureNode
  _historyTextureNode: { sample(p: V2): V4 }
  _reprojection: { getHistoryUV(uv: V2, texel: unknown): V2; getPreviousDepth(uv: V2, nf: unknown): F }
  _cameraNearFar: UniformNode<'vec2', Vector2>
  _resolveMaterial: NodeMaterial
}

const sund = (c: V4) => max(c, 0).min(6e4) as unknown as V4

export class Utjamning extends TRAANode {
  /** Resultatet som textur. */
  textur() { return (this as unknown as { getTextureNode(): { sample(p: V2): V4 } }).getTextureNode() }

  setup(b: NodeBuilder) {
    const ut = super.setup(b)
    const t = this as unknown as Inre, { depthThreshold, edgeDepthDiff } = this as unknown as { depthThreshold: number; edgeDepthDiff: number }
    t._resolveMaterial.fragmentNode = Fn(() => {
      const har = uv() as unknown as V2, storlek = t.beautyNode.size(), texel = har.mul(storlek as never).toVar()
      const d = sampleCurrentDepth(t.depthNode, texel, t._cameraNearFar) as { get(n: string): F }
      const da = t._reprojection.getHistoryUV(har, d.get('closestPositionTexel')).toVar()
      const inom = da.greaterThanEqual(0).all().and(da.lessThanEqual(1).all())
      const kant = d.get('farthestDepth').sub(d.get('closestDepth')).greaterThan(edgeDepthDiff)
      const nyss = d.get('closestDepth').sub(t._reprojection.getPreviousDepth(da, t._cameraNearFar)).greaterThan(depthThreshold)
      const nu = sund(t.beautyNode.sample(har)).toVar(), forr = sund(t._historyTextureNode.sample(da)).toVar()
      const fart = har.sub(da).mul(storlek as never).length().toVar(), fartAndel = fart.div(128).saturate()
      const vikt = inom.and(kant.or(nyss.not())).select(float(0.05).add(fartAndel).saturate(), 1)
      // Spridningen i grannskapet i den här bilden.
      const m1 = nu.toVar(), m2 = nu.mul(nu).toVar(), sist = ivec2(storlek as never).sub(1)
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) if (x || y) {
        const granne = ivec2(texel as never).add(ivec2(x, y)) as unknown as { clamp(a: unknown, b: unknown): Node }
        const g = sund(t.beautyNode.load(granne.clamp(ivec2(0), sist))).toVar()
        m1.addAssign(g); m2.addAssign(g.mul(g))
      }
      const snitt = m1.div(9).toVar(), sprid = m2.div(9).sub(snitt.mul(snitt)).max(0).sqrt().mul(mix(0.5, 1, fartAndel.oneMinus().pow(2)))
      const klippt = (clipAABB(snitt, forr, snitt.sub(sprid), snitt.add(sprid)) as V4).toVar()
      const lf = luminance(forr.rgb), lk = luminance(klippt.rgb), avvik = lf.sub(lk).abs().div(max(lf, lk).add(0.004))
      const behall = smoothstep(0.16, 0.06, avvik).mul(smoothstep(0.4, 0.05, fart)).mul(0.985)
      return flickerReduction(nu, mix(klippt, forr, behall), vikt) as V4
    })() as never
    return ut
  }
}
