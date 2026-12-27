/**
 * Barnet på 12 som klipper gräset framför huset på sommaren. Måtten som delarna delar står i matt.ts, och regin för det hela i regi.ts.
 * Börjar sidan i jul byggs ingenting förrän världen förbereder sommaren i bakgrunden (Del.forbered), en stund efter den första bilden och alltid innan årstiden byts.
 */
import { Group, type Object3D } from 'three/webgpu'
import { andrum } from '../../andrum'
import { uSno } from '../../miljo'
import type { Sammanhang } from '../../typer'
import type { Figur } from '../typer'
import { skapaBarn as byggBarnet } from './barn'
import { skapaKlippgras as byggGraset, type Klippgras } from './gras'
import { hamtaBana } from './grasrunda'
import { skapaKlippare as byggKlipparen, type Klippare } from './klippare'
import type { Klippning } from './matt'

export type { Klippare, Klippgras }
export { klippvy } from './vy'

type Delen<A extends unknown[]> = { grupp: Object3D; uppdatera(...a: A): void; kasta(): void }
/** Det som väntar på sommaren i varje bygge av världen. Livet ber bara figurerna förbereda sig, så barnet tar de andra med sig. */
const vantar = new WeakMap<Sammanhang, (() => void)[]>()
/** I jul: en tom grupp som fylls när `forbered` körs, eller i nödfall när snön är borta. Delen är gömd tills den har uppdaterats: världen bygger i förväg bara shaders för det som är gömt. */
function sedan<A extends unknown[]>(ctx: Sammanhang, bygg: () => Delen<A>) {
  const grupp = new Group(); let d: Delen<A> | null = null, borta = false
  const klar = () => { if (d || borta) return; try { d = bygg(); d.grupp.visible = false; grupp.add(d.grupp) } catch (e) { borta = true; console.error('Gräsklippningen på 12 gick inte att bygga', e) } }
  vantar.set(ctx, [...(vantar.get(ctx) ?? []), klar])
  return {
    grupp,
    uppdatera(...a: A) { if (!d && (uSno.value as number) <= 0.5) klar(); if (d) { d.grupp.visible = true; d.uppdatera(...a) } },
    kasta() { borta = true; d?.kasta(); grupp.removeFromParent() },
    /** En i taget, med ett andetag emellan. */
    async forbered() { for (const f of vantar.get(ctx)?.splice(0) ?? []) { await andrum(); f() } }
  }
}
const jul = (ctx: Sammanhang) => ctx.lage === 'jul'
export const skapaBarn = (ctx: Sammanhang, k: () => Readonly<Klippning>): Figur => { const b = () => byggBarnet(ctx, k); return jul(ctx) ? sedan(ctx, b) : b() }
export const skapaKlippare = (ctx: Sammanhang): Klippare => { const b = () => byggKlipparen(ctx); return jul(ctx) ? sedan(ctx, b) : b() }
export const skapaKlippgras = (ctx: Sammanhang): Klippgras => { const b = () => byggGraset(ctx); return jul(ctx) ? sedan(ctx, () => { hamtaBana(); return b() }) : b() } // banan också, så att den är räknad när årstiden byts
