// De två närmaste grannarna: nr 64 och 68, byggda med samma byggsats som nr 66, plus uteplats, uthus och bodar.
import { attribute } from 'three/tsl'
import { Group, Matrix4, Mesh, MeshStandardNodeMaterial, Vector3, type Material } from 'three/webgpu'
import { byggHusA, type HusASpec } from '../hus'
import { dela, enhet, farg, kryss, minus, mjuk, plus, prick, ton, type V3, type V4 } from '../hus/geo'
import { HUSA } from '../gata/data'
import { ENTRELAMPA, HUVAR, KUPAFONSTER, MATT as M, OPPNINGAR, oppningsMatris, type Oppning } from '../hus/matt'
import { paTak, type Takfall } from '../hus/pannor'
import { Bygge } from '../jul/bygge'
import { ljusstake, stjarnor } from '../jul/fonster'
import type { Lampa } from '../jul/lampor'
import { nivaVarld } from '../mark/hojd'
import { uNatt } from '../miljo'
import { byggOppningar, type OppningsSpec } from '../oppningar'
import { slump } from '../slump'
import type { Del, Lage, Sammanhang } from '../typer'
import { Hus, husA, lampa, MORK, marksken, sken, SVART, VIT, type Farger, type Lager } from './enkelhus'
import type { HusA, Plats } from './plan'

const X: V3 = [1, 0, 0], NX: V3 = [-1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1], NZ: V3 = [0, 0, -1], TAN = Math.tan((M.lutning * Math.PI) / 180)
/** Svartmålad panel som blekts: aldrig riktigt svart i dagsljus. */
const SVART68 = '#38393b'
const LACK: V4 = [0, 0.3, 0.92, 0.55], VARMT: V3 = ton([1, 0.76, 0.5], 0.16)

interface Val { plats: Plats; spec: HusASpec; opp: OppningsSpec; oppningar: Oppning[]; stakar: [string, number][]; stjarna?: string }

/** Takyta med pannorna i texturen, i samma nät som de andra grannarnas tak. */
function takyta(h: Hus, t: Takfall, bitar: number[][][], fran: number) {
  const P = paTak(t), nw = h.D(t.n), vw = h.D(t.v), uw = kryss(Y, enhet([nw[0], 0, nw[2]])), v0 = -prick(h.W(P(t.u0, 0, 0)), vw), topp = P(0, t.L, 0)[1], fot = P(0, 0, 0)[1]
  for (const b of bitar) h.l.tak.yta((fran ? dela(b, (q) => q[1] - fran)[0] : b).map(([u, v]) => h.W(P(u, v, 0.012))), nw, uw, vw, h.f.tak, (p) => [1, 0.08 + 0.34 * mjuk(0.7, 1, (p[1] - fot) / (topp - fot)), 0.95, 0.86], [0, v0])
}

const paus = () => new Promise<void>((r) => setTimeout(r)) // sidan får rita mellan stegen
/** Marken, eller snön på den (`sno` meter), sedd från husets golv: hela huset lyfts till sin nivå efteråt (se `stall` i index.ts). */
const marken = (nr: number, sno: number) => { const g = HUSA.find((h) => h.nr === nr)!.niva; return (x: number, z: number) => nivaVarld(x, z) - g + sno }
/** Hus ur byggsatsen, spegelvänt och ställt på plats, med adventsljus i fönstren. */
async function husUrSats(v: Val, ctx: Sammanhang, l: Lager): Promise<Del> {
  const { o, ez } = v.plats, grupp = new Group(), tak = farg(v.spec.farger.tak), ram = new Hus(l, v.plats, true, { fasad: tak, tak, vind: VIT, foder: VIT, ranna: VIT }, 1), hus = byggHusA({ ...v.spec, takyta: (t, bitar, fran) => takyta(ram, t, bitar, fran) }, ctx)
  await paus()
  const opp = byggOppningar(v.oppningar, { ljusUt: false, fjarr: true, ...v.opp }, ctx), spegel = new Group(), jul = new Group(), rnd = slump(v.spec.fro ?? 1)
  grupp.position.set(o[0], 0, o[1]); grupp.rotation.y = Math.atan2(ez[0], ez[1])
  spegel.scale.x = -1
  spegel.add(opp.grupp, jul)
  grupp.add(hus.grupp, spegel)
  grupp.updateMatrixWorld(true)
  await paus()
  // Ljusstakar och stjärna
  const saker = new Bygge(rnd), lampor: Lampa[] = [], op = (id: string) => v.oppningar.find((q) => q.id === id)!
  v.stakar.forEach(([id, dx]) => ljusstake(op(id), dx, saker, lampor, rnd, { z: -0.2, bredd: 0.38, trad: { farg: [0xb88a56, 0x8f1a16, 0xe9e2d2][Math.floor(rnd() * 3)], grov: 0.5, glod: 0.35 } }))
  const slang: { dispose(): void }[] = []
  if (v.stjarna) {
    const q = op(v.stjarna), s = stjarnor([{ m: oppningsMatris(q).multiply(new Matrix4().makeTranslation(0, q.h - 0.48, -0.17)), n: 7, R: 0.27, inre: 0.115, djup: 0.05, slag: 0 }])
    jul.add(s.mesh); slang.push(s.textur, s.mesh.geometry, s.mesh.material as Material)
  }
  if (saker.trianglar) {
    const m = new MeshStandardNodeMaterial(), yta = attribute('yta', 'vec3'), fg = attribute('color', 'vec3')
    m.colorNode = fg; m.roughnessNode = yta.x; m.emissiveNode = fg.mul(yta.z).mul(uNatt)
    const mesh = new Mesh(saker.geometri(), m); jul.add(mesh); slang.push(mesh.geometry, m)
    for (const q of lampor) { const p = spegel.localToWorld(new Vector3().copy(q.p).addScaledVector(q.d, 0.015)); lampa(l, [p.x, p.y, p.z], 0.0105, [1, 0.82, 0.58], 1) }
  }
  const satt = (lage: Lage) => { jul.visible = lage === 'jul'; hus.sattLage?.(lage); opp.sattLage?.(lage) }
  satt(ctx.lage)
  return { grupp, sattLage: satt, uppdatera(dt, tid, kamera) { hus.uppdatera?.(dt, tid, kamera); opp.uppdatera?.(dt, tid, kamera) }, kasta() { hus.kasta(); opp.kasta(); slang.forEach((s) => s.dispose()) } }
}

/** Bräda mellan två punkter i ett plan med normalen n. */
function brada(h: Hus, a: V3, b: V3, n: V3, bredd: number, tjock: number, c: V3) {
  const d = minus(b, a), L = Math.hypot(...d), e = enhet(d)
  h.lada(a, enhet(kryss(e, n)), e, n, [-bredd / 2, bredd / 2, 0, L, -tjock / 2, tjock / 2], c, LACK)
}

/** Snickarglädje i en gavelspets: båge med strålar. A = nocken, s = riktning längs gaveln, n = utåt. */
function gavelprydnad(h: Hus, A: V3, s: V3, n: V3, r: number, c: V3) {
  const q = (u: number, y: number): V3 => plus(plus(A, s, u), Y, y), yE = -TAN * r - 0.16, topp = yE + r * 0.52, m = 10, bage = (t: number): V3 => q(t * r * 0.97, yE + r * 0.52 * (1 - t * t))
  for (let k = 0; k < m; k++) brada(h, bage(-1 + (2 * k) / m), bage(-1 + (2 * (k + 1.06)) / m), n, 0.085, 0.034, c)
  brada(h, q(0, topp), q(0, -0.16), n, 0.075, 0.03, c)
  for (const e of [-1, 1]) { brada(h, q(e * 0.03, topp), q(e * r * 0.42, -TAN * r * 0.42 - 0.12), n, 0.06, 0.03, c); brada(h, q(e * 0.05, topp - 0.01), q(e * r * 0.24, -TAN * r * 0.24 - 0.12), n, 0.05, 0.028, c) }
}

function stol(h: Hus, x: number, z: number, v: number) {
  const f: V3 = [Math.sin(v), 0, Math.cos(v)], r: V3 = [Math.cos(v), 0, -Math.sin(v)], P = (a: number, y: number, b: number): V3 => h.W([x + r[0] * a + f[0] * b, y, z + r[2] * a + f[2] * b]), tyg = farg('#33373b'), vit = farg('#dededa'), nat = h.l.vagg
  for (const s of [-1, 1]) {
    nat.ror([P(s * 0.27, 0, 0.26), P(s * 0.27, 0.62, 0.24), P(s * 0.27, 0.64, -0.2)], 0.013, 5, vit, LACK, true)
    nat.ror([P(s * 0.25, 0, -0.27), P(s * 0.25, 0.44, -0.2), P(s * 0.25, 0.9, -0.34)], 0.013, 5, vit, LACK, true)
    nat.ror([P(s * 0.25, 0.43, 0.25), P(s * 0.25, 0.43, -0.2)], 0.012, 5, vit, LACK)
  }
  const R = h.D(r), F = h.D(f), bak = enhet(plus(F, Y, 0.3))
  nat.lada(P(0, 0.43, 0), R, F, Y, [-0.24, 0.24, -0.22, 0.25, -0.008, 0.012], tyg, [0, 0.05, 0.9, 0.85])
  nat.lada(P(0, 0.46, -0.21), R, enhet(plus(neg(F), Y, 3.2)), bak, [-0.24, 0.24, 0, 0.46, -0.008, 0.008], tyg, [0, 0.08, 0.95, 0.85])
}
const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]]

/** Kruka med spretig mörk växt. */
function kruka(h: Hus, x: number, z: number, R: number, H: number, c: V3, blad: number, langd: number, fro: number) {
  const r = slump(fro), o = h.W([x, 0, z]), nat = h.l.vagg, d: V4 = [0, 0.03, 0.9, 0.6]
  nat.svarv(o, [[R * 0.72, 0], [R, H], [R * 0.9, H], [R * 0.88, H - 0.04], [0.001, H - 0.04]], 12, c, d)
  for (let k = 0; k < blad; k++) {
    const a = r() * 6.283, lut = 0.25 + r() * 0.9, L = langd * (0.65 + r() * 0.5), u: V3 = [Math.cos(a), 0, Math.sin(a)], b: V3 = [-u[2], 0, u[0]], w = 0.012 + r() * 0.01, g = farg(r() < 0.75 ? '#2b1f22' : '#3d3a2a', 0.8 + r() * 0.5)
    const P = (t: number, s: number): V3 => plus(plus(plus([o[0], H - 0.05, o[2]], u, 0.03 + L * t * Math.sin(lut * (0.5 + t * 0.7))), Y, L * t * Math.cos(lut * (0.4 + t * 0.9))), b, s * w * (1 - t * 0.92))
    for (let j = 0; j < 3; j++) { const p = [P(j / 3, -1), P(j / 3, 1), P((j + 1) / 3, 1), P((j + 1) / 3, -1)], n = enhet(kryss(minus(p[1], p[0]), minus(p[3], p[0]))); nat.yta(p, n, b, Y, g, [0, 0.1, 0.85, 0.6]); nat.yta(p, neg(n), b, Y, g, [0, 0.1, 0.7, 0.6]) }
  }
}

const byt = (id: string, nytt: Partial<Oppning>) => (o: Oppning) => (o.id === id ? { ...o, ...nytt } : o)

export async function skapa64(ctx: Sammanhang, l: Lager, plats: Plats, ram66: Plats): Promise<Del> {
  const fasad = '#4a5458', mork = '#434d54', oppningar = [...OPPNINGAR, { ...KUPAFONSTER, mitt: 4.4, y: 3.85, b: 3.2, h: 1.1 }].map((o) => ({ ...o, sprojs: o.slag === 'fonster' ? ([1, 2] as [number, number]) : undefined })).map(byt('gavel-n-1', { mitt: -4.25, y: 3.36, b: 0.94, h: 1.38 })).map(byt('gavel-n-2', { mitt: -6.12, y: 3.36, b: 0.94, h: 1.38 })).map(byt('gavel-n-3', { mitt: -5.12, y: 0.73, b: 0.77, h: 1.31 })).map(byt('bak-1', { mitt: 8.65, b: 1.05, h: 1.2 })).map(byt('bak-dorr', { mitt: 7.5, b: 0.88, h: 2.1 })), takfonster = [{ x: 5.47, z: -1.95, b: 0.8, l: 1.08 }]
  const del = await husUrSats({
    plats, oppningar,
    spec: { farger: { fasad, foder: mork, vindskiva: '#414b52', stolpe: '#a5662f', sockel: '#7c7d7b', tak: '#985a4c', plat: '#9c5349', ranna: '#25282b' }, spegel: true, garage: 'garage', oppningar, takfonster, huvar: HUVAR, entrelampa: ENTRELAMPA, bak: { kupa: { x0: 1.65, x1: 6.95, sida: 0.56 }, rokror: false }, garagetak: { nockZ: -6.1, in: 0.6 }, ljus: 0, detalj: 'fjarr', fro: 64 },
    opp: { foder: 0x434d54, foderTopp: 0xab6f38, karm: 0xe9e9e6, dorr: 0xc2cdcc, port: 0x4a5258, smyg: 0xa56832, morkSmyg: OPPNINGAR.map((o) => o.id), frostade: ['garage-syd', 'kupa'], rum: { kok: 0.85, kontor: 0.45 }, takfonster, uterum: { stil: '64', ljus: 0.3 } },
    stakar: [['kok', -0.75], ['gavel-n-1', 0], ['gavel-n-2', 0]], stjarna: 'kontor'
  }, ctx, l)
  const f: Farger = { fasad: farg(fasad), tak: farg('#985a4c'), vind: farg('#414b52'), foder: farg(mork), ranna: farg('#25282b') }, h = new Hus(l, plats, true, f, 640), g = new Hus(l, ram66, true, { ...f, vind: farg('#1d1f22') }, 641), pryd = farg('#5b676e')
  const { bredd: B, gavelUtsprang: Q, nock, djup: D } = M
  gavelprydnad(h, [B + Q - 0.03, nock, -D / 2], Z, X, 1.28, pryd)
  gavelprydnad(h, [M.frontespis.bredd / 2, M.frontespis.nock, M.utbygg.djup + M.frontespis.utsprang - 0.03], X, Z, 0.95, pryd)
  gavelprydnad(h, [-Q + 0.03, nock, -D / 2], Z, NX, 1.28, pryd)
  // Vågrät list mitt på gavlarna
  for (const [x, n] of [[B, 1], [0, -1]]) h.block([n > 0 ? x : x - 0.032, n > 0 ? x + 0.032 : x, n > 0 ? 2.25 : 2.7, n > 0 ? 2.36 : 2.81, -D + 0.02, -0.02], pryd, 0.9, 0.7, '')
  // Parabol på södra gaveln
  {
    const n = h.D(X), p = h.W([B + 0.68, 3.5, -8.7]), a = enhet(plus(plus(n, Y, 0.45), h.D(Z), 0.55)), e1 = enhet(kryss(Y, a)), e2 = kryss(e1, a), c = farg('#cfd2d2'), pr: [number, number][] = [[0.001, 0], [0.14, 0.012], [0.27, 0.042], [0.38, 0.088]]
    l.vagg.svarv(p, pr, 18, ton(c, 0.8), LACK, [e1, a, e2]); l.vagg.svarv(p, [...pr].reverse(), 18, c, LACK, [e1, a, e2])
    const v = h.W([B, 3.35, -8.7])
    l.vagg.ror([v, plus(v, n, 0.5), plus(plus(v, n, 0.56), Y, 0.08), plus(p, a, -0.01)], 0.02, 6, farg('#a9adae'), LACK)
    const m = plus(plus(p, a, 0.42), Y, -0.08); l.vagg.ror([plus(plus(p, e2, 0.3), a, 0.04), plus(p, a, 0.3), m], 0.011, 5, farg('#a9adae'), LACK); l.vagg.ror([m, plus(m, a, -0.09)], 0.03, 8, farg('#dcdcd8'), LACK, true)
  }
  // Uteplatsen: runt bord, två stolar, krukor och svart matta
  const vit = farg('#dcdcd6'), bo = g.W([19.6, 0, 0.92])
  l.vagg.svarv(bo, [[0.001, 0.705], [0.33, 0.705], [0.345, 0.715], [0.345, 0.728], [0.33, 0.735], [0.001, 0.735]], 24, vit, LACK)
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.4, c = Math.cos(a), s = Math.sin(a); l.vagg.ror([plus(bo, [c * 0.27, 0, s * 0.27]), plus(bo, [-c * 0.05, 0.36, -s * 0.05]), plus(bo, [-c * 0.24, 0.7, -s * 0.24])], 0.011, 5, vit, LACK) }
  l.vagg.svarv(plus(bo, Y, 0.735), [[0.05, 0], [0.075, 0.09], [0.066, 0.09], [0.001, 0.08]], 10, farg('#c9c4b8'), LACK)
  stol(g, 18.75, 0.95, 1.5); stol(g, 20.42, 1.05, -1.7)
  kruka(g, 17.97, 0.62, 0.17, 0.3, farg('#e2e1dc'), 26, 0.55, 5); kruka(g, 21.0, 0.55, 0.19, 0.36, farg('#26282a'), 34, 0.95, 9); kruka(g, 20.98, 1.05, 0.12, 0.22, farg('#d8d7d1'), 14, 0.3, 12)
  g.block([21.25, 22.75, 0, 0.016, 0.12, 1.0], farg('#141516'), 0.8, 0.95)
  // Svart plåtskorsten strax bakom nocken, med välvd huv och grå plåt i taket
  {
    const x0 = 3.2, x1 = 3.85, z0 = -5.95, z1 = -5.3, y = 8.2, svart = farg('#1d1f21'), sida: V4 = [0.2, 0.1, 1, 0.5], n = enhet([0, 1, -TAN]), P = (x: number, z: number): V3 => h.W([x, nock - TAN * Math.abs(z + D / 2) + 0.09, z])
    l.vagg.yta([P(x0 - 0.2, z0 - 0.28), P(x1 + 0.2, z0 - 0.28), P(x1 + 0.2, z1 + 0.08), P(x0 - 0.2, z1 + 0.08)], h.D(n), h.D(X), h.D([0, TAN, 1]), farg('#9b9e9d'), LACK)
    h.block([x0, x1, 6.4, y, z0, z1], svart, 1, 0.5)
    h.block([x0 - 0.04, x1 + 0.04, y - 0.1, y, z0 - 0.04, z1 + 0.04], svart, 1, 0.5)
    const m = 8, q = (k: number, x: number): V3 => { const a = (k / m) * Math.PI; return h.W([x, y + 0.03 + Math.sin(a) * 0.23, (z0 + z1) / 2 - Math.cos(a) * 0.35]) }
    for (let k = 0; k < m; k++) { const a = ((k + 0.5) / m) * Math.PI; l.vagg.yta([q(k, x0), q(k, x1), q(k + 1, x1), q(k + 1, x0)], h.D([0, Math.sin(a), -Math.cos(a)]), h.D(X), h.D(Z), svart, sida); for (const [x, v] of [[x0, NX], [x1, X]] as [number, V3][]) l.vagg.yta([h.W([x, y, (z0 + z1) / 2]), q(k, x), q(k + 1, x)], h.D(v), h.D(Z), Y, svart, sida) }
  }
  // Uteköket: svart pulttak på stolpar, vit bröstning mot tomten och glesa ribbor runt om (nr 66:s ram, mark 0)
  {
    const x0 = 17.4, x1 = 22.85, z0 = -20.85, z1 = -18.1, s = farg('#1f2022'), gra = farg('#6f757a'), w = 0.05, zv = -20.45
    const ribbor = (a: [number, number], b: [number, number], topp: number, c: V3, steg = 0.125, hojd = 0.095) => {
      const langsX = a[1] === b[1], L = Math.abs(langsX ? b[0] - a[0] : b[1] - a[1]), n = Math.max(1, Math.round(L / 1.8)), p0 = Math.min(langsX ? a[0] : a[1], langsX ? b[0] : b[1])
      for (let y = topp - hojd; y > 0.06; y -= steg) g.block(langsX ? [p0, p0 + L, y, y + hojd, a[1] - 0.012, a[1] + 0.012] : [a[0] - 0.012, a[0] + 0.012, y, y + hojd, p0, p0 + L], c, 0.9, 0.7, '')
      for (let k = 0; k <= n; k++) { const q = p0 + (L * k) / n; g.block(langsX ? [q - 0.035, q + 0.035, 0, topp, a[1] + 0.012, a[1] + 0.08] : [a[0] + 0.012, a[0] + 0.08, 0, topp, q - 0.035, q + 0.035], c, 0.9, 0.7) }
    }
    for (const x of [17.95, 20.1, 22.2]) for (const z of [zv, -18.45]) g.block([x - w, x + w, 0, z === zv ? 1.93 : 2.24, z - w, z + w], s)
    g.block([17.95, 22.2, 0, 1.5, zv - 0.06, zv + 0.06], farg('#d9d8d2'), 0.9, 0.9)
    g.block([18.2, 21.9, 0, 0.88, zv + 0.06, zv + 0.68], farg('#c9c8c2'), 0.9, 0.7); g.block([18.15, 21.95, 0.88, 0.92, zv + 0.06, zv + 0.72], farg('#2b2c2e'), 0.9, 0.7)
    ribbor([22.2, zv], [24, zv], 1.5, gra); ribbor([24, zv], [24, -16.8], 1.5, gra)
    ribbor([17.95, -10.45], [17.95, -16.5], 1.35, s); ribbor([17.95, -16.5], [17.95, -18.4], 1.9, s)
    const c: V3[] = [[x0, 2, z0], [x1, 2, z0], [x1, 2.4, z1], [x0, 2.4, z1]], n = enhet([0, z1 - z0, -0.4]), papp = farg('#2c2e31')
    l.vagg.yta(c.map(g.W), g.D(n), g.D(X), g.D(Z), papp, [0, 0.28, 0.95, 0.93]); l.vagg.yta(c.map((p) => g.W(plus(p, Y, -0.12))), [0, -1, 0], g.D(X), g.D(Z), s, [0, 0.28, 0.6, 0.9])
    for (const [i, j, e] of [[0, 1, NZ], [1, 2, X], [2, 3, Z], [3, 0, NX]] as [number, number, V3][]) l.vagg.yta([c[i], c[j], plus(c[j], Y, -0.13), plus(c[i], Y, -0.13)].map(g.W), g.D(e), g.D([e[2], 0, -e[0]]), Y, s, LACK)
    g.snotacke(c[3], c[2], enhet([0, -0.4, z0 - z1]), n, Math.hypot(0.4, z1 - z0), 0, [true, true])
    // Ljusgrått plank av stående brädor norr om plattorna
    for (let x = 28.9; x < 31.8; x += 0.125) g.block([x, x + 0.115, 0.05, 1.6 + ((x * 37) % 1) * 0.006, -16.42, -16.395], farg('#8b9294', 0.92 + ((x * 91) % 1) * 0.16), 0.9, 0.85)
    for (const y of [0.4, 1.25]) g.block([28.9, 31.8, y, y + 0.09, -16.395, -16.35], farg('#7d8385'), 0.9, 0.85, '')
  }
  // Sken från entrélampan och fönstren
  sken(l, h.W([ENTRELAMPA.x, 1.62, 0.05]), h.D(Z), 1.9, 2, h.belyst(0.7), 0)
  for (const [x, z, a, b, sno] of [[5.6, 1.5, 2.6, 2.4, 0.04], [2.2, 4.4, 2.6, 2.2, 0.16], [7.9, 1.6, 1.7, 1.9, 0.04]]) marksken(l, h.W([x, 0, z]), a, b, ton(VARMT, 0.55), marken(64, sno)) // köksfönstret lyser på gräsmattan, de andra på skottade plattor
  // Slinga runt stolpen vid entrén
  const p: V3[] = []; for (let k = 0; k <= 30; k++) { const a = k * 0.95; p.push([M.stolpe.x + Math.cos(a) * 0.115, 0.25 + k * 0.07, M.stolpe.z + Math.sin(a) * 0.115]) }
  h.slinga(p, 0.09)
  return del
}

/** Nr 68. Utan `ctx` byggs huskroppen i förenklad form (låg kvalitet). */
export async function skapa68(ctx: Sammanhang | null, l: Lager, h68: HusA): Promise<Del | null> {
  const plats = h68.plats
  const oppningar = OPPNINGAR.filter((o) => !['garage', 'garage-syd', 'bak-dorr'].includes(o.id)).map(byt('kontor', { luft: 2, b: 1.3 })).map(byt('bak-1', { mitt: 8.2, y: 0.75, b: 1.4, h: 1.4, luft: 2 }))
  const del = ctx && await husUrSats({
    plats, oppningar,
    spec: { farger: { fasad: SVART68, foder: '#eceae4', vindskiva: '#eeede9', stolpe: '#e9e7e1', sockel: '#7f7e79', tak: '#8c5044', plat: '#8f4540' }, spegel: true, garage: 'carport', oppningar, takfonster: [], huvar: [{ x: 0.62, z: -0.82 }], entrelampa: ENTRELAMPA, bak: false, ljus: 0, detalj: 'fjarr', fro: 68 },
    opp: { foder: 0xe6e6e2, karm: 0xe9e9e6, dorr: 0x2c2e31, smyg: 0xdcdcd8, morkSmyg: [], frostade: ['gavel-n-3'], rum: { kok: 0.7 }, takfonster: [] },
    stakar: [['kok', 0.7], ['kontor', 0.32]], stjarna: 'kok-nord'
  }, ctx, l)
  if (!ctx) husA(l, { ...h68, garage: 'carport', takkupa: false }, true, '#8c5044')
  const svart = farg(SVART68), vit = farg('#e6e5df'), h = new Hus(l, plats, true, { fasad: svart, tak: farg('#8c5044'), vind: VIT, foder: VIT, ranna: VIT }, 680), g0 = -M.garage.bredd, zb = -4.92, ze = -7.2, zs = -9.6
  // Boden längst in i carporten: vit liggande panel, sedan husets svarta panel med ett litet fönster
  h.vagg([[g0, 0.03, zb], [0, 0.03, zb], [0, 2.36, zb], [g0, 2.36, zb]], Z, vit, { panel: 0.5, sockel: false, takfot: 2.5 })
  h.vagg([[g0 - 0.01, 0.03, ze], [g0 - 0.01, 0.03, zb], [g0 - 0.01, 2.36, zb], [g0 - 0.01, 2.36, ze]], NX, vit, { panel: 0.5, sockel: false })
  h.vagg([[g0, 0, zs], [g0, 0, ze], [g0, 2.36, ze], [g0, 2.36, zs]], NX, svart)
  h.block([g0 - 0.04, g0 + 0.02, 0.05, 2.36, ze - 0.06, ze + 0.06], VIT); h.block([g0 - 0.045, g0 + 0.02, 2.33, 2.4, zs, 0.2], VIT, 0.95, 0.6, ''); h.knut(g0, zs, -1, -1, 2.36)
  h.block([g0 - 0.045, g0 + 0.05, 0.03, 2.36, zb - 0.02, zb + 0.05], VIT)
  h.fonster([g0, 1.12, -8.45], NX, 0.82, 0.86, { slag: MORK })
  h.block([g0 - 0.2, g0, 2.62, 2.72, -7.55, -7.2], SVART, 0.9, 0.4, '')
  // Kupan på baksidan, samma som på nr 66
  {
    const K = { x0: 0.52, x1: 5.76, fot: 5.22, lut: 27.4, z0: -10.5, sida: 0.42 }, kt = Math.tan((K.lut * Math.PI) / 180), z1 = -M.djup - M.takfotUtsprang + (K.fot - M.takfot + (kt * (K.x1 - K.x0)) / 2) / TAN, a = K.x0 + K.sida, b = K.x1 - K.sida, zk = -10.05, kh = K.fot + kt * K.sida - 0.17
    h.sadeltak({ r: { x0: K.x0, x1: K.x1, z0: K.z0, z1 }, langs: 'z', fot: K.fot, lutning: K.lut, gavel: [true, false], rannor: [[K.z0 + 0.05, -7.8], [K.z0 + 0.05, -7.8]] })
    h.vagg([[a, 3.1, zk], [b, 3.1, zk], [b, kh, zk], [(a + b) / 2, kh + (kt * (b - a)) / 2, zk], [a, kh, zk]], NZ, svart, { sockel: false })
    for (const [x, n] of [[a, NX], [b, X]] as [number, V3][]) h.vagg([[x, 3.1, zk], [x, kh, zk], [x, kh, -7.2], [x, 3.1, -7.2]], n, svart, { sockel: false })
    h.knut(a, zk, -1, -1, K.fot - 0.1, 3.3); h.knut(b, zk, 1, -1, K.fot - 0.1, 3.3)
    h.fonster([(a + b) / 2, 4.0, zk], NZ, 1.7, 1.1, { luft: 2, ljus: 0.5 })
  }
  // Uterum med vitt skivtak
  {
    const x0 = -0.62, x1 = 3.7, z0 = -14.7, z1 = -10.9, wx = -0.3, wz = -14.3, d: V4 = [0, 0.33, 0.95, 0.5], tak = farg('#e8e8e4'), yy = (z: number) => 2.62 + 0.04 * (z - z0)
    h.vagg([[wx, 0, wz], [wx, 0, -M.djup], [wx, 2.62, -M.djup], [wx, 2.5, wz]], NX, svart); h.vagg([[wx, 0, wz], [3.4, 0, wz], [3.4, 2.5, wz], [wx, 2.5, wz]], NZ, svart); h.vagg([[3.4, 0, wz], [3.4, 0, -M.djup], [3.4, 2.62, -M.djup], [3.4, 2.5, wz]], X, svart)
    h.knut(wx, wz, -1, -1, 2.5)
    const m = 5, n = enhet([0, 1, -0.04])
    for (let k = 0; k < m; k++) { const a = x0 + ((x1 - x0) * k) / m, b = x0 + ((x1 - x0) * (k + 1)) / m - 0.012, y = k % 2 ? 0.004 : 0; l.vagg.yta([[a, yy(z0) + y, z0], [b, yy(z0) + y, z0], [b, yy(z1) + y, z1], [a, yy(z1) + y, z1]].map((p) => h.W(p as V3)), h.D(n), h.D(X), h.D(Z), ton(tak, 0.96 + 0.05 * ((k * 7) % 3)), d) }
    l.vagg.yta([[x0, yy(z0) - 0.03, z0], [x1, yy(z0) - 0.03, z0], [x1, yy(z1) - 0.03, z1], [x0, yy(z1) - 0.03, z1]].map((p) => h.W(p as V3)), [0, -1, 0], h.D(X), h.D(Z), tak, [0, 0.33, 0.6, 0.7])
    for (const [a, b, e] of [[[x0, z0], [x1, z0], NZ], [[x0, z0], [x0, z1], NX], [[x1, z0], [x1, z1], X]] as [number[], number[], V3][]) l.vagg.yta([[a[0], yy(a[1]) + 0.035, a[1]], [b[0], yy(b[1]) + 0.035, b[1]], [b[0], yy(b[1]) - 0.16, b[1]], [a[0], yy(a[1]) - 0.16, a[1]]].map((p) => h.W(plus(p as V3, e, 0.012))), h.D(e), h.D([e[2], 0, -e[0]]), Y, VIT, d)
    h.fonster([wx, 0.78, -12.6], NX, 1.85, 1.3, { luft: 3, ljus: 0.35, gardin: 0 }); h.fonster([1.5, 0.3, wz], NZ, 2.2, 1.9, { luft: 2, ljus: 0.35 })
    h.snotacke([x1, yy(z0), z0], [x0, yy(z0), z0], enhet([0, 0.04, 1]), n, z1 - z0, 0, [true, true])
    const r = h.W([-0.62, 0, -13.35]); l.vagg.ror([plus(r, Y, 0.35), plus(r, Y, 3.85)], 0.075, 10, SVART, [0, 0.3, 0.95, 0.4], true); l.vagg.svarv(plus(r, Y, 3.85), [[0.075, 0], [0.13, 0.05], [0.13, 0.08], [0.001, 0.13]], 12, farg('#c9cbcb'), LACK)
  }
  if (ctx) sken(l, h.W([ENTRELAMPA.x, 1.62, 0.05]), h.D(Z), 1.9, 2, h.belyst(0.7), 0)
  for (const [x, z, a, b] of [[5.6, 1.5, 2.6, 2.4], [2.2, 4.4, 2.6, 2.2]]) marksken(l, h.W([x, 0, z]), a, b, ton(VARMT, 0.55), marken(68, 0.04))
  // Slinga längs carportens tak mot gatan och upp längs gaveln
  const G = M.garage, gn = -G.bredd - 0.36
  h.slinga([[gn, G.takfot - 0.13, 0.4], [gn, G.nock - 0.18, G.nockZ], [gn, G.takfot - 0.13, 2 * G.nockZ - 0.4]], 0.3)
  return del
}

/** Boden bakom garaget på nr 66:s tomt: tegelklätt pulttak och vit liggande panel. */
export function bodenPa66(l: Lager, ram66: Plats) {
  const g = new Hus(l, ram66, true, { fasad: VIT, tak: farg('#a55f50'), vind: farg('#25272a'), foder: VIT, ranna: SVART }, 661), vit = farg('#dcdbd5'), x0 = -4.4, x1 = -2.2, z0 = -14.0, z1 = -10.85, lut = Math.atan2(0.5, 2.55), fot = 1.55, topp = (x: number) => fot + Math.tan(lut) * (x + 4.6) - 0.1
  for (const [n, a, b] of [[Z, [x0, z1], [x1, z1]], [NZ, [x1, z0], [x0, z0]], [X, [x1, z1], [x1, z0]], [NX, [x0, z0], [x0, z1]]] as [V3, number[], number[]][]) g.vagg([[a[0], 0.04, a[1]], [b[0], 0.04, b[1]], [b[0], topp(b[0]), b[1]], [a[0], topp(a[0]), a[1]]], n, vit, { panel: 0.5, sockel: false })
  for (const [x, z, sx, sz] of [[x0, z0, -1, -1], [x1, z0, 1, -1], [x0, z1, -1, 1], [x1, z1, 1, 1]]) g.knut(x, z, sx, sz, topp(x) - 0.02, 0.04)
  g.pulttak({ x0: -4.6, x1: -2.05, z0: -14.15, z1: -10.7 }, fot, lut)
}
