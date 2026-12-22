// Röd Model 3 Performance och vit Model Y på uppfarten. Modellerna byggs av verktyg/blender/bygg.py.
import { Group } from 'three/webgpu'
import { placera66 } from '../plats'
import { BILAR } from '../tomt'
import type { Del, Sammanhang } from '../typer'
import { laddaBil, type BilModell } from './bil'

export { BILMATT, laddaBil, type Bil, type BilModell, type HjulNamn } from './bil'

export async function skapaBilar(ctx: Sammanhang): Promise<Del> {
  const grupp = placera66(new Group())
  const bilar = await Promise.all((Object.keys(BILAR) as BilModell[]).map(async (m) => {
    const b = await laddaBil(m, ctx)
    // BILAR anger bilens mitt, modellen har origo mitt mellan axlarna
    b.grupp.position.set(BILAR[m].x, 0, BILAR[m].z - (b.matt.fram - b.matt.bak) / 2)
    grupp.add(b.grupp)
    return b
  }))
  const uppdatera = () => bilar.forEach((b) => b.uppdatera())
  return { grupp, sattLage: uppdatera, uppdatera, kasta() { bilar.forEach((b) => b.kasta()) } }
}
