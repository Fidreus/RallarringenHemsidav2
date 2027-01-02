/**
 * Slagfältet på triangeln: allt som står still eller ändras långsamt. Delarna ligger i var sin fil:
 *   murar.ts    snömurar eller halmbalar, drivor och det som rasat      (ytan i snoyta.ts)
 *   spar.ts     upptrampad mark, fotspår och märken efter bollar
 *   flaggor.ts  lagens flaggor på stång och på marken
 *   bord.ts     borden, bollhögarna och gränsen runt om                 (måtten i grans.ts)
 *   faltljus.ts marschaller, snölyktor och på nyår ljusslingan, och skenet som allt på fältet delar
 */
import { Group, type PerspectiveCamera } from 'three/webgpu'
import type { Sammanhang } from '../../../varld/typer'
import type { Bilddel, Falt } from '../typer'
import { skapaPynt } from './bord'
import { byggmaterial, lanaFaltsken, skapaFaltljus } from './faltljus'
import { skapaFlaggor } from './flaggor'
import { skapaMurar } from './murar'
import { snomaterial } from './snoyta'
import { skapaSpar } from './spar'

export function skapaSlagfalt(falt: Falt, ctx: Sammanhang, _kamera: PerspectiveCamera): Bilddel & { grupp: Group } {
  const grupp = new Group(), lan = lanaFaltsken(ctx), sken = lan?.sken ?? null, mSak = byggmaterial(sken), mSno = falt.arstid === 'jul' ? snomaterial(sken, ctx.kvalitet) : null
  const murar = skapaMurar(falt, ctx, sken), spar = skapaSpar(falt, ctx, sken), flaggor = skapaFlaggor(falt, ctx, sken, mSak), pynt = skapaPynt(falt, ctx, sken, mSak, mSno), ljus = sken ? skapaFaltljus(falt, ctx, mSak) : null
  const rorliga: Bilddel[] = [murar, spar, flaggor]
  grupp.name = 'slagfältet'
  grupp.add(murar.grupp, spar.grupp, flaggor.grupp, pynt.grupp)
  if (ljus) grupp.add(ljus.grupp)
  return {
    grupp,
    uppdatera(m, handelser, dt, alfa) { for (const d of rorliga) d.uppdatera(m, handelser, dt, alfa) },
    kasta() { grupp.removeFromParent(); for (const d of [...rorliga, pynt]) d.kasta(); ljus?.kasta(); lan?.kasta(); mSak.dispose(); mSno?.dispose() }
  }
}
