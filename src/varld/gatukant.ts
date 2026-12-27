/**
 * Rallarringens kant mot tomterna, gemensam för den färdiga ytan runt nr 66 (mark/), resten av gatan (gata/mark/) och spelet. Tomterna går rakt mot asfalten:
 * kanten är räta linjer med rundade hörn, uppmätta i flygfoton (data/matning/gatukant.json). Ren räkning utan three.
 */
import { GEMENSAMT, type P2 } from './gata/data'

/** Samma tal som HUS66 i plats.ts, som inte går att läsa utan three. */
const RAM = { x: -53.092, z: 29.774, rotY: 1.647 }, C = Math.cos(RAM.rotY), S = Math.sin(RAM.rotY)
const tillRam = ([x, z]: P2): P2 => [(x - RAM.x) * C - (z - RAM.z) * S, (x - RAM.x) * S + (z - RAM.z) * C]
/** Asfaltens ytterkant, och ön i mitten: triangeln och nr 1 till 7. Husramen för nr 66. */
export const UTE = GEMENSAMT.gatan.ute.map(tillRam), ON = GEMENSAMT.gatan.o.map(tillRam)
/** Så bred är den armerade remsan längst ut på ön, där det parkeras: gammal marksten med jord och gräs i fogarna. */
export const REMSA = GEMENSAMT.gatan.armering

type Kant = { ax: number; az: number; ex: number; ez: number; l2: number; on: boolean }
const RUTA = 12, LANGST = 6, nyckel = (i: number, j: number) => (i + 500) * 1000 + j + 500, rutor = new Map<number, Kant[] | number>()
for (const [p, on] of [[UTE, false], [ON, true]] as const) p.forEach((a, n) => {
  const b = p[(n + 1) % p.length], k: Kant = { ax: a[0], az: a[1], ex: b[0] - a[0], ez: b[1] - a[1], l2: (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1e-9, on }
  for (let i = Math.floor((Math.min(a[0], b[0]) - LANGST) / RUTA); i <= Math.floor((Math.max(a[0], b[0]) + LANGST) / RUTA); i++) for (let j = Math.floor((Math.min(a[1], b[1]) - LANGST) / RUTA); j <= Math.floor((Math.max(a[1], b[1]) + LANGST) / RUTA); j++) {
    const l = rutor.get(nyckel(i, j)) as Kant[] | undefined
    if (l) l.push(k)
    else rutor.set(nyckel(i, j), [k])
  }
})
const inuti = (x: number, z: number, p: readonly P2[]) => { let i = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > z !== p[b][1] > z && x < ((p[b][0] - p[a][0]) * (z - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) i = !i; return i }
/** Meter till närmaste kant, alltid positivt, högst 99. */
const till = (l: Kant[], x: number, z: number, bara?: boolean) => {
  let d = 99 * 99
  for (const k of l) {
    if (bara && !k.on) continue
    const wx = x - k.ax, wz = z - k.az, t = Math.max(0, Math.min(1, (wx * k.ex + wz * k.ez) / k.l2)), qx = wx - k.ex * t, qz = wz - k.ez * t, q = qx * qx + qz * qz
    if (q < d) d = q
  }
  return Math.sqrt(d)
}
/** Ligger punkten på gatan? `d` = meter till närmaste kant. Är det längre dit än till mitten av punktens meterruta ligger de på samma sida, och då räcker ett svar per ruta. */
const paGatan = (x: number, z: number) => inuti(x, z, UTE) && !inuti(x, z, ON), sidor = new Map<number, boolean>()
const sidan = (x: number, z: number, d: number) => {
  if (d < 0.708) return paGatan(x, z)
  const i = Math.floor(x), j = Math.floor(z), n = (i + 5000) * 10000 + j + 5000
  let v = sidor.get(n)
  if (v === undefined) sidor.set(n, (v = paGatan(i + 0.5, j + 0.5)))
  return v
}
/** Avstånd till Rallarringens kant i husramen, negativt på asfalten. Rätt ut till 6 m, sedan 99 på tomterna och -6 på gatan. */
export function sdGata(x: number, z: number): number {
  const n = nyckel(Math.floor(x / RUTA), Math.floor(z / RUTA)), l = rutor.get(n)
  if (typeof l === 'number') return l
  if (!l) { const v = paGatan(x, z) ? -LANGST : 99; rutor.set(n, v); return v }
  const d = till(l, x, z), pa = sidan(x, z, d)
  return d > LANGST ? (pa ? -LANGST : 99) : pa ? -d : d
}
/** Samma avstånd i världens koordinater. */
export const motKanten = (x: number, z: number) => sdGata(...tillRam([x, z]))
/** Är punkten på den armerade remsan runt ön? */
export const paRemsan = (x: number, z: number) => { const d = sdOn(...tillRam([x, z])); return d < 0 && d > -REMSA }
/** Avstånd till öns kant i husramen, negativt inne på ön. 99 långt ifrån, -99 långt inne. */
export function sdOn(x: number, z: number): number {
  const l = rutor.get(nyckel(Math.floor(x / RUTA), Math.floor(z / RUTA))), d = l && typeof l !== 'number' ? till(l, x, z, true) : 99
  return inuti(x, z, ON) ? -d : d
}
/** Det som är avläst någon decimeter ut i gatan (stolpar, brevlådor, skåp) ställs `minst` meter in från kanten. Världens koordinater. */
export function franGatan(p: P2, minst: number): P2 {
  let [x, z] = p
  for (let n = 0; n < 4; n++) {
    const [X, Z] = tillRam([x, z]), d = sdGata(X, Z), e = 0.05
    if (d >= minst - 1e-3) break
    const gx = sdGata(X + e, Z) - sdGata(X - e, Z), gz = sdGata(X, Z + e) - sdGata(X, Z - e), l = Math.hypot(gx, gz)
    if (l < 1e-6) break
    const mx = (gx / l) * (minst - d), mz = (gz / l) * (minst - d)
    x += mx * C + mz * S; z += -mx * S + mz * C
  }
  return [x, z]
}
