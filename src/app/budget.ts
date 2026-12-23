/** Så många trianglar en del får rita i en bild, i tusental. Skuggkartor räknas för sig. verktyg/serie.mjs larmar när det blir fler. */
import type { Kvalitet, Lage } from '../varld/typer'

/** Provbiten, och sedan resten av gatan (samma id som i varld/gata/index.ts). */
const DELAR = ['hus', 'grannar', 'bilar', 'jul', 'mark', 'oppningar', 'vaxter', 'gatumark', 'husA', 'husB', 'gatuvaxter', 'gatuprylar', 'gatujul', 'grannbilar'] as const
/** Strax över det största som uppmätts på gokartbanans varv i alla riktningar, framför varje hus och uppifrån. */
const TAK: Record<Kvalitet, Record<Lage, number[]>> = {
  hog: { dag: [89, 60, 65, 0, 145, 46, 355, 285, 520, 165, 640, 96, 0, 60], jul: [83, 87, 72, 173, 153, 48, 285, 285, 560, 185, 570, 124, 206, 65] },
  mellan: { dag: [67, 60, 65, 0, 107, 34, 230, 110, 200, 150, 390, 56, 0, 60], jul: [48, 87, 72, 155, 118, 36, 192, 110, 215, 170, 370, 68, 135, 65] },
  lag: { dag: [37, 39, 65, 0, 78, 20, 120, 78, 200, 67, 130, 40, 0, 60], jul: [35, 56, 72, 95, 78, 20, 117, 78, 215, 73, 130, 50, 53, 65] }
}
const SKUGGA: Record<Kvalitet, number> = { hog: 800, mellan: 540, lag: 330 } // per karta. Störst uppifrån, nere på gatan omkring 200 i lag
/** Hela bilden: trianglar i tusental och ritanrop, från vilken plats som helst på gatan. */
const HELT: Record<Kvalitet, [trianglar: number, anrop: number]> = { hog: [2090, 210], mellan: [1310, 200], lag: [900, 155] }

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
