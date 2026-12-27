/**
 * Banornas form sedd uppifrån, till affischen, laddrutan och banvalet. Väster -> öster åt höger, norr uppåt, meter.
 * Formen följer med när banan ändras: den räknas ur samma linje som spelet kör på, förenklad på 2,5 m när. Rutorna och spelet hämtas alltid ihop.
 */
import stora from '../../../../data/banor/stora.json'
import type { BanId, P2 } from '../typer'

/** Douglas-Peucker på en öppen följd. */
function rakna(p: readonly P2[], fel: number): P2[] {
  const [ax, az] = p[0], [bx, bz] = p[p.length - 1], ex = bx - ax, ez = bz - az
  let mest = 0, i = 0
  for (let k = 1; k < p.length - 1; k++) {
    const t = Math.max(0, Math.min(1, ((p[k][0] - ax) * ex + (p[k][1] - az) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(p[k][0] - ax - ex * t, p[k][1] - az - ez * t)
    if (d > mest) { mest = d; i = k }
  }
  return mest <= fel ? [p[0], p[p.length - 1]] : [...rakna(p.slice(0, i + 1), fel).slice(0, -1), ...rakna(p.slice(i), fel)]
}
/** En sluten slinga med färre punkter, högst `fel` meter från den verkliga. */
function forenkla(p: readonly P2[], fel: number): P2[] {
  let j = 0
  for (let k = 1; k < p.length; k++) if (Math.hypot(p[k][0] - p[0][0], p[k][1] - p[0][1]) > Math.hypot(p[j][0] - p[0][0], p[j][1] - p[0][1])) j = k
  return [...rakna(p.slice(0, j + 1), fel).slice(0, -1), ...rakna([...p.slice(j), p[0]], fel).slice(0, -1)]
}

export interface Banform {
  vag: string
  /** Mållinjen tvärs över. */
  mal: string
  /** Slingans ytterkanter. */
  x0: number; z0: number; b: number; h: number
}
/** Ur en lista punkter. `mal` = mållinjens halva längd i meter. */
function ur(p: readonly P2[], mal: number): Banform {
  const x = p.map((q) => q[0]), z = p.map((q) => q[1]), x0 = Math.min(...x), z0 = Math.min(...z)
  const [[ax, az], [bx, bz]] = p, l = Math.hypot(bx - ax, bz - az), nx = ((bz - az) / l) * mal, nz = (-(bx - ax) / l) * mal
  return { vag: `M${p.map((q) => q.join(' ')).join('L')}Z`, mal: `M${(ax - nx).toFixed(1)} ${(az - nz).toFixed(1)}L${(ax + nx).toFixed(1)} ${(az + nz).toFixed(1)}`, x0, z0, b: Math.max(...x) - x0, h: Math.max(...z) - z0 }
}

export const BANFORM: Record<BanId, Banform> = {
  // Gatan sedd uppifrån, förenklad ur data/karta.json
  gatan: { vag: 'M-44.5 16.5-46.9-12.2-50.3-64q-.5-7.5 7-8.1L12-76.2q6.5-.5 9.5 2.6t2.4 8.2L-35 35q-7.5 12-8.6.5Z', mal: 'M-52.5 17-37 15.8', x0: -51, z0: -77, b: 75, h: 120 },
  stora: ur(forenkla((stora.linje as [number, number, number][]).map(([x, z]) => [x, z]), 2.5), 14)
}
