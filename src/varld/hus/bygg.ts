// Hus typ A: ett helt hus ur måtten i matt.ts, med valfria färger, öppningar, garage och spegelvändning.
import { Group, Mesh, PointLight, type BufferGeometry, type Material } from 'three/webgpu'
import { uNatt, uSno } from '../miljo'
import { slump } from '../slump'
import type { Del, Sammanhang } from '../typer'
import { avst, enhet, farg, kryss, linje, minus, Nat, plus, prick, rektangel, ton, type Halvplan, type V3, type V4 } from './geo'
import { ranna, stupror, vindskiva } from './lister'
import { lamnaMaterial, lanaMaterial } from './material'
import { BAK, FODER, MATT as M, SKORSTEN, takhojd, TREKANTER, type Oppning, type Vagg } from './matt'
import { byggPanel, parlspont, type Hal, type Panel } from './panel'
import { laggMossa, laggNock, laggPannor, PANNA, paTak, takfall, type Pannform, type Takfall } from './pannor'
import { laggIstappar, laggSno, nocksno, snokudde, type SnoVal } from './sno'
import * as T from './tillbehor'

export interface HusASpec {
  farger: { fasad: string; foder: string; vindskiva: string; stolpe: string; sockel: string; tak: string; plat?: string; ranna?: string }
  /** Speglar huset i x = 0. Placera gruppen vid spegellinjen (nr 64: x = 28 i nr 66:s ram). */
  spegel?: boolean
  garage: 'garage' | 'carport' | 'inget'
  oppningar: readonly Oppning[]
  takfonster?: readonly { x: number; z: number; b: number; l: number }[]
  huvar?: readonly { x: number; z: number }[]
  nummer?: { text: string; x: number; y: number }
  entrelampa?: { x: number; y: number }
  garagelampa?: { x: number; y: number }
  slangvinda?: { x: number; y: number }
  blomkruka?: { x: number; y: number; z: number }
  /** Fästet på södra gaveln som [X, Y, Z], eller sant för det vanliga läget. */
  parabol?: boolean | V3
  /** Uterum och takkupa på baksidan. */
  bak?: boolean | Baksida
  /** Takets utsprång vid södra gaveln, om det skiljer sig från det norra. */
  utsprangSyd?: number
  /** Garagetak med nocken längre bak. Då når bakre takfallet in bakom huvudhuset, fram till X = `in`. */
  garagetak?: { nockZ: number; in: number }
  /** Vita vågräta lister tvärs över norra gaveln, som [underkant, överkant]. */
  gavellister?: readonly (readonly [number, number])[]
  /** Antal riktiga ljuskällor, 0 till 2. Lampglasen lyser ändå. */
  ljus?: 0 | 1 | 2
  /** Utan värde följs kvaliteten. `fjarr` är för hus som aldrig ses på nära håll. */
  detalj?: 'hog' | 'mellan' | 'lag' | 'fjarr'
  /** Tar över takytorna (månghörningar i takfallets u och v). Då läggs riktiga pannor bara i raden vid takfoten, och `fran` säger var den slutar. */
  takyta?: (t: Takfall, bitar: number[][][], fran: number) => void
  fro?: number
}

export interface Baksida {
  /** Kupans väggar och takfot i X. */
  kupa?: { x0: number; x1: number; sida: number }
  rokror?: boolean
  /** De två trekantiga fönstren i uterummets gavel. */
  trekanter?: boolean
  /** Vitt insynsskydd ut från baksidans norra hörn. */
  insynsskydd?: boolean
  /** Blå markiser med vita ränder över uterummets glas och kupans fönster. */
  markiser?: boolean
}

export const FARGER_66: HusASpec['farger'] = { fasad: '#b5ac9b', foder: '#eceae4', vindskiva: '#eeede9', stolpe: '#17191c', sockel: '#8a8982', tak: '#945d55', plat: '#8f4f4a' }

const RAD = Math.PI / 180, Y: V3 = [0, 1, 0], NY: V3 = [0, -1, 0], X: V3 = [1, 0, 0], Z: V3 = [0, 0, 1], NX: V3 = [-1, 0, 0], NZ: V3 = [0, 0, -1]
const { bredd: W, djup: D, takfot: H, takfotUtsprang: U, gavelUtsprang: Q, skarmtakHojd: S } = M, UB = M.utbygg, F = M.frontespis, G = M.garage
const TAN = Math.tan(M.lutning * RAD), COS = Math.cos(M.lutning * RAD), TJ = 0.17, FZ = UB.djup + F.utsprang
const GU = 0.4, GSIDA = 0.3, GS = 2.4, eTAN = Math.tan(BAK.lutning * RAD), eCOS = Math.cos(BAK.lutning * RAD)
export { SKORSTEN }

export function byggHusA(spec: HusASpec, ctx: Sammanhang): Del {
  const detalj = spec.detalj ?? ctx.kvalitet, hog = detalj === 'hog', fjarr = detalj === 'fjarr', lag = detalj === 'lag' || fjarr, rnd = slump(spec.fro ?? 66), bak = !!spec.bak, bv: Baksida = typeof spec.bak === 'object' ? spec.bak : {}, harGarage = spec.garage !== 'inget', stangt = spec.garage === 'garage'
  const c = { fasad: farg(spec.farger.fasad), vit: farg(spec.farger.foder), vind: farg(spec.farger.vindskiva), stolpe: farg(spec.farger.stolpe), sockel: farg(spec.farger.sockel), tak: farg(spec.farger.tak), plat: farg(spec.farger.plat ?? FARGER_66.plat!), ranna: farg(spec.farger.ranna ?? '#e4e5e2'), bruk: farg('#a59c90') }
  const tra = new Nat(), tak = new Nat(), snotak = new Nat(), plat = new Nat(), betong = new Nat(), glas = new Nat(), sno = new Nat(), is = new Nat()

  const QS = spec.utsprangSyd ?? Q, GN = spec.garagetak?.nockZ ?? G.nockZ, GIN = spec.garagetak?.in ?? 0, GTAN = (G.nock - G.takfot) / (GU - GN), GCOS = Math.cos(Math.atan(GTAN)), GBAK = 2 * GN - GU, GVAGG = GBAK + GU, GINZ = (H - G.takfot + TAN * (D + U) + GTAN * GBAK) / (GTAN - TAN)
  const K = { ...BAK.kupa, ...bv.kupa }, KTAN = Math.tan(K.lutning * RAD), KCOS = Math.cos(K.lutning * RAD)

  /** Så långt ut under takfoten når uterummets gavel. */
  const EL = -(U - (S - H + TJ / eCOS) / eTAN) + 0.07

  // --- Väggar ---------------------------------------------------------------------------------
  const hal = (v: Vagg, a: number, s: number): Hal[] => spec.oppningar.filter((o) => o.vagg === v).map((o) => { const m = (o.mitt - a) * s; return { x0: m - o.b / 2, x1: m + o.b / 2, y0: o.y, y1: o.y + o.h } })
  /** Vägg från a till b (vänster till höger sett utifrån) längs X eller Z. */
  const vagg = (ez: V3, fast: number, a: number, b: number, topp: number | ((q: number) => number), o: Partial<Panel> & { namn?: Vagg; bryt?: number } = {}) => {
    const langsX = ez[2] !== 0, s = Math.sign(b - a), l = Math.abs(b - a), t = typeof topp === 'number' ? () => topp : topp
    const pk = [0, ...(o.bryt !== undefined ? [(o.bryt - a) * s] : []), l]
    byggPanel(tra, betong, {
      o: langsX ? [a, 0, fast] : [fast, 0, a], ex: langsX ? [s, 0, 0] : [0, 0, s], ez, bredd: l, topp: pk.map((q) => [q, t(a + q * s)]), hal: o.namn ? hal(o.namn, a, s) : [], foder: FODER - 0.004,
      fasad: c.fasad, vit: c.vit, sockelfarg: c.sockel, enkel: !hog, ...o
    }, rnd)
  }
  const huvudtopp = (z: number) => Math.min(takhojd(z), takhojd(-D - z)) - TJ / COS
  const garagetopp = (z: number) => Math.min(G.takfot + GTAN * (GU - z), G.takfot + GTAN * (z - GBAK)) - TJ / GCOS
  vagg(Z, 0, UB.bredd, W, S, { namn: 'fram', knut: [false, true], ljus: 0.85 })
  vagg(Z, UB.djup, 0, UB.bredd, S, { namn: 'utbygg-fram', knut: [true, true] })
  vagg(NX, 0, 0, UB.djup, S, { namn: 'utbygg-syd', knut: [true, true], ljus: 0.9 })
  vagg(X, UB.bredd, UB.djup, 0, S, { namn: 'utbygg-nord', knut: [true, false], ljus: 0.75 })
  const snitt = harGarage ? 2.3 : 0.14
  if (stangt) vagg(NX, 0, -D, GVAGG, 2.35, { knut: [true, false] })
  vagg(NX, 0, -D, 0, huvudtopp, { namn: 'gavel-syd', bryt: -D / 2, ner: stangt ? snitt : 0.14, sockel: !stangt, knut: [!stangt, !harGarage] })
  vagg(X, W, 0, -D, huvudtopp, { namn: 'gavel-nord', bryt: -D / 2, knut: [true, true] })
  vagg(NZ, -D, W, bak ? F.bredd : 0, S, { namn: 'bak', knut: [true, !bak] })
  if (stangt) {
    vagg(Z, 0, -G.bredd, 0, GS, { namn: 'garage-fram', knut: [true, false], ljus: 0.9 })
    vagg(NX, -G.bredd, GVAGG, 0, garagetopp, { namn: 'garage-syd', bryt: GN, knut: [true, true] })
    vagg(NZ, GVAGG, GIN, -G.bredd, GS, { namn: 'garage-bak', knut: [GIN > 0, true] })
    // Röd plåt mellan garagetakets kant och uterummets tak
    if (GIN) plat.yta([[GIN, 2.3, GINZ], [GIN, 2.3, GBAK + 0.1], [GIN, G.takfot + GTAN * 0.1 - 0.06, GBAK + 0.1], [GIN, G.takfot + GTAN * (GINZ - GBAK) - 0.06, GINZ]], X, Z, Y, c.plat, [0.45, 0, 0.9, 0])
  }
  if (bak) {
    const kt = (x: number) => K.takfot + KTAN * Math.min(x - K.x0, K.x1 - x) - TJ / KCOS, eh = F.bredd - EL
    vagg(NX, 0, BAK.horn[0][1], -D, S, { knut: [false, false] })
    // Uterummets gavel ovanför glaset, ut under takfoten som på frontespisen. Glasväggarna under byggs i oppningar/uterum.ts.
    vagg(NZ, BAK.vagg, eh, EL, (x) => H + eTAN * Math.min(x + U, F.bredd + U - x) - TJ / eCOS, {
      bryt: F.bredd / 2, ner: S, sockel: false, hal: bv.trekanter ? TREKANTER.map((t) => { const poly = t.map(([x, y]): [number, number] => [eh - x, y]).reverse(); return { x0: Math.min(...poly.map((p) => p[0])), x1: Math.max(...poly.map((p) => p[0])), y0: t[0][1], y1: Math.max(...t.map((p) => p[1])), poly } }) : []
    })
    vagg(NZ, K.vagg, K.x1 - K.sida, K.x0 + K.sida, kt, { namn: 'kupa', bryt: (K.x0 + K.x1) / 2, ner: 3.2, sockel: false, knut: [true, true] })
    vagg(NX, K.x0 + K.sida, K.vagg, -7.2, K.takfot - 0.06, { ner: 3.2, sockel: false })
    vagg(X, K.x1 - K.sida, -7.2, K.vagg, K.takfot - 0.06, { ner: 3.2, sockel: false })
  }
  // Frontespisens gavel hänger en aning utanför väggen under
  const gz = UB.djup + 0.014, gl = -(U - (S - H + TJ / COS) / TAN) + 0.07, gh = F.bredd - gl
  vagg(Z, gz, gl, gh, (x) => H + TAN * Math.min(x + U, F.bredd + U - x) - TJ / COS, { bryt: F.bredd / 2, ner: S, sockel: false })
  tra.lada([0, S, UB.djup], X, Y, Z, [gl, gh, -0.012, 0.004, -0.05, 0.03], c.fasad, [0.3, 0.1, 0.7, 0.5])
  // --- Vita lister -----------------------------------------------------------------------------
  const list = (o: V3, ex: V3, ez: V3, a: number, b: number, y0: number, y1: number, t = 0.036, ao = 1) => tra.lada(o, Y, ex, ez, [y0, y1, a, b, -0.002, t], c.vit, [0.3, 0.3, ao, 0.5], { fas: 0.004, utan: 'z', uv0: [rnd() * 3, rnd() * 3] })
  list([0, 0, UB.djup], X, Z, -0.034, UB.bredd + 0.034, S - 0.058, S - 0.012, 0.045)
  list([0, 0, 0], X, Z, UB.bredd, W + 0.03, S - 0.045, S, 0.034, 0.7)
  list([UB.bredd, 0, 0], Z, X, 0, UB.djup, S - 0.045, S, 0.034, 0.7)
  list([0, 0, 0], Z, NX, 0, UB.djup, S - 0.045, S, 0.034, 0.7)
  if (stangt) {
    list([-G.bredd, 0, 0], Z, NX, GVAGG - 0.03, 0.03, 2.29, 2.42, 0.034)
    list([0, 0, 0], X, Z, -G.bredd - 0.03, 0, GS - 0.05, GS, 0.034, 0.7)
  }
  const band = (4.64 - H + TJ / COS) / TAN - U
  list([0, 0, 0], Z, NX, -D + band, -band, 4.58, 4.69, 0.034)
  // Lister tvärs över norra gaveln, brutna vid fodren
  for (const [y0, y1] of spec.gavellister ?? []) {
    const e = Math.max(0, ((y0 + y1) / 2 - H + TJ / COS) / TAN - U)
    let bitar = [[-D + e, -e]]
    for (const o of spec.oppningar) if (o.vagg === 'gavel-nord' && o.y - 0.16 < y1 && o.y + o.h + 0.1 > y0) bitar = bitar.flatMap(([a, z]) => [[a, Math.min(z, o.mitt - o.b / 2 - 0.13)], [Math.max(a, o.mitt + o.b / 2 + 0.13), z]]).filter(([a, z]) => z - a > 0.02)
    for (const [a, z] of bitar) list([W, 0, 0], Z, X, a, z, y0, y1, 0.034)
  }
  if (!spec.gavellister && !spec.oppningar.some((o) => o.vagg === 'gavel-nord' && o.y + o.h > 4.4)) list([W, 0, 0], Z, X, -D + band, -band, 4.58, 4.69, 0.034)

  // --- Takfall ---------------------------------------------------------------------------------
  const L = (D / 2 + U) / COS, FL = (F.bredd / 2 + U) / COS, GL = (GU - GN) / GCOS, gap = 0.112
  const flytta = (h: Halvplan, d: number): Halvplan => [h[0], h[1], h[2] + d]
  const zApex = U - (F.bredd / 2 + U) // samma lutning: ränndalen går 45 grader i plan
  const vA = FL
  const valV: Halvplan[] = [flytta(linje([F.bredd / 2, vA], [-U, 0]), gap), flytta(linje([F.bredd + U, 0], [F.bredd / 2, vA]), gap)]
  const fonster = (spec.takfonster ?? []).map((t) => ({ u: t.x, v: (U - t.z) / COS, b: t.b, l: t.l }))
  const fall: Record<string, Takfall> = {
    huvudFram: takfall([0, H, U], X, M.lutning, NZ, { u0: -QS + 0.1, u1: W + Q - 0.1, L, inom: [], bort: [valV, ...fonster.map((f) => rektangel(f.u - f.b / 2 - 0.05, f.u + f.b / 2 + 0.05, f.v - f.l / 2 - 0.02, f.v + f.l / 2 + 0.06))] }),
    huvudBak: takfall([0, H, -D - U], NX, M.lutning, Z, { u0: -W - Q + 0.1, u1: QS - 0.1, L, inom: [], bort: [] }),
    frontV: takfall([-U, H, 0], Z, M.lutning, X, { u0: zApex, u1: FZ - 0.1, L: FL, inom: [flytta(linje([zApex, vA], [U, 0]), -gap)], bort: [] }),
    frontH: takfall([F.bredd + U, H, 0], NZ, M.lutning, NX, { u0: -FZ + 0.1, u1: -zApex, L: FL, inom: [flytta(linje([-U, 0], [-zApex, vA]), -gap)], bort: [] })
  }
  if (harGarage) {
    const GR = Math.atan(GTAN) / RAD
    fall.garageFram = takfall([0, G.takfot, GU], X, GR, NZ, { u0: -G.bredd - GSIDA + 0.1, u1: -0.06, L: GL, inom: [], bort: [] })
    fall.garageBak = takfall([0, G.takfot, GBAK], NX, GR, Z, { u0: GIN ? 0.1 - GIN : 0.06, u1: G.bredd + GSIDA - 0.1, L: GL, inom: [], bort: GIN ? [[[-1, 0, 0.06], [0, 1, -(GINZ - GBAK) / GCOS]]] : [] })
  }
  if (bak) {
    const eL = (F.bredd / 2 + U) / eCOS, zv = -D - U + (F.bredd / 2 + U) * eTAN / TAN, vv = (zv + D + U) / COS, k = K.lutning * RAD, kb = (K.x1 - K.x0) / 2, kL = kb / Math.cos(k), z0 = -D - U + (K.takfot - H) / TAN, z1 = z0 + (kb * Math.tan(k)) / TAN, vz = (z: number) => (z + D + U) / COS, km = (K.x0 + K.x1) / 2
    fall.huvudBak.bort = [
      [flytta(linje([-F.bredd / 2, vv], [-F.bredd - U, 0]), gap * 0.7), flytta(linje([U, 0], [-F.bredd / 2, vv]), gap * 0.7)],
      [[1, 0, K.x1 - K.sida + 0.02], [-1, 0, -(K.x0 + K.sida) + 0.02], [0, 1, -vz(K.vagg)], flytta(linje([-km, vz(z1)], [-K.x1, vz(z0)]), 0.06), flytta(linje([-K.x0, vz(z0)], [-km, vz(z1)]), 0.06)]
    ]
    fall.bakV = takfall([-U, H, 0], Z, BAK.lutning, X, { u0: BAK.kant + 0.1, u1: zv, L: eL, inom: [flytta(linje([-D - U, 0], [zv, eL]), -0.06), [-1, 0, K.vagg - 0.03]], bort: [] })
    fall.bakH = takfall([F.bredd + U, H, 0], NZ, BAK.lutning, NX, { u0: -zv, u1: -BAK.kant - 0.1, L: eL, inom: [flytta(linje([-zv, eL], [D + U, 0]), -0.06), [1, 0, K.vagg - 0.03]], bort: [] })
    fall.kupaV = takfall([K.x0, K.takfot, 0], Z, K.lutning, X, { u0: K.kant + 0.1, u1: z1, L: kL, inom: [flytta(linje([z0, 0], [z1, kL]), -0.05)], bort: [] })
    fall.kupaH = takfall([K.x1, K.takfot, 0], NZ, K.lutning, NX, { u0: -z1, u1: -K.kant - 0.1, L: kL, inom: [flytta(linje([-z1, kL], [-z0, 0]), -0.05)], bort: [] })
  }
  const baksida = new Set(['huvudBak', 'garageBak', 'bakV', 'bakH', 'kupaV', 'kupaH'])
  const form = (namn: string): Pannform => (lag && baksida.has(namn) ? 'bak' : lag || baksida.has(namn) ? 'lag' : hog ? 'nara' : 'mellan')
  // Under snön syns bara de nedersta raderna och pannorna intill takfönstren
  const bar = (namn: string) => (u: number, v: number) => v < (hog ? 0.8 : 0.45) || (namn === 'huvudFram' && fonster.some((f) => Math.abs(u - f.u) < f.b / 2 + 0.3 && v > f.v - f.l / 2 - 0.6 && v < f.v + f.l / 2 + 0.3))
  const nara: Record<string, (u: number, v: number) => number> = { huvudFram: (_, v) => 0.12 + 0.35 * Math.max(0, v / L - 0.75), frontV: () => 0.06, frontH: () => 0.06, garageFram: () => 0.17 }
  for (const [namn, t] of Object.entries(fall)) {
    const synlig = !baksida.has(namn)
    if (synlig || !spec.takyta) laggPannor(tak, t, { form: form(namn), farg: namn.startsWith('front') ? ton(c.tak, 1.08) : c.tak, patina: nara[namn] ?? (() => 0.12), rnd, dold: snotak, bar: bar(namn), antal: spec.takyta && 1 })
    // Mörkt undertak, som också kastar takets skugga
    const P = paTak(t)
    let bitar: number[][][] = [[[t.u0 - 0.08, 0.02], [t.u1 + 0.05, 0.02], [t.u1 + 0.05, t.L - 0.05 * 0.5], [t.u0 - 0.08, t.L - 0.05 * 0.5]]]
    if (namn === 'huvudFram') for (const f of fonster) bitar = bitar.flatMap((q) => rutaBort(q, f.u - f.b / 2, f.u + f.b / 2, f.v - f.l / 2, f.v + f.l / 2))
    if (namn === 'garageBak' && GIN) { const v = (GINZ - GBAK) / GCOS; bitar = [[[-GIN, 0.02], [t.u1 + 0.05, 0.02], [t.u1 + 0.05, v], [-GIN, v]], [[0, v], [t.u1 + 0.05, v], [t.u1 + 0.05, t.L - 0.02], [0, t.L - 0.02]]] }
    for (const h of t.inom) bitar = bitar.map((q) => kapa(q, flytta(h, gap - 0.02))[0]).filter((q) => q.length > 2)
    spec.takyta?.(t, bitar, synlig ? t.L / Math.round(t.L / PANNA.langd) : 0)
    for (const q of bitar) for (const s of [1, -1]) plat.yta(q.map(([u, v]) => P(u, v, -0.05 - (s < 0 ? 0.02 : 0))), s > 0 ? t.n : [-t.n[0], -t.n[1], -t.n[2]], t.u, t.v, [0.17, 0.14, 0.13], [0.95, 0, 0.3, 0])
  }
  // Mossklumpar, flest på garaget precis som i fotot
  if (!lag) {
    if (fall.garageFram) laggMossa(plat, fall.garageFram, hog ? 58 : 24, 0.066, rnd)
    laggMossa(plat, fall.huvudFram, hog ? 16 : 6, 0.045, rnd)
    laggMossa(plat, fall.frontV, hog ? 5 : 0, 0.022, rnd)
  }

  // --- Nockar ----------------------------------------------------------------------------------
  const seg = lag ? 5 : hog ? 10 : 7, ny = H + TAN * (D / 2 + U), fy = H + TAN * (F.bredd / 2 + U), gy = G.takfot + GTAN * (GU - GN), nf = ton(c.tak, 1.12), nv = { bruk: c.bruk, seg, rnd }
  laggNock(tak, [-QS + 0.02, ny, -D / 2], [W + Q - 0.02, ny, -D / 2], Z, TAN, { ...nv, farg: nf, patina: () => 0.85 + rnd() * 0.15 })
  laggNock(tak, [F.bredd / 2, fy, FZ - 0.02], [F.bredd / 2, fy, zApex + 0.02], X, TAN, { ...nv, farg: nf, patina: (s) => (s < 0.8 ? 0.95 : 0.12 + rnd() * 0.15), andar: [true, false] })
  if (harGarage) laggNock(tak, [-G.bredd - GSIDA + 0.02, gy, GN], [-0.02, gy, GN], Z, GTAN, { ...nv, farg: nf, patina: () => 0.22 + rnd() * 0.15, andar: [true, false] })
  if (bak) {
    const km = (K.x0 + K.x1) / 2
    laggNock(tak, [F.bredd / 2, H + eTAN * (F.bredd / 2 + U), BAK.kant + 0.02], [F.bredd / 2, H + eTAN * (F.bredd / 2 + U), K.vagg], X, eTAN, { ...nv, farg: nf, patina: () => 0.5, andar: [true, false] })
    laggNock(tak, [km, K.takfot + KTAN * (km - K.x0), K.kant + 0.02], [km, K.takfot + KTAN * (km - K.x0), -6.05], X, KTAN, { ...nv, farg: nf, patina: () => 0.3, andar: [true, false] })
  }

  // --- Vindskivor och gavelsprång ----------------------------------------------------------------
  const gavel = (t: Takfall, u: number, ut: V3, spr: number, tan: number, o: { start?: number; soffFran?: number; ao?: number } = {}) => {
    const A = paTak(t)(u, 0, 0)
    vindskiva(tra, plat, A, t.v, t.n, ut, t.L, c.vind, { nock: tan, rnd, ...o })
    if (spr > 0.05) parlspont(tra, plus(plus(A, ut, -spr), t.n, -TJ), ut, t.v, [-t.n[0], -t.n[1], -t.n[2]], [[0, o.soffFran ?? 0.1], [spr - 0.004, o.soffFran ?? 0.1], [spr - 0.004, t.L - TJ * tan], [0, t.L - TJ * tan]], c.vit, 0.7, rnd, !hog)
  }
  const vaggV = U / COS // där väggen möter taket, mätt längs taket
  gavel(fall.huvudFram, W + Q, X, Q, TAN, { soffFran: vaggV - 0.14 })
  gavel(fall.huvudBak, -W - Q, X, Q, TAN, { soffFran: vaggV - 0.14 })
  gavel(fall.huvudFram, -QS, NX, QS, TAN, { start: QS > 0.7 ? 0 : 0.17, soffFran: vaggV - 0.14 })
  gavel(fall.huvudBak, QS, NX, QS, TAN, { start: bak ? (QS > 0.7 ? 0 : 0.17) : -0.035, soffFran: vaggV - 0.14 })
  gavel(fall.frontV, FZ, Z, FZ - gz, TAN)
  gavel(fall.frontH, -FZ, Z, FZ - gz, TAN)
  if (harGarage) {
    gavel(fall.garageFram, -G.bredd - GSIDA, NX, GSIDA, GTAN)
    gavel(fall.garageBak, G.bredd + GSIDA, NX, GSIDA, GTAN)
    if (GIN) vindskiva(tra, plat, paTak(fall.garageBak)(-GIN, 0, 0), fall.garageBak.v, fall.garageBak.n, X, (GINZ - GBAK) / GCOS, c.vind, { rnd })
  }
  if (bak) {
    gavel(fall.bakV, BAK.kant, NZ, BAK.vagg - BAK.kant, eTAN)
    gavel(fall.bakH, -BAK.kant, NZ, BAK.vagg - BAK.kant, eTAN)
    gavel(fall.kupaV, K.kant, NZ, K.vagg - K.kant, KTAN)
    gavel(fall.kupaH, -K.kant, NZ, K.vagg - K.kant, KTAN)
  }

  // --- Takfot: innertak, fotbräda, ränna ---------------------------------------------------------
  const innertak = (x0: number, x1: number, z0: number, z1: number, y: number, langsX: boolean, ao: number) => langsX
    ? parlspont(tra, [0, y, 0], Z, X, NY, [[z0, x0], [z1, x0], [z1, x1], [z0, x1]], c.vit, ao, rnd, !hog)
    : parlspont(tra, [0, y, 0], X, Z, NY, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], c.vit, ao, rnd, !hog)
  const fot = 0.09, fotbrada = (o: V3, ex: V3, ez: V3, a: number, b: number, y: number, topp: number) => tra.lada(o, Y, ex, ez, [y - 0.018, topp, a, b, -0.024, 0], c.vit, [0.3, 0.3, 0.8, 0.5], { uv0: [rnd() * 3, 0] })
  innertak(UB.bredd, F.bredd + U - fot + 0.01, 0, UB.djup, S, false, 0.62)
  innertak(-U + fot, 0, 0, UB.djup, S, false, 0.62)
  innertak(F.bredd + U - fot + 0.01, W + Q - 0.01, 0, U - fot, S, true, 0.65)
  fotbrada([0, 0, U - fot], X, Z, F.bredd + U - fot, W + Q - 0.005, S, H + 0.02)
  fotbrada([-U + fot, 0, 0], Z, NX, 0.4, UB.djup, S, H + 0.02)
  fotbrada([F.bredd + U - fot, 0, 0], Z, X, U - fot, UB.djup, S, H + 0.02)
  for (const [x0, x1, x, n] of [[F.bredd + U - fot - 0.12, F.bredd + U - fot + 0.01, F.bredd + U - fot, X], [-U + fot - 0.01, -U + fot + 0.12, -U + fot, NX]] as [number, number, number, V3][]) {
    innertak(x0, x1, UB.djup + 0.014, FZ - 0.004, S, false, 0.75)
    fotbrada([x, 0, 0], Z, n, UB.djup, FZ - 0.004, S, H + 0.02)
  }
  // Lodräta gavelstycken där takfotslådan slutar
  const stycke = (x0: number, z: number, n: V3, q: number = Q) => { tra.yta([[x0, S - 0.018, z], [x0 + q, S - 0.018, z], [x0 + q, huvudtopp(0), z], [x0, huvudtopp(0), z]], n, X, Y, c.vit, [0.3, 0.1, 0.7, 0.4]) }
  stycke(W, 0.001, NZ)
  stycke(W, -D - 0.001, Z)
  stycke(-QS, -D - 0.001, Z, QS)
  // Trekanten under vindskivan där takfoten bak möter södra gaveln
  for (const s of [NX, X]) tra.yta([[-QS, S - 0.018, -D], [-QS, S - 0.018, -D - U + fot], [-QS, H - 0.05, -D - U + fot], [-QS, huvudtopp(0) + 0.02, -D]], s, Z, Y, c.vit, [0.3, 0.1, 0.8, 0.4])
  const bx = bak ? F.bredd + U - fot : -QS + 0.01
  innertak(bx, W + Q - 0.01, -D - U + fot, -D, S, true, 0.65)
  fotbrada([0, 0, -D - U + fot], X, NZ, bx, W + Q - 0.005, S, H + 0.02)
  const rv = { seg: lag ? 5 : 8, krok: !lag }, ry = H - 0.04, ru = U + 0.016
  ranna(plat, [F.bredd + U + 0.02, ry, ru], [W + Q - 0.05, ry, ru], Z, c.ranna, rv)
  ranna(plat, [-ru, ry, 0.7], [-ru, ry, FZ - 0.05], NX, c.ranna, { ...rv, skrap: 1 })
  ranna(plat, [F.bredd + ru, ry, U + 0.1], [F.bredd + ru, ry, FZ - 0.05], X, c.ranna, rv)
  ranna(plat, [bak ? F.bredd + U + 0.02 : -QS + 0.05, ry, -D - ru], [W + Q - 0.05, ry, -D - ru], NZ, c.ranna, { ...rv, krok: false })
  const st = (topp: V3, v: V3, kna: [number, number], fram: V3) => stupror(plat, topp, v, kna, fram, c.ranna, lag ? 6 : hog ? 12 : 8)
  st([9.93, ry - 0.05, ru], [9.9, 0, 0.082], [2.3, 2.12], [0.25, 0, 0.97])
  st([-ru, ry - 0.05, 2.48], [-0.08, 0, 2.58], [2.3, 2.03], NX)
  st([9.93, ry - 0.05, -D - ru], [9.9, 0, -D - 0.082], [2.3, 2.12], NZ)
  if (harGarage) {
    const gr = G.takfot - 0.035
    innertak(-G.bredd - GSIDA + 0.01, -U + fot, stangt ? 0 : GBAK + 0.07, GU - 0.07, GS, true, 0.7)
    fotbrada([0, 0, GU - 0.07], X, Z, -G.bredd - GSIDA + 0.005, -U + fot, GS, G.takfot + 0.01)
    if (stangt) innertak(-G.bredd - GSIDA + 0.01, 0, GBAK + 0.07, GVAGG, GS, true, 0.7)
    fotbrada([0, 0, GBAK + 0.07], X, NZ, -G.bredd - GSIDA + 0.005, GIN, GS, G.takfot + 0.01)
    ranna(plat, [-G.bredd - GSIDA + 0.05, gr, GU + 0.03], [-QS - 0.09, gr, GU + 0.03], Z, c.ranna, { ...rv, skrap: 1 })
    ranna(plat, [-G.bredd - GSIDA + 0.05, gr, GBAK - 0.03], [GIN - 0.02, gr, GBAK - 0.03], NZ, c.ranna, { ...rv, krok: false })
    st([-3.68, gr - 0.05, GU + 0.03], [-3.67, 0, 0.078], [2.32, 2.16], [-0.3, 0, 0.95])
    // Röd plåt mot gaveln ovanför
    for (const t of [fall.garageFram, fall.garageBak]) {
      const v0 = GIN && t === fall.garageBak ? (GINZ - GBAK) / GCOS : 0, Pt = paTak(t), P = (u: number, v: number, w: number) => Pt(u, Math.max(v0, v), w), v1 = t.L + 0.04 * GTAN, s = t === fall.garageFram ? 1 : -1, m = farg(spec.farger.plat ?? FARGER_66.plat!, 0.7), d: V4 = [0.45, 0, 0.9, 1]
      plat.yta([P(-0.17 * s, 0, 0.042), P(0, 0, 0.042), P(0, v1, 0.042), P(-0.17 * s, v1, 0.042)], t.n, t.u, t.v, m, d)
      plat.yta([P(-0.17 * s, 0, 0.042), P(-0.17 * s, v1, 0.042), P(-0.175 * s, v1, 0.0), P(-0.175 * s, 0, 0.0)], NX, t.v, t.n, m, d)
      plat.yta([P(-0.028 * s, 0, 0.04), P(-0.028 * s, v1, 0.04), P(-0.028 * s, v1 + 0.02, 0.19), P(-0.028 * s, 0, 0.19)], NX, t.v, t.n, m, d)
      plat.yta([P(-0.028 * s, 0, 0.19), P(-0.028 * s, v1 + 0.02, 0.19), P(0, v1 + 0.02, 0.196), P(0, 0, 0.196)], t.n, t.v, t.u, m, d)
    }
  }
  if (bak) {
    const spm = (p: [number, number][]) => parlspont(tra, [0, S, 0], X, Z, NY, p, c.vit, 0.6, rnd, !hog)
    innertak(-U + fot, 0, BAK.vagg, -D, S, false, 0.62)
    innertak(F.bredd, F.bredd + U - fot, BAK.vagg, -D, S, false, 0.62)
    spm([[0, BAK.horn[0][1]], [0, BAK.vagg], [BAK.horn[0][0], BAK.vagg]])
    spm([[F.bredd, BAK.horn[1][1]], [BAK.horn[1][0], BAK.vagg], [F.bredd, BAK.vagg]])
    tra.lada([0, S, BAK.vagg], NX, Y, NZ, [-F.bredd + EL, -EL, -0.012, 0.004, -0.05, 0.03], c.fasad, [0.3, 0.1, 0.7, 0.5])
    for (const [x0, x1, x, n, z] of [[F.bredd + U - fot - 0.12, F.bredd + U - fot + 0.01, F.bredd + U - fot, X, -D - 0.3], [-U + fot - 0.01, -U + fot + 0.12, -U + fot, NX, -D]] as [number, number, number, V3, number][]) {
      innertak(x0, x1, BAK.kant + 0.004, BAK.vagg - 0.014, S, false, 0.75)
      fotbrada([x, 0, 0], Z, n, BAK.kant + 0.004, z, S, H + 0.02)
    }
    ranna(plat, [-ru, ry, BAK.kant + 0.05], [-ru, ry, -D - U - 0.05], NX, c.ranna, rv)
    ranna(plat, [F.bredd + ru, ry, BAK.kant + 0.05], [F.bredd + ru, ry, -D - U - 0.05], X, c.ranna, { ...rv, krok: false })
    st([-ru, ry - 0.05, BAK.horn[0][1] + 0.35], [-0.08, 0, BAK.horn[0][1] + 0.2], [2.3, 2.03], NX)
    if (bv.insynsskydd) plat.svarv([-1.86, 1.86, GVAGG - 0.1], [[0, 0.2], [0.05, 0.19], [0.05, 0.02], [0.043, 0]].reverse() as [number, number][], 10, farg('#3a3c3e'), [0.45, 0.3, 0.9, 0.6])
    if (bv.insynsskydd) T.insynsskydd(tra, W + 0.03, -D - 0.03, -12.3, -13.9, [1.45, 1.13], c.vit, rnd)
    if (bv.markiser) {
      // Uterummets markis är nästan inrullad: en kort bit duk, vit bom och blå kappa. Kupans är nerfälld framför fönstret.
      markis([5.9, 2.3, BAK.vagg - 0.03], [5.9, 2.12, BAK.vagg - 0.34], 5.8, 0.19)
      markis([4.8, 4.82, K.vagg - 0.05], [4.8, 4.0, K.vagg - 0.44], 3.56, 0.1)
    }
    for (const s of [0, 1]) {
      const x = s ? K.x1 : K.x0, n: V3 = s ? X : NX
      innertak(s ? K.x1 - K.sida : K.x0 + 0.06, s ? K.x1 - 0.06 : K.x0 + K.sida, K.vagg, -7.6, K.takfot - 0.07, false, 0.6)
      fotbrada([x - n[0] * 0.06, 0, 0], Z, n, K.vagg, -7.75, K.takfot - 0.07, K.takfot + 0.01)
      ranna(plat, [x + n[0] * 0.03, K.takfot - 0.04, K.kant + 0.05], [x + n[0] * 0.03, K.takfot - 0.04, -7.78], n, c.ranna, { ...rv, krok: false })
    }
    if (bv.rokror ?? true) T.rokror(plat, [SKORSTEN[0], H + eTAN * (SKORSTEN[0] + U), SKORSTEN[2]], SKORSTEN[1], fall.bakV.n, fall.bakV.u, fall.bakV.v)
  }

  /** Markis av randig väv från väggen (a) ner till bommen (b), `lang` meter åt vänster sett utifrån (mot -X), med kappa under bommen. */
  function markis(a: V3, b: V3, lang: number, kappa: number) {
    const blatt = farg('#4c6cad'), vitt = farg('#e6eaf0'), n = Math.round(lang / 0.125), d = lang / n, dv = enhet(minus(b, a)), nv = enhet(kryss(dv, X)), duk: V4 = [0.9, 0, 1, 0.7], i = (p: V3, x: number, dy = 0): V3 => [p[0] - x, p[1] - dy, p[2]]
    const rand = (x0: number, x1: number, f: V3) => {
      for (const s of [1, -1]) plat.yta([i(a, x0), i(a, x1), i(b, x1), i(b, x0)], [nv[0] * s, nv[1] * s, nv[2] * s], X, dv, s > 0 ? f : ton(f, 0.7), duk)
      plat.yta([i(b, x0), i(b, x1), i(b, x1, kappa), i(b, x0, kappa)], NZ, X, Y, f, [0.9, 0, 1, 0])
    }
    for (let k = 0; k < n; k++) { rand(k * d, (k + 0.82) * d, blatt); rand((k + 0.82) * d, (k + 1) * d, vitt) }
    plat.lada(b, NX, Y, NZ, [-0.02, lang + 0.02, -0.03, 0.022, -0.01, 0.03], c.vit, [0.5, 0, 1, 1])
    plat.lada(a, NX, Y, NZ, [-0.04, lang + 0.04, -0.02, 0.07, -0.05, 0.05], c.vit, [0.5, 0, 1, 1])
    for (const x of [0.12, lang - 0.12]) plat.ror([i(a, x, 0.1), i(b, x, 0.01)], 0.012, 6, c.vit, [0.5, 0, 1, 0])
  }

  // --- Ränndalar -----------------------------------------------------------------------------------
  const rannaDal = (A: V3, B: V3, n1: V3, n2: V3, sida: V3, s0 = 0) => {
    const d = minus(B, A), l = Math.hypot(...d), e: V3 = [d[0] / l, d[1] / l, d[2] / l], a = plus(A, e, s0)
    for (const n of [n1, n2]) {
      let w = kryss(n, e)
      if (prick(w, sida) * (n === n1 ? 1 : -1) < 0) w = [-w[0], -w[1], -w[2]]
      const lyft = 0.02, b = 0.125, m: V3 = [(n1[0] + n2[0]) / 2, (n1[1] + n2[1]) / 2, (n1[2] + n2[2]) / 2]
      const q = [plus(a, m, lyft - 0.012), plus(B, m, lyft - 0.012), plus(plus(B, w, b), n, lyft), plus(plus(a, w, b), n, lyft)]
      // Tvåmetersplåtar med överlapp, var och en med sin egen nyans
      const m2 = Math.max(1, Math.round((l - s0) / 1.9))
      for (let k = 0; k < m2; k++) {
        const t0 = k / m2, t1 = Math.min(1, (k + 1) / m2 + 0.02), pk = (i: number, j: number, t: number, o: number) => plus(plus(q[i], minus(q[j], q[i]), t), n, o)
        plat.yta([pk(0, 1, t0, 0.004), pk(0, 1, t1, 0), pk(3, 2, t1, 0), pk(3, 2, t0, 0.004)], n, e, w, ton(c.plat, 0.92 + rnd() * 0.2), [0.5, 0, 0.9, 1])
      }
      plat.yta([q[3], q[2], plus(q[2], n, -0.03), plus(q[3], n, -0.03)], w, e, n, c.plat, [0.42, 0, 0.6, 0])
    }
  }
  const apex: V3 = [F.bredd / 2, fy, zApex]
  rannaDal([-U, H, U], apex, fall.huvudFram.n, fall.frontV.n, NX, 0.16)
  rannaDal([F.bredd + U, H, U], apex, fall.huvudFram.n, fall.frontH.n, X, -0.05)
  if (bak) {
    const zv = -D - U + (F.bredd / 2 + U) * eTAN / TAN, yv = H + eTAN * (F.bredd / 2 + U), k = KTAN, z0 = -D - U + (K.takfot - H) / TAN, km = (K.x0 + K.x1) / 2, z1 = z0 + ((km - K.x0) * k) / TAN
    rannaDal([-U, H, -D - U], [F.bredd / 2, yv, zv], fall.huvudBak.n, fall.bakV.n, NX, 0.2)
    rannaDal([F.bredd + U, H, -D - U], [F.bredd / 2, yv, zv], fall.huvudBak.n, fall.bakH.n, X)
    rannaDal([K.x0, K.takfot, z0], [km, K.takfot + k * (km - K.x0), z1], fall.huvudBak.n, fall.kupaV.n, NX)
    rannaDal([K.x1, K.takfot, z0], [km, K.takfot + k * (km - K.x0), z1], fall.huvudBak.n, fall.kupaH.n, X)
  }

  // --- Huvar ----------------------------------------------------------------------------------------
  const PF = paTak(fall.huvudFram)
  for (const h of spec.huvar ?? []) {
    const m = PF(h.x, (U - (h.z - 0.12)) / COS, 0), t = T.ventilhuv(plat, m, NZ, X, TAN, farg(spec.farger.plat ?? FARGER_66.plat!, 0.95))
    snokudde(sno, t, X, Z, 0.165, 0.165, 0.1)
  }
  // Avluftningen sitter på södra sidan av frontespisen, också på det speglade nr 64
  if (fonster.length) { const [t, u, v] = spec.spegel ? ([fall.frontH, 0.2, 4.25] as const) : ([fall.frontV, -0.35, 4.33] as const); T.avluftning(plat, paTak(t)(u, v, 0.01), t.n, farg('#8e3a34')) }

  // --- Entré, garage och småsaker -----------------------------------------------------------------------
  T.stolpe(tra, betong, M.stolpe.x, M.stolpe.z, M.stolpe.sida, S - 0.002, c.stolpe, farg('#8f8e88'), 0.5)
  // Bärlina från väggen till stolpen
  tra.lada([M.stolpe.x, S, 0], X, Z, Y, [-0.05, 0.05, 0, M.stolpe.z - M.stolpe.sida / 2, -0.17, 0], c.vit, [0.3, 0.1, 0.75, 0.4], { utan: 'Z' })
  if (spec.nummer) T.husnummer(plat, spec.nummer.text, spec.nummer.x, spec.nummer.y, 0.032, 0.125, spec.spegel ? 0 : null)
  const ljuspkt: V3[] = []
  if (spec.entrelampa) ljuspkt.push(T.entrelampa(plat, glas, spec.entrelampa.x, spec.entrelampa.y, 0.022))
  if (spec.garagelampa && stangt) ljuspkt.push(T.garagelampa(plat, glas, spec.garagelampa.x, spec.garagelampa.y, 0.022))
  if (spec.slangvinda && stangt) T.slangvinda(plat, spec.slangvinda.x, spec.slangvinda.y)
  if (spec.blomkruka && !lag) T.blomkruka(plat, [spec.blomkruka.x, spec.blomkruka.y, spec.blomkruka.z], slump(17))
  if (spec.parabol) T.parabol(plat, spec.parabol === true ? [-0.01, 5.5, -5.1] : spec.parabol, NX, farg('#7f868a'))
  if (spec.garage === 'carport') {
    // Öppen carport: stolpar, bärlina och panel i gavlarna
    for (const z of [0.12, -4.8, GVAGG + 0.1]) tra.lada([-G.bredd + 0.07, 0, z], X, Y, Z, [-0.07, 0.07, 0.06, 2.3, -0.07, 0.07], c.vit, [0.3, 0.2, 1, 0.5], { fas: 0.005 })
    tra.lada([-G.bredd + 0.07, 2.22, 0], X, Z, Y, [-0.05, 0.05, GVAGG, 0.2, 0, 0.18], c.vit, [0.3, 0.2, 0.9, 0.5])
    vagg(NX, -G.bredd, GVAGG, 0.2, garagetopp, { bryt: GN, ner: 2.36, sockel: false })
    vagg(NZ, GVAGG, 0, -G.bredd, GS, { knut: [false, false] })
    vagg(Z, GVAGG + 0.1, -G.bredd, 0, GS, { ljus: 0.6 })
  }

  // --- Snö --------------------------------------------------------------------------------------------
  const tat = hog ? 0.15 : lag ? 0.46 : 0.34, r2 = Math.SQRT1_2
  const dv = (p: V3) => (p[2] - U + p[0] + U) * r2, dh = (p: V3) => (p[2] - U + F.bredd + U - p[0]) * r2
  /** Avstånd i plan till närmaste ränndal, som slutar där frontespisens nock möter taket. */
  const tillDal = (p: V3) => Math.min(...[-U, F.bredd + U].map((x0) => { const ex = F.bredd / 2 - x0, ez = zApex - U, t = Math.min(1, Math.max(0, ((p[0] - x0) * ex + (p[2] - U) * ez) / (ex * ex + ez * ez))); return Math.hypot(p[0] - x0 - ex * t, p[2] - U - ez * t) }))
  const kant = 0.066, S0 = (t: Takfall, o: Omit<SnoVal, 'tat'>) => laggSno(sno, t, { tat, ...o })
  const huvhal = (spec.huvar ?? []).map((h) => { const v = (U - h.z + 0.12) / COS; return [h.x - 0.13, h.x + 0.13, v - 0.16, v + 0.16, 0] as [number, number, number, number, 0] })
  S0(fall.huvudFram, { u0: -QS - kant, u1: W + Q + kant, fri: [true, true], tan: TAN, bort: [[dv, dh]], dal: tillDal, hal: [...fonster.map((f) => [f.u - f.b / 2 - 0.07, f.u + f.b / 2 + 0.07, f.v - f.l / 2 - 0.16, f.v + f.l / 2 + 0.06, 1] as [number, number, number, number, 1]), ...huvhal] })
  S0(fall.frontV, { u0: zApex - 0.1, u1: FZ + kant, fri: [false, true], tan: TAN, inom: [dv], dal: tillDal, ras: 0.6 })
  S0(fall.frontH, { u0: -FZ - kant, u1: -zApex + 0.1, fri: [true, false], tan: TAN, inom: [dh], dal: tillDal, ras: 0.5 })
  const grov = { tat: Math.max(tat, 0.23) }
  laggSno(sno, fall.huvudBak, { ...grov, u0: -W - Q - kant, u1: QS + kant, fri: [true, true], tan: TAN, bort: bak ? fallBort() : [] })
  if (harGarage) {
    S0(fall.garageFram, { u0: -G.bredd - GSIDA - kant, u1: -0.15, fri: [true, true], tan: GTAN, djup: 0.12, ras: 0.7 })
    laggSno(sno, fall.garageBak, { ...grov, bort: GIN ? [[(p: V3) => p[0] + 0.02, (p: V3) => p[2] - GINZ]] : [], u0: GIN ? -GIN - kant : 0.02, u1: G.bredd + GSIDA + kant, fri: [false, true], tan: GTAN, djup: 0.12 })
  }
  if (bak) {
    const et = eTAN, kt = KTAN, z0 = -D - U + (K.takfot - H) / TAN
    const e1 = (p: V3) => (p[0] + U) * et - (p[2] + D + U) * TAN, e2 = (p: V3) => (F.bredd + U - p[0]) * et - (p[2] + D + U) * TAN, vg = (p: V3) => K.vagg - p[2], k1 = (p: V3) => (p[0] - K.x0) * kt - (p[2] - z0) * TAN, k2 = (p: V3) => (K.x1 - p[0]) * kt - (p[2] - z0) * TAN
    laggSno(sno, fall.bakV, { ...grov, u0: BAK.kant - kant, u1: K.vagg + 1, fri: [true, false], tan: et, inom: [e1, vg], djup: 0.13 })
    laggSno(sno, fall.bakH, { ...grov, u0: -K.vagg - 1, u1: -BAK.kant + kant, fri: [false, true], tan: et, inom: [e2, vg], djup: 0.13 })
    laggSno(sno, fall.kupaV, { ...grov, u0: K.kant - kant, u1: -5.7, fri: [true, false], tan: kt, inom: [k1] })
    laggSno(sno, fall.kupaH, { ...grov, u0: 5.7, u1: -K.kant + kant, fri: [false, true], tan: kt, inom: [k2] })
  }
  const ns = lag ? 6 : 8, nt = Math.max(tat, 0.16)
  nocksno(sno, [-QS, ny, -D / 2], [W + Q, ny, -D / 2], Z, 0.06, nt, ns)
  nocksno(sno, [F.bredd / 2, fy, FZ], [F.bredd / 2, fy, zApex], X, 0.055, nt, ns)
  if (harGarage) nocksno(sno, [-G.bredd - GSIDA, gy, GN], [-0.05, gy, GN], Z, 0.075, nt, ns)
  if (bak && !lag) {
    const km = (K.x0 + K.x1) / 2, yb = H + eTAN * (F.bredd / 2 + U), yk = K.takfot + KTAN * (km - K.x0)
    nocksno(sno, [F.bredd / 2, yb, BAK.kant], [F.bredd / 2, yb, K.vagg - 0.02], X, 0.075, 0.2, 6)
    nocksno(sno, [km, yk, K.kant], [km, yk, -6.2], X, 0.065, 0.2, 6)
  }
  function fallBort() {
    const et = eTAN, kt = KTAN, z0 = -D - U + (K.takfot - H) / TAN
    return [
      [(p: V3) => (p[0] + U) * et - (p[2] + D + U) * TAN, (p: V3) => (F.bredd + U - p[0]) * et - (p[2] + D + U) * TAN],
      [(p: V3) => (p[0] - K.x0) * kt - (p[2] - z0) * TAN, (p: V3) => (K.x1 - p[0]) * kt - (p[2] - z0) * TAN, (p: V3) => p[2] - K.vagg, (p: V3) => p[0] - K.x0 - K.sida, (p: V3) => K.x1 - K.sida - p[0]]
    ]
  }
  if (!lag) {
    const y = ry - 0.02, t = hog ? 1 : 0.5, kf = 0.062
    laggIstappar(is, [F.bredd + U + 0.1, y, ru + kf], [W + Q - 0.1, y, ru + kf], t, rnd)
    laggIstappar(is, [-ru - kf, y, 0.8], [-ru - kf, y, FZ - 0.1], t, rnd)
    laggIstappar(is, [F.bredd + ru + kf, y, U + 0.2], [F.bredd + ru + kf, y, FZ - 0.1], t, rnd)
    if (harGarage) laggIstappar(is, [-G.bredd - GSIDA + 0.1, y + 0.02, GU + 0.03 + kf], [-Q - 0.15, y + 0.02, GU + 0.03 + kf], t, rnd)
  }

  // --- Nät ------------------------------------------------------------------------------------------------
  const mat = lanaMaterial(), grupp = new Group(), geo: BufferGeometry[] = [], sp = spec.spegel ? 0 : null
  const nat = (n: Nat, m: Material, kastar: boolean, flyttal = false) => {
    const g = n.geometri(sp, flyttal), o = new Mesh(g, m)
    o.castShadow = kastar
    o.receiveShadow = true
    geo.push(g)
    grupp.add(o)
    return o
  }
  nat(tra, mat.tra, true).name = 'tra'
  const bara = tak.i.length
  tak.fogaTill(snotak)
  const pannor = nat(tak, mat.tak, false)
  pannor.name = 'tak'
  // På håll räcker plåtens material åt sockeln, och ett ritanrop sparas
  if (fjarr) { for (let k = 0; k < betong.d.length; k += 4) betong.d[k] = 0.92; plat.fogaTill(betong) }
  else nat(betong, mat.betong, false).name = 'betong'
  nat(plat, mat.plat, true).name = 'plat'
  if (glas.p.length) nat(glas, mat.glas, false).name = 'glas'
  const vinter = [nat(sno, mat.sno, false, true)]
  if (is.p.length) vinter.push(nat(is, mat.is, false, true))
  // Snön växer i vertexsteget, så den vilande geometrins gränser behöver marginal
  vinter.forEach((o) => { o.geometry.computeBoundingSphere(); o.geometry.boundingSphere!.radius += 0.6; o.visible = uSno.value > 0.001 })
  // Flackare avtagande än i verkligheten: innertaket och plattorna kastar tillbaka mycket av ljuset
  const styrka = [8, 4]
  const lampor = ljuspkt.slice(0, spec.ljus ?? 0).map((p) => {
    const l = new PointLight(0xffd2a0, 0, 9, 1.4)
    l.position.set(sp === null ? p[0] : -p[0], p[1], p[2])
    grupp.add(l)
    return l
  })
  const stall = () => { pannor.geometry.setDrawRange(0, uSno.value > 0.95 ? bara : Infinity); lampor.forEach((l, i) => { l.intensity = styrka[i] * uNatt.value }); vinter.forEach((o) => { o.visible = uSno.value > 0.001 }) }
  stall()
  grupp.userData.trianglar = Object.fromEntries(Object.entries({ tra, tak, plat, betong, glas, sno, is }).map(([k, n]) => [k, n.trianglar]))
  return {
    grupp, sattLage: stall, uppdatera: stall,
    kasta() { geo.forEach((g) => g.dispose()); lampor.forEach((l) => l.dispose()); lamnaMaterial() }
  }
}

/** Delar en konvex polygon i delen innanför och utanför ett halvplan. */
function kapa(q: number[][], h: Halvplan): [number[][], number[][]] {
  const i: number[][] = [], u: number[][] = []
  for (let k = 0; k < q.length; k++) {
    const a = q[k], b = q[(k + 1) % q.length], da = avst(h, a[0], a[1]), db = avst(h, b[0], b[1])
    if (da >= 0) i.push(a)
    if (da <= 0) u.push(a)
    if (da * db < 0) { const t = da / (da - db), m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; i.push(m); u.push(m) }
  }
  return [i, u]
}

/** Tar bort en ruta ur en konvex polygon. */
function rutaBort(q: number[][], x0: number, x1: number, y0: number, y1: number): number[][][] {
  const ut: number[][][] = []
  let rest = q
  for (const h of rektangel(x0, x1, y0, y1)) {
    const [i, u] = kapa(rest, h)
    if (u.length > 2) ut.push(u)
    rest = i
    if (rest.length < 3) break
  }
  return ut
}
