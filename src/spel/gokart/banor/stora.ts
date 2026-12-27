/**
 * Stora varvet: 2,5 km genom hela området, ett varv. Från nr 66 upp genom gatan, ner i gångtunneln, runt Olsbergsvägen, över gräset och i ett hopp
 * över Olsbergsvägen, Domfällevägen fram, runt båda rondellerna med Kungsgårdsvägen emellan, och hem på cykelvägen bakom tomterna.
 *
 *   byggStora('dag', 'lopp', false)
 *
 * Linjen kommer ur data/banor/stora.json, det som står runt om ur TRAKTHINDER och tunneln ur TUNNLAR. Här står bara det som spelet ställer ut.
 * Allt anges som s (meter från mållinjen) och sida (meter åt höger om mitten), och byggaren säger ifrån om något hamnar fel.
 */
import linjen from '../../../../data/banor/stora.json'
import { TUNNLAR } from '../../../varld/gata/tunnel'
import { TRAKTHINDER } from '../../../varld/trakten/hinder'
import type { Lage } from '../../../varld/typer'
import type { Bana, Spellage } from '../typer'
import { byggBana, type Ritning } from './bygge'

const linje = linjen.linje as [number, number, number][]

/** Jämnt över vägen, `n` i bredd med `isar` meter emellan. */
const rad = (n: number, isar = 1.35, mitt = 0) => Array.from({ length: n }, (_, i) => mitt + (i - (n - 1) / 2) * isar)
/** Balar längs kanten i en kurva, från `fran` till `till`, `sida` meter från mitten. I ändarna böjer raden av ut från vägen, så att ingen möter en balände. */
const kurva = (fran: number, till: number, sida: number): [number, number][] => {
  const n = Math.max(2, Math.ceil((till - fran) / 3)), ut = Math.sign(sida) * 0.7
  return Array.from({ length: n + 1 }, (_, i) => [fran + ((till - fran) * i) / n, sida + (i === 0 || i === n ? ut : 0)])
}

const ritning: Ritning = {
  id: 'stora', linje,
  // Från Olsbergsvägens slut till där hoppet landar ligger körplattor över gräset
  strackor: [{ fran: 757, till: 861, yta: 'sten' }],
  tunnlar: [{ fran: 132, till: 252, dack: TUNNLAR.find((t) => t.id === 'domfallevagen')! }],
  // Rampen går så långt fram som bandet längs vägen under tillåter. Den som missar ställs där kurvan före hoppet är slut
  hopp: [{ kant: 859, langd: 6.5, hojd: 3, ansats: 32 }],

  // Drygt tio sekunder mellan raderna. Där vägen är smal ligger två, och i rondellerna ligger de i ytterspåret: den som vill ha ett får ta omvägen
  paket: [
    { s: 44, sidor: rad(4) }, { s: 205, sidor: rad(2, 1.4) }, { s: 366, sidor: rad(4) }, { s: 520, sidor: rad(4) }, { s: 665, sidor: rad(4) }, { s: 794, sidor: rad(2, 1.6) }, { s: 964, sidor: [1.5, 2.9] }, { s: 1114, sidor: [0.7, 2] },
    { s: 1246, sidor: rad(6) }, { s: 1392, sidor: rad(6) }, { s: 1544, sidor: rad(5) }, { s: 1704, sidor: [0.6, 1.9] }, { s: 1850, sidor: rad(2, 1.5) }, { s: 1996, sidor: rad(2, 1.5) }, { s: 2140, sidor: [0, 1.1] }, { s: 2310, sidor: rad(3) }, { s: 2404, sidor: rad(4) }
  ],
  // Vid sidan av bästa spåret, utom den på väg mot hoppet
  turbo: [
    { s: 27, sida: 2 }, { s: 338, sida: 1.8 }, { s: 470, sida: 1.7 }, { s: 705, sida: 1.7 }, { s: 838, sida: 0 }, { s: 966, sida: -2.3 }, { s: 1174, sida: -1.6 }, { s: 1438, sida: -2.4 }, { s: 1610, sida: -1.1 }, { s: 1800, sida: -0.6 },
    { s: 1920, sida: 0.7 }, { s: 2060, sida: 0.7 }, { s: 2204, sida: 0.7 }, { s: 2350, sida: 2 }, { s: 2422, sida: 2 }
  ],
  slalom: [
    { s: 400, sida: 1 }, { s: 424, sida: -1 }, { s: 1290, sida: 1, fri: 4.4 }, { s: 1318, sida: -1, fri: 4.4 }, { s: 1346, sida: 1, fri: 4.4 }, { s: 1466, sida: 1, fri: 4.4 }, { s: 1490, sida: -1, fri: 4.4 }
  ],
  // Två vägval: paket till höger eller turbo till vänster, och längre fram rampen till vänster eller fri väg till höger
  delningar: [{ fran: 956, till: 974, sida: 1 }, { fran: 1412, till: 1430, sida: 1 }],
  ramper: [{ s: 640, sida: 1.5, bredd: 2.2 }, { s: 1421, sida: -2.4 }],
  halm: [
    kurva(70, 92, 3.1), kurva(136, 158, -2.3), kurva(228, 250, -2), kurva(262, 282, -3.1), kurva(538, 566, 3.1), kurva(604, 624, 3.1), kurva(748, 762, 2.6), kurva(806, 826, -2.7), kurva(904, 930, -4.3),
    // Runt mitten i rondellerna, och där farten är som störst
    kurva(1092, 1138, -3.5), kurva(1692, 1734, -3.2), kurva(2264, 2288, 2.6), kurva(2330, 2350, 3.1)
  ],
  losa: [
    { slag: 'kartong', s: 236, sida: 1.4 }, { slag: 'sopkarl', s: 486, sida: 2.5 }, { slag: 'sopkarl', s: 548, sida: -2.6 }, { slag: 'boll', s: 500, sida: -2.2 },
    { slag: 'kartong', s: 1022, sida: 1.4 }, { slag: 'kartong', s: 1030, sida: -1.5 }
  ],
  skyltar: [{ s: 786, sida: 2.9 }],
  // Hemma vid nr 12, på upploppet: där har han fri sikt åt båda håll
  sigge: [{ s: 2412.4, hem: [-4.6, 4.8], varning: 74, fran: 0, skylt: [2384, 4.05] }],
  siggefri: 34,
  omgivning: TRAKTHINDER
}

export const byggStora = (arstid: Lage, lage: Spellage, nyar: boolean): Bana => byggBana(ritning, arstid, lage, nyar)
