/**
 * Det som ligger platt på marken: brunnslock, sprickor, lappar och tätade skarvar, och på vintern fotspår och däckspår. Bilderna räknas fram i en atlas med lutning,
 * och läggs på marknätets egna trianglar, så att de följer marken exakt och aldrig sticker upp.
 */
import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardNodeMaterial, RGBAFormat, UnsignedByteType, type Texture } from 'three/webgpu'
import { uSno } from '../../miljo'
import { T, brus, brusCpu, type Nod } from '../../mark/brus'
import { slump } from '../../slump'
import type { Kvalitet } from '../../typer'
import { GEMENSAMT, HUSA, iVarlden, type P2 } from '../data'
import { F, GATLINJER, avstRekt, dorrgangar, klamp, mjuk, tillRam, type Karta } from './former'
import { medLyktsken } from './lyktsken'
import type { Kartnoder } from './material'
import { varldsklot, type Markbit } from './nat'
import { snolager } from './sno'

type Prov = [r: number, g: number, b: number, a: number, h: number]
const RUTOR = 4, ring = (d: number, r: number, b: number) => Math.exp(-(((d - r) / b) ** 2))
/** Avstånd till en slingrig linje längs u, med grenar. */
const slinga = (u: number, v: number, fro: number, amp: number) => { const y = (brusCpu(0, u * 1.1 + fro * 7.3, fro * 3.1, 2.1) - 0.5) * amp + (brusCpu(2, u + fro * 5.7, fro * 1.7, 0.55) - 0.5) * amp * 0.45 + (brusCpu(3, u * 1.3 + fro, fro * 2.3, 0.21) - 0.5) * amp * 0.16; return Math.abs(v - y) }
const spricka = (d: number, b: number, u: number): Prov => { const slut = mjuk(1, 0.7, Math.abs(u)), a = mjuk(b, b * 0.3, d) * slut; return [0.028, 0.026, 0.024, a * 0.9, -a * 0.006] }

const malad = (u: number, v: number, streck: number): Prov => { const w = brusCpu(3, u, v * 0.3, 0.9), g = brusCpu(2, u, v * 0.3, 1.1), a = mjuk(0.52, 0.44, Math.abs(v) + (w - 0.5) * 0.12) * streck * mjuk(0.16, 0.42, w * 0.6 + g * 0.5); return [0.62, 0.62, 0.6, a * 0.86, a * 0.002] }

const dackspar = (u: number, v: number): Prov => { const i = mjuk(0.92, 0.72, Math.abs(v)), m = 0.72 + 0.28 * mjuk(-0.4, 0.4, Math.sin(u * 125.66 + Math.abs(v) * 7)) * mjuk(0.9, 0.2, Math.abs(v)), w = brusCpu(1, u, v * 0.3, 1.9); return [0.17, 0.175, 0.185, i * m * (0.42 + w * 0.5), -i * m * 0.01] }

/** En bild i atlasen: u, v i -1..1. Färgen är linjär, h = höjd i meter. */
const BILDER: { halv: number; f(u: number, v: number): Prov }[] = [
  // 0 brunnslock i gjutjärn med rutmönster, ram och en skarv i asfalten runt om
  { halv: 0.46, f: (u, v) => {
    const d = Math.hypot(u, v) * 0.46, w = brusCpu(3, u * 0.46, v * 0.46, 0.4) - 0.5
    if (d > 0.36) { const s = mjuk(0.43 + w * 0.03, 0.4 + w * 0.03, d); return [0.12, 0.12, 0.118, s * 0.6 * mjuk(0.36, 0.37, d), 0] }
    const x = u * 0.46 / 0.047, z = v * 0.46 / 0.047, k = Math.max(Math.abs(x - Math.round(x)), Math.abs(z - Math.round(z))), knopp = d < 0.265 ? mjuk(0.36, 0.26, k) : 0, spalt = ring(d, 0.302, 0.006), mitt = Math.hypot(Math.abs(u * 0.46) - 0.2, v * 0.46) < 0.018 ? 1 : 0
    const ljus = (0.085 + knopp * 0.085 + (d > 0.31 ? 0.06 : 0)) * (1 + w * 0.5) * (1 - spalt * 0.85) * (1 - mitt * 0.8)
    return [ljus * 1.05, ljus * 0.98, ljus * 0.9, mjuk(0.36, 0.352, d), knopp * 0.004 - spalt * 0.01 - mitt * 0.01]
  } },
  // 1 rensbrunn med galler
  { halv: 0.36, f: (u, v) => {
    const x = u * 0.36, z = v * 0.36, d = Math.hypot(x, z), w = brusCpu(3, x, z, 0.4) - 0.5
    if (d > 0.262) return [0.1, 0.1, 0.098, mjuk(0.33 + w * 0.03, 0.27, d) * 0.65, 0]
    const rad = Math.abs(((z / 0.052) % 1) + 1) % 1, slits = d < 0.205 && Math.abs(x) > 0.014 && rad > 0.3 && rad < 0.72 ? 1 : 0, ram = ring(d, 0.225, 0.005), l = (0.13 + w * 0.05) * (1 - slits * 0.93) * (1 - ram * 0.8)
    return [l * 1.06, l * 0.98, l * 0.88, mjuk(0.262, 0.255, d), -slits * 0.02 - ram * 0.008]
  } },
  // 2 litet lock på tomt eller i gata
  { halv: 0.2, f: (u, v) => {
    const x = u * 0.2, z = v * 0.2, d = Math.hypot(x, z), w = brusCpu(3, x, z, 0.4) - 0.5, spalt = ring(d, 0.125, 0.005), kors = d < 0.1 ? Math.max(mjuk(0.012, 0.007, Math.abs(x)), mjuk(0.012, 0.007, Math.abs(z))) : 0, l = (0.12 + kors * 0.06 + w * 0.05) * (1 - spalt * 0.85)
    return [l * 1.04, l, l * 0.93, mjuk(0.158, 0.15, d), kors * 0.003 - spalt * 0.008]
  } },
  // 3, 4 långa sprickor
  { halv: 1, f: (u, v) => spricka(slinga(u, v, 1, 0.3), 0.012, u) },
  { halv: 1, f: (u, v) => { const a = spricka(slinga(u, v, 2.4, 0.36), 0.011, u), g = u > -0.1 ? spricka(Math.abs(slinga(u, v - (u + 0.1) * 0.55, 3.7, 0.25)), 0.008, u * 0.95) : a; return g[3] > a[3] ? g : a } },
  // 5 krackelering: gränserna mellan slumpade celler
  { halv: 1, f: (u, v) => {
    let a = 9, b = 9; const x = u * 5, z = v * 5, i0 = Math.floor(x), j0 = Math.floor(z)
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5, t = Math.sin(i * 269.5 + j * 183.3) * 43758.5, d = Math.hypot(i + (s - Math.floor(s)) - x, j + (t - Math.floor(t)) - z); if (d < a) { b = a; a = d } else if (d < b) b = d }
    const w = brusCpu(1, u, v, 0.9), r = mjuk(1, 0.45, Math.hypot(u, v) + (w - 0.5) * 0.8), s = mjuk(0.09, 0.025, b - a) * r
    return [0.03, 0.028, 0.026, Math.max(s * 0.85, r * 0.14), -s * 0.006 - r * 0.002]
  } },
  // 6 lapp i nyare asfalt med tätad kant
  { halv: 1, f: (u, v) => {
    const w = (brusCpu(2, u, v, 0.7) - 0.5) * 0.03, d = Math.max(Math.abs(u), Math.abs(v)) + w - 0.88, k = ring(d, 0, 0.022), g = brusCpu(3, u, v, 0.31), l = 0.105 + g * 0.05
    return [l * (1 - k * 0.7), l * (1 - k * 0.7), l * 0.99 * (1 - k * 0.7), Math.max(mjuk(0.012, -0.012, d) * 0.72, k * 0.85), mjuk(0.02, -0.02, d) * 0.004]
  } },
  // 7 tätad skarv: en bred sträng bitumen
  { halv: 1, f: (u, v) => { const d = slinga(u, v, 4.2, 0.06), a = mjuk(0.05, 0.036, d + (brusCpu(3, u, v, 0.35) - 0.5) * 0.02); return [0.032, 0.032, 0.034, a * 0.88, a * 0.002] } },
  // 8 två skosteg
  { halv: 0.62, f: (u, v) => {
    let a = 0, h = 0
    for (const s of [1, -1]) {
      const x = (u - s * 0.5) * 0.62, z = (v - s * 0.17) * 0.62 + x * 0.06 * s, bred = 0.047 - 0.012 * mjuk(-0.02, -0.09, x) * mjuk(-0.14, -0.09, x) + 0.004 * mjuk(0, 0.1, x), d = Math.max(Math.abs(x) - 0.148 + (z / bred) ** 2 * 0.03, Math.abs(z) - bred), i = mjuk(0.006, -0.006, d), sula = 0.75 + 0.25 * mjuk(-0.3, 0.3, Math.sin(x * 260))
      a = Math.max(a, i * sula); h -= i * 0.012 - ring(d, 0.014, 0.012) * 0.004
    }
    return [0.3, 0.34, 0.42, a * 0.62, h]
  } },
  // 9 däckspår längs u, tonas ut på tvären
  { halv: 1, f: (u, v) => dackspar(u, v) },
  // 10 löst grus som sopats ihop
  { halv: 1, f: (u, v) => { const r = mjuk(1, 0.2, Math.hypot(u, v * 1.2) + (brusCpu(1, u, v, 1.3) - 0.5) * 0.9), g = brusCpu(3, u, v, 0.23), a = mjuk(0.62, 0.7, g * 0.7 + r * 0.35) * r, l = 0.24 + brusCpu(2, u, v, 0.27) * 0.16; return [l, l * 0.96, l * 0.89, a, a * 0.004] } },
  // 11 målad heldragen linje, nött. 12 streckad: två streck per bild
  { halv: 1, f: (u, v) => malad(u, v, 1) },
  { halv: 1, f: (u, v) => malad(u, v, mjuk(0.27, 0.255, Math.abs(Math.abs(u) - 0.5))) },
  // 13 däckspår som löper ut i gatans snö
  { halv: 1, f: (u, v) => { const p = dackspar(u, v), slut = mjuk(0.9, -0.7, u + (brusCpu(2, u, v, 0.8) - 0.5) * 0.5); return [p[0], p[1], p[2], p[3] * slut, p[4] * slut] } }
]
async function atlas(kval: Kvalitet, paus: () => Promise<void> | void) {
  const N = kval === 'lag' ? 768 : 1024, n = N / RUTOR, F1 = new Uint8Array(N * N * 4), F2 = new Uint8Array(N * N * 4).fill(128), h = new Float32Array(n * n)
  for (let b = 0; b < BILDER.length; b++) {
    const { f, halv } = BILDER[b], x0 = (b % RUTOR) * n, y0 = Math.floor(b / RUTOR) * n
    for (let j = 0; j < n; j++) {
      if (j % 32 === 0) await paus()
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) / n) * 2.08 - 1.04, v = ((j + 0.5) / n) * 2.08 - 1.04, p = f(u, v), k = ((y0 + j) * N + x0 + i) * 4, kant = Math.max(Math.abs(u), Math.abs(v)) > 0.985 ? 0 : 1
        for (let q = 0; q < 3; q++) F1[k + q] = 255 * Math.sqrt(klamp(p[q]))
        F1[k + 3] = 255 * klamp(p[3]) * kant
        h[j * n + i] = p[4]
      }
    }
    const steg = (2.08 * halv * 2) / n
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = ((y0 + j) * N + x0 + i) * 4, m = j * n + i; F2[k] = 127.5 + klamp((h[m - 1] - h[m + 1]) / steg / 1.2, -1) * 127.5; F2[k + 1] = 127.5 + klamp((h[m - n] - h[m + n]) / steg / 1.2, -1) * 127.5 }
  }
  return [F1, F2].map((d) => {
    const t = new DataTexture(d as never, N, N, RGBAFormat, UnsignedByteType)
    t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
    return t
  })
}

/** Ett märke på marken: plats i husramen, riktning, halva längden och bredden, vilken bild, styrka och om det bara finns i snö. */
export interface Marke { x: number; z: number; v: number; l: number; b: number; bild: number; styrka: number; sno?: boolean }

/** Brunnar och lock i gatan och på gångvägarna, lästa ur flygfotot (världen). */
const LOCK: P2[] = [[-80.4, 83.7], [-79.2, 84.8], [-84, 84.7], [-73.6, 85.5], [-63.1, 83], [-62.9, 84.4], [-75.2, 100.9], [-76.8, 100.5], [27.4, -69.3], [28.8, -70.1], [23, -59.5], [36.1, -71.8], [56.1, -80.2], [89, -118.4], [90.9, -118.9], [-72.2, -89.6], [0, -30.8]]
const SMALOCK: P2[] = [[-60, 76.9], [-47.5, -63.1], [-39.9, -75.3], [-33.4, 38], [-42.1, -41.2], [-41.5, -41.7], [-49.1, 72.8], [-49.7, 72.9], [-62.2, 65.3], [-61.6, 65.2]]

/** Målade linjer (världen): gångvägens mittlinje och den större vägen i norr med streck i mitten och längs kanterna, spårade i flygfotot. [linje, i sidled, hel, styrka] */
export const GANGLINJE: P2[] = [[144.3, -147.5], [140.4, -140.5], [135.1, -129.8], [129.8, -120.6], [123.3, -110.5], [115.5, -96.9], [109.2, -87], [104.9, -80.3], [102.7, -76.9], [100.2, -74.3], [93.9, -70], [89.7, -67.1], [86.6, -65.2], [84.2, -63], [74.1, -45.7], [66.7, -33], [57, -16.5], [52.9, -9.7], [43.4, 7.9], [37.8, 17.6]]
export const NORRA: P2[] = [[-145.99, -133.96], [-133.36, -138.13], [-120.18, -138.27], [-105.56, -137.27], [-97.5, -137.94], [-76.33, -135.82], [-49.53, -134.66], [-29.12, -136.19], [-9.11, -139.38], [16.41, -145.69], [69.88, -158.94], [93.31, -163.83], [118.11, -168.06], [138.99, -169.46]]

function marken(k: Karta): Marke[] {
  const ut: Marke[] = [], r = slump(6603), asf = (x: number, z: number) => k.prov(F.asfalt, x, z)
  const satt = (m: Marke) => { if (avstRekt(m.x, m.z, k.hal) > Math.hypot(m.l, m.b) * 0.75) ut.push(m) }
  // Brunnar
  const brunnar: P2[] = LOCK.map((p) => tillRam(...p))
  for (const p of GEMENSAMT.lagningar) {
    const q = p.map((v) => tillRam(v[0], v[1])), c = [0, 1].map((i) => q.reduce((s, v) => s + v[i], 0) / q.length) as P2, s = Math.max(...q.map((v) => Math.hypot(v[0] - c[0], v[1] - c[1])))
    if (s < 0.9) { if (!brunnar.some((b) => Math.hypot(b[0] - c[0], b[1] - c[1]) < 0.9)) brunnar.push(c) } else {
      // En smal lång lagning tvärs över gatan är en tätad skarv
      let l = 0, a = q[0], b = q[1]; q.forEach((v, i) => { const w = q[(i + 1) % q.length], n = Math.hypot(w[0] - v[0], w[1] - v[1]); if (n > l) { l = n; a = v; b = w } })
      const bredd = q.reduce((m, v) => Math.max(m, Math.abs((v[0] - a[0]) * (b[1] - a[1]) - (v[1] - a[1]) * (b[0] - a[0])) / l), 0)
      if (bredd < 1.2) for (let i = 0, n = Math.max(1, Math.round(l / 2.4)); i < n; i++) { const t = (i + 0.5) / n; satt({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, v: Math.atan2(b[1] - a[1], b[0] - a[0]), l: l / n / 2 / 0.97, b: 0.9, bild: 7, styrka: 0.8 }) }
    }
  }
  for (const [x, z] of brunnar) { const d = asf(x, z), galler = d > 0 && d < 0.75; satt({ x, z, v: r() * 3, l: galler ? 0.36 : 0.46, b: galler ? 0.36 : 0.46, bild: galler ? 1 : 0, styrka: 1 }) }
  for (const p of SMALOCK) { const [x, z] = tillRam(...p); satt({ x, z, v: r() * 3, l: 0.2, b: 0.2, bild: 2, styrka: 1 }) }
  // Målade linjer. Perioden i den streckade bilden är halva märket: tre meter i kanten och sex i mitten
  const mala = (l: P2[], sidled: number, halv: number, bild: number, bredd: number, styrka: number) => {
    let rest = 0
    for (let i = 1; i < l.length; i++) {
      const a = tillRam(...l[i - 1]), b = tillRam(...l[i]), n = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / n, uz = (b[1] - a[1]) / n
      if (bild === 11) { const m = Math.ceil(n / 7); for (let q = 0; q < m; q++) { const s = ((q + 0.5) / m) * n; satt({ x: a[0] + ux * s - uz * sidled, z: a[1] + uz * s + ux * sidled, v: Math.atan2(uz, ux), l: n / m / 2 / 0.985, b: bredd, bild, styrka: styrka * (i > l.length - 3 ? 0.55 : 1) }) } continue }
      let s = halv - rest
      for (; s < n; s += halv * 2) satt({ x: a[0] + ux * s - uz * sidled, z: a[1] + uz * s + ux * sidled, v: Math.atan2(uz, ux), l: halv, b: bredd, bild, styrka })
      rest = n - (s - halv)
    }
  }
  mala(GANGLINJE, 0, 0, 11, 0.12, 1)
  mala(NORRA, 0, 6, 12, 0.15, 1); mala(NORRA, 3.35, 3, 12, 0.15, 0.95); mala(NORRA, -3.35, 3, 12, 0.15, 0.95)
  // Slitage längs Rallarringen
  const upptaget = (x: number, z: number, d: number) => ut.some((m) => Math.hypot(m.x - x, m.z - z) < d)
  for (const g of GATLINJER) if (g.gata) for (let i = 1; i < g.linje.length; i++) {
    const [a, b] = [g.linje[i - 1], g.linje[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, rikt = Math.atan2(uz, ux)
    for (let s = r() * 5; s < l; s += 3.4 + r() * 4.6) {
      const q = r(), lat = (r() - 0.5) * 5.4, x = a[0] + ux * s - uz * lat, z = a[1] + uz * s + ux * lat
      if (asf(x, z) < 0.25 || upptaget(x, z, 2)) continue
      if (q < 0.36) satt({ x, z, v: rikt + (r() - 0.5) * 0.35, l: 1 + r() * 0.9, b: 0.8 + r() * 0.4, bild: 3 + Math.round(r()), styrka: 0.55 + r() * 0.4 })
      else if (q < 0.55) satt({ x: a[0] + ux * s, z: a[1] + uz * s, v: rikt + Math.PI / 2 + (r() - 0.5) * 0.3, l: 1.9 + r() * 1.1, b: 1, bild: 3 + Math.round(r()), styrka: 0.6 + r() * 0.35 })
      else if (q < 0.68) satt({ x, z, v: r() * 6, l: 0.5 + r() * 0.5, b: 0.45 + r() * 0.4, bild: 5, styrka: 0.35 + r() * 0.4 })
      else if (q < 0.74) satt({ x, z, v: rikt + (r() - 0.5) * 0.05, l: 0.5 + r() * 1.1, b: 0.4 + r() * 0.35, bild: 6, styrka: 0.5 + r() * 0.35 })
      else if (q < 0.92 && asf(x, z) < 1.4) satt({ x, z, v: rikt, l: 0.7 + r() * 0.9, b: 0.35 + r() * 0.3, bild: 10, styrka: 0.5 + r() * 0.4 })
    }
  }
  // Vinter: steg från varje dörr ut till gatan
  const steg = (vag: P2[]) => {
    for (let i = 1; i < vag.length; i++) {
      const [a, b] = [vag[i - 1], vag[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), v = Math.atan2(b[1] - a[1], b[0] - a[0])
      for (let s = 0.7; s < l; s += 1.28) { const o = (r() - 0.5) * 0.22; satt({ x: a[0] + Math.cos(v) * s - Math.sin(v) * o, z: a[1] + Math.sin(v) * s + Math.cos(v) * o, v: v + (r() - 0.5) * 0.12, l: 0.62, b: 0.62, bild: 8, styrka: 0.75 + r() * 0.25, sno: true }) }
    }
  }
  const tillGatan = (p: P2): P2 | undefined => { for (let d = 0.5; d < 16; d += 0.4) for (let a = 0; a < 32; a++) { const x = p[0] + Math.cos(a * 0.19635) * d, z = p[1] + Math.sin(a * 0.19635) * d; if (asf(x, z) > 0.6) return [x, z] } }
  for (const d of dorrgangar) { const g = tillGatan(d.mitt), fram: P2 = [d.dorr[0] + d.ut[0] * 1.2, d.dorr[1] + d.ut[1] * 1.2]; steg(g ? [fram, d.mitt, g] : [fram, d.mitt]) }
  // Någon har gått tvärs över triangeln, och barnen har varit ute på gräsmattan
  steg(([[-41.4, -4], [-36.5, 1.5], [-33.8, 8.2], [-30.4, 13.4]] as P2[]).map((p) => tillRam(...p)))
  // Däckspår in under varje carport
  for (const h of HUSA) if (h.garage && h.garage.slag !== 'inget') {
    const cx = (h.garage.X0 ?? -4.1) / 2 + 0.1, z1 = h.garage.Z1 ?? 0.4
    for (const s of [0.73, -0.73]) {
      const a = tillRam(...iVarlden(h.plats, cx + s, z1)), b = tillRam(...iVarlden(h.plats, cx + s, z1 + 1)), dx = b[0] - a[0], dz = b[1] - a[1]
      let l = 1; while (l < 16 && asf(a[0] + dx * l, a[1] + dz * l) < 1) l += 0.5
      for (let i = 0, n = Math.max(1, Math.round(l / 2)); i < n && l < 16; i++) { const t = ((i + 0.5) / n) * l; satt({ x: a[0] + dx * t, z: a[1] + dz * t, v: Math.atan2(dz, dx), l: l / n / 2, b: 0.13, bild: i === n - 1 ? 13 : 9, styrka: 0.85, sno: true }) }
    }
  }
  return ut
}

/** Lägger märkena på marknätets trianglar, ett nät i taget. */
function paslag(k: Karta, lista: Marke[]) {
  const CELL = 4, kn = (i: number, j: number) => (i + 500) * 1000 + j + 500
  // Vilka märken som ligger i varje ruta
  const rutor = new Map<number, number[]>()
  lista.forEach((m, n) => { const R = Math.hypot(m.l, m.b); for (let i = Math.floor((m.x - R) / CELL); i <= Math.floor((m.x + R) / CELL); i++) for (let j = Math.floor((m.z - R) / CELL); j <= Math.floor((m.z + R) / CELL); j++) { const q = kn(i, j), l = rutor.get(q); if (l) l.push(n); else rutor.set(q, [n]) } })
  const tagna = new Set<number>()
  let pos: number[] = [], nor: number[] = [], sno: number[] = [], dk: number[] = [], dr: number[] = []
  return {
    /** slag = 0 gata, 1 sten, 2 grönt. */
    lagg(slag: number, g: BufferGeometry) {
      const ix = g.index!.array, P = g.attributes.position.array, N = g.attributes.normal.array, S = g.attributes.sno.array
      for (let t = 0; t < ix.length; t += 3) {
        const v = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3], x0 = Math.min(P[v[0]], P[v[1]], P[v[2]]), x1 = Math.max(P[v[0]], P[v[1]], P[v[2]]), z0 = Math.min(P[v[0] + 2], P[v[1] + 2], P[v[2] + 2]), z1 = Math.max(P[v[0] + 2], P[v[1] + 2], P[v[2] + 2])
        tagna.clear()
        for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) for (const n of rutor.get(kn(i, j)) ?? []) {
          if (tagna.has(n)) continue
          tagna.add(n)
          const m = lista[n]
          if (m.bild < 11 && x1 - x0 > 9 || m.bild === 13 && x1 - x0 > 9) continue
          const c = Math.cos(m.v), s = Math.sin(m.v), uv = v.map((q) => { const dx = P[q] - m.x, dz = P[q + 2] - m.z; return [(dx * c + dz * s) / m.l, (dz * c - dx * s) / m.b] })
          if (uv.every((q) => q[0] > 1) || uv.every((q) => q[0] < -1) || uv.every((q) => q[1] > 1) || uv.every((q) => q[1] < -1)) continue
          // Sprickor och lock hör till gatan. Samma triangel kan finnas i flera lager: ta den bara en gång
          if (!m.sno && m.bild !== 2 && slag !== 0) continue
          if ((m.sno || m.bild === 2) && slag !== hem(k, m)) continue
          v.forEach((q, i) => { pos.push(P[q], P[q + 1], P[q + 2]); nor.push(N[q], N[q + 1], N[q + 2]); const w = (q / 3) * 4; sno.push(S[w], S[w + 1], S[w + 2], 0); dk.push(uv[i][0], uv[i][1], m.bild, m.sno ? -m.styrka : m.styrka); dr.push(c, s) })
        }
      }
    },
    /** Det som lagts sedan sist, eller inget. */
    ta() {
      if (!pos.length) return
      const geo = new BufferGeometry()
      for (const [namn, a, n] of [['position', pos, 3], ['normal', nor, 3], ['sno', sno, 4], ['dk', dk, 4], ['dr', dr, 2]] as const) geo.setAttribute(namn, new BufferAttribute(new Float32Array(a), n))
      geo.setIndex(new BufferAttribute(Uint32Array.from({ length: pos.length / 3 }, (_, i) => i), 1))
      geo.boundingSphere = varldsklot(pos, geo.index!.array)
      pos = []; nor = []; sno = []; dk = []; dr = []
      return geo
    }
  }
}

export interface Slitage { /** Ett nät per bit i `bitar`, där det finns märken. */ geo: { g: BufferGeometry; ute: boolean }[]; mat: MeshStandardNodeMaterial; bilder: Texture[]; antal: number }
export async function skapaSlitage(k: Karta, bitar: Markbit[], noder: Kartnoder, kval: Kvalitet, paus: () => Promise<void> | void): Promise<Slitage> {
  const bilder = await atlas(kval, paus), lista = marken(k), p0 = paslag(k, lista), geo: Slitage['geo'] = []
  for (const b of bitar) {
    await paus()
    for (const [slag, g] of [b.gata, b.sten, b.gront].entries()) if (g) p0.lagg(slag, g)
    const g = p0.ta()
    if (g) geo.push({ g, ute: b.ute })
  }
  return { geo, mat: slitagematerial(noder, bilder), bilder, antal: lista.length }
}
/** Attributen på hörnen: `dk` = läget i bilden, vilken bild och styrkan (negativ: bara i snö), `dr` = riktningen, `sno` som i marknätet. */
export function slitagematerial(noder: Kartnoder, [tF, tL]: Texture[]): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial({ metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), p: Nod = T.positionGeometry.xz, d: Nod = T.attribute('dk', 'vec4'), rik: Nod = T.attribute('dr', 'vec2'), ga: Nod = T.attribute('sno', 'vec4')
  const bild = d.z.add(0.5).floor(), uv = d.xy.div(1.04).clamp(-0.995, 0.995).mul(0.5).add(0.5).add(T.vec2(bild.mod(RUTOR), bild.div(RUTOR).floor())).div(RUTOR), gx = T.dFdx(d.xy).div(2.08 * RUTOR), gy = T.dFdy(d.xy).div(2.08 * RUTOR)
  const f = T.texture(tF, uv).grad(gx, gy).toVar(), l = T.texture(tL, uv).grad(gx, gy).xy.sub(0.5).mul(2.4).toVar(), inne = T.step(T.max(d.x.abs(), d.y.abs()), 1), vinter = T.step(d.w, 0), b = brus(p, 0.62)
  const A = noder.a(p).toVar(), B = noder.b(p).toVar(), G = noder.gata(p).toVar(), s = snolager(p, { V: A.x.negate(), S: B.z.negate(), E: B.w.negate(), lage: G.x, spar: G.y }, false)
  // Brunnslock och sprickor försvinner under packad snö, spåren finns bara i den
  const jarn = T.step(bild, 2.5), tack = T.mix(s.x.mul(0.96).oneMinus(), T.smoothstep(0.35, 0.8, s.x).mul(T.smoothstep(0.1, 0.5, uSno)), vinter)
  m.opacityNode = f.w.mul(d.w.abs()).mul(inne).mul(tack).mul(T.mix(b.y.mul(0.5).add(0.7).min(1), 1, jarn))
  m.colorNode = f.xyz.mul(f.xyz).mul(b.x.mul(0.4).add(0.8)).mul(T.mix(1, 0.6, T.smoothstep(0, 0.3, uSno).mul(vinter.oneMinus())))
  m.roughnessNode = T.mix(T.mix(0.9, 0.5, jarn), 0.75, vinter)
  m.positionNode = T.positionGeometry.add(T.vec3(0, ga.x.mul(uSno), 0))
  const lv = T.vec2(l.x.mul(rik.x).sub(l.y.mul(rik.y)), l.x.mul(rik.y).add(l.y.mul(rik.x))), lutn = T.normalGeometry.xz.div(T.normalGeometry.y).add(ga.yz.mul(uSno)).add(lv)
  m.normalNode = T.transformNormalToView(T.normalize(T.vec3(lutn.x, 1, lutn.y)))
  return medLyktsken(m)
}
/** Vilket lager ett märke ligger på: gatan, det stenlagda eller det gröna. */
const hem = (k: Karta, m: Marke) => { const a = k.prov(F.asfalt, m.x, m.z), s = Math.max(k.prov(F.marksten, m.x, m.z), k.prov(F.sten, m.x, m.z), k.prov(F.tra, m.x, m.z)); return a > 0 ? 0 : s > 0 ? 1 : 2 }
