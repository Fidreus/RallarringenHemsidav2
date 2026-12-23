/** Fordonen på gatan: V70:n och lådcykeln på 62, hjullastaren som plogar gatan, och bilar på besök. */
import type { Sammanhang } from '../../typer'
import type { Fordon } from '../typer'
import { BESOK, V70 } from './bilar'
import { v3 } from './form'
import { gloria, maskin, rok } from './fordon'
import { byggBil, Skal, type Karossmatt } from './kaross'
import { skapaLadcykel } from './ladcykel'
import { skapaLastare } from './lastare'

export { skapaLadcykel, skapaLastare }
export { mark } from './fordon'
export type { Ladcykel, Last } from './ladcykel'

function bil(ctx: Sammanhang, k: Karossmatt): Fordon {
  const S = new Skal(k), [f, b] = k.axlar, L = k.langd / 2, W = k.bredd / 2, yl = (k.fram[k.stral.rad[0]][0] + k.fram[k.stral.rad[1]][0]) / 2, xl = (k.stral.x + W) / 2 - 0.02, lykta = S.front(xl, yl, 0.02)[0]
  return maskin(ctx, {
    matt: { langd: k.langd, bredd: k.bredd, hjulbas: f - b, hojd: k.hojd, fram: f }, bak: -L, framme: L, spar: k.hjul.spar, stral: xl, nar: 17, mjukhet: [0.0045, 0.0075],
    bygg(par, niva) {
      byggBil(par, k, niva)
      const { glas } = par
      if (niva) rok(glas, v3(W - 0.42, k.sida[0][0] + 0.06, -L - 0.03), v3(0, 0.16, -0.55), niva === 2 ? 9 : 6, { f: 0xc9ced6, tat: 0.20, stor: 0.34, liv: 1.7 })
      glas.spegla(() => gloria(glas, lykta, v3(0, 0, 1), 0xffe2b8, 0.20, 0.55))
    },
    varje(l) { l.extra.y *= Math.max(0, 1 - Math.abs(l.kropp.w) / 9) } // avgaserna syns när den står eller går sakta i kylan
  })
}

/** Mörkblå V70. Föraren är inbyggd och försvinner när bilen står parkerad, därför är `sate` null. */
export const skapaV70 = (ctx: Sammanhang): Fordon => bil(ctx, V70)
/** 0 silvergrå småbil, 1 svart suv, 2 vit skåpbil, 3 röd äldre kombi. */
export const skapaBesoksbil = (ctx: Sammanhang, nr: number): Fordon => bil(ctx, BESOK[((nr % BESOK.length) + BESOK.length) % BESOK.length])
