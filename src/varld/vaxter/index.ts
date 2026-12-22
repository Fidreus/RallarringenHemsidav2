// Gräs, klotbuske, häck, rabatter, träd och skogsrand.
import { Group } from 'three/webgpu'
import { uSno } from '../miljo'
import { placera66 } from '../plats'
import type { Del, Sammanhang } from '../typer'
import { skapaBuskar } from './buskar'
import { skapaGras } from './gras'
import { skapaTrad } from './trad'

export async function skapaVaxter(ctx: Sammanhang): Promise<Del> {
  const grupp = new Group(), hus = placera66(new Group())
  grupp.add(hus)
  const buskar = skapaBuskar(ctx.kvalitet)
  const gras = skapaGras(ctx.kvalitet)
  hus.add(buskar.grupp, ...gras.meshar)
  grupp.add(await skapaTrad(ctx.kvalitet))
  return {
    grupp,
    uppdatera(_dt, _tid, kamera) {
      for (const s of buskar.sno) s.visible = uSno.value > 0.02
      gras.uppdatera(kamera)
    },
    kasta() { grupp.traverse((o) => { const m = o as unknown as { geometry?: { dispose(): void }; material?: { dispose(): void } }; m.geometry?.dispose(); m.material?.dispose() }) }
  }
}
