/**
 * Allt på gatan som en människa inte kan gå igenom: husens väggar, häckar, murar, staket, stammar, bilar och möbler. Ren räkning, inget Three.js.
 * Husen står där världen ritar dem, inte där kartans takkanter går, så att det går att gå in under ett entrétak och fram till dörren.
 */
import karta from '../../../data/karta.json'
import type { Lage } from '../typer'
import { BILCIRKLAR, type Grannbil } from '../bilar/platser'
import { BILAR, ELSKAP, GATLYKTA, HACK, HUS64, HUS68, KLOTBUSKE, MURAR, SOPKARL, STENBUMLINGAR, TRADGARDSLAMPA, type Rekt } from '../tomt'
import { EGNA, GEMENSAMT, HUSA, HUSB, TOMTER, iVarlden, type Hack, type Trad } from './data'
import { former, ruta as horn, tillVarlden } from './husB/form'
import { PLATSER, type Slag as Julslag } from './jul/platser'
import { HINDER } from './prylar/hinder'

export type Pt = [number, number]
/** En vägg från a till b. `tjock` är halva tjockleken. */
export interface Vagg { a: Pt; b: Pt; slag: 'hus' | 'hack' | 'mur' | 'staket'; tjock?: number }
export interface Stolpe { x: number; z: number; r: number; slag: 'trad' | 'lykta' | 'sten' | 'bil' | 'buske' | 'annat'; /** En granne som kan vara ute och köra, se `tomma` i bilar/platser.ts. */ bil?: Grannbil }

/** Samma tal som HUS66 i varld/plats.ts, som inte går att läsa härifrån utan Three.js. */
const RAM66 = { x: -53.092, z: 29.774, rotY: 1.647 }
const C = Math.cos(RAM66.rotY), S = Math.sin(RAM66.rotY)
/** Husramen för nr 66 till världen. */
const ur66 = (X: number, Z: number): Pt => [X * C + Z * S + RAM66.x, -X * S + Z * C + RAM66.z]
// Nr 64: murar och rabatter vid uppfarten, som i mark/former.ts
const MUR64: Rekt[] = [{ x0: 16.4, x1: 20.9, z0: 6.3, z1: 6.6 }, { x0: 20.65, x1: 20.95, z0: 5, z1: 6.3 }, { x0: 16.4, x1: 16.7, z0: 5, z1: 6.3 }, { x0: 22.5, x1: 26.6, z0: 6.15, z1: 6.45 }, { x0: 22.4, x1: 22.7, z0: 4.75, z1: 6.15 }]
/** Buskarna vid nr 64 och 68, som i vaxter/buskar.ts: X, Z och radie i husramen. */
const BUSKAR66: [number, number, number][] = [[17.83, 5.75, 0.6], [22.75, 5.6, 0.55], [-8.55, 4.2, 0.8], [-8.7, 5.3, 0.75], [-9.05, 6.15, 0.65], [-8, 3.25, 0.45], [-9.6, 5, 0.35], [-7.65, 2.1, 0.3], [-5.7, -4.8, 0.45]]
/** Entréstolpar, laddstolpe, tunna, utemöbler och krukor vid 66 och 64, som i hus/matt.ts, mark/prylar.ts och grannar/nara.ts. */
const PRYLAR66: [number, number, number][] = [[6.32, 2.62, 0.1], [21.68, 2.62, 0.1], [-4.9, -0.42, 0.12], [TRADGARDSLAMPA.x, TRADGARDSLAMPA.z, 0.06], [8.02, 0.72, 0.3], [7.2, 0.98, 0.35], [8.98, 0.95, 0.35], [19.6, 0.92, 0.33], [18.75, 0.95, 0.33], [20.42, 1.05, 0.33], [17.97, 0.62, 0.17], [21, 0.6, 0.2]]
/** Julens egna hinder vid nr 66: den stora granen i triangeln, trädgårdsgranen, snögubben och sparken (jul/index.ts). */
const JUL66: [number, number, number][] = [[9, 19, 2], [8.3, 4.6, 0.75], [10.25, 3.45, 0.42], [12.2, 3.2, 0.45]]
/** Radien på det gata/jul ställer ut. En gran räknas ur höjden, marschallerna är låga burkar. */
const JULMATT: Record<Julslag, number> = { gran: 0, ren: 0.45, renbetar: 0.45, snogubbe: 0.42, spark: 0.45, bock: 0.35, ljustrad: 0.12, snolykta: 0.24, nisse: 0.18, brevlada: 0.25, marschall: 0 }

const langd2 = Math.hypot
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
const hackbredd = (h: Hack) => Math.max(0.55, h.bredd ?? 1.2)

/** Husen runt om, så långt bort som någon kan gå. */
const nara = ([x, z]: number[]) => x > -150 && x < 165 && z > -195 && z < 210

export function vaggarOchStolpar(arstid: Lage, nissar = true): { vaggar: Vagg[]; stolpar: Stolpe[]; /** Slutna rum: hit ska ingen kunna komma. */ husytor: Pt[][] } {
  const byggnader = karta.byggnader as { nr?: number; horTill?: number; kontur: number[][] }[]
  const vaggar: Vagg[] = [], stolpar: Stolpe[] = [], husytor: Pt[][] = []
  const rad = (l: readonly (readonly number[])[], slag: Vagg['slag'], tjock?: number, sluten = false) => {
    for (let i = sluten ? 0 : 1; i < l.length; i++) { const a = l[(i + l.length - 1) % l.length], b = l[i]; vaggar.push({ a: [a[0], a[1]], b: [b[0], b[1]], slag, ...(tjock === undefined ? {} : { tjock }) }) }
  }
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
  for (const b of byggnader) if (!husnr.has(b.nr ?? b.horTill ?? 0) && nara(b.kontur[0])) hus(krymp(b.kontur, 0.62))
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
  for (const [x, z, r, bil] of BILCIRKLAR) stolpar.push({ x, z, r, slag: 'bil', bil }) // grannarnas
  if (arstid === 'jul') {
    JUL66.forEach(([X, Z, r], i) => st(X, Z, r, i < 2 ? 'trad' : 'annat'))
    for (const [nr, slag, x, z, matt] of PLATSER) if (slag !== 'marschall' && (nissar || slag !== 'nisse')) stolpe(x, z, slag !== 'gran' ? JULMATT[slag] : nr ? matt * 0.3 : 2.1, slag === 'gran' ? 'trad' : 'annat')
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
  return { vaggar, stolpar, husytor }
}
