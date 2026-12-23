// Allt på husen som pyntet hängs på, i samma form för alla hustyper: rutor, dörrar, gavlar, takfötter och stolpar i världens koordinater.
import { Vector3 } from 'three/webgpu'
import { HUSA, type HusA, type P2 } from '../data'
import { v3 } from '../../jul/bygge'
import { MATT } from '../../hus/matt'
import { husplan } from '../../grannar/plan'
import { husfasten, punkt, riktning } from '../husA/fasten'
import { formerna } from '../husA/form'
import { oppningsfasten, stolpfasten, takkanter } from '../husB/fasten'
import { former, iVarldenB, riktningB } from '../husB/form'
import type { Ruta } from './fonster'

export interface Fonster extends Ruta { nr: number; vagg: 'fram' | 'gavel' | 'bak'; slag: 'fonster' | 'dorr'; form?: 'rund' | 'halv' | 'sol'; /** Antal lufter bredvid varandra. */ luft: number; /** Höjd från marken till rutans underkant. */ over: number }
/** Dörren: tröskelns mitt på väggens utsida. hoger = längs fasaden åt den sida där det finns plats på trappan. */
export interface Dorr { p: Vector3; n: Vector3; hoger: Vector3; b: number; h: number; blad: number }
/** Gaveln sedd utifrån: fot, nock, fot i takets ytterkant. inat = meter från takets kant in till väggen, botten = så långt ner väggen är fri. slat = väggen fortsätter i samma liv nedanför, så ljuset måste tona ut dit. */
export interface Gavel { a: Vector3; t: Vector3; b: Vector3; ut: Vector3; inat: number; botten: number; fram: boolean; slat?: true }
export interface Takfot { a: Vector3; b: Vector3; ut: Vector3; fram: boolean; garage: boolean }
export interface Stolpe { fot: Vector3; topp: Vector3; halv: number }
export interface Hus { nr: number; niva: number; rutor: Fonster[]; dorr?: Dorr; gavlar: Gavel[]; takfot: Takfot[]; stolpar: Stolpe[] }

const V = (p: readonly number[]) => v3(p[0], p[1], p[2])
const enhet = (a: Vector3) => a.normalize()

/** Frontespis, takfot och stolpe på ett hus av typ A i vanligt utförande: nr 64 och 68 byggs i varld/grannar och har inga egna fästen. */
function vanligt(h: HusA, niva: number): Hus {
  const q = { ...h, niva }, M = MATT, zf = M.utbygg.djup + M.frontespis.utsprang, W = (x: number, y: number, z: number) => V(punkt(q, [x, y, z])), ut = V(riktning(q, [0, 0, 1])), u = M.takfotUtsprang, a = W(-u, M.takfot, zf), t = W(M.frontespis.bredd / 2, M.frontespis.nock, zf), b = W(M.frontespis.bredd + u, M.takfot, zf)
  return { nr: h.nr, niva, rutor: [], gavlar: [{ ...(h.plats.s > 0 ? { a, b } : { a: b, b: a }), t, ut, inat: M.frontespis.utsprang, botten: niva + M.skarmtakHojd, fram: true }], takfot: [{ a: W(M.frontespis.bredd + u, M.takfot, u), b: W(M.bredd + M.gavelUtsprang, M.takfot, u), ut, fram: true, garage: false }], stolpar: [] }
}

/** egna = golvnivån på de grannhus som byggs i varld/grannar. */
export function allaHus(egna: Record<number, number>): Map<number, Hus> {
  const ut = new Map<number, Hus>(), formA = new Map(formerna().map((f) => [f.nr, f]))
  for (const h of husfasten()) {
    const f = formA.get(h.nr)!, d = h.oppningar.find((o) => o.slag === 'dorr' && o.vagg === 'fram') ?? h.oppningar.find((o) => o.slag === 'dorr'), n0 = V(riktning(f.h, [0, 0, 1])), hor = V(riktning(f.h, [1, 0, 0]))
    ut.set(h.nr, {
      nr: h.nr, niva: h.niva,
      rutor: h.oppningar.filter((o) => o.slag !== 'port' && o.slag !== 'dorr').map((o) => ({ nr: h.nr, vagg: /bak|kupa/.test(o.vagg) ? 'bak' : /fram/.test(o.vagg) ? 'fram' : 'gavel', slag: o.slag === 'fonster' ? 'fonster' : 'dorr', form: o.form as Fonster['form'], luft: o.luft, over: o.underkant - h.niva, p: v3(o.mitt[0] - o.normal[0] * 0.054, o.underkant + 0.06, o.mitt[2] - o.normal[2] * 0.054), n: [o.normal[0], o.normal[2]], b: o.bredd, h: o.hojd - 0.06 })),
      dorr: d && { p: v3(d.mitt[0], d.underkant, d.mitt[2]), n: V(d.normal), hoger: hor.clone(), b: d.bredd, h: d.hojd, blad: -0.05 },
      gavlar: [{ a: V(h.frontespis[0]), t: V(h.frontespis[1]), b: V(h.frontespis[2]), ut: n0, inat: f.F.z1 - f.F.zv, botten: h.niva + MATT.skarmtakHojd, fram: true }, ...h.gavlar.map((g) => ({ a: V(g.linje[0]), t: V(g.linje[1]), b: V(g.linje[2]), ut: V(g.normal), inat: MATT.gavelUtsprang, botten: h.niva + 3, fram: false }))],
      takfot: h.takfot.map((t) => ({ a: V(t.linje[0]), b: V(t.linje[1]), ut: V(t.normal), fram: t.var === 'fram' || t.var === 'garage', garage: t.var === 'garage' })),
      stolpar: h.stolpar.map(([a, b]) => ({ fot: V(a), topp: V(b), halv: 0.065 }))
    })
  }
  const opB = oppningsfasten(), stB = stolpfasten()
  for (const f of former()) {
    const nr = f.hus.nr, W2 = (p: P2, y: number) => V(iVarldenB(f, p, y)), R = (p: P2) => { const q = riktningB(f, p); return v3(q[0], 0, q[1]) }, op = opB.filter((o) => o.nr === nr), kanter = takkanter(f), gavlar: Gavel[] = []
    const e = f.entre && op.find((o) => o.slag === 'dorr' && Math.hypot(o.underkant[0] - W2(f.entre!.p, 0).x, o.underkant[2] - W2(f.entre!.p, 0).z) < 0.2), d = e ?? op.find((o) => o.slag === 'dorr')
    const fr = d ? v3(d.normal[0], 0, d.normal[1]) : R([0, 1])
    kanter.filter((k) => k.slag === 'gavel').forEach((k, i, alla) => {
      const l = alla.slice(i + 1).find((q) => q.del === k.del && Math.abs(q.b[0] - k.b[0]) + Math.abs(q.b[1] - k.b[1]) < 0.05)
      if (!l) return
      const dl = f.delar.find((q) => q.i === k.del)!, n = k.n, inat = n[0] ? Math.abs((n[0] > 0 ? dl.r.x1 : dl.r.x0) - (n[0] > 0 ? dl.v.x1 : dl.v.x0)) : Math.abs((n[1] > 0 ? dl.r.z1 : dl.r.z0) - (n[1] > 0 ? dl.v.z1 : dl.v.z0)), a = W2(k.a, k.ya), b = W2(l.a, l.ya), ut = R(n), hor = v3(ut.z, 0, -ut.x)
      gavlar.push({ ...(b.clone().sub(a).dot(hor) > 0 ? { a, b } : { a: b, b: a }), t: W2(k.b, k.yb), ut, inat, botten: f.hus.niva + (dl.anv === 'garage' ? 2.2 : 2.35), slat: true, fram: ut.dot(fr) > 0.5 })
    })
    ut.set(nr, {
      nr, niva: f.hus.niva,
      rutor: op.filter((o) => o.slag !== 'port' && o.slag !== 'dorr').map((o) => { const n = v3(o.normal[0], 0, o.normal[1]), c = n.dot(fr); return { nr, vagg: c > 0.7 ? 'fram' : c < -0.7 ? 'bak' : 'gavel', slag: o.slag === 'fonster' ? 'fonster' : 'dorr', form: o.form, luft: o.luft, over: o.underkant[1] - f.hus.niva, p: v3(o.underkant[0] - n.x * 0.041, o.underkant[1] + 0.07, o.underkant[2] - n.z * 0.041), n: [n.x, n.z], b: o.bredd, h: o.hojd - 0.07 } as Fonster }),
      dorr: d && { p: V(d.underkant), n: v3(d.normal[0], 0, d.normal[1]), hoger: v3(d.normal[1], 0, -d.normal[0]), b: d.bredd, h: d.hojd, blad: -0.045 },
      gavlar, takfot: kanter.filter((k) => k.slag === 'takfot').map((k) => ({ a: W2(k.a, k.ya), b: W2(k.b, k.yb), ut: enhet(R(k.n)), fram: R(k.n).dot(fr) > 0.5, garage: f.delar.find((q) => q.i === k.del)!.anv !== 'bostad' })),
      stolpar: stB.filter((s) => s.nr === nr && s.slag === 'entre').map((s) => ({ fot: V(s.fot), topp: V(s.topp), halv: 0.07 }))
    })
  }
  // Läget tas ur grannarnas egen plan, som är inpassad mot foton och skiljer upp till 0,6 m från kartdata.
  const nara = husplan(60).a
  for (const h of HUSA) if (h.nr in egna) { const p = nara.find((q) => q.nr === h.nr)?.plats; ut.set(h.nr, vanligt(p ? { ...h, plats: p } : h, egna[h.nr])) }
  return ut
}
