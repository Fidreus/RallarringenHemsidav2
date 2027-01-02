/** Packad snö: blocken i murarna med hål där bollarna slagit, och samma snö på drivor och klumpar. */
import { BoxGeometry, BufferGeometry, IcosahedronGeometry, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu'
import { brus, T, type Nod } from '../../../varld/mark/brus'
import { nattdamp, SNOFARG, uNatt } from '../../../varld/miljo'
import type { Kvalitet } from '../../../varld/typer'
import { medFaltsken } from './faltljus'

type Sken = ((p: Nod, n: Nod) => Nod) | null

/** Räknar om normalerna så att hörn på samma plats delar en: då syns inga skarvar mellan lådans sidor. */
export function mjukaNormaler(g: BufferGeometry) {
  const P = g.getAttribute('position'), ix = g.index, n = ix ? ix.count : P.count, karta = new Map<string, number>(), id = new Int32Array(P.count), sum: number[] = [], a = new Vector3(), b = new Vector3(), c = new Vector3()
  for (let i = 0; i < P.count; i++) { const k = `${Math.round(P.getX(i) * 1e4)},${Math.round(P.getY(i) * 1e4)},${Math.round(P.getZ(i) * 1e4)}`; let q = karta.get(k); if (q === undefined) { karta.set(k, (q = sum.length / 3)); sum.push(0, 0, 0) } id[i] = q }
  for (let t = 0; t < n; t += 3) {
    const i = [0, 1, 2].map((q) => (ix ? ix.getX(t + q) : t + q))
    a.fromBufferAttribute(P, i[0]); b.fromBufferAttribute(P, i[1]).sub(a); c.fromBufferAttribute(P, i[2]).sub(a); b.cross(c)
    for (const q of i) { const k = id[q] * 3; sum[k] += b.x; sum[k + 1] += b.y; sum[k + 2] += b.z }
  }
  const N = g.getAttribute('normal')
  for (let i = 0; i < P.count; i++) { a.fromArray(sum, id[i] * 3).normalize(); N.setXYZ(i, a.x, a.y, a.z) }
  return g
}
/** Ett block i ett mått på en meter: rundade kanter och små bucklor. Punkterna ligger tätast vid kanterna, där formen böjer sig. */
export function blockform(kval: Kvalitet) {
  const g = new BoxGeometry(1, 1, 1, ...({ lag: [7, 5, 5], mellan: [11, 7, 7], hog: [18, 11, 11] } as const)[kval]), P = g.getAttribute('position'), v = new Vector3(), tata = (u: number) => Math.sign(u) * (0.5 - 0.5 * (1 - Math.abs(2 * u)) ** 1.35)
  for (let i = 0; i < P.count; i++) {
    v.set(tata(P.getX(i)), tata(P.getY(i)), tata(P.getZ(i))).multiplyScalar(2)
    const n = 7, l = (Math.abs(v.x) ** n + Math.abs(v.y) ** n + Math.abs(v.z) ** n) ** (1 / n); v.multiplyScalar(0.5 / l)
    const b = 0.02 * Math.sin(v.x * 9 + 3) * Math.cos(v.y * 7 + 1) + 0.016 * Math.sin(v.z * 13 + v.y * 11 + 5) + 0.011 * Math.sin(v.x * 29 + v.y * 23 + 1) * Math.cos(v.z * 19 + 2)
    P.setXYZ(i, v.x * (1 + b), v.y * (1 + b), v.z * (1 + b))
  }
  return mjukaNormaler(g)
}
/** En klump packad snö, ungefär en meter i radie. */
export function klumpform(detalj: number) {
  const g = new IcosahedronGeometry(1, detalj), P = g.getAttribute('position')
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), b = 1 + 0.13 * Math.sin(x * 3.1 + 1) * Math.cos(y * 2.7 + 2) + 0.1 * Math.sin(z * 5.3 + y * 4.1) + 0.05 * Math.sin(x * 9 + z * 8); P.setXYZ(i, x * b, y * b * 0.86, z * b) }
  return mjukaNormaler(g)
}
/** En kramad snöboll, ungefär 1 i radie: rund, men knölig av vantarna. Den syns i näven tätt intill kameran, så formen är fin. */
export function bollform(kval: Kvalitet) {
  const g = new IcosahedronGeometry(1, { lag: 3, mellan: 7, hog: 10 }[kval]), P = g.getAttribute('position')
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), b = 0.98 + 0.05 * Math.sin(x * 3.4 + 1) * Math.cos(y * 4.1) + 0.035 * Math.sin(z * 6.3 + y * 5.2 + 2) + 0.018 * Math.sin(x * 11 + z * 9) * Math.cos(y * 10 + 1); P.setXYZ(i, x * b, y * b, z * b) }
  return mjukaNormaler(g)
}

/** Mönstrets två mått på den sida av saken som ytan vetter åt. Dras det rakt uppifrån blir det ränder på det som lutar. */
const pasidan = (p: Nod, n: Nod): Nod => { const a = n.abs(); return T.select(a.y.greaterThan(a.x.max(a.z)), p.xz, T.select(a.x.greaterThan(a.z), p.zy, p.xy)) }

/** Snöns färg och korn. `p` = punkten som mönstret sitter fast i (två mått), `mork` = skugga i fogar och hål, `tunn` = så mycket ljus som silar igenom. */
function snokropp(m: MeshStandardNodeMaterial, p: Nod, N: Nod, mork: Nod, tunn: Nod, sken: Sken, fint: boolean) {
  const b = brus(p, 0.62).toVar(), korn = fint ? b.z.mul(0.6).add(b.w.mul(0.4)).sub(0.5) : b.z.sub(0.5)
  // Mikkelsens knuff som i manniska/yta.ts: normalen lutas efter hur ytan buktar
  m.normalNode = T.Fn(() => {
    const n = N.toVar(), h = korn.mul(0.02).mul(mork.oneMinus()).mul(T.smoothstep(14, 3, T.positionView.z.negate())).toVar(), px = T.dFdx(T.positionView), py = T.dFdy(T.positionView), r1 = T.cross(py, n), r2 = T.cross(n, px), det = px.dot(r1)
    return T.normalize(n.mul(det.abs().max(1e-9)).sub(r1.mul(T.dFdx(h)).add(r2.mul(T.dFdy(h))).mul(det.sign())))
  })()
  m.colorNode = T.color(SNOFARG).mul(T.mix(T.vec3(1), T.vec3(0.5, 0.56, 0.68), mork)).mul(korn.mul(0.1).add(1))
  m.roughnessNode = T.float(0.9)
  // Himlens ljus går in i snön och kommer ut där den är tunn: kanterna blir ljusare och blåare än mitten
  const kant = T.float(1).sub(T.normalView.dot(T.positionViewDirection).abs()).clamp(0, 1)
  m.emissiveNode = T.mix(T.vec3(0.1, 0.13, 0.17), T.vec3(0.014, 0.02, 0.048).mul(nattdamp), uNatt).mul(kant.mul(kant).mul(0.55).add(tunn)).mul(mork.oneMinus())
  return medFaltsken(m, sken)
}

/** Snö på nät som inte är block: drivor och klumpar. */
export function snomaterial(sken: Sken, kval: Kvalitet) {
  const m = new MeshStandardNodeMaterial()
  return snokropp(m, pasidan(T.positionWorld, T.normalWorldGeometry), T.normalViewGeometry, T.float(0), T.float(0.06), sken, kval !== 'lag')
}
/** Snöbollen, i handen och i luften: kornen sitter fast i den när den snurrar, och undersidan ligger i skugga. */
export function bollmaterial(sken: Sken, kval: Kvalitet) {
  const m = new MeshStandardNodeMaterial()
  return snokropp(m, T.varying(pasidan(T.positionGeometry, T.attribute('normal', 'vec3'))).mul(0.16), T.normalViewGeometry, T.smoothstep(0.35, -0.9, T.normalWorldGeometry.y).mul(0.6), T.float(0.05), sken, kval !== 'lag')
}

/**
 * Blocken. iA = mitt (x, y, z) och riktning, iB = bredd, höjd, djup och frö, iC = skada, hur mycket som vuxit fram och om den ligger överst,
 * iD och iE = hål: plats i blockets egna mått och radie. Hålen trycks in i formen, så att blocket är ett enda slutet skal hur trasigt det än är.
 */
export function blockmaterial(sken: Sken, kval: Kvalitet) {
  const m = new MeshStandardNodeMaterial(), A = T.attribute('iA', 'vec4'), B = T.attribute('iB', 'vec4'), C = T.attribute('iC', 'vec4'), D = T.attribute('iD', 'vec4'), E = T.attribute('iE', 'vec4')
  const form = T.Fn(() => {
    // Fyra sätt att vända samma form, så att ingen ser att blocken är lika
    const f = B.w.mul(4).floor(), vx = T.select(f.equal(1).or(f.equal(2)), -1, 1), vy = T.select(f.equal(2).or(f.equal(3)), -1, 1), vand = T.vec3(vx, vy, vx.mul(vy)), stl = B.xyz.mul(T.vec3(C.x.mul(-0.07).add(1), 1, C.x.mul(-0.1).add(1)))
    const q = T.positionGeometry.mul(vand).mul(stl).toVar(), n = T.normalize(T.attribute('normal', 'vec3').mul(vand).div(stl)).toVar(), mork = T.float(0).toVar()
    const fro = B.w.mul(61), hal = (c: Nod, r0: Nod) => {
      const d = q.sub(c), l = d.length().max(1e-3), u = d.div(l), r = r0.max(1e-3).min(stl.z.mul(0.72)).mul(u.x.mul(7).add(fro).sin().mul(u.y.mul(6).add(fro).cos()).mul(0.16).add(1)), inne = T.step(l, r), kant = T.smoothstep(r.mul(1.1), r.mul(0.86), l).mul(T.smoothstep(0.8, 0.4, n.dot(u))) // inte på sidan bakom hålet
      q.assign(T.mix(q, c.add(u.mul(r)), inne)); n.assign(T.normalize(T.mix(n, u.negate(), kant.mul(0.92)))); mork.assign(mork.max(T.smoothstep(r.mul(1.04), r.mul(0.3), l).mul(0.72)))
    }
    // Ett hörn ger med sig först. Vilket beror på blocket
    const horn = T.vec3(T.sign(fro.sin()), T.mix(1, T.sign(fro.mul(1.7).sin()), 0.15), T.sign(fro.mul(2.3).cos())).mul(stl).mul(0.52)
    hal(horn, C.x.mul(0.3).mul(T.smoothstep(0, 0.12, C.x)))
    hal(D.xyz, D.w); hal(E.xyz, E.w)
    // Lagas den växer den upp från marken eller blocket under
    q.y.assign(q.y.add(stl.y.mul(0.5)).mul(C.y).sub(stl.y.mul(0.5))); q.xz.mulAssign(C.y.mul(0.35).add(0.65).mul(T.step(0.001, C.y)))
    const lut = fro.mul(3.1).sin().mul(0.022), s = A.w.sin(), c = A.w.cos(), vrid = (v: Nod) => { const w = T.vec3(v.x.sub(v.y.mul(lut)), v.y.add(v.x.mul(lut)), v.z); return T.vec3(w.x.mul(c).add(w.z.mul(s)), w.y, w.z.mul(c).sub(w.x.mul(s))) }
    return T.mat3(A.xyz.add(vrid(q)), vrid(n), T.vec3(mork, 0, 0))
  })()
  m.positionNode = form.element(0)
  const N = T.normalize(T.varying(T.transformNormalToView(form.element(1)))), hal = T.varying(form.element(2).x), g = T.varying(T.positionGeometry), fog = T.smoothstep(0.4, 0.5, g.x.abs()).mul(0.3).add(T.smoothstep(0.34, 0.5, g.y.negate()).mul(0.42))
  const topp = T.varying(C.z).mul(T.smoothstep(0.1, 0.5, g.y))
  return snokropp(m, T.varying(pasidan(T.positionGeometry.mul(B.xyz), T.attribute('normal', 'vec3'))).add(T.varying(B.w).mul(3)), N, fog.add(hal).clamp(0, 0.8), topp.mul(0.5), sken, kval !== 'lag')
}
