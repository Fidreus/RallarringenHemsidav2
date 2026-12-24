/**
 * Mappens två material. `kropp`: allt med ben (nissar, renar, släde och tomte), där varje exemplar har sina leder, sin palett och sin lampa i en buffert.
 * `sken`: skuggfläckar, ljuspölar, glöd, snöpuffar och glitter, alla platta rutor i samma ritanrop.
 */
import {
  AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, OneFactor,
  OneMinusSrcAlphaFactor, VelocityNode
} from 'three/webgpu'
import { SNOFARG, uNatt, uSno, uTid } from '../../miljo'
import { T, type Nod } from '../../mark/brus'
import type { Kvalitet } from '../../typer'
import { BUFFERT, FLEST, LAMPA, PALETT, RADER, REGLAGE } from './skelett'

/** Lyktornas och slingornas färg. */
export const VARM = [1, 0.56, 0.22] as const
const A = (n: string): Nod => T.attribute(n, 'vec4')

/** Rörelsen per bildpunkt för tidsutjämningen i hög kvalitet: var hörnet stod i förra bilden, med förra bildens leder. */
class Benfart extends VelocityNode {
  constructor(private da: Nod) { super(); (this as unknown as { nodeType: string }).nodeType = 'vec4' }
  setup() {
    const v = this as unknown as Record<'currentProjectionMatrix' | 'previousProjectionMatrix' | 'previousCameraViewMatrix', Nod>
    const nu = v.currentProjectionMatrix.mul(T.modelViewMatrix.mul(T.vec4(T.positionLocal, 1))), da = v.previousProjectionMatrix.mul(v.previousCameraViewMatrix.mul(T.vec4(this.da, 1)))
    return T.vec4(nu.xy.div(nu.w).sub(da.xy.div(da.w)), 0, 1) as never
  }
}

export function kroppsmaterial(kvalitet: Kvalitet) {
  const m = new MeshStandardNodeMaterial(), B = A('fBen'), F = A('fFarg'), hog = kvalitet === 'hog', fin = kvalitet !== 'lag'
  const bas = T.instanceIndex.mul(RADER).toVar(), buffert = T.referenceBuffer('userData.ben', 'vec4', BUFFERT), forr = hog ? T.referenceBuffer('userData.forr', 'vec4', BUFFERT) : null
  const rad = (b: Nod, i: Nod) => b.element(bas.add(i)), i0 = B.x.mul(3).add(0.5).toUint().toVar(), i1 = B.y.mul(3).add(0.5).toUint().toVar()
  const led = (b: Nod, i: Nod, p: Nod) => T.vec3(rad(b, i).dot(p), rad(b, i.add(1)).dot(p), rad(b, i.add(2)).dot(p)), gangra = (b: Nod, p: Nod) => T.mix(led(b, i0, p), led(b, i1, p), B.z)
  m.positionNode = gangra(buffert, T.vec4(T.positionGeometry, 1))
  const vN = T.varying(gangra(buffert, T.vec4(T.normalGeometry, 0))), vP = T.positionGeometry
  // Slaget: ental = färg ur paletten, tiotal = metall, tjugotal = lyser
  const s = B.w.toVar(), lyser = T.step(19.5, s), metall = T.step(9.5, s).sub(lyser), ur = s.sub(metall.mul(10)).sub(lyser.mul(20)).toVar(), egen = T.step(ur, 0.5)
  const pal = rad(buffert, ur.sub(1).max(0).add(PALETT + 0.5).toUint()), reglage = rad(buffert, T.uint(REGLAGE))
  const farg = T.varying(F.xyz.mul(F.xyz).mul(T.mix(pal.xyz, T.vec3(1), egen))), vG = T.varying(T.vec3(F.w, metall, lyser.mul(F.w).mul(8).mul(T.mix(pal.w, 1, egen))))
  const lampa = T.varying(rad(buffert, T.uint(LAMPA))), vR = T.varying(reglage)
  const N = vN.normalize().toVar(), blick = T.cameraPosition.sub(T.positionWorld).toVar(), avst = blick.length().toVar(), V = blick.div(avst), ludd = T.smoothstep(0.86, 0.96, vG.x).mul(vG.z.lessThan(0.001).select(1, 0)).toVar()
  let n: Nod = N, ton: Nod = T.float(1)
  if (fin) {
    // Tyg, ull och päls: strimmigt brus i färgen och ludd i normalen, bara så nära att det syns
    const nara = T.smoothstep(16, 4, avst).mul(ludd), b = T.mx_noise_float(vP.mul(T.vec3(95, 60, 95))), g = T.mx_noise_float(vP.mul(26))
    ton = T.float(1).add(b.mul(0.34).mul(nara)).add(g.mul(0.16).mul(ludd))
    n = N.add(T.mx_noise_vec3(vP.mul(T.vec3(210, 120, 210))).mul(nara.mul(0.42))).normalize()
  }
  // Ljus som smiter runt kanten på ull och päls
  const kant = T.float(1).sub(N.dot(V).abs()).pow(3).mul(ludd)
  const sno = T.smoothstep(0.45, 0.95, N.y.add(fin ? T.mx_noise_float(vP.mul(9)).mul(0.5) : T.float(0)).add(vR.w)).mul(uSno).mul(vR.y)
  const grund = T.mix(farg.mul(ton).mul(kant.mul(0.9).add(1)), T.vec3(SNOFARG.r, SNOFARG.g, SNOFARG.b), sno).toVar()
  m.colorNode = grund
  m.normalNode = T.transformNormalToView(n).normalize()
  m.roughnessNode = T.mix(vG.x, 0.85, sno).max(vG.z.greaterThan(0.001).select(0.6, 0)).clamp(0.12, 1)
  m.metalnessNode = vG.y
  // En riktig lampa kostar för mycket: lyktans sken räknas här, mjukt runt formen, och ett svagt eget sken så att släden syns mot natthimlen
  const L = lampa.xyz.sub(T.positionWorld), d2 = L.dot(L), mjukt = n.dot(L.div(d2.sqrt().add(0.001))).mul(0.5).add(0.5).max(0).pow(1.4), varm = T.vec3(...VARM)
  const sken = varm.mul(lampa.w.mul(mjukt).div(d2.add(0.18))).add(varm.mul(vR.z).mul(T.float(0.75).sub(n.y.mul(0.35))))
  m.emissiveNode = grund.mul(sken).mul(uNatt).mul(T.mix(1, 0.8, vG.y)).add(farg.mul(vG.z).mul(T.mix(0.25, 1, uNatt)))
  if (forr) m.mrtNode = T.mrt({ velocity: new Benfart(T.varying(gangra(forr, T.vec4(T.positionGeometry, 1)))) })
  return m
}

/** Ett nät i flera exemplar, vart och ett med eget skelett. */
export class Skock {
  readonly mesh: Mesh
  readonly ben = new Float32Array(BUFFERT * 4)
  readonly #forr: Float32Array | null
  readonly #geo = new InstancedBufferGeometry()
  constructor(g: BufferGeometry, m: MeshStandardNodeMaterial, namn: string, minns: boolean) {
    this.#geo.index = g.index
    for (const k of Object.keys(g.attributes)) this.#geo.setAttribute(k, g.attributes[k])
    this.#geo.instanceCount = 1
    this.mesh = new Mesh(this.#geo, m)
    this.#forr = minns ? new Float32Array(BUFFERT * 4) : null
    // skymd.ts gömmer småsaker efter var nätet ligger. Det här ligger i origo och ritas på annat håll.
    Object.assign(this.mesh.userData, { ben: this.ben, forr: this.#forr, alltid: true })
    this.mesh.name = namn; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.receiveShadow = true
  }
  /** Sparar förra bildens leder. Körs innan nya skrivs. */
  borja() { this.#forr?.set(this.ben) }
  set antal(n: number) { this.#geo.instanceCount = Math.min(FLEST, n); this.mesh.visible = n > 0 }
  kasta() { this.#geo.dispose() }
}

/** Rutornas slag i `Sken`. */
export const RUND = 0, MARK = 1, GLITTER = 2, FLINGA = 3
const FALT = 16

/** Platta rutor: de `fasta` första skrivs om varje bild, resten är en ring där den äldsta ger plats åt den nya. */
export class Sken {
  readonly mesh: Mesh
  readonly material: MeshBasicNodeMaterial
  readonly #d: Float32Array
  readonly #buf: InstancedInterleavedBuffer
  readonly #geo = new InstancedBufferGeometry()
  #n = 0
  #ny = 0
  #slut = -1
  #antal = 0
  /** `golv` = glöden som sitter fast tonar ut mot marken (se `golv` nedan), så att snön inte skär av den i en rak kant, och pölen under den avtar som från en låga strax över snön. */
  constructor(readonly fasta: number, readonly ring: number, namn: string, hog: boolean, golv = false) {
    const n = fasta + ring
    this.#d = new Float32Array(n * FALT)
    for (let i = 0; i < n; i++) { this.#d[i * FALT + 3] = -1e4; this.#d[i * FALT + 7] = 1e-3 }
    this.#buf = new InstancedInterleavedBuffer(this.#d, FALT, 1)
    this.#geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    this.#geo.setIndex([0, 1, 2, 0, 2, 3])
    ;['iA', 'iB', 'iC', 'iD'].forEach((k, i) => this.#geo.setAttribute(k, new InterleavedBufferAttribute(this.#buf, 4, i * 4)))
    this.#geo.instanceCount = Math.max(1, fasta)
    this.material = skensmaterial(hog, golv)
    this.mesh = new Mesh(this.#geo, this.material)
    this.mesh.name = namn; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 4
    this.mesh.userData.alltid = true
  }
  #skriv(o: number, x: number, y: number, z: number, fodd: number, vx: number, vy: number, vz: number, liv: number, r: number, g: number, b: number, tackning: number, R0: number, R1: number, slag: number, vrid: number) {
    const d = this.#d
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = fodd; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = liv
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = tackning; d[o + 12] = R0; d[o + 13] = R1; d[o + 14] = slag; d[o + 15] = vrid
  }
  /** En fast ruta: fläck på marken (R0 tvärs, R1 längs, vriden) eller en rund glöd. rgb läggs till, täckning skymmer det som ligger bakom. */
  satt(i: number, x: number, y: number, z: number, r: number, g: number, b: number, tackning: number, R0: number, R1: number, slag: number, vrid = 0) { this.#skriv(i * FALT, x, y, z, -1, 0, 0, 0, 0, r, g, b, tackning, R0, R1, slag, vrid) }
  /** Låter en fast fläck följa markens lutning längs x och z. Anropas efter `satt`. */
  luta(i: number, x: number, z: number) { this.#d[i * FALT + 4] = x; this.#d[i * FALT + 5] = z }
  /** Marken under en fast glöd. Anropas efter `satt`. */
  golv(i: number, y: number) { this.#d[i * FALT + 5] = y }
  /** Någon står i ljuspölen, så här långt från mitten: skenet ska ligga på snön och inte på skorna. `vikt` 0 till 1, och upp mot 2 när rocken är nere vid marken. Anropas efter `satt`. */
  star(i: number, x: number, z: number, vikt: number) { const d = this.#d, o = i * FALT; d[o + 6] = x; d[o + 7] = z; d[o + 15] = vikt }
  /** En bit som lever `liv` sekunder från nu. */
  ny(x: number, y: number, z: number, vx: number, vy: number, vz: number, liv: number, r: number, g: number, b: number, tackning: number, R0: number, R1: number, slag: number, vrid = 0) {
    if (!this.ring) return
    this.#skriv((this.fasta + this.#n) * FALT, x, y, z, uTid.value, vx, vy, vz, liv, r, g, b, tackning, R0, R1, slag, vrid)
    this.#antal = Math.max(this.#antal, this.#n + 1); this.#n = (this.#n + 1) % this.ring; this.#ny++
    this.#slut = Math.max(this.#slut, uTid.value + liv)
  }
  get lever() { return uTid.value < this.#slut }
  skicka() {
    const b = this.#buf, n = Math.min(this.#ny, this.ring), fran = (this.#n - n + this.ring) % (this.ring || 1), forst = Math.min(n, this.ring - fran), lever = this.lever
    // Har förra bildens lista inte skickats (inget ritades) ligger den kvar och får sällskap av den nya
    if (b.updateRanges.length > 12) { b.clearUpdateRanges(); b.addUpdateRange(0, this.#d.length) } else {
      if (this.fasta) b.addUpdateRange(0, this.fasta * FALT)
      if (forst) b.addUpdateRange((this.fasta + fran) * FALT, forst * FALT)
      if (n > forst) b.addUpdateRange(this.fasta * FALT, (n - forst) * FALT)
    }
    if (this.fasta || n) b.needsUpdate = true
    this.#ny = 0
    if (!lever) this.#n = this.#antal = 0
    this.#geo.instanceCount = Math.max(1, this.fasta + (lever ? this.#antal : 0))
  }
  kasta() { this.#geo.dispose(); this.material.dispose() }
}

function skensmaterial(hog: boolean, golv: boolean) {
  const m = new MeshBasicNodeMaterial(), a = A('iA'), b = A('iB'), c = A('iC'), d = A('iD'), q = T.positionGeometry
  // Färdigt gångrat med täckningen: täckning 0 lägger ljus till bakgrunden, 1 skymmer den
  Object.assign(m, { transparent: true, depthWrite: false, fog: false, side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor })
  const fast = T.step(a.w, -0.5).mul(T.step(-1.5, a.w)).toVar(), t = uTid.sub(a.w).max(0).toVar(), l = T.mix(t.div(b.w.max(0.001)).min(1), 0, fast).toVar()
  const slag = d.z, mark = T.step(slag.sub(MARK).abs(), 0.5).toVar(), glitter = T.step(slag.sub(GLITTER).abs(), 0.5).toVar(), flinga = T.step(slag.sub(FLINGA).abs(), 0.5).toVar()
  // Luften bromsar, och snön virvlar lite på vägen ner
  const vag = T.float(1).sub(t.mul(1.7).negate().exp()).div(1.7), fas = d.w.mul(17).toVar(), virvel = T.vec3(t.mul(1.9).add(fas).sin(), 0, t.mul(1.6).add(fas.mul(1.7)).cos()).mul(glitter.add(flinga).mul(t.min(2)).mul(0.13))
  const p = a.xyz.add(T.mix(b.xyz.mul(vag), T.vec3(0), fast)).add(virvel).sub(T.vec3(0, t.mul(glitter.mul(0.34).add(flinga.mul(0.3))).mul(fast.oneMinus()), 0)).toVar()
  const djup = p.sub(T.cameraPosition).length().toVar(), px = djup.mul(2).div(T.cameraProjectionMatrix.mul(T.vec4(0, 1, 0, 0)).y.mul(T.screenSize.y))
  const R0 = T.mix(d.x, d.y, mark.oneMinus().mul(T.float(1).sub(l.oneMinus().pow(3)))).toVar(), R = T.mix(R0.max(px.mul(0.8)), R0, mark), tunn = R0.div(R).toVar()
  const v = d.w.toVar(), co = v.cos(), si = v.sin(), lang = T.mix(R, d.y, mark)
  // En stor ljuspöl följer lutningen (b.xy) och dras lite mot kameran, annars skär snön av den i en rak kant
  const px0 = q.x.mul(R).mul(co).add(q.y.mul(lang).mul(si)).toVar(), pz0 = q.y.mul(lang).mul(co).sub(q.x.mul(R).mul(si)).toVar(), platt = T.vec3(px0, px0.mul(b.x).add(pz0.mul(b.y)).mul(fast), pz0)
  const skarm = T.cameraWorldMatrix.mul(T.vec4(q.x.mul(R), q.y.mul(R), 0, 0)).xyz, syns = T.step(l, 0.999)
  const lage = p.add(T.mix(skarm, platt, mark).mul(syns)).toVar(), dit = T.cameraPosition.sub(lage).toVar(), vagen = dit.length(), pol = mark.mul(fast).mul(T.smoothstep(0.5, 0.9, R0)).toVar()
  const lyft = vagen.mul(0.06).min(0.3).div(vagen).toVar()
  m.positionNode = lage.add(dit.mul(lyft.mul(pol)))
  // Då hamnar pölen framför skorna och rockfållen på den som står i den (b.zw från mitten, vikten i d.w). Där blicken går genom den delen av figuren släcks den, mjukt som en skugga runt fötterna
  const fot = T.varying(b.zw.sub(platt.xz)), blick = T.varying(dit.xz.mul(lyft.add(T.float(0.03).div(dit.y.max(0.12))))), star = T.varying(T.vec2(pol.mul(d.w.min(1)), d.w.sub(0.88).clamp(0, 1)))
  const skymd = star.x.mul(T.smoothstep(T.mix(0.08, 0.11, star.y), T.mix(0.2, 0.27, star.y), fot.sub(blick.mul(fot.dot(blick).div(blick.dot(blick).max(1e-5)).clamp(0, 1))).length()).oneMinus())
  // Nära marken får skuggfläcken inte skära genom gupp
  m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4
  const vq = T.varying(q.xy), r2 = vq.dot(vq).oneMinus().max(0).toVar(), skarp = T.varying(T.vec2(glitter, T.step(slag, 0.5)))
  const pol2 = golv ? vq.dot(vq).mul(13).add(1).pow(-1.5).mul(r2.mul(2.5).min(1)) : r2.mul(r2)
  const form = T.mix(T.mix(pol2, r2.pow(3.4), skarp.y), r2.pow(5).mul(1.6), skarp.x).min(1).toVar()
  const blink = T.mix(1, t.mul(T.fract(fas).mul(9).add(5)).add(fas.mul(5)).sin().mul(0.5).add(0.5).pow(3).mul(1.7).add(0.12), glitter)
  const ton = T.varying(T.mix(T.mix(l.oneMinus().pow(1.4).mul(T.smoothstep(0, 0.04, l)), T.smoothstep(1, 0.6, l), mark), 1, fast).mul(tunn.mul(tunn)))
  const slackt = golv ? skymd.oneMinus().mul(T.mix(1, T.smoothstep(0, 0.09, T.varying(lage.y.sub(b.y))), T.varying(fast.mul(mark.oneMinus())))) : skymd.oneMinus()
  // Puffarna är snö: de tar himlens ljus. Glöd och glitter lyser själva.
  m.colorNode = T.vec4(T.varying(c.xyz.mul(blink)).mul(form).mul(ton).mul(slackt), T.varying(c.w).mul(form).mul(ton))
  if (hog) m.mrtNode = T.mrt({ velocity: T.vec4(9, 9, 0, T.step(0.12, form.mul(ton)).mul(T.varying(glitter.add(flinga).min(1)))) })
  return m
}
