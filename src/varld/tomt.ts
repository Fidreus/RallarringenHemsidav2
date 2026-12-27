/**
 * Tomten vid nr 66 och gatan utanför, uppmätt i ett foto som räknats om till markplanet. Husram (se plats.ts), meter.
 * Marken är plan (y = 0). Gatan går längs X-axeln här: Z = 7,0 är asfaltkanten mot nr 66.
 */
export type Rekt = { x0: number; x1: number; z0: number; z1: number }

export const GATA = { z0: 7.0, z1: 12.4, mitt: 9.7 } //     asfalt, ingen kantsten. På andra sidan börjar den armerade remsan runt den gröna triangeln (gatukant.ts).
export const UPPFART: Rekt = { x0: -6.2, x1: -0.1, z0: 0, z1: 7.0 } //     marksten i grå blandning (tre storlekar, halvförband)
/** Uppfartens kant mot planteringen vid nr 68, från huset till gatan. Uppfarten vidgas utåt, och slipersen följer kanten. */
export const UPPFART_KANT = [[-6.2, -0.62], [-6.3, -0.2], [-7.0, 2.45], [-7.6, 4.8], [-7.6, 7.0]] as const
export const FRAMFOR: Rekt = { x0: -0.1, x1: 5.8, z0: 2.72, z1: 7.0 } //   samma marksten: gång till entrén
export const UTEPLATS: Rekt = { x0: 4.23, x1: 10.8, z0: 0, z1: 2.7 } //    samma marksten, rundat hörn vid (10.8, 2.7)
export const GRUS_VAGG: Rekt = { x0: 0, x1: 4.23, z0: 2.72, z1: 3.15 } //  smal grusremsa med ljusa stenar mot utbyggnaden
export const RABATT: Rekt = { x0: -0.15, x1: 3.85, z0: 4.3, z1: 6.5 } //     grus, kantad av små stående marksten i båge mot huset
export const MURAR: Rekt[] = [
  { x0: -0.15, x1: 3.85, z0: 6.66, z1: 6.88 }, //                          framför rabatten. Höjd 0,3 (två skift + täcksten), grå betongblock
  { x0: 5.85, x1: 13.4, z0: 6.5, z1: 6.72 } //                             framför gräsmattan. Första 0,44 m är en stolpe, 0,4 hög
]
export const MURHOJD = 0.3
export const GRAS: Rekt[] = [
  { x0: 5.9, x1: 13.3, z0: 2.7, z1: 6.45 },
  { x0: 10.8, x1: 13.3, z0: -11, z1: 2.7 }
]
export const HACK: Rekt & { h: number } = { x0: 13.3, x1: 14.7, z0: -41.5, z1: 6.3, h: 1.7 } // klippt häck mot nr 64
export const KLOTBUSKE = { x: 0.77, z: 5.75, r: 1.2, h: 1.46 }
export const STENBUMLINGAR = [{ x: 9.2, z: 5.25, r: 0.5, h: 0.42 }, { x: 11.55, z: 5.15, r: 0.44, h: 0.34 }]
export const BRUNNAR = [{ x: 0.93, z: 4.11, r: 0.22 }, { x: 1.59, z: 4.23, r: 0.22 }]
export const VENTIL = { x: -0.15, z: 7.5, r: 0.09 } //      litet lock i asfalten
export const ELSKAP = { x: 3.7, z: 6.2, h: 0.5 } //         litet mörkblått skåp/låda i rabatten
export const SOPKARL = [{ x: -7.25, z: 5.75 }, { x: -7.4, z: 6.5 }] // två svarta kärl på stenen
export const PLANTERING_68: Rekt = { x0: -9.5, x1: -7.0, z0: -2, z1: 7 } // buskar mot nr 68, ungefärlig ruta. Kanten mot uppfarten är UPPFART_KANT
export const TRADGARDSLAMPA = { x: 11.03, z: 4.05, h: 1.1 } // foten, uppmätt i fotot
export const UTEBORD = { x: 8.02, z: 0.72, h: 0.72, r: 0.3 }
export const STOLAR = [{ x: 7.2, z: 0.98, rot: 0.42 }, { x: 8.98, z: 0.95, rot: -0.2 }]
/** Låg avsats framför entrédörren: hörnen i husramen, 8 cm hög. */
export const STEG = { h: 0.08, horn: [[4.23, 0.01], [6.08, 0.01], [6.08, 0.98], [5.52, 1.5], [4.23, 1.5]] as [number, number][] }
export const GATLYKTA = { x: 17.2, z: 6.9, h: 6 } //        ljusgrå stolpe
/** Bilplatser: mittpunkt, nosen mot gatan (+Z). */
export const BILAR = {
  model3: { x: -4.75, z: 2.9 },
  modelY: { x: -1.55, z: 3.35 }
}
export const TRIANGEL = [[-0.03, 17.06], [45.83, 50.09], [55.09, 37.18], [48.14, 32.18], [48.22, 13.6], [1.64, 13.6], [-0.43, 14.53]] as const // grön yta mitt emot

/**
 * Grannhusen i husramen. Nr 64 är samma hus spegelvänt: X64 = spegel - X66 (utbyggnaden längst norrut, garage i norr).
 * Nr 68 har samma mått men är vridet, med carport i stället för garage.
 */
export const HUS64 = { spegel: 28.0, garage: [[31.69, -13.08], [31.72, -0.3], [28.77, -0.3], [28.76, -11.15], [27.33, -11.15], [27.33, -13.08]] } as const
export const HUS68 = {
  kontur: [[-14.97, 1.09], [-19.91, -2.14], [-21.95, -3.47], [-20.81, -5.21], [-23.04, -6.66], [-16.66, -16.48], [-7.17, -10.3], [-7.66, -9.55], [-13.15, -1.08], [-13.56, -0.47], [-13.84, -0.65]],
  entre: [-19.91, -2.14],
  carport: [[-4.93, -7.78], [-10.44, 0.69], [-13.15, -1.08], [-7.66, -9.55]]
} as const
