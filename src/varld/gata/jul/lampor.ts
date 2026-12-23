// Gatans lampor: glödkort för alla, slipat glas bara för dem som är nära kameran. Som jul/lampor.ts, men med kulörer, olika takt och lampor som sitter inne i ett rum.
import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, MeshBasicNodeMaterial, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu'
import { fladder, SKEN } from '../../jul/lampor'
import { svarvad } from '../../jul/bygge'
import { T, type Nod } from '../../mark/brus'
import { uNatt, uTid } from '../../miljo'
import { Narmast, type Enhet } from './urval'

export type Kulor = readonly [number, number, number]
export const VARM: Kulor = SKEN
/** Klassisk kulört slinga: röd, grön, blå, gul och orange. */
export const BROKIG: readonly Kulor[] = [[1, 0.06, 0.03], [0.1, 0.72, 0.13], [0.1, 0.24, 1], [1, 0.6, 0.06], [1, 0.27, 0.05]]
/** Glasrutans plan: normal i x och z, och planets avstånd från origo. */
export type Plan = readonly [nx: number, nz: number, c: number]
export interface Ljus {
  p: Vector3
  /** Från sockel mot glas. */
  d: Vector3
  /** Glasets radie och längd. 0 = bara glöd. */
  r: number; l: number
  styrka: number
  farg?: Kulor
  /** 0 grön, 1 vit, 2 svart. */
  sockel?: 0 | 1 | 2
  /** Glödkortets radie. */
  glod: number
  /** 0 = stilla, 1 = levande låga, 2 = tonar sakta upp och ner. */
  takt?: 0 | 1 | 2
  /** Lampan sitter innanför den här rutan. */
  plan?: Plan
}

const pris = (fro: Nod, takt: Nod): Nod => {
  // Mjuk puls som aldrig slocknar helt, i egen takt för varje lampa
  const puls = T.sin(uTid.mul(fro.mul(0.5).add(0.55)).add(fro.mul(44))).mul(0.5).add(0.5)
  return T.select(takt.greaterThan(1.5), puls.mul(puls).mul(0.8).add(0.3), T.select(takt.greaterThan(0.5), fladder(fro), 1))
}

/**
 * Husens glas är täta ytor med ett uträknat rum bakom, så det som ska stå innanför rutan syns inte. Därför flyttas varje punkt längs synstrålen fram till glaset.
 * Den hamnar då på rätt plats i bilden från alla håll, och spröjs, karm och vägg skymmer den som vanligt. pl = rutans plan, ut = meter framför glaset.
 */
export function tillRutan(p: Nod, pl: Nod, ut: Nod): Nod {
  const kam = T.cameraPosition, n = T.vec3(pl.x, 0, pl.y), dk = T.dot(kam, n).sub(pl.z), dp = T.dot(p, n).sub(pl.z)
  return kam.add(p.sub(kam).mul(dk.div(dk.sub(dp).max(1e-4))).mul(T.float(1).sub(T.min(ut.div(dk.max(0.05)), 0.8)))).mul(T.step(0.03, dk)).add(kam.mul(T.step(dk, 0.03)))
}

/** En trekant runt glödens cirkel räcker: hälften så många trianglar som en kvadrat. */
const trekant = () => new BufferGeometry().setAttribute('position', new Float32BufferAttribute([0.5, 1, 0, 0.5 - Math.sqrt(3) / 2, -0.5, 0, 0.5 + Math.sqrt(3) / 2, -0.5, 0], 3)).setIndex([0, 1, 2])
/** Glöden kring varje lampa, aldrig mindre än ett par bildpunkter. Allt i ett ritanrop. */
export function glodkort(lampor: Ljus[], rnd: () => number) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false })
  const A = T.attribute('iA', 'vec4'), B = T.attribute('iB', 'vec4'), C = T.attribute('iC', 'vec4'), D = T.attribute('iD', 'vec4'), g = T.positionGeometry
  const inne = T.step(0.5, T.dot(C.xy, C.xy)), p = T.select(inne.greaterThan(0.5), tillRutan(A.xyz, C, T.float(0.012)), A.xyz)
  const vy = T.cameraViewMatrix.mul(T.vec4(p, 1)), dist = T.length(vy.xyz), px = dist.mul(2).div(T.cameraProjectionMatrix.mul(T.vec4(0, 1, 0, 0)).y.mul(T.screenSize.y))
  const R = T.max(A.w, px.mul(3)), fram = vy.xyz.mul(T.float(1).sub(B.y.div(T.max(dist, 0.2)).min(0.6)))
  m.vertexNode = T.cameraProjectionMatrix.mul(T.vec4(fram.add(T.vec3(g.x.sub(0.5).mul(2).mul(R), g.y.mul(2).mul(R), 0)), 1))
  const q = T.varying(T.vec2(g.x.sub(0.5).mul(2), g.y.mul(2))), r2 = T.dot(q, q), kant = T.smoothstep(1, 0.25, r2)
  const lagom = T.varying(A.w.div(R)), // En lampa i ett rum syns inte från sidan av rutan
  snett = T.mix(1, T.smoothstep(0.1, 0.4, T.dot(T.cameraPosition, T.vec3(C.x, 0, C.y)).sub(C.z).div(T.max(dist, 0.2))), inne), nara = T.varying(T.smoothstep(0.15, 0.6, dist).mul(snett)), st = T.varying(pris(B.z, B.w).mul(B.x))
  // Kärnan drar åt vitt, resten har lampans egen färg
  const karna = T.float(0.022).div(r2.add(0.022)).mul(0.5), dis = r2.mul(-5).exp().mul(0.055), f = T.varying(D.xyz)
  m.colorNode = f.mul(karna.add(dis)).add(T.vec3(0.5, 0.42, 0.34).mul(karna.mul(karna)).mul(D.w)).mul(kant).mul(st).mul(lagom.mul(lagom).mul(0.75).add(0.25)).mul(nara).mul(uNatt)
  const kort = new Narmast(trekant(), ['iA', 'iB', 'iC', 'iD'], m, knippen(lampor.filter((l) => l.glod), 0.6, (l) => {
    const c = l.p.clone().addScaledVector(l.d, l.l * 0.5), f = l.farg ?? VARM
    return [c.x, c.y, c.z, l.glod, l.styrka, l.takt === 1 ? l.glod * 0.95 : l.r * 1.2 + 0.015, rnd(), l.takt ?? 0, ...(l.plan ?? [0, 0, 0]), 0, ...f, l.farg && l.farg !== VARM ? 0.5 : 0]
  }), Infinity, () => 1)
  kort.mesh.renderOrder = 6; kort.mesh.receiveShadow = false
  return kort
}

/** Lamporna i knippen om högst tjugo längs slingan, så att urvalet går fort. Ett knippe får inte nå över till nästa hus, för då ligger dess mitt för långt bort och glasen försvinner framför kameran. */
function knippen(L: Ljus[], ut: number, rad: (l: Ljus) => number[], N = 20) {
  const delar: Ljus[][] = []
  for (const l of L) { const del = delar.at(-1); if (del && del.length < N && del[0].p.distanceTo(l.p) < 7) del.push(l); else delar.push([l]) }
  return delar.map((del): Enhet => {
    const p = del.reduce((a, l) => a.add(l.p), new Vector3()).divideScalar(del.length)
    return { p, r: Math.max(...del.map((l) => l.p.distanceTo(p))) + ut, rader: Float32Array.from(del.flatMap(rad)) }
  })
}

/** Droppformat glas och sockel i ett: normalen är noll på y < 0 i attributet `del`. */
function lampform(sid: number, ring: number) {
  const pkt: [number, number][] = [[0.66, -0.7], [0.88, 0.06], [0.9, 0.12]]
  for (let k = 1; k <= ring; k++) { const t = k / ring; pkt.push([k === ring ? 0 : 0.55 * (1 - t) ** 1.5 + Math.sin(Math.PI * t ** 0.72) ** 0.8 * 0.93, 0.12 + t]) }
  return svarvad(pkt, sid)
}

/** Glas och sockel för lamporna närmast kameran. Så många att en gran intill kameran inte tar alla från slingan på huset bredvid. */
export function lampglas(lampor: Ljus[], rnd: () => number, lag: boolean) {
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), A = T.attribute('iA', 'vec4'), B = T.attribute('iB', 'vec4'), C = T.attribute('iC', 'vec4'), D = T.attribute('iD', 'vec4'), g = T.positionGeometry
  const d = B.xyz, h = T.mix(T.vec3(1, 0, 0), T.vec3(0, 0, 1), T.step(0.8, d.x.abs())), s = T.normalize(T.cross(h, d)), t = T.cross(d, s), v = (q: Nod): Nod => s.mul(q.x).add(d.mul(q.y)).add(t.mul(q.z))
  // Sockeln är lika lång som den är bred, glaset följer lampans längd
  m.positionNode = A.xyz.add(v(T.vec3(g.x.mul(A.w), T.select(g.y.greaterThan(0.12), g.y.sub(0.12).mul(B.w).add(A.w.mul(0.12)), g.y.mul(A.w).mul(1.9)), g.z.mul(A.w))))
  m.normalNode = T.varying(T.transformNormalToView(v(T.attribute('normal', 'vec3')))).normalize()
  const nv = T.max(T.dot(T.normalView, T.positionViewDirection), 0), y = T.varying(g.y), het = T.smoothstep(0.35, 1, nv).mul(T.smoothstep(1.17, 0.37, y)), glas = T.step(0.1, y)
  const st = T.varying(pris(C.y, C.w).mul(C.x)), f = T.varying(D.xyz), sock = T.varying(C.z), kulort = T.varying(D.w)
  const hylsa = T.mix(T.mix(T.color(0x16281c), T.color(0xd9d6cc), T.step(0.5, sock)), T.color(0x141416), T.step(1.5, sock))
  m.colorNode = T.mix(hylsa, f.mul(0.12), glas)
  m.roughnessNode = T.mix(0.55, 0.12, glas)
  const rand = T.mix(T.vec3(1.7, 0.62, 0.16), f.mul(1.9), kulort), inre = T.mix(T.vec3(17, 11.6, 6.2), T.mix(f, T.vec3(1), 0.22).mul(10), kulort)
  m.emissiveNode = T.mix(f.mul(hylsa).mul(T.smoothstep(-0.7, 0.1, y)).mul(0.9), T.mix(rand, inre, het.mul(het)), glas).mul(st).mul(uNatt)
  const enheter = knippen(lampor.filter((l) => l.r && l.l && !l.plan), 0.1, (l) => { const f = l.farg ?? VARM; return [l.p.x, l.p.y, l.p.z, l.r, l.d.x, l.d.y, l.d.z, l.l, l.styrka, rnd(), l.sockel ?? 0, l.takt ?? 0, ...f, f === VARM ? 0 : 1] })
  return new Narmast(lampform(lag ? 4 : 5, lag ? 2 : 3), ['iA', 'iB', 'iC', 'iD'], m, enheter, lag ? 220 : 340, (a) => (a < (lag ? 16 : 26) ? 1 : 0))
}
