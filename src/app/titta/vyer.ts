import type { Lage } from '../../varld/typer'

export type VyId = 'gatan' | 'entre' | 'uppfarten' | 'ovan' | 'granen'
/** Kamera i husramen (plats.ts), meter: varifrån, mot vad, och lodrät bildvinkel i en bild på 16:9. */
export interface Lagebild { fran: [number, number, number]; mot: [number, number, number]; fov: number }
export interface Vy extends Lagebild {
  id: VyId
  namn: string
  /** Finns bara i ett av lägena. */
  bara?: Lage
  /** Egen kamera för höga, smala skärmar. */
  hog: Lagebild
}

export const VYER: Vy[] = [
  {
    id: 'gatan', namn: 'Från gatan',
    fran: [6.8, 1.65, 17.4], mot: [3, 2.35, 1.5], fov: 43,
    hog: { fran: [6.1, 1.8, 16.9], mot: [3.9, 2.7, 1.5], fov: 62 }
  },
  {
    id: 'entre', namn: 'Entrén',
    fran: [7.3, 1.62, 8.3], mot: [5.3, 1.4, 0.6], fov: 42,
    hog: { fran: [7, 1.6, 9.2], mot: [5.2, 1.65, 0.6], fov: 58 }
  },
  {
    id: 'uppfarten', namn: 'Uppfarten',
    fran: [-5.6, 1.7, 13.2], mot: [-1.7, 1.6, 1.6], fov: 41,
    hog: { fran: [-4.4, 1.8, 14.6], mot: [-1.4, 1.9, 1.6], fov: 58 }
  },
  {
    // Samma ställe som drönarfotot är taget från.
    id: 'ovan', namn: 'Från ovan',
    fran: [-11.96, 16.85, 18.19], mot: [-0.4, 2.9, 2], fov: 38.7,
    hog: { fran: [-12.5, 20.5, 22.5], mot: [1.2, 2, 1.2], fov: 55 }
  },
  {
    // Den stora granen på grönytan mitt emot, med huset bakom.
    id: 'granen', namn: 'Granen', bara: 'jul',
    fran: [2, 1.7, 27], mot: [7.8, 4.35, 11.5], fov: 48,
    hog: { fran: [5.6, 1.7, 30.4], mot: [7.9, 4.4, 12.6], fov: 59 }
  }
]

export const vyerFor = (lage: Lage) => VYER.filter((v) => !v.bara || v.bara === lage)
export const hittaVy = (id: string | null | undefined, lage: Lage) => vyerFor(lage).find((v) => v.id === id) ?? VYER[0]
