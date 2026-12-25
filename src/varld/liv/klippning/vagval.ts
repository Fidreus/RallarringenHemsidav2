/** Vägen runt elskåpen, klipparen och en katt för barnet på 12 när det går lös på mattan. I ramen för nr 12, utan three. */
import type { P2 } from '../../gata/data'
import { inom, KROPP, tillKlipparen, tillSkapen, LADA } from './bana'
import { KLIPPARE } from './matt'

type Pose = Readonly<{ X: number; Z: number; v: number; tipp: number }>
export interface Rum { klippare: Pose; /** Sådant som sitter i vägen. */ katter: readonly P2[] }
/** Så nära får mitten av barnet komma en katt. */
const KATT = 0.5
/** Meter från barnets kropp till närmaste kant, elskåp, klippare eller katt. */
export const ledigt = (R: Readonly<Rum>, X: number, Z: number) => { let d = Math.min(inom(X, Z), tillSkapen(X, Z), tillKlipparen(R.klippare, X, Z)) - KROPP; for (const k of R.katter) d = Math.min(d, Math.hypot(X - k[0], Z - k[1]) - KATT); return d }

/** Fritt hela vägen? Den som redan står trångt får gå ut därifrån. */
function rakt(R: Readonly<Rum>, a: P2, b: P2) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 0.06), da = Math.min(0.02, ledigt(R, a[0], a[1])), db = Math.min(0.02, ledigt(R, b[0], b[1]))
  for (let i = 1; i < n; i++) { const u = i / n, krav = u * l < 0.5 ? da : (1 - u) * l < 0.5 ? db : 0.02; if (ledigt(R, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u) < krav - 0.005) return false }
  return true
}
/** Kortaste vägen från a till b som en rad hörn, utan a. null = det går inte. */
export function vagen(R: Readonly<Rum>, a: P2, b: P2): P2[] | null {
  if (rakt(R, a, b)) return [b]
  const p: P2[] = [a, b], m = KROPP + 0.08, { X, Z, v } = R.klippare, s = Math.sin(v), c = Math.cos(v), h = KLIPPARE.bredd / 2 + m
  for (const x of [LADA.x0 - m, LADA.x1 + m]) for (const z of [LADA.z0 - m, LADA.z1 + m]) p.push([x, z])
  for (const x of [-h, h]) for (const z of [KLIPPARE.styre.z - 0.02 - m, KLIPPARE.nos + m]) p.push([X + x * c + z * s, Z - x * s + z * c])
  for (const k of R.katter) for (let i = 0; i < 6; i++) p.push([k[0] + Math.sin(i * 1.047) * (KATT + KROPP + 0.12), k[1] + Math.cos(i * 1.047) * (KATT + KROPP + 0.12)])
  const n = p.length, ok = p.map((q, i) => i < 2 || ledigt(R, q[0], q[1]) > 0.02), d: number[] = p.map((_, i) => (i ? 1e9 : 0)), fran = p.map(() => -1), klar = p.map(() => false)
  for (;;) {
    let i = -1
    for (let j = 0; j < n; j++) if (ok[j] && !klar[j] && d[j] < 1e9 && (i < 0 || d[j] < d[i])) i = j
    if (i < 0) return null
    if (i === 1) break
    klar[i] = true
    for (let j = 1; j < n; j++) { const e = d[i] + Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]); if (ok[j] && !klar[j] && e < d[j] && rakt(R, p[i], p[j])) { d[j] = e; fran[j] = i } }
  }
  const ut: P2[] = []
  for (let i = 1; i > 0; i = fran[i]) ut.unshift(p[i])
  return ut
}

/** Ett varv runt mattan en bit in från kanten, innanför elskåpen och klipparen. Börjar närmast (X, Z), och går åt vänster om `at` är 1. */
export function varvet(R: Readonly<Rum>, X: number, Z: number, at: 1 | -1): P2[] {
  const N = 40, mx = 5.4, mz = 2.9, r = Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2; let l = 0.4; while (l < 6 && inom(mx + Math.sin(a) * (l + 0.1), mz + Math.cos(a) * (l + 0.1)) > 0.55 && ledigt(R, mx + Math.sin(a) * (l + 0.1), mz + Math.cos(a) * (l + 0.1)) > 0.2) l += 0.05; return l })
  const jamn = (f: (a: number[]) => number, h: number) => { const q = [...r]; for (let i = 0; i < N; i++) r[i] = f(Array.from({ length: 2 * h + 1 }, (_, j) => q[(i + j - h + N) % N])) }
  jamn((a) => Math.min(...a), 1); jamn((a) => a.reduce((s, v) => s + v, 0) / a.length, 1)
  const p = r.map((l, i): P2 => { const a = (i / N) * Math.PI * 2; return [mx + Math.sin(a) * l, mz + Math.cos(a) * l] })
  let i0 = 0
  p.forEach((q, i) => { if (Math.hypot(q[0] - X, q[1] - Z) < Math.hypot(p[i0][0] - X, p[i0][1] - Z)) i0 = i })
  return Array.from({ length: N + 1 }, (_, i) => p[(((i0 + at * i) % N) + N) % N])
}
