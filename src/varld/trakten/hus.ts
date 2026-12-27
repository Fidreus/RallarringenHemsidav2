/**
 * Husen runt om: längs Olsbergsvägen, vid affären och längs cykelvägen. En del av trakten (index.ts). Tabellen är
 * data/trakten-hus.json (husdata.ts). Varje hus finns i tre former (husbygg.ts) och byts efter avståndet till kameran; all
 * geometri ligger i fyra gemensamma nät, så husen kostar fyra ritanrop tillsammans.
 */
import { Group, Vector3, type BufferGeometry, type Material } from 'three/webgpu'
import { lamnaGrannmaterial, lanaGrannmaterial, uJul } from '../grannar/material'
import { andningspaus } from '../andrum'
import { BANLINJER } from '../banlinjer'
import { hojd } from '../gata/hojd'
import { Samnat, type Bit } from '../gata/samnat'
import { Nat } from '../hus/geo'
import { lamnaMaterial, lanaMaterial } from '../hus/material'
import { uSno } from '../miljo'
import type { Del, Kvalitet, Lage, Sammanhang } from '../typer'
import { byggHusform, type Niva } from './husbygg'
import { hornen, TRAKTHUS } from './husdata'
import { form, golvet, oppningar } from './husform'

/** Gränserna i meter för [nära, mellan, syns alls]. */
const GRANSER: Record<Kvalitet, [number, number, number]> = { lag: [8, 28, 340], mellan: [24, 75, 520], hog: [32, 92, 700] }
/** Så nära en bana att huset får en form för nära håll, och så nära att det kastar skugga. */
const NARA_BANA = 25, SKUGGA = 30
const TROGHET = 4

export async function skapaTrakthus(ctx: Sammanhang): Promise<Del> {
  const grupp = new Group(), fin = ctx.kvalitet !== 'lag', lan = await lanaGrannmaterial(fin), { mat } = lan, sno = lanaMaterial().sno
  let t0 = performance.now(), arbete = 0, langst = 0
  const andas = andningspaus(), paus = async () => { const d = performance.now() - t0; arbete += d; langst = Math.max(langst, d); await andas(); t0 = performance.now() }

  const NAT = ['vagg', 'tak', 'glas', 'sno'] as const
  const geo: Record<(typeof NAT)[number], BufferGeometry[]> = { vagg: [], tak: [], glas: [], sno: [] }
  /** Per hus och nät: bitens nummer och hur många index varje form har. */
  const hus: { mitt: Vector3; radie: number; nara: boolean; skugga: boolean; delar: { nat: (typeof NAT)[number]; nr: number; antal: number[] }[]; niva: number }[] = []
  const punkter = BANLINJER.flatMap((b) => b.linje)
  for (const h of TRAKTHUS) {
    const { y0, ner } = golvet(h, hojd), f = form(h, ner), opp = oppningar(h, f)
    const horn = h.delar.flatMap((d) => hornen(h.ram, d.r)), x = (Math.min(...horn.map((p) => p[0])) + Math.max(...horn.map((p) => p[0]))) / 2, z = (Math.min(...horn.map((p) => p[1])) + Math.max(...horn.map((p) => p[1]))) / 2
    const bana = horn.reduce((m, [a, b]) => punkter.reduce((q, p) => Math.min(q, Math.hypot(p[0] - a, p[1] - b)), m), Infinity), nara = bana < NARA_BANA
    const former = ([0, 1, 2] as Niva[]).map((n) => (n < 2 || nara ? byggHusform(h, f, opp, y0, n) : null))
    const post = { mitt: new Vector3(x, y0 + 3, z), radie: Math.max(...horn.map((p) => Math.hypot(p[0] - x, p[1] - z))), nara, skugga: bana < SKUGGA, delar: [] as (typeof hus)[number]['delar'], niva: -1 }
    for (const namn of NAT) {
      const ihop = new Nat(), antal = former.map((l, n) => {
        if (!l || (namn === 'sno' && n === 0)) return 0
        const q = l[namn], fore = ihop.i.length
        // Mellan och nära har samma snö: den läggs bara in en gång
        if (!(namn === 'sno' && n === 2)) ihop.fogaTill(q)
        return ihop.i.length - fore
      })
      if (!ihop.i.length) continue
      const g = ihop.geometri(null, namn === 'glas' || namn === 'sno')
      g.computeBoundingSphere()
      post.delar.push({ nat: namn, nr: geo[namn].length, antal })
      geo[namn].push(g)
    }
    hus.push(post)
    await paus()
  }

  const material: Record<(typeof NAT)[number], Material> = { vagg: mat.vagg, tak: mat.tak, glas: mat.glas, sno }
  const nat = {} as Record<(typeof NAT)[number], Samnat>
  for (const namn of NAT) {
    if (!geo[namn].length) continue
    nat[namn] = new Samnat(geo[namn], material[namn])
    nat[namn].mesh.name = `trakten-hus-${namn}`
    grupp.add(nat[namn].mesh)
    for (const g of geo[namn]) g.dispose()
    await paus()
  }

  // Varje hus forms indexlistor. En och samma tomma lista för det som inte ritas: Samnat jämför dem som objekt
  const TOM = new Uint32Array(0)
  const listor = hus.map((p) => p.delar.map((d) => {
    const bit: Bit = nat[d.nat].bitar[d.nr], alla = bit.ix[0], [a, b, c] = d.antal
    let form = [alla.subarray(0, a), alla.subarray(a, a + b), alla.subarray(a + b, a + b + c)]
    if (d.nat === 'sno') form = [TOM, alla.subarray(0, b), alla.subarray(0, b)]
    return { bit, form, namn: d.nat, nr: d.nr }
  }))
  // Skuggor kastas bara av husen intill banorna, i den enklaste formen
  const skuggor = nat.vagg.skuggor(nat.vagg.bitar.map((_, nr) => {
    const i = hus.findIndex((p, j) => p.skugga && listor[j].some((q) => q.namn === 'vagg' && q.nr === nr))
    return i < 0 ? undefined : listor[i].find((q) => q.namn === 'vagg')!.form[0]
  }))
  grupp.add(...skuggor)

  const [N, M, S] = GRANSER[ctx.kvalitet]
  // Varje hus börjar borta och får sin form i första bilden
  for (const p of listor) for (const q of p) q.bit.ix = [TOM]
  const valj = (oga: Vector3) => hus.forEach((p, i) => {
    const d = Math.max(0, p.mitt.distanceTo(oga) - p.radie), inom = (g: number, n: number) => d < g + (p.niva >= n ? TROGHET : -TROGHET)
    const niva = p.nara && inom(N, 2) ? 2 : inom(M, 1) ? 1 : inom(S, 0) ? 0 : -1
    if (niva === p.niva) return
    p.niva = niva
    for (const q of listor[i]) q.bit.ix = [niva < 0 ? TOM : q.form[niva]]
  })

  const sattLage = (lage: Lage) => { uJul.value = lage === 'jul' ? 1 : 0 }
  sattLage(ctx.lage)
  const syns = () => { if (nat.sno) nat.sno.mesh.visible = uSno.value > 0.02 }
  syns()
  arbete += performance.now() - t0
  if (import.meta.env.DEV) console.warn(`trakten/hus: ${hus.length} hus, ${Math.round(arbete)} ms i steg om högst ${Math.round(langst)} ms`)
  return {
    grupp,
    sattLage,
    uppdatera(_dt, tid, kamera) {
      valj(kamera.position)
      syns()
      for (const n of NAT) nat[n]?.uppdatera(kamera)
      lan.uppdatera(tid)
    },
    kasta() {
      for (const n of NAT) nat[n]?.mesh.geometry.dispose()
      for (const s of skuggor) s.geometry.dispose()
      lamnaGrannmaterial(fin); lamnaMaterial()
    }
  }
}
