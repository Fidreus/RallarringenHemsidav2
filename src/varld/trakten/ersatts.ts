/**
 * Det som trakten tar över när den är framme: den grova marken långt bort, de enkla husen och den täta skogen. De som ritar det anmäler sina
 * föremål här, och då göms de i samma bild som trakten visas. Ingen av dem behöver känna till den andra.
 */
import type { Bit } from '../gata/samnat'

interface Gombar { visible: boolean }
const grova = new Set<Gombar>()
let framme = false
/** Anmäler ett föremål som ska bort när trakten kommer. Ger en funktion som avanmäler det, för `kasta`. */
export function ersatts(o: Gombar) {
  grova.add(o)
  o.visible = !framme
  return () => { grova.delete(o) }
}
/** Detsamma för en del av ett samlat nät (gata/samnat.ts): då ritas inget av den. */
export function ersattsBit(bit: Bit) {
  const { ix } = bit, inget: Uint32Array[] = []
  return ersatts({ set visible(pa: boolean) { bit.ix = pa ? ix : inget } })
}
export function sattTrakten(pa: boolean) {
  framme = pa
  for (const o of grova) o.visible = !pa
}
