/**
 * Klippta strån som yr upp bakom klipparen och ligger kvar en stund på mattan. Få: det mesta hamnar i uppsamlaren. Ren räkning utan three.
 * Banan räknas ur tiden sedan strået lossnade och inte bild för bild, så den blir likadan i alla bildtakter.
 */
import { hojd } from '../../gata/hojd'
import { slump } from '../../slump'
import { KLIPPARE, type Klippning } from './matt'

/** Tal per strå: läget (x, y, z) och riktningen (0 till 255, hela tal), bredd, längd, lutning (pi / 2 = platt) och vilken bild. */
export const TAL = 8
/** Nya strån per meter, och så länge de ligger kvar i sekunder. */
const PER_METER = 7, KVAR = [14, 40] as const, KRYMPER = 3
/** Så högt över marken strået blir liggande: på stubben. */
const STUBB = 0.036
/** Stråna är lätta och faller långsammare än en sten. */
const FALL = 3.4

export class Klipp {
  readonly #r = slump(1212)
  /** Per strå: start x, y, z, fart x, y, z, född, landar, dör, snurr, riktning, längd. */
  readonly #s: Float64Array
  readonly #kvar: Uint8Array
  #tid = 0; #nasta = 0; #meter = 0; #fx = 0; #fz = 0; #gick = false
  constructor(readonly antal: number, readonly ut: Float32Array, readonly bild: number) { this.#s = new Float64Array(antal * 12); this.#kvar = new Uint8Array(antal); this.borja() }
  borja() { this.#kvar.fill(0); this.#gick = false; this.#meter = 0; for (let i = 0; i < this.antal; i++) this.ut[i * TAL + 5] = 0 }
  /** Sant om något rörde sig. */
  stega(dt: number, k: Readonly<Klippning>, skar: boolean): boolean {
    const { ut } = this, s = this.#s, r = this.#r; let rorde = false
    this.#tid += dt
    const l = Math.hypot(k.x - this.#fx, k.z - this.#fz), gick = this.#gick && skar && l < 0.6 && k.fart > 0.05
    if (gick) for (this.#meter += l * PER_METER; this.#meter > 1; this.#meter--) {
      const i = this.#nasta, o = i * 12, u = r(), S = Math.sin(k.yaw), C = Math.cos(k.yaw), sida = (r() < 0.5 ? -1 : 1) * (0.1 + r() * 0.13), bak = KLIPPARE.bakhjul + 0.12 - r() * 0.2, v = r() * 6.283, ute = 0.15 + r() * 0.35
      this.#nasta = (i + 1) % this.antal; this.#kvar[i] = 1
      const x = this.#fx + (k.x - this.#fx) * u + C * sida + S * bak, z = this.#fz + (k.z - this.#fz) * u - S * sida + C * bak, y = hojd(x, z), vy = 0.35 + r() * 0.75
      // Uppåt, bakåt och ut åt sidan, och landar när den fallit tillbaka till stubben
      s[o] = x; s[o + 1] = y + STUBB; s[o + 2] = z; s[o + 3] = Math.sin(v) * 0.12 + C * Math.sign(sida) * ute - S * 0.25; s[o + 4] = vy; s[o + 5] = Math.cos(v) * 0.12 - S * Math.sign(sida) * ute - C * 0.25
      s[o + 6] = this.#tid - dt * (1 - u); s[o + 7] = s[o + 6] + (2 * vy) / FALL; s[o + 8] = s[o + 7] + KVAR[0] + r() * (KVAR[1] - KVAR[0]); s[o + 9] = 5 + r() * 9; s[o + 10] = r() * 255; s[o + 11] = 0.03 + r() * 0.035
    }
    this.#fx = k.x; this.#fz = k.z; this.#gick = skar
    for (let i = 0; i < this.antal; i++) {
      if (!this.#kvar[i]) continue
      const o = i * 12, q = i * TAL, t = this.#tid - s[o + 6], luft = s[o + 7] - s[o + 6], a = Math.min(t, luft), slut = s[o + 8] - this.#tid
      // 1 = far, 2 = ligger still, 3 = krymper bort
      const skede = t < luft ? 1 : slut > KRYMPER ? 2 : 3
      if (skede === 2 && this.#kvar[i] === 2) continue
      this.#kvar[i] = skede; rorde = true
      const x = s[o] + s[o + 3] * a, z = s[o + 2] + s[o + 5] * a, g = hojd(x, z) + STUBB
      ut[q] = x; ut[q + 1] = skede === 1 ? Math.max(g, s[o + 1] + s[o + 4] * a - (FALL * a * a) / 2) : g; ut[q + 2] = z
      ut[q + 3] = Math.floor((((s[o + 10] + s[o + 9] * a * 12) % 256) + 256) % 256); ut[q + 4] = s[o + 11] * 0.2; ut[q + 5] = s[o + 11] * Math.min(1, t * 12, Math.max(0, slut) / KRYMPER); ut[q + 6] = skede === 1 ? s[o + 9] * a : 1.45; ut[q + 7] = this.bild
      if (slut <= 0) { this.#kvar[i] = 0; ut[q + 5] = 0 }
    }
    return rorde
  }
}
