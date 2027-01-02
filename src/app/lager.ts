import { create } from 'zustand'
import type { Kvalitet, Lage } from '../varld/typer'
import { adress, type FoljId, type Kvalitetsval } from './adress'
import type { Knapp, Laget } from './titta/titta'
import type { VyId } from './titta/vyer'

export type Fas = 'laddar' | 'klar' | 'saknas' | 'forlorad' | 'fel'
export interface Lager {
  fas: Fas
  andel: number
  vad: string
  lage: Lage
  /** Nyår: bara tillsammans med jul. */
  nyar: boolean
  /** Vinter: jul utan tomten och hans nissar. */
  vinter: boolean
  /** null = kameran står framför ett hus (`hus`), eller så har användaren själv flyttat den. */
  vy: VyId | null
  /** Huset som valts på kartan. */
  hus: number | null
  /** De som går att följa just nu, i ordning. Tom tills djuren och grannarna är på plats. */
  liv: readonly { id: FoljId; namn: string }[]
  /** Den kameran följer. */
  folj: FoljId | null
  /** Åker kameran själv, styr användaren den, eller går användaren på gatan? */
  laget: Laget
  /** Styrknapparna som hålls ner, på tangentbordet eller skärmen. */
  nedtryckt: ReadonlySet<Knapp>
  kvalitet: Kvalitetsval
  /** Nivån som visas just nu, när valet är automatiskt. */
  niva: Kvalitet | null
  /** Ett lägesbyte pågår. */
  byter: boolean
  /** Världen byggs om till en annan kvalitet. `andel` visar hur långt det kommit. */
  bygger: boolean
  /** Tolvslaget visas i repris just nu: knappen avbryter det. */
  repris: boolean
  /** Ljudet från fyrverkerierna. Avstängt tills någon slår på det. */
  ljud: boolean
  /** Spelet gick inte att hämta eller visa. */
  spelfel: boolean
  /** Nyår gick inte att hämta, och det som visades förut är kvar. */
  nyarsfel: boolean
  /** Läses upp av skärmläsare. */
  besked: string
}
export const useLager = create<Lager>(() => ({
  fas: 'laddar', andel: 0, vad: 'Startar', lage: adress.lage, nyar: adress.nyar, vinter: adress.vinter, vy: adress.hus || adress.folj ? null : adress.vy, hus: adress.hus, liv: [], folj: null, laget: 'tur', nedtryckt: new Set(), kvalitet: adress.kvalitet, niva: null, byter: false, bygger: false, repris: false, ljud: false, spelfel: false, nyarsfel: false, besked: ''
}))
/** Beskedet när någon trycker på Tolvslaget. Statistiken känner igen trycket på det, också strax före tolv då ingen repris behövs. */
export const SNART = 'Snart räknas det ner till tolvslaget'
export const satt = useLager.setState
export const las = useLager.getState
