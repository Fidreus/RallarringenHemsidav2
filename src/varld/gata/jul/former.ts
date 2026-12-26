// Gatans egna julsaker: ljusrenar, tomtenissar, snölyktor, ljusträd, en röd brevlåda och en enkel krans. Snögubbe, spark, halmbock, lyktor och marschaller kommer ur jul/figurer.ts.
import { CatmullRomCurve3, Matrix4, SphereGeometry, Vector3 } from 'three/webgpu'
import type { Kort } from '../../jul/barr'
import type { Samling } from '../../jul/figurer'
import { blanda, flytt, v3, type Yta } from '../../jul/bygge'
import type { Ljus } from './lampor'

const kurva = (p: Vector3[], n: number, sluten = false) => new CatmullRomCurve3(p, sluten, 'centripetal').getPoints(n)
const TRAD: Yta = { farg: 0xb9b4a8, grov: 0.4, metall: 0.5, glod: 0.05 }

/** Ren av ståltråd med ljusslinga: två likadana sidor, ihopsatta med tvärstag. Nosen mot +z. betar = huvudet mot marken. */
export function ljusren(s: Samling, lampor: Ljus[], x: number, y: number, z: number, vrid: number, h: number, betar = false, glest = 1) {
  const M = new Matrix4().makeScale(h, h, h).premultiply(flytt(x, y, z, 0, vrid)), P = (a: number, b: number, c: number) => v3(a, b, c).applyMatrix4(M), r = s.rnd
  const drag = (pkt: [number, number, number][], n0: number, tat0 = 0.055, sluten = false) => {
    const tat = tat0 * glest, n = Math.max(1, Math.round(n0 / glest)), c = kurva(pkt.map((p) => P(...p)), n, sluten), fin = kurva(pkt.map((p) => P(...p)), 60, sluten)
    s.saker.ror(c, 0.0042, glest > 1 ? 3 : 4, TRAD)
    let kvar = tat * r()
    for (let k = 1; k < fin.length; k++) { kvar -= fin[k].distanceTo(fin[k - 1]); if (kvar < 0) { kvar += tat; lampor.push({ p: fin[k], d: v3(r() - 0.5, r() - 0.3, r() - 0.5).normalize(), r: 0.0055, l: 0.013, styrka: 0.85 + r() * 0.3, sockel: 1, glod: 0.046 * Math.sqrt(glest), takt: r() < 0.12 ? 2 : 0 }) } }
  }
  const hals: [number, number, number][] = betar ? [[0, 0.66, 0.34], [0, 0.5, 0.5], [0, 0.28, 0.6]] : [[0, 0.72, 0.3], [0, 0.88, 0.42], [0, 1.02, 0.5]]
  for (const e of [-1, 1]) {
    const w = e * 0.095
    // Bålen i ett svep: rygg, bringa, buk och lår
    drag([[w * 0.7, 0.71, -0.34], [w, 0.73, -0.1], [w, 0.74, 0.16], [w * 0.8, 0.73, 0.33], [w * 0.8, 0.55, 0.38], [w, 0.47, 0.22], [w, 0.5, 0], [w, 0.52, -0.2], [w * 0.9, 0.58, -0.36]], 16, 0.055, true)
    // Ben med knä och klöv, framåt och bakåt i steget
    for (const [zz, dz, kn] of [[0.3, e * 0.05, 0.02], [-0.3, -e * 0.06, -0.055]] as const) drag([[w * 0.9, 0.55, zz - 0.045], [w * 0.95, 0.3, zz + kn + dz * 0.5], [w, 0.02, zz + dz], [w, 0.02, zz + dz + 0.05], [w * 0.95, 0.31, zz + kn + dz * 0.5 + 0.04], [w * 0.9, 0.53, zz + 0.07]], 10)
    // Hals och kinder
    drag([[w * 0.6, hals[0][1] + 0.02, hals[0][2] - 0.04], [w * 0.4, hals[1][1] + 0.02, hals[1][2] - 0.06], [w * 0.35, hals[2][1] + 0.03, hals[2][2] - 0.07]], 6)
    drag([[w * 0.6, hals[0][1] - 0.17, hals[0][2] + 0.06], [w * 0.4, hals[1][1] - 0.08, hals[1][2] + 0.05], [w * 0.35, hals[2][1] - 0.05, hals[2][2] + 0.0]], 6)
    const [, hy, hz] = hals[2], ned = betar ? -0.75 : -0.3, H = (a: number, b: number, c: number): [number, number, number] => { const q = Math.cos(ned), t = Math.sin(ned); return [a, hy + b * q + c * t, hz + c * q - b * t] }
    drag([H(w * 0.35, 0.05, -0.08), H(w * 0.4, 0.06, 0.05), H(w * 0.22, 0.02, 0.2), H(w * 0.2, -0.04, 0.2), H(w * 0.36, -0.06, 0.02), H(w * 0.35, -0.04, -0.07)], 10, 0.05, true)
    // Horn med tre taggar, och öra
    drag([H(w * 0.25, 0.06, -0.04), H(w * 1.2, 0.2, -0.13), H(w * 1.9, 0.38, -0.12), H(w * 1.7, 0.54, 0)], 8, 0.05)
    for (const [a, b] of [[[w * 1.2, 0.2, -0.13], [w * 1.25, 0.3, 0.0]], [[w * 1.75, 0.34, -0.13], [w * 2.6, 0.45, -0.18]], [[w * 1.86, 0.43, -0.09], [w * 1.2, 0.55, -0.12]]] as [[number, number, number], [number, number, number]][]) drag([H(...a), H(...b)], 1, 0.045)
    drag([H(w * 0.4, 0.05, -0.05), H(w * 1.3, 0.07, -0.09)], 1, 0.05)
  }
  for (const [a, b] of [[0.73, -0.1], [0.74, 0.16], [0.47, 0.22], [0.52, -0.2], [0.58, -0.36], [0.55, 0.38]]) s.saker.ror([P(-0.095, a, b), P(0.095, a, b)], 0.0035, 3, TRAD)
  drag([[0, 0.7, -0.35], [0, 0.72, -0.43], [0, 0.62, -0.45]], 4, 0.05)
}

/** Tomtenisse av filt: hög mössa ner till näsan, skägg, kolt och lykta. Ansiktet mot +z. h = höjd med mössa. */
export function nisse(s: Samling, x: number, y: number, z: number, vrid: number, h: number, farg = 0x9c1512, grov = false, kolt = 0x7d7a74) {
  const M = new Matrix4().makeScale(h, h, h).premultiply(flytt(x, y, z, 0, vrid)), P = (a: number, b: number, c: number) => v3(a, b, c).applyMatrix4(M), b = s.saker, r = s.rnd, noll = v3(0, 0, 0)
  const filt: Yta = { farg, grov: 0.97 }, gra: Yta = { farg: kolt, grov: 0.97 }, ull: Yta = { farg: 0xe9e5da, grov: 1, ton: 0.08 }, hud: Yta = { farg: 0xd59a78, grov: 0.7 }
  b.nisse = true
  b.svarv(noll, [[0.15, 0.02], [0.185, 0.03], [0.175, 0.14], [0.14, 0.3], [0.1, 0.42], [0.06, 0.47]], 18, gra, M)
  for (const e of [-1, 1]) {
    b.klot(P(e * 0.075, 0.028, 0.115), 0.062 * h, { farg: 0x2a211b, grov: 0.8 }, 2, [0.85, 0.7, 1.25])
    b.ror(kurva([P(e * 0.1, 0.38, 0.0), P(e * 0.185, 0.29, 0.05), P(e * 0.13, 0.2, 0.15)], 6), (t) => blanda(0.045, 0.04, t) * h, 8, gra); b.klot(P(e * 0.125, 0.19, 0.16), 0.036 * h, filt, 1)
  }
  // Skägget i lockar som smalnar av nedåt
  const lockar = grov ? 7 : 15
  for (let k = 0; k < lockar; k++) { const a = (k / (lockar - 1) - 0.5) * 2, l = 0.2 * (1 - a * a * 0.55) + r() * 0.03; b.ror(kurva([P(a * 0.085, 0.45, 0.075 + 0.03 * (1 - a * a)), P(a * 0.09, 0.4 - l * 0.4, 0.135 + 0.02 * (1 - a * a)), P(a * 0.05 + (r() - 0.5) * 0.02, 0.43 - l, 0.15)], 5), (t) => blanda(grov ? 0.05 : 0.028, 0.006, t ** 1.6) * h, grov ? 4 : 5, ull, { lock: true }) }
  for (const e of [-1, 1]) b.ror(kurva([P(e * 0.01, 0.435, 0.125), P(e * 0.05, 0.42, 0.14), P(e * 0.095, 0.4, 0.115)], 5), (t) => blanda(0.02, 0.008, t) * h, 5, ull, { lock: true })
  b.klot(P(0, 0.455, 0.135), 0.03 * h, hud, 2)
  // Mössan: uppvikt kant och en topp som faller åt sidan
  b.svarv(noll, [[0.118, 0.45], [0.134, 0.455], [0.136, 0.5], [0.122, 0.505]], 18, { farg: 0xd9d2c4, grov: 1 }, M)
  b.ror(kurva([P(0, 0.49, 0), P(0, 0.66, -0.01), P(0.015, 0.82, -0.02), P(0.06, 0.93, -0.03), P(0.12, 0.965, -0.03), P(0.17, 0.93, -0.025)], 12), (t) => blanda(0.125, 0.012, t ** 0.75) * h, 14, filt, { lock: true })
  b.klot(P(0.178, 0.915, -0.025), 0.026 * h, { farg: 0xe9e5da, grov: 1 }, 1)
  b.klot(P(0.085, 0.962, -0.03), 0.045 * h, { farg: 0xe6ebf2, grov: 0.9 }, 1, [1, 0.4, 0.8]) // snön ligger i samma nät, så att den försvinner med mössan
  b.nisse = false
}

/** Dörrkrans för den lägsta nivån: samma mått som krans i jul/figurer.ts, men få och breda kvistar, en rosett och några lingon. */
export function enkelkrans(s: Samling, M: Matrix4, R: number): Kort[] {
  const r = s.rnd, rod: Yta = { farg: 0xa80f14, grov: 0.42 }, P = (a: number, b: number, c: number) => v3(a, b, c).applyMatrix4(M)
  for (const e of [-1, 1]) {
    s.saker.ror(kurva([P(0, -R, 0.06), P(e * 0.055, -R + 0.045, 0.07), P(e * 0.1, -R + 0.005, 0.065), P(e * 0.05, -R - 0.025, 0.07), P(0, -R, 0.062)], 6), 0.017, 4, rod, { platt: 0.12, upp: v3(0, 0, 1).transformDirection(M) })
    s.saker.ror([P(0, -R, 0.06), P(e * 0.03, -R - 0.07, 0.06), P(e * 0.05, -R - 0.14, 0.05)], 0.016, 4, rod, { platt: 0.12, upp: v3(0, 0, 1).transformDirection(M) })
  }
  for (let k = 0; k < 8; k++) { const a = 0.35 + k * 0.76; if (Math.abs(a - 4.71) > 0.4) s.saker.klot(P(Math.cos(a) * R, Math.sin(a) * R, 0.055), 0.011, { farg: 0x9e1010, grov: 0.25 }, 0) }
  return Array.from({ length: 84 }, (_, k): Kort => {
    const a = (k / 84) * 6.2832 * 3 + r() * 0.3, q = r() * 6.28, p = P(Math.cos(a) * (R + Math.cos(q) * 0.022), Math.sin(a) * (R + Math.cos(q) * 0.022), Math.max(-0.01, Math.sin(q) * 0.022))
    const d = v3(-Math.sin(a) + Math.cos(a) * Math.cos(q) * 0.4, Math.cos(a) + Math.sin(a) * Math.cos(q) * 0.4, 0.15 + Math.max(0, Math.sin(q)) * 0.3).transformDirection(M), n = v3(0, 0, 1).transformDirection(M); n.addScaledVector(d, -n.dot(d)).normalize()
    return { p: [p.x, p.y, p.z], d: [d.x, d.y, d.z], n: [n.x, n.y, n.z], l: 0.12 + r() * 0.05, slag: 3 + (k % 2), boj: 0, ljus: 0.55 + r() * 0.45, sno: 0, ton: 0.95 + r() * 0.5, ut: [0, 0] }
  })
}

/** Snölykta: pyramid av snöbollar kring ett ljus. Skenet inifrån räknas ut av den som bygger ihop snön. */
export function snolykta(s: Samling, x: number, y: number, z: number, storlek = 1, grov = false) {
  const r = s.rnd, q = 0.082 * storlek
  let y0 = y + q * 0.72, v = r() * 6
  for (const n of [9, 8, 6, 4, 1]) {
    const R = n === 1 ? 0 : (q * 1.94) / (2 * Math.sin(Math.PI / n))
    for (let k = 0; k < n; k++) {
      const a = v + (k / n) * Math.PI * 2, w = q * (0.96 + r() * 0.1)
      s.sno.lagg(new SphereGeometry(w, grov ? 7 : 10, grov ? 5 : 8), flytt(x + Math.cos(a) * R + (r() - 0.5) * 0.008, y0 + (r() - 0.5) * 0.01, z + Math.sin(a) * R, r() * 3, r() * 6), { farg: 0xffffff })
    }
    y0 += q * 1.42; v += Math.PI / n
  }
  s.lagor.push({ p: v3(x, y + 0.05, z), h: 0.13, styrka: 1 }, { p: v3(x, y + 0.2 * storlek, z), h: 0.1, styrka: 0.7 })
}

/** Ljusträd: späd brun stam med grenar som slutar i små lampor, som man ställer ut i en kruka eller i snön. */
export function ljustrad(s: Samling, lampor: Ljus[], x: number, y: number, z: number, h: number, grov = false) {
  const r = s.rnd, bark: Yta = { farg: 0x4b3527, grov: 0.8, ton: 0.12 }
  const y0 = y - 0.05, lampa = (p: Vector3, d: Vector3) => lampor.push({ p, d, r: 0.006, l: 0.015, styrka: 0.75 + r() * 0.3, sockel: 2, glod: 0.045, takt: r() < 0.15 ? 2 : 0 })
  const gren = (a: Vector3, d: Vector3, L: number, tj: number, niva: number) => {
    const b = d.clone().add(v3((r() - 0.5) * 0.35, 0.28, (r() - 0.5) * 0.35)).normalize(), m = a.clone().addScaledVector(d, L * 0.5), e = m.clone().addScaledVector(b, L * 0.5), c = kurva([a, m, e], niva ? 4 : 6)
    s.saker.ror(c, (t) => blanda(tj, tj * 0.45, t), niva ? 3 : 6, bark)
    if (niva >= 1) for (let k = 1; k < c.length; k++) lampa(c[k].clone(), v3(r() - 0.5, r(), r() - 0.5).normalize())
    if (niva < (grov ? 2 : 3)) { const n = niva === 0 ? 7 : niva === 1 ? (grov ? 4 : 3) : 2; for (let k = 0; k < n; k++) { const t = niva ? 0.45 + 0.5 * ((k + r() * 0.6) / n) : 0.34 + 0.66 * (k / n), p = c[Math.min(c.length - 1, Math.round(t * (c.length - 1)))], v = k * 2.4 + r() * 1.2, sp = niva ? 0.75 : 0.62; gren(p.clone(), v3(Math.cos(v) * sp, 1 - sp * 0.45, Math.sin(v) * sp).addScaledVector(b, 0.45).normalize(), L * (niva ? 0.52 : 0.42) * (0.8 + r() * 0.35), tj * 0.5, niva + 1) } }
  }
  gren(v3(x, y0, z), v3((r() - 0.5) * 0.08, 1, (r() - 0.5) * 0.08).normalize(), (h - (y0 - y)) * 0.74, 0.016 * h / 1.6, 0)
}

/** Röd brevlåda på stolpe, till Tomten. Framsidan mot +z. */
export function brevlada(s: Samling, x: number, y: number, z: number, vrid: number) {
  const M = flytt(x, y, z, 0, vrid), b = s.saker, rod: Yta = { farg: 0xa3120f, grov: 0.35 }, vit: Yta = { farg: 0xe8e2d2, grov: 0.5 }, lada = (w: number, h: number, d: number, px: number, py: number, pz: number, yta: Yta, rx = 0) => b.lada(w, h, d, flytt(px, py, pz, rx).premultiply(M), yta)
  lada(0.09, 1.1, 0.09, 0, 0.5, 0, { farg: 0xe6e0d2, grov: 0.7 }); lada(0.42, 0.34, 0.3, 0, 1.2, 0.02, rod)
  // Välvt lock
  const n = 8
  for (let k = 0; k < n; k++) { const a = Math.PI * ((k + 0.5) / n), rr = 0.165; lada(0.45, 0.012, 0.068, 0, 1.36 + Math.sin(a) * rr * 0.62, 0.02 - Math.cos(a) * rr, rod, -Math.atan2(Math.cos(a) * 0.62, Math.sin(a))) }
  for (const e of [-1, 1]) b.svarv(v3(0, 0, 0), [[0.162, 0], [0, 0.004]], 16, rod, new Matrix4().makeScale(1, 0.62, 1).multiply(new Matrix4().makeRotationZ(-e * Math.PI / 2)).premultiply(new Matrix4().makeTranslation(e * 0.211, 1.36, 0.02)).premultiply(M))
  lada(0.27, 0.022, 0.01, 0, 1.3, 0.171, { farg: 0x1a0c0a, grov: 0.6 }); lada(0.31, 0.012, 0.03, 0, 1.318, 0.178, rod, 0.3); lada(0.2, 0.09, 0.006, 0, 1.17, 0.172, vit)
  // Snöhatt
  for (let k = 0; k < 5; k++) s.kuddar.push(new Matrix4().makeScale(0.1 + s.rnd() * 0.02, 0.075, 0.13).setPosition(-0.15 + k * 0.075, 1.455, 0.02).premultiply(M))
  for (let k = 0; k < 7; k++) { const a = k * 0.9; s.kuddar.push(new Matrix4().makeScale(0.13, 0.07, 0.1).setPosition(Math.cos(a) * 0.09, 0, Math.sin(a) * 0.09).premultiply(M)) }
}
