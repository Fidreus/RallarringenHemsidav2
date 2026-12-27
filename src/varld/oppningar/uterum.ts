// Uterummet på baksidan: vita glasväggar med snedskurna hörn, trekantiga gavelfönster och rummet innanför med dukat bord.
import { BoxGeometry, Color, Matrix4, Vector3, type Box3 } from 'three/webgpu'
import { linje, utanfor } from '../hus/geo'
import { BAK, MATT, TREKANTER, UTERUM, UTERUM64 } from '../hus/matt'
import { skymd, type Samling } from './geo'
import type { Delar, Farger } from './karm'

export interface UterumsVal {
  /** Nr 64 har skjutpartier med vita gardiner, trälist över glaset och tät gavel. */
  stil?: '66' | '64'
  /** Hur starkt rummet lyser på kvällen, 0 = släckt. */
  ljus?: number
}
type P2 = [number, number]

const S = MATT.skarmtakHojd, B = MATT.frontespis.bredd, D = MATT.djup, U = MATT.takfotUtsprang, LUT = Math.tan((BAK.lutning * Math.PI) / 180)
const G0 = BAK.glas[0], G1 = BAK.glas[1], DJUP = 0.1, GOLV = 0.05
const rgb = (r: number, g: number, b: number) => new Color(r, g, b), VIT = rgb(0.76, 0.76, 0.74), MORK = rgb(0.014, 0.015, 0.018), VARM = [1, 0.62, 0.3]
/** Innertaket följer yttertaket. */
const innertak = (x: number) => MATT.takfot + LUT * Math.min(x + U, B + U - x) - 0.26

export function byggUterum(d: Delar, val: UterumsVal, f: Farger, grad: 0 | 1 | 2 | 3) {
  const { ute, inne, glas } = d, s64 = val.stil === '64', vaggar = s64 ? UTERUM64 : UTERUM, start = inne.antal, prov: { p: Vector3; n: Vector3; a: number }[] = [], ryta = [2, 1.1, 0.8, 0.65][grad]
  inne.block = []
  const alla = (m: Matrix4) => { for (const s of [ute, inne, glas]) s.ram(m) }

  // --- Glasväggarna. Egen ram: x längs väggen åt höger sett utifrån, z rakt ut. ---
  vaggar.forEach(({ a, b, rutor }, nr) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = new Vector3((b[0] - a[0]) / l, 0, (b[1] - a[1]) / l), n = new Vector3(-x.z, 0, x.x), m = new Matrix4().makeBasis(x, new Vector3(0, 1, 0), n).setPosition(a[0], 0, a[1]), gavel = nr === 2
    alla(m)
    const vit = (g = 0.5) => ute.med({ farg: f.karm, grov: g, adring: 0.6, extra: 0.9 })
    vit().lada(0, -0.02, -DJUP, l, G0, 0, { utan: 'z-y-', fas: 0.004 })
    // Sockeln går ner under marken, som ligger en bit lägre bakom huset
    ute.med({ farg: rgb(0.5, 0.5, 0.48), grov: 0.85 }).ruta([0, -0.32, -0.015], [l, -0.32, -0.015], [l, -0.02, -0.015], [0, -0.02, -0.015])
    vit().lada(0, G1, -DJUP, l, S, 0, { utan: 'z-y+', fas: 0.004 })
    // Stolparna mellan glasen, och breda vita brädor ytterst på gaveln
    const kanter = [0, ...rutor.flat(), l]
    for (let i = 0; i < kanter.length; i += 2) {
      const x0 = kanter[i], x1 = kanter[i + 1], bred = x1 - x0 > 0.2
      vit().lada(x0, G0, -DJUP, x1, G1, 0, { utan: 'z-y+y-', fas: 0.004 })
      if (bred) vit().lada(x0 + 0.01, G0 - 0.04, 0, x1 - 0.01, G1 + 0.05, 0.022, { utan: 'z-', fas: 0.004 })
      inne.med({ farg: VIT, grov: 0.5 }).ruta([x1, G0, -DJUP], [x0, G0, -DJUP], [x0, G1, -DJUP], [x1, G1, -DJUP])
    }
    inne.med({ farg: VIT, grov: 0.5 }).ruta([l, GOLV, -DJUP], [0, GOLV, -DJUP], [0, G0, -DJUP], [l, G0, -DJUP]).ruta([l, G1, -DJUP], [0, G1, -DJUP], [0, S, -DJUP], [l, S, -DJUP])
    if (gavel) {
      // Skena i två spår under skjutpartierna
      ute.med({ farg: rgb(0.5, 0.5, 0.5), grov: 0.4, metall: 0.6 })
      for (const z of [-0.012, 0.012]) ute.lada(rutor[0][0], G0 + 0.0, z - 0.004, rutor[rutor.length - 1][1], G0 + 0.008, z + 0.004, { utan: 'y-' })
      if (s64) ute.med({ farg: 0xab6f38, grov: 0.6, adring: 1, extra: 0.6 }).lada(rutor[0][0] - 0.25, 2.2, 0, rutor[rutor.length - 1][1] + 0.25, 2.35, 0.045, { utan: 'z-', fas: 0.004 })
    }
    if (!s64 && (nr === 1 || nr === 3)) spalje(ute, l, f)
    rutor.forEach(([x0, x1], i) => {
      const ram = gavel ? 0.045 : 0.03, zg = gavel && i % 2 ? -0.066 : -0.05
      ute.med({ farg: f.karm, grov: 0.42, adring: 0.4 }).karm(x0, G0, x1, G1, [[0, 0], [0, zg + 0.02], [ram, zg + 0.02], [ram, zg]])
      ute.med({ farg: MORK, grov: 0.7 }).karm(x0 + ram, G0 + ram, x1 - ram, G1 - ram, [[0, zg], [0.003, zg]])
      inne.med({ farg: VIT, grov: 0.5 }).karm(x0, G0, x1, G1, [[ram, zg - 0.002], [ram, zg - 0.02], [0, zg - 0.02], [0, -DJUP]])
      glas.ruta([x0 + ram, G0 + ram, zg], [x1 - ram, G0 + ram, zg], [x1 - ram, G1 - ram, zg], [x0 + ram, G1 - ram, zg])
      for (const t of [0.25, 0.75]) prov.push({ p: new Vector3((x0 + x1) / 2, G0 + (G1 - G0) * t, zg).applyMatrix4(m), n: n.clone().negate(), a: ((x1 - x0) * (G1 - G0)) / 2 })
      if (s64 && gavel && i !== 3) gardin(inne, x0 + 0.02, x1 - 0.02, G0, G1 + 0.05, -DJUP - 0.06, grad)
    })
  })

  // --- Trekanterna i gaveln: foder, karm och glas. Egen ram som gavelväggen, med x = -X. ---
  const gm = new Matrix4().makeBasis(new Vector3(-1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, -1)).setPosition(0, 0, BAK.vagg)
  const tri = s64 ? [] : TREKANTER.map((t) => t.map(([x, y]): P2 => [-x, y])).map((t) => (kors(t) < 0 ? t.reverse() : t))
  alla(gm)
  for (const t of tri) {
    const in1 = krymp(t, 0.035), in2 = krymp(t, 0.065), ut1 = krymp(t, -0.1)
    ute.med({ farg: f.foder, grov: 0.55, extra: 0.9 })
    remsa(ute, ut1, 0.03, t, 0.03); remsa(ute, ut1, -0.002, ut1, 0.03); remsa(ute, t, 0.03, t, -0.03)
    ute.med({ farg: f.karm, grov: 0.45 })
    remsa(ute, t, -0.03, in1, -0.03); remsa(ute, in1, -0.03, in1, -0.045); remsa(ute, in1, -0.045, in2, -0.045); remsa(ute, in2, -0.045, in2, -0.06)
    fyll(glas, in2, -0.06, 1)
    inne.med({ farg: VIT, grov: 0.5 })
    remsa(inne, in2, -0.062, in2, -0.08); remsa(inne, in2, -0.08, t, -0.08); remsa(inne, t, -0.08, t, -DJUP)
    const mx = t.reduce((a, p) => a + p[0], 0) / 3, my = t.reduce((a, p) => a + p[1], 0) / 3
    prov.push({ p: new Vector3(mx, my, -0.06).applyMatrix4(gm), n: new Vector3(0, 0, 1), a: 0.42 })
  }
  // Gavelns insida ovanför glaset
  const y1 = innertak(B / 2)
  let bitar: number[][][] = [[[-BAK.horn[1][0], S], [-BAK.horn[0][0], S], [-BAK.horn[0][0], innertak(BAK.horn[0][0])], [-B / 2, y1], [-BAK.horn[1][0], innertak(BAK.horn[1][0])]]]
  for (const t of tri) { const o = t.map((p, i) => linje(p, t[(i + 1) % 3])).map((h) => (q: number[]) => h[0] * q[0] + h[1] * q[1] + h[2]); bitar = bitar.flatMap((q) => utanfor(q, o)) }
  inne.med({ farg: VIT, grov: 0.8 })
  for (const q of bitar) fyll(inne, q as P2[], -DJUP, -1)

  // --- Rummet, i husramen ---
  alla(new Matrix4())
  const Zb = -D - 0.03, Zh = BAK.horn[0][1], Zg = BAK.vagg + DJUP, x0 = 0.04, x1 = B - 0.04
  const delat = (a: number, b: number) => Math.max(1, Math.round(Math.abs(b - a) / ryta))
  // Mörkt golv i två bitar: rummet och delen mellan hörnen
  inne.med({ farg: rgb(0.075, 0.078, 0.082), grov: 0.42 }).ruta([x0, GOLV, Zh], [x0, GOLV, Zb], [x1, GOLV, Zb], [x1, GOLV, Zh], delat(Zh, Zb), delat(x0, x1))
  inne.ruta([BAK.horn[0][0], GOLV, Zg], [x0, GOLV, Zh], [x1, GOLV, Zh], [BAK.horn[1][0], GOLV, Zg], 1, delat(x0, x1))
  // Snett innertak åt båda håll, och väggstycket över hörnen
  inne.med({ farg: VIT, grov: 0.85 })
  for (const e of [0, 1]) {
    const xa = e ? B : 0, xm = B / 2, p = (x: number, z: number): [number, number, number] => [x, innertak(x), z]
    if (e) inne.ruta(p(xm, Zg), p(xa, Zg), p(xa, Zb), p(xm, Zb), delat(xm, xa), delat(Zb, Zg)); else inne.ruta(p(xa, Zg), p(xm, Zg), p(xm, Zb), p(xa, Zb), delat(xa, xm), delat(Zb, Zg))
  }
  // Södra väggen är tät
  inne.med({ farg: rgb(0.66, 0.64, 0.6), grov: 0.85 }).ruta([x0, GOLV, Zb], [x0, GOLV, Zh], [x0, S + 0.05, Zh], [x0, S + 0.05, Zb], delat(Zh, Zb), delat(0, S))
  // Husväggen med en bred öppning in mot matrummet, som ligger i halvmörker
  const O0 = 1.15, O1 = 2.85, OT = 2.12, vagg = (a: number, b: number, y0: number, y1a: number, y1b: number) => inne.ruta([b, y0, Zb], [a, y0, Zb], [a, y1a, Zb], [b, y1b, Zb], delat(a, b), delat(y0, y1b))
  inne.med({ farg: rgb(0.4, 0.365, 0.3), grov: 0.85 })
  vagg(x0, O0, GOLV, innertak(x0), innertak(O0)); vagg(O0, O1, OT, innertak(O0), innertak(O1)); vagg(O1, B / 2, GOLV, innertak(O1), y1); vagg(B / 2, x1, GOLV, y1, innertak(x1))
  inne.med({ farg: rgb(0.05, 0.047, 0.042), grov: 0.6, extra: 0.02 * (val.ljus ?? 0) }).ruta([O1, GOLV, Zb + 0.12], [O0, GOLV, Zb + 0.12], [O0, OT, Zb + 0.12], [O1, OT, Zb + 0.12])
  inne.med({ farg: VIT, grov: 0.5 }).lada(O0 - 0.09, GOLV, Zb - 0.02, O0, OT + 0.09, Zb + 0.12, { utan: 'z+' }).lada(O1, GOLV, Zb - 0.02, O1 + 0.09, OT + 0.09, Zb + 0.12, { utan: 'z+' }).lada(O0, OT, Zb - 0.02, O1, OT + 0.09, Zb + 0.12, { utan: 'z+' })
  const omoblerat = inne.antal
  if (grad > 0) mobler(inne, s64)

  // --- Ljuset i rummet: himlen genom glasen, och på kvällen en svag lampa över bordet ---
  const block: Box3[] = inne.block.map((b) => b.clone().expandByScalar(-0.004)), v = new Vector3(), q = new Vector3(), lampa = new Vector3(3.9, 2.25, -12.1), styrka = val.ljus ?? 0
  inne.baka(start, (p, n, k, ut) => {
    // Gardinerna ligger intill glaset och lyser igenom på kvällen
    if (k < 0) { ut[0] = 0.32 * styrka * VARM[0]; ut[1] = 0.32 * styrka * VARM[1]; ut[2] = 0.32 * styrka * VARM[2]; ut[3] = 0.95; return }
    let dag = 0.03
    q.copy(p).addScaledVector(n, 0.012)
    for (const w of prov) {
      v.copy(w.p).sub(p)
      const l2 = v.lengthSq() + 0.004, l = Math.sqrt(l2), c = v.dot(n) / l, cw = -v.dot(w.n) / l
      if (c > 0 && cw > 0 && !skymd(q, w.p, block)) dag += (w.a * c * cw) / (Math.PI * l2 + w.a)
    }
    v.copy(lampa).sub(p)
    const l2 = v.lengthSq(), c = Math.max(0, v.dot(n) / Math.sqrt(l2)), e = styrka * ((skymd(q, lampa, block) ? 0 : (0.55 * c) / (l2 + 0.25)) + 0.05)
    ut[0] = e * VARM[0]; ut[1] = e * VARM[1]; ut[2] = e * VARM[2]
    ut[3] = Math.min(0.95, dag * 1.2)
  })
  inne.block = []
  /** Rummets väggar, golv och tak, utan möblerna. */
  return [start, omoblerat] as [number, number]
}

/** Bord med ljus duk, stolar med vita överdrag, en gul pall och krukor på golvet. */
function mobler(s: Samling, s64: boolean) {
  const duk = rgb(0.72, 0.71, 0.68), tyg = rgb(0.78, 0.77, 0.75), x0 = 3.2, x1 = 5.15, z0 = -12.62, z1 = -11.72, y = 0.79
  s.med({ farg: duk, grov: 0.9 }).lada(x0, y - 0.24, z0, x1, y, z1, { utan: 'y-', nat: 0.7, block: true })
  s.med({ farg: rgb(0.3, 0.2, 0.12), grov: 0.6 })
  for (const x of [x0 + 0.1, x1 - 0.1]) for (const z of [z0 + 0.1, z1 - 0.1]) s.lada(x - 0.03, GOLV, z - 0.03, x + 0.03, y - 0.24, z + 0.03, { utan: 'y+y-' })
  const stol = (x: number, z: number, e: number) => {
    s.med({ farg: tyg, grov: 0.95 })
    s.lada(x - 0.23, GOLV + 0.06, z - 0.22, x + 0.23, 0.5, z + 0.22, { utan: 'y-' })
    // Ryggen lutar en aning bakåt
    s.geom(new BoxGeometry(0.46, 0.6, 0.07), new Matrix4().makeTranslation(x, 0.77, z + e * 0.21).multiply(new Matrix4().makeRotationX(e * 0.1)))
  }
  for (const x of [3.55, 4.18, 4.8]) { stol(x, z0 - 0.3, -1); stol(x, z1 + 0.3, 1) }
  if (s64) return
  s.med({ farg: rgb(0.62, 0.36, 0.05), grov: 0.5 }).lada(1.05, 0.62, -13.2, 1.41, 0.66, -12.84)
  for (const x of [1.08, 1.34]) for (const z of [-13.16, -12.92]) s.lada(x, GOLV, z, x + 0.035, 0.62, z + 0.035, { utan: 'y+y-' })
  for (const [x, z, r, h, f] of [[5.2, -14.0, 0.13, 0.3, 0x9a9c98], [4.72, -14.16, 0.1, 0.2, 0xd8d5cc], [3.75, -14.18, 0.09, 0.18, 0xb08d2e], [2.7, -14.2, 0.09, 0.2, 0xdad8d2]] as const) {
    s.med({ farg: f, grov: 0.5 }).lada(x - r, GOLV, z - r, x + r, GOLV + h, z + r, { utan: 'y-' })
    s.med({ farg: rgb(0.09, 0.17, 0.045), grov: 0.8 })
    for (let i = 0; i < 9; i++) { const v = i * 2.4, u = v + 0.5, k = 0.09 + 0.05 * ((i * 7) % 3), t = GOLV + h + 0.16 + 0.05 * (i % 4), a = [x, GOLV + h - 0.02, z] as const, p = [x + Math.cos(v) * k, t, z + Math.sin(v) * k] as const, q = [x + Math.cos(u) * k * 1.4, t - 0.07, z + Math.sin(u) * k * 1.4] as const; s.tri(a, p, q).tri(a, q, p) }
  }
}

/** Träspaljé med klätterväxt framför det snedskurna hörnet, och en vit låda på ben nedanför. Väggens ram. */
function spalje(s: Samling, l: number, f: Farger) {
  const x0 = 0.13, x1 = l - 0.13, y0 = 0.62, y1 = 1.96, m = (x0 + x1) / 2, z = 0.03
  s.med({ farg: 0x857660, grov: 0.8, adring: 1, extra: 0.4 })
  for (let k = 0; k <= 6; k++) { const x = x0 + ((x1 - x0) * k) / 6; s.lada(x - 0.011, y0 - 0.2, z, x + 0.011, y1, z + 0.011, { utan: 'z-y-' }) }
  for (let k = 0; k <= 10; k++) { const y = y0 + ((y1 - y0) * k) / 10; s.lada(x0 - 0.02, y - 0.011, z + 0.011, x1 + 0.02, y + 0.011, z + 0.022, { utan: 'z-' }) }
  s.med({ farg: f.karm, grov: 0.5, adring: 0.5, extra: 0.9 }).lada(m - 0.5, 0.3, 0.1, m + 0.5, 0.56, 0.4, { fas: 0.006 })
  for (const x of [m - 0.47, m + 0.42]) for (const y of [0.12, 0.33]) s.lada(x, -0.25, y, x + 0.05, 0.3, y + 0.05, { utan: 'y+y-' })
  s.med({ farg: rgb(0.03, 0.022, 0.015), grov: 0.95, extra: 0.9 }).ruta([m - 0.47, 0.565, 0.37], [m + 0.47, 0.565, 0.37], [m + 0.47, 0.565, 0.13], [m - 0.47, 0.565, 0.13])
  // Glesa blad och rankor, som i april
  const r = (k: number) => { const v = Math.sin(k * 127.1 + l * 311.7) * 43758.5; return v - Math.floor(v) }
  for (let k = 0; k < 34; k++) {
    const x = x0 + r(k) * (x1 - x0), y = 0.6 + r(k + 50) ** 1.4 * 1.3, a = r(k + 100) * 6.28, q = 0.03 + r(k + 150) * 0.035, zz = z + 0.03 + r(k + 200) * 0.05, c = Math.cos(a) * q, e = Math.sin(a) * q
    s.med({ farg: k % 3 ? rgb(0.1, 0.17, 0.05) : rgb(0.16, 0.1, 0.05), grov: 0.8 })
    s.tri([x, y, zz], [x + c, y + e, zz + 0.012], [x - e * 0.6, y + c * 0.6, zz]).tri([x, y, zz], [x - e * 0.6, y + c * 0.6, zz], [x + c, y + e, zz + 0.012])
  }
}

/** Vit gardin i mjuka veck bakom skjutpartierna på nr 64. */
function gardin(s: Samling, x0: number, x1: number, y0: number, y1: number, z: number, grad: number) {
  s.med({ farg: rgb(0.86, 0.86, 0.84), grov: 0.95, extra: -1 })
  s.falt([8, 14, 28, 36][grad], 1, (u, v) => [x0 + u * (x1 - x0), y0 + v * (y1 - y0), z + 0.022 * Math.sin(u * 44) + 0.012 * Math.sin(u * 17 + 1)])
}

const kors = (p: P2[]) => p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1] }, 0)
/** Flyttar in varje sida `d` meter (moturs polygon). Ut (negativt) kapas spetsiga hörn, så att fodret inte får en nål i änden. */
function krymp(p: P2[], d: number): P2[] {
  return p.map((q, i) => {
    const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length], la = Math.hypot(q[0] - a[0], q[1] - a[1]), lb = Math.hypot(b[0] - q[0], b[1] - q[1])
    const n0 = [-(q[1] - a[1]) / la, (q[0] - a[0]) / la], n1 = [-(b[1] - q[1]) / lb, (b[0] - q[0]) / lb], k = 1 + n0[0] * n1[0] + n0[1] * n1[1], t = d < 0 ? Math.max(d / k, -0.26) : d / k
    return [q[0] + (n0[0] + n1[0]) * t, q[1] + (n0[1] + n1[1]) * t]
  })
}
/** Yta mellan två konturer med lika många hörn, var och en på sitt djup. */
function remsa(s: Samling, a: P2[], za: number, b: P2[], zb: number) {
  a.forEach((p, i) => { const j = (i + 1) % a.length; s.ruta([p[0], p[1], za], [a[j][0], a[j][1], za], [b[j][0], b[j][1], zb], [b[i][0], b[i][1], zb]) })
}
/** Fylld konvex polygon. sida 1 = vänd utåt. */
function fyll(s: Samling, p: P2[], z: number, sida: 1 | -1) {
  const q = kors(p) > 0 === (sida > 0) ? p : p.slice().reverse()
  for (let i = 1; i < q.length - 1; i++) s.tri([q[0][0], q[0][1], z], [q[i][0], q[i][1], z], [q[i + 1][0], q[i + 1][1], z])
}
