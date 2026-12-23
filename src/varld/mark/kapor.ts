// Snö ovanpå murar, stenar, kärl, skåp och möbler. Växer från underlaget med uSno.
import { BufferAttribute, BufferGeometry, Mesh, Vector3 } from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { uSno } from '../miljo'
import { ELSKAP, GATLYKTA, MURAR, MURHOJD, SOPKARL, STENBUMLINGAR } from '../tomt'
import type { Kvalitet } from '../typer'
import { T, brusCpu } from './brus'
import { klamp } from './former'
import { STOLAR, TRADGARDSLAMPA, UTEBORD } from './prylar'
import { snomaterial } from './sno'

/** En limpa snö på en vågrät yta. rund = 1 ger rund platta. */
function kapa(cx: number, cz: number, b: number, d: number, y: number, h: number, rot = 0, rund = 0, tathet = 0.045): BufferGeometry {
  const nx = Math.max(5, Math.min(180, Math.round(b / tathet))), nz = Math.max(5, Math.round(d / tathet)), pos: number[] = [], bas: number[] = [], idx: number[] = [], c = Math.cos(rot), s = Math.sin(rot)
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    let u = (i / nx) * 2 - 1, v = (j / nz) * 2 - 1
    if (rund) { const m = Math.max(Math.abs(u), Math.abs(v)), l = Math.hypot(u, v) || 1; u = (u * m) / l; v = (v * m) / l }
    // Kantavstånd i meter ger en rund valk, ytterst går snön ner över kanten
    const rr = Math.min(h * 0.95, Math.min(b, d) * 0.42), kx = klamp(((1 - Math.abs(u)) * (b / 2)) / rr), kz = klamp(((1 - Math.abs(v)) * (d / 2)) / rr)
    const k = rund ? klamp(((1 - Math.hypot(u, v)) * (b / 2)) / rr) : 1 - Math.min(1, Math.hypot(1 - kx, 1 - kz))
    const lx = (u * b) / 2, lz = (v * d) / 2, x = cx + lx * c + lz * s, z = cz - lx * s + lz * c
    const n = 0.72 + 0.42 * brusCpu(0, x, z, 2.7) + 0.24 * (brusCpu(2, x, z, 1.6) - 0.5)
    pos.push(x + (brusCpu(2, x, z + 9, 1.1) - 0.5) * 0.03, y - 0.012 + h * n * Math.sqrt(1 - (1 - k) * (1 - k)), z + (brusCpu(2, x + 9, z, 1.1) - 0.5) * 0.03)
    bas.push(y - 0.03)
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, q = a + nx + 1; idx.push(a, q, a + 1, a + 1, q, q + 1) }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('bas', new BufferAttribute(new Float32Array(bas), 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
/** Snöhuva på en rund sten: en utvidgad kupa. */
function huva(x: number, z: number, r: number, h: number, t: number): BufferGeometry {
  const g = kapa(x, z, r * 1.72, r * 1.5, 0, 0.01, -0.3, 1, 0.05), p = g.attributes.position, b = g.attributes.bas, v = new Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    // Snön klättrar olika långt ner runt stenen
    const v0 = Math.atan2(v.z - z, v.x - x), n = brusCpu(0, v.x, v.z, 1.9), d = Math.hypot(v.x - x, v.z - z) / (r * (0.76 + 0.2 * brusCpu(1, Math.cos(v0) * 0.5 + x, Math.sin(v0) * 0.5 + z, 2.1))), k = Math.sqrt(Math.max(0, 1 - Math.min(1, d) ** 2 * 0.86))
    p.setY(i, h * (0.34 + 0.66 * k) + t * (0.7 + 0.6 * n) * Math.sqrt(Math.max(0, 1 - d * d)) - 0.015 - 0.05 * d * d)
    b.setX(i, h * 0.3)
  }
  g.computeVertexNormals()
  return g
}

export function snokapor(kval: Kvalitet) {
  const [m1, m2] = MURAR, H = MURHOJD, tt = kval === 'lag' ? 0.11 : 0.05, ut = [
    kapa((m1.x0 + m1.x1 - 0.44) / 2, (m1.z0 + m1.z1) / 2, m1.x1 - m1.x0 - 0.43, m1.z1 - m1.z0 + 0.03, H, 0.095, 0, 0, tt),
    kapa(m1.x1 - 0.22, (m1.z0 + m1.z1) / 2, 0.46, 0.46, 0.42, 0.1, 0, 0, tt),
    kapa(m2.x0 + 0.22, (m2.z0 + m2.z1) / 2, 0.46, 0.46, 0.42, 0.1, 0, 0, tt),
    kapa((m2.x0 + m2.x1 + 0.44) / 2, (m2.z0 + m2.z1) / 2, m2.x1 - m2.x0 - 0.43, m2.z1 - m2.z0 + 0.03, H, 0.1, 0, 0, tt),
    kapa(18.67, 6.45, 4.55, 0.3, 0.24, 0.1, 0, 0, tt * 2), kapa(24.55, 6.3, 4.1, 0.3, 0.24, 0.1, 0, 0, tt * 2),
    ...STENBUMLINGAR.map((s) => huva(s.x, s.z, s.r, s.h - 0.06, 0.075)),
    kapa(2.62, 5.25, 0.4, 0.3, 0.14, 0.09, 0, 1, 0.06),
    ...SOPKARL.map((k, i) => kapa(k.x, k.z, 0.68, 0.57, 1.035, 0.11, -0.12 + i * 0.2, 0, 0.06)),
    kapa(ELSKAP.x - 0.22, ELSKAP.z + 0.02, 0.3, 0.24, ELSKAP.h, 0.085, 0.12),
    kapa(UTEBORD.x, UTEBORD.z, UTEBORD.r * 2, UTEBORD.r * 2, UTEBORD.h, 0.05, 0, 1),
    ...STOLAR.map((s) => kapa(s.x, s.z, 0.47, 0.4, 0.42, 0.04, s.rot)),
    kapa(TRADGARDSLAMPA.x + 0.025, TRADGARDSLAMPA.z + 0.03, 0.18, 0.18, TRADGARDSLAMPA.h + 0.012, 0.055, 0, 1, 0.03),
    kapa(GATLYKTA.x, GATLYKTA.z + 1.02, 0.23, 0.6, GATLYKTA.h + 0.17, 0.05)
  ]
  const mat = snomaterial()
  mat.positionNode = T.vec3(T.positionGeometry.x, T.mix(T.attribute('bas', 'float'), T.positionGeometry.y, T.smoothstep(0, 1, uSno)), T.positionGeometry.z)
  const o = new Mesh(mergeGeometries(ut), mat)
  o.castShadow = o.receiveShadow = true
  return o
}
