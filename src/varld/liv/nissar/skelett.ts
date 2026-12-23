/** Skelett på processorn: leder som 3x4-matriser i världen (rad för rad), ben som böjs mot en punkt, och fjädrar för det som svänger efter. Inget skapas medan bilden går. */
import type { P3 } from './form'

/** Så många rader (vec4) har varje figur i materialets buffert: 23 leder om tre rader, sex palettfärger, lampan och ett par reglage. */
export const LEDER = 23, PALETT = LEDER * 3, LAMPA = PALETT + 6, REGLAGE = LAMPA + 1, RADER = REGLAGE + 1
/** Bufferten är 16 kB, det minsta en grafikkrets får ha som tak. */
export const BUFFERT = 1024, FLEST = Math.floor(BUFFERT / RADER)

const tmp = new Float64Array(12)
/** Som Math.hypot, men utan skräp: den här räknas hundratals gånger per bild. */
const langd = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z)

export class Skelett {
  /** Ledernas lägen i världen, tolv tal per led. */
  readonly m: Float64Array
  constructor(readonly led: readonly P3[]) { this.m = new Float64Array(led.length * 12) }

  /** Roten: plats, vridning (yaw, pitch, roll) och skala. */
  rot(i: number, x: number, y: number, z: number, ry: number, rx: number, rz: number, s: number) {
    const m = this.m, o = i * 12
    vrid(m, o, rx, ry, rz, s, s, s)
    m[o + 3] = x; m[o + 7] = y; m[o + 11] = z
  }
  /** Led i hängd på led `f`, på sin plats i vilohållningen, flyttad (dx, dy, dz) och vriden i förälderns ram: yaw, sedan pitch, sedan roll. */
  hang(i: number, f: number, rx: number, ry: number, rz: number, sx = 1, sy = sx, sz = sx, dx = 0, dy = 0, dz = 0) {
    const a = this.led[i], b = this.led[f], m = this.m, o = i * 12, q = f * 12, x = a[0] - b[0] + dx, y = a[1] - b[1] + dy, z = a[2] - b[2] + dz
    vrid(tmp, 0, rx, ry, rz, sx, sy, sz)
    for (let r = 0; r < 12; r += 4) {
      const p0 = m[q + r], p1 = m[q + r + 1], p2 = m[q + r + 2]
      m[o + r] = p0 * tmp[0] + p1 * tmp[4] + p2 * tmp[8]; m[o + r + 1] = p0 * tmp[1] + p1 * tmp[5] + p2 * tmp[9]; m[o + r + 2] = p0 * tmp[2] + p1 * tmp[6] + p2 * tmp[10]
      m[o + r + 3] = p0 * x + p1 * y + p2 * z + m[q + r + 3]
    }
  }
  /** Punkten (x, y, z) i led i:s ram, räknat från leden. Ger platsen i världen i `ut`. */
  punkt(i: number, x: number, y: number, z: number, ut: Float64Array, u = 0) {
    const m = this.m, o = i * 12
    for (let r = 0; r < 3; r++) ut[u + r] = m[o + r * 4] * x + m[o + r * 4 + 1] * y + m[o + r * 4 + 2] * z + m[o + r * 4 + 3]
  }
  /** Riktning från led i:s ram till världen (med skalan). */
  riktning(i: number, x: number, y: number, z: number, ut: Float64Array, u = 0) {
    const m = this.m, o = i * 12
    for (let r = 0; r < 3; r++) ut[u + r] = m[o + r * 4] * x + m[o + r * 4 + 1] * y + m[o + r * 4 + 2] * z
  }
  /** Riktning från världen till led i:s ram. Skalan delas bort. */
  tillbaka(i: number, x: number, y: number, z: number, ut: Float64Array, u = 0) {
    const m = this.m, o = i * 12
    for (let k = 0; k < 3; k++) { const a = m[o + k], b = m[o + 4 + k], c = m[o + 8 + k]; ut[u + k] = (a * x + b * y + c * z) / (a * a + b * b + c * c || 1) }
  }
  /** En led på en given plats, med y-axeln från (dx, dy, dz) sett uppåt: i vila pekar lemmen rakt ner. f = ungefär framåt. */
  lem(i: number, px: number, py: number, pz: number, dx: number, dy: number, dz: number, fx: number, fy: number, fz: number, s: number, tjock = 1) {
    const m = this.m, o = i * 12, l = langd(dx, dy, dz) || 1, ax = -dx / l, ay = -dy / l, az = -dz / l, d = fx * ax + fy * ay + fz * az
    let zx = fx - ax * d, zy = fy - ay * d, zz = fz - az * d
    const q = langd(zx, zy, zz) || 1
    zx /= q; zy /= q; zz /= q
    const xx = ay * zz - az * zy, xy = az * zx - ax * zz, xz = ax * zy - ay * zx, t = s * tjock
    m[o] = xx * t; m[o + 1] = ax * s; m[o + 2] = zx * t; m[o + 3] = px
    m[o + 4] = xy * t; m[o + 5] = ay * s; m[o + 6] = zy * t; m[o + 7] = py
    m[o + 8] = xz * t; m[o + 9] = az * s; m[o + 10] = zz * t; m[o + 11] = pz
  }
  /**
   * Två leder i rad från H mot målet M, med knät åt håll K (behöver inte vara vinkelrätt). l1 och l2 är längderna, redan skalade. Når den inte fram sträcks den dit den kan.
   * Platsen den nådde läggs i `ut`. framK = 1 när K också är lemmens framsida (knä), -1 när det är baksidan (hasor, armbågar).
   */
  boj(i: number, j: number, H: Float64Array, h: number, mx: number, my: number, mz: number, kx: number, ky: number, kz: number, l1: number, l2: number, s: number, framK: 1 | -1, ut: Float64Array, u = 0) {
    const x = H[h], y = H[h + 1], z = H[h + 2]
    let dx = mx - x, dy = my - y, dz = mz - z
    const l = langd(dx, dy, dz) || 1e-6, d = Math.min(l, (l1 + l2) * 0.9985)
    dx /= l; dy /= l; dz /= l
    const a = Math.max(-l1, Math.min(l1, (l1 * l1 - l2 * l2 + d * d) / (2 * d))), hojd = Math.sqrt(Math.max(0, l1 * l1 - a * a)), k = kx * dx + ky * dy + kz * dz
    let px = kx - dx * k, py = ky - dy * k, pz = kz - dz * k
    const q = langd(px, py, pz) || 1
    px /= q; py /= q; pz /= q
    const bx = x + dx * a + px * hojd, by = y + dy * a + py * hojd, bz = z + dz * a + pz * hojd, ex = x + dx * d, ey = y + dy * d, ez = z + dz * d
    this.lem(i, x, y, z, bx - x, by - y, bz - z, px * framK, py * framK, pz * framK, s)
    this.lem(j, bx, by, bz, ex - bx, ey - by, ez - bz, px * framK, py * framK, pz * framK, s)
    ut[u] = ex; ut[u + 1] = ey; ut[u + 2] = ez
  }
  /** Skriver lederna till bufferten, omräknade så att nätets hörn i vilohållningen kan gångras rakt av. */
  skriv(ut: Float32Array, rad: number) {
    const m = this.m
    for (let i = 0; i < this.led.length; i++) {
      const j = this.led[i], o = i * 12, u = rad * 4 + o
      for (let r = 0; r < 12; r += 4) { const a = m[o + r], b = m[o + r + 1], c = m[o + r + 2]; ut[u + r] = a; ut[u + r + 1] = b; ut[u + r + 2] = c; ut[u + r + 3] = m[o + r + 3] - a * j[0] - b * j[1] - c * j[2] }
    }
  }
}

/** Yaw gånger pitch gånger roll, sedan skala. */
function vrid(m: Float64Array, o: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number) {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz)
  m[o] = (c * e + d * b * f) * sx; m[o + 1] = (d * b * e - c * f) * sy; m[o + 2] = d * a * sz
  m[o + 4] = a * f * sx; m[o + 5] = a * e * sy; m[o + 6] = -b * sz
  m[o + 8] = (c * b * f - d * e) * sx; m[o + 9] = (d * f + c * b * e) * sy; m[o + 10] = c * a * sz
}

/** En punkt som dras mot sitt mål med tröghet: luvans tofs, lyktan i handen, flätorna. */
export class Fjader {
  readonly p = new Float64Array(3)
  readonly #v = new Float64Array(3)
  #ny = true
  constructor(readonly styvhet: number, readonly broms: number, readonly tyngd = 0) {}
  borja() { this.#ny = true }
  folj(x: number, y: number, z: number, dt: number, langst: number) {
    const { p } = this, v = this.#v
    if (this.#ny || Math.abs(p[0] - x) + Math.abs(p[1] - y) + Math.abs(p[2] - z) > 6) { p[0] = x; p[1] = y; p[2] = z; v[0] = v[1] = v[2] = 0; this.#ny = false; return }
    // Små steg, så att en styv fjäder håller även när bilden hackar
    const n = Math.min(8, Math.ceil(dt / 0.012)), h = Math.min(dt, 0.1) / n
    for (let k = 0; k < n; k++) {
      v[0] += ((x - p[0]) * this.styvhet - v[0] * this.broms) * h; v[1] += ((y - p[1]) * this.styvhet - v[1] * this.broms - this.tyngd) * h; v[2] += ((z - p[2]) * this.styvhet - v[2] * this.broms) * h
      p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h
    }
    const dx = p[0] - x, dy = p[1] - y, dz = p[2] - z, l = langd(dx, dy, dz)
    if (l > langst) { const k = langst / l; p[0] = x + dx * k; p[1] = y + dy * k; p[2] = z + dz * k }
  }
}
export const mot = (a: number, b: number, takt: number, dt: number) => a + (b - a) * (1 - Math.exp(-takt * dt))
