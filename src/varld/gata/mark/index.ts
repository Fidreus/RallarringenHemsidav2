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
 */
import { Group, Mesh, type Material } from 'three/webgpu'
import { HUS66, placera66 } from '../../plats'
import type { Del, Sammanhang } from '../../typer'
import { NARA66, RAM, skapaKarta, type Hal } from './former'
import { gatumaterial, gronmaterial, kartnoder, stenmaterial } from './material'
import { skapaFjarrskog } from './fjarrskog'
import { skapaKantsten } from './kant'
import { skapaNat } from './nat'
import { skapaSlitage } from './slitage'

export { gronska, ytslag, type Ytslag } from './former'

/** Släpper fram webbläsaren när räkningen har hållit på för länge i ett svep. */
function andningspaus(ms = 12) {
  let t = performance.now()
  return async () => { if (performance.now() - t > ms) { await new Promise((r) => setTimeout(r)); t = performance.now() } }
}

/** `hal` = rektangeln i husramen för nr 66 som någon annan ritar. */
export async function skapaGatumark(ctx: Sammanhang, hal: Hal = NARA66): Promise<Del> {
  if (HUS66.x !== RAM.x || HUS66.z !== RAM.z || HUS66.rotY !== RAM.rotY) console.error('gata/mark: RAM i former.ts är inte samma som HUS66 i plats.ts')
  const k = ctx.kvalitet, paus = andningspaus(), t0 = performance.now(), karta = await skapaKarta(k, hal, paus), t1 = performance.now(), nat = await skapaNat(karta, k, paus), t2 = performance.now(), noder = await kartnoder(karta, k, paus), t3 = performance.now(), slitage = await skapaSlitage(karta, nat, noder, k, paus), t4 = performance.now(), skog = skapaFjarrskog(karta, k), t5 = performance.now()
  if (import.meta.env.DEV) console.warn(`gata/mark: karta ${Math.round(t1 - t0)} ms, nät ${Math.round(t2 - t1)} ms, mönster ${Math.round(t3 - t2)} ms, slitage ${Math.round(t4 - t3)} ms (${slitage.antal} märken), skog ${Math.round(t5 - t4)} ms (${skog.antal} träd, ${skog.tak.geometry.index!.count / 3} trianglar), ${nat.horn} hörn`)
  const grupp = new Group(), ram = placera66(new Group())
  grupp.add(ram, skog.trad) // korten räknar i världens koordinater
  for (const [bitar, mat] of [[nat.gata, gatumaterial(noder, k)], [nat.sten, stenmaterial(noder, k)], [nat.gront, gronmaterial(noder, k)]] as const) for (const g of bitar) { const o = new Mesh(g, mat); o.receiveShadow = true; ram.add(o) }
  ram.add(skapaKantsten(karta, k), slitage.o, skog.tak)
  return {
    grupp,
    kasta() {
      grupp.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as Material).dispose() } })
      for (const t of [...noder.texturer, ...slitage.texturer]) t.dispose()
    }
  }
}
