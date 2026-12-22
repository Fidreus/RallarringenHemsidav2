import { CustomBlending, DoubleSide, FrontSide, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, type Node } from 'three/webgpu'
import {
  attribute, color, float, floor, fract, fwidth, max, mix, mx_noise_float, normalize, normalView, positionLocal, positionWorld, smoothstep, sin, step, uniform, vec3, vec4
} from 'three/tsl'
import { SNOFARG, uSno } from '../miljo'

type Tal = Node<'float'>
type Vek = Node<'vec3'>

/** 0 = släckta lampor, 1 = halv- och bakljus tända. Parkerade bilar har dem släckta. */
export const nyLampa = () => uniform(0)

/** Slumptal per cell, utan textur. */
const slump3 = (c: Vek) => fract(sin(vec3(c.dot(vec3(12.99, 78.23, 37.72)), c.dot(vec3(39.35, 11.14, 83.16)), c.dot(vec3(73.16, 52.24, 9.15)))).mul(43758.545))

export type Lack = 'rod' | 'vit'

/**
 * Billack: grundfärg med metallflingor under klarlack. Flingorna ligger bara i grundskiktet, klarlacken är spegelblank.
 * Rött är en djup, genomskinlig kulör som mörknar mot kanterna. Vitt är pärlemor som drar åt blått på samma sätt.
 */
export function lackMaterial(slag: Lack) {
  const m = new MeshPhysicalNodeMaterial({ clearcoat: 1, clearcoatRoughness: 0.03, metalness: slag === 'rod' ? 0.42 : 0.04, roughness: slag === 'rod' ? 0.36 : 0.42 })
  const rakt = normalView.dot(vec3(0, 0, 1)).clamp(0, 1).pow(slag === 'rod' ? 1.3 : 1.6)
  const p = positionLocal, punkt = fwidth(positionWorld).length() // meter per bildpunkt
  // flingor: två storlekar som tonas bort när de blir mindre än en bildpunkt
  const lager = (mm: number) => {
    const h = slump3(floor(p.mul(1000 / mm * SKALA)))
    return { h, syns: smoothstep(mm / 700, mm / 2600, punkt) }
  }
  const a = lager(1.1), b = lager(2.2), styrka = slag === 'rod' ? 0.17 : 0.06
  const vrid = a.h.sub(0.5).mul(a.syns).add(b.h.sub(0.5).mul(b.syns).mul(0.4)).mul(styrka)
  m.normalNode = normalize(normalView.add(vrid))
  m.clearcoatNormalNode = normalView
  const glitter = a.h.x.pow(6).mul(a.syns).add(b.h.y.pow(9).mul(b.syns))
  const farg = slag === 'rod'
    ? mix(vec3(0.10, 0.0006, 0.004), vec3(0.50, 0.0055, 0.015), rakt).mul(glitter.mul(0.55).add(0.96))
    : mix(vec3(0.66, 0.71, 0.77), vec3(0.83, 0.825, 0.805), rakt).add(glitter.mul(0.05))
  // vintersmuts och rimfrost: matt slöja nedtill och på ovansidorna
  const y = positionWorld.y, brus = mx_noise_float(positionWorld.mul(5)).mul(0.5).add(0.5)
  const salt = smoothstep(0.62, 0.12, y.add(brus.mul(0.22))).mul(uSno).mul(0.42)
  m.colorNode = mix(farg, vec3(0.42, 0.42, 0.41), salt)
  m.clearcoatNode = float(1).sub(salt.mul(0.9))
  m.clearcoatRoughnessNode = float(0.028).add(uSno.mul(0.10)).add(salt.mul(0.4))
  return m
}
const SKALA = 2.36 // lägena är packade till -1..1 av en halv billängd

/** Allt tätt utom lacken i ett enda material. Färg, råhet, metall, lampmask och skymning ligger i hörnen (se verktyg/blender/bygg.py). */
export function detaljMaterial(uLampa: Tal) {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide }), c = attribute('color', 'vec4'), e = attribute('uv', 'vec2'), farg = c.xyz.mul(c.xyz)
  m.colorNode = farg
  m.roughnessNode = c.w
  m.metalnessNode = e.x
  m.aoNode = float(1).sub(e.y.mul(step(e.y, 0.5)).mul(2.25)) // springor, hjulhus och kupé ser nästan ingen himmel
  m.emissiveNode = farg.mul(step(0.5, e.y)).mul(uLampa).mul(14)
  return m
}

/**
 * Tonat glas: speglingen läggs ovanpå och resten dämpas med glasets ton. Ingen genomskinlighetspass behövs.
 * color = roten ur andelen ljus som släpps igenom, alfa 0 = rutans insida, som speglar den mörka kupén i stället för himlen.
 */
export function glasMaterial() {
  const m = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.02, metalness: 0, transparent: true, depthWrite: false, side: FrontSide })
  const c = attribute('color', 'vec4'), ndv = max(normalView.dot(vec3(0, 0, 1)), 0), f = float(1).sub(ndv).pow(5).mul(0.93).add(0.07)
  const frost = uSno.mul(c.w).mul(0.16).mul(mx_noise_float(positionWorld.mul(16)).mul(0.35).add(0.65))
  m.colorNode = vec3(0.62, 0.67, 0.74).mul(frost)
  m.roughnessNode = float(0.02).add(uSno.mul(0.16))
  const slapp = c.x.mul(c.x).mul(0.4).add(c.y.mul(c.y).mul(0.6))
  m.aoNode = c.w.mul(0.9).add(0.1)
  m.opacityNode = float(1).sub(slapp.mul(float(1).sub(f)).mul(float(1).sub(frost)))
  m.blending = CustomBlending
  m.blendSrc = OneFactor
  m.blendDst = OneMinusSrcAlphaFactor
  m.forceSinglePass = true
  return m
}

export function snoMaterial() {
  const m = new MeshStandardNodeMaterial({ roughness: 0.88 })
  const p = positionWorld, k = mx_noise_float(p.mul(42)).mul(0.5).add(mx_noise_float(p.mul(130)).mul(0.35))
  m.colorNode = color(SNOFARG).mul(k.mul(0.05).add(0.98))
  m.normalNode = normalize(normalView.add(vec3(k.mul(0.16), k.mul(0.10), 0)))
  return m
}

/** Mjuk kontaktskugga: mörkast under tröskeln och däcken, borta en bit utanför karossen. */
export function skuggMaterial(langd: number, bredd: number, axlar: [number, number], spar: number) {
  const m = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const p = positionLocal, hx = bredd / 2 - 0.30, hz = langd / 2 - 0.42
  const qx = max(p.x.abs().sub(hx), 0), qz = max(p.z.abs().sub(hz), 0), d = qx.mul(qx).add(qz.mul(qz)).sqrt()
  const kropp = smoothstep(0.62, 0, d).pow(1.5).mul(0.80)
  const dack = axlar.map((z) => {
    const a = p.x.abs().sub(spar).div(0.24), b = p.z.sub(z).div(0.30), r = a.mul(a).add(b.mul(b))
    return r.negate().exp().mul(0.75)
  }).reduce((s, x) => max(s, x))
  m.colorNode = vec3(0)
  m.opacityNode = float(1).sub(float(1).sub(kropp).mul(float(1).sub(dack)))
  m.blending = CustomBlending
  m.blendSrc = OneFactor
  m.blendDst = OneMinusSrcAlphaFactor
  m.outputNode = vec4(0, 0, 0, m.opacityNode as Node<'float'>)
  return m
}
