/**
 * Gångtunnlarna: röret av korrugerad plåt under Domfällevägen med stenkrage, plank och räcken, den enklare betongporten under Kungsgårdsvägen, och marken
 * närmast mynningarna, som skärs ut efter röret. Marknätet lämnar hål där (TUNNELHAL). Måtten står i ../tunnel.ts och slänterna i ../skarning.ts.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshStandardNodeMaterial, type Material } from 'three/webgpu'
import { utanLampskugga } from '../../ljus/lampskugga'
import { T, brus, lut, markTextur, type Nod } from '../../mark/brus'
import { SKUGGLAGER, SNOFARG, snomask, uNatt, uSno } from '../../miljo'
import type { Kvalitet } from '../../typer'
import { hojdTackt } from '../hojd'
import { RACKEN, ROR, RUND, VINGE, golv, halva, mynning, urRor, utanfor, type Ror } from '../tunnel'
import { F, tillRam, urRam, type Hal, type Karta } from './former'
import { vildtal } from './nat'
import { lutningar } from './sno'

type P3 = [number, number, number]
type Horn = { s: number; v: number; h: number }
const SLAG = { plat: 0, sten: 1, asfalt: 2, stal: 3, lampa: 4, jord: 5, betong: 6, gummi: 7 } as const
const ANDAR = [-1, 1] as const
type Ande = (typeof ANDAR)[number]
const taket = (r: Ror, a: Ande) => r.tak[a < 0 ? 0 : 1], flack = (r: Ror, a: Ande) => r.flack[a < 0 ? 0 : 1]
const varld = (r: Ror, a: Ande, s: number, v: number) => urRor(r, a * (taket(r, a) + s), v)

/** Mynningens kant sett uppifrån, från foten på ena sidan över krönet till den andra foten: s meter ut från takets ände, v åt sidan, h över golvet. */
function kanten(r: Ror, a: Ande, n: number): Horn[] {
  const ut: Horn[] = [], k = flack(r, a)
  if (r.slag === 'betong') { for (let i = 4; i >= 0; i--) ut.push({ s: (VINGE.langd * i) / 4, v: r.bred + (VINGE.langd * i * VINGE.ut) / 4, h: 0 }); return [...ut, ...[...ut].reverse().map((q) => ({ ...q, v: -q.v }))] }
  const lagg = (h: number) => ut.push({ s: (r.over - h) * k, v: h >= r.topp ? 0 : halva(r, h), h })
  lagg(-RUND); for (const t of [0, 0.2, 0.5]) lagg(t * r.midja)
  for (let i = 0; i <= n; i++) lagg(r.midja + (r.topp - r.midja) * Math.sin((i / n) * Math.PI * 0.5))
  return [...ut, ...[...ut].reverse().slice(1).map((q) => ({ ...q, v: -q.v }))]
}
/** Kanten flyttad utåt på marken, vinkelrätt mot sig själv. */
function flyttad(l: Horn[], d: number, slut = false): [number, number][] {
  const n = l.length
  return l.map((q, i) => {
    const a = l[slut ? (i + n - 1) % n : Math.max(0, i - 1)], b = l[slut ? (i + 1) % n : Math.min(n - 1, i + 1)], x = b.s - a.s, y = b.v - a.v, e = Math.hypot(x, y) || 1
    return [q.s + (d * y) / e, q.v - (d * x) / e]
  })
}
/** Så många delar har kanten från midjan till krönet, på var sida. Lappen och röret delar hörn. */
const DELAR = { hog: 11, mellan: 7, lag: 4 }, MARGINAL = 1.9
/** Hålen i marknätet, i husramen på hela meter: ett runt varje mynning. */
export const TUNNELHAL: readonly Hal[] = ROR.flatMap((r) => ANDAR.map((a) => {
  const p = kanten(r, a, 8).map((q) => tillRam(...varld(r, a, q.s, q.v))), X = p.map((q) => q[0]), Z = p.map((q) => q[1])
  return { x0: Math.floor(Math.min(...X) - MARGINAL), x1: Math.ceil(Math.max(...X) + MARGINAL), z0: Math.floor(Math.min(...Z) - MARGINAL), z1: Math.ceil(Math.max(...Z) + MARGINAL) }
}))
const markRam = (X: number, Z: number) => hojdTackt(...urRam(X, Z))

/** Marken i ett av hålen: från marknätets kant, där hörnen är desamma, in till mynningens. Kanten har ett hörn varje halvmeter, som marknätet där, och samma snö, så att det inte blir någon springa. */
function lapp(r: Ror, a: Ande, hal: Hal, k: Karta, n: number, bygg: Lappbygge) {
  const inre = kanten(r, a, n), fot = inre[0], ring = [...inre, ...[-r.asfalt, 0, r.asfalt].map((v) => ({ s: fot.s, v, h: fot.h }))]
  const ringar = [0, 0.7, 1.3].map((d) => flyttad(ring, d, true).map(([s, v]) => tillRam(...varld(r, a, s, v)))), kant: [number, number][] = []
  for (let x = hal.x0; x < hal.x1; x += 0.5) kant.push([x, hal.z0]); for (let z = hal.z0; z < hal.z1; z += 0.5) kant.push([hal.x1, z])
  for (let x = hal.x1; x > hal.x0; x -= 0.5) kant.push([x, hal.z1]); for (let z = hal.z1; z > hal.z0; z -= 0.5) kant.push([hal.x0, z])
  const [mx, mz] = tillRam(...varld(r, a, mynning(r, a) * 0.5, 0)), vid = (p: readonly number[]) => Math.atan2(p[1] - mz, p[0] - mx)
  const andel = [0, 0, 0.45], id = ringar.map((l, q) => l.map(([X, Z]) => bygg.horn(k, X, Z, andel[q]))), ut = kant.map(([X, Z]) => bygg.horn(k, X, Z, 1)), M = ring.length, N = kant.length
  for (let q = 0; q < 2; q++) for (let i = 0; i < M; i++) { const j = (i + 1) % M; bygg.tri(id[q][i], id[q][j], id[q + 1][i]); bygg.tri(id[q][j], id[q + 1][j], id[q + 1][i]) }
  // Den yttersta ringen har andra hörn än hålets kant: gå runt båda och ta hela tiden den som ligger närmast på tur
  const yttre = ringar[2], v0 = vid(yttre[0]), varv = (p: readonly number[]) => (((vid(p) - v0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), at = varv(yttre[1]) < Math.PI ? 1 : -1
  const lA = Array.from({ length: M + 1 }, (_, i) => i % M), vA = lA.map((i, q) => (q === M ? 2 * Math.PI : q ? (at > 0 ? varv(yttre[i]) : 2 * Math.PI - varv(yttre[i])) : 0))
  const vB = kant.map((p, i) => [at > 0 ? varv(p) : (2 * Math.PI - varv(p)) % (2 * Math.PI), i] as [number, number]).sort((p, q) => p[0] - q[0])
  let i = 0, j = 0
  const B = (q: number) => ut[vB[q % N][1]], bv = (q: number) => vB[q % N][0] + (q >= N ? 2 * Math.PI : 0)
  while (i < M || j < N) {
    if (j >= N || (i < M && vA[i + 1] <= bv(j + 1))) { bygg.tri(id[2][lA[i]], id[2][lA[i + 1]], B(j)); i++ } else { bygg.tri(id[2][lA[i]], B(j + 1), B(j)); j++ }
  }
}
class Lappbygge {
  pos: number[] = []; nor: number[] = []; sno: number[] = []; gata: number[] = []; gront: number[] = []
  constructor(private karta: Karta) {}
  /** `andel` = hur mycket av snöns tjocklek: inget närmast mynningen, där kragen ligger. */
  horn(k: Karta, X: number, Z: number, andel: number) {
    const e = 0.5, ax = (markRam(X - e, Z) - markRam(X + e, Z)) / (2 * e), az = (markRam(X, Z - e) - markRam(X, Z + e)) / (2 * e), l = Math.sqrt(ax * ax + az * az + 1), q = new Float32Array(3)
    lutningar(k, X, Z, q, 0)
    this.pos.push(X, markRam(X, Z), Z); this.nor.push(ax / l, 1 / l, az / l); this.sno.push(q[0] * andel, q[1] * andel, q[2] * andel, vildtal(k, X, Z))
    return this.pos.length / 3 - 1
  }
  tri(a: number, b: number, c: number) {
    const P = this.pos, [ax, az, bx, bz, cx, cz] = [P[a * 3], P[a * 3 + 2], P[b * 3], P[b * 3 + 2], P[c * 3], P[c * 3 + 2]], upp = (bz - az) * (cx - ax) - (bx - ax) * (cz - az)
    if (Math.abs(upp) < 1e-9) return
    const t = upp > 0 ? [a, b, c] : [a, c, b]
    this.gront.push(...t)
    const v = Math.max(...[a, b, c].map((i) => this.karta.prov(F.asfalt, P[i * 3], P[i * 3 + 2])))
    if (v > -1.3) this.gata.push(...t)
  }
  nat(idx: number[]) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3)); g.setAttribute('sno', new BufferAttribute(new Float32Array(this.sno), 4)); g.setIndex(idx)
    g.computeBoundingSphere()
    return g
  }
}

/** Samlar modellens hörn, räknade i röret och lagda i husramen. */
class Bygge {
  pos: number[] = []; nor: number[] = []; farg: number[] = []; ror: number[] = []; tan: number[] = []; sten: number[] = []; idx: number[] = []
  yta: { f: P3; slag: number } = { f: [1, 1, 1], slag: 0 }
  satt(hex: number, slag: number) { const c = new Color(hex); this.yta = { f: [c.r, c.g, c.b], slag } }
  /** p och n i husramen. `lage` = u, h, v i röret och meter in från det öppna. `tan` = riktningen tvärs över plåtens vågor, och läget i dem. */
  horn(p: P3, n: P3, lage: readonly [number, number, number, number] = [0, 9, 0, -9], tan: readonly [number, number, number, number] = [0, 0, 0, 0], sten: readonly [number, number] = [0, 0]) {
    const l = Math.hypot(...n) || 1
    this.pos.push(...p); this.nor.push(n[0] / l, n[1] / l, n[2] / l); this.farg.push(...this.yta.f, this.yta.slag); this.ror.push(...lage); this.tan.push(...tan); this.sten.push(...sten)
    return this.pos.length / 3 - 1
  }
  /** Vänder triangeln åt samma håll som hörnens normaler. */
  tri(a: number, b: number, c: number) {
    const P = this.pos, N = this.nor, u = [0, 1, 2].map((q) => P[b * 3 + q] - P[a * 3 + q]), w = [0, 1, 2].map((q) => P[c * 3 + q] - P[a * 3 + q]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    if (Math.hypot(...n) < 1e-9) return
    const d = [a, b, c].reduce((s, i) => s + n[0] * N[i * 3] + n[1] * N[i * 3 + 1] + n[2] * N[i * 3 + 2], 0)
    this.idx.push(a, ...(d < 0 ? [c, b] : [b, c]))
  }
  fyr(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(b, d, c) }
  nat() {
    const g = new BufferGeometry(), A = (n: string, l: number[], s: number) => g.setAttribute(n, new BufferAttribute(new Float32Array(l), s))
    A('position', this.pos, 3); A('normal', this.nor, 3); A('farg', this.farg, 4); A('ror', this.ror, 4); A('tan', this.tan, 4); A('sten', this.sten, 2); g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}

function bygg(r: Ror, kval: Kvalitet): { form: BufferGeometry; skugga: BufferGeometry } {
  const b = new Bygge(), n = DELAR[kval], [ex, ez] = r.e, mittY = golv(r, ...r.mitt), topp = (u: number, v: number) => golv(r, ...urRor(r, u, v))
  // Riktningar i röret till husramen
  const o = tillRam(0, 0), rak = (x: number, z: number): [number, number] => { const q = tillRam(x, z); return [q[0] - o[0], q[1] - o[1]] }, U = rak(ex, ez), V = rak(-ez, ex)
  const rikt = (u: number, h: number, v: number): P3 => [U[0] * u + V[0] * v, h, U[1] * u + V[1] * v], plats = (u: number, y: number, v: number): P3 => { const q = tillRam(...urRor(r, u, v)); return [q[0], y, q[1]] }
  const uv = (a: Ande, s: number) => a * (taket(r, a) + s)

  // --- Röret, med sneda ändar ---
  const kant = ANDAR.map((a) => kanten(r, a, n)), M = kant[0].length
  if (r.slag === 'plat') {
    b.satt(0xa3a8aa, SLAG.plat)
    const rad = kant[0].map((q, i) => {
      const p = kant[0][Math.max(0, i - 1)], s = kant[0][Math.min(M - 1, i + 1)], N = rikt(0, -(s.v - p.v), s.h - p.h), h = i === 0 || i === M - 1 ? -0.3 : q.h, T4 = (u: number) => [...rikt(1, 0, 0), u] as const, u0 = uv(-1, kant[0][i].s), u1 = uv(1, kant[1][i].s)
      // Inåt: mot rörets mitt
      if (N[1] * (r.midja - q.h) + (rikt(0, 0, 1)[0] * N[0] + rikt(0, 0, 1)[2] * N[2]) * -q.v < 0) { N[0] *= -1; N[1] *= -1; N[2] *= -1 }
      return [u0, (u0 + u1) / 2, u1].map((u, c) => b.horn(plats(u, topp(u, 0) + h, q.v), N, [u, h, q.v, c === 1 ? (u1 - u0) / 2 : 0], T4(u)))
    })
    for (let i = 0; i + 1 < M; i++) for (let c = 0; c < 2; c++) b.fyr(rad[i][c], rad[i + 1][c], rad[i][c + 1], rad[i + 1][c + 1])
    ANDAR.forEach((a, e) => {
      // Svart list runt plåtens kant, och kragen av gatsten i slänten
      const k = kant[e], mark = (s: number, v: number) => hojdTackt(...varld(r, a, s, v)), ring = (d: number, upp: number, N: (i: number) => P3, st: number) => {
        let l = 0; const p = flyttad(k, d)
        return p.map(([s, v], i) => { if (i) l += Math.hypot(k[i].s - k[i - 1].s, k[i].v - k[i - 1].v, k[i].h - k[i - 1].h); const y = d ? mark(s, v) : topp(uv(a, s), 0) + Math.max(-0.1, k[i].h); return b.horn(plats(uv(a, s), y + upp, v), N(i), [uv(a, s), k[i].h, v, -0.4], [0, 0, 0, 0], [l, st]) })
      }
      const ut = (i: number): P3 => { const p = k[Math.max(0, i - 1)], q = k[Math.min(M - 1, i + 1)]; return rikt(a * (q.v - p.v), 0, -(q.s - p.s)) }, sl = 1 / flack(r, a), upp = () => rikt(a * sl, 1, 0), in_ = (i: number): P3 => { const q = ut(i); return [-q[0], 0, -q[2]] }, band = (A: number[], B: number[]) => { for (let i = 0; i + 1 < M; i++) b.fyr(A[i], A[i + 1], B[i], B[i + 1]) }
      b.satt(0x17181a, SLAG.gummi)
      band(ring(0, -0.05, in_, 0), ring(0, 0.09, in_, 0)); band(ring(0, 0.09, upp, 0), ring(0.07, 0.1, upp, 0)); band(ring(0.07, 0.1, ut, 0), ring(0.07, 0, ut, 0))
      b.satt(0x8b867c, SLAG.sten)
      band(ring(0.07, 0.055, upp, 0), ring(0.62, 0.055, upp, 0.55)); band(ring(0.62, 0.055, ut, 0.55), ring(0.66, -0.1, ut, 0.65))
    })
  } else portar(r, b, kant, plats, rikt, uv)

  // --- Golvet: asfalt, låga kantstenar och jord ut mot väggen ---
  const u0 = uv(-1, mynning(r, -1) + 0.12), u1 = uv(1, mynning(r, 1) + 0.12), steg = { hog: 2, mellan: 3, lag: 6 }[kval], A = r.asfalt, KB = 0.12
  const bred = (u: number) => r.fot + (r.slag === 'betong' ? VINGE.ut * Math.min(VINGE.langd, Math.max(0, utanfor(r, u))) : 0.04), brytt = [u0, ...ANDAR.map((a) => uv(a, 0)), u1], rader = brytt.slice(1).flatMap((b, i) => { const n = Math.ceil((b - brytt[i]) / steg); return Array.from({ length: n }, (_, q) => brytt[i] + ((b - brytt[i]) * q) / n) }).concat(u1)
  const slut = (u: number) => Math.min(1, Math.max(0, Math.min(u - u0, u1 - u) - 0.15) / 1.2) // kantstenen sjunker undan där stigen fortsätter i det fria
  const rutor: [number, number, (u: number) => [number, number][]][] = [[0x6d6a66, SLAG.asfalt, () => [[-A, 0], [A, 0]]]]
  for (const t of [-1, 1]) {
    rutor.push([0x9b978d, SLAG.betong, (u) => [[t * A, 0], [t * (A + 0.01), 0.07 * slut(u)]]], [0x9b978d, SLAG.betong, (u) => [[t * (A + 0.01), 0.07 * slut(u)], [t * (A + KB), 0.07 * slut(u)]]])
    rutor.push([0x5a4d3a, SLAG.jord, (u) => [[t * (A + KB), 0.06 * slut(u)], [t * Math.max(A + KB, bred(u)), 0.08 * slut(u)]]])
  }
  for (const [f, slag, snitt] of rutor) {
    b.satt(f, slag)
    let forra: number[] | undefined
    for (const u of rader) {
      const l = snitt(u), a: Ande = u < 0 ? -1 : 1, s = Math.abs(u) - taket(r, a), ner = s > mynning(r, a) ? 0.02 : 0, lodrat = Math.abs(l[1][0] - l[0][0]) < 0.02
      const nu = l.map(([v, h]) => b.horn(plats(u, topp(u, v) + h - ner, v), lodrat ? rikt(0, 0.2, -Math.sign(v)) : [0, 1, 0], [u, h, v, 1 - s]))
      if (forra) b.fyr(forra[0], nu[0], forra[1], nu[1])
      forra = nu
    }
  }
  // --- Lamporna i taket ---
  const lampor = r.slag === 'plat' ? [-2.6, 2.6] : [0]
  for (const u of lampor) {
    const y = topp(u, 0) + r.topp - 0.09, l = 0.32, w = 0.09
    b.satt(0xf4efe2, SLAG.lampa)
    const c = [[-l, -w], [l, -w], [-l, w], [l, w]].map(([a, v]) => b.horn(plats(u + a, y, v), [0, -1, 0], [u, r.topp - 0.09, v, 6])); b.fyr(c[0], c[1], c[2], c[3])
    b.satt(0x6e7274, SLAG.stal)
    if (kval !== 'lag') for (const [a0, v0, a1, v1, na, nv] of [[-l, -w, l, -w, 0, -1], [-l, w, l, w, 0, 1], [-l, -w, -l, w, -1, 0], [l, -w, l, w, 1, 0]]) { const d = [[a0, v0, 0], [a1, v1, 0], [a0, v0, 0.12], [a1, v1, 0.12]].map(([a, v, h]) => b.horn(plats(u + a, y + h, v), rikt(na, 0, nv), [u, r.topp, v, 6])); b.fyr(d[0], d[1], d[2], d[3]) }
  }
  racken(r, b, kval)

  // --- Det som skuggar: ett grovt skal strax utanför röret, under marken, och räckena som släta band ---
  const sk = new Bygge(), sv = kant.map((k) => k.filter((_, i) => i % 2 === 0 || i === M - 1))
  if (r.slag === 'plat') {
    const rad = sv[0].map((q, i) => { const h = q.h + 0.14 * Math.max(0, q.h / r.topp), v = q.v * 1.05; return [uv(-1, sv[0][i].s - 0.35), uv(1, sv[1][i].s - 0.35)].map((u) => sk.horn(plats(u, mittY + h, v), [0, 1, 0])) })
    for (let i = 0; i + 1 < rad.length; i++) sk.fyr(rad[i][0], rad[i + 1][0], rad[i][1], rad[i + 1][1])
  } else {
    const w = r.bred + 0.25, c = [[-1, -w], [1, -w], [-1, w], [1, w]].map(([a, v]) => sk.horn(plats(uv(a as Ande, 0), mittY + r.topp + 0.15, v), [0, 1, 0])); sk.fyr(c[0], c[1], c[2], c[3])
  }
  for (const q of narmasteRacken(r)) for (let i = 0; i + 1 < q.linje.length; i++) {
    const [y0, y1] = q.slag === 'skiva' ? [0.05, q.h] : [q.h - 0.31, q.h], c = [q.linje[i], q.linje[i + 1]].flatMap((p) => [y0, y1].map((h) => { const [X, Z] = tillRam(p[0], p[1]); return sk.horn([X, hojdTackt(p[0], p[1]) + h, Z], [0, 1, 0]) }))
    sk.fyr(c[0], c[1], c[2], c[3])
  }
  return { form: b.nat(), skugga: sk.nat() }
}

/** Betongportarna: en skiva över varje mynning, vingmurar som sjunker utåt, och väggarna och taket i röret. */
function portar(r: Ror, b: Bygge, kant: Horn[][], plats: (u: number, y: number, v: number) => P3, rikt: (u: number, h: number, v: number) => P3, uv: (a: Ande, s: number) => number) {
  const y0 = golv(r, ...r.mitt), B = r.bred, TJ = 0.3, ruta = (p: [number, number, number][], N: P3, d: number[]) => { const c = p.map(([u, h, v], i) => b.horn(plats(u, y0 + h, v), N, [u, h, v, d[i]])); b.fyr(c[0], c[1], c[2], c[3]) }
  b.satt(0x9c988f, SLAG.betong)
  const u0 = uv(-1, 0), u1 = uv(1, 0), m = (u0 + u1) / 2, L = (u1 - u0) / 2
  for (const [a, c, da, dc] of [[u0, m, 0, L], [m, u1, L, 0]]) {
    for (const t of [-1, 1]) ruta([[a, -0.3, t * B], [c, -0.3, t * B], [a, r.topp, t * B], [c, r.topp, t * B]], rikt(0, 0, -t), [da, dc, da, dc])
    ruta([[a, r.topp, -B], [c, r.topp, -B], [a, r.topp, B], [c, r.topp, B]], [0, -1, 0], [da, dc, da, dc])
  }
  for (const a of ANDAR) {
    const u = uv(a, 0), hh = r.over + 0.2, W = B + TJ, k = kant[a < 0 ? 0 : 1]
    ruta([[u, r.topp, -W], [u, r.topp, W], [u, hh, -W], [u, hh, W]], rikt(a, 0, 0), [-1, -1, -1, -1])
    ruta([[u, hh, -W], [u, hh, W], [u - a * TJ, hh, -W], [u - a * TJ, hh, W]], [0, 1, 0], [-1, -1, -1, -1])
    ruta([[u - a * TJ, hh, -W], [u - a * TJ, hh, W], [u - a * TJ, r.topp - 0.5, -W], [u - a * TJ, r.topp - 0.5, W]], rikt(-a, 0, 0), [-1, -1, -1, -1])
    for (const t of [-1, 1]) {
      const s = k.filter((q) => q.v * t > 0).sort((p, q) => p.s - q.s), H = (q: Horn) => hh - 0.05 - (q.s * (hh - 0.5)) / VINGE.langd
      for (let i = 0; i + 1 < s.length; i++) {
        const [p, q] = [s[i], s[i + 1]], n = rikt(a * VINGE.ut, 0, -t), nu = rikt(-a * VINGE.ut, 0, t)
        ruta([[uv(a, p.s), -0.3, p.v], [uv(a, q.s), -0.3, q.v], [uv(a, p.s), H(p), p.v], [uv(a, q.s), H(q), q.v]], n, [-1, -1, -1, -1])
        ruta([[uv(a, p.s), H(p), p.v], [uv(a, q.s), H(q), q.v], [uv(a, p.s), H(p), p.v + t * TJ], [uv(a, q.s), H(q), q.v + t * TJ]], [0, 1, 0], [-1, -1, -1, -1])
        ruta([[uv(a, p.s), -0.3, p.v + t * TJ], [uv(a, q.s), -0.3, q.v + t * TJ], [uv(a, p.s), H(p), p.v + t * TJ], [uv(a, q.s), H(q), q.v + t * TJ]], nu, [-1, -1, -1, -1])
      }
      const e = s[s.length - 1], ue = uv(a, e.s); ruta([[ue, -0.3, e.v], [ue, -0.3, e.v + t * TJ], [ue, H(e), e.v], [ue, H(e), e.v + t * TJ]], rikt(a, 0, 0), [-1, -1, -1, -1])
    }
  }
}

const narmasteRacken = (r: Ror) => RACKEN.filter((q) => Math.hypot(q.linje[0][0] - r.mitt[0], q.linje[0][1] - r.mitt[1]) < 90)
/** Räckena längs vägen: planket av plåt med ett rör ovanpå, och vägräcken med stolpar. */
function racken(r: Ror, b: Bygge, kval: Kvalitet) {
  for (const { slag, h, linje } of narmasteRacken(r)) {
    const s = [0]; for (let i = 1; i < linje.length; i++) s.push(s[i - 1] + Math.hypot(linje[i][0] - linje[i - 1][0], linje[i][1] - linje[i - 1][1]))
    const L = s[s.length - 1], steg = slag === 'skiva' ? L / 4 : { hog: 4, mellan: 5, lag: 12 }[kval], n = Math.max(1, Math.round(L / steg))
    const vid = (t: number) => { let i = 1; while (i < s.length - 1 && s[i] < t) i++; const q = (t - s[i - 1]) / (s[i] - s[i - 1]), a = linje[i - 1], c = linje[i], x = a[0] + (c[0] - a[0]) * q, z = a[1] + (c[1] - a[1]) * q, l = s[i] - s[i - 1], [X, Z] = tillRam(x, z), o = tillRam(0, 0), e = tillRam((c[0] - a[0]) / l, (c[1] - a[1]) / l); return { X, Z, y: hojdTackt(x, z), dx: e[0] - o[0], dz: e[1] - o[1] } }
    const P = Array.from({ length: n + 1 }, (_, i) => ({ t: (L * i) / n, ...vid((L * i) / n) })), ute: [number, number, number, number] = [0, 9, 0, -9]
    /** Ett band mellan två stolpar: o = meter åt sidan, y = över marken. */
    const band = (p: (typeof P)[0], q: (typeof P)[0], o0: number, y0: number, o1: number, y1: number, nn: number, ny: number, vag = 0, k = 1) => {
      const c = [p, q].flatMap((w) => [[o0, y0], [o1, y1]].map(([o, y]) => b.horn([w.X - w.dz * o, w.y + y, w.Z + w.dx * o], [-w.dz * nn, ny, w.dx * nn], ute, [w.dx * vag, 0, w.dz * vag, w.t * k])))
      b.fyr(c[0], c[1], c[2], c[3])
    }
    for (let i = 0; i < n; i++) {
      const p = P[i], q = P[i + 1]
      if (slag === 'skiva') {
        b.satt(0xc9cdcb, SLAG.plat)
        const a = vid(p.t + 0.03), c = vid(q.t - 0.03), A = { t: p.t + 0.03, ...a }, C = { t: q.t - 0.03, ...c }
        band(A, C, 0.02, 0.04, 0.02, h - 0.02, 1, 0, 1, 1.4); band(A, C, -0.02, 0.04, -0.02, h - 0.02, -1, 0, 1, 1.4)
      } else {
        // W-profilen: två åsar med en ränna emellan
        b.satt(0xa9adae, SLAG.stal)
        const w: [number, number][] = kval === 'lag' ? [[0.04, h - 0.31], [0.04, h]] : kval === 'mellan' ? [[0, h - 0.31], [0.07, h - 0.155], [0, h]] : [[0, h - 0.31], [0.08, h - 0.25], [0.02, h - 0.155], [0.08, h - 0.06], [0, h]]
        for (let k = 0; k + 1 < w.length; k++) for (const t of [1, -1]) band(p, q, w[k][0] - (t < 0 ? 0.004 : 0), w[k][1], w[k + 1][0] - (t < 0 ? 0.004 : 0), w[k + 1][1], t, (t * -(w[k + 1][0] - w[k][0])) / (w[k + 1][1] - w[k][1]))
      }
    }
    b.satt(0x8d9294, SLAG.stal)
    const sida = { hog: 6, mellan: 4, lag: 3 }[kval], ror = (p: P3, q: P3, rad: number) => {
      const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d), e = d.map((x) => x / l), a: P3 = Math.abs(e[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], c = [e[1] * a[2] - e[2] * a[1], e[2] * a[0] - e[0] * a[2], e[0] * a[1] - e[1] * a[0]], cl = Math.hypot(...c), f = c.map((x) => x / cl), g = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
      let forra: number[] | undefined
      for (let i = 0; i <= sida; i++) { const w = (i / sida) * 2 * Math.PI, N = [0, 1, 2].map((k) => f[k] * Math.cos(w) + g[k] * Math.sin(w)) as P3, nu = [p, q].map((o) => b.horn([o[0] + N[0] * rad, o[1] + N[1] * rad, o[2] + N[2] * rad], N, ute)); if (forra) b.fyr(forra[0], nu[0], forra[1], nu[1]); forra = nu }
    }
    for (const p of P) if (slag === 'skiva') ror([p.X, p.y - 0.1, p.Z], [p.X, p.y + h + 0.12, p.Z], 0.024); else ror([p.X + p.dz * 0.07, p.y - 0.1, p.Z - p.dx * 0.07], [p.X + p.dz * 0.07, p.y + h - 0.04, p.Z - p.dx * 0.07], 0.045)
    if (slag === 'skiva') for (let i = 0; i < n; i++) ror([P[i].X, P[i].y + h + 0.12, P[i].Z], [P[i + 1].X, P[i + 1].y + h + 0.12, P[i + 1].Z], 0.024)
    // Röret ovanpå planket fortsätter snett ner till vägräcket
    if (slag === 'skiva') for (const [p, t] of [[P[0], -2.3], [P[n], 2.3]] as const) ror([p.X, p.y + h + 0.12, p.Z], [p.X + p.dx * t, p.y + 0.78, p.Z + p.dz * t], 0.024)
  }
}

/** Allt i ett material: plåt, sten, asfalt, jord, betong och lampor. Mörkt inåt röret, och i mörker lampornas sken på väggar och golv. */
function material(r: Ror, kval: Kvalitet) {
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), S = T.attribute('farg', 'vec4'), R = T.attribute('ror', 'vec4'), K = T.attribute('tan', 'vec4'), Q = T.attribute('sten', 'vec2'), N0 = T.normalGeometry, P = T.positionGeometry
  const ar = (s: number): Nod => T.step(S.w.sub(s).abs(), 0.5), plat = ar(SLAG.plat), sten = ar(SLAG.sten), asf = ar(SLAG.asfalt), stal = ar(SLAG.stal), jord = ar(SLAG.jord), bet = ar(SLAG.betong), p = T.mix(T.vec2(P.x.add(P.z), P.y), P.xz, T.smoothstep(0.5, 0.8, N0.y.abs())).toVar()
  const b1 = brus(p, 1.7).toVar(), b2 = brus(p, 0.43).toVar(), b3 = brus(p, 6.1).toVar(), inat = R.w.max(0).toVar(), ute = T.smoothstep(0.3, -0.3, R.w.sub(b1.z.sub(0.5))).toVar()
  // Plåtens vågor, 15 cm från topp till topp. De tonas bort på håll innan de börjar flimra
  const fas = K.w.mul((2 * Math.PI) / 0.15), syns = T.smoothstep(2.2, 0.6, T.fwidth(fas)).mul(K.xyz.length()).toVar(), vag = T.sin(fas).mul(syns).toVar()
  let f: Nod = S.xyz
  // Rostrinnor, kalk och jordstänk på plåten, mest längst ner
  const nere = T.smoothstep(1.1, 0.05, R.y.add(b1.x.sub(0.5).mul(0.7))), mossa = T.smoothstep(0.5, 0.75, b1.y.mul(0.6).add(b2.z.mul(0.4)))
  f = f.mul(T.mix(1, b1.y.mul(0.3).add(b2.x.mul(0.22)).add(0.72).mul(T.cos(fas).mul(syns).mul(0.14).add(0.95)), plat))
  f = T.mix(f, T.vec3(0.13, 0.105, 0.07), plat.mul(nere).mul(b2.y.mul(0.5).add(0.25)).mul(T.step(R.y, 8)))
  // Gatsten i rader runt mynningen
  const g0 = Q.div(T.vec2(0.17, 0.13)), rad = T.floor(g0.y), g = T.vec2(g0.x.add(T.hash(rad.add(7)).mul(0.9)), g0.y), cell = T.floor(g), del = T.fract(g).sub(0.5), kant = T.max(del.x.abs(), del.y.abs()), skarp = T.smoothstep(0.5, 0.15, T.fwidth(g0.x).add(T.fwidth(g0.y))).toVar(), fog = T.smoothstep(0.37, 0.46, kant.add(b2.w.sub(0.5).mul(0.08))).mul(skarp).toVar(), ton = T.hash(cell.x.mul(3.7).add(cell.y.mul(71.3)))
  f = T.mix(f, T.mix(f.mul(T.mix(0.5, ton, skarp).mul(0.7).add(0.55)).mul(b2.y.mul(0.5).add(0.72)), T.vec3(0.04, 0.052, 0.02), T.max(fog.mul(0.85), mossa.mul(0.55))), sten)
  // Asfalten med en streckad mittlinje
  const at = markTextur('asfalt'), af = T.texture(at.f, p.div(1.15)), streck = T.smoothstep(0.055, 0.045, R.z.abs()).mul(T.step(T.fract(R.x.div(2)), 0.5)).mul(T.smoothstep(0.2, 0.5, b2.x.add(0.25))).mul(asf)
  f = T.mix(f, T.vec3(0.2, 0.205, 0.206).mul(af.r.sub(0.5).mul(2).add(1).max(0.2)).mul(b3.x.mul(0.3).add(b1.x.mul(0.25)).add(0.75)), asf)
  f = T.mix(f, T.vec3(0.07, 0.055, 0.036).mul(b2.z.mul(0.7).add(0.6)), asf.mul(T.smoothstep(r.asfalt - 0.5, r.asfalt, R.z.abs().add(b1.x.sub(0.5).mul(0.35)))).mul(0.6))
  f = T.mix(f, T.vec3(0.62, 0.61, 0.57), streck.mul(0.75))
  // Jorden: gräs där det regnar, bar och torr inne i röret
  f = T.mix(f, T.mix(f.mul(b2.y.mul(0.8).add(0.5)), T.vec3(0.078, 0.096, 0.03).mul(b2.z.mul(1.1).add(0.4)), ute.mul(b1.x.mul(0.4).add(0.6))), jord)
  f = T.mix(f, T.mix(f.mul(b1.y.mul(0.35).add(b2.x.mul(0.25)).add(0.68)), T.vec3(0.1, 0.1, 0.075), nere.mul(0.4).mul(b1.x)), bet)
  // Vått under snön
  f = f.mul(T.mix(1, 0.7, T.smoothstep(0, 0.3, uSno).mul(ute)))
  const sno = (snomask({ lutning: [0.5, 0.85], brus: 0.5 }) as Nod).mul(T.smoothstep(0.35, -0.5, R.w.add(b1.x.sub(0.5).mul(0.9)))).mul(T.mix(1, 0.82, asf)).toVar()
  m.colorNode = T.mix(f, T.color(SNOFARG), sno)
  m.roughnessNode = T.mix(T.mix(T.mix(0.93, 0.5, plat), 0.45, stal), 0.85, sno)
  m.metalnessNode = plat.mul(0.35).add(stal.mul(0.55)).mul(sno.oneMinus())
  const an = kval === 'lag' ? T.vec2(0) : lut(T.texture(at.n, p.div(1.15)), 0.5), tv = T.cross(N0, T.vec3(0, 1, 0))
  m.normalNode = T.transformNormalToView(T.normalize(N0.add(K.xyz.mul(vag.mul(0.5))).add(T.vec3(an.x, 0, an.y).mul(asf.mul(sno.oneMinus()))).add(tv.mul(del.x).add(T.vec3(0, del.y, 0)).mul(sten).mul(skarp).mul(0.35)).add(b2.zww.sub(0.5).mul(jord.add(sten).mul(0.35)))))
  // Himlens ljus når några meter in. Solen stängs ute av skuggkroppen
  const morkt = T.exp(inat.mul(-0.5)).mul(0.9).add(0.1)
  m.aoNode = morkt
  let sken: Nod = T.float(0)
  for (const u of r.slag === 'plat' ? [-2.6, 2.6] : [0]) { const d = T.vec3(T.float(u).sub(R.x), T.float(r.topp - 0.12).sub(R.y), R.z.negate()), l2 = d.dot(d); sken = sken.add(T.float(1).div(l2.add(0.35))) }
  m.emissiveNode = (m.colorNode as Nod).mul(T.vec3(1, 0.8, 0.52)).mul(sken).mul(T.smoothstep(-5, 0.5, R.w)).mul(uNatt).mul(0.55).add(T.vec3(1, 0.86, 0.62).mul(ar(SLAG.lampa)).mul(uNatt.mul(5).add(0.02)))
  return utanLampskugga(m)
}

/** Marken i tunnlarnas hål. `gata` och `gron` är det omgivande marknätets egna material och `k` dess karta, så att skarven inte syns. */
export function skapaTunnelmark(k: Karta, kval: Kvalitet, gata: Material, gron: Material): Mesh[] {
  return ROR.flatMap((r, i) => {
    const l = new Lappbygge(k); ANDAR.forEach((a, e) => lapp(r, a, TUNNELHAL[i * 2 + e], k, DELAR[kval], l))
    return ([[l.gata, gata], [l.gront, gron]] as const).filter(([idx]) => idx.length).map(([idx, mat]) => { const o = new Mesh(l.nat(idx), mat); o.receiveShadow = true; o.name = 'tunnelmark'; return o })
  })
}
/** Tunnlarna själva, med räckena ovanpå och det som skuggar. */
export function skapaTunnlar(kval: Kvalitet): Mesh[] {
  return ROR.flatMap((r) => {
    const { form, skugga } = bygg(r, kval), o = new Mesh(form, material(r, kval)), s = new Mesh(skugga, new MeshStandardNodeMaterial({ side: DoubleSide }))
    o.name = 'tunnel'; o.receiveShadow = true; o.renderOrder = 3 // efter lyktornas pölar, annars får planket en lysande rand nedtill
    s.name = 'tunnelskugga'; s.castShadow = true; s.layers.set(SKUGGLAGER)
    return [o, s]
  })
}
