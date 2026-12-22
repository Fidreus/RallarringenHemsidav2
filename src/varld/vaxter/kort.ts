/**
 * Bladkort: allt lövverk byggs av instansierade kort med alfatest ur en gemensam atlas (verktyg/vaxter/blad.py).
 * Varje kort har en ram (växtriktning, bladsida), en utåtböjd normal och en egen cell för sommar och vinter.
 */
import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardNodeMaterial, PhysicalLightingModel, Sphere, Vector3
} from 'three/webgpu'
import {
  attribute, cameraViewMatrix, color, dFdx, dFdy, float, interleavedGradientNoise, log2, max as max0, mix as mix0, modelWorldMatrix, mx_noise_float, normalView, normalize, positionGeometry, screenCoordinate, sin, smoothstep, step, texture, uv, varying, vec2, vec3, vec4
} from 'three/tsl'
import { SNOFARG, uSno, uTid, uVind } from '../miljo'
import { slump } from '../slump'
import { textur } from '../texturer'
import ATLAS from './atlas.json'

// TSL-typerna blir ohanterliga i långa uttryck. Noderna kontrolleras i stället när materialet byggs.
export type N = any
const mix = mix0 as (...a: N[]) => N, max = max0 as (...a: N[]) => N
export type Cell = keyof typeof ATLAS
export type V3 = [number, number, number]
const BREDD = 2048, HOJD = 2560
const SKARPA = -1.7

/** 0 = sommar, 1 = vinter. Lövfällningen följer snön. */
export const uVinter: N = step(0.5, uSno as N)

/** Vanlig PBR plus ljus som sipprar genom blad som lyses bakifrån. */
export class Genomlyst extends PhysicalLightingModel {
  constructor(private farg: N) { super() }
  direct(d: any, b: any) {
    super.direct(d, b)
    const bak = (normalView as N).dot(d.lightDirection).mul(-0.62).add(0.38).clamp()
    d.reflectedLight.directDiffuse.addAssign(d.lightColor.mul(bak).mul(this.farg))
  }
}

/** Mipnivå för en atlaskoordinat, 0 och uppåt. */
export const mipniva = (koord: N, matt: N): N => {
  const p = koord.mul(matt), dx: N = dFdx(p), dy: N = dFdy(p)
  return max(0, (log2(max(dx.dot(dx), dy.dot(dy)).max(1e-6) as never) as N).mul(0.5))
}
/** Gräns för alfatestet. Tunna kvistar får lägre gräns på håll, lätt rastrerad, så att kronan blir genomskinlig i stället för klumpig. `gles` 0..1. */
export const alfagrans = (mip: N, gles: N, bas = 0.2, brett = 0.22): N => mix(0.5, (interleavedGradientNoise(screenCoordinate.xy as never) as N).mul(brett).add(bas), smoothstep(0.5, 2, mip).mul(gles))
const vrid = (q: N, v: N): N => v.add(q.xyz.cross(q.xyz.cross(v).add(v.mul(q.w))).mul(2))
/** Vindens utslag i meter för en punkt. `mjuk` = hur lätt den rör sig. */
export const vind = (p: N, mjuk: N): N => {
  const t = (uTid as N), v = (uVind as N), by = sin(p.x.mul(0.21).add(p.z.mul(0.17)).add(t.mul(0.55))).mul(0.5).add(0.6)
  const a = sin(p.x.mul(1.7).add(p.y.mul(1.1)).add(t.mul(1.9))), b = sin(p.z.mul(2.3).add(p.y.mul(1.9)).add(t.mul(2.7))), c = sin(p.x.mul(9).add(p.z.mul(11)).add(t.mul(7.3)))
  return vec3(a.mul(0.7).add(c.mul(0.25)), b.mul(0.25), b.mul(0.6).add(c.mul(0.22))).mul(mjuk).mul(v).mul(by)
}

interface BladVal { ro?: number; genom?: number; sno?: [number, number]; vinterton?: V3 }
export function bladMaterial({ ro = 0.55, genom = 0.5, sno = [0.25, 0.8], vinterton = [0.62, 0.66, 0.6] }: BladVal = {}) {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, alphaTest: 0.5, metalness: 0 })
  const A = (n: string, t: string): N => attribute(n, t as 'vec4')
  const iP = A('iP', 'vec3'), iS = A('iS', 'vec4'), iQ = A('iQ', 'vec4'), iN = A('iN', 'vec4'), iC = A('iC', 'vec4'), iV = A('iV', 'vec4'), iF = A('iF', 'vec4')
  const cell = mix(iC, iV, uVinter), matt = mix(iS.xy, iS.zw, uVinter), q = normalize(iQ)
  const pg = positionGeometry as N, lokal = vec3(pg.x.mul(matt.x), pg.y.mul(matt.y), pg.z.mul(matt.y))
  const pos = iP.add(vrid(q, lokal))
  m.positionNode = pos.add(vind(pos, iF.w.mul(positionGeometry.y.mul(0.8).add(0.2)).mul(0.12)))
  const varld = (v: N) => varying((modelWorldMatrix as N).mul(vec4(v, 0)).xyz) as N
  const n0 = A('normal', 'vec3')
  // Bladytans egen lutning (veck, välvning) läggs på den utåtböjda normalen.
  const T = varld(vrid(q, vec3(1, 0, 0))), B = varld(vrid(q, vec3(0, 1, 0))), Nb = varld(iN.xyz.add(vrid(q, vec3(n0.xy, 0)).mul(0.8)))
  const kUv = varying(cell.xy.add((uv() as N).mul(cell.zw))) as N, ao = varying(iN.w) as N, ton = varying(iF.xyz) as N
  const kal = varying(step(0.001, iC.x.sub(iV.x).abs().add(iC.y.sub(iV.y).abs())).mul(uVinter)) as N
  // Kala kvistar läses en bit skarpare än normalt, så att de syns som streck och inte som dis
  const farg = (texture(textur('vaxter/blad.webp', { farg: true }), kUv) as N).bias(kal.mul(SKARPA)) as N, nor = texture(textur('vaxter/blad_nor.webp'), kUv) as N
  const nx = nor.x.mul(2).sub(1), ny = nor.y.mul(2).sub(1)
  const nW = normalize(normalize(Nb).add(normalize(T).mul(nx.mul(0.75))).add(normalize(B).mul(ny.mul(0.75))))
  m.normalNode = (cameraViewMatrix as N).mul(vec4(nW, 0)).xyz.normalize()
  const flack = varying(mx_noise_float((modelWorldMatrix as N).mul(vec4(iP, 1)).xyz.mul(2.1) as N)) as N
  const djup = nor.z.mul(nor.z).mul(0.6).add(0.4).mul(ao.mul(0.75).add(0.25))
  const s = smoothstep(sno[0], sno[1], nW.y.add(flack.mul(0.35)).add(ao.sub(0.75).mul(0.8)).add(nor.z.sub(0.8).mul(0.5)).sub(kal.mul(0.12))).mul(uSno as N).mul(kal.mul(0.3).oneMinus())
  const blad = farg.rgb.mul(ton).mul(2).mul(djup).mul(mix(vec3(1), vec3(...vinterton), uSno as N))
  const rgb = mix(blad, color(SNOFARG).mul(ao.mul(0.4).add(0.6)), s)
  const mip = mipniva(kUv, vec2(BREDD, HOJD))
  m.colorNode = vec4(rgb, farg.a.mul(mip.mul(kal.oneMinus().mul(0.08)).add(1)))
  m.alphaTestNode = alfagrans(mip.add(SKARPA), kal)
  m.aoNode = ao.mul(nor.z)
  m.roughnessNode = mix(float(ro).add(nor.z.oneMinus().mul(0.3)), float(0.9), s)
  const g = blad.mul(vec3(1.15, 1.25, 0.45)).mul(genom / Math.PI).mul(ao).mul(s.oneMinus())
  m.setupLightingModel = () => new Genomlyst(g)
  return m
}

// --- Grundformer: x tvärs, y = växtriktning 0..1, z = bladsidan ---
function form(p: number[], u: number[], n: number[], i: number[]) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('uv', new Float32BufferAttribute(u, 2)); g.setAttribute('normal', new Float32BufferAttribute(n, 3)); g.setIndex(i)
  return g
}
/** Plant kort, 2 trianglar. */
export const PLAN = form([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2, 0, 2, 3])
/** Kort vikt som en öppen bok och lite nedböjt, 4 trianglar. */
export const VIKT = form(
  [-0.5, 0, -0.16, 0, 0, 0.05, 0.5, 0, -0.16, -0.5, 1, -0.24, 0, 1, -0.04, 0.5, 1, -0.24], [0, 0, 0.5, 0, 1, 0, 0, 1, 0.5, 1, 1, 1],
  [-0.4, 0.1, 1, 0, 0.1, 1, 0.4, 0.1, 1, -0.4, 0.1, 1, 0, 0.1, 1, 0.4, 0.1, 1], [0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4])
/** Ett enskilt blad längs y, atlascellen ligger längs x. Vikt längs mittnerven, 4 trianglar. */
export const BLAD = form(
  [-0.25, 0, 0.055, 0, 0, 0, 0.25, 0, 0.055, -0.25, 1, -0.07, 0, 1, -0.13, 0.25, 1, -0.07], [0, 1, 0, 0.5, 0, 0, 1, 1, 1, 0.5, 1, 0],
  [0.4, 0.1, 1, 0, 0.1, 1, -0.4, 0.1, 1, 0.4, 0.3, 1, 0, 0.3, 1, -0.4, 0.3, 1], [0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4])
/** Långt blad i båge (ormbunke, funkia): 5 leder, 10 eller 20 trianglar. */
export const BAGE = (vik: number, fall: number) => {
  const p: number[] = [], u: number[] = [], n: number[] = [], i: number[] = [], m = 5
  for (let r = 0; r <= m; r++) { const t = r / m, a = t * fall; for (let k = -1; k <= 1; k++) { p.push(k * 0.5, Math.sin(a) / fall, (Math.cos(a) - 1) / fall + Math.abs(k) * vik * Math.sin(Math.PI * Math.min(1, t + 0.12))); u.push(k * 0.5 + 0.5, t); n.push(-k * vik * 2, Math.sin(a), Math.cos(a)) } }
  for (let r = 0; r < m; r++) for (let k = 0; k < 2; k++) { const a = r * 3 + k; i.push(a, a + 1, a + 4, a, a + 4, a + 3) }
  return form(p, u, n, i)
}

export const norm = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
export const kors = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

export interface Kort {
  /** Kvistens fäste, växtriktning och åt vilket håll bladsidan vetter. */
  p: V3; y: V3; z: V3
  /** Höjd i meter. Bredden följer cellen. */
  s: number
  /** Utåtböjd normal och hur exponerat bladet är (0 = långt in, 1 = ytterst). */
  n: V3; ao: number
  cell: Cell
  /** Vintercell. null = kortet försvinner när det blir vinter. Utelämnad = samma som sommaren. */
  vinter?: Cell | null
  vinterS?: number
  farg?: V3
  vind?: number
}

/** Samlar kort och gör en enda instansierad mesh av dem. */
export class Kortsats {
  antal = 0
  private f = { iP: [] as number[], iS: [] as number[], iQ: [] as number[], iN: [] as number[], iC: [] as number[], iV: [] as number[], iF: [] as number[] }
  constructor(private bas: BufferGeometry, private material: MeshStandardNodeMaterial, private enkelt = false) {}
  lagg(k: Kort) {
    const { f } = this, y = norm(k.y), x = norm(kors(y, k.z)), z = kors(x, y), c = ATLAS[k.cell], v = k.vinter === undefined ? c : k.vinter && ATLAS[k.vinter], sv = k.vinterS ?? k.s, F = k.farg ?? [1, 1, 1], n = norm(k.n)
    // Rotationsmatris (kolumner x, y, z) -> kvaternion
    const t = x[0] + y[1] + z[2]
    let q: number[]
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4] }
    else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s] }
    else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s] }
    else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s] }
    f.iP.push(...k.p); f.iQ.push(...q); f.iN.push(...n, Math.min(1, Math.max(0, k.ao)))
    f.iS.push(this.enkelt ? k.s : (k.s * c.m) / c.mh, k.s, v ? (this.enkelt ? sv : (sv * v.m) / v.mh) : 0, v ? sv : 0)
    f.iC.push(c.x, 1 - c.y - c.h, c.b, c.h)
    // Torra strån är lika tunna som kala kvistar. En hårsmån förskjuten cell gör att materialet behandlar dem så.
    if (v) f.iV.push(v.x + (k.vinter === 'stra' ? 0.002 : 0), 1 - v.y - v.h, v.b, v.h)
    else f.iV.push(0, 0, 0, 0)
    f.iF.push(Math.min(1, F[0] * 0.5), Math.min(1, F[1] * 0.5), Math.min(1, F[2] * 0.5), k.vind ?? 0.3)
    this.antal++
  }
  /** Slumpad ordning, så att en del av korten kan hoppas över utan att det blir hål. */
  private blanda() {
    const r = slump(this.antal), rad = Array.from({ length: this.antal }, (_, i) => i)
    for (let i = rad.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rad[i], rad[j]] = [rad[j], rad[i]] }
    for (const k of Object.keys(this.f) as (keyof typeof this.f)[]) { const l = this.f[k], m = l.length / this.antal, ut = new Array<number>(l.length); rad.forEach((v, i) => { for (let c = 0; c < m; c++) ut[i * m + c] = l[v * m + c] }); this.f[k] = ut }
  }
  /** `skuggdel` = andel av korten som ritas i skuggkartan. */
  bygg(skugga = true, skuggdel = 0.45): Mesh {
    this.blanda()
    const g = new InstancedBufferGeometry(), { f } = this
    g.setIndex(this.bas.index); for (const a of ['position', 'uv', 'normal']) g.setAttribute(a, this.bas.getAttribute(a))
    const q = (l: number[], m: number, T: typeof Int8Array | typeof Int16Array | typeof Uint8Array | typeof Uint16Array) => { const a = new T(l.length); for (let i = 0; i < l.length; i++) a[i] = Math.round(l[i] * m); return a }
    g.setAttribute('iP', new InstancedBufferAttribute(new Float32Array(f.iP), 3)); g.setAttribute('iS', new InstancedBufferAttribute(new Float32Array(f.iS), 4))
    g.setAttribute('iQ', new InstancedBufferAttribute(q(f.iQ, 32767, Int16Array), 4, true)); g.setAttribute('iN', new InstancedBufferAttribute(q(f.iN, 127, Int8Array), 4, true))
    g.setAttribute('iC', new InstancedBufferAttribute(q(f.iC, 65535, Uint16Array), 4, true)); g.setAttribute('iV', new InstancedBufferAttribute(q(f.iV, 65535, Uint16Array), 4, true)); g.setAttribute('iF', new InstancedBufferAttribute(q(f.iF, 255, Uint8Array), 4, true))
    g.instanceCount = this.antal
    const lo = new Vector3(Infinity, Infinity, Infinity), hi = lo.clone().negate(), p = new Vector3()
    let s = 0
    for (let i = 0; i < this.antal; i++) { p.fromArray(f.iP, i * 3); lo.min(p); hi.max(p); s = Math.max(s, f.iS[i * 4 + 1], f.iS[i * 4 + 3]) }
    g.boundingSphere = new Sphere(lo.clone().add(hi).multiplyScalar(0.5), lo.distanceTo(hi) / 2 + s)
    const o = new Mesh(g, this.material), alla = this.antal
    o.onBeforeShadow = () => { g.instanceCount = Math.ceil(alla * skuggdel) }
    o.onAfterShadow = () => { g.instanceCount = alla }
    o.castShadow = skugga; o.receiveShadow = true
    this.f = null as never
    return o
  }
}
