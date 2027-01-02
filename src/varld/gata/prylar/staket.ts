/** Staket, plank, räcken och spaljéer. Stolparna följer marken, och brädorna mellan dem lutar med den. */
import { hojd, type P2 } from '../data'
import { slump } from '../../slump'
import { add, hex, HOPPA, i, inre, ljushet, type Nat, type Ram, type Snonat, type V3, type Yta } from './form'
import { motGatan, type Staketbit } from './lista'

const FACK: Record<Staketbit['stil'], number> = { plank: 1.8, liggande: 1.75, ranch: 1.95, spjal: 1.72, prydnad: 1.8, racke: 1.5 }

export function staket(s: Staketbit, m: Nat, sno: Snonat, fro: number, fin: boolean) {
  const r = slump(9000 + fro), hel = hex(s.farg), vader = ljushet(hel) < 0.42 && !['#DEDFDB'].includes(s.farg), yta: Yta = { farg: hel, ra: vader ? 0.88 : 0.52, slag: vader ? 2 : 1 }, stolpyta: Yta = s.stolpe ? { farg: hex(s.stolpe), ra: 0.6, slag: 1 } : yta
  const fas = fin ? 0.004 : 0, h = s.hojd, L = s.linje, lagt = s.stil === 'prydnad'
  // Hörn och jämnt fördelade stolpar däremellan
  const P: P2[] = []
  for (let k = 1; k < L.length; k++) { const a = L[k - 1], b = L[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / (s.nr === 5 ? 1.2 : FACK[s.stil]))); for (let q = k > 1 ? 1 : 0; q <= n; q++) P.push([a[0] + ((b[0] - a[0]) * q) / n, a[1] + ((b[1] - a[1]) * q) / n]) }
  const topp = (k: number) => (s.avslut && k === 0 ? h + s.avslut : h)
  const mitt = L[Math.floor(L.length / 2)], gata = motGatan(mitt[0], mitt[1]).n
  const tvar = (k: number): V3 => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [-z / l, 0, x / l] }
  // Framsidan är den som vetter mot gatan, samma sida längs hela linjen
  const t0 = tvar(Math.floor(P.length / 2)), sida = t0[0] * gata[0] + t0[2] * gata[1] >= 0 ? 1 : -1
  const stolpe = (k: number, b: number, hog: number, bak: number, y: Yta, tak = true) => {
    const q = tvar(k), Z: V3 = [q[0] * sida, 0, q[2] * sida], g = hojd(...P[k]), ra: Ram = { o: [P[k][0], g, P[k][1]], X: [Z[2], 0, -Z[0]], Y: [0, 1, 0], Z }
    m.mark = g; m.ton = r()
    m.lada(ra, 0, hog / 2 - 0.1, -bak, b, hog + 0.2, b, y, fin || b > 0.08 ? 0.006 : 0, HOPPA.ner)
    if (tak) sno.mossa(ra, 0, hog, -bak, b + 0.01, b + 0.01, b * 0.62, 8)
    return ra
  }
  /** Ramen för facket mellan stolpe k och k + 1: X längs marken, Y rakt upp, Z åt gatan. */
  const fack = (k: number): { f: Ram; l: number } => {
    const a: V3 = [P[k][0], hojd(...P[k]), P[k][1]], b: V3 = [P[k + 1][0], hojd(...P[k + 1]), P[k + 1][1]], X = add(b, a, -1), l = Math.hypot(...X), e = [X[0] / l, X[1] / l, X[2] / l] as V3, w = Math.hypot(e[0], e[2]) || 1, Z: V3 = [-e[2] / w, 0, e[0] / w]
    // Räknat från den ände som ger framsidan åt gatan
    return sida > 0 ? { f: { o: a, X: e, Y: [0, 1, 0], Z }, l } : { f: { o: b, X: [-e[0], -e[1], -e[2]], Y: [0, 1, 0], Z: [-Z[0], 0, -Z[2]] }, l }
  }
  const regel = (f: Ram, l: number, y: number, hh: number, d: number, z: number, y2: Yta = yta, extra = 0) => { m.ton = r(); m.lada(f, l / 2, y, z, l + extra, hh, d, y2, fas) }
  const kapa = (f: Ram, l: number, y: number, z: number, b: number, tjock: number) => { const n = Math.max(2, Math.round(l / (fin ? 0.4 : 0.9))); sno.strang(Array.from({ length: n + 1 }, (_, k) => i(f, (l * k) / n, y, z)), b, () => tjock * (0.75 + 0.5 * r())) }

  /** Ett helt fack som en enda skiva, där brädorna ritas i skuggningen. För kvaliteten lag. */
  const panel = (f: Ram, l: number, y0: number, y1: number, d: number) => {
    const n = Math.max(1, Math.round(l / (vader ? 0.148 : 0.128))), fram = m.uv.n
    m.ton = r()
    m.lada(f, l / 2, (y0 + y1) / 2, 0, l, y1 - y0, d, { ...yta, slag: vader ? 11 : 10 }, 0, HOPPA.ner)
    // uv: brädor i sidled, meter i höjdled
    for (let q = fram, k = m.p.n - ((m.uv.n - fram) / 2) * 3; q < m.uv.n; q += 2, k += 3) { const a = m.p.a, x = ((a[k] - f.o[0]) * f.X[0] + (a[k + 2] - f.o[2]) * f.X[2]) / (f.X[0] ** 2 + f.X[2] ** 2); m.uv.a[q] = (x / l) * n; m.uv.a[q + 1] = a[k + 1] + m.ton * 13 }
  }

  for (let k = 0; k < P.length - 1; k++) {
    const { f, l } = fack(k), g = (f.o[1] + i(f, l, 0, 0)[1]) / 2, avsl = s.avslut && k === 0
    m.mark = g
    if (s.stil === 'plank') {
      const vit = !vader && h <= 1.25, H = h - (vit ? 0.028 : 0)
      for (const y of h > 1.3 ? [0.28, h * 0.55, h - 0.24] : [0.24, h - 0.2]) regel(f, l, y, 0.07, 0.045, -0.034)
      if (vader && h > 1.3) {
        // Lockpanel: breda brädor underst och smalare lockbrädor över skarvarna, ojämnt kapade
        const n = Math.max(1, Math.round(l / 0.165)), b = l / n
        // Springorna i det undre lagret syns bara bakifrån
        if (!fin) { panel(f, l, 0.05, h, 0.03); kapa(f, l, h, 0.008, 0.05, 0.035); continue }
        for (let q = 0; q < n; q++) { m.ton = r(); m.lada(f, (q + 0.5) * b, (0.05 + h + (r() - 0.5) * 0.02) / 2, 0, b - 0.022, h - 0.05, 0.022, yta, fas); m.ton = r(); m.lada(f, q * b, (0.045 + h + (r() - 0.5) * 0.024) / 2, 0.021, 0.085, h - 0.045, 0.02, yta, fas) }
        kapa(f, l, h, 0.008, 0.07, 0.035)
      } else {
        const n = Math.max(1, Math.round(l / 0.128)), b = l / n
        if (!fin && !avsl) panel(f, l, 0.06, H, 0.022); else
        for (let q = 0; q < n; q++) { const hh = H + (avsl ? s.avslut! * (sida > 0 ? 1 - q / (n - 1) : q / (n - 1)) ** 0.8 * +(l > 0) : 0); m.ton = r(); m.lada(f, (q + 0.5) * b, (0.06 + hh) / 2, 0, b - 0.007, hh - 0.06, 0.022, yta, fas, (vit && !avsl ? HOPPA.upp : 0) + (fin ? 0 : HOPPA.ner)) }
        if (vit && !avsl) { regel(f, l, h - 0.014, 0.028, 0.115, -0.018, yta, 0.01); kapa(f, l, h, -0.018, 0.118, 0.075) } else if (!avsl) kapa(f, l, h, 0, 0.05, 0.03)
      }
    } else if (s.stil === 'liggande') {
      if (s.nr === 5) { // åtta smala brädor med springor och ingen överliggare, upptill fem centimeter under stolparna
        for (let q = 0; q < 8; q++) regel(f, l, 0.13 + q * ((h - 0.05 - 0.16) / 7), 0.06, 0.022, 0.061)
        kapa(f, l, h - 0.05, 0.061, 0.03, 0.03)
        continue
      }
      const luft = s.nr === 30 ? 0.12 : 0.02, glest = s.nr === 10 ? 0.045 : 0.02, n = Math.max(2, Math.round((h - 0.1) / (s.nr === 10 ? 0.12 : 0.14))), b = (h - 0.08 - (s.nr === 30 ? luft : 0)) / n
      for (let q = 0; q < n; q++) regel(f, l, 0.08 + (q + 0.5) * b, b - glest, 0.022, 0)
      regel(f, l, h - 0.014, 0.03, 0.1, -0.02, yta, 0.01); kapa(f, l, h, -0.02, 0.1, 0.07)
    } else if (s.stil === 'ranch') {
      const n = s.slanor ?? 2, tunt = s.nr === 26, b = tunt ? 0.05 : 0.118
      for (let q = 0; q < n; q++) { const y = h - 0.08 - b / 2 - (q * (h - 0.3)) / n; regel(f, l, y + (r() - 0.5) * 0.012, b, 0.03, 0, yta, 0.05); if (!tunt || !q) kapa(f, l, y + b / 2, 0, 0.036, 0.028) }
    } else if (s.stil === 'spjal' || s.stil === 'prydnad') {
      const bred = s.nr === 68 ? 0.068 : lagt ? 0.045 : 0.058, n = Math.max(3, Math.round(l / (bred * 1.85)))
      for (const y of [lagt ? 0.13 : 0.2, h - (lagt ? 0.2 : 0.17)]) regel(f, l, y, 0.055, 0.032, -0.027)
      for (let q = 0; q < n; q++) {
        const u = (q + 0.5) / n, hh = h + (lagt ? 0.03 - 0.11 * Math.sin(u * Math.PI) : (r() - 0.5) * 0.008)
        m.ton = r(); m.lada(f, u * l, (0.055 + hh) / 2 - 0.012, 0, bred, hh - 0.08, 0.021, yta, fas, fin ? 0 : HOPPA.ner + HOPPA.upp)
        // Spetsad topp
        m.lada(f, u * l, hh - 0.0175, 0, bred * 0.72, 0.036, 0.02, yta, 0, HOPPA.ner, 0.35)
        if (fin) sno.mossa(f, u * l, hh, 0, bred * 0.62, 0.03, 0.024, 6)
      }
      kapa(f, l, lagt ? 0.157 : 0.227, -0.027, 0.034, 0.02)
    } else {
      const n = Math.max(3, Math.round(l / 0.115)), b = l / n
      regel(f, l, h - 0.018, 0.036, 0.115, 0, yta, 0.02); regel(f, l, h - 0.085, 0.07, 0.034, 0); regel(f, l, 0.13, 0.07, 0.034, 0)
      for (let q = 0; q < n; q++) { m.ton = r(); m.lada(f, (q + 0.5) * b, (0.16 + h - 0.12) / 2, 0, 0.034, h - 0.27, 0.034, yta, 0, HOPPA.upp + HOPPA.ner) }
      kapa(f, l, h, 0, 0.115, 0.07)
    }
  }
  P.forEach((_, k) => {
    const H = topp(k), slut = k === 0 || k === P.length - 1
    if (s.plint) {
      const ra = stolpe(k, 0.09, H + 0.2, 0, stolpyta)
      m.lada(ra, 0, 0.02, 0, 0.24, 0.2, 0.24, { farg: [0.42, 0.41, 0.38], ra: 0.9, slag: 5 }, 0.015, HOPPA.ner)
      m.lada(ra, 0, H + 0.212, 0, 0.125, 0.024, 0.125, stolpyta, 0.008)
      return
    }
    if (lagt) {
      const ra = stolpe(k, 0.075, H + 0.04, 0, yta, false)
      m.svarv(inre(ra, 0, H + 0.03, 0), [[0.028, 0], [0.02, 0.02], [0.034, 0.035], [0.046, 0.062], [0.043, 0.09], [0.026, 0.112], [0, 0.119]], yta, fin ? 12 : 8)
      sno.mossa(ra, 0, H + 0.135, 0, 0.075, 0.075, 0.045, 8)
      return
    }
    if (s.stil === 'ranch') { stolpe(k, s.nr === 26 ? 0.07 : 0.095, H + 0.02, s.nr === 26 ? 0.045 : 0.063, stolpyta); return }
    if (s.stil === 'racke') { stolpe(k, 0.09, H + (slut ? 0.05 : -0.036), 0, stolpyta, slut); return }
    if (s.stil === 'spjal') { stolpe(k, 0.07, H + 0.02, 0.075, stolpyta); return }
    // Planken: stolparna står på insidan. De låga vita har synliga stolpar med lock där linjen slutar
    if (s.nr === 5) { stolpe(k, 0.1, H, 0, stolpyta); return }
    const synlig = slut && !vader && h <= 1.25, ra = stolpe(k, 0.095, synlig ? H + 0.05 : H - 0.03, synlig ? 0 : 0.105, stolpyta, synlig)
    if (synlig) m.lada(ra, 0, H + 0.062, 0, 0.13, 0.024, 0.13, stolpyta, 0.006)
  })
}
