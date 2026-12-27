/**
 * Långt ifrån gatan, på Stora varvet, byter det finaste till enklare former. Det gäller bara den som står utanför gatan och nära marken: på gatan,
 * framför husen och högt ovanför (åkturerna) ritas allt som förut. Medan Stora varvet körs gäller det också inne på gatan, där hela gatan och trakten bakom
 * den annars är i bild samtidigt. Allt byggs från början, så att ingenting hackar när man kör förbi gränsen.
 */
import type { Vector3 } from 'three/webgpu'
import karta from '../../data/gatukarta.json'
import { grundhojd } from './gata/hojd'
import type { Nat } from './hus/geo'
import { rorelse } from './miljo'

/** Så långt från närmaste hus på gatan slutar gatan, och så högt över marken börjar utsikten. Meter. */
const UTANFOR = 70, HOGT = 25
/** Så långt bort, i meter, räcker släta tak, och enklare bilar, rum, lampor och grenverk. På 1920 × 1080 är en bildpunkt då 16 och 20 cm. */
export const TAKHALL = 150, HALL = 180
/** I full fart är spelets bildvinkel 76 grader mot vyernas 60: en bildpunkt är då lika stor på 110 m som annars på 150. */
const IFART = 0.75
/** Så mycket kortare är avstånden för den som kör. */
export const avstandsmatt = () => (rorelse.langbana ? IFART : 1)
/** Så långt tillbaka måste kameran för att formen ska bytas igen. */
const SPEL = 12
const HUS = karta.hus.map((h) => h.text)

/** Hur långt utanför gatan kameran är, -1 uppe i luften. Räknas en gång för varje ny plats. */
const sedd = [1e9, 0, 0]
let ute = -1
function utanfor({ x, y, z }: Vector3) {
  if (x !== sedd[0] || y !== sedd[1] || z !== sedd[2]) {
    sedd[0] = x; sedd[1] = y; sedd[2] = z
    ute = y - grundhojd(x, z) > HOGT ? -1 : Math.min(...HUS.map((h) => Math.hypot(h[0] - x, h[1] - z)))
  }
  return ute
}

/** En sak vid (x, z) i världen: `ny` ger sant när den får ritas i sin enklaste form, alltså mer än `grans` meter bort. */
export class Pahall {
  nu = false
  constructor(public x: number, public z: number, private grans: number) {}
  ny(kamera: { position: Vector3 }) {
    const p = kamera.position, s = this.nu ? SPEL : 0, { langbana } = rorelse
    return (this.nu = utanfor(p) > (langbana ? -1 : UTANFOR - s) && Math.hypot(this.x - p.x, this.z - p.z) > this.grans * avstandsmatt() - s)
  }
}

// Takpannornas kupor är geometri. På håll är de mindre än en bildpunkt, och takfallet kan ritas slätt med samma färg och pannrader.
const vagor = new WeakMap<Nat, { fran: [number, number][]; slat: Nat }>()
const takets = (nat: Nat, tom: () => Nat) => vagor.get(nat) ?? vagor.set(nat, { fran: [], slat: tom() }).get(nat)!
/** Trianglarna i `nat.i` från `fran` till slutet är vågiga, och `slat` får samma yta slät. */
export function vagigt(nat: Nat, fran: number, tom: () => Nat, slat: (n: Nat) => void) {
  const v = takets(nat, tom)
  v.fran.push([fran, nat.i.length])
  slat(v.slat)
}
/** Före `till.fogaTill(fran)`: det vågiga och det släta följer med. `lyft` = så mycket högre det släta ska ligga. */
export function flytta(fran: Nat, till: Nat, tom: () => Nat, lyft: number) {
  const v = vagor.get(fran)
  if (!v) return
  const t = takets(till, tom), bas = till.i.length
  t.fran.push(...v.fran.map(([a, b]): [number, number] => [bas + a, bas + b]))
  for (let i = 1; i < v.slat.p.length; i += 3) v.slat.p[i] += lyft
  t.slat.fogaTill(v.slat)
}
/** Lägger takets släta form sist i nätet: allt som inte är vågigt, och de släta fallen. Ger antalet index i den vågiga formen, som ligger först. */
export function laggSlatt(nat: Nat) {
  const nara = nat.i.length, v = vagor.get(nat)
  if (!v) return nara
  let j = 0
  for (const [a, b] of [...v.fran, [nara, nara]]) { for (; j < a; j++) nat.i.push(nat.i[j]); j = b }
  const bas = nat.p.length / 3, s = v.slat
  for (const k of ['p', 'n', 't', 'c', 'd'] as const) for (const x of s[k]) nat[k].push(x)
  for (const i of s.i) nat.i.push(bas + i)
  vagor.delete(nat)
  return nara
}
