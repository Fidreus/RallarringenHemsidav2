import { CustomBlending, DoubleSide, FrontSide, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, type Node } from 'three/webgpu'
import {
  atan, attribute, cameraPosition, color, float, floor, fract, fwidth, max, min, mix, modelScale, modelWorldMatrix, mx_noise_float, normalize, normalView, normalWorldGeometry, positionLocal, positionWorld, reflect, smoothstep, sin, step, uniform, vec2, vec3, vec4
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
  const m = new MeshPhysicalNodeMaterial({ clearcoat: 1, clearcoatRoughness: 0.03, metalness: slag === 'rod' ? 0.24 : 0.04, roughness: slag === 'rod' ? 0.36 : 0.42 })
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
    ? mix(vec3(0.26, 0.003, 0.009), vec3(0.50, 0.0055, 0.015), rakt).mul(glitter.mul(0.55).add(0.96))
    : mix(vec3(0.66, 0.71, 0.77), vec3(0.83, 0.825, 0.805), rakt).add(glitter.mul(0.05))
  // vintersmuts och rimfrost: matt slöja nedtill och på ovansidorna
  const y = positionWorld.y, brus = mx_noise_float(positionWorld.mul(5)).mul(0.5).add(0.5)
  const salt = smoothstep(0.62, 0.12, y.add(brus.mul(0.22))).mul(uSno).mul(0.42)
  m.colorNode = mix(farg, vec3(0.42, 0.42, 0.41), salt)
  m.clearcoatNode = float(1).sub(salt.mul(0.9))
  m.clearcoatRoughnessNode = float(0.028).add(uSno.mul(0.10)).add(salt.mul(0.4))
  if (slag === 'rod') {
    // Åt sidorna och bakåt står den andra bilen, häcken och garaget i skugga. Där skulle omgivningskartans soliga gata annars göra sidan grå i flack vinkel.
    const r = reflect(positionWorld.sub(cameraPosition).normalize(), normalWorldGeometry), framat = r.dot(modelWorldMatrix.mul(vec4(0, 0, 1, 0)).xyz.normalize())
    const skymd = smoothstep(0.55, 0.12, r.y).mul(smoothstep(0.55, -0.15, framat).mul(0.45).add(0.55))
    m.clearcoatNode = float(1).sub(salt.mul(0.9)).mul(float(1).sub(skymd.mul(0.74)))
    m.specularIntensityNode = float(1).sub(skymd.mul(0.7))
  }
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

/** Vindrutan i bilens mått: nederkant och överkant längs bilen, längd längs glaset, halv bredd nertill, höjd till sidorutornas underkant. */
export type Vindruta = [number, number, number, number, number]

/**
 * Tonat glas: speglingen läggs ovanpå och resten dämpas med glasets ton. Ingen genomskinlighetspass behövs.
 * color = roten ur andelen ljus som släpps igenom. Alfa 0 = rutans insida, som speglar den mörka kupén i stället för himlen, 1 = vindrutan.
 * I jul är rutorna frostiga och torkarna har gjort två solfjädrar rena på vindrutan.
 */
export function glasMaterial(ruta: Vindruta) {
  const m = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.02, metalness: 0, transparent: true, depthWrite: false, side: FrontSide })
  const c = attribute('color', 'vec4'), ndv = normalView.dot(vec3(0, 0, 1)).clamp(0, 1), f = float(1).sub(ndv).pow(5).mul(0.93).add(0.07)
  const [ner, over, langd, bredd, midja] = ruta.map((v) => uniform(v)), p = positionLocal.mul(modelScale)
  const grov = mx_noise_float(p.mul(9)), fin = mx_noise_float(p.mul(vec3(95, 95, 40))), t = ner.sub(p.z).div(ner.sub(over)), upp = t.mul(langd)
  // vad ett torkarblad sveper: vridpunkt, innersta och yttersta radie. Bladet lämnar tunna ränder efter sig och tar sämre mot ändarna.
  const svep = (y: number, r0: Tal, r1: Tal, slut: number) => {
    const d = vec2(y, 0.02).sub(vec2(p.x, upp)), r = d.length(), v = atan(d.y.negate(), d.x), rand = sin(r.mul(236).add(grov.mul(5))).mul(sin(r.mul(97).add(1))).mul(0.5).add(0.5)
    const inom = smoothstep(r0, r0.add(0.03), r).mul(smoothstep(r1, r1.sub(0.012), r)).mul(smoothstep(0.03, 0.07, v)).mul(smoothstep(slut, slut - 0.035, v))
    return inom.mul(float(1).sub(rand.pow(6).mul(fin.mul(0.6).add(grov.mul(0.8)).add(0.3).max(0)).mul(0.3)))
  }
  const ren = max(svep(0.40, float(0.10), langd.mul(0.80), 1.66), svep(-0.20, float(0.08), langd.mul(0.53), 1.62))
  const kant = smoothstep(0.16, 0, min(min(upp, langd.sub(upp)), bredd.mul(float(1).sub(t.mul(0.12))).sub(p.x.abs())))
  const fram = float(1).sub(ren).mul(kant.mul(0.30).add(0.60).add(grov.mul(0.22)).add(fin.mul(0.16))).add(0.03)
  const sida = smoothstep(0.24, 0, p.y.sub(midja)).mul(step(midja.sub(0.06), p.y)).mul(0.34).add(0.14).mul(grov.mul(0.5).add(fin.mul(0.35)).add(0.75))
  const frost = mix(sida.mul(step(0.3, c.w)), fram, step(0.8, c.w)).mul(uSno).clamp(0, 0.95)
  m.colorNode = vec3(0.66, 0.70, 0.76).mul(frost)
  m.roughnessNode = mix(float(0.02), float(0.75), smoothstep(0.05, 0.6, frost))
  const slapp = c.x.mul(c.x).mul(0.4).add(c.y.mul(c.y).mul(0.6)), inne = step(c.w, 0.3)
  m.aoNode = float(1).sub(inne.mul(0.9))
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
  m.positionNode = positionLocal.sub(vec3(0, float(1).sub(uSno).mul(0.045 / SKALA), 0)) // täcket växer upp ur karossen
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
