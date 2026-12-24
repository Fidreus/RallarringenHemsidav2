/**
 * Blicken på en nisse som busar, i "Livet på gatan" (smyg.ts) och för den som följer nissarna (folj.ts). Den som tänder springer och gömmer sig innan det
 * smäller, så den som bara följer nissen ser aldrig raketen. Här går blicken till platsen där det tänds, följer med upp eller åt sidan med det som far iväg,
 * och kommer tillbaka till dem som hoppar av glädje.
 */
import { MathUtils, Vector3 } from 'three/webgpu'
import { hojd } from '../../varld/gata/hojd'
import type { Foljbar } from '../../varld/liv/typer'

type P = { x: number; y: number; z: number }
type Bus = NonNullable<ReturnType<NonNullable<Foljbar['buset']>>>
/** Så nära platsen är nissen när kameran bryr sig om den i stället, meter: börjar och helt. */
const NARA = [7.5, 2.5] as const
/** Så länge efter smällen ser kameran kvar uppåt, sekunder, och så länge är platsen viktigare än nissen. */
const KVAR = 1.15, PLATS = 1.6
/** Blicken lyfts högst så här mycket, radianer, och det som far upp hålls så stor del av bildvinkeln ovanför bildens mitt. */
const HOGST = 1.2, OVANFOR = 0.24
/** Så långt bort är något som far längs marken värt att vrida sig efter, meter. */
const UT = 13

/** En rad smällare är två och en halv meter lång, och nissen tänder i andra änden (liv/nissar/bus.ts): mitten är halvvägs. */
const RADEN = 1.26
export const mitten = (b: Bus) => { const l = b.sort === 'rad' ? RADEN : 0; return { x: b.x + Math.sin(b.rikt) * l, z: b.z + Math.cos(b.rikt) * l } }

const mjukt = (nu: number, mal: number, fart: number, tid: number, dt: number): [number, number] => { const w = 2 / tid, e = Math.exp(-w * dt), d = nu - mal, t = (fart + w * d) * dt; return [mal + (d + t) * e, (fart - w * t) * e] }

/** Far den upp i luften, eller längs marken? */
export const farUpp = (b: Bus) => b.sort === 'raket' || b.sort === 'hjarta' || (b.sort === 'sned' && b.rak)
/** Sekunder tills det smäller. En kamera som inte hinner dit före kan lika gärna titta på något annat. */
export const tillSmallen = (b: Bus) => (b.fas === 'jubel' || b.fas === 'avbrutet' ? -1 : b.fas === 'flyger' ? 0 : b.fas === 'stubin' ? b.stubin + b.extra - b.t : b.fas === 'tander' ? 4 : 6)

export class Busblick {
  /** Den som bett om lugn: ingen blick som far upp i himlen. */
  stilla = false
  /** Punkten kameran rättar sig efter: nissen, platsen, eller något däremellan. */
  readonly punkt = { x: 0, y: 0, z: 0, yaw: 0 }
  /** Så långt från punkten den ser: följer med det som far längs marken. */
  readonly ut = new Vector3()
  /** Så mycket ska blicken lyftas, radianer. */
  upp = 0
  /** Det som är på gång, tills blicken har släppt det. */
  bus: Bus | null = null
  /** Så mycket platsen betyder, 0 till 1. */
  vikt = 0
  /** Står kameran redan vid platsen och väntar på dem? */
  #dar = false
  #fart = 0
  #uppfart = 0
  #far = new Vector3()
  #dit = new Vector3()

  /** Är blicken på väg någonstans? Då får kameran inte åka vidare, för det blir ett ryck. */
  get ror() { return Math.abs(this.#uppfart) > 0.03 || Math.abs(this.upp) > 0.05 || this.#far.length() > 0.25 }

  /** Börjar om med den som visas härnäst. `genast` = är det redan på gång ser kameran på platsen från början. */
  borja(f: Foljbar, genast: boolean) {
    this.bus = f.buset?.() ?? null
    this.#dar = genast && !!this.bus && tillSmallen(this.bus) >= 0
    this.vikt = this.#dar ? 1 : 0
    this.#fart = this.upp = this.#uppfart = 0
    this.ut.set(0, 0, 0); this.#far.set(0, 0, 0)
    this.#punkten(f)
  }
  #vill(f: Foljbar) {
    const b = this.bus
    if (!b || f.buset?.() !== b || b.fas === 'avbrutet' || (b.fas === 'jubel' && b.t > (b.sort === 'snopuff' ? 9 : PLATS))) return 0
    const l = Math.hypot(f.plats.x - b.x, f.plats.z - b.z)
    // Är det en kompis som tänder långt bort stannar blicken hos den som visas: dit är det för långt, och ofta ett hus emellan
    return b.fas === 'dit' && !this.#dar ? Math.max(this.vikt, 1 - MathUtils.smoothstep(l, NARA[1], NARA[0])) : this.#dar || this.vikt > 0.02 || l < 12 ? 1 : 0
  }
  #punkten(f: Foljbar) {
    const { punkt: p, bus: b, vikt: u } = this, o = f.plats
    p.x = o.x; p.y = o.y; p.z = o.z; p.yaw = o.yaw
    if (b && u > 1e-3) { const m = mitten(b); p.x += (m.x - o.x) * u; p.z += (m.z - o.z) * u; p.y += (hojd(m.x, m.z) + 0.5 - o.y) * u }
  }
  /** `lut` = så mycket kameran lutar utan lyftet, och `fov` bildvinkeln, radianer. `far` = får blicken lyftas? Inte medan besökaren själv drar. */
  stega(dt: number, f: Foljbar, k: P, lut: number, fov: number, far = true) {
    const nytt = f.buset?.() ?? null
    // Ett nytt bus får vänta tills blicken har släppt det förra
    if (nytt !== this.bus && this.vikt < 0.003 && Math.abs(this.upp) < 0.02) { this.bus = nytt; this.#dar = false; this.vikt = this.#fart = 0 }
    const b = this.bus, vill = this.#vill(f), iVag = !!b && f.buset?.() === b && (b.fas === 'flyger' || (b.fas === 'jubel' && b.t < KVAR))
    // Är det långt mellan nissen och platsen (en kompis kan ha hunnit före) får det ta tid att flytta sig dit
    const langt = b ? Math.max(0, Math.hypot(f.plats.x - b.x, f.plats.z - b.z) - 5) : 0
    ;[this.vikt, this.#fart] = mjukt(this.vikt, vill, this.#fart, 0.9 + 0.18 * Math.min(8, langt), dt)
    // Upp efter raketen. Den är snabbare än blicken i början, men de är uppe samtidigt
    const upp = iVag && far && !this.stilla && farUpp(b) ? MathUtils.clamp(Math.atan2(b.syn.y - k.y, Math.hypot(b.syn.x - k.x, b.syn.z - k.z)) - fov * OVANFOR, lut, HOGST) - lut : 0
    ;[this.upp, this.#uppfart] = mjukt(this.upp, upp, this.#uppfart, upp ? Math.min(0.6, 0.62 * fov) : 0.9, dt) // snabbare när utsnittet är snävt
    // Åt sidan efter den som har vält
    const d = this.#dit.set(0, 0, 0)
    if (far && b && b.sort === 'sned' && !b.rak && this.vikt > 0.5 && (iVag || (b.fas === 'jubel' && b.t < PLATS))) { d.set(b.syn.x - b.x, MathUtils.clamp(b.syn.y - hojd(b.x, b.z) - 0.5, -2, 2), b.syn.z - b.z); d.multiplyScalar(0.75 * Math.min(1, UT / (d.length() || 1))) }
    for (const a of ['x', 'y', 'z'] as const) [this.ut[a], this.#far[a]] = mjukt(this.ut[a], d[a], this.#far[a], d.lengthSq() ? 0.6 : 1.3, dt) // lugnt tillbaka
    this.#punkten(f)
  }
}
