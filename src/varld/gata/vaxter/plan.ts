/** Vad som växer var: läser häckar, träd, buskar och rabatter ur data.ts och bestämmer art, form och färgton. Ingen three här. */
import { slump } from '../../slump'
import type { Kvalitet } from '../../typer'
import type { V3 } from '../../vaxter/kort'
import { motKanten } from '../../gatukant'
import { EGNA, GEMENSAMT, hojd, TOMTER, type Hack, type P2 } from '../data'
import { lutning } from '../hojd'
import { rojt } from '../skarning'
import { lagePaVallen, ovardat } from '../vall'
import { artnr, ARTER, tradmatt, type Art, type Klossnamn, type Tradslag } from './moduler'
import RAND from './skogsrand.json'

/** Exemplar per kloss: 16 tal till shadern och ett klot för synfältet. */
export type Exemplar = Map<Klossnamn, { data: number[]; klot: number[] }>
export interface Rak { a: P2; b: P2; /** Riktningen vid ändarna när häcken fortsätter runt en svag böj. */ fore?: P2; efter?: P2; h: number; w: number; som: Art; vin: Art; ton: V3; fro: number }
/** Tät kropp i kärnnätet: klot eller kon. `grov` = få trianglar, för det som bara syns på håll. */
export interface Kropp { grov?: boolean; /** Jämn rundning även i den enkla formen. */ rund?: boolean; x: number; z: number; r: number; y0: number; h: number; form: 'klot' | 'kon'; art: Art; ton: V3; stam?: boolean }
export interface Fjarran { x: number; y: number; z: number; h: number; sort: 'b' | 'r' | 't' | 'g' }
export interface Plan { ex: Exemplar; raka: Rak[]; kroppar: Kropp[]; fjarran: Map<Klossnamn, Fjarran[]>; /** Buskar utan kärna: bara till skuggan. */ skuggor: Kropp[] }

const tal = (x: number, z: number, n: number) => { const r = slump(Math.round((x + 500) * 97) * 7919 + Math.round((z + 500) * 97) + n * 101); r(); return r }
/** Gräset runt nr 2 till 6: där är de mörka fläckarna i flygfotot skuggor av hus och träd, inte kronor. Träden som finns på riktigt står i data/gata.json. */
const SKUGGAT: P2[] = [[-98, 88], [-58, 88], [-22, 112], [-36, 140], [-52, 140], [-52, 131], [-66, 131], [-66, 140], [-98, 140]]
/** Kala kvistar finns bara för lövfällande arter. */
const vinterart: Record<Art, Art> = { hack: 'kal', brun: 'brun', kal: 'kal', tuja: 'tuja', sma: 'sma', barr: 'barr', tall: 'tall', buske: 'lovkal', silver: 'lovkal', rod: 'lovkal', bjork: 'bjorkkal', bjorkkal: 'bjorkkal', lov: 'lovkal', lovkal: 'lovkal', stra: 'halm', halm: 'halm' }
const kalkod = (a: Art) => artnr(a) + (ARTER[artnr(a)].kal ? 0.5 : 0)

/**
 * Häckens arter på tomterna. Ur filmen från april 2017 och översiktsfotot: häcken mellan 62 och 64 hade kvar rostbruna löv som avenbok och bok,
 * de andra lövhäckarna var kala. Nr 1 och 7 har en knivskarpt klippt vintergrön häck med små blad, de andra vintergröna är tuja. Häcken i norr
 * längs nr 3 och 5 är en enda lång, mörkgrön tujahäck (foto januari 2027).
 */
function hackart(nr: number, h: Hack): { som: Art; vin: Art; ton: V3 } {
  if (h.vintergron) return nr < 10 && h.art !== 'tuja' ? { som: 'sma', vin: 'sma', ton: nr === 7 ? [0.95, 1.0, 0.5] : [0.78, 0.92, 0.6] } : { som: 'tuja', vin: 'tuja', ton: nr === 52 ? [0.6, 0.76, 0.62] : nr === 70 ? [0.92, 0.98, 0.58] : nr < 10 ? [0.56, 0.7, 0.5] : [0.72, 0.88, 0.62] }
  if (nr === 62) return { som: 'hack', vin: 'brun', ton: [0.7, 0.84, 0.66] }
  if (nr === 50) return { som: 'sma', vin: 'kal', ton: [0.8, 0.92, 0.62] }
  const r = tal(h.linje[0][0], h.linje[0][1], 1), t = 0.66 + r() * 0.16
  return { som: r() < 0.65 ? 'hack' : 'sma', vin: 'kal', ton: [t, t * 1.12 + 0.04, t * 0.98] }
}

const langd = (a: P2, b: P2) => Math.hypot(b[0] - a[0], b[1] - a[1])
const rikt = (a: P2, b: P2): P2 => { const l = langd(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }

export function planera(kval: Kvalitet = 'mellan'): Plan {
  const ex: Exemplar = new Map(), raka: Rak[] = [], kroppar: Kropp[] = [], skuggor: Kropp[] = [], fjarran = new Map<Klossnamn, Fjarran[]>()
  const satt = (k: Klossnamn, x: number, y: number, z: number, vrid: number, D: V3, blad: number, ton: V3, som: Art, vin: Art, lut: number, mitt: V3, radie: number) => {
    const e = ex.get(k) ?? ex.set(k, { data: [], klot: [] }).get(k)!
    e.data.push(x, y, z, vrid, ...D, blad, ...ton, ARTER[artnr(som)].t, artnr(som), kalkod(vin), 1, lut); e.klot.push(...mitt, radie)
  }
  const tontal = (r: () => number, ton: V3, sp = 0.12): V3 => { const l = 1 + (r() - 0.5) * 2 * sp, g = (r() - 0.5) * sp; return [ton[0] * (l + g), ton[1] * l, ton[2] * (l - g)] }

  // --- Häckar ---
  const hack = (nr: number, h: Hack) => {
    const { som, vin, ton } = hackart(nr, h), H = h.hojd, W = Math.max(0.55, h.bredd ?? 1.2), L = h.linje.filter((p, i, l) => !i || langd(p, l[i - 1]) > 0.15)
    // Skarpa hörn: båda bitarna går ut till hörnets utsida. Svaga böjar: bitarna geras ihop.
    const skarp = L.map((_, i) => { if (!i || i === L.length - 1) return true; const a = rikt(L[i - 1], L[i]), b = rikt(L[i], L[i + 1]); return a[0] * b[0] + a[1] * b[1] < 0.72 })
    for (let i = 1; i < L.length; i++) {
      const d = rikt(L[i - 1], L[i]), fa = skarp[i - 1] && i > 1 ? W / 2 : 0, fb = skarp[i] && i < L.length - 1 ? W / 2 : 0
      const a: P2 = [L[i - 1][0] - d[0] * fa, L[i - 1][1] - d[1] * fa], b: P2 = [L[i][0] + d[0] * fb, L[i][1] + d[1] * fb]
      raka.push({ a, b, fore: skarp[i - 1] ? undefined : rikt(L[i - 2], L[i - 1]), efter: skarp[i] ? undefined : rikt(L[i], L[i + 1]), h: H, w: W, som, vin, ton, fro: Math.round(L[0][0] * 13 + L[0][1] * 7 + i) })
      const ext = (n: P2) => (W / 2) * Math.tan(Math.acos(Math.min(1, d[0] * n[0] + d[1] * n[1])) / 2), ea = skarp[i - 1] ? 0 : ext(rikt(L[i - 2], L[i - 1])), eb = skarp[i] ? 0 : ext(rikt(L[i], L[i + 1])), l0 = langd(a, b), l = l0 + ea + eb, n = Math.max(1, Math.round(l)), vrid = Math.atan2(-d[1], d[0])
      const r = tal(a[0], a[1], 2), blad = Math.min(1.35, Math.max(0.82, Math.sqrt((2 * H + W) / 4.4)))
      for (let k = 0; k < n; k++) {
        const s = l / n, t0 = -ea + k * s, vand = r() < 0.5, t = vand ? t0 + s : t0, x = a[0] + d[0] * t, z = a[1] + d[1] * t, y = hojd(x, z), m: P2 = [a[0] + d[0] * (t0 + s / 2), a[1] + d[1] * (t0 + s / 2)], e: P2 = [x + d[0] * (vand ? -s : s), z + d[1] * (vand ? -s : s)], lut = ((hojd(e[0], e[1]) - y) / s) * (vand ? -1 : 1)
        satt('hack', x, y, z, vrid, [vand ? -s : s, H, W - 0.06], blad, tontal(r, ton, 0.07), som, vin, lut, [m[0], y + H / 2, m[1]], Math.hypot(s, H, W) / 2)
      }
      for (const [p, ar, u] of [[a, skarp[i - 1], Math.PI], [b, skarp[i], 0]] as [P2, boolean, number][]) if (ar) satt('gavel', p[0], hojd(p[0], p[1]), p[1], vrid + u, [1, H, W - 0.06], blad, tontal(r, ton, 0.07), som, vin, 0, [p[0], hojd(p[0], p[1]) + H / 2, p[1]], Math.hypot(H, W) / 2)
    }
  }

  // --- Träd ---
  const trad = (x: number, z: number, R: number, H: number, slag: string, fro = 3) => {
    const r = tal(x, z, fro), y = hojd(x, z), v = r() * 6.2832
    if (slag === 'tuja') return konisk(x, z, R, H, 'tuja', [0.6, 0.72, 0.56])
    const typ: Tradslag = slag === 'björk' ? (H >= 13.5 ? 'bjork1' : 'bjork2') : slag === 'tall' ? (H >= 9 ? 'tall' : 'talltat') : slag === 'gran' ? 'talltat' : slag === 'frukt' ? 'frukt' : H >= 15 ? 'ask' : H >= 7.5 ? (R > 3.4 && r() < 0.5 ? 'rund' : 'asp') : R < 1.35 ? 'ungt' : R / H > 0.52 && H < 5.2 ? 'frukt' : 'rund'
    const m = tradmatt(typ), s = H / m.hojd, b = Math.min(1.5, Math.max(0.72, R / (m.krona * s))) * s, som: Art = typ === 'bjork1' || typ === 'bjork2' ? 'bjork' : typ === 'tall' || typ === 'talltat' ? 'tall' : typ === 'frukt' ? 'hack' : 'lov'
    const pal: V3[] = [[0.86, 0.92, 0.78], [0.98, 0.98, 0.7], [0.72, 0.84, 0.8], [0.92, 0.95, 0.82]], ton = som === 'tall' ? [0.86, 0.92, 0.85] as V3 : som === 'bjork' ? [0.95, 0.98, 0.84] as V3 : typ === 'ungt' ? [1.12, 1.08, 0.66] as V3 : pal[Math.floor(r() * 4)]
    satt(typ, x, y - 0.15, z, v, [b * m.skala, s * m.skala, b * m.skala], Math.min(1.25, Math.max(typ === 'talltat' ? 0.55 : 0.7, (s * 1.4 + b * 0.6) / 2)), tontal(r, ton, 0.1), som, vinterart[som], 0, [x, y + H * 0.55, z], Math.hypot(R, H * 0.5))
    const f = fjarran.get(typ) ?? fjarran.set(typ, []).get(typ)!, sort = som === 'bjork' ? 'b' : som === 'tall' ? 't' : 'r'
    f.push({ x, y, z, h: H / { b: 0.95, r: 0.73, t: 0.95 }[sort], sort })
  }
  const konisk = (x: number, z: number, R: number, H: number, art: Art, ton: V3) => {
    const r = tal(x, z, 5), y = hojd(x, z), t = tontal(r, ton)
    satt('kon', x, y, z, r() * 6.2832, [R, H, R], Math.min(1.15, Math.max(0.42, Math.sqrt(R * H) * 0.85)), t, art, art, 0, [x, y + H / 2, z], Math.hypot(R, H / 2))
    kroppar.push({ x, z, r: R, y0: 0, h: H, form: 'kon', art, ton: t })
  }
  const klot = (x: number, z: number, R: number, H: number, art: Art, ton: V3, y0 = 0) => {
    const r = tal(x, z, 6), y = hojd(x, z) + y0, t = tontal(r, ton)
    satt('klot', x, y, z, r() * 6.2832, [R, H, R], Math.min(1.3, Math.max(0.5, Math.sqrt(R / 0.6))), t, art, vinterart[art], 0, [x, y + H / 2, z], Math.hypot(R, H / 2))
    kroppar.push({ x, z, r: R, y0, h: H, form: 'klot', art, ton: t, stam: y0 > 0 })
  }
  const buske = (x: number, z: number, R: number, H: number, som: Art, ton: V3) => {
    const r = tal(x, z, 7), y = hojd(x, z)
    satt('buske', x, y - 0.02, z, r() * 6.2832, [R, H, R], Math.min(1.5, Math.max(0.55, Math.sqrt((R + H * 0.6) / 1.4))), tontal(r, ton), som, vinterart[som], 0, [x, y + H / 2, z], Math.hypot(R, H / 2))
    skuggor.push({ x, z, r: R * 0.8, y0: 0, h: H * 0.92, form: 'klot', art: 'hack', ton: [1, 1, 1] })
  }
  /** Slyet i slänterna ses på håll och har en tät mitt, så att det finns kvar när korten glesnar. */
  const sly = (x: number, z: number, R: number, H: number) => {
    const r = tal(x, z, 7), y = hojd(x, z), q = r(), ton = tontal(r, q < 0.45 ? [0.86, 0.94, 0.7] : q < 0.75 ? [1.02, 1.0, 0.62] : [0.7, 0.82, 0.72], 0.16)
    satt('sly', x, y - 0.1, z, r() * 6.2832, [R, H, R], Math.min(1.35, Math.max(0.7, (R + H * 0.5) / 2.6)), ton, 'lov', 'lovkal', 0, [x, y + H / 2, z], Math.hypot(R, H / 2) + 0.5)
    kroppar.push({ x, z, r: R * 0.74, y0: 0, h: H * 0.66, form: 'klot', art: 'hack', ton: [ton[0] * 0.66, ton[1] * 0.68, ton[2] * 0.66], grov: true })
  }
  const ort = (x: number, z: number, R: number, H: number, som: Art, ton: V3) => { const r = tal(x, z, 8), y = hojd(x, z); satt('ort', x, y, z, r() * 6.2832, [R, H, R], Math.min(1.2, 0.55 + R), tontal(r, ton, 0.2), som, vinterart[som], 0, [x, y + H / 2, z], R + 0.1) }

  const inuti = (p: P2[], x: number, z: number) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }
  for (const t of TOMTER) {
    if (EGNA.has(t.nr)) continue
    for (const h of t.hackar) hack(t.nr, h)
    for (const q of t.trad) trad(q.x, q.z, q.kronradie, q.hojd, q.slag ?? 'lövträd')
    for (const b of t.buskar) {
      const f = b.farg ?? '', a = b.art ?? '', { x, z, radie: R, hojd: H } = b, r = tal(x, z, 9)
      if (t.trad.some((q) => Math.hypot(q.x - x, q.z - z) < 0.8)) continue // samma växt avläst två gånger
      if (a === 'tall') trad(x, z, R, H, 'tall')
      else if (f.includes('prydnadsgräs')) satt('gras', x, hojd(x, z), z, r() * 6.28, [R, 1, R], H * 0.95, [0.95, 0.95, 0.72], 'stra', 'halm', 0, [x, hojd(x, z) + H / 2, z], Math.hypot(R, H) * 0.8)
      else if (f.includes('kon') || f.includes('barrväxt')) konisk(x, z, R, H, f.includes('tuja') ? 'tuja' : 'barr', f.includes('tuja') ? [0.62, 0.74, 0.56] : [1.1, 1.15, 0.95])
      else if (a === 'tuja') klot(x, z, R, H - 0.55, 'tuja', [0.72, 0.78, 0.55], 0.55) // nr 70: klot på kort stam
      else if (a === 'buxbom' || f.includes('klippt') || (f === 'grön' && ((R <= 0.5 && H <= 0.75) || (t.nr === 52 && H < 1)))) klot(x, z, R, H, 'sma', f.includes('mörk') || a === 'buxbom' ? [0.5, 0.62, 0.5] : [0.6, 0.7, 0.54])
      else if (H <= 0.65) { for (let k = 0; k < 4; k++) { const v = k * 1.7 + r(), q = k ? R * 0.55 : 0; ort(x + Math.cos(v) * q, z + Math.sin(v) * q, R * 0.55, H * (0.7 + r() * 0.4), (['buske', 'sma', 'silver', 'rod'] as Art[])[Math.floor(r() * 3.4)], [0.66, 0.8, 0.72]) } }
      else if (f === 'silver') buske(x, z, R, H, 'silver', [0.92, 0.95, 0.9])
      else if (f === 'röd') buske(x, z, R, H, 'rod', [0.85, 0.8, 0.8])
      else if (f === 'gulgrön') buske(x, z, R, H, 'buske', [1.32, 1.2, 0.62])
      else { const q = r(); buske(x, z, R, H, q < 0.6 ? 'buske' : 'hack', q < 0.3 ? [0.78, 0.9, 0.8] : q < 0.6 ? [0.95, 1.02, 0.82] : [0.6, 0.72, 0.62]) }
    }
    // Rabatterna är aldrig tomma: låga perenner och marktäckare mellan buskarna
    const sedda: P2[][] = []
    for (const y of t.ytor) if (y.slag === 'rabatt') {
      const xs = y.poly.map((p) => p[0]), zs = y.poly.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), r = tal(x0, z0, 10), n = Math.min(60, (x1 - x0) * (z1 - z0) * 2.2), lagda: P2[] = []
      const art = (['buske', 'sma', 'silver', 'rod', 'stra', 'hack'] as Art[]).sort(() => r() - 0.5).slice(0, 3)
      for (let k = 0; k < n; k++) {
        const x = x0 + (x1 - x0) * r(), z = z0 + (z1 - z0) * r(), R = 0.13 + 0.2 * r() * r()
        if (!inuti(y.poly, x, z) || motKanten(x, z) < R + 0.05 || sedda.some((p) => inuti(p, x, z)) || lagda.some((p) => Math.hypot(p[0] - x, p[1] - z) < 0.42) || t.buskar.some((b) => Math.hypot(b.x - x, b.z - z) < b.radie * 0.9 + R)) continue
        lagda.push([x, z]); const a = art[Math.floor(r() * 3)]; ort(x, z, R, R * (0.9 + r() * 0.8), a, a === 'rod' ? [0.75, 0.72, 0.72] : [0.62, 0.76, 0.7])
      }
      sedda.push(y.poly)
    }
  }
  for (const h of GEMENSAMT.hackar) hack(100, h)
  // Runt stammarna på den gemensamma gräsmattan når inte klipparen in
  for (const q of GEMENSAMT.trad) { trad(q.x, q.z, q.kronradie, q.hojd, q.slag ?? 'lövträd'); for (let k = 0; k < 3; k++) ort(q.x + Math.cos(k * 2.1) * 0.13, q.z + Math.sin(k * 2.1) * 0.13, 0.2, 0.2, 'stra', [0.62, 0.72, 0.6]) }
  // Vallen mot Kungsgårdsvägen (vall.ts): fjolårsgräs i tuvor överallt och låga kala buskar, tätast i diket och slänten mot vägen
  const paVallen = (x: number, z: number) => ovardat(x, z) > 0.4 && lagePaVallen(x, z)[0] > 1.6
  /** Marknätets rutor (vallruta) ligger lite under hojd() där marken är kullrig och lite över i svackorna. Växterna följer med, så att inget svävar eller sjunker. */
  const halv = kval === 'lag' ? 1 : 0.5, fast = (x: number, z: number) => (hojd(x - halv, z) + hojd(x + halv, z) + hojd(x, z - halv) + hojd(x, z + halv)) / 4
  const ris = (x: number, z: number, R: number, H: number) => { const r = tal(x, z, 7), y = fast(x, z); satt('sly', x, y - 0.12, z, r() * 6.2832, [R, H, R], Math.min(1, Math.max(0.55, (R + H * 0.5) / 2.4)), tontal(r, r() < 0.7 ? [0.88, 0.8, 0.68] : [0.52, 0.6, 0.5], 0.16), r() < 0.6 ? 'lovkal' : 'buske', 'lovkal', 0, [x, y + H / 2, z], Math.hypot(R, H / 2) + 0.4) }
  const steg = kval === 'lag' ? 1.25 : 0.95
  for (let i = 0; i < 28.8 / steg; i++) for (let j = 0; j < 86.4 / steg; j++) {
    const r = tal(i, j, 11), z = -9 + (j + r()) * steg, x = -97 - 0.048 * z - (i + r()) * steg, [e, g] = lagePaVallen(x, z)
    // Mest låga, breda tuvor i gräsets egen färg. De höga står i flockar
    const tatt = 0.5 + 0.5 * Math.sin(x * 0.62 + z * 0.31) * Math.sin(z * 0.53 - x * 0.27 + 1)
    if (!paVallen(x, z) || r() > 0.55 + 0.75 * tatt) continue
    const mot = e < 13, hog = r() < 0.12 + 0.4 * tatt * tatt, H = hog ? 0.34 + 0.26 * r() + (e < 5 ? 0.2 * r() : 0) : 0.17 + 0.13 * r(), R = (hog ? 1.6 : 2.4) + 1.4 * r(), y = fast(x, z), halm = r() < 0.76, [lx, lz] = lutning(x, z), vand = r() < 0.5
    if (r() < (mot ? 0.045 : g < 8 ? 0.02 : 0.013)) ris(x, z, 0.7 + 0.8 * r(), 0.6 + 0.9 * r() * (mot ? 1.3 : 1))
    else satt('gras', x, y - 0.04, z, Math.atan2(-lz, lx) + (vand ? Math.PI : 0), [r() < 0.5 ? R : -R, 1, R], H, tontal(r, halm ? [0.58, 0.7, 0.62] : [0.6, 0.47, 0.75], 0.2), halm ? 'halm' : 'stra', 'halm', Math.hypot(lx, lz) * (vand ? -1 : 1), [x, y + H / 2, z], R * 0.3)
  }
  // Det flerstammiga trädet på den låga ryggen mot vägen, mitt för nr 68
  trad(-114.9, 40.4, 2.4, 6.9, 'lövträd')
  // Slänterna och dungarna runt om (verktyg/vaxter/gata_skog.py)
  for (const [sort, x, z, H, R] of RAND as [string, number, number, number, number][]) { if (inuti(SKUGGAT, x, z) || rojt(x, z, R) || (z > -9 && z < 76 && lagePaVallen(x, z)[0] > -3 && lagePaVallen(x, z)[1] > -0.5)) continue; if (sort === 's') sly(x, z, R, H); else trad(x, z, R, H, { b: 'björk', t: 'tall', g: 'gran', r: 'lövträd' }[sort]!, 4) }
  return { ex, raka, kroppar, fjarran, skuggor }
}
