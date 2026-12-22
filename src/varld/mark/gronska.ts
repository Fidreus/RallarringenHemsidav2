import { sdGras } from './former'

/** Var det finns gräsmark. Husramen, meter. 0 = inget gräs, 1 = gräs, mjuk kant på ungefär 12 cm. */
export function gronska(x: number, z: number): number {
  const t = Math.min(1, Math.max(0, 0.5 - sdGras(x, z) / 0.12))
  return t * t * (3 - 2 * t)
}
