// Husets material. Färgen ligger som hörnattribut, så att trä, plåt och pannor blir var sitt ritanrop.
import { Color, DoubleSide, MeshStandardNodeMaterial, type Node } from 'three/webgpu'
import { attribute, color, cos, exp, float, fwidth, mix, mx_noise_float, normalLocal, normalMap, normalWorldGeometry, positionLocal, sin, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl'
import { medSno, SNOFARG, uNatt, uSno } from '../miljo'
import { textur } from '../texturer'
import { ENTRELAMPA } from './matt'

type F = Node<'float'>
const V = <T extends string = 'vec3'>(n: unknown) => n as Node<T>
const attr = () => ({ farg: attribute('farg', 'vec4') as Node<'vec4'>, d: attribute('data', 'vec4') as Node<'vec4'> })
const bild = (namn: string, fil: string, meter: number, farg = false, uvn: unknown = uv()) =>
  texture(textur(`texturer/${namn}/${fil}.jpg`, { farg }), (uvn as Node<'vec2'>).div(meter)) as Node<'vec4'>
/** 1 under lo, 0 över hi. */
const avtar = (hi: number, lo: number, x: unknown) => smoothstep(lo, hi, x as never).oneMinus() as F
/** Ett mönster som är finare än bildpunkterna blir prickar och rutor. På håll går det därför över i sitt medelvärde. `matt` = läget i mönstret, där ett varv är 1. */
const jamnat = (monster: unknown, medel: number, matt: unknown) => mix(float(medel), monster as F, avtar(0.55, 0.14, fwidth(matt as F))) as F
const b2 = (x: unknown, y: unknown, z: unknown) => mx_noise_float(vec3(x as never, y as never, z as never)) as F

export interface HusMaterial { tra: MeshStandardNodeMaterial; tak: MeshStandardNodeMaterial; plat: MeshStandardNodeMaterial; betong: MeshStandardNodeMaterial; glas: MeshStandardNodeMaterial; sno: MeshStandardNodeMaterial; is: MeshStandardNodeMaterial }
let delade: HusMaterial | null = null
let anvandare = 0

/** Målat trä. data = höjd över mark / 8 m, avstånd till takets undersida / 8 m, omgivningsljus, läge tvärs brädan (0 och 1 = under läkten). */
function tra() {
  const m = new MeshStandardNodeMaterial({ roughness: 0.6 }), { farg, d } = attr(), p = positionLocal
  const hojd = d.x.mul(8), topp = d.y.mul(8)
  const korn = bild('fine_grained_wood', 'diff', 0.6, true).r.div(0.055).clamp(0.2, 2.2)
  const strim = b2(p.x.add(p.z).mul(9), p.y.mul(0.5), p.z.mul(2)).mul(0.05), flack = b2(p.x.mul(0.7), p.y.mul(0.6), p.z.mul(0.7)).mul(0.05)
  const smuts = avtar(0.5, 0.05, hojd.add(b2(p.x.mul(5), p.y.mul(2), p.z.mul(5)).mul(0.18))).mul(0.3)
  const grund = farg.rgb.mul(farg.rgb).mul(mix(float(1), korn, 0.1)).mul(strim.add(flack).add(1))
  // Hörnet mellan bräda och läkt: mindre ljus och lite damm
  const horn = jamnat(avtar(0.215, 0.15, float(0.5).sub(d.w.sub(0.5).abs())), 0.12, d.w)
  m.colorNode = mix(grund, grund.mul(vec3(0.62, 0.6, 0.5)), smuts).mul(horn.mul(0.2).oneMinus()) as never
  m.roughnessNode = float(0.56).add(korn.mul(0.06)).add(smuts.mul(0.4)) as never
  // Vägglampan sitter så nära att panelen intill den bränns ljus. Alla husen har den på samma plats, spegelvänt eller inte
  const till = vec3(p.x.abs().sub(ENTRELAMPA.x), p.y.sub(ENTRELAMPA.y), p.z)
  m.emissiveNode = (m.colorNode as unknown as Node<'vec3'>).mul(vec3(1, 0.64, 0.35)).mul(exp(till.dot(till).mul(-34))).mul(uNatt).mul(1.4) as never
  m.normalNode = normalMap(bild('fine_grained_wood', 'nor', 0.6), vec2(1)) as never
  m.aoNode = d.z.mul(mix(float(0.45), float(1), smoothstep(0, 0.32, topp))).mul(horn.mul(0.5).oneMinus()) as never
  m.shadowSide = DoubleSide
  return m
}

/** Snöns andel på en pannas yta. Pannorna pudras fläckvis innan det tjocka täcket växer upp ur dem, och är vita när det gör det. */
export function pudrat(upp: Node<'float'>, brus: Node<'float'>): Node<'float'> {
  const vaxt = uSno.mul(3).clamp(0, 1), g = vaxt.oneMinus().mul(0.5)
  return smoothstep(g.add(0.3), g.add(0.68), upp.add(brus.mul(0.22))).mul(vaxt) as Node<'float'>
}

/** Betongpannor. data = läge i sidled (pannans bredd = 0,8), läge längs pannan (0 = framkant), patina, rinnstråk. */
function tak() {
  const m = new MeshStandardNodeMaterial({ roughness: 0.82 }), { farg, d } = attr(), p = positionLocal
  const korn = bild('granular_concrete', 'diff', 1.3, true).g.div(0.136)
  const tvars = d.x.mul(1.25), vag = cos(tvars.mul(Math.PI * 4)).mul(0.5).add(0.5) as F, ranna = jamnat(vag.mul(vag).mul(vag), 0.31, tvars.mul(2)), strak = d.w.mul(2).sub(1)
  const stort = b2(p.x.mul(0.55), p.y.mul(0.55), p.z.mul(0.55)), litet = b2(p.x.mul(6), p.y.mul(6), p.z.mul(6)), prick = b2(p.x.mul(55), p.y.mul(55), p.z.mul(55))
  // Skuggan under nästa panna är bredast i rännorna, så att skarven blir vågig
  const kant = float(0.965).sub(vag.mul(0.085)), under = jamnat(smoothstep(kant, kant.add(0.035), d.y), 0.05, d.y)
  const fram = jamnat(avtar(0.05, 0, d.y), 0.03, d.y), skarv = jamnat(avtar(0.022, 0, tvars.add(0.5).fract().sub(0.5).abs()), 0.02, tvars)
  let c = V(farg.rgb.mul(farg.rgb).mul(korn.mul(0.3).add(0.7)).mul(stort.mul(0.13).add(litet.mul(0.1)).add(strak.mul(0.1)).add(1)))
  // Smuts och påväxt: rännorna, och mörka stråk och fläckar över hela taket
  c = V(mix(c, c.mul(vec3(0.5, 0.45, 0.42)), ranna.mul(0.66).add(litet.mul(0.2)).clamp(0, 1)))
  c = V(mix(c, c.mul(vec3(0.5, 0.46, 0.45)), smoothstep(0.12, 0.85, stort.mul(0.36).sub(strak.mul(0.55)).add(litet.mul(0.46)).add(prick.mul(0.2))).mul(d.z.mul(3).add(0.2).clamp(0, 0.7))))
  c = V(mix(c, c.mul(vec3(0.3, 0.13, 0.1)), under.mul(0.92)).mul(skarv.mul(0.45).oneMinus()).mul(fram.mul(0.12).add(1)))
  // Torrt damm och kalkutfällning ovanpå kuporna
  c = V(mix(c, vec3(0.4, 0.29, 0.23), smoothstep(0.1, 0.9, strak.mul(0.6).add(stort.mul(0.4)).add(prick.mul(0.4))).mul(ranna.oneMinus()).mul(0.2)))
  // Ljus lav: enstaka fläckar på pannorna, nästan heltäckande på nocken
  const lav = smoothstep(d.z.mul(-1).add(0.8), d.z.mul(-0.75).add(1.05), prick.mul(0.3).add(litet.mul(0.42)).add(stort.mul(0.2)).add(strak.mul(0.12)).add(0.3))
  c = V(mix(c, vec3(0.33, 0.295, 0.255).mul(prick.mul(0.3).add(1)), lav.mul(0.8)))
  const mossa = smoothstep(0.5, 0.85, stort.mul(0.5).add(litet.mul(0.55)).add(prick.mul(0.2)).add(under.mul(0.3))).mul(ranna.mul(0.7).add(0.3))
  c = V(mix(c, vec3(0.05, 0.042, 0.026), mossa.mul(0.8)))
  const sno = pudrat(normalWorldGeometry.y as F, litet.add(prick.mul(0.5)) as F)
  m.colorNode = mix(c, color(SNOFARG), sno) as never
  m.roughnessNode = mix(float(0.78).add(lav.mul(0.15)).add(korn.sub(1).mul(0.1)), float(0.85), sno) as never
  m.normalNode = normalMap(bild('granular_concrete', 'nor', 1.3), vec2(0.9)) as never
  m.aoNode = ranna.mul(0.5).oneMinus().mul(under.mul(0.7).oneMinus()) as never
  m.shadowSide = DoubleSide
  return m
}

/** Plåt, plast och småsaker. data = råhet, metall, omgivningsljus, snö. */
function plat() {
  const m = new MeshStandardNodeMaterial({}), { farg, d } = attr(), p = positionLocal
  const n = b2(p.x.mul(6), p.y.mul(6), p.z.mul(6)), s = b2(p.x.mul(45), p.y.mul(45), p.z.mul(45))
  // Uppåtvänd plåt blir matt och dammig
  const upp = smoothstep(0.35, 0.85, normalLocal.y), damm = smoothstep(-0.5, 0.8, b2(p.x.mul(2.2), p.y.mul(2.2), p.z.mul(2.2)).add(n.mul(0.5)).add(s.mul(0.25))).mul(upp).mul(0.28) as F
  m.colorNode = mix(farg.rgb.mul(farg.rgb).mul(n.mul(0.1).add(s.mul(0.05)).add(1)), vec3(0.36, 0.3, 0.26), damm) as never
  m.roughnessNode = d.x.add(n.mul(0.08)).add(damm.mul(0.9)).clamp(0.05, 1) as never
  m.metalnessNode = d.y as never
  m.aoNode = d.z as never
  m.shadowSide = DoubleSide
  return medSno(m, { lutning: [0.45, 0.8], styrka: 0.95 })
}

function betong() {
  const m = new MeshStandardNodeMaterial({ roughness: 0.9 }), { farg, d } = attr(), p = positionLocal
  const korn = bild('granular_concrete', 'diff', 0.9, true).g.div(0.136), n = b2(p.x.mul(2.5), p.y.mul(5), p.z.mul(2.5))
  m.colorNode = farg.rgb.mul(farg.rgb).mul(korn.mul(0.6).add(0.4)).mul(n.mul(0.2).add(1)).mul(smoothstep(0, 0.12, p.y).mul(0.35).add(0.65)) as never
  m.normalNode = normalMap(bild('granular_concrete', 'nor', 0.9), vec2(1)) as never
  m.aoNode = d.z as never
  m.shadowSide = DoubleSide
  return medSno(m)
}

/** Lampglas. data.x = ljusstyrka. */
function glas() {
  const m = new MeshStandardNodeMaterial({ color: 0xf4efe2, roughness: 0.35 }), { d } = attr()
  m.emissiveNode = color(new Color(1, 0.8, 0.56)).mul(d.x.mul(7)).mul(uNatt) as never
  return m
}

/** Snötäcke. data.xyz = hur långt punkten lyfts när snön ligger som djupast, data.w = svacka (över 0) eller rygg (under 0). uv = meter längs takfoten och uppför taket. */
function sno() {
  const m = new MeshStandardNodeMaterial({ roughness: 0.88 }), { d } = attr(), u = uv()
  m.positionNode = positionLocal.add(d.xyz.mul(uSno)) as never
  const stor = bild('snow_02', 'nor', 2.3, false, vec2(u.y, u.x)), liten = bild('snow_02', 'nor', 0.55)
  // Pannraderna anas där snön är tunn
  const tunn = avtar(0.125, 0.05, d.xyz.length()).mul(0.3), rad = vec2(sin(u.x.mul(Math.PI * 2 / 0.15)).mul(0.35), sin(u.y.mul(Math.PI * 2 / 0.375))).mul(tunn)
  // Bildens medelvärde är 0,576. Drivorna sitter i geometrin, så bilden får bara ge kornighet
  const n = stor.xy.sub(0.576).mul(0.26).add(liten.xy.sub(0.576).mul(0.36)).clamp(-0.11, 0.11).add(rad.mul(0.5))
  m.normalNode = normalMap(vec3(n.add(0.5), 1) as never) as never
  const djup = d.w.mul(0.5).add(0.5).sub(liten.z.sub(0.978).mul(4)).clamp(0, 1)
  m.colorNode = mix(vec3(0.95, 0.95, 0.955), vec3(0.8, 0.84, 0.9), djup) as never
  m.aoNode = d.w.max(0).mul(0.4).oneMinus() as never
  m.shadowSide = DoubleSide
  return m
}

function is() {
  const m = new MeshStandardNodeMaterial({ color: 0xcfe2f2, roughness: 0.08, transparent: true, opacity: 0.62, depthWrite: false }), { d } = attr()
  m.positionNode = positionLocal.add(d.xyz.mul(uSno)) as never
  return m
}

/** Alla hus delar material, färgen sitter i geometrin. */
export function lanaMaterial(): HusMaterial {
  anvandare++
  return (delade ??= { tra: tra(), tak: tak(), plat: plat(), betong: betong(), glas: glas(), sno: sno(), is: is() })
}
export function lamnaMaterial() {
  if (--anvandare > 0 || !delade) return
  Object.values(delade).forEach((m) => m.dispose())
  delade = null
}
