/** Så många trianglar en del får rita i en bild, i tusental. Skuggkartor räknas för sig. verktyg/serie.mjs larmar när det blir fler. */
import type { Kvalitet, Lage } from '../varld/typer'

const DELAR = ['hus', 'grannar', 'bilar', 'jul', 'mark', 'oppningar', 'vaxter'] as const
const TAK: Record<Kvalitet, Record<Lage, number[]>> = {
  hog: { dag: [100, 95, 130, 0, 140, 45, 360], jul: [80, 150, 130, 170, 130, 45, 280] },
  mellan: { dag: [80, 90, 125, 0, 120, 35, 250], jul: [45, 130, 125, 150, 110, 35, 240] },
  lag: { dag: [35, 80, 60, 0, 70, 15, 95], jul: [35, 80, 60, 90, 70, 15, 95] }
}
const SKUGGA = 200 // per karta

export type Rakning = Record<string, [trianglar: number, anrop: number]>

/** Vad som går över taket, som text. */
export function overTaket(bild: Rakning, skugga: Rakning, kvalitet: Kvalitet, lage: Lage) {
  const ut: string[] = [], k = (n: number) => Math.round(n / 1000)
  DELAR.forEach((d, i) => { const n = k(bild[d]?.[0] ?? 0), tak = TAK[kvalitet][lage][i]; if (n > tak) ut.push(`${d} ${n}k av ${tak}k`) })
  const s = k(Object.values(skugga).reduce((a, [t]) => a + t, 0))
  if (s > SKUGGA) ut.push(`skuggkarta ${s}k av ${SKUGGA}k`)
  return ut
}
