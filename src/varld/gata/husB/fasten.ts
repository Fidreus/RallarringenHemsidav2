/** Allt på husen av typ B och C som julen kan hänga pynt på: öppningar, takfötter, gavlar och stolpar i världens koordinater. Ren räkning utan three. */
import { fria, former, iVarldenB, riktningB, takY, type Husform } from './form'
import type { P2 } from '../data'

type V3 = [number, number, number]
export interface OppningsFaste {
  nr: number
  slag: 'fonster' | 'dorr' | 'altandorr' | 'port' | 'glasparti'
  form?: 'rund' | 'halv' | 'sol'
  /** Mitt i öppningens underkant, på väggens utsida. */
  underkant: V3
  /** Mitt i öppningen. */
  mitt: V3
  /** Väggens normal utåt [x, z]. */
  normal: P2
  bredd: number; hojd: number
  luft: number; sprojs?: P2
  /** Läget är inte avläst i något foto. */
  gissat: boolean
}
export interface Taklinje {
  nr: number
  /** takfot = vågrät kant där hängrännan sitter, gavel = från takfot till nock längs vindskivan. */
  slag: 'takfot' | 'gavel'
  fran: V3; till: V3
  /** Vågrätt utåt från huset [x, z]. */
  ut: P2
  /** Sidan mot entrén (i praktiken mot gatan). */
  fram: boolean
}
export interface Stolpfaste { nr: number; slag: 'entre' | 'carport' | 'altan'; fot: V3; topp: V3 }

const N = { x0: [-1, 0], x1: [1, 0], z0: [0, -1], z1: [0, 1] } as Record<'x0' | 'x1' | 'z0' | 'z1', P2>

export function oppningsfasten(): OppningsFaste[] {
  return former().flatMap((f) => f.oppningar.filter((o) => o.slag !== 'fack').map((o): OppningsFaste => ({
    nr: o.nr, slag: o.slag as OppningsFaste['slag'], form: o.form, underkant: iVarldenB(f, o.p, o.y), mitt: iVarldenB(f, o.p, o.y + o.h / 2), normal: riktningB(f, o.n), bredd: o.b, hojd: o.h, luft: o.luft, sprojs: o.sprojs, gissat: o.gissat
  })))
}

/** Takkanternas synliga delar. Linjen följer takets överkant längst ut. */
export function taklinjer(minsta = 0.4): Taklinje[] {
  const ut: Taklinje[] = []
  for (const f of former()) for (const k of takkanter(f)) if (Math.hypot(k.b[0] - k.a[0], k.b[1] - k.a[1]) > minsta) {
    ut.push({ nr: f.hus.nr, slag: k.slag, fran: iVarldenB(f, k.a, k.ya), till: iVarldenB(f, k.b, k.yb), ut: riktningB(f, k.n), fram: k.n[1] > 0.5 })
  }
  return ut
}

export interface Kant { del: number; slag: 'takfot' | 'gavel'; a: P2; b: P2; ya: number; yb: number; n: P2 }
/** Takkanterna i husramen: takfötter från vänster till höger sett utifrån, gavlar från takfoten upp mot nocken. */
export function takkanter(f: Husform): Kant[] {
  const ut: Kant[] = []
  for (const d of f.delar) {
    const { r } = d, x = d.langs === 'x', mitt = x ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2, S: ('x0' | 'x1' | 'z0' | 'z1')[] = ['x0', 'x1', 'z0', 'z1']
    for (const s of S) {
      const n = N[s], fot = d.valmad || (x ? s[0] === 'z' : s[0] === 'x'), u: P2 = [n[1], -n[0]]
      const hor = (t: number): P2 => (s[0] === 'x' ? [r[s], t] : [t, r[s]]), [t0, t1] = s[0] === 'x' ? [r.z0, r.z1] : [r.x0, r.x1], fram = u[0] + u[1] > 0
      const linjer: [P2, P2, 'takfot' | 'gavel'][] = d.slag === 'pulpet' ? [[hor(fram ? t0 : t1), hor(fram ? t1 : t0), fot ? 'takfot' : 'gavel']] : fot ? [[hor(fram ? t0 : t1), hor(fram ? t1 : t0), 'takfot']] : [[hor(t0), hor(mitt), 'gavel'], [hor(t1), hor(mitt), 'gavel']]
      for (const [a, b, slag] of linjer) {
        const ya = takY(d, a[0], a[1]), yb = takY(d, b[0], b[1])
        for (const [p, q] of fria(f.delar, d, a, b, (t) => ya + (yb - ya) * t)) ut.push({ del: d.i, slag, a: [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p], b: [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q], ya: ya + (yb - ya) * p, yb: ya + (yb - ya) * q, n })
      }
    }
  }
  return ut
}

/** Stolparna vid entréer, carportar och altaner. */
export function stolpfasten(): Stolpfaste[] {
  return former().flatMap((f) => f.fack.flatMap((k) => k.stolpar.map((p): Stolpfaste => ({ nr: f.hus.nr, slag: k.slag, fot: iVarldenB(f, p, 0), topp: iVarldenB(f, p, 2.28) }))))
}
