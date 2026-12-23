/** Vyerna på sidan. Alla rör sig själva tills besökaren tar över: åkturer genom området (tur.ts), och en kamera som letar upp det som händer (smyg.ts). */
import type { Lage } from '../../varld/typer'
import type { TurId } from './tur'

export type VyId = TurId | 'livet'
export interface Vy {
  id: VyId
  namn: string
  /** Finns bara i ett av lägena. */
  bara?: Lage
  /** Lodrät bildvinkel i en bild på 16:9, och på en hög, smal skärm. */
  fov: number
  hog: number
}

/** Sidan börjar med den första. */
export const VYER: Vy[] = [
  { id: 'hela', namn: 'Hela gatan', fov: 48, hog: 62 },
  // Startar från hela gatan tills djuren och grannarna är på plats
  { id: 'livet', namn: 'Livet på gatan', fov: 48, hog: 62 },
  { id: 'langs', namn: 'Längs gatan', fov: 58, hog: 74 },
  { id: 'taken', namn: 'Över taken', fov: 52, hog: 66 },
  { id: 'granen', namn: 'Runt granen', bara: 'jul', fov: 54, hog: 70 }
]
export const vyerFor = (lage: Lage) => VYER.filter((v) => !v.bara || v.bara === lage)
export const hittaVy = (id: string | null | undefined, lage: Lage) => vyerFor(lage).find((v) => v.id === id) ?? VYER[0]

export const turFor = (id: VyId): TurId => (id === 'livet' ? 'hela' : id)
