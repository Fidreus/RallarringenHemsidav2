/**
 * Någon som kommer förbi vid starten. På dagen ska grannens robotgräsklippare över gatan just när det räknas ner: den stannar
 * mitt för kartarna, får bråttom, och klipper sedan i lugn och ro på gräset. I jul står en snögubbe där och vinkar.
 * Båda håller sig utanför banan så fort någon får köra, så reglerna behöver inte veta om dem. I fri körning är de inte med.
 */
import { Euler, Matrix4, Quaternion, Vector3, type BufferGeometry, type InstancedMesh } from 'three/webgpu'
import type { Bana, Lopp } from '../typer'
import { HALVHOJD, klippare, vinkarm, vinkgubbe, type Niva } from './sakmodeller'
import { markVid } from './niva'
import { snodjup } from './snodjup'

/** Klipparens väg: loppets klocka, sträcka längs banan, sida. Ut genom infarten där muren slutar, och in under bandet på andra sidan. */
const VAG: readonly [number, number, number][] = [[-8.5, 12.5, -8.5], [-5.4, 12.5, -3.2], [-2.7, 7.2, 2.1], [-1.5, 7.2, 2.1], [0.4, 9.6, 6.6], [4.5, 10.1, 11.5]]
/** Rundan på gräset, mellan träden: mitten och halva måtten längs banan och tvärs. */
const RUNDA = { s: 12.3, sida: 11.5, ds: 2.2, dsida: 3.5, takt: 0.26 }
const GUBBE = { s: 8.6, sida: 7.7 }

const _m = new Matrix4(), _k = new Matrix4(), _p = new Vector3(), _q = new Quaternion(), _e = new Euler(0, 0, 0, 'YXZ'), _s = new Vector3(1, 1, 1)
const vinkel = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export interface Gast {
  /** Var skuggfläcken ska ligga och hur stor den är. r = 0 när ingen är där. */
  readonly flack: { x: number; z: number; r: number }
  uppdatera(lopp: Lopp, dt: number): void
}

/** Platserna är valda på gatan. En annan bana kan ha ett hus eller en väg där, och då kommer ingen. */
const ledigt = (bana: Bana, platser: readonly (readonly [s: number, sida: number])[]) => !bana.korsar || platser.every(([s, sida]) => { const { x, z } = bana.punkt(s, sida), { vaggar, stolpar } = bana.nara(x, z, 1); return bana.underlag(x, z) === 'gras' && !vaggar.length && !stolpar.length })
const INGEN: Gast = { flack: { x: 0, z: 0, r: 0 }, uppdatera() {} }

export function skapaGast(bana: Bana, jul: boolean, n: Niva, lagg: (namn: string, g: BufferGeometry) => InstancedMesh): Gast {
  const flack = { x: 0, z: 0, r: 0 }, start = bana.punkt(-3), P = { x: 0, z: 0, rikt: 0 }
  const lage = (m: Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number) => m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s)
  const satt = (o: InstancedMesh, m: Matrix4) => { o.setMatrixAt(0, m); o.instanceMatrix.needsUpdate = true }
  let klocka = 0

  if (!ledigt(bana, jul ? [[GUBBE.s, GUBBE.sida]] : [...VAG.map((v) => [v[1], v[2]] as const), [RUNDA.s, RUNDA.sida]])) return INGEN
  if (jul) {
    const kropp = lagg('vinkgubbe', vinkgubbe(n)), arm = lagg('vinkarm', vinkarm(n)), { x, z } = bana.punkt(GUBBE.s, GUBBE.sida), y0 = markVid(bana, x, z, GUBBE.s), y = y0 + snodjup(x, z, y0), mot = Math.atan2(x - start.x, z - start.z)
    let iver = 0
    return {
      flack,
      uppdatera(lopp, dt) {
        const jag = lopp.karts[0], fri = lopp.val.lage === 'fri'
        kropp.visible = arm.visible = !fri
        flack.r = fri ? 0 : 0.78; flack.x = x; flack.z = z
        klocka += dt
        // Vinkar när man står på startplatsen eller kommer körande, och hoppar av glädje när man går i mål
        const nara = (GUBBE.s - jag.s + bana.langd) % bana.langd < 35, glad = jag.mal !== null && lopp.tid - jag.mal < 12
        iver += ((nara || glad ? 1 : 0) - iver) * (1 - Math.exp(-4 * dt))
        const hopp = glad ? Math.abs(Math.sin(klocka * 6.5)) * 0.16 * iver : 0, gung = Math.sin(klocka * 4.2) * 0.05 * iver
        satt(kropp, lage(_k, x, y + HALVHOJD.snogubbe + hopp, z, 0, mot, gung))
        // Axeln sitter fast i kroppen
        satt(arm, lage(_m, 0.27, 1.05 - HALVHOJD.snogubbe, 0, 0, 0.15, -0.25 + (1.05 + Math.sin(klocka * 8.4) * 0.42) * iver).premultiply(_k))
      }
    }
  }

  const robot = lagg('grannens klippare', klippare(n, false))
  let x = 0, z = 0, rikt = 0, ny = true
  return {
    flack,
    uppdatera(lopp, dt) {
      const t = lopp.tid, sist = VAG[VAG.length - 1], fri = lopp.val.lage === 'fri'
      robot.visible = !fri
      flack.r = fri ? 0 : 0.72
      klocka += dt
      let s = VAG[0][1], sida = VAG[0][2], star = false
      if (t >= sist[0]) { const a = (t - sist[0]) * RUNDA.takt; s = RUNDA.s - RUNDA.ds * Math.cos(a); sida = RUNDA.sida + RUNDA.dsida * Math.sin(a) }
      else for (let i = 1; i < VAG.length; i++) {
        const [t0, s0, b0] = VAG[i - 1], [t1, s1, b1] = VAG[i]
        if (t < t0 || t >= t1) continue
        const u = (t - t0) / (t1 - t0)
        s = s0 + (s1 - s0) * u; sida = b0 + (b1 - b0) * u; star = s0 === s1 && b0 === b1
      }
      bana.punkt(s, sida, P)
      const dx = P.x - x, dz = P.z - z, langt = Math.hypot(dx, dz)
      ny ||= langt > 4 // ett nytt lopp, eller inflygningen hoppades över
      const k = ny ? 1 : 1 - Math.exp(-6 * dt)
      // Tittar på kartarna när den stannat, annars dit den ska
      const mot = star && langt < 0.35 ? Math.atan2(P.x - start.x, P.z - start.z) : langt > 0.02 ? Math.atan2(-dx, -dz) : rikt
      rikt = ny ? P.rikt - Math.PI / 2 : rikt + vinkel(mot - rikt) * (1 - Math.exp(-7 * dt))
      x += dx * k; z += dz * k
      ny = false
      flack.x = x; flack.z = z
      const sx = Math.sin(rikt), cz = Math.cos(rikt), fram = markVid(bana, x - sx * 0.4, z - cz * 0.4, s), bak = markVid(bana, x + sx * 0.4, z + cz * 0.4, s), w = klocka * 31
      satt(robot, lage(_m, x, (fram + bak) / 2 + 0.006 * Math.sin(w * 1.3), z, (fram - bak) / 0.8 + 0.01 * Math.sin(w), rikt + (star ? 0.12 * Math.sin(klocka * 9) : 0), 0.012 * Math.sin(w * 0.8)))
    }
  }
}
