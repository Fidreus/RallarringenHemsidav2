/**
 * Fjäderdräkterna, målade i kod: ett skikt per art i en och samma textur. Kroppens skikt följer måtten i arter.ts, så att en svart hätta slutar där huvudet gör det.
 * I skiktet ligger kroppen till vänster (rygg till buk åt höger, stjärt till näbb nedåt), täckarna och pennorna till höger, och vingens undersida en halv bild längre ner.
 * Färgen är roten ur det linjära värdet, som i hus/geo.ts. Alfa = hur mycket fjädern skimrar.
 */
import { MATT, ringen, type Art, type Matt } from './arter'

type F3 = readonly [number, number, number]
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
/** Hexfärg till roten ur linjär. */
export const hex = (s: string): F3 => [1, 3, 5].map((i) => Math.sqrt(lin(parseInt(s.slice(i, i + 2), 16) / 255))) as unknown as F3
const { sin, cos, abs, floor, min, max, sqrt, exp, PI } = Math
const mj = (a: number, b: number, x: number) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** Kroppens, täckarnas, ögats och pennornas rutor i skiktet, 0 till 1. Undersidorna ligger UNDER längre ner. */
export const RUTA = { kropp: 0.375, tack: [0.375, 0, 0.5, 0.25], oga: [0.875, 0, 0.125, 0.125], vit: [0.94, 0.19], pennor: [0.375, 0.25, 0.625, 0.25] } as const
export const UNDER = 0.5
/** Pennornas spalter: nio handpennor inifrån och ut, åtta armpennor inifrån och ut, och sex stjärtpennor från mitten. */
export const SPALTER = 24, SPALT = { hand: 0, arm: 9, stjart: 18 } as const

const TAB = Float32Array.from({ length: 1024 }, (_, i) => { const s = sin(i * 127.1 + 11.7) * 43758.5453; return (s - floor(s)) * 2 - 1 })
/** Billigt brus, -1 till 1. */
function brus(x: number, y: number) {
  const i = floor(x), j = floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), h = (p: number, q: number) => TAB[(p * 57 + q * 131) & 1023]
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v
}

/** Färgen som målas: r, g, b och skimmer. */
const P = [0, 0, 0, 0]
const satt = (f: F3, g = 0) => { P[0] = f[0]; P[1] = f[1]; P[2] = f[2]; P[3] = g }
const pa = (f: F3, k: number, g = P[3]) => { if (k <= 0) return; if (k > 1) k = 1; P[0] += (f[0] - P[0]) * k; P[1] += (f[1] - P[1]) * k; P[2] += (f[2] - P[2]) * k; P[3] += (g - P[3]) * k }
const ljus = (k: number) => { P[0] *= k; P[1] *= k; P[2] *= k }

/** Punkten som målas på kroppen. a, b = från ögat framåt och uppåt i huvudstorlekar, v = från ryggen mot buken, s = meter runt kroppen, z = meter framåt, l = 0 vid stjärten till 1 vid näbben, br = brus i kanterna. */
interface Pk { a: number; b: number; v: number; s: number; z: number; l: number; br: number }
interface Drakt {
  kropp(p: Pk): void
  /** Täckarna: s från axeln till handen, t från framkanten bakåt. */
  tack(s: number, t: number, br: number): void
  /** Penna nr k (0 = innerst) av n, q från roten till spetsen, w från framkanten (-1) till bakkanten (1). */
  hand(k: number, q: number, w: number, n: number): void; arm(k: number, q: number, w: number, n: number): void; stjart(k: number, q: number, w: number): void
  /** Vingens undersida: täckarna och pennorna. */
  under: readonly [F3, F3]
  /** Ögats iris, näbben, benen. */
  iris: F3; pupill: number; nabb: F3; ben: F3
  /** Hur tydliga fjällen är på kroppen. */
  fjall: number
}
/** En fläck med mjuk kant i a och b. */
const oval = (p: Pk, a: number, b: number, ra: number, rb: number, m = 0.18) => mj(1 + m, 1 - m, sqrt(((p.a - a) / ra) ** 2 + ((p.b - b) / rb) ** 2) + p.br * 0.1)
/** Strimmor längs kroppen. */
const strimma = (p: Pk, tat: number, kvot: number) => mj(kvot, kvot + 0.35, 0.5 + 0.5 * sin(p.s * tat + brus(p.z * 90, p.s * 60) * 1.7) + brus(p.z * 260, p.s * tat * 0.6) * 0.45)
/** Vanliga pennor: en ton, ljusare kant framåt, mörkare mot bakkanten. */
const penna = (f: F3, kant: F3, k: number, kb = 0.35) => (_k: number, q: number, w: number) => { satt(f); pa(kant, mj(-1 + kb * 2, -1 + kb * 0.6, w) * k * (1 - 0.35 * q)); pa(kant, mj(0.93, 1, q) * k * 0.5); ljus(1 - 0.08 * mj(0.2, 1, w)) }
const SVART = hex('#17171a'), VIT = hex('#efeee8')

const koltrast: Drakt = (() => {
  const f = hex('#1a1a1c'), v = hex('#24211f'), ring = hex('#eda01c')
  return {
    kropp(p) { satt(f, 0.12); pa(v, mj(1.6, 2.6, p.v) * 0.7); const r = Math.hypot(p.a * 0.98, p.b); pa(ring, mj(0.305, 0.275, r) * mj(0.2, 0.22, r), 0) },
    tack(_s, t) { satt(f, 0.1); pa(v, t * 0.6) }, hand: penna(v, hex('#3a3431'), 0.55), arm: penna(v, hex('#2f2b29'), 0.5), stjart: penna(hex('#1b1a1b'), hex('#2a2727'), 0.4),
    under: [hex('#2b2826'), hex('#4a443f')], iris: hex('#1f140d'), pupill: 0.7, nabb: hex('#f0981a'), ben: hex('#3b2a20'), fjall: 0.17
  }
})()
const koltrasthona: Drakt = (() => {
  const rygg = hex('#443a32'), brost = hex('#594a3d'), buk = hex('#544b42'), strupe = hex('#84766a'), mork = hex('#2c2520')
  return {
    kropp(p) {
      satt(rygg); pa(brost, mj(1.15, 1.9, p.v + p.br * 0.2) * mj(0.3, 0.55, p.l)); pa(buk, mj(1.4, 2.2, p.v) * mj(0.5, 0.25, p.l))
      pa(strupe, mj(2.1, 2.7, p.v) * mj(0.68, 0.82, p.l) * 0.9); pa(mork, strimma(p, 1500, 0.62) * mj(1.5, 2.2, p.v) * mj(0.35, 0.6, p.l) * 0.55)
      pa(strupe, mj(0.33, 0.25, Math.hypot(p.a, p.b)) * 0.35)
    },
    tack(_s, t) { satt(rygg); pa(hex('#51453a'), t * 0.5) }, hand: penna(hex('#3b322a'), hex('#5f4f40'), 0.7), arm: penna(hex('#3d342c'), hex('#594b3e'), 0.6), stjart: penna(hex('#362e28'), hex('#463b32'), 0.5),
    under: [hex('#7a5e44'), hex('#6f6357')], iris: hex('#1f140d'), pupill: 0.7, nabb: hex('#6b5030'), ben: hex('#4a3527'), fjall: 0.17
  }
})()
const skata: Drakt = (() => {
  const sv = hex('#131419'), bla = hex('#0e1a31'), gron = hex('#0f2a24')
  return {
    kropp(p) {
      satt(sv, 0.35)
      // Vit buk och sidor, tvärt avskuren mot bröstet, och svart igen under stjärten
      pa(VIT, mj(1.32, 1.5, p.v + p.br * 0.1) * mj(0.7, 0.655, p.l + p.br * 0.012 - 0.03 * mj(2.2, 1.4, p.v)) * mj(0.185, 0.235, p.l + p.br * 0.015), 0)
      // Skulderfjädrarna: ett vitt fält på var sida om den svarta ryggen
      pa(VIT, mj(0.42, 0.52, p.v + p.br * 0.06) * mj(1.25, 1.1, p.v) * mj(0.36, 0.42, p.l) * mj(0.69, 0.64, p.l), 0)
    },
    tack(s, t, br) { satt(sv, 0.5); pa(bla, mj(0.5, 0.95, t) * 0.7, 0.8); pa(VIT, mj(0.27, 0.2, s + br * 0.03) * mj(0.03, 0.09, t), 0) },
    // Handpennorna är vita med svart ram: hopfälld syns bara den blå ytterkanten
    hand(_k, q, w) { satt(bla, 0.9); pa(VIT, mj(-0.45, -0.2, w) * mj(0.92, 0.84, q + abs(w) * 0.06) * mj(0.02, 0.1, q), 0); pa(sv, mj(0.8, 0.95, w), 0.2) },
    arm(_k, q, w) { satt(bla, 1); pa(sv, mj(0.3, 0.8, w) + mj(0.9, 1, q) * 0.5, 0.4) },
    stjart(_k, q, w) { satt(gron, 1); pa(hex('#1c1730'), mj(0.76, 0.86, q) * mj(1, 0.9, q), 1); pa(sv, mj(0.4, 0.9, abs(w)) * 0.6, 0.5) },
    under: [sv, hex('#3a3b40')], iris: hex('#1a120c'), pupill: 0.6, nabb: hex('#17171a'), ben: hex('#161619'), fjall: 0.08
  }
})()
const talgoxe: Drakt = (() => {
  const sv = hex('#14161c'), gul = hex('#e3cb3a'), gronn = hex('#838c49'), gra = hex('#5f7082'), kind = hex('#f3f2ec')
  return {
    kropp(p) {
      satt(gronn); pa(gra, mj(0.3, 0.16, p.l) * mj(1.4, 1, p.v)); pa(gul, mj(1.12, 1.42, p.v + p.br * 0.12)); pa(hex('#eceadb'), mj(0.2, 0.08, p.l) * mj(1.7, 2.2, p.v))
      // Den ljusa fläcken i nacken, och sedan det svarta: hättan, kragen runt kinden, haklappen och bandet ner över magen
      pa(hex('#dfe08a'), mj(-1.55, -1.75, p.a) * mj(-2.7, -2.2, p.a) * mj(0.75, 0.4, p.v) * 0.8)
      const huvud = mj(-2.05, -1.85, p.a + p.b * 0.35 + p.br * 0.08)
      pa(sv, huvud, 0.35)
      pa(kind, oval(p, -0.72, -0.52, 1.02, 0.6, 0.12), 0)
      pa(sv, mj(0.34, 0.24, PI - p.v + p.br * 0.05 - 0.22 * mj(0.62, 0.8, p.l) + 0.1 * mj(0.35, 0.15, p.l)) * mj(0.06, 0.12, p.l), 0.2)
    },
    tack(s, t, br) { satt(gra); pa(gronn, mj(0.22, 0.1, s)); pa(hex('#4d5c6c'), mj(0.5, 0.7, t) * 0.7); pa(kind, mj(0.86, 0.91, t + br * 0.03)) },
    hand: penna(hex('#4a5663'), hex('#94a9bb'), 0.85, 0.4), arm(k, q, w) { satt(hex('#47525c')); pa(k > 5 ? hex('#9fb2a0') : hex('#8ea37e'), mj(-0.3, -0.7, w) * 0.9); pa(kind, mj(0.9, 1, q) * (k < 3 ? 0.8 : 0.2)) },
    stjart(k, _q, w) { satt(hex('#5b7389')); pa(hex('#3e4d5b'), mj(-0.2, 0.6, w) * 0.8); if (k === 5) pa(kind, mj(0.55, 0.1, w)) },
    under: [hex('#c6cac6'), hex('#8f979b')], iris: hex('#1b120c'), pupill: 0.75, nabb: hex('#1c1d21'), ben: hex('#5d6b7a'), fjall: 0.09
  }
})()
const sparvrygg = (p: Pk, bas: F3, mork: F3) => { pa(bas, mj(1.35, 1.0, p.v)); pa(mork, strimma(p, 1050, 0.5) * mj(1.1, 0.8, p.v) * mj(0.24, 0.36, p.l) * mj(0.76, 0.66, p.l) * 0.95) }
const gråsparv: Drakt = (() => {
  const buk = hex('#b9b2a5'), brun = hex('#69412c'), sv = hex('#1b1614'), hatta = hex('#7f7c76'), kind = hex('#cbc6bb')
  return {
    kropp(p) {
      satt(buk); sparvrygg(p, hex('#7d6349'), hex('#2a1f18')); pa(hex('#8a8378'), mj(0.26, 0.16, p.l) * mj(1.3, 1, p.v))
      const huvud = mj(-1.9, -1.55, p.a + p.br * 0.15)
      pa(kind, huvud * mj(-0.02, -0.2, p.b)); pa(brun, huvud * mj(-0.22, 0.02, p.b + p.br * 0.06 + 0.35 * mj(-0.7, -1.5, p.a))); pa(hatta, huvud * mj(1.02, 0.88, p.v + p.br * 0.05 + 0.4 * mj(-0.7, -1.6, p.a) - 0.25 * mj(-0.2, 0.3, p.a)))
      pa(sv, oval(p, 0.4, -0.12, 0.5, 0.24, 0.2)); pa(sv, mj(1.05, 0.88, PI - p.v + p.br * 0.12) * mj(0.585, 0.66, p.l + p.br * 0.02))
    },
    tack(s, t, br) { satt(brun); pa(hex('#7d6349'), mj(0.5, 0.6, t)); pa(hex('#2a1f18'), mj(0.45, 0.8, 0.5 + 0.5 * sin(s * 42 + br)) * mj(0.55, 0.65, t) * 0.85); pa(kind, mj(0.44, 0.48, t + br * 0.02) * mj(0.6, 0.55, t) * 0.95); pa(sv, mj(0.4, 0.43, t) * mj(0.47, 0.45, t) * 0.6) },
    hand: penna(hex('#3a3029'), hex('#8f785f'), 0.8, 0.4), arm: penna(hex('#322821'), hex('#8f7155'), 1, 0.5), stjart: penna(hex('#40372f'), hex('#6f6152'), 0.7),
    under: [hex('#b0a596'), hex('#8c8379')], iris: hex('#1b120c'), pupill: 0.75, nabb: hex('#23211f'), ben: hex('#8a6650'), fjall: 0.11
  }
})()
const gråsparvhona: Drakt = (() => {
  const buk = hex('#aaa193'), ljusbrun = hex('#837261'), krona = hex('#76695a'), streck = hex('#c9bca2')
  return {
    ...gråsparv,
    kropp(p) {
      satt(buk); sparvrygg(p, ljusbrun, hex('#3a2c20')); const huvud = mj(-1.9, -1.5, p.a + p.br * 0.15)
      pa(krona, huvud * mj(-0.25, 0, p.b)); pa(hex('#a2937f'), huvud * mj(0.05, -0.2, p.b) * mj(2.3, 1.9, p.v)); pa(streck, oval(p, -0.85, 0.3, 1.05, 0.24, 0.35) * 0.95); pa(hex('#6d5b46'), oval(p, -0.75, -0.08, 0.8, 0.15, 0.4) * 0.8)
    },
    tack(s, t, br) { satt(ljusbrun); pa(hex('#3a2c20'), mj(0.4, 0.8, 0.5 + 0.5 * sin(s * 42 + br)) * mj(0.3, 0.6, t) * 0.8); pa(streck, mj(0.44, 0.48, t + br * 0.02) * mj(0.56, 0.52, t) * 0.7) }, nabb: hex('#8d7355')
  }
})()
const kaja: Drakt = (() => {
  const sv = hex('#1b1c21'), kropp = hex('#2d2e33'), nacke = hex('#6f747b')
  return {
    kropp(p) { satt(kropp, 0.12); pa(hex('#24252b'), mj(1.2, 0.8, p.v), 0.35); pa(nacke, mj(-0.55, -1.0, p.a + p.br * 0.12) * mj(-3.1, -2.2, p.a) * mj(0.1, 0.55, p.v + p.br * 0.1) * mj(2.15, 1.75, p.v), 0.1); pa(sv, mj(-0.75, -0.45, p.a + p.br * 0.1 - 0.25 * mj(0.2, 0.7, p.b)), 0.3) },
    tack(_s, t) { satt(hex('#202127'), 0.3); pa(sv, t * 0.5, 0.45) }, hand: penna(hex('#1c1d22'), hex('#2e3036'), 0.5), arm: penna(hex('#1d1e24'), hex('#2c2f39'), 0.6), stjart: penna(hex('#1c1d22'), hex('#2b2d34'), 0.5),
    under: [hex('#2f3035'), hex('#4b4c51')], iris: hex('#c4ccd0'), pupill: 0.54, nabb: hex('#1a1a1c'), ben: hex('#18181a'), fjall: 0.13
  }
})()
const tornseglare: Drakt = (() => {
  const f = hex('#2f2823'), strupe = hex('#b5aa9a')
  return {
    kropp(p) { satt(f); pa(strupe, mj(2.0, 2.5, p.v) * mj(0.86, 0.91, p.l + p.br * 0.01)); pa(hex('#3b332c'), mj(1.2, 2.2, p.v) * 0.4) },
    tack() { satt(f) }, hand: penna(hex('#26201c'), hex('#3a322c'), 0.5), arm: penna(hex('#352d27'), hex('#463c34'), 0.5), stjart: penna(hex('#2a231f'), hex('#3a322c'), 0.4),
    under: [hex('#2b2420'), hex('#443b34')], iris: hex('#120c09'), pupill: 0.7, nabb: hex('#1a1614'), ben: hex('#2b211c'), fjall: 0.12
  }
})()
const domherrar = (buk: F3, rygg: F3, nacke: F3): Drakt => {
  const sv = hex('#14151b'), gump = hex('#f1f0ec'), band = hex('#c6c8ca')
  return {
    kropp(p) {
      satt(rygg); pa(nacke, mj(-2.6, -1.6, p.a)); pa(buk, mj(0.95, 1.18, p.v + p.br * 0.08 - 0.25 * mj(-2.3, -1.1, p.a))); pa(gump, mj(0.27, 0.2, p.l + p.br * 0.015 - 0.05 * mj(1.6, 2.6, p.v)))
      // Hättan går ner runt ögat och näbben och är tvärt avskuren
      pa(sv, max(mj(-0.24, -0.14, p.b + 0.42 * min(0, p.a + 0.15)) * mj(-1.75, -1.6, p.a), mj(0.33, 0.45, p.a + abs(p.b + 0.35) * 0.1)), 0.6)
    },
    tack(s, t, br) { satt(rygg); pa(sv, mj(0.46, 0.54, t), 0.5); pa(band, mj(0.68, 0.74, t + br * 0.02) * mj(0.02, 0.1, s)) },
    hand(_k, q, w) { satt(sv, 0.6); pa(hex('#2c2d33'), mj(-0.6, -0.9, w) * 0.7 + q * 0.15) }, arm(_k, _q, w) { satt(sv, 0.9); pa(hex('#22252f'), mj(-0.4, -0.8, w)) }, stjart(_k, _q, w) { satt(sv, 0.8); pa(hex('#24262d'), mj(-0.5, -0.9, w) * 0.6) },
    under: [hex('#c9cac9'), hex('#84868a')], iris: hex('#150e0a'), pupill: 0.7, nabb: hex('#17171b'), ben: hex('#5a4438'), fjall: 0.06
  }
}
const DRAKT: Record<Art, Drakt> = {
  koltrast, koltrasthona, skata, talgoxe, 'gråsparv': gråsparv, 'gråsparvhona': gråsparvhona, kaja, tornseglare,
  domherre: domherrar(hex('#cb5945'), hex('#737a84'), hex('#7b828b')), domherrehona: domherrar(hex('#94806f'), hex('#6d655f'), hex('#7a7e84'))
}
export const farger = (a: Art) => DRAKT[a]

const R: number[] = []
/** Målar en arts skikt, n gånger n bildpunkter, i `ut` från `fran`. */
export function mala(art: Art, n: number, ut: Uint8Array, fran: number) {
  const D = DRAKT[art], m: Matt = MATT[art], bred = Math.round(RUTA.kropp * n), z0 = m.ringar[0][0], z1 = m.ringar[m.ringar.length - 1][0], [oz, oy, or] = m.oga, H = ringen(m, oz, R)[1]
  const skriv = (x: number, y: number) => { const k = fran + (y * n + x) * 4; for (let i = 0; i < 4; i++) ut[k + i] = max(0, min(255, P[i] * 255 + 0.5)) }
  // --- Kroppen ---
  const p: Pk = { a: 0, b: 0, v: 0, s: 0, z: 0, l: 0, br: 0 }, fs = (z1 - z0) * 0.062
  for (let y = 0; y < n; y++) {
    const l = (y + 0.5) / n, z = z0 + (z1 - z0) * l; ringen(m, z, R)
    const [yc, rx, ru, rd] = R, huvud = mj(m.hals[0], m.hals[1], z), tat = fs * (1 - 0.45 * huvud)
    for (let x = 0; x < bred; x++) {
      const v = ((x + 0.5) / bred) * PI, c = cos(v), sv = sin(v), yy = yc + c * (c > 0 ? ru : rd), s = v * (rx + ru + rd) / 2.6
      p.v = v; p.z = z; p.l = l; p.s = s; p.a = (z - oz) / H; p.b = (yy - oy) / H; p.br = brus(z * 900 / (H * 80), s * 900 / (H * 80)) * 0.7 + brus(z * 2400 / (H * 80), s * 2400 / (H * 80)) * 0.3
      D.kropp(p)
      // Fjällen: varje fjäder är mörkare vid roten och ljusare ytterst, med rundad kant bakåt
      const rad = z / tat, kol = s / (tat * 0.95), jamn = floor(rad) & 1, cx = kol + jamn * 0.5 - floor(kol + jamn * 0.5) - 0.5, q0 = rad + cx * cx * 1.5, q = q0 - floor(q0)
      ljus(1 + D.fjall * (1 - 0.6 * huvud) * (0.55 - q) + brus(z * 420, s * 1900) * 0.05 + p.br * 0.035)
      // Skuggan runt ögat: utan den ser ögat påklistrat ut. På håll är det den som är ögat
      const r = Math.hypot(z - oz, (yy - oy) / max(0.45, sv)) / or; pa(SVART, mj(1.15, 0.8, r), 0)
      skriv(x, y)
    }
  }
  // --- Täckarna, ovan och under ---
  const [tx, ty, tb, th] = RUTA.tack, X0 = Math.round(tx * n), TB = Math.round(tb * n), TH = Math.round(th * n), U = Math.round(UNDER * n)
  for (let y = 0; y < TH; y++) for (let x = 0; x < TB; x++) {
    const s = (x + 0.5) / TB, t = (y + 0.5) / TH, br = brus(s * 14, t * 9), rad = t * 5.2, kol = s * 13 + (floor(rad) & 1) * 0.5, cx = kol - floor(kol) - 0.5, q0 = rad - cx * cx * 1.1, q = q0 - floor(q0)
    D.tack(s, t, br); ljus(1 + (0.09 + D.fjall * 0.7) * (q - 0.5) + brus(s * 60, t * 12) * 0.05); skriv(X0 + x, Math.round(ty * n) + y)
    satt(D.under[0]); ljus(1 + 0.1 * (q - 0.5)); skriv(X0 + x, U + y)
  }
  // --- Ögat och den vita rutan som näbben och benen läser ---
  const OX = Math.round(RUTA.oga[0] * n), OB = n - OX, OH = Math.round(RUTA.oga[3] * n)
  for (let y = 0; y < TH; y++) for (let x = 0; x < OB; x++) {
    if (y < OH) { const r = Math.hypot((x + 0.5) / OB - 0.5, (y + 0.5) / OH - 0.5) * 2.1; satt(D.iris); pa([0.03, 0.03, 0.035], mj(D.pupill + 0.08, D.pupill - 0.04, r)); pa([0.05, 0.045, 0.04], mj(0.84, 0.95, r)) } else satt([1, 1, 1])
    skriv(OX + x, y); skriv(OX + x, U + y)
  }
  // --- Pennorna ---
  const [px, py, , ph] = RUTA.pennor, PX = Math.round(px * n), PB = n - PX, PY = Math.round(py * n), PH = Math.round(ph * n), [nh, na] = m.vinge.antal
  for (let y = 0; y < PH; y++) for (let x = 0; x < PB; x++) {
    const u = ((x + 0.5) / PB) * SPALTER, k = floor(u), w = (u - k) * 2 - 1, q = (y + 0.5) / PH, slag = k < SPALT.arm ? 0 : k < SPALT.stjart ? 1 : 2
    if (slag === 0) D.hand(min(nh - 1, k), q, w, nh); else if (slag === 1) D.arm(min(na - 1, k - SPALT.arm), q, w, na); else D.stjart(k - SPALT.stjart, q, w)
    ljus(1 + 0.06 * exp(-(((w + 0.35) * 5) ** 2)) - 0.05 * mj(0.5, 1, abs(w)) + brus(q * 9, k * 7.3 + w * 4) * 0.03); skriv(PX + x, PY + y)
    if (slag === 2) { ljus(0.92); P[3] *= 0.3 } else if (art === 'skata' && slag === 0) { ljus(0.95); P[3] = 0 } else { satt(D.under[1]); pa(D.under[0], mj(0.35, 0, q) * 0.5); ljus(1 - 0.12 * mj(0.3, 1, abs(w)) - 0.1 * q) }
    skriv(PX + x, U + PY + y)
  }
}
