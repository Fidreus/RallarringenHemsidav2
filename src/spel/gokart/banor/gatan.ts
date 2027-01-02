/**
 * Gatan: den korta banan runt Rallarringen, byggd ur kartan och tomternas mått. Ren räkning, inget Three.js.
 *
 *   byggGatan('dag', 'lopp', false)    loppets bana: sidogatorna är stängda med halmbalar
 *   byggGatan('dag', 'fri', false)     hela gatan öppen, med bullar gömda även på sidogatorna
 *   byggGatan('jul', 'fri', true)      på nyår: som i jul, men bandet går runt grannarna som firar på gräset. Loppets bana går aldrig dit
 *
 * Hon räknas exakt som innan det fanns fler banor, därför har hon en egen byggare. Nya banor görs med bygge.ts.
 * Vad som ska ritas: världen ritar redan hus, häck, mur, staket och stolpar. Spelet ritar halm (balar), grans (snitselband på
 * pinnar, så att det inte finns några osynliga väggar), ramper, turboplattor, paket och lösa saker.
 */
import { EGNA, KARTVAGAR, TOMTER } from '../../../varld/gata/data'
import { hojd as markhojd } from '../../../varld/gata/hojd'
import { REMSA, sdGata, sdOn } from '../../../varld/gatukant'
import { FEST } from '../../../varld/nyar/platser'
import { TRIANGEL } from '../../../varld/tomt'
import type { Lage } from '../../../varld/typer'
import { GREPP, TJOCK, greppPa } from '../fysik'
import {
  TOPPFART, type Bana, type Banpunkt, type Losdel, type P2, type Paketplats, type Ramp, type Siggeplats, type Spellage, type Turboplatta, type Underlag, type Vagg
} from '../typer'
import { avst, bastaSpar, glesa, gupp, inne, klamp, konturer, korsas, krockrutor, langd2, rikt, slinga, type Pt, type Rutnat } from './gemensamt'
import { BANOR } from './lista'
import { BYGGNADER, fastaSaker, malaTomter, till66, ur66 } from './varlden'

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
const NAT: Rutnat = { x0: X0, z0: Z0, ruta: RUTA, nx: NX, nz: NZ }
const SLAG: Underlag[] = ['gras', 'asfalt', 'sten', 'grus', 'rabatt']

export function byggGatan(arstid: Lage, lage: Spellage, nyar: boolean): Bana {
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
  for (const b of BYGGNADER) {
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
  malaTomter(mala)
  /** 0 på hårt underlag, 1 ute på gräset, mjukt däremellan. */
  const ojamn = new Float32Array(NX * NZ)
  for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (mark[(j + b) * NX + i + a] === 0) n++; ojamn[j * NX + i] = n === 9 ? 1 : 0 }
  const triangel = TRIANGEL.map(([X, Z]) => ur66(X, Z))
  const hojd = (x: number, z: number) => {
    const u = (x - X0) / RUTA - 0.5, v = (z - Z0) / RUTA - 0.5, i = Math.floor(u), j = Math.floor(v)
    const y = markhojd(x, z)
    if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return y
    const a = u - i, b = v - j, c = j * NX + i, o = (ojamn[c] * (1 - a) + ojamn[c + 1] * a) * (1 - b) + (ojamn[c + NX] * (1 - a) + ojamn[c + NX + 1] * a) * b
    return o === 0 ? y : y + o * gupp(x, z)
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
  const { punkt, narmast } = slinga(punkter, langd)

  // --- Väggar och stolpar ---------------------------------------------------------------------------------------------
  const varlden = fastaSaker(arstid, (x, z) => cell(x, z) >= 0), { husytor } = varlden, fasta = varlden.vaggar.length
  let { vaggar, stolpar } = varlden
  const rad = (l: readonly Pt[], slag: Vagg['slag']) => { for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i]; vaggar.push({ a: [a[0], a[1]], b: [b[0], b[1]], slag }) } }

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
  const band = konturer(falt, NAT)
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
  // Husens väggar är alltid kvar: en kart i full fart tar sig in på en tomt som fyllningen räknar som stängd
  vaggar = [...vaggar.slice(0, fasta).filter((w) => w.slag === 'hus' || nas(w)), ...egna]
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
  const nara = krockrutor(vaggar, stolpar, NAT)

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

  // Förarna har alltid räknat delningen ur balarna själva, så här står den som `narmast` ser den och inte på jämna metern
  const mitt = (s: number) => { const p = punkt(s, 0); return narmast(p.x, p.z).s }
  return {
    id: 'gatan', regler: BANOR.gatan.regler(langd), korsar: false, bredast: 3.25, dack: [], hopp: [], delningar: [{ s0: mitt(DELNING.s0), s1: mitt(DELNING.s1), sida: -1 }], tak: () => Infinity,
    genvag: { s: GENVAG_S, ramp: 0, bage: 5.5, efter: EFTER, senast: 0.7 * langd }, siggefri: 34, profil: (s) => { const p = punkt(s); return hojd(p.x, p.z) },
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
/** Förarnas väg över rampen: här lämnar de östra skänkeln, och så kommer de ut på den västra. */
const GENVAG_S = 252, EFTER: readonly P2[] = [[-39, 13.2], [-42.6, 9], [-43.8, 3], [-44.6, -4], [-45.5, -14]]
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
