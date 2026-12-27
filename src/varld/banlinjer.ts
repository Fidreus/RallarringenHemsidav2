/**
 * Gokartens långa banor, som världen ska hålla fria från snövallar, skog och annat. Ren räkning: allt kommer ur data/banor/, och en ny fil där
 * räknas med av sig själv. Gatans egen bana är inte med, den har sin linje i mark/plogfri.ts.
 */
import { klamp } from './triangel'

/** x, z och halva körytans bredd, i världens meter. */
export type Banpunkt = [x: number, z: number, halv: number]
export interface Banlinje {
  id: string
  /** Sluten slinga med ungefär två meter mellan punkterna, från mållinjen och i körriktningen. Den sista hör ihop med den första. */
  linje: Banpunkt[]
  /** Sträckorna i ordning, i meter från mållinjen. */
  delar: { namn: string; fran: number; till: number }[]
}
export const BANLINJER = Object.values(import.meta.glob<Banlinje>('../../data/banor/*.json', { eager: true, import: 'default' }))

/** Så långt utanför körytans kant räknas avståndet. Längre bort är svaret alltid LANGT. Snön och gräset frågar bara om de närmaste två metrarna, i hundratusentals punkter. */
const NARA = 3
const LANGT = Object.freeze({ d: 99, halv: 0 })

/** Sträckorna i varje ruta, sju tal var: x, z, vägen till nästa punkt (x, z), dess längd i kvadrat, halva bredden och hur mycket den ändras. */
const RUTA = 4, rutor = new Map<number, number[]>(), nyckel = (i: number, j: number) => (i + 1000) * 2000 + j + 1000
for (const { linje } of BANLINJER) linje.forEach((a, i) => {
  const b = linje[(i + 1) % linje.length], m = NARA + Math.max(a[2], b[2]), ex = b[0] - a[0], ez = b[1] - a[1]
  const lo = (q: 0 | 1) => Math.floor((Math.min(a[q], b[q]) - m) / RUTA), hi = (q: 0 | 1) => Math.floor((Math.max(a[q], b[q]) + m) / RUTA)
  for (let x = lo(0); x <= hi(0); x++) for (let z = lo(1); z <= hi(1); z++) { const k = nyckel(x, z); (rutor.get(k) ?? rutor.set(k, []).get(k)!).push(a[0], a[1], ex, ez, ex * ex + ez * ez, a[2], b[2] - a[2]) }
})
/**
 * Avståndet `d` till banans mittlinje, och halva körytans bredd där. `d - halv` är avståndet till körytans kant, mindre än noll inne på banan.
 * Där två sträckor ligger nära varandra gäller den vars kant är närmast. Vid tunneln finns två på var sin höjd, och här syns ingen skillnad på dem.
 */
export function tillBanlinje(x: number, z: number): { readonly d: number; readonly halv: number } {
  const r = rutor.get(nyckel(Math.floor(x / RUTA), Math.floor(z / RUTA)))
  if (!r) return LANGT
  let d = 99, halv = 0
  for (let i = 0; i < r.length; i += 7) {
    const ex = r[i + 2], ez = r[i + 3], wx = x - r[i], wz = z - r[i + 1], t = klamp((wx * ex + wz * ez) / r[i + 4]), qx = wx - ex * t, qz = wz - ez * t, h = r[i + 5] + r[i + 6] * t, e = Math.sqrt(qx * qx + qz * qz)
    if (e - h < d - halv) { d = e; halv = h }
  }
  return d - halv > NARA ? LANGT : { d, halv }
}
