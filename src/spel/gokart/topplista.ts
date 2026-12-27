/**
 * Topplistan: de tio snabbaste varven, loppen och bulljakterna, per bana och dag och jul för sig. Kontraktet för servern står i docs/SPEL.md.
 *
 *   topplista.anmal(lopp, kart)     vid varje varv och i mål. Tiden står på enhetens lista direkt, med namnet från förra gången
 *   topplista.skriv(text)           det som står i namnfältet just nu
 *   topplista.spara()               namnet är klart. Anropas också när resultatet lämnas: då gäller det som står i fältet
 *   topplista.hamta('gatan', 'jul') frågar servern om banans listor, om det finns någon
 *   visad(useTopp(), 'jul-varv')    raderna att visa (namnet byggs med listnamn), och om de gäller hela gatan
 *
 * Listorna bor hos en `Kalla`: alltid enheten (webbläsarens minne) och dessutom servern om VITE_TOPPLISTA är satt. Rader som servern inte
 * tagit emot väntar i en kö på enheten och skickas nästa gång den svarar. Inget här väntar på nätet, och inget kan störa loppet.
 */
import { create } from 'zustand'
import type { Lage } from '../../varld/typer'
import { BANID, BANOR } from './banor/lista'
import { FORARE, type BanId, type ForarId, type Kart, type Lopp, type Svarighet } from './typer'

export type Listslag = 'varv' | 'lopp' | 'bullar'
/** Gatans listor heter som de alltid har gjort. Andra banor har sitt id sist: `jul-varv-stora`. */
export type ListId = `${Lage}-${Listslag}` | `${Lage}-${Listslag}-${Exclude<BanId, 'gatan'>}`
export const listnamn = (bana: BanId, arstid: Lage, slag: Listslag): ListId => (bana === 'gatan' ? `${arstid}-${slag}` : `${arstid}-${slag}-${bana}`)
export const LISTSLAG: readonly Listslag[] = ['varv', 'lopp', 'bullar']
export const MEST = 10, NAMNLANGD = 14
export const banaFor = (lista: string): BanId => BANID.find((b) => b !== 'gatan' && lista.endsWith(`-${b}`)) ?? 'gatan'
/** Alla listor som finns. */
const ALLA: ReadonlySet<ListId> = new Set(BANID.flatMap((b) => (['dag', 'jul'] as const).flatMap((a) => BANOR[b].listor.map((s) => listnamn(b, a, s)))))

export interface Topprad {
  /** Slumpat. Samma id en gång till ger ingen ny rad, så det gör inget om en rad skickas två gånger. */
  id: string
  /** Rensat, högst 14 tecken. Tomt visas som "Hemlig förare". */
  namn: string
  forare: ForarId
  /** Sekunder, hela tusendelar. */
  tid: number
  /** När tiden sattes, ms sedan 1970. */
  nar: number
  /** null = ensam på banan. */
  svarighet: Svarighet | null
  hjalpratt: boolean
}
export interface Svar { rader: Topprad[]; plats: number | null }
/** Där listorna bor. */
export interface Kalla {
  hamta(lista: ListId): Topprad[] | Promise<Topprad[]>
  skicka(lista: ListId, rad: Topprad): Svar | Promise<Svar>
}
type Listor = Partial<Record<ListId, Topprad[]>>
/** `oklar` = loppet pågår eller namnet är inte bestämt, här eller i en annan flik. */
interface Koad { lista: ListId; rad: Topprad; oklar?: boolean }

// --- Raderna --------------------------------------------------------------------------------------------

/** Utan styrtecken, osynliga tecken, högar av accenter och mellanslag i kanterna. Tomt om inget syns. Servern nekar det som inte är rensat (server/regler.mjs). */
export const rensaNamn = (v: unknown) => {
  const s = (typeof v === 'string' ? v.slice(0, 200) : '').normalize('NFC').replace(/\s/g, ' ').replace(/\p{C}|(?!\uFE0F)\p{Default_Ignorable_Code_Point}|\u2800/gu, '').replace(/ +/g, ' ').replace(/(\p{M}{2})\p{M}+/gu, '$1')
  const namn = [...s.trim()].slice(0, NAMNLANGD).join('').trim()
  return /[^\p{M} ]/u.test(namn) ? namn : ''
}

const arTal = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
/** En rad utifrån, från minnet eller servern. null = går inte att använda. */
function tolka(v: unknown): Topprad | null {
  const r = v as Partial<Topprad> | null
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id || !arTal(r.tid)) return null
  return {
    id: r.id.slice(0, 40), namn: rensaNamn(r.namn), forare: Object.hasOwn(FORARE, r.forare!) ? r.forare! : 'rav', tid: r.tid, nar: arTal(r.nar) && r.nar <= 8.64e15 ? r.nar : 0, // längre fram finns inga dagar
    svarighet: ['lugn', 'lagom', 'vild'].includes(r.svarighet!) ? r.svarighet! : null, hjalpratt: r.hjalpratt === true
  }
}
const tolkaAlla = (v: unknown) => (Array.isArray(v) ? v.map(tolka).filter((r) => r !== null) : [])

/** Snabbast först, de tio bästa. Vid lika tid står den kvar som var först. Finns samma id två gånger gäller den första. */
export function ordna(rader: readonly Topprad[]) {
  const sedda = new Set<string>()
  return rader.filter((r) => !sedda.has(r.id) && sedda.add(r.id)).sort((a, b) => a.tid - b.tid || a.nar - b.nar).slice(0, MEST)
}
const platsI = (rader: readonly Topprad[], id: string) => rader.findIndex((r) => r.id === id) + 1 || null

// --- Enheten --------------------------------------------------------------------------------------------

type Lagring = () => Pick<Storage, 'getItem' | 'setItem'>
interface Sparat { namn: string; listor: Listor; ko: Koad[] }
const NYCKEL = 'rallarrallyt-topp', KOLANGD = 40, TIMME = 36e5
/**
 * Gatan har sin gamla nyckel, i sin gamla form. Andra banor har egna: en flik som varit öppen sedan före bytet, eller en backad version, skriver
 * om gatans nyckel utan det den inte känner till.
 */
const nyckel = (b: BanId) => (b === 'gatan' ? NYCKEL : `${NYCKEL}-${b}`)

/** Webbläsarens minne. Är det spärrat eller trasigt gäller det som finns här tills sidan stängs. */
function skapaMinne(lagring: Lagring) {
  const fack = BANID.map((bana) => ({ bana, listor: {} as Listor, ko: [] as Koad[], sparat: '' }))
  let namn = ''
  const ihop = (): Sparat => ({ namn, listor: Object.assign({}, ...fack.map((f) => f.listor)) as Listor, ko: fack.flatMap((f) => f.ko) })
  let nu = ihop()
  return {
    /** Läses om varje gång: en annan flik kan ha skrivit. */
    las() {
      let nytt = false
      for (const f of fack) {
        const galler = (l: unknown): l is ListId => ALLA.has(l as ListId) && banaFor(l as string) === f.bana
        try {
          const t = lagring().getItem(nyckel(f.bana))
          if (!t || t === f.sparat) continue
          f.sparat = t
          const m = JSON.parse(t) as Partial<Sparat> | null
          if (f.bana === 'gatan') namn = rensaNamn(m?.namn)
          f.listor = Object.fromEntries(Object.entries(m?.listor ?? {}).filter(([l]) => galler(l)).map(([l, r]) => [l, ordna(tolkaAlla(r))]))
          f.ko = (Array.isArray(m?.ko) ? m.ko : []).flatMap((k) => { const rad = tolka(k?.rad); return rad && galler(k.lista) ? [{ lista: k.lista, rad, oklar: k.oklar === true }] : [] })
          nytt = true
        } catch { /* spärrat eller trasigt */ }
      }
      if (nytt) nu = ihop()
      return nu
    },
    skriv(ny: Partial<Sparat>) {
      const m = { ...this.las(), ...ny }
      namn = m.namn
      for (const f of fack) {
        f.listor = Object.fromEntries(Object.entries(m.listor).filter(([l]) => banaFor(l) === f.bana))
        f.ko = m.ko.filter((k) => banaFor(k.lista) === f.bana).slice(-KOLANGD) // en banas kö tränger aldrig ut en annans
        const gatan = f.bana === 'gatan'
        if (!gatan && !f.sparat && !f.ko.length && !Object.keys(f.listor).length) continue // inget att spara än
        try {
          const t = JSON.stringify(gatan ? { namn, listor: f.listor, ko: f.ko } : { listor: f.listor, ko: f.ko })
          if (gatan || t !== f.sparat) { lagring().setItem(nyckel(f.bana), t); f.sparat = t }
        } catch { /* fullt eller avstängt */ }
      }
      nu = ihop()
    }
  }
}
type Minne = ReturnType<typeof skapaMinne>

/** Listorna i den här webbläsaren. Samma id byter ut raden, så att namnet går att ändra efteråt. */
export const enheten = (minne: Minne) => ({
  hamta: (lista: ListId) => minne.las().listor[lista] ?? [],
  skicka(lista: ListId, rad: Topprad): Svar {
    const { listor } = minne.las(), rader = ordna([rad, ...(listor[lista] ?? [])])
    minne.skriv({ listor: { ...listor, [lista]: rader } })
    return { rader, plats: platsI(rader, rad.id) }
  }
}) satisfies Kalla

// --- Servern --------------------------------------------------------------------------------------------

/** Servern vill aldrig ha raden. Alla andra fel går över. Ett undantag: 400 för en annan bana än gatan, se `okand`. */
class Nekad extends Error { constructor(readonly status: number) { super(`Topplistan sa nej, ${status}`) } }
const NEKAR = [400, 409, 413, 422]

/** Listorna för hela gatan. Allt som inte är ett riktigt svar inom tidsgränsen blir ett fel. */
export function servern(adress: string, tidsgrans = 6000): Kalla {
  const fraga = async (lista: ListId, body?: string) => {
    // Ren text: då slipper webbläsaren fråga servern om lov först
    const r = await fetch(`${adress}${adress.includes('?') ? '&' : '?'}lista=${lista}`, { method: body ? 'POST' : 'GET', body, cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(tidsgrans) })
    if (!r.ok) throw NEKAR.includes(r.status) ? new Nekad(r.status) : new Error(`Topplistan svarade ${r.status}`)
    const svar = (await r.json()) as { rader?: unknown; plats?: unknown } | null
    if (!Array.isArray(svar?.rader)) throw new Error('Topplistan svarade något konstigt')
    return { rader: ordna(tolkaAlla(svar.rader)), plats: arTal(svar.plats) ? svar.plats : null }
  }
  return { hamta: async (lista) => (await fraga(lista)).rader, skicka: (lista, rad) => fraga(lista, JSON.stringify(rad)) }
}

// --- Topplistan ------------------------------------------------------------------------------------------

/**
 * En server som inte känner till banan (den har backats till en äldre version) svarar 400. Det betyder vänta, inte nej: raden ligger kvar i kön,
 * och gatans rader går iväg som vanligt.
 */
const okand = (e: unknown, lista: ListId) => e instanceof Nekad && e.status === 400 && banaFor(lista) !== 'gatan'

/** Tiderna från loppet som körs eller just är kört. `klar` = namnet är bestämt. */
export interface Nya { bana: BanId; arstid: Lage; rader: Partial<Record<Listslag, Topprad>>; klar: boolean }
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

/** Var en ny tid hamnade. Räcker den inte till hela gatans lista kan den ändå stå på enhetens. `kvar` = sekunder till plats tio, om alla tio är tagna. */
export function placering(s: Topplager, slag: Listslag, { bana, arstid }: Nya, rad: Topprad) {
  const lista = listnamn(bana, arstid, slag), v = visad(s, lista), plats = platsI(v.rader, rad.id), hemma = plats ?? platsI(s.listor[lista] ?? [], rad.id)
  return { slag, tid: rad.tid, plats: hemma, gata: plats !== null && v.gata, kvar: plats === null && v.rader.length === MEST ? Math.max(0.01, rad.tid - v.rader[MEST - 1].tid) : null }
}

/** Raden är ens egen om den sattes här, med namnet man använder nu. */
export const arMin = (s: Topplager, lista: ListId, rad: Topprad) => rad.namn === s.namn && (s.listor[lista] ?? []).some((r) => r.id === rad.id)

export function skapaTopplista({ lagring = () => localStorage, server = null, klocka = Date.now }: { lagring?: Lagring; server?: Kalla | null; klocka?(): number } = {}) {
  const minne = skapaMinne(lagring), enhet = enheten(minne)
  const lager = create<Topplager>(() => ({ ...minne.las(), gata: {}, tyst: false, vantar: server ? [...ALLA] : [], utkast: minne.las().namn, nya: null }))
  const visa = (o: Partial<Topplager> = {}) => lager.setState({ ...minne.las(), ...o })
  let lopp: Lopp | null = null, nr = 0, skickar = false

  // Svaren kan komma i en annan ordning än frågorna: det som frågades sist gäller
  const senast: Partial<Record<ListId, number>> = {}, utan = (lista: ListId) => lager.getState().vantar.filter((l) => l !== lista)
  const svarade = (lista: ListId, rader: Topprad[], fraga: number) => {
    if (fraga < (senast[lista] ?? 0)) return
    senast[lista] = fraga
    visa({ gata: { ...lager.getState().gata, [lista]: rader }, tyst: false, vantar: utan(lista) })
    // Nu går det att säga om den nya tiden räcker till gatan, vad enheten än sa
    const { nya } = lager.getState(), slag = nya && LISTSLAG.find((l) => lista === listnamn(nya.bana, nya.arstid, l)), rad = slag && nya!.rader[slag]
    if (rad && !nya!.klar) { koa({ lista, rad, oklar: true }, false); visa() }
  }

  /** Bara det som har en chans skickas. Är gatans lista okänd får enhetens egen avgöra (`hemma`). */
  function koa(k: Koad, hemma: boolean) {
    const ko = minne.las().ko.filter((o) => o.rad.id !== k.rad.id), g = lager.getState().gata[k.lista]
    minne.skriv({ ko: (g ? platsI(ordna([...g, k.rad]), k.rad.id) : hemma) ? [...ko, k] : ko })
  }
  const kommande = () => { const { nya } = lager.getState(); return nya && !nya.klar ? Object.values(nya.rader).map((r) => r.id) : [] }
  /** Servern ändrar aldrig en rad, så den skickas först när namnet är bestämt. En flik som stängts mitt i bestämmer aldrig: efter en timme går raden iväg som den är. */
  const vantar = ({ rad, oklar }: Koad) => kommande().includes(rad.id) || (!!oklar && Math.abs(klocka() - rad.nar) < TIMME)
  /** Skickar det som väntar, en rad i taget. Tar det stopp får resten vänta till nästa gång. */
  async function tomKo() {
    if (!server || skickar) return
    skickar = true
    const vilar = new Set<BanId>() // banor som servern inte känner till just nu
    for (;;) {
      const k = minne.las().ko.find((k) => !vilar.has(banaFor(k.lista)) && !vantar(k))
      if (!k) break
      try {
        const { rader } = await server.skicka(k.lista, k.rad)
        minne.skriv({ ko: minne.las().ko.filter((o) => o.rad.id !== k.rad.id) })
        svarade(k.lista, rader, ++nr) // räknas från svaret: en lista som frågats dessförinnan kan sakna raden
      } catch (e) {
        if (okand(e, k.lista)) { vilar.add(banaFor(k.lista)); continue }
        if (!(e instanceof Nekad)) { visa({ tyst: true }); break }
        minne.skriv({ ko: minne.las().ko.filter((o) => o.rad.id !== k.rad.id) })
        visa()
      }
    }
    skickar = false
  }

  function lagg(lista: ListId, rad: Topprad, oklar = false) {
    const { plats } = enhet.skicka(lista, rad)
    if (server) koa({ lista, rad, oklar }, plats !== null)
  }

  function spara() {
    const { nya, utkast } = lager.getState()
    if (!nya || nya.klar) return
    const namn = rensaNamn(utkast), rader: Nya['rader'] = {}
    minne.skriv({ namn })
    for (const slag of LISTSLAG) if (nya.rader[slag]) lagg(listnamn(nya.bana, nya.arstid, slag), (rader[slag] = { ...nya.rader[slag], namn }))
    visa({ utkast: namn, nya: { ...nya, rader, klar: true } })
    void tomKo()
  }

  return {
    lager,
    anmal(nytt: Lopp, jag: Kart) {
      if (!jag.manniska) return
      const { lage, arstid, svarighet, hjalpratt } = nytt.val
      const bana = nytt.bana?.id ?? nytt.val.bana ?? 'gatan', { listor, regler } = BANOR[bana]
      if (nytt !== lopp) { spara(); lopp = nytt; visa({ nya: { bana, arstid, rader: {}, klar: false }, utkast: minne.las().namn }) }
      const nya = lager.getState().nya!, rader = { ...nya.rader }
      // Går loppet över ett enda varv är varvet och loppet samma tid: då fyller det bara loppets lista
      const ettVarv = lage === 'lopp' && regler(1).varv.lopp === 1
      const tider: Record<Listslag, number | null> = { varv: ettVarv ? null : jag.bastaVarv, lopp: lage === 'lopp' ? jag.mal : null, bullar: lage === 'fri' ? jag.mal : null }
      for (const slag of listor) {
        const tid = Math.floor((tider[slag] ?? 0) * 1000 + 1e-6) / 1000, forut = rader[slag]
        if (!(tid >= nytt.minst[slag]) || (forut && forut.tid <= tid)) continue // fortare än så går det inte att köra
        const rad = (rader[slag] = { id: forut?.id ?? `${klocka().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, namn: lager.getState().namn, forare: jag.forare, tid, nar: klocka(), svarighet: lage === 'lopp' ? svarighet : null, hjalpratt })
        lagg(listnamn(bana, arstid, slag), rad, true)
      }
      visa({ nya: { ...nya, rader } })
    },
    skriv: (utkast: string) => lager.setState({ utkast }),
    spara,
    async hamta(bana: BanId, arstid: Lage) {
      visa() // en annan flik kan ha skrivit
      if (!server) return
      await Promise.all(BANOR[bana].listor.map(async (slag) => {
        const lista = listnamn(bana, arstid, slag), fraga = ++nr
        try { svarade(lista, await server.hamta(lista), fraga) } catch (e) { visa({ tyst: !okand(e, lista), vantar: utan(lista) }) }
      }))
      if (!lager.getState().tyst) await tomKo()
    },
    tomKo
  }
}

const ADRESS = import.meta.env.VITE_TOPPLISTA as string | undefined
export const topplista = skapaTopplista({ server: ADRESS ? servern(ADRESS) : null })
export const useTopp = topplista.lager
if (ADRESS && typeof window !== 'undefined') {
  window.addEventListener('online', () => void topplista.tomKo())
  // Den som stänger sidan lämnar resultatet
  window.addEventListener('pagehide', (e) => { if (!e.persisted) topplista.spara() })
}
