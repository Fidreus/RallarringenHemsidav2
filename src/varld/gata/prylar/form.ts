/** Nätbyggare för gatans prylar: lådor, rör, svarvat, stenar och snö, direkt i världens koordinater och i växande talfält så att bygget går fort. */
import { BufferAttribute, BufferGeometry } from 'three/webgpu'
import { hojd, type Hex, type P2 } from '../data'

export type V3 = [number, number, number]
/** 0 lack och plast, 1 målat trä, 2 grånat trä, 3 galvat stål, 4 keramik, 5 betong, 6 tyg, 7 lampglas, 8 skylt med text, 9 grönt (växter i krukor), 10 och 11 hel panel av målat och grånat trä där brädorna ritas i skuggningen (uv i sidled räknas i brädor). */
export interface Yta { farg: V3; ra: number; metall?: number; slag: number }
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const kryss = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
/** Hexfärg till linjär färg, ljusare eller mörkare med k. */
export const hex = (h: Hex, k = 1): V3 => [1, 3, 5].map((i) => Math.min(1, lin(parseInt(h.slice(i, i + 2), 16) / 255) * k)) as V3
export const ljushet = (f: V3) => f[0] * 0.3 + f[1] * 0.6 + f[2] * 0.1

/** En ram i världen: origo och tre axlar (X åt höger, Y upp, Z framåt). */
export interface Ram { o: V3; X: V3; Y: V3; Z: V3 }
/** Står på marken med framsidan åt n. */
export const ram = (x: number, z: number, n: P2, y = hojd(x, z)): Ram => { const l = Math.hypot(...n) || 1, a = n[0] / l, b = n[1] / l; return { o: [x, y, z], X: [b, 0, -a], Y: [0, 1, 0], Z: [a, 0, b] } }
export const i = (r: Ram, x: number, y: number, z: number): V3 => [0, 1, 2].map((k) => r.o[k] + r.X[k] * x + r.Y[k] * y + r.Z[k] * z) as V3
/** Flyttad och lutad ram: vx vrider runt X (positivt = framåt nedåt), vy runt Y. */
export function inre(r: Ram, x: number, y: number, z: number, vx = 0, vy = 0, vz = 0): Ram {
  let { X, Y, Z } = r
  const vrid = (a: V3, b: V3, v: number): [V3, V3] => { const c = Math.cos(v), s = Math.sin(v); return [[0, 1, 2].map((k) => a[k] * c + b[k] * s) as V3, [0, 1, 2].map((k) => b[k] * c - a[k] * s) as V3] }
  const o = i(r, x, y, z)
  if (vy) [Z, X] = vrid(Z, X, vy)
  if (vx) [Y, Z] = vrid(Y, Z, vx)
  if (vz) [X, Y] = vrid(X, Y, vz)
  return { o, X, Y, Z }
}

class Falt<A extends Float32Array | Uint8Array | Uint32Array> {
  n = 0
  constructor(public a: A) {}
  plats(antal: number) { if (this.n + antal > this.a.length) { const b = new (this.a.constructor as new (n: number) => A)(Math.max(this.a.length * 2, this.n + antal)); b.set(this.a as never); this.a = b } const n = this.n; this.n += antal; return n }
  klar() { return this.a.slice(0, this.n) as A }
}
const u8 = (v: number) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255))

/** Lådans sex sidor: vilken axel som pekar ut, tecken, och de två i planet (så att trianglarna vänds rätt). */
const SIDOR = [[0, 1, 1, 2], [0, -1, 2, 1], [1, 1, 2, 0], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 1, 0]] as const
/** Sidor som kan hoppas över: summan av de här. */
export const HOPPA = { hoger: 1, vanster: 2, upp: 4, ner: 8, fram: 16, bak: 32 }

export class Nat {
  p = new Falt(new Float32Array(3 << 14)); n = new Falt(new Float32Array(3 << 14)); uv = new Falt(new Float32Array(2 << 14)); f = new Falt(new Uint8Array(4 << 14)); d = new Falt(new Uint8Array(4 << 14)); i = new Falt(new Uint32Array(3 << 15))
  /** Markens höjd där det som byggs just nu står, och dess slumptal. */
  mark = 0; ton = 0.5
  /** Större än 0: förenklad form för långt håll. Delar som är tunnare än så här många meter hoppas över, rör och svarvat får få sidor. */
  grov = 0

  horn(p: V3, n: V3, u: number, v: number, y: Yta, skugga = 1) {
    const k = this.p.plats(3), a = this.p.a, m = this.n.plats(3), b = this.n.a, q = this.uv.plats(2), g = this.f.plats(4), h = this.d.plats(4), F = this.f.a, D = this.d.a
    a[k] = p[0]; a[k + 1] = p[1]; a[k + 2] = p[2]; b[m] = n[0]; b[m + 1] = n[1]; b[m + 2] = n[2]; this.uv.a[q] = u; this.uv.a[q + 1] = v
    F[g] = u8(Math.sqrt(y.farg[0] * skugga)); F[g + 1] = u8(Math.sqrt(y.farg[1] * skugga)); F[g + 2] = u8(Math.sqrt(y.farg[2] * skugga)); F[g + 3] = u8((p[1] - this.mark) / 2.55)
    D[h] = u8(y.ra); D[h + 1] = u8(y.metall ?? 0); D[h + 2] = y.slag * 16; D[h + 3] = u8(this.ton)
    return k / 3
  }
  tri(a: number, b: number, c: number) { const k = this.i.plats(3); this.i.a[k] = a; this.i.a[k + 1] = b; this.i.a[k + 2] = c }
  ruta(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d) }

  /**
   * Låda med mitten i (x, y, z) i ramen. Fibrerna och uv löper längs den längsta kanten. fas = avfasning i meter: hörnen delas då av sidorna
   * och ljuset rundar kanten. smal = så mycket smalare lådan är upptill.
   */
  lada(r: Ram, x: number, y: number, z: number, b: number, h: number, d: number, yta: Yta, fas = 0, hoppa = 0, smal = 1) {
    if (this.grov) { if (b + h + d - Math.min(b, h, d) - Math.max(b, h, d) < this.grov) return; fas = 0 }
    const m = i(r, x, y, z), A = [r.X, r.Y, r.Z], halv = [b / 2, h / 2, d / 2], langs = h >= b && h >= d ? 1 : b >= d ? 0 : 2, idn: number[][] = []
    const punkt = (q: number[]): V3 => { const s = smal === 1 ? 1 : 1 + (smal - 1) * (q[1] / halv[1] + 1) / 2; return [0, 1, 2].map((k) => m[k] + A[0][k] * q[0] * s + A[1][k] * q[1] + A[2][k] * q[2] * s) as V3 }
    const f = Math.min(fas, halv[0] * 0.45, halv[1] * 0.45, halv[2] * 0.45)
    for (let s = 0; s < 6; s++) {
      const [ut, t, u, v] = SIDOR[s], id: number[] = []
      if (f || !(hoppa & (1 << s))) for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const q = [0, 0, 0]
        q[ut] = t * halv[ut]; q[u] = a * (halv[u] - f); q[v] = c * (halv[v] - f)
        const ax = A[ut], tvars = ut === langs ? u : u === langs ? v : u, lang = ut === langs ? v : langs
        id.push(this.horn(punkt(q), [ax[0] * t, ax[1] * t, ax[2] * t], q[tvars] + this.ton * 7, q[lang] + this.ton * 13, yta))
      }
      idn.push(id)
      if (!(hoppa & (1 << s))) this.ruta(id[0], id[1], id[2], id[3])
    }
    if (!f) return
    // Kanterna: för varje par av grannsidor de två hörn som ligger intill varandra
    const hitta = (s: number, tecken: number[]) => { const [, , u, v] = SIDOR[s]; return idn[s][tecken[u] < 0 ? (tecken[v] < 0 ? 0 : 3) : tecken[v] < 0 ? 1 : 2] }
    for (let k = 0; k < 3; k++) {
      const u = (k + 1) % 3, v = (k + 2) % 3
      for (const a of [-1, 1]) for (const c of [-1, 1]) {
        const su = u * 2 + (a > 0 ? 0 : 1), sv = v * 2 + (c > 0 ? 0 : 1)
        if (hoppa & (1 << su) || hoppa & (1 << sv)) continue
        const t0 = [0, 0, 0], t1 = [0, 0, 0]
        t0[k] = -1; t1[k] = 1; t0[u] = t1[u] = a; t0[v] = t1[v] = c
        const q = [hitta(su, t0), hitta(su, t1), hitta(sv, t1), hitta(sv, t0)]
        if (a * c > 0) this.ruta(q[0], q[3], q[2], q[1]); else this.ruta(q[0], q[1], q[2], q[3])
      }
    }
    for (let k = 0; k < 8; k++) {
      const t = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1], s = [0, 1, 2].map((a) => a * 2 + (t[a] > 0 ? 0 : 1))
      if (s.some((q) => hoppa & (1 << q))) continue
      const q = s.map((e) => hitta(e, t))
      if (t[0] * t[1] * t[2] > 0) this.tri(q[0], q[1], q[2]); else this.tri(q[0], q[2], q[1])
    }
  }

  /** Rör genom punkter med valfri radie i varje, med eller utan lock. */
  ror(P: V3[], r: number | number[], yta: Yta, sidor = 8, lock = false) {
    if (this.grov) { const storst = 2 * (typeof r === 'number' ? r : Math.max(...r)); if (storst < this.grov) return; sidor = Math.min(sidor, storst < 0.15 ? 4 : 6); if (P.length > 4 && typeof r === 'number') P = P.filter((_, k) => k % 2 === 0 || k === P.length - 1) }
    let X: V3 = [0, 0, 0]
    const ringar: number[][] = [], R = (k: number) => (typeof r === 'number' ? r : r[k])
    let langd = 0
    P.forEach((p, k) => {
      const t = norm(add(P[Math.min(k + 1, P.length - 1)], P[Math.max(k - 1, 0)], -1))
      if (!k) X = norm(kryss(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
      else langd += Math.hypot(...add(p, P[k - 1], -1))
      const Z = norm(kryss(X, t))
      X = norm(kryss(t, Z))
      const ring: number[] = []
      for (let s = 0; s <= sidor; s++) { const v = (s / sidor) * Math.PI * 2, c = Math.cos(v), e = Math.sin(v), n: V3 = [X[0] * c + Z[0] * e, X[1] * c + Z[1] * e, X[2] * c + Z[2] * e]; ring.push(this.horn(add(p, n, R(k)), n, (s / sidor) * R(k) * 6.28, langd, yta)) }
      ringar.push(ring)
      if (k) for (let s = 0; s < sidor; s++) this.ruta(ringar[k - 1][s], ringar[k][s], ringar[k][s + 1], ringar[k - 1][s + 1])
      if (lock && (k === 0 || k === P.length - 1)) {
        const n = k ? t : ([-t[0], -t[1], -t[2]] as V3), c = this.horn(p, n, 0, langd, yta), kant = ring.map((q) => this.horn(this.lagd(q), n, 0, langd, yta))
        for (let s = 0; s < sidor; s++) if (k) this.tri(c, kant[s + 1], kant[s]); else this.tri(c, kant[s], kant[s + 1])
      }
    })
  }
  private lagd(k: number): V3 { return [this.p.a[k * 3], this.p.a[k * 3 + 1], this.p.a[k * 3 + 2]] }

  /** Svarvad form runt ramens Y: [radie, höjd] nerifrån och upp. Skarpa kanter där vinkeln är stor. kant = fyrkantig i stället för rund. */
  svarv(r: Ram, P: P2[], yta: Yta, sidor = 12, kant = false) {
    if (this.grov) { const R = Math.max(...P.map((q) => q[0])); if (2 * R < this.grov) return; sidor = Math.min(sidor, R < 0.15 ? 6 : 10); P = P.filter((q, k) => !k || k === P.length - 1 || Math.hypot(q[0] - P[k - 1][0], q[1] - P[k - 1][1]) > this.grov * 0.6) }
    const nn = kant ? 4 : sidor, vrid = kant ? Math.PI / 4 : 0, k0 = kant ? Math.SQRT2 : 1
    for (let k = 1; k < P.length; k++) {
      const [r0, y0] = P[k - 1], [r1, y1] = P[k], l = Math.hypot(r1 - r0, y1 - y0) || 1
      // Normalen är medelvärdet med grannbiten om vinkeln är liten
      const nb = (a: number): P2 => { const q = P[a], w = P[a + 1]; if (!q || !w) return [0, 0]; const e = Math.hypot(w[0] - q[0], w[1] - q[1]) || 1; return [(w[1] - q[1]) / e, -(w[0] - q[0]) / e] }
      const eg: P2 = [(y1 - y0) / l, -(r1 - r0) / l], bl = (o: P2): P2 => { if (eg[0] * o[0] + eg[1] * o[1] < 0.6) return eg; const e = Math.hypot(eg[0] + o[0], eg[1] + o[1]); return [(eg[0] + o[0]) / e, (eg[1] + o[1]) / e] }
      const n0 = bl(nb(k - 2)), n1 = bl(nb(k)), rad: number[][] = []
      for (let s = 0; s < nn; s++) {
        const id: number[] = []
        for (const q of [0, 1]) {
          const v = ((s + q) / nn) * Math.PI * 2 + vrid, c = Math.cos(v), e = Math.sin(v), vm = ((s + 0.5) / nn) * Math.PI * 2 + vrid
          for (const [R, y, n] of [[r0, y0, n0], [r1, y1, n1]] as [number, number, P2][]) {
            const nc = kant ? Math.cos(vm) : c, ne = kant ? Math.sin(vm) : e
            id.push(this.horn(i(r, c * R * k0, y, e * R * k0), norm([0, 1, 2].map((a) => (r.X[a] * nc + r.Z[a] * ne) * n[0] + r.Y[a] * n[1]) as V3), v * Math.max(R, 0.02), y, yta))
          }
        }
        rad.push(id)
      }
      for (const [a, b, c, d] of rad) this.ruta(a, b, d, c)
    }
  }

  /** Skylttext: en platt ruta i ramens plan med ena hörnet i textkartan. ljus = vita bokstäver, annars svarta. */
  text(r: Ram, x: number, y: number, z: number, b: number, h: number, uv: [number, number, number, number], yta: Yta, ljus: boolean) {
    if (h < this.grov * 3) return
    const [u0, v0, u1, v1] = uv, q: Yta = { ...yta, slag: 8, metall: +ljus }
    this.ruta(...([[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]].map(([a, c, u, v]) => this.horn(i(r, x + (a * b) / 2, y + (c * h) / 2, z), r.Z, u, v, q)) as [number, number, number, number]))
  }

  /** Klumpig sten av en form med enhetsradie. */
  form(g: BufferGeometry, flytta: (p: V3) => V3, vand: (n: V3) => V3, yta: Yta) {
    const p = g.attributes.position, n = g.attributes.normal, bas = this.p.n / 3
    for (let k = 0; k < p.count; k++) this.horn(flytta([p.getX(k), p.getY(k), p.getZ(k)]), vand([n.getX(k), n.getY(k), n.getZ(k)]), 0, 0, yta)
    const I = g.index!
    for (let k = 0; k < I.count; k += 3) this.tri(bas + I.getX(k), bas + I.getX(k + 1), bas + I.getX(k + 2))
  }

  get tomt() { return !this.i.n }
  geometri() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(this.p.klar(), 3)); g.setAttribute('normal', new BufferAttribute(this.n.klar(), 3)); g.setAttribute('uv', new BufferAttribute(this.uv.klar(), 2))
    g.setAttribute('farg', new BufferAttribute(this.f.klar(), 4, true)); g.setAttribute('data', new BufferAttribute(this.d.klar(), 4, true))
    g.setIndex(new BufferAttribute(this.i.klar(), 1))
    g.computeBoundingSphere()
    return g
  }
}

/** Snö ovanpå prylar: rundade limpor och mössor. `bas` är höjden de sjunker ner till när snön smälter. */
export class Snonat {
  /** Enklare former och längre bitar i kvaliteten lag. */
  constructor(public enkel = false) {}
  /** Större än 0: förenklad för långt håll, som i Nat. */
  grov = 0
  p = new Falt(new Float32Array(3 << 12)); n = new Falt(new Float32Array(3 << 12)); b = new Falt(new Float32Array(1 << 12)); i = new Falt(new Uint32Array(3 << 13))
  horn(p: V3, n: V3, bas: number) { const k = this.p.plats(3), m = this.n.plats(3); this.p.a.set(p, k); this.n.a.set(n, m); this.b.a[this.b.plats(1)] = bas; return k / 3 }
  tri(a: number, b: number, c: number) { const k = this.i.plats(3); this.i.a[k] = a; this.i.a[k + 1] = b; this.i.a[k + 2] = c }
  ruta(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d) }
  /** Limpa längs en linje av punkter på ytan. b = bredd, h = höjd, som får variera längs linjen. */
  strang(P: V3[], b: number, h: (k: number) => number) {
    if (this.grov) { if (b < this.grov) return; const n = Math.max(1, Math.round((P.length - 1) / 2)), Q = P, H = h; P = Array.from({ length: n + 1 }, (_, k) => Q[Math.round((k * (Q.length - 1)) / n)]); h = (k) => H(Math.round((k * (Q.length - 1)) / n)) }
    const TVAR: [number, number, number, number][] = this.grov && b < 0.2 ? [[-0.54, 0, -0.8, 0.6], [0, 0.9, 0, 1], [0.54, 0, 0.8, 0.6]] : this.enkel || this.grov ? [[-0.54, 0, -1, 0.2], [-0.32, 0.88, -0.45, 0.88], [0.32, 0.88, 0.45, 0.88], [0.54, 0, 1, 0.2]] : [[-0.5, 0, -1, 0.1], [-0.56, 0.4, -0.85, 0.5], [-0.27, 0.92, -0.35, 0.94], [0.27, 0.92, 0.35, 0.94], [0.56, 0.4, 0.85, 0.5], [0.5, 0, 1, 0.1]], sist = TVAR.length - 1
    let fore: number[] | null = null
    const slut = P.length - 1
    P.forEach((p, k) => {
      const a = P[Math.max(0, k - 1)], c = P[Math.min(slut, k + 1)], l = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1, tx = (c[0] - a[0]) / l, tz = (c[2] - a[2]) / l, e = k === 0 || k === slut ? 0.45 : 1, H = h(k) * e
      const rad = TVAR.map(([x, y, nx, ny]) => this.horn([p[0] - tz * x * b * (0.6 + 0.4 * e), p[1] + y * H, p[2] + tx * x * b * (0.6 + 0.4 * e)], norm([-tz * nx + (e < 1 ? tx * (k ? 1 : -1) : 0), ny, tx * nx + (e < 1 ? tz * (k ? 1 : -1) : 0)]), p[1] - 0.012))
      if (fore) for (let s = 0; s < sist; s++) this.ruta(fore[s], fore[s + 1], rad[s + 1], rad[s])
      if (k === 0 || k === slut) for (let s = 1; s < sist; s++) if (k) this.tri(rad[0], rad[s], rad[s + 1]); else this.tri(rad[0], rad[s + 1], rad[s])
      fore = rad
    })
  }
  /** Mössa på en yta i ramens XZ-plan: b × d, rundad. n = hörn i varvet (8 för stolpar, 12 för lådor). */
  mossa(r: Ram, x: number, y: number, z: number, b: number, d: number, h: number, n = 12, rund = 0.35) {
    if (this.grov && Math.min(b, d) < this.grov) return
    if (this.enkel || this.grov) n = n <= 8 || (this.grov && b * d < 0.6) ? 6 : 10
    const ringar: [number, number, number][] = (this.enkel && n === 6) || this.grov ? [[1.03, 0, 0.2], [0.72, 0.86, 0.85]] : [[1, 0, 0.1], [1.05, 0.38, 0.35], [0.82, 0.8, 0.8], [0.42, 0.98, 0.97]]
    let fore: number[] | null = null
    const bas = i(r, x, y, z)[1]
    for (const [s, hy, ny] of ringar) {
      const rad: number[] = []
      for (let k = 0; k < n; k++) {
        const v = ((k + 0.5) / n) * Math.PI * 2, c = Math.cos(v), e = Math.sin(v), q = (t: number) => Math.sign(t) * Math.abs(t) ** (rund + 0.0001), nn = Math.sqrt(Math.max(0, 1 - ny * ny))
        const p = i(r, x + q(c) * (b / 2) * s, y + hy * h, z + q(e) * (d / 2) * s)
        rad.push(this.horn(p, norm([0, 1, 2].map((a) => (r.X[a] * c + r.Z[a] * e) * nn + r.Y[a] * ny) as V3), i(r, x, y, z + q(e) * (d / 2) * s)[1] - 0.012))
      }
      if (fore) for (let k = 0; k < n; k++) this.ruta(fore[k], rad[k], rad[(k + 1) % n], fore[(k + 1) % n])
      fore = rad
    }
    const t = this.horn(i(r, x, y + h, z), r.Y, bas - 0.012)
    for (let k = 0; k < n; k++) this.tri(fore![k], t, fore![(k + 1) % n])
  }
  get tomt() { return !this.i.n }
  geometri() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(this.p.klar(), 3)); g.setAttribute('normal', new BufferAttribute(this.n.klar(), 3)); g.setAttribute('bas', new BufferAttribute(this.b.klar(), 1)); g.setIndex(new BufferAttribute(this.i.klar(), 1))
    g.computeBoundingSphere()
    return g
  }
}
