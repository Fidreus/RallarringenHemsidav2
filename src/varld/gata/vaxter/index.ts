/**
 * Allt som växer längs gatan utom på tomterna 64, 66 och 68: häckar, träd, buskar, rabatter, gräs och skogen runt om.
 *   plan.ts       vad som växer var, ur data.ts
 *   moduler.ts    klossarna: en meter häck, en buske, ett träd
 *   karna.ts      häckarnas täta kropp och skuggor
 *   flock.ts      vilka klossar som ritas, och hur täta de är på sitt avstånd (avstand.ts)
 *   material.ts   blad, ved och häckyta
 *   skog.ts, gras.ts
 */
import { Group, type Material, type Mesh } from 'three/webgpu'
import { uSno } from '../../miljo'
import type { Del, Lage, Sammanhang } from '../../typer'
import { uOga, uVinter } from '../../vaxter/kort'
import { arTrad, avstand, SKUGGA, TAT } from './avstand'
import { Flock } from './flock'
import { skapaGras } from './gras'
import { byggKarnor, byggSkuggor } from './karna'
import { karnmaterial, kortmaterial, vedmaterial } from './material'
import { byggKloss } from './moduler'
import { planera } from './plan'
import { skapaSkog } from './skog'

export async function skapaGatuvaxter(ctx: Sammanhang): Promise<Del> {
  const kv = ctx.kvalitet, grupp = new Group(), paus = () => new Promise((r) => setTimeout(r)), tider: number[] = []
  let t = performance.now()
  const klocka = async () => { tider.push(Math.round(performance.now() - t)); await paus(); t = performance.now() }
  const buf = await (await fetch(`${import.meta.env.BASE_URL}tillgangar/vaxter/gatutrad.bin`, { cache: 'no-cache' })).arrayBuffer()
  t = performance.now()
  const plan = planera(kv); await klocka()
  const kort = kortmaterial(kv), ved = vedmaterial(), karna = karnmaterial(kv), flock = new Flock(kort, ved, kv === 'lag' ? 40 : 75, kv === 'lag' ? 1 : 0), skog = skapaSkog(kv, plan.fjarran); await klocka()
  for (const [k, e] of plan.ex) { const tr = arTrad(k); flock.lagg(k, byggKloss(k, buf, TAT[kv]), e.data, e.klot, avstand(k, kv), tr ? SKUGGA[kv] : 0, tr ? (i) => skog.visa(k, i) : undefined); await klocka() }
  const karnor = await byggKarnor(plan.raka, plan.kroppar, karna, kv, klocka); await klocka()
  const skugga = byggSkuggor(plan.skuggor, karna); await klocka()
  const gras = kv === 'lag' ? undefined : skapaGras(kv)
  grupp.add(karnor.nat.mesh, ...karnor.skuggor, skugga, flock.grupp, skog.o); if (gras) grupp.add(...gras.meshar)
  if (import.meta.env.DEV) console.warn(`gata/vaxter: ${tider.reduce((a, b) => a + b, 0)} ms, längsta steget ${Math.max(...tider)} ms (${tider.join(' ')}), ${skog.antal} träd i skogen`)

  // Samma omslag mellan sommar och vinter som i varld/vaxter, så att det fungerar också när bara den här delen visas
  const satt = (lage: Lage) => { uVinter.value = lage === 'jul' ? 1 : 0 }
  satt(ctx.lage)
  let forra = -1, stilla = 0
  return {
    grupp, sattLage: satt,
    uppdatera(_dt, _tid, kamera) {
      const sno = uSno.value; stilla = sno === forra ? stilla + 1 : 0
      if (forra < 0 || stilla === 30) uVinter.value = sno > 0.5 ? 1 : 0
      forra = sno
      kamera.getWorldPosition(uOga.value)
      if (flock.uppdatera(kamera, () => skog.borja())) skog.klart()
      karnor.nat.uppdatera(kamera)
      gras?.uppdatera(kamera)
    },
    kasta() { flock.kasta(); grupp.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as Material).dispose() } }) }
  }
}
