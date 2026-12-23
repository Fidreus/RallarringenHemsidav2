import { Vector3 } from 'three/webgpu'
import { hojd } from '../../varld/gata/hojd'
import { tillVarld } from '../../varld/plats'
import type { Lage } from '../../varld/typer'
import { HELA } from './tur'

export type VyId = 'gatan' | 'entre' | 'uppfarten' | 'baksidan' | 'ovan' | 'hela' | 'granen'
/** Kamera i husramen (plats.ts), meter: varifrån, mot vad, och lodrät bildvinkel i en bild på 16:9. */
export interface Lagebild { fran: [number, number, number]; mot: [number, number, number]; fov: number }
export interface Vy extends Lagebild {
  id: VyId
  namn: string
  /** Finns bara i ett av lägena. */
  bara?: Lage
  /** Punkterna är i världen i stället för i husramen. */
  varld?: boolean
  /** Egen kamera för höga, smala skärmar. */
  hog: Lagebild
}

export const VYER: Vy[] = [
  {
    // Hela gatan från nordost. Härifrån börjar kameraturen (tur.ts), och det är här sidan startar.
    id: 'hela', namn: 'Hela gatan', varld: true,
    fran: [...HELA.fran], mot: [...HELA.mot], fov: 48,
    hog: { fran: [...HELA.fran], mot: [...HELA.mot], fov: 62 }
  },
  {
    id: 'gatan', namn: 'Från gatan',
    fran: [8.2, 1.65, 14.2], mot: [3, 2.4, 0.5], fov: 46,
    hog: { fran: [10.8, 1.8, 16.3], mot: [4.3, 2.7, 0.5], fov: 65 }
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
    hog: { fran: [3.4, 4.2, -31], mot: [4.2, 2.5, -10], fov: 55 }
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

/** Kamerans och målets punkt i världen. I världen räknas höjden från marken. */
export function punkter(v: Vy, l: Lagebild) {
  if (!v.varld) return [tillVarld(...l.fran), tillVarld(...l.mot)]
  return [l.fran, l.mot].map(([x, y, z]) => new Vector3(x, y + hojd(x, z), z))
}
export const vyerFor = (lage: Lage) => VYER.filter((v) => !v.bara || v.bara === lage)
export const hittaVy = (id: string | null | undefined, lage: Lage) => vyerFor(lage).find((v) => v.id === id) ?? VYER[0]
