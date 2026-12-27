/**
 * Gokartarna och deras förare. Ett skinnat nät per kart: kaross, förare, luva och väst i samma ritanrop, plus en remsa på marken
 * med skugga och strålkastarsken. Alla kartar delar material. Modellerna byggs av verktyg/blender/gokart_bygg.py.
 * Kartens egna mått: x höger, y upp, z bakåt (nosen mot -z), origo på marken mitt mellan axlarna.
 *
 *   const kartar = await skapaKarts(lopp.karts.map((k) => k.forare), ctx, { spelare: 0, spoke: lopp.val.spoke?.forare })
 *   scen.add(kartar.grupp)
 *   kartar.tittaBakat(0, styrning.bakat)               varje bild, före uppdatera
 *   kartar.uppdatera(lopp, handelser, dt, alfa)        varje bild, före kameran om den vill läsa `nod`. dt = 0 i paus
 * Platsen i listan är kartens id. Ett nytt lopp med samma förare går att köra vidare med samma kartar, tiden som hoppar bakåt nollställer dem.
 * Sätt `rorelse.skuggor = true` (varld/miljo) medan kartarna rör sig, annars ritas deras skuggor bara om var tredje bild.
 */
import {
  Bone, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, Group, InstancedMesh, IntType, Matrix4, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial,
  OneFactor, OneMinusSrcAlphaFactor, Quaternion, Skeleton, SkinnedMesh, Sphere, Vector3, Vector4, type Material, type Object3D
} from 'three/webgpu'
import * as TSL from 'three/tsl'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { SOL } from '../../../varld/ljus'
import { uNatt, uSno } from '../../../varld/miljo'
import { solriktning } from '../../../varld/plats'
import { slump } from '../../../varld/slump'
import type { Lage, Sammanhang } from '../../../varld/typer'
import { foljRorelse } from './sakyta'
import { snodjup } from './snodjup'
import { FORARE, STEG, type Bana, type Bilddel, type ForarId, type Handelse, type Kart, type Lopp } from '../typer'

const T = TSL as any // eslint-disable-line -- samma som i mark/brus.ts: läsbara uttryck, kontrolleras när shadern byggs
type Nod = any // eslint-disable-line

export const FORARID = Object.keys(FORARE) as ForarId[]
/** Startnumret följer föraren: 1 till 6 i samma ordning som i menyn. */
export const startnummer = (f: ForarId) => FORARID.indexOf(f) + 1
/** Var saker sitter på karten, i kartens egna mått. */
export const FASTEN = { avgas: { x: 0.3, y: 0.36, z: 0.95 }, bakhjul: { x: 0.495, z: 0.55 }, framhjul: { x: 0.487, z: -0.55 }, lampor: { x: 0.285, y: 0.135, z: -0.89 }, baklyktor: { x: 0.343, y: 0.165, z: 0.89 }, huvud: 1.3, kopp: 1.72 }

export interface KartVal {
  /** Vilken kart spelaren kör. På mellannivån får den fler trianglar än de andra. */
  spelare?: number
  /** Föraren i spökkarten. Kan också sättas senare med `sattSpoke`. */
  spoke?: ForarId | null
}
export interface Karts extends Bilddel {
  grupp: Group
  /** Kartens nod, mjukad och lutad, för kamera eller annat som ska sitta fast. */
  nod(id: number): Object3D | null
  /** Människans förare vrider huvudet bakåt så länge knappen är nere. Datorförarna sköter det själva. */
  tittaBakat(id: number, pa: boolean): void
  /** Ställer om kartarna till ett nytt startfält med samma förare. false = det går inte, bygg nya. Har loppet färre kartar göms resten. */
  ordna(forare: readonly ForarId[]): boolean
  /** Byter förare i spökkarten, eller tar bort den. Den syns bara när loppet har ett `spokeLage`. */
  sattSpoke(forare: ForarId | null): void
  sattLage(lage: Lage): void
}

// Modellen --------------------------------------------------------------------------------------------

type P3 = [number, number, number]
interface Bitar { lage: Float32Array; normal: Float32Array; farg: Uint8Array; data: Uint8Array; ben: Uint8Array; vikt: Uint8Array; index: Uint16Array; antal: number }
interface Modell { nat: Map<string, Bitar>; ben: string[]; leder: Record<string, P3>; forare: Map<string, Record<string, P3>>; rattaxel: P3 }

async function hamta(niva: 'hog' | 'lag'): Promise<Modell> {
  const { scene } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}tillgangar/spel/gokart_${niva}.glb`)
  const u = scene.userData as { ben: string[]; leder: Record<string, P3>; rattaxel: P3 }, m: Modell = { nat: new Map(), forare: new Map(), ben: u.ben, leder: u.leder, rattaxel: u.rattaxel }
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return
    const g = o.geometry as BufferGeometry, a = (n: string) => g.getAttribute(n), n = a('position').count, s = o.scale.x
    const b: Bitar = { lage: new Float32Array(n * 3), normal: new Float32Array(n * 3), farg: new Uint8Array(n * 4), data: new Uint8Array(n * 4), ben: new Uint8Array(n * 4), vikt: new Uint8Array(n * 4), index: new Uint16Array(g.index!.array), antal: n }
    const P = a('position'), N = a('normal'), F = a('color'), D = a('_data'), J = a('skinIndex'), W = a('skinWeight')
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
      if (k < 3) { b.lage[i * 3 + k] = P.getComponent(i, k) * s; b.normal[i * 3 + k] = N.getComponent(i, k) }
      b.farg[i * 4 + k] = Math.round(F.getComponent(i, k) * 255); b.data[i * 4 + k] = Math.round(D.getComponent(i, k) * 255); b.ben[i * 4 + k] = J.getComponent(i, k); b.vikt[i * 4 + k] = Math.round(W.getComponent(i, k) * 255)
    }
    m.nat.set(o.name, b)
    if (o.userData.leder?.bal) m.forare.set(o.name, o.userData.leder)
    g.dispose()
    ;(o.material as Material).dispose()
  })
  return m
}

/** Slår ihop bitarna till ett nät och fyller i de två färgerna. Ger också var i indexet varje bit börjar. */
function slaIhop(delar: Bitar[], farg: Color, farg2: Color) {
  const n = delar.reduce((s, d) => s + d.antal, 0), g = new BufferGeometry(), start: number[] = [0], ytor = [farg, farg2].map((c) => [c.r, c.g, c.b])
  const lage = new Float32Array(n * 3), normal = new Float32Array(n * 3), f = new Uint8Array(n * 4), data = new Uint8Array(n * 4), ben = new Uint8Array(n * 4), vikt = new Uint8Array(n * 4), index = new Uint16Array(delar.reduce((s, d) => s + d.index.length, 0))
  let v = 0, t = 0
  for (const d of delar) {
    lage.set(d.lage, v * 3); normal.set(d.normal, v * 3); f.set(d.farg, v * 4); data.set(d.data, v * 4); ben.set(d.ben, v * 4); vikt.set(d.vikt, v * 4)
    for (let i = 0; i < d.index.length; i++) index[t + i] = d.index[i] + v
    for (let i = v; i < v + d.antal; i++) {
      const plats = data[i * 4 + 3] & 15
      // färgerna ligger som roten ur, så att de mörka tonerna räcker till med åtta bitar
      if (plats) for (let k = 0; k < 3; k++) f[i * 4 + k] = Math.round(255 * Math.sqrt((f[i * 4 + k] / 255) ** 2 * ytor[plats - 1][k]))
      data[i * 4 + 3] >>= 4
    }
    v += d.antal; t += d.index.length
    start.push(t)
  }
  g.setAttribute('position', new BufferAttribute(lage, 3))
  g.setAttribute('normal', new BufferAttribute(normal, 3))
  g.setAttribute('farg', new BufferAttribute(f, 4, true))
  g.setAttribute('data', new BufferAttribute(data, 4, true))
  const si = new BufferAttribute(ben, 4)
  si.gpuType = IntType // heltal hela vägen in i shadern
  g.setAttribute('skinIndex', si)
  g.setAttribute('skinWeight', new BufferAttribute(vikt, 4, true))
  g.setIndex(new BufferAttribute(index, 1))
  return { g, start }
}

// Material --------------------------------------------------------------------------------------------

/** Per kart: x = broms, y = västens sken, z = turbo, w = blink efter en träff. */
const sken = () => T.uniform(new Vector4()).onObjectUpdate(({ object }: { object: Object3D }) => object.userData.sken)

/**
 * Hela karten i ett material. `farg` = roten ur färgen + råhet, `data` = metall, skymning, mönster, lampa.
 * Mönster: 1 lack, 2 däck, 3 päls, 4 tyg, 5 fjäder, 6 reflex, 7 västtyg, 8 kylare. Lampa: 1 fram, 2 bak, 3 avgasrör.
 */
function kartmaterial() {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide }), c = T.attribute('farg', 'vec4'), d = T.attribute('data', 'vec4'), p = T.positionGeometry, s = sken()
  const ar = (v: Nod, i: number) => T.step(T.abs(v.mul(255).sub(i)), 0.5), M = (i: number) => ar(d.z, i), lampa = (i: number) => ar(d.w, i)
  m.shadowSide = DoubleSide
  const yta = T.Fn(() => {
    const farg = c.xyz.mul(c.xyz).toVar(), ra = c.w.toVar(), metall = d.x.toVar(), glod = T.vec3(0).toVar()
    const ndv = T.normalView.dot(T.positionViewDirection).clamp(0, 1).toVar(), kant = T.float(1).sub(ndv).toVar(), upp = T.normalWorldGeometry.y
    // Hjulens egna mått: vinkel runt navet, och tvärs över banan
    const fram = T.step(p.z, 0), nav = T.mix(T.vec2(0.14, 0.55), T.vec2(0.13, -0.55), fram), y = p.y.sub(nav.x), z = p.z.sub(nav.y), vinkel = T.atan(y, z), tvars = p.x.abs().sub(0.491)
    const dack = M(2), pals = M(3), tyg = M(4), lack = M(1)
    const n = T.mx_noise_float(T.mix(T.mix(p.mul(T.mix(7, 210, tyg)), p.mul(T.vec3(95, 26, 95)), pals), T.vec3(vinkel.mul(3), tvars.mul(60), nav.y), dack)).toVar()
    // Slicks: nötta fläckar så att man ser att de rullar. Vinter: mönster med dubb och packad snö.
    const slicks = T.mix(farg, T.vec3(0.055), T.smoothstep(0.05, 0.7, n).mul(0.6))
    const varv = vinkel.mul(18 / Math.PI).add(tvars.abs().mul(16)), klack = T.smoothstep(0.30, 0.38, T.abs(T.fract(varv).sub(0.5))), ratt = T.smoothstep(0.006, 0.004, T.abs(tvars.abs().sub(0.026)))
    const spar = T.max(klack, ratt), dubb = T.smoothstep(0.19, 0.12, T.length(T.vec2(T.fract(varv.mul(0.5)).sub(0.25).mul(2.1), T.fract(tvars.mul(28)).sub(0.5)))), vinter = T.mix(T.mix(T.vec3(0.030), T.vec3(0.55, 0.60, 0.68), spar.mul(n.mul(0.4).add(0.62))), T.vec3(0.75), dubb)
    farg.assign(T.mix(farg, T.mix(slicks, vinter, uSno), dack))
    ra.assign(T.mix(ra, T.mix(ra, 0.35, dubb.mul(uSno)), dack)); metall.addAssign(dubb.mul(dack).mul(uSno))
    // Päls och tyg får ludd i kanterna, päls också strån
    farg.mulAssign(n.mul(pals.mul(0.20).add(tyg.mul(0.07))).add(1))
    farg.addAssign(farg.mul(0.75).add(0.045).mul(kant.pow(2.5)).mul(pals.add(tyg.mul(0.45))))
    // Skatans fjädrar skiftar från blått till grönt
    farg.addAssign(T.mix(T.vec3(0.006, 0.030, 0.095), T.vec3(0.004, 0.110, 0.075), T.smoothstep(0.25, 0.75, kant)).mul(M(5)))
    farg.mulAssign(T.float(1).sub(T.smoothstep(0.30, 0.45, T.abs(T.fract(p.y.mul(95)).sub(0.5))).mul(M(8)).mul(0.75)))
    // Lite damm nertill på dagen, saltstänk och snö på vintern
    const lag = T.smoothstep(0.17, 0.03, p.y.add(n.mul(0.05))).mul(lack)
    farg.assign(T.mix(farg, T.mix(T.vec3(0.16, 0.14, 0.11), T.vec3(0.55, 0.57, 0.60), uSno), lag.mul(T.mix(0.35, 0.7, uSno))))
    const sno = T.smoothstep(0.80, 0.97, upp.add(n.mul(0.16))).mul(uSno).mul(lack).mul(0.85).toVar()
    farg.assign(T.mix(farg, T.vec3(0.86, 0.90, 0.96), sno)); ra.assign(T.mix(ra, 0.8, T.max(sno, lag.mul(0.6))))
    // Ljus: reflexband och västtyg, lampor, hett avgasrör, blink efter träff
    const f1 = lampa(1), f2 = lampa(2)
    glod.addAssign(farg.mul(M(6).mul(T.float(0.10).add(uNatt.mul(0.35)).add(s.y.mul(1.5))).add(M(7).mul(T.float(0.22).add(uNatt.mul(0.06)).add(s.y.mul(0.5))))))
    glod.addAssign(T.vec3(1, 0.86, 0.62).mul(f1).mul(uNatt).mul(7)); glod.addAssign(T.vec3(1, 0.025, 0.02).mul(f2).mul(uNatt.mul(1.6).add(s.x.mul(T.mix(5, 4, uNatt)))))
    glod.addAssign(T.vec3(1, 0.22, 0.03).mul(lampa(3)).mul(s.z).mul(3)); glod.addAssign(farg.mul(0.6).add(0.10).mul(s.w))
    return T.mat3(farg, T.vec3(ra, metall, 0), glod)
  })().toVar()
  m.colorNode = yta.element(0)
  m.roughnessNode = yta.element(1).x
  m.metalnessNode = yta.element(1).y.clamp(0, 1)
  m.emissiveNode = yta.element(2)
  m.aoNode = d.y
  return m
}

/** Spökkarten: ljus och genomskinlig, tätast i kanterna. */
function spokmaterial() {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false }), c = T.attribute('farg', 'vec4'), kant = T.float(1).sub(T.normalView.dot(T.positionViewDirection).clamp(0, 1))
  m.colorNode = T.mix(T.vec3(0.55, 0.80, 1), c.xyz.mul(c.xyz).add(0.1), 0.35).mul(T.mix(1.05, 0.55, uNatt)).mul(kant.mul(0.8).add(0.7))
  m.opacityNode = kant.pow(1.6).mul(0.62).add(0.20)
  const djup = new MeshBasicNodeMaterial({ transparent: true, colorWrite: false })
  return { m, djup }
}

/** Remsorna under kartarna: kontaktskugga, och på natten skenet från lamporna. Allt förmultiplicerat, så att ljus och skugga ryms i ett ritanrop för alla. */
function markmaterial(lag: boolean, nyar: boolean) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })
  const l = T.attribute('mark', 'vec4'), broms = T.attribute('broms', 'float') // l: skuggans styrka, solens skugga i sidled och längs, höjd över marken
  const q = T.attribute('lokal', 'vec2'), lada = (p: Nod, hx: number, hz: number, mjuk: Nod | number) => T.smoothstep(mjuk, 0, T.length(T.max(T.abs(p).sub(T.vec2(hx, hz)), 0)))
  // Ljusets del dras mot kameran längs synlinjen. Den ligger kvar på samma plats i bilden, men skyms inte av spår i snön.
  const motKam = T.cameraPosition.sub(T.modelWorldMatrix.mul(T.vec4(T.positionGeometry, 1)).xyz)
  m.positionNode = T.positionGeometry.add(motKam.div(motKam.length()).mul(T.smoothstep(-1.0, -2.6, q.y).mul(motKam.length().mul(0.03).min(0.3))))
  m.colorNode = T.vec3(0)
  m.outputNode = T.Fn(() => {
    const mjuk = l.w.mul(0.8).add(0.34), kropp = lada(q, 0.40, 0.72, mjuk).pow(1.4).mul(0.62), h = q.abs().sub(T.vec2(0.49, 0.55)).div(T.vec2(0.13, 0.15)), hjul = T.exp(h.dot(h).negate()).mul(0.7).mul(T.smoothstep(0.12, 0, l.w))
    let skugga = T.float(1).sub(T.float(1).sub(kropp).mul(T.float(1).sub(hjul)))
    // På lägsta nivån ritas solens skuggkarta sällan om, så där får remsan stå för hela skuggan
    if (lag) skugga = T.max(skugga, T.max(lada(q.sub(l.yz.mul(0.45)), 0.42, 0.62, 0.22), lada(q.sub(l.yz.mul(0.95)), 0.16, 0.16, 0.2)).mul(0.66).mul(T.float(1).sub(uNatt)))
    const fram = q.y.negate().sub(0.86).toVar(), stral = (x: number) => { const t = q.x.sub(x).div(fram.max(0).mul(0.25).add(0.12)); return T.exp(t.mul(t).mul(-1.7)) }
    const ljus = stral(0.285).add(stral(-0.285)).mul(T.smoothstep(0, 0.55, fram)).mul(nyar ? T.exp(fram.max(0).mul(-0.36)).add(T.exp(fram.max(0).mul(-0.1)).mul(lag ? 0.42 : 0.27)).mul(T.smoothstep(16.4, 8.0, fram)) : T.exp(fram.max(0).mul(-0.36)).mul(T.smoothstep(7.4, 4.0, fram))).mul(uNatt)
    const b = q.sub(T.vec2(0, 1.15)), bak = T.exp(b.mul(b).dot(T.vec2(3.2, 5.5)).negate()).mul(T.smoothstep(0.8, 1.0, q.y)).mul(uNatt.mul(0.045).add(broms.mul(T.mix(0.05, 0.10, uNatt))))
    const sno = uSno.mul(0.6).add(0.4)
    return T.vec4(T.vec3(1, 0.80, 0.52).mul(ljus).mul(sno).mul(nyar && !lag ? 0.3 : 0.36).add(T.vec3(1, 0.05, 0.03).mul(bak)), skugga.mul(l.x))
  })()
  m.blending = CustomBlending
  m.blendSrc = OneFactor
  m.blendDst = OneMinusSrcAlphaFactor
  return m
}

// En figur: skelett och rörelser ------------------------------------------------------------------------

const { abs, cos, exp, max, min, sin, sqrt, PI } = Math, TAU = PI * 2
const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const vinkel = (a: number) => a - TAU * Math.round(a / TAU)
/** Jämn inbromsning mot ett mål, oberoende av bildtakten. */
const mot = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - exp(-k * dt))

const _a = new Vector3(), _b = new Vector3(), _u = new Vector3(), _w = new Vector3(), _x = new Vector3(), _p = new Vector3(), _s = new Vector3(), _t = new Vector3(), _f = new Vector3()
const _q = new Quaternion(), _q2 = new Quaternion(), _qr = new Quaternion(), _m = new Matrix4()

/** Vridning som lägger x-axeln längs u med armens plan tvärs mot w. */
function armram(u: Vector3, w: Vector3, ut: Quaternion) {
  _x.crossVectors(w, u).normalize()
  return ut.setFromRotationMatrix(_m.makeBasis(u, _x, _w.crossVectors(u, _x)))
}

interface Arm { sida: number; S: Vector3; E: Vector3; H: Vector3; hand: Vector3; L1: number; L2: number; over: Bone; under: Bone; hb: Bone; q1: Quaternion; q2: Quaternion; fri: number }

/** Fjäder: läge och fart ligger bredvid varandra i en gemensam lista. */
function fjader(d: Float32Array, i: number, mal: number, styv: number, damp: number, dt: number) {
  if (dt > 0.034) dt = 0.034 // håller sig lugn även när bilden hackar
  d[i + 1] += ((mal - d[i]) * styv - d[i + 1] * damp) * dt
  d[i] = klamp(d[i] + d[i + 1] * dt, -1.5, 1.5)
  return d[i]
}
const F = { svansY: 0, svansX: 2, toppY: 4, toppX: 6, oron: 8, luvaX: 10, luvaZ: 12, sprotX: 14, sprotZ: 16, kaross: 18, huvudX: 20, huvudZ: 22, antal: 24 }

class Figur {
  readonly rot = new Group()
  readonly mesh: SkinnedMesh
  readonly djup: SkinnedMesh | null = null
  readonly sken = new Vector4(0, 0, 0, 0)
  readonly mark = new Vector4(1, 0, 0, 0)
  bakat = false
  private b: Record<string, Bone> = {}
  private vila: Record<string, Vector3> = {}
  private armar: Arm[]
  private axel: Vector3
  private rattnav: Vector3
  private fj = new Float32Array(F.antal)
  private skelett: Skeleton
  private start: number[]
  private g: BufferGeometry
  private rnd: () => number
  // mjukade värden
  private rull = 0; private styr = 0; private lutZ = 0; private lutX = 0; private gir = 0; private ax = 0; private ay = 0; private blick = 0; private blinka = 2; private tid = 0; private sneglar = 0; private nastaSnegel = 3
  private forrikt = 0; private forfart = 0; private forvy = 0; private forsta = true; private hojd = 0; private sno = [0, 0, 0]; private glad = 0; private spinn = 0; private jul = false; private fikat = 0; private kast = 0; private haj = 0; private svans = 1

  constructor(readonly forare: ForarId, modell: Modell, material: Material, djup: Material | null, fro: number) {
    const f = FORARE[forare], nat = (n: string) => { const x = modell.nat.get(n); if (!x) throw new Error(`Gokartmodellen saknar ${n}`); return x }
    // Luvan först och västen sist, så att bägge kan tändas och släckas genom att bara rita en del av indexet
    const { g, start } = slaIhop([nat(`${forare}_luva`), nat(forare), nat('kart'), nat(`siffra_${startnummer(forare)}`), nat(`${forare}_vast`)], new Color(f.farg), new Color(f.farg2))
    this.g = g
    this.start = start
    this.rnd = slump(fro * 7919 + 13)
    const leder = { ...modell.leder, ...modell.forare.get(forare)! }, foralder: Record<string, string> = { ratt: 'chassi', bal: 'chassi', huvud: 'bal', ora_v: 'huvud', ora_h: 'huvud', ogon: 'huvud', svans1: 'chassi', svans2: 'svans1', svans3: 'svans2', luva1: 'huvud', luva2: 'luva1', vast: 'bal', antenn1: 'chassi', antenn2: 'antenn1' }
    const ben = modell.ben.map((n) => { const o = new Bone(); o.name = n; this.b[n] = o; return o })
    for (const n of modell.ben) {
      const p = leder[n], uppat = /^(arm|under|hand)_/.test(n) ? 'chassi' : foralder[n], q = uppat ? leder[uppat] : [0, 0, 0]
      this.b[n].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2])
      this.b[n].rotation.order = 'YXZ'
      this.vila[n] = this.b[n].position.clone()
      if (uppat) this.b[uppat].add(this.b[n])
    }
    this.mesh = new SkinnedMesh(g, material)
    this.mesh.name = `gokart ${forare}`
    this.mesh.userData.sken = this.sken
    this.mesh.boundingSphere = new Sphere(new Vector3(0, 0.75, 0.05), 1.35)
    this.rot.rotation.order = 'YXZ'
    for (const n of modell.ben) if (!foralder[n] && !/^(arm|under|hand)_/.test(n)) this.rot.add(this.b[n])
    this.rot.add(this.mesh)
    this.rot.updateMatrixWorld(true)
    this.skelett = new Skeleton(ben)
    this.mesh.bind(this.skelett, this.mesh.matrixWorld)
    if (djup) {
      this.djup = new SkinnedMesh(g, djup)
      this.djup.boundingSphere = this.mesh.boundingSphere
      this.djup.bind(this.skelett, this.mesh.matrixWorld)
      this.djup.renderOrder = 5
      this.mesh.renderOrder = 6
      this.rot.add(this.djup)
    }
    const C = leder.chassi, v = (n: string) => new Vector3(leder[n][0] - C[0], leder[n][1] - C[1], leder[n][2] - C[2])
    this.axel = new Vector3(...modell.rattaxel).normalize()
    this.rattnav = v('ratt')
    this.armar = ['h', 'v'].map((s) => {
      const S = v(`arm_${s}`), E = v(`under_${s}`), H = v(`handled_${s}`), u = E.clone().sub(S), w = H.clone().sub(E), n = new Vector3().crossVectors(u, w).normalize()
      return { sida: s === 'h' ? 1 : -1, S, E, H, hand: v(`hand_${s}`), L1: u.length(), L2: w.length(), over: this.b[`arm_${s}`], under: this.b[`under_${s}`], hb: this.b[`hand_${s}`], q1: armram(u.normalize(), n, new Quaternion()).invert(), q2: armram(w.normalize(), n, new Quaternion()).invert(), fri: 0 }
    })
    this.tack(false, false)
  }

  private tack(jul: boolean, vast: boolean) {
    const s = this.start, fran = jul ? 0 : s[1], till = vast ? s[5] : s[4]
    this.jul = jul
    if (this.g.drawRange.start !== fran || this.g.drawRange.count !== till - fran) this.g.setDrawRange(fran, till - fran)
  }
  sattJul(jul: boolean) { this.jul = jul }
  /** Ritar ingenting men finns kvar i scenen, så att shadern är färdig när figuren ska synas. */
  dolj() { this.g.setDrawRange(0, 0) }

  /** Knuffar huvudet och karossen. dx och dz i kartens ram. */
  stot(kraft: number, dx = 0, dz = 0) {
    const d = this.fj
    d[F.huvudX + 1] += dz * kraft * 5; d[F.huvudZ + 1] -= dx * kraft * 5; d[F.kaross + 1] -= kraft * 0.5; d[F.oron + 1] += kraft * 6; d[F.toppX + 1] += kraft * 5; d[F.sprotX + 1] += kraft * 4
  }
  landa(kraft: number) { this.stot(kraft, 0, 0.3); this.fj[F.kaross + 1] -= kraft * 1.4 }
  kastaSak() { this.kast = 0.42 }
  jubla(plats: number) { this.glad = plats <= 3 ? 2 : 1 }
  hoppsan() { this.haj = 1.2 }
  /** Slutar jubla och glömmer rörelserna, inför nästa lopp. */
  nolla() { this.glad = this.kast = this.haj = this.fikat = this.sneglar = 0; this.fj.fill(0); this.forsta = true }

  /** Ställer figuren. `bakom` = någon ligger tätt bakom, då sneglar föraren över axeln ibland. */
  stall(k: Kart, bana: Bana | null, dt: number, alfa: number, bakom: boolean) {
    const bak = (1 - alfa) * STEG, { b, vila, fj, rot } = this, x = k.x - k.vx * bak, z = k.z - k.vz * bak, y = k.y - k.vy * bak, jul = this.jul
    const forst = this.forsta
    if (this.forsta) { this.forrikt = k.rikt; this.forfart = k.fart; this.forvy = k.vy; this.forsta = false }
    const steg = dt > 0 ? dt : 1 / 60, dg = vinkel(k.rikt - this.forrikt)
    this.forrikt = k.rikt
    if (abs(dg) < 1.2) this.gir = mot(this.gir, dg / steg, 14, dt)
    // I jul åker karten uppe på snön. Varje hjul känner sin höjd, så att den kränger över plogvallen, och snön ger efter lite
    if (jul) {
      const c = cos(k.rikt), s = sin(k.rikt), h = (a: number, b: number) => snodjup(x + a * c + b * s, z - a * s + b * c, y) * 0.85, { x: B, z: L } = FASTEN.bakhjul
      const fv = h(-B, -L), fh = h(B, -L), bv = h(-B, L), bh = h(B, L), nu = [(fv + fh + bv + bh) / 4, (fv + fh - bv - bh) / (4 * L), (fh + bh - fv - bv) / (4 * B)]
      nu.forEach((v, i) => (this.sno[i] = forst ? v : mot(this.sno[i], v, 25, dt)))
    }
    const sno = this.sno
    rot.position.set(x, y + sno[0], z)
    rot.rotation.set(k.nick + sno[1], k.rikt - this.gir * bak, k.krang + sno[2])
    if (dt <= 0) return
    this.tid += dt
    const t = this.tid + this.mesh.id, fart = k.fart, full = klamp(abs(fart) / 15), spinner = k.snurr > 0, iluft = k.luft
    this.ax = mot(this.ax, klamp((fart - this.forfart) / dt, -30, 30), 10, dt)
    this.ay = mot(this.ay, klamp((k.vy - this.forvy) / dt, -40, 40), 18, dt)
    this.forfart = fart; this.forvy = k.vy
    this.styr = mot(this.styr, spinner ? sin(t * 14) * 0.8 : k.hjul, 22, dt)
    const sid = klamp(fart * -this.gir, -22, 22), styr = this.styr // positivt = kraft när det går åt höger

    // Kaross: fjädring, motorns skakning och ojämnheter
    const strav = k.underlag === 'gras' ? 1 : k.underlag === 'rabatt' ? 1.4 : k.underlag === 'grus' ? 0.7 : k.underlag === 'sten' ? 0.25 : 0.08, skak = iluft ? 0 : strav * full
    fjader(fj, F.kaross, iluft ? 0.02 : -klamp(this.ay, -12, 12) * 0.0006, 620, 26, dt)
    const c = b.chassi
    c.position.y = vila.chassi.y + klamp(fj[F.kaross], -0.045, 0.05) + sin(t * 88) * 0.0011 + (sin(t * 31) + sin(t * 47.3)) * 0.0045 * skak
    c.rotation.set(klamp(this.ax * 0.0022, -0.045, 0.045) + sin(t * 37) * 0.007 * skak, 0, klamp(sid * 0.0026, -0.05, 0.05) + sin(t * 29.1) * 0.010 * skak)

    // Hjul: rullar, styr, bakhjulen spinner i sladd och vid turbo
    this.rull = (this.rull + (fart * dt) / 0.13) % (TAU * 14) // framhjulen har radien 13 cm och bakhjulen 14
    this.spinn = (this.spinn + (k.sladd ? 9 : k.turbo > 0 ? 6 : spinner ? -8 : 0) * dt) % TAU
    const ut = -styr * 0.46
    b.hjul_fv.rotation.set(-this.rull, ut, 0); b.hjul_fh.rotation.set(-this.rull, ut, 0)
    b.hjul_bv.rotation.x = b.hjul_bh.rotation.x = (-this.rull * 13) / 14 - this.spinn
    _qr.setFromAxisAngle(this.axel, -styr * 1.25)
    b.ratt.quaternion.copy(_qr)

    // Kroppen lutar sig in i kurvan, bakåt när det går undan och framåt i bromsning
    const vila_ = this.glad ? 0.5 : 1
    this.lutZ = mot(this.lutZ, (-klamp(styr * 0.20 * klamp(abs(fart) / 5) + k.sladd * 0.13, -0.33, 0.33) * (spinner ? 0 : 1) + (spinner ? sin(t * 11) * 0.12 : 0)) * vila_, 9, dt)
    this.lutX = mot(this.lutX, klamp(this.ax * 0.011, -0.20, 0.11) - full * 0.05 + (k.turbo > 0 ? 0.10 : 0) + (k.fika > 0 ? 0.10 : 0) + (iluft ? -0.08 : 0), 8, dt)
    fjader(fj, F.huvudX, 0, 130, 11, dt); fjader(fj, F.huvudZ, 0, 130, 11, dt)

    // Blicken: in i kurvan, bakåt på begäran, en snegling när någon ligger tätt bakom
    this.nastaSnegel -= dt
    if (bakom && this.nastaSnegel < 0 && !k.manniska && !spinner && k.fika <= 0) { this.sneglar = 0.55 + this.rnd() * 0.5; this.nastaSnegel = 3 + this.rnd() * 6 }
    this.sneglar = max(0, this.sneglar - dt)
    const over = this.mesh.id % 2 ? 1 : -1, helt = this.bakat ? 1 : this.sneglar > 0 ? 0.62 : 0
    this.blick = mot(this.blick, helt * over, helt ? 13 : 9, dt)
    const bl = this.blick, bort = min(1, abs(bl) * 1.6)
    b.bal.rotation.set(this.lutX + abs(bl) * 0.05, bl * 0.62, this.lutZ + fj[F.huvudZ] * 0.35)
    this.fikat = mot(this.fikat, k.fika > 0 ? 1 : 0, 10, dt)
    b.huvud.rotation.set(-this.lutX * 0.55 + fj[F.huvudX] * 0.6 + this.fikat * 0.20 + (this.glad ? 0.10 + sin(t * 9) * 0.05 : 0) + sin(t * 33) * 0.010 * skak, (-styr * 0.42 - k.sladd * 0.12) * (1 - bort) + bl * 1.72 + sin(t * 0.7) * 0.05 * (1 - full), -this.lutZ * 0.62 + fj[F.huvudZ] * 0.6 + (spinner ? sin(t * 13 + 1) * 0.22 : 0))
    // Blinkar, blundar gott vid fikat och spärrar upp ögonen när något händer
    this.blinka -= dt
    if (this.blinka < -0.13) this.blinka = 1.6 + this.rnd() * 3.6
    this.haj = max(0, this.haj - dt)
    const oga = this.haj > 0 ? 1.20 : this.fikat > 0.5 ? 0.14 : this.blinka < 0 ? 0.10 : 1
    b.ogon.scale.set(this.haj > 0 ? 1.10 : 1, mot(b.ogon.scale.y, oga, 45, dt), 1)

    // Öron, svans, luva och spröt fjädrar efter
    const vind = full * full, or = fjader(fj, F.oron, 0, 210, 9, dt), flax = sin(t * 23) * 0.02 * vind
    b.ora_h.rotation.set(vind * 0.24 + or * 0.5 + flax, 0, -or * 0.35); b.ora_v.rotation.set(vind * 0.24 + or * 0.5 - flax, 0, or * 0.35)
    const sy = fjader(fj, F.svansY, klamp(-this.gir * 0.10 - sid * 0.010, -0.5, 0.5) + sin(t * 1.9) * 0.05 * (1 - full * 0.6) + (this.glad ? sin(t * 8) * 0.22 : 0), 70, 7, dt), sx = fjader(fj, F.svansX, klamp(-this.ax * 0.007 - this.ay * 0.006, -0.22, 0.26) + vind * 0.08, 80, 8, dt)
    const ty = fjader(fj, F.toppY, sy * 1.5, 95, 6, dt), tx = fjader(fj, F.toppX, sx * 1.4 + sin(t * 5.1) * 0.03 * full, 95, 6, dt)
    // Ekorrens svans skymmer vägen för den som kör den. Medan man kör hålls den låg och lite åt sidan
    const lag = (this.svans = mot(this.svans, this.forare === 'ekorre' && k.manniska && k.mal === null ? 0.6 : 1, 2, dt))
    b.svans1.scale.setScalar(lag)
    b.svans1.rotation.set(sx * 0.35, sy * 0.25, -sy * 0.5 - (1 - lag) * 0.6); b.svans2.rotation.set(sx * 0.6, 0, -ty * 0.45); b.svans3.rotation.set(tx * 0.8, 0, -(ty * 1.6 - sy) * 0.5)
    if (jul) { const lx = fjader(fj, F.luvaX, vind * 0.35 - klamp(this.ax * 0.02, -0.4, 0.4) - klamp(this.ay * 0.02, -0.4, 0.4), 60, 5, dt), lz = fjader(fj, F.luvaZ, klamp(sid * 0.028, -0.6, 0.6), 60, 5, dt); b.luva2.rotation.set(lx, 0, lz); b.luva1.rotation.set(lx * 0.10, 0, lz * 0.08) }
    const ax = fjader(fj, F.sprotX, vind * 0.20 - klamp(this.ax * 0.012, -0.25, 0.25), 120, 3.2, dt), az = fjader(fj, F.sprotZ, klamp(sid * 0.012, -0.25, 0.25) + sin(t * 7) * 0.012 * (0.3 + full), 120, 3.2, dt)
    b.antenn1.rotation.set(ax * 0.6, 0, az * 0.6); b.antenn2.rotation.set(ax * 0.9, sin(t * 17) * 0.25 * full, az * 0.9)

    // Armarna: händerna sitter på ratten tills de har annat för sig
    this.kast = max(0, this.kast - dt)
    for (const a of this.armar) this.arm(a, t, k.mal !== null && this.glad === 2 ? 1 : this.glad && a.sida > 0 ? 1 : 0, dt)

    // Sken: bromsljus, väst, varmt avgasrör, blink efter träff
    const bromsar = this.ax < -5 && fart > 1 && !spinner, s = this.sken
    s.x = mot(s.x, bromsar ? 1 : 0, 18, dt)
    s.y = k.vast > 0 ? (0.55 + 0.45 * sin(t * (k.vast < 1.5 ? 26 : 8))) * min(1, k.vast * 3) : 0
    s.z = mot(s.z, k.turbo > 0 ? 1 : 0, k.turbo > 0 ? 16 : 2.5, dt)
    s.w = k.fred > 0.1 && k.vast <= 0 ? 0.5 + 0.5 * sin(t * 30) : 0 // i ett stort hopp är alla fredade med högst 0,1 s kvar (fysik.ts): där ska ingen blinka
    b.vast.scale.setScalar(k.vast > 0 ? 1 + 0.03 * s.y : 1)
    this.tack(jul, k.vast > 0)
    this.hojd = bana ? klamp(y - bana.hojd(x, z, y), 0, 3) : 0
    this.mark.w = this.hojd
  }

  private arm(a: Arm, t: number, glad: number, dt: number) {
    const { b, vila } = this, kastar = a.sida > 0 && this.kast > 0
    a.fri = mot(a.fri, glad || kastar ? 1 : 0, kastar ? 26 : 9, dt)
    // axeln följer bålen, handleden följer ratten
    _s.copy(a.S).sub(vila.bal).applyQuaternion(b.bal.quaternion).add(vila.bal)
    _t.copy(a.H).sub(this.rattnav).applyQuaternion(_qr).add(this.rattnav)
    if (a.fri > 0.002) {
      if (kastar) { const u = 1 - this.kast / 0.42, v = u * u * (3 - 2 * u); _f.set(0.27 - 0.06 * v, 0.82 + 0.16 * sin(v * PI), 0.52 - 0.80 * v) } else _f.set(a.sida * (0.40 + 0.05 * sin(t * 8 + a.sida)), 0.99 + 0.05 * sin(t * 11 + a.sida * 0.7), 0.10)
      _t.lerp(_f, a.fri)
    }
    _u.subVectors(_t, _s)
    const D = min(_u.length(), (a.L1 + a.L2) * 0.998)
    _u.normalize()
    _t.copy(_s).addScaledVector(_u, D)
    _p.set(a.sida * (0.55 + a.fri * 0.4), -0.8 + a.fri * 0.5, 0.12 + a.fri * 0.3)
    _p.addScaledVector(_u, -_p.dot(_u)).normalize()
    const l = (a.L1 * a.L1 - a.L2 * a.L2 + D * D) / (2 * D)
    _a.copy(_s).addScaledVector(_u, l).addScaledVector(_p, sqrt(max(a.L1 * a.L1 - l * l, 0))) // armbågen
    _u.subVectors(_a, _s).normalize(); _b.subVectors(_t, _a).normalize()
    _f.crossVectors(_u, _b)
    if (_f.lengthSq() < 1e-6) _f.crossVectors(_u, _p)
    _f.normalize()
    a.over.position.copy(_s); a.over.quaternion.copy(armram(_u, _f, _q)).multiply(a.q1)
    a.under.position.copy(_a); a.under.quaternion.copy(armram(_b, _f, _q)).multiply(a.q2)
    // handen: rattens vridning, eller underarmens när den är fri
    _q2.copy(_qr).slerp(a.under.quaternion, a.fri)
    a.hb.quaternion.copy(_q2)
    a.hb.position.copy(a.hand).sub(a.H).applyQuaternion(_q2).add(_t)
  }

  kasta() { this.rot.removeFromParent(); this.g.dispose(); this.skelett.dispose() }
}

// Remsan på marken --------------------------------------------------------------------------------------

/** Tvärsnitt längs kartens längdaxel: [z, halv bredd]. De första räcker till skuggan, resten är strålkastarnas sken. */
const SNITT: [number, number][] = [[2.1, 1.35], [1.0, 1.35], [0, 1.35], [-1.05, 1.35], [-1.9, 1.4], [-3.1, 1.6], [-4.8, 2.0], [-6.5, 2.4], [-8.2, 2.8]]
/** I nattloppet når skenet dubbelt så långt. */
const SNITT_NYAR: typeof SNITT = [...SNITT, [-10.4, 3.3], [-13.4, 4.0], [-17.4, 4.9]]
const TVARS = [-1, 0, 1]

/** En remsa per kart, alla i samma nät. Det står vid spelarens kart, så att utjämningen i hög kvalitet ser det röra sig med den. */
class Markremsor {
  readonly mesh: Mesh
  private g = new BufferGeometry()
  private p: BufferAttribute; private m: BufferAttribute; private b: BufferAttribute
  constructor(mat: Material, private antal: number, private snitt: typeof SNITT) {
    const n = snitt.length * 3, lokal = new Float32Array(n * antal * 2), index: number[] = []
    // Raderna under kartarna först och sedan skenet framför dem, som bara ritas i mörker
    snitt.forEach(([z, b], i) => { for (let r = 0; r < antal; r++) TVARS.forEach((s, j) => { const a = r * n + i * 3 + j; lokal.set([s * b, z], a * 2); if (i && j) index.push(a - 4, a - 3, a - 1, a - 3, a, a - 1) }) })
    this.g.setAttribute('position', (this.p = new BufferAttribute(new Float32Array(n * antal * 3), 3)))
    this.g.setAttribute('lokal', new BufferAttribute(lokal, 2))
    this.g.setAttribute('mark', (this.m = new BufferAttribute(new Float32Array(n * antal * 4), 4)))
    this.g.setAttribute('broms', (this.b = new BufferAttribute(new Float32Array(n * antal), 1)))
    this.g.setIndex(index)
    this.mesh = new Mesh(this.g, mat)
    this.mesh.name = 'skugga och sken'
    this.mesh.renderOrder = 2
    this.mesh.frustumCulled = false
  }
  /** Först av allt varje bild: var nätet står, och om skenet syns. */
  borja({ x, z }: Vector3, tand: boolean) {
    this.mesh.position.set(x, 0, z)
    this.p.needsUpdate = this.m.needsUpdate = this.b.needsUpdate = true
    this.g.setDrawRange(0, ((tand ? this.snitt.length : 4) - 1) * 12 * this.antal)
  }
  gom(r: number) { const n = this.snitt.length * 9; this.p.array.fill(0, r * n, (r + 1) * n) }
  stall(r: number, { rot: o, mark: m, sken }: Figur, bana: Bana | null, y: number, tand: boolean) {
    const { snitt, mesh } = this, N = snitt.length * 3, p = this.p.array, c = cos(o.rotation.y), s = sin(o.rotation.y), x0 = o.position.x, z0 = o.position.z, X = x0 - mesh.position.x, Z = z0 - mesh.position.z, n = tand ? snitt.length : 4, lyft = 0.016 + uSno.value * 0.045
    // Intill en tunnelvägg når remsan utanför röret, och där är marken vallens krön flera meter upp. En sådan kant är en vägg, så där ligger remsan plant
    const under = bana?.dack.length ? bana.hojd(x0, z0, y) : null
    const mark = (x: number, z: number, d: number) => { const h = bana!.hojd(x, z, y), q = under !== null && Math.abs(h - under) > 0.5 + 0.13 * d ? under : h; return q + snodjup(x, z, y) }
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      const lx = TVARS[j] * snitt[i][1], lz = snitt[i][0], x = lx * c + lz * s, z = -lx * s + lz * c, a = r * N + i * 3 + j, k = a * 3
      p[k] = X + x; p[k + 1] = (bana ? mark(x0 + x, z0 + z, Math.abs(lz)) : 0) + lyft; p[k + 2] = Z + z
      this.m.setXYZW(a, m.x, m.y, m.z, m.w)
      this.b.array[a] = sken.x
    }
  }
  kasta() { this.mesh.removeFromParent(); this.g.dispose() }
}

// Alla kartar -------------------------------------------------------------------------------------------

const STILLA = (id: number, forare: ForarId): Kart => ({
  id, forare, manniska: false, x: 0, y: 0, z: 0, rikt: 0, vx: 0, vy: 0, vz: 0, fart: 0, hjul: 0, luft: false, nick: 0, krang: 0, underlag: 'asfalt', sladd: 0, sladdtid: 0, gnista: 0, turbo: 0, snurr: 0, fika: 0, vast: 0, fred: 0, sug: 0,
  sak: null, antal: 0, lottar: 0, varv: 0, s: 0, sida: 0, strack: 0, plats: 1, varvtid: 0, bastaVarv: null, mal: null, felhall: false
})

export async function skapaKarts(forare: ForarId[], ctx: Sammanhang, val: KartVal = {}): Promise<Karts> {
  const lag = ctx.kvalitet === 'lag', spelare = val.spelare ?? 0, blandat = ctx.kvalitet === 'mellan' && forare.length > 1
  const [grov, fin] = await Promise.all([lag || blandat ? hamta('lag') : null, lag ? null : hamta('hog')])
  const modell = (i: number) => (lag || (blandat && i !== spelare) ? grov : fin)!
  const grupp = new Group(), mat = kartmaterial(), markmat = markmaterial(lag, !!ctx.nyar), vit = new Color('#f3ece0'), falu = new Color('#a3231b')
  grupp.name = 'gokartar'
  let lage = ctx.lage, spoke: Figur | null = null, spokmat: ReturnType<typeof spokmaterial> | null = null, spokkart: Kart | null = null, forraTid = -1e9, spoktid = 0
  const sol = solriktning(SOL.dag.azimut, SOL.dag.hojd), solut = min(2.2, 1 / max(0.3, Math.tan(Math.asin(sol.y)))), solL = Math.hypot(sol.x, sol.z) || 1

  const figurer = forare.map((f, i) => {
    const fig = new Figur(f, modell(i), mat, null, i + 1)
    fig.mesh.castShadow = !lag // den stora skuggkartan ritas sällan om, då skulle skuggan ligga kvar på vägen
    fig.mesh.receiveShadow = true
    fig.sattJul(lage === 'jul')
    grupp.add(fig.rot)
    return { fig }
  })
  const remsor = new Markremsor(markmat, forare.length, ctx.nyar ? SNITT_NYAR : SNITT)
  grupp.add(remsor.mesh)

  // Kaffekopparna svävar över dem som tar fikapaus: ett enda ritanrop för alla
  const koppnat = slaIhop([modell(spelare).nat.get('kopp')!], falu, vit).g, koppmat = ctx.kvalitet === 'hog' ? foljRorelse(kartmaterial(), 'hog') : mat, koppar = new InstancedMesh(koppnat, koppmat, Math.max(1, forare.length)), koppskala = new Float32Array(forare.length)
  koppar.name = 'kaffekoppar'
  koppar.userData.sken = new Vector4(0, 0, 0, 0)
  koppar.frustumCulled = false
  koppar.castShadow = !lag
  koppar.count = 0 // ritar inget, men shadern blir färdig från början
  grupp.add(koppar)
  const _k = new Matrix4(), _kp = new Vector3(), _ks = new Vector3()

  const sattSpoke = (f: ForarId | null) => {
    if (spoke?.forare === f) return
    spoke?.kasta()
    spoke = null
    if (!f) return
    spokmat ??= spokmaterial()
    spokkart = STILLA(99, f)
    spoke = new Figur(f, fin ?? grov!, spokmat.m, spokmat.djup, 99)
    spoke.sattJul(lage === 'jul')
    spoke.dolj()
    spoke.mesh.frustumCulled = spoke.djup!.frustumCulled = false
    grupp.add(spoke.rot)
  }
  if (val.spoke) sattSpoke(val.spoke)

  /** Spökets fart och styrning finns inte inspelade, så de läses ur hur det rör sig. */
  const korSpoke = (lopp: Lopp, dt: number, alfa: number) => {
    const l = lopp.spokeLage, f = (lopp.nyttSpoke?.() ?? lopp.val.spoke)?.forare, steg = lopp.tid - spoktid
    spoktid = lopp.tid
    if (l && f && spoke?.forare !== f) sattSpoke(f)
    if (!spoke || !spokkart) return
    if (!l) return spoke.dolj()
    const k = spokkart
    if (steg > 1e-4) {
      const dx = l.x - k.x, dz = l.z - k.z, langt = dx * dx + dz * dz > 9, fart = langt ? 0 : (-dx * sin(l.rikt) - dz * cos(l.rikt)) / steg
      k.fart = mot(k.fart, fart, 8, steg)
      k.hjul = mot(k.hjul, langt ? 0 : klamp((-vinkel(l.rikt - k.rikt) / steg) * 0.45, -1, 1), 6, steg)
      k.vx = langt ? 0 : dx / steg; k.vy = langt ? 0 : (l.y - k.y) / steg; k.vz = langt ? 0 : dz / steg
      k.x = l.x; k.y = l.y; k.z = l.z; k.rikt = l.rikt
    }
    spoke.stall(k, null, dt, alfa, false)
  }

  const handelse = (h: Handelse, lopp: Lopp) => {
    if (!('kart' in h)) return
    const f = figurer[h.kart]?.fig, k = lopp.karts[h.kart]
    if (!f || !k) return
    if (h.typ === 'krock') { const dx = h.x - k.x, dz = h.z - k.z, l = Math.hypot(dx, dz) || 1, c = cos(k.rikt), s = sin(k.rikt), st = klamp(h.styrka); f.stot(0.25 + st, (dx * c - dz * s) / l, (dx * s + dz * c) / l); if (st > 0.5) f.hoppsan() }
    else if (h.typ === 'landning') f.landa(klamp(h.styrka ?? 0.5))
    else if (h.typ === 'traff') { f.stot(1.2, 0.4, 0.5); f.hoppsan() }
    else if (h.typ === 'turbo') f.stot(0.35, 0, 0.8)
    else if (h.typ === 'anvande' && (h.sak === 'boll' || h.sak === 'pol' || h.sak === 'klippare')) f.kastaSak()
    else if (h.typ === 'mal') f.jubla(h.plats)
  }

  return {
    grupp, sattSpoke,
    nod: (id) => figurer[id]?.fig.rot ?? null,
    ordna(ny) {
      if (ny.length !== figurer.length || (blandat && ny[spelare] !== figurer[spelare].fig.forare)) return false
      const kvar = [...figurer], ut: typeof figurer = []
      for (const f of ny) { const i = kvar.findIndex((q) => q.fig.forare === f); if (i < 0) return false; ut.push(...kvar.splice(i, 1)) }
      figurer.splice(0, figurer.length, ...ut)
      figurer.forEach(({ fig }) => { fig.bakat = false; fig.nolla() })
      koppskala.fill(0)
      return true
    },
    tittaBakat(id, pa) { const f = figurer[id]?.fig; if (f) f.bakat = pa },
    sattLage(l) { lage = l; figurer.forEach(({ fig }) => fig.sattJul(l === 'jul')); spoke?.sattJul(l === 'jul') },
    uppdatera(lopp, handelser, dt, alfa) {
      const { karts, bana } = lopp, tand = uNatt.value > 0.02
      if (lopp.tid < forraTid - 0.5) for (let i = 0; i < figurer.length; i++) figurer[i].fig.nolla() // ett nytt lopp
      forraTid = lopp.tid
      for (let i = 0; i < handelser.length; i++) handelse(handelser[i], lopp)
      let antal = 0
      for (let i = 0; i < figurer.length; i++) {
        const { fig } = figurer[i], k = karts[i]
        fig.rot.visible = !!k
        if (!k) { remsor.gom(i); continue }
        // ligger någon tätt bakom?
        const fx = -sin(k.rikt), fz = -cos(k.rikt)
        let bakom = false
        for (let j = 0; j < karts.length && !bakom; j++) { const o = karts[j], dx = o.x - k.x, dz = o.z - k.z, l = dx * fx + dz * fz; bakom = j !== i && l < -1 && l > -7 && abs(dx * -fz + dz * fx) < 3 }
        fig.stall(k, bana, dt, alfa, bakom)
        const m = fig.mark, c = cos(k.rikt), s = sin(k.rikt), sx = (-sol.x / solL) * solut, sz = (-sol.z / solL) * solut
        m.x = 1 / (1 + m.w * 1.6)
        m.y = sx * c - sz * s; m.z = sx * s + sz * c
        // koppen poppar fram, guppar och försvinner
        const mal = k.fika > 0.12 ? 1 : 0, sk = (koppskala[i] = mot(koppskala[i], mal, mal ? 12 : 16, dt))
        if (sk < 0.01) continue
        _kp.copy(fig.rot.position); _kp.y += FASTEN.kopp + sin(lopp.tid * 4 + i) * 0.03
        _q.setFromAxisAngle(_u.set(0, 1, 0), k.rikt - 0.35 + sin(lopp.tid * 1.7) * 0.25).multiply(_q2.setFromAxisAngle(_u.set(1, 0, 0), 0.26)) // lutar bakåt, så att kaffet syns från kameran
        koppar.setMatrixAt(antal++, _k.compose(_kp, _q, _ks.setScalar(sk * (1.18 - 0.18 * sk))))
      }
      if (figurer.length) remsor.borja((figurer[spelare] ?? figurer[0]).fig.rot.position, tand)
      for (let i = 0; i < figurer.length; i++) if (karts[i]) remsor.stall(i, figurer[i].fig, bana, karts[i].y, tand)
      if (antal) koppar.instanceMatrix.needsUpdate = true
      koppar.count = antal
      korSpoke(lopp, dt, alfa)
    },
    kasta() {
      figurer.forEach(({ fig }) => fig.kasta()); remsor.kasta()
      sattSpoke(null)
      koppar.removeFromParent()
      koppar.dispose()
      koppnat.dispose()
      koppmat.dispose()
      mat.dispose()
      markmat.dispose()
      spokmat?.m.dispose()
      spokmat?.djup.dispose()
      grupp.removeFromParent()
    }
  }
}
