import { DoubleSide, Group, Mesh, PlaneGeometry, type BufferGeometry, type Material, type Object3D } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { uSno } from '../miljo'
import type { Sammanhang } from '../typer'
import { detaljMaterial, glasMaterial, lackMaterial, nyLampa, skuggMaterial, snoMaterial, type Lack } from './material'

export type BilModell = 'model3' | 'modelY'
export type HjulNamn = 'hjul_fv' | 'hjul_fh' | 'hjul_bv' | 'hjul_bh'

/** Mått i meter. fram och bak = överhäng från hjulaxeln till stötfångaren. */
export const BILMATT = {
  model3: { langd: 4.72, bredd: 1.85, hojd: 1.431, axelavstand: 2.875, fram: 0.868, bak: 0.977, spar: 0.785, hjulradie: 0.3365, lack: 'rod' as Lack },
  modelY: { langd: 4.79, bredd: 1.92, hojd: 1.624, axelavstand: 2.89, fram: 0.889, bak: 1.011, spar: 0.818, hjulradie: 0.356, lack: 'vit' as Lack }
}

export interface Bil {
  /** Origo mitt mellan axlarna i marknivå, nosen mot +Z, y upp. */
  grupp: Group
  /** Egna noder med origo i navet. Rulla med rotation.x, styr framhjulen med rotation.y (ordning YXZ är redan satt). */
  hjul: Record<HjulNamn, Object3D>
  matt: (typeof BILMATT)[BilModell]
  /** 0 = släckt, 1 = tänt. */
  sattLampor(styrka: number): void
  /** Snötäcket syns när uSno är över noll. Anropa varje bild om läget kan ändras. */
  uppdatera(): void
  kasta(): void
}

const laddare = new GLTFLoader()

export async function laddaBil(modell: BilModell, ctx: Sammanhang): Promise<Bil> {
  const fil = `${import.meta.env.BASE_URL}tillgangar/modeller/bilar/${modell}_${ctx.kvalitet === 'lag' ? 'lag' : 'hog'}.glb`
  const { scene } = await laddare.loadAsync(fil), matt = BILMATT[modell], grupp = new Group(), geo = new Set<BufferGeometry>()
  const uLampa = nyLampa(), mat: Record<string, Material> = {
    lack: lackMaterial(matt.lack), detalj: detaljMaterial(uLampa), glas: glasMaterial(), sno: snoMaterial(),
    skugga: skuggMaterial(matt.langd, matt.bredd, [matt.axelavstand / 2, -matt.axelavstand / 2], matt.spar)
  }
  for (const m of [mat.lack, mat.glas, mat.detalj]) m.shadowSide = DoubleSide // tunna skal: solen ska stoppas av yttersidan, annars lyser den in i kupén
  const snonat: Object3D[] = []
  grupp.name = modell
  scene.traverse((o) => {
    if (!(o instanceof Mesh)) return
    const namn = (o.material as Material).name
    ;(o.material as Material).dispose()
    o.material = mat[namn]
    geo.add(o.geometry)
    o.castShadow = true
    o.receiveShadow = namn !== 'glas'
    if (namn === 'glas') o.renderOrder = 3
    if (namn === 'sno') snonat.push(o)
  })
  grupp.add(...scene.children.slice())
  const skugga = new Mesh(new PlaneGeometry(matt.bredd + 0.9, matt.langd + 0.9).rotateX(-Math.PI / 2), mat.skugga)
  skugga.position.set(0, 0.006, (matt.fram - matt.bak) / 2)
  skugga.renderOrder = 1
  geo.add(skugga.geometry)
  grupp.add(skugga)
  const hjul = Object.fromEntries((['hjul_fv', 'hjul_fh', 'hjul_bv', 'hjul_bh'] as const).map((k) => {
    const o = grupp.getObjectByName(k)
    if (!o) throw new Error(`${fil} saknar ${k}`)
    o.rotation.order = 'YXZ'
    return [k, o]
  })) as Bil['hjul']
  const uppdatera = () => {
    const s = uSno.value
    for (const o of snonat) o.visible = s > 0.02
  }
  uppdatera()
  return {
    grupp, hjul, matt, uppdatera,
    sattLampor(s) { uLampa.value = s },
    kasta() { geo.forEach((g) => g.dispose()); Object.values(mat).forEach((m) => m.dispose()) }
  }
}
