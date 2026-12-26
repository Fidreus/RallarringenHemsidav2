// Rummen innanför fönstren. Husram, meter. Allt är vanlig geometri med bakat ljus, så att fönstren får djup.
import { Box3, Color, CylinderGeometry, LatheGeometry, Matrix4, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, CatmullRomCurve3, Vector2, Vector3 } from 'three/webgpu'
import { MATT, oppningsMatris, type Oppning, type Vagg } from '../hus/matt'
import { slump } from '../slump'
import { skymd, type Samling } from './geo'
import { fonstermatt } from './karm'

export type RumNamn = 'kok' | 'hall' | 'kontor' | 'sov' | 'vardagsrum'
interface Lampa { p: Vector3; farg: Color; styrka: number; r: number; ner?: number }
interface RumsDef { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; vagg: Color; golv: Color; fyllnad: number; inred(s: Samling, r: () => number, lampor: Lampa[], fonster: Oppning[]): void }
type P3 = [number, number, number]

const rgb = (r: number, g: number, b: number) => new Color(r, g, b)
const VARM = rgb(1, 0.68, 0.36), VIT = rgb(0.76, 0.74, 0.7), BJORK = rgb(0.56, 0.345, 0.15), EK = rgb(0.4, 0.25, 0.13), GOLV = rgb(0.17, 0.115, 0.075), SVART = rgb(0.012, 0.012, 0.013), LJUSTRA = rgb(0.76, 0.66, 0.5), GLANS = rgb(0.0035, 0.0035, 0.004)
const W = MATT.bredd, B = MATT.utbygg.bredd, U = MATT.utbygg.djup, V = 0.262 // strax innanför väggens insida

/** Hur noga inredningen byggs: 3, 2 och 1 = hög, mellan och låg kvalitet, 0 = rum som bara ses från andra sidan gatan. */
export type Grad = 0 | 1 | 2 | 3
let grad: Grad = 3
const delat = (n: number, minst = 3) => Math.max(minst, Math.round(n * [0.35, 0.36, 0.75, 1][grad]))
const flytt = (x: number, y: number, z: number, ry = 0) => new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationY(ry))
const cyl = (s: Samling, x: number, y0: number, z: number, h: number, r0: number, r1 = r0, seg = 12) => s.geom(new CylinderGeometry(r1, r0, h, delat(seg, 5)), flytt(x, y0 + h / 2, z))
const klot = (s: Samling, x: number, y: number, z: number, r: number, seg = 12) => s.geom(new SphereGeometry(r, delat(seg, 5), Math.ceil(delat(seg, 5) * 0.7)), flytt(x, y, z))
function stav(s: Samling, a: Vector3, b: Vector3, r: number, seg = 5) {
  const d = b.clone().sub(a), l = d.length()
  s.geom(new CylinderGeometry(r, r, l, delat(seg), 1, true), new Matrix4().compose(a.clone().addScaledVector(d, 0.5), new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()), new Vector3(1, 1, 1)))
}

/** Pinnstol, ryggen mot +z före vridning. */
function pinnstol(s: Samling, x: number, y: number, z: number, ry: number, farg: Color) {
  const m = flytt(x, y, z, ry), p = (a: number, b: number, c: number) => new Vector3(a, b, c).applyMatrix4(m)
  s.med({ farg, grov: 0.45 })
  s.geom(new CylinderGeometry(0.21, 0.19, 0.035, delat(18)), flytt(x, y + 0.44, z))
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) stav(s, p(a * 0.13, 0.43, b * 0.13), p(a * 0.2, 0, b * 0.2), 0.013, 6)
  const N = [3, 3, 7, 7][grad]
  for (let k = 0; k < N; k++) {
    const t = (k / (N - 1)) * 2 - 1, hojd = 0.86 - 0.1 * t * t
    stav(s, p(t * 0.15, 0.45, 0.16 - 0.05 * t * t), p(t * 0.19, hojd, 0.245 - 0.07 * t * t), 0.0065)
  }
  s.geom(new TubeGeometry(new CatmullRomCurve3([-1, -0.92, -0.6, 0, 0.6, 0.92, 1].map((t) => p(t * 0.205, Math.abs(t) > 0.99 ? 0.46 : 0.87 - 0.11 * t * t - (Math.abs(t) > 0.9 ? 0.05 : 0), 0.25 - 0.08 * t * t))), delat(14), 0.012, delat(5)))
}

/** Ormbunke: bågböjda blad med småblad. Bladen är tvåsidiga genom dubbla trianglar. */
function ormbunke(s: Samling, x: number, y: number, z: number, spridning: number, r: () => number, fin = grad === 3) {
  const blad = fin ? 22 : grad > 1 ? 14 : 8, led = fin ? 8 : grad > 1 ? 4 : 2
  for (let k = 0; k < blad; k++) {
    const a = (k / blad) * Math.PI * 2 + r() * 0.8, l = spridning * (0.65 + r() * 0.55), upp = 0.05 + r() * 0.13, g = 0.65 + r() * 0.7, tung = r()
    s.med({ farg: rgb(0.055 * g + 0.02 * r(), 0.125 * g, 0.03 * g), grov: 0.55, extra: -1 })
    const pkt = (t: number): P3 => [x + Math.cos(a) * l * t, y + upp * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) * 1.25 - 1.05 * t * t * t * l * (0.45 + 0.5 * tung), z + Math.sin(a) * l * t * 0.72]
    let f = pkt(0.06)
    for (let j = 1; j <= led; j++) {
      const t = j / led, q = pkt(0.06 + t * 0.94), b = 0.05 * Math.sin(Math.PI * Math.min(1, 0.18 + t * 0.8)) * (0.8 + r() * 0.4), nx = -Math.sin(a) * b, nz = Math.cos(a) * b
      const mitt: P3 = [(f[0] + q[0]) / 2, (f[1] + q[1]) / 2, (f[2] + q[2]) / 2]
      for (const e of [1, -1]) {
        const spets: P3 = [q[0] + nx * e, q[1] - 0.012 - r() * 0.012, q[2] + nz * e], c: P3 = [mitt[0] + nx * e * 0.35, mitt[1] + 0.004, mitt[2] + nz * e * 0.35]
        if (!fin) s.tri(f, spets, q).tri(f, q, spets)
        else if (e > 0) s.tri(f, c, spets).tri(f, spets, c).tri(f, spets, q).tri(f, q, spets)
        else s.tri(f, spets, c).tri(f, c, spets).tri(f, q, spets).tri(f, spets, q)
      }
      f = q
    }
  }
}

/** Krukväxt med hög fyrkantig kruka, som i köksfönstret. */
function hogKruka(s: Samling, x: number, y: number, z: number, r: () => number) {
  const a = 0.05, b = 0.058, h = 0.315, vr = (r() - 0.5) * 0.25, m = flytt(x, y, z, vr)
  s.ram(m).med({ farg: rgb(0.62, 0.62, 0.58), grov: 0.55 })
  const h0: P3[] = [[-a, 0, a], [a, 0, a], [a, 0, -a], [-a, 0, -a]], h1: P3[] = [[-b, h, b], [b, h, b], [b, h, -b], [-b, h, -b]]
  for (let k = 0; k < 4; k++) s.ruta(h0[k], h0[(k + 1) % 4], h1[(k + 1) % 4], h1[k], 1, 4)
  s.med({ farg: rgb(0.02, 0.014, 0.01) }).ruta([-b, h - 0.015, b], [b, h - 0.015, b], [b, h - 0.015, -b], [-b, h - 0.015, -b])
  s.ram()
  ormbunke(s, x, y + h - 0.01, z, 0.2, r)
}

const svarv = (s: Samling, x: number, y: number, z: number, p: [number, number][], seg = 20) => s.geom(new LatheGeometry(p.map(([a, b]) => new Vector2(a, b)), delat(seg, 7)), flytt(x, y, z))

/** Skåpdörrar längs en rad: x0..x1 längs väggen i egen ram, framsida +z. */
function luckor(s: Samling, x0: number, x1: number, y0: number, y1: number, z: number, n: number, farg: Color, knopp = false) {
  const b = (x1 - x0) / n
  for (let k = 0; k < n; k++) {
    s.med({ farg: farg.clone().multiplyScalar(0.93 + ((k * 37) % 11) * 0.013), grov: 0.45, adring: 1 })
    s.lada(x0 + k * b + 0.002, y0 + 0.002, z, x0 + (k + 1) * b - 0.002, y1 - 0.002, z + 0.019, { fas: 0.002, utan: 'z-', nat: 0.2, langs: 'y' })
    if (knopp) { s.med({ farg: rgb(0.3, 0.3, 0.3), grov: 0.3, metall: 1 }); s.lada(x0 + (k + (k % 2 ? 0.08 : 0.88)) * b, y1 - 0.18, z + 0.019, x0 + (k + (k % 2 ? 0.1 : 0.9)) * b + 0.006, y1 - 0.05, z + 0.04) }
  }
}

function spegeldorr(s: Samling, x0: number, x1: number, y0: number, y1: number, z: number) {
  s.med({ farg: VIT, grov: 0.45 })
  s.lada(x0 - 0.09, y0, z, x0, y1 + 0.09, z + 0.02, { fas: 0.003, utan: 'z-', nat: 0.3 }).lada(x1, y0, z, x1 + 0.09, y1 + 0.09, z + 0.02, { fas: 0.003, utan: 'z-', nat: 0.3 }).lada(x0, y1, z, x1, y1 + 0.09, z + 0.02, { fas: 0.003, utan: 'z-' })
  s.ruta([x0, y0, z + 0.006], [x1, y0, z + 0.006], [x1, y1, z + 0.006], [x0, y1, z + 0.006], 4, 8)
  const F = z + 0.006, l = [[0, F], [0.006, F + 0.01], [0.018, F + 0.01], [0.03, F]] as const, m = (y0 + y1) / 2
  s.karm(x0 + 0.12, y0 + 0.18, x1 - 0.12, m - 0.08, l).karm(x0 + 0.12, m + 0.08, x1 - 0.12, y1 - 0.13, l)
  s.med({ farg: rgb(0.5, 0.5, 0.48), grov: 0.3, metall: 1 })
  s.lada(x1 - 0.16, m - 0.01, F, x1 - 0.05, m + 0.01, F + 0.05)
}

/** Tygvåd med mjuka veck. z = väggens insida, framsidan mot rummet och ut genom fönstret. */
function gardin(s: Samling, x0: number, x1: number, y0: number, y1: number, z: number, farg: Color, r: () => number, veck = 9) {
  const f = r() * 6
  s.med({ farg, grov: 0.9, extra: -1 })
  const yta = (u: number, v: number): [number, number, number] => [x0 + u * (x1 - x0), y0 + v * (y1 - y0), z + (0.018 + 0.012 * (1 - v)) * Math.sin(u * veck * 6.283 + f + Math.sin(v * 2) * 0.5) + 0.01 * Math.sin(u * veck * 2.6 + f)]
  const n = veck * [2, 2, 4, 6][grad]
  s.falt(n, 2, yta).falt(n, 2, (u, v) => yta(1 - u, v))
}

function stringhylla(s: Samling) {
  s.med({ farg: rgb(0.015, 0.014, 0.013), grov: 0.5 })
  for (const x of [-0.6, -1.06]) { for (const d of [0.01, 0.29]) stav(s, new Vector3(x, 1.28, d), new Vector3(x, d > 0.1 ? 1.74 : 1.98, d), 0.004, 4); stav(s, new Vector3(x, 1.98, 0.01), new Vector3(x, 1.74, 0.29), 0.003, 4); for (const h of [1.32, 1.46, 1.6, 1.72]) stav(s, new Vector3(x, h, 0.01), new Vector3(x, h, 0.29), 0.0025, 4) }
  for (const h of [1.38, 1.56, 1.74]) s.med({ farg: rgb(0.02, 0.018, 0.016), grov: 0.45 }).lada(-1.06, h, 0.01, -0.6, h + 0.016, 0.29)
  s.med({ farg: SVART, grov: 0.3 }).lada(-0.92, 1.576, 0.12, -0.76, 1.74, 0.13)
  s.med({ farg: rgb(0.5, 0.46, 0.4), grov: 0.5 }).ruta([-0.9, 1.6, 0.132], [-0.78, 1.6, 0.132], [-0.78, 1.72, 0.132], [-0.9, 1.72, 0.132])
  for (const [a, h, q, f] of [[-0.7, 1.576, 0.05, 0xdedad0], [-0.98, 1.396, 0.055, 0x8a4a2a], [-0.8, 1.396, 0.07, 0xe8e4da], [-0.68, 1.396, 0.04, 0x40552f], [-0.95, 1.756, 0.06, 0x9c8460], [-0.75, 1.756, 0.045, 0xd8d2c4]] as const) { s.med({ farg: f, grov: 0.45 }); svarv(s, a, h, 0.16, [[0, 0], [q * 0.6, 0], [q, q * 0.9], [q * 0.92, q * 1.5], [q * 0.8, q * 1.5]], 14) }
}

function kok(s: Samling, r: () => number, lampor: Lampa[]) {
  const y = 0.12, zb = -2.4
  // Rad längs södra väggen, sedd från gatan genom vänstra luften
  const sida = new Matrix4().makeTranslation(V, 0, 0).multiply(new Matrix4().makeRotationY(Math.PI / 2)) // egen ram: x = -Z, z = X - 0,25
  s.ram(sida)
  s.med({ farg: BJORK, grov: 0.45, adring: 1 })
  s.lada(0.05, 1.42, 0, 2.4, 2.33, 0.33, { nat: 0.2, block: true, langs: 'y', utan: 'z-' })
  luckor(s, 0.05, 2.4, 1.42, 2.33, 0.33, 5, BJORK)
  s.med({ farg: rgb(0.7, 0.69, 0.66), grov: 0.4 }).lada(0.05, y, 0, 2.4, 0.98, 0.58, { nat: 0.2, block: true, utan: 'z-' })
  luckor(s, 0.05, 2.4, y + 0.1, 0.97, 0.58, 5, rgb(0.68, 0.66, 0.62), true)
  s.med({ farg: rgb(0.3, 0.28, 0.25), grov: 0.3 }).lada(0.03, 0.98, 0, 2.4, 1.02, 0.62, { nat: 0.2, fas: 0.004 })
  if (grad) for (let k = 0; k < 12; k++) for (let j = 0; j < 3; j++) {
    const g = 0.92 + r() * 0.14
    s.med({ farg: rgb(0.5 * g, 0.6 * g, 0.47 * g), grov: 0.15 }).ruta([0.05 + k * 0.196, 1.02 + j * 0.133, 0.006], [0.05 + k * 0.196 + 0.193, 1.02 + j * 0.133, 0.006], [0.05 + k * 0.196 + 0.193, 1.15 + j * 0.133, 0.006], [0.05 + k * 0.196, 1.15 + j * 0.133, 0.006])
  }
  // Häll, kastruller, burkar, bänkbelysning
  s.med({ farg: SVART, grov: 0.1 }).lada(1.0, 1.02, 0.06, 1.6, 1.027, 0.55)
  s.med({ farg: rgb(0.02, 0.02, 0.022), grov: 0.35 })
  if (grad) svarv(s, 1.18, 1.027, 0.3, [[0, 0], [0.11, 0], [0.12, 0.09], [0.115, 0.09]])
  s.med({ farg: rgb(0.55, 0.55, 0.56), grov: 0.25, metall: 1 })
  svarv(s, 1.46, 1.027, 0.24, [[0, 0], [0.085, 0], [0.088, 0.13], [0.06, 0.15], [0, 0.155]])
  if (grad) for (const [a, b, h, f] of [[0.18, 0.2, 0.2, 0xd9d4c8], [0.3, 0.16, 0.15, 0x7d3b22], [0.42, 0.22, 0.24, 0xbfc4c0], [0.62, 0.15, 0.28, 0x3a4a3a], [0.76, 0.2, 0.12, 0xcab98f], [1.9, 0.18, 0.3, 0xe6e2d8], [2.1, 0.2, 0.18, 0x5a4634]] as const) { s.med({ farg: f, grov: 0.4 }); cyl(s, a, 1.02, b, h, 0.045 + (h % 0.03)) }
  s.med({ farg: rgb(1, 0.93, 0.7), extra: 7 }).lada(0.1, 1.408, 0.2, 2.35, 1.42, 0.24)
  // Mikrovågsugn på hylla
  s.med({ farg: rgb(0.74, 0.73, 0.7), grov: 0.35 }).lada(-0.44, 1.44, 0, 0.02, 1.73, 0.32, { fas: 0.006, block: true, nat: 0.15 })
  s.med({ farg: rgb(0.06, 0.07, 0.05), grov: 0.12 }).lada(-0.36, 1.5, 0.32, -0.13, 1.68, 0.323)
  // Stringhylla i svart tråd
  if (grad > 1) stringhylla(s)
  s.ram()

  // Bakväggen: dörr, dubbla svarta skåp och björkluckor ovanför
  spegeldorr(s, 0.97, 1.8, y, 2.12, zb)
  s.med({ farg: rgb(0.72, 0.7, 0.66), grov: 0.5 }).lada(1.93, y, zb, 1.95, 2.42, -1.74, { nat: 0.25 })
  s.med({ farg: BJORK, grov: 0.45, adring: 1 }).lada(1.95, 1.86, zb, 3.15, 2.42, -1.77, { nat: 0.25, block: true, utan: 'z-' })
  luckor(s, 1.95, 3.15, 1.87, 2.4, -1.77, 2, BJORK)
  s.med({ farg: GLANS, grov: 0.09 }).lada(1.95, y, zb, 3.15, 1.86, -1.77, { block: true })
  for (const x of [1.952, 2.552]) s.lada(x, y + 0.06, -1.77, x + 0.596, 1.855, -1.75, { fas: 0.004, utan: 'z-' })
  // Lampornas suddiga speglingar i de blanka luckorna
  if (grad) for (const [x, h, b, q, e] of [[2.44, 1.53, 0.05, 0.12, 1.2], [2.6, 1.5, 0.05, 0.12, 1.5], [2.73, 1.42, 0.065, 0.09, 1.5], [2.89, 1.43, 0.06, 0.09, 1.2], [2.68, 1.3, 0.05, 0.07, 0.6], [2.2, 1.53, 0.025, 0.1, 0.5], [2.93, 1.62, 0.025, 0.1, 0.5], [2.22, 1.2, 0.05, 0.12, 0.25], [2.5, 1.1, 0.06, 0.12, 0.16]]) {
    const n = delat(14), z = -1.7485, varm = rgb(1, 0.84, 0.62), halv = varm.clone().multiplyScalar(0.3), p = (a: number, k: number): P3 => [x + Math.cos(a) * b * k, h + Math.sin(a) * q * k, z]
    s.med({ farg: varm, grov: 0.09, extra: e })
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.2832, c = ((k + 1) / n) * 6.2832
      s.tri([x, h, z], p(a, 0.5), p(c, 0.5), [varm, halv, halv]).tri(p(a, 0.5), p(a, 1), p(c, 1), [halv, GLANS, GLANS]).tri(p(a, 0.5), p(c, 1), p(c, 0.5), [halv, GLANS, halv])
    }
  }
  s.med({ farg: BJORK, grov: 0.45, adring: 1 }).lada(3.15, y, zb, 3.98, 2.42, -1.77, { nat: 0.25, block: true })
  luckor(s, 3.17, 3.98, y + 0.1, 2.4, -1.77, 2, BJORK)

  // Matbord med pinnstolar
  s.med({ farg: EK, grov: 0.4, adring: 1 }).lada(1.15, 0.825, 0.42, 3.1, 0.86, 1.34, { nat: 0.16, block: true, langs: 'x' })
  for (const [x, z] of [[1.25, 0.5], [3.0, 0.5], [1.25, 1.26], [3.0, 1.26]]) s.lada(x - 0.035, y, z - 0.035, x + 0.035, 0.825, z + 0.035, { langs: 'y' })
  for (const [x, z, v] of [[1.55, 1.58, 0.1], [2.2, 1.6, -0.12], [2.8, 1.57, 0.06], [1.6, 0.12, 3.2], [2.55, 0.14, 3.05], [3.38, 0.9, 1.65], [0.92, 0.95, -1.5]]) pinnstol(s, x, y, z, v, LJUSTRA)
  s.med({ farg: rgb(0.8, 0.78, 0.72), grov: 0.5, extra: 0.35 })
  cyl(s, 2.76, 0.86, 0.92, 0.24, 0.022, 0.02); cyl(s, 2.84, 0.86, 0.9, 0.24, 0.022, 0.02)
  s.med({ farg: rgb(0.16, 0.08, 0.05), grov: 0.6 })
  svarv(s, 2.1, 0.86, 0.85, [[0, 0], [0.08, 0], [0.16, 0.07], [0.155, 0.075], [0.07, 0.015], [0, 0.012]])
  s.med({ farg: rgb(0.32, 0.36, 0.33), grov: 0.6 }).lada(2.4, 0.86, 1.02, 2.52, 0.99, 1.14)

  // Takkrona: mörk stång med små klotlampor
  const lx = 2.12, lz = 1.0
  s.med({ farg: rgb(0.03, 0.026, 0.022), grov: 0.35, metall: 0.6 })
  stav(s, new Vector3(lx, 1.42, lz), new Vector3(lx, 2.42, lz), 0.006, 6)
  cyl(s, lx, 2.38, lz, 0.04, 0.05)
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4, d = 0.15 + (k % 3) * 0.1, h = 1.46 + ((k * 5) % 9) * 0.026, e = new Vector3(lx + Math.cos(a) * d, h, lz + Math.sin(a) * d)
    s.med({ farg: rgb(0.03, 0.026, 0.022), grov: 0.35, metall: 0.6 })
    stav(s, new Vector3(lx, 1.46 + k * 0.012, lz), e, 0.004, 4)
    cyl(s, e.x, e.y - 0.045, e.z, 0.05, 0.012, 0.012, 8)
    s.med({ farg: rgb(1, 0.86, 0.62), grov: 0.3, extra: 11 })
    klot(s, e.x, e.y + 0.028, e.z, 0.03, 10)
  }
  // I fönstret mot gatan
  const zk = U - 0.29, bank = 0.844
  for (const x of [0.93, 1.17, 1.98, 2.22]) hogKruka(s, x, bank, zk + (r() - 0.5) * 0.02, r)
  // Bordslampa med vit svampskärm
  s.med({ farg: rgb(0.8, 0.79, 0.76), grov: 0.35 })
  svarv(s, 3.42, bank, zk, [[0, 0], [0.075, 0], [0.078, 0.008], [0.03, 0.02], [0.013, 0.04]])
  s.med({ farg: rgb(1, 0.88, 0.7), grov: 0.35, extra: 0.7 })
  cyl(s, 3.42, bank + 0.04, zk, 0.32, 0.013)
  s.med({ farg: rgb(1, 0.84, 0.62), grov: 0.35, extra: 0.75 })
  svarv(s, 3.42, bank + 0.35, zk, [[0.135, 0], [0.137, 0.006], [0.13, 0.05], [0.108, 0.093], [0.07, 0.125], [0.03, 0.138], [0, 0.141]], 26)
  s.med({ farg: rgb(1, 0.85, 0.6), extra: 4 })
  svarv(s, 3.42, bank + 0.35, zk, [[0, 0.11], [0.06, 0.1], [0.128, 0.01], [0.135, 0]], 26)
  // Småsaker i fönstret mot entrén och söderut
  s.med({ farg: rgb(0.7, 0.7, 0.66), grov: 0.4 })
  svarv(s, B - 0.33, 0.8, 1.17, [[0, 0], [0.05, 0], [0.07, 0.07], [0.05, 0.15], [0.03, 0.17]])
  svarv(s, 0.33, 0.81, 2.09, [[0, 0], [0.06, 0], [0.08, 0.1], [0.075, 0.14]])
  ormbunke(s, 0.34, 0.94, 2.09, 0.14, r, false)
  svarv(s, 0.33, 0.81, 1.28, [[0, 0], [0.05, 0], [0.06, 0.09], [0.055, 0.11]])
  ormbunke(s, 0.34, 0.91, 1.28, 0.12, r, false)

  lampor.push(
    { p: new Vector3(lx, 1.6, lz), farg: VARM, styrka: 3.9, r: 0.22 },
    { p: new Vector3(2.1, 2.36, 0.1), farg: VARM, styrka: 4.2, r: 0.5 },
    { p: new Vector3(1.9, 2.36, -1.2), farg: VARM, styrka: 3.5, r: 0.45 },
    { p: new Vector3(V + 0.24, 1.4, -0.8), farg: rgb(1, 0.86, 0.55), styrka: 0.7, r: 0.35 }, { p: new Vector3(V + 0.24, 1.4, -1.8), farg: rgb(1, 0.86, 0.55), styrka: 0.7, r: 0.35 },
    { p: new Vector3(3.42, 1.2, zk), farg: VARM, styrka: 0.05, r: 0.03 }
  )
}

function hall(s: Samling, _r: () => number, lampor: Lampa[]) {
  const y = 0.06
  spegeldorr(s, 4.55, 5.35, y, 2.1, -2.9)
  // Kapphylla med ytterkläder på högra väggen
  s.med({ farg: LJUSTRA, grov: 0.5, adring: 1 }).lada(5.86, 1.75, -2.2, 6.2, 1.78, -0.9, { block: true })
  for (const [z, f] of [[-1.05, 0x23272e], [-1.25, 0x54412f], [-1.45, 0x2f3d33], [-1.7, 0x15161a], [-1.92, 0x6b665c]] as const) {
    s.med({ farg: f, grov: 0.9 })
    s.falt(delat(10, 5), delat(6, 2), (u, v) => { const a = u * Math.PI, b = 0.08 + 0.05 * (1 - v); return [6.18 - Math.sin(a) * b * (1.6 + 0.2 * Math.sin(u * 20)), 0.75 + v * 0.95, z - 0.12 + (1 - Math.cos(a)) * 0.12] })
  }
  s.med({ farg: rgb(0.05, 0.045, 0.04), grov: 0.9 }).lada(4.5, y, -1.6, 5.7, y + 0.012, -0.35)
  // Prydnader i snöre i sidoljuset, som på fotot
  s.med({ farg: rgb(0.1, 0.09, 0.08) })
  stav(s, new Vector3(5.7, 1.24, -0.2), new Vector3(5.7, 2.09, -0.2), 0.0015, 4)
  s.med({ farg: rgb(0.72, 0.7, 0.66), grov: 0.6 })
  klot(s, 5.7, 1.77, -0.2, 0.032); s.med({ farg: rgb(0.05, 0.04, 0.035) }); klot(s, 5.69, 1.782, -0.19, 0.022, 8)
  for (const [yy, b, f] of [[1.52, 0.075, rgb(0.17, 0.11, 0.07)], [1.27, 0.06, rgb(0.36, 0.22, 0.12)]] as const) {
    s.med({ farg: f, grov: 0.8, adring: 1 }).lada(5.7 - b * 0.7, yy, -0.24, 5.7 + b * 0.7, yy + 0.11, -0.16)
    s.ruta([5.7 - b, yy + 0.1, -0.15], [5.7, yy + 0.17, -0.15], [5.7, yy + 0.17, -0.25], [5.7 - b, yy + 0.1, -0.25]).ruta([5.7, yy + 0.17, -0.15], [5.7 + b, yy + 0.1, -0.15], [5.7 + b, yy + 0.1, -0.25], [5.7, yy + 0.17, -0.25])
    s.tri([5.7 - b * 0.7, yy + 0.11, -0.16], [5.7 + b * 0.7, yy + 0.11, -0.16], [5.7, yy + 0.165, -0.16])
    s.med({ farg: SVART }).geom(new CylinderGeometry(0.014, 0.014, 0.004, 12), new Matrix4().makeTranslation(5.7, yy + 0.06, -0.159).multiply(new Matrix4().makeRotationX(Math.PI / 2)))
  }
  s.med({ farg: rgb(0.75, 0.74, 0.7), grov: 0.5 }).lada(5.55, 0.955, -0.27, 5.61, 1.02, -0.21)
  s.med({ farg: rgb(1, 0.85, 0.62), extra: 3 })
  svarv(s, 5.0, 2.3, -1.7, [[0, 0], [0.1, 0.01], [0.15, 0.05], [0.15, 0.11]])
  lampor.push({ p: new Vector3(5.0, 2.22, -1.7), farg: VARM, styrka: 1.6, r: 0.2 })
}

function kontor(s: Samling, r: () => number, lampor: Lampa[]) {
  const bank = 0.784, zk = -0.31
  // Skrivbord, skärm sedd bakifrån, bokhylla
  s.med({ farg: rgb(0.2, 0.11, 0.055), grov: 0.45, adring: 1 }).lada(7.3, 0.82, -1.75, 9.3, 0.85, -0.95, { nat: 0.2, block: true, langs: 'x' })
  s.med({ farg: rgb(0.015, 0.014, 0.014), grov: 0.55 }).lada(8.02, 0.95, -1.22, 8.62, 1.33, -1.18, { fas: 0.01, block: true }).lada(8.28, 0.85, -1.25, 8.36, 1.0, -1.21).lada(8.2, 0.85, -1.32, 8.44, 0.86, -1.12)
  s.med({ farg: rgb(0.1, 0.055, 0.03), grov: 0.55, adring: 1 })
  for (const x of [6.62, 7.5, 7.54, 8.42]) s.lada(x, 0.12, -3.28, x + 0.03, 2.2, -2.98, { nat: 0.3 })
  for (const b of [6.62, 7.54]) for (let k = 0; k < 7; k++) {
    const y = 0.16 + k * 0.33
    s.med({ farg: rgb(0.1, 0.055, 0.03), grov: 0.55, adring: 1 }).lada(b, y, -3.28, b + 0.91, y + 0.022, -2.98, { block: true })
    for (let x = b + 0.05; x < b + 0.82 && k < 6;) {
      const t = (0.02 + r() * 0.03) * (grad > 1 ? 1 : 1.8), h = 0.17 + r() * 0.11, g = r()
      if (r() < 0.14) { x += 0.09; continue }
      s.med({ farg: new Color().setHSL(g < 0.6 ? 0.03 + g * 0.12 : g < 0.85 ? 0.58 : 0.33, 0.08 + r() * 0.26, 0.05 + r() * r() * 0.26), grov: 0.7 }).lada(x, y + 0.022, -3.22, x + t, y + 0.022 + h, -3.02 - r() * 0.02, { utan: grad > 1 ? 'z-y-' : 'z-y-x-x+' })
      x += t + 0.002
    }
  }
  s.med({ farg: rgb(0.5, 0.52, 0.52), grov: 0.12 })
  svarv(s, 7.72, 0.85, -1.15, [[0, 0], [0.07, 0], [0.075, 0.2], [0.05, 0.27], [0.055, 0.3]])
  s.med({ farg: rgb(0.02, 0.02, 0.022), grov: 0.7 })
  s.lada(8.3, 0.9, -2.2, 8.85, 1.5, -2.12, { fas: 0.03 })
  // Fönsterbänken: flätade krukor, kaktus, ljus
  for (const x of [7.68, 8.13]) {
    s.med({ farg: rgb(0.62, 0.48, 0.27), grov: 0.85, extra: 0.42 })
    const n = [2, 3, 6, 10][grad], p: [number, number][] = [[0, 0]]
    for (let k = 0; k <= n * 2; k++) p.push([0.057 + 0.019 * (k / (n * 2)) + (k % 2 ? 0.0028 : 0), (0.3 * k) / (n * 2)])
    p.push([0.066, 0.3], [0.062, 0.265], [0, 0.265])
    svarv(s, x, bank, zk, p, 22)
  }
  const kaktus = (x: number, h: number, b: number, z: number) => {
    s.med({ farg: rgb(0.2, 0.25, 0.085), grov: 0.6 })
    const R = 8, m = flytt(x, bank + 0.25, z)
    s.ram(m)
    s.falt([10, 14, 32, 40][grad], delat(6, 4), (u, v) => { const a = u * 6.2832, k = b * (1 + 0.16 * Math.cos(a * R)) * Math.sqrt(Math.max(0.0004, 1 - Math.max(0, (v * h - (h - b)) / b) ** 2)); return [Math.cos(-a) * k, v * h, Math.sin(-a) * k] })
    s.ram()
  }
  kaktus(7.655, 0.36, 0.027, zk); kaktus(7.705, 0.22, 0.021, zk + 0.012); kaktus(7.735, 0.12, 0.022, zk - 0.01)
  s.med({ farg: rgb(0.78, 0.76, 0.7), grov: 0.5 }); cyl(s, 7.93, bank, zk + 0.02, 0.17, 0.018)
  s.geom(new TorusGeometry(0.055, 0.013, delat(8, 4), delat(18, 6), Math.PI), flytt(8.36, bank + 0.09, zk)); s.lada(8.33, bank, zk - 0.03, 8.39, bank + 0.09, zk + 0.03)
  // Hängande glaslampa: orange upptill, vitglödande nedtill
  const lx = 7.9, lz = -0.62, T = 1.79
  s.med({ farg: rgb(0.05, 0.03, 0.02) }); stav(s, new Vector3(lx, T, lz), new Vector3(lx, 2.42, lz), 0.004, 5)
  const lager0: [number, number, number, Color][] = [[0.026, 0, 1.6, rgb(1, 0.36, 0.04)], [0.04, -0.06, 1.9, rgb(1, 0.4, 0.05)], [0.052, -0.15, 2.6, rgb(1, 0.5, 0.09)], [0.062, -0.23, 5, rgb(1, 0.68, 0.26)], [0.066, -0.29, 8, rgb(1, 0.8, 0.46)], [0.063, -0.335, 9, rgb(1, 0.84, 0.55)], [0, -0.337, 9, rgb(1, 0.84, 0.55)]]
  const lager = lager0.flatMap((a, k): typeof lager0 => { const b = lager0[k + 1]; return b ? [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, a[3].clone().lerp(b[3], 0.5)]] : [a] })
  for (let k = 0; k + 1 < lager.length; k++) {
    const [r0, y0, e0, f0] = lager[k], [r1, y1, , f1] = lager[k + 1], e = (e0 + lager[k + 1][2]) / 2
    s.med({ farg: f0.clone().lerp(f1, 0.5), grov: 0.25, extra: e })
    s.geom(new CylinderGeometry(r0, r1, y0 - y1, delat(20, 8), 1, true), flytt(lx, T + (y0 + y1) / 2, lz))
  }
  // Hissgardin med uppknuten kant och tofsar
  const zg = -0.235, topp = 2.14, kant = (x: number) => { const t = (x - 7.8) / 0.35; return t < -1 ? 1.72 - (-1 - t) * 0.06 : t > 1 ? 1.725 - Math.sin(Math.min(1, (t - 1) / 0.75) * Math.PI * 0.6) * 0.045 : 1.648 + 0.08 * t * t }
  s.med({ farg: rgb(0.8, 0.72, 0.57), grov: 0.95, extra: -2 })
  const tyg = (u: number, v: number): P3 => { const x = 7.32 + u * 1.16, k = kant(x), yy = k + v * (topp - k), knut = Math.exp(-(((x - 7.45) / 0.03) ** 2)) + Math.exp(-(((x - 8.15) / 0.03) ** 2)); return [x, yy, zg + (0.012 * Math.sin((x - 7.8) * 34 + (v - 0.2) * 5) * Math.abs(x - 7.8) * 2.4 + 0.005 * Math.sin(x * 17)) * (1 - v * 0.8) + 0.014 * knut * (1 - v) + (v < 0.12 ? 0.012 * Math.sin((v / 0.12) * Math.PI) : 0)] }
  s.falt(delat(42), delat(8), tyg).falt(delat(42), delat(8), (u, v) => { const p = tyg(1 - u, v); return [p[0], p[1], p[2] - 0.002] })
  s.med({ farg: rgb(0.78, 0.72, 0.6), grov: 0.9, extra: -1 })
  for (const [x, l] of [[7.435, 0.24], [7.47, 0.31], [8.13, 0.2], [8.17, 0.28]]) {
    s.lada(x - 0.006, 1.74, zg + 0.012, x + 0.006, topp, zg + 0.018)
    s.geom(new CylinderGeometry(0.006, 0.017, l * 0.45, 8), flytt(x, 1.735 - l + (l * 0.45) / 2, zg + 0.02)); s.geom(new CylinderGeometry(0.005, 0.006, l * 0.55, 6), flytt(x, 1.735 - (l * 0.55) / 2, zg + 0.02))
  }
  lampor.push(
    { p: new Vector3(lx, 1.45, lz), farg: rgb(1, 0.55, 0.2), styrka: 1.4, r: 0.09 },
    { p: new Vector3(8.4, 2.3, -1.7), farg: rgb(1, 0.6, 0.27), styrka: 2.6, r: 0.4 },
    { p: new Vector3(7.85, 1.35, -0.14), farg: VARM, styrka: 0.3, r: 0.12 } // återsken från smyg, foder och lampan ute
  )
}

function sov(s: Samling, r: () => number, lampor: Lampa[], fonster: Oppning[]) {
  for (const { mitt: z, b } of fonster) for (const e of [-1, 1]) {
    s.ram(new Matrix4().makeTranslation(W - V - 0.07, 0, z).multiply(new Matrix4().makeRotationY(Math.PI / 2)))
    gardin(s, e < 0 ? -b / 2 - 0.15 : b / 2 - 0.13, e < 0 ? 0.13 - b / 2 : b / 2 + 0.15, 2.78, 4.82, 0, rgb(0.6, 0.58, 0.54), r, 4)
  }
  s.ram()
  s.med({ farg: rgb(0.6, 0.6, 0.62), grov: 0.9 }).lada(7.4, 2.75, -6.2, 9.3, 3.3, -4.6, { fas: 0.03, nat: 0.3, block: true })
  s.med({ farg: rgb(1, 0.85, 0.65), extra: 1.6 }); svarv(s, 9.45, 3.55, -5.2, [[0.13, 0], [0.08, 0.2]])
  lampor.push({ p: new Vector3(9.35, 3.7, -5.2), farg: VARM, styrka: 0.3, r: 0.1 })
}

function vardagsrum(s: Samling, r: () => number, lampor: Lampa[], fonster: Oppning[]) {
  // Gardinen hänger på båda sidor om fönstret, men inte in över altandörren bredvid
  const w = fonster.find((o) => o.slag === 'fonster')!, m = w.b / 2, granne = fonster.length > 1
  s.ram(new Matrix4().makeTranslation(w.mitt, 0, -MATT.djup + V + 0.08).multiply(new Matrix4().makeRotationY(Math.PI)))
  gardin(s, -m - 0.25, 0.15 - m, 0.14, 2.38, 0, rgb(0.55, 0.52, 0.46), r, 5)
  gardin(s, m - 0.15, m + (granne ? 0.08 : 0.25), 0.14, 2.38, 0, rgb(0.55, 0.52, 0.46), r, 5)
  s.ram()
  s.med({ farg: rgb(0.12, 0.13, 0.15), grov: 0.95 }).lada(6.8, 0.12, -7.2, 9.0, 0.55, -6.3, { fas: 0.03, nat: 0.3, block: true }).lada(6.8, 0.55, -6.5, 9.0, 0.95, -6.25, { fas: 0.03, nat: 0.3 })
  s.med({ farg: rgb(1, 0.85, 0.62), extra: 1.8 }); svarv(s, 9.35, 1.5, -6.7, [[0.2, 0], [0.12, 0.28]])
  lampor.push({ p: new Vector3(9.3, 1.6, -6.8), farg: VARM, styrka: 0.8, r: 0.15 })
}

export const RUM: Record<RumNamn, RumsDef> = {
  kok: { x0: V, x1: B - V, y0: 0.12, y1: 2.42, z0: -2.4, z1: U - V, vagg: rgb(0.75, 0.69, 0.58), golv: GOLV, fyllnad: 0.38, inred: kok },
  hall: { x0: 4.1, x1: 6.2, y0: 0.06, y1: 2.42, z0: -2.9, z1: -V, vagg: rgb(0.7, 0.68, 0.64), golv: rgb(0.2, 0.19, 0.18), fyllnad: 0.2, inred: hall },
  kontor: { x0: 6.32, x1: W - V, y0: 0.12, y1: 2.42, z0: -3.3, z1: -V, vagg: rgb(0.42, 0.205, 0.092), golv: GOLV, fyllnad: 0.2, inred: kontor },
  sov: { x0: 7.2, x1: W - V, y0: 2.75, y1: 4.95, z0: -6.95, z1: -3.45, vagg: rgb(0.66, 0.65, 0.63), golv: GOLV, fyllnad: 0.03, inred: sov },
  vardagsrum: { x0: 6.2, x1: W - V, y0: 0.12, y1: 2.42, z0: -MATT.djup + V, z1: -6.2, vagg: rgb(0.7, 0.68, 0.63), golv: GOLV, fyllnad: 0.06, inred: vardagsrum }
}

/** Vägg med hål. a, b löper längs väggen respektive uppåt; `till` ger punkten i rummet. Normalen pekar in i rummet. */
function vaggMedHal(s: Samling, a0: number, a1: number, b0: number, b1: number, hal: [number, number, number, number][], till: (a: number, b: number) => P3, nat: number) {
  const delning = (l: number, h: number, k: number[]) => { const p = [...new Set([l, h, ...k.filter((v) => v > l && v < h)])].sort((x, y) => x - y), ut: number[] = []; p.forEach((v, j) => { if (!j) return; const n = Math.max(1, Math.round((v - p[j - 1]) / nat)); for (let q = 0; q < n; q++) ut.push(p[j - 1] + ((v - p[j - 1]) * q) / n) }); return [...ut, h] }
  const A = delning(a0, a1, hal.flatMap((h) => [h[0], h[1]])), H = delning(b0, b1, hal.flatMap((h) => [h[2], h[3]]))
  for (let i = 0; i + 1 < A.length; i++) for (let j = 0; j + 1 < H.length; j++) {
    const ma = (A[i] + A[i + 1]) / 2, mb = (H[j] + H[j + 1]) / 2
    if (hal.some((h) => ma > h[0] && ma < h[1] && mb > h[2] && mb < h[3])) continue
    s.ruta(till(A[i], H[j]), till(A[i + 1], H[j]), till(A[i + 1], H[j + 1]), till(A[i], H[j + 1]))
  }
}

const VAGG_I_RUM: Partial<Record<Vagg, 'z+' | 'z-' | 'x+' | 'x-'>> = { fram: 'z+', 'utbygg-fram': 'z+', bak: 'z-', 'utbygg-syd': 'x-', 'gavel-syd': 'x-', 'utbygg-nord': 'x+', 'gavel-nord': 'x+' }

/** Bygger rummet, kallar `fonsterdelar` för det som hör till öppningarna, och bakar ljuset i alltihop. `skugga` får enkla väggar och lådor som kastar rummets skuggor. */
export function byggRum(s: Samling, namn: RumNamn, oppningar: Oppning[], ljus: number, niva: Grad, fonsterdelar: () => void, skugga?: Samling) {
  grad = niva
  const fin = niva > 1
  const d = RUM[namn], r = slump(namn.length * 71 + 5), start = s.antal, lampor: Lampa[] = [], nat = [0.8, 1.1, 0.42, namn === 'kok' ? 0.22 : namn === 'kontor' ? 0.32 : namn === 'hall' ? 0.35 : 0.6][niva]
  s.block = []
  const hal = (sida: string): [number, number, number, number][] => oppningar.filter((o) => VAGG_I_RUM[o.vagg] === sida).map((o) => [o.mitt - o.b / 2, o.mitt + o.b / 2, o.y, o.y + o.h])
  s.ram().med({ farg: d.vagg, grov: 0.9 })
  const vaggar = (s: Samling, nat: number) => {
    vaggMedHal(s, d.x0, d.x1, d.y0, d.y1, hal('z-'), (a, b) => [a, b, d.z0], nat)
    vaggMedHal(s, -d.x1, -d.x0, d.y0, d.y1, hal('z+').map(([a, b, c, e]) => [-b, -a, c, e]), (a, b) => [-a, b, d.z1], nat)
    vaggMedHal(s, -d.z1, -d.z0, d.y0, d.y1, hal('x-').map(([a, b, c, e]) => [-b, -a, c, e]), (a, b) => [d.x0, b, -a], nat)
    vaggMedHal(s, d.z0, d.z1, d.y0, d.y1, hal('x+'), (a, b) => [d.x1, b, a], nat)
  }
  vaggar(s, nat)
  s.med({ farg: rgb(0.78, 0.77, 0.74), grov: 0.9 })
  vaggMedHal(s, d.x0, d.x1, d.z0, d.z1, [], (a, b) => [a, d.y1, b], nat)
  for (let k = 0, x = d.x0; x < d.x1 - 0.01; k++, x += 0.19) { // golvbrädor
    const g = 0.86 + r() * 0.28
    s.med({ farg: d.golv.clone().multiplyScalar(g), grov: 0.45, adring: 1 })
    const x1 = Math.min(d.x1, x + 0.19)
    s.ruta([x1, d.y0, d.z1], [x1, d.y0, d.z0], [x, d.y0, d.z0], [x, d.y0, d.z1], Math.max(1, Math.round((d.z1 - d.z0) / nat)), 1)
  }
  s.med({ farg: VIT, grov: 0.5 }).lada(d.x0, d.y0, d.z0, d.x1, d.y0 + 0.08, d.z0 + 0.015, { utan: 'z-' }).lada(d.x0, d.y0, d.z0, d.x0 + 0.015, d.y0 + 0.08, d.z1, { utan: 'x-' }).lada(d.x1 - 0.015, d.y0, d.z0, d.x1, d.y0 + 0.08, d.z1, { utan: 'x+' })
  d.inred(s, r, lampor, oppningar)
  if (skugga) {
    vaggar(skugga.ram(), 99)
    vaggMedHal(skugga, d.x0, d.x1, d.z0, d.z1, [], (a, b) => [a, d.y1, b], 99)
    for (const b of s.block) skugga.lada(b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z)
  }
  fonsterdelar()
  s.ram()

  // Dagsljus: provpunkter i varje luft. Kväll: några mjuka prover per lampa. Möblerna skymmer.
  const provD: { p: Vector3; n: Vector3; a: number }[] = [], v = new Vector3(), q = new Vector3(), nm = new Vector3()
  for (const o of oppningar) {
    if (o.slag === 'dorr') continue
    const m = oppningsMatris(o), f = fonstermatt(o), n = new Vector3(0, 0, -1).transformDirection(m)
    for (const l of f.lufter) for (const t of [0.25, 0.75]) for (const u of l.x1 - l.x0 > 0.6 ? [0.25, 0.75] : [0.5]) provD.push({ p: new Vector3(l.x0 + (l.x1 - l.x0) * u, l.y0 + (l.y1 - l.y0) * t, f.glas).applyMatrix4(m), n, a: ((l.x1 - l.x0) * (l.y1 - l.y0)) / (l.x1 - l.x0 > 0.6 ? 4 : 2) })
  }
  const riktn = (fin ? [[0, 0, 0], [1, 0.3, 0], [-0.6, -0.2, 0.8], [-0.4, 0.1, -0.9]] : [[0, 0, 0]]).map((a) => new Vector3(...(a as P3)))
  const block: Box3[] = s.block.map((b) => b.clone().expandByScalar(-0.004)), tak = d.y1 - d.y0
  s.baka(start, (p, n, k, ut) => {
    const tyg = k < 0, igenom = (c: number) => (k === -2 ? 0.12 + 0.55 * Math.abs(c) : 0.15 + 0.6 * Math.abs(c))
    q.copy(p).addScaledVector(n, 0.012)
    let dag = 0.018, R = 0, G = 0, BB = 0
    for (const w of provD) {
      v.copy(w.p).sub(p)
      const l2 = v.lengthSq() + 0.004, l = Math.sqrt(l2), c = v.dot(n) / l, cp = tyg ? igenom(c) : c, cw = -v.dot(w.n) / l
      if (cp <= 0 || cw <= 0) continue
      if (!tyg && skymd(q, w.p, block)) continue
      dag += (w.a * cp * cw) / (Math.PI * l2 + w.a)
    }
    for (const w of lampor) {
      let sum = 0
      for (const o of riktn) {
        nm.copy(w.p).addScaledVector(o, w.r)
        v.copy(nm).sub(p)
        const l2 = v.lengthSq(), l = Math.sqrt(l2), c = v.dot(n) / l, cp = tyg ? igenom(c) : c
        if (cp <= 0 || (!tyg && skymd(q, nm, block))) continue
        sum += cp / (l2 + 0.06 + w.r * w.r)
      }
      sum *= w.styrka / riktn.length
      R += w.farg.r * sum; G += w.farg.g * sum; BB += w.farg.b * sum
    }
    // Studsljus: ljusare mot taket och mitt i rummet än nere i hörnen
    const f = d.fyllnad * (0.72 + 0.28 * ((p.y - d.y0) / tak)) * (0.85 + 0.15 * n.y)
    const hx = Math.min(p.x - d.x0, d.x1 - p.x), hz = Math.min(p.z - d.z0, d.z1 - p.z), hy = Math.min(p.y - d.y0, d.y1 - p.y), ao = [hx, hy, hz].reduce((a, h) => a * (0.78 + 0.22 * Math.min(1, Math.max(0, h) / 0.22 + (h < 0.012 ? 1 : 0))), 1)
    ut[0] = (R + f * VARM.r) * ljus * ao; ut[1] = (G + f * VARM.g) * ljus * ao; ut[2] = (BB + f * VARM.b) * ljus * ao
    ut[3] = Math.min(0.9, dag * ao)
  })
  s.block = []
}
