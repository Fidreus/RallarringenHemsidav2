/**
 * Banorna, färdigbyggda. Ingången för reglerna, bilden och proven. Ren räkning, inget Three.js.
 *
 *   skapaBana('dag')                         gatans lopp
 *   skapaBana('dag', 'fri')                  fri körning på hela gatan
 *   skapaBana('jul', 'fri', true)            på nyår, se banor/gatan.ts
 *   skapaBana('dag', 'lopp', false, 'stora')  en annan bana, se banor/lista.ts
 *
 * En ny bana: skriv ritningen i banor/<id>.ts och lägg till den i BYGG. Steg för steg i docs/SPEL.md.
 */
import type { Lage } from '../../varld/typer'
import { byggGatan } from './banor/gatan'
import { byggStora } from './banor/stora'
import { BANOR } from './banor/lista'
import type { Bana, BanId, Spellage } from './typer'

export { inne } from './banor/gemensamt'
export { RAM66 } from './banor/varlden'

type Bygge = (arstid: Lage, lage: Spellage, nyar: boolean) => Bana
/** Hur varje bana byggs. Saknas en är den på väg: då går den inte att köra än. */
const BYGG: Partial<Record<BanId, Bygge>> = { gatan: byggGatan, stora: byggStora }
export const arByggd = (id: BanId) => id in BYGG

const klara = new Map<string, Bana>()
/**
 * Banan ändras aldrig när den väl är byggd, så samma bana lämnas ut nästa gång. Första bygget tar något hundratal millisekunder.
 * Gatans varianter är små och får ligga kvar allihop. En lång bana tar flera megabyte, så av dem sparas bara den senaste.
 */
export function skapaBana(arstid: Lage, lage: Spellage = 'lopp', nyar = false, id: BanId = 'gatan'): Bana {
  const bygg = BYGG[id]
  if (!bygg) throw new Error(`${BANOR[id].namn} är inte byggd än`)
  nyar &&= lage === 'fri'
  const nyckel = `${id} ${arstid} ${lage === 'fri'} ${nyar}`, fanns = klara.get(nyckel)
  if (fanns) return fanns
  if (id !== 'gatan') for (const k of klara.keys()) if (!k.startsWith('gatan ')) klara.delete(k)
  const b = bygg(arstid, lage, nyar)
  klara.set(nyckel, b)
  return b
}
