/**
 * Livet på gatan: katterna på 12, Vegas på 66, nissarna och tomten, V70:n och lådcykeln på 62, hjullastaren från 64 som plogar gatan,
 * han på 7 som skottar allt på vintern och blåser löv på sommaren, en man med stråhatt som ibland tar sitt kaffe framför 66 på sommaren, och andra bilar som kör förbi.
 * Figurerna (djur, nissar, fordon, manniska) vet hur de ser ut och rör sig. Regin (regi.ts) vet var de är och vad de vill, utan three.
 * index.ts sätter ihop dem till en del av världen.
 */
import type { Object3D } from 'three/webgpu'
import type { Del, Sammanhang } from '../typer'
import type { Hang } from './nissar/hang'

/** Hur kroppen hålls. Övergången mellan två hållningar sköter figuren själv, mjukt. */
export type Hallning = 'ga' | 'spring' | 'sta' | 'sitt' | 'ligg' | 'tvatta' | 'stracka' | 'spana' | 'smyg' | 'anteckna' | 'vinka'
  // Människor: skottar framför sig, skottar ner från ett tak, dricker kaffe stående, sitter på cykeln, sitter i en förarhytt, klättrar på stege
  | 'skotta' | 'skottatak' | 'fika' | 'cykla' | 'kora' | 'klattra'
  // Han på 7 när det inte är snö: blåser löv med röret i höger hand, gående eller stående, på marken och på taket
  | 'blas'
  // Barnet på 12 på sommaren: skjuter gräsklipparen framför sig, med händerna på styret (klippning/)
  | 'klipp'
  // Han framför 66 på sommaren: sitter bekvämt i stolen med kaffe och cigarr, och reser sig ur den. Se `stol`
  | 'njut'
  // Nissar: hoppar upp och hänger i fönsterblecket för att kunna titta in
  | 'hanga'
  // Nissar på nyår: tänder något i snön, hukar sig med händerna för öronen, hoppar av glädje, skakar av sig snö
  | 'tanda' | 'huka' | 'jubla' | 'skaka'
  // Harar och rådjur: huvudet nere i gräset (eller snön), äter. Med fart går de sakta framåt under tiden (vilt/)
  | 'beta'

/** Vad regin ber om, varje bild. */
export interface Rorelse {
  /** Meter per sekund framåt. Benens takt följer farten, så att fötterna inte glider. */
  fart: number
  /** Radianer per sekund, positivt åt vänster. Kroppen och svansen böjer sig in i kurvan. */
  svang: number
  hallning: Hallning
  /** Vart den tittar, från kroppens riktning: [åt vänster, uppåt] i radianer. */
  blick: [number, number]
  /** Hur fort arbetet går, 1 = vanligt. Grannen på 7 skottar i ungefär 2. Benens takt följer fortfarande bara farten. */
  takt?: number
  /** Bara 'spana', och bara nissar: fönstret sitter för högt, så den hoppar så här många meter då och då för att se in. */
  hopp?: number
  /** Bara nissar på nyår: det den bär i höger hand, och hur mycket snö den har på sig, 0 till 1. */
  bar?: 'raket' | 'smallare'
  sno?: number
  /** Bara 'tanda': dit högerhanden ska, i världen. */
  hand?: readonly [x: number, y: number, z: number] | null
  /** Bara 'hanga': underkantens höjd över marken, avståndet till väggen och hur långt i rörelsen den har kommit. Regin för klockan. */
  fonster?: Hang
  /** Bara 'blas': dit röret pekar från kroppens riktning, radianer åt vänster. Regin sveper det fram och tillbaka, se blas.ts. */
  svep?: number
  /** Bara 'njut': nere = 0 när han står framför stolen, 1 när han sitter. Regin flyttar honom lika långt som fötterna behöver för att stå still (STEGET i kaffestund.ts). upp = han tar koppen, för han ska snart resa sig. kopp = där koppen står på bordet, meter från stolens mitt: [åt vänster, uppåt, framåt]. */
  stol?: { nere: number; upp: boolean; kopp: readonly [number, number, number] }
  /**
   * På taket och stegen: lutning = takets fall framåt i radianer (stegens lutning från lodlinjen), kant = meter framåt till takfoten, fall = meter ner från takfoten till marken.
   * gir = åt vilket håll taket faller, som yaw i världen, för den som går åt ett annat håll än nerför. Finns den gäller lutningen ditåt.
   */
  tak?: { lutning: number; kant?: number; fall?: number; gir?: number }
}

/** Ett djur eller en människa. Origo på marken mellan fötterna (sittande: under sätet), +z framåt, meter. Regin flyttar och vrider `grupp`. */
export interface Figur {
  grupp: Object3D
  /** `avstand` = meter till kameran: långt bort räcker en enklare form. */
  uppdatera(dt: number, r: Readonly<Rorelse>, avstand: number): void
  /** Den har varit gömd och syns igen: det den höll på med då ska inte hänga kvar. */
  borjaOm?(): void
  /** En bils strålkastare träffar den: styrkan 0 till 1, och riktningen mot lyktorna i världen. */
  lys?(styrka: number, x: number, y: number, z: number): void
  /** Bygger kläderna för den andra årstiden i förväg. */
  forbered?(): Promise<void>
  kasta(): void
}
export type Skapa = (ctx: Sammanhang) => Figur | Promise<Figur>

/** Vad regin ber ett fordon om, varje bild. */
export interface Korning {
  /** Meter per sekund, negativt bakåt. Hjulen rullar efter den. */
  fart: number
  /** Framhjulens vinkel i radianer, positivt åt vänster. På ett midjestyrt fordon: hela ledvinkeln. */
  styr: number
  broms: boolean
  blinkers: -1 | 0 | 1
  /** Strålkastarna, 0 till 1. Följer uNatt i världen, men en parkerad bil är släckt. */
  ljus: number
  /** Lastarens plog: 0 = lyft, 1 = nere i snön. Lådcykeln: trampornas fart sköts av `fart`. */
  blad?: number
  /** Vikplogens vingar, vänster och höger, i radianer: minus = ytteränden bakåt (V-form), plus = framåt (som en skopa). */
  vingar?: [number, number]
  /** Marken under redskapet mot den mark som hjulen står på: meter i mitten, och meter per meter åt vänster. Plogen flyter efter den när den är nere. */
  under?: [number, number]
}
/** Bil, hjullastare eller lådcykel. Origo på marken mitt under fordonet, +z framåt. */
export interface Fordon {
  grupp: Object3D
  /**
   * Längd, bredd, hjulbas och höjd i meter. `fram` = från origo till framaxeln.
   * `midja` = från framaxeln bakåt till ledpunkten på ett midjestyrt fordon. `redskap` = det som sitter längst fram och är bredare än resten, och hur långt bakåt det räcker.
   */
  matt: { langd: number; bredd: number; hjulbas: number; hojd: number; fram: number; midja?: number; redskap?: { bredd: number; bak: number } }
  /** Här sitter föraren: lägg en människa med hållningen 'kora' eller 'cykla' i den. null = rutorna är för mörka för att någon ska synas. */
  sate: Object3D | null
  uppdatera(dt: number, k: Readonly<Korning>, avstand: number): void
  kasta(): void
}

/** Många lika, ett ritanrop per slag. */
export interface Flock {
  grupp: Object3D
  /** Ställer nummer i. y är markens (snöns) höjd, yaw 0 = mot +z och växer åt +x. `syns` = false gömmer den. */
  satt(i: number, x: number, y: number, z: number, yaw: number, r: Readonly<Rorelse>, syns: boolean): void
  uppdatera(dt: number, tid: number): void
  kasta(): void
}

/** Tomten med släde och renar. Bestämmer själv när och var den flyger. */
export interface Tomte {
  grupp: Object3D
  /** `foljd` = kameran följer den, så den behöver inte väja. */
  uppdatera(dt: number, tid: number, kamera: { x: number; y: number; z: number }, foljd?: boolean): void
  /** Var släden är, och om den syns just nu. */
  plats: { x: number; y: number; z: number; yaw: number; flyger: boolean }
  /** Börjar en ny runda nu, om ingen pågår. */
  kom(): void
  kasta(): void
}

/** Den som ses bäst från ett visst håll: riktningen till kameran i världen (yaw), hur brant den minst måste titta ner därifrån, `bort` meter bort, för att se över det som står eller kör i vägen (radianer), och så högt över marken den måste vara i en punkt just nu för att ingen bil ska köra in i den. `fram` = så många meter framför den mitten av bilden ska ligga. */
export interface Blickfang { ut(): number; fram(): number; over(v: number, bort: number): number; golv(x: number, z: number): number }

/** Något som kameran kan följa. */
export interface Foljbar {
  id: 'sigge' | 'katt12' | 'vegas' | 'nisse' | 'tomte' | 'lastare' | 'skottare' | 'klippare' | 'v70' | 'ladcykel' | 'hare' | 'radjur' | 'firare' | 'himlen'
  namn: string
  /** Mitten av kroppen i världen, och dit den är vänd. Samma objekt varje gång, uppdateras varje bild. */
  readonly plats: { x: number; y: number; z: number; yaw: number }
  /** Ungefär hur hög den är, meter. */
  hojd: number
  /** Finns den i det här läget, och går den att se just nu? */
  finns(): boolean
  /** Vad den gör just nu, som en kort mening på vanlig svenska utan punkt: "Sigge har satt sig mitt på vägen". Visas bara i listan "Följ någon", aldrig medan kameran följer någon. */
  gor?(): string
  /** Hur kul det är att titta på den just nu, 0 till 1: en sovande katt 0,2, Sigge framför en bil som väntar 1. Vyn "Livet på gatan" väljer efter det. */
  intresse?(): number
  /** Mitt i något som man vill se slutet på: en nisse som hoppar upp i ett fönster ska få landa innan kameran åker vidare. */
  upptagen?(): boolean
  /** Står den vid ett fönster som den snart hoppar upp i: punkten där den kommer att hänga. Kameran ställer sig så att den syns där också. */
  vidFonster?(): Readonly<{ x: number; y: number; z: number }> | null
  /** Syns den bara från ett håll, som en katt innanför ett fönster: riktningen ut från väggen i radianer (yaw), annars null. Kameran ställer sig framför. */
  utat?(): number | null
  /** Barnet på 12, med huset bakom sig: kameran håller sig ute mot gatan, snett framför (klippning/vy.ts). */
  blickfang?: Blickfang
  /** Nissens bus på nyår, om den är mitt i ett: var det tänds, hur långt det har kommit och dit alla tittar (liv/nyar.ts). */
  buset?(): Readonly<import('./nyar').Bus> | null
}

export interface Liv extends Del {
  foljbara: readonly Foljbar[]
  tomte: Tomte | null
  /**
   * I ett lopp är gatan kartarnas: inga bilar, och djur och nissar håller sig vid sidan. Spelet flyttar Sigge själv. Går banan utanför gatan säger
   * `korridor` hur långt det är till dess kant, och då håller de sig borta därifrån också. Säg till igen när banan byts.
   * `triangeln`: spelet håller till på gräset i triangeln (snöbollskriget), så då göms också grannarnas fest på nyår, tills loppet är slut.
   */
  lopp(pagar: boolean, korridor?: import('./vagar').Korridor | null, o?: { triangeln?: boolean }): void
  /** Vem kameran följer just nu, eller null. Nissarna blir inte rädda för en kamera som följer en av dem. */
  foljer?(id: Foljbar['id'] | null): void
}
