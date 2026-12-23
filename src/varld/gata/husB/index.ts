// Husen av typ B och C, bodarna och husen runt om. Geometrin slås ihop per material och husgrupp, så att det som är utom synhåll slipper ritas.
import { Group, Mesh, type BufferGeometry, type Material, type Texture } from 'three/webgpu'
import { Lager } from '../../grannar/enkelhus'
import { skapaMaterial, uJul } from '../../grannar/material'
import { Nat } from '../../hus/geo'
import { lamnaMaterial, lanaMaterial } from '../../hus/material'
import { uNatt, uSno } from '../../miljo'
import { byggPanorama, panoramasteg } from '../../oppningar/spegling'
import type { Del, Lage, Sammanhang } from '../../typer'
import { LAKTAVSTAND, utanLaktskugga } from '../husA/verktyg'
import { bodlista, byggBod } from './bodar'
import type { Grad } from './bygg'
import { former } from './form'
import { byggHus } from './hus'
import { bakhus, byggBakhus, type Bakhus } from './runtom'

/** Hus som ligger nära varandra ritas ihop. Bodarna följer med den närmaste gruppen. */
const GRUPPER: [string, number[]][] = [['norr', [5, 44, 46, 48]], ['oster', [32, 36]], ['mitten', [12]], ['infart', [2, 4, 6]]]
export async function skapaHusB(ctx: Sammanhang): Promise<Del> {
  const grupp = new Group(), grad: Grad = ctx.kvalitet === 'lag' ? 0 : ctx.kvalitet === 'mellan' ? 1 : 2, bredd = grad ? 512 : 256, bilder: Partial<Record<'dag' | 'jul', Texture>> = {}, nu = (): 'dag' | 'jul' => (uNatt.value > 0.5 ? 'jul' : 'dag')
  // Bygget delas upp i korta steg, så att sidan inte låser sig. I utvecklingsläge skrivs tiderna ut.
  let t0 = performance.now(), arbete = 0, langst = 0
  const matt = () => { const d = performance.now() - t0; arbete += d; langst = Math.max(langst, d) }, paus = async () => { matt(); await new Promise<void>((r) => setTimeout(r)); t0 = performance.now() }
  bilder[nu()] = byggPanorama(nu() === 'jul', bredd)
  const mat = skapaMaterial(bilder[nu()]!, grad > 0), sno = lanaMaterial().sno, geometrier: BufferGeometry[] = [], snonat: Mesh[] = [], lysnat: Mesh[] = [], ljus = new Lager(), vaggar: { g: BufferGeometry; bas: number; vid: [number, number][] }[] = []
  const lagg = (g: BufferGeometry, m: Material, namn: string, skugga: boolean, ordning = 0) => {
    const mesh = new Mesh(g, m)
    mesh.name = `husB-${namn}`
    mesh.castShadow = skugga
    mesh.receiveShadow = m !== mat.lampa && m !== mat.sken
    mesh.renderOrder = ordning
    mesh.matrixAutoUpdate = false
    g.computeBoundingSphere()
    geometrier.push(g)
    grupp.add(mesh)
    return mesh
  }
  const klar = (l: Lager & { lakt?: Nat }, namn: string, nara: boolean, vid: [number, number][] = []) => {
    const bas = l.vagg.i.length
    if (l.lakt) l.vagg.fogaTill(l.lakt)
    if (bas) {
      const mesh = lagg(l.vagg.geometri(), mat.vagg, `vagg-${namn}`, nara) // undertaket kastar takets skugga
      if (l.lakt) { utanLaktskugga(mesh, bas); vaggar.push({ g: mesh.geometry, bas, vid }) }
    }
    if (l.tak.trianglar > 600) lagg(l.tak.geometri(), mat.tak, `tak-${namn}`, false)
    else ljus.tak.fogaTill(l.tak)
    // Små tak, glas, snö och lampor är så få trianglar att de ritas i ett anrop för hela sidan
    for (const k of ['glas', 'sno', 'lampa', 'sken'] as const) ljus[k].fogaTill(l[k])
  }

  const F = former(), bodar = bodlista(), mitt = GRUPPER.map(([, n]) => { const p = F.filter((f) => n.includes(f.hus.nr)).map((f) => f.ram.o); return [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length] })
  for (const [i, [namn, nr]] of GRUPPER.entries()) {
    const l = Object.assign(new Lager(), { lakt: new Nat() }), vid: [number, number][] = [], punkt = (p: [number, number][]) => vid.push(...p)
    for (const f of F) if (nr.includes(f.hus.nr)) { byggHus(l, f, grad); f.hus.delar.forEach((d) => punkt(d.poly)); await paus() }
    for (const b of bodar) { const d = mitt.map((m) => Math.hypot(m[0] - b.poly[0][0], m[1] - b.poly[0][1])); if (d.indexOf(Math.min(...d)) === i) { byggBod(l, b, grad); punkt(b.poly) } }
    klar(l, namn, true, vid)
    await paus()
  }

  const bak = bakhus([80, 130, 150][grad]), hall = (b: Bakhus) => (b.h.plats.o[1] < -62 ? 'norrut' : b.h.plats.o[0] > 0 ? 'osterut' : 'vasterut')
  for (const h of ['norrut', 'osterut', 'vasterut']) { const l = new Lager(); for (const [i, b] of bak.filter((b) => hall(b) === h).entries()) { byggBakhus(l, b); if (i % 16 === 15) await paus() } klar(l, h, false); await paus() }

  if (ljus.tak.trianglar) lagg(ljus.tak.geometri(), mat.tak, 'tak-sma', false)
  if (ljus.glas.trianglar) lagg(ljus.glas.geometri(null, true), mat.glas, 'glas', false)
  if (ljus.sno.trianglar) snonat.push(lagg(ljus.sno.geometri(null, true), sno, 'sno', false))
  if (ljus.lampa.trianglar) lysnat.push(lagg(ljus.lampa.geometri(null, true), mat.lampa, 'lampor', false, 6))
  if (ljus.sken.trianglar) lysnat.push(lagg(ljus.sken.geometri(), mat.sken, 'sken', false, 5))

  let pagar: ReturnType<typeof panoramasteg> | null = null
  const sattLage = (lage: Lage) => { uJul.value = lage === 'jul' ? 1 : 0 }
  sattLage(ctx.lage)
  const syns = () => { for (const m of snonat) m.visible = uSno.value > 0.02; for (const m of lysnat) m.visible = uNatt.value > 0.02 }
  syns()
  matt()
  if (import.meta.env.DEV) console.warn(`gata/husB: ${Math.round(arbete)} ms i steg om högst ${Math.round(langst)} ms, ${geometrier.reduce((s, g) => s + (g.index?.count ?? 0) / 3, 0)} trianglar i ${geometrier.length} nät`)
  return {
    grupp,
    sattLage,
    uppdatera(_dt, _t, kamera) {
      const { x, y, z } = kamera.position
      for (const { g, bas, vid } of vaggar) g.setDrawRange(0, vid.some((p) => Math.hypot(p[0] - x, y, p[1] - z) < LAKTAVSTAND[ctx.kvalitet]) ? Infinity : bas)
      const n = nu(), b = bilder[n]
      if (b && mat.spegel.value !== b) mat.spegel.value = b
      const annat = b ? (n === 'dag' ? 'jul' : 'dag') : n
      if (!bilder[annat]) { pagar ??= panoramasteg(annat === 'jul', bredd); const s = pagar.next(); if (s.done) { bilder[annat] = s.value; pagar = null } }
      syns()
    },
    kasta() { geometrier.forEach((g) => g.dispose()); mat.kasta(); Object.values(bilder).forEach((t) => t?.dispose()); lamnaMaterial() }
  }
}
