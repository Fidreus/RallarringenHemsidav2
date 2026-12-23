// Tolkar gatans data till byggbara mått per hus: stomme, tak, utbyggnader och varje öppning. Ren räkning, så att julpyntet kan hängas på samma mått.
import { MATT as M } from '../../hus/matt'
import type { V3 } from '../../hus/geo'
import { HUSA, type Hex, type HusA, type OppningA, type P2 } from '../data'

const RAD = Math.PI / 180
export const TAN = Math.tan(M.lutning * RAD), UT = M.takfotUtsprang, Q = M.gavelUtsprang, B = M.bredd, DJ = M.djup, H = M.takfot, S = M.skarmtakHojd
/** Huvudtakets översida vid ett Z, på båda takfallen. */
export const takhojd = (z: number) => H + TAN * Math.min(UT - z, DJ + UT + z)
/** Z där bakre takfallet når höjden y. */
export const bakfall = (y: number) => -DJ - UT + (y - H) / TAN

/** En öppning på plats: p = mitt i underkanten på väggens utsida, n = utåt, allt i husramen. */
export interface Op extends Omit<OppningA, 'mitt' | 'y' | 'plan' | 'foderbredd'> {
  p: V3; n: V3; F: number
  /** Fodrets bredd åt vänster och höger sett utifrån, smalare när två öppningar sitter tätt. */
  Fv: number; Fh: number
  /** Så stor del nerifrån som är en tät fyllning. */
  fylld?: number
  /** Svart markiskassett ovanför. */
  kassett?: true
}
/** Takstol med två fall: r = ytterkanter (a längs nocken, c tvärs), fot och nock i höjd. */
export interface Tak2 { x0: number; x1: number; z0: number; z1: number; fot: number; nock: number; mitt: number }
export type Farg = 'vagg' | 'foder' | 'mork' | 'vit'
/** Vågrät list: gavel-fri, gavel-garage, garagets långsida, frontespisen eller runt hela huset. */
export type Band = ['fri' | 'gar' | 'sida' | 'front' | 'runt', number, number, Farg]
export interface Till { slag: 'uterum' | 'altantak' | 'pergola' | 'förråd'; x0: number; x1: number; z0: number; z1: number; yn: number; yf: number; tak: 'glas' | 'skiva' | 'platt' | 'tegel'; form: 'pulpet' | 'nockZ' | 'nockX' | 'platt'; nock: number; brost: number; ton?: Hex; snett?: number; tatNorr?: true }
export interface Form {
  nr: number; h: HusA
  /** Köksutbyggnaden. */
  U: { b: number; d: number; karnap?: true }
  /** Frontespisen: tak, gavelväggens Z. */
  F: Tak2 & { zv: number }
  G: (Tak2 & { stangt: boolean; genom?: true; xv: number; zf: number; zb: number; forrad: number }) | null
  K: (Tak2 & { zv: number; v0: number; v1: number }) | null
  Bu: (Tak2 & { zv: number; v0: number; v1: number; pulpet?: true; vagg: 'fasad' | 'vit' }) | null
  T: Till[]
  op: Op[]
  band: Band[]
  stolpe: { x: number; z: number; farg: Hex; fot: Hex; hog?: true }[]
  /** Röda huvar, små rör och svarta skorstenar: [X, Z, överkant över nocken]. */
  huvar: P2[]; ror: P2[]; skorsten: { x: number; z: number; topp: number; rund: boolean }[]
}

interface Eget { vagg?: number; kant?: number; nockX?: number; garnock?: number; garvagg?: number; garfram?: number; kupa?: number; bak?: [number, number, number?]; utan?: string[]; band?: Band[]; genom?: true; forrad?: number }
/** Det som skiljer husen från typ A utöver fälten i data (docs/HUSEN.md, mätt i foto och film). */
export const EGET: Record<number, Eget> = {
  1: { vagg: 2.26, kant: 2.75, bak: [2.5, 4.5], band: [['fri', 2.35, 2.43, 'vagg'], ['fri', 4.86, 4.94, 'vagg']] },
  7: { band: [['sida', 2.44, 2.54, 'foder'], ['gar', 5.25, 5.34, 'foder']] },
  8: { garnock: 5.05, band: [['gar', 5.1, 5.38, 'foder']] },
  10: { vagg: 2.45, kant: 3, garnock: 5.05, band: [['fri', 2.4, 2.5, 'foder'], ['fri', 5.05, 5.15, 'foder']] },
  14: { vagg: 2.35, kant: 2.92 },
  16: { bak: [2.5, 4.5], utan: ['kontor', 'utbygg-syd'], band: [['runt', 2.3, 2.4, 'foder'], ['fri', 4.85, 4.95, 'foder'], ['runt', 0.12, 0.22, 'vit']] },
  18: { band: [['fri', 2.45, 2.55, 'foder']] },
  20: { genom: true, band: [['fri', 2.15, 2.25, 'mork'], ['fri', 4.85, 4.95, 'mork']] },
  22: { band: [['fri', 4.91, 4.98, 'foder']] },
  26: { garnock: 5 },
  28: { kupa: 6.6, band: [['fri', 2.16, 2.23, 'vagg']] },
  30: { band: [['fri', 2.56, 2.63, 'vagg']] },
  34: { band: [['fri', 2.46, 2.53, 'vagg']] },
  38: { kupa: 6.9, band: [['fri', 2.32, 2.39, 'vagg']] },
  40: { kupa: 6.9, bak: [2.9, 3.6], utan: ['utbygg-syd'], band: [['fri', 2.5, 2.6, 'foder']] },
  42: { kupa: 6.8, band: [['fri', 2.44, 2.57, 'foder']] },
  50: { vagg: 2.15, kant: 2.6, band: [['front', 2.4, 2.5, 'foder']] },
  52: { utan: ['kontor', 'utbygg-syd'] },
  54: { band: [['gar', 4.95, 5.05, 'foder']] },
  56: { vagg: 2.2, kant: 2.6, bak: [2.5, 4.3, 4.6] },
  58: { vagg: 2.55, kant: 2.92, garfram: -0.5, bak: [2.5, 4.1], band: [['fri', 2.26, 2.34, 'vagg'], ['fri', 4.86, 4.95, 'vagg'], ['gar', 4.86, 4.95, 'vagg']] },
  60: { vagg: 2.62, kant: 3.1, nockX: 3.3, garfram: -0.3, forrad: -3, bak: [2.5, 3.6], band: [['fri', 2.26, 2.35, 'vit'], ['fri', 4.84, 4.93, 'vit'], ['gar', 4.84, 4.93, 'vit'], ['sida', 2.38, 2.46, 'vit']] },
  62: { vagg: 2.6, kant: 3.05, nockX: 3.03, garvagg: -5.55, garfram: -0.5, band: [['fri', 2.3, 2.42, 'foder'], ['fri', 4.84, 4.96, 'foder'], ['gar', 4.84, 4.96, 'foder']] },
  70: { vagg: 2.5, kant: 3.07, nockX: 3.35, garfram: -0.4, band: [['gar', 4.76, 4.85, 'vagg'], ['sida', 2.36, 2.44, 'vagg']] }
}

const STOLPE: [RegExp, Hex][] = [[/röd/, '#A52A30'], [/koboltblå/, '#23307F'], [/grågrön/, '#747A74'], [/grå/, '#A9AEB0'], [/beige/, '#DAD2BF'], [/gräddvit/, '#E9E4D3'], [/./, '#F0F0EC']]
const stolpfarg = (s: string): Hex => (s.startsWith('#') ? s : STOLPE.find(([r]) => r.test(s))![1])

function garaget(h: HusA, e: Eget): Form['G'] {
  const g = h.garage
  if (!g || g.slag === 'inget') return null
  const x0 = g.X0 ?? -4.1, z0 = g.Z0 ?? -10.1, z1 = g.Z1 ?? 0.1, port = h.oppningar?.find((o) => o.vagg === 'garage-fram' && o.plan), fot = M.garage.takfot
  const nock = e.garnock ?? fot + Math.tan(M.garage.lutning * RAD) * (z1 - z0) / 2, zf = e.garfram ?? (port?.plan && port.plan[1] > 0.5 ? port.plan[1] : Math.min(0, z1 - 0.32))
  return { stangt: g.slag === 'garage', genom: e.genom, x0, x1: 0, z0, z1, fot, nock, mitt: (z0 + z1) / 2, xv: e.garvagg ?? x0 + 0.3, zf, zb: z0 + 0.4, forrad: e.forrad ?? z0 + 3.7 }
}

function tillbyggt(h: HusA): Till[] {
  return (h.tillbyggt ?? []).map((t): Till => {
    const xs = t.poly.map((p) => p[0]), zs = t.poly.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), nr = h.nr
    const u: Till = { slag: t.slag, x0, x1, z0, z1: z1 < -9 ? -DJ : z1, yn: t.hojd, yf: 0, tak: t.tak === 'tegel' || t.tak === 'glas' || t.tak === 'platt' ? t.tak : 'skiva', form: 'pulpet', nock: 0, brost: 0.55 }
    u.yf = Math.max(1.95, u.yn - (u.z1 - z0) * (t.slag === 'förråd' ? 0.17 : 0.085))
    if (nr === 1 && t.slag === 'altantak') return { ...u, z1, yf: 2.25, yn: 2.42, ton: '#566065' } // glastaket framför utbyggnaden
    if (nr === 7 && t.slag === 'uterum') return { ...u, x0: 9.97, form: 'nockX', yn: 2.5, yf: 2.5, nock: 3.75, brost: 0 }
    if (nr === 20) return { ...u, form: 'nockZ', yn: 2.35, yf: 2.35, nock: 2.95, tak: 'tegel', ton: '#b4624c' }
    if (nr === 22) return { ...u, form: 'nockZ', yn: 2.4, yf: 2.4, nock: 3.3, ton: '#eef0ee' }
    if (nr === 28 && t.slag === 'uterum') return { ...u, form: 'nockZ', yn: 2.4, yf: 2.4, nock: 3.4, ton: '#e9ecec', tatNorr: true }
    if (nr === 30 && t.slag === 'uterum') return { ...u, form: 'nockZ', yn: 2.4, yf: 2.4, nock: 3.1, ton: '#eef0ee' }
    if (nr === 26) return { ...u, yn: 2.45, yf: 2, ton: '#dcd6c4', brost: 0.1, snett: t.slag === 'uterum' ? 1.9 : undefined }
    if (nr === 52) return t.tak === 'tegel' ? { ...u, z1, form: 'nockX', yn: 2.75, yf: 2.75, nock: 4 } : { ...u, x0: B, form: 'platt', yn: 2.62, yf: 2.45, ton: '#c9cccc' }
    if (nr === 54) return { ...u, yn: 2.5, yf: 2.3, tak: 'platt', ton: '#4a4e52' }
    if (nr === 16) return { ...u, x0: -4, x1: -0.9, yn: 2.4, yf: 2.3, tak: 'platt', ton: '#3a3d40' }
    if (nr === 8 || nr === 14) return { ...u, tak: 'glas', ton: '#e2e6e7' } // vitt kanalplasttak med åsar
    if (nr === 1 || nr === 3) return { ...u, ton: t.tak === 'glas' ? '#566065' : u.ton }
    if (nr === 38 || nr === 40) return { ...u, ton: '#8f9599' }
    return u
  })
}

const sammaVagg = (a: Op, b: Op) => a.n[0] * b.n[0] + a.n[2] * b.n[2] > 0.99 && Math.abs((a.p[0] - b.p[0]) * a.n[0] + (a.p[2] - b.p[2]) * a.n[2]) < 0.05
/** Läge åt höger sett utifrån. */
export const langs = (o: Pick<Op, 'p' | 'n'>) => o.p[0] * o.n[2] - o.p[2] * o.n[0]

function oppningar(h: HusA, f: Form, e: Eget): Op[] {
  const las = h.oppningar ?? [], alla: (OppningA & { fylld?: number; kassett?: true })[] = [], utan = new Set(e.utan), nr = h.nr
  const finns = (v: string, t?: (o: OppningA) => boolean) => las.some((o) => o.vagg === v && (t?.(o) ?? true))
  for (const o of las) if (!(nr === 26 && o.vagg === 'bakutbygg')) alla.push({ ...o }) // nr 26: uterummets glasvägg byggs med uterummet
  const std = (vagg: string, slag: OppningA['slag'], mitt: number, y: number, b: number, hojd: number, luft = 1, form?: OppningA['form']) => alla.push({ vagg, slag, mitt, y, b, h: hojd, luft, form, gissat: 1 })
  if (!finns('utbygg-fram', (o) => o.y < 2)) std('utbygg-fram', 'fonster', 2.165, 0.81, 3.31, 1.34, 3)
  if (!finns('fram', (o) => o.slag === 'dorr')) std('fram', 'dorr', 4.885, 0.04, 0.99, 2.07)
  if (!finns('fram', (o) => o.slag !== 'dorr' && o.mitt > 5.2 && o.mitt < 6.3)) std('fram', 'fonster', 5.69, 0.92, 0.36, 1.19)
  if (!finns('fram', (o) => o.mitt > 6.5) && !utan.has('kontor')) std('fram', 'fonster', 7.9, 0.75, 1.2, 1.4, 2)
  if (!finns('utbygg-nord') && !f.U.karnap) std('utbygg-nord', 'fonster', f.U.d * 0.57, 0.77, 1.05, 1.25)
  if (!finns('utbygg-syd') && !utan.has('utbygg-syd')) std('utbygg-syd', 'fonster', f.U.d * 0.6, 0.77, 1.08, 1.26)
  if (f.G?.stangt && !finns('garage-fram', (o) => o.slag === 'port')) std('garage-fram', 'port', -2.2, 0.02, 2.5, 2.05)
  if (nr === 7) std('gavel-garage', 'fonster', -5.2, 5.75, 0.42, 0.42, 1, 'rund')
  if (f.K && !finns('kupa')) std('kupa', 'fonster', f.K.mitt, 3.8, Math.min(f.K.v1 - f.K.v0 - 0.7, 0.55 * (f.K.x1 - f.K.x0)), 1, 3)
  // Baksidan där inget foto når: samma mönster som på de hus vars baksida är läst, minus det som hamnar bakom en utbyggnad
  if (!finns('bak')) for (const [slag, m, y, b, hojd, l] of [['fonster', 1.35, 0.8, 1.3, 1.2, 2], ['altandorr', 2.9, 0.1, 1.25, 1.98, 2], ['fonster', 4.4, 0.8, 1.3, 1.2, 2], ['fonster', 8, 0.9, 0.95, 1.1, 1]] as const) {
    if (f.Bu && m + b / 2 + 0.2 > f.Bu.v0 && m - b / 2 - 0.2 < f.Bu.v1) continue
    if (f.T.some((t) => t.slag === 'förråd' && t.z0 < -DJ && m > t.x0 - 0.5 && m < t.x1 + 0.5)) continue
    std('bak', slag, m, y, b, hojd, l)
  }
  if (f.Bu && !finns('bakutbygg', (o) => o.plan?.[0] !== 'X')) {
    const w = f.Bu.v1 - f.Bu.v0, m = (f.Bu.v0 + f.Bu.v1) / 2
    if (nr === 40) { std('bakutbygg', 'fonster', m, 0.8, 1.8, 1.25, 2); for (const z of [-11.35, -12.45, -13.55]) alla.push({ vagg: 'bakutbygg', slag: 'glasparti', mitt: z, y: 0.12, b: 0.95, h: 2.15, luft: 1, plan: ['X', f.Bu.v0], gissat: 1 }) }
    else if (nr === 56) { std('bakutbygg', 'fonster', f.Bu.v0 + 1.7, 0.8, 1.5, 1.2, 2); std('bakutbygg', 'altandorr', m, 0.1, 1.9, 2, 2); std('bakutbygg', 'fonster', f.Bu.v1 - 1.7, 0.8, 1.5, 1.2, 2) }
    else std('bakutbygg', 'glasparti', m, 0.12, Math.min(3.6, w * 0.56), 2.02, 4)
  }

  if (nr === 52) { // köksfönstret är tre skilda smala fönster
    const i = alla.findIndex((o) => o.vagg === 'utbygg-fram'), k = alla[i], b = 0.78
    alla.splice(i, 1, ...[-1, 0, 1].map((q) => ({ ...k, luft: 1, b, mitt: k.mitt + (q * (k.b - b)) / 2 })))
  }

  const ut: Op[] = alla.map(({ mitt, y, plan, foderbredd, ...o }) => {
    const G = f.G, X: V3 = [1, 0, 0], NX: V3 = [-1, 0, 0], Z: V3 = [0, 0, 1], NZ: V3 = [0, 0, -1]
    let p: V3 = [mitt, y, 0], n: V3 = Z, b = o.b
    if (nr === 7 && y > 3 && o.vagg === 'utbygg-fram') o.form = 'halv'
    if ((nr === 50 && y > 3 && o.vagg === 'utbygg-fram') || ((nr === 22 || nr === 54) && o.form === 'halv')) o.form = 'sol'
    switch (o.vagg) {
      case 'utbygg-fram': {
        p = [mitt, y, f.U.d]
        if (y > 2.4) p[2] = f.F.zv + 0.02
        else if (f.U.karnap) { const s = Math.SQRT1_2; if (mitt < 0.7) { p = [0.35, y, 2.65]; n = [-s, 0, s] } else if (mitt > 3.5) { p = [3.85, y, 2.65]; n = [s, 0, s] } else p[2] = 3 }
        break
      }
      case 'utbygg-syd': case 'gavel-garage': p = [0, y, mitt]; n = NX; break
      case 'utbygg-nord': p = [f.U.b, y, mitt]; n = X; break
      case 'gavel-fri': p = [plan && plan[1] > 11 ? 14.25 : B, y, mitt]; n = X; break
      case 'bak': p = [mitt, y, -DJ]; n = NZ; break
      case 'kupa': p = [mitt, y, f.K?.zv ?? -9.75]; n = NZ; break
      case 'garage-fram': if (G) { b = Math.min(b, -G.xv - 0.45); p = [Math.max(G.xv + b / 2 + 0.2, Math.min(-b / 2 - 0.14, mitt)), y, G.zf] } break
      case 'garage-sida': p = [G?.xv ?? -3.8, y, mitt]; n = NX; break
      case 'bakutbygg': if (plan?.[0] === 'X') { const v = plan[1] > 3 ? f.Bu!.v1 : f.Bu!.v0; p = [v, y, mitt]; n = plan[1] > 3 ? X : NX } else { p = [mitt, y, f.Bu?.zv ?? -14]; n = NZ } break
    }
    // Avlästa foderbredder räknar in karm och båge, som är lika vita på håll
    const F = foderbredd ? 0.12 + Math.max(0, foderbredd - 0.2) * 0.62 : nr === 62 ? 0.165 : 0.12, luft = o.luft ?? (o.slag === 'fonster' ? Math.max(1, Math.round(b / 1.05)) : 1)
    return { ...o, b, luft, p, n, F, Fv: F, Fh: F }
  }).filter((o) => (o.vagg !== 'kupa' || f.K) && (o.vagg !== 'bakutbygg' || f.Bu) && (!o.vagg.startsWith('garage') || f.G))
  for (const o of ut) {
    // Sidoljuset får inte ligga i dörren
    if (o.vagg === 'fram' && o.slag !== 'dorr' && o.b < 0.6) { const d = ut.find((x) => x.vagg === 'fram' && x.slag === 'dorr')!; o.p[0] = Math.max(o.p[0], d.p[0] + d.b / 2 + 0.09 + o.b / 2) }
    if (nr === 8 && o.vagg.startsWith('utbygg')) o.fylld = 0.42
    if (nr === 10 && ((o.vagg === 'gavel-fri' && o.p[1] > 3) || o.vagg === 'utbygg-fram')) o.kassett = true
    if (nr === 60 && o.vagg === 'gavel-fri' && o.b === 0.75) o.sprojs = [2, 2] // korsspröjs som i de övre (foto 2)
    if (nr === 58 && o.slag === 'fonster' && !o.form && (o.vagg.startsWith('utbygg') || o.vagg === 'gavel-fri')) { o.sprojs = [1, 2]; o.smyg ??= h.farger.bleck; o.bleck ??= h.farger.bleck }
  }
  // Två öppningar tätt intill varandra delar på fodret
  for (const a of ut) for (const b of ut) {
    if (a === b || !sammaVagg(a, b) || a.p[1] > b.p[1] + b.h || b.p[1] > a.p[1] + a.h) continue
    const m = langs(b) - b.b / 2 - langs(a) - a.b / 2
    if (m > -0.05 && m < a.F + b.F) { a.Fh = Math.max(0.02, m / 2); b.Fv = Math.max(0.02, m / 2) }
  }
  return ut
}

export function tolka(h: HusA): Form {
  const e = EGET[h.nr] ?? {}, d = e.vagg ?? M.utbygg.djup, xm = e.nockX ?? M.frontespis.bredd / 2, nockf = H + TAN * (xm + UT), nr = h.nr
  const Fr: Form['F'] = { x0: -UT, x1: xm * 2 + UT, z0: -xm - 0.1, z1: e.kant ?? (nr >= 20 && nr <= 42 ? 3 : 3.21), fot: H, nock: nockf, mitt: xm, zv: d }
  const f: Form = { nr, h, U: { b: nr === 58 ? 4.27 : M.utbygg.bredd, d: nr === 14 ? 3 : d, ...(nr === 14 ? { karnap: true as const } : {}) }, F: Fr, G: garaget(h, e), K: null, Bu: null, T: tillbyggt(h), op: [], band: e.band ?? [], stolpe: [], huvar: [], ror: [], skorsten: [] }
  if (h.kupa) {
    const { X0, X1 } = h.kupa, nock = e.kupa ?? 6.5
    f.K = { x0: X0, x1: X1, z0: -10.2, z1: bakfall(nock) + 0.1, fot: 5.2, nock, mitt: (X0 + X1) / 2, zv: -9.75, v0: X0 + 0.36, v1: X1 - 0.36 }
  }
  if (h.bakut) {
    const { X0, X1, djup, tak } = h.bakut, [fot, nock, m] = e.bak ?? [2.5, 3.6], pul = tak !== 'sadel'
    f.Bu = { x0: X0, x1: X1, z0: -DJ - djup, z1: bakfall(nock) + 0.1, fot: pul ? 2.4 : fot, nock: pul ? 2.7 : nock, mitt: m ?? (X0 + X1) / 2, zv: -DJ - djup + 0.36, v0: X0 + 0.4, v1: X1 - 0.4, vagg: h.bakut.farg === 'vit' ? 'vit' : 'fasad', ...(pul ? { pulpet: true as const } : {}) }
  }
  f.op = oppningar(h, f, e)
  const st = h.entre?.stolpar ?? (nr === 16 || nr === 52 ? [] : [[6.3, 2.6, 'vit'] as [number, number, string]])
  f.stolpe = st.map(([x, z, c]) => ({ x, z: x > 0 ? Math.min(z, Fr.zv - 0.05) : z, farg: h.farger.stolpe && nr !== 7 ? h.farger.stolpe : stolpfarg(c), fot: nr === 58 ? '#ecebe6' : '#a9a7a0', ...(/stenfot|sockelsten/.test(c) ? { hog: true as const } : {}) }))
  for (const s of h.tak.skorsten ?? []) {
    const x = s.X ?? 0, z = s.Z ?? 0
    if (/huv/.test(s.slag)) { f.huvar.push([x, z]); if ((s.antal ?? 1) > 1 || /två/.test(s.slag)) f.huvar.push([x + 0.3, z - 0.3]) }
    else if (/litet|avluft/.test(s.slag)) f.ror.push([x, z])
    else f.skorsten.push({ x, z, topp: z < -7.5 ? takhojd(z) + 2.2 : M.nock + (s.over_nock ?? ({ 7: 1.1, 18: 1.3, 28: 1.2, 42: 0.85 } as Record<number, number>)[nr] ?? 1), rund: nr === 62 || nr === 7 })
  }
  return f
}

let klara: Form[] | null = null
/** De 26 husen av typ A som byggs ur data. */
export const formerna = (): Form[] => (klara ??= HUSA.filter((h) => !h.egen).map(tolka))
