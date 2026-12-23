/**
 * Där gokartspelet kör får snön inte ligga i vallar: karten och halmbalarna skulle försvinna i dem. Husramen för nr 66, meter.
 * Linjerna är avlästa ur spel/gokart/bana.ts (mittlinjen, och raderna med slaget 'halm'), som är för tung att räkna fram bara för snöns skull. verktyg/spelprov.mjs jämför dem med banan.
 */
import { klamp, mjuk, type Pt } from './former'

export const KORLINJE: Pt[] = [[16.5, 10.2], [92.4, 10.1], [96.4, 10.5], [98.2, 11.4], [99.5, 12.9], [100.3, 14.7], [101, 18.6], [101.1, 22.6], [100.6, 74.6], [100, 78.5], [98, 82], [95, 84.5], [91.1, 85], [87.6, 83.2], [15.6, 32.6], [-3.3, 21.4], [-5.9, 18.5], [-6.7, 14.6], [-6.1, 12.7], [-3.3, 10], [2.6, 9.1], [16.5, 10.2]]
export const BALAR: Pt[][] = [
  [[81, 3.1], [84.5, 6.5], [95, 6.1], [97.8, 6.7], [100.7, 8.3], [102.9, 10.8], [104.1, 13.5], [105, 28.9]],
  [[107.7, 71.3], [104.2, 74.9], [102.9, 82.3], [99.6, 86.6], [94.3, 89.4], [90.8, 89.4], [87.9, 88.4], [79.6, 82]],
  [[-9.7, 23.6], [-11.9, 20.3], [-12.9, 16.5], [-12.6, 12.5], [-11, 8.8], [-8.4, 7.3], [-5, 6.5], [0.3, 6.7]], [[4.4, 6.7], [5.7, 6.6]],
  [[90, 15.1], [91.4, 13.7], [94.9, 13], [96.6, 14.3], [95.6, 16.4]], [[94.6, 78.1], [95.2, 79.7], [92.9, 82.2], [90.1, 80.5], [90.2, 78.9]],
  [[22.5, 14.2], [2.8, 14.9], [1.6, 16.2], [2.6, 18]], [[76.7, 71.2], [73.8, 72.9]], [[60.7, 68.7], [61.5, 65.2]], [[53, 54.5], [50.1, 56.1]], [[101, 41.7], [100.9, 47.7]]
]
const KANT = 3.75 // så långt från mittlinjen kör man, med lite marginal för att linjen är förenklad

const RUTA = 8, rutor = new Map<number, [kor: Pt[], halm: Pt[]]>(), nyckel = (i: number, j: number) => (i + 500) * 1000 + j + 500
{
  const lagg = (l: Pt[], slag: 0 | 1, m: number) => l.slice(1).forEach((b, i) => {
    const a = l[i], lo = (q: 0 | 1) => Math.floor((Math.min(a[q], b[q]) - m) / RUTA), hi = (q: 0 | 1) => Math.floor((Math.max(a[q], b[q]) + m) / RUTA)
    for (let x = lo(0); x <= hi(0); x++) for (let z = lo(1); z <= hi(1); z++) { const k = nyckel(x, z); (rutor.get(k) ?? rutor.set(k, [[], []]).get(k)!)[slag].push(a, b) }
  })
  lagg(KORLINJE, 0, KANT + 1.2)
  for (const l of BALAR) lagg(l, 1, 1.6)
}
/** Avstånd till närmaste linje av slaget: punkterna ligger två och två. */
const till = (l: Pt[], x: number, z: number) => {
  let d = 99
  for (let i = 0; i < l.length; i += 2) { const [a, b] = [l[i], l[i + 1]], ex = b[0] - a[0], ez = b[1] - a[1], wx = x - a[0], wz = z - a[1], t = klamp((wx * ex + wz * ez) / (ex * ex + ez * ez)); d = Math.min(d, Math.hypot(wx - ex * t, wz - ez * t)) }
  return d
}
/** Snöns tjocklek på punkten, där `t` är täcket utan vall och `vall` det som plogats och skottats upp. */
export function plogfri(x: number, z: number, t: number, vall: number) {
  const r = rutor.get(nyckel(Math.floor(x / RUTA), Math.floor(z / RUTA)))
  if (!r) return t + vall
  const dk = till(r[0], x, z), h = t + vall * mjuk(KANT, KANT + 1.1, dk) * mjuk(0.6, 1.5, till(r[1], x, z))
  return dk < KANT + 0.7 ? Math.min(h, 0.045 + 0.3 * mjuk(KANT, KANT + 0.7, dk)) : h
}
