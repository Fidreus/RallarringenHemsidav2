/** Kameraplatserna framför varje hus på gatan. Räknade av verktyg/gatukarta.py. */
import { Vector3 } from 'three/webgpu'
import karta from '../../../data/gatukarta.json'
import { hojd } from '../../varld/gata/hojd'

export interface Husvy { fran: Vector3; mot: Vector3; fov: number }

/** Utsnittet framför ett hus. Smala skärmar backar inte, för då hamnar man i grannens häck: de får bredare vinkel. */
export function husvy(nr: number, form: number): Husvy | null {
  const k = karta.hus.find((h) => h.nr === nr)?.kam
  if (!k) return null
  const [x, y, z] = k.fran, [mx, my, mz] = k.mot
  // Spara bredden på bilden när skärmen är smalare än 16:9, men inte längre än att huset fortfarande känns naturligt.
  const bredd = 2 * Math.atan(Math.tan((k.fov * Math.PI) / 360) * Math.max(1, Math.min(1.75, 16 / 9 / form)))
  return { fran: new Vector3(x, hojd(x, z) + y, z), mot: new Vector3(mx, hojd(mx, mz) + my, mz), fov: Math.min(72, (bredd * 180) / Math.PI) }
}
