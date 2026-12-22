// Billigt brus: samma kaklande tabell används på processorn och som textur i materialen.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { slump } from '../slump'
import { textur } from '../texturer'

/** TSL utan strikta nodtyper: uttrycken blir läsbara och kontrolleras ändå när shadern byggs. */
export const T = TSL as any // eslint-disable-line
export type Nod = any // eslint-disable-line

const N = 256
/** Kaklande värdebrus, grund = antal vågor över hela plattan. */
function bygg(fro: number, grund: number, oktaver: number, tapp = 0.5) {
  const ut = new Float32Array(N * N)
  let amp = 1, summa = 0
  for (let o = 0, f = grund; o < oktaver; o++, f *= 2, amp *= tapp) {
    const r = slump(fro + o * 101), g = new Float32Array(f * f).map(() => r())
    for (let y = 0; y < N; y++) {
      const v = (y / N) * f, j = Math.floor(v), t = v - j, tt = t * t * (3 - 2 * t), a = (j % f) * f, b = ((j + 1) % f) * f
      for (let x = 0; x < N; x++) {
        const u = (x / N) * f, i = Math.floor(u), s = u - i, ss = s * s * (3 - 2 * s), i1 = (i + 1) % f
        const p = g[a + i] * (1 - ss) + g[a + i1] * ss, q = g[b + i] * (1 - ss) + g[b + i1] * ss
        ut[y * N + x] += (p * (1 - tt) + q * tt) * amp
      }
    }
    summa += amp
  }
  let lo = 1e9, hi = -1e9
  for (const v of ut) { const w = v / summa; if (w < lo) lo = w; if (w > hi) hi = w }
  return ut.map((v) => (v / summa - lo) / (hi - lo))
}
const falt = [bygg(11, 4, 5), bygg(23, 4, 5, 0.6), bygg(37, 16, 4, 0.6), bygg(53, 64, 2, 0.7)]

/** Brus 0..1 på processorn. kanal 0-1: stora former, 2: mellan, 3: fint. `skala` = plattans storlek i meter. */
export function brusCpu(kanal: 0 | 1 | 2 | 3, x: number, z: number, skala: number) {
  const f = falt[kanal], u = (x / skala) * N, v = (z / skala) * N, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j
  const i0 = i & 255, i1 = (i + 1) & 255, j0 = (j & 255) << 8, j1 = ((j + 1) & 255) << 8
  return (f[j0 + i0] * (1 - s) + f[j0 + i1] * s) * (1 - t) + (f[j1 + i0] * (1 - s) + f[j1 + i1] * s) * t
}

let tex: DataTexture | undefined
export function brusTextur() {
  if (tex) return tex
  const d = new Uint8Array(N * N * 4)
  for (let i = 0; i < N * N; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = Math.round(falt[k][i] * 255)
  tex = new DataTexture(d, N, N, RGBAFormat, UnsignedByteType)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}
/** Brus i materialet: rgba 0..1 vid punkten p (meter), plattan är `skala` meter. */
export const brus = (p: Nod, skala: number): Nod => T.texture(brusTextur(), p.div(skala))

/** Egen texturuppsättning: färg (medel 0,5) och normal.xy + höjd. */
export const markTextur = (namn: string) => ({ f: textur(`mark/${namn}_f.jpg`, { farg: true }), n: textur(`mark/${namn}_n.jpg`) })
/** Lutning ur en normaltextur (uv = x,z i meter): läggs ihop med andra lutningar och görs till normal med `upp`. */
export const lut = (n: Nod, styrka: Nod | number = 1): Nod => n.xy.mul(2).sub(1).mul(styrka)
export const upp = (l: Nod): Nod => T.transformNormalToView(T.normalize(T.vec3(l.x, 1, l.y)))
