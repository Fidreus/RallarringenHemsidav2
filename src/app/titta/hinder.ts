/** Håller kameran ovan marken och utanför hus, häckar och bilar på hela gatan. In och ut i världen, meter. Nr 66 räknas i sin husram. */
import karta from '../../../data/karta.json'
import gatukarta from '../../../data/gatukarta.json'
import { BILMATT } from '../../varld/bilar/matt'
import { GRANNBILAR } from '../../varld/bilar/platser'
import { EGNA, GEMENSAMT, TOMTER } from '../../varld/gata/data'
import { hojd } from '../../varld/gata/hojd'
import { HINDER, tillHinder, type Hinder } from '../../varld/gata/prylar/hinder'
import { tillHus66, tillVarld } from '../../varld/plats'
import { BILAR, HACK, KLOTBUSKE, PLANTERING_68, type Rekt } from '../../varld/tomt'
import { MATT, takhojd } from '../../varld/hus/matt'
import { Vector3 } from 'three/webgpu'

const MARGINAL = 0.55
export const LAGST = 0.55
const f = MATT.frontespis, g = MATT.garage, lutar = (grader: number) => Math.tan((grader * Math.PI) / 180)
type Kropp = { r: Rekt; h(x: number, z: number): number }
/** Kropparna på nr 66 med takens höjd i varje punkt. Den sista är tillbyggnaden på baksidan. */
const HUS: Kropp[] = [
  { r: { x0: 0, x1: MATT.bredd, z0: -MATT.djup, z1: 0 }, h: (_, z) => Math.min(takhojd(z), takhojd(-MATT.djup - z)) },
  { r: { x0: 0, x1: MATT.utbygg.bredd, z0: 0, z1: MATT.utbygg.djup }, h: (x) => f.nock - Math.abs(x - f.bredd / 2) * lutar(MATT.lutning) },
  { r: { x0: -g.bredd, x1: 0, z0: -g.langd, z1: 0 }, h: (_, z) => g.nock - Math.abs(z - g.nockZ) * lutar(g.lutning) },
  { r: { x0: 0, x1: 6.4, z0: -15.2, z1: -MATT.djup }, h: () => 3.9 }
]
/** Sådant som kameran lyfts över, med hur brant den stiger inför hindret. */
type Lyft = { r: Rekt; h: number; kant: number }
const LYFT: Lyft[] = [
  { r: HACK, h: HACK.h + 0.5, kant: 1.4 },
  { r: PLANTERING_68, h: 2.3, kant: 1.2 },
  { r: { x0: KLOTBUSKE.x - 1, x1: KLOTBUSKE.x + 1, z0: KLOTBUSKE.z - 1, z1: KLOTBUSKE.z + 1 }, h: KLOTBUSKE.h + 0.35, kant: 0.9 },
  ...Object.values(BILAR).map(({ x, z }) => ({ r: { x0: x - 0.95, x1: x + 0.95, z0: z - 2.35, z1: z + 2.35 }, h: 1.85, kant: 0.8 }))
]
/** Granarna finns bara i julläget. */
const GRANAR: Lyft[] = [
  { r: { x0: 7.9, x1: 8.7, z0: 4.2, z1: 5 }, h: 3.1, kant: 0.9 },
  { r: { x0: 7.8, x1: 10.2, z0: 17.8, z1: 20.2 }, h: 7.9, kant: 0.8 }
]
const lada = (p: readonly (readonly number[])[]): Rekt => { const x = p.map((q) => q[0]), z = p.map((q) => q[1]); return { x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) } }
const gatan = lada(gatukarta.hus.flatMap((h) => h.form))
/** Så långt bort punkten man tittar på får flyttas: hela gatan och en bit till. */
const UT = 14, MOT_Y = [0.2, 7]
/** Alla andra hus efter kartans konturer, som följer takens kanter. */
const HUSEN = karta.byggnader.filter((b) => b.nr !== 66 && b.horTill !== 66).map((b) => ({ k: b.kontur as [number, number][], r: lada(b.kontur), h: b.slag === 'house' ? 8.1 : 4.6 }))
  .filter(({ r }) => r.x1 > gatan.x0 - 60 && r.x0 < gatan.x1 + 60 && r.z1 > gatan.z0 - 60 && r.z0 < gatan.z1 + 60)
const HUSKANT = 3.8, HACKKANT = 1.1
const HACKAR = [...TOMTER.filter((t) => !EGNA.has(t.nr)), GEMENSAMT].flatMap((t) => t.hackar).map((h) => ({ linje: h.linje, r: lada(h.linje), halv: (h.bredd ?? 0.8) / 2, h: h.hojd + 0.4 }))
const BILARNA = GRANNBILAR.map(({ modell, x, z, yaw }): Hinder => { const m = BILMATT[modell]; return { form: 'rekt', slag: 'mobel', x, z, l: m.langd, b: m.bredd, v: Math.atan2(Math.cos(yaw), Math.sin(yaw)), h: m.hojd } })
/** Staket, murar, stenar, möbler och grannarnas bilar. Stolpar är så smala att kameran får gå förbi dem, och det som är lägre än kamerans lägsta höjd syns inte. */
const PRYLAR = [...HINDER, ...BILARNA].filter((h) => h.h > 0.3 && h.h < 2.55 && h.slag !== 'skylt').map((h) => ({ h, r: h.form === 'cirkel' ? h.r : Math.hypot(h.l, h.b) / 2, over: h.h + 0.35 }))
const PRYLKANT = 0.9

const klam = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const avstand = (r: Rekt, x: number, z: number) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1))
function tillLinje(ax: number, az: number, bx: number, bz: number, x: number, z: number) {
  const dx = bx - ax, dz = bz - az, t = klam(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1)
  return Math.hypot(x - ax - t * dx, z - az - t * dz)
}

/** Avstånd till en kontur, noll inuti. */
function tillKontur(k: [number, number][], x: number, z: number) {
  let inne = false, minst = Infinity
  for (let i = 0, j = k.length - 1; i < k.length; j = i++) {
    const [ax, az] = k[j], [bx, bz] = k[i]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inne = !inne
    minst = Math.min(minst, tillLinje(ax, az, bx, bz, x, z))
  }
  return inne ? 0 : minst
}

// För kameran i "Livet på gatan", som hänger snett ovanför och flyger mellan husen --------------------
const HUS66RUTA: Rekt = { x0: -g.bredd, x1: MATT.bredd, z0: -15.2, z1: MATT.utbygg.djup }
const P = new Vector3()
const TRADEN = [...TOMTER, GEMENSAMT].flatMap((t) => t.trad)
/** Står punkten under eller tätt intill ett tak eller en vägg? */
export function underTak(p: Vector3, marginal: number) {
  const over = p.y - hojd(p.x, p.z)
  if (over < 8.5) {
    const q = tillHus66(p)
    if (avstand(HUS66RUTA, q.x, q.z) < marginal) for (const { r, h } of HUS) if (avstand(r, q.x, q.z) < marginal && over < h(klam(q.x, r.x0, r.x1), klam(q.z, r.z0, r.z1)) + marginal) return true
  }
  const { x, z } = p
  return HUSEN.some(({ r, k, h }) => over < h && x > r.x0 - marginal && x < r.x1 + marginal && z > r.z0 - marginal && z < r.z1 + marginal && tillKontur(k, x, z) < marginal)
}
/** Lägre än så här är man under takutsprånget, meter över marken. */
const TAKFOT = 2.2
/** Går siktlinjen genom ett tak? Den som visas står kanske tätt intill väggen, under takutsprånget. Någon som är uppe på taket syns alltid. */
export function takSkymmer(x: number, y: number, z: number, x1: number, y1: number, z1: number) {
  if (y - hojd(x, z) > TAKFOT) return false
  const n = Math.ceil(Math.hypot(x1 - x, z1 - z) / 0.3), a = Math.min(x, x1), b = Math.max(x, x1), c = Math.min(z, z1), d = Math.max(z, z1), nara = HUSEN.filter(({ r }) => r.x1 > a && r.x0 < b && r.z1 > c && r.z0 < d)
  for (let i = 1; i <= n; i++) {
    const t = i / n, px = x + (x1 - x) * t, pz = z + (z1 - z) * t, py = y + (y1 - y) * t, over = py - hojd(px, pz)
    if (over < TAKFOT || over > 8.5) continue
    if (nara.some((h) => over < h.h && avstand(h.r, px, pz) === 0 && tillKontur(h.k, px, pz) === 0)) return true
    const q = tillHus66(P.set(px, py, pz))
    if (avstand(HUS66RUTA, q.x, q.z) < 0.5) for (const { r, h } of HUS) if (avstand(r, q.x, q.z) < 0.5 && over < h(klam(q.x, r.x0, r.x1), klam(q.z, r.z0, r.z1)) + 0.1) return true
  }
  return false
}
/** Står punkten bland grenarna i ett träd? Under kronan på ett högt träd är det fritt. */
export const iKrona = (x: number, y: number, z: number) => TRADEN.some((t) => {
  if (Math.abs(t.x - x) > t.kronradie + 0.4 || Math.hypot(t.x - x, t.z - z) > t.kronradie + 0.4) return false
  const over = y - hojd(x, z)
  return over > t.hojd * (t.slag === 'tuja' ? 0 : 0.3) - 0.3 && over < t.hojd + 0.4
})
const KLOT = tillVarld(KLOTBUSKE.x + 0.08, 0, KLOTBUSKE.z + 0.38)
const BUSKARNA = [...TOMTER.flatMap((t) => t.buskar), { x: KLOT.x, z: KLOT.z, radie: KLOTBUSKE.r, hojd: KLOTBUSKE.h }]
/** Står kameran i en buske, eller så tätt intill att bladen fyller bilden? */
export const iBuske = (x: number, y: number, z: number) => BUSKARNA.some((b) => Math.hypot(b.x - x, b.z - z) < b.radie + 0.5 && y - hojd(b.x, b.z) < b.hojd + 0.7)
/** Går siktlinjen genom en buske eller en trädstam? Här räknas buskarnas riktiga höjd, med snön på: framför ett fönster ser man ofta över dem. */
export function vaxtSkymmer(x: number, y: number, z: number, x1: number, y1: number, z1: number) {
  const dx = x1 - x, dz = z1 - z, l2 = dx * dx + dz * dz || 1, nara = (px: number, pz: number, r: number, topp: number) => {
    const t = klam(((px - x) * dx + (pz - z) * dz) / l2, 0, 1), bort = Math.hypot(x + dx * t - px, z + dz * t - pz)
    if (bort > r) return false
    // Lägst där linjen går in i eller ut ur busken
    const halv = Math.sqrt((r * r - bort * bort) / l2), over = (u: number) => y + (y1 - y) * klam(u, 0, 1) - hojd(px, pz)
    return Math.min(over(t - halv), over(t + halv)) < topp
  }
  return BUSKARNA.some((b) => nara(b.x, b.z, b.radie, b.hojd + 0.15)) || TRADEN.some((t) => nara(t.x, t.z, 0.25, t.hojd))
}
/** Så högt över marken måste man vara för att flyga fritt här, meter. */
export function friHojd(x: number, z: number) {
  let over = 1.5
  for (const b of HUSEN) if (b.h > over && avstand(b.r, x, z) < 0.8 && tillKontur(b.k, x, z) < 0.8) over = b.h
  const q = tillHus66(P.set(x, 0, z))
  if (avstand(HUS66RUTA, q.x, q.z) < 0.8) over = Math.max(over, 8.1)
  for (const t of TRADEN) if (t.hojd > over && Math.hypot(t.x - x, t.z - z) < t.kronradie + 0.6) over = t.hojd + 0.6
  return over
}

/** `hogst` = så många meter över marken punkten får ligga. */
export function begransaMal(p: Vector3, hogst = MOT_Y[1]) {
  p.x = klam(p.x, gatan.x0 - UT, gatan.x1 + UT)
  p.z = klam(p.z, gatan.z0 - UT, gatan.z1 + UT)
  const y = hojd(p.x, p.z)
  p.y = klam(p.y, y + MOT_Y[0], y + hogst)
  return p
}

/** Flyttar en kamerapunkt kortaste vägen till tillåten plats. */
export function begransaKamera(p: Vector3, jul: boolean) {
  const q = tillHus66(p), mark = hojd(p.x, p.z)
  let over = LAGST
  const lyft = (d: number, h: number, kant: number) => { if (d < kant) { const t = 1 - d / kant; over = Math.max(over, h * t * t * (3 - 2 * t)) } }
  for (const l of LYFT) lyft(avstand(l.r, q.x, q.z), l.h, l.kant)
  if (jul) for (const l of GRANAR) lyft(avstand(l.r, q.x, q.z), l.h, l.kant)
  for (const b of HUSEN) if (avstand(b.r, p.x, p.z) < HUSKANT) lyft(tillKontur(b.k, p.x, p.z), b.h, HUSKANT)
  for (const h of HACKAR) if (avstand(h.r, p.x, p.z) < h.halv + HACKKANT) for (let i = 1; i < h.linje.length; i++) lyft(tillLinje(...h.linje[i - 1], ...h.linje[i], p.x, p.z) - h.halv, h.h, HACKKANT)
  for (const { h, r, over: o } of PRYLAR) if (Math.abs(h.x - p.x) < r + PRYLKANT && Math.abs(h.z - p.z) < r + PRYLKANT) lyft(tillHinder(h, p.x, p.z), o, PRYLKANT)
  q.y = Math.max(q.y, mark + over)
  // Nr 66: glid ut genom närmaste vägg, eller upp genom taket.
  for (let varv = 0; varv < 3; varv++) for (const { r, h } of HUS) {
    const inne = q.x > r.x0 - MARGINAL && q.x < r.x1 + MARGINAL && q.z > r.z0 - MARGINAL && q.z < r.z1 + MARGINAL
    if (!inne) continue
    const upp = h(klam(q.x, r.x0, r.x1), klam(q.z, r.z0, r.z1)) + MARGINAL - q.y
    if (upp <= 0) continue
    const fram = r.z1 + MARGINAL - q.z, bak = q.z - r.z0 + MARGINAL, norr = r.x1 + MARGINAL - q.x, soder = q.x - r.x0 + MARGINAL
    const minst = Math.min(upp, fram, bak, norr, soder)
    if (minst === upp) q.y += upp
    else if (minst === fram) q.z += fram
    else if (minst === bak) q.z -= bak
    else if (minst === norr) q.x += norr
    else q.x -= soder
  }
  return p.copy(tillVarld(q.x, q.y, q.z))
}
