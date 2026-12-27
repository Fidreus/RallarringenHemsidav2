/** Det upphöjda i vägarna: refugerna med kantsten och plattor, och kantstenen längs vägarna vid affären. Två nät. */
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardNodeMaterial, ShapeUtils, Vector2 } from 'three/webgpu'
import type { Kvalitet } from '../typer'
import type { P2 } from '../gata/data'
import { F, iRam, type Karta } from '../gata/mark/former'
import { kantstensnat } from '../gata/mark/kant'
import { medLyktsken } from '../gata/mark/lyktsken'
import { hojdRam } from '../gata/mark/nat'
import { T, brus, type Nod } from '../mark/brus'
import { medSno } from '../miljo'
import { iVarldsklot } from './klipp'
import { KANTER, MITTREFUG, REFUGER } from './vagar'

/** Kantstenens höjd. Fotona visar bara att den finns, och det här är den vanliga i Sverige. */
const H = 0.11
/** Punkter med högst `steg` meter emellan. */
const tata = (p: P2[], steg: number, sluten: boolean): P2[] => {
  const ut: P2[] = []
  for (let i = 0; i < p.length - (sluten ? 0 : 1); i++) { const a = p[i], b = p[(i + 1) % p.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / steg)); for (let q = 0; q < n; q++) ut.push([a[0] + ((b[0] - a[0]) * q) / n, a[1] + ((b[1] - a[1]) * q) / n]) }
  return sluten ? ut : [...ut, p[p.length - 1]]
}
/** Hörnen rundas av ett par gånger. */
const runda = (p: P2[], sluten: boolean, varv: number): P2[] => {
  for (let v = 0; v < varv; v++) p = p.map((q, i) => { if (!sluten && (i === 0 || i === p.length - 1)) return q; const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length]; return [q[0] * 0.5 + (a[0] + b[0]) * 0.25, q[1] * 0.5 + (a[1] + b[1]) * 0.25] })
  return p
}
/** Raka sträckor glesas ut: en punkt tas bort om den ligger närmare än `fel` från linjen mellan sina grannar, och högst 1,9 m lämnas emellan (kant.ts bryter vid två). */
const glesa = (p: P2[], fel: number, sluten: boolean): P2[] => {
  const ut = [p[0]]
  for (let i = 1; i < p.length - 1; i++) {
    const a = ut[ut.length - 1], c = p[i + 1], l = Math.hypot(c[0] - a[0], c[1] - a[1]), fri = (n: number) => Math.abs((c[0] - a[0]) * (p[n][1] - a[1]) - (c[1] - a[1]) * (p[n][0] - a[0])) / l < fel
    if ((!sluten && (i < 3 || i > p.length - 4)) || l > 1.9 || !fri(i) || (i > 1 && !fri(i - 1))) ut.push(p[i])
  }
  return [...ut, p[p.length - 1]]
}
const yta = (p: P2[]) => p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1] }, 0)

/** Kantstenen, ett nät per linje, och refugernas plattor. */
export function skapaUpphojt(k: Karta, kval: Kvalitet): { sten: BufferGeometry[]; plattor: Mesh } {
  const steg = 0.5, fel = { hog: 0.008, mellan: 0.02, lag: 0.05 }[kval], bred = 0.6
  const vid = (i: number, s: number): P2 => { const a = MITTREFUG[Math.max(0, i - 1)], b = MITTREFUG[Math.min(MITTREFUG.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), p = MITTREFUG[i]; return [p[0] - ((b[1] - a[1]) / l) * s * bred, p[1] + ((b[0] - a[0]) / l) * s * bred] }
  const konturer = [...REFUGER.flatMap((r) => (r.sten ? [r.sten] : [])), [...MITTREFUG.map((_, i) => vid(i, 1)), ...MITTREFUG.map((_, i) => vid(MITTREFUG.length - 1 - i, -1))]].map((p) => glesa(runda(tata(p.map(iRam), steg, true), true, 3), fel, true))
  const kanter: Karta['kanter'] = konturer.map((p) => ({ p: [...p, ...p.slice(0, 4)], h: H, sida: yta(p) > 0 ? -1 : 1 }))
  for (const l of KANTER) {
    const p = glesa(runda(tata(l.map(iRam), steg, false), false, 2), fel, false), m = Math.floor(p.length / 2), [a, b] = [p[m - 1], p[m]], n = Math.hypot(b[0] - a[0], b[1] - a[1]), s = [(b[1] - a[1]) / n, -(b[0] - a[0]) / n]
    // Stenen står bakom asfaltens kant
    kanter.push({ p, h: H, sida: k.prov(F.asfalt, b[0] + s[0] * 0.7, b[1] + s[1] * 0.7) < k.prov(F.asfalt, b[0] - s[0] * 0.7, b[1] - s[1] * 0.7) ? 1 : -1 })
  }
  // Plattorna innanför kantstenen, strax under dess överkant
  const pos: number[] = [], idx: number[] = []
  for (const p of konturer) {
    const bas = pos.length / 3
    for (const [x, z] of p) pos.push(x, hojdRam(x, z) + H - 0.012, z)
    for (const [a, b, c] of ShapeUtils.triangulateShape(p.map(([x, z]) => new Vector2(x, z)), [])) { const [i, j, l] = [p[a], p[b], p[c]]; idx.push(...((j[0] - i[0]) * (l[1] - i[1]) - (j[1] - i[1]) * (l[0] - i[0]) > 0 ? [bas + a, bas + c, bas + b] : [bas + a, bas + b, bas + c])) }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere()
  const m = new MeshStandardNodeMaterial({ metalness: 0, roughness: 0.92 }), q: Nod = T.positionGeometry.xz.div(0.35), cell = T.floor(q), f = T.fract(q).sub(0.5).abs(), fog = T.smoothstep(0.478, 0.494, T.max(f.x, f.y)).mul(T.smoothstep(0.5, 0.1, T.fwidth(q.x).add(T.fwidth(q.y)))), b = brus(T.positionGeometry.xz, 0.9)
  m.colorNode = T.vec3(0.3, 0.295, 0.28).mul(T.hash(cell.x.add(cell.y.mul(57)).add(300)).mul(0.22).add(0.86)).mul(b.y.mul(0.4).add(0.78)).mul(fog.mul(0.6).oneMinus())
  medSno(m)
  const plattor = new Mesh(g, medLyktsken(m))
  plattor.receiveShadow = true
  return { sten: kanter.map((q) => iVarldsklot(kantstensnat({ kanter: [q], prov: () => -9 }, 'mellan', kval === 'lag'))), plattor }
}
