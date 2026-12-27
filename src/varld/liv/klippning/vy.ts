/**
 * Därifrån kameran ser barnet på 12 bäst: ute från gatan och snett framifrån, så att ansiktet, styret och ränderna syns. Då står varken huset, planket eller häcken i vägen.
 * De två elskåpen vid gatan är en dryg meter höga: är de emellan tittar kameran lite brantare, över dem. Och kör en bil förbi på gatan lyfter den sig i tid, så att taket varken är där kameran är eller i vägen. Ren räkning utan three, som resten av regin.
 */
import type { Blickfang } from '../typer'
import type { Bil } from '../trafik'
import { klamp, UTE12, vinkel } from '../vagar'
import { tillMattan } from './grasrutor'
import { SKAP } from './matt'

/** Så långt åt sidan från rakt ut mot gatan, radianer, när barnet går längs huset. */
const SNETT = 0.62
/** Skåpens höjd över marken med lite marginal, och barnets bröst: ansiktet och händerna ska synas över dem. Så mycket bredare än de är räknas skåpen. */
const HOGT = 1.14, MITT = 0.75, RUNT = 0.22

/** Kameran går inte in i häcken mot nr 10 eller lyktstolpen vid gången: mellan de här X i ramen, på det här avståndet. Med marginal: i en vändning kliver barnet en dryg meter åt sidan på en sekund. */
const FRAN = -1, TILL = 8.7, BORT = 4.5
/** Så många sekunder i förväg lyfter den sig över en bil, och så mycket plats den vill ha. */
const FORE = 2, LUFT = 0.8, OVAN = 0.35

/** Meter till en låda längs en stråle, sett uppifrån: (x, z) = strålens början från lådans mitt, (s, c) = hållet, b och d = halva måtten. 9 = den går förbi. */
function fram(x: number, s: number, b: number, z: number, c: number, d: number) {
  let fran = 0, till = 9
  for (let i = 0; i < 2; i++) { const o = i ? z : x, r = i ? c : s, h = i ? d : b; if (Math.abs(r) < 1e-6) { if (Math.abs(o) > h) return 9; continue } const e = (-h - o) / r, f = (h - o) / r; fran = Math.max(fran, Math.min(e, f)); till = Math.min(till, Math.max(e, f)) }
  return till > fran ? fran : 9
}

/** Hur nära en bil är ett ställe `l` meter framför den: 0 när den är FORE sekunder bort och 1 vid halva vägen. Så börjar kameran lyfta sig mjukt också över en hög bil. */
const narmar = (b: Bil, l: number) => klamp((b.matt.langd / 2 + LUFT + b.v * FORE - l) / (b.v * FORE * 0.5 + 0.1))

/** Så långt framför barnet ligger mitten av bilden medan det håller i styret: då får klipparen plats också i en smal bild. */
const FRAMFOR = 0.65

/** `p` = barnets plats i världen, samma objekt hela tiden. `bilar` = de som kan köra förbi på gatan, där kameran ofta är. `haller` = hur hårt det håller i styret, 0 till 1. */
export const klippvy = (p: Readonly<{ x: number; z: number; yaw: number }>, bilar: () => readonly Bil[], haller: () => number): Blickfang => ({
  fram: () => FRAMFOR * haller(),
  // På väg längs huset åt höger: från höger. På väg mot gatan eller huset: rakt utifrån
  ut() { const l = FRAMFOR * haller(), X = tillMattan(p.x + Math.sin(p.yaw) * l, p.z + Math.cos(p.yaw) * l)[0], v = (till: number) => Math.asin(klamp((till - X) / BORT, -1, 1)); return UTE12 + klamp(SNETT * Math.sin(p.yaw - UTE12), v(FRAN), v(TILL)) },
  over(v, bort) {
    // Strålen går från barnet, och kameran står `bort` meter från mitten av bilden
    const m = FRAMFOR * haller(), kx = Math.sin(p.yaw) * m + Math.sin(v) * bort, kz = Math.cos(p.yaw) * m + Math.cos(v) * bort
    bort = Math.hypot(kx, kz)
    const [X, Z] = tillMattan(p.x, p.z), S = kx / bort, C = kz / bort, a = Math.atan2(S, C) - UTE12, s = Math.sin(a), c = Math.cos(a)
    let mest = 0
    if (Math.abs(vinkel(a)) < 1.5) for (const [x, z, b, d] of SKAP) { const l = fram(X - x, s, b + RUNT, Z - z, c, d); if (l < 9) mest = Math.max(mest, Math.atan2(HOGT - MITT, Math.max(0.45, l))) }
    // Taket på en bil som kör förbi emellan fyller annars hela bilden. Är den låg eller långt ut räcker det att se över den, annars att kameran är innanför
    for (const b of bilar()) {
      if (!b.syns || !b.matt.hojd) continue
      const q = Math.sin(b.yaw) * (b.backar ? -1 : 1), w = Math.cos(b.yaw) * (b.backar ? -1 : 1), dx = p.x - b.x - (q * b.v * FORE) / 2, dz = p.z - b.z - (w * b.v * FORE) / 2
      const l = fram(dx * w - dz * q, S * w - C * q, b.matt.bredd / 2 + RUNT, dx * q + dz * w, S * q + C * w, b.matt.langd / 2 + LUFT + (b.v * FORE) / 2)
      if (l > 0 && l < bort) mest = Math.max(mest, narmar(b, (p.x + S * l - b.x) * q + (p.z + C * l - b.z) * w) * Math.min(Math.atan2(b.matt.hojd + OVAN / 2 - MITT, l), Math.acos(l / bort)))
    }
    return mest
  },
  golv(x, z) {
    let mest = 0
    for (const b of bilar()) {
      if (!b.syns || !b.matt.hojd) continue
      const S = Math.sin(b.yaw), C = Math.cos(b.yaw), dx = x - b.x, dz = z - b.z, l = (dx * S + dz * C) * (b.backar ? -1 : 1), halv = b.matt.langd / 2 + LUFT
      if (Math.abs(dx * C - dz * S) < b.matt.bredd / 2 + LUFT && l > -halv) mest = Math.max(mest, narmar(b, l) * (b.matt.hojd + OVAN))
    }
    return mest
  }
})
