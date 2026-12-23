/** Det som står längst in i trädgårdarna bakom nr 64, 66 och 68, avläst i två drönarfoton: damm, växthus, klätterställning, odlingslådor och en rund pergola. */
import { DAMM, hojd } from '../data'
import { i, inre, ram, type Nat, type Ram, type Snonat, type V3, type Yta } from './form'
import { KLATTER, ODLING, PERGOLA, VAXTHUS } from './lista'

const vand = (q: { x: number; z: number; v: number }): Ram => ram(q.x, q.z, [Math.sin(q.v), Math.cos(q.v)])
const GRATT: Yta = { farg: [0.27, 0.255, 0.235], ra: 0.88, slag: 2 }, MORKT: Yta = { farg: [0.045, 0.04, 0.038], ra: 0.85, slag: 2 }, PROFIL: Yta = { farg: [0.022, 0.024, 0.025], ra: 0.45, slag: 0 }, MYLLA: Yta = { farg: [0.035, 0.025, 0.018], ra: 1, slag: 5 }

/** Dammens vatten: en blank skiva strax ovanför gräsmattan. Stenkanten ligger bland murarna och döljer att den är högre än marken. */
export function damm(m: Nat) {
  const n = DAMM.length, y = Math.max(...DAMM.map((p) => hojd(...p))) + 0.04, c = [0, 1].map((k) => DAMM.reduce((s, p) => s + p[k], 0) / n), VATTEN: Yta = { farg: [0.012, 0.015, 0.016], ra: 0.09, slag: 4 }
  m.mark = y - 1; m.ton = 0.5
  const mitt = m.horn([c[0], y, c[1]], [0, 1, 0], 0, 0, VATTEN), kant = DAMM.map(([x, z]) => m.horn([x, y, z], [0, 1, 0], 0, 0, VATTEN))
  for (let k = 0; k < n; k++) m.tri(mitt, kant[k], kant[(k + 1) % n])
}

/** Växthuset: mörka profiler, glas som speglar himlen och en låg stensockel. Rummet innanför ritas inte. */
export function vaxthus(m: Nat, sno: Snonat) {
  const { b: B, d: D, takfot: H, nock: N } = VAXTHUS, r = vand(VAXTHUS), vinkel = Math.atan2(N - H, B / 2), T = B / 2 / Math.cos(vinkel) + 0.06, GLAS: Yta = { farg: [0.3, 0.36, 0.36], ra: 0.1, metall: 0.3, slag: 4 }, TAK: Yta = { ...GLAS, farg: [0.66, 0.72, 0.72], ra: 0.2 }, fack = 6
  m.mark = r.o[1]; m.ton = 0.5
  m.lada(r, 0, 0.02, 0, B + 0.12, 0.3, D + 0.12, { farg: [0.3, 0.29, 0.27], ra: 0.9, slag: 5 })
  m.lada(r, 0, (H + 0.16) / 2, 0, B, H - 0.16, D, GLAS)
  for (const t of [-1, 1]) {
    const n: V3 = [r.Z[0] * t, 0, r.Z[2] * t], h = [[-B / 2, H], [B / 2, H], [0, N]].map(([x, y]) => m.horn(i(r, x, y, (t * D) / 2), n, x, y, GLAS)), q = inre(r, (t * B) / 4, (H + N) / 2, 0, 0, 0, -t * vinkel)
    if (t > 0) m.tri(h[0], h[1], h[2]); else m.tri(h[0], h[2], h[1])
    m.lada(q, 0, 0, 0, T, 0.02, D + 0.1, TAK)
    for (let k = 0; k <= fack; k++) { const z = -D / 2 + (D * k) / fack; m.lada(r, (t * B) / 2, H / 2 + 0.08, z, 0.05, H - 0.16, 0.05, PROFIL); m.lada(q, 0, 0.02, z, T, 0.04, 0.05, PROFIL) }
    m.lada(r, (t * B) / 2, H, 0, 0.08, 0.06, D + 0.1, PROFIL)
    for (const x of [-0.45, 0.45]) m.lada(r, x, H / 2 + 0.08, (t * D) / 2, 0.05, H - 0.1, 0.05, PROFIL)
    m.lada(r, 0, H, (t * D) / 2, B, 0.05, 0.05, PROFIL)
    sno.mossa(q, 0, 0.03, 0, T * 0.96, D + 0.06, 0.09, 16, 0.2)
  }
  m.lada(r, 0, N + 0.02, 0, 0.08, 0.05, D + 0.12, PROFIL)
}

/** Klätterställningen på nr 66 av grånat trä: ett plan med räcke, ett smalt torn och en gungbom. */
export function klatterstallning(m: Nat, sno: Snonat) {
  const r = vand(KLATTER), B = 2.5, D = 2, G = 1.3, stolpe = (x: number, z: number, h: number) => m.lada(r, x, h / 2 - 0.05, z, 0.1, h + 0.1, 0.1, GRATT)
  m.mark = r.o[1]
  /** Liggande brädor mellan två höjder på en sida, med en springa mellan varje. */
  const brador = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => { const langs = z0 === z1, n = Math.round((y1 - y0) / 0.19), l = langs ? x1 - x0 : z1 - z0; for (let k = 0; k < n; k++) { m.ton = (k * 0.618 + x0) % 1; m.lada(r, (x0 + x1) / 2, y0 + 0.19 * (k + 0.5), (z0 + z1) / 2, langs ? l : 0.05, 0.16, langs ? 0.05 : l, GRATT) } }
  for (const x of [-B / 2, B / 2]) for (const z of [-D / 2, D / 2]) stolpe(x, z, 2.05)
  m.ton = 0.6; m.lada(r, 0, G, 0, B, 0.1, D, GRATT); sno.mossa(r, 0, G + 0.05, 0, B, D, 0.12, 12, 0.2)
  for (const z of [-D / 2, D / 2]) brador(-B / 2, z, B / 2, z, G + 0.08, 2.02)
  brador(B / 2, -D / 2, B / 2, D / 2, G + 0.08, 2.02); brador(-B / 2, -D / 2, B / 2, -D / 2, 0.1, 1.05)
  const x0 = -B / 2 - 0.95, x1 = -B / 2
  for (const z of [-0.95, 0]) { stolpe(x0, z, 2.85); stolpe(x1, z, 2.85); brador(x0, z, x1, z, 0.1, 2.75) }
  brador(x0, -0.95, x0, 0, 0.1, 2.75); brador(x1, -0.95, x1, 0, 1.4, 2.75)
  m.ton = 0.8; m.lada(r, B / 2 + 1.25, 2.05, 0, 2.6, 0.12, 0.1, { ...GRATT, farg: [0.5, 0.47, 0.42] })
  for (const t of [-1, 1]) m.ror([i(r, B / 2 + 2.5, 2.05, 0), i(r, B / 2 + 2.5, 0, t * 0.9)], 0.045, GRATT, 6)
  for (const x of [0.75, 1.75]) { for (const t of [-0.2, 0.2]) m.ror([i(r, B / 2 + x + t, 2, 0), i(r, B / 2 + x + t, 0.48, 0)], 0.006, PROFIL, 4); m.lada(r, B / 2 + x, 0.47, 0, 0.46, 0.03, 0.18, PROFIL) }
}

/** Odlingslåda av bräda med jord i. */
export function odling(q: (typeof ODLING)[0], m: Nat, sno: Snonat) {
  const r = vand(q), y = q.mork ? MORKT : GRATT
  m.mark = r.o[1]; m.ton = (q.x * 7.3) % 1
  for (const t of [-1, 1]) { m.lada(r, 0, q.h / 2 - 0.05, (t * q.d) / 2, q.b + 0.05, q.h + 0.1, 0.05, y); m.lada(r, (t * q.b) / 2, q.h / 2 - 0.05, 0, 0.05, q.h + 0.1, q.d, y) }
  m.lada(r, 0, q.h / 2 - 0.08, 0, q.b, q.h, q.d, MYLLA)
  sno.mossa(r, 0, q.h - 0.08, 0, q.b, q.d, 0.14, 12, 0.2)
}

/** Den runda pergolan på nr 68: mörka stolpar med en ring och två korsande bommar upptill. */
export function pergola(m: Nat) {
  const { x, z, r: R, h } = PERGOLA, r = ram(x, z, [0, 1]), runt = (k: number, y: number): V3 => i(r, Math.cos((k * Math.PI) / 6) * R, y, Math.sin((k * Math.PI) / 6) * R)
  m.mark = r.o[1]; m.ton = 0.4
  for (let k = 0; k < 12; k += 2) m.ror([runt(k, -0.05), runt(k, h)], 0.045, MORKT, 6)
  m.ror(Array.from({ length: 13 }, (_, k) => runt(k, h)), 0.04, MORKT, 6)
  for (const k of [0, 2, 4]) m.ror([runt(k, h), runt(k + 6, h)], 0.028, MORKT, 5)
}
