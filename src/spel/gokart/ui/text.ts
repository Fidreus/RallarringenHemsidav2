/** Orden i spelet och hur tal skrivs. */
import type { Lage } from '../../../varld/typer'
import type { Enhet } from '../lager'
import { BANOR } from '../banor/lista'
import type { Listslag } from '../topplista'
import { FORARE, type BanId, type Foremal, type ForarId, type SakId, type Spellage, type Svarighet } from '../typer'

export const LAGE: Record<Spellage, string> = { lopp: 'Lopp', tid: 'Tidskörning', fri: 'Fri körning' }
/** Raden under läget. Loppets och fria körningens ord hör till banan (banor/lista.ts). På nyår står Nattlopp här: på telefon har affischens hörn lämnat plats åt topplistan. */
export function lagetext(bana: BanId, lage: Spellage, arstid: Lage, nyar: boolean) {
  const o = BANOR[bana].ord
  return lage === 'lopp' ? (nyar ? o.nattlopp : o.lopp) : lage === 'fri' ? o.fri(arstid) : 'Ensam på banan mot klockan och ditt eget bästa varv.'
}
export const SVAR: Record<Svarighet, string> = { lugn: 'Lugn', lagom: 'Lagom', vild: 'Vild' }
/** Står under valet, så att den som aldrig kört vet var man börjar. */
export const SVAROM: Record<Svarighet, string> = {
  lugn: 'För dig som kör första gången.',
  lagom: 'Jämna lopp där paketen avgör.',
  vild: BANOR.gatan.ord.vild // banans egen gäller, se svaromtext
}
export const svaromtext = (bana: BanId, s: Svarighet) => (s === 'vild' ? BANOR[bana].ord.vild : SVAROM[s])
export const HJALPOM = 'Hjälpratten gasar och svänger med dig.'

export const SAK: Record<SakId, Record<Lage, string>> = {
  bulle: { dag: 'Kanelbulle', jul: 'Lussekatt' },
  bullar: { dag: 'Tre bullar', jul: 'Tre lussekatter' },
  boll: { dag: 'Vattenballong', jul: 'Snöboll' },
  pol: { dag: 'Trädgårdsslang', jul: 'Isfläck' },
  klippare: { dag: 'Robotgräsklippare', jul: 'Robotgräsklippare' },
  vast: { dag: 'Reflexväst', jul: 'Reflexväst' },
  fika: { dag: 'Fikapaus', jul: 'Fikapaus' }
}
/** Vad man gör med saken, i så få ord att det hinns med i farten. Visas de två första gångerna man får den. */
export const SAKOM: Record<SakId, string> = {
  bulle: 'Ger fart', bullar: 'Ger fart, en i taget', boll: 'Kasta på någon', pol: 'Lägg den bakom dig', klippare: 'Jagar den framför', vast: 'Skyddar dig', fika: 'Alla framför stannar'
}
/** Det som är kvar av de tre. */
export const antalSaker = (n: number, arstid: Lage) => (n > 1 ? `${n > 2 ? 'Tre' : 'Två'} ${arstid === 'jul' ? 'lussekatter' : 'bullar'}` : `En ${arstid === 'jul' ? 'lussekatt' : 'bulle'}`)
export const GOMDA: Record<Lage, string> = { dag: 'bullar', jul: 'pepparkakor' }

/** Listorna på topplistan. `satt` + tiden och `det` + "gav plats 3" är beskedet i resultatet. */
export const LISTA: Record<Listslag, { namn: string; satt: string; det: string; pa: string; tom: Record<Lage, string> }> = {
  varv: { namn: 'Snabbaste varvet', satt: 'Varvet gick på', det: 'Varvet', pa: 'på varvet', tom: { dag: 'Ingen har satt en tid här än. Kör ett varv, så står du överst.', jul: 'Ingen har satt en tid i snön än. Kör ett varv, så står du överst.' } },
  lopp: { namn: 'Snabbaste loppet', satt: 'Loppet gick på', det: 'Loppet', pa: 'på loppet', tom: { dag: 'Ingen har satt en tid här än. Kör ett helt lopp, så står du överst.', jul: 'Ingen har satt en tid i snön än. Kör ett helt lopp, så står du överst.' } },
  bullar: { namn: 'Snabbast till alla tio', satt: 'Alla tio på', det: 'Jakten', pa: 'på jakten', tom: { dag: 'Ingen har hittat alla tio bullar än. Leta i fri körning, så står du överst.', jul: 'Ingen har hittat alla tio pepparkakor än. Leta i fri körning, så står du överst.' } }
}
export const listflik = (l: Listslag, arstid: Lage) => (l === 'varv' ? 'Varv' : l === 'lopp' ? 'Lopp' : arstid === 'jul' ? 'Pepparkakor' : 'Bullar')
/** Listan där tiderna från ett visst läge hör hemma. */
const LAGLISTA: Record<Spellage, Listslag> = { lopp: 'lopp', tid: 'varv', fri: 'bullar' }
/** Banor utan gömda bullar har ingen lista för fri körning. Då visas varvets. */
export const listslag = (bana: BanId, lage: Spellage): Listslag => (BANOR[bana].listor.includes(LAGLISTA[lage]) ? LAGLISTA[lage] : 'varv')
/** Den som inte skrev något. */
export const HEMLIG = 'Hemlig förare'

export const ORDNING = ['', '1:a', '2:a', '3:e', '4:e', '5:e', '6:e'] as const
/** Så säger man placeringen. */
export const PLATSORD = ['', 'Du vann', 'Du kom tvåa', 'Du kom trea', 'Du kom fyra', 'Du kom femma', 'Du kom sexa'] as const

/** 83.418 → "1:23,41". Hundradelarna klipps, de avrundas inte uppåt. */
export function tidtext(s: number | null) {
  if (s === null || !Number.isFinite(s)) return '–'
  const h = Math.floor(s * 100 + 1e-6), m = Math.floor(h / 6000)
  return `${m}:${String(Math.floor(h / 100) % 60).padStart(2, '0')},${String(h % 100).padStart(2, '0')}`
}
const MANAD = ['jan', 'feb', 'mars', 'april', 'maj', 'juni', 'juli', 'aug', 'sept', 'okt', 'nov', 'dec']
/** "23 dec", och året om det inte är i år. */
export function dagtext(ms: number, nu = Date.now()) {
  if (!ms) return ''
  const d = new Date(ms), ar = d.getFullYear()
  return `${d.getDate()} ${MANAD[d.getMonth()]}${ar === new Date(nu).getFullYear() ? '' : ` ${ar}`}`
}
const ANTAL = ['Ingen', 'En', 'Två', 'Tre', 'Fyra', 'Fem', 'Sex', 'Sju', 'Åtta', 'Nio', 'Tio']
export const antal = (n: number) => ANTAL[n] ?? String(n)
/** Skillnad med tecken: "+0,42". */
export const skillnad = (s: number) => `${s < 0 ? '−' : '+'}${Math.abs(s).toFixed(2).replace('.', ',')}`

const genitiv = (f: ForarId) => `${FORARE[f].namn}s`
const PRYL: Record<Foremal['slag'], Record<Lage, { med: string; pa: string }>> = {
  boll: { dag: { med: 'en vattenballong', pa: 'vattenballong' }, jul: { med: 'en snöboll', pa: 'snöboll' } },
  pol: { dag: { med: '', pa: 'vattenpöl' }, jul: { med: '', pa: 'isfläck' } },
  klippare: { dag: { med: '', pa: 'robotgräsklippare' }, jul: { med: '', pa: 'robotgräsklippare' } }
}

/** Vem träffade vem. null = jag. */
export function trafftext(vem: ForarId | null, av: ForarId | null, sjalv: boolean, med: Foremal['slag'], arstid: Lage) {
  const p = PRYL[med][arstid], offer = vem ? FORARE[vem].namn : 'Du', skytt = av ? FORARE[av].namn : 'Du'
  if (med === 'pol') return sjalv ? `${offer} halkade på sin egen ${p.pa}`.replace('Du halkade på sin', 'Du halkade på din') : `${offer} halkade på ${av ? genitiv(av) : 'din'} ${p.pa}`
  if (med === 'klippare') return sjalv ? `${offer} blev påkörd av sin egen gräsklippare`.replace('av sin', vem ? 'av sin' : 'av din') : `${av ? genitiv(av) : 'Din'} gräsklippare hann ikapp ${vem ? FORARE[vem].namn : 'dig'}`
  return sjalv ? `${offer} träffade sig själv`.replace('Du träffade sig', 'Du träffade dig') : `${skytt} träffade ${vem ? FORARE[vem].namn : 'dig'} med ${p.med}`
}

/** Knapparna per enhet, i den ordning man behöver dem. `tecken` ritas av Knapphjalp. */
export interface Knapprad { vad: string; tecken: string[]; eller?: string[]; om?: string }
export const KNAPPAR: Record<Enhet, Knapprad[]> = {
  tangentbord: [
    { vad: 'Styr', tecken: ['←', '→'], eller: ['A', 'D'] },
    { vad: 'Gasa', tecken: ['↑'], eller: ['W'] },
    { vad: 'Bromsa och backa', tecken: ['↓'], eller: ['S'] },
    { vad: 'Sladda', tecken: ['Mellanslag'], eller: ['Z'], om: 'Håll in genom kurvan. När du släpper får du fart.' },
    { vad: 'Använd saken', tecken: ['X'], eller: ['Skift'], om: 'Kör på ett paket så får du en sak.' },
    { vad: 'Titta bakåt', tecken: ['C'], om: 'Håll in den när du kastar, så flyger det bakåt.' },
    { vad: 'Tillbaka till banan', tecken: ['R'], om: 'Håll in den om du är i farten.' },
    { vad: 'Paus', tecken: ['Esc'], eller: ['P'] }
  ],
  handkontroll: [
    { vad: 'Styr', tecken: ['spak'] },
    { vad: 'Gasa', tecken: ['RT'], eller: ['A'] },
    { vad: 'Bromsa och backa', tecken: ['LT'], eller: ['B'] },
    { vad: 'Sladda', tecken: ['RB'], eller: ['X'], om: 'Håll in genom kurvan. När du släpper får du fart.' },
    { vad: 'Använd saken', tecken: ['LB'], eller: ['Y'], om: 'Kör på ett paket så får du en sak.' },
    { vad: 'Titta bakåt', tecken: ['spak ner'], om: 'Håll ner den när du kastar, så flyger det bakåt.' },
    { vad: 'Tillbaka till banan', tecken: ['Select'] },
    { vad: 'Paus', tecken: ['Start'] }
  ],
  pek: [
    { vad: 'Styr', tecken: ['ratt'], om: 'Lägg vänster tumme var du vill och dra i sidled.' },
    { vad: 'Gasa', tecken: ['auto'], om: 'Går av sig själv. Dra tummen nedåt för att bromsa.' },
    { vad: 'Sladda', tecken: ['sladd'], om: 'Håll in genom kurvan. När du släpper får du fart.' },
    { vad: 'Använd saken', tecken: ['sak'], om: 'Kör på ett paket så får du en sak.' }
  ]
}
