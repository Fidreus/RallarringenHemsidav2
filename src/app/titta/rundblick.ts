/**
 * Kameran som följer han som blåser löv på 7. Han går tätt mellan husväggen och häcken, under takfoten och över nocken: står kameran still på sin sida är han borta
 * halva tiden, och dras den in när något skymmer kastas den fram och tillbaka. Den här ser en stund framåt, lyfter sig över det som är i vägen och går runt till en fri
 * sida i lugn takt. Avståndet och höjden som besökaren har valt är kvar: det här läggs bara till.
 */
import { MathUtils, Vector3 } from 'three/webgpu'
import type { Tomt7 } from './tomt7'

const { sin, cos, abs, max, min, exp, PI } = Math
const RIKTNINGAR = 28
/** Så långt fram ser den när den väljer sida, sekunder och hur viktig varje stund är, och när den väljer lyft. */
const SEDAN = [[0, 1], [0.7, 1], [1.5, 0.8], [2.6, 0.5]] as const, STRAX = [0, 0.6, 1.2] as const
/** Vad en sida kostar: att ha huset mellan sig och honom, att gå dit, att byta alls, att passera något som skymmer på vägen, och att ångra sig. */
const PRIS = { inne: 2, vag: 0.3, byt: 0.12, bakom: 0.7, anger: 0.14 }
/** De lyft som provas, radianer, och högst över marken kameran får titta ner från. */
const LYFT = [0, 0.12, 0.24, 0.38, 0.54, 0.72, 0.92] as const, BRANTAST = 1.25
/** Över och under punkten kameran ser på: huvudet, och skorna, som helst också ska synas. */
const HUVUD = 0.42, SKOR = -0.85
/** Så fort går den runt honom, radianer per sekund, till vardags och när han är skymd, och så nära får den komma när inget annat hjälper, del av avståndet. */
const FART = [0.6, 1] as const, NARMAST = 0.45

const varv = (v: number) => Math.atan2(sin(v), cos(v))
/**
 * Kritiskt dämpad fjäder: mjuk start, mjukt stopp och inget efterspel. `v` = målets egen fart under bilden.
 * Den räknas exakt, så att avståndet till något som kör eller flyger är detsamma när bilderna kommer ojämnt.
 */
export function fjader(nu: number, mal: number, fart: number, tid: number, dt: number, v = 0): [number, number] {
  const w = 2 / tid, e = exp(-w * dt), d = nu - mal + v * (dt + tid), t = (fart - v + w * d) * dt
  return [mal - v * tid + (d + t) * e, v + (fart - v - w * t) * e]
}

export class Rundblick {
  #lyft = 0; #lyftfart = 0
  #nara = 1; #narfart = 0
  #vrid = 0
  /** Hur länge han har varit skymd, 0 till 1: då får det gå fortare. */
  #skymd = 0
  /** Dit den är på väg. null = besökaren vrider själv. */
  #mal: number | null = null
  #tanker = 0
  /** Besökaren har valt sida själv, 1 och sedan sakta mot 0: då byter kameran bara om han skyms. */
  #valt = 0
  /** Hans fart, utjämnad så att ett kliv åt sidan inte räknas. */
  #far = new Vector3(); #forr = new Vector3(); #satt = false
  /** Det som är kvar av ett hopp när kartan kommer mitt i allt, eller när åkningen dit avbryts: kamerans plats, och punkten den ser på. */
  #rest = new Vector3(); readonly bredvid = new Vector3()
  #p = new Vector3(); #q = new Vector3()
  constructor(private tomt: Tomt7) {}

  /** Kamerans plats i riktningen v, med lyftet och aldrig nere i något. */
  #plats(m: { x: number; y: number; z: number }, v: number, r: number, over: number, ut: Vector3) {
    const o = min(1.5, over), l = cos(o) * r
    ut.set(m.x + sin(v) * l, m.y + sin(o) * r, m.z + cos(v) * l)
    ut.y = max(ut.y, this.tomt.golv(ut.x, ut.z))
    return ut
  }
  #ser = (m: Vector3, p: Vector3, y: number) => this.tomt.fri(m.x, m.y + y, m.z, p.x, p.y, p.z)
  /** Det minsta lyftet som gör att han syns från det hållet, och hur dyrt det är. Går det inte alls är han skymd. */
  #lyftFor(m: Vector3, v: number, r: number, over: number) {
    let bast = 9, vid = 0
    for (const l of LYFT) {
      if (l && over + l > BRANTAST) break
      const p = this.#plats(m, v, r, over + l, this.#q)
      if (this.#ser(m, p, 0) < 1 || this.#ser(m, p, HUVUD) < 1) continue
      const pris = l * 0.8 + (this.#ser(m, p, SKOR) < 1 ? 0.22 : 0) + max(0, p.y - m.y - sin(min(BRANTAST, over + l)) * r) * 0.15
      if (pris < bast) { bast = pris; vid = l }
      if (bast <= l * 0.8 + 0.1) break
    }
    this.#vid = vid
    return min(bast, 1.6)
  }
  #vid = 0
  /** Var han är om en stund, om han fortsätter. Han går inte in i en vägg. */
  #sedan(m: Vector3, t: number, ut: Vector3) {
    ut.copy(m)
    if (!t) return ut
    const f = this.#far, u = min(1, this.tomt.fri(m.x, m.y - 0.3, m.z, m.x + f.x * t, m.y - 0.3 + max(0, f.y) * t, m.z + f.z * t))
    return ut.addScaledVector(f, t * max(0, u < 1 ? u - 0.1 : 1))
  }

  /** Bästa hållet att se honom från, helst nära `v`. Vägen dit räknas också: den ska inte gå in bakom något. */
  valj(m: Vector3, v: number, r: number, over: number, nu: number | null = null) {
    const n = RIKTNINGAR, pris = new Array<number>(n).fill(0), narmast = new Array<number>(n).fill(0), s = this.#p.clone(), steg = (2 * PI) / n
    // Helst utifrån, med huset bakom honom: därifrån syns han vart han än går, och på ett varv runt huset går kameran bara ett varv
    const ut = this.tomt.ut(this.#sedan(m, 1, s))
    for (let i = 0; i < n; i++) pris[i] += (PRIS.inne * ut.vikt * (1 - this.#valt) * (1 - cos(v + i * steg - ut.v))) / 2
    for (const [t, vikt] of SEDAN) { this.#sedan(m, t, s); for (let i = 0; i < n; i++) { const c = this.#lyftFor(s, v + i * steg, r, over); pris[i] += c * vikt; if (t < 1) narmast[i] = max(narmast[i], c) } }
    let bast = v, minst = Infinity
    for (const at of [1, -1]) for (let k = at > 0 ? 0 : 1, vag = 0; k < n / 2; k++) {
      const i = (at * k + n) % n, w = v + at * k * steg
      vag = max(vag, narmast[i])
      // Den som redan är på väg åt ett håll ångrar sig inte för en småsak
      const c = pris[i] + PRIS.vag * k * steg + (k ? PRIS.byt : 0) + PRIS.bakom * vag + (nu === null ? 0 : PRIS.anger * min(1, abs(varv(w - nu))))
      if (c < minst) { minst = c; bast = w }
    }
    return bast
  }

  /** Ställer sig direkt. Svarar med riktningen. */
  borja(m: Vector3, v: number, r: number, over: number) {
    const w = this.valj(m, v, r, over)
    this.#lyftFor(m, w, r, over)
    this.#lyft = this.#vid; this.#nara = 1; this.#lyftfart = this.#narfart = this.#vrid = 0; this.#mal = w
    this.#forr.copy(m); this.#satt = true
    return varv(w)
  }
  /** Så långt är det kvar dit de här talen säger att kameran ska vara, och till punkten den ska se på. Det försvinner mjukt. */
  mjukt(plats: Vector3, mot: Vector3) { this.#rest.add(plats); this.bredvid.copy(mot) }

  /** En bild till. `ifred` = besökaren drar inte i bilden. Svarar med hur mycket kameran ska gå runt, radianer. */
  stega(dt: number, m: Vector3, v: number, r: number, over: number, ifred: boolean, driv: number) {
    if (dt <= 0) return 0
    const f = this.#p.subVectors(m, this.#forr).divideScalar(dt)
    this.#forr.copy(m)
    if (!this.#satt || f.length() > 12) f.set(0, 0, 0)
    this.#satt = true
    this.#far.lerp(f, 1 - exp(-dt * 3.5))
    this.#rest.multiplyScalar(exp(-dt * 3)); this.bredvid.multiplyScalar(exp(-dt * 3))
    this.#tanker -= dt
    if (!ifred) { this.#mal = null; this.#valt = 1 } else this.#valt *= exp(-dt / 14)
    if (ifred && this.#tanker <= 0) { this.#tanker = 0.2; this.#mal = this.valj(m, v, r, over, this.#mal) }
    const d = this.#mal === null ? 0 : varv(this.#mal - v), fort = max(FART[0], FART[1] * this.#skymd), vill = !ifred ? 0 : abs(d) > 0.06 ? MathUtils.clamp(d * 1.5, -fort, fort) : driv
    this.#vrid += (vill - this.#vrid) * (1 - exp(-dt * (ifred ? 3 : 12)))
    // Lyftet: det som behövs nu och strax, åt det håll kameran är på väg
    const s = this.#q2
    let lyft = 0, fri = 1, skymd = 0
    for (const t of STRAX) {
      const p = this.#lyftFor(this.#sedan(m, t, s), v + this.#vrid * t, r, over)
      if (p < 1.6) { lyft = max(lyft, this.#vid); continue }
      if (t > 0.5) continue
      // Inget lyft räcker: det som når längst, och närmare om det hjälper. Under ett tak är det inte högt upp
      let langst = 0, vid = 0
      for (const l of LYFT) { if (l && over + l > BRANTAST) break; const f = this.#ser(s, this.#plats(s, v + this.#vrid * t, r, over + l, this.#q3), 0); if (f > langst + 0.04) { langst = f; vid = l } }
      lyft = max(lyft, vid); fri = min(fri, max(NARMAST, langst - 0.08))
      if (!t) skymd = 1
    }
    this.#skymd += (skymd - this.#skymd) * (1 - exp(-dt * 2))
    // Ner och ut igen går det sakta, om det inte är just höjden som skymmer: under skärmtaket syns han bara från lågt håll
    const hogt = this.#ser(m, this.#plats(m, v, r * this.#nara, over + this.#lyft, s), 0) < 1
    ;[this.#lyft, this.#lyftfart] = fjader(this.#lyft, lyft, this.#lyftfart, hogt || lyft > this.#lyft ? 0.7 : 1.8, dt)
    ;[this.#nara, this.#narfart] = fjader(this.#nara, fri, this.#narfart, hogt || fri < this.#nara ? 0.9 : 2, dt)
    return this.#vrid * dt
  }
  #q2 = new Vector3(); #q3 = new Vector3()
  /** Var kameran står. */
  stall(m: Vector3, v: number, r: number, over: number, ut: Vector3) { return this.#plats(m, v, r * this.#nara, over + this.#lyft, ut).add(this.#rest) }
}
