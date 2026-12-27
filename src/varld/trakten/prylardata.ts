/** Träden, häckarna och det som står längs vägarna utanför gatan (data/trakten-prylar.json). Ren räkning utan three. */
import data from '../../../data/trakten-prylar.json'
import type { Pt } from './hinder'

export type Hacksort = 'lov' | 'brun' | 'gron' | 'rod'
export type Racksort = 'vag' | 'ror' | 'vitt' | 'mur' | 'tra' | 'svart'
export type Skyltsort = 'rondell' | '30' | 'bla' | 'cykel' | 'pil' | 'vajning' | 'riktning' | 'vagvisare' | 'tavla' | 'overgang'
export type Sort = 'kur' | 'storkur' | 'cykelstall' | 'mal' | 'pingis' | 'sittplats' | 'bank' | 'brevlador' | 'elskap' | 'papperskorg' | 'bod' | 'stam'
/** Slaget på ett träd. */
export const LOV = 0, BJORK = 1, TALL = 2, GRAN = 3, TUJA = 4
export const PRYLDATA = data as unknown as {
  /** [x, z, kronradie, höjd, slag] */
  trad: [number, number, number, number, number][]
  /** [x, z, höjd, slag]: bara kort, längre in i skogen. */
  skog: [number, number, number, number][]
  hackar: { l: Pt[]; h: number; b: number; s: Hacksort }[]
  /** [x, z, radie, höjd] */
  buskar: [number, number, number, number][]
  racken: { l: Pt[]; h: number; s: Racksort }[]
  /** [x, z, höjd, slag (0 park, 1 gata, 2 väg, 3 cykelväg), riktningen mot vägen] */
  lyktor: [number, number, number, number, number, number][]
  /** [x, z, höjd] */
  stolpar: [number, number, number][]
  /** [x, z, radie, höjd] */
  stenar: [number, number, number, number][]
  /** [x, z, slag, framsidans riktning] */
  skyltar: [number, number, Skyltsort, number, number][]
  /** [slag, x, z, vinkeln från x mot z] */
  annat: [Sort, number, number, number][]
}
