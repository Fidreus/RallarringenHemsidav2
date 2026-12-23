// Förenklade hus på avstånd. Allt läggs direkt i världens koordinater i några få gemensamma nät.
import { Vector3 } from 'three/webgpu'
import { brus2, dela, enhet, farg, kryss, mjuk, Nat, plus, prick, ton, type V3, type V4 } from '../hus/geo'
import { FODER, MATT as M, OPPNINGAR, oppningsMatris, type Oppning } from '../hus/matt'
import { slump } from '../slump'
import type { HusA, HusR, P2, Plats, Rekt } from './plan'

export class Lager { vagg = new Nat(); tak = new Nat(); glas = new Nat(); lampa = new Nat(); sken = new Nat(); sno = new Nat() }

const RAD = Math.PI / 180, Y: V3 = [0, 1, 0], neg = (a: V3): V3 => [-a[0], -a[1], -a[2]]
export const VIT = farg('#e9e8e3'), BETONG = farg('#8d8c86'), SVART = farg('#1b1c1f')
const VARM: V3 = [1, 0.8, 0.56]
/** Rutans innehåll, se glasmaterialet. */
export const RUM = 0, STAKE = 1, STJARNA = 2, MJOLK = 3, MORK = 4

export interface Takval {
  /** Takets ytterkant, med utsprång. */
  r: Rekt
  langs: 'x' | 'z'
  fot: number
  lutning: number
  /** Vindskivor vid nockens låga och höga ände. */
  gavel?: [boolean, boolean]
  /** Var fotbräda och ränna ska finnas på sidan med låg respektive hög tvärkoordinat. */
  rannor?: ([number, number] | null)[]
  snoNock?: number
}
export interface Farger { fasad: V3; tak: V3; vind: V3; foder: V3; ranna: V3 }

/** Ett hus egen ram med ritverktyg. X åt höger sett från gatan (åt vänster om huset är speglat), Z mot gatan. */
export class Hus {
  readonly rnd: () => number
  /** `langt`: huset står så långt bort att undersidor och runda rännor inte syns. */
  constructor(readonly l: Lager, readonly plats: Plats, readonly fin: boolean, readonly f: Farger, fro: number, readonly langt = false) { this.rnd = slump(fro) }

  W = (p: V3): V3 => { const { o, ex, ez, s } = this.plats, x = p[0] * s; return [o[0] + ex[0] * x + ez[0] * p[2], p[1], o[1] + ex[1] * x + ez[1] * p[2]] }
  D = (d: V3): V3 => { const { ex, ez, s } = this.plats, x = d[0] * s; return [ex[0] * x + ez[0] * d[2], d[1], ex[1] * x + ez[1] * d[2]] }

  lada(o: V3, ex: V3, ey: V3, ez: V3, r: [number, number, number, number, number, number], c: V3, d: V4, utan = '', nat = this.l.vagg) { nat.lada(this.W(o), this.D(ex), this.D(ey), this.D(ez), r, c, d, { utan }) }
  /** Låda längs husets axlar: [x0, x1, y0, y1, z0, z1]. */
  block(r: [number, number, number, number, number, number], c: V3, ao = 0.9, grov = 0.7, utan = 'y') { this.lada([0, 0, 0], [1, 0, 0], Y, [0, 0, 1], r, c, [0, Math.min(1, r[2] / 8), ao, grov], utan) }

  /** Väggyta med stående panel, mörkare nere vid marken och uppe under takfoten. */
  vagg(p: V3[], n: V3, c = this.f.fasad, o: { takfot?: number; panel?: number; sockel?: boolean } = {}) {
    const nw = this.D(n), eu = kryss(Y, nw), t = o.takfot ?? 99, panel = o.panel ?? 1, liggande = panel === 0.5
    const d = (q: V3): V4 => [panel, Math.min(1, q[1] / 8), (0.74 + 0.26 * mjuk(0, 0.5, q[1])) * (1 - 0.42 * mjuk(t - 0.85, t, q[1])), 0.78]
    let rest = p.map(this.W)
    const lagg = (q: V3[], fg: V3, dd: V4 | ((q: V3) => V4)) => { if (q.length > 2) this.l.vagg.yta(q, nw, liggande ? Y : eu, liggande ? eu : Y, fg, dd) }
    if (o.sockel !== false && Math.min(...p.map((q) => q[1])) < 0.05) { const [upp, ner] = dela(rest, (q) => q[1] - M.sockel); lagg(ner, BETONG, [0, 0.01, 0.7, 0.9]); rest = upp }
    for (const h of this.fin ? [0.5, t - 0.85] : [t - 0.7]) { if (h > 20 || rest.length < 3) continue; const [upp, ner] = dela(rest, (q) => q[1] - h); lagg(ner, c, d); rest = upp }
    lagg(rest, c, d)
  }

  /** Vit knut på ett ytterhörn, sx och sz pekar ut från huset. */
  knut(x: number, z: number, sx: number, sz: number, y1: number, y0 = 0.1) {
    const b = 0.13, t = 0.028, c = this.f.foder, d: V4 = [0, 0.4, 0.9, 0.55]
    this.lada([x, 0, z], [sx, 0, 0], Y, [0, 0, sz], [-b, t, y0, y1, 0, t], c, d, this.fin ? 'zyY' : 'zyYxX')
    this.lada([x, 0, z], [0, 0, sz], Y, [sx, 0, 0], [-b, t, y0, y1, 0, t], c, d, this.fin ? 'zyY' : 'zyYxX')
  }

  sadeltak(t: Takval) {
    const { fin, l, f, langt } = this, langsX = t.langs === 'x', a0 = langsX ? t.r.x0 : t.r.z0, a1 = langsX ? t.r.x1 : t.r.z1, c0 = langsX ? t.r.z0 : t.r.x0, c1 = langsX ? t.r.z1 : t.r.x1
    const halv = (c1 - c0) / 2, tan = Math.tan(t.lutning * RAD), cos = Math.cos(t.lutning * RAD), L = halv / cos, nock = t.fot + halv * tan, gavel = t.gavel ?? [true, true], TJ = 0.17
    const P = (a: number, c: number, y: number): V3 => (langsX ? [a, y, c] : [c, y, a]), ea: V3 = langsX ? [1, 0, 0] : [0, 0, 1]
    ;[-1, 1].forEach((s, k) => {
      const kant = s < 0 ? c0 : c1, ut: V3 = langsX ? [0, 0, s] : [s, 0, 0], v: V3 = [-ut[0] * cos, Math.sin(t.lutning * RAD), -ut[2] * cos], n: V3 = [ut[0] * Math.sin(t.lutning * RAD), cos, ut[2] * Math.sin(t.lutning * RAD)]
      const nw = this.D(n), vw = this.D(v), uw = kryss(Y, enhet([nw[0], 0, nw[2]])), hor = [P(a0, kant, t.fot), P(a1, kant, t.fot), P(a1, (c0 + c1) / 2, nock), P(a0, (c0 + c1) / 2, nock)], o = this.W(hor[0])
      // Tegel: uv.v räknas från takfoten, så att raderna börjar där
      const ny: V4 = [1, 0.12, 0.95, 0.86]
      const bitar = fin ? [[0, 0.72], [0.72, 1]] : [[0, 1]]
      for (const [q0, q1] of bitar) {
        const m = (q: number) => (langsX ? [P(a0, kant, t.fot), P(a1, kant, t.fot)] : [P(a0, kant, t.fot), P(a1, kant, t.fot)]).map((p) => plus(p, v, L * q))
        const [A, B] = m(q0), [E, F] = m(q1)
        l.tak.yta([A, B, F, E].map(this.W), nw, uw, vw, f.tak, (p) => { const h = (p[1] - t.fot) / (nock - t.fot); return [1, 0.08 + 0.34 * mjuk(0.7, 1, h), 0.95, ny[3]] }, [0, -prick(o, vw)])
      }
      // Pannornas framkant och undertak
      const u = this.D(ut)
      l.tak.yta([hor[0], hor[1], plus(hor[1], n, -0.05), plus(hor[0], n, -0.05)].map(this.W), neg(vw), uw, nw, ton(f.tak, 0.6), [0, 0.1, 0.8, 0.9])
      l.vagg.yta(hor.map((p) => this.W(plus(p, n, -TJ))), neg(nw), uw, vw, ton(f.vind, 0.9), [0, 0.4, 0.62, 0.7])
      // Fotbräda, inklädd takfot och ränna
      const rn = t.rannor ? t.rannor[k] : [a0 + 0.05, a1 - 0.05]
      if (rn) {
        const [r0, r1] = rn, y = t.fot
        l.vagg.yta([P(r0, kant - s * 0.08, y - 0.1), P(r1, kant - s * 0.08, y - 0.1), P(r1, kant - s * 0.08, y + 0.03), P(r0, kant - s * 0.08, y + 0.03)].map(this.W), u, uw, Y, f.foder, [0, 0.3, 0.75, 0.6])
        l.vagg.yta([P(r0, kant - s * 0.08, y - 0.1), P(r1, kant - s * 0.08, y - 0.1), P(r1, kant - s * 0.95, y - 0.1), P(r0, kant - s * 0.95, y - 0.1)].map(this.W), [0, -1, 0], uw, u, f.foder, [0, 0.3, 0.6, 0.7])
        if (langt) l.vagg.yta([P(r0, kant + s * 0.07, y - 0.12), P(r1, kant + s * 0.07, y - 0.12), P(r1, kant + s * 0.07, y), P(r0, kant + s * 0.07, y)].map(this.W), u, uw, Y, f.ranna, [0, 0.4, 0.95, 0.4])
        else l.vagg.ror([P(r0, kant + s * 0.02, y - 0.06), P(r1, kant + s * 0.02, y - 0.06)].map(this.W), 0.062, fin ? 6 : 4, f.ranna, [0, 0.4, 0.95, 0.4], fin)
      }
      // Vindskivor
      ;[[a0, -1, gavel[0]], [a1, 1, gavel[1]]].forEach(([a, e, finns]) => {
        if (!finns) return
        const g: V3 = [ea[0] * (e as number), 0, ea[2] * (e as number)], A = P(a as number, kant, t.fot), b = (x: number, z0: number, z1: number, tj: number) => {
          const q = (x_: number, y_: number, z_: number) => this.W(plus(plus(plus(A, g, x_), v, y_), n, z_)), D: V4 = [0, 0.5, 0.95, 0.55], gw = this.D(g)
          l.vagg.yta([q(x, -0.04, z0), q(x, L + z0 * tan, z0), q(x, L + z1 * tan, z1), q(x, -0.04, z1)], gw, vw, nw, f.vind, D)
          l.vagg.yta([q(x, -0.04, z1), q(x, L + z1 * tan, z1), q(x - tj, L + z1 * tan, z1), q(x - tj, -0.04, z1)], nw, vw, gw, f.vind, D)
          if (langt) return
          l.vagg.yta([q(x, -0.04, z0), q(x, L + z0 * tan, z0), q(x - tj, L + z0 * tan, z0), q(x - tj, -0.04, z0)], neg(nw), vw, gw, f.vind, [0, 0.5, 0.7, 0.55])
          l.vagg.yta([q(x, -0.04, z0), q(x, -0.04, z1), q(x - tj, -0.04, z1), q(x - tj, -0.04, z0)], neg(vw), gw, nw, f.vind, D)
        }
        if (fin) { b(0.022, -0.21, -0.06, 0.03); b(0.045, -0.09, 0.05, 0.16) } else b(0.035, -0.21, 0.05, 0.16)
      })
      this.snotacke(hor[0], hor[1], v, n, L, tan, gavel)
    })
    // Nockpannor
    const seg = fin ? 5 : 2, R = 0.13, A = P(a0 + (gavel[0] ? 0.02 : 0), (c0 + c1) / 2, nock), B = P(a1 - (gavel[1] ? 0.02 : 0), (c0 + c1) / 2, nock), cr: V3 = langsX ? [0, 0, 1] : [1, 0, 0]
    const rygg = Array.from({ length: seg + 1 }, (_, i) => { const w = -1.45 + (2.9 * i) / seg; return { n: plus([0, Math.cos(w), 0], cr, Math.sin(w)), y: Math.cos(w) * R * 0.95 - 0.02, c: Math.sin(w) * R } })
    const lg = Math.abs(a1 - a0)
    for (let i = 0; i < seg; i++) {
      const p = rygg[i], q = rygg[i + 1], h = (E: V3, r: typeof p) => this.W(plus(plus(E, cr, r.c), Y, r.y)), i0 = l.tak.p.length / 3
      l.tak.yta([h(A, p), h(B, p), h(B, q), h(A, q)], this.D(enhet(plus(p.n, q.n))), this.D(ea), Y, ton(f.tak, 0.94), [0, 0.42, 0.95, 0.86])
      // Mjuka normaler över ryggen
      ;[p, p, q, q].forEach((r, k) => { const w = this.D(r.n); l.tak.n.splice((i0 + k) * 3, 3, ...w) })
    }
    if (fin) for (let k = 1; k < lg / 0.4; k++) { const m = plus(A, enhet([B[0] - A[0], 0, B[2] - A[2]]), k * 0.4), h = (r: (typeof rygg)[0], d: number, e: number) => this.W(plus(plus(plus(m, ea, d), cr, r.c * e), Y, (r.y + 0.02) * e - 0.02)); for (let i = 0; i < seg; i++) l.tak.yta([h(rygg[i], 0, 1.09), h(rygg[i + 1], 0, 1.09), h(rygg[i + 1], 0.035, 1.09), h(rygg[i], 0.035, 1.09)], this.D(enhet(plus(rygg[i].n, rygg[i + 1].n))), this.D(ea), Y, ton(f.tak, 0.75), [0, 0.3, 0.9, 0.86]) }
    return { nock, tan, L }
  }

  /** Tegeltak med ett enda fall mot -X, svarta kantbeslag och plåt upptill. */
  pulttak(r: Rekt, fot: number, lut: number) {
    const { l, f } = this, L = (r.x1 - r.x0) / Math.cos(lut), v: V3 = [Math.cos(lut), Math.sin(lut), 0], n: V3 = [-Math.sin(lut), Math.cos(lut), 0], P = (a: number, b: number, h: number): V3 => plus(plus([r.x0, fot, a], v, b), n, h), nw = this.D(n), vw = this.D(v), uw = kryss(Y, enhet([nw[0], 0, nw[2]])), o = this.W(P(r.z0, 0, 0))
    l.tak.yta([P(r.z0, 0, 0), P(r.z1, 0, 0), P(r.z1, L, 0), P(r.z0, L, 0)].map(this.W), nw, uw, vw, f.tak, [1, 0.2, 0.95, 0.86], [0, -prick(o, vw)])
    l.vagg.yta([P(r.z0, 0, -0.1), P(r.z1, 0, -0.1), P(r.z1, L, -0.1), P(r.z0, L, -0.1)].map(this.W), neg(nw), uw, vw, f.vind, [0, 0.3, 0.6, 0.8])
    const list = (a: V3, ex: V3, ey: V3, l1: number, c = f.vind) => this.lada(a, ex, ey, n, [-0.03, 0.03, 0, l1, -0.12, 0.06], c, [0, 0.3, 0.95, 0.5])
    list(P(r.z0, 0, 0), [0, 0, 1], v, L); list(P(r.z1, 0, 0), [0, 0, 1], v, L); list(P(r.z0, 0, 0), v, [0, 0, 1], r.z1 - r.z0)
    this.lada(P(r.z0, L, 0), v, [0, 0, 1], n, [-0.2, 0.04, 0, r.z1 - r.z0, -0.1, 0.05], farg('#7f8588'), [0, 0.3, 0.95, 0.45])
    this.snotacke(P(r.z0, 0, 0.03), P(r.z1, 0, 0.03), v, n, L, Math.tan(lut), [true, true])
  }

  /** Snöplatta på ett takfall: rundade kanter, ojämn nederkant, tunnare vid nocken. */
  snotacke(A: V3, B: V3, v: V3, n: V3, L: number, tan: number, gavel: [boolean, boolean]) {
    const w = Math.hypot(B[0] - A[0], B[2] - A[2]), e: V3 = [(B[0] - A[0]) / w, 0, (B[2] - A[2]) / w], fin = this.fin, U: number[] = [], nat = this.l.sno
    const kanter = fin ? [0, 0.02, 0.09, 0.2] : [0, 0.05, 0.2], k0 = gavel[0] ? -0.06 : 0, k1 = gavel[1] ? w + 0.06 : w
    kanter.forEach((k) => U.push(k0 + k))
    const m = Math.ceil((w - 0.4) / (fin ? 1.1 : 5)); for (let i = 1; i < m; i++) U.push(k0 + 0.2 + ((k1 - k0 - 0.4) * i) / m)
    ;[...kanter].reverse().forEach((k) => U.push(k1 - k))
    const rader = fin ? [-1, 0, 0.05, 0.25, L * 0.5, L - 0.3, L] : [-1, 0, 0.12, L], b = nat.p.length / 3, W0 = this.W(A)
    const run = (d: number) => { const q = Math.min(1, Math.max(0, d / 0.1)); return Math.sqrt(1 - (1 - q) ** 2) }
    const bas_ = (u: number, r: number): V3 => { const s = this.W(plus(A, e, u)), in_ = fin ? 0.05 + 0.16 * mjuk(-0.3, 0.7, brus2((s[0] + s[2]) * 0.9, W0[1], 5)) : 0.05; return plus(plus(A, e, u), v, r < 0 ? in_ - 0.05 : in_ + r * (1 - in_ / L)) }
    const lyft = (u: number, r: number, i: number): V3 => {
      const s = this.W(plus(plus(A, e, u), v, Math.max(0, r))), t = 0.13 * (1 + 0.3 * brus2(s[0] / 1.3, s[2] / 1.3, 7)) * (r > L - 0.02 ? 0.55 : 1), g = (gavel[0] ? run(u - k0) : 1) * (gavel[1] ? run(k1 - u) : 1), h = (r < 0 ? 0 : r === 0 ? 0.55 : r < 0.1 ? 0.9 : 1) * t * g + (i === 0 || i === U.length - 1 ? 0 : 0.02)
      const p: V3 = [n[0] * h, n[1] * h, n[2] * h]
      if (r > L - 0.02) { p[0] = 0; p[2] = 0; p[1] = h * Math.hypot(1, tan) }
      return p
    }
    const nj = rader.length, topp = U.map((u, i) => rader.map((r) => plus(bas_(u, r), lyft(u, r, i)))), fram = this.D(n)
    U.forEach((u, i) => rader.forEach((r, j) => {
      const q = topp, a = q[Math.min(U.length - 1, i + 1)][j], c = q[Math.max(0, i - 1)][j], d = q[i][Math.min(nj - 1, j + 1)], g = q[i][Math.max(0, j - 1)]
      let nn = enhet(kryss([a[0] - c[0], a[1] - c[1], a[2] - c[2]], [d[0] - g[0], d[1] - g[1], d[2] - g[2]])); if (prick(nn, n) < 0) nn = neg(nn)
      const p = this.W(plus(bas_(u, r), n, -0.03)), ly = this.D(plus(lyft(u, r, i), n, 0.03)), nv = this.D(nn)
      nat.horn(p, nv, u, r, [1, 1, 1], [ly[0], ly[1], ly[2], r < 0.02 ? 0.3 : 0.55 * brus2(p[0] / 1.9, p[2] / 1.9, 11)])
    }))
    const x = this.D(e), y = this.D(v), hoger = prick(kryss(x, y), fram) > 0
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < nj - 1; j++) { const p = b + i * nj + j, q = p + nj; hoger ? nat.i.push(p, q, q + 1, p, q + 1, p + 1) : nat.i.push(p, q + 1, q, p, p + 1, q + 1) }
  }

  /** Fönster ovanpå väggen: foder, karm och en tät ruta med tänkt rum bakom. o = mitt i underkanten på väggens utsida. */
  fonster(o: V3, n: V3, b: number, h: number, v: { luft?: number; sprojs?: [number, number]; foder?: V3; karm?: V3; slag?: number; ljus?: number; gardin?: number; tj?: number } = {}) {
    const { vagg, glas } = this.l, N = this.D(n), R = kryss(Y, N), P = this.W(o), r = this.rnd, foder = v.foder ?? this.f.foder, karm = v.karm ?? VIT, luft = v.luft ?? 1, F = FODER, x0 = -b / 2, d: V4 = [0, Math.min(1, o[1] / 8), 0.95, 0.5]
    const slag = v.slag ?? RUM, rum = r(), ljus = v.ljus ?? (r() < 0.62 ? 0.45 + r() * 0.55 : r() < 0.4 ? 0.12 : 0), gardin = v.gardin ?? (r() < 0.8 ? 0.35 + r() * 0.65 : 0)
    const rk = (x: number, y: number, z: number): V3 => plus(plus(plus(P, R, x), Y, y), N, z)
    const ruta = (a: number, e: number, y0: number, y1: number, z: number) => {
      const f: V3 = [ljus, gardin, r()], D: V4 = [b, h, rum, slag], i0 = glas.p.length / 3
      for (const [x, y] of [[a, y0], [e, y0], [e, y1], [a, y1]]) glas.horn(rk(x + x0, y, z), N, x, y, f, D)
      glas.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
    }
    if (!this.fin) {
      vagg.yta([rk(x0 - F, -F, 0.03), rk(-x0 + F, -F, 0.03), rk(-x0 + F, h + F, 0.03), rk(x0 - F, h + F, 0.03)], N, R, Y, foder, d)
      const k = b / luft
      for (let i = 0; i < luft; i++) ruta(i * k + 0.05, (i + 1) * k - 0.05, 0.05, h - 0.05, 0.055)
      return
    }
    const L = (x: number, y: number, x1: number, y1: number, z: number, c: V3, utan = 'z') => vagg.lada(P, R, Y, N, [x, x1, y, y1, 0, z], c, d, { utan })
    L(x0 - F, -F, x0, h + F, 0.038, foder, 'zyY'); L(-x0, -F, -x0 + F, h + F, 0.038, foder, 'zyY'); L(x0 - F - 0.02, h, -x0 + F + 0.02, h + F + 0.01, 0.046, foder); L(x0, -F, -x0, 0, 0.036, foder, 'zxX')
    vagg.yta([rk(x0 - 0.03, 0.012, 0.012), rk(-x0 + 0.03, 0.012, 0.012), rk(-x0 + 0.03, -0.012, 0.075), rk(x0 - 0.03, -0.012, 0.075)], enhet(plus(Y, N, 0.35)), R, Y, karm, d)
    const g = b / luft, B = 0.075, q = (x: number, y: number, x1: number, y1: number, z = 0.02) => vagg.yta([rk(x, y, z), rk(x1, y, z), rk(x1, y1, z), rk(x, y1, z)], N, R, Y, karm, d)
    for (let i = 0; i < luft; i++) {
      const a = x0 + i * g, e = a + g
      q(a, 0, a + B, h); q(e - B, 0, e, h); q(a + B, 0, e - B, B); q(a + B, h - B, e - B, h)
      const [kol, rad] = v.sprojs ?? [1, 1], sw = (g - 2 * B) / kol, sh = (h - 2 * B) / rad
      for (let c = 1; c < kol; c++) q(a + B + c * sw - 0.014, B, a + B + c * sw + 0.014, h - B, 0.016)
      for (let c = 1; c < rad; c++) q(a + B, B + c * sh - 0.014, e - B, B + c * sh + 0.014, 0.016)
      ruta(a - x0 + B, e - x0 - B, B, h - B, 0.006)
    }
  }

  dorr(o: V3, n: V3, c: V3, b = 0.98, h = 2.05) {
    const N = this.D(n), R = kryss(Y, N), P = this.W(o), F = FODER, d: V4 = [0, 0.12, 0.85, 0.5], L = (r: [number, number, number, number, number, number], q: V3, utan = 'zy') => this.l.vagg.lada(P, R, Y, N, r, q, d, { utan })
    L([-b / 2 - F, -b / 2, 0, h + F, 0, 0.036], this.f.foder); L([b / 2, b / 2 + F, 0, h + F, 0, 0.036], this.f.foder); L([-b / 2, b / 2, h, h + F, 0, 0.036], this.f.foder)
    L([-b / 2, b / 2, 0.03, h, 0, 0.012], c)
    if (this.fin) { for (const y of [0.16, 0.72]) L([-b / 2 + 0.16, b / 2 - 0.16, y, y + 0.46, 0, 0.022], ton(c, 1.08)); L([b / 2 - 0.13, b / 2 - 0.05, 0.98, 1.02, 0, 0.06], farg('#9a9c9e')) }
    const i0 = this.l.glas.p.length / 3, gb = b - 0.34, r = this.rnd(), y0 = 1.32, y1 = h - 0.18
    for (const [x, y] of [[0, 0], [gb, 0], [gb, y1 - y0], [0, y1 - y0]]) this.l.glas.horn(plus(plus(plus(P, R, x - gb / 2), Y, y + y0), N, 0.016), N, x, y, [0.7, 0, r], [gb, y1 - y0, r, MJOLK])
    this.l.glas.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
    this.block2(o, n, [-b / 2 - 0.25, b / 2 + 0.25, 0, 0.12, 0, 0.75])
  }
  /** Betongtrappa framför en dörr. */
  block2(o: V3, n: V3, r: [number, number, number, number, number, number]) { this.l.vagg.lada(this.W([o[0], 0, o[2]]), kryss(Y, this.D(n)), Y, this.D(n), r, BETONG, [0, 0.02, 0.85, 0.9], { utan: 'zy' }) }

  port(o: V3, n: V3, b: number, h: number, c = VIT) {
    const N = this.D(n), R = kryss(Y, N), P = this.W(o), F = FODER, L = (r: [number, number, number, number, number, number]) => this.l.vagg.lada(P, R, Y, N, r, this.f.foder, [0, 0.1, 0.9, 0.5], { utan: 'zy' })
    L([-b / 2 - F, -b / 2, 0, h + F, 0, 0.036]); L([b / 2, b / 2 + F, 0, h + F, 0, 0.036]); L([-b / 2, b / 2, h, h + F, 0, 0.036])
    const q = (x: number, y: number) => plus(plus(plus(P, R, x), Y, y), N, 0.01)
    this.l.vagg.yta([q(-b / 2, 0.02), q(b / 2, 0.02), q(b / 2, h), q(-b / 2, h)], N, Y, R, c, [0.5, 0.15, 0.85, 0.45])
  }

  /** Varmt ljus på husets fasadfärg. */
  belyst(styrka: number): V3 { return this.f.fasad.map((x, i) => Math.max(0.2, x) * Math.sqrt([1, 0.62, 0.3][i] * styrka)) as V3 }

  /** Lampa på vägg med sken omkring. */
  vagglampa(p: V3, n: V3, styrka = 1) {
    this.l.vagg.lada(this.W(p), kryss(Y, this.D(n)), Y, this.D(n), [-0.05, 0.05, -0.1, 0.1, 0, 0.09], SVART, [0, 0.3, 0.9, 0.4], { utan: 'z' })
    lampa(this.l, this.W(plus(plus(p, n, 0.13), Y, -0.03)), 0.04, VARM, 0)
    sken(this.l, this.W(plus(p, n, 0.045)), this.D(n), 1.5, 1.7, this.belyst(0.3 * styrka), 0)
  }

  /** Ljusslinga längs en linje, bara vid jul. */
  slinga(pkt: V3[], avst = 0.22, c: V3 = VARM) {
    for (let k = 1; k < pkt.length; k++) {
      const a = pkt[k - 1], b = pkt[k], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = Math.max(1, Math.round(l / avst))
      for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, h = Math.sin(t * Math.PI * Math.max(1, Math.round(l / 1.4))) ** 2 * 0.05; lampa(this.l, this.W([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - h, a[2] + (b[2] - a[2]) * t]), 0.016, ton(c, 0.7 + this.rnd() * 0.3), 1) }
    }
  }
  skorsten(x: number, z: number, y0: number, y1: number, c: V3, b = 0.32) {
    this.block([x - b, x + b, y0, y1, z - b * 0.85, z + b * 0.85], c, 0.95, 0.55)
    this.block([x - b - 0.05, x + b + 0.05, y1, y1 + 0.07, z - b * 0.85 - 0.05, z + b * 0.85 + 0.05], ton(c, 0.8), 0.95, 0.5, '')
    if (this.fin) this.block([x - b * 0.5, x + b * 0.5, y1 + 0.07, y1 + 0.25, z - b * 0.5, z + b * 0.5], SVART, 0.9, 0.5)
  }
}

/** Ljuspunkt i världens koordinater. */
export function lampa(l: Lager, p: V3, r: number, c: V3, jul: number) {
  const i = l.lampa.p.length / 3
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) l.lampa.horn(p, Y, 0, 0, c, [x, y, r, jul])
  l.lampa.i.push(i, i + 1, i + 2, i, i + 2, i + 3)
}
/** Mjuk ljusfläck mot en yta med normalen n. */
export function sken(l: Lager, p: V3, n: V3, a: number, b: number, c: V3, jul: number) {
  const e = Math.abs(n[1]) > 0.9 ? ([1, 0, 0] as V3) : enhet(kryss(Y, n)), f = kryss(n, e), i = l.sken.p.length / 3
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) l.sken.horn(plus(plus(p, e, x * a), f, y * b), n, x, y, c, [jul, Math.abs(n[1]) > 0.9 ? 1 : 0, 0, 0])
  l.sken.i.push(i, i + 1, i + 2, i, i + 2, i + 3)
}
/** Ljusfläck som följer marken (mark = höjden i lagrets ram), a gånger b meter åt varje håll från p. En plan ruta svävar där tomten sluttar, och skär då genom dem som går där. */
export function marksken(l: Lager, p: V3, a: number, b: number, c: V3, mark: (x: number, z: number) => number) {
  const n = 8, i = l.sken.p.length / 3
  for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) { const s = (u / n) * 2 - 1, t = (v / n) * 2 - 1, x = p[0] + s * a, z = p[2] - t * b; l.sken.horn([x, mark(x, z), z], Y, s, t, c, [0, 1, 0, 0]) }
  for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { const k = i + v * (n + 1) + u; l.sken.i.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1) }
}

/** Vita hus har ofta foder i en annan ton. */
const foderfarg = (fasad: V3, r: number): V3 => (Math.min(...fasad) > 0.8 ? farg(['#e9e8e3', '#aeb0ad', '#7f878b', '#c3bfb3'][Math.floor(r * 4)]) : VIT)

const DORRAR = ['#e6e4de', '#d8d4c8', '#6c2620', '#2c3f4c', '#7d8a80', '#4a3226', '#8b8f93']
const taket = (r: () => number, fro: number): V3 => { const c = farg(['#95594c', '#8f5649', '#99604f', '#864f43'][fro % 4], 0.88 + r() * 0.24); return c }

const vm = new Vector3()
/** Öppningens mitt i underkanten och väggens normal i husramen. */
export function oppningsplats(o: Oppning): { p: V3; n: V3 } {
  const m = oppningsMatris(o), e = m.elements; vm.setFromMatrixPosition(m)
  return { p: [vm.x, vm.y, vm.z], n: [e[8], e[9], e[10]] }
}

const { bredd: B, djup: DJ, takfot: H, takfotUtsprang: UT, gavelUtsprang: Q, skarmtakHojd: S } = M, UB = M.utbygg, FR = M.frontespis, G = M.garage

/** Fasadfärg: starka kulörer dämpas lite, målat trä är aldrig så mättat i dagsljus som på färgkartan. Vita hus får var sin nyans av vitt som har hunnit åldras. */
const fasadfarg = (hex: string, fro: number): V3 => {
  const c = farg(hex), g = Math.sqrt(0.21 * c[0] ** 2 + 0.72 * c[1] ** 2 + 0.07 * c[2] ** 2), m = Math.max(...c) - Math.min(...c), k = m > 0.3 ? 0.2 : 0.04, r = slump(fro * 13 + 5), gul = (r() - 0.35) * 0.05
  const ljus = (Math.min(...c) > 0.88 ? 0.91 : 1) * (m > 0.3 ? 0.94 : 1) * (0.97 + r() * 0.05)
  return c.map((x, i) => (x * (1 - k) + g * k) * ljus * (1 + gul * [0.5, 0.2, -1][i])) as V3
}

/** Det som skiljer grannarna mitt emot från nr 66, avläst i fotona (docs/HUSEN.md). */
const SARDRAG: Record<number, { garage?: 'carport'; dorr?: string; foder?: string; spar?: boolean }> = {
  8: { garage: 'carport', foder: '#dcdbd5' },
  10: { garage: 'carport', dorr: '#1d1e20', foder: '#e4e3de', spar: true },
  14: { foder: '#e6e4da', spar: true }
}

/** Hus typ A i förenklad form, med samma mått och öppningar som nr 66. `bart` = takfärg för ett hus utan slumpade tillägg. */
export function husA(l: Lager, h: HusA, fin: boolean, bart?: string, langt = false) {
  const r = slump(h.nr * 131 + 7), egen = SARDRAG[h.nr] ?? {}, fasad = fasadfarg(h.hex, h.nr), f: Farger = { fasad, tak: bart ? farg(bart) : taket(r, h.nr), vind: VIT, foder: VIT, ranna: bart || r() < 0.7 ? VIT : farg('#5b3a34') }
  const hus = new Hus(l, h.plats, fin, f, h.nr * 77 + 3, langt), tan = Math.tan(M.lutning * RAD), cos = Math.cos(M.lutning * RAD), X: V3 = [1, 0, 0], NX: V3 = [-1, 0, 0], Z: V3 = [0, 0, 1], NZ: V3 = [0, 0, -1]
  const topp = (z: number) => H + tan * Math.min(UT - z, DJ + UT + z) - 0.15 / cos, FZ = UB.djup + FR.utsprang, s = S + 0.06, GT = Math.tan(G.lutning * RAD), gk = -10, gt = (z: number) => G.takfot + GT * Math.min(0.4 - z, z - gk) - 0.15
  // Väggar
  hus.vagg([[UB.bredd, 0, 0], [B, 0, 0], [B, s, 0], [UB.bredd, s, 0]], Z, fasad, { takfot: S })
  hus.vagg([[0, 0, UB.djup], [UB.bredd, 0, UB.djup], [UB.bredd, s, UB.djup], [0, s, UB.djup]], Z, fasad, { takfot: S })
  hus.vagg([[0, 0, 0], [0, 0, UB.djup], [0, s, UB.djup], [0, s, 0]], NX, fasad, { takfot: S })
  hus.vagg([[UB.bredd, 0, 0], [UB.bredd, 0, UB.djup], [UB.bredd, s, UB.djup], [UB.bredd, s, 0]], X, fasad, { takfot: S })
  hus.vagg([[0, 0, -DJ], [B, 0, -DJ], [B, s, -DJ], [0, s, -DJ]], NZ, fasad, { takfot: S })
  for (const [x, n] of [[0, NX], [B, X]] as [number, V3][]) hus.vagg([[x, 0, 0], [x, 0, -DJ], [x, topp(-DJ), -DJ], [x, topp(-DJ / 2), -DJ / 2], [x, topp(0), 0]], n, fasad)
  const gz = UB.djup + 0.02, gl = -UT + 0.09, gh = FR.bredd + UT - 0.09, fy = (x: number) => H + tan * Math.min(x + UT, FR.bredd + UT - x) - 0.15 / cos
  hus.vagg([[gl, S, gz], [gh, S, gz], [gh, Math.max(S, fy(gh)), gz], [FR.bredd / 2, fy(FR.bredd / 2), gz], [gl, Math.max(S, fy(gl)), gz]], Z, fasad)
  // Vågräta lister över gavlarna, i höjd med takfoten och uppe i spetsen
  if (fin && !bart) for (const [x, n] of [[0, -1], [B, 1]]) for (const [y, m] of [[2.42, 0.02], [5.05, DJ / 2 - (M.nock - 5.3) / tan]]) {
    if (n < 0 && y < 3) continue
    hus.block([n > 0 ? x : x - 0.034, n > 0 ? x + 0.034 : x, y, y + 0.12, -DJ + m, -m], f.foder, 0.95, 0.6, n > 0 ? 'x' : 'X')
  }
  hus.knut(0, UB.djup, -1, 1, S); hus.knut(UB.bredd, UB.djup, 1, 1, S); hus.knut(B, 0, 1, 1, S); hus.knut(B, -DJ, 1, -1, S); hus.knut(0, -DJ, -1, -1, S)
  // Skärmtak och stolpe vid entrén
  const d: V4 = [0, 0.3, 0.6, 0.6], P = (p: V3[]) => p.map(hus.W)
  l.vagg.yta(P([[-UT + 0.09, S, 0], [FR.bredd + UT - 0.09, S, 0], [FR.bredd + UT - 0.09, S, FZ - 0.02], [-UT + 0.09, S, FZ - 0.02]]), [0, -1, 0], hus.D(X), hus.D(Z), VIT, d)
  hus.block([M.stolpe.x - 0.07, M.stolpe.x + 0.07, 0.05, S, M.stolpe.z - 0.07, M.stolpe.z + 0.07], bart || r() < 0.6 ? VIT : farg(['#1b1c1f', '#6a3a26', '#7d2a24'][h.nr % 3]))
  if (fin) { hus.block([M.stolpe.x - 0.13, M.stolpe.x + 0.13, 0, 0.14, M.stolpe.z - 0.13, M.stolpe.z + 0.13], BETONG); hus.block([M.stolpe.x - 0.05, M.stolpe.x + 0.05, S - 0.17, S, 0, M.stolpe.z], VIT, 0.7, 0.6, 'Y') }
  // Tak
  hus.sadeltak({ r: { x0: -Q, x1: B + Q, z0: -DJ - UT, z1: UT }, langs: 'x', fot: H, lutning: M.lutning, rannor: [[-Q + 0.03, B + Q - 0.03], [FR.bredd + UT + 0.02, B + Q - 0.03]] })
  hus.sadeltak({ r: { x0: -UT, x1: FR.bredd + UT, z0: FR.nockMoterTak - 0.1, z1: FZ }, langs: 'z', fot: H, lutning: M.lutning, gavel: [false, true], rannor: [[0.3, FZ - 0.04], [0.3, FZ - 0.04]] })
  // Röda plåtar i ränndalarna
  const plat = farg(r() < 0.75 ? '#8f4f4a' : '#4a4a4c'), apex: V3 = [FR.bredd / 2, H + tan * (FR.bredd / 2 + UT), UT - (FR.bredd / 2 + UT)]
  for (const x of [-UT, FR.bredd + UT]) {
    const A: V3 = [x, H, UT], sx = x < 0 ? 1 : -1, up: V3 = [0, 0.045, 0]
    l.vagg.yta(P([A, apex, plus(apex, [-sx * 0.28, 0, 0]), plus(A, [-sx * 0.28, 0, 0])].map((q) => plus(q, up))), hus.D([0, cos, Math.sin(M.lutning * RAD)]), hus.D(X), hus.D(Z), plat, [0, 0.4, 0.8, 0.5])
    l.vagg.yta(P([A, apex, plus(apex, [0, 0, 0.28]), plus(A, [0, 0, 0.28])].map((q) => plus(q, up))), hus.D([-sx * Math.sin(M.lutning * RAD), cos, 0]), hus.D(Z), hus.D(X), ton(plat, 0.9), [0, 0.4, 0.8, 0.5])
  }
  // Garage eller carport
  const g0 = -G.bredd, stangt = (egen.garage ?? h.garage) === 'garage'
  hus.sadeltak({ r: { x0: g0 - 0.3, x1: 0, z0: gk, z1: 0.4 }, langs: 'x', fot: G.takfot, lutning: G.lutning, gavel: [true, false], rannor: [[g0 - 0.25, 0], [g0 - 0.25, -Q - 0.05]] })
  const sida: V3[] = [[g0, 0, gk + 0.4], [g0, 0, 0], [g0, gt(0), 0], [g0, gt(G.nockZ), G.nockZ], [g0, gt(gk + 0.4), gk + 0.4]]
  hus.vagg([[g0, 0, gk + 0.4], [0, 0, gk + 0.4], [0, 2.46, gk + 0.4], [g0, 2.46, gk + 0.4]], NZ, fasad)
  if (stangt) {
    hus.vagg([[g0, 0, 0], [0, 0, 0], [0, 2.46, 0], [g0, 2.46, 0]], Z, fasad, { takfot: 2.4 }); hus.vagg(sida, NX, fasad)
    hus.port([-2.2, 0.02, 0], Z, 2.5, 2.05, r() < 0.75 ? VIT : farg('#7c4a34')); hus.knut(g0, 0, -1, 1, 2.42); hus.knut(g0, gk + 0.4, -1, -1, 2.42)
  } else {
    hus.vagg(sida.map((p) => [p[0], Math.max(2.3, p[1]), p[2]] as V3), NX, fasad, { sockel: false })
    hus.vagg([[g0, 0, -5.2], [0, 0, -5.2], [0, 2.46, -5.2], [g0, 2.46, -5.2]], Z, ton(fasad, 0.7), { takfot: 2.4 })
    hus.vagg([[g0, 0, gk + 0.4], [g0, 0, -5.2], [g0, 2.4, -5.2], [g0, 2.4, gk + 0.4]], NX, fasad)
    for (const z of bart ? [0] : [0, -2.6]) hus.block([g0 - 0.06, g0 + 0.06, 0, 2.4, z - 0.06, z + 0.06], VIT)
  }
  // Fönster och dörr på samma platser som hos nr 66
  const par = r() < 0.5 ? 2 : 1, dc0 = farg(DORRAR[Math.floor(r() * DORRAR.length)]), dc = egen.dorr ? farg(egen.dorr) : dc0, foder0 = foderfarg(fasad, r()), foder = bart ? VIT : egen.foder ? farg(egen.foder) : foder0, delad = r() < 0.4, sprojs: [number, number] | undefined = egen.spar ?? delad ? [1, 2] : undefined, adv = r()
  for (const o of OPPNINGAR) {
    if ((o.vagg === 'garage-syd' && !stangt) || o.slag === 'garageport') continue
    const { p, n } = oppningsplats(o)
    if (o.slag === 'dorr') { hus.dorr([p[0], 0.02, p[2]], n, dc); continue }
    if (h.takkupa && o.id === 'gavel-n-3' && r() < 0.5) continue
    // Adventsljus i ungefär hälften av fönstren mot gatan
    const slag = o.slag === 'sidoljus' ? MJOLK : o.id === 'kok-nord' ? RUM : adv < 0.85 && r() < 0.62 ? (r() < 0.62 ? STAKE : STJARNA) : RUM
    hus.fonster(p, n, o.b, o.h, { luft: o.b > 1.15 && o.id !== 'kok' ? par : o.luft, sprojs, foder, slag })
  }
  // Baksidan: fler fönster och en altandörr, ibland takkupa och altantak
  if (!bart) { hus.fonster([3.2, 0.3, -DJ], NZ, 1.5, 1.85, { luft: 2, foder }); hus.fonster([0.95, 0.9, -DJ], NZ, 1.1, 1.25, { foder }) }
  if (!bart) { hus.fonster([0, 3.5, -4.4], NX, 0.8, 1.2, { foder }); hus.fonster([0, 3.5, -6], NX, 0.8, 1.2, { foder }) }
  if (h.takkupa) {
    const K = { x0: 2.9, x1: 7.1, fot: 4.75, lut: 27, z0: -DJ - 0.35 }, kt = Math.tan(K.lut * RAD), z1 = -DJ - UT + (K.fot - H + (kt * (K.x1 - K.x0)) / 2) / tan
    hus.sadeltak({ r: { x0: K.x0, x1: K.x1, z0: K.z0, z1 }, langs: 'z', fot: K.fot, lutning: K.lut, gavel: [true, false], rannor: [[K.z0 + 0.05, -DJ + 2], [K.z0 + 0.05, -DJ + 2]] })
    const a = K.x0 + 0.35, b = K.x1 - 0.35, zk = -DJ + 0.02, kh = K.fot + kt * 0.35 - 0.16
    hus.vagg([[a, 3, zk], [b, 3, zk], [b, kh, zk], [(a + b) / 2, kh + (kt * (b - a)) / 2, zk], [a, kh, zk]], NZ, fasad)
    for (const [x, n] of [[a, NX], [b, X]] as [number, V3][]) hus.vagg([[x, 3, zk], [x, kh, zk], [x, kh, zk + 2.6]], n, fasad)
    hus.fonster([(a + b) / 2, 3.72, zk], NZ, 1.7, 1.05, { luft: 2, foder })
  }
  if (!bart && r() < 0.55) {
    // Altantak i ljus plast på vita stolpar
    const z0 = -DJ - 3.4, a = 1.4, b = 6.8, D: V4 = [0, 0.3, 0.9, 0.35], c = farg('#d9dcdb')
    l.vagg.yta(P([[a, 2.38, -DJ], [b, 2.38, -DJ], [b, 2.12, z0], [a, 2.12, z0]]), enhet(hus.D([0, 1, -0.08])), hus.D(X), hus.D(Z), c, D)
    l.vagg.yta(P([[a, 2.36, -DJ], [b, 2.36, -DJ], [b, 2.1, z0], [a, 2.1, z0]]), [0, -1, 0], hus.D(X), hus.D(Z), ton(c, 0.8), [0, 0.3, 0.65, 0.5])
    hus.block([a, b, 2.0, 2.12, z0 + 0.05, z0 + 0.12], VIT, 0.9, 0.6, '')
    for (const x of [a + 0.1, (a + b) / 2, b - 0.1]) hus.block([x - 0.05, x + 0.05, 0, 2.02, z0 + 0.04, z0 + 0.14], VIT)
  }
  // Stuprör, huvar, skorsten
  if (fin) {
    const ror = (p: V3[]) => l.vagg.ror(p.map(hus.W), 0.04, 6, f.ranna, [0, 0.3, 0.9, 0.4])
    ror([[B - 0.05, H - 0.1, UT + 0.02], [B - 0.05, H - 0.3, UT - 0.1], [B - 0.05, 2.02, 0.08], [B - 0.05, 0.1, 0.08]])
    ror([[-UT, H - 0.1, 2.5], [-UT + 0.1, H - 0.3, 2.5], [-0.08, 2, 2.56], [-0.08, 0.1, 2.56]])
    for (const [x, z] of [[0.62, -0.82], [0.36, -0.5]]) { const y = H + tan * (UT - z); hus.block([x - 0.09, x + 0.09, y - 0.05, y + 0.26, z - 0.1, z + 0.1], farg('#7d3f38'), 0.95, 0.5); hus.block([x - 0.125, x + 0.125, y + 0.24, y + 0.29, z - 0.14, z + 0.14], farg('#74372f'), 0.95, 0.5, '') }
  }
  if (!bart && r() < 0.6) { const x = 2 + r() * 6, z = -DJ / 2 - 0.9, y = H + tan * (DJ + UT + z); hus.skorsten(x, z, y - 0.4, M.nock + 0.65, farg(r() < 0.6 ? '#232427' : '#7c3a33')) }
  if (h.solceller) solceller(hus, 'x', [1, B - 0.4], H, tan, cos, -DJ - UT, 1, 1.2, 5.6)
  hus.vagglampa([5.98, 1.75, 0], Z)
  if (stangt && r() < 0.7) hus.vagglampa([-0.55, 2.05, 0], Z, 0.8)
  // Ljusslingor hos några
  const jul = bart ? 1 : r()
  if (jul < 0.3) hus.slinga([[-UT, H + 0.02, FZ + 0.08], [FR.bredd / 2, FR.nock - 0.02, FZ + 0.08], [FR.bredd + UT, H + 0.02, FZ + 0.08]])
  else if (jul < 0.5) hus.slinga([[FR.bredd + UT, H - 0.12, UT + 0.09], [B + Q, H - 0.12, UT + 0.09]])
  else if (jul < 0.66) { const p: V3[] = []; for (let k = 0; k <= 26; k++) { const a = k * 0.9; p.push([M.stolpe.x + Math.cos(a) * 0.1, 0.25 + k * 0.08, M.stolpe.z + Math.sin(a) * 0.1]) } hus.slinga(p, 0.1) }
}

function solceller(hus: Hus, langs: 'x' | 'z', [a, b]: [number, number], fot: number, tan: number, cos: number, kant: number, in_: number, v0: number, v1: number) {
  const n = Math.floor((b - a) / 1.06), c = farg('#10131c'), sin = tan * cos, P = (u: number, v: number, h: number): V3 => { const w = kant + in_ * v * cos - in_ * h * sin; return langs === 'x' ? [u, fot + v * sin + h * cos, w] : [w, fot + v * sin + h * cos, u] }
  const m = Math.floor((v1 - v0) / 1.72), nn = hus.D(langs === 'x' ? [0, cos, -in_ * sin] : [-in_ * sin, cos, 0]), eu = hus.D(langs === 'x' ? [1, 0, 0] : [0, 0, 1])
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u = a + i * 1.06, v = v0 + j * 1.72; hus.l.vagg.yta([P(u, v, 0.1), P(u + 1.03, v, 0.1), P(u + 1.03, v + 1.69, 0.1), P(u, v + 1.69, 0.1)].map(hus.W), nn, eu, Y, c, [0, 0.6, 1, 0.12]) }
}

const inne = (p: P2, r: Rekt, m = 0) => p[0] > r.x0 - m && p[0] < r.x1 + m && p[1] > r.z0 - m && p[1] < r.z1 + m

/** Övriga hus: en eller flera rektanglar med egna tak som skär in i varandra. */
export function husR(l: Lager, h: HusR, fin: boolean, langt = false) {
  const r = slump(h.id % 100003), dov = ['#8e2f25', '#c9a552', '#e2ddcf', '#8a8f8d', '#b9a88a', '#7d2c26', '#d9c48c', '#5d6a6c']
  const hex = h.hex ?? (h.slag === 'radhus' ? '#26272b' : h.slag === 'bod' || h.slag === 'garage' ? ['#8e2f25', '#cfcabd', '#3a3d40', '#b5ac9b'][Math.floor(r() * 4)] : dov[Math.floor(r() * dov.length)])
  const fasad = fasadfarg(hex, h.nr ?? h.id), f: Farger = { fasad, tak: h.slag === 'villa' && r() < 0.25 ? farg('#4c4746') : taket(r, h.id), vind: VIT, foder: foderfarg(fasad, r()), ranna: r() < 0.6 ? VIT : farg('#4a3a36') }, hus = new Hus(l, h.plats, fin, f, h.id % 90001, langt)
  const smatt = h.slag === 'bod' || h.slag === 'garage', U = smatt ? 0.3 : 0.55, alla = h.delar.map((d) => ({ x0: d.x0 + U, x1: d.x1 - U, z0: d.z0 + U, z1: d.z1 - U }))
  if (h.slag === 'radhus') { radhus(hus, h, r); return }
  const dorrvagg = h.entre, spr: [number, number] | undefined = r() < 0.35 ? [1, 2] : undefined
  let portar = 0
  h.delar.forEach((d, i) => {
    const k = alla[i], b = d.x1 - d.x0, t = d.z1 - d.z0, langsX = b >= t, kort = Math.min(b, t), stor = h.slag === 'villa' && kort > 6.4 && (i === 0 || kort > 7.4)
    const lut = h.slag === 'B' ? 26 : h.slag === 'C' ? 22 : smatt ? 20 : stor ? 30 : 27, fot = smatt ? 2.15 : stor ? 5.1 : 2.55, tan = Math.tan(lut * RAD), under = 0.15 / Math.cos(lut * RAD)
    if (k.x1 - k.x0 < 1 || k.z1 - k.z0 < 1) return
    hus.sadeltak({ r: d, langs: langsX ? 'x' : 'z', fot, lutning: lut })
    const topp = (x: number, z: number) => fot + tan * (langsX ? Math.min(z - d.z0, d.z1 - z) : Math.min(x - d.x0, d.x1 - x)) - under, mx = (d.x0 + d.x1) / 2, mz = (d.z0 + d.z1) / 2, s = fot - 0.06
    const sidor: { n: V3; a: P2; b: P2 }[] = [{ n: [0, 0, 1], a: [k.x0, k.z1], b: [k.x1, k.z1] }, { n: [0, 0, -1], a: [k.x1, k.z0], b: [k.x0, k.z0] }, { n: [1, 0, 0], a: [k.x1, k.z1], b: [k.x1, k.z0] }, { n: [-1, 0, 0], a: [k.x0, k.z0], b: [k.x0, k.z1] }]
    for (const q of sidor) {
      const gavel = (q.n[0] !== 0) === langsX, p: V3[] = [[q.a[0], 0, q.a[1]], [q.b[0], 0, q.b[1]], [q.b[0], gavel ? topp(...q.b) : s, q.b[1]]]
      if (gavel) p.push(langsX ? [q.a[0], topp(q.a[0], mz), mz] : [mx, topp(mx, q.a[1]), q.a[1]])
      p.push([q.a[0], gavel ? topp(...q.a) : s, q.a[1]])
      hus.vagg(p, q.n, fasad, { takfot: gavel ? undefined : fot })
      const L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), e: P2 = [(q.b[0] - q.a[0]) / L, (q.b[1] - q.a[1]) / L]
      if (h.slag === 'garage') { if (q === sidor[langsX ? 2 : 0] || (L > 7 && q === sidor[0])) for (let x = 1.7; x + 1.5 < L; x += 3) hus.port([q.a[0] + e[0] * x, 0.02, q.a[1] + e[1] * x], q.n, 2.4, 1.95, r() < 0.6 ? VIT : farg('#6f3a2e')); continue }
      if (h.slag === 'bod') { if (q === sidor[0]) hus.dorr([q.a[0] + e[0] * L * 0.5, 0.02, q.a[1] + e[1] * L * 0.5], q.n, ton(fasad, 0.8), 0.9, 1.75); continue }
      // Fönster med ojämna mellanrum, där väggen inte ligger inne i en annan del av huset
      const fri = (x: number, w: number) => [-w, 0, w].every((o) => { const c: P2 = [q.a[0] + e[0] * (x + o) + q.n[0] * 0.3, q.a[1] + e[1] * (x + o) + q.n[2] * 0.3]; return !h.delar.some((v, j) => j !== i && inne(c, v, -0.35)) })
      const dx = dorrvagg ? (dorrvagg[0] - q.a[0]) * e[0] + (dorrvagg[1] - q.a[1]) * e[1] : -9, har = dorrvagg && q.n[2] === 1 && dx > 0.8 && dx < L - 0.8 && Math.abs(dorrvagg[1] - d.z1) < 1.2 && fri(dx, 0.5)
      if (har) { hus.dorr([q.a[0] + e[0] * dx, 0.02, q.a[1] + e[1] * dx], q.n, farg(DORRAR[Math.floor(r() * DORRAR.length)])); hus.vagglampa([q.a[0] + e[0] * (dx + 0.85), 1.8, q.a[1] + e[1] * (dx + 0.85)], q.n) }
      // Fria stycken av väggen, delade av dörren
      const steg = 0.25, bitar: P2[] = []
      let start = -1
      for (let x = 0.25; x <= L; x += steg) {
        const ok = x < L - 0.2 && fri(x, 0.1)
        if (ok && start < 0) start = x
        if (!ok && start >= 0) { if (x - start > 1.5) bitar.push([start, x - steg]); start = -1 }
      }
      for (const y of stor ? [0.85, 3.45] : [0.85]) for (const [b0, b1] of bitar.flatMap((c): P2[] => (har && y < 1 && dx > c[0] - 0.5 && dx < c[1] + 0.5 ? [[c[0], dx - 0.75], [dx + 1.15, c[1]]] : [c]))) {
        let v0 = b0
        if (h.slag === 'B' && q.n[2] === 1 && !portar && b1 - b0 > 3.3) { portar++; const m = q === sidor[0] && b0 < L / 2 ? b0 + 1.65 : b1 - 1.65; hus.port([q.a[0] + e[0] * m, 0.02, q.a[1] + e[1] * m], q.n, 2.5, 2.05); if (m > (b0 + b1) / 2) continue; v0 = m + 1.6 }
        const antal = Math.max(b1 - v0 > 1.6 ? 1 : 0, Math.floor((b1 - v0) / (2.5 + r() * 0.8)))
        for (let j = 0; j < antal; j++) {
          const m = v0 + ((b1 - v0) * (j + 0.5)) / antal + (antal > 1 ? (r() - 0.5) * 0.5 : 0), w = (b1 - v0) / antal > 2.6 && r() < 0.4 ? 1.9 : 1.15
          if (r() < 0.93) hus.fonster([q.a[0] + e[0] * m, y, q.a[1] + e[1] * m], q.n, w, 1.25, { luft: w > 1.5 ? 2 : 1, sprojs: spr, slag: r() < 0.42 ? (r() < 0.7 ? STAKE : STJARNA) : RUM })
        }
      }
      if (gavel && !stor && kort > 9 && fri(L / 2, 0.6)) { const c = L / 2; hus.fonster([q.a[0] + e[0] * c, fot + 0.35, q.a[1] + e[1] * c], q.n, 0.8, 0.8) }
    }
    if (!smatt) for (const [x, z, sx, sz] of [[k.x0, k.z0, -1, -1], [k.x1, k.z0, 1, -1], [k.x0, k.z1, -1, 1], [k.x1, k.z1, 1, 1]]) if (!h.delar.some((v, j) => j !== i && inne([x + sx * 0.1, z + sz * 0.1], v, -0.4))) hus.knut(x, z, sx, sz, s - 0.05)
    if (i === 0 && !smatt) { const nock = fot + (tan * kort) / 2, x = langsX ? mx + (r() - 0.5) * b * 0.4 : mx + 0.7, z = langsX ? mz - 0.7 : mz + (r() - 0.5) * t * 0.4; hus.skorsten(x, z, nock - 0.9, nock + 0.75, farg(r() < 0.6 ? '#232427' : '#7c3a33')) }
  })
  if (r() < 0.3 && !smatt && h.avst < 130) { const k = alla[0], y = 2.4, z = k.z1 + U; hus.slinga([[k.x0, y, z], [k.x1, y, z]], 0.3) }
}

/** Svarta låga radhus med papptak som lutar svagt och en högre mittdel. */
function radhus(hus: Hus, h: HusR, r: () => number) {
  const { l, f } = hus, kantlist = farg('#8f9294'), papp = farg('#5a5d60', 0.85 + r() * 0.3), dorr = farg(['#c79a2a', '#8d2a22', '#d8d5cc', '#c79a2a'][Math.floor(r() * 4)])
  h.delar.forEach((d, i) => {
    const y0 = i ? 2.75 : 3.0, y1 = i ? 2.55 : 2.75, s: V3[] = [[d.x0, y1, d.z0], [d.x1, y1, d.z0], [d.x1, y0, d.z1], [d.x0, y0, d.z1]], n = enhet([0, d.z1 - d.z0, -(y0 - y1)])
    l.vagg.yta(s.map(hus.W), hus.D(n), hus.D([1, 0, 0]), hus.D([0, 0, 1]), papp, [0, 0.4, 0.95, 0.92])
    const sidor: { n: V3; a: V3; b: V3 }[] = [{ n: [0, 0, 1], a: s[3], b: s[2] }, { n: [0, 0, -1], a: s[1], b: s[0] }, { n: [1, 0, 0], a: s[2], b: s[1] }, { n: [-1, 0, 0], a: s[0], b: s[3] }]
    for (const q of sidor) {
      hus.vagg([[q.a[0], 0, q.a[2]], [q.b[0], 0, q.b[2]], q.b, q.a], q.n)
      const o = q.n, L = Math.hypot(q.b[0] - q.a[0], q.b[2] - q.a[2]), e: V3 = [(q.b[0] - q.a[0]) / L, 0, (q.b[2] - q.a[2]) / L]
      l.vagg.yta([plus(q.a, o, 0.06), plus(q.b, o, 0.06), plus(plus(q.b, o, 0.06), Y, -0.22), plus(plus(q.a, o, 0.06), Y, -0.22)].map(hus.W), hus.D(o), hus.D(e), Y, kantlist, [0, 0.4, 0.95, 0.5])
      const fri = (x: number) => { const c: P2 = [q.a[0] + e[0] * x + o[0] * 0.3, q.a[2] + e[2] * x + o[2] * 0.3]; return !h.delar.some((v, j) => j !== i && inne(c, v)) }
      let satt = q !== sidor[0]
      for (let x = 1.2 + r(); x + 0.9 < L; x += 2 + r() * 1.6) {
        if (!fri(x) || !fri(x - 0.7) || !fri(x + 0.7)) continue
        const p: V3 = [q.a[0] + e[0] * x, 0.95, q.a[2] + e[2] * x]
        if (!satt) { hus.dorr([p[0], 0.02, p[2]], o, dorr); hus.vagglampa([p[0] + e[0] * 0.8, 1.8, p[2] + e[2] * 0.8], o); satt = true; continue }
        hus.fonster(p, o, r() < 0.4 ? 1.7 : 1, 1.15, { slag: r() < 0.4 ? (r() < 0.7 ? STAKE : STJARNA) : RUM })
      }
    }
    // Snö på det flata taket
    hus.snotacke(s[3], s[2], enhet([0, y1 - y0, d.z0 - d.z1]), n, Math.hypot(y0 - y1, d.z1 - d.z0), 0, [true, true])
  })
  const d = h.delar[0], b = d.x1 - d.x0, t = d.z1 - d.z0, x0 = d.x0 + b * 0.2, z0 = d.z0 + t * 0.35, x1 = x0 + Math.min(4, b * 0.6), z1 = z0 + Math.min(4, t * 0.4)
  if (r() < 0.7) { for (const [n, p] of [[[0, 0, 1], [[x0, z1], [x1, z1]]], [[0, 0, -1], [[x1, z0], [x0, z0]]], [[1, 0, 0], [[x1, z1], [x1, z0]]], [[-1, 0, 0], [[x0, z0], [x0, z1]]]] as [V3, P2[]][]) hus.vagg([[p[0][0], 2.7, p[0][1]], [p[1][0], 2.7, p[1][1]], [p[1][0], 3.75, p[1][1]], [p[0][0], 3.75, p[0][1]]], n, f.fasad, { sockel: false }); hus.block([x0 - 0.06, x1 + 0.06, 3.72, 3.84, z0 - 0.06, z1 + 0.06], kantlist, 0.95, 0.7, '') }
}
