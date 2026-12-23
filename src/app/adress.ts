/** Läser och skriver sidans adress: ?lage=jul&vy=entre&kvalitet=hog, ?hus=40 och ?spel=gokart. Går bara #-delen fram (inbäddad sida) duger #jul, #gokart och #nr40, hopsatta med bindestreck. */
import gatukarta from '../../data/gatukarta.json'
import type { Kvalitet, Lage } from '../varld/typer'
import { VYER, type VyId } from './titta/vyer'

export type Kvalitetsval = Kvalitet | 'auto'
const q = new URLSearchParams(location.search)
const ettAv = <T extends string>(namn: string, giltiga: readonly T[], annars: T): T => {
  const v = q.get(namn) as T
  return giltiga.includes(v) ? v : annars
}
const tal = (namn: string) => (q.has(namn) && q.get(namn) !== '' ? Number(q.get(namn)) : null)

const ord = location.hash.slice(1).toLowerCase().split('-'), nr = tal('hus') ?? Number(/^nr(\d+)$/.exec(ord.find((o) => o.startsWith('nr')) ?? '')?.[1] ?? 0)

const lage = ettAv<Lage>('lage', ['dag', 'jul'], ord.includes('jul') ? 'jul' : 'dag')
const vy = ettAv<VyId>('vy', VYER.map((v) => v.id), 'gatan')
export const adress = {
  lage,
  /** Husnumret som kameran står framför. */
  hus: gatukarta.hus.some((h) => h.nr === nr) ? nr : null,
  /** Öppnar gokartspelet när världen är klar. */
  spel: q.get('spel') === 'gokart' || ord.includes('gokart'),
  vy: VYER.find((v) => v.id === vy)!.bara === 'jul' && lage !== 'jul' ? 'gatan' as VyId : vy,
  kvalitet: ettAv<Kvalitetsval>('kvalitet', ['auto', 'lag', 'mellan', 'hog'], 'auto'),
  webgpu: q.has('webgpu'),
  /** För verktyg/foto.mjs. */
  foto: q.has('foto'),
  /** För verktyg/provkor.mjs: lägger världen i window.__varld. */
  prov: q.has('prov'),
  ui: q.get('ui') !== '0',
  kam: q.get('kam'),
  ram66: q.get('ram') === '66',
  bilder: tal('bilder') ?? 3,
  tid: tal('tid'),
  sno: tal('sno'),
  natt: tal('natt')
}

export function skrivAdress(v: { lage: Lage; vy: VyId | null; hus: number | null; kvalitet: Kvalitetsval; spel: boolean }) {
  if (adress.foto) return
  const n = new URLSearchParams(location.search)
  const satt = (namn: string, varde: string | null, standard: string) => (varde === null || varde === standard ? n.delete(namn) : n.set(namn, varde))
  satt('lage', v.lage, 'dag')
  satt('vy', v.vy, 'gatan')
  satt('spel', v.spel ? 'gokart' : null, '')
  satt('hus', v.hus ? String(v.hus) : null, '')
  satt('kvalitet', v.kvalitet, 'auto')
  const s = n.toString()
  try { history.replaceState(null, '', `${location.pathname}${s ? `?${s}` : ''}${location.hash}`) } catch { /* inbäddad sida som inte får ändra adressen */ }
}
