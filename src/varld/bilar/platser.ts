/** Grannarnas bilar: vems, vilken och var den står. Ren räkning utan three, för spelets hinderlista och kameran. Nr 66:s egna står i tomt.ts. */
import { HUSA, iVarlden } from '../gata/data'
import type { Kvalitet } from '../typer'
import { BILMATT, type BilModell, type Lack } from './matt'

export interface Grannbil {
  nr: number
  modell: BilModell
  lack: Lack
  /** Bilens mitt i världen. */
  x: number
  z: number
  /** Dit nosen pekar: 0 = mot +z, växer åt +x. */
  yaw: number
}

/** Mitten i husets egen ram (X längs fasaden, Z ut mot gatan) och hur många grader snett den står. in = nosen mot huset. */
function framfor(nr: number, X: number, Z: number, nos: 'in' | 'ut', snett: number) {
  const { plats } = HUSA.find((h) => h.nr === nr)!, [x, z] = iVarlden(plats, X, Z), s = nos === 'ut' ? 1 : -1
  return { nr, x, z, yaw: Math.atan2(plats.ez[0] * s, plats.ez[1] * s) + (snett * Math.PI) / 180 }
}

export const GRANNBILAR: Grannbil[] = [
  { ...framfor(8, -2.1, 3.1, 'ut', 1), modell: 'modelY', lack: 'vit' },
  // Halvvägs in under carporten, mellan stolparna
  { nr: 12, x: -25.72, z: 37.76, yaw: Math.atan2(0.863, 0.505), modell: 'xc60', lack: 'silver' },
  { ...framfor(14, -2.75, 3.3, 'in', 2), modell: 'passat', lack: 'vit' },
  { ...framfor(22, -2.6, 3.8, 'ut', -1), modell: 'passatgte', lack: 'stalgra' },
  { ...framfor(38, -1.4, 3.9, 'ut', 1.5), modell: 'model3', lack: 'gra' },
  { ...framfor(38, -3.7, 2.6, 'in', -2.5), modell: 'mini', lack: 'gradd' }
]
const vid = (nr: number, modell: BilModell) => GRANNBILAR.find((b) => b.nr === nr && b.modell === modell)!

/** De som ibland är ute och kör på gatan bland de andra bilarna (varld/liv). Enkla telefoner klarar sig utan. */
export const KORANDE: Record<Kvalitet, Grannbil[]> = { lag: [], mellan: [vid(22, 'passatgte')], hog: [vid(22, 'passatgte'), vid(38, 'mini')] }
/** De vars plats på uppfarten är tom just nu. */
export const tomma = new Set<Grannbil>()

/** Bilarna som cirklar på rad, för det man inte kan gå eller köra igenom: [x, z, radie, vems]. */
export const BILCIRKLAR: [number, number, number, Grannbil][] = GRANNBILAR.flatMap((b) => {
  const { modell, x, z, yaw } = b, { langd, bredd } = BILMATT[modell], r = bredd / 2 - 0.02, d = langd / 2 - r
  return [-1, -1 / 3, 1 / 3, 1].map((k): [number, number, number, Grannbil] => [x + Math.sin(yaw) * d * k, z + Math.cos(yaw) * d * k, r, b])
})
