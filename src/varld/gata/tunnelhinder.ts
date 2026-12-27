/**
 * Det fasta vid gångtunnlarna: rörens sidor, kanten runt mynningarna och räckena på vägen ovanpå. Allt har en höjd, för här ligger två vägar över varandra:
 * det som stoppar den som är nere i röret får inte stoppa den på vägen, och tvärtom. Ren räkning utan three, för spelets regler.
 */
import { hojd } from './hojd'
import { RACKEN, ROR, VINGE, golv, halva, mynning, urRor } from './tunnel'

type Pt = [number, number]
/** En rak vägg från a till b. Den stoppar bara det som finns mellan höjderna y0 och y1 i världen. */
export interface Hojdvagg { a: Pt; b: Pt; slag: 'mur' | 'racke'; y0: number; y1: number }

export function tunnelvaggar(): Hojdvagg[] {
  const ut: Hojdvagg[] = []
  for (const r of ROR) {
    const g = golv(r, ...r.mitt), plat = r.slag === 'plat', p = (u: number, v: number): Pt => { const q = urRor(r, u, v); return [q[0], q[1]] }
    const mur = (u0: number, v0: number, u1: number, v1: number, lagst: number, hogst: number) => ut.push({ a: p(u0, v0), b: p(u1, v1), slag: 'mur', y0: g + lagst, y1: g + hogst })
    for (const t of [-1, 1]) mur(-r.tak[0], t * r.fot, r.tak[1], t * r.fot, -0.5, r.topp)
    for (const [a, tak, flack] of [[-1, r.tak[0], r.flack[0]], [1, r.tak[1], r.flack[1]]] as const) {
      const L = mynning(r, a), H = (s: number) => (plat ? Math.max(0, r.over - s / flack) : r.over + 0.15 - (s * (r.over - 0.3)) / L)
      // Sidorna i den öppna mynningen, lägre ju längre ut
      for (let i = 0; i < 4; i++) { const s = (L * i) / 4, e = (L * (i + 1)) / 4, ut0 = plat ? 0 : s * VINGE.ut, ut1 = plat ? 0 : e * VINGE.ut; for (const t of [-1, 1]) mur(a * (tak + s), t * (r.fot + ut0), a * (tak + e), t * (r.fot + ut1), -0.5, H(s) + 0.25) }
      // Kanten ovanför öppningen: den stoppar den som kommer på slänten, men den som är nere kör in under
      if (plat) for (const [h0, h1] of [[1.5, 2.1], [2.1, 2.5], [2.5, r.topp]]) for (const t of [-1, 1]) mur(a * (tak + (r.over - h0) * flack), t * Math.max(0, halva(r, h0)), a * (tak + (r.over - h1) * flack), t * Math.max(0, halva(r, h1)), h0 - 0.1, h1 + 0.3)
      else mur(a * tak, -r.bred, a * tak, r.bred, r.topp, r.over + 0.2)
    }
  }
  for (const { h, linje } of RACKEN) for (let i = 1; i < linje.length; i++) {
    const [a, b] = [linje[i - 1], linje[i]], y = [hojd(a[0], a[1]), hojd(b[0], b[1])]
    ut.push({ a: [a[0], a[1]], b: [b[0], b[1]], slag: 'racke', y0: Math.min(...y) - 0.2, y1: Math.max(...y) + h })
  }
  return ut
}
