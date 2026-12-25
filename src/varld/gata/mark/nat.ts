/**
 * Marknätet: ett rutnät som delas där det behövs (gatukanter, snövallar, branter) och följer hojd(x, z). Alla material delar på hörnen och har
 * var sitt index, så vid gränsen mellan två ytor ligger båda på exakt samma höjd och kanten avgörs per bildpunkt i materialet.
 */
import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three/webgpu'
import type { Kvalitet } from '../../typer'
import { markhojd, niva } from '../../mark/hojd'
import { hojd } from '../hojd'
import { ovardat, vallruta } from '../vall'
import { F, MITT, NARA66, RADIE, TVARS, andraSidan, avstRekt, klamp, mjuk, urRam, type Hal, type Karta } from './former'
import { lutningar, snotjocklek } from './sno'

/** Husramens höjd: marken i världen, avläst i husramens koordinater. */
export const hojdRam = (X: number, Z: number) => { const w = urRam(X, Z); return hojd(w[0], w[1]) }

/** Bitar inne i hålet som den färdiga ytan lämnar öppna (hela meter): infarten till nr 62, entrén till nr 68 och golvkanten på nr 64. De ligger en hårsmån lägre, så att den färdiga ytan vinner där båda finns. */
const LAPPAR: Hal[] = [{ x0: 32, x1: 38, z0: -2, z1: 8 }, { x0: -21, x1: -13, z0: -6, z1: 2 }, { x0: 18, x1: 28, z0: -3, z1: 3 }]
/** Andra sidan gatan (former.ts), en rad för varje meter, från drygt en meter ut i gatan. Där är det den här marken som gäller, i sin rätta höjd. */
for (let z = NARA66.z0; z < NARA66.z1; z++) { const x1 = Math.min(NARA66.x1, Math.ceil(-(TVARS.c - 2.2 + (z + 1) * TVARS.z) / TVARS.x)); if (x1 > NARA66.x0) LAPPAR.push({ x0: NARA66.x0, x1, z0: z, z1: z + 1 }) }

const HALV = 512, FIN = 0.25 // halva rutnätets sida, och den minsta rutan
export interface Marknat { gata: BufferGeometry[]; sten: BufferGeometry[]; gront: BufferGeometry[]; horn: number }

export async function skapaNat(k: Karta, kval: Kvalitet, paus: () => Promise<void> | void): Promise<Marknat> {
  const hog = kval === 'hog', { hal } = k
  // --- Hur fint varje kvadratmeter behöver delas, och vilka ytor som finns där (bitar: 1 gata, 2 sten och trä, 4 grönt) ---
  const x0 = Math.ceil(k.X[0]) + 1, x1 = Math.floor(k.X[k.b - 1]) - 1, z0 = Math.ceil(k.Z[0]) + 1, z1 = Math.floor(k.Z[k.h - 1]) - 1, nx = x1 - x0, nz = z1 - z0
  const vill = new Float32Array(nx * nz).fill(32), slag = new Uint8Array(nx * nz), vagnara = new Float32Array(nx * nz).fill(99)
  const inre = { x0: k.kx[1], x1: k.kx[2], z0: k.kz[1], z1: k.kz[2] }, fin = hog ? 0.25 : kval === 'mellan' ? 0.5 : 1, trad = hog ? 0.7 : 0.5
  for (let j = 0; j < nz; j++) {
    if (j % 24 === 0) await paus()
    for (let i = 0; i < nx; i++) {
      const n = j * nx + i, X = x0 + i + 0.5, Z = z0 + j + 0.5, ute = avstRekt(X, Z, inre) > 0
      // Utanför tomterna är kartan grövre: där räcker var fjärde punkt
      if (ute && (i & 1 || j & 1)) { const m = (j & ~1) * nx + (i & ~1); slag[n] = slag[m]; vagnara[n] = vagnara[m]; continue }
      const r = ute ? 1.8 : 0.9, v = k.prov(F.asfalt, X, Z), h = Math.max(k.prov(F.marksten, X, Z), k.prov(F.sten, X, Z), k.prov(F.tra, X, Z))
      slag[n] = ute ? (v > -1.27 ? 1 : 0) | (h > -1.27 ? 2 : 0) | (Math.max(v, h) < 1.26 ? 4 : 0) : (v > -r ? 1 : 0) | (h > -0.76 ? 2 : 0) | (v < r && h < 0.8 ? 4 : 0) // stenens kant är rak, asfaltens krokig
      if (v > 0.9 && avstRekt(X, Z, hal) < 0) slag[n] &= ~1 // under den färdiga körbanan
      if (v > -0.8) vagnara[n] = 0
      if (ute) continue
      const kant = v < 0 ? -v : v
      if (kant < trad + 0.2) vill[n] = k.gatkant(X, Z) ? (kant < trad ? fin : 2 * fin) : hog ? 1 : 2
      if (v < 0.6 && Math.abs(k.prov(F.skottat, X, Z)) < (hog ? trad : 0.2)) vill[n] = Math.min(vill[n], hog ? 0.5 : 1)
      if (avstRekt(X, Z, hal) < 1.5) vill[n] = Math.min(vill[n], 1) // hålets kant ligger på hela meter
    }
  }
  // Avstånd till närmaste väg, i två svep
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const n = j * nx + i; if (i) vagnara[n] = Math.min(vagnara[n], vagnara[n - 1] + 1); if (j) vagnara[n] = Math.min(vagnara[n], vagnara[n - nx] + 1) }
  for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const n = j * nx + i; if (i + 1 < nx) vagnara[n] = Math.min(vagnara[n], vagnara[n + 1] + 1); if (j + 1 < nz) vagnara[n] = Math.min(vagnara[n], vagnara[n + nx] + 1) }
  await paus()
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const n = j * nx + i, d = vagnara[n], ytter = avstRekt(x0 + i, z0 + j, inre) > 0, w = urRam(x0 + i + 0.5, z0 + j + 0.5)
    vill[n] = Math.min(vill[n], ytter ? (d < 1 ? (hog ? 8 : 16) : 32) : d < 9 ? (hog ? 2 : 4) : d < (hog ? 24 : 14) ? 4 : 8, vallruta(w[0], w[1], kval))
  }
  /** Minsta önskade ruta och alla ytslag inom en stor ruta. */
  const samla = (X: number, Z: number, s: number): [number, number] => {
    const a = Math.max(0, X - x0), b = Math.min(nx, X + s - x0), c = Math.max(0, Z - z0), d = Math.min(nz, Z + s - z0)
    let v = 32, b0 = a > X - x0 || b < X + s - x0 || c > Z - z0 || d < Z + s - z0 ? 4 : 0
    for (let j = c; j < d; j++) for (let i = a; i < b; i++) { const n = j * nx + i; if (vill[n] < v) v = vill[n]; b0 |= slag[n] }
    return [v, b0]
  }
  /** Största felet om rutan ritas som en rät yta. */
  const fel = (X: number, Z: number, s: number) => {
    const a = hojdRam(X, Z), b = hojdRam(X + s, Z), c = hojdRam(X, Z + s), d = hojdRam(X + s, Z + s); let f = 0
    for (const [u, v] of [[0.5, 0.5], [0.5, 0], [0, 0.5], [0.25, 0.25], [0.75, 0.75], [0.25, 0.75], [0.75, 0.25]]) f = Math.max(f, Math.abs(hojdRam(X + s * u, Z + s * v) - ((a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v)))
    return f
  }

  // --- Dela ---
  // Nyckel: nivå och plats i nivåns eget rutnät. Värdet är ytslagen, eller -1 om rutan är delad.
  const lov = new Map<number, number>(), key = (L: number, i: number, j: number) => (L * 4096 + i) * 4096 + j, sida = (L: number) => 32 / 2 ** L
  const delar = (L: number, i: number, j: number): boolean => {
    const s = sida(L), X = i * s - HALV, Z = j * s - HALV
    if (s <= FIN) return false
    if (s > (s >= 1 ? samla(X, Z, s)[0] : vill[(Math.floor(Z) - z0) * nx + Math.floor(X) - x0])) return true
    // Husen, häckarna och stolparna står på hojd(x, z): nätet får inte avvika så att de svävar eller sjunker
    return s > 1 && fel(X, Z, s) > (hog ? 0.02 : 0.06) * (avstRekt(X + s / 2, Z + s / 2, inre) > 0 ? 6 : ovardat(...urRam(X + s / 2, Z + s / 2)) > 0.3 ? (hog ? 4 : 5.5) : 1)
  }
  const inuti = (L: number, i: number, j: number) => { const s = sida(L), X = i * s - HALV, Z = j * s - HALV; return X >= hal.x0 && X + s <= hal.x1 && Z >= hal.z0 && Z + s <= hal.z1 }
  const i_ = (L: number, i: number, j: number, r: Hal, helt: boolean) => { const s = sida(L), X = i * s - HALV, Z = j * s - HALV; return helt ? X >= r.x0 && X + s <= r.x1 && Z >= r.z0 && Z + s <= r.z1 : X < r.x1 && X + s > r.x0 && Z < r.z1 && Z + s > r.z0 }
  const utom = (L: number, i: number, j: number) => { const s = sida(L), X = i * s - HALV, Z = j * s - HALV; return Math.hypot(klamp(MITT[0], X, X + s) - MITT[0], klamp(MITT[1], Z, Z + s) - MITT[1]) > RADIE - 15 }
  /** Rutan ritas inte: den ligger bortom skogen, eller i hålet och inte i någon lapp. */
  const bort = (L: number, i: number, j: number) => utom(L, i, j) || inuti(L, i, j) && !LAPPAR.some((r) => i_(L, i, j, r, false))
  const ko: [number, number, number][] = []
  const lagg = (L: number, i: number, j: number) => {
    if (bort(L, i, j)) return
    if (delar(L, i, j) || (inuti(L, i, j) && !LAPPAR.some((r) => i_(L, i, j, r, true)))) { lov.set(key(L, i, j), -1); for (let q = 0; q < 4; q++) lagg(L + 1, i * 2 + (q & 1), j * 2 + (q >> 1)); return }
    lov.set(key(L, i, j), 0); ko.push([L, i, j])
  }
  const rot = (2 * HALV) / 32
  for (let j = 0; j < rot; j++) { if (j % 4 === 0) await paus(); for (let i = 0; i < rot; i++) lagg(0, i, j) }
  // Grannar får skilja högst ett steg
  while (ko.length) {
    const [L, i, j] = ko.pop()!
    if (L < 2 || lov.get(key(L, i, j)) !== 0) continue
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const pi = (i + a) >> 1, pj = (j + b) >> 1
      if (pi < 0 || pj < 0 || lov.has(key(L - 1, pi, pj))) continue
      // Grannens grövre anhöriga: dela den tills skillnaden är ett steg
      let g = L - 2, gi = pi >> 1, gj = pj >> 1
      while (g >= 0 && !lov.has(key(g, gi, gj))) { g--; gi >>= 1; gj >>= 1 }
      if (g < 0 || lov.get(key(g, gi, gj)) !== 0) continue
      lov.set(key(g, gi, gj), -1)
      for (let q = 0; q < 4; q++) { const u = gi * 2 + (q & 1), v = gj * 2 + (q >> 1); if (bort(g + 1, u, v)) continue; lov.set(key(g + 1, u, v), 0); ko.push([g + 1, u, v]) }
      ko.push([L, i, j])
      break
    }
  }
  await paus()

  // --- Hörn och trianglar ---
  const DEL = hog ? [[1, 2], [1, 2], [2, 2]] : [[1, 1], [1, 1], [1, 1]] // delar i x och z för gata, sten och grönt, så att det som ligger bakom kameran inte ritas
  const hornId = new Map<number, number>(), PX: number[] = [], idx: number[][] = Array.from({ length: 12 }, () => []), N4 = (2 * HALV) / FIN + 1
  const horn = (X: number, Z: number) => {
    const n = Math.round((Z + HALV) / FIN) * N4 + Math.round((X + HALV) / FIN)
    let v = hornId.get(n)
    if (v === undefined) { v = PX.length / 2; hornId.set(n, v); PX.push(X, Z) }
    return v
  }
  let raknare = 0
  for (const [n, varde] of lov) {
    if (varde < 0) continue
    if (++raknare % 6000 === 0) await paus()
    const L = Math.floor(n / 16777216), i = Math.floor(n / 4096) % 4096, j = n % 4096, s = sida(L), X = i * s - HALV, Z = j * s - HALV
    let bits: number
    if (s >= 1) bits = samla(X, Z, s)[1]
    else {
      const mx = X + s / 2, mz = Z + s / 2, r = s * 0.75 + 0.12, v = k.prov(F.asfalt, mx, mz), h = Math.max(k.prov(F.marksten, mx, mz), k.prov(F.sten, mx, mz), k.prov(F.tra, mx, mz))
      bits = (v > -r ? 1 : 0) | (h > -r ? 2 : 0) | (Math.max(v, h) < r ? 4 : 0)
    }
    // Moturs sett uppifrån (z nedåt i kartan): nv, sv, so, no med mittpunkter där grannen är finare
    const fin = (a: number, b: number) => lov.get(key(L, i + a, j + b)) === -1, ring: number[] = [], mitt: number[] = []
    // Mot den färdiga ytan finns ett hörn varje halvmeter, som där: då går höjden ihop utan springa
    const mot = (X0: number, Z0: number, X1: number, Z1: number) => s === 1 && (((X0 === X1 && (X0 === hal.x0 || X0 === hal.x1)) && Math.min(Z0, Z1) >= hal.z0 && Math.max(Z0, Z1) <= hal.z1) || ((Z0 === Z1 && (Z0 === hal.z0 || Z0 === hal.z1)) && Math.min(X0, X1) >= hal.x0 && Math.max(X0, X1) <= hal.x1))
    const kant = (X0: number, Z0: number, X1: number, Z1: number, a: number, b: number) => { ring.push(horn(X0, Z0)); if (fin(a, b) || mot(X0, Z0, X1, Z1)) { mitt.push(ring.length); ring.push(horn((X0 + X1) / 2, (Z0 + Z1) / 2)) } }
    kant(X, Z, X, Z + s, -1, 0); kant(X, Z + s, X + s, Z + s, 0, 1); kant(X + s, Z + s, X + s, Z, 1, 0); kant(X + s, Z, X, Z, 0, -1)
    const start = mitt.length ? mitt[0] : (i + j) & 1
    for (let b = 0; b < 3; b++) if (bits & (1 << b)) { const ut = idx[b * 4 + klampRuta(X + s / 2, k, DEL[b][0]) + klampRuta(Z + s / 2, k, DEL[b][1], true) * 2]; for (let t = 1; t + 1 < ring.length; t++) ut.push(ring[start], ring[(start + t) % ring.length], ring[(start + t + 1) % ring.length]) }
  }
  await paus()

  const n = PX.length / 2, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), sno = new Float32Array(n * 4)
  for (let v = 0; v < n; v++) {
    if (v % 4000 === 3999) await paus()
    const X = PX[v * 2], Z = PX[v * 2 + 1], ut = avstRekt(X, Z, hal), e = 0.5
    // Gräset runt nr 66 ligger någon centimeter högre och är lite ojämnt: samma höjd vid skarven, utjämnat på fyra meter
    const y = (ut < -0.01 && !andraSidan(X, Z) ? niva(X, Z) - 0.012 : hojdRam(X, Z)) + (ut >= 0 && ut < 4 ? markhojd(klamp(X, hal.x0 + 0.01, hal.x1 - 0.01), klamp(Z, hal.z0 + 0.01, hal.z1 - 0.01)) * mjuk(4, 0, ut) * mjuk(0.1, -0.3, k.prov(F.asfalt, X, Z)) : 0)
    pos[v * 3] = X; pos[v * 3 + 1] = y; pos[v * 3 + 2] = Z
    // Normalen ur höjdfunktionen: sömlös över hålets kant och över rutor av olika storlek
    const ax = (hojdRam(X - e, Z) - hojdRam(X + e, Z)) / (2 * e), az = (hojdRam(X, Z - e) - hojdRam(X, Z + e)) / (2 * e), l = Math.sqrt(ax * ax + az * az + 1)
    nor[v * 3] = ax / l; nor[v * 3 + 1] = 1 / l; nor[v * 3 + 2] = az / l
    lutningar(k, X, Z, sno, v * 4)
    // På vallen växer gräset fritt: där går talet upp till 2
    const w = ovardat(...urRam(X, Z))
    sno[v * 4 + 3] = w ? vildmark(k, X, Z) * (1 - w) + 2 * w : vildmark(k, X, Z)
  }
  const P = new BufferAttribute(pos, 3), Nn = new BufferAttribute(nor, 3), Sn = new BufferAttribute(sno, 4)
  const gor = (b: number) => idx.slice(b * 4, b * 4 + 4).filter((i) => i.length).map((i) => {
    const g = new BufferGeometry()
    g.setAttribute('position', P); g.setAttribute('normal', Nn); g.setAttribute('sno', Sn)
    g.setIndex(n > 65535 ? new BufferAttribute(new Uint32Array(i), 1) : new BufferAttribute(new Uint16Array(i), 1))
    let [a, c, d, e, f, h] = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]
    for (const v of i) { const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; if (x < a) a = x; if (x > c) c = x; if (y < d) d = y; if (y > e) e = y; if (z < f) f = z; if (z > h) h = z }
    g.boundingSphere = new Sphere(new Vector3((a + c) / 2, (d + e) / 2, (f + h) / 2), Math.hypot(c - a, e - d, h - f) / 2 + 0.5)
    return g
  })
  return { gata: gor(0), sten: gor(1), gront: gor(2), horn: n }
}
const klampRuta = (v: number, k: Karta, n: number, z = false) => { const [, a, b] = z ? k.kz : k.kx; return Math.floor(klamp((v - a) / (b - a), 0, 0.999) * n) }

/** 0 på tomterna, 0,4 på gemensamt gräs som sköts mindre, 1 i skogsbryn och på ängsmarken längre från husen. Mjuk övergång. */
const cell = 8, vildnat = new Map<number, number>()
function vildmark(k: Karta, X: number, Z: number) {
  const punkt = (i: number, j: number) => {
    const n = (i + 500) * 1000 + j + 500
    let v = vildnat.get(n)
    if (v === undefined) {
      const x = i * cell, z = j * cell; let d = 99
      for (let a = 0; a < 16 && d > 98; a++) for (let r = 4; r <= 28; r += 4) if (r < d && k.prov(F.tak, x + Math.cos(a * 0.3927) * r, z + Math.sin(a * 0.3927) * r) > 0) d = r
      vildnat.set(n, (v = 0.4 * mjuk(8, 13, d) + 0.6 * mjuk(20, 32, d)))
    }
    return v
  }
  const u = X / cell, v = Z / cell, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j
  return (punkt(i, j) * (1 - s) + punkt(i + 1, j) * s) * (1 - t) + (punkt(i, j + 1) * (1 - s) + punkt(i + 1, j + 1) * s) * t
}
export { snotjocklek }
