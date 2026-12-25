/**
 * Var på rundan klipparen är, så att gräset kan ligga rätt också när den dyker upp mitt i den: när sidan öppnas och efter ett lopp är raderna bakom den redan klippta.
 * Läser bara banan (bana.ts) och klipparens plats. Utan three.
 */
import { UTE12, ur12, vinkel } from '../vagar'
import { Bana, nyttProv } from './bana'
import { tillMattan, type Rutnat } from './grasrutor'
import { nyKlippning, type Klippning } from './matt'

/** Sekunder mellan proven när en runda letas, och när den läggs. */
const LETA = 0.1, LAGG = 0.1

let banan: Bana | null = null
/** Banan, gemensam för regin och gräset. Den tar några hundradelar att räkna och är likadan varje gång, så den räknas en gång, när någon först behöver den. */
export const hamtaBana = () => (banan ??= new Bana())

export class Runda {
  get bana() { return hamtaBana() }
  readonly #p = nyttProv()
  /** Hur långt klipparen är från platsen t sekunder in, i meter, med vridningen inräknad. */
  #fel(X: number, Z: number, v: number, t: number) { const p = this.bana.vid(t, this.#p); return Math.hypot(X - p.X, Z - p.Z) + Math.abs(vinkel(v - p.v)) * 0.4 }
  /** Sekunder in på rundan, eller -1 om klipparen inte står någonstans på banan. */
  tid(k: Readonly<Klippning>) {
    const [X, Z] = tillMattan(k.x, k.z), v = k.yaw - UTE12; let bast = 0.12, t = -1
    for (let s = 0; s < this.bana.tid; s += LETA) { const f = this.#fel(X, Z, v, s); if (f < bast) { bast = f; t = s } }
    return t
  }
  /** Rundan är klar: klipparen står med motorn av där den slutar. */
  klar(k: Readonly<Klippning>) { return k.syns && k.gar < 0.5 && this.#fel(...tillMattan(k.x, k.z), k.yaw - UTE12, this.bana.tid) < 0.12 }
  /** Klipper allt som hinns med på t sekunder. */
  lagg(r: Rutnat, t: number) {
    const k = nyKlippning(), p = this.#p; k.gar = 1; k.syns = true
    r.borja(); r.spolar = true
    for (let s = 0; s < t; s += LAGG) { this.bana.vid(s, p); [k.x, k.z] = ur12(p.X, p.Z); k.yaw = UTE12 + p.v; k.tipp = p.tipp; r.stega(LAGG, k) }
    r.spolar = false
  }
}
