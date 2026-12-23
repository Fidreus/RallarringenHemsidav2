/** Fasta kameror kring nr 66 för fotoverktygen (verktyg/foto.mjs och serie.mjs), så att bilder från olika dagar går att jämföra. Syns inte på sidan. */
import { tillVarld } from '../../varld/plats'

/** Kamera i husramen (plats.ts), meter: varifrån, mot vad, och lodrät bildvinkel i en bild på 16:9. */
interface Lagebild { fran: [number, number, number]; mot: [number, number, number]; fov: number }
/** `hog` = egen kamera för höga, smala skärmar. */
interface Provvy extends Lagebild { id: string; hog: Lagebild }

export const PROVVYER: Provvy[] = [
  {
    id: 'gatan',
    fran: [8.2, 1.65, 14.2], mot: [3, 2.4, 0.5], fov: 46,
    hog: { fran: [10.8, 1.8, 16.3], mot: [4.3, 2.7, 0.5], fov: 65 }
  },
  {
    id: 'entre',
    fran: [4.4, 1.62, 8.6], mot: [5.6, 1.4, 0.6], fov: 42,
    hog: { fran: [4.2, 1.55, 8.4], mot: [6, 1.55, 0.6], fov: 56 }
  },
  {
    id: 'uppfarten',
    fran: [-5.6, 1.7, 13.2], mot: [-1.7, 1.6, 1.6], fov: 41,
    hog: { fran: [-2.4, 2.2, 15.6], mot: [-2, 1.7, 1.6], fov: 58 }
  },
  {
    id: 'baksidan',
    fran: [9.6, 4.6, -31], mot: [4.4, 2.2, -10], fov: 42,
    hog: { fran: [3.4, 4.2, -31], mot: [4.2, 2.5, -10], fov: 55 }
  },
  {
    // Samma ställe som drönarfotot är taget från.
    id: 'ovan',
    fran: [-11.96, 16.85, 18.19], mot: [-0.4, 2.9, 2], fov: 38.7,
    hog: { fran: [-12.5, 20.5, 22.5], mot: [1.2, 2, 1.2], fov: 55 }
  },
  {
    // Den stora granen på grönytan mitt emot, med huset bakom.
    id: 'granen',
    fran: [2, 1.7, 27], mot: [7.8, 4.35, 11.5], fov: 48,
    hog: { fran: [5.6, 1.7, 30.4], mot: [7.9, 4.4, 12.6], fov: 59 }
  }
]
export const provpunkter = (l: Lagebild) => [tillVarld(...l.fran), tillVarld(...l.mot)]
