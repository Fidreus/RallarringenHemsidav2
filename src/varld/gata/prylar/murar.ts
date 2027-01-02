/** Murar, kantstenar och stenblock. Varje sten har sin egen form. */
import { slump } from '../../slump'
import { brusCpu } from '../../mark/brus'
import { stenform } from '../../mark/murar'
import type { Kvalitet } from '../../typer'
import { hojd, type P2 } from '../data'
import { hojdMark } from '../hojd'
import { hex, HOPPA, i, norm, type Nat, type Ram, type Snonat, type V3, type Yta } from './form'
import { JORD62, MURAR, type Murbit, type Sten } from './lista'

/** En huggen sten: låda med rundade kanter, indelad i n rutor per sida och ojämn. rund 0,1 = block, 0,4 = natursten. Botten ritas inte, och inte heller sidorna i `utom`, som vetter mot en granne. */
function block(m: Nat, r: Ram, l: number, h: number, d: number, rund: number, grov: number, fro: number, n: number, yta: Yta, utom = 0) {
  if (n === 1 || m.grov) { m.lada(r, 0, 0, 0, l, h, d, yta, 0, utom | HOPPA.ner); return }
  const led = Array.from({ length: n + 1 }, (_, k) => (n < 3 ? (k * 2) / n - 1 : k === 0 ? -1 : k === n ? 1 : -0.86 + (1.72 * (k - 1)) / (n - 2 || 1))), id = new Map<string, number>(), P: V3[] = [], T: [number, number, number][] = [], halv = [l / 2, h / 2, d / 2]
  const f = Math.min(l, h, d) * rund
  const nod = (q: V3) => {
    const nyckel = q.map((v) => v.toFixed(3)).join()
    let k = id.get(nyckel)
    if (k === undefined) {
      k = P.length; id.set(nyckel, k)
      // Rundade kanter: punkten trycks in mot en mindre låda med radien f
      const p = q.map((v, a) => v * halv[a]), inom = p.map((v, a) => Math.sign(v) * Math.max(0, Math.min(Math.abs(v), halv[a] - f))), e = p.map((v, a) => v - inom[a]), le = Math.hypot(...e) || 1, ut = p.map((_, a) => inom[a] + (e[a] / le) * Math.min(le, f)) as V3
      const nr = norm(q.map((v, a) => v ** 3 / halv[a]) as V3), b = (brusCpu(0, fro * 3.1 + ut[0] + ut[2] * 0.7, fro * 1.7 + ut[1] * 1.3 - ut[2] * 0.5, 0.9) - 0.5) * 2 + (brusCpu(2, fro * 2.3 + ut[0] - ut[2] * 0.6, fro + ut[1], 0.45) - 0.5) * 0.8
      P.push(ut.map((v, a) => v + nr[a] * b * grov) as V3)
    }
    return k
  }
  for (const [a, t, u, v] of [[0, 1, 1, 2], [0, -1, 2, 1], [1, 1, 2, 0], [2, 1, 0, 1], [2, -1, 1, 0]] as const) if (!(utom & (1 << (a * 2 + (t > 0 ? 0 : 1))))) for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
    const q = (s: number, w: number) => { const p: V3 = [0, 0, 0]; p[a] = t; p[u] = led[s]; p[v] = led[w]; return nod(p) }, A = q(x, y), B = q(x + 1, y), C = q(x + 1, y + 1), D = q(x, y + 1)
    if ((x + y) % 2) T.push([A, B, C], [A, C, D]); else T.push([A, B, D], [B, C, D])
  }
  const N = P.map((): V3 => [0, 0, 0])
  for (const [a, b, c] of T) { const e = P[b].map((v, k) => v - P[a][k]), g = P[c].map((v, k) => v - P[a][k]), n3 = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[q][k] += n3[k] }
  const bas = m.p.n / 3
  P.forEach((p, k) => { const v = norm(N[k]); m.horn(i(r, p[0], p[1], p[2]), [0, 1, 2].map((a) => r.X[a] * v[0] + r.Y[a] * v[1] + r.Z[a] * v[2]) as V3, 0, 0, yta) })
  for (const [a, b, c] of T) m.tri(bas + a, bas + b, bas + c)
}

const stenyta = (farg: V3, slag: 'berg' | 'hugget' | 'puts'): Yta => ({ farg, ra: 0.9, metall: slag === 'puts' ? 1 : 0, slag: slag === 'hugget' ? 15.94 : 0 })

/** Stenarna i en stapelmur: höjd och ungefärlig längd. Jorden bakom når så här långt in från framsidan, dit marken har stigit till krönet. */
const SKIFT = 0.105, STEN = 0.34, JORD = 0.64
/** Stödmuren vid nr 5: raka skift i halvförband utan fog och krönsten. De räknas från krönet och neråt, och det understa går ner i marken. Där muren byter höjd går stenarna omlott från det ena stycket till det andra. */
function stapel(s: Murbit, m: Nat, sno: Snonat, fro: number, kval: Kvalitet) {
  const r = slump(12000 + fro * 31), bas = hex(s.farg), L = s.linje, s0 = [0], mossa = s.hojd > 0.5, jord = stenyta([0.05, 0.04, 0.028], 'berg')
  L.slice(1).forEach((q, k) => s0.push(s0[k] + Math.hypot(q[0] - L[k][0], q[1] - L[k][1])))
  const slut = s0[L.length - 1], n0 = Math.round(slut / STEN), l0 = slut / n0, antal = Math.round(s.hojd / SKIFT), granne = (p: P2, ande: number) => Math.round((MURAR.find((q) => q !== s && q.stil === 'stapel' && Math.hypot(q.linje.at(ande)![0] - p[0], q.linje.at(ande)![1] - p[1]) < 0.01)?.hojd ?? -1) / SKIFT), fore = granne(L[0], -1), efter = granne(L[L.length - 1], 0), punkt = (t: number): P2 => { let k = 1; while (k < L.length - 1 && s0[k] < t) k++; const u = (t - s0[k - 1]) / (s0[k] - s0[k - 1]); return [L[k - 1][0] + (L[k][0] - L[k - 1][0]) * u, L[k - 1][1] + (L[k][1] - L[k - 1][1]) * u] }
  /** Ramen mitt emellan två lägen: X längs muren, Z in mot tomten, och höjden 0 på marken utanför foten. */
  const ram = (a: number, b: number): Ram => { const p = punkt(a), q = punkt(b), l = Math.hypot(q[0] - p[0], q[1] - p[1]), x = (q[0] - p[0]) / l, z = (q[1] - p[1]) / l, g = (c: P2) => hojdMark(c[0], c[1], 9), y0 = g(p), y1 = g(q); return { o: [(p[0] + q[0]) / 2, (y0 + y1) / 2, (p[1] + q[1]) / 2], X: norm([x, (y1 - y0) / l, z]), Y: [0, 1, 0], Z: [-z, 0, x] } }
  const fram = -s.bredd / 2, P: V3[] = []
  for (let k = 0; k <= antal; k++) for (let q = 0, halv = (antal - k) % 2; q < n0 + halv; q++) {
    if (halv && q === n0 && antal - k <= efter) continue
    const a = halv && !(q === 0 && antal - k > fore) ? (q - 0.5) * l0 : q * l0, b = halv ? Math.min(slut, (q + 0.5) * l0) : (q + 1) * l0
    const f = ram(a, b), v = (0.78 + r() * 0.36) * (mossa ? 0.72 + r() * 0.4 : 1), gron = mossa ? r() * 0.12 : 0
    m.mark = f.o[1]; m.ton = r()
    f.o = i(f, 0, s.hojd - (k + 0.5) * SKIFT, fram + 0.12 + (r() - 0.5) * 0.016)
    block(m, f, b - a - 0.003, SKIFT - 0.002, 0.24, 0.09, 0.009, r() * 40, kval === 'hog' ? 3 : kval === 'mellan' ? 2 : 1, stenyta([bas[0] * v, bas[1] * v * (1 + gron * 0.5), bas[2] * v * (1 - gron)], 'hugget'), HOPPA.fram + (k ? HOPPA.upp : 0) + (b < slut - 0.01 ? HOPPA.hoger : 0) + (a > 0.01 ? HOPPA.vanster : 0))
  }
  const n = Math.ceil(slut / 0.5)
  for (let k = 0; k <= n; k++) {
    const f = ram(Math.max(0, (slut * (k - 0.5)) / n), Math.min(slut, (slut * (k + 0.5)) / n)), p = punkt((slut * k) / n), d = fram + JORD / 2
    P.push([p[0] + f.Z[0] * d, f.o[1] + s.hojd - 0.012, p[1] + f.Z[2] * d])
  }
  // Jorden bakom stenarna, också bakom fogarna
  for (let k = 1; k < L.length; k++) { const f = ram(s0[k - 1], s0[k]); m.mark = f.o[1]; m.ton = 0.2; m.lada(f, 0, (s.hojd - 0.02 - 0.15) / 2, fram + 0.05 + (JORD - 0.05) / 2, s0[k] - s0[k - 1] - 0.004, s.hojd - 0.02 + 0.15, JORD - 0.05, jord, 0, HOPPA.ner) }
  sno.strang(P, JORD, () => 0.085 + r() * 0.05)
}

export function mur(s: Murbit, m: Nat, sno: Snonat, fro: number, kval: Kvalitet) {
  if (s.stil === 'stapel') { stapel(s, m, sno, fro, kval); return }
  const r = slump(12000 + fro * 31), bas = hex(s.farg), n = kval === 'lag' ? 2 : 3, L = s.linje
  /** Går längs linjen från början till slut och ger ramen i punkten a meter in i sträckan k. */
  const strackor = L.slice(1).map((b, k) => { const a = L[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, l, x: (b[0] - a[0]) / l, z: (b[1] - a[1]) / l } })
  const plats = (q: (typeof strackor)[0], t: number, y: number, vrid = 0): Ram => { const x = q.a[0] + q.x * t, z = q.a[1] + q.z * t, e = 0.2, g = hojdMark(x, z, 9), lut = (hojdMark(x + q.x * e, z + q.z * e, 9) - g) / e, c = Math.cos(vrid), w = Math.sin(vrid), X = norm([q.x * c - q.z * w, lut, q.z * c + q.x * w]), Z = norm([-X[2], 0, X[0]]); return { o: [x, g + y, z], X, Y: [0, 1, 0], Z } }
  if (s.stil === 'puts') {
    const y = stenyta(bas, 'puts')
    for (const q of strackor) { const f = plats(q, 0, 0); m.mark = f.o[1]; m.ton = 0.5; m.lada(f, q.l / 2, s.hojd / 2 - 0.1, 0, q.l + s.bredd * 0.9, s.hojd + 0.2, s.bredd, y, 0.012, HOPPA.ner); m.lada(f, q.l / 2, s.hojd + 0.018, 0, q.l + s.bredd, 0.036, s.bredd + 0.05, stenyta([0.5, 0.5, 0.48], 'hugget'), 0.008) }
  } else {
    // Skift: låga murar har ett, högre två. Naturstenen läggs i ett skift av större stenar
    const natur = s.stil === 'natur', kant = s.stil === 'kant', skift = natur ? (s.hojd > 0.3 && s.bredd < 0.32 ? 2 : 1) : s.hojd > 0.24 ? 2 : 1, tackt = s.tackt ? 0.07 : 0
    // Mörk jord inne i muren, så att fogarna inte släpper igenom ljus. Under natursten i korta bitar som följer marken, annars sticker den upp där marken sjunker
    if (!kant) for (const q of strackor) for (let l = q.l - (natur ? 0.16 : 0.04), nk = natur ? Math.ceil(l / 0.5) : 1, b = 0; b < nk; b++) { const f = plats(q, q.l / 2 + ((b + 0.5) / nk - 0.5) * l, 0), h = s.hojd * (natur ? 0.62 : 0.9); m.mark = f.o[1]; m.ton = 0.2; m.lada(f, 0, h / 2 - 0.05, 0, l / nk, h + 0.1, s.bredd * (natur ? 0.4 : 0.8), stenyta([0.05, 0.045, 0.036], 'berg'), 0, HOPPA.ner) }
    for (let k = 0; k < skift; k++) for (const [a, q] of strackor.entries()) {
      const h0 = (k * (s.hojd - tackt)) / skift - (k ? 0 : 0.1), h1 = ((k + 1) * (s.hojd - tackt)) / skift, mal = s.langd ?? (kant ? 0.2 : natur ? (kval === 'lag' ? 0.5 : 0.42) : 0.4)
      for (let t = k % 2 && q.l > 1 ? -mal / 2 : 0; t < q.l - 0.05;) {
        const l = mal * (natur ? 0.65 + r() * 0.75 : kant ? 0.8 + r() * 0.4 : 1), t0 = Math.max(0, t), t1 = q.l - (t + l) < mal * 0.35 ? q.l : t + l
        t = t1
        if (t1 - t0 < 0.06) continue
        const f = plats(q, (t0 + t1) / 2, 0, (r() - 0.5) * (natur ? 0.12 : 0.03)), topp = h1 + (natur ? (r() - 0.5) * 0.09 * Math.min(1, s.hojd * 3) : kant ? (r() - 0.5) * 0.02 : (r() - 0.5) * 0.006), d = s.bredd * (natur ? 0.85 + r() * 0.3 : 1), v = natur || kant ? 0.62 + r() * 0.75 : 0.8 + r() * 0.4, vm = (r() - 0.5) * (natur ? 0.1 : 0.03)
        m.mark = f.o[1]; m.ton = r()
        f.o = i(f, 0, (h0 + topp) / 2, (r() - 0.5) * (natur ? 0.04 : 0.01))
        block(m, f, t1 - t0 - (natur ? -0.01 : 0.004), topp - h0, d, natur ? 0.42 : kant ? 0.25 : 0.12, natur ? 0.035 : 0.014, r() * 40, natur ? n : kval === 'lag' ? 1 : kant && kval !== 'hog' ? 2 : n, stenyta([bas[0] * v * (1 + vm), bas[1] * v, bas[2] * v * (1 - vm)], natur || kant ? 'berg' : 'hugget'), natur ? (k < skift - 1 ? HOPPA.upp : 0) : (t1 < q.l - 0.01 ? HOPPA.hoger : 0) + (t0 > 0.01 ? HOPPA.vanster : 0) + (k < skift - 1 ? HOPPA.upp : 0))
      }
      if (tackt && k === skift - 1) { const f = plats(q, q.l / 2, 0); m.mark = f.o[1]; m.lada(f, 0, s.hojd - tackt / 2, 0, q.l + (a ? 0 : 0.04), tackt, s.bredd + 0.06, stenyta(hex(s.tackt!), 'hugget'), 0.01) }
    }
  }
  // Snön ligger som en sammanhängande sträng på krönet
  const P: V3[] = []
  for (const [k, q] of strackor.entries()) { const nn = Math.max(1, Math.round(q.l / (kval === 'lag' ? 0.75 : 0.38))); for (let a = k ? 1 : 0; a <= nn; a++) { const f = plats(q, (q.l * a) / nn, 0); P.push(i(f, 0, s.hojd + (s.stil === 'puts' ? 0.034 : -0.012), 0)) } }
  sno.strang(P, s.bredd * 0.98 + (s.stil === 'puts' || s.tackt ? 0.05 : 0), () => 0.085 + r() * 0.05)
}

/** Jorden mellan murarna vid nr 62. */
export function jord(m: Nat) {
  const { a, b, bredd, h } = JORD62, n = 8
  for (let k = 0; k < n; k++) { const x = a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, z = a[1] + ((b[1] - a[1]) * (k + 0.5)) / n, y = hojd(x, z); m.mark = y - 1; m.ton = 0.3; m.lada({ o: [x, y, z], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }, 0, h - 0.05, 0, (b[0] - a[0]) / n + 0.01, 0.1, bredd, stenyta([0.045, 0.034, 0.024], 'berg'), 0, HOPPA.ner + HOPPA.fram + HOPPA.bak) }
}

export function sten(s: Sten, m: Nat, sno: Snonat, fro: number, kval: Kvalitet) {
  const r = slump(500 + fro * 17), stor = s.r > 0.33, det = m.grov ? (s.r > 0.45 ? 2 : 1) : kval === 'lag' ? (s.r > 0.45 ? 4 : stor ? 3 : 2) : kval === 'mellan' ? (stor ? 5 : 3) : stor ? 9 : 5
  const g = stenform(2100 + fro * 13, det, 4 + Math.floor(r() * 5), 0.85 + r() * 0.3, 0.62 + r() * 0.16), y = hojd(s.x, s.z), v = s.v ?? r() * 6.28, c = Math.cos(v), e = Math.sin(v), sx = s.r * 1.06, sz = s.r * (0.72 + r() * 0.26), sy = s.h * (s.platt ? 0.9 : 0.8), my = y + s.h - sy * 0.92, ton = (0.17 + 0.06 * r()) * s.ton, varm = (r() - 0.4) * 0.2
  const flytta = (p: V3): V3 => [s.x + (p[0] * c - p[2] * e) * sx, my + p[1] * sy, s.z + (p[0] * e + p[2] * c) * sz], vand = (n: V3): V3 => { const a = n[0] / sx, b = n[2] / sz; return norm([a * c - b * e, n[1] / sy, a * e + b * c]) }
  m.mark = y; m.ton = r()
  m.form(g, flytta, vand, stenyta([ton * (1 + varm), ton, ton * (0.97 - varm)], 'berg'))
  // Snömössan är stenens egen ovansida, lyft och utjämnad
  const p = g.attributes.position, n = g.attributes.normal, I = g.index!, id = new Map<number, number>(), tjock = Math.min(0.13, s.r * 0.3), vag = r() * 6.28
  // Täckningen följer mest höjden på stenen och bara lite dess bucklor, så att kanten blir en mjuk vågig linje. Utanför sjunker snön in i stenen
  const tack = (k: number) => { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), q = (y / Math.hypot(x, y, z)) * 0.62 + vand([n.getX(k), n.getY(k), n.getZ(k)])[1] * 0.38 + 0.05 * Math.sin(Math.atan2(z, x) * 3 + vag) + 0.03 * Math.sin(Math.atan2(z, x) * 7 - vag); return (q - 0.2) / 0.42 }
  const lyft = (k: number) => {
    let q = id.get(k)
    if (q === undefined) { const w = vand([n.getX(k), n.getY(k), n.getZ(k)]), P = flytta([p.getX(k), p.getY(k), p.getZ(k)]), a = tack(k), j = Math.max(0, Math.min(1, a)), t = j * (2 - j), ut = 0.022 * Math.max(-1.6, Math.min(1, a * 3)); q = sno.horn([P[0] + w[0] * ut, P[1] + tjock * t + w[1] * ut, P[2] + w[2] * ut], norm([w[0] * 0.75, w[1] + 0.35 * t, w[2] * 0.75]), P[1] - 0.015); id.set(k, q) }
    return q
  }
  for (let k = 0; k < I.count; k += 3) { const t = [I.getX(k), I.getX(k + 1), I.getX(k + 2)]; if (t.some((q) => tack(q) > 0)) sno.tri(...(t.map(lyft) as [number, number, number])) }
}
export const mitten = (L: P2[]): P2 => { const k = Math.floor((L.length - 1) / 2); return [(L[k][0] + L[k + 1][0]) / 2, (L[k][1] + L[k + 1][1]) / 2] }
