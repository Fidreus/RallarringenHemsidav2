/**
 * Var fåglarna kan sitta och hur högt de måste flyga: nockarna, lyktorna och planken där världen ritar dem, och en karta över hur högt allt når. Ren räkning utan three.
 * Höjderna är kontrollerade mot de färdiga näten med studio.html?modul=hus,gata/husA,gata/husB,gata/prylar,liv/vilt/faglar&prov=1.
 */
import karta from '../../../../../data/karta.json'
import { DAMM, EGNA, GEMENSAMT, HUSA, HUSB, iVarlden, TOMTER, type P2 } from '../../../gata/data'
import { B, DJ, formerna, H, Q, takhojd, UT, type Tak2 } from '../../../gata/husA/form'
import { former, fria, tillVarlden, takY } from '../../../gata/husB/form'
import { hojd } from '../../../gata/hojd'
import { LYKTOR, STAKET } from '../../../gata/prylar/lista'
import SKOGSRAND from '../../../gata/vaxter/skogsrand.json'
import { plats64, plats68, type Plats } from '../../../grannar/plan'
import { BAK, MATT } from '../../../hus/matt'
import { GATLYKTA } from '../../../tomt'
import type { Lage } from '../../../typer'
import { ur66 } from '../../vagar'

/** En rak bit att sitta på. Fötterna står på linjen från a till b. `nr` = hör ihop med grannbitarna (samma plank, samma nock). */
export interface Stang { ax: number; ay: number; az: number; bx: number; by: number; bz: number; l: number; slag: 'nock' | 'lykta' | 'plank'; nr: number }

/** Nockpannan ligger så mycket över takets teoretiska nock, sommar och vinter. */
const PANNA = { A: [0.095, 0.108], B: [0.112, 0.12], egen: [0.09, 0.185] } as const
/** Takdelar med plåt i stället för pannor (`plat` i gata/husB/hus.ts): där finns ingen nockpanna. */
const PLAT: Record<number, readonly number[]> = { 5: [4, 5], 48: [4] }
/** Lyktans överkant över stolpens höjd, och så långt ut huvudet sitter. */
const LYKTA = { gata: [0.193, 0.96], gard: [0.0, 0] } as const, SNO = { lykta: 0.055, plank: 0.035 } as const

const X0 = -140, Z0 = -150, RUTA = 0.5, NX = 522, NZ = 572
/** Inte tätt intill stolparna: då sitter fågeln halvvägs i dem. */
const kort = (q: Stang): Stang => { const k = q.l > 0.8 ? 0.15 / q.l : 0, v = (a: number, b: number, t: number) => a + (b - a) * t; return { ...q, ax: v(q.ax, q.bx, k), ay: v(q.ay, q.by, k), az: v(q.az, q.bz, k), bx: v(q.bx, q.ax, k), by: v(q.by, q.ay, k), bz: v(q.bz, q.az, k), l: q.l * (1 - 2 * k) } }

export class Platser {
  stanger: Stang[] = []
  /** Hur högt det som står på marken når, i världens höjd, i halvmetersrutor. */
  readonly #topp = new Float32Array(NX * NZ).fill(-99)
  #nr = 0

  constructor(readonly lage: Lage) {
    const s = lage === 'jul' ? 1 : 0
    this.#typA(s); this.#egna(s); this.#typB(s); this.#ovriga()
    for (const l of LYKTOR) {
      const y = hojd(l.x, l.z) + l.h, [upp, ut] = LYKTA[l.slag], x = l.x + l.n[0] * ut, z = l.z + l.n[1] * ut
      this.#stang([x, y + upp + s * SNO.lykta, z], [x, y + upp + s * SNO.lykta, z], 'lykta', this.#nr++)
      this.#rund(l.x, l.z, 0.4, y + 0.25); if (ut) this.#rund(l.x + l.n[0] * 0.5, l.z + l.n[1] * 0.5, 0.7, y + 0.3)
    }
    { const [x, z] = ur66(GATLYKTA.x, GATLYKTA.z); this.#rund(x, z, 1.1, hojd(x, z) + 6.3) }
    this.#planken(s); this.#vaxterna()
    // Planket vid slänten bakom 62 är lägre än marken säger, och under ett takutsprång eller en trädkrona går det inte att lyfta
    this.stanger = this.stanger.filter((q) => Math.hypot(q.ax + 66.2, q.az - 20.8) > 2.6 && (q.slag !== 'plank' || [0, 0.5, 1].every((t) => this.topp1(q.ax + (q.bx - q.ax) * t, q.az + (q.bz - q.az) * t) < q.ay + 0.6)))
    // En nock som går in i ett högre tak eller en gavel kortas så att den slutar en bit utanför
    this.stanger = this.stanger.flatMap((q) => (q.slag === 'nock' ? this.#fri(q) : [kort(q)]))
  }

  /** Höjden på det högsta i rutan, i världen. Fri mark ger -99. */
  topp(x: number, z: number) { const i = Math.floor((x - X0) / RUTA), j = Math.floor((z - Z0) / RUTA); return i < 0 || j < 0 || i >= NX || j >= NZ ? 12 : this.#topp[j * NX + i] }
  /** Det högsta inom en meter. */
  topp1(x: number, z: number) {
    const i = Math.floor((x - X0) / RUTA), j = Math.floor((z - Z0) / RUTA)
    if (i < 2 || j < 2 || i >= NX - 2 || j >= NZ - 2) return 12
    let m = -99
    for (let b = -2; b <= 2; b++) for (let a = -2, k = (j + b) * NX + i - 2; a <= 2; a++, k++) if (this.#topp[k] > m) m = this.#topp[k]
    return m
  }

  #fri(q: Stang): Stang[] {
    const n = Math.max(2, Math.ceil(q.l / 0.25)), P = (t: number) => [q.ax + (q.bx - q.ax) * t, q.ay + (q.by - q.ay) * t, q.az + (q.bz - q.az) * t] as const
    let bast = [0, -1], fran = -1
    for (let i = 0; i <= n + 1; i++) {
      const p = P(Math.min(1, i / n)), fri = i <= n && this.topp1(p[0], p[2]) < p[1] + 0.35
      if (fri && fran < 0) fran = i
      if (!fri && fran >= 0) { if (i - 1 - fran > bast[1] - bast[0]) bast = [fran, i - 1]; fran = -1 }
    }
    if ((bast[1] - bast[0]) * (q.l / n) < 0.5) return []
    const a = P(bast[0] / n), b = P(bast[1] / n)
    return [{ ...q, ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], l: Math.hypot(b[0] - a[0], b[2] - a[2]) }]
  }
  #stang(a: readonly number[], b: readonly number[], slag: Stang['slag'], nr: number) { this.stanger.push({ ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], l: Math.hypot(b[0] - a[0], b[2] - a[2]), slag, nr }) }
  #satt(i: number, j: number, y: number) { if (i >= 0 && j >= 0 && i < NX && j < NZ && y > this.#topp[j * NX + i]) this.#topp[j * NX + i] = y }
  #rund(x: number, z: number, r: number, y: number) {
    const q = r + RUTA * 0.5
    for (let j = Math.floor((z - q - Z0) / RUTA); j <= (z + q - Z0) / RUTA; j++) for (let i = Math.floor((x - q - X0) / RUTA); i <= (x + q - X0) / RUTA; i++) if (Math.hypot(X0 + (i + 0.5) * RUTA - x, Z0 + (j + 0.5) * RUTA - z) <= q) this.#satt(i, j, y)
  }
  #linje(a: readonly number[], b: readonly number[], r: number, y: (x: number, z: number) => number) { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4)); for (let i = 0; i <= n; i++) { const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n; this.#rund(x, z, r, y(x, z)) } }
  #yta(p: readonly (readonly number[])[], y: number) {
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1])
    for (let j = Math.floor((Math.min(...zs) - Z0) / RUTA); j <= (Math.max(...zs) - Z0) / RUTA; j++) for (let i = Math.floor((Math.min(...xs) - X0) / RUTA); i <= (Math.max(...xs) - X0) / RUTA; i++) {
      const x = X0 + (i + 0.5) * RUTA, z = Z0 + (j + 0.5) * RUTA
      let inne = false
      for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > z !== p[b][1] > z && x < ((p[b][0] - p[a][0]) * (z - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) inne = !inne
      if (inne) this.#satt(i, j, y)
    }
    p.forEach((a, i) => this.#linje(a, p[(i + 1) % p.length], 0.1, () => y))
  }
  /** Ett tak i ett hus ram, med höjden som funktion. Lite tätare än rutorna, så att ingen blir tom. */
  #tak(r: { x0: number; x1: number; z0: number; z1: number }, niva: number, W: (x: number, z: number) => readonly number[], y: (x: number, z: number) => number) {
    const n = Math.ceil((r.x1 - r.x0) / 0.3), m = Math.ceil((r.z1 - r.z0) / 0.3)
    for (let a = 0; a <= n; a++) for (let b = 0; b <= m; b++) { const x = r.x0 + ((r.x1 - r.x0) * a) / n, z = r.z0 + ((r.z1 - r.z0) * b) / m, [wx, wz] = W(x, z); this.#satt(Math.floor((wx - X0) / RUTA), Math.floor((wz - Z0) / RUTA), y(x, z) + niva + 0.1) }
  }
  /** En nock i ett hus ram, delad där något sticker upp, och indragen i ändarna. */
  #nock(a: P2, b: P2, y: number, W: (x: number, z: number) => readonly number[], hinder: readonly P2[] = [], in_: readonly [number, number] = [0.25, 0.25]) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, nr = this.#nr++
    let bit: [number, number][] = [[in_[0], l - in_[1]]]
    for (const [x, z] of hinder) { const s = (x - a[0]) * ux + (z - a[1]) * uz, t = Math.abs((x - a[0]) * uz - (z - a[1]) * ux); if (t < 0.75) bit = bit.flatMap(([p, q]) => [[p, Math.min(q, s - 0.75)], [Math.max(p, s + 0.75), q]] as [number, number][]) }
    for (const [p, q] of bit) if (q - p > 0.4) { const A = W(a[0] + ux * p, a[1] + uz * p), C = W(a[0] + ux * q, a[1] + uz * q); this.#stang([A[0], y, A[1]], [C[0], y, C[1]], 'nock', nr) }
  }

  #typA(s: number) {
    const sadel = (t: Tak2, x: boolean) => (X: number, Z: number) => t.fot + (t.nock - t.fot) * Math.max(0, 1 - Math.abs((x ? Z : X) - t.mitt) / Math.max(0.1, t.mitt - (x ? t.z0 : t.x0)))
    for (const f of formerna()) {
      const h = f.h, W = (X: number, Z: number) => iVarlden(h.plats, X, Z), n = h.niva, upp = PANNA.A[s], { F, G, K, Bu } = f, st = f.skorsten.map((q): P2 => [q.x, q.z])
      this.#tak({ x0: -Q, x1: B + Q, z0: -DJ - UT, z1: UT }, n, W, (_, Z) => takhojd(Z)); this.#tak(F, n, W, sadel(F, false))
      this.#nock([-Q, -DJ / 2], [B + Q, -DJ / 2], n + MATT.nock + upp, W, [...st, ...(F.nock > MATT.nock - 0.3 ? [[F.mitt, -DJ / 2] as P2] : [])])
      // Frontespisens nock går in i huvudtaket där det är lika högt
      this.#nock([F.mitt, F.z1], [F.mitt, UT - (F.nock - H) / ((takhojd(0) - H) / UT)], n + F.nock + upp, W, st, [0.25, 0.5])
      if (G) { this.#tak(G, n, W, sadel(G, true)); if (G.nock > G.fot + 0.5) this.#nock([G.x0, G.mitt], [G.x1, G.mitt], n + G.nock + upp, W, [...st, [0, G.mitt], [0.7, G.mitt], [1.4, G.mitt]], [0.25, 0.9]) }
      if (K) this.#tak(K, n, W, sadel(K, false))
      if (Bu) this.#tak(Bu, n, W, Bu.pulpet ? () => Bu.nock : sadel(Bu, false))
      for (const t of f.T) this.#tak(t, n, W, () => Math.max(t.yn, t.yf, t.nock))
      for (const q of f.skorsten) { const p = W(q.x, q.z); this.#rund(p[0], p[1], 0.45, n + q.topp) }
    }
  }
  /** Nr 64, 66 och 68, som byggs för sig. */
  #egna(s: number) {
    const ram = (p: Plats) => (X: number, Z: number): P2 => [p.o[0] + X * p.s * p.ex[0] + Z * p.ez[0], p.o[1] + X * p.s * p.ex[1] + Z * p.ez[1]], M = MATT, N = -M.djup / 2, g = M.garage, upp = PANNA.egen[s]
    for (const [nr, W] of [[66, ur66], [64, ram(plats64())], [68, ram(plats68())]] as [number, (X: number, Z: number) => P2][]) {
      const n = HUSA.find((h) => h.nr === nr)?.niva ?? 0, gz = nr === 64 ? -6.1 : g.nockZ, fr = M.frontespis, tak = (z: number) => M.takfot + Math.tan((M.lutning * Math.PI) / 180) * Math.min(M.takfotUtsprang - z, M.djup + M.takfotUtsprang + z)
      this.#tak({ x0: -M.gavelUtsprangSyd, x1: M.bredd + M.gavelUtsprang, z0: -M.djup - M.takfotUtsprang, z1: M.takfotUtsprang }, n, W, (_, z) => tak(z))
      this.#tak({ x0: -0.77, x1: fr.bredd + 0.77, z0: fr.nockMoterTak, z1: M.utbygg.djup + fr.utsprang }, n, W, (x) => M.takfot + (fr.nock - M.takfot) * (1 - Math.abs(x - fr.bredd / 2) / (fr.bredd / 2 + 0.77)))
      this.#tak({ x0: -g.bredd - 0.6, x1: 0, z0: nr === 64 ? -13.6 : -g.langd - 0.6, z1: 0.7 }, n, W, (_, z) => g.nock - Math.abs(z - gz) * Math.tan((g.lutning * Math.PI) / 180))
      this.#tak({ x0: -0.6, x1: 6.6, z0: BAK.kant, z1: -M.djup }, n, W, () => 3.9); this.#tak({ x0: BAK.kupa.x0, x1: BAK.kupa.x1, z0: BAK.kupa.kant, z1: -6 }, n, W, () => 6.7)
      this.#nock([-M.gavelUtsprangSyd, N], [M.bredd + M.gavelUtsprang, N], n + M.nock + upp, W); this.#nock([fr.bredd / 2, M.utbygg.djup + fr.utsprang], [fr.bredd / 2, fr.nockMoterTak], n + fr.nock + upp, W, [], [0.25, 0.5])
      this.#nock([-g.bredd - 0.5, gz], [0, gz], n + g.nock + upp, W, [], [0.25, 0.9])
    }
  }
  #typB(s: number) {
    for (const f of former()) {
      const W = (x: number, z: number) => tillVarlden(f.ram, [x, z]), n = f.hus.niva
      for (const d of f.delar) {
        this.#tak(d.r, n, W, (x, z) => (d.slag === 'platt' ? d.nock : takY(d, x, z)))
        if (d.slag !== 'sadel') continue
        const x = d.langs === 'x', m = x ? (d.r.z0 + d.r.z1) / 2 : (d.r.x0 + d.r.x1) / 2, halv = d.valmad ? (x ? d.r.z1 - d.r.z0 : d.r.x1 - d.r.x0) / 2 : 0, [a0, a1] = x ? [d.r.x0 + halv, d.r.x1 - halv] : [d.r.z0 + halv, d.r.z1 - halv], P = (a: number): P2 => (x ? [a, m] : [m, a]), A = P(a0), C = P(a1)
        for (const [p, q] of fria(f.delar, d, A, C, () => d.nock + 0.02)) if ((q - p) * (a1 - a0) > 1.2) this.#nock(P(a0 + (a1 - a0) * p), P(a0 + (a1 - a0) * q), n + d.nock + (PLAT[f.hus.nr]?.includes(d.i) ? 0.005 + 0.085 * s : PANNA.B[s]), W, [], [p > 0.01 ? 0.7 : 0.25, q < 0.99 ? 0.7 : 0.25])
      }
    }
  }
  /** Husen runt om, bodar och skjul: bara så höga att ingen flyger igenom dem. */
  #ovriga() {
    const byggda = new Set([...EGNA, ...HUSA.map((h) => h.nr), ...HUSB.map((h) => h.nr)])
    for (const b of karta.byggnader as { nr?: number; horTill?: number; kontur: number[][] }[]) if (!byggda.has(b.nr ?? b.horTill ?? 0)) { const [x, z] = b.kontur[0]; if (x > -150 && x < 135 && z > -165 && z < 150) this.#yta(b.kontur, hojd(x, z) + 8.2) }
    for (const t of TOMTER) for (const b of t.bodar) this.#yta(b.poly, hojd(b.poly[0][0], b.poly[0][1]) + Math.max(b.hojd, b.nockhojd ?? 0) + 0.3)
    this.#rund(-78.6, 132.6, 0.5, hojd(-78.6, 132.6) + 11.3)
  }
  #planken(s: number) {
    const FACK = { plank: 1.8, liggande: 1.75, ranch: 1.95, racke: 1.5, spjal: 1.72, prydnad: 1.8 } as const
    for (const q of STAKET) {
      const nr = this.#nr++, topp = q.stil === 'ranch' ? q.hojd - 0.08 : q.hojd
      for (let k = 1; k < q.linje.length; k++) {
        const a = q.linje[k - 1], b = q.linje[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / FACK[q.stil])), P = (i: number) => { const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n; return [x, hojd(x, z) + topp + s * SNO.plank, z] }
        this.#linje(a, b, 0.15, (x, z) => hojd(x, z) + q.hojd + (q.avslut ?? 0))
        // Spjälornas spetsar är för smala, och första facket kan ha ett högre avslut
        if (q.stil === 'spjal' || q.stil === 'prydnad') continue
        for (let i = q.avslut && k === 1 ? 1 : 0; i < n; i++) this.#stang(P(i), P(i + 1), 'plank', nr)
      }
    }
  }
  #vaxterna() {
    for (const t of [...TOMTER.flatMap((q) => q.trad), ...GEMENSAMT.trad]) this.#rund(t.x, t.z, t.kronradie, hojd(t.x, t.z) + t.hojd)
    for (const [, x, z, h, r] of SKOGSRAND as [string, number, number, number, number][]) if (x > X0 && x < 125 && z > Z0 && z < 140) this.#rund(x, z, r, hojd(x, z) + h)
    { const [x, z] = [-114.9, 40.4]; this.#rund(x, z, 2.5, hojd(x, z) + 6.9) }
    for (const h of [...TOMTER.flatMap((q) => q.hackar), ...GEMENSAMT.hackar]) for (let k = 1; k < h.linje.length; k++) this.#linje(h.linje[k - 1], h.linje[k], (h.bredd ?? 1.2) / 2, (x, z) => hojd(x, z) + h.hojd)
    for (const b of TOMTER.flatMap((q) => q.buskar)) this.#rund(b.x, b.z, b.radie, hojd(b.x, b.z) + b.hojd)
    this.#yta(DAMM, hojd(DAMM[0][0], DAMM[0][1]) + 0.8)
  }
}
