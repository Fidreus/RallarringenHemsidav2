// Murblock av råhuggen betong, stenbumlingar, kullersten och grus.
import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardNodeMaterial, Quaternion, Vector3 } from 'three/webgpu'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { SNOFARG, medSno, snomask, uSno } from '../miljo'
import { slump } from '../slump'
import { GATA, KLOTBUSKE, MURAR, MURHOJD, RABATT, STENBUMLINGAR } from '../tomt'
import type { Kvalitet } from '../typer'
import { T, brus, brusCpu, markTextur, type Nod } from './brus'
import { GARAGEGANG, sdRabatt } from './former'
import { textur } from '../texturer'

// --- Mur ---
type Block = { x: number; y: number; z: number; l: number; h: number; d: number; rot?: number; grov?: number; ton: number; fog?: number } // fog: 1 vänster, 2 höger, 4 ovan har en granne
/** Ett block: tätt rutnät med fasade kanter och huggen framsida (+z). */
function block(b: Block, fro: number, seg: number) {
  const f = 0.01, led = (l: number, n: number) => { const a = [0, f]; for (let i = 1; i < n; i++) a.push(f + ((l - 2 * f) * i) / n); a.push(l - f, l); return a.map((v) => v - l / 2) }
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
      if (kant > 1) { const e = 0.006 * (1 + 1.6 * Math.max(0, n3(x * 3, y * 3 + z * 3, 1, 2))); x -= Math.sign(x) * (i === 0 || i === nx ? e : 0); y -= Math.sign(y) * (j === 0 || j === ny ? e : 0); z -= Math.sign(z) * (k === 0 || k === nz ? e : 0) }
      const g = b.grov ?? 1
      if (k === nz) z += g * (n3(x, y, 0.55, 0) * 0.03 + n3(x, y, 0.5, 2) * 0.012) * (kant > 1 ? 0.5 : 1)
      if (j === ny) y += n3(x, z, 0.8, 0) * 0.006
      x += n3(y, z, 0.7, 1) * 0.004
      ljus.push(j === 0 || (fog & 1 && i === 0) || (fog & 2 && i === nx) || (fog & 4 && j === ny) ? 0.4 : 1)
      pos.push(b.x + x * c - z * s, b.y + y, b.z + x * s + z * c)
    }
    return n
  }
  const ruta = (a: number, b2: number, c2: number, d: number) => idx.push(a, b2, c2, a, c2, d)
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) ruta(nod(i, j, nz), nod(i + 1, j, nz), nod(i + 1, j + 1, nz), nod(i, j + 1, nz)) //  fram
  // Ytor som vetter mot ett grannblock syns inte: bara kanten närmast fogen ritas
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) if (!(fog & 4) || k === nz - 1) ruta(nod(i, ny, k + 1), nod(i + 1, ny, k + 1), nod(i + 1, ny, k), nod(i, ny, k)) // ovan
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
    if (!(fog & 2) || k === nz - 1) ruta(nod(nx, j, k + 1), nod(nx, j, k), nod(nx, j + 1, k), nod(nx, j + 1, k + 1))
    if (!(fog & 1) || k === nz - 1) ruta(nod(0, j, k), nod(0, j, k + 1), nod(0, j + 1, k + 1), nod(0, j + 1, k))
  }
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
    ut.push({ x: (a + b) / 2, y: (y0 + y1) / 2 + (r() - 0.5) * 0.003, z: z + (r() - 0.5) * 0.008, l: b - a - 0.0035, h: y1 - y0 - 0.003, d, rot: (r() - 0.5) * 0.024, ton: r(), fog: (a > x0 + 0.01 ? 1 : 0) + (b < x1 - 0.01 ? 2 : 0) + (y1 < 0.2 ? 4 : 0) })
  }
}
export function murar(kval: Kvalitet) {
  const r = slump(300), B: Block[] = [], H = MURHOJD, [m1, m2] = MURAR
  // Tre skift: ett halvt nergrävt, ett helt och täckstenen
  const mur = (x0: number, x1: number, z0: number, z1: number, topp = H) => {
    const z = (z0 + z1) / 2, d = z1 - z0
    murrad(B, r, x0, x1, -0.09, 0.05, z, d, 0.1); murrad(B, r, x0, x1, 0.05, topp - 0.13, z, d, 0.55); murrad(B, r, x0, x1, topp - 0.13, topp, z + 0.004, d + 0.012, 0.02)
  }
  // Stolpen: två block i varje skift, delade åt varannat håll, och en hel täcksten
  const stolpe = (x: number, z: number, b: number, h: number) => {
    const skift = [[-0.09, 0.05], [0.05, 0.17], [0.17, h - 0.125], [h - 0.125, h]].filter(([a, c]) => c - a > 0.03)
    skift.forEach(([y0, y1], i) => {
      const o = { y: (y0 + y1) / 2, h: y1 - y0 - 0.003, rot: (r() - 0.5) * 0.02 }
      if (y1 === h) B.push({ ...o, x, z, l: b + 0.012, d: b + 0.012, ton: r() * 0.8 })
      else for (const s of [-1, 1]) {
        const del = 0.5 + s * 0.09, m = s * (b / 2) * (1 - del) // 41 och 59 procent av bredden
        B.push(i % 2 ? { ...o, x: x + m, z: z + (r() - 0.5) * 0.006, l: b * del - 0.0035, d: b, ton: r() * 0.9, fog: 4 + (s < 0 ? 2 : 1) } : { ...o, x: x + (r() - 0.5) * 0.006, z: z + m, l: b, d: b * del - 0.0035, ton: r() * 0.9, fog: 4 })
      }
    })
  }
  const mz1 = (m1.z0 + m1.z1) / 2, mz2 = (m2.z0 + m2.z1) / 2, S = 0.44
  mur(m1.x0, m1.x1 - S - 0.004, m1.z0, m1.z1)
  stolpe(m1.x1 - S / 2, mz1, S, 0.42)
  stolpe(m2.x0 + S / 2, mz2, S, 0.42)
  mur(m2.x0 + S + 0.004, m2.x1, m2.z0, m2.z1)
  // Kantmurar kring rabatterna vid 64
  const lag = (x0: number, x1: number, z: number) => { murrad(B, r, x0, x1, -0.04, 0.11, z, 0.26, 0.4, 0.4); murrad(B, r, x0, x1, 0.11, 0.24, z, 0.27, 0, 0.4) }
  lag(16.4, 20.95, 6.45); lag(22.5, 26.6, 6.3)
  for (const x of [16.53, 20.8, 22.6]) for (let z = 5.1; z < 6.25; z += 0.4) for (const y of [0.035, 0.175]) B.push({ x, y, z: z + 0.1, l: 0.39, h: 0.14, d: 0.26, rot: Math.PI / 2 * (x < 17 || x > 22 ? 1 : -1), ton: r() })
  // Mörk kärna så att fogarna inte släpper igenom ljus
  const karna: Block[] = [[m1.x0 + 0.02, m1.x1 - 0.03, m1.z0 + 0.025, m1.z1 - 0.035, H - 0.02], [m2.x0 + 0.03, m2.x1 - 0.02, m2.z0 + 0.025, m2.z1 - 0.035, H - 0.02], [16.45, 20.9, 6.36, 6.54, 0.22], [22.55, 26.55, 6.21, 6.39, 0.22], [m1.x1 - S + 0.02, m1.x1 - 0.03, mz1 - S / 2 + 0.03, mz1 + S / 2 - 0.04, 0.4], [m2.x0 + 0.02, m2.x0 + S - 0.02, mz2 - S / 2 + 0.03, mz2 + S / 2 - 0.04, 0.4], ...[16.53, 20.8, 22.6].map((x) => [x - 0.1, x + 0.1, 5.02, 6.3, 0.22])].map(([a, b, c, d, h]) => ({ x: (a + b) / 2, y: h / 2 - 0.03, z: (c + d) / 2, l: b - a, h: h + 0.06, d: d - c, grov: 0, ton: -1.6 }))
  const inre = karna.map((b) => block(b, 0, 1)), skuggantal = inre.reduce((s, k) => s + k.index!.count, 0)
  const g = mergeGeometries([...inre, ...B].map((b, i) => b instanceof BufferGeometry ? b : block(b, i, kval === 'lag' || b.x > 14 ? 1 : kval === 'mellan' ? 2 : 5)))
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), uv = T.uv(), ton = T.attribute('ton', 'vec2'), P = T.positionGeometry, N = T.normalGeometry
  const tf = T.texture(markTextur('betong').f, uv.div(0.85)).rgb, tn = T.texture(textur('mark/hugget_n.jpg'), uv.div(0.62)), flack = brus(T.vec2(P.x.add(P.z.mul(0.7)), P.y.add(P.z)), 1.3), stort = brus(T.vec2(P.x, P.y.mul(3).add(P.z)), 4.1)
  const ovan = T.smoothstep(0.55, 0.95, N.y)
  let f: Nod = T.mix(T.vec3(0.128, 0.135, 0.136), T.vec3(0.212, 0.219, 0.212), ton.x.max(0)).mul(T.mix(0.84, 1.3, ovan)).mul(T.mix(1, 0.15, T.step(ton.x, -0.5)))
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
  // Kärnan ligger först i nätet och räcker som skuggkropp
  o.onBeforeShadow = () => g.setDrawRange(0, skuggantal)
  o.onAfterShadow = () => g.setDrawRange(0, Infinity)
  return o
}

// --- Sten ---
/** Rund sten: klot kapat av några plan, sedan ojämnheter. Enhetsradie. `rund` = hur nära ytan planen får ligga. */
export function stenform(fro: number, detalj: number, plan: number, grov: number, rund = 0.66) {
  const r = slump(fro), g = mergeVertices(new IcosahedronGeometry(1, detalj).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, v = new Vector3()
  const P = Array.from({ length: plan }, () => { const n = new Vector3(r() - 0.5, (r() - 0.35) * 0.8, r() - 0.5).normalize(); return { n, d: rund + r() * (0.92 - rund) } })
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
    const g = stenform(i ? 905 : 411, fin ? 11 : 6, i ? 9 : 6, i ? 1.05 : 0.95, i ? 0.66 : 0.78)
    // Den stora är rund och reser sig brant ur gräset, den lilla är kantig och låg
    g.applyMatrix4(M.compose(new Vector3(s.x, s.h * (i ? 0.3 : 0.4) - 0.05, s.z), q.setFromAxisAngle(Y, i ? 0.5 : -0.35), new Vector3(s.r * 1.02, s.h * (i ? 0.78 : 0.7), s.r * (i ? 0.8 : 0.86))))
    ut.push(stenfarg(g, [0.072, 0.075, 0.07], i * 3.7))
    // Den lilla är tvåfärgad: brunröd åt vänster, ljus åt höger
    if (i) { const p = g.attributes.position, t = g.attributes.ton; for (let k = 0; k < p.count; k++) { const v = Math.min(1, Math.max(0, (p.getX(k) - s.x + (p.getY(k) - 0.12) * 0.5 + (brusCpu(1, p.getX(k), p.getZ(k), 1.3) - 0.5) * 0.16) / 0.09 + 0.5)); t.setXYZ(k, 0.1 + 0.115 * v, 0.079 + 0.118 * v, 0.062 + 0.107 * v) } }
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
  const mork = (): [number, number, number] => { const v = 0.09 + r() * 0.12; return [v * 1.05, v, v * 0.95] }
  for (let i = 0; i < 26; i++) lagg(0.12 + r() * 4, 2.8 + r() * 0.3, 0.025 + r() * 0.035, r() < 0.2 ? [0.4 + r() * 0.1, 0.37, 0.33] : gra(), 1)
  for (let i = 0; i < 9; i++) lagg(0.1 + r() * 0.85, 2.82 + r() * 0.26, 0.045 + r() * 0.045, [0.36 + r() * 0.1, 0.34, 0.3], 2 * fin + 1)
  const antal = (n: number) => ut.slice(0, n).reduce((s, k) => s + (k.index?.count ?? k.attributes.position.count), 0), ovanSno = antal(ut.length)
  // De här ligger helt under snön i jul
  for (let i = 0; i < 30; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 0.46; lagg(3.02 + Math.cos(a) * d, 5.6 + Math.sin(a) * d, 0.05 + r() * 0.07, r() < 0.12 ? [0.34, 0.33, 0.3] : mork(), kval === 'hog' ? 3 : fin + 1) }
  const g = mergeGeometries(ut), m = new MeshStandardNodeMaterial({ metalness: 0 }), ton = T.attribute('ton', 'vec4'), P = T.positionGeometry, N = T.normalGeometry
  // Triplanar granit
  const t = markTextur('berg'), w0 = N.abs().pow(4), w = w0.div(w0.x.add(w0.y).add(w0.z)), S = P.div(0.75).add(ton.w)
  const prov = (tx: Nod) => T.texture(tx, S.zy).mul(w.x).add(T.texture(tx, S.xz).mul(w.y)).add(T.texture(tx, S.xy).mul(w.z))
  const tf = prov(t.f).rgb, tn = prov(t.n), prick = brus(P.xz.add(P.y.mul(0.83)), 0.31), flack = brus(P.xz.add(P.yy.mul(0.7)), 1.1)
  let f: Nod = ton.xyz.mul(tf.sub(0.5).mul(1.25).add(1).max(0.2))
  f = f.mul(prick.w.mul(0.7).add(0.62)).mul(prick.z.mul(0.3).add(0.85)) // kornig granit
  f = T.mix(f, T.vec3(0.1, 0.11, 0.05), T.smoothstep(0.05, -0.02, P.y.sub(flack.x.mul(0.07))).mul(0.4))
  const lav = flack.z.mul(0.55).add(flack.x.mul(0.5)), upptill = T.smoothstep(0.1, 0.8, N.y)
  f = T.mix(f, T.vec3(0.3, 0.31, 0.26), T.smoothstep(0.68, 0.76, lav).mul(upptill).mul(0.4)) // ljus lav
  f = T.mix(f, T.vec3(0.035, 0.036, 0.03), T.smoothstep(0.43, 0.33, lav.add(prick.x.sub(0.5).mul(0.12))).mul(upptill).mul(0.6)) // mörk lav
  m.colorNode = f
  m.roughnessNode = T.float(0.88)
  const l = tn.xy.mul(2).sub(1).mul(0.6)
  m.normalNode = T.transformNormalToView(T.normalize(N.add(T.vec3(l.x, l.y.mul(0.5), l.y)).add(prick.xyz.sub(0.5).mul(0.22))))
  medSno(m, { lutning: [0.45, 0.8], brus: 0.3 })
  const o = new Mesh(g, m), stora = antal(3)
  o.castShadow = o.receiveShadow = true
  // onBeforeRender går även i skuggpasset, så det synliga antalet ställs av `folj`
  const folj = () => g.setDrawRange(0, uSno.value > 0.97 ? ovanSno : Infinity)
  o.onBeforeShadow = () => g.setDrawRange(0, stora)
  o.onAfterShadow = folj
  return { o, folj }
}

/** Löst grus ovanpå grusytorna: en stenform, många instanser. `hus` = hur många som ligger i remsan vid väggen, där snön inte når in. */
export function losgrus(kval: Kvalitet) {
  const n = kval === 'hog' ? 1800 : kval === 'mellan' ? 900 : 260, hus = Math.round(n * 0.34), r = slump(515), g = halv(stenform(4242, 0, 0, 1.3)), M = new Matrix4(), q = new Quaternion(), q2 = new Quaternion(), f = new Color(), Y = new Vector3(0, 1, 0)
  const m = new MeshStandardNodeMaterial({ metalness: 0, roughness: 0.92, flatShading: true }), o = new InstancedMesh(g, m, n)
  for (let i = 0; i < n;) {
    const val = r()
    let x: number, z: number, s = 0.008 + r() * 0.011, mork = 1
    if (i < hus) { x = r() * 4.2; z = 2.74 + r() * 0.4 }
    else if (val < 0.8) {
      x = RABATT.x0 + r() * (RABATT.x1 - RABATT.x0); z = RABATT.z0 + r() * (RABATT.z1 - RABATT.z0)
      if (sdRabatt(x, z) > -0.02 || Math.hypot(x - KLOTBUSKE.x, z - KLOTBUSKE.z) < 0.85) continue
      if (x > 2.5 && z > 5) mork = 0.6
    } else if (val < 0.9) { x = GARAGEGANG.x0 + r() * 1.3; z = -0.7 - r() * 5; s *= 1.2 }
    else { const sida = r() < 0.6; x = -2 + r() * 22; z = sida ? 6.95 + r() * r() * 0.6 : GATA.z1 - 0.05 - r() * r() * 0.5; s *= 0.5 } // enstaka småsten som dragits ut på gatan
    q.setFromAxisAngle(Y, r() * 6.3).multiply(q2.setFromAxisAngle(new Vector3(r() - 0.5, 0, r() - 0.5).normalize(), r() * 0.5))
    o.setMatrixAt(i, M.compose(new Vector3(x, s * 0.35, z), q, new Vector3(s, s * (0.6 + r() * 0.4), s * (0.7 + r() * 0.4))))
    const v = (0.15 + r() * 0.2) * mork, rosa = r() * 0.05
    o.setColorAt(i++, f.setRGB(v + rosa, v, v - rosa * 0.25))
  }
  o.receiveShadow = true
  return { o, n, hus }
}
/** Tar bort undersidan, som alltid ligger mot marken. */
function halv(g: BufferGeometry) {
  const p = g.attributes.position, i = g.index!, ut: number[] = []
  for (let k = 0; k < i.count; k += 3) { const t = [i.getX(k), i.getX(k + 1), i.getX(k + 2)]; if (t.reduce((s, v) => s + p.getY(v), 0) > -1.2) ut.push(...t) }
  g.setIndex(ut)
  return g
}
