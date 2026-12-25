/**
 * Barnet på 12 som klipper gräset: en påhittad liten figur i gul tröja, shorts, röda gummistövlar, keps och hörselkåpor som är gjorda för någon större.
 *   barnkropp.ts    måtten, kläderna och nätet      barnskelett.ts  hållningen blir benens matriser
 *   barnrorelse.ts  stegen, hållningarna och händerna på styret
 * Finns bara på sommaren. Börjar sidan i jul byggs det i förväg i bakgrunden (index.ts), så att inget behöver göras när läget byts.
 */
import { Group, type BufferGeometry, SkinnedMesh, Sphere, Vector3 } from 'three/webgpu'
import { hojd } from '../../gata/hojd'
import { SOL } from '../../ljus'
import { uNatt, uSno } from '../../miljo'
import { solriktning } from '../../plats'
import type { Kvalitet, Sammanhang } from '../../typer'
import { FOT, I } from '../manniska/pose'
import { Svav } from '../manniska/svav'
import { kroppsmaterial, svavmaterial } from '../manniska/yta'
import type { Figur, Rorelse } from '../typer'
import { byggBarn } from './barnkropp'
import { Barnrorelser, type Plats } from './barnrorelse'
import { Barnskelett } from './barnskelett'
import { SNOFRITT } from './klippare'
import type { Klippning } from './matt'

/** Meter där den glesa formen tar över, och där skuggorna under fötterna slutar. */
const GLES: Record<Kvalitet, number> = { lag: 11, mellan: 16, hog: 24 }, SKUGGA: Record<Kvalitet, number> = { lag: 20, mellan: 60, hog: 90 }
const SOLIDAG = solriktning(SOL.dag.azimut, SOL.dag.hojd)
/** För proven. */
export interface Barn extends Figur { ror: Barnrorelser; sk: Barnskelett; nat: Record<'nara' | 'fjarran', BufferGeometry> }

/** `k` = klipparen som händerna håller i så mycket som k.haller säger. Regin skriver i den. `mark` = markens höjd i världen. */
export function skapaBarn(ctx: Sammanhang, k: () => Readonly<Klippning>, mark: (x: number, z: number) => number = hojd): Barn {
  const kval = ctx.kvalitet, kropp = kroppsmaterial(kval), skuggor = svavmaterial(kval), grupp = new Group(), sk = new Barnskelett(), ror = new Barnrorelser(sk, 1207)
  grupp.name = 'barnet på 12'
  const nat = (niva: Kvalitet | 'fjarran') => {
    const m = new SkinnedMesh(byggBarn(niva).geometri(), kropp)
    m.name = 'liv barnet på 12'
    m.bindMode = 'detached'; m.skeleton = sk.skelett // benen räknas i figurens egna mått
    m.boundingSphere = new Sphere(new Vector3(0, 0.6, 0.1), 1)
    m.receiveShadow = true; m.castShadow = false
    m.userData.liv = { x: 0, y: 0, z: 0, w: 12 }
    grupp.add(m)
    return m
  }
  const nara = nat(kval), fjarran = nat('fjarran'), svav = new Svav(4, skuggor), M = svav.mesh.userData as Svav['data'], p = new Vector3(), V: Plats = { x: 0, y: 0, z: 0, yaw: 0, mark }
  fjarran.visible = false
  grupp.add(svav.mesh)

  return {
    grupp, ror, sk, nat: { nara: nara.geometry, fjarran: fjarran.geometry },
    uppdatera(dt: number, r: Readonly<Rorelse>, avstand: number) {
      const syns = avstand < 160 && (uSno.value as number) < SNOFRITT, gles = fjarran.visible ? avstand > GLES[kval] - 1.5 : avstand > GLES[kval]
      nara.visible = syns && !gles; fjarran.visible = syns && gles; svav.mesh.visible = syns && avstand < SKUGGA[kval]
      if (!syns) return
      grupp.updateWorldMatrix(true, false)
      const e = grupp.matrixWorld.elements
      V.x = e[12]; V.y = e[13]; V.z = e[14]; V.yaw = Math.atan2(e[8], e[10])
      ror.uppdatera(dt, r, k(), V, grupp.matrixWorld)
      const u = (gles ? fjarran : nara).userData.liv
      u.x = ror.liv[0]; u.y = ror.liv[1]; u.z = ror.liv[2]
      if (!svav.mesh.visible) return
      // Skuggorna följer fötterna och kroppen, och marken där de står
      const P = ror.ut, natt = uNatt.value as number, satt = r.hallning === 'sitt'
      for (let i = 0; i < 2; i++) {
        const o = I.fot + i * FOT, s = i ? M.fotH : M.fotV
        p.set(P[o], 0, P[o + 2] + 0.03).applyMatrix4(grupp.matrixWorld)
        const y = mark(p.x, p.z)
        s.set(p.x, y, p.z, Math.max(0, 1 - (V.y + P[o + 1] - y) * 8) * (satt ? 0.35 : 0.7))
      }
      p.set(P[0] * 0.7, 0, P[2] * 0.6 + 0.02).applyMatrix4(grupp.matrixWorld); p.y = mark(p.x, p.z)
      M.kropp.set(p.x, p.y, p.z, 0.42 + 0.06 * (1 - natt) + (satt ? 0.12 : 0))
      const d = 0.4, lx = (mark(p.x + d, p.z) - mark(p.x - d, p.z)) / (2 * d), lz = (mark(p.x, p.z + d) - mark(p.x, p.z - d)) / (2 * d)
      M.skugga.set(-SOLIDAG.x * (1 - natt) + 0.001, -SOLIDAG.z * (1 - natt), lx, lz)
      svav.uppdatera(dt)
    },
    kasta() { grupp.removeFromParent(); nara.geometry.dispose(); fjarran.geometry.dispose(); sk.skelett.dispose(); svav.kasta(); kropp.dispose(); skuggor.dispose() }
  }
}
