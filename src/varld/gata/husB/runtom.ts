// Husen runt om: svarta radhus med papptak i öster och söder, faluröda tvåvåningshus i nordost, ljusa längor bortom vägen i norr och villor i väster. Bakgrund med få trianglar.
import { farg, kryss, ton, type V3, type V4 } from '../../hus/geo'
import { husplan, type HusR } from '../../grannar/plan'
import { BETONG, MJOLK, RUM, STAKE, STJARNA, SVART, type Lager } from '../../grannar/enkelhus'
import { slump } from '../../slump'
import { HUSA, HUSB, hojd, TOMTER, type P2 } from '../data'
import { Rit, type Platar, type Vaggram } from './bygg'
import { takkanter } from './fasten'
import { ladform, ryms, type Husform, type Lada, type Vagg } from './form'
import { malat } from './hus'

const Y: V3 = [0, 1, 0]
export type Trakt = 'radhus' | 'falu' | 'langa' | 'villa'
export interface Bakhus { h: HusR; trakt: Trakt; avst: number; yta: number }

const trakten = (x: number, z: number): Trakt => (z < -160 ? 'langa' : x > 104 && z < -62 ? 'falu' : (x > 10 && z > -66) || z > 135 ? 'radhus' : 'villa')

/** Byggnaderna i kartan som inte hör till gatan, inom `rackvidd` meter från närmaste hus på den. */
export function bakhus(rackvidd: number): Bakhus[] {
  const gatan: P2[] = [...HUSA.map((h) => h.plats.o), ...HUSB.map((h): P2 => [(h.delar[0].poly[0][0] + h.delar[0].poly[2][0]) / 2, (h.delar[0].poly[0][1] + h.delar[0].poly[2][1]) / 2])], egna = new Set([...HUSA, ...HUSB].map((h) => h.nr))
  const bodar = TOMTER.flatMap((t) => t.bodar.map((b): P2 => [b.poly.reduce((s, p) => s + p[0], 0) / b.poly.length, b.poly.reduce((s, p) => s + p[1], 0) / b.poly.length]))
  return husplan(460).ovriga.flatMap((h) => {
    const [x, z] = h.plats.o, avst = Math.min(...gatan.map((p) => Math.hypot(p[0] - x, p[1] - z))), yta = Math.max(...h.delar.map((d) => (d.x1 - d.x0) * (d.z1 - d.z0)))
    if ((h.nr && egna.has(h.nr)) || avst > rackvidd || avst < 9 || bodar.some((p) => Math.hypot(p[0] - x, p[1] - z) < 5)) return []
    return [{ h, trakt: trakten(x, z), avst, yta }]
  })
}

interface Stil { fasad: V3; foder: V3; tak: V3; plat: Platar; vind: V3; dorrar: string[]; vaningar: 1 | 2; steg: number }

/** `enkel` = bara det som syns på ett par hundra meters håll: väggar, tak, dörrar och fönster. */
export function byggBakhus(till: Lager, b: Bakhus, enkel = false) {
  const { h, trakt } = b, r = slump(h.id % 100003), smatt = b.yta < 45, [x, z] = h.plats.o, y0 = hojd(x, z), vit = malat('#efeee9')
  let s: Stil, lador: Lada[]
  if (trakt === 'radhus') {
    const papp = farg('#6d6f71', 0.7 + r() * 0.25), garage = !smatt && (h.slag === 'garage' || r() < 0.04)
    s = { fasad: ton(farg(['#2a2826', '#312d2a', '#262729'][Math.floor(r() * 3)]), 1), foder: farg('#d9d8d2'), tak: papp, plat: {}, vind: farg('#b4b6b5'), dorrar: garage ? ['#8b8f91'] : ['#c39a2e', '#8d2a22', '#c39a2e', '#8d2a22', '#cfccc3'], vaningar: 1, steg: 2.6 }
    const hogx = r() < 0.5 ? 'x1' : 'x0', hogz = r() < 0.5 ? 'z1' : 'z0' // delarna åt samma håll lutar likadant
    lador = h.delar.map((d, i) => { const bred = d.x1 - d.x0 > d.z1 - d.z0, stor = (d.x1 - d.x0) * (d.z1 - d.z0) > 55, fot = smatt ? 2.1 : stor ? 2.65 : 2.35, stig = smatt ? 0.25 : stor ? 0.75 : 0.35; return { r: d, langs: bred ? 'x' : 'z', fot: fot + i * 0.02, nock: fot + stig, slag: 'pulpet', ut: [0.12, 0.12], hog: bred ? hogz : hogx } as Lada })
    lador.forEach((_, i) => (s.plat[i] = { c: papp }))
  } else {
    const tva = !smatt && (trakt === 'falu' || trakt === 'langa' || b.yta > 150), ladan = trakt === 'villa' && r() < 0.3
    const fasad = trakt === 'falu' ? '#7c2d24' : trakt === 'langa' ? ['#e6d9ae', '#e9e4d4', '#e3cf9a', '#e8e6df'][Math.floor(r() * 4)] : ['#8b2c22', '#e6e3d8', '#8b2c22', '#d9c48c', '#5d6a6c', '#3a3a3c', '#e2ddcf', '#a9a596'][Math.floor(r() * 8)]
    const tak = trakt === 'falu' ? '#6f554d' : trakt === 'langa' ? '#a35a45' : r() < 0.3 ? '#4a4644' : '#8f5447'
    s = { fasad: malat(fasad), foder: Math.min(...farg(fasad)) > 0.85 ? farg('#c9c9c4') : vit, tak: farg(tak, 0.9 + r() * 0.2), plat: {}, vind: vit, dorrar: trakt === 'falu' ? ['#5d6d63'] : ['#6c2620', '#2c3f4c', '#4a3226', '#d8d4c8', '#7d8a80'], vaningar: tva ? 2 : 1, steg: 2.7 }
    lador = h.delar.map((d) => { const bred = d.x1 - d.x0 >= d.z1 - d.z0, kort = Math.min(d.x1 - d.x0, d.z1 - d.z0), fot = smatt ? 2.2 : tva && kort > 5.5 ? 5.2 : 2.6, tan = smatt ? 0.4 : ladan ? 0.85 : trakt === 'langa' ? 0.42 : 0.5; return { r: d, langs: bred ? 'x' : 'z', fot, nock: fot + (kort / 2) * tan, slag: 'sadel', ut: smatt ? [0.25, 0.2] : [0.5, 0.35] } as Lada })
  }
  const f = ladform(h.id, h.plats as never, y0, lador), k = new Rit(till, { ...h.plats, s: 1 }, y0, 0, { fasad: s.fasad, foder: s.foder, vind: s.vind, kapa: s.vind, sockel: BETONG, tak: s.tak, ranna: s.vind, stolpe: s.vind, dorr: s.vind, port: s.vind, bage: s.foder }, h.id % 90001)
  const { l } = k
  k.kupor = 'inga'
  for (const v of f.vaggar) k.panelyta(k.vaggram(v), v.bitar, s.fasad)
  k.tak(f, s.plat)
  if (trakt !== 'radhus' && !enkel) nockar(k, f)
  // Takkanter som en enda bräda, och nockens krön på papptaken
  for (const e of enkel ? [] : takkanter(f)) {
    const n: V3 = [e.n[0], 0, e.n[1]], q = (p: P2, y: number, ut: number) => k.W([p[0] + n[0] * ut, y, p[1] + n[2] * ut]), N = k.D(n), hj = trakt === 'radhus' ? 0.24 : 0.2
    l.vagg.yta([q(e.a, e.ya - hj, 0.02), q(e.b, e.yb - hj, 0.02), q(e.b, e.yb + 0.03, 0.02), q(e.a, e.ya + 0.03, 0.02)], N, kryss(Y, N), Y, s.vind, [0, 0.4, 0.92, 0.55])
  }
  if (!smatt && trakt !== 'radhus' && !enkel) knutar(k, f, s)

  // Dörr mot gatan eller parkeringen, fönster i jämna rader
  let dorr = smatt ? 1 : 1 + Math.floor(b.yta / 90)
  for (const v of f.vaggar) {
    const L = v.s1 - v.s0, takh = f.delar[v.del].fot
    if (L < 1.6 || (smatt && dorr < 1)) continue
    if (smatt) { if (v.sida === 'z1') { const m = (v.s0 + v.s1) / 2; if (ryms(v, m, { y: 0.05, b: 0.9, h: 1.85 })) { flat(k, v, m, 0.05, 0.9, 1.85, s.dorrar[Math.floor(r() * s.dorrar.length)], s, r); dorr-- } } continue }
    const antal = Math.max(1, Math.floor((L - 0.8) / s.steg)), av = L / antal, liten = trakt === 'radhus'
    for (let vn = 0; vn < s.vaningar; vn++) for (let i = 0; i < antal; i++) {
      const m = v.s0 + av * (i + 0.5) + (r() - 0.5) * 0.4, y = 0.9 + vn * 2.65
      if (y + 1.2 > takh + (v.bitar[0].length > 4 ? 1.4 : 0)) continue
      if (!vn && dorr > 0 && (v.sida === 'z1' || r() < 0.25) && (i === (v.i % antal) || antal === 1) && ryms(v, m, { y: 0.05, b: 0.95, h: 2.05 })) { flat(k, v, m, 0.05, 0.95, 2.05, s.dorrar[Math.floor(r() * s.dorrar.length)], s, r); dorr--; continue }
      if (r() < 0.14) continue
      const bredd = liten ? 0.9 + Math.floor(r() * 3) * 0.55 : r() < 0.35 ? 1.6 : 1.05, hj = liten ? (r() < 0.3 ? 0.6 : 1.1) : 1.2, yy = liten && hj < 1 ? 1.45 : y
      if (ryms(v, m, { y: yy, b: bredd, h: hj })) flat(k, v, m, yy, bredd, hj, null, s, r)
    }
  }
  if (enkel) return k.klar()
  if (!smatt && b.yta > 150 && trakt === 'falu') balkonger(k, f, s)
  if (!smatt && b.yta > 150 && trakt === 'langa') loftgang(k, f, s)
  if (!smatt) {
    // Skorsten eller ventilationslåda, på längorna en rad plåthuvar
    const d = f.delar[0], mx = (d.r.x0 + d.r.x1) / 2, mz = (d.r.z0 + d.r.z1) / 2, bred = d.langs === 'x', L = bred ? d.r.x1 - d.r.x0 : d.r.z1 - d.r.z0, rad = trakt === 'langa' ? [-0.34, 0.02, 0.3] : [(r() - 0.5) * 0.5], t = trakt === 'radhus' ? 0.22 : trakt === 'langa' ? 0.38 : 0.3
    for (const e of rad) { const X = bred ? mx + e * L : mx, Z = bred ? mz : mz + e * L; k.block([X - t, X + t, d.fot, d.nock + (trakt === 'villa' || trakt === 'falu' ? 0.75 : 0.4), Z - t, Z + t], trakt === 'langa' ? farg('#c9cbc9') : trakt === 'radhus' || r() < 0.6 ? SVART : farg('#7c4437'), [0, 0.7, 0.9, 0.6]) }
  }
  k.klar()
}

/** Fönster eller dörr som två ytor utanpå väggen: foder och ruta. */
function flat(k: Rit, v: Vagg, s: number, y: number, b: number, h: number, dorr: string | null, st: Stil, r: () => number) {
  const w = k.vaggram(v), falu = st.vaningar === 2 && st.dorrar.length === 1, F = falu ? 0.16 : 0.1, q = (x0: number, x1: number, y0: number, y1: number, ut: number): V3[] => [w.P(s + x0 * w.h, y0, ut), w.P(s + x1 * w.h, y0, ut), w.P(s + x1 * w.h, y1, ut), w.P(s + x0 * w.h, y1, ut)], g = k.l.glas
  k.l.vagg.yta(q(-b / 2 - F, b / 2 + F, dorr ? y : y - F, y + h + F, 0.03), w.N, w.R, Y, st.foder, [0, Math.min(1, y / 8 + 0.05), 0.95, 0.5])
  if (dorr) { k.l.vagg.yta(q(-b / 2, b / 2, y, y + h, 0.06), w.N, w.R, Y, malat(dorr), [0, 0.1, 0.88, 0.45]); if (b > 0.92) ruta(-0.16, 0.16, y + 1.3, y + h - 0.2, 0.075, 0.7, MJOLK); return }
  const n = b > 1.4 || falu ? 2 : 1, ljus = r() < k.hemma ? 0.4 + r() * 0.6 : 0
  for (let i = 0; i < n; i++) ruta(-b / 2 + (b * i) / n + 0.05, -b / 2 + (b * (i + 1)) / n - 0.05, y + 0.05, y + h - 0.05, 0.07, ljus, r() < 0.36 ? (r() < 0.7 ? STAKE : STJARNA) : RUM)
  if (falu) k.l.vagg.yta(q(-b / 2, b / 2, y + h * 0.52, y + h * 0.52 + 0.045, 0.074), w.N, w.R, Y, st.foder, [0, 0.4, 0.95, 0.5])
  function ruta(x0: number, x1: number, y0: number, y1: number, ut: number, lj: number, slag: number) {
    const i0 = g.p.length / 3, p = q(x0, x1, y0, y1, ut), f: V3 = [lj, r() < 0.7 ? 0.5 : 0, r()], D: V4 = [b, h, r(), slag]
    ;[[x0, y0], [x1, y0], [x1, y1], [x0, y1]].forEach(([x, e], j) => g.horn(p[j], w.N, x + b / 2, e - y, f, D))
    g.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
  }
}
function nockar(k: Rit, f: Husform) { k.nockar(f) }
/** Vita knutar som en yta åt vart håll. */
function knutar(k: Rit, f: Husform, s: Stil) {
  for (const v of f.vaggar) { const w = k.vaggram(v), y1 = f.delar[v.del].fot - 0.05; for (const [a, b] of [[v.s0, v.s0 + 0.16], [v.s1 - 0.16, v.s1]]) if (ryms(v, (a + b) / 2, { y: 0.2, b: 0.1, h: y1 - 0.4 }, 0)) k.l.vagg.yta([w.P(a, 0.1, 0.025), w.P(b, 0.1, 0.025), w.P(b, y1, 0.025), w.P(a, y1, 0.025)], w.N, w.R, Y, s.foder, [0, 0.4, 0.9, 0.55]) }
}
/** Långsidan mot väster eller sydväst, där balkonger och loftgångar sitter. */
function vastsidan(k: Rit, f: Husform) {
  let bast: Vagg | null = null, b = -Infinity
  for (const v of f.vaggar) { const w = k.vaggram(v), m = -w.N[0] * (v.s1 - v.s0) - w.N[2] * 0.3 * (v.s1 - v.s0); if (m > b) { b = m; bast = v } }
  return bast
}
const lador = (k: Rit, w: Vaggram) => (s0: number, s1: number, y0: number, y1: number, z0: number, z1: number, q: V3) => k.l.vagg.lada(w.P((s0 + s1) / 2, 0), w.R, Y, w.N, [-Math.abs(s1 - s0) / 2, Math.abs(s1 - s0) / 2, y0, y1, z0, z1], q, [0, 0.5, 0.9, 0.7], { utan: 'z' })
/** De röda balkongerna på husen i nordost. */
function balkonger(k: Rit, f: Husform, s: Stil) {
  const v = vastsidan(k, f)
  if (!v) return
  const w = k.vaggram(v), n = Math.max(1, Math.floor((v.s1 - v.s0) / 5.2)), c = ton(s.fasad, 1.25), g = (v.s1 - v.s0) / n
  const L = lador(k, w)
  for (let i = 0; i < n; i++) { const a = v.s0 + i * g + 0.9, e = a + g - 1.8; L(a, e, 2.55, 2.7, 0, 1.6, s.foder); L(a, e, 2.7, 3.6, 1.52, 1.58, c); L(a, a + 0.12, 0, 2.55, 1.48, 1.6, s.foder); L(e - 0.12, e, 0, 2.55, 1.48, 1.6, s.foder) }
}
/** Vit loftgång med räcke och en trappa i var ände, på längorna bortom vägen i norr. */
function loftgang(k: Rit, f: Husform, s: Stil) {
  const v = vastsidan(k, f)
  if (!v || v.s1 - v.s0 < 14) return
  const w = k.vaggram(v), L = lador(k, w), a = v.s0 + 2.6, b = v.s1 - 2.6, n = Math.round((b - a) / 3.6), D = 1.5, c = s.vind, T: V4 = [0, 0.4, 0.88, 0.7]
  L(a, b, 2.5, 2.68, 0, D, c); L(a, b, 3.66, 3.72, D - 0.07, D, c); L(a, b, 3.16, 3.2, D - 0.05, D - 0.02, c)
  for (let i = 0; i <= n; i++) { const m = a + ((b - a) * i) / n; L(m - 0.05, m + 0.05, 0, 3.66, D - 0.1, D, c) }
  for (const [p, d] of [[a, -1], [b, 1]]) {
    const q = (t: number, y: number, z: number) => w.P(p + d * 3.4 * t, 2.6 * (1 - t) + y, z), N = d * w.h > 0 ? w.R : ([-w.R[0], 0, -w.R[2]] as V3), upp: V3 = [N[0] * 0.6, 0.8, N[2] * 0.6]
    k.l.vagg.yta([q(0, 0, 0.35), q(1, 0, 0.35), q(1, 0, D - 0.1), q(0, 0, D - 0.1)], upp, w.R, w.N, ton(c, 0.75), T)
    for (const [y0, y1] of [[-0.16, 0.02], [0.98, 1.05]]) k.l.vagg.yta([q(0, y0, D - 0.05), q(1, y0, D - 0.05), q(1, y1, D - 0.05), q(0, y1, D - 0.05)], w.N, w.R, Y, c, T)
  }
}
