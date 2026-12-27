// Räknehjälp som bilar_fin.mjs, bilar_huv.mjs, bilar_front.mjs, bilar_nos.mjs och bilar_lr.mjs delar. Ett nät är { p, n, ix, c, uv }: läge, normal, trianglar, färg och kant, som vanliga listor.
export const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l) }
export const kryss = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const mjuk = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Mjuk kurva genom punkterna [x, y] utan att skjuta över. Börjar den i x = 0 är den vågrät där, eftersom bilen är spegelvänd kring mitten. */
export function kurva(P) {
  const X = P.map((p) => p[0]), Y = P.map((p) => p[1]), n = X.length - 1, h = X.slice(1).map((x, i) => x - X[i]), d = h.map((q, i) => (Y[i + 1] - Y[i]) / q)
  const m = Y.map((_, i) => { if (!i) return X[0] === 0 ? 0 : d[0]; if (i === n) return d[n - 1]; const a = d[i - 1], b = d[i]; if (a * b <= 0) return 0; const u = 2 * h[i] + h[i - 1], v = h[i] + 2 * h[i - 1]; return (u + v) / (u / a + v / b) })
  return (x) => { if (x <= X[0]) return Y[0]; if (x >= X[n]) return Y[n]; let i = 0; while (x > X[i + 1]) i++; const t = (x - X[i]) / h[i], u = 1 - t; return Y[i] * (1 + 2 * t) * u * u + m[i] * h[i] * t * u * u + Y[i + 1] * t * t * (3 - 2 * t) - m[i + 1] * h[i] * t * t * u }
}
/** Sammanhängande bitar i ett nät: listor med trianglar och bitens mått från a till b. */
export function bitar(o) {
  const n = o.p.length / 3, far = Int32Array.from({ length: n }, (_, i) => i), rot = (i) => { while (far[i] !== i) i = far[i] = far[far[i]]; return i }, H = new Map(), G = new Map()
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((c) => Math.round(o.p[i * 3 + c] * 1e4)).join(); if (H.has(k)) far[rot(i)] = rot(H.get(k)); else H.set(k, i) }
  for (let t = 0; t < o.ix.length; t += 3) { far[rot(o.ix[t])] = rot(o.ix[t + 1]); far[rot(o.ix[t + 2])] = rot(o.ix[t + 1]) }
  for (let t = 0; t < o.ix.length; t += 3) { const r = rot(o.ix[t]); let g = G.get(r); if (!g) G.set(r, (g = { t: [], a: [9, 9, 9], b: [-9, -9, -9] })); g.t.push(t); for (let q = 0; q < 3; q++) for (let c = 0; c < 3; c++) { const v = o.p[o.ix[t + q] * 3 + c]; g.a[c] = Math.min(g.a[c], v); g.b[c] = Math.max(g.b[c], v) } }
  return [...G.values()]
}
/** Framdelens plåtar, var och en som en mängd hörn: huven, de två skärmarna och stötfångaren. Stolparna, taket och dörrarna är andra bitar. */
export function platar(lack) {
  const B = bitar(lack).filter((b) => b.a[2] > 0.8 && b.b[2] > 2.05), bred = (b) => b.b[0] - b.a[0] > 1, hor = (f) => new Set(B.filter(f).flatMap((b) => b.t.flatMap((t) => lack.ix.slice(t, t + 3))))
  const ut = { huv: hor((b) => bred(b) && b.a[1] > 0.55), stot: hor((b) => bred(b) && b.a[1] < 0.4), vanster: hor((b) => !bred(b) && b.a[2] < 1 && b.a[0] > 0), hoger: hor((b) => !bred(b) && b.a[2] < 1 && b.b[0] < 0) }
  for (const [namn, s] of Object.entries(ut)) if (!s.size) throw new Error(`hittar inte plåten: ${namn}`)
  return ut
}
/** Flyttar hörnen med W(x, y, z) och vrider normalerna med ytan. `med` väljer vilka hörn. */
export function flytta(o, W, med) {
  const e = 0.002
  for (let i = 0; i < o.p.length; i += 3) {
    const p = o.p.slice(i, i + 3); if (p[2] < 0.86 || (med && !med(i / 3))) continue
    const n = o.n.slice(i, i + 3), h = Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], a = norm(kryss(n, h)), b = kryss(n, a), f = (d, k) => W(p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k), [a1, a0, b1, b0] = [f(a, e), f(a, -e), f(b, e), f(b, -e)], m = norm(kryss(a1.map((v, c) => v - a0[c]), b1.map((v, c) => v - b0[c])))
    o.p.splice(i, 3, ...W(...p)); if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.2) o.n.splice(i, 3, ...m)
  }
}
/** Delar alla kanter som är längre än `langst(mitten, hörn)`, så att smala trianglar kan böjas utan att vikas. Lika kanter delas lika i alla plåtar. */
export function finare(o, langst, med) {
  for (let varv = 0; varv < 8; varv++) {
    const M = new Map(), ix = [], P = (i) => o.p.slice(i * 3, i * 3 + 3)
    const mitt = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (M.has(k)) return M.get(k); const p = P(a), q = P(b), m = p.map((v, c) => (v + q[c]) / 2); let i = -1; if (Math.hypot(...p.map((v, c) => v - q[c])) > langst(m, a)) { i = o.p.length / 3; o.p.push(...m); o.n.push(...norm([0, 1, 2].map((c) => o.n[a * 3 + c] + o.n[b * 3 + c]))); if (o.c) o.c.push(...o.c.slice(a * 4, a * 4 + 4)); if (o.uv) o.uv.push(...o.uv.slice(a * 2, a * 2 + 2)); med?.(a, i) } M.set(k, i); return i }
    for (let t = 0; t < o.ix.length; t += 3) {
      const [a, b, c] = o.ix.slice(t, t + 3), e = [mitt(a, b), mitt(b, c), mitt(c, a)], n = e.filter((i) => i >= 0).length
      if (!n) ix.push(a, b, c); else if (n === 3) ix.push(a, e[0], e[2], e[0], b, e[1], e[2], e[1], c, e[0], e[1], e[2])
      else { const r = n === 1 ? e.findIndex((i) => i >= 0) : (e.indexOf(-1) + 1) % 3, [p, q, w] = [[a, b, c], [b, c, a], [c, a, b]][r], x = e[r]; if (n === 1) ix.push(p, x, w, x, q, w); else { const y = e[(r + 1) % 3]; ix.push(x, q, y, p, x, y, p, y, w) } }
    }
    const klart = ix.length === o.ix.length; o.ix = ix; if (klart) return
  }
}
/** Ger en funktion som hittar den närmaste punkten på ytan, och ytans normal där. `med` väljer vilka hörn som ska räknas. */
export function narmast(o, med) {
  const T = [], P = (i) => o.p.slice(i * 3, i * 3 + 3), N = (i) => o.n.slice(i * 3, i * 3 + 3), minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  for (let t = 0; t < o.ix.length; t += 3) { const i = o.ix.slice(t, t + 3), p = i.map(P); if (p.some(med)) T.push({ p, n: i.map(N) }) }
  if (!T.length) throw new Error('ingen yta att leta på')
  const pa = (p, [a, b, c]) => { // närmaste punkten på en triangel, som andelar av dess tre hörn
    const ab = minus(b, a), ac = minus(c, a), ap = minus(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return [1, 0, 0]
    const bp = minus(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return [0, 1, 0]
    const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const t = d1 / (d1 - d3); return [1 - t, t, 0] }
    const cp = minus(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return [0, 0, 1]
    const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const t = d2 / (d2 - d6); return [1 - t, 0, t] }
    const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const t = (d4 - d3) / (d4 - d3 + d5 - d6); return [0, 1 - t, t] }
    const s = 1 / (va + vb + vc); return [va * s, vb * s, vc * s]
  }
  return (p) => { let bast = 1e9, ut = null; for (const t of T) { const w = pa(p, t.p), q = [0, 1, 2].map((c) => w[0] * t.p[0][c] + w[1] * t.p[1][c] + w[2] * t.p[2][c]), d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (d < bast) { bast = d; ut = { p: q, n: norm([0, 1, 2].map((c) => w[0] * t.n[0][c] + w[1] * t.n[1][c] + w[2] * t.n[2][c])) } } } return ut }
}
/** Tar bort trianglar i framdelen som vikts så att baksidan syns: de ritas som svarta flisor, och plåten intill täcker redan samma yta. Är de många har något gått sönder. */
export function utanVikta(o) {
  let yta = 0
  const vikt = (T) => { const [a, b, c] = T.map((i) => o.p.slice(i * 3, i * 3 + 3)); if (Math.max(a[2], b[2], c[2]) < 0.86) return false; const g = kryss(b.map((v, k) => v - a[k]), c.map((v, k) => v - a[k])), m = [0, 1, 2].map((k) => T.reduce((s, i) => s + o.n[i * 3 + k], 0)); if (g[0] * m[0] + g[1] * m[1] + g[2] * m[2] >= 0) return false; yta += Math.hypot(...g) / 2; return true }
  const ix = []; for (let t = 0; t < o.ix.length; t += 3) { const T = o.ix.slice(t, t + 3); if (!vikt(T)) ix.push(...T) }
  const n = (o.ix.length - ix.length) / 3; o.ix = ix; console.log('  vikta trianglar borttagna:', n, 'yta', (yta * 1e4).toFixed(1), 'cm2'); if (yta > 0.002) throw new Error('plåten viker sig: för stor yta är vänd bakåt')
}
