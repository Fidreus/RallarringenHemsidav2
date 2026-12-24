import { DirectionalLight, Group, type Camera, type Object3D, type Scene, type WebGPURenderer } from 'three/webgpu'
import { sattMiljo } from '../miljo'
import type { Del, Lage, Sammanhang } from '../typer'
import { skapaHimmel } from './himmel'
import { skuggaLampor, skymLampor } from './lampskugga'
import { skapaSkuggor } from './skuggor'
import { sattBildton } from './ton'

export { skapaBild } from './bildkedja'
export { SOL } from './himmel'

export interface Ljus extends Del {
  /** Ritar om skuggkartorna. Anropa när hus eller annat fast lagts till efter start. genast = båda i nästa bild, även i skymningen. */
  ritaOmSkuggor(genast?: boolean): void
  /** Låter husets utelampor skugga: med kartor i 'hog', annars skymmer bara huset självt. Anropas en gång, innan shaders byggs. */
  skuggaLampor(hus: Object3D): void
}

const LJUS = {
  dag: { farg: 0xfff0dc, styrka: 5.1, solvidd: 0.0058, skuggar: true },
  jul: { farg: 0xffb48a, styrka: 0.1, solvidd: 0.09, skuggar: false } // skenet efter solen: för svagt för att ge skuggor
} as const

export function skapaLjus(ctx: Sammanhang, scen: Scene, r: WebGPURenderer): Ljus {
  sattBildton(r)
  const grupp = new Group(), sol = new DirectionalLight()
  grupp.add(sol, sol.target)
  const skuggor = skapaSkuggor(sol, r, ctx.kvalitet), himmel = skapaHimmel(scen, r, ctx.lage, !!ctx.nyar)
  let nu = ctx.lage, lampor = () => {}
  const ritaOmLampor = () => { if (nu === 'jul') lampor() } // på dagen är de släckta
  const satt = (lage: Lage) => {
    const l = LJUS[lage]
    sol.color.setHex(l.farg)
    sol.intensity = l.styrka
    sol.position.copy(himmel.solRiktning).multiplyScalar(100)
    skuggor.riktning(himmel.solRiktning, l.solvidd, l.skuggar)
    sattMiljo(lage === 'dag' ? { sno: 0, natt: 0 } : { sno: 1, natt: 1 })
  }
  satt(ctx.lage)
  sattMiljo({ midnatt: ctx.nyar ? 1 : 0 })
  return {
    grupp,
    sattLage(lage) { nu = lage; himmel.sattLage(lage); satt(lage); ritaOmLampor() },
    sattNyar(pa) { sattMiljo({ midnatt: pa ? 1 : 0 }); himmel.sattNyar(pa) },
    uppdatera(_dt, _tid, kamera: Camera) { skuggor.uppdatera(kamera) },
    ritaOmSkuggor(genast) { skuggor.ritaOm(genast); ritaOmLampor() },
    skuggaLampor(hus) { if (ctx.kvalitet === 'hog') { lampor = skuggaLampor(hus); ritaOmLampor() } else skymLampor(hus) },
    kasta() { skuggor.kasta(); himmel.kasta(); sol.dispose() }
  }
}
