// Ritar husen av typ B och C ur formen: väggar med hål, takfall som möts i ränndalar, takfötter, vindskivor, nockar, öppningar och snö.
import { brus2, enhet, farg, kryss, mjuk, Nat, plus, prick, ton, type V3, type V4 } from '../../hus/geo'
import { kupa } from '../../hus/pannor'
import { flytta, vagigt } from '../../fjarran'
import { BETONG, lampa, sken, SVART, type Lager } from '../../grannar/enkelhus'
import { slump } from '../../slump'
import type { Op } from '../husA/form'
import { dorr, fonster, port, type Dorrstil, type Rum } from '../husA/oppning'
import { Bygge, DAGSOL, laktsida } from '../husA/verktyg'
import type { P2 } from '../data'
import { takkanter, type Kant } from './fasten'
import { BALK, dela, fria, inom, iPolygon, paVagg, ruta, takY, TJ, utanfor, type Del, type Fack, type Husform, type Oppn, type Plan, type Ram, type Rekt, type Sida, type Vagg } from './form'

/** 0 = lag, 1 = mellan, 2 = hog. */
export type Grad = 0 | 1 | 2
export interface Kulor { fasad: V3; foder: V3; vind: V3; kapa: V3; sockel: V3; tak: V3; ranna: V3; stolpe: V3; dorr: V3; port: V3; bage: V3 }
type R6 = [number, number, number, number, number, number]
const Y: V3 = [0, 1, 0], NER: V3 = [0, -1, 0], neg = (a: V3): V3 => [-a[0], -a[1], -a[2]]
const VARM: V3 = [1, 0.8, 0.56], INNERTAK = 2.42, SOCKEL = 0.2
/** Läktens halva bredd och tjocklek, och listernas. Listerna täcker läkten. */
const LB = 0.0225, LT = 0.024, LIST = 0.036
export const N3: Record<Sida, V3> = { x0: [-1, 0, 0], x1: [1, 0, 0], z0: [0, 0, -1], z1: [0, 0, 1] }

/** Takdelar med plåt eller papp i stället för tegel. */
export type Platar = Record<number, { c: V3; fals?: boolean }>
/** En väggs ram i världen: P(s, y, ut), utåtnormalen N och höger R sett utifrån. */
export interface Vaggram { P: (s: number, y: number, ut?: number) => V3; N: V3; R: V3; /** +1 om s växer åt höger sett utifrån. */ h: number }

export class Rit {
  readonly rnd: () => number
  /** Hur många av husets rum som är tända ikväll. */
  readonly hemma: number
  /** Öppningarna ritas med samma verktyg som husen av typ A. */
  private readonly g: Bygge
  /** Husets egna nät med golvets marknivå på noll. `klar` lägger dem i gruppens. */
  readonly l: Lager
  /** Lockläkt och tegelkupor av geometri. Bakgrunden nöjer sig med materialets. */
  lakt: 'alla' | 'fram' | 'inga'; kupor: 'alla' | 'fram' | 'inga'
  dorrstil: Dorrstil = 'rektangel'
  /** Fodren går som bräder från takfot till sockel, som på längorna vid infarten. */
  helfoder = false
  /** Glesare kupor och nockpannor, för hus en bit från gatan. */
  grov = false
  constructor(private readonly till: Lager & { lakt?: Nat }, readonly ram: Ram, readonly niva: number, readonly grad: Grad, readonly k: Kulor, fro: number) {
    this.rnd = slump(fro); this.hemma = 0.35 + this.rnd() * 0.55; this.lakt = this.kupor = grad ? 'alla' : 'fram'
    this.g = new Bygge([], grad > 1, { fasad: k.fasad, tak: k.tak, vind: k.vind, foder: k.foder, ranna: k.ranna, sockel: k.sockel, vit: k.bage, plat: k.kapa }, fro + 1)
    this.l = this.g.l
  }
  klar() {
    for (const n of ['vagg', 'tak', 'glas', 'lampa', 'sken', 'sno'] as const) {
      const q = this.l[n]
      for (let i = 1; i < q.p.length; i += 3) q.p[i] += this.niva
      // Rummens slumptal hålls litet: glaset gör stora tal av det, och då syns avrundningen mellan bildpunkterna som prickar i gardinerna
      if (n === 'glas') for (let i = 2; i < q.d.length; i += 4) q.d[i] *= 0.02
      if (n === 'tak') flytta(q, this.till.tak, () => new Nat(), this.niva)
      this.till[n].fogaTill(q)
    }
    // Lockläkten för sig, så att den kan hoppas över på håll och i skuggorna
    const q = this.g.lakt
    for (let i = 1; i < q.p.length; i += 3) q.p[i] += this.niva
    ;(this.till.lakt ?? this.till.vagg).fogaTill(q)
  }

  W = (p: V3): V3 => { const { o, ex, ez } = this.ram; return [o[0] + ex[0] * p[0] + ez[0] * p[2], p[1], o[1] + ex[1] * p[0] + ez[1] * p[2]] }
  D = (d: V3): V3 => { const { ex, ez } = this.ram; return [ex[0] * d[0] + ez[0] * d[2], d[1], ex[1] * d[0] + ez[1] * d[2]] }
  /** Låda i husramen, vriden som huset. */
  block(r: R6, c: V3, d: V4 = [0, 0.4, 0.9, 0.6], utan = 'y') { this.l.vagg.lada(this.W([0, 0, 0]), this.D([1, 0, 0]), Y, this.D([0, 0, 1]), r, c, d, { utan }) }
  vaggram(v: Pick<Vagg, 'sida' | 'k'>): Vaggram {
    const n = N3[v.sida], N = this.D(n), h = v.sida === 'z1' || v.sida === 'x0' ? 1 : -1
    return { P: (s, y, ut = 0) => { const [x, z] = paVagg(v, s); return this.W([x + n[0] * ut, y, z + n[2] * ut]) }, N, R: kryss(Y, N), h }
  }

  /** Panelyta ur konvexa bitar i (s, y), mörkare upp under takfoten och nere vid marken. */
  panelyta(w: Vaggram, bitar: P2[][], c: V3, o: { takfot?: number; panel?: number; sockel?: boolean; ut?: number; ao?: number } = {}) {
    const { grad, l } = this, t = o.takfot ?? 99, panel = o.panel ?? 1, ao = o.ao ?? 1
    const d = (q: V3): V4 => { const y = q[1]; return [panel, Math.min(1, Math.max(0, y / 8)), ao * (0.74 + 0.26 * mjuk(0, 0.5, y)) * (1 - 0.42 * mjuk(t - 0.8, t, y)), 0.78] }
    const lagg = (b: P2[], ut: number, fg: V3, dd: V4 | ((q: V3) => V4)) => { if (b.length > 2) l.vagg.yta(b.map((p) => w.P(p[0], p[1], ut)), w.N, panel === 0.5 ? Y : w.R, panel === 0.5 ? w.R : Y, fg, dd) }
    for (const b of bitar) {
      let rest = b
      if (o.sockel !== false && b.some((p) => p[1] < SOCKEL)) { const [upp, ner] = dela(b, (p) => p[1] - SOCKEL); lagg(ner, (o.ut ?? 0) - 0.02, this.k.sockel, [0, 0.03, 0.72, 0.92]); rest = upp }
      for (const h of grad ? [0.55, t - 0.8] : [t - 0.7]) { if (h > 20 || rest.length < 3) continue; const [upp, ner] = dela(rest, (p) => p[1] - h); lagg(ner, o.ut ?? 0, c, d); rest = upp }
      lagg(rest, o.ut ?? 0, c, d)
    }
  }

  /** Vågrät list i en eller flera bitar där väggen finns på höjden y. */
  list(w: Vaggram, bitar: P2[][], y: number, h = 0.14, tj = LIST) {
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
    // Uterummet med plåttak på nr 5 är en vit glasvägg, det på nr 36 har husets panel runt rutorna
    const snick = d.anv === 'uterum' && d.slag === 'pulpet' && v.hal.reduce((q, h) => q + h.b, 0) > (v.s1 - v.s0) * 0.6
    this.panelyta(w, bitar, snick ? this.k.foder : this.k.fasad, { takfot: gavel ? undefined : d.fot - 0.1, panel: snick ? 0 : 1 })
    if (!snick && (this.lakt === 'alla' || (this.lakt === 'fram' && v.sida === 'z1'))) this.laktar(w, v.bitar, v.hal, gavel ? undefined : d.fot - 0.1)
    if (gavel && d.anv !== 'uterum') this.list(w, v.bitar, d.fot + 0.06)
    for (const h of v.hal) this.oppning(w, h, v, d, f)
  }
  /** Lockläkten som geometri, i fas med väggens textur: en var 0,15 m. Den går runt fodren och in bakom listerna. */
  private laktar(w: Vaggram, bitar: P2[][], hal: Oppn[], takfot = 99, sockel = SOCKEL) {
    const nat = this.g.lakt, u0 = prick(w.P(0, 0), w.R), S = bitar.flat().map((p) => p[0]), a0 = Math.min(...S), a1 = Math.max(...S), c = this.k.fasad
    const spann = (s: number) => {
      const ut: P2[] = []
      for (const b of bitar) { const y: number[] = []; b.forEach((p, i) => { const q = b[(i + 1) % b.length]; if (p[0] > s !== q[0] > s) y.push(p[1] + ((q[1] - p[1]) * (s - p[0])) / (q[0] - p[0])) }); if (y.length > 1) ut.push([Math.min(...y), Math.max(...y)]) }
      return ut.sort((a, b) => a[0] - b[0]).reduce((u: P2[], q) => { const z = u[u.length - 1]; if (z && q[0] - z[1] < 0.02) z[1] = Math.max(z[1], q[1]); else u.push([...q]); return u }, [])
    }
    const uu = [u0 + a0 * w.h, u0 + a1 * w.h].sort((a, b) => a - b), D = (q: V3): V4 => [0, Math.min(1, Math.max(0, q[1] / 8)), (0.74 + 0.26 * mjuk(0, 0.5, q[1])) * (1 - 0.42 * mjuk(takfot - 0.8, takfot, q[1])), 0.78]
    for (let k = Math.ceil((uu[0] + 0.06) / 0.15); k * 0.15 < uu[1] - 0.06; k++) {
      const s = (k * 0.15 - u0) * w.h, v1 = spann(s - LB * w.h), v2 = spann(s + LB * w.h)
      let bit = v1.flatMap((p) => v2.map((q): P2 => [Math.max(p[0], q[0], sockel - 0.02), Math.min(p[1], q[1])]))
      for (const h of hal) {
        const F = (h.foderbredd ?? (h.b < 0.45 ? 0.08 : 0.115)) - 0.01, dx = Math.abs(s - h.s)
        if (dx > h.b / 2 + F + LB) continue
        const r = h.b / 2 + F, m = h.y + h.h / 2, z = h.form === 'rund' ? Math.sqrt(Math.max(0, r * r - dx * dx)) : 0, under = z ? m - z : h.y < 0.25 ? -9 : h.y - F, over = z ? m + z : h.y + h.h + F
        bit = bit.flatMap(([a, b]): P2[] => [[a, Math.min(b, under)], [Math.max(a, over), b]])
      }
      const fg = ton(c, 0.97 + 0.1 * Math.abs(Math.sin(k * 7.3)))
      for (const [y0, y1] of bit) if (y1 - y0 > 0.04) {
        const q = (x: number, y: number, z: number) => plus(w.P(s, y, z), w.R, x)
        nat.yta([q(-LB, y0, LT), q(LB, y0, LT), q(LB, y1, LT), q(-LB, y1, LT)], w.N, w.R, Y, fg, D)
        nat.yta([q(LB, y0, 0), q(LB, y0, LT), q(LB, y1, LT), q(LB, y1, 0)], laktsida(w.R, w.N, DAGSOL), w.N, Y, fg, D)
        nat.yta([q(-LB, y0, 0), q(-LB, y0, LT), q(-LB, y1, LT), q(-LB, y1, 0)], laktsida(neg(w.R), w.N, DAGSOL), w.N, Y, fg, D)
      }
    }
  }
  private hal(h: Oppn): ((p: P2) => number)[] {
    const x0 = h.s - h.b / 2, y1 = h.y + h.h
    if (h.form === 'rund') { const n = this.grad > 1 ? 24 : 14, r = h.b / 2, my = h.y + r; return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return (p: P2) => r - (p[0] - h.s) * c - (p[1] - my) * s }) }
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
      // Knuten vid den indragna entrén slutar vid gavelns vågräta list
      const y1 = Math.min(takY(d, x, z) - TJ, d.fot + 0.02 + (d.valmad ? 9 : 0)), b = f.hus.typ === 'C' ? 0.17 : 0.15, t = 0.034, c = this.k.foder, D: V4 = [0, 0.4, 0.9, 0.55], P = this.W([x, 0, z]), X = this.D([i, 0, 0]), Z = this.D([0, 0, j]), utan = this.grad ? 'zyY' : 'zyYxX'
      this.l.vagg.lada(P, X, Y, Z, [-b, t, 0.12, y1, 0, t], c, D, { utan }); this.l.vagg.lada(P, Z, Y, X, [-b, t, 0.12, y1, 0, t], c, D, { utan })
    }
  }

  // ---- Tak ----
  private planyta(p: Plan, b: P2[], ner = 0): V3[] { return b.map((q) => this.W([q[0], p.a * q[0] + p.b * q[1] + p.c - ner, q[1]])) }

  /** Takfallen, klippta mot de andra delarna. `slat` = delar med plåttak. */
  tak(f: Husform, plat: Platar = {}) {
    const { l, k } = this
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
      const D = (q: V3): V4 => { const h = (q[1] - d.fot) / Math.max(0.1, d.nock - d.fot); return [1, 0.08 + 0.34 * mjuk(0.7, 1, h), 0.95, 0.86] }
      for (const b of bitar) if (b.length > 2) {
        if (pl) l.vagg.yta(this.planyta(p, b), n, u, v, pl.c, [0, 0.6, 0.95, pl.fals ? 0.35 : 0.93])
        else if (this.kupor === 'alla' || (this.kupor === 'fram' && p.b < 0.05)) this.tegel(this.planyta(p, b), n, u, v, v0, D)
        else {
          const q = this.planyta(p, b)
          l.tak.yta(q, n, u, v, k.tak, D, [0, v0])
          q.forEach((A, i) => { const B = q[(i + 1) % q.length]; if (Math.max(A[1], B[1]) < d.fot + 0.005) l.tak.yta([A, B, plus(B, n, -0.05), plus(A, n, -0.05)], neg(v), u, n, ton(k.tak, 0.45), [0, 0.1, 0.7, 0.9]) })
        }
        l.vagg.yta(this.planyta(p, b, pl ? 0.06 : TJ), neg(n), u, v, ton(k.vind, 0.9), [0, 0.4, 0.62, 0.7]) // undertaket kastar skuggan
      }
      if (pl?.fals) this.falsar(d, p, pl.c)
    })
  }
  /** Tegel på en konvex bit av ett takfall: kuporna är geometri, pannraderna ligger i materialet. Vid takfoten syns pannornas vågiga framkant. */
  private tegel(b: V3[], n: V3, u: V3, v: V3, v0: number, D: (q: V3) => V4) {
    const c = this.k.tak, q = b.map((p) => [prick(p, u), prick(p, v)] as P2), o = b[0], [U0, V0] = q[0], A = q.map((p) => p[0]), a0 = Math.min(...A), a1 = Math.max(...A)
    if (a1 - a0 < 0.01) return
    const S = [a0, a1, ...A]
    const kanter = S.slice()
    for (let i = Math.floor(a0 / 0.15); i * 0.15 < a1; i++) for (const e of this.grad && !this.grov ? [0, 0.27, 0.73] : [0, 0.5]) { const a = (i + e) * 0.15; if (a > a0 + 0.004 && a < a1 - 0.004) S.push(a) }
    const P = (a: number, e: number, h: number) => plus(plus(plus(o, u, a - U0), v, e - V0), n, h)
    const lagg = (nat: Nat, S: number[], hoj: (a: number) => number) => {
    const us = S.sort((x, y) => x - y).filter((x, i, l) => !i || x - l[i - 1] > 0.003), i0 = nat.p.length / 3, rand: [number, number][] = []
    for (const a of us) {
      const m = Math.min(a1 - 1e-4, Math.max(a0 + 1e-4, a)), y: number[] = []
      q.forEach((p, i) => { const r = q[(i + 1) % q.length]; if (p[0] > m !== r[0] > m) y.push(p[1] + ((r[1] - p[1]) * (m - p[0])) / (r[0] - p[0])) })
      const lo = Math.min(...y), hi = Math.max(...y), h = hoj(a)
      rand.push([lo, h])
      for (const e of [lo, hi]) { const r = P(a, e, 0); nat.horn(P(a, e, h), n, a, e + v0, c, D(r)) }
    }
    for (let i = 0; i < us.length - 1; i++) { const k = i0 + i * 2; nat.i.push(k, k + 2, k + 3, k, k + 3, k + 1) }
    // Framkanten: ljusast upptill, mörkret under pannan nertill
    const F = neg(v), ljus = ton(c, 0.66), mork = ton(c, 0.26), j0 = nat.p.length / 3
    if (!rand.some(([lo]) => lo + v0 < 0.004)) return
    us.forEach((a, i) => { const [lo, h] = rand[i]; nat.horn(P(a, lo, h), F, a, 0, ljus, [0, 0.1, 0.9, 0.9]); nat.horn(P(a, lo + 0.006, -0.05), F, a, 0.05, mork, [0, 0.1, 0.5, 0.9]) })
    for (let i = 0; i < us.length - 1; i++) if (rand[i][0] + v0 < 0.004 && rand[i + 1][0] + v0 < 0.004) { const k = j0 + i * 2; nat.i.push(k, k + 1, k + 3, k, k + 3, k + 2) }
    }
    const fran = this.l.tak.i.length
    lagg(this.l.tak, S, (a) => kupa(((a % 0.3) + 0.3) % 0.3))
    vagigt(this.l.tak, fran, () => new Nat(), (slat) => lagg(slat, kanter, () => 0))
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
    const seg = this.grov && this.grad ? 3 : [2, 4, 6][this.grad], R = 0.13, a = this.W(A), b = this.W(B), d = enhet([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), cr = enhet(kryss(d, Y)), up = kryss(cr, d), L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), t = this.l.tak, c = ton(this.k.tak, 0.94)
    if (L < 0.2) return
    const rygg = Array.from({ length: seg + 1 }, (_, i) => { const w = -1.45 + (2.9 * i) / seg; return { n: plus([up[0] * Math.cos(w), up[1] * Math.cos(w), up[2] * Math.cos(w)], cr, Math.sin(w)), y: Math.cos(w) * R * 0.95 - 0.02, c: Math.sin(w) * R } })
    const Q = (s: number, r: (typeof rygg)[0], e = 1) => plus(plus(plus(a, d, s), cr, r.c * e), up, (r.y + 0.02) * e - 0.02)
    const rad = (s0: number, s1: number, e: number, e1: number, dd: V4, fg: V3) => { for (let i = 0; i < seg; i++) { const p = rygg[i], q = rygg[i + 1], i0 = t.p.length / 3; t.yta([Q(s0, p, e), Q(s1, p, e1), Q(s1, q, e1), Q(s0, q, e)], enhet(plus(p.n, q.n)), d, Y, fg, dd); [p, p, q, q].forEach((r, j) => t.n.splice((i0 + j) * 3, 3, ...r.n)) } }
    // Nocktätning: utan den ser man himlen mellan pannorna och takfallet från gatan
    for (const e of [-1, 1]) t.yta([0, L, L, 0].map((s, i) => plus(plus(plus(a, d, s), cr, e * 0.1), up, i < 2 ? -0.15 : 0.03)), e > 0 ? cr : neg(cr), d, up, ton(this.k.tak, 0.4), [0, 0.2, 0.6, 0.9])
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
      const n: P2 = [A / g, B / g], w = 0.055, e = 0.02, K = (z: P2, s: number): V3 => { const c: P2 = [z[0] + n[0] * s * w, z[1] + n[1] * s * w]; return this.W([c[0], Math.max(y(c), q.a * c[0] + q.b * c[1] + q.c) + e, c[1]]) }, E = T(lo), F = T(hi), up = Y, c = ton(this.k.tak, 0.16)
      for (const s of [-1, 1]) this.l.vagg.yta([K(E, 0), K(F, 0), K(F, s), K(E, s)], up, this.D([r[0], 0, r[1]]), this.D([n[0], 0, n[1]]), c, [0, 0.6, 0.12, 1]) // djupt mellan pannorna: speglar nästan ingen himmel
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
        // Halvrund ränna med öppningen uppåt
        const r = 0.062, m = grad ? 6 : 3, c = (P: V3, i: number, ra: number): V3 => { const w = Math.PI * (i / m); return this.W([P[0] + n[0] * (0.03 - Math.cos(w) * ra), P[1] - 0.045 - Math.sin(w) * ra + y * 0.4, P[2] + n[2] * (0.03 - Math.cos(w) * ra)]) }
        for (let i = 0; i < m; i++) { const w = Math.PI * ((i + 0.5) / m), nn = this.D([-n[0] * Math.cos(w), -Math.sin(w), -n[2] * Math.cos(w)]); v.yta([c(A, i, r), c(B, i, r), c(B, i + 1, r), c(A, i + 1, r)], nn, R, Y, k.ranna, [0, 0.4, 0.95, 0.4]) }
        if (grad) for (let i = 0; i < m; i += 2) { const w = Math.PI * ((i + 1) / m), nn = this.D([n[0] * Math.cos(w), Math.sin(w), n[2] * Math.cos(w)]); v.yta([c(A, i, r - 0.005), c(B, i, r - 0.005), c(B, i + 2, r - 0.005), c(A, i + 2, r - 0.005)], nn, R, Y, ton(k.ranna, 0.5), [0, 0.4, 0.5, 0.8]) }
        for (const [P, s] of [[A, -1], [B, 1]] as [V3, number][]) v.yta(Array.from({ length: m + 1 }, (_, i) => c(P, i, r)), s > 0 ? R : neg(R), N, Y, k.ranna, [0, 0.4, 0.9, 0.4])
      } else {
        const v: V3 = [(B[0] - A[0]) / L, (B[1] - A[1]) / L, (B[2] - A[2]) / L]; let nn = kryss(v, n); if (nn[1] < 0) nn = neg(nn)
        const tan = Math.abs(e.yb - d.nock) < 0.02 && d.slag === 'sadel' ? d.tan : 0, vw = this.D(v), nw = this.D(nn), P = (x: number, y: number, z: number): V3 => this.W(plus(plus(plus(A, n, x), v, y), nn, z)), D: V4 = [0, 0.5, 0.95, 0.55]
        const b = (x: number, z0: number, z1: number, tj: number, c: V3) => {
          l.vagg.yta([P(x, -0.05, z0), P(x, L + z0 * tan, z0), P(x, L + z1 * tan, z1), P(x, -0.05, z1)], N, vw, nw, c, D)
          l.vagg.yta([P(x, -0.05, z1), P(x, L + z1 * tan, z1), P(x - tj, L + z1 * tan, z1), P(x - tj, -0.05, z1)], nw, vw, N, c, D)
          if (grad || c === k.kapa) l.vagg.yta([P(x, -0.05, z0), P(x, L + z0 * tan, z0), P(x - tj, L + z0 * tan, z0), P(x - tj, -0.05, z0)], neg(nw), vw, N, c, [0, 0.5, 0.7, 0.55])
          l.vagg.yta([P(x, -0.05, z0), P(x, -0.05, z1), P(x - tj, -0.05, z1), P(x - tj, -0.05, z0)], neg(vw), N, nw, c, D)
          if (!tan) l.vagg.yta([P(x, L, z0), P(x, L, z1), P(x - tj, L, z1), P(x - tj, L, z0)], vw, N, nw, c, D)
        }
        if (pl) b(0.03, -0.12, 0.03, 0.1, k.vind)
        else { b(0.022, -0.23, -0.02, 0.035, k.vind); if (grad) b(0.036, -0.1, -0.02, 0.02, k.vind); b(0.06, -0.02, 0.045, 0.17, k.kapa) }
      }
    }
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
      if (gavel && this.lakt !== 'inga') this.laktar(w, [yta], [])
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
  oppning(w: Vaggram, o: Oppn, v: Vagg, d: Del, f: Husform) {
    if (o.slag === 'fack') return this.oppetrum(w, o, w.P(o.s, o.y))
    const { g, k } = this, r = this.rnd, uterum = d.anv === 'uterum', forrad = d.anv === 'carport' || d.anv === 'garage', smal = o.b < 0.45, F = o.foderbredd ?? (uterum ? 0.07 : smal ? 0.08 : 0.115)
    // Fodren delar på utrymmet där två öppningar sitter tätt
    const plats = (h: number) => Math.max(0.02, v.hal.reduce((m, q) => { const a = (q.s - o.s) * w.h * h; return q !== o && a > 0 && q.y < o.y + o.h && o.y < q.y + q.h ? Math.min(m, (a - (q.b + o.b) / 2) / 2) : m }, F))
    const op: Op = { vagg: '', slag: o.slag, form: o.form, b: o.b, h: o.h, luft: o.luft, sprojs: o.sprojs, p: w.P(o.s, o.y), n: w.N, F, Fv: plats(-1), Fh: plats(1) }
    if (this.helfoder && !(d.slag === 'sadel' && !d.valmad && (v.sida[0] === 'x') === (d.langs === 'x'))) for (const h of [-1, 1]) {
      const a = h * w.h, B = plats(h), s0 = o.s + a * (o.b / 2), s1 = o.s + a * (o.b / 2 + B), [e0, e1] = s0 < s1 ? [s0, s1] : [s1, s0], topp = d.fot - 0.12
      if (B < 0.05) continue
      if (o.y - F > SOCKEL + 0.1) this.brada(w, e0, e1, SOCKEL - 0.04, o.y - F + 0.01, 0.026, k.foder)
      if (topp > o.y + o.h + F + 0.05) this.brada(w, e0, e1, o.y + o.h + F - 0.01, topp, 0.026, k.foder)
    }
    const golv = o.y < 0.3, rum: Rum = { ljus: forrad ? 0 : uterum ? this.hemma * 0.5 : this.ljus(), gardin: golv || smal ? (r() < 0.4 ? 0.3 : 0) : r() < 0.8 ? 0.35 + r() * 0.65 : 0, fro: r() }
    const foder = o.foder ? farg(o.foder) : k.foder, bage = o.karm ? farg(o.karm) : k.bage
    if (o.slag === 'port') return port(g, op, { foder, farg: k.port, karm: foder }, 'kassett')
    if (o.slag === 'dorr') {
      const c = o.farg ? farg(o.farg, 0.92) : k.dorr, stil = o.slat ? 'slat' : o === f.entre || (f.hus.typ === 'C' && !forrad) ? this.dorrstil : 'slat', n0 = this.l.vagg.p.length / 3
      dorr(g, op, { ...rum, ljus: 0.5 }, { foder, karm: ton(bage, 0.98), farg: c, sockel: farg('#9a9890') }, stil, f.nisch?.del !== d.i && !iNisch(f, o))
      if (stil === 'slat' && o.slat) this.utanSpar(n0, ton(c, 0.55), w.N)
      return
    }
    if (!this.grad && o.gissat && v.sida !== 'z1' && !o.form) return this.enkelt(w, op, rum, foder, bage)
    fonster(g, op, rum, { foder, karm: bage, bleck: ton(k.vind, 0.97), smyg: bage })
  }
  /** Fönster på baksidorna i lag: foder, smyg, karm och rutor utan bågarnas djup. */
  private enkelt(w: Vaggram, o: Op, rum: Rum, foder: V3, bage: V3) {
    const v = this.l.vagg, gl = this.l.glas, x = o.b / 2, h = o.h, golv = o.p[1] < 0.35, D: V4 = [0, Math.min(1, o.p[1] / 8), 0.95, 0.5], P = (a: number, y: number, z: number) => plus(plus(plus(o.p, w.R, a), Y, y), w.N, z), q = (x0: number, x1: number, y0: number, y1: number, z: number, c: V3, d = D) => v.yta([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], w.N, w.R, Y, c, d)
    const l = -x - o.Fv, r = x + o.Fh, ner = golv ? 0 : -o.F, zi = -0.045, S: V4 = [0, 0.3, 0.72, 0.55]
    q(l, -x, ner, h, LIST, foder); q(x, r, ner, h, LIST, foder); q(l - 0.02, r + 0.02, h, h + o.F, LIST + 0.008, foder); if (!golv) q(-x, x, ner, 0, LIST, foder)
    v.yta([P(l - 0.02, h + o.F, 0), P(r + 0.02, h + o.F, 0), P(r + 0.02, h + o.F, LIST + 0.008), P(l - 0.02, h + o.F, LIST + 0.008)], Y, w.R, w.N, foder, D)
    v.yta([P(-x, 0, LIST), P(-x, h, LIST), P(-x, h, zi), P(-x, 0, zi)], w.R, w.N, Y, bage, S); v.yta([P(x, 0, LIST), P(x, h, LIST), P(x, h, zi), P(x, 0, zi)], neg(w.R), w.N, Y, bage, S)
    v.yta([P(-x, 0, LIST + 0.03), P(x, 0, LIST + 0.03), P(x, 0, zi), P(-x, 0, zi)], Y, w.R, w.N, bage, D); v.yta([P(-x, h, LIST), P(x, h, LIST), P(x, h, zi), P(-x, h, zi)], NER, w.R, w.N, bage, S)
    q(-x, x, 0, h, zi, bage)
    const n = o.luft ?? 1, b = o.b / n, t = golv ? 0.1 : 0.075, [kol, rad] = o.sprojs ?? [1, 1], y0 = o.slag === 'altandorr' ? 0.44 : t
    for (let i = 0; i < n; i++) {
      const a = -x + i * b + t, e = a + b - 2 * t, i0 = gl.p.length / 3, slumpen = this.rnd()
      for (const [u, y] of [[a, y0], [e, y0], [e, h - t], [a, h - t]]) gl.horn(P(u, y, zi + 0.004), w.N, u + x, y, [rum.ljus, rum.gardin, slumpen], [o.b, h, rum.fro, 0])
      gl.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
      for (let j = 1; j < kol; j++) { const m = a + ((e - a) * j) / kol; q(m - 0.012, m + 0.012, y0, h - t, zi + 0.012, bage) }
      for (let j = 1; j < rad; j++) { const m = y0 + ((h - t - y0) * j) / rad; q(a, e, m - 0.012, m + 0.012, zi + 0.012, bage) }
    }
  }
  /** Slagdörrar av plåt är helt släta: spåren göms bakom dörrbladet. */
  private utanSpar(fran: number, c: V3, n: V3) {
    const v = this.l.vagg
    for (let i = fran; i < v.p.length / 3; i++) if (c.every((x, j) => Math.abs(x - v.c[i * 3 + j]) < 1e-6)) for (let j = 0; j < 3; j++) v.p[i * 3 + j] -= n[j] * 0.02
  }
  /** Öppet biluppställningsrum i huset, utan port. */
  private oppetrum(w: Vaggram, o: Oppn, P: V3) {
    const v = this.l.vagg, { b, h } = o, dj = 5.4, q = (x: number, y: number, z: number) => plus(plus(plus(P, w.R, x), Y, y), w.N, z), c = ton(this.k.fasad, 0.5), H = h + 0.08
    { const L = (r: R6) => v.lada(P, w.R, Y, w.N, r, this.k.foder, [0, 0.15, 0.95, 0.5], { utan: 'z' }), F = 0.13; L([-b / 2 - F, -b / 2, 0.02, h, -0.16, LIST]); L([b / 2, b / 2 + F, 0.02, h, -0.16, LIST]); L([-b / 2 - F, b / 2 + F, h, h + F, -0.16, LIST + 0.008]) }
    const s = (p: V3[], n: V3, f: V3, a: number, pa = 1) => v.yta(p, n, Math.abs(n[1]) > 0.5 ? w.R : kryss(Y, n), Math.abs(n[1]) > 0.5 ? w.N : Y, f, (e) => { const djup = Math.max(0, prick([P[0] - e[0], P[1] - e[1], P[2] - e[2]], w.N)); return [pa, 0.2, a * (1 - 0.62 * Math.min(1, djup / dj)), 0.8] })
    for (const [z0, z1] of [[-0.16, -2], [-2, -dj]]) {
      s([q(-b / 2, 0, z0), q(-b / 2, 0, z1), q(-b / 2, H, z1), q(-b / 2, H, z0)], w.R, c, 0.7); s([q(b / 2, 0, z0), q(b / 2, 0, z1), q(b / 2, H, z1), q(b / 2, H, z0)], neg(w.R), c, 0.7)
      s([q(-b / 2, H, z0), q(b / 2, H, z0), q(b / 2, H, z1), q(-b / 2, H, z1)], NER, c, 0.55); s([q(-b / 2, 0.03, z0), q(b / 2, 0.03, z0), q(b / 2, 0.03, z1), q(-b / 2, 0.03, z1)], Y, ton(BETONG, 0.6), 0.8, 0)
    }
    s([q(-b / 2, 0, -dj), q(b / 2, 0, -dj), q(b / 2, H, -dj), q(-b / 2, H, -dj)], w.N, c, 0.8)
  }

  /** Skärmvägg rakt ut från fasaden: panel med snedskuren överliggare och en stolpe ytterst. */
  skarm(w: Vaggram, s: number, djup: number) {
    const v = this.l.vagg, c = this.k.foder, H = [2.25, 1.55], P = (ut: number, y: number, e: number) => plus(w.P(s, y, ut), w.R, e), D = (q: V3): V4 => [1, Math.max(0, q[1] / 8), 0.95 * (0.74 + 0.26 * mjuk(0, 0.5, q[1])), 0.78], lut = enhet(plus(w.N, Y, (H[1] - H[0]) / djup)), upp = enhet(kryss(w.R, lut))
    for (const e of [-1, 1]) {
      const n = e > 0 ? w.R : neg(w.R)
      v.yta([P(0, -0.5, e * 0.035), P(djup, -0.5, e * 0.035), P(djup, H[1], e * 0.035), P(0, H[0], e * 0.035)], n, w.N, Y, this.k.fasad, D)
      v.yta([P(0, H[0] - 0.1, e * 0.055), P(djup, H[1] - 0.1, e * 0.055), P(djup, H[1] + 0.02, e * 0.055), P(0, H[0] + 0.02, e * 0.055)], n, w.N, Y, c, [0, 0.25, 0.95, 0.55])
    }
    v.yta([P(0, H[0] + 0.02, -0.055), P(0, H[0] + 0.02, 0.055), P(djup, H[1] + 0.02, 0.055), P(djup, H[1] + 0.02, -0.055)], upp[1] > 0 ? upp : neg(upp), w.R, w.N, c, [0, 0.25, 0.95, 0.55])
    v.lada(w.P(s, 0, djup), w.R, Y, w.N, [-0.055, 0.055, -0.6, H[1] + 0.04, -0.055, 0.055], c, [0, 0.2, 0.92, 0.55], { utan: 'y' })
  }

  /** Vägglykta vid dörren: arm och glas under en skärm, med sken på väggen och marken. */
  vagglampa(w: Vaggram, s: number, y: number, styrka = 1) {
    const p = w.P(s, y), v = this.l.vagg, D: V4 = [0, 0.25, 0.95, 0.4], c = this.ram.o[0] > 0 ? farg('#9da1a2') : SVART, n = this.grad ? 10 : 6
    v.lada(p, w.R, Y, w.N, [-0.04, 0.04, -0.05, 0.08, 0.02, 0.045], c, D, { utan: 'z' }); v.lada(p, w.R, Y, w.N, [-0.012, 0.012, 0.045, 0.07, 0.04, 0.12], c, D, { utan: 'zZ' })
    v.svarv(plus(p, w.N, 0.12), [[0.02, -0.11], [0.045, -0.1], [0.05, 0.03]], n, farg('#f1ead8'), [0, 0.25, 0.95, 0.35]); v.svarv(plus(p, w.N, 0.12), [[0.075, 0.025], [0.07, 0.045], [0.02, 0.085], [0, 0.09]], n, c, D)
    lampa(this.l, w.P(s, y - 0.04, 0.2), 0.045, VARM, 0)
    const f = this.k.fasad.map((x, i) => Math.max(0.2, x) * Math.sqrt([1, 0.62, 0.3][i] * 0.3 * styrka)) as V3
    sken(this.l, w.P(s, y - 0.15, 0.045), w.N, 1.4, 1.6, f, 0); sken(this.l, w.P(s, 0.06, 0.9), Y, 1.3, 1.1, farg('#8a7a5e', 0.35 * styrka), 0)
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
    const m = Math.ceil((w - 0.4) / (fin ? (this.grov ? 2.4 : 1.1) : 5)); for (let i = 1; i < m; i++) U.push(k0 + 0.2 + ((k1 - k0 - 0.4) * i) / m)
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
/** Sitter öppningen i den indragna entrén? Där finns redan ett golv. */
const iNisch = (f: Husform, o: Oppn) => !!f.nisch && o.p[0] > f.nisch.x0 - 0.1 && o.p[0] < f.nisch.x1 + 0.1 && Math.abs(o.p[1] - f.nisch.z0) < 0.1 && o.n[1] > 0.5
export type { Kant, Rekt }
