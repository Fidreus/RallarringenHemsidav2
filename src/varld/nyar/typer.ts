/**
 * Nyår på gatan. Tablån (tabla.ts) vet vad som smäller, var och när, utan three. Alla andra går genom den:
 *   varld/nyar/   ritar det som finns i tabla.igang: raketer, stjärnor, rök och skenet över snön
 *   varld/liv/    nissarna och grannarna skjuter upp egna med tabla.skjut, och alla hör tabla.smallar
 *   app/          nedräkningen (tabla.kvar), knappen för tolvslaget (tabla.repris) och ljudet
 *   spel/gokart/  salut vid målgång (tabla.salut)
 * Tid i tablån är sekunder (tabla.tid), utom tolvslaget som följer riktiga klockan (klocka.ts).
 */
export type V3 = readonly [number, number, number]

/** Hur det ser ut när det smäller. */
export type Slag =
  | 'pion' //         rund boll av prickar
  | 'krysantemum' //  boll där varje stjärna drar en svans
  | 'palm' //         få tjocka grenar i guld som böjer sig ner
  | 'vide' //         guld som hänger kvar länge och rinner ner mot taken
  | 'ring' //         en ring på snedden, ofta med en pion i mitten (farg2)
  | 'knaster' //      vitt och guld som sprakar till en gång till på vägen ner
  | 'hjarta' //       platt hjärta. Nissarnas favorit
  | 'komet' //        bara en svans som slocknar högst upp, ingen smäll
  | 'fontan' //       sprutar gnistor från marken i `langd` sekunder. Smäller inte
  | 'smallare' //     liten blixt och en snöpuff där den ligger. Ingen färd: stig är stubinen
  | 'snopuff' //      som smällaren men i en driva: ett moln av snö, nästan ingen blixt

export type Fran = 'himlen' | 'folket' | 'nisse' | 'malet' | 'tolvslag'

export interface Skott {
  slag: Slag
  fran: Fran
  /** Där den tänds, i världen. */
  x: number; y: number; z: number
  /** Där den smäller. */
  mx: number; my: number; mz: number
  /** Sekunder från att den går iväg tills den smäller. */
  stig: number
  /** Egen bana för den som far iväg på sned: punkter [x, y, z, …] med lika lång tid emellan, från starten till smällen. */
  vag: readonly number[] | null
  /** Linjära färger, ungefär 0 till 1 i den starkaste kanalen. farg2 = mitten, spetsarna eller det som sprakar. */
  farg: V3
  farg2: V3
  /** Hur långt ut stjärnorna når, meter. */
  storlek: number
  /** Hur länge de lyser, sekunder. */
  langd: number
  /** Eget frö: samma skott ser likadant ut för alla. */
  fro: number
}
/** Ett skott som är på väg, smäller eller håller på att slockna. */
export interface Igang extends Skott {
  /** Växer med ett för varje skott, så att den som ritar eller låter känner igen ett nytt. 0 = platsen är ledig. */
  nr: number
  /** Tablåns tid när den går iväg. Smällen kommer vid start + stig, och slut är start + stig + langd. */
  start: number
}
/** En smäll som har hänt. Djur, folk, ljud och kamera läser dem. */
export interface Small {
  nr: number
  tid: number
  x: number; y: number; z: number
  slag: Slag
  fran: Fran
  farg: V3
  /** 0 till 1: en smällare 0,15, en stor bomb 1. */
  styrka: number
}
/**
 * vanlig      det smäller lite då och då
 * nedrakning  mindre än tio sekunder kvar: alla håller andan
 * tolvslag    det stora fyrverkeriet
 * efter       gott nytt år, det tunnas ut
 */
export type Skede = 'vanlig' | 'nedrakning' | 'tolvslag' | 'efter'
