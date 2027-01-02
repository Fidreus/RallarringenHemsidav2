/**
 * Snöbollskrigets skeden, val och rekord. Rutorna läser härifrån, index.ts fyller i motorn. Syskon till gokartens lager.ts.
 *
 *   krig.oppna(arstid, nyar)                                             sidans knapp, sätter `oppet`
 *   const loss = kopplaMotor({ starta, paus, fortsatt, avsluta, ljud })   en gång, när spelet laddats
 *   visaMatare(m, handelser, dt)                                         varje bild medan matchen spelas
 *   visaResultat(m)                                                      när m.fas blir 'slut'
 *
 * Skedet ändras bara här. Motorn behöver aldrig sätta det själv, den gör det som funktionerna heter.
 */
import { create } from 'zustand'
import type { Lage } from '../../varld/typer'
import { krigstopp } from './topplista'
import { FIGURER, type FigurId, type Handelse, type LagId, type Match, type Matchval, type Svarighet } from './typer'

export type Skede = 'meny' | 'laddar' | 'kor' | 'paus' | 'resultat'
/** Det spelaren senast tog i. Styr vilka knappar som visas. */
export type Enhet = 'tangentbord' | 'handkontroll' | 'pek'

export interface Val { figur: FigurId; svarighet: Svarighet; siktstod: boolean; ljud: boolean }

/** Per årstid och svårighet: de flesta egna poängen i en match, vunna och spelade matcher. */
export interface Rekord { poang: number; vinster: number; matcher: number }
export type Arsrekord = Partial<Record<Svarighet, Rekord>>

export interface Resultatrad { id: number; lag: LagId; figur: FigurId; jag: boolean; poang: number; traffar: number; flaggor: number }
export interface Resultat {
  arstid: Lage
  svarighet: Svarighet
  figur: FigurId
  /** Lagens poäng: röda, blå. */
  poang: [number, number]
  vinnare: LagId | null
  jag: { poang: number; traffar: number; kast: number; flaggor: number; lagat: number }
  /** Alla åtta, bäst först. */
  rader: Resultatrad[]
  /** Mina flesta poäng före den här matchen, att jämföra med. null = första matchen. */
  forra: number | null
  rekord: boolean
  /** Det som stämplas på resultatet, eller null. */
  stampel: string | null
  /** Nästa steg om det gick för lätt eller för tungt: en extra knapp som startar med de valen. */
  prova: Prova | null
}
export interface Prova { text: string; val: Pick<Val, 'svarighet' | 'siktstod'> }

export type Forlopp = (andel: number, vad: string) => void

/** Det index.ts gör åt rutorna. */
export interface Motor {
  /** Ställer upp en match. Löftet är klart när första bilden kan visas, då går skedet till 'kor'. Ett fel visas i menyn. */
  starta(val: Matchval, forlopp: Forlopp): Promise<void> | void
  /** Samma val med ny slump. Utelämnad = `starta` igen. */
  korIgen?(val: Matchval, forlopp: Forlopp): Promise<void> | void
  /** Regler, ljud och effekter står stilla. Världen får gärna ritas vidare. */
  paus(): void
  fortsatt(): void
  /** Matchen rivs, spelet är kvar och menyn visas. */
  tillMenyn?(): void
  /** Lämna spelet helt och gå tillbaka till att titta runt. */
  avsluta(): void
  ljud(pa: boolean): void
}

export interface Krigslager {
  /** Spelet är framme. Sidan visar <Krigsrutor /> och laddar motorn så länge det är sant. */
  oppet: boolean
  skede: Skede
  val: Val
  arstid: Lage
  /** Nyår i världen. Årstiden är ändå 'jul', så rekorden och topplistan är desamma. */
  nyar: boolean
  enhet: Enhet
  laddar: { andel: number; vad: string }
  fel: string | null
  resultat: Resultat | null
  rekord: Record<Lage, Arsrekord>
  /** Så många gånger knapparna visats i början av en match. */
  sett: number
  /** Varför det blev paus, om det inte var spelaren som tryckte. */
  pausorsak: string | null
  /** Sidan byter årstid eller bygger om världen i en annan kvalitet: matchen får vänta tills det är klart. */
  vantar: boolean
  /** Bilden är borta (datorns grafik startade om): rutorna göms så att sidans eget besked syns. */
  borta: boolean
}

// --- Minnet i webbläsaren. Sidan kan ligga i en ram utan lagring, då glöms allt när den stängs. ---------

const NYCKEL = 'rallarkriget'
const lasMinne = (): unknown => { try { return JSON.parse(localStorage.getItem(NYCKEL) ?? 'null') } catch { return null } }
const skrivMinne = (v: unknown) => { try { localStorage.setItem(NYCKEL, JSON.stringify(v)) } catch { /* fullt eller avstängt */ } }

const ettAv = <T extends string>(v: unknown, giltiga: readonly T[], annars: T) => (giltiga.includes(v as T) ? (v as T) : annars)
const arAntal = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
export const FIGUR_ID = Object.keys(FIGURER) as FigurId[]
export const SVARIGHETER: readonly Svarighet[] = ['lugn', 'lagom', 'vild']

function lasRekord(r: Arsrekord | undefined): Arsrekord {
  const ut: Arsrekord = {}
  for (const s of SVARIGHETER) {
    const v = r?.[s]
    if (v && arAntal(v.poang) && arAntal(v.vinster) && arAntal(v.matcher)) ut[s] = { poang: v.poang, vinster: v.vinster, matcher: v.matcher }
  }
  return ut
}

const grov = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

function fran(): Pick<Krigslager, 'val' | 'rekord' | 'sett'> {
  const m = (lasMinne() ?? {}) as { val?: Partial<Val>; rekord?: Partial<Record<Lage, Arsrekord>>; sett?: number }
  return {
    val: {
      figur: ettAv(m.val?.figur, FIGUR_ID, 'tofsen'),
      svarighet: ettAv(m.val?.svarighet, SVARIGHETER, 'lugn'), // den som spelar första gången ska kunna vinna
      siktstod: m.val?.siktstod !== false,
      ljud: m.val?.ljud !== false
    },
    rekord: { dag: lasRekord(m.rekord?.dag), jul: lasRekord(m.rekord?.jul) },
    sett: arAntal(m.sett) ? m.sett : 0
  }
}

export const useKrig = create<Krigslager>(() => ({
  oppet: false, skede: 'meny', arstid: 'dag', nyar: false, enhet: grov() ? 'pek' : 'tangentbord', laddar: { andel: 0, vad: '' }, fel: null, resultat: null, pausorsak: null, vantar: false, borta: false, ...fran()
}))
export const lasKrig = useKrig.getState
const satt = useKrig.setState
const spara = () => { const { val, rekord, sett } = lasKrig(); skrivMinne({ val, rekord, sett }) }

// --- Motorn -------------------------------------------------------------------------------------------

let motor: Motor | null = null
let omgang = 0
let vantande: (() => void) | null = null

/** Kopplar spelet till rutorna. Den som hunnit trycka på Spela innan spelet laddats får starta direkt. Ger en funktion som kopplar loss. */
export function kopplaMotor(m: Motor) {
  motor = m
  m.ljud(lasKrig().val.ljud)
  vantande?.()
  vantande = null
  return () => {
    if (motor !== m) return
    motor = null
    omgang++
    satt({ oppet: false, skede: 'meny', resultat: null, fel: null, pausorsak: null })
  }
}

/** Årstiden följer världen: anropas när spelet öppnas och när sidan byter mellan dag, jul och nyår. */
export const sattArstid = (arstid: Lage, nyar = false) => satt({ arstid, nyar: nyar && arstid === 'jul' })
export const anmalEnhet = (enhet: Enhet) => { if (lasKrig().enhet !== enhet) satt({ enhet }) }
export const andraVal = (v: Partial<Omit<Val, 'ljud'>>) => { satt((s) => ({ val: { ...s.val, ...v }, fel: null })); spara() }

/** Den valda matchen, färdig för reglerna. Med tummarna är siktstödet alltid på. */
export function matchval(): Matchval {
  const { val, arstid, nyar, enhet } = lasKrig()
  return { arstid, nyar, svarighet: val.svarighet, figur: val.figur, siktstod: val.siktstod || enhet === 'pek', fro: (Math.random() * 2 ** 32) >>> 0 }
}

function kor(igen: boolean) {
  const nr = ++omgang
  krigstopp.spara() // den som spelar igen utan att trycka på Spara får det namn som står i fältet
  satt({ skede: 'laddar', laddar: { andel: 0, vad: lasKrig().arstid === 'jul' ? 'Bygger snöfort' : 'Staplar halmbalar' }, fel: null, resultat: null, pausorsak: null })
  const gor = async () => {
    const m = motor!, val = matchval(), forlopp: Forlopp = (andel, vad) => { if (nr === omgang) satt({ laddar: { andel, vad } }) }
    try {
      await (igen && m.korIgen ? m.korIgen(val, forlopp) : m.starta(val, forlopp))
      if (nr !== omgang) return
      satt({ skede: 'kor' })
      // Den som gått till ett annat fönster medan det laddade ska inte komma tillbaka till en match som redan gått
      if (typeof document !== 'undefined' && (document.hidden || !document.hasFocus())) krig.paus()
    } catch (e) {
      console.error(e)
      if (nr === omgang) satt({ skede: 'meny', fel: 'Matchen gick inte att starta. Försök igen.' })
    }
  }
  if (motor) void gor()
  else vantande = () => { if (nr === omgang) void gor() }
}

/** Det som knapparna gör. Allt går bra att anropa när som helst, det som inte passar skedet händer inte. */
export const krig = {
  /** Från sidans egen knapp: visar startmenyn. */
  oppna(arstid: Lage, nyar = false) {
    // Den som trycker på Tillbaka och sedan direkt in igen möter en motor som är på väg bort: den får inte starta något eller stänga rutan
    if (!lasKrig().oppet) motor = null
    satt({ oppet: true, skede: 'meny', arstid, nyar: nyar && arstid === 'jul', resultat: null, fel: null, pausorsak: null, borta: false })
  },
  starta() { if (lasKrig().skede === 'meny' && !lasKrig().vantar) kor(false) },
  vanta(vantar: boolean) { satt({ vantar }) },
  /** Något på sidan gick fel medan menyn är framme. */
  sagFel(fel: string) { if (lasKrig().skede === 'meny') satt({ fel }) },
  korIgen() { if (/paus|resultat/.test(lasKrig().skede)) kor(true) },
  /** Med `orsak` står det i rutan varför, när det inte var spelaren själv som tryckte. */
  paus(orsak?: string) {
    if (lasKrig().skede !== 'kor') return
    satt({ skede: 'paus', pausorsak: typeof orsak === 'string' ? orsak : null })
    motor?.paus()
  },
  /** Byter förklaringen i en paus som redan visas. */
  pausorsak(orsak: string | null) { if (lasKrig().skede === 'paus') satt({ pausorsak: orsak }) },
  fortsatt() {
    if (lasKrig().skede !== 'paus') return
    satt({ skede: 'kor', pausorsak: null })
    motor?.fortsatt()
  },
  tillMenyn() {
    if (lasKrig().skede === 'meny') return
    omgang++
    krigstopp.spara()
    satt({ skede: 'meny', resultat: null, pausorsak: null })
    if (motor?.tillMenyn) motor.tillMenyn()
    else motor?.paus()
  },
  avsluta() {
    omgang++
    vantande = null
    krigstopp.spara()
    satt({ oppet: false, skede: 'meny', resultat: null, fel: null, pausorsak: null })
    motor?.avsluta()
  },
  sattLjud(pa: boolean) {
    satt((s) => ({ val: { ...s.val, ljud: pa } }))
    spara()
    motor?.ljud(pa)
  },
  /** Knappen i resultatet som föreslår något lättare eller svårare. */
  prova(p: Prova) { if (lasKrig().skede === 'resultat') { andraVal(p.val); kor(true) } },
  borta(borta: boolean) { satt({ borta }) },
  /** Knapparna har visats i början av en match. */
  sett() { satt((s) => ({ sett: s.sett + 1 })); spara() }
}

// --- Mätarna och resultatet ---------------------------------------------------------------------------

export type Matritare = (m: Match, handelser: readonly Handelse[], dt: number) => void
let ritare: Matritare | null = null
/** Används av rutorna. */
export function kopplaMatare(r: Matritare) {
  ritare = r
  return () => { if (ritare === r) ritare = null }
}

/** En gång per bild, med samma händelser som bilden och ljudet får. */
export function visaMatare(m: Match, handelser: readonly Handelse[], dt: number) { ritare?.(m, handelser, dt) }

/** En match ska vara lagom. Den som förlorar får något lättare att prova, och den som vinner något svårare. */
function foresla({ svarighet: s, siktstod }: Matchval, vinnare: LagId | null): Prova | null {
  if (vinnare === 1) return !siktstod ? { text: 'Prova med siktstöd', val: { svarighet: s, siktstod: true } } : s === 'lugn' ? null : { text: s === 'vild' ? 'Prova lagom' : 'Prova lugn', val: { svarighet: s === 'vild' ? 'lagom' : 'lugn', siktstod } }
  if (vinnare !== 0 || s === 'vild') return null
  return { text: s === 'lugn' ? 'Prova lagom' : 'Prova vild', val: { svarighet: s === 'lugn' ? 'lagom' : 'vild', siktstod } }
}

/** Räknar ihop matchen, sparar rekord, anmäler till topplistan och visar resultatet. */
export function visaResultat(m: Match) {
  if (lasKrig().skede !== 'kor') return
  const { arstid, svarighet } = m.val, jag = m.spelare[0], allt = lasKrig().rekord
  const f = allt[arstid][svarighet], vann = m.vinnare === jag.lag
  const forra = f ? f.poang : null, rekord = jag.poang > 0 && jag.poang > (forra ?? 0)
  const forsta = vann && !f?.vinster, aldrig = !(['dag', 'jul'] as const).some((a) => SVARIGHETER.some((s) => allt[a][s]?.vinster))
  satt({ rekord: { ...allt, [arstid]: { ...allt[arstid], [svarighet]: { poang: Math.max(jag.poang, f?.poang ?? 0), vinster: (f?.vinster ?? 0) + (vann ? 1 : 0), matcher: (f?.matcher ?? 0) + 1 } } } })
  spara()
  krigstopp.anmal(m)
  const rader = m.spelare.map((s) => ({ id: s.id, lag: s.lag, figur: s.figur, jag: s === jag, poang: s.poang, traffar: s.traffar, flaggor: s.flaggor }))
  satt({
    skede: 'resultat',
    resultat: {
      arstid, svarighet, figur: jag.figur, poang: [m.poang[0], m.poang[1]], vinnare: m.vinnare,
      jag: { poang: jag.poang, traffar: jag.traffar, kast: jag.kast, flaggor: jag.flaggor, lagat: jag.lagat },
      rader: rader.sort((a, b) => b.poang - a.poang || b.traffar - a.traffar || a.id - b.id),
      forra, rekord,
      stampel: forsta && aldrig ? 'Första segern' : forsta && svarighet !== 'lugn' ? `Första segern på ${svarighet}` : rekord && forra !== null ? 'Nytt rekord' : null,
      prova: foresla(m.val, m.vinnare)
    }
  })
}
