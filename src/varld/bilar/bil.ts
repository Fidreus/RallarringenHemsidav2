import { Group, LoadingManager, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector3, type BufferGeometry, type Camera, type Material } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { SKUGGLAGER, uSno } from '../miljo'
import type { Sammanhang } from '../typer'
import { detaljMaterial, glasMaterial, lackMaterial, nyLampa, skuggMaterial, snoMaterial, type Lack, type Vindruta } from './material'

export type BilModell = 'model3' | 'modelY'

/** Mått i meter. fram och bak = överhäng från hjulaxeln till stötfångaren. */
export const BILMATT = {
  model3: { langd: 4.72, bredd: 1.85, hojd: 1.431, axelavstand: 2.875, fram: 0.868, bak: 0.977, spar: 0.785, hjulradie: 0.3365, lack: 'rod' as Lack },
  modelY: { langd: 4.79, bredd: 1.92, hojd: 1.624, axelavstand: 2.89, fram: 0.889, bak: 1.011, spar: 0.818, hjulradie: 0.356, lack: 'vit' as Lack }
}

export interface Bil {
  /** Origo mitt mellan axlarna i marknivå, nosen mot +Z, y upp. */
  grupp: Group
  matt: (typeof BILMATT)[BilModell]
  /** 0 = släckt, 1 = tänt. */
  sattLampor(styrka: number): void
  /** Avstånd från kameran till bilens mitt, omräknat till 50 graders bildvinkel: samma tal ger lika stor bil i bilden. */
  avstand(kamera: Camera): number
  /** Snötäcket syns när uSno är över noll, och den fina modellen när kameran är närmare än `grans` meter. Anropa varje bild. */
  uppdatera(avstand?: number, grans?: number): void
  kasta(): void
}

/** Den fina modellen har en egen kö: sidan visas utan att vänta på den. */
const laddare = { lag: new GLTFLoader(), hog: new GLTFLoader(new LoadingManager()) }
const TROGHET = 1.5 // meter: så mycket längre bort måste kameran innan den lätta modellen kommer tillbaka

export async function laddaBil(modell: BilModell, ctx: Sammanhang): Promise<Bil> {
  const matt = BILMATT[modell], grupp = new Group(), geo = new Set<BufferGeometry>(), uLampa = nyLampa(), mat: Record<string, Material> = {}
  let kastad = false
  grupp.name = modell

  /** Lack, detalj, glas och snö i varsitt nät, och en grov, sluten kropp som bara syns i skuggkartorna. */
  const hamta = async (niva: 'hog' | 'lag') => {
    const { scene } = await laddare[niva].loadAsync(`${import.meta.env.BASE_URL}tillgangar/modeller/bilar/${modell}_${niva}.glb`), nat: Record<string, Mesh> = {}
    scene.traverse((o) => {
      if (!(o instanceof Mesh)) return
      const namn = (o.material as Material).name
      ;(o.material as Material).dispose()
      nat[namn] = o
      geo.add(o.geometry)
      o.receiveShadow = namn !== 'glas'
      if (namn === 'glas') o.renderOrder = 3
      if (namn === 'skuggkropp') { o.castShadow = true; o.layers.set(SKUGGLAGER) }
    })
    if (kastad) geo.forEach((g) => g.dispose())
    mat.glas ??= glasMaterial(nat.glas.userData.vindruta as Vindruta)
    for (const namn in nat) nat[namn].material = mat[namn]
    const del = new Group().add(...scene.children.slice())
    grupp.add(del)
    return { del, sno: nat.sno }
  }

  Object.assign(mat, {
    lack: lackMaterial(matt.lack), skuggkropp: new MeshBasicNodeMaterial(), detalj: detaljMaterial(uLampa), sno: snoMaterial(),
    skugga: skuggMaterial(matt.langd, matt.bredd, [matt.axelavstand / 2, -matt.axelavstand / 2], matt.spar)
  })
  const latt = await hamta('lag')
  let fin: typeof latt | undefined, nara = false
  if (ctx.kvalitet === 'hog') hamta('hog').then((f) => { fin = f; f.del.visible = false }, (fel) => console.warn(`${modell}: den fina modellen saknas, den lätta används`, fel))

  const skugga = new Mesh(new PlaneGeometry(matt.bredd + 0.9, matt.langd + 0.9).rotateX(-Math.PI / 2), mat.skugga)
  skugga.position.set(0, 0.006, (matt.fram - matt.bak) / 2)
  skugga.renderOrder = 1
  geo.add(skugga.geometry)
  grupp.add(skugga)

  const har = new Vector3(), oga = new Vector3()
  const uppdatera = (avstand?: number, grans = 8) => {
    if (avstand !== undefined && fin) {
      if (nara ? avstand > grans + TROGHET : avstand < grans) nara = !nara
      fin.del.visible = nara
      latt.del.visible = !nara
    }
    latt.sno.visible = uSno.value > 0.02
    if (fin) fin.sno.visible = latt.sno.visible
  }
  uppdatera()
  return {
    grupp, matt, uppdatera,
    avstand: (kamera) => grupp.getWorldPosition(har).distanceTo(kamera.getWorldPosition(oga)) * 2.145 / kamera.projectionMatrix.elements[5],
    sattLampor(s) { uLampa.value = s },
    kasta() { kastad = true; geo.forEach((g) => g.dispose()); Object.values(mat).forEach((m) => m.dispose()) }
  }
}
