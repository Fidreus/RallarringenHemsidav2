/**
 * 66:ans bilar i studion. visa=mini,xc60,passat,passatgte,model3,modelY visar i stället grannarnas körbara bilar (laddaGrannbil) bredvid varandra:
 * fart=8 styr=0.3 ljus=1 broms blink=1 rull=0.4 (rullad sträcka i meter) gira=35 avst=3 langt=1 (den enkla formen)
 */
import { Group } from 'three/webgpu'
import { mark } from '../liv/fordon'
import type { Sammanhang, StudioScen } from '../typer'
import { laddaGrannbil } from './grannbilar'
import { skapaBilar } from './index'
import type { BilModell } from './matt'

export default async (ctx: Sammanhang): Promise<StudioScen> => {
  const q = new URLSearchParams(location.search), tal = (n: string, f: number) => Number(q.get(n) ?? f), visa = q.get('visa')?.split(',') as BilModell[] | undefined
  if (!visa) return { del: await skapaBilar(ctx) }
  mark.platt = true
  const alla = await Promise.all(visa.map((m) => laddaGrannbil(m, ctx))), grupp = new Group(), k = { fart: tal('fart', 0), styr: tal('styr', 0), broms: q.has('broms'), blinkers: tal('blink', 0) as -1 | 0 | 1, ljus: tal('ljus', 0) }
  alla.forEach((f, i) => { f.grupp.position.x = (i - (alla.length - 1) / 2) * tal('avst', 3); f.grupp.rotation.y = (tal('gira', 0) * Math.PI) / 180; f.uppdatera(1, { ...k, fart: tal('rull', 0) }, 0); grupp.add(f.grupp) })
  return { del: { grupp, uppdatera(dt) { for (const f of alla) f.uppdatera(dt, k, q.has('langt') ? 60 : 5) }, kasta() { alla.forEach((f) => f.kasta()) } }, kamera: [5, 2, 7, 0, 0.7, 0, 45] }
}
