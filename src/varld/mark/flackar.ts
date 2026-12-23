// Gräsmattans fläckar vid nr 66, avlästa ur drönarfotot. Samma karta färgar marken och stråna. Husramen, meter.
import { ClampToEdgeWrapping, DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three/webgpu'
import { HACK, TRADGARDSLAMPA } from '../tomt'
import { brusCpu } from './brus'
import { klamp, mjuk } from './former'

export const FLACK = { x0: 5.4, x1: 13.8, z0: -11.2, z1: 7 }
const S = 0.1, W = Math.round((FLACK.x1 - FLACK.x0) / S), H = Math.round((FLACK.z1 - FLACK.z0) / S)
/** Ovaler: mitt, halvaxlar, styrka. */
type Oval = [number, number, number, number, number]
const TORRT: Oval[] = [[11.15, 3.25, 1.15, 0.72, 1], [11.35, 1.9, 0.5, 1.15, 0.85], [TRADGARDSLAMPA.x, TRADGARDSLAMPA.z, 0.4, 0.36, 1], [12.3, 4.6, 0.5, 0.9, 0.55], [12.2, -2.6, 0.6, 1.5, 0.5], [11.5, -7, 0.6, 1.2, 0.45]]
const FRODIGT: Oval[] = [[7.5, 4.75, 1.7, 1.9, 1], [11.9, -0.6, 0.7, 0.8, 0.6]]

let data: Uint8Array | undefined, tex: DataTexture | undefined
function karta() {
  if (data) return data
  data = new Uint8Array(W * H * 4)
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
    const x = FLACK.x0 + (i + 0.5) * S, z = FLACK.z0 + (j + 0.5) * S, b = brusCpu(2, x, z, 6.1) - 0.5, g = brusCpu(1, x, z, 5.3) - 0.5, f = brusCpu(3, x, z, 7.3) - 0.5
    const flack = (l: Oval[]) => l.reduce((s, [cx, cz, a, c, k]) => Math.max(s, k * mjuk(1.12, 0.45, Math.hypot((x - cx) / a, (z - cz) / c) + b * 0.75 + g * 0.8 + f * 0.25)), 0)
    const jord = Math.max(mjuk(HACK.x0 - 0.62, HACK.x0 - 0.1, x + b * 0.4 + g * 0.3), z > 2.6 ? mjuk(6.24, 5.96, x + b * 0.25 + f * 0.1) * 0.85 : 0, mjuk(6.12, 6.42, z + b * 0.3) * 0.7)
    data.set([flack(TORRT), flack(FRODIGT), jord, 1].map((v) => Math.round(klamp(v) * 255)), (j * W + i) * 4)
  }
  return data
}
/** [torrt, frodigt, bar jord], vart och ett 0..1. */
export function flackar(x: number, z: number): [number, number, number] {
  const i = Math.floor((x - FLACK.x0) / S), j = Math.floor((z - FLACK.z0) / S)
  if (i < 0 || j < 0 || i >= W || j >= H) return [0, 0, 0]
  const d = karta(), k = (j * W + i) * 4
  return [d[k] / 255, d[k + 1] / 255, d[k + 2] / 255]
}
export function flacktextur() {
  if (tex) return tex
  tex = new DataTexture(karta(), W, H, RGBAFormat, UnsignedByteType)
  tex.wrapS = tex.wrapT = ClampToEdgeWrapping
  tex.minFilter = tex.magFilter = LinearFilter
  tex.needsUpdate = true
  return tex
}
