// Räknehjälp som bilar_huv.mjs och bilar_front.mjs delar.
export const mjuk = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Mjuk kurva genom punkterna [x, y] utan att skjuta över. */
export function kurva(P) {
  const X = P.map((p) => p[0]), Y = P.map((p) => p[1]), n = X.length - 1, h = X.slice(1).map((x, i) => x - X[i]), d = h.map((q, i) => (Y[i + 1] - Y[i]) / q)
  const m = Y.map((_, i) => { if (!i) return X[0] === 0 ? 0 : d[0]; if (i === n) return d[n - 1]; const a = d[i - 1], b = d[i]; if (a * b <= 0) return 0; const u = 2 * h[i] + h[i - 1], v = h[i] + 2 * h[i - 1]; return (u + v) / (u / a + v / b) })
  return (x) => { if (x <= X[0]) return Y[0]; if (x >= X[n]) return Y[n]; let i = 0; while (x > X[i + 1]) i++; const t = (x - X[i]) / h[i], u = 1 - t; return Y[i] * (1 + 2 * t) * u * u + m[i] * h[i] * t * u * u + Y[i + 1] * t * t * (3 - 2 * t) - m[i + 1] * h[i] * t * t * u }
}
