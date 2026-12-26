/**
 * Hur haren ser ut: fältharen, som är stor och ranglig och ingen kanin. Ändra färgerna och pälsen här. Alla färger som i en bild (sRGB).
 * På vintern är ryggen och låren gråare och pälsen tjockare, annars är den sig lik: det är skogsharen som blir vit.
 */
import type { Lage } from '../../../typer'

export interface Drakt {
  /** Ryggen (med svarta hårspetsar), sidan, den rostiga flanken, bringan, nacken, rumpan och låret, buken. */
  rygg: string; sida: string; flank: string; bringa: string; nacke: string; lar: string; mage: string
  /** Pannan och nosryggen, kinden, det ljusa runt ögat, läpparna och hakan. */
  panna: string; kind: string; ring: string; haka: string
  /** Örats framkant och bakkant på utsidan, och insidan. Spetsen är svart. */
  ora: string; orabak: string; orainne: string
  framben: string; bakben: string; tass: string
  /** Så många gånger längre är pälsen än på sommaren. */
  pals: number
}

export const DRAKT: Record<Lage, Drakt> = {
  dag: {
    rygg: '#7a6d56', sida: '#84735b', flank: '#8c7354', bringa: '#82684c', nacke: '#89745a', lar: '#7b6f5b', mage: '#eee8dc',
    panna: '#796649', kind: '#8f7d62', ring: '#c9b792', haka: '#ddd3c1',
    ora: '#8c7250', orabak: '#c9b897', orainne: '#b79d82', framben: '#856e54', bakben: '#8a755b', tass: '#846f58', pals: 1
  },
  jul: {
    rygg: '#8a7c68', sida: '#a08d74', flank: '#b0906b', bringa: '#a58160', nacke: '#a88e6f', lar: '#8e877c', mage: '#f1eee8',
    panna: '#877660', kind: '#a89a84', ring: '#dbcfb8', haka: '#e9e3d9',
    ora: '#87775f', orabak: '#cfc4b0', orainne: '#b5a18c', framben: '#ad8e6c', bakben: '#aa9880', tass: '#a18c70', pals: 1.35
  }
}
export const SVART = '#15110d', VIT = '#f4f1ea', OGA = '#85562a', NOS = '#8a6a5e'

/** Pälsens längd på sommaren, meter. */
export const PALS = { rygg: 0.0115, mage: 0.016, bringa: 0.014, lar: 0.012, ben: 0.0044, tass: 0.0042, ansikte: 0.0038, nacke: 0.009, ora: 0.0022, svans: 0.02 }

/** Hararna skiljer sig lite åt: storleken, och tonen som färgen gångras med. */
export const SORT: readonly { skala: number; ton: readonly [number, number, number]; prick: number }[] = [
  { skala: 1, ton: [1, 1, 1], prick: 1 },
  { skala: 0.94, ton: [1.1, 1.04, 0.96], prick: 0.75 },
  { skala: 1.04, ton: [0.88, 0.9, 0.93], prick: 1.2 }
]
