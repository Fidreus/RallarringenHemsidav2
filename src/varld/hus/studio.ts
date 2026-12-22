import { placera66 } from '../plats'
import type { Sammanhang, StudioScen } from '../typer'
import { byggHusA, FARGER_66, skapaHus66 } from './index'
import { ENTRELAMPA, HUSNUMMER, HUVAR, OPPNINGAR, TAKFONSTER } from './matt'

/** ?variant=spegel visar huset spegelvänt med carport i andra färger, ?variant=inget huset utan garage. */
export default async (ctx: Sammanhang): Promise<StudioScen> => {
  const v = new URLSearchParams(location.search).get('variant')
  if (!v) return { del: skapaHus66(ctx) }
  const del = byggHusA({
    farger: v === 'spegel' ? { ...FARGER_66, fasad: '#3d4a54', stolpe: '#b98a55', tak: '#94564a' } : { ...FARGER_66, fasad: '#e9e4d6' }, spegel: v === 'spegel', garage: v === 'spegel' ? 'carport' : 'inget',
    oppningar: OPPNINGAR.filter((o) => !o.vagg.startsWith('garage')), takfonster: v === 'spegel' ? TAKFONSTER : [], huvar: HUVAR, nummer: { text: '64', ...HUSNUMMER }, entrelampa: ENTRELAMPA, bak: v === 'spegel', fro: 64
  }, ctx)
  placera66(del.grupp)
  return { del }
}
