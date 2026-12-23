/** Krukor, utemöbler, cyklar, sopkärl och studsmattan: det som gör att gatan känns bebodd. */
import { slump } from '../../slump'
import { hojd } from '../data'
import { hex, i, inre, norm, ram, type Nat, type Ram, type Snonat, type V3, type Yta } from './form'
import { GUNGA, LEKSTUGA, motGatan, TUNNA, type Kruka, type Mobel, type STUDSMATTOR } from './lista'

const SVART: Yta = { farg: [0.018, 0.018, 0.019], ra: 0.62, slag: 0 }, KROM: Yta = { farg: [0.55, 0.56, 0.57], ra: 0.25, metall: 0.9, slag: 3 }
const vand = (x: number, z: number, v: number): Ram => ram(x, z, [Math.sin(v), Math.cos(v)])

/** Tuva av smala blad eller kvistar från en punkt. */
function tuva(m: Nat, r: Ram, y: number, antal: number, R: number, H: number, farg: V3, bredd: number, s: () => number, spret: number) {
  if (m.grov) { antal = Math.ceil(antal / 4); bredd *= 3 }
  for (let k = 0; k < antal; k++) {
    const v = s() * 6.28, q = Math.sqrt(s()), l = H * (0.65 + 0.35 * s()) * (1 - 0.45 * q * +(spret < 0.5)), c = Math.cos(v), e = Math.sin(v), ut = R * q * spret + s() * 0.02, t = 0.6 + s() * 0.7, yta: Yta = { farg: [farg[0] * t, farg[1] * t, farg[2] * t * 0.9], ra: 0.8, slag: 9 }
    const a = i(r, c * R * q * 0.7, y, e * R * q * 0.7), b = i(r, c * (R * q * 0.7 + ut * 0.45), y + l * 0.62, e * (R * q * 0.7 + ut * 0.45)), d = i(r, c * (R * q * 0.7 + ut), y + l, e * (R * q * 0.7 + ut)), w: V3 = [-e * bredd, 0, c * bredd], n = norm([c * 0.6, 0.8, e * 0.6])
    m.ton = s()
    const h = [a, b].flatMap((p, j) => [-1, 1].map((g) => m.horn([p[0] + w[0] * g * (1 - j * 0.3), p[1], p[2] + w[2] * g * (1 - j * 0.3)], n, g, j * l, yta))), t0 = m.horn(d, n, 0, l, yta)
    m.ruta(h[0], h[1], h[3], h[2]); m.tri(h[2], h[3], t0); m.ruta(h[1], h[0], h[2], h[3]); m.tri(h[3], h[2], t0)
  }
}

export function kruka(k: Kruka, m: Nat, sno: Snonat, fro: number, fin: boolean, golv?: number) {
  const b0 = fin ? 1 : 1.5, s = slump(3300 + fro * 13), r = ram(k.x, k.z, [Math.sin(fro), Math.cos(fro)], golv), { r: R, h: H } = k, y: Yta = { farg: hex(k.farg), ra: ljusRa(k), slag: 4 }, n = fin ? 20 : 11
  m.mark = r.o[1]; m.ton = s()
  if (k.fyrkant) m.svarv(r, [[0, 0], [R * 0.78, 0], [R * 0.92, H], [R * 0.82, H], [R * 0.8, H - 0.05]], y, 4, true)
  else if (H > 0.5) m.svarv(r, [[0, 0], [R * 0.62, 0], [R * 0.78, H * 0.25], [R * 0.96, H * 0.62], [R * 0.98, H * 0.78], [R * 0.86, H * 0.92], [R * 0.95, H], [R * 0.84, H], [R * 0.78, H - 0.05]], y, n)
  else m.svarv(r, [[0, 0], [R * 0.68, 0], [R * 0.9, H * 0.8], [R, H * 0.82], [R, H], [R * 0.88, H], [R * 0.85, H - 0.05]], y, n)
  m.svarv(r, [[R * 0.88, H - 0.045], [0, H - 0.035]], { farg: [0.03, 0.022, 0.016], ra: 1, slag: 5 }, k.fyrkant ? 4 : n, k.fyrkant)
  const q = fin ? 1.7 : 0.6
  if (k.vaxt === 'barr') tuva(m, r, H - 0.05, Math.round(70 * q), R * 0.85, H * 0.9, [0.022, 0.05, 0.02], 0.014 * b0, s, 0.35)
  else if (k.vaxt === 'ljung') { tuva(m, r, H - 0.05, Math.round(50 * q), R * 0.95, 0.2, [0.05, 0.07, 0.03], 0.008 * b0, s, 0.8); tuva(m, r, H + 0.03, Math.round(50 * q), R * 0.95, 0.19, [0.3, 0.07, 0.17], 0.01 * b0, s, 0.8) }
  else if (k.vaxt === 'gras') tuva(m, r, H - 0.05, Math.round(60 * q), R * 0.7, 0.42, [0.2, 0.17, 0.08], 0.005 * b0, s, 1.3)
  else if (k.vaxt === 'blom') { tuva(m, r, H - 0.05, Math.round(45 * q), R, 0.2, [0.035, 0.09, 0.02], 0.02 * b0, s, 1); tuva(m, r, H + 0.09, Math.round(26 * q), R * 0.9, 0.13, [0.62, 0.6, 0.55], 0.02 * b0, s, 1) }
  // Snön fyller krukan och buktar upp ur den. Det som växer där sticker upp genom den och är vitt av sin egen snö
  sno.mossa(r, 0, H - 0.045, 0, R * 1.66, R * 1.66, k.vaxt === 'ingen' ? 0.1 : 0.12, 10, 1)
}
const ljusRa = (k: Kruka) => (k.h > 0.5 ? 0.22 : 0.62)

function stol(m: Nat, r: Ram, y: Yta, sno: Snonat, slag: 'cafe' | 'mat', fin: boolean) {
  const B = 0.42, h = 0.44, n = fin ? 8 : 5
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) m.ror([i(r, x * 0.21, 0, z * 0.21), i(r, x * 0.18, h, z * 0.18)], 0.013, y, n)
  if (slag === 'cafe') {
    m.svarv(inre(r, 0, h, 0), [[0, -0.012], [0.21, -0.012], [0.22, 0], [0.21, 0.012], [0, 0.014]], y, fin ? 20 : 10)
    const P: V3[] = []; for (let k = 0; k <= 8; k++) { const v = Math.PI * (k / 8); P.push(i(r, -Math.cos(v) * 0.2, h + (k === 0 || k === 8 ? 0 : 0.22 + 0.2 * Math.sin(v)), -0.19 - 0.05 * Math.sin(v))) }
    m.ror(P, 0.012, y, n); for (const x of [-0.1, 0, 0.1]) m.ror([i(r, x, h, -0.2), i(r, x * 1.2, h + 0.2, -0.24), i(r, x, h + 0.38, -0.24)], 0.007, y, 4)
    sno.mossa(r, 0, h + 0.014, 0, 0.4, 0.4, 0.12, 12, 1)
  } else {
    for (let k = 0; k < 6; k++) m.lada(r, 0, h, -0.19 + k * 0.074, B, 0.018, 0.062, y)
    for (const x of [-1, 1]) m.ror([i(r, x * 0.19, h, -0.19), i(r, x * 0.19, 0.88, -0.27)], 0.013, y, n)
    for (let k = 0; k < 4; k++) m.lada(inre(r, 0, 0.58 + k * 0.09, -0.225 - k * 0.013, -0.16), 0, 0, 0, B, 0.07, 0.014, y)
    sno.mossa(r, 0, h + 0.01, 0.01, 0.42, 0.42, 0.13)
  }
}

export function mobel(o: Mobel, m: Nat, sno: Snonat, fro: number, fin: boolean) {
  const r = vand(o.x, o.z, o.v), s = slump(7700 + fro), F = hex(o.farg), tra = (): Yta => { const v = 0.8 + s() * 0.4; return { farg: [F[0] * v, F[1] * v, F[2] * v], ra: 0.88, slag: 2 } }
  m.mark = r.o[1]; m.ton = s()
  if (o.slag === 'attkant') {
    // Åttkantigt bord av mörk bräda med fyra vinklade bänkar runt om. Reglarna under är ljusare och sticker ut
    const A = 0.72, k8 = Math.PI / 8, ljus: Yta = { farg: [0.4, 0.36, 0.29], ra: 0.88, slag: 2 }
    /** Bräda i en ram, kapad snett i ändarna: längd utåt och inåt. */
    const brada = (q: Ram, y: number, z0: number, z1: number, l0: number, l1: number, d: number) => {
      const t = tra(); m.ton = s()
      const P = [[-l0, z0], [l0, z0], [l1, z1], [-l1, z1]], id = (yy: number, n: V3) => P.map(([x, z]) => m.horn(i(q, x, yy, z), n, z * 1.2 + m.ton * 7, x + m.ton * 13, t))
      const U = id(y, q.Y), N = id(y - d, [0, -1, 0]); m.ruta(U[3], U[2], U[1], U[0]); m.ruta(N[0], N[1], N[2], N[3])
      for (let e = 0; e < 4; e++) { const [a, b] = [P[e], P[(e + 1) % 4]], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, n = norm([0, 1, 2].map((g) => (q.X[g] * dz - q.Z[g] * dx) / L) as V3), h = [[a, y], [b, y], [b, y - d], [a, y - d]].map(([p, yy]) => m.horn(i(q, (p as number[])[0], yy as number, (p as number[])[1]), n, yy as number, (p as number[])[0], t)); m.ruta(h[0], h[1], h[2], h[3]) }
    }
    const n = 10, halv = (z: number) => Math.min(A, A * (1 + Math.tan(k8)) - Math.abs(z)), b = (2 * A) / n
    for (let k = 0; k < n; k++) { const z0 = -A + k * b + 0.004, z1 = z0 + b - 0.008; brada(r, 0.73, z0, z1, halv(z0), halv(z1), 0.034) }
    for (let k = 0; k < 8; k++) {
      // Två åttondelar per bänk, med gap mellan bänkarna
      const q = inre(r, 0, 0, 0, 0, k * Math.PI / 4 + k8), t = Math.tan(k8), oppen = k % 2 ? 1 : -1
      for (let a = 0; a < 3; a++) { const z0 = 0.99 + a * 0.105, z1 = z0 + 0.097, f = (z: number) => z * t, kap = 0.11, g = inre(q, oppen * kap * 0.5, 0, 0); brada(g, 0.45, z0, z1, f(z0) - kap * 0.5, f(z1) - kap * 0.5, 0.034) }
    }
    for (let k = 0; k < 4; k++) { const q = inre(r, 0, 0, 0, 0, k * Math.PI / 2 + Math.PI / 4); m.ton = s(); m.lada(q, 0, 0.37, 0.72, 0.045, 0.095, 1.14, ljus, 0.004); m.lada(q, 0, 0.655, 0.32, 0.045, 0.08, 0.62, ljus, 0.004); m.lada(inre(q, 0, 0.34, 0.52, -0.42), 0.045, 0, 0, 0.045, 0.74, 0.095, ljus, 0.004); m.lada(inre(q, 0, 0.2, 1.1, 0.1), 0.045, 0, 0, 0.045, 0.44, 0.095, ljus, 0.004) }
    sno.mossa(r, 0, 0.733, 0, A * 2, A * 2, 0.14, 16, 0.75)
    // Bänkarnas mitt är ett hörn, gapen ligger mitt emellan
    for (let k = 0; k < 4; k++) { const P: V3[] = []; for (let a = 0; a <= 8; a++) { const w = (k * Math.PI) / 2 + (a / 8 - 0.5) * 1.36, R = 1.14 / Math.cos(((w + 100 * Math.PI) % (Math.PI / 4)) - k8); P.push(i(r, Math.sin(w) * R, 0.462, Math.cos(w) * R)) } sno.strang(P, 0.35, () => 0.1 + s() * 0.03) }
  } else if (o.slag === 'bank') {
    const y: Yta = { farg: F, ra: 0.5, metall: 0.2, slag: 0 }
    for (const t of [-1, 1]) { m.ror([i(r, t * 0.55, 0, 0.2), i(r, t * 0.55, 0.42, 0.18), i(r, t * 0.55, 0.62, 0.16), i(r, t * 0.55, 0.64, -0.12)], 0.016, y, 6); m.ror([i(r, t * 0.55, 0, -0.24), i(r, t * 0.55, 0.42, -0.16), i(r, t * 0.53, 0.82, -0.27)], 0.016, y, 6) }
    for (let k = 0; k < 6; k++) m.lada(r, 0, 0.42 - 0.012 * Math.sin((k / 5) * Math.PI), 0.17 - k * 0.066, 1.14, 0.018, 0.05, y)
    const B: V3[] = Array.from({ length: 11 }, (_, k) => i(r, -0.53 + k * 0.106, 0.8 + 0.09 * Math.sin((k / 10) * Math.PI), -0.27)); m.ror(B, 0.014, y, 6)
    for (let k = 1; k < 10; k++) m.ror([i(r, -0.53 + k * 0.106, 0.43, -0.17), B[k]], 0.008, y, 4)
    sno.mossa(r, 0, 0.43, 0, 1.14, 0.38, 0.13, 16, 0.25)
  } else if (o.slag === 'solstol') {
    // Låg trästol med snedställd rygg och breda armstöd
    const y = (): Yta => ({ farg: F, ra: 0.6, slag: 1 }), sits = inre(r, 0, 0.33, 0.02, -0.16)
    for (let k = 0; k < 6; k++) { m.ton = s(); m.lada(sits, 0, 0, 0.26 - k * 0.095, 0.52, 0.02, 0.085, y()) }
    const rygg = inre(r, 0, 0.27, -0.25, -0.42)
    for (let k = 0; k < 5; k++) { m.ton = s(); m.lada(rygg, -0.21 + k * 0.105, 0.4 - Math.abs(k - 2) * 0.025, 0, 0.092, 0.78 - Math.abs(k - 2) * 0.05, 0.02, y()) }
    for (const t of [-1, 1]) { m.lada(r, t * 0.32, 0.54, -0.02, 0.12, 0.024, 0.72, y(), 0.004); m.lada(r, t * 0.29, 0.27, 0.27, 0.025, 0.54, 0.09, y()); m.lada(r, t * 0.29, 0.25, -0.33, 0.025, 0.55, 0.09, y()); sno.mossa(r, t * 0.32, 0.552, -0.02, 0.12, 0.7, 0.08, 10) }
    sno.mossa(sits, 0, 0.01, 0.03, 0.5, 0.5, 0.13)
  } else if (o.slag === 'cafe') {
    const y: Yta = { farg: F, ra: 0.42, slag: 0 }
    m.svarv(r, [[0.22, 0], [0.2, 0.025], [0.05, 0.06], [0.03, 0.2], [0.045, 0.36], [0.025, 0.55], [0.06, 0.69]], y, fin ? 16 : 9); m.svarv(r, [[0.34, 0.69], [0.355, 0.7], [0.355, 0.715], [0, 0.72]], y, fin ? 24 : 14); m.svarv(r, [[0, 0.688], [0.34, 0.69]], y, 14)
    sno.mossa(r, 0, 0.72, 0, 0.69, 0.69, 0.14, 14, 1)
    for (const v of [0.3, 2.3, 4.4]) stol(m, inre(r, Math.sin(v) * 0.62, 0, Math.cos(v) * 0.62, 0, v + Math.PI + 0.12), y, sno, 'cafe', fin)
  } else {
    const y: Yta = { farg: F, ra: 0.55, slag: 0 }
    for (let k = 0; k < 7; k++) m.lada(r, 0, 0.72, -0.39 + k * 0.13, 1.7, 0.025, 0.12, y, 0.003)
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.lada(r, a * 0.78, 0.355, b * 0.38, 0.06, 0.71, 0.06, y)
    sno.mossa(r, 0, 0.733, 0, 1.7, 0.9, 0.15, 20, 0.2)
    for (const [x, z, v] of [[-0.5, 0.72, Math.PI], [0.35, 0.75, Math.PI + 0.15], [-0.4, -0.74, 0], [0.45, -0.72, -0.1]]) stol(m, inre(r, x, 0, z, 0, v), y, sno, 'mat', fin)
  }
}

/** Damcykel eller herrcykel på stöd. v = riktningen framåt i världens plan. */
export function cykel(o: { x: number; z: number; v: number; farg: string }, m: Nat, sno: Snonat, fin: boolean) {
  const y0 = hojd(o.x, o.z), c = Math.cos(o.v), s = Math.sin(o.v), bas: Ram = { o: [o.x, y0, o.z], X: [c, 0, s], Y: [0, 1, 0], Z: [-s, 0, c] }, r = inre(bas, 0, 0, 0, 0.09), F: Yta = { farg: hex(o.farg), ra: 0.3, slag: 0 }, p = (x: number, y: number, z = 0) => i(r, x, y, z), n = fin ? 8 : 5
  m.mark = y0; m.ton = 0.5
  for (const x of [-0.53, 0.53]) {
    const ring = (R: number, d: number, y: Yta, k: number, a: number) => m.ror(Array.from({ length: k + 1 }, (_, q) => p(x + Math.cos((q / k) * 6.2832) * R, 0.345 + Math.sin((q / k) * 6.2832) * R)), d, y, a)
    ring(0.325, 0.02, SVART, fin ? 32 : 18, fin ? 8 : 5); ring(0.3, 0.011, KROM, fin ? 32 : 18, 4)
    m.ror([p(x, 0.345, -0.045), p(x, 0.345, 0.045)], 0.022, KROM, 6)
    for (let k = 0; k < (fin ? 18 : 10); k++) { const v = (k / (fin ? 18 : 10)) * 6.2832; m.ror([p(x, 0.345, k % 2 ? 0.02 : -0.02), p(x + Math.cos(v) * 0.3, 0.345 + Math.sin(v) * 0.3)], 0.0017, KROM, 3) }
    // Skärm
    m.ror(Array.from({ length: 8 }, (_, q) => { const v = (x < 0 ? 0.55 : 0.75) + (q / 7) * 2.3; return p(x + Math.cos(v) * 0.365, 0.345 + Math.sin(v) * 0.365) }), 0.017, F, 4)
  }
  const vev = p(-0.07, 0.29), sadel = p(-0.2, 0.78), styr = p(0.36, 0.88), nav = p(-0.53, 0.345), fram = p(0.53, 0.345), hals = p(0.4, 0.66)
  m.ror([vev, p(-0.16, 0.6), sadel], 0.016, F, n); m.ror([vev, p(0.18, 0.36), hals], 0.019, F, n); m.ror([p(-0.13, 0.5), p(0.14, 0.52), p(0.38, 0.75)], 0.015, F, n)
  for (const z of [-0.05, 0.05]) { m.ror([p(-0.08, 0.29, z * 0.7), p(-0.53, 0.345, z)], 0.009, F, 5); m.ror([p(-0.17, 0.62, z * 0.4), p(-0.53, 0.345, z)], 0.008, F, 5); m.ror([hals, p(0.46, 0.5, z), [fram[0] + r.Z[0] * z, fram[1] + r.Z[1] * z, fram[2] + r.Z[2] * z]], 0.011, F, 5) }
  m.ror([hals, styr, p(0.35, 0.98)], 0.014, KROM, 6); m.ror([p(0.14, 1, -0.29), p(0.27, 1.02, -0.24), p(0.35, 0.98, -0.06), p(0.35, 0.98, 0.06), p(0.27, 1.02, 0.24), p(0.14, 1, 0.29)], 0.011, KROM, 6)
  for (const z of [-0.29, 0.29]) m.ror([p(0.14, 1, z), p(0.25, 1.015, z * 0.87)], 0.017, SVART, 6)
  m.ror([sadel, p(-0.215, 0.9)], 0.012, KROM, 6); m.svarv(inre(r, -0.235, 0.9, 0), [[0, 0], [0.09, 0.015], [0.1, 0.045], [0.06, 0.07], [0, 0.075]], SVART, fin ? 12 : 8); m.ror([p(-0.2, 0.935), p(-0.03, 0.935)], [0.05, 0.02], SVART, 6, true)
  m.lada(r, -0.52, 0.735, 0, 0.36, 0.012, 0.13, SVART); m.ror([p(-0.62, 0.73, 0.05), nav], 0.005, SVART, 4); m.ror([p(-0.62, 0.73, -0.05), nav], 0.005, SVART, 4)
  m.lada(r, -0.29, 0.325, 0.065, 0.55, 0.075, 0.018, SVART); m.svarv(inre(r, -0.07, 0.29, 0.05, Math.PI / 2), [[0, 0], [0.075, 0], [0.075, 0.008], [0, 0.01]], KROM, 12)
  for (const t of [-1, 1]) { m.ror([p(-0.07, 0.29, t * 0.075), p(-0.07 + t * 0.1, 0.29 - t * 0.13, t * 0.085)], 0.009, KROM, 5); m.lada(r, -0.07 + t * 0.1, 0.29 - t * 0.13, t * 0.13, 0.09, 0.02, 0.07, SVART) }
  m.ror([p(-0.1, 0.28), i(bas, -0.12, 0, 0.16)], 0.008, SVART, 5)
  m.svarv(inre(r, 0.42, 0.86, 0, Math.PI / 2, Math.PI / 2), [[0, -0.04], [0.03, -0.02], [0.034, 0.02], [0, 0.03]], KROM, 8)
  sno.mossa(r, -0.21, 0.968, 0, 0.24, 0.15, 0.07, 10, 0.8); sno.mossa(r, -0.52, 0.741, 0, 0.35, 0.13, 0.06, 10)
}

/** Sopkärl av plast på hjul. */
export function karl(o: { x: number; z: number; v: number; farg: string }, m: Nat, sno: Snonat, fin: boolean) {
  const r = vand(o.x, o.z, o.v + Math.PI / 2), y: Yta = { farg: hex(o.farg), ra: 0.58, slag: 0 }, H = 0.98
  m.mark = r.o[1]; m.ton = 0.5
  m.lada({ ...r, Y: [0, -1, 0], Z: [-r.Z[0], 0, -r.Z[2]] }, 0, -H / 2 - 0.02, 0, 0.56, H - 0.06, 0.64, y, 0.02, 0, 0.84)
  m.lada(r, 0, H - 0.02, 0.01, 0.585, 0.04, 0.7, y, 0.008); m.lada(inre(r, 0, H + 0.035, 0.01, 0.07), 0, 0, 0, 0.57, 0.06, 0.7, y, 0.022)
  m.ror([i(r, -0.2, H + 0.02, -0.4), i(r, 0.2, H + 0.02, -0.4)], 0.016, y, 6); for (const t of [-1, 1]) { m.lada(r, t * 0.2, H - 0.005, -0.37, 0.03, 0.05, 0.08, y); m.svarv(inre(r, t * 0.25 - 0.025, 0.1, -0.27, 0, 0, -Math.PI / 2), [[0, 0], [0.1, 0], [0.1, 0.05], [0, 0.05]], SVART, fin ? 14 : 9) }
  sno.mossa(inre(r, 0, H + 0.065, 0.01, 0.07), 0, 0, 0, 0.56, 0.68, 0.13)
}

/** Studsmatta med turkost kantskydd. Nätet är för tunt för att byggas, men stolparna och bågen upptill finns. */
export function studsmatta({ x, z, r: R, stolpar }: (typeof STUDSMATTOR)[0], m: Nat, sno: Snonat, fin: boolean) {
  const r = ram(x, z, [0, 1]), n = fin ? 36 : 20, runt = (w: number, y: number, f = 0.98) => i(r, Math.cos(w) * R * f, y, Math.sin(w) * R * f)
  m.mark = r.o[1]; m.ton = 0.5
  m.svarv(r, [[R, 0.83], [R + 0.03, 0.86], [R, 0.89], [R - 0.27, 0.885], [R - 0.29, 0.862]], { farg: stolpar ? [0.022, 0.17, 0.17] : [0.02, 0.07, 0.2], ra: 0.55, slag: 6 }, n); m.svarv(r, [[R - 0.28, 0.868], [0, 0.85]], { farg: [0.025, 0.025, 0.026], ra: 0.75, slag: 6 }, n)
  m.svarv(r, [[0, 0.845], [R, 0.83]].reverse() as [number, number][], { farg: [0.02, 0.02, 0.02], ra: 0.9, slag: 6 }, n)
  for (let k = 0; k < 4; k++) { const v = k * 1.5708 + 0.4, a = 0.22; m.ror([runt(v - a, 0.84), runt(v - a, 0.05), runt(v - a * 0.8, 0.025), runt(v + a * 0.8, 0.025), runt(v + a, 0.05), runt(v + a, 0.84)], 0.025, KROM, fin ? 8 : 5) }
  if (stolpar) {
    for (let k = 0; k < 8; k++) { const v = k * 0.7854 + 0.18; m.ror([runt(v, 0.4, 1.03), runt(v, 1.7, 1.05), runt(v, 2.5, 1)], 0.026, SVART, fin ? 7 : 5) }
    m.ror(Array.from({ length: n + 1 }, (_, k) => runt((k / n) * 6.2832, 2.5, 1)), 0.014, SVART, 4)
  }
  sno.mossa(r, 0, 0.87, 0, R * 1.94, R * 1.94, 0.15, 24, 1)
}

/** Vit tunna med ljung, som i triangeln. */
export function tunna(m: Nat, sno: Snonat, fin: boolean) {
  const { x, z, r: R, h } = TUNNA, r = ram(x, z, [0, 1]), s = slump(61), n = fin ? 28 : 16
  m.mark = r.o[1]; m.ton = 0.4
  m.svarv(r, [[R * 0.94, -0.08], [R, h * 0.5], [R * 0.99, h], [R * 0.9, h], [R * 0.88, h - 0.06]], { farg: [0.74, 0.72, 0.67], ra: 0.6, slag: 0 }, n); m.svarv(r, [[R * 0.9, h - 0.05], [0, h - 0.03]], { farg: [0.03, 0.022, 0.016], ra: 1, slag: 5 }, n)
  tuva(m, r, h - 0.05, fin ? 340 : 150, R, 0.27, [0.085, 0.036, 0.03], 0.011, s, 0.45); tuva(m, r, h - 0.02, fin ? 130 : 50, R * 0.95, 0.2, [0.045, 0.055, 0.025], 0.011, s, 0.5)
  sno.mossa(r, 0, h + 0.12, 0, R * 1.7, R * 1.7, 0.16, 14, 1)
}

/** Två svarta bågar med brutna hörn, en på var sida om stammen. */
export function tradskydd(x: number, z: number, m: Nat, sno: Snonat, fin: boolean) {
  const { n } = motGatan(x, z), r = ram(x, z, [-n[1], n[0]])
  m.mark = r.o[1]; m.ton = 0.5
  for (const t of [-1, 1]) { m.ror([[-0.34, -0.15], [-0.33, 0.27], [-0.05, 0.5], [0.05, 0.5], [0.33, 0.27], [0.34, -0.15]].map(([a, b]) => i(r, a, b, t * 0.3)), 0.021, SVART, fin ? 8 : 5); sno.strang([-0.18, -0.05, 0.05, 0.18].map((a) => i(r, a, Math.abs(a) > 0.1 ? 0.41 : 0.518, t * 0.3)), 0.04, () => 0.025) }
}

/** Lekstugan: vit panel, grått tak och en liten veranda. */
export function lekstuga(m: Nat, sno: Snonat) {
  const r = vand(LEKSTUGA.x, LEKSTUGA.z, LEKSTUGA.v), VIT: Yta = { farg: [0.72, 0.72, 0.7], ra: 0.6, slag: 1 }, B = 1.7, D = 2.4, H = 1.35, N = 2.15, V = 0.75, vinkel = Math.atan2(N - H, B / 2), T = (B / 2 + 0.2) / Math.cos(vinkel), TAK: Yta = { farg: [0.1, 0.098, 0.095], ra: 0.92, slag: 5 }
  m.mark = r.o[1]; m.ton = 0.4
  m.lada(r, 0, 0.12, 0, B, 0.12, D, { farg: [0.2, 0.18, 0.15], ra: 0.9, slag: 2 })
  // Väggar runt rummet, gavelspetsar och verandans stolpar
  const Z0 = -D / 2, Z1 = D / 2 - V, tom = (q: Ram, l: number, y0: number, y1: number, d: number) => { m.ton = 0.5; m.lada(q, 0, (y0 + y1) / 2, 0, l, y1 - y0, d, VIT) }
  for (const t of [-1, 1]) { tom(inre(r, t * (B / 2 - 0.02), 0, (Z0 + Z1) / 2, 0, Math.PI / 2), Z1 - Z0, 0.1, H, 0.03); m.lada(r, t * (B / 2 - 0.04), 0.74, D / 2 - 0.04, 0.07, 1.25, 0.07, VIT); m.lada(r, t * (B / 2 - 0.04), 0.5, Z1 + V / 2, 0.03, 0.06, V, VIT) }
  tom(inre(r, 0, 0, Z0 + 0.02), B, 0.1, H, 0.03); tom(inre(r, 0, 0, Z1), B, 0.1, H, 0.03)
  for (const z of [Z0 + 0.005, D / 2 - 0.02]) for (const t of [1, -1]) { const n: V3 = [r.Z[0] * t, 0, r.Z[2] * t], h = [[-B / 2, H], [B / 2, H], [0, N]].map(([x, y]) => m.horn(i(r, x, y, z + t * 0.012), n, x * 7.8, y, VIT)); if (t > 0) m.tri(h[0], h[1], h[2]); else m.tri(h[0], h[2], h[1]) }
  m.lada(r, 0.1, 0.66, Z1 + 0.02, 0.6, 1.05, 0.02, { farg: [0.3, 0.29, 0.27], ra: 0.7, slag: 1 }); m.lada(r, 0, H, D / 2 - 0.04, B, 0.07, 0.07, VIT)
  for (const t of [-1, 1]) { const q = inre(r, (t * (B / 2 + 0.2)) / 2, (N + H) / 2 - 0.08 + 0.02, 0, 0, 0, -t * vinkel); m.lada(q, 0, 0.03, 0, T, 0.05, D + 0.3, TAK); for (const e of [-1, 1]) m.lada(q, 0, 0, e * (D / 2 + 0.155), T, 0.11, 0.02, VIT); sno.mossa(q, 0, 0.055, 0, T * 0.98, D + 0.28, 0.14, 16, 0.2) }
}

/** Gungställning av gula stolpar och en bräda med steg. */
export function gunga(m: Nat, fin: boolean) {
  const r = vand(GUNGA.x, GUNGA.z, GUNGA.v), GUL: Yta = { farg: [0.55, 0.36, 0.06], ra: 0.6, slag: 1 }, n = fin ? 8 : 5
  m.mark = r.o[1]; m.ton = 0.5
  for (const t of [-1, 1]) { m.lada(r, t * 0.75, 0.9, 0, 0.09, 1.9, 0.09, GUL, 0.006); m.lada(inre(r, t * 0.75, 0.3, 0.35, -0.9), 0, 0, 0, 0.08, 0.9, 0.08, GUL, 0.005); m.lada(r, t * 0.75, 0.03, 0.68, 0.3, 0.1, 0.24, { farg: [0.4, 0.39, 0.37], ra: 0.9, slag: 5 }, 0.01) }
  m.ror([i(r, -0.8, 1.75, 0), i(r, 0.8, 1.75, 0)], 0.028, KROM, n)
  for (const t of [-0.2, 0.2]) m.ror([i(r, t, 1.74, 0), i(r, t, 0.5, 0.05)], 0.006, KROM, 4)
  m.lada(r, 0, 0.49, 0.05, 0.46, 0.03, 0.17, SVART, 0.005)
}
