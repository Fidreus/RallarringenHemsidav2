/**
 * Sidans spel: gokarten och snöbollskriget (på sommaren vattenkriget). Här frågas på ett ställe vilket som är öppet och i vilket skede,
 * och här står hur vart och ett hämtas och vad det heter. Bara ett kan vara öppet åt gången.
 * Ett nytt spel blir ett id i SPELIDN (adress.ts) och en post i SPEL. Då finns det bakom knappen Spel, under Spel i menyn och i adressen.
 */
import type { ComponentType } from 'react'
import { spel as gokart, useSpel, type Skede } from '../spel/gokart/lager'
import { krig, useKrig } from '../spel/snokrig/lager'
import { ORD } from '../spel/snokrig/ord'
import type { Lage } from '../varld/typer'
import type { Upplevelse } from '../varld/varld'
import { SPELIDN, type SpelId } from './adress'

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
  /** Spelets eget lager: är det öppet, och var i det är man? */
  stat: { (v: typeof skedet): Skede | null; getState(): Stat }
  rutor(): Promise<ComponentType>
  /** Motorn: den byggs först när någon vill spela. */
  motor(): Promise<(o: { lamna(): void }) => Upplevelse>
  /** Vad knappen heter, en kort rad om spelet, och vad skärmläsaren kallar bilden medan det är öppet. */
  knapp(arstid: Lage): string
  om(arstid: Lage): string
  duk(arstid: Lage): string
}
interface Stat { oppet: boolean; skede: Skede }
const skedet = (s: Stat) => (s.oppet ? s.skede : null)

export const SPEL: Record<SpelId, Spel> = {
  gokart: {
    lager: gokart,
    stat: useSpel,
    rutor: () => import('../spel/gokart/ui/Spelrutor').then((m) => m.Spelrutor),
    motor: () => import('../spel/gokart').then(({ Gokart }) => (o) => new Gokart(o)),
    knapp: () => 'Kör gokart',
    om: () => 'Lopp, tidskörning eller fri körning',
    duk: () => 'Gokartspelet Rallarrallyt'
  },
  snokrig: {
    lager: krig,
    stat: useKrig,
    rutor: () => import('../spel/snokrig/ui/Krigsrutor').then((m) => m.Krigsrutor),
    motor: () => import('../spel/snokrig').then(({ Snokrig }) => (o) => new Snokrig(o)),
    knapp: (arstid) => (arstid === 'dag' ? 'Vattenkrig' : 'Snöbollskrig'),
    om: () => 'Två lag, tre minuter',
    duk: (arstid) => ORD[arstid].spel
  }
}

/** Det spel som är öppet (`id` null = inget) och var i det man är. */
export interface Oppet { id: SpelId | null; skede: Skede }
const oppetAv = (skeden: (Skede | null)[]): Oppet => {
  const nr = skeden.findIndex((s) => s)
  return { id: SPELIDN[nr] ?? null, skede: skeden[nr] ?? 'meny' }
}
export const oppet = () => oppetAv(SPELIDN.map((id) => skedet(SPEL[id].stat.getState())))
export const useOppet = () => oppetAv(SPELIDN.map((id) => SPEL[id].stat(skedet))) // alltid lika många, i samma ordning
/** Sidan byter årstid eller bygger om världen i en annan kvalitet: det öppna spelet får vänta. */
export const vanta = (pagar: boolean) => { const { id } = oppet(); for (const [namn, s] of Object.entries(SPEL)) s.lager.vanta(pagar && namn === id) }
