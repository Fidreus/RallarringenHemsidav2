/**
 * All mark utanför den färdiga ytan runt nr 66: gatan, uppfarter, gångar, gräs, rabatter, grus och trall, och snön på dem.
 *   former.ts    vilken yta som ligger var, som avståndsfält (utan three)
 *   nat.ts       nätet som följer hojd(x, z)
 *   material.ts  gatan, det stenlagda och det gröna
 *   slitage.ts   brunnar, sprickor och lappar, och spår i snön
 *   kant.ts      kantstenen
 *   sno.ts       snön
 *   lyktsken.ts  gatlyktornas ljus, inbakat i materialen
 *   fjarrskog.ts skogen där husen slutar
 *   tunnel.ts    gångtunnlarna, och marken i nätets hål vid deras mynningar
 */
import { Group, Mesh, type BufferGeometry, type Material, type Texture } from 'three/webgpu'
import { andningspaus } from '../../andrum'
import { HUS66, placera66 } from '../../plats'
import { ersatts, ersattsBit } from '../../trakten/ersatts'
import type { Del, Sammanhang } from '../../typer'
import { Samnat } from '../samnat'
import { NARA66, RAM, skapaKarta, type Hal } from './former'
import { gatumaterial, gronmaterial, kartnoder, stenmaterial, type Kartnoder } from './material'
import { skapaFjarrskog } from './fjarrskog'
import { skapaKantsten } from './kant'
import { skapaNat, type Skarv } from './nat'
import { skapaSlitage } from './slitage'
import { TUNNELHAL, skapaTunnelmark, skapaTunnlar } from './tunnel'

export { gronska, ytslag, type Ytslag } from './former'

/** Det som trakten (trakten/mark.ts) behöver av gatans mark för att fortsätta den utan skarv: hörnen längs kanten, och mönster och bilder som inte ska räknas en gång till. */
export interface Grannmark { skarv: Skarv; noder: Kartnoder; bilder: Texture[] }
let grannmark: Grannmark | undefined
export const gatansMark = () => grannmark

/** `hal` = rektangeln i husramen för nr 66 som någon annan ritar. */
export async function skapaGatumark(ctx: Sammanhang, hal: Hal = NARA66): Promise<Del> {
  if (HUS66.x !== RAM.x || HUS66.z !== RAM.z || HUS66.rotY !== RAM.rotY) console.error('gata/mark: RAM i former.ts är inte samma som HUS66 i plats.ts')
  const k = ctx.kvalitet, paus = andningspaus(), t0 = performance.now(), karta = await skapaKarta(k, hal, paus), t1 = performance.now(), nat = await skapaNat(karta, k, paus, TUNNELHAL), t2 = performance.now(), noder = await kartnoder(karta, k, paus), t3 = performance.now(), slitage = await skapaSlitage(karta, nat.bitar, noder, k, paus), t4 = performance.now(), skog = await skapaFjarrskog(karta, k, paus), t5 = performance.now()
  if (import.meta.env.DEV) console.warn(`gata/mark: karta ${Math.round(t1 - t0)} ms, nät ${Math.round(t2 - t1)} ms, mönster ${Math.round(t3 - t2)} ms, slitage ${Math.round(t4 - t3)} ms (${slitage.antal} märken), skog ${Math.round(t5 - t4)} ms (${skog.antal} träd, ${skog.tak.geometry.index!.count / 3} trianglar), ${nat.horn} hörn`)
  const grupp = new Group(), ram = placera66(new Group())
  grupp.add(ram, skog.trad) // korten räknar i världens koordinater
  // Det utanför tomterna och skogen längst bort är grovt, och byts mot trakten när den är framme
  const avanmal = [ersatts(skog.tak), ersatts(skog.trad)]
  const nats: Samnat[] = []
  const lagg = (delar: { g: BufferGeometry; ute: boolean }[], mat: Material) => {
    const s = new Samnat(delar.map((d) => d.g), mat)
    s.bitar.forEach((bit, i) => { if (delar[i].ute) avanmal.push(ersattsBit(bit)) })
    nats.push(s); ram.add(s.mesh)
    return s.mesh
  }
  const gata = gatumaterial(noder, k), gron = gronmaterial(noder, k)
  for (const [lager, mat] of [['gata', gata], ['sten', stenmaterial(noder, k)], ['gront', gron]] as const) lagg(nat.bitar.flatMap((b) => (b[lager] ? [{ g: b[lager], ute: b.ute }] : [])), mat)
  lagg(slitage.geo, slitage.mat).renderOrder = 1
  ram.add(skapaKantsten(karta, k), skog.tak, ...skapaTunnlar(k))
  for (const o of skapaTunnelmark(karta, k, gata, gron)) { ram.add(o); avanmal.push(ersatts(o)) }
  const min: Grannmark = (grannmark = { skarv: nat.skarv, noder, bilder: slitage.bilder })
  return {
    grupp,
    uppdatera(_dt, _tid, kamera) { for (const s of nats) s.uppdatera(kamera) },
    kasta() {
      for (const a of avanmal) a()
      if (grannmark === min) grannmark = undefined
      grupp.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as Material).dispose() } })
      for (const t of [...noder.texturer, ...slitage.bilder]) t.dispose()
    }
  }
}
