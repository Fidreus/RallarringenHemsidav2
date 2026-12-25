/**
 * Löven på tomten på nr 7 som riktiga blad: ett ritanrop, ett material och ett nät med björkens och lönnens kontur i samma hörn. sim.ts vet var de är.
 * Varje blad har sin egen skugga med i nätet, platt mot det som ligger under, så att det syns att det ligger på gräset och inte svävar.
 */
import { DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshStandardNodeMaterial, Sphere, Vector3, type Object3D, type OrthographicCamera } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { SOL } from '../../ljus'
import { uSno } from '../../miljo'
import { solriktning } from '../../plats'
import type { Kvalitet, Sammanhang } from '../../typer'
import { Genomlyst } from '../../vaxter/kort'
import type { Blas } from '../blas'
import { Lov, LOV } from './sim'
import { iRam, urRam } from './ytor'

export { Lov, LOV } from './sim'

const T = TSL as any // eslint-disable-line -- samma som i mark/brus.ts: läsbara uttryck, kontrolleras när shadern byggs
type Nod = any // eslint-disable-line
/** Längre bort än så många meter ritas inga löv. */
const SYNS: Record<Kvalitet, number> = { lag: 35, mellan: 60, hog: 60 }
/** Står kameran så många meter utanför tomten eller längre bort ritas det glesaste bladet. */
const ENKEL = 7
/** Solens skarpa skuggkarta når högst så många meter från sin mitt, och den stora alltid längre (PLAN i ljus/skuggor.ts). */
const STORRUTA = 40
/** Tomten i husets ram, med gatan utanför. */
const TOMT = { x0: -6, x1: 20, z0: -15, z1: 9 } as const

/** Halva konturen från skaftet till spetsen, i bladlängder: björkens hjärta med lång spets, och lönnens flikar. Lika många punkter, så att nätet är detsamma. */
const BJORK: [number, number][] = [[0, -0.5], [0.12, -0.49], [0.26, -0.42], [0.35, -0.3], [0.375, -0.19], [0.34, -0.06], [0.265, 0.08], [0.175, 0.21], [0.085, 0.35], [0, 0.52]]
const LONN: [number, number][] = [[0, -0.36], [0.2, -0.46], [0.48, -0.34], [0.34, -0.14], [0.52, -0.07], [0.62, 0.16], [0.4, 0.13], [0.17, 0.08], [0.25, 0.29], [0, 0.52]]
/** De av punkterna som bladet har kvar på nära håll, och längre bort. */
const NARA: Record<Kvalitet, number[]> = { lag: [0, 2, 5, 8, 9], mellan: [0, 2, 3, 5, 7, 8, 9], hog: BJORK.map((_, k) => k) }, BORTA = NARA.lag

/** Så många tal tar den platta skuggan, först i båda raderna. */
const PLATT = 6
/** Hörnen och två rader av trianglar efter varandra: bladet på nära håll med skaft, och det på långt håll utan. `nara` = så många tal den första har. */
function nat(kvalitet: Kvalitet) {
  const p: number[] = [], l: number[] = [], i: number[] = []
  const horn = (b: readonly number[], m: readonly number[], del: number, kant: number) => { p.push(b[0], kant, b[1]); l.push(m[0], m[1], del); return p.length / 3 - 1 }
  // Skuggan först: bladet ritas ovanpå
  const s = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((q) => horn(q, q, 2, 0)); i.push(s[0], s[2], s[1], s[0], s[3], s[2])
  const mitt = horn([0, -0.12], [0, -0.17], 0, 0), n = BJORK.length, runt = [...BJORK.map((_, k) => horn(BJORK[k], LONN[k], 0, 1)), ...Array.from({ length: n - 2 }, (_, k) => horn([-BJORK[n - 2 - k][0], BJORK[n - 2 - k][1]], [-LONN[n - 2 - k][0], LONN[n - 2 - k][1]], 0, 1))]
  const fyll = (kvar: number[]) => { const r = [...kvar, ...kvar.slice(1, -1).reverse().map((k) => 2 * (n - 1) - k)].map((k) => runt[k]); r.forEach((a, k) => i.push(mitt, r[(k + 1) % r.length], a)) }
  fyll(NARA[kvalitet])
  const sk = [horn([-0.016, -0.49], [-0.016, -0.35], 1, 0), horn([0.016, -0.49], [0.016, -0.35], 1, 0), horn([0.03, -0.92], [0.04, -1.05], 1, 1)]; i.push(sk[0], sk[1], sk[2])
  const nara = i.length
  i.push(...i.slice(0, PLATT)); fyll(BORTA)
  return { p, l, i, nara }
}

/** iA = plats och längd, iQ = vridningen, iS = färgton, form och frö, iU = höjden över underlaget, dess normal i x och z, djupet i högen. iF = platsen i förra bilden, bara hog. */
function material(kvalitet: Kvalitet, uKam: Nod) {
  // Bara skuggan är genomskinlig, så båda sidorna kan ritas på en gång
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, metalness: 0, transparent: true, depthWrite: true, forceSinglePass: true }), A = (n: string, t: string): Nod => T.attribute(n, t), fint = kvalitet !== 'lag', hog = kvalitet === 'hog'
  const iA = A('iA', 'vec4'), Q = A('iQ', 'vec4'), S = A('iS', 'vec3'), U = A('iU', 'vec4'), P = A('position', 'vec3'), L = A('lonn', 'vec3'), f = S.z, del = L.z, skugga = T.step(1.5, del), skaft = T.step(0.5, del).mul(T.float(1).sub(skugga))
  const d = iA.xyz.sub(uKam).length(), R = SYNS[kvalitet]
  // Lite större på håll, så att de syns, och krymper bort där de tar slut
  const mata = iA.w.mul(T.smoothstep(2.5, 16, d).mul(0.85).add(fint ? 1 : 1.15)).mul(T.smoothstep(R, R * 0.72, d)).toVar()
  const pl = T.mix(P.xz, L.xy, S.y).toVar(), ax = pl.x.abs(), sg = pl.x.sign(), t1 = f.mul(17).fract(), t2 = f.mul(53).fract(), t3 = f.mul(91).fract()
  // Kupningen: vikt längs mittnerven, krullat på längden, och kanten i vågor
  const vik = t1.mul(0.85).sub(0.22), krul = t2.mul(0.95).sub(0.3), v = pl.y.mul(8).add(f.mul(40)), vag = t3.mul(0.22)
  const h = ax.mul(vik).add(pl.y.mul(pl.y).mul(krul)).add(ax.mul(v.sin()).mul(vag)).toVar(), hx = sg.mul(vik.add(v.sin().mul(vag))), hz = pl.y.mul(krul).mul(2).add(ax.mul(v.cos()).mul(vag).mul(8))
  const kring = (q: Nod): Nod => q.add(T.cross(Q.xyz, T.cross(Q.xyz, q).add(q.mul(Q.w))).mul(2))
  const lok = kring(T.vec3(pl.x, T.mix(h, h.mul(0.3), skaft), pl.y)).toVar(), blad = iA.xyz.add(lok.mul(mata)).add(T.vec3(0, mata.sub(iA.w).max(0).mul(0.12), 0))
  // Skuggan ligger platt på underlaget och dras bort från solen när bladet lyfter
  const sol = solriktning(SOL.dag.azimut, SOL.dag.hojd), over = U.x.max(0), ny = T.float(1).sub(U.y.mul(U.y)).sub(U.z.mul(U.z)).max(0.1).sqrt(), bred = mata.mul(over.mul(0.8).min(0.8).add(0.68)), dra = over.min(1.5), sx = P.x.mul(bred).sub(dra.mul(sol.x / sol.y)), sz = P.z.mul(bred).sub(dra.mul(sol.z / sol.y))
  const platt = iA.xyz.add(T.vec3(sx, over.negate().add(0.008).sub(U.y.mul(sx).add(U.z.mul(sz)).div(ny)), sz))
  m.positionNode = T.mix(blad, platt, skugga)
  const N = T.varying(kring(T.vec3(hx.negate(), 1, hz.negate()))), vand: Nod = T.faceDirection
  m.normalNode = T.cameraViewMatrix.mul(T.vec4(N, 0)).xyz.normalize().mul(vand)

  // Färgen: från gröna som just fallit till gula, bruna och några orange
  const ton = S.x, steg = (a: number, b: number): Nod => T.smoothstep(a, b, ton), gron = T.vec3(0.075, 0.12, 0.014), gul = T.vec3(0.5, 0.33, 0.016), oliv = T.vec3(0.22, 0.2, 0.018), brun = T.vec3(0.155, 0.068, 0.018), rost = T.vec3(0.4, 0.105, 0.008)
  const bas = T.varying(T.mix(T.mix(T.mix(T.mix(gron, oliv, steg(0.03, 0.11)), gul, steg(0.12, 0.27)), brun, steg(0.62, 0.72)), rost, steg(0.83, 0.89)).mul(t2.mul(0.5).add(0.72)))
  const vP = T.varying(T.vec3(pl, P.y)), vS = T.varying(T.vec4(S.y, f, ton, U.w)), vD = T.varying(d), vS2 = T.varying(T.vec2(skugga, skaft)), vO = T.varying(over)
  const yta = T.Fn(() => {
    const c = bas.toVar(), x = vP.x.abs(), z = vP.y, nara = T.smoothstep(9, 2.5, vD)
    // Fläckar och kanter som torkat först
    const fl = vP.x.mul(9).add(vS.y.mul(61)).sin().mul(z.mul(8).sub(vS.y.mul(37)).sin()), torr = T.smoothstep(0.45, 1, vP.z.add(fl.mul(0.35))).mul(T.smoothstep(0.05, 0.5, vS.z))
    c.assign(T.mix(c, T.vec3(0.13, 0.055, 0.016), torr.mul(0.65)))
    c.mulAssign(fl.mul(0.16).add(1))
    if (fint) {
      // Mittnerven och sidonerverna: snett uppåt på björken, ut i flikarna på lönnen
      const v = T.atan(x, z.add(0.36)), b = T.abs(z.sub(x.mul(0.85)).mul(8).fract().sub(0.5)), lo = T.min(v.sub(0.86).abs(), v.sub(1.5).abs()).mul(x.add(z.add(0.36).abs())), sido = T.mix(T.smoothstep(0.1, 0.02, b).mul(0.6), T.smoothstep(0.022, 0.006, lo), T.step(0.5, vS.x)), nerv = T.smoothstep(0.02, 0.007, x).max(sido).mul(nara)
      c.assign(T.mix(c, c.mul(1.25).add(T.vec3(0.05, 0.04, 0.012)), nerv.mul(0.55)))
    }
    // Undersidan är blekare och matt
    c.assign(T.mix(c, c.mul(0.86).add(c.dot(T.vec3(0.3, 0.5, 0.2)).mul(0.16)), T.step(vand, 0)))
    c.assign(T.mix(c, T.vec3(0.2, 0.09, 0.05), vS2.y))
    return c.mul(T.float(1).sub(vS.w.mul(0.62))) // djupt i högen är det mörkt
  })().toVar()
  m.colorNode = yta
  m.roughnessNode = T.mix(T.float(0.66), T.float(0.92), T.smoothstep(0.3, 0.75, vS.z)).add(T.step(vand, 0).mul(0.2)).min(1)
  m.aoNode = T.float(1).sub(vS.w.mul(0.6))
  const genom = yta.mul(T.vec3(1.35, 1.3, 0.6)).mul(0.5 / Math.PI).mul(T.float(1).sub(vS.w))
  m.setupLightingModel = () => new Genomlyst(genom)
  // Kontaktskuggan: mörkast mitt under, borta när bladet är en halvmeter upp. På låg finns ingen annan
  const rr = vP.xy.length(), sv = T.smoothstep(1, 0.15, rr).mul(T.exp(vO.mul(-5))).mul(fint ? 0.34 : 0.55)
  m.opacityNode = T.mix(T.float(1), sv, vS2.x)
  m.alphaTestNode = T.float(0.03) // skuggans tunna kant skriver annars djup, och då ritar skuggan i vrårna en ram runt den
  m.outputNode = T.mix(T.output, T.vec4(0, 0, 0, T.output.a), vS2.x)
  if (hog) m.mrtNode = T.mrt({ velocity: T.Fn((b: Nod) => {
    // Tidsfiltret får veta hur långt varje blad har flyttat sig, annars suddas de ut
    const fart = b.renderer.getMRT()?.get('velocity')
    if (!fart?.previousModelWorldMatrix) return T.vec4(0)
    const p = T.positionLocal, forra = T.varying(iA.xyz.sub(A('iF', 'vec3'))), klipp = (k: Nod): Nod => k.xy.div(k.w)
    const nu = klipp(fart.currentProjectionMatrix.mul(T.modelViewMatrix.mul(T.vec4(p, 1)))), da = klipp(fart.previousProjectionMatrix.mul(fart.previousCameraViewMatrix.mul(fart.previousModelWorldMatrix.mul(T.vec4(p.sub(forra), 1)))))
    return T.vec4(nu.sub(da), 0, T.float(1).sub(vS2.x))
  })() })
  return m
}

export function skapaLov(ctx: Sammanhang): { grupp: Object3D; sim: Lov; uppdatera(dt: number, blas: Readonly<Blas>, kamera: { x: number; y: number; z: number }): void; borja(): void; kasta(): void } {
  const kval = ctx.kvalitet, n = LOV[kval], sim = new Lov(n), geo = new InstancedBufferGeometry(), b = nat(kval), hog = kval === 'hog'
  geo.setAttribute('position', new Float32BufferAttribute(b.p, 3)); geo.setAttribute('lonn', new Float32BufferAttribute(b.l, 3)); geo.setIndex(b.i)
  const D = new InstancedInterleavedBuffer(sim.data, 8, 1).setUsage(DynamicDrawUsage), U = new InstancedBufferAttribute(sim.under, 4).setUsage(DynamicDrawUsage), forra = hog ? new Float32Array(n * 3) : null, F = forra && new InstancedBufferAttribute(forra, 3).setUsage(DynamicDrawUsage)
  geo.setAttribute('iA', new InterleavedBufferAttribute(D as InstancedInterleavedBuffer, 4, 0)); geo.setAttribute('iQ', new InterleavedBufferAttribute(D as InstancedInterleavedBuffer, 4, 4)); geo.setAttribute('iU', U)
  geo.setAttribute('iS', new InstancedBufferAttribute(sim.slag, 3))
  if (F) geo.setAttribute('iF', F)
  geo.instanceCount = n
  const [mx, mz] = urRam(5.5, -4)
  geo.boundingSphere = new Sphere(new Vector3(mx, 1, mz), 29)
  const uKam = T.uniform(new Vector3(0, 1e3, 0)).setGroup(T.renderGroup), mat = material(kval, uKam), mesh = new Mesh(geo, mat)
  mesh.name = 'liv löv'
  mesh.matrixAutoUpdate = false
  mesh.receiveShadow = true; mesh.castShadow = kval !== 'lag'
  mesh.userData.egenSkugga = mesh.castShadow // världen bygger den i förväg när löven är gömda i snön
  // Solens skarpa karta ritar det glesaste bladet. Den stora ritas så sällan att skuggorna av löv som blåst bort skulle ligga kvar i den
  let fran = 0, antal = b.nara
  const rad = (f: number, a: number) => { fran = f; antal = a; geo.setDrawRange(f, a) }
  mesh.onBeforeShadow = (_r, _o, _k, ljus) => { if ((ljus as OrthographicCamera).right > STORRUTA) geo.instanceCount = 0; else geo.setDrawRange(b.nara + PLATT, b.i.length - b.nara - PLATT) }
  mesh.onAfterShadow = () => { geo.instanceCount = n; geo.setDrawRange(fran, antal) }
  const spara = () => { if (forra) for (let i = 0; i < n; i++) { forra[i * 3] = sim.data[i * 8]; forra[i * 3 + 1] = sim.data[i * 8 + 1]; forra[i * 3 + 2] = sim.data[i * 8 + 2] } }
  spara()
  let nytt = false, efter = false
  return {
    grupp: mesh, sim,
    uppdatera(dt, blas, kamera) {
      if ((uSno.value as number) > 0.5) { mesh.visible = false; return }
      const [X, Z] = iRam(kamera.x, kamera.z), bort = Math.hypot(Math.max(0, TOMT.x0 - X, X - TOMT.x1), Math.max(0, TOMT.z0 - Z, Z - TOMT.z1), Math.max(0, kamera.y - 7)), syns = (mesh.visible = bort < SYNS[kval])
      if (syns && efter) spara()
      const rorde = sim.stega(dt, blas); nytt ||= rorde
      if (!syns) { efter = true; return }
      uKam.value.copy(kamera)
      if (bort > ENKEL) rad(b.nara, b.i.length - b.nara); else rad(0, b.nara)
      // Bufferten skickas bara när något rört sig, och på hög en gång till efteråt så att farten blir noll
      if (nytt || (efter && forra)) { D.needsUpdate = true; U.needsUpdate = true; if (F) F.needsUpdate = true }
      efter = nytt; nytt = false
    },
    borja() { sim.borja(); spara(); nytt = true },
    kasta() { geo.dispose(); mat.dispose() }
  }
}
