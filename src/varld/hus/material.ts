// Husets material. Färgen ligger som hörnattribut, så att trä, plåt och pannor blir var sitt ritanrop.
import { Color, DoubleSide, MeshStandardNodeMaterial, type Node } from 'three/webgpu'
import { attribute, color, cos, float, max, mix, mx_noise_float, normalLocal, normalMap, positionLocal, positionWorld, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl'
import { medSno, uNatt, uSno } from '../miljo'
import { textur } from '../texturer'

type F = Node<'float'>
const V = <T extends string = 'vec3'>(n: unknown) => n as Node<T>
const attr = () => ({ farg: attribute('farg', 'vec4') as Node<'vec4'>, d: attribute('data', 'vec4') as Node<'vec4'> })
const bild = (namn: string, fil: string, meter: number, farg = false, uvn: unknown = uv()) =>
  texture(textur(`texturer/${namn}/${fil}.jpg`, { farg }), (uvn as Node<'vec2'>).div(meter)) as Node<'vec4'>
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
  const smuts = smoothstep(0.5, 0.05, hojd.add(b2(p.x.mul(5), p.y.mul(2), p.z.mul(5)).mul(0.18))).mul(0.3)
  const grund = farg.rgb.mul(farg.rgb).mul(mix(float(1), korn, 0.1)).mul(strim.add(flack).add(1))
  // Hörnet mellan bräda och läkt: mindre ljus och lite damm
  const horn = smoothstep(0.215, 0.15, float(0.5).sub(d.w.sub(0.5).abs())) as F
  m.colorNode = mix(grund, grund.mul(vec3(0.62, 0.6, 0.5)), smuts).mul(horn.mul(0.2).oneMinus()) as never
  m.roughnessNode = float(0.56).add(korn.mul(0.06)).add(smuts.mul(0.4)) as never
  m.normalNode = normalMap(bild('fine_grained_wood', 'nor', 0.6), vec2(1)) as never
  m.aoNode = d.z.mul(mix(float(0.45), float(1), smoothstep(0, 0.32, topp))).mul(horn.mul(0.5).oneMinus()) as never
  m.shadowSide = DoubleSide
  return m
}

/** Betongpannor. data = läge i sidled, läge längs pannan (0 = framkant), patina, slump. */
function tak() {
  const m = new MeshStandardNodeMaterial({ roughness: 0.82 }), { farg, d } = attr(), p = positionLocal
  const korn = bild('granular_concrete', 'diff', 1.3, true).g.div(0.136)
  const ranna = cos(d.x.mul(Math.PI * 4)).mul(0.5).add(0.5).pow(3) as F
  const stort = b2(p.x.mul(0.55), p.y.mul(0.55), p.z.mul(0.55)), litet = b2(p.x.mul(6), p.y.mul(6), p.z.mul(6)), prick = b2(p.x.mul(55), p.y.mul(55), p.z.mul(55))
  // Rinnstråk: smala i sidled, långa längs taket
  const strak = b2(uv().x.mul(26), uv().y.mul(1.1), d.w.mul(9))
  const under = smoothstep(0.8, 0.97, d.y), fram = smoothstep(0.05, 0, d.y), skarv = max(smoothstep(0.022, 0, d.x), smoothstep(0.978, 1, d.x))
  let c = V(farg.rgb.mul(farg.rgb).mul(korn.mul(0.3).add(0.7)).mul(stort.mul(0.16).add(litet.mul(0.09)).add(strak.mul(0.13)).add(1)))
  // Damm och påväxt samlas i rännorna och under skarven, framkanten slits ljusare.
  c = V(mix(c, c.mul(vec3(0.5, 0.48, 0.47)), ranna.mul(0.68).add(litet.mul(0.2)).clamp(0, 1)))
  c = V(c.mul(under.mul(0.74).oneMinus()).mul(skarv.mul(0.45).oneMinus()).mul(fram.mul(0.14).add(1)))
  // Torrt damm och kalkutfällning ovanpå kuporna
  c = V(mix(c, vec3(0.5, 0.36, 0.3), smoothstep(0.1, 0.9, strak.mul(0.6).add(stort.mul(0.5)).add(prick.mul(0.35))).mul(ranna.oneMinus()).mul(0.3)))
  // Ljus lav: enstaka fläckar på pannorna, nästan heltäckande på nocken
  const lav = smoothstep(d.z.mul(-1).add(0.8), d.z.mul(-0.75).add(1.05), prick.mul(0.3).add(litet.mul(0.42)).add(stort.mul(0.2)).add(strak.mul(0.12)).add(0.3))
  c = V(mix(c, vec3(0.4, 0.355, 0.3).mul(prick.mul(0.3).add(1)), lav.mul(0.8)))
  const mossa = smoothstep(0.62, 0.95, stort.mul(0.55).add(litet.mul(0.5)).add(prick.mul(0.15)).add(under.mul(0.22))).mul(ranna.mul(0.8).add(0.2))
  c = V(mix(c, vec3(0.06, 0.05, 0.03), mossa.mul(0.7)))
  m.colorNode = c as never
  m.roughnessNode = float(0.78).add(lav.mul(0.15)).add(korn.sub(1).mul(0.1)) as never
  m.normalNode = normalMap(bild('granular_concrete', 'nor', 1.3), vec2(0.9)) as never
  m.aoNode = ranna.mul(0.5).oneMinus().mul(under.mul(0.7).oneMinus()) as never
  m.shadowSide = DoubleSide
  return medSno(m, { lutning: [0.62, 1.02], brus: 0.35, styrka: 0.8 })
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
  m.emissiveNode = color(new Color(1, 0.72, 0.42)).mul(d.x.mul(12)).mul(uNatt) as never
  return m
}

/** Snötäcke. data.xyz = hur långt punkten lyfts när snön ligger som djupast. */
function sno() {
  const m = new MeshStandardNodeMaterial({ roughness: 0.88 }), { d } = attr(), p = positionWorld
  const n = b2(p.x.mul(0.9), p.y.mul(0.9), p.z.mul(0.9)), s = b2(p.x.mul(60), p.y.mul(60), p.z.mul(60))
  m.positionNode = positionLocal.add(d.xyz.mul(uSno)) as never
  m.colorNode = mix(vec3(0.8, 0.85, 0.93), vec3(0.9, 0.925, 0.96), n.mul(0.5).add(0.5)).mul(s.mul(0.04).add(1)) as never
  // Två skalor, så att texturen inte upprepar sig synligt
  const u = uv(), stor = bild('snow_02', 'nor', 2.3, false, vec2(u.y, u.x)), liten = bild('snow_02', 'nor', 0.55)
  m.normalNode = normalMap(mix(stor, liten, 0.42), vec2(0.65)) as never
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
