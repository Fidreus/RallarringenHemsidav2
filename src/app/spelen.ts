/**
 * Sidans två spel, gokarten och snöbollskriget (på sommaren vattenkriget). Här frågas på ett ställe vilket som är öppet och i vilket skede,
 * och här står hur vart och ett hämtas. Bara ett kan vara öppet åt gången.
 */
import type { ComponentType } from 'react'
import { spel as gokart, useSpel, type Skede } from '../spel/gokart/lager'
import { krig, useKrig } from '../spel/snokrig/lager'
import { ORD } from '../spel/snokrig/ord'
import type { Lage } from '../varld/typer'
import type { Upplevelse } from '../varld/varld'
import type { SpelId } from './adress'

/** Det sidan själv gör med ett spel. */
interface Lager {
  oppna(arstid: Lage, nyar?: boolean): void
  avsluta(): void
  paus(): void
  tillMenyn(): void
  vanta(vantar: boolean): void
  sagFel(fel: string): void
}
interface Spel {
  lager: Lager
  rutor(): Promise<ComponentType>
  /** Motorn: den byggs först när någon vill spela. */
  motor(): Promise<(o: { lamna(): void }) => Upplevelse>
  /** Vad knappen heter och vad skärmläsaren kallar bilden medan spelet är öppet. */
  knapp(arstid: Lage): string
  duk(arstid: Lage): string
}

export const SPEL: Record<SpelId, Spel> = {
  gokart: {
    lager: gokart,
    rutor: () => import('../spel/gokart/ui/Spelrutor').then((m) => m.Spelrutor),
    motor: () => import('../spel/gokart').then(({ Gokart }) => (o) => new Gokart(o)),
    knapp: () => 'Kör gokart',
    duk: () => 'Gokartspelet Rallarrallyt'
  },
  snokrig: {
    lager: krig,
    rutor: () => import('../spel/snokrig/ui/Krigsrutor').then((m) => m.Krigsrutor),
    motor: () => import('../spel/snokrig').then(({ Snokrig }) => (o) => new Snokrig(o)),
    knapp: (arstid) => (arstid === 'dag' ? 'Vattenkrig' : 'Snöbollskrig'),
    duk: (arstid) => ORD[arstid].spel
  }
}

/** Det spel som är öppet (`id` null = inget) och var i det man är. */
export interface Oppet { id: SpelId | null; skede: Skede }
const oppetAv = (g: Skede | null, k: Skede | null): Oppet => ({ id: g ? 'gokart' : k ? 'snokrig' : null, skede: g ?? k ?? 'meny' })
const skedet = (s: { oppet: boolean; skede: Skede }) => (s.oppet ? s.skede : null)
export const oppet = () => oppetAv(skedet(useSpel.getState()), skedet(useKrig.getState()))
export const useOppet = () => oppetAv(useSpel(skedet), useKrig(skedet))
/** Sidan byter årstid eller bygger om världen i en annan kvalitet: det öppna spelet får vänta. */
export const vanta = (pagar: boolean) => { const { id } = oppet(); for (const [namn, s] of Object.entries(SPEL)) s.lager.vanta(pagar && namn === id) }
