/**
 * Var allt står: lyktor, staket, murar, stenar, brevlådor, skåp, skyltar, krukor och möbler, i världens koordinater. Ren räkning utan three,
 * så att även spelets regler kan läsa den (se hinder.ts). Det mesta kommer ur data/gata.json, resten är avläst i flygfotot och filmen och står här.
 */
import { franGatan } from '../../gatukant'
import { DAMM, GEMENSAMT, HUSA, KARTVAGAR, TOMTER, iVarlden, type Hex, type P2 } from '../data'

/** Gatlyktan vid nr 66 byggs i mark/prylar.ts. */
const LYKTA66: P2 = [-47.5, 12.1]
const nara = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1])

// --- Vägarna, för att veta åt vilket håll gatan ligger ---
const VAG = KARTVAGAR.filter((v) => ['residential', 'service', 'cycleway', 'path', 'footway'].includes(v.slag)).flatMap((v) => v.linje.slice(1).map((b, i) => ({ a: v.linje[i], b, gata: v.slag === 'residential' })))
/** Riktningen mot närmaste väg och avståndet till dess mitt. */
export function motGatan(x: number, z: number, baraGata = false): { d: number; n: P2 } {
  let d = 1e9, n: P2 = [0, 1]
  for (const { a, b, gata } of VAG) {
    if (baraGata && !gata) continue
    const ux = b[0] - a[0], uz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1))), px = a[0] + ux * t - x, pz = a[1] + uz * t - z, l = Math.hypot(px, pz)
    if (l < d && l > 0.05) { d = l; n = [px / l, pz / l] }
  }
  return { d, n }
}

// --- Lyktstolpar ---
export interface Lykta { x: number; z: number; /** Åt gatan. */ n: P2; h: number; slag: 'gata' | 'gard' }
/** Låga gårdslyktor på nr 2 till 6 och vid gångvägen öster om nr 26 (docs/HUSEN.md). */
const LAGA: P2[] = [[-84.1, 127.1], [-72, 136.1], [-61.6, 115.8], [79.67, -66.95]]
/** Avläsningen är säker på 0,7 m. Så här långt från gångvägen ska stolpen flyttas för att stå i dess kant och inte ute i den. Vid Rallarringen ställs de i kanten av verktyg/gata_kant.py. */
const INAT: Record<string, number> = { '-22.3': 0.3, '-39.8': 0.15 }
export const LYKTOR: Lykta[] = GEMENSAMT.lyktstolpar.filter((p) => nara(p, LYKTA66) > 2.5).map((p) => {
  const lag = LAGA.some((q) => nara(p, q) < 0.5), { d, n } = motGatan(p[0], p[1]), g = motGatan(p[0], p[1], true)
  const m = g.d < d + 3 ? g.n : n, u = INAT[p[0]] ?? 0
  return { x: p[0] - m[0] * u, z: p[1] - m[1] * u, n: m, h: lag ? 3 : 6, slag: lag ? 'gard' : 'gata' }
})

// --- Staket, plank och räcken ---
/** plank = stående täta brädor, liggande = liggande brädor, ranch = stolpar med liggande slanor, spjal = spjälor, prydnad = lågt med bågad överkant, racke = räcke med överliggare. */
export type Stil = 'plank' | 'liggande' | 'ranch' | 'spjal' | 'prydnad' | 'racke'
export interface Staketbit { nr: number; linje: P2[]; hojd: number; stil: Stil; farg: Hex; /** Slanor per fack. */ slanor?: number; stolpe?: Hex; plint?: boolean; /** Högre avslut i linjens början. */ avslut?: number }
const TRA: Record<number, Partial<Staketbit>> = {
  2: { stil: 'ranch', slanor: 2 }, 6: { stil: 'ranch', slanor: 2 }, 18: { stil: 'racke' }, 26: { stil: 'ranch', slanor: 2 }, 38: { stil: 'plank' }, 44: { stil: 'ranch', slanor: 3 }, 48: { stil: 'prydnad' }, 62: { stil: 'spjal' }
}
/** Det som slaget i datan inte säger: nr 1 har ett högre avslut mot uppfarten, nr 5 (foto), 10 och 12 har liggande brädor (filmen), nr 30 en springa under överliggaren. */
const EGET: Record<string, Partial<Staketbit>> = {
  '1:0': { avslut: 0.42 }, '5:0': { stil: 'liggande' }, '10:0': { stil: 'liggande' }, '12:0': { stil: 'liggande' }, '30:0': { stil: 'liggande' }, '48:0': { farg: '#868883' }, '48:1': { farg: '#868883' },
  '68:0': { stil: 'spjal', stolpe: '#2B2A2A', plint: true }, '68:1': { stil: 'spjal', stolpe: '#2B2A2A', plint: true }
}
export const STAKET: Staketbit[] = TOMTER.flatMap((t) => t.staket.map((s, i): Staketbit => ({
  nr: t.nr, linje: s.linje, hojd: s.hojd, farg: s.farg ?? '#8E8980', stil: 'plank', ...(s.slag === 'trä' ? TRA[t.nr] ?? { stil: 'ranch', slanor: 2 } : {}), ...EGET[`${t.nr}:${i}`]
})).filter((_, i) => t.staket[i].slag !== 'mur' || t.nr === 12)).concat(
  // Nr 6: det låga planket runt uteplatserna mot gångvägen och skärmväggen mellan dem saknas i datan (film f109, syns även i flygfotot 2025). Sist, så att numren ovan står kvar
  { nr: 6, linje: [[-44.4, 106], [-33.8, 112.4]], hojd: 1, stil: 'liggande', farg: '#8E8980' }, { nr: 6, linje: [[-39.6, 111.9], [-38.4, 109.9]], hojd: 1.6, stil: 'plank', farg: '#E4E2DA' }
)

// --- Murar och kantstenar ---
/** block = råhuggna betongblock som muren vid nr 66, natur = oregelbundna granitstenar, puts = slät putsad mur, kant = låg rad av stående sten, stapel = stödmur av staplade betongstenar med jord bakom (stodmur.ts). */
export interface Murbit { nr: number; linje: P2[]; hojd: number; bredd: number; stil: 'block' | 'natur' | 'puts' | 'kant' | 'stapel'; farg: Hex; tackt?: Hex; /** Blocklängd i meter. */ langd?: number }
const MURFARG: Record<number, { farg: Hex; tackt?: Hex }> = { 5: { farg: '#A9A59B' }, 7: { farg: '#9C978C' }, 46: { farg: '#A39E94' }, 52: { farg: '#A6A196' }, 54: { farg: '#77746E' }, 56: { farg: '#8B867F' }, 58: { farg: '#8E8A80' }, 60: { farg: '#928D84' }, 62: { farg: '#A0967F' }, 70: { farg: '#6E6D6B' }, 8: { farg: '#A7A297' }, 12: { farg: '#A8A49A' } }
const KANT = (h: number) => h <= 0.13
export const MURAR: Murbit[] = [
  // De decimeterhöga raderna av sten vid nr 10 och 14 syns inte i flygfotona, där går tomten rakt mot asfalten.
  ...TOMTER.flatMap((t) => t.murar.filter(() => t.nr !== 10 && t.nr !== 14).flatMap((m): Murbit[] => {
    const natur = m.slag === 'natursten' || t.nr === 54 || t.nr === 52, b = m.bredd ?? (KANT(m.hojd) ? 0.12 : 0.24), bas = { nr: t.nr, hojd: m.hojd, bredd: b, stil: KANT(m.hojd) && b < 0.3 ? 'kant' : natur ? 'natur' : 'block', ...(MURFARG[t.nr] ?? { farg: '#A09B91' }) } as const
    // Stödmuren runt hörnet är mörkare där den är som högst, av fukt och mossa
    if (m.slag === 'stapelsten') return [{ ...bas, stil: 'stapel', linje: m.linje, farg: m.hojd > 0.5 ? '#827F76' : '#98958E' }]
    if (t.nr === 5 && m.hojd === 0.5) return [{ ...bas, linje: m.linje, farg: '#77746F', tackt: '#B5B1A8' }]
    // Nr 62: dubbel mur med jord emellan
    if (b > 0.5) return [-1, 1].map((s) => ({ ...bas, bredd: 0.18, linje: m.linje.map((p): P2 => [p[0], p[1] + s * (b / 2 - 0.09)]) }))
    return [{ ...bas, linje: m.linje }]
  })),
  { nr: 46, linje: [[-1.3, -80], [2.7, -80.3]], hojd: 0.25, bredd: 0.2, stil: 'block', farg: '#8A857B' },
  { nr: 52, linje: [[-82.2, -124.6], [-80.6, -122.6], [-78.9, -121.6], [-70, -121.3], [-62.8, -120.9]], hojd: 0.4, bredd: 0.3, stil: 'natur', farg: '#A8A296' },
  { nr: 24, linje: [[38.7, -48.8], [38.7, -47.4], [39.7, -46.5], [41.2, -46.3]], hojd: 0.8, bredd: 0.2, stil: 'puts', farg: '#EEEEEA' },
  { nr: 64, linje: [...DAMM, DAMM[0]], hojd: 0.17, bredd: 0.28, stil: 'natur', farg: '#8A8578' }
]
/** Jorden i den dubbla muren vid nr 62. */
export const JORD62 = { a: [-56.8, -2.4] as P2, b: [-49.5, -2.3] as P2, bredd: 0.26, h: 0.28 }

// --- Stenblock ---
export interface Sten { x: number; z: number; /** Halva bredden. */ r: number; /** Höjd över mark. */ h: number; ton: number; platt?: boolean; /** Längdriktningen, annars slumpad. */ v?: number }
/** De två stora blocken på gräsytan i triangeln, uppmätta i filmen, och några mindre i vallen mot Kungsgårdsvägen: [x, z, radie, höjd, ljushet]. */
const ALLMANNA: [number, number, number, number, number, number][] = [[-33.5, -16.66, 0.86, 0.62, 1.3, -0.41], [-23.4, -16, 0.78, 0.72, 0.95, -0.7], [-100.6, 13.4, 0.42, 0.34, 1, 0.5], [-103.6, 34.2, 0.34, 0.3, 0.85, 1.9], [-101.9, 47.6, 0.5, 0.4, 1.1, -1.1], [-108.4, 6.1, 0.55, 0.46, 0.95, 2.4], [-107.3, 60.6, 0.4, 0.36, 1.05, 0.2]]
export const STENAR: Sten[] = [
  // Ett block i halvmetersklassen är ungefär 0,9 gånger så högt som det är brett över marken, resten ligger i jorden
  ...TOMTER.filter((t) => t.nr !== 66).flatMap((t) => t.stenar.map(([x, z, r], i): Sten => ({ x, z, r: t.nr === 62 ? r * 1.06 : r, h: r * (0.95 + 0.3 * ((i * 0.618) % 1)), ton: 0.8 + 0.45 * ((i * 0.381 + 0.2) % 1) }))),
  ...TOMTER.filter((t) => t.nr === 66).flatMap((t) => t.stenar.map(([x, z, r], i): Sten => ({ x, z, r, h: r * 0.8, ton: 0.85 + 0.1 * i }))),
  ...ALLMANNA.map(([x, z, r, h, ton, v]): Sten => ({ x, z, r, h, ton, v, platt: h < r * 0.75 }))
]

// --- Brevlådor ---
/** stolpe = låda med lutande lock på stolpe, pelare = fristående pelare med lucka, stor = bred låda på marken eller på kort stativ. */
export interface Brevlada { nr: number; x: number; z: number; stil: 'stolpe' | 'pelare' | 'stor'; farg: Hex; n: P2; bage?: boolean; h?: number }
const UTSEENDE: Record<number, Pick<Brevlada, 'stil' | 'farg'> & Partial<Brevlada>> = {
  7: { stil: 'stolpe', farg: '#BFC1BF' }, 8: { stil: 'pelare', farg: '#C4C6C4', bage: true, h: 1.1 }, 10: { stil: 'stolpe', farg: '#EDEDE9' }, 12: { stil: 'stolpe', farg: '#ECECE8' }, 18: { stil: 'stolpe', farg: '#D5D6D3' }, 24: { stil: 'stolpe', farg: '#D9DAD6' },
  26: { stil: 'stolpe', farg: '#DEDFDB' }, 48: { stil: 'pelare', farg: '#7A2B25', bage: true, h: 1.1 }, 50: { stil: 'pelare', farg: '#1F2022', h: 1 }, 56: { stil: 'stolpe', farg: '#E6E7E3' }, 58: { stil: 'stor', farg: '#2E4C78', h: 1.05 }, 60: { stil: 'stor', farg: '#2F6B52', h: 0.95 },
  62: { stil: 'stolpe', farg: '#D6D8D6' }, 68: { stil: 'stolpe', farg: '#DDDEDB' }, 70: { stil: 'pelare', farg: '#222325', h: 0.95 }
}
/** Husen vars brevlåda inte syns i underlaget: en vanlig låda där uppfarten möter gatan. Nr 30 är en ljus prick i flygfotot. Lägena är valda, utseendet är gissat. */
const RATTADE: Record<number, P2> = { 8: [-53.95, 75.6], 10: [-44.2, 57.6], 18: [-4.45, -9.1], 48: [-33.3, -77.75], 68: [-50.75, 51.3] }
const GISSADE: [number, number, number, Hex, ('stolpe' | 'pelare')?][] = [
  [1, -0.6, -32.15, '#ECECE8'], [3, 9.35, -52.3, '#26282A'], [5, -44.6, -46.85, '#D8D9D6'], [14, -27.2, 27.85, '#26282A'], [16, -12.8, 5.2, '#5A5E61'], [20, 7.75, -31.1, '#E4E5E1'], [22, 13.5, -39.25, '#26282A'], [28, 60, -89.9, '#ECECE8'], [30, 59.52, -97.85, '#ECECE8'],
  [32, 92.2, -118.1, '#7B2620'], [34, 96.25, -126.95, '#ECECE8'], [36, 62.95, -121.05, '#26282A'], [38, 52.4, -120.7, '#D8D9D6'], [40, 51.75, -111.55, '#26282A'], [42, 53.35, -91.5, '#ECECE8'], [44, 17.3, -81.65, '#5A5E61'], [46, -3.95, -79.75, '#ECECE8'], [52, -80.95, -100.15, '#26282A'], [54, -78.5, -86.4, '#D8D9D6']
]
export const BREVLADOR: Brevlada[] = [
  ...TOMTER.filter((t) => t.brevlada).map((t): Brevlada => { const [x, z] = franGatan(RATTADE[t.nr] ?? t.brevlada!, 0.3); return { nr: t.nr, x, z, n: motGatan(x, z, true).n, ...(UTSEENDE[t.nr] ?? { stil: 'stolpe', farg: '#D9DAD6' }) } }),
  ...GISSADE.map(([nr, u, v, farg, stil]): Brevlada => { const [x, z] = franGatan([u, v], 0.3); return { nr, x, z, farg, stil: stil ?? 'stolpe', n: motGatan(x, z, true).n } })
]

// --- Elskåp: ljusgrå, bredsidan mot gatan. Det vid nr 50 står i häcken, med framsidan strax utanför bladen ---
export interface Skap { x: number; z: number; n: P2; b: number; d: number; h: number }
export const SKAP: Skap[] = ([[-35.57, 41.96, 0.42, 0.36, 1.12], [-36.15, 42.95, 1.3, 0.32, 1.02], [-50.8, -20.3, 0.8, 0.3, 1.05], [-50.9, -74.85, 0.55, 0.26, 1.05]] as const).map(([u, v, b, d, h]) => { const [x, z] = franGatan([u, v], d / 2 + (v < -70 ? -0.07 : 0.05)); return { x, z, b, d, h, n: motGatan(x, z, true).n } })

// --- Skyltar ---
/** Gatunamnsskylten vid infarten. Ingen syns i underlaget (och på triangelns spets står det säkert ingen), så läget är valt. n = skyltens framsida. */
export const GATUSKYLTAR: { x: number; z: number; n: P2 }[] = [{ x: -109.6, z: 74.9, n: [-0.92, 0.39] }]
/** Bågarna med rostbrun platta på avsmalningens klackar och vid korsningen (foto 4). Vad som står på framsidan syns inte i något foto, så de är tomma. */
export const BAGAR: { x: number; z: number; n: P2 }[] = [{ x: -90.6, z: 78.3, n: [-1, 0] }, { x: -91.3, z: 86.45, n: [-1, 0] }, { x: -112.9, z: 76.2, n: [-0.9, 0.44] }]
/** Den vita tavlan vid infarten till nr 2 till 6. */
export const TAVLA = { a: [-99.5, 87.9] as P2, b: [-95.8, 87.9] as P2, h: 1, over: 0.45 }
export const FLAGGSTANG = { x: -78.6, z: 132.6, h: 11, ring: 1.9 }

// --- Uteplatser, krukor och cyklar ---
/**
 * Entrédörrar där en eller två krukor får plats: [nr, x, z, väggens normal, sidor (1 = åt husets X, 2 = andra sidan, 3 = båda), kruka].
 * På sida 1 ställer gata/jul lyktor och på sida 2 en tomtenisse, så där står inga krukor på de hus som har sådana.
 */
const DORRAR: [number, number, number, number, number, number, number][] = [
  [3, 4.15, -53.81, 0.87, 0.5, 2, 0], [7, -37.52, -35.66, -1, 0.08, 2, 1], [8, -48.36, 77.77, -0.86, -0.5, 2, 2], [14, -18.2, 27.1, -0.86, -0.51, 2, 3], [24, 42.63, -59.43, -0.06, -1, 3, 2], [28, 66.21, -83.71, -1, 0.07, 2, 0], [34, 102.64, -130.52, -1, 0.06, 2, 1],
  [40, 46.26, -104.7, 1, -0.06, 2, 3], [42, 47.34, -84.43, 1, -0.05, 2, 2], [52, -73.45, -100.84, -0.69, 0.72, 2, 1], [58, -60.06, -51.94, 1, -0.08, 3, 3], [70, -67.33, 67.13, 0.88, 0.48, 1, 2], [12, -29.51, 42.89, -0.86, -0.5, 2, 0], [46, -2.42, -88.72, 0.08, 1, 2, 3], [48, -29.98, -86.29, 0.08, 1, 1, 1]
]
const KRUKSLAG: Omit<Kruka, 'x' | 'z'>[] = [{ r: 0.2, h: 0.36, farg: '#8C5238', vaxt: 'ljung' }, { r: 0.19, h: 0.42, farg: '#2B2D2F', vaxt: 'barr' }, { r: 0.21, h: 0.34, farg: '#A8A49B', vaxt: 'blom' }, { r: 0.18, h: 0.4, farg: '#54585A', vaxt: 'barr', fyrkant: true }]
export interface Kruka { x: number; z: number; r: number; h: number; farg: Hex; vaxt: 'barr' | 'ljung' | 'gras' | 'blom' | 'ingen'; fyrkant?: boolean }
export const KRUKOR: Kruka[] = [
  // Nr 62: höga blå krukor i stenbädden och ljusa vid gången (filmen)
  ...([[-51.95, -10.7], [-51.95, -11.6], [-52.45, -13.9]] as P2[]).map(([x, z]): Kruka => ({ x, z, r: 0.25, h: 0.56, farg: '#44566B', vaxt: 'barr' })),
  ...([[-53.5, -20.9], [-54, -21.6]] as P2[]).map(([x, z]): Kruka => ({ x, z, r: 0.24, h: 0.46, farg: '#C9C2B2', vaxt: 'ingen' })), { x: -52.5, z: -16.3, r: 0.24, h: 0.46, farg: '#C9C2B2', vaxt: 'barr' },
  // Nr 5: små krukor på de två rutorna med vit singel
  { x: -43.0, z: -52.7, r: 0.17, h: 0.3, farg: '#232425', vaxt: 'gras', fyrkant: true }, { x: -43.75, z: -53.35, r: 0.15, h: 0.24, farg: '#6E4A3A', vaxt: 'barr' }, { x: -43.1, z: -58.3, r: 0.19, h: 0.32, farg: '#232425', vaxt: 'barr' }, { x: -43.65, z: -58.95, r: 0.15, h: 0.24, farg: '#2B2C2D', vaxt: 'gras', fyrkant: true },
  ...DORRAR.flatMap(([nr, x, z, nx, nz, sidor, k]) => {
    const p = HUSA.find((h) => h.nr === nr)?.plats, [hx, hz]: P2 = p ? [p.ex[0] * p.s, p.ex[1] * p.s] : [nz, -nx]
    return [1, -1].filter((s) => sidor & (s > 0 ? 1 : 2)).map((s): Kruka => ({ ...KRUKSLAG[k], x: x + nx * 0.34 + hx * s * 0.86, z: z + nz * 0.34 + hz * s * 0.86 }))
  })
]
/** Vita tunnan med ljung i triangeln. */
export const TUNNA = { x: -33.07, z: -10.85, r: 0.44, h: 0.46 }
/** Svarta bågar som skyddar de unga träden på allmän mark, två vid varje stam. */
export const TRADSKYDD: P2[] = GEMENSAMT.trad.filter((t) => t.kronradie <= 1.2).map((t) => [t.x, t.z])
export interface Mobel { slag: 'cafe' | 'solstol' | 'matbord' | 'attkant' | 'bank'; x: number; z: number; v: number; farg: Hex }
export const MOBLER: Mobel[] = [
  // De två åttkantiga borden med bänkar under björken i triangeln (filmen)
  { slag: 'attkant', x: -31.5, z: -15.32, v: 0.35, farg: '#4E4746' }, { slag: 'attkant', x: -35.42, z: -12.28, v: 0.62, farg: '#4E4746' },
  { slag: 'cafe', x: -64.8, z: -69.3, v: 0.4, farg: '#E9EEF0' }, //       vita gjutjärnsmöbler vid garaget på nr 56 (filmen)
  { slag: 'solstol', x: -37.7, z: 57.1, v: 2.3, farg: '#E6E4DC' }, { slag: 'solstol', x: -38.3, z: 58.4, v: 2.05, farg: '#E6E4DC' }, // nr 10, bakom planket (filmen)
  { slag: 'matbord', x: 62.5, z: -106.7, v: 0.05, farg: '#2B2C2E' }, //   nr 30 (översiktsfotot)
  { slag: 'bank', x: -55.7, z: -17.3, v: 0, farg: '#B9BCB9' } //           nr 62, mot väggen (filmen)
]
export const CYKLAR: { x: number; z: number; v: number; farg: Hex }[] = ([[3, '#1F3B57'], [26, '#7A1F1C'], [40, '#2A2C2D'], [60, '#C9CBC6']] as [number, Hex][]).map(([nr, farg]) => {
  // I vinkeln mellan garaget och köksutbyggnaden, längs dess vägg
  const p = HUSA.find((h) => h.nr === nr)!.plats, a = iVarlden(p, -0.36, 1.6), b = iVarlden(p, -0.36, 2.6)
  return { x: a[0], z: a[1], v: Math.atan2(b[1] - a[1], b[0] - a[0]), farg }
})
/** Sopkärl: de fyra vid murens ände hos nr 62 och ett vid nr 12 (filmen). */
export const KARL: { x: number; z: number; v: number; farg: Hex }[] = [{ x: -49.95, z: -1.55, v: 0.05, farg: '#1D3A2C' }, { x: -50.7, z: -1.5, v: -0.06, farg: '#1D3A2C' }, { x: -49.95, z: -3.2, v: 0.02, farg: '#1D3A2C' }, { x: -50.7, z: -3.25, v: 0.1, farg: '#1C2230' }, { x: -27, z: 33, v: 2.6, farg: '#1D3A2C' }]
/** Studsmattor på baksidorna, på samma ställen som i filmen och flygfotot. */
export const STUDSMATTOR: { x: number; z: number; r: number; stolpar?: boolean }[] = [{ x: 19.2, z: 7.7, r: 1.85 }, { x: -27, z: 84.8, r: 2.15, stolpar: true }, { x: -78.9, z: -23.4, r: 2.15, stolpar: true }, { x: -82.7, z: 22.6, r: 2.15, stolpar: true }, { x: -88.2, z: 53.3, r: 2, stolpar: true }]
/** Lekstugan och gungställningen bakom nr 8 och 10 (filmen). */
export const LEKSTUGA = { x: -26.9, z: 100.9, v: 2.9 }, GUNGA = { x: -35.4, z: 94, v: 0.9 }

// --- Trädgårdarna bakom nr 64, 66 och 68 (två drönarfoton som ger samma lägen). v = framsidans riktning, b och d = bredd och djup ---
export const VAXTHUS = { x: -95.95, z: 16.15, v: 0, b: 3, d: 5, takfot: 2, nock: 2.85 }
export const KLATTER = { x: -90.9, z: 34.3, v: -2.65 }
export const ODLING: { x: number; z: number; v: number; b: number; d: number; h: number; mork?: boolean }[] = [{ x: -95.1, z: 19.95, v: 0, b: 2.9, d: 1.6, h: 0.28 }, { x: -85.6, z: 42.6, v: 0.6, b: 1.9, d: 0.95, h: 0.5, mork: true }, { x: -84.2, z: 41.6, v: 0.6, b: 1.6, d: 0.9, h: 0.5, mork: true }]
export const PERGOLA = { x: -93.9, z: 46, r: 1.6, h: 2.1 }
