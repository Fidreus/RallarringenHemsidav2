// Snötäcke på taken. Varje hörn vet var det ligger när snön är som djupast (data.xyz) och växer dit med uSno.
import { bas, brus2, dela, enhet, kryss, langd, minus, mjuk, plus, utanfor, type Horn, type Nat, type V3 } from './geo'
import { paTak, type Takfall } from './pannor'

export interface SnoVal {
  /** Yttre gränser i u, och om kanten är fri (rundas) eller går mot vägg/ränndal. */
  u0: number
  u1: number
  fri: [boolean, boolean]
  tan: number
  djup?: number
  /** Meter mellan rutnätets linjer. */
  tat: number
  /** Områden som skärs bort, mätt i husets koordinater. */
  bort?: ((p: V3) => number)[][]
  inom?: ((p: V3) => number)[]
  /** Saker som sticker upp ur taket: [u0, u1, v0, v1, öppet]. Öppet = inget snöskikt i hålet, annars sluter snön tätt om saken. */
  hal?: [number, number, number, number, 0 | 1][]
  /** Snön är djupare nära noll av den här funktionen (ränndal). */
  dal?: (p: V3) => number
  /** Hur mycket snön dragit sig tillbaka från takfoten, 0..1. */
  ras?: number
  nock?: boolean
}

const linjer = (a: number, b: number, tat: number, fri: [boolean, boolean], extra: number[]) => {
  const s = new Set<number>(), kant = [0, 0.012, 0.035, 0.07, 0.12, 0.2]
  if (fri[0]) kant.forEach((k) => s.add(a + k)); else s.add(a)
  if (fri[1]) kant.forEach((k) => s.add(b - k)); else s.add(b)
  const n = Math.ceil((b - a) / tat)
  for (let i = 1; i < n; i++) s.add(a + ((b - a) * i) / n)
  extra.forEach((x) => { if (x > a && x < b) s.add(x) })
  const l = [...s].sort((x, y) => x - y), ut = [l[0]]
  for (const x of l) if (x - ut[ut.length - 1] > 0.0115) ut.push(x)
  ut[ut.length - 1] = b
  return ut
}

/** Snötäcken som möts i en ränndal går så här långt in i varandra, annars syns en springa. */
const LAPP = 0.05

export function laggSno(nat: Nat, t: Takfall, o: SnoVal) {
  const P = paTak(t), djup = o.djup ?? 0.115, ras = o.ras ?? 1, hal = o.hal ?? []
  const runt = (a: number, b: number) => [a - 0.18, a - 0.1, a - 0.04, a, b, b + 0.04, b + 0.1, b + 0.18]
  const U = linjer(o.u0, o.u1, o.tat, o.fri, hal.flatMap((h) => runt(h[0], h[1])))
  const extra = [0.05, 0.12, ...hal.flatMap((h) => runt(h[2], h[3]))], ner = Math.min(1.5, t.L * 0.5)
  const W = [...linjer(0, ner, o.tat, [false, false], extra), ...linjer(ner, t.L, o.tat * 1.5, [false, o.nock !== false], extra).slice(1)] // glesare högre upp, långt från ögat
  const nos = o.tat > 0.2 ? [-70, 0, 50] : [-75, -35, 5, 40, 68]
  const e = (d: number, r: number) => { const q = 1 - Math.min(1, Math.max(0, d / r)); return Math.sqrt(1 - q * q) }
  const retur = (u: number) => { const p = P(u, 0, 0), s = p[0] * Math.abs(t.u[0]) + p[2] * Math.abs(t.u[2]); return ras * (0.42 * mjuk(0.22, 0.85, brus2(s / 0.8, 3.3, 24) * 0.75 + brus2(s / 2.3, 8.1, 27) * 0.5) + 0.02 * (brus2(s / 0.21, 1, 4) + 1)) }
  const hojd = (u: number, v: number, kanter = true) => {
    const p = P(u, v, 0), gu = p[0] * Math.abs(t.u[0]) + p[2] * Math.abs(t.u[2]), n1 = brus2(p[0] / 1.25, p[2] / 1.25, 7), n2 = brus2(p[0] / 0.33, p[2] / 0.33, 9)
    // Drivor tvärs fallet, långa längs takfoten och skarpare på krönet
    const vind = brus2(gu / 2.9 + 0.5 * brus2(gu / 1.7, v / 1.9, 51), v / 1.15, 52), dyn = (1 - Math.abs(vind)) * 0.9 - 0.52
    let T = djup * (1 + 0.42 * dyn + 0.3 * n1 + 0.12 * n2)
    if (o.nock !== false) T *= 0.55 + 0.45 * mjuk(0.06 + n2 * 0.05, 0.5 + n1 * 0.2, t.L - v)
    if (o.dal) T += 0.1 * Math.exp(-((o.dal(p) / (0.32 + 0.08 * n1)) ** 2))
    // Där ett sjok gått i takfoten finns ett grunt spår kvar ovanför, och en vall i nederkanten
    const rt = retur(u), spar = ras ? rt / (0.42 * ras) : 0
    T *= 1 - 0.38 * spar * (1 - mjuk(0.7, 2.1, v)) + 0.3 * spar * Math.exp(-(((v - rt - 0.14) / 0.12) ** 2))
    let B = -0.02
    if (!kanter) return T
    if (o.fri[0]) { T *= e(u - o.u0, 0.1); B = Math.max(B, 0.06 - 0.08 * mjuk(0.12, 0.5, u - o.u0)) }
    if (o.fri[1]) { T *= e(o.u1 - u, 0.1); B = Math.max(B, 0.06 - 0.08 * mjuk(0.12, 0.5, o.u1 - u)) }
    for (const h of hal) {
      const du = Math.max(h[0] - u, 0, u - h[1]), d = Math.hypot(du, Math.max(h[2] - v, 0, v - h[3]))
      // Drivan samlas ovanför hindret, i lä nedanför är det tunt
      const bredd = 1 - mjuk(0, 0.35, du)
      if (v > h[3]) T += 0.085 * bredd * Math.exp(-(((v - h[3] - 0.22) / 0.26) ** 2))
      else if (v < h[2]) T *= 1 - 0.35 * bredd * (1 - mjuk(0.1, 0.8, h[2] - v))
      if (h[4]) { T *= e(d, 0.14); if (d <= 0) B = -0.05 } else T *= 0.55 + 0.45 * e(d, 0.12)
    }
    return B + T
  }
  const rad: { p: V3; b: V3 }[][] = U.map((u) => {
    const rt = retur(u), ut: { p: V3; b: V3 }[] = [], v0 = rt + 0.03, H0 = hojd(u, v0 + 0.05)
    for (const g of nos) { const a = (g * Math.PI) / 180; ut.push({ p: P(u, v0 - Math.cos(a) * Math.min(0.075, (H0 + 0.02) * 0.6), -0.02 + ((H0 + 0.02) * (1 + Math.sin(a))) / 2), b: P(u, v0, -0.024) }) }
    for (const w of W) {
      const v = Math.min(t.L, w + 0.03 + rt * (1 - Math.min(1, w / 1.5))), h = v < v0 + 0.1 ? H0 + (hojd(u, v0 + 0.1) - H0) * ((v - v0) / 0.1) : hojd(u, v)
      const slut = w === W[W.length - 1] && o.nock !== false
      ut.push({ p: P(u, slut ? t.L + h * o.tan : v, h), b: P(u, slut ? t.L : v, -0.024) })
    }
    return ut
  })
  // Svackor blir mörkare och ryggar ljusare: höjden jämförd med den en halvmeter bort
  const H = U.map((u) => W.map((w) => hojd(u, Math.min(t.L, w + 0.03), false))), grannarna = (l: number[], k: number, m: number) => { let a = k; while (a > 0 && l[k] - l[a] < m) a--; let c = k; while (c < l.length - 1 && l[c] - l[k] < m) c++; return [a, c] }
  const gi = U.map((_, i) => grannarna(U, i, 0.45)), gj = W.map((_, j) => grannarna(W, j, 0.45))
  const svacka = (i: number, j: number) => { const [a, c] = gi[i], [f, g] = gj[j], x = (H[a][j] + H[c][j] + H[i][f] + H[i][g]) / 4 - H[i][j]; return Math.min(1, Math.max(-1, x / 0.024)) }
  const ni = rad.length, nj = rad[0].length, inom = (o.inom ?? []).map((f) => (p: V3) => f(p) + LAPP), bort = (o.bort ?? []).map((r) => r.map((f) => (p: V3) => f(p) - LAPP)), plan = [...inom.map((f) => [f]), ...bort]
  const bagar = rad.map(() => 0), horn: Horn[][] = rad.map((r, i) => r.map(({ p, b }, j) => {
    const n = enhet(kryss(minus(rad[Math.min(ni - 1, i + 1)][j].p, rad[Math.max(0, i - 1)][j].p), minus(r[Math.min(nj - 1, j + 1)].p, r[Math.max(0, j - 1)].p)))
    if (j) bagar[i] += langd(minus(p, r[j - 1].p))
    return [...b, ...n, U[i], bagar[i], 1, 1, 1, p[0] - b[0], p[1] - b[1], p[2] - b[2], j < nos.length ? 0.25 : svacka(i, j - nos.length)]
  }))
  const i0 = horn.map((r) => r.map(() => -1)), idx = (i: number, j: number) => {
    if (i0[i][j] < 0) { const h = horn[i][j]; i0[i][j] = nat.horn([h[0], h[1], h[2]], [h[3], h[4], h[5]], h[6], h[7], [1, 1, 1], [h[11], h[12], h[13], h[14]]) }
    return i0[i][j]
  }
  const lage = (h: Horn): V3 => [h[0] + h[11], h[1] + h[12], h[2] + h[13]]
  for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) {
    const um = (U[i] + U[i + 1]) / 2, jw = j - nos.length
    if (jw >= 0 && hal.some((h) => um > h[0] && um < h[1] && W[jw] >= h[2] - 0.001 && W[jw + 1] <= h[3] + 0.001 && h[4])) continue
    const q = [horn[i][j], horn[i + 1][j], horn[i + 1][j + 1], horn[i][j + 1]]
    let nara = false, borta = false
    for (const omr of plan) for (const f of omr) if (q.some((h) => Math.abs(f(lage(h))) < o.tat * 1.6)) nara = true
    if (!nara) {
      borta = inom.some((f) => f(lage(q[0])) < 0) || bort.some((r) => r.every((f) => f(lage(q[0])) > 0))
      if (!borta) nat.i.push(idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j), idx(i + 1, j + 1), idx(i, j + 1))
      continue
    }
    let bitar: Horn[][] = [q]
    for (const f of inom) bitar = bitar.map((b) => dela(b, (h) => f(lage(h)))[0]).filter((b) => b.length)
    for (const r of bort) bitar = bitar.flatMap((b) => utanfor(b, r.map((f) => (h: Horn) => f(lage(h)))))
    bitar.forEach((b) => nat.polygonHorn(b))
  }
}

/** Rund snökudde på en liten vågrät yta. a, b = halva sidorna. */
export function snokudde(nat: Nat, o: V3, ex: V3, ez: V3, a: number, b: number, h: number, seg = 12) {
  const P = bas(o, ex, [0, 1, 0], ez), sup = (x: number) => Math.sign(x) * Math.abs(x) ** 0.5
  const ut: V3[][] = []
  for (let i = 0; i <= seg; i++) {
    const v = (-(i % seg) / seg) * Math.PI * 2, rad: V3[] = []
    for (let j = 0; j <= 4; j++) { const w = (j / 4) * Math.PI * 0.5, c = Math.cos(w) ** 0.6; rad.push(P(sup(Math.cos(v)) * a * c, Math.sin(w) * h * (1 + 0.12 * brus2(o[0] * 9 + i, o[2] * 7 + j)), sup(Math.sin(v)) * b * c)) }
    ut.push(rad)
  }
  const s = nat.p.length / 3
  nat.rutnat(seg, 4, (i, j) => ut[i][j], [1, 1, 1], [0, 0, 0, 0], false, true)
  // Flytta ner allt till ytan och lägg lyftet i data
  for (let k = s; k < nat.p.length / 3; k++) { const y = nat.p[k * 3 + 1] - o[1]; nat.p[k * 3 + 1] = o[1] - 0.004; nat.d[k * 4 + 1] = y + 0.004 }
}

/** Snö som ligger kvar i sjok på nockpannorna. */
export function nocksno(nat: Nat, A: V3, B: V3, sida: V3, djup: number, tat: number, seg: number) {
  const d = enhet(minus(B, A)), L = langd(minus(B, A)), n = Math.ceil(L / tat), R = 0.153, b = nat.p.length / 3
  const tj = (s: number, a: number) => {
    const p = plus(A, d, s), m = brus2(p[0] * 0.75 + p[2] * 0.9, 4.4, 41) * 0.6 + brus2(p[0] * 2.6 + p[2] * 2.9, 1.7, 42) * 0.4, v = mjuk(-0.72, -0.3, m) * mjuk(0, 0.08, s) * mjuk(0, 0.08, L - s)
    return djup * v * (1 + 0.25 * brus2(s * 7, a * 2, 43)) * Math.sqrt(Math.max(0, 1 - (a / (1.5 + 0.18 * brus2(s * 4, a > 0 ? 9 : 5, 44))) ** 2))
  }
  const P = (i: number, j: number, t: number): V3 => { const s = (i / n) * L, a = -1.95 + (j / seg) * 3.9, r = t ? R + tj(s, a) - 0.006 : 0.118; return plus(plus(plus(A, d, s), sida, Math.sin(a) * r), [0, 1, 0], Math.cos(a) * r * 0.92 - 0.03 + (t ? tj(s, a) * 0.3 : 0)) }
  nat.rutnat(n, seg, (i, j) => P(i, j, 1), [1, 1, 1], [0, 0, 0, 0], kryss(d, sida)[1] < 0)
  for (let i = 0; i <= n; i++) for (let j = 0; j <= seg; j++) {
    const k = b + i * (seg + 1) + j, p = P(i, j, 0)
    for (let e = 0; e < 3; e++) { nat.d[k * 4 + e] = nat.p[k * 3 + e] - p[e]; nat.p[k * 3 + e] = p[e] }
  }
}

/** Istappar längs en rännkant, i grupper. */
export function laggIstappar(nat: Nat, A: V3, B: V3, tathet: number, rnd: () => number) {
  const L = langd(minus(B, A))
  for (let s = rnd() * 0.2; s < L; s += (0.03 + rnd() * 0.085) / tathet) {
    const grupp = mjuk(-0.15, 0.55, brus2(s * 0.9 + A[0], A[2], 31)), ll = grupp * (0.05 + 0.36 * rnd() ** 1.7) + (rnd() < 0.12 ? 0.06 : 0)
    if (ll < 0.03) continue
    const r = 0.005 + ll * 0.03, p = plus(A, minus(B, A), s / L), b = nat.p.length / 3, kr = (rnd() - 0.5) * 0.015
    nat.ror([0, 0.1, 0.35, 0.7, 1].map((k) => [p[0] + kr * k * k, p[1] - ll * k, p[2]] as V3), (k) => [r * 1.7, r * 1.05, r * 0.75, r * 0.42, 0.0006][k] * (1 + 0.15 * Math.sin(k * 5 + s * 9)), 6, [1, 1, 1], [0, 0, 0, 0])
    for (let k = b; k < nat.p.length / 3; k++) for (let j = 0; j < 3; j++) { nat.d[k * 4 + j] = nat.p[k * 3 + j] - p[j]; nat.p[k * 3 + j] = p[j] }
  }
}
