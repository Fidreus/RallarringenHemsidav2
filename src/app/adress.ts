/** Läser och skriver sidans adress: ?lage=dag&vy=langs&kvalitet=hog, ?hus=40, ?folj=sigge och ?spel=gokart. Går bara #-delen fram (inbäddad sida) duger #dag, #jul, #gokart, #sigge och #nr40, hopsatta med bindestreck. När besökaren väljer något försvinner #-delen, för då står allt före den. */
import gatukarta from '../../data/gatukarta.json'
import type { Kvalitet, Lage } from '../varld/typer'
import type { Foljbar } from '../varld/liv/typer'
import { hittaVy, VYER, type VyId } from './titta/vyer'

export type Kvalitetsval = Kvalitet | 'auto'
export type FoljId = Foljbar['id']
const FOLJ: FoljId[] = ['sigge', 'vegas', 'katt12', 'nisse', 'tomte', 'skottare', 'lastare', 'v70', 'ladcykel']
/** Hjullastaren var en traktor förut: gamla länkar leder rätt ändå. */
const hittaFolj = (o: string | null) => FOLJ.find((f) => f === (o === 'traktor' ? 'lastare' : o)) ?? null
const q = new URLSearchParams(location.search)
const ettAv = <T extends string>(namn: string, giltiga: readonly T[], annars: T): T => {
  const v = q.get(namn) as T
  return giltiga.includes(v) ? v : annars
}
const tal = (namn: string) => (q.has(namn) && q.get(namn) !== '' ? Number(q.get(namn)) : null)

const hittaHus = (nr: number) => (gatukarta.hus.some((h) => h.nr === nr) ? nr : null)
/** Orden i #-delen. Läses också när någon byter den på en sida som redan är öppen. */
export function lasHash() {
  const ord = location.hash.slice(1).toLowerCase().split('-').filter(Boolean)
  return {
    ord,
    lage: ord.includes('jul') ? 'jul' as const : ord.includes('dag') ? 'dag' as const : null,
    hus: hittaHus(Number(/^nr(\d+)$/.exec(ord.find((o) => o.startsWith('nr')) ?? '')?.[1] ?? 0)),
    spel: ord.includes('gokart'),
    folj: ord.map(hittaFolj).find((f) => f) ?? null
  }
}
const hash = lasHash(), nr = tal('hus')

/** Läget som sidan börjar i: jul från första advent till tjugondag Knut. Räknat i index.html, så att laddningsbilden har rätt färg direkt. */
const sasong: Lage = document.documentElement.dataset.sasong === 'jul' ? 'jul' : 'dag'
const lage = ettAv<Lage>('lage', ['dag', 'jul'], hash.lage ?? sasong)
const vy = ettAv<VyId>('vy', VYER.map((v) => v.id), 'hela')
/** Vyn man möts av. Under julen är det "Livet på gatan", efter en kort titt över hela gatan (livsstart, se styr.ts). */
const standardvy = (l: Lage): VyId => (l === 'jul' && sasong === 'jul' ? 'livet' : 'hela')
export const adress = {
  lage,
  /** Någon har bett om just den årstiden. Då står den kvar i adressen, så att en delad länk visar samma sak också när säsongen byts. */
  lageValt: q.has('lage') || !!hash.lage,
  /** Husnumret som kameran står framför. */
  hus: nr === null ? hash.hus : hittaHus(nr),
  /** Öppnar gokartspelet när världen är klar. */
  spel: q.get('spel') === 'gokart' || hash.spel,
  vy: hittaVy(vy, lage).id,
  /** Någon på gatan som kameran följer (varld/liv). */
  folj: hittaFolj(q.get('folj')) ?? hash.folj,
  /** Ingen har bett om något särskilt, så kameran går över till "Livet på gatan" av sig själv. */
  livsstart: standardvy(lage) === 'livet' && !['vy', 'hus', 'folj', 'spel', 'kam', 'foto'].some((n) => q.has(n)) && !hash.ord.some((o) => !['jul', 'dag'].includes(o)),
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

export function skrivAdress(v: { lage: Lage; vy: VyId | null; hus: number | null; folj: FoljId | null; kvalitet: Kvalitetsval; spel: boolean }) {
  if (adress.foto) return
  const n = new URLSearchParams(location.search)
  const satt = (namn: string, varde: string | null, standard: string) => (varde === null || varde === standard ? n.delete(namn) : n.set(namn, varde))
  satt('lage', v.lage, adress.lageValt ? '' : sasong)
  satt('vy', v.vy, standardvy(v.lage))
  satt('spel', v.spel ? 'gokart' : null, '')
  satt('folj', v.folj, '')
  satt('hus', v.hus ? String(v.hus) : null, '')
  satt('kvalitet', v.kvalitet, 'auto')
  const s = n.toString()
  try { history.replaceState(history.state, '', `${location.pathname}${s ? `?${s}` : ''}`) } catch { /* inbäddad sida som inte får ändra adressen */ }
}
