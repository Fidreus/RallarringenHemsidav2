/** Formerna för det som står längs vägarna: lyktor, räcken, skyltar, kurer och annat, byggda i samma nät som gatans prylar. */
import { SphereGeometry } from 'three/webgpu'
import { hojd } from '../gata/hojd'
import { HOPPA, i, inre, norm, ram, type Nat, type Ram, type Snonat, type V3, type Yta } from '../gata/prylar/form'
import { lykta, type Ljus } from '../gata/prylar/gatan'
import { TEXT } from '../gata/prylar/material'
import { slump } from '../slump'
import { stam } from './hinder'
import type { PRYLDATA, Racksort, Sort } from './prylardata'
import type { Pt } from './hinder'

type Rad<K extends keyof typeof PRYLDATA> = (typeof PRYLDATA)[K][number]
const y = (r: number, g: number, b: number, ra = 0.5, slag = 0, metall = 0): Yta => ({ farg: [r, g, b], ra, slag, metall })
const GALV = y(0.5, 0.51, 0.52, 0.42, 3, 0.7), MORK = y(0.045, 0.047, 0.05, 0.55), SVART = y(0.015, 0.015, 0.016, 0.5), VIT = y(0.78, 0.78, 0.76, 0.45), BETONG = y(0.4, 0.39, 0.37, 0.92, 5)
const ROD = y(0.45, 0.012, 0.01, 0.4), GUL = y(0.85, 0.55, 0.005, 0.4), BLA = y(0.004, 0.075, 0.3, 0.34), GLOB = y(1, 0.82, 0.6, 0.25, 7), TRA = y(0.2, 0.14, 0.085, 0.85, 2)

/** Lyktan och dess ljus. 0 parklykta med runt huvud, 1 gatlykta med arm, 2 hög vägbelysning, 3 cykelvägens. `enkel` = stolpe och huvud med få trianglar, på håll och i låg. */
export function byggLykta([x, z, h, slag, nx, nz]: Rad<'lyktor'>, m: Nat, sno: Snonat, enkel: boolean): Ljus {
  const r = ram(x, z, [nx, nz]), arm = slag === 1 || slag === 2, p = i(r, 0, arm ? h + 0.08 : h - 0.08, arm ? 1.05 : 0), q = i(r, 0, 0, arm ? 1.9 : 0)
  const [rr, styrka] = slag === 2 ? [Math.min(12, h * 1.3), 7] : slag === 1 ? [9.5, 7] : slag === 3 ? [6.5, 4.5] : [6, 4.5]
  const ljus: Ljus = { p, n: [nx, nz], m: [q[0], q[2]], r: rr, styrka }
  m.mark = r.o[1]; m.ton = 0.4
  if (enkel) {
    // Stolpen, armen och huvudet: inget annat syns på håll
    const yta = arm ? GALV : MORK
    m.ror([i(r, 0, -0.05, 0), i(r, 0, arm ? h : h - 0.15, 0)], 0.06, yta, 4)
    if (arm) { m.ror([i(r, 0, h - 0.02, 0), i(r, 0, h + 0.13, 0.8)], 0.03, yta, 3); m.lada(r, 0, h + 0.13, 1.02, 0.24, 0.08, 0.55, MORK) } else m.lada(r, 0, h - 0.04, 0, 0.3, 0.24, 0.3, GLOB, 0, HOPPA.ner)
  } else if (slag !== 0) lykta({ x, z, n: [nx, nz], h, slag: slag === 3 ? 'gard' : 'gata' }, m, sno, false)
  else {
    m.svarv(r, [[0.09, -0.05], [0.09, 0.02], [0.055, 0.04], [0.04, h - 0.3]], MORK, 8)
    m.svarv(r, [[0.04, h - 0.3], [0.09, h - 0.27], [0.19, h - 0.14], [0.2, h - 0.02], [0.15, h + 0.09]], GLOB, 10)
    m.svarv(r, [[0.17, h + 0.085], [0.1, h + 0.14], [0, h + 0.16]], MORK, 10)
  }
  return ljus
}

/** Punkter längs en linje med högst `steg` meter emellan. */
function langs(L: Pt[], steg: number): Pt[] {
  const ut: Pt[] = [L[0]]
  for (let k = 1; k < L.length; k++) { const a = L[k - 1], b = L[k], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / steg); for (let j = 1; j <= n; j++) ut.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]) }
  return ut
}
export function byggRacke(l: Pt[], h: number, s: Racksort, m: Nat) {
  const P = langs(l, m.grov ? 4 : s === 'vitt' || s === 'svart' ? 0.22 : 2), vid = (v: number): V3[] => P.map(([x, z]) => [x, hojd(x, z) + v, z])
  m.ton = 0.45
  if (s === 'mur') {
    for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], d = Math.hypot(b[0] - a[0], b[1] - a[1]), r = ram((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, [(a[1] - b[1]) / d, (b[0] - a[0]) / d]); m.mark = r.o[1]; m.lada(r, 0, h / 2 - 0.05, 0, d, h + 0.1, 0.24, VIT, m.grov ? 0 : 0.012, HOPPA.ner) }
    return
  }
  const yta = s === 'vitt' ? VIT : s === 'svart' ? SVART : s === 'tra' ? TRA : GALV
  m.mark = hojd(...P[0])
  if (s === 'vitt' || s === 'svart') {
    // Spjälstaket: två slanor och spjälor
    for (const v of [h * 0.3, h * 0.8]) m.ror(vid(v).filter((_, k) => k % 8 === 0 || k === P.length - 1), 0.03, yta, 4)
    for (const [k, [x, z]] of P.entries()) { m.mark = hojd(x, z); m.ror([[x, m.mark - 0.05, z], [x, m.mark + h, z]], !m.grov && k % 8 === 0 ? 0.035 : 0.016, yta, 4, !m.grov) }
    return
  }
  for (const [x, z] of P) { m.mark = hojd(x, z); m.ror([[x, m.mark - 0.1, z], [x, m.mark + h - (s === 'vag' ? 0.03 : 0), z]], s === 'tra' ? 0.055 : 0.035, yta, 4, !m.grov) }
  m.mark = hojd(...P[0])
  if (s === 'vag') { if (m.grov) m.ror(vid(h - 0.14), 0.09, GALV, 4); else { for (const v of [h - 0.08, h - 0.21]) m.ror(vid(v), 0.048, GALV, 4); m.ror(vid(h - 0.145), 0.02, GALV, 4) } }
  else if (s === 'tra') for (const v of [h * 0.45, h - 0.08]) m.ror(vid(v), 0.04, TRA, 4)
  else for (const v of [h * 0.55, h]) m.ror(vid(v), 0.028, GALV, 5)
}

export function byggStolpe([x, z, h]: Rad<'stolpar'>, m: Nat) {
  const r = ram(x, z, [0, 1])
  m.mark = r.o[1]; m.ton = 0.5
  m.svarv(r, [[0.065, -0.05], [0.055, h - 0.14]], MORK, 7)
  m.svarv(r, [[0.058, h - 0.14], [0.058, h - 0.06]], VIT, 7)
  m.svarv(r, [[0.055, h - 0.06], [0.05, h], [0, h + 0.02]], MORK, 7)
}

const KULA = new SphereGeometry(1, 9, 6), KULA2 = new SphereGeometry(1, 6, 4)
export function byggSten([x, z, R, h]: Rad<'stenar'>, m: Nat) {
  const r = slump(Math.round(x * 31 + z * 17) + 9000), v = r() * 6.28, c = Math.cos(v), s = Math.sin(v), mark = hojd(x, z), t = 0.8 + r() * 0.4, ojamn = (a: V3) => 1 + Math.sin(a[0] * 3.1 + x) * 0.13 + Math.sin(a[2] * 4.3 + a[1] * 2.7 + z) * 0.11
  m.mark = mark; m.ton = r()
  m.form(m.grov ? KULA2 : KULA, (a) => { const k = ojamn(a), u = a[0] * R * k, w = a[2] * R * 0.8 * k; return [x + u * c - w * s, mark + (a[1] * 0.75 + 0.25) * h * k, z + u * s + w * c] }, (n) => norm([n[0] * c - n[2] * s, n[1], n[0] * s + n[2] * c]), y(0.25 * t, 0.245 * t, 0.23 * t, 0.92, 5))
}

/** Platt skiva i ramens XY-plan: en månghörning kring (x, y) på djupet z. */
function skiva(m: Nat, r: Ram, P: [number, number][], z: number, yta: Yta) {
  const id = P.map(([a, b]) => m.horn(i(r, a, b, z), r.Z, a, b, yta))
  for (let k = 1; k + 1 < id.length; k++) m.tri(id[0], id[k], id[k + 1])
}
const rund = (x: number, y_: number, R: number, n = 14): [number, number][] => Array.from({ length: n }, (_, k) => [x + Math.cos((k / n) * 6.2832) * R, y_ + Math.sin((k / n) * 6.2832) * R])
/** Med spetsen uppåt (1) eller neråt (-1). */
const trekant = (x: number, y_: number, R: number, upp: 1 | -1): [number, number][] => [0, 1, 2].map((k) => { const v = Math.PI / 2 + (k * 2 * Math.PI) / 3; return [x + Math.cos(v) * R * upp, y_ + Math.sin(v) * R * upp] })
const ruta = (x: number, y_: number, b: number, h: number): [number, number][] => [[x - b / 2, y_ - h / 2], [x + b / 2, y_ - h / 2], [x + b / 2, y_ + h / 2], [x - b / 2, y_ + h / 2]]
const streck = (m: Nat, r: Ram, a: [number, number], b: [number, number], t: number, z: number, yta: Yta) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (-(b[1] - a[1]) / l) * t / 2, v = ((b[0] - a[0]) / l) * t / 2; skiva(m, r, [[a[0] - u, a[1] - v], [b[0] - u, b[1] - v], [b[0] + u, b[1] + v], [a[0] + u, a[1] + v]], z, yta) }

export function byggSkylt([x, z, s, nx, nz]: Rad<'skyltar'>, m: Nat) {
  const r = ram(x, z, [nx, nz]), bak: Ram = { o: r.o, X: [-r.X[0], 0, -r.X[2]], Y: r.Y, Z: [-r.Z[0], 0, -r.Z[2]] }
  m.mark = r.o[1]; m.ton = 0.5
  if (s === 'vagvisare' || s === 'tavla') {
    // Stor tavla på två ben, utan text
    const [b, h, under] = s === 'tavla' ? [4, 2.4, 1.6] : [3.4, 1.8, 2.6]
    for (const t of [-1, 1]) m.lada(r, t * b * 0.36, (under + h) / 2 - 0.1, -0.05, 0.1, under + h + 0.2, 0.08, GALV, 0, HOPPA.ner)
    m.lada(r, 0, under + h / 2, 0, b, h, 0.04, s === 'tavla' ? VIT : GALV) // vägvisaren är blå bara på framsidan
    if (s === 'vagvisare') skiva(m, r, ruta(0, under + h / 2, b - 0.04, h - 0.04), 0.028, BLA)
    if (s === 'vagvisare') { for (const [v, w] of [[0.45, 0.6], [0.05, 0.75], [-0.35, 0.5]]) skiva(m, r, ruta(-b * 0.08, under + h / 2 + v, b * w, 0.13), 0.033, VIT); skiva(m, r, [[b * 0.34, under + h - 0.2], [b * 0.24, under + h - 0.5], [b * 0.44, under + h - 0.5]], 0.033, VIT) }
    else for (const [u, v, w, t] of [[-0.55, 0.8, 0.55, 0.2], [0, 0.35, 1, 0.07], [0, 0.1, 1, 0.07], [-0.3, -0.15, 0.75, 0.07], [0, -0.55, 1, 0.07], [-0.5, -0.8, 0.6, 0.07]]) skiva(m, r, ruta(u, under + h / 2 + v, (b - 0.8) * w, t), 0.033, PLAT) // grå rader, ingen riktig text
    return
  }
  const h = s === 'riktning' ? 1.1 : s === 'cykel' ? 2.3 : 2.35, Z = 0.045
  m.ror([i(r, 0, -0.1, 0), i(r, 0, h + (s === 'overgang' ? 0.32 : 0.3), 0)], 0.03, GALV, 6, true)
  const botten = (P: [number, number][], f: Yta) => { skiva(m, r, P, Z, f); skiva(m, bak, P.map(([a, b]) => [-a, b] as [number, number]).reverse(), -Z + 0.01, GALV) }
  if (s === '30') {
    botten(rund(0, h, 0.32), ROD); skiva(m, r, rund(0, h, 0.25), Z + 0.003, GUL)
    for (const [k, n] of [3, 0].entries()) m.text(r, (k - 0.5) * 0.16, h, Z + 0.006, 0.19, 0.29, TEXT.siffra(n).uv, GUL, false)
  } else if (s === 'rondell' || s === 'vajning') {
    botten(trekant(0, h, 0.46, -1), ROD); skiva(m, r, trekant(0, h, 0.33, -1), Z + 0.003, GUL)
    // Under: rondellens tre pilar i ring, moturs
    if (s === 'rondell') { botten(rund(0, h - 0.72, 0.28), BLA); for (let k = 0; k < 3; k++) { const p = (v: number, R: number): [number, number] => [Math.cos(k * 2.094 + v) * R, h - 0.72 + Math.sin(k * 2.094 + v) * R]; streck(m, r, p(0, 0.17), p(0.7, 0.18), 0.045, Z + 0.003, VIT); streck(m, r, p(0.65, 0.18), p(1.15, 0.165), 0.045, Z + 0.004, VIT); skiva(m, r, [p(1.15, 0.1), p(1.15, 0.24), p(1.6, 0.17)], Z + 0.004, VIT) } }
  } else if (s === 'overgang') {
    botten(ruta(0, h, 0.6, 0.6), BLA); skiva(m, r, trekant(0, h - 0.05, 0.31, 1), Z + 0.003, VIT)
    // Gubben
    skiva(m, r, rund(0.015, h + 0.11, 0.032, 7), Z + 0.006, SVART)
    for (const [a, b] of [[[0, h + 0.07], [-0.02, h - 0.05]], [[-0.02, h - 0.05], [-0.09, h - 0.17]], [[-0.02, h - 0.05], [0.07, h - 0.17]], [[0, h + 0.05], [0.07, h - 0.01]]] as [[number, number], [number, number]][]) streck(m, r, a, b, 0.035, Z + 0.006, SVART)
  } else if (s === 'riktning') {
    botten(ruta(0, h, 1.5, 0.55), BLA)
    for (const k of [-0.45, 0, 0.45]) { streck(m, r, [k - 0.08, h + 0.18], [k + 0.1, h], 0.09, Z + 0.003, VIT); streck(m, r, [k + 0.1, h], [k - 0.08, h - 0.18], 0.09, Z + 0.003, VIT) }
  } else {
    botten(rund(0, h, 0.3), BLA)
    if (s === 'pil') { streck(m, r, [-0.1, h + 0.1], [0.08, h - 0.08], 0.055, Z + 0.003, VIT); skiva(m, r, [[0.12, h + 0.03], [-0.03, h - 0.12], [0.14, h - 0.14]], Z + 0.004, VIT) }
    if (s === 'cykel') {
      for (const t of [-0.11, 0.11]) { skiva(m, r, rund(t, h - 0.06, 0.085, 10), Z + 0.003, VIT); skiva(m, r, rund(t, h - 0.06, 0.062, 10), Z + 0.005, BLA) }
      for (const [a, b] of [[[-0.11, h - 0.06], [-0.04, h + 0.07]], [[-0.04, h + 0.07], [0.08, h + 0.07]], [[-0.04, h + 0.07], [0.01, h - 0.06]], [[0.01, h - 0.06], [0.11, h - 0.06]], [[0.11, h - 0.06], [0.06, h + 0.11]]] as [[number, number], [number, number]][]) streck(m, r, a, b, 0.022, Z + 0.007, VIT)
    }
  }
}

const GLASRAM = y(0.03, 0.035, 0.04, 0.4, 0, 0.5), BORD = y(0.03, 0.22, 0.42, 0.5), TAKROTT = y(0.28, 0.035, 0.025, 0.7), VAGG = y(0.3, 0.27, 0.22, 0.85, 1), PLAT = y(0.34, 0.36, 0.36, 0.5, 0, 0.3), BARK = y(0.16, 0.14, 0.12, 0.92, 2), SKRAP = y(0.02, 0.07, 0.035, 0.6)
export function byggAnnat([s, x, z, v]: Rad<'annat'>, m: Nat) {
  const r = ram(x, z, [Math.cos(v), Math.sin(v)])
  m.mark = r.o[1]; m.ton = Math.abs(x * 0.13) % 1
  const ror = (a: [number, number, number], b: [number, number, number], R: number, f: Yta, n = 6) => m.ror([i(r, ...a), i(r, ...b)], R, f, n, true)
  const lada = (px: number, py: number, pz: number, b: number, h: number, d: number, f: Yta, fas = 0) => m.lada(r, px, py, pz, b, h, d, f, fas)
  const former: Record<Sort, () => void> = {
    // Kuren: öppen mot vägen, med tak, ryggsidan i mörka glasramar och en bänk
    kur: () => kur(2.4, 1.3, 2.35),
    storkur: () => kur(4, 1.7, 2.55),
    cykelstall: () => { for (let k = -2; k <= 2; k++) m.ror([i(r, k * 0.45, -0.05, -0.35), i(r, k * 0.45, 0.75, -0.25), i(r, k * 0.45, 0.75, 0.25), i(r, k * 0.45, -0.05, 0.35)], 0.022, GALV, 5) },
    mal: () => {
      for (const t of [-1.65, 1.65]) { ror([t, -0.1, 0], [t, 2.2, 0], 0.05, VIT); ror([t, 2.2, 0], [t, 1.6, -0.9], 0.025, VIT, 5); ror([t, 1.6, -0.9], [t, 0.02, -0.9], 0.025, VIT, 5); ror([t, 0.03, 0], [t, 0.03, -0.9], 0.025, VIT, 5) }
      ror([-1.65, 2.2, 0], [1.65, 2.2, 0], 0.05, VIT)
      for (const [py, pz] of [[1.6, -0.9], [0.05, -0.9]]) ror([-1.65, py, pz], [1.65, py, pz], 0.02, VIT, 4)
      if (!m.grov) for (let k = -5; k <= 5; k++) ror([k * 0.3, 0.02, -0.9], [k * 0.3, 1.6, -0.9], 0.005, VIT, 3)
    },
    pingis: () => { lada(0, 0.01, 0, 6.5, 0.06, 3, BETONG); lada(0, 0.76, 0, 2.74, 0.04, 1.52, BORD); lada(0, 0.86, 0, 0.015, 0.16, 1.52, VIT); for (const a of [-1, 1]) for (const b of [-1, 1]) lada(a * 1.1, 0.37, b * 0.6, 0.07, 0.74, 0.07, MORK) },
    sittplats: () => { lada(0, 0.74, 0, 1.4, 0.05, 0.8, TRA, 0.01); for (const t of [-1, 1]) { lada(t * 0.55, 0.37, 0, 0.09, 0.72, 0.55, TRA); lada(0, 0.45, t * 0.68, 1.5, 0.05, 0.3, TRA, 0.01); lada(t * 0.55, 0.22, t * 0.68, 0.09, 0.44, 0.22, TRA) } },
    bank: () => { lada(0, 0.42, 0, 1.8, 0.07, 0.45, VIT, 0.015); for (const t of [-0.75, 0.75]) lada(t, 0.2, 0, 0.1, 0.4, 0.4, VIT) },
    brevlador: () => { for (const t of [-0.5, 0.5]) ror([t, -0.2, 0], [t, 0.95, 0], 0.03, GALV, 5); lada(0, 0.9, 0, 1.2, 0.05, 0.08, GALV); for (const [k, f] of [VIT, MORK, PLAT].entries()) { const q = (k - 1) * 0.4; lada(q, 1.1, 0.02, 0.34, 0.34, 0.24, f, 0.012); lada(q, 1.19, 0.143, 0.24, 0.025, 0.006, SVART) } },
    elskap: () => { lada(0, 0.56, 0, 0.9, 1.05, 0.36, PLAT, 0.008); lada(0, 1.1, 0, 0.96, 0.05, 0.42, PLAT, 0.008); lada(0, 0.56, 0.182, 0.008, 0.9, 0.004, SVART) },
    papperskorg: () => { ror([0, -0.05, 0], [0, 0.9, 0], 0.03, MORK); m.svarv(r, [[0.16, 0.45], [0.21, 1], [0.22, 1.02], [0.17, 1.03]], SKRAP, 10); ror([0.9, -0.1, 0], [0.9, 3, 0], 0.03, GALV); for (const [k, py] of [2.85, 2.62].entries()) lada(0.9 + (k ? -0.28 : 0.28), py, 0, 0.55, 0.18, 0.02, BLA) },
    // Väggarna går en halv meter ner i marken, för boden står i en slänt. Taket är så flackt att snön täcker det helt
    bod: () => {
      lada(0, 0.6, 0, 2.3, 2.25, 2.1, VAGG); lada(0.4, 0.78, 1.055, 0.7, 1.55, 0.02, MORK)
      for (const t of [-1, 1]) { const q = inre(r, 0, 1.93, t * 0.6, t * 0.34); m.lada(q, 0, 0, 0, 2.55, 0.06, 1.38, TAKROTT, 0.008) }
      for (const t of [-1.14, 1.14]) { const a = m.horn(i(r, t, 1.7, 1.05), [Math.sign(t) * r.X[0], 0, Math.sign(t) * r.X[2]], 0, 0, VAGG), b = m.horn(i(r, t, 1.7, -1.05), [Math.sign(t) * r.X[0], 0, Math.sign(t) * r.X[2]], 1, 0, VAGG), c = m.horn(i(r, t, 2.1, 0), [Math.sign(t) * r.X[0], 0, Math.sign(t) * r.X[2]], 0, 1, VAGG); if (t > 0) m.tri(a, b, c); else m.tri(a, c, b) }
    },
    // Död tall: smalnar av, bruten topp och några torra grenstumpar
    stam: () => {
      const R = stam(6) * 1.25
      m.svarv(r, [[R * 1.5, -0.1], [R * 1.08, 0.35], [R * 0.95, 2], [R * 0.78, 4], [R * 0.62, 5.7], [R * 0.5, 5.95], [R * 0.16, 6.25], [0, 6.27]], BARK, 8)
      for (const [h, v, l, upp] of [[2.6, 0.6, 0.35, 0.05], [3.3, 2.9, 0.7, 0.15], [3.9, 4.9, 0.45, 0.1], [4.5, 1.5, 0.95, 0.3], [4.9, 3.7, 0.6, 0.25], [5.4, 5.6, 0.5, 0.3]]) ror([0, h, 0], [Math.cos(v) * l, h + upp, Math.sin(v) * l], 0.028, BARK, 4)
    }
  }
  function kur(b: number, d: number, h: number) {
    for (const a of [-1, 1]) for (const c of [-1, 1]) ror([a * (b / 2 - 0.06), -0.1, c * (d / 2 - 0.06)], [a * (b / 2 - 0.06), h, c * (d / 2 - 0.06)], 0.035, GLASRAM, 5)
    lada(0, h + 0.05, 0, b + 0.2, 0.1, d + 0.25, GLASRAM, 0.015)
    for (const v of [0.18, 1.05, 1.95]) ror([-b / 2 + 0.06, v, -d / 2 + 0.06], [b / 2 - 0.06, v, -d / 2 + 0.06], 0.022, GLASRAM, 4)
    for (let k = -1; k <= 1; k++) ror([(k * b) / 4, 0.18, -d / 2 + 0.06], [(k * b) / 4, h, -d / 2 + 0.06], 0.02, GLASRAM, 4)
    for (const a of [-1, 1]) for (const v of [0.18, 1.95]) ror([a * (b / 2 - 0.06), v, -d / 2 + 0.06], [a * (b / 2 - 0.06), v, d / 2 - 0.06], 0.022, GLASRAM, 4)
    lada(0, 0.47, -d / 2 + 0.3, b * 0.7, 0.05, 0.32, TRA, 0.008); for (const t of [-1, 1]) lada(t * b * 0.28, 0.23, -d / 2 + 0.3, 0.05, 0.46, 0.25, GLASRAM)
  }
  former[s]()
}
