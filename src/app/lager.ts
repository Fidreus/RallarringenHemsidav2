import { create } from 'zustand'
import type { Lage } from '../varld/typer'
import { adress, type Kvalitetsval } from './adress'
import type { VyId } from './titta/vyer'

export type Fas = 'laddar' | 'klar' | 'saknas' | 'forlorad' | 'fel'
export interface Lager {
  fas: Fas
  andel: number
  vad: string
  lage: Lage
  /** null = användaren har själv flyttat kameran. */
  vy: VyId | null
  kvalitet: Kvalitetsval
  /** Ett lägesbyte eller en ombyggnad pågår. */
  byter: boolean
}
export const useLager = create<Lager>(() => ({
  fas: 'laddar', andel: 0, vad: 'Startar', lage: adress.lage, vy: adress.vy, kvalitet: adress.kvalitet, byter: false
}))
export const satt = useLager.setState
export const las = useLager.getState
