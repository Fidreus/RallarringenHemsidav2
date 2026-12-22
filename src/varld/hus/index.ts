// Huskroppen på nr 66: väggar, tak, vindskivor, rännor, stolpe, lampor och snö.
import { placera66 } from '../plats'
import type { Del, Sammanhang } from '../typer'
import { byggHusA, FARGER_66 } from './bygg'
import { ENTRELAMPA, GARAGELAMPA, HUSNUMMER, HUVAR, LADDBOX, OPPNINGAR, TAKFONSTER } from './matt'

export { byggHusA, FARGER_66, type HusASpec } from './bygg'

export function skapaHus66(ctx: Sammanhang): Del {
  const del = byggHusA({
    farger: FARGER_66, garage: 'garage', oppningar: OPPNINGAR, takfonster: TAKFONSTER, huvar: HUVAR, nummer: { text: '66', ...HUSNUMMER },
    entrelampa: ENTRELAMPA, garagelampa: GARAGELAMPA, slangvinda: LADDBOX, parabol: true, bak: true, ljus: 2, fro: 66
  }, ctx)
  placera66(del.grupp)
  return del
}
