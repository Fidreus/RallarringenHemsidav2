/** Himlen som något kameran kan titta på: "Fyrverkerierna" i listan Följ någon, och i Livet på gatan. */
import type { Foljbar } from '../liv/typer'
import { tabla, type Tabla } from './tabla'

/** `pa` = är det nyår? */
export function skapaHimlen(pa: () => boolean, t: Tabla = tabla): Foljbar & { uppdatera(dt: number): void } {
  const plats = { x: -30, y: 55, z: -20, yaw: 0 }
  return {
    id: 'himlen', namn: 'Fyrverkerierna', plats, hojd: 30, finns: pa,
    gor: () => 'Fyrverkerier över Rallarringen',
    intresse: () => (t.skede === 'tolvslag' ? 1 : 0.5),
    uppdatera() {}
  }
}
