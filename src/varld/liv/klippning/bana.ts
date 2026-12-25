/**
 * Klipparens bana över gräsmattan framför nr 12, räknad en gång ur måtten i matt.ts: runt kanten och elskåpen först, sedan fram och tillbaka i rader längs huset.
 * Allt är i ramen för nr 12 (ur12): X längs huset åt höger, Z ut mot gatan, riktningen 0 = mot gatan och pi / 2 = åt höger. Ren räkning utan three.
 * Barnet går nästan en och en halv meter bakom nosen och får inte heller hamna utanför. I hörnen skjuter det därför fram, drar tillbaka snett och skjuter igen, som man gör.
 */
import { sdPoly } from '../../triangel'
import { klamp, mjuk } from '../vagar'
import { BAKOM, KLIPPARE, MATTA, SKAP } from './matt'

/** Kniven i ramen, riktningen, hur mycket nosen är lyft och hur långt åt sidan bakom styret barnet står (radianer kring styrets mitt, positivt åt klipparens vänster). */
export interface Lage { X: number; Z: number; v: number; tipp: number; sne: number }
export interface Fot { X: number; Z: number; v: number }
/** Så långt från styrets mitt barnet har sina fötter, och så mycket närmare när det hänger på styret. */
const ARM = BAKOM + KLIPPARE.styre.z, NARA = 0.05
/** Så mycket plats barnet tar. */
export const KROPP = 0.2
/** Så högt lyfts nosen i en vändning, och så mycket hamnar barnet på sidan om styret när klipparen vrids (radianer per radian i sekunden). */
const TIPP = 0.17, SNE = 0.34
/** Meter per sekund framåt och bakåt, och radianer per sekund i en vändning. Så fort farten ändras, och så fort barnet kan gå. */
const FRAM = 0.74, BAK = 0.56, SVANG = 1.1, ACC = 1.35, SVACC = 2.5, HINNER = 1.3
/** Prov per sekund och tal per prov: X, Z, riktning, tipp, sned, fart, slag. */
const TAKT = 30, TAL = 7
/** Halvvägs mellan hjulen: klipparen pekar som linjen mellan dem, så att den svänger mjukt också där mattans kant har ett hörn. */
const HJUL = (KLIPPARE.framhjul - KLIPPARE.bakhjul) / 2
/** Från kanten till mitten av klipparen när den går längs kanten. */
const KANT = KLIPPARE.bredd / 2 + 0.06
/** Så långt ut över elskåpen skulle styret luta där mattan sluttar som mest. */
const LUTAR = 0.09
const { bakhjul, nos, styre } = KLIPPARE, HALV = KLIPPARE.bredd / 2, HO = Math.PI / 2, VARV = Math.PI * 2, S = Math.sin, C = Math.cos

/** Meter in från mattans närmaste kant, negativt utanför. */
export const inom = (X: number, Z: number) => -sdPoly(X, Z, MATTA)
/** Elskåpen som en enda låda. */
export const LADA = (() => { const d = Math.max(...SKAP.map((s) => s[3])); return { x0: Math.min(...SKAP.map((s) => s[0] - s[2])), x1: Math.max(...SKAP.map((s) => s[0] + s[2])), z0: SKAP[0][1] - d, z1: SKAP[0][1] + d } })()
/** Meter till en låda, negativt inne i den. */
const till = (x: number, z: number, x0: number, x1: number, z0: number, z1: number) => { const a = Math.max(x0 - x, x - x1), b = Math.max(z0 - z, z - z1); return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b) }
export const tillSkapen = (X: number, Z: number) => till(X, Z, LADA.x0, LADA.x1, LADA.z0, LADA.z1)
/** Styrets z i klipparens ram när nosen är lyft: det sjunker och går bakåt. */
const styrz = (tipp: number) => bakhjul + (styre.z - bakhjul) * C(tipp) - styre.y * S(tipp)
/** Meter till klipparen med styret, sett uppifrån. */
export function tillKlipparen(p: Readonly<{ X: number; Z: number; v: number; tipp: number }>, X: number, Z: number) { const s = S(p.v), c = C(p.v), a = X - p.X, b = Z - p.Z; return till(a * c - b * s, a * s + b * c, -HALV, HALV, styrz(p.tipp) - 0.02, nos) }

/** Barnets fötter bakom styret, och åt vilket håll det är vänt: mot styret. */
export function bakom<T extends Fot>(p: Readonly<Lage>, ut: T): T {
  const z = styrz(p.tipp), a = p.v - p.sne, r = ARM - (NARA * p.tipp) / TIPP
  ut.X = p.X + S(p.v) * z - S(a) * r; ut.Z = p.Z + C(p.v) * z - C(a) * r; ut.v = a
  return ut
}
const fot: Fot = { X: 0, Z: 0, v: 0 }
/** Hur mycket luft det finns runt klipparen, styret och barnet: meter till mattans kant eller ett elskåp. Negativt = någonting är utanför. */
export function luft(p: Readonly<Lage>) {
  const s = S(p.v), c = C(p.v)
  let d = Math.min(tillKlipparen(p, LADA.x0, LADA.z0), tillKlipparen(p, LADA.x0, LADA.z1), tillKlipparen(p, LADA.x1, LADA.z0), tillKlipparen(p, LADA.x1, LADA.z1))
  // Nosen, bakhjulen, uppsamlaren och styrets ändar
  for (let i = 0; i < 8; i++) { const h = (i < 6 ? HALV : styre.bredd / 2) * (i & 1 ? -1 : 1), z = i < 2 ? nos : i < 4 ? bakhjul : i < 6 ? -0.65 : styrz(p.tipp), X = p.X + s * z + c * h, Z = p.Z + c * z - s * h; d = Math.min(d, inom(X, Z), tillSkapen(X, Z)) }
  bakom(p, fot)
  return Math.min(d, inom(fot.X, fot.Z) - KROPP, tillSkapen(fot.X, fot.Z) - KROPP)
}

/** En linje som kniven går längs: `f` ger Z för varje X, eller X för varje Z. */
interface Linje { langs: 'X' | 'Z'; f(u: number): number }
type At = 1 | -1
/** Mattans kant mellan hörnen n, med hörnen rundade: där kanten svänger måste barnet få plats innanför fast nosen redan har vridit sig. */
const kant = (n: number[], langs: 0 | 1) => {
  const p = n.map((i) => MATTA[i]), f = (u: number) => { let i = 1; while (i < p.length - 1 && p[i][langs] < u) i++; const a = p[i - 1], b = p[i]; return a[1 - langs] + ((b[1 - langs] - a[1 - langs]) * (u - a[langs])) / (b[langs] - a[langs]) }
  return (u: number) => { let s = 0; for (let k = -3.5; k < 4; k++) s += f(u + k * 0.5); return s / 8 }
}
const UPPE = kant([3, 4, 5], 0), HACK = kant([5, 6, 7], 1)
/** Kantstenen till höger om elskåpen bågar in mot huset: en mjuk båge som rör den där den är som närmast och ingenstans går utanför. */
const NERE = (() => { const g = MATTA.filter(([x, z]) => x > LADA.x1 && z > 5), [x0, z0] = g.reduce((a, b) => (b[1] < a[1] ? b : a)), k = Math.min(...g.filter(([x]) => x !== x0).map(([x, z]) => (z - z0) / (x - x0) ** 2)); return (X: number) => z0 + k * (X - x0) ** 2 })()
/** Så många rader längs huset, räknade från väggen. De fjorton första går förbi ovanför elskåpen, de två sista börjar till höger om dem. */
const RADER = 16, OVAN = 14
const rad = (k: number): Linje => ({ langs: 'X', f: (X) => {
  const a = UPPE(X) + KANT, b = NERE(X) - KANT, alla = a + ((b - a) * (k - 1)) / (RADER - 1), skap = a + ((LADA.z0 - KANT - LUTAR - a) * (k - 1)) / (OVAN - 1)
  return k > OVAN ? alla : alla + (skap - alla) * (1 - mjuk((X - LADA.x1 - BAKOM) / 2))
} })
/** Spåren mellan rabatten och elskåpen (tre ryms), och de längs häcken. Räknade från kanten. */
const vid = (i: number): Linje => ({ langs: 'Z', f: () => { const a = MATTA[0][0] + KANT; return a + ((LADA.x0 - KANT - a) * (i - 1)) / 2 } }), hack = (i: number): Linje => ({ langs: 'Z', f: (Z) => HACK(Z) - KANT - (i - 1) * 0.345 })

/** Mjukt från 0 till 1 utan ryck i vare sig läge, fart eller sväng, och dess lutning. */
const svag = (t: number) => { const u = klamp(t); return u * u * u * (u * (6 * u - 15) + 10) }, dsvag = (t: number) => { const u = klamp(t); return 30 * u * u * (u - 1) * (u - 1) }

export type Slag = 'fram' | 'bak' | 'vand'
const SLAG: Slag[] = ['fram', 'bak', 'vand']
/** En sträcka av banan, i sekunder från början. */
export interface Bit { slag: Slag; fran: number; till: number }
export type Prov = Lage & { /** Meter per sekund längs klipparen, negativt bakåt. */ fart: number; slag: Slag }
export const nyttProv = (): Prov => ({ X: 0, Z: 0, v: 0, tipp: 0, sne: 0, fart: 0, slag: 'fram' })

class Ritare {
  readonly p: Lage = { X: 0, Z: 0, v: 0, tipp: 0, sne: 0 }
  readonly prov: number[] = []
  readonly bitar: Bit[] = []
  #m = 0
  get tid() { return this.prov.length / TAL / TAKT }
  #ut(p: Lage, slag: number) { this.prov.push(p.X, p.Z, p.v, p.tipp, 0, 0, slag); Object.assign(this.p, p) }
  #kor(langd: number, lage: (s: number) => Lage, bak: boolean) {
    // Farten på varje ställe: inte fortare än att barnet hinner med runt när klipparen vrids, och mjukt upp och ner i ändarna
    const fran = this.tid, n = Math.ceil(langd / 0.02), d = langd / n, V = new Float64Array(n + 1), prov = Array.from(V, (_, i) => lage(i * d).v)
    for (let i = 0; i <= n; i++) V[i] = Math.min(bak ? BAK : FRAM, HINNER / Math.hypot(1, (1.1 * (prov[Math.min(n, i + 1)] - prov[Math.max(0, i - 1)])) / (d * (i % n ? 2 : 1))))
    V[0] = 0.05; V[n] = 0.03
    for (let i = 1; i <= n; i++) V[i] = Math.min(V[i], Math.sqrt(V[i - 1] ** 2 + 2 * ACC * d))
    for (let i = n; i--;) V[i] = Math.min(V[i], Math.sqrt(V[i + 1] ** 2 + 2 * ACC * d))
    for (let s = 0; s < langd - 0.002;) { const f = s / d, i = Math.min(n - 1, Math.floor(f)); s = Math.min(langd, s + (V[i] + (V[i + 1] - V[i]) * (f - i)) / TAKT); this.#ut(lage(s), bak ? 1 : 0) }
    this.#m += langd; this.bitar.push({ slag: bak ? 'bak' : 'fram', fran, till: this.tid })
    return this
  }

  /**
   * Fram längs linjen åt hållet `at`, från där klipparen är till `mal` (null = så långt det går), eller bakåt med nosen åt samma håll.
   * Den som kommer från en annan linje glider över på `over` meter. `lyft` = nosen är lite lyft så länge.
   */
  rad(L: Linje, at: At, mal: number | null = null, { bak = false, over = 1.2, lyft = 0 } = {}) {
    const p = { ...this.p }, x = L.langs === 'X', u0 = x ? p.X : p.Z, dir = bak ? -at : at, bas = x ? at * HO : at > 0 ? 0 : Math.PI, tecken = x ? -1 : 1, f1 = (u: number) => (L.f(u + HJUL) - L.f(u - HJUL)) / (2 * HJUL)
    const d0 = (x ? p.Z : p.X) - L.f(u0), rakt = bas + VARV * Math.round((p.v - bas) / VARV)
    const plats = (u: number) => luft({ X: x ? u : L.f(u), Z: x ? L.f(u) : u, v: rakt + tecken * Math.atan(f1(u)), tipp: 0, sne: 0 }) > 0.003
    if (mal === null) { mal = u0 + dir * 0.3; for (let i = 0; i < 50 && !plats(mal); i++) mal += dir * 0.05; for (const steg of [0.1, 0.01]) while (plats(mal + dir * steg)) mal += dir * steg }
    const langd = Math.abs(mal - u0), o = Math.min(over, langd), m0 = this.#m
    /** Så mycket av sidoförflyttningen som är riktig styrning. Resten är att hjulen släpar lite i gräset, där det är trångt. */
    let styr = 1, dv = 0
    const lage = (s: number): Lage => {
      const u = u0 + dir * s, q = L.f(u) + d0 * (1 - svag(s / o)), lut = (-d0 * dsvag(s / o)) / o / dir, m = m0 + s
      // Några millimeters vingel, som tonar bort i ändarna
      const tona = svag(s / 0.7) * svag((langd - s) / 0.7), w = tona * (0.007 * S(m * 3.1 + 1) + 0.006 * S(m * 5.3)), dw = (tona * (0.0217 * C(m * 3.1 + 1) + 0.0318 * C(m * 5.3))) / dir
      return { X: x ? u : q + w, Z: x ? q + w : u, v: rakt + tecken * (Math.atan(f1(u)) + styr * Math.atan(lut) + dw * 0.8) + dv * (1 - svag(s / Math.min(0.8, langd))), tipp: lyft * mjuk(s / 0.15) * mjuk((o - s) / 0.2), sne: 0 }
    }
    dv = p.v - lage(0).v
    if (Math.abs(d0) > 0.02) {
      let bast = -99, val = 1
      for (const k of [1, 0.8, 0.6, 0.4, 0.2, 0, -0.2]) { styr = k; let l = 9; for (let s = 0; s <= o + 0.8; s += 0.05) l = Math.min(l, luft(lage(Math.min(s, langd)))); if (l > bast + 0.004) { bast = l; val = k } if (l > 0.004) break }
      styr = val
    }
    return this.#kor(langd, lage, bak)
  }
  /** Drar tillbaka snett mot linjen bredvid och skjuter fram längs den. */
  intill(L: Linje, at: At, langt = 1.3, over = langt) { return this.rad(L, at, (L.langs === 'X' ? this.p.X : this.p.Z) - at * langt, { bak: true, over, lyft: 0.07 }).rad(L, at) }

  /**
   * Hänger på styret och går runt, så att klipparen svänger på bakhjulen in på linjen L åt hållet `at`, där kniven hamnar vid `mal`. sida: 1 = nosen åt vänster. `back` = drar den bakåt så långt först.
   * Hjulen glider inte: axeln rullar R(vinkeln) meter per radian framåt eller bakåt, och de två talen i R löses så att den hamnar rätt.
   * `mal` och `back` är valda genom sökning, så att ingenting hamnar utanför mattan på vägen. Ändras måtten i matt.ts säger verktyg/livprov.mjs till om det inte ryms längre.
   */
  vand(L: Linje, at: At, sida: At, mal: number, back = 0) {
    if (back) { const { X, Z, v } = this.p; this.#kor(back, (s) => ({ X: X - S(v) * s, Z: Z - C(v) * s, v, tipp: 0, sne: 0 }), true) }
    const { X: X0, Z: Z0, v: v0 } = this.p, x = L.langs === 'X', bas = x ? at * HO : at > 0 ? 0 : Math.PI, T = (((bas - v0) * sida) % VARV + VARV) % VARV, v1 = v0 + sida * T, n = 300, d = T / n
    // Vart A och B för sig flyttar axeln
    let ax = 0, az = 0, bx = 0, bz = 0
    for (let i = 0; i < n; i++) { const m = (i + 0.5) * d, w = v0 + sida * m; ax += S(w) * C(m) * d; az += C(w) * C(m) * d; bx += S(w) * S(m) * d; bz += C(w) * S(m) * d }
    const gx = (x ? mal : L.f(mal)) - X0 + (S(v1) - S(v0)) * bakhjul, gz = (x ? L.f(mal) : mal) - Z0 + (C(v1) - C(v0)) * bakhjul, det = ax * bz - az * bx, A = (gx * bz - gz * bx) / det, B = (ax * gz - az * gx) / det
    const l: number[] = [], fran = this.tid
    for (let i = 0, X = X0 + S(v0) * bakhjul, Z = Z0 + C(v0) * bakhjul; i <= n; i++) {
      const v = v0 + sida * i * d, m = (i - 0.5) * d, w = v0 + sida * m, R = i ? (A * C(m) + B * S(m)) * d : 0
      X += S(w) * R; Z += C(w) * R; l.push(X - S(v) * bakhjul, Z - C(v) * bakhjul)
    }
    for (let a = 0, w = 0; a < T;) {
      // Inte fortare än att barnet hinner runt
      w = Math.min(SVANG, HINNER / Math.hypot(A * C(a) + B * S(a), 1.13), w + SVACC / TAKT, Math.sqrt(2 * SVACC * (T - a)) + 0.06); a = Math.min(T, a + w / TAKT)
      const k = Math.min(n - 1, Math.floor(a / d)), u = a / d - k, o = k * 2
      this.#ut({ X: l[o] + (l[o + 2] - l[o]) * u, Z: l[o + 1] + (l[o + 3] - l[o + 1]) * u, v: v0 + sida * a, tipp: TIPP * mjuk(a / 0.3) * mjuk((T - a) / 0.3), sne: 0 }, 2)
    }
    this.bitar.push({ slag: 'vand', fran, till: this.tid })
    return this
  }

  /** Räknar ut farten längs klipparen, och hur barnet släpar efter åt sidan när den vrids, ur läget före och efter. */
  klar() {
    const p = this.prov, n = p.length / TAL, W = new Float64Array(n), q = (i: number, k: number) => p[klamp(i, 0, n - 1) * TAL + k]
    for (let i = 0; i < n; i++) { const v = q(i, 2); p[i * TAL + 5] = (((q(i + 1, 0) - q(i - 1, 0)) * S(v) + (q(i + 1, 1) - q(i - 1, 1)) * C(v)) * TAKT) / 2; W[i] = ((q(i + 1, 2) - q(i - 1, 2)) * TAKT) / 2 }
    for (let i = 0; i < n; i++) { let a = 0, m = 0; for (let j = -9; j <= 5; j++) { const w = 1 - Math.abs(j + 2) / 9; a += w * (W[i + j] ?? 0); m += w } p[i * TAL + 4] = (SNE * a) / m }
    return this
  }
}

export class Bana {
  readonly #p: Float32Array
  readonly bitar: readonly Bit[]
  /** Sekunder för en hel runda utan pauser. Den slutar där den börjar, så när som på hela varv i riktningen. */
  readonly tid: number
  constructor() {
    const b = new Ritare()
    Object.assign(b.p, { X: 8.1, Z: rad(2).f(8.1), v: -HO })
    // Längs huset
    b.rad(rad(2), -1).intill(rad(1), -1).rad(rad(1), -1, null, { bak: true }).rad(rad(3), -1, 7.03, { over: 1.25 }).rad(rad(3), -1, null, { bak: true }).rad(rad(3), -1).rad(rad(3), -1, 4.3, { bak: true }).rad(rad(6), -1, null, { over: 2 })
    // Mellan rabatten och elskåpen, och tvärs över mattan
    b.vand(vid(2), 1, 1, 3.277, 0.04).rad(vid(2), 1).intill(vid(1), 1).rad(vid(1), 1, null, { bak: true }).rad(vid(3), 1, null, { over: 1.4 }).rad(vid(4), 1, 3, { bak: true, over: 1.5, lyft: 0.05 })
    b.vand(rad(8), 1, 1, 2.645).rad(rad(8), 1)
    // Upp och ner längs häcken
    b.vand(hack(2), -1, 1, 2.327, 0.04).rad(hack(2), -1).intill(hack(1), -1).rad(hack(1), -1, null, { bak: true }).rad(hack(3), -1, null, { over: 1.6 })
    b.vand(hack(4), 1, -1, 2.019, 0.04).rad(hack(1), 1, null, { over: 2.8 })
    for (const k of [2.15, 3.25, 4.1]) b.intill(hack(k), 1, 1.65)
    // Längs gatan fram till elskåpen
    b.vand(rad(15), -1, -1, 7.914, 0.08).rad(rad(15), -1, 8.2, { bak: true }).rad(rad(15), -1).intill(rad(16), -1).rad(rad(16), -1, null, { bak: true })
    // Raderna, från elskåpen upp mot huset
    b.rad(rad(14), -1, null, { over: 1.15 }).rad(rad(13), -1, null, { bak: true, over: 1.4, lyft: 0.05 }).rad(rad(12), -1, null, { over: 0.8 })
    b.vand(rad(11), 1, 1, 2.492, 0.04).rad(rad(11), 1).vand(rad(10), -1, -1, 8.286, 0.04).rad(rad(10), -1).vand(rad(9), 1, 1, 2.497).rad(rad(9), 1).vand(rad(7), -1, -1, 8.239, 0.04).rad(rad(7), -1)
    b.intill(rad(8), -1, 2, 1.4).intill(rad(6), -1, 1.4).vand(rad(6), 1, 1, 2.409, 1.32).rad(rad(6), 1).vand(rad(5), -1, -1, 8.199, 0.04).rad(rad(5), -1)
    b.intill(rad(4), -1, 1.4).vand(rad(4), 1, 1, 3.66, 1.36).rad(rad(4), 1).vand(rad(2), -1, 1, 8.1).klar()
    this.#p = Float32Array.from(b.prov); this.bitar = b.bitar; this.tid = b.tid - 1 / TAKT
  }
  /** Där klipparen är efter t sekunder. */
  vid(t: number, ut: Prov): Prov {
    const p = this.#p, n = p.length / TAL, f = klamp(t * TAKT, 0, n - 1.001), i = Math.floor(f), u = f - i, o = i * TAL, q = o + TAL
    ut.X = p[o] + (p[q] - p[o]) * u; ut.Z = p[o + 1] + (p[q + 1] - p[o + 1]) * u; ut.v = p[o + 2] + (p[q + 2] - p[o + 2]) * u; ut.tipp = p[o + 3] + (p[q + 3] - p[o + 3]) * u; ut.sne = p[o + 4] + (p[q + 4] - p[o + 4]) * u; ut.fart = p[o + 5] + (p[q + 5] - p[o + 5]) * u; ut.slag = SLAG[p[o + 6]]
    return ut
  }
}
