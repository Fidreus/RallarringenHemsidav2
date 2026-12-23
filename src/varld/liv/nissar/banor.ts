/** Tomtens rundor över gatan: punkter i världen, uträknade till en rak tabell med en rad per meter. Ren räkning utan three. */
import { hojd } from '../../gata/hojd'
import { kurvtal, steg } from './form'

/** x, höjd över marken, z och fart (m/s, gånger 1,38). De låga punkterna ligger över husen den spanar på. */
type Punkt = readonly [x: number, h: number, z: number, fart: number]
export const BANOR: readonly { namn: string; p: readonly Punkt[] }[] = [
  { namn: 'Från norr, längs hela gatan', p: [[168, 66, -222, 19], [92, 38, -140, 16], [44, 28, -80, 12], [12, 16.5, -34, 7], [-16, 14, 12, 6], [-44, 23, 50, 11], [-68, 36, 96, 15], [-96, 64, 156, 18], [-128, 104, 226, 21]] },
  { namn: 'Över skogen i väster, ner till 64 och 68', p: [[-236, 58, -30, 19], [-146, 40, -30, 15], [-90, 23, -16, 9], [-61, 14, 6, 6], [-56, 14.5, 38, 6.5], [-30, 22, 66, 10], [10, 38, 90, 15], [76, 68, 116, 18], [146, 106, 124, 21]] },
  { namn: 'Från söder, över 2, 8 och 12', p: [[-58, 62, 262, 19], [-66, 40, 176, 15], [-73, 19, 122, 8.5], [-48, 16, 84, 6], [-24, 15.5, 48, 7], [8, 25, 12, 11], [50, 40, -30, 15], [114, 68, -66, 18], [184, 106, -92, 21]] },
  { namn: 'Från nordväst, längs norra raden', p: [[-206, 62, -196, 19], [-120, 40, -126, 15], [-73, 18, -94, 8.5], [-38, 14, -90, 6], [-3, 15, -88, 7], [36, 23, -92, 10], [82, 37, -106, 14], [144, 68, -132, 18], [218, 106, -160, 21]] },
  { namn: 'Från öster, över 22, 3 och 7', p: [[196, 62, -48, 19], [108, 38, -66, 15], [60, 18.5, -60, 9], [25, 14, -40, 6], [-4, 14.5, -52, 6.5], [-34, 17, -46, 8], [-74, 30, -32, 12], [-136, 60, -14, 17], [-222, 104, 14, 21]] },
  { namn: 'Stora svängen från norr', p: [[16, 62, -240, 19], [28, 42, -164, 15], [48, 21, -112, 9], [73, 15, -92, 6.5], [60, 15.5, -58, 7], [22, 23, -26, 10], [-22, 27, -4, 11], [-64, 24, -8, 10], [-92, 40, 34, 14], [-140, 68, 66, 18], [-204, 100, 78, 21]] },
  { namn: 'Från sydväst, upp längs västra raden', p: [[-228, 62, 158, 19], [-146, 40, 134, 15], [-90, 19, 114, 8.5], [-52, 15, 116, 7], [-32, 14, 74, 6], [-52, 17, 44, 8], [-61, 18, 8, 9], [-44, 30, -30, 13], [-8, 58, -96, 17], [34, 102, -180, 21]] },
  { namn: 'Från sydost, över 14 och 60', p: [[136, 66, 120, 19], [62, 40, 68, 15], [14, 18.5, 34, 8.5], [-13, 14, 22, 6], [-36, 16.5, -8, 7.5], [-64, 14.5, -34, 6.5], [-88, 32, -72, 12], [-134, 62, -122, 17], [-204, 106, -184, 21]] }
]

export class Bana {
  readonly langd: number
  /** Rader om x, y, z, fart, en per meter. */
  readonly d: Float32Array
  /** Där den går som lägst, i meter längs banan. */
  readonly lagst: number
  constructor(readonly nr: number) {
    const P = BANOR[nr].p, N = 700, rad: number[][] = [], lika = [0, 1, 2, 3].map((k) => P.map((p) => p[k])), G = P.map((p) => hojd(p[0], p[2]))
    for (let i = 0; i <= N; i++) { const t = i / N; rad.push([kurvtal(lika[0], t), kurvtal(lika[1], t) + kurvtal(G, t), kurvtal(lika[2], t), kurvtal(lika[3], t) * 1.38]) }
    const S = [0]
    for (let i = 1; i <= N; i++) S.push(S[i - 1] + Math.hypot(rad[i][0] - rad[i - 1][0], rad[i][1] - rad[i - 1][1], rad[i][2] - rad[i - 1][2]))
    this.langd = Math.floor(S[N])
    this.d = new Float32Array((this.langd + 1) * 4)
    let i = 0, lagst = 1e9, var0 = 0
    for (let s = 0; s <= this.langd; s++) {
      while (i < N - 1 && S[i + 1] < s) i++
      const t = (s - S[i]) / (S[i + 1] - S[i] || 1)
      for (let k = 0; k < 4; k++) this.d[s * 4 + k] = rad[i][k] + (rad[i + 1][k] - rad[i][k]) * t
      if (this.d[s * 4 + 1] < lagst) { lagst = this.d[s * 4 + 1]; var0 = s }
    }
    this.lagst = var0
  }
  /** Platsen s meter in, även före starten och efter slutet. */
  plats(s: number, ut: Float64Array, o = 0) {
    const q = Math.min(this.langd - 1.001, Math.max(0, s)), i = Math.floor(q), t = s - i, d = this.d, a = i * 4
    for (let k = 0; k < 3; k++) ut[o + k] = d[a + k] + (d[a + 4 + k] - d[a + k]) * t
  }
  /** Mjukt mellan raderna. Ett hopp i farten varje meter får släden att nicka till. */
  fart(s: number) { const q = Math.min(this.langd - 1.001, Math.max(0, s)), i = Math.floor(q), a = i * 4 + 3; return this.d[a] + (this.d[a + 4] - this.d[a]) * (q - i) }
  /** Riktningen och svängen: [yaw, stigning (radianer uppåt), krökning i 1/m åt vänster]. */
  led(s: number, ut: Float64Array) {
    const p = this.#p
    this.plats(s - 5, p, 0); this.plats(s, p, 3); this.plats(s + 5, p, 6)
    const ax = p[3] - p[0], az = p[5] - p[2], bx = p[6] - p[3], bz = p[8] - p[5], ya = Math.atan2(ax, az), yb = Math.atan2(bx, bz), v = Math.atan2(Math.sin(yb - ya), Math.cos(yb - ya))
    ut[0] = ya + v / 2; ut[1] = Math.atan2(p[7] - p[1], Math.hypot(p[6] - p[0], p[8] - p[2])); ut[2] = v / 5
  }
  readonly #p = new Float64Array(9)
  /** 0 i början och slutet, 1 däremellan: den dyker upp ur diset och försvinner i det. */
  synlig(s: number) { return steg(0, 45, s) * steg(this.langd, this.langd - 60, s) }
}
