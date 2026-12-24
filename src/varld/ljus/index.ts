import { DirectionalLight, Group, type Camera, type Material, type Mesh, type Object3D, type Scene, type WebGPURenderer } from 'three/webgpu'
import { sattMiljo, uMidnatt } from '../miljo'
import { solriktning } from '../plats'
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
/** I djup natt: ett svagt, kallt ljus från sidan, som ger snön form där inga lampor når. */
const NATT = { farg: 0xa9bce6, styrka: 0.035, riktning: solriktning(205, 32) }
/** Så mycket längre exponeras bilden i djup natt. Lamporna får då mer kraft än i skymningen, och snön går att läsa. */
const EXPONERING = 1.25

export function skapaLjus(ctx: Sammanhang, scen: Scene, r: WebGPURenderer): Ljus {
  sattBildton(r)
  const grupp = new Group(), sol = new DirectionalLight()
  grupp.add(sol, sol.target)
  const skuggor = skapaSkuggor(sol, r, ctx.kvalitet), himmel = skapaHimmel(scen, r, ctx.lage, !!ctx.nyar)
  let nu = ctx.lage, natt = !!ctx.nyar, lampor = () => {}, nattens: Promise<Mesh[]> | null = null
  const ritaOmLampor = () => { if (nu === 'jul') lampor() } // på dagen är de släckta
  const satt = (lage: Lage) => {
    const l = LJUS[lage]
    const djup = natt && lage === 'jul'
    sol.color.setHex(djup ? NATT.farg : l.farg)
    sol.intensity = djup ? NATT.styrka : l.styrka
    sol.position.copy(djup ? NATT.riktning : himmel.solRiktning).multiplyScalar(100)
    skuggor.riktning(himmel.solRiktning, l.solvidd, l.skuggar)
    sattMiljo(lage === 'dag' ? { sno: 0, natt: 0 } : { sno: 1, natt: 1 })
  }
  satt(ctx.lage)
  sattMiljo({ midnatt: natt ? 1 : 0 })
  /** Stjärnorna och fönstrens ljus på snön hämtas och byggs första gången de behövs. Då måste husen stå i scenen. */
  const byggNatt = () => (nattens ??= Promise.all([import('./stjarnhimmel'), import('./fonsterljus')]).then(([a, b]) => {
    const nya = [a.skapaStjarnor(ctx.kvalitet), b.skapaFonsterljus(scen)]
    for (const o of nya) { o.visible = natt; grupp.add(o) }
    return nya
  }).catch((e) => { nattens = null; throw e })) // gick filen inte att hämta provas den igen nästa gång
  const medNatt = (gor: (o: Mesh) => void) => void nattens?.then((nya) => nya.forEach(gor), () => {})
  return {
    grupp,
    sattLage(lage) { nu = lage; himmel.sattLage(lage); satt(lage); ritaOmLampor() },
    async forberedNyar() { const fanns = !!nattens, nya = await byggNatt(); return fanns ? [] : nya },
    sattNyar(pa) {
      natt = pa
      himmel.sattNyar(pa)
      satt(nu)
      sattMiljo({ midnatt: pa ? 1 : 0 })
      medNatt((o) => { o.visible = pa })
    },
    uppdatera(_dt, _tid, kamera: Camera) {
      skuggor.uppdatera(kamera)
      r.toneMappingExposure = 1 + (EXPONERING - 1) * uMidnatt.value
    },
    ritaOmSkuggor(genast) { skuggor.ritaOm(genast); ritaOmLampor() },
    skuggaLampor(hus) { if (ctx.kvalitet === 'hog') { lampor = skuggaLampor(hus); ritaOmLampor() } else skymLampor(hus) },
    kasta() { skuggor.kasta(); himmel.kasta(); sol.dispose(); medNatt((o) => { o.geometry.dispose(); (o.material as Material).dispose() }) }
  }
}
