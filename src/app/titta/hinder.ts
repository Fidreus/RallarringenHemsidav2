/** Håller kameran ovan marken och utanför hus, häckar och bilar. Allt i husramen, meter. */
import karta from '../../../data/karta.json'
import { tillHus66 } from '../../varld/plats'
import { BILAR, HACK, KLOTBUSKE, PLANTERING_68, type Rekt } from '../../varld/tomt'
import { MATT, takhojd } from '../../varld/hus/matt'
import { Vector3 } from 'three/webgpu'

const MARGINAL = 0.55
const f = MATT.frontespis, g = MATT.garage
/** Husets kroppar med takens höjd i varje punkt. */
const HUS: { r: Rekt; h(x: number, z: number): number }[] = [
  { r: { x0: 0, x1: MATT.bredd, z0: -MATT.djup, z1: 0 }, h: (_, z) => Math.min(takhojd(z), takhojd(-MATT.djup - z)) },
  { r: { x0: 0, x1: MATT.utbygg.bredd, z0: 0, z1: MATT.utbygg.djup }, h: (x) => f.nock - Math.abs(x - f.bredd / 2) * Math.tan((MATT.lutning * Math.PI) / 180) },
  { r: { x0: -g.bredd, x1: 0, z0: -g.langd, z1: 0 }, h: (_, z) => g.nock - Math.abs(z - g.nockZ) * Math.tan((g.lutning * Math.PI) / 180) }
]
/** Sådant som kameran lyfts över, med hur brant den stiger inför hindret. */
const LYFT: { r: Rekt; h: number; kant: number }[] = [
  { r: HACK, h: HACK.h + 0.5, kant: 1.4 },
  { r: PLANTERING_68, h: 2.3, kant: 1.2 },
  { r: { x0: KLOTBUSKE.x - 1, x1: KLOTBUSKE.x + 1, z0: KLOTBUSKE.z - 1, z1: KLOTBUSKE.z + 1 }, h: KLOTBUSKE.h + 0.35, kant: 0.9 },
  ...Object.values(BILAR).map(({ x, z }) => ({ r: { x0: x - 0.95, x1: x + 0.95, z0: z - 2.35, z1: z + 2.35 }, h: 1.85, kant: 0.8 }))
]
/** Granarna finns bara i julläget. */
const GRANAR: typeof LYFT = [
  { r: { x0: 7.9, x1: 8.7, z0: 4.2, z1: 5 }, h: 3.1, kant: 0.9 },
  { r: { x0: 7.8, x1: 10.2, z0: 17.8, z1: 20.2 }, h: 7.9, kant: 0.8 }
]
/** Grannhusen efter kartans konturer, som följer takens kanter. Nr 66 med garage finns i HUS. */
const GRANNHUS = karta.byggnader.filter((b) => b.nr !== 66 && b.horTill !== 66).map((b) => {
  const k = b.kontur.map(([x, z]) => { const p = tillHus66(new Vector3(x, 0, z)); return [p.x, p.z] as const })
  const x = k.map((p) => p[0]), z = k.map((p) => p[1])
  return { k, r: { x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) }, h: b.slag === 'house' ? 8.1 : 4.6 }
}).filter(({ r }) => Math.hypot(r.x0 + r.x1, r.z0 + r.z1) < 180)
const GRANNKANT = 3.8
/** Så långt punkten man tittar på får flyttas. */
const MOT = { x0: -8, x1: 14, y0: 0.2, y1: 5.5, z0: 0.35, z1: 14 }
export const LAGST = 0.55

const klam = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const avstand = (r: Rekt, x: number, z: number) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1))

/** Avstånd till en kontur, noll inuti. */
function tillKontur(k: (readonly [number, number])[], x: number, z: number) {
  let inne = false, minst = Infinity
  for (let i = 0, j = k.length - 1; i < k.length; j = i++) {
    const [ax, az] = k[j], dx = k[i][0] - ax, dz = k[i][1] - az
    if (az > z !== az + dz > z && x < (dx * (z - az)) / dz + ax) inne = !inne
    const t = klam(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1)
    minst = Math.min(minst, Math.hypot(x - ax - t * dx, z - az - t * dz))
  }
  return inne ? 0 : minst
}

export function begransaMal(p: Vector3) {
  p.set(klam(p.x, MOT.x0, MOT.x1), klam(p.y, MOT.y0, MOT.y1), klam(p.z, MOT.z0, MOT.z1))
  return p
}

/** Flyttar en kamerapunkt kortaste vägen till tillåten plats. */
export function begransaKamera(p: Vector3, jul: boolean) {
  let golv = LAGST
  const lyft = (d: number, h: number, kant: number) => { if (d < kant) { const t = 1 - d / kant; golv = Math.max(golv, h * t * t * (3 - 2 * t)) } }
  for (const l of jul ? [...LYFT, ...GRANAR] : LYFT) lyft(avstand(l.r, p.x, p.z), l.h, l.kant)
  for (const b of GRANNHUS) if (avstand(b.r, p.x, p.z) < GRANNKANT) lyft(tillKontur(b.k, p.x, p.z), b.h, GRANNKANT)
  p.y = Math.max(p.y, golv)
  // Huset: glid ut genom närmaste vägg mot tomten, eller upp genom taket.
  for (let varv = 0; varv < 2; varv++) for (const { r, h } of HUS) {
    const inne = p.x > r.x0 - MARGINAL && p.x < r.x1 + MARGINAL && p.z > r.z0 - MARGINAL && p.z < r.z1 + MARGINAL
    if (!inne) continue
    const upp = h(klam(p.x, r.x0, r.x1), klam(p.z, r.z0, r.z1)) + MARGINAL - p.y
    if (upp <= 0) continue
    const ut = r.z1 + MARGINAL - p.z, norr = r.x1 + MARGINAL - p.x, soder = p.x - r.x0 + MARGINAL
    const minst = Math.min(upp, ut, norr, soder)
    if (minst === upp) p.y += upp
    else if (minst === ut) p.z += ut
    else if (minst === norr) p.x += norr
    else p.x -= soder
  }
  return p
}
