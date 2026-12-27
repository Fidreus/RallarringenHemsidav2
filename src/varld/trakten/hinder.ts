/** Allt fast i trakten som man inte kan köra igenom, i världens meter. Ren räkning utan three: spelets banor läser det härifrån. */
import type { Hinder, Hinderslag } from '../gata/prylar/hinder'
import { tunnelvaggar, type Hojdvagg } from '../gata/tunnelhinder'
import { husvaggar } from './husdata'
import { PRYLDATA as P, type Sort } from './prylardata'

export type Pt = [number, number]
export interface Trakthinder {
  /** Husens väggar, slutna konturer. */
  hus: Pt[][]
  hackar: { linje: Pt[]; bredd: number }[]
  /** Stammar. */
  trad: { x: number; z: number; r: number }[]
  /** Lyktor, räcken, murar, skyltar och kurer. */
  prylar: Hinder[]
  /** Tunnlarnas väggar och räckena ovanpå: bara den som är på samma höjd stoppas. */
  vaggar: Hojdvagg[]
}

const cirkel = (slag: Hinderslag, x: number, z: number, r: number, h: number): Hinder => ({ form: 'cirkel', slag, x, z, r, h })
const rekt = (slag: Hinderslag, x: number, z: number, l: number, b: number, v: number, h: number): Hinder => ({ form: 'rekt', slag, x, z, l, b, v, h })
const linje = (slag: Hinderslag, L: Pt[], b: number, h: number) => L.slice(1).map((q, k) => { const p = L[k], dx = q[0] - p[0], dz = q[1] - p[1]; return rekt(slag, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.hypot(dx, dz) + b, b, Math.atan2(dz, dx), h) })
/** [längd längs vinkeln, bredd, höjd]. Kurerna har ryggen och taket, målen bara ramen. */
const MATT: Record<Sort, [number, number, number]> = { kur: [1.3, 2.4, 2.4], storkur: [1.7, 4, 2.6], cykelstall: [1.8, 2.2, 1], mal: [0.9, 3.4, 2.2], pingis: [1.6, 2.8, 0.8], sittplats: [1.6, 1.6, 0.75], bank: [0.6, 1.8, 0.6], brevlador: [0.4, 1.2, 1.2], elskap: [0.4, 0.9, 1.1], papperskorg: [0.5, 0.5, 1.1], bod: [2.4, 2.4, 2.4], stam: [0.6, 0.6, 6] }
const SLAG: Partial<Record<Sort, Hinderslag>> = { cykelstall: 'cykel', brevlador: 'brevlada', elskap: 'skap' }
/** Stammens radie vid marken. */
export const stam = (hojd: number) => 0.06 + hojd * 0.014

export const TRAKTHINDER: Trakthinder = {
  hus: husvaggar(),
  vaggar: tunnelvaggar(),
  hackar: P.hackar.map((h) => ({ linje: h.l, bredd: h.b })),
  trad: [...P.trad.map(([x, z, , h]) => ({ x, z, r: stam(h) })), ...P.skog.map(([x, z, h]) => ({ x, z, r: stam(h) })), ...P.buskar.map(([x, z, r]) => ({ x, z, r: r * 0.6 }))],
  prylar: [
    ...P.lyktor.map(([x, z, h]) => cirkel('lykta', x, z, 0.13, h)),
    ...P.racken.flatMap((r) => linje(r.s === 'mur' ? 'mur' : 'staket', r.l, r.s === 'mur' ? 0.3 : 0.16, r.h)),
    ...P.stolpar.map(([x, z, h]) => cirkel('staket', x, z, 0.09, h)),
    ...P.stenar.map(([x, z, r, h]) => cirkel('sten', x, z, r, h)),
    ...P.skyltar.flatMap(([x, z, s, nx, nz]) => (s === 'tavla' || s === 'vagvisare' ? [-1, 1].map((t) => cirkel('skylt', x - nz * t * 1.3, z + nx * t * 1.3, 0.1, 3)) : [cirkel('skylt', x, z, 0.1, 2.6)])),
    ...P.annat.map(([s, x, z, v]) => rekt(SLAG[s] ?? 'mobel', x, z, MATT[s][0], MATT[s][1], v, MATT[s][2]))
  ]
}
