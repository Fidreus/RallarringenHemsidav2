/**
 * Rök, damm, snö, gnistor, eld, spår och konfetti. Sex ritanrop på lag och mellan, sju på hög.
 * Varje bit räknas ut i vertexshadern ur sin födelse (plats, fart, tid). Processorn skriver bara när något föds, i ringar
 * som återanvänds, så det skapas inget skräp medan man kör.
 */
import {
  AddEquation, BufferGeometry, CustomBlending, DataTexture, DoubleSide, Float32BufferAttribute, Group, InstancedBufferGeometry,
  InstancedInterleavedBuffer, InterleavedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial,
  OneFactor, OneMinusSrcAlphaFactor, RGBAFormat, SrcColorFactor, UnsignedByteType, ZeroFactor, type Camera, type NodeBuilder
} from 'three/webgpu'
import * as TSL from 'three/tsl'
import { SOL } from '../../../varld/ljus'
import { nattdamp, uMidnatt, uNatt, uVind } from '../../../varld/miljo'
import { solriktning } from '../../../varld/plats'
import { slump } from '../../../varld/slump'
import type { Kvalitet, Lage } from '../../../varld/typer'
import { STEG, type Bana, type Bilddel, type Handelse, type Kart, type Lopp } from '../typer'
import { FASTEN } from './kart'
import { markVid } from './niva'
import { snodjup } from './snodjup'

const T = TSL as any // eslint-disable-line -- samma som i mark/brus.ts: läsbara uttryck, kontrolleras när shadern byggs
type Nod = any // eslint-disable-line

export interface EffektVal {
  kvalitet: Kvalitet
  arstid: Lage
  kamera: Camera
  /** Den kart som får fartstreck och störst konfetti. */
  spelare?: number
  /** Mindre rörelse: inga fartstreck. */
  lugn?: boolean
}
export interface Effekter extends Bilddel {
  grupp: Group
  spelare: number
  lugn: boolean
  /** Tar bort allt som syns, till exempel när ett nytt lopp börjar. */
  rensa(): void
  /** Hur många ritanrop som används just nu, och hur många bitar som lever. För mätning. */
  readonly antal: { anrop: number; moln: number; bitar: number; gnistor: number; spar: number }
}

// Byggstenar ------------------------------------------------------------------------------------------

/** Rutnät: x 0..1, y -1..1. */
function nat(nu: number, nv: number) {
  const p: number[] = [], i: number[] = []
  for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) p.push(a / nu, (b / nv) * 2 - 1, 0)
  for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) { const q = b * (nu + 1) + a; i.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1) }
  return geometri(p, i)
}
function geometri(p: number[], i: number[]) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new Float32BufferAttribute(p.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3))
  g.setIndex(i)
  return g
}

const FALT = ['iA', 'iB', 'iC', 'iD', 'iE']
/** En ring av bitar. `ny` ger platsen att skriva på, den äldsta skrivs över. Bufferten är inte DynamicDrawUsage: då skickar three hela ringen till grafikkortet varje bild. */
class Ring {
  readonly d: Float32Array
  readonly geo = new InstancedBufferGeometry()
  readonly #buf: InstancedInterleavedBuffer
  readonly #delar = [{ start: 0, count: 0 }, { start: 0, count: 0 }]
  readonly bredd: number
  #nasta = 0
  #fran = 0
  #nya = 0 //  skrivna men kanske inte uppladdade, räknat från #fran
  #sant = 0 // hur många av dem som ligger i kön till grafikkortet
  #dod = -1 // när den sista biten är slut

  constructor(readonly n: number, bas: BufferGeometry, falt: number) {
    this.bredd = falt * 4
    this.d = new Float32Array(n * this.bredd)
    this.#buf = new InstancedInterleavedBuffer(this.d, this.bredd, 1)
    this.geo.index = bas.index
    for (const k of Object.keys(bas.attributes)) this.geo.setAttribute(k, bas.attributes[k])
    for (let k = 0; k < falt; k++) this.geo.setAttribute(FALT[k], new InterleavedBufferAttribute(this.#buf, 4, k * 4))
    this.geo.instanceCount = 0
    this.tom()
  }
  ny(dod: number) {
    const i = this.#nasta
    this.#nya++
    this.#nasta = (i + 1) % this.n
    if (dod > this.#dod) this.#dod = dod
    return i * this.bredd
  }
  /** Laddar upp det som skrivits. Lever inget ritas inget. */
  skicka(tid: number) {
    this.geo.instanceCount = tid < this.#dod ? this.n : 0
    const b = this.bredd, r = this.#buf.updateRanges
    // Kön töms av renderaren. Är den tom kom förra omgången fram, annars skickas den igen (bilden kan ha hoppats över).
    if (!r.length && this.#sant) { this.#fran = (this.#fran + this.#sant) % this.n; this.#nya -= this.#sant }
    this.#sant = this.#nya
    if (!this.#nya) return
    r.length = 0
    const [x, y] = this.#delar, antal = Math.min(this.#nya, this.n), forst = Math.min(antal, this.n - this.#fran)
    x.start = this.#fran * b; x.count = forst * b
    r.push(x)
    if (antal > forst) { y.start = 0; y.count = (antal - forst) * b; r.push(y) }
    this.#buf.needsUpdate = true
  }
  /** Alla bitar blir födda för länge sedan. Fälten iA.w (född) och iB.w (liv) gäller i alla ringar. */
  tom() {
    for (let i = 0; i < this.n; i++) { this.d.fill(0, i * this.bredd, (i + 1) * this.bredd); this.d[i * this.bredd + 3] = -1e4; this.d[i * this.bredd + 7] = 1e-3 }
    this.#nasta = this.#fran = this.#sant = 0
    this.#nya = this.n // hela ringen ska upp på nytt
    this.#dod = -1
  }
  /** Börjar om från början, för det som skrivs om varje bild. */
  borja() { this.#nasta = this.#fran = this.#nya = this.#sant = 0 }
  get levande() { return this.geo.instanceCount }
}

/** Fyra molntussar i en bild: täthet i rött, lutning i grönt och blått. Egen, räknad ur hoplagda klot. */
function molnbild() {
  const M = 128, d = new Uint8Array(M * M * 4 * 4), h = new Float32Array(M * M), bredd = M * 2
  for (let v = 0; v < 4; v++) {
    const r = slump(71 + v * 13), klot: number[] = [0, 0, 0.52]
    for (const [antal, ut, stor] of [[8, 0.36, 0.34], [15, 0.6, 0.2], [18, 0.7, 0.13]]) for (let k = 0; k < antal; k++) { const a = ((k + r() * 0.8) / antal) * Math.PI * 2, u = ut * (0.82 + r() * 0.3); klot.push(Math.cos(a) * u, Math.sin(a) * u, stor * (0.75 + r() * 0.5)) }
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
      const px = ((x + 0.5) / M) * 2 - 1, py = ((y + 0.5) / M) * 2 - 1
      let s = 0
      for (let k = 0; k < klot.length; k += 3) { const a = px - klot[k], b = py - klot[k + 1], c = klot[k + 2], q = 1 - (a * a + b * b) / (c * c); if (q > 0) { const t = Math.sqrt(q) * c * (0.6 + 0.4 * q); s += t * t * t * t } } // mjuk sammanslagning
      h[y * M + x] = Math.sqrt(Math.sqrt(s))
    }
    const las = (x: number, y: number) => h[Math.min(M - 1, Math.max(0, y)) * M + Math.min(M - 1, Math.max(0, x))]
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
      const k = ((y + (v >> 1) * M) * bredd + x + (v & 1) * M) * 4, gx = (las(x - 2, y) - las(x + 2, y)) * M * 0.125, gy = (las(x, y - 2) - las(x, y + 2)) * M * 0.125, l = Math.hypot(gx, gy, 0.8)
      d[k] = Math.min(255, h[y * M + x] * 400)
      d[k + 1] = 127.5 + (gx / l) * 127; d[k + 2] = 127.5 + (gy / l) * 127; d[k + 3] = 255
    }
  }
  const t = new DataTexture(d, bredd, bredd, RGBAFormat, UnsignedByteType)
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

const attr = (n: string): Nod => T.attribute(n, 'vec4')
const varm = (x: Nod): Nod => T.varying(x)
const g: Nod = T.positionGeometry
/** Rakt mot kameran: vektor i världen ur sidled och höjdled på skärmen. */
const skarm = (x: Nod, y: Nod): Nod => T.cameraWorldMatrix.mul(T.vec4(x, y, 0, 0)).xyz
/** Meter per bildpunkt vid avståndet d. */
const punkt = (d: Nod): Nod => d.mul(2).div(T.cameraProjectionMatrix.mul(T.vec4(0, 1, 0, 0)).y.mul(T.screenSize.y))
/** Förkortad väg med luftmotstånd k efter tiden t. */
const bana = (v: Nod, k: Nod, t: Nod): Nod => v.mul(T.float(1).sub(k.mul(t).negate().exp()).div(k))

/** Himmelsljus och solljus på det som svävar. På nyår mörknar det med natten och får färg av raketerna, och kartarnas lyktor lägger på lite varmt. */
const HIMMEL: Nod = T.mix(T.vec3(0.42, 0.47, 0.54), T.vec3(0.25, 0.32, 0.5), uNatt).mul(nattdamp).add(T.vec3(0.035, 0.02, 0).mul(uMidnatt))
const SOLSKEN: Nod = T.mix(T.vec3(0.95, 0.86, 0.72), T.vec3(0.05, 0.035, 0.03), uNatt).mul(nattdamp)

/** Färdigt gångrat med täckningen. Täckning 0 lägger ljus till det som finns bakom, täckning 1 skymmer det. */
const forgangrad = <M extends MeshBasicNodeMaterial>(m: M) => { m.transparent = true; m.depthWrite = false; m.fog = false; m.side = DoubleSide; m.forceSinglePass = true; m.blending = CustomBlending; m.blendEquation = AddEquation; m.blendSrc = OneFactor; m.blendDst = OneMinusSrcAlphaFactor; return m }

// De fem materialen ------------------------------------------------------------------------------------

/** Rök, damm, snörök och ånga. iA plats+född, iB fart+liv, iC storlek från/till, täthet, frö, iD färg+lyft, iE mark, motstånd. */
function molnmaterial(uT: Nod, bild: DataTexture) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false })
  const A = attr('iA'), B = attr('iB'), C = attr('iC'), D = attr('iD'), E = attr('iE')
  const t = uT.sub(A.w).max(0), l = t.div(B.w).min(1), ut = T.float(1).sub(T.float(1).sub(l).pow(2.4))
  const vind = T.vec3(0.55, 0, 0.22).mul(uVind.mul(1.6))
  const p = A.xyz.add(bana(B.xyz, E.y, t)).add(vind.mul(t.mul(t).mul(0.5).div(t.add(0.6)))).add(T.vec3(0, D.w.mul(t), 0))
  const d = p.sub(T.cameraPosition).length(), R = T.mix(C.x, C.y, ut).mul(T.step(l, 0.999))
  const v = C.w.mul(47).add(t.mul(C.w.sub(0.5)).mul(1.6)), c = v.cos(), s = v.sin(), qx = g.x.mul(2).sub(1), qy = g.y
  m.positionNode = p.add(skarm(qx.mul(c).sub(qy.mul(s)).mul(R), qx.mul(s).add(qy.mul(c)).mul(R)))
  const q = varm(T.vec2(qx, qy)), ruta = varm(T.vec2(T.fract(T.floor(C.w.mul(4)).mul(0.5)), T.floor(C.w.mul(4).mul(0.5)).mul(0.5)))
  const b = T.texture(bild, q.mul(0.485).add(0.5).mul(0.5).add(ruta)), n0 = b.yz.mul(2).sub(1), vr = varm(T.vec2(c, s))
  const n = T.vec3(n0.x.mul(vr.x).sub(n0.y.mul(vr.y)), n0.x.mul(vr.y).add(n0.y.mul(vr.x)), T.float(1).sub(n0.dot(n0)).max(0).sqrt())
  // Solen in i kamerans rum. Lite ljus går rakt igenom, så att molnet aldrig blir svart på baksidan.
  const sol = varm(T.cameraViewMatrix.mul(T.vec4(uSol, 0)).xyz), upp = varm(T.cameraViewMatrix.mul(T.vec4(0, 1, 0, 0)).xyz)
  const ljus = HIMMEL.mul(n.dot(upp).mul(0.5).add(0.74)).add(SOLSKEN.mul(n.dot(sol).mul(0.75).add(0.3).max(0.05)))
  m.colorNode = varm(D.xyz).mul(ljus)
  // Kanten äts upp medan molnet löses upp, i stället för att allt bleknar jämnt.
  const at = varm(l.mul(0.62)), tat = T.smoothstep(at, at.add(0.32), b.x)
  const mjukMark = T.smoothstep(0, 0.22, T.positionWorld.y.sub(varm(E.x)))
  m.opacityNode = tat.mul(mjukMark).mul(varm(C.z.mul(T.smoothstep(0, 0.05, l)).mul(T.float(1).sub(l).pow(0.7)).mul(T.smoothstep(0.7, 2.2, d))))
  return m
}

/** Former för bitarna. */
export const FORM = { ruta: 0, strå: 1, klump: 2, stjarna: 3, droppe: 4 } as const

/** Gräs, sten, snö, halm, konfetti, stjärnor, droppar. iC halva måtten, frö, form, iD färg+glöd, iE motstånd, tid till marken, mark, snurr. */
function bitmaterial(uT: Nod, kval: Kvalitet) {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, metalness: 0, alphaTest: 0.5 })
  m.alphaToCoverage = kval !== 'hog'
  const A = attr('iA'), B = attr('iB'), C = attr('iC'), D = attr('iD'), E = attr('iE')
  const t = uT.sub(A.w).max(0), l = t.div(B.w).min(1), tm = t.min(E.y), nere = T.smoothstep(E.y.sub(0.12), E.y, t)
  const form = (f: number): Nod => T.step(C.w.sub(f).abs(), 0.5), klump = form(FORM.klump), droppe = form(FORM.droppe), ruta = form(FORM.ruta)
  const fall = T.float(9.8).div(E.x), slapp = T.float(1).sub(E.x.mul(tm).negate().exp()).div(E.x)
  const fladder = tm.mul(E.w.abs().mul(0.45)).add(C.z.mul(60)), brett = E.x.mul(0.06).min(0.3).mul(ruta).mul(tm.min(1))
  const p = A.xyz.add(T.vec3(B.x.mul(slapp).add(fladder.sin().mul(brett)), B.y.add(fall).mul(slapp).sub(fall.mul(tm)), B.z.mul(slapp).add(fladder.mul(0.8).cos().mul(brett))))
  const av = T.cameraPosition.sub(p), d = av.length(), mot = av.div(d)
  // Kort som tumlar i luften och lägger sig platt på marken.
  const a = C.z.mul(40).add(E.w.mul(tm)), lut = T.mix(C.z.mul(97).add(E.w.mul(tm).mul(0.73)), T.float(Math.PI / 2 - 0.06), nere)
  const hx = T.vec3(a.cos(), 0, a.sin().negate()), hy = T.vec3(a.sin().mul(lut.sin()), lut.cos(), a.cos().mul(lut.sin()))
  // Klumpar vänds mot kameran, droppar dras ut längs farten.
  const kx = skarm(T.float(1), T.float(0)), ky = skarm(T.float(0), T.float(1)), fart = T.vec3(B.x, B.y.add(fall).mul(E.x.mul(tm).negate().exp()).sub(fall), B.z).add(T.vec3(0, 1e-3, 0))
  const dy = fart.normalize(), dx = T.cross(dy, mot).normalize(), flyger = droppe.mul(nere.oneMinus())
  const X = T.mix(T.mix(hx, kx, klump), dx, flyger), Y = T.mix(T.mix(hy, ky, klump), dy, flyger)
  const N0 = T.cross(X, Y).normalize(), N = N0.mul(T.sign(N0.dot(mot).add(1e-4)))
  const qx = g.x.mul(2).sub(1), qy = g.y, px = punkt(d).mul(0.75), kvar = T.smoothstep(1, 0.88, l).mul(T.step(l, 0.999)).mul(T.step(1e-4, t)).mul(T.smoothstep(0.3, 1.8, d)) // inget lapptäcke tätt intill linsen
  m.positionNode = p.add(X.mul(qx).mul(C.x.max(px)).add(Y.mul(qy).mul(C.y.max(px))).mul(kvar))
  const vy = (v: Nod): Nod => T.cameraViewMatrix.mul(T.vec4(v, 0)).xyz
  const q = varm(T.vec2(qx, qy)), r = q.length(), rund = varm(klump.add(flyger)), vX = varm(vy(X)), vY = varm(vy(Y)), vN = varm(vy(N)), hojd = T.float(1).sub(r.mul(r)).max(0.02).sqrt()
  m.normalNode = T.normalize(vN.mul(T.mix(T.float(1), hojd, rund)).add(vX.mul(q.x).add(vY.mul(q.y)).mul(rund)))
  const vinkel = T.atan(q.y, q.x), fro = varm(C.z.mul(50)), vForm = varm(C.w), ar = (f: number): Nod => T.step(vForm.sub(f).abs(), 0.5)
  const knolig = r.add(vinkel.mul(3).add(fro).sin().mul(0.09)).add(vinkel.mul(5).add(fro.mul(2)).sin().mul(0.05))
  const uddar = T.fract(vinkel.div(Math.PI * 2 / 5).add(0.75)).sub(0.5).abs().mul(2)
  const mask = ar(FORM.ruta).add(ar(FORM.strå).mul(T.step(q.x.abs(), T.float(1).sub(q.y.mul(q.y)))))
    .add(ar(FORM.klump).mul(T.smoothstep(0.96, 0.86, knolig))).add(ar(FORM.stjarna).mul(T.smoothstep(0.05, -0.05, r.sub(T.mix(T.float(0.44), T.float(1), uddar.pow(1.35))))))
    .add(ar(FORM.droppe).mul(T.step(q.x.abs(), T.float(1).sub(q.y.max(0)).mul(T.float(1).sub(q.y.min(0).pow(2))).max(0).sqrt())))
  m.opacityNode = mask
  const farg = varm(D.xyz)
  m.colorNode = farg
  m.roughnessNode = T.mix(T.float(0.75), T.float(0.12), varm(droppe))
  // Det svaga skenet på snö, vatten och konfetti är himlens och följer natten. Bara stjärnorna lyser av sig själva
  m.emissiveNode = varm(D.xyz.mul(D.w).mul(T.mix(nattdamp, T.vec3(1), T.smoothstep(0.1, 0.9, D.w))))
  // Tidsfiltret på hög suddar annars bort små saker som far förbi. Se jul/luft.ts.
  if (kval === 'hog') m.mrtNode = T.mrt({ velocity: T.vec2(9, 9) })
  return m
}

/** Ljusa streck: gnistor och fartstreck. iC bredd, hur lång tid strecket täcker, frö, mark, iD färg+motstånd, iE tyngd, studs. */
function gnistplats(uT: Nod, extra: Nod) {
  const A = attr('iA'), B = attr('iB'), C = attr('iC'), D = attr('iD'), E = attr('iE')
  const t = uT.sub(A.w).max(0), l = t.div(B.w).min(1)
  const vid = (u: Nod): Nod => {
    const f = A.xyz.add(bana(B.xyz, D.w, u)).sub(T.vec3(0, E.x.mul(u).mul(u).mul(0.5), 0)), over = f.y.sub(C.w)
    return T.vec3(f.x, C.w.add(over.abs().mul(T.mix(E.y, T.float(1), T.step(0, over)))), f.z)
  }
  const fram = vid(t), bak = vid(t.sub(C.y).max(0)).sub(B.xyz.normalize().mul(0.004)), av = T.cameraPosition.sub(fram), d = av.length(), px = punkt(d)
  const sida = T.cross(fram.sub(bak), av).normalize(), R0 = C.x, R = R0.max(px.mul(0.8)).add(extra.mul(px)).mul(T.step(l, 0.999))
  return { plats: T.mix(bak, fram, g.x).add(sida.mul(g.y).mul(R)), l, tunn: R0.div(R0.max(px.mul(0.8))), d, C, D }
}
function gnistmaterial(uT: Nod) {
  const m = forgangrad(new MeshBasicNodeMaterial()), { plats, l, tunn, d, D, C } = gnistplats(uT, T.float(0))
  m.positionNode = plats
  const q = varm(T.vec2(g.x, g.y)), form = T.float(1).sub(q.y.abs()).pow(1.5).mul(T.smoothstep(0, 0.75, q.x)).mul(T.smoothstep(1, 0.93, q.x))
  const styrka = varm(T.float(1).sub(l).pow(0.8).mul(tunn).mul(T.smoothstep(0.35, 1.3, d)).mul(uT.mul(43).add(C.z.mul(90)).sin().mul(0.25).add(0.85)))
  m.colorNode = varm(D.xyz).mul(form.mul(styrka))
  m.opacityNode = T.float(0)
  return m
}
/** Säger åt tidsfiltret på hög att släppa historiken där gnistorna är. Syns inte själv. Samma knep som för snöflingorna. */
function gnistmarkor(uT: Nod) {
  const m = new MeshBasicNodeMaterial({ depthWrite: false, alphaTest: 0.5, fog: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor })
  m.positionNode = gnistplats(uT, T.float(0.6)).plats
  m.opacityNode = T.Fn((b: NodeBuilder) => ((b.renderer as unknown as { getMRT(): { has(n: string): boolean } | null }).getMRT()?.has('velocity') ? T.float(1) : T.float(0)))()
  m.mrtNode = T.mrt({ output: T.vec4(0), velocity: T.vec2(9, 9) })
  return m
}

/** Lågor ur avgasrören och sken vid hjulen. Skrivs om varje bild. iA plats+längd, iB riktning+bredd (platt sken: markens lutning i x och z), iC färg+form, iD frö. */
function eldmaterial(uT: Nod) {
  const m = forgangrad(new MeshBasicNodeMaterial()), A = attr('iA'), B = attr('iB'), C = attr('iC'), D = attr('iD')
  const av = T.cameraPosition.sub(A.xyz), laga = T.step(C.w, 0.5), platt = T.step(1.5, C.w), u = g.x, v = g.y
  const sida = T.cross(B.xyz, av).normalize(), svaj = uT.mul(31).add(D.x.mul(40)).sub(u.mul(5)).sin().mul(0.6).add(uT.mul(57).add(D.x.mul(17)).sub(u.mul(9)).sin().mul(0.4)).mul(u.mul(u)).mul(0.16)
  const rok = B.xyz.mul(u.sub(0.04).mul(A.w)).add(sida.mul(v.add(svaj)).mul(B.w))
  const a = u.mul(2).sub(1).mul(B.w), b = v.mul(B.w), sken = T.mix(skarm(a, b), T.vec3(a, a.mul(B.x).add(b.mul(B.z)), b), platt)
  m.positionNode = A.xyz.add(T.mix(sken, rok, laga))
  const q = varm(T.vec2(u, v)), vL = varm(laga), fro = varm(D.x)
  // Lågan: vit kärna, gul mitt, färgad kant, med flikar som rinner bakåt.
  const flik = q.x.mul(13).sub(uT.mul(46)).add(fro.mul(50)).add(q.y.mul(3)).sin().mul(0.13).add(q.x.mul(29).sub(uT.mul(83)).sub(q.y.mul(5)).sin().mul(0.08)).mul(q.x)
  const kant = q.x.add(0.08).sqrt().mul(T.float(1.04).sub(q.x)).mul(1.5), x = q.y.abs().add(flik).div(kant.max(0.04))
  const kropp = T.smoothstep(1, 0.25, x).mul(T.smoothstep(1, 0.7, q.x)).mul(T.smoothstep(0, 0.05, q.x)), karna = T.smoothstep(0.6, 0, x).mul(T.smoothstep(0.62, 0.1, q.x))
  const f = varm(C.xyz), eld = f.mul(kropp).add(T.vec3(7, 5.6, 3.4).mul(karna.pow(1.5)))
  const r2 = T.vec2(q.x.mul(2).sub(1), q.y).length(), glod = f.mul(T.float(1).sub(r2).max(0).pow(2.2)).mul(T.mix(T.smoothstep(-0.1, 0.16, T.positionWorld.y.sub(varm(A.y))), T.float(1), varm(platt)))
  m.colorNode = T.mix(glod, eld, vL)
  m.opacityNode = kropp.mul(0.55).mul(vL)
  return m
}

/** Ringar som växer längs marken. iB storlek från/till, tjocklek, liv, iC färg+täckning. De som täcker (damm, snö) får dagens ljus, de andra lyser. */
function ringmaterial(uT: Nod) {
  const m = forgangrad(new MeshBasicNodeMaterial({ polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }))
  const A = attr('iA'), B = attr('iB'), C = attr('iC'), t = uT.sub(A.w).max(0), l = t.div(B.w).min(1), ut = T.float(1).sub(T.float(1).sub(l).pow(2.6))
  const R = T.mix(B.x, B.y, ut), q0 = T.vec2(g.x.mul(2).sub(1), g.y)
  m.positionNode = A.xyz.add(T.vec3(q0.x, 0, q0.y).mul(R.mul(T.step(l, 0.999))))
  const q = varm(q0), r = q.length(), tj = varm(B.z.mul(T.float(1).sub(l.mul(0.75)))), x = T.float(1).sub(tj).sub(r).div(tj)
  const band = T.smoothstep(1, 0, x.max(0)).mul(T.smoothstep(-1, -0.1, x)), al = band.mul(varm(T.float(1).sub(l).pow(1.4)))
  m.colorNode = varm(C.xyz.mul(T.mix(T.vec3(1), HIMMEL.add(SOLSKEN.mul(0.5)), T.step(0.01, C.w)))).mul(al)
  m.opacityNode = al.mul(varm(C.w))
  return m
}

/**
 * Däckspår. Multipliceras med marken, så att de alltid får rätt ljus och skugga. iA början och slut (x, z), iB höjder, född, liv,
 * iC hjulens tvärled i början och slutet, iD styrka i början och slutet, slag (0 gummi, 1 snö, 2 mjuk mark), löpmeter.
 */
function sparmaterial(uT: Nod) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor })
  const A = attr('iA'), B = attr('iB'), C = attr('iC'), D = attr('iD'), u = g.x, w = T.mix(T.float(0.085), T.float(0.105), T.step(0.5, D.z))
  const tvar = T.mix(C.xy, C.zw, u), hjul = T.mix(A.xy, A.zw, u).add(tvar.mul(g.y)).add(tvar.normalize().mul(g.z).mul(w))
  const al = T.mix(D.x, D.y, u).mul(T.smoothstep(1, 0.45, uT.sub(B.z).div(B.w)))
  m.positionNode = T.vec3(hjul.x, T.mix(B.x, B.y, u), hjul.y)
  const a = varm(al), v = varm(g.z), s = varm(D.w.add(u.mul(A.zw.sub(A.xy).length()))), slag = varm(D.z)
  const kant = T.smoothstep(1, 0.72, v.abs()), monster = s.mul(38).sin().mul(0.5).add(0.5).mul(T.smoothstep(0.15, 0.5, v.abs())), fransig = s.mul(7.3).sin().mul(s.mul(2.1).add(1).sin()).mul(0.12).add(0.88)
  const gummi = T.mix(T.vec3(1), T.vec3(0.3, 0.3, 0.32), a.mul(kant).mul(fransig).mul(v.mul(v).mul(0.3).add(0.7)))
  // Snön pressas ihop: blåare botten med mönster och en ljus uppskjuten kant.
  const botten = T.mix(T.vec3(0.5, 0.57, 0.72), T.vec3(0.7, 0.76, 0.87), monster), vall = T.smoothstep(0.62, 0.86, v.abs()).mul(T.smoothstep(1, 0.86, v.abs()))
  const sno = T.mix(T.vec3(1), botten, a.mul(T.smoothstep(0.92, 0.6, v.abs()))).add(vall.mul(a).mul(0.16))
  const mjuk = T.mix(T.vec3(1), T.vec3(0.62, 0.6, 0.5), a.mul(kant).mul(monster.mul(0.35).add(0.65)))
  m.colorNode = T.mix(T.mix(gummi, sno, T.step(0.5, slag)), mjuk, T.step(1.5, slag))
  return m
}

/** Solens riktning. Samma som i ljusdelen. */
const uSol: Nod = T.uniform(solriktning(SOL.dag.azimut, SOL.dag.hojd))

// Färger, linjära. ------------------------------------------------------------------------------------
type Farg = readonly [number, number, number]
const ROK: Farg = [0.78, 0.78, 0.8], DAMM: Farg = [0.62, 0.52, 0.38], JORD: Farg = [0.33, 0.25, 0.17], SNO: Farg = [0.93, 0.96, 1], ANGA: Farg = [0.95, 0.95, 0.95], DIMMA: Farg = [0.7, 0.85, 1]
const GRASGRON: Farg = [0.11, 0.22, 0.035], LOVGRON: Farg = [0.09, 0.2, 0.035], STEN: Farg = [0.3, 0.29, 0.27], HALM: Farg = [0.72, 0.52, 0.2], PAPP: Farg = [0.45, 0.3, 0.16], VATTEN: Farg = [0.62, 0.82, 0.95], PARLSOCKER: Farg = [0.95, 0.93, 0.88], SMULA: Farg = [0.45, 0.2, 0.06]
const GUL: Farg = [1, 0.62, 0.05], REFLEX: Farg = [0.75, 1, 0.12]
const BLA: Farg = [0.9, 2.6, 9], ORANGE: Farg = [10, 3.4, 0.5], VITGUL: Farg = [7, 5, 2.2]
const KONFETTI: readonly Farg[] = [[0.85, 0.06, 0.05], [0.98, 0.55, 0.03], [0.05, 0.28, 0.8], [0.08, 0.5, 0.16], [0.95, 0.9, 0.82], [0.75, 0.1, 0.42]]

const TAU = Math.PI * 2, klamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
/** Så många kartar det finns minne för. */
const PLATSER = 8

export function skapaEffekter(val: EffektVal): Effekter {
  const { kvalitet, kamera } = val, jul = val.arstid === 'jul', mangd = { lag: 0.55, mellan: 0.8, hog: 1 }[kvalitet]
  const uT = T.uniform(0), grupp = new Group(), rnd = slump(1871), bild = molnbild()
  grupp.name = 'Effekter'
  uSol.value.copy(solriktning(SOL[val.arstid].azimut, SOL[val.arstid].hojd))
  const kort = nat(1, 1), laga = nat(8, 2)
  const hjulpar = geometri([-1, 1].flatMap((h) => [0, h, -1, 1, h, -1, 0, h, 1, 1, h, 1]), [0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6])
  const moln = new Ring(Math.round(420 * mangd), kort, 5), bitar = new Ring(Math.round(960 * mangd), kort, 5), gnistor = new Ring(Math.round(420 * mangd), nat(3, 1), 5)
  const ringar = new Ring(24, kort, 3), spar = new Ring(jul ? Math.round(2600 * mangd) : Math.round(1500 * mangd), hjulpar, 4), eld = new Ring(PLATSER * 5, laga, 4)
  const alla = [moln, bitar, gnistor, ringar, spar, eld]
  const meshar: Mesh[] = []
  const lagg = (namn: string, r: Ring, m: MeshBasicNodeMaterial | MeshStandardNodeMaterial, ordning: number) => {
    const o = new Mesh(r.geo, m)
    o.name = namn
    o.frustumCulled = false
    o.renderOrder = ordning
    o.matrixAutoUpdate = false
    meshar.push(o)
    grupp.add(o)
    return o
  }
  // Spåren ligger under bilrutorna (3), röken ovanpå dem och under snöfallet (8).
  lagg('Spår', spar, sparmaterial(uT), 1)
  lagg('Ringar', ringar, ringmaterial(uT), 2)
  lagg('Bitar', bitar, bitmaterial(uT, kvalitet), 0).receiveShadow = true
  lagg('Moln', moln, molnmaterial(uT, bild), 5)
  lagg('Eld', eld, eldmaterial(uT), 6)
  lagg('Gnistor', gnistor, gnistmaterial(uT), 6)
  if (kvalitet === 'hog') lagg('Gnistmarkör', gnistor, gnistmarkor(uT), 100)

  let tid = 0, spelare = val.spelare ?? 0, lugn = val.lugn ?? false

  // Föda -----------------------------------------------------------------------------------------------
  const ro = () => rnd() * 2 - 1
  function nyttMoln(x: number, y: number, z: number, vx: number, vy: number, vz: number, liv: number, r0: number, r1: number, tat: number, f: Farg, lyft: number, mark: number, motstand = 2.4) {
    const o = moln.ny(tid + liv), d = moln.d, k = 0.92 + rnd() * 0.16
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = tid
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = liv
    d[o + 8] = r0; d[o + 9] = r1; d[o + 10] = tat; d[o + 11] = rnd()
    d[o + 12] = f[0] * k; d[o + 13] = f[1] * k; d[o + 14] = f[2] * k; d[o + 15] = lyft
    d[o + 16] = mark; d[o + 17] = motstand
  }
  /** b, h = halva måtten. Räknar ut när biten når marken, så att den kan lägga sig där. */
  function nyBit(form: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, liv: number, b: number, h: number, f: Farg, motstand: number, mark: number, snurr: number, glod = 0) {
    const o = bitar.ny(tid + liv), d = bitar.d, k = 0.8 + rnd() * 0.4, hojd = Math.max(0, y - mark - 0.012), vt = 9.8 / motstand
    let a = 0, c = liv + 1
    for (let i = 0; i < 14; i++) { const t = (a + c) / 2; if (hojd + ((vy + vt) * (1 - Math.exp(-motstand * t))) / motstand - vt * t > 0) a = t; else c = t }
    d[o] = x; d[o + 1] = mark + 0.012 + hojd; d[o + 2] = z; d[o + 3] = tid
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = liv
    d[o + 8] = b; d[o + 9] = h; d[o + 10] = rnd(); d[o + 11] = form
    d[o + 12] = f[0] * k; d[o + 13] = f[1] * k; d[o + 14] = f[2] * k; d[o + 15] = glod || (f === SNO || f === VATTEN ? 0.12 : 0)
    d[o + 16] = motstand; d[o + 17] = c; d[o + 18] = mark; d[o + 19] = snurr * (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.8)
  }
  function nyGnista(x: number, y: number, z: number, vx: number, vy: number, vz: number, liv: number, bredd: number, strack: number, f: Farg, styrka: number, mark: number, motstand = 1.4, tyngd = 9.8, studs = 0.45) {
    const o = gnistor.ny(tid + liv), d = gnistor.d
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = tid
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = liv
    d[o + 8] = bredd; d[o + 9] = strack; d[o + 10] = rnd(); d[o + 11] = mark
    d[o + 12] = f[0] * styrka; d[o + 13] = f[1] * styrka; d[o + 14] = f[2] * styrka; d[o + 15] = motstand
    d[o + 16] = tyngd; d[o + 17] = studs
  }
  /** tackning 0 = ljus ring, 1 = ring av damm. */
  function nyRing(x: number, y: number, z: number, r0: number, r1: number, tjock: number, liv: number, f: Farg, styrka: number, tackning: number) {
    const o = ringar.ny(tid + liv), d = ringar.d
    d[o] = x; d[o + 1] = y + 0.03; d[o + 2] = z; d[o + 3] = tid
    d[o + 4] = r0; d[o + 5] = r1; d[o + 6] = tjock; d[o + 7] = liv
    d[o + 8] = f[0] * styrka; d[o + 9] = f[1] * styrka; d[o + 10] = f[2] * styrka; d[o + 11] = tackning
  }

  // Färdiga smällar --------------------------------------------------------------------------------------
  const marken = (): Farg => (jul ? SNO : ROK)
  /** Markens höjd under karten, uppe på snön. */
  const golv = (k: Kart, bana: Bana) => (k.luft ? Math.min(k.y, bana.hojd(k.x, k.z, k.y)) : k.y) + snodjup(k.x, k.z, k.y) + (jul ? 0.02 : 0)
  /** n tussar i en krans utåt. */
  function krans(n: number, x: number, y: number, z: number, fart: number, upp: number, r1: number, liv: number, tat: number, f: Farg) {
    const v0 = rnd() * TAU
    n = Math.max(3, Math.round(n * mangd))
    for (let i = 0; i < n; i++) { const a = v0 + (i / n) * TAU, s = fart * (0.7 + rnd() * 0.6), c = Math.cos(a), b = Math.sin(a); nyttMoln(x + c * 0.4, y + 0.12, z + b * 0.4, c * s, upp * (0.5 + rnd()), b * s, liv * (0.7 + rnd() * 0.6), r1 * 0.3, r1 * (0.8 + rnd() * 0.5), tat, f, 0.12, y, 3.2) }
  }
  function bitsmall(n: number, form: number, x: number, y: number, z: number, vx: number, vz: number, sprid: number, upp: number, b: number, h: number, f: Farg, motstand: number, mark: number, liv = 1.6, snurr = 9, glod = 0) {
    n = Math.round(n * mangd)
    for (let i = 0; i < n; i++) { const a = rnd() * TAU, s = sprid * Math.sqrt(rnd()), k = 0.65 + rnd() * 0.7; nyBit(form, x + ro() * 0.2, y + ro() * 0.15, z + ro() * 0.2, vx + Math.cos(a) * s, upp * (0.35 + rnd() * 0.85), vz + Math.sin(a) * s, liv * (0.7 + rnd() * 0.6), b * k, h * k, f, motstand, mark, snurr, glod) }
  }
  function gnistsmall(n: number, x: number, y: number, z: number, vx: number, vz: number, sprid: number, upp: number, f: Farg, styrka: number, mark: number) {
    n = Math.round(n * mangd)
    for (let i = 0; i < n; i++) { const a = rnd() * TAU, s = sprid * (0.35 + rnd() * 0.65); nyGnista(x, y, z, vx + Math.cos(a) * s, upp * rnd() + 0.4, vz + Math.sin(a) * s, 0.22 + rnd() * 0.35, 0.011, 0.045, f, styrka * (0.6 + rnd() * 0.6), mark) }
  }
  function konfetti(n: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, sprid: number, mark: number) {
    n = Math.round(n * mangd)
    for (let i = 0; i < n; i++) {
      const s = 0.45 + rnd() * 0.75
      nyBit(rnd() < 0.1 ? FORM.stjarna : FORM.ruta, x + ro() * 0.15, y, z + ro() * 0.15, vx * s + ro() * sprid, vy * s + ro() * sprid * 0.5, vz * s + ro() * sprid, 4.5 + rnd() * 2.5, 0.022 + rnd() * 0.02, 0.032 + rnd() * 0.02, KONFETTI[(rnd() * KONFETTI.length) | 0], 4.6 + rnd() * 2.6, mark, 9, jul ? 0.3 : 0.06)
    }
  }
  /** Tar av underlaget: det som sprutar när hjulen river i det. */
  function river(k: Kart, x: number, y: number, z: number, vx: number, vz: number, styrka: number) {
    if (jul) { nyBit(FORM.klump, x, y + 0.08, z, vx + ro() * 1.2, 1.2 + rnd() * 2.6 * styrka, vz + ro() * 1.2, 0.9 + rnd() * 0.5, 0.018 + rnd() * 0.028, 0.018 + rnd() * 0.024, SNO, 0.9, y + 0.01, 6); return }
    switch (k.underlag) {
      case 'gras': nyBit(FORM.strå, x, y + 0.06, z, vx + ro() * 1.4, 1.5 + rnd() * 2.8 * styrka, vz + ro() * 1.4, 1.1 + rnd() * 0.7, 0.007, 0.035 + rnd() * 0.03, GRASGRON, 2.8, y, 14); if (rnd() < 0.3) nyBit(FORM.klump, x, y + 0.05, z, vx, 1 + rnd() * 2, vz, 1, 0.013, 0.013, JORD, 0.6, y, 5); break
      case 'rabatt': nyBit(rnd() < 0.4 ? FORM.strå : FORM.klump, x, y + 0.06, z, vx + ro() * 1.2, 1.4 + rnd() * 2.6 * styrka, vz + ro() * 1.2, 1.2, 0.016, 0.022, rnd() < 0.4 ? LOVGRON : JORD, 0.9, y, 8); break
      case 'grus': nyBit(FORM.klump, x, y + 0.05, z, vx + ro() * 1.3, 0.9 + rnd() * 2.4 * styrka, vz + ro() * 1.3, 0.9, 0.008 + rnd() * 0.009, 0.008 + rnd() * 0.008, STEN, 0.35, y, 4)
    }
  }

  // Per kart -------------------------------------------------------------------------------------------
  const kvarMoln = new Float32Array(PLATSER), kvarBit = new Float32Array(PLATSER), kvarGnista = new Float32Array(PLATSER), kvarStreck = new Float32Array(PLATSER), kvarOvrigt = new Float32Array(PLATSER)
  const hjulspinn = new Float32Array(PLATSER) // sekunder kvar av misslyckad rivstart
  const turbokraft = new Float32Array(PLATSER) // 0,5..1: vindsuget kommer varje sekund och ska vara en puff, inte en raket
  /** Spårets senaste punkt: x, y, z, tvärled x och z, styrka, löpmeter, plats i ringen (-1 = lyft). */
  const sista = new Float32Array(PLATSER * 8).fill(-1)
  const konfettikast = Array.from({ length: 24 }, () => ({ nar: -1, sida: 1, kart: -1 }))
  let kast = 0
  /** I snö lämnar sex kartar spår hela tiden. Så länge räcker platserna, och då hinner spåren blekna i stället för att klippas av. */
  const snoliv = { lag: 11, mellan: 16, hog: 20 }[kvalitet]

  function sparstycke(i: number, x: number, y: number, z: number, hx: number, hz: number, styrka: number, slag: number) {
    const p = i * 8, d = spar.d
    const slut = sista[p + 7] < 0
    if (styrka < 0.03 && (slut || sista[p + 5] < 0.03)) { sista[p + 7] = -1; return }
    const L = slut ? 0 : Math.hypot(x - sista[p], z - sista[p + 2])
    if (slut || L > 3) { sista[p] = x; sista[p + 1] = y; sista[p + 2] = z; sista[p + 3] = hx; sista[p + 4] = hz; sista[p + 5] = 0; sista[p + 6] = 0; sista[p + 7] = 0; return }
    if (L < (slag === 1 ? 0.5 : 0.32)) return
    const liv = slag === 1 ? snoliv : 16, o = spar.ny(tid + liv)
    d[o] = sista[p]; d[o + 1] = sista[p + 2]; d[o + 2] = x; d[o + 3] = z
    d[o + 4] = sista[p + 1]; d[o + 5] = y; d[o + 6] = tid; d[o + 7] = liv
    d[o + 8] = sista[p + 3]; d[o + 9] = sista[p + 4]; d[o + 10] = hx; d[o + 11] = hz
    d[o + 12] = sista[p + 5]; d[o + 13] = styrka; d[o + 14] = slag; d[o + 15] = sista[p + 6]
    sista[p] = x; sista[p + 1] = y; sista[p + 2] = z; sista[p + 3] = hx; sista[p + 4] = hz; sista[p + 5] = styrka; sista[p + 6] = (sista[p + 6] + L) % 1000
  }

  let elden = 0
  /** form: 0 låga, 1 sken mot kameran, 2 sken platt på marken. */
  function sattEld(x: number, y: number, z: number, langd: number, dx: number, dy: number, dz: number, bredd: number, r: number, gr: number, b: number, form: number, fro: number) {
    if (elden >= eld.n) return
    const o = eld.ny(tid + 0.1), d = eld.d
    elden++
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = langd; d[o + 4] = dx; d[o + 5] = dy; d[o + 6] = dz; d[o + 7] = bredd; d[o + 8] = r; d[o + 9] = gr; d[o + 10] = b; d[o + 11] = form; d[o + 12] = fro
  }
  /** Sken på marken. Det följer lutningen, annars skär snövallen och gatans bombering av det i en rak kant. `y` = kartens höjd. */
  function skenPaMark(bana: Bana, x: number, y: number, z: number, bredd: number, r: number, gr: number, b: number) {
    const h = (a: number, c: number) => bana.hojd(x + a, z + c, y) + snodjup(x + a, z + c, y), e = bredd * 0.6, x0 = h(-e, 0), x1 = h(e, 0), z0 = h(0, -e), z1 = h(0, e)
    sattEld(x, Math.max(h(0, 0), (x0 + x1) / 2, (z0 + z1) / 2) + (jul ? 0.05 : 0.02), z, 0, (x1 - x0) / (2 * e), 0, (z1 - z0) / (2 * e), bredd, r, gr, b, 2, 0)
  }

  function kor(k: Kart, i: number, bana: Bana, dt: number, alfa: number, egen: boolean) {
    const bak = (1 - alfa) * STEG, x = k.x - k.vx * bak, z = k.z - k.vz * bak, y = k.y - k.vy * bak + snodjup(x, z, k.y)
    const fx = -Math.sin(k.rikt), fz = -Math.cos(k.rikt), hx = -fz, hz = fx // framåt och höger
    const avst = Math.hypot(x - kamera.position.x, z - kamera.position.z)
    const fart = Math.hypot(k.vx, k.vz), glid = k.vx * hx + k.vz * hz, bakhx = x - fx * FASTEN.bakhjul.z, bakhz = z - fz * FASTEN.bakhjul.z
    const hart = k.underlag === 'asfalt' || k.underlag === 'sten', mark = golv(k, bana), over = Math.max(0, y - mark)
    hjulspinn[i] = Math.max(0, hjulspinn[i] - dt)
    const spinn = hjulspinn[i] > 0 ? 1 : 0
    const slir = k.luft ? 0 : klamp(Math.max(k.sladd ? 0.55 + klamp(Math.abs(glid) / 9) * 0.45 : 0, (Math.abs(glid) - 1.6) / 4, k.snurr > 0 ? klamp(fart / 5) : 0, spinn))
    // Spår: gummi bara när det glider, i snö och mjuk mark hela tiden.
    const slag = jul ? 1 : hart ? 0 : 2, tryck = k.luft ? 0 : slag === 1 ? klamp(0.5 + slir * 0.5) * klamp(fart * 2) : slag === 0 ? slir * 0.8 : (k.underlag === 'gras' ? 0.45 : 0.6) + slir * 0.3
    if (avst < 90) sparstycke(i, bakhx, y + (jul ? 0.034 : 0.004), bakhz, hx * FASTEN.bakhjul.x, hz * FASTEN.bakhjul.x, tryck, slag)
    if (avst > 60) return
    const tat = (avst > 28 ? 0.45 : 1) * mangd * (egen ? 1 : 0.7)

    // Moln bakom hjulen
    const damm = !k.luft && !hart && !jul ? klamp(fart / 9) * (k.underlag === 'gras' ? 0.35 : 1) : 0, yr = jul && !k.luft ? klamp((fart - 2) / 10) * 0.55 : 0
    const takt = Math.max(slir * 44, damm * 34, yr * 30) * tat
    kvarMoln[i] = Math.min(4, kvarMoln[i] + takt * dt)
    while (kvarMoln[i] >= 1) {
      kvarMoln[i]--
      const sida = rnd() < 0.5 ? -1 : 1, px = bakhx + hx * sida * FASTEN.bakhjul.x + ro() * 0.08, pz = bakhz + hz * sida * FASTEN.bakhjul.x + ro() * 0.08, s = Math.max(slir, 0.35)
      const med = (hart || jul ? 0.42 : 0.62) + rnd() * 0.16, vx = k.vx * med + ro() * 0.7 - fx * spinn * 3, vz = k.vz * med + ro() * 0.7 - fz * spinn * 3
      if (jul) nyttMoln(px, y + 0.12, pz, vx, 0.7 + rnd() * 1.3 * s, vz, 0.55 + s * 0.6 + rnd() * 0.3, 0.12, 0.4 + s * 0.75 * (0.7 + rnd() * 0.5), 0.2 + s * 0.42, SNO, -0.18, mark, 2)
      else if (hart) nyttMoln(px, y + 0.1, pz, vx, 0.35 + rnd() * 0.5, vz, 0.75 + s * 0.65 + rnd() * 0.3, 0.13, 0.42 + s * 0.7 * (0.7 + rnd() * 0.5), 0.16 + s * 0.34, ROK, 0.32, mark)
      else nyttMoln(px, y + 0.12, pz, vx, 0.6 + rnd() * 0.8, vz, 0.8 + rnd() * 0.7, 0.16, 0.6 + rnd() * 0.5, k.underlag === 'grus' ? 0.5 : 0.28, k.underlag === 'grus' ? DAMM : JORD, 0.12, mark)
    }
    // Bitar som river loss
    const loss = k.luft ? 0 : jul ? slir * 26 + yr * 14 : hart ? 0 : klamp(fart / 8) * (16 + slir * 26)
    kvarBit[i] = Math.min(4, kvarBit[i] + loss * tat * dt)
    while (kvarBit[i] >= 1) { kvarBit[i]--; const sida = rnd() < 0.5 ? -1 : 1; river(k, bakhx + hx * sida * FASTEN.bakhjul.x, y, bakhz + hz * sida * FASTEN.bakhjul.x, k.vx * 0.66, k.vz * 0.66, 0.5 + slir * 0.6) }

    // Gnistor under sladd: några vita innan den är laddad, sedan blå, sedan orange.
    if (k.sladd !== 0 && !k.luft && k.sladdtid > 0.25) {
      const niva = k.gnista, f = niva === 2 ? ORANGE : niva === 1 ? BLA : VITGUL
      kvarGnista[i] = Math.min(5, kvarGnista[i] + (niva === 0 ? 14 : niva === 1 ? 64 : 105) * tat * dt)
      while (kvarGnista[i] >= 1) {
        kvarGnista[i]--
        const sida = rnd() < 0.68 ? -k.sladd : k.sladd, px = bakhx + hx * sida * (FASTEN.bakhjul.x + 0.06), pz = bakhz + hz * sida * (FASTEN.bakhjul.x + 0.06)
        const ut = sida * (0.8 + rnd() * 4.2), bakat = 0.3 + rnd() * 2.6
        nyGnista(px, mark + 0.05, pz, k.vx * 0.86 + hx * ut - fx * bakat, 0.9 + rnd() * (niva === 2 ? 4.2 : 3), k.vz * 0.86 + hz * ut - fz * bakat, 0.2 + rnd() * 0.32, niva === 2 ? 0.023 : niva ? 0.019 : 0.01, 0.045, f, 0.6 + rnd() * 0.7, mark)
      }
      if (niva) {
        const puls = 0.75 + 0.25 * Math.sin(tid * 34 + i), s = (niva === 2 ? 0.5 : 0.55) * puls
        for (let sida = -1; sida < 2; sida += 2) sattEld(bakhx + hx * sida * (FASTEN.bakhjul.x + 0.04), mark + 0.1, bakhz + hz * sida * (FASTEN.bakhjul.x + 0.04), 0, 0, 1, 0, niva === 2 ? 0.42 : 0.34, f[0] * s, f[1] * s, f[2] * s, 1, 0)
        skenPaMark(bana, bakhx, k.y, bakhz, 1.25, f[0] * 0.09 * puls, f[1] * 0.09 * puls, f[2] * 0.09 * puls)
      }
    }

    // Turbo: lågor ur rören, sken på marken och glöd som blåser bakåt
    if (k.turbo <= 0) turbokraft[i] = 0; else if (!turbokraft[i]) turbokraft[i] = 1
    if (k.turbo > 0) {
      const s = turbokraft[i] * klamp(k.turbo / 0.25) * (0.92 + 0.08 * Math.sin(tid * 41 + i * 2)), nick = Math.sin(k.nick), lyft = 0.1 - nick
      for (let sida = -1; sida < 2; sida += 2) {
        const r = FASTEN.avgas, px = x + hx * sida * r.x - fx * r.z, pz = z + hz * sida * r.x - fz * r.z
        sattEld(px, y + r.y - nick * r.z, pz, (0.95 + 0.12 * Math.sin(tid * 63 + sida * 2)) * s, -fx, lyft, -fz, 0.17 * (0.6 + 0.4 * s), 5.5 * s, 1.5 * s, 0.22 * s, 0, 0.3 + 0.21 * sida + i * 0.07)
      }
      sattEld(x - fx * 1.3, y + 0.42, z - fz * 1.3, 0, 0, 1, 0, 0.75, 0.6 * s, 0.24 * s, 0.05 * s, 1, 0)
      const sken = s * klamp(1 - over * 0.8) // bleknar när karten lyfter
      if (sken > 0) skenPaMark(bana, x - fx * 1.4, k.y, z - fz * 1.4, 1.7 + over, 0.55 * sken, 0.2 * sken, 0.035 * sken)
      kvarOvrigt[i] = Math.min(3, kvarOvrigt[i] + 22 * tat * dt)
      while (kvarOvrigt[i] >= 1) { kvarOvrigt[i]--; const sida = rnd() < 0.5 ? -1 : 1; nyGnista(x + hx * sida * FASTEN.avgas.x - fx * 1.3, y + FASTEN.avgas.y, z + hz * sida * FASTEN.avgas.x - fz * 1.3, k.vx * 0.55 + ro(), 0.5 + rnd() * 1.4, k.vz * 0.55 + ro(), 0.25 + rnd() * 0.3, 0.009, 0.03, ORANGE, 0.5 + rnd() * 0.5, mark, 2, 2) }
    } else if (k.fika > 0) {
      // Ånga ur koppen ovanför karten
      kvarOvrigt[i] = Math.min(3, kvarOvrigt[i] + 13 * tat * dt)
      while (kvarOvrigt[i] >= 1) { kvarOvrigt[i]--; nyttMoln(x + ro() * 0.12, y + FASTEN.kopp + 0.1, z + ro() * 0.12, k.vx * 0.85, 0.4, k.vz * 0.85, 0.9 + rnd() * 0.5, 0.05, 0.2 + rnd() * 0.14, 0.42, ANGA, 0.55, -99, 1.5) }
    } else if (k.snurr > 0) {
      // Stjärnor runt huvudet
      kvarOvrigt[i] = Math.min(3, kvarOvrigt[i] + 14 * tat * dt)
      while (kvarOvrigt[i] >= 1) { kvarOvrigt[i]--; const a = tid * 7 + rnd() * TAU, c = Math.cos(a), s = Math.sin(a); nyBit(FORM.stjarna, x + c * 0.4, y + FASTEN.huvud + 0.1, z + s * 0.4, k.vx * 0.6 + c * 1.1, 1.6 + rnd(), k.vz * 0.6 + s * 1.1, 0.7 + rnd() * 0.3, 0.06, 0.06, GUL, 1.6, mark - 5, 6, 0.9) }
    } else if (k.vast > 0) {
      kvarOvrigt[i] = Math.min(2, kvarOvrigt[i] + 5 * tat * dt)
      while (kvarOvrigt[i] >= 1) { kvarOvrigt[i]--; const a = rnd() * TAU; nyGnista(x + Math.cos(a) * 0.5, y + 0.5 + rnd() * 0.7, z + Math.sin(a) * 0.5, k.vx * 0.95, 0.6, k.vz * 0.95, 0.35, 0.02, 0.03, REFLEX, 3.5, mark, 0.5, -1) }
    }

    // Fartstreck runt spelaren: i turbo, och svagare när man ligger i vindsug.
    const drag = egen && !lugn && k.mal === null ? Math.max(turbokraft[i] * klamp(k.turbo / 0.2), k.sug * 0.7) * klamp((fart - 6) / 6) : 0
    if (drag > 0) {
      const ux = k.vx / fart, uz = k.vz / fart
      kvarStreck[i] = Math.min(4, kvarStreck[i] + 120 * drag * mangd * dt)
      while (kvarStreck[i] >= 1) {
        kvarStreck[i]--
        const v = (rnd() * 1.24 - 0.12) * Math.PI, r = 1.5 + rnd() * 1.7, sid = Math.cos(v) * r, upp = Math.max(0.12, 0.75 + Math.sin(v) * r * 0.75), fram = 5 + rnd() * 9
        nyGnista(x + ux * fram - uz * sid, y + upp, z + uz * fram + ux * sid, ux * -13, 0, uz * -13, 0.36 + rnd() * 0.12, 0.011 + rnd() * 0.009, 0.2 + rnd() * 0.12, jul ? DIMMA : PARLSOCKER, (jul ? 0.7 : 1.9) * (0.5 + 0.5 * drag), y - 3, 0.3, 0)
      }
    }
  }

  // Händelserna -----------------------------------------------------------------------------------------
  const hitta = (lopp: Lopp, id: number) => { for (const k of lopp.karts) if (k.id === id) return k; return null }
  function handelse(h: Handelse, lopp: Lopp) {
    if (h.typ === 'rakna') return
    const k = hitta(lopp, h.kart), i = lopp.karts.indexOf(k!) % PLATSER
    if (!k) return
    const { x, z } = k, y = k.y + snodjup(x, z, k.y), fx = -Math.sin(k.rikt), fz = -Math.cos(k.rikt), egen = k.id === spelare, mark = golv(k, lopp.bana)
    switch (h.typ) {
      case 'rivstart':
        if (h.lyckad) { krans(7, x - fx * 0.7, y, z - fz * 0.7, 1.8, 0.7, 0.8, 0.9, 0.5, marken()); gnistsmall(14, x - fx, y + 0.3, z - fz, -fx * 3, -fz * 3, 1.5, 1.6, ORANGE, 0.8, mark) } else hjulspinn[i] = 0.9
        break
      case 'hopp': krans(4, x, y, z, 0.8, 0.3, 0.4, 0.5, 0.3, marken()); break
      case 'landning': {
        const s = klamp(h.styrka ?? 0.5), f = jul ? SNO : k.underlag === 'grus' ? DAMM : k.underlag === 'gras' || k.underlag === 'rabatt' ? JORD : ROK
        krans(5 + 8 * s, x, y, z, 1.6 + 2.4 * s, 0.5, 0.55 + 0.6 * s, 0.8, 0.34 + 0.25 * s, f)
        nyRing(x, mark, z, 0.5, 1.7 + 1.9 * s, 0.34, 0.45 + 0.15 * s, f, jul ? 0.45 : 0.6, 0.6)
        if (jul) bitsmall(12 * s, FORM.klump, x, y + 0.1, z, k.vx * 0.3, k.vz * 0.3, 2.4, 2.6, 0.026, 0.024, SNO, 0.8, mark, 1.1)
        break
      }
      case 'turbo':
        turbokraft[i] = Math.max(turbokraft[i], klamp((h.styrka ?? 1) * 1.5 - 0.1, 0.5))
        if ((h.styrka ?? 1) < 0.45) { gnistsmall(5, x - fx, y + 0.35, z - fz, k.vx * 0.6, k.vz * 0.6, 1.2, 1.4, ORANGE, 0.7, mark); break }
        krans(5, x - fx, y + 0.1, z - fz, 1.6, 0.6, 0.7, 0.6, 0.42, marken())
        if (egen) nyRing(x - fx * 0.8, mark, z - fz * 0.8, 0.4, 2, 0.3, 0.35, ORANGE, 0.16, 0) // i starten smäller det för alla sex
        gnistsmall(16, x - fx, y + 0.35, z - fz, k.vx * 0.5, k.vz * 0.5, 2.2, 2, ORANGE, 0.9, mark)
        break
      case 'gnista': {
        const f = h.niva === 2 ? ORANGE : BLA
        nyRing(x - fx * 0.5, mark, z - fz * 0.5, 0.35, 1.5 + h.niva * 0.35, 0.26, 0.38, f, 0.28, 0)
        gnistsmall(9 + 7 * h.niva, x - fx * 0.55, y + 0.12, z - fz * 0.55, k.vx * 0.8, k.vz * 0.8, 3.2, 2.8, f, 1, mark)
        break
      }
      case 'tillbaka': krans(8, x, y, z, 1.4, 1.2, 0.8, 0.9, 0.5, ANGA); bitsmall(8, FORM.stjarna, x, y + 0.8, z, 0, 0, 1.6, 3, 0.05, 0.05, GUL, 1.6, mark, 1.1, 6, 0.8); break
      case 'fikapaus': for (let n = 0; n < 6; n++) nyttMoln(x + ro() * 0.2, y + FASTEN.kopp, z + ro() * 0.2, k.vx * 0.8 + ro() * 0.5, 0.6 + rnd() * 0.6, k.vz * 0.8 + ro() * 0.5, 0.9 + rnd() * 0.5, 0.1, 0.38, 0.5, ANGA, 0.4, -99, 1.6); break
      case 'skyddad': nyRing(x, mark, z, 0.6, 2.4, 0.2, 0.5, REFLEX, 1.6, 0); gnistsmall(18, x, y + 0.8, z, k.vx, k.vz, 3.2, 2.2, REFLEX, 5, mark); break
      case 'krock': krock(h, k, mark); break
      case 'paket':
        // Omslaget: snören och pappersbitar i kartens färdriktning
        bitsmall(egen ? 16 : 9, FORM.ruta, x, y + 0.9, z, k.vx * 0.55, k.vz * 0.55, 2, 2.6, 0.035, 0.045, jul ? KONFETTI[0] : PAPP, 2.6, mark, 1.7)
        bitsmall(egen ? 6 : 3, FORM.stjarna, x, y + 1, z, k.vx * 0.7, k.vz * 0.7, 1.6, 2.6, 0.045, 0.045, GUL, 1.8, mark, 1, 6, 0.8)
        if (egen) nyRing(x, mark, z, 0.5, 1.9, 0.22, 0.4, GUL, 0.9, 0)
        break
      case 'fick': break
      case 'anvande':
        if (h.sak === 'bulle' || h.sak === 'bullar') { bitsmall(12, FORM.ruta, x + fx * 0.2, y + 1.05, z + fz * 0.2, k.vx * 0.8, k.vz * 0.8, 1.4, 2, 0.012, 0.012, PARLSOCKER, 1.4, mark, 1.1); bitsmall(8, FORM.klump, x + fx * 0.2, y + 1, z + fz * 0.2, k.vx * 0.8, k.vz * 0.8, 1.2, 1.7, 0.016, 0.014, SMULA, 1, mark, 1.1) }
        else if (h.sak === 'vast') { nyRing(x, mark, z, 0.4, 2, 0.24, 0.6, REFLEX, 1.4, 0); gnistsmall(14, x, y + 0.8, z, k.vx, k.vz, 2, 2.4, REFLEX, 4, mark) }
        else if (h.sak === 'pol') bitsmall(14, jul ? FORM.klump : FORM.droppe, x - fx, y + 0.5, z - fz, k.vx * 0.3 - fx * 1.5, k.vz * 0.3 - fz * 1.5, 1.2, 1.6, 0.013, jul ? 0.013 : 0.034, jul ? SNO : VATTEN, 0.6, mark, 0.9)
        else if (h.sak === 'klippare') bitsmall(12, jul ? FORM.klump : FORM.strå, x + fx, y + 0.2, z + fz, k.vx * 0.8, k.vz * 0.8, 1.6, 2, jul ? 0.02 : 0.007, jul ? 0.02 : 0.04, jul ? SNO : GRASGRON, 2.2, mark, 1.2)
        break
      case 'traff':
        if (h.med === 'boll') {
          bitsmall(jul ? 34 : 52, jul ? FORM.klump : FORM.droppe, x, y + 0.9, z, k.vx * 0.5, k.vz * 0.5, 3.6, 4.2, jul ? 0.032 : 0.013, jul ? 0.03 : 0.034, jul ? SNO : VATTEN, 0.7, mark, 1.3, 6)
          krans(7, x, y + 0.6, z, 2.2, 1, 0.8, 0.7, 0.55, jul ? SNO : DIMMA)
          nyRing(x, mark, z, 0.4, 2.5, 0.28, 0.5, jul ? SNO : DIMMA, 0.5, 0.45)
        } else if (h.med === 'pol') bitsmall(16, jul ? FORM.klump : FORM.droppe, x, y + 0.1, z, k.vx * 0.5, k.vz * 0.5, 2.6, 2.4, 0.014, jul ? 0.014 : 0.04, jul ? SNO : VATTEN, 0.6, mark, 0.9)
        else { bitsmall(22, jul ? FORM.klump : FORM.strå, x, y + 0.2, z, k.vx * 0.4, k.vz * 0.4, 2.8, 3.6, jul ? 0.024 : 0.008, jul ? 0.022 : 0.045, jul ? SNO : GRASGRON, 2, mark, 1.4, 12); gnistsmall(16, x, y + 0.2, z, k.vx * 0.5, k.vz * 0.5, 3, 2.6, VITGUL, 0.9, mark); krans(5, x, y, z, 1.6, 0.8, 0.8, 0.9, 0.5, marken()) }
        break
      case 'sigge':
        if (h.vad === 'spinner') { bitsmall(egen ? 14 : 6, FORM.stjarna, x, y + 0.8, z, k.vx * 0.7, k.vz * 0.7, 1.6, 2.8, 0.05, 0.05, GUL, 1.5, mark, 1.1, 6, 0.9); if (egen) nyRing(x, mark, z, 0.5, 2, 0.22, 0.45, GUL, 1, 0) }
        else krans(9, x, mark, z, 1.6, 0.7, 0.8, 1, 0.5, marken())
        break
      case 'varv': if (h.rekord && egen) konfetti(44, x, y + 1.2, z, k.vx * 1.7, 8, k.vz * 1.7, 3.4, mark); break
      case 'mal': maskin(k, h.plats); break
      case 'hittade': bitsmall(16, FORM.stjarna, x, y + 0.9, z, k.vx * 0.5, k.vz * 0.5, 2, 3.6, 0.055, 0.055, GUL, 1.7, mark, 1.4, 6, 0.9); nyRing(x, mark, z, 0.4, 2.2, 0.24, 0.5, GUL, 1.2, 0)
    }
  }
  function krock(h: Extract<Handelse, { typ: 'krock' }>, k: Kart, mark: number) {
    const s = klamp(h.styrka), { x, y, z } = h, vx = k.vx * 0.3, vz = k.vz * 0.3, slag = h.slag ?? '', n = 0.35 + s
    if (s < 0.06) return
    switch (slag) {
      case 'hack': case 'buske': case 'trad':
        if (slag !== 'trad' || !jul) bitsmall(70 * n, FORM.strå, x, y + 0.4, z, vx, vz, 4.2, 5.4, 0.023, 0.042, LOVGRON, 2.6, mark, 2.1, 10)
        if (jul) { bitsmall(18 * n, FORM.klump, x, y + 0.5, z, vx, vz, 1.6, 1.8, 0.03, 0.028, SNO, 1, mark, 1.3); krans(5 * n, x, y + 0.3, z, 0.9, 0.5, 0.7, 0.9, 0.5, SNO) }
        break
      case 'halm': bitsmall(60 * n, FORM.strå, x, y + 0.4, z, vx, vz, 4.4, 5.6, 0.009, 0.085, HALM, 2.9, mark, 2.6, 9); krans(4 * n, x, y, z, 1, 0.6, 0.7, 0.9, 0.32, DAMM); break
      case 'snogubbe': bitsmall(38, FORM.klump, x, y + 0.6, z, k.vx * 0.5, k.vz * 0.5, 2.8, 4, 0.055, 0.05, SNO, 0.7, mark, 1.8); krans(9, x, y + 0.3, z, 2, 1.2, 1, 1, 0.65, SNO); break
      case 'kartong': bitsmall(16 * n, FORM.ruta, x, y + 0.3, z, k.vx * 0.5, k.vz * 0.5, 3, 4, 0.05, 0.04, PAPP, 2, mark, 2, 8); break
      case 'sopkarl': bitsmall(14, FORM.ruta, x, y + 0.6, z, k.vx * 0.5, k.vz * 0.5, 1.7, 3.6, 0.045, 0.055, PARLSOCKER, 2.8, mark, 2.6, 8); break
      case 'kon': case 'boll': break
      default:
        gnistsmall(h.mot === 'kart' ? 10 * n : 20 * n, x, Math.max(y, mark + 0.25), z, vx, vz, 3, 2.4, VITGUL, 0.8, mark)
        if (h.mot !== 'kart' || s > 0.4) krans(4 * n, x, mark, z, 1, 0.5, 0.6, 0.7, 0.4, marken())
    }
  }
  /** Laddar konfettikanonerna, två i taget vid vägens kanter. */
  function maskin(k: Kart, plats: number) {
    const egen = k.id === spelare, skott = egen ? (plats <= 3 ? 7 : 3) : 1
    for (let i = 0; i < skott; i++) for (let sida = -1; sida < 2; sida += 2) {
      const c = konfettikast[kast]
      kast = (kast + 1) % konfettikast.length
      c.nar = tid + 0.05 + i * 0.36 + (sida > 0 ? 0.12 : 0); c.sida = sida; c.kart = egen ? k.id : -1
    }
  }
  /** Spelarens kanoner smäller en bit framför karten, så att den kör in i regnet. De andras står kvar vid mållinjen. */
  function skjut(lopp: Lopp, sida: number, id: number) {
    const { punkter, langd } = lopp.bana, k = id < 0 ? null : hitta(lopp, id), s = k ? k.s + 5 + Math.hypot(k.vx, k.vz) * 0.8 : 0
    const p = punkter[Math.floor(s / (langd / punkter.length)) % punkter.length], ut = sida * klamp(sida < 0 ? p.vanster : p.hoger, 1.8, 3.6), x = p.x - p.tz * ut, z = p.z + p.tx * ut
    const y = markVid(lopp.bana, x, z, s), mark = y + snodjup(x, z, y) + (jul ? 0.02 : 0)
    konfetti(k ? 58 : 20, x, mark + 0.5, z, p.tz * sida * 7.5 + p.tx * 2, 19, p.tz * 2 - p.tx * sida * 7.5, 3.6, mark)
    krans(3, x, mark, z, 0.8, 1.4, 0.6, 0.8, 0.5, ANGA)
  }

  return {
    grupp,
    get spelare() { return spelare }, set spelare(v) { spelare = v },
    get lugn() { return lugn }, set lugn(v) { lugn = v },
    get antal() { return { anrop: alla.filter((r) => r.levande).length, moln: moln.levande, bitar: bitar.levande, gnistor: gnistor.levande, spar: spar.levande } },
    uppdatera(lopp, handelser, dt, alfa) {
      tid += dt
      uT.value = tid
      elden = 0
      eld.borja()
      for (let i = 0; i < handelser.length; i++) handelse(handelser[i], lopp)
      if (dt > 0) {
        const karts = lopp.karts
        for (let i = 0; i < karts.length && i < PLATSER; i++) kor(karts[i], i, lopp.bana, dt, alfa, karts[i].id === spelare)
        for (let i = 0; i < konfettikast.length; i++) {
          const c = konfettikast[i]
          if (c.nar < 0 || c.nar > tid) continue
          c.nar = -1
          skjut(lopp, c.sida, c.kart)
        }
        for (let i = 0; i < lopp.foremal.length; i++) {
          const f = lopp.foremal[i]
          if (f.slag === 'klippare' && rnd() < 26 * mangd * dt) nyBit(jul ? FORM.klump : FORM.strå, f.x + ro() * 0.2, f.y + 0.1, f.z + ro() * 0.2, ro() * 1.5, 1.4 + rnd() * 1.6, ro() * 1.5, 1, jul ? 0.016 : 0.006, jul ? 0.016 : 0.032, jul ? SNO : GRASGRON, 2.4, f.y, 12)
          else if (f.slag === 'boll' && rnd() < 40 * mangd * dt) nyBit(jul ? FORM.klump : FORM.droppe, f.x, f.y, f.z, ro() * 0.5, 0.3, ro() * 0.5, 0.6, 0.01, jul ? 0.01 : 0.022, jul ? SNO : VATTEN, 0.6, f.y - 1.2, 4)
        }
      }
      for (let i = 0; i < alla.length; i++) alla[i].skicka(tid)
      eld.geo.instanceCount = elden
    },
    rensa() {
      for (const r of alla) r.tom()
      for (const c of konfettikast) c.nar = -1
      sista.fill(-1)
      hjulspinn.fill(0)
      turbokraft.fill(0)
    },
    kasta() {
      grupp.removeFromParent()
      for (const o of meshar) (o.material as MeshBasicNodeMaterial).dispose()
      for (const r of alla) r.geo.dispose()
      bild.dispose()
    }
  }
}
