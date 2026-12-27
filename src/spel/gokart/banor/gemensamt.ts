/**
 * Det som alla banor bygger med: räknehjälp, slingan (var på banan är jag?), rutnätet för krockar, bästa spåret och konturer. Ren räkning.
 * Gatan går exakt samma väg genom koden som innan det fanns fler banor: ändras ett tal här ändras hennes lopp, och det syns i spelprovet `avtryck`.
 */
import { BROMS, DRAG, TJOCK } from '../fysik'
import { TOPPFART, type Bana, type Banpunkt, type Stolpe, type Vagg } from '../typer'

export type Pt = [number, number]
/** Ett rutnät på marken: första rutans hörn, rutans sida i meter och antal rutor. */
export interface Rutnat { x0: number; z0: number; ruta: number; nx: number; nz: number }

// --- Räknehjälp --------------------------------------------------------------------------------------------

export const klamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
export const rikt = (tx: number, tz: number) => Math.atan2(-tx, -tz)
export const langd2 = (a: number, b: number) => Math.sqrt(a * a + b * b) // Math.hypot är tio gånger långsammare
export const avst = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => {
  const ex = bx - ax, ez = bz - az, t = klamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1)
  return langd2(x - ax - ex * t, z - az - ez * t)
}
/** Går sträckan från (ax, az) till (bx, bz) tvärs genom väggen? */
export const korsas = (ax: number, az: number, bx: number, bz: number, w: Vagg) => {
  const ex = bx - ax, ez = bz - az, fx = w.b[0] - w.a[0], fz = w.b[1] - w.a[1], n = ex * fz - ez * fx, dx = w.a[0] - ax, dz = w.a[1] - az, t = (dx * fz - dz * fx) / n, u = (dx * ez - dz * ex) / n
  return t > 0 && t < 1 && u >= 0 && u <= 1
}
export function inne(x: number, z: number, p: readonly (readonly number[])[]) {
  let i = false
  for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > z !== p[b][1] > z && x < ((p[b][0] - p[a][0]) * (z - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) i = !i
  return i
}
/** Flyttar alla kanter `d` meter inåt: kartans konturer följer takfoten, väggen står innanför. */
export function krymp(p: number[][], d: number): Pt[] {
  let yta = 0
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; yta += a[0] * b[1] - b[0] * a[1] })
  const q = p.filter((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.05 }), n = q.length, t = Math.sign(yta) * d
  const kant = q.map((a, i) => { const b = q[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l; return { x: a[0] - uz * t, z: a[1] + ux * t, ux, uz } })
  return q.map((_, i) => {
    const a = kant[(i + n - 1) % n], b = kant[i], k = a.ux * b.uz - a.uz * b.ux
    if (Math.abs(k) < 0.15) return [b.x, b.z]
    const s = ((b.x - a.x) * b.uz - (b.z - a.z) * b.ux) / k
    return [a.x + a.ux * s, a.z + a.uz * s]
  })
}
/** Tar bort punkter som ligger nästan på linjen mellan sina grannar. */
export function glesa(l: Pt[], tal: number): Pt[] {
  if (l.length < 3) return l
  const a = l[0], b = l[l.length - 1]
  let langst = 0, var_ = 0
  for (let i = 1; i < l.length - 1; i++) { const d = avst(l[i][0], l[i][1], a[0], a[1], b[0], b[1]); if (d > langst) { langst = d; var_ = i } }
  if (langst < tal) return [a, b]
  return [...glesa(l.slice(0, var_ + 1), tal).slice(0, -1), ...glesa(l.slice(var_), tal)]
}

/** Hur ojämnt gräset är, meter upp och ner. Några centimeter räcker för att det ska skaka. Mer syns som att hjulen sjunker i den ritade marken. */
export const gupp = (x: number, z: number) => 0.03 * Math.sin(x * 2.3 + z * 0.9) * Math.sin(z * 2.1 - x * 0.7) + 0.015 * Math.sin(x * 4.1 + 1.3) * Math.sin(z * 3.7)

// --- Slingan -----------------------------------------------------------------------------------------------

/** Så långt från mittlinjen (i kvadrat) letar `narmast` igenom hela gatan i stället för runt gissningen: 6,48 m. */
const LANGT = 42
/** På en bana som korsar sig själv är den andra vägen ofta närmare än så. Där gäller gissningen ända till 30 m. */
const VILSE = 900

/**
 * Punkt på banan ur sträcka och sida, och tvärtom. `punkter` ligger jämnt, en ungefär varannan meter.
 * `hojder` = banans höjd i varje punkt, bara för en bana som korsar sig själv.
 */
export function slinga(punkter: readonly Banpunkt[], langd: number, hojder: ArrayLike<number> | null = null): Pick<Bana, 'punkt' | 'narmast'> {
  const n = punkter.length, ds = langd / n
  const punkt: Bana['punkt'] = (s, sida = 0, ut = { x: 0, z: 0, rikt: 0 }) => {
    const u = (((s % langd) + langd) % langd) / ds, i = Math.floor(u) % n, t = u - Math.floor(u), a = punkter[i], b = punkter[(i + 1) % n], tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t, l = Math.hypot(tx, tz)
    ut.x = a.x + (b.x - a.x) * t - (tz / l) * sida
    ut.z = a.z + (b.z - a.z) * t + (tx / l) * sida
    ut.rikt = rikt(tx, tz)
    return ut
  }
  const narmast: Bana['narmast'] = (x, z, gissning, ut = { s: 0, sida: 0, i: 0 }, y) => {
    const d2 = (i: number) => { const p = punkter[i], a = x - p.x, b = z - p.z; return a * a + b * b }
    let i = gissning ?? -1, d = 1e9
    if (i >= 0 && i < n) {
      d = d2(i)
      for (let steg = 1; steg >= -1; steg -= 2) for (let k = 0; k < 8; k++) { const j = (i + steg + n) % n, e = d2(j); if (e >= d) break; i = j; d = e }
    }
    // Ingen gissning, eller långt från gatan: leta igenom allt. Så byter den som genar över triangeln skänkel
    if (hojder) {
      if (d > VILSE) { d = 1e9; for (let j = 0; j < n; j++) { const e = d2(j) + (y === undefined ? 0 : 4 * (y - hojder[j]) ** 2); if (e < d) { d = e; i = j } } }
    } else if (d > LANGT) for (let j = 0; j < n; j++) { const e = d2(j); if (e < d - 0.01) { d = e; i = j } }
    const p = punkter[i], b = punkter[(i + 1) % n], a = punkter[(i + n - 1) % n]
    let langs = (x - p.x) * p.tx + (z - p.z) * p.tz
    const q = langs >= 0 ? b : a, l = Math.abs((q.x - p.x) * p.tx + (q.z - p.z) * p.tz), t = klamp(Math.abs(langs) / l, 0, 1), tx = p.tx + (q.tx - p.tx) * t, tz = p.tz + (q.tz - p.tz) * t
    const mx = p.x + (q.x - p.x) * t, mz = p.z + (q.z - p.z) * t
    langs = p.s + Math.sign(langs) * t * ds
    ut.s = langs < 0 ? langs + langd : langs >= langd ? langs - langd : langs
    ut.sida = (-(x - mx) * tz + (z - mz) * tx) / Math.hypot(tx, tz)
    ut.i = i
    return ut
  }
  return { punkt, narmast }
}

// --- Krockarna ---------------------------------------------------------------------------------------------

/** Rutnät för krockar: varje ruta har allt inom 1,9 m, så att en kart bara slår upp en lista. */
export function krockrutor(vaggar: readonly Vagg[], stolpar: readonly Stolpe[], { x0: X0, z0: Z0, ruta: RUTA, nx: NX, nz: NZ }: Rutnat): Bana['nara'] {
  const RN = 4, W = Math.ceil((NX * RUTA) / RN), HH = Math.ceil((NZ * RUTA) / RN), VV: Vagg[][] = [], SS: Stolpe[][] = [], TOMV: Vagg[] = [], TOMS: Stolpe[] = [], RACK = 1.9
  const ruta = (x: number, z: number) => { const i = Math.floor((x - X0) / RN), j = Math.floor((z - Z0) / RN); return i < 0 || j < 0 || i >= W || j >= HH ? -1 : j * W + i }
  const lagg = <U>(m: U[][], t: U, x0: number, x1: number, z0: number, z1: number, traffar: (x: number, z: number) => boolean) => {
    for (let j = Math.floor((z0 - RACK - Z0) / RN); j <= Math.floor((z1 + RACK - Z0) / RN); j++) for (let i = Math.floor((x0 - RACK - X0) / RN); i <= Math.floor((x1 + RACK - X0) / RN); i++) if (i >= 0 && j >= 0 && i < W && j < HH && traffar(X0 + (i + 0.5) * RN, Z0 + (j + 0.5) * RN)) (m[j * W + i] ??= []).push(t)
  }
  for (const w of vaggar) { const t = w.tjock ?? TJOCK[w.slag]; lagg(VV, w, Math.min(w.a[0], w.b[0]) - t, Math.max(w.a[0], w.b[0]) + t, Math.min(w.a[1], w.b[1]) - t, Math.max(w.a[1], w.b[1]) + t, (x, z) => avst(x, z, w.a[0], w.a[1], w.b[0], w.b[1]) < RACK + RN * 0.71 + t) }
  for (const s of stolpar) lagg(SS, s, s.x - s.r, s.x + s.r, s.z - s.r, s.z + s.r, (x, z) => Math.hypot(x - s.x, z - s.z) < RACK + RN * 0.71 + s.r)
  const svar = { vaggar: TOMV as readonly Vagg[], stolpar: TOMS as readonly Stolpe[] }, flerV: Vagg[] = [], flerS: Stolpe[] = []
  const nara: Bana['nara'] = (x, z, r) => {
    const c = ruta(x, z)
    if (r <= RACK) { svar.vaggar = (c >= 0 && VV[c]) || TOMV; svar.stolpar = (c >= 0 && SS[c]) || TOMS; return svar }
    // Kameran frågar längre bort än så varje bild: samla i samma två listor, de håller till nästa fråga
    flerV.length = flerS.length = 0
    for (let a = x - r; a < x + r + RN; a += RN) for (let b = z - r; b < z + r + RN; b += RN) {
      const d = ruta(Math.min(a, x + r), Math.min(b, z + r)), v = VV[d], s = SS[d]
      if (v) for (const w of v) if (!flerV.includes(w)) flerV.push(w)
      if (s) for (const o of s) if (!flerS.includes(o)) flerS.push(o)
    }
    svar.vaggar = flerV; svar.stolpar = flerS
    return svar
  }
  return nara
}

// --- Bästa spåret ------------------------------------------------------------------------------------------

/**
 * Bästa spåret, det som ger kortast tid: utsida, insida, utsida. Först den jämnaste linjen mellan kanterna, sedan knuffas den bit för bit
 * åt det håll som sänker tiden. Farten är vad greppet tål i varje punkt, sänkt bakåt för bromsen och framåt för gasen.
 */
export function bastaSpar(p: Banpunkt[], grepp: number, hogst: (s: number) => number, lagst?: (s: number) => number) {
  const n = p.length, nx = p.map((q) => -q.tz), nz = p.map((q) => q.tx), marg = 0.75, v = (i: number) => (i >= 0 && i < n ? i : ((i % n) + n) % n)
  const lo = p.map((q) => Math.min(marg - q.vanster, (q.hoger - q.vanster) / 2)), hi = p.map((q) => Math.min(hogst(q.s), Math.max(q.hoger - marg, (q.hoger - q.vanster) / 2)))
  if (lagst) p.forEach((q, i) => { lo[i] = Math.min(hi[i], Math.max(lo[i], lagst(q.s))) })
  const e = new Float64Array(n), X = new Float64Array(n), Z = new Float64Array(n), F = new Float64Array(n), L = new Float64Array(n)
  const satt = (i: number, varde: number) => { e[i] = klamp(varde, lo[i], hi[i]); X[i] = p[i].x + nx[i] * e[i]; Z[i] = p[i].z + nz[i] * e[i] }
  for (let i = 0; i < n; i++) satt(i, 0)
  for (let varv = 0; varv < 150; varv++) for (let i = 0; i < n; i++) {
    const a = v(i - 2), b = v(i - 1), c = v(i + 1), d = v(i + 2)
    satt(i, e[i] + (((4 * (X[b] + X[c]) - X[a] - X[d]) / 6 - X[i]) * nx[i] + ((4 * (Z[b] + Z[c]) - Z[a] - Z[d]) / 6 - Z[i]) * nz[i]) * 1.4)
  }
  /** Tiden från punkt i0 till i1. Skriver farterna i F. */
  const tid = (i0: number, i1: number) => {
    for (let k = i0; k <= i1; k++) {
      const i = v(k), a = v(k - 1), b = v(k + 1), ax = X[i] - X[a], az = Z[i] - Z[a], bx = X[b] - X[i], bz = Z[b] - Z[i], la = langd2(ax, az), lb = langd2(bx, bz)
      L[i] = lb
      F[i] = Math.min(TOPPFART, Math.sqrt(grepp / (Math.abs(ax * bz - az * bx) / (la * lb * ((la + lb) / 2)) + 1e-4)))
    }
    for (let k = i1 - 1; k >= i0; k--) { const i = v(k), b = F[v(k + 1)]; F[i] = Math.min(F[i], Math.sqrt(b * b + 2 * BROMS * 0.7 * L[i])) }
    let t = 0
    for (let k = i0 + 1; k <= i1; k++) { const i = v(k), h = v(k - 1), a = F[h]; F[i] = Math.min(F[i], Math.sqrt(a * a + 2 * DRAG * (1 - (a / TOPPFART) ** 2) * L[h])); t += L[h] / ((a + F[i]) / 2) }
    return t
  }
  const gammal = new Float64Array(64)
  for (const [bredd, knuff] of [[12, 0.5], [8, 0.35], [5, 0.25], [12, 0.2], [8, 0.12], [5, 0.08], [3, 0.05]]) for (let varv = 0; varv < 3; varv++) for (let c = 0; c < n; c += Math.max(1, bredd >> 2)) {
    let bast = tid(c - bredd - 12, c + bredd + 20)
    for (const s of [knuff, -knuff]) {
      for (let k = -bredd; k <= bredd; k++) { const i = v(c + k); gammal[k + bredd] = e[i]; satt(i, e[i] + s * (0.5 + 0.5 * Math.cos((Math.PI * k) / (bredd + 1)))) }
      const t = tid(c - bredd - 12, c + bredd + 20)
      if (t < bast - 1e-6) { bast = t; break }
      for (let k = -bredd; k <= bredd; k++) satt(v(c + k), gammal[k + bredd])
    }
  }
  tid(0, 2 * n)
  tid(n, 3 * n)
  p.forEach((q, i) => { q.spar = e[i]; q.fart = F[i] })
}

// --- Konturer ----------------------------------------------------------------------------------------------

/** Nollinjen i ett fält som slutna eller öppna linjer, i steg om en meter. */
export function konturer(f: Float32Array, { x0: X0, z0: Z0, ruta: RUTA, nx: NX, nz: NZ }: Rutnat): Pt[][] {
  const M = 2, granne = new Map<number, [Pt, number[]]>()
  const nyckel = (i: number, j: number, stod: number) => (j * NX + i) * 2 + stod
  const nollpunkt = (i: number, j: number, stod: number): Pt => {
    const a = f[j * NX + i], b = f[stod ? (j + M) * NX + i : j * NX + i + M], t = klamp(a / (a - b), 0.02, 0.98), x = X0 + (i + 0.5) * RUTA, z = Z0 + (j + 0.5) * RUTA
    return stod ? [x, z + t * M * RUTA] : [x + t * M * RUTA, z]
  }
  const ihop = (a: [number, number, number], b: [number, number, number]) => {
    const ka = nyckel(...a), kb = nyckel(...b)
    if (!granne.has(ka)) granne.set(ka, [nollpunkt(...a), []])
    if (!granne.has(kb)) granne.set(kb, [nollpunkt(...b), []])
    granne.get(ka)![1].push(kb)
    granne.get(kb)![1].push(ka)
  }
  for (let j = 0; j + M < NZ; j += M) for (let i = 0; i + M < NX; i += M) {
    const a = f[j * NX + i] < 0, b = f[j * NX + i + M] < 0, c = f[(j + M) * NX + i + M] < 0, d = f[(j + M) * NX + i] < 0
    const k: [number, number, number][] = []
    if (a !== b) k.push([i, j, 0])
    if (b !== c) k.push([i + M, j, 1])
    if (c !== d) k.push([i, j + M, 0])
    if (d !== a) k.push([i, j, 1])
    for (let q = 0; q + 1 < k.length; q += 2) ihop(k[q], k[q + 1])
  }
  const ut: Pt[][] = [], tagen = new Set<number>()
  // Öppna linjer först (ändar med en granne), sedan slingor
  for (const andar of [true, false]) for (const [k, [, g]] of granne) {
    if (tagen.has(k) || (andar && g.length !== 1)) continue
    const l: Pt[] = []
    let nu: number | undefined = k
    while (nu !== undefined) { tagen.add(nu); const [p, gr]: [Pt, number[]] = granne.get(nu)!; l.push(p); nu = gr.find((q) => !tagen.has(q)) }
    if (!andar) l.push(l[0])
    ut.push(l)
  }
  return ut
}
