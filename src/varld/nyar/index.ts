/**
 * Fyrverkerierna: ritar det som är igång i tablån (tabla.ts). Laddas först när nyårstemat visas.
 *   stjarnor.ts  allt som glöder, ett ritanrop
 *   rok.ts       krutröken och snön som yr, ett ritanrop
 *   sken.ts      ljuset över snön, taken och husen: några punktljus som bara finns i scenen medan något lyser
 */
import { Group, PointLight, type Camera } from 'three/webgpu'
import { uBlixt } from '../miljo'
import type { Del, Kvalitet, Sammanhang } from '../typer'
import { axeln } from './former'
import { skapaRok } from './rok'
import { Sken } from './sken'
import { skapaStjarnor } from './stjarnor'
import { tabla } from './tabla'

/** Lampor för det som smäller i luften (en till lyser upp det närmaste runt fontäner och smällare), och hur många skott som ryms samtidigt. Renderaren har åtta punktljus, och julen använder två. */
const STORA: Record<Kvalitet, number> = { lag: 2, mellan: 2, hog: 3 }, TAK: Record<Kvalitet, number> = { lag: 30, mellan: 36, hog: 36 }

export function skapaNyar(ctx: Sammanhang): Del {
  const grupp = new Group(), lugn = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  grupp.name = 'nyar'
  const sken = new Sken(STORA[ctx.kvalitet], lugn), stjarnor = skapaStjarnor(ctx.kvalitet, lugn), rok = skapaRok(ctx.kvalitet, sken.lampor)
  const ljus = sken.lampor.map(() => { const l = new PointLight(0xffffff, 0, 0, 2); l.visible = false; return l })
  grupp.add(rok.mesh, stjarnor.mesh, ...ljus)
  let pa = !!ctx.nyar, kx = 0, kz = 0
  const satt = (nu: boolean) => { pa = grupp.visible = nu; if (nu) tabla.mangd = lugn ? 0.5 : 1; else uBlixt.value.setRGB(0, 0, 0) }
  satt(pa)
  return {
    grupp,
    sattNyar(nu) {
      satt(nu)
      // Tablån står still medan det är jul. Det som var i luften ska inte hänga kvar där när någon kommer tillbaka en stund senare
      if (!nu) { for (const q of tabla.igang) q.nr = 0; rok.tom() }
    },
    uppdatera(_dt, _tid, kamera: Camera) {
      if (!pa) return
      tabla.tak = TAK[ctx.kvalitet] // varje bild: när kvaliteten byts finns den gamla och den nya samtidigt en stund
      const e = kamera.matrixWorld.elements
      kx = e[12]; kz = e[14]
      sken.stega(tabla, kx, kz)
      uBlixt.value.setRGB(sken.mark.r, sken.mark.g, sken.mark.b)
      stjarnor.uDamp.value = sken.damp
      // Ett släckt ljus tas ur scenen, så att det inte kostar något. Materialen byggs inte om: lamporna är data (DynamicLighting)
      sken.lampor.forEach((l, i) => {
        const o = ljus[i], I = Math.max(l.r, l.g, l.b)
        o.visible = I > (i < ljus.length - 1 ? 2 : 0.02)
        if (!o.visible) return
        o.intensity = I; o.color.setRGB(l.r / I, l.g / I, l.b / I); o.position.set(l.x, l.y, l.z)
      })
      stjarnor.uppdatera(tabla.igang, tabla.tid, (i) => { const q = tabla.igang[i]; return axeln(q, kx - q.mx, kz - q.mz) })
      rok.uppdatera(tabla)
    },
    kasta() { satt(false); stjarnor.kasta(); rok.kasta(); ljus.forEach((l) => l.dispose()) }
  }
}
