/**
 * Det löven på nr 7 landar på och stannar mot: marken, varje tak med pannornas vågor, hängrännorna, häckarnas ovansidor, och väggar, häckar, murar och stenar.
 * Allt i husramen för nr 7 (X åt höger sett från gatan, Z mot gatan) men med världens höjder. Ren räkning ur samma mått som huset byggs av, utan three.
 */
import { GEMENSAMT, hojd, HUSA, TOMTER, type P2 } from '../../gata/data'
import { B, DJ, formerna, H, Q, S, TAN, UT } from '../../gata/husA/form'
import { vaggarOchStolpar } from '../../gata/vaggar'
import { kupa } from '../../hus/pannor'

const { min, max, abs, floor, ceil, sqrt } = Math
const HUS = HUSA.find((h) => h.nr === 7)!, PL = HUS.plats, NIVA = HUS.niva
/** Husramen till världen och tillbaka, och vridningen dem emellan som en halv vinkel kring lodlinjen. */
export const ram = (() => {
  const l = Math.hypot(...PL.ex), c = PL.ex[0] / l, s = PL.ex[1] / l, v = Math.atan2(-s, c) / 2
  return { ox: PL.o[0], oz: PL.o[1], c, s, qy: Math.sin(v), qw: Math.cos(v) }
})()
/** Ex = (c, s) och ez = (-s, c): en ren vridning. */
export const iRam = (x: number, z: number): P2 => { const a = x - ram.ox, b = z - ram.oz; return [a * ram.c + b * ram.s, b * ram.c - a * ram.s] }
export const urRam = (X: number, Z: number): P2 => [ram.ox + X * ram.c - Z * ram.s, ram.oz + X * ram.s + Z * ram.c]

/** Så långt löven räknas. Det som far längre bort är borta. */
export const OMR = { x0: -15, x1: 26, z0: -23, z1: 15 } as const

/** Ett tak: rutan det täcker och ett eller två plan [höjd, per meter X, per meter Z]. Det lägsta planet gäller, så två plan blir en nock. */
interface Tak { namn: string; x0: number; x1: number; z0: number; z1: number; p: [number, number, number]; q?: [number, number, number]; /** Pannornas vågor ligger tvärs mot X eller Z, räknat härifrån. */ vag?: ['x' | 'z', number]; ranna?: true }
/** Något att stanna mot. `over` = de tak som ligger ovanpå: den som är på dem är inte i väggen. */
interface Hinder { slag: 'hus' | 'hack' | 'mur' | 'rund' | 'kulle'; x: number; z: number; c: number; s: number; l: number; b: number; y0: number; y1: number; over: number }

const lutar = (t: { x0: number; x1: number; z0: number; z1: number; fot: number; nock: number; mitt: number }, langs: 'x' | 'z'): Pick<Tak, 'p' | 'q'> => {
  const [a, b] = langs === 'x' ? [t.z0, t.z1] : [t.x0, t.x1], ka = (t.nock - t.fot) / (t.mitt - a), kb = (t.nock - t.fot) / (b - t.mitt), p0 = t.fot - ka * a, q0 = t.fot + kb * b
  return langs === 'x' ? { p: [p0, 0, ka], q: [q0, 0, -kb] } : { p: [p0, ka, 0], q: [q0, -kb, 0] }
}

export class Ytor {
  readonly tak: Tak[] = []
  readonly hinder: Hinder[] = []
  /** Takens tal i rad, 11 var, för den snabba slingan. */
  #t: Float64Array
  #nx = OMR.x1 - OMR.x0; #nz = OMR.z1 - OMR.z0
  /** Vilka tak och hinder som finns i varje ruta om en meter. */
  #takI: (readonly number[])[]; #hinI: (readonly number[])[]
  #mark: Float32Array; #mx: number
  #slag: Uint8Array; #sx: number

  // Svaret från golv(): höjden, lutningen per meter X och Z, vad det är (takets nummer, -1 marken, -2 ovanpå en häck), och taket ovanför
  y = 0; kx = 0; kz = 0; pa = -1; innertak = 99
  // Svaret från putta(): platsen utanför hindret och riktningen ut från det
  X = 0; Z = 0; nx = 0; nz = 0; djup = 0

  constructor() {
    const f = formerna().find((q) => q.nr === 7)!, { F, G, U } = f, T = this.tak, N = NIVA, uterum = f.T.find((t) => t.slag === 'uterum')!, forrad = f.T.find((t) => t.slag === 'förråd')!
    const lagg = (t: Tak) => { t.p[0] += N; if (t.q) t.q[0] += N; return T.push(t) - 1 }, ruta = ({ x0, x1, z0, z1 }: { x0: number; x1: number; z0: number; z1: number }) => ({ x0, x1, z0, z1 })
    const huvud = lagg({ namn: 'huvudtaket', x0: -Q, x1: B + Q, z0: -DJ - UT, z1: UT, p: [H + TAN * UT, 0, -TAN], q: [H + TAN * (DJ + UT), 0, TAN], vag: ['x', -Q] })
    const front = lagg({ namn: 'frontespisen', ...ruta(F), ...lutar(F, 'z'), vag: ['z', F.z0] }), gar = lagg({ namn: 'garaget', ...ruta(G!), ...lutar(G!, 'x'), vag: ['x', G!.x0] })
    const ut = lagg({ namn: 'uterummet', ...ruta(uterum), ...lutar({ ...uterum, fot: uterum.yn, mitt: (uterum.z0 + uterum.z1) / 2 }, 'x'), vag: ['x', uterum.x0] })
    const kf = (forrad.yn + 0.05 - forrad.yf) / (forrad.z1 - forrad.z0), rad = lagg({ namn: 'förrådet', ...ruta(forrad), p: [forrad.yf - kf * forrad.z0, 0, kf], vag: ['x', forrad.x0] })
    // Boden står en aning snett: planen följer den, rutan är dess mitt
    const bp = TOMTER.find((t) => t.nr === 7)!.bodar[0], bh = bp.poly.map((p) => iRam(p[0], p[1])), bx = bh.map((p) => p[0]).sort((a, b) => a - b), bz = bh.map((p) => p[1]).sort((a, b) => a - b)
    const b0 = { x0: (bx[0] + bx[1]) / 2, x1: (bx[2] + bx[3]) / 2, z0: (bz[0] + bz[1]) / 2, z1: (bz[2] + bz[3]) / 2 }, bfot = min(bp.hojd, 2.35) - 0.12, kort = b0.z1 - b0.z0, by = min(...bp.poly.map((p) => hojd(p[0], p[1]))) + 0.03 - N, bk = 0.42
    const bod = lagg({ namn: 'boden', x0: b0.x0 - 0.18, x1: b0.x1 + 0.18, z0: b0.z0 - 0.2, z1: b0.z1 + 0.2, ...lutar({ x0: 0, x1: 0, z0: b0.z0, z1: b0.z1, fot: bfot + by, nock: bfot + by + kort * 0.5 * bk, mitt: (b0.z0 + b0.z1) / 2 }, 'x') })
    // Hängrännorna: en smal hylla strax under takfoten, dit löven gärna rasar
    const ranna = (x0: number, x1: number, z0: number, z1: number, y: number) => lagg({ namn: 'rännan', x0, x1, z0, z1, p: [y - 0.075, 0, 0], ranna: true }), R = 0.125
    ranna(F.x1 + 0.03, B + Q - 0.03, UT - 0.02, UT + R, H); ranna(-Q + 0.03, B + Q - 0.03, -DJ - UT - R, -DJ - UT + 0.02, H)
    ranna(F.x0 - R, F.x0 + 0.02, 0.55, F.z1 - 0.04, F.fot); ranna(F.x1 - 0.02, F.x1 + R, 0.55, F.z1 - 0.04, F.fot)
    ranna(G!.x0 + 0.04, F.x0 - 0.03, G!.z1 - 0.02, G!.z1 + R, G!.fot); ranna(G!.x0 + 0.04, -0.02, G!.z0 - R, G!.z0 + 0.02, G!.fot)
    ranna(uterum.x0 + 0.6, uterum.x1 - 0.04, uterum.z1 - 0.02, uterum.z1 + R, uterum.yn); ranna(uterum.x0 + 0.6, uterum.x1 - 0.04, uterum.z0 - R, uterum.z0 + 0.02, uterum.yn)

    const m = (...i: number[]) => i.reduce((a, q) => a | (1 << q), 0), D = this.hinder, lada = (x0: number, x1: number, z0: number, z1: number, over: number, y0 = -9, y1 = 99) => D.push({ slag: 'hus', x: (x0 + x1) / 2, z: (z0 + z1) / 2, c: 1, s: 0, l: (x1 - x0) / 2, b: (z1 - z0) / 2, y0: y0 + N, y1: y1 + N, over })
    lada(0, B, -DJ, 0, m(huvud, front)); lada(0, U.b, -0.5, U.d, m(huvud, front))
    lada(F.x0 + 0.09, F.x1 - 0.09, -0.5, F.zv + 0.02, m(huvud, front), S - 0.03) // vinden ovanför köket och entrén. Under den är det öppet
    lada(G!.xv, 0.1, G!.zb, G!.zf, m(huvud, front, gar)); lada(uterum.x0 - 0.1, uterum.x1 - 0.4, uterum.z0 + 0.35, uterum.z1 - 0.35, m(huvud, ut))
    lada(forrad.x0 + 0.2, forrad.x1 - 0.15, forrad.z0 + 0.25, forrad.z1 + 0.1, m(huvud, gar, rad)); lada(b0.x0, b0.x1, b0.z0, b0.z1, m(bod))
    for (const s of f.skorsten) D.push({ slag: 'rund', x: s.x, z: s.z, c: 1, s: 0, l: 0.31, b: 0, y0: N, y1: N + s.topp, over: 0 })
    for (const [x, z] of f.huvar) D.push({ slag: 'rund', x, z, c: 1, s: 0, l: 0.1, b: 0, y0: N, y1: N + H + TAN * (UT - z) + 0.45, over: 0 })
    // Takfönstret sticker upp en decimeter: löv samlas ovanför det
    for (const t of HUS.tak.takfonster ?? []) D.push({ slag: 'hus', x: t.X, z: t.Z, c: 1, s: 0, l: 0.4, b: 0.5, y0: N, y1: N + H + TAN * (UT - t.Z) + 0.62, over: 0 })

    // Resten av tomten, ur samma lista som den som går där har. Husen på 7 är redan med, noggrannare
    const { vaggar, stolpar, husytor } = vaggarOchStolpar('dag'), utanfor = (X: number, Z: number, r: number) => X < OMR.x0 - r || X > OMR.x1 + r || Z < OMR.z0 - r || Z > OMR.z1 + r
    // Grannarnas hus är fyllda lådor: genom en tunn vägg hinner ett löv på ett steg
    for (const y of husytor) {
      const [a, b, c] = y.map((q) => iRam(q[0], q[1])), L = Math.hypot(b[0] - a[0], b[1] - a[1]), X = (a[0] + c[0]) / 2, Z = (a[1] + c[1]) / 2
      if (y.length === 4 && !utanfor(X, Z, 8) && !(X > -4.5 && X < 14.6 && Z > -13.9 && Z < 3)) D.push({ slag: 'hus', x: X, z: Z, c: (b[0] - a[0]) / L, s: (b[1] - a[1]) / L, l: L / 2, b: Math.hypot(c[0] - b[0], c[1] - b[1]) / 2, y0: -9, y1: 99, over: 0 })
    }
    for (const v of vaggar) {
      const a = iRam(...v.a), b = iRam(...v.b), X = (a[0] + b[0]) / 2, Z = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = v.tjock ?? 0.05
      if (v.slag === 'hack' || utanfor(X, Z, L / 2) || L < 0.02 || (v.slag === 'hus' && X > -4.5 && X < 14.6 && Z > -13.9 && Z < 3)) continue
      D.push({ slag: v.slag === 'mur' ? 'mur' : 'hus', x: X, z: Z, c: (b[0] - a[0]) / L, s: (b[1] - a[1]) / L, l: L / 2, b: t, y0: -9, y1: v.slag === 'hus' ? 99 : hojd(...urRam(X, Z)) + (v.slag === 'staket' ? 1 : X > 0 ? 0.35 : 0.55), over: 0 })
    }
    // Häckarna hela vägen ut i ändarna: för den som går är de kortade. I hörnen når de förbi varandra
    for (const h of [...TOMTER.flatMap((t) => t.hackar), ...GEMENSAMT.hackar]) h.linje.forEach((q, i) => {
      if (!i) return
      const a = iRam(...h.linje[i - 1]), b = iRam(q[0], q[1]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = max(0.55, h.bredd ?? 1.2) / 2, a0 = i > 1 ? t * 0.35 : 0, b0 = i < h.linje.length - 1 ? t * 0.35 : 0, m = (b0 - a0) / 2 / (L || 1), X = (a[0] + b[0]) / 2 + (b[0] - a[0]) * m, Z = (a[1] + b[1]) / 2 + (b[1] - a[1]) * m
      if (L > 0.02 && !utanfor(X, Z, L / 2)) D.push({ slag: 'hack', x: X, z: Z, c: (b[0] - a[0]) / L, s: (b[1] - a[1]) / L, l: (L + a0 + b0) / 2, b: t + 0.07, y0: -9, y1: hojd(...urRam(X, Z)) + h.hojd, over: 0 })
    })
    for (const p of stolpar) {
      const [X, Z] = iRam(p.x, p.z), g = hojd(p.x, p.z), kulle = p.slag === 'sten' || p.slag === 'buske'
      if (!utanfor(X, Z, p.r)) D.push({ slag: kulle ? 'kulle' : 'rund', x: X, z: Z, c: 1, s: 0, l: p.r, b: g, y0: -9, y1: g + (p.slag === 'sten' ? p.r * 1.02 : kulle ? 0.52 : p.slag === 'trad' || p.slag === 'lykta' ? 9 : p.r < 0.15 && X > 0 && Z > 0 ? 3 : 1.1), over: 0 })
    }

    this.#t = new Float64Array(T.length * 11)
    T.forEach((t, i) => this.#t.set([t.x0, t.x1, t.z0, t.z1, ...t.p, ...(t.q ?? [1e9, 0, 0]), t.vag ? (t.vag[0] === 'x' ? 1 : 2) : 0], i * 11))
    const n = this.#nx * this.#nz, i0 = (v: number, a: number, till: number) => max(0, min(till - 1, floor(v - a)))
    const fyll = (rutor: number[][], x0: number, x1: number, z0: number, z1: number, k: number) => { if (x1 < OMR.x0 || x0 > OMR.x1 || z1 < OMR.z0 || z0 > OMR.z1) return; for (let j = i0(z0, OMR.z0, this.#nz); j <= i0(z1, OMR.z0, this.#nz); j++) for (let i = i0(x0, OMR.x0, this.#nx); i <= i0(x1, OMR.x0, this.#nx); i++) rutor[j * this.#nx + i].push(k) }
    const takI: number[][] = Array.from({ length: n }, () => []), hinI: number[][] = Array.from({ length: n }, () => [])
    T.forEach((t, k) => fyll(takI, t.x0, t.x1, t.z0, t.z1, k))
    D.forEach((h, k) => { const rund = h.slag === 'rund' || h.slag === 'kulle', ax = (rund ? h.l : abs(h.c) * h.l + abs(h.s) * h.b) + 0.15, az = (rund ? h.l : abs(h.s) * h.l + abs(h.c) * h.b) + 0.15; fyll(hinI, h.x - ax, h.x + ax, h.z - az, h.z + az, k) })
    this.#takI = takI; this.#hinI = hinI

    // Marken var halvmeter, och var det är hårt: stenläggning, trädäck, rabatt och gatan. Annars gräs
    const mx = (this.#mx = this.#nx * 2 + 1), mz = this.#nz * 2 + 1
    this.#mark = new Float32Array(mx * mz)
    for (let j = 0; j < mz; j++) for (let i = 0; i < mx; i++) this.#mark[j * mx + i] = hojd(...urRam(OMR.x0 + i / 2, OMR.z0 + j / 2))
    const sx = (this.#sx = this.#nx * 5), sz = this.#nz * 5, ytor = TOMTER.flatMap((t) => t.ytor.map((y) => ({ hard: y.slag !== 'gras', p: y.poly.map((p) => iRam(p[0], p[1])) }))).filter((y) => y.p.some(([X, Z]) => !utanfor(X, Z, 0)))
    this.#slag = new Uint8Array(sx * sz)
    const inne = (p: P2[], x: number, z: number) => { let i = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > z !== p[b][1] > z && x < ((p[b][0] - p[a][0]) * (z - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) i = !i; return i }
    for (let j = 0; j < sz; j++) for (let i = 0; i < sx; i++) this.#slag[j * sx + i] = OMR.z0 + (j + 0.5) / 5 > 6.45 ? 0 : 1
    for (const y of ytor) {
      const xs = y.p.map((p) => p[0]), zs = y.p.map((p) => p[1])
      for (let j = max(0, floor((min(...zs) - OMR.z0) * 5)); j < min(sz, ceil((max(...zs) - OMR.z0) * 5)); j++) for (let i = max(0, floor((min(...xs) - OMR.x0) * 5)); i < min(sx, ceil((max(...xs) - OMR.x0) * 5)); i++) if (inne(y.p, OMR.x0 + (i + 0.5) / 5, OMR.z0 + (j + 0.5) / 5)) this.#slag[j * sx + i] = y.hard ? 0 : 1
    }
  }

  /** Markens höjd i världen. */
  mark(X: number, Z: number) {
    const u = min(this.#mx - 1.001, max(0, (X - OMR.x0) * 2)), v = min(this.#nz * 2 - 0.001, max(0, (Z - OMR.z0) * 2)), i = floor(u), j = floor(v), a = u - i, b = v - j, k = j * this.#mx + i, m = this.#mark
    return (m[k] * (1 - a) + m[k + 1] * a) * (1 - b) + (m[k + this.#mx] * (1 - a) + m[k + this.#mx + 1] * a) * b
  }
  /** Växer det gräs här? */
  gras(X: number, Z: number) { const i = floor((X - OMR.x0) * 5), j = floor((Z - OMR.z0) * 5); return i >= 0 && j >= 0 && i < this.#sx && j < this.#nz * 5 && this.#slag[j * this.#sx + i] === 1 }

  /** Golvet under den som är på höjden y: det högsta som inte ligger mer än `tal` ovanför. Resten är tak över huvudet. Svaret i y, kx, kz, pa och innertak. */
  golv(X: number, Z: number, y: number, tal: number) {
    let g = this.mark(X, Z), kx = 0, kz = 0, pa = -1, tak = 99
    const cx = floor(X - OMR.x0), cz = floor(Z - OMR.z0)
    if (cx >= 0 && cz >= 0 && cx < this.#nx && cz < this.#nz) {
      const ruta = cz * this.#nx + cx, l = this.#takI[ruta], t = this.#t
      for (let n = 0; n < l.length; n++) {
        const o = l[n] * 11
        if (X < t[o] || X > t[o + 1] || Z < t[o + 2] || Z > t[o + 3]) continue
        const p = t[o + 4] + t[o + 5] * X + t[o + 6] * Z, q = t[o + 7] + t[o + 8] * X + t[o + 9] * Z, plan = p < q ? p : q
        if (plan > y + tal) { if (plan < tak) tak = plan; continue }
        const v = t[o + 10], h = v ? plan + kupa(v === 1 ? X - t[o] : Z - t[o + 2]) : plan
        if (h > g) { g = h; pa = l[n]; kx = p < q ? t[o + 5] : t[o + 8]; kz = p < q ? t[o + 6] : t[o + 9] }
      }
      const d = this.#hinI[ruta]
      for (let n = 0; n < d.length; n++) {
        const h = this.hinder[d[n]]
        if (h.slag === 'hus' || h.slag === 'rund' || h.y1 < g) continue
        const a = X - h.x, b = Z - h.z
        if (h.slag === 'kulle') { // en rund sten eller buske: det rinner av åt alla håll
          const u = (a * a + b * b) / (h.l * h.l), H = h.y1 - h.b
          if (u >= 1) continue
          const v = sqrt(1 - u), yk = h.b + H * v
          if (yk <= y + tal && yk > g) { const k = -H / (h.l * h.l * max(0.3, v)); g = yk; pa = -2; kx = a * k; kz = b * k }
          continue
        }
        if (h.y1 > y + tal) continue
        if (abs(a * h.c + b * h.s) < h.l && abs(b * h.c - a * h.s) < h.b) { g = h.y1; pa = -2; kx = kz = 0 }
      }
    }
    this.y = g; this.kx = kx; this.kz = kz; this.pa = pa; this.innertak = tak
  }

  /** Ligger punkten i något (växt med r)? Då kommer närmaste plats utanför i X och Z, riktningen ut i nx och nz, och hur djupt det var. `pa` = taket den är på. */
  putta(X: number, Z: number, y: number, r: number, pa: number) {
    const cx = floor(X - OMR.x0), cz = floor(Z - OMR.z0)
    if (cx < 0 || cz < 0 || cx >= this.#nx || cz >= this.#nz) return false
    const l = this.#hinI[cz * this.#nx + cx]
    if (!l.length) return false
    let traff = false
    this.X = X; this.Z = Z; this.djup = 0
    // I en vrå skjuter den ena väggen in i den andra: ett par varv, och går det inte är det djupt inne
    for (let n = 0, varv = 0, sist = -1; ; n++) {
      if (n === l.length) { if (sist < 0) break; sist = -1; n = 0; if (++varv === 3) { this.djup = 9; break } }
      const h = this.hinder[l[n]]
      if (y > h.y1 - 0.004 || y < h.y0 || (pa >= 0 && (h.over >> pa) & 1)) continue
      const a = this.X - h.x, b = this.Z - h.z
      if (h.slag === 'kulle') {
        const u = (a * a + b * b) / (h.l * h.l), d = sqrt(u) * h.l
        if (u >= 0.9999 || h.b + (h.y1 - h.b) * sqrt(1 - u) < y + 0.16) continue // kommer uppför den
        this.nx = d > 1e-4 ? a / d : 1; this.nz = d > 1e-4 ? b / d : 0
        this.X = h.x + this.nx * h.l; this.Z = h.z + this.nz * h.l; this.djup = max(this.djup, min(0.25, h.l - d)); sist = n; traff = true
        continue
      }
      if (h.slag === 'rund') {
        const d = sqrt(a * a + b * b), u = h.l + r - d
        if (u <= 1e-6) continue
        this.nx = d > 1e-4 ? a / d : 1; this.nz = d > 1e-4 ? b / d : 0
        this.X += this.nx * u; this.Z += this.nz * u; this.djup = max(this.djup, min(0.25, u)); sist = n; traff = true // smal: går alltid att komma runt
        continue
      }
      const u = a * h.c + b * h.s, v = b * h.c - a * h.s, du = h.l + r - abs(u), dv = h.b + r - abs(v)
      if (du <= 1e-6 || dv <= 1e-6) continue
      const su = u < 0 ? -1 : 1, sv = v < 0 ? -1 : 1, d = du < dv ? du : dv
      if (du < dv) { this.nx = su * h.c; this.nz = su * h.s } else { this.nx = -sv * h.s; this.nz = sv * h.c }
      this.X += this.nx * d; this.Z += this.nz * d; this.djup = max(this.djup, d); sist = n; traff = true
    }
    return traff
  }
  /** Meter till de hinder som står nära, högst 1. Bara för att strö ut löven. Varje hinder bidrar för sig, så att vinklar får mest. */
  la(X: number, Z: number, y: number) {
    let s = 0
    const rutan = this.#hinI[floor(Z - OMR.z0) * this.#nx + floor(X - OMR.x0)] ?? []
    for (const k of rutan) {
      const h = this.hinder[k], a = X - h.x, b = Z - h.z
      if (y > h.y1 || y < h.y0) continue
      const d = h.slag === 'rund' || h.slag === 'kulle' ? Math.hypot(a, b) - h.l : Math.hypot(max(0, abs(a * h.c + b * h.s) - h.l), max(0, abs(b * h.c - a * h.s) - h.b))
      s += Math.exp(-d / 0.3)
    }
    return s
  }
}
let klar: Ytor | null = null
/** Samma för alla: tar några millisekunder att räkna. */
export const ytorna = () => (klar ??= new Ytor())
