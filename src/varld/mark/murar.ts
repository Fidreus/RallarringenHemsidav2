// Murblock av råhuggen betong, stenbumlingar, kullersten och grus.
import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardNodeMaterial, Quaternion, Vector3 } from 'three/webgpu'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { SNOFARG, medSno, snomask } from '../miljo'
import { slump } from '../slump'
import { KLOTBUSKE, MURAR, MURHOJD, STENBUMLINGAR } from '../tomt'
import type { Kvalitet } from '../typer'
import { T, brus, brusCpu, markTextur, type Nod } from './brus'
import { GARAGEGANG, sdRabatt } from './former'
import { textur } from '../texturer'

// --- Mur ---
type Block = { x: number; y: number; z: number; l: number; h: number; d: number; rot?: number; grov?: number; ton: number; fog?: number } // fog: 1 vänster, 2 höger, 4 ovan har en granne
/** Ett block: tätt rutnät med fasade kanter och huggen framsida (+z). */
function block(b: Block, fro: number, seg: number) {
  const f = 0.009, led = (l: number, n: number) => { const a = [0, f]; for (let i = 1; i < n; i++) a.push(f + ((l - 2 * f) * i) / n); a.push(l - f, l); return a.map((v) => v - l / 2) }
  const X = led(b.l, seg), Y = led(b.h, seg > 2 ? 3 : 1), Z = led(b.d, seg > 2 ? 3 : 1), id = new Map<string, number>(), pos: number[] = [], idx: number[] = [], ljus: number[] = [], fog = b.fog ?? 0
  const nx = X.length - 1, ny = Y.length - 1, nz = Z.length - 1, c = Math.cos(b.rot ?? 0), s = Math.sin(b.rot ?? 0)
  const n3 = (u: number, v: number, sk: number, k: 0 | 1 | 2 | 3) => brusCpu(k, u + fro * 1.7, v + fro * 0.9, sk) - 0.5
  const nod = (i: number, j: number, k: number) => {
    const key = `${i},${j},${k}`
    let n = id.get(key)
    if (n === undefined) {
      n = pos.length / 3
      id.set(key, n)
      let x = X[i], y = Y[j], z = Z[k]
      const kant = +(i === 0 || i === nx) + +(j === 0 || j === ny) + +(k === 0 || k === nz)
      if (kant > 1) { const e = 0.0045 * (1 + 1.6 * Math.max(0, n3(x * 3, y * 3 + z * 3, 1, 2))); x -= Math.sign(x) * (i === 0 || i === nx ? e : 0); y -= Math.sign(y) * (j === 0 || j === ny ? e : 0); z -= Math.sign(z) * (k === 0 || k === nz ? e : 0) }
      const g = b.grov ?? 1
      if (k === nz) z += g * (n3(x, y, 0.55, 0) * 0.03 + n3(x, y, 0.5, 2) * 0.012) * (kant > 1 ? 0.5 : 1)
      if (j === ny) y += n3(x, z, 0.8, 0) * 0.006
      x += n3(y, z, 0.7, 1) * 0.004
      ljus.push(j === 0 || (fog & 1 && i === 0) || (fog & 2 && i === nx) || (fog & 4 && j === ny) ? 0.22 : 1)
      pos.push(b.x + x * c - z * s, b.y + y, b.z + x * s + z * c)
    }
    return n
  }
  const ruta = (a: number, b2: number, c2: number, d: number) => idx.push(a, b2, c2, a, c2, d)
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) ruta(nod(i, j, nz), nod(i + 1, j, nz), nod(i + 1, j + 1, nz), nod(i, j + 1, nz)) //  fram
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) ruta(nod(i, ny, k + 1), nod(i + 1, ny, k + 1), nod(i + 1, ny, k), nod(i, ny, k)) // ovan
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) { ruta(nod(nx, j, k + 1), nod(nx, j, k), nod(nx, j + 1, k), nod(nx, j + 1, k + 1)); ruta(nod(0, j, k), nod(0, j, k + 1), nod(0, j + 1, k + 1), nod(0, j + 1, k)) }
  for (let i = 0; i < nx; i++) ruta(nod(i + 1, 0, 0), nod(i, 0, 0), nod(i, ny, 0), nod(i + 1, ny, 0)) // baksidan syns knappt: en rad
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const N = pos.length / 3, uv = new Float32Array(N * 2), ton = new Float32Array(N * 2)
  for (let n = 0; n < N; n++) {
    const lx = (pos[n * 3] - b.x) * c + (pos[n * 3 + 2] - b.z) * s, lz = -(pos[n * 3] - b.x) * s + (pos[n * 3 + 2] - b.z) * c
    uv[n * 2] = lx + lz * 0.8 + fro * 0.37; uv[n * 2 + 1] = pos[n * 3 + 1] - lz + fro * 0.61
    ton[n * 2] = b.ton; ton[n * 2 + 1] = ljus[n]
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setAttribute('ton', new BufferAttribute(ton, 2))
  return g
}
/** Rad av block mellan x0 och x1 med förskjutna fogar. */
function murrad(ut: Block[], r: () => number, x0: number, x1: number, y0: number, y1: number, z: number, d: number, forskjut: number, L = 0.41) {
  for (let x = x0 - forskjut * L; x < x1 - 0.02; x += L) {
    const a = Math.max(x, x0), b = Math.min(x + L, x1)
    if (b - a < 0.07) continue
    ut.push({ x: (a + b) / 2, y: (y0 + y1) / 2 + (r() - 0.5) * 0.003, z: z + (r() - 0.5) * 0.007, l: b - a - 0.004, h: y1 - y0 - 0.003, d, rot: (r() - 0.5) * 0.012, ton: r(), fog: (a > x0 + 0.01 ? 1 : 0) + (b < x1 - 0.01 ? 2 : 0) + (y1 < 0.2 ? 4 : 0) })
  }
}
export function murar(kval: Kvalitet) {
  const r = slump(300), B: Block[] = [], H = MURHOJD, [m1, m2] = MURAR
  // Tre skift: ett halvt nergrävt, ett helt och täckstenen
  const mur = (x0: number, x1: number, z0: number, z1: number, topp = H) => {
    const z = (z0 + z1) / 2, d = z1 - z0
    murrad(B, r, x0, x1, -0.09, 0.05, z, d, 0.1); murrad(B, r, x0, x1, 0.05, topp - 0.13, z, d, 0.55); murrad(B, r, x0, x1, topp - 0.13, topp, z + 0.004, d + 0.012, 0.02)
  }
  const stolpe = (x: number, z: number, b: number, d: number, h: number) => { for (const [y0, y1] of [[-0.09, 0.05], [0.05, 0.17], [0.17, h - 0.125], [h - 0.125, h]]) if (y1 - y0 > 0.03) B.push({ x: x + (r() - 0.5) * 0.004, y: (y0 + y1) / 2, z, l: b + (y1 === h ? 0.012 : 0), h: y1 - y0 - 0.003, d: d + (y1 === h ? 0.012 : 0), rot: (r() - 0.5) * 0.014, ton: r() * 0.8 }) }
  mur(m1.x0 + 0.1, m1.x1 - 0.44, m1.z0 + 0.03, m1.z1 - 0.02)
  stolpe(m1.x1 - 0.215, (m1.z0 + m1.z1) / 2, 0.43, 0.36, 0.42)
  stolpe(m1.x0 - 0.05, 6.72, 0.3, 0.32, 0.27)
  stolpe(m2.x0 + 0.225, m2.z0 + 0.13, 0.45, 0.6, 0.42)
  mur(m2.x0 + 0.455, m2.x1, m2.z0, m2.z1)
  // Kantmurar kring rabatterna vid 64
  const lag = (x0: number, x1: number, z: number) => { murrad(B, r, x0, x1, -0.04, 0.11, z, 0.26, 0.4, 0.4); murrad(B, r, x0, x1, 0.11, 0.24, z, 0.27, 0, 0.4) }
  lag(16.4, 20.95, 6.45); lag(22.5, 26.6, 6.3)
  for (const x of [16.53, 20.8, 22.6]) for (let z = 5.1; z < 6.25; z += 0.4) for (const y of [0.035, 0.175]) B.push({ x, y, z: z + 0.1, l: 0.39, h: 0.14, d: 0.26, rot: Math.PI / 2 * (x < 17 || x > 22 ? 1 : -1), ton: r() })
  // Mörk kärna så att fogarna inte släpper igenom ljus
  const karna: Block[] = [[m1.x0 + 0.12, m1.x1 - 0.03, m1.z0 + 0.06, m1.z1 - 0.06, H - 0.02], [m1.x0 - 0.17, m1.x0 + 0.12, 6.6, 6.84, 0.24], [m2.x0 + 0.03, m2.x1 - 0.02, m2.z0 + 0.03, m2.z1 - 0.04, H - 0.02], [16.45, 20.9, 6.36, 6.54, 0.22], [22.55, 26.55, 6.21, 6.39, 0.22], [m1.x1 - 0.4, m1.x1 - 0.03, m1.z0 + 0.03, m1.z1 - 0.03, 0.4], [m2.x0 + 0.03, m2.x0 + 0.42, m2.z0 - 0.13, m2.z0 + 0.4, 0.4]].map(([a, b, c, d, h]) => ({ x: (a + b) / 2, y: h / 2 - 0.03, z: (c + d) / 2, l: b - a, h: h + 0.06, d: d - c, grov: 0, ton: -1.6 }))
  const g = mergeGeometries([...karna.map((b) => block(b, 0, 1)), ...B].map((b, i) => b instanceof BufferGeometry ? b : block(b, i, kval === 'lag' || b.x > 14 ? 2 : kval === 'mellan' ? 3 : 5)))
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), uv = T.uv(), ton = T.attribute('ton', 'vec2'), P = T.positionGeometry, N = T.normalGeometry
  const tf = T.texture(markTextur('betong').f, uv.div(0.85)).rgb, tn = T.texture(textur('mark/hugget_n.jpg'), uv.div(0.62)), flack = brus(T.vec2(P.x.add(P.z.mul(0.7)), P.y.add(P.z)), 1.3), stort = brus(T.vec2(P.x, P.y.mul(3).add(P.z)), 4.1)
  const ovan = T.smoothstep(0.55, 0.95, N.y)
  let f: Nod = T.mix(T.vec3(0.128, 0.135, 0.136), T.vec3(0.212, 0.219, 0.212), ton.x.max(0)).mul(T.mix(0.93, 1.18, ovan)).mul(T.mix(1, 0.15, T.step(ton.x, -0.5)))
  f = f.mul(tf.sub(0.5).mul(1.1).add(1)).mul(T.smoothstep(0.2, 0.75, tn.z).mul(0.45).add(0.68)).mul(flack.x.mul(0.45).add(0.78))
  f = f.mul(ton.y) // mörkt inne i fogarna
  // Fukt och alger nertill, lavfläckar ovanpå
  f = T.mix(f, T.vec3(0.055, 0.062, 0.036), T.smoothstep(0.13, -0.02, P.y.add(flack.y.sub(0.5).mul(0.16))).mul(0.6))
  f = T.mix(f, T.vec3(0.3, 0.31, 0.26), T.smoothstep(0.66, 0.78, stort.z.mul(0.6).add(flack.z.mul(0.45))).mul(ovan).mul(0.45))
  m.colorNode = f
  m.roughnessNode = T.float(0.93)
  const l = tn.xy.mul(2).sub(1).mul(T.mix(0.75, 0.3, ovan)), a = N.abs()
  m.normalNode = T.transformNormalToView(T.normalize(N.add(T.vec3(l.x.mul(a.z.add(a.y)), l.y.mul(a.z.add(a.x)), l.y.mul(a.y).add(l.x.mul(a.x)))) as Nod))
  // Snö bara på krönet, inte på varje liten avsats i fogarna
  const sn = (snomask({ lutning: [0.7, 0.95], brus: 0.5 }) as Nod).mul(T.smoothstep(0.215, 0.235, P.y))
  m.colorNode = T.mix(m.colorNode as Nod, T.color(SNOFARG), sn)
  const o = new Mesh(g, m)
  o.castShadow = o.receiveShadow = true
  return o
}

// --- Sten ---
/** Rund sten: klot kapat av några plan, sedan ojämnheter. Enhetsradie. */
export function stenform(fro: number, detalj: number, plan: number, grov: number) {
  const r = slump(fro), g = mergeVertices(new IcosahedronGeometry(1, detalj).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, v = new Vector3()
  const P = Array.from({ length: plan }, () => { const n = new Vector3(r() - 0.5, (r() - 0.35) * 0.8, r() - 0.5).normalize(); return { n, d: 0.66 + r() * 0.26 } })
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    let R = 1
    // Mjuk kapning ger rundade åsar
    for (const { n, d } of P) { const c = v.dot(n); if (c > 0.05) { const k = d / c, h = Math.max(0.12 - Math.abs(R - k), 0) / 0.12; R = Math.min(R, k) - h * h * 0.03 } }
    const b = (s: number, k: 0 | 1 | 2 | 3) => (brusCpu(k, v.x * 0.5 + v.y * 0.31 + fro, v.z * 0.5 - v.y * 0.27, s) - 0.5)
    R += grov * (b(2.6, 0) * 0.42 + b(1.7, 2) * 0.1 + b(1.3, 3) * 0.035)
    p.setXYZ(i, v.x * R, v.y * R, v.z * R)
  }
  g.computeVertexNormals()
  return g
}
const stenfarg = (g: BufferGeometry, f: [number, number, number], fro: number) => { const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([...f, fro], i * 4); g.setAttribute('ton', new BufferAttribute(a, 4)); return g }

export function stenar(kval: Kvalitet) {
  const r = slump(77), ut: BufferGeometry[] = [], M = new Matrix4(), q = new Quaternion(), Y = new Vector3(0, 1, 0), fin = kval === 'lag' ? 0 : 1
  STENBUMLINGAR.forEach((s, i) => {
    const g = stenform(i ? 905 : 411, fin ? 11 : 6, i ? 9 : 7, i ? 1.05 : 0.8)
    g.applyMatrix4(M.compose(new Vector3(s.x, s.h * 0.3, s.z), q.setFromAxisAngle(Y, i ? 0.5 : -0.35), new Vector3(s.r * 1.06, s.h * 0.78, s.r * (i ? 0.8 : 0.86))))
    ut.push(stenfarg(g, i ? [0.4, 0.345, 0.3] : [0.235, 0.232, 0.225], i * 3.7))
  })
  // Kullerstenarna i rabatten (runt 3.1, 5.4) och de ljusa vid husväggen
  const lagg = (x: number, z: number, s: number, f: [number, number, number], d: number) => {
    const g = stenform(1000 + Math.floor(r() * 1e4), d, 4 + Math.floor(r() * 4), 0.9)
    q.setFromAxisAngle(new Vector3(r() - 0.5, 2, r() - 0.5).normalize(), r() * 6.3)
    g.applyMatrix4(M.compose(new Vector3(x, s * 0.3, z), q, new Vector3(s, s * (0.55 + r() * 0.25), s * (0.62 + r() * 0.3))))
    ut.push(stenfarg(g, f, r() * 9))
  }
  const gra = (): [number, number, number] => { const v = 0.13 + r() * 0.2, w = r() * 0.03; return [v + w, v, v - w * 0.7] }
  lagg(2.62, 5.25, 0.3, [0.2, 0.21, 0.225], 5 * fin + 1)
  for (let i = 0; i < 30; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 0.52; lagg(3.1 + Math.cos(a) * d * 1.05, 5.45 + Math.sin(a) * d, 0.06 + r() * r() * 0.13, r() < 0.12 ? [0.42, 0.4, 0.37] : gra(), 2 * fin + 1) }
  for (let i = 0; i < 52; i++) { const vit = i < 30, x = vit ? 0.12 + r() * r() * 1.5 : 1 + r() * 3.1, z = 2.8 + r() * 0.3; lagg(x, z, vit ? 0.045 + r() * 0.06 : 0.03 + r() * 0.05, r() < (vit ? 0.62 : 0.25) ? [0.5 + r() * 0.12, 0.46, 0.41] : gra(), fin + 1) }
  for (let i = 0; i < 3; i++) lagg(3.55 + r() * 0.5, 2.88 + r() * 0.15, 0.09 + r() * 0.05, [0.44, 0.41, 0.37], 3)
  const g = mergeGeometries(ut), m = new MeshStandardNodeMaterial({ metalness: 0 }), ton = T.attribute('ton', 'vec4'), P = T.positionGeometry, N = T.normalGeometry
  // Triplanar granit
  const t = markTextur('berg'), w0 = N.abs().pow(4), w = w0.div(w0.x.add(w0.y).add(w0.z)), S = P.div(0.75).add(ton.w)
  const prov = (tx: Nod) => T.texture(tx, S.zy).mul(w.x).add(T.texture(tx, S.xz).mul(w.y)).add(T.texture(tx, S.xy).mul(w.z))
  const tf = prov(t.f).rgb, tn = prov(t.n), prick = brus(P.xz.add(P.y.mul(0.83)), 0.31), flack = brus(P.xz.add(P.yy.mul(0.7)), 1.1)
  let f: Nod = ton.xyz.mul(tf.sub(0.5).mul(1.25).add(1).max(0.2))
  f = f.mul(prick.w.mul(0.7).add(0.62)).mul(prick.z.mul(0.3).add(0.85)) // kornig granit
  f = T.mix(f, T.vec3(0.1, 0.11, 0.05), T.smoothstep(0.09, -0.02, P.y.sub(flack.x.mul(0.1))).mul(0.65))
  f = T.mix(f, T.vec3(0.36, 0.37, 0.31), T.smoothstep(0.66, 0.74, flack.z.mul(0.55).add(flack.x.mul(0.5))).mul(T.smoothstep(0.1, 0.8, N.y)).mul(0.5)) // lav
  m.colorNode = f
  m.roughnessNode = T.float(0.88)
  const l = tn.xy.mul(2).sub(1).mul(0.6)
  m.normalNode = T.transformNormalToView(T.normalize(N.add(T.vec3(l.x, l.y.mul(0.5), l.y)).add(prick.xyz.sub(0.5).mul(0.22))))
  medSno(m, { lutning: [0.45, 0.8], brus: 0.3 })
  const o = new Mesh(g, m)
  o.castShadow = o.receiveShadow = true
  return o
}

/** Löst grus ovanpå grusytorna: en stenform, många instanser. */
export function losgrus(kval: Kvalitet) {
  const n = kval === 'hog' ? 1900 : kval === 'mellan' ? 1100 : 400, r = slump(515), g = stenform(4242, 0, 0, 1.3), M = new Matrix4(), q = new Quaternion(), f = new Color()
  const m = new MeshStandardNodeMaterial({ metalness: 0, roughness: 0.92, flatShading: true }), o = new InstancedMesh(g, m, n)
  for (let i = 0; i < n;) {
    const val = r()
    let x: number, z: number, s = 0.008 + r() * 0.011
    if (val < 0.68) { x = -0.1 + r() * 4.2; z = 4.3 + r() * 2.2; if (sdRabatt(x, z) > -0.02 || Math.hypot(x - KLOTBUSKE.x, z - KLOTBUSKE.z) < 0.85) continue }
    else if (val < 0.86) { x = r() * 4.2; z = 2.74 + r() * 0.4 }
    else if (val < 0.93) { x = GARAGEGANG.x0 + r() * 1.3; z = -0.7 - r() * 5; s *= 1.2 }
    else { const sida = r() < 0.5; x = -2 + r() * 22; z = sida ? 6.95 + r() * r() * 0.5 : 13.5 - r() * r() * 0.5; s *= 0.5 } // enstaka småsten som dragits ut på gatan
    q.setFromAxisAngle(new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), r() * 6.3)
    o.setMatrixAt(i, M.compose(new Vector3(x, s * 0.35, z), q, new Vector3(s, s * (0.6 + r() * 0.4), s * (0.7 + r() * 0.4))))
    const v = 0.16 + r() * 0.24, rosa = r() * 0.07
    o.setColorAt(i++, f.setRGB(v + rosa, v, v - rosa * 0.25))
  }
  o.receiveShadow = true
  return o
}
