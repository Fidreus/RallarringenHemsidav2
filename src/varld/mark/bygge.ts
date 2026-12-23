// Samlar många små delar till en enda geometri: färg, råhet och slag per hörn, ett ritanrop per material.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Quaternion, Vector3 } from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

export type V3 = [number, number, number]
/** slag: 0 = slätt, 1 = trä, 2 = betong, 3 = väv, 4 = gjutjärn */
export interface Yta { farg: number | V3; ra?: number; metall?: number; slag?: number }
const q = new Quaternion(), v = new Vector3(), c = new Color()
const enhet = new Vector3(1, 1, 1)
export const matris = (p: V3, r: V3 = [0, 0, 0], s: V3 | number = 1) => new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...r)), typeof s === 'number' ? enhet.clone().multiplyScalar(s) : new Vector3(...s))

export class Bygge {
  delar: BufferGeometry[] = []
  /** Yttre matris för allt som läggs till (t.ex. en möbels plats). */
  bas = new Matrix4()
  /** grans = minsta radie som ger rundade kanter, varv = andel av svarvarnas sidor. Enklare delar i lägre kvalitet. */
  constructor(private grans = 0, private varv = 1) {}
  lagg(g: BufferGeometry, y: Yta, m?: Matrix4) {
    const o = g.index ? g.clone() : mergeVertices(g)
    for (const n of Object.keys(o.attributes)) if (n !== 'position' && n !== 'normal') o.deleteAttribute(n)
    o.clearGroups()
    // Textur-läge i delens egen ram: följer med hur delen än vrids
    o.setAttribute('egen', o.attributes.position.clone())
    o.setAttribute('egenN', o.attributes.normal.clone())
    if (m) o.applyMatrix4(m)
    o.applyMatrix4(this.bas)
    const n = o.attributes.position.count, f = new Float32Array(n * 3), yt = new Float32Array(n * 3)
    if (typeof y.farg === 'number') { c.set(y.farg) } else c.setRGB(...y.farg)
    for (let i = 0; i < n; i++) { f[i * 3] = c.r; f[i * 3 + 1] = c.g; f[i * 3 + 2] = c.b; yt[i * 3] = y.ra ?? 0.6; yt[i * 3 + 1] = y.metall ?? 0; yt[i * 3 + 2] = y.slag ?? 0 }
    o.setAttribute('farg', new BufferAttribute(f, 3))
    o.setAttribute('yta', new BufferAttribute(yt, 3))
    this.delar.push(o)
    return o
  }
  /** Låda med rundade kanter (radie 0 = enkel låda), mitten i p. */
  lada(b: number, h: number, d: number, y: Yta, p: V3, r?: V3, radie = 0.004, seg = 1) {
    if (!radie || radie < this.grans) return this.lagg(new BoxGeometry(b, h, d), y, matris(p, r))
    return this.lagg(new RoundedBoxGeometry(b, h, d, seg, Math.min(radie, b / 2.01, h / 2.01, d / 2.01)), y, matris(p, r))
  }
  /** Rör eller list mellan två punkter. platt = [bredd, tjocklek] ger rektangulär profil. */
  stang(a: V3, b: V3, y: Yta, profil: number | [number, number], sidor = 8) {
    const p = new Vector3(...a), d = new Vector3(...b).sub(p), l = d.length()
    q.setFromUnitVectors(v.set(0, 1, 0), d.clone().normalize())
    const m = new Matrix4().compose(p.addScaledVector(d, 0.5), q, enhet)
    if (typeof profil === 'number') return this.lagg(ror(profil, l, this.sidor(sidor)), y, m)
    if (this.grans) return this.lagg(new BoxGeometry(profil[0], l, profil[1]), y, m)
    return this.lagg(new RoundedBoxGeometry(profil[0], l, profil[1], 1, Math.min(...profil) * 0.3), y, m)
  }
  svarv(p: [number, number][], y: Yta, var_: V3, sidor = 20) { return this.lagg(svarv(p, this.sidor(sidor)), y, matris(var_)) }
  private sidor(n: number) { return Math.max(5, Math.round(n * this.varv)) }
  klar() { const g = mergeGeometries(this.delar); this.delar.forEach((d) => d.dispose()); this.delar = []; return g }
}

function ror(r: number, l: number, n: number) {
  return svarv([[0, -l / 2], [r, -l / 2], [r, l / 2], [0, l / 2]], n)
}
/** Rotationskropp runt y av [radie, höjd], nerifrån och upp. Skarpa hörn får egna normaler. */
export function svarv(p: [number, number][], n: number) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = []
  for (let i = 1; i < p.length; i++) {
    const [r0, y0] = p[i - 1], [r1, y1] = p[i], dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1, nr = dy / l, ny = -dr / l, b = pos.length / 3
    for (let k = 0; k <= n; k++) { const a = (k / n) * Math.PI * 2, s = Math.sin(a), co = Math.cos(a); pos.push(r0 * s, y0, r0 * co, r1 * s, y1, r1 * co); nor.push(nr * s, ny, nr * co, nr * s, ny, nr * co) }
    for (let k = 0; k < n; k++) { const a = b + k * 2; if (r0 > 1e-6) idx.push(a, a + 2, a + 1); if (r1 > 1e-6) idx.push(a + 1, a + 2, a + 3); }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setIndex(idx)
  return g
}
