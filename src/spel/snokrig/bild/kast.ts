/**
 * Bollarna i luften, det som sprutar när de träffar, snön i luften och siktbågen. På sommaren vattenballonger och stänk.
 *
 *   const kast = skapaKast(ctx, v.kamera)
 *   kast.hand = folk.handen                    där bollen hålls: bågen börjar där, och bollen lämnar handen utan hopp
 *   kast.sikte = false                         ingen siktbåge, till exempel bakom menyn
 *   kast.uppdatera(m, handelser, dt, alfa)     varje bild, efter kameran och folket
 *
 * Sex ritanrop: bollarna, svansarna, bitarna, tussarna och siktet i två omgångar (en svagare för det som skyms).
 * Bitarna och tussarna räknas ut i hörnshadern ur sin födelse, som i gokartens effekter: processorn skriver bara när något föds, i ringar som återanvänds.
 */
import {
  Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, GreaterDepth, Group, IcosahedronGeometry, InstancedBufferGeometry, InstancedInterleavedBuffer, InstancedMesh, InterleavedBufferAttribute,
  LatheGeometry, Matrix4, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, Quaternion, Vector2, Vector3, type BufferGeometry, type PerspectiveCamera
} from 'three/webgpu'
import * as TSL from 'three/tsl'
import { nattdamp, uMidnatt, uNatt, uVind } from '../../../varld/miljo'
import { slump } from '../../../varld/slump'
import type { Kvalitet, Lage, Sammanhang } from '../../../varld/typer'
import { MATT, STEG, type Bilddel, type Boll, type Falt, type Handelse, type Match, type Siktbana, type Spelare } from '../typer'
import { yta } from './yta'

const T = TSL as any // eslint-disable-line -- samma som i mark/brus.ts: läsbara uttryck, kontrolleras när shadern byggs
type Nod = any // eslint-disable-line

export interface Kast extends Bilddel {
  grupp: Group
  /** Bollens plats i världen när den hålls, från figuren. null = det räknas ut ur reglernas mått. */
  hand: ((id: number, ut: Vector3) => boolean) | null
  sikte: boolean
}

// Byggstenar ------------------------------------------------------------------------------------------

/** Rutnät: x 0..1, y -1..1. */
function nat(nu: number) {
  const g = new InstancedBufferGeometry(), p: number[] = [], i: number[] = []
  for (let b = -1; b <= 1; b += 2) for (let a = 0; a <= nu; a++) p.push(a / nu, b, 0)
  for (let a = 0; a < nu; a++) i.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1)
  g.setAttribute('position', new Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new Float32BufferAttribute(p.map((_, k) => +(k % 3 === 1)), 3))
  g.setIndex(i)
  return g
}
const FALT = ['iA', 'iB', 'iC', 'iD', 'iE']
/** Platser för `n` saker med fyra tal per fält. Skrivs den om varje bild (`alltid`) skickas allt, annars bara det som är nytt. */
class Ring {
  readonly d: Float32Array
  readonly geo: InstancedBufferGeometry
  readonly bredd: number
  readonly #buf: InstancedInterleavedBuffer
  readonly #delar = [{ start: 0, count: 0 }, { start: 0, count: 0 }]
  #nasta = 0
  #fran = 0
  #nya: number
  #sant = 0
  #dod = -1
  constructor(readonly n: number, falt: number, nu = 1, alltid = false) {
    this.bredd = falt * 4; this.#nya = n
    this.d = new Float32Array(n * this.bredd)
    if (!alltid) for (let i = 0; i < n; i++) { this.d[i * this.bredd + 3] = -1e4; this.d[i * this.bredd + 7] = 1e-3 } // födda för länge sedan
    this.#buf = new InstancedInterleavedBuffer(this.d, this.bredd, 1)
    if (alltid) this.#buf.setUsage(DynamicDrawUsage)
    this.geo = nat(nu)
    for (let k = 0; k < falt; k++) this.geo.setAttribute(FALT[k], new InterleavedBufferAttribute(this.#buf, 4, k * 4))
    this.geo.instanceCount = 0
  }
  /** Platsen att skriva på: den äldsta skrivs över. `dod` = när den nya är slut. */
  ny(dod: number) {
    const i = this.#nasta
    this.#nasta = (i + 1) % this.n; this.#nya++
    if (dod > this.#dod) this.#dod = dod
    return i * this.bredd
  }
  /** Laddar upp det som är nytt. Lever inget ritas inget. */
  skicka(tid: number) {
    this.geo.instanceCount = tid < this.#dod ? this.n : 0
    const b = this.bredd, r = this.#buf.updateRanges
    // Renderaren tömmer kön. Är den tom kom förra omgången fram, annars skickas den igen (bilden kan ha hoppats över)
    if (!r.length && this.#sant) { this.#fran = (this.#fran + this.#sant) % this.n; this.#nya -= this.#sant }
    this.#sant = this.#nya
    if (!this.#nya) return
    r.length = 0
    const [x, y] = this.#delar, antal = Math.min(this.#nya, this.n), forst = Math.min(antal, this.n - this.#fran)
    x.start = this.#fran * b; x.count = forst * b; r.push(x)
    if (antal > forst) { y.start = 0; y.count = (antal - forst) * b; r.push(y) }
    this.#buf.needsUpdate = true
  }
  /** För det som skrivs om varje bild: så här många är det nu. */
  visa(antal: number) { this.geo.instanceCount = antal; if (antal) this.#buf.needsUpdate = true }
}

const attr = (n: string): Nod => T.attribute(n, 'vec4'), varm = (x: Nod): Nod => T.varying(x), g: Nod = T.positionGeometry
/** Rakt mot kameran: vektor i världen ur sidled och höjdled på skärmen. */
const skarm = (x: Nod, y: Nod): Nod => T.cameraWorldMatrix.mul(T.vec4(x, y, 0, 0)).xyz
/** Meter per bildpunkt vid avståndet d. */
const punkt = (d: Nod): Nod => d.mul(2).div(T.cameraProjectionMatrix.mul(T.vec4(0, 1, 0, 0)).y.mul(T.screenSize.y))
/** Ljuset på det som svävar: dagens, skymningens eller nyårsnattens med raketerna i. */
const LUFTLJUS: Nod = T.mix(T.vec3(0.92, 0.95, 1), T.vec3(0.25, 0.32, 0.5), uNatt).mul(nattdamp).add(T.vec3(0.035, 0.022, 0.006).mul(uMidnatt))

const FORM = { klump: 0, droppe: 1, lapp: 2 } as const
/** Snöklumpar, vattendroppar och trasiga ballonger. iA plats+född, iB fart+liv, iC halva måtten, frö, form, iD färg+eget sken, iE motstånd, tid till marken, snurr. */
function bitmaterial(uT: Nod, kval: Kvalitet) {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, metalness: 0, alphaTest: 0.5 })
  m.alphaToCoverage = kval !== 'hog'
  const A = attr('iA'), B = attr('iB'), C = attr('iC'), D = attr('iD'), E = attr('iE'), t = uT.sub(A.w).max(0), l = t.div(B.w).min(1), tm = t.min(E.y), nere = T.smoothstep(E.y.sub(0.08), E.y, t)
  const form = (f: number): Nod => T.step(C.w.sub(f).abs(), 0.5), droppe = form(FORM.droppe), lapp = form(FORM.lapp)
  const fall = T.float(9.8).div(E.x), e = E.x.mul(tm).negate().exp(), slapp = T.float(1).sub(e).div(E.x), p = A.xyz.add(T.vec3(B.x.mul(slapp), B.y.add(fall).mul(slapp).sub(fall.mul(tm)), B.z.mul(slapp)))
  const av = T.cameraPosition.sub(p), d = av.length(), mot = av.div(d), snurr = C.z.mul(40).add(E.z.mul(tm)), lut = T.mix(C.z.mul(97).add(E.z.mul(tm).mul(0.7)), T.float(1.5), nere)
  // Klumpen vänds mot kameran, droppen dras ut längs farten och lappen tumlar
  const kx = skarm(T.float(1), T.float(0)), ky = skarm(T.float(0), T.float(1)), dy = T.vec3(B.x, B.y.add(fall).mul(e).sub(fall), B.z).add(T.vec3(0, 1e-3, 0)).normalize(), dx = T.cross(dy, mot).normalize(), drar = droppe.mul(nere.oneMinus())
  const X = T.mix(T.mix(kx, T.vec3(snurr.cos(), 0, snurr.sin().negate()), lapp), dx, drar), Y = T.mix(T.mix(ky, T.vec3(snurr.sin().mul(lut.sin()), lut.cos(), snurr.cos().mul(lut.sin())), lapp), dy, drar), N0 = T.cross(X, Y).normalize(), N = N0.mul(T.sign(N0.dot(mot).add(1e-4)))
  const qx = g.x.mul(2).sub(1), qy = g.y, px = punkt(d).mul(0.7), kvar = T.smoothstep(1, 0.8, l).mul(T.step(l, 0.999)).mul(T.step(1e-4, t)).mul(T.smoothstep(0.25, 1.4, d)) // krymper bort på slutet, och inget lapptäcke tätt intill linsen
  m.positionNode = p.add(X.mul(qx).mul(C.x.max(px)).add(Y.mul(qy).mul(C.y.max(px))).mul(kvar))
  const vy = (v: Nod): Nod => T.cameraViewMatrix.mul(T.vec4(v, 0)).xyz, q = varm(T.vec2(qx, qy)), r = q.length(), rund = varm(lapp.oneMinus()), hojd = T.float(1).sub(r.mul(r)).max(0.02).sqrt()
  m.normalNode = T.normalize(varm(vy(N)).mul(T.mix(T.float(1), hojd, rund)).add(varm(vy(X)).mul(q.x).add(varm(vy(Y)).mul(q.y)).mul(rund)))
  const v = T.atan(q.y, q.x), fro = varm(C.z.mul(50)), knolig = r.add(v.mul(4).add(fro).sin().mul(0.07)).add(v.mul(7).add(fro.mul(2)).sin().mul(0.05)).add(v.mul(2).add(fro.mul(3)).sin().mul(0.05)), vd = varm(droppe)
  m.opacityNode = T.mix(T.smoothstep(0.96, 0.86, knolig), T.step(q.x.abs(), T.float(1).sub(q.y.max(0)).mul(T.float(1).sub(q.y.min(0).pow(2))).max(0).sqrt()), vd)
  const farg = varm(D.xyz)
  m.colorNode = farg
  m.roughnessNode = T.mix(T.float(0.8), T.float(0.1), vd)
  m.emissiveNode = farg.mul(varm(D.w)).mul(nattdamp) // himlens svaga sken, det följer natten
  if (kval === 'hog') m.mrtNode = T.mrt({ velocity: T.vec2(9, 9) }) // tidsfiltret suddar annars bort små saker som far förbi, se jul/luft.ts
  return m
}

/** Snörök och vattendis. iA plats+född, iB fart+liv, iC storlek från och till, täthet, frö, iD sjunker. */
function tussmaterial(uT: Nod, kval: Kvalitet) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }), A = attr('iA'), B = attr('iB'), C = attr('iC'), D = attr('iD')
  const t = uT.sub(A.w).max(0), l = t.div(B.w).min(1), ut = T.float(1).sub(T.float(1).sub(l).pow(2.4)), broms = T.float(1).sub(t.mul(-3).exp()).div(3)
  const p = A.xyz.add(B.xyz.mul(broms)).add(T.vec3(0.55, 0, 0.22).mul(uVind).mul(t.mul(t).div(t.add(0.8)))).sub(T.vec3(0, D.x.mul(t), 0)), d = p.sub(T.cameraPosition).length(), R = T.mix(C.x, C.y, ut).mul(T.step(l, 0.999)).mul(T.step(1e-4, t))
  m.positionNode = p.add(skarm(g.x.mul(2).sub(1).mul(R), g.y.mul(R)))
  const q = varm(T.vec2(g.x.mul(2).sub(1), g.y)), fro = varm(C.w.mul(40)), r = q.length(), s = q.mul(2.6).add(fro)
  const moln = kval === 'lag' ? s.x.mul(1.7).add(s.y).sin().mul(s.y.mul(2.1).sub(s.x).sin()).mul(0.5) : T.mx_noise_float(s).add(T.mx_noise_float(s.mul(2.3)).mul(0.5))
  const at = varm(l.mul(0.55)), tat = T.smoothstep(at, at.add(0.5), T.float(1).sub(r).mul(1.15).add(moln.mul(0.34).mul(T.smoothstep(1, 0.6, r)))).mul(T.smoothstep(1, 0.75, r))
  m.colorNode = LUFTLJUS.mul(q.y.mul(0.16).add(1.02)) // lite ljusare upptill
  m.opacityNode = tat.mul(varm(C.z.mul(T.smoothstep(0, 0.06, l)).mul(T.float(1).sub(l).pow(0.8)).mul(T.smoothstep(0.5, 1.8, d))))
  return m
}

/** Det som en boll drar efter sig. iA plats+halva bredden, iB fart+täthet. */
function svansmaterial() {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: DoubleSide, forceSinglePass: true }), A = attr('iA'), B = attr('iB'), s = g.x.mul(0.11)
  const p = A.xyz.sub(B.xyz.mul(s)).sub(T.vec3(0, s.mul(s).mul(4.9), 0)), sida = T.cross(B.xyz.add(T.vec3(0, 1e-3, 0)), T.cameraPosition.sub(p)).normalize()
  m.positionNode = p.add(sida.mul(g.y).mul(A.w).mul(T.float(1).sub(g.x.mul(0.75))))
  const q = varm(T.vec2(g.x, g.y))
  m.colorNode = LUFTLJUS.mul(1.05)
  m.opacityNode = T.float(1).sub(q.x).pow(1.4).mul(T.smoothstep(1, 0.35, q.y.abs())).mul(varm(B.w))
  return m
}

const SIKTFORM = { prick: 0, ring: 1, person: 2 } as const
/** Siktbågens prickar och ringen. Alla har en mörk kant, så att de syns lika bra mot snö som mot granen. iA mitten+ljus, iB ena halvaxeln+form, iC andra halvaxeln+vridning. */
function siktmaterial(kval: Kvalitet, skymd: boolean) {
  const m = new MeshBasicNodeMaterial({ alphaTest: 0.5, fog: false, side: DoubleSide, depthWrite: !skymd }), A = attr('iA'), B = attr('iB'), C = attr('iC')
  m.alphaToCoverage = kval !== 'hog'
  if (skymd) m.depthFunc = GreaterDepth
  m.positionNode = A.xyz.add(B.xyz.mul(g.x.mul(2).sub(1))).add(C.xyz.mul(g.y))
  const q = varm(T.vec2(g.x.mul(2).sub(1), g.y)), r = q.length(), form = varm(B.w), v = T.atan(q.y, q.x).add(varm(C.w)), ar = (f: number): Nod => T.step(form.sub(f).abs(), 0.5)
  // Avståndet in från kanten av det som lyser: över 0 = lyser, strax under = mörk kant
  const streck = (a: Nod, mitt: number, halv: number): Nod => T.float(halv).sub(a.sub(mitt).abs()), fjardedel = v.div(Math.PI / 2).fract().sub(0.5).abs().mul(Math.PI / 2).mul(r)
  const ring = T.max(streck(r, 0.87, 0.055), T.float(0.1).sub(r)), person = T.max(streck(r, 0.72, 0.06), T.min(streck(r, 0.72, 0.24), T.float(0.06).sub(fjardedel)))
  const in_ = T.float(0.72).sub(r).mul(ar(0)).add(ring.mul(ar(1))).add(person.mul(ar(2))), kant = T.mix(T.float(0.24), T.float(0.05), T.step(0.5, form)), lyser = T.smoothstep(-0.02, 0.02, in_)
  const gul = T.mix(T.vec3(1.95, 0.98, 0.02), T.vec3(3.2, 2.2, 0.7), uNatt), rod = T.mix(T.vec3(2.5, 0.2, 0.05), T.vec3(3.6, 0.5, 0.2), uNatt)
  m.colorNode = T.mix(T.vec3(0.035, 0.022, 0.012), T.mix(gul, rod, varm(T.step(1, A.w))).mul(varm(A.w.fract().mul(1.25))), lyser).mul(skymd ? T.mix(T.float(0.3), T.float(0.6), T.step(0.5, form)) : 1)
  m.opacityNode = T.smoothstep(kant.negate().sub(0.01), kant.negate().add(0.01), in_)
  if (kval === 'hog') m.mrtNode = T.mrt({ velocity: T.vec2(9, 9) })
  return m
}

/** En kramad boll: rund men knölig, ungefär 1 i radie. */
function snoboll(n: number) {
  const k = new IcosahedronGeometry(1, n), P = k.getAttribute('position')
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), b = 1 + 0.05 * Math.sin(x * 4 + 1) * Math.cos(y * 5) + 0.035 * Math.sin(z * 9 + y * 7) + 0.02 * Math.sin(x * 17 + z * 13); P.setXYZ(i, x * b, y * b, z * b) }
  k.computeVertexNormals()
  return k
}
/** En vattenballong med knuten bakåt (-y). */
const ballong = (n: number) => new LatheGeometry([[0, -1.36], [0.13, -1.34], [0.1, -1.24], [0.07, -1.16], [0.2, -1.06], [0.45, -0.88], [0.72, -0.62], [0.9, -0.28], [0.95, 0.08], [0.87, 0.44], [0.64, 0.76], [0.33, 0.95], [0, 1.01]].map(([x, y]) => new Vector2(x, y)), n)

// Färger, linjära
type Farg = readonly [number, number, number]
const SNO: Farg = [0.93, 0.96, 1], VATTEN: Farg = [0.6, 0.8, 0.94]
export const BALLONGFARG: readonly Farg[] = [[0.86, 0.05, 0.06], [0.97, 0.52, 0.02], [0.03, 0.34, 0.82], [0.1, 0.55, 0.12], [0.9, 0.13, 0.45], [0.36, 0.1, 0.62]]
/** Färgen på det `nr`:te kastet av `av`, så att samma ballong har samma färg i handen och i luften. */
export const ballongfarg = (av: number, nr: number) => BALLONGFARG[(av * 2 + nr * 5) % BALLONGFARG.length]

const MEST_I_LUFTEN = 48, PRICKAR = 46, PUNKTER = 720, TAU = Math.PI * 2, MANGD: Record<Kvalitet, number> = { lag: 0.5, mellan: 0.8, hog: 1 }
const SLAPPER = 0.16 // sekunder det tar för bollen att gå från handen in i sin egen bana

export function skapaKast(ctx: Sammanhang, kamera: PerspectiveCamera): Kast {
  const kval = ctx.kvalitet, arstid: Lage = ctx.lage, jul = arstid === 'jul', mangd = MANGD[kval], uT = T.uniform(0), grupp = new Group(), rnd = slump(4127), stilla = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
  grupp.name = 'kast'
  const bitar = new Ring(Math.round(1100 * mangd), 5), tussar = new Ring(Math.round(200 * mangd), 4), svansar = new Ring(MEST_I_LUFTEN, 2, 6, true), sikten = new Ring(PRICKAR + 1, 3, 1, true)
  const meshar: Mesh[] = [], lagg = (namn: string, geo: BufferGeometry, m: MeshBasicNodeMaterial | MeshStandardNodeMaterial, ordning: number) => {
    const o = new Mesh(geo, m)
    o.name = namn; o.frustumCulled = false; o.renderOrder = ordning; o.matrixAutoUpdate = false
    meshar.push(o); grupp.add(o)
    return o
  }
  lagg('bitar', bitar.geo, bitmaterial(uT, kval), 0).receiveShadow = true
  lagg('svansar', svansar.geo, svansmaterial(), 5)
  lagg('tussar', tussar.geo, tussmaterial(uT, kval), 5)
  lagg('sikte', sikten.geo, siktmaterial(kval, false), 50)
  lagg('sikte bakom', sikten.geo, siktmaterial(kval, true), 51)
  const mat = jul ? new MeshStandardNodeMaterial({ color: new Color(...SNO), roughness: 0.9 }) : new MeshStandardNodeMaterial({ roughness: 0.16 })
  if (jul) mat.emissiveNode = (T.vec3(0.1, 0.115, 0.15) as Nod).mul(nattdamp).mul(uNatt)
  if (kval === 'hog') mat.mrtNode = T.mrt({ velocity: T.vec2(9, 9) })
  const bollnat = jul ? snoboll(kval === 'lag' ? 2 : 3) : ballong(kval === 'lag' ? 12 : 20), bollar = new InstancedMesh(bollnat, mat, MEST_I_LUFTEN), radie = MATT.boll[arstid], _f = new Color()
  bollar.name = 'bollar'; bollar.frustumCulled = false; bollar.castShadow = kval !== 'lag'; bollar.count = 0
  for (let i = 0; i < MEST_I_LUFTEN; i++) { bollar.setMatrixAt(i, new Matrix4()); if (!jul) bollar.setColorAt(i, _f.setRGB(...BALLONGFARG[0])) }
  bollar.instanceMatrix.setUsage(DynamicDrawUsage); bollar.instanceColor?.setUsage(DynamicDrawUsage)
  grupp.add(bollar)

  let tid = 0, sikte = true, hand: Kast['hand'] = null, syns = 0
  const ro = () => rnd() * 2 - 1
  /** Höjden i världen. Marken under det som flyger jämnas ut, annars skulle bollen gå upp och ner över plogvallarna. */
  const upp = (x: number, z: number, h: number) => {
    const y = yta(x, z, arstid), s = Math.min(1, h / 0.9)
    return h + (s <= 0.02 ? y : y + ((yta(x + 0.7, z, arstid) + yta(x - 0.7, z, arstid) + yta(x, z + 0.7, arstid) + yta(x, z - 0.7, arstid)) / 4 - y) * s)
  }

  // Föda -----------------------------------------------------------------------------------------------
  /** `b`, `h` = halva måtten, `mark` = markens höjd där. Räknar ut när biten är nere. `sen` = sekunder tills den släpper. */
  function nyBit(form: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, liv: number, b: number, h: number, f: Farg, motstand: number, mark: number, sen = 0) {
    const o = bitar.ny(tid + sen + liv), d = bitar.d, k = 0.85 + rnd() * 0.3, hojd = Math.max(0, y - mark - 0.012), vt = 9.8 / motstand
    let a = 0, c = liv + 1
    for (let i = 0; i < 12; i++) { const t = (a + c) / 2; if (hojd + ((vy + vt) * (1 - Math.exp(-motstand * t))) / motstand - vt * t > 0) a = t; else c = t }
    d[o] = x; d[o + 1] = mark + 0.012 + hojd; d[o + 2] = z; d[o + 3] = tid + sen
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = liv
    d[o + 8] = b; d[o + 9] = h; d[o + 10] = rnd(); d[o + 11] = form
    d[o + 12] = f[0] * k; d[o + 13] = f[1] * k; d[o + 14] = f[2] * k; d[o + 15] = form === FORM.lapp ? 0.04 : 0.14
    d[o + 16] = motstand; d[o + 17] = c; d[o + 18] = ro() * 14
  }
  function nyTuss(x: number, y: number, z: number, vx: number, vy: number, vz: number, liv: number, r0: number, r1: number, tat: number, sjunker = 0, sen = 0) {
    const o = tussar.ny(tid + sen + liv), d = tussar.d
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = tid + sen; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = liv
    d[o + 8] = r0; d[o + 9] = r1; d[o + 10] = tat; d[o + 11] = rnd(); d[o + 12] = sjunker
  }
  /** Lösa klumpar, eller droppar på sommaren. */
  const smula = (x: number, y: number, z: number, vx: number, vy: number, vz: number, mark: number, stor: number, liv: number, sen = 0) => {
    const k = 0.006 + 0.027 * stor * rnd() ** 1.9
    if (jul) nyBit(FORM.klump, x, y, z, vx, vy, vz, liv, k, k * (0.8 + 0.3 * rnd()), SNO, 1.1, mark, sen); else nyBit(FORM.droppe, x, y, z, vx, vy, vz, liv, 0.004 + k * 0.38, 0.01 + k * 1.05, VATTEN, 0.5, mark, sen)
  }

  /** En boll som spricker mot något med normalen (nx, ny, nz). Det mesta studsar ut från ytan, resten följer med längs den åt det håll bollen flög. */
  function small(h: { x: number; y: number; z: number; vx: number; vy: number; vz: number }, nx: number, ny: number, nz: number, kraft: number, farg: Farg) {
    const y = upp(h.x, h.z, h.y), mark = yta(h.x, h.z, arstid), x = h.x + nx * 0.05, z = h.z + nz * 0.05, y0 = Math.max(mark + 0.03, y + ny * 0.05), fart = Math.min(16, Math.hypot(h.vx, h.vy, h.vz)), in_ = h.vx * nx + h.vy * ny + h.vz * nz, lx = (h.vx - nx * in_) * 0.3, ly = (h.vy - ny * in_) * 0.16, lz = (h.vz - nz * in_) * 0.3
    const n = Math.round((jul ? 74 : 96) * kraft * mangd)
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, c = ro(), s = Math.sqrt(1 - c * c), ut = (0.06 + 0.2 * rnd() * rnd()) * fart, sprid = (0.05 + 0.16 * rnd()) * fart
      smula(x + ro() * 0.07, y0 + ro() * 0.06, z + ro() * 0.07, nx * ut + Math.cos(a) * s * sprid + lx, ny * ut + c * sprid + ly + 0.5 + rnd(), nz * ut + Math.sin(a) * s * sprid + lz, mark, 1, 0.55 + rnd() * 0.75)
    }
    if (jul) for (let i = 0; i < 3; i++) { const k = 0.022 + 0.022 * rnd(); nyBit(FORM.klump, x, y0, z, nx * 1.4 + lx + ro() * 1.3, ny * 1.2 + 0.8 + rnd() * 1.4, nz * 1.4 + lz + ro() * 1.3, 1.2 + rnd() * 0.8, k, k * 0.85, SNO, 0.5, mark) }
    else for (let i = 0; i < 5; i++) nyBit(FORM.lapp, x, y0, z, nx * 1.6 + ro() * 2.2, ny + 1 + rnd() * 1.8, nz * 1.6 + ro() * 2.2, 1.6 + rnd(), 0.016 + 0.02 * rnd(), 0.02 + 0.026 * rnd(), farg, 2.4, mark)
    const m = Math.max(2, Math.round((jul ? 7 : 4) * kraft * mangd))
    for (let i = 0; i < m; i++) nyTuss(x, y0, z, nx * (0.5 + rnd() * 1.6) + lx * 0.5 + ro() * 0.9, ny * (0.5 + rnd()) + 0.3 + ro() * 0.6, nz * (0.5 + rnd() * 1.6) + lz * 0.5 + ro() * 0.9, 0.32 + rnd() * (jul ? 0.5 : 0.35), 0.05, (jul ? 0.27 : 0.24) * (0.7 + rnd() * 0.7) * (0.7 + 0.3 * kraft), jul ? 0.4 : 0.11, 0.15)
  }
  /** Det rasslar till i granen: snö släpper från grenarna och faller en stund efteråt. På ett kalt träd kommer bara lite. */
  function rasslar(x: number, y: number, z: number, nx: number, nz: number, mark: number, stor: boolean) {
    if (!jul) return
    const n = Math.round((stor ? 90 : 12) * mangd), r = stor ? 0.6 : 0.35
    if (stor) { x += nx * 0.35; z += nz * 0.35 } // utanför de yttersta kvistarna, där det syns
    for (let i = 0; i < n; i++) smula(x + ro() * r, y + (stor ? -0.3 + rnd() * 1.1 : 0.4 + rnd() * 1.2), z + ro() * r, ro() * 0.3, -0.2 * rnd(), ro() * 0.3, mark, stor ? 1.8 : 1.1, 0.9 + rnd() * 0.8, rnd() * rnd() * 0.9)
    for (let i = 0, m = Math.round((stor ? 7 : 1) * mangd); i < m; i++) nyTuss(x + ro() * r, y + rnd() * 0.7, z + ro() * r, 0, 0, 0, 1.1 + rnd() * 0.6, 0.12, 0.42, 0.24, 0.8, rnd() * 0.6)
  }

  // Händelserna ------------------------------------------------------------------------------------------
  const _n = new Vector3()
  /** Ytans riktning där bollen träffade en bit av en mur: den sida av lådan som är närmast. */
  function bitnormal(f: Falt, liv: Float32Array | null, x: number, y: number, z: number, vx: number, vz: number, id = -1) {
    let bast = id, d = 9
    if (id < 0) for (let i = 0; i < f.bitar.length; i++) { if (liv && liv[i] < 0.02) continue; const b = f.bitar[i], q = Math.hypot(b.x - x, (b.y - y) * 1.5, b.z - z); if (q < d) { d = q; bast = i } }
    const b = f.bitar[bast]
    if (!b) return _n.set(0, 1, 0)
    const S = Math.sin(b.rikt), C = Math.cos(b.rikt), dx = x - b.x, dz = z - b.z, fram = (dx * S + dz * C) / (b.d / 2), sid = (dx * C - dz * S) / (b.b / 2), hogt = (y - b.y) / (b.h / 2)
    if (hogt > Math.abs(fram) && hogt > Math.abs(sid) && hogt > 0.9) return _n.set(0, 1, 0)
    if (Math.abs(sid) > Math.abs(fram) * 1.05) _n.set(C * Math.sign(sid), 0, -S * Math.sign(sid)); else _n.set(S * Math.sign(fram || 1), 0, C * Math.sign(fram || 1))
    return _n.x * vx + _n.z * vz > 0 ? _n.negate() : _n // alltid mot den som kastade
  }
  const narmast = (f: Falt, x: number, z: number) => { let b = f.hinder[0], d = 1e9; for (const h of f.hinder) { const q = Math.hypot(h.x - x, h.z - z) - h.r; if (q < d) { d = q; b = h } } return b }
  const farg = (m: Match, av: number) => ballongfarg(av, Math.max(0, (m.spelare[av]?.kast ?? 1) - 1))

  function handelse(m: Match, h: Handelse) {
    switch (h.typ) {
      case 'kast': if (jul) for (let i = 0; i < 5; i++) { const s = m.spelare[h.av], y = upp(h.x, h.z, h.y); smula(h.x + ro() * 0.05, y, h.z + ro() * 0.05, Math.sin(s.rikt) * (1 + 2 * rnd()) + ro() * 0.5, rnd(), Math.cos(s.rikt) * (1 + 2 * rnd()) + ro() * 0.5, y - h.y, 0.5, 0.7) } return
      case 'traff': { const l = Math.hypot(h.vx, h.vz) || 1; small(h, -h.vx / l, 0.15, -h.vz / l, h.nersnoad ? 1.6 : 1.15, farg(m, h.av)); return }
      case 'murtraff': {
        bitnormal(m.falt, null, h.x, h.y, h.z, h.vx, h.vz, h.bit)
        small(h, _n.x, _n.y, _n.z, h.rasade.length ? 1.3 : 0.95, farg(m, h.av))
        for (const id of h.rasade) { const b = m.falt.bitar[id], y = upp(b.x, b.z, b.y), mark = yta(b.x, b.z, arstid); if (jul) { for (let i = 0, n = Math.round(22 * mangd); i < n; i++) smula(b.x + ro() * 0.25, y + ro() * 0.15, b.z + ro() * 0.25, _n.x * rnd() * -0.9 + ro() * 0.9, 0.6 * rnd(), _n.z * rnd() * -0.9 + ro() * 0.9, mark, 1.9, 0.9 + rnd() * 0.8) } for (let i = 0; i < 3; i++) nyTuss(b.x + ro() * 0.2, mark + 0.15 + rnd() * 0.3, b.z + ro() * 0.2, ro() * 0.9, 0.3, ro() * 0.9, 0.6 + rnd() * 0.5, 0.14, 0.45, jul ? 0.36 : 0.12, 0.1, 0.1 * i) }
        return
      }
      case 'miss': {
        const l = Math.hypot(h.vx, h.vz) || 1
        if (h.mot === 'mark') return small(h, -h.vx / l * 0.2, 0.95, -h.vz / l * 0.2, 0.85, farg(m, h.av))
        if (h.mot === 'hinder') {
          const o = narmast(m.falt, h.x, h.z), d = Math.hypot(h.x - o.x, h.z - o.z) || 1
          small(h, (h.x - o.x) / d, 0.1, (h.z - o.z) / d, 0.9, farg(m, h.av))
          if (o.slag !== 'annat') rasslar(h.x, upp(h.x, h.z, h.y), h.z, (h.x - o.x) / d, (h.z - o.z) / d, yta(h.x, h.z, arstid), o.slag === 'gran')
          return
        }
        if (h.mot === 'sigge') { const s = m.sigge, dx = h.x - s.x, dz = h.z - s.z, dy = h.y - 0.2, d = Math.hypot(dx, dy, dz) || 1; return small(h, dx / d, dy / d, dz / d, 0.9, farg(m, h.av)) }
        return small(h, -h.vx / l, 0.2, -h.vz / l, 0.8, farg(m, h.av))
      }
      case 'gjord': case 'lagad': { const s = m.spelare[h.av], b = h.typ === 'lagad' ? m.falt.bitar[h.bit] : null, x = b ? b.x : s.x + Math.sin(s.rikt) * 0.5, z = b ? b.z : s.z + Math.cos(s.rikt) * 0.5, mark = yta(x, z, arstid); for (let i = 0; i < 9; i++) smula(x + ro() * 0.15, mark + (b ? b.y + b.h / 2 : 0.35), z + ro() * 0.15, ro() * 0.9, 0.6 + rnd(), ro() * 0.9, mark, 0.6, 0.7); return }
      case 'lastare': if (h.gor === 'lagger') { const d = m.falt.murar.find((q) => q.besok === h.besok); if (d) for (let i = 0; i < 10; i++) { const x = d.x + ro() * 1.1, z = d.z + ro() * 1.1, y = yta(x, z, arstid); nyTuss(x, y + 0.3 + rnd() * 0.6, z, ro() * 1.2, 0.5, ro() * 1.2, 1.2 + rnd() * 0.7, 0.25, 0.8, jul ? 0.45 : 0.1, 0.1); smula(x, y + 0.6, z, ro() * 1.5, 1 + rnd(), ro() * 1.5, y, 2, 1) } }
    }
  }

  // Bollarna --------------------------------------------------------------------------------------------
  const PLATSER = 64, slotid = new Int32Array(PLATSER).fill(-1), slotnr = new Int32Array(PLATSER), ur = new Float32Array(PLATSER * 3), spiller = new Float32Array(PLATSER), senast = new Float32Array(24), harhand = new Uint8Array(8)
  const _v = new Vector3(), _p = new Vector3(), _s = new Vector3(), _q = new Quaternion(), _r = new Quaternion(), _m = new Matrix4(), UPP = new Vector3(0, 1, 0), _a = new Vector3()
  /** Var spelaren håller bollen, i världen. Utan figur räknas det ut ur måtten. */
  function handen(s: Spelare, bak: number, ut: Vector3) {
    if (hand?.(s.id, ut)) return true
    const S = Math.sin(s.rikt), C = Math.cos(s.rikt), H = MATT.hand, x = s.x - s.vx * bak + S * H.fram - C * H.hoger, z = s.z - s.vz * bak + C * H.fram + S * H.hoger
    ut.set(x, upp(x, z, H.upp), z)
    return false
  }
  function ritaBollar(m: Match, dt: number, bak: number) {
    for (let i = 0; i < m.spelare.length && i < 8; i++) { const s = m.spelare[i]; if (s.spann > 0) { harhand[i] = +handen(s, bak, _v); _v.toArray(senast, i * 3) } }
    let n = 0, ns = 0
    const d = svansar.d
    for (let i = 0; i < m.bollar.length && n < MEST_I_LUFTEN; i++) {
      const b: Boll = m.bollar[i], x = b.x - b.vx * bak, z = b.z - b.vz * bak, k = b.id % PLATSER
      _p.set(x, upp(x, z, b.y - b.vy * bak), z)
      if (slotid[k] !== b.id) {
        slotid[k] = b.id; slotnr[k] = Math.max(0, (m.spelare[b.av]?.kast ?? 1) - 1); spiller[k] = 0
        // Bollen lämnar handen där figuren håller den, och glider in i reglernas bana
        const o = b.av * 3, ok = b.av < 8 && harhand[b.av] && b.alder < 0.1, dx = senast[o] - _p.x, dy = senast[o + 1] - _p.y, dz = senast[o + 2] - _p.z, nara = ok && dx * dx + dy * dy + dz * dz < 1.5
        ur[k * 3] = nara ? dx : 0; ur[k * 3 + 1] = nara ? dy : 0; ur[k * 3 + 2] = nara ? dz : 0
      }
      const kvar = Math.max(0, 1 - Math.max(0, b.alder - bak) / SLAPPER), u = kvar * kvar
      _p.x += ur[k * 3] * u; _p.y += ur[k * 3 + 1] * u; _p.z += ur[k * 3 + 2] * u
      const f = Math.hypot(b.vx, b.vy, b.vz) || 1
      _v.set(b.vx / f, b.vy / f, b.vz / f)
      if (jul) { _a.set(Math.sin(b.id * 2.4), 0.3, Math.cos(b.id * 1.7)).normalize(); _q.setFromAxisAngle(_a, b.alder * 11 + b.id); _s.setScalar(radie) }
      else { const guppar = 1 + 0.11 * Math.sin(b.alder * 27 + b.id) * Math.exp(-b.alder * 1.6); _q.setFromUnitVectors(UPP, _v).multiply(_r.setFromAxisAngle(UPP, b.alder * 5)); _s.set(radie * guppar, radie * (2 - guppar) * 1.05, radie * guppar); bollar.setColorAt(n, _f.setRGB(...ballongfarg(b.av, slotnr[k]))) }
      bollar.setMatrixAt(n++, _m.compose(_p, _q, _s))
      const o = ns++ * 8, langt = _p.distanceTo(kamera.position)
      d[o] = _p.x; d[o + 1] = _p.y; d[o + 2] = _p.z; d[o + 3] = radie * 0.9; d[o + 4] = b.vx; d[o + 5] = b.vy; d[o + 6] = b.vz; d[o + 7] = (jul ? 0.5 : 0.2) * Math.min(1, b.alder * 8)
      // Smulor som lossnar på vägen
      if (langt > 30 || dt <= 0) continue
      for (spiller[k] += dt * (jul ? 52 : 16) * mangd; spiller[k] >= 1; spiller[k]--) { const t = rnd() * dt; smula(_p.x - b.vx * t + ro() * 0.04, _p.y - b.vy * t + ro() * 0.04, _p.z - b.vz * t + ro() * 0.04, b.vx * 0.3 + ro() * 0.35, b.vy * 0.3 + ro() * 0.35, b.vz * 0.3 + ro() * 0.35, _p.y - 2, 0.55, 0.3 + rnd() * 0.3) }
    }
    bollar.count = n
    if (n) { bollar.instanceMatrix.needsUpdate = true; if (bollar.instanceColor) bollar.instanceColor.needsUpdate = true }
    svansar.visa(ns)
  }

  // Siktet ----------------------------------------------------------------------------------------------
  const P = new Float32Array(PUNKTER * 3), langd = new Float32Array(PUNKTER), _x = new Vector3(), _y = new Vector3(), _hx = new Vector3(), _hy = new Vector3(), riktn = new Vector3(0, 1, 0)
  let forraslag = ''
  function satt(i: number, p: Vector3, x: Vector3, y: Vector3, stor: number, form: number, ljus: number, rod: boolean, vrid = 0) {
    const o = i * 12, d = sikten.d
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = Math.min(0.99, ljus * 0.8) + (rod ? 1 : 0)
    d[o + 4] = x.x * stor; d[o + 5] = x.y * stor; d[o + 6] = x.z * stor; d[o + 7] = form
    d[o + 8] = y.x * stor; d[o + 9] = y.y * stor; d[o + 10] = y.z * stor; d[o + 11] = vrid
  }
  function ritaSikte(m: Match, s: Spelare, b: Siktbana, bak: number, dt: number) {
    const n = Math.min(b.antal, PUNKTER), ox = s.vx * bak, oz = s.vz * bak, fot = punktmatt(), pekar = b.mal.slag === 'spelare', lugn = stilla?.matches ?? false
    if (n < 2) return sikten.visa(0)
    handen(s, bak, _v)
    for (let i = 0; i < n; i++) {
      const u = (1 - i / (n - 1)) ** 2, x = b.punkter[i * 3] - ox, z = b.punkter[i * 3 + 2] - oz
      P[i * 3] = x; P[i * 3 + 1] = upp(x, z, b.punkter[i * 3 + 1]); P[i * 3 + 2] = z
      if (!i) _a.set(_v.x - P[0], _v.y - P[1], _v.z - P[2])
      P[i * 3] += _a.x * u; P[i * 3 + 1] += _a.y * u; P[i * 3 + 2] += _a.z * u
      langd[i] = i ? langd[i - 1] + Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2], P[i * 3 + 2] - P[i * 3 - 1]) : 0
    }
    const L = langd[n - 1], fran = 0.3, till = L - (pekar ? 0.3 : 0.16), antal = Math.max(1, Math.min(PRICKAR, Math.round((till - fran) / 0.42)))
    _hx.setFromMatrixColumn(kamera.matrixWorld, 0); _hy.setFromMatrixColumn(kamera.matrixWorld, 1)
    syns = Math.min(1, syns + dt * 9)
    let j = 1, k = 0
    for (let i = 0; i < antal; i++) {
      const t = (i + 0.5) / antal, l = fran + (till - fran) * t ** 1.35 // tätast vid handen, där de är störst i bilden
      if (till <= fran) break
      while (j < n - 1 && langd[j] < l) j++
      const u = Math.min(1, Math.max(0, (l - langd[j - 1]) / (langd[j] - langd[j - 1] || 1))), a = j * 3 - 3, c = j * 3
      _p.set(P[a] + (P[c] - P[a]) * u, P[a + 1] + (P[c + 1] - P[a + 1]) * u, P[a + 2] + (P[c + 2] - P[a + 2]) * u)
      // En våg av ljus som går mot målet
      const vag = lugn ? 0.5 : Math.max(0, Math.sin((l - tid * 9) * 0.9)) ** 4
      satt(k++, _p, _hx, _hy, Math.max(0.026 + 0.018 * t, _p.distanceTo(kamera.position) * fot * 3.7) * (1 + 0.22 * vag) * syns, SIKTFORM.prick, 0.72 + 0.28 * vag, pekar)
    }
    // Ringen ligger mot marken eller muren. Mot en spelare vänder den sig mot den som siktar
    const q = b.mal, e = (n - 1) * 3, vx = P[e] - P[e - 3], vz = P[e + 2] - P[e - 1]
    if (pekar) _n.setFromMatrixColumn(kamera.matrixWorld, 2)
    else if (q.slag === 'mur') bitnormal(m.falt, m.liv, q.x, q.y, q.z, vx, vz)
    else if (q.slag === 'hinder') { const o = narmast(m.falt, q.x, q.z); _n.set(q.x - o.x, 0, q.z - o.z).normalize() }
    else _n.set(upp(q.x - 0.3, q.z, 0) - upp(q.x + 0.3, q.z, 0), 0.6, upp(q.x, q.z - 0.3, 0) - upp(q.x, q.z + 0.3, 0)).normalize()
    _p.set(P[e], P[e + 1], P[e + 2])
    const bort = _p.distanceTo(kamera.position), stor = Math.max(pekar ? 0.46 : 0.34, bort * fot * (pekar ? 28 : 27)) * (0.55 + 0.45 * syns)
    // Långt bort ser en ring på marken ut som ett streck. Där reser den sig lite mot den som siktar
    const res = q.slag === 'mark' ? 0.42 * Math.min(1, Math.max(0, (bort - 5) / 9)) : 0
    if (res) _n.addScaledVector(_v.copy(kamera.position).sub(_p).setY(0).normalize(), res).normalize()
    if (q.slag !== forraslag || syns < 0.2) riktn.copy(_n); else riktn.lerp(_n, 1 - Math.exp(-22 * dt)).normalize()
    forraslag = q.slag
    _x.set(Math.cos(s.rikt), 0, -Math.sin(s.rikt)); _x.addScaledVector(riktn, -_x.dot(riktn)).normalize()
    _y.crossVectors(riktn, _x)
    if (q.slag === 'mark') _p.y = upp(q.x, q.z, 0) + stor * res * 0.85
    if (pekar) {
      // Runt kroppen, inte där bollen nuddar den
      let b: Spelare | null = null, d = 1.2
      for (const o of m.spelare) { const l = Math.hypot(o.x - q.x, o.z - q.z); if (o !== s && l < d) { d = l; b = o } }
      if (b) { _p.x = b.x - b.vx * bak; _p.z = b.z - b.vz * bak }
    }
    _p.addScaledVector(riktn, pekar ? 0.45 : 0.05)
    satt(k++, _p, _x, _y, stor * (pekar && !lugn ? 1 + 0.06 * Math.sin(tid * 9) : 1), pekar ? SIKTFORM.person : SIKTFORM.ring, 1, pekar, pekar ? Math.PI / 4 + (lugn ? 0 : tid * 0.9) : 0)
    sikten.visa(k)
  }
  /** Meter per bildpunkt en meter bort, räknat på en bild som är 720 punkter hög: prickarna är lika stora del av bilden på en liten telefon. */
  const punktmatt = () => (2 * Math.tan((kamera.fov * Math.PI) / 360)) / 720

  /** Snön som sparkas upp av den som springer. Andedräkten hör till figurerna (folk.ts). */
  const ror = new Float32Array(8)
  function fotterna(m: Match, dt: number) {
    if (!jul || dt <= 0) return
    for (let i = 0; i < m.spelare.length && i < 8; i++) {
      const s = m.spelare[i], langt = Math.hypot(s.x - kamera.position.x, s.z - kamera.position.z), fart = Math.hypot(s.vx, s.vz)
      if (fart < 2 || langt > 13) continue
      const mark = yta(s.x, s.z, arstid)
      for (ror[i] += dt * fart * 2.6 * mangd; ror[i] >= 1; ror[i]--) smula(s.x + ro() * 0.14 - s.vx * 0.05, mark + 0.05, s.z + ro() * 0.14 - s.vz * 0.05, -s.vx * 0.15 + ro() * 0.5, 0.7 + rnd() * 1.3, -s.vz * 0.15 + ro() * 0.5, mark, 0.7, 0.6)
    }
  }
  let klocka = -1e9
  return {
    grupp,
    get hand() { return hand }, set hand(v) { hand = v },
    get sikte() { return sikte }, set sikte(v) { sikte = v },
    uppdatera(m, handelser, dt, alfa) {
      const bak = (1 - alfa) * STEG, s = m.spelare[0]
      if (m.tid < klocka) { slotid.fill(-1); harhand.fill(0) } // en ny match
      klocka = m.tid
      uT.value = tid += dt
      for (let i = 0; i < handelser.length; i++) handelse(m, handelser[i])
      ritaBollar(m, dt, bak)
      fotterna(m, dt)
      const b = sikte && s && m.fas !== 'slut' ? m.siktbana(s.id) : null
      if (b) ritaSikte(m, s, b, bak, dt); else { syns = 0; sikten.visa(0) }
      bitar.skicka(tid); tussar.skicka(tid)
    },
    kasta() { grupp.removeFromParent(); for (const o of meshar) { o.geometry.dispose(); (o.material as MeshBasicNodeMaterial).dispose() } bollnat.dispose(); mat.dispose(); bollar.dispose() }
  }
}
