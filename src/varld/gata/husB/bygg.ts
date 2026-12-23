// Ritar husen av typ B och C ur formen: väggar med hål, takfall som möts i ränndalar, takfötter, vindskivor, nockar, öppningar och snö.
import { brus2, enhet, farg, kryss, mjuk, plus, prick, ton, type V3, type V4 } from '../../hus/geo'
import { kupa } from '../../hus/pannor'
import { BETONG, lampa, MJOLK, MORK, RUM, sken, SVART, type Lager } from '../../grannar/enkelhus'
import { slump } from '../../slump'
import type { P2 } from '../data'
import { takkanter, type Kant } from './fasten'
import { BALK, dela, fria, inom, iPolygon, paVagg, ruta, takY, TJ, utanfor, type Del, type Fack, type Husform, type Oppn, type Plan, type Ram, type Rekt, type Sida, type Vagg } from './form'

/** 0 = lag, 1 = mellan, 2 = hog. */
export type Grad = 0 | 1 | 2
export interface Kulor { fasad: V3; foder: V3; vind: V3; kapa: V3; sockel: V3; tak: V3; ranna: V3; stolpe: V3; dorr: V3; port: V3; bage: V3 }
type R6 = [number, number, number, number, number, number]
const Y: V3 = [0, 1, 0], NER: V3 = [0, -1, 0], neg = (a: V3): V3 => [-a[0], -a[1], -a[2]]
const VARM: V3 = [1, 0.8, 0.56], INNERTAK = 2.42, SOCKEL = 0.2
export const N3: Record<Sida, V3> = { x0: [-1, 0, 0], x1: [1, 0, 0], z0: [0, 0, -1], z1: [0, 0, 1] }

/** Takdelar med plåt eller papp i stället för tegel. */
export type Platar = Record<number, { c: V3; fals?: boolean }>
/** En väggs ram i världen: P(s, y, ut), utåtnormalen N och höger R sett utifrån. */
export interface Vaggram { P: (s: number, y: number, ut?: number) => V3; N: V3; R: V3; /** +1 om s växer åt höger sett utifrån. */ h: number }

export class Rit {
  readonly rnd: () => number
  /** Hur många av husets rum som är tända ikväll. */
  readonly hemma: number
  constructor(readonly l: Lager, readonly ram: Ram, readonly niva: number, readonly grad: Grad, readonly k: Kulor, fro: number) { this.rnd = slump(fro); this.hemma = 0.35 + this.rnd() * 0.55 }

  W = (p: V3): V3 => { const { o, ex, ez } = this.ram; return [o[0] + ex[0] * p[0] + ez[0] * p[2], p[1] + this.niva, o[1] + ex[1] * p[0] + ez[1] * p[2]] }
  D = (d: V3): V3 => { const { ex, ez } = this.ram; return [ex[0] * d[0] + ez[0] * d[2], d[1], ex[1] * d[0] + ez[1] * d[2]] }
  /** Låda i husramen, vriden som huset. */
  block(r: R6, c: V3, d: V4 = [0, 0.4, 0.9, 0.6], utan = 'y') { this.l.vagg.lada(this.W([0, 0, 0]), this.D([1, 0, 0]), Y, this.D([0, 0, 1]), r, c, d, { utan }) }
  vaggram(v: Pick<Vagg, 'sida' | 'k'>): Vaggram {
    const n = N3[v.sida], N = this.D(n), h = v.sida === 'z1' || v.sida === 'x0' ? 1 : -1
    return { P: (s, y, ut = 0) => { const [x, z] = paVagg(v, s); return this.W([x + n[0] * ut, y, z + n[2] * ut]) }, N, R: kryss(Y, N), h }
  }

  /** Panelyta ur konvexa bitar i (s, y), mörkare upp under takfoten och nere vid marken. */
  panelyta(w: Vaggram, bitar: P2[][], c: V3, o: { takfot?: number; panel?: number; sockel?: boolean; ut?: number; ao?: number } = {}) {
    const { grad, l } = this, t = o.takfot ?? 99, panel = o.panel ?? 1, ao = o.ao ?? 1, y0 = this.niva
    const d = (q: V3): V4 => { const y = q[1] - y0; return [panel, Math.min(1, Math.max(0, y / 8)), ao * (0.74 + 0.26 * mjuk(0, 0.5, y)) * (1 - 0.42 * mjuk(t - 0.8, t, y)), 0.78] }
    const lagg = (b: P2[], ut: number, fg: V3, dd: V4 | ((q: V3) => V4)) => { if (b.length > 2) l.vagg.yta(b.map((p) => w.P(p[0], p[1], ut)), w.N, panel === 0.5 ? Y : w.R, panel === 0.5 ? w.R : Y, fg, dd) }
    for (const b of bitar) {
      let rest = b
      if (o.sockel !== false && b.some((p) => p[1] < SOCKEL)) { const [upp, ner] = dela(b, (p) => p[1] - SOCKEL); lagg(ner, (o.ut ?? 0) - 0.02, this.k.sockel, [0, 0.03, 0.72, 0.92]); rest = upp }
      for (const h of grad ? [0.55, t - 0.8] : [t - 0.7]) { if (h > 20 || rest.length < 3) continue; const [upp, ner] = dela(rest, (p) => p[1] - h); lagg(ner, o.ut ?? 0, c, d); rest = upp }
      lagg(rest, o.ut ?? 0, c, d)
    }
  }

  /** Vågrät list i en eller flera bitar där väggen finns på höjden y. */
  list(w: Vaggram, bitar: P2[][], y: number, h = 0.14, tj = 0.03) {
    let sp: P2[] = []
    for (const b of bitar) {
      const S: number[] = []
      b.forEach((p, i) => { const q = b[(i + 1) % b.length]; if (p[1] > y !== q[1] > y) S.push(p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1])) })
      if (S.length > 1) sp.push([Math.min(...S), Math.max(...S)])
    }
    sp = sp.sort((a, b) => a[0] - b[0]).reduce((u: P2[], q) => { const s = u[u.length - 1]; if (s && q[0] - s[1] < 0.03) s[1] = Math.max(s[1], q[1]); else u.push([...q]); return u }, [])
    for (const [a, b] of sp) if (b - a > 0.15) this.brada(w, a, b, y - h / 2, y + h / 2, tj)
  }
  /** Liggande eller stående bräda utanpå en vägg. */
  brada(w: Vaggram, s0: number, s1: number, y0: number, y1: number, tj: number, c = this.k.foder, bak = 0) {
    const g = this.grad, q = (y: number, z: number, a = s0, b = s1) => [w.P(a, y, z), w.P(b, y, z)], d: V4 = [0, Math.min(1, y0 / 8 + 0.1), 0.95, 0.5], v = this.l.vagg
    const [a, b] = q(y0, tj), [e, f] = q(y1, tj), [m, n] = q(y1, bak)
    v.yta([a, b, f, e], w.N, w.R, Y, c, d)
    v.yta([e, f, n, m], Y, w.R, w.N, c, d)
    if (!g) return
    const [i, j] = q(y0, bak), A = neg(w.R)
    v.yta([a, b, j, i], NER, w.R, w.N, c, [0, 0.3, 0.7, 0.5])
    v.yta([a, e, m, i], w.h > 0 ? A : w.R, w.N, Y, c, d); v.yta([b, f, n, j], w.h > 0 ? w.R : A, w.N, Y, c, d)
  }

  vagg(f: Husform, v: Vagg) {
    const d = f.delar[v.del], w = this.vaggram(v), gavel = d.slag === 'sadel' && !d.valmad && (v.sida[0] === 'x') === (d.langs === 'x')
    let bitar = v.bitar
    for (const h of v.hal) { const omr = this.hal(h); bitar = bitar.flatMap((b) => utanfor(b, omr)) }
    this.panelyta(w, bitar, d.anv === 'uterum' ? this.k.foder : this.k.fasad, { takfot: gavel ? undefined : d.fot - 0.1, panel: d.anv === 'uterum' ? 0 : 1 })
    if (gavel && d.anv !== 'uterum') this.list(w, v.bitar, d.fot + 0.06)
    for (const h of v.hal) this.oppning(w, h, d)
  }
  private hal(h: Oppn): ((p: P2) => number)[] {
    const x0 = h.s - h.b / 2, y1 = h.y + h.h
    if (h.form === 'rund' || (h.slag === 'fonster' && h.b === h.h && h.b < 0.8 && h.nr === 5)) { const n = this.grad ? 20 : 12, r = h.b / 2, my = h.y + r; return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return (p: P2) => r - (p[0] - h.s) * c - (p[1] - my) * s }) }
    return [(p) => p[0] - x0, (p) => x0 + h.b - p[0], (p) => p[1] - h.y, (p) => y1 - p[1]]
  }

  /** Vita knutar på alla fria ytterhörn. */
  knutar(f: Husform) {
    const finns = (sida: Sida, k: number, s: number) => f.vaggar.some((v) => v.sida === sida && Math.abs(v.k - k) < 0.05 && v.bitar.some((b) => iPolygon(b, [s, 1.1])))
    const gjort: P2[] = []
    for (const d of f.delar) for (const r of d.rum) for (const sx of ['x0', 'x1'] as const) for (const sz of ['z0', 'z1'] as const) {
      const x = r[sx], z = r[sz], i = sx === 'x1' ? 1 : -1, j = sz === 'z1' ? 1 : -1
      if (!finns(sx, x, z - j * 0.12) || !finns(sz, z, x - i * 0.12) || gjort.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.2)) continue
      if (f.delar.some((q) => q.rum.some((o) => o !== r && x + i * 0.06 > o.x0 && x + i * 0.06 < o.x1 && z + j * 0.06 > o.z0 && z + j * 0.06 < o.z1))) continue
      gjort.push([x, z])
      const y1 = takY(d, x, z) - TJ, b = f.hus.typ === 'C' ? 0.17 : 0.15, t = 0.03, c = this.k.foder, D: V4 = [0, 0.4, 0.9, 0.55], P = this.W([x, 0, z]), X = this.D([i, 0, 0]), Z = this.D([0, 0, j]), utan = this.grad ? 'zyY' : 'zyYxX'
      this.l.vagg.lada(P, X, Y, Z, [-b, t, 0.12, y1, 0, t], c, D, { utan }); this.l.vagg.lada(P, Z, Y, X, [-b, t, 0.12, y1, 0, t], c, D, { utan })
    }
  }

  // ---- Tak ----
  private planyta(p: Plan, b: P2[], ner = 0): V3[] { return b.map((q) => this.W([q[0], p.a * q[0] + p.b * q[1] + p.c - ner, q[1]])) }

  /** Takfallen, klippta mot de andra delarna. `slat` = delar med plåttak. */
  tak(f: Husform, plat: Platar = {}) {
    const { l, k, grad } = this
    for (const d of f.delar) d.plan.forEach((p, i) => {
      let bitar = [inom(ruta(d.r), d.plan.filter((_, j) => j !== i).map((q) => (z: P2) => (q.a - p.a) * z[0] + (q.b - p.b) * z[1] + q.c - p.c))]
      for (const o of f.delar) {
        if (o === d) continue
        const samma = o.plan.some((q) => Math.abs(q.a - p.a) < 1e-3 && Math.abs(q.b - p.b) < 1e-3 && Math.abs(q.c - p.c) < 0.02), r = samma ? o.r : { x0: o.v.x0 + 0.05, x1: o.v.x1 - 0.05, z0: o.v.z0 + 0.05, z1: o.v.z1 - 0.05 }
        // Lika höga ytor: bara den första delen ritar dem
        const e = samma ? (o.i < d.i ? 0.03 : -0.03) : 0, omr = [(z: P2) => z[0] - r.x0, (z: P2) => r.x1 - z[0], (z: P2) => z[1] - r.z0, (z: P2) => r.z1 - z[1], ...o.plan.map((q) => (z: P2) => (q.a - p.a) * z[0] + (q.b - p.b) * z[1] + q.c - p.c + e)]
        bitar = bitar.flatMap((b) => utanfor(b, omr))
      }
      const g = Math.hypot(p.a, p.b) || 1, n = this.D(enhet([-p.a, 1, -p.b])), v = this.D(enhet([p.a, g * g, p.b])), u = kryss(Y, enhet([n[0], 0, n[2]])), pl = plat[d.i]
      const fot = this.W([((d.fot - p.c) * p.a) / (g * g), d.fot, ((d.fot - p.c) * p.b) / (g * g)]), v0 = -prick(fot, v)
      const D = (q: V3): V4 => { const h = (q[1] - this.niva - d.fot) / Math.max(0.1, d.nock - d.fot); return [1, 0.08 + 0.34 * mjuk(0.7, 1, h), 0.95, 0.86] }
      for (const b of bitar) if (b.length > 2) {
        if (pl) l.vagg.yta(this.planyta(p, b), n, u, v, pl.c, [0, 0.6, 0.95, pl.fals ? 0.35 : 0.93])
        else {
          const h = d.fot + (d.nock - d.fot) * 0.72, [upp, ner] = grad ? dela(b, (q) => p.a * q[0] + p.b * q[1] + p.c - h) : [b, []]
          for (const q of [upp, ner]) if (q.length) l.tak.yta(this.planyta(p, q), n, u, v, k.tak, D, [0, v0])
        }
        l.vagg.yta(this.planyta(p, b, pl ? 0.06 : TJ), neg(n), u, v, ton(k.vind, 0.9), [0, 0.4, 0.62, 0.7]) // undertaket kastar skuggan
      }
      if (pl?.fals) this.falsar(d, p, pl.c)
    })
  }
  /** Ståndfalsar på plåttak. */
  private falsar(d: Del, p: Plan, c: V3) {
    const x = Math.abs(p.a) > Math.abs(p.b), [a, b] = x ? [d.r.z0, d.r.z1] : [d.r.x0, d.r.x1], [c0, c1] = x ? [d.r.x0, d.r.x1] : [d.r.z0, d.r.z1], n = Math.max(2, Math.round((b - a) / 0.58)), h = (q: P2) => p.a * q[0] + p.b * q[1] + p.c
    const topp = d.slag === 'sadel' ? (c0 + c1) / 2 : null, upp = x ? p.a > 0 : p.b > 0, e0 = topp === null ? c0 : upp ? c0 : topp, e1 = topp === null ? c1 : upp ? topp : c1
    for (let i = 0; i <= n; i++) {
      const s = a + ((b - a) * i) / n, A: P2 = x ? [e0, s] : [s, e0], B: P2 = x ? [e1, s] : [s, e1], Q = (q: P2, y: number, o: number) => this.W(x ? [q[0], h(q) + y, q[1] + o] : [q[0] + o, h(q) + y, q[1]]), t = 0.012
      for (const o of [-1, 1]) this.l.vagg.yta([Q(A, 0, o * t), Q(B, 0, o * t), Q(B, 0.035, 0), Q(A, 0.035, 0)], this.D(x ? [0, 0.3, o * 0.95] : [o * 0.95, 0.3, 0]), this.D(x ? [1, 0, 0] : [0, 0, 1]), Y, ton(c, 1.25), [0, 0.6, 0.9, 0.35])
    }
  }

  /** Nockpannor längs en linje i husramen. */
  nock(A: V3, B: V3) {
    const seg = [2, 4, 6][this.grad], R = 0.13, a = this.W(A), b = this.W(B), d = enhet([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), cr = enhet(kryss(d, Y)), up = kryss(cr, d), L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), t = this.l.tak, c = ton(this.k.tak, 0.94)
    if (L < 0.2) return
    const rygg = Array.from({ length: seg + 1 }, (_, i) => { const w = -1.45 + (2.9 * i) / seg; return { n: plus([up[0] * Math.cos(w), up[1] * Math.cos(w), up[2] * Math.cos(w)], cr, Math.sin(w)), y: Math.cos(w) * R * 0.95 - 0.02, c: Math.sin(w) * R } })
    const Q = (s: number, r: (typeof rygg)[0], e = 1) => plus(plus(plus(a, d, s), cr, r.c * e), up, (r.y + 0.02) * e - 0.02)
    const rad = (s0: number, s1: number, e: number, e1: number, dd: V4, fg: V3) => { for (let i = 0; i < seg; i++) { const p = rygg[i], q = rygg[i + 1], i0 = t.p.length / 3; t.yta([Q(s0, p, e), Q(s1, p, e1), Q(s1, q, e1), Q(s0, q, e)], enhet(plus(p.n, q.n)), d, Y, fg, dd); [p, p, q, q].forEach((r, j) => t.n.splice((i0 + j) * 3, 3, ...r.n)) } }
    if (!this.grad) { rad(0, L, 1, 1, [0, 0.42, 0.95, 0.86], c); return }
    // Varje nockpanna är lite bredare i framkanten och ligger över nästa
    const n = Math.max(1, Math.round(L / 0.4)), s = L / n
    for (let i = 0; i < n; i++) { const fg = ton(c, 0.88 + this.rnd() * 0.22); rad(i * s, (i + 1) * s, 1.13, 0.98, [0, 0.3 + this.rnd() * 0.2, 0.95, 0.86], fg); if (this.grad > 1) t.yta([...rygg.map((r) => Q(i * s, r, 1.13)), ...[...rygg].reverse().map((r) => Q(i * s, r, 0.9))].slice(0, seg * 2 + 2), neg(d), cr, up, ton(c, 0.4), [0, 0.2, 0.5, 0.9]) }
  }
  nockar(f: Husform, plat: Platar = {}) {
    for (const d of f.delar) {
      if (d.slag !== 'sadel' || plat[d.i]) continue
      const x = d.langs === 'x', m = x ? (d.r.z0 + d.r.z1) / 2 : (d.r.x0 + d.r.x1) / 2, halv = x ? (d.r.z1 - d.r.z0) / 2 : (d.r.x1 - d.r.x0) / 2, [a0, a1] = x ? [d.r.x0, d.r.x1] : [d.r.z0, d.r.z1], in_ = d.valmad ? halv : -0.01, P = (a: number, c = m): P2 => (x ? [a, c] : [c, a])
      const dra = (A: P2, B: P2, ya: number, yb: number) => { for (const [p, q] of fria(f.delar, d, A, B, (t) => ya + (yb - ya) * t + 0.02)) this.nock([A[0] + (B[0] - A[0]) * p, ya + (yb - ya) * p, A[1] + (B[1] - A[1]) * p], [A[0] + (B[0] - A[0]) * q, ya + (yb - ya) * q, A[1] + (B[1] - A[1]) * q]) }
      dra(P(a0 + in_), P(a1 - in_), d.nock, d.nock)
      if (d.valmad) for (const [e, i] of [[a0, a0 + in_], [a1, a1 - in_]]) for (const s of [-halv, halv]) dra(P(e, m + s), P(i), d.fot, d.nock)
    }
  }

  /** Ränndalar: mörk plåt där två takfall möts. */
  rannor(f: Husform, plat: Platar = {}) {
    for (const a of f.delar) for (const b of f.delar) if (a.i < b.i && !plat[a.i] && !plat[b.i]) for (const p of a.plan) for (const q of b.plan) {
      const A = q.a - p.a, B = q.b - p.b, C = q.c - p.c, g = Math.hypot(A, B)
      if (g < 0.05) continue
      const o: P2 = [(-A * C) / (g * g), (-B * C) / (g * g)], r: P2 = [-B / g, A / g], T = (t: number): P2 => [o[0] + r[0] * t, o[1] + r[1] * t]
      let lo = -40, hi = 40
      const krav: ((z: P2) => number)[] = [a, b].flatMap((d) => [(z: P2) => z[0] - d.r.x0, (z: P2) => d.r.x1 - z[0], (z: P2) => z[1] - d.r.z0, (z: P2) => d.r.z1 - z[1]])
      for (const [d, e] of [[a, p], [b, q]] as [Del, Plan][]) for (const w of d.plan) if (w !== e) krav.push((z) => (w.a - e.a) * z[0] + (w.b - e.b) * z[1] + w.c - e.c)
      for (const h of krav) { const h0 = h(T(-40)), h1 = h(T(40)); if (h0 < 0 && h1 < 0) { hi = -99; break } if (h0 < 0) lo = Math.max(lo, -40 + (80 * h0) / (h0 - h1)); else if (h1 < 0) hi = Math.min(hi, -40 + (80 * h0) / (h0 - h1)) }
      if (hi - lo < 0.3) continue
      const y = (z: P2) => p.a * z[0] + p.b * z[1] + p.c, m = T((lo + hi) / 2)
      if (f.delar.some((d) => d !== a && d !== b && m[0] > d.r.x0 && m[0] < d.r.x1 && m[1] > d.r.z0 && m[1] < d.r.z1 && takY(d, m[0], m[1]) > y(m) + 0.02)) continue
      const n: P2 = [A / g, B / g], w = 0.06, e = 0.012, K = (z: P2, s: number): V3 => { const c: P2 = [z[0] + n[0] * s * w, z[1] + n[1] * s * w]; return this.W([c[0], Math.max(y(c), q.a * c[0] + q.b * c[1] + q.c) + e, c[1]]) }, E = T(lo), F = T(hi), up = Y, c = ton(this.k.tak, 0.16)
      for (const s of [-1, 1]) this.l.vagg.yta([K(E, 0), K(F, 0), K(F, s), K(E, s)], up, this.D([r[0], 0, r[1]]), this.D([n[0], 0, n[1]]), c, [0, 0.6, 0.6, 0.7])
    }
  }

  /** Fotbräda, inklädd takfot och hängränna, respektive vindskiva med täckplåt. */
  kanter(f: Husform, plat: Platar = {}) {
    const { l, k, grad } = this
    for (const e of takkanter(f)) {
      const d = f.delar[e.del], n: V3 = [e.n[0], 0, e.n[1]], A: V3 = [e.a[0], e.ya, e.a[1]], B: V3 = [e.b[0], e.yb, e.b[1]], pl = plat[d.i], N = this.D(n)
      const L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]); if (L < 0.12) continue
      if (e.slag === 'takfot') {
        const R = kryss(Y, N), sida = n[0] ? (n[0] > 0 ? d.r.x1 - d.v.x1 : d.v.x0 - d.r.x0) : n[2] > 0 ? d.r.z1 - d.v.z1 : d.v.z0 - d.r.z0, y = pl ? 0.08 : 0
        const q = (p: V3, ut: number, h: number) => this.W([p[0] + n[0] * ut, p[1] + h, p[2] + n[2] * ut]), v = l.vagg
        v.yta([q(A, -0.07, -0.13 + y), q(B, -0.07, -0.13 + y), q(B, -0.07, 0.02), q(A, -0.07, 0.02)], N, R, Y, k.vind, [0, 0.3, 0.75, 0.6])
        if (sida > 0.2) v.yta([q(A, -0.07, -0.13 + y), q(B, -0.07, -0.13 + y), q(B, -sida, -0.13 + y), q(A, -sida, -0.13 + y)], NER, R, N, k.vind, [0, 0.3, 0.6, 0.7])
        const p = d.plan.find((z) => Math.abs(z.a * e.a[0] + z.b * e.a[1] + z.c - e.ya) < 0.01 && -(z.a * n[0] + z.b * n[2]) > 0.02)
        if (!pl && p) this.framkant(A, B, n, p)
        // Halvrund ränna med öppningen uppåt
        const r = 0.062, m = grad ? 6 : 3, c = (P: V3, i: number, ra: number): V3 => { const w = Math.PI * (i / m); return this.W([P[0] + n[0] * (0.03 - Math.cos(w) * ra), P[1] - 0.045 - Math.sin(w) * ra + y * 0.4, P[2] + n[2] * (0.03 - Math.cos(w) * ra)]) }
        for (let i = 0; i < m; i++) { const w = Math.PI * ((i + 0.5) / m), nn = this.D([-n[0] * Math.cos(w), -Math.sin(w), -n[2] * Math.cos(w)]); v.yta([c(A, i, r), c(B, i, r), c(B, i + 1, r), c(A, i + 1, r)], nn, R, Y, k.ranna, [0, 0.4, 0.95, 0.4]) }
        if (grad) for (let i = 0; i < m; i += 2) { const w = Math.PI * ((i + 1) / m), nn = this.D([n[0] * Math.cos(w), Math.sin(w), n[2] * Math.cos(w)]); v.yta([c(A, i, r - 0.005), c(B, i, r - 0.005), c(B, i + 2, r - 0.005), c(A, i + 2, r - 0.005)], nn, R, Y, ton(k.ranna, 0.5), [0, 0.4, 0.5, 0.8]) }
        for (const [P, s] of [[A, -1], [B, 1]] as [V3, number][]) v.yta(Array.from({ length: m + 1 }, (_, i) => c(P, i, r)), s > 0 ? R : neg(R), N, Y, k.ranna, [0, 0.4, 0.9, 0.4])
      } else {
        const v: V3 = [(B[0] - A[0]) / L, (B[1] - A[1]) / L, (B[2] - A[2]) / L]; let nn = kryss(v, n); if (nn[1] < 0) nn = neg(nn)
        const tan = Math.abs(e.yb - d.nock) < 0.02 && d.slag === 'sadel' ? d.tan : 0, vw = this.D(v), nw = this.D(nn), P = (x: number, y: number, z: number): V3 => this.W(plus(plus(plus(A, n, x), v, y), nn, z)), D: V4 = [0, 0.5, 0.95, 0.55]
        const b = (x: number, z0: number, z1: number, tj: number, c: V3, under = true) => {
          l.vagg.yta([P(x, -0.05, z0), P(x, L + z0 * tan, z0), P(x, L + z1 * tan, z1), P(x, -0.05, z1)], N, vw, nw, c, D)
          l.vagg.yta([P(x, -0.05, z1), P(x, L + z1 * tan, z1), P(x - tj, L + z1 * tan, z1), P(x - tj, -0.05, z1)], nw, vw, N, c, D)
          if (under && grad) l.vagg.yta([P(x, -0.05, z0), P(x, L + z0 * tan, z0), P(x - tj, L + z0 * tan, z0), P(x - tj, -0.05, z0)], neg(nw), vw, N, c, [0, 0.5, 0.7, 0.55])
          l.vagg.yta([P(x, -0.05, z0), P(x, -0.05, z1), P(x - tj, -0.05, z1), P(x - tj, -0.05, z0)], neg(vw), N, nw, c, D)
        }
        if (pl) b(0.03, -0.12, 0.03, 0.1, k.vind)
        else { b(0.022, -0.23, -0.02, 0.035, k.vind); b(0.045, -0.06, 0.045, 0.15, k.kapa) }
      }
    }
  }
  /** Första pannradens vågiga framkant, och i hög kvalitet själva raden. */
  private framkant(A: V3, B: V3, n: V3, p: Plan) {
    const { l, k, grad } = this, N = this.D(n), nn = enhet([-p.a, 1, -p.b]), g = Math.hypot(p.a, p.b), v = enhet([p.a, g * g, p.b]), nw = this.D(nn), vw = this.D(v), uw = kryss(Y, N), a = this.W(A), b = this.W(B), t = l.tak
    if (grad < 2) { t.yta([a, b, plus(b, nw, -0.05), plus(a, nw, -0.05)], neg(vw), uw, nw, ton(k.tak, 0.55), [0, 0.1, 0.8, 0.9]); return }
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), e: V3 = [(b[0] - a[0]) / L, 0, (b[2] - a[2]) / L], u0 = prick(a, uw), S: number[] = [0], stopp = [0, 0.045, 0.1, 0.15], v0 = -prick(a, vw)
    for (let c = Math.floor(u0 / 0.15); c * 0.15 < u0 + L; c++) for (const q of stopp.slice(1)) { const s = c * 0.15 + q - u0; if (s > 0.01 && s < L - 0.01) S.push(s) }
    S.push(L)
    const h = (s: number) => kupa((((s + u0) % 0.3) + 0.3) % 0.3) + 0.03, i0 = t.p.length / 3, c = k.tak, uv = (P: V3) => [prick(P, uw), prick(P, vw) + v0] as P2
    S.forEach((s) => {
      const f = plus(a, e, s), H = h(s), dh = (h(s + 0.004) - h(s - 0.004)) / 0.008, nr = enhet(plus(plus(nw, uw, -dh * 0.4), vw, -0.08)), top = plus(f, nw, H), bak = plus(plus(f, vw, 0.36), nw, 0.002), [x, y] = uv(f)
      t.horn(top, nr, x, y + 0.03, c, [0.25, 0.1, 0.95, 0.86]); t.horn(bak, nr, x, y + 0.36, c, [1, 0.1, 0.95, 0.86]); t.horn(plus(f, nw, -0.045), neg(vw), x, y, ton(c, 0.45), [0, 0.05, 0.6, 0.9]); t.horn(top, neg(vw), x, y, ton(c, 0.7), [0, 0.05, 0.85, 0.9])
    })
    for (let i = 0; i < S.length - 1; i++) { const q = i0 + i * 4, r = q + 4; t.i.push(q, r, r + 1, q, r + 1, q + 1, q + 2, r + 2, r + 3, q + 2, r + 3, q + 3) }
  }

  /** Stuprör vid fria hörn: ut ur rännan, in till väggen och ner. */
  stupror(f: Husform, antal = 6) {
    let n = 0
    const gjort: P2[] = []
    for (const e of takkanter(f).filter((q) => q.slag === 'takfot' && Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) > 2.2)) for (const [p, q] of [[e.a, e.b], [e.b, e.a]] as [P2, P2][]) {
      if (n >= antal) return
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t: P2 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], x = e.n[0] !== 0
      let satt = false
      for (const in_ of [0.52, 0.66]) {
        const c: P2 = [p[0] + t[0] * in_, p[1] + t[1] * in_], s = x ? c[1] : c[0]
        const v = f.vaggar.find((w) => w.n[0] === e.n[0] && w.n[1] === e.n[1] && Math.abs((x ? c[0] : c[1]) - w.k) < 0.8 && w.bitar.some((b) => iPolygon(b, [s, 1])) && !w.hal.some((h) => Math.abs(h.s - s) < h.b / 2 + 0.2))
        if (!v || satt || gjort.some((g) => Math.hypot(g[0] - c[0], g[1] - c[1]) < 2)) continue
        satt = true; gjort.push(c); n++
        const w = this.vaggram(v), ut = Math.abs((x ? c[0] : c[1]) - v.k), y = f.delar[e.del].fot
        this.l.vagg.ror([w.P(s, y - 0.09, ut + 0.03), w.P(s, y - 0.2, ut + 0.02), w.P(s, y - 0.42, 0.075), w.P(s, y - 0.56, 0.06), w.P(s, 0.22, 0.06), w.P(s, 0.1, 0.16)], 0.04, this.grad ? 7 : 4, this.k.ranna, [0, 0.3, 0.9, 0.4])
        if (this.grad) for (const h of [0.7, y - 0.75]) this.l.vagg.lada(w.P(s, h), w.R, Y, w.N, [-0.05, 0.05, 0, 0.03, 0, 0.105], ton(this.k.ranna, 0.8), [0, 0.3, 0.9, 0.5], { utan: 'z' })
      }
      if (satt) break
    }
  }

  // ---- Carport, indragen entré och altan ----
  fack(f: Husform, k: Fack, tjock = 0.14) {
    const { l } = this, d = f.delar[k.del], r = k.r, oppet = !k.sidor.length, gavelsida = (s: Sida) => (s[0] === 'x') === (d.langs === 'x')
    if (!oppet) {
      const q = ([[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]] as P2[]).map((p) => this.W([p[0], INNERTAK, p[1]]))
      l.vagg.yta(q, NER, this.D([1, 0, 0]), this.D([0, 0, 1]), ton(this.k.vind, 0.95), [1, 0.4, 0.66, 0.7])
      if (k.slag === 'entre') this.block([r.x0 - 0.12, r.x1 + 0.12, -0.7, 0.045, r.z0, r.z1 + 0.14], BETONG, [0, 0.02, 0.85, 0.9])
    }
    const topp = oppet ? d.fot - 0.03 : BALK
    for (const s of k.sidor) {
      const w = this.vaggram({ sida: s, k: r[s] }), x = s[0] === 'x', [a, b] = x ? [r.z0, r.z1] : [r.x0, r.x1], gavel = gavelsida(s)
      const yta = inom([[a, BALK], [b, BALK], [b, 12], [a, 12]], d.plan.map((q) => (p: P2) => (x ? q.a * r[s] + q.b * p[0] : q.a * p[0] + q.b * r[s]) + q.c - TJ - p[1]))
      if (!yta.length) continue
      this.panelyta(w, [yta], gavel ? this.k.fasad : this.k.vind, { panel: gavel ? 1 : 0, sockel: false, takfot: gavel ? undefined : d.fot })
      if (gavel) { this.list(w, [yta], d.fot + 0.06); this.brada(w, a, b, BALK - 0.02, BALK + 0.13, 0.025) }
      // Balkens insida och undersida
      l.vagg.yta([w.P(a, BALK, -0.1), w.P(b, BALK, -0.1), w.P(b, INNERTAK, -0.1), w.P(a, INNERTAK, -0.1)], neg(w.N), w.R, Y, this.k.vind, [0, 0.4, 0.7, 0.6])
      l.vagg.yta([w.P(a, BALK, 0), w.P(b, BALK, 0), w.P(b, BALK, -0.1), w.P(a, BALK, -0.1)], NER, w.R, w.N, this.k.vind, [0, 0.4, 0.65, 0.6])
    }
    if (oppet) this.block([r.x0 - 0.1, r.x1 + 0.1, topp - 0.14, topp, r.z0 - 0.04, r.z0 + 0.04], this.k.vind, [0, 0.4, 0.9, 0.6], '')
    for (const p of k.stolpar) {
      const h = tjock / 2, y = -0.5
      this.block([p[0] - h, p[0] + h, y, topp - (oppet ? 0.14 : 0), p[1] - h, p[1] + h], this.k.stolpe, [0, 0.2, 0.92, 0.55], 'yY')
      if (this.grad && !oppet) this.block([p[0] - h - 0.02, p[0] + h + 0.02, y, 0.1, p[1] - h - 0.02, p[1] + h + 0.02], BETONG, [0, 0.03, 0.8, 0.9])
    }
  }

  // ---- Öppningar ----
  private ljus() { const r = this.rnd; return r() < this.hemma ? 0.45 + r() * 0.55 : r() < 0.4 ? 0.13 : 0 }
  oppning(w: Vaggram, o: Oppn, d: Del) {
    const forrad = d.anv === 'carport' || d.anv === 'garage', P = w.P(o.s, o.y)
    if (o.slag === 'fack') return this.oppetrum(w, o, P)
    if (o.slag === 'port') return this.port(w, o, P)
    if (o.slag === 'dorr') return this.dorr(w, o, P)
    if (o.b === o.h && o.nr === 5) return this.rundfonster(w, o, P)
    this.fonster(w, o, P, d, forrad)
  }
  private ruta(P: V3, w: Vaggram, x0: number, x1: number, y0: number, y1: number, z: number, val: { b: number; h: number; ned: number; rum: number; slag: number; ljus: number; gardin: number }) {
    const g = this.l.glas, i0 = g.p.length / 3, f: V3 = [val.ljus, val.gardin, this.rnd()], D: V4 = [val.b, val.h - val.ned, val.rum, val.slag]
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) g.horn(plus(plus(plus(P, w.R, x), Y, y), w.N, z), w.N, x + val.b / 2, y - val.ned, f, D)
    g.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
  }
  /** Foder runt en öppning och smygen in till karmen. */
  private foder(w: Vaggram, P: V3, b: number, h: number, F: number, c: V3, djup: number, dorr: boolean, smyg = c) {
    const { grad } = this, v = this.l.vagg, D: V4 = [0, Math.min(1, (P[1] - this.niva) / 8 + 0.05), 0.95, 0.5], z = 0.03
    const L = (r: R6, utan: string) => v.lada(P, w.R, Y, w.N, r, c, D, { utan, fas: grad > 1 ? 0.005 : 0 })
    const u = grad ? 'zy' : 'zyxX'
    L([-b / 2 - F, -b / 2, dorr ? -P[1] + this.niva + 0.06 : -0.02, h, 0, z], grad ? 'zyY' : 'zyYX'); L([b / 2, b / 2 + F, dorr ? -P[1] + this.niva + 0.06 : -0.02, h, 0, z], grad ? 'zyY' : 'zyYx')
    L([-b / 2 - F - 0.015, b / 2 + F + 0.015, h, h + F * 1.1, 0, z + 0.01], grad ? 'z' : 'zxX')
    if (!dorr) L([-b / 2 - F, b / 2 + F, -0.02 - F * 0.85, -0.02, 0, z], u + (grad ? '' : 'Y'))
    const q = (x: number, y: number, a: number) => plus(plus(plus(P, w.R, x), Y, y), w.N, a), S: V4 = [0, 0.3, 0.72, 0.55]
    v.yta([q(-b / 2, 0, z), q(-b / 2, 0, -djup), q(-b / 2, h, -djup), q(-b / 2, h, z)], w.R, w.N, Y, smyg, S)
    v.yta([q(b / 2, 0, z), q(b / 2, 0, -djup), q(b / 2, h, -djup), q(b / 2, h, z)], neg(w.R), w.N, Y, smyg, S)
    v.yta([q(-b / 2, h, z), q(b / 2, h, z), q(b / 2, h, -djup), q(-b / 2, h, -djup)], NER, w.R, w.N, smyg, [0, 0.3, 0.6, 0.55])
    if (dorr) v.yta([q(-b / 2, 0, z + 0.03), q(b / 2, 0, z + 0.03), q(b / 2, 0.02, -djup), q(-b / 2, 0.02, -djup)], Y, w.R, w.N, BETONG, [0, 0.05, 0.75, 0.8])
    else {
      const bl = this.k.vind
      v.yta([q(-b / 2 - 0.02, -0.015, z + 0.032), q(b / 2 + 0.02, -0.015, z + 0.032), q(b / 2 + 0.02, 0.022, -djup), q(-b / 2 - 0.02, 0.022, -djup)], enhet(plus(Y, w.N, 0.3)), w.R, w.N, bl, [0, 0.3, 0.92, 0.35])
      if (grad) v.yta([q(-b / 2 - 0.02, -0.035, z + 0.03), q(b / 2 + 0.02, -0.035, z + 0.03), q(b / 2 + 0.02, -0.015, z + 0.032), q(-b / 2 - 0.02, -0.015, z + 0.032)], w.N, w.R, Y, bl, [0, 0.3, 0.9, 0.35])
    }
  }
  private fonster(w: Vaggram, o: Oppn, P: V3, d: Del, forrad: boolean) {
    const { grad } = this, v = this.l.vagg, { b, h } = o, dorr = o.slag === 'altandorr' || (o.slag === 'glasparti' && o.y < 0.3), uterum = d.anv === 'uterum', smal = b < 0.45, F = o.foderbredd ?? (uterum ? 0.07 : smal ? 0.08 : 0.115), c = o.foder ? farg(o.foder) : this.k.foder, bage = o.karm ? farg(o.karm) : this.k.bage, dj = 0.055
    this.foder(w, P, b, h, F, c, dj + 0.02, dorr)
    const r = this.rnd, rum = r(), ljus = forrad ? 0 : uterum ? this.hemma * 0.5 : this.ljus(), gardin = dorr || smal ? (r() < 0.4 ? 0.3 : 0) : r() < 0.8 ? 0.35 + r() * 0.65 : 0, slag = forrad ? MORK : RUM
    const n = Math.max(1, o.luft), g = b / n, KA = smal ? 0.03 : 0.05, BA = uterum ? 0.05 : smal ? 0.045 : 0.062, D: V4 = [0, Math.min(1, o.y / 8 + 0.1), 0.92, 0.45]
    const L = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, utan = 'z') => (x1 - x0 > 0.005 ? v.lada(P, w.R, Y, w.N, [x0, x1, y0, y1, z0, z1], bage, D, { utan }) : 0)
    const zg = -dj - 0.022, zb = -dj + 0.004, sp = o.sprojs ?? [1, 1], sida = grad ? 'zyY' : 'zyYxX', li = grad ? 'zxX' : 'zyYxX'
    for (let i = 0; i < n; i++) {
      const x0 = -b / 2 + i * g, x1 = x0 + g, a = x0 + (i ? 0.012 : KA * 0.5), e = x1 - (i < n - 1 ? 0.012 : KA * 0.5), nb = dorr && o.slag === 'altandorr' ? 0.2 : BA + 0.02
      const B = i ? BA : BA + KA * 0.5, E = i < n - 1 ? BA : BA + KA * 0.5
      L(a, a + B, 0.02, h - 0.01, zg, zb, sida); L(e - E, e, 0.02, h - 0.01, zg, zb, sida); L(a + B, e - E, 0.02, 0.02 + nb, zg, zb, li); L(a + B, e - E, h - 0.01 - BA - 0.02, h - 0.01, zg, zb, li)
      const gx0 = a + B, gx1 = e - E, gy0 = 0.02 + nb, gy1 = h - 0.03 - BA
      for (let c_ = 1; c_ < sp[0]; c_++) { const x = gx0 + ((gx1 - gx0) * c_) / sp[0]; L(x - 0.013, x + 0.013, gy0, gy1, zg, zg + 0.016, sida) }
      for (let c_ = 1; c_ < sp[1]; c_++) { const y = gy0 + ((gy1 - gy0) * c_) / sp[1]; L(gx0, gx1, y - 0.013, y + 0.013, zg, zg + 0.015, li) }
      this.ruta(P, w, gx0, gx1, gy0, gy1, zg + 0.001, { b, h, ned: dorr ? 0.8 : 0, rum, slag, ljus, gardin })
      // Mörk springa mellan bågarna
      if (i && grad) v.lada(P, w.R, Y, w.N, [x0 - 0.012, x0 + 0.012, 0.02, h - 0.01, zg, zg + 0.008], SVART, D, { utan: 'zyYxX' })
      if (o.slag === 'altandorr' && grad && i === n - 1) v.lada(P, w.R, Y, w.N, [e - 0.075, e - 0.05, 0.96, 1.08, zb, zb + 0.045], farg('#a5a7a8'), [0, 0.2, 0.9, 0.3], { utan: 'z' })
    }
  }
  private rundfonster(w: Vaggram, o: Oppn, P: V3) {
    const n = this.grad ? 20 : 12, R = o.b / 2, v = this.l.vagg, q = (a: number, r: number, z: number) => plus(plus(plus(P, w.R, Math.cos(a) * r), Y, R + Math.sin(a) * r), w.N, z), D: V4 = [0, 0.25, 0.93, 0.5], g = this.l.glas, rum = this.rnd(), f: V3 = [this.ljus(), 0, 0.5]
    const ring = (r0: number, r1: number, z0: number, z1: number, c: V3) => { for (let i = 0; i < n; i++) { const a = ((i - 0.5) / n) * Math.PI * 2, b = ((i + 0.5) / n) * Math.PI * 2, m = (a + b) / 2, ut: V3 = [w.R[0] * Math.cos(m), Math.sin(m), w.R[2] * Math.cos(m)]; v.yta([q(a, r0, z0), q(b, r0, z0), q(b, r1, z1), q(a, r1, z1)], z0 === z1 ? w.N : r0 > r1 - 1e-6 && z0 > z1 ? neg(ut) : ut, w.R, Y, c, D) } }
    const k = 1 / Math.cos(Math.PI / n)
    ring(R * k, R * k + 0.11, 0.032, 0.032, this.k.foder); ring(R * k + 0.11, R * k + 0.11, 0, 0.032, this.k.foder); ring(R * k, R * k, 0.032, -0.06, this.k.foder); ring(R * k - 0.06, R * k, -0.045, -0.045, this.k.bage)
    const i0 = g.p.length / 3
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, p = q(a, R * k - 0.05, -0.06); g.horn(p, w.N, R + Math.cos(a) * R, R + Math.sin(a) * R, f, [o.b, o.h, rum, RUM]) }
    for (let i = 1; i < n - 1; i++) g.i.push(i0, i0 + i, i0 + i + 1)
  }
  private dorr(w: Vaggram, o: Oppn, P: V3) {
    const { grad } = this, v = this.l.vagg, { b, h } = o, c = o.farg ? farg(o.farg, 0.92) : this.k.dorr, dj = 0.07, D: V4 = [0, 0.15, 0.86, 0.42]
    this.foder(w, P, b, h, 0.115, this.k.foder, dj, true)
    const L = (r: R6, q: V3, utan = 'zy', dd = D) => v.lada(P, w.R, Y, w.N, r, q, dd, { utan }), ka = 0.045
    L([-b / 2, -b / 2 + ka, 0.02, h, -dj, -dj + 0.03], this.k.bage, 'zyYx'); L([b / 2 - ka, b / 2, 0.02, h, -dj, -dj + 0.03], this.k.bage, 'zyYX'); L([-b / 2 + ka, b / 2 - ka, h - ka, h, -dj, -dj + 0.03], this.k.bage, 'zxXY')
    v.yta([[-b / 2 + ka, 0.03], [b / 2 - ka, 0.03], [b / 2 - ka, h - ka], [-b / 2 + ka, h - ka]].map(([x, y]) => plus(plus(plus(P, w.R, x), Y, y), w.N, -dj + 0.008)), w.N, w.R, Y, c, D)
    const gb = 0.3, y0 = 1.28, y1 = h - 0.24
    if (grad) {
      // Tre fyllningar under rutan
      for (const y of [0.17, 0.52, 0.87]) L([-b / 2 + 0.17, b / 2 - 0.17, y, y + 0.27, -dj + 0.008, -dj + 0.02], ton(c, 1.05), 'zy')
      for (const [x0, x1, a, e] of [[-gb / 2 - 0.035, -gb / 2, y0 - 0.035, y1 + 0.035], [gb / 2, gb / 2 + 0.035, y0 - 0.035, y1 + 0.035], [-gb / 2, gb / 2, y0 - 0.035, y0], [-gb / 2, gb / 2, y1, y1 + 0.035]]) L([x0, x1, a, e, -dj + 0.008, -dj + 0.024], this.k.bage, 'z')
      const st = farg('#9a9c9e'), hx = b / 2 - ka - 0.075
      L([hx - 0.02, hx + 0.02, 0.96, 1.16, -dj, -dj + 0.018], st, 'z', [0, 0.2, 0.9, 0.28]); L([hx - 0.11, hx + 0.012, 1.05, 1.07, -dj + 0.045, -dj + 0.065], st, '', [0, 0.2, 0.9, 0.28]); L([hx - 0.01, hx + 0.01, 1.05, 1.07, -dj, -dj + 0.05], st, 'z', [0, 0.2, 0.9, 0.28])
    }
    this.ruta(P, w, -gb / 2, gb / 2, y0, y1, -dj + 0.014, { b: gb, h: y1, ned: y0, rum: this.rnd(), slag: MJOLK, ljus: 0.75, gardin: 0 })
  }
  private port(w: Vaggram, o: Oppn, P: V3) {
    const v = this.l.vagg, { b, h } = o, dj = 0.12, c = this.k.port, D: V4 = [0, 0.14, 0.88, 0.42], q = (x: number, y: number, z: number) => plus(plus(plus(P, w.R, x), Y, y), w.N, z), fyra = 4, sh = h / fyra
    this.foder(w, P, b, h, 0.12, this.k.foder, dj, true)
    for (let i = 0; i < fyra; i++) {
      const y0 = i * sh + 0.004, y1 = (i + 1) * sh - 0.004
      v.yta([q(-b / 2, y0 + 0.012, -dj + 0.012), q(b / 2, y0 + 0.012, -dj + 0.012), q(b / 2, y1 - 0.012, -dj + 0.012), q(-b / 2, y1 - 0.012, -dj + 0.012)], w.N, w.R, Y, c, D)
      v.yta([q(-b / 2, y1 - 0.012, -dj + 0.012), q(b / 2, y1 - 0.012, -dj + 0.012), q(b / 2, y1 + 0.004, -dj - 0.004), q(-b / 2, y1 + 0.004, -dj - 0.004)], enhet(plus(w.N, Y)), w.R, Y, c, [0, 0.14, 0.6, 0.45])
      v.yta([q(-b / 2, y0 + 0.012, -dj + 0.012), q(b / 2, y0 + 0.012, -dj + 0.012), q(b / 2, y0 - 0.004, -dj - 0.004), q(-b / 2, y0 - 0.004, -dj - 0.004)], enhet(plus(w.N, NER)), w.R, Y, ton(c, 0.55), [0, 0.14, 0.45, 0.45])
      // Rutmönster i varje sektion
      if (this.grad) for (let j = 0; j < 5; j++) { const x0 = -b / 2 + (b * j) / 5 + 0.06, x1 = -b / 2 + (b * (j + 1)) / 5 - 0.06; v.lada(P, w.R, Y, w.N, [x0, x1, y0 + 0.09, y1 - 0.09, -dj + 0.012, -dj + 0.02], ton(c, 1.02), D, { utan: 'z' }) }
    }
  }
  /** Öppet biluppställningsrum i huset, utan port. */
  private oppetrum(w: Vaggram, o: Oppn, P: V3) {
    const v = this.l.vagg, { b, h } = o, dj = 5.4, q = (x: number, y: number, z: number) => plus(plus(plus(P, w.R, x), Y, y), w.N, z), c = ton(this.k.fasad, 0.5), H = h + 0.08
    this.foder(w, P, b, h, 0.13, this.k.foder, 0.16, true)
    const s = (p: V3[], n: V3, f: V3, a: number, pa = 1) => v.yta(p, n, Math.abs(n[1]) > 0.5 ? w.R : kryss(Y, n), Math.abs(n[1]) > 0.5 ? w.N : Y, f, (e) => { const djup = Math.max(0, prick([P[0] - e[0], P[1] - e[1], P[2] - e[2]], w.N)); return [pa, 0.2, a * (1 - 0.62 * Math.min(1, djup / dj)), 0.8] })
    for (const [z0, z1] of [[-0.16, -2], [-2, -dj]]) {
      s([q(-b / 2, 0, z0), q(-b / 2, 0, z1), q(-b / 2, H, z1), q(-b / 2, H, z0)], w.R, c, 0.7); s([q(b / 2, 0, z0), q(b / 2, 0, z1), q(b / 2, H, z1), q(b / 2, H, z0)], neg(w.R), c, 0.7)
      s([q(-b / 2, H, z0), q(b / 2, H, z0), q(b / 2, H, z1), q(-b / 2, H, z1)], NER, c, 0.55); s([q(-b / 2, 0.03, z0), q(b / 2, 0.03, z0), q(b / 2, 0.03, z1), q(-b / 2, 0.03, z1)], Y, ton(BETONG, 0.6), 0.8, 0)
    }
    s([q(-b / 2, 0, -dj), q(b / 2, 0, -dj), q(b / 2, H, -dj), q(-b / 2, H, -dj)], w.N, c, 0.8)
  }

  /** Vägglampa med sken på väggen och marken. */
  vagglampa(w: Vaggram, s: number, y: number, styrka = 1) {
    this.l.vagg.lada(w.P(s, y), w.R, Y, w.N, [-0.05, 0.05, -0.1, 0.1, 0, 0.09], SVART, [0, 0.3, 0.9, 0.4], { utan: 'z' })
    lampa(this.l, w.P(s, y - 0.03, 0.13), 0.04, VARM, 0)
    const f = this.k.fasad.map((x, i) => Math.max(0.2, x) * Math.sqrt([1, 0.62, 0.3][i] * 0.3 * styrka)) as V3
    sken(this.l, w.P(s, y, 0.045), w.N, 1.1, 1.5, f, 0)
  }

  // ---- Snö ----
  /** Snötäcke på ett takfall: rundade kanter vid gavlar, ojämn nederkant. Valmade fall smalnar av uppåt. */
  snotak(f: Husform) {
    for (const d of f.delar) d.plan.forEach((p) => {
      const g = Math.hypot(p.a, p.b); if (g < 0.01) return
      const x = Math.abs(p.a) > Math.abs(p.b), r = d.r, upp = x ? p.a > 0 : p.b > 0, kant = x ? (upp ? r.x0 : r.x1) : upp ? r.z0 : r.z1, langs = d.langs === 'x' ? !x : x, L0 = d.slag === 'pulpet' ? (x ? r.x1 - r.x0 : r.z1 - r.z0) : (d.langs === 'x' ? r.z1 - r.z0 : r.x1 - r.x0) / 2
      const [a0, a1] = x ? [r.z0, r.z1] : [r.x0, r.x1], P = (a: number): V3 => (x ? [kant, d.fot, a] : [a, d.fot, kant]), e: V3 = x ? [0, 0, 1] : [1, 0, 0], v = enhet([p.a, g * g, p.b]), n = enhet([-p.a, 1, -p.b]), L = L0 * Math.hypot(1, g)
      // Gaveländar som ligger inne i en annan del behöver ingen rundad kant
      const fri = (a: number, s: number) => { const q: P2 = x ? [kant + (upp ? 1 : -1) * L0 * 0.5, a + s * 0.05] : [a + s * 0.05, kant + (upp ? 1 : -1) * L0 * 0.5]; return !f.delar.some((o) => o !== d && q[0] > o.r.x0 && q[0] < o.r.x1 && q[1] > o.r.z0 && q[1] < o.r.z1 && takY(o, q[0], q[1]) > d.fot + (d.nock - d.fot) * 0.5) }
      const in_ = d.valmad ? (langs ? L0 : (a1 - a0) / 2) : 0
      this.snoplatta(P(a0), a1 - a0, e, v, n, L, g, [!d.valmad && fri(a0, -1), !d.valmad && fri(a1, 1)], in_)
    })
  }
  snoplatta(A: V3, w: number, e: V3, v: V3, n: V3, L: number, tan: number, gavel: [boolean, boolean], in_ = 0) {
    const fin = this.grad > 0, U: number[] = [], nat = this.l.sno, kanter = fin ? [0, 0.02, 0.09, 0.2] : [0, 0.05, 0.2], k0 = gavel[0] ? -0.06 : 0, k1 = gavel[1] ? w + 0.06 : w
    kanter.forEach((k) => U.push(k0 + k))
    const m = Math.ceil((w - 0.4) / (fin ? 1.1 : 5)); for (let i = 1; i < m; i++) U.push(k0 + 0.2 + ((k1 - k0 - 0.4) * i) / m)
    ;[...kanter].reverse().forEach((k) => U.push(k1 - k))
    const rader = fin ? [-1, 0, 0.05, 0.25, L * 0.5, L - 0.3, L] : [-1, 0, 0.12, L], b = nat.p.length / 3, W0 = this.W(A), sm = (u: number, r: number) => (in_ ? w / 2 + (u - w / 2) * (1 - (2 * in_ * Math.max(0, r)) / (L * w)) : u)
    const run = (d: number) => { const q = Math.min(1, Math.max(0, d / 0.1)); return Math.sqrt(1 - (1 - q) ** 2) }
    const bas_ = (u: number, r: number): V3 => { const s = this.W(plus(A, e, u)), i = fin ? 0.05 + 0.16 * mjuk(-0.3, 0.7, brus2((s[0] + s[2]) * 0.9, W0[1], 5)) : 0.05; return plus(plus(A, e, sm(u, r)), v, r < 0 ? i - 0.05 : i + r * (1 - i / L)) }
    const lyft = (u: number, r: number, i: number): V3 => {
      const s = this.W(plus(plus(A, e, sm(u, r)), v, Math.max(0, r))), t = 0.13 * (1 + 0.3 * brus2(s[0] / 1.3, s[2] / 1.3, 7)) * (r > L - 0.02 ? 0.55 : 1), g = (gavel[0] ? run(u - k0) : 1) * (gavel[1] ? run(k1 - u) : 1), h = (r < 0 ? 0 : r === 0 ? 0.55 : r < 0.1 ? 0.9 : 1) * t * g + (i === 0 || i === U.length - 1 ? 0 : 0.02)
      return r > L - 0.02 ? [0, h * Math.hypot(1, tan), 0] : [n[0] * h, n[1] * h, n[2] * h]
    }
    const nj = rader.length, q = U.map((u, i) => rader.map((r) => plus(bas_(u, r), lyft(u, r, i)))), fram = this.D(n)
    U.forEach((u, i) => rader.forEach((r, j) => {
      const a = q[Math.min(U.length - 1, i + 1)][j], c = q[Math.max(0, i - 1)][j], d = q[i][Math.min(nj - 1, j + 1)], g = q[i][Math.max(0, j - 1)]
      let nn = kryss([a[0] - c[0], a[1] - c[1], a[2] - c[2]], [d[0] - g[0], d[1] - g[1], d[2] - g[2]]); nn = Math.hypot(...nn) < 1e-6 ? n : enhet(nn); if (prick(nn, n) < 0) nn = neg(nn)
      const p = this.W(plus(bas_(u, r), n, -0.03)), ly = this.D(plus(lyft(u, r, i), n, 0.03))
      nat.horn(p, this.D(nn), u, r, [1, 1, 1], [ly[0], ly[1], ly[2], r < 0.02 ? 0.3 : 0.55 * brus2(p[0] / 1.9, p[2] / 1.9, 11)])
    }))
    const hoger = prick(kryss(this.D(e), this.D(v)), fram) > 0
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < nj - 1; j++) { const p = b + i * nj + j, s = p + nj; hoger ? nat.i.push(p, s, s + 1, p, s + 1, p + 1) : nat.i.push(p, s + 1, s, p, p + 1, s + 1) }
  }
}
export type { Kant, Rekt }
