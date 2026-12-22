// Snögubbe, spark, halmbock, dörrkrans, lyktor och marschaller. Allt i husramen.
import { CatmullRomCurve3, Matrix4, SphereGeometry, Vector3 } from 'three/webgpu'
import type { Kort } from './barr'
import { Bygge, blanda, flytt, v3, type Yta } from './bygge'

export interface Laga { p: Vector3; h: number; styrka: number }
export interface Samling {
  saker: Bygge; /** lös snö med egen form */ sno: Bygge; kuddar: Matrix4[]; lagor: Laga[]; rnd: () => number
}
const kurva = (p: Vector3[], n: number) => new CatmullRomCurve3(p, false, 'centripetal').getPoints(n)
const kudde = (x: number, y: number, z: number, rx: number, h: number, rz: number, vrid = 0) => new Matrix4().makeRotationY(vrid).multiply(new Matrix4().makeScale(rx, h, rz)).setPosition(x, y, z)

export function snogubbe(s: Samling, x: number, y: number, z: number, vrid: number) {
  const M = flytt(x, y, z, 0, vrid), r = s.rnd, P = (a: number, b: number, c: number) => v3(a, b, c).applyMatrix4(M)
  const klot: [number, number, number, number][] = [[0, 0.3, 0, 0.385], [0.012, 0.8, 0.006, 0.272], [-0.006, 1.185, 0.012, 0.185]]
  for (const [a, b, c, R] of klot) s.sno.lagg(new SphereGeometry(R, 30, 22), flytt(0, 0, 0, r() * 0.3, r() * 6).premultiply(new Matrix4().makeScale(1, 0.93, 1)).premultiply(new Matrix4().makeTranslation(a, b, c)).premultiply(M), { farg: 0xffffff })
  // Snö som packats runt fötterna och mellan kloten
  for (let k = 0; k < 16; k++) { const a = k * 0.42 + r() * 0.4, d = 0.3 + r() * 0.1, q = 0.07 + r() * 0.08; s.kuddar.push(kudde(x + Math.cos(a) * d, y + 0.012, z + Math.sin(a) * d, q * 1.7, q * 0.55, q, -a + 1.57)) }
  for (const [h, R] of [[0.555, 0.215], [1.018, 0.15]]) for (let k = 0; k < 9; k++) { const a = k * 0.7 + r() * 0.5; s.kuddar.push(kudde(x + Math.cos(a) * R, y + h + (r() - 0.5) * 0.03, z + Math.sin(a) * R, 0.085, 0.035 + r() * 0.02, 0.05, -a + 1.57)) }
  const kol: Yta = { farg: 0x15130f, grov: 0.85, ton: 0.3 }
  const pa = (k: number, v: number, h: number) => { const [a, b, c, R] = klot[k], q = Math.cos(h) * R; return P(a + Math.sin(v) * q, b + Math.sin(h) * R * 0.93, c + Math.cos(v) * q) }
  for (const v of [-0.36, 0.34]) s.saker.klot(pa(2, v, 0.3), 0.021, kol, 1, [1, 0.9, 0.9])
  for (let k = -2; k <= 2; k++) s.saker.klot(pa(2, k * 0.2 + 0.02, -0.36 + Math.abs(k) * 0.085 + (r() - 0.5) * 0.02), 0.0125 + r() * 0.004, kol, 0)
  for (let k = 0; k < 3; k++) s.saker.klot(pa(1, (r() - 0.5) * 0.08, 0.5 - k * 0.42), 0.022 + r() * 0.004, kol, 1)
  // Morot
  const m0 = pa(2, 0, 0.03), fram = v3(0.12, 0.02, 1).transformDirection(M)
  s.saker.ror(kurva([m0.clone().addScaledVector(fram, -0.03), m0.clone().addScaledVector(fram, 0.05), m0.clone().addScaledVector(fram, 0.13).add(v3(0, -0.004, 0)), m0.clone().addScaledVector(fram, 0.205).add(v3(0, -0.016, 0))], 14), (t) => blanda(0.023, 0.004, t) * (1 + 0.06 * Math.sin(t * 47)), 9, { farg: 0xd9661c, grov: 0.6 }, { lock: true })
  // Armar av grenar
  const ved: Yta = { farg: 0x3d2b1e, grov: 0.9, ton: 0.2 }
  for (const [si, l] of [[-1, 0.3], [1, 0.12]] as const) {
    const a = P(si * 0.24, 0.84, 0.02), b = P(si * 0.46, 0.86 + l * 0.5, 0.08), c = P(si * 0.66, 0.9 + l, 0.05), g = kurva([a, b, c], 8)
    s.saker.ror(g, (t) => blanda(0.013, 0.006, t), 6, ved)
    for (const [dx, dy, dz] of [[0.09, 0.08, 0.02], [0.1, 0.0, 0.05], [0.04, 0.12, -0.04]]) s.saker.ror(kurva([c, P(si * (0.66 + dx * 0.5), 0.9 + l + dy * 0.6, 0.05 + dz * 0.4), P(si * (0.66 + dx), 0.9 + l + dy, 0.05 + dz)], 4), (t) => blanda(0.006, 0.0025, t), 5, ved, { lock: true })
    const q = g[5]; s.saker.ror([q, q.clone().add(v3(si * 0.03, 0.07, 0.03).transformDirection(M).multiplyScalar(0.08))], (t) => blanda(0.005, 0.002, t), 4, ved)
  }
  // Halsduk: två varv kring halsen och två fransade ändar
  const ull: Yta = { farg: 0x9c1f1c, grov: 0.97 }, ljus: Yta = { farg: 0xd8cfbe, grov: 0.97 }
  const varv = (R: number, h: number, t: number) => Array.from({ length: 33 }, (_, k) => { const a = (k / 32) * Math.PI * 2 + Math.PI; return P(Math.sin(a) * R, h + Math.sin(a * 2 + t) * 0.008 - Math.cos(a) * 0.012, Math.cos(a) * R + 0.008) })
  s.saker.ror(varv(0.176, 1.02, 0), 0.04, 8, ull, { platt: 0.8 }); s.saker.ror(varv(0.172, 1.052, 1), 0.034, 8, ull, { platt: 0.8 })
  for (const [dx, l] of [[0.075, 0.34], [0.135, 0.25]] as const) {
    const e = kurva([P(dx - 0.02, 1.03, 0.19), P(dx, 0.96, 0.255), P(dx + 0.01, 0.86, 0.292), P(dx + 0.02, 1.03 - l, 0.29)], 14)
    for (const [k0, k1, y] of [[0, 9, ull], [9, 10, ljus], [10, 11, ull], [11, 12, ljus], [12, 14, ull]] as const) s.saker.ror(e.slice(k0, k1 + 1), 0.048, 4, y, { platt: 0.22, upp: v3(0, 0, 1).transformDirection(M) })
    for (let k = 0; k < 9; k++) { const p = e[14].clone().add(v3((k - 4) * 0.0076, 0, 0).applyMatrix4(new Matrix4().extractRotation(M))); s.saker.ror([p, p.clone().add(v3((r() - 0.5) * 0.01, -0.035 - r() * 0.01, (r() - 0.5) * 0.012))], 0.002, 3, ull) }
  }
  // Stickad luva med tofs
  const luva = new Matrix4().makeTranslation(-0.006, 1.275, 0).multiply(new Matrix4().makeRotationZ(0.09)).multiply(new Matrix4().makeRotationX(-0.12)).premultiply(M)
  const kant: [number, number][] = [[0.15, -0.025], [0.168, -0.02], [0.175, 0.005], [0.17, 0.035], [0.158, 0.04]]
  s.saker.svarv(v3(0, 0, 0), kant, 28, { farg: 0xd8cfbe, grov: 0.97 }, luva)
  s.saker.svarv(v3(0, 0, 0), [[0.16, 0.03], [0.163, 0.06], [0.15, 0.1], [0.12, 0.145], [0.075, 0.185], [0.03, 0.205], [0, 0.21]], 28, ull, luva)
  const tofs = v3(0, 0.235, 0).applyMatrix4(luva)
  s.saker.klot(tofs, 0.036, { farg: 0xc9c0ae, grov: 1 }, 1)
  for (let k = 0; k < 150; k++) { const h = 1 - (k + 0.5) / 75, a = k * 2.4, q = Math.sqrt(1 - h * h), d = v3(Math.cos(a) * q, h, Math.sin(a) * q); s.saker.ror([tofs, tofs.clone().addScaledVector(d, 0.045 + r() * 0.007)], (t) => blanda(0.007, 0.004, t), 3, { farg: 0xd8cfbe, grov: 1, ton: 0.15 }) }
  s.kuddar.push(new Matrix4().makeScale(0.075, 0.018, 0.075).setPosition(v3(0.03, 0.198, 0.0).applyMatrix4(luva)))
}

/** Spark: stol på långa stålmedar, som man sparkar sig fram med. Kör mot +Z i egen ram. */
export function spark(s: Samling, x: number, y: number, z: number, vrid: number) {
  const M = flytt(x, y, z, 0, vrid), P = (a: number, b: number, c: number) => v3(a, b, c).applyMatrix4(M), R = new Matrix4().extractRotation(M), b = s.saker
  const stal: Yta = { farg: 0x8e9298, grov: 0.32, metall: 1 }, bjork: Yta = { farg: 0xa9875c, grov: 0.45, ton: 0.12 }, rod: Yta = { farg: 0x8c1d18, grov: 0.45 }, upp = v3(0, 1, 0)
  const lada = (a: number, h: number, d: number, px: number, py: number, pz: number, rx = 0, yta = bjork) => b.lada(a, h, d, flytt(px, py, pz, rx).premultiply(M), yta)
  for (const e of [-1, 1]) {
    const X = e * 0.185
    b.ror(kurva([P(X, 0.016, -1.02), P(X, 0.014, -0.5), P(X, 0.014, 0.5), P(X, 0.03, 0.72), P(X, 0.085, 0.86), P(X, 0.17, 0.91), P(X, 0.235, 0.87)], 34), 0.0055, 4, stal, { platt: 3.2, upp, lock: true })
    // Ben fram, snedställda stolpar bak upp till handtaget
    b.ror([P(X, 0.03, 0.4), P(X * 0.98, 0.43, 0.36)], 0.02, 4, bjork, { platt: 0.75, upp: v3(1, 0, 0).applyMatrix4(R) })
    b.ror(kurva([P(X, 0.03, 0.06), P(X, 0.45, -0.03), P(X * 1.02, 0.8, -0.135), P(X * 1.02, 0.955, -0.215)], 10), 0.021, 4, bjork, { platt: 0.75, upp: v3(1, 0, 0).applyMatrix4(R) })
    lada(0.022, 0.036, 0.46, X * 0.97, 0.425, 0.17); lada(0.03, 0.012, 0.13, X, 0.036, 0.4, 0, stal); lada(0.03, 0.012, 0.13, X, 0.036, 0.06, 0, stal)
    b.ror([P(X, 0.05, 0.38), P(X, 0.4, 0.03)], 0.004, 5, stal)
    // Fotplattor
    lada(0.055, 0.008, 0.22, X, 0.036, -0.45, 0, { farg: 0x2a2b2d, grov: 0.9 })
    b.ror(kurva([P(X * 1.02, 0.43, 0.39), P(X * 1.03, 0.6, 0.35), P(X * 1.02, 0.655, 0.2), P(X * 1.02, 0.66, -0.08)], 14), 0.013, 7, bjork)
  }
  for (let k = 0; k < 6; k++) lada(0.4, 0.013, 0.052, 0, 0.45, 0.375 - k * 0.069)
  for (const [h, zz] of [[0.6, -0.078], [0.71, -0.11], [0.82, -0.148]]) lada(0.355, 0.05, 0.012, 0, h, zz, -0.32, rod)
  b.ror([P(-0.27, 0.965, -0.222), P(0.27, 0.965, -0.222)], 0.0145, 9, bjork, { lock: true })
  for (const e of [-1, 1]) b.ror([P(e * 0.2, 0.965, -0.222), P(e * 0.275, 0.965, -0.222)], 0.0175, 9, { farg: 0x1a1a1b, grov: 0.8 }, { lock: true })
  b.ror([P(-0.185, 0.07, 0.4), P(0.185, 0.07, 0.4)], 0.008, 6, stal); b.ror([P(-0.185, 0.12, 0.05), P(0.185, 0.12, 0.05)], 0.008, 6, stal)
  // Nysnö på sitsen, ryggen och handtaget
  s.kuddar.push(kudde(0, 0, 0, 1, 1, 1).multiply(new Matrix4().makeScale(0.195, 0.05, 0.2)).setPosition(0, 0.458, 0.2).premultiply(M), new Matrix4().makeScale(0.12, 0.05, 0.13).setPosition(0.04, 0.475, 0.17).premultiply(M))
  for (let k = 0; k < 4; k++) s.kuddar.push(new Matrix4().makeScale(0.065, 0.02, 0.013).setPosition(-0.15 + k * 0.1, 0.976, -0.222).premultiply(M))
  for (const e of [-1, 1]) for (let k = 0; k < 7; k++) s.kuddar.push(new Matrix4().makeScale(0.028 + s.rnd() * 0.02, 0.03, 0.12).setPosition(e * 0.185, 0.004, -0.9 + k * 0.25).premultiply(M))
}

/** Halmbock av buntad halm med röda band. h = höjd till hornen. */
export function halmbock(s: Samling, x: number, y: number, z: number, vrid: number, h: number) {
  const M = new Matrix4().makeScale(h, h, h).premultiply(flytt(x, y, z, 0, vrid)), r = s.rnd, P = (a: number, b: number, c: number) => v3(a, b, c).applyMatrix4(M)
  const band: Yta = { farg: 0xb01815, grov: 0.5 }
  const bunt = (pkt: Vector3[], R: (t: number) => number, n: number, o: { band?: number[]; seg?: number; spret?: number } = {}) => {
    const c = kurva(pkt, o.seg ?? 4)
    for (let k = 0; k < n; k++) {
      const a = k * 2.4, q = Math.sqrt((k + 0.5) / n), j = r() * 0.05, l = 1 + (r() - 0.5) * (o.spret ?? 0.08), u = v3(0, 0, 0), w = v3(0, 0, 0), d = v3(0, 0, 0)
      const st = c.map((p, i) => {
        const t = i / (c.length - 1); d.subVectors(c[Math.min(c.length - 1, i + 1)], c[Math.max(0, i - 1)]).normalize()
        u.set(0.31, 0.2, 0.93).cross(d).normalize(); w.crossVectors(d, u)
        const kn = (o.band ?? []).reduce((f, b) => Math.min(f, 0.72 + 0.28 * Math.min(1, Math.abs(t - b) / 0.12)), 1), rr = R(t) * q * h * kn * (1 + j)
        return p.clone().addScaledVector(u, Math.cos(a) * rr).addScaledVector(w, Math.sin(a) * rr).addScaledVector(d, i === c.length - 1 ? (l - 1) * h * 0.3 : 0)
      })
      const g = r(); s.saker.ror(st, 0.0052 * h * (0.8 + r() * 0.4), 3, { farg: g < 0.2 ? 0xb58f48 : g < 0.6 ? 0xd2ab5f : 0xe2c27c, grov: 0.55, ton: 0.12 })
    }
    for (const b of o.band ?? []) { const i = b * (c.length - 1), k = Math.min(c.length - 2, Math.floor(i)), p = c[k].clone().lerp(c[k + 1], i - k), dd = c[k + 1].clone().sub(c[k]).normalize().multiplyScalar(0.018 * h); s.saker.ror([p.clone().sub(dd), p, p.clone().add(dd)], R(b) * h * 0.72 * 1.12 + 0.002, 10, band) }
  }
  bunt([P(0, 0.47, -0.3), P(0, 0.49, 0), P(0, 0.52, 0.27)], () => 0.1, 74, { band: [0.12, 0.5, 0.86] })
  for (const [a, c, dx, dz] of [[-0.055, 0.2, -0.03, 0.05], [0.055, 0.2, 0.03, 0.05], [-0.055, -0.22, -0.03, -0.05], [0.055, -0.22, 0.03, -0.05]]) bunt([P(a, 0.5, c), P(a + dx * 0.5, 0.25, c + dz * 0.5), P(a + dx, 0.0, c + dz)], (t) => blanda(0.05, 0.036, t), 26, { band: [0.3, 0.88], spret: 0.02 })
  bunt([P(0, 0.5, 0.2), P(0, 0.66, 0.3), P(0, 0.8, 0.34)], (t) => blanda(0.075, 0.052, t), 44, { band: [0.45, 0.9] })
  bunt([P(0, 0.8, 0.3), P(0, 0.79, 0.4), P(0, 0.745, 0.5)], (t) => blanda(0.052, 0.03, t), 30, { band: [0.75] })
  bunt([P(0, 0.75, 0.42), P(0, 0.69, 0.43), P(0, 0.6, 0.4)], (t) => blanda(0.018, 0.028, t), 14, { spret: 0.3, band: [0.2] })
  for (const e of [-1, 1]) { bunt([P(e * 0.03, 0.82, 0.33), P(e * 0.06, 0.95, 0.27), P(e * 0.1, 1.0, 0.1), P(e * 0.13, 0.9, -0.04), P(e * 0.15, 0.8, -0.03)], (t) => blanda(0.03, 0.014, t), 13, { seg: 9, band: [0.1, 0.5, 0.9] }); bunt([P(e * 0.03, 0.81, 0.34), P(e * 0.1, 0.8, 0.33)], () => 0.014, 7, { seg: 2 }) }
  bunt([P(0, 0.48, -0.29), P(0, 0.6, -0.35), P(0, 0.66, -0.42)], (t) => blanda(0.022, 0.035, t), 16, { spret: 0.4, band: [0.2] })
}

/** Rosett: två öglor, knut och två hängande band. Ligger i planet z = 0 med framsidan mot +z. */
function rosett(b: Bygge, M: Matrix4, st: number, yta: Yta) {
  const P = (a: number, c: number, d: number) => v3(a * st, c * st, d * st).applyMatrix4(M), z = v3(0, 0, 1).transformDirection(M), o = { platt: 0.045, upp: z }, w = 0.3 * st
  for (const e of [-1, 1]) {
    b.ror(kurva([P(e * 0.04, 0, 0.1), P(e * 0.38, 0.2, 0.22), P(e * 0.82, 0.2, 0.16), P(e * 0.9, 0.02, 0.05), P(e * 0.7, -0.1, -0.02), P(e * 0.3, -0.05, 0), P(e * 0.03, 0, 0.02)], 22), (t) => w * (0.42 + 0.58 * Math.sin(Math.PI * t) ** 0.6), 4, yta, { ...o, upp: v3(0, 0, 1).transformDirection(M) })
    b.ror(kurva([P(e * 0.03, 0, 0.06), P(e * 0.2, -0.35, 0.12), P(e * 0.24, -0.85, 0.05), P(e * 0.44, -1.45, 0.12)], 16), (t) => w * blanda(0.5, 1, Math.min(1, t * 3)), 4, yta, o)
  }
  b.klot(P(0, 0, 0.1), 0.13 * st, yta, 2, [1, 1.1, 0.7])
}

/** Krans av granris på dörren. M placerar kransen: mitten i origo, framsidan mot +z. */
export function krans(s: Samling, M: Matrix4, R: number): Kort[] {
  const ut: Kort[] = [], r = s.rnd
  s.saker.ror(Array.from({ length: 25 }, (_, k) => v3(Math.cos((k / 24) * 6.2832) * R, Math.sin((k / 24) * 6.2832) * R, 0).applyMatrix4(M)), 0.02, 6, { farg: 0x2a2418, grov: 1 })
  for (let k = 0; k < 330; k++) {
    const a = (k / 330) * 6.2832 * 3 + r() * 0.3, q = r() * 6.28, rr = 0.022, bas = v3(Math.cos(a) * (R + Math.cos(q) * rr), Math.sin(a) * (R + Math.cos(q) * rr), Math.max(-0.01, Math.sin(q) * rr))
    const d = v3(-Math.sin(a), Math.cos(a), 0).multiplyScalar(0.95).add(v3(Math.cos(a), Math.sin(a), 0).multiplyScalar(Math.cos(q) * r() * 0.6)).add(v3(0, 0, 0.12 + Math.max(0, Math.sin(q)) * 0.38)).normalize()
    const p = bas.applyMatrix4(M), D = d.transformDirection(M), n = v3(0, 0, 1).transformDirection(M); n.addScaledVector(D, -n.dot(D)).normalize()
    ut.push({ p: [p.x, p.y, p.z], d: [D.x, D.y, D.z], n: [n.x, n.y, n.z], l: 0.07 + r() * 0.045, slag: 3 + (k % 2), boj: 0, ljus: 0.55 + r() * 0.45, sno: 0, ton: 0.95 + r() * 0.5, ut: [0, 0] })
  }
  const rod: Yta = { farg: 0xa80f14, grov: 0.42 }
  // Bandet virat runt kransen
  for (let k = 0; k < 6; k++) {
    const a = 0.9 + (k / 6) * 6.2832; if (Math.abs(a - 4.71) < 0.45) continue
    const c = v3(Math.cos(a), Math.sin(a), 0), t = v3(-Math.sin(a), Math.cos(a), 0)
    s.saker.ror(Array.from({ length: 9 }, (_, i) => { const f = -0.5 + (i / 8) * (Math.PI + 1); return c.clone().multiplyScalar(R + Math.cos(f) * 0.046).addScaledVector(t, (i / 8 - 0.5) * 0.045).add(v3(0, 0, Math.sin(f) * 0.05)).applyMatrix4(M) }), 0.014, 4, rod, { platt: 0.06, upp: c.clone().transformDirection(M) })
  }
  rosett(s.saker, M.clone().multiply(new Matrix4().makeTranslation(0.005, -R + 0.004, 0.058)), 0.105, rod)
  // Lingon och ett par kottar
  for (let k = 0; k < 26; k++) { const a = Math.floor(k / 4) * 0.98 + 0.4 + r() * 0.12, q = R + (r() - 0.5) * 0.04; if (Math.abs(a - 4.71) < 0.35) continue; s.saker.klot(v3(Math.cos(a) * q, Math.sin(a) * q, 0.05 + r() * 0.012).applyMatrix4(M), 0.0062, { farg: 0x9e1010, grov: 0.25, ton: 0.2 }, 0) }
  for (const a of [2.25, 0.75]) {
    const c = v3(Math.cos(a) * R, Math.sin(a) * R, 0.052)
    for (let k = 0; k < 30; k++) { const t = k / 30, v = k * 2.4, q = 0.017 * Math.sin(Math.PI * (0.12 + t * 0.82)) + 0.002; const p = c.clone().add(v3(Math.cos(v) * q, (t - 0.5) * 0.06, Math.sin(v) * q)); s.saker.klot(p.applyMatrix4(M), 0.0065, { farg: 0x6b4a2e, grov: 0.8, ton: 0.25 }, 0, [1, 0.45, 1]) }
  }
  return ut
}

/** Svart plåtlykta med blockljus. */
export function lykta(s: Samling, x: number, y: number, z: number, vrid: number, h: number) {
  const M = flytt(x, y, z, 0, vrid), b = s.saker, B = h * 0.42, svart: Yta = { farg: 0x17181a, grov: 0.5, metall: 0.6 }, lada = (a: number, c: number, d: number, px: number, py: number, pz: number) => b.lada(a, c, d, flytt(px, py, pz).premultiply(M), svart)
  const H = h * 0.66, k0 = B / 2
  lada(B * 1.12, h * 0.03, B * 1.12, 0, h * 0.045, 0); lada(B * 1.08, h * 0.025, B * 1.08, 0, H, 0)
  for (const a of [-1, 1]) for (const c of [-1, 1]) { lada(h * 0.024, H - h * 0.05, h * 0.024, a * k0, H / 2 + h * 0.02, c * k0); lada(h * 0.04, h * 0.03, h * 0.04, a * k0, h * 0.015, c * k0) }
  for (const a of [-1, 1]) { lada(h * 0.012, H * 0.92, h * 0.012, 0, H / 2 + h * 0.02, a * k0); lada(h * 0.012, H * 0.92, h * 0.012, a * k0, H / 2 + h * 0.02, 0) }
  const tak = flytt(0, 0, 0, 0, Math.PI / 4).premultiply(M)
  b.svarv(v3(0, 0, 0), [[B * 0.83, H + h * 0.01], [B * 0.8, H + h * 0.03], [B * 0.3, H + h * 0.16], [B * 0.24, H + h * 0.165], [B * 0.24, H + h * 0.2], [B * 0.32, H + h * 0.205], [B * 0.12, H + h * 0.25], [0, H + h * 0.255]], 4, svart, tak)
  b.ror(Array.from({ length: 15 }, (_, k) => { const a = -0.35 + (k / 14) * (Math.PI + 0.7); return v3(Math.cos(a) * h * 0.075, H + h * 0.31 + Math.sin(a) * h * 0.075, 0).applyMatrix4(M) }), h * 0.008, 5, svart)
  const lh = h * 0.2, R = B * 0.27, y0 = h * 0.06
  // Ljuset lyser inifrån närmast lågan
  s.saker.svarv(v3(0, 0, 0), [[R, y0], [R, y0 + lh * 0.5]], 14, { farg: 0xe9dcc0, grov: 0.5, glod: 0.35 }, M)
  s.saker.svarv(v3(0, 0, 0), [[R, y0 + lh * 0.5], [R, y0 + lh * 0.95], [R * 0.9, y0 + lh], [R * 0.6, y0 + lh * 0.93], [0, y0 + lh * 0.9]], 14, { farg: 0xf0c98a, grov: 0.5, glod: 1.6 }, M)
  s.lagor.push({ p: v3(0, y0 + lh * 0.95, 0).applyMatrix4(M), h: h * 0.15, styrka: 0.8 })
}

/** Marschall: plåtburk med stearin och bred, orolig låga. */
export function marschall(s: Samling, x: number, y: number, z: number) {
  const p = v3(x, y, z)
  s.saker.svarv(p, [[0.058, 0], [0.066, 0.004], [0.068, 0.05], [0.071, 0.053], [0.071, 0.057], [0.064, 0.056], [0.062, 0.044]], 22, { farg: 0x9a968c, grov: 0.55, metall: 0.75 })
  s.saker.svarv(p, [[0.0625, 0.043], [0.02, 0.041], [0, 0.041]], 22, { farg: 0xf2c06a, grov: 0.35, glod: 2.4 })
  s.saker.ror([v3(x, y + 0.04, z), v3(x + 0.003, y + 0.066, z)], 0.005, 5, { farg: 0x15100c, grov: 1 }, { lock: true })
  s.lagor.push({ p: v3(x, y + 0.05, z), h: 0.155, styrka: 1.5 })
}
