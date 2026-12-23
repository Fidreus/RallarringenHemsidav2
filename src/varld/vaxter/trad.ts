/** Träden: grenverk och kvistar ur trad.bin nära huset, fotograferade kort (skogkort) på avstånd. Världskoordinater. */
import {
  BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardNodeMaterial, Object3D, PlaneGeometry, Quaternion, Sphere, Vector3
} from 'three/webgpu'
import { attribute, cameraPosition, cameraViewMatrix, color, cross, float, mix as mix0, mx_noise_float, normalize, normalWorldGeometry, positionGeometry, positionWorld, smoothstep, step, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { SNOFARG, uSno } from '../miljo'
import { slump } from '../slump'
import { textur } from '../texturer'
import type { Kvalitet } from '../typer'
import { bladMaterial, Genomlyst, Kortsats, mipniva, PLAN, sattAlfa, uVinter, type Cell, type N, type V3 } from './kort'
import META from './trad.json'
import KORT from './skogkort.json'
import SKOG from './skog.json'

const mix = mix0 as (...a: N[]) => N
type Sort = keyof typeof META
interface Trad { sort: Sort; x: number; z: number; s: number; v: number }

/** Träd i full detalj: björkarna i den gröna triangeln (lästa ur översiktsfotot) och de närmaste trädgårdsträden. */
export const NARA: Trad[] = [
  { sort: 'bjork1', x: -30.2, z: 9.6, s: 1, v: 0.4 },
  { sort: 'bjork1', x: -32.1, z: 5.0, s: 0.96, v: 2.9 },
  { sort: 'bjork2', x: -32.4, z: -1.8, s: 0.82, v: 1.1 },
  { sort: 'bjork2', x: -25.7, z: 0.3, s: 0.56, v: 4.0 },
  { sort: 'bjork2', x: -32.4, z: -19.2, s: 1.02, v: 5.2 },
  { sort: 'rund', x: -17.9, z: -3.1, s: 0.42, v: 0.7 },
  { sort: 'rund', x: -89.2, z: 22.7, s: 0.46, v: 2.0 },
  { sort: 'rund', x: -92.9, z: 25.2, s: 0.4, v: 4.4 }
]

function vedmaterial(bjork: boolean) {
  const m = new MeshStandardNodeMaterial({ roughness: 0.82 }), r: N = attribute('grov', 'float'), p = positionWorld as N, u = uv() as N, h = (positionGeometry as N).y
  const gren = vec3(0.075, 0.052, 0.042).mul(mx_noise_float(p.mul(vec3(30, 12, 30)) as N).mul(0.3).add(1))
  if (bjork) {
    const n = texture(textur('vaxter/naver.webp', { farg: true }), u.mul(vec2(1, 0.5))) as N, b = mx_noise_float(p.mul(vec3(9, 2.6, 9)) as N)
    // Gammal björk har svart, sprucken skorpbark nere vid roten
    const skorpa = smoothstep(0.1, 0.45, h.mul(-0.36).add(0.5).add(b.mul(0.55))), sprick = mx_noise_float(vec3(u.x.mul(26), u.y.mul(7), 3) as N)
    m.colorNode = mix(gren, mix(n.rgb.mul(0.82), mix(vec3(0.05, 0.045, 0.04), vec3(0.2, 0.18, 0.16), smoothstep(-0.1, 0.4, sprick)), skorpa), smoothstep(0.014, 0.04, r))
  } else m.colorNode = mix(gren, vec3(0.16, 0.135, 0.115).mul(mx_noise_float(vec3(u.x.mul(22), u.y.mul(5), 1) as N).mul(0.5).add(1)), smoothstep(0.01, 0.05, r))
  // Snö på grenarnas ovansida, och lite indriven på stammens ena sida
  const ny = (normalWorldGeometry as N), fl = mx_noise_float(p.mul(3.1) as N), s = smoothstep(0.2, 0.55, ny.y.add(fl.mul(0.25)).add(ny.x.mul(-0.32).sub(0.12).max(0).mul(step(0.03, r)))).mul(uSno as N)
  m.colorNode = mix(m.colorNode, color(SNOFARG), s)
  m.roughnessNode = mix(float(0.85), float(0.9), s)
  return m
}

/** Ett nytt försök om nätet hackar till. En felsida räknas inte som svar. */
async function hamta(url: string, forsok = 2): Promise<ArrayBuffer> {
  try {
    const svar = await fetch(url)
    if (!svar.ok) throw new Error(`${svar.status} ${url}`)
    return await svar.arrayBuffer()
  } catch (e) {
    if (forsok <= 1) throw e
    await new Promise((r) => setTimeout(r, 600))
    return hamta(url, forsok - 1)
  }
}

export async function skapaTrad(kvalitet: Kvalitet) {
  const grupp = new Group(), buf = await hamta(`${import.meta.env.BASE_URL}tillgangar/vaxter/trad.bin`), lag = kvalitet === 'lag', trad = lag ? NARA.slice(0, 6) : NARA
  const o = new Object3D(), q = new Quaternion(), q0 = new Quaternion(), p = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), r = slump(3030)
  const matris = (t: Trad) => { o.position.set(t.x, 0, t.z); o.rotation.set(0, t.v, 0); o.scale.setScalar(t.s); o.updateMatrix(); return new Matrix4().copy(o.matrix) }
  const kort = new Kortsats(PLAN, bladMaterial({ ro: 0.8, genom: 0.6, sno: [0.1, 0.62], vinterton: [0.95, 0.95, 0.95], nara: 18, finblad: 1, kvalitet }))
  const ved = { b: vedmaterial(true), r: vedmaterial(false) }
  for (const sort of ['bjork1', 'bjork2', 'rund'] as Sort[]) {
    const hit = trad.filter((t) => t.sort === sort), m = META[sort]
    if (!hit.length) continue
    const g = new BufferGeometry(), pos = new Int16Array(buf, m.p, m.horn * 4), P = new Float32Array(m.horn * 3), R = new Float32Array(m.horn)
    for (let i = 0; i < m.horn; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = (pos[i * 4 + k] / 32767) * m.skala; R[i] = pos[i * 4 + 3] / 32767 }
    g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('grov', new BufferAttribute(R, 1))
    g.setAttribute('normal', new BufferAttribute(new Int8Array(buf, m.n, m.horn * 4), 4, true)); g.setAttribute('uv', new BufferAttribute(new Float32Array(buf, m.uv, m.horn * 2), 2))
    const antal = lag ? m.index[0] + m.index[1] : m.index[0] + m.index[1] + m.index[2]
    g.setIndex(new BufferAttribute(m.i32 ? new Uint32Array(buf, m.i, antal) : new Uint16Array(buf, m.i, antal), 1))
    const im = new InstancedMesh(g, sort === 'rund' ? ved.r : ved.b, hit.length)
    hit.forEach((t, i) => im.setMatrixAt(i, matris(t)))
    im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); grupp.add(im)
    // De finaste kvistarna syns inte i skuggan, och inte på håll
    const grovt = m.index[0] + m.index[1], hojd = new Vector3()
    let nu = Infinity
    im.userData.glesa = (oga: Vector3) => { nu = hit.some((t) => hojd.set(t.x, Math.min(oga.y, m.skala * t.s), t.z).distanceTo(oga) < 20) ? Infinity : grovt; g.setDrawRange(0, nu) }
    // Under lövverket räcker stam och huvudgrenar, kala träd behöver även mellangrenarna
    im.onBeforeShadow = () => g.setDrawRange(0, lag || uVinter.value < 0.5 ? m.index[0] : grovt)
    im.onAfterShadow = () => g.setDrawRange(0, nu)
    const kp = new Int16Array(buf, m.kp, m.kort * 4), kq = new Int16Array(buf, m.kq, m.kort * 4), kn = new Int8Array(buf, m.kn, m.kort * 4)
    for (const t of hit) {
      const M = matris(t), stor = lag ? 1.45 : 1; q0.setFromRotationMatrix(new Matrix4().extractRotation(M))
      for (let i = 0; i < m.kort * (lag ? 0.42 : 1); i++) {
        p.set(kp[i * 4], kp[i * 4 + 1], kp[i * 4 + 2]).multiplyScalar(m.skala / 32767).applyMatrix4(M)
        q.set(kq[i * 4], kq[i * 4 + 1], kq[i * 4 + 2], kq[i * 4 + 3]).normalize().premultiply(q0)
        a.set(0, 1, 0).applyQuaternion(q); b.set(0, 0, 1).applyQuaternion(q); c.set(kn[i * 4], kn[i * 4 + 1], kn[i * 4 + 2]).applyQuaternion(q0)
        const s = (kp[i * 4 + 3] / 32767) * 4 * stor * (t.s < 0.7 ? t.s * 1.45 : t.s), u = r(), l = 0.75 + r() * 0.5, gul = r() ** 5, bj = sort !== 'rund', smal = t.s < 0.7
        const cell: Cell = bj ? (u < 0.5 ? 'bjork1' : 'bjork2') : smal ? (u < 0.5 ? 'buske1' : 'buske2') : u < 0.5 ? 'lonn1' : 'lonn2', vinter: Cell = bj ? (u < 0.5 ? 'vhang1' : 'vhang2') : u < 0.5 ? 'vupp1' : 'vupp2'
        kort.lagg({ p: p.toArray() as V3, y: a.toArray() as V3, z: b.toArray() as V3, s, n: c.toArray() as V3, ao: kn[i * 4 + 3] / 127, cell, vinter: r() < 0.38 ? null : vinter, vinterS: s * 1.3, farg: [(0.95 + gul * 0.9) * l, (0.98 + gul * 0.35) * l, 0.85 * l], vind: bj ? 0.9 : 0.5 })
      }
    }
  }
  grupp.add(kort.bygg(true, 24))
  return grupp
}

/** Träd längre bort: ett kort per träd som alltid vänder sig mot kameran, med egen normalkarta. */
export function skapaSkog(kvalitet: Kvalitet) {
  type K = keyof typeof KORT
  const r = slump(77), g = new InstancedBufferGeometry(), b = new PlaneGeometry(1, 1).translate(0, 0.5, 0), lista = (SKOG as (number | string)[][]).filter((_, i) => kvalitet !== 'lag' || i % 2 === 0), n = lista.length
  const P = new Float32Array(n * 4), C = new Float32Array(n * 4), V = new Float32Array(n * 4), F = new Float32Array(n * 4)
  const val: Record<string, [K[], K[]]> = { g: [['gran1', 'gran2', 'gran3'], ['gran1', 'gran2', 'gran3']], t: [['tall1', 'tall2', 'tall3'], ['tall1', 'tall2', 'tall3']], b: [['bjork1s1', 'bjork1s2', 'bjork2s1'], ['bjork1v1', 'bjork1v2', 'bjork2v1']], r: [['runds1', 'runds2'], ['rundv1', 'rundv2']] }
  lista.forEach(([sort, x, z, h], i) => {
    const [so, vi] = val[sort as string], k = Math.floor(r() * so.length), s = KORT[so[k]], v = KORT[vi[k]], sp = r() < 0.5 ? -1 : 1, H = Number(h)
    P.set([Number(x), -0.15, Number(z), H], i * 4)
    C.set([s.x, 1 - s.y - s.h, s.b, s.h], i * 4); V.set([v.x, 1 - v.y - v.h, v.b, v.h], i * 4)
    const l = 0.72 + r() * 0.5, gul = r() ** 4 * (sort === 'b' || sort === 'r' ? 1 : 0.1); F.set([l * (1 + gul * 0.7), l * (1 + gul * 0.25), l * (1 - gul * 0.2), sp * (0.9 + r() * 0.25)], i * 4)
  })
  g.setIndex(b.index); g.setAttribute('position', b.getAttribute('position')); g.setAttribute('uv', b.getAttribute('uv'))
  g.setAttribute('sP', new InstancedBufferAttribute(P, 4)); g.setAttribute('sC', new InstancedBufferAttribute(C, 4)); g.setAttribute('sV', new InstancedBufferAttribute(V, 4)); g.setAttribute('sF', new InstancedBufferAttribute(F, 4))
  g.instanceCount = n; g.boundingSphere = new Sphere(new Vector3(-50, 0, 30), 600)
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: 0.9 }), A = (t: string): N => attribute(t, 'vec4'), sP = A('sP'), sF = A('sF'), pg = positionGeometry as N
  const mot = cameraPosition.sub(sP.xyz).mul(vec3(1, 0, 1)) as N, zd = normalize(mot) as N, xd = normalize(cross(vec3(0, 1, 0), zd) as N) as N
  m.positionNode = sP.xyz.add(xd.mul(pg.x.mul(sP.w).mul(0.5).mul(sF.w))).add(vec3(0, pg.y.mul(sP.w), 0))
  const cell = mix(A('sC'), A('sV'), uVinter), k = varying(cell.xy.add((uv() as N).mul(cell.zw))) as N
  const barr = varying(step(A('sC').y.sub(A('sV').y).abs().add(A('sC').x.sub(A('sV').x).abs()), 0.001)) as N, kal = barr.oneMinus().mul(uVinter)
  const f = (texture(textur('vaxter/skog.webp', { farg: true }), k) as N).bias(kal.mul(-1)) as N, no = (texture(textur('vaxter/skog_nor.webp'), k) as N).xyz.mul(2).sub(1)
  const x = varying(xd.mul(sF.w.sign())) as N, z = varying(zd) as N, nW = normalize(x.mul(no.x).add(vec3(0, 1, 0).mul(no.y)).add(z.mul(no.z)) as N) as N
  m.normalNode = (cameraViewMatrix as N).mul(vec4(nW, 0)).xyz.normalize()
  const s = smoothstep(mix(0.4, 0.2, barr), mix(0.9, 0.62, barr), nW.y.add(f.g.sub(0.05).mul(1.6)).add(mx_noise_float(positionWorld.mul(1.3) as N).mul(0.3))).mul(uSno as N).mul(mix(0.3, 0.9, barr))
  const lov = f.rgb.mul(varying(sF.xyz) as N)
  const mip = mipniva(k, vec2(2048, 1024))
  sattAlfa(m, mix(lov, color(SNOFARG), s), f.a.mul(mip.mul(kal.oneMinus()).mul(0.2).add(1)), mip.add(1), kal, kvalitet)
  m.setupLightingModel = () => new Genomlyst(lov.mul(0.35 / Math.PI).mul(s.oneMinus()))
  const o = new Mesh(g, m); o.frustumCulled = false
  return o
}
