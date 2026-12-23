/** Budgeten: hur tätt allt byggs och hur det glesnar med avståndet i de tre kvaliteterna. */
import type { Kvalitet } from '../../typer'
import type { Avstand } from './flock'
import { TRAD, type Klossnamn, type Tradslag } from './moduler'

/** Andelen kort som byggs, och andelen av dem i solens skugga. */
export const TAT: Record<Kvalitet, number> = { hog: 1.13, mellan: 0.77, lag: 0.55 }
export const SKUGGA: Record<Kvalitet, number> = { hog: 0.14, mellan: 0.14, lag: 0.08 }
export const arTrad = (k: Klossnamn): k is Tradslag => (TRAD as string[]).includes(k)
/** Var klossarna börjar glesna, hur fort och var de tar slut. */
export function avstand(k: Klossnamn, kv: Kvalitet): Avstand {
  const s = { hog: 1, mellan: 0.75, lag: 0.55 }[kv], lag = kv === 'lag' // färre nivåer i lag: varje nivå är ett ritanrop
  if (arTrad(k)) return { nara: 24 * s, fall: 1.6, slut: { hog: 110, mellan: 80, lag: 60 }[kv], nivaer: lag ? [1, 0.4] : [1, 0.45, 0.18] }
  if (k === 'hack') return { nara: 8 * s, fall: 1.3, slut: 140 * s, nivaer: [1, 0.45, 0.13] }
  if (k === 'sly') return { nara: { hog: 15, mellan: 11.5, lag: 20 }[kv], fall: 1.15, slut: { hog: 300, mellan: 260, lag: 230 }[kv], nivaer: lag ? [1, 0.42] : [1, 0.42, 0.18] }
  if (k === 'ort') return { nara: 9 * s, fall: 1.3, slut: 60 * s, nivaer: [1, 0.3] }
  return { nara: 10 * s, fall: 1.4, slut: 140 * s, nivaer: lag ? [1, 0.3] : [1, 0.4, 0.12] }
}
