/** Bygger figurernas nät i koden: rör, klot, lådor och böjda ytor med hörnfärg och ben. Allt ligger i vilohållningen, meter, +z framåt och +x åt vänster. */
import { BufferAttribute, BufferGeometry } from 'three/webgpu'

export type P3 = readonly [number, number, number]
/** Benet som styr hörnet, eller två ben och hur mycket det andra väger. */
export type Ben = number | readonly [a: number, b: number, vikt: number]
/** Färg (linjär), grovhet och slag. Slag 0 = egen färg, 1 till 6 = ur instansens palett gånger färgen. +10 = metall, +20 = lyser, och då är `g` styrkan. */
export interface Yta { f: P3; g: number; s: number }

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
export const rgb = (h: number): P3 => [lin(((h >> 16) & 255) / 255), lin(((h >> 8) & 255) / 255), lin((h & 255) / 255)]
export const yta = (hex: number, g = 0.85, s = 0): Yta => ({ f: rgb(hex), g, s })
/** Samma yta, ljusare eller mörkare. */
export const ton = (y: Yta, k: number): Yta => ({ f: [y.f[0] * k, y.f[1] * k, y.f[2] * k], g: y.g, s: y.s })
export const bland = (a: number, b: number, t: number) => a + (b - a) * t
export const blandyta = (a: Yta, b: Yta, t: number): Yta => ({ f: [bland(a.f[0], b.f[0], t), bland(a.f[1], b.f[1], t), bland(a.f[2], b.f[2], t)], g: bland(a.g, b.g, t), s: t < 0.5 ? a.s : b.s })
export const steg = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const kryss = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const enhet = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const prick = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Mjuk kurva genom punkterna (Catmull-Rom), n + 1 punkter. */
export function kurva(p: readonly P3[], n: number): P3[] {
  const ut: P3[] = [], m = p.length - 1
  for (let k = 0; k <= n; k++) {
    const u = (k / n) * m, i = Math.min(m - 1, Math.floor(u)), t = u - i, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(m, i + 2)]
    ut.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)) as unknown as P3)
  }
  return ut
}
/** Samma sak för ett tal: värdena ligger jämnt fördelade över t = 0 till 1. */
export function kurvtal(v: readonly number[], t: number) {
  const m = v.length - 1, u = Math.min(1, Math.max(0, t)) * m, i = Math.min(m - 1, Math.floor(u)), s = u - i, a = v[Math.max(0, i - 1)], b = v[i], c = v[i + 1], d = v[Math.min(m, i + 2)]
  return 0.5 * (2 * b + (c - a) * s + (2 * a - 5 * b + 4 * c - d) * s * s + (3 * b - a - 3 * c + d) * s * s * s)
}

type Val<A extends unknown[], R> = R | ((...a: A) => R)
const varde = <A extends unknown[], R>(v: Val<A, R>, ...a: A) => (typeof v === 'function' ? (v as (...a: A) => R)(...a) : v)

export interface Rorval {
  yta: Val<[t: number, v: number, p: P3], Yta>
  ben: Val<[t: number, p: P3], Ben>
  /** Tvärsnittets första axel (vinkel 0). Vinkeln räknas mot den andra axeln, tangenten gånger den första. */
  axel?: P3
  /** Rundade lock i början (1), slutet (2) eller båda (3). */
  lock?: 0 | 1 | 2 | 3
  /** Radien gånger det här, för veck och knölar. */
  form?: (t: number, v: number) => number
}

export class Form {
  #p: number[] = []
  #n: number[] = []
  #f: number[] = []
  #b: number[] = []
  #i: number[] = []
  #flytt: { fran: P3; till: P3; k: number } = { fran: [0, 0, 0], till: [0, 0, 0], k: 1 }
  /** d = hur fint allt delas in, 1 = som angett. */
  constructor(readonly d = 1) {}
  get trianglar() { return this.#i.length / 3 }
  /** Antal delar runt eller längs, efter finheten. */
  delar(n: number, minst = 3) { return Math.max(minst, Math.round(n * this.d)) }

  /** Allt som läggs till efteråt förstoras `k` gånger kring `fran` och hamnar med den punkten i `till`. */
  flytta(fran: P3 = [0, 0, 0], till: P3 = fran, k = 1) { this.#flytt = { fran, till, k } }
  #horn(p: P3, n: P3, y: Yta, b: Ben) {
    const { fran, till, k } = this.#flytt
    this.#p.push(till[0] + (p[0] - fran[0]) * k, till[1] + (p[1] - fran[1]) * k, till[2] + (p[2] - fran[2]) * k); this.#n.push(...n); this.#f.push(Math.sqrt(y.f[0]), Math.sqrt(y.f[1]), Math.sqrt(y.f[2]), y.g)
    if (typeof b === 'number') this.#b.push(b, b, 0, y.s); else this.#b.push(b[0], b[1], b[2], y.s)
    return this.#p.length / 3 - 1
  }
  #tri(a: number, b: number, c: number) {
    // Vänds efter hörnens normaler, så att framsidan alltid är utåt
    const P = this.#p, N = this.#n, v = (i: number): P3 => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], A = v(a), x = kryss(add(v(b), A, -1), add(v(c), A, -1))
    if (Math.hypot(...x) < 1e-12) return
    const n = [a, b, c].reduce((s, i) => s + x[0] * N[i * 3] + x[1] * N[i * 3 + 1] + x[2] * N[i * 3 + 2], 0)
    if (n >= 0) this.#i.push(a, b, c); else this.#i.push(a, c, b)
  }

  /** Rör längs punkterna. r = radie, eller [längs axeln, tvärs den]. */
  ror(punkter: readonly P3[], r: Val<[t: number], number | readonly [number, number]>, seg: number, o: Rorval) {
    const n = Math.max(3, Math.round(seg)), ringar: { c: P3; a: number; b: number; t: number; T: P3; e: P3; f: P3 }[] = [], m = punkter.length - 1
    let axel: P3 = o.axel ?? [1, 0, 0]
    punkter.forEach((c, i) => {
      const T = enhet(add(punkter[Math.min(m, i + 1)], punkter[Math.max(0, i - 1)], -1)), t = i / m, R = varde(r, t), [a, b] = typeof R === 'number' ? [R, R] : R
      if (!i && Math.abs(prick(axel, T)) > 0.95) axel = Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]
      const e = enhet(add(axel, T, -prick(axel, T))), f = kryss(T, e)
      axel = e
      ringar.push({ c, a, b, t, T, e, f })
    })
    // Rundade lock: två ringar till som smalnar av. På långt håll räcker en spets.
    const lock = o.lock ?? 0, extra = (q: (typeof ringar)[0], tecken: number) => (this.d < 0.6 ? [[0.7, 0]] : [[0.45, 0.89], [0.8, 0.6], [1, 0]]).map(([d, k]) => ({ ...q, c: add(q.c, q.T, tecken * d * Math.min(q.a, q.b)), a: q.a * k, b: q.b * k }))
    if (lock & 1) ringar.unshift(...extra(ringar[0], -1).reverse())
    if (lock & 2) ringar.push(...extra(ringar[ringar.length - 1], 1))
    const P = ringar.map((q) => Array.from({ length: n }, (_, j): P3 => { const v = (j / n) * Math.PI * 2, k = o.form ? o.form(q.t, v) : 1; return add(add(q.c, q.e, Math.cos(v) * q.a * k), q.f, Math.sin(v) * q.b * k) }))
    const bas = this.#p.length / 3
    ringar.forEach((q, i) => {
      const b = varde(o.ben, q.t, q.c), upp = P[Math.min(P.length - 1, i + 1)], ner = P[Math.max(0, i - 1)]
      for (let j = 0; j < n; j++) {
        const p = P[i][j], ut = add(p, q.c, -1), spets = q.a + q.b < 1e-6
        let N = spets ? ([q.T[0] * (i ? 1 : -1), q.T[1] * (i ? 1 : -1), q.T[2] * (i ? 1 : -1)] as P3) : enhet(kryss(add(P[i][(j + 1) % n], P[i][(j + n - 1) % n], -1), add(upp[j], ner[j], -1)))
        if (!spets && prick(N, ut) < 0) N = [-N[0], -N[1], -N[2]]
        this.#horn(p, N, varde(o.yta, q.t, (j / n) * Math.PI * 2, p), b)
      }
    })
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < n; j++) { const a = bas + i * n + j, b = bas + i * n + ((j + 1) % n); this.#tri(a, b, b + n); this.#tri(a, b + n, a + n) }
  }
  /** Klot eller ägg. nu = delar runt, nv = från pol till pol. `form` flyttar ytan: får riktningen och ger faktorn. */
  klot(c: P3, r: number | P3, nu: number, y: Val<[riktning: P3], Yta>, ben: Ben, form?: (d: P3) => number) {
    const [a, b, d] = typeof r === 'number' ? [r, r, r] : r, u = Math.max(4, Math.round(nu)), v = Math.max(3, Math.round(nu * 0.62)), bas = this.#p.length / 3, L: P3[] = [], D: P3[] = []
    for (let i = 0; i <= v; i++) for (let j = 0; j < u; j++) {
      const h = (i / v) * Math.PI, w = ((j + (i % 2) * 0.5) / u) * Math.PI * 2, e: P3 = [Math.sin(h) * Math.sin(w), Math.cos(h), Math.sin(h) * Math.cos(w)], k = form ? form(e) : 1
      D.push(e); L.push([c[0] + e[0] * a * k, c[1] + e[1] * b * k, c[2] + e[2] * d * k])
    }
    for (let q = 0; q < L.length; q++) this.#horn(L[q], enhet([D[q][0] / a, D[q][1] / b, D[q][2] / d]), varde(y, D[q]), ben)
    for (let i = 0; i < v; i++) for (let j = 0; j < u; j++) { const p = bas + i * u + j, q = bas + i * u + ((j + 1) % u); if (i % 2) { this.#tri(p, q, q + u); this.#tri(p, q + u, p + u) } else { this.#tri(p, q, p + u); this.#tri(q, q + u, p + u) } }
  }
  /** Låda med raka kanter. x, y och z är lådans egna axlar (enhetsvektorer). */
  lada(c: P3, matt: P3, y: Yta, ben: Ben, x: P3 = [1, 0, 0], upp: P3 = [0, 1, 0]) {
    const X = enhet(x), Z = enhet(kryss(X, upp)), Y = kryss(Z, X), ax = [X, Y, Z]
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
      const n = ax[k].map((q) => q * s) as unknown as P3, u = ax[(k + 1) % 3], v = ax[(k + 2) % 3], o = add(c, n, matt[k] / 2), hu = matt[(k + 1) % 3] / 2, hv = matt[(k + 2) % 3] / 2
      const h = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => this.#horn(add(add(o, u, i * hu), v, j * hv), n, y, ben))
      this.#tri(h[0], h[1], h[2]); this.#tri(h[0], h[2], h[3])
    }
  }
  /** Böjd yta ur en funktion av u och v, 0 till 1. Vänd åt det håll där du * dv pekar, gånger `sida`. */
  flata(P: (u: number, v: number) => P3, nu: number, nv: number, y: Val<[u: number, v: number], Yta>, ben: Ben, sida: 1 | -1 = 1) {
    const bas = this.#p.length / 3, e = 0.004
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, du = add(P(Math.min(1, u + e), v), P(Math.max(0, u - e), v), -1), dv = add(P(u, Math.min(1, v + e)), P(u, Math.max(0, v - e)), -1), N = enhet(kryss(du, dv))
      this.#horn(P(u, v), [N[0] * sida, N[1] * sida, N[2] * sida], varde(y, u, v), ben)
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = bas + i * (nv + 1) + j; this.#tri(a, a + 1, a + nv + 2); this.#tri(a, a + nv + 2, a + nv + 1) }
  }
  klar(): BufferGeometry {
    const g = new BufferGeometry(), a = (n: string, d: number[], k: number) => g.setAttribute(n, new BufferAttribute(new Float32Array(d), k))
    a('position', this.#p, 3); a('normal', this.#n, 3); a('fFarg', this.#f, 4); a('fBen', this.#b, 4)
    g.setIndex(new BufferAttribute(new Uint16Array(this.#i), 1))
    return g
  }
}
