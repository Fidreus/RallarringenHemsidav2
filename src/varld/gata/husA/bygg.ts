// Ett hus av typ A ur data: stomme, tak, garage, kupa, utbyggnader, öppningar och smådetaljer. Allt i husramen med marken på 0.
import { lampa, MORK, sken, type Lager } from '../../grannar/enkelhus'
import { enhet, farg, kryss, minus, type Nat, plus, ton, type V3, type V4 } from '../../hus/geo'
import { MATT as M } from '../../hus/matt'
import { avluftning, parabol, ventilhuv } from '../../hus/tillbehor'
import { slump } from '../../slump'
import { B, bakfall, DJ, H, Q, S, takhojd, TAN, UT, type Farg, type Form, type Till } from './form'
import { dorr, fonster, glasvagg, port, type Dorrstil, type Rum } from './oppning'
import { Bygge, neg, NX, NZ, solIRam, X, Y, Z, type Fall, type Kulorer } from './verktyg'

/** Bakre takfallets höjd. */
const bak = (p: V3) => H + TAN * (DJ + UT + p[2])
const SVART = farg('#1c1d1f'), HUV = farg('#632d2b'), ALU = farg('#8f9496'), VARM: V3 = [1, 0.8, 0.56], COS = Math.cos((M.lutning * Math.PI) / 180), SIN = Math.sin((M.lutning * Math.PI) / 180)
/** Innertakens spont: panelens mönster i smalare bredd (0,5 i data = samma normal längs hela ytan). */
const SPONT: V3 = [1.6, 0, 0]
const ljushet = (c: V3) => 0.21 * c[0] ** 2 + 0.72 * c[1] ** 2 + 0.07 * c[2] ** 2

/** Målat trä är aldrig så mättat eller vitt i dagsljus som i ett färgprov: dra ner kulören, och låt varje hus åldras lite på sitt sätt. */
function malad(hex: string, fro: number): V3 {
  const c = farg(hex), g = Math.sqrt(ljushet(c)), m = Math.max(...c) - Math.min(...c), k = m > 0.3 ? 0.14 : 0.03, r = slump(fro * 13 + 5), gul = (r() - 0.35) * 0.04, ljus = (Math.min(...c) > 0.88 ? 0.925 : 1) * (0.98 + r() * 0.04)
  return c.map((x, i) => Math.min(0.96, (x * (1 - k) + g * k) * ljus * (1 + gul * [0.5, 0.2, -1][i]))) as V3
}
/** Takets kulör i data är solblekt ortofoto: behåll skillnaden mellan husen men utgå från pannorna på nr 66 i närbild. */
function pannfarg(hex: string, nr: number): V3 {
  const r = slump(nr * 7 + 1), k = ljushet(farg(hex)) / ljushet(farg('#CF9C90')), bas = ['#9c5d4f', '#965748', '#a0604f', '#91564a'][Math.floor(r() * 4)]
  return farg(bas, Math.min(1.25, Math.max(0.78, k ** 0.7)))
}

export type Huslager = Lager & { lakt: Nat }
export function byggHus(f: Form, fin: boolean): Huslager {
  const { h, U, F: Fr, G, K, Bu } = f, nr = f.nr, fg = h.farger, rnd = slump(nr * 131 + 7), vit = farg('#eceae4'), mork = ['#3B3F45', '#4B5157'].includes(fg.vindskiva)
  const c: Kulorer = { fasad: malad(fg.fasad, nr), tak: pannfarg(h.tak.farg, nr), vind: malad(fg.vindskiva, nr + 100), foder: malad(fg.foder, nr + 200), ranna: fg.stupror ? farg(fg.stupror) : mork ? SVART : malad('#EFEEE9', nr + 300), sockel: farg(fg.sockel ?? '#8E8B86', 0.9), vit, plat: nr === 16 || nr === 56 ? farg('#4a2b28') : farg('#5d302d') }
  const g = Object.assign(new Bygge(f.op, fin, c, nr * 77 + 3), { sol: solIRam(h.plats) }), { l } = g, bandfarg = (q: Farg): V3 => ({ vagg: ton(c.fasad, 1.06), foder: c.foder, mork: ton(c.fasad, 0.8), vit })[q]
  const lakt = true, inre = (z: number) => takhojd(z) - 0.15 / COS

  // --- Väggar ---
  const s = S + 0.06, gz = Fr.zv + 0.02, gl = Fr.x0 + 0.09, gh = Fr.x1 - 0.09, fy = (x: number) => Fr.fot + TAN * Math.min(x - Fr.x0, Fr.x1 - x) - 0.15 / COS, xm = Fr.mitt
  g.vagg([[U.b, 0, 0], [B, 0, 0], [B, s, 0], [U.b, s, 0]], Z, c.fasad, { takfot: S, lakt })
  if (U.karnap) karnap(g, f)
  else {
    g.vagg([[0, 0, U.d], [U.b, 0, U.d], [U.b, s, U.d], [0, s, U.d]], Z, c.fasad, { takfot: S, lakt })
    g.vagg([[0, 0, 0], [0, 0, U.d], [0, s, U.d], [0, s, 0]], NX, c.fasad, { takfot: S, lakt }); g.vagg([[U.b, 0, 0], [U.b, 0, U.d], [U.b, s, U.d], [U.b, s, 0]], X, c.fasad, { takfot: S, lakt })
    const kn = nr === 20 ? ton(c.fasad, 1.05) : c.foder, kb = nr === 62 ? 0.2 : 0.13
    g.knut(0, U.d, -1, 1, S, kb, 0.12, kn); g.knut(U.b, U.d, 1, 1, S, kb, 0.12, kn)
  }
  const bv = Bu ? [[0, Bu.v0], [Bu.v1, B]] : [[0, B]]
  for (const [a, b] of bv) if (b - a > 0.1) g.vagg([[a, 0, -DJ], [b, 0, -DJ], [b, s, -DJ], [a, s, -DJ]], NZ, c.fasad, { takfot: S, lakt: fin })
  if (Bu && Bu.fot > 2.6) g.vagg([[Bu.v0, s, -DJ], [Bu.v1, s, -DJ], [Bu.v1, 2.8, -DJ], [Bu.v0, 2.8, -DJ]], NZ, c.fasad)
  for (const [x, n] of [[0, NX], [B, X]] as [number, V3][]) g.vagg([[x, 0, 0], [x, 0, -DJ], [x, inre(-DJ), -DJ], [x, inre(-DJ / 2), -DJ / 2], [x, inre(0), 0]], n, c.fasad, { lakt: fin || x > 0 })
  g.vagg([[gl, S, gz], [gh, S, gz], [gh, Math.max(S, fy(gh)), gz], [xm, fy(xm), gz], [gl, Math.max(S, fy(gl)), gz]], Z, nr === 14 ? farg('#e7e6df') : c.fasad, { lakt: nr !== 14, panel: nr === 14 ? 0 : 1 })
  const kb = nr === 62 ? 0.2 : 0.13, knf = nr === 20 ? ton(c.fasad, 1.05) : c.foder
  g.knut(B, 0, 1, 1, S, kb, 0.12, knf); g.knut(B, -DJ, 1, -1, S, kb); if (!G || G.zb > -DJ + 0.5) g.knut(0, -DJ, -1, -1, S, kb)

  // --- Huvudtak och frontespis ---
  g.sadel({ x0: -Q, x1: B + Q, z0: -DJ - UT, z1: UT, fot: H, nock: M.nock + 0.01, mitt: -DJ / 2 }, 'x', 'huvud', { ranna: [[-Q + 0.03, B + Q - 0.03], [Fr.x1 + 0.03, B + Q - 0.03]], hal: [[Fr.x0, UT], [xm, UT - (xm - Fr.x0)], [Fr.x1, UT]], glest: [true, false], vind: [[-0.04, -0.04], [0.28, -0.04]] })
  g.sadel(Fr, 'z', 'frontespis', { over: (p) => H + TAN * (UT - p[2]), gavel: [false, true], ranna: [[0.55, Fr.z1 - 0.04], [0.55, Fr.z1 - 0.04]], soffit: 0.21 })
  // Innertak av pärlspont över entrén, fram till gavelväggen. Utanför den är taksprånget öppet, med en smal låda under takfoten på var sida
  for (const [x0, x1, z0, z1] of [[Fr.x0 + 0.02, Fr.x1 + 0.4, -0.02, 0.6], [gl, gh, 0.6, gz - 0.005]]) l.vagg.yta([[x0, S, z0], [x1, S, z0], [x1, S, z1], [x0, S, z1]], [0, -1, 0], SPONT, Z, c.vind, [0.5, 0.35, 0.68, 0.6])
  g.block([gl, gh, S - 0.018, S + 0.014, gz - 0.02, gz + 0.03], c.vind, 0.85, 0.6, 'z')
  for (const [x, n] of [[Fr.x0 + 0.21, X], [Fr.x1 - 0.21, NX]] as [number, V3][]) l.vagg.yta([[x, H - 0.11, gz], [x, H - 0.11, Fr.z1 - 0.03], [x, H, Fr.z1 - 0.03], [x, H, gz]], n, Z, Y, c.vind, [0, 0.35, 0.7, 0.6])
  const apex: V3 = [xm, Fr.nock, UT - (xm - Fr.x0)], nf: V3 = [0, COS, SIN]
  for (const [x, sx] of [[Fr.x0, -1], [Fr.x1, 1]]) g.ranndal([x, H, UT], apex, nf, [sx * SIN, COS, 0])
  for (const st of f.stolpe) stolpe(g, st, S)

  if (G) garage(g, f, G, rnd)
  if (K) {
    // Kupan: gavelvägg, två trekantiga sidor och eget sadeltak som går in i det stora
    const w = c.fasad, front = nr === 1 || nr === 50 ? vit : w, y0 = takhojd(K.zv) - 0.05, t = (K.nock - K.fot) / (K.mitt - K.x0), topp = (x: number) => K.fot + t * Math.min(x - K.x0, K.x1 - x) - 0.15
    g.vagg([[K.v0, y0, K.zv], [K.v1, y0, K.zv], [K.v1, topp(K.v1), K.zv], [K.mitt, topp(K.mitt), K.zv], [K.v0, topp(K.v0), K.zv]], NZ, front, { sockel: false, lakt: fin })
    for (const [x, n] of [[K.v0, NX], [K.v1, X]] as [number, V3][]) { g.vagg([[x, y0, K.zv], [x, topp(x) + 0.05, K.zv], [x, topp(x) + 0.05, bakfall(topp(x) + 0.05)]], n, w, { sockel: false }); g.knut(x, K.zv, n[0], -1, topp(x), 0.11, y0, c.foder) }
    g.sadel(K, 'z', 'kupa', { over: bak, glest: [true, true], gavel: [true, false], ranna: [null, null], soffit: 0.3 })
    g.lada([K.v0 - 0.15, 0, K.zv], X, Y, NZ, [0, K.v1 - K.v0 + 0.3, y0 - 0.02, y0 + 0.05, -0.02, 0.2], c.plat, [0, 0.5, 0.8, 0.5], 'z')
    const nb: V3 = [0, COS, -SIN], ap: V3 = [K.mitt, K.nock, bakfall(K.nock)], sk = Math.hypot(1, t)
    for (const [x, sx] of [[K.x0, -1], [K.x1, 1]]) g.ranndal([x, K.fot, bakfall(K.fot)], ap, nb, [(sx * t) / sk, 1 / sk, 0])
  }
  if (Bu) bakut(g, f, Bu)
  for (const t of f.T) tillbygge(g, f, t, rnd)

  // --- Vågräta lister ---
  for (const [var_, y0, y1, q] of f.band) {
    const cb = bandfarg(q), m = Math.max(0, (y1 - inre(0)) / TAN), a = -m, b = -DJ + m, xs = var_ === 'fri' ? [[B, 1]] : var_ === 'gar' ? [[0, -1]] : []
    for (const [x, r] of xs) g.list(r > 0 ? [x, 0, a] : [x, 0, b], r > 0 ? [x, 0, b] : [x, 0, a], [r, 0, 0], y0, y1, cb)
    if (var_ === 'sida' && G) g.list([G.xv, 0, G.zb], [G.xv, 0, G.stangt ? G.zf : Math.min(G.zf, G.zb + 5)], NX, y0, y1, cb)
    if (var_ === 'front') { const u = (y1 - fy(Fr.x0)) / TAN + Fr.x0 + 0.1; g.list([Math.max(gl, u), 0, gz], [Math.min(gh, 2 * xm - u), 0, gz], Z, y0, y1, cb) }
    if (var_ === 'runt') { const kant = [[0, U.d, U.b, U.d, 0, 1], [U.b, 0, B, 0, 0, 1], [B, 0, B, -DJ, 1, 0], [0, 0, 0, U.d, -1, 0], [U.b, U.d, U.b, 0, 1, 0]]; for (const [xa, za, xb, zb, nx, nz] of kant) for (const [p, q] of delar(f, [xa, 0, za], [xb, 0, zb], [nx, 0, nz], y0, y1)) g.list(p, q, [nx, 0, nz], y0, y1, cb) }
  }

  // --- Öppningar. Ungefär vart sjätte hus är nästan mörkt, i de andra lyser de flesta rummen ---
  const hemma = rnd() < 0.84, hallen = 0.35 + rnd() * 0.5, stil = dorrstil(nr), dfarg = fg.dorr ? malad(fg.dorr, nr + 400) : malad('#E9E8E2', nr + 400), portf = fg.port ? malad(fg.port, nr + 500) : malad('#ECEBE6', nr + 500)
  for (const o of f.op) {
    const r1 = rnd(), r2 = rnd(), gatan = o.vagg === 'utbygg-fram' || o.vagg === 'fram', ljus = hemma ? (r1 < (gatan ? 0.82 : 0.6) ? 0.42 + r2 * 0.58 : r1 < 0.92 ? 0.1 : 0) : r1 < 0.1 ? 0.5 : 0
    const rum: Rum = { ljus: o.p[1] < 0.95 && o.b < 0.45 ? hallen * (hemma ? 1 : 0.3) : ljus, gardin: o.b < 0.7 ? 0 : rnd() < 0.8 ? 0.3 + rnd() * 0.7 : 0, fro: rnd() }
    const karm = o.karm ? farg(o.karm) : vit, fo = o.foder ? malad(o.foder, nr + 200) : c.foder, bl = o.bleck?.startsWith('#') ? farg(o.bleck) : fg.bleck ? farg(fg.bleck) : ton(vit, 0.97)
    if (o.slag === 'port') port(g, o, { foder: c.foder, farg: o.farg ? malad(o.farg, nr + 500) : portf, karm: c.foder }, nr % 3 === 1 ? 'spar' : 'kassett')
    else if (o.slag === 'dorr') dorr(g, o, { ...rum, ljus: hallen * (hemma ? 1 : 0.25) }, { foder: c.foder, karm: ton(vit, 0.98), farg: o.vagg === 'fram' ? dfarg : o.farg ? malad(o.farg, nr) : portf, sockel: farg('#9a9890') }, o.vagg === 'fram' ? stil : 'slat', o.vagg === 'fram')
    else fonster(g, o, o.vagg === 'gavel-garage' && o.form ? { ...rum, ljus: 0 } : rum, { foder: fo, karm, bleck: bl, smyg: o.smyg ? farg(o.smyg) : karm })
  }

  // --- Stuprör, takdetaljer och smått ---
  const st = (tx: number, tz: number, x: number, z: number, d: V3, y = H - 0.06) => g.stupror([tx, y, tz], [x, 0, z], d)
  st(B - 0.13, UT + 0.01, B - 0.13, 0.052, [0, 0, 1]); st(Fr.x0 - 0.01, U.karnap ? 1.6 : U.d - 0.2, -0.052, U.karnap ? 1.6 : U.d - 0.2, NX)
  if (!Bu || Bu.v1 < B - 0.8) st(B - 0.13, -DJ - UT - 0.01, B - 0.13, -DJ - 0.052, NZ)
  if (G) st(G.x0 + 0.42, G.z1 + 0.01, G.xv + 0.12, G.zf + 0.052, Z, G.fot - 0.06)
  takdelar(g, f, rnd)
  detaljer(g, f, hemma)
  return Object.assign(l, { lakt: g.lakt })
}

/** Delar en vågrät list vid öppningarna på väggen. */
function delar(f: Form, a: V3, b: V3, n: V3, y0: number, y1: number): [V3, V3][] {
  const m = minus(b, a), L = Math.hypot(m[0], m[2]), e: V3 = [m[0] / L, 0, m[2] / L]
  let bit: [number, number][] = [[0, L]]
  for (const o of f.op) {
    const p = minus(o.p, a)
    if (o.n[0] * n[0] + o.n[2] * n[2] < 0.99 || Math.abs(p[0] * n[0] + p[2] * n[2]) > 0.06 || o.p[1] - 0.05 > y1 || o.p[1] + o.h + o.F < y0) continue
    const s = p[0] * e[0] + p[2] * e[2], w = o.b / 2 + Math.max(o.Fv, o.Fh)
    bit = bit.flatMap(([p0, p1]) => [[p0, Math.min(p1, s - w)], [Math.max(p0, s + w), p1]] as [number, number][]).filter(([p0, p1]) => p1 - p0 > 0.03)
  }
  return bit.map(([p, q]) => [plus(a, e, p), plus(a, e, q)])
}

const dorrstil = (nr: number): Dorrstil => (({ 50: 'halvrund', 10: 'slat', 56: 'slat', 7: 'rektangel', 16: 'rektangel', 60: 'halvrund', 58: 'spalter' }) as Record<number, Dorrstil>)[nr] ?? (['halvrund', 'rektangel', 'halvrund', 'spalter'] as Dorrstil[])[Math.floor(slump(nr * 17)() * 4)]

function stolpe(g: Bygge, s: Form['stolpe'][number], topp: number) {
  const c = farg(s.farg), w = 0.065, h = s.hog ? 0.3 : 0.16
  g.block([s.x - w, s.x + w, h, topp, s.z - w, s.z + w], c, 0.95, 0.5, 'yY')
  g.block([s.x - w - 0.02, s.x + w + 0.02, h, h + 0.07, s.z - w - 0.02, s.z + w + 0.02], c); g.block([s.x - w - 0.02, s.x + w + 0.02, topp - 0.09, topp, s.z - w - 0.02, s.z + w + 0.02], c)
  g.block([s.x - 0.12, s.x + 0.12, -0.4, h, s.z - 0.12, s.z + 0.12], farg(s.fot), 0.9, 0.9)
}

/** Nr 14: köket är en karnap med tre väggar och eget valmat tak under den släta gaveln. */
function karnap(g: Bygge, f: Form) {
  const c = g.f, y = 2.42, w: [number, number][] = [[0, 0], [0, 2.3], [0.7, 3], [3.5, 3], [4.2, 2.3], [4.2, 0]]
  for (let i = 0; i < 5; i++) { const [a, b] = [w[i], w[i + 1]], n = enhet([-(b[1] - a[1]), 0, b[0] - a[0]]); g.vagg([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], y, b[1]], [a[0], y, a[1]]], n, c.fasad, { takfot: 2.4, lakt: true }); if (i) g.lada([a[0], 0, a[1]], enhet([1, 0, a[0] < 2 ? 1 : -1]), Y, enhet([a[0] < 2 ? -1 : 1, 0, 1]), [-0.06, 0.06, 0.12, y, -0.05, 0.035], c.foder) }
  // Taket: ett fall mot gatan och ett över varje snett hörn, som möts i valmar och slutar mot gavelväggen
  const yf = 2.44, yt = 2.98, zt = f.F.zv + 0.03, L = Math.hypot(yt - yf, 3.25 - zt), W = Math.hypot(0.85, 0.85), val = (3.25 - zt) * Math.tan(Math.PI / 8), sn = (yt - yf) / L, cs = (3.25 - zt) / L
  const fall = (a: V3, b: V3, ut: V3, va: number, vb: number) => {
    const v: V3 = [-ut[0] * cs, sn, -ut[2] * cs], n: V3 = [ut[0] * sn, cs, ut[2] * sn], e = kryss(Y, ut), w = Math.hypot(b[0] - a[0], b[2] - a[2])
    g.tegel({ A: a, B: b, v, n, L, e, W: w, tan: sn / cs }, c.tak, { patina: 0.12, slut: (u) => Math.min(L, (u / va) * L, ((w - u) / vb) * L) })
    g.snoyta([a, b, plus(plus(b, e, -vb), v, L), plus(plus(a, e, va), v, L)].filter((p, i, q) => i === 0 || Math.hypot(...minus(p, q[i - 1])) > 0.05), n)
    g.lada(a, e, Y, ut, [-0.01, w + 0.01, -0.12, 0.012, -0.02, 0.012], c.vind)
  }
  const h: V3[] = [[-0.25, yf, 2.4], [0.6, yf, 3.25], [3.6, yf, 3.25], [4.45, yf, 2.4]], T0: V3 = [0.6 + val, yt, zt], T1: V3 = [3.6 - val, yt, zt], q = Math.SQRT1_2
  fall(h[0], h[1], [-q, 0, q], W - val, val); fall(h[1], h[2], Z, val, val); fall(h[2], h[3], [q, 0, q], val, W - val)
  for (const [a, t] of [[h[1], T0], [h[2], T1]]) { const d = enhet([t[0] - a[0], 0, t[2] - a[2]]); g.nock(plus(plus(a, enhet(minus(t, a)), 0.07), Y, 0.02), plus(t, Y, 0.02), kryss(Y, d), ton(c.tak, 1.02)) }
  // Plåt mot gavelväggen, slutet inklätt takfotsbräde och undersida
  for (const [a, b] of [[h[0], T0], [T0, T1], [T1, h[3]]]) { const v = enhet(minus(b, a)); g.lada([a[0], a[1], f.F.zv + 0.022], v, kryss(Z, v), Z, [0, Math.hypot(...minus([b[0], b[1], 0], [a[0], a[1], 0])), -0.02, 0.1, 0, 0.012], c.plat, [0, 0.35, 0.9, 0.45], 'z') }
  for (const [x, s] of [[-0.25, 1], [4.45, -1]]) g.block([Math.min(x, x + s * 0.27), Math.max(x, x + s * 0.27), yf - 0.12, yf + 0.01, 2.36, 2.39], c.vind)
  for (let i = 1; i < 4; i++) g.l.vagg.yta([h[i - 1], h[i], [w[i + 1][0], 0, w[i + 1][1]], [w[i][0], 0, w[i][1]]].map((p) => [p[0], yf - 0.11, p[2]] as V3), [0, -1, 0], X, Z, c.vind, [0, 0.3, 0.6, 0.6])
}

function garage(g: Bygge, f: Form, G: NonNullable<Form['G']>, rnd: () => number) {
  const c = g.f, t = (G.nock - G.fot) / (G.mitt - G.z0), tak = (z: number) => G.fot + t * Math.min(G.z1 - z, z - G.z0) - 0.155, hel = G.fot + 0.02, l = g.l.vagg, nr = f.nr
  g.sadel(G, 'x', 'garage', { glest: [true, false], gavel: [true, false], ranna: [[G.x0 + 0.04, nr === 52 ? 0 : -0.02], [G.x0 + 0.04, G.z1 > 1 ? -UT - 0.03 : f.F.x0 - 0.03]], soffit: 0.36 })
  const sida = (z0: number, z1: number, y = 0): V3[] => [[G.xv, y, z0], [G.xv, y, z1], [G.xv, tak(z1), z1], ...(z0 < G.mitt && z1 > G.mitt ? [[G.xv, tak(G.mitt), G.mitt] as V3] : []), [G.xv, tak(z0), z0]]
  const vagg = (z: number, n: V3, ao = 1) => g.vagg([[G.xv, 0, z], [0, 0, z], [0, hel, z], [G.xv, hel, z]], n, c.fasad, { takfot: G.fot, ao, lakt: g.fin })
  if (G.stangt) {
    g.vagg([[G.xv, 0, G.zf], [0, 0, G.zf], [0, hel, G.zf], [G.xv, hel, G.zf]], Z, c.fasad, { takfot: G.fot, lakt: true })
    g.vagg(sida(G.zb, G.zf), NX, c.fasad, { lakt: true }); vagg(G.zb, NZ)
    g.knut(G.xv, G.zf, -1, 1, 2.42); g.knut(G.xv, G.zb, -1, -1, 2.42)
    if (G.zb < -DJ - 0.3) g.vagg([[0, 0, G.zb], [0, 0, -DJ], [0, hel, -DJ], [0, hel, G.zb]], X, c.fasad)
    return
  }
  // Carport: förråd längst in, öppet framåt under taket, stolpar i framkant
  const zi = G.genom ? G.zb : G.forrad
  if (!G.genom) { g.vagg(sida(G.zb, zi), NX, c.fasad, { lakt: true }); vagg(G.zb, NZ); vagg(zi, Z, 0.62); g.knut(G.xv, G.zb, -1, -1, 2.42); g.knut(G.xv, zi, -1, 1, 2.3) }
  // Panelad gavelspets på en balk
  g.vagg(sida(zi, G.zf, 2.32), NX, c.fasad, { sockel: false, lakt: true }); l.yta(sida(zi, G.zf, 2.32).map((p) => plus(p, X, 0.06)), X, Z, Y, ton(c.fasad, 0.7), [0, 0.3, 0.5, 0.8])
  g.block([G.xv - 0.03, G.xv + 0.09, 2.22, 2.4, zi, G.zf], c.foder); g.block([G.xv, 0, 2.24, 2.5, G.zf - 0.07, G.zf + 0.03], c.foder, 0.9, 0.6, 'xX')
  if (G.genom) g.block([G.xv, 0, 2.24, 2.5, G.zb - 0.03, G.zb + 0.07], c.foder, 0.9, 0.6, 'xX')
  // Innertak
  l.yta([[G.xv, 2.46, zi], [0, 2.46, zi], [0, 2.46, G.zf], [G.xv, 2.46, G.zf]], [0, -1, 0], SPONT, Z, ton(c.vit, 0.85), [0.5, 0.3, 0.6, 0.6])
  const p = 0.055, stolp = (x: number, z: number, q = c.foder) => { g.block([x - p, x + p, 0.1, 2.24, z - p, z + p], q, 0.95, 0.55, 'yY'); g.block([x - 0.1, x + 0.1, -0.4, 0.12, z - 0.1, z + 0.1], c.sockel, 0.9, 0.9) }
  if (nr === 60) {
    // Panelskärm framtill och spjälpanel på långsidan i grågrön ram
    const gg = farg('#747A74'), v = c.fasad
    g.vagg([[G.xv, 0.1, G.zf], [-2.3, 0.1, G.zf], [-2.3, 2.24, G.zf], [G.xv, 2.24, G.zf]], Z, v, { sockel: false, lakt: true }); g.knut(G.xv, G.zf, -1, 1, 2.3, 0.12, 0.1, gg); g.block([-2.34, -2.24, 0.05, 2.24, G.zf - 0.06, G.zf + 0.04], gg)
    for (let z = -0.55; z > -2.85; z -= 0.155) g.block([G.xv - 0.012, G.xv + 0.012, 0.2, 2.05, z - 0.058, z + 0.058], v, 0.9)
    for (const y of [0.15, 2.05]) g.block([G.xv - 0.03, G.xv + 0.03, y, y + 0.1, -2.9, G.zf], gg); g.block([G.xv - 0.05, G.xv + 0.05, 0.05, 2.24, -2.95, -2.85], gg)
    return
  }
  stolp(G.xv + 0.03, G.zf - 0.03); if (G.zf - zi > 3.6) stolp(G.xv + 0.03, (G.zf + zi) / 2); if (G.genom) stolp(G.xv + 0.03, G.zb + 0.03)
  stolp(-0.09, G.zf - 0.03)
  if (nr === 34) g.lada([G.xv + 0.03, 1.55, G.zf - 0.03], enhet([0.7, 0.7, 0]), enhet([-0.7, 0.7, 0]), Z, [0, 0.98, -0.045, 0.045, -0.03, 0.03], c.foder)
  // En dörr in till förrådet
  if (!G.genom) { const x = -1.4 + rnd() * 0.4; g.block([x - 0.42, x + 0.42, 0.05, 2, zi, zi + 0.03], ton(c.fasad, 0.8), 0.6); g.block([x + 0.3, x + 0.36, 1, 1.03, zi + 0.03, zi + 0.07], ALU) }
}

/** Utbyggnaden på baksidan, med sadeltak in i huvudtaket eller pulpettak. */
function bakut(g: Bygge, f: Form, b: NonNullable<Form['Bu']>) {
  const c = g.f, w = b.vagg === 'vit' ? malad('#EFEFEA', f.nr + 9) : c.fasad, wv = b.vagg === 'vit' && f.nr === 56 ? c.fasad : w
  if (b.pulpet) {
    const yt = (z: number) => b.nock + ((b.fot - b.nock) * (z + DJ)) / (b.z0 + DJ) - 0.1
    g.vagg([[b.v0, 0, b.zv], [b.v1, 0, b.zv], [b.v1, yt(b.zv), b.zv], [b.v0, yt(b.zv), b.zv]], NZ, w, { takfot: 2.4, lakt: g.fin })
    for (const [x, n] of [[b.v0, NX], [b.v1, X]] as [number, V3][]) { g.vagg([[x, 0, b.zv], [x, 0, -DJ], [x, yt(-DJ), -DJ], [x, yt(b.zv), b.zv]], n, w, { lakt: g.fin }); g.knut(x, b.zv, n[0], -1, 2.3) }
    pulpet(g, b.x0, b.x1, -DJ - 0.02, b.z0, b.nock, b.fot, 'platt', farg('#4c5054'))
    return
  }
  const t0 = (b.nock - b.fot) / (b.mitt - b.x0), t1 = (b.nock - b.fot) / (b.x1 - b.mitt), topp = (x: number) => b.fot + Math.min(t0 * (x - b.x0), t1 * (b.x1 - x)) - 0.17, yl = topp(b.v0), yr = topp(b.v1)
  g.vagg([[b.v0, 0, b.zv], [b.v1, 0, b.zv], [b.v1, 2.5, b.zv], [b.v0, 2.5, b.zv]].map(([x, y, z]) => [x, y ? Math.min(2.5, x === b.v0 ? yl : yr) : 0, z] as V3), NZ, wv, { lakt: g.fin })
  g.vagg([[b.v0, Math.min(2.5, yl), b.zv], [b.v1, Math.min(2.5, yr), b.zv], [b.v1, yr, b.zv], [b.mitt, topp(b.mitt), b.zv], [b.v0, yl, b.zv]], NZ, w, { sockel: false, lakt: g.fin })
  for (const [x, n, y] of [[b.v0, NX, yl], [b.v1, X, yr]] as [number, V3, number][]) { g.vagg([[x, 0, b.zv], [x, 0, -DJ], [x, y + 0.04, -DJ], [x, y + 0.04, b.zv]], n, wv, { takfot: 2.4, lakt: g.fin }); g.knut(x, b.zv, n[0], -1, y) }
  g.sadel(b, 'z', 'bakut', { over: bak, glest: [true, true], gavel: [true, false], ranna: [[b.z0 + 0.04, -DJ - UT - 0.05], [b.z0 + 0.04, -DJ - UT - 0.05]], soffit: 0.4 })
  const ap: V3 = [b.mitt, b.nock, bakfall(b.nock)], nb: V3 = [0, COS, -SIN]
  g.ranndal([b.x0, b.fot, bakfall(b.fot)], ap, nb, enhet([-t0, 1, 0])); g.ranndal([b.x1, b.fot, bakfall(b.fot)], ap, nb, enhet([t1, 1, 0]))
}

/** Tak med ett enda svagt fall från husväggen (yn vid zn) ut mot trädgården (yf vid zf). */
function pulpet(g: Bygge, x0: number, x1: number, zn: number, zf: number, yn: number, yf: number, slag: Till['tak'], c: V3) {
  const L = Math.hypot(zn - zf, yn - yf), v: V3 = [0, (yn - yf) / L, (zn - zf) / L], n: V3 = [0, v[2], -v[1]], P = (x: number, q: number, h: number): V3 => plus(plus([x, yf, zf], v, q), n, h), l = g.l.vagg, vitt = g.f.vind, W = x1 - x0
  const F: Fall = { A: [x1, yf, zf], B: [x0, yf, zf], v, n, L, e: NX, W, tan: (yn - yf) / (zn - zf) }
  if (slag === 'tegel') g.tegel(F, c)
  else l.yta([P(x0, 0, 0), P(x1, 0, 0), P(x1, L, 0), P(x0, L, 0)], n, NX, v, c, slag === 'platt' ? [0, 0.3, 0.95, 0.9] : slag === 'glas' ? [0, 0.3, 0.95, 0.12] : [1, 0.3, 0.95, 0.42])
  l.yta([P(x0, 0, -0.07), P(x1, 0, -0.07), P(x1, L, -0.07), P(x0, L, -0.07)], neg(n), X, v, ton(vitt, 0.85), [0, 0.3, 0.6, 0.7])
  // Glastak bärs av synliga vita åsar, de andra har kantbeslag
  if (slag === 'glas') { const m = Math.max(2, Math.round(W / 0.85)); for (let i = 0; i <= m; i++) { const x = x0 + ((W - 0.06) * i) / m; g.lada(P(x, 0, 0), X, v, n, [0, 0.06, 0, L, -0.1, 0.03], vitt) } }
  const kant = slag === 'tegel' ? 0.06 : 0.035
  for (const x of [x0 - 0.02, x1 - 0.01]) g.lada(P(x, 0, 0), X, v, n, [0, 0.03, -0.02, L, -0.16, kant], vitt)
  g.lada(P(x0, 0, 0), X, v, n, [0, W, -0.03, 0, -0.16, slag === 'tegel' ? -0.03 : 0.02], vitt)
  g.hus.snotacke([x0, yf, zf], [x1, yf, zf], v, n, L, 0.1, [true, true])
  if (slag !== 'glas') g.ranna([x0 + 0.03, yf - 0.05, zf - 0.09], [x1 - 0.03, yf - 0.05, zf - 0.09], NZ)
}

/** Uterum, altantak, pergola och förråd. */
function tillbygge(g: Bygge, f: Form, t: Till, rnd: () => number) {
  const c = g.f, vitt = c.vit, w = 0.07, rum: Rum = { ljus: rnd() < 0.55 ? 0.4 : 0.06, gardin: 0, fro: rnd() }, x0 = t.x0 + (t.form === 'nockX' && t.x0 >= B ? 0 : 0.18), x1 = t.x1 - 0.18, zf = t.z0 + 0.25, ton_ = farg(t.ton ?? (t.tak === 'glas' ? '#8fa3aa' : '#dfe2e1'))
  const hojd = (z: number) => (t.form === 'pulpet' ? t.yn + ((t.yf - t.yn) * (t.z1 - z)) / (t.z1 - t.z0) : t.yn), post = (x: number, z: number, y: number, q = vitt) => { g.block([x - w / 2 - 0.01, x + w / 2 + 0.01, 0, y, z - w / 2 - 0.01, z + w / 2 + 0.01], q, 0.95, 0.55, 'yY'); g.block([x - 0.1, x + 0.1, -0.4, 0.05, z - 0.1, z + 0.1], c.sockel, 0.9, 0.9) }
  if (t.slag === 'pergola') {
    const zz = [t.z0 + 0.15, (t.z0 + t.z1) / 2, -14.75], xx = [t.x0 + 0.1, t.x1 - 0.1]
    for (const x of xx) { for (const z of zz) post(x, z, 2.3); g.block([x - 0.03, x + 0.03, 2.2, 2.38, t.z0 - 0.1, -14.6], vitt) }
    for (let z = t.z0 + 0.1; z < -14.6; z += 0.42) g.block([t.x0 - 0.12, t.x1 + 0.12, 2.38, 2.5, z - 0.022, z + 0.022], vitt)
    return
  }
  // Tak
  if (t.form === 'nockX') {
    g.sadel({ x0: t.x0, x1: t.x1, z0: t.z0, z1: t.z1, fot: t.yn, nock: t.nock, mitt: (t.z0 + t.z1) / 2 }, 'x', 'till', { gavel: [t.x0 < 0, t.x1 > B], ranna: [[t.x0 + 0.04, t.x1 - 0.04], [t.x0 + 0.04, t.x1 - 0.04]], soffit: 0.3 })
  } else if (t.form === 'nockZ') g.sadel({ x0: t.x0, x1: t.x1, z0: t.z0, z1: -DJ - (t.tak === 'tegel' ? 0 : 0.02), fot: t.yn, nock: t.nock, mitt: f.nr === 22 ? 4.9 : f.nr === 28 ? 2.9 : f.nr === 20 ? 3.1 : 3.6 }, 'z', 'till', { gavel: [true, false], ranna: [null, null], ...(t.tak === 'tegel' ? { c: farg(t.ton!, 0.8) } : { skiva: ton_ }), soffit: 0.2 })
  else if (t.form === 'platt') { // låg tillbyggnad på gaveln, taket faller utåt
    const F = (x: number, h: number): V3 => [x, t.yn + ((t.yf - t.yn) * (x - t.x0)) / (t.x1 - t.x0) + h, 0]
    g.l.vagg.yta([[...F(t.x0, 0)], [...F(t.x1, 0)], [...F(t.x1, 0)], [...F(t.x0, 0)]].map((p, i) => [p[0], p[1], i < 2 ? t.z0 : t.z1] as V3), [0.04, 1, 0], Z, X, ton_, [0, 0.3, 0.95, 0.85])
    for (const [a, b, z, n] of [[t.x0, t.x1, t.z1, 1], [t.x0, t.x1, t.z0, -1]]) g.block([a, b, t.yf - 0.12, t.yn + 0.02, z - 0.015 * n - 0.015, z + 0.015], c.vind); g.block([t.x1 - 0.02, t.x1 + 0.015, t.yf - 0.12, t.yf + 0.03, t.z0, t.z1], c.vind)
    g.hus.snotacke([t.x1, t.yf, t.z1], [t.x1, t.yf, t.z0], enhet([-(t.x1 - t.x0), t.yn - t.yf, 0]), enhet([0.04, 1, 0]), t.x1 - t.x0 - 0.1, 0.05, [true, true])
  } else if (t.tak === 'tegel') pulpet(g, t.x0, t.x1, t.z1, t.z0, t.yn + 0.05, t.yf, 'tegel', ton(c.tak, 0.97))
  else pulpet(g, t.x0, t.x1, t.z1, t.z0, t.yn, t.yf, t.tak, ton_)

  if (t.slag === 'uterum') {
    if (t.form === 'nockX') { // nr 7: glas mot gatan och i hela gaveln, tät bakvägg
      const zg = t.z1 - 0.35, zb = t.z0 + 0.35, xg = t.x1 - 0.4, tp = t.yn + (0.35 * (t.nock - t.yn) * 2) / (t.z1 - t.z0) - 0.12
      glasvagg(g, [x0, 0, zg], [xg, 0, zg], tp, tp, 0, vitt, rum); glasvagg(g, [xg, 0, zg], [xg, 0, zb], tp, tp, 0, vitt, rum, { spets: t.nock - 0.2 }); g.vagg([[x0, 0, zb], [xg, 0, zb], [xg, tp, zb], [x0, tp, zb]], NZ, c.fasad)
      return
    }
    const yf = hojd(zf) - 0.09, yn = hojd(t.z1) - 0.09, s = t.snett ?? 0
    if (s) { glasvagg(g, [x1, 0, zf], [x0 + s, 0, zf], yf, yf, t.brost, vitt, rum); glasvagg(g, [x0 + s, 0, zf], [x0, 0, zf + s], yf, hojd(zf + s) - 0.09, t.brost, vitt, rum); glasvagg(g, [x0, 0, zf + s], [x0, 0, t.z1], hojd(zf + s) - 0.09, yn, t.brost, vitt, rum) }
    else {
      const spets = t.form === 'nockZ' ? t.nock - 0.17 : undefined
      glasvagg(g, [x1, 0, zf], [x0, 0, zf], yf, yf, t.brost, vitt, rum, { spets }); glasvagg(g, [x0, 0, zf], [x0, 0, t.z1], yf, yn, t.brost, vitt, rum)
    }
    if (t.tatNorr) g.vagg([[x1, 0, t.z1], [x1, 0, zf], [x1, yf, zf], [x1, yn, t.z1]], X, c.fasad); else glasvagg(g, [x1, 0, t.z1], [x1, 0, zf], yn, yf, t.brost, vitt, rum)
    return
  }
  if (t.slag === 'förråd') {
    const vagg = f.nr === 16 ? ton(c.fasad, 0.8) : c.fasad, a = t.x0 >= B ? t.x0 : t.x0 + 0.2, b = t.x1 >= 0 && t.x1 < 1 ? Math.min(0, t.x1) : t.x1 - (t.x0 >= B ? 0.3 : 0.15), z0 = t.z0 + 0.25, z1 = t.x0 >= B ? t.z1 - 0.25 : Math.min(t.z1, -DJ + (f.nr === 52 ? 0 : 0.02)), y = (z: number) => (t.form === 'nockX' ? t.yn - 0.05 : hojd(z) - 0.12)
    if (f.nr === 52 && t.form === 'nockX') { const zt = [t.z0 + 0.25, t.z1], m = (t.z0 + t.z1) / 2; g.vagg([[a, 0, zt[0]], [a, 0, zt[1]], [a, t.yn, zt[1]], [a, t.nock - 0.2, m], [a, t.yn, zt[0]]], NX, c.fasad, { lakt: g.fin }); g.vagg([[a, 0, zt[0]], [0, 0, zt[0]], [0, t.yn, zt[0]], [a, t.yn, zt[0]]], NZ, c.fasad, { lakt: g.fin }); return }
    g.vagg([[a, 0, z0], [b, 0, z0], [b, y(z0), z0], [a, y(z0), z0]], NZ, vagg, { lakt: g.fin })
    g.vagg([[a, 0, z0], [a, 0, z1], [a, y(z1), z1], [a, y(z0), z0]], NX, vagg, { hal: false }); g.vagg([[b, 0, z0], [b, 0, z1], [b, y(z1), z1], [b, y(z0), z0]], X, vagg, { lakt: t.x0 >= B })
    if (t.x0 >= B) { g.vagg([[a, 0, z1], [b, 0, z1], [b, y(z1), z1], [a, y(z1), z1]], Z, vagg, { lakt: true }); g.knut(b, z1, 1, 1, y(z1)) }
    g.knut(b, z0, 1, -1, y(z0)); if (t.x0 < B) g.knut(a, z0, -1, -1, y(z0))
    if (f.nr === 16) g.block([-2.9, -2.05, 0.05, 2, z0 - 0.04, z0], vitt, 0.9)
    return
  }
  // Altantak: stolpar och bärlina i ytterkant
  const y = hojd(zf) - 0.1, ant = Math.max(2, Math.ceil((x1 - x0) / 3) + 1)
  if (t.z0 > -DJ - 0.3) return
  g.block([x0 - 0.05, x1 + 0.05, y - 0.16, y, zf - 0.03, zf + 0.03], vitt)
  for (let i = 0; i < ant; i++) post(x0 + 0.05 + ((x1 - x0 - 0.1) * i) / (ant - 1), zf, y - 0.14)
}

/** Takfönster, huvar, rör, skorsten, solceller och snörasskydd. */
function takdelar(g: Bygge, f: Form, rnd: () => number) {
  const { l } = g
  for (const tf of f.h.tak.takfonster ?? []) {
    const t = g.fall.huvud[tf.sida === 'gata' ? 1 : 0], p = g.pa(t, tf.X, tf.Z), antal = tf.antal ?? 1, b = 0.78, h = 1.18, W = antal * b + (antal - 1) * 0.1, e = t.e, { v, n } = t, D: V4 = [0, 0.5, 0.95, 0.66], grå = farg('#3d4145')
    g.lada(p, e, v, n, [-W / 2 - 0.07, W / 2 + 0.07, -h / 2 - 0.12, h / 2 + 0.08, 0, 0.05], ton(grå, 0.8), D, 'z') // plåtinklädnad mot pannorna
    for (let i = 0; i < antal; i++) {
      const u = -W / 2 + b / 2 + i * (b + 0.1), L = (a: number, q: number, s: number, w: number) => g.lada(p, e, v, n, [u + a, u + q, s, w, 0.04, 0.095], grå, D, 'z')
      L(-b / 2, -b / 2 + 0.07, -h / 2, h / 2); L(b / 2 - 0.07, b / 2, -h / 2, h / 2); L(-b / 2 + 0.07, b / 2 - 0.07, -h / 2, -h / 2 + 0.09); L(-b / 2 + 0.07, b / 2 - 0.07, h / 2 - 0.11, h / 2)
      const i0 = l.glas.p.length / 3, r = rnd(), ljus = rnd() < 0.5 ? 0.6 : 0, gb = b - 0.14, gh = h - 0.2
      for (const [x, y] of [[0, 0], [gb, 0], [gb, gh], [0, gh]]) l.glas.horn(plus(plus(plus(p, e, u - gb / 2 + x), v, -h / 2 + 0.09 + y), n, 0.078), n, x, y, [ljus, 0, r], [gb, gh, r, 0])
      l.glas.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
    }
  }
  const front = (x: number, z: number): Fall | undefined => (z > 0 ? g.fallet('frontespis', x, z) : g.fallet('huvud', x, z))
  for (const [x, z] of f.huvar) { const zz = Math.max(-1.6, z), t = z < -5.2 ? g.fall.huvud[0] : g.fall.huvud[1], fy = f.F.fot + TAN * Math.min(x - f.F.x0, f.F.x1 - x), zu = z < -5.2 ? z : Math.min(zz, UT - (fy - H) / TAN - 0.18); g.plat((n) => ventilhuv(n, g.pa(t, x, zu), [0, 0, -Math.sign(t.n[2])], X, TAN, HUV), 0.7) }
  for (const [x, z] of f.ror) { const t = front(x, z); if (t) g.plat((n) => avluftning(n, g.pa(t, x, z), t.n, farg('#6b332d')), 0.7) }
  for (const s of f.skorsten) {
    // Fyrkantig plåtskorsten: slät låda med falsar, krage i taket och huv
    const y0 = takhojd(s.z) - 0.4, b = 0.31, d = 0.25, k = farg('#232426')
    g.block([s.x - b, s.x + b, y0, s.topp - 0.1, s.z - d, s.z + d], k, 0.95, 0.42)
    for (const y of [s.topp - 0.75, s.topp - 1.5]) if (y > y0 + 0.3) g.block([s.x - b - 0.006, s.x + b + 0.006, y, y + 0.02, s.z - d - 0.006, s.z + d + 0.006], ton(k, 1.5), 0.95, 0.4, '')
    const t = s.z > -DJ / 2 ? g.fall.huvud[1] : g.fall.huvud[0]; g.lada(g.pa(t, s.x, s.z), t.e, t.v, t.n, [-b - 0.14, b + 0.14, -d - 0.32, d + 0.22, -0.02, 0.05], ton(k, 1.4), [0, 0.6, 0.9, 0.5], 'z')
    if (s.rund) { const P = (i: number, z: number): V3 => { const a = (i / 6) * Math.PI; return [s.x + Math.cos(a) * (b + 0.03), s.topp - 0.12 + Math.sin(a) * 0.2, z] }; for (let i = 0; i < 6; i++) l.vagg.yta([P(i, s.z - d - 0.03), P(i + 1, s.z - d - 0.03), P(i + 1, s.z + d + 0.03), P(i, s.z + d + 0.03)], enhet([Math.cos(((i + 0.5) / 6) * Math.PI), Math.sin(((i + 0.5) / 6) * Math.PI), 0]), Z, X, k, [0, 0.9, 0.95, 0.4]); for (const q of [-1, 1]) l.vagg.yta(Array.from({ length: 7 }, (_, i) => P(i, s.z + q * (d + 0.03))), [0, 0, q], X, Y, ton(k, 0.7), [0, 0.9, 0.9, 0.5]) }
    else { g.block([s.x - b + 0.07, s.x + b - 0.07, s.topp - 0.1, s.topp + 0.02, s.z - d + 0.07, s.z + d - 0.07], farg('#0c0c0d'), 0.4, 0.8); g.block([s.x - b - 0.05, s.x + b + 0.05, s.topp + 0.02, s.topp + 0.07, s.z - d - 0.05, s.z + d + 0.05], k, 0.95, 0.42, '') }
  }
  for (const s of f.h.tak.solceller ?? []) {
    if (s.X0 === undefined || s.Z0 === undefined) continue
    const xs = [s.X0, s.X1!].sort((a, b) => a - b), zs = [s.Z0, s.Z1!].sort((a, b) => a - b), t = g.fallet(s.sida === 'gata' || s.sida === 'bak' || !s.sida ? 'huvud' : s.sida, (xs[0] + xs[1]) / 2, (zs[0] + zs[1]) / 2)
    if (!t) continue
    const P0 = g.pa(t, xs[0], zs[0]), proj = (p: V3) => { const m = minus(p, t.A); return [m[0] * t.e[0] + m[1] * t.e[1] + m[2] * t.e[2], m[0] * t.v[0] + m[1] * t.v[1] + m[2] * t.v[2]] }, a = proj(P0), b = proj(g.pa(t, xs[1], zs[1])), u0 = Math.min(a[0], b[0]), u1 = Math.max(a[0], b[0]), v0 = Math.min(a[1], b[1]), v1 = Math.max(a[1], b[1])
    // Moduler om 1,05 x 1,75 m, stående eller liggande efter vad som får plats jämnast
    const fel = (w: number, h: number) => Math.abs((u1 - u0) / w - Math.round((u1 - u0) / w)) + Math.abs((v1 - v0) / h - Math.round((v1 - v0) / h)), [mw, mh] = fel(1.05, 1.75) <= fel(1.75, 1.05) ? [1.05, 1.75] : [1.75, 1.05], ku = Math.max(1, Math.round((u1 - u0) / mw)), kv = Math.max(1, Math.round((v1 - v0) / mh)), w = (u1 - u0) / ku, h = (v1 - v0) / kv
    for (let i = 0; i < ku; i++) for (let j = 0; j < kv; j++) {
      const o = plus(plus(t.A, t.e, u0 + i * w), t.v, v0 + j * h), q = l.glas, i0 = q.p.length / 3
      g.lada(o, t.e, t.v, t.n, [0.01, w - 0.01, 0.01, h - 0.01, 0.07, 0.115], farg('#17181b'), [0, 0.6, 0.9, 0.35], 'z')
      for (const [x, y] of [[0.025, 0.025], [w - 0.025, 0.025], [w - 0.025, h - 0.025], [0.025, h - 0.025]]) q.horn(plus(plus(plus(o, t.e, x), t.v, y), t.n, 0.117), t.n, x, y, [0, 0, 0.5], [w, h, 0.3, MORK])
      q.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
    }
  }
  if (f.nr === 7) { // snörasskydd: galler på krokar längs takfoten mot gatan
    const t = g.fall.huvud[1], a = f.F.x1 + Q + 0.6, b = B + Q * 2 - 0.4, P = (u: number, h: number): V3 => plus(plus(plus(t.A, t.e, u), t.v, 1.1), t.n, h), k = farg('#6d3a33'), D: V4 = [0, 0.4, 0.95, 0.5]
    for (const y of [0.09, 0.15, 0.21]) l.vagg.ror([P(a, y), P(b, y)], 0.011, 4, k, D)
    for (let u = a + 0.1; u < b; u += 0.9) g.lada(P(u, 0), t.e, t.v, t.n, [-0.015, 0.015, -0.02, 0.02, 0, 0.23], k, D, 'z')
  }
}

/** Husnummer, vägglampor och det som bara ett hus har. Siffrorna sitter så långt från dörren att stolpen inte skymmer dem i husets vy. */
function detaljer(g: Bygge, f: Form, hemma: boolean) {
  const nr = f.nr, c = g.f, { l } = g, spegel = f.h.plats.s < 0, sido = f.op.find((o) => o.vagg === 'fram' && o.slag !== 'dorr' && o.b < 0.6), nx = Math.max(6.5, (sido ? sido.p[0] + sido.b / 2 + sido.Fh : 0) + 0.26), ljus = ljushet(c.fasad)
  // Framför lampans sken på väggen (0,045), annars bleknar siffrorna när den lyser
  siffror(g, String(nr), [nx, 1.58, 0.055], 0.17, ljus > 0.25 ? farg('#17191b') : farg('#e8e7e2'), spegel)
  // Lampan vid dörren: sockel, arm och glas under en skärm
  const vagglampa = (p: V3, n: V3, styrka: number, stor = 1.5) => {
    const e = kryss(Y, n), D: V4 = [0, 0.25, 0.95, 0.4], k = nr % 2 ? SVART : farg('#9da1a2')
    l.vagg.lada(p, e, Y, n, [-0.04, 0.04, -0.05, 0.08, 0.02, 0.045], k, D); l.vagg.lada(p, e, Y, n, [-0.012, 0.012, 0.045, 0.07, 0.04, 0.12], k, D)
    l.vagg.svarv(plus(p, n, 0.12), [[0.02, -0.11], [0.045, -0.1], [0.05, 0.03]], 8, farg('#f1ead8'), [0, 0.25, 0.95, 0.35]); l.vagg.svarv(plus(p, n, 0.12), [[0.075, 0.025], [0.07, 0.045], [0.02, 0.085], [0, 0.09]], 8, k, D)
    if (styrka) { lampa(l, plus(plus(p, n, 0.2), Y, -0.04), 0.045, VARM, 0); sken(l, plus(plus(p, n, 0.045), Y, -0.15), n, stor, stor * 1.15, g.hus.belyst(0.32 * styrka), 0); sken(l, plus([p[0], 0.05, p[2]], n, 0.9), Y, 1.3, 1.1, farg('#8a7a5e', 0.35 * styrka), 0) }
  }
  vagglampa([nx, 1.9, 0], Z, hemma ? 1 : 0.7)
  if (f.G && nr !== 60 && nr !== 20) { const po = f.op.find((o) => o.vagg === 'garage-fram' && o.slag === 'port'); if (f.G.stangt && po) { const x = Math.min(-0.4, po.p[0] + po.b / 2 + 0.4); if (x < -0.2 && !f.op.some((o) => o.vagg === 'garage-fram' && o.slag === 'dorr' && Math.abs(o.p[0] - x) < 0.7)) vagglampa([Math.max(x, po.p[0] + po.b / 2 + 0.22), 2.02, f.G.zf], Z, nr % 3 ? 0.8 : 0) } }
  const D: V4 = [0, 0.3, 0.9, 0.5]
  if (nr === 56) { // koboltblå list över köksfönstret och ljus rand längst ner
    g.block([1.1, 3.5, 2.27, 2.37, f.U.d, f.U.d + 0.05], farg('#23307F'))
    g.block([0, f.U.b, 0.15, 0.25, f.U.d, f.U.d + 0.04], farg('#c9cac8'))
  }
  if (nr === 20) g.block([0, f.U.b, 0.12, 0.22, f.U.d, f.U.d + 0.04], c.vit)
  if (nr === 10) g.block([0.35, 3.9, 2.24, 2.38, f.U.d, f.U.d + 0.16], farg('#2a2b2d'))
  if (nr === 16) { // halvmåneformad prydnad högt på gaveln
    const p: V3 = [B, 5.8, -5.7], pk: V3[] = []
    for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + (i / 12) * Math.PI; pk.push([B + 0.04, p[1] + Math.sin(a) * 0.3, p[2] - Math.cos(a) * 0.3]) }
    for (let i = 0; i < 12; i++) { const a = pk[i], b = pk[i + 1], u = (q: V3): V3 => [q[0], p[1] + (q[1] - p[1]) * 0.98, p[2] - Math.cos(Math.asin(Math.max(-1, Math.min(1, (q[1] - p[1]) / 0.3)))) * 0.14]; l.vagg.yta([a, b, u(b), u(a)], X, Z, Y, SVART, D) }
  }
  if (nr === 20) g.plat((n) => parabol(n, [B, 2.6, -1.7], X, farg('#c9cac8')))
  // Vita parabolantenner på gavlarna mot söder (foto 1 och 2)
  if (nr === 60) g.plat((n) => parabol(n, [B, 3.3, -9.1], X, farg('#dcddda')))
  if (nr === 62) g.plat((n) => parabol(n, [0, 4.55, -7], NX, farg('#dcddda')))
  if (nr === 60) { // randig fönstermarkis på gaveln: den ena utfälld, den andra inrullad (foto 3)
    const vit = farg('#e9e9e4'), gra = farg('#8d968f'), topp = 4.86, ut = 0.52, ned = 4.42
    for (const [z, fram] of [[-6.15, 1], [-4.35, 0]]) {
      const b = 0.66
      g.block([B + 0.04, B + 0.13, topp - 0.03, topp + 0.06, z - b, z + b], vit, 0.95, 0.5, '')
      if (!fram) continue
      for (let i = 0; i < 11; i++) {
        const z0 = z - b + 0.03 + ((2 * b - 0.06) * i) / 11, z1 = z - b + 0.03 + ((2 * b - 0.06) * (i + 1)) / 11, k = i % 2 ? gra : vit, n = enhet([topp - ned, ut, 0]), d: V4 = [0, 0.55, 0.95, 0.85]
        const A = (q: number): V3 => [B + 0.12, topp, q], E = (q: number): V3 => [B + 0.12 + ut, ned, q], V = (q: number): V3 => [B + 0.12 + ut, ned - 0.13, q]
        l.vagg.yta([A(z0), A(z1), E(z1), E(z0)], n, Z, Y, k, d); l.vagg.yta([A(z0), A(z1), E(z1), E(z0)].map((p) => plus(p, n, -0.006)), neg(n), Z, Y, ton(k, 0.8), [0, 0.55, 0.6, 0.85])
        l.vagg.yta([E(z0), E(z1), V(z1), V(z0)], X, Z, Y, k, d); l.vagg.yta([E(z0), E(z1), V(z1), V(z0)].map((p) => plus(p, X, -0.006)), NX, Z, Y, ton(k, 0.8), [0, 0.55, 0.7, 0.85])
      }
      for (const q of [z - b + 0.05, z + b - 0.05]) l.vagg.ror([[B + 0.03, 4.3, q], [B + 0.12 + ut, ned, q]], 0.012, 5, vit, D)
    }
  }
}

/** Husnummer som platta siffror strax utanför panelen. Speglade hus får dem omvända, så att de läses rätt i världen. */
function siffror(g: Bygge, text: string, p: V3, h: number, c: V3, spegel: boolean) {
  const bg = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 9): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] })
  const S1: Record<string, [number, number][][]> = {
    0: [bg(0.3, 0.5, 0.25, 0.46, 0, 360, 16)], 1: [[[0.1, 0.76], [0.34, 0.97], [0.34, 0.03]]], 2: [[...bg(0.3, 0.7, 0.25, 0.26, 165, -30), [0.05, 0.04], [0.58, 0.04]]], 3: [[...bg(0.28, 0.74, 0.23, 0.22, 150, -80, 8), ...bg(0.28, 0.28, 0.27, 0.24, 80, -150)]],
    4: [[[0.45, 0.03], [0.45, 0.97], [0.03, 0.3], [0.6, 0.3]]], 5: [[[0.53, 0.96], [0.14, 0.96], [0.09, 0.55], ...bg(0.29, 0.33, 0.26, 0.29, 125, -150)]], 6: [[...bg(0.54, 0.42, 0.49, 0.54, 88, 178, 6), ...bg(0.3, 0.31, 0.25, 0.27, 180, -180, 14)]], 7: [[[0.04, 0.96], [0.57, 0.96], [0.22, 0.03]]],
    8: [bg(0.3, 0.74, 0.21, 0.22, -90, 270, 12), bg(0.3, 0.27, 0.26, 0.23, 90, 450, 14)], 9: [[...bg(0.3, 0.69, 0.25, 0.27, 0, 360, 14), ...bg(0.06, 0.58, 0.49, 0.54, 0, -90, 6)]]
  }
  const b = 0.0125, sp = spegel ? -1 : 1
  ;[...text].forEach((t, k) => {
    const ox = (k - (text.length - 1) / 2) * h * 0.82
    for (const linje of S1[t]) for (let i = 0; i < linje.length - 1; i++) {
      const q = ([x, y]: [number, number]): [number, number] => [ox + (x - 0.3) * h, (y - 0.5) * h], [x0, y0] = q(linje[i]), [x1, y1] = q(linje[i + 1]), L = Math.hypot(x1 - x0, y1 - y0) || 1, dx = ((x1 - x0) / L) * b, dy = ((y1 - y0) / L) * b, P = (x: number, y: number): V3 => [p[0] + x * sp, p[1] + y, p[2]]
      g.l.vagg.yta([P(x0 - dx * 0.6 - dy, y0 - dy * 0.6 + dx), P(x1 + dx * 0.6 - dy, y1 + dy * 0.6 + dx), P(x1 + dx * 0.6 + dy, y1 + dy * 0.6 - dx), P(x0 - dx * 0.6 + dy, y0 - dy * 0.6 - dx)], Z, X, Y, c, [0, 0.2, 1, 0.4])
    }
  })
}
