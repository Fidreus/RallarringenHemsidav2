// Samlar geometri per material: läge, normal, uv (meter), färg och fyra fria tal per hörn.
import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute } from 'three/webgpu'

export type V3 = [number, number, number]
export type V4 = [number, number, number, number]
/** Hörn: x y z, nx ny nz, u v, r g b (rot ur linjär färg), d0 d1 d2 d3 */
export type Horn = number[]

export const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const prick = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const kryss = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const langd = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const enhet = (a: V3): V3 => { const l = langd(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const blanda = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** Punkt i en bas: o + x·ex + y·ey + z·ez */
export const bas = (o: V3, ex: V3, ey: V3, ez: V3) => (x: number, y: number, z: number): V3 => [
  o[0] + ex[0] * x + ey[0] * y + ez[0] * z, o[1] + ex[1] * x + ey[1] * y + ez[1] * z, o[2] + ex[2] * x + ey[2] * y + ez[2] * z
]

const f = new Color()
/** Färg som roten ur linjär, så att 8 bitar räcker i mörkret. Materialet kvadrerar. */
export function farg(hex: string | number, ljus = 1): V3 {
  f.set(hex as string)
  return [Math.sqrt(f.r * ljus), Math.sqrt(f.g * ljus), Math.sqrt(f.b * ljus)]
}
export const ton = (c: V3, k: number): V3 => { const s = Math.sqrt(k); return [Math.min(1, c[0] * s), Math.min(1, c[1] * s), Math.min(1, c[2] * s)] }

export class Nat {
  p: number[] = []
  n: number[] = []
  t: number[] = []
  c: number[] = []
  d: number[] = []
  i: number[] = []

  horn(p: V3, n: V3, u: number, v: number, c: V3, d: V4) {
    this.p.push(p[0], p[1], p[2])
    this.n.push(n[0], n[1], n[2])
    this.t.push(u, v)
    this.c.push(c[0], c[1], c[2])
    this.d.push(d[0], d[1], d[2], d[3])
    return this.p.length / 3 - 1
  }

  /** Konvex polygon. Vänds så att den vetter åt n. uv = koordinater längs eu och ev. */
  yta(p: V3[], n: V3, eu: V3, ev: V3, c: V3, d: V4 | ((p: V3) => V4), uv0: [number, number] = [0, 0]) {
    if (p.length < 3) return
    const k: V3 = [0, 0, 0]
    for (let i = 1; i < p.length - 1; i++) { const q = kryss(minus(p[i], p[0]), minus(p[i + 1], p[0])); k[0] += q[0]; k[1] += q[1]; k[2] += q[2] }
    const f = prick(k, n) > 0 ? 1 : -1, b = this.p.length / 3
    for (const q of p) this.horn(q, n, prick(q, eu) + uv0[0], prick(q, ev) + uv0[1], c, typeof d === 'function' ? d(q) : d)
    for (let i = 1; i < p.length - 1; i++) f > 0 ? this.i.push(b, b + i, b + i + 1) : this.i.push(b, b + i + 1, b + i)
  }

  /** Bräda eller låda. Ådringen (uv.v) går längs ey. `fas` bryter kanterna på +z-sidan. `utan` = ytor som inte syns: x X y Y z Z. */
  lada(o: V3, ex: V3, ey: V3, ez: V3, r: [number, number, number, number, number, number], c: V3, d: V4, val: { fas?: number; utan?: string; uv0?: [number, number] } = {}) {
    const P = bas(o, ex, ey, ez), [x0, x1, y0, y1, z0, z1] = r, k = val.fas ?? 0, u = val.utan ?? '', uv = val.uv0 ?? [0, 0], neg = (v: V3): V3 => [-v[0], -v[1], -v[2]], za = z1 - k
    if (!u.includes('Z')) this.yta([P(x0 + k, y0, z1), P(x1 - k, y0, z1), P(x1 - k, y1, z1), P(x0 + k, y1, z1)], ez, ex, ey, c, d, uv)
    if (!u.includes('z')) this.yta([P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)], neg(ez), ex, ey, c, d, uv)
    if (!u.includes('X')) this.yta([P(x1, y0, z0), P(x1, y0, za), P(x1, y1, za), P(x1, y1, z0)], ex, ez, ey, c, d, uv)
    if (!u.includes('x')) this.yta([P(x0, y0, z0), P(x0, y0, za), P(x0, y1, za), P(x0, y1, z0)], neg(ex), ez, ey, c, d, uv)
    if (k) {
      this.yta([P(x1, y0, za), P(x1 - k, y0, z1), P(x1 - k, y1, z1), P(x1, y1, za)], enhet(plus(ex, ez)), ez, ey, c, d, uv)
      this.yta([P(x0, y0, za), P(x0 + k, y0, z1), P(x0 + k, y1, z1), P(x0, y1, za)], enhet(minus(ez, ex)), ez, ey, c, d, uv)
    }
    if (!u.includes('Y')) this.yta([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, za), P(x1 - k, y1, z1), P(x0 + k, y1, z1), P(x0, y1, za)], ey, ex, ez, c, d, uv)
    if (!u.includes('y')) this.yta([P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, za), P(x1 - k, y0, z1), P(x0 + k, y0, z1), P(x0, y0, za)], neg(ey), ex, ez, c, d, uv)
  }

  /** Rutnät av punkter P(i,j) med mjuka normaler som räknas ur grannarna. Framsidan ges av di × dj. */
  rutnat(ni: number, nj: number, P: (i: number, j: number) => V3, c: V3 | ((i: number, j: number) => V3), d: V4 | ((i: number, j: number) => V4), vand = false, slutenI = false) {
    const b = this.p.length / 3, m = (i: number) => (slutenI ? ((i % ni) + ni) % ni : Math.min(ni, Math.max(0, i))), h = (j: number) => Math.min(nj, Math.max(0, j))
    let u = 0
    for (let i = 0; i <= ni; i++) {
      let v = 0
      if (i) u += langd(minus(P(i, 0), P(i - 1, 0))) || 0.01
      for (let j = 0; j <= nj; j++) {
        const q = P(i, j)
        if (j) v += langd(minus(q, P(i, j - 1)))
        let n = kryss(minus(P(m(i + 1), j), P(m(i - 1), j)), minus(P(i, h(j + 1)), P(i, h(j - 1))))
        if (langd(n) < 1e-12) n = kryss(minus(P(m(i + 1), h(j + 1)), P(m(i - 1), h(j + 1))), minus(P(i, h(j + 1)), P(i, h(j - 1))))
        if (langd(n) < 1e-12) n = kryss(minus(P(m(i + 1), h(j - 1)), P(m(i - 1), h(j - 1))), minus(P(i, h(j + 1)), P(i, h(j - 1))))
        n = enhet(n)
        this.horn(q, vand ? [-n[0], -n[1], -n[2]] : n, u, v, typeof c === 'function' ? c(i, j) : c, typeof d === 'function' ? d(i, j) : d)
      }
    }
    for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) {
      const a = b + i * (nj + 1) + j, e = a + nj + 1
      vand ? this.i.push(a, a + 1, e + 1, a, e + 1, e) : this.i.push(a, e, e + 1, a, e + 1, a + 1)
    }
  }

  /** Rör längs en linje. */
  ror(pkt: V3[], r: number | ((k: number) => number), seg: number, c: V3, d: V4, lock = false) {
    if (pkt.length < 2) return
    const T = pkt.map((_, k) => enhet(minus(pkt[Math.min(k + 1, pkt.length - 1)], pkt[Math.max(k - 1, 0)])))
    let nn = enhet(kryss(T[0], Math.abs(T[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
    const R = T.map((t) => { nn = enhet(plus(nn, t, -prick(nn, t))); return [nn, kryss(t, nn)] as [V3, V3] })
    const rad = (k: number) => (typeof r === 'number' ? r : r(k))
    const P = (i: number, k: number): V3 => { const a = (i / seg) * Math.PI * 2; return plus(plus(pkt[k], R[k][0], Math.cos(a) * rad(k)), R[k][1], Math.sin(a) * rad(k)) }
    this.rutnat(seg, pkt.length - 1, P, c, d, false, true)
    if (lock) for (const k of [0, pkt.length - 1]) {
      const n: V3 = k ? T[k] : [-T[k][0], -T[k][1], -T[k][2]]
      this.yta(Array.from({ length: seg }, (_, i) => P(i, k)), n, R[k][0], R[k][1], c, d)
    }
  }

  /** Rotationskropp runt y-axeln genom o. profil = [radie, höjd] nerifrån och upp på utsidan. */
  svarv(o: V3, profil: [number, number][], seg: number, c: V3, d: V4, axel: [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
    const P = bas(o, ...axel)
    this.rutnat(seg, profil.length - 1, (i, j) => { const a = (-i / seg) * Math.PI * 2, [r, h] = profil[j]; return P(Math.cos(a) * r, h, Math.sin(a) * r) }, c, d, false, true)
  }

  tri(a: Horn, b: Horn, c: Horn) {
    for (const h of [a, b, c]) this.i.push(this.horn([h[0], h[1], h[2]], [h[3], h[4], h[5]], h[6], h[7], [h[8], h[9], h[10]], [h[11], h[12], h[13], h[14]]))
  }
  polygonHorn(p: Horn[]) {
    const b = this.p.length / 3
    for (const h of p) this.horn([h[0], h[1], h[2]], [h[3], h[4], h[5]], h[6], h[7], [h[8], h[9], h[10]], [h[11], h[12], h[13], h[14]])
    for (let i = 1; i < p.length - 1; i++) this.i.push(b, b + i, b + i + 1)
  }

  /** Lägger ett annat näts ytor sist i det här. */
  fogaTill(o: Nat) {
    const b = this.p.length / 3
    for (const [a, c] of [[this.p, o.p], [this.n, o.n], [this.t, o.t], [this.c, o.c], [this.d, o.d]]) for (const x of c) a.push(x)
    for (const k of o.i) this.i.push(b + k)
  }

  get trianglar() { return this.i.length / 3 }

  geometri(spegel: number | null = null, flyttal = false): BufferGeometry {
    const g = new BufferGeometry(), antal = this.p.length / 3
    if (spegel !== null) {
      for (let k = 0; k < antal; k++) { this.p[k * 3] = spegel - this.p[k * 3]; this.n[k * 3] *= -1; if (flyttal) this.d[k * 4] *= -1 }
      for (let k = 0; k < this.i.length; k += 3) { const s = this.i[k + 1]; this.i[k + 1] = this.i[k + 2]; this.i[k + 2] = s }
    }
    const u8 = (a: number[], s: number, fyll?: number) => {
      const o = new Uint8Array(antal * 4)
      for (let k = 0; k < antal; k++) for (let j = 0; j < 4; j++) o[k * 4 + j] = Math.round(Math.min(1, Math.max(0, j < s ? a[k * s + j] : fyll ?? 1)) * 255)
      return new BufferAttribute(o, 4, true)
    }
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.n, 3))
    g.setAttribute('uv', new Float32BufferAttribute(this.t, 2))
    g.setAttribute('farg', u8(this.c, 3))
    g.setAttribute('data', flyttal ? new Float32BufferAttribute(this.d, 4) : u8(this.d, 4))
    g.setIndex(antal > 65535 ? new BufferAttribute(new Uint32Array(this.i), 1) : new BufferAttribute(new Uint16Array(this.i), 1))
    return g
  }
}

export type Halvplan = [number, number, number] // a·u + b·v + c >= 0 är innanför
export const avst = (h: Halvplan, u: number, v: number) => h[0] * u + h[1] * v + h[2]
/** Halvplan genom två punkter, innanför = vänster om a→b. */
export function linje(a: [number, number], b: [number, number]): Halvplan {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy)
  return [-dy / l, dx / l, (dy * a[0] - dx * a[1]) / l]
}

/** Delar en konvex polygon i [innanför, utanför]. */
export function dela<T extends number[]>(p: T[], d: (h: T) => number): [T[], T[]] {
  const inne: T[] = [], ute: T[] = []
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], da = d(a), db = d(b)
    if (da >= 0) inne.push(a)
    if (da <= 0) ute.push(a)
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
      const t = da / (da - db), m = a.map((x, k) => x + (b[k] - x) * t) as T
      inne.push(m)
      ute.push(m)
    }
  }
  return [inne.length > 2 ? inne : [], ute.length > 2 ? ute : []]
}
/** Det som ligger utanför ett konvext område, som konvexa bitar. */
export function utanfor<T extends number[]>(p: T[], omr: ((h: T) => number)[]): T[][] {
  const ut: T[][] = []
  let rest = p
  for (const d of omr) {
    if (!rest.length) break
    const [i, u] = dela(rest, d)
    if (u.length) ut.push(u)
    rest = i
  }
  return ut
}
export const rektangel = (x0: number, x1: number, y0: number, y1: number): Halvplan[] => [[1, 0, -x0], [-1, 0, x1], [0, 1, -y0], [0, -1, y1]]
export const mjuk = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** Mjukt brus i två dimensioner, -1..1. */
export function brus2(x: number, y: number, fro = 0): number {
  const h = (i: number, j: number) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(fro + 11, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1 }
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b)
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v
}
