// Var husen står: typ A passas in mot kartans kontur, övriga delas upp i rektanglar.
import katalog from '../../../data/hus.json'
import karta from '../../../data/karta.json'
import { HUS66, tillVarld } from '../plats'
import { HUS64 } from '../tomt'

export type P2 = [number, number]
/** Husets egen ram i världen: punkt = o + X·s·ex + Z·ez, där ez pekar mot gatan och s = -1 speglar huset. */
export interface Plats { o: P2; ex: P2; ez: P2; s: 1 | -1 }
export interface Rekt { x0: number; x1: number; z0: number; z1: number }
export interface HusA { nr: number; plats: Plats; hex: string; takkupa: boolean; garage: 'garage' | 'carport'; solceller: boolean; avst: number }
export type Slag = 'B' | 'C' | 'radhus' | 'villa' | 'bod' | 'garage'
export interface HusR { id: number; nr?: number; slag: Slag; plats: Plats; delar: Rekt[]; hex?: string; solceller: boolean; avst: number; entre?: P2 }

interface Byggnad { id: number; slag: string; nr?: number; horTill?: number; kontur: number[][]; entre?: number[] }
interface Post { nr: number; typ: string; hex: string; takkupa?: boolean; parkering?: string; solceller?: boolean }

const pr = (p: number[], d: P2) => p[0] * d[0] + p[1] * d[1]
const vinkel = (a: number): P2 => [Math.cos(a), Math.sin(a)]
export const hoger = (n: P2): P2 => [n[1], -n[0]] // åt höger sett utifrån mot en vägg med normalen n

/** Huvudriktning för en rätvinklig kontur, 0..90 grader. */
export function riktning(k: number[][]) {
  let a = 0, b = 0
  k.forEach((p, i) => { const q = k[(i + 1) % k.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), t = Math.atan2(dz, dx) * 4; a += l * Math.cos(t); b += l * Math.sin(t) })
  return Math.atan2(b, a) / 4
}

/** Nr 68, passat in mot både drönarfotot och kvällsfotot (fel cirka 0,3 m). Marken där ligger drygt en halvmeter högre än vid 66, vilket världens plana mark inte visar. */
const H68 = { x: -14.43, z: -1.5, v: (34.36 * Math.PI) / 180 }
export function plats68(): Plats {
  const o = tillVarld(H68.x, 0, H68.z), n = tillVarld(H68.x - Math.sin(H68.v), 0, H68.z + Math.cos(H68.v)).sub(o), ez: P2 = [n.x, n.z]
  return { o: [o.x, o.z], ez, ex: hoger(ez), s: -1 }
}
export function plats64(): Plats {
  const o = tillVarld(HUS64.spegel, 0, 0), ez: P2 = [Math.sin(HUS66.rotY), Math.cos(HUS66.rotY)]
  return { o: [o.x, o.z], ez, ex: hoger(ez), s: -1 }
}

/** Kartans kontur följer takets kant. Hos nr 66 är den X -0,76..10,54 och Z -11,24..0,77. */
function passaA(b: Byggnad): Plats {
  const v = riktning(b.kontur), e = b.entre!
  let ez: P2 = [0, 1], bast = Infinity
  for (let i = 0; i < 4; i++) {
    const n = vinkel(v + (i * Math.PI) / 2), m = Math.max(...b.kontur.map((p) => pr(p, n))), f = m - pr(e, n)
    if (f < bast) { bast = f; ez = n }
  }
  const ex = hoger(ez), P = b.kontur.map((p) => ({ u: pr(p, ex), v: pr(p, ez) })), vm = Math.max(...P.map((p) => p.v))
  const fram = P.filter((p) => p.v > vm - 0.6), bak = P.filter((p) => p.v < vm - 0.8), vf = Math.max(...bak.map((p) => p.v))
  const u0 = Math.min(...bak.map((p) => p.u)), u1 = Math.max(...bak.map((p) => p.u)), f0 = Math.min(...fram.map((p) => p.u)), f1 = Math.max(...fram.map((p) => p.u))
  const s = Math.abs(f0 - u0) < Math.abs(f1 - u1) ? 1 : -1, u = (u0 + u1) / 2 - s * 4.89, w = vf - 0.77
  return { o: [ex[0] * u + ez[0] * w, ex[1] * u + ez[1] * w], ex, ez, s }
}

/** Delar en rätvinklig kontur i högst fyra överlappande rektanglar, störst först. */
export function rektanglar(k: P2[]): Rekt[] {
  const samla = (v: number[]) => { const s = [...v].sort((a, b) => a - b), ut: number[] = []; for (const x of s) if (!ut.length || x - ut[ut.length - 1] > 0.75) ut.push(x); return ut }
  const X = samla(k.map((p) => p[0])), Z = samla(k.map((p) => p[1])), nx = X.length - 1, nz = Z.length - 1
  const inne = (x: number, z: number) => { let t = false; k.forEach((a, i) => { const b = k[(i + 1) % k.length]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) t = !t }); return t }
  const cell = X.slice(1).map((x, i) => Z.slice(1).map((z, j) => inne((x + X[i]) / 2, (z + Z[j]) / 2))), kvar = cell.map((c) => [...c]), ut: Rekt[] = []
  const yta = (i: number, j: number) => (X[i + 1] - X[i]) * (Z[j + 1] - Z[j])
  while (ut.length < 4) {
    let bast = 1.5, val: number[] | null = null
    for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) for (let b = a; b < nx; b++) for (let d = c; d < nz; d++) {
      let ok = true, ny = 0, tot = 0
      for (let i = a; ok && i <= b; i++) for (let j = c; j <= d; j++) { if (!cell[i][j]) { ok = false; break } tot += yta(i, j); if (kvar[i][j]) ny += yta(i, j) }
      const v = ny + tot * 0.12
      if (ok && ny > 1.5 && v > bast) { bast = v; val = [a, b, c, d] }
    }
    if (!val) break
    const [a, b, c, d] = val
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) kvar[i][j] = false
    ut.push({ x0: X[a], x1: X[b + 1], z0: Z[c], z1: Z[d + 1] })
  }
  return ut
}

/** Alla hus utom nr 66 inom `rackvidd` meter. */
export function husplan(rackvidd: number): { a: HusA[]; ovriga: HusR[] } {
  const poster = new Map((katalog.hus as Post[]).map((h) => [h.nr, h])), a: HusA[] = [], ovriga: HusR[] = [], C = Math.cos(HUS66.rotY), S = Math.sin(HUS66.rotY)
  for (const b of karta.byggnader as Byggnad[]) {
    const n = b.kontur.length, cx = b.kontur.reduce((s, p) => s + p[0], 0) / n, cz = b.kontur.reduce((s, p) => s + p[1], 0) / n, avst = Math.hypot(cx - HUS66.x, cz - HUS66.z)
    if (avst > rackvidd || b.nr === 66 || b.horTill === 66) continue
    const post = poster.get(b.nr ?? b.horTill ?? -1)
    if (post?.typ === 'A') {
      if (!b.nr) continue // garaget följer med huset
      a.push({ nr: b.nr, plats: b.nr === 64 ? plats64() : b.nr === 68 ? plats68() : passaA(b), hex: post.hex, takkupa: !!post.takkupa, garage: post.parkering === 'carport' ? 'carport' : 'garage', solceller: !!post.solceller, avst })
      continue
    }
    // Husramens axlar: X åt norr, Z åt öster
    const dx = cx - HUS66.x, dz = cz - HUS66.z, X = dx * C - dz * S, Z = dx * S + dz * C, v = riktning(b.kontur)
    let ez = vinkel(v)
    if (b.entre) {
      let bast = Infinity
      for (let i = 0; i < 4; i++) { const q = vinkel(v + (i * Math.PI) / 2), f = Math.max(...b.kontur.map((p) => pr(p, q))) - pr(b.entre, q); if (f < bast) { bast = f; ez = q } }
    }
    const ex = hoger(ez), k = b.kontur.map((p): P2 => [(p[0] - cx) * ex[0] + (p[1] - cz) * ex[1], (p[0] - cx) * ez[0] + (p[1] - cz) * ez[1]]), delar = rektanglar(k)
    if (!delar.length) continue
    const slag: Slag = post ? (post.typ as 'B' | 'C') : b.slag === 'shed' ? 'bod' : b.slag === 'garage' || b.slag === 'garages' ? 'garage' : (Z > 60 && X < 100) || X < -100 ? 'radhus' : 'villa'
    ovriga.push({ id: b.id, nr: b.nr, slag, plats: { o: [cx, cz], ex, ez, s: 1 }, delar, hex: post?.hex, solceller: !!post?.solceller, avst, entre: b.entre && [(b.entre[0] - cx) * ex[0] + (b.entre[1] - cz) * ex[1], (b.entre[0] - cx) * ez[0] + (b.entre[1] - cz) * ez[1]] })
  }
  return { a, ovriga }
}
