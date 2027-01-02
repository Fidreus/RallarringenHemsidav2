/**
 * Det runt spelet medan det är öppet: triangeln lånas av livet på gatan. Sigge, hjullastaren och bilarna försvinner som i ett gokartlopp (spelet har en egen
 * Sigge och en egen hjullastare), djur och nissar håller sig utanför gränsen, och på nyår tar grannarna in sin fest från gräset.
 */
import type { Korridor } from '../../varld/liv/vagar'
import type { Liv } from '../../varld/liv/typer'
import { skapaFalt } from './falt'
import type { P2 } from './typer'

/** Meter till slagfältets gräns: negativt innanför, och högst 12 som för en gokartbana. */
export function kring(grans: readonly P2[]): Korridor {
  return (x, z) => {
    let inne = false, d = 12
    for (let a = 0, b = grans.length - 1; a < grans.length; b = a++) {
      const [ax, az] = grans[b], [bx, bz] = grans[a], ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)))
      d = Math.min(d, Math.hypot(x - ax - ex * u, z - az - ez * u))
      if (az > z !== bz > z && x < ax + (ex * (z - az)) / ez) inne = !inne
    }
    return inne ? -d : d
  }
}

let gransen: Korridor | null = null
/** Gränsen är densamma alla årstider. Alltid samma funktion, så att livet inte börjar om när man säger till igen. */
export const korridor: Korridor = (x, z) => (gransen ??= kring(skapaFalt('jul').grans))(x, z)

/** Säger till livet på gatan att triangeln är spelets (`pa`) eller fri igen. Går bra att anropa när som helst, också när livet inte är byggt än. */
export const lanaTriangeln = (liv: Liv | null, pa: boolean) => liv?.lopp(pa, pa ? korridor : null, { triangeln: pa })
