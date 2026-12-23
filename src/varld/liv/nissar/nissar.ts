/** Nissflocken: ett eller två ritanrop för kropparna (fina nära, enkla långt bort) och ett för skuggor, ljuspölar, snöpuffar och fotspår. */
import { Group, type Camera } from 'three/webgpu'
import { uNatt, uSno, uTid } from '../../miljo'
import type { Kvalitet, Sammanhang } from '../../typer'
import type { Flock, Rorelse } from '../typer'
import { nissform, Nisse } from './nisse'
import { FLEST } from './skelett'
import { FLINGA, kroppsmaterial, MARK, RUND, Sken, Skock, VARM } from './yta'

/** Finhet nära och långt bort, avståndet däremellan, så många fina på en gång, bitar i luften och på marken, och hur långt bort en nisse syns. */
const NIVA: Record<Kvalitet, { nara: number; langt: number; byt: number; flest: number; bitar: number; syns: number }> = {
  hog: { nara: 1, langt: 0.5, byt: 13, flest: 5, bitar: 260, syns: 130 }, mellan: { nara: 0.78, langt: 0.45, byt: 9, flest: 3, bitar: 180, syns: 110 }, lag: { nara: 0.45, langt: 0, byt: 0, flest: 99, bitar: 70, syns: 80 }
}

export function skapaNissar(ctx: Sammanhang, antal: number): Flock & { fas(i: number, u: number): void } {
  const N = NIVA[ctx.kvalitet], hog = ctx.kvalitet === 'hog', grupp = new Group(), m = kroppsmaterial(ctx.kvalitet), nissar = Array.from({ length: Math.min(antal, FLEST) }, (_, i) => new Nisse(i))
  const nara = new Skock(nissform(N.nara).klar(), m, 'nissar', hog), langt = N.langt ? new Skock(nissform(N.langt).klar(), m, 'nissar-langt', hog) : null, sken = new Sken(nissar.length * 3, N.bitar, 'nissljus', hog)
  grupp.name = 'nissar'
  grupp.add(nara.mesh, sken.mesh)
  if (langt) grupp.add(langt.mesh)
  // Kameran från förra bilden räcker för att välja form och hoppa över det som är långt bort
  let kamera: Camera | null = null, grans = N.byt
  sken.mesh.onBeforeRender = (_r, _s, k) => { kamera = k as Camera }
  return {
    grupp,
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
        sken.satt(i * 3, n.x, n.y + 0.012, n.z, 0.004, 0.006, 0.014, (0.5 - 0.12 * natt) * far, 0.17 * s, 0.2 * s, MARK, n.yaw)
        // Ljuspölen på snön, och en liten glöd runt lågan
        sken.satt(i * 3 + 1, L[0], n.y + 0.02, L[2], VARM[0] * 0.3 * g * far, VARM[1] * 0.27 * g * far, VARM[2] * 0.12 * g * far, 0, g ? 1.05 : 0, g ? 1.05 : 0, MARK)
        // Glöden ligger en bit framför lyktan, annars skär rutan genom rocken
        const gl = e ? 0.15 / Math.max(0.6, d) : 0, gx = e ? (e[12] - L[0]) * gl : 0, gy = e ? (e[13] - L[1]) * gl : 0, gz = e ? (e[14] - L[2]) * gl : 0
        sken.satt(i * 3 + 2, L[0] + gx, L[1] + gy, L[2] + gz, VARM[0] * 0.42 * g * far, VARM[1] * 0.38 * g * far, VARM[2] * 0.3 * g * far, 0, g ? 0.25 : 0, 0.25, RUND)
        if (sno > 0.5 && d < 45) for (let k = 0; k < 2; k++) if (n.ned[k]) spar(n, k, d)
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
