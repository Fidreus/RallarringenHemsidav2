/**
 * Lövblåsen som han på 7 går med när det inte är snö. Här räknas var munstycket är och åt vilket håll det blåser, utan three:
 * figuren (manniska/rorelse.ts) lägger röret där, regin (regi.ts) säger det i världen och löven (lov/) flyger därifrån. Då stämmer alla tre.
 */
/** Handen som håller röret, i kroppens ram (x åt vänster, z framåt), och hur långt det är från den till munstycket. */
export const ROR = { hand: [-0.27, 0.98, 0.16], langd: 1.12 } as const
/** Luften ur munstycket: så långt når den, meter, och så bred är den, radianer åt varje håll. */
export const STRALE = { langd: 4.2, vinkel: 0.34 } as const

export interface Munstycke { /** Platsen */ x: number; y: number; z: number; /** Riktningen, längd 1 */ dx: number; dy: number; dz: number }
/** Som regin ger det: i världen, och hur hårt det blåser, 0 till 1. */
export interface Blas extends Munstycke { styrka: number }

/**
 * Munstycket i kroppens ram. svep = radianer åt vänster. lx, lz = hur mycket marken faller per meter åt vänster och framåt, från fötterna räknat: på plan mark 0.
 * Strax över marken, och högre där den faller undan, så att röret räcker.
 */
export function munstycke(svep: number, lx: number, lz: number, ut: Munstycke): Munstycke {
  const [hx, hy, hz] = ROR.hand, s = Math.sin(svep), c = Math.cos(svep), g = lx * s + lz * c, over = 0.2 + 0.32 * Math.min(1, Math.max(0, g) / 0.7)
  // Marken r meter bort längs röret ligger på b - g * r. Röret är lika långt hela tiden
  const h = hy - over + lx * hx + lz * hz, a = 1 + g * g, r = (-h * g + Math.sqrt(Math.max(0.0004, h * h * g * g - a * (h * h - ROR.langd * ROR.langd)))) / a, l = 1 / Math.sqrt(1 + (g + 0.1) * (g + 0.1))
  ut.x = hx + s * r; ut.z = hz + c * r; ut.y = over - lx * ut.x - lz * ut.z
  ut.dx = s * l; ut.dy = -(g + 0.1) * l; ut.dz = c * l
  return ut
}
