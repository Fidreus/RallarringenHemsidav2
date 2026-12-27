/**
 * Skärningarna där stigarna går ner till gångtunnlarna: plan botten, gräsklädda slänter åt sidorna och slänten ovanför varje mynning. De läggs på den
 * uppmätta marken i hojd.ts, vars nät är för glest för dem. Måtten står i tunnel.ts. Ren räkning utan three.
 */
import type { Kvalitet } from '../typer'
import { ROR, RUND, VINGE, iRor, motStigen, mynning, oppet, utanfor, type Ror } from './tunnel'

/** Den lägsta och den högsta, med rundad övergång. Skiljer det mer än k är svaret exakt den ena. */
const minst = (a: number, b: number, k: number) => { const h = k - Math.abs(a - b); return h <= 0 ? Math.min(a, b) : Math.min(a, b) - (h * h) / (4 * k) }
const storst = (a: number, b: number, k: number) => -minst(-a, -b, k)
/** Så långt från stigen kan en slänt nå. */
const RACK = 14
const LADOR = ROR.map((r) => { const xs = r.stig.map((p) => p[0]), zs = r.stig.map((p) => p[1]); return { r, x0: Math.min(...xs) - RACK, x1: Math.max(...xs) + RACK, z0: Math.min(...zs) - RACK, z1: Math.max(...zs) + RACK } })

/** Marken i skärningen, där den orörda ligger på höjden y, som om mynningarna vore täckta: slänten går rakt över dem. */
function tackt(r: Ror, y: number, [d, botten]: [number, number], u: number, v: number): number {
  if (d > RACK) return y
  // Bottnen, en rundad fot och en rak slänt. Mellan vingmurarna är bottnen lika bred som öppningen, och smalnar av utanför dem
  const ute = utanfor(r, u), vinge = r.slag === 'betong' && ute < 11 ? r.bred + 0.4 - r.botten + VINGE.ut * Math.min(VINGE.langd, Math.max(0, ute)) : 0, smal = Math.min(1, Math.max(0, (11 - ute) / (11 - VINGE.langd)))
  const t = d - r.botten - vinge * smal * smal * (3 - 2 * smal), rund = 1.4, upp = botten + (t <= 0 ? 0 : t < rund ? (r.sida * t * t) / (2 * rund) : r.sida * (t - rund / 2))
  // Slänten ner från vägen till mynningen gäller bara intill röret: längre bort är det stigens egna slänter
  return minst(y, Math.abs(v) < 12 && ute < 9 ? storst(upp, botten + r.over - ute / r.flack[u < 0 ? 0 : 1], RUND) : upp, 0.7)
}
function lada(x: number, z: number) { for (const l of LADOR) if (x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1) return l.r }
/** Marken med skärningarna. Över röret är det vägen, i den öppna mynningen golvet. */
export function skarning(x: number, z: number, y: number): number {
  const r = lada(x, z)
  if (!r) return y
  const m = motStigen(r, x, z), [u, v] = iRor(r, x, z)
  return Math.abs(v) < oppet(r, u) ? m[1] : tackt(r, y, m, u, v)
}
/** Samma mark, men med slänten rakt över mynningarna: den som ritar den skär ut hålet själv. */
export function skarningTackt(x: number, z: number, y: number): number {
  const r = lada(x, z)
  return r ? tackt(r, y, motStigen(r, x, z), ...iRor(r, x, z)) : y
}
/** Öppet ner till tunnelns golv, med kragen runt om. */
export function iMynning(x: number, z: number, krage = 0.7): boolean {
  const r = lada(x, z)
  if (!r) return false
  const [u, v] = iRor(r, x, z), s = utanfor(r, u), langst = mynning(r, u)
  if (s < -krage || s > langst + krage) return false
  // Öppningen är smalast uppe vid taket: kragen räknas från det bredaste inom räckhåll
  const vid = (m: number) => { const q = Math.min(langst - 0.01, Math.max(0.01, m)); return oppet(r, u < 0 ? -r.tak[0] - q : r.tak[1] + q) }
  return Math.abs(v) - krage < Math.max(vid(s), vid(s + krage))
}
/** Här står inga träd och buskar: på stigen, och i slänterna närmast en mynning. */
export function rojt(x: number, z: number, R: number): boolean {
  const r = lada(x, z)
  if (!r) return false
  const [u, v] = iRor(r, x, z), s = utanfor(r, u)
  return motStigen(r, x, z)[0] < r.asfalt + 0.9 + R * 0.5 || (Math.abs(v) < 7.5 && s > -r.tak[0] && s < mynning(r, u) + 3)
}
/** Så stora rutor behöver marknätet i slänterna: en meter, två i lägre kvalitet. 99 utanför. */
export function skarningsruta(x: number, z: number, kval: Kvalitet): number {
  const r = lada(x, z)
  return r && motStigen(r, x, z)[0] < 10 ? (kval === 'hog' ? 1 : 2) : 99
}
