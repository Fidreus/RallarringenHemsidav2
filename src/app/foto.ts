/** Fotoläget för verktyg/foto.mjs: ritar ett bestämt antal bilder, säger till och stannar. Samma parametrar som studion. */
import { Quaternion, Vector3 } from 'three/webgpu'
import kameror from '../../data/kameror.json'
import { sattMiljo } from '../varld/miljo'
import { tillVarld } from '../varld/plats'
import type { Varld } from '../varld/varld'
import { adress } from './adress'
import { satt } from './lager'

export type Foto = { klar: boolean; fel?: string; info?: unknown }

export async function fotografera(v: Varld) {
  const foto = (window as never as { __foto: Foto }).__foto, k = v.kamera, namn = adress.kam
  if (namn) {
    v.sattUpplevelse(null)
    const ref = (kameror as Record<string, unknown>)[namn] as { pos: number[]; kvat: number[]; fov: number } | undefined
    if (ref) {
      k.position.fromArray(ref.pos)
      k.quaternion.copy(new Quaternion().fromArray(ref.kvat))
      k.fov = ref.fov
    } else {
      const t = namn.split(',').map(Number), punkt = (x: number, y: number, z: number) => (adress.ram66 ? tillVarld(x, y, z) : new Vector3(x, y, z))
      k.position.copy(punkt(t[0], t[1], t[2]))
      k.lookAt(punkt(t[3], t[4], t[5]))
      k.fov = t[6] ?? 45
    }
    k.updateProjectionMatrix()
  }
  sattMiljo({ sno: adress.sno ?? undefined, natt: adress.natt ?? undefined })
  satt({ fas: 'klar' })
  if (adress.tid !== null) v.tid = adress.tid
  const t0 = performance.now()
  let forra = t0
  for (let n = 0; n < adress.bilder; n++) {
    await new Promise((r) => requestAnimationFrame(r))
    const nu = performance.now()
    v.steg(adress.tid !== null ? 1 / 60 : Math.min(0.1, (nu - forra) / 1000))
    forra = nu
  }
  foto.info = { ms: Math.round((performance.now() - t0) / adress.bilder), ...v.info }
  foto.klar = true
}
