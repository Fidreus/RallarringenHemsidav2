import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, Matrix4, Sphere, Vector2, Vector3 } from 'three/webgpu'

export const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z)
export const klamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const blanda = (a: number, b: number, t: number) => a + (b - a) * t
export const mjuk = (a: number, b: number, x: number) => { const t = klamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

/** Yta: sRGB-färg, grovhet och metall. */
export interface Yta { farg: number; grov?: number; metall?: number; /** slumpad ljushet ± */ ton?: number; /** egen glöd på natten, gånger färgen */ glod?: number }

/** Icosaederns normaler rakt ut från mitten, så att den ser rund ut. */
const slat = (g: BufferGeometry) => { const p = g.attributes.position, n = g.attributes.normal, v = new Vector3(); for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p as never, k).normalize(); n.setXYZ(k, v.x, v.y, v.z) } return g }
const T = new Matrix4()
/** Matris: vrid (Euler, radianer) och flytta. */
export const flytt = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new Matrix4().makeRotationY(ry).multiply(T.makeRotationZ(rz)).multiply(new Matrix4().makeRotationX(rx)).setPosition(x, y, z)

/** Svarvad form kring Y ur [radie, höjd] nerifrån och upp, utan de platta trianglar som annars blir i spetsen. */
export function svarvad(profil: readonly (readonly [number, number])[], sidor: number) {
  const g = new LatheGeometry(profil.map(([r, y]) => new Vector2(Math.max(r, 1e-4), y)), sidor), i = g.index!.array, n = profil.length, ut: number[] = []
  for (let k = 0; k < i.length; k += 3) if (new Set([0, 1, 2].map((q) => { const h = i[k + q], ring = h % n; return profil[ring][0] <= 1e-4 ? -1 - ring : h })).size === 3) ut.push(i[k], i[k + 1], i[k + 2])
  g.setIndex(ut)
  return g
}

/** Samlar många små former till en enda geometri med färg och grovhet per hörn. */
export class Bygge {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private y: number[] = []; private i: number[] = []
  /** Sätts medan saker som står på snön läggs in: då får metall två extra, och materialet låter dem sjunka när snön smälter. */
  paSno = false
  /** Sätts medan en tomtenisse läggs in: då får metall fyra extra, och materialet kan gömma den (uNissar). */
  nisse = false
  /** fin = 0,3..1: andel av sidorna och leden som blir kvar i lägre kvalitet. */
  constructor(private rnd: () => number = Math.random, private fin = 1) {}
  private metall(yta: Yta) { return (yta.metall ?? 0) + (this.paSno ? 2 : 0) + (this.nisse ? 4 : 0) }
  get trianglar() { return this.i.length / 3 }

  lagg(g: BufferGeometry, m: Matrix4 | null, yta: Yta, farg?: (x: number, y: number, z: number, c: Color) => number | void) {
    if (m) g.applyMatrix4(m)
    const bas = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, k = 1 + (this.rnd() - 0.5) * 2 * (yta.ton ?? 0), c = new Color()
    for (let j = 0; j < P.count; j++) {
      this.p.push(P.getX(j), P.getY(j), P.getZ(j)); this.n.push(N.getX(j), N.getY(j), N.getZ(j))
      c.set(yta.farg).multiplyScalar(k); const gl = farg?.(P.getX(j), P.getY(j), P.getZ(j), c)
      this.c.push(c.r, c.g, c.b); this.y.push(yta.grov ?? 0.7, this.metall(yta), gl ?? yta.glod ?? 0)
    }
    if (g.index) for (let j = 0; j < g.index.count; j++) this.i.push(bas + g.index.getX(j))
    else for (let j = 0; j < P.count; j++) this.i.push(bas + j)
    g.dispose()
  }

  /** Rör längs punkter, med radie per punkt (eller konstant). Ändarna sluts med en topp om `lock`. */
  ror(pkt: Vector3[], r: number | ((t: number) => number), sidor: number, yta: Yta, o: { lock?: boolean; platt?: number; upp?: Vector3 } = {}) {
    if (pkt.length > 5 && this.fin < 1) { const alla = pkt, m = Math.max(4, Math.round((alla.length - 1) * this.fin)); pkt = Array.from({ length: m + 1 }, (_, k) => alla[Math.round((k / m) * (alla.length - 1))]) }
    if (sidor > 4) sidor = Math.max(4, Math.round(sidor * this.fin))
    const n = pkt.length; if (n < 2) return
    const bas = this.p.length / 3, k = 1 + (this.rnd() - 0.5) * 2 * (yta.ton ?? 0), c = new Color(yta.farg).multiplyScalar(k), d = new Vector3(), s = new Vector3(), u = new Vector3(), a = new Vector3(), forra = o.upp?.clone() ?? new Vector3(0.13, 1, 0.21).normalize(), pl = o.platt ?? 1
    for (let j = 0; j < n; j++) {
      d.subVectors(pkt[Math.min(n - 1, j + 1)], pkt[Math.max(0, j - 1)]).normalize()
      if (Math.abs(d.dot(forra)) > 0.98) forra.set(d.y, d.z, d.x)
      s.crossVectors(d, forra).normalize(); u.crossVectors(s, d).normalize(); forra.copy(u)
      const R = typeof r === 'number' ? r : r(j / (n - 1))
      for (let q = 0; q < sidor; q++) {
        const v = (q / sidor) * Math.PI * 2 + Math.PI / sidor, x = Math.cos(v), y = Math.sin(v)
        this.p.push(pkt[j].x + (s.x * x + u.x * y * pl) * R, pkt[j].y + (s.y * x + u.y * y * pl) * R, pkt[j].z + (s.z * x + u.z * y * pl) * R)
        a.copy(s).multiplyScalar(x * pl).addScaledVector(u, y).normalize()
        this.n.push(a.x, a.y, a.z); this.c.push(c.r, c.g, c.b); this.y.push(yta.grov ?? 0.7, this.metall(yta), yta.glod ?? 0)
        if (j < n - 1) { const A = bas + j * sidor + q, B = bas + j * sidor + ((q + 1) % sidor); this.i.push(A, A + sidor, B, B, A + sidor, B + sidor) }
      }
    }
    if (o.lock) for (const [j, tecken] of [[0, -1], [n - 1, 1]] as const) {
      d.subVectors(pkt[j], pkt[j === 0 ? 1 : j - 1]).normalize()
      const m = this.p.length / 3
      this.p.push(pkt[j].x, pkt[j].y, pkt[j].z); this.n.push(d.x, d.y, d.z); this.c.push(c.r, c.g, c.b); this.y.push(yta.grov ?? 0.7, this.metall(yta), yta.glod ?? 0)
      const r0 = m + 1
      for (let q = 0; q < sidor; q++) {
        const f = bas + j * sidor + q
        this.p.push(this.p[f * 3], this.p[f * 3 + 1], this.p[f * 3 + 2]); this.n.push(d.x, d.y, d.z); this.c.push(c.r, c.g, c.b); this.y.push(yta.grov ?? 0.7, this.metall(yta), yta.glod ?? 0)
        const g = r0 + ((q + 1) % sidor)
        if (tecken > 0) this.i.push(m, g, r0 + q); else this.i.push(m, r0 + q, g)
      }
    }
  }

  lada(b: number, h: number, d: number, m: Matrix4, yta: Yta) { this.lagg(new BoxGeometry(b, h, d), m, yta) }
  klot(p: Vector3, r: number, yta: Yta, detalj = 1, skala: [number, number, number] = [1, 1, 1]) { this.lagg(slat(new IcosahedronGeometry(r, this.fin < 0.7 ? Math.max(0, detalj - 1) : detalj)), new Matrix4().makeScale(...skala).setPosition(p), yta) }
  /** Svarvad form: [radie, höjd] nerifrån och upp, kring Y vid p. */
  svarv(p: Vector3, profil: [number, number][], sidor: number, yta: Yta, m?: Matrix4) {
    this.lagg(svarvad(profil, sidor > 6 ? Math.max(6, Math.round(sidor * this.fin)) : sidor), (m ?? new Matrix4()).clone().premultiply(new Matrix4().makeTranslation(p.x, p.y, p.z)), yta)
  }

  /** ljus = lampljuset mot en punkt och normal, som läggs i hörnen (attributet sken). */
  geometri(ljus: (p: Vector3, n: Vector3) => number = () => 0) {
    const g = new BufferGeometry(), p = this.p, n = this.n, a = new Vector3(), b = new Vector3()
    g.setAttribute('sken', new Float32BufferAttribute(Float32Array.from({ length: p.length / 3 }, (_, k) => ljus(a.fromArray(p, k * 3), b.fromArray(n, k * 3))), 1))
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.c, 3)); g.setAttribute('yta', new Float32BufferAttribute(this.y, 3))
    g.setIndex(this.i); g.computeBoundingSphere()
    return g
  }
}

/** Geometri med instansattribut av vec4, ur en lista med tal per instans. */
export function instanser(bas: BufferGeometry, namn: string[], rader: number[][], sfar: Sphere) {
  const g = new InstancedBufferGeometry()
  g.index = bas.index
  for (const k of Object.keys(bas.attributes)) g.setAttribute(k, bas.attributes[k])
  g.instanceCount = rader.length
  namn.forEach((n, k) => {
    const a = new Float32Array(rader.length * 4)
    rader.forEach((r, j) => { for (let q = 0; q < 4; q++) a[j * 4 + q] = r[k * 4 + q] ?? 0 })
    g.setAttribute(n, new InstancedBufferAttribute(a, 4))
  })
  g.boundingSphere = sfar
  return g
}

/** Sfär runt instansernas lägen (de tre första talen i varje rad). */
export function sfarRunt(rader: number[][], marginal: number) {
  const s = new Sphere().setFromPoints(rader.map((r) => v3(r[0], r[1], r[2])))
  s.radius += marginal
  return s
}

/** Rutnät i (u, v): u 0..1, v -0,5..0,5. */
export function kortnat(nu: number, nv: number) {
  const p: number[] = [], i: number[] = []
  for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) p.push(a / nu, b / nv - 0.5, 0)
  for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) { const q = b * (nu + 1) + a; i.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1) }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(p, 3)); g.setAttribute('normal', new Float32BufferAttribute(p.map((_, k) => (k % 3 === 2 ? 1 : 0)), 3)); g.setIndex(i)
  return g
}
