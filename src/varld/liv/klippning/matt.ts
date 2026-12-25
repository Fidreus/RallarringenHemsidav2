/**
 * Gräsklippningen framför nr 12, bara på sommaren: ett litet barn som precis når upp till handtaget. Här står det som delarna har gemensamt, utan three:
 * regin (regi.ts) säger varje bild var klipparen är, barnet (barn.ts) håller händerna på styret, klipparen (klippare.ts) ritas där och gräset (gras.ts) blir kort under den.
 */
import type { P2 } from '../../gata/data'

/** Barnets längd i meter, med stövlar och keps. Styret är lika högt som pannan. */
export const LANGD = 1.08

/**
 * Gräsmattan i ramen för nr 12 (ur12 i ../vagar): X längs huset åt höger, Z ut mot gatan. Från gången till dörren, runt gruset vid trappan, längs huset, planket och häcken mot nr 10,
 * och tillbaka längs kantstenen, som bågar in mot huset. Ett par centimeter innanför gräsets kant som marken ritar den. livprov.mjs mäter att det stämmer.
 */
export const MATTA: readonly P2[] = [[0.85, 2.03], [1.4, 1.66], [2.1, 1.44], [2.13, 0.6], [4.8, 0.42], [9.8, 0.36], [9.95, 3.6], [9.7, 6.06], [8.7, 5.86], [7.2, 5.69], [5.9, 5.83], [5.15, 5.96], [4.1, 6.26], [0.85, 6.2]]
/** De två elskåpen står i mattan, vid kantstenen: mitten, halva längden längs X och halva djupet. */
export const SKAP: readonly (readonly [X: number, Z: number, b: number, d: number])[] = [[2.26, 5.7, 0.24, 0.24], [3.2, 5.7, 0.68, 0.24]]

/**
 * Klipparens mått i dess egen ram: origo på marken mitt under kniven, +z åt nosen, +x åt vänster. Ungefär som en liten batteriklippare.
 * styre = tvärröret som man håller i. hander = så långt från mitten händerna håller. bakhjul = z där den tippar.
 */
export const KLIPPARE = {
  styre: { y: 1, z: -0.98, bredd: 0.44 }, hander: 0.13, bakhjul: -0.31, framhjul: 0.35, spar: 0.18, nos: 0.47, bredd: 0.42,
  /** Halva bredden som blir klippt. */
  knivar: 0.19
} as const
/** Så långt bakom kniven barnet går, från origo till origo. */
export const BAKOM = 1.32

/** Klipparen just nu, i världen. Regin räknar den, alla andra läser den. */
export interface Klippning {
  /** På marken mitt under kniven, och dit nosen pekar (yaw som överallt annars: 0 = +z, växer åt +x). */
  x: number; y: number; z: number; yaw: number
  /** Hur den lutar med marken: framåt (nosen ner) och åt sidan (vänster sida upp), radianer. */
  nick: number; rull: number
  /** Så mycket nosen är lyft från marken när barnet hänger på styret för att vända, radianer. Den tippar kring bakhjulen. */
  tipp: number
  /** Meter per sekund, för hjulen. Negativt bakåt. */
  fart: number
  /** Motorn går, 0 till 1. Bara då klipps det. */
  gar: number
  /** Så hårt barnet håller i styret, 0 till 1. Mjukt på och av. */
  haller: number
  /** Finns den ute just nu? */
  syns: boolean
}
export const nyKlippning = (): Klippning => ({ x: 0, y: 0, z: 0, yaw: 0, nick: 0, rull: 0, tipp: 0, fart: 0, gar: 0, haller: 0, syns: false })

/** En punkt på klipparen, given i dess egen ram, till världen: först tippen kring bakhjulen, sedan markens lutning och riktningen. */
export function paKlipparen<T extends { x: number; y: number; z: number }>(k: Readonly<Klippning>, x: number, y: number, z: number, ut: T): T {
  const b = KLIPPARE.bakhjul, ct = Math.cos(k.tipp), st = Math.sin(k.tipp), z1 = b + (z - b) * ct - y * st, y1 = (z - b) * st + y * ct
  const cr = Math.cos(k.rull), sr = Math.sin(k.rull), x2 = x * cr - y1 * sr, y2 = x * sr + y1 * cr
  const cn = Math.cos(k.nick), sn = Math.sin(k.nick), y3 = y2 * cn - z1 * sn, z3 = y2 * sn + z1 * cn
  const c = Math.cos(k.yaw), s = Math.sin(k.yaw)
  ut.x = k.x + x2 * c + z3 * s; ut.y = k.y + y3; ut.z = k.z - x2 * s + z3 * c
  return ut
}
/** Där handen håller på styret, i världen. sida: 1 = vänster hand, -1 = höger. */
export const greppet = <T extends { x: number; y: number; z: number }>(k: Readonly<Klippning>, sida: 1 | -1, ut: T): T => paKlipparen(k, sida * KLIPPARE.hander, KLIPPARE.styre.y, KLIPPARE.styre.z, ut)
