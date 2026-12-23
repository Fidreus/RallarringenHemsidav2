// Ritverktygen för husen av typ A. Allt byggs i husets egen ram med marken på 0 och flyttas ut i världen när rutorna slås ihop (se index.ts).
import type { Mesh } from 'three/webgpu'
import { Hus, Lager } from '../../grannar/enkelhus'
import { dela, enhet, farg, kryss, linje, minus, mjuk, Nat, plus, prick, ton, utanfor, type V3, type V4 } from '../../hus/geo'
import { ranna as finranna, stupror as finstupror } from '../../hus/lister'
import { kupa, PANNA } from '../../hus/pannor'
import { SOL } from '../../ljus/himmel'
import { solriktning } from '../../plats'
import type { Plats } from '../../grannar/plan'
import type { Op, Tak2 } from './form'

export const Y: V3 = [0, 1, 0], X: V3 = [1, 0, 0], NX: V3 = [-1, 0, 0], Z: V3 = [0, 0, 1], NZ: V3 = [0, 0, -1]
export const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]]
export interface Kulorer { fasad: V3; tak: V3; vind: V3; foder: V3; ranna: V3; sockel: V3; vit: V3; plat: V3 }
/** Ett takfall: A→B längs takfoten åt höger sett utifrån, v uppför, n utåt, L längd uppför. */
export interface Fall { A: V3; B: V3; v: V3; n: V3; L: number; e: V3; W: number; tan: number }

/** Öppningens kontur runt p, motsols sett utifrån. */
export function kontur(o: Pick<Op, 'b' | 'h' | 'form'>, ut = 0, n = 14): [number, number][] {
  const r = o.b / 2 + ut
  if (o.form === 'rund') return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * r, o.h / 2 + Math.sin(a) * (o.h / 2 + ut)] })
  if (o.form) return Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.cos(a) * r, Math.sin(a) * (o.h + ut)] })
  return [[-r, -ut], [r, -ut], [r, o.h + ut], [-r, o.h + ut]]
}

/** Riktningen mot dagens sol i världen, och i ett hus ram. */
export const DAGSOL = solriktning(SOL.dag.azimut, SOL.dag.hojd).toArray() as V3
export const solIRam = ({ ex, ez, s }: Plats): V3 => [(DAGSOL[0] * ex[0] + DAGSOL[2] * ex[1]) * s, DAGSOL[1], DAGSOL[0] * ez[0] + DAGSOL[2] * ez[1]]
/** Normalen på en lockläkts sida, eu = utåt från läkten. Den lutar som en bruten kant, men i släpljus så lite att sidan aldrig blir svart: på håll är den smalare än en bildpunkt och blir lösa streck. */
export function laktsida(eu: V3, n: V3, sol: V3): V3 {
  const mot = prick(n, sol), bort = -prick(eu, sol)
  return enhet(plus(n, eu, mot > 0 && bort > 0 ? Math.min(1.33, (0.55 * mot) / bort) : 1.33))
}
/** Så nära, i meter, måste kameran vara ett av gruppens hus för att lockläkten ska ritas som geometri. */
export const LAKTAVSTAND = { lag: 38, mellan: 45, hog: 60 }
/** Läkten, som ligger efter index `bas`, ritas inte i skuggkartorna: den är tunn som kartans punkter, och i släpljus blir skuggan lösa streck på väggen. */
export function utanLaktskugga(mesh: Mesh, bas: number) {
  const g = mesh.geometry
  let antal = Infinity
  mesh.onBeforeShadow = () => { antal = g.drawRange.count; g.setDrawRange(0, bas) }
  mesh.onAfterShadow = () => g.setDrawRange(0, antal)
}

export interface Vaggval { takfot?: number; lakt?: boolean; sockel?: boolean; panel?: number; hal?: boolean; ao?: number }

export class Bygge {
  readonly l = new Lager()
  /** Lockläkten för sig: den ligger sist i nätet och hoppas över på håll, där den bara flimrar och panelens textur räcker. */
  readonly lakt = new Nat()
  readonly hus: Hus
  /** Mot dagens sol i husets ram. */
  sol: V3 = [0, 0, 0]
  /** Takfall efter namn, för takfönster, huvar och solceller. */
  readonly fall: Record<string, Fall[]> = {}
  constructor(readonly op: Op[], readonly fin: boolean, readonly f: Kulorer, fro: number) {
    this.hus = new Hus(this.l, { o: [0, 0], ex: [1, 0], ez: [0, 1], s: 1 }, fin, { fasad: f.fasad, tak: f.tak, vind: f.vind, foder: f.foder, ranna: f.ranna }, fro)
  }

  lada(o: V3, ex: V3, ey: V3, ez: V3, r: [number, number, number, number, number, number], c: V3, d: V4 = [0, 0.4, 0.95, 0.55], utan = '') { this.l.vagg.lada(o, ex, ey, ez, r, c, d, { utan }) }
  /** Låda längs husets axlar: x0 x1 y0 y1 z0 z1. */
  block(r: [number, number, number, number, number, number], c: V3, ao = 0.92, grov = 0.6, utan = 'y') { this.lada([0, 0, 0], X, Y, Z, r, c, [0, Math.min(1, Math.max(0, r[3]) / 8), ao, grov], utan) }
  /** Kör ett verktyg som ritar för husets plåtmaterial (råhet, metall, ljus, snö) och gör om talen till väggens (panel, höjd, ljus, råhet). `matt` = minsta råhet. */
  plat(rita: (n: Nat) => void, matt = 0) {
    const n = new Nat()
    rita(n)
    for (let k = 0; k < n.p.length / 3; k++) { const g = n.d[k * 4], ao = n.d[k * 4 + 2]; n.d[k * 4] = 0; n.d[k * 4 + 1] = Math.min(1, Math.max(0.1, n.p[k * 3 + 1] / 8)); n.d[k * 4 + 2] = ao; n.d[k * 4 + 3] = Math.max(matt, g) }
    this.l.vagg.fogaTill(n)
  }

  /** Väggyta med hål för öppningarna, stående lockpanel med läkt av geometri, och sockel ner i marken. */
  vagg(p: V3[], n: V3, c: V3, o: Vaggval = {}) {
    const eu = kryss(Y, n), nat = this.l.vagg, t = o.takfot ?? 99, panel = o.panel ?? 1, dn = prick(p[0], n), pol = p.map((q) => [prick(q, eu), q[1]] as [number, number])
    const rum = (u: number, y: number, z = 0): V3 => plus([eu[0] * u, y, eu[2] * u], n, dn + z), u0 = Math.min(...pol.map((q) => q[0])), u1 = Math.max(...pol.map((q) => q[0])), y0 = Math.min(...pol.map((q) => q[1]))
    const ops = o.hal === false ? [] : this.op.filter((q) => prick(q.n, n) > 0.99 && Math.abs(prick(minus(q.p, p[0]), n)) < 0.06).map((q) => ({ q, u: prick(q.p, eu) })).filter((q) => q.u > u0 && q.u < u1)
    const d = (q: number[]): V4 => [panel, Math.min(1, Math.max(0, q[1]) / 8), (o.ao ?? 1) * (0.74 + 0.26 * mjuk(0, 0.5, q[1])) * (1 - 0.42 * mjuk(t - 0.85, t, q[1])), 0.78]
    const har = o.sockel !== false && y0 < 0.05
    let bitar = [pol as number[][]]
    if (har) {
      const [upp, ner] = dela(bitar[0], (q) => q[1] - 0.15)
      bitar = [upp]
      let s: number[][][] = [ner.map((q) => [q[0], q[1] < 0.05 ? -0.65 : 0.16])]
      for (const { q, u } of ops) if (q.p[1] < 0.15) s = s.flatMap((b) => utanfor(b, [(h) => h[0] - u + q.b / 2, (h) => u + q.b / 2 - h[0], (h) => h[1] - q.p[1]]))
      for (const b of s) if (b.length > 2) nat.yta(b.map((q) => rum(q[0], q[1], -0.022)), n, eu, Y, this.f.sockel, (q) => [0, 0.005, 0.55 + 0.35 * mjuk(-0.1, 0.16, q[1]), 0.92])
    }
    for (const { q, u } of ops) {
      const k = kontur(q).map(([x, y]) => [x + u, y + q.p[1]] as [number, number]), hp = k.map((a, i) => linje(a, k[(i + 1) % k.length]))
      bitar = bitar.flatMap((b) => utanfor(b, hp.map((h) => (e: number[]) => h[0] * e[0] + h[1] * e[1] + h[2])))
    }
    for (const h of t < 20 ? [0.5, t - 0.85] : [0.5]) bitar = bitar.flatMap((b) => dela(b, (q) => q[1] - h).filter((x) => x.length > 2))
    for (const b of bitar) if (b.length > 2) nat.yta(b.map((q) => rum(q[0], q[1])), n, eu, Y, c, (q) => d([0, q[1]]))
    if (!o.lakt) return
    // Lockläkten ligger i fas med väggens textur: en var 0,15 m
    const w = 0.0225, tj = 0.024, kant = (u: number) => {
      const ys: number[] = []
      pol.forEach((a, i) => { const b = pol[(i + 1) % pol.length]; if ((a[0] - u) * (b[0] - u) <= 0 && Math.abs(a[0] - b[0]) > 1e-6) ys.push(a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0])) })
      return ys.length > 1 ? [Math.min(...ys), Math.max(...ys)] : null
    }
    for (let k = Math.ceil((u0 + 0.06) / 0.15); k * 0.15 < u1 - 0.06; k++) {
      const u = k * 0.15, a = kant(u - w), b = kant(u + w)
      if (!a || !b) continue
      let bit: [number, number][] = [[Math.max(a[0], b[0], har ? 0.13 : -9), Math.min(a[1], b[1])]]
      for (const { q, u: m } of ops) {
        const r = u - m
        if (r < -q.b / 2 - q.Fv - w * 0.6 || r > q.b / 2 + q.Fh + w * 0.6) continue
        const under = q.p[1] < 0.2 ? -1 : q.p[1] - q.F, over = q.p[1] + q.h + q.F
        bit = bit.flatMap(([s, e]) => [[s, Math.min(e, under)], [Math.max(s, over), e]] as [number, number][]).filter(([s, e]) => e - s > 0.03)
      }
      const f = ton(c, 0.97 + 0.1 * Math.abs(Math.sin(k * 7.3)))
      for (const [s, e] of bit) {
        const D = (y: number): V4 => { const q = d([0, y]); return [0, q[1], q[2], q[3]] }, r = (z: number, y: number, x: number) => rum(u + x, y, z), k = this.lakt
        k.yta([r(tj, s, -w), r(tj, s, w), r(tj, e, w), r(tj, e, -w)], n, eu, Y, f, (q) => D(q[1]))
        k.yta([r(0, s, w), r(tj, s, w), r(tj, e, w), r(0, e, w)], laktsida(eu, n, this.sol), n, Y, f, (q) => D(q[1]))
        k.yta([r(0, s, -w), r(tj, s, -w), r(tj, e, -w), r(0, e, -w)], laktsida(neg(eu), n, this.sol), n, Y, f, (q) => D(q[1]))
      }
    }
  }

  /** Knutbrädor på ett ytterhörn, sx och sz pekar ut från huset. */
  knut(x: number, z: number, sx: number, sz: number, y1: number, b = 0.13, y0 = 0.12, c = this.f.foder) {
    const t = 0.034, d: V4 = [0, 0.4, 0.9, 0.55]
    this.lada([x, 0, z], [sx, 0, 0], Y, [0, 0, sz], [-b, t, y0, y1, 0, t], c, d, 'zY'); this.lada([x, 0, z], [0, 0, sz], Y, [sx, 0, 0], [-b, t, y0, y1, 0, t], c, d, 'zYX')
  }

  /** Vågrät list på en vägg från a till b (punkter på väggens utsida), med vattenavledande överkant. */
  list(a: V3, b: V3, n: V3, y0: number, y1: number, c: V3, tj = 0.036) {
    const m = minus(b, a), L = Math.hypot(m[0], m[2]), e: V3 = [m[0] / L, 0, m[2] / L]
    this.lada([a[0], 0, a[2]], e, Y, n, [0, L, y0, y1, 0, tj], c, [0, 0.4, 0.95, 0.55], 'z')
  }

  /** Tegel på ett takfall: vågor av geometri från takfoten till nocken, pannraderna i materialet. `start` = hur långt uppför pannorna börjar där ett annat tak går över, `slut` = var de slutar mot en valm. */
  tegel(t: Fall, c: V3, o: { start?: (u: number) => number; slut?: (u: number) => number; patina?: number; glest?: boolean } = {}) {
    const { A, v, n, L, e, W } = t, nat = this.l.tak, s = this.fin ? [0, 0.17, 0.5, 0.83] : o.glest ? [0, 0.5] : [0, 0.27, 0.73], us: number[] = [0], pat = o.patina ?? 0.08
    for (let k = 0; k * 0.15 < W; k++) for (const q of s) { const u = (k + q) * 0.15; if (u > 0.004 && u < W - 0.004) us.push(u) }
    us.push(W)
    const P = (u: number, w: number, h: number): V3 => plus(plus(plus(A, e, u), v, w), n, h), hu = us.map((u) => kupa(u % 0.3)), v0 = us.map((u) => Math.max(0, o.start?.(u) ?? 0)), v1 = us.map((u) => Math.max(0, o.slut?.(u) ?? L)), D = (w: number): V4 => [1, pat + 0.32 * mjuk(0.72, 1, w / L), 0.96, 0.86]
    // Varje remsa börjar en pannas tjocklek ovanför den under
    const remsa = (a: number, b: number, lyft: number) => {
      const i0 = nat.p.length / 3, m = us.map((_, i) => Math.min(b, Math.max(a, v0[i]))), t = us.map((_, i) => Math.min(b, Math.max(m[i], v1[i])))
      us.forEach((u, i) => { nat.horn(P(u, m[i], hu[i] + lyft * (1 - (m[i] - a) / (b - a))), n, u, m[i], c, D(m[i])); nat.horn(P(u, t[i], hu[i] + lyft * (1 - (t[i] - a) / (b - a))), n, u, t[i], c, D(t[i])) })
      for (let i = 0; i < us.length - 1; i++) if (t[i] - m[i] > 0.001 || t[i + 1] - m[i + 1] > 0.001) { const q = i0 + i * 2; nat.i.push(q, q + 2, q + 3, q, q + 3, q + 1) }
      // Framkanten med mörkret under
      const f = neg(v), k0 = ton(c, 0.62), k1 = ton(c, 0.3)
      for (let i = 0; i < us.length - 1; i++) {
        if (Math.max(m[i], m[i + 1]) > a + 0.001 || Math.max(t[i], t[i + 1]) < a + 0.001) continue
        const j = nat.p.length / 3
        for (const q of [i, i + 1]) { nat.horn(P(us[q], a, hu[q] + lyft), f, us[q], 0, k0, [0, 0.1, 0.9, 0.9]); nat.horn(P(us[q], a + 0.004, hu[q] + lyft - 0.03), f, us[q], 0.03, k1, [0, 0.1, 0.5, 0.9]) }
        nat.i.push(j, j + 1, j + 3, j, j + 3, j + 2)
      }
    }
    const R = this.fin ? 2 : 0
    for (let r = 0; r < R; r++) remsa(r * PANNA.langd, (r + 1) * PANNA.langd, PANNA.tjock)
    remsa(R * PANNA.langd, L, R ? PANNA.tjock * 0.6 : 0)
  }

  /** Snö på en liten yta med valfri form: tjock på mitten, rundad mot kanterna. */
  snoyta(p: V3[], n: V3, tj = 0.1) {
    const nat = this.l.sno, i0 = nat.p.length / 3, k = p.length, m = p.reduce((s, q) => plus(s, q, 1 / k), [0, 0, 0] as V3)
    for (const [r, h] of [[1.03, 0.02], [0.985, tj * 0.65], [0.9, tj]]) for (const q of p) { const a = plus(m, minus(q, m), r), ut = enhet(minus(q, m)); nat.horn(plus(a, n, -0.03), enhet(plus(n, ut, r > 0.95 ? 1 : 0.15)), a[0], a[2], [1, 1, 1], [n[0] * (h + 0.03), n[1] * (h + 0.03), n[2] * (h + 0.03), 0.3]) }
    const tri = (a: number, b: number, c: number) => nat.i.push(i0 + a, i0 + b, i0 + c)
    for (let j = 0; j < 2; j++) for (let i = 0; i < k; i++) { const a = j * k + i, b = j * k + ((i + 1) % k); tri(a, b, b + k); tri(a, b + k, a + k) }
    for (let i = 1; i < k - 1; i++) tri(2 * k, 2 * k + i, 2 * k + i + 1)
  }

  /** Nockpannor från a till b, som överlappar varandra, och ett tätband ner mot pannorna på båda sidor. tan = takets lutning under. */
  nock(a: V3, b: V3, sida: V3, c: V3, tan = 0.45) {
    const m = minus(b, a), L = Math.hypot(...m), d = enhet(m), antal = Math.max(1, Math.round(L / 0.4)), l = L / antal, seg = this.fin ? 6 : 4, R = 0.128, nat = this.l.tak, max = 1.6
    const ring = (s: number, r: number, i: number): V3 => { const w = -max + (2 * max * i) / seg; return plus(plus(plus(a, d, s), sida, Math.sin(w) * r), Y, Math.cos(w) * r * 0.92 - 0.025) }, nn = (i: number): V3 => { const w = -max + (2 * max * i) / seg; return enhet(plus([0, Math.cos(w), 0], sida, Math.sin(w))) }
    const ny = kryss(sida, d)[1] > 0
    for (const k of [-1, 1]) { const q = (E: V3, r: number, y: number): V3 => plus(plus(E, sida, k * r), Y, y); nat.yta([q(a, 0.105, 0.03), q(b, 0.105, 0.03), q(b, 0.16, -tan * 0.16), q(a, 0.16, -tan * 0.16)], enhet(plus([0, 0.6, 0], sida, k)), d, Y, ton(c, 0.55), [0, 0.2, 0.7, 0.9]) }
    for (const [E, u] of [[0, -1], [L + 0.02, 1]]) nat.yta(Array.from({ length: seg + 1 }, (_, i) => ring(E, R - 0.004, i)), plus([0, 0, 0], d, u), sida, Y, ton(c, 0.6), [0, 0.3, 0.8, 0.9])
    for (let k = 0; k < antal; k++) {
      const s = k * l, f = ton(c, 0.86 + 0.2 * Math.abs(Math.sin(k * 5.7 + a[0]))), lav = 0.36 + 0.14 * Math.sin(k * 2.3 + a[2]), i0 = nat.p.length / 3
      for (const [q, r, nl] of [[0, R - 0.022, 1], [0, R + 0.008, 1], [0, R + 0.008, 0], [l + 0.02, R - 0.006, 0]] as const) for (let i = 0; i <= seg; i++) nat.horn(ring(s + q, r, i), nl ? neg(d) : nn(i), s + q, (i / seg) * 0.4, nl ? ton(f, 0.82) : f, [0, lav, 0.95, 0.86])
      for (const j of [0, 2]) for (let i = 0; i < seg; i++) { const q = i0 + j * (seg + 1) + i, w = q + seg + 1; ny ? nat.i.push(q, w + 1, w, q, q + 1, w + 1) : nat.i.push(q, w, w + 1, q, w + 1, q + 1) }
    }
  }

  /** Halvrund hängränna. a och b är överkantens mittlinje. */
  ranna(a: V3, b: V3, ut: V3, c = this.f.ranna) {
    if (this.fin) { this.plat((n) => finranna(n, a, b, ut, c, { seg: 6 })); return }
    const R = 0.0625, seg = 5, d = enhet(minus(b, a)), nat = this.l.vagg, D: V4 = [0, 0.3, 0.95, 0.4], q = (i: number, k: number, E: V3): V3 => { const w = Math.PI * (1 + i / seg); return plus(plus(E, ut, Math.cos(w) * R * k), Y, Math.sin(w) * R * k + 0.01) }
    for (let i = 0; i < seg; i++) { const w = Math.PI * (1 + (i + 0.5) / seg), nn: V3 = plus([0, Math.sin(w), 0], ut, Math.cos(w)); if (i) nat.yta([q(i, 1, a), q(i, 1, b), q(i + 1, 1, b), q(i + 1, 1, a)], nn, d, Y, c, D); if (i < 4 && i) nat.yta([q(i, 0.92, a), q(i, 0.92, b), q(i + 1, 0.92, b), q(i + 1, 0.92, a)], neg(nn), d, Y, c, [0, 0.3, 0.45, 0.8]) }
    nat.yta([q(seg, 0.9, a), q(seg, 0.9, b), q(seg, 1.08, b), q(seg, 1.08, a)], Y, d, ut, c, D)
    for (const [E, s] of [[a, -1], [b, 1]] as [V3, number][]) nat.yta(Array.from({ length: seg + 1 }, (_, i) => q(i, 1, E)), [d[0] * s, 0, d[2] * s], ut, Y, c, D)
  }

  /** Stuprör från rännan (topp) in till väggen och ner till marken. */
  stupror(topp: V3, vagg: V3, fram: V3, c = this.f.ranna) {
    if (this.fin) { this.plat((n) => finstupror(n, topp, vagg, [topp[1] - 0.12, topp[1] - 0.42], fram, c, 7)); return }
    const r = 0.041, D: V4 = [0, 0.2, 0.95, 0.4], g: V3[] = [topp, [topp[0], topp[1] - 0.12, topp[2]], [vagg[0], topp[1] - 0.42, vagg[2]], [vagg[0], 0.22, vagg[2]], plus([vagg[0], 0.08, vagg[2]], fram, 0.14)]
    this.l.vagg.ror(g, r, 5, c, D)
  }

  /**
   * Sadeltak. langs = nockens riktning. gavel = vindskivor i låg och hög ände. ranna = var hängrännan går på sidan med låg och hög tvärkoordinat, null = ingen.
   * over = höjden på ett annat tak: där det ligger högre börjar pannorna först vid skärningen. hal = trekanten (x, z) som ett annat tak täcker på sidan med hög tvärkoordinat.
   * vind = hur långt upp vindskivan börjar i låg och hög ände på varje sida.
   */
  sadel(t: Tak2, langs: 'x' | 'z', namn: string, o: { c?: V3; gavel?: [boolean, boolean]; ranna?: ([number, number] | null)[]; over?: (p: V3) => number; hal?: [number, number][]; glest?: boolean[]; vind?: [number, number][]; sno?: boolean; skiva?: V3; patina?: number; vindfarg?: V3; soffit?: number } = {}) {
    const { l, f } = this, lx = langs === 'x', a0 = lx ? t.x0 : t.z0, a1 = lx ? t.x1 : t.z1, ck = lx ? [t.z0, t.z1] : [t.x0, t.x1], gavel = o.gavel ?? [true, true], c = o.c ?? f.tak, vind = o.vindfarg ?? f.vind, TJ = 0.17
    const P = (a: number, k: number, y: number): V3 => (lx ? [a, y, k] : [k, y, a]), fallen: Fall[] = []
    ck.forEach((kant, i) => {
      const s = i ? 1 : -1, ut: V3 = lx ? [0, 0, s] : [s, 0, 0], bredd = Math.abs(kant - t.mitt), tan = (t.nock - t.fot) / bredd, L = Math.hypot(bredd, t.nock - t.fot), cos = bredd / L, sin = (t.nock - t.fot) / L
      const v: V3 = [-ut[0] * cos, sin, -ut[2] * cos], n: V3 = [ut[0] * sin, cos, ut[2] * sin], e = kryss(Y, ut), fram = e[lx ? 0 : 2] > 0, aA = fram ? a0 : a1, aB = fram ? a1 : a0
      const F: Fall = { A: P(aA, kant, t.fot), B: P(aB, kant, t.fot), v, n, L, e, W: Math.abs(a1 - a0), tan }
      fallen.push(F)
      const Pv = (q: number, w: number) => plus(plus(F.A, e, q), v, w), under = o.over, hal = i ? o.hal : undefined
      let start: ((q: number) => number) | undefined, bitar: number[][][] = [[[0, 0], [F.W, 0], [F.W, L], [0, L]]]
      if (under) {
        const d = (q: number, w: number) => { const p = Pv(q, w); return p[1] + 0.07 - under(p) }
        start = (q) => { const a = d(q, 0), b = d(q, L); return a >= 0 ? 0 : b <= 0 ? L : (L * -a) / (b - a) }
        bitar = [dela(bitar[0], (p) => d(p[0], p[1]) + 0.4)[0]] // undertaket går in under det andra taket, så att solen inte smiter in i springan
      } else if (hal) {
        const tri = hal.map(([x, z]) => [Math.abs((lx ? x : z) - aA), Math.abs((lx ? z : x) - kant) / cos] as [number, number]).sort((x, y) => x[0] - y[0]), [p, q, r] = tri
        start = (u) => (u <= p[0] || u >= r[0] ? 0 : (u < q[0] ? (q[1] * (u - p[0])) / (q[0] - p[0]) : (q[1] * (r[0] - u)) / (r[0] - q[0])) - 0.09)
      }
      if (o.skiva) l.vagg.yta([F.A, F.B, plus(F.B, v, L), plus(F.A, v, L)], n, e, v, o.skiva, [1, 0.35, 0.95, 0.4])
      else this.tegel(F, c, { start, patina: o.patina, glest: o.glest?.[i] })
      // Undersidan syns under utsprången och kastar takets skugga
      for (const w of bitar) if (w.length > 2) l.vagg.yta(w.map(([q, r]) => plus(Pv(q, r), n, -(o.skiva ? 0.05 : TJ))), neg(n), [v[0] * 1.3, v[1] * 1.3, v[2] * 1.3], e, ton(vind, 0.96), [o.skiva ? 0 : 0.5, 0.4, 0.64, 0.7])
      // Fotbräda, inklädd takfot och ränna
      const rn = o.ranna ? o.ranna[i] : [a0 + 0.04, a1 - 0.04]
      if (rn && !o.skiva) {
        const [r0, r1] = rn as [number, number], y = t.fot, k8 = kant - s * 0.075, dj = o.soffit ?? 0.95, d: V4 = [0, 0.3, 0.78, 0.6]
        l.vagg.yta([P(r0, k8, y - 0.11), P(r1, k8, y - 0.11), P(r1, k8, y + 0.02), P(r0, k8, y + 0.02)], ut, e, Y, f.vind, d)
        l.vagg.yta([P(r0, k8, y - 0.11), P(r1, k8, y - 0.11), P(r1, kant - s * dj, y - 0.11), P(r0, kant - s * dj, y - 0.11)], [0, -1, 0], [ut[0] * 1.6, 0, ut[2] * 1.6], e, f.vind, [0.5, 0.3, 0.62, 0.7])
        this.ranna(P(r0, kant + s * 0.012, y - 0.035), P(r1, kant + s * 0.012, y - 0.035), ut)
      }
      // Vindskivor: två brädor omlott och en täckbräda över pannornas kant
      ;([[a0, -1, gavel[0], 0], [a1, 1, gavel[1], 1]] as [number, number, boolean, number][]).forEach(([a, r, finns, j]) => {
        if (!finns) return
        const g: V3 = lx ? [r, 0, 0] : [0, 0, r], S = P(a, kant, t.fot), b0 = o.vind?.[i]?.[j] ?? -0.04, D: V4 = [0, 0.5, 0.95, 0.55]
        const brada = (x0: number, x1: number, z0: number, z1: number, utan = '') => {
          const q = (x: number, y: number, z: number) => plus(plus(plus(S, g, x), v, y), n, z), T = (z: number) => L + z * tan
          l.vagg.yta([q(x1, b0, z0), q(x1, T(z0), z0), q(x1, T(z1), z1), q(x1, b0, z1)], g, v, n, vind, D)
          if (!utan.includes('Z')) l.vagg.yta([q(x0, b0, z1), q(x0, T(z1), z1), q(x1, T(z1), z1), q(x1, b0, z1)], n, v, g, vind, D)
          l.vagg.yta([q(x0, b0, z0), q(x0, T(z0), z0), q(x1, T(z0), z0), q(x1, b0, z0)], neg(n), v, g, vind, [0, 0.5, 0.72, 0.55])
          l.vagg.yta([q(x0, b0, z0), q(x1, b0, z0), q(x1, b0, z1), q(x0, b0, z1)], neg(v), g, n, vind, D)
        }
        if (o.skiva) brada(-0.03, 0.03, -0.14, 0.03)
        else { brada(-0.004, 0.022, -0.225, -0.08, 'Z'); brada(-0.02, 0.046, -0.1, 0.03, 'Z'); brada(-0.13, 0.068, 0.03, 0.055) }
      })
      if (o.sno !== false) this.hus.snotacke(P(a0, kant, t.fot), P(a1, kant, t.fot), v, n, L, tan, gavel)
    })
    this.fall[namn] = fallen
    const A = P(a0 + (gavel[0] ? 0.03 : 0), t.mitt, t.nock), E = P(a1 - (gavel[1] ? 0.03 : 0), t.mitt, t.nock)
    if (o.skiva) this.lada(A, enhet(minus(E, A)), Y, lx ? Z : X, [0, Math.hypot(...minus(E, A)), -0.03, 0.03, -0.1, 0.1], o.skiva)
    else this.nock(A, E, lx ? Z : X, ton(c, 1.03), Math.min(...ck.map((k) => (t.nock - t.fot) / Math.abs(k - t.mitt))))
    return fallen
  }

  /** Plåt i ränndalen från takfotens hörn A till toppen T, mellan två fall med normalerna n1 och n2. */
  ranndal(A: V3, T: V3, n1: V3, n2: V3, c = this.f.plat) {
    const d = enhet(minus(T, A))
    for (const n of [n1, n2]) { let t = enhet(kryss(d, n)); if (t[1] < 0) t = neg(t); const u = (p: V3, b: number, h: number) => plus(plus(p, t, b), n, h); this.l.vagg.yta([u(A, 0, 0.03), u(T, 0, 0.03), u(T, 0.1, 0.034), u(A, 0.1, 0.034)], n, d, t, c, [0, 0.4, 0.72, 0.72]) }
  }

  /** Punkt på ett takfall rakt ovanför (x, z). */
  pa(t: Fall, x: number, z: number): V3 { return [x, t.A[1] - (t.n[0] * (x - t.A[0]) + t.n[2] * (z - t.A[2])) / t.n[1], z] }
  /** Det av takets fall som ligger under (x, z). */
  fallet(namn: string, x: number, z: number): Fall | undefined { return this.fall[namn]?.find((t) => { const w = (x - t.A[0]) * -t.n[0] + (z - t.A[2]) * -t.n[2]; return w >= 0 && w / Math.hypot(t.n[0], t.n[2]) < t.L * t.n[1] + 0.05 }) }
}
export { farg }
