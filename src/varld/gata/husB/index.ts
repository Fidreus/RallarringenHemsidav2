// Husen av typ B och C, bodarna och husen runt om. Geometrin slås ihop per material (samnat.ts).
import { Group, Mesh, type BufferGeometry, type Material } from 'three/webgpu'
import { Lager } from '../../grannar/enkelhus'
import { lamnaGrannmaterial, lanaGrannmaterial, uJul } from '../../grannar/material'
import { Nat } from '../../hus/geo'
import { lamnaMaterial, lanaMaterial } from '../../hus/material'
import { uNatt, uSno } from '../../miljo'
import { ersattsBit } from '../../trakten/ersatts'
import type { Del, Lage, Sammanhang } from '../../typer'
import { ruta } from '../data'
import { LAKTAVSTAND } from '../husA/verktyg'
import { avstandsmatt, laggSlatt, Pahall, TAKHALL } from '../../fjarran'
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
  const sno = lanaMaterial().sno, snonat: Mesh[] = [], lysnat: Mesh[] = [], ljus = new Lager(), vagg: BufferGeometry[] = [], tak: BufferGeometry[] = [], rutor: { bas: number; skugga: boolean; vid: [number, number][] }[] = [], takdel: { nara: number; vid: [number, number][] }[] = []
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
  const klar = (l: Lager & { lakt?: Nat }, skugga: boolean, vid: [number, number][]) => {
    const bas = l.vagg.i.length
    if (l.lakt) l.vagg.fogaTill(l.lakt)
    if (bas) { vagg.push(l.vagg.geometri()); rutor.push({ bas, skugga, vid }) }
    if (l.tak.trianglar) { takdel.push({ nara: laggSlatt(l.tak), vid }); tak.push(l.tak.geometri()) }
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
  // Trakten ersätter dem med bättre hus när den kommer (trakten/ersatts.ts), så de är egna bitar sist i näten
  const antal = { vagg: vagg.length, tak: tak.length }, glas = [ljus.glas.geometri(null, true)]
  for (const h of ['norrut', 'osterut', 'vasterut']) {
    const l = new Lager()
    for (const [i, b] of bak.filter((b) => hall(b) === h).entries()) { byggBakhus(l, b, b.avst > nara); if (i % 16 === 15) await paus() }
    for (const [namn, till] of [['vagg', vagg], ['tak', tak], ['glas', glas]] as const) if (l[namn].i.length) till.push(l[namn].geometri(null, namn === 'glas'))
    await paus()
  }

  const vaggnat = new Samnat(vagg, mat.vagg); await paus()
  const taknat = new Samnat(tak, mat.tak), glasnat = new Samnat(glas, mat.glas); await paus()
  vaggnat.mesh.name = 'husB-vagg'; taknat.mesh.name = 'husB-tak'; glasnat.mesh.name = 'husB-glas'
  const avanmal = [...vaggnat.bitar.slice(antal.vagg), ...taknat.bitar.slice(antal.tak), ...glasnat.bitar.slice(1)].map(ersattsBit)
  // Läkten kastar ingen skugga (se husA), och undertaket, som ligger bland väggarna, kastar takets
  const vaggar = vaggnat.bitar.slice(0, antal.vagg).map((bit, i) => ({ bit, vid: rutor[i].vid, nara: bit.ix, bort: [bit.ix[0].subarray(0, rutor[i].bas)] }))
  // Taken slätas ut på långt håll (fjarran.ts)
  const takbitar = taknat.bitar.slice(0, antal.tak).map((bit, i) => {
    const { nara, vid } = takdel[i], alla = bit.ix[0], n = vid.length, slat = alla.length > nara
    return { bit, nara: [alla.subarray(0, nara)], slat: [alla.subarray(slat ? nara : 0)], pahall: new Pahall(vid.reduce((s, p) => s + p[0], 0) / n, vid.reduce((s, p) => s + p[1], 0) / n, TAKHALL) }
  })
  grupp.add(vaggnat.mesh, taknat.mesh, glasnat.mesh, ...vaggnat.skuggor(vaggar.map((v, i) => (rutor[i].skugga ? v.bort[0] : undefined))))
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
      const lakt = LAKTAVSTAND[ctx.kvalitet] * avstandsmatt()
      for (const v of vaggar) v.bit.ix = v.vid.some((p) => Math.hypot(p[0] - x, y, p[1] - z) < lakt) ? v.nara : v.bort
      for (const t of takbitar) t.bit.ix = t.pahall.ny(kamera) ? t.slat : t.nara
      vaggnat.uppdatera(kamera); taknat.uppdatera(kamera); glasnat.uppdatera(kamera)
      lan.uppdatera(tid)
      syns()
    },
    kasta() { for (const a of avanmal) a(); grupp.children.forEach((m) => (m as Mesh).geometry.dispose()); lamnaGrannmaterial(grad > 0); lamnaMaterial() }
  }
}
