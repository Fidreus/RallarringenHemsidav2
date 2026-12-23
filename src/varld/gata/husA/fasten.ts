// Var pynt kan hängas på husen av typ A: alla öppningar, takfoter, gavlar och stolpar i världens koordinater. Inga material, bara mått.
import type { V3 } from '../../hus/geo'
import { iVarlden, type HusA, type OppningA } from '../data'
import { B, DJ, formerna, H, Q, UT, type Form } from './form'
import { MATT } from '../../hus/matt'

export interface Faste {
  nr: number
  vagg: OppningA['vagg']
  slag: OppningA['slag']
  form?: OppningA['form']
  /** Öppningens mittpunkt på väggens utsida, och väggens normal utåt. */
  mitt: V3; normal: V3
  bredd: number; hojd: number
  /** Underkantens höjd i världen. */
  underkant: number
  luft: number
  /** Fodrets bredd runt om. */
  foder: number
  /** Avläst (false) eller typ A:s vanliga (true). */
  gissat: boolean
}
export interface Husfasten {
  nr: number; niva: number
  oppningar: Faste[]
  /** Ytterkanten på varje takfot med hängränna: mot gatan först. */
  takfot: { linje: [V3, V3]; normal: V3; var: 'fram' | 'bak' | 'garage' | 'garage-bak' | 'frontespis' }[]
  /** Frontespisens vindskivor mot gatan: vänster fot, nock, höger fot (sett utifrån). */
  frontespis: [V3, V3, V3]
  /** Husets gavlar, på samma vis. */
  gavlar: { linje: [V3, V3, V3]; normal: V3; var: 'fri' | 'garage' }[]
  nock: [V3, V3]
  /** Stolpar under frontespisen (och carportens): fot och överkant. */
  stolpar: [V3, V3][]
}

/** Husramen till världen. */
export const punkt = (h: HusA, p: V3): V3 => { const [x, z] = iVarlden(h.plats, p[0], p[2]); return [x, p[1] + h.niva, z] }
export const riktning = (h: HusA, d: V3): V3 => { const { ex, ez, s } = h.plats; return [d[0] * s * ex[0] + d[2] * ez[0], d[1], d[0] * s * ex[1] + d[2] * ez[1]] }

function fasten(f: Form): Husfasten {
  const { h, F, G } = f, W = (x: number, y: number, z: number) => punkt(h, [x, y, z]), D = (x: number, z: number) => riktning(h, [x, 0, z]), NY = MATT.nock
  // På spegelvända hus byter vänster och höger plats
  const vh = (a: V3, b: V3, c: V3): [V3, V3, V3] => (h.plats.s > 0 ? [a, b, c] : [c, b, a])
  return {
    nr: h.nr, niva: h.niva,
    oppningar: f.op.map((o) => ({ nr: h.nr, vagg: o.vagg, slag: o.slag, form: o.form, mitt: W(o.p[0], o.p[1] + o.h / 2, o.p[2]), normal: riktning(h, o.n), bredd: o.b, hojd: o.h, underkant: o.p[1] + h.niva, luft: o.luft ?? 1, foder: o.F, gissat: !!o.gissat })),
    takfot: [
      { linje: [W(F.x1, H, UT), W(B + Q, H, UT)], normal: D(0, 1), var: 'fram' },
      ...(G ? [{ linje: [W(G.x0, G.fot, G.z1), W(G.z1 > 1 ? 0 : F.x0, G.fot, G.z1)] as [V3, V3], normal: D(0, 1), var: 'garage' as const }, { linje: [W(G.x0, G.fot, G.z0), W(0, G.fot, G.z0)] as [V3, V3], normal: D(0, -1), var: 'garage-bak' as const }] : []),
      { linje: [W(F.x0, F.fot, 0.8), W(F.x0, F.fot, F.z1)], normal: D(-1, 0), var: 'frontespis' }, { linje: [W(F.x1, F.fot, 0.8), W(F.x1, F.fot, F.z1)], normal: D(1, 0), var: 'frontespis' },
      { linje: [W(-Q, H, -DJ - UT), W(B + Q, H, -DJ - UT)], normal: D(0, -1), var: 'bak' }
    ],
    frontespis: vh(W(F.x0, F.fot, F.z1), W(F.mitt, F.nock, F.z1), W(F.x1, F.fot, F.z1)),
    gavlar: [
      { linje: vh(W(B + Q, H, UT), W(B + Q, NY, -DJ / 2), W(B + Q, H, -DJ - UT)), normal: D(1, 0), var: 'fri' },
      { linje: vh(W(-Q, H, -DJ - UT), W(-Q, NY, -DJ / 2), W(-Q, H, UT)), normal: D(-1, 0), var: 'garage' }
    ],
    nock: [W(-Q, NY, -DJ / 2), W(B + Q, NY, -DJ / 2)],
    stolpar: f.stolpe.map((s) => [W(s.x, 0.17, s.z), W(s.x, 2.4, s.z)])
  }
}

let klara: Husfasten[] | null = null
export const husfasten = (): Husfasten[] => (klara ??= formerna().map(fasten))
/** Alla öppningar på alla hus av typ A i en lista. */
export const allaOppningar = (): Faste[] => husfasten().flatMap((h) => h.oppningar)
