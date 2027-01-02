/** Läser och skriver sidans adress: /40 (rallarringen.se/40, för alla hus på gatan), ?lage=sommar&vy=langs&kvalitet=hog, ?hus=40, ?folj=sigge och ?spel=gokart (med &bana=stora för en viss bana) eller ?spel=snokrig. Går bara #-delen fram (inbäddad sida) duger #sommar, #vinter, #jul, #gokart, #snokrig, #sigge och #nr40, hopsatta med bindestreck. När besökaren väljer något försvinner #-delen, för då står allt före den. */
import gatukarta from '../../data/gatukarta.json'
import { BANID } from '../spel/gokart/banor/lista'
import type { Kvalitet, Lage } from '../varld/typer'
import type { Foljbar } from '../varld/liv/typer'
import { klocka } from '../varld/nyar/klocka'
import { hittaVy, VYER, type VyId } from './titta/vyer'

export type Kvalitetsval = Kvalitet | 'auto'
export type FoljId = Foljbar['id']
/** Sidans spel (app/spelen.ts), i den ordning de står. */
export const SPELIDN = ['gokart', 'snokrig'] as const
export type SpelId = (typeof SPELIDN)[number]
/** Det besökaren väljer mellan. Sommar heter 'dag' i koden. Nyår är julläget med djupare natt och fyrverkerier (varld/nyar), och vinter är julläget utan tomten och hans nissar. */
export type Visning = Lage | 'nyar' | 'vinter'
export interface Arstid { lage: Lage; nyar: boolean; vinter: boolean }
export const visningen = (v: Arstid): Visning => (v.nyar ? 'nyar' : v.vinter ? 'vinter' : v.lage)
export const urVisning = (v: Visning): Arstid => ({ lage: v === 'dag' ? 'dag' : 'jul', nyar: v === 'nyar', vinter: v === 'vinter' })
export interface Val { id: Visning; namn: string }
export const ARSTIDER: readonly Val[] = [{ id: 'dag', namn: 'Sommar' }, { id: 'vinter', namn: 'Vinter' }]
/** Högtiderna i menyn, i den ordning de står där. En ny blir en rad till här (och ett ord till i Visning). */
export const HOGTIDER: readonly Val[] = [{ id: 'jul', namn: 'Jul' }, { id: 'nyar', namn: 'Nyår' }]
const VISNINGAR = [...HOGTIDER, ...ARSTIDER].map((v) => v.id)
/** Så står den i adressen. Gamla länkar med dag leder rätt ändå. */
const iAdressen = (v: Visning) => (v === 'dag' ? 'sommar' : v)
const hittaVisning = (o: string | null) => VISNINGAR.find((v) => o === v || o === iAdressen(v)) ?? null
const FOLJ: FoljId[] = ['sigge', 'vegas', 'katt12', 'nisse', 'tomte', 'skottare', 'klippare', 'lastare', 'v70', 'ladcykel', 'hare', 'radjur', 'firare', 'himlen']
/** Hjullastaren var en traktor förut: gamla länkar leder rätt ändå. */
const hittaFolj = (o: string | null) => FOLJ.find((f) => f === (o === 'traktor' ? 'lastare' : o)) ?? null
const q = new URLSearchParams(location.search)
const ettAv = <T extends string>(namn: string, giltiga: readonly T[], annars: T): T => {
  const v = q.get(namn) as T
  return giltiga.includes(v) ? v : annars
}
const tal = (namn: string) => (q.has(namn) && q.get(namn) !== '' ? Number(q.get(namn)) : null)

const hittaHus = (nr: number) => (gatukarta.hus.some((h) => h.nr === nr) ? nr : null)
/** Husnumret i rallarringen.se/40. Servern visar sidan på alla sådana adresser (server/filer.mjs), och ett nummer som inte finns på gatan betyder ingenting. */
const VAG = /^\/(\d{1,3})$/, husIVagen = () => hittaHus(Number(VAG.exec(location.pathname)?.[1] ?? 0))
/** Orden i #-delen. Läses också när någon byter den på en sida som redan är öppen. */
export function lasHash() {
  const ord = location.hash.slice(1).toLowerCase().split('-').filter(Boolean)
  return {
    ord,
    visning: VISNINGAR.find((v) => ord.includes(v) || ord.includes(iAdressen(v))) ?? null,
    hus: hittaHus(Number(/^nr(\d+)$/.exec(ord.find((o) => o.startsWith('nr')) ?? '')?.[1] ?? 0)),
    spel: SPELIDN.find((s) => ord.includes(s)) ?? null,
    folj: ord.map(hittaFolj).find((f) => f) ?? null
  }
}
const hash = lasHash(), nr = tal('hus')

/** Läget som sidan börjar i: jul från första advent till tjugondag Knut, nyår från 29 december till och med 1 januari, och vinter från 14 januari till sista februari. Räknas i index.html, så att laddningsbilden har rätt färg direkt. */
let sasong: Visning = VISNINGAR.find((v) => v === document.documentElement.dataset.sasong) ?? 'dag'
const { lage, nyar, vinter } = urVisning(hittaVisning(q.get('lage')) ?? hash.visning ?? sasong)
const vy = ettAv<VyId>('vy', VYER.map((v) => v.id), 'hela')
/** Vyn man möts av. Under julen och vintern är det "Livet på gatan", efter en kort titt över hela gatan (livsstart, se styr.ts). */
const standardvy = (l: Lage): VyId => (l === 'jul' && sasong !== 'dag' ? 'livet' : 'hela')
/** Ingen har bett om något mer än en årstid och kanske ett husnummer. Då börjar sidan med en titt över hela gatan. */
const barasidan = !['vy', 'hus', 'folj', 'spel', 'kam', 'foto'].some((n) => q.has(n)) && !hash.ord.some((o) => !hittaVisning(o))
/** Den som vill ha det lugnt på skärmen slipper åkturen och börjar framför huset. */
const husnr = barasidan ? husIVagen() : null, husstart = matchMedia('(prefers-reduced-motion: reduce)').matches ? null : husnr
/** Växeln i raden: årstiderna och den högtid som visas eller pågår enligt datumet. Aldrig fler än två högtider, hur många vi än gör: resten finns i menyn. */
export function iVaxeln(visas: Visning): Val[] {
  const fram = [visas, sasong, sasong === 'nyar' ? 'jul' : ''].filter((id) => HOGTIDER.some((h) => h.id === id)), tva = [...new Set(fram)].slice(0, 2) // nyår ligger mitt i julen
  return [...ARSTIDER, ...HOGTIDER.filter((h) => tva.includes(h.id))]
}
/** En flik kan ligga öppen i flera dagar. Har helgen bytt sedan sist ger det här det nya läget, annars null. */
export function nySasong(): Visning | null {
  const nu = (window as unknown as { __sasong?(nu: number): Visning }).__sasong?.(klocka.nu()) ?? sasong
  if (nu === sasong) return null
  sasong = nu
  return nu
}
export const adress = {
  lage,
  nyar,
  vinter,
  /** Någon har bett om just den årstiden. Då står den kvar i adressen, så att en delad länk visar samma sak också när säsongen byts. */
  lageValt: q.has('lage') || !!hash.visning,
  /** Husnumret som kameran står framför. */
  hus: nr === null ? hash.hus ?? (husstart ? null : husIVagen()) : hittaHus(nr),
  /** Någon har skrivit rallarringen.se/40 och inte bett om något mer. `husstart` = kameran åker ner till det huset efter den första titten över gatan. */
  husnr,
  husstart,
  /** Spelet som öppnas när världen är klar. */
  spel: SPELIDN.find((s) => s === q.get('spel')) ?? hash.spel,
  /** Banan som är vald när gokarten öppnas från länken. null = den som valdes sist. */
  bana: BANID.find((b) => b === q.get('bana')) ?? null,
  vy: hittaVy(vy, lage).id,
  /** Någon på gatan som kameran följer (varld/liv). */
  folj: hittaFolj(q.get('folj')) ?? hash.folj,
  /** Ingen har bett om något särskilt, så kameran går över till "Livet på gatan" av sig själv. */
  livsstart: standardvy(lage) === 'livet' && barasidan && !husIVagen(),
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
  natt: tal('natt'),
  /** Så många sekunder av tablån på nyår som ska ha gått när bilden tas. */
  tabla: tal('tabla')
}

export function skrivAdress(v: Arstid & { vy: VyId | null; hus: number | null; folj: FoljId | null; kvalitet: Kvalitetsval; spel: SpelId | null }) {
  if (adress.foto) return
  // Numret i /40 står kvar så länge det är det huset som visas
  const n = new URLSearchParams(location.search), kvar = !!v.hus && v.hus === husIVagen()
  const satt = (namn: string, varde: string | null, standard: string) => (varde === null || varde === standard ? n.delete(namn) : n.set(namn, varde))
  satt('lage', iAdressen(visningen(v)), adress.lageValt ? '' : iAdressen(sasong))
  satt('vy', v.vy, standardvy(v.lage))
  satt('spel', v.spel, '')
  n.delete('bana') // den har valt banan, och sedan gäller det man väljer i menyn
  satt('folj', v.folj, '')
  satt('hus', v.hus && !kvar ? String(v.hus) : null, '')
  satt('kvalitet', v.kvalitet, 'auto')
  const s = n.toString()
  try { history.replaceState(history.state, '', `${kvar ? location.pathname : location.pathname.replace(VAG, '/')}${s ? `?${s}` : ''}`) } catch { /* inbäddad sida som inte får ändra adressen */ }
}

/** Namnet mitt i en mening: "En hare" blir "en hare", men Sigge är alltid Sigge. */
export const mitti = (namn = '') => namn.replace(/^E(?=n |tt )/, 'e')
