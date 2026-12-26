import {
  AddEquation, CustomBlending, LightsNode, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, OneFactor, OneMinusSrcAlphaFactor,
  type Light, type Node, type NodeBuilder, type Texture
} from 'three/webgpu'
import {
  asin, atan, attribute, cameraPosition, clamp, color, dot, float, fwidth, min, mix, modelWorldMatrixInverse, mx_noise_float,
  positionGeometry, positionViewDirection, normalView, reflectVector, select, smoothstep, texture, uv, vec2, vec3, vec4
} from 'three/tsl'
import { MATT } from '../hus/matt'
import { SNOFARG, nattbild, snomask, uNatt, uSno } from '../miljo'
import type { Sammanhang } from '../typer'
import { EL } from './spegling'

const farg = attribute<'vec3'>('farg', 'vec3'), yta = attribute<'vec4'>('yta', 'vec4'), sken = attribute<'vec4'>('sken', 'vec4')

/** Ådring och penseldrag längs uv.v. Runt 0, ungefär -1..1. */
const adring = () => mx_noise_float(vec2(uv().x.mul(85), uv().y.mul(3.2))).mul(0.65).add(mx_noise_float(vec2(uv().x.mul(19), uv().y.mul(0.9))).mul(0.5))

/** Allt ogenomskinligt utvändigt: målat trä, plåt, beslag. */
export function uteMaterial(ctx: Sammanhang, glod: boolean) {
  const m = new MeshStandardNodeMaterial()
  const fin = ctx.kvalitet !== 'lag', a = fin ? adring().mul(yta.z).toVar() : float(0)
  // Målade ytor är aldrig helt jämna: stora mjuka fläckar och svaga penseldrag.
  const flack = fin ? mx_noise_float(positionGeometry.mul(vec3(1.7, 1.1, 1.7))).mul(0.035) : float(0)
  const bas = farg.mul(a.mul(0.05).add(flack).add(1)), s = snomask({ lutning: [0.45, 0.85], brus: 0.35 }).mul(yta.w)
  m.colorNode = mix(bas, color(SNOFARG), s)
  m.roughnessNode = mix(clamp(yta.x.add(a.mul(0.12)), 0.05, 1), float(0.85), s)
  m.metalnessNode = yta.y.mul(s.oneMinus())
  if (glod) m.emissiveNode = mix(bas, color(SNOFARG), s).mul(vec3(1, 0.66, 0.34)).mul(attribute<'float'>('glod', 'float')).mul(uNatt)
  return m
}

/** Rummen lyses av bakat ljus och av solen. Lampor utomhus får inte läcka in genom väggen. */
class RumsMaterial extends MeshStandardNodeMaterial {
  override setupLighting(b: NodeBuilder) {
    const bygg = b as unknown as { lightsNode: LightsNode & { getBuiltinLights(): Light[] } }, alla = bygg.lightsNode
    bygg.lightsNode = new LightsNode().setLights(alla.getBuiltinLights().filter((l) => (l as { isDirectionalLight?: boolean }).isDirectionalLight)) as typeof alla
    const ut = super.setupLighting(b)
    bygg.lightsNode = alla
    return ut
  }
}

export function rumsMaterial(ctx: Sammanhang, /** Dagsljus in genom en öppen dörr, 0 till 1. */ inslapp?: Node<'float'>) {
  const m = new RumsMaterial()
  const a = ctx.kvalitet !== 'lag' ? adring().mul(yta.z) : float(0), bas = farg.mul(a.mul(0.22).add(1))
  m.colorNode = bas.mul(0.68) // dubbla glas släpper in ungefär två tredjedelar av dagsljuset
  m.roughnessNode = yta.x
  m.metalnessNode = yta.y
  m.aoNode = inslapp ? sken.a.add(inslapp).min(1) : sken.a
  // yta.w = lampans egen strålning.
  m.emissiveNode = bas.mul(sken.rgb).add(farg.mul(yta.w)).mul(uNatt)
  return m
}

const F0 = 0.096 // två glas ger tillsammans omkring 17 % reflex rakt framifrån

/** Glasets reflex: himlen ur omgivningsljuset, och gatan mitt emot ur panoramat (se spegling.ts). */
function speglande(panorama?: Node<'vec4'>) {
  const m = new MeshPhysicalNodeMaterial({ color: 0x000000, roughness: 0.025, metalness: 0, ior: (1 + Math.sqrt(F0)) / (1 - Math.sqrt(F0)) })
  if (!panorama) return m
  const f = dot(normalView, positionViewDirection).abs().oneMinus().max(0).pow(5).mul(1 - F0).add(F0)
  m.specularColorNode = vec3(panorama.a.oneMinus())
  m.emissiveNode = nattbild(panorama.rgb.mul(panorama.rgb)).mul(panorama.a).mul(f)
  return m
}

/** Slår upp panoramat i reflexens riktning. Byt bild genom att sätta `value`. */
export function speglingsnod(bild: Texture) {
  const r = reflectVector, el = asin(clamp(r.y, -1, 1)).mul(180 / Math.PI)
  // Varvets skarv: välj den av två vinklar som inte hoppar just här, annars syns en smal rand.
  const a = atan(r.z, r.x).div(Math.PI * 2).add(0.5).toVar(), b = a.add(0.5).fract().add(0.5).toVar()
  return texture(bild, vec2(select(fwidth(a).lessThanEqual(fwidth(b)), a, b), el.sub(EL.ner).div(EL.upp - EL.ner).clamp(0.002, 0.998)))
}

/** Fönsterglas utan transmission-pass: reflexen läggs på, bakgrunden dämpas med fresnel. */
export function glasMaterial(panorama: Node<'vec4'>) {
  const m = speglande(panorama)
  m.transparent = true
  m.depthWrite = false
  m.blending = CustomBlending
  m.blendEquation = AddEquation
  m.blendSrc = OneFactor
  m.blendDst = OneMinusSrcAlphaFactor
  const f = dot(normalView, positionViewDirection).abs().oneMinus().max(0).pow(5)
  m.opacityNode = mix(float(0.12), float(0.95), f)
  m.name = 'fonsterglas'
  return m
}

const L = (MATT.lutning * Math.PI) / 180

/**
 * Takfönstrens glas. Taket har inget hål, så schaktet innanför räknas fram per bildpunkt:
 * strålen följs in i en tänkt låda med ljusa väggar och en nedrullad gardin längst in.
 * uv = läge i glaset i meter (v uppåt längs taket), yta.xy = glasets mått.
 */
export function takglasMaterial() {
  const m = speglande(), djup = 0.42
  const kam = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz, d = positionGeometry.sub(kam).normalize()
  const n = d.y.mul(Math.cos(L)).add(d.z.mul(Math.sin(L))), s = d.y.mul(-Math.sin(L)).add(d.z.mul(Math.cos(L))), mat = yta.xy, p = vec2(uv().x, mat.y.sub(uv().y))
  const tu = select(d.x.greaterThan(0), mat.x.sub(p.x), p.x.negate()).div(d.x), tv = select(s.greaterThan(0), mat.y.sub(p.y), p.y.negate()).div(s), tn = float(-djup).div(n)
  const t = min(min(tu, tv), tn), in_ = n.mul(t).div(-djup)
  const vagg = mix(float(0.62), float(0.3), in_.sqrt()), sidan = select(tu.lessThan(tv), select(d.x.greaterThan(0), float(1.1), float(0.72)), float(0.9))
  const djupast = tn.lessThanEqual(min(tu, tv)), g = p.y.add(s.mul(t)).div(mat.y)
  const inne = select(djupast, vec3(0.9, 0.97, 1.03).mul(g.mul(0.1).add(0.46)), vec3(0.97, 1, 1.02).mul(vagg).mul(sidan))
  const sno = smoothstep(0.1, 0.55, p.y.div(mat.y).add(mx_noise_float(positionGeometry.mul(4)).mul(0.22)).add(uSno.mul(0.35)).sub(0.3)).mul(uSno).mul(0.96)
  m.colorNode = mix(inne, color(SNOFARG), sno)
  m.roughnessNode = mix(float(0.04), float(0.85), sno)
  m.specularIntensityNode = mix(float(1), float(0.25), sno)
  m.emissiveNode = inne.mul(vec3(1, 0.72, 0.42)).mul(0.05).mul(uNatt).mul(sno.oneMinus())
  m.name = 'takglas'
  return m
}

/** Lös snö på bleck och karmar. Växer fram med uSno. yta.w = snöns höjd över underlaget. */
export function snoMaterial() {
  const m = new MeshStandardNodeMaterial({ roughness: 0.85 })
  m.positionNode = positionGeometry.sub(vec3(0, yta.w.mul(uSno.oneMinus()), 0))
  m.colorNode = color(SNOFARG).mul(mx_noise_float(positionGeometry.mul(18)).mul(0.04).add(0.98))
  return m
}
