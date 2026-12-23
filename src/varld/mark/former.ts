// Markens former i husramen: vägar, stenlagt, planteringar och hus som avståndsfunktioner (meter, negativt = innanför).
import karta from '../../../data/karta.json'
import { HUS66 } from '../plats'
import { GATA, GRAS, HACK, HUS64, HUS68, KLOTBUSKE, MURAR, RABATT, TRIANGEL, UPPFART_KANT, type Rekt } from '../tomt'

export type Pt = readonly [number, number]
export const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const mjuk = (a: number, b: number, v: number) => { const t = klamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }

const C = Math.cos(HUS66.rotY), S = Math.sin(HUS66.rotY)
/** Kartans världskoordinater -> husramen. */
export const kartaTillHus = (p: number[]): Pt => { const x = p[0] - HUS66.x, z = p[1] - HUS66.z; return [x * C - z * S, x * S + z * C] }

export const sdRekt = (x: number, z: number, r: Rekt, runt = 0) => {
  const dx = Math.abs(x - (r.x0 + r.x1) / 2) - (r.x1 - r.x0) / 2 + runt, dz = Math.abs(z - (r.z0 + r.z1) / 2) - (r.z1 - r.z0) / 2 + runt
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - runt
}
export function sdPoly(x: number, z: number, p: readonly Pt[]) {
  let d = Infinity, inne = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[i], [bx, bz] = p[j], ex = bx - ax, ez = bz - az, wx = x - ax, wz = z - az
    const t = klamp((wx * ex + wz * ez) / (ex * ex + ez * ez)), qx = wx - ex * t, qz = wz - ez * t
    d = Math.min(d, qx * qx + qz * qz)
    if (az > z !== bz > z && x < (ex * (z - az)) / ez + ax) inne = !inne
  }
  return inne ? -Math.sqrt(d) : Math.sqrt(d)
}
const sdSegment = (x: number, z: number, a: Pt, b: Pt) => {
  const ex = b[0] - a[0], ez = b[1] - a[1], t = klamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))
  return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t)
}
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }

// --- Vägar ---
type Bit = { a: Pt; b: Pt; w: number; gata: boolean; grupp: number }
const BREDD: Record<string, number> = { residential: 3, tertiary: 4, unclassified: 3, service: 2.2, cycleway: 1.5, path: 1.25, footway: 0.9, pedestrian: 2 }
const RACKVIDD = 230 // meter från nr 66 som tas med
const bitar: Bit[] = []
let grupp = 0 // raka partier i samma grupp slås ihop hårt, olika grupper med mjuka innerhörn
/** Rutnät så att avståndsfrågor bara tittar på det som finns i närheten. */
const RUTA = 12, nyckel = (i: number, j: number) => (i + 500) * 1000 + j + 500
function rutnat<T>(lada: (t: T) => [number, number, number, number]) {
  const m = new Map<number, T[]>()
  return {
    lagg(t: T) {
      const [x0, x1, z0, z1] = lada(t)
      for (let i = Math.floor(x0 / RUTA); i <= Math.floor(x1 / RUTA); i++) for (let j = Math.floor(z0 / RUTA); j <= Math.floor(z1 / RUTA); j++) {
        const k = nyckel(i, j), l = m.get(k)
        if (l) l.push(t)
        else m.set(k, [t])
      }
    },
    vid: (x: number, z: number) => m.get(nyckel(Math.floor(x / RUTA), Math.floor(z / RUTA)))
  }
}
const VAGRACKV = 6
const vagnat = rutnat<Bit>(({ a, b, w }) => { const m = w + VAGRACKV; return [Math.min(a[0], b[0]) - m, Math.max(a[0], b[0]) + m, Math.min(a[1], b[1]) - m, Math.max(a[1], b[1]) + m] })
export const VAGAR: { slag: string; w: number; linje: Pt[] }[] = []
for (const v of karta.vagar as { slag: string; namn?: string; tunnel?: boolean; linje: number[][] }[]) {
  const w = BREDD[v.slag]
  if (!w || v.tunnel) continue
  const gata = v.namn === 'Rallarringen', W = gata ? 3.25 : w
  const l = v.linje.map(kartaTillHus).map(([x, z]): Pt => {
    // Kartans mittlinje ligger 0,5 m fel här. Fotot ger gatan Z 7,0..13,5.
    if (gata && x > -20 && x < 60 && z > 9 && z < 11.2) return [x, 10.25]
    return [x, z]
  })
  if (!l.some(([x, z]) => Math.hypot(x - 5, z - 5) < RACKVIDD + 60)) continue
  VAGAR.push({ slag: v.slag, w: W, linje: l })
  grupp++
  let fx = 0, fz = 0
  for (let i = 1; i < l.length; i++) {
    const a = l[i - 1], b = l[i], n = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (n < 0.01) continue
    const ux = (b[0] - a[0]) / n, uz = (b[1] - a[1]) / n
    if (i > 1 && ux * fx + uz * fz < 0.94) grupp++
    fx = ux; fz = uz
    const bit = { a, b, w: W, gata, grupp }
    bitar.push(bit)
    vagnat.lagg(bit)
  }
}
/** Avstånd till närmaste asfaltkant (rätt ut till 6 m, sedan 99). */
export function sdVag(x: number, z: number): number {
  const l = vagnat.vid(x, z)
  let ut = 99, g = 99, nu = -1
  if (l) for (const b of l) {
    const d = sdSegment(x, z, b.a, b.b) - b.w
    if (b.grupp !== nu) { ut = smin(ut, g, 2.4); g = 99; nu = b.grupp }
    if (d < g) g = d
  }
  return smin(ut, g, 2.4)
}

// --- Hus ---
type Kropp = { nr?: number; garage: boolean; p: Pt[]; x0: number; x1: number; z0: number; z1: number }
export const HUSKROPPAR: Kropp[] = []
const husnat = rutnat<Kropp>((k) => [k.x0 - 2, k.x1 + 2, k.z0 - 2, k.z1 + 2])
/** Uppmätta konturer i stället för kartans, för de tre närmaste husen. */
const MATTA: Record<string, readonly Pt[]> = {
  '66': [[-0.2, 0], [0, 0], [0, 2.72], [4.23, 2.72], [4.23, 0], [9.97, 0], [9.97, -10.39], [6.32, -10.39], [6.32, -13.6], [5.5, -14.57], [0.55, -14.57], [0, -13.6], [0, -10.39], [-0.2, -10.39]],
  '66g': [[-3.82, 0], [0, 0], [0, -10.4], [-3.82, -10.4]],
  '64': [[28, 0], [28, 2.72], [23.77, 2.72], [23.77, 0], [18.03, 0], [18.03, -10.39], [21.68, -10.39], [21.68, -13.6], [22.5, -14.57], [27.45, -14.57], [28, -13.6], [28, -10.39]],
  '64g': HUS64.garage,
  '68': HUS68.kontur
}
for (const b of karta.byggnader as { nr?: number; horTill?: number; kontur: number[][] }[]) {
  const p = (MATTA[`${b.nr ?? b.horTill}${b.nr ? '' : 'g'}`] as Pt[]) ?? b.kontur.map(kartaTillHus), xs = p.map((q) => q[0]), zs = p.map((q) => q[1])
  const k = { nr: b.nr ?? b.horTill, garage: !b.nr && !!b.horTill, p, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
  if (Math.hypot((k.x0 + k.x1) / 2, (k.z0 + k.z1) / 2) < RACKVIDD + 30) { HUSKROPPAR.push(k); husnat.lagg(k) }
}
/** Avstånd till närmaste husvägg (rätt ut till 2 m, sedan 99). */
export function sdHus(x: number, z: number): number {
  let d = 99
  for (const k of husnat.vid(x, z) ?? []) if (x > k.x0 - 2 && x < k.x1 + 2 && z > k.z0 - 2 && z < k.z1 + 2) d = Math.min(d, sdPoly(x, z, k.p))
  return d
}

// --- Stenlagt på tomterna 64, 66 och 68 ---
/** Uteplatsens rundade hörn: en ren kvartsbåge. */
const HORN: Pt[] = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * (Math.PI / 2); return [9.95 + 0.85 * Math.sin(a), 1.85 + 0.85 * Math.cos(a)] as Pt })
export const STEN66: Pt[] = [[5.85, 7], [5.85, 3.3], [5.98, 2.95], [6.35, 2.7], ...HORN, [10.8, 0], [4.23, 0], [4.23, 2.72], [0, 2.72], [0, 0], [-3.82, 0], [-5.1, -0.62], ...UPPFART_KANT]
/** Grusrabatten: rundad mot huset, rak mot muren. */
export const sdRabatt = (x: number, z: number) => Math.max(sdRekt(x, z, { ...RABATT, z1: 8 }, 0.75), z - RABATT.z1)
export const STEN68: Pt[] = [[-6.25, -4.9], [-8.46, -1.16], [-9.05, -0.35], [-9.0, 0.35], [-8.45, 1.1], [-8.34, 1.7], [-8.55, 2.35], [-9.0, 3.05], [-9.55, 3.89], [-10.08, 4.7], [-10.9, 6.3], [-11.4, 8.6], [-16, 8], [-27, -1.5], [-22.3, -3.2], [-19.91, -2.14], [-14.97, 1.09], [-13.15, -1.08], [-7.66, -9.55], [-7.3, -7.2]]
export const STEN64: Pt[] = [[14.62, 6.95], [32.0, 6.95], [31.9, -0.3], [28, -0.3], [28, 2.72], [23.77, 2.72], [23.77, 0], [18.03, 0], [18.03, -4.4], [14.9, -4.4]]
export const BADD64: Rekt[] = [{ x0: 16.4, x1: 20.9, z0: 5.0, z1: 6.55 }, { x0: 22.5, x1: 26.6, z0: 4.75, z1: 6.4 }]
/** Marksten bakom nr 66: mellan boden och garaget, runt uterummet och fram längs norra gaveln. Bortom Z = -14 ritar gata/mark samma yta ur tomtens data. */
export const BAK66: Pt[] = [[10.4, 1.9], [11.12, 1.9], [11.12, -15.7], [-1.05, -15.7], [-1.06, -14.2], [-2.2, -14], [-2.2, -9.6], [0, -9.6], [0, -13.6], [0.55, -14.57], [5.5, -14.57], [6.32, -13.6], [6.32, -10.39], [10.4, -10.39]]
/** Grusremsan mellan norra gaveln och stenen. */
export const GAVELGRUS: Rekt = { x0: 9.97, x1: 10.4, z0: -10.39, z1: 0 }
/** Plattorna bakom nr 64: gång längs södra gaveln (i husramen) och runt uterummet. Mörka plattor på uteplatsen i hörnet. */
export const BAK64: Pt[] = [[16.95, -4.4], [16.95, -21.2], [24.65, -21.2], [25.2, -16.45], [32, -16.4], [32, -12.6], [28, -12.6], [28, -13.6], [27.45, -14.57], [22.5, -14.57], [21.68, -13.6], [21.68, -10.39], [18.03, -10.39], [18.03, -4.4]]
export const DACK64: Rekt = { x0: 17.95, x1: 21.68, z0: -16.4, z1: -10.39 }
/** Stenlagda infarter vid de andra husen: riktade lådor från garaget till gatan. */
type Infart = { cx: number; cz: number; ux: number; uz: number; l: number; b: number }
export const INFARTER: Infart[] = []
const infartsnat = rutnat<Infart>((i) => { const r = Math.hypot(i.l, i.b) + 1; return [i.cx - r, i.cx + r, i.cz - r, i.cz + r] })
const gator = bitar.filter((b) => b.gata)
for (const k of HUSKROPPAR) {
  if (!k.garage || [64, 66, 68].includes(k.nr!) || INFARTER.some((i) => Math.hypot(i.cx - k.x0, i.cz - k.z0) < 0.1)) continue
  const mx = k.p.reduce((s, q) => s + q[0], 0) / k.p.length, mz = k.p.reduce((s, q) => s + q[1], 0) / k.p.length
  // Närmaste punkt på gatan, sedan garagets egen axel i den riktningen.
  let bast = 1e9, tx = 0, tz = 0
  for (const g of gator) {
    const ex = g.b[0] - g.a[0], ez = g.b[1] - g.a[1], t = klamp(((mx - g.a[0]) * ex + (mz - g.a[1]) * ez) / (ex * ex + ez * ez || 1))
    const px = g.a[0] + ex * t, pz = g.a[1] + ez * t, d = Math.hypot(px - mx, pz - mz)
    if (d < bast) { bast = d; tx = (px - mx) / d; tz = (pz - mz) / d }
  }
  if (bast > 32) continue
  let ux = 1, uz = 0, m = -2
  k.p.forEach((q, i) => {
    const n = k.p[(i + 1) % k.p.length], l = Math.hypot(n[0] - q[0], n[1] - q[1])
    if (l < 1) return
    for (const s of [1, -1]) { const ax = (s * (n[0] - q[0])) / l, az = (s * (n[1] - q[1])) / l, c = ax * tx + az * tz; if (c > m) { m = c; ux = ax; uz = az } }
  })
  const l = Math.max(4, bast / Math.max(0.6, m) - 1.5)
  const inf = { cx: mx + (ux * l) / 2, cz: mz + (uz * l) / 2, ux, uz, l: l / 2, b: 3 }
  INFARTER.push(inf)
  infartsnat.lagg(inf)
}
const sdInfart = (x: number, z: number) => {
  let d = 99
  for (const i of infartsnat.vid(x, z) ?? []) {
    const wx = x - i.cx, wz = z - i.cz, a = Math.abs(wx * i.ux + wz * i.uz) - i.l, b = Math.abs(wx * i.uz - wz * i.ux) - i.b
    d = Math.min(d, Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0))
  }
  return d
}
/** Nära stenläggning (64, 66, 68), utan rabatter. */
export const sdStenNara = (x: number, z: number) => {
  if (x < -30 || x > 40 || z < -14 || z > 12) return 99
  return Math.min(
    Math.max(sdPoly(x, z, STEN66), -sdRabatt(x, z)), sdPoly(x, z, STEN68), z < 2 ? Math.min(sdPoly(x, z, BAK66), sdPoly(x, z, BAK64)) : 99,
    Math.max(sdPoly(x, z, STEN64), -Math.min(sdRekt(x, z, BADD64[0]), sdRekt(x, z, BADD64[1])))
  )
}
export const sdSten = (x: number, z: number) => Math.min(sdStenNara(x, z), sdInfart(x, z))

// --- Grus och jord ---
export const GARAGEGANG: Rekt = { x0: -5.15, x1: -3.8, z0: -13, z1: 0.1 } // mörkt grus utmed garaget
export const JORDBADD: Rekt = { x0: -6.3, x1: -5.15, z0: -9, z1: -0.62 } //    jord bakom den låga plankväggen
/** Planteringen mellan uppfarten och infarten vid 68. */
export const BADD68: Pt[] = [[-6.3, -4.9], ...UPPFART_KANT, [-11.1, 7.1], [-10.9, 6.3], [-10.08, 4.7], [-9.55, 3.89], [-9, 3.05], [-8.55, 2.35], [-8.34, 1.7], [-8.45, 1.1], [-9, 0.35], [-9.05, -0.35], [-8.46, -1.16]]
export const sdJord = (x: number, z: number) => {
  let d = Math.min(sdPoly(x, z, BADD68), sdRekt(x, z, JORDBADD))
  for (const b of BADD64) d = Math.min(d, sdRekt(x, z, b))
  return Math.min(d, sdRekt(x, z, HACK))
}
export const sdGrus = (x: number, z: number) => Math.min(sdRabatt(x, z), sdRekt(x, z, GARAGEGANG), sdRekt(x, z, GAVELGRUS), sdRekt(x, z, { x0: 0, x1: 4.23, z0: 2.6, z1: 3.15 }), sdRekt(x, z, { x0: -11, x1: -5.2, z0: -14, z1: -4.6 }))
export const MUR64: Rekt[] = [{ x0: 16.4, x1: 20.9, z0: 6.3, z1: 6.6 }, { x0: 20.65, x1: 20.95, z0: 5.0, z1: 6.3 }, { x0: 16.4, x1: 16.7, z0: 5.0, z1: 6.3 }, { x0: 22.5, x1: 26.6, z0: 6.15, z1: 6.45 }, { x0: 22.4, x1: 22.7, z0: 4.75, z1: 6.15 }]
export const sdMur = (x: number, z: number) => { let d = 99; for (const m of [...MURAR, ...MUR64]) d = Math.min(d, sdRekt(x, z, m)); return d }

export const NARA: Rekt = { x0: -25, x1: 38, z0: -14, z1: 22 } // området i full detalj

/** Gräset fyller ut mot uteplatsens rundade hörn. */
const HORNGRAS: Rekt = { x0: 9.9, x1: 11.2, z0: 1.8, z1: 3.1 }
/** Gräsmattan på nr 66 med rundade hörn mot uteplatsen. */
const gras66 = (x: number, z: number) => Math.max(Math.min(sdRekt(x, z, GRAS[0]), sdRekt(x, z, GRAS[1]), sdRekt(x, z, HORNGRAS)), -sdPoly(x, z, STEN66))

/** Avstånd till gräskant: negativt där gräs växer. */
export function sdGras(x: number, z: number): number {
  let d = Math.max(0.45 - sdHus(x, z), -sdVag(x, z)) // smal remsa grus utmed husen
  if (d > 0.5) return d
  d = Math.max(d, -sdSten(x, z))
  if (x > -30 && x < 40 && z > -15 && z < 9) {
    d = Math.max(d, -sdJord(x, z), -sdGrus(x, z), -sdMur(x, z))
    d = Math.max(d, -sdRekt(x, z, { x0: 13.32, x1: 14.62, z0: HACK.z0, z1: 6.7 }))
    if (x > -4 && x < 13.35 && z > -10.4 && z < 7) d = Math.max(d, gras66(x, z), Math.hypot(x - KLOTBUSKE.x, z - KLOTBUSKE.z) < 1 ? 1 : -9)
    if (z > 6 && z < GATA.z0 + 0.6 && x > -12 && x < 32) d = Math.max(d, z - 6.45)
  }
  return d
}
export { HUS68, TRIANGEL }
