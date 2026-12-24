/**
 * Åkturerna: kameran åker själv genom området tills besökaren tar över. Alla är slingor som går runt, i världen, höjder i meter över marken.
 * Farten sänks där blicken vrids mycket, så att ingen kurva känns snabb.
 */
import { CatmullRomCurve3, Vector3 } from 'three/webgpu'
import karta from '../../../data/gatukarta.json'
import { grundhojd } from '../../varld/gata/hojd'
import { tillVarld } from '../../varld/plats'

export type TurId = 'hela' | 'langs' | 'taken' | 'granen'
type P3 = readonly [number, number, number]
interface Slinga {
  /** Meter per sekund, som mest. */
  fart: number
  /** Kamerans väg, ett varv. */
  kam: P3[]
  /** Det kameran ser på: en egen kurva, eller räknat ur läget s meter in på vägen. */
  mot: P3[] | ((s: number, vag: (s: number, ut: Vector3) => Vector3, ut: Vector3, langd: number) => Vector3)
}

/** Första punkten i turen över hela gatan: från nordost, med gatan rakt in i bilden. */
export const HELA: { fran: P3; mot: P3 } = { fran: [104, 58, -168], mot: [-16, 0.2, -8] }
const HELATUREN: readonly (readonly [P3, P3])[] = [
  [HELA.fran, HELA.mot],
  [[62, 44, -112], [-34, 0, 14]],
  [[28, 36, -50], [-58, 1, 36]],
  [[-2, 33, 14], [-68, 1, 70]],
  // Runt den södra änden, med blicken kvar på husen där
  [[2, 40, 90], [-78, 1, 96]],
  [[-44, 40, 150], [-74, 1, 96]],
  [[-104, 44, 164], [-66, 1, 86]],
  [[-140, 46, 108], [-52, 1, 50]],
  // Tillbaka på västra sidan
  [[-134, 43, 34], [-36, 1, 0]],
  [[-114, 44, -54], [-8, 1, -36]],
  [[-58, 49, -134], [20, 1, -56]],
  [[26, 55, -182], [24, 1, -62]]
]

/** Rundar hörnen på en sluten linje, `hornet` meter åt varje håll, och ger jämnt fördelade punkter. */
function runda(p: readonly (readonly number[])[], hornet: number, steg: number): [number, number][] {
  const n = p.length, langd = (a: readonly number[], b: readonly number[]) => Math.hypot(b[0] - a[0], b[1] - a[1]), q: [number, number][] = []
  p.forEach((h, i) => {
    const a = p[(i + n - 1) % n], b = p[(i + 1) % n], la = langd(h, a), lb = langd(h, b), da = Math.min(hornet, la / 2) / la, db = Math.min(hornet, lb / 2) / lb
    const x0 = h[0] + (a[0] - h[0]) * da, z0 = h[1] + (a[1] - h[1]) * da, x1 = h[0] + (b[0] - h[0]) * db, z1 = h[1] + (b[1] - h[1]) * db
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; q.push([u * u * x0 + 2 * u * t * h[0] + t * t * x1, u * u * z0 + 2 * u * t * h[1] + t * t * z1]) }
  })
  const helt = q.reduce((l, a, k) => l + langd(a, q[(k + 1) % q.length]), 0), antal = Math.round(helt / steg), ut: [number, number][] = []
  let kvar = 0
  q.forEach((a, k) => {
    const b = q[(k + 1) % q.length], l = langd(a, b)
    for (; kvar < l && ut.length < antal; kvar += helt / antal) ut.push([a[0] + ((b[0] - a[0]) * kvar) / l, a[1] + ((b[1] - a[1]) * kvar) / l])
    kvar -= l
  })
  return ut
}
/** Ringen: från hörnet vid grönytan, runt och tillbaka. */
const RINGEN = karta.vagar[0].slice(0, 8)
/** Husen som åkturen över taken passerar, i ordning runt gatan. */
const TAKEN = [70, 8, 10, 12, 14, 16, 18, 20, 22, 24, 42, 44, 46, 48, 50, 56, 58, 60, 62, 64, 66, 68]
const GRANEN = (() => { const g = tillVarld(9, 0, 19); return [g.x, g.z] as const })()
const varv = (n: number, f: (v: number) => P3) => Array.from({ length: n }, (_, i) => f((i / n) * 2 * Math.PI))

const SLINGOR: Record<TurId, () => Slinga> = {
  hela: () => ({ fart: 4.6, kam: HELATUREN.map((p) => p[0]), mot: HELATUREN.map((p) => p[1]) }),
  // Strax över bilarna, mitt på gatan. Blicken följer vägen och går sakta från husen på ena sidan till dem på den andra
  langs: () => {
    const p = runda(RINGEN, 11, 1), n = p.length, helt: number[] = []
    p.forEach((a, i) => { const b = p[(i + 1) % n], v = Math.atan2(b[0] - a[0], b[1] - a[1]), f = helt[i - 1] ?? v; helt.push(f + Math.atan2(Math.sin(v - f), Math.cos(v - f))) })
    const sista = Math.atan2(Math.sin(helt[0] - helt[n - 1]), Math.cos(helt[0] - helt[n - 1])), runt = helt[n - 1] + sista - helt[0], vid = (i: number) => helt[((i % n) + n) % n] + Math.floor(i / n) * runt
    // Medlet av vägens riktning, från strax bakom till en bit framför: mjukt även i den skarpa kröken vid grönytan
    const blick = p.map((_, i) => { let v = 0, vikt = 0; for (let k = -9; k <= 21; k++) { const w = 1 - ((k - 6) / 16) ** 2; v += vid(i + k) * w; vikt += w } return v / vikt })
    return {
      fart: 3.6, kam: p.filter((_, i) => i % 4 === 0).map(([x, z]) => [x, 3.7, z] as P3),
      mot(s, vag, ut, langd) {
        const u = (((s / langd) % 1) + 1) % 1 * n, i = Math.floor(u) % n, d = u - Math.floor(u), b = i + 1 < n ? blick[i + 1] : blick[0] + runt, v = blick[i] * (1 - d) + b * d + 0.33 * Math.sin((s * 10 * Math.PI) / langd), a = vag(s, ut)
        return ut.set(a.x + 15 * Math.sin(v), 2.1, a.z + 15 * Math.cos(v))
      }
    }
  },
  taken: () => ({
    fart: 5.6, kam: runda(TAKEN.map((nr) => karta.hus.find((h) => h.nr === nr)!.text), 12, 9).map(([x, z]) => [x, 15, z]),
    mot(s, vag, ut) { const a = vag(s + 20, ut), ax = a.x, az = a.z, b = vag(s + 36, ut); return ut.set((ax + b.x) / 2, 2.5, (az + b.z) / 2) }
  }),
  granen: () => ({
    fart: 1.7, kam: varv(16, (v) => [GRANEN[0] + 11.5 * Math.cos(v), 3.1 + 1.1 * Math.sin(v * 2), GRANEN[1] + 11.5 * Math.sin(v)]),
    mot: (_s, _vag, ut) => ut.set(GRANEN[0], 3.7, GRANEN[1])
  })
}
const MJUKSTART = 4
/** Så snabbt får blicken vridas, radianer per sekund. */
const VRID = 0.16
const PROVPUNKTER = 480

export class Tur {
  #kam: CatmullRomCurve3
  #mot: (s: number, ut: Vector3) => Vector3
  /** Farten i jämnt fördelade punkter längs vägen. */
  #farter: Float32Array
  readonly langd: number
  #s = 0
  #tid = 0

  constructor(readonly id: TurId) {
    const l = SLINGOR[id](), kurva = (p: P3[]) => { const c = new CatmullRomCurve3(p.map((q) => new Vector3(...q)), true, 'centripetal'); c.arcLengthDivisions = p.length * 12; return c }
    const kam = (this.#kam = kurva(l.kam)), langd = (this.langd = kam.getLength())
    const varv = (s: number) => { const u = (s / langd) % 1; return u < 0 ? u + 1 : u }
    if (typeof l.mot === 'function') { const rakna = l.mot, vag = (s: number, ut: Vector3) => kam.getPointAt(varv(s), ut); this.#mot = (s, ut) => rakna(s, vag, ut, langd) }
    else { const m = kurva(l.mot); this.#mot = (s, ut) => m.getPoint(kam.getUtoTmapping(varv(s), 0), ut) }
    // Hur snabbt blicken vrids per meter ger hur fort det får gå. Jämnas ut så att farten ändras sakta
    const n = PROVPUNKTER, a = new Vector3(), b = new Vector3(), vinklar = Array.from({ length: n }, (_, i) => { this.#ge((i / n) * langd, a, b); return Math.atan2(b.x - a.x, b.z - a.z) })
    const ra = vinklar.map((v, i) => { const d = vinklar[(i + 1) % n] - v; return Math.min(l.fart, VRID / (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) / (langd / n) + 1e-6)) })
    const bred = Math.max(2, Math.round((3 * l.fart * n) / langd)), lagst = ra.map((_, i) => { let m = Infinity; for (let k = -bred; k <= bred; k++) m = Math.min(m, ra[(i + k + n) % n]); return m })
    this.#farter = Float32Array.from(lagst.map((_, i) => { let m = 0; for (let k = -bred; k <= bred; k++) m += lagst[(i + k + n) % n]; return m / (2 * bred + 1) }))
  }

  #ge(s: number, fran: Vector3, mot: Vector3) {
    const u = (s / this.langd) % 1
    this.#kam.getPointAt(u < 0 ? u + 1 : u, fran)
    this.#mot(s, mot)
    // Grunden utan vallen: annars guppar kameran när den flyger över den
    fran.y += grundhojd(fran.x, fran.z)
    mot.y += grundhojd(mot.x, mot.z)
  }
  /** Från början av slingan, eller `u` varv in på den. */
  borja(u = 0) { this.#s = u * this.langd; this.#tid = 0 }
  /** Farten just nu, meter per sekund. */
  get fart() { const n = PROVPUNKTER, v = (((this.#s / this.langd) % 1) + 1) % 1 * n, i = Math.floor(v) % n, a = v - Math.floor(v); return this.#farter[i] * (1 - a) + this.#farter[(i + 1) % n] * a }
  /** Flyttar fram kameran. Den sätter sig långsamt i rörelse. */
  stega(dt: number, fran: Vector3, mot: Vector3) {
    this.#tid += dt
    const t = Math.min(1, this.#tid / MJUKSTART)
    this.#s = (this.#s + dt * this.fart * t * t * (3 - 2 * t)) % this.langd
    this.#ge(this.#s, fran, mot)
  }
  /** Var turen är just nu, för den som ska tillbaka till den. Sedan sätter den sig i rörelse mjukt igen. */
  nu(fran: Vector3, mot: Vector3) { this.#tid = 0; this.#ge(this.#s, fran, mot) }
  /** Ställer kameran u varv in på slingan, 0 till 1. */
  till(u: number, fran: Vector3, mot: Vector3) {
    this.#s = (u % 1) * this.langd
    this.#ge(this.#s, fran, mot)
  }
}

const klara = new Map<TurId, Tur>()
export function tur(id: TurId): Tur {
  let t = klara.get(id)
  if (!t) klara.set(id, (t = new Tur(id)))
  return t
}
