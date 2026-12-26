/**
 * Från en fågels hållning till benens matriser. Ren räkning utan three. Matriserna är tre rader om fyra tal i världens mått och läggs i rader som shadern läser.
 */
import { MATT, type Art, type Matt } from './arter'
import { ANTAL_BEN, BEN, handled } from './kropp'

/** Hur en fågel ser ut i ett ögonblick. x, y, z är alltid punkten mitt emellan fötterna, också i luften: då hamnar den rätt när den landar. */
export interface Pose {
  x: number; y: number; z: number
  /** 0 = mot +z och växer åt +x. */
  yaw: number
  /** Kroppens lutning uppåt, och åt höger (vänster vinge upp). */
  lut: number; roll: number
  /** Kroppens höjd över fötterna, i andel av hojd i arter.ts. */
  hojd: number
  /** Huvudets riktning mot kroppen: åt vänster, uppåt från vågrätt, på sned, och hur sträckt halsen är (0 till 1). */
  hy: number; hp: number; hr: number; hals: number
  /** Vingarna: 1 = hopfällda mot kroppen, 0 = utslagna. Slaget uppåt i radianer, handens slag utöver det, och hur mycket de är bakåtsvepta. */
  vik: number; slag: number; hand: number; svep: number
  /** Stjärten: uppåt i radianer, hur utslagen (0 till 1) och åt sidan. */
  stj: number; spr: number; stjy: number
  /** Benen: 1 = på marken, 0 = uppdragna. Varje fots plats framåt och uppåt från punkten mellan dem, i meter. */
  ben: number; vz: number; vy: number; hz: number; hfy: number
  /** Daggmasken: hur mycket som är uppdraget, 0 = ingen. */
  mask: number
  /** Hur uppburrad den är, 1 = slät. */
  burr: number
}
export const nyPose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, lut: 0, roll: 0, hojd: 1, hy: 0, hp: 0, hr: 0, hals: 0, vik: 1, slag: 0, hand: 0, svep: 0, stj: 0, spr: 0, stjy: 0, ben: 1, vz: 0, vy: 0, hz: 0, hfy: 0, mask: 0, burr: 1 })

/** Bredden på en rad i texturen: benens matriser och en punkt till med vingarnas och stjärtens läge och skuggans styrka. */
export const BREDD = ANTAL_BEN * 3 + 1

type M = Float64Array
const ny = (): M => new Float64Array(12), { sin, cos, sqrt, max, min } = Math
/** ut = a · b */
function mul(ut: M, a: M, b: M) {
  for (let r = 0; r < 12; r += 4) {
    const a0 = a[r], a1 = a[r + 1], a2 = a[r + 2]
    for (let c = 0; c < 4; c++) TMP[r + c] = a0 * b[c] + a1 * b[4 + c] + a2 * b[8 + c] + (c === 3 ? a[r + 3] : 0)
  }
  ut.set(TMP)
  return ut
}
const TMP = ny()
/** Flytta till p och vrid: först runt z (r), sedan x (q), sedan y (v), i den ordning kroppen läser dem. */
function vrid(ut: M, px: number, py: number, pz: number, v: number, q: number, r: number) {
  const cy = cos(v), sy = sin(v), cx = cos(q), sx = sin(q), cz = cos(r), sz = sin(r)
  ut[0] = cy * cz + sy * sx * sz; ut[1] = -cy * sz + sy * sx * cz; ut[2] = sy * cx; ut[3] = px
  ut[4] = cx * sz; ut[5] = cx * cz; ut[6] = -sx; ut[7] = py
  ut[8] = -sy * cz + cy * sx * sz; ut[9] = sy * sz + cy * sx * cz; ut[10] = cy * cx; ut[11] = pz
  return ut
}
const K = ny(), HU = ny(), A = ny(), B = ny(), Q = ny(), VILA: Partial<Record<Art, { W: readonly [number, number, number]; rygg: number }>> = {}

/** Skriver en fågels ben i `ut` från `fran`. skugga = markens höjd under den, dess lutning i x och z, och fläckens styrka (0 = ingen). hal = hålet som masken dras ur. */
export function skrivBen(ut: Float32Array, fran: number, art: Art, p: Pose, skugga: { y: number; dx: number; dz: number; styrka: number; sx: number; sz: number; rackvidd: number }, storlek = 1) {
  const m: Matt = MATT[art], v = m.vinge, o = (VILA[art] ??= { W: handled(m), rygg: 0 }), W = o.W, H = m.hojd * p.hojd * storlek, b = p.burr * storlek
  const lagg = (nr: number, M: M) => ut.set(M, fran + nr * 12)
  vrid(K, p.x, p.y + H, p.z, p.yaw, -p.lut, p.roll)
  // Burrad: tjockare men inte längre
  const kx = b * storlek, kz = storlek * (1 + (p.burr - 1) * 0.35)
  for (let r = 0; r < 12; r += 4) { K[r] *= kx; K[r + 1] *= kx; K[r + 2] *= kz }
  lagg(BEN.kropp, K)
  // Huvudet är kvar vågrätt när kroppen lutar: först rätas halsen, sedan vrids det
  const [lx, ly, lz] = m.led, h = p.hals * m.oga[2] * 2.2, inne = m.oga[0] * p.ben * (1 - 0.6 * p.hals) * (m.langd < 0.2 ? 0.6 : 1) // på marken är halsen indragen
  vrid(A, lx, ly + h * cos(p.lut) * 0.9 + inne * 0.1, lz + h * sin(p.lut) * 0.5 - inne * 0.17, 0, p.lut, 0); vrid(B, 0, 0, 0, p.hy, -p.hp, p.hr); mul(Q, A, B); vrid(A, -lx, -ly, -lz, 0, 0, 0); mul(Q, Q, A); mul(HU, K, Q); lagg(BEN.huvud, HU)
  for (const s of [1, -1]) {
    vrid(A, v.axel[0] * s, v.axel[1], v.axel[2], p.svep * 0.45 * s, 0, p.slag * s); mul(Q, K, A); lagg(s > 0 ? BEN.varm : BEN.harm, Q)
    vrid(A, (W[0] - v.axel[0]) * s, W[1] - v.axel[1], W[2] - v.axel[2], p.svep * 0.75 * s, 0, p.hand * s); mul(Q, Q, A); lagg(s > 0 ? BEN.vhand : BEN.hhand, Q)
  }
  const [rx, ry, rz] = m.stjart.rot
  vrid(A, rx, ry, rz, p.stjy, p.stj, 0); mul(Q, K, A); lagg(BEN.stjart, Q)
  benen(ut, fran, m, p, storlek)
  // Skuggfläcken: under fötterna, avlång som kroppen, och bredare och svagare när fågeln är i luften
  const hojd = max(0, p.y - skugga.y), oppen = 1 - p.vik, bx = m.ringar[4][2] * 1.7 + oppen * v.penna * 0.5 + hojd * 0.12, bz = m.langd * 0.3 + hojd * 0.12, c = cos(p.yaw), si = sin(p.yaw), fram = -m.langd * 0.04
  const X = p.x + skugga.sx * (hojd + H * 0.6) + si * fram, Z = p.z + skugga.sz * (hojd + H * 0.6) + c * fram
  Q[0] = c * bx; Q[1] = 0; Q[2] = si * bz; Q[3] = X
  Q[4] = c * bx * skugga.dx - si * bx * skugga.dz; Q[5] = 1; Q[6] = si * bz * skugga.dx + c * bz * skugga.dz; Q[7] = skugga.y + 0.004 + (X - p.x) * skugga.dx + (Z - p.z) * skugga.dz
  Q[8] = -si * bx; Q[9] = 0; Q[10] = c * bz; Q[11] = Z
  lagg(BEN.skugga, Q)
  // Masken: från hålet i gräset till näbbens spets
  if (p.mask > 0) {
    const [nz, ny_] = m.ringar[m.ringar.length - 1], z = nz + m.nabb.l * 0.85, nx = HU[1] * ny_ + HU[2] * z + HU[3], nyy = HU[5] * ny_ + HU[6] * z + HU[7], nzz = HU[9] * ny_ + HU[10] * z + HU[11]
    const gx = p.x + si * m.langd * 0.36, gz = p.z + c * m.langd * 0.36, k = 1 / max(0.35, p.mask), hx = nx + (gx - nx) * min(1, p.mask * k), hy = nyy + (p.y - 0.004 - nyy) * min(1, p.mask * k), hz = nzz + (gz - nzz) * min(1, p.mask * k)
    Q[0] = 1; Q[1] = nx - hx; Q[2] = 0; Q[3] = hx; Q[4] = 0; Q[5] = nyy - hy; Q[6] = 0; Q[7] = hy; Q[8] = 0; Q[9] = nzz - hz; Q[10] = 1; Q[11] = hz
  } else Q.fill(0)
  lagg(BEN.mask, Q)
  const q = fran + ANTAL_BEN * 12
  ut[q] = p.vik; ut[q + 1] = p.spr; ut[q + 2] = skugga.styrka * max(0, 1 - hojd / skugga.rackvidd) ** 2; ut[q + 3] = storlek
}

/** Ett ben från a till b: geometrin går nedåt längs -y. sida = åt vänster. */
function pinne(ut: Float32Array, o: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, sx: number, sz: number, stl: number) {
  let yx = ax - bx, yy = ay - by, yz = az - bz
  const l = sqrt(yx * yx + yy * yy + yz * yz) || 1; yx /= l; yy /= l; yz /= l
  // z = x × y, och sedan x = y × z
  let zx = -sz * yy, zy = sz * yx - sx * yz, zz = sx * yy
  const n = sqrt(zx * zx + zy * zy + zz * zz) || 1; zx /= n; zy /= n; zz /= n
  const xx = yy * zz - yz * zy, xy = yz * zx - yx * zz, xz = yx * zy - yy * zx
  ut[o] = xx * stl; ut[o + 1] = yx * stl; ut[o + 2] = zx * stl; ut[o + 3] = ax
  ut[o + 4] = xy * stl; ut[o + 5] = yy * stl; ut[o + 6] = zy * stl; ut[o + 7] = ay
  ut[o + 8] = xz * stl; ut[o + 9] = yz * stl; ut[o + 10] = zz * stl; ut[o + 11] = az
}
function benen(ut: Float32Array, fran: number, m: Matt, p: Pose, stl: number) {
  const B = m.ben, c = cos(p.yaw), s = sin(p.yaw), upp = 1 - p.ben, L1 = B.lar * stl, L2 = B.tars * stl
  for (const sida of [1, -1]) {
    const hx = B.hoft[0] * sida, hy = B.hoft[1], hz = B.hoft[2], X = K[0] * hx + K[1] * hy + K[2] * hz + K[3], Y = K[4] * hx + K[5] * hy + K[6] * hz + K[7], Z = K[8] * hx + K[9] * hy + K[10] * hz + K[11]
    // Foten: på marken, eller uppdragen under stjärten
    const fz = sida > 0 ? p.vz : p.hz, fy = sida > 0 ? p.vy : p.hfy, bred = hx * 1.15 * stl
    const gx = p.x + c * bred + s * fz, gy = p.y + fy, gz = p.z - s * bred + c * fz, tz = hz - L2 * 0.75, ty = hy - B.tars * 0.42
    const ux = K[0] * hx + K[1] * ty + K[2] * tz + K[3], uy = K[4] * hx + K[5] * ty + K[6] * tz + K[7], uz = K[8] * hx + K[9] * ty + K[10] * tz + K[11]
    let dx = gx + (ux - gx) * upp - X, dy = gy + (uy - gy) * upp - Y, dz = gz + (uz - gz) * upp - Z
    const l0 = sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, l = min(l0, (L1 + L2) * 0.998); dx /= l0; dy /= l0; dz /= l0
    const a = max(-L1, min(L1, (L1 * L1 - L2 * L2 + l * l) / (2 * l))), h = sqrt(max(0, L1 * L1 - a * a))
    // Hälen pekar bakåt, och nedåt när benet är uppdraget
    let bx = -s, by = -0.25 - upp * 0.6, bz = -c
    const q = bx * dx + by * dy + bz * dz; bx -= q * dx; by -= q * dy; bz -= q * dz
    const n = sqrt(bx * bx + by * by + bz * bz) || 1, kx = X + dx * a + (bx / n) * h, ky = Y + dy * a + (by / n) * h, kz = Z + dz * a + (bz / n) * h, ex = X + dx * l, ey = Y + dy * l, ez = Z + dz * l
    pinne(ut, fran + (sida > 0 ? BEN.vlar : BEN.hlar) * 12, X, Y, Z, kx, ky, kz, c, -s, stl); pinne(ut, fran + (sida > 0 ? BEN.vtars : BEN.htars) * 12, kx, ky, kz, ex, ey, ez, c, -s, stl)
    // Foten är platt på marken och hänger när den är i luften eller lyfts i ett steg
    const hang = min(1, upp + fy / (B.tars * 0.8 * stl)) * 1.15; vrid(Q, ex, ey, ez, p.yaw + sida * 0.12, hang, 0)
    for (let r = 0; r < 12; r += 4) for (let k = 0; k < 3; k++) Q[r + k] *= stl * (1 - upp * 0.35)
    ut.set(Q, fran + (sida > 0 ? BEN.vfot : BEN.hfot) * 12)
  }
}
