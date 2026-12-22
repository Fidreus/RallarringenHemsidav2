// Vindskivor, takfot, hängrännor, stuprör och plåtbeslag.
import { bas, enhet, farg, minus, plus, type Nat, type V3, type V4 } from './geo'

const Y: V3 = [0, 1, 0]
const vit: V4 = [0.38, 0, 1, 1]

/**
 * Vindskiva längs en takkant. A = kantens nederände på takytan, L = längd längs taket, v = uppför, n = takets normal, ut = vågrätt utåt.
 * nock = tan(lutning) om skivan ska geras lodrätt i nocken.
 */
export function vindskiva(tra: Nat, plat: Nat, A: V3, v: V3, n: V3, ut: V3, L: number, c: V3, o: { nock?: number; start?: number; ao?: number; rnd: () => number }) {
  const P = bas(A, ut, v, n), s0 = o.start ?? -0.035, t = o.nock ?? 0, r = o.rnd, ao = o.ao ?? 1
  // x utåt, y längs taket, z från takytan. Den övre änden följer nocklinjen: s = L + h·tan
  const brada = (x0: number, x1: number, z0: number, z1: number, nedLod = 0) => {
    const uv0: [number, number] = [r() * 3, r() * 3], D: V4 = [0.6, 0.6, ao, 0.5], e = (z: number) => L + z * t, a = (z: number) => s0 + z * nedLod
    const y = (p: V3[], nn: V3, eu: V3) => tra.yta(p, nn, eu, v, c, D, uv0), neg = (q: V3): V3 => [-q[0], -q[1], -q[2]]
    y([P(x1, a(z0), z0), P(x1, e(z0), z0), P(x1, e(z1), z1), P(x1, a(z1), z1)], ut, n)
    y([P(x0, a(z0), z0), P(x0, e(z0), z0), P(x0, e(z1), z1), P(x0, a(z1), z1)], neg(ut), n)
    y([P(x0, a(z1), z1), P(x1, a(z1), z1), P(x1, e(z1), z1), P(x0, e(z1), z1)], n, ut)
    y([P(x0, a(z0), z0), P(x1, a(z0), z0), P(x1, e(z0), z0), P(x0, e(z0), z0)], neg(n), ut)
    y([P(x0, a(z0), z0), P(x1, a(z0), z0), P(x1, a(z1), z1), P(x0, a(z1), z1)], neg(v), ut)
    if (!t) y([P(x0, e(z0), z0), P(x1, e(z0), z0), P(x1, e(z1), z1), P(x0, e(z1), z1)], v, ut)
  }
  brada(-0.004, 0.022, -0.215, -0.07) // undre skivan
  brada(0.022, 0.044, -0.098, 0.03) // övre, omlott
  brada(-0.115, 0.066, 0.031, 0.053) // täckbräda
  brada(-0.112, -0.09, -0.04, 0.031) // insida mot pannorna
  // Ståndplåt mot pannorna
  const g = farg('#8d8f90'), Q = P
  plat.yta([Q(-0.165, 0.02, 0.008), Q(-0.112, 0.02, 0.012), Q(-0.112, L, 0.012), Q(-0.165, L, 0.008)], n, ut, v, g, [0.45, 0.6, 0.7, 1])
}

/** Halvrund hängränna från A till B (överkantens mittlinje). ut = bort från huset. */
export function ranna(plat: Nat, A: V3, B: V3, ut: V3, c: V3, o: { skrap?: number; krok?: boolean; seg?: number } = {}) {
  const R = 0.0625, d = enhet(minus(B, A)), L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), P = bas(A, ut, Y, d), seg = o.seg ?? 8
  const prof: [number, number][] = [[-R, 0.012]]
  for (let i = 0; i <= seg; i++) { const a = Math.PI + (i / seg) * Math.PI; prof.push([Math.cos(a) * R, Math.sin(a) * R]) }
  // Vulst i framkant
  prof.push([R + 0.006, 0.006], [R + 0.004, 0.013], [R - 0.004, 0.012], [R - 0.006, 0.002])
  const m = prof.length - 1, del = Math.max(1, Math.round(L / 3))
  const h = d[0] * (ut[1] * 0 - ut[2]) + d[2] * ut[0] > 0 // riktning så att utsidan vänds utåt
  plat.rutnat(del, m, (i, j) => P(prof[j][0], prof[j][1], (i / del) * L), c, vit, !h)
  const inre = prof.slice(1, seg + 2).map(([x, y]) => [x * 0.95, y * 0.95 + 0.002] as [number, number])
  plat.rutnat(del, inre.length - 1, (i, j) => P(inre[j][0], inre[j][1], (i / del) * L), c, [0.5, 0, 0.45, 1], h)
  // Gavlar
  for (const e of [0, 1]) plat.yta(prof.slice(1, seg + 2).map(([x, y]) => P(x, y, e * L)), e ? d : [-d[0], -d[1], -d[2]], ut, Y, c, vit)
  for (const e of [0, 1]) plat.yta(prof.slice(1, seg + 2).map(([x, y]) => P(x, y, e ? L - 0.003 : 0.003)), e ? [-d[0], -d[1], -d[2]] : d, ut, Y, c, vit)
  // Barr och jord i botten
  if (o.skrap) plat.rutnat(Math.ceil(L / 0.25), 1, (i, j) => P(-0.05 + j * 0.1, -0.034 + 0.012 * Math.sin(i * 2.7) * o.skrap!, Math.min(L - 0.004, Math.max(0.004, i * 0.25))), farg('#3a3126'), [0.95, 0, 0.6, 1], !h)
  if (o.krok !== false) {
    const antal = Math.max(2, Math.round(L / 0.8))
    for (let k = 0; k < antal; k++) {
      const s = ((k + 0.5) / antal) * L, w = 0.012, kr = prof.slice(1, m).map(([x, y]) => [x * 1.035, y * 1.035] as [number, number])
      plat.rutnat(1, kr.length - 1, (i, j) => P(kr[j][0], kr[j][1], s - w + i * 2 * w), c, vit, !h)
    }
  }
}

/** Rundar hörnen på en polygonlinje. */
export function rundad(p: V3[], r: number, steg = 4): V3[] {
  const ut: V3[] = [p[0]]
  for (let i = 1; i < p.length - 1; i++) {
    const a = minus(p[i - 1], p[i]), b = minus(p[i + 1], p[i]), la = Math.hypot(...a), lb = Math.hypot(...b), q = Math.min(r, la * 0.45, lb * 0.45), s = plus(p[i], a, q / la), e = plus(p[i], b, q / lb)
    for (let k = 0; k <= steg; k++) { const t = k / steg, u = 1 - t; ut.push([0, 1, 2].map((j) => u * u * s[j] + 2 * u * t * p[i][j] + t * t * e[j]) as V3) }
  }
  ut.push(p[p.length - 1])
  return ut
}

/** Stuprör: tapp under rännan, svanhals in till väggen, rakt ner, utkastare. fram = riktningen utkastaren pekar. */
export function stupror(plat: Nat, topp: V3, vagg: V3, knaY: [number, number], fram: V3, c: V3, seg: number) {
  const r = 0.041, g: V4 = [0.36, 0, 1, 0]
  const linje: V3[] = [topp, [topp[0], knaY[0], topp[2]], [vagg[0], knaY[1], vagg[2]], [vagg[0], 0.2, vagg[2]], plus([vagg[0], 0.07, vagg[2]], fram, 0.15)]
  plat.ror(rundad(linje, 0.1, seg > 8 ? 4 : 2), r, seg, c, g, true)
  // Muffar och svep
  const muff = (y0: number, y1: number, k: number) => plat.ror([[vagg[0], y0, vagg[2]], [vagg[0], y1, vagg[2]]], k, seg, c, g, true)
  muff(knaY[1] - 0.17, knaY[1] - 0.12, r + 0.005)
  muff(0.24, 0.3, r + 0.005)
  for (const y of [0.55, (knaY[1] + 0.45) / 2 + 0.25]) muff(y, y + 0.022, r + 0.006)
  plat.ror([plus(topp, Y, 0.03), plus(topp, Y, -0.03)], (k) => (k ? r + 0.004 : r + 0.02), seg, c, g)
}
