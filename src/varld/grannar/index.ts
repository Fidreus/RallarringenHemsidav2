// Grannhusen intill, nr 64 och 68, och boden på 66:s tomt. Resten av gatans hus byggs i gata/husA och gata/husB.
import { Group, Mesh, type BufferGeometry, type Material, type Texture } from 'three/webgpu'
import { lamnaMaterial, lanaMaterial } from '../hus/material'
import { uNatt, uSno } from '../miljo'
import { byggPanorama, panoramasteg } from '../oppningar/spegling'
import type { Del, Lage, Sammanhang } from '../typer'
import { lyftNat } from '../gata/lyft'
import { niva } from '../mark/hojd'
import { Lager } from './enkelhus'
import { skapaMaterial, uJul } from './material'
import { bodenPa66, skapa64, skapa68 } from './nara'
import { hoger, husplan, type P2 } from './plan'
import { HUSA } from '../gata/data'
import { HUS66 } from '../plats'

export async function skapaGrannar(ctx: Sammanhang): Promise<Del> {
  const grupp = new Group(), lag = ctx.kvalitet === 'lag', fin = !lag, bredd = lag ? 256 : 512, { a: hus } = husplan(60), nara = new Lager()
  const bilder: Partial<Record<'dag' | 'jul', Texture>> = {}, nu = (): 'dag' | 'jul' => (uNatt.value > 0.5 ? 'jul' : 'dag')
  bilder[nu()] = byggPanorama(nu() === 'jul', bredd)
  const mat = skapaMaterial(bilder[nu()]!, fin), sno = lanaMaterial().sno, geometrier: BufferGeometry[] = [], snonat: Mesh[] = [], lysnat: Mesh[] = [], delar: Del[] = []

  const ez: P2 = [Math.sin(HUS66.rotY), Math.cos(HUS66.rotY)], ram66 = { o: [HUS66.x, HUS66.z] as P2, ez, ex: hoger(ez), s: 1 as const }, nr = (n: number) => hus.find((h) => h.nr === n)!
  /** Huset byggs i eget lager på höjden noll och lyfts helt till sin nivå, innan allt slås ihop till få ritanrop. */
  const stall = (y: number, bygg: (l: Lager) => Del | null | void) => {
    const l = new Lager(), d = bygg(l)
    for (const k of Object.keys(l) as (keyof Lager)[]) { lyftNat(l[k].p, y); nara[k].fogaTill(l[k]) }
    if (d) { d.grupp.position.y += y; delar.push(d); grupp.add(d.grupp) }
  }
  const paus = () => new Promise<void>((r) => setTimeout(r)) // sidan får rita mellan husen
  const golv = (n: number) => HUSA.find((h) => h.nr === n)!.niva
  await paus(); stall(golv(64), (l) => skapa64(ctx, l, nr(64).plats, ram66))
  await paus(); stall(golv(68), (l) => skapa68(lag ? null : ctx, l, nr(68)))
  await paus(); stall(Math.min(niva(-4.5, -10.5), niva(-2.72, -10.5), niva(-4.5, -12.95), niva(-2.72, -12.95)) - 0.02, (l) => bodenPa66(l, ram66))

  const lagg = (g: BufferGeometry, m: Material, namn: string, skugga: boolean, ordning = 0) => {
    const mesh = new Mesh(g, m)
    mesh.name = `grannar-${namn}`
    mesh.castShadow = skugga
    mesh.receiveShadow = m !== mat.lampa && m !== mat.sken
    mesh.renderOrder = ordning
    mesh.matrixAutoUpdate = false
    g.computeBoundingSphere()
    geometrier.push(g)
    grupp.add(mesh)
    return mesh
  }
  lagg(nara.vagg.geometri(), mat.vagg, 'vagg', true)
  lagg(nara.tak.geometri(), mat.tak, 'tak', false) // undertaket kastar skuggan
  lagg(nara.glas.geometri(null, true), mat.glas, 'glas', false)
  snonat.push(lagg(nara.sno.geometri(null, true), sno, 'sno', false))
  lysnat.push(lagg(nara.lampa.geometri(null, true), mat.lampa, 'lampor', false, 6), lagg(nara.sken.geometri(), mat.sken, 'sken', false, 5))

  let pagar: ReturnType<typeof panoramasteg> | null = null
  const sattLage = (lage: Lage) => { uJul.value = lage === 'jul' ? 1 : 0; delar.forEach((d) => d.sattLage?.(lage)) }
  sattLage(ctx.lage)
  return {
    grupp,
    sattLage,
    uppdatera(dt, tid, kamera) {
      const n = nu(), b = bilder[n]
      if (b && mat.spegel.value !== b) mat.spegel.value = b
      const annat = b ? (n === 'dag' ? 'jul' : 'dag') : n
      if (!bilder[annat]) { pagar ??= panoramasteg(annat === 'jul', bredd); const s = pagar.next(); if (s.done) { bilder[annat] = s.value; pagar = null } }
      for (const m of snonat) m.visible = uSno.value > 0.02
      for (const m of lysnat) m.visible = uNatt.value > 0.02
      delar.forEach((d) => d.uppdatera?.(dt, tid, kamera))
    },
    kasta() { delar.forEach((d) => d.kasta()); geometrier.forEach((g) => g.dispose()); mat.kasta(); Object.values(bilder).forEach((t) => t?.dispose()); lamnaMaterial() }
  }
}
