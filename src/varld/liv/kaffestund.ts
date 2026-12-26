/**
 * Kaffestunden framför 66, bara i Sommar: en man i stråhatt kommer ut med kaffe och cigarr, sätter sig i stolen vid bordet, njuter några minuter och går in igen.
 * Ren räkning utan three, som resten av regin. Allt räknas i ramen för 66 (X längs framsidan, Z ut mot gatan). Han är påhittad.
 * När han röker och dricker står i manniska/njutning.ts, och hur det ser ut i manniska/rorelse.ts.
 */
import { hojd } from '../gata/hojd'
import { STEG, STOLAR, UTEBORD } from '../tomt'
import { TAR_KOPPEN } from './manniska/njutning'
import type { Manus, Punkt, Varelse } from './regi'
import { klamp, Kurva, langd, mjuk, ur66, vinkel } from './vagar'

/** Det av regin som kaffestunden behöver men som ingen annan får röra. */
export interface Inre { notera(vad: string): void; hus(X: number, Z: number, r: number): Punkt; ga(v: Varelse, x: number, z: number, fart: number, yaw: number): Manus }

/** Så många meter bakåt han rör sig när han sätter sig, medan fötterna står still. */
export const STEGET = 0.42
/** Sekunder innan han kommer ut första gången, hur länge han sitter och hur länge han är inne, minst och mest. */
const FORSTA = [9, 15], SITTER = [210, 360], INNE = [200, 420]
/** Den närmaste stolen från dörren, och koppen på bordet: [åt vänster, uppåt, framåt] från stolens mitt. */
const STOL = STOLAR[0], KOPP: readonly [number, number, number] = [0.63, UTEBORD.h, 0.13]
/** Åt vilket håll 66 vetter, som i regi.ts. */
const UTE = 1.647
/** Mitt för dörren inne i hallen, på trappsteget, och på marken nedanför. */
const HALL: Pt = [4.93, -0.95], TROSKEL: Pt = [4.95, 0.35], NEDANFOR: Pt = [5.5, 1.95]
/** Så många meter framför stolen vänder han sig om innan han backar mot den. */
const VANDER = 0.72
type Pt = [number, number]

const mellan = (r: () => number, [a, b]: readonly number[]) => a + (b - a) * r()
/** Punkten så många meter framför stolens mitt. */
const framfor = (m: number) => ur66(STOL.x + Math.sin(STOL.rot) * m, STOL.z + Math.cos(STOL.rot) * m)
/** Höjden där han går mellan hallen och marken: trappsteget är jämnhögt med golvet. */
const niva = (Z: number) => STEG.h * (1 - mjuk((Z - 1.42) / 0.22))
const HUSET = ur66(0, 0), INAT = [-Math.sin(UTE), -Math.cos(UTE)]
/** Avståndet ut från väggen för en punkt i världen. */
const ut = (x: number, z: number) => -((x - HUSET[0]) * INAT[0] + (z - HUSET[1]) * INAT[1])

export class Kaffestund {
  /** Ytterdörren: 0 = stängd, 1 = öppen. */
  dorr = 0
  #oppna = false
  readonly #p = { x: 0, z: 0, rikt: 0, krok: 0 }
  constructor(private readonly v: Varelse, private readonly inre: Inre) {}

  /** Han är inne och dörren är stängd. */
  borja() { const v = this.v, [x, z] = ur66(...HALL); this.dorr = 0; this.#oppna = false; v.stall(x, z, UTE); v.syns = false; v.stilla = 'sta'; v.gang = 'ga'; v.mal = null; v.ror.stol = undefined }
  /** Under ett lopp är han inne. */
  lopp() { this.borja(); this.v.manus = null }
  stega(dt: number) { this.#tid += dt; this.dorr = klamp(this.dorr + (this.#oppna ? dt / 1.1 : -dt / 1.5)) }
  /** Tiden, så att den som räknas mer sällan när den är långt bort ändå går lika fort. */
  #tid = 0;

  *manus(): Manus {
    const { v, inre } = this, r = v.slump, yaw = vinkel(UTE + STOL.rot)
    v.gor = 'inne'
    yield mellan(r, FORSTA)
    for (;;) {
      // Ut genom dörren och ner från trappsteget
      const [hx, hz] = ur66(...HALL)
      v.stall(hx, hz, UTE); v.y = STEG.h + hojd(hx, hz); v.rakt = true; v.syns = true; v.stilla = 'sta'; v.gor = 'går ut'
      this.#oppna = true; inre.notera('kaffe går ut')
      yield () => this.dorr > 0.8
      yield* this.#folj([HALL, TROSKEL, [5.08, 1.05], NEDANFOR], 0.85, true)
      this.#oppna = false
      // Runt till stolen, vänder ryggen mot den och sätter sig
      const p = inre.hus(...i66(framfor(VANDER)), 0.3)
      yield* inre.ga(v, p.x, p.z, 0.95, yaw)
      if (!v.missade) {
        v.rakt = true; v.slutyaw = yaw
        yield () => v.slutyaw === null
        yield* this.#backa(framfor(STEGET), 0.9)
        v.ror.stol = { nere: 0, upp: false, kopp: KOPP }; v.stilla = 'njut'; v.gor = 'njuter'
        yield* this.#stolen(1); inre.notera('kaffe sätter sig')
        yield mellan(r, SITTER)
        v.ror.stol.upp = true
        yield TAR_KOPPEN
        yield* this.#stolen(0)
        v.stilla = 'sta'; v.gor = 'går in'
        yield 0.5
        yield* this.#backa(framfor(VANDER), 0.8)
        v.rakt = false
      }
      // In igen. Han öppnar när han är framme vid trappsteget
      v.gor = 'går in'
      const [nx, nz] = ur66(...NEDANFOR)
      yield* inre.ga(v, nx, nz, 0.95, vinkel(UTE + Math.PI + 0.35))
      v.rakt = true; this.#oppna = true
      yield () => this.dorr > 0.75
      yield* this.#folj([[v.x, v.z], ur66(5.08, 1.05), ur66(...TROSKEL), ur66(...HALL)], 0.85, false)
      this.#oppna = false; inre.notera('kaffe går in')
      yield () => this.dorr <= 0
      v.syns = false; v.gor = 'inne'
      yield mellan(r, INNE)
    }
  }

  /** Går längs en linje utan att leta väg: över tröskeln och trappsteget. */
  *#folj(l: readonly (readonly [number, number])[], fart: number, utat: boolean): Manus {
    const v = this.v, k = new Kurva((utat ? l.map(([X, Z]) => ur66(X, Z)) : l) as Pt[], 0.18), p = this.#p
    let s = 0, sist = this.#tid
    v.fard = () => {
      const dt = this.#tid - sist, f = v.ror.fart
      sist = this.#tid
      v.ror.fart = Math.min(fart, f + 2 * dt, Math.max(0.35, Math.sqrt(1.6 * Math.max(0, k.langd - s))))
      s += v.ror.fart * dt; k.punkt(s, p)
      v.x = p.x; v.z = p.z; v.slutyaw = vinkel(p.rikt); v.y = niva(ut(p.x, p.z)) + hojd(p.x, p.z)
      if (s < k.langd) return false
      if (utat) { v.y = null; v.rakt = false }
      return true
    }
    yield () => !v.fard
  }
  /** Rakt till en punkt nära stolen utan att vända sig, oftast baklänges. */
  *#backa([mx, mz]: readonly number[], sek: number): Manus {
    const v = this.v, x = v.x, z = v.z, l = langd(mx - x, mz - z), sida = (mx - x) * Math.sin(v.yaw) + (mz - z) * Math.cos(v.yaw) < 0 ? -1 : 1
    const borjan = this.#tid
    let t = 0, f = 0
    v.fard = () => {
      const dt = this.#tid - borjan - t, u = mjuk((t += dt) / sek)
      v.x = x + (mx - x) * u; v.z = z + (mz - z) * u
      if (dt > 0) v.ror.fart = (sida * l * (u - f)) / dt
      f = u
      if (t < sek) return false
      v.ror.fart = 0
      return true
    }
    yield () => !v.fard
  }
  /** Sätter sig (1) eller reser sig (0). Kroppen flyttas lika långt som fötterna i rorelse.ts, åt andra hållet. */
  *#stolen(till: 0 | 1): Manus {
    const v = this.v, sek = till ? 1.7 : 1.5, x = v.x, z = v.z, s = v.ror.stol!, [mx, mz] = framfor(till ? 0 : STEGET)
    const borjan = this.#tid
    v.ror.fart = 0
    v.fard = () => {
      const t = this.#tid - borjan, u = mjuk(t / sek)
      s.nere = till ? u : 1 - u; v.x = x + (mx - x) * u; v.z = z + (mz - z) * u
      return t >= sek
    }
    yield () => !v.fard
  }
}
/** En punkt i världen till ramen för 66. */
function i66([x, z]: readonly number[]): Pt { const e = ur66(1, 0), a = x - HUSET[0], b = z - HUSET[1]; return [a * (e[0] - HUSET[0]) + b * (e[1] - HUSET[1]), ut(x, z)] }
