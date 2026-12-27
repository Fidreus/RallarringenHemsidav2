/**
 * Avtalet mellan spelets delar. Reglerna räknar, bilden och ljudet läser. Se docs/SPEL.md.
 * Världens koordinater i meter: x öster, y upp, z söder. Riktning 0 = mot -z, växer moturs uppifrån sett (rotation.y).
 */
import type { Lage } from '../../varld/typer'

export type P2 = readonly [x: number, z: number]

// --- Banan ---------------------------------------------------------------------------------------

/** Banorna. `gatan` är den korta runt Rallarringen, `stora` går genom hela området. Namn, regler och ord står i banor/lista.ts. */
export type BanId = 'gatan' | 'stora'

/** Det som skiljer reglerna åt mellan en kort och en lång bana. */
export interface Banregler {
  /** Varv i ett lopp och i tidskörning. */
  varv: { lopp: number; tid: number }
  /** Sekunder innan ett lopp bryts. */
  langst: number
  /** Meter som ett varv kan kortas med genvägar, för den snabbaste möjliga tiden. */
  genvag: number
  /** Längsta klivet längs banan som räknas, meter. Den som tar en längre genväg får ingen sträcka förrän den är tillbaka där den var. */
  kliv: number
  /** Så många meter efter start är hjälpen till dem som ligger efter helt på. */
  snoddin: number
  /** Så långt varv ryms i ett spöke, sekunder. */
  spoktid: number
}
/**
 * Ett ställe där man kör både ovanpå och under: en tunnel eller en bro. Marken har annars bara en höjd per punkt, och den är alltid den översta.
 * Den som är lägre än `tak` innanför `yta` är nere i röret. Har en bana inga däck räknas allt i ett plan, precis som på gatan.
 */
export interface Dack {
  /** Röret sett uppifrån, hörnen i följd. */
  yta: readonly P2[]
  /** Takets undersida, y i världen. */
  tak: number
  /** Golvet nere i röret, y i världen. */
  golv(x: number, z: number): number
}
/** Ett stycke där halmbalar delar vägen i två. Bästa spåret håller sig på `sida` (-1 vänster, 1 höger). */
export interface Delning { s0: number; s1: number; sida: -1 | 1 }
/**
 * Ett stort hopp över en väg som går under. Allt i meter längs banan, i ordning: sats, fot, kant, landning. Mellan kanten och landningen finns ingen
 * mark på banans höjd, bara vägen under. Den som hamnar där lyfts tillbaka till satsen och får försöka igen.
 */
export interface Hopp {
  /** Hit lyfts den som missat, med plats nog att få upp farten. Härifrån och fram till landningen kör alla för fullt och är fredade. */
  sats: number
  /** Rampens fot och kant. */
  fot: number
  kant: number
  /** Marken på andra sidan börjar, strax bortom bandet längs vägen under. I vanlig fart landar man flera meter längre fram. */
  landning: number
  /** Så fort måste man köra över kanten för att nå fram, m/s. */
  fart: number
  /** Halva landningsbanans bredd. Den som tar i mark längre ut än så har flugit över bandet. */
  bredd: number
  /** Rampens plats i `ramper`. */
  ramp: number
}
/** Datorförarnas genväg över en ramp: av vägen vid `s`, i en båge upp på rampens linje, och från landningen längs `efter` tillbaka till banan. */
export interface Genvag {
  s: number
  /** Rampens plats i `ramper`. */
  ramp: number
  /** Bågens radie, meter. */
  bage: number
  efter: readonly P2[]
  /** Så långt in i loppet börjar någon vilja ta den även om ingen fått lust, meter. */
  senast: number
}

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
  /** Banans egen höjd, bara på banor med däck eller stora hopp: där vägen går i luften eller under en annan. Saknas den ligger banan på marken. */
  y?: number
}

/**
 * `tjock` = halva tjockleken i meter när den avviker från det vanliga (TJOCK i fysik.ts).
 * `y0` och `y1` = undersida och överkant, y i världen. Saknas de är väggen oändligt hög åt det hållet, som allt på gatan.
 */
export interface Vagg { a: P2; b: P2; slag: 'hus' | 'hack' | 'mur' | 'staket' | 'halm' | 'grans' | 'racke'; tjock?: number; y0?: number; y1?: number }
export interface Stolpe {
  x: number; z: number; r: number; slag: 'trad' | 'lykta' | 'sten' | 'bil' | 'buske' | 'annat' | 'skylt'; y0?: number; y1?: number
  /** Vad en skylt visar. Saknas det räknar bilden ut det ur platsen: Sigges, en strax före ett stort hopp, eller genvägens. */
  skylt?: 'genvag' | 'sigge' | 'hopp'
}
/** Lös sak som flyger iväg när man kör på den. */
export interface Losdel { id: number; x: number; z: number; rikt: number; slag: 'kon' | 'kartong' | 'boll' | 'sopkarl' | 'snogubbe'; bara?: Lage; /** Höjden där den står, när platsen har två våningar. */ y?: number }
/** `slag`: `plywood` är den lilla på två bockar, `stor` den långa med räcken som man tar sats på. Saknas det är den liten. */
export interface Ramp {
  x: number; z: number; rikt: number; bredd: number; langd: number; hojd: number; slag?: 'plywood' | 'stor'
  /** Kanten kastar upp karten så många gånger mer än lutningen ger. Saknas det: bara lutningen. */
  skjuts?: number
}
/** `s` och `sida` = platsen längs banan, när den är känd. Behövs där banan korsar sig själv: läget ensamt räcker inte för att veta vilken väg det är. */
export interface Turboplatta { x: number; z: number; rikt: number; bredd: number; langd: number; s?: number; sida?: number }
export interface Paketplats { id: number; x: number; z: number; s?: number; sida?: number }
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
  id: BanId
  regler: Banregler
  /** Tunnlar och broar. Tom på gatan. */
  dack: readonly Dack[]
  /** Delningar av vägen, i ordning. */
  delningar: readonly Delning[]
  /** Stora hopp över en väg, i ordning. Tom på gatan: hennes ramper är bara ramper. */
  hopp: readonly Hopp[]
  /** Datorförarnas genväg, om banan har någon. */
  genvag: Genvag | null
  /**
   * Går banan över, under eller tätt förbi sig själv? Då säger läget i plan inte var på banan man är: allt som vet sin sträcka skickar med den, och det
   * som rör sig på en våning märks inte på den andra. Falskt på gatan, som räknas precis som förut.
   */
  korsar: boolean
  /** Där Sigge sitter när en fri körning börjar, meter från mållinjen. null = han finns inte på banan. */
  siggefri: number | null
  langd: number
  punkter: readonly Banpunkt[]
  /** Så långt från mittlinjen ligger asfaltens kant som mest, meter. Ur den räknas vem som är kvar på vägen. */
  bredast: number
  /** Startrutor, den första längst fram. */
  start: readonly { x: number; z: number; rikt: number; s?: number }[]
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
  /**
   * Närmaste stället på banan. Skicka alltid med `gissning` när platsen är känd: på en bana som korsar sig själv är det den som håller isär vägarna.
   * `y` hjälper till när ingen gissning finns.
   */
  narmast(x: number, z: number, gissning?: number, ut?: Narmast, y?: number): Narmast
  /** Punkt på banan: sträcka och förskjutning åt höger. Skicka med `ut` för att slippa ett nytt objekt per anrop. */
  punkt(s: number, sida?: number, ut?: { x: number; z: number; rikt: number }): { x: number; z: number; rikt: number }
  /** `y` = höjden hos den som frågar, se `hojd`. */
  underlag(x: number, z: number, y?: number): Underlag
  /** Markens höjd, utan ramper. Utan `y` den översta ytan. Med `y` (höjden hos den som frågar) tunnelns golv för den som är nere i en tunnel. */
  hojd(x: number, z: number, y?: number): number
  /** Takets undersida rakt ovanför den som är på höjden `y`. Oändligt under bar himmel. */
  tak(x: number, z: number, y: number): number
  /** Banans egen höjd vid sträckan `s`, i mitten: tunnelns golv, rampen, bågen genom luften i ett stort hopp, annars marken. */
  profil(s: number): number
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
  /** Platsen längs banan, på en bana som korsar sig själv. */
  s?: number
  sida?: number
}
export interface LosdelLage { id: number; x: number; y: number; z: number; rx: number; ry: number; rz: number; hel: boolean }

/** Sigge, katten på nr 12. Han går att köra förbi men aldrig på. */
export interface SiggeLage {
  x: number
  z: number
  /** Marken under honom, på en bana som korsar sig själv. Saknas den är det marken i (x, z). */
  y?: number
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
  /** Saknas den är det gatan. */
  bana?: BanId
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
export interface Spoke { /** Saknas den är det gatan. */ bana?: BanId; tid: number; forare: ForarId; arstid: Lage; data: number[] /* x, y, z, rikt per läge */ }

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
