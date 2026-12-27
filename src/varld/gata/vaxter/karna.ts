/** Häckarnas täta kropp och klotens inre: ett nät med bladyta för hela gatan, och några som ger solens skuggor. */
import { BufferAttribute, BufferGeometry, type Material, type Mesh } from 'three/webgpu'
import type { Kvalitet } from '../../typer'
import { hojd, ruta, type P2 } from '../data'
import { Samnat } from '../samnat'
import { BUK, TUJABUK } from './material'
import { artnr, buk, type Art } from './moduler'
import type { Kropp, Rak } from './plan'

const TUJA = artnr('tuja'), IN = 0.05 // så långt innanför den klippta ytan ligger kärnan
class Karnnat {
  p: number[] = []; n: number[] = []; u: number[] = []; k: number[] = []; f: number[] = []; i: number[] = []
  get antal() { return this.p.length / 3 }
  /** snö = hur mycket ytan lyfts när det snöat, i decimeter. */
  horn(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, som: number, vin: number, ao: number, sno: number, f: readonly number[], b = 1) {
    const l = Math.hypot(nx, ny, nz) || 1, q = buk(x, y, z) * BUK * b * (som === TUJA ? TUJABUK : 1)
    this.p.push(x + (nx / l) * q, y + (ny / l) * q, z + (nz / l) * q); this.n.push(nx / l, ny / l, nz / l); this.u.push(u, v); this.k.push(som, vin, ao, sno); this.f.push(f[0], f[1], f[2])
    return this.antal - 1
  }
  bygg() {
    const g = new BufferGeometry(), a = (l: number[], n: number, T: typeof Float32Array | typeof Int8Array | typeof Uint8Array, s: number) => { const t = new T(l.length); for (let i = 0; i < l.length; i++) t[i] = s === 1 ? l[i] : Math.round(Math.max(-s, Math.min(s, l[i] * s))); return new BufferAttribute(t, n, s !== 1) }
    g.setAttribute('position', a(this.p, 3, Float32Array, 1)); g.setAttribute('normal', a(this.n.flatMap((v, i) => (i % 3 === 2 ? [v, 0] : [v])), 4, Int8Array, 127)); g.setAttribute('uv', a(this.u, 2, Float32Array, 1)); g.setAttribute('kK', a(this.k, 4, Float32Array, 1)); g.setAttribute('kF', a(this.f.flatMap((v, i) => (i % 3 === 2 ? [v / 2, 0] : [v / 2])), 4, Uint8Array, 255))
    g.setIndex(this.i); g.computeBoundingSphere(); g.boundingSphere!.radius += 0.2 // plats för snön
    return g
  }
}
/** Arten med heltäckande yta: de andra lånar den närmaste. */
const ytart = (a: Art) => Math.min(5, a === 'lovkal' ? 2 : a === 'tall' ? 5 : artnr(a))

export async function byggKarnor(raka: Rak[], kroppar: Kropp[], m: Material, kvalitet: Kvalitet, paus: () => Promise<void>): Promise<{ nat: Samnat; skuggor: Mesh[] }> {
  const rutor = new Map<string, Karnnat>(), lag = kvalitet === 'lag', natet = (x: number, z: number) => { const id = ruta(x, z); return rutor.get(id) ?? rutor.set(id, new Karnnat()).get(id)! }
  for (const q of raka) {
    const L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]), d: P2 = [(q.b[0] - q.a[0]) / L, (q.b[1] - q.a[1]) / L], s: P2 = [-d[1], d[0]], n = Math.max(1, Math.round(L / (lag ? 1.6 : 0.6))), w = q.w / 2 - IN, H = q.h - IN, som = ytart(q.som), vin = ytart(q.vin), f = q.ton.map((t, i) => t * [0.84, 0.78, 0.84][i])
    // Tvärsnittet, med rundade axlar och lite bredare fot: [i sidled, höjd, normal i sidled, normal uppåt, skugga, snö]
    const t: number[][] = lag
      ? [[-w - 0.05, -0.12, -1, 0.05, 0.3, 0], [-w, H - 0.14, -1, 0.4, 1, 0.1], [-w + 0.11, H, -0.35, 1, 1, 0.85], [w - 0.11, H, 0.35, 1, 1, 0.85], [w, H - 0.14, 1, 0.4, 1, 0.1], [w + 0.05, -0.12, 1, 0.05, 0.3, 0]]
      : [[-w - 0.06, -0.12, -1, 0.05, 0.22, 0], [-w - 0.03, Math.min(0.42, H * 0.5), -1, 0.05, 0.85, 0], [-w, H - 0.19, -1, 0.12, 1, 0], [-w + 0.035, H - 0.07, -0.85, 0.5, 1, 0.3], [-w + 0.13, H - 0.004, -0.38, 0.92, 1, 0.8], [0, H + 0.018, 0, 1, 1, 1], [w - 0.13, H - 0.004, 0.38, 0.92, 1, 0.8], [w - 0.035, H - 0.07, 0.85, 0.5, 1, 0.3], [w, H - 0.19, 1, 0.12, 1, 0], [w + 0.03, Math.min(0.42, H * 0.5), 1, 0.05, 0.85, 0], [w + 0.06, -0.12, 1, 0.05, 0.22, 0]]
    // Geringen mot nästa bit i en svag böj
    const ger = (e?: P2) => { if (!e) return s; const x = s[0] - e[1], y = s[1] + e[0], l = Math.hypot(x, y), k = 1 / Math.max(0.5, (x * s[0] + y * s[1]) / l); return [(x / l) * k, (y / l) * k] as P2 }
    const sa = ger(q.fore), sb = ger(q.efter)
    // En fri ände smalnar av den sista decimetern, så att hörnet blir runt och inte skarpt som på en låda
    const rund = !lag && L > 0.7 ? 0.09 : 0, smal = 1 - rund / w
    // Normalen följer geringen: ytan bukar längs den, och annars öppnar sig en springa mellan bitarna i böjen
    /** Ett tvärsnitt vid i, `inat` = det hela snittet strax innanför en fri ände. */
    const rad = (nat: Karnnat, i: number, inat = false) => {
      const fri = i === 0 && !q.fore ? -1 : i === n && !q.efter ? 1 : 0, l = (i / n) * L - fri * (IN + (inat ? rund * 1.3 : 0)), x = q.a[0] + d[0] * l, z = q.a[1] + d[1] * l, tv = i === 0 ? sa : i === n ? sb : s, tl = Math.hypot(tv[0], tv[1]), e = fri && rund && !inat ? fri : 0, o = nat.antal
      let v = q.fro * 0.37
      t.forEach((r, k) => { if (k) v += Math.hypot(r[0] - t[k - 1][0], r[1] - t[k - 1][1]); const b = e ? r[0] * smal : r[0], X = x + tv[0] * b, Z = z + tv[1] * b, sno = r[5] * (1 + buk(X * 2.3, 1, Z * 2.3) * 0.3); nat.horn(X, hojd(X, Z) + r[1] - (e && r[1] > 0.4 ? 0.02 : 0), Z, (tv[0] / tl) * r[2] + d[0] * e * 0.8, r[3], (tv[1] / tl) * r[2] + d[1] * e * 0.8, l + q.fro * 0.61, v, som, vin, r[4], sno, f) })
      return o
    }
    for (let i = 0; i < n;) {
      const nat = natet(q.a[0] + d[0] * L * ((i + 0.5) / n), q.a[1] + d[1] * L * ((i + 0.5) / n)); let o = rad(nat, i)
      const bind = (p: number) => { for (let k = 0; k + 1 < t.length; k++) nat.i.push(o + k, o + k + 1, p + k, p + k, o + k + 1, p + k + 1); o = p }
      if (rund && i === 0 && !q.fore) bind(rad(nat, 0, true))
      do { i++; if (rund && i === n && !q.efter) bind(rad(nat, n, true)); bind(rad(nat, i)) } while (i < n && natet(q.a[0] + d[0] * L * ((i + 0.5) / n), q.a[1] + d[1] * L * ((i + 0.5) / n)) === nat)
    }
    // Kortsidorna
    for (const [p, e, fri] of [[q.a, -1, !q.fore], [q.b, 1, !q.efter]] as [P2, number, boolean][]) if (fri) {
      const nat = natet(p[0], p[1]), o = nat.antal
      for (const r of t) { const b = rund ? r[0] * smal : r[0], X = p[0] + s[0] * b - d[0] * e * IN, Z = p[1] + s[1] * b - d[1] * e * IN; nat.horn(X, hojd(X, Z) + r[1] - (rund && r[1] > 0.4 ? 0.02 : 0), Z, d[0] * e, 0.08, d[1] * e, r[0] + q.fro, r[1], som, vin, r[4], r[5], f) }
      for (let k = 1; k + 1 < t.length; k++) nat.i.push(o, o + k, o + k + 1)
    }
  }
  await paus()
  for (const q of kroppar) kropp(natet(q.x, q.z), q, (lag && !q.rund) || q.grov ? 7 : 12, (lag && !q.rund) || q.grov ? 4 : 6)
  await paus()
  const delar: BufferGeometry[] = []
  for (const n of rutor.values()) { delar.push(n.bygg()); if (delar.length % 8 === 0) await paus() }
  const nat = new Samnat(delar, m)
  return { nat, skuggor: nat.skuggor(nat.bitar.map((b) => b.ix[0])) }
}
function kropp(nat: Karnnat, q: Kropp, runt: number, upp: number) {
  const y = hojd(q.x, q.z) + q.y0, a = ytart(q.art), vin = q.art === 'hack' ? 2 : a, R = q.r - 0.035, H = q.h - 0.04, o = nat.antal, f = q.ton.map((t, i) => t * [0.84, 0.78, 0.84][i])
  for (let i = 0; i <= upp; i++) for (let j = 0; j <= runt; j++) {
    const v = (j / runt) * 6.2832, c = Math.cos(v), s = Math.sin(v), t = i / upp; let r: number, h: number, ny: number
    if (q.form === 'kon') { h = t; r = Math.min(1, 1.12 * (1 - h) ** 0.72) * Math.min(1, 0.8 + h * 1.6) * 0.94; ny = 0.35 } else { const e = -1.35 + t * 2.92; r = Math.cos(e); h = 0.5 + Math.sin(e) * 0.5; ny = Math.sin(e) }
    // Slyets mitt är knölig, och sjunker ner i marken när det snöat, så att bara de kala kvistarna syns
    const nr = q.form === 'kon' ? 1 : Math.max(0.02, r); if (q.grov) ny *= 0.42
    nat.horn(q.x + c * r * R, y + h * H - (q.y0 || i ? 0 : 0.05), q.z + s * r * R, c * nr, ny, s * nr, (j / runt) * 6.2832 * Math.max(0.3, q.r) + q.x, h * H * 1.2 + q.z, a, vin, 0.35 + 0.65 * Math.min(1, h * 1.6), q.grov ? -10 * (h * H + 0.3) : Math.max(0, ny - 0.25) * (q.form === 'kon' ? 0.3 : 0.75), f, q.grov ? 5 : Math.min(1, q.r))
  }
  for (let i = 0; i < upp; i++) for (let j = 0; j < runt; j++) { const k = o + i * (runt + 1) + j, l = k + runt + 1; nat.i.push(k, l, k + 1, l, l + 1, k + 1) }
  if (q.stam) { const b = nat.antal; for (const t of [-0.4, 0.3]) for (let j = 0; j <= 6; j++) { const c = Math.cos(j * 1.0472), s = Math.sin(j * 1.0472); nat.horn(q.x + c * 0.03, y + (t < 0 ? -q.y0 - 0.05 : t), q.z + s * 0.03, c, 0, s, j, t, 2, 2, 0.8, 0, [0.7, 0.75, 0.75], 0) } for (let j = 0; j < 6; j++) nat.i.push(b + j, b + j + 7, b + j + 1, b + j + 1, b + j + 7, b + j + 8) }
}
/** Enkla kroppar som bara syns i solens skuggkartor. */
export function byggSkuggor(kroppar: Kropp[], m: Material): Mesh { const k = new Karnnat(); for (const q of kroppar) kropp(k, q, 7, 4); const nat = new Samnat([k.bygg()], m); return nat.skugga(nat.bitar[0], nat.bitar[0].ix[0]) }
