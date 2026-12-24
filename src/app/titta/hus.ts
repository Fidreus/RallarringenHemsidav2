/** Kameraplatserna framför varje hus på gatan, en för breda skärmar och en för höga. Räknade av verktyg/gatukarta.py. */
import { Vector3 } from 'three/webgpu'
import karta from '../../../data/gatukarta.json'
import { hojd } from '../../varld/gata/hojd'

export interface Husvy { fran: Vector3; mot: Vector3; fov: number }

/** Hur stor del av bilden "Hitta ditt hus" täcker från vänster. På små skärmar täcker kartan allt, men där stängs den när man valt. */
function tackt() {
  const k = globalThis.document?.querySelector('.karta'), del = k ? k.clientWidth / k.parentElement!.clientWidth : 0
  return del < 0.9 ? del : 0
}

/** På nyår står hjullastaren framför 64. Då ses huset snett från sidan, så att både huset, Johnny och maskinen kommer med. */
const NYAR: Record<number, Pick<(typeof karta.hus)[number], 'kam' | 'hog'>> = { 64: { kam: { fran: [-37.5, 2.4, -4], mot: [-54.5, 2.4, 6], fov: 42 }, hog: { fran: [-37.5, 2.8, -1], mot: [-54.5, 3.4, 6], fov: 62 } } }

/** Utsnittet framför ett hus, mitt i den del av bilden som syns bredvid kartan. */
export function husvy(nr: number, form: number, nyar = false): Husvy | null {
  const h = (nyar && NYAR[nr]) || karta.hus.find((q) => q.nr === nr)
  if (!h) return null
  const kant = tackt(), fri = form * (1 - kant), hog = fri < 0.85, k = hog ? h.hog : h.kam
  // Utsnitten är räknade för 0,52 och 16:9. En bild däremellan tar först av luften bredvid huset och får sedan bredare vinkel.
  const smal = Math.tan((k.fov * Math.PI) / 360), lod = Math.min(0.72, smal * Math.max(1, (hog ? 0.52 : 1.65) / fri))
  // Perspektivet drar ut det som ligger vid sidan av bildens mitt, så huset vrids mindre ju bredare det är. Då blir luften lika stor på båda sidor
  const vrid = -Math.atan((kant * lod * form) / (1 + ((hog ? 0.5 : 1.35) * smal) ** 2))
  const [x, y, z] = k.fran, [mx, my, mz] = k.mot, c = Math.cos(vrid), s = Math.sin(vrid)
  const tx = x + (mx - x) * c - (mz - z) * s, tz = z + (mx - x) * s + (mz - z) * c
  return { fran: new Vector3(x, hojd(x, z) + y, z), mot: new Vector3(tx, hojd(mx, mz) + my, tz), fov: (Math.atan(lod) * 360) / Math.PI }
}
