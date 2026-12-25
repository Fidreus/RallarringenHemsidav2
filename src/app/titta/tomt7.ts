/**
 * Tomten på 7 och husen intill, så som kameran ser dem när han blåser löv: hur högt det når i varje ruta, och vad som är öppet under en takfot eller ett skärmtak.
 * Han går tätt mellan vägg och häck, under takfoten och över taket, och där räcker inte väggarna som Gang räknar med. Rutorna räknas en gång, ur husens egna mått.
 */
import { GEMENSAMT, iVarlden, TOMTER, type P2 } from '../../varld/gata/data'
import { hojd } from '../../varld/gata/hojd'
import { B, DJ, formerna, H, Q, S, TAN, UT, type Form, type Tak2 } from '../../varld/gata/husA/form'
import { former, iVarldenB, takY } from '../../varld/gata/husB/form'

const { min, max, abs, floor, ceil, hypot } = Math
/** Rutan i världen som räknas, tjugo meter åt varje håll från tomten, och rutornas storlek. */
const X0 = -64, X1 = -2, Z0 = -66, Z1 = -2, R = 0.25, NX = (X1 - X0) / R, NZ = (Z1 - Z0) / R
/** Så brant får kameran stiga inför det som är högt, meter per meter, och så långt ovanför håller den sig. */
const BRANT = 1.5, LUFT = 0.35
/** Så tjockt är ett tak med ränna, sett underifrån. */
const TJOCK = 0.28
const TOM = -99

export class Tomt7 {
  /** Överkanten på det som står i rutan, och underkanten om det är öppet under. TOM = ingenting, eller massivt ända ner. */
  readonly #topp = new Float32Array(NX * NZ).fill(TOM)
  readonly #under = new Float32Array(NX * NZ).fill(TOM)
  /** Så högt måste kameran vara. */
  readonly #golv = new Float32Array(NX * NZ)
  readonly #ram = formerna().find((f) => f.nr === 7)!.h.plats

  /** I tre omgångar, så att bilden inte hackar till när kameran just har börjat följa honom. */
  async bygg() {
    const vila = () => new Promise((r) => setTimeout(r))
    for (const f of formerna()) this.#husA(f)
    await vila()
    for (const f of former()) for (const d of f.delar) this.#ruta((X, Z) => iVarldenB(f, [X, Z], 0), d.r.x0, d.r.x1, d.r.z0, d.r.z1, (X, Z) => f.hus.niva + takY(d, X, Z))
    for (const t of TOMTER) for (const b of t.bodar) this.#yta(b.poly, max(...b.poly.map((p) => hojd(p[0], p[1]))) + b.hojd + 0.25)
    for (const h of [...TOMTER.flatMap((t) => t.hackar), ...GEMENSAMT.hackar]) for (let i = 1; i < h.linje.length; i++) this.#remsa(h.linje[i - 1], h.linje[i], max(0.55, h.bredd ?? 1.2) / 2 + 0.05, h.hojd + 0.05)
    for (const h of TOMTER.flatMap((t) => [...t.staket, ...t.murar])) for (let i = 1; i < h.linje.length; i++) this.#remsa(h.linje[i - 1], h.linje[i], 0.12, h.hojd)
    await vila()
    // Taken och häckarna som en kulle med sluttande sidor: kameran stiger i tid och far aldrig rakt upp längs en vägg
    const g = this.#golv, rak = BRANT * R, sned = rak * Math.SQRT2
    g.set(this.#topp)
    const steg = (i: number, j: number, d: number) => {
      const n = j * NX + i, m = n + d * NX, rad = j + d >= 0 && j + d < NZ
      let v = g[n]
      if (i + d >= 0 && i + d < NX) { v = max(v, g[n + d] - rak); if (rad) v = max(v, g[m + d] - sned) }
      if (rad) { v = max(v, g[m] - rak); if (i - d >= 0 && i - d < NX) v = max(v, g[m - d] - sned) }
      g[n] = v
    }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) steg(i, j, -1)
    for (let j = NZ; j--;) for (let i = NX; i--;) steg(i, j, 1)
    return this
  }

  #husA(f: Form) {
    const { F, G, K, Bu, U } = f, N = f.h.niva, till = (X: number, Z: number) => iVarlden(f.h.plats, X, Z), sju = f.nr === 7
    const nockX = (t: Tak2) => (_: number, Z: number) => N + t.nock - (abs(Z - t.mitt) * (t.nock - t.fot)) / (Z < t.mitt ? t.mitt - t.z0 : t.z1 - t.mitt), nockZ = (t: Tak2) => (X: number) => N + t.nock - (abs(X - t.mitt) * (t.nock - t.fot)) / (X < t.mitt ? t.mitt - t.x0 : t.x1 - t.mitt)
    const huvud = (_: number, Z: number) => N + H + TAN * min(UT - Z, DJ + UT + Z), front = nockZ(F)
    // Bara på 7 går någon under takfoten. Grannarnas tak räknas som massiva
    const tak = (t: { x0: number; x1: number; z0: number; z1: number }, y: (X: number, Z: number) => number, fri = sju, under?: number) => this.#ruta(till, t.x0, t.x1, t.z0, t.z1, y, fri ? (under === undefined ? (X, Z) => y(X, Z) - TJOCK : () => N + under) : undefined)
    tak({ x0: -Q, x1: B + Q, z0: -DJ - UT, z1: UT }, huvud); tak(F, front, sju, S - 0.06)
    if (G) tak(G, nockX(G))
    if (K) tak(K, nockZ(K), false)
    if (Bu) tak(Bu, Bu.pulpet ? () => N + Bu.nock : nockZ(Bu), false)
    for (const t of f.T) tak(t, t.form === 'nockX' ? nockX({ ...t, fot: t.yn, mitt: (t.z0 + t.z1) / 2 }) : t.form === 'nockZ' ? nockZ({ ...t, fot: t.yn, mitt: (t.x0 + t.x1) / 2 }) : () => N + t.yn)
    for (const s of f.skorsten) this.#ruta(till, s.x - 0.35, s.x + 0.35, s.z - 0.35, s.z + 0.35, () => N + s.topp)
    if (!sju) return
    // Väggarna, från marken och upp till taket över dem
    const vagg = (x0: number, x1: number, z0: number, z1: number, y: (X: number, Z: number) => number) => this.#ruta(till, x0, x1, z0, z1, y)
    vagg(0, B, -DJ, 0, huvud); vagg(0, U.b, 0, U.d, front)
    if (G) vagg(G.xv, 0, G.zb, G.zf, nockX(G))
    for (const t of f.T) vagg(t.x0 + 0.1, t.x1 - 0.3, t.z0 + 0.3, t.z1 - 0.2, () => N + t.yn - 0.2)
  }

  /** Fyller en ruta i ett hus egen ram. `y` = överkanten i världen, `under` = underkanten om det är öppet där. */
  #ruta(till: (X: number, Z: number) => readonly number[], x0: number, x1: number, z0: number, z1: number, y: (X: number, Z: number) => number, under?: (X: number, Z: number) => number) {
    // Tätare än rutorna, så att ingen blir över
    const n = ceil((x1 - x0) / (R * 0.6)), m = ceil((z1 - z0) / (R * 0.6)), p0 = till((x0 + x1) / 2, (z0 + z1) / 2), r = hypot(x1 - x0, z1 - z0) / 2
    if (p0[0] + r < X0 || p0[0] - r > X1 || p0[p0.length - 1] + r < Z0 || p0[p0.length - 1] - r > Z1) return
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const X = x0 + ((x1 - x0) * i) / n, Z = z0 + ((z1 - z0) * j) / m, p = till(X, Z); this.#fyll(p[0], p[p.length - 1], y(X, Z), under?.(X, Z)) }
  }
  #yta(poly: P2[], topp: number) {
    const x = poly.map((p) => p[0]), z = poly.map((p) => p[1])
    for (let a = min(...x); a <= max(...x); a += R * 0.6) for (let b = min(...z); b <= max(...z); b += R * 0.6) {
      let inne = false
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if (z[i] > b !== z[j] > b && a < ((x[j] - x[i]) * (b - z[i])) / (z[j] - z[i]) + x[i]) inne = !inne
      if (inne) this.#fyll(a, b, topp)
    }
  }
  #remsa(a: P2, b: P2, halv: number, hog: number) {
    if (max(a[0], b[0]) < X0 || min(a[0], b[0]) > X1 || max(a[1], b[1]) < Z0 || min(a[1], b[1]) > Z1) return
    const dx = b[0] - a[0], dz = b[1] - a[1], l = hypot(dx, dz) || 1, n = ceil(l / (R * 0.6)), m = ceil(halv / (R * 0.6))
    for (let i = 0; i <= n; i++) { const X = a[0] + (dx * i) / n, Z = a[1] + (dz * i) / n, y = hojd(X, Z) + hog; for (let j = -m; j <= m; j++) { const s = (halv * j) / m; this.#fyll(X - (dz / l) * s, Z + (dx / l) * s, y) } }
  }
  #fyll(x: number, z: number, topp: number, under = TOM) {
    const i = floor((x - X0) / R), j = floor((z - Z0) / R), n = j * NX + i, T = this.#topp, U = this.#under
    if (i < 0 || j < 0 || i >= NX || j >= NZ) return
    U[n] = T[n] === TOM ? under : min(U[n], under)
    T[n] = max(T[n], topp)
  }

  /** Lägsta höjden för en kamera här: ovanför marken, och väl ovanför tak och häckar. */
  golv(x: number, z: number) {
    // Mellan rutornas mitt, så att den inte går i trappsteg
    const a = (x - X0) / R - 0.5, b = (z - Z0) / R - 0.5, i = floor(a), j = floor(b), g = this.#golv, mark = hojd(x, z) + 1
    if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return mark
    const u = a - i, v = b - j, n = j * NX + i
    return max(mark, (g[n] * (1 - u) + g[n + 1] * u) * (1 - v) + (g[n + NX] * (1 - u) + g[n + NX + 1] * u) * v + LUFT)
  }
  /** Hållet ut från huset, räknat från nocken, och hur viktigt det är: mitt på taket spelar det ingen roll, och under skärmtaket syns han bara rakt framifrån. */
  ut({ x, z }: { x: number; z: number }) {
    const { ex, ez, o } = this.#ram, a = x - o[0], b = z - o[1], X = a * ex[0] + b * ex[1], Z = a * ez[0] + b * ez[1], dX = X - min(8, max(2, X)), dZ = Z + DJ / 2, l = hypot(dX, dZ)
    return { v: Math.atan2(dX * ex[0] + dZ * ez[0], dX * ex[1] + dZ * ez[1]), vikt: min(1, l / 3) * (Z > -0.5 && Z < 6 && X > 2.5 && X < 8.5 ? 2 : 1) }
  }
  /** Hur stor del av linjen som är fri, 0 till 1. */
  fri(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, _vaxter?: boolean) {
    const n = ceil(hypot(x1 - x0, z1 - z0) / 0.2), T = this.#topp, U = this.#under
    for (let k = 1; k < n; k++) {
      const t = k / n, i = floor((x0 + (x1 - x0) * t - X0) / R), j = floor((z0 + (z1 - z0) * t - Z0) / R)
      if (i < 0 || j < 0 || i >= NX || j >= NZ) continue
      const q = j * NX + i, y = y0 + (y1 - y0) * t
      if (y < T[q] && y > U[q]) return t
    }
    return 1
  }
}
let klar: Promise<Tomt7> | null = null
export const tomt7 = () => (klar ??= new Tomt7().bygg())
