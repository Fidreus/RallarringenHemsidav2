/**
 * TRAA med egen sammanvägning. Threes klipper bort allt i historiken som inte syns i just den här bilden, och då försvinner
 * fina svaga linjer (panelens springor, fogar) som bara träffas ibland. Här får det som står stilla behålla små avvikelser.
 * Stora skillnader i ljus eller färg klipps, så att de inte lämnar spår.
 *
 * Historikens alfa räknar hur många bilder en bildpunkt har samlat. Nya punkter får ett rent medelvärde i stället för att vänta ut
 * en brusig första bild, och 0 betyder att punkten inte får användas i nästa bild (snöflingor och annat som far förbi).
 */
import { type Camera, type Node, type NodeBuilder, type NodeMaterial, type TextureNode, type UniformNode, type Vector2 } from 'three/webgpu'
import { float, Fn, ivec2, max, min, mix, perspectiveDepthToViewZ, select, smoothstep, uniform, uv, vec2, vec4 } from 'three/tsl'
import TRAANode from 'three/addons/tsl/display/TRAANode.js'
// @ts-expect-error saknar typer
import { clipAABB, flickerReduction, sampleCurrentDepth } from 'three/addons/tsl/utils/TAAUtils.js'

type F = Node<'float'>
type V2 = Node<'vec2'>
type V3 = Node<'vec3'>
type V4 = Node<'vec4'>
type M4 = UniformNode<'mat4', unknown>
interface Inre {
  beautyNode: { size(): Node<'ivec2'>; load(p: unknown): V4; sample(p: V2): V4 }
  depthNode: TextureNode
  velocityNode: { load(p: unknown): V4 }
  _historyTextureNode: { sample(p: V2): V4 }
  _reprojection: { getPreviousDepth(uv: V2, nf: unknown): F } & Record<'cameraWorldMatrix' | 'cameraProjectionMatrixInverse' | 'previousCameraViewMatrix' | 'previousCameraProjectionMatrix', M4>
  _cameraNearFar: UniformNode<'vec2', Vector2>
  _resolveMaterial: NodeMaterial
}

/** Så många bilder väger lika. Sedan byts en tjugondel ut per bild. */
const MINNE = 20
const sund = (c: V4) => max(c, 0).min(6e4) as unknown as V4
const storst = (c: V3) => max(c.r, max(c.g, c.b)) as unknown as F
/** Från djup 0..1 till meter framför kameran. */
const meter = (d: F, nf: UniformNode<'vec2', Vector2>) => perspectiveDepthToViewZ(d, nf.x, nf.y).negate() as unknown as F

/** Historiken läst med Catmull-Rom i fem prov: skarp även när kameran rör sig. Exakt mitt i en bildpunkt ger den punktens värde. */
function skarpt(t: { sample(p: V2): V4 }, plats: V2, storlek: V2): V3 {
  const p = plats.mul(storlek).toVar(), p1 = p.sub(0.5).floor().add(0.5).toVar(), f = p.sub(p1).toVar()
  const w0 = f.mul(f.mul(float(1).sub(f.mul(0.5))).sub(0.5)).toVar(), w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1).toVar()
  const w2 = f.mul(f.mul(float(2).sub(f.mul(1.5))).add(0.5)).toVar(), w3 = f.mul(f).mul(f.mul(0.5).sub(0.5)).toVar(), w12 = w1.add(w2).toVar()
  const a = p1.sub(1).div(storlek).toVar(), b = p1.add(w2.div(w12)).div(storlek).toVar(), c = p1.add(2).div(storlek).toVar()
  const prov: [F, F, F][] = [[b.x, a.y, w12.x.mul(w0.y)], [a.x, b.y, w0.x.mul(w12.y)], [b.x, b.y, w12.x.mul(w12.y)], [c.x, b.y, w3.x.mul(w12.y)], [b.x, c.y, w12.x.mul(w3.y)]] as never
  let summa = vec4(0) as unknown as V4
  for (const [x, y, w] of prov) summa = summa.add(vec4(sund(t.sample(vec2(x, y) as never)).rgb, 1).mul(w)) as never
  const s = summa.toVar()
  return max(s.rgb.div(s.a), 0) as unknown as V3
}

export class Utjamning extends TRAANode {
  /** 1 i bilden efter ett kamerahopp eller byte: då används ingen historik alls. */
  readonly uKasta = uniform(1) as unknown as UniformNode<'float', number>

  /** skymning = en nod som ska räknas en gång per bild, efter att världen ritats, fast den här noden inte läser den. */
  constructor(bild: TextureNode, djup: TextureNode, fart: TextureNode, kamera: Camera, private skymning: Node) { super(bild, djup, fart, kamera) }

  /** Resultatet som textur. */
  textur() { return (this as unknown as { getTextureNode(): { sample(p: V2): V4 } }).getTextureNode() }

  setup(b: NodeBuilder) {
    const ut = super.setup(b)
    ;(this.skymning as unknown as { build(b: NodeBuilder): void }).build(b)
    const t = this as unknown as Inre, nf = t._cameraNearFar, R = t._reprojection
    t._resolveMaterial.fragmentNode = Fn(() => {
      const har = uv() as unknown as V2, storlek = t.beautyNode.size(), S = vec2(storlek as never) as unknown as V2, texel = har.mul(S).toVar()
      const d = sampleCurrentDepth(t.depthNode, texel, nf) as { get(n: string): F }, djup = d.get('closestDepth').toVar()
      const fart = t.velocityNode.load(d.get('closestPositionTexel')).xy.toVar(), egen = t.velocityNode.load(texel).x
      const da = har.sub(fart.mul(vec2(0.5, -0.5))).toVar() as unknown as V2, steg = har.sub(da).mul(S).length().toVar(), fartAndel = steg.div(128).saturate().toVar()
      const inom = da.greaterThanEqual(0).all().and(da.lessThanEqual(1).all())
      const far = egen.abs().greaterThan(4) // markerat av snöflingor, gnistor och liknande

      // Avtäckt yta: det som syns nu ligger längre bort än det som syntes där. Snett sedda ytor och kanter får större marginal.
      const z = meter(djup, nf).toVar(), spridning = meter(d.get('farthestDepth'), nf).sub(z), zForr = meter(R.getPreviousDepth(da, nf), nf)
      const avtackt = z.sub(zForr).greaterThan(z.mul(0.012).add(0.04).add(spridning.mul(1.5)))
      // Det som rör sig på egen hand har inget jämförbart djup. Där får färgklippningen räcka.
      const kl = vec4(har.mul(vec2(2, -2)).add(vec2(-1, 1)), djup, 1), v = (R.cameraProjectionMatrixInverse as unknown as { mul(a: unknown): V4 }).mul(kl).toVar()
      const w = (R.previousCameraProjectionMatrix as unknown as { mul(a: unknown): V4 }).mul((R.previousCameraViewMatrix as unknown as { mul(a: unknown): V4 }).mul((R.cameraWorldMatrix as unknown as { mul(a: unknown): V4 }).mul(vec4(v.xyz.div(v.w), 1))))
      const stillaDa = w.xy.div(w.w).mul(vec2(0.5, -0.5)).add(0.5), rorlig = stillaDa.sub(da).mul(S).length().greaterThan(spridning.greaterThan(z.mul(0.05)).select(float(6), 2))

      const samlat = sund(t._historyTextureNode.sample(da)).a.toVar()
      const giltig = inom.and(far.not()).and(samlat.greaterThan(0.75)).and(avtackt.not().or(rorlig)).and(this.uKasta.lessThan(0.5))
      const antal = select(giltig, min(samlat, MINNE - 1).add(1), 1).toVar()

      // Spridningen i grannskapet i den här bilden.
      const nu = sund(t.beautyNode.sample(har)).rgb.toVar() as unknown as V3, forr = skarpt(t._historyTextureNode, da, S).toVar()
      const m1 = nu.toVar(), m2 = nu.mul(nu).toVar(), sist = ivec2(storlek as never).sub(1)
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) if (x || y) {
        const granne = ivec2(texel as never).add(ivec2(x, y)) as unknown as { clamp(a: unknown, b: unknown): Node }
        const g = sund(t.beautyNode.load(granne.clamp(ivec2(0), sist))).rgb.toVar()
        m1.addAssign(g as never); m2.addAssign(g.mul(g) as never)
      }
      const snitt = m1.div(9).toVar(), sprid = m2.div(9).sub(snitt.mul(snitt)).max(0).sqrt().mul(mix(0.5, 1, fartAndel.oneMinus().pow(2))).toVar()
      const klippt = (clipAABB(vec4(snitt, 1), vec4(forr, 1), vec4(snitt.sub(sprid), 1), vec4(snitt.add(sprid), 1)) as V4).rgb.toVar() as unknown as V3
      // Skillnaden mäts i varje färg för sig: tegelrött och beige panel kan vara lika ljusa.
      const avvik = storst(forr.sub(klippt).abs() as never).div(max(storst(forr), storst(klippt)).add(0.004))
      const behall = smoothstep(0.16, 0.06, avvik).mul(smoothstep(0.4, 0.05, steg)).mul(0.985)
      const vikt = select(giltig, float(1).div(antal).add(fartAndel).saturate(), 1)
      const klar = flickerReduction(vec4(nu, 1), vec4(mix(klippt, forr, behall), 1), vikt) as V4
      return vec4(klar.rgb, select(far.or(this.uKasta.greaterThan(0.5)), 0, antal))
    })() as never
    return ut
  }
}
