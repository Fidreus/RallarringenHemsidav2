/**
 * Där gokartspelet kör får snön inte ligga i vallar: karten och halmbalarna skulle försvinna i dem. Husramen för nr 66, meter.
 * Snön är inbakad i marknäten, så det gäller alla banor på en gång. De längre banornas linjer står i ../banlinjer.ts. Den korta runt Rallarringen har en egen här:
 * Linjerna är avlästa ur spel/gokart/banor/gatan.ts (mittlinjen, och raderna med slaget 'halm'), som är för tung att räkna fram bara för snöns skull. verktyg/spelprov.mjs jämför dem med banan.
 */
import { tillBanlinje } from '../banlinjer'
import { urRam } from '../gata/mark/former'
import { klamp, mjuk, type Pt } from './former'

export const KORLINJE: Pt[] = [[16.5, 9.7], [92.7, 9.5], [96.7, 9.9], [98.5, 10.8], [99.8, 12.3], [101.3, 16], [101.8, 24], [101.8, 76.2], [101, 80.1], [100.1, 81.9], [98.8, 83.4], [97.2, 84.7], [95.4, 85.5], [93.5, 85.8], [91.5, 85.5], [89.7, 84.7], [15.3, 33.5], [-3.3, 21.6], [-5.9, 18.6], [-6.6, 16.7], [-6.7, 14.7], [-6.2, 12.8], [-5, 11.2], [-3.4, 10], [-1.5, 9.3], [2.5, 9], [16.5, 9.7]]
export const BALAR: Pt[][] = [
  [[81, 2.5], [84.5, 5.9], [92.3, 5.5], [97, 5.9], [99.8, 6.9], [102.2, 8.9], [103.9, 11.4], [104.8, 13.8], [105.2, 16.2], [105.8, 28.9]],
  [[108.9, 71.2], [105.4, 74.9], [105.3, 79.5], [104.6, 82.1], [103.4, 84.6], [101.6, 86.8], [99.3, 88.6], [96.5, 89.8], [93.3, 90.3], [90.1, 89.7], [85.7, 87.3], [79.6, 82.2]],
  [[-9.7, 23.6], [-11.9, 20.3], [-12.9, 16.5], [-12.6, 12.5], [-11, 8.8], [-8.4, 7.3], [-5, 6.5], [0.3, 6.7]],
  [[4.4, 6.7], [5.7, 6.6]],
  [[90, 14.5], [91.4, 13.1], [94.7, 12.5], [96, 12.6], [96.8, 13.1], [97.3, 15.3], [96.2, 16.4]],
  [[95.9, 79], [96.5, 80.6], [95.9, 81.5], [94.2, 82.8], [93.2, 82.9], [92.2, 82.6], [90.1, 80.7], [90.1, 79]],
  [[22.5, 14.2], [6, 14.5], [2.8, 14.9], [1.6, 16.2], [2.6, 18]],
  [[76.6, 71.4], [73.7, 73.1]],
  [[60.6, 69.1], [61.2, 65.7]],
  [[52.7, 54.9], [49.9, 56.6]],
  [[101.8, 41.7], [101.9, 47.7]]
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
  const r = rutor.get(nyckel(Math.floor(x / RUTA), Math.floor(z / RUTA))), { d, halv } = tillBanlinje(...urRam(x, z)), kant = halv + 0.8
  let v = vall, hogst = 9
  if (r) {
    const dk = till(r[0], x, z)
    v *= mjuk(KANT, KANT + 1.1, dk) * mjuk(0.6, 1.5, till(r[1], x, z))
    if (dk < KANT + 0.7) hogst = 0.045 + 0.3 * mjuk(KANT, KANT + 0.7, dk)
  }
  if (d < kant + 1.1) v *= mjuk(kant, kant + 1.1, d)
  if (d < kant + 0.7) hogst = Math.min(hogst, 0.045 + 0.3 * mjuk(kant, kant + 0.7, d))
  return Math.min(t + v, hogst)
}
