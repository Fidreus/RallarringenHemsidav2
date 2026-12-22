import { brusCpu } from './brus'
import { mjuk, sdGras } from './former'

/** Markens höjd i husramen: 0 på gata och sten, några centimeter liv i gräset. */
export function markhojd(x: number, z: number): number {
  const d = sdGras(x, z)
  if (d > 0.1) return 0
  return 0.014 * mjuk(0.1, 0, d) + (0.03 * (brusCpu(0, x, z, 14) - 0.3) + 0.012 * (brusCpu(2, x, z, 6) - 0.5)) * mjuk(0, -0.35, d) - 0.035 * mjuk(0.03, 0.14, d)
}
