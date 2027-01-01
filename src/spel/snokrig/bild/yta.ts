/** Markens synliga yta i världen: snöns på vintern, gräsets på sommaren. Reglernas höjder räknas från den. */
import { hojd } from '../../../varld/gata/hojd'
import { snohojd } from '../../../varld/liv/firare/snosken'
import type { Lage } from '../../../varld/typer'

/** Kräver att snödjupet är läst (bild/snodjup.ts i gokarten), vilket världen gör när livet på gatan byggs. */
export const yta = (x: number, z: number, arstid: Lage) => (arstid === 'jul' ? snohojd(x, z) : hojd(x, z))
