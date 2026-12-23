// Bodar och uthus på tomterna, avlästa ur flygfotot. Byggs med samma räkning som husen.
import { farg, ton, type V3, type V4 } from '../../hus/geo'
import { BETONG, SVART, type Lager } from '../../grannar/enkelhus'
import { HUSA, HUSB, hojd, TOMTER, type P2 } from '../data'
import { Rit, type Grad, type Platar } from './bygg'
import { former, ladform, tillRam, type Ram, type Sida, type Tillagg } from './form'
import { malat, tegelton } from './hus'

/** Bodarna på 64 och 66 byggs i grannar/nara.ts. */
const BYGGDA = new Set([64, 66])
/** Öppna redskapsskjul, sedda i flygfotot: [nr, ordning på tomten] och den öppna änden i världens riktning. */
const OPPNA: { nr: number; i: number; mot: P2 }[] = [{ nr: 2, i: 0, mot: [-0.86, -0.5] }]
/** Bodar med låga plåttak som faller åt ett håll, sedda i drönarfilmen. */
const PLATTAK: Record<number, string> = { 5: '#8c2536' }
export const bodlista = () => TOMTER.filter((t) => !BYGGDA.has(t.nr)).flatMap((t) => t.bodar.map((b, i) => ({ nr: t.nr, i, ...b })))

export function byggBod(l: Lager, b: ReturnType<typeof bodlista>[number], grad: Grad) {
  const p = b.poly, n = p.length, o: P2 = [p.reduce((s, q) => s + q[0], 0) / n, p.reduce((s, q) => s + q[1], 0) / n], hus = HUSA.find((h) => h.nr === b.nr)?.plats.o ?? HUSB.find((h) => h.nr === b.nr)!.delar[0].poly[0]
  // Dörren vetter mot huset
  const v = Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]), mot: P2 = [hus[0] - o[0], hus[1] - o[1]]
  let ez: P2 = [0, 1], bast = -Infinity
  for (let i = 0; i < 4; i++) { const a = v + (i * Math.PI) / 2, e: P2 = [Math.cos(a), Math.sin(a)], k = e[0] * mot[0] + e[1] * mot[1]; if (k > bast) { bast = k; ez = e } }
  const ram: Ram = { o, ez, ex: [ez[1], -ez[0]], s: 1 }, q = p.map((z) => tillRam(ram, z)), X = q.map((z) => z[0]).sort((a, c) => a - c), Z = q.map((z) => z[1]).sort((a, c) => a - c), r = { x0: (X[0] + X[1]) / 2, x1: (X[2] + X[3]) / 2, z0: (Z[0] + Z[1]) / 2, z1: (Z[2] + Z[3]) / 2 }, B = r.x1 - r.x0, T = r.z1 - r.z0
  const nk = b.nock?.map((z) => tillRam(ram, z)), langs = nk ? (Math.abs(nk[0][0] - nk[1][0]) > Math.abs(nk[0][1] - nk[1][1]) ? 'x' : 'z') : B >= T ? 'x' : 'z', kort = langs === 'x' ? T : B, lag = b.hojd < 1.6, stor = B * T > 40
  const fot = lag ? b.hojd - 0.06 : b.nock ? b.hojd : Math.min(b.hojd, 2.35) - 0.12, nock = b.nockhojd ?? (lag ? b.hojd : fot + kort * 0.5 * (b.tak === 'svart' ? 0.3 : 0.42)), y0 = Math.min(...p.map((z) => hojd(z[0], z[1]))) + 0.03
  const till: Tillagg[] = [], op = OPPNA.find((e) => e.nr === b.nr && e.i === b.i)
  if (!lag) {
    till.push({ del: 0, sida: 'z1', vid: stor ? B * 0.22 : 0, slag: 'dorr', y: 0.04, b: 0.88, h: Math.min(1.9, fot - 0.2), farg: b.farg === '#8E2323' ? '#e9e8e3' : undefined })
    if (B > 3.4) till.push({ del: 0, sida: 'z1', vid: B * 0.32, slag: 'fonster', y: 1.05, b: 0.6, h: 0.6 })
    if (grad) till.push({ del: 0, sida: 'x1', vid: 0, slag: 'fonster', y: 1.05, b: 0.6, h: 0.6 })
  }
  let oppen: { sida: 'x0' | 'x1' | 'z0' | 'z1'; djup: number } | undefined
  if (op) { const a = op.mot[0] * ram.ex[0] + op.mot[1] * ram.ex[1], c = op.mot[0] * ram.ez[0] + op.mot[1] * ram.ez[1]; oppen = Math.abs(a) > Math.abs(c) ? { sida: a > 0 ? 'x1' : 'x0', djup: B * 0.42 } : { sida: c > 0 ? 'z1' : 'z0', djup: T * 0.42 } }
  const rott = PLATTAK[b.nr], w = rott && former().find((q) => q.hus.nr === b.nr)!.ram.ex, hx = w ? w[0] * ram.ex[0] + w[1] * ram.ex[1] : 0, hz = w ? w[0] * ram.ez[0] + w[1] * ram.ez[1] : 0, hog: Sida = Math.abs(hx) > Math.abs(hz) ? (hx > 0 ? 'x1' : 'x0') : hz > 0 ? 'z1' : 'z0', fall = hog[0] === 'x' ? B : T
  const f = ladform(b.nr, ram, y0, [rott ? { r, langs: hog[0] === 'x' ? 'z' : 'x', fot: b.hojd - 0.15, nock: b.hojd - 0.15 + fall * 0.14, slag: 'pulpet', ut: [0.12, 0.12], hog } : { r, langs, fot, nock, slag: lag ? 'platt' : 'sadel', ut: lag ? [0.04, 0.04] : stor ? [0.4, 0.3] : [0.2, 0.18], oppen }], till)
  const fasad = malat(b.farg ?? '#E4E4E0'), vit = malat('#f0f0ec'), mork = Math.max(...fasad) < 0.6, svart = b.tak === 'svart'
  const plat: Platar = rott ? { 0: { c: farg(rott), fals: true } } : b.takfarg ? { 0: { c: farg(b.takfarg, 0.85), fals: true } } : svart ? { 0: { c: farg('#2b2c2e') } } : lag ? { 0: { c: farg('#4d5052') } } : {}
  const k = new Rit(l, ram, y0, grad ? 1 : 0, { fasad, foder: mork && b.farg !== '#8E2323' ? ton(fasad, 1.25) : vit, vind: mork && b.farg !== '#8E2323' ? ton(fasad, 1.2) : vit, kapa: svart ? farg('#1f2022') : ton(vit, 0.86), sockel: BETONG, tak: tegelton('#C69084'), ranna: svart ? farg('#1f2022') : (ton(vit, 0.9) as V3), stolpe: vit, dorr: ton(fasad, 0.92), port: vit, bage: vit }, b.nr * 31 + b.i)
  k.grov = true
  k.lakt = grad ? 'fram' : 'inga'
  k.kupor = grad ? 'fram' : 'inga'
  for (const w of f.vaggar) k.vagg(f, w)
  if (!lag) k.knutar(f)
  k.tak(f, plat); k.nockar(f, plat)
  if (lag) { // sopkärlsskåp: ett lock per kärl, luckor med ram och ett mörkt mellanrum under locken
    const m = Math.max(2, Math.round(B / 0.9)), w = B / m, lock = ton(fasad, 1.05), ram_ = ton(fasad, 0.72), D: V4 = [0, 0.15, 0.95, 0.5]
    k.block([r.x0 + 0.01, r.x1 - 0.01, fot - 0.2, fot - 0.02, r.z0 + 0.01, r.z1 - 0.01], farg('#26282a'), [0, 0.1, 0.6, 0.8])
    for (let i = 0; i < m; i++) { const x = r.x0 + i * w; k.block([x + 0.008, x + w - 0.008, fot - 0.02, fot + 0.025, r.z0 - 0.05, r.z1 + 0.05], lock, D, ''); k.block([x + w / 2 - 0.09, x + w / 2 + 0.09, fot + 0.005, fot + 0.02, r.z0 - 0.075, r.z0 - 0.05], SVART, D) }
    for (const [z, d] of [[r.z0, -1], [r.z1, 1]]) { const L = (x0: number, x1: number, e0: number, e1: number, ut: number) => k.block([x0, x1, e0, e1, Math.min(z - d * 0.04, z + d * ut), Math.max(z - d * 0.04, z + d * ut)], ram_, D); for (let i = 0; i <= m; i++) L(Math.max(r.x0, r.x0 + i * w - 0.045), Math.min(r.x1, r.x0 + i * w + 0.045), 0.08, fot - 0.16, 0.012); L(r.x0, r.x1, fot - 0.22, fot - 0.12, 0.016); L(r.x0, r.x1, 0.08, 0.17, 0.016) }
    k.snoplatta([r.x0, fot + 0.02, r.z1], B, [1, 0, 0], [0, 0, -1], [0, 1, 0], T, 0, [true, true])
  }
  else k.kanter(f, plat)
  if (stor) k.stupror(f, 2)
  if (!lag) k.snotak(f)
  for (const q of f.fack) k.fack(f, q, 0.15)
  k.klar()
}
