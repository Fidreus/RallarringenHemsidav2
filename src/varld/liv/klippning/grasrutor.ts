/**
 * Rutnätet under gräset framför nr 12: när varje ruta blev klippt och åt vilket håll klipparen gick då. Ren räkning utan three, provas av verktyg/klippprov.mjs.
 * Gräset växer efter en egen klocka, som går sakta så länge rundan pågår och fort när den är klar. Så är de första raderna fortfarande korta när de sista
 * blir klara, och ändå är allt långt när nästa runda börjar.
 */
import type { P2 } from '../../gata/data'
import { klamp, sdPoly } from '../../triangel'
import { mjuk, ur12 } from '../vagar'
import { KLIPPARE, MATTA, type Klippning } from './matt'

/** Rutans sida i meter. */
export const RUTA = 0.08
/** Så många sekunder på växtklockan tar det från klippt till långt igen. */
export const VAXTTID = 230
/** Växtklockans fart medan rundan pågår och när den är klar. Efter så här många sekunders tystnad räknas den som klar i alla fall (börjar öka, i full fart). */
const SAKTA = 0.12, FORT = 2.15, TYST = [70, 90] as const
/** Mer lyft än så här (radianer) når kniven inte gräset. */
const LYFT = 0.05
/** Så fort rör den sig aldrig, meter per sekund: längre på en bild är ett hopp, och då blir det ingen rand emellan. */
const HOPPFART = 2
/** Kommer den tillbaka till en ruta efter så här många sekunder är det en ny rad. */
const NYRAD = 1.5
/** Kniven tar en aning utanför sig själv, så att två rader kant i kant inte lämnar en strimma. */
const RADIE = KLIPPARE.knivar + 0.012
const ALDRIG = -1e9
/** Växten räknas när så här många sekunder har gått på växtklockan. Som mest ändras den då mindre än ett steg av 255: fyra gånger i sekunden när det växer fort, och var fjärde sekund medan rundan pågår. */
const VAXSTEG = 0.5
/** Där går kanten mellan långt och klippt, i andelen som kniven tog av rutan. Materialen skärper den på samma sätt. */
export const KANT = [0.35, 0.65] as const

const [OX, OZ] = ur12(0, 0), [AX, AZ] = ur12(1, 0), [BX, BZ] = ur12(0, 1), EX: P2 = [AX - OX, AZ - OZ], EZ: P2 = [BX - OX, BZ - OZ]
/** Från världen till ramen för nr 12. Vända: ur12. */
export const tillMattan = (x: number, z: number): P2 => [(x - OX) * EX[0] + (z - OZ) * EX[1], (x - OX) * EZ[0] + (z - OZ) * EZ[1]]
/** Mattans rektangel i ramen, och en ruta till runt om. */
export const RAMEN = (() => { const X = MATTA.map((p) => p[0]), Z = MATTA.map((p) => p[1]); return { x0: Math.min(...X) - RUTA, z0: Math.min(...Z) - RUTA, x1: Math.max(...X) + RUTA, z1: Math.max(...Z) + RUTA } })()
/** Meter in från gräsmattans kant, negativt utanför. I ramen för nr 12. */
export const innanfor = (X: number, Z: number) => -sdPoly(X, Z, MATTA)
/** Ligger punkten på mattan? Världskoordinater. */
export function paMattan(x: number, z: number) {
  const [X, Z] = tillMattan(x, z)
  return X > RAMEN.x0 && X < RAMEN.x1 && Z > RAMEN.z0 && Z < RAMEN.z1 && innanfor(X, Z) > 0
}
/** 0 = nyklippt, 1 = långt, efter t sekunder på växtklockan. */
export const vaxt = (t: number) => mjuk(t / VAXTTID)

export class Rutnat {
  readonly nx = Math.ceil((RAMEN.x1 - RAMEN.x0) / RUTA); readonly nz = Math.ceil((RAMEN.z1 - RAMEN.z0) / RUTA)
  /** Fyra bitar per ruta: hur nyklippt den är (255 = nyss), klipparens riktning i världen (x och z, 128 = ingen) och hur stor del av rutan som kniven tog. */
  readonly data = new Uint8Array(this.nx * this.nz * 4)
  /** Växtklockan i sekunder. */
  klocka = 0
  /** Sant medan en hel runda läggs på en gång: då räknas växten först efteråt. */
  spolar = false
  #tid = 0
  #tyst = 99
  /** Växtklockan när växten räknades sist. */
  #vaxt = 0
  // Så såg det ut vid förra bilden
  #fx = 0; #fz = 0; #skar = false
  readonly #nar = new Float64Array(this.nx * this.nz); readonly #del = new Float32Array(this.nx * this.nz)
  readonly #rx = new Float32Array(this.nx * this.nz); readonly #rz = new Float32Array(this.nx * this.nz)
  // Raden som klipps nu: när rutan senast fick besök, hur mycket den raden har tagit och riktningen innan
  readonly #sist = new Float64Array(this.nx * this.nz); readonly #rad = new Float32Array(this.nx * this.nz)
  readonly #bx = new Float32Array(this.nx * this.nz); readonly #bz = new Float32Array(this.nx * this.nz)
  constructor() { this.borja() }
  /** Tog kniven i gräset vid förra steget? */
  get skar() { return this.#skar }

  /** Allt är långt. */
  borja() {
    this.#nar.fill(ALDRIG); this.#sist.fill(ALDRIG)
    for (const a of [this.#del, this.#rx, this.#rz, this.#rad]) a.fill(0)
    for (let i = 0; i < this.data.length; i += 4) { this.data[i] = this.data[i + 3] = 0; this.data[i + 1] = this.data[i + 2] = 128 }
    this.klocka = this.#tid = this.#vaxt = 0; this.#tyst = 99; this.#skar = false
  }
  /** Klipparen har flyttat sig: klipp det den gick över och låt resten växa. `klar` = rundan är slut. Sant om `data` ändrades. */
  stega(dt: number, k: Readonly<Klippning>, klar = false): boolean {
    const gar = k.syns && k.gar > 0.5, skar = gar && Math.abs(k.tipp) < LYFT
    this.#tid += dt
    this.#tyst = gar ? 0 : this.#tyst + dt
    const v = klar ? klamp(this.#tyst / 4) : klamp((this.#tyst - TYST[0]) / (TYST[1] - TYST[0]))
    this.klocka += dt * (SAKTA + (FORT - SAKTA) * v)
    let andrat = false
    if (skar) {
      const dx = k.x - this.#fx, dz = k.z - this.#fz, l = Math.hypot(dx, dz), hopp = !this.#skar || l > 0.1 + HOPPFART * dt, s = Math.sin(k.yaw), c = Math.cos(k.yaw), bak = !hopp && dx * s + dz * c < -0.001 ? -1 : 1
      andrat = this.#klipp(hopp ? k.x : this.#fx, hopp ? k.z : this.#fz, k.x, k.z, s * bak, c * bak)
    }
    this.#fx = k.x; this.#fz = k.z; this.#skar = skar
    // Växten syns inte från bild till bild
    if (this.klocka - this.#vaxt >= VAXSTEG && !this.spolar) { this.#vaxt = this.klocka; andrat = this.#vax() || andrat }
    return andrat
  }
  /** Så kort ritas gräset i en punkt i ramen just nu: 1 = nyklippt, 0 = långt. */
  kort(X: number, Z: number) {
    const i = Math.floor((X - RAMEN.x0) / RUTA), j = Math.floor((Z - RAMEN.z0) / RUTA), n = j * this.nx + i
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? 0 : mjuk((this.#del[n] - KANT[0]) / (KANT[1] - KANT[0])) * (1 - vaxt(this.klocka - this.#nar[n]))
  }
  /** Riktningen klipparen hade, i världen. */
  riktning(X: number, Z: number): P2 { const n = Math.floor((Z - RAMEN.z0) / RUTA) * this.nx + Math.floor((X - RAMEN.x0) / RUTA); return [this.#rx[n], this.#rz[n]] }

  #satt(i: number, v: number) { if (this.data[i] === v) return false; this.data[i] = v; return true }
  #nu(n: number) { return this.#del[n] * (1 - vaxt(this.klocka - this.#nar[n])) }
  #klipp(xa: number, za: number, xb: number, zb: number, rx: number, rz: number) {
    const [A, C] = tillMattan(xa, za), [B, D] = tillMattan(xb, zb), ex = B - A, ez = D - C, l2 = ex * ex + ez * ez, m = RADIE + 1.6 * RUTA, { nx, nz } = this; let andrat = false
    const i0 = Math.max(0, Math.floor((Math.min(A, B) - m - RAMEN.x0) / RUTA)), i1 = Math.min(nx - 1, Math.floor((Math.max(A, B) + m - RAMEN.x0) / RUTA)), j0 = Math.max(0, Math.floor((Math.min(C, D) - m - RAMEN.z0) / RUTA)), j1 = Math.min(nz - 1, Math.floor((Math.max(C, D) + m - RAMEN.z0) / RUTA))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const wx = RAMEN.x0 + (i + 0.5) * RUTA - A, wz = RAMEN.z0 + (j + 0.5) * RUTA - C, t = l2 > 0 ? klamp((wx * ex + wz * ez) / l2) : 0, ax = wx - ex * t, az = wz - ez * t, d = Math.sqrt(ax * ax + az * az) // hypot skräpar ner
      if (d > m) continue
      // Andelen faller över två rutor, så att bilden kan räkna fram en jämn kant snett genom rutnätet
      const n = j * nx + i, tog = klamp((RADIE - d) / (2 * RUTA) + 0.5)
      if (this.#tid - this.#sist[n] > NYRAD) { this.#rad[n] = 0; this.#bx[n] = this.#rx[n]; this.#bz[n] = this.#rz[n] }
      this.#sist[n] = this.#tid
      const o = n * 4
      if (tog > this.#rad[n]) {
        const w = klamp(tog * 2 - 0.5); this.#rad[n] = tog
        andrat = this.#satt(o + 1, 128 + Math.round((this.#rx[n] = this.#bx[n] * (1 - w) + rx * w) * 127)) || andrat; andrat = this.#satt(o + 2, 128 + Math.round((this.#rz[n] = this.#bz[n] * (1 - w) + rz * w) * 127)) || andrat
      }
      // Rutorna strax utanför får samma klocka, annars suddas kanten ut mellan en ny och en gammal ruta
      const forr = this.#nu(n)
      if (tog > 0 && tog >= forr - 0.02) { this.#del[n] = Math.max(tog, forr); this.#nar[n] = this.klocka; andrat = this.#satt(o, 255) || andrat; andrat = this.#satt(o + 3, Math.round(this.#del[n] * 255)) || andrat }
    }
    return andrat
  }
  #vax() {
    const { data } = this; let andrat = false
    for (let n = 0, o = 0; o < data.length; n++, o += 4) {
      if (!data[o]) continue
      const v = Math.round(255 * (1 - vaxt(this.klocka - this.#nar[n])))
      if (v !== data[o]) { data[o] = v; andrat = true }
    }
    return andrat
  }
}
