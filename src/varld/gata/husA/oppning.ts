// Fönster, dörrar och portar med djup: foder utanpå väggen, smyg, karm, bågar, spröjs och glas en bit in.
import { MJOLK, RUM } from '../../grannar/enkelhus'
import { enhet, farg, kryss, minus, plus, ton, type V3, type V4 } from '../../hus/geo'
import type { Op } from './form'
import { kontur, neg, Y, type Bygge } from './verktyg'

/** Hur rummet innanför ser ut på kvällen: ljus 0..1, gardin 0..1 och rummets slumptal. */
export interface Rum { ljus: number; gardin: number; fro: number }
const KROM = farg('#8f9294'), MORK = farg('#1a1b1d')

/** Öppningens egen ram: x åt höger sett utifrån, y upp från underkanten, z ut från väggen. */
function ram(g: Bygge, o: Op) {
  const n = o.n, R = kryss(Y, n), P = (x: number, y: number, z: number): V3 => plus(plus(plus(o.p, R, x), Y, y), n, z), ao: V4 = [0, Math.min(1, o.p[1] / 8), 0.95, 0.5], nat = g.l.vagg
  return {
    n, R, P,
    /** Låda, baksidan utelämnad. */
    L: (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: V3, utan = 'z', d = ao) => nat.lada(o.p, R, Y, n, [x0, x1, y0, y1, z0, z1], c, d, { utan }),
    /** Yta mot betraktaren. */
    q: (x0: number, x1: number, y0: number, y1: number, z: number, c: V3, d = ao) => nat.yta([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], n, R, Y, c, d),
    /** Ram av fyra brädor framifrån, och dess insidor ner till djupet zi. */
    ring(x0: number, x1: number, y0: number, y1: number, w: number, z: number, zi: number, c: V3, d = ao) {
      const f = (a: number, b: number, e: number, h: number) => nat.yta([P(a, e, z), P(b, e, z), P(b, h, z), P(a, h, z)], n, R, Y, c, d)
      f(x0, x0 + w, y0, y1); f(x1 - w, x1, y0, y1); f(x0 + w, x1 - w, y0, y0 + w); f(x0 + w, x1 - w, y1 - w, y1)
      if (zi < z) this.smyg(x0 + w, x1 - w, y0 + w, y1 - w, z, zi, c, [0, d[1], 0.7, d[3]])
    },
    /** De fyra ytorna in från en kant till djupet zi. */
    smyg(x0: number, x1: number, y0: number, y1: number, z: number, zi: number, c: V3, d: V4 = [0, 0.3, 0.72, 0.55]) {
      nat.yta([P(x0, y0, z), P(x0, y1, z), P(x0, y1, zi), P(x0, y0, zi)], R, n, Y, c, d); nat.yta([P(x1, y0, z), P(x1, y1, z), P(x1, y1, zi), P(x1, y0, zi)], neg(R), n, Y, c, d)
      nat.yta([P(x0, y0, z), P(x1, y0, z), P(x1, y0, zi), P(x0, y0, zi)], Y, R, n, c, d); nat.yta([P(x0, y1, z), P(x1, y1, z), P(x1, y1, zi), P(x0, y1, zi)], [0, -1, 0], R, n, c, [0, d[1], d[2] * 0.75, d[3]])
    },
    /** Glas med rummet bakom. Lägena räknas från öppningens nedre vänstra hörn. */
    glas(pkt: [number, number][], z: number, rum: Rum, slag = RUM, ruta = g.hus.rnd()) {
      const gl = g.l.glas, i0 = gl.p.length / 3
      for (const [x, y] of pkt) gl.horn(P(x, y, z), n, x + o.b / 2, y, [rum.ljus, rum.gardin, ruta], [o.b, o.h, rum.fro, slag])
      for (let i = 1; i < pkt.length - 1; i++) gl.i.push(i0, i0 + i, i0 + i + 1)
    }
  }
}
const rekt = (x0: number, x1: number, y0: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]

function foder(g: Bygge, o: Op, c: V3, nere: boolean) {
  const { L } = ram(g, o), x = o.b / 2, F = o.F, tj = 0.036
  L(-x - o.Fv, -x, nere ? -F : 0, o.h, 0, tj, c, nere ? 'zY' : 'zY'); L(x, x + o.Fh, nere ? -F : 0, o.h, 0, tj, c, 'zY')
  // Överstycket sticker ut lite åt sidorna och har en droppkant
  const a = Math.min(0.02, o.Fv * 0.3), b = Math.min(0.02, o.Fh * 0.3)
  L(-x - o.Fv - a, x + o.Fh + b, o.h, o.h + F, 0, tj + 0.008, c)
  if (nere) L(-x, x, -F, 0, 0, tj - 0.004, c, 'zxXY')
}

/** Båge med spröjs och glas. */
function bage(g: Bygge, o: Op, r: ReturnType<typeof ram>, x0: number, x1: number, y0: number, y1: number, c: V3, rum: Rum, w = 0.058) {
  r.ring(x0, x1, y0, y1, w, -0.022, -0.058, c)
  const [kol, rad] = o.sprojs ?? [1, 1], a = x0 + w, b = x1 - w, e = y0 + w, h = y1 - w, S = (x: number, X1: number, y: number, Y1: number) => (g.fin ? r.L(x, X1, y, Y1, -0.056, -0.036, c, 'zxX'.slice(0, X1 - x < Y1 - y ? 1 : 3) + 'yY') : r.q(x, X1, y, Y1, -0.04, c))
  for (let i = 1; i < kol; i++) { const x = a + ((b - a) * i) / kol; S(x - 0.012, x + 0.012, e, h) }
  // Med en enda vågrät post sitter den i övre tredjedelen
  for (let i = 1; i < rad; i++) { const y = kol === 1 && rad === 2 ? e + (h - e) * 0.68 : e + ((h - e) * i) / rad; S(a, b, y - 0.012, y + 0.012) }
  r.glas(rekt(a, b, e, h), -0.054, rum)
}

function rundfonster(g: Bygge, o: Op, c: V3, karm: V3, rum: Rum) {
  const r = ram(g, o), { P, n, R } = r, nat = g.l.vagg, N = g.fin ? 24 : 14, hel = o.form === 'rund', inne = kontur(o, 0, N), sol = o.form === 'sol', F = sol ? Math.max(0.2, o.F) : o.F, ute = kontur(o, F, N), smal = kontur(o, -0.045, N), d: V4 = [0, 0.6, 0.95, 0.5], m = hel ? N : N
  const cy = hel ? o.h / 2 : 0, ut2 = (p: [number, number]) => enhet(plus(plus([0, 0, 0], R, p[0]), Y, p[1] - cy)), Pz = (p: [number, number], z: number) => P(p[0], p[1], z)
  for (let i = 0; i < m; i++) {
    const j = hel ? (i + 1) % N : i + 1, t = sol && i % 2 ? 0.022 : 0.038 // solfjädern är spontade stavar i två höjder
    nat.yta([Pz(inne[i], t), Pz(ute[i], t), Pz(ute[j], t), Pz(inne[j], t)], n, R, Y, sol && i % 2 ? ton(c, 0.88) : c, d)
    nat.yta([Pz(ute[i], 0), Pz(ute[i], t), Pz(ute[j], t), Pz(ute[j], 0)], ut2(ute[i]), n, Y, c, d)
    nat.yta([Pz(inne[i], t), Pz(inne[i], -0.05), Pz(inne[j], -0.05), Pz(inne[j], t)], neg(ut2(inne[i])), n, Y, karm, [0, 0.6, 0.7, 0.5])
    nat.yta([Pz(inne[i], -0.025), Pz(smal[i], -0.025), Pz(smal[j], -0.025), Pz(inne[j], -0.025)], n, R, Y, karm, d)
  }
  if (!hel) { r.L(-o.b / 2 - F, o.b / 2 + F, -0.1, 0, 0, 0.05, c); r.q(-o.b / 2, o.b / 2, 0, 0.045, -0.025, karm) }
  // Spröjs som strålar från mitten
  if (sol) for (const a of [45, 90, 135]) { const w = (a * Math.PI) / 180, x = Math.cos(w) * o.b * 0.47, y = Math.sin(w) * o.h * 0.94, s: [number, number] = [-Math.sin(w) * 0.011, Math.cos(w) * 0.011]; nat.yta([P(s[0], s[1], -0.036), P(-s[0], -s[1], -0.036), P(x - s[0], y - s[1], -0.036), P(x + s[0], y + s[1], -0.036)], n, R, Y, karm, d) }
  else if (hel && o.sprojs) { r.q(-0.011, 0.011, 0, o.h, -0.036, karm); r.q(-o.b / 2, o.b / 2, o.h / 2 - 0.011, o.h / 2 + 0.011, -0.036, karm) }
  r.glas(hel ? smal : [...smal.map(([x, y]) => [x, Math.max(0.02, y)] as [number, number])], -0.045, rum)
}

export function fonster(g: Bygge, o: Op, rum: Rum, val: { foder: V3; karm: V3; bleck: V3; smyg: V3 }) {
  if (o.form) return rundfonster(g, o, val.foder, val.karm, rum)
  const r = ram(g, o), x = o.b / 2, luft = o.luft ?? 1, golv = o.p[1] < 0.35, y0 = o.fylld ? o.h * o.fylld : 0
  foder(g, o, val.foder, !golv)
  r.smyg(-x, x, 0, o.h, 0, -0.045, val.smyg)
  // Bleck: lutar ut över fodret med nedvikt framkant
  if (!golv) {
    const a = 0.03, N = enhet([r.n[0] * 0.22, 1, r.n[2] * 0.22]), d: V4 = [0, 0.4, 0.95, 0.38], nat = g.l.vagg, e = -x - Math.min(a, o.Fv), f = x + Math.min(a, o.Fh)
    nat.yta([r.P(e, 0.012, 0.02), r.P(f, 0.012, 0.02), r.P(f, -0.006, 0.082), r.P(e, -0.006, 0.082)], N, r.R, Y, val.bleck, d)
    nat.yta([r.P(-x, 0.018, -0.045), r.P(x, 0.018, -0.045), r.P(x, 0.012, 0.02), r.P(-x, 0.012, 0.02)], N, r.R, Y, val.bleck, d)
    r.L(e, f, -0.03, -0.006, 0.074, 0.082, val.bleck, 'zYy', d)
    // Snön lägger sig tjockast på de bleck som inte har tak över sig
    const skyddad = o.vagg === 'fram' || o.vagg === 'utbygg-nord' || o.vagg === 'utbygg-fram'
    g.snoyta([r.P(e + 0.01, 0.006, 0.006), r.P(f - 0.01, 0.006, 0.006), r.P(f - 0.01, -0.004, 0.08), r.P(e + 0.01, -0.004, 0.08)], N, skyddad ? 0.022 : 0.05)
  }
  r.ring(-x, x, 0, o.h, 0.032, -0.04, -0.06, val.karm, [0, 0.4, 0.75, 0.5])
  if (o.fylld) { r.L(-x + 0.02, x - 0.02, 0.02, y0 + 0.036, -0.05, -0.014, val.karm); for (let i = 0; i < luft; i++) { const k = o.b / luft, a = -x + i * k; r.L(a + 0.09, a + k - 0.09, 0.09, y0 - 0.07, -0.016, -0.004, ton(val.karm, 0.96)) } }
  const k = (o.b - 0.05) / luft, w = golv ? 0.075 : 0.056
  for (let i = 0; i < luft; i++) {
    const a = -x + 0.025 + i * k + (i ? 0.006 : 0), e = -x + 0.025 + (i + 1) * k - (i < luft - 1 ? 0.006 : 0)
    if (i) r.q(a - 0.03, a + 0.02, 0.03, o.h - 0.03, -0.045, ton(val.karm, 0.6))
    bage(g, o, r, a, e, y0 + 0.025, o.h - 0.025, val.karm, rum, w)
    // Bröstning i altandörrar
    if (golv && o.slag === 'altandorr') { r.L(a + w, e - w, 0.1, 0.42, -0.056, -0.034, val.karm, 'zxXy'); if (i === luft - 1) r.L(a + 0.018, a + 0.036, 0.95, 1.07, -0.022, 0.02, KROM) }
  }
  if (golv) r.L(-x - 0.02, x + 0.02, -0.05, 0.02, -0.05, 0.06, ton(val.karm, 0.7))
  if (o.kassett) r.L(-x - 0.12, x + 0.12, o.h + 0.02, o.h + 0.16, 0, 0.15, MORK, 'z', [0, 0.4, 0.9, 0.7])
}

export type Dorrstil = 'halvrund' | 'rektangel' | 'spalter' | 'slat'
export function dorr(g: Bygge, o: Op, rum: Rum, val: { foder: V3; karm: V3; farg: V3; sockel: V3 }, stil: Dorrstil, steg = true) {
  const r = ram(g, o), x = o.b / 2, h = o.h, c = val.farg, nat = g.l.vagg, zd = -0.05
  foder(g, o, val.foder, false)
  r.smyg(-x, x, 0, h, 0, -0.03, val.karm)
  r.ring(-x, x, -0.02, h, 0.045, -0.03, zd, val.karm)
  const a = -x + 0.05, b = x - 0.05, D: V4 = [0, 0.13, 0.86, 0.42]
  r.q(a - 0.01, b + 0.01, 0, h - 0.045, zd, c, D)
  // Spegel: upphöjd fyllning med fasade kanter
  const spegel = (x0: number, x1: number, y0: number, y1: number) => {
    const f = 0.028, z1 = zd + 0.013, P = r.P, k = ton(c, 0.8), kant = (p: V3[], n: V3) => nat.yta(p, enhet(plus(r.n, n)), r.R, Y, k, D)
    r.q(x0 + f, x1 - f, y0 + f, y1 - f, z1, ton(c, 1.04), D)
    kant([P(x0, y0, zd), P(x0, y1, zd), P(x0 + f, y1 - f, z1), P(x0 + f, y0 + f, z1)], neg(r.R)); kant([P(x1, y0, zd), P(x1, y1, zd), P(x1 - f, y1 - f, z1), P(x1 - f, y0 + f, z1)], r.R)
    kant([P(x0, y0, zd), P(x1, y0, zd), P(x1 - f, y0 + f, z1), P(x0 + f, y0 + f, z1)], [0, -1, 0]); kant([P(x0, y1, zd), P(x1, y1, zd), P(x1 - f, y1 - f, z1), P(x0 + f, y1 - f, z1)], Y)
  }
  const w = b - a, u = 0.12, l2: Rum = { ...rum, ljus: Math.max(rum.ljus, 0.35) }
  if (stil === 'halvrund' || stil === 'rektangel') {
    const m = 0.045
    for (const [y0, y1] of [[0.2, 0.78], [0.88, 1.36]]) { spegel(a + u, a + w / 2 - m, y0, y1); spegel(a + w / 2 + m, b - u, y0, y1) }
    if (stil === 'halvrund') {
      const R0 = w / 2 - u, y0 = 1.46, H = Math.min(R0 * 1.15, h - y0 - 0.14), bg = (k: number): [number, number][] => Array.from({ length: 11 }, (_, i) => { const t = (i / 10) * Math.PI; return [Math.cos(t) * R0 * k, y0 + Math.sin(t) * H * k] })
      const y = bg(1.09), i1 = bg(0.95)
      for (let i = 0; i < 10; i++) nat.yta([[y[i], zd + 0.004], [y[i + 1], zd + 0.004], [i1[i + 1], zd + 0.016], [i1[i], zd + 0.016]].map(([p, z]) => r.P((p as number[])[0], (p as number[])[1], z as number)), r.n, r.R, Y, ton(c, 0.9), D)
      r.L(-R0 * 1.09, R0 * 1.09, y0 - 0.04, y0 + 0.012, zd, zd + 0.016, ton(c, 0.95))
      r.glas(i1.map(([p, q]) => [p, Math.max(y0 + 0.01, q)]), zd + 0.007, l2, MJOLK)
      for (const t of [60, 120]) { const s = (t * Math.PI) / 180, e = [Math.cos(s), Math.sin(s)]; nat.yta([r.P(-e[1] * 0.01, y0, zd + 0.012), r.P(e[1] * 0.01, y0, zd + 0.012), r.P(e[0] * R0 * 0.95 + e[1] * 0.01, y0 + e[1] * H * 0.95, zd + 0.012), r.P(e[0] * R0 * 0.95 - e[1] * 0.01, y0 + e[1] * H * 0.95, zd + 0.012)], r.n, r.R, Y, c, D) }
    } else { r.ring(a + u - 0.03, b - u + 0.03, 1.46, h - 0.17, 0.035, zd + 0.016, zd + 0.004, ton(c, 0.96), D); r.glas(rekt(a + u, b - u, 1.49, h - 0.2), zd + 0.006, l2, MJOLK); r.q(-0.01, 0.01, 1.49, h - 0.2, zd + 0.012, c, D) }
  } else if (stil === 'spalter') {
    // Slät dörr med fyra små rutor i rad
    for (let i = 0; i < 4; i++) { const y = 0.5 + i * 0.37; r.ring(b - 0.36, b - 0.13, y, y + 0.24, 0.025, zd + 0.01, zd + 0.002, KROM, D); r.glas(rekt(b - 0.34, b - 0.15, y + 0.02, y + 0.22), zd + 0.004, l2, MJOLK) }
  } else for (let i = 1; i < 6; i++) r.q(a + (w * i) / 6 - 0.004, a + (w * i) / 6 + 0.004, 0.02, h - 0.06, zd + 0.006, ton(c, 0.55), D)
  // Trycke på bricka, lås och tröskel
  const s = stil === 'spalter' ? a + 0.07 : b - 0.07, inat = s > 0 ? -1 : 1, M: V4 = [0, 0.13, 0.95, 0.25]
  r.L(s - 0.018, s + 0.018, 0.92, 1.12, zd, zd + 0.01, KROM, 'z', M); r.L(Math.min(s, s + inat * 0.115), Math.max(s, s + inat * 0.115), 1.03, 1.05, zd + 0.035, zd + 0.052, KROM, '', M); r.L(s - 0.01, s + 0.01, 1.03, 1.05, zd, zd + 0.04, KROM, 'zZ', M)
  r.L(-x, x, -0.03, 0.022, -0.05, 0.05, farg('#9b9890'), 'z')
  if (steg) nat.lada([o.p[0], 0, o.p[2]], r.R, Y, r.n, [-x - 0.35, x + 0.35, -0.3, 0.035, 0, 1.05], val.sockel, [0, 0.02, 0.9, 0.92], { utan: 'zy' })
}

/** Vikport med sektioner: spår mellan sektionerna, kassetter eller stående spår. */
export function port(g: Bygge, o: Op, val: { foder: V3; farg: V3; karm: V3 }, stil: 'kassett' | 'spar') {
  const r = ram(g, o), x = o.b / 2, h = o.h, c = val.farg, nat = g.l.vagg, zd = -0.075, D: V4 = [0, 0.15, 0.9, 0.42], k = 4, sh = (h - 0.02) / k
  foder(g, o, val.foder, false)
  r.smyg(-x, x, 0, h, 0, zd, val.karm)
  for (let i = 0; i < k; i++) {
    const y0 = 0.01 + i * sh, y1 = y0 + sh, f = 0.016, P = r.P, kant = (ya: number, yb: number, za: number, zb: number, n: V3) => nat.yta([P(-x, ya, za), P(x, ya, za), P(x, yb, zb), P(-x, yb, zb)], enhet(plus(r.n, n)), r.R, Y, ton(c, 0.62), D)
    kant(y0, y0 + f, zd - 0.014, zd, [0, -1, 0]); kant(y1, y1 - f, zd - 0.014, zd, Y)
    r.q(-x, x, y0 + f, y1 - f, zd, c, D)
    if (stil === 'kassett') { const m = Math.max(2, Math.round(o.b / 0.62)), w = o.b / m; for (let j = 0; j < m; j++) { const a = -x + j * w + 0.07, b = a + w - 0.14; r.ring(a, b, y0 + 0.09, y1 - 0.09, 0.02, zd + 0.006, zd + 0.006, ton(c, 0.86), D) } }
    else { const m = Math.round(o.b / 0.13); for (let j = 1; j < m; j++) { const a = -x + (j * o.b) / m; r.q(a - 0.004, a + 0.004, y0 + f, y1 - f, zd + 0.006, ton(c, 0.6), D) } }
  }
  r.L(-0.07, 0.07, 0.62, 0.645, zd, zd + 0.045, KROM); r.L(-x, x, -0.02, 0.018, zd, zd + 0.02, MORK, 'zy')
}

/**
 * Glasvägg mellan a och b (golvpunkter på utsidan, b till höger): stolpar, bröstning, överliggare och glas.
 * ya, yb = överkant i vardera änden. mitt = höjd på en spets mitt på väggen (glasad gavel).
 */
export function glasvagg(g: Bygge, a: V3, b: V3, ya: number, yb: number, brost: number, c: V3, rum: Rum, o: { spets?: number; delning?: number; tak?: boolean } = {}) {
  const m = minus(b, a), W = Math.hypot(m[0], m[2]), e: V3 = [m[0] / W, 0, m[2] / W], n = kryss(e, Y), k = Math.max(1, Math.round(W / (o.delning ?? 0.95))), w = W / k, S = 0.07, nat = g.l.vagg, D: V4 = [0, 0.2, 0.92, 0.5], gl = g.l.glas
  const L = (r: [number, number, number, number, number, number], q = c, utan = 'z') => nat.lada([a[0], a[1], a[2]], e, Y, n, r, q, D, { utan }), P = (x: number, y: number, z: number) => plus(plus(plus(a, e, x), Y, y), n, z), topp = (x: number) => ya + ((yb - ya) * x) / W
  L([0, W, -0.5, brost > 0.2 ? 0.08 : 0.06, -0.06, 0.03], g.f.sockel)
  if (brost > 0.2) { nat.yta([P(0, 0.08, 0), P(W, 0.08, 0), P(W, brost, 0), P(0, brost, 0)], n, kryss(Y, n), Y, c, [1, 0.05, 0.85, 0.7]); L([0, W, brost - 0.03, brost + 0.035, -0.03, 0.045]) }
  for (let i = 0; i <= k; i++) { const x = Math.min(W - S, Math.max(0, i * w - S / 2)); nat.lada(P(x, 0, 0), e, Y, n, [0, S, 0.05, topp(x) - 0.05, -0.05, 0.03], c, D, { utan: 'zyY' }) }
  // Överliggare som följer takets lutning
  const h = 0.12, v = enhet(minus(P(W, yb, 0), P(0, ya, 0)))
  nat.lada(P(0, ya, 0), v, kryss(n, v), n, [0, W / Math.max(0.2, Math.abs(v[0] * e[0] + v[2] * e[2])), -h, 0, -0.05, 0.035], c, D, { utan: 'zxX' })
  const y0 = brost > 0.2 ? brost + 0.03 : 0.06
  for (let i = 0; i < k; i++) {
    const x0 = i * w, x1 = x0 + w, i0 = gl.p.length / 3, r = g.hus.rnd()
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, topp(x1) - 0.06], [x0, topp(x0) - 0.06]]) gl.horn(P(x, y, -0.02), n, x, y - y0, [rum.ljus, rum.gardin, r], [W, Math.max(1.4, ya - y0), rum.fro, RUM])
    gl.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
  }
  if (o.spets) {
    const i0 = gl.p.length / 3, M2 = W / 2
    for (const [x, y] of [[0, ya], [W, yb], [M2, o.spets]]) gl.horn(P(x, y, -0.02), n, x, y - y0, [rum.ljus * 0.8, 0, 0.5], [W, o.spets - y0, rum.fro, RUM])
    gl.i.push(i0, i0 + 1, i0 + 2)
    for (const x of [M2 / 2, M2, M2 * 1.5]) nat.lada(P(x, 0, 0), e, Y, n, [-0.035, 0.035, ya - 0.02, ya + (o.spets - ya) * (1 - Math.abs(x - M2) / M2) - 0.03, -0.04, 0.025], c, D, { utan: 'zyY' })
  }
}
