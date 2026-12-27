/**
 * Trakten: vägarna, husen och träden runt Rallarringen, från Olsbergsvägen i norr till affären i söder. Hämtas efter första bilden
 * (`hamtaDel` i varld.ts), så att sidan öppnas lika fort som förut. Höjderna och tunnlarna finns alltid (gata/hojd.ts, gata/tunnel.ts):
 * det är bara ritningen som kommer senare. Data och hinder utan Three.js står i hinder.ts, så att spelets regler kan läsa dem.
 */
import { Group } from 'three/webgpu'
import type { Del, Sammanhang } from '../typer'
import { sattTrakten } from './ersatts'
import { skapaTrakthus } from './hus'
import { skapaTraktmark } from './mark'
import { skapaTraktprylar } from './prylar'
import { skapaTraktvaxter } from './vaxter'

export async function skapaTrakten(ctx: Sammanhang): Promise<Del> {
  const grupp = new Group(), delar: Del[] = [], alla = (gor: (d: Del) => void) => { for (const d of delar) gor(d) }
  let framme = false
  // En i taget: de räknar mycket, och bilden ska gå under tiden
  try {
    for (const skapa of [skapaTraktmark, skapaTrakthus, skapaTraktprylar, skapaTraktvaxter]) {
      const d = await skapa(ctx)
      delar.push(d)
      grupp.add(d.grupp)
    }
  } catch (e) { alla((d) => d.kasta()); throw e } // en fil kom inte fram: nästa försök börjar om
  return {
    grupp,
    fram: () => { framme = true; sattTrakten(true); alla((d) => d.fram?.()) },
    sattLage: (l) => alla((d) => d.sattLage?.(l)),
    forbered: async () => { for (const d of delar) await d.forbered?.() },
    sattNyar: (pa) => alla((d) => d.sattNyar?.(pa)),
    sattVinter: (pa) => alla((d) => d.sattVinter?.(pa)),
    uppdatera: (dt, tid, kamera) => alla((d) => d.uppdatera?.(dt, tid, kamera)),
    // Byggs världen om under hämtningen blir det två. Den som aldrig kom fram får inte ta fram det grova igen
    kasta: () => { if (framme) sattTrakten(false); alla((d) => d.kasta()) }
  }
}
