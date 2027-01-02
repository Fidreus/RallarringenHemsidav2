/**
 * Statistiken på besökarens sida (docs/BYGGDELAR.md, Statistiken): vad besökaren väljer skickas till den egna servern, hela besöket varje gång.
 * Inga kakor och inget sparas i webbläsaren. Läser bara lagren, ändrar aldrig något och kastar aldrig något som syns. Hämtas av main.tsx när bilden visas.
 */
import { useSpel } from '../spel/gokart/lager'
import { useKrig } from '../spel/snokrig/lager'
import { adress, visningen, type SpelId } from './adress'
import { SNART, useLager, type Lager } from './lager'

type Varde = string | number | null
interface Butik<S> { subscribe(f: (s: S, f: S) => void): () => void; getState(): S; getInitialState(): S }
/** Så många saker kommer med om ett besök, och så länge skickas det, i ms. */
const HOGST = 120, SLUT = 6 * 3600e3

/** `laddat` = sekunder tills bilden syntes, null om den inte gick att visa. */
export function raknaBesok(laddat: number | null) {
  const till = import.meta.env.VITE_STATISTIK as string | undefined
  if (!till || adress.foto || adress.prov || !adress.ui || navigator.webdriver || window !== window.top) return

  // Datorns klocka, för performance.now() står stilla på en telefon som sover
  const borjan = Date.now()
  const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')
  const enhet = !matchMedia('(pointer: coarse)').matches ? 'dator' : Math.min(innerWidth, innerHeight) < 600 ? 'mobil' : 'surfplatta'
  let fran = ''
  try { const v = new URL(document.referrer).hostname; if (v !== location.hostname) fran = v } catch { /* ingen kom hit från något annat ställe */ }

  // Bara tiden då sidan syns räknas, också när den laddades i en flik som låg bakom
  let synts = 0, sedan: number | null = document.hidden ? null : performance.getEntriesByType('visibility-state').at(-1)?.startTime ?? 0
  const sek = () => Math.floor((synts + (sedan === null ? 0 : performance.now() - sedan)) / 1000)

  const spar: [number, string, Varde][] = []
  let nytt = false, senast = 0
  const lagg = (kod: string, varde: Varde = null) => {
    const forra = spar.at(-1)
    if (spar.length >= HOGST || (forra?.[1] === kod && forra[2] === varde)) return
    spar.push([sek(), kod, varde])
    nytt = true
  }

  /** Sant medan ett tryck tas om hand. Det som sidan gör av sig själv händer utanför. */
  let tryck = false
  const tryckt = () => { tryck = true; setTimeout(() => (tryck = false)) }

  const sidan = (s: Lager, f: Lager) => {
    const vis = visningen(s)
    // lageValt: någon har valt årstid, annars är det helgen som byter. byter slår av i samma stund: nyår gick inte att hämta, och sidan backar själv
    const backar = f.byter && !s.byter && f.nyar && !s.nyar
    if (vis !== visningen(f) && adress.lageValt && !backar) lagg('lage', vis)
    // Ny nedtryckt = gatans kamera är ny efter ett spel, nytt läge = vyn fanns inte där. Den som slutar gå hamnar i Hela gatan. Till "Livet på gatan" och till huset eller den man följer i adressen går kameran också själv
    const sjalv = s.nedtryckt !== f.nedtryckt || s.lage !== f.lage || (s.vy === 'hela' && f.laget === 'gar')
    if (s.vy && s.vy !== f.vy && !sjalv && (tryck || s.vy !== 'livet')) lagg('vy', s.vy)
    if (s.hus && s.hus !== f.hus && (tryck || s.hus !== adress.husstart)) lagg('hus', s.hus)
    if (s.folj && s.folj !== f.folj && (tryck || s.folj !== adress.folj)) lagg('folj', s.folj)
    if (s.laget === 'gar' && f.laget !== 'gar') lagg('ga')
    if (s.besked === SNART && f.besked !== SNART) lagg('tolv')
    if (s.ljud && !f.ljud) lagg('ljud')
    if (s.kvalitet !== f.kvalitet) lagg('kvalitet', s.kvalitet)
    if (s.fas !== f.fas && (s.fas === 'saknas' || s.fas === 'forlorad' || s.fas === 'fel')) lagg('fel', s.fas)
    if (s.spelfel && !f.spelfel) lagg('fel', 'spel')
    if ((s.nyarsfel && !f.nyarsfel) || backar) lagg('fel', 'nyar')
  }

  const loss: (() => void)[] = []
  /** Också det som hänt innan den här filen hunnit hämtas räknas: jämfört med hur lagret såg ut från början. */
  function lyssna<S>(butik: Butik<S>, andrat: (s: S, f: S) => void) {
    // Ett fel här får aldrig stoppa den som ändrade lagret
    const tryggt = (s: S, f: S) => { try { andrat(s, f) } catch { /* statistiken får vara utan */ } }
    loss.push(butik.subscribe(tryggt))
    tryggt(butik.getState(), butik.getInitialState())
  }
  /** Spelet i adressen öppnar sidan själv. Det räknas först när någon startar det, eller stänger det och öppnar det igen. */
  let sjalvt = adress.spel
  /** Öppnat, startat och i mål. `start` säger vad som räknas när det startar. */
  const spelet = <S extends { oppet: boolean; skede: string }>(namn: SpelId, butik: Butik<S>, start: (s: S) => [string, string]) => lyssna(butik, (s, f) => {
    const startar = s.skede === 'kor' && f.skede === 'laddar'
    if (namn === sjalvt ? startar : s.oppet && !f.oppet) lagg('spel', namn)
    if (namn === sjalvt && (startar || (f.oppet && !s.oppet))) sjalvt = null
    if (startar) lagg(...start(s))
    if (s.skede === 'resultat' && f.skede !== 'resultat') lagg('klart', namn)
  })
  /** Ett nytt spel måste in här, annars säger typkontrollen ifrån. */
  const SPELEN: Record<SpelId, () => void> = {
    gokart: () => spelet('gokart', useSpel, ({ val }) => ['kor', `${val.bana}-${val.lage}`]),
    snokrig: () => spelet('snokrig', useKrig, ({ val }) => ['krig', val.svarighet])
  }

  const sluta = () => {
    clearInterval(klocka)
    for (const av of loss.splice(0)) av()
    removeEventListener('click', tryckt, true)
    removeEventListener('hashchange', tryckt, true)
    document.removeEventListener('visibilitychange', synlighet)
  }
  /** `goms` = sidan läggs undan eller stängs: då måste det gå iväg ändå, och besökaren räknas inte som här längre. */
  const skicka = (goms = false) => {
    nytt = false
    senast = performance.now()
    if (Date.now() - borjan > SLUT) return sluta()
    try {
      const body = JSON.stringify({ v: 1, id, sek: sek(), borta: goms, enhet, fran, laddat: laddat === null ? null : Math.round(laddat), niva: useLager.getState().niva, spar })
      if (goms && navigator.sendBeacon?.(till, new Blob([body], { type: 'application/json' }))) return
      // Svarar servern att den inte räknar blir det tyst resten av besöket
      void fetch(till, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true, credentials: 'omit' }).then((r) => { if (r.status === 404 || r.status === 410) sluta() }, () => {})
    } catch { /* statistiken får vara utan */ }
  }
  const synlighet = () => {
    if (!document.hidden) { sedan ??= performance.now(); if (!senast) skicka(); return }
    if (sedan !== null) synts += performance.now() - sedan
    sedan = null
    skicka(true)
  }

  // Före sidans egna lyssnare, så att `tryck` är satt när de ändrar lagren
  addEventListener('click', tryckt, true)
  addEventListener('hashchange', tryckt, true)
  document.addEventListener('visibilitychange', synlighet)
  lyssna(useLager, sidan)
  for (const koppla of Object.values(SPELEN)) koppla()
  // Högst var 20:e sekund när något nytt hänt, annars en gång i minuten medan sidan syns
  const klocka = setInterval(() => { if (!document.hidden && performance.now() - senast >= (nytt ? 20e3 : 60e3)) skicka() }, 1000)
  // En sida som aldrig har synts är inget besök
  if (!document.hidden) skicka()
}
