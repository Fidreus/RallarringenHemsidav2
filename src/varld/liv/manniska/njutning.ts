/**
 * Rytmen hos den som sitter med kaffe och cigarr: ett bloss ungefär var trettionde sekund, röken som får komma ut långsamt, och en klunk kaffe däremellan.
 * Ren räkning utan three, så att provet (verktyg/livprov.mjs) kan ta tid på den. Hur det ser ut står i rorelse.ts.
 */
import { klamp } from '../vagar'

/** Sekunder från ett bloss till nästa, minst och mest. */
export const BLOSS = [26, 34] as const
/** Sekunder in i blosset: cigarren är vid munnen, han har dragit klart, handen är nere igen, röken börjar komma ut, den tunnas av, den är slut. */
const VID = 1.4, DRAGIT = 3.4, NERE = 4.9, UT = 5.2, TUNNAS = 8.2, SLUT = 10.4
/** Klunken börjar tidigast så här långt efter blosset, och är klar på så här många sekunder. */
const KLUNK = 13, KLUNKTID = 6.6
/** Så lång tid tar det att ta koppen från bordet när han ska resa sig. */
export const TAR_KOPPEN = 2.4

const mjuk = (a: number, b: number, v: number) => { const t = klamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const under = (a: number, b: number, c: number, d: number, v: number) => mjuk(a, b, v) * (1 - mjuk(c, d, v))

export class Njutning {
  /** Cigarren: 0 = handen vilar, 1 = vid munnen. Hur mycket han drar, och hur mycket rök som kommer ut. */
  upp = 0; drar = 0; ut = 0
  /** Lutad bakåt med hakan lite upp och halvslutna ögon, medan röken kommer ut. */
  njuter = 0
  /** Vänsterhanden: 0 = vilar, 1 = håller i koppen. Koppen: 1 = framför bröstet, som när han kommer eller går. Annars står den på bordet, eller lyfts mot munnen. */
  hand = 1; bar = 1; lyft = 0; klunk = 0
  /** Hur bekvämt han har satt sig till rätta. */
  lugn = 0
  /** Antal bloss. */
  bloss = 0
  /** Sekunder sedan han satte sig, sedan senaste blosset, till nästa, in i klunken och sedan han började resa sig. */
  #satt = 0; #b = 99; #nasta = 6; #k = 99; #klunkar = 0; #upp = 0
  constructor(private rnd: () => number) {}

  /** Börjar om. `redan` = han har suttit en stund när någon får syn på honom: koppen står på bordet. */
  borja(redan: boolean) { this.#satt = redan ? 60 : 0; this.#b = this.#k = 99; this.#nasta = redan ? 1 + 12 * this.rnd() : 6; this.#klunkar = this.#upp = 0; this.stega(0, +redan, false) }
  /** nere = 0 står framför stolen, 1 = sitter. reser = tar koppen, för han ska snart gå. */
  stega(dt: number, nere: number, reser: boolean) {
    const sitter = nere > 0.999
    this.#satt = sitter ? this.#satt + dt : 0; this.#b += dt; this.#k += dt; this.#nasta -= dt; this.#upp = reser ? this.#upp + dt : 0
    if (sitter && !reser) {
      if (this.#nasta <= 0 && this.#k > KLUNKTID) { this.#nasta = BLOSS[0] + (BLOSS[1] - BLOSS[0]) * this.rnd(); this.#b = 0; this.bloss++; this.#klunkar = this.rnd() < 0.85 ? KLUNK + (BLOSS[0] - KLUNK - KLUNKTID) * this.rnd() : 0 }
      if (this.#klunkar && this.#b > this.#klunkar) { this.#k = 0; this.#klunkar = 0 }
    }
    const b = this.#b, k = this.#k, kvar = reser ? 1 - mjuk(0, 0.8, this.#upp) : sitter ? 1 : 0, s = this.#satt
    this.upp = under(0, VID, DRAGIT, NERE, b) * kvar; this.drar = under(VID - 0.1, VID + 0.3, DRAGIT - 0.4, DRAGIT, b) * kvar
    this.ut = under(UT, UT + 0.7, TUNNAS, SLUT, b); this.njuter = under(NERE - 0.3, UT + 0.8, SLUT - 0.4, SLUT + 1.6, b) * kvar
    this.lyft = under(1.1, 2.4, 4.1, 5.4, k) * kvar; this.klunk = under(2.3, 2.7, 3.5, 3.9, k) * kvar
    this.bar = reser ? mjuk(0.9, TAR_KOPPEN - 0.2, this.#upp) : 1 - mjuk(0.9, 2.3, s)
    this.hand = Math.max(reser ? mjuk(0, 0.85, this.#upp) : 1 - mjuk(2.5, 3.6, s), under(0, 1, 5.6, KLUNKTID, k))
    this.lugn = mjuk(3, 5, s) * kvar
  }
}
