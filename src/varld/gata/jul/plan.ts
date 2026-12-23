// Hur varje hus har julpyntat. Styrt för hand: en del nöjer sig med ljusstakar och en krans, några har gått all in, och ett par har kulörta slingor.
import type { Kulor } from './lampor'
import { GUL, PAPPER, ROD, TRASLAG } from './fonster'
import type { Slingfarg } from './slingor'

export interface Stjarnstil { n: number; R: number; farg: Kulor; hal: boolean }
const VIT7: Stjarnstil = { n: 7, R: 0.27, farg: PAPPER, hal: true }, VIT9: Stjarnstil = { n: 9, R: 0.29, farg: PAPPER, hal: false }, ROD7: Stjarnstil = { n: 7, R: 0.27, farg: ROD, hal: true }, GUL9: Stjarnstil = { n: 9, R: 0.26, farg: GUL, hal: true }, SLAT5: Stjarnstil = { n: 5, R: 0.25, farg: PAPPER, hal: false }

export interface Husplan {
  /** Slinga längs gavlarna mot gatan, takfoten mot gatan, istappsslinga i stället för slinga, och garagets takfot. */
  gavel?: Slingfarg; takfot?: Slingfarg; istappar?: Slingfarg; garage?: Slingfarg
  /** Granrisgirlang runt entréstolpen. */
  stolpe?: 1
  /** Slinga över tomtens häckar: vilken i data, från och till i meter. */
  hack?: readonly (readonly [i: number, fran: number, till: number, farg?: Slingfarg])[]
  /** Slinga längs tomtens staket: vilket i ordningen i prylar/lista.ts. */
  staket?: readonly (readonly [i: number, farg?: Slingfarg])[]
  krans?: 1
  /** Lyktor vid dörren, och en tomtenisse där. */
  lyktor?: 1 | 2; nisse?: 1
  stake: { trad: number; bage?: boolean }; stjarna: Stjarnstil
  /** Hur många av fönstren mot gatan som har något, 0..1. */
  andel: number
  /** Slingor innanför glaset i det stora fönstret. */
  gardin?: 1
}
const { vit, rod, tra, svart } = TRASLAG
export const PLAN: Record<number, Husplan> = {
  1: { gavel: 'varm', krans: 1, lyktor: 1, stake: { trad: tra }, stjarna: VIT7, andel: 0.9 },
  2: { krans: 1, takfot: 'varm', stake: { trad: vit }, stjarna: VIT9, andel: 0.6 },
  3: { krans: 1, lyktor: 2, stake: { trad: rod }, stjarna: ROD7, andel: 0.75 },
  4: { gavel: 'varm', krans: 1, stolpe: 1, stake: { trad: tra }, stjarna: VIT7, andel: 0.7 },
  5: { gavel: 'varm', krans: 1, lyktor: 1, stake: { trad: svart, bage: true }, stjarna: VIT9, andel: 0.7 },
  6: { staket: [[0]], gavel: 'varm', lyktor: 2, stake: { trad: vit }, stjarna: GUL9, andel: 0.6 },
  7: { hack: [[1, 0, 14]], gavel: 'varm', takfot: 'varm', stolpe: 1, krans: 1, lyktor: 2, stake: { trad: vit }, stjarna: VIT7, andel: 1 },
  8: { gavel: 'varm', krans: 1, lyktor: 1, stake: { trad: rod }, stjarna: VIT7, andel: 0.85 },
  10: { hack: [[0, 0, 8]], istappar: 'varm', gavel: 'varm', lyktor: 1, stake: { trad: tra, bage: true }, stjarna: VIT9, andel: 0.85 },
  12: { gavel: 'varm', krans: 1, stake: { trad: svart }, stjarna: SLAT5, andel: 0.7 },
  14: { takfot: 'varm', stolpe: 1, krans: 1, lyktor: 2, stake: { trad: vit }, stjarna: VIT7, andel: 1 },
  16: { hack: [[0, 0, 8]], gavel: 'varm', krans: 1, stake: { trad: tra }, stjarna: ROD7, andel: 0.8 },
  18: { hack: [[1, 0, 7]], gavel: 'varm', takfot: 'varm', stolpe: 1, krans: 1, lyktor: 2, nisse: 1, stake: { trad: rod }, stjarna: VIT7, andel: 1 },
  20: { hack: [[0, 0, 10, 'brokig']], gavel: 'brokig', takfot: 'brokig', lyktor: 1, stake: { trad: vit }, stjarna: ROD7, andel: 0.9 },
  22: { istappar: 'varm', krans: 1, lyktor: 1, nisse: 1, stake: { trad: vit, bage: true }, stjarna: VIT9, andel: 0.9 },
  24: { gavel: 'varm', stolpe: 1, stake: { trad: tra }, stjarna: VIT7, andel: 0.8 },
  26: { hack: [[0, 0, 11]], gardin: 1, gavel: 'varm', takfot: 'varm', garage: 'varm', stolpe: 1, krans: 1, lyktor: 2, stake: { trad: vit }, stjarna: VIT7, andel: 1 },
  28: { krans: 1, lyktor: 2, stake: { trad: tra }, stjarna: VIT7, andel: 0.8 },
  30: { gavel: 'varm', krans: 1, stake: { trad: vit }, stjarna: ROD7, andel: 0.8 },
  32: { takfot: 'varm', krans: 1, stake: { trad: svart, bage: true }, stjarna: SLAT5, andel: 0.7 },
  34: { gavel: 'varm', stolpe: 1, lyktor: 1, stake: { trad: vit }, stjarna: VIT9, andel: 0.8 },
  36: { gavel: 'varm', krans: 1, stake: { trad: rod }, stjarna: ROD7, andel: 0.7 },
  38: { takfot: 'varm', krans: 1, lyktor: 1, stake: { trad: tra }, stjarna: VIT7, andel: 0.8 },
  40: { gardin: 1, gavel: 'varm', takfot: 'varm', krans: 1, stake: { trad: vit }, stjarna: VIT7, andel: 0.9 },
  42: { lyktor: 2, krans: 1, stake: { trad: svart, bage: true }, stjarna: SLAT5, andel: 0.7 },
  44: { staket: [[0, 'brokig']], gavel: 'brokig', takfot: 'varm', stake: { trad: rod }, stjarna: ROD7, andel: 0.8 },
  46: { takfot: 'varm', stolpe: 1, krans: 1, lyktor: 1, stake: { trad: vit }, stjarna: VIT7, andel: 0.85 },
  48: { staket: [[1]], gavel: 'varm', krans: 1, stake: { trad: tra }, stjarna: VIT9, andel: 0.8 },
  50: { hack: [[0, 0, 7], [1, 0, 4]], gavel: 'varm', krans: 1, lyktor: 1, nisse: 1, stake: { trad: rod }, stjarna: VIT7, andel: 0.9 },
  52: { istappar: 'varm', krans: 1, stake: { trad: vit }, stjarna: VIT7, andel: 0.7 },
  54: { gavel: 'varm', lyktor: 2, stake: { trad: tra, bage: true }, stjarna: GUL9, andel: 0.7 },
  56: { krans: 1, lyktor: 1, stake: { trad: vit }, stjarna: VIT9, andel: 0.8 },
  58: { gavel: 'varm', stolpe: 1, krans: 1, stake: { trad: vit }, stjarna: ROD7, andel: 0.9 },
  60: { gavel: 'varm', takfot: 'varm', lyktor: 1, stake: { trad: tra }, stjarna: VIT7, andel: 0.9 },
  62: { takfot: 'varm', krans: 1, lyktor: 2, stake: { trad: vit }, stjarna: VIT7, andel: 0.9 },
  64: { gavel: 'varm', stake: { trad: vit }, stjarna: VIT7, andel: 0 },
  68: { gavel: 'varm', takfot: 'varm', stake: { trad: vit }, stjarna: VIT7, andel: 0 },
  70: { takfot: 'varm', stolpe: 1, krans: 1, stake: { trad: tra }, stjarna: VIT7, andel: 0.8 }
}
