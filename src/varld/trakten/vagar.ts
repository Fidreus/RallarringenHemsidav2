/**
 * Vägarna i trakten: kartans (OpenStreetMap, data/karta.json), och i stället för dem de som är uppmätta i foton där kartan är för grov: båda rondellerna,
 * Kungsgårdsvägen, cykelvägen söder om gatan och stigarna genom gångtunnlarna. Världens meter, ren räkning utan three.
 */
import { BANLINJER } from '../banlinjer'
import { KARTVAGAR, type P2, type Yta } from '../gata/data'
import { iKvar, iRam, kartvag, type Vaglinje } from '../gata/mark/former'
import { ROR, stigUte } from '../gata/tunnel'
import { vagmitt } from '../gata/vall'

/** Rondellerna: gräset, ringen av smågatsten och asfaltens ytterkant, radier i meter. `linje` = den vita linjen mot stenen. */
export const HOVS = { x: -160.7, z: -145.3, gras: 14, sten: 14.85, linje: 15.05, ytter: 24 }
export const AFFAR = { x: -185.41, z: 392.59, gras: 8.75, sten: 11.1, ytter: 17.8 }

// --- Kungsgårdsvägen -------------------------------------------------------------------------------------------------------------
/** Mitten från norra rondellen till vallens slut är den som vallen är uppmätt mot, sedan drönarfotona. */
export const KUNGS: P2[] = [
  ...[-70.8, -60, -50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50, 60, 70, 78].map((z): P2 => [vagmitt(z), z]),
  [-118.9, 90], [-118.2, 100], [-117.8, 115], [-117.8, 130], [-118, 145], [-118.9, 158], [-119.8, 170], [-121.2, 182], [-122.4, 190], [-124.4, 201.6], [-125.5, 207.8], [-127.3, 218], [-129.7, 230.3], [-132.3, 242], [-135, 253.7], [-138.1, 265.3], [-141.7, 277], [-145.5, 288.3]
]
/** Den delade vägen från övergångsstället vid z 300 till rondellen: asfaltens kanter, med hållplatsernas fickor. */
const VAST: P2[] = [[-149.6, 287.3], [-152.3, 292.3], [-153.8, 296.7], [-155.6, 302], [-156.6, 304.4], [-160.6, 314.4], [-164.4, 320], [-167.4, 326], [-170.3, 333.2], [-174.4, 343.4], [-175.5, 347.2], [-176.3, 355.7], [-178, 358.7], [-181.2, 364.8], [-183.75, 368.92]]
const OST: P2[] = [[-141.6, 289.2], [-142.4, 294.4], [-144.6, 300], [-146.8, 306.6], [-150, 312], [-152.2, 318.4], [-152.7, 325.2], [-154.4, 332.4], [-158.2, 342.4], [-160.2, 345.6], [-162, 351.3], [-165.5, 357.7], [-168.7, 364.7], [-169.95, 369.62], [-171.26, 374.14]]
/** Rondellens ytterkant mellan benen, avläst. */
const NV: P2[] = [[-184.55, 370.12], [-186.45, 372.12], [-188.76, 374.14], [-191.87, 375.75], [-194.97, 376.76], [-198.07, 377.56], [-203.47, 377.66]]
const NO: P2[] = [[-160.49, 393.1], [-162.38, 392.28], [-165.37, 390.14], [-168.34, 386.98], [-169.92, 384.64], [-171.19, 380.79], [-171.48, 376.76]]
const SO: P2[] = [[-186.71, 416.48], [-184.88, 414.53], [-183.45, 412.98], [-181.12, 411.23], [-178.39, 409.48], [-175.26, 408.04], [-171.74, 406.71], [-167.92, 405.89], [-164.81, 405.68]]
const SV: P2[] = [[-210.09, 389.12], [-207.42, 391.37], [-205.14, 393.51], [-203.27, 396.06], [-201.7, 398.81], [-200.44, 401.88], [-199.48, 405.06], [-199.12, 407.84]]
/** Västra benet går mot affärens parkering och vidare in i skogen, södra fortsätter genom skogen och östra är en kort gata till ett torg. */
const V_NORR: P2[] = [[-207.46, 376.45], [-213.45, 374.94], [-219.94, 372.93], [-228.93, 369.22], [-240, 365.4], [-262, 358.4], [-290, 349.2], [-325, 337]], V_SODER: P2[] = [[-328, 346.2], [-293, 358.6], [-262, 369.2], [-249.93, 373.4], [-237.45, 376.35], [-229.98, 379.48], [-222.5, 382], [-216.53, 384.84]]
const S_VAST: P2[] = [[-199.08, 411.54], [-200.66, 419.5], [-201.55, 425.09], [-205.83, 439.08], [-208.42, 446.86], [-213.69, 459.23], [-221, 477], [-238, 520], [-258, 570]], S_OST: P2[] = [[-249, 570], [-229, 520], [-212, 479], [-204.46, 460.31], [-201.88, 451.65], [-195.01, 432.99], [-189.11, 420.59]]
const OSTRA: P2[] = [[-157.6, 405.6], [-148, 406], [-137, 407], [-127, 409.5], [-125, 420], [-111, 423], [-108.5, 396], [-125, 392.8], [-140, 393.2], [-152, 393.4]]
/** All asfalt vid affären i ett stycke. */
export const AFFARSVAG: P2[] = [...VAST, ...NV, ...V_NORR, ...V_SODER, ...SV, ...S_VAST, ...S_OST, ...SO, ...OSTRA, ...NO, ...[...OST].reverse()]

/** Länken från cykelöverfarten i norra benet till cykelvägen. */
export const AFFARSLANK: P2[] = [[-173, 372.4], [-171.26, 374.04], [-167.07, 374.84], [-165.27, 375.65], [-163.18, 377.16], [-161.88, 377.76], [-160.79, 380.59], [-156.6, 381], [-156.3, 369.4], [-157.66, 370.42], [-158.26, 371.52], [-159.36, 372.12], [-161.16, 372.32], [-167.66, 370.32], [-169.6, 368.4]]

// --- Cykelvägen --------------------------------------------------------------------------------------------------------------------
/** Kartans linje fram till trappan i kvarteret söder om gatan, sedan uppmätt, med halva bredden. */
const CYKEL: [number, number, number][] = [[-57.4, 178.4, 1.5], [-88.2, 229.5, 1.4], [-98, 246.2, 1.4], [-100, 249.3, 1.4], [-104.3, 255.7, 1.4], [-107.1, 260.7, 1.4], [-109.3, 267.1, 1.4], [-112.1, 272.9, 1.4], [-115, 278.6, 1.4], [-119.6, 285.7, 1.5], [-124.3, 294.3, 1.55], [-129.1, 304.4, 1.6], [-131.4, 309.8, 1.6], [-136.3, 322.6, 1.6], [-140.6, 333.6, 1.65], [-146.3, 347, 1.75], [-151.9, 360.8, 1.75], [-156.76, 372.22, 1.75], [-157.18, 377.97, 1.75], [-157.02, 385.04, 1.75], [-157.46, 390.14, 1.75], [-158.7, 394.73, 1.75], [-160.66, 401.37, 1.75], [-164.74, 408.56, 1.75]]
/** Vita mittlinjen på cykelvägen, hel. */
export const CYKELLINJE: P2[] = CYKEL.map(([x, z]): P2 => [x, z])

// --- Tunnlarna ---------------------------------------------------------------------------------------------------------------------
const [NORR, SODER] = ROR
// Stigen fram till ett rör är uppmätt (gata/tunnel.ts): kartans linje ligger någon meter fel där nere

/** Kungsgårdsvägen norrut tar slut i kartans utsnitt. Den fortsätter bredvid cykelvägen tills skogen växer ihop över den. */
export const KUNGSNORR: P2[] = [[-117, -530], [-113, -495], [-112, -472], [-110.6, -450], [-111, -430], [-113.4, -410]]
const cirkel = (r: { x: number; z: number }, radie: number): P2[] => Array.from({ length: 49 }, (_, i): P2 => [r.x + Math.cos((i * Math.PI) / 24) * radie, r.z + Math.sin((i * Math.PI) / 24) * radie])
type Vag = { linje: P2[]; w: number | number[]; sort?: Vaglinje['sort']; spar?: number }
const vagen = (id: number) => KARTVAGAR.find((v) => v.id === id)?.linje.map(([x, z]): P2 => [x, z]) ?? []
/** Kartans linjer som ligger fel, eller ersätts av det ovan. Tom lista = bort. */
const BYT: Record<number, Vag[]> = {
  // Norra rondellen: ringen ritas som en cirkel, och benen är delade av refuger
  1361553725: [], 1361553726: [], 1361553727: [], 1361553728: [], 1361553729: [], 1361553730: [], 1361553731: [], 1361553732: [],
  4995621: [{ linje: cirkel(HOVS, 19.4), w: 4.6, spar: 1 }],
  242611025: [{ linje: vagen(242611025), w: 2.3, spar: 1 }], 237051550: [{ linje: vagen(237051550), w: 2.3, spar: 1 }], 237051549: [{ linje: vagen(237051549), w: 2.3, spar: 1 }], 237051548: [{ linje: vagen(237051548), w: 2.3, spar: 1 }],
  237051544: [{ linje: [[-97.5, -136.4], [-105.6, -136.7], [-112.8, -137.6], [-120.2, -138.3], [-128.3, -138.4], [-133.4, -138.1], [-137.4, -137.1], [-141.8, -135.6], [-146, -134]], w: 2.3, spar: 1 }],
  4993340: [{ linje: [[-97.5, -139.4], [-105, -140.4], [-111, -141.3], [-118, -143], [-125, -145.3], [-132, -147.4], [-139, -149.4], [-143.7, -152]], w: 2.3, spar: 1 }],
  237051542: [{ linje: vagen(237051542), w: 3.8, spar: 0.76 }], 8162514: [{ linje: [...KUNGSNORR, ...vagen(8162514)], w: 4.5, spar: 0.7 }],
  237051545: [{ linje: vagen(237051545), w: 2.3 }], 237051547: [{ linje: vagen(237051547), w: 2.3 }],
  // Kungsgårdsvägen
  237049105: [{ linje: KUNGS, w: 4.6, spar: 0.7 }], 922954895: [], 922954894: [],
  // Olsbergsvägen är 5,35 m bred, och östra benet ligger längre västerut än i kartan
  56035719: [{ linje: vagen(56035719).map(([x, z]): P2 => [x > 6 && z < -205 && z > -330 ? x - 1.5 * Math.min(1, (-205 - z) / 9) : x, z]), w: 2.68, spar: 1 }],
  // Cykelvägen, och stigarna till den från övergångsstället, tunneln och husen
  237049315: [{ linje: vagen(237049315).filter((p) => p[1] < 178.5), w: 1.5 }, { linje: CYKELLINJE, w: CYKEL.map((p) => p[2]) }, { linje: [[-164.74, 408.56], ...vagen(237049315).filter((p) => p[1] > 415)], w: 1.75 }],
  1039275457: [{ linje: [[-116, 281], [-107.1, 282.5], [-100, 284.3], [-92.9, 286], [-85.7, 288.9], [-80.1, 301.6], [-73.2, 312.1]], w: 1.4 }, { linje: [[-143.6, 302.4], [-138, 304.5], [-130.6, 307.2]], w: 1.5 }],
  222397190: [{ linje: stigUte(SODER, 1).slice(0, -1), w: SODER.asfalt }, { linje: [[-113, 251.5], [-108.6, 258.6], [-106.8, 260.4]], w: 1.4 }],
  222397191: [], 222397189: [{ linje: [[-113, 251.5], [-108.6, 249.6], [-103.5, 248.6], [-100, 247.4]], w: 1.4 }], 222397187: [{ linje: [[-162.7, 234.7], [-158, 232.4], ...stigUte(SODER, 0).slice(2)], w: SODER.asfalt }],
  // Genom tunneln i norr
  147190393: [{ linje: [...vagen(147190393).filter((p) => p[1] < -188), ...stigUte(NORR, 0)], w: NORR.asfalt }, { linje: [vagen(114874187).find((p) => p[1] === -171.2) ?? [-107.1, -171.2], [-107.4, -169.5]], w: 1.5 }], 147190421: [{ linje: stigUte(NORR, 1).filter((p) => p[1] < -109), w: NORR.asfalt }],
  // Stigen från Olsbergsvägen till hoppet
  218923295: [{ linje: [[-76.2, -214.1], [-67.2, -220.5], [-57.5, -228.5], [-47.5, -235], [-33.2, -242.6], [-30, -243.4], [-26.4, -240.6], [-22.7, -237], [-17.7, -229.9], [-14.5, -221], [-13.25, -217], [-11.5, -212], [-10, -206], [-8.6, -199.5]], w: 0.95, sort: 'stig' }],
  218923296: [{ linje: [[-13, -223.6], [10.1, -220.6]], w: 0.9, sort: 'stig' }],
  // Grusvägen bredvid cykelvägen är bredare än en stig, men nära gatan ligger den som förut
  234860432: [{ linje: vagen(234860432), w: vagen(234860432).map(([, z]) => (z > 160 ? 1.25 : 1)), sort: 'stig' }],
  // Gångvägen väster om Kungsgårdsvägen, bred förbi hållplatsen
  114876977: [{ linje: vagen(114876977).filter((p) => p[1] < 300), w: 1.5 }, { linje: [[-167.7, 293], [-167.8, 302], [-170.6, 312], [-174.6, 324], [-177.9, 332], [-183.1, 344], [-190, 362], [-194.2, 366], [-203.3, 368.4], [-208.2, 377]], w: 1.7 }]
}

/** Körfälten på den stora asfaltytan vid affären, för hjulspårens skull. */
const KORFALT: Vag[] = [
  { linje: cirkel(AFFAR, 14.6), w: 2.6, spar: 1 },
  { linje: [[-145.5, 288.3], [-148.2, 295], [-151, 302]], w: 3.8, spar: 0.7 },
  { linje: [[-154.4, 306], [-157, 312], [-161, 321], [-164.8, 330], [-168.2, 339], [-171.2, 347], [-173.9, 355], [-177.8, 363], [-181.6, 368.6], [-187, 375]], w: 2, spar: 1.1 },
  { linje: [[-150.2, 306.6], [-152.7, 313], [-155.6, 321.5], [-158.8, 331], [-162.4, 341], [-165.6, 349], [-168.2, 355.5], [-171.4, 363], [-173.6, 370], [-174.6, 378], [-177, 383]], w: 2, spar: 1.1 },
  { linje: [[-196.8, 401], [-197.2, 409], [-197.5, 420], [-199, 433], [-204.5, 449.5], [-209, 460], [-216.5, 478], [-233.5, 520], [-253, 568]], w: 3, spar: 0.8 }, { linje: [[-187.4, 418], [-185.8, 411], [-183, 406]], w: 2, spar: 1.1 },
  { linje: [[-199, 392], [-212, 381], [-222, 377.3], [-240, 370.7], [-262, 363.8], [-291.5, 354], [-326, 341.6]], w: 2.6, spar: 0.9 }, { linje: [[-171, 399.5], [-158, 399.6], [-148, 399.8], [-134, 400.4]], w: 2.6, spar: 0.9 }
]

const PUNKTER = BANLINJER.flatMap((b) => b.linje.filter((_, i) => i % 6 === 0))
/** Meter till närmaste långa bana, ungefär. */
export const tillBanan = (x: number, z: number) => Math.sqrt(PUNKTER.reduce((s, p) => Math.min(s, (p[0] - x) ** 2 + (p[1] - z) ** 2), 1e9))
const RACK = 175

/** Allt som ska ritas som väg i trakten, i husramen. */
export function traktvagar(): Vaglinje[] {
  const ut: Vaglinje[] = []
  for (const v of KARTVAGAR) {
    const egen = BYT[v.id]
    if (egen) { for (const e of egen) if (e.linje.length > 1) ut.push({ linje: e.linje.map(iRam), w: e.w, sort: e.sort ?? 'vag', spar: e.spar }); continue }
    const q = kartvag(v)
    if (!q || !v.linje.some(([x, z], i) => { const n = v.linje[i + 1]; return tillBanan(x, z) < RACK || !!n && tillBanan((x + n[0]) / 2, (z + n[1]) / 2) < RACK }) && !q.linje.some(([X, Z]) => iKvar(X, Z))) continue
    ut.push(v.slag === 'residential' && q.sort === 'vag' ? { ...q, spar: 1 } : q)
  }
  return [...ut, ...KORFALT.map((e): Vaglinje => ({ linje: e.linje.map(iRam), w: e.w, sort: 'vag', spar: e.spar }))]
}

/** Ytor som inte är vägar: parkeringar, planteringar och torg. */
export const TRAKTYTOR: { slag: Yta; farg?: string; poly: P2[]; korbar?: boolean }[] = [
  // Sliten ljus sten i korsningen där stigen möter Olsbergsvägen
  { slag: 'sten', korbar: true, farg: '#A8A196', poly: [[-11.5, -197.75], [-9.5, -200], [-4, -202.5], [0, -206], [6.5, -211], [9, -206], [0, -193.5], [0.75, -189], [6, -181], [1, -177], [-8, -192.5]] },
  // Vid affären: hållplatserna ända ut till vägkanten, plattorna och planteringarna i nordost
  { slag: 'sten', korbar: true, farg: '#9C9A94', poly: [[-165.9, 324], [-172.6, 321.2], [-173.2, 324], [-176.1, 327], [-178.1, 333], [-180.6, 339], [-182.1, 345.8], [-175.4, 348.6], [-173.4, 342], [-169.9, 333]] },
  { slag: 'sten', korbar: true, farg: '#9C9A94', poly: [[-154.1, 330], [-151.1, 331.3], [-153.2, 337.5], [-155.4, 343], [-158, 349.2], [-161, 348], [-158.4, 342], [-156.9, 339], [-155.9, 336]] },
  { slag: 'rabatt', poly: [[-170.4, 376.96], [-169.9, 382], [-168, 386.06], [-165.06, 389], [-163.63, 386.06], [-165.62, 385.04], [-164.19, 378.97], [-167.07, 375.55]] },
  { slag: 'sten', korbar: true, farg: '#BDB8AC', poly: [[-163.43, 385.76], [-165.52, 384.94], [-164.09, 378.97], [-161.09, 379.58]] },
  { slag: 'sten', korbar: true, farg: '#A8A69F', poly: [[-125, 420], [-111, 423], [-108.5, 396], [-124, 393]] },
  // Parkeringen norr om det höga huset, innanför räcket, och plattorna längs väggen
  { slag: 'asfalt', poly: [[-114.8, 287.6], [-73.9, 311.0], [-82.0, 321.2], [-117.6, 300.9], [-119.9, 304.8], [-123.4, 302.7]] },
  { slag: 'sten', korbar: true, farg: '#A8A196', poly: [[-117.6, 300.9], [-89.7, 316.8], [-91.1, 318.9], [-118.9, 303]] }
]

/** Refugerna: `malad` = den vita linjen runt om, `sten` = det som är upphöjt med kantsten. */
export const REFUGER: { malad?: P2[]; sten?: P2[] }[] = [
  // Norra rondellen
  { malad: [[-158.2, -180.7], [-162.5, -166.4], [-154.5, -165.6]], sten: [[-158.6, -178.6], [-160.9, -167.3], [-159.6, -166.7], [-157.4, -166.6], [-156.4, -167.2]] },
  { malad: [[-111.4, -139.8], [-139.6, -147.4], [-141, -143.4], [-140.2, -139.6]], sten: [[-127.1, -141.6], [-138.6, -145.2], [-139.6, -144.2], [-139.8, -141.6], [-138.8, -140.6]] },
  { malad: [[-160.5, -95], [-168.2, -124.8], [-163.4, -125.4], [-159.1, -123.7]], sten: [[-161.5, -108], [-166.6, -122.6], [-165.8, -123.8], [-160.8, -122.8], [-160, -121.6]] },
  // Vid affären: rondellens fyra, övergångsstället vid z 300 och kilen där mittrefugen vidgas
  { sten: [[-179.35, 370.82], [-175.65, 372.22], [-176.08, 376.96], [-181.47, 375.35]] }, { sten: [[-167.81, 394.73], [-161.83, 397.79], [-162.86, 401.16], [-169.67, 401.16]] },
  { sten: [[-194.91, 407.74], [-187.52, 409.9], [-190.4, 414.84], [-194.69, 413.09]] }, { sten: [[-207.3, 382.2], [-200.4, 382.7], [-202.68, 388.92], [-208.54, 385.45]] },
  { sten: [[-177.15, 367.12], [-174.65, 367.82], [-173.4, 362.3], [-174.4, 361.8]] },
  { sten: ring(-150.5, 301.8, 1.15) }, { sten: ring(-148.7, 297.5, 1.2) }
]
function ring(x: number, z: number, r: number): P2[] { return Array.from({ length: 12 }, (_, i): P2 => [x + Math.cos((i * Math.PI) / 6) * r, z + Math.sin((i * Math.PI) / 6) * r]) }
/** Den långa refugen mellan körfälten, från övergångsstället till kilen, 1,2 m bred. */
export const MITTREFUG: P2[] = [[-151.4, 303.8], [-154, 310], [-157.75, 320], [-161.75, 330], [-165.4, 340], [-168, 347], [-170.4, 355], [-172.6, 359.6]]
/** Kantsten längs vägkanten vid affären: mellan benen, längs hållplatserna och vid gräsön på Olsbergsvägen. Vägen ligger till höger sett längs linjen. */
export const KANTER: P2[][] = [NV, [...NO].reverse(), [...SO].reverse(), [...SV].reverse(), VAST.slice(5, 13), OST.slice(4, 12).reverse(), [[0.75, -189], [4.5, -183], [8, -178.5], [10.8, -176.6]]]
