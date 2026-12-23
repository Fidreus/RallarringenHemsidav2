// Markstenens mönster som en kaklande textur: samma tre längder, fogar, rundning och fas som i mark/sten.ts, där varje sten är geometri. På håll jämnar mipmapparna ut det utan flimmer.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RepeatWrapping, UnsignedByteType } from 'three/webgpu'
import { brusCpu } from '../../mark/brus'
import { slump } from '../../slump'
import type { Kvalitet } from '../../typer'

const RAD = 0.14, LANGD = [0.14, 0.175, 0.21]
/** r = sten eller fog, g = stenens ton (0..1,3), ba = lutning (±1,2). Plattan är `sida` meter. */
export async function stenmonster(kval: Kvalitet, paus: () => Promise<void> | void): Promise<{ tex: DataTexture; sida: number }> {
  const N = kval === 'hog' ? 2048 : 1024, rader = kval === 'hog' ? 30 : 20, sida = rader * RAD, px = sida / N, r = slump(1402), d = new Uint8Array(N * N * 4)
  let forra: number[] = []
  for (let j = 0; j < rader; j++) {
    await paus()
    // En rad som går jämnt upp i plattan, aldrig fog mot fog med raden innan
    let langder: number[] = [], start = 0, bast = 1e9
    for (let f = 0; f < 60; f++) {
      const l: number[] = [], s0 = r() * sida; let sum = 0, fel = 0
      while (sida - sum > 0.4) { const q = r(), v = LANGD[q < 0.3 ? 0 : q < 0.62 ? 1 : 2]; l.push(v); sum += v }
      const kvar = sida - sum // 0,19..0,4: en eller två stenar till
      if (kvar < 0.24) l.push(kvar)
      else l.push(kvar / 2, kvar / 2)
      let x = s0
      for (const v of l) { x = (x + v) % sida; if (forra.some((g) => { const a = Math.abs(g - x); return Math.min(a, sida - a) < 0.028 })) fel++ }
      if (fel < bast) { bast = fel; langder = l; start = s0 }
      if (!fel) break
    }
    let x = start; forra = []
    const z0 = j * RAD
    for (const l of langder) {
      const mork = r() < 0.16, ton = mork ? 0.26 + r() * 0.22 : 0.62 + r() * 0.34, tx = (r() - 0.5) * 0.045, tz = (r() - 0.5) * 0.045, hx = l / 2, hz = RAD / 2, cx = x + hx, cz = z0 + hz
      const i0 = Math.floor(x / px), i1 = Math.ceil((x + l) / px), j0 = Math.floor(z0 / px), j1 = Math.ceil((z0 + RAD) / px)
      for (let b = j0; b < j1; b++) for (let a = i0; a < i1; a++) {
        const lx = (a + 0.5) * px - cx, lz = (b + 0.5) * px - cz
        if (Math.abs(lx) > hx || Math.abs(lz) > hz) continue
        // Avstånd till stenens rundade kant, lite ojämn
        const X = (a + 0.5) * px, Z = (b + 0.5) * px, w = (brusCpu(3, X, Z, sida / 4) - 0.5) * 0.007, R = 0.02, qx = Math.abs(lx + w) - hx + R + 0.0045, qz = Math.abs(lz - w) - hz + R + 0.0045
        const ux = Math.max(qx, 0), uz = Math.max(qz, 0), u = Math.sqrt(ux * ux + uz * uz), dl = u + Math.min(Math.max(qx, qz), 0) - R
        const fog = Math.min(1, Math.max(0, dl / px / 1.2 + 0.5)), fas = Math.min(1, Math.max(0, (dl + 0.0105) / 0.0115)) * (1 - fog)
        const horn = qx > 0 && qz > 0, nx = (horn ? ux / (u || 1) : qx > qz ? 1 : 0) * Math.sign(lx), nz = (horn ? uz / (u || 1) : qx > qz ? 0 : 1) * Math.sign(lz)
        const sx = nx * fas * 1.05 + (lx / hx) * 0.025 + tx, sz = nz * fas * 1.05 + (lz / hz) * 0.025 + tz, n = ((b % N) * N + (((a % N) + N) % N)) * 4
        d[n] = 255 * (1 - fog)
        d[n + 1] = (ton / 1.3) * 255
        d[n + 2] = 127.5 + (sx * (1 - fog) * 127.5) / 1.2
        d[n + 3] = 127.5 + (sz * (1 - fog) * 127.5) / 1.2
      }
      x += l
      forra.push(x % sida)
    }
  }
  const tex = new DataTexture(d, N, N, RGBAFormat, UnsignedByteType)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 8
  tex.needsUpdate = true
  return { tex, sida }
}
