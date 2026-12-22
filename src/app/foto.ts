/** Fotoläget för verktyg/foto.mjs: ritar ett bestämt antal bilder, säger till och stannar. Samma parametrar som studion. */
import { Quaternion, Vector3 } from 'three/webgpu'
import kameror from '../../data/kameror.json'
import { sattMiljo } from '../varld/miljo'
import { tillVarld } from '../varld/plats'
import type { Varld } from '../varld/varld'
import type { Lage } from '../varld/typer'
import { adress } from './adress'
import { satt } from './lager'
import { VYER } from './titta/vyer'

export type Foto = {
  klar: boolean
  fel?: string
  info?: unknown
  /** För verktyg/serie.mjs: tar en bild till utan att ladda om. */
  ta?: (o: { kam?: string; lage?: Lage; bilder?: number; sno?: number; natt?: number }) => Promise<unknown>
}

const bildruta = () => new Promise((r) => requestAnimationFrame(r))

/** Namn i data/kameror.json, en av sidans vyer, eller "x,y,z,x,y,z,bildvinkel" (i husramen med ram=66). */
function stall(v: Varld, namn: string) {
  const k = v.kamera
  v.sattUpplevelse(null)
  const ref = (kameror as Record<string, unknown>)[namn] as { pos: number[]; kvat: number[]; fov: number } | undefined
  const vy = VYER.find((y) => y.id === namn), l = vy && (k.aspect < 0.8 ? vy.hog : vy)
  if (ref) {
    k.position.fromArray(ref.pos)
    k.quaternion.copy(new Quaternion().fromArray(ref.kvat))
    k.fov = ref.fov
  } else if (l) {
    k.position.copy(tillVarld(...l.fran))
    k.lookAt(tillVarld(...l.mot))
    k.fov = l.fov
  } else {
    const t = namn.split(',').map(Number), punkt = (x: number, y: number, z: number) => (adress.ram66 ? tillVarld(x, y, z) : new Vector3(x, y, z))
    k.position.copy(punkt(t[0], t[1], t[2]))
    k.lookAt(punkt(t[3], t[4], t[5]))
    k.fov = t[6] ?? 45
  }
  k.updateProjectionMatrix()
}

async function rita(v: Varld, bilder: number) {
  const t0 = performance.now()
  let forra = t0
  for (let n = 0; n < bilder; n++) {
    await bildruta()
    const nu = performance.now()
    v.steg(adress.tid !== null ? 1 / 60 : Math.min(0.1, (nu - forra) / 1000))
    forra = nu
  }
  return { ms: Math.round((performance.now() - t0) / bilder), ...v.info }
}

export async function fotografera(v: Varld) {
  const foto = (window as never as { __foto: Foto }).__foto
  if (adress.kam) stall(v, adress.kam)
  sattMiljo({ sno: adress.sno ?? undefined, natt: adress.natt ?? undefined })
  satt({ fas: 'klar' })
  if (adress.tid !== null) v.tid = adress.tid
  foto.info = await rita(v, adress.bilder)
  foto.ta = async (o) => {
    if (o.lage && o.lage !== v.lage) {
      await v.sattLage(o.lage)
      v.steg(4) // förbi den mjuka övergången
      satt({ lage: o.lage })
    }
    if (o.kam) stall(v, o.kam)
    sattMiljo({ sno: o.sno, natt: o.natt })
    if (adress.tid !== null) v.tid = adress.tid
    return rita(v, o.bilder ?? adress.bilder)
  }
  foto.klar = true
}
