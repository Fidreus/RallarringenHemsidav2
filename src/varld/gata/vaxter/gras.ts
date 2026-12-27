/** Riktiga grässtrån i en ring runt kameran, där gata/mark har gräs. Samma uppbyggnad som i vaxter/gras.ts, men i världens koordinater och på hojd(x, z). */
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshStandardNodeMaterial, Sphere, Vector3, type Camera } from 'three/webgpu'
import { attribute, cameraPosition, cameraViewMatrix, color, cos, float, floor, fract, mix as mix0, positionGeometry, sin, smoothstep, varying, vec3, vec4 } from 'three/tsl'
import { SNOFARG, uSno } from '../../miljo'
import { brusCpu } from '../../mark/brus'
import { slump } from '../../slump'
import type { Kvalitet } from '../../typer'
import { Genomlyst, uVinter, vind, type N } from '../../vaxter/kort'
import { TOMTER, hojd } from '../data'
import { gronska } from '../mark'
import { NARA66, tillRam } from '../mark/former'
import { iMynning, skarningsruta } from '../skarning'
import { ovardat } from '../vall'

const mix = mix0 as (...a: N[]) => N
const RUTA = 2

/** En tuva: position = strånas mittlinje, gS = tvärriktning och läge längs strået, gK = [torrhet, bredd]. */
function tuva(stran: number, leder: number, radie: number, fro: number) {
  const r = slump(fro), p: number[] = [], s: number[] = [], k: number[] = [], i: number[] = []
  for (let b = 0; b < stran; b++) {
    const a = r() * 6.283, q = radie * Math.sqrt(r()), x = Math.cos(a) * q, z = Math.sin(a) * q, v = r() * 6.283, l = 0.25 + r() * 0.75, h = 0.6 + r() * 0.55, w = v + 1.57 + (r() - 0.5) * 1.6, torr = r() ** 7, br = 0.75 + r() * 0.5, o = p.length / 3
    for (let j = 0; j <= leder; j++) {
      const t = j / leder, bo = l * t * t * 0.75, y = h * (t - 0.22 * l * t * t), sm = 1 - t ** 2.2 * 0.75
      for (const e of j === leder ? [0] : [-1, 1]) { p.push(x + Math.cos(v) * bo * 0.055, y, z + Math.sin(v) * bo * 0.055); s.push(Math.cos(w) * e * sm, t, Math.sin(w) * e * sm); k.push(torr, br) }
      if (j < leder) { const n = o + j * 2; if (j === leder - 1) i.push(n, n + 1, n + 2); else i.push(n, n + 1, n + 3, n, n + 3, n + 2) }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('gS', new Float32BufferAttribute(s, 3)); g.setAttribute('gK', new Float32BufferAttribute(k, 2)); g.setIndex(i)
  return g
}

interface Lager { slut: number; full: number; tathet: number; bredd: number; bredare: number; leder: number; radie: number; max: number }
const lager = (k: Kvalitet): Lager[] => [
  { slut: 5.5, full: 1.4, tathet: k === 'hog' ? 230 : 120, bredd: 0.0019, bredare: 0.12, leder: 2, radie: 0.05, max: 3400 },
  { slut: k === 'hog' ? 20 : 15, full: 3.5, tathet: k === 'hog' ? 84 : 70, bredd: 0.0026, bredare: 0.2, leder: 1, radie: 0.075, max: 7800 }
]
/** Högsta strået, i meter: vallens fjolårsgräs. Höjden packas i åtta bitar. */
const HOGST = 0.4
const andel = (l: Lager, d: number) => (d <= l.full ? 1 : Math.max(0, 1 - (d - l.full) / (l.slut - l.full)) ** 1.6)

function material(l: Lager) {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, metalness: 0, roughness: 0.85 }), A = (n: string, t: string): N => attribute(n, t as 'vec4')
  const gP = A('gP', 'vec4'), gF = A('gF', 'vec4'), hg = gF.w.mul(HOGST / 0.2) as N, s = A('gS', 'vec3'), k = A('gK', 'vec2'), t = s.y
  const vr = floor(gP.w).mul(0.0245), rang = fract(gP.w), c = cos(vr) as N, si = sin(vr) as N, kring = (v: N): N => vec3(v.x.mul(c).add(v.z.mul(si)), v.y, v.z.mul(c).sub(v.x.mul(si)))
  const d = gP.xyz.sub(cameraPosition).length()
  // Samma glesning som på processorn, men varje tuva krymper mjukt i stället för att slås av
  const an = d.sub(l.full).div(l.slut - l.full).clamp(0, 1).oneMinus().pow(1.6), sk = smoothstep(0, 0.12, an.sub(rang)).mul(hg)
  const spret = mix(1, 2.4, uVinter) as N, mitt = kring((positionGeometry as N).mul(vec3(spret, 1, spret))), h = mix(sk.mul(0.2), sk.mul(k.y.sub(0.62).mul(0.62)), uVinter)
  const pos = gP.xyz.add(vec3(mitt.x, mitt.y.mul(h), mitt.z)).add(kring(vec3(s.x, 0, s.z)).mul(k.y.mul(l.bredd).mul(d.mul(l.bredare).add(1)).mul(hg.max(1))).mul(smoothstep(0, 0.02, sk)))
  m.positionNode = pos.add(vind(pos.mul(vec3(1.4, 0, 1.4)), t.mul(t).mul(hg).mul(0.35)).mul(vec3(1, 0, 1)))
  const lut = varying(kring(vec3(s.x.mul(0.45), 1, s.z.mul(0.45))).add(vec3(mitt.x, 0, mitt.z).mul(2.5))) as N
  m.normalNode = (cameraViewMatrix as N).mul(vec4(lut.normalize(), 0)).xyz.normalize()
  const ton = mix(gF.rgb.mul(0.5), vec3(0.3, 0.26, 0.11), smoothstep(0.35, 0.8, k.x).mul(0.75))
  const grund = varying(mix(ton, vec3(0.2, 0.17, 0.09), (uVinter as N).mul(0.6)).mul(t.mul(1.15).add(0.38))) as N
  m.colorNode = mix(grund, color(SNOFARG), varying(t.mul(0.5).add(0.1).mul(uSno as N)))
  m.aoNode = varying(t.mul(0.55).add(0.45)) as N
  m.roughnessNode = float(0.85)
  m.setupLightingModel = () => new Genomlyst(grund.mul(vec3(1.2, 1.3, 0.5)).mul(0.5 / Math.PI))
  return m
}
type Ruta = { n: number; y: number; P: Float32Array; F: Uint8Array }
/** Klippta gräsmattor ligger vid husen. Det gemensamma gräset är högre och ojämnare. */
const TOMTRUTOR = TOMTER.flatMap((t) => { const p = t.ytor.filter((y) => y.slag === 'marksten' || y.slag === 'tra' || y.slag === 'rabatt').flatMap((y) => y.poly); return p.length ? [[Math.min(...p.map((q) => q[0])) - 7, Math.max(...p.map((q) => q[0])) + 7, Math.min(...p.map((q) => q[1])) - 7, Math.max(...p.map((q) => q[1])) + 7]] : [] })

export function skapaGras(kvalitet: Kvalitet) {
  const lagen = lager(kvalitet).map((l, i) => {
    const g = new InstancedBufferGeometry(), b = tuva(8, l.leder, l.radie, 40 + i)
    g.setIndex(b.index); for (const a of ['position', 'gS', 'gK']) g.setAttribute(a, b.getAttribute(a))
    const P = new InstancedBufferAttribute(new Float32Array(l.max * 4), 4), F = new InstancedBufferAttribute(new Uint8Array(l.max * 4), 4, true)
    g.setAttribute('gP', P); g.setAttribute('gF', F); g.instanceCount = 0
    const m = new Mesh(g, material(l)); m.frustumCulled = false; m.receiveShadow = true; m.visible = false
    return { l, g, P, F, m, rutor: new Map<number, Ruta | null>() }
  })
  const fyll = (l: Lager, i: number, j: number, nr: number): Ruta | null => {
    // I slänterna ner till en gångtunnel är marken för brant för att räknas ur rutans hörn, som på vallen, och i själva mynningen växer inget
    const x0 = i * RUTA, z0 = j * RUTA, [X, Z] = tillRam(x0 + 1, z0 + 1)
    // Innanför den färdiga marken runt nr 66 växer det gamla gräset
    const inne = X > NARA66.x0 - 1.5 && X < NARA66.x1 + 1.5 && Z > NARA66.z0 - 1.5 && Z < NARA66.z1 + 1.5; let summa = 0
    for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) summa += gronska(x0 + (a * RUTA) / 4, z0 + (b * RUTA) / 4)
    if (summa < 0.01) return null
    const slant = skarningsruta(x0 + 1, z0 + 1, 'hog') < 99, helt = summa > 24.99, r = slump((i + 700) * 4001 + (j + 700) * 7 + nr), m = Math.round(l.tathet * RUTA * RUTA), P: number[] = [], F: number[] = []
    const h00 = hojd(x0, z0), h10 = hojd(x0 + RUTA, z0), h01 = hojd(x0, z0 + RUTA), h11 = hojd(x0 + RUTA, z0 + RUTA), tomt = TOMTRUTOR.some((t) => x0 + 1 > t[0] && x0 + 1 < t[1] && z0 + 1 > t[2] && z0 + 1 < t[3])
    for (let q = 0; q < m; q++) {
      const u = r(), w = r(), x = x0 + u * RUTA, z = z0 + w * RUTA, s = r(), v = r(), [Xr, Zr] = tillRam(x, z)
      if (inne && Xr > NARA66.x0 && Xr < NARA66.x1 && Zr > NARA66.z0 && Zr < NARA66.z1) continue
      const g = helt ? 1 : gronska(x, z)
      if (g < 0.12 + s * 0.75 || slant && iMynning(x, z)) continue
      // Bruset räknas i husramen, som markens matta, så att torra fläckar hamnar på samma ställen
      const stort = brusCpu(1, Xr, Zr, 23), l0 = brusCpu(0, Xr, Zr, 3.7), s0 = brusCpu(0, Xr, Zr, 23), t0 = Math.min(1, Math.max(0, (stort * 0.55 + l0 * 0.5 - 0.45) / 0.4)), torrt = t0 * t0 * (3 - 2 * t0) * (tomt ? 0.3 : 0.5), vilt = ovardat(x, z), ljus = (s0 * 0.5 + 0.75) * (0.74 - vilt * 0.24 + r() * (0.46 + vilt * 0.6))
      const h = (tomt ? 0.036 + 0.014 * r() + 0.012 * l0 : 0.045 + 0.035 * brusCpu(2, Xr, Zr, 9) + 0.025 * r() * r() + 0.012 * l0) + (vilt && vilt * (0.05 + 0.2 * r() * (0.5 + l0)))
      for (let c = 0; c < 3; c++) { const a = [0.062, 0.115, 0.022][c], b = [0.105, 0.16, 0.036][c], e = a + (b - a) * l0; F.push(Math.min(255, Math.round((e + ([0.28, 0.25, 0.105][c] - e) * Math.max(torrt, vilt * 0.8)) * ljus * [0.8 - 0.2 * vilt, 0.95 - 0.23 * vilt, 0.5][c] * 510))) }
      // På vallen är marken för krokig för att räknas ur rutans hörn
      F.push(Math.round(Math.min(1, (h * (1 + (1 - g) * 1.1 * v)) / HOGST) * 255)); P.push(x, vilt > 0 || slant ? hojd(x, z) - 0.02 : (h00 * (1 - u) + h10 * u) * (1 - w) + (h01 * (1 - u) + h11 * u) * w - 0.004, z, 0)
    }
    const n = P.length / 4
    // Rang 0..1 i slumpordning: de första tuvorna finns kvar längst bort
    for (let q = 0; q < n; q++) P[q * 4 + 3] = Math.floor(r() * 256) + ((q + 0.5) / n) * 0.998
    return n ? { n, y: h00, P: new Float32Array(P), F: new Uint8Array(F) } : null
  }
  const frustum = new Frustum(), M = new Matrix4(), klot = new Sphere(new Vector3(), RUTA * 0.72 + 1.2), kp = new Vector3(), kr = new Vector3(), fp = new Vector3(1e9, 0, 0), fr = new Vector3()
  let vinter = -1, kvar = false, fx = 0, fy = 0, forsta = true
  const uppdatera = (kamera: Camera) => {
    kamera.getWorldPosition(kp); kamera.getWorldDirection(kr)
    const nuV = uVinter.value as number, ex = kamera.projectionMatrix.elements[0], ey = kamera.projectionMatrix.elements[5]
    if (!kvar && nuV === vinter && ex === fx && ey === fy && kp.distanceToSquared(fp) < 0.09 && kr.dot(fr) > 0.9985) return
    fp.copy(kp); fr.copy(kr); vinter = nuV; kvar = false; fx = ex; fy = ey
    frustum.setFromProjectionMatrix(M.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse))
    const mark = hojd(kp.x, kp.z), H = Math.max(0, kp.y - mark), t0 = performance.now()
    lagen.forEach((L, nr) => {
      const { l, P, F, g, rutor } = L, R = Math.sqrt(Math.max(0, l.slut * l.slut - H * H)), lista: [number, number, number][] = []; let n = 0
      if (R > 0) for (let i = Math.floor((kp.x - R) / RUTA); i <= Math.floor((kp.x + R) / RUTA); i++) for (let j = Math.floor((kp.z - R) / RUTA); j <= Math.floor((kp.z + R) / RUTA); j++) {
        const cx = (i + 0.5) * RUTA, cz = (j + 0.5) * RUTA, d = Math.hypot(Math.max(0, Math.abs(cx - kp.x) - RUTA / 2), H, Math.max(0, Math.abs(cz - kp.z) - RUTA / 2))
        if (d > l.slut) continue
        klot.center.set(cx, hojd(cx, cz), cz)
        if (frustum.intersectsSphere(klot)) lista.push([d, i, j])
      }
      lista.sort((a, b) => a[0] - b[0])
      for (const [d, i, j] of lista) {
        const id = (i + 2000) * 5000 + j + 2000; let q = rutor.get(id)
        if (q === undefined) {
          // När man går växer nya rutor fram några i taget, så att ingen bild tar lång tid
          if (!forsta && performance.now() - t0 > 4) { kvar = true; continue }
          q = fyll(l, i, j, nr); rutor.set(id, q)
        }
        if (!q) continue
        const m = Math.min(l.max - n, Math.ceil(q.n * andel(l, d) * (nuV ? 0.05 : 1)))
        if (m <= 0) continue
        ;(P.array as Float32Array).set(q.P.subarray(0, m * 4), n * 4); (F.array as Uint8Array).set(q.F.subarray(0, m * 4), n * 4); n += m
      }
      g.instanceCount = n; L.m.visible = n > 0
      if (n) for (const a of [P, F]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true }
      if (rutor.size > 900) for (const id of rutor.keys()) { if (rutor.size < 600) break; rutor.delete(id) }
    })
    forsta = false
  }
  return { meshar: lagen.map((l) => l.m), uppdatera }
}
