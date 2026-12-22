// All mark och allt fast på den, utom växter: gata, marksten, murar, grus, sten, lykta, möbler och snön ovanpå.
import { Group, Mesh, type BufferGeometry, type Material } from 'three/webgpu'
import { uNatt, uSno } from '../miljo'
import { placera66 } from '../plats'
import type { Del, Sammanhang } from '../typer'
import { skapaSnokarta, snotacke } from './sno'
import { marksten } from './sten'
import { losgrus, murar, stenar } from './murar'
import { snokapor } from './kapor'
import { lov, prylar } from './prylar'
import { asfalt, egnaTexturer, gras, grus, omrade } from './ytor'

export { gronska } from './gronska'
export { markhojd } from './hojd'
export { LADDSTOLPE, STEG, STOLAR, TRADGARDSLAMPA, UTEBORD } from './prylar'

export function skapaMark(ctx: Sammanhang): Del {
  const grupp = placera66(new Group()), k = ctx.kvalitet
  const sno = skapaSnokarta(k), tacke = snotacke(sno, k)
  grupp.add(omrade(k), asfalt(sno, k), ...gras(sno, k), grus(sno), marksten(sno), tacke)
  const saker = prylar(k), kapor = snokapor(k)
  grupp.add(murar(k), stenar(k), losgrus(k), lov(k), ...saker.delar, kapor)
  // Snön ritas alltid en gång (så att materialet är klart) men tom när det är barmark
  const full = tacke.geometry.index!.count
  const fullKapa = kapor.geometry.index!.count
  const folj = () => {
    const pa = uSno.value > 0.001
    tacke.geometry.setDrawRange(0, pa ? full : 3)
    kapor.geometry.setDrawRange(0, pa ? fullKapa : 3)
    saker.ljus.intensity = 75 * uNatt.value
  }
  return {
    grupp,
    uppdatera: folj,
    kasta() {
      grupp.traverse((o) => { const m = o as Mesh; if (m.isMesh) { (m.geometry as BufferGeometry).dispose(); (m.material as Material).dispose() } })
      sno.tex.dispose()
      saker.ljus.dispose()
      egnaTexturer.splice(0).forEach((t) => t.dispose())
    }
  }
}
