/** Så många trianglar en del får rita i en bild, i tusental. Skuggkartor räknas för sig. verktyg/serie.mjs larmar när det blir fler. */
import type { Kvalitet } from '../varld/typer'
import type { Visning } from './adress'

/** Provbiten, resten av gatan (samma id som i varld/gata/index.ts) och sist det som rör sig och lyser: de på gatan, raketerna och natthimlen. */
const DELAR = ['hus', 'grannar', 'bilar', 'jul', 'mark', 'oppningar', 'vaxter', 'gatumark', 'husA', 'husB', 'gatuvaxter', 'gatuprylar', 'gatujul', 'grannbilar', 'liv', 'nyar', 'ljus', 'trakten'] as const
/**
 * Strax över det största som uppmätts på gokartbanans varv i alla riktningar, framför varje hus och uppifrån.
 * Bilarna hos 66 är det mesta av sin del: den närmaste ritas med alla delar, och Model 3:ans front ensam tar mycket av det.
 * Livet är mätt från hela gatan åt alla håll under några minuter, med katter, harar och rådjur alldeles intill. Oftast är det en tiondel så mycket.
 * Trakten har tagit över skogen längst bort och det grova utanför tomterna. När den är framme ritar gatumark ungefär hälften så mycket: tillsammans högst 440, 200 och 117.
 * Nyår har egna tak för det som inte är jul: festen på gräset, stjärnhimlen och tablåns alla 40 platser i luften på en gång. 36 av dem har setts fulla vid tolvslaget.
 */
const TAK: Record<Kvalitet, Record<Exclude<Visning, 'vinter'>, number[]>> = {
  hog: {
    dag: [89, 60, 81, 0, 145, 46, 355, 322, 520, 165, 640, 96, 0, 60, 220, 0, 0, 207],
    jul: [83, 87, 88, 173, 153, 48, 285, 322, 560, 185, 570, 124, 206, 65, 215, 0, 0, 207],
    nyar: [83, 87, 88, 173, 153, 48, 285, 322, 560, 185, 570, 124, 206, 65, 265, 235, 19, 207]
  },
  mellan: {
    dag: [67, 60, 81, 0, 107, 34, 230, 138, 200, 150, 390, 56, 0, 60, 110, 0, 0, 118],
    jul: [48, 87, 88, 155, 118, 36, 192, 138, 215, 170, 370, 68, 135, 65, 105, 0, 0, 118],
    nyar: [48, 87, 88, 155, 118, 36, 192, 138, 215, 170, 370, 68, 135, 65, 135, 108, 17, 118]
  },
  lag: {
    dag: [37, 39, 81, 0, 78, 20, 120, 104, 200, 76, 130, 40, 0, 60, 48, 0, 0, 65],
    jul: [35, 56, 88, 95, 78, 20, 117, 104, 215, 76, 130, 52, 53, 65, 48, 0, 0, 65],
    nyar: [35, 56, 88, 95, 78, 20, 117, 104, 215, 85, 130, 52, 53, 65, 40, 43, 14, 65]
  }
}
const SKUGGA: Record<Kvalitet, number> = { hog: 800, mellan: 540, lag: 330 } // per karta. Störst uppifrån, nere på gatan omkring 200 i lag
/** Hela bilden: trianglar i tusental och ritanrop, från vilken plats som helst på gatan. */
const HELT: Record<Kvalitet, [trianglar: number, anrop: number]> = { hog: [2090, 210], mellan: [1310, 200], lag: [900, 155] }
/** Så mycket mer på nyår: folket på gräset, raketerna, röken och stjärnorna. */
const NYAR: Record<Kvalitet, [trianglar: number, anrop: number]> = { hog: [0, 25], mellan: [35, 20], lag: [15, 15] }

export type Rakning = Record<string, [trianglar: number, anrop: number]>

/** Vad som går över taket, som text. Vintern är jul med färre på gatan. */
export function overTaket(bild: Rakning, skugga: Rakning, kvalitet: Kvalitet, lage: Visning) {
  const ut: string[] = [], k = (n: number) => Math.round(n / 1000), summa = (r: Rakning, i: 0 | 1) => Object.values(r).reduce((a, q) => a + q[i], 0)
  DELAR.forEach((d, i) => { const n = k(bild[d]?.[0] ?? 0), tak = TAK[kvalitet][lage === 'vinter' ? 'jul' : lage][i]; if (n > tak) ut.push(`${d} ${n}k av ${tak}k`) })
  const s = k(summa(skugga, 0)), [t, a] = HELT[kvalitet].map((x, i) => x + (lage === 'nyar' ? NYAR[kvalitet][i] : 0)), n = k(summa(bild, 0)), m = summa(bild, 1)
  if (s > SKUGGA[kvalitet]) ut.push(`skuggkarta ${s}k av ${SKUGGA[kvalitet]}k`)
  if (n > t) ut.push(`hela bilden ${n}k av ${t}k`)
  if (m > a) ut.push(`${m} ritanrop av ${a}`)
  return ut
}
