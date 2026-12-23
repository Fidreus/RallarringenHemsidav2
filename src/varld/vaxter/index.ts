// Gräs, klotbuske, häck, rabatter, träd och skogsrand.
import { Group, type Vector3 } from 'three/webgpu'
import { uSno } from '../miljo'
import { placera66 } from '../plats'
import type { Del, Lage, Sammanhang } from '../typer'
import { skapaBuskar } from './buskar'
import { skapaGras } from './gras'
import { uOga, uVinter } from './kort'
import { skapaSkog, skapaTrad } from './trad'

export async function skapaVaxter(ctx: Sammanhang): Promise<Del> {
  const grupp = new Group(), hus = placera66(new Group())
  grupp.add(hus)
  const buskar = skapaBuskar(ctx.kvalitet)
  const gras = skapaGras(ctx.kvalitet)
  hus.add(buskar.grupp, ...gras.meshar)
  grupp.add(skapaSkog(ctx.kvalitet))
  try { grupp.add(await skapaTrad(ctx.kvalitet)) } catch (e) { console.error('Träden närmast huset kunde inte laddas', e) }
  const glesa: ((oga: Vector3) => void)[] = []
  grupp.traverse((o) => { if (o.userData.glesa) glesa.push(o.userData.glesa) })
  const satt = (lage: Lage) => { uVinter.value = lage === 'jul' ? 1 : 0 }
  satt(ctx.lage)
  let forra = -1, stilla = 0
  return {
    grupp, sattLage: satt,
    uppdatera(_dt, _tid, kamera) {
      // Studion och fotoverktyget kan ställa snön för sig
      const sno = uSno.value; stilla = sno === forra ? stilla + 1 : 0
      if (forra < 0 || stilla === 30) uVinter.value = sno > 0.5 ? 1 : 0
      forra = sno
      for (const s of buskar.sno) s.visible = sno > 0.02
      buskar.blom.visible = uVinter.value < 0.5
      kamera.getWorldPosition(uOga.value)
      for (const f of glesa) f(uOga.value)
      gras.uppdatera(kamera)
    },
    kasta() { grupp.traverse((o) => { const m = o as unknown as { geometry?: { dispose(): void }; material?: { dispose(): void } }; m.geometry?.dispose(); m.material?.dispose() }) }
  }
}
