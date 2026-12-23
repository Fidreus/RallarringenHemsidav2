/** Så många trianglar en del får rita i en bild, i tusental. Skuggkartor räknas för sig. verktyg/serie.mjs larmar när det blir fler. */
import type { Kvalitet, Lage } from '../varld/typer'

/** Provbiten, och sedan resten av gatan (samma id som i varld/gata/index.ts). */
const DELAR = ['hus', 'grannar', 'bilar', 'jul', 'mark', 'oppningar', 'vaxter', 'gatumark', 'husA', 'husB', 'gatuvaxter', 'gatuprylar', 'gatujul'] as const
const TAK: Record<Kvalitet, Record<Lage, number[]>> = {
  hog: { dag: [100, 105, 160, 0, 145, 50, 370, 260, 580, 215, 420, 310, 0], jul: [85, 150, 160, 180, 155, 50, 280, 260, 620, 235, 400, 420, 205] },
  mellan: { dag: [80, 105, 125, 0, 120, 35, 250, 90, 235, 200, 260, 135, 0], jul: [50, 150, 125, 150, 120, 38, 240, 90, 250, 220, 240, 175, 140] },
  lag: { dag: [40, 85, 70, 0, 80, 22, 110, 64, 230, 82, 140, 90, 0], jul: [40, 85, 70, 98, 80, 22, 115, 64, 245, 86, 130, 120, 82] }
}
const SKUGGA: Record<Kvalitet, number> = { hog: 800, mellan: 540, lag: 330 } // per karta. Störst uppifrån, nere på gatan omkring 200 i lag
/** Hela bilden: trianglar i tusental och ritanrop, från vilken plats som helst på gatan. */
const HELT: Record<Kvalitet, [trianglar: number, anrop: number]> = { hog: [2400, 260], mellan: [1500, 260], lag: [900, 180] }

export type Rakning = Record<string, [trianglar: number, anrop: number]>

/** Vad som går över taket, som text. */
export function overTaket(bild: Rakning, skugga: Rakning, kvalitet: Kvalitet, lage: Lage) {
  const ut: string[] = [], k = (n: number) => Math.round(n / 1000), summa = (r: Rakning, i: 0 | 1) => Object.values(r).reduce((a, q) => a + q[i], 0)
  DELAR.forEach((d, i) => { const n = k(bild[d]?.[0] ?? 0), tak = TAK[kvalitet][lage][i]; if (n > tak) ut.push(`${d} ${n}k av ${tak}k`) })
  const s = k(summa(skugga, 0)), [t, a] = HELT[kvalitet], n = k(summa(bild, 0)), m = summa(bild, 1)
  if (s > SKUGGA[kvalitet]) ut.push(`skuggkarta ${s}k av ${SKUGGA[kvalitet]}k`)
  if (n > t) ut.push(`hela bilden ${n}k av ${t}k`)
  if (m > a) ut.push(`${m} ritanrop av ${a}`)
  return ut
}
