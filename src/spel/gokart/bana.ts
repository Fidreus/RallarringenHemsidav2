/**
 * Banan: slingan runt Rallarringen, byggd ur kartan och tomternas mått. Ren räkning, inget Three.js.
 *
 *   skapaBana('dag')           loppets bana: sidogatorna är stängda med halmbalar
 *   skapaBana('dag', 'fri')    hela gatan öppen, med bullar gömda även på sidogatorna
 *   skapaBana('jul', 'fri', true)   på nyår: som i jul, men bandet går runt grannarna som firar på gräset. Loppets bana går aldrig dit
 *
 * Vad som ska ritas: världen ritar redan hus, häck, mur, staket och stolpar. Spelet ritar halm (balar), grans (snitselband på
 * pinnar, så att det inte finns några osynliga väggar), ramper, turboplattor, paket och lösa saker.
 */
import karta from '../../../data/karta.json'
import { BILMATT } from '../../varld/bilar/matt'
import { BILCIRKLAR, GRANNBILAR } from '../../varld/bilar/platser'
import { EGNA, GEMENSAMT, HUSA, HUSB, KARTVAGAR, TOMTER, iVarlden, type Hack, type Trad } from '../../varld/gata/data'
import { hojd as markhojd } from '../../varld/gata/hojd'
import { former, ruta as horn, tillVarlden } from '../../varld/gata/husB/form'
import { PLATSER, type Slag as Julslag } from '../../varld/gata/jul/platser'
import { HINDER } from '../../varld/gata/prylar/hinder'
import { REMSA, sdGata, sdOn } from '../../varld/gatukant'
import { FEST } from '../../varld/nyar/platser'
import { BILAR, ELSKAP, GATLYKTA, GRAS, HACK, HUS64, HUS68, KLOTBUSKE, MURAR, PLANTERING_68, RABATT, SOPKARL, STENBUMLINGAR, TRADGARDSLAMPA, TRIANGEL, type Rekt } from '../../varld/tomt'
import type { Lage } from '../../varld/typer'
import { BROMS, DRAG, GREPP, TJOCK, greppPa } from './fysik'
import {
  TOPPFART, type Bana, type Banpunkt, type Losdel, type P2, type Paketplats, type Ramp, type Siggeplats, type Spellage, type Stolpe, type Turboplatta, type Underlag, type Vagg
} from './typer'

type Pt = [number, number]

// --- Ramen för nr 66 -------------------------------------------------------------------------------------

/** Samma tal som HUS66 i varld/plats.ts, som inte går att läsa härifrån utan Three.js. Spelprovet kontrollerar att de är lika. */
export const RAM66 = { x: -53.092, z: 29.774, rotY: 1.647 }
const C = Math.cos(RAM66.rotY), S = Math.sin(RAM66.rotY)
/** Husramen -> världen, och tillbaka. */
const ur66 = (X: number, Z: number): Pt => [X * C + Z * S + RAM66.x, -X * S + Z * C + RAM66.z]
const till66 = (x: number, z: number): Pt => { const a = x - RAM66.x, b = z - RAM66.z; return [a * C - b * S, a * S + b * C] }
const rekt66 = (r: Rekt): Pt[] => [ur66(r.x0, r.z0), ur66(r.x1, r.z0), ur66(r.x1, r.z1), ur66(r.x0, r.z1)]
// Nr 64: murar och rabatter vid uppfarten, som i mark/former.ts
const MUR64: Rekt[] = [{ x0: 16.4, x1: 20.9, z0: 6.3, z1: 6.6 }, { x0: 20.65, x1: 20.95, z0: 5, z1: 6.3 }, { x0: 16.4, x1: 16.7, z0: 5, z1: 6.3 }, { x0: 22.5, x1: 26.6, z0: 6.15, z1: 6.45 }, { x0: 22.4, x1: 22.7, z0: 4.75, z1: 6.15 }]
const BADD64: Rekt[] = [{ x0: 16.4, x1: 20.9, z0: 5, z1: 6.55 }, { x0: 22.5, x1: 26.6, z0: 4.75, z1: 6.4 }]
/** Buskarna vid nr 64 och 68, som i vaxter/buskar.ts: X, Z och radie i husramen. */
const BUSKAR66: [number, number, number][] = [[17.83, 5.75, 0.6], [22.75, 5.6, 0.55], [-8.55, 4.2, 0.8], [-8.7, 5.3, 0.75], [-9.05, 6.15, 0.65], [-8, 3.25, 0.45], [-9.6, 5, 0.35], [-7.65, 2.1, 0.3], [-5.7, -4.8, 0.45]]
/** Entréstolpar, laddstolpe, tunna, utemöbler och krukor vid 66 och 64, som i hus/matt.ts, mark/prylar.ts och grannar/nara.ts. */
const PRYLAR66: [number, number, number][] = [[6.32, 2.62, 0.1], [21.68, 2.62, 0.1], [-4.9, -0.42, 0.12], [TRADGARDSLAMPA.x, TRADGARDSLAMPA.z, 0.06], [8.02, 0.72, 0.3], [7.2, 0.98, 0.35], [8.98, 0.95, 0.35], [19.6, 0.92, 0.33], [18.75, 0.95, 0.33], [20.42, 1.05, 0.33], [17.97, 0.62, 0.17], [21, 0.6, 0.2]]
/** Julens egna hinder vid nr 66: den stora granen i triangeln, trädgårdsgranen, snögubben och sparken (jul/index.ts). */
const JUL66: [number, number, number][] = [[9, 19, 2], [8.3, 4.6, 0.75], [10.25, 3.45, 0.42], [12.2, 3.2, 0.45]]
/** Radien på det gata/jul ställer ut. En gran räknas ur höjden, marschallerna är låga burkar. */
const JULMATT: Record<Julslag, number> = { gran: 0, ren: 0.45, renbetar: 0.45, snogubbe: 0.42, spark: 0.45, bock: 0.35, ljustrad: 0.12, snolykta: 0.24, nisse: 0.18, brevlada: 0.25, marschall: 0 }

// --- Räknehjälp --------------------------------------------------------------------------------------------

const klamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const rikt = (tx: number, tz: number) => Math.atan2(-tx, -tz)
const langd2 = (a: number, b: number) => Math.sqrt(a * a + b * b) // Math.hypot är tio gånger långsammare
const avst = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => {
  const ex = bx - ax, ez = bz - az, t = klamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1)
  return langd2(x - ax - ex * t, z - az - ez * t)
}
/** Går sträckan från (ax, az) till (bx, bz) tvärs genom väggen? */
const korsas = (ax: number, az: number, bx: number, bz: number, w: Vagg) => {
  const ex = bx - ax, ez = bz - az, fx = w.b[0] - w.a[0], fz = w.b[1] - w.a[1], n = ex * fz - ez * fx, dx = w.a[0] - ax, dz = w.a[1] - az, t = (dx * fz - dz * fx) / n, u = (dx * ez - dz * ex) / n
  return t > 0 && t < 1 && u >= 0 && u <= 1
}
export function inne(x: number, z: number, p: readonly (readonly number[])[]) {
  let i = false
  for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > z !== p[b][1] > z && x < ((p[b][0] - p[a][0]) * (z - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) i = !i
  return i
}
/** Flyttar alla kanter `d` meter inåt: kartans konturer följer takfoten, väggen står innanför. */
function krymp(p: number[][], d: number): Pt[] {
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
function glesa(l: Pt[], tal: number): Pt[] {
  if (l.length < 3) return l
  const a = l[0], b = l[l.length - 1]
  let langst = 0, var_ = 0
  for (let i = 1; i < l.length - 1; i++) { const d = avst(l[i][0], l[i][1], a[0], a[1], b[0], b[1]); if (d > langst) { langst = d; var_ = i } }
  if (langst < tal) return [a, b]
  return [...glesa(l.slice(0, var_ + 1), tal).slice(0, -1), ...glesa(l.slice(var_), tal)]
}

// --- Gatan -----------------------------------------------------------------------------------------------------

const HALV = 3.25 // halva asfaltens bredd, ungefär
interface Vagbit { a: Pt; b: Pt; grupp: number; slinga: boolean; x0: number; x1: number; z0: number; z1: number }
const SLINGA = 56087463 // vägen i kartan. De nio första punkterna är slingan, resten är infarten från söder
const vagbitar: Vagbit[] = []
{
  let grupp = 0
  for (const v of KARTVAGAR) {
    if (v.namn !== 'Rallarringen') continue
    const l = v.linje.map((p): Pt => [p[0], p[1]])
    grupp++
    let fx = 0, fz = 0
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i], n = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / n, uz = (b[1] - a[1]) / n
      if (i > 1 && ux * fx + uz * fz < 0.94) grupp++
      fx = ux; fz = uz
      vagbitar.push({ a, b, grupp, slinga: v.id === SLINGA && i < 9, x0: Math.min(a[0], b[0]) - 19, x1: Math.max(a[0], b[0]) + 19, z0: Math.min(a[1], b[1]) - 19, z1: Math.max(a[1], b[1]) + 19 })
    }
  }
}
/** Ungefärligt avstånd till gatans kant, negativt på gatan: en lika bred väg runt mittlinjen, med rundade innerhörn. Den riktiga kanten är sdGata. */
function sdVag(x: number, z: number, bitar: Vagbit[]) {
  let d = 99, g = 99, nu = -1
  const in_ = () => { const h = Math.max(2.4 - Math.abs(d - g), 0) / 2.4; d = Math.min(d, g) - h * h * 0.6 }
  for (const b of bitar) {
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue
    const e = avst(x, z, b.a[0], b.a[1], b.b[0], b.b[1]) - HALV
    if (e > 16) continue
    if (b.grupp !== nu) { in_(); g = 99; nu = b.grupp }
    if (e < g) g = e
  }
  in_()
  return d
}

/** Mittlinjen: kartans slinga åt andra hållet (medurs), utjämnad till kurvor man kan köra. Hårnålen är en egen båge runt triangelns spets. */
const HARNAL = { x: -37.7, z: 29.6, r: 6.7 }
const MAL66 = 16.5 // mållinjen, X i husramen: precis där nr 66 möter nr 64
function mittlinje() {
  const hor: Pt[] = []
  for (let a = 31; a <= 184; a += 5) hor.push([HARNAL.x + HARNAL.r * Math.cos((a * Math.PI) / 180), HARNAL.z + HARNAL.r * Math.sin((a * Math.PI) / 180)])
  hor.push(ur66(14, 9.7), ur66(41.4, 9.7), [-51.2, -69.4], [-45.4, -72.9], [18.4, -77.9], [23.4, -75.4], [26.6, -69.4])
  hor.push([-22.1, 14])
  const tat: Pt[] = [], steg = 0.5
  hor.forEach((a, i) => { const b = hor[(i + 1) % hor.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / steg)); for (let j = 0; j < n; j++) tat.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]) })
  const n = tat.length, K = 18, vikt = Array.from({ length: 2 * K + 1 }, (_, i) => Math.exp(-(((i - K) * steg) ** 2) / (2 * 3.2 ** 2))), sum = vikt.reduce((a, b) => a + b)
  return tat.map((_, i): Pt => { let x = 0, z = 0; for (let j = -K; j <= K; j++) { const p = tat[(i + j + n) % n], w = vikt[j + K] / sum; x += p[0] * w; z += p[1] * w } return [x, z] })
}

// --- Saker på banan. s = meter från mållinjen, sida = meter åt höger om mittlinjen --------------------------------

/** Snett framför nr 62, mitt på norra gatan och halvvägs ner för östra skänkeln: aldrig mer än tio sekunder mellan raderna. */
const PAKETRADER: { s: number; sidor: number[] }[] = [
  { s: 44, sidor: [-2.1, -0.7, 0.7, 2.1] }, { s: 117, sidor: [-2.5, -1.4] }, { s: 132, sidor: [-2.1, -0.7] }, { s: 233.2, sidor: [-2.1, -0.7, 0.7, 2.1] }
]
/** Alla ligger vid sidan av bästa spåret, så att farten kostar en liten omväg. */
const PLATTOR: { s: number; sida: number }[] = [{ s: 27, sida: 2 }, { s: 117, sida: 1.9 }, { s: 177.2, sida: 2 }, { s: 249.2, sida: 2 }]

const X0 = -135, Z0 = -145, RUTA = 0.5, NX = 510, NZ = 480 // rutnätet över gatan, 255 x 240 m
const SLAG: Underlag[] = ['gras', 'asfalt', 'sten', 'grus', 'rabatt'], KOD: Record<string, number> = { gräs: 0, gras: 0, asfalt: 1, marksten: 2, sten: 2, platta: 2, trä: 2, tra: 2, grus: 3, rabatt: 4 }

const klara = new Map<string, Bana>()
/** Banan ändras aldrig när den väl är byggd, så samma bana lämnas ut nästa gång. Första bygget tar något hundratal millisekunder. */
export function skapaBana(arstid: Lage, lage: Spellage = 'lopp', nyar = false): Bana {
  nyar &&= lage === 'fri'
  const nyckel = `${arstid} ${lage === 'fri'} ${nyar}`, b = klara.get(nyckel) ?? bygg(arstid, lage, nyar)
  klara.set(nyckel, b)
  return b
}

/** Så breda ritas häckarna (gata/vaxter/plan.ts). */
const hackbredd = (h: Hack) => Math.max(0.55, h.bredd ?? 1.2)

function bygg(arstid: Lage, lage: Spellage, nyar: boolean): Bana {
  const oppen = lage === 'fri', kartlagt = new Set(TOMTER.map((t) => t.nr))

  // --- Underlaget -------------------------------------------------------------------------------------------
  const mark = new Uint8Array(NX * NZ), vag = new Float32Array(NX * NZ).fill(20)
  const cell = (x: number, z: number) => { const i = Math.floor((x - X0) / RUTA), j = Math.floor((z - Z0) / RUTA); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i }
  const iX = (x: number) => klamp(Math.floor((x - X0) / RUTA), 0, NX - 1), iZ = (z: number) => klamp(Math.floor((z - Z0) / RUTA), 0, NZ - 1)
  /** Går igenom alla rutor i en låda. */
  const lada = (x0: number, x1: number, z0: number, z1: number, f: (c: number, x: number, z: number) => void) => {
    for (let j = iZ(z0), b = iZ(z1); j <= b; j++) for (let i = iX(x0), e = iX(x1); i <= e; i++) f(j * NX + i, X0 + (i + 0.5) * RUTA, Z0 + (j + 0.5) * RUTA)
  }
  /** Målar en yta. På körbanan får bara asfalt och plattor ligga: plattgången på västra skänkeln går en bit ut där asfalten gick förr. */
  const mala = (p: readonly (readonly number[])[], slag: number) => {
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1])
    lada(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), (c, x, z) => { if ((vag[c] >= 0 || slag === 1 || slag === 2) && inne(x, z, p)) mark[c] = slag })
  }
  // Uppfarter vid husen som inte är kartlagda: från garaget rakt mot gatan, lika breda som i världen
  const byggnader = karta.byggnader as { nr?: number; horTill?: number; kontur: number[][] }[]
  for (const b of byggnader) {
    if (!b.horTill || kartlagt.has(b.horTill) || EGNA.has(b.horTill)) continue
    const mx = b.kontur.reduce((s, p) => s + p[0], 0) / b.kontur.length, mz = b.kontur.reduce((s, p) => s + p[1], 0) / b.kontur.length
    let bast = 32, tx = 0, tz = 0
    for (const v of vagbitar) {
      const ex = v.b[0] - v.a[0], ez = v.b[1] - v.a[1], t = klamp(((mx - v.a[0]) * ex + (mz - v.a[1]) * ez) / (ex * ex + ez * ez), 0, 1), px = v.a[0] + ex * t, pz = v.a[1] + ez * t, d = Math.hypot(px - mx, pz - mz)
      if (d < bast) { bast = d; tx = px; tz = pz }
    }
    if (bast < 32) { const ux = (tx - mx) / bast, uz = (tz - mz) / bast; mala([[mx - uz * 3, mz + ux * 3], [mx + uz * 3, mz - ux * 3], [tx + uz * 3, tz - ux * 3], [tx - uz * 3, tz + ux * 3]], 2) }
  }
  for (const v of vagbitar) lada(v.x0 + 11, v.x1 - 11, v.z0 + 11, v.z1 - 11, (c, x, z) => {
    if (vag[c] < 20) return
    const P = till66(x, z), d = sdGata(P[0], P[1]), on = sdOn(P[0], P[1])
    vag[c] = Math.min(19.9, d < 6 ? d : Math.max(6, sdVag(x, z, vagbitar)))
    if (vag[c] < 0) mark[c] = 1
    else if (on < 0 && on > -REMSA) mark[c] = 2 // den armerade remsan runt ön
  })
  for (const y of [...TOMTER, GEMENSAMT].flatMap((t) => t.ytor)) if (y.slag in KOD) mala(y.poly, KOD[y.slag])
  // Nr 64-68, uppmätta
  mala(rekt66({ x0: -6.2, x1: 5.8, z0: 0, z1: 7 }), 2)
  mala(rekt66({ x0: 14.6, x1: 32, z0: -0.3, z1: 7 }), 2)
  mala(([[-6.25, -4.9], [-9, 0], [-8.4, 1.7], [-10.9, 6.3], [-11.4, 8.6], [-16, 8], [-27, -1.5], [-14.97, 1.09]] as Pt[]).map((p) => ur66(...p)), 2)
  for (const r of [RABATT, PLANTERING_68, ...BADD64]) mala(rekt66(r), 4)
  for (const r of GRAS) mala(rekt66(r), 0)
  /** 0 på hårt underlag, 1 ute på gräset, mjukt däremellan. */
  const ojamn = new Float32Array(NX * NZ)
  for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (mark[(j + b) * NX + i + a] === 0) n++; ojamn[j * NX + i] = n === 9 ? 1 : 0 }
  const triangel = TRIANGEL.map(([X, Z]) => ur66(X, Z))
  const hojd = (x: number, z: number) => {
    const u = (x - X0) / RUTA - 0.5, v = (z - Z0) / RUTA - 0.5, i = Math.floor(u), j = Math.floor(v)
    const y = markhojd(x, z)
    if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return y
    const a = u - i, b = v - j, c = j * NX + i, o = (ojamn[c] * (1 - a) + ojamn[c + 1] * a) * (1 - b) + (ojamn[c + NX] * (1 - a) + ojamn[c + NX + 1] * a) * b
    // Några centimeter räcker för att det ska skaka. Mer syns som att hjulen sjunker i den ritade marken
    return o === 0 ? y : y + o * (0.03 * Math.sin(x * 2.3 + z * 0.9) * Math.sin(z * 2.1 - x * 0.7) + 0.015 * Math.sin(x * 4.1 + 1.3) * Math.sin(z * 3.7))
  }

  // --- Mittlinjen ------------------------------------------------------------------------------------------------
  const tat = mittlinje(), N = tat.length, mal = ur66(MAL66, 9.7), upp = new Float64Array(N + 1)
  let nolla = 0
  tat.forEach((p, i) => { if (Math.hypot(p[0] - mal[0], p[1] - mal[1]) < Math.hypot(tat[nolla][0] - mal[0], tat[nolla][1] - mal[1])) nolla = i })
  const T = (i: number) => tat[(nolla + i) % N]
  for (let i = 1; i <= N; i++) upp[i] = upp[i - 1] + Math.hypot(T(i)[0] - T(i - 1)[0], T(i)[1] - T(i - 1)[1])
  const langd = upp[N], n = Math.round(langd / 2), ds = langd / n
  const vid = (() => { let k = 0; return (s: number): Pt => { while (k > 0 && upp[k] > s) k--; while (upp[k + 1] < s) k++; const t = (s - upp[k]) / (upp[k + 1] - upp[k]), a = T(k), b = T(k + 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] } })()
  const punkter: Banpunkt[] = Array.from({ length: n }, (_, i) => { const [x, z] = vid(i * ds); return { x, z, s: i * ds, tx: 0, tz: 0, vanster: HALV, hoger: HALV, krok: 0, spar: 0, fart: TOPPFART } })
  const runt = (i: number) => punkter[((i % n) + n) % n]
  punkter.forEach((p, i) => { const a = runt(i - 1), b = runt(i + 1), l = Math.hypot(b.x - a.x, b.z - a.z); p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l })
  punkter.forEach((p, i) => { const a = runt(i - 1), b = runt(i + 1); p.krok = -(a.tx * b.tz - a.tz * b.tx) / (2 * ds) })
  const punkt: Bana['punkt'] = (s, sida = 0, ut = { x: 0, z: 0, rikt: 0 }) => {
    const u = (((s % langd) + langd) % langd) / ds, i = Math.floor(u) % n, t = u - Math.floor(u), a = punkter[i], b = punkter[(i + 1) % n], tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t, l = Math.hypot(tx, tz)
    ut.x = a.x + (b.x - a.x) * t - (tz / l) * sida
    ut.z = a.z + (b.z - a.z) * t + (tx / l) * sida
    ut.rikt = rikt(tx, tz)
    return ut
  }
  const narmast: Bana['narmast'] = (x, z, gissning, ut = { s: 0, sida: 0, i: 0 }) => {
    const d2 = (i: number) => { const p = punkter[i], a = x - p.x, b = z - p.z; return a * a + b * b }
    let i = gissning ?? -1, d = 1e9
    if (i >= 0 && i < n) {
      d = d2(i)
      for (let steg = 1; steg >= -1; steg -= 2) for (let k = 0; k < 8; k++) { const j = (i + steg + n) % n, e = d2(j); if (e >= d) break; i = j; d = e }
    }
    // Ingen gissning, eller långt från gatan: leta igenom allt. Så byter den som genar över triangeln skänkel
    if (d > 42) for (let j = 0; j < n; j++) { const e = d2(j); if (e < d - 0.01) { d = e; i = j } }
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

  // --- Väggar och stolpar ---------------------------------------------------------------------------------------------
  let vaggar: Vagg[] = []
  let stolpar: Stolpe[] = []
  const rad = (l: readonly (readonly number[])[], slag: Vagg['slag'], tjock?: number, sluten = false) => {
    for (let i = sluten ? 0 : 1; i < l.length; i++) { const a = l[(i + l.length - 1) % l.length], b = l[i]; vaggar.push({ a: [a[0], a[1]], b: [b[0], b[1]], slag, ...(tjock === undefined ? {} : { tjock }) }) }
  }
  const husytor: Pt[][] = []
  const hus = (p: Pt[]) => { husytor.push(p); rad(p, 'hus', undefined, true) }
  const h66 = (p: readonly (readonly [number, number])[]) => hus(p.map((q) => ur66(q[0], q[1])))
  h66([[-3.82, 0], [0, 0], [0, 2.72], [4.23, 2.72], [4.23, 0], [9.97, 0], [9.97, -10.39], [-3.82, -10.39]])
  h66([[28, 0], [28, 2.72], [23.77, 2.72], [23.77, 0], [18.03, 0], [18.03, -10.39], [28, -10.39]])
  h66(HUS64.garage)
  h66(HUS68.kontur)
  const stolpe = (x: number, z: number, r: number, slag: Stolpe['slag']) => { stolpar.push({ x, z, r, slag }) }
  // Uppmätta hus står där världen ritar dem, de andra (radhusen och villorna runt om) där kartan har dem
  for (const h of HUSA) {
    if (EGNA.has(h.nr)) continue
    const i = ([X, Z]: Pt): Pt => iVarlden(h.plats, X, Z), g = h.garage, x0 = g?.X0 ?? -3.82, z0 = g?.Z0 ?? -10.39, z1 = g?.Z1 ?? 0, bak = h.bakut
    hus(([[0, 0], [0, 2.72], [4.23, 2.72], [4.23, 0], [9.97, 0], [9.97, -10.39], ...(bak ? [[bak.X1, -10.39], [bak.X1, -10.39 - bak.djup], [bak.X0, -10.39 - bak.djup], [bak.X0, -10.39]] : []), [0, -10.39]] as Pt[]).map(i))
    if (g && g.slag !== 'inget') {
      rad(([[0, z0], [x0, z0], [x0, z1]] as Pt[]).map(i), 'hus')
      // En carport är öppen framåt: där går det att köra in
      if (g.slag === 'garage') rad(([[x0, z1], [0, z1]] as Pt[]).map(i), 'hus')
    }
    for (const t of h.tillbyggt ?? []) if (t.slag === 'uterum' || t.slag === 'förråd') hus(t.poly.map(i))
    for (const [X, Z] of h.entre?.stolpar ?? []) stolpe(...i([X, Z]), 0.1, 'annat')
  }
  // Typ B och C: världens egna väggar runt de slutna rummen. Under carportens och entréns tak är det öppet mellan stolparna
  for (const f of former()) {
    for (const d of f.delar) for (const r of d.rum) hus(horn(r).map((p) => tillVarlden(f.ram, p)))
    for (const o of f.fack) for (const p of o.stolpar) stolpe(...tillVarlden(f.ram, p), 0.1, 'annat')
  }
  const husnr = new Set([...EGNA, ...HUSA.map((h) => h.nr), ...HUSB.map((h) => h.nr)])
  for (const b of byggnader) if (!husnr.has(b.nr ?? b.horTill ?? 0) && cell(b.kontur[0][0], b.kontur[0][1]) >= 0) hus(krymp(b.kontur, 0.62))
  for (const m of [...MURAR, ...MUR64]) { const lang = m.x1 - m.x0 > m.z1 - m.z0, x = (m.x0 + m.x1) / 2, z = (m.z0 + m.z1) / 2, t = (lang ? m.z1 - m.z0 : m.x1 - m.x0) / 2; rad(lang ? [ur66(m.x0 + t, z), ur66(m.x1 - t, z)] : [ur66(x, m.z0 + t), ur66(x, m.z1 - t)], 'mur', t) }
  /** Häcken slutar tvärt i världen men en vägg slutar runt: den kortas i ändarna så att inget står kvar i luften utanför. */
  const hack = (l: readonly Pt[], bredd: number) => {
    const t = bredd / 2, in_ = (a: Pt, b: Pt): Pt => { const n = langd2(b[0] - a[0], b[1] - a[1]), k = Math.min(0.45, (t * 0.7) / n); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] }, n = l.length - 1
    rad(l.map((p, i) => (i === 0 ? in_(p, l[1]) : i === n ? in_(p, l[n - 1]) : p)), 'hack', t)
  }
  hack([ur66(14, HACK.z0), ur66(14, HACK.z1)], HACK.x1 - HACK.x0)
  const st = (X: number, Z: number, r: number, slag: Stolpe['slag']) => stolpe(...ur66(X, Z), r, slag)
  st(KLOTBUSKE.x + 0.08, KLOTBUSKE.z + 0.38, KLOTBUSKE.r * 0.74, 'buske') // i jämnhöjd med balarna bredvid: de yttersta kvistarna får man skrapa i
  st(ELSKAP.x, ELSKAP.z, 0.25, 'annat')
  st(GATLYKTA.x, GATLYKTA.z, 0.1, 'lykta')
  for (const [X, Z, r] of BUSKAR66) st(X, Z, r, 'buske')
  for (const [X, Z, r] of PRYLAR66) st(X, Z, r, 'annat')
  for (const s of SOPKARL) st(s.x, s.z, 0.36, 'annat')
  for (const s of STENBUMLINGAR) st(s.x, s.z, s.r, 'sten')
  // Bilarna på uppfarten, 4,7 x 1,9 m: tre cirklar räcker
  for (const b of Object.values(BILAR)) for (const d of [-1.45, 0, 1.45]) st(b.x, b.z + d, 0.93, 'bil')
  for (const [x, z, r] of BILCIRKLAR) stolpe(x, z, r, 'bil') // grannarnas
  // Och deras hörn, som cirklarna annars rundar av så mycket att karten hinner in i plåten
  for (const { modell, x, z, yaw } of GRANNBILAR) for (const a of [-1, 1]) for (const b of [-1, 1]) { const u = a * (BILMATT[modell].langd / 2 - 0.35), v = b * (BILMATT[modell].bredd / 2 - 0.35); stolpe(x + Math.sin(yaw) * u + Math.cos(yaw) * v, z + Math.cos(yaw) * u - Math.sin(yaw) * v, 0.35, 'bil') }
  if (arstid === 'jul') {
    JUL66.forEach(([X, Z, r], i) => st(X, Z, r, i < 2 ? 'trad' : 'annat'))
    for (const [nr, slag, x, z, matt] of PLATSER) if (slag !== 'marschall') stolpe(x, z, slag !== 'gran' ? JULMATT[slag] : nr ? matt * 0.3 : 2.1, slag === 'gran' ? 'trad' : 'annat')
  }

  // De höga lövträden i triangeln har två stammar bredvid varandra
  const stam = (q: Trad) => stolpe(q.x, q.z, q.slag === 'tuja' ? q.kronradie * 0.85 : q.slag === 'lövträd' && q.hojd > 15 ? 0.52 : 0.12 + 0.011 * q.hojd, 'trad')
  // Det som växer, med samma urval som gata/vaxter/plan.ts. Örter under en halvmeter går att köra i
  for (const t of TOMTER) {
    for (const b of t.bodar) hus(krymp(b.poly, 0.25))
    for (const q of t.trad) stam(q)
    if (EGNA.has(t.nr)) continue
    for (const h of t.hackar) hack(h.linje, hackbredd(h))
    for (const b of t.buskar) if (b.hojd > 0.5 && !t.trad.some((q) => langd2(q.x - b.x, q.z - b.z) < 0.8)) stolpe(b.x, b.z, b.art === 'tall' ? 0.2 : b.radie * 0.85, 'buske')
  }
  for (const h of GEMENSAMT.hackar) hack(h.linje, hackbredd(h))
  for (const q of GEMENSAMT.trad) stam(q)
  // Allt som gatuprylarna ställer ut: lyktor, staket, murar, stenar, brevlådor, skåp, möbler. Kantstenar kör man över
  for (const h of HINDER) {
    if (h.h < 0.16) continue
    if (h.form === 'cirkel') { stolpe(h.x, h.z, h.r, h.slag === 'lykta' || h.slag === 'sten' ? h.slag : 'annat'); continue }
    const lang = h.l >= h.b, v = lang ? h.v : h.v + Math.PI / 2, t = Math.min(h.l, h.b) / 2, d = Math.max(h.l, h.b) / 2 - t, x = Math.cos(v) * d, z = Math.sin(v) * d
    rad([[h.x - x, h.z - z], [h.x + x, h.z + z]], h.slag === 'mur' ? 'mur' : 'staket', t)
  }
  const fasta = vaggar.length

  // --- Spelets egna hinder ----------------------------------------------------------------------------------------------
  const ramper: Ramp[] = [{ x: RAMP.x + (RAMP.tx * RAMP.langd) / 2, z: RAMP.z + (RAMP.tz * RAMP.langd) / 2, rikt: rikt(RAMP.tx, RAMP.tz), bredd: RAMP.bredd, langd: RAMP.langd, hojd: RAMP.hojd }, { ...punkt(FARTGUPP.s, FARTGUPP.sida), bredd: 2.6, langd: 2.4, hojd: 0.5 }]
  /** Fri asfalt från mittlinjen och åt ena hållet, med plats för en halv kart till det fasta. */
  const ledig = (s: number, sida: number) => {
    let d = 0
    for (; d < HALV; d += 0.1) { const p = punkt(s, sida * d), c = cell(p.x, p.z); if (vag[c] >= -0.1 || vaggar.some((w) => avst(p.x, p.z, w.a[0], w.a[1], w.b[0], w.b[1]) < 0.5 + (w.tjock ?? TJOCK[w.slag])) || stolpar.some((o) => langd2(o.x - p.x, o.z - p.z) < 0.5 + o.r)) break }
    return d
  }
  bygghinder(punkt, oppen, rad, ledig)
  // Skylten som säger vad rampen är till för, på insidan av svängen upp, där ingen kör
  stolpar.push({ x: RAMP.x + RAMP.tx * 1.7 - RAMP.tz * 2, z: RAMP.z + RAMP.tz * 1.7 + RAMP.tx * 2, r: 0.2, slag: 'skylt' })
  // Och de som varnar för Sigge. I fri körning strosar han var som helst, då hjälper ingen skylt
  const sigge: Siggeplats[] = oppen ? [] : SIGGE.map(({ skylt: [s, sida], ...o }) => { const { x, z } = punkt(s, sida); return { ...o, skylt: { x, z } } })
  for (const { skylt } of sigge) stolpar.push({ x: skylt.x, z: skylt.z, r: 0.2, slag: 'skylt' })

  // Snitselband runt hela banan. I loppet 3,4 m utanför asfalten: plats att köra brett och komma tillbaka, men inte att fastna i någons
  // trädgård. I triangelns södra spets går det 7,5 m in, så att genvägen får plats. När hela gatan är öppen är det 7,5 m överallt,
  // till där husen börjar, och bandet tar slut före den stora vägen i väster och cykelvägen i öster
  const bredd = (x: number, z: number) => oppen ? 7.5 - 3 * Math.max(0, z > 60 ? -86 - x : z > -90 ? x - 97 : 0) : 3.4 + (z > 4 && inne(x, z, triangel) ? 4.1 * Math.min(1, (z - 4) / 6) : 0)
  const bitar = oppen ? vagbitar : vagbitar.filter((b) => b.slinga), falt = new Float32Array(NX * NZ).fill(9)
  const tomtvagg = oppen ? [] : vaggar.slice(0, fasta).filter((w) => w.slag !== 'hus' && [0, 0.25, 0.5, 0.75, 1].some((t) => { const c = cell(w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t); return c >= 0 && vag[c] < 6 }))
  /** Bakom en häck eller mur sett från vägen. Dit går bandet inte i loppet, för där sitter man bara fast. */
  const bakom = (x: number, z: number) => {
    let d = 99, px = 0, pz = 0
    for (const v of bitar) {
      const ex = v.b[0] - v.a[0], ez = v.b[1] - v.a[1], t = klamp(((x - v.a[0]) * ex + (z - v.a[1]) * ez) / (ex * ex + ez * ez), 0, 1), qx = v.a[0] + ex * t, qz = v.a[1] + ez * t, e = langd2(x - qx, z - qz)
      if (e < d) { d = e; px = qx; pz = qz }
    }
    for (const w of tomtvagg) if (Math.min(w.a[0], w.b[0]) <= Math.max(x, px) && Math.max(w.a[0], w.b[0]) >= Math.min(x, px) && Math.min(w.a[1], w.b[1]) <= Math.max(z, pz) && Math.max(w.a[1], w.b[1]) >= Math.min(z, pz) && korsas(x, z, px, pz, w)) return true
    return false
  }
  for (const v of bitar) lada(v.x0 + 6, v.x1 - 6, v.z0 + 6, v.z1 - 6, (c, x, z) => {
    if (falt[c] < 9) return
    falt[c] = Math.min(8.9, sdVag(x, z, bitar) - bredd(x, z))
    if (nyar) falt[c] = Math.max(falt[c], FEST.r + 0.7 - langd2(x - FEST.x, z - FEST.z)) // armlängds avstånd till dem som står ytterst
    if (!oppen && falt[c] < 0 && vag[c] > 0 && bakom(x, z)) falt[c] = 0.5
  })
  const band = konturer(falt)
  const forst = vaggar.length
  for (const l of band) rad(l, 'grans')

  // Vart når en kart? Fyll från mållinjen och släng allt som ingen kan röra. Fyllningen är smalare än en kart, så att en trång glipa
  // mellan två rutor räknas som öppen: hellre en vägg för mycket än ett hål
  const stopp = new Uint8Array(NX * NZ), nadd = new Uint8Array(NX * NZ), SMAL = 0.25 // stopp: 1 = för nära för en kart, 2 = för nära för fyllningen
  const spar = (c: number, d: number) => { if (d < SMAL) stopp[c] = 2; else if (d < 0.5 && !stopp[c]) stopp[c] = 1 }
  for (const w of vaggar) { const t = w.tjock ?? TJOCK[w.slag], r = 0.5 + t; lada(Math.min(w.a[0], w.b[0]) - r, Math.max(w.a[0], w.b[0]) + r, Math.min(w.a[1], w.b[1]) - r, Math.max(w.a[1], w.b[1]) + r, (c, x, z) => { if (stopp[c] < 2) spar(c, avst(x, z, w.a[0], w.a[1], w.b[0], w.b[1]) - t) }) }
  for (const s of stolpar) { const r = 0.5 + s.r; lada(s.x - r, s.x + r, s.z - r, s.z + r, (c, x, z) => spar(c, langd2(x - s.x, z - s.z) - s.r)) }
  const ko = [cell(punkter[0].x, punkter[0].z)]
  nadd[ko[0]] = 1
  while (ko.length) { const c = ko.pop()!; for (const d of [c - 1, c + 1, c - NX, c + NX]) if (d >= 0 && d < stopp.length && !nadd[d] && stopp[d] < 2) { nadd[d] = 1; ko.push(d) } }
  const nara_ = (x: number, z: number, r: number) => { let ja = false; lada(x - r, x + r, z - r, z + r, (c) => { if (nadd[c]) ja = true }); return ja }
  const nas = (w: Vagg) => { const l = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), k = Math.ceil(l / 0.5), r = 0.9 + (w.tjock ?? TJOCK[w.slag]); for (let i = 0; i <= k; i++) if (nara_(w.a[0] + ((w.b[0] - w.a[0]) * i) / k, w.a[1] + ((w.b[1] - w.a[1]) * i) / k, r)) return true; return false }
  const egna = vaggar.slice(fasta, forst)
  vaggar = [...vaggar.slice(0, fasta).filter(nas), ...egna]
  // Banden delas där de går genom hus eller bakom en häck, och rätas ut så att pinnarna hamnar lagom glest
  for (const l of band) {
    let bit: Pt[] = []
    const klar = () => { if (bit.length > 1) rad(glesa(bit, 0.2), 'grans'); bit = [] }
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2
      // En häck eller mur längs vägen stänger själv, där behövs inget band
      const dubbel = !oppen && tomtvagg.some((w) => {
        const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], l = langd2(ex, ez), langs = ((mx - w.a[0]) * ex + (mz - w.a[1]) * ez) / l
        return langs > 0 && langs < l && Math.abs(ex * (b[0] - a[0]) + ez * (b[1] - a[1])) > 0.75 * l * langd2(b[0] - a[0], b[1] - a[1]) && Math.abs(ex * (mz - w.a[1]) - ez * (mx - w.a[0])) / l < 0.9 + (w.tjock ?? TJOCK[w.slag])
      })
      if (!dubbel && nara_(mx, mz, 1.6) && !husytor.some((h) => inne(mx, mz, h))) { if (!bit.length) bit.push(a); bit.push(b) } else klar()
    }
    klar()
  }
  stolpar = stolpar.filter((s) => nara_(s.x, s.z, s.r + 0.9))

  // Körbanans kanter: det bredaste fria stycket av asfalten tvärs över gatan. I slalomen ligger det helt på ena sidan om mittlinjen
  const delad = (s: number) => s > DELNING.s0 - 6 && s < DELNING.s1 + 3
  const P = { x: 0, z: 0, rikt: 0 }, TVARS = 71, sparrat = new Uint8Array(4 * n * TVARS) // fyra rader per punkt, var tjugonde centimeter tvärs över
  for (let i = 0; i < 4 * n; i++) {
    const s = (i * ds) / 4, c = Math.cos(punkt(s, 0, P).rikt), z = Math.sin(P.rikt)
    for (let k = 0; k < TVARS; k++) { const d = (k - 35) * 0.2, r = cell(P.x + c * d, P.z - z * d); sparrat[i * TVARS + k] = r >= 0 && vag[r] < 0 && (!stopp[r] || (delad(s) && Math.abs(d) < 1.6)) ? 0 : 1 }
  }
  punkter.forEach((p, i) => {
    let bast = [35, 35], fran = -1
    for (let k = 0; k <= TVARS; k++) {
      let fri = k < TVARS
      for (let j = -3; fri && j <= 3; j++) if (sparrat[((i * 4 + j + 4 * n) % (4 * n)) * TVARS + k]) fri = false
      if (fri) { if (fran < 0) fran = k } else if (fran >= 0) { if (k - 1 - fran > bast[1] - bast[0]) bast = [fran, k - 1]; fran = -1 }
    }
    p.vanster = (35 - bast[0]) * 0.2
    p.hoger = (bast[1] - 35) * 0.2
  })
  bastaSpar(punkter, GREPP * greppPa('dag'), (s) => (delad(s) ? -1.35 : 9))

  // --- Rutnät för krockar: varje ruta har allt inom 1,9 m, så att en kart bara slår upp en lista --------------------------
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

  // --- Saker -------------------------------------------------------------------------------------------------------------------
  const start = Array.from({ length: 6 }, (_, i) => punkt(-2.4 - i * 1.9, i % 2 ? 1.35 : -1.35))
  const paket: Paketplats[] = []
  for (const r of PAKETRADER) for (const sida of r.sidor) { const p = punkt(r.s, sida); paket.push({ id: paket.length, x: p.x, z: p.z }) }
  const turbo: Turboplatta[] = PLATTOR.map((t) => ({ ...punkt(t.s, t.sida), bredd: 1.7, langd: 2.4 }))
  const losa: Losdel[] = []
  const los = (slag: Losdel['slag'], x: number, z: number, bara?: Lage) => { const c = cell(x, z); if (c >= 0 && nadd[c] && !stopp[c] && !losa.some((l) => Math.hypot(l.x - x, l.z - z) < 0.45) && (!bara || bara === arstid)) losa.push({ id: losa.length, x, z, rikt: ((losa.length * 2.4) % 6.28) - 3.14, slag, ...(bara ? { bara } : {}) }) }
  losaSaker(punkt, los)
  // Bullarna flyttas till närmaste fria plats, om en häck eller buske råkar växa där
  const gomda = (oppen ? GOMDA_FRI : GOMDA).map(([x, z]): P2 => {
    const plats = (a: number, b: number) => { let ja = true; lada(a - 0.6, a + 0.6, b - 0.6, b + 0.6, (c) => { if (!nadd[c] || stopp[c]) ja = false }); return ja }
    for (let r = 0; r < 8; r += 0.4) for (let v = 0; v < 6.28; v += r ? 0.5 / r : 7) { const a = x + r * Math.cos(v), b = z + r * Math.sin(v); if (plats(a, b)) return [a, b] }
    return [x, z]
  })

  return {
    langd, punkter, start, vaggar, stolpar, losa, ramper, turbo, paket, gomda, sigge, narmast, punkt, hojd, nara,
    underlag: (x, z) => { const c = cell(x, z); return c < 0 ? 'gras' : SLAG[mark[c]] }
  }
}

/** Gömda bullar i loppets bana och på hela gatan. */
const GOMDA: Pt[] = [[-33.7, 7.2], [-37.6, -17.6], ur66(30.6, 1.4), [-54.4, -27], [-42.6, -60], [-57.4, -69.5], [-14, -82.4], [31.6, -66.6], [9.4, -30.6], [-37, 44.6]]
/** Under björken, bakom muren på nr 66, vändplatsen i norr, skogsgatan, mot stora vägen, vid cykelvägen och på en handfull uppfarter. */
const GOMDA_FRI: Pt[] = [[-33.7, 7.2], ur66(12, 4.4), [86.5, -126.5], [-84.5, -96], [-83, 80], [94, -71], [50.6, -99], [-62, 69.5], [-29, -80.5], [3, -42]]

/** Rampen över triangeln: foten, riktningen (mot väster och lite norr) och måtten. Balarna står drygt 4 m bort: i vanlig fart landar man i dem, med turbo går det över. */
const RAMP = { x: -32.3, z: 17, tx: -0.87, tz: -0.493, bredd: 2.6, langd: 3, hojd: 1 }
/** En låg ramp före nordvästra hörnet, på ytterspåret. Tryck på sladden i luften så blir landningen en liten turbo. */
const FARTGUPP = { s: 55, sida: 1.7 }
/** Halmbalar som smalnar av gatan växelvis: sträcka och sida. Lagom tätt för ett S i nästan full fart. */
const SLALOM: [s: number, sida: -1 | 1][] = [[186.2, 1], [200.7, -1], [215.2, 1]]
/**
 * Där Sigge sätter sig: på de två raksträckorna där man ser honom på nästan trettio meters håll, och båda sidor är fria. På västra skänkeln
 * mellan paketen och guppet och först från andra varvet (före första kurvan på första varvet är alla i klunga), och i god tid för den som kommer flygande över triangeln.
 */
const SIGGE: { s: number; hem: [number, number]; varning: number; fran: number; skylt: [s: number, sida: number] }[] = [
  { s: 50, hem: [-3.7, 3.7], varning: 105, fran: 1, skylt: [23.4, 3.9] },
  { s: 239.7, hem: [-4.6, 4.8], varning: 74, fran: 0, skylt: [211.2, 4.05] }
]
/** Delningen på norra gatan: till vänster ligger paketen, till höger turboplattan. */
const DELNING = { s0: 114, s1: 120 }

function bygghinder(punkt: Bana['punkt'], oppen: boolean, rad: (l: Pt[], slag: 'halm' | 'grans') => void, ledig: (s: number, sida: number) => number) {
  const pt = (s: number, sida: number): Pt => { const p = punkt(s, sida); return [p.x, p.z] }
  const bage = (s0: number, s1: number, sida: (t: number) => number) => { const k = Math.ceil((s1 - s0) / 2); return Array.from({ length: k + 1 }, (_, i) => pt(s0 + ((s1 - s0) * i) / k, sida(i / k))) }
  const buk = (t: number) => Math.sin(Math.PI * t)
  if (!oppen) {
    // Ytterkurvorna stänger sidogatorna. Balarna buktar ut lite så att det finns plats att gå brett, och börjar snett utifrån
    // så att den som redan ligger utanför asfalten leds in igen i stället för att hamna bakom dem
    // Den första går vidare fram till staketet, annars fastnar man på uppfarten bakom den
    rad([pt(64.5, -7), ...bage(68, 93, (t) => -(3.6 + 0.5 * buk(t))), pt(97, -3.7), pt(101.2, -3.95)], 'halm')
    rad([pt(143.5, -7), ...bage(147, 176.2, (t) => -(3.6 + 0.9 * buk(t)))], 'halm')
    // Hårnålen: en vid båge som slutar längs uppfarten på nr 66, så att den som går för brett glider ut på raksträckan i stället för in i bilarna.
    // Den går i en jämn sväng innanför soptunnorna: en knick där blir en ficka som nybörjaren kör in i varv efter varv
    rad([...Array.from({ length: 9 }, (_, i): Pt => { const a = ((42 + i * 9.6) * Math.PI) / 180; return [HARNAL.x + 12 * Math.cos(a), HARNAL.z + 12 * Math.sin(a)] }), ur66(-8.4, 7.3), ur66(-5, 6.45), ur66(-2, 6.6), ur66(0.3, 6.67)], 'halm')
    rad([ur66(4.4, 6.67), ur66(5.7, 6.62)], 'halm')
    // Band tvärs över triangeln: in kommer man från öster, ut bara över rampen eller tillbaka samma väg
    rad([ur66(21.5, 21.5), ur66(22.5, 14.2)], 'grans')
  }
  // Innerhörnen, så att ingen genar över rabatten
  rad([pt(73.5, 5), ...bage(75, 86, (t) => 3.6 - 0.9 * buk(t)), pt(87, 5)], 'halm')
  rad([pt(154.1, 5), ...bage(155.9, 168.2, (t) => 3.6 - 0.8 * buk(t)), pt(169.2, 5)], 'halm')
  // Triangelns spets och balarna som hoppet går över
  rad([ur66(22.5, 14.2), ur66(17, 14.3), ur66(11.5, 14.4), ur66(6, 14.5), ur66(2.8, 14.9), ur66(1.6, 16.2), ur66(2.6, 18)], 'halm')
  // Balen kortas om en häck sticker ut på andra sidan, så att gapet aldrig blir för trångt
  for (const [s, sida] of SLALOM) rad([pt(s - 1.4, sida * 3.6), pt(s, sida * Math.max(0.25, 3.5 - Math.min(ledig(s - 1.5, -sida), ledig(s, -sida), ledig(s + 1.5, -sida))))], 'halm')
  rad([pt(DELNING.s0, 0), pt((DELNING.s0 + DELNING.s1) / 2, 0), pt(DELNING.s1, 0)], 'halm')
}

function losaSaker(punkt: Bana['punkt'], los: (slag: Losdel['slag'], x: number, z: number, bara?: Lage) => void) {
  const vid = (slag: Losdel['slag'], s: number, sida: number, bara?: Lage) => { const p = punkt(s, sida); los(slag, p.x, p.z, bara) }
  // Koner: visar vägen in mot slalomen, delningen och rampen
  for (const [s, sida] of SLALOM) { vid('kon', s - 4.5, sida * 2.7); vid('kon', s - 2.6, sida * 1.3) }
  for (const d of [-4.5, -2.8, -1.3]) vid('kon', DELNING.s0 + d, 0)
  for (const [f, sid] of [[-3.4, 1.9], [-3.4, -1.9], [-1.2, 1.75], [-1.2, -1.75]]) los('kon', RAMP.x + RAMP.tx * f - RAMP.tz * sid, RAMP.z + RAMP.tz * f + RAMP.tx * sid)
  for (const s of [70, 73.5, 86, 89.5, 151, 155.3, 169.2, 172.7]) vid('kon', s, 3.0)
  // Tomma sopkärl vid gatukanten, som på hämtningsdagen. Inget på västra raksträckan: där är det så smalt att det knuffas framför karten
  for (const [s, sida] of [[104, -3.3], [180.7, -3.1], [229.2, -3.7]]) vid('sopkarl', s, sida)
  // Flyttkartonger
  for (const [s, sida] of [[56, 3.3], [56.9, 3.9], [57.6, 3.2], [134, 3.5], [135, 3.9], [248.2, 3.4], [249.3, 3.9], [249.8, 3.1]]) vid('kartong', s, sida)
  // Någon har glömt sina bollar
  los('boll', -37.3, 3.5); los('boll', -34.8, 13.2); los('boll', -28.6, 12.6); vid('boll', 59, -3.3); vid('boll', 175.2, 3.6); vid('boll', 242.2, 5.2)
  // Snögubbar längs triangeln, en mitt för rampen. De längst in nås bara när hela gatan är öppen
  for (const [x, z] of [[-34.6, 22.8], [-27.6, 5.6], [-24.2, -8.4], [-35.6, -8.5]]) los('snogubbe', x, z, 'jul')
  for (const [s, sida] of [[22, 5], [34, 5.2], [238.2, 5], [253.2, 5.4]]) vid('snogubbe', s, sida, 'jul')
}

/**
 * Bästa spåret, det som ger kortast tid: utsida, insida, utsida. Först den jämnaste linjen mellan kanterna, sedan knuffas den bit för bit
 * åt det håll som sänker tiden. Farten är vad greppet tål i varje punkt, sänkt bakåt för bromsen och framåt för gasen.
 */
function bastaSpar(p: Banpunkt[], grepp: number, hogst: (s: number) => number) {
  const n = p.length, nx = p.map((q) => -q.tz), nz = p.map((q) => q.tx), marg = 0.75, v = (i: number) => (i >= 0 && i < n ? i : ((i % n) + n) % n)
  const lo = p.map((q) => Math.min(marg - q.vanster, (q.hoger - q.vanster) / 2)), hi = p.map((q) => Math.min(hogst(q.s), Math.max(q.hoger - marg, (q.hoger - q.vanster) / 2)))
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

/** Nollinjen i ett fält som slutna eller öppna linjer, i steg om en meter. */
function konturer(f: Float32Array): Pt[][] {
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
