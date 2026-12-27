/**
 * Var längs banan något är. På en bana som korsar sig själv (`bana.korsar`) säger läget i plan inte vilken av vägarna man är på, så allt som rör sig bär
 * med sig sin sträcka och frågar här. På gatan svarar `skilda` alltid nej, och hon räknas precis som förut.
 */
import type { Bana, Hopp } from './typer'

/** Sträckan `s` som plats i `punkter`: gissningen till `narmast`. */
export const bit = (bana: Bana, s: number) => { const n = bana.punkter.length, L = bana.langd; return Math.floor(((((s % L) + L) % L) / L) * n) % n }
/** Meter från a till b längs banan, kortaste vägen. Negativt om b ligger bakom. */
export const langs = (bana: Bana, a: number, b: number) => { const L = bana.langd, d = (b - a) % L; return d > L / 2 ? d - L : d < -L / 2 ? d + L : d }
/** Är de två på olika vägar som bara råkar ligga nära varandra? Mer än `m` meter isär längs banan räknas som det. */
export const skilda = (bana: Bana, a: number | undefined, b: number | undefined, m: number) => bana.korsar && a !== undefined && b !== undefined && Math.abs(langs(bana, a, b)) > m
/** Kan de två inte röra vid varandra? Som `skilda`, men där banan korsar sig själv i samma plan är det samma mark: den som är där är i vägen för alla. */
export const olikaPlan = (bana: Bana, a: number | undefined, b: number | undefined, m: number) => skilda(bana, a, b, m) && Math.abs(bana.profil(a!) - bana.profil(b!)) > 1
/** Hoppet man är på väg mot eller över: från satsen och fram till landningen. */
export function hoppVid(bana: Bana, s: number): Hopp | null {
  for (const h of bana.hopp) if (langs(bana, h.sats, s) >= 0 && langs(bana, s, h.landning) > 0) return h
  return null
}
