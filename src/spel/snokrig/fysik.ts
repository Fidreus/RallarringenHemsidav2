/**
 * Det som rör sig och det som står i vägen: gå, glida längs murar, bollens bana och svepta träffar. Ren räkning i fasta steg, ingen slump.
 * Bollen och siktbågen går genom samma `flyg`, så bågen visar exakt var bollen slår ner så länge ingen annan rör sig.
 */
import { MATT, MEST_SNO, SIGGERING, STEG, type Bit, type Falt, type LastarLage, type SiggeLage, type Spelare } from './typer'

export const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Vinkeln mellan -pi och pi. */
export const vinkel = (a: number) => { const b = (a + Math.PI) % (Math.PI * 2); return (b < 0 ? b + Math.PI * 2 : b) - Math.PI }

// --- Kastet ---------------------------------------------------------------------------------------------------------
export const TYNGD = 9.82
/** Luftmotståndet per meter: bollen tappar en knapp tiondel av farten över fältet. */
const MOTSTAND = 0.006
export const LADDTID = 0.9 //             sekunder till fullt kast
export const KORTAST = 5, LANGST = 20 //  meter till nedslaget på slät mark
/** Bollen går så här mycket högre än dit man tittar: den som siktar rakt fram ska nå fram. */
export const KASTLUT = 0.2
const TOPP = 19.5, LUTGRANS = [-0.95, 1.15] as const
/** Farten som krävs för att passera höjden y på avståndet d, när bollen lämnar handen uppåt i vinkeln p. NaN = det går inte. */
export const fartTill = (d: number, y: number, p: number) => { const e = d * (1 + (MOTSTAND * d) / 2), h = MATT.hand.upp + e * Math.tan(p) - y; return h > 0.02 ? (e / Math.cos(p)) * Math.sqrt(TYNGD / (2 * h)) : NaN }
/** Vinkeln bollen får av siktets lutning. */
export const kastvinkel = (lut: number) => klamp(lut + KASTLUT, LUTGRANS[0], LUTGRANS[1])
/** Närmare än så går det kortaste kastet över huvudet på den som står framför. Där kastar man rakt på i stället, med lutningen som pekar på höjden y på avståndet d från handen. */
export const NARA = 5.5
export const lutMot = (d: number, y: number) => Math.atan((y - MATT.hand.upp) / Math.max(0.2, d)) - KASTLUT
/** Höjden man siktar på: bröstet, lägre på den som hukar. */
export const brost = (huk: number) => lerp(1.1, 0.6, huk)
/**
 * Farten ur laddningen. Laddningen bestämmer hur långt det går och lutningen hur hög bågen blir: då är det lätt att lära sig,
 * och ett högt kast över muren kräver inte en ny känsla för avståndet. Den som siktar neråt kastar hårt och rakt.
 */
export const kastfart = (spann: number, lut: number) => { const v = fartTill(lerp(KORTAST, LANGST, spann), MATT.boll.jul, kastvinkel(lut)); return v > 0 && v < TOPP ? v : TOPP }
/** Laddningen som ger en viss fart. Under 0 eller över 1 = går inte. */
export function laddningFor(fart: number, lut: number) {
  if (fart >= kastfart(1, lut)) return 1.01
  let a = 0, b = 1
  if (fart < kastfart(0, lut)) return -0.01
  for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (kastfart(m, lut) < fart) a = m; else b = m }
  return (a + b) / 2
}

export interface Traff { t: number; slag: 'mark' | 'mur' | 'hinder'; bit: number }
export interface Punkt { x: number; y: number; z: number; vx: number; vy: number; vz: number }
/** Ett steg för en boll i luften. Farten först, så att bilden kan dra läget bakåt längs den. */
export function flyg(b: Punkt) {
  const f = 1 - MOTSTAND * Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz) * STEG
  b.vx *= f; b.vz *= f; b.vy = b.vy * f - TYNGD * STEG
  b.x += b.vx * STEG; b.y += b.vy * STEG; b.z += b.vz * STEG
}

/** Var på sträckan från a till a + d en boll kommer in i en stående rund pelare med radien r och toppen h. 2 = missar. */
export function motRund(ax: number, ay: number, az: number, dx: number, dy: number, dz: number, cx: number, cz: number, r: number, h: number): number {
  const x = ax - cx, z = az - cz, a = dx * dx + dz * dz, b = x * dx + z * dz, c = x * x + z * z - r * r
  let in_ = 0, ut = 1
  if (a < 1e-9) { if (c > 0) return 2 } else {
    const d = b * b - a * c
    if (d <= 0) return 2
    const q = Math.sqrt(d)
    in_ = Math.max(0, (-b - q) / a); ut = Math.min(1, (-b + q) / a)
    if (in_ > ut) return 2
  }
  // Ovanifrån: bollen kan komma ner genom toppen
  if (ay + dy * in_ > h) { if (ay + dy * ut > h || dy >= 0) return 2; in_ = (h - ay) / dy }
  return in_
}
function motKlot(ax: number, ay: number, az: number, dx: number, dy: number, dz: number, cx: number, cy: number, cz: number, r: number): number {
  const x = ax - cx, y = ay - cy, z = az - cz, a = dx * dx + dy * dy + dz * dz, b = x * dx + y * dy + z * dz, c = x * x + y * y + z * z - r * r
  if (c <= 0) return 0
  const d = b * b - a * c
  if (d <= 0 || a < 1e-9) return 2
  const t = (-b - Math.sqrt(d)) / a
  return t < 0 || t > 1 ? 2 : t
}

// --- Hjullastaren -----------------------------------------------------------------------------------------------------
/** Halva bredden, och hur långt den sticker ut framåt och bakåt från sitt origo. Bladet är bredare än maskinen. */
export const LASTARMATT = { halv: 1.45, blad: 1.95, fram: 3.7, bak: 4.1, hojd: 3.3 } as const

// --- Världen att gå i -----------------------------------------------------------------------------------------------------
interface Murlada { x: number; z: number; r: number; topp: number; bitar: Bit[]; rad1: Bit[] }
export type Fysik = ReturnType<typeof skapaFysik>

export function skapaFysik(falt: Falt, liv: Float32Array, lastare: LastarLage) {
  const sin = Float64Array.from(falt.bitar, (b) => Math.sin(b.rikt)), cos = Float64Array.from(falt.bitar, (b) => Math.cos(b.rikt)), R = MATT.radie, BOLL = MATT.boll[falt.arstid]
  const murar: Murlada[] = falt.murar.map((m, i) => {
    const bitar = falt.bitar.filter((b) => b.mur === i)
    return { x: m.x, z: m.z, r: Math.max(...bitar.map((b) => Math.hypot(b.x - m.x, b.z - m.z) + Math.hypot(b.b, b.d) / 2)) + 0.1, topp: Math.max(...bitar.map((b) => b.y + b.h / 2)), bitar, rad1: bitar.filter((b) => b.rad === 1) }
  })
  /** Gränsens sidor som räta linjer: (p - a) · n >= 0 innanför. */
  const sidor = falt.grans.map((a, i) => {
    const b = falt.grans[(i + 1) % falt.grans.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, s = (falt.mitt[0] - a[0]) * nx + (falt.mitt[1] - a[1]) * nz > 0 ? 1 : -1
    return { nx: nx * s, nz: nz * s, c: (a[0] * nx + a[1] * nz) * s }
  })
  /** Pelarna som står i för hjullastaren: fyra räcker för bollarna. */
  const LASTARE = [3, 1, -1, -3]

  const T: Traff = { t: 2, slag: 'mark', bit: -1 }
  /** Det första bollen tar i på sträckan (spelarna och Sigge räknas inte). null = fri väg. Svaret återanvänds. */
  function svep(ax: number, ay: number, az: number, dx: number, dy: number, dz: number): Traff | null {
    T.t = 2; T.bit = -1
    if (ay + dy < BOLL && dy < 0) { T.t = klamp((BOLL - ay) / dy); T.slag = 'mark' }
    const mx = ax + dx / 2, mz = az + dz / 2, h = Math.hypot(dx, dz) / 2, lag = Math.min(ay, ay + dy) - BOLL
    for (const m of murar) {
      const ex = m.x - mx, ez = m.z - mz, e = m.r + h + BOLL
      if (lag > m.topp || ex * ex + ez * ez > e * e) continue
      for (const b of m.bitar) {
        if (liv[b.id] <= 0 || lag > b.y + b.h / 2) continue
        // Bitens egna mått, utvidgade med bollen: en rak låda
        const S = sin[b.id], C = cos[b.id], px = ax - b.x, pz = az - b.z
        let in_ = 0, ut = Math.min(1, T.t)
        for (let k = 0; k < 3 && in_ <= ut; k++) {
          const p = k === 0 ? px * C - pz * S : k === 1 ? ay - b.y : px * S + pz * C, v = k === 0 ? dx * C - dz * S : k === 1 ? dy : dx * S + dz * C, g = (k === 0 ? b.b : k === 1 ? b.h : b.d) / 2 + BOLL
          if (Math.abs(v) < 1e-9) { if (Math.abs(p) > g) in_ = 3; continue }
          const u = (-g - p) / v, w = (g - p) / v
          in_ = Math.max(in_, Math.min(u, w)); ut = Math.min(ut, Math.max(u, w))
        }
        if (in_ <= ut && in_ < T.t) { T.t = in_; T.slag = 'mur'; T.bit = b.id }
      }
    }
    for (const q of falt.hinder) {
      const ex = q.x - mx, ez = q.z - mz, e = q.r + h + BOLL
      if (ex * ex + ez * ez > e * e) continue
      // Granen smalnar uppåt
      const r = q.slag === 'gran' ? q.r * klamp(1 - Math.max(0, lag) / q.h) : q.r, t = motRund(ax, ay, az, dx, dy, dz, q.x, q.z, r + BOLL, q.h)
      if (t < T.t) { T.t = t; T.slag = 'hinder'; T.bit = -1 }
    }
    if (lastare.ute) for (const l of LASTARE) {
      const t = motRund(ax, ay, az, dx, dy, dz, lastare.x + Math.sin(lastare.rikt) * l, lastare.z + Math.cos(lastare.rikt) * l, LASTARMATT.halv, LASTARMATT.hojd * (l === 3 ? 0.4 : 1))
      if (t < T.t) { T.t = t; T.slag = 'hinder'; T.bit = -1 }
    }
    return T.t <= 1 ? T : null
  }
  /** En boll mot en spelare. 2 = missar. */
  const motSpelare = (s: Spelare, ax: number, ay: number, az: number, dx: number, dy: number, dz: number) => motRund(ax, ay, az, dx, dy, dz, s.x, s.z, R + BOLL, lerp(MATT.hojd, MATT.hukad, s.huk) + BOLL)
  /** En boll mot ringen runt Sigge. 2 = missar. */
  const motSigge = (k: SiggeLage, ax: number, ay: number, az: number, dx: number, dy: number, dz: number) => (k.ute ? motKlot(ax, ay, az, dx, dy, dz, k.x, 0.15, k.z, SIGGERING + BOLL) : 2)

  // --- Gå ---------------------------------------------------------------------------------------------------------------
  const KNUFF = 0.06, MEST = 0.05 // så långt flyttas någon på ett steg när något dykt upp där hen står
  let X = 0, Z = 0
  /** Ut ur en rund sak. */
  const urRund = (cx: number, cz: number, r: number, mest: number) => {
    const ex = X - cx, ez = Z - cz, e2 = ex * ex + ez * ez
    if (e2 >= r * r) return false
    const e = Math.sqrt(e2), d = Math.min(mest, r - e)
    if (e < 1e-4) X += d
    else { X += (ex / e) * d; Z += (ez / e) * d }
    return true
  }
  /** Ut ur en stående låda med rundade hörn. */
  const urLada = (cx: number, cz: number, S: number, C: number, hb: number, hd: number, r: number, mest: number) => {
    const px = X - cx, pz = Z - cz, a = px * C - pz * S, b = px * S + pz * C, qa = klamp(a, -hb, hb), qb = klamp(b, -hd, hd)
    let ea = a - qa, eb = b - qb
    const e2 = ea * ea + eb * eb
    if (e2 >= r * r) return false
    let d: number
    if (e2 > 1e-8) { const e = Math.sqrt(e2); d = r - e; ea /= e; eb /= e } else {
      // Mitt i: närmaste långsida
      const ut = Math.abs(hd - Math.abs(b)) < Math.abs(hb - Math.abs(a))
      ea = ut ? 0 : Math.sign(a) || 1; eb = ut ? Math.sign(b) || 1 : 0; d = r + (ut ? hd - Math.abs(b) : hb - Math.abs(a))
    }
    d = Math.min(d, mest)
    X += (ea * C + eb * S) * d; Z += (-ea * S + eb * C) * d
    return true
  }
  /** Det man inte kan gå igenom. Det som bara har nedersta raden kvar kliver man över, så det är rad 1 som stoppar. */
  function ut(r: number, mest: number) {
    let n = 0
    for (const q of falt.hinder) if (urRund(q.x, q.z, q.r + r, mest)) n++
    for (const m of murar) {
      if ((m.x - X) ** 2 + (m.z - Z) ** 2 > (m.r + r) ** 2) continue
      for (const b of m.rad1) if (liv[b.id] > 0 && urLada(b.x, b.z, sin[b.id], cos[b.id], b.b / 2, b.d / 2, r, mest)) n++
    }
    for (const s of sidor) { const d = X * s.nx + Z * s.nz - s.c; if (d < 0) { X -= s.nx * d; Z -= s.nz * d; n++ } }
    return n
  }
  /** Flyttar en spelare ett steg, runt allt som står i vägen. Farten blir den hen verkligen fick. */
  function ga(s: Spelare, alla: readonly Spelare[], sigge: SiggeLage) {
    const x0 = s.x, z0 = s.z
    X = x0 + s.vx * STEG; Z = z0 + s.vz * STEG
    for (const o of alla) if (o !== s) urRund(o.x, o.z, 2 * R, s.manniska && !o.manniska ? 0.012 : 0.03)
    if (sigge.ute) urRund(sigge.x, sigge.z, R + 0.24, MEST)
    if (lastare.ute) {
      const S = Math.sin(lastare.rikt), C = Math.cos(lastare.rikt), m = (LASTARMATT.fram - LASTARMATT.bak) / 2
      urLada(lastare.x + S * m, lastare.z + C * m, S, C, LASTARMATT.blad, (LASTARMATT.fram + LASTARMATT.bak) / 2, R + 0.25, MEST)
    }
    for (let n = 0; n < 4; n++) if (!ut(R, 0.09)) break
    // Ingen flyttas fortare än i rask gång, hur djupt hen än hamnat när en driva dyker upp
    const fl = Math.hypot(X - x0, Z - z0)
    if (fl > KNUFF) { X = x0 + ((X - x0) * KNUFF) / fl; Z = z0 + ((Z - z0) * KNUFF) / fl }
    s.x = X; s.z = Z; s.vx = (X - x0) / STEG; s.vz = (Z - z0) / STEG
  }
  /** Får en kropp med radien r stå här? */
  function ledigt(x: number, z: number, r: number = R) {
    for (const s of sidor) if (x * s.nx + z * s.nz < s.c) return false
    for (const q of falt.hinder) if ((q.x - x) ** 2 + (q.z - z) ** 2 < (q.r + r) ** 2) return false
    for (const m of murar) {
      if ((m.x - x) ** 2 + (m.z - z) ** 2 > (m.r + r) ** 2) continue
      for (const b of m.rad1) if (liv[b.id] > 0 && iBit(b, x, z, r)) return false
    }
    return true
  }
  const iBit = (b: Bit, x: number, z: number, r: number) => {
    const px = x - b.x, pz = z - b.z, S = sin[b.id], C = cos[b.id], a = Math.max(0, Math.abs(px * C - pz * S) - b.b / 2), c = Math.max(0, Math.abs(px * S + pz * C) - b.d / 2)
    return a * a + c * c < r * r
  }

  // --- Muren ------------------------------------------------------------------------------------------------------------------
  const over: number[][] = falt.bitar.map(() => [])
  for (const b of falt.bitar) for (const u of b.under) over[u].push(b.id)
  /** Tar bort en bit och allt som vilar på den. Ger id på det som försvann. */
  function rasa(id: number, ut_: number[] = []) {
    if (liv[id] <= 0) return ut_
    liv[id] = 0; ut_.push(id)
    for (const o of over[id]) rasa(o, ut_)
    return ut_
  }
  const harStod = (b: Bit) => b.under.every((u) => liv[u] > 0)
  return { svep, motSpelare, motSigge, ga, ledigt, iBit, rasa, harStod, murar, sidor, BOLL }
}

/** Hur mycket hen syns och kan träffas. */
export const traffbar = (s: Spelare) => !s.nersnoad && s.fredad <= 0 && s.sno < MEST_SNO
