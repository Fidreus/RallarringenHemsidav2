// Enkel startversion. Byts ut av ljusmodulen, men signaturerna ska vara kvar.
import { AgXToneMapping, DirectionalLight, EquirectangularReflectionMapping, Group, PCFShadowMap, type Camera, type Scene, type Texture, type WebGPURenderer } from 'three/webgpu'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { sattMiljo } from '../miljo'
import { solriktning, tillVarld } from '../plats'
import type { Bildkedja, Del, Lage, Sammanhang } from '../typer'

export function skapaLjus(ctx: Sammanhang, scen: Scene, r: WebGPURenderer): Del {
  r.shadowMap.enabled = true
  r.shadowMap.type = PCFShadowMap
  r.toneMapping = AgXToneMapping
  const grupp = new Group(), sol = new DirectionalLight(0xfff1dc, 4)
  const mitt = tillVarld(4, 0, 3)
  sol.castShadow = true
  sol.shadow.mapSize.set(2048, 2048)
  Object.assign(sol.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 120 })
  sol.shadow.bias = -0.0004
  sol.shadow.normalBias = 0.03
  sol.target.position.copy(mitt)
  grupp.add(sol, sol.target)
  const l = new HDRLoader(), himmel: Partial<Record<Lage, Texture>> = {}
  const satt = (lage: Lage) => {
    const id = lage === 'dag' ? 'kloofendal_48d_partly_cloudy_puresky' : 'qwantani_dusk_2_puresky'
    himmel[lage] ??= l.load(`${import.meta.env.BASE_URL}tillgangar/himlar/${id}.hdr`, (t) => { t.mapping = EquirectangularReflectionMapping })
    scen.background = scen.environment = himmel[lage]!
    scen.environmentIntensity = scen.backgroundIntensity = lage === 'dag' ? 0.8 : 0.5
    sol.position.copy(mitt).addScaledVector(lage === 'dag' ? solriktning(115, 40) : solriktning(222, 8), 60)
    sol.intensity = lage === 'dag' ? 4 : 0.15
    sattMiljo(lage === 'dag' ? { sno: 0, natt: 0 } : { sno: 1, natt: 1 })
  }
  satt(ctx.lage)
  return { grupp, sattLage: satt, kasta() { sol.dispose(); Object.values(himmel).forEach((t) => t?.dispose()) } }
}

export function skapaBild(r: WebGPURenderer, scen: Scene, kamera: Camera, _ctx: Sammanhang): Bildkedja {
  return { rendera: () => r.render(scen, kamera), sattLage() {}, kasta() {} }
}
