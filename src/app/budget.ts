/** Så många trianglar en del får rita i en bild, i tusental. Skuggkartor räknas för sig. verktyg/serie.mjs larmar när det blir fler. */
import type { Kvalitet, Lage } from '../varld/typer'

const DELAR = ['hus', 'grannar', 'bilar', 'jul', 'mark', 'oppningar', 'vaxter'] as const
const TAK: Record<Kvalitet, Record<Lage, number[]>> = {
  hog: { dag: [100, 105, 160, 0, 145, 45, 370], jul: [80, 150, 160, 170, 150, 45, 280] },
  mellan: { dag: [80, 105, 125, 0, 120, 35, 250], jul: [45, 150, 125, 150, 110, 35, 240] },
  lag: { dag: [35, 85, 70, 0, 75, 20, 95], jul: [35, 85, 70, 95, 75, 20, 95] }
}
const SKUGGA = 240 // per karta

export type Rakning = Record<string, [trianglar: number, anrop: number]>

/** Vad som går över taket, som text. */
export function overTaket(bild: Rakning, skugga: Rakning, kvalitet: Kvalitet, lage: Lage) {
  const ut: string[] = [], k = (n: number) => Math.round(n / 1000)
  DELAR.forEach((d, i) => { const n = k(bild[d]?.[0] ?? 0), tak = TAK[kvalitet][lage][i]; if (n > tak) ut.push(`${d} ${n}k av ${tak}k`) })
  const s = k(Object.values(skugga).reduce((a, [t]) => a + t, 0))
  if (s > SKUGGA) ut.push(`skuggkarta ${s}k av ${SKUGGA}k`)
  return ut
}
