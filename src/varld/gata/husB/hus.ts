// Det som skiljer husen av typ B och C åt: kulörer, skorstenar, solceller, lampor och husnummer.
import { enhet, farg, kryss, Nat, ton, type V3 } from '../../hus/geo'
import { parabol } from '../../hus/tillbehor'
import { BETONG, SVART, type Lager } from '../../grannar/enkelhus'
import type { HusB, P2 } from '../data'
import type { Dorrstil } from '../husA/oppning'
import { Rit, type Grad, type Kulor, type Platar } from './bygg'
import { iPolygon, takY, tillRam, type Husform, type Sida } from './form'

const VITT = '#eceae4', TEGEL = farg('#96584a'), SNITT = farg('#C69084')

/** Kulören på målat trä: vitt har åldrats lite, starka färger är aldrig så mättade som på färgkartan. */
export const malat = (hex: string, ljus = 1): V3 => {
  const c = farg(hex), g = Math.sqrt(0.21 * c[0] ** 2 + 0.72 * c[1] ** 2 + 0.07 * c[2] ** 2), m = Math.max(...c) - Math.min(...c), k = m > 0.3 ? 0.14 : 0, l = Math.sqrt((Math.min(...c) > 0.86 ? 0.84 : 0.92) * ljus)
  return c.map((x) => (x * (1 - k) + g * k) * l) as V3
}
/** Drönarbilden är överexponerad: bara skillnaden mellan husens tegel tas därifrån. */
export const tegelton = (hex: string): V3 => { const c = farg(hex); return TEGEL.map((x, i) => x * (1 + (c[i] / SNITT[i] - 1) * 0.8)) as V3 }

interface Ror { p: P2; slag: 'plat' | 'murad' | 'rokror' | 'huv' | 'rodror' | 'luftror' | 'vent'; topp?: number; c?: string }
interface Egen { kapa?: string; ranna?: string; stolpe?: string; tjock?: number; dorr?: string; ror?: Ror[]; plat?: Platar; lampor?: 1 | 2; stil?: Dorrstil; /** Foder, knutar och gavellist när de inte är vita. */ foder?: string; /** Skärmväggar vid uteplatserna: [del, sida, läge längs väggen, djup]. */ skarmar?: [number, Sida, number, number][] }
/** Lägen i världen, inmätta i drönarfilmen eller flygfotot. `topp` = meter över husets nock. De gråbeige fodren på längorna syns tydligt i filmen, data säger vitt. */
const EGET: Record<number, Egen> = {
  2: { foder: '#a5a18d', skarmar: [[0, 'z1', 8.12, 1.5]], ror: [{ p: [-91.49, 109.85], slag: 'rokror', topp: 0.4 }, { p: [-78.8, 112.2], slag: 'huv' }] },
  4: { foder: '#b1ad9a', skarmar: [[1, 'x1', -0.72, 2], [2, 'x0', -0.72, 2]] },
  5: { kapa: '#1e1f21', ranna: '#1e1f21', stolpe: '#1e1f21', plat: { 4: { c: farg('#202124'), fals: true }, 5: { c: farg('#d9dcda'), fals: true } }, ror: [{ p: [-33.02, -56.45], slag: 'plat', topp: 1.25, c: '#2a2523' }, { p: [-35.5, -57.57], slag: 'huv' }, { p: [-34.8, -55.1], slag: 'huv' }, { p: [-38.81, -57.25], slag: 'luftror' }] },
  6: { foder: '#b1ad9a', skarmar: [[1, 'x0', -0.72, 2], [2, 'x1', -0.72, 2]], ror: [{ p: [-47.76, 118.46], slag: 'vent' }, { p: [-50.13, 120.04], slag: 'vent' }, { p: [-42.3, 113.16], slag: 'huv' }] },
  12: { ror: [{ p: [-23.51, 47.4], slag: 'plat', topp: 1.35, c: '#232426' }, { p: [-23.57, 44.93], slag: 'huv' }, { p: [-26.37, 47.11], slag: 'huv' }, { p: [-26.94, 47.64], slag: 'luftror' }] },
  32: { ror: [{ p: [98.2, -106.6], slag: 'plat', topp: 1.6, c: '#1f2022' }, { p: [96.6, -108.9], slag: 'huv' }, { p: [101.3, -108.6], slag: 'huv' }], lampor: 2 },
  36: { ror: [{ p: [62.6, -134], slag: 'murad', topp: 0.75 }, { p: [67.3, -130], slag: 'huv' }] },
  44: { ror: [{ p: [16, -95.6], slag: 'huv' }, { p: [18.7, -97.3], slag: 'huv', c: '#232426' }] },
  46: { ror: [{ p: [-4.6, -93.2], slag: 'huv' }, { p: [-1.5, -94.9], slag: 'huv', c: '#232426' }] },
  48: { kapa: '#8a4436', tjock: 0.2, plat: { 4: { c: farg('#d5d8d6'), fals: true } }, ror: [{ p: [-27.6, -93.4], slag: 'rodror', topp: 0.9 }, { p: [-28.42, -90.99], slag: 'huv' }, { p: [-31.64, -91.66], slag: 'huv' }, { p: [-30.58, -90.81], slag: 'luftror' }] }
}

export function kulorer(h: HusB): Kulor {
  const f = h.farger, e = EGET[h.nr] ?? {}, vit = malat(f.foder), foder = e.foder ? malat(e.foder) : vit
  return { fasad: malat(f.fasad), foder, vind: malat(f.vindskiva), kapa: e.kapa ? farg(e.kapa) : ton(vit, 0.86), sockel: f.sockel ? farg(f.sockel, 0.62) : BETONG, tak: tegelton(h.tak.farg), ranna: farg(e.ranna ?? VITT, 0.9), stolpe: e.stolpe ? farg(e.stolpe) : malat('#f0efeb'), dorr: malat(f.dorr ?? '#eceae5', 0.96), port: malat(f.port ?? '#eceae5'), bage: malat('#f3f3f0') }
}

/** Siffrorna som streck i ett rutnät 0..1 × 0..1,7. */
const SIFFROR: number[][][] = [
  [[0.5, 1.7], [0.15, 1.5], [0, 1.1], [0, 0.6], [0.15, 0.2], [0.5, 0], [0.85, 0.2], [1, 0.6], [1, 1.1], [0.85, 1.5], [0.5, 1.7]], [[0.2, 1.35], [0.6, 1.7], [0.6, 0]], [[0, 1.3], [0.15, 1.6], [0.5, 1.7], [0.85, 1.6], [1, 1.25], [0.85, 0.85], [0, 0], [1, 0]],
  [[0.05, 1.45], [0.5, 1.7], [0.95, 1.4], [0.85, 1.05], [0.45, 0.92], [0.9, 0.75], [1, 0.4], [0.7, 0.05], [0.35, 0], [0, 0.3]], [[0.75, 0], [0.75, 1.7], [0, 0.5], [1, 0.5]], [[0.95, 1.7], [0.15, 1.7], [0.08, 0.95], [0.55, 1.08], [0.95, 0.8], [1, 0.45], [0.75, 0.08], [0.35, 0], [0, 0.25]],
  [[0.85, 1.65], [0.4, 1.3], [0.05, 0.75], [0.05, 0.35], [0.35, 0], [0.7, 0], [1, 0.35], [0.95, 0.7], [0.6, 0.95], [0.1, 0.7]], [[0, 1.7], [1, 1.7], [0.4, 0]],
  [[0.5, 0.92], [0.1, 1.15], [0.12, 1.5], [0.5, 1.7], [0.88, 1.5], [0.9, 1.15], [0.5, 0.92], [0.02, 0.6], [0.08, 0.15], [0.5, 0], [0.92, 0.15], [0.98, 0.6], [0.5, 0.92]], [[0.15, 0.05], [0.6, 0.4], [0.95, 0.95], [0.95, 1.35], [0.65, 1.7], [0.3, 1.7], [0, 1.35], [0.05, 1], [0.4, 0.75], [0.9, 1]]
]
/** Husnummer av svarta siffror på väggen. P ger en punkt i världen, x åt höger. */
export function husnummer(nat: Nat, nr: number, P: (x: number, y: number, ut: number) => V3, N: V3, R: V3, c: V3, hojd = 0.17) {
  const s = hojd / 1.7, tal = [...String(nr)].map(Number), b = s * 1.45, x0 = -((tal.length - 1) * b + s) / 2
  tal.forEach((t, i) => {
    const q = SIFFROR[t], w = 0.013
    for (let k = 1; k < q.length; k++) {
      const a = [x0 + i * b + q[k - 1][0] * s, q[k - 1][1] * s], e = [x0 + i * b + q[k][0] * s, q[k][1] * s], l = Math.hypot(e[0] - a[0], e[1] - a[1]), tx = (e[0] - a[0]) / l, ty = (e[1] - a[1]) / l, o = w * 0.45
      nat.yta([P(a[0] - tx * o - ty * w, a[1] - ty * o + tx * w, 0.012), P(e[0] + tx * o - ty * w, e[1] + ty * o + tx * w, 0.012), P(e[0] + tx * o + ty * w, e[1] + ty * o - tx * w, 0.012), P(a[0] - tx * o + ty * w, a[1] - ty * o - tx * w, 0.012)], N, R, [0, 1, 0], c, [0, 0.25, 0.95, 0.4])
    }
  })
}

const Y: V3 = [0, 1, 0]
function rorPaTak(r: Rit, f: Husform, q: Ror) {
  const [x, z] = tillRam(f.ram, q.p), over = f.delar.filter((d) => x > d.r.x0 && x < d.r.x1 && z > d.r.z0 && z < d.r.z1).map((d) => takY(d, x, z)), y = Math.max(2, ...over), nock = Math.max(...f.delar.map((d) => d.nock)), t = nock + (q.topp ?? 0), g = r.grad
  if (q.slag === 'huv') {
    // Ventilationshuv: låda med snedställt lock
    const c = q.c ? farg(q.c) : farg('#94503f')
    r.block([x - 0.13, x + 0.13, y - 0.1, y + 0.26, z - 0.13, z + 0.13], c, [0, 0.6, 0.85, 0.5]); r.block([x - 0.17, x + 0.17, y + 0.3, y + 0.34, z - 0.17, z + 0.17], c, [0, 0.6, 0.95, 0.45], '')
    if (g) r.block([x - 0.1, x + 0.1, y + 0.26, y + 0.3, z - 0.1, z + 0.1], SVART, [0, 0.6, 0.4, 0.8], 'yY')
  } else if (q.slag === 'vent') {
    // Fläktlåda av plåt på en röd fot
    r.block([x - 0.3, x + 0.3, y - 0.25, y + 0.28, z - 0.3, z + 0.3], farg('#94503f'), [0, 0.6, 0.85, 0.5]); r.block([x - 0.36, x + 0.36, y + 0.28, y + 0.66, z - 0.36, z + 0.36], farg('#a9adae'), [0, 0.7, 0.95, 0.35], '')
    if (g) for (const h of [0.36, 0.46, 0.56]) r.block([x - 0.364, x + 0.364, y + h, y + h + 0.025, z - 0.28, z + 0.28], farg('#55595b'), [0, 0.7, 0.8, 0.5], 'yYzZ')
  } else if (q.slag === 'luftror') {
    r.l.vagg.ror([r.W([x, y - 0.1, z]), r.W([x, y + 0.24, z])], 0.055, g ? 8 : 5, farg('#6d2d25'), [0, 0.7, 0.9, 0.5], true)
  } else if (q.slag === 'plat') {
    const c = farg(q.c ?? '#232426')
    r.block([x - 0.27, x + 0.27, y - 0.4, t, z - 0.27, z + 0.27], c, [0, 0.7, 0.92, 0.42]); r.block([x - 0.31, x + 0.31, t, t + 0.05, z - 0.31, z + 0.31], ton(c, 1.3), [0, 0.7, 0.95, 0.4], '')
    r.block([x - 0.12, x + 0.12, t + 0.05, t + 0.2, z - 0.12, z + 0.12], SVART, [0, 0.7, 0.8, 0.5]); r.block([x - 0.3, x + 0.3, t + 0.2, t + 0.23, z - 0.3, z + 0.3], c, [0, 0.7, 0.9, 0.4], '')
    if (g) for (const h of [0.35, 0.95]) if (y + h < t - 0.1) r.block([x - 0.275, x + 0.275, y + h, y + h + 0.012, z - 0.275, z + 0.275], ton(c, 0.4), [0, 0.7, 0.7, 0.5], 'yY')
  } else if (q.slag === 'murad') {
    const c = farg('#8c4b3b')
    r.block([x - 0.34, x + 0.34, y - 0.4, t - 0.18, z - 0.28, z + 0.28], c, [0, 0.7, 0.92, 0.92])
    if (g) for (let h = y - 0.2; h < t - 0.2; h += 0.075) r.block([x - 0.342, x + 0.342, h, h + 0.012, z - 0.282, z + 0.282], ton(farg('#a59a8c'), 0.8), [0, 0.7, 0.85, 0.95], 'yY')
    r.block([x - 0.4, x + 0.4, t - 0.18, t, z - 0.34, z + 0.34], c, [0, 0.7, 0.95, 0.9], ''); r.block([x - 0.42, x + 0.42, t, t + 0.05, z - 0.36, z + 0.36], farg('#77726b'), [0, 0.7, 0.95, 0.8], ''); r.block([x - 0.1, x + 0.1, t + 0.05, t + 0.28, z - 0.1, z + 0.1], SVART, [0, 0.7, 0.8, 0.5])
  } else {
    const c = q.slag === 'rodror' ? farg('#93392c') : farg('#202124'), s = g ? 10 : 6, P = (h: number): V3 => r.W([x, h, z]), ra = q.slag === 'rodror' ? 0.15 : 0.13
    r.l.vagg.ror([P(y - 0.3), P(t)], ra, s, c, [0, 0.7, 0.92, 0.42]); r.l.vagg.ror([P(y - 0.1), P(y + 0.18)], ra + 0.05, s, c, [0, 0.7, 0.9, 0.45], true); r.l.vagg.ror([P(t + 0.06), P(t + 0.1)], ra + 0.09, s, c, [0, 0.7, 0.95, 0.4], true); r.l.vagg.ror([P(t - 0.02), P(t + 0.07)], ra * 0.7, s, SVART, [0, 0.7, 0.7, 0.5])
  }
}

/** Solceller som ett rutnät på taket, bara de paneler som ryms i den avlästa ytan. */
function solceller(r: Rit, f: Husform, poly: P2[]) {
  const q = poly.map((p) => tillRam(f.ram, p)), mx = q.reduce((s, p) => s + p[0], 0) / q.length, mz = q.reduce((s, p) => s + p[1], 0) / q.length
  const d = f.delar.filter((o) => mx > o.r.x0 && mx < o.r.x1 && mz > o.r.z0 && mz < o.r.z1).sort((a, b) => takY(b, mx, mz) - takY(a, mx, mz))[0]
  if (!d) return
  const p = d.plan.reduce((a, b) => (b.a * mx + b.b * mz + b.c < a.a * mx + a.b * mz + a.c ? b : a)), x = Math.abs(p.a) > Math.abs(p.b), g = Math.hypot(p.a, p.b), cos = 1 / Math.hypot(1, g), n = r.D(enhet([-p.a, 1, -p.b])), v = r.D(enhet([p.a, g * g, p.b])), u = kryss(Y, enhet([n[0], 0, n[2]]))
  const U = q.map((p) => (x ? p[1] : p[0])), V = q.map((p) => (x ? p[0] : p[1])), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), bu = 1.13, bv = 1.75 * cos, nu = Math.max(1, Math.round((u1 - u0) / bu)), nv = Math.max(1, Math.round((v1 - v0) / bv)), su = (u1 - u0) / nu, sv = (v1 - v0) / nv
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = u0 + i * su, b = v0 + j * sv
    if (!iPolygon(q, x ? [b + sv / 2, a + su / 2] : [a + su / 2, b + sv / 2])) continue
    const P = (e: number, w: number, h: number): V3 => { const [X, Z] = x ? [b + w, a + e] : [a + e, b + w], W = r.W([X, p.a * X + p.b * Z + p.c, Z]); return [W[0] + n[0] * h, W[1] + n[1] * h, W[2] + n[2] * h] }
    const k = 0.012, nat = r.l.vagg
    nat.yta([P(k, k, 0.11), P(su - k, k, 0.11), P(su - k, sv - k, 0.11), P(k, sv - k, 0.11)], n, u, v, farg('#20232a'), [0, 0.7, 1, 0.3])
    nat.yta([P(k + 0.025, k + 0.025, 0.113), P(su - k - 0.025, k + 0.025, 0.113), P(su - k - 0.025, sv - k - 0.025, 0.113), P(k + 0.025, sv - k - 0.025, 0.113)], n, u, v, farg('#0d1019'), [0, 0.7, 1, 0.1])
    for (const [e0, w0, e1, w1] of [[k, k, su - k, k], [k, sv - k, su - k, sv - k], [k, k, k, sv - k], [su - k, k, su - k, sv - k]]) { const o: V3 = e0 === e1 ? (e0 < su / 2 ? [-u[0], -u[1], -u[2]] : u) : v; nat.yta([P(e0, w0, 0.02), P(e1, w1, 0.02), P(e1, w1, 0.11), P(e0, w0, 0.11)], o, u, n, farg('#17191e'), [0, 0.7, 0.6, 0.5]) }
  }
}

export function byggHus(l: Lager, f: Husform, kvalitet: Grad) {
  const h = f.hus, grad: Grad = h.typ === 'C' && kvalitet ? 1 : kvalitet, e = EGET[h.nr] ?? {}, r = new Rit(l, f.ram, h.niva, grad, kulorer(h), h.nr * 71 + 9), plat = e.plat ?? {}
  r.dorrstil = e.stil ?? 'rektangel'
  r.grov = h.typ === 'C'
  r.helfoder = h.typ === 'C'
  if (h.typ === 'C' && !grad) r.lakt = r.kupor = 'inga' // ligger en bit från gatan
  for (const v of f.vaggar) r.vagg(f, v)
  r.knutar(f); r.tak(f, plat); r.nockar(f, plat); r.rannor(f, plat); r.kanter(f, plat); r.stupror(f, h.typ === 'C' ? 8 : 6); r.snotak(f)
  for (const k of f.fack) r.fack(f, k, k.slag === 'carport' ? e.tjock ?? 0.14 : k.slag === 'altan' ? 0.11 : 0.14)
  for (const [del, sida, s, djup] of e.skarmar ?? []) r.skarm(r.vaggram({ sida, k: f.delar[del].v[sida] }), s, djup)
  for (const q of e.ror ?? []) rorPaTak(r, f, q)
  for (const s of h.tak.solceller ?? []) if (s.poly) solceller(r, f, s.poly)

  if (h.nr === 5 && grad) { // parabolen på taket, sedd i både film och foto 4
    const [x, z] = [0.45, 5.46], y = takY(f.delar[0], x, z), n = new Nat()
    r.l.vagg.ror([r.W([x, y - 0.1, z]), r.W([x, y + 0.56, z])], 0.025, 6, farg('#8f9496'), [0, 0.6, 0.9, 0.5], true)
    parabol(n, r.W([x, y + 0.52, z]), r.D([1, 0, 0]), farg('#a9b0b6'))
    for (let i = 0; i < n.d.length; i += 4) { const ra = n.d[i]; n.d[i] = 0; n.d[i + 1] = 0.6; n.d[i + 3] = ra }
    r.l.vagg.fogaTill(n)
  }

  // Lampa vid entrédörren, på båda sidor om dörren på nr 32, och en vid varje annan ytterdörr
  const syns = (i: number, s: number) => f.vaggar[i].bitar.some((b) => iPolygon(b, [s, 1.8])) && !f.vaggar[i].hal.some((o) => Math.abs(o.s - s) < o.b / 2 + 0.17)
  for (const o of f.oppningar) if (o.slag === 'dorr' && f.delar[f.vaggar[o.vagg].del].anv !== 'carport') {
    let n = o === f.entre ? e.lampor ?? 1 : 1
    for (const s of [0.72, -0.72, 0.95, -0.95, 1.25, -1.25]) if (n && syns(o.vagg, o.s + s)) { r.vagglampa(r.vaggram(f.vaggar[o.vagg]), o.s + s, 1.9, o === f.entre ? 1 : 0.6); n-- }
  }
  // Husnumret sitter på entrégavelns slutna vägg närmast dörren, eller bredvid dörren
  const dorr = f.entre, gavel = f.nisch && f.vaggar.find((v) => v.del === f.nisch!.del && v.sida === 'z1'), v = gavel ?? (dorr && f.vaggar[dorr.vagg])
  if (v) {
    const w = r.vaggram(v)
    let s = dorr ? dorr.s - 0.95 : v.s0 + 0.5
    if (f.nisch && gavel) { // mitt på närmaste lediga bit vägg, räknat från entrén
      const at = Math.abs(f.nisch.x1 - v.s0) < 0.1 ? 1 : -1, horn = at > 0 ? v.s0 : v.s1, hal = v.hal.filter((o) => o.y < 1.9 && o.y + o.h > 1.6).map((o) => [(o.s - horn) * at, o.b / 2 + (o.foderbredd ?? 0.115)]).sort((x, y) => x[0] - y[0])
      let fran = 0.13
      for (const [m, halv] of [...hal, [v.s1 - v.s0 - 0.13, 0]]) { const fri = m - halv - fran; if (fri > 0.42) { s = horn + at * (fran + Math.min(fri / 2, 0.45)); break } fran = m + halv }
    }
    husnummer(r.l.vagg, h.nr, (x, y, ut) => { const p = w.P(s, 1.72 + y, ut + 0.016); return [p[0] + w.R[0] * x, p[1], p[2] + w.R[2] * x] }, w.N, w.R, SVART)
  }
  r.klar()
}
