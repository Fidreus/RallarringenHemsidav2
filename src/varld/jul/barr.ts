import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, Mesh, MeshStandardNodeMaterial, type Matrix4, type Node } from 'three/webgpu'
import {
  attribute, cameraPosition, color, cross, dFdx, dFdy, dot, faceDirection, float, fwidth, max, mix, modelWorldMatrixInverse, mx_noise_float, normalLocal, normalize, positionGeometry, positionLocal,
  select, smoothstep, sqrt, step, texture, transformNormalToView, varying, vec2, vec3, vec4
} from 'three/tsl'
import { SNOFARG, uNatt, uSno, uTid, uVind } from '../miljo'
import { textur } from '../texturer'
import { instanser, kortnat, sfarRunt, svarvad } from './bygge'
import { SKEN, type Ljusvolym } from './lampor'

type V3 = Node<'vec3'>

/** Ett barrkort. slag 0-2 = flikig kvist som ligger som ett blad, 3-4 = enkel kvist som vrids mot kameran kring sin egen axel. */
export interface Kort {
  p: [number, number, number]; d: [number, number, number]; n: [number, number, number]
  l: number; slag: number; boj: number
  /** Hur öppet kortet ligger (1 = längst ut i kronan), snömängd, ljushet 0,5-1,5 och riktning ut från stammen. */
  ljus: number; sno: number; ton: number; ut: [number, number]
}

// Rutorna i tillgangar/jul/barr_*.webp: u0, v0, bredd, höjd (v räknas nerifrån).
const RUTOR = [[0, 0.5, 0.5, 0.5], [0, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5], [0.5, 0.25, 0.5, 0.25], [0.5, 0, 0.5, 0.25]]

/** Snön på gräset är 10-18 cm djup när uSno = 1. */
export const SNO = 0.13
/** Snö i flingor: svagt blåaktig, lite mörkare i svackorna. */
const snofarg = (h: Node<'float'>) => color(new Color(SNOFARG)).mul(h.mul(0.3).add(0.74))

export function barrMaterial(volym: Ljusvolym | null) {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, alphaTest: 0.5, metalness: 0 })
  const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), C = attribute('iC', 'vec4'), D = attribute('iD', 'vec4'), g = positionGeometry
  const u = g.x, v = g.y, L = A.w, d = B.xyz, slag = C.w.floor(), rund = step(2.5, C.w)
  const kam = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz
  const sK = normalize(cross(d, normalize(kam.sub(A.xyz)))).negate() // enkla kvistar vänder bredsidan mot kameran
  const s = normalize(mix(cross(C.xyz, d), sK, rund)), n = normalize(cross(d, s))
  const W = L.mul(mix(float(0.5), float(0.25), rund)), av = v.abs().mul(2)
  const vaj = uTid.mul(1.3).add(A.x.mul(2.1)).add(A.z.mul(1.7)).sin().mul(uVind).mul(0.012).mul(u).mul(L)
  const p = A.xyz.add(d.mul(u.mul(L))).add(s.mul(v.mul(W))).sub(n.mul(av.mul(av).mul(W).mul(0.12).mul(float(1).sub(rund)))).sub(vec3(0, 1, 0).mul(B.w.mul(u).mul(u).mul(L))).add(vec3(vaj, vaj.mul(0.6), vaj))
  m.positionNode = p
  // Kortets riktningar i gruppens ram. Kanterna viker sig nedåt, så normalen vrids utåt.
  const vS = varying(s), vD = varying(normalize(d.sub(vec3(0, 1, 0).mul(B.w.mul(u).mul(2))))), vN = varying(normalize(n.add(s.mul(v.mul(0.5).mul(float(1).sub(rund)))))), vP = varying(p), vR = varying(rund)
  const vD4 = varying(D), vUt = varying(vec3(D.z, 0.35, D.w))
  const ruta = RUTOR.slice(1).reduce((a: Node<'vec4'>, r, k) => select(slag.greaterThan(k + 0.5), vec4(...(r as [number, number, number, number])), a) as never, vec4(...(RUTOR[0] as [number, number, number, number])) as never)
  const vuv = varying(ruta.xy.add(vec2(u, v.add(0.5)).mul(ruta.zw)))
  const fram = faceDirection, vv = varying(v.mul(2))

  const F = texture(textur('jul/barr_farg.webp', { farg: true }), vuv).bias(float(-1.2)), form = texture(textur('jul/barr_form.webp'), vuv).bias(float(-0.7))
  // Längre bort tunnar mipnivåerna ut barren: höj alfa så att granen inte glesnar på håll.
  const px = fwidth(vuv) as Node<'vec2'>, niva = max(px.x.mul(2048), px.y.mul(1024), float(1)).log2().sub(1).max(float(0))
  const alfa = F.a.mul(niva.mul(mix(float(0.34), float(0.12), vR)).add(1))

  const upp = vec3(0, 1, 0), nk = normalize(vN).mul(mix(fram, float(1), vR)), sS = normalize(vS), kv = vv.div(0.7).clamp(-0.98, 0.98)
  const nRund = sS.mul(kv).add(nk.mul(sqrt(float(1).sub(kv.mul(kv)))))
  const nBas = mix(nk, nRund, vR), barr = form.xy.mul(2).sub(1)
  const nBarr = normalize(nBas.add(normalize(vD).mul(barr.x.mul(0.75))).add(sS.mul(barr.y.mul(0.75))).add(vUt.mul(0.45)))
  // Snön: på kvistarnas ovansida. Tröskeln avgör hur mycket som täcks. På runda kvistar ligger den på den halva som vetter uppåt.
  const lage = dot(sS, upp), skiva = texture(textur('jul/barr_form.webp'), vuv.sub(vec2(0, lage.mul(0.045).mul(vR)))).b
  const hojd = mix(form.b, skiva, vR), brus = mx_noise_float(vP.mul(5.5)).mul(0.16)
  const mot = smoothstep(0.05, 0.75, nBas.y.add(brus)), troskel = float(1.02).sub(mot.mul(vD4.y).mul(uSno).mul(mix(float(0.66), float(0.55), vR)))
  const sno = smoothstep(troskel, troskel.add(0.07), hojd)
  const luta = vec2(dFdx(hojd), dFdy(hojd)), nSno = normalize(nBas.add(upp.mul(0.5)).add(vec3(brus.mul(1.2), 0, brus.mul(-1.2))).add(vUt.mul(0.3)))

  const ljus = vD4.x, farg = F.rgb.mul(varying(C.w.fract().add(0.5))).mul(ljus.mul(0.65).add(0.35)), snoig = snofarg(hojd.sub(troskel).mul(2.2).clamp(0, 1)).mul(float(1).sub(luta.length().mul(0.4).clamp(0, 0.25))).mul(ljus.mul(0.3).add(0.7))
  const bas = mix(farg, snoig, sno), N = normalize(mix(nBarr, nSno, sno))
  m.colorNode = vec4(bas, max(alfa, sno))
  m.normalNode = transformNormalToView(N)
  m.roughnessNode = mix(float(0.62), float(0.9), sno)
  m.aoNode = ljus
  if (volym) m.emissiveNode = bas.mul(volym.sken(vP as V3, N as V3)).mul(mix(float(1.5), float(1), sno))
  return m
}

/** Barrkorten i två nät: flikarna böjda i två led, de enkla kvistarna bara på längden. led = flikarnas delar på längden. */
export const kortMeshar = (kort: Kort[], mat: MeshStandardNodeMaterial, led = 3) =>
  ([[kort.filter((k) => k.slag < 3), led, 2], [kort.filter((k) => k.slag >= 3), 2, 1]] as const).filter(([k]) => k.length).map(([k, nu, nv]) => kortMesh(k, mat, nu, nv))

function kortMesh(kort: Kort[], mat: MeshStandardNodeMaterial, nu: number, nv: number) {
  const rader = kort.map((k) => [...k.p, k.l, ...k.d, k.boj, ...k.n, k.slag + Math.min(0.99, Math.max(0, k.ton - 0.5)), k.ljus, k.sno, ...k.ut])
  const m = new Mesh(instanser(kortnat(nu, nv), ['iA', 'iB', 'iC', 'iD'], rader, sfarRunt(rader, 0.7)), mat)
  m.receiveShadow = true
  return m
}

/** En snökudde: platt undertill, rund ovanpå. Radie 1 i X och Z, höjd 1. */
function kuddform(grov: boolean) {
  const l = svarvad(grov ? [[1, -0.2], [0.8, 0.62], [0, 1]] : [[0.95, -0.2], [0.96, 0.3], [0.6, 0.84], [0, 1]], grov ? 6 : 7)
  const g = new BufferGeometry()
  g.setIndex(l.index); for (const k of ['position', 'normal']) g.setAttribute(k, l.attributes[k])
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(l.attributes.position.count * 2), 2))
  return g
}

/** Material för lös snö (kuddar på grenar, stolpar och figurer), knottrigt på nära håll. */
export function snoMaterial(volym: Ljusvolym | null, ojamn: number, rullad = false) {
  const m = new MeshStandardNodeMaterial({ roughness: 0.9 }), kvar = float(1).sub(uSno)
  const q = mx_noise_float(positionLocal.mul(0.55 / ojamn)).mul(0.75).add(mx_noise_float(positionLocal.mul(1.5 / ojamn)).mul(0.3))
  const yta = positionLocal.add(normalLocal.mul(q.mul(ojamn)))
  // Kuddarna krymper mot sin mitt när snön smälter, de rullade kloten sjunker med snön de står på
  if (rullad) m.positionNode = yta.sub(vec3(0, kvar.mul(SNO), 0))
  else m.positionNode = mix(attribute('mitt', 'vec3'), yta, uSno)
  const vP = varying(positionLocal), vN = normalize(varying(normalLocal)), korn = mx_noise_float(vP.mul(46)).mul(0.5).add(mx_noise_float(vP.mul(130)).mul(0.35)), q2 = mx_noise_float(vP.mul(14))
  // Rullade klot: handtryckta gropar och bitar som släppt
  const grop = rullad ? smoothstep(0.1, 0.42, mx_noise_float(vP.mul(vec3(9, 15, 9)).add(3.7))).mul(0.8).add(q2.mul(0.7)) : q2.mul(0.8)
  const N = normalize(vN.add(vec3(korn, grop, korn.negate()).mul(rullad ? 0.24 : 0.16)))
  m.colorNode = snofarg(q2.mul(0.4).add(korn.mul(0.25)).add(vN.y.mul(0.5)).add(0.35).sub(rullad ? grop.mul(0.16) : 0).clamp(0, 1))
  m.normalNode = transformNormalToView(N)
  if (volym) m.emissiveNode = (m.colorNode as V3).mul(volym.sken(vP as V3, N as V3))
  else if (rullad) m.emissiveNode = (m.colorNode as V3).mul(vec3(...SKEN)).mul(attribute('sken', 'float')).mul(uNatt)
  return m
}

export function kuddMesh(matriser: Matrix4[], mat: MeshStandardNodeMaterial, grov = false) {
  const g = kuddform(grov), m = new InstancedMesh(g, mat, matriser.length), mitt = new Float32Array(matriser.length * 3)
  matriser.forEach((x, k) => { m.setMatrixAt(k, x); mitt.set([x.elements[12], x.elements[13], x.elements[14]], k * 3) })
  g.setAttribute('mitt', new InstancedBufferAttribute(mitt, 3))
  m.computeBoundingSphere(); m.receiveShadow = true
  return m
}
