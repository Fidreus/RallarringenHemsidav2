/**
 * Snöbollskrigets topplista: flest egna poäng i en match, en lista per årstid och svårighet. Syskon till gokartens topplista.ts och
 * samma server. Kontraktet står i docs/SPEL.md, under "Servern".
 *
 *   krigstopp.anmal(m)                 när matchen är slut. Poängen står på enhetens lista direkt, med namnet från förra gången
 *   krigstopp.skriv(text)              det som står i namnfältet just nu
 *   krigstopp.spara()                  namnet är klart. Anropas också när resultatet lämnas: då gäller det som står i fältet
 *   krigstopp.hamta('jul')             frågar servern om årstidens tre listor, om det finns någon
 *   visad(useKrigstopp(), 'jul-snokrig-lugn')   raderna att visa (namnet byggs med listnamn), och om de gäller hela gatan
 *
 * Listorna bor alltid på enheten och dessutom på servern om VITE_TOPPLISTA är satt. Rader som servern inte tagit emot väntar i en kö och
 * skickas nästa gång den svarar. Inget här väntar på nätet, och inget kan störa spelet.
 */
import { create } from 'zustand'
import { rensaNamn } from '../gokart/topplista'
import type { Lage } from '../../varld/typer'
import { FIGURER, type FigurId, type Match, type Svarighet } from './typer'

export type ListId = `${Lage}-snokrig-${Svarighet}`
export const listnamn = (arstid: Lage, svarighet: Svarighet): ListId => `${arstid}-snokrig-${svarighet}`
export const MEST = 10
export { NAMNLANGD } from '../gokart/topplista'
const SVARIGHET: readonly Svarighet[] = ['lugn', 'lagom', 'vild']
/** Alla listor som finns. */
const ALLA: ReadonlySet<ListId> = new Set((['dag', 'jul'] as const).flatMap((a) => SVARIGHET.map((s) => listnamn(a, s))))

export interface Krigsrad {
  /** Slumpat. Samma id en gång till ger ingen ny rad, så det gör inget om en rad skickas två gånger. */
  id: string
  /** Rensat, högst 14 tecken. Tomt visas som en hemlig spelare. */
  namn: string
  figur: FigurId
  /** Egna poäng i matchen, minst 1. */
  poang: number
  /** När matchen slutade, ms sedan 1970. */
  nar: number
}
export interface Svar { rader: Krigsrad[]; plats: number | null }
export interface Kalla {
  hamta(lista: ListId): Krigsrad[] | Promise<Krigsrad[]>
  skicka(lista: ListId, rad: Krigsrad): Svar | Promise<Svar>
}
type Listor = Partial<Record<ListId, Krigsrad[]>>
/** `oklar` = namnet är inte bestämt, här eller i en annan flik. */
interface Koad { lista: ListId; rad: Krigsrad; oklar?: boolean }

// --- Raderna --------------------------------------------------------------------------------------------

const arAntal = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0
/** En rad utifrån, från minnet eller servern. null = går inte att använda. */
function tolka(v: unknown): Krigsrad | null {
  const r = v as Partial<Krigsrad> | null
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id || !arAntal(r.poang)) return null
  return { id: r.id.slice(0, 40), namn: rensaNamn(r.namn), figur: Object.hasOwn(FIGURER, r.figur!) ? r.figur! : 'tofsen', poang: r.poang, nar: arAntal(r.nar) && r.nar <= 8.64e15 ? r.nar : 0 }
}
const tolkaAlla = (v: unknown) => (Array.isArray(v) ? v.map(tolka).filter((r) => r !== null) : [])

/** Flest poäng först, de tio bästa. Vid lika står den kvar som var först. Finns samma id två gånger gäller den första. */
export function ordna(rader: readonly Krigsrad[]) {
  const sedda = new Set<string>()
  return rader.filter((r) => !sedda.has(r.id) && sedda.add(r.id)).sort((a, b) => b.poang - a.poang || a.nar - b.nar).slice(0, MEST)
}
const platsI = (rader: readonly Krigsrad[], id: string) => rader.findIndex((r) => r.id === id) + 1 || null

// --- Enheten --------------------------------------------------------------------------------------------

type Lagring = () => Pick<Storage, 'getItem' | 'setItem'>
interface Sparat { namn: string; listor: Listor; ko: Koad[] }
const NYCKEL = 'rallarkriget-topp', GOKARTENS = 'rallarrallyt-topp', KOLANGD = 40, TIMME = 36e5

/** Webbläsarens minne. Är det spärrat eller trasigt gäller det som finns här tills sidan stängs. */
function skapaMinne(lagring: Lagring) {
  let nu: Sparat = { namn: '', listor: {}, ko: [] }, sparat = ''
  // Den som aldrig spelat snöbollskrig heter det som står på gokartens lista. Den nyckeln läses bara
  try { if (!lagring().getItem(NYCKEL)) nu.namn = rensaNamn((JSON.parse(lagring().getItem(GOKARTENS) ?? 'null') as Partial<Sparat> | null)?.namn) } catch { /* spärrat eller trasigt */ }
  return {
    /** Läses om varje gång: en annan flik kan ha skrivit. */
    las() {
      try {
        const t = lagring().getItem(NYCKEL)
        if (!t || t === sparat) return nu
        sparat = t
        const m = JSON.parse(t) as Partial<Sparat> | null
        nu = {
          namn: rensaNamn(m?.namn),
          listor: Object.fromEntries(Object.entries(m?.listor ?? {}).filter(([l]) => ALLA.has(l as ListId)).map(([l, r]) => [l, ordna(tolkaAlla(r))])),
          ko: (Array.isArray(m?.ko) ? m.ko : []).flatMap((k) => { const rad = tolka(k?.rad); return rad && ALLA.has(k.lista) ? [{ lista: k.lista, rad, oklar: k.oklar === true }] : [] })
        }
      } catch { /* spärrat eller trasigt */ }
      return nu
    },
    skriv(ny: Partial<Sparat>) {
      const m = { ...this.las(), ...ny }
      nu = { ...m, ko: m.ko.slice(-KOLANGD) }
      try { const t = JSON.stringify(nu); lagring().setItem(NYCKEL, t); sparat = t } catch { /* fullt eller avstängt */ }
    }
  }
}

// --- Servern --------------------------------------------------------------------------------------------

/** Servern vill aldrig ha raden. Alla andra fel går över. Ett undantag: 400, se `okand`. */
class Nekad extends Error { constructor(readonly status: number) { super(`Topplistan sa nej, ${status}`) } }
const NEKAR = [400, 409, 413, 422]
/** En server från före snöbollskriget känner inte till listan och svarar 400. Det betyder vänta, inte nej: raden ligger kvar i kön. */
const okand = (e: unknown) => e instanceof Nekad && e.status === 400

/** Listorna för hela gatan. Allt som inte är ett riktigt svar inom tidsgränsen blir ett fel. */
export function servern(adress: string, tidsgrans = 6000): Kalla {
  const fraga = async (lista: ListId, body?: string) => {
    // Ren text: då slipper webbläsaren fråga servern om lov först
    const r = await fetch(`${adress}${adress.includes('?') ? '&' : '?'}lista=${lista}`, { method: body ? 'POST' : 'GET', body, cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(tidsgrans) })
    if (!r.ok) throw NEKAR.includes(r.status) ? new Nekad(r.status) : new Error(`Topplistan svarade ${r.status}`)
    const svar = (await r.json()) as { rader?: unknown; plats?: unknown } | null
    if (!Array.isArray(svar?.rader)) throw new Error('Topplistan svarade något konstigt')
    return { rader: ordna(tolkaAlla(svar.rader)), plats: arAntal(svar.plats) ? svar.plats : null }
  }
  return { hamta: async (lista) => (await fraga(lista)).rader, skicka: (lista, rad) => fraga(lista, JSON.stringify(rad)) }
}

// --- Topplistan ------------------------------------------------------------------------------------------

/** Raden från matchen som just är spelad. `klar` = namnet är bestämt. */
export interface Nya { arstid: Lage; svarighet: Svarighet; rad: Krigsrad; klar: boolean }
export interface Topplager extends Sparat {
  /** Det servern svarat. Saknas listan är den inte hämtad. */
  gata: Listor
  /** Det finns en server, men den svarade inte senast. */
  tyst: boolean
  /** Listorna som servern varken svarat om eller låtit bli att svara om. */
  vantar: readonly ListId[]
  utkast: string
  nya: Nya | null
}

/** Raderna att visa. Med server även de egna som väntar på att komma iväg. `vantar` = det går inte att säga än om listan är tom. */
export function visad(s: Topplager, lista: ListId) {
  const g = s.gata[lista]
  if (g) return { gata: true, vantar: false, rader: ordna([...g, ...s.ko.filter((k) => k.lista === lista).map((k) => k.rad)]) }
  const rader = s.listor[lista] ?? []
  return { gata: false, vantar: !rader.length && s.vantar.includes(lista), rader }
}

/** Var den nya raden hamnade. Räcker den inte till hela gatans lista kan den ändå stå på enhetens. `kvar` = poäng till plats tio, om alla tio är tagna. */
export function placering(s: Topplager, { arstid, svarighet, rad }: Nya) {
  const lista = listnamn(arstid, svarighet), v = visad(s, lista), plats = platsI(v.rader, rad.id), hemma = plats ?? platsI(s.listor[lista] ?? [], rad.id)
  return { poang: rad.poang, plats: hemma, gata: plats !== null && v.gata, kvar: plats === null && v.rader.length === MEST ? v.rader[MEST - 1].poang - rad.poang + 1 : null }
}

/** Raden är ens egen om den sattes här, med namnet man använder nu. */
export const arMin = (s: Topplager, lista: ListId, rad: Krigsrad) => rad.namn === s.namn && (s.listor[lista] ?? []).some((r) => r.id === rad.id)

export function skapaKrigstopp({ lagring = () => localStorage, server = null, klocka = Date.now }: { lagring?: Lagring; server?: Kalla | null; klocka?(): number } = {}) {
  const minne = skapaMinne(lagring)
  const lager = create<Topplager>(() => ({ ...minne.las(), gata: {}, tyst: false, vantar: server ? [...ALLA] : [], utkast: minne.las().namn, nya: null }))
  const visa = (o: Partial<Topplager> = {}) => lager.setState({ ...minne.las(), ...o })
  let match: Match | null = null, nr = 0, skickar = false

  // Svaren kan komma i en annan ordning än frågorna: det som frågades sist gäller
  const senast: Partial<Record<ListId, number>> = {}, utan = (lista: ListId) => lager.getState().vantar.filter((l) => l !== lista)
  const svarade = (lista: ListId, rader: Krigsrad[], fraga: number) => {
    if (fraga < (senast[lista] ?? 0)) return
    senast[lista] = fraga
    visa({ gata: { ...lager.getState().gata, [lista]: rader }, tyst: false, vantar: utan(lista) })
    // Nu går det att säga om den nya raden räcker till gatan, vad enheten än sa
    const { nya } = lager.getState()
    if (nya && !nya.klar && lista === listnamn(nya.arstid, nya.svarighet)) { koa({ lista, rad: nya.rad, oklar: true }, false); visa() }
  }

  /** Bara det som har en chans skickas. Är gatans lista okänd får enhetens egen avgöra (`hemma`). */
  function koa(k: Koad, hemma: boolean) {
    const ko = minne.las().ko.filter((o) => o.rad.id !== k.rad.id), g = lager.getState().gata[k.lista]
    minne.skriv({ ko: (g ? platsI(ordna([...g, k.rad]), k.rad.id) : hemma) ? [...ko, k] : ko })
  }
  /** Servern ändrar aldrig en rad, så den skickas först när namnet är bestämt. En flik som stängts mitt i bestämmer aldrig: efter en timme går raden iväg som den är. */
  const vantar = ({ rad, oklar }: Koad) => { const { nya } = lager.getState(); return (nya && !nya.klar && nya.rad.id === rad.id) || (!!oklar && Math.abs(klocka() - rad.nar) < TIMME) }
  /** Skickar det som väntar, en rad i taget. Tar det stopp får resten vänta till nästa gång. */
  async function tomKo() {
    if (!server || skickar) return
    skickar = true
    const vilar = new Set<ListId>() // listor som servern inte känner till just nu
    for (;;) {
      const k = minne.las().ko.find((k) => !vilar.has(k.lista) && !vantar(k))
      if (!k) break
      try {
        const { rader } = await server.skicka(k.lista, k.rad)
        minne.skriv({ ko: minne.las().ko.filter((o) => o.rad.id !== k.rad.id) })
        svarade(k.lista, rader, ++nr) // räknas från svaret: en lista som frågats dessförinnan kan sakna raden
      } catch (e) {
        if (okand(e)) { vilar.add(k.lista); continue }
        if (!(e instanceof Nekad)) { visa({ tyst: true }); break }
        minne.skriv({ ko: minne.las().ko.filter((o) => o.rad.id !== k.rad.id) })
        visa()
      }
    }
    skickar = false
  }

  /** Samma id byter ut raden på enheten, så att namnet går att ändra efteråt. */
  function lagg(lista: ListId, rad: Krigsrad, oklar = false) {
    const { listor } = minne.las(), rader = ordna([rad, ...(listor[lista] ?? [])])
    minne.skriv({ listor: { ...listor, [lista]: rader } })
    if (server) koa({ lista, rad, oklar }, platsI(rader, rad.id) !== null)
  }

  function spara() {
    const { nya, utkast } = lager.getState()
    if (!nya || nya.klar) return
    const namn = rensaNamn(utkast), rad = { ...nya.rad, namn }
    minne.skriv({ namn })
    lagg(listnamn(nya.arstid, nya.svarighet), rad)
    visa({ utkast: namn, nya: { ...nya, rad, klar: true } })
    void tomKo()
  }

  return {
    lager,
    /** En gång per match. Noll poäng anmäls inte. */
    anmal(m: Match) {
      const jag = m.spelare[0]
      if (m === match || !jag.manniska) return
      spara()
      match = m
      if (!arAntal(jag.poang)) return void visa({ nya: null })
      const { arstid, svarighet } = m.val
      const rad: Krigsrad = { id: `${klocka().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, namn: minne.las().namn, figur: jag.figur, poang: jag.poang, nar: klocka() }
      // `nya` först: annars räknas raden som färdig och kan skickas utan namn
      lager.setState({ nya: { arstid, svarighet, rad, klar: false }, utkast: rad.namn })
      lagg(listnamn(arstid, svarighet), rad, true)
      visa()
    },
    skriv: (utkast: string) => lager.setState({ utkast }),
    spara,
    async hamta(arstid: Lage) {
      visa() // en annan flik kan ha skrivit
      if (!server) return
      await Promise.all(SVARIGHET.map(async (s) => {
        const lista = listnamn(arstid, s), fraga = ++nr
        try { svarade(lista, await server.hamta(lista), fraga) } catch (e) { visa({ tyst: !okand(e), vantar: utan(lista) }) }
      }))
      if (!lager.getState().tyst) await tomKo()
    },
    tomKo
  }
}

const ADRESS = import.meta.env.VITE_TOPPLISTA as string | undefined
export const krigstopp = skapaKrigstopp({ server: ADRESS ? servern(ADRESS) : null })
export const useKrigstopp = krigstopp.lager
if (ADRESS && typeof window !== 'undefined') {
  window.addEventListener('online', () => void krigstopp.tomKo())
  // Den som stänger sidan lämnar resultatet
  window.addEventListener('pagehide', (e) => { if (!e.persisted) krigstopp.spara() })
}
