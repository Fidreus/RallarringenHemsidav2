/**
 * Avtalet mellan spelets delar. Reglerna räknar, bilden och ljudet läser. Se docs/SPEL.md.
 * Världens koordinater i meter: x öster, y upp, z söder. Riktning 0 = mot -z, växer moturs uppifrån sett (rotation.y).
 */
import type { Lage } from '../../varld/typer'

export type P2 = readonly [x: number, z: number]

// --- Banan ---------------------------------------------------------------------------------------

export type Underlag = 'asfalt' | 'sten' | 'grus' | 'gras' | 'rabatt'

/** En punkt på mittlinjen, en ungefär varannan meter. Slingan är sluten. */
export interface Banpunkt {
  x: number
  z: number
  /** Sträcka från mållinjen, meter. */
  s: number
  /** Enhetsvektor i körriktningen. */
  tx: number
  tz: number
  /** Körbar kant till vänster och höger om mittlinjen, meter: asfaltens slut eller en halmbal. Negativ där mittlinjen är spärrad. */
  vanster: number
  hoger: number
  /** Kurvatur, 1/radie. Positiv = vänstersväng. */
  krok: number
  /** Bästa spåret: förskjutning åt höger från mittlinjen, och den fart som går att hålla där (m/s, sommar). */
  spar: number
  fart: number
}

/** `tjock` = halva tjockleken i meter när den avviker från det vanliga (TJOCK i fysik.ts). */
export interface Vagg { a: P2; b: P2; slag: 'hus' | 'hack' | 'mur' | 'staket' | 'halm' | 'grans'; tjock?: number }
export interface Stolpe { x: number; z: number; r: number; slag: 'trad' | 'lykta' | 'sten' | 'bil' | 'buske' | 'annat' | 'skylt' }
/** Lös sak som flyger iväg när man kör på den. */
export interface Losdel { id: number; x: number; z: number; rikt: number; slag: 'kon' | 'kartong' | 'boll' | 'sopkarl' | 'snogubbe'; bara?: Lage }
export interface Ramp { x: number; z: number; rikt: number; bredd: number; langd: number; hojd: number }
export interface Turboplatta { x: number; z: number; rikt: number; bredd: number; langd: number }
export interface Paketplats { id: number; x: number; z: number }
/** Ett ställe med god sikt där Sigge gärna sätter sig mitt på vägen. */
export interface Siggeplats {
  s: number
  /** Hans två ställen vid vägkanten, åt vänster (negativt) och höger. Han går över hela gatan. */
  hem: readonly [number, number]
  /** Så långt före honom ska den främsta vara när han går ut, meter. */
  varning: number
  /** Första varvet han kan sitta där, räknat från 0. */
  fran: number
  /** Skylten i god tid före, vänd mot dem som kommer. Finns också bland `stolpar`. */
  skylt: { x: number; z: number }
}

export interface Narmast {
  /** Sträcka längs banan. */
  s: number
  /** Avstånd från mittlinjen, positivt åt höger i körriktningen. */
  sida: number
  /** Index i `punkter`. Skicka tillbaka som gissning nästa gång. */
  i: number
}

export interface Bana {
  langd: number
  punkter: readonly Banpunkt[]
  /** Startrutor, den första längst fram. */
  start: readonly { x: number; z: number; rikt: number }[]
  vaggar: readonly Vagg[]
  stolpar: readonly Stolpe[]
  losa: readonly Losdel[]
  ramper: readonly Ramp[]
  turbo: readonly Turboplatta[]
  paket: readonly Paketplats[]
  /** Gömda bullar i fri körning. */
  gomda: readonly P2[]
  /** Siggeplatserna. Tom i fri körning, då strosar han längs hela gatan. */
  sigge: readonly Siggeplats[]
  /** Startbågens ben, vänster och höger. Ska också finnas bland `stolpar` (r 0,2). Saknas de letar bild/bansaker.ts själv upp en plats. */
  bage?: readonly [P2, P2]
  narmast(x: number, z: number, gissning?: number, ut?: Narmast): Narmast
  /** Punkt på banan: sträcka och förskjutning åt höger. Skicka med `ut` för att slippa ett nytt objekt per anrop. */
  punkt(s: number, sida?: number, ut?: { x: number; z: number; rikt: number }): { x: number; z: number; rikt: number }
  underlag(x: number, z: number): Underlag
  /** Markens höjd, utan ramper. */
  hojd(x: number, z: number): number
  /** Väggar och stolpar nära en punkt, ur ett rutnät. Får återanvända samma lista mellan anrop. */
  nara(x: number, z: number, r: number): { vaggar: readonly Vagg[]; stolpar: readonly Stolpe[] }
}

// --- Körningen -----------------------------------------------------------------------------------

/** Det en förare gör just nu, människa eller dator. */
export interface Styrning {
  /** -1 = fullt vänster, 1 = fullt höger. */
  styr: number
  gas: number
  broms: number
  sladd: boolean
  /** Sann så länge knappen är nere. Reglerna reagerar på nedtryckningen. */
  sak: boolean
  bakat: boolean
  tillbaka: boolean
}

export type ForarId = 'rav' | 'alg' | 'igelkott' | 'skata' | 'ekorre' | 'gravling'
export type SakId = 'bulle' | 'bullar' | 'boll' | 'pol' | 'klippare' | 'vast' | 'fika'

export interface Kart {
  id: number
  forare: ForarId
  manniska: boolean
  x: number
  y: number
  z: number
  /** Vart nosen pekar. */
  rikt: number
  /** Hastighet i världen, m/s. */
  vx: number
  vy: number
  vz: number
  /** Fart längs nosen, m/s. Negativ när den backar. */
  fart: number
  /** Framhjulens utslag -1..1, mjukat. Positivt = höger. */
  hjul: number
  luft: boolean
  /** Lutning för bilden, radianer: nick (nosen upp är positivt) och kräng (höger sida upp är positivt, som rotation.z). */
  nick: number
  krang: number
  underlag: Underlag
  /** 0 = ingen sladd, annars åt vilket håll. */
  sladd: -1 | 0 | 1
  /** Hur länge sladden hållit, sekunder, och vilken turbo den ger. */
  sladdtid: number
  gnista: 0 | 1 | 2
  /** Kvarvarande tid i sekunder. */
  turbo: number
  snurr: number
  fika: number
  vast: number
  /** Osårbar en kort stund efter en träff. */
  fred: number
  /** 0..1, hur mycket den sugs med bakom någon. */
  sug: number
  sak: SakId | null
  /** Bullar kvar när sak = 'bullar'. */
  antal: number
  /** Lotteriet snurrar, sekunder kvar tills saken är klar. */
  lottar: number
  /** Loppet. */
  varv: number
  s: number
  sida: number
  /** Total sträcka sedan start, avgör placeringen. */
  strack: number
  plats: number
  varvtid: number
  bastaVarv: number | null
  /** Sluttid när den gått i mål. */
  mal: number | null
  felhall: boolean
}

/** Något som rör sig eller ligger på banan. */
export interface Foremal {
  id: number
  slag: 'boll' | 'pol' | 'klippare'
  x: number
  y: number
  z: number
  rikt: number
  agare: number
  liv: number
}
export interface LosdelLage { id: number; x: number; y: number; z: number; rx: number; ry: number; rz: number; hel: boolean }

/** Sigge, katten på nr 12. Han går att köra förbi men aldrig på. */
export interface SiggeLage {
  x: number
  z: number
  vx: number
  vz: number
  /** Som en karts: 0 = mot -z. */
  rikt: number
  s: number
  sida: number
  /** Det figuren behöver veta, som Rorelse i varld/liv/typer.ts. */
  fart: number
  svang: number
  hallning: 'ga' | 'sta' | 'sitt' | 'tvatta' | 'spana'
  blick: [number, number]
  /** Ute på vägen eller på väg ut: skylten blinkar och kartan visar honom. */
  ute: boolean
  /** Dit han är på väg i sidled. Förarna väljer sida efter den. */
  mal: number
  /** Räknas upp för varje gång han går ut. */
  besok: number
}

export type Handelse =
  | { typ: 'rakna'; n: 3 | 2 | 1 | 0 } // 0 = kör
  | { typ: 'rivstart'; kart: number; lyckad: boolean }
  | { typ: 'hopp' | 'landning' | 'turbo' | 'sladdstart' | 'tillbaka' | 'fikapaus' | 'skyddad'; kart: number; styrka?: number }
  | { typ: 'gnista'; kart: number; niva: 1 | 2 }
  | { typ: 'krock'; kart: number; mot: 'vagg' | 'kart' | 'stolpe' | 'losdel'; styrka: number; x: number; y: number; z: number; slag?: string }
  | { typ: 'paket'; kart: number; paket: number }
  | { typ: 'fick'; kart: number; sak: SakId }
  | { typ: 'anvande'; kart: number; sak: SakId }
  | { typ: 'traff'; kart: number; av: number; med: Foremal['slag'] }
  | { typ: 'varv'; kart: number; varv: number; tid: number; rekord: boolean }
  | { typ: 'sistaVarvet'; kart: number }
  | { typ: 'mal'; kart: number; plats: number; tid: number }
  | { typ: 'hittade'; kart: number; nr: number; kvar: number }
  | { typ: 'sigge'; kart: number; vad: 'spinner' | 'stopp' } // tätt förbi utan att störa, eller rakt på: karten bromsade och sladdade runt honom

// --- Loppet --------------------------------------------------------------------------------------

export type Spellage = 'lopp' | 'tid' | 'fri'
export type Svarighet = 'lugn' | 'lagom' | 'vild'
export type Fas = 'inflygning' | 'nedrakning' | 'kor' | 'mal' | 'slut'

export interface Loppval {
  lage: Spellage
  forare: ForarId
  svarighet: Svarighet
  varv: number
  /** Sommar eller vinter: grepp, saker och lösdelar. */
  arstid: Lage
  hjalpratt: boolean
  fro: number
  /** Spelarens bästa varv i tidskörning. */
  spoke?: Spoke | null
  /** Tiden att slå i tidskörning, om den är bättre än spökets (spöket kan ha försvunnit ur webbläsarens minne). */
  rekord?: number | null
}

/** Ett inspelat varv, 20 lägen per sekund. */
export interface Spoke { tid: number; forare: ForarId; arstid: Lage; data: number[] /* x, y, z, rikt per läge */ }

export interface Lopp {
  readonly val: Loppval
  readonly bana: Bana
  readonly karts: readonly Kart[]
  readonly foremal: readonly Foremal[]
  readonly losa: readonly LosdelLage[]
  /** Per paketplats: sekunder tills det kommer tillbaka, 0 = framme. */
  readonly paket: readonly number[]
  readonly hittade: readonly boolean[]
  readonly fas: Fas
  /** Sekunder sedan startskottet, negativ under nedräkningen. */
  readonly tid: number
  /** Ordningen just nu, kart-id med ledaren först. */
  readonly ordning: readonly number[]
  readonly spokeLage: { x: number; y: number; z: number; rikt: number } | null
  readonly sigge: SiggeLage | null
  /** Ett steg på STEG sekunder. `styrningar[id]` för människorna, datorförarna sköter sig själva. */
  steg(styrningar: Record<number, Styrning>): void
  /** Händelser sedan förra anropet. Tömmer listan. */
  handelser(): Handelse[]
  /** Hoppar över inflygningen. */
  hoppaOver(): void
  /** Det bästa varvet i den här omgången, om det slog `val.spoke`. */
  nyttSpoke(): Spoke | null
  /** Så fort kan det som allra mest gå, i sekunder: ett varv, hela loppet och alla gömda bullar. Snabbare tider är fel. */
  readonly minst: { varv: number; lopp: number; bullar: number }
}

export const STEG = 1 / 120

export const FORARE: Record<ForarId, { namn: string; farg: string; farg2: string; topp: number; drag: number; grepp: number; tyngd: number; om: string }> = {
  rav: { namn: 'Räven', farg: '#d9541e', farg2: '#f4ead8', topp: 1, drag: 1, grepp: 1, tyngd: 1, om: 'Bra på allt' },
  alg: { namn: 'Älgen', farg: '#7a4a26', farg2: '#e9c46a', topp: 1.02, drag: 0.93, grepp: 0.97, tyngd: 1.35, om: 'Tung och snabb på raksträckan' },
  igelkott: { namn: 'Igelkotten', farg: '#2f7d4f', farg2: '#e8dcc0', topp: 0.99, drag: 1.02, grepp: 1.05, tyngd: 0.9, om: 'Sitter som klistrad i kurvorna' },
  skata: { namn: 'Skatan', farg: '#1f2a44', farg2: '#f2f4f7', topp: 1.005, drag: 0.98, grepp: 1.0, tyngd: 0.85, om: 'Lång och härlig sladd' },
  ekorre: { namn: 'Ekorren', farg: '#b3261e', farg2: '#ffd7a8', topp: 0.985, drag: 1.09, grepp: 1.02, tyngd: 0.75, om: 'Kvick ur kurvorna' },
  gravling: { namn: 'Grävlingen', farg: '#4b5563', farg2: '#f5f5f4', topp: 1.01, drag: 0.96, grepp: 1.0, tyngd: 1.2, om: 'Svår att knuffa bort' }
}
/** Topfart på asfalt utan turbo, m/s. Cirka 50 km/h, men mätaren får gärna ljuga uppåt. */
export const TOPPFART = 13.5
/** Kartens yttermått i meter, som i modellen. Läses av verktyg/spelprov.mjs. */
export const KARTMATT = { langd: 1.75, bredd: 1.2, hojd: 1.35, hjulradie: 0.14, axelavstand: 1.1 }

/** Vad bilden lämnar ut så att index.ts kan driva den. */
export interface Bilddel {
  /** `alfa` = hur långt mellan förra och nästa regelsteg vi är, 0..1. */
  uppdatera(lopp: Lopp, handelser: readonly Handelse[], dt: number, alfa: number): void
  kasta(): void
}
