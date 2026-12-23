/**
 * Livet på gatan i studion, på bar mark: studio.html?modul=liv,gata/mark&lage=jul&kam=x,y,z,målX,målY,målZ,fov i världens mått.
 * t=sekunder att spola fram innan bilden tas. Är `folj` satt (sigge, vegas, traktor ...) räknas kam från den: åt vänster, upp, framåt.
 */
import { Vector3 } from 'three/webgpu'
import type { Sammanhang, StudioScen } from '../typer'
import { skapaLiv } from './index'

export default async (ctx: Sammanhang): Promise<StudioScen> => {
  const q = new URLSearchParams(location.search), liv = await skapaLiv(ctx), t = (q.get('t') ?? '5').split(',').map(Number), folj = q.get('folj')?.split(','), start = new Vector3(), upp = new Vector3(0, 1, 0)
  let nr = -1, ny = true, tid = 0, klar = 0
  return {
    del: {
      ...liv,
      sattLage(l) { nr++; ny = true; liv.sattLage!(l) },
      uppdatera(dt, _t, kam) {
        if (ny) {
          ny = false; start.copy(kam.position)
          klar = t[Math.max(0, nr) % t.length]
        }
        for (; tid < klar; tid += 0.1) liv.uppdatera!(0.1, tid, kam)
        liv.uppdatera!(dt, (tid += dt), kam)
        const f = folj && liv.foljbara.find((o) => o.id === folj[Math.max(0, nr) % folj.length])
        if (f) { kam.position.copy(start).applyAxisAngle(upp, f.plats.yaw).add(f.plats as unknown as Vector3); kam.lookAt(f.plats.x, f.plats.y, f.plats.z); kam.updateMatrixWorld() }
      }
    }, golv: false, kamera: [-46, 6, 40, -24, 0, 17, 45]
  }
}
