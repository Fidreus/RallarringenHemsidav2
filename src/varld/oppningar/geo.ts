// Samlar många små delar i en enda geometri per material. Färg, yta och bakat ljus ligger som hörnattribut.
import { Box3, BufferGeometry, Color, Float32BufferAttribute, Matrix3, Matrix4, Vector3 } from 'three/webgpu'

export interface Yta {
  farg: Color
  grov: number
  metall: number
  /** Ådring/penseldrag 0..1 längs uv.v. */
  adring: number
  /** Ute: hur mycket snö ytan får ta emot. Inne: egen lyskraft på kvällen. */
  extra: number
  /** Ute: fönsterljus som träffar ytan på kvällen (bleck och smygar). */
  glod: number
}
export type YtVal = Partial<Omit<Yta, 'farg'>> & { farg?: Color | number }
type P3 = readonly [number, number, number]

const v = new Vector3(), w = new Vector3(), q = new Vector3(), ident = new Matrix4()

export class Samling {
  private p: number[] = []
  private n: number[] = []
  private u: number[] = []
  private c: number[] = []
  private y: number[] = []
  private s: number[] = []
  private g: number[] = []
  private i: number[] = []
  private m = new Matrix4()
  private nm = new Matrix3()
  private yta: Yta = { farg: new Color(1, 1, 1), grov: 0.6, metall: 0, adring: 0, extra: 0, glod: 0 }
  /** Lådor som skymmer ljus när rummet bakas. */
  block: Box3[] = []

  get antal() { return this.p.length / 3 }
  get lyser() { return this.g.some((v) => v > 0) }

  ram(m: Matrix4 = ident) { this.m.copy(m); this.nm.getNormalMatrix(m); return this }

  /** Ytan som allt efterföljande får. Utelämnade fält går tillbaka till standard. */
  med(o: YtVal) {
    const f = o.farg ?? 0xffffff
    this.yta = { farg: f instanceof Color ? f : new Color(f), grov: o.grov ?? 0.6, metall: o.metall ?? 0, adring: o.adring ?? 0, extra: o.extra ?? 0, glod: o.glod ?? 0 }
    return this
  }

  private horn(x: number, y: number, z: number, nx: number, ny: number, nz: number, a: number, b: number) {
    v.set(x, y, z).applyMatrix4(this.m)
    w.set(nx, ny, nz).applyMatrix3(this.nm).normalize()
    this.p.push(v.x, v.y, v.z)
    this.n.push(w.x, w.y, w.z)
    this.u.push(a, b)
    const t = this.yta
    this.c.push(t.farg.r, t.farg.g, t.farg.b)
    this.y.push(t.grov, t.metall, t.adring, t.extra)
    this.g.push(t.glod)
  }

  /** Fyrhörning, moturs sedd framifrån. u löper a→b, v löper a→d, i meter. */
  ruta(a: P3, b: P3, c: P3, d: P3, nu = 1, nv = 1, uv0: readonly [number, number] = [0, 0]) {
    v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    w.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])
    if (v.lengthSq() < 1e-12) v.set(c[0] - d[0], c[1] - d[1], c[2] - d[2])
    if (w.lengthSq() < 1e-12) w.set(c[0] - b[0], c[1] - b[1], c[2] - b[2])
    const lu = v.length(), lv = w.length()
    q.crossVectors(v, w).normalize()
    const [nx, ny, nz] = q.toArray(), bas = this.antal, slump = this.yta.adring ? (a[0] * 13.7 + a[1] * 7.3 + a[2] * 3.1) % 5 : 0
    for (let j = 0; j <= nv; j++) for (let k = 0; k <= nu; k++) {
      const s = k / nu, t = j / nv, e = (o: 0 | 1 | 2) => (a[o] * (1 - s) + b[o] * s) * (1 - t) + (d[o] * (1 - s) + c[o] * s) * t
      this.horn(e(0), e(1), e(2), nx, ny, nz, uv0[0] + s * lu, uv0[1] + t * lv + slump)
    }
    for (let j = 0; j < nv; j++) for (let k = 0; k < nu; k++) {
      const o = bas + j * (nu + 1) + k
      this.i.push(o, o + 1, o + nu + 2, o, o + nu + 2, o + nu + 1)
    }
    return this
  }

  /**
   * Låda. `fas` = avfasade kanter på framsidan (+Z). `utan` = sidor som hoppas över ("x-" osv).
   * `nat` = största rutstorlek (för bakat ljus). `block` = skymmer bakat ljus. `langs` = ådringens riktning.
   */
  lada(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: { fas?: number; utan?: string; nat?: number; block?: boolean; langs?: 'x' | 'y' | 'z' } = {}) {
    const f = o.fas ?? 0, r = o.utan ?? '', N = (l: number) => (o.nat ? Math.max(1, Math.round(l / o.nat)) : 1)
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, zf = z1 - f, L = o.langs ?? (dx > dy && dx > dz ? 'x' : dy >= dz ? 'y' : 'z')
    // Varje sida ges så att v löper längs ådringen när det går.
    const sida = (namn: string, h: P3[], lu: 'x' | 'y' | 'z', lv: 'x' | 'y' | 'z') => {
      if (r.includes(namn)) return
      const l = { x: dx, y: dy, z: dz }
      if (lu === L) this.ruta(h[1], h[2], h[3], h[0], N(l[lv]), N(l[lu]))
      else this.ruta(h[0], h[1], h[2], h[3], N(l[lu]), N(l[lv]))
    }
    sida('z+', [[x0 + f, y0 + f, z1], [x1 - f, y0 + f, z1], [x1 - f, y1 - f, z1], [x0 + f, y1 - f, z1]], 'x', 'y')
    sida('z-', [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], 'x', 'y')
    sida('x+', [[x1, y0, zf], [x1, y0, z0], [x1, y1, z0], [x1, y1, zf]], 'z', 'y')
    sida('x-', [[x0, y0, z0], [x0, y0, zf], [x0, y1, zf], [x0, y1, z0]], 'z', 'y')
    sida('y+', [[x0, y1, zf], [x1, y1, zf], [x1, y1, z0], [x0, y1, z0]], 'x', 'z')
    sida('y-', [[x0, y0, z0], [x1, y0, z0], [x1, y0, zf], [x0, y0, zf]], 'x', 'z')
    if (f > 0) {
      this.ruta([x0, y0, zf], [x1, y0, zf], [x1 - f, y0 + f, z1], [x0 + f, y0 + f, z1])
      this.ruta([x1, y0, zf], [x1, y1, zf], [x1 - f, y1 - f, z1], [x1 - f, y0 + f, z1])
      this.ruta([x1, y1, zf], [x0, y1, zf], [x0 + f, y1 - f, z1], [x1 - f, y1 - f, z1])
      this.ruta([x0, y1, zf], [x0, y0, zf], [x0 + f, y0 + f, z1], [x0 + f, y1 - f, z1])
    }
    if (o.block) this.block.push(new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1)).applyMatrix4(this.m))
    return this
  }

  /** Sveper en profil [inåt, z] runt en rektangel, med geringar. Yttersta punkten först. */
  karm(x0: number, y0: number, x1: number, y1: number, profil: readonly (readonly [number, number])[]) {
    let langd = 0
    for (let k = 0; k + 1 < profil.length; k++) {
      const [a, za] = profil[k], [b, zb] = profil[k + 1], uv: [number, number] = [0, langd]
      this.vag([x0 + a, y0 + a, za], [x1 - a, y0 + a, za], [x1 - b, y0 + b, zb], [x0 + b, y0 + b, zb], uv)
      this.vag([x1 - a, y0 + a, za], [x1 - a, y1 - a, za], [x1 - b, y1 - b, zb], [x1 - b, y0 + b, zb], uv)
      this.vag([x1 - a, y1 - a, za], [x0 + a, y1 - a, za], [x0 + b, y1 - b, zb], [x1 - b, y1 - b, zb], uv)
      this.vag([x0 + a, y1 - a, za], [x0 + a, y0 + a, za], [x0 + b, y0 + b, zb], [x0 + b, y1 - b, zb], uv)
      langd += Math.hypot(b - a, zb - za)
    }
    return this
  }

  /** Som `ruta` men med v längs a→b, så att ådringen följer brädan. */
  private vag(a: P3, b: P3, c: P3, d: P3, uv0: [number, number]) { this.ruta(b, c, d, a, 1, 1, [uv0[1], uv0[0]]) }

  /** Lägger till en vanlig three-geometri. Den kastas efteråt. */
  geom(g: BufferGeometry, m?: Matrix4) {
    if (m) g.applyMatrix4(m)
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, bas = this.antal
    for (let k = 0; k < P.count; k++) this.horn(P.getX(k), P.getY(k), P.getZ(k), N.getX(k), N.getY(k), N.getZ(k), U ? U.getX(k) : 0, U ? U.getY(k) : 0)
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(bas + g.index.getX(k))
    else for (let k = 0; k < P.count; k++) this.i.push(bas + k)
    g.dispose()
    return this
  }

  /** Mjuk yta ur en funktion (u, v i 0..1) som ger läge och eventuellt höjd (skrivs i yta.w). u × v ska peka ut från ytan. */
  falt(nu: number, nv: number, f: (u: number, v: number) => readonly [number, number, number, number?]) {
    const bas = this.antal, e = 1e-3, ex = this.yta.extra
    for (let j = 0; j <= nv; j++) for (let k = 0; k <= nu; k++) {
      const a = k / nu, b = j / nv, h = f(a, b), u1 = f(a + e, b), u0 = f(a - e, b), v1 = f(a, b + e), v0 = f(a, b - e)
      v.set(u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2])
      w.set(v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2])
      q.crossVectors(v, w).normalize()
      if (h[3] !== undefined) this.yta.extra = h[3]
      const [nx, ny, nz] = q.toArray()
      this.horn(h[0], h[1], h[2], nx, ny, nz, h[0], h[2])
    }
    this.yta.extra = ex
    for (let j = 0; j < nv; j++) for (let k = 0; k < nu; k++) {
      const o = bas + j * (nu + 1) + k
      this.i.push(o, o + 1, o + nu + 2, o, o + nu + 2, o + nu + 1)
    }
    return this
  }

  /** Fri triangel med egna färger per hörn. */
  tri(a: P3, b: P3, c: P3, farger?: [Color, Color, Color]) {
    v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    w.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    q.crossVectors(v, w).normalize()
    const [nx, ny, nz] = q.toArray(), bas = this.antal, f = this.yta.farg
    ;[a, b, c].forEach((h, k) => { if (farger) this.yta.farg = farger[k]; this.horn(h[0], h[1], h[2], nx, ny, nz, k === 1 ? 1 : 0, k === 2 ? 1 : 0) })
    this.yta.farg = f
    this.i.push(bas, bas + 1, bas + 2)
    return this
  }

  /** Räknar ut bakat ljus för hörnen från `fran` och framåt. Negativ `extra` märker tunt material (blad, tyg) och nollas efteråt. */
  baka(fran: number, ljus: (p: Vector3, n: Vector3, extra: number, ut: number[]) => void) {
    const p = new Vector3(), n = new Vector3(), ut = [0, 0, 0, 0]
    while (this.s.length < fran * 4) this.s.push(0)
    for (let k = fran; k < this.antal; k++) {
      ljus(p.fromArray(this.p, k * 3), n.fromArray(this.n, k * 3), this.y[k * 4 + 3], ut)
      this.s.push(ut[0], ut[1], ut[2], ut[3])
      this.y[k * 4 + 3] = Math.max(0, this.y[k * 4 + 3])
    }
  }

  bygg(): BufferGeometry {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.n, 3))
    g.setAttribute('uv', new Float32BufferAttribute(this.u, 2))
    g.setAttribute('farg', new Float32BufferAttribute(this.c, 3))
    g.setAttribute('yta', new Float32BufferAttribute(this.y, 4))
    if (this.lyser) g.setAttribute('glod', new Float32BufferAttribute(this.g, 1))
    if (this.s.length) g.setAttribute('sken', new Float32BufferAttribute(this.s, 4))
    g.setIndex(this.i)
    g.computeBoundingSphere()
    return g
  }
}

/** Träffar strålen p→mot någon låda på vägen? */
export function skymd(p: Vector3, mot: Vector3, block: Box3[]): boolean {
  const dx = mot.x - p.x, dy = mot.y - p.y, dz = mot.z - p.z
  for (const b of block) {
    let t0 = 0, t1 = 1
    for (const [o, d, lo, hi] of [[p.x, dx, b.min.x, b.max.x], [p.y, dy, b.min.y, b.max.y], [p.z, dz, b.min.z, b.max.z]] as const) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { t0 = 2; break } continue }
      const a = (lo - o) / d, c = (hi - o) / d
      t0 = Math.max(t0, Math.min(a, c))
      t1 = Math.min(t1, Math.max(a, c))
      if (t0 > t1) break
    }
    if (t0 <= t1) return true
  }
  return false
}
