/**
 * Gräset framför nr 12: långt tills klipparen har gått där, sedan kort i ränder, och så växer det igen. Bara på sommaren.
 *   grasrutor.ts  när och åt vilket håll varje ruta klipptes (utan three)
 *   grasrunda.ts  var på rundan klipparen är (utan three)
 *   grasyta.ts    var gräset växer (utan three)
 *   grasnod.ts    rutnätet som textur
 *   grasmatta.ts  det man ser mellan stråna, och ränderna på håll
 *   grasstra.ts   tuvor, klöver, blommor och lösa strån i ett ritanrop, med bilden ur grasbild.ts
 *   grasklipp.ts  stråna som yr upp bakom klipparen (utan three)
 */
import { Group, type Object3D } from 'three/webgpu'
import { hojd } from '../../gata/hojd'
import { uSno } from '../../miljo'
import type { Kvalitet, Sammanhang } from '../../typer'
import { uVinter } from '../../vaxter/kort'
import { Klipp } from './grasklipp'
import { skapaMatta } from './grasmatta'
import { skapaGrasnod } from './grasnod'
import { Runda } from './grasrunda'
import { RAMEN, Rutnat, tillMattan } from './grasrutor'
import { LOST, skapaStran } from './grasstra'
import { skapaYta } from './grasyta'
import type { Klippning } from './matt'

/** Längre bort än så många meter ritas inga strån, och slöjan med ränderna tonar bort på samma sträcka till. */
const SYNS: Record<Kvalitet, number> = { lag: 30, mellan: 50, hog: 65 }

export interface Klippgras { grupp: Object3D; /** Varje bild, efter regin. `kamera` i världen, `klippt` = så många sekunder av rundan är klippta redan när det börjar. */ uppdatera(dt: number, k: Readonly<Klippning>, kamera: { x: number; y: number; z: number }, klippt?: number): void; kasta(): void }
export function skapaKlippgras(ctx: Sammanhang): Klippgras {
  const grupp = new Group(), rutor = new Rutnat(), runda = new Runda(), nod = skapaGrasnod(rutor), yta = skapaYta(), matta = skapaMatta(ctx.kvalitet, nod, yta), stran = skapaStran(ctx.kvalitet, nod, yta), klipp = new Klipp(stran.antal.losa, stran.losa, LOST), R = SYNS[ctx.kvalitet]
  grupp.name = 'liv gräset på 12'
  grupp.add(matta.mesh, stran.mesh)
  let nytt = true, flyttat = true, vinter = false, fx = NaN, fz = NaN
  const borja = () => { rutor.borja(); klipp.borja(); nytt = flyttat = true; fx = NaN }
  return {
    grupp,
    uppdatera(dt, k, kamera, klippt) {
      // På vintern växer grannarnas gräs här också (vaxter/gras.ts). Byts det till sommar börjar det här under snön och reser sig när bara någon centimeter är kvar
      const sno = uSno.value as number, fritt = (0.14 - sno) / 0.13
      if (uVinter.value > 0.5 || sno >= 0.5) { grupp.visible = false; vinter = true; return }
      // Efter vintern börjar regin om, och då gör gräset det också
      if (vinter) { vinter = false; borja() }
      // Dyker klipparen upp mitt i en runda, som efter ett lopp, är raderna bakom den redan klippta. Med dt = 0 ställs den bara dit, och då säger regin hur långt den har kommit
      if (k.syns) { if (dt && k.gar > 0.5 && !(Math.hypot(k.x - fx, k.z - fz) < 1.5)) { const t = runda.tid(k); if (t >= 0) { runda.lagg(rutor, t); nytt = true } } fx = k.x; fz = k.z }
      if (klippt) { runda.lagg(rutor, klippt); nytt = true }
      nytt = rutor.stega(dt, k, runda.klar(k)) || nytt; flyttat = klipp.stega(dt, k, rutor.skar) || flyttat
      const [X, Z] = tillMattan(kamera.x, kamera.z), d = Math.hypot(Math.max(0, RAMEN.x0 - X, X - RAMEN.x1), Math.max(0, kamera.y - hojd(kamera.x, kamera.z)), Math.max(0, RAMEN.z0 - Z, Z - RAMEN.z1))
      if (!(grupp.visible = fritt > 0 && d < R * 2)) return
      matta.syn(Math.min(1, fritt, 2 - d / R)); stran.res(Math.min(1, fritt)); stran.mesh.visible = d < R; stran.glesa(d); stran.klippare(k.x, k.z, k.yaw, k.syns && k.tipp < 0.1)
      // Skickas bara när något har ändrats
      if (nytt) { nod.nytt(); nytt = false }
      if (flyttat) { stran.flyttade(); flyttat = false }
    },
    kasta() { matta.kasta(); stran.kasta(); nod.kasta() }
  }
}
