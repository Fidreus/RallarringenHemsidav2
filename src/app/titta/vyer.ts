import { Vector3 } from 'three/webgpu'
import { tillVarld } from '../../varld/plats'
import type { Lage } from '../../varld/typer'

export type VyId = 'gatan' | 'entre' | 'uppfarten' | 'baksidan' | 'ovan' | 'hela' | 'granen'
/** Kamera i husramen (plats.ts), meter: varifrån, mot vad, och lodrät bildvinkel i en bild på 16:9. Med `varld` i världens mått. */
export interface Lagebild { fran: [number, number, number]; mot: [number, number, number]; fov: number; varld?: true }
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
    fran: [6.2, 1.75, 17.6], mot: [3, 2.6, 1.5], fov: 43,
    hog: { fran: [-5.5, 5.2, 17.5], mot: [1.6, 2.2, 2], fov: 56 }
  },
  {
    id: 'entre', namn: 'Entrén',
    fran: [4.4, 1.62, 8.6], mot: [5.6, 1.4, 0.6], fov: 42,
    hog: { fran: [4.2, 1.55, 8.4], mot: [6, 1.55, 0.6], fov: 56 }
  },
  {
    id: 'uppfarten', namn: 'Uppfarten',
    fran: [-5.6, 1.7, 13.2], mot: [-1.7, 1.6, 1.6], fov: 41,
    hog: { fran: [-2.4, 2.2, 15.6], mot: [-2, 1.7, 1.6], fov: 58 }
  },
  {
    id: 'baksidan', namn: 'Baksidan',
    fran: [9.6, 4.6, -31], mot: [4.4, 2.2, -10], fov: 42,
    hog: { fran: [7.5, 5.6, -34], mot: [4.2, 2.4, -10], fov: 52 }
  },
  {
    // Samma ställe som drönarfotot är taget från.
    id: 'ovan', namn: 'Från ovan',
    fran: [-11.96, 16.85, 18.19], mot: [-0.4, 2.9, 2], fov: 38.7,
    hog: { fran: [-12.5, 20.5, 22.5], mot: [1.2, 2, 1.2], fov: 55 }
  },
  {
    // Alla husen, sedda från sydost.
    id: 'hela', namn: 'Hela gatan',
    fran: [128, 92, 128], mot: [4, 0, 4], fov: 47, varld: true,
    hog: { fran: [150, 150, 170], mot: [6, 0, 14], fov: 62, varld: true }
  },
  {
    // Den stora granen på grönytan mitt emot, med huset bakom.
    id: 'granen', namn: 'Granen', bara: 'jul',
    fran: [2, 1.7, 27], mot: [7.8, 4.35, 11.5], fov: 48,
    hog: { fran: [5.6, 1.7, 30.4], mot: [7.9, 4.4, 12.6], fov: 59 }
  }
]

/** En lägesbilds två punkter i världen. */
export const punkter = (l: Lagebild) => (l.varld ? [new Vector3(...l.fran), new Vector3(...l.mot)] : [tillVarld(...l.fran), tillVarld(...l.mot)])
export const vyerFor = (lage: Lage) => VYER.filter((v) => !v.bara || v.bara === lage)
export const hittaVy = (id: string | null | undefined, lage: Lage) => vyerFor(lage).find((v) => v.id === id) ?? VYER[0]
