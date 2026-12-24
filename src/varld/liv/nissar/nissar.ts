/** Nissflocken: ett eller två ritanrop för kropparna (fina nära, enkla långt bort) och ett för skuggor, ljuspölar, snöpuffar och fotspår. */
import { Group, type Camera } from 'three/webgpu'
import { uNatt, uSno, uTid } from '../../miljo'
import type { Kvalitet, Sammanhang } from '../../typer'
import { hojd } from '../../gata/hojd'
import { snodjup } from '../../../spel/gokart/bild/snodjup'
import type { Flock, Rorelse } from '../typer'
import { nissform, Nisse } from './nisse'
import { FLEST } from './skelett'
import { FLINGA, kroppsmaterial, MARK, RUND, Sken, Skock, VARM } from './yta'

/** Finhet nära och långt bort, avståndet däremellan, så många fina på en gång, bitar i luften och på marken, och hur långt bort en nisse syns. */
const NIVA: Record<Kvalitet, { nara: number; langt: number; byt: number; flest: number; bitar: number; syns: number }> = {
  hog: { nara: 1, langt: 0.5, byt: 13, flest: 5, bitar: 260, syns: 130 }, mellan: { nara: 0.78, langt: 0.45, byt: 9, flest: 3, bitar: 180, syns: 110 }, lag: { nara: 0.4, langt: 0, byt: 0, flest: 99, bitar: 70, syns: 80 }
}

const h = (x: number, z: number) => hojd(x, z) + snodjup(x, z)

export function skapaNissar(ctx: Sammanhang, antal: number): Flock & { fas(i: number, u: number): void; readonly nissar: readonly Nisse[]; readonly material: ReturnType<typeof kroppsmaterial> } {
  const N = NIVA[ctx.kvalitet], hog = ctx.kvalitet === 'hog', grupp = new Group(), m = kroppsmaterial(ctx.kvalitet), nissar = Array.from({ length: Math.min(antal, FLEST) }, (_, i) => new Nisse(i))
  const nara = new Skock(nissform(N.nara).klar(), m, 'nissar', hog), langt = N.langt ? new Skock(nissform(N.langt).klar(), m, 'nissar-langt', hog) : null, sken = new Sken(nissar.length * 3, N.bitar, 'nissljus', hog)
  grupp.name = 'nissar'
  grupp.add(nara.mesh, sken.mesh)
  if (langt) grupp.add(langt.mesh)
  // Kameran från förra bilden räcker för att välja form och hoppa över det som är långt bort
  let kamera: Camera | null = null, grans = N.byt
  const lut = [0, 0, 0]
  sken.mesh.onBeforeRender = (_r, _s, k) => { kamera = k as Camera }
  return {
    grupp, nissar, material: m,
    satt(i, x, y, z, yaw, r: Readonly<Rorelse>, syns) { nissar[i]?.satt(x, y, z, yaw, r, syns) },
    uppdatera(dt, tid) {
      const e = kamera?.matrixWorld.elements, P = kamera?.projectionMatrix.elements, vid = P ? Math.hypot(1 / P[0], 1 / P[5]) : 9, natt = uNatt.value, sno = uSno.value
      let a = 0, b = 0
      nara.borja(); langt?.borja()
      for (let i = 0; i < nissar.length; i++) {
        const n = nissar[i], d = e ? Math.hypot(e[12] - n.x, e[13] - n.y - 0.4, e[14] - n.z) : 5, s = n.s
        // Utanför bilden ritas den inte, men den rör sig vidare
        const fram = e ? (n.x - e[12]) * -e[8] + (n.y - e[13]) * -e[9] + (n.z - e[14]) * -e[10] : 1, utom = !!e && Math.sqrt(Math.max(0, d * d - fram * fram)) > Math.max(0, fram) * vid + 1.6
        if (!n.syns || d > N.syns) { for (let k = 0; k < 3; k++) sken.satt(i * 3 + k, 0, -999, 0, 0, 0, 0, 0, 0, 0, RUND); continue }
        n.rakna(dt, tid)
        if (!utom) { if (langt && d > grans) n.skriv(langt.ben, b++); else n.skriv(nara.ben, a++) }
        const L = n.lampa, g = L[3] * natt, far = Math.min(1, Math.max(0, (N.syns - d) / 20))
        // Skuggfläcken blir ljusare och större när den lämnar marken
        const upp = Math.min(1.2, n.luft), ut = 1 + upp * 0.8
        sken.satt(i * 3, n.mx, n.y + 0.012, n.mz, 0.004, 0.006, 0.014, ((0.5 - 0.12 * natt) * far) / (1 + upp * 2.6), 0.17 * s * ut, 0.2 * s * ut, MARK, n.yaw)
        // Ljuspölen på snön, och en liten glöd runt lågan
        if (g && d < 45) { const q = 0.7; lut[0] = (h(L[0] + q, L[2]) - h(L[0] - q, L[2])) / (2 * q); lut[1] = (h(L[0], L[2] + q) - h(L[0], L[2] - q)) / (2 * q); lut[2] = Math.max(-0.12, Math.min(0.12, (h(L[0], L[2]) + n.y) / 2 - n.y)) } else lut.fill(0)
        sken.satt(i * 3 + 1, L[0], n.y + lut[2] + 0.03, L[2], VARM[0] * 0.3 * g * far, VARM[1] * 0.27 * g * far, VARM[2] * 0.12 * g * far, 0, g ? 1.05 : 0, g ? 1.05 : 0, MARK)
        sken.luta(i * 3 + 1, Math.max(-0.35, Math.min(0.35, lut[0])), Math.max(-0.35, Math.min(0.35, lut[1])))
        // Skuggan runt fötterna faller lite bort från lyktan, och är bredare när den hukar sig med rocken mot marken
        const fx = n.mx - L[0], fz = n.mz - L[2], fut = 1 + 0.02 / Math.max(0.05, Math.hypot(fx, fz))
        sken.star(i * 3 + 1, fx * fut, fz * fut, (0.88 + n.huk) * Math.max(0, 1 - n.luft * 6))
        // Glöden ligger en bit framför lyktan, annars skär rutan genom rocken
        const gl = e ? 0.15 / Math.max(0.6, d) : 0, gx = e ? (e[12] - L[0]) * gl : 0, gy = e ? (e[13] - L[1]) * gl : 0, gz = e ? (e[14] - L[2]) * gl : 0
        sken.satt(i * 3 + 2, L[0] + gx, L[1] + gy, L[2] + gz, VARM[0] * 0.42 * g * far, VARM[1] * 0.38 * g * far, VARM[2] * 0.3 * g * far, 0, g ? (n.nere ? 0.15 : 0.25) : 0, 0.25, RUND)
        if (sno > 0.5 && d < 45) for (let k = 0; k < 2; k++) if (n.ned[k]) spar(n, k, d)
        if (sno > 0.5 && d < 25) { if (n.tag) rasar(n); if (n.duns) duns(n); if (n.skakar > 0.2 && n.sno > 0.04) skakar(n) }
      }
      // Står många nära kameran får de bortre av dem den enkla formen
      grans = a > N.flest ? Math.max(3, grans * 0.96) : a < N.flest ? Math.min(N.byt, grans * 1.01) : grans
      nara.antal = a
      if (langt) langt.antal = b
      sken.skicka()
    },
    /** Ställer en nisse i en viss fas av steget, för studion. */
    fas(i, u) { nissar[i]?.fas(u) },
    kasta() { nara.kasta(); langt?.kasta(); sken.kasta(); m.dispose() }
  }
  /** Snö som rasar från blecket när den tar tag, och två märken efter vantarna. */
  function rasar(n: Nisse) {
    const K = n.kant, sx = Math.sin(n.yaw), sz = Math.cos(n.yaw), ljus = 0.55 - 0.33 * uNatt.value
    for (let j = 0; j < 2; j++) {
      const x = K[j * 3], y = K[j * 3 + 1], z = K[j * 3 + 2]
      sken.ny(x + sx * 0.022, y - 0.006, z + sz * 0.022, 0, 0, 0, 22, 0.012, 0.016, 0.026, 0.3, 0.03, 0.026, MARK, n.yaw)
      for (let q = 0; q < (hog ? 6 : 4); q++) {
        const a = Math.sin((uTid.value + q * 2.7 + j) * 127.1), b = Math.cos((uTid.value + q * 1.3 + j) * 311.7), c = a * 0.05
        sken.ny(x + sz * c - sx * 0.02, y - 0.02, z - sx * c - sz * 0.02, sz * a * 0.22 - sx * (0.16 + b * 0.1), 0.12 + b * 0.16, -sx * a * 0.22 - sz * (0.16 + b * 0.1), 0.55 + b * 0.12, ljus * 0.7, ljus * 0.8, ljus, 0.55, 0.01, 0.034 + a * 0.012, FLINGA, a)
      }
    }
  }
  /** Ett litet moln runt fötterna när den landar, och två djupa spår. */
  function duns(n: Nisse) {
    const ljus = 0.55 - 0.33 * uNatt.value, sx = Math.sin(n.yaw), sz = Math.cos(n.yaw), s = n.s
    if (n.duns === 1) for (let k = -1; k < 2; k += 2) sken.ny(n.mx + sz * 0.056 * k * s + sx * 0.04, n.y + 0.008, n.mz - sx * 0.056 * k * s + sz * 0.04, 0, 0, 0, 24, 0.012, 0.016, 0.026, 0.38, 0.04 * s, 0.08 * s, MARK, n.yaw)
    const bitar = Math.ceil((hog ? 12 : 8) * n.duns)
    for (let q = 0; q < bitar; q++) {
      const a = (q / bitar) * Math.PI * 2 + uTid.value, v = 0.5 + 0.22 * Math.sin(q * 5.1 + uTid.value * 9), x = Math.cos(a), z = Math.sin(a)
      sken.ny(n.mx + x * 0.07, n.y + 0.02, n.mz + z * 0.07, x * v, 0.5 + 0.25 * Math.sin(q * 7.7), z * v, 0.45 + 0.08 * Math.sin(q * 3.3), ljus * 0.7, ljus * 0.8, ljus, 0.42, 0.01, 0.04 + 0.014 * Math.sin(q * 2.9), FLINGA, a)
    }
  }
  /** Snön som yr åt alla håll när den skakar sig. */
  function skakar(n: Nisse) {
    const ljus = 0.55 - 0.33 * uNatt.value, s = n.s
    for (let q = 0; q < (hog ? 3 : 2); q++) {
      if (Math.abs(Math.sin(uTid.value * 91.3 + q * 7.7)) > n.sno * 1.6 + 0.1) continue
      const a = Math.sin((uTid.value + q * 2.3) * 127.1) * Math.PI, b = Math.cos((uTid.value + q * 1.1) * 311.7) * 0.5 + 0.5, v = 0.7 + b * 0.7, y = (0.3 + b * 0.4) * s
      sken.ny(n.mx + Math.sin(a) * 0.09, n.y + y, n.mz + Math.cos(a) * 0.09, Math.sin(a) * v, 0.35 + b * 0.5, Math.cos(a) * v, 0.55 + b * 0.25, ljus * 0.7, ljus * 0.8, ljus, 0.6, 0.012, 0.03 + b * 0.022, FLINGA, a)
    }
  }
  /** Fotspår och lite snö som sparkas upp. */
  function spar(n: Nisse, k: number, d: number) {
    const x = n.fotplats[k * 3], y = n.fotplats[k * 3 + 1], z = n.fotplats[k * 3 + 2], sx = Math.sin(n.yaw), sz = Math.cos(n.yaw), s = n.s
    sken.ny(x, y + 0.008, z, 0, 0, 0, 24, 0.012, 0.016, 0.026, 0.3, 0.034 * s, 0.075 * s, MARK, n.yaw)
    if (d > 25 || n.fart < 1) return
    const v = n.fart * 0.45, ljus = 0.55 - 0.33 * uNatt.value
    for (let q = 0; q < (hog ? 3 : 2); q++) {
      const r = Math.sin((uTid.value + q * 3.1) * 127.1 + k) * 0.5, u = Math.cos((uTid.value + q * 1.7) * 311.7) * 0.5
      sken.ny(x - sx * 0.03, y + 0.02, z - sz * 0.03, sx * v + r * 0.5, 0.55 + u * 0.4, sz * v + u * 0.5, 0.5 + r * 0.15, ljus * 0.7, ljus * 0.8, ljus, 0.55, 0.012, 0.06 + u * 0.02, FLINGA, r)
    }
  }
}
