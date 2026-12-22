import { DirectionalLight, Group, type Camera, type Scene, type WebGPURenderer } from 'three/webgpu'
import { sattMiljo } from '../miljo'
import type { Del, Lage, Sammanhang } from '../typer'
import { skapaHimmel } from './himmel'
import { skapaSkuggor } from './skuggor'
import { sattBildton } from './ton'

export { skapaBild } from './bildkedja'
export { SOL } from './himmel'

export interface Ljus extends Del {
  /** Ritar om den stora, stillastående skuggkartan. Anropa när hus eller annat fast lagts till efter start. */
  ritaOmSkuggor(): void
}

const LJUS = {
  dag: { farg: 0xfff0dc, styrka: 5.4, solvidd: 0.0058 },
  jul: { farg: 0xffb48a, styrka: 0.1, solvidd: 0.09 } //  skenet efter solen: svagt och mycket mjukt
} as const

export function skapaLjus(ctx: Sammanhang, scen: Scene, r: WebGPURenderer): Ljus {
  sattBildton(r)
  const grupp = new Group(), sol = new DirectionalLight()
  grupp.add(sol, sol.target)
  const skuggor = skapaSkuggor(sol, r, ctx.kvalitet), himmel = skapaHimmel(scen, r, ctx.lage)
  const satt = (lage: Lage) => {
    const l = LJUS[lage]
    sol.color.setHex(l.farg)
    sol.intensity = l.styrka
    sol.position.copy(himmel.solRiktning).multiplyScalar(100)
    skuggor.riktning(himmel.solRiktning, l.solvidd)
    sattMiljo(lage === 'dag' ? { sno: 0, natt: 0 } : { sno: 1, natt: 1 })
  }
  satt(ctx.lage)
  return {
    grupp,
    sattLage(lage) { himmel.sattLage(lage); satt(lage) },
    uppdatera(_dt, _tid, kamera: Camera) { skuggor.uppdatera(kamera) },
    ritaOmSkuggor: () => skuggor.ritaOm(),
    kasta() { skuggor.kasta(); himmel.kasta(); sol.dispose() }
  }
}
