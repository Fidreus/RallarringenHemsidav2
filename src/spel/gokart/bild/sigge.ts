/**
 * Sigge på banan: samma figur som på gatan, ställd där reglerna säger. Skylten och ringen runt honom ritas av bansaker.ts.
 * Går han inte att bygga körs loppet utan bild av honom, men han finns kvar i reglerna.
 */
import { Group, type PerspectiveCamera } from 'three/webgpu'
import { skapaSigge } from '../../../varld/liv/djur'
import type { Rorelse } from '../../../varld/liv/typer'
import type { Sammanhang } from '../../../varld/typer'
import type { Bilddel } from '../typer'
import { markVid } from './niva'
import { snodjup } from './snodjup'

const SYNS = 90, FLYTT = 1.5 // meter: längre än så går han inte mellan två bilder, då har han bytt plats

export async function skapaSiggebild(ctx: Sammanhang, kamera: PerspectiveCamera): Promise<Bilddel & { grupp: Group }> {
  const grupp = new Group(), figur = await skapaSigge(ctx), g = figur.grupp, r: Rorelse = { fart: 0, svang: 0, hallning: 'sitt', blick: [0, 0] }
  grupp.name = 'sigge på banan'
  grupp.add(g)
  let x = NaN, z = NaN
  return {
    grupp,
    uppdatera(lopp, _h, dt, alfa) {
      const S = lopp.sigge
      grupp.visible = !!S
      if (!S) return
      const bak = (1 - alfa) / 120, nx = S.x - S.vx * bak, nz = S.z - S.vz * bak, hopp = !(Math.hypot(nx - x, nz - z) < FLYTT)
      x = nx; z = nz
      r.fart = S.fart; r.svang = S.svang; r.hallning = S.hallning; r.blick[0] = S.blick[0]; r.blick[1] = S.blick[1]
      const y = markVid(lopp.bana, x, z, S.s)
      g.position.set(x, y + snodjup(x, z, y), z)
      g.rotation.y = S.rikt + Math.PI
      const avstand = kamera.position.distanceTo(g.position)
      if (hopp && 'hoppa' in figur) (figur as typeof figur & { hoppa(r: Rorelse, sek?: number): void }).hoppa(r, 1)
      g.visible = avstand < SYNS
      if (g.visible) figur.uppdatera(dt, r, avstand)
    },
    kasta() { figur.kasta(); grupp.removeFromParent() }
  }
}
