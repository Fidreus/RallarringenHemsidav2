/** Grässtrån runt kameran. Strån växer fram ruta för ruta där marken är grön och glesnar med avståndet mot markens matta. */
import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshStandardNodeMaterial, Sphere, Vector3, type Camera
} from 'three/webgpu'
import { attribute, cameraPosition, cameraViewMatrix, color, cos, float, floor, fract, mix as mix0, modelWorldMatrix, positionGeometry, sin, smoothstep, varying, vec3, vec4 } from 'three/tsl'
import { brusCpu } from '../mark/brus'
import { flackar } from '../mark/flackar'
import { tillRam, urRam } from '../gata/mark/former'
import { paMattan } from '../liv/klippning/grasrutor'
import { ur12 } from '../liv/vagar'
import { andraSidan, gronska } from '../mark/gronska'
import { NARA } from '../mark/former'
import { markhojd, niva } from '../mark/hojd'
import { SNOFARG, uSno } from '../miljo'
import { tillHus66, tillVarld } from '../plats'
import { slump } from '../slump'
import { STENBUMLINGAR } from '../tomt'
import type { Kvalitet } from '../typer'
import { Genomlyst, uVinter, vind, type N } from './kort'

const mix = mix0 as (...a: N[]) => N
const RUTA = 2

/** En tuva: `stran` strån med rot, böj och vridning. position = mittlinjen, gS = tvärriktning + t, gK = [torrhet, bredd]. */
function tuva(stran: number, leder: number, radie: number, fro: number) {
  const r = slump(fro), p: number[] = [], s: number[] = [], k: number[] = [], i: number[] = []
  for (let b = 0; b < stran; b++) {
    const a = r() * 6.283, q = radie * Math.sqrt(r()), x = Math.cos(a) * q, z = Math.sin(a) * q, v = r() * 6.283, l = 0.25 + r() * 0.75, h = 0.6 + r() * 0.55, w = v + 1.57 + (r() - 0.5) * 1.6, torr = r() ** 7, br = 0.75 + r() * 0.5, o = p.length / 3
    for (let j = 0; j <= leder; j++) {
      const t = j / leder, bo = l * t * t * 0.75, y = h * (t - 0.22 * l * t * t)
      for (const e of j === leder ? [0] : [-1, 1]) { p.push(x + Math.cos(v) * bo * 0.055, y, z + Math.sin(v) * bo * 0.055); s.push(Math.cos(w) * e * (1 - t ** 2.2 * 0.75), t, Math.sin(w) * e * (1 - t ** 2.2 * 0.75)); k.push(torr, br) }
      if (j < leder) { const n = o + j * 2; if (j === leder - 1) i.push(n, n + 1, n + 2); else i.push(n, n + 1, n + 3, n, n + 3, n + 2) }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('gS', new Float32BufferAttribute(s, 3)); g.setAttribute('gK', new Float32BufferAttribute(k, 2)); g.setIndex(i)
  return g
}

/** `slut` = avstånd där lagret är borta, `full` = avstånd där det börjar glesna, `bredd` = strånas halva bredd i meter. */
interface Lager { slut: number; full: number; tathet: number; bredd: number; bredare: number; stran: number; leder: number; radie: number }
const lager = (k: Kvalitet): Lager[] => k === 'lag'
  ? [{ slut: 13, full: 2.5, tathet: 60, bredd: 0.0034, bredare: 0.2, stran: 8, leder: 1, radie: 0.075 }]
  : [
      { slut: 5.5, full: 1.4, tathet: k === 'hog' ? 230 : 120, bredd: 0.0019, bredare: 0.12, stran: 8, leder: 2, radie: 0.05 },
      { slut: k === 'hog' ? 20 : 15, full: 3.5, tathet: k === 'hog' ? 84 : 70, bredd: 0.0026, bredare: 0.2, stran: 8, leder: 1, radie: 0.075 }
    ]
const andel = (l: Lager, d: number) => d <= l.full ? 1 : Math.max(0, 1 - (d - l.full) / (l.slut - l.full)) ** 1.6

function material(l: Lager) {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, metalness: 0, roughness: 0.85 }), A = (n: string, t: string): N => attribute(n, t as 'vec4')
  const gP = A('gP', 'vec4'), gF = A('gF', 'vec4'), s = A('gS', 'vec3'), k = A('gK', 'vec2'), t = s.y
  const vr = floor(gP.w).mul(0.0245), rang = fract(gP.w), c = cos(vr) as N, si = sin(vr) as N, kring = (v: N): N => vec3(v.x.mul(c).add(v.z.mul(si)), v.y, v.z.mul(c).sub(v.x.mul(si)))
  const varld = (modelWorldMatrix as N).mul(vec4(gP.xyz, 1)).xyz, d = varld.sub(cameraPosition).length()
  // Samma glesning som på processorn, men varje tuva krymper mjukt i stället för att slås av
  const an = d.sub(l.full).div(l.slut - l.full).clamp(0, 1).oneMinus().pow(1.6), sk = smoothstep(0, 0.12, an.sub(rang)).mul(gF.w)
  const spret = mix(1, 2.4, uVinter) as N, mitt = kring((positionGeometry as N).mul(vec3(spret, 1, spret))), hojd = mix(sk.mul(0.2), sk.mul(k.y.sub(0.62).mul(0.62)), uVinter)
  const lok = vec3(mitt.x, mitt.y.mul(hojd), mitt.z).add(kring(vec3(s.x, 0, s.z)).mul(k.y.mul(l.bredd).mul(d.mul(l.bredare).add(1))).mul(smoothstep(0, 0.02, sk)))
  const pos = gP.xyz.add(lok)
  m.positionNode = pos.add(vind(pos.mul(vec3(1.4, 0, 1.4)), t.mul(t).mul(gF.w).mul(0.35)).mul(vec3(1, 0, 1)))
  const lut = varying((modelWorldMatrix as N).mul(vec4(kring(vec3(s.x.mul(0.45), 1, s.z.mul(0.45))).add(vec3(mitt.x, 0, mitt.z).mul(2.5)), 0)).xyz) as N
  m.normalNode = (cameraViewMatrix as N).mul(vec4(lut.normalize(), 0)).xyz.normalize()
  const torr = smoothstep(0.35, 0.8, k.x), ton = mix(gF.rgb.mul(0.5), vec3(0.3, 0.26, 0.11), torr.mul(0.75))
  const grund = varying(mix(ton, vec3(0.2, 0.17, 0.09), (uVinter as N).mul(0.6)).mul(t.mul(1.15).add(0.38))) as N
  const sno = varying(t.mul(0.5).add(0.1).mul(uSno as N)) as N
  m.colorNode = mix(grund, color(SNOFARG), sno)
  m.aoNode = varying(t.mul(0.55).add(0.45)) as N
  m.roughnessNode = float(0.85)
  m.setupLightingModel = () => new Genomlyst(grund.mul(vec3(1.2, 1.3, 0.5)).mul(0.5 / Math.PI))
  return m
}

type Ruta = { ute: boolean; x: number; z: number; n: number; P: Float32Array; F: Uint8Array }

export function skapaGras(kvalitet: Kvalitet) {
  const lagen = lager(kvalitet).map((l, i) => {
    const max = kvalitet === 'lag' ? 6500 : i === 0 ? 5200 : 13000, g = new InstancedBufferGeometry(), b = tuva(l.stran, l.leder, l.radie, 40 + i)
    g.setIndex(b.index); for (const a of ['position', 'gS', 'gK']) g.setAttribute(a, b.getAttribute(a))
    const P = new InstancedBufferAttribute(new Float32Array(max * 4), 4), F = new InstancedBufferAttribute(new Uint8Array(max * 4), 4, true)
    g.setAttribute('gP', P); g.setAttribute('gF', F); g.instanceCount = 0
    const m = new Mesh(g, material(l)); m.frustumCulled = false; m.receiveShadow = true
    return { l, max, g, P, F, m, rutor: new Map<number, Ruta | null>() }
  })
  /** På sommaren växer ett eget gräs på mattan framför nr 12, som blir klippt (liv/klippning). Rutorna där görs om när årstiden byts. */
  const [mx, mz] = tillRam(...ur12(5.4, 3.3)), vidMattan = (i: number, j: number) => Math.hypot((i + 0.5) * RUTA - mx, (j + 0.5) * RUTA - mz) < 5.6 + RUTA
  const fyll = (l: Lager, i: number, j: number, nr: number, sommar: boolean): Ruta | null => {
    const x0 = i * RUTA, z0 = j * RUTA; let summa = 0
    // Utanför det detaljerade området växer gräset i gata/vaxter
    if (x0 < NARA.x0 - RUTA || x0 > NARA.x1 || z0 < NARA.z0 || z0 >= NARA.z1) return null
    for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) summa += gronska(x0 + (a * RUTA) / 4, z0 + (b * RUTA) / 4)
    if (summa < 0.01) return null
    const helt = summa > 24.99, r = slump((i + 700) * 4001 + (j + 700) * 7 + nr), m = Math.round(l.tathet * RUTA * RUTA), P: number[] = [], F: number[] = []
    for (let q = 0; q < m; q++) {
      const x = x0 + r() * RUTA, z = z0 + r() * RUTA, g = helt ? 1 : gronska(x, z), slumpad = r(), v = r()
      if (x < NARA.x0 || x > NARA.x1 || g < 0.12 + slumpad * 0.75 || STENBUMLINGAR.some((s) => Math.hypot(x - s.x, z - s.z) < s.r * 0.92)) continue
      const tomt = z < 7 && z > -40 && x > -4 && x < 13.6, vilt = z > 13 && !andraSidan(x, z), stort = brusCpu(1, x, z, 23), l0 = brusCpu(0, x, z, 3.7), s0 = brusCpu(0, x, z, 23)
      const [ft, ff, fj] = tomt ? flackar(x, z) : [0, 0, 0]
      if (fj > 0.25 && r() < fj * 0.8) continue
      const torrt = Math.min(1, Math.max(0, (stort * 0.55 + l0 * 0.5 - 0.45) / 0.4)), tt = torrt * torrt * (3 - 2 * torrt) * (tomt ? 0.3 : 0.5) * (1 - ft) + ft * 0.72, kant = 1 - g, ljus = (s0 * 0.5 + 0.75) * (0.74 + r() * 0.46)
      const h = vilt ? 0.05 + 0.05 * brusCpu(2, x, z, 9) + 0.035 * r() * r() : tomt ? 0.036 + 0.014 * r() + 0.012 * l0 : 0.045 + 0.02 * r() + 0.02 * l0
      // Samma färgrecept som mattan (mark/ytor.ts), något mättat eftersom strån skuggar varandra
      const f = [0, 1, 2].map((c) => { const a = [0.062, 0.115, 0.022][c], b = [0.105, 0.16, 0.036][c], e = a + (b - a) * l0; return (e + ([0.28, 0.25, 0.105][c] - e) * tt) * ljus * [0.8, 0.95, 0.5][c] * (1 - ff * [0.5, 0.3, 0.45][c]) * (vilt ? [0.85, 0.8, 0.76][c] : 1) })
      if (sommar && vidMattan(i, j) && paMattan(...urRam(x, z))) continue
      P.push(x, niva(x, z) + markhojd(x, z) - 0.004, z, 0); F.push(...f.map((c) => Math.min(255, Math.round(c * 2 * 255))), Math.round(Math.min(1, (h * (1 + kant * 1.1 * v)) / 0.2) * 255))
    }
    const n = P.length / 4
    // Rang 0..1 i slumpordning: de första tuvorna finns kvar längst bort
    for (let q = 0; q < n; q++) P[q * 4 + 3] = Math.floor(r() * 256) + ((q + 0.5) / n) * 0.998
    // Utanför markens snötäcke ligger snön som färg, där får bara enstaka strån sticka upp
    return n ? { ute: x0 < -23 || x0 > 35 || z0 < -13 || z0 > 18, x: x0 + RUTA / 2, z: z0 + RUTA / 2, n, P: new Float32Array(P), F: new Uint8Array(F) } : null
  }
  const frustum = new Frustum(), M = new Matrix4(), klot = new Sphere(new Vector3(), RUTA * 0.72 + 1.2), kp = new Vector3(), kr = new Vector3(), fp = new Vector3(1e9, 0, 0), fr = new Vector3()
  let vinter = -1, kvar = false, fx = 0, fy = 0, forsta = true
  const uppdatera = (kamera: Camera) => {
    kamera.getWorldPosition(kp); kamera.getWorldDirection(kr)
    const nuV = uVinter.value as number, [ex, ey] = [kamera.projectionMatrix.elements[0], kamera.projectionMatrix.elements[5]]
    if (!kvar && nuV === vinter && ex === fx && ey === fy && kp.distanceTo(fp) < 0.3 && kr.dot(fr) > 0.9985) return
    if (nuV !== vinter) for (const { rutor } of lagen) for (const id of rutor.keys()) if (vidMattan(Math.floor(id / 5000) - 2000, (id % 5000) - 2000)) rutor.delete(id)
    fp.copy(kp); fr.copy(kr); vinter = nuV; kvar = false; fx = ex; fy = ey
    frustum.setFromProjectionMatrix(M.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse))
    const h = tillHus66(kp); h.y -= niva(h.x, h.z)
    let nya = 0
    for (const L of lagen) {
      const { l, max, P, F, g, rutor } = L, R = Math.sqrt(Math.max(0, l.slut * l.slut - h.y * h.y))
      let n = 0
      const lista: [number, number, number][] = []
      if (R > 0) for (let i = Math.floor((h.x - R) / RUTA); i <= Math.floor((h.x + R) / RUTA); i++) for (let j = Math.floor((h.z - R) / RUTA); j <= Math.floor((h.z + R) / RUTA); j++) {
        const cx = (i + 0.5) * RUTA, cz = (j + 0.5) * RUTA, d = Math.hypot(Math.max(0, Math.abs(cx - h.x) - RUTA / 2), h.y, Math.max(0, Math.abs(cz - h.z) - RUTA / 2))
        if (d > l.slut) continue
        klot.center.copy(tillVarld(cx, niva(cx, cz), cz))
        if (frustum.intersectsSphere(klot)) lista.push([d, i, j])
      }
      lista.sort((a, b) => a[0] - b[0])
      for (const [d, i, j] of lista) {
        const id = (i + 2000) * 5000 + j + 2000
        let q = rutor.get(id)
        if (q === undefined) {
          if (nya > 60 && !forsta) { kvar = true; continue }
          q = fyll(l, i, j, lagen.indexOf(L), nuV < 0.5); nya++; rutor.set(id, q)
        }
        if (!q) continue
        const m = Math.min(max - n, Math.ceil(q.n * andel(l, d) * (nuV ? (q.ute ? 0.02 : 0.35) : 1)))
        if (m <= 0) continue
        ;(P.array as Float32Array).set(q.P.subarray(0, m * 4), n * 4); (F.array as Uint8Array).set(q.F.subarray(0, m * 4), n * 4); n += m
      }
      g.instanceCount = n; L.m.visible = n > 0
      for (const a of [P, F]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true }
      if (rutor.size > 900) for (const id of rutor.keys()) { if (rutor.size < 600) break; rutor.delete(id) }
    }
    forsta = false
  }
  return { meshar: lagen.map((l) => l.m), uppdatera }
}
