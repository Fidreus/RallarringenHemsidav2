/** Ljudet från fyrverkerierna, gjort i webbläsaren utan ljudfiler. Används av sidans ljudknapp (app/) och av gokarten, var och en med sin egen AudioContext. */
import type { Tabla } from './tabla'

/** Örat: var kameran är och vart den ser. */
export interface Ora { x: number; y: number; z: number; hx: number; hz: number }

export class Nyarsljud {
  constructor(readonly c: AudioContext, readonly ut: AudioNode) {}
  /** Varje bild: låter det som har hänt i tablån sedan sist, med den fördröjning som avståndet ger. */
  stega(_t: Tabla, _ora: Readonly<Ora>) {}
  tysta() {}
}
