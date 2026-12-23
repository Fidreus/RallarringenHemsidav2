/** Klotbusken, häcken mot 64, planteringen mot 68, buskar i trädgårdarna och krukorna. Allt i husramen. */
import { Group, Vector2, Vector3, LatheGeometry, Mesh, MeshStandardNodeMaterial, type Object3D } from 'three/webgpu'
import { gronska } from '../mark/gronska'
import { markhojd } from '../mark/hojd'
import { medSno } from '../miljo'
import { tillHus66 } from '../plats'
import { slump } from '../slump'
import { HACK, KLOTBUSKE, STENBUMLINGAR } from '../tomt'
import type { Kvalitet } from '../typer'
import { BAGE, BLAD, bladMaterial, kors, Kortsats, norm, PLAN, VIKT, type Cell, type V3 } from './kort'
import { brus, Nat, snoMaterial, vedMaterial } from './nat'
import { NARA } from './trad'
import HACKAR from './hackar.json'

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
type Slump = () => number
const spann = (r: Slump, a: number, b: number) => a + (b - a) * r()
const sfar = (r: Slump, min = -1): V3 => { const y = spann(r, min, 1), a = r() * 6.2832, s = Math.sqrt(1 - y * y); return [Math.cos(a) * s, y, Math.sin(a) * s] }
const UPP: V3 = [0, 1, 0]

export function skapaBuskar(kvalitet: Kvalitet) {
  const grupp = new Group(), sno: Object3D[] = [], tat = { lag: 0.34, mellan: 0.65, hog: 1 }[kvalitet], stor = { lag: 1.5, mellan: 1.2, hog: 1 }[kvalitet]
  const kvist = bladMaterial({ ro: 0.7, genom: 0.42, finblad: 0.6, kvalitet }), blank = bladMaterial({ ro: 0.6, genom: 0.24, sno: [0.3, 0.75], nara: 5, kvalitet })
  // Lövhäckarna är rostbruna i översiktsfotot från april: de behåller vissna löv hela vintern, som avenbok och bok
  const vissen = bladMaterial({ ro: 0.7, genom: 0.3, vinterton: [1.5, 0.5, 0.62], nara: 7, finblad: 0.6, kvalitet })
  const hackar = bladMaterial({ ro: 0.7, genom: 0.3, vinterton: [1.5, 0.5, 0.62], nara: 16, kvalitet }), hackarGron = bladMaterial({ ro: 0.7, genom: 0.42, nara: 16, kvalitet })
  const ved = vedMaterial(), snomat = snoMaterial(), nat = new Nat(), tacke = new Nat(), blommor = new Nat()
  /** Blomställning: `m` små femuddiga kupor tätt ihop inom radien R. */
  const blomma = (r: Slump, c: V3, n: V3, R: number, m: number, f: V3) => {
    for (let k = 0; k < m; k++) {
      const d = norm(add(sfar(r), n, 0.6)), p = add(c, d, R * spann(r, 0.55, 1)), a = norm(kors(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : UPP)), b = kors(d, a), q = R * spann(r, 0.4, 0.6), o = blommor.antal, t = spann(r, 0.85, 1.1)
      for (let j = 0; j < 6; j++) { const v = j * 1.2566 + k, w = j ? add(add(p, a, Math.cos(v) * q), b, Math.sin(v) * q) : add(p, d, q * 0.45); blommor.p.push(...w); blommor.n.push(0, 0, 0); blommor.u.push(0, 0); blommor.c.push(...f.map((c) => c * t * (j ? 0.85 : 1))) }
      for (let j = 0; j < 5; j++) blommor.i.push(o, o + 1 + j, o + 1 + ((j + 1) % 5))
    }
  }

  // --- Klotbusken: långa skott som hänger över varandra från mitten ---
  {
    const r = slump(661), { r: R0, h: H } = KLOTBUSKE, X = KLOTBUSKE.x + 0.08, Z = KLOTBUSKE.z + 0.38, R = R0 - 0.1, H0 = H - 0.04, y0 = 0.62, s = new Kortsats(BLAD, blank, true), inre = new Kortsats(BLAD, blank, true)
    const kupol = (a: number, v: number): V3 => {
      let ro: number, y: number
      if (a < 0.6) { const q = (a / 0.6) * Math.PI / 2; ro = R * Math.sin(q) ** 0.86; y = y0 + (H0 - y0) * Math.cos(q) ** 0.92 } else { const u = (a - 0.6) / 0.4; ro = R * (1 - 0.1 * u ** 1.6 + 0.16 * u * Math.max(0, Math.sin(v))); y = y0 * (1 - u) + 0.03 * u }
      const c = Math.cos(v), w = Math.sin(v), l = brus(c * 2.4 + 5, y * 2.2, w * 2.4 + 3, 1) * 0.075 + brus(c * 5.5, y * 4.5, w * 5.5, 2) * 0.045
      return [X + c * ro * (1 + l), y + l * 0.55 * Math.max(0, 1 - a * 1.5), Z + w * ro * (1 + l)]
    }
    const normal = (a: number, v: number): V3 => { if (a < 0.035) return UPP; const p = kupol(a, v), e = kupol(a + 0.03, v), f = kupol(a, v + 0.05), n = kors([f[0] - p[0], f[1] - p[1], f[2] - p[2]], [e[0] - p[0], e[1] - p[1], e[2] - p[2]]); return norm(n[1] < 0 && a < 0.5 ? [-n[0], -n[1], -n[2]] : (n[0] * Math.cos(v) + n[2] * Math.sin(v) < 0 ? [-n[0], -n[1], -n[2]] : n)) }
    const skott = Math.round(620 * tat)
    for (let i = 0; i < skott; i++) {
      let v = r() * 6.2832; const a0 = 0.02 + 0.74 * Math.sqrt(r()), L = spann(r, 0.35, 0.95), da = L / 2.35, m = Math.round((L / 0.027) / stor), djup = i % 3 === 0 ? spann(r, 0.03, 0.12) : spann(r, -0.035, 0.03), drift = spann(r, -0.35, 0.35), sken = spann(r, 0.75, 1.25), gul = r() ** 3
      const slutar = a0 + da > 0.98
      for (let j = 0; j < m; j++) {
        const t = j / m, a = Math.min(1, a0 + da * t); v += (drift * da) / m
        const n = normal(a, v), p = add(kupol(a, v), n, Math.sin(t * Math.PI) * 0.045 - djup + (slutar ? 0.02 * t : 0)), q = kupol(Math.min(1.02, a + 0.03), v), d = norm([q[0] - p[0], q[1] - p[1] - 0.03, q[2] - p[2]]), sida = kors(n, d), h = j % 2 ? 1 : -1
        if (p[1] < 0.02) continue
        const vild = 0.35 + 0.6 * Math.max(0, 1 - a * 1.3), vi = spann(r, 0.35, 1.3), y = norm(add(add(add(add([d[0] * Math.cos(vi), d[1] * Math.cos(vi), d[2] * Math.cos(vi)], sida, Math.sin(vi) * h), n, spann(r, -0.05, 0.7)), UPP, -0.2), sfar(r), vild)), z = norm(add(add(add(n, UPP, 0.5), sida, h * spann(r, -0.1, 0.5)), sfar(r), 0.55))
        const ao = Math.max(0.12, Math.min(1, (0.95 - djup * 5.5) * (0.5 + 0.5 * Math.min(1, p[1] / 0.55)))), ung = t > 0.8 ? 1.18 : 1
        s.lagg({ p, y, z, s: spann(r, 0.048, 0.08) * (t > 0.85 ? 0.75 : 1) * stor, n, ao, cell: `lager${1 + Math.floor(r() * 8)}` as Cell, farg: [(0.35 + gul * 0.34) * sken * ung, (0.52 + gul * 0.14) * sken * ung, (0.55 - gul * 0.15) * sken], vind: 0.18 + t * 0.35 })
      }
    }
    // Blad utan synligt skott fyller mellanrummen, tätast upptill
    for (let i = 0; i < 4600 * tat; i++) {
      const a = 0.92 * r() ** 0.75, v = r() * 6.2832, n = normal(a, v), djup = spann(r, -0.02, 0.15), k = kupol(a, v), ton = spann(r, 0.7, 1.2)
      if (k[1] < 0.06) continue
      inre.lagg({ p: add(k, n, -djup), y: norm(add(add(sfar(r), n, 0.35), UPP, -0.25 - a * 0.5)), z: norm(add(add(n, UPP, 0.4), sfar(r), 0.6)), s: spann(r, 0.05, 0.08) * stor, n, ao: (0.95 - Math.max(0, djup) * 6) * (0.5 + 0.5 * Math.min(1, k[1] / 0.55)), cell: `lager${1 + (i % 8)}` as Cell, farg: [0.36 * ton, 0.53 * ton, 0.55 * ton], vind: 0.2 })
    }
    // Stora mörka blad närmast kärnan
    for (let i = 0; i < 3000 * tat; i++) {
      const a = 0.96 * r() ** 0.7, v = r() * 6.2832, n = normal(a, v), k = kupol(a, v), ton = spann(r, 0.35, 0.7)
      if (k[1] > 0.06) inre.lagg({ p: add(k, n, -spann(r, 0.07, 0.2)), y: norm(add(add(sfar(r), n, 0.1), UPP, -0.4)), z: norm(add(n, sfar(r), 0.4)), s: spann(r, 0.07, 0.11) * stor, n, ao: 0.34 * (0.5 + 0.5 * Math.min(1, k[1] / 0.55)), cell: `lager${1 + (i % 8)}` as Cell, farg: [0.4 * ton, 0.6 * ton, 0.6 * ton], vind: 0 })
    }
    // Några skott som sticker upp ur klippningen
    for (let i = 0; i < 46 * tat; i++) { const a = 0.45 * Math.sqrt(r()), v = r() * 6.28, b = kupol(a, v), n = normal(a, v), d = norm(add(add(n, UPP, 0.5), sfar(r), 0.35)); for (let j = 0; j < 7; j++) { const y = norm(add(d, sfar(r), 0.95)); s.lagg({ p: add(b, d, j * 0.017 - 0.02), y, z: norm(add(UPP, sfar(r), 0.7)), s: spann(r, 0.035, 0.058) * stor, n, ao: 0.95, cell: `lager${1 + (j % 8)}` as Cell, farg: [0.72, 0.8, 0.6], vind: 0.5 }) } }
    grupp.add(s.bygg(), inre.bygg(false))
    nat.yta(18, 28, (a, b) => { const k = kupol(a, b * 6.2832), n = normal(a, b * 6.2832); return add(k, n, -0.25) }, (_a, _b, p) => { const l = 0.1 + brus(p[0] * 9, p[1] * 9, p[2] * 9) * 0.08; return [0.022 * l, 0.034 * l, 0.012 * l] }, true)
    tacke.yta(22, 60, (a, b) => { const v = b * 6.2832, A = a * (0.45 + 0.07 * brus(Math.cos(v) * 3, 4, Math.sin(v) * 3, 5)), k = kupol(A, v), n = normal(A, v), f = brus(k[0] * 3.2, 1, k[2] * 3.2, 5) * 0.6 + brus(k[0] * 9, 1, k[2] * 9, 6) * 0.4; return add(add(k, UPP, 0.075 * (1 - a ** 1.7)), n, 0.045 * f * (0.4 + a) + 0.012 - 0.24 * a ** 3.4) }, [1, 1, 1], true)
  }

  // --- Häcken mot 64 ---
  {
    const { x0, x1, z0, z1, h: H } = HACK, B = x1 - x0, bage = 0.16, langd = 2 * H + B
    /** t längs tvärsnittet: västsidan upp, över, östsidan ner. */
    const tvar = (t: number, z: number): { p: V3; n: V3; topp: number } => {
      let x: number, y: number, n: V3; const u = t * langd
      if (u < H) { x = x0; y = u; n = [-1, 0, 0] } else if (u < H + B) { x = x0 + (u - H); y = H; n = [0, 1, 0] } else { x = x1; y = langd - u; n = [1, 0, 0] }
      const kx = Math.min(x - x0, x1 - x), ky = H - y, k = Math.max(0, bage - Math.max(kx, ky)); if (k > 0) { y -= k * 0.42; x += (x < (x0 + x1) / 2 ? 1 : -1) * k * 0.42; n = norm([(x < (x0 + x1) / 2 ? -1 : 1) * (0.25 + k * 3), 0.25 + k * 3, 0]) }
      const l = brus(z * 0.9, y * 1.1, x * 0.9, 7) * 0.05 + brus(z * 2.7, y * 2.7, x * 2.7, 8) * 0.035, smal = -0.05 * (1 - y / H) // något bredare nertill
      return { p: [x + n[0] * l - n[0] * smal * (n[1] < 0.5 ? 1 : 0), y + n[1] * (l + brus(z * 0.35, 0, 0, 9) * 0.04), z], n, topp: n[1] }
    }
    const nara = new Kortsats(VIKT, vissen)
    const langs = (za: number, zb: number, antal: number, skala: number, s: Kortsats) => {
      const r = slump(Math.round(6400 + za * 10)), inre = new Kortsats(PLAN, vissen)
      for (let i = 0; i < antal; i++) {
        const z = spann(r, za, zb), o = r(), t = (o < 0.52 ? spann(r, 0, H) : o < 0.82 ? spann(r, H, H + B) : spann(r, H + B, langd)) / langd, { p, n, topp } = tvar(t, z); if (p[1] < 0.03) continue
        const djup = i % 3 === 0 ? spann(r, 0.05, 0.15) : spann(r, -0.02, 0.04), skott = topp > 0.6 && r() < 0.13, y = norm(add(add(add(sfar(r), n, 0.55), UPP, 0.5 + (skott ? 2 : 0)), n, topp * 0.2)), zz = norm(add(add(n, sfar(r), 0.62), UPP, 0.15))
        const nere = Math.min(1, p[1] / 0.5), ao = Math.max(0.1, (1 - djup * 4.6) * (0.45 + 0.55 * nere)), g = r(), st = spann(r, 0.12, 0.18) * skala, ton = spann(r, 0.62, 1.2)
        ;(djup > 0.045 ? inre : s).lagg({ p: add(p, y, -st * (skott ? 0.25 : 0.5)).map((v, k) => v - n[k] * djup) as V3, y, z: zz, s: st, n: norm(add(n, UPP, 0.25)), ao, cell: `hack${1 + Math.floor(r() * 3)}` as Cell, farg: [(0.29 + topp * 0.33 + g * g * 0.12) * ton, (0.42 + topp * 0.3) * ton, (0.46 + topp * 0.06) * ton], vind: 0.12 + (skott ? 0.4 : 0) })
      }
      // Stora mörka kvistar tätt mot kärnan, så att gluggarna visar mer löv och inte en slät yta
      for (let i = 0; i < antal * 0.3; i++) {
        const z = spann(r, za, zb), o = r(), t = (o < 0.6 ? spann(r, 0, H) : o < 0.75 ? spann(r, H, H + B) : spann(r, H + B, langd)) / langd, { p, n } = tvar(t, z), y = norm(add(add(sfar(r), n, 0.1), UPP, 0.3)), st = spann(r, 0.2, 0.28) * skala
        if (p[1] < 0.06) continue
        inre.lagg({ p: add(add(p, y, -st / 2), n, -spann(r, 0.09, 0.2)), y, z: norm(add(n, sfar(r), 0.25)), s: st, n, ao: spann(r, 0.2, 0.4) * (0.6 + 0.4 * Math.min(1, p[1])), cell: `hack${1 + (i % 3)}` as Cell, farg: [0.34, 0.5, 0.48], vind: 0 })
      }
      grupp.add(inre.bygg(false))
    }
    const bort = new Kortsats(PLAN, vissen)
    langs(-10.5, z1 - 0.04, Math.round(12400 * tat), stor, nara); langs(z0, -10.5, Math.round(5200 * tat), 1.6 * stor, bort)
    // Gaveln mot gatan
    const r = slump(6401)
    for (let i = 0; i < 900 * tat; i++) {
      const y0 = spann(r, 0.03, H - 0.04), x = spann(r, x0 + 0.03, x1 - 0.03), djup = i % 5 < 2 ? spann(r, 0.05, 0.14) : spann(r, -0.03, 0.03), l = brus(x * 2, y0 * 2, 3, 8) * 0.05, n: V3 = norm([((x - x0) / B - 0.5) * 0.8, 0.12, 1]), y = norm(add(add(sfar(r), n, 0.5), UPP, 0.5)), st = spann(r, 0.13, 0.19) * stor, ton = spann(r, 0.72, 1.12), g = r()
      nara.lagg({ p: add([x, y0, z1 + l - djup], y, -st / 2), y, z: norm(add(n, sfar(r), 0.6)), s: st, n, ao: Math.max(0.1, (1 - djup * 4.6) * (0.45 + 0.55 * Math.min(1, y0 / 0.5))), cell: `hack${1 + Math.floor(r() * 3)}` as Cell, farg: [(0.3 + g * g * 0.12) * ton, 0.43 * ton, 0.46 * ton], vind: 0.12 })
    }
    grupp.add(nara.bygg(true, 9), bort.bygg())
    // Mörk kärna så att man inte ser rakt igenom, och stammar nertill
    const c = 0.24, prof: [number, number][] = [[x0 + c, 0], [x0 + c, H - c - 0.05], [x0 + c + 0.1, H - c], [x1 - c - 0.1, H - c], [x1 - c, H - c - 0.05], [x1 - c, 0]], mork: V3 = [0.005, 0.0075, 0.003]
    nat.yta(1, 5, (a, b) => { const q = prof[Math.round(b * 5)]; return [q[0], q[1], z0 + c + (z1 - z0 - 2 * c) * a] }, mork)
    for (const z of [z0 + c, z1 - c]) nat.yta(1, 5, (a, b) => { const q = prof[Math.round(b * 5)]; return [q[0] * a + ((x0 + x1) / 2) * (1 - a), q[1] * a, z] }, mork, z > 0)
    // Snön på häcken: tätt nät utmed gräsmattan, glesare längre in på tomten
    const steg = kvalitet === 'lag' ? 0.3 : 0.12, mitt = -5, n1 = Math.round((mitt - z0) / (steg * 3)), n = n1 + Math.round((z1 - mitt) / steg)
    tacke.yta(n, 14, (e, b) => { const k0 = e * n, a = ((k0 < n1 ? ((mitt - z0) * k0) / n1 : mitt - z0 + ((z1 - mitt) * (k0 - n1)) / (n - n1))) / (z1 - z0), z = z0 + 0.02 + (z1 - z0) * a, u = b * 2 - 1, x = (x0 + x1) / 2 + u * (B / 2 + 0.01), k = Math.min(1, Math.min(a, 1 - a) * (z1 - z0) / 0.12), f = brus(x * 1.6, 0, z * 1.6, 11) * 0.6 + brus(x * 6, 0, z * 6, 12) * 0.4, kant = Math.abs(u) ** 5; return [x, H + 0.075 + f * 0.03 + brus(z * 0.35, 0, 0, 9) * 0.04 - kant * (0.15 + f * 0.09) - (1 - k) * 0.12, z] }, [1, 1, 1])
  }

  // --- Häckarna mellan grannarnas tomter, lästa ur översiktsfotot ---
  {
    const r = slump(6500), satser = [new Kortsats(PLAN, hackar), new Kortsats(PLAN, hackarGron)]
    for (const [gron, H, linje] of HACKAR as [number, number, number[][]][]) {
      const B = gron ? 0.95 : 0.75, p = linje.map(([x, z]) => tillHus66(new Vector3(x, 0, z))), ton0 = spann(r, 0.85, 1.12)
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], L = p[i].distanceTo(a), d: V3 = [(p[i].x - a.x) / L, 0, (p[i].z - a.z) / L], s: V3 = [d[2], 0, -d[0]], ut = (t: number, u: number, y: number): V3 => [a.x + d[0] * t + s[0] * u, y, a.z + d[2] * t + s[2] * u]
        for (let k = 0; k < L * 15 * tat; k++) {
          const o = r(), sida = o < 0.36 ? -1 : o < 0.72 ? 1 : 0, n: V3 = sida ? [s[0] * sida, 0.1, s[2] * sida] : UPP, t = spann(r, 0, L), hy = sida ? spann(r, 0.08, H - 0.05) : H, f = brus(t * 0.6, hy, i * 7 + H * 3, 21) * 0.09, q = add(ut(t, sida ? (sida * B) / 2 : spann(r, -B / 2, B / 2), hy), n, f - 0.05), y = norm(add(add(sfar(r), n, 0.5), UPP, 0.5)), st = spann(r, 0.36, 0.52) * stor, ton = spann(r, 0.7, 1.2) * ton0
          satser[gron].lagg({ p: add(q, y, -st / 2), y, z: norm(add(n, sfar(r), 0.5)), s: st, n: norm(add(n, UPP, 0.25)), ao: 0.5 + 0.45 * Math.min(1, hy / 0.7), cell: `hack${1 + (k % 3)}` as Cell, farg: gron ? [0.58 * ton, 0.72 * ton, 0.7 * ton] : [0.74 * ton, 0.8 * ton, 0.72 * ton], vind: 0.1 })
        }
        // Gavlarna i häckens båda ändar
        for (const e of [i === 1 ? -1 : 0, i === p.length - 1 ? 1 : 0]) if (e) for (let k = 0; k < 26 * tat; k++) { const hy = spann(r, 0.08, H), n: V3 = [d[0] * e, 0.1, d[2] * e], y = norm(add(add(sfar(r), n, 0.5), UPP, 0.5)), st = spann(r, 0.3, 0.44) * stor, ton = spann(r, 0.7, 1.2) * ton0; satser[gron].lagg({ p: add(add(ut(e < 0 ? 0 : L, spann(r, -B / 2, B / 2), hy), n, 0.02), y, -st / 2), y, z: norm(add(n, sfar(r), 0.5)), s: st, n: norm(add(n, UPP, 0.25)), ao: 0.5 + 0.45 * Math.min(1, hy / 0.7), cell: `hack${1 + (k % 3)}` as Cell, farg: gron ? [0.58 * ton, 0.72 * ton, 0.7 * ton] : [0.74 * ton, 0.8 * ton, 0.72 * ton], vind: 0.1 }) }
        const m = Math.max(1, Math.round(L / 6)), b = B / 2 - 0.08, prof: [number, number][] = [[-b, 0], [-b, H - 0.1], [b, H - 0.1], [b, 0]]
        nat.yta(m, 3, (v, w) => { const q = prof[Math.round(w * 3)]; return ut(v * L, q[0], q[1]) }, gron ? [0.007, 0.011, 0.004] : [0.012, 0.012, 0.006])
        for (const v of [0, L]) nat.yta(1, 1, (e, w) => ut(v ? L - 0.02 : 0.02, (w - 0.5) * 2 * b, e * (H - 0.1)), [0.008, 0.011, 0.005], v > 0)
        tacke.yta(Math.max(2, Math.round(L / (kvalitet === 'lag' ? 2.5 : 1))), 4, (v, w) => { const u = w * 2 - 1; return ut(v * L, u * (B / 2 + 0.02), H + 0.09 + brus(v * L * 0.9, u, i, 22) * 0.05 - Math.abs(u) ** 3 * 0.13) }, [1, 1, 1])
      }
    }
    grupp.add(...satser.map((s) => s.bygg(false, 45)))
  }

  // --- Buskar i allmänhet: några klot med kvistar och ett grenverk som syns på vintern ---
  const kvistar = new Kortsats(VIKT, kvist), bak = new Kortsats(PLAN, kvist)
  interface Klot { x: number; y: number; z: number; r: number; h?: number }
  const buske = (fro: number, klot: Klot[], o: { rot: [number, number][]; cell: Cell[]; vinter?: Cell | null; antal: number; s?: [number, number]; farg?: V3; spridning?: V3; upp?: number; ved?: V3; genom?: number; topp?: V3; /** Antal ljusa blomställningar på ovansidan. */ blom?: number }) => {
    const r = slump(fro), yta = klot.reduce((s, k) => s + k.r * k.r, 0), [sa, sb] = o.s ?? [0.17, 0.27], lagst = Math.min(...klot.map((k) => k.y - (k.h ?? k.r))), hogst = Math.max(...klot.map((k) => k.y + (k.h ?? k.r)))
    for (const k of klot) {
      const m = Math.round((o.antal * tat * k.r * k.r) / yta), hh = k.h ?? k.r
      for (let i = 0; i < m; i++) {
        const d = sfar(r, -0.75), f = i % 3 === 0 ? spann(r, 0.5, 0.82) : r() < 0.1 ? spann(r, 1.05, 1.24) : spann(r, 0.82, 1.06), l = 1 + brus(k.x + d[0] * 1.7, k.y + d[1] * 1.7, k.z + d[2] * 1.7, fro) * 0.26 + brus(k.x + d[0] * 4.5, k.y + d[1] * 4.5, k.z + d[2] * 4.5, fro + 1) * 0.12, p: V3 = [k.x + d[0] * k.r * f * l, k.y + d[1] * hh * f * l, k.z + d[2] * k.r * f * l]
        if (p[1] < 0.04 || klot.some((q) => q !== k && Math.hypot(p[0] - q.x, ((p[1] - q.y) * q.r) / (q.h ?? q.r), p[2] - q.z) < q.r * 0.72)) continue
        const n = norm([d[0], d[1] + 0.15, d[2]]), y = norm(add(add(add(d, UPP, o.upp ?? 0.5), sfar(r), 0.75), d, 0)), z = norm(add(add(d, UPP, 0.45), sfar(r), 0.7)), s = spann(r, sa, sb) * stor, h = (p[1] - lagst) / (hogst - lagst), t = spann(r, 0.72, 1.22), F = o.farg ?? [1, 1, 1], S = o.spridning ?? [0.15, 0.08, 0.05], g = r() * 2 - 1, tp = o.topp ?? [1, 1, 1]
        ;(k.z < -12 ? bak : kvistar).lagg({ p: add(p, y, -s * 0.45), y, z, s, n, ao: Math.max(0.14, Math.min(1, (f < 0.82 ? 0.25 + (f - 0.5) * 1.1 : 0.86 + (f - 0.82) * 0.6) * (0.45 + 0.55 * Math.min(1, h * 1.8)))), cell: o.cell[Math.floor(r() * o.cell.length)], vinter: o.vinter === undefined ? (r() < 0.5 ? 'vupp1' : 'vupp2') : o.vinter, vinterS: s * 1.5, farg: [0, 1, 2].map((q) => (F[q] + S[q] * g) * t * (1 + (tp[q] - 1) * Math.max(0, d[1]))) as V3, vind: 0.35 })
      }
      const rb = slump(fro + 5000)
      for (let i = 0; i < ((o.blom ?? 0) * Math.max(0.5, tat) * k.r * k.r) / yta; i++) {
        const d = sfar(rb, -0.1), l = 1 + brus(k.x + d[0] * 1.7, k.y + d[1] * 1.7, k.z + d[2] * 1.7, fro) * 0.26 + brus(k.x + d[0] * 4.5, k.y + d[1] * 4.5, k.z + d[2] * 4.5, fro + 1) * 0.12, p: V3 = [k.x + d[0] * k.r * 1.05 * l, k.y + d[1] * hh * 1.05 * l, k.z + d[2] * k.r * 1.05 * l]
        if (!klot.some((q) => q !== k && Math.hypot(p[0] - q.x, ((p[1] - q.y) * q.r) / (q.h ?? q.r), p[2] - q.z) < q.r * 0.95)) blomma(rb, p, d, spann(rb, 0.028, 0.055), 4, [0.72, 0.72, 0.5])
      }
      // Grenar från roten ut i klotet
      const vf = o.ved ?? [0.105, 0.085, 0.067]
      for (let i = 0; i < Math.max(3, Math.round(k.r * 9 * tat)); i++) {
        const b = o.rot[Math.floor(r() * o.rot.length)], a: V3 = [b[0] + spann(r, -0.06, 0.06), 0, b[1] + spann(r, -0.06, 0.06)], d = sfar(r, -0.2), e: V3 = [k.x + d[0] * k.r * 0.85, k.y + d[1] * hh * 0.85, k.z + d[2] * k.r * 0.85], m: V3 = [a[0] * 0.75 + e[0] * 0.25 + spann(r, -0.22, 0.22), (a[1] + e[1]) * spann(r, 0.45, 0.72), a[2] * 0.75 + e[2] * 0.25 + spann(r, -0.22, 0.22)], pts: V3[] = []
        const leder = k.z < -12 ? 3 : 6 // bakom huset syns grenarna bara på håll
        for (let q = 0; q <= leder; q++) { const t = q / leder, w = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t]; pts.push([0, 1, 2].map((c) => a[c] * w[0] + m[c] * w[1] + e[c] * w[2] + spann(r, -0.022, 0.022)) as V3) }
        nat.ror(pts, (0.008 + k.r * 0.011) * spann(r, 0.55, 1.3), 0.003, vf.map((v) => v * spann(r, 0.7, 1.2)) as V3, k.z < -12 ? 3 : 4)
      }
    }
  }
  const GUL: V3 = [1.3, 1.12, 0.8]
  // Planteringen mot 68, läst ur drönarfotot
  buske(6801, [{ x: -5.85, y: 1.95, z: -1.35, r: 0.78, h: 0.62 }, { x: -6.45, y: 1.85, z: -1.9, r: 0.7, h: 0.62 }, { x: -5.6, y: 1.8, z: -2.25, r: 0.6, h: 0.55 }], { rot: [[-5.62, -1.55], [-5.75, -1.75]], cell: ['blom', 'buske1', 'blom', 'buske2', 'buske1'], antal: 1900, s: [0.19, 0.3], farg: [1.05, 1.14, 1.05], topp: [1.12, 1.08, 1], blom: 110 })
  buske(6802, [{ x: -7.15, y: 1.15, z: -1.0, r: 0.86, h: 0.85 }, { x: -7.75, y: 0.95, z: -1.7, r: 0.7, h: 0.8 }, { x: -6.95, y: 0.85, z: -0.05, r: 0.62, h: 0.62 }, { x: -7.3, y: 1.45, z: -2.3, r: 0.7, h: 0.6 }], { rot: [[-7.2, -0.9], [-7.4, -1.6], [-7.0, -0.4]], cell: ['buske1', 'buske2', 'buske2'], antal: 2900, s: [0.19, 0.3], farg: [1, 1.1, 1.02], topp: [1.22, 1.1, 0.95], blom: 46 })
  buske(6803, [{ x: -8.55, y: 0.85, z: 4.2, r: 0.9, h: 0.8 }, { x: -8.7, y: 0.75, z: 5.3, r: 0.85, h: 0.72 }, { x: -9.05, y: 0.62, z: 6.15, r: 0.72, h: 0.6 }, { x: -8.0, y: 0.6, z: 3.25, r: 0.55, h: 0.55 }], { rot: [[-8.5, 4.3], [-8.7, 5.3], [-9.0, 6.1]], cell: ['buske2', 'buske1'], antal: 3500, farg: [1.28, 1.3, 1.12], spridning: [0.2, 0.06, 0.1], topp: [1.2, 1.08, 0.95], s: [0.18, 0.29] })
  buske(6804, [{ x: -9.5, y: 0.5, z: 4.75, r: 0.4, h: 0.44 }, { x: -9.85, y: 0.38, z: 5.5, r: 0.36, h: 0.36 }], { rot: [[-9.6, 5.0]], cell: ['buske2', 'buske1'], antal: 330, farg: [1.3, 1.02, 0.66], spridning: [0.25, 0.12, 0.12], s: [0.12, 0.2] })
  buske(6805, [{ x: -7.65, y: 0.98, z: 2.0, r: 0.32, h: 0.62 }, { x: -7.62, y: 0.42, z: 2.3, r: 0.32, h: 0.4 }], { rot: [[-7.68, 2.1]], cell: ['rod'], antal: 560, s: [0.15, 0.24], farg: [0.5, 0.55, 0.65], spridning: [0.16, 0.1, 0.1], ved: [0.09, 0.05, 0.045] })
  buske(6806, [{ x: -8.35, y: 0.22, z: -0.25, r: 0.36, h: 0.24 }, { x: -8.05, y: 0.18, z: -0.6, r: 0.28, h: 0.2 }], { rot: [[-8.3, -0.3]], cell: ['mork'], vinter: null, antal: 170, s: [0.18, 0.28], upp: 1.2, farg: [1, 1, 1] })
  buske(6807, [{ x: -8.0, y: 0.14, z: 1.75, r: 0.34, h: 0.18 }, { x: -7.3, y: 0.12, z: 1.2, r: 0.24, h: 0.15 }, { x: -8.15, y: 0.12, z: 2.5, r: 0.28, h: 0.14 }, { x: -7.0, y: 0.13, z: 1.0, r: 0.22, h: 0.16 }, { x: -7.45, y: 0.12, z: 3.1, r: 0.24, h: 0.15 }, { x: -7.85, y: 0.13, z: 5.2, r: 0.26, h: 0.18 }, { x: -7.95, y: 0.12, z: 6.3, r: 0.3, h: 0.17 }, { x: -9.9, y: 0.12, z: 6.35, r: 0.4, h: 0.16 }, { x: -8.8, y: 0.12, z: 3.2, r: 0.22, h: 0.14 }], { rot: [[-8, 1.8]], cell: ['buske1', 'buske2'], vinter: null, antal: 620, s: [0.1, 0.16], farg: [0.85, 0.98, 0.9] })
  buske(6808, [{ x: -5.85, y: 1.75, z: -4.6, r: 0.62, h: 0.5 }, { x: -5.55, y: 1.55, z: -5.05, r: 0.5, h: 0.45 }], { rot: [[-5.7, -5.0]], cell: ['silver'], antal: 520, s: [0.22, 0.34], upp: -0.15 })
  // Klippta runda buskar i bädden framför 64
  for (const [x, z, R, f] of [[17.75, 5.75, 0.62, 1], [22.75, 5.6, 0.55, 2]] as const) buske(6460 + f, [{ x, y: 0.5, z, r: R, h: 0.55 }], { rot: [[x, z]], cell: ['hack1', 'hack2', 'hack3'], vinter: 'hack2', antal: 950, s: [0.1, 0.16], farg: [0.66, 0.78, 0.74] })
  // Vildvuxen rad i trädgården bakom 68 och 66
  const BAK: [number, number, number, number, number, V3][] = [
    [-7.6, -40, 1.9, 1.9, 1, [0.7, 0.84, 0.8]], [-5.9, -37.2, 1.6, 1.4, 1, [0.92, 0.98, 0.8]], [-5.4, -34.4, 1.55, 1.45, 0, [0.82, 0.94, 0.84]], [-7.3, -32.6, 1.6, 1.7, 0, [0.6, 0.76, 0.74]], [-5.0, -31.4, 1.5, 1.4, 1, [0.95, 1, 0.8]], [-4.7, -28.6, 1.4, 1.35, 0, [0.8, 0.94, 0.8]], [-4.5, -26.3, 1.4, 1.3, 1, [0.96, 1, 0.78]], [-6.3, -28.2, 1.3, 1.2, 0, [0.6, 0.72, 0.7]],
    [-3.6, -24.0, 1.0, 0.9, 1, [0.64, 0.74, 0.76]], [-4.7, -23.4, 1.35, 1.2, 0, [0.76, 0.9, 0.8]], [-6.4, -21.4, 1.75, 1.55, 0, [0.58, 0.74, 0.74]], [-4.4, -20.8, 1.35, 1.15, 0, [0.7, 0.8, 0.76]], [-5.6, -18.8, 1.3, 1.25, 1, [0.62, 0.76, 0.74]], [-4.4, -18.2, 1.15, 1.0, 0, [0.9, 0.92, 0.84]], [-4.7, -15.9, 1.15, 1.1, 0, [0.86, 0.9, 0.84]],
    [-8.4, -25.5, 1.1, 0.9, 1, [0.5, 0.54, 0.56]], [-9.8, -29.0, 1.5, 1.9, 0, [0.66, 0.82, 0.86]], [-9.6, -33.6, 1.7, 2.2, 1, [0.58, 0.72, 0.72]], [-0.4, -25.9, 0.42, 0.35, 1, GUL], [-1.6, -26.9, 0.35, 0.33, 0, [0.6, 0.75, 0.75]], [0.1, -33.1, 0.3, 0.3, 1, [0.9, 0.7, 0.6]]
  ]
  BAK.forEach(([x, z, R, y, c, f], i) => buske(6900 + i, [{ x, y, z, r: R, h: Math.min(R, y * 0.97) }, { x: x + 0.45 * R, y: y * 0.8, z: z - 0.7 * R, r: R * 0.75, h: R * 0.7 }], { rot: [[x, z]], cell: c ? ['buske1', 'buske2'] : ['buske2', 'hack1', 'buske1'], antal: Math.round(560 * R * R), s: [0.24, 0.38], farg: f, topp: [1.15, 1.08, 0.95] }))

  // Gräsliknande perenner, ogräs vid murens fot och i fogarna
  {
    const r = slump(77), stra = (x: number, z: number, m: number, a: number, b: number, sp: number, F: V3) => { for (let i = 0; i < m; i++) { const v = r() * 6.28, d: V3 = [Math.cos(v), 0, Math.sin(v)]; kvistar.lagg({ p: [x + d[0] * sp * r(), -0.01, z + d[2] * sp * r()], y: norm(add(UPP, d, spann(r, 0, 0.45))), z: d, s: spann(r, a, b), n: norm(add(d, UPP, 0.5)), ao: 0.7, cell: 'stra', vinter: 'stra', farg: F.map((f) => f * spann(r, 0.75, 1.2)) as V3, vind: 0.7 }) } }
    stra(2.35, 5.0, Math.max(4, 9 * tat), 0.5, 0.85, 0.12, [0.95, 1, 0.9])
    for (let i = 0; i < 46 * Math.max(0.5, tat); i++) {
      const vid = r(), x = vid < 0.62 ? spann(r, 5.9, 13.3) : vid < 0.9 ? spann(r, 0, 3.8) : spann(r, 5.75, 5.95), z = vid < 0.62 ? 6.77 : vid < 0.9 ? 6.92 : spann(r, 3.2, 6.8)
      if (vid < 0.5 && r() < 0.35) { for (let j = 0; j < 4; j++) kvistar.lagg({ p: [x + spann(r, -0.05, 0.05), 0, z], y: norm([spann(r, -0.7, 0.7), 1, spann(r, 0, 0.8)]), z: norm([spann(r, -0.4, 0.4), 0.5, 1]), s: spann(r, 0.07, 0.17), n: [0, 0.8, 0.6], ao: 0.8, cell: 'buske1', vinter: null, farg: [0.95, 1, 0.85], vind: 0.3 }) } else stra(x, z, 2 + Math.floor(r() * 3), 0.06, 0.2, 0.03, [1.05, 1.02, 0.8])
    }
    // Längre strån som klipparen inte når, vid häckens fot och runt stenarna. De sticker upp ur snön på vintern.
    const kant = (x: number, z: number) => { for (let i = 0; i < 3; i++) { const v = r() * 6.28, d: V3 = [Math.cos(v), 0, Math.sin(v)]; kvistar.lagg({ p: [x + spann(r, -0.05, 0.05), -0.01, z + spann(r, -0.05, 0.05)], y: norm(add(UPP, d, spann(r, 0.05, 0.5))), z: d, s: spann(r, 0.08, 0.15), n: norm(add(d, UPP, 0.1)), ao: 0.5, cell: 'stra', vinter: 'stra', vinterS: spann(r, 0.32, 0.5), farg: [1.5, 1.2, 0.8].map((f) => f * spann(r, 0.75, 1.15)) as V3, vind: 0.6 }) } }
    for (let i = 0; i < 26 * Math.max(0.5, tat); i++) kant(HACK.x0 - spann(r, 0.02, 0.16), spann(r, -9, 6.4))
    for (const q of STENBUMLINGAR) for (let i = 0; i < 6; i++) { const v = r() * 6.28; kant(q.x + Math.cos(v) * q.r * 1.02, q.z + Math.sin(v) * q.r * 1.02) }
    // Dagliljor och liknande i trädgården bakom
    for (const [x, z] of [[-0.7, -24.4], [0.1, -25.0], [-1.3, -23.7]]) stra(x, z, 10, 0.4, 0.65, 0.25, [1.7, 1.35, 0.7])
  }
  // --- Krukor vid entrén ---
  {
    const r = slump(99)
    const kruka = (x: number, y: number, z: number, prof: [number, number][], m: MeshStandardNodeMaterial, fyr = false) => { const o = new Mesh(new LatheGeometry(prof.map((p) => new Vector2(...p)), fyr ? 4 : 28, fyr ? Math.PI / 4 : 0), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; grupp.add(o) }
    const sten = medSno(new MeshStandardNodeMaterial({ color: 0x8d8a83, roughness: 0.85 })), vit = medSno(new MeshStandardNodeMaterial({ color: 0xc9c8c2, roughness: 0.6 }))
    kruka(5.76, 0.05, 0.42, [[0, 0], [0.095, 0], [0.13, 0.2], [0.14, 0.2], [0.14, 0.23], [0.12, 0.23], [0.115, 0.2], [0, 0.2]], sten)
    kruka(6.4, 0.02, 0.36, [[0, 0], [0.1, 0], [0.175, 0.56], [0.155, 0.56], [0.15, 0.52], [0, 0.52]], vit)
    // Vit pelargon med rödbruna blad nertill
    for (let i = 0; i < 9; i++) { const d = norm([Math.cos(i * 2.4) * (0.25 + i * 0.09), 1, Math.sin(i * 2.4) * (0.25 + i * 0.09)]); blomma(r, [5.76 + d[0] * 0.17, 0.33 + d[1] * 0.16 + spann(r, -0.02, 0.02), 0.42 + d[2] * 0.17], d, spann(r, 0.03, 0.04), 8, [0.86, 0.85, 0.8]) }
    for (let i = 0; i < 46; i++) { const d = sfar(r, 0), rod = i % 3 === 0 && d[1] < 0.6, y = norm(add(add(d, UPP, 0.5), sfar(r), 0.4)); kvistar.lagg({ p: [5.76 + d[0] * 0.05, rod ? 0.24 : 0.3, 0.42 + d[2] * 0.05], y: rod ? norm(add(d, UPP, -0.1)) : y, z: norm(add(d, UPP, 0.8)), s: rod ? spann(r, 0.17, 0.25) : spann(r, 0.17, 0.27), n: norm(add(d, UPP, 0.4)), ao: 0.6 + d[1] * 0.4, cell: rod ? 'rod' : i % 2 ? 'blom' : 'buske1', vinter: 'vupp2', vinterS: 0.2, farg: rod ? [0.8, 1, 1.1] : [1, 1.06, 1], vind: 0.2 }) }
  }

  // Enstaka fallna löv i gräset, flest under björkarna
  {
    const r = slump(55), lov = (x: number, z: number, y: number) => {
      if (gronska(x, z) < 0.6) return
      const k = 1 + Math.floor(r() * 4), n = norm(add(UPP, sfar(r), 0.5)), v = r() * 6.28
      bak.lagg({ p: [x, markhojd(x, z) + y, z], y: [Math.cos(v), 0, Math.sin(v)], z: n, s: k === 4 ? spann(r, 0.06, 0.09) : spann(r, 0.035, 0.055), n, ao: 1, cell: `fallet${k}` as Cell, vinter: null, farg: [1, 1, 1].map((c) => c * spann(r, 0.75, 1.15)) as V3, vind: 0 })
    }
    for (let i = 0; i < 80 * tat; i++) lov(spann(r, 4, 13.2), spann(r, -4, 6.6), spann(r, 0.025, 0.045))
    for (const t of NARA) if (t.sort !== 'rund') { const h = tillHus66(new Vector3(t.x, 0, t.z)); for (let i = 0; i < 70 * tat; i++) { const v = r() * 6.28, q = 0.4 + 7.5 * r() ** 0.8; lov(h.x + Math.cos(v) * q, h.z + Math.sin(v) * q, spann(r, 0.035, 0.08)) } }
  }
  grupp.add(kvistar.bygg(true, 12), bak.bygg(true, 30))

  // --- Funkia och ormbunkar: egna böjda blad ---
  {
    const r = slump(88), hosta = new Kortsats(BAGE(0.09, 1.05), blank), orm = new Kortsats(BAGE(-0.05, 1.25), kvist)
    const funkia = (x: number, z: number, R: number, m: number, f: V3) => { for (let i = 0; i < m; i++) { const q = i / m, v = i * 2.4 + spann(r, -0.3, 0.3), d: V3 = [Math.cos(v), 0, Math.sin(v)], l = 0.03 + q * R * 0.5, y = norm(add([d[0], 0, d[2]], UPP, 1.25 - q * 0.95)); hosta.lagg({ p: [x + d[0] * l, 0.2 + (1 - q) * 0.17 - q * 0.08, z + d[2] * l], y, z: norm(add(UPP, d, -0.35)), s: spann(r, 0.2, 0.27) * (0.8 + q * 0.35), n: norm(add(d, UPP, 1.3)), ao: 0.55 + q * 0.45, cell: 'hosta', vinter: null, farg: f.map((c) => c * spann(r, 0.85, 1.1)) as V3, vind: 0.15 }) } }
    funkia(-8.0, 0.9, 0.58, 64, [0.98, 1, 0.9]); funkia(-1.0, -24.0, 0.7, 60, [1.1, 0.98, 0.7]); funkia(-0.1, -24.9, 0.6, 46, [1.15, 0.95, 0.65])
    const bunke = (x: number, z: number, s: number, m: number) => { for (let i = 0; i < m; i++) { const v = (i / m) * 6.283 + spann(r, -0.3, 0.3), d: V3 = [Math.cos(v), 0, Math.sin(v)]; orm.lagg({ p: [x + d[0] * 0.03, 0.01, z + d[2] * 0.03], y: norm(add(UPP, d, spann(r, 0.35, 0.8))), z: norm(add(UPP, d, -1.4)), s: s * spann(r, 0.75, 1.1), n: norm(add(UPP, d, 0.6)), ao: 0.85, cell: 'ormbunke', vinter: null, farg: [1, 1, 0.95].map((c) => c * spann(r, 0.8, 1.15)) as V3, vind: 0.35 }) } }
    for (const [x, z, s, m] of [[-6.85, -6.0, 0.55, 12], [-6.45, -6.75, 0.6, 12], [-7.05, -5.2, 0.42, 10], [-6.1, -7.5, 0.5, 11], [-5.5, -3.4, 0.4, 10], [-5.7, -7.9, 0.45, 9]]) bunke(x, z, s, m)
    grupp.add(hosta.bygg(), orm.bygg())
  }

  grupp.add(nat.bygg(ved))
  const t = tacke.bygg(snomat, false); sno.push(t); grupp.add(t)
  const blom = blommor.bygg(ved, false); grupp.add(blom)
  return { grupp, sno, blom }
}
