/**
 * Byggstenar för människans nät: ytor som funktioner av (vinkel, längd), hopsmälta mjukt med sina grannar, med vikter till benen.
 * En yta ligger i vilohållningen: stående, armarna 35 grader ut från kroppen, +z framåt, vänster = +x.
 */
import { BufferAttribute, BufferGeometry, IntType, Sphere, Vector3 } from 'three/webgpu'

export type P3 = readonly [number, number, number]
export type Farg = readonly [number, number, number]
export const { abs, atan2, cos, exp, floor, hypot, max, min, PI, pow, sign, sin, sqrt } = Math
export const TAU = PI * 2
export const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const mjuk = (a: number, b: number, v: number) => { const t = klamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const lin = (a: number, b: number, t: number) => a + (b - a) * t

/** Vad ytan är för slag. Shadern läser numret, se yta.ts. */
export const TYP = { slat: 0, hud: 1, nylon: 2, vav: 3, stickat: 4, lader: 5, reflex: 6, metall: 7, sno: 8, pals: 9, varsel: 10 } as const

export interface Stil { farg: Farg; ra: number; typ: number; metall?: number; /** 0..1, hur skrynkligt tyget är */ veck?: number; /** Vilket plagg det är, för den som färgar om nätet efteråt (firare/garderob.ts). */ fack?: number }

/** Kurva genom punkter [x, y, x, y ...] med mjuka övergångar (monoton hermite, så att den inte skjuter över). */
export function kurva(...k: number[]) {
  const n = k.length / 2, m = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const l = i > 0 ? (k[i * 2 + 1] - k[i * 2 - 1]) / (k[i * 2] - k[i * 2 - 2]) : 0, h = i < n - 1 ? (k[i * 2 + 3] - k[i * 2 + 1]) / (k[i * 2 + 2] - k[i * 2]) : 0
    m[i] = i === 0 ? h : i === n - 1 ? l : l * h <= 0 ? 0 : (2 * l * h) / (l + h)
  }
  return (x: number) => {
    if (x <= k[0]) return k[1]
    if (x >= k[n * 2 - 2]) return k[n * 2 - 1]
    let i = 0
    while (x > k[i * 2 + 2]) i++
    const d = k[i * 2 + 2] - k[i * 2], t = (x - k[i * 2]) / d, u = 1 - t
    return k[i * 2 + 1] * (1 + 2 * t) * u * u + k[i * 2 + 3] * t * t * (3 - 2 * t) + d * (m[i] * t * u * u - m[i + 1] * t * t * u)
  }
}

/** Billigt, mjukt brus i en led med heltalsfrö, -1..1. */
export function brus(x: number, fro = 0) {
  const i = floor(x), f = x - i, u = f * f * (3 - 2 * f), h = (n: number) => { const s = sin((n + fro * 57.3) * 127.1) * 43758.5453; return (s - floor(s)) * 2 - 1 }
  return lin(h(i), h(i + 1), u)
}
export const brus2 = (x: number, y: number, fro = 0) => { const i = floor(y), f = y - i, u = f * f * (3 - 2 * f); return lin(brus(x, fro + i * 3.7), brus(x, fro + (i + 1) * 3.7), u) }

/** Brus runt om en rörform: går ihop med sig självt efter ett varv. k = ungefär antal veck, x flyttar det längs med. */
export const varvbrus = (a: number, k: number, x: number, y: number, fro = 0) => brus2(k * 0.62 * sin(a + fro) + x, y + k * 0.35 * cos(a + fro * 1.7), fro)

/** Superellips: avståndet från mitten i riktningen (s, c) med halvmåtten b och d. */
export const oval = (s: number, c: number, b: number, d: number, n = 2.3) => pow(pow(abs(s) / b, n) + pow(abs(c) / d, n), -1 / n)

/**
 * Ett rör runt en rak axel: radien beror på vinkeln (0 = mot e1, växer mot e2) och hur långt längs axeln man är, i meter.
 * `falt` = ungefärligt avstånd till ytan, negativt inuti. Används för att smälta ihop delar och för att mörka vecken mellan dem.
 */
export class Ror {
  readonly d: P3
  readonly langd: number
  constructor(readonly fran: P3, till: P3, readonly e1: P3, readonly e2: P3, readonly radie: (a: number, v: number) => number, readonly mitt?: (v: number) => readonly [number, number]) {
    const x = till[0] - fran[0], y = till[1] - fran[1], z = till[2] - fran[2]
    this.langd = hypot(x, y, z)
    this.d = [x / this.langd, y / this.langd, z / this.langd]
  }
  yta(a: number, v: number, ut: Vector3, extra = 0) {
    const r = this.radie(a, v) + extra, c = cos(a) * r + (this.mitt?.(v)[0] ?? 0), s = sin(a) * r + (this.mitt?.(v)[1] ?? 0), { fran: f, d, e1, e2 } = this
    return ut.set(f[0] + d[0] * v + e1[0] * c + e2[0] * s, f[1] + d[1] * v + e1[1] * c + e2[1] * s, f[2] + d[2] * v + e1[2] * c + e2[2] * s)
  }
  falt(x: number, y: number, z: number) {
    const { fran: f, d, e1, e2 } = this, px = x - f[0], py = y - f[1], pz = z - f[2], v = px * d[0] + py * d[1] + pz * d[2], w = klamp(v, 0, this.langd), m = this.mitt?.(w)
    const c = px * e1[0] + py * e1[1] + pz * e1[2] - (m?.[0] ?? 0), s = px * e2[0] + py * e2[1] + pz * e2[2] - (m?.[1] ?? 0), r = hypot(c, s), k = r - this.radie(atan2(s, c), w), o = abs(v - w)
    return o > 0 ? (k > 0 ? hypot(k, o) : max(k, o)) : k
  }
}

/** Skriver vikterna för punkten p: fyra ben och fyra vikter. */
export type Vikt = (p: Vector3, ben: number[], vikt: number[]) => void
export const fast = (...bv: number[]): Vikt => (_, b, w) => { for (let i = 0; i < 4; i++) { b[i] = bv[i * 2] ?? 0; w[i] = bv[i * 2 + 1] ?? 0 } }

export interface Rut {
  /** Ytan: a går 0..1 runt om (motsols sett från slutet av v), v 0..1 längs med. */
  yta(a: number, v: number, ut: Vector3): void
  a: number
  v: number | number[]
  stil: Stil | ((p: Vector3, a: number, v: number) => Stil)
  vikt: Vikt
  /** Ytans mått i meter runt om och längs med, för mönster i shadern. */
  matt: [number, number]
  /** Öppen = kanterna i a hör inte ihop (en lapp). */
  oppen?: boolean
  /** Andra delar: mörkar veck där de ligger tätt. */
  grannar?: readonly Ror[]
  vand?: boolean
  /** Fast mörkning, 0..1. */
  ao?: number | ((a: number, v: number) => number)
}

const _p = new Vector3(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _d = new Vector3(), _n = new Vector3()
export class Bygge {
  p: number[] = []; n: number[] = []; f: number[] = []; d: number[] = []; y: number[] = []; b: number[] = []; w: number[] = []; i: number[] = []
  /** Plagget per hörn (Stil.fack), och var i indexlistan varje del börjar: den som klär flera personer i samma nät väljer bland delarna. */
  k: number[] = []; readonly delar: { namn: string; fran: number }[] = [{ namn: 'kropp', fran: 0 }]
  del(namn: string) { this.delar.push({ namn, fran: this.i.length }) }

  rut(r: Rut) {
    const vs = typeof r.v === 'number' ? Array.from({ length: r.v + 1 }, (_, k) => k / (r.v as number)) : r.v, start = this.p.length / 3, kol = r.a + 1, e = 0.4 / r.a, ben = [0, 0, 0, 0], vikt = [0, 0, 0, 0]
    for (let j = 0; j < vs.length; j++) for (let k = 0; k <= r.a; k++) {
      const a = k / r.a, v = vs[j], ev = 0.35 * min(vs[min(j + 1, vs.length - 1)] - vs[max(0, min(j, vs.length - 2))] || 1, 0.1)
      r.yta(a, v, _p)
      const a0 = r.oppen ? max(0, a - e) : a - e, a1 = r.oppen ? min(1, a + e) : a + e
      r.yta(a1, v, _a); r.yta(a0, v, _b); r.yta(a, min(1, v + ev), _c); r.yta(a, max(0, v - ev), _d)
      _n.crossVectors(_a.sub(_b), _c.sub(_d))
      if (_n.lengthSq() < 1e-16) { // en pol: ta normalen strax intill
        const w = v < 0.5 ? v + ev * 0.5 : v - ev * 0.5
        r.yta(a1, w, _a); r.yta(a0, w, _b); r.yta(a, min(1, w + ev * 0.4), _c); r.yta(a, max(0, w - ev * 0.4), _d)
        _n.crossVectors(_a.sub(_b), _c.sub(_d))
      }
      _n.normalize()
      if (r.vand) _n.negate()
      const s = typeof r.stil === 'function' ? r.stil(_p, a, v) : r.stil
      let ao = typeof r.ao === 'function' ? r.ao(a, v) : r.ao ?? 1
      if (r.grannar) for (const g of r.grannar) ao = min(ao, 0.38 + 0.62 * mjuk(-0.02, 0.07, g.falt(_p.x + _n.x * 0.055, _p.y + _n.y * 0.055, _p.z + _n.z * 0.055)))
      r.vikt(_p, ben, vikt)
      const sum = vikt[0] + vikt[1] + vikt[2] + vikt[3] || 1
      this.p.push(_p.x, _p.y, _p.z); this.n.push(_n.x, _n.y, _n.z)
      this.f.push(sqrt(s.farg[0]), sqrt(s.farg[1]), sqrt(s.farg[2]), s.ra)
      this.d.push(s.metall ?? 0, ao, s.typ / 255, s.veck ?? 0.4)
      this.y.push(a * r.matt[0], v * r.matt[1]); this.k.push(s.fack ?? 0)
      this.b.push(...ben); this.w.push(vikt[0] / sum, vikt[1] / sum, vikt[2] / sum, vikt[3] / sum)
    }
    for (let j = 0; j < vs.length - 1; j++) for (let k = 0; k < r.a; k++) {
      const q = start + j * kol + k, w = r.vand
      const [a, b, c, d] = [q, q + 1, q + kol, q + kol + 1]
      for (const [x, y, z] of w ? [[a, c, b], [b, c, d]] : [[a, b, c], [b, d, c]]) if (!this.lika(x, y) && !this.lika(y, z) && !this.lika(x, z)) this.i.push(x, y, z)
    }
  }
  private lika(a: number, b: number) { const p = this.p; return abs(p[a * 3] - p[b * 3]) + abs(p[a * 3 + 1] - p[b * 3 + 1]) + abs(p[a * 3 + 2] - p[b * 3 + 2]) < 1e-6 }

  /** Ett rör längs en kurva (skaft, handtag, snodd). */
  snore(m: (v: number) => P3, radie: (v: number) => number, a: number, v: number, stil: Stil | ((p: Vector3, a: number, v: number) => Stil), vikt: Vikt, val: { platt?: number; upp?: P3; ao?: number | ((a: number, v: number) => number); langd?: number; lock?: boolean; form?: (a: number, v: number) => number } = {}) {
    const u = new Vector3(...(val.upp ?? [0, 1, 0])), t = new Vector3(), x = new Vector3(), y = new Vector3(), q = val.platt ?? 1
    const yta = (aa: number, vv: number, ut: Vector3) => {
      const s = val.lock ? klamp((vv - 0.08) / 0.84) : vv, e = 0.01, p = m(s), f = m(max(0, s - e)), g = m(min(1, s + e)), r = radie(s) * (val.lock ? sqrt(klamp(1 - pow(1 - min(vv, 1 - vv) / 0.08, 2), 0, 1) * +(min(vv, 1 - vv) < 0.08) + +(min(vv, 1 - vv) >= 0.08)) : 1)
      t.set(g[0] - f[0], g[1] - f[1], g[2] - f[2]).normalize()
      x.crossVectors(u, t).normalize(); y.crossVectors(t, x)
      const fo = val.form?.(aa * TAU, vv) ?? 1, c = cos(aa * TAU) * r * fo, k = sin(aa * TAU) * r * q * fo, o = val.lock ? radie(s) * 0.35 * (vv < 0.08 ? -(1 - vv / 0.08) : vv > 0.92 ? (vv - 0.92) / 0.08 : 0) : 0
      ut.set(p[0] + x.x * c + y.x * k + t.x * o, p[1] + x.y * c + y.y * k + t.y * o, p[2] + x.z * c + y.z * k + t.z * o)
    }
    this.rut({ yta, a, v, stil, vikt, matt: [TAU * radie(0.5), val.langd ?? 0.3], ao: val.ao })
  }

  geometri() {
    const g = new BufferGeometry(), u8 = (l: number[]) => Uint8Array.from(l, (v) => klamp(v) * 255 + 0.5)
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3))
    g.setAttribute('farg', new BufferAttribute(u8(this.f), 4, true))
    g.setAttribute('data', new BufferAttribute(u8(this.d), 4, true))
    g.setAttribute('ytmatt', new BufferAttribute(new Float32Array(this.y), 2))
    const si = new BufferAttribute(new Uint8Array(this.b), 4)
    si.gpuType = IntType // heltal hela vägen in i shadern
    g.setAttribute('skinIndex', si)
    g.setAttribute('skinWeight', new BufferAttribute(u8(this.w), 4, true))
    g.setIndex(new BufferAttribute(new Uint16Array(this.i), 1))
    g.boundingSphere = new Sphere(new Vector3(0, 1, 0), 1.6)
    return g
  }
}
