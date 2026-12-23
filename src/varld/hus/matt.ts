import { Matrix4, Object3D, Vector3 } from 'three/webgpu'

/**
 * Hus typ A, uppmätt ur fotona av nr 66 (kameraberäkning, fel cirka 1–2 %).
 * Husram: X längs fasaden mot norr, Y upp, Z ut mot gatan. Origo: huvudkroppens sydöstra hörn. Se plats.ts.
 */
export const MATT = {
  bredd: 9.97, //            huvudkropp X: 0..bredd
  djup: 10.39, //            huvudkropp Z: -djup..0
  takfot: 2.5, //            höjd vid takets yttre nederkant
  takfotUtsprang: 0.77, //   vågrätt från vägg till takets nederkant
  gavelUtsprang: 0.57, //    norra gaveln
  gavelUtsprangSyd: 0.78, // över garaget når taket längre ut, i linje med frontespisens takfot
  lutning: 38.2, //          grader, huvudtak och frontespis
  nock: 7.18, //             vid Z = -djup/2, nocken går längs X
  utbygg: { bredd: 4.23, djup: 2.72 }, //   X 0..4.23, Z 0..2.72 (köksutbyggnaden)
  frontespis: { bredd: 6.32, utsprang: 0.49, nock: 5.6, nockMoterTak: -3.18 }, // taket täcker X 0..6.32, nock vid X = 3.16, längs Z
  stolpe: { x: 6.22, z: 2.62, sida: 0.14 }, // svart entréstolpe på betongplint
  skarmtakHojd: 2.42, //     innertak under frontespisens utskjutande del (vit pärlspont)
  garage: { bredd: 3.82, langd: 10.4, takfot: 2.52, lutning: 22.9, nock: 4.71, nockZ: -4.8 }, // X -3.82..0, Z -10.4..0, nock längs X
  sockel: 0.16
} as const

/**
 * Baksidan, uppmätt i drönarfotona av baksidorna (fel cirka 0,08 m). Utbyggnaden är ett uterum med glas och snedskurna hörn under ett rakt tak,
 * och takkupan sitter ovanför. `horn` = [X vid gaveln, Z där långsidan börjar vika] i söder och i norr.
 */
export const BAK = {
  vagg: -14.57, kant: -15.13, lutning: 14.8, horn: [[0.55, -13.6], [5.5, -13.6]],
  glas: [0.1, 2.08], //      glasets nederkant och överkant i uterummets väggar
  kupa: { x0: 0.52, x1: 5.76, takfot: 5.22, lutning: 27.4, vagg: -9.6, kant: -10.0, sida: 0.42 }
} as const

export interface Glasvagg { a: [number, number]; b: [number, number]; rutor: [number, number][] }
/** Uterummets väggar i tur och ordning, vänster till höger sett utifrån: norra långsidan, hörnet, gaveln, hörnet. `rutor` = glasen, i meter från a. */
export const UTERUM: Glasvagg[] = [
  { a: [MATT.frontespis.bredd, -MATT.djup], b: [MATT.frontespis.bredd, BAK.horn[1][1]], rutor: [[0.12, 1.305], [1.415, 2.155], [2.265, 3.03]] },
  { a: [MATT.frontespis.bredd, BAK.horn[1][1]], b: [BAK.horn[1][0], BAK.vagg], rutor: [[0.1, 1.17]] },
  { a: [BAK.horn[1][0], BAK.vagg], b: [BAK.horn[0][0], BAK.vagg], rutor: [[0.34, 1.3], [1.4, 2.41], [2.52, 3.53], [3.64, 4.63]] },
  { a: [BAK.horn[0][0], BAK.vagg], b: [0, BAK.horn[0][1]], rutor: [[0.1, 1.015]] }
]
/** Nr 64 har samma stomme med fyra breda skjutpartier i gaveln. */
export const UTERUM64: Glasvagg[] = UTERUM.map((v, i) => (i === 2 ? { ...v, rutor: [[0.3, 1.34], [1.42, 2.46], [2.54, 3.58], [3.66, 4.7]] } : v))
/** De två trekantiga fönstren i uterummets gavel, som [X, Y]. */
export const TREKANTER: [number, number][][] = [[[1.13, 2.65], [2.96, 2.65], [2.96, 3.12]], [[3.24, 2.65], [5.07, 2.65], [3.24, 3.12]]]

export type Vagg = 'fram' | 'utbygg-fram' | 'utbygg-syd' | 'utbygg-nord' | 'gavel-nord' | 'gavel-syd' | 'bak' | 'garage-fram' | 'garage-syd' | 'kupa' | 'garage-bak'

export interface Oppning {
  id: string
  slag: 'fonster' | 'dorr' | 'sidoljus' | 'garageport' | 'altandorr'
  vagg: Vagg
  /** Mitt längs väggen i husramens koordinat (X för fram/bak, Z för gavlar), meter. */
  mitt: number
  /** Karmens underkant, bredd och höjd (hålet i väggen). Foder ligger utanför. */
  y: number
  b: number
  h: number
  /** Antal lufter i bredd. */
  luft?: number
  /** Spröjs per luft [kolumner, rader]. */
  sprojs?: [number, number]
  /** Vad som syns innanför. */
  rum?: 'kok' | 'hall' | 'kontor' | 'sov' | 'vardagsrum' | 'morkt'
  /** Uppmätt i foto, eller rimligt antagande. */
  kalla: 'foto' | 'antaget'
}

/** Foderbredd runt varje öppning. */
export const FODER = 0.12

export const OPPNINGAR: Oppning[] = [
  { id: 'kok', slag: 'fonster', vagg: 'utbygg-fram', mitt: 2.165, y: 0.81, b: 3.31, h: 1.34, luft: 3, rum: 'kok', kalla: 'foto' },
  { id: 'kok-syd', slag: 'fonster', vagg: 'utbygg-syd', mitt: 1.69, y: 0.77, b: 1.1, h: 1.26, luft: 1, rum: 'kok', kalla: 'foto' },
  { id: 'kok-nord', slag: 'fonster', vagg: 'utbygg-nord', mitt: 1.57, y: 0.76, b: 1.06, h: 1.25, luft: 1, rum: 'kok', kalla: 'foto' },
  { id: 'entre', slag: 'dorr', vagg: 'fram', mitt: 4.885, y: 0.04, b: 0.99, h: 2.07, rum: 'hall', kalla: 'foto' },
  { id: 'entre-sida', slag: 'sidoljus', vagg: 'fram', mitt: 5.69, y: 0.92, b: 0.36, h: 1.19, rum: 'hall', kalla: 'foto' },
  { id: 'kontor', slag: 'fonster', vagg: 'fram', mitt: 7.9, y: 0.75, b: 1.2, h: 1.4, luft: 1, rum: 'kontor', kalla: 'foto' },
  { id: 'garage', slag: 'garageport', vagg: 'garage-fram', mitt: -2.2, y: 0.02, b: 2.5, h: 2.05, kalla: 'foto' },
  { id: 'garage-syd', slag: 'fonster', vagg: 'garage-syd', mitt: -7.05, y: 1.05, b: 0.9, h: 0.9, luft: 1, rum: 'morkt', kalla: 'foto' },
  { id: 'gavel-n-1', slag: 'fonster', vagg: 'gavel-nord', mitt: -4.1, y: 3.38, b: 1.1, h: 1.38, luft: 1, rum: 'sov', kalla: 'foto' },
  { id: 'gavel-n-2', slag: 'fonster', vagg: 'gavel-nord', mitt: -5.93, y: 3.38, b: 1.1, h: 1.38, luft: 1, rum: 'sov', kalla: 'foto' },
  { id: 'gavel-n-3', slag: 'fonster', vagg: 'gavel-nord', mitt: -5.03, y: 0.63, b: 0.88, h: 1.42, luft: 1, rum: 'morkt', kalla: 'foto' },
  { id: 'bak-1', slag: 'fonster', vagg: 'bak', mitt: 8.6, y: 1.0, b: 1.0, h: 1.15, luft: 1, rum: 'vardagsrum', kalla: 'foto' },
  { id: 'bak-dorr', slag: 'altandorr', vagg: 'bak', mitt: 7.36, y: 0.05, b: 0.9, h: 2.05, luft: 1, rum: 'vardagsrum', kalla: 'foto' }
]
/** Kupans fönster syns inte bakom markisen: storleken är tagen från nr 64. Ligger för sig, eftersom de flesta husen saknar kupa. */
export const KUPAFONSTER: Oppning = { id: 'kupa', slag: 'fonster', vagg: 'kupa', mitt: 3.14, y: 3.8, b: 3.3, h: 1.0, luft: 3, rum: 'morkt', kalla: 'antaget' }
/** Nr 66 med det som andra typ A-hus inte har: fönstret i kupan, här förenklat eftersom markisen täcker det, och garagets bakdörr. */
export const OPPNINGAR66: Oppning[] = [...OPPNINGAR, { ...KUPAFONSTER, luft: 1 }, { id: 'garage-bak', slag: 'altandorr', vagg: 'garage-bak', mitt: -1.33, y: 0.03, b: 0.85, h: 2.05, kalla: 'foto' }]

/** Takfönster på det främre takfallet: mitt i X, avstånd från väggliv Z, bredd och längd längs taket. */
export const TAKFONSTER = [
  { id: 'tak-syd', x: 0.82, z: -2.15, b: 0.78, l: 1.14 },
  { id: 'tak-nord', x: 5.58, z: -1.98, b: 0.78, l: 1.18 }
]

/** Röda ventilationshuvar på främre takfallet. */
export const HUVAR = [{ x: 0.62, z: -0.82 }, { x: 0.36, z: -0.5 }]
export const HUSNUMMER = { x: 6.23, y: 1.58 } //  siffrorna 66 på framväggen
export const ENTRELAMPA = { x: 6.15, y: 1.76 } //  vägglampa till höger om sidoljuset
export const LADDBOX = { x: -0.62, y: 1.05 } //   grön laddbox mellan port och utbyggnad
/** Krukan på uteplatsens bord. */
export const BLOMKRUKA = { x: 8.0, y: 0.72, z: 0.7 }
export const GARAGELAMPA = { x: -0.85, y: 2.2 }
/** Rökrörets mynning på uterummets södra takfall. */
export const SKORSTEN: [number, number, number] = [0.24, 3.9, -12.8]

const tan = Math.tan((MATT.lutning * Math.PI) / 180)
/** Höjd på främre huvudtakets översida vid ett givet Z (Z <= utsprånget). */
export const takhojd = (z: number) => MATT.takfot + tan * (MATT.takfotUtsprang - z)

const VAGGAR: Record<Vagg, { fast: number; langs: 'x' | 'z'; rot: number }> = {
  fram: { fast: 0, langs: 'x', rot: 0 },
  'garage-fram': { fast: 0, langs: 'x', rot: 0 },
  'utbygg-fram': { fast: MATT.utbygg.djup, langs: 'x', rot: 0 },
  bak: { fast: -MATT.djup, langs: 'x', rot: Math.PI },
  'utbygg-syd': { fast: 0, langs: 'z', rot: -Math.PI / 2 },
  'gavel-syd': { fast: 0, langs: 'z', rot: -Math.PI / 2 },
  'garage-syd': { fast: -MATT.garage.bredd, langs: 'z', rot: -Math.PI / 2 },
  'utbygg-nord': { fast: MATT.utbygg.bredd, langs: 'z', rot: Math.PI / 2 },
  'gavel-nord': { fast: MATT.bredd, langs: 'z', rot: Math.PI / 2 },
  kupa: { fast: BAK.kupa.vagg, langs: 'x', rot: Math.PI },
  'garage-bak': { fast: 2 * MATT.garage.nockZ, langs: 'x', rot: Math.PI }
}

/**
 * Ställer ett objekt mitt i öppningens underkant, på väggens utsida.
 * I objektets egen ram: +X åt höger sett utifrån, +Y upp, +Z ut från väggen.
 */
export function placeraOppning<T extends Object3D>(o: T, op: Pick<Oppning, 'vagg' | 'mitt' | 'y'>): T {
  const v = VAGGAR[op.vagg]
  o.position.set(v.langs === 'x' ? op.mitt : v.fast, op.y, v.langs === 'x' ? v.fast : op.mitt)
  o.rotation.set(0, v.rot, 0)
  return o
}

/** Linjer och punkter i husramen där julbelysning, snö och liknande kan fästas. */
export function fasten() {
  const g = MATT.gavelUtsprang, gs = MATT.gavelUtsprangSyd, u = MATT.takfotUtsprang, W = MATT.bredd, D = MATT.djup, f = MATT.frontespis, v = (x: number, y: number, z: number) => new Vector3(x, y, z)
  const fz = MATT.utbygg.djup + f.utsprang
  return {
    /** Takfotslinjer längs hängrännor. */
    takfot: [
      [v(f.bredd + u, MATT.takfot, u), v(W + g, MATT.takfot, u)],
      [v(-MATT.garage.bredd - 0.3, MATT.garage.takfot, 0.4), v(-gs, MATT.garage.takfot, 0.4)]
    ],
    /** Frontespisens vindskivor mot gatan: vänster nederkant, nock, höger nederkant. */
    frontespis: [v(-u, MATT.takfot, fz), v(f.bredd / 2, f.nock, fz), v(f.bredd + u, MATT.takfot, fz)],
    nock: [v(-gs, MATT.nock, -D / 2), v(W + g, MATT.nock, -D / 2)],
    gavelNord: [v(W + g, MATT.takfot, u), v(W + g, MATT.nock, -D / 2), v(W + g, MATT.takfot, -D - u)],
    stolpe: v(MATT.stolpe.x, 0, MATT.stolpe.z),
    fonster: OPPNINGAR.filter((o) => o.slag === 'fonster' || o.slag === 'sidoljus'),
    dorr: OPPNINGAR.find((o) => o.id === 'entre')!
  }
}

/** Matris för en öppning, om man hellre arbetar med matriser. */
export const oppningsMatris = (op: Oppning) => { const o = placeraOppning(new Object3D(), op); o.updateMatrix(); return new Matrix4().copy(o.matrix) }
