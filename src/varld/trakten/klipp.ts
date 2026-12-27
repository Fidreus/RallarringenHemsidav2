/**
 * Lägger märken och målning på marken: varje märke är en rektangel som klipps ut ur marknätets egna trianglar. Då följer det marken exakt, och
 * ingenting ritas utanför det. Husramen.
 */
import { BufferAttribute, BufferGeometry } from 'three/webgpu'
import { varldsklot, type Ranat } from '../gata/mark/nat'

/** Mitten, riktningen, halva längden och halva bredden. */
export interface Lapp { x: number; z: number; v: number; l: number; b: number }
const CELL = 4, DEL = 104, nyckel = (i: number, j: number) => (i + 500) * 1000 + j + 500
/** x, y, z, normal (3), snö (3), u, v: det som räknas om i varje nytt hörn. */
type Horn = number[]
const klippt = (p: Horn[], q: number, grans: number, sida: number): Horn[] => {
  const ut: Horn[] = []
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], da = (grans - a[q]) * sida, db = (grans - b[q]) * sida
    if (da >= 0) ut.push(a)
    if (da > 0 !== db > 0 && da !== db) { const t = da / (da - db); ut.push(a.map((v, n) => v + (b[n] - v) * t)) }
  }
  return ut
}
/** Trianglar mellan andrummen. */
const VARV = 3 * 100
/** `extra` ger attributen utöver läget: namn, antal tal och värdet i läget u, v på märket (-1 till 1). Ett nät per hundrametersruta. */
export async function klippUt<L extends Lapp>({ pos, nor, sno, ix }: Ranat, lager: readonly number[], lista: L[], extra: [namn: string, antal: number, varde: (m: L, u: number, v: number) => number[]][], paus: () => Promise<void>): Promise<BufferGeometry[]> {
  const rutor = new Map<number, L[]>(), delar = new Map<number, { p: number[]; n: number[]; s: number[]; e: number[][] }>()
  for (const m of lista) {
    const c = Math.abs(Math.cos(m.v)), s = Math.abs(Math.sin(m.v)), rx = m.l * c + m.b * s, rz = m.l * s + m.b * c
    for (let i = Math.floor((m.x - rx) / CELL); i <= Math.floor((m.x + rx) / CELL); i++) for (let j = Math.floor((m.z - rz) / CELL); j <= Math.floor((m.z + rz) / CELL); j++) { const k = nyckel(i, j), l = rutor.get(k); if (l) l.push(m); else rutor.set(k, [m]) }
  }
  const tagna = new Set<L>()
  for (const q of lager) for (const ids of ix[q].values()) for (let t = 0; t < ids.length; t += 3) {
    if (t % VARV === 0) await paus()
    const v = [ids[t] * 3, ids[t + 1] * 3, ids[t + 2] * 3], xs = v.map((a) => pos[a]), zs = v.map((a) => pos[a + 2]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs)
    tagna.clear()
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) for (const m of rutor.get(nyckel(i, j)) ?? []) {
      if (tagna.has(m)) continue
      tagna.add(m)
      const c = Math.cos(m.v), s = Math.sin(m.v)
      let p: Horn[] = v.map((a) => { const dx = pos[a] - m.x, dz = pos[a + 2] - m.z, w = (a / 3) * 4; return [pos[a], pos[a + 1], pos[a + 2], nor[a], nor[a + 1], nor[a + 2], sno[w], sno[w + 1], sno[w + 2], (dx * c + dz * s) / m.l, (dz * c - dx * s) / m.b] })
      for (const [led, sida] of [[9, 1], [9, -1], [10, 1], [10, -1]]) if (p.length) p = klippt(p, led, sida, sida)
      if (p.length < 3) continue
      const k = Math.floor((m.x + 1040) / DEL) * 100 + Math.floor((m.z + 1040) / DEL)
      let d = delar.get(k)
      if (!d) delar.set(k, (d = { p: [], n: [], s: [], e: extra.map(() => []) }))
      for (let i = 1; i + 1 < p.length; i++) for (const h of [p[0], p[i], p[i + 1]]) { d.p.push(h[0], h[1], h[2]); d.n.push(h[3], h[4], h[5]); d.s.push(h[6], h[7], h[8], 0); extra.forEach(([, , f], e) => d!.e[e].push(...f(m, h[9], h[10]))) }
    }
  }
  return [...delar.values()].map((d) => {
    const g = new BufferGeometry(), i = Uint32Array.from({ length: d.p.length / 3 }, (_, n) => n)
    g.setAttribute('position', new BufferAttribute(new Float32Array(d.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(d.n), 3)); g.setAttribute('sno', new BufferAttribute(new Float32Array(d.s), 4))
    extra.forEach(([namn, antal], e) => g.setAttribute(namn, new BufferAttribute(new Float32Array(d.e[e]), antal)))
    g.setIndex(new BufferAttribute(i, 1))
    return iVarldsklot(g)
  })
}
/** Klotet runt nätet, i världen där kameran är (samnat.ts). */
export function iVarldsklot(g: BufferGeometry) {
  g.boundingSphere = varldsklot(g.attributes.position.array, g.index!.array)
  return g
}
