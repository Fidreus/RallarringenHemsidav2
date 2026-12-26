/**
 * Harar, rådjur och fåglar på gatan. Figurerna för sig (hare/, radjur/, faglar/), och regin för hararna och rådjuren i regi.ts. Måtten och det som delarna delar står i matt.ts.
 * Hela mappen läses in för sig: går den sönder finns resten av livet kvar.
 */
export { skapaFaglar, type Faglar } from './faglar'
export { skapaHare } from './hare'
export { HARAR, HARE, RADJUR, RADJURET, type Omgivning, type Vild, type Viltfigur } from './matt'
export { skapaRadjur } from './radjur'
export { iOmradet, Viltregi } from './regi'
