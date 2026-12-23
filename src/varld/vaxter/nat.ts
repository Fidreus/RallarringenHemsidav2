/** Hjälp för vanliga nät: stammar, krukor, mörka kärnor och snötäcken. */
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, type Material } from 'three/webgpu'
import { cameraViewMatrix, color, mx_noise_float, normalWorldGeometry, positionWorld, smoothstep, vec3, vec4, vertexColor } from 'three/tsl'
import { SNOFARG, medSno } from '../miljo'
import type { N, V3 } from './kort'

/** Mjukt värdebrus -1..1, samma varje gång. */
export function brus(x: number, y: number, z: number, fro = 0): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - ix), v = f(y - iy), w = f(z - iz)
  const h = (i: number, j: number, k: number) => { let n = Math.imul(ix + i, 374761393) ^ Math.imul(iy + j, 668265263) ^ Math.imul(iz + k, 1274126177) ^ Math.imul(fro + 1, 2246822519); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1 }
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w)
}

export class Nat {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = []; i: number[] = []
  get antal() { return this.p.length / 3 }
  /** Rutnät av punkter. fn(a, b) med a, b i 0..1 ger läge. Normaler räknas ut efteråt. */
  yta(na: number, nb: number, fn: (a: number, b: number) => V3, farg: V3 | ((a: number, b: number, p: V3) => V3), vand = false) {
    const o = this.antal
    for (let a = 0; a <= na; a++) for (let b = 0; b <= nb; b++) { const p = fn(a / na, b / nb); this.p.push(...p); this.n.push(0, 0, 0); this.u.push(a / na, b / nb); this.c.push(...(typeof farg === 'function' ? farg(a / na, b / nb, p) : farg)) }
    for (let a = 0; a < na; a++) for (let b = 0; b < nb; b++) { const q = o + a * (nb + 1) + b, r = q + nb + 1; if (vand) this.i.push(q, q + 1, r, r, q + 1, r + 1); else this.i.push(q, r, q + 1, r, r + 1, q + 1) }
  }
  ror(k: V3[], r0: number, r1: number, farg: V3, sidor = 5) {
    const m = k.length - 1
    this.yta(m, sidor, (a, b) => {
      const j = Math.round(a * m), p = k[j], q = k[Math.min(m, j + 1)], o = k[Math.max(0, j - 1)], d: V3 = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], l = Math.hypot(...d) || 1
      const t: V3 = Math.abs(d[1] / l) > 0.9 ? [1, 0, 0] : [0, 1, 0], x: V3 = [d[1] * t[2] - d[2] * t[1], d[2] * t[0] - d[0] * t[2], d[0] * t[1] - d[1] * t[0]], lx = Math.hypot(...x) || 1, X = x.map((v) => v / lx) as V3
      const y: V3 = [(d[1] * X[2] - d[2] * X[1]) / l, (d[2] * X[0] - d[0] * X[2]) / l, (d[0] * X[1] - d[1] * X[0]) / l], v = b * Math.PI * 2, r = r0 + (r1 - r0) * a
      return [0, 1, 2].map((s) => p[s] + (Math.cos(v) * X[s] + Math.sin(v) * y[s]) * r) as V3
    }, farg, true)
  }
  bygg(mat: Material, skugga = true): Mesh {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new Float32BufferAttribute(this.c, 3)); g.setIndex(this.i)
    g.computeVertexNormals()
    // Sy ihop normalerna där ytan möter sig själv
    const m = new Map<string, number[]>(), na = g.getAttribute('normal')
    for (let i = 0; i < this.antal; i++) { const k = `${Math.round(this.p[i * 3] * 2e3)},${Math.round(this.p[i * 3 + 1] * 2e3)},${Math.round(this.p[i * 3 + 2] * 2e3)}`; const l = m.get(k); if (l) l.push(i); else m.set(k, [i]) }
    for (const l of m.values()) if (l.length > 1) { let x = 0, y = 0, z = 0; for (const i of l) { x += na.getX(i); y += na.getY(i); z += na.getZ(i) } const d = Math.hypot(x, y, z) || 1; for (const i of l) na.setXYZ(i, x / d, y / d, z / d) }
    const o = new Mesh(g, mat); o.castShadow = skugga; o.receiveShadow = true; return o
  }
}

/** Ved, krukor och jordiga kärnor: färg per hörn, grynig yta. */
export const vedMaterial = () => {
  const m = new MeshPhysicalNodeMaterial({ roughness: 0.9 }), p = (positionWorld as N), c = (vertexColor() as N).rgb
  // De mörka kärnorna inne i häck och buskar speglar ingen himmel
  m.specularIntensityNode = smoothstep(0.02, 0.06, c.g) as never
  m.colorNode = c.mul(mx_noise_float(p.mul(vec3(38, 9, 38))).mul(0.28).add(1))
  return medSno(m, { lutning: [0.3, 0.75], brus: 0.35 })
}
/** Tjock snö ovanpå häck och buskar. */
export const snoMaterial = () => {
  const m = new MeshStandardNodeMaterial({ roughness: 0.85 }), p = (positionWorld as N)
  const a = mx_noise_float(p.mul(5)), b = mx_noise_float(p.mul(5).add(31)), c = mx_noise_float(p.mul(42)), d = mx_noise_float(p.mul(42).add(17))
  const n = (normalWorldGeometry as N).add(vec3(a.mul(0.22).add(c.mul(0.12)), 0, b.mul(0.22).add(d.mul(0.12)))).normalize()
  m.normalNode = (cameraViewMatrix as N).mul(vec4(n, 0)).xyz.normalize()
  m.colorNode = color(SNOFARG).mul(c.mul(0.04).add(0.98)) as never
  return m
}
