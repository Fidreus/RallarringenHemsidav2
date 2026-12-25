import { gronska as gatans, urRam } from '../gata/mark/former'
import { REMSA, sdTriangel } from '../triangel'
import { andraSidan, sdGras } from './former'

export { andraSidan }
/** Var det finns gräsmark. Husramen, meter. 0 = inget gräs, 1 = gräs, mjuk kant på ungefär 12 cm. */
export function gronska(x: number, z: number): number {
  if (andraSidan(x, z)) return gatans(...urRam(x, z))
  const t = Math.min(1, Math.max(0, 0.5 - sdGras(x, z) / 0.12))
  // På den armerade remsan runt triangeln står bara enstaka strån
  return t * t * (3 - 2 * t) * (t && sdTriangel(x, z) > -REMSA && z > 12 ? 0.25 : 1)
}
