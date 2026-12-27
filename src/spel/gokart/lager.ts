/**
 * Spelets skeden, val och rekord. Rutorna läser härifrån, index.ts fyller i motorn. Se docs/SPEL.md.
 *
 *   spel.oppna(lage)                                                     sidans knapp, sätter `oppet`
 *   const loss = kopplaMotor({ starta, paus, fortsatt, avsluta, ljud })   en gång, när spelet laddats
 *   visaMatare(lopp, handelser, dt)                                      varje bild medan loppet kör
 *   visaResultat(lopp)                                                   när lopp.fas blir 'slut'
 *
 * Skedet ändras bara här. Motorn behöver aldrig sätta det själv, den gör det som funktionerna heter.
 */
import { create } from 'zustand'
import type { Lage } from '../../varld/typer'
import { BANID, BANOR, tolkaBana } from './banor/lista'
import { topplista } from './topplista'
import { FORARE, type BanId, type ForarId, type Handelse, type Lopp, type Loppval, type SakId, type Spellage, type Spoke, type Svarighet } from './typer'

export type Skede = 'meny' | 'laddar' | 'kor' | 'paus' | 'resultat'
/** Det spelaren senast tog i. Styr vilka knappar som visas. */
export type Enhet = 'tangentbord' | 'handkontroll' | 'pek'

export interface Val { bana: BanId; lage: Spellage; forare: ForarId; svarighet: Svarighet; hjalpratt: boolean; ljud: boolean }

export interface Arsrekord {
  /** Bästa varv i tidskörning. */
  varv: { tid: number; forare: ForarId } | null
  /** Bästa placering och bästa sluttid i lopp, per svårighet. */
  lopp: Partial<Record<Svarighet, { plats: number; tid: number; forare: ForarId }>>
  /** Flest hittade bullar i fri körning, och snabbaste tiden för alla. */
  bullar: number
  bullartid: number | null
  /** Det bästa med var och en av förarna. Menyn visar det, så att det finns en anledning att prova allihop. */
  med: Partial<Record<ForarId, Forarrekord>>
}
export interface Forarrekord { varv?: number; lopp?: Partial<Record<Svarighet, { plats: number; tid: number }>> }

export interface Resultatrad { forare: ForarId; jag: boolean; plats: number; tid: number | null; bastaVarv: number | null }
export interface Resultat {
  bana: BanId
  lage: Spellage
  arstid: Lage
  svarighet: Svarighet
  forare: ForarId
  plats: number
  tid: number | null
  rader: Resultatrad[]
  /** Mina varvtider i ordning. */
  varvtider: number[]
  bastaVarv: number | null
  /** Det som gällde före loppet, att jämföra med. */
  forra: number | null
  rekord: boolean
  /** Det som stämplas på resultatet. Första gången finns inget att slå, då blir det ingen stämpel. */
  stampel: string | null
  /** Nästa steg om det gick för lätt eller för tungt: en extra knapp som startar med de valen. */
  prova: Prova | null
  hittade: number
  gomda: number
}

export interface Prova { text: string; val: Pick<Val, 'svarighet' | 'hjalpratt'> }

export type Forlopp = (andel: number, vad: string) => void

/** Det index.ts gör åt rutorna. */
export interface Motor {
  /** Ställer upp ett lopp. Löftet är klart när första bilden kan visas, då går skedet till 'kor'. Ett fel visas i menyn. */
  starta(val: Loppval, forlopp: Forlopp): Promise<void> | void
  /** Samma val med ny slump. Utelämnad = `starta` igen. */
  korIgen?(val: Loppval, forlopp: Forlopp): Promise<void> | void
  /** Regler, ljud och effekter står stilla. Världen får gärna ritas vidare. */
  paus(): void
  fortsatt(): void
  /** Loppet rivs, spelet är kvar och menyn visas. */
  tillMenyn?(): void
  /** Lämna spelet helt och gå tillbaka till att titta runt. */
  avsluta(): void
  ljud(pa: boolean): void
  /** Hoppa över inflygningen. */
  hoppaOver?(): void
}

export interface Spellager {
  /** Spelet är framme. Sidan visar <Spelrutor /> och laddar motorn så länge det är sant. */
  oppet: boolean
  skede: Skede
  val: Val
  arstid: Lage
  /** Nattloppet: nyår i världen. Årstiden är ändå 'jul', så rekorden och topplistan är desamma. */
  nyar: boolean
  enhet: Enhet
  laddar: { andel: number; vad: string }
  fel: string | null
  resultat: Resultat | null
  rekord: Record<BanId, Record<Lage, Arsrekord>>
  /** Så många gånger knapparna visats i början av ett lopp. */
  sett: number
  /** Så många gånger varje sak förklarats. */
  saksett: Partial<Record<SakId, number>>
  /** Varför det blev paus, om det inte var spelaren som tryckte. */
  pausorsak: string | null
  /** Sidan håller på att byta mellan dag, jul och nyår: loppet får vänta tills det är klart. */
  vantar: boolean
  /** Bilden är borta (datorns grafik startade om): rutorna göms så att sidans eget besked syns. */
  borta: boolean
}

// --- Minnet i webbläsaren. Sidan kan ligga i en ram utan lagring, då glöms allt när den stängs. ---------

/**
 * Gatans val, rekord och spöke har sina gamla nycklar, i sin gamla form. Andra banor har egna: en flik som varit öppen sedan före bytet, eller en
 * backad version, skriver om gatans nyckel utan det den inte känner till.
 */
const NYCKEL = 'rallarrallyt', rekordnyckel = (b: BanId) => `${NYCKEL}-${b}`
/** Siffran i spökets nyckel höjs när banan flyttas: ett spöke är lägen i världen, och ett från en äldre bana kör genom halmbalarna. */
const SPOKNR: Record<BanId, number> = { gatan: 2, stora: 1 }
const spoknyckel = (b: BanId, l: Lage) => `${NYCKEL}-${b === 'gatan' ? '' : `${b}-`}spoke${SPOKNR[b]}-${l}`
const lasMinne = (n: string): unknown => { try { return JSON.parse(localStorage.getItem(n) ?? 'null') } catch { return null } }
const skrivMinne = (n: string, v: unknown) => { try { localStorage.setItem(n, JSON.stringify(v)) } catch { /* fullt eller avstängt */ } }

const ettAv = <T extends string>(v: unknown, giltiga: readonly T[], annars: T) => (giltiga.includes(v as T) ? (v as T) : annars)
const arTal = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
const FORAR_ID = Object.keys(FORARE) as ForarId[]
export const SVARIGHETER: readonly Svarighet[] = ['lugn', 'lagom', 'vild']
export const LAGEN: readonly Spellage[] = ['lopp', 'tid', 'fri']

function lasRekord(r: Partial<Arsrekord> | undefined): Arsrekord {
  const ut: Arsrekord = { varv: null, lopp: {}, bullar: 0, bullartid: null, med: {} }
  if (!r || typeof r !== 'object') return ut
  if (arTal(r.varv?.tid)) ut.varv = { tid: r.varv.tid, forare: ettAv(r.varv.forare, FORAR_ID, 'rav') }
  for (const s of SVARIGHETER) {
    const l = r.lopp?.[s]
    if (l && arTal(l.tid) && arTal(l.plats)) ut.lopp[s] = { plats: l.plats, tid: l.tid, forare: ettAv(l.forare, FORAR_ID, 'rav') }
  }
  if (arTal(r.bullar)) ut.bullar = r.bullar
  if (arTal(r.bullartid)) ut.bullartid = r.bullartid
  for (const f of FORAR_ID) {
    const m = r.med?.[f], lopp: Forarrekord['lopp'] = {}
    for (const s of SVARIGHETER) { const l = m?.lopp?.[s]; if (l && arTal(l.tid) && arTal(l.plats)) lopp[s] = { plats: l.plats, tid: l.tid } }
    if (m) ut.med[f] = { varv: arTal(m.varv) ? m.varv : undefined, lopp }
  }
  return ut
}

const grov = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

function fran(): Pick<Spellager, 'val' | 'rekord' | 'sett' | 'saksett'> {
  const m = (lasMinne(NYCKEL) ?? {}) as { val?: Partial<Val>; rekord?: Partial<Record<Lage, Arsrekord>>; sett?: number; saksett?: Partial<Record<SakId, number>> }
  return {
    val: {
      bana: tolkaBana(m.val?.bana),
      lage: ettAv(m.val?.lage, LAGEN, 'lopp'),
      forare: ettAv(m.val?.forare, FORAR_ID, 'rav'),
      svarighet: ettAv(m.val?.svarighet, SVARIGHETER, 'lugn'), // den som kör första gången ska kunna vinna
      hjalpratt: m.val?.hjalpratt === true,
      ljud: m.val?.ljud !== false
    },
    rekord: Object.fromEntries(BANID.map((b) => {
      const r = b === 'gatan' ? m.rekord : (lasMinne(rekordnyckel(b)) as typeof m | null)?.rekord
      return [b, { dag: lasRekord(r?.dag), jul: lasRekord(r?.jul) }]
    })) as Spellager['rekord'],
    sett: arTal(m.sett) ? m.sett : 0,
    saksett: m.saksett && typeof m.saksett === 'object' ? m.saksett : {}
  }
}

export const useSpel = create<Spellager>(() => ({
  oppet: false, skede: 'meny', arstid: 'dag', nyar: false, enhet: grov() ? 'pek' : 'tangentbord', laddar: { andel: 0, vad: '' }, fel: null, resultat: null, pausorsak: null, vantar: false, borta: false, ...fran()
}))
export const lasSpel = useSpel.getState
const satt = useSpel.setState
const spara = () => { const { val, rekord, sett, saksett } = lasSpel(); skrivMinne(NYCKEL, { val, rekord: rekord.gatan, sett, saksett }) }

/** Senaste spöket per bana och årstid, så att det kör bredvid även när webbläsaren inte får spara. */
const spoken: Partial<Record<string, Spoke>> = {}
export function lasSpoke(arstid: Lage, bana: BanId = 'gatan'): Spoke | null {
  const n = spoknyckel(bana, arstid), s = spoken[n] ?? (lasMinne(n) as Spoke | null)
  return s && arTal(s.tid) && Array.isArray(s.data) && s.data.length >= 8 && s.data.length % 4 === 0 && s.data.every(Number.isFinite) && FORAR_ID.includes(s.forare) ? { ...s, bana, arstid } : null
}

// --- Motorn -------------------------------------------------------------------------------------------

let motor: Motor | null = null
let omgang = 0
let vantar: (() => void) | null = null
let varvtider: number[] = []
let forraVarv: number | null = null // rekordet som gällde när loppet började

/** Kopplar spelet till rutorna. Den som hunnit trycka på Kör innan spelet laddats får starta direkt. Ger en funktion som kopplar loss. */
export function kopplaMotor(m: Motor) {
  motor = m
  m.ljud(lasSpel().val.ljud)
  vantar?.()
  vantar = null
  return () => {
    if (motor !== m) return
    motor = null
    omgang++
    satt({ oppet: false, skede: 'meny', resultat: null, fel: null, pausorsak: null })
  }
}

/** Årstiden följer världen: anropas när spelet öppnas och när sidan byter mellan dag, jul och nyår. */
export const sattArstid = (arstid: Lage, nyar = false) => satt({ arstid, nyar: nyar && arstid === 'jul' })
export const anmalEnhet = (enhet: Enhet) => { if (lasSpel().enhet !== enhet) satt({ enhet }) }
export const andraVal = (v: Partial<Omit<Val, 'ljud'>>) => { satt((s) => ({ val: { ...s.val, ...v }, fel: null })); spara() }

/** Det valda loppet, färdigt för reglerna. */
export function loppval(): Loppval {
  const { val, arstid } = lasSpel()
  return {
    bana: val.bana, lage: val.lage, forare: val.forare, svarighet: val.svarighet, hjalpratt: val.hjalpratt, varv: BANOR[val.bana].regler(1).varv[val.lage === 'tid' ? 'tid' : 'lopp'], arstid,
    fro: (Math.random() * 2 ** 32) >>> 0, spoke: val.lage === 'tid' ? lasSpoke(arstid, val.bana) : null, rekord: val.lage === 'tid' ? lasSpel().rekord[val.bana][arstid].varv?.tid ?? null : null
  }
}

function kor(igen: boolean) {
  const nr = ++omgang
  topplista.spara() // den som kör igen utan att trycka på Spara får det namn som står i fältet
  satt({ skede: 'laddar', laddar: { andel: 0, vad: 'Ställer fram konerna' }, fel: null, resultat: null, pausorsak: null })
  const gor = async () => {
    const m = motor!, val = loppval(), forlopp: Forlopp = (andel, vad) => { if (nr === omgang) satt({ laddar: { andel, vad } }) }
    varvtider = []
    forraVarv = lasSpel().rekord[val.bana ?? 'gatan'][val.arstid].varv?.tid ?? null
    try {
      await (igen && m.korIgen ? m.korIgen(val, forlopp) : m.starta(val, forlopp))
      if (nr !== omgang) return
      satt({ skede: 'kor' })
      // Den som gått till ett annat fönster medan det laddade ska inte komma tillbaka till ett lopp som redan gått
      if (typeof document !== 'undefined' && (document.hidden || !document.hasFocus())) spel.paus()
    } catch (e) {
      console.error(e)
      if (nr === omgang) satt({ skede: 'meny', fel: 'Loppet gick inte att starta. Försök igen.' })
    }
  }
  if (motor) void gor()
  else vantar = () => { if (nr === omgang) void gor() }
}

/** Det som knapparna gör. Allt går bra att anropa när som helst, det som inte passar skedet händer inte. */
export const spel = {
  /** Från sidans egen knapp: visar startmenyn. */
  oppna(arstid: Lage, nyar = false) {
    // Den som trycker på Tillbaka och sedan Kör gokart direkt möter en motor som är på väg bort: den får inte starta något eller stänga rutan
    if (!lasSpel().oppet) motor = null
    satt({ oppet: true, skede: 'meny', arstid, nyar: nyar && arstid === 'jul', resultat: null, fel: null, pausorsak: null, borta: false })
  },
  starta() { if (lasSpel().skede === 'meny' && !lasSpel().vantar) kor(false) },
  vanta(vantar: boolean) { satt({ vantar }) },
  /** Något på sidan gick fel medan menyn är framme. */
  sagFel(fel: string) { if (lasSpel().skede === 'meny') satt({ fel }) },
  korIgen() { if (/paus|resultat/.test(lasSpel().skede)) kor(true) },
  /** Med `orsak` står det i rutan varför, när det inte var spelaren själv som tryckte. */
  paus(orsak?: string) {
    if (lasSpel().skede !== 'kor') return
    satt({ skede: 'paus', pausorsak: typeof orsak === 'string' ? orsak : null })
    motor?.paus()
  },
  /** Byter förklaringen i en paus som redan visas. */
  pausorsak(orsak: string | null) { if (lasSpel().skede === 'paus') satt({ pausorsak: orsak }) },
  fortsatt() {
    if (lasSpel().skede !== 'paus') return
    satt({ skede: 'kor', pausorsak: null })
    motor?.fortsatt()
  },
  tillMenyn() {
    const { skede } = lasSpel()
    if (skede === 'meny') return
    omgang++
    topplista.spara()
    satt({ skede: 'meny', resultat: null, pausorsak: null })
    if (motor?.tillMenyn) motor.tillMenyn()
    else motor?.paus()
  },
  avsluta() {
    omgang++
    vantar = null
    topplista.spara()
    satt({ oppet: false, skede: 'meny', resultat: null, fel: null, pausorsak: null })
    motor?.avsluta()
  },
  sattLjud(pa: boolean) {
    satt((s) => ({ val: { ...s.val, ljud: pa } }))
    spara()
    motor?.ljud(pa)
  },
  hoppaOver() { if (lasSpel().skede === 'kor') motor?.hoppaOver?.() },
  /** Knapparna har visats i början av ett lopp. */
  sett() { satt((s) => ({ sett: s.sett + 1 })); spara() },
  /** En sak har förklarats. De två första gångerna räcker. */
  saksett(sak: SakId) { satt((s) => ({ saksett: { ...s.saksett, [sak]: (s.saksett[sak] ?? 0) + 1 } })); spara() },
  /** Knappen i resultatet som föreslår något lättare eller svårare. */
  prova(p: Prova) { if (lasSpel().skede === 'resultat') { andraVal(p.val); kor(true) } },
  borta(borta: boolean) { satt({ borta }) }
}

// --- Mätarna och resultatet ---------------------------------------------------------------------------

export type Matritare = (lopp: Lopp, handelser: readonly Handelse[], dt: number) => void
let ritare: Matritare | null = null
/** Används av rutorna. */
export function kopplaMatare(r: Matritare) {
  ritare = r
  return () => { if (ritare === r) ritare = null }
}

const jagI = (lopp: Lopp) => { for (const k of lopp.karts) if (k.manniska) return k; return lopp.karts[0] }

/** En gång per bild, med samma händelser som bilden och ljudet får. Ritar mätarna och sparar rekord i samma stund som de sätts. */
export function visaMatare(lopp: Lopp, handelser: readonly Handelse[], dt: number) {
  for (const h of handelser) {
    if (h.typ === 'hittade') sparaBullar(lopp)
    if (h.typ !== 'varv') continue
    const k = lopp.karts[h.kart]
    if (!k?.manniska) continue
    varvtider.push(h.tid)
    topplista.anmal(lopp, k)
    if (lopp.val.lage === 'tid') sparaVarv(lopp, h.tid, k.forare)
  }
  ritare?.(lopp, handelser, dt)
}

/** Rekorden skrivs för banan som kördes, under den banans nyckel. */
function sattRekord(bana: BanId, arstid: Lage, r: Partial<Arsrekord>) {
  satt((s) => ({ rekord: { ...s.rekord, [bana]: { ...s.rekord[bana], [arstid]: { ...s.rekord[bana][arstid], ...r } } } }))
  if (bana === 'gatan') spara()
  else skrivMinne(rekordnyckel(bana), { rekord: lasSpel().rekord[bana] })
}

const avrunda = (v: number, delar: number) => Math.round(v * delar) / delar

function sparaVarv(lopp: Lopp, tid: number, forare: ForarId) {
  const { arstid } = lopp.val, bana = lopp.bana.id, { varv: forut, med } = lasSpel().rekord[bana][arstid]
  if (tid < (med[forare]?.varv ?? Infinity)) sattRekord(bana, arstid, { med: { ...med, [forare]: { ...med[forare], varv: tid } } })
  if (!forut || tid < forut.tid) sattRekord(bana, arstid, { varv: { tid, forare } })
  // Spöket sist: det är stort, och får det inte plats ska rekorden ändå vara sparade
  const s = lopp.nyttSpoke()
  if (s?.tid !== tid) return
  const n = spoknyckel(bana, arstid) // data är x, y, z, riktning per läge: hundradelar för läget, tusendelar för riktningen
  skrivMinne(n, (spoken[n] = { ...s, ...(bana !== 'gatan' && { bana }), data: s.data.map((v, i) => avrunda(v, i % 4 === 3 ? 1000 : 100)) }))
}

function sparaBullar(lopp: Lopp) {
  let n = 0
  for (const h of lopp.hittade) if (h) n++
  const bana = lopp.bana.id, { arstid } = lopp.val
  if (n > lasSpel().rekord[bana][arstid].bullar) sattRekord(bana, arstid, { bullar: n })
  return n
}

/** En ska vara lagom. Den som kommer sist får något lättare att prova, och den som vinner något svårare. */
function foresla({ lage, svarighet: s, hjalpratt }: Loppval, plats: number, tid: number | null): Prova | null {
  if (lage !== 'lopp') return null
  if (tid === null || plats >= 5) return s === 'vild' ? { text: 'Prova lagom', val: { svarighet: 'lagom', hjalpratt } } : !hjalpratt ? { text: 'Prova lugn med hjälpratt', val: { svarighet: 'lugn', hjalpratt: true } } : s === 'lagom' ? { text: 'Prova lugn', val: { svarighet: 'lugn', hjalpratt } } : null
  if (plats > 1 || s === 'vild') return null
  if (hjalpratt) return { text: 'Prova utan hjälpratt', val: { svarighet: s, hjalpratt: false } }
  return s === 'lugn' ? { text: 'Prova lagom', val: { svarighet: 'lagom', hjalpratt } } : { text: 'Prova vild', val: { svarighet: 'vild', hjalpratt } }
}

/** Räknar ihop loppet, sparar rekord och visar resultatet. */
export function visaResultat(lopp: Lopp) {
  if (lasSpel().skede !== 'kor') return
  const { lage, arstid, svarighet } = lopp.val, bana = lopp.bana.id, jag = jagI(lopp), gammalt = lasSpel().rekord[bana][arstid]
  const hittade = lage === 'fri' ? sparaBullar(lopp) : 0
  let forra: number | null = null, rekord = false, forstaSegern = false
  const klar = jag.mal ?? lopp.tid
  if (lage === 'tid') {
    forra = forraVarv
    rekord = jag.bastaVarv !== null && (forra === null || jag.bastaVarv < forra)
  } else if (lage === 'lopp' && jag.mal !== null) {
    const f = gammalt.lopp[svarighet]
    forra = f?.tid ?? null
    rekord = !f || jag.mal < f.tid
    if (rekord || jag.plats < f!.plats) sattRekord(bana, arstid, { lopp: { ...gammalt.lopp, [svarighet]: { plats: Math.min(jag.plats, f?.plats ?? 9), tid: Math.min(jag.mal, f?.tid ?? Infinity), forare: rekord ? jag.forare : f!.forare } } })
    const med = gammalt.med[jag.forare], egen = med?.lopp?.[svarighet]
    forstaSegern = jag.plats === 1 && !SVARIGHETER.some((s) => med?.lopp?.[s]?.plats === 1)
    sattRekord(bana, arstid, { med: { ...gammalt.med, [jag.forare]: { ...med, lopp: { ...med?.lopp, [svarighet]: { plats: Math.min(jag.plats, egen?.plats ?? 9), tid: Math.min(jag.mal, egen?.tid ?? Infinity) } } } } })
  } else if (lage === 'fri') {
    forra = gammalt.bullartid
    rekord = lopp.hittade.length > 0 && hittade === lopp.hittade.length && (forra === null || klar < forra)
    if (rekord) sattRekord(bana, arstid, { bullartid: klar })
  }
  topplista.anmal(lopp, jag)
  satt({
    skede: 'resultat',
    resultat: {
      bana, lage, arstid, svarighet, forare: jag.forare, plats: jag.plats, tid: lage === 'lopp' ? jag.mal : klar,
      rader: lopp.ordning.map((id, i) => { const k = lopp.karts[id]; return { forare: k.forare, jag: k === jag, plats: i + 1, tid: k.mal, bastaVarv: k.bastaVarv } }),
      varvtider: [...varvtider], bastaVarv: jag.bastaVarv, forra, rekord, hittade, gomda: lopp.hittade.length,
      stampel: forstaSegern ? `Första segern med ${FORARE[jag.forare].namn}` : !rekord || forra === null ? null : lage === 'lopp' && jag.plats > 3 ? 'Din bästa tid hittills' : 'Nytt rekord',
      prova: foresla(lopp.val, jag.plats, jag.mal)
    }
  })
}
