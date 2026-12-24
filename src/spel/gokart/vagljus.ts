/**
 * Nattloppets ljus längs vägen: var allt står. Ren räkning, så att det går att prova i Node. bild/natt.ts ritar det.
 *   kappar       snökäppar med reflex vid asfaltens kant. De böjer sig undan när man kör på dem, så de är inte med i reglerna
 *   marschaller  bakom snitselbandet, där ingen kan köra, och aldrig nära halm, häck eller staket
 *   slingor      halmbalarnas sida mot vägen. Där hänger en ljusslinga i stället för eld
 */
import { AVFYRNING, FEST } from '../../varld/nyar/platser'
import type { Bana, P2 } from './typer'

export interface Vagljus {
  kappar: { x: number; z: number; s: number; sida: -1 | 1 }[]
  marschaller: { x: number; z: number }[]
  /** Från a till b längs balarna, `ut` pekar mot vägen. */
  slingor: { a: P2; b: P2; ut: P2 }[]
}

const KAPPSTEG = 7, ELDSTEG = 7.5
/** Avstånd från en punkt till sträckan a-b. */
export const tillStracka = (x: number, z: number, a: P2, b: P2) => {
  const ex = b[0] - a[0], ez = b[1] - a[1], u = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)))
  return Math.hypot(x - a[0] - ex * u, z - a[1] - ez * u)
}

export function vagljus(b: Bana): Vagljus {
  const { langd: L } = b, hart = (x: number, z: number) => { const u = b.underlag(x, z); return u === 'asfalt' || u === 'sten' }
  const kappar: Vagljus['kappar'] = [], marschaller: Vagljus['marschaller'] = [], slingor: Vagljus['slingor'] = []
  const fri = (x: number, z: number, r: number) => { const q = b.nara(x, z, r + 1); return q.vaggar.every((v) => tillStracka(x, z, v.a, v.b) > r + (v.tjock ?? 0.1)) && q.stolpar.every((s) => Math.hypot(s.x - x, s.z - z) > r + s.r) }

  // Käpparna står tätare i kurvorna, där man behöver se dem mest
  for (const sida of [-1, 1] as const) {
    for (let s = sida < 0 ? 5 : 5 + KAPPSTEG / 2; s < L - 3;) {
      const p = b.punkter[Math.floor((s / L) * b.punkter.length) % b.punkter.length], kant = sida < 0 ? p.vanster : p.hoger, q = b.punkt(s, sida * (kant + 0.3)), langre = b.punkt(s, sida * (kant + 1.5)), forra = kappar[kappar.length - 1]
      s += Math.abs(p.krok) > 0.03 ? KAPPSTEG * 0.62 : KAPPSTEG
      // Inte där en uppfart eller en sidogata börjar, inte i balarna, och inte framför paket, plattor och ramper
      if (kant < 0.8 || hart(langre.x, langre.z) || !fri(q.x, q.z, 0.35)) continue
      if (b.ramper.some((r) => Math.hypot(r.x - q.x, r.z - q.z) < 5) || b.losa.some((l) => Math.hypot(l.x - q.x, l.z - q.z) < 0.7)) continue
      if (Math.abs(b.narmast(q.x, q.z).sida) < kant - 0.4 || (forra && forra.sida === sida && Math.hypot(forra.x - q.x, forra.z - q.z) < 2.5)) continue
      kappar.push({ x: q.x, z: q.z, s: b.narmast(q.x, q.z).s, sida })
    }
  }

  const brinner = b.vaggar.filter((v) => v.slag === 'halm' || v.slag === 'staket' || v.slag === 'hack'), ELD = { x: 0, z: 0, rikt: 0 }
  let kvar = ELDSTEG / 2
  for (const v of b.vaggar) {
    const dx = v.b[0] - v.a[0], dz = v.b[1] - v.a[1], l = Math.hypot(dx, dz)
    if (l < 0.3) continue
    if (v.slag === 'halm') {
      const mx = (v.a[0] + v.b[0]) / 2, mz = (v.a[1] + v.b[1]) / 2, n = b.narmast(mx, mz), p = b.punkt(n.s, 0, ELD), t = Math.sign((p.x - mx) * -dz + (p.z - mz) * dx) || 1
      if (Math.abs(n.sida) < 7) slingor.push({ a: v.a, b: v.b, ut: [(-dz / l) * t, (dx / l) * t] })
    }
    if (v.slag !== 'grans') continue
    for (; kvar < l; kvar += ELDSTEG) {
      const x0 = v.a[0] + (dx / l) * kvar, z0 = v.a[1] + (dz / l) * kvar, n = b.narmast(x0, z0), p = b.punkt(n.s, n.sida + Math.sign(n.sida) * 0.55, ELD), { x, z } = p
      if (Math.abs(n.sida) > 13 || !fri(x, z, 0.3) || brinner.some((h) => tillStracka(x, z, h.a, h.b) < 1.3)) continue
      if (Math.hypot(x - FEST.x, z - FEST.z) < FEST.r + 1 || Math.hypot(x - AVFYRNING.x, z - AVFYRNING.z) < AVFYRNING.r + 1 || marschaller.some((m) => Math.hypot(m.x - x, m.z - z) < ELDSTEG * 0.7)) continue
      marschaller.push({ x, z })
    }
    kvar -= l
  }
  return { kappar, marschaller, slingor }
}
