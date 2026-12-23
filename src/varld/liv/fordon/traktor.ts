/**
 * Traktorn som kommer till 64: röd vardagstraktor i mellanstorlek med hytt, snökedjor och ett snett schaktblad som kastar snön åt höger.
 * Origo mitt under, bladet inräknat. Nosen mot +z.
 */
import { Object3D } from 'three/webgpu'
import { uSno } from '../../miljo'
import type { Sammanhang } from '../../typer'
import type { Fordon } from '../typer'
import { LAMPA, LED, SLAG, flytt, lerp, mjuk, v3, type P3, type Par, type Yta } from './form'
import { gloria, maskin, rok } from './fordon'
import { traktorhjul } from './hjul'

const FRAM = 0.98, BAK = -1.52, RF = 0.62, RB = 0.86, GOLV = 1.12, SATE = -1.17
const ROD: Yta = { f: 0x9c1712, ra: 0.36, slag: SLAG.lack }, GRA: Yta = { f: 0x26282b, ra: 0.6, slag: SLAG.plat }, SVART: Yta = { f: 0x0c0d0e, ra: 0.6 }, GUMMI: Yta = { f: 0x0b0b0c, ra: 0.8 }, KROM: Yta = { f: 0xb9bdc2, ra: 0.16, me: 1 }
const TAK: Yta = { f: 0xd9d8d2, ra: 0.5, slag: SLAG.lack }, GUL: Yta = { f: 0xd98a10, ra: 0.5, slag: SLAG.plat }, STAL: Yta = { f: 0x85878a, ra: 0.34, me: 0.85, slag: SLAG.plat }, SNO: Yta = { f: 0xffffff, ra: 0.9, slag: SLAG.sno, lampa: LAMPA.vinter }
/** Bladet: mitten av skäret i z, vinkeln (höger ände bakåt), bredd och höjd. */
const BLAD = { z: 2.08, vinkel: -0.36, b: 2.62, h: 0.86 }, LYFT = 0.4

export function bygg({ tat, glas }: Par, niva: 0 | 1 | 2) {
  const fin = niva > 0, mitt = v3(0, 1.1, 0)
  // --- Chassi, axlar, tankar ---
  tat.lada(0.46, 0.42, 1.5, flytt(0, 0.82, 0.55), GRA, 0.05)
  tat.lada(0.52, 0.56, 1.5, flytt(0, 0.86, -1.1), GRA, 0.06)
  tat.lada(1.36, 0.2, 0.24, flytt(0, RF - 0.02, FRAM), GRA, 0.04)
  tat.ror([[-0.62, RB, BAK], [0.62, RB, BAK]], 0.17, 10, GRA)
  tat.spegla((s) => {
    tat.med(null, [0.66, RF, FRAM, LED.styr], () => { tat.klot([0.16, 0.19, 0.17], 1, flytt(0.6, RF, FRAM), GRA) })
    if (fin) tat.ror([[0.2, RF - 0.06, FRAM - 0.18], [0.55, RF - 0.04, FRAM - 0.2]], 0.025, 6, KROM)
    // Tank på vänster sida, verktygslåda och batteri på höger, med trappsteg
    tat.lada(0.34, s > 0 ? 0.44 : 0.36, 0.72, flytt(0.47, 0.78, -0.42), GRA, 0.05)
    for (const [y, x] of [[0.48, 0.80], [0.76, 0.76]]) tat.lada(0.24, 0.03, 0.34, flytt(x, y, -0.42), SVART)
    if (fin) for (const z of [-0.58, -0.26]) tat.ror([[0.62, 1.02, z], [0.86, 0.9, z], [0.86, 0.46, z]], 0.014, 5, SVART)
  })
  // --- Hjul och skärmar ---
  tat.spegla((s) => {
    traktorhjul(tat, { x: 0.80, z: BAK, r: RB, b: 0.5, falg: 0.47, ribbor: [14, 19, 21][niva], styr: false, kedja: true }, niva)
    traktorhjul(tat, { x: 0.78, z: FRAM, r: RF, b: 0.37, falg: 0.33, ribbor: [12, 16, 18][niva], styr: true, kedja: niva === 2 }, niva)
    const skarm = (r: number, z: number, y: number, x0: number, x1: number, v0: number, v1: number, n: number, yta: Yta, snoig: number) => {
      const p = (v: number, x: number, h: number, ut = v3()) => ut.set(x, y + (r + h) * Math.cos(v), z + (r + h) * Math.sin(v))
      // Skärmen har en nedvikt ytterkant
      tat.duk(n + 1, 4, (i, j, ut) => p(lerp(v0, v1, i / n), [x0, lerp(x0, x1, 0.8), x1, x1][j], [0, 0.012, -0.012, -0.075][j], ut), yta, { mitt: v3(x0, y, z), skarpJ: [2] })
      tat.duk(n + 1, 2, (i, j, ut) => p(lerp(v0, v1, i / n), j ? x1 : x0, -0.012, ut), { ...SVART, ao: 0.4 }, { mitt: v3(x0, y + r * 3, z) })
      if (snoig) tat.duk(n + 1, fin ? 6 : 4, (i, j, ut) => {
        const h = i / n, v = lerp(lerp(v0, v1, 0.12), lerp(v0, v1, 0.80), h), t = j / (fin ? 5 : 3), rand = Math.sqrt(Math.max(0, Math.min(1, Math.min(h, 1 - h) * 5, Math.min(t, 1 - t) * 4)))
        p(v, lerp(x0 + 0.02, x1 - 0.015, t), 0, ut); ut.y += (snoig * (0.8 + 0.25 * Math.sin(v * 9 + s))) * rand * Math.max(0.15, Math.cos(v)) - 0.004; return ut
      }, SNO, { mitt: v3(x0, y, z) })
    }
    skarm(RB + 0.09, BAK, RB, 0.46, 1.06, -1.25, 1.12, niva === 2 ? 18 : fin ? 12 : 7, ROD, 0.075)
    tat.duk(8, 2, (i, j, ut) => { const v = lerp(-1.25, 1.12, i / 7); ut.set(0.47, j ? 0.95 : RB + (RB + 0.09) * Math.cos(v), BAK + (RB + 0.09) * Math.sin(v) * (j ? 0.75 : 1)) }, ROD, { mitt: v3(0, 1, BAK) })
    tat.med(null, [0.78, RF, FRAM, LED.styr], () => skarm(RF + 0.07, FRAM, RF, 0.60, 0.97, -1.15, 0.5, fin ? 8 : 5, { ...SVART, f: 0x141517 }, 0.045))
  })
  // --- Huven: en duk längs z med rundade axlar ---
  const Z = [-0.34, 0, 0.5, 1.0, 1.36, 1.5, 1.57, 1.585], halv = [0.33, 0.33, 0.32, 0.30, 0.285, 0.27, 0.23, 0.2], topp = [1.70, 1.695, 1.665, 1.615, 1.56, 1.52, 1.45, 1.40], bott = [1.0, 1.0, 1.0, 1.0, 0.99, 0.98, 0.98, 1.0]
  tat.spegla(() => {
    tat.duk(Z.length, 8, (i, j, ut) => {
      const b = halv[i], y1 = topp[i], y0 = bott[i], k = [[1, 0], [1, 0.42], [1.0, 0.70], [0.965, 0.84], [0.85, 0.94], [0.62, 0.985], [0.3, 1], [0, 1.004]][j]
      ut.set(b * k[0], lerp(y0, y1, k[1]), Z[i])
    }, (i, j) => (j === 1 && i > 0 && i < 4 ? { ...SVART, slag: SLAG.galler, f: 0x1a1b1d } : j === 0 ? GRA : ROD), { mitt: v3(0, 1.2, 0.4), skarpJ: [1, 2], uv: (i, j) => [j === 1 || j === 2 ? Z[i] : 0.35, j * 0.08] })
    // Nosen: galler med fyra lampor
    tat.duk(4, 4, (i, j, ut) => ut.set((0.215 * i) / 3, lerp(1.0, 1.42, j / 3), 1.588 - 0.012 * (i / 3) ** 2), { f: 0x141517, ra: 0.5, slag: SLAG.galler }, { mitt, uv: (i, j) => [i * 0.07, j * 0.13] })
    for (const [y, x, r] of [[1.32, 0.13, 0.052], [1.19, 0.13, 0.045]]) {
      tat.med(flytt(x, y, 1.60, 0, -Math.PI / 2), null, () => tat.svarv([[r * 1.2, -0.03], [r * 1.2, 0.012], [r, 0.014], [r * 0.9, 0], [0, -0.004]], fin ? 14 : 8, (b) => (b < 2 ? SVART : { f: 0xdfe4ea, ra: 0.12, me: 0.4, lampa: LAMPA.fram }), 0.4))
    }
    if (fin) tat.ror([[0, 1.445, 1.578], [0.12, 1.443, 1.572], [0.215, 1.42, 1.555]], 0.013, 5, KROM)
  })
  // Snö som ligger kvar på huven längst fram, där motorn inte värmer
  tat.lada(0.4, 0.05, 0.1, flytt(0, 1.03, 1.60), GRA, 0.02)
  // --- Hytten ---
  const y0 = GOLV - 0.06, y1 = 2.62, stolpe = (p: P3[], r = 0.03) => tat.ror(p, r, fin ? 6 : 4, SVART, { platt: 0.8 })
  tat.lada(1.12, 0.09, 1.42, flytt(0, y0 - 0.02, -1.05), SVART, 0.02)
  tat.lada(0.9, 0.62, 0.05, flytt(0, 1.36, -0.32), SVART, 0.02)
  tat.lada(0.9, 0.5, 0.05, flytt(0, 1.32, -1.74), ROD, 0.02)
  const nere: P3[] = [[0.46, 1.08, -0.28], [0.60, 1.08, -0.74], [0.60, 1.30, -1.18], [0.50, 1.36, -1.78]], uppe: P3[] = [[0.60, y1, -0.42], [0.635, y1, -0.80], [0.635, y1, -1.22], [0.56, y1, -1.72]]
  tat.spegla(() => {
    ;[0, 1, 3].forEach((i) => stolpe([nere[i], [lerp(nere[i][0], uppe[i][0], 0.5) + 0.03, lerp(nere[i][1], uppe[i][1], 0.5), lerp(nere[i][2], uppe[i][2], 0.5)], uppe[i]], i === 1 ? 0.022 : 0.032))
    stolpe([[0.60, 1.08, -0.74], [0.61, 1.12, -1.0], [0.60, 1.42, -1.2], [0.56, 1.52, -1.5], [0.50, 1.54, -1.78]], 0.02)
    stolpe([nere[0], [0.58, 1.07, -0.5], nere[1]], 0.02)
  })
  // Rutorna är lätt välvda. Framrutan och bakrutan går från sida till sida
  const ruta = (h: P3[], kup: number, uv: (u: number, v: number) => [number, number], n = fin ? 5 : 2) => glas.duk(n, n, (i, j, ut) => {
    const u = i / (n - 1), v = j / (n - 1), w = kup * 16 * u * (1 - u) * v * (1 - v)
    for (let a = 0; a < 3; a++) ut.setComponent(a, lerp(lerp(h[0][a], h[1][a], u), lerp(h[3][a], h[2][a], u), v) + w * [Math.abs(h[0][0] - h[1][0]) < 0.4 ? Math.sign(h[0][0]) : 0, 0, Math.abs(h[0][0] - h[1][0]) < 0.4 ? 0 : Math.sign(h[0][2] + 1)][a])
    return ut
  }, { f: 0xffffff, slag: SLAG.glas, ra: 0.10 }, { mitt: v3(0, 1.8, -1.05), uv: (i, j) => uv(i / (n - 1), j / (n - 1)) })
  const sp = (p: P3): P3 => [-p[0], p[1], p[2]]
  ruta([nere[0], sp(nere[0]), sp(uppe[0]), uppe[0]].map((p, i): P3 => (i < 2 ? [p[0], 1.66, -0.32] : p)), 0.05, (u, v) => [u, v])
  ruta([nere[3], sp(nere[3]), sp(uppe[3]), uppe[3]].map((p, i): P3 => (i < 2 ? [p[0], 1.56, p[2]] : p)), 0.03, (u, v) => [u, v])
  glas.spegla(() => { ruta([nere[0], nere[1], uppe[1], uppe[0]], 0.02, (u, v) => [u, v], 3); ruta([[0.60, 1.44, -0.80], [0.52, 1.54, -1.74], uppe[3], uppe[1]], 0.02, (u, v) => [u, v], 3) })
  // Taket: en rundad kudde med arbetslampor under kanten
  const tz = [-1.92, -1.88, -1.7, -1.05, -0.42, -0.24, -0.20], tb = [0.56, 0.64, 0.70, 0.725, 0.71, 0.66, 0.58], th = [0.45, 0.8, 1, 1.05, 1, 0.8, 0.45], profil = [[0.94, 0], [1, 0.05], [1, 0.12], [0.94, 0.185], [0.8, 0.215], [0.5, 0.23], [0, 0.236]]
  tat.spegla(() => {
    tat.duk(tz.length, profil.length, (i, j, ut) => ut.set(tb[i] * profil[j][0], y1 - 0.03 + profil[j][1] * th[i], tz[i]), TAK, { mitt: v3(0, 2.4, -1.05), uv: () => [0.9, 0] })
    for (const [z, x, ut] of [[-0.185, 0.50, 1], [-0.185, 0.24, 1], [-1.94, 0.48, -1]] as const) if (fin || x > 0.3) {
      tat.lada(0.15, 0.085, 0.07, flytt(x, y1 + 0.05, z), SVART, 0.012)
      tat.lada(0.125, 0.062, 0.006, flytt(x, y1 + 0.05, z + ut * 0.037), { f: 0xdde2e8, ra: 0.15, me: 0.3, lampa: LAMPA.arbete })
    }
  })
  tat.lada(1.1, 0.03, 1.55, flytt(0, y1 - 0.03, -1.05), SVART)
  {
    const N = fin ? 9 : 5, M = fin ? 9 : 5
    tat.duk(N, M, (i, j, ut) => { const h = i / (N - 1), t = (j / (M - 1)) * 2 - 1, r = Math.sqrt(Math.max(0, Math.min(1, Math.min(h, 1 - h) * 5, (1 - Math.abs(t)) * 4))); ut.set(t * (0.63 + 0.025 * Math.sin(h * 11)), y1 + 0.165 + 0.095 * r * (0.9 + 0.12 * Math.sin(h * 7 + t * 4)), lerp(-1.82, -0.30, h)) }, SNO, { mitt: v3(0, 2, -1.05) })
  }
  // Stol, ratt och spakar
  tat.lada(0.5, 0.12, 0.48, flytt(0, GOLV + 0.39, SATE - 0.02), { f: 0x1d1e22, ra: 0.9 }, 0.04)
  tat.lada(0.46, 0.56, 0.11, flytt(0, GOLV + 0.68, SATE - 0.28, -0.12), { f: 0x1d1e22, ra: 0.9 }, 0.04)
  tat.lada(0.2, 0.34, 0.2, flytt(0, GOLV + 0.2, SATE), SVART)
  const rx = SATE + 0.40, ry = GOLV + 0.83, rn = fin ? 16 : 8
  tat.ror(Array.from({ length: rn + 1 }, (_, i): P3 => { const v = (i / rn) * Math.PI * 2; return [0.185 * Math.sin(v), ry + 0.185 * Math.cos(v) * Math.cos(0.55), rx + 0.185 * Math.cos(v) * Math.sin(0.55)] }), 0.015, 5, SVART, { ring: true })
  tat.ror([[0, ry - 0.01, rx + 0.005], [0, ry - 0.35, rx + 0.25], [0, GOLV, rx + 0.32]], 0.035, 6, SVART)
  if (fin) { tat.ror([[0.17, ry, rx], [-0.17, ry, rx]], 0.01, 4, SVART); for (const x of [-0.36, -0.42]) { tat.ror([[x, GOLV + 0.35, SATE + 0.15], [x, GOLV + 0.62, SATE + 0.2]], 0.008, 4, SVART); tat.klot([0.02, 0.026, 0.02], 1, flytt(x, GOLV + 0.64, SATE + 0.2), GUMMI) } }
  // --- Avgasrör, speglar, varningsljus ---
  tat.ror([[-0.36, 1.45, -0.10], [-0.42, 1.50, -0.16], [-0.44, 1.65, -0.20], [-0.47, 2.60, -0.27], [-0.47, 2.72, -0.275], [-0.47, 2.80, -0.34]], (t) => (t < 0.3 ? 0.045 : t < 0.7 ? 0.05 : 0.034), fin ? 10 : 6, { f: 0x3b3a39, ra: 0.42, me: 0.7, slag: SLAG.plat })
  if (fin) tat.ror([[-0.445, 1.72, -0.205], [-0.462, 2.42, -0.255]], 0.066, 10, { ...KROM, f: 0x8f9397, ra: 0.3, slag: SLAG.galler }, {})
  tat.spegla(() => {
    if (fin) tat.ror([[0.61, 2.44, -0.42], [0.86, 2.46, -0.30], [0.92, 2.40, -0.28]], 0.012, 5, SVART)
    tat.lada(0.17, 0.30, 0.05, flytt(0.94, 2.22, -0.28, 0, -0.15), SVART, 0.02)
    tat.lada(0.145, 0.265, 0.004, flytt(0.936, 2.22, -0.307, 0, -0.15), { f: 0xaab4c0, ra: 0.05, me: 1 })
    // Bakljus på skärmarna
    tat.lada(0.24, 0.10, 0.05, flytt(0.80, 1.46, BAK - 0.80), SVART, 0.01)
    tat.lada(0.10, 0.08, 0.02, flytt(0.745, 1.46, BAK - 0.828), { f: 0x6e0508, ra: 0.15, lampa: LAMPA.bak })
  })
  for (const s of [1, -1]) {
    tat.lada(0.09, 0.08, 0.02, flytt(0.86 * s, 1.46, BAK - 0.828), { f: 0xb35a10, ra: 0.2, lampa: s > 0 ? LAMPA.vanster : LAMPA.hoger })
    tat.lada(0.10, 0.06, 0.05, flytt(0.93 * s, 1.72, BAK + 0.55), { f: 0xb35a10, ra: 0.2, lampa: s > 0 ? LAMPA.vanster : LAMPA.hoger }, 0.01)
  }
  // Skylten för långsamma fordon: en triangel utan text, och en tom skylt
  tat.duk(2, 2, (i, j, ut) => ut.set((i ? 1 : -1) * (j ? 0.02 : 0.19), j ? 1.60 : 1.27, -1.775), { f: 0xd8261c, ra: 0.35, slag: SLAG.reflex }, { mitt: v3(0, 1.4, 0) })
  tat.duk(2, 2, (i, j, ut) => ut.set((i ? 1 : -1) * (j ? 0.012 : 0.115), j ? 1.515 : 1.315, -1.779), { f: 0xe8801a, ra: 0.35, slag: SLAG.reflex }, { mitt: v3(0, 1.4, 0) })
  tat.lada(0.30, 0.12, 0.01, flytt(-0.5, 1.12, -1.80), { f: 0xe9ebe8, ra: 0.45 })
  // Trepunktslyft och motvikt bak
  tat.lada(0.9, 0.42, 0.34, flytt(0, 0.62, -2.18), GRA, 0.06)
  tat.spegla(() => { tat.ror([[0.30, 0.55, BAK - 0.1], [0.38, 0.48, -2.1]], 0.035, 6, GRA); if (fin) tat.ror([[0.34, 0.95, BAK - 0.25], [0.37, 0.52, -1.98]], 0.02, 5, KROM) })
  // Saftblandaren
  const VX = 0.42, VZ = -0.44, VY = y1 + 0.17
  tat.med(flytt(VX, VY, VZ, 0, 0, Math.PI / 2), null, () => {
    tat.svarv([[0.07, 0], [0.07, 0.03], [0, 0.03]], fin ? 14 : 8, SVART, 0.4)
    tat.svarv([[0.058, 0.03], [0.062, 0.05], [0.058, 0.12], [0.042, 0.148], [0, 0.156]], fin ? 14 : 8, { f: 0xff7a08, ra: 0.12, lampa: LAMPA.varning })
  })
  // --- Bladet ---
  const B = BLAD, bm = flytt(0, 0.03, B.z, 0, B.vinkel)
  tat.med(bm, [0, 0, 0, LED.blad], () => {
    const n = niva === 2 ? 13 : fin ? 9 : 5, buk = (v: number) => 0.13 - 0.20 * Math.sin(v * 2.45) + 0.13 * v * v, tj = 0.012
    const yta = (d: number, slag: Yta) => tat.duk(n, 9, (i, j, ut) => { const x = lerp(-B.b / 2, B.b / 2, i / (n - 1)), v = j / 8; ut.set(x, v * B.h * (1 + 0.08 * mjuk(0.3, 1, -x / B.b * 2)), buk(v) + d) }, slag, { mitt: v3(0, 0.4, d > 0 ? -9 : 9) })
    yta(tj, { ...GUL }); yta(-tj, { ...GUL, f: 0xb06f10 })
    for (const s of [1, -1]) tat.duk(9, 2, (i, j, ut) => { const v = i / 8; ut.set((s * B.b) / 2, v * B.h * (s < 0 ? 1.08 : 1), buk(v) + (j ? tj : -tj)) }, GUL, { mitt: v3(0, 0.4, 0) })
    tat.ror([[-B.b / 2, B.h * 1.08, buk(1)], [0, B.h * 1.02, buk(1)], [B.b / 2, B.h, buk(1)]], 0.022, 6, { ...GUL }, { lock: true })
    // Skäret av stål, blanknött
    tat.lada(B.b + 0.02, 0.14, 0.022, flytt(0, 0.045, buk(0.05) + 0.026, -0.5), STAL, 0.004)
    if (fin) for (let i = 0; i < 6; i++) { const x = lerp(-B.b / 2 + 0.12, B.b / 2 - 0.12, i / 5); tat.ror([0, 0.25, 0.5, 0.75, 1].map((v): P3 => [x, 0.05 + v * (B.h - 0.1), buk(v) - 0.05]), 0.028, 4, { ...GUL, f: 0x9a5f0c }) }
    tat.lada(B.b * 0.72, 0.11, 0.11, flytt(0, 0.34, buk(0.38) - 0.09), GRA, 0.015)
    // Markeringspinnar med reflexflagga i ändarna
    for (const s of [1, -1]) { tat.ror([[s * (B.b / 2 - 0.03), B.h * 0.95, buk(1) - 0.02], [s * (B.b / 2 - 0.02), B.h + 0.62, buk(1) - 0.05]], 0.009, 5, { f: 0xe4e2dc, ra: 0.4 }); tat.lada(0.09, 0.14, 0.006, flytt(s * (B.b / 2 - 0.065), B.h + 0.54, buk(1) - 0.045), { f: 0xe8501a, ra: 0.3, slag: SLAG.reflex }) }
    // Snö som blivit liggande på överkanten
    tat.duk(9, 4, (i, j, ut) => { const h = i / 8, r = Math.min(1, Math.min(h, 1 - h) * 6), v = (j / 3) * Math.PI; ut.set(lerp(-B.b / 2 + 0.1, B.b / 2 - 0.25, h), B.h * 1.03 + 0.012 + Math.sin(v) * 0.05 * r * (0.8 + 0.3 * Math.sin(h * 23)), buk(1) - Math.cos(v) * 0.04 * r) }, SNO, { mitt: v3(0, 0.3, buk(1)) })
  })
  // Snön som rullar framför bladet, tjockast på höger sida dit den skjuts
  tat.med(null, [0, 0.10, B.z + 0.05, LED.still], () => {
    const n = fin ? 25 : 9, m = fin ? 9 : 5, bula = (a: number, b: number) => Math.sin(a * 2.7 + Math.sin(b * 1.9) * 1.6) * Math.sin(b * 2.3 + a * 0.8)
    tat.duk(n, m, (i, j, ut) => {
      const h = i / (n - 1), x = lerp(B.b / 2 - 0.05, -B.b / 2 - 0.12, h), v = lerp(-0.35, 2.75, j / (m - 1)), r = (0.17 + 0.25 * h) * Math.min(1, Math.sqrt(Math.min(h, 1 - h) * 7 + 0.02)) * (1 + (j ? 0.13 * bula(i, j) + 0.07 * bula(i * 2.3 + 5, j * 1.7) : 0))
      ut.set(x, 0.02 + r * 0.95 + r * Math.sin(v - 0.25), 0.16 + r * 0.55 + r * Math.cos(v - 0.25) * 1.05).applyMatrix4(bm)
    }, { f: 0xffffff, ra: 0.9, slag: SLAG.sno, lampa: LAMPA.rulle }, { mitt: v3(0, 0.2, B.z + 0.15) })
    // Lösa klumpar som trillar undan
    if (fin) for (let i = 0; i < 9; i++) { const h = (i * 0.618 + 0.2) % 1, r = 0.045 + 0.05 * ((i * 0.377) % 1); tat.klot([r * 1.2, r * 0.8, r], 1, bm.clone().multiply(flytt(lerp(B.b / 2 - 0.2, -B.b / 2 - 0.35, h), r * 0.7, 0.42 + 0.3 * h + 0.16 * ((i * 0.71) % 1))), { f: 0xffffff, ra: 0.9, slag: SLAG.sno, lampa: LAMPA.rulle }) }
  })
  // Ramen mellan traktorn och bladet: armar och lyftcylindrar
  tat.lada(0.62, 0.34, 0.16, flytt(0, 0.70, 1.42), GRA, 0.03)
  tat.spegla(() => {
    tat.med(null, [0.9, 0.62, 1.42, LED.arm], () => tat.ror([[0.26, 0.62, 1.42], [0.26, 0.40, 1.92]], 0.045, 6, GRA, { lock: true, platt: 1 }))
    if (fin) tat.med(null, [0.9, 0.92, 1.44, LED.arm], () => { tat.ror([[0.17, 0.92, 1.44], [0.18, 0.66, 1.68]], 0.034, 7, GRA); tat.ror([[0.18, 0.66, 1.68], [0.19, 0.48, 1.86]], 0.018, 6, KROM) })
  })

  // --- Det genomskinliga: varningsljusets svep, rök, snö och glorior ---
  const R = 9.5, ring = [0, 0.18, 0.42, 0.7, 1], sekt = 16
  let fore: number[] = []
  for (const r of ring) {
    const rad = Array.from({ length: sekt + 1 }, (_, i) => { const v = (i / sekt) * Math.PI * 2, x = Math.sin(v) * r, z = Math.cos(v) * r; return glas.horn(v3(x * R, 0.004, z * R - 0.3), v3(0, 1, 0), x, z, { f: 0, slag: SLAG.varnpol }) })
    fore.forEach((a, i) => { if (i) { glas.tri(fore[i - 1], rad[i - 1], rad[i]); glas.tri(fore[i - 1], rad[i], a) } })
    fore = rad
  }
  rok(glas, v3(-0.47, 2.84, -0.36), v3(-0.05, 0.75, -0.25), [3, 7, 10][niva], { f: 0x8d8f94, tat: 0.16, stor: 0.55, liv: 2.1 })
  glas.spegla(() => { gloria(glas, v3(0.13, 1.27, 1.62), v3(0, 0, 1), 0xffe2b8, 0.2, 0.5); gloria(glas, v3(0.38, y1 + 0.05, -0.13), v3(0, -0.1, 1), 0xfff0d8, 0.24, 0.45) })
  gloria(glas, v3(VX, VY + 0.09, VZ), v3(), 0xff7008, 0.42, 1, true)
  // Snöstänk: puder längs hela skäret, och en fontän från höger ände
  const antal = [10, 46, 80][niva], S: Yta = { f: 0, slag: SLAG.stank }, c = Math.cos(B.vinkel), si = Math.sin(B.vinkel)
  for (let i = 0; i < antal; i++) {
    const a = ((i * 0.618) % 1), klump = i % 5 === 0, h = i % 3 ? 1 - a * a * 0.55 : a, x = lerp(B.b / 2, -B.b / 2 - 0.1, h), ut = mjuk(0.55, 1, h), sl = ((i * 0.377) % 1)
    const p = v3(x * c, 0.12 + 0.35 * h * sl, B.z + 0.32 - x * si * 1), v = v3(-0.6 - ut * (2.2 + sl * 1.7), 0.5 + ut * 1.5 + sl * 0.9, 0.7 + ut * 0.9 - sl * 0.5)
    glas.flinga(p, v, [a, 0.55 + ut * 0.35 + sl * 0.2, klump ? 0.03 : 0.08, klump ? 0.055 : 0.32 + ut * 0.38], { ...S, f: klump ? 0xffffff : 0x000000, ra: klump ? 0.95 : 0.26 })
  }
}

/** Föraren sätts i `sate` med hållningen 'kora'. Bladet: blad 0 = lyft, 1 = nere i snön. */
export function skapaTraktor(ctx: Sammanhang): Fordon {
  const sate = new Object3D()
  sate.position.set(0, GOLV, SATE)
  sate.userData.ratt = 0
  let blad = -1, skott = 0, vev = 0
  const f = maskin(ctx, {
    matt: { langd: 5.0, bredd: 2.15, hjulbas: FRAM - BAK, hojd: 2.95, fram: FRAM }, bak: -2.35, framme: 1.7, spar: 0.79, stral: 0.32, nar: 15, mjukhet: [0.004, 0.004], sate, bygg, radie: 17,
    varje(l, dt, k) {
      const mal = 1 - (k.blad ?? 0)
      blad = blad < 0 ? mal : blad + Math.max(-dt / 1.1, Math.min(dt / 1.1, mal - blad))
      l.ror.z = blad * blad * (3 - 2 * blad)
      // Snön kommer när bladet är nere och traktorn rullar, och sjunker ihop när den stannar
      const vill = l.ror.z < 0.25 ? Math.min(1, Math.max(0, (k.fart - 0.5) / 1.6)) * uSno.value : 0
      skott += (vill - skott) * (1 - Math.exp(-(vill > skott ? 2.6 : 1.5) * dt))
      l.extra.x = skott
      l.extra.z = vev = (vev + dt * 9.4) % (Math.PI * 2)
      l.extra.w += ((k.ljus > 0.05 || Math.abs(k.fart) > 0.1 ? 1 : 0) - l.extra.w) * (1 - Math.exp(-7 * dt))
      l.kropp.z += (l.syns.x > 0.5 ? 0.0012 : 0) * Math.sin(vev * 11) // dieseln skakar lite
      sate.userData.ratt = Math.max(-0.7, Math.min(0.7, l.ror.y * 1.6))
      sate.rotation.set(l.kropp.x, 0, l.kropp.y)
      sate.position.y = GOLV + l.kropp.z
    }
  })
  f.lagen.mark.w = LYFT
  return f
}
