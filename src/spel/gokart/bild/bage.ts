/** Startbågen: två polkagrisrandiga stolpar på sliprar, en böjd skylt emellan och startlampor under. Allt läggs i former som byggs ihop utanför. */
import { Matrix4, type Vector3 } from 'three/webgpu'
import { slump } from '../../../varld/slump'
import { Form, METER, SLAG, flytt, markskugga, v3, type Yta } from './sakform'
import type { Niva } from './sakmodeller'
import { FARG, RUTA } from './sakyta'

const { cos, sin, PI } = Math
const BAND = 1.12, STOLPR = 0.17, UNDER = 3.35, PIL = 0.6 // skyltens höjd, stolpens radie, fri höjd vid stolpen, hur mycket skylten välver sig
export const STOLPHOJD = 4.8

/** Bågens mått i sin egen ram: x åt höger, -z i körriktningen, origo på mållinjen mitt i vägen. */
export interface Bagmatt { vanster: number; hoger: number }

function band({ vanster, hoger }: Bagmatt) {
  // Skyltens ändar går in i stolparna, så att hörnen inte sticker ut på utsidan
  const w = (vanster + hoger) / 2, mitt = (hoger - vanster) / 2, b = w - STOLPR * 0.55, R = (b * b + PIL * PIL) / (2 * PIL), vmax = Math.asin(b / R) * 0.985, cy = UNDER + PIL - R
  /** t = 0 till 1 från vänster till höger, h = meter över skyltens underkant. */
  return { w, mitt, /** Skyltens underkant vid x. */ under: (x: number) => cy + Math.sqrt(R * R - (x - mitt) ** 2), punkt: (t: number, h: number, z = 0) => { const v = (t * 2 - 1) * vmax; return v3(mitt + sin(v) * (R + h), cy + cos(v) * (R + h), z) }, ut: (t: number) => { const v = (t * 2 - 1) * vmax; return v3(sin(v), cos(v), 0) } }
}

export function bygga(f: Form, matt: Bagmatt, n: Niva) {
  const b = band(matt), N = [9, 14, 18][n], sid = [8, 12, 18][n], gradd: Yta = { farg: FARG.gradd, grov: 0.5 }, jarn: Yta = { farg: 0x2a2b2d, grov: 0.45, metall: 0.6 }, guld: Yta = { farg: 0xf0b83c, grov: 0.28, metall: 0.6, glod: 0.25 }
  // Skylten: samma bild på båda sidor, läsbar från båda håll
  const D = 0.045, [u0, v0, u1, v1] = RUTA.skylt, malad: Yta = { farg: 0xffffff, grov: 0.5, glod: 0.16 }
  for (const s of [1, -1]) {
    const nz = v3(0, 0, s), rad: [number, number][] = []
    for (let k = 0; k <= N; k++) { const t = k / N, u = s > 0 ? u0 + (u1 - u0) * t : u1 - (u1 - u0) * t; rad.push([f.horn(b.punkt(t, 0, s * D), nz, u, v0, malad), f.horn(b.punkt(t, BAND, s * D), nz, u, v1, malad)]) }
    for (let k = 0; k < N; k++) { const [a, d] = rad[k], [e, g] = rad[k + 1]; if (s > 0) f.fyrkant(a, e, g, d); else f.fyrkant(a, d, g, e) }
  }
  // Ram i överkant och underkant, smäckra lister
  for (const h of [-0.02, BAND + 0.02]) for (let k = 0; k < N; k++) {
    const p = b.punkt(k / N, h), q = b.punkt((k + 1) / N, h), m = p.clone().add(q).multiplyScalar(0.5), l = p.distanceTo(q)
    f.lada(l + 0.012, 0.075, 0.16, flytt(m.x, m.y, m.z, 0, 0, Math.atan2(q.y - p.y, q.x - p.x)), gradd, 0.014)
  }
  // Stolparna
  for (const s of [-1, 1]) {
    const x = b.mitt + s * b.w, ny = 5, segh = (STOLPHOJD - 0.32) / ny, [pu0, pv0, pu1, pv1] = RUTA.polka
    for (let k = 0; k < ny; k++) f.svarv([[STOLPR, 0], [STOLPR, segh]], sid, { farg: 0xffffff, grov: 0.38, glod: 0.1 }, flytt(x, 0.32 + k * segh, 0), 0.7, undefined, s > 0 ? [pu0, pv0, pu1, pv1] : [pu1, pv0, pu0, pv1])
    f.svarv([[0.26, 0], [0.26, 0.03], [STOLPR + 0.035, 0.05], [STOLPR + 0.03, 0.22], [STOLPR, 0.235]], sid, jarn, flytt(x, 0.24, 0))
    f.svarv([[STOLPR, 0], [STOLPR + 0.05, 0.02], [STOLPR + 0.05, 0.07], [0.07, 0.11], [0.07, 0.15]], sid, gradd, flytt(x, STOLPHOJD, 0))
    f.klot(0.17, n ? 2 : 1, flytt(x, STOLPHOJD + 0.29, 0), guld)
    // Foten: två tjärade sliprar längs vägen och en tvärs, smalt nog att stå mellan asfalten och en mur
    const slip: Yta = { farg: FARG.sliper, grov: 0.92, slag: SLAG.tra }, sk = markskugga(0, 0.12, 0.4)
    for (const q of [-0.145, 0.145]) f.lada(0.25, 0.3, 1.24, flytt(x + q, -0.01, 0, 0, q * 0.1), slip, 0.02, sk)
    f.lada(0.6, 0.11, 0.3, flytt(x, 0.19, 0, 0, 0.03), { ...slip, farg: 0x4a392c }, 0.02)
    if (n) for (const z of [-0.42, 0.42]) for (const q of [-0.145, 0.145]) f.svarv([[0.03, 0], [0.03, 0.022], [0.012, 0.03], [0, 0.03]], 6, jarn, flytt(x + q, 0.14, z))
    // Svängd konsol från stolpen upp till skyltens underkant
    const kons: Vector3[] = [], K = n ? 8 : 4, r = 0.8, uppe = b.under(x - s * (STOLPR + r)) - 0.05
    for (let k = 0; k <= K; k++) { const a = (k / K) * (PI / 2); kons.push(v3(x - s * (STOLPR - 0.02 + r - cos(a) * r), uppe - r + sin(a) * r, 0)) }
    f.ror(kons, 0.05, 4, gradd, { platt: 0.8, upp: v3(0, 0, 1) })
  }
  // Startlamporna: svart låda i två kedjor, skärmar över glasen. Syns för den som står på startplattan (+z).
  const y0 = UNDER + PIL - 0.62, x0 = b.mitt
  f.lada(1.62, 0.5, 0.2, flytt(x0, y0, 0), { farg: 0x20252b, grov: 0.5 }, 0.05)
  f.lada(1.7, 0.045, 0.27, flytt(x0, y0 + 0.265, 0), gradd, 0.012)
  for (const s of [-1, 1]) f.ror([v3(x0 + s * 0.62, y0 + 0.26, 0), v3(x0 + s * 0.62, UNDER + PIL, 0)], 0.014, 4, jarn)
  for (let k = 0; k < 3; k++) {
    const m = flytt(x0 + (k - 1) * 0.5, y0 - 0.01, 0.1, PI / 2)
    f.svarv([[0.2, 0], [0.2, 0.03], [0.165, 0.035], [0.16, 0.01]], sid, gradd, m)
    f.svarv([[0.16, 0.012], [0.12, 0.05], [0.05, 0.068], [0, 0.07]], sid, { farg: 0x4a1410, grov: 0.12, glod: 10 + k }, m)
    // Skärm: halvt rör
    const S = [6, 8, 12][n], rad: number[][] = []
    for (let q = 0; q <= S; q++) { const a = -PI * 0.08 + (q / S) * PI * 1.16, c = cos(a), d = sin(a), p = v3(x0 + (k - 1) * 0.5 + c * 0.195, y0 - 0.01 + d * 0.195, 0.1), ut = v3(c, d, 0), inne = v3(-c, -d, 0), l = 0.2 * Math.min(1, 0.35 + 0.8 * Math.max(0, d)); const y: Yta = { farg: 0x20252b, grov: 0.55 }; rad.push([f.horn(p, ut, METER, METER, y), f.horn(p.clone().setZ(0.1 + l), ut, METER, METER, y), f.horn(p, inne, METER, METER, y), f.horn(p.clone().setZ(0.1 + l), inne, METER, METER, y)]) }
    for (let q = 0; q < S; q++) { const [a, c, d, e] = rad[q], [a2, c2, d2, e2] = rad[q + 1]; f.fyrkant(a, c, c2, a2); f.fyrkant(d, d2, e2, e) }
  }
  if (n) for (const s of [-1, 1]) f.lada(0.05, 0.34, 0.07, flytt(b.mitt + s * (b.w - 0.02), UNDER + 0.6, 0), jarn, 0.01)
}

export interface Punktlampa { p: Vector3; r: number; /** Hör till skyltens rad, som lyser även på dagen. */ rad: boolean }

/** Glödlampor längs skylten, och slingan i granriset (som syns i julläget). */
export function lampor(matt: Bagmatt, n: Niva): Punktlampa[] {
  const b = band(matt), ut: Punktlampa[] = [], N = 17, r = slump(41)
  for (const h of [-0.09, BAND + 0.09]) for (let k = 0; k < N; k++) ut.push({ p: b.punkt((k + 0.5) / N, h), r: 0.046, rad: true })
  for (const vag of ris(matt)) langs(vag, n ? 0.27 : 0.5, (p) => ut.push({ p: p.clone().add(v3((r() - 0.5) * 0.12, (r() - 0.5) * 0.1, (r() < 0.5 ? -1 : 1) * 0.1)), r: 0.027, rad: false }))
  return ut
}

/** Granrisets banor: fyra bågar under skylten och en spiral runt varje stolpe. */
function ris(matt: Bagmatt) {
  const b = band(matt), ut: Vector3[][] = [], Q = 4
  for (let q = 0; q < Q; q++) { const p: Vector3[] = []; for (let k = 0; k <= 12; k++) { const t = k / 12; p.push(b.punkt(0.03 + ((q + t) / Q) * 0.94, -0.1 - 0.3 * 4 * t * (1 - t) * (q === 1 || q === 2 ? 0.6 : 1), 0)) } ut.push(p) }
  for (const s of [-1, 1]) { const p: Vector3[] = []; for (let k = 0; k <= 44; k++) { const t = k / 44, a = t * PI * 2 * 3.2; p.push(v3(b.mitt + s * b.w + cos(a) * (STOLPR + 0.05), 0.75 + t * (UNDER - 0.85), sin(a) * (STOLPR + 0.05) * s)) } ut.push(p) }
  return ut
}
function langs(p: readonly Vector3[], steg: number, gor: (p: Vector3, d: Vector3) => void) {
  let kvar = 0
  const q = v3(0, 0, 0), d = v3(0, 0, 0)
  for (let k = 1; k < p.length; k++) { d.subVectors(p[k], p[k - 1]); const l = d.length(); d.normalize(); for (; kvar < l; kvar += steg) gor(q.copy(p[k - 1]).addScaledVector(d, kvar), d); kvar -= l }
}

/** Granris: korta barr runt banorna, och två röda rosetter. */
export function granris(f: Form, matt: Bagmatt, n: Niva) {
  const r = slump(77), steg = [0.21, 0.044, 0.038][n], lang = [0.25, 0.15, 0.14][n], tjock = [0.05, 0.018, 0.014][n], a = v3(0, 0, 0), s = v3(0, 0, 0), t = v3(0, 0, 0), nn = v3(0, 0, 0)
  for (const vag of ris(matt)) langs(vag, steg, (p, d) => {
    for (let k = 0; k < 3; k++) {
      s.set(r() - 0.5, r() - 0.5, r() - 0.5); s.addScaledVector(d, -s.dot(d)).normalize()
      nn.copy(s); t.copy(s).multiplyScalar(0.8).addScaledVector(d, 0.35 + r() * 0.6).normalize()
      a.crossVectors(d, s).normalize().multiplyScalar(tjock * (0.7 + r() * 0.6))
      const topp = p.clone().addScaledVector(t, lang * (0.6 + r() * 0.6)), g = r()
      f.flik(p.clone().add(a), p.clone().sub(a), topp, nn, { farg: g < 0.3 ? 0x35582f : g < 0.8 ? 0x24452a : 0x4a6b38, grov: 0.75 })
    }
  })
  // På låg nivå räcker glöden runt lamporna
  if (n) for (const l of lampor(matt, n)) if (!l.rad) f.klot(l.r, 0, flytt(l.p.x, l.p.y, l.p.z), { farg: 0xffa84c, grov: 0.2, glod: 8.9 })
  // Rosetterna där skylten möter stolparna
  const O = n ? 9 : 5, b = band(matt), band_: Yta = { farg: 0xc0261f, grov: 0.45, glod: 0.35 }
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    f.bas = new Matrix4().makeTranslation(b.mitt + x * b.w, UNDER + 0.02, z * 0.24)
    f.klot(0.06, n ? 1 : 0, flytt(0, 0, 0), band_)
    for (const q of [-1, 1]) {
      const o: Vector3[] = []
      for (let k = 0; k <= O; k++) { const w = (k / O) * PI * 2; o.push(v3(q * 0.3 * (1 - cos(w)) / 2, 0.05 + 0.11 * sin(w) + 0.05 * (1 - cos(w)) / 2, z * 0.03 * sin(w / 2))) }
      f.ror(o, 0.05, 4, band_, { platt: 0.14, upp: v3(0, 1, 0.01) })
      f.ror([v3(q * 0.02, -0.02, 0), v3(q * 0.1, -0.2, z * 0.02), v3(q * 0.13, -0.42, 0)], 0.048, 4, band_, { platt: 0.12, upp: v3(0, 0, 1) })
    }
  }
  f.bas = new Matrix4()
}
