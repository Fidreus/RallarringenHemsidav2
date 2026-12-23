// Husen runt nr 66: nr 64 och 68 i detalj, övriga hus förenklade och sammanslagna.
import { Group, Mesh, type BufferGeometry, type Material, type Texture } from 'three/webgpu'
import { lamnaMaterial, lanaMaterial } from '../hus/material'
import { uNatt, uSno } from '../miljo'
import { byggPanorama, panoramasteg } from '../oppningar/spegling'
import type { Del, Lage, Sammanhang } from '../typer'
import { husA, husR, Lager } from './enkelhus'
import { skapaMaterial, uJul } from './material'
import { bodenPa66, skapa64, skapa68 } from './nara'
import { hoger, husplan, type P2 } from './plan'
import { HUS66 } from '../plats'

const NARA = 62, LANGT = 95

export async function skapaGrannar(ctx: Sammanhang): Promise<Del> {
  const grupp = new Group(), lag = ctx.kvalitet === 'lag', fin = !lag, bredd = lag ? 256 : 512, plan = husplan(lag ? 150 : 205), nara = new Lager(), fjarran = [new Lager(), new Lager()]
  const bilder: Partial<Record<'dag' | 'jul', Texture>> = {}, nu = (): 'dag' | 'jul' => (uNatt.value > 0.5 ? 'jul' : 'dag')
  bilder[nu()] = byggPanorama(nu() === 'jul', bredd)
  const mat = skapaMaterial(bilder[nu()]!, fin), sno = lanaMaterial().sno, geometrier: BufferGeometry[] = [], snonat: Mesh[] = [], lysnat: Mesh[] = [], delar: Del[] = []

  for (const h of plan.a) if (h.nr !== 64 && h.nr !== 68) husA(h.avst < NARA ? nara : fjarran[h.plats.o[1] > 20 ? 1 : 0], h, fin && h.avst < NARA, undefined, h.avst > LANGT)
  const ez: P2 = [Math.sin(HUS66.rotY), Math.cos(HUS66.rotY)], ram66 = { o: [HUS66.x, HUS66.z] as P2, ez, ex: hoger(ez), s: 1 as const }, nr = (n: number) => plan.a.find((h) => h.nr === n)!
  delar.push(skapa64(ctx, nara, nr(64).plats, ram66))
  const d68 = skapa68(lag ? null : ctx, nara, nr(68))
  if (d68) delar.push(d68)
  bodenPa66(nara, ram66)
  delar.forEach((d) => grupp.add(d.grupp))
  for (const h of plan.ovriga) husR(h.avst < NARA ? nara : fjarran[h.plats.o[1] > 20 ? 1 : 0], h, fin && h.avst < NARA, h.avst > LANGT)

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
  ;[nara, ...fjarran].forEach((l, k) => {
    const s = k === 0, n = ['nara', 'fjarran-1', 'fjarran-2'][k]
    if (l.vagg.trianglar) lagg(l.vagg.geometri(), mat.vagg, `vagg-${n}`, s)
    if (l.tak.trianglar) lagg(l.tak.geometri(), mat.tak, `tak-${n}`, false) // undertaket kastar skuggan
    if (l.glas.trianglar) lagg(l.glas.geometri(null, true), mat.glas, `glas-${n}`, false)
    if (l.sno.trianglar) snonat.push(lagg(l.sno.geometri(null, true), sno, `sno-${n}`, false))
  })

  for (const l of fjarran) { nara.lampa.fogaTill(l.lampa); nara.sken.fogaTill(l.sken) }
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
