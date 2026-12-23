/** Kameraturen: en långsam slinga över hela gatan, som går tills besökaren själv börjar titta runt. Punkter i världen, meter över gatan utanför nr 66. */
import { CatmullRomCurve3, Vector3 } from 'three/webgpu'
import { hojd } from '../../varld/gata/hojd'

type P3 = readonly [number, number, number]
/** Kameran och det den ser på. Den första är vyn "Hela gatan": från nordost, med gatan rakt in i bilden. */
export const HELA: { fran: P3; mot: P3 } = { fran: [104, 58, -168], mot: [-16, 0, -8] }
const SLINGA: readonly (readonly [P3, P3])[] = [
  [HELA.fran, HELA.mot],
  [[62, 44, -112], [-34, 0, 14]],
  [[28, 36, -50], [-58, 1, 36]],
  [[-2, 33, 14], [-68, 1, 70]],
  // Runt den södra änden, med blicken kvar på husen där
  [[2, 40, 90], [-78, 1, 96]],
  [[-44, 40, 150], [-74, 1, 96]],
  [[-104, 44, 164], [-66, 1, 86]],
  [[-140, 46, 108], [-52, 1, 50]],
  // Tillbaka på västra sidan
  [[-134, 43, 34], [-36, 1, 0]],
  [[-114, 44, -54], [-8, 1, -36]],
  [[-58, 49, -134], [20, 1, -56]],
  [[26, 55, -182], [24, 1, -62]]
]
const FART = 4.6, MJUKSTART = 4

const kurva = (i: 0 | 1) => new CatmullRomCurve3(SLINGA.map((p) => new Vector3(...p[i])), true, 'centripetal')
export class Tur {
  #kam = kurva(0)
  #mot = kurva(1)
  #langd = this.#kam.getLength()
  #u = 0
  #tid = 0

  borja() { this.#u = this.#tid = 0 }
  /** Flyttar fram kameran. Den sätter sig långsamt i rörelse. */
  stega(dt: number, fran: Vector3, mot: Vector3) {
    this.#tid += dt
    const t = Math.min(1, this.#tid / MJUKSTART)
    this.till(this.#u + (dt * FART * t * t * (3 - 2 * t)) / this.#langd, fran, mot)
  }
  /** Ställer kameran u varv in på slingan, 0 till 1. */
  till(u: number, fran: Vector3, mot: Vector3) {
    this.#u = u % 1
    const t = this.#kam.getUtoTmapping(this.#u, 0)
    this.#kam.getPoint(t, fran)
    this.#mot.getPoint(t, mot)
    fran.y += hojd(fran.x, fran.z)
    mot.y += hojd(mot.x, mot.z)
  }
}
