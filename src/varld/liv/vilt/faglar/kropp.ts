/**
 * Fågelkropparna i fyra steg, från varje penna för sig till några få trianglar. Alla fåglar ligger i samma nät och ritas på en gång.
 * Varje hörn har två lägen, vart och ett fäst vid ett ben, och en sort som säger vad som blandar dem: vingen utslagen eller hopfälld, stjärten smal eller utslagen.
 * Lägena är i benets egna mått: kroppen vågrät med nosen mot +z, vänster är +x.
 */
import { MATT, paKroppen, ringen, type Art, type Matt, type P3 } from './arter'
import { farger, RUTA, SPALT, SPALTER } from './utseende'

/** Benen i ordning. Så många rader av matriser har varje fågel. */
export const BEN = { kropp: 0, huvud: 1, varm: 2, vhand: 3, harm: 4, hhand: 5, stjart: 6, vlar: 7, vtars: 8, vfot: 9, hlar: 10, htars: 11, hfot: 12, skugga: 13, mask: 14 } as const
export const ANTAL_BEN = 15
/** Vad som blandar hörnets två lägen. */
export const SORT = { fast: 0, vinge: 1, stjart: 2, skugga: 3 } as const
export const NIVAER = 4

type V3 = [number, number, number]
const { sin, cos, min, max, PI, abs } = Math
const mix = (a: number, b: number, t: number) => a + (b - a) * t, mj = (a: number, b: number, x: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const enhet = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const kryss = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** Alla hörn och trianglar, fågel efter fågel. */
export class Nat {
  p0: number[] = []; p1: number[] = []; n0: number[] = []; n1: number[] = []; farg: number[] = []; ben: number[] = []; uv: number[] = []; i: number[] = []
  rad = 0; skikt = 0
  get antal() { return this.p0.length / 3 }
  horn(p0: P3, n0: P3, b0: number, u: number, v: number, o: { p1?: P3; n1?: P3; b1?: number; vikt?: number; sort?: number; farg?: readonly [number, number, number]; grov?: number } = {}) {
    const p1 = o.p1 ?? p0, n1 = o.n1 ?? n0, f = o.farg ?? VIT
    this.p0.push(...p0); this.p1.push(...p1); this.n0.push(...n0.map(i8), o.sort ?? 0); this.n1.push(...n1.map(i8), this.skikt)
    this.farg.push(f[0] * 255, f[1] * 255, f[2] * 255, (o.grov ?? 0.78) * 255); this.ben.push(this.rad, b0, o.b1 ?? b0, (o.vikt ?? 0) * 255); this.uv.push(u, v)
    return this.antal - 1
  }
  tri(a: number, b: number, c: number, vand = false) { vand ? this.i.push(a, c, b) : this.i.push(a, b, c) }
  fyra(a: number, b: number, c: number, d: number, vand = false) { this.tri(a, b, c, vand); this.tri(a, c, d, vand) }
}
const VIT = [1, 1, 1] as const, i8 = (v: number) => Math.round(max(-1, min(1, v)) * 127), VITRUTA = RUTA.vit

interface Grad { runt: number; ringar: number; penna: number; hand: number; arm: number; tack: readonly [number, number]; oga: number; ben: 0 | 1 | 2 | 3; nabb: number; stjart: number }
/** penna = rader längs varje penna när de ritas en och en, 0 = hela handen och armen som var sin yta med så många spalter. */
const GRAD: readonly Grad[] = [
  { runt: 16, ringar: 19, penna: 4, hand: 9, arm: 8, tack: [7, 3], oga: 8, ben: 3, nabb: 8, stjart: 12 },
  { runt: 10, ringar: 11, penna: 0, hand: 5, arm: 3, tack: [3, 1], oga: 5, ben: 2, nabb: 4, stjart: 4 },
  { runt: 6, ringar: 7, penna: 0, hand: 2, arm: 1, tack: [1, 1], oga: 0, ben: 1, nabb: 3, stjart: 2 },
  { runt: 4, ringar: 4, penna: 0, hand: 1, arm: 1, tack: [0, 0], oga: 0, ben: 0, nabb: 0, stjart: 1 }
]

/** Handleden i kroppens mått, med vingen rakt ut åt vänster. */
export const handled = (m: Matt): V3 => { const v = m.vinge; return [v.axel[0] + v.arm, v.axel[1], v.axel[2] + v.arm * 0.16] }

/** Den hopfällda vingens yta: z längs kroppen, h från ryggen (0) till underkanten (1), lyft i meter. Vingen är styv: bakom den tjockaste delen fortsätter den nästan rakt bak i stället för att följa kroppen in mot stjärten. */
function vikt(m: Matt, z: number, h: number, lyft: number): { p: V3; n: V3 } {
  const v = m.vinge, zm = m.ringar[0][0] * 0.3, slut = v.spets[1], f = z < zm ? (zm - z) / (zm - slut) : 0, [o, u] = v.runt
  lyft *= mj(-0.03, 0.2, h) * 1.25 - 0.25 // överkanten försvinner in i ryggens fjädrar
  const vk = o + (u - o) * mix(1, 0.44, mj(0, 1, f)) * h, k = paKroppen(m, max(z, zm), vk, 0), q = k.p, n: V3 = [k.n[0], k.n[1], -0.22 * min(1, f * 2)]
  const x = q[0] * (1 - 0.7 * f), y = mix(q[1], m.stjart.rot[1] + (q[1] - m.stjart.rot[1]) * 0.45 + m.vinge.bredd * 0.32, f), N = enhet(n)
  return { p: [x + N[0] * lyft, y + N[1] * lyft, z], n: N }
}

/** En art i en grad. Svarar med var trianglarna börjar och hur många tal de tar. */
export function byggFagel(nat: Nat, art: Art, niva: number) {
  const m = MATT[art], g = GRAD[niva], d = farger(art), i0 = nat.i.length
  kroppen(nat, m, g); nabben(nat, m, g, d.nabb); if (g.oga) ogon(nat, m, g)
  for (const s of [1, -1]) vingen(nat, m, g, s)
  stjarten(nat, m, g); if (g.ben) benen(nat, m, g, d.ben, art === 'skata' ? [2.7, 0.08] : [1.9, 0.42])
  return { fran: i0, antal: nat.i.length - i0 }
}

const kroppsuv = (v: number, l: number): [number, number] => [0.003 + (min(PI, abs(v)) / PI) * (RUTA.kropp - 0.006), 0.002 + l * 0.996]

function kroppen(nat: Nat, m: Matt, g: Grad) {
  const z0 = m.ringar[0][0], z1 = m.ringar[m.ringar.length - 1][0], [h0, h1] = m.hals, rad: number[][] = []
  for (let j = 0; j < g.ringar; j++) {
    // Tätare ringar i huvudet än i kroppen: där är formen
    const t = j / (g.ringar - 1), l = g.ringar > 6 ? mix(t, 1 - (1 - t) ** 1.35, 0.8) : t, z = mix(z0, z1, l), w = mj(h0, h1, z), ring: number[] = []
    for (let i = 0; i < g.runt; i++) {
      const v = ((i + (g.runt < 8 ? 0.5 : 0)) / g.runt) * 2 * PI - PI, vv = abs(v), s = v < 0 ? -1 : 1, a = paKroppen(m, z, vv).p.slice() as V3, e = (z1 - z0) * 0.012, b = paKroppen(m, min(z1, z + e), vv).p.slice() as V3, c = paKroppen(m, max(z0, z - e), vv).p.slice() as V3
      const q = paKroppen(m, z, vv).n, lut = ((b[0] - c[0]) * q[0] + (b[1] - c[1]) * q[1]) / (b[2] - c[2] || 1), n = enhet([q[0] * s, q[1], -lut])
      ring.push(nat.horn([a[0] * s, a[1], a[2]], n, BEN.kropp, ...kroppsuv(vv, l), { b1: BEN.huvud, vikt: w }))
    }
    rad.push(ring)
  }
  // Buksömmen: hörnet vid -PI används också av den sista spalten, färgen är densamma på båda sidor
  for (let j = 0; j < rad.length - 1; j++) for (let i = 0; i < g.runt; i++) { const k = (i + 1) % g.runt; nat.fyra(rad[j][i], rad[j + 1][i], rad[j + 1][k], rad[j][k]) }
  for (const [r, z, w, vand] of [[rad[0], z0 - 0.002, 0, false], [rad[rad.length - 1], z1 + 0.0012, 1, true]] as [number[], number, number, boolean][]) {
    if (g.runt < 6) continue
    const y = ringen(m, z)[0], mitt = nat.horn([0, y, z], [0, 0, vand ? 1 : -1], BEN.kropp, ...kroppsuv(PI / 2, vand ? 1 : 0), { b1: BEN.huvud, vikt: w })
    r.forEach((a, i) => nat.tri(mitt, a, r[(i + 1) % r.length], vand))
  }
}

function nabben(nat: Nat, m: Matt, g: Grad, farg: readonly [number, number, number]) {
  if (!g.nabb) return
  const [z0, y0] = m.ringar[m.ringar.length - 1], { l, h, b, krok } = m.nabb, n = g.nabb, mork = farg.map((x) => x * 0.86) as unknown as P3, o = { b1: BEN.huvud, vikt: 1, grov: 0.42 }, rader = n > 4 ? [-0.12, 0.35, 0.72, 1] : n > 3 ? [-0.1, 0.6, 1] : [0, 1]
  const tv = (t: number) => { const k = (1 - max(0, t) ** 1.55) * 0.96 + 0.04; return [z0 + l * t, y0 - krok * t * t, b * 0.8 * k ** 1.1, h * 0.78 * k] }
  const ring = rader.map((t) => { const [z, y, bx, by] = tv(t); return Array.from({ length: n }, (_, i) => { const v = ((i + 0.5) / n) * 2 * PI, s = sin(v), c = cos(v), kilt = 1 - 0.28 * max(0, abs(c) - 0.5); return nat.horn([s * bx * kilt, y + c * by * (c < 0 ? 0.82 : 1), z], enhet([s / bx, c / by, (0.8 * h) / l / by]), BEN.kropp, ...VITRUTA, { ...o, farg: c < -0.1 ? mork : farg }) }) })
  for (let j = 0; j < ring.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n; nat.fyra(ring[j][i], ring[j + 1][i], ring[j + 1][k], ring[j][k]) }
}

function ogon(nat: Nat, m: Matt, g: Grad) {
  const [z, y, r] = m.oga, [yc, rx, ru, rd] = ringen(m, z).slice(), v = Math.acos(max(-1, min(1, (y - yc) / (y > yc ? ru : rd)))), k = paKroppen(m, z, v), [ox, oy, ob, oh] = RUTA.oga, o = { b1: BEN.huvud, vikt: 1, grov: 0.1 }
  void rx
  for (const s of [1, -1]) {
    const N = enhet([k.n[0] * s, k.n[1], 0.16]), fram = enhet(kryss([0, s, 0], N)), upp = kryss(N, fram).map((q) => q * s) as V3, F = fram.map((q) => q * s) as V3
    const P = (a: number, q: number, ut: number): V3 => [0, 1, 2].map((i) => [k.p[0] * s, k.p[1], k.p[2]][i] + (F[i] * cos(a) + upp[i] * sin(a)) * r * q + N[i] * r * ut) as V3
    const H = (a: number, q: number, ut: number, lut: number) => nat.horn(P(a, q, ut), enhet([0, 1, 2].map((i) => N[i] + (F[i] * cos(a) + upp[i] * sin(a)) * lut) as V3), BEN.kropp, ox + ob * (0.5 + cos(a) * q * 0.46), oy + oh * (0.5 + sin(a) * q * 0.46), o)
    const rader = (g.oga > 6 ? [[1.02, -0.22, 1.5], [0.72, 0.24, 0.75]] : [[1, -0.05, 1]]).map(([q, ut, lut]) => Array.from({ length: g.oga }, (_, i) => H((i / g.oga) * 2 * PI, q, ut, lut))), topp = H(0, 0, g.oga > 6 ? 0.46 : 0.4, 0)
    rader.forEach((a, j) => { const b = rader[j + 1]; for (let i = 0; i < g.oga; i++) { const n = (i + 1) % g.oga; b ? nat.fyra(a[i], a[n], b[n], b[i], s < 0) : nat.tri(a[i], a[n], topp, s < 0) } })
  }
}

/** Pennans halva bredd längs den, från roten till spetsen. */
const penbredd = (q: number, spets: number) => mix(0.55, 1, mj(0, 0.4, q)) * (q < 0.8 ? 1 : Math.sqrt(max(0, 1 - ((q - 0.8) / 0.2) ** 2)) * (1 - spets) + spets * (1 - (q - 0.8) / 0.2))

function vingen(nat: Nat, m: Matt, g: Grad, s: number) {
  const v = m.vinge, A = v.axel, W = handled(m), [nh, na] = v.antal, arm = s > 0 ? BEN.varm : BEN.harm, hand = s > 0 ? BEN.vhand : BEN.hhand, [px, py, pb, ph] = RUTA.pennor, vand = s < 0
  const [zf, zh] = v.spets, L = v.fram - zf, tj = v.bredd * 0.1
  /** Ett hörn på vingen: utslagen i kroppens mått och hopfälld. */
  const H = (p: V3, n: V3, iHand: boolean, f: { p: V3; n: V3 }, u: number, w: number, grov = 0.74) => {
    const o = iHand ? W : A
    return nat.horn([(p[0] - o[0]) * s, p[1] - o[1], p[2] - o[2]], [n[0] * s, n[1], n[2]], iHand ? hand : arm, u, w, { p1: [f.p[0] * s, f.p[1], f.p[2]], n1: [f.n[0] * s, f.n[1], f.n[2]], b1: BEN.kropp, sort: SORT.vinge, grov })
  }
  /** Penna K (också mellan två pennor): rot, riktning och längd utslagen, och var den ligger hopfälld. */
  const penna = (slag: 0 | 1, K: number) => {
    const n = slag ? na : nh, k = n > 1 ? K / (n - 1) : 0
    if (slag) { const tert = K < 2 ? 0.74 + 0.13 * K : 1, x = mix(A[0] + v.arm * 0.1, W[0] - v.arm * 0.05, k); return { rot: [x, A[1], mix(A[2], W[2], k) - v.bredd * 0.35] as V3, a: mix(-0.16, 0.2, k), l: v.armpenna * tert, z0: v.fram - L * 0.3, z1: zf + L * (K < 2 ? 0.16 - 0.08 * K : 0.02 * k), h0: mix(0.1, 0.6, k), h1: mix(0.12, 0.62, k), lyft: tj * (2.6 - 1.1 * k) } }
    const l = k < v.langst ? mix(v.armpenna * 1.04, v.penna, mj(-0.25, 1, k / v.langst)) : mix(v.penna, v.penna * v.kort, ((k - v.langst) / (1 - v.langst || 1)) ** 1.6), a = mix(v.inre ?? 0.24, v.ut, k ** 0.92)
    return { rot: [W[0] + v.hand * k, W[1], W[2] - v.bredd * 0.3 * (1 - k * 0.6)] as V3, a, l, z0: v.fram - L * 0.34, z1: mix(zf, zh, ((l - v.armpenna) / (v.penna - v.armpenna)) ** 0.8), h0: mix(0.56, 0.9, k), h1: mix(0.5, 0.86, k), lyft: tj * (1.3 - 1.1 * k) }
  }
  type Penna = ReturnType<typeof penna>
  /** Punkt på en penna: q från roten till spetsen, w tvärs över i halva pennbredder, fram positivt. */
  const pa = (p: Penna, q: number, w: number, hb: number): [V3, V3, { p: V3; n: V3 }] => {
    const a = p.a - 0.1 * q * q * min(1, abs(p.a)), dx = sin(a), dz = -cos(a), l = p.l * q, kup = 0.055 * p.l * (q * 1.6 - q * q * 2.1) // lätt välvd neråt mot spetsen
    const o: V3 = [p.rot[0] + dx * l - dz * w * hb, p.rot[1] + kup + p.lyft * 0.35 - w * hb * 0.05, p.rot[2] + dz * l + dx * w * hb], nk = (1.6 - 4.2 * q) * 0.055
    const bage = max(0.012, (v.runt[1] - v.runt[0]) * m.ringar[4][1]), z = mix(p.z0, p.z1, q)
    return [o, enhet([-dx * nk + 0.05, 1, -dz * nk]), vikt(m, z, mix(p.h0, p.h1, q) + (w * hb * (0.8 - 0.35 * q)) / bage, p.lyft)]
  }
  if (g.penna) {
    const Q = [0.12, 0.5, 0.8, 0.94, 1], rit = (slag: 0 | 1, k: number) => {
      const p = penna(slag, k), hb = v.bredd * (slag ? 0.62 : mix(0.6, 0.46, k / nh)), sp = slag ? 0.15 : 0.45, kol = (slag ? SPALT.arm : SPALT.hand) + k, u = (w: number) => px + (pb * (kol + 0.5 + w * 0.4)) / SPALTER, vv = (q: number) => py + ph * (0.02 + q * 0.96)
      const rad = Q.map((q) => { const b = penbredd(q, sp); if (q === 1) { const [a, n, f] = pa(p, 1, 0, hb); return [H(a, n, !slag, f, u(0), vv(1))] } return [1, -1].map((w) => { const [a, n, f] = pa(p, q, w * b, hb); return H(a, n, !slag, f, u(-w * b), vv(q)) }) })
      for (let j = 0; j < rad.length - 1; j++) { const a = rad[j], b = rad[j + 1]; b.length > 1 ? nat.fyra(a[0], b[0], b[1], a[1], vand) : nat.tri(a[0], b[0], a[1], vand) }
    }
    for (let k = nh - 1; k >= 0; k--) rit(0, k)
    for (let k = na - 1; k >= 0; k--) rit(1, k)
  } else for (const [slag, n, spalt] of [[0, nh, g.hand], [1, na, g.arm]] as [0 | 1, number, number][]) {
    // Hela handen eller armen som en yta genom pennornas rötter och spetsar
    const kol = Array.from({ length: spalt + 1 }, (_, j) => {
      const t = j / spalt, K = t * (n - 1), p = penna(slag, K), w = (t - 0.5) * 2, u = px + (pb * ((slag ? SPALT.arm : SPALT.hand) + 0.12 + t * (n - 0.24))) / SPALTER
      return [0, 1].map((q) => { const [a, N, f] = pa(p, q * 0.97, w * (slag ? 1 : 0.6), v.bredd * 0.5); return H(a, N, !slag, f, u, py + ph * (0.03 + q * 0.94)) })
    })
    for (let j = 0; j < spalt; j++) nat.fyra(kol[j][0], kol[j + 1][0], kol[j + 1][1], kol[j][1], vand)
  }
  // Täckarna över pennornas rötter, från axeln till handens slut
  const [ns, nt] = g.tack
  if (!ns) return
  const [tx, ty, tb, th] = RUTA.tack, sa = v.arm / (v.arm + v.hand), rad: number[][] = []
  for (let j = 0; j <= nt; j++) {
    const t = j / nt, r: number[] = []
    for (let i = 0; i <= ns; i++) {
      const q = i / ns, iHand = q > sa + 0.01, x = A[0] - v.arm * 0.1 * (1 - q) + (v.arm + v.hand) * q * 1.02, fram = iHand ? mix(W[2], W[2] - v.hand * 0.32, (q - sa) / (1 - sa)) : mix(A[2] - v.bredd * 0.1, W[2], mj(0, sa, q)), l = iHand ? mix(v.armpenna * 0.5, v.penna * 0.2, (q - sa) / (1 - sa)) : mix(v.armpenna * 0.56, v.armpenna * 0.5, q / sa)
      const a = iHand ? mix(0.2, v.ut * 0.85, (q - sa) / (1 - sa)) : 0.05, p: V3 = [x + sin(a) * l * t, A[1] + tj * (1.7 + 3.4 * sin(PI * min(1, t * 0.85 + 0.12))) - (j ? 0 : tj * 1.2), fram - cos(a) * l * t], n = enhet([0, 1, (0.5 - t) * 0.7])
      // Hopfälld: framkanten är rundad, och täckarna når längst bak mitt på vingen
      const h = -0.02 + q * 0.98, runda = ((h - 0.42) / 0.58) ** 2, z0 = v.fram - L * 0.17 * runda, z1 = v.fram - L * (0.5 - 0.09 * abs(h - 0.4)), f = vikt(m, mix(z0, z1, t), h, tj * (j ? 3.6 - 1.2 * t - 1.2 * h : -0.6))
      r.push(H(p, n, iHand, f, tx + tb * (0.01 + 0.98 * q), ty + th * (0.015 + 0.97 * t), 0.82))
    }
    rad.push(r)
  }
  for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) nat.fyra(rad[j][i], rad[j][i + 1], rad[j + 1][i + 1], rad[j + 1][i], vand)
}

function stjarten(nat: Nat, m: Matt, g: Grad) {
  const { l, b, form, ut } = m.stjart, [px, py, pb, ph] = RUTA.pennor, smal = g.stjart >= 12
  /** k från mitten (0) till ytterst (5), s = sida. Smal: pennorna ligger på varandra med de mittersta överst. */
  const pa = (k: number, s: number, q: number, w: number): [V3, V3, V3] => {
    const t = k / 5, L = l * mix(1, form, form > 1 ? t ** 1.7 : t) * q, y = -t * b * 0.12 - L * L * 0.12, lage = (a: number, x: number, tak: number): V3 => { const dx = sin(a), dz = -cos(a); return [s * (x + dx * L - dz * w), y - abs(x + dx * L - dz * w) * tak, dz * L + dx * w] }
    return [lage(0.02 + t * (form > 1 ? 0.13 : 0.035), t * b * 0.34, 0.5), lage(ut * t, t * b * 0.5, 0.1), enhet([s * 0.42 * (0.2 + t), 1, -0.05])]
  }
  const H = (k: number, s: number, q: number, w: number, u: number) => { const [a, c, n] = pa(k, s, q, w); return nat.horn(a, n, BEN.stjart, px + (pb * (SPALT.stjart + u)) / SPALTER, py + ph * (0.02 + q * 0.96), { p1: c, sort: SORT.stjart, grov: 0.7 }) }
  if (smal) {
    for (let k = 5; k >= 0; k--) for (const s of [1, -1]) {
      const rad = [0, 0.5, 0.9, 1].map((q) => { const hb = b * 0.5 * (q < 0.5 ? mix(0.6, 1, q * 2) : q > 0.95 ? (form > 1 ? 0.12 : 0.5) : 1) * (form > 1 && q > 0.4 ? mix(1, 0.45, (q - 0.4) * t5(k)) : 1); return [1, -1].map((w) => H(k, s, q, w * hb, k + 0.5 - w * 0.4)) })
      for (let j = 0; j < rad.length - 1; j++) nat.fyra(rad[j][0], rad[j + 1][0], rad[j + 1][1], rad[j][1], s < 0)
    }
    return
  }
  const n = g.stjart, kol = Array.from({ length: n + 1 }, (_, j) => { const t = (j / n) * 2 - 1, k = abs(t) * 5, s = t < 0 ? -1 : 1; return [0, 1].map((q) => H(k, s, q, (abs(t) * b) / 2, 0.1 + k * 1.15)) })
  for (let j = 0; j < n; j++) nat.fyra(kol[j][0], kol[j][1], kol[j + 1][1], kol[j + 1][0], true)
}
const t5 = (k: number) => k / 5

function benen(nat: Nat, m: Matt, g: Grad, farg: readonly [number, number, number], byxa: [number, number]) {
  const B = m.ben, ror = (ben: number, l: number, r0: number, r1: number, n: number, uv: [number, number], o: Parameters<Nat['horn']>[5], y0 = 0) => {
    const r = [[y0, r0], [-l, r1]].map(([y, q]) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * PI; return nat.horn([sin(a) * q, y, cos(a) * q], [sin(a), 0.1, cos(a)], ben, ...uv, o) }))
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; nat.fyra(r[0][i], r[1][i], r[1][k], r[0][k]) }
  }
  for (const [lar, tars, fot] of [[BEN.vlar, BEN.vtars, BEN.vfot], [BEN.hlar, BEN.htars, BEN.hfot]]) {
    const o = { farg, grov: 0.55 }
    if (g.ben < 2) { const a = [[-B.tjock, 0], [B.tjock, 0], [B.tjock, -B.tars], [-B.tjock, -B.tars]].map(([z, y]) => nat.horn([0, y, z], [0, 0.4, 0.9], tars, ...VITRUTA, o)); nat.fyra(a[0], a[1], a[2], a[3]); continue }
    const n = g.ben > 2 ? 6 : 4
    ror(lar, B.lar * 1.01, B.hoft[0] * 0.82, B.tjock * 1.5, n, kroppsuv(...byxa), {}, B.lar * 0.05)
    ror(tars, B.tars, B.tjock * 1.12, B.tjock, g.ben > 2 ? 5 : 3, VITRUTA as unknown as [number, number], o)
    // Tre tår fram och en bak, som koner som smalnar mot klon
    for (const [a, l] of [[0, 1], [0.62, 0.8], [-0.62, 0.8], [PI, 0.72]]) {
      const d: V3 = [sin(a), 0, cos(a)], t: V3 = [d[2], 0, -d[0]], r = B.tjock * 0.95, y = r * 0.8, L = B.ta * l, k = [[1, 0], [-0.5, 0.87], [-0.5, -0.87]].map(([u, w]) => nat.horn([t[0] * w * r, y + u * r, t[2] * w * r], enhet([t[0] * w, u + 0.4, t[2] * w]), fot, ...VITRUTA, o)), sp = nat.horn([d[0] * L, y * 0.4, d[2] * L], enhet([d[0], 1, d[2]]), fot, ...VITRUTA, o)
      nat.tri(k[0], sp, k[1]); nat.tri(k[2], sp, k[0]); if (g.ben > 2) nat.tri(k[1], sp, k[2])
    }
  }
}

/** Skuggfläcken på marken och daggmasken i näbben. Ligger sist, så att fötterna ritas före skuggan. */
export function byggSkugga(nat: Nat) {
  const i0 = nat.i.length, h = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([x, z]) => nat.horn([x, 0, z], [0, 1, 0], BEN.skugga, x, z, { sort: SORT.skugga, grov: 1 }))
  nat.fyra(h[0], h[1], h[2], h[3])
  return { fran: i0, antal: nat.i.length - i0 }
}
export function byggMask(nat: Nat) {
  const i0 = nat.i.length, farg = [0.62, 0.4, 0.36] as const, r = [0, 0.33, 0.66, 1].map((y, j) => Array.from({ length: 4 }, (_, i) => { const a = (i / 4) * 2 * PI, q = 0.0021 * (j === 3 ? 0.7 : 1), krok = sin(y * 5) * 0.0016; return nat.horn([sin(a) * q + krok, y, cos(a) * q], [sin(a), 0, cos(a)], BEN.mask, ...VITRUTA, { farg, grov: 0.3 }) }))
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; nat.fyra(r[j][i], r[j][k], r[j + 1][k], r[j + 1][i]) }
  return { fran: i0, antal: nat.i.length - i0 }
}
