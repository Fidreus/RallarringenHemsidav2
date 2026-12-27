/** Skogen och dungarna runt gatan som kort: horisonten är aldrig tom. Träden i flocken blir också kort när de är för långt bort. */
import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardNodeMaterial, PlaneGeometry, Sphere, Vector3 } from 'three/webgpu'
import { attribute, cameraPosition, cameraViewMatrix, color, cross, mix as mix0, mx_noise_float, normalize, positionGeometry, positionWorld, smoothstep, step, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { SNOFARG, uSno } from '../../miljo'
import { slump } from '../../slump'
import { textur } from '../../texturer'
import type { Kvalitet } from '../../typer'
import { Genomlyst, korthojd, mipniva, sattAlfa, uVinter, type N } from '../../vaxter/kort'
import SKOG from '../../vaxter/skog.json'
import KORT from '../../vaxter/skogkort.json'
import { hojd } from '../data'
import type { Klossnamn } from './moduler'
import type { Fjarran } from './plan'

type K = keyof typeof KORT
const VAL: Record<Fjarran['sort'], [K[], K[]]> = { g: [['gran1', 'gran2', 'gran3'], ['gran1', 'gran2', 'gran3']], t: [['tall1', 'tall2', 'tall3'], ['tall1', 'tall2', 'tall3']], b: [['bjork1s1', 'bjork1s2', 'bjork2s1'], ['bjork1v1', 'bjork1v2', 'bjork2v1']], r: [['runds1', 'runds2'], ['rundv1', 'rundv2']] }
/** Skogen sydost om vägen. Allt annat inom ortofotots ruta kommer ur skogsrand.json. */
const SYDOST: [number, number][] = [[166, -61], [55, 112], [37, 141], [171, 141]]
const inuti = (p: [number, number][], x: number, z: number) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }

const mix = mix0 as (...a: N[]) => N
/** Kort som alltid vänder sig mot kameran, med egna bilder för sommar och vinter (skog.webp). */
function material(kvalitet: Kvalitet) {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: 0.9 }), A = (t: string): N => attribute(t, 'vec4'), sP = A('sP'), sF = A('sF'), pg = positionGeometry as N
  const mot = cameraPosition.sub(sP.xyz).mul(vec3(1, 0, 1)) as N, zd = normalize(mot) as N, xd = normalize(cross(vec3(0, 1, 0), zd) as N) as N
  const barrkort = step(A('sC').y.sub(A('sV').y).abs().add(A('sC').x.sub(A('sV').x).abs()), 0.001) as N
  m.positionNode = sP.xyz.add(xd.mul(pg.x.mul(sP.w).mul(0.5).mul(sF.w))).add(vec3(0, korthojd(pg.y as N, sP.w as N, barrkort), 0))
  const cell = mix(A('sC'), A('sV'), uVinter), k = varying(cell.xy.add((uv() as N).mul(cell.zw))) as N
  const barr = varying(barrkort) as N, kal = barr.oneMinus().mul(uVinter)
  const f = (texture(textur('vaxter/skog.webp', { farg: true }), k) as N).bias(kal.mul(-1)) as N, no = (texture(textur('vaxter/skog_nor.webp'), k) as N).xyz.mul(2).sub(1)
  const x = varying(xd.mul(sF.w.sign())) as N, z = varying(zd) as N, nW = normalize(x.mul(no.x).add(vec3(0, 1, 0).mul(no.y)).add(z.mul(no.z)) as N) as N
  m.normalNode = (cameraViewMatrix as N).mul(vec4(nW, 0)).xyz.normalize()
  const s = smoothstep(mix(0.4, 0.2, barr), mix(0.9, 0.62, barr), nW.y.add(f.g.sub(0.05).mul(1.6)).add(mx_noise_float(positionWorld.mul(1.3) as N).mul(0.3))).mul(uSno as N).mul(mix(0.3, 0.9, barr))
  const lov = f.rgb.mul(varying(sF.xyz) as N)
  const mip = mipniva(k, vec2(2048, 1024))
  sattAlfa(m, mix(lov, color(SNOFARG), s), f.a.mul(mip.mul(kal.oneMinus()).mul(0.2).add(1)), mip.add(1), kal, kvalitet)
  m.setupLightingModel = () => new Genomlyst(lov.mul(0.35 / Math.PI).mul(s.oneMinus()))
  return m
}

/** `egna` = andra kort i stället för skogen runt om (trakten): [sort, x, z, höjd], utan urval. */
export function skapaSkog(kvalitet: Kvalitet, fjarran: Map<Klossnamn, Fjarran[]>, andra?: [Fjarran['sort'], number, number, number][]) {
  const r = slump(78), lista: Fjarran[] = [], start = new Map<Klossnamn, number>()
  for (const [namn, l] of fjarran) { start.set(namn, lista.length); lista.push(...l) }
  const egna = lista.length
  for (const [sort, x, z, h] of andra ?? (SKOG as [Fjarran['sort'], number, number, number][])) {
    const s = r()
    if (andra) { lista.push({ x, y: hojd(x, z), z, h, sort }); continue }
    if (x > -150 && x < 170 && z > -240 && z < 140 && !inuti(SYDOST, x, z)) continue
    if (x > -183 && x < -165 && z > 321 && z < 349) continue // hållplatsen vid affären
    if (kvalitet === 'lag' && s < 0.35 && Math.hypot(x - 10, z + 20) > 260) continue
    lista.push({ x, y: hojd(x, z), z, h, sort })
  }
  const g = new InstancedBufferGeometry(), b = new PlaneGeometry(1, 1).translate(0, 0.5, 0), n = lista.length, P = new Float32Array(n * 4), C = new Float32Array(n * 4), V = new Float32Array(n * 4), F = new Float32Array(n * 4)
  lista.forEach((q, i) => {
    const [so, vi] = VAL[q.sort], k = Math.floor(r() * so.length), s = KORT[so[k]], v = KORT[vi[k]], lov = q.sort === 'b' || q.sort === 'r', gul = r() ** 4 * (lov ? 0.7 : 0.1), l = (0.72 + r() * 0.5) * (lov ? 0.84 : 1)
    P.set([q.x, q.y - 0.15, q.z, i < egna ? 0 : q.h], i * 4); C.set([s.x, 1 - s.y - s.h, s.b, s.h], i * 4); V.set([v.x, 1 - v.y - v.h, v.b, v.h], i * 4)
    F.set([l * (1 + gul * 0.7), l * (1 + gul * 0.25), l * (1 - gul * 0.2), (r() < 0.5 ? -1 : 1) * (0.9 + r() * 0.25)], i * 4)
  })
  const sP = new InstancedBufferAttribute(P, 4)
  g.setAttribute('sP', sP); g.setAttribute('sC', new InstancedBufferAttribute(C, 4)); g.setAttribute('sV', new InstancedBufferAttribute(V, 4)); g.setAttribute('sF', new InstancedBufferAttribute(F, 4)); g.instanceCount = n
  g.setIndex(b.index); g.setAttribute('position', b.getAttribute('position')); g.setAttribute('uv', b.getAttribute('uv')); g.boundingSphere = new Sphere(new Vector3(), 1e4)
  const o = new Mesh(g, material(kvalitet)); o.frustumCulled = false; o.renderOrder = 3 // efter lyktornas pölar, annars lyser stammarna en halvmeter upp
  return {
    o, antal: n,
    /** Släcker alla kort som hör till träd i flocken. */
    borja() { for (let i = 0; i < egna; i++) P[i * 4 + 3] = 0 },
    visa(namn: Klossnamn, i: number) { const k = start.get(namn)! + i; P[k * 4 + 3] = lista[k].h },
    klart() { sP.clearUpdateRanges(); sP.addUpdateRange(0, egna * 4); sP.needsUpdate = true }
  }
}
