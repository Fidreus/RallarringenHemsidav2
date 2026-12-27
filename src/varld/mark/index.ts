// All mark och allt fast på den, utom växter: gata, marksten, murar, grus, sten, lykta, möbler och snön ovanpå.
import { Group, Mesh, Vector3, type BufferGeometry, type Material } from 'three/webgpu'
import { uNatt, uSno } from '../miljo'
import { placera66, tillHus66 } from '../plats'
import type { Del, Sammanhang } from '../typer'
import { skapaSnokarta, snotacke } from './sno'
import { marksten } from './sten'
import { losgrus, murar, stenar } from './murar'
import { snokapor } from './kapor'
import { lov, prylar } from './prylar'
import { asfalt, egnaTexturer, gras, grus } from './ytor'
import { lyft } from '../gata/lyft'
import { utomSyn } from '../gata/samnat'
import { niva } from './hojd'

export { gronska } from './gronska'
export { markhojd, niva } from './hojd'
export { LADDSTOLPE, STEG, STOLAR, TRADGARDSLAMPA, UTEBORD } from './prylar'

export async function skapaMark(ctx: Sammanhang): Promise<Del> {
  const grupp = placera66(new Group()), k = ctx.kvalitet
  // En sak i taget med andrum emellan, så att sidan inte låser sig
  const paus = () => new Promise<void>((r) => setTimeout(r))
  const sno = await skapaSnokarta(k); await paus()
  const tacke = snotacke(sno, k); await paus()
  const sten = marksten(sno); await paus()
  const smasten = losgrus(k), blad = lov(k); await paus()
  grupp.add(asfalt(sno, k)); await paus()
  grupp.add(...gras(sno, k)); await paus()
  grupp.add(grus(sno), ...sten.map((s) => s.o), ...tacke); await paus()
  const saker = prylar(k), kapor = snokapor(k), block = stenar(k); await paus()
  grupp.add(murar(k), block.o, smasten.o, blad, ...saker.delar, kapor)
  lyft(grupp, niva)
  // När det är barmark ligger snön utom synhåll, med en triangel kvar så att materialet går att bygga i förväg
  const fullKapa = kapor.geometry.index!.count, antalBlad = blad.count, oga = new Vector3()
  const folj: Del['uppdatera'] = (_dt, _tid, kamera) => {
    const pa = uSno.value > 0.001, full = uSno.value > 0.97
    for (const t of tacke) { t.geometry.setDrawRange(0, pa ? Infinity : 3); utomSyn(t, !pa) }
    kapor.geometry.setDrawRange(0, pa ? fullKapa : 3); utomSyn(kapor, !pa)
    saker.ljus.intensity = 75 * uNatt.value
    block.folj()
    // Det som ligger under full snö hoppas över: löv, stenar på oskottade ytor och allt grus utom det vid husväggen. På håll räcker en del av stenarna.
    const { x, y, z } = tillHus66(kamera.getWorldPosition(oga)), d = Math.hypot(x - 2, y, z - 4.5)
    blad.count = full ? 1 : antalBlad
    blad.visible = smasten.o.visible = d < 60
    kapor.visible = saker.delar[1].visible = d < 130 // snökapor på murarna och lyktans glas
    for (const s of sten) s.o.geometry.setDrawRange(0, full ? s.synliga : Infinity)
    const andel = Math.min(1, Math.max(0.45, 1.5 - d / 13))
    smasten.o.count = Math.round((full ? smasten.hus : smasten.n) * andel)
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
