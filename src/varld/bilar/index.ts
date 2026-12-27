// Röd Model 3 Performance och vit Model Y på uppfarten. Modellerna byggs av verktyg/blender/bygg.py.
import { Group, Matrix4, Mesh, Vector3, type Camera, type Object3D } from 'three/webgpu'
import { niva } from '../mark/hojd'
import { placera66 } from '../plats'
import { BILAR } from '../tomt'
import type { Del, Sammanhang } from '../typer'
import { laddaBil, Lan, type Bil } from './bil'
import { fjarrgeometri } from './grannbilar'
import { fjarrMaterial } from './material'
import { HALL, Pahall } from '../fjarran'

export { BILMATT, laddaBil, type Bil, type BilModell } from './bil'

export async function skapaBilar(ctx: Sammanhang): Promise<Del> {
  const grupp = placera66(new Group()), namn = Object.keys(BILAR) as (keyof typeof BILAR)[], bilar: Bil[] = [], skuggor: Object3D[] = []
  const l = new Lan(), egna: Mesh[] = [], enkla = l.fil('fjarr').catch((e) => (console.warn('Bilarnas enkla form saknas', e), undefined))
  const svar = await Promise.allSettled(namn.map((m) => laddaBil(m, ctx))), fil = await enkla
  svar.forEach((s, i) => {
    if (s.status === 'rejected') return console.error(`Bilen ${namn[i]} kunde inte laddas`, s.reason)
    const b = s.value, plats = BILAR[namn[i]]
    // BILAR anger bilens mitt, modellen har origo mitt mellan axlarna
    b.grupp.position.set(plats.x, niva(plats.x, plats.z), plats.z - (b.matt.fram - b.matt.bak) / 2)
    grupp.add(b.grupp)
    if (fil) {
      // Samma fil som grannbilarnas enda nät: några tusen trianglar i stället för fyrtio
      const o = new Mesh(fjarrgeometri(fil[namn[i]], b.matt.lack, new Matrix4()), fjarrMaterial())
      o.receiveShadow = true; o.visible = false
      b.enkel = o; egna.push(o); b.grupp.add(o)
    }
    bilar.push(b)
    b.grupp.traverse((o) => { if (o.renderOrder === 1) skuggor.push(o) }) // den mjuka skuggan under bilen
  })
  // Den fina modellen är tung: den närmaste bilen får den på 9 meter, den andra först när man står intill
  let pahall: Pahall | undefined
  const mitt = new Vector3()
  const uppdatera = (_dt: number, _tid: number, kamera: Camera) => {
    if (!pahall) { grupp.updateWorldMatrix(true, true); bilar[0]?.grupp.getWorldPosition(mitt); pahall = new Pahall(mitt.x, mitt.z, HALL) }
    const slat = pahall.ny(kamera)
    const d = bilar.map((b) => b.avstand(kamera)), narmast = Math.min(...d)
    bilar.forEach((b, i) => b.uppdatera(d[i], d[i] === narmast ? 9 : 4.5, slat))
    for (const o of skuggor) o.visible = narmast < 90
  }
  return { grupp, sattLage: () => bilar.forEach((b) => b.uppdatera()), uppdatera, kasta() { bilar.forEach((b) => b.kasta()); l.lamna(); for (const o of egna) { o.geometry.dispose(); (o.material as { dispose(): void }).dispose() } } }
}
