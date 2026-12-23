// Allt som växer på tomterna 64, 66 och 68: gräs, klotbuske, häck, rabatter och träd. Resten av gatan och skogen växer i gata/vaxter.
import { Group, Vector3, type Mesh, type Object3D } from 'three/webgpu'
import { lyft } from '../gata/lyft'
import { niva } from '../mark/hojd'
import { uSno } from '../miljo'
import { placera66, tillVarld } from '../plats'
import type { Del, Lage, Sammanhang } from '../typer'
import { skapaBuskar } from './buskar'
import { skapaGras } from './gras'
import { uOga, uVinter } from './kort'
import { skapaTrad } from './trad'

export async function skapaVaxter(ctx: Sammanhang): Promise<Del> {
  const grupp = new Group(), hus = placera66(new Group())
  grupp.add(hus)
  const buskar = await skapaBuskar(ctx.kvalitet)
  const gras = skapaGras(ctx.kvalitet)
  // Kort för kort. Gräset frågar själv efter marknivån när det växer fram.
  lyft(buskar.grupp, niva)
  hus.add(buskar.grupp, ...gras.meshar)
  try { grupp.add(await skapaTrad(ctx.kvalitet)) } catch (e) { console.error('Träden närmast huset kunde inte laddas', e) }
  const glesa: ((oga: Vector3) => void)[] = []
  grupp.traverse((o) => { if (o.userData.glesa) glesa.push(o.userData.glesa) })
  // Krukor, klotbusken och ormbunkarna är några få bildpunkter på hundra meters håll
  const sma: { o: Object3D; till: number }[] = [], har = tillVarld(4, 0, 0)
  buskar.grupp.traverse((o) => { const g = (o as Mesh).geometry; if (g && o !== buskar.blom && !buskar.sno.includes(o as never)) { if (!g.boundingSphere) g.computeBoundingSphere(); const r = g.boundingSphere!.radius; if (r < 4.5) sma.push({ o, till: r < 2.6 ? 110 : 190 }) } })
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
      kamera.getWorldPosition(uOga.value)
      const d = har.distanceTo(uOga.value)
      for (const s of sma) s.o.visible = d < s.till
      buskar.blom.visible = d < 110 && uVinter.value < 0.5
      for (const f of glesa) f(uOga.value)
      gras.uppdatera(kamera)
    },
    kasta() { grupp.traverse((o) => { const m = o as unknown as { geometry?: { dispose(): void }; material?: { dispose(): void } }; m.geometry?.dispose(); m.material?.dispose() }) }
  }
}
