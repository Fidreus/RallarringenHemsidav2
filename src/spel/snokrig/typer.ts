/**
 * Avtalet mellan snöbollskrigets delar. Reglerna räknar, bilden, ljudet och rutorna läser. Se docs/SNOKRIG.md.
 *
 * Världens koordinater i meter: x öster, z söder. Riktning 0 = mot +z, växer mot +x: framåt = (sin r, cos r). Det är samma som figurernas rotation.y.
 * (Gokarten räknar åt andra hållet.) Höger om den som tittar åt r är (-cos r, sin r).
 * `y` i reglerna är alltid höjden över marken just där, inte höjden i världen. Bilden lägger till marken med `yta` i bild/yta.ts.
 *
 * På sommaren (arstid 'dag') är det samma regler men vattenballonger i stället för snöbollar och halmbalar i stället för snömurar. Orden står i ord.ts.
 */
import type { Lage } from '../../varld/typer'

export type P2 = readonly [x: number, z: number]
/** 0 = röda, 1 = blå. Spelaren är alltid med i röda laget och har id 0. */
export type LagId = 0 | 1

/** Ett regelsteg, sekunder. */
export const STEG = 1 / 60
export const MATCHTID = 180 //     sekunder
export const FORLANGNING = 30 //   står det lika vinner nästa poäng. Så länge som mest, sedan är det oavgjort
export const NEDRAKNING = 3
export const MEST_BOLLAR = 6 //    så många bär man
export const MEST_SNO = 3 //       så många träffar och man är nersnöad
export const TRAFFPOANG = 1
export const FLAGGPOANG = 5
/** Spelarna per lag. Lag 0 är id 0 till 3, lag 1 är id 4 till 7. */
export const LAGSTORLEK = 4

/** Måtten som både reglerna och bilden håller sig till, meter. */
export const MATT = {
  /** Kroppen när man går runt saker, och när en boll träffar. */
  radie: 0.28,
  /** Kroppens högsta punkt, stående och hukande. */
  hojd: 1.75, hukad: 1.05,
  /** Bollens radie: snöboll och vattenballong. */
  boll: { jul: 0.07, dag: 0.085 },
  /** Där bollen lämnar handen: framåt, åt höger och upp, stående. Hukande kastar ingen: den som börjar kasta reser sig. */
  hand: { fram: 0.25, hoger: 0.3, upp: 1.62 }
} as const

export type Svarighet = 'lugn' | 'lagom' | 'vild'
/** Figurerna man kan välja på. Påhittade, lika bra allihop: bara utseendet skiljer. */
export type FigurId = 'tofsen' | 'luvan' | 'flatan' | 'rutan'
export const FIGURER: Record<FigurId, { namn: string; /** Kort, till menyn. */ text: string }> = {
  tofsen: { namn: 'Tofsen', text: 'Stor tofs, stora kast' },
  luvan: { namn: 'Luvan', text: 'Har alltid luvan uppe' },
  flatan: { namn: 'Flätan', text: 'Springer först över fältet' },
  rutan: { namn: 'Rutan', text: 'Rutig halsduk, säker hand' }
}

// --- Slagfältet --------------------------------------------------------------------------------------

export interface Bas {
  lag: LagId
  /** Fortets mitt. Muren står i en båge framför, mot motståndarna. */
  x: number; z: number
  /** Åt motståndarna till. */
  rikt: number
  /** Flaggstången. */
  flagga: P2
  /** Bordet med varm choklad (på sommaren saft och handdukar). Den som är nersnöad blir varm inom `varmradie` från det. */
  varm: P2
  varmradie: number
  /** Här står de fyra när matchen börjar. */
  platser: readonly P2[]
}

/**
 * En bit av en mur: ett snöblock, en halmbal eller en del av en driva. Bitarna finns hela matchen. Hur hela de är står i `Match.liv`, 0 till 1,
 * och 0 = borta. En boll mot en bit tar av dess liv, och den som lagar ger tillbaka det. En bit kan bara finnas om den under (`under`) finns:
 * rasar den rasar de ovanpå också.
 */
export interface Bit {
  id: number
  slag: 'block' | 'bal' | 'driva'
  /** Vilken mur den hör till, plats i `Falt.murar`. */
  mur: number
  rad: number
  /** Mitten: x, z och höjden över marken. `rikt` = bitens framsida. */
  x: number; z: number; y: number; rikt: number
  /** Bredd, höjd och djup. */
  b: number; h: number; d: number
  /** Id på bitarna den vilar på. Tom = står på marken. */
  under: readonly number[]
}
export interface Mur {
  slag: 'fort' | 'skydd' | 'driva'
  /** Lagets eget fort, eller null för det som står mitt på fältet. */
  lag: LagId | null
  x: number; z: number; rikt: number
  /** Drivorna som Johnny lämnar: vilket besök (0, 1 ...) den kommer med. Fram till dess är livet 0. */
  besok: number | null
}
/** Det som står i vägen på riktigt: granen, björkarna, renarna. Allt är runt. Bollar stannar mot det, och ingen går igenom det. */
export interface Hinder { x: number; z: number; r: number; h: number; slag: 'trad' | 'gran' | 'annat' }

export interface Falt {
  arstid: Lage
  nyar: boolean
  /** Mitt emellan forten, riktningen från rött till blått, och avståndet mellan dem. */
  mitt: P2; rikt: number; langd: number
  /** Hit får man gå. Hörnen i följd, utåtbuktande yta. Bollar får flyga utanför. */
  grans: readonly P2[]
  baser: readonly [Bas, Bas]
  murar: readonly Mur[]
  bitar: readonly Bit[]
  hinder: readonly Hinder[]
  /** Johnnys väg: längs gatan öster om fältet och in till platsen där drivan läggs. Reglerna kör den, bilden ritar den bara. */
  lastarvag: readonly P2[]
  /** Samma väg för varje besök: in till drivan, och ut därifrån när han backat tillbaka till gatan. Det är bakaxelns mitt som följer den. */
  lastarvagar: readonly { in_: readonly P2[]; ut: readonly P2[] }[]
}

// --- Matchen ------------------------------------------------------------------------------------------

export interface Matchval {
  arstid: Lage
  nyar: boolean
  svarighet: Svarighet
  figur: FigurId
  /** Siktet dras lite mot den man siktar nära. Alltid på med tummarna, annars ett val. */
  siktstod: boolean
  fro: number
}

/** Det spelaren vill just nu. Läses av varje steg. */
export interface Styrning {
  /** Gå åt höger (+) eller vänster (-) och framåt (+) eller bakåt (-) sett längs siktet. Längden är högst 1. */
  gaX: number; gaZ: number
  /** Siktet: riktningen i världen, och vinkeln uppåt i radianer. */
  rikt: number; lut: number
  /** Hålls inne: armen går bakåt och kastet blir längre. Släpps: bollen går iväg. */
  kasta: boolean
  /** Ducka bakom muren. */
  huk: boolean
  /** Hålls inne: huka och krama nya snöbollar. Har man redan sex och en trasig mur inom räckhåll lagas den i stället. */
  gor: boolean
}
export const STILLA: Styrning = { gaX: 0, gaZ: 0, rikt: 0, lut: 0, kasta: false, huk: false, gor: false }

export interface Spelare {
  readonly id: number
  readonly lag: LagId
  readonly manniska: boolean
  readonly figur: FigurId
  x: number; z: number; vx: number; vz: number
  /** Dit siktet pekar, och kroppen vänder sig mjukt dit. `lut` = uppåt. */
  rikt: number; lut: number
  /** Så mycket hen hukar, 0 till 1. Går mjukt mellan lägena. */
  huk: number
  bollar: number
  /** Träffar som sitter kvar, 0 till MEST_SNO. */
  sno: number
  /** Måste hem och värma sig: går långsammare, kan inte kasta eller ta flaggan, och kan inte träffas. */
  nersnoad: boolean
  /** Hur varm den nersnöade hunnit bli hemma, 0 till 1. Större än 0 = står vid bordet och dricker. */
  varm: number
  /** Hur långt armen är dragen, 0 till 1. 0 = håller inte i något kast. */
  spann: number
  /** Kramar en snöboll eller lagar en bit mur just nu, och hur långt den kommit, 0 till 1. */
  gor: 'boll' | 'mur' | null
  gorAndel: number
  /** Bär den här lagets flagga. */
  bar: LagId | null
  /** Sekunder kvar som hen inte kan träffas: i början, och efter att ha blivit varm. */
  fredad: number
  /** När det senast hände (Match.tid), för rörelserna. -99 = inte än. `traffVinkel` = varifrån bollen kom, riktning i världen. */
  kastade: number; traffades: number; traffVinkel: number
  /** Det hen gjort i matchen. `poang` = egna träffar och flaggor. */
  kast: number; traffar: number; flaggor: number; lagat: number; poang: number
}

export interface Boll {
  readonly id: number
  /** Vem som kastade. */
  readonly av: number
  x: number; y: number; z: number; vx: number; vy: number; vz: number
  /** Sekunder i luften. */
  alder: number
}

export interface Flagga {
  readonly lag: LagId
  /** Där den är. Bärs den följer den med. */
  x: number; z: number
  hemma: boolean
  /** Vem som bär den. */
  bars: number | null
  /** Ligger på marken: sekunder tills den går hem av sig själv. 0 = ligger inte. */
  ligger: number
}

/** Sigge, som strosar ut och sätter sig mitt på slagfältet. Han kan inte träffas, och ingen går in i honom. Fälten är som en `Rorelse` i varld/liv/typer.ts. */
export interface SiggeLage { x: number; z: number; vx: number; vz: number; rikt: number; fart: number; svang: number; hallning: 'sta' | 'ga' | 'sitt'; blick: [number, number]; ute: boolean }
/** Ingen boll kommer närmare Sigge än så. Den spricker i luften. */
export const SIGGERING = 0.75

/** Johnny och hjullastaren. `fart` är negativ när han backar. `blad` 1 = plogbladet nere. */
export interface LastarLage { ute: boolean; x: number; z: number; rikt: number; fart: number; blad: number; besok: number }

/** Bågen dit en boll skulle gå om den släpptes nu. Samma räkning som bollen själv får. */
export interface Siktbana {
  /** x, y, z efter varandra. */
  punkter: Float32Array
  antal: number
  mal: { x: number; y: number; z: number; slag: 'mark' | 'mur' | 'hinder' | 'spelare' }
}

export type Handelse =
  | { typ: 'nedrakning'; kvar: number }
  | { typ: 'start' }
  /** Hela sekunder kvar: 60, 30 och 10 till 1. */
  | { typ: 'klocka'; kvar: number }
  | { typ: 'forlangning' }
  | { typ: 'slut'; vinnare: LagId | null }
  | { typ: 'kast'; av: number; x: number; y: number; z: number; kraft: number }
  /** Ville kasta men har inga bollar. */
  | { typ: 'tom'; av: number }
  /** En boll tog på någon. `nersnoad` = det var den tredje. */
  | { typ: 'traff'; av: number; pa: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; nersnoad: boolean }
  /** `rasade` = id på de bitar som försvann av den. */
  | { typ: 'murtraff'; av: number; bit: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; rasade: readonly number[] }
  | { typ: 'miss'; av: number; mot: 'mark' | 'hinder' | 'sigge' | 'medspelare' | 'fredad'; x: number; y: number; z: number; vx: number; vy: number; vz: number }
  | { typ: 'gjord'; av: number; antal: number }
  | { typ: 'lagad'; av: number; bit: number }
  | { typ: 'flaggtagen'; av: number; lag: LagId }
  | { typ: 'flaggtappad'; av: number; lag: LagId; x: number; z: number }
  /** Flaggan är tillbaka på sin stång. `av` = medspelaren som tog hem den, null = den gick hem av sig själv. */
  | { typ: 'flagghemma'; lag: LagId; av: number | null }
  /** `av` har burit hem motståndarnas flagga `lag`: fem poäng. */
  | { typ: 'flaggpoang'; av: number; lag: LagId }
  /** Är varm igen och kan vara med. */
  | { typ: 'varm'; av: number }
  | { typ: 'sigge'; gor: 'kommer' | 'satter sig' | 'gar' }
  | { typ: 'lastare'; gor: 'kommer' | 'lagger' | 'gar'; besok: number }

/** En match, som reglerna ger den. Allt går att läsa när som helst och ändras bara i `steg`. */
export interface Match {
  readonly val: Matchval
  readonly falt: Falt
  fas: 'nedrakning' | 'match' | 'forlangning' | 'slut'
  /** Sekunder sedan start, negativt i nedräkningen. Går vidare efter slutet, så att de kan jubla. */
  tid: number
  /** Sekunder kvar på klockan. */
  kvar: number
  /** Lagens poäng: röda, blå. */
  poang: [number, number]
  vinnare: LagId | null
  readonly spelare: readonly Spelare[]
  /** De som är i luften. */
  readonly bollar: readonly Boll[]
  readonly flaggor: readonly [Flagga, Flagga]
  /** Hur hel varje bit är, 0 till 1, i samma ordning som `falt.bitar`. */
  readonly liv: Float32Array
  readonly sigge: SiggeLage
  readonly lastare: LastarLage
  /** Går ett STEG. Den som inte finns med i `styrningar` styrs av datorn, också spelaren. */
  steg(styrningar: Partial<Record<number, Styrning>>): void
  /** Det som hänt sedan förra frågan. Läses en gång per bild och delas ut till bilden, ljudet och rutorna. */
  handelser(): readonly Handelse[]
  /** Bågen för den som håller i ett kast, annars null. Samma föremål varje gång. */
  siktbana(id: number): Siktbana | null
  /** Det som `gor` skulle göra just nu, för knappen: krama bollar, laga muren eller inget. */
  kanGora(id: number): 'boll' | 'mur' | null
}

/** Vad en del av bilden lämnar ut så att index.ts kan driva den. */
export interface Bilddel {
  /** `alfa` = hur långt mellan förra och nästa regelsteg vi är, 0..1. Lägen dras bakåt: x - vx * (1 - alfa) * STEG. */
  uppdatera(m: Match, handelser: readonly Handelse[], dt: number, alfa: number): void
  kasta(): void
}
