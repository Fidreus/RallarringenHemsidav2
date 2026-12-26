// Fönster, dörr, port och takfönster. Allt byggs i öppningens egen ram: hålets mitt i x, underkant y = 0, väggens utsida z = 0.
import { BoxGeometry, Color, CylinderGeometry, Matrix4, Path, Shape, ShapeGeometry, SphereGeometry } from 'three/webgpu'
import { MATT, takhojd, type Oppning } from '../hus/matt'
import { STEG } from '../tomt'
import type { Samling } from './geo'

export interface Delar { ute: Samling; inne: Samling; glas: Samling; takglas: Samling; sno: Samling }
export interface Farger {
  foder: Color; foderTopp: Color; karm: Color; smyg: Color; dorr: Color; port: Color; bleck: Color
}
type Slump = () => number

const F_UT = 0.115 //    foder utanför hålet
const F_IN = 0.04 //     foder innanför hålets kant (täcker karmen)
const F_HOJD = 0.15 //   överstyckets höjd
const VAGG = 0.25
const MORK = new Color(0.012, 0.013, 0.016)
const STAL = new Color(0.62, 0.61, 0.58)

/** Mått på en båge: vit karm som syns, bågens bredd, hur långt in den sitter. */
export function fonstermatt(op: Pick<Oppning, 'slag' | 'b' | 'h' | 'luft'>) {
  const smal = op.slag === 'sidoljus'
  const T = smal ? 0.014 : 0.035, KA = smal ? 0.004 : 0.026, BA = smal ? 0.034 : 0.056, D = smal ? -0.05 : -0.085
  const n = op.luft ?? 1, post = 0.03, x0 = -op.b / 2 + T + KA, bredd = (op.b - 2 * (T + KA) - (n - 1) * post) / n
  return {
    T, KA, BA, D, post, glas: D - 0.014, bakkant: -0.165,
    under: 0.03, topp: op.h - T,
    lufter: Array.from({ length: n }, (_, k) => ({ x0: x0 + k * (bredd + post), x1: x0 + k * (bredd + post) + bredd, y0: 0.03 + KA, y1: op.h - T - KA }))
  }
}

/** Foder runt en öppning. `grannar` = sidoljus som delar överstycke med dörren. */
export function foder(s: Samling, op: Oppning, f: Farger, sida?: { op: Oppning; dx: number; dy: number }) {
  const dorr = op.slag === 'dorr' || op.slag === 'garageport' || op.slag === 'altandorr', inn = op.slag === 'dorr' ? 0.01 : F_IN
  const { b, h } = op, v0 = -b / 2 - F_UT, v1 = -b / 2 + inn, golv = dorr ? -op.y + 0.015 : -0.155
  const hoger = sida ? sida.dx + sida.op.b / 2 : b / 2, topp = h - inn
  const tra = (farg: Color) => s.med({ farg, grov: 0.55, adring: 0.55, extra: 0.9 })
  tra(f.foder)
  s.lada(v0, golv, 0, v1, topp, 0.032, { fas: 0.0035, utan: 'z-' })
  if (sida) {
    s.lada(b / 2 - inn, golv, 0, sida.dx - sida.op.b / 2 + F_IN * 0.35, topp, 0.032, { fas: 0.0035, utan: 'z-' })
    s.lada(sida.dx - sida.op.b / 2 + F_IN * 0.35, sida.dy - 0.12, 0, hoger - F_IN * 0.35, sida.dy + 0.002, 0.029, { fas: 0.0035, utan: 'z-' })
    s.lada(hoger - F_IN * 0.35, sida.dy - 0.155, 0, hoger + F_UT, topp, 0.032, { fas: 0.0035, utan: 'z-' })
  } else {
    s.lada(b / 2 - inn, golv, 0, b / 2 + F_UT, topp, 0.032, { fas: 0.0035, utan: 'z-' })
    if (!dorr) s.lada(v1, -0.118, 0, b / 2 - inn, 0.004, 0.029, { fas: 0.0035, utan: 'z-' })
  }
  tra(f.foderTopp)
  s.lada(v0 - 0.016, topp, 0, hoger + F_UT + 0.016, topp + F_HOJD, 0.041, { fas: 0.004, utan: 'z-' })
  // Täckbleck ovanpå, med liten droppnäsa.
  s.med({ farg: f.bleck, grov: 0.42, extra: 1 })
  s.lada(v0 - 0.022, topp + F_HOJD, 0, hoger + F_UT + 0.022, topp + F_HOJD + 0.004, 0.053, { utan: 'z-' })
  s.lada(v0 - 0.022, topp + F_HOJD - 0.01, 0.0515, hoger + F_UT + 0.022, topp + F_HOJD, 0.053)
}

function droppbleck(s: Samling, x0: number, x1: number, bak: number, f: Farger, sno: number, glod: number) {
  s.med({ farg: f.bleck, grov: 0.38, extra: sno, glod: glod * 0.5 })
  const p = [[bak, 0.034], [0.05, 0.011], [0.0545, 0.007], [0.0545, -0.013], [0.049, -0.015], [0.049, 0.004], [bak, 0.026]]
  for (let k = 0; k + 1 < p.length; k++) {
    const [za, ya] = p[k], [zb, yb] = p[k + 1]
    s.ruta([x0, yb, zb], [x1, yb, zb], [x1, ya, za], [x0, ya, za])
  }
  // Uppvikta gavlar mot fodren.
  for (const x of [x0, x1]) {
    const a: [number, number, number] = [x, 0.0, bak], b: [number, number, number] = [x, -0.013, 0.0545], c: [number, number, number] = [x, 0.02, 0.0545], d: [number, number, number] = [x, 0.045, bak]
    s.ruta(b, a, d, c)
    s.ruta(a, b, c, d)
  }
}

function limpa(s: Samling, x0: number, x1: number, z0: number, z1: number, y: (z: number) => number, h: number, r: Slump, grovt: boolean) {
  const a = r() * 9, b = r() * 9, L = x1 - x0, kant = (u: number, l: number, rr: number) => Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - Math.min(u, 1 - u) * l / rr) ** 2))
  const nx = Math.max(6, Math.round(L / (grovt ? 0.17 : 0.08)))
  s.falt(nx, grovt ? 4 : 5, (u, v) => {
    const uu = Math.min(1, Math.max(0, u)), vv = Math.min(1, Math.max(0, v)), x = x0 + u * L, z = z1 + v * (z0 - z1)
    const hh = h * kant(uu, L, 0.05) * Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - (vv * (z1 - z0)) / 0.045) ** 2)) * (0.86 + 0.14 * Math.sin(x * 9 + a) * Math.sin(x * 3.7 + b))
    return [x, y(z) + hh + 0.001, z + (vv < 0.02 ? 0.006 * Math.sin(x * 14 + b) : 0), hh]
  })
}

/** Fönster eller sidoljus: smyg, karm, bågar, glas och insidans vita smyg. */
export function fonster(d: Delar, op: Oppning, f: Farger, o: { mork: boolean; frostad: boolean; bank: number; plisse: boolean; glod: number; sno: number; fin: boolean; grovt: boolean }, r: Slump) {
  const m = fonstermatt(op), { b, h } = op, { T, KA, BA, D } = m, s = d.ute
  const xi = b / 2 - T
  // Smygens utsida. På utbyggnaden är den mörk.
  s.med({ farg: o.mork ? f.smyg : f.karm, grov: 0.6, adring: 0.8, glod: o.glod * 0.05 })
  s.ruta([-xi, 0, 0.004], [-xi, 0, D], [-xi, h - T, D], [-xi, h - T, 0.004])
  s.ruta([xi, 0, D], [xi, 0, 0.004], [xi, h - T, 0.004], [xi, h - T, D])
  s.ruta([-xi, h - T, D], [xi, h - T, D], [xi, h - T, 0.004], [-xi, h - T, 0.004])
  droppbleck(s, -xi - 0.012, xi + 0.012, D, f, o.sno, o.glod)
  if (o.sno > 0.5 && o.fin) limpa(d.sno, -xi + 0.005, xi - 0.005, D + 0.004, 0.052, (z) => 0.011 + ((0.05 - z) / (0.05 - D)) * 0.023, 0.03, r, o.grovt)
  if (o.sno > 0.5 && o.fin) limpa(d.sno, -b / 2 - F_UT - 0.018, b / 2 + F_UT + 0.018, 0.002, 0.052, () => h - F_IN + F_HOJD + 0.004, 0.034, r, o.grovt)

  // Karm
  s.med({ farg: f.karm, grov: 0.45, adring: 0.6 })
  s.karm(-xi, m.under, xi, m.topp, [[0, D], [KA, D], [KA, D - 0.014]])
  for (let k = 1; k < m.lufter.length; k++) {
    const x0 = m.lufter[k - 1].x1, x1 = m.lufter[k].x0
    s.lada(x0, m.under + KA, D - 0.02, x1, m.topp - KA, D, { fas: 0.0025, utan: 'z-y+y-' })
  }
  const in_ = d.inne, G = m.glas
  for (const l of m.lufter) {
    // Mörk springa mellan karm och båge, båge med glaslist.
    s.med({ farg: MORK, grov: 0.9 })
    s.karm(l.x0, l.y0, l.x1, l.y1, [[0, D - 0.013], [0.005, D - 0.013]])
    s.med({ farg: f.karm, grov: 0.42, adring: 0.6 })
    s.karm(l.x0, l.y0, l.x1, l.y1, op.slag === 'sidoljus'
      ? [[0.004, D - 0.013], [0.004, D + 0.004], [BA - 0.012, D + 0.004], [BA, G]]
      : [[0.004, D - 0.013], [0.004, D + 0.004], [0.007, D + 0.007], [BA - 0.021, D + 0.007], [BA - 0.019, D + 0.004], [BA - 0.013, D + 0.004], [BA - 0.004, G + 0.004], [BA, G]])
    s.med({ farg: MORK, grov: 0.7 })
    s.karm(l.x0 + BA, l.y0 + BA, l.x1 - BA, l.y1 - BA, [[0, G], [0.0025, G]])
    const gx0 = l.x0 + BA, gx1 = l.x1 - BA, gy0 = l.y0 + BA, gy1 = l.y1 - BA
    if (op.sprojs) {
      const [kol, rad] = op.sprojs
      s.med({ farg: f.karm, grov: 0.45, adring: 0.6 })
      for (let k = 1; k < kol; k++) { const x = gx0 + ((gx1 - gx0) * k) / kol; s.lada(x - 0.012, gy0, G - 0.001, x + 0.012, gy1, G + 0.013, { fas: 0.004, utan: 'z-y+y-' }) }
      for (let k = 1; k < rad; k++) { const y = gy0 + ((gy1 - gy0) * k) / rad; s.lada(gx0, y - 0.012, G - 0.001, gx1, y + 0.012, G + 0.0125, { fas: 0.004, utan: 'z-x+x-' }) }
    }
    if (o.frostad) {
      s.med({ farg: new Color(0.46, 0.52, 0.56), grov: 0.55 })
      s.ruta([gx0, gy0, G - 0.006], [gx1, gy0, G - 0.006], [gx1, gy1, G - 0.006], [gx0, gy1, G - 0.006])
    }
    // Två glas som lutar någon tiondels grad olika: reflexen dubbleras och bryts mellan bågarna, som i verkligheten.
    for (const [z, styr] of o.fin && !o.frostad ? [[G, 1], [G - 0.018, 1]] : [[G, 1]]) {
      const t = 0.0022 * styr, a = (r() - 0.5) * t, c = (r() - 0.5) * t
      d.glas.ruta([gx0, gy0, z - a - c], [gx1, gy0, z + a - c], [gx1, gy1, z + a + c], [gx0, gy1, z - a + c])
    }
    // Insidan av bågen. Den syns genom glaset och lyses av rummet.
    in_.med({ farg: f.karm, grov: 0.5 })
    in_.karm(l.x0, l.y0, l.x1, l.y1, [[BA, G - 0.002], [BA, m.bakkant], [0, m.bakkant]])
  }
  // Uppdragna plisségardiner: ett tunt mörkt band överst i varje luft.
  if (o.plisse) for (const l of m.lufter) {
    const x0 = l.x0 + BA + 0.004, x1 = l.x1 - BA - 0.004, y = l.y1 - BA + 0.006, zg = m.bakkant + 0.012, N = 7, dy = 0.0065
    in_.med({ farg: new Color(0.42, 0.39, 0.34), grov: 0.9 })
    for (let k = 0; k < N; k++) {
      const a = y - k * dy, za = zg + (k % 2 ? 0.018 : 0), zb = zg + (k % 2 ? 0 : 0.018)
      in_.ruta([x0, a - dy, zb], [x1, a - dy, zb], [x1, a, za], [x0, a, za])
    }
    in_.med({ farg: f.karm, grov: 0.4 }).lada(x0, y - N * dy - 0.012, zg - 0.002, x1, y - N * dy, zg + 0.018)
  }
  in_.med({ farg: f.karm, grov: 0.5 })
  in_.karm(-b / 2, 0, b / 2, h, [[T + KA + 0.002, m.bakkant], [0, m.bakkant], [0, -VAGG - 0.013]])
  for (let k = 1; k < m.lufter.length; k++) in_.lada(m.lufter[k - 1].x1 - 0.002, m.under + KA, m.bakkant, m.lufter[k].x0 + 0.002, m.topp - KA, G - 0.01, { utan: 'z+y+y-' })
  // Fönsterbänk
  in_.med({ farg: new Color(0.7, 0.69, 0.66), grov: 0.35 })
  in_.lada(-b / 2 + 0.001, 0.0, -VAGG, b / 2 - 0.001, 0.034, m.bakkant + 0.004, { nat: o.grovt ? 0.6 : 0.16, utan: 'z-y-' })
  if (o.bank > 0) in_.lada(-b / 2 - 0.04, 0.004, -VAGG - o.bank, b / 2 + 0.04, 0.034, -VAGG, { nat: o.grovt ? 0.6 : 0.16 })
}

const cyl = (r: number, l: number, seg = 14, r2 = r) => new CylinderGeometry(r2, r, l, seg)
const lage = (x: number, y: number, z: number, axel: 'x' | 'y' | 'z' = 'y') => new Matrix4().makeTranslation(x, y, z).multiply(axel === 'x' ? new Matrix4().makeRotationZ(Math.PI / 2) : axel === 'z' ? new Matrix4().makeRotationX(Math.PI / 2) : new Matrix4())

/** Halvcirkelformad list: profil [radie, z] svept 180°. */
function bagprofil(s: Samling, cx: number, cy: number, p: [number, number][], seg: number) {
  for (let k = 0; k < seg; k++) {
    const a = (k / seg) * Math.PI, b = ((k + 1) / seg) * Math.PI
    for (let j = 0; j + 1 < p.length; j++) {
      const [r0, z0] = p[j], [r1, z1] = p[j + 1], q = (r: number, t: number, z: number): [number, number, number] => [cx + r * Math.cos(t), cy + r * Math.sin(t), z]
      s.ruta(q(r1, a, z1), q(r0, a, z0), q(r0, b, z0), q(r1, b, z1))
    }
  }
}

/** Enkel vit altandörr med glas upptill och slät fyllning nertill. Utan `luft` är den tät, som garagets bakdörr. */
export function altandorr(d: Delar, op: Oppning, f: Farger, r: Slump) {
  const s = d.ute, { b, h } = op, F = -0.05, x0 = -b / 2 + 0.035, x1 = b / 2 - 0.035, y0 = 0.03, y1 = h - 0.035, st = 0.115, G0 = 0.98, G1 = y1 - 0.13, gx0 = x0 + st, gx1 = x1 - st, vit = () => s.med({ farg: f.karm, grov: 0.45, adring: 0.6 })
  vit().karm(-b / 2, 0, b / 2, h, [[0, 0.02], [0.026, 0.02], [0.026, F - 0.012]])
  s.med({ farg: MORK, grov: 0.9 }).karm(-b / 2, 0, b / 2, h, [[0.026, F - 0.012], [0.04, F - 0.012]])
  s.med({ farg: STAL, grov: 0.45, metall: 0.8 }).lada(-b / 2, -op.y - 0.02, -0.12, b / 2, 0.022, 0.035, { fas: 0.004, utan: 'z-y-' })
  const bla = (a0: number, b0: number, a1: number, b1: number) => vit().ruta([a0, b0, F], [a1, b0, F], [a1, b1, F], [a0, b1, F])
  const spegel = (b0: number, b1: number) => s.karm(gx0, b0, gx1, b1, [[0, F], [0.012, F - 0.012], [0.05, F - 0.012], [0.07, F - 0.004]])
  bla(x0, y0, gx0, y1); bla(gx1, y0, x1, y1); bla(gx0, y0, gx1, 0.17); bla(gx0, G1, gx1, y1)
  const fyll = (b0: number, b1: number) => { spegel(b0, b1); vit().ruta([gx0 + 0.07, b0 + 0.07, F - 0.004], [gx1 - 0.07, b0 + 0.07, F - 0.004], [gx1 - 0.07, b1 - 0.07, F - 0.004], [gx0 + 0.07, b1 - 0.07, F - 0.004]) }
  bla(gx0, G0 - 0.14, gx1, G0)
  fyll(0.17, G0 - 0.14)
  if (op.luft) {
    const z = F - 0.02, t = (r() - 0.5) * 0.002
    vit().karm(gx0, G0, gx1, G1, [[0, F], [0.014, z]])
    s.med({ farg: MORK, grov: 0.7 }).karm(gx0 + 0.014, G0 + 0.014, gx1 - 0.014, G1 - 0.014, [[0, z], [0.0025, z]])
    d.glas.ruta([gx0 + 0.014, G0 + 0.014, z - t], [gx1 - 0.014, G0 + 0.014, z + t], [gx1 - 0.014, G1 - 0.014, z + t], [gx0 + 0.014, G1 - 0.014, z - t])
    d.inne.med({ farg: f.karm, grov: 0.5 }).karm(gx0, G0, gx1, G1, [[0.014, z - 0.002], [0, F - 0.05]])
    for (const [a0, b0, a1, b1] of [[-b / 2, 0, b / 2, G0], [-b / 2, G1, b / 2, h], [-b / 2, G0, gx0, G1], [gx1, G0, b / 2, G1]]) d.inne.ruta([a1, b0, F - 0.05], [a0, b0, F - 0.05], [a0, b1, F - 0.05], [a1, b1, F - 0.05])
  } else fyll(G0, G1)
  // Trycke och lås på den sida som öppnas
  s.med({ farg: STAL, grov: 0.3, metall: 1 }).lada(x0 + 0.035, 0.86, F, x0 + 0.075, 1.1, F + 0.008, { fas: 0.002, utan: 'z-' })
  s.geom(cyl(0.009, 0.05, 8), lage(x0 + 0.055, 1.03, F + 0.03, 'z')).geom(cyl(0.009, 0.12, 8), lage(x0 + 0.105, 1.03, F + 0.052, 'x'))
}

/** Ytterdörr med solfjädersfönster och två fyllningar, efter kvällsfotot. */
export function dorr(d: Delar, op: Oppning, f: Farger, o: { fin: boolean; /** Dörrbladet för sig, så att det går att öppna. */ blad?: Pick<Delar, 'ute' | 'glas'> }, r: Slump) {
  let s = d.ute
  const { b, h } = op, F = -0.05, seg = o.fin ? 28 : 14
  // Karm och tröskel
  s.med({ farg: f.karm, grov: 0.5, adring: 0.7 })
  s.karm(-b / 2, -0.03, b / 2, h, [[0, 0.02], [0.009, 0.02], [0.009, F + 0.004]])
  s.med({ farg: MORK, grov: 0.9 })
  s.karm(-b / 2, -0.03, b / 2, h, [[0.009, F - 0.012], [0.018, F - 0.012]])
  s.med({ farg: STAL, grov: 0.45, metall: 0.8 })
  s.lada(-b / 2, -op.y, -0.12, b / 2, -0.012, 0.03, { fas: 0.004 })
  s.lada(-b / 2 + 0.01, -0.012, -0.12, b / 2 - 0.01, 0.004, -0.02, { fas: 0.003 })

  // Ett blad som svänger ut måste gå fritt över trappstegets stenar (STEG i tomt.ts): tröskeln når upp jämnt med dem, och bladet börjar strax ovanför
  if (o.blad) s.lada(-b / 2 + 0.01, 0, -0.12, b / 2 - 0.01, STEG.h - op.y + 0.002, 0.012, { fas: 0.002 })

  // Dörrblad med hål för fönstret
  s = (o.blad ?? d).ute
  const x = b / 2 - 0.015, y0 = o.blad ? STEG.h - op.y + 0.006 : 0.008, y1 = h - 0.014, cy = 1.51, R = 0.28
  s.med({ farg: f.dorr, grov: 0.4, adring: 0.12, glod: 0.35 }) // ljus som studsar mellan innertaket och plattorna
  const form = new Shape().moveTo(-x, y0).lineTo(x, y0).lineTo(x, y1).lineTo(-x, y1).closePath()
  form.holes.push(new Path().moveTo(-R, cy).lineTo(R, cy).absarc(0, cy, R, 0, Math.PI, false) as Path)
  s.geom(new ShapeGeometry(form, seg), new Matrix4().makeTranslation(0, 0, F))
  s.ruta([-x, y0, F - 0.02], [-x, y0, F], [-x, y1, F], [-x, y1, F - 0.02]).ruta([x, y0, F], [x, y0, F - 0.02], [x, y1, F - 0.02], [x, y1, F])

  // Fyllningar: dubbla lister, låg och hög
  const list: [number, number][] = [[0, F], [0.004, F + 0.007], [0.011, F + 0.009], [0.017, F + 0.006], [0.024, F - 0.0]]
  const inre: [number, number][] = [[0, F], [0.004, F + 0.004], [0.009, F + 0.004], [0.026, F + 0.0005], [0.026, F]]
  for (const [w, a, c, w2, a2, c2] of [[0.345, 0.64, 1.35, 0.225, 0.755, 1.235], [0.345, 0.12, 0.5, 0.225, 0.22, 0.4]]) {
    s.karm(-w, a, w, c, list)
    s.karm(-w2, a2, w2, c2, inre)
  }
  // Solfjäder: båge, bas, nav och tre strålar
  bagprofil(s, 0, cy, [[R + 0.03, F], [R + 0.022, F + 0.013], [R + 0.004, F + 0.013], [R - 0.004, F - 0.014]], seg)
  s.lada(-R - 0.03, cy - 0.028, F, R + 0.03, cy + 0.002, F + 0.013, { fas: 0.005, utan: 'z-' })
  bagprofil(s, 0, cy, [[0.05, F - 0.014], [0.046, F + 0.004], [0.0, F + 0.004]], 10)
  for (const v of [45, 90, 135]) {
    const g = new BoxGeometry(R - 0.03, 0.016, 0.016), a = (v * Math.PI) / 180
    s.geom(g, new Matrix4().makeTranslation(0, cy, F - 0.006).multiply(new Matrix4().makeRotationZ(a)).multiply(new Matrix4().makeTranslation((R + 0.03) / 2, 0, 0)))
  }
  const t = (r() - 0.5) * 0.002
  ;(o.blad ?? d).glas.ruta([-R, cy, F - 0.013], [R, cy, F - 0.013 + t], [R, cy + R, F - 0.013], [-R, cy + R, F - 0.013 + t])
  // Mjölkigt glas innanför
  s.med({ farg: new Color(0.33, 0.33, 0.41), grov: 0.6 })
  s.ruta([-R - 0.01, cy - 0.01, F - 0.03], [R + 0.01, cy - 0.01, F - 0.03], [R + 0.01, cy + R + 0.01, F - 0.03], [-R - 0.01, cy + R + 0.01, F - 0.03])

  // Kodlås, trycke, gångjärn och ringklocka
  const hx = b / 2 - 0.082
  s.med({ farg: new Color(0.012, 0.012, 0.013), grov: 0.18 })
  s.lada(hx - 0.027, 1.0, F, hx + 0.027, 1.17, F + 0.022, { fas: 0.007, utan: 'z-' })
  s.med({ farg: STAL, grov: 0.28, metall: 1 })
  s.lada(hx - 0.024, 0.965, F, hx + 0.024, 1.0, F + 0.02, { fas: 0.005, utan: 'z-' })
  s.geom(cyl(0.025, 0.01, 22), lage(hx, 0.925, F + 0.005, 'z'))
  s.geom(cyl(0.0095, 0.05), lage(hx, 0.925, F + 0.03, 'z'))
  s.geom(cyl(0.0095, 0.125), lage(hx - 0.055, 0.925, F + 0.052, 'x'))
  s.geom(new SphereGeometry(0.0095, 10, 8), lage(hx + 0.0075, 0.925, F + 0.052))
  for (const y of [0.29, 1.73]) {
    s.geom(cyl(0.0085, 0.11, 12), lage(-b / 2 + 0.012, y, F + 0.008))
    s.lada(-b / 2 + 0.014, y - 0.045, F, -b / 2 + 0.034, y + 0.045, F + 0.002, { utan: 'z-' })
  }
  if (o.blad) bladetsInsida(s, x, y0, y1, F, cy, R, hx, f, seg)
  s = d.ute
  s.med({ farg: new Color(0.78, 0.78, 0.8), grov: 0.35 })
  s.lada(b / 2 + 0.05, 0.93, 0.03, b / 2 + 0.088, 1.03, 0.052, { fas: 0.006, utan: 'z-' })
  s.med({ farg: new Color(0.02, 0.02, 0.03), grov: 0.12 })
  s.geom(cyl(0.011, 0.004, 18), lage(b / 2 + 0.069, 0.998, 0.053, 'z'))
  // Insidan mot hallen
  d.inne.med({ farg: f.karm, grov: 0.5 })
  if (!o.blad) d.inne.ruta([x, 0, -0.11], [-x, 0, -0.11], [-x, y1, -0.11], [x, y1, -0.11], 4, 8)
  d.inne.karm(-b / 2, 0, b / 2, h, [[0.02, -0.11], [0, -0.11], [0, -VAGG - 0.013]])
}

/** Kanterna och baksidan på en dörr som går att öppna: vit och slät, med rutan och handtaget. */
function bladetsInsida(s: Samling, x: number, y0: number, y1: number, F: number, cy: number, R: number, hx: number, f: Farger, seg: number) {
  const I = -0.108, bak = new Matrix4().makeTranslation(0, 0, I).multiply(new Matrix4().makeRotationY(Math.PI)), form = new Shape().moveTo(-x, y0).lineTo(x, y0).lineTo(x, y1).lineTo(-x, y1).closePath()
  form.holes.push(new Path().moveTo(-R, cy).lineTo(R, cy).absarc(0, cy, R, 0, Math.PI, false) as Path)
  s.med({ farg: f.karm, grov: 0.45 })
  s.geom(new ShapeGeometry(form, seg), bak)
  s.ruta([-x, y0, I], [-x, y0, F - 0.02], [-x, y1, F - 0.02], [-x, y1, I]).ruta([x, y0, F - 0.02], [x, y0, I], [x, y1, I], [x, y1, F - 0.02])
  s.ruta([-x, y1, F], [x, y1, F], [x, y1, I], [-x, y1, I]).ruta([-x, y0, I], [x, y0, I], [x, y0, F], [-x, y0, F])
  // Kanten runt rutan, så att det inte går att se in mellan den och bladet från sidan
  bagprofil(s, 0, cy, [[R, I + 0.021], [R, I]], seg)
  s.ruta([-R, cy, I + 0.021], [R, cy, I + 0.021], [R, cy, I], [-R, cy, I])
  s.med({ farg: new Color(0.33, 0.33, 0.41), grov: 0.4 })
  s.ruta([R + 0.01, cy - 0.01, I + 0.02], [-R - 0.01, cy - 0.01, I + 0.02], [-R - 0.01, cy + R + 0.01, I + 0.02], [R + 0.01, cy + R + 0.01, I + 0.02])
  s.med({ farg: STAL, grov: 0.28, metall: 1 })
  s.geom(cyl(0.025, 0.01, 22), lage(hx, 0.925, I - 0.005, 'z')).geom(cyl(0.0095, 0.05), lage(hx, 0.925, I - 0.03, 'z')).geom(cyl(0.0095, 0.125), lage(hx - 0.055, 0.925, I - 0.052, 'x'))
  s.lada(hx - 0.022, 1.0, I - 0.018, hx + 0.022, 1.12, I, { fas: 0.0, utan: 'z+' })
}

/** Vit takskjutport med tre sektioner, djupt indragen i en mörk smyg. */
export function garageport(d: Delar, op: Oppning, f: Farger) {
  const s = d.ute, { b, h } = op, D = -0.205, n = 3, y0 = 0.02, sh = (h - y0) / n
  s.med({ farg: f.smyg, grov: 0.65, adring: 0.6 })
  s.karm(-b / 2, -0.3, b / 2, h, [[0.03, 0.01], [0.03, D]])
  s.med({ farg: MORK, grov: 0.9 })
  s.ruta([-b / 2, -op.y, D - 0.012], [b / 2, -op.y, D - 0.012], [b / 2, h, D - 0.012], [-b / 2, h, D - 0.012])
  s.lada(-b / 2 + 0.02, -op.y, D - 0.03, b / 2 - 0.02, y0 + 0.002, D + 0.006, { fas: 0.004, utan: 'z-' })
  s.med({ farg: f.port, grov: 0.42, adring: 0.2 })
  for (let k = 0; k < n; k++) s.lada(-b / 2 + 0.022, y0 + k * sh + 0.0025, D - 0.01, b / 2 - 0.022, y0 + (k + 1) * sh - 0.0025, D, { fas: 0.0055, utan: 'z-', langs: 'x' })
  // Handtag och låskista
  s.med({ farg: new Color(0.35, 0.36, 0.37), grov: 0.4, metall: 0.6 })
  s.lada(-0.05, y0 + 2 * sh - 0.075, D, 0.05, y0 + 2 * sh - 0.045, D + 0.022, { fas: 0.008, utan: 'z-' })
  s.geom(cyl(0.02, 0.012, 16), lage(-b / 2 + 0.24, y0 + 2 * sh - 0.12, D + 0.005, 'z'))
}

/** Takfönster ovanpå takpannorna, med plåtkåpor, tätplåt i kant och veckad plåt nedtill. */
export function takfonster(d: Delar, t: { x: number; z: number; b: number; l: number }, fin: boolean) {
  const L = (MATT.lutning * Math.PI) / 180
  // Egen ram: x åt höger, y uppför taket, z rakt ut från taket.
  const m = new Matrix4().makeTranslation(t.x, takhojd(t.z), t.z).multiply(new Matrix4().makeRotationX(L - Math.PI / 2))
  const s = d.ute.ram(m), x = t.b / 2, y = t.l / 2, plat = new Color(0.15, 0.175, 0.19), kapa = new Color(0.25, 0.295, 0.32), H = 0.105
  s.med({ farg: plat, grov: 0.45, metall: 0.25, extra: 1 })
  s.karm(-x, -y, x, y, [[0, -0.06], [0, H - 0.008], [0.007, H], [0.048, H], [0.05, H - 0.012]])
  s.med({ farg: MORK, grov: 0.8 })
  s.karm(-x + 0.05, -y + 0.05, x - 0.05, y - 0.05, [[0, H - 0.012], [0.006, H - 0.012]])
  s.med({ farg: kapa, grov: 0.42, metall: 0.25, extra: 1 })
  s.karm(-x + 0.056, -y + 0.056, x - 0.056, y - 0.056, [[0, H - 0.014], [0, H - 0.004], [0.032, H - 0.004], [0.04, H - 0.014], [0.046, H - 0.014]])
  // Kåpa över blindramen upptill och droppkant nedtill
  s.lada(-x - 0.006, y - 0.135, H - 0.07, x + 0.006, y + 0.012, H + 0.014, { fas: 0.012, utan: 'z-' })
  s.lada(-x - 0.003, -y - 0.012, H - 0.075, x + 0.003, -y + 0.04, H + 0.006, { fas: 0.009, utan: 'z-' })
  // Glas: yta.xy = mått för strålgången i takglasMaterial
  const gx = x - 0.1, g0 = -y + 0.1, g1 = y - 0.13
  d.takglas.ram(m).med({ grov: gx * 2, metall: g1 - g0 })
  d.takglas.ruta([-gx, g0, H - 0.013], [gx, g0, H - 0.013], [gx, g1, H - 0.013], [-gx, g1, H - 0.013])
  // Intäckning: smala rännor i sidorna, plåt upptill och veckat förkläde nedtill
  s.med({ farg: new Color(0.055, 0.062, 0.068), grov: 0.55, metall: 0.3, extra: 0.9 })
  s.lada(-x - 0.056, -y - 0.03, -0.05, -x, y + 0.075, 0.02, { utan: 'z-' }).lada(x, -y - 0.03, -0.05, x + 0.056, y + 0.075, 0.02, { utan: 'z-' })
  s.lada(-x - 0.056, y, -0.05, x + 0.056, y + 0.075, 0.026, { utan: 'z-' })
  s.med({ farg: new Color(0.095, 0.115, 0.125), grov: 0.6, metall: 0.35, extra: 0.9 })
  const bred = x + 0.06, flik = 0.055 // förklädet, och de små öronen upptill
  s.falt(fin ? 84 : 36, 5, (u, v) => {
    const px = (u * 2 - 1) * (bred + (v > 0.7 ? flik : 0)), ut = Math.max(0, Math.abs(px) - x - 0.05), py = -y - 0.215 + v * (0.215 - ut * 0.3), vag = Math.sin(((px + t.x) / 0.15) * Math.PI * 2)
    return [px, py, 0.064 + 0.008 * vag * (1 - v * 0.75) + 0.0016 * Math.sin(px * 190) * (1 - v) + v * 0.012 - (v < 0.02 || u < 0.004 || u > 0.996 ? 0.032 : 0)]
  })
  d.ute.ram()
}
