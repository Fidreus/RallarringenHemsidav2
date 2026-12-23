/** Hinder för kameran och spelet: allt fast som gatuprylarna ställer ut, som rektanglar och cirklar i världens plan. Ren räkning utan three. */
import { BAGAR, BREVLADOR, CYKLAR, FLAGGSTANG, GATUSKYLTAR, GUNGA, KARL, KLATTER, KRUKOR, LEKSTUGA, LYKTOR, MOBLER, MURAR, SKAP, STAKET, STENAR, STUDSMATTOR, TAVLA, TRADSKYDD, TUNNA, VAXTHUS, ODLING, type Mobel } from './lista'

export type Hinderslag = 'lykta' | 'staket' | 'mur' | 'sten' | 'brevlada' | 'skap' | 'skylt' | 'flaggstang' | 'mobel' | 'kruka' | 'cykel'
/** x, z = mitten, l = längd i riktningen v (vinkeln från x mot z), b = bredd, h = höjd över marken, allt i meter. */
export interface Rekthinder { form: 'rekt'; slag: Hinderslag; x: number; z: number; l: number; b: number; v: number; h: number }
export interface Cirkelhinder { form: 'cirkel'; slag: Hinderslag; x: number; z: number; r: number; h: number }
export type Hinder = Rekthinder | Cirkelhinder

const rekt = (slag: Hinderslag, x: number, z: number, l: number, b: number, v: number, h: number): Rekthinder => ({ form: 'rekt', slag, x, z, l, b, v, h })
const cirkel = (slag: Hinderslag, x: number, z: number, r: number, h: number): Cirkelhinder => ({ form: 'cirkel', slag, x, z, r, h })
const linje = (slag: Hinderslag, L: number[][], b: number, h: number) => L.slice(1).map((q, k) => { const p = L[k], dx = q[0] - p[0], dz = q[1] - p[1]; return rekt(slag, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.hypot(dx, dz) + b, b, Math.atan2(dz, dx), h) })
const MOBELMATT: Record<Mobel['slag'], [number, number]> = { attkant: [1.2, 0.75], cafe: [0.95, 0.9], matbord: [1.2, 0.9], solstol: [0.45, 0.95], bank: [0.62, 0.9] }

export const HINDER: readonly Hinder[] = [
  ...LYKTOR.map((l) => cirkel('lykta', l.x, l.z, 0.13, l.h)),
  ...STAKET.flatMap((s) => linje('staket', s.linje, 0.16, s.hojd)), ...MURAR.flatMap((m) => linje('mur', m.linje, m.bredd, m.hojd)),
  ...STENAR.map((s) => cirkel('sten', s.x, s.z, s.r, s.h)),
  ...BREVLADOR.map((b) => cirkel('brevlada', b.x, b.z, 0.22, b.stil === 'stolpe' ? 1.4 : 1.15)),
  ...SKAP.map((s) => rekt('skap', s.x, s.z, s.b, s.d, Math.atan2(-s.n[0], s.n[1]), s.h)),
  ...GATUSKYLTAR.map((g) => cirkel('skylt', g.x, g.z, 0.12, 2.6)), ...BAGAR.map((g) => cirkel('skylt', g.x, g.z, 0.22, 1.3)), ...linje('skylt', [TAVLA.a, TAVLA.b], 0.12, TAVLA.h + TAVLA.over),
  cirkel('flaggstang', FLAGGSTANG.x, FLAGGSTANG.z, 0.2, FLAGGSTANG.h),
  ...MOBLER.map((m) => cirkel('mobel', m.x, m.z, ...MOBELMATT[m.slag])), ...STUDSMATTOR.map((s) => cirkel('mobel', s.x, s.z, s.r, s.stolpar ? 2.5 : 0.9)), rekt('mobel', LEKSTUGA.x, LEKSTUGA.z, 2, 2.5, -LEKSTUGA.v, 2.3), cirkel('mobel', GUNGA.x, GUNGA.z, 1.1, 1.9),
  // Dammen bakom nr 64, så att ingen går på vattnet, och det som står i trädgårdarna intill
  cirkel('mobel', -90.3, 7.1, 4.2, 0.3), rekt('mobel', VAXTHUS.x, VAXTHUS.z, VAXTHUS.b, VAXTHUS.d, 0, VAXTHUS.nock), cirkel('mobel', KLATTER.x, KLATTER.z, 1.7, 2.1), ...ODLING.map((o) => rekt('mobel', o.x, o.z, o.b, o.d, -o.v, o.h)),
  ...TRADSKYDD.map(([x, z]) => cirkel('mobel', x, z, 0.42, 0.55)), cirkel('kruka', TUNNA.x, TUNNA.z, TUNNA.r, 0.8), ...KARL.map((k) => cirkel('mobel', k.x, k.z, 0.4, 1.05)),
  ...KRUKOR.map((k) => cirkel('kruka', k.x, k.z, k.r, k.h + 0.2)), ...CYKLAR.map((c) => rekt('cykel', c.x, c.z, 1.75, 0.5, c.v, 1.02))
]

/** Avståndet i planet från en punkt till hindrets kant, negativt innanför. */
export function tillHinder(h: Hinder, x: number, z: number): number {
  const dx = x - h.x, dz = z - h.z
  if (h.form === 'cirkel') return Math.hypot(dx, dz) - h.r
  const c = Math.cos(h.v), s = Math.sin(h.v), a = Math.abs(dx * c + dz * s) - h.l / 2, b = Math.abs(dz * c - dx * s) - h.b / 2
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0)
}
