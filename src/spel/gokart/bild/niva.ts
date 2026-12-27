/**
 * Höjden på en bana där man kan köra både ovanpå och under. `bana.hojd(x, z)` är alltid den översta ytan, så det som hör till banan
 * frågar efter höjden vid sin plats längs den. På en bana i ett plan är svaret exakt `bana.hojd(x, z)`.
 */
import type { Bana, Narmast } from '../typer'

export { bit, langs } from '../vaning'

const N: Narmast = { s: 0, sida: 0, i: 0 }

/** Marken i (x, z) för det som hör till banan vid s: tunnelns golv nere i röret, annars den översta ytan. */
export const markVid = (bana: Bana, x: number, z: number, s: number) => (bana.dack.length ? bana.hojd(x, z, bana.profil(s)) : bana.hojd(x, z))
/** Samma sak för det som inte vet sin plats längs banan. */
export const markNara = (bana: Bana, x: number, z: number) => (bana.dack.length ? markVid(bana, x, z, bana.narmast(x, z, undefined, N).s) : bana.hojd(x, z))
/** Marken där en vägg eller stolpe står. Har den en undersida kan den stå nere i tunneln. */
export const fot = (bana: Bana, x: number, z: number, y0?: number) => (y0 === undefined ? bana.hojd(x, z) : bana.hojd(x, z, y0 + 0.4))

/** Meter till banans kant, negativt på banan och högst 12: till djuren och åskådarna, som håller sig borta därifrån. */
export function korridor(bana: Bana) {
  const RUTA = 8, rutor = new Map<number, number[]>(), nr = (i: number, j: number) => (i + 5000) * 10000 + j + 5000, LANGST = 12
  bana.punkter.forEach((p, k) => { const i = Math.floor(p.x / RUTA), j = Math.floor(p.z / RUTA); for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const n = nr(i + a, j + b), l = rutor.get(n); if (l) l.push(k); else rutor.set(n, [k]) } })
  return (x: number, z: number) => {
    let d = LANGST
    for (const k of rutor.get(nr(Math.floor(x / RUTA), Math.floor(z / RUTA))) ?? []) { const p = bana.punkter[k]; d = Math.min(d, Math.hypot(p.x - x, p.z - z) - Math.max(p.vanster, p.hoger)) }
    return d
  }
}
