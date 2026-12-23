import { hojd } from '../gata/hojd'
import { HUS66 } from '../plats'
import { HUS68, UPPFART_KANT } from '../tomt'
import { brusCpu } from './brus'
import { mjuk, NARA, sdGras, sdPoly, type Pt } from './former'

/** Ytans eget liv ovanpå marknivån: 0 på gata och sten, några centimeter i gräset. Husramen. */
export function markhojd(x: number, z: number): number {
  const d = sdGras(x, z)
  if (d > 0.1) return 0
  return 0.014 * mjuk(0.1, 0, d) + (0.03 * (brusCpu(0, x, z, 14) - 0.3) + 0.012 * (brusCpu(2, x, z, 6) - 0.5)) * mjuk(0, -0.35, d) - 0.035 * mjuk(0.03, 0.14, d)
}

// --- Marknivån, uppmätt i drönarfilmen ---
const C = Math.cos(HUS66.rotY), S = Math.sin(HUS66.rotY), matt = (x: number, z: number) => hojd(HUS66.x + x * C + z * S, HUS66.z - x * S + z * C)
/** Golvet i nr 68, samma tal som `niva` i data/gata.json. */
export const NIVA68 = 0.8
/** Stora julgranen, husramen. */
export const GRANPLATS = [9, 19] as const
/** Allt till höger om timmerkanten och plankorna hör till 66 och ligger plant. */
const TOMT66: Pt[] = [[-5.16, -60], [-5.16, -0.7], ...UPPFART_KANT, [-7.6, 60], [90, 60], [90, -60]]
/** Mätnätet har två meter mellan punkterna och rundar av steget mellan 66 och 68. Här blir det ett steg: plan uppfart, slänt bakom timret och plan mark under nr 68. */
function rattad(x: number, z: number) {
  // Den stora julgranen står på en plan fläck i samma höjd som uppfarten, drygt en decimeter över gräset runt om
  const h = matt(x, z) * mjuk(1.2, 2.9, Math.hypot(x - GRANPLATS[0], z - GRANPLATS[1]))
  if (x > 1.4) return h
  // Mot gatan och baktill möter den nya marken, där gäller mätningen som den är
  const rand = Math.max(mjuk(5, 7.8, z), mjuk(-11.2, -13.8, z)), d = sdPoly(x, z, TOMT66), in68 = mjuk(0.3, 1.3, d), y = h * Math.max(in68, rand, mjuk(-2, 1.4, x))
  if (in68 <= 0 || rand >= 1) return y
  return y + Math.max(0, NIVA68 - 0.03 - y) * mjuk(2.6, 0.1, Math.min(sdPoly(x, z, HUS68.kontur), sdPoly(x, z, HUS68.carport))) * in68 * (1 - rand)
}
const RUTA = 0.25, NX = Math.round((NARA.x1 - NARA.x0) / RUTA), NZ = Math.round((NARA.z1 - NARA.z0) / RUTA)
let nat: Float32Array | undefined
/** Marknivån i husramen. Allt som står på marken runt 64, 66 och 68 lyfts hit (se gata/lyft.ts). Längs kanten av det detaljerade området är den exakt gata/hojd.ts. */
export function niva(x: number, z: number): number {
  const u = (x - NARA.x0) / RUTA, v = (z - NARA.z0) / RUTA
  if (u < 0 || v < 0 || u > NX || v > NZ) return matt(x, z)
  if (!nat) { nat = new Float32Array((NX + 1) * (NZ + 1)); for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) nat[j * (NX + 1) + i] = rattad(NARA.x0 + i * RUTA, NARA.z0 + j * RUTA) }
  const i = Math.min(NX - 1, Math.floor(u)), j = Math.min(NZ - 1, Math.floor(v)), a = u - i, b = v - j, k = j * (NX + 1) + i
  return (nat[k] * (1 - a) + nat[k + 1] * a) * (1 - b) + (nat[k + NX + 1] * (1 - a) + nat[k + NX + 2] * a) * b
}
/** Marknivån i världens koordinater, över hela gatan. */
export function nivaVarld(x: number, z: number) { const a = x - HUS66.x, b = z - HUS66.z; return niva(a * C - b * S, a * S + b * C) }
