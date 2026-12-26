/**
 * Fåglarnas enda material. Hörnen flyttas i shadern efter benens matriser, som ligger i en liten textur: en rad per fågel, och under dem samma rader från förra bilden.
 * Fjädrarnas färg kommer ur utseende.ts. Vingens och stjärtens undersida är samma yta sedd bakifrån.
 */
import { CustomBlending, DataArrayTexture, DataTexture, DoubleSide, FloatType, LinearFilter, LinearMipmapLinearFilter, MeshStandardNodeMaterial, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, RGBAFormat, SrcAlphaFactor, UnsignedByteType } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { uNatt } from '../../../miljo'
import type { Kvalitet } from '../../../typer'
import type { Art } from './arter'
import { SORT } from './kropp'
import { BREDD } from './pose'
import { mala, UNDER } from './utseende'

const T = TSL as any // eslint-disable-line -- samma som i mark/brus.ts: läsbara uttryck, kontrolleras när shadern byggs
type Nod = any // eslint-disable-line

/** Fjädrar är matta: med vanlig glans blir en svart stjärt vit i motljus. `glans` = det lilla de speglar, färgat där fågeln skimrar. */
class Fjadermaterial extends MeshStandardNodeMaterial {
  glans: Nod = T.vec3(0.01)
  setupSpecular() { const g = this.glans.toVar(); T.specularColor.assign(g); T.specularColorBlended.assign(g); T.specularF90.assign(0.03) }
}

export function fjadrar(arter: readonly Art[], kval: Kvalitet) {
  const n = kval === 'hog' ? 256 : 128, d = new Uint8Array(n * n * 4 * arter.length)
  arter.forEach((a, i) => mala(a, n, d, i * n * n * 4))
  const t = new DataArrayTexture(d, n, n, arter.length)
  t.format = RGBAFormat; t.type = UnsignedByteType; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = kval === 'lag' ? 1 : 4; t.needsUpdate = true
  return t
}
export function bentextur(antal: number) {
  const d = new Float32Array(BREDD * antal * 2 * 4), t = new DataTexture(d, BREDD, antal * 2, RGBAFormat, FloatType)
  t.magFilter = t.minFilter = NearestFilter; t.generateMipmaps = false; t.needsUpdate = true
  return { d, t }
}

export function fagelmaterial(kval: Kvalitet, tBen: DataTexture, tFjader: DataArrayTexture, antal: number) {
  const hog = kval === 'hog', m = new Fjadermaterial({ metalness: 0, side: DoubleSide }), A = (s: string, t: string): Nod => T.attribute(s, t)
  const p0 = A('position', 'vec3'), p1 = A('p1', 'vec3'), n0 = A('n0', 'vec4'), n1 = A('n1', 'vec4'), farg = A('farg', 'vec4'), ben = A('ben', 'vec4'), uv = A('uv', 'vec2')
  const rad = T.int(ben.x.add(0.5)), sort = n0.w.mul(127).add(0.5).floor(), arVinge = T.step(SORT.vinge - 0.5, sort).mul(T.step(sort, SORT.vinge + 0.5)), arStjart = T.step(SORT.stjart - 0.5, sort).mul(T.step(sort, SORT.stjart + 0.5)), arSkugga = T.step(SORT.skugga - 0.5, sort)
  const las = (x: Nod, y: Nod): Nod => T.textureLoad(tBen, T.ivec2(x, y))
  /** Hörnets plats i världen, nu eller i förra bilden (skjut = så många rader ner). Svarar också med normalen. */
  const plats = (skjut: number) => {
    const y = rad.add(skjut), par = las(T.int(BREDD - 1), y).toVar(), vikt = T.mix(T.mix(ben.w.div(255), par.x, arVinge), par.y, arStjart).toVar()
    const matris = (b: Nod) => { const x = T.int(b.add(0.5)).mul(3); return [0, 1, 2].map((i) => las(x.add(i), y).toVar()) }
    const a = matris(ben.y), b = matris(ben.z), P = (r: Nod[], p: Nod) => { const q = T.vec4(p, 1); return T.vec3(r[0].dot(q), r[1].dot(q), r[2].dot(q)) }, N = (r: Nod[], q: Nod) => T.vec3(r[0].xyz.dot(q), r[1].xyz.dot(q), r[2].xyz.dot(q))
    return { p: T.mix(P(a, p0), P(b, p1), vikt), n: T.mix(N(a, n0.xyz).normalize(), N(b, n1.xyz).normalize(), vikt), par }
  }
  const vN = T.varyingProperty('vec3', 'vFagelN'), vForra = T.varyingProperty('vec3', 'vFagelForra'), vNu = T.varyingProperty('vec3', 'vFagelNu'), vMat = T.varyingProperty('vec4', 'vFagelMat')
  m.positionNode = T.Fn(() => {
    const q = plats(0), p = q.p.toVar()
    // Skuggfläcken dras mot kameran längs synlinjen: den ligger kvar i bilden men skyms inte av gräs och ojämn snö
    const mot = T.cameraPosition.sub(p), l = T.length(mot)
    p.addAssign(mot.div(l).mul(arSkugga).mul(T.min(l.mul(0.012), 0.12).add(0.016)))
    vN.assign(q.n); vMat.assign(T.vec4(arSkugga, T.max(arVinge, arStjart), q.par.z, n1.w.mul(127)))
    if (hog) { vNu.assign(p); vForra.assign(plats(antal).p) }
    return p
  })()
  const under = T.float(1).sub(T.faceDirection).mul(0.5).mul(vMat.y), vand = T.mix(1, T.faceDirection, vMat.y)
  const Nv = T.normalize(vN).mul(vand).toVar(), skugga = T.step(0.5, vMat.x)
  m.normalNode = T.cameraViewMatrix.mul(T.vec4(Nv, 0)).xyz.normalize()
  const vUv = T.varying(uv), vF = T.varying(farg), f = T.texture(tFjader, vUv.add(T.vec2(0, under.mul(UNDER)))).depth(T.int(vMat.w.add(0.5))).toVar()
  const motOga = T.normalize(T.cameraPosition.sub(T.positionWorld)), kant = T.float(1).sub(Nv.dot(motOga).clamp(0, 1))
  // Skatans och starens glans: färgen glider mellan blått och grönt med vinkeln
  const skimmer = f.a.mul(T.float(1).sub(under)), ton = T.mix(T.vec3(0.45, 0.85, 1.25), T.vec3(0.5, 1.25, 0.85), T.smoothstep(0.25, 0.8, kant))
  // I skymningen lyfts det svartaste lite, annars är en koltrast i snön bara ett hål
  const bas = f.rgb.mul(f.rgb).mul(vF.rgb).mul(vF.rgb).add(T.vec3(0.03, 0.03, 0.032).mul(uNatt)).toVar()
  m.colorNode = T.mix(bas.mul(T.mix(T.vec3(1), ton.mul(1.2), skimmer.mul(0.5))), T.vec3(0.004, 0.005, 0.008), skugga)
  m.roughnessNode = T.mix(vF.a, vF.a.mul(0.62), skimmer)
  // Ögat, näbben och benen är blanka (låg strävhet i hörnfärgen), fjädrarna inte. I skymningen är det glansen som ger en svart fågel form
  m.glans = T.mix(T.mix(T.vec3(0.04), T.vec3(T.mix(0.009, 0.04, uNatt)), T.smoothstep(0.45, 0.66, vF.a)), ton.mul(0.009), skimmer)
  // Ljuset genom utslagna pennor mot himlen, och det mjuka ljuset runt fjäderdräktens kant
  m.aoNode = T.mix(T.smoothstep(-1.1, 0.35, Nv.y).mul(0.45).add(0.55), 1, skugga)
  const r = T.length(vUv), flack = T.smoothstep(1, 0, r).pow(1.35).mul(vMat.z)
  m.opacityNode = T.mix(1, flack, skugga)
  m.alphaTest = 0.03
  m.outputNode = T.Fn(() => { const ut = T.output.rgb.max(0).min(T.mix(9, 1.6, uNatt)); return T.vec4(ut.mul(T.pow(kant, 3).mul(T.mix(0.22, 0.9, uNatt)).mul(T.float(1).sub(skugga)).add(1)), T.output.a) })()
  m.blending = CustomBlending
  m.blendSrc = SrcAlphaFactor; m.blendDst = OneMinusSrcAlphaFactor; m.blendSrcAlpha = OneFactor; m.blendDstAlpha = OneMinusSrcAlphaFactor
  if (hog) m.mrtNode = T.mrt({ velocity: T.Fn((b: Nod) => {
    const fart = b.renderer.getMRT()?.get('velocity')
    if (!fart?.previousModelWorldMatrix) return T.vec4(0)
    const klipp = (k: Nod): Nod => k.xy.div(k.w)
    return T.vec4(klipp(fart.currentProjectionMatrix.mul(T.cameraViewMatrix.mul(T.vec4(vNu, 1)))).sub(klipp(fart.previousProjectionMatrix.mul(fart.previousCameraViewMatrix.mul(T.vec4(vForra, 1))))), 0, T.float(1).sub(skugga))
  })() })
  return m
}
