/**
 * Nattloppets ljus längs vägen: var allt står. Ren räkning, så att det går att prova i Node. bild/natt.ts ritar det.
 *   kappar       snökäppar med reflex vid asfaltens kant. De böjer sig undan när man kör på dem, så de är inte med i reglerna
 *   marschaller  bakom snitselbandet, där ingen kan köra, och aldrig nära halm, häck eller staket
 *   slingor      halmbalarnas sida mot vägen. Där hänger en ljusslinga i stället för eld
 */
import { HUSA, iVarlden } from '../../varld/gata/data'
import { former, tillVarlden } from '../../varld/gata/husB/form'
import { paRemsan } from '../../varld/gatukant'
import { AVFYRNING, FEST } from '../../varld/nyar/platser'
import { korsar } from './fysik'
import type { Bana, P2 } from './typer'
import { bit, langs } from './vaning'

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

/** Under tak men utan vägg mot vägen: carportar, altaner och öppna entréer. */
const TAK = (): P2[][] => [
  ...HUSA.flatMap(({ garage: g, plats }) => (g?.slag === 'carport' ? [([[g.X0 ?? -3.82, g.Z0 ?? -10.39], [0, g.Z0 ?? -10.39], [0, g.Z1 ?? 0], [g.X0 ?? -3.82, g.Z1 ?? 0]] as P2[]).map(([X, Z]): P2 => iVarlden(plats, X, Z))] : [])),
  ...former().flatMap((f) => f.fack.map(({ r }) => ([[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]] as P2[]).map(([X, Z]): P2 => tillVarlden(f.ram, [X, Z]))))
]
/** Under något av taken, eller mindre än r meter utanför det. */
export const underTak = (x: number, z: number, r: number, tak = TAK()) => tak.some((p) => {
  let inne = false, nara = 9
  p.forEach((q, i) => { const o = p[(i + 3) % 4]; if (q[1] > z !== o[1] > z && x < ((o[0] - q[0]) * (z - q[1])) / (o[1] - q[1]) + q[0]) inne = !inne; nara = Math.min(nara, tillStracka(x, z, o, q)) })
  return inne || nara < r
})

export function vagljus(b: Bana): Vagljus {
  // Där banan går över, under eller förbi sig själv räknas platsen från sin egen sträcka, och inget ställs på en annan bits väg, under tak eller i ett hopp
  const vid = (x: number, z: number, s: number) => (b.korsar ? b.narmast(x, z, bit(b, s)) : b.narmast(x, z))
  const pagatan = (x: number, z: number, s: number, m: number) => {
    if (!b.korsar) return true
    if (b.tak(x, z, b.profil(s)) < Infinity || b.hopp.some((h) => langs(b, h.fot - 3, s) > 0 && langs(b, s, h.landning) > 0)) return false
    const q = b.narmast(x, z), p = b.punkter[q.i]
    return Math.abs(langs(b, q.s, s)) < 25 || Math.abs(q.sida) > (q.sida < 0 ? p.vanster : p.hoger) + m
  }
  const { langd: L } = b, hart = (x: number, z: number) => { const u = b.underlag(x, z); return u === 'asfalt' || u === 'sten' }
  const kappar: Vagljus['kappar'] = [], marschaller: Vagljus['marschaller'] = [], slingor: Vagljus['slingor'] = []
  const fri = (x: number, z: number, r: number) => { const q = b.nara(x, z, r + 1); return q.vaggar.every((v) => tillStracka(x, z, v.a, v.b) > r + (v.tjock ?? 0.1)) && q.stolpar.every((s) => Math.hypot(s.x - x, s.z - z) > r + s.r) }

  // Käpparna står tätare i kurvorna, där man behöver se dem mest
  for (const sida of [-1, 1] as const) {
    for (let s = sida < 0 ? 5 : 5 + KAPPSTEG / 2; s < L - 3;) {
      const s0 = s, p = b.punkter[Math.floor((s / L) * b.punkter.length) % b.punkter.length], kant = sida < 0 ? p.vanster : p.hoger, q = b.punkt(s, sida * (kant + 0.3)), intill = b.punkt(s, sida * (kant + 1.5)), langre = paRemsan(intill.x, intill.z) ? b.punkt(s, sida * (kant + 2.8)) : intill, forra = kappar[kappar.length - 1]
      s += Math.abs(p.krok) > 0.03 ? KAPPSTEG * 0.62 : KAPPSTEG
      // Inte där en uppfart eller en sidogata börjar (vid ön ligger den armerade remsan emellan), inte i balarna, och inte framför paket, plattor och ramper
      if (kant < 0.8 || hart(langre.x, langre.z) || !fri(q.x, q.z, 0.35)) continue
      if (b.ramper.some((r) => Math.hypot(r.x - q.x, r.z - q.z) < 5) || b.losa.some((l) => Math.hypot(l.x - q.x, l.z - q.z) < 0.7)) continue
      const n = vid(q.x, q.z, s0)
      if (!pagatan(q.x, q.z, s0, 0.3)) continue
      if (Math.abs(n.sida) < kant - 0.4 || (forra && forra.sida === sida && Math.hypot(forra.x - q.x, forra.z - q.z) < 2.5)) continue
      kappar.push({ x: q.x, z: q.z, s: n.s, sida })
    }
  }

  const brinner = b.vaggar.filter((v) => v.slag === 'halm' || v.slag === 'staket' || v.slag === 'hack'), hus = b.vaggar.filter((v) => v.slag === 'hus'), tak = TAK(), ELD = { x: 0, z: 0, rikt: 0 }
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
      const x0 = v.a[0] + (dx / l) * kvar, z0 = v.a[1] + (dz / l) * kvar, n = b.narmast(x0, z0), p = b.punkt(n.s, n.sida + Math.sign(n.sida) * 0.55, ELD), { x, z } = p, m = b.punkt(n.s, 0)
      // Inte heller inne i ett hus: då går det en husvägg mellan den och vägen
      if (Math.abs(n.sida) > 13 || !pagatan(x, z, n.s, 1) || !fri(x, z, 0.3) || hus.some((h) => korsar(m.x, m.z, x, z, h)) || underTak(x, z, 0.5, tak) || brinner.some((h) => tillStracka(x, z, h.a, h.b) < 1.3)) continue
      if (Math.hypot(x - FEST.x, z - FEST.z) < FEST.r + 1 || Math.hypot(x - AVFYRNING.x, z - AVFYRNING.z) < AVFYRNING.r + 1 || marschaller.some((m) => Math.hypot(m.x - x, m.z - z) < ELDSTEG * 0.7)) continue
      marschaller.push({ x, z })
    }
    kvar -= l
  }
  return { kappar, marschaller, slingor }
}
