// Det som rör sig i luften: snöfall, rök och lågor.
import { AdditiveBlending, CustomBlending, Mesh, MeshBasicNodeMaterial, OneFactor, Sphere, Vector3, type Node, type NodeBuilder } from 'three/webgpu'
import {
  attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, dot, float, Fn, fract, length, max, mix, modelWorldMatrix, mrt, modelWorldMatrixInverse, mx_noise_float, normalize, positionGeometry, screenSize,
  smoothstep, step, varying, vec2, vec3, vec4
} from 'three/tsl'
import { MATT } from '../hus/matt'
import { uNatt, uTid, uVind } from '../miljo'
import type { Kvalitet } from '../typer'
import { instanser, kortnat, sfarRunt } from './bygge'
import type { Laga } from './figurer'
import { fladder, SKEN } from './lampor'

const TAN = Math.tan((MATT.lutning * Math.PI) / 180), TANG = Math.tan((MATT.garage.lutning * Math.PI) / 180)
type F = Node<'float'>

/** 1 om punkten (husramen) är under nr 66:s tak, annars 0. */
function undertak(p: Node<'vec3'>): F {
  const inne = (v: F, a: number, b: number) => step(a, v).mul(step(v, float(b))), f = MATT.frontespis, D = MATT.djup / 2
  const stora = inne(p.x, -MATT.gavelUtsprang, MATT.bredd + MATT.gavelUtsprang).mul(step(p.y, float(MATT.nock).sub(p.z.add(D).abs().mul(TAN)))).mul(step(p.z.add(D).abs(), float(D + MATT.takfotUtsprang)))
  const fram = inne(p.z, f.nockMoterTak, MATT.utbygg.djup + f.utsprang + 0.05).mul(step(p.y, float(f.nock).sub(p.x.sub(f.bredd / 2).abs().mul(TAN * 1.0)))).mul(step(p.x.sub(f.bredd / 2).abs(), float(f.bredd / 2 + MATT.takfotUtsprang)))
  const g = MATT.garage, gar = inne(p.x, -g.bredd - 0.3, 0).mul(inne(p.z, -g.langd, 0.4)).mul(step(p.y, float(g.nock).sub(p.z.sub(g.nockZ).abs().mul(TANG))))
  const s64 = float(28).sub(p.x), granne = inne(s64, -MATT.gavelUtsprang, MATT.bredd + MATT.gavelUtsprang).mul(step(p.y, float(MATT.nock).sub(p.z.add(D).abs().mul(TAN)))).mul(step(p.z.add(D).abs(), float(D + MATT.takfotUtsprang)))
  return stora.max(fram).max(gar).max(granne) as F
}

/**
 * Snöfall. Flingorna bor i lådor som följer kameran och upprepas i kanterna, så att det alltid snöar runt om
 * utan att det märks att de flyttar med. ljus = varma ljuspunkter [x, y, z, styrka] i husramen.
 */
export function snofall(kval: Kvalitet, rnd: () => number, ljus: [number, number, number, number][]) {
  const n = { lag: 1400, mellan: 3400, hog: 5600 }[kval], rader: number[][] = []
  for (let k = 0; k < n; k++) {
    const lager = k / n, B = lager < 0.18 ? 7 : lager < 0.5 ? 16 : 38 // tätt nära kameran, glesare längre bort
    const stor = rnd() ** 2.2
    rader.push([rnd(), rnd(), rnd(), B, (0.0046 + stor * 0.011) * (B > 30 ? 1.5 : B > 10 ? 1.15 : 1), 0.55 + rnd() * 0.5 + stor * 0.25, rnd() * 6.28, rnd()])
  }
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false })
  const A = attribute('iA', 'vec4'), C = attribute('iB', 'vec4'), g = positionGeometry, B = A.w, fas = C.z
  const kam = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz
  // Fallet: egen fart, långsamma svep och små virvlar. Vinden drar allihop åt samma håll.
  const t = uTid, vind = vec3(float(0.55), 0, float(0.22)).mul(uVind.mul(1.6))
  const virvel = vec3(t.mul(0.9).add(fas).sin().mul(0.16).add(t.mul(0.23).add(A.y.mul(9)).sin().mul(0.5)), t.mul(1.3).add(fas.mul(3)).sin().mul(0.05), t.mul(0.75).add(fas.mul(1.7)).cos().mul(0.16).add(t.mul(0.19).add(A.x.mul(7)).cos().mul(0.4)))
  const fri = A.xyz.mul(B).add(vind.mul(t)).sub(vec3(0, t.mul(C.y), 0)).add(virvel)
  const p = fract(fri.sub(kam).div(B).add(0.5)).sub(0.5).mul(B).add(kam)
  const w = modelWorldMatrix.mul(vec4(p, 1)), vy = cameraViewMatrix.mul(w), dist = length(vy.xyz)
  const px = dist.mul(2).div(cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y))
  const kant = smoothstep(0.5, 0.36, p.sub(kam).div(B).abs().x.max(p.sub(kam).div(B).abs().z)), nara = smoothstep(0.6, 1.9, dist)
  const synlig = kant.mul(nara).mul(step(-0.02, p.y)).mul(float(1).sub(undertak(p as Node<'vec3'>)))
  const R0 = C.x, R = max(R0, px.mul(0.62)), tunn = R0.div(R)
  const vri = t.mul(C.w.sub(0.5).mul(2.4)).add(fas), c = vri.cos(), s = vri.sin(), qx = g.x.sub(0.5).mul(2), qy = g.y.mul(2), platt = C.w.mul(0.35).add(0.65)
  const hx = qx.mul(c).sub(qy.mul(s).mul(platt)), hy = qx.mul(s).add(qy.mul(c).mul(platt))
  const plats = (extra: F) => cameraProjectionMatrix.mul(vec4(vy.xyz.add(vec3(hx, hy, 0).mul(R.add(extra)).mul(step(0.001, synlig))), 1))
  m.vertexNode = plats(float(0) as unknown as F)
  // Ljuset räknas per flinga: himlens blå skymning och varmt sken nära lamporna.
  let varm: F = float(0) as unknown as F
  for (const [x, y, z, e] of ljus) { const d = p.sub(vec3(x, y, z)); varm = varm.add(float(e).div(dot(d, d).add(0.35))) as F }
  const q = varying(vec2(qx, qy)), r = length(q), form = smoothstep(1, 0.15, r.add(mx_noise_float(vec3(q.mul(1.6), varying(fas.mul(7)))).mul(0.32)))
  const farg = varying(vec3(0.3, 0.36, 0.47).add(vec3(...SKEN).mul(varm.min(float(1.6)))))
  m.colorNode = farg
  const tat = form.mul(varying(synlig.mul(tunn.mul(tunn)).mul(0.9)))
  m.opacityNode = tat.mul(uNatt)
  const mesh = new Mesh(instanser(kortnat(1, 1), ['iA', 'iB'], rader, new Sphere(new Vector3(), 1e4)), m)
  mesh.frustumCulled = false; mesh.renderOrder = 8
  if (kval !== 'hog') return [mesh]
  // Tidsfiltret (TRAA) i bildkedjan suddar bort små genomskinliga saker som rör sig. I förpasset, det enda som skriver
  // rörelse, markeras därför flingornas bildpunkter med en orimlig rörelse: då slängs historiken just där. I färgpasset ritas inget.
  const spar = new MeshBasicNodeMaterial({ depthWrite: false, alphaTest: 0.5, fog: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor })
  spar.vertexNode = plats(px.mul(0.7) as unknown as F)
  spar.opacityNode = Fn((b: NodeBuilder) => (b.renderer as unknown as { getMRT(): { has(n: string): boolean } | null }).getMRT()?.has('velocity') ? step(0.1, tat) : float(0))() as never // bara där flingan syns
  spar.mrtNode = mrt({ output: vec4(0), velocity: vec2(9, 9) }) // adderas: normalen under ska vara orörd, annars blir skuggningen svart där
  const markor = new Mesh(mesh.geometry, spar)
  markor.frustumCulled = false; markor.renderOrder = 100
  return [mesh, markor]
}

/** Rök ur skorstenen: mjuka moln som stiger, dras med vinden och löses upp. */
export function rok(p: Vector3, kval: Kvalitet, rnd: () => number) {
  const n = kval === 'lag' ? 22 : 46, rader = Array.from({ length: n }, (_, k) => [p.x, p.y, p.z, (k + rnd() * 0.6) / n, rnd() * 6.28, rnd(), rnd(), 0])
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), g = positionGeometry
  const l = fract(uTid.div(26).add(A.w)), h = l.mul(11.5).mul(float(1.3).sub(l.mul(0.4))), driv = l.pow(1.6).mul(uVind.mul(11).add(0.6))
  const vag = uTid.mul(0.35).sub(l.mul(5)).sin().mul(l).mul(0.35)
  const q = A.xyz.add(vec3(driv.add(vag).add(B.y.sub(0.5).mul(l).mul(0.9)), h, driv.mul(0.35).add(B.z.sub(0.5).mul(l).mul(0.9))))
  const w = modelWorldMatrix.mul(vec4(q, 1)), vy = cameraViewMatrix.mul(w), R = l.pow(0.8).mul(1.7).add(0.09), v = B.x.add(l.mul(1.4).mul(B.y.sub(0.5))), c = v.cos(), s = v.sin(), qx = g.x.sub(0.5).mul(2), qy = g.y.mul(2)
  m.vertexNode = cameraProjectionMatrix.mul(vec4(vy.xyz.add(vec3(qx.mul(c).sub(qy.mul(s)), qx.mul(s).add(qy.mul(c)), 0).mul(R)), 1))
  const uvq = varying(vec2(qx, qy)), r = length(uvq), fro = varying(B.x.add(l.mul(1.1)))
  const brus = mx_noise_float(vec3(uvq.mul(1.5), fro)).mul(0.6).add(mx_noise_float(vec3(uvq.mul(3.7), fro.mul(1.7))).mul(0.3))
  const tat = smoothstep(1, 0.1, r.add(brus.mul(0.75))), al = varying(smoothstep(0, 0.02, l).mul(float(1).sub(l).pow(1.25)).mul(0.3))
  m.colorNode = mix(vec3(0.22, 0.255, 0.34), vec3(0.4, 0.42, 0.48), tat.mul(varying(float(1).sub(l)).mul(0.6).add(0.4)))
  m.opacityNode = tat.mul(al).mul(uNatt)
  const mesh = new Mesh(instanser(kortnat(1, 1), ['iA', 'iB'], rader, new Sphere(new Vector3(p.x + 2, p.y + 6, p.z), 11)), m)
  mesh.renderOrder = 5
  return mesh
}

/** Levande lågor: en droppform som slickar uppåt och svajar, vänd mot kameran kring sin lodräta axel. */
export function lagor(lista: Laga[], rnd: () => number) {
  const rader = lista.map((l) => [l.p.x, l.p.y, l.p.z, l.h, rnd(), l.styrka, 0, 0])
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false })
  const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), g = positionGeometry
  const kam = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz, d = kam.sub(A.xyz), s = normalize(vec3(d.z.negate(), 0, d.x))
  const hojd = A.w.mul(fladder(B.x as F).mul(0.35).add(0.68)), u = g.x // u = 0 vid veken, 1 i spetsen
  const svaj = uTid.mul(5.1).add(B.x.mul(40)).sub(u.mul(2.6)).sin().mul(0.5).add(uTid.mul(11.3).add(B.x.mul(17)).sub(u.mul(4)).sin().mul(0.28)).mul(u.mul(u)).mul(0.16)
  m.positionNode = A.xyz.add(s.mul(g.y.add(svaj).mul(A.w).mul(0.62))).add(vec3(0, u.mul(1.12).sub(0.06).mul(hojd), 0))
  const q = varying(vec2(g.y.mul(2), g.x)), fro = varying(B.x), brus = mx_noise_float(vec3(q.x.mul(1.6), q.y.mul(2.2).sub(uTid.mul(2.3)), fro.mul(50))).mul(0.2).mul(q.y)
  const bredd = q.y.add(0.05).sqrt().mul(float(1.02).sub(q.y)).mul(1.28).add(0.02), x = q.x.abs().add(brus).div(bredd.max(float(0.03)))
  const kropp = smoothstep(1, 0.35, x).mul(smoothstep(0, 0.06, q.y)).mul(smoothstep(1, 0.82, q.y)), karna = smoothstep(0.72, 0.05, x).mul(smoothstep(0.95, 0.25, q.y)), bla = smoothstep(0.2, 0.02, q.y)
  m.colorNode = mix(vec3(3.2, 1.05, 0.16), vec3(12, 7.6, 3.1), karna).mul(kropp).mul(float(1).sub(bla.mul(0.75))).add(vec3(0.05, 0.12, 0.5).mul(bla).mul(kropp)).mul(varying(B.y.min(float(1)))).mul(uNatt)
  const mesh = new Mesh(instanser(kortnat(6, 2), ['iA', 'iB'], rader, sfarRunt(rader, 0.5)), m)
  mesh.renderOrder = 7
  return mesh
}

/** Varmt sken på snön under den stora granen, i stället för en ljuskälla till. */
export function skenPaMark(ytor: { x: number; y: number; z: number; r: number; styrka: number; lever: boolean }[], rnd: () => number) {
  const rader = ytor.map((y) => [y.x, y.y, y.z, y.r, y.styrka, rnd(), y.lever ? 1 : 0, 0])
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false })
  const A = attribute('iA', 'vec4'), B = attribute('iB', 'vec4'), g = positionGeometry, q = varying(vec2(g.x.sub(0.5).mul(2), g.y.mul(2))), r2 = dot(q, q)
  m.positionNode = A.xyz.add(vec3(g.x.sub(0.5).mul(2).mul(A.w), 0, g.y.mul(-2).mul(A.w)))
  m.colorNode = vec3(...SKEN).mul(varying(B.x.mul(mix(float(1), fladder(B.y as F), B.z)))).mul(float(0.09).div(r2.add(0.09))).mul(smoothstep(1, 0.1, r2)).mul(uNatt)
  const mesh = new Mesh(instanser(kortnat(1, 1), ['iA', 'iB'], rader, sfarRunt(rader, 6)), m)
  mesh.renderOrder = 2
  return mesh
}
