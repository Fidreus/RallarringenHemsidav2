// Husen av typ B och C, bodarna och husen runt om. Geometrin slås ihop per material (samnat.ts).
import { Group, Mesh, type BufferGeometry, type Material } from 'three/webgpu'
import { Lager } from '../../grannar/enkelhus'
import { lamnaGrannmaterial, lanaGrannmaterial, uJul } from '../../grannar/material'
import { Nat } from '../../hus/geo'
import { lamnaMaterial, lanaMaterial } from '../../hus/material'
import { uNatt, uSno } from '../../miljo'
import type { Del, Lage, Sammanhang } from '../../typer'
import { ruta } from '../data'
import { LAKTAVSTAND } from '../husA/verktyg'
import { RACKVIDD } from '../mark/former'
import { Samnat } from '../samnat'
import { bodlista, byggBod } from './bodar'
import type { Grad } from './bygg'
import { former } from './form'
import { byggHus } from './hus'
import { bakhus, byggBakhus, type Bakhus } from './runtom'

export async function skapaHusB(ctx: Sammanhang): Promise<Del> {
  const grupp = new Group(), grad: Grad = ctx.kvalitet === 'lag' ? 0 : ctx.kvalitet === 'mellan' ? 1 : 2, lan = await lanaGrannmaterial(grad > 0), { mat } = lan
  // Bygget delas upp i korta steg, så att sidan inte låser sig. I utvecklingsläge skrivs tiderna ut.
  let t0 = performance.now(), arbete = 0, langst = 0
  const matt = () => { const d = performance.now() - t0; arbete += d; langst = Math.max(langst, d) }, paus = async () => { matt(); await new Promise<void>((r) => setTimeout(r)); t0 = performance.now() }
  const sno = lanaMaterial().sno, snonat: Mesh[] = [], lysnat: Mesh[] = [], ljus = new Lager(), vagg: BufferGeometry[] = [], tak: BufferGeometry[] = [], rutor: { bas: number; skugga: boolean; vid: [number, number][] }[] = []
  const lagg = (g: BufferGeometry, m: Material, namn: string, ordning = 0) => {
    const mesh = new Mesh(g, m)
    mesh.name = `husB-${namn}`
    mesh.receiveShadow = m !== mat.lampa && m !== mat.sken
    mesh.renderOrder = ordning
    mesh.matrixAutoUpdate = false
    grupp.add(mesh)
    return mesh
  }
  const medLakt = () => Object.assign(new Lager(), { lakt: new Nat() })
  const klar = (l: Lager & { lakt?: Nat }, skugga: boolean, vid: [number, number][] = []) => {
    const bas = l.vagg.i.length
    if (l.lakt) l.vagg.fogaTill(l.lakt)
    if (bas) { vagg.push(l.vagg.geometri()); rutor.push({ bas, skugga, vid }) }
    if (l.tak.trianglar) tak.push(l.tak.geometri())
    // Glas, snö och lampor är så få trianglar att de ritas för hela gatan på en gång
    for (const k of ['glas', 'sno', 'lampa', 'sken'] as const) ljus[k].fogaTill(l[k])
  }

  // Varje hus är en egen del, och bodarna slås ihop i rutor om 50 m
  for (const f of former()) { const l = medLakt(); byggHus(l, f, grad); await paus(); klar(l, true, f.hus.delar.flatMap((d) => d.poly)); await paus() }
  const bodar = new Map<string, ReturnType<typeof bodlista>>()
  for (const b of bodlista()) { const [x, z] = b.poly[0], id = ruta(x, z); bodar.set(id, [...(bodar.get(id) ?? []), b]) }
  for (const rad of bodar.values()) { const l = medLakt(); for (const b of rad) byggBod(l, b, grad); klar(l, true, rad.flatMap((b) => b.poly)); await paus() }

  // Längst bort räcker väggar, tak och fönster
  const bak = bakhus(RACKVIDD), nara = [80, 130, 150][grad], hall = (b: Bakhus) => (b.h.plats.o[1] < -62 ? 'norrut' : b.h.plats.o[0] > 0 ? 'osterut' : 'vasterut')
  for (const h of ['norrut', 'osterut', 'vasterut']) { const l = new Lager(); for (const [i, b] of bak.filter((b) => hall(b) === h).entries()) { byggBakhus(l, b, b.avst > nara); if (i % 16 === 15) await paus() } klar(l, false); await paus() }

  const vaggnat = new Samnat(vagg, mat.vagg); await paus()
  const taknat = new Samnat(tak, mat.tak); await paus()
  vaggnat.mesh.name = 'husB-vagg'; taknat.mesh.name = 'husB-tak'
  // Läkten kastar ingen skugga (se husA), och undertaket, som ligger bland väggarna, kastar takets
  const vaggar = vaggnat.bitar.map((bit, i) => ({ bit, vid: rutor[i].vid, nara: bit.ix, bort: [bit.ix[0].subarray(0, rutor[i].bas)] }))
  grupp.add(vaggnat.mesh, taknat.mesh, ...vaggnat.skuggor(vaggar.map((v, i) => (rutor[i].skugga ? v.bort[0] : undefined))))
  lagg(ljus.glas.geometri(null, true), mat.glas, 'glas')
  snonat.push(lagg(ljus.sno.geometri(null, true), sno, 'sno'))
  lysnat.push(lagg(ljus.lampa.geometri(null, true), mat.lampa, 'lampor', 6), lagg(ljus.sken.geometri(), mat.sken, 'sken', 5))

  const sattLage = (lage: Lage) => { uJul.value = lage === 'jul' ? 1 : 0 }
  sattLage(ctx.lage)
  const syns = () => { for (const m of snonat) m.visible = uSno.value > 0.02; for (const m of lysnat) m.visible = uNatt.value > 0.02 }
  syns()
  matt()
  if (import.meta.env.DEV) console.warn(`gata/husB: ${Math.round(arbete)} ms i steg om högst ${Math.round(langst)} ms, ${grupp.children.reduce((s, m) => s + (m.castShadow ? 0 : (m as Mesh).geometry.index!.count / 3), 0)} trianglar`)
  return {
    grupp,
    sattLage,
    uppdatera(_dt, tid, kamera) {
      const { x, y, z } = kamera.position
      for (const v of vaggar) v.bit.ix = v.vid.some((p) => Math.hypot(p[0] - x, y, p[1] - z) < LAKTAVSTAND[ctx.kvalitet]) ? v.nara : v.bort
      vaggnat.uppdatera(kamera); taknat.uppdatera(kamera)
      lan.uppdatera(tid)
      syns()
    },
    kasta() { grupp.children.forEach((m) => (m as Mesh).geometry.dispose()); lamnaGrannmaterial(grad > 0); lamnaMaterial() }
  }
}
