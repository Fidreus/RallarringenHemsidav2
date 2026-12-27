/**
 * Ritar ett hus runt om i en av tre former: 0 = långt bort (väggar, tak och platta fönster), 1 = mellan (dessutom takkanter, nock,
 * skorsten, balkonger och snö), 2 = nära (riktiga fönster med foder och karm, skärmtak, hängrännor, stuprör och räcken med spjälor).
 */
import { farg, kryss, ton, type V3, type V4 } from '../hus/geo'
import { BETONG, Lager, MJOLK, RUM, STAKE, STJARNA, SVART } from '../grannar/enkelhus'
import { Rit, type Kulor, type Platar } from '../gata/husB/bygg'
import { takkanter } from '../gata/husB/fasten'
import { ryms, takY, type Husform, type Vagg } from '../gata/husB/form'
import { malat } from '../gata/husB/hus'
import { hojd } from '../gata/hojd'
import { slump } from '../slump'
import { fro, type Oppning } from './husform'
import { uterumRuta, type Sida, type Trakthus } from './husdata'

export type Niva = 0 | 1 | 2
const Y: V3 = [0, 1, 0], neg = (a: V3): V3 => [-a[0], -a[1], -a[2]]

/** Takpannor, liggande eller stående panel, eller slätt. */
const TEGEL = new Set(['villaLang', 'villaGavel', 'parhus', 'loftgang', 'radhus', 'vitVilla', 'plommon', 'gronVilla', 'villaNorr', 'carport', 'dubbelgarage', 'bod', 'tegel', 'gulvit', 'falu', 'villa', 'langa'])
const LIGGANDE = new Set(['villaLang', 'villaGavel', 'parhus', 'radhus', 'plommon', 'gronVilla', 'forrad'])
const SLAT = new Set(['loftgang', 'loftgangHog', 'gulvit', 'hoghus', 'lamell', 'affar', 'tegel'])
const DORRAR = ['#e9e8e3', '#6c2620', '#2c3f4c', '#4a3226', '#d8d4c8', '#5d6d63']

function kulorer(h: Trakthus, r: () => number): Kulor {
  const t = h.typ, vit = malat(t === 'loftgang' ? '#dcdfde' : t === 'gulvit' ? '#e8e4d8' : '#efeee9'), fasad = malat(h.fasad)
  const foder = t !== 'loftgang' && Math.min(...farg(h.fasad)) > 0.85 && !LIGGANDE.has(t) ? farg('#c9c9c4') : vit
  const bage = t === 'villaLang' || t === 'villaGavel' || t === 'parhus' || t === 'affar' ? farg('#3d4044') : foder
  const dorr = t === 'radhus' || t === 'loftgang' ? '#e9e8e3' : t === 'svartRadhus' ? ['#c39a2e', '#8d2a22', '#cfccc3'][Math.floor(r() * 3)] : t === 'carport' || t === 'dubbelgarage' ? '#3a3d40' : DORRAR[Math.floor(r() * DORRAR.length)]
  return { fasad, foder, vind: vit, kapa: vit, sockel: BETONG, tak: farg(h.tak, TEGEL.has(h.typ) ? 0.82 + r() * 0.12 : 0.92 + r() * 0.14), ranna: t === 'svartRadhus' || t === 'hoghus' ? farg('#8d9194') : vit, stolpe: vit, dorr: malat(dorr), port: malat(t === 'svartRadhus' || t === 'garage' ? '#8b8f91' : '#eceae5'), bage }
}

/** Ett hus i en form. `golv` är husets golvhöjd i världen. */
export function byggHusform(h: Trakthus, f: Husform, opp: Oppning[], golv: number, niva: Niva): Lager {
  const l = new Lager(), r = slump(fro(h) + 3), k = kulorer(h, r), rit = new Rit(l, f.ram, golv, niva === 2 ? 1 : 0, k, fro(h) % 90001)
  rit.lakt = rit.kupor = 'inga'
  const enkel = niva === 0, fin = niva === 2, x = rit.l
  const panel = SLAT.has(h.typ) ? 0 : LIGGANDE.has(h.typ) ? 0.5 : 1
  for (const v of f.vaggar) {
    const d = f.delar[v.del], gavel = d.slag === 'sadel' && (v.sida[0] === 'x') === (d.langs === 'x'), egen = h.delar[v.del].fasad
    rit.panelyta(rit.vaggram(v), v.bitar, egen ? malat(egen) : k.fasad, { takfot: gavel ? undefined : d.fot - 0.1, panel })
  }
  const plat: Platar = {}
  h.delar.forEach((d, i) => { if (d.takfarg) plat[i] = { c: farg(d.takfarg) }; else if (d.slag === 'platt' || !TEGEL.has(h.typ)) plat[i] = { c: k.tak } })
  rit.tak(f, plat)

  // ---- Takkanter, knutar, nock och skorsten ----
  if (fin) { rit.kanter(f, plat); rit.stupror(f, h.typ === 'carport' || h.typ === 'bod' || h.typ === 'forrad' ? 0 : 4) }
  else if (!enkel) for (const e of takkanter(f)) {
    const n: V3 = [e.n[0], 0, e.n[1]], q = (p: [number, number], y: number) => rit.W([p[0] + n[0] * 0.02, y, p[1] + n[2] * 0.02]), N = rit.D(n)
    x.vagg.yta([q(e.a, e.ya - 0.22), q(e.b, e.yb - 0.22), q(e.b, e.yb + 0.03), q(e.a, e.ya + 0.03)], N, kryss(Y, N), Y, k.vind, [0, 0.4, 0.92, 0.55])
  }
  if (!enkel && h.typ !== 'hoghus' && h.typ !== 'affar') rit.knutar(f)
  if (!enkel) { rit.nockar(f, plat); skorstenar(rit, h, f) }

  // ---- Öppningar ----
  for (const o of opp) oppning(rit, h, o, niva, k, r)
  for (const fack of f.fack) if (!enkel) rit.fack(f, fack, 0.12)

  if (h.typ === 'loftgang') loftgang(rit, f, niva)
  else if (h.typ === 'loftgangHog') loftgangar(rit, h, f, niva)
  else if (h.typ === 'hoghus') inglasat(rit, h, f, niva, r)
  if (h.typ === 'villaLang') balkong(rit, f, 'z0', niva)
  else if (h.typ === 'villaGavel') balkong(rit, f, 'z1', niva)
  else if (h.typ === 'plommon') balkong(rit, f, 'z1', niva)
  if (h.accent) trapphus(rit, h, f, niva)
  if (h.typ === 'affar' && !enkel) sarg(rit, f)
  if (h.uterum) uterum(rit, h, niva, r)
  if (h.sol) solceller(rit, h, f, niva)
  if (!enkel) rit.snotak(f)
  rit.klar()
  return l
}

/** En låda mot en vägg: u längs väggen i husets ram, ut = avstånd från väggen. */
function lada(rit: Rit, v: Vagg, u0: number, u1: number, y0: number, y1: number, ut0: number, ut1: number, c: V3, utan = '') {
  const s = v.sida[1] === '1' ? 1 : -1, [m0, m1] = [v.k + s * ut0, v.k + s * ut1].sort((a, b) => a - b)
  rit.block(v.sida[0] === 'z' ? [u0, u1, y0, y1, m0, m1] : [m0, m1, y0, y1, u0, u1], c, [0, 0.45, 0.93, 0.6], utan)
}

function skorstenar(rit: Rit, h: Trakthus, f: Husform) {
  const t = h.typ, d = f.delar[0], bred = d.langs === 'x', L = bred ? d.r.x1 - d.r.x0 : d.r.z1 - d.r.z0, mx = (d.r.x0 + d.r.x1) / 2, mz = (d.r.z0 + d.r.z1) / 2
  const rad = t === 'villaLang' || t === 'parhus' ? [-0.18] : t === 'villaGavel' ? [-0.3] : t === 'loftgang' ? [-0.34, -0.12, 0.12, 0.34] : t === 'radhus' ? [-0.32, 0, 0.32] : t === 'villa' || t === 'falu' || t === 'vitVilla' ? [0.15] : t === 'hoghus' || t === 'lamell' || t === 'gulvit' ? [-0.25, 0.25] : []
  for (const e of rad) {
    // Loftgångshusens huvar står på det långa fallet mot loftgången, de andra vid nocken
    const tvars = t === 'loftgang' ? 1.5 : 0.25, X = bred ? mx + e * L : mx + tvars, Z = bred ? mz + tvars : mz + e * L, y = takY(d, X, Z), s = t === 'hoghus' ? 0.6 : 0.27
    const topp = Math.max(y + 0.5, t === 'loftgang' ? y + 0.7 : d.nock + 0.45), c = t === 'villa' || t === 'falu' ? farg('#7c4437') : farg('#d6d8d6')
    rit.block([X - s, X + s, y - 0.15, topp, Z - s, Z + s], c)
    rit.block([X - s - 0.06, X + s + 0.06, topp, topp + 0.07, Z - s - 0.06, Z + s + 0.06], ton(c, 0.7), [0, 0.6, 0.9, 0.5], '')
  }
}

/** Ett fönster, en dörr eller en port utanpå väggen. */
function oppning(rit: Rit, h: Trakthus, o: Oppning, niva: Niva, k: Kulor, r: () => number) {
  const w = rit.vaggram(o.v), v = rit.l.vagg, g = rit.l.glas, { y, b, h: hh } = o
  const P = (a: number, e: number, ut: number) => w.P(o.s + a * w.h, e, ut), D: V4 = [0, Math.min(1, y / 8 + 0.1), 0.95, 0.5]
  const q = (a0: number, a1: number, y0: number, y1: number, ut: number, c: V3, d = D) => v.yta([P(a0, y0, ut), P(a1, y0, ut), P(a1, y1, ut), P(a0, y1, ut)], w.N, w.R, Y, c, d)
  const ruta = (a0: number, a1: number, y0: number, y1: number, ut: number, ljus: number, slag: number) => {
    const i0 = g.p.length / 3, p = [P(a0, y0, ut), P(a1, y0, ut), P(a1, y1, ut), P(a0, y1, ut)], fg: V3 = [ljus, r() < 0.7 ? 0.35 + r() * 0.5 : 0, r()], d: V4 = [a1 - a0, y1 - y0, r(), slag]
    ;[[a0, y0], [a1, y0], [a1, y1], [a0, y1]].forEach(([a, e], j) => g.horn(p[j], w.N, a - a0, e - y0, fg, d))
    g.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
  }
  const dorr = o.slag === 'dorr', port = o.slag === 'port', ljus = r() < rit.hemma ? 0.4 + r() * 0.6 : 0, F = o.slag === 'glasvagg' ? 0.05 : h.typ === 'falu' ? 0.15 : 0.1
  const foder = o.slag === 'glasvagg' ? k.bage : k.foder
  // Högt upp på husen ser ingen djupet i fodren
  if (niva < 2 || o.y > 6) {
    q(-b / 2 - F, b / 2 + F, dorr || port ? y : y - F, y + hh + F, 0.03, foder)
    if (dorr || port) { q(-b / 2, b / 2, y, y + hh, 0.05, port ? k.port : k.dorr, [0, 0.1, 0.88, 0.45]); if (o.tak && niva) skarmtak(rit, o); return }
    ruta(-b / 2 + 0.04, b / 2 - 0.04, y + 0.04, y + hh - 0.04, 0.05, ljus, slaget(r, o))
    if (niva) for (let i = 1; i < o.luft; i++) { const a = -b / 2 + (b * i) / o.luft; q(a - 0.035, a + 0.035, y, y + hh, 0.06, k.bage) }
    return
  }
  // Nära: foder som bräder med djup, så att rutan ligger indragen
  const ut = 0.06, inne = 0.014, golv = y < 0.3, ner = golv ? y : y - F
  q(-b / 2 - F, b / 2 + F, y + hh, y + hh + F, ut, foder); if (!golv) q(-b / 2 - F, b / 2 + F, y - F, y, ut + 0.012, foder)
  q(-b / 2 - F, -b / 2, golv ? y : y, y + hh, ut, foder); q(b / 2, b / 2 + F, y, y + hh, ut, foder)
  for (const s of [-1, 1]) {
    const a = s * (b / 2), e = s * (b / 2 + F), N = s > 0 ? w.R : neg(w.R)
    v.yta([P(a, y, inne), P(a, y, ut), P(a, y + hh, ut), P(a, y + hh, inne)], neg(N), w.N, Y, foder, [0, 0.4, 0.75, 0.55])
    v.yta([P(e, ner, 0), P(e, ner, ut), P(e, y + hh + F, ut), P(e, y + hh + F, 0)], N, w.N, Y, foder, D)
  }
  v.yta([P(-b / 2, y + hh, inne), P(b / 2, y + hh, inne), P(b / 2, y + hh, ut), P(-b / 2, y + hh, ut)], neg(Y), w.R, w.N, foder, [0, 0.4, 0.65, 0.55])
  v.yta([P(-b / 2 - F, y + hh + F, 0), P(b / 2 + F, y + hh + F, 0), P(b / 2 + F, y + hh + F, ut), P(-b / 2 - F, y + hh + F, ut)], Y, w.R, w.N, foder, D)
  v.yta([P(-b / 2, y, inne), P(b / 2, y, inne), P(b / 2, y, ut + 0.03), P(-b / 2, y, ut + 0.03)], Y, w.R, w.N, golv ? BETONG : k.vind, D)
  if (dorr || port) {
    const c = port ? k.port : k.dorr
    q(-b / 2, b / 2, y, y + hh, inne + 0.01, c, [0, 0.1, 0.88, 0.45])
    if (port) for (let e = y + 0.45; e < y + hh - 0.2; e += 0.45) q(-b / 2, b / 2, e, e + 0.025, inne + 0.014, ton(c, 0.6))
    else if (h.typ !== 'carport' && h.typ !== 'bod' && h.typ !== 'forrad') {
      q(-0.2, 0.2, y + 1.25, y + 1.85, inne + 0.014, ton(c, 0.7)); ruta(-0.15, 0.15, y + 1.3, y + 1.8, inne + 0.018, 0.7, MJOLK)
      v.lada(P(b / 2 - 0.16, y + 1.02, inne + 0.01), w.R, Y, w.N, [-0.06, 0.06, -0.015, 0.015, 0, 0.05], farg('#b9bcbe'), [0, 0.5, 0.95, 0.3], { utan: 'z' })
    }
    if (o.tak) skarmtak(rit, o)
    return
  }
  const K = 0.05, bage = k.bage
  q(-b / 2, b / 2, y + hh - K, y + hh, inne + 0.012, bage); q(-b / 2, b / 2, y, y + (golv ? 0.14 : K), inne + 0.012, bage)
  q(-b / 2, -b / 2 + K, y, y + hh, inne + 0.012, bage); q(b / 2 - K, b / 2, y, y + hh, inne + 0.012, bage)
  for (let i = 1; i < o.luft; i++) { const a = -b / 2 + (b * i) / o.luft; q(a - 0.035, a + 0.035, y, y + hh, inne + 0.016, bage) }
  ruta(-b / 2, b / 2, y, y + hh, inne, ljus, slaget(r, o))
  if (o.slag === 'fransk') rackverk(rit, o.v, o.s - b / 2 - 0.1, o.s + b / 2 + 0.1, y, 1.05, 0.14, SVART, 0.13)
}
const slaget = (r: () => number, o: Oppning) => (o.slag === 'fonster' && o.b > 0.7 && r() < 0.36 ? (r() < 0.7 ? STAKE : STJARNA) : RUM)

/** Det välvda skärmtaket i ljusgrå plåt över entrén. */
function skarmtak(rit: Rit, o: Oppning) {
  const b = o.b / 2 + 0.3, y = o.y + o.h + 0.22, c = farg('#c3c7c9')
  lada(rit, o.v, o.s - b * 0.55, o.s + b * 0.55, y + 0.1, y + 0.17, 0, 0.8, c)
  for (const s of [-1, 1]) {
    lada(rit, o.v, o.s + s * b * 0.55 - (s < 0 ? b * 0.45 : 0), o.s + s * b * 0.55 + (s > 0 ? b * 0.45 : 0), y + 0.01, y + 0.09, 0, 0.8, c)
    lada(rit, o.v, o.s + s * (b - 0.12) - 0.02, o.s + s * (b - 0.12) + 0.02, y - 0.35, y + 0.02, 0, 0.05, c, 'yY')
  }
}

/** Räcke: överliggare, underliggare och spjälor. */
function rackverk(rit: Rit, v: Vagg, u0: number, u1: number, y: number, h: number, ut: number, c: V3, steg: number) {
  lada(rit, v, u0, u1, y + h - 0.06, y + h, ut - 0.03, ut + 0.03, c)
  lada(rit, v, u0, u1, y + 0.1, y + 0.15, ut - 0.02, ut + 0.02, c)
  const n = Math.max(1, Math.round((u1 - u0) / steg)), w = rit.vaggram(v)
  for (let i = 0; i <= n; i++) {
    const s = u0 + ((u1 - u0) * i) / n, p = (a: number, e: number, o: number) => w.P(s + a, e, o)
    for (const [o, N] of [[ut + 0.015, w.N], [ut - 0.015, neg(w.N)]] as [number, V3][]) rit.l.vagg.yta([p(-0.018, y + 0.1, o), p(0.018, y + 0.1, o), p(0.018, y + h - 0.05, o), p(-0.018, y + h - 0.05, o)], N, w.R, Y, c, [0, 0.45, 0.9, 0.55])
  }
}

/** Den lilla mörka balkongen mitt på övervåningen. */
function balkong(rit: Rit, f: Husform, sida: Sida, niva: Niva) {
  const v = f.vaggar.find((q) => q.del === 0 && q.sida === sida)
  if (!v || v.s1 - v.s0 < 5.5) return
  const m = (v.s0 + v.s1) / 2, c = farg('#35383b'), y = 2.66
  if (!ryms(v, m, { y, b: 2.2, h: 1 })) return
  lada(rit, v, m - 1.15, m + 1.15, y - 0.14, y, 0, 0.9, farg('#8d9092'))
  if (niva === 2) {
    rackverk(rit, v, m - 1.15, m + 1.15, y, 1.05, 0.87, c, 0.14)
    for (const s of [-1, 1]) lada(rit, v, m + s * 1.13 - 0.03, m + s * 1.13 + 0.03, y, y + 1.05, 0, 0.9, c, 'y')
  } else lada(rit, v, m - 1.15, m + 1.15, y + 0.3, y + 1.02, 0.84, 0.9, c)
}

/** Vit loftgång på övervåningen med en trappa i vardera änden, och taket ett stycke längre ut över den. */
function loftgang(rit: Rit, f: Husform, niva: Niva) {
  const v = f.vaggar.find((q) => q.del === 0 && q.sida === 'z1'), d = f.delar[0]
  if (!v) return
  const c = malat('#efeee9'), a = v.s0 + 2.7, b = v.s1 - 2.7, D = 1.5, y = 2.8, w = rit.vaggram(v), lag = v.under
  lada(rit, v, a, b, y - 0.2, y, 0, D, c)
  const n = Math.max(1, Math.round((b - a) / 3.6))
  for (let i = 0; i <= n; i++) { const m = a + ((b - a) * i) / n; lada(rit, v, m - 0.05, m + 0.05, lag, y - 0.2, D - 0.12, D - 0.02, c, 'yY') }
  if (niva === 2) rackverk(rit, v, a, b, y, 1.05, D - 0.05, c, 0.26)
  else { lada(rit, v, a, b, y + 0.98, y + 1.05, D - 0.08, D - 0.02, c); lada(rit, v, a, b, y + 0.45, y + 0.52, D - 0.08, D - 0.02, c) }
  // Takfallet fortsätter ut över loftgången
  const k = (d.plan[1].b !== 0 ? Math.abs(d.plan[1].b) : Math.abs(d.plan[0].b)), z = d.r.z1, q = (X: number, Z: number, ner = 0) => rit.W([X, d.fot - k * (Z - z) - ner, Z]), [x0, x1] = [d.r.x0, d.r.x1], n3 = rit.D([0, 1, k]), R = rit.D([1, 0, 0])
  rit.l.tak.yta([q(x0, z), q(x1, z), q(x1, z + 1.1), q(x0, z + 1.1)], n3, R, neg(rit.D([0, -k, 1])), rit.k.tak, [1, 0.2, 0.95, 0.86])
  rit.l.vagg.yta([q(x0, z, 0.12), q(x1, z, 0.12), q(x1, z + 1.1, 0.12), q(x0, z + 1.1, 0.12)], neg(n3), R, rit.D([0, 0, 1]), ton(rit.k.vind, 0.9), [0, 0.4, 0.62, 0.7])
  rit.l.vagg.yta([q(x0, z + 1.1, 0.14), q(x1, z + 1.1, 0.14), q(x1, z + 1.1), q(x0, z + 1.1)], w.N, w.R, Y, rit.k.vind, [0, 0.4, 0.9, 0.55])
  // Trapporna: längs väggen från loftgångens ände ner till marken, som ofta ligger lägre än golvet. Lika brant överallt: är det långt ner går den längre ut
  for (const [p, s] of [[a, -1], [b, 1]]) {
    let L = 3.6, mark = 0
    for (let i = 0; i < 3; i++) { const q = w.P(p + s * L, 0, D / 2); mark = Math.min(0.1, hojd(q[0], q[2]) - q[1]); L = (3.6 * (y - mark)) / y }
    const hog = y - mark, P = (t: number, ner: number, ut: number) => w.P(p + s * L * t, y - hog * t - ner, ut), steg = Math.round(hog / 0.187), gra = farg('#9a9d9f'), fram = s * w.h > 0 ? w.R : neg(w.R)
    if (niva === 0) rit.l.vagg.yta([P(0, 0, 0.35), P(1, 0, 0.35), P(1, 0, D - 0.1), P(0, 0, D - 0.1)], [fram[0] * 0.6, 0.8, fram[2] * 0.6], w.R, w.N, ton(gra, 0.8), [0, 0.4, 0.85, 0.7])
    else for (let i = 1; i < steg; i++) {
      const t = i / steg, u = p + s * L * t, h = y - hog * t, q = (du: number, dy: number, ut: number) => w.P(u + du, h - dy, ut)
      if (niva === 2) { lada(rit, v, u - 0.14, u + 0.14, h - 0.05, h, 0.35, D - 0.1, gra); continue }
      rit.l.vagg.yta([q(-0.14, 0, 0.35), q(0.14, 0, 0.35), q(0.14, 0, D - 0.1), q(-0.14, 0, D - 0.1)], Y, w.R, w.N, gra, [0, 0.4, 0.85, 0.7])
      rit.l.vagg.yta([q(s * 0.14, 0.05, 0.35), q(s * 0.14, 0.05, D - 0.1), q(s * 0.14, 0, D - 0.1), q(s * 0.14, 0, 0.35)], fram, w.N, Y, ton(gra, 0.8), [0, 0.4, 0.85, 0.7])
    }
    for (const ut of [0.32, D - 0.07]) for (const [y0, y1] of [[0.16, -0.02], [-0.98, -1.05]]) for (const [o, M] of [[ut + 0.02, w.N], [ut - 0.02, neg(w.N)]] as [number, V3][]) rit.l.vagg.yta([P(0, y0, o), P(1, y0, o), P(1, y1, o), P(0, y1, o)], M, w.R, Y, c, [0, 0.4, 0.92, 0.55])
    if (niva === 2) for (let i = 0; i <= 12; i++) { const t = i / 12, u = p + s * L * t; lada(rit, v, u - 0.02, u + 0.02, y - hog * t, y - hog * t + 1.02, D - 0.09, D - 0.05, c, 'yY') }
  }
}
function loftgangar(rit: Rit, h: Trakthus, f: Husform, niva: Niva) {
  const v = f.vaggar.find((q) => q.del === 0 && q.sida === 'z1')
  if (!v) return
  const c = malat('#e6e6e2'), vh = h.delar[0].fot / h.vaningar, a = v.s0 + 0.5, b = v.s1 - 0.5
  for (let i = 1; i < h.vaningar; i++) {
    lada(rit, v, a, b, i * vh - 0.18, i * vh, 0, 1.3, c)
    if (niva === 2 && i < 3) rackverk(rit, v, a, b, i * vh, 1.05, 1.26, c, 0.32)
    else lada(rit, v, a, b, i * vh + 0.9, i * vh + 1.05, 1.22, 1.3, c)
  }
  for (let u = a; u < b; u += 6) lada(rit, v, u, u + 0.12, v.under, (h.vaningar - 1) * vh + 1.05, 1.18, 1.3, c, 'yY')
}

/** Höga husens gavlar: inglasade balkonger i rutnät, med pelare och bjälklag. */
function inglasat(rit: Rit, h: Trakthus, f: Husform, niva: Niva, r: () => number) {
  h.delar.forEach((d, i) => {
    for (const sida of d.glas ?? []) for (const v of f.vaggar) {
      if (v.del !== i || v.sida !== sida) continue
      const vh = d.fot / h.vaningar, L = v.s1 - v.s0, n = Math.max(1, Math.round(L / 3.4)), bw = L / n, c = malat(d.fasad ?? h.fasad), list = ton(c, 1.15), w = rit.vaggram(v), g = rit.l.glas
      const finns = (u: number, vn: number) => ryms(v, u, { y: vn * vh + 0.3, b: bw * 0.6, h: 1.8 }, 0)
      for (let j = 0; j < n; j++) {
        const u0 = v.s0 + j * bw, u1 = u0 + bw, um = u0 + bw / 2
        for (let vn = 0; vn < h.vaningar; vn++) {
          if (!finns(um, vn)) continue
          const y = vn * vh
          if (vn) lada(rit, v, u0, u1, y - 0.16, y + 0.06, 0, 0.85, list, niva === 2 && y < 6 ? 'z' : 'zxX')
          // Rutan: glaset står längst ut, med rummet bakom
          const q = (a: number, e: number) => w.P(a, e, 0.45), i0 = g.p.length / 3, y0 = y + (vn ? 0.14 : 0.35), y1 = y + vh - 0.24, fg: V3 = [r() < rit.hemma * 0.8 ? 0.35 + r() * 0.55 : 0, r() < 0.5 ? 0.4 : 0, r()], dd: V4 = [bw - 0.3, y1 - y0, r(), r() < 0.14 ? STAKE : RUM]
          const A = w.h > 0 ? u0 + 0.15 : u1 - 0.15, B = w.h > 0 ? u1 - 0.15 : u0 + 0.15
          ;[[A, y0, 0], [B, y0, bw - 0.3], [B, y1, bw - 0.3], [A, y1, 0]].forEach(([a, e, uu]) => g.horn(q(a, e), w.N, uu, e - y0, fg, dd))
          g.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
          if (niva) {
            // Balkongfronten: ett ljust band längst ut
            const fr = (a: number, e: number) => w.P(a, e, 0.82)
            rit.l.vagg.yta([fr(u0 + 0.1, y0), fr(u1 - 0.1, y0), fr(u1 - 0.1, y0 + 0.95), fr(u0 + 0.1, y0 + 0.95)], w.N, w.R, Y, list, [0, 0.45, 0.93, 0.6])
            if (niva === 2 && y < 6) for (const u of [u0 + bw * 0.33, u0 + bw * 0.66]) lada(rit, v, u - 0.025, u + 0.025, y0, y1, 0.44, 0.49, list, 'yYz')
            else lada(rit, v, um - 0.025, um + 0.025, y0 + 0.95, y1, 0.44, 0.49, list, 'yYzxX')
          }
        }
      }
      for (let j = 0; j <= n; j++) {
        const u = Math.min(v.s1 - 0.14, Math.max(v.s0 + 0.14, v.s0 + j * bw)), topp = Array.from({ length: h.vaningar }, (_, vn) => vn).filter((vn) => finns(u + (j ? (j === n ? -bw / 2 : 0) : bw / 2), vn)).length * vh
        if (topp) lada(rit, v, u - 0.14, u + 0.14, v.under, topp + 0.05, 0, 0.9, c, 'yz')
      }
    }
  })
}

/** Det vita lamellhusets orange trapphus. */
function trapphus(rit: Rit, h: Trakthus, f: Husform, niva: Niva) {
  const c = malat(h.accent!), d = h.delar[0]
  for (const v of f.vaggar) {
    if (v.del !== 0 || (v.sida !== 'z1' && v.sida !== 'z0') || v.s1 - v.s0 < 12) continue
    for (const t of [0.2, 0.5, 0.8]) { const u = v.s0 + (v.s1 - v.s0) * t; lada(rit, v, u - 1.2, u + 1.2, v.under, d.fot - 0.3, 0.02, niva ? 0.11 : 0.09, c, 'yz') }
    if (niva) for (const t of [0.2, 0.5, 0.8]) for (let vn = 0; vn < h.vaningar; vn++) {
      const u = v.s0 + (v.s1 - v.s0) * t, y = (vn * d.fot) / h.vaningar + 1.1
      lada(rit, v, u - 0.45, u + 0.45, y, y + 1.1, 0.1, 0.13, farg('#39424a'), 'z')
    }
  }
}

/** Affärens platta tak har en vit sarg runt om, och ett skärmtak över entrésidan. */
function sarg(rit: Rit, f: Husform) {
  const vit = malat('#e8e8e4')
  for (const v of f.vaggar) {
    if (v.del !== 0) continue
    const fot = f.delar[0].fot
    lada(rit, v, v.s0 - 0.3, v.s1 + 0.3, fot - 0.3, fot + 0.22, 0, 0.3, vit, 'z')
    if (v.sida === 'z1' && v.s1 - v.s0 > 6) lada(rit, v, v.s0 + 2, v.s1 - 2, 2.95, 3.12, 0, 1.4, vit, 'z')
  }
}

/** Glasat uterum: låg bröstning, stolpar, stora rutor och ett svagt lutande tak. */
function uterum(rit: Rit, h: Trakthus, niva: Niva, r: () => number) {
  const u = uterumRuta(h)!, s = h.uterum!.sida, [x0, x1, z0, z1] = u, vit = malat('#efeee9'), tak = farg(h.uterum!.tak), g = rit.l.glas
  const djup = s[0] === 'x' ? x1 - x0 : z1 - z0, hi = 2.62, lo = 2.34
  // Sidorna mot det fria, med väggens normal i husets ram
  const sidor = (['x0', 'x1', 'z0', 'z1'] as Sida[]).filter((q) => q !== (s[0] + (s[1] === '1' ? '0' : '1')))
  /** Takets höjd: högst in mot huset. */
  const topp = (X: number, Z: number) => { const ut = s === 'z1' ? Z - z0 : s === 'z0' ? z1 - Z : s === 'x1' ? X - x0 : x1 - X; return hi - ((hi - lo) * ut) / djup }
  for (const q of sidor) {
    const v: Pick<Vagg, 'sida' | 'k'> = { sida: q, k: u[['x0', 'x1', 'z0', 'z1'].indexOf(q)] }, w = rit.vaggram(v), [a, b] = q[0] === 'z' ? [x0, x1] : [z0, z1]
    const h0 = q[0] === 'z' ? topp(a, v.k) : topp(v.k, a), h1 = q[0] === 'z' ? topp(b, v.k) : topp(v.k, b)
    rit.l.vagg.yta([w.P(a, -0.8), w.P(b, -0.8), w.P(b, 0.45), w.P(a, 0.45)], w.N, w.R, Y, vit, [0, 0.1, 0.85, 0.7])
    const i0 = g.p.length / 3, A = w.h > 0 ? a : b, B = w.h > 0 ? b : a, ya = (w.h > 0 ? h0 : h1) - 0.08, yb = (w.h > 0 ? h1 : h0) - 0.08, br = b - a
    const fg: V3 = [r() < 0.4 ? 0.18 : 0, 0, r()], dd: V4 = [br, 1.9, r(), RUM]
    ;[[A, 0.45, 0], [B, 0.45, br], [B, yb, br], [A, ya, 0]].forEach(([p, e, uu]) => g.horn(w.P(p, e, -0.02), w.N, uu, e - 0.45, fg, dd))
    g.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
    if (!niva) continue
    const n = Math.max(1, Math.round(br / (niva === 2 ? 1 : 2)))
    for (let i = 0; i <= n; i++) { const p = a + (br * i) / n, y = (q[0] === 'z' ? topp(p, v.k) : topp(v.k, p)) - 0.06; rit.l.vagg.lada(w.P(p, 0), w.R, Y, w.N, [-0.04, 0.04, 0.45, y, -0.03, 0.03], vit, [0, 0.4, 0.95, 0.5], { utan: 'yY' }) }
    rit.l.vagg.lada(w.P((a + b) / 2, 0), w.R, Y, w.N, [-br / 2, br / 2, 0.42, 0.5, -0.02, 0.05], vit, [0, 0.4, 0.95, 0.5], { utan: 'z' })
  }
  const m = 0.15, horn: [number, number][] = [[x0 - (s === 'x1' ? 0 : m), z0 - (s === 'z1' ? 0 : m)], [x1 + (s === 'x0' ? 0 : m), z0 - (s === 'z1' ? 0 : m)], [x1 + (s === 'x0' ? 0 : m), z1 + (s === 'z0' ? 0 : m)], [x0 - (s === 'x1' ? 0 : m), z1 + (s === 'z0' ? 0 : m)]]
  const p = (d: number) => horn.map(([X, Z]) => rit.W([X, topp(X, Z) + d, Z]))
  rit.l.vagg.yta(p(0.04), Y, rit.D([1, 0, 0]), rit.D([0, 0, 1]), tak, [0, 0.6, 0.95, 0.55])
  rit.l.vagg.yta(p(-0.08), neg(Y), rit.D([1, 0, 0]), rit.D([0, 0, 1]), ton(vit, 0.9), [0, 0.3, 0.65, 0.6])
  const o = p(0.04), ned = p(-0.08)
  o.forEach((a, i) => { const j = (i + 1) % 4, mitt: V3 = [(a[0] + o[j][0]) / 2, 0, (a[2] + o[j][2]) / 2], c = rit.W([(x0 + x1) / 2, 0, (z0 + z1) / 2]), N: V3 = [mitt[0] - c[0], 0, mitt[2] - c[2]], L = Math.hypot(N[0], N[2]) || 1, n: V3 = [N[0] / L, 0, N[2] / L]; rit.l.vagg.yta([ned[i], ned[j], o[j], a], n, kryss(Y, n), Y, vit, [0, 0.4, 0.9, 0.55]) })
}

/** Solcellspaneler på ett takfall: rader längs nocken. */
function solceller(rit: Rit, h: Trakthus, f: Husform, niva: Niva) {
  const d = f.delar[0], s = h.sol!.sida, x = s[0] === 'z', riktning = s[1] === '1' ? 1 : -1
  const p = d.plan.find((q) => (x ? q.b : q.a) * riktning < -0.01)
  if (!p) return
  const lut = Math.abs(x ? p.b : p.a), c = 1 / Math.hypot(1, lut), kant = x ? (riktning > 0 ? d.r.z1 : d.r.z0) : riktning > 0 ? d.r.x1 : d.r.x0, halv = x ? (d.r.z1 - d.r.z0) / 2 : (d.r.x1 - d.r.x0) / 2
  const [a0, a1] = x ? [d.r.x0 + 0.7, d.r.x1 - 0.7] : [d.r.z0 + 0.7, d.r.z1 - 0.7], n = Math.max(1, Math.floor((a1 - a0) / 1.05)), bredd = niva === 2 ? 1.05 : n * 1.05, start = (a0 + a1 - n * 1.05) / 2
  const P = (a: number, upp: number): V3 => { const t = kant - riktning * upp * c, X = x ? a : t, Z = x ? t : a; return rit.W([X, p.a * X + p.b * Z + p.c + 0.14, Z]) }
  const N = rit.D(x ? [0, c, riktning * lut * c] : [riktning * lut * c, c, 0]), U = rit.D(x ? [1, 0, 0] : [0, 0, 1])
  const plats = halv / c - 0.5, rader = Math.min(h.sol!.rader, Math.floor(plats / 1.1))
  for (let j = 0; j < rader; j++) for (let a = start; a < start + n * 1.05 - 0.1; a += bredd) {
    const u0 = 0.35 + j * 1.12, u1 = u0 + 1.08
    rit.l.vagg.yta([P(a + 0.03, u0), P(a + bredd - 0.03, u0), P(a + bredd - 0.03, u1), P(a + 0.03, u1)], N, U, kryss(N, U), farg('#1b2130'), [0, 0.9, 1, 0.22])
  }
}
