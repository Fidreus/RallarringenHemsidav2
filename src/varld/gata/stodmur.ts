/**
 * Stödmuren av staplade betongstenar runt hörnet vid nr 5 och längs häckarna i norr, avläst i foto (data/matning/fasader-norr.json, slag "stapelsten"). Jorden innanför
 * ligger i jämnhöjd med krönet och sluttar sedan ner mot tomten. Läggs ovanpå de uppmätta höjderna i hojd.ts, vars nät på två meter är för glest för en kant.
 * Ren räkning utan three, som hojd.ts. Världskoordinater i meter.
 */
import data from '../../../data/gata.json'

const mjuk = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
type Bit = { x: number; z: number; ux: number; uz: number; l: number; h: number; halv: number }
/** Från väster till öster, med tomten till höger. Linjen är murens mitt. */
const BITAR: Bit[] = (data.tomter.flatMap((t) => t.murar ?? []) as { linje: number[][]; hojd: number; bredd?: number; slag: string }[]).filter((m) => m.slag === 'stapelsten').flatMap((m) => m.linje.slice(1).map(([x1, z1], i) => {
  const [x, z] = m.linje[i], l = Math.hypot(x1 - x, z1 - z)
  return { x, z, ux: (x1 - x) / l, uz: (z1 - z) / l, l, h: m.hojd, halv: m.bredd! / 2 }
}))
/** Så långt bakom framsidan börjar jorden slutta, och så långt bak är den nere. Förbi murens ändar tar den slut på så många meter: i väster, där plattorna ligger, sakta. */
const PLAN = 1.3, NERE = 4.8, FORBI = [2.6, 1]
const X = BITAR.flatMap((b) => [b.x, b.x + b.ux * b.l]), Z = BITAR.flatMap((b) => [b.z, b.z + b.uz * b.l])
const RUTA = { x0: Math.min(...X) - 1, x1: Math.max(...X) + FORBI[1], z0: Math.min(...Z) - 1, z1: Math.max(...Z) + NERE }

/** Meter innanför murens framsida (negativt utanför), hur långt förbi murens ände (1 = där jorden är slut) och höjden där. */
function lage(x: number, z: number): [number, number, number] {
  let bast = 1e9, ut: [number, number, number] = [-99, 99, 0]
  BITAR.forEach((b, i) => {
    const wx = x - b.x, wz = z - b.z, t = wx * b.ux + wz * b.uz, v = wz * b.ux - wx * b.uz, forbi = Math.max(-t, t - b.l, 0), d = Math.hypot(forbi, v)
    if (d >= bast - 1e-9) return
    bast = d
    const ande = forbi && (i === 0 && t < 0 || i === BITAR.length - 1 && t > b.l)
    ut = [(ande ? v : d * Math.sign(v)) + b.halv, ande ? forbi / FORBI[i ? 1 : 0] : 0, b.h]
  })
  return ut
}
const inom = (x: number, z: number) => x > RUTA.x0 && x < RUTA.x1 && z > RUTA.z0 && z < RUTA.z1
/** Hur mycket jorden bakom muren höjer marken. `fran` = så långt bakom framsidan den börjar. */
export function bakomMuren(x: number, z: number, fran: number): number {
  if (!inom(x, z)) return 0
  const [v, forbi, h] = lage(x, z)
  return h * mjuk(fran, fran + 0.2, v) * mjuk(NERE, PLAN, v) * mjuk(1, 0, forbi)
}
/** Marknätets ruta i en punkt: minsta storleken där marken stiger inne i muren. */
export const murruta = (x: number, z: number) => { if (!inom(x, z)) return 99; const [v, forbi] = lage(x, z); return v > -0.8 && v < 1.5 && forbi < 1 ? 0.25 : 99 }
