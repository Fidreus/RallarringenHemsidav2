// Vad fönstren speglar: ett panorama av gatan, räknat ur kartan med strålgång per kolumn. Ingen extra rendering behövs.
// Himlen är genomskinlig (alfa 0) och tas från scenens omgivningsljus. Färgen lagras som roten ur strålningen.
import { ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType, Vector3 } from 'three/webgpu'
import { byggnader, hinder } from '../../../data/karta.json'
import { solriktning, tillHus66, tillVarld } from '../plats'
import { slump } from '../slump'
import { GATA, GATLYKTA } from '../tomt'

type Rgb = [number, number, number]
/** Panoramat täcker dessa höjdvinklar i grader. */
export const EL = { ner: -14, upp: 20 }
const OGA = 1.65, GRAD = 180 / Math.PI

/** Slätt brus i 1D/2D, -1..1. */
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1 }
function brus(x: number, y: number) {
  const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v)
  return (hash(a, b) * (1 - s) + hash(a + 1, b) * s) * (1 - t) + (hash(a, b + 1) * (1 - s) + hash(a + 1, b + 1) * s) * t
}

interface Hus { k: number[][]; cx: number; cz: number; ax: number; az: number; halv: number; nock: number; farg: Rgb; id: number }
const FASADER: Rgb[] = [[0.2, 0.03, 0.02], [0.48, 0.34, 0.13], [0.5, 0.49, 0.45], [0.055, 0.062, 0.07], [0.42, 0.37, 0.29], [0.24, 0.3, 0.3], [0.2, 0.03, 0.02]]

function hus(cx0: number, cz0: number): Hus[] {
  return byggnader.flatMap((b) => {
    const k = b.kontur as number[][], n = k.length, cx = k.reduce((s, p) => s + p[0], 0) / n, cz = k.reduce((s, p) => s + p[1], 0) / n
    const d = Math.hypot(cx - cx0, cz - cz0)
    if (d > 170 || d < 13) return []
    // Nocken löper längs den längsta väggen
    let L = 0, ax = 1, az = 0
    k.forEach((p, i) => { const q = k[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > L) { L = l; ax = (q[0] - p[0]) / l; az = (q[1] - p[1]) / l } })
    const halv = Math.max(...k.map((p) => Math.abs((p[0] - cx) * -az + (p[1] - cz) * ax)))
    return [{ k, cx, cz, ax, az, halv, nock: halv > 3.6 ? 6.6 : 3.7, farg: FASADER[b.id % FASADER.length], id: b.id }]
  })
}

/** Bygger panoramat för dag eller jul, några kolumner per steg. `bredd` i bildpunkter för hela varvet. */
export function* panoramasteg(jul: boolean, bredd: number): Generator<void, DataTexture> {
  const H = Math.round(bredd / 8), px = new Float32Array(bredd * H * 4), oga = tillVarld(4, OGA, 4.5), alla = hus(oga.x, oga.z), r = slump(1966)
  const sol = solriktning(115, 40), dag = (a: Rgb, nx: number, ny: number, nz: number): Rgb => {
    const s = Math.max(0, nx * sol.x + ny * sol.y + nz * sol.z) * 1.25 + 0.3 + 0.12 * ny
    return [a[0] * s, a[1] * s, a[2] * s * 1.03]
  }
  const natt = (a: Rgb, ljus = 1): Rgb => [a[0] * 0.11 * ljus, a[1] * 0.14 * ljus, a[2] * 0.24 * ljus]
  const SNO: Rgb = [0.115, 0.14, 0.22]
  // Träd: i den gröna triangeln, bakom husen och vid tomterna
  const trad = Array.from({ length: 95 }, () => {
    const a = r() * Math.PI * 2, d = 26 + r() * r() * 120, h = 3 + r() * 7
    return { x: oga.x + Math.cos(a) * d, z: oga.z + Math.sin(a) * d, d, a, h, b: h * (0.28 + r() * 0.2), ton: 0.7 + r() * 0.7, fro: r() * 99, barr: r() < 0.25 }
  }).filter((t) => !alla.some((q) => Math.hypot(q.cx - t.x, q.cz - t.z) < q.halv + 3) && Math.abs(tillHus66(new Vector3(t.x, 0, t.z)).z - GATA.mitt) > 5)
  const hackar = hinder.filter((q) => q.slag === 'hedge').flatMap((q) => (q.linje as number[][]).slice(1).map((p, i) => [q.linje[i], p]))
  const lykta = tillVarld(GATLYKTA.x, 0, GATLYKTA.z)

  for (let i = 0; i < bredd; i++) {
    if (i % 32 === 31) yield
    const az = ((i + 0.5) / bredd - 0.5) * Math.PI * 2, dx = Math.cos(az), dz = Math.sin(az), el = (j: number) => EL.ner + ((j + 0.5) / H) * (EL.upp - EL.ner), rad = (e: number) => ((e - EL.ner) / (EL.upp - EL.ner)) * H - 0.5
    const vink = (h: number, d: number) => Math.atan2(h - OGA, d) * GRAD
    const satt = (j: number, c: Rgb, a = 1) => { const o = (j * bredd + i) * 4; for (let q = 0; q < 3; q++) px[o + q] = px[o + q] * (1 - a) + c[q] * a; px[o + 3] = px[o + 3] * (1 - a) + a }
    const kolumn = (e0: number, e1: number, f: (e: number) => Rgb | null) => {
      const j0 = Math.max(0, Math.floor(rad(e0))), j1 = Math.min(H - 1, Math.ceil(rad(e1)))
      for (let j = j0; j <= j1; j++) { const a = Math.min(1, Math.max(0, rad(e1) - j + 0.5)) * Math.min(1, Math.max(0, j - rad(e0) + 0.5)), c = a > 0 ? f(el(j)) : null; if (c) satt(j, c, a) }
    }
    // Skogsbryn längst bort och mark
    const bryn = 2.4 + brus(az * 7, 1) * 0.9 + brus(az * 60, 5) * 0.35 + Math.abs(brus(az * 210, 2)) * 0.5
    kolumn(-1, bryn, () => (jul ? [0.018, 0.024, 0.045] : [0.075, 0.095, 0.075]))
    kolumn(EL.ner - 1, -0.05, (e) => {
      const d = OGA / Math.tan(-e / GRAD), x = oga.x + dx * d, z = oga.z + dz * d, q = tillHus66(new Vector3(x, 0, z))
      const gata = q.z > GATA.z0 && q.z < GATA.z1, n = brus(x * 0.5, z * 0.5) * 0.14 + (d < 25 ? brus(x * 5, z * 5) * 0.1 : 0)
      if (jul) return gata ? [0.075 * (1 + n), 0.092 * (1 + n), 0.145 * (1 + n)] : [SNO[0] * (1 + n), SNO[1] * (1 + n), SNO[2] * (1 + n)]
      return gata || (q.z < GATA.z0 && q.z > -1) ? [0.2 * (1 + n), 0.2 * (1 + n), 0.195 * (1 + n)] : [0.105 * (1 + n * 2), 0.165 * (1 + n * 2), 0.045 * (1 + n)]
    })

    const lager: { d: number; rita(): void }[] = []
    for (const b of alla) {
      const rx = b.cx - oga.x, rz = b.cz - oga.z
      if (rx * dx + rz * dz < 0 || Math.abs(rx * dz - rz * dx) > 22) continue
      let t0 = 1e9, t1 = 0, kant = 0, langs = 0, nx = 0, nz = 0
      b.k.forEach((p, m) => {
        const q = b.k[(m + 1) % b.k.length], ex = q[0] - p[0], ez = q[1] - p[1], det = dx * -ez + ex * dz
        if (Math.abs(det) < 1e-9) return
        const px0 = p[0] - oga.x, pz0 = p[1] - oga.z, t = (px0 * -ez + ex * pz0) / det, s = (dx * pz0 - dz * px0) / det
        if (s < 0 || s > 1 || t < 1) return
        if (t < t0) { t0 = t; kant = m; const l = Math.hypot(ex, ez); langs = s * l; nx = ez / l; nz = -ex / l; if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz } }
        if (t > t1) t1 = t
      })
      if (t1 <= 0 || t0 > 1e8) continue
      const hojd = (t: number) => { const v = Math.abs((oga.x + dx * t - b.cx) * -b.az + (oga.z + dz * t - b.cz) * b.ax); return 2.55 + Math.max(0, 1 - v / b.halv) * (b.nock - 2.55) }
      const vagg = vink(hojd(t0), t0), dis = Math.exp(-t0 / 420)
      let topp = vagg
      for (let q = 1; q <= 10; q++) topp = Math.max(topp, vink(hojd(t0 + ((t1 - t0) * q) / 10) + 0.12, t0 + ((t1 - t0) * q) / 10))
      lager.push({ d: t0, rita() {
        const pannor: Rgb = [0.3, 0.095, 0.055], tak = jul ? SNO : dag(pannor, nx * 0.6, 0.78, nz * 0.6), fas = jul ? natt(b.farg) : dag(b.farg, nx, 0, nz)
        kolumn(vagg - 0.05, topp, (e) => { const n = 1 + brus(az * 300, e * 14) * 0.12; return [tak[0] * n, tak[1] * n, tak[2] * n] })
        kolumn(vink(0, t0), vagg, (e) => {
          const h = OGA + Math.tan(e / GRAD) * t0, m = langs % 2.7, fonster = m > 0.85 && m < 1.95 && h > 0.95 && h < 2.1, karm = m > 0.73 && m < 2.07 && h > 0.83 && h < 2.22
          const vit: Rgb = jul ? natt([0.7, 0.7, 0.7]) : dag([0.7, 0.7, 0.7], nx, 0, nz)
          if (fonster) { const tand = hash(Math.floor(langs / 2.7) + kant * 7, b.id % 97) > -0.35; return jul ? (tand ? [1.0, 0.55, 0.22] : [0.03, 0.04, 0.07]) : [0.07, 0.085, 0.1] }
          if (karm || h > hojd(t0) - 0.22) return vit
          return [fas[0] * dis, fas[1] * dis, fas[2] * dis]
        })
      } })
    }
    for (const t of trad) {
      const v = Math.atan2(Math.sin(az - t.a), Math.cos(az - t.a)) * t.d
      if (Math.abs(v) > t.b * 1.2) continue
      lager.push({ d: t.d, rita() {
        const u = v / t.b, mitt = t.h * 0.58, halv = t.h * 0.46
        kolumn(vink(0, t.d), vink(t.h * 1.12, t.d), (e) => {
          const h = OGA + Math.tan(e / GRAD) * t.d, w = (h - mitt) / halv, form = t.barr ? Math.abs(u) * 1.15 + (h / t.h) - 1 + (h < t.h * 0.08 ? 9 : 0) : Math.sqrt(u * u + w * w) - 1
          const lov = brus(v * 2.6 + t.fro, h * 2.6) * 0.17 + brus(v * 8, h * 8 + t.fro) * 0.15
          if (form + lov > 0) return Math.abs(v) < 0.1 && h < mitt ? (jul ? [0.012, 0.014, 0.022] : [0.05, 0.04, 0.03]) : null
          const ljus = (0.62 + 0.4 * w + brus(v * 5 + 3, h * 5) * 0.5) * t.ton
          if (jul) { const s = Math.max(0, w * 0.5 + brus(v * 4, h * 6) * 0.8); return [0.014 + SNO[0] * s * 0.6, 0.02 + SNO[1] * s * 0.6, 0.03 + SNO[2] * s * 0.6] }
          return [Math.max(0.01, 0.075 * ljus), Math.max(0.015, 0.115 * ljus), Math.max(0.01, 0.035 * ljus)]
        })
      } })
    }
    for (const [p, q] of hackar) {
      const ex = q[0] - p[0], ez = q[1] - p[1], det = dx * -ez + ex * dz, x = p[0] - oga.x, z = p[1] - oga.z, t = (x * -ez + ex * z) / det, s = (dx * z - dz * x) / det
      if (s < 0 || s > 1 || t < 6 || t > 170) continue
      lager.push({ d: t, rita: () => kolumn(vink(0, t), vink(1.7, t), (e) => { const h = OGA + Math.tan(e / GRAD) * t, n = 0.75 + h * 0.18 + brus(s * 60 * Math.hypot(ex, ez) / 10, h * 9) * 0.35; return jul ? (h > 1.45 ? SNO : [0.015 * n, 0.022 * n, 0.035 * n]) : [0.05 * n, 0.085 * n, 0.028 * n] }) })
    }
    const ld = Math.hypot(lykta.x - oga.x, lykta.z - oga.z), lv = Math.atan2(Math.sin(az - Math.atan2(lykta.z - oga.z, lykta.x - oga.x)), Math.cos(az - Math.atan2(lykta.z - oga.z, lykta.x - oga.x))) * ld
    if (Math.abs(lv) < 0.075) lager.push({ d: ld, rita: () => kolumn(vink(0, ld), vink(GATLYKTA.h, ld), () => (jul ? [0.05, 0.06, 0.09] : [0.34, 0.35, 0.35])) })
    lager.sort((a, b) => b.d - a.d).forEach((l) => l.rita())
  }
  const data = new Uint8Array(px.length)
  for (let k = 0; k < px.length; k++) { const a = k % 4 === 3 ? px[k] : px[k - (k % 4) + 3]; data[k] = Math.round(255 * Math.min(1, k % 4 === 3 ? a : a > 1e-4 ? Math.sqrt(Math.max(0, px[k] / a)) : 0.3)) }
  const t = new DataTexture(data, bredd, H, RGBAFormat, UnsignedByteType)
  t.colorSpace = NoColorSpace
  t.wrapS = RepeatWrapping
  t.wrapT = ClampToEdgeWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

export function byggPanorama(jul: boolean, bredd: number): DataTexture {
  const g = panoramasteg(jul, bredd)
  for (;;) { const s = g.next(); if (s.done) return s.value }
}
