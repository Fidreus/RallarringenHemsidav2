import { DefaultLoadingManager, NoColorSpace, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three/webgpu'

const laddare = new TextureLoader()
const cache = new Map<string, Texture>()
let aktiva = 0
const vantande: (() => void)[] = []
DefaultLoadingManager.onStart = () => { aktiva = 1 }
DefaultLoadingManager.onLoad = () => { aktiva = 0; vantande.splice(0).forEach((f) => f()) }
DefaultLoadingManager.onError = (url) => console.error(`Kunde inte ladda ${url}`)

/** Löses när alla påbörjade filer (texturer, modeller, himlar) är laddade. */
export const alltLaddat = () => (aktiva ? new Promise<void>((r) => vantande.push(r)) : Promise.resolve())

export function textur(fil: string, o: { farg?: boolean; meter?: number } = {}): Texture {
  const nyckel = `${fil}|${o.farg}|${o.meter}`
  let t = cache.get(nyckel)
  if (!t) {
    t = laddare.load(`${import.meta.env.BASE_URL}tillgangar/${fil}`)
    t.colorSpace = o.farg ? SRGBColorSpace : NoColorSpace
    t.wrapS = t.wrapT = RepeatWrapping
    t.anisotropy = 8
    if (o.meter) t.repeat.set(1 / o.meter, 1 / o.meter)
    cache.set(nyckel, t)
  }
  return t
}

/**
 * PBR-uppsättning från Poly Haven, som parametrar till MeshStandardNodeMaterial.
 * UV ska vara i METER. `meter` = hur stor yta texturen täcker i verkligheten.
 */
export function pbr(namn: string, meter: number) {
  const arm = textur(`texturer/${namn}/arm.jpg`, { meter })
  return {
    map: textur(`texturer/${namn}/diff.jpg`, { farg: true, meter }),
    normalMap: textur(`texturer/${namn}/nor.jpg`, { meter }),
    aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 1
  }
}
