/**
 * Vallen mot Kungsgårdsvägen bakom nr 60 till 70, mätt i drönarfotona: foten mot trädgårdarna, krönet och diket är avlästa i fotot från söder och höjden
 * ur två foton från olika håll. Den läggs ovanpå de uppmätta markhöjderna i hojd.ts, vars nät på två meter är för glest för slänterna. Vägen ligger kvar.
 * Från vägen och österut: vägren, dike, en låg rygg, den branta sidan, den breda toppen och slänten ner till gräsmattorna. På andra sidan vägen ligger en lägre vall.
 * Ren räkning utan three, som hojd.ts. Världskoordinater i meter.
 */
import type { Kvalitet } from '../typer'

const klamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const mjuk = (a: number, b: number, v: number) => { const t = klamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** Rak slänt från a till b med rundade ändar. */
const slant = (a: number, b: number, v: number) => { const t = klamp((v - a) / (b - a)), r = 0.24, k = 2 * r * (1 - r); return t < r ? (t * t) / k : t > 1 - r ? 1 - ((1 - t) * (1 - t)) / k : (t - r / 2) / (1 - r) }
const minst = (a: number, b: number) => { const h = Math.max(0.22 - Math.abs(a - b), 0); return Math.min(a, b) - (h * h) / 0.88 }
const kulle = (v: number) => Math.exp(-v * v)

/** Kungsgårdsvägens mitt (data/karta.json) och vallens fot mot trädgårdarna, som x längs z. Körbanan är åtta meter bred. */
export const vagmitt = (z: number) => -134.23 + z * (0.249 - z * (0.00069 + z * 3e-6)), fot = (z: number) => -98.95 - 0.048 * z
/** Krönet ligger knappt fem meter över gatan, drygt fem över gräsmattorna, och blir lägre bakom nr 70. */
const KRON = 4.95, krona = (z: number) => KRON - 0.8 * mjuk(44, 72, z)
const RUTA = { x0: -184, x1: -92, z0: -62, z1: 104 }

/** Hur mycket vallarna höjer marken i en punkt där den uppmätta marken ligger på höjden y. */
export function vall(x: number, z: number, y: number): number {
  if (x < RUTA.x0 || x > RUTA.x1 || z < RUTA.z0 || z > RUTA.z1) return 0
  const v = x - vagmitt(z)
  if (v < 0) {
    // Andra sidan vägen
    const b = -v - 4
    return b < 1.6 || b > 25 ? 0 : (2.5 + 0.25 * Math.sin(z * 0.17 + 1)) * slant(1.6, 8.2, b) * mjuk(25, 13, b) * mjuk(-62, -38, z) * mjuk(104, 88, z)
  }
  // e = meter från asfaltens kant, g = meter in på vallen från gräsmattan
  const e = v - 4, F = fot(z), g = F - x
  if (e < 0) return 0
  const langs = mjuk(-50, -30, z) * mjuk(76, 66, z), lag = (0.85 * kulle((e - 6.1) / 1.35) - 0.5 * kulle((e - 3.9) / 1.1)) * langs
  const upp = mjuk(-18, -1, z) * mjuk(76.4, 69, z), matta = 0.7 * mjuk(5, 0, -g) * mjuk(14, 6, g) * mjuk(4, 18, z) * mjuk(52, 40, z)
  if (g < 0 || !upp) return lag + matta
  const bred = F - vagmitt(z) - 4, L = Math.min(8.2, bred / 2 - 2.8), a = 0.88 * slant(0, L, g) + 0.12 * mjuk(L * 0.6, L * 1.7, g), b = 0.15 * mjuk(5, 8, e) + 0.85 * slant(7.5, 7.5 + Math.min(5.3, bred / 2 - 4.3), e), w = Math.max(0, minst(a, b)) * upp
  // Ingen schaktad låda: mjuka ojämnheter som växer med höjden
  const bul = 0.2 * Math.sin(0.31 * x + 0.21 * z) + 0.13 * Math.sin(0.62 * z - 0.44 * x + 1) + 0.06 * Math.sin(1.35 * x + 1.1 * z)
  return lag + matta * (1 - w) + (krona(z) - y + bul) * w
}

/** Ovårdad mark: 0 på gräsmattor och väg, 1 på vallarna, med dike och vägren. */
export function ovardat(x: number, z: number): number {
  if (x < RUTA.x0 || x > RUTA.x1 || z < RUTA.z0 || z > RUTA.z1) return 0
  const v = x - vagmitt(z)
  if (v < 0) return mjuk(5.4, 7, -v) * mjuk(27, 21, -v) * mjuk(-62, -46, z) * mjuk(104, 92, z)
  return mjuk(6.2, 7.6, v) * mjuk(-0.2, 0.5, fot(z) - x) * mjuk(-52, -24, z) * mjuk(76.2, 74.6, z)
}
/** Så stora rutor behöver marknätet för att vallarna ska bli jämna och gräset stå på marken: en meter, två i kvalitet lag. */
export function vallruta(x: number, z: number, kval: Kvalitet): number {
  if (ovardat(x, z) < (kval === 'lag' ? 0.6 : 0.02)) return 99
  const v = x - vagmitt(z)
  return v < 0 ? (kval === 'hog' ? 2 : 8) : kval === 'lag' ? 2 : 1
}
/** Meter från asfaltens östra kant, och meter in på vallen från gräsmattan. */
export const lagePaVallen = (x: number, z: number): [number, number] => [x - vagmitt(z) - 4, fot(z) - x]
