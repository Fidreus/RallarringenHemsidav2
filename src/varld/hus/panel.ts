// Lockpanel: bräda för bräda med läkt över skarvarna, hål för öppningar, knutbrädor, sockel och pärlspont.
import { bas, dela, linje, mjuk, rektangel, ton, utanfor, type Nat, type V3, type V4 } from './geo'

export const LAKT = { delning: 0.15, bredd: 0.045, tjock: 0.022 }
const NER = 0.14 // panelens underkant över mark

/** `poly` = konvex månghörning moturs, för snedskurna fönster. Rutan runt den anges ändå. */
export interface Hal { x0: number; x1: number; y0: number; y1: number; poly?: [number, number][] }
export interface Panel {
  /** Vänster nederhörn sett utifrån, i marknivå. */
  o: V3
  /** Åt höger sett utifrån. */
  ex: V3
  /** Rakt ut från väggen. */
  ez: V3
  bredd: number
  /** Väggens överkant som brytpunkter [x, y]. */
  topp: [number, number][]
  ner?: number
  hal?: Hal[]
  /** Hur långt utanför hålet läkten slutar (foderbredden). */
  foder?: number
  knut?: [boolean, boolean]
  sockel?: boolean
  /** Bakat omgivningsljus, 1 = fritt läge. */
  ljus?: number
  fasad: V3
  vit: V3
  sockelfarg: V3
  /** Läkt utan fasade kanter, för hus på håll. */
  enkel?: boolean
}
const Y: V3 = [0, 1, 0]
export const KNUT = { bredd: 0.16, tjock: 0.03 }

export function byggPanel(tra: Nat, betong: Nat, w: Panel, rnd: () => number) {
  const P = bas(w.o, w.ex, Y, w.ez), hal = w.hal ?? [], ner = w.ner ?? NER, fo = w.foder ?? 0.12, B = w.bredd, ao = w.ljus ?? 1, spann = w.fasad[1] < 0.5 ? 0.28 : 0.1 // mörk färg bleks ojämnt
  const topp = (x: number) => {
    const t = w.topp
    for (let i = 1; i < t.length; i++) if (x <= t[i][0] + 1e-6) return t[i - 1][1] + ((t[i][1] - t[i - 1][1]) * (x - t[i - 1][0])) / (t[i][0] - t[i - 1][0])
    return t[t.length - 1][1]
  }
  const k0 = w.knut?.[0] ? KNUT.bredd : 0, k1 = w.knut?.[1] ? KNUT.bredd : 0, inre = B - k0 - k1, antal = Math.max(1, Math.round(inre / LAKT.delning)), del = inre / antal
  /** Sista talet är avståndet till brädans mitt, 0,5 = under läkten. */
  const y0 = w.o[1], data = (a: number, b: number) => (p: V3): V4 => {
    const x = (p[0] - w.o[0]) * w.ex[0] + (p[2] - w.o[2]) * w.ex[2]
    return [p[1] / 8, Math.max(0, topp(Math.min(B, Math.max(0, x))) + y0 - p[1]) / 8, ao, b > a ? (x - a) / (b - a) : 0.5]
  }
  const omr = hal.map((h) => (h.poly?.map((p, i, a) => linje(p, a[(i + 1) % a.length])) ?? rektangel(h.x0, h.x1, h.y0, h.y1)).map((l) => (q: number[]) => l[0] * q[0] + l[1] * q[1] + l[2]))
  // Brädor. Skarvarna ligger mitt under läkten.
  for (let i = 0; i < antal; i++) {
    const a = i ? k0 + i * del : 0, b = i < antal - 1 ? k0 + (i + 1) * del : B, f = ton(w.fasad, 1 + (rnd() - 0.5) * spann), uv0: [number, number] = [rnd() * 3, rnd() * 3], dz = (rnd() - 0.5) * 0.002
    const mitt = w.topp.filter(([x]) => x > a + 1e-4 && x < b - 1e-4)
    let bitar: number[][][] = [[[a, ner], [b, ner], [b, topp(b)], ...mitt.reverse(), [a, topp(a)]]]
    for (const o of omr) bitar = bitar.flatMap((q) => utanfor(q, o))
    for (const q of bitar) tra.yta(q.map(([x, y]) => P(x, y, dz)), w.ez, w.ex, Y, f, data(i ? a : a - del / 2, i < antal - 1 ? b : b + del / 2), uv0)
  }
  // Mörk baksida, så att väggen varken syns igenom eller släpper igenom ljus
  let bak: number[][][] = [[[0, ner], [B, ner], ...w.topp.slice().reverse().map(([x, y]) => [x, y])]]
  for (const o of omr) bak = bak.flatMap((q) => utanfor(q, o))
  for (const q of bak) tra.yta(q.map(([x, y]) => P(x, y, -0.03)), [-w.ez[0], 0, -w.ez[2]], w.ex, Y, [0.3, 0.28, 0.25], [0.5, 0.5, 0.3, 0.5])
  /** Hålets underkant och överkant mellan a och b. */
  const spannY = (h: Hal, a: number, b: number): [number, number] => { const q = h.poly && dela(dela(h.poly as number[][], (e) => e[0] - a)[0], (e) => b - e[0])[0]; return !q ? [h.y0, h.y1] : q.length ? [Math.min(...q.map((e) => e[1])), Math.max(...q.map((e) => e[1]))] : [99, -99] }
  // Läkt
  for (let i = k0 ? 1 : 0; i <= antal - (k1 ? 1 : 0); i++) {
    const x = Math.min(B - LAKT.bredd / 2, Math.max(LAKT.bredd / 2, k0 + i * del)) + (rnd() - 0.5) * 0.004, a = x - LAKT.bredd / 2, b = x + LAKT.bredd / 2, lf = ton(w.fasad, 1.02 + (rnd() - 0.5) * spann)
    let bitar: [number, number][] = [[ner - 0.006 - rnd() * 0.004, 99]]
    for (const h of hal) if (b > h.x0 - fo && a < h.x1 + fo) {
      const [h0, h1] = spannY(h, h.poly ? a - fo : a, h.poly ? b + fo : b)
      if (h1 > h0) bitar = bitar.flatMap(([u, v]) => [[u, Math.min(v, h0 - fo)], [Math.max(u, h1 + fo), v]].filter(([s, t]) => t - s > 0.01) as [number, number][])
    }
    for (const [u, v] of bitar) {
      const ta = Math.min(v, topp(a)), tb = Math.min(v, topp(b)), z = LAKT.tjock, f = w.enkel ? 0 : 0.004, uv0: [number, number] = [rnd() * 3, rnd() * 3]
      if (Math.min(ta, tb) - u < 0.01) continue
      const D = data(0, 0), y = (p: V3[], n: V3, eu: V3) => tra.yta(p, n, eu, Y, lf, D, uv0), nx: V3 = [-w.ex[0], 0, -w.ex[2]]
      y([P(a + f, u, z), P(b - f, u, z), P(b - f, tb, z), P(a + f, ta, z)], w.ez, w.ex)
      y([P(a, u, -0.002), P(a, u, z - f), P(a, ta, z - f), P(a, ta, -0.002)], nx, w.ez)
      y([P(b, u, -0.002), P(b, u, z - f), P(b, tb, z - f), P(b, tb, -0.002)], w.ex, w.ez)
      if (w.enkel) continue
      const s = Math.SQRT1_2
      y([P(a, u, z - f), P(a + f, u, z), P(a + f, ta, z), P(a, ta, z - f)], [(nx[0] + w.ez[0]) * s, 0, (nx[2] + w.ez[2]) * s], w.ez)
      y([P(b, u, z - f), P(b - f, u, z), P(b - f, tb, z), P(b, tb, z - f)], [(w.ex[0] + w.ez[0]) * s, 0, (w.ex[2] + w.ez[2]) * s], w.ez)
      y([P(a, u, 0), P(b, u, 0), P(b, u, z), P(a, u, z)], [0, -1, 0], w.ex)
      if (v < 90) y([P(a, ta, 0), P(b, tb, 0), P(b, tb, z), P(a, ta, z)], Y, w.ex)
    }
  }
  // Knutbrädor, sticker ut förbi hörnet så att brädan på andra väggen möter baksidan
  const kn = (a: number, b: number) => {
    const h = Math.min(topp(Math.max(0, a)), topp(Math.min(B, b)))
    tra.lada(P(0, 0, 0), w.ex, Y, w.ez, [a, b, ner - 0.02, h, -0.002, KNUT.tjock], ton(w.vit, 0.96 + rnd() * 0.06), [0.3, 0.12, ao, 0.5], { fas: 0.004, utan: 'z', uv0: [rnd() * 3, rnd() * 3] })
  }
  if (k0) kn(-KNUT.tjock, k0)
  if (k1) kn(B - k1, B + KNUT.tjock)
  // Sockel, indragen, med smygande droppkant
  if (w.sockel !== false) {
    let bitar: number[][][] = [[[0, -0.3], [B, -0.3], [B, ner + 0.02], [0, ner + 0.02]]]
    for (const o of omr) bitar = bitar.flatMap((q) => utanfor(q, o))
    for (const q of bitar) betong.yta(q.map(([x, y]) => P(x, y, -0.022)), w.ez, w.ex, Y, w.sockelfarg, (p) => [0, 0, 0.45 + 0.4 * mjuk(0.16, 0, p[1]), 0.5])
    let kant: number[][][] = [[[0, 0], [B, 0], [B, 1], [0, 1]]]
    for (const h of hal) if (h.y0 < ner) kant = kant.flatMap((q) => { const [i, u] = dela(q, (e) => e[0] - h.x0), [, v] = dela(i, (e) => h.x1 - e[0]); return [u, v].filter((e) => e.length) })
    for (const q of kant) tra.yta(q.map(([x, z]) => P(x, ner, -0.022 + z * 0.022)), [0, -1, 0], w.ex, w.ez, ton(w.fasad, 0.6), [0, 0.5, 0.4, 0.5])
  }
}

/** Pärlspont: brädor med spår. o = hörn, ex = tvärs brädorna, ey = längs, n = synlig sida. kontur i (x, y). */
export function parlspont(tra: Nat, o: V3, ex: V3, ey: V3, n: V3, kontur: [number, number][], c: V3, ao: number, rnd: () => number, enkel = false, delning = 0.12) {
  const P = bas(o, ex, ey, n), x0 = Math.min(...kontur.map((p) => p[0])), x1 = Math.max(...kontur.map((p) => p[0])), antal = Math.max(1, Math.round((x1 - x0) / delning)), b = (x1 - x0) / antal, s = 0.006
  for (let i = 0; i < antal; i++) {
    const a = x0 + i * b, f = ton(c, 0.95 + rnd() * 0.07), uv0: [number, number] = [rnd() * 3, rnd() * 3], D: V4 = [0.3, 0.1, ao, 0.5]
    const remsa = (u: number, v: number, du: number, dv: number, nn: V3, d: V4) => {
      let q: number[][] = kontur
      q = dela(q, (e) => e[0] - u)[0]
      if (q.length) q = dela(q, (e) => v - e[0])[0]
      if (q.length) tra.yta(q.map(([x, y]) => P(x, y, du + ((x - u) / (v - u)) * (dv - du))), nn, ex, ey, f, d, uv0)
    }
    if (enkel) { remsa(a, a + b, 0, 0, n, D); continue }
    remsa(a + s, a + b - s, 0, 0, n, D)
    const m: V4 = [0.3, 0.1, ao * 0.5, 0.5], k = 0.8, l = 0.6
    remsa(a, a + s, -0.007, 0, [n[0] * l - ex[0] * k, n[1] * l - ex[1] * k, n[2] * l - ex[2] * k], m)
    remsa(a + b - s, a + b, 0, -0.007, [n[0] * l + ex[0] * k, n[1] * l + ex[1] * k, n[2] * l + ex[2] * k], m)
  }
}
