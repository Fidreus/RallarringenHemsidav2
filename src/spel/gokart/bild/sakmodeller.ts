/** Formerna till banans saker. Origo i mitten av varje sak om inget annat står, framåt = -z. `n` = detaljnivå 0, 1 eller 2. */
import { Matrix4, type BufferGeometry, type Vector3 } from 'three/webgpu'
import { slump } from '../../../varld/slump'
import { Form, METER, SLAG, flytt, markskugga, v3, type Yta } from './sakform'
import { FARG, RUTA } from './sakyta'

export type Niva = 0 | 1 | 2
const { cos, sin, PI } = Math
const valj = (n: Niva, a: number, b: number, c: number) => [a, b, c][n]
const klar = (n: Niva, bygg: (f: Form) => void): BufferGeometry => { const f = new Form(n === 0); bygg(f); return f.klar() }

/** Sluten slinga runt en låda med halva måtten a och b, i xy-planet. */
function varv(a: number, b: number, horn: number, n: Niva) {
  const ut: Vector3[] = [], steg = n > 1 ? 3 : 2
  for (let k = 0; k < 4; k++) for (let q = 0; q < steg; q++) { const v = (k + q / (steg - 1)) * (PI / 2); ut.push(v3((k === 0 || k === 3 ? 1 : -1) * (a - horn) + cos(v) * horn, (k < 2 ? 1 : -1) * (b - horn) + sin(v) * horn, 0)) }
  // Börja mitt på undersidan, så att skarven inte syns
  ut.push(ut[0].clone())
  return ut
}
/** Rosettens öglor: ut från knuten, runt och tillbaka. */
const ogla = (ry: number, ut: number, bred: number, lyft: number, antal: number, y0: number) => {
  const p: Vector3[] = [], m = flytt(0, y0, 0, 0, ry)
  for (let k = 0; k <= antal; k++) { const t = k / antal, v = t * PI * 2; p.push(v3((ut * (1 - cos(v))) / 2, lyft * sin(PI * t) + 0.012, bred * sin(v)).applyMatrix4(m)) }
  return p
}

export const PAKET = 0.58
const PH = 0.46
export const paketDag = (n: Niva) => klar(n, (f) => {
  const papper: Yta = { farg: FARG.kraft, grov: 0.78, slag: SLAG.papper, glod: 0.34 }, morkt: Yta = { ...papper, farg: 0xa87f50 }, snore: Yta = { farg: 0xf6e8c6, grov: 0.7, glod: 0.6 }
  f.lada(PAKET, PH, PAKET, flytt(0, 0, 0), papper, 0.028, markskugga(-PH / 2, PH * 0.3, 0.3))
  // Kortsidornas invikta papper
  const h = PAKET / 2
  for (const s of [-1, 1]) {
    const x = s * (h + 0.003), nn = v3(s, 0.12, 0), u = v3(s, -0.12, 0)
    const a = v3(x, PH / 2 - 0.02, -h + 0.03), b = v3(x, PH / 2 - 0.02, h - 0.03), c = v3(x + s * 0.004, -0.01, 0)
    if (s > 0) f.flik(a, b, c, nn, morkt); else f.flik(b, a, c, nn, morkt)
    const d = v3(x, -PH / 2 + 0.02, -h + 0.03), e = v3(x, -PH / 2 + 0.02, h - 0.03), g = v3(x + s * 0.004, 0.05, 0)
    if (s > 0) f.flik(e, d, g, u, papper); else f.flik(d, e, g, u, papper)
  }
  const sid = 3, r = 0.013
  const v = varv(h + r * 0.6, PH / 2 + r * 0.6, 0.03, n)
  f.ror(v, r, sid, snore)
  f.ror(v.map((p) => v3(0, p.y, p.x)), r, sid, snore)
  const y0 = PH / 2 + 0.012, k = valj(n, 4, 6, 7)
  f.klot(0.032, n ? 1 : 0, flytt(0, y0 + 0.012, 0), snore)
  for (const a of [0.5, 0.5 + PI]) f.ror(ogla(a, 0.2, 0.06, 0.075, k, y0), r * 0.9, sid, snore)
  if (n) for (const a of [-0.7, PI - 0.9]) f.ror([v3(0, y0 + 0.01, 0), v3(cos(a) * 0.08, y0 + 0.03, sin(a) * 0.08), v3(cos(a + 0.2) * 0.17, y0, sin(a + 0.2) * 0.17)], r * 0.8, sid, snore)
  // Adresslapp på två sidor
  const lapp: Yta = { farg: 0xffffff, grov: 0.7, glod: 0.45 }
  f.bild(0.21, 0.14, RUTA.etikett, flytt(0.135, -0.085, h + 0.004, 0, 0, 0.05), lapp)
  f.bild(0.21, 0.14, RUTA.etikett, flytt(-0.135, -0.085, -h - 0.004, 0, PI, -0.04), lapp)
})
export const paketJul = (n: Niva) => klar(n, (f) => {
  const guld: Yta = { farg: 0xf3c552, grov: 0.34, metall: 0.35, glod: 0.75 }, h = PAKET / 2
  f.lada(PAKET, PH, PAKET, flytt(0, 0, 0), { farg: 0xffffff, grov: 0.42, glod: 0.5 }, 0.022, markskugga(-PH / 2, PH * 0.3, 0.3), RUTA.julpapper)
  const v = varv(h + 0.003, PH / 2 + 0.003, 0.028, n), upp = v3(1, 0, 0)
  f.ror(v, 0.05, 4, guld, { platt: 0.1, upp })
  f.ror(v.map((p) => v3(0, p.y, p.x)), 0.05, 4, guld, { platt: 0.1, upp: v3(0, 0, 1) })
  const y0 = PH / 2 + 0.012, k = valj(n, 4, 6, 7)
  f.klot(0.05, n ? 1 : 0, flytt(0, y0 + 0.025, 0), guld)
  for (let a = 0; a < 4; a += n ? 1 : 2) f.ror(ogla(a * (PI / 2) + 0.4, 0.215, 0.085, 0.1, k, y0), 0.036, 4, guld, { platt: 0.16, upp: v3(0, 0, 1) })
  if (n) for (const a of [1.2, 4.1]) f.ror([v3(0, y0 + 0.02, 0), v3(cos(a) * 0.1, y0 + 0.035, sin(a) * 0.1), v3(cos(a) * 0.2, y0 + 0.004, sin(a) * 0.2)], 0.034, 4, guld, { platt: 0.12, upp: v3(0, 1, 0) })
})

/** Den gyllene bullen står på högkant och visar snurran åt båda håll. */
export const guldbulle = (n: Niva) => klar(n, (f) => {
  const deg: Yta = { farg: 0xa9651f, grov: 0.42, metall: 0.35, glod: -0.12 }, guld: Yta = { farg: 0xf4b640, grov: 0.27, metall: 0.55, glod: -0.34 }
  f.bas = flytt(0, 0, 0, PI / 2)
  f.svarv([[0, -0.07], [0.22, -0.066], [0.31, -0.02], [0.31, 0.02], [0.22, 0.066], [0, 0.07]], valj(n, 8, 10, 13), deg)
  const N = valj(n, 15, 21, 27)
  for (const s of [1, -1]) {
    const p: Vector3[] = []
    for (let k = 0; k <= N; k++) { const t = k / N, a = t * PI * 5.4, r = 0.02 + 0.265 * t; p.push(v3(cos(a) * r, s * (0.088 - 0.055 * t ** 2.4), s * sin(a) * r)) }
    f.ror(p, (t) => 0.036 * (0.75 + 0.35 * t), 3, guld)
    if (n) { const r = slump(12); for (let k = 0; k < valj(n, 0, 2, 3); k++) { const a = r() * 6.28, q = 0.05 + r() * 0.2; f.klot(0.014, 0, flytt(cos(a) * q, s * (0.118 - 0.7 * q * q), sin(a) * q), { farg: 0xfffaf0, grov: 0.3, glod: -0.35 }) } }
  }
})
export const pepparkaka = (n: Niva) => klar(n, (f) => {
  const N = valj(n, 10, 18, 20), kant = (t: number, s: number, z: number) => { const a = t * PI * 2; return v3(0.0185 * s * 16 * sin(a) ** 3, 0.0185 * s * (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) + 0.045, z) }
  const deg: Yta = { farg: 0x9c5a22, grov: 0.62, slag: SLAG.papper, glod: -0.2 }, glasyr: Yta = { farg: 0xfffaf0, grov: 0.35, glod: -0.4 }
  for (const s of [1, -1]) {
    const nz = v3(0, 0, s), m = f.horn(v3(0, 0.02, s * 0.036), nz, METER, METER, deg), ring: number[] = [], ytter: number[] = []
    for (let k = 0; k <= N; k++) { const a = kant(k / N, 0.94, s * 0.034), b = kant(k / N, 1, s * 0.018), ut = b.clone().setZ(0).normalize(); ring.push(f.horn(a, nz, METER + a.x, METER + a.y, deg)); ytter.push(f.horn(b, ut.setZ(s * 0.7).normalize(), METER + b.x, METER + b.y, deg)) }
    for (let k = 0; k < N; k++) { if (s > 0) { f.tri(m, ring[k + 1], ring[k]); f.fyrkant(ring[k + 1], ytter[k + 1], ytter[k], ring[k]) } else { f.tri(m, ring[k], ring[k + 1]); f.fyrkant(ring[k], ytter[k], ytter[k + 1], ring[k + 1]) } }
    f.ror(Array.from({ length: N + 1 }, (_, k) => kant(k / N, 0.8, s * 0.038)), 0.013, 3, glasyr)
    if (n) for (const [x, y] of [[-0.12, 0.09], [0.12, 0.09], [0, -0.09]]) f.klot(0.021, 0, flytt(x, y, s * 0.036), glasyr)
  }
  // Kanten mellan sidorna
  const a: number[] = [], b: number[] = []
  for (let k = 0; k <= N; k++) { const p = kant(k / N, 1, 0.018), ut = p.clone().setZ(0).normalize(); a.push(f.horn(p, ut, METER, METER, deg)); b.push(f.horn(p.clone().setZ(-0.018), ut, METER, METER, deg)) }
  for (let k = 0; k < N; k++) f.fyrkant(a[k + 1], b[k + 1], b[k], a[k])
})

/** Origo i marknivå mitt under. Ögonen lyser alltid, lite bestämt. */
export const klippare = (n: Niva, jul: boolean) => klar(n, (f) => {
  const gron: Yta = { farg: 0x3f8a46, grov: 0.32 }, gradd: Yta = { farg: FARG.gradd, grov: 0.4 }, svart: Yta = { farg: 0x1c1d1e, grov: 0.7 }, seg = valj(n, 8, 11, 15)
  f.bas = flytt(0, 0, 0, 0, 0, 0, 1.18)
  f.forma = (p) => { if (p.y > 0.1) { const t = (p.y - 0.1) / 0.2; p.x *= 1 - 0.13 * t; p.z = p.z * (1 - 0.1 * t) + 0.02 * t } }
  f.lada(0.6, 0.1, 0.84, flytt(0, 0.12, 0), svart, 0.04)
  f.lada(0.56, 0.15, 0.78, flytt(0, 0.22, 0), gron, 0.055)
  f.lada(0.3, 0.07, 0.5, flytt(0, 0.31, 0.03), gradd, 0.03)
  f.forma = null
  // Stoppknapp
  f.svarv([[0.05, 0], [0.05, 0.022], [0.035, 0.034], [0, 0.036]], seg, { farg: 0xd0281c, grov: 0.25, glod: 0.4 }, flytt(0, 0.336, 0.16))
  if (n) for (const s of [-1, 1]) f.lada(0.03, 0.012, 0.42, flytt(s * 0.205, 0.297, 0.04), gradd, 0.004)
  const hjul = (x: number, z: number, r: number, b: number) => f.svarv([[0, -b / 2], [r * 0.86, -b / 2], [r, -b * 0.28], [r, b * 0.28], [r * 0.86, b / 2], [0, b / 2]], seg, svart, flytt(x, r, z, 0, 0, PI / 2))
  for (const s of [-1, 1]) {
    hjul(s * 0.3, 0.22, 0.15, 0.09)
    f.svarv([[0, 0], [0.075, 0], [0.06, 0.02], [0, 0.026]], seg, gradd, flytt(s * 0.343, 0.15, 0.22, 0, 0, -s * PI / 2))
    if (n) hjul(s * 0.17, -0.36, 0.06, 0.05)
    // Ögon med tunga ögonlock
    const o = flytt(s * 0.125, 0.225, -0.385, -PI / 2 + 0.2, 0, 0)
    f.svarv([[0.075, -0.01], [0.075, 0.012], [0.056, 0.02]], seg, svart, o)
    f.svarv([[0.056, 0.016], [0.045, 0.027], [0, 0.031]], seg, { farg: 0xfff1c4, grov: 0.2, glod: -3.2 }, o)
    f.svarv([[0.026, 0.024], [0.021, 0.034], [0, 0.036]], valj(n, 6, 8, 12), { farg: 0x0e0f10, grov: 0.15 }, flytt(s * 0.112, 0.228, -0.388, -PI / 2 + 0.2, 0, 0))
    f.lada(0.19, 0.045, 0.05, flytt(s * 0.125, 0.29, -0.395, 0.25, 0, s * 0.34), gron, 0.012)
  }
  if (!jul) {
    // Antenn med vimpel
    f.ror([v3(0.18, 0.28, 0.32), v3(0.185, 0.5, 0.33), v3(0.18, 0.7, 0.36)], 0.007, 4, svart)
    const fl: Yta = { farg: FARG.orange, grov: 0.7 }
    for (const s of [1, -1]) { const a = v3(0.18, 0.7, 0.355), b = v3(0.182, 0.56, 0.335), c = v3(0.2, 0.62, 0.56), nn = v3(s, 0, 0); if (s > 0) f.flik(a, c, b, nn, fl); else f.flik(a, b, c, nn, fl) }
  } else {
    const luva: Yta = { farg: 0xb5201d, grov: 0.85, slag: SLAG.papper, glod: 0.25 }, vit: Yta = { farg: 0xf7f2ea, grov: 0.95, slag: SLAG.papper, glod: 0.2 }
    const p = [v3(0, 0.33, 0), v3(0, 0.42, 0.01), v3(0.005, 0.52, 0.04), v3(0.02, 0.6, 0.11), v3(0.05, 0.6, 0.2), v3(0.07, 0.53, 0.26)]
    f.ror(p, (t) => 0.165 * (1 - t) ** 0.8 + 0.018, seg, luva, { upp: v3(0, 0, 1) })
    f.svarv([[0.13, -0.035], [0.185, -0.03], [0.2, 0], [0.185, 0.03], [0.14, 0.035]], seg, vit, flytt(0, 0.355, 0))
    f.klot(0.05, n ? 1 : 0, flytt(0.075, 0.5, 0.275), vit)
  }
})

const bula = (fro: number, styrka: number) => { const r = slump(fro), k = Array.from({ length: 5 }, () => [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, r() * 6, 1.5 + r() * 2.2]); return (p: Vector3) => { let s = 0; for (const [x, y, z, f, q] of k) s += sin((p.x * x + p.y * y + p.z * z) * q * 2 + f); p.multiplyScalar(1 + (s / 5) * styrka) } }
export const SNO = 0xe9f0fa
/** Kastas framåt, så knuten sitter bakåt (+z). */
export const vattenballong = (n: Niva) => klar(n, (f) => {
  const y: Yta = { farg: 0x2d9be0, grov: 0.07, glod: -0.12 }
  f.klot(0.25, valj(n, 2, 3, 4), flytt(0, 0, 0), y, (p) => { const t = Math.max(0, p.z); p.x *= 1 - 0.3 * t * t; p.y *= 1 - 0.3 * t * t; p.z *= 1 + 0.32 * t * t }, (_x, yy, _z, c) => { c.offsetHSL(0, 0, yy * 0.55) })
  f.svarv([[0.014, 0], [0.018, 0.02], [0.045, 0.055], [0.04, 0.06], [0, 0.03]], valj(n, 5, 8, 10), y, flytt(0, 0, 0.325, PI / 2))
})
export const snoboll = (n: Niva) => klar(n, (f) => f.klot(0.23, valj(n, 1, 2, 3), flytt(0, 0, 0), { farg: SNO, grov: 0.9, slag: SLAG.papper, glod: 0.12 }, bula(3, 0.09)))

// --- Lösa saker ----------------------------------------------------------------------------------

/** Höjden från marken till origo när saken står. */
export const HALVHOJD = { kon: 0.34, kartong: 0.24, boll: 0.3, sopkarl: 0.53, snogubbe: 0.8 } as const

export const kon = (n: Niva) => klar(n, (f) => {
  const orange: Yta = { farg: FARG.orange, grov: 0.55, glod: 0.16 }, vit: Yta = { farg: 0xf6f4ee, grov: 0.35, glod: 0.5 }, h = HALVHOJD.kon
  f.bas = flytt(0, -h, 0)
  f.lada(0.44, 0.05, 0.44, flytt(0, 0.025, 0), { farg: 0x2b2725, grov: 0.85 }, 0.014)
  const r = (y: number) => 0.152 - 0.12 * ((y - 0.05) / 0.63), hy = [0.05, 0.075, 0.2, 0.31, 0.4, 0.49, 0.67], p = hy.map((y, k): [number, number] => [k === 0 ? 0.185 : r(y), y])
  p.push([0, 0.66])
  f.svarv(n ? p : p.slice(1), valj(n, 6, 9, 11), (q) => { const k = n ? q : q + 1; return k === 2 || k === 4 ? vit : k > 5 ? { ...orange, farg: 0x5a2009 } : orange }, undefined, 0.7, markskugga(0.04, 0.3, 0.3))
})
export const kartong = (n: Niva) => klar(n, (f) => {
  const k: Yta = { farg: FARG.kraft, grov: 0.85, slag: SLAG.papper }, tejp: Yta = { farg: 0xc9a066, grov: 0.3 }, h = HALVHOJD.kartong, skugga = markskugga(-h, 0, 0.35)
  f.lada(0.66, 0.46, 0.5, flytt(0, -0.01, 0), k, 0.006, skugga)
  f.enkel = true // flikar och tejp är för tunna för att fasas
  f.lada(0.655, 0.005, 0.247, flytt(0, 0.226, 0.124, -0.05), k, 0.002); f.lada(0.655, 0.005, 0.247, flytt(0, 0.226, -0.124, 0.05), k, 0.002)
  f.lada(0.67, 0.006, 0.06, flytt(0, 0.2335, 0), tejp, 0.002)
  for (const s of [-1, 1]) {
    f.lada(0.004, 0.09, 0.06, flytt(s * 0.332, 0.185, 0), tejp, 0.001)
    if (n || s > 0) f.bild(0.5, 0.36, RUTA.kartongA, flytt(0, -0.02, s * 0.2535, 0, s > 0 ? 0 : PI), { farg: 0xffffff, grov: 0.85 })
    f.bild(0.38, 0.31, RUTA.kartongB, flytt(s * 0.3335, -0.04, 0, 0, (s * PI) / 2), { farg: 0xffffff, grov: 0.85 })
  }
})
export const boll = (n: Niva) => klar(n, (f) => {
  const R = HALVHOJD.boll, farger = [0xd6382a, 0xf8f3e4, 0x2a78b8, 0xf3b92f, 0xf8f3e4, 0x2f8a55], h = valj(n, 6, 8, 11), b = valj(n, 1, 2, 3)
  farger.forEach((farg, q) => {
    const id: number[][] = []
    for (let j = 0; j <= h; j++) { const v = (j / h) * PI, rad: number[] = []; for (let i = 0; i <= b; i++) { const a = ((q + i / b) / 6) * PI * 2, nn = v3(sin(v) * sin(a), cos(v), sin(v) * cos(a)); rad.push(f.horn(nn.clone().multiplyScalar(R), nn, METER + i * 0.1, METER + j * 0.1, { farg, grov: 0.3, glod: 0.12 })) } id.push(rad) }
    for (let j = 0; j < h; j++) for (let i = 0; i < b; i++) { if (j) f.tri(id[j][i], id[j + 1][i], id[j][i + 1]); if (j < h - 1) f.tri(id[j][i + 1], id[j + 1][i], id[j + 1][i + 1]) }
  })
  for (const s of [1, -1]) f.svarv([[0.055, R - 0.004], [0.05, R + 0.003], [0, R + 0.004]], valj(n, 6, 10, 14), { farg: 0xf8f3e4, grov: 0.3 }, s > 0 ? new Matrix4() : flytt(0, 0, 0, PI))
})
export const sopkarl = (n: Niva) => klar(n, (f) => {
  const gron: Yta = { farg: 0x2c4b3a, grov: 0.5 }, lock: Yta = { farg: 0x8a5a2c, grov: 0.45 }, svart: Yta = { farg: 0x1b1c1c, grov: 0.8 }, seg = valj(n, 6, 10, 14), h = HALVHOJD.sopkarl
  f.bas = flytt(0, -h, 0)
  f.forma = (p) => { const t = Math.min(1, p.y / 0.95); p.x *= 0.8 + 0.2 * t; p.z = p.z * (0.76 + 0.24 * t) + (1 - t) * 0.03 }
  f.lada(0.5, 0.9, 0.6, flytt(0, 0.5, 0), gron, 0.035, markskugga(0, 0.5, 0.4))
  f.lada(0.55, 0.05, 0.65, flytt(0, 0.93, 0), gron, 0.018)
  if (n) for (const x of [-0.13, 0.13]) f.lada(0.03, 0.6, 0.02, flytt(x, 0.52, 0.303), gron, 0.008)
  f.forma = null
  f.lada(0.57, 0.05, 0.62, flytt(0, 0.985, -0.03, -0.05), lock, 0.02)
  f.lada(0.44, 0.03, 0.46, flytt(0, 1.012, -0.04, -0.05), lock, 0.014)
  f.ror([v3(-0.21, 0.95, 0.31), v3(-0.21, 0.985, 0.385), v3(0.21, 0.985, 0.385), v3(0.21, 0.95, 0.31)], 0.016, valj(n, 4, 4, 6), svart)
  for (const s of [-1, 1]) f.svarv([[0, -0.03], [0.09, -0.03], [0.105, -0.018], [0.105, 0.018], [0.09, 0.03], [0, 0.03]], seg, svart, flytt(s * 0.2, 0.105, 0.25, 0, 0, PI / 2))
  f.bild(0.28, 0.2, RUTA.klister, flytt(0, 0.62, -0.293, 0.075, PI), { farg: 0xffffff, grov: 0.4 })
})
const gubbe = (f: Form, n: Niva, armar: readonly number[]) => {
  const s: Yta = { farg: SNO, grov: 0.9, slag: SLAG.papper }, kol: Yta = { farg: 0x17181b, grov: 0.55 }, kvist: Yta = { farg: 0x4a3222, grov: 0.9, slag: SLAG.tra }, d = valj(n, 1, 3, 3), k = 0, h = HALVHOJD.snogubbe
  f.bas = flytt(0, -h, 0)
  f.klot(0.47, d, flytt(0, 0.4, 0), s, bula(1, 0.05), markskugga(0, 0.5, 0.3)); f.klot(0.35, n ? 2 : 1, flytt(0.01, 0.98, 0), s, bula(2, 0.05), markskugga(0.66, 0.95, 0.25)); f.klot(0.25, n ? 2 : 1, flytt(0, 1.42, 0), s, bula(5, 0.04), markskugga(1.2, 1.4, 0.2))
  // Ansiktet tittar mot -z
  for (const x of [-0.085, 0.085]) f.klot(0.033, k, flytt(x, 1.49, -0.228), kol)
  if (n) for (let q = 0; q < 5; q++) { const a = (q - 2) * 0.32; f.klot(0.018, k, flytt(sin(a) * 0.13, 1.335 + (1 - cos(a)) * 0.16, -0.225 + Math.abs(a) * 0.03), kol) }
  for (const [y, z] of [[1.13, -0.31], [0.98, -0.355], [0.83, -0.33]]) f.klot(0.03, k, flytt(0.01, y, z), kol)
  f.svarv([[0, 0], [0.036, 0.004], [0.032, 0.07], [0.018, 0.17], [0, 0.23]], valj(n, 5, 7, 9), { farg: 0xe8761f, grov: 0.6 }, flytt(0, 1.42, -0.225, -PI / 2 - 0.08))
  for (const q of armar) {
    const b = (x: number, y: number, z: number) => v3(q * x, y, z)
    f.ror([b(0.3, 1.02, 0), b(0.5, 1.14, -0.05), b(0.72, 1.32 + q * 0.06, -0.09)], (t) => 0.02 * (1 - t * 0.55), valj(n, 3, 4, 5), kvist)
    if (n) for (const [y, z] of [[1.42, -0.16], [1.36, 0.02]]) f.ror([b(0.62, 1.24 + q * 0.04, -0.075), b(0.76, y + q * 0.06, z)], 0.009, 3, kvist)
  }
  const halsduk: Yta = { farg: 0xb5201d, grov: 0.95, slag: SLAG.papper }, N = valj(n, 8, 12, 16)
  f.ror(Array.from({ length: N + 1 }, (_, q) => { const a = (q / N) * PI * 2; return v3(sin(a) * 0.235, 1.235 + cos(a) * 0.018, cos(a) * 0.235) }), 0.06, valj(n, 4, 6, 7), halsduk, { platt: 1.25 })
  f.lada(0.11, 0.36, 0.035, flytt(0.13, 1.05, -0.34, -0.12, -0.2, 0.12), halsduk, 0.012)
  if (n) f.lada(0.112, 0.05, 0.037, flytt(0.148, 0.93, -0.352, -0.12, -0.2, 0.12), { ...halsduk, farg: FARG.gradd }, 0.012)
}
const hattform = (f: Form, n: Niva) => {
  const filt: Yta = { farg: 0x25262c, grov: 0.85, slag: SLAG.papper }, seg = valj(n, 7, 14, 18)
  f.svarv([[0, -0.012], [0.25, -0.012], [0.262, 0], [0.25, 0.012], [0.165, 0.016]], seg, filt)
  f.svarv([[0.162, 0.014], [0.162, 0.07]], seg, { farg: 0xb5201d, grov: 0.8 })
  f.svarv([[0.158, 0.07], [0.168, 0.25], [0.155, 0.268], [0, 0.262]], seg, filt)
}
/** Utan hatt. Hatten är en egen form så att den kan flyga för sig: origo i brättets mitt, 1,63 m över marken. */
export const snogubbe = (n: Niva) => klar(n, (f) => gubbe(f, n, [-1, 1]))
export const hatt = (n: Niva) => klar(n, (f) => hattform(f, n))
/** Den som vinkar vid starten (gast.ts): med hatt men utan höger arm. Armen har origo i axeln och pekar längs x, med en vante ytterst. */
export const vinkgubbe = (n: Niva) => klar(n, (f) => { gubbe(f, n, [-1]); f.bas = flytt(0.01, 1.63 - HALVHOJD.snogubbe, 0.02, 0, 0, -0.1); hattform(f, n) })
export const vinkarm = (n: Niva) => klar(n, (f) => {
  const vante: Yta = { farg: 0xb5201d, grov: 0.95, slag: SLAG.papper }
  f.ror([v3(-0.1, -0.03, 0), v3(0.2, 0.06, 0), v3(0.46, 0.06, -0.02)], (t) => 0.024 * (1 - t * 0.45), valj(n, 3, 5, 6), { farg: 0x4a3222, grov: 0.9, slag: SLAG.tra })
  f.klot(0.1, valj(n, 1, 2, 3), flytt(0.55, 0.065, -0.02), vante, (p) => { p.z *= 0.6 })
  f.klot(0.042, n ? 1 : 0, flytt(0.5, 0.165, -0.02), vante)
  f.svarv([[0.05, -0.03], [0.075, -0.025], [0.075, 0.025], [0.05, 0.03]], valj(n, 6, 9, 12), { ...vante, farg: FARG.gradd }, flytt(0.45, 0.062, -0.02, 0, 0, PI / 2))
})
export const snobit = (n: Niva) => klar(n, (f) => f.klot(1, n ? 1 : 0, flytt(0, 0, 0), { farg: SNO, grov: 0.9, slag: SLAG.papper }, bula(9, 0.2)))

/** Halmbal, längs x. Origo i marknivå. Fjärde färgtalet: 0 = strå, 1 = slät färg. */
export const BAL = { l: 0.98, h: 0.39, d: 0.56 }
export const halmbal = (n: Niva, stran: number) => klar(n, (f) => {
  const { l, h, d } = BAL, r = slump(88), y: Yta = { farg: 0xffffff }
  f.lada(l, h, d, flytt(0, h / 2, 0), y, 0.045, markskugga(0, 0.3, 0.5))
  // Spretande strån, mest längs kanter och kortsidor
  for (let k = 0; k < stran; k++) {
    const slag = r(), p = v3(0, 0, 0), ut = v3(0, 0, 0)
    if (slag < 0.45) { const s = r() < 0.5 ? -1 : 1; p.set(s * (l / 2 - 0.01), 0.05 + r() * (h - 0.08), (r() - 0.5) * (d - 0.06)); ut.set(s, (r() - 0.4) * 1.1, (r() - 0.5) * 1.1) }
    else { const s = r() < 0.5 ? -1 : 1, uppe = r() < 0.75; p.set((r() - 0.5) * (l - 0.1), uppe ? h - 0.02 : 0.03, s * (d / 2 - 0.02)); ut.set((r() - 0.5) * 2, uppe ? 0.7 * r() + 0.15 : 0.1, s * (0.3 + r() * 0.6)) }
    ut.normalize()
    const lang = 0.05 + r() * 0.13, sida = v3(ut.y, -ut.x, 0.4 * (r() - 0.5)).normalize().multiplyScalar(0.0045), nn = v3(0, 0.7, 0).add(ut).normalize(), topp = p.clone().addScaledVector(ut, lang)
    f.flik(p.clone().add(sida), p.clone().sub(sida), topp, nn, { farg: r() < 0.5 ? 0xe8c77c : 0xc79c4c, slag: 1 })
  }
})
