/**
 * Vilken yta som ligger var på hela gatan. Allt rastreras en gång till avståndsfält: varje sort får ett fält med avståndet till sin kant i meter,
 * positivt innanför. Utjämnade avstånd ger raka, skarpa kanter också mellan bildpunkterna, så en ruta på 2 dm räcker på nära håll.
 * Ren räkning utan three, så att även spelets regler kan läsa den. Kartan ligger i husramen för nr 66 (se plats.ts), som den färdiga marken där.
 */
import karta from '../../../../data/karta.json'
import { BANLINJER, tillBanlinje } from '../../banlinjer'
import { ON, REMSA, UTE, sdGata } from '../../gatukant'
import { klamp } from '../../triangel'
import type { Kvalitet } from '../../typer'
import { DAMM, GEMENSAMT, HUSA, HUSB, KARTVAGAR, TOMTER, iVarlden, type P2, type Yta } from '../data'

/** Samma tal som HUS66 i varld/plats.ts, som inte går att läsa utan three. index.ts kontrollerar att de är lika. */
export const RAM = { x: -53.092, z: 29.774, rotY: 1.647 }
const C = Math.cos(RAM.rotY), S = Math.sin(RAM.rotY)
export const tillRam = (x: number, z: number): P2 => [(x - RAM.x) * C - (z - RAM.z) * S, (x - RAM.x) * S + (z - RAM.z) * C]
export const urRam = (X: number, Z: number): P2 => [X * C + Z * S + RAM.x, -X * S + Z * C + RAM.z]
export const iRam = (p: readonly number[]): P2 => tillRam(p[0], p[1])

export interface Hal { x0: number; x1: number; z0: number; z1: number }
/** Den färdiga ytan runt nr 66: NARA i mark/former.ts. */
export const NARA66: Hal = { x0: -25, x1: 38, z0: -14, z1: 22 }
/** Rallarringens mittlinje runt slingan och ut mot infarten. Den första sträckan är den raka gatan framför nr 10 till 22, den sista den framför nr 66. */
export const SLINGAN: P2[] = KARTVAGAR.find((v) => v.id === 56087463)!.linje.map(iRam)
/** Mittlinjen framför nr 10 till 22: (x, z) · normalen + c = meter in på andra sidan. */
export const TVARS = (() => { const [[ax, az], [bx, bz]] = SLINGAN, l = Math.hypot(bx - ax, bz - az), x = (az - bz) / l, z = (bx - ax) / l; return { x, z, c: -(ax * x + az * z) } })()
/**
 * Andra sidan gatan, sett från nr 66. Den ligger delvis i rutan ovan, men där är bara körbanan den färdiga ytans: gräset, plattorna, rabatterna och kanten mot
 * gatan framför nr 10 till 14 ritas här, ur tomternas data som på resten av gatan. Då finns ingen skarv i gräset vid rutans kant.
 */
export const andraSidan = (x: number, z: number) => x * TVARS.x + z * TVARS.z + TVARS.c > 0

export { klamp }
export const mjuk = (a: number, b: number, v: number) => { const t = klamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const avstRekt = (x: number, z: number, r: Hal) => { const a = Math.max(r.x0 - x, x - r.x1), b = Math.max(r.z0 - z, z - r.z1); return a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : Math.max(a, b) }

// --- Det som inte finns i tomternas data, läst ur flygfotot (världen) -----------------------------------------------------------
/** Ytor utanför tomterna: parkeringarna vid radhusen och flerfamiljshusen. Sist dammen, växthusets uteplats och plattgången bakom nr 64. */
export const EGNA_YTOR: { slag: Yta; farg?: string; poly: P2[] }[] = [
  { slag: 'asfalt', poly: [[109.8, -45], [118.5, -31.4], [129.4, -25], [134.8, -23.2], [122.1, -0.5], [113.9, 4], [101.2, 2.2], [107.6, -7.8], [109.8, -18.7], [103, -35]] },
  // Cykelvägen vid nr 26: den avlästa asfalten i data/gata.json slutar vid den vita linjen, men vägen går lika långt på andra sidan, fram till häcken
  { slag: 'asfalt', poly: [[85.1, -66.1], [83.1, -63.6], [73, -46.3], [74.6, -45.4], [84.7, -62.7], [87, -64.9]] },
  { slag: 'asfalt', poly: [[49.5, 53.9], [54.1, 68.4], [73.1, 79.3], [66.8, 86.5], [62.2, 86.5], [42.3, 75.6], [45, 68.4], [47.7, 57.5]] },
  { slag: 'asfalt', poly: [[153, -98], [170, -104], [170, -68], [152, -76]] },
  { slag: 'asfalt', poly: [[64, -190.1], [133, -197.4], [134.8, -182], [65, -175.6]] },
  { slag: 'asfalt', poly: [[-52, -212], [-40, -214], [-28.4, -205], [-30, -197], [-52, -199]] },
  { slag: 'rabatt', farg: '#3A342A', poly: DAMM }, { slag: 'sten', poly: [[-94.3, 16.4], [-90.9, 15.6], [-90.9, 12.4], [-94.3, 12.4]] }, { slag: 'sten', poly: [[-90.6, 14.95], [-79.2, 12.9], [-79.1, 13.4], [-90.5, 15.45]] }
]
/** Kantsten i ljus betong vid avsmalningen och infarten till nr 2 till 6, som punkter ungefär på kanten. De dras till asfaltens kant. h = höjd över asfalten. */
export const KANTSTEN: { linje: P2[]; h: number }[] = [
  { linje: [[-92.9, 79.8], [-91.4, 79.4], [-90, 80.4], [-87.4, 80.4], [-86, 79.4], [-84.6, 79.2]], h: 0.07 },
  { linje: [[-92, 86.8], [-90.5, 85.4], [-87.3, 85.4], [-86, 86.6]], h: 0.07 },
  { linje: [[-71.6, 87.6], [-71.4, 98]], h: 0.06 }
]

/** Där asfalten närmast tomterna är lagd för sig, med en skarv mot resten av gatan (syns i filmen): vid nr 8 till 14 och 44 till 50. Två punkter i kanten, världen. */
const REMSKANT: [P2, P2][] = [[[-55, 76.77], [-19.5, 16.02]], [[-50, -75.92], [19, -81.55]]], REMSBREDD = 1.15

// --- Vägarnas linjer: samma räkning som i mark/former.ts. Rallarringens egen kant kommer ur ../../gatukant.ts --------------------
type Bit = { a: P2; b: P2; w: number; gata: boolean; grupp: number; l: number; ux: number; uz: number; fri: boolean; spar: number; /** En rondells ring: den har ingen början, så läget i sidled får inte byta håll. */ ring: boolean }
const BREDD: Record<string, number> = { residential: 3, tertiary: 4, unclassified: 3, service: 2.2, cycleway: 1.5, path: 1.25, footway: 0.9, pedestrian: 2 }
const RUTA = 12, nyckel = (i: number, j: number) => (i + 500) * 1000 + j + 500
interface Nat { bitar: Bit[]; rutor: Map<number, Bit[]>; /** Så långt från ett hörn rundas det, meter. */ mjuk: number }
/** En väg som linje i husramen. `w` = halva bredden, en för hela eller en per punkt. `spar` = hur mycket hjulspårens läge dras ihop (1 på Rallarringen), 0 = inga spår. */
export interface Vaglinje { linje: P2[]; w: number | number[]; sort: 'gata' | 'vag' | 'stig'; spar?: number }
/** gata = Rallarringen, som bara behöver linjen för hjulspåren, vag = asfalt, stig = grus. */
export interface Vagnat { gata: Nat; vag: Nat; stig: Nat }
const imot = (x: number, z: number, p: readonly P2[]) => { let i = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > z !== p[b][1] > z && x < ((p[b][0] - p[a][0]) * (z - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) i = !i; return i }
/** `avlasta` = asfaltytor vars kant är avläst: där gäller den i stället för linjens bredd. */
export function vagnat(linjer: Vaglinje[], avlasta: P2[][], mjuk = 2.4): Vagnat {
  const nat = (): Nat => ({ bitar: [], rutor: new Map(), mjuk }), ut: Vagnat = { gata: nat(), vag: nat(), stig: nat() }
  let grupp = 0
  // En väg som är delad i två i kartan ska inte bukta ut i skarven: de får samma grupp
  const andar: { p: P2; u: P2; grupp: number }[] = [], samma: number[] = [], rot = (g: number): number => (samma[g] === undefined ? g : rot(samma[g]))
  for (const { linje: l, w: W, sort, spar = 0 } of linjer) {
    const till = ut[sort], gata = sort === 'gata', ring = !gata && l.length > 8 && Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) < 0.1
    grupp++
    const forsta = grupp
    let fx = 0, fz = 0
    for (let i = 1; i < l.length; i++) {
      const [ax, az] = l[i - 1], [bx, bz] = l[i], n = Math.hypot(bx - ax, bz - az)
      if (n < 0.01) continue
      const ux = (bx - ax) / n, uz = (bz - az) / n
      if (i > 1 && ux * fx + uz * fz < 0.94) grupp++
      fx = ux; fz = uz
      // Korta bitar: där gatan är avläst i flygfotot gäller den kanten i stället för linjens bredd
      const k = sort === 'vag' || typeof W !== 'number' ? Math.max(1, Math.round(n / 2)) : 1
      for (let q = 0; q < k; q++) {
        const a: P2 = [ax + ((bx - ax) * q) / k, az + ((bz - az) * q) / k], b: P2 = [ax + ((bx - ax) * (q + 1)) / k, az + ((bz - az) * (q + 1)) / k], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2
        till.bitar.push({ a, b, w: typeof W === 'number' ? W : W[i - 1] + ((W[i] - W[i - 1]) * (q + 0.5)) / k, gata, grupp, l: n / k, ux, uz, fri: !avlasta.some((p) => imot(mx, mz, p)), spar: gata ? 1 : spar, ring })
      }
    }
    if (gata || l.length < 2) continue
    const rikt = (a: P2, b: P2): P2 => { const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / n, (b[1] - a[1]) / n] }, n = l.length
    for (const [p, u, g] of [[l[0], rikt(l[0], l[1]), forsta], [l[n - 1], rikt(l[n - 1], l[n - 2]), grupp]] as [P2, P2, number][]) {
      for (const e of andar) if (Math.hypot(e.p[0] - p[0], e.p[1] - p[1]) < 0.1 && e.u[0] * u[0] + e.u[1] * u[1] < -0.9 && rot(e.grupp) !== rot(g)) samma[rot(g)] = rot(e.grupp)
      andar.push({ p, u, grupp: g })
    }
  }
  for (const n of [ut.vag, ut.stig]) { for (const t of n.bitar) t.grupp = rot(t.grupp); n.bitar.sort((a, b) => a.grupp - b.grupp) }
  for (const n of [ut.gata, ut.vag, ut.stig]) for (const t of n.bitar) {
    const m = t.w + Math.max(6, mjuk + 1.3)
    for (let i = Math.floor((Math.min(t.a[0], t.b[0]) - m) / RUTA); i <= Math.floor((Math.max(t.a[0], t.b[0]) + m) / RUTA); i++) for (let j = Math.floor((Math.min(t.a[1], t.b[1]) - m) / RUTA); j <= Math.floor((Math.max(t.a[1], t.b[1]) + m) / RUTA); j++) {
      const k = nyckel(i, j), l = n.rutor.get(k)
      if (l) l.push(t)
      else n.rutor.set(k, [t])
    }
  }
  return ut
}
/** En av kartans vägar i husramen, med den bredd dess slag brukar ha. Tunnlar och trappor är inga vägar på marken. */
export function kartvag(v: (typeof KARTVAGAR)[number]): Vaglinje | undefined {
  const w = BREDD[v.slag]
  if (!w || v.tunnel) return
  const gata = v.namn === 'Rallarringen', gang = v.slag === 'path' || v.slag === 'footway', sort = gata ? 'gata' : gang && v.yta !== 'asphalt' && v.yta !== 'paved' ? 'stig' : 'vag'
  return { linje: v.linje.map(iRam), w: gata ? 3.25 : sort === 'stig' ? w * 0.8 : w, sort }
}
const GATANS_VAGAR = KARTVAGAR.map(kartvag).filter((v): v is Vaglinje => !!v && v.linje.some(([x, z]) => Math.hypot(x - 25, z - 45) < 420))
/** Asfalt vars kant är avläst: där räknas inte linjens bredd. */
export const AVLAST = [...GEMENSAMT.ytor, ...EGNA_YTOR].filter((y) => y.slag === 'asfalt').map((y) => y.poly.map(iRam))
const VAGNAT = vagnat(GATANS_VAGAR, AVLAST)
/** De långa gokartbanorna, för spåren där de går över gräs. Inte i hörnet vid nr 26: där genar banan bara över några meter, och det blev två korta stumpar. */
const BANSPAR = vagnat(BANLINJER.map(({ linje }) => { const l = [...linje, linje[0]]; return { linje: l.map(([x, z]) => iRam([x, z])), w: l.map(([x, z, w]) => (x > 74 && x < 94 && z > -72 && z < -48 ? 0 : w)), sort: 'vag' as const } }), [])
export const GATLINJER = GATANS_VAGAR.map((v) => ({ linje: v.linje, w: v.w, gata: v.sort === 'gata' }))
const segment = (x: number, z: number, t: Bit) => { const wx = x - t.a[0], wz = z - t.a[1], s = klamp(wx * t.ux + wz * t.uz, 0, t.l), dx = wx - t.ux * s, dz = wz - t.uz * s; return Math.sqrt(dx * dx + dz * dz) }
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
/** Avstånd till närmaste vägkant, negativt på vägen, Rallarringen oräknad. `fria` = bara de bitar som inte är avlästa i flygfotot. */
function sdLinjer(lista: Bit[], x: number, z: number, fria: boolean, mjuk = 2.4) {
  let ut = 99, g = 99, nu = -1, wu = 99, wg = 99
  // Där stora vägar möts är hörnen vida, men en smal stig som korsar ska inte bukta ut
  const k = (a: number, b: number) => (mjuk > 2.4 ? Math.min(mjuk, 1.7 * Math.min(a, b)) : mjuk)
  const ihop = () => { const f = ut; ut = smin(ut, g, k(wu, wg)); if (g < f) wu = wg }
  for (const b of lista) {
    if (fria && !b.fri) continue
    const d = segment(x, z, b) - b.w
    if (b.grupp !== nu) { ihop(); g = 99; nu = b.grupp }
    if (d < g) { g = d; wg = b.w }
  }
  ihop()
  return ut
}

/** Meter till närmaste vägkant, 99 långt ifrån. Gångstigar räknas inte. */
export const avstVag = (x: number, z: number, { vag }: Vagnat = VAGNAT) => Math.min(sdGata(x, z), sdLinjer(vag.rutor.get(nyckel(Math.floor(x / RUTA), Math.floor(z / RUTA))) ?? [], x, z, false, vag.mjuk))

// --- Kartan ----------------------------------------------------------------------------------------------------------------------
/** Fälten. De sex första är markens sorter (resten är gräs), sedan skottat på vintern och under tak. */
export const F = { asfalt: 0, marksten: 1, sten: 2, tra: 3, grus: 4, rabatt: 5, skottat: 6, tak: 7 } as const
const SORTER: Yta[] = ['asfalt', 'marksten', 'sten', 'tra', 'grus', 'rabatt'], RACK = 1.28
const kod = (d: number) => (d <= -RACK ? 0 : d >= 1.27 ? 255 : (128.5 + d * 100) | 0)

/** En ytbit med egen färg och riktning. */
export interface Bitslag { slag: Yta; farg?: string; vrid: number; yta: number; ox: number; oz: number; typ: 'vanlig' | 'hel' | 'armerad' | 'kuller' | 'overgang' | 'korbar'; poly: P2[]; tomt: number; id: number }
/** Grus och rabatter har en egen nummerserie: tillsammans med det stenlagda blir de fler än 255. */
export const LOST = (y: { slag: Yta }) => y.slag === 'grus' || y.slag === 'rabatt'
export interface Karta {
  /** Rutnätet är tätt över tomterna och glesare utanför: styckvis linjär väg från meter till uv. */
  kx: number[]; ux: number[]; kz: number[]; uz: number[]
  b: number; h: number; X: Float32Array; Z: Float32Array
  /** asfalt, marksten, sten, trä. */
  A: Uint8Array
  /** grus, rabatt, skottat, tak. */
  B: Uint8Array
  /** Närmaste ytbit: marksten, sten, trä (255 = intill gatan, där asfaltens kant är rak), och i den sista grus eller rabatt. */
  I: Uint8Array
  /** Gatans egen karta på 0,5 m: läge i sidled från mitten, hur mycket hjulspår, avstånd till nyare asfalt, avstånd till kanten på remsan mot tomterna. */
  G: { d: Uint8Array; b: number; h: number; x0: number; z0: number; s: number }
  bitar: Bitslag[]
  /** Mitten på plattorna som ligger tvärs över gatan. */
  tvars: P2[]
  /** Kantstenens framkant mot gatan, jämnad, med rutan bakåt mot tomten till vänster eller höger (sida = 1 eller -1). */
  kanter: { p: P2[]; h: number; sida: number }[]
  /** Avståndet till kanten på en sort, i meter. */
  prov(f: number, X: number, Z: number): number
  hal: Hal
  /** Är det Rallarringens egen kant som är närmast (inte en gångväg)? */
  gatkant(X: number, Z: number): boolean
  /** Hur mycket bredare snövallarna görs där nätet är glest. */
  grov(X: number, Z: number): number
}
/** Vad en karta täcker och vad som ligger på den. Gatans egen är GATAN, och trakten runt om ritas med samma kod och en egen (trakten/omrade.ts). Allt i husramen. */
export interface Omrade {
  /** Meter per ruta i den täta mitten och utanför. */
  inne: number; ute: number
  inre: Hal; yttre: Hal
  vagar: Vagnat
  /** Ytor utanför tomterna. */
  /** `korbar` = sten där bilar kör: plogad som en väg på vintern. */
  egna: { slag: Yta; farg?: string; poly: P2[]; korbar?: boolean }[]
  tak(): P2[][]
  grov(X: number, Z: number): number
  /** Så täta är bildpunkterna i gatans egen karta (G), meter. */
  spar: number
  /** Ska formen med? Utelämnad: allt. Det som ligger helt i gatans egen karta behöver inte ritas en gång till. */
  med?(p: readonly P2[]): boolean
  /** Läggs på vägarna, före Rallarringen: rondeller, fickor och annat som är avläst för sig. `mala` lägger en form överst, -1 = gräs. */
  ovanpa?(mala: (p: readonly P2[], f: number, ut?: number, sluten?: boolean) => void, bit: (poly: P2[], slag: Yta, farg?: string) => void): Generator<void>
}
/** Marken och skogen runt om slutar i en cirkel. Bortom den ritar himlen landskapet (ljus/himmel.ts). */
export const MITT: P2 = [25, 45], RADIE = 500
const INRE = { x0: -112, x1: 166, z0: -58, z1: 186 }, YTTRE = { x0: -300, x1: 340, z0: -300, z1: 340 }
/** Det av gatans mark som alltid är kvar. Utanför tar trakten över när den är framme (trakten/mark.ts): dit ritas allt i egna föremål. Kanten går i gräs och på hela 8 m. */
export const KVAR: Hal = { x0: -112, x1: 152, z0: -56, z1: 184 }
export const iKvar = (X: number, Z: number) => X >= KVAR.x0 && X <= KVAR.x1 && Z >= KVAR.z0 && Z <= KVAR.z1

/** Husen runt om byggs så här nära gatans egna hus (gata/husB/index.ts och runtom.ts), meter. Längre bort ligger gräs och skog i stället för tomma grunder. */
export const RACKVIDD = 175
const GATANS_HUS: P2[] = [...HUSA.map((h) => h.plats.o), ...HUSB.map(({ delar: [{ poly: p }] }): P2 => [(p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2])]
/** Meter till närmaste hus på gatan (världens koordinater). */
export const avstGatan = (x: number, z: number) => Math.min(...GATANS_HUS.map((h) => Math.hypot(h[0] - x, h[1] - z)))

/** Taken: fram till dem ligger snön, och innanför är marken torr. `runtom` = husen utan nummer här i närheten också. */
export function takytor(runtom = true): P2[][] {
  const ut: P2[][] = []
  const egna = new Set([...HUSA, ...HUSB].map((h) => h.nr))
  for (const h of HUSA) {
    const r = (x0: number, x1: number, z0: number, z1: number) => ut.push([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([X, Z]) => iRam(iVarlden(h.plats, X, Z))))
    r(-0.57, 10.54, -11.2, 0.77); r(-0.1, 6.4, 0, 3.21)
    if (h.garage && h.garage.slag !== 'inget') r(h.garage.X0 ?? -4.1, 0, h.garage.Z0 ?? -10.6, h.garage.Z1 ?? 0.4)
    if (h.bakut) r(h.bakut.X0, h.bakut.X1, -10.4 - h.bakut.djup, -10.4)
    for (const t of h.tillbyggt ?? []) ut.push(t.poly.map(([X, Z]) => iRam(iVarlden(h.plats, X, Z))))
  }
  for (const h of HUSB) for (const d of h.delar) ut.push(d.poly.map(iRam))
  for (const t of TOMTER) for (const b of t.bodar) ut.push(b.poly.map(iRam))
  if (runtom) for (const b of karta.byggnader as { nr?: number; horTill?: number; kontur: number[][] }[]) {
    const mitt = (q: 0 | 1) => b.kontur.reduce((s, p) => s + p[q], 0) / b.kontur.length
    if (!egna.has((b.nr ?? b.horTill)!) && avstGatan(mitt(0), mitt(1)) <= RACKVIDD) ut.push(b.kontur.map(iRam))
  }
  return ut
}

/** Är det Rallarringens egen kant som är närmast (inte en gångväg)? */
const gatkant = (x: number, z: number) => sdGata(x, z) < 3.25
/** Riktningen som flest kanter följer, inom ett kvarts varv. */
function riktning(p: P2[]) {
  let a = 0, b = 0
  p.forEach((q, i) => { const r = p[(i + 1) % p.length], dx = r[0] - q[0], dz = r[1] - q[1], l = Math.hypot(dx, dz), t = Math.atan2(dz, dx) * 4; a += l * l * Math.cos(t); b += l * l * Math.sin(t) })
  return Math.atan2(b, a) / 4
}
const areal = (p: P2[]) => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1] }, 0)) / 2

let senaste: Karta | undefined
type Paus = () => Promise<void> | void
const RING: P2[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2], [3, 1], [3, -1], [-3, 1], [-3, -1], [1, 3], [-1, 3], [1, -3], [-1, -3]]
const GATAN = (kval: Kvalitet): Omrade => { const grov = kval === 'hog' ? 1 : kval === 'mellan' ? 1.5 : 2.1; return { inne: kval === 'hog' ? 0.2 : kval === 'mellan' ? 0.25 : 0.3, ute: kval === 'hog' ? 1.25 : 2.5, inre: INRE, yttre: YTTRE, vagar: VAGNAT, egna: EGNA_YTOR.map((y) => ({ ...y, poly: y.poly.map(iRam) })), tak: takytor, grov: () => grov, spar: 0.5 } }
/** Bygger kartan. Med `paus` släpps webbläsaren fram mellan stegen. */
function* bygg(hal: Hal, omr: Omrade): Generator<void, Karta> {
  const { inne, ute, inre, yttre, vagar, med = () => true } = omr, INRE = inre, YTTRE = yttre
  const axel = (a: number, b: number, c: number, d: number) => {
    const n = [Math.round((b - a) / ute), Math.round((c - b) / inne), Math.round((d - c) / ute)], sum = n[0] + n[1] + n[2], k = [a, b, c, d], u = [0, n[0] / sum, (n[0] + n[1]) / sum, 1], P = new Float32Array(sum)
    for (let i = 0; i < sum; i++) { const v = (i + 0.5) / sum, q = v < u[1] ? 0 : v < u[2] ? 1 : 2; P[i] = k[q] + ((v - u[q]) / (u[q + 1] - u[q])) * (k[q + 1] - k[q]) }
    /** Meter -> plats i raden (0 = första punktens mitt). */
    const ix = (v: number) => { const q = v < k[1] ? 0 : v < k[2] ? 1 : 2; return (u[q] + ((v - k[q]) / (k[q + 1] - k[q])) * (u[q + 1] - u[q])) * sum - 0.5 }
    return { k, u, P, ix, n: sum }
  }
  const ax = axel(YTTRE.x0, INRE.x0, INRE.x1, YTTRE.x1), az = axel(YTTRE.z0, INRE.z0, INRE.z1, YTTRE.z1), b = ax.n, h = az.n, X = ax.P, Z = az.P
  const A = new Uint8Array(b * h * 4), B = new Uint8Array(b * h * 4), I = new Uint8Array(b * h * 4), bitar: Bitslag[] = [], antal = [0, 0]
  const falt = (f: number) => (f < 4 ? A : B)
  // Ett enda arbetsfält som återanvänds
  const D2 = new Float32Array(b * h), IN = new Uint8Array(b * h)
  const ruta = { i0: 0, i1: 0, j0: 0, j1: 0 }
  const topp = (v: number, n: number) => (v < 0 ? 0 : v > n - 1 ? n - 1 : v)
  /** Avstånd i kvadrat till konturen (D2) och vad som är innanför (IN), i rutan runt formen. */
  const rastrera = (p: readonly P2[], sluten: boolean, ut: number) => {
    const R = RACK + ut + 0.02
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
    for (const [x, z] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z }
    const i0 = topp(Math.floor(ax.ix(x0 - R)), b), i1 = topp(Math.ceil(ax.ix(x1 + R)), b), j0 = topp(Math.floor(az.ix(z0 - R)), h), j1 = topp(Math.ceil(az.ix(z1 + R)), h)
    Object.assign(ruta, { i0, i1, j0, j1 })
    for (let j = j0; j <= j1; j++) { D2.fill(R * R, j * b + i0, j * b + i1 + 1); IN.fill(0, j * b + i0, j * b + i1 + 1) }
    const n = p.length
    for (let e = sluten ? 0 : 1; e < n; e++) {
      const [px, pz] = p[(e + n - 1) % n], [qx, qz] = p[e], ex = qx - px, ez = qz - pz, l2 = ex * ex + ez * ez || 1e-9
      const ja = Math.max(j0, Math.floor(az.ix(Math.min(pz, qz) - R))), jb = Math.min(j1, Math.ceil(az.ix(Math.max(pz, qz) + R)))
      for (let j = ja; j <= jb; j++) {
        const z = Z[j], wz = z - pz
        // Den del av kanten som är inom räckhåll från raden
        let ta = 0, tb = 1
        if (Math.abs(ez) > 1e-6) { ta = klamp((wz - R) / ez); tb = klamp((wz + R) / ez) }
        const xa = px + ex * ta, xb = px + ex * tb, ia = Math.max(i0, Math.floor(ax.ix(Math.min(xa, xb) - R))), ib = Math.min(i1, Math.ceil(ax.ix(Math.max(xa, xb) + R)))
        for (let i = ia, k = j * b + ia; i <= ib; i++, k++) {
          const wx = X[i] - px, t = klamp((wx * ex + wz * ez) / l2), dx = wx - ex * t, dz = wz - ez * t, d = dx * dx + dz * dz
          if (d < D2[k]) D2[k] = d
        }
      }
    }
    if (sluten) for (let j = j0; j <= j1; j++) {
      const z = Z[j], xs: number[] = []
      for (let e = 0, f = n - 1; e < n; f = e++) if (p[e][1] > z !== p[f][1] > z) xs.push(((p[f][0] - p[e][0]) * (z - p[e][1])) / (p[f][1] - p[e][1]) + p[e][0])
      xs.sort((a, c) => a - c)
      for (let q = 0; q + 1 < xs.length; q += 2) { const ia = Math.max(i0, Math.ceil(ax.ix(xs[q]))), ib = Math.min(i1, Math.floor(ax.ix(xs[q + 1]))); if (ib >= ia) IN.fill(1, j * b + ia, j * b + ib + 1) }
    }
  }
  /** Lägger en form överst: dess egen sort får den, alla andra backar. falt = -1 är gräs, 6 och 7 läggs bara till. */
  const mala = (p: readonly P2[], f: number, id = 0, ut = 0, sluten = true) => {
    rastrera(p, sluten, ut)
    for (let j = ruta.j0; j <= ruta.j1; j++) for (let i = ruta.i0, k = j * b + i; i <= ruta.i1; i++, k++) {
      const d = Math.sqrt(D2[k]), s = kod((IN[k] ? d : -d) + ut)
      if (s) lagg(k * 4, f, s, id)
    }
  }
  const lagg = (k: number, f: number, s: number, id: number) => {
    if (f >= 0) {
      const M = falt(f), n = k + (f & 3)
      // Två ytor av samma sort: den som ritas sist ligger överst
      if (id && f > 0 && f < 6 && (s > M[n] || s >= 128)) I[k + (f < 4 ? f - 1 : 3)] = id
      if (s > M[n]) M[n] = s
      if (f > 5) return
    }
    const m = s ? 256 - s : 255
    for (let g = 0; g < 6; g++) if (g !== f) { const M = g < 4 ? A : B, n = k + (g & 3); if (M[n] > m) M[n] = m }
  }
  const bit = (poly: P2[], slag: Yta, farg: string | undefined, tomt: number, typ: Bitslag['typ'] = 'vanlig') => bitI(poly.map(iRam), slag, farg, tomt, typ)
  const bitI = (p: P2[], slag: Yta, farg: string | undefined, tomt: number, typ: Bitslag['typ'] = 'vanlig') => {
    const egen = riktning(p), id = Math.min(254, ++antal[LOST({ slag }) ? 1 : 0])
    // Samma läggning fortsätter genom carport, uppfart och gång när de ligger nästan lika
    const lik = tomt && !LOST({ slag }) ? bitar.find((q) => q.tomt === tomt && q.slag === slag && Math.abs(Math.sin((q.vrid - egen) * 2)) < 0.4) : undefined, v = lik?.vrid ?? egen, [ox, oz] = lik ? [lik.ox, lik.oz] : p[0]
    bitar.push({ slag, farg, vrid: v, yta: areal(p), ox, oz, typ, poly: p, tomt, id })
    return { p, id }
  }

  // Husen har en smal grusremsa längs väggarna, som på gatan utanför nr 66
  const tak = omr.tak().filter(med)
  for (const t of tak) { mala(t, F.tak); yield }
  for (const t of tak) { mala(t, F.grus, 0, -0.12); yield }
  // Vägar som bara finns som linjer, sedan de avlästa ytorna i ritordning
  for (const [n, f] of [[vagar.stig, F.grus], [vagar.vag, F.asfalt]] as const) {
    for (const [k, l] of n.rutor) {
      const ri = (Math.floor(k / 1000) - 500) * RUTA, rj = ((k % 1000) - 500) * RUTA, i0 = topp(Math.ceil(ax.ix(ri)), b), i1 = topp(Math.ceil(ax.ix(ri + RUTA)) - 1, b), j0 = topp(Math.ceil(az.ix(rj)), h), j1 = topp(Math.ceil(az.ix(rj + RUTA)) - 1, h)
      if (!l.some((q) => q.fri) || !med([[ri, rj], [ri + RUTA, rj], [ri + RUTA, rj + RUTA], [ri, rj + RUTA]])) continue
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const s = kod(-sdLinjer(l, X[i], Z[j], true, n.mjuk)); if (s) lagg((j * b + i) * 4, f, s, 0) }
      yield
    }
  }
  if (omr.ovanpa) yield* omr.ovanpa((p, f, ut = 0, sluten = true) => mala(p, f, 0, ut, sluten), (p, slag, farg) => { const q = bitI(p, slag, farg, 0); mala(p, F[slag as keyof typeof F], q.id) })
  // Ön mitt i gatan: gräs, och längst ut den armerade remsan. Läggningen följer den sida som är närmast
  if (med(ON)) {
    const sidor = GEMENSAMT.gatan.sidor.map(([a, c]) => bit([a, c, [(a[0] + c[0]) / 2 + 0.1, (a[1] + c[1]) / 2]], 'sten', undefined, 0, 'armerad')), linjer = sidor.map(({ p: [a, c] }) => { const l = Math.hypot(c[0] - a[0], c[1] - a[1]); return [a[0], a[1], (c[1] - a[1]) / l, (a[0] - c[0]) / l] })
    rastrera(ON, true, REMSA)
    for (let j = ruta.j0; j <= ruta.j1; j++) for (let i = ruta.i0, k = j * b + i; i <= ruta.i1; i++, k++) {
      const d = IN[k] ? Math.sqrt(D2[k]) : -Math.sqrt(D2[k]), s = kod(Math.min(d, REMSA - d))
      if (!s) continue
      let bast = 1e9, id = 0
      linjer.forEach(([x, z, nx, nz], n) => { const e = Math.abs((X[i] - x) * nx + (Z[j] - z) * nz); if (e < bast) { bast = e; id = sidor[n].id } })
      lagg(k * 4, F.sten, s, id)
    }
    yield
  }
  for (const y of omr.egna) if (med(y.poly)) { const q = bitI(y.poly, y.slag, y.farg, 0, y.korbar ? 'korbar' : 'vanlig'); mala(q.p, F[y.slag as keyof typeof F], q.id) }
  for (const y of GEMENSAMT.ytor) {
    // Triangelns stora jordyta är nygrävd i flygfotot men gräs i filmen och runt nr 66: den har vuxit igen
    if (y.slag === 'rabatt' && areal(y.poly) > 60 || !med(y.poly.map(iRam))) continue
    // Plattorna över gatan vid infarten är gulare
    const q = bit(y.poly, y.slag, y.farg, 0, y.slag === 'sten' ? 'overgang' : 'vanlig')
    mala(q.p, y.slag === 'gras' ? -1 : F[y.slag], q.id)
    yield
  }
  // Marken i carportar och framför garage är stenlagd även där taket skymmer den i flygfotot
  for (const x of HUSA) if (x.garage && x.garage.slag !== 'inget') {
    const { X0 = -4.1, Z0 = -10.6, Z1 = 0.4 } = x.garage, p = [[X0 + 0.3, Z0 + 0.4], [0, Z0 + 0.4], [0, Z1], [X0 + 0.3, Z1]].map(([u, v]) => iVarlden(x.plats, u, v))
    if (!med(p.map(iRam))) continue
    const q = bit(p, 'marksten', undefined, x.nr)
    mala(q.p, F.marksten, q.id)
  }
  for (const x of HUSB) for (const d of x.delar) if ((d.anvandning === 'carport' || d.anvandning === 'garage') && med(d.poly.map(iRam))) { const q = bit(d.poly, 'marksten', undefined, x.nr); mala(q.p, F.marksten, q.id, -0.4) }
  for (const t of TOMTER) {
    for (const y0 of t.ytor) {
      if (!med(y0.poly.map(iRam))) continue
      // En ljusgrå rabatt är täckt med sten
      const y = y0.slag === 'rabatt' && y0.farg && parseInt(y0.farg.slice(1, 3), 16) > 128 ? { ...y0, slag: 'grus' as Yta } : y0
      const ljus = y.farg && /^#(ED|A39|8D8|9C9)/i.test(y.farg), q = bit(y.poly, y.slag, y.farg, t.nr, y.slag === 'sten' && areal(y.poly) < 0.6 ? 'hel' : y.slag === 'grus' && (ljus || t.nr === 62) ? 'kuller' : 'vanlig')
      mala(q.p, y.slag === 'gras' ? -1 : F[y.slag], q.id)
      yield
    }
  }
  // Gatan sist, så att allt på tomterna slutar i samma räta linje. Intill den är asfaltens kant rak även i materialet
  rastrera(UTE, false, 0)
  const { i0: gi0, i1: gi1, j0: gj0, j1: gj1 } = ruta
  for (let j = gj0; j <= gj1; j++) {
    if (j % 120 === 0) yield
    for (let i = gi0, k = (j * b + i) * 4; i <= gi1; i++, k += 4) {
      const d = sdGata(X[i], Z[j])
      if (d >= RACK) continue
      lagg(k, F.asfalt, kod(-d), 0)
      if (d > -0.5 && d < 0.5 && A[k + 3] < 78) I[k + 2] = 255
    }
  }
  yield
  /** Där två ytor av samma sort möts är avståndet till kanten noll fast det inte finns någon kant där. Lyft sådana dalar: punkter som inte har någon annan yta i närheten. */
  function* fyll(f: number): Generator<void> {
    const M = falt(f), q = f & 3, golv = f > 5 ? 104 : 118, andra = f > 5 ? [] : ([[A, 0], [A, 1], [A, 2], [A, 3], [B, 0], [B, 1]] as const).filter((_, i) => i !== f), i0 = topp(Math.ceil(ax.ix(INRE.x0)), b) + 3, i1 = topp(Math.floor(ax.ix(INRE.x1)), b) - 3, j0 = topp(Math.ceil(az.ix(INRE.z0)), h) + 3, j1 = topp(Math.floor(az.ix(INRE.z1)), h) - 3, ring = RING.map(([x, z]) => (z * b + x) * 4), na = andra.length
    for (let j = j0; j <= j1; j++) {
      if (j % 200 === 0) yield
      igen: for (let i = i0, n = j * b + i0; i <= i1; i++, n++) {
        const k = n * 4, v = M[k + q]
        if (v < golv || v > 164) continue
        for (let g = 0; g < 20; g++) if (M[k + ring[g] + q] < golv) continue igen
        if (f === 0 && avstRekt(X[i], Z[j], hal) < 8 && !andraSidan(X[i], Z[j])) continue // där går asfalten ihop med den färdiga ytans
        for (let g = 0; g < na; g++) if (andra[g][0][k + andra[g][1]] > 137) continue igen
        M[k + q] = 165
        for (let g = 0; g < na; g++) if (andra[g][0][k + andra[g][1]] > 91) andra[g][0][k + andra[g][1]] = 91
      }
    }
  }
  /** Smala glipor mellan sten och asfalt finns inte på riktigt: de båda möts på mitten, och vid gatan går stenen ända fram. Bredare än `max` meter är de på riktigt. */
  function* glipor(max: number): Generator<void> {
    for (let k = 0; k < A.length; k += 4) {
      if (k % 400000 === 0) yield
      const v = A[k], s = Math.max(A[k + 1], A[k + 2])
      if (v < 50 || s < 50 || v > 178 || s > 178) continue
      const glipa = (256 - v - s) / 100, w = 1 - mjuk(max * 0.56, max, glipa)
      if (w <= 0 || glipa <= 0) continue
      const n = k / 4, i = n % b, j = (n / b) | 0, vid = sdGata(X[i], Z[j]) < 1.3, m = vid ? v - 128 : (v - s) / 2, f = A[k + 1] >= A[k + 2] ? 1 : 2
      if (vid && i < b - 1 && j < h - 1) {
        // I hörnet där en gång möter gräset vid gatan är det också nära till båda, men där är ingen glipa: den har stenen och gatan mitt emot varandra
        const lx = X[i + 1] - X[i], lz = Z[j + 1] - Z[j], g = (q: number, l: number) => (A[k + q + l] - A[k + q]), ax_ = g(0, 4) / lx, az_ = g(0, b * 4) / lz, sx = g(f, 4) / lx, sz = g(f, b * 4) / lz
        if (ax_ * sx + az_ * sz > -0.6 * Math.hypot(ax_, az_) * Math.hypot(sx, sz)) continue
      }
      const nv = Math.max(v, Math.round(v + (128 + m - v) * w)), ns = Math.max(s, Math.round(s + (128 - m - s) * w))
      A[k] = Math.min(255, nv); A[k + f] = Math.min(255, ns)
      const o = 256 - Math.max(nv, ns)
      for (const [M, g] of [[A, 3], [B, 0], [B, 1]] as const) if (M[k + g] > o) M[k + g] = o
    }
  }
  yield* glipor(0.8)
  yield
  const prov = (f: number, x: number, z: number) => {
    const u = klamp(ax.ix(x), 0, b - 1.001), v = klamp(az.ix(z), 0, h - 1.001), i = Math.floor(u), j = Math.floor(v), s1 = u - i, t = v - j, M = falt(f), k = (j * b + i) * 4 + (f & 3), r = b * 4
    return ((M[k] * (1 - s1) + M[k + 4] * s1) * (1 - t) + (M[k + r] * (1 - s1) + M[k + r + 4] * s1) * t - 128) / 100
  }
  // Bortom kartan gäller dess yttersta rad: i trakten är den gräs, så att ingen väg blir ett band ut till skogens slut
  if (omr.med) for (let j = 0; j < h; j++) for (let i = 0; i < b; i += j && j < h - 1 ? b - 1 : 1) { A.fill(0, (j * b + i) * 4, (j * b + i) * 4 + 4); B.fill(0, (j * b + i) * 4, (j * b + i) * 4 + 2) }
  yield* fyll(1); yield* fyll(2)
  // Kantstenen ligger i en jämn linje, och asfalten går precis fram till den
  const kanter: Karta['kanter'] = []
  for (const { linje, h: hh } of KANTSTEN) {
    const p = linje.map(iRam), rad: P2[] = []
    if (!med(p)) continue
    for (let i = 1; i < p.length; i++) {
      const [a, c] = [p[i - 1], p[i]], l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(l / 0.5)), nx = -(c[1] - a[1]) / l, nz = (c[0] - a[0]) / l
      for (let s = i === 1 ? 0 : 1; s <= n; s++) {
        const x = a[0] + ((c[0] - a[0]) * s) / n, z = a[1] + ((c[1] - a[1]) * s) / n
        let bast = 0, minst = 1e9
        for (let o = -1; o <= 1; o += 0.05) { const d = Math.abs(prov(F.asfalt, x + nx * o, z + nz * o)) + Math.abs(o) * 0.02; if (d < minst) { minst = d; bast = o } }
        if (minst < 0.12) rad.push([x + nx * bast, z + nz * bast])
      }
    }
    for (let v = 0; v < 24; v++) { const f = rad.map((q) => q.slice() as unknown as P2); for (let i = 1; i < rad.length - 1; i++) if (avstRekt(f[i][0], f[i][1], hal) > 0.6) rad[i] = [f[i][0] * 0.5 + (f[i - 1][0] + f[i + 1][0]) * 0.25, f[i][1] * 0.5 + (f[i - 1][1] + f[i + 1][1]) * 0.25] }
    if (rad.length < 3) continue
    // På vilken sida ligger gatan?
    let vag = 0
    const nor = rad.map((_, i): P2 => { const a = rad[Math.max(0, i - 1)], c = rad[Math.min(rad.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [-(c[1] - a[1]) / l, (c[0] - a[0]) / l] })
    rad.forEach((q, i) => { vag += prov(F.asfalt, q[0] + nor[i][0] * 0.5, q[1] + nor[i][1] * 0.5) - prov(F.asfalt, q[0] - nor[i][0] * 0.5, q[1] - nor[i][1] * 0.5) })
    const sida = vag > 0 ? 1 : -1
    kanter.push({ p: rad, h: hh, sida })
    // Bakom stenen är det gräs eller sten, utom där en uppfart i asfalt går ut
    const fri = rad.map((q, i) => prov(F.asfalt, q[0] - nor[i][0] * sida * 1.15, q[1] - nor[i][1] * sida * 1.15) < 0 && i > 0 && i < rad.length - 1)
    rastrera(rad, false, 0)
    const { i0, i1, j0, j1 } = ruta
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const n = j * b + i
      if (D2[n] > 1.5 || (avstRekt(X[i], Z[j], hal) < 0 && !andraSidan(X[i], Z[j]))) continue
      let d = 9, e = 0, tt = 0, sx = 0
      for (let q = 1; q < rad.length; q++) { const a = rad[q - 1], c = rad[q], ex = c[0] - a[0], ez = c[1] - a[1], wx = X[i] - a[0], wz = Z[j] - a[1], t = klamp((wx * ex + wz * ez) / (ex * ex + ez * ez)), m = Math.hypot(wx - ex * t, wz - ez * t); if (m < d) { d = m; e = q; tt = t; sx = wx * -ez + wz * ex } }
      if (!fri[e - 1] || !fri[e] || (e === 1 && tt === 0) || (e === rad.length - 1 && tt === 1)) continue
      if (d < 0.5) I[n * 4 + 2] = 255
      const s = kod((sx * sida > 0 ? d : -d) + 0.05), k = n * 4, forr = A[k]
      if (d > 0.9 && forr >= 128 === s >= 128) continue
      A[k] = 0
      if (s >= 128 && forr < 128) lagg(k, F.asfalt, Math.max(s, 129), 0)
      else A[k] = s
    }
    yield
  }
  // Små gräsöar som blivit kvar mellan stenläggning och asfalt finns inte: vid gatan går stenen ända fram, annars är det asfalt
  {
    const sedd = new Uint8Array(b * h), kvar: number[] = [], oar: number[] = [], bar = (n: number) => { const q = n * 4; return A[q] > 0 && A[q] < 128 && A[q + 1] < 128 && A[q + 2] < 128 && A[q + 3] < 128 && B[q] < 128 && B[q + 1] < 128 }, ruta1 = inne * inne, steg4 = [1, -1, b, -b]
    for (let j = 2; j < h - 2; j++) {
      if (j % 200 === 0) yield
      if (Z[j] < INRE.z0 || Z[j] > INRE.z1) continue
      for (let i = 2; i < b - 2; i++) {
        const n = j * b + i
        if (sedd[n] || X[i] < INRE.x0 || X[i] > INRE.x1 || !bar(n)) continue
        kvar.length = 0; kvar.push(n); sedd[n] = 1
        let hel = true
        for (let q = 0; q < kvar.length; q++) for (let e = 0; e < 4; e++) { const m = kvar[q] + steg4[e]; if (sedd[m]) continue; if (bar(m)) { sedd[m] = 1; kvar.push(m) } else if (A[m * 4] === 0) hel = false }
        if (hel && kvar.length * ruta1 < 0.9) oar.push(...kvar)
      }
    }
    for (const n of oar) {
      const k = n * 4, f = A[k + 1] >= A[k + 2] ? F.marksten : F.sten
      if (sdGata(X[n % b], Z[(n / b) | 0]) > 1.3) lagg(k, F.asfalt, 165, 0)
      else if (I[k + f - 1]) lagg(k, f, Math.min(165, 256 - A[k]), I[k + f - 1])
    }
    yield* fyll(0)
  }
  yield
  // Gatans kanter och remsor har målats över ändarna på plattorna som ligger tvärs över den: de ska nå hela vägen, och sluta där stenläggningen tar vid
  for (const y of bitar) if (y.typ === 'overgang') mala(y.poly, F.sten, y.id)
  // Skottat på vintern: uppfarterna och gångarna fram till gatan, och en gång från varje dörr
  for (const y of bitar) {
    // Plattorna tvärs över gatan plogas med den, annars räknas de som gräs och får en vall på sig
    if (y.typ === 'overgang' || y.typ === 'korbar') { mala(y.poly, F.skottat, 0, y.typ === 'korbar' ? -0.1 : 0.25); continue }
    if (!y.tomt || y.typ === 'hel') continue
    const mx = y.poly.reduce((s, q) => s + q[0], 0) / y.poly.length, mz = y.poly.reduce((s, q) => s + q[1], 0) / y.poly.length
    let vid = 99
    if (y.slag === 'sten') for (const t of VAGNAT.gata.bitar) vid = Math.min(vid, segment(mx, mz, t) - t.w)
    if (y.slag === 'marksten' || y.slag === 'asfalt' || (y.slag === 'sten' && vid < 9)) mala(y.poly, F.skottat, 0, -0.06)
    yield
  }
  yield
  const las = (f: number, x: number, z: number) => { const i = topp(Math.round(ax.ix(x)), b), j = topp(Math.round(az.ix(z)), h); return falt(f)[(j * b + i) * 4 + (f & 3)] }
  // Ingen gång går genom en häck, även om gatan är närmast åt det hållet
  const hackar = TOMTER.flatMap((t) => t.hackar.map((q) => q.linje.map(iRam))), sida = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const genomHack = (a: P2, b: P2) => hackar.some((l) => l.some((d, i) => i > 0 && sida(a, b, l[i - 1]) * sida(a, b, d) < 0 && sida(l[i - 1], d, a) * sida(l[i - 1], d, b) < 0))
  const gang = (dorr: P2, ut: P2) => {
    // Närmaste redan rensade mark i riktning mot gatan
    let bast = 99, till: P2 = [dorr[0] + ut[0] * 4, dorr[1] + ut[1] * 4]
    const ra = Math.atan2(ut[1], ut[0])
    for (let r = 1.2; r < 15 && bast > 98; r += 0.4) for (let a = 0; a <= 12; a++) for (const s of [1, -1]) {
      const v = ra + (s * a * Math.PI) / 26, x = dorr[0] + Math.cos(v) * r, z = dorr[1] + Math.sin(v) * r
      if (bast > 98 && (las(F.skottat, x, z) > 175 || las(F.asfalt, x, z) > 135) && !genomHack(dorr, [x, z])) { bast = r; till = [x, z] }
    }
    mala([dorr, till], F.skottat, 0, 0.62, false)
    return till
  }
  if (!omr.med) dorrgangar.length = 0
  for (const x of HUSA) { if (omr.med) break; const a = iRam(iVarlden(x.plats, 5, 0.8)), c = iRam(iVarlden(x.plats, 5, 3)), l = Math.hypot(c[0] - a[0], c[1] - a[1]), ut: P2 = [(c[0] - a[0]) / l, (c[1] - a[1]) / l]; mala([a, c], F.skottat, 0, 0.7, false); dorrgangar.push({ nr: x.nr, dorr: a, mitt: gang(c, ut), ut }); yield }
  for (const x of HUSB) if (x.entre?.p && !omr.med) {
    const p = iRam(x.entre.p), k = x.delar[0].poly.map(iRam), c = [0, 1].map((i) => k.reduce((s, q) => s + q[i], 0) / k.length), l = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1, ut: P2 = [(p[0] - c[0]) / l, (p[1] - c[1]) / l]
    dorrgangar.push({ nr: x.nr, dorr: p, mitt: gang(p, ut), ut })
  }
  yield* fyll(F.skottat)
  // Framför nr 12 ligger det färdiga snötäcket (mark/sno.ts) också över gången: då är marken under vit, så att inga plattor lyser fram i täckets skarvar. Vid rutans kant tar det slut
  for (let j = 0; j < h; j++) if (Z[j] > hal.z0 && Z[j] < hal.z1) for (let i = 0; i < b; i++) if (X[i] > hal.x0 && X[i] < hal.x1 && andraSidan(X[i], Z[j])) { const q = (j * b + i) * 4 + 2; B[q] = Math.min(B[q], kod(1.27 - 1.62 * mjuk(-0.3, -0.9, avstRekt(X[i], Z[j], hal)))) }

  // Gatans egen karta: läge i sidled för hjulspår och skarvar
  const s = omr.spar, gb = Math.round((INRE.x1 - INRE.x0) / s), gh = Math.round((INRE.z1 - INRE.z0) / s), g = new Uint8Array(gb * gh * 4), ny = GEMENSAMT.lagningar.filter((p) => areal(p) > 4).map((p) => p.map(iRam))
  const hornfri = (p: P2[], x: number, z: number) => { let d = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ex = p[i][0] - p[j][0], ez = p[i][1] - p[j][1], wx = x - p[j][0], wz = z - p[j][1], t = klamp((wx * ex + wz * ez) / (ex * ex + ez * ez || 1)); d = Math.min(d, Math.hypot(wx - ex * t, wz - ez * t)) } return imot(x, z, p) ? d : -d }
  for (let k = 0; k < g.length; k += 4) g[k] = 128
  const sparvagar = new Map(vagar.gata.rutor)
  for (const [k, l] of vagar.vag.rutor) { const q = l.filter((t) => t.spar); if (q.length) sparvagar.set(k, [...sparvagar.get(k) ?? [], ...q]) }
  for (const [k, gator] of sparvagar) {
    const ri = Math.floor(k / 1000) - 500, rj = (k % 1000) - 500, n = RUTA / s, i0 = Math.round((ri * RUTA - INRE.x0) / s), j0 = Math.round((rj * RUTA - INRE.z0) / s)
    for (let j = Math.max(0, j0); j < Math.min(gh, j0 + n); j++) for (let i = Math.max(0, i0); i < Math.min(gb, i0 + n); i++) {
      const x = INRE.x0 + (i + 0.5) * s, z = INRE.z0 + (j + 0.5) * s
      let d1 = 99, d2 = 99, m: Bit | undefined
      for (const q of gator) { const d = segment(x, z, q) * q.spar; if (d < d1) { if (m && m.grupp !== q.grupp) d2 = d1; d1 = d; m = q } else if (d < d2 && q.grupp !== m!.grupp) d2 = d }
      // Traktens karta är grövre: läget måste fortsätta en ruta utanför spåren, annars trycks de ihop till smala falska spår i vägkanten
      if (!m || d1 > (omr.med ? 5.6 : 4.4)) continue
      // Läget i sidled räknas åt samma håll som i mark/sno.ts, så att spåren går ihop
      const lat = ((x - m.a[0]) * -m.uz + (z - m.a[1]) * m.ux) * (m.ux < -0.3 && !m.ring ? -1 : 1) * m.spar, p = (j * gb + i) * 4
      g[p] = klamp(Math.round(128 + lat * 31), 0, 255)
      g[p + 1] = Math.round(255 * (omr.med ? mjuk(0.5, 2, d2 - d1) : mjuk(0.1, 1.1, d2 - d1)) * mjuk(4.2, 3.6, d1))
      // Remsan närmast de jämna numren på västra gatan är lagd senare och mörkare, liksom den avlästa långa lagningen
      let nd = m.gata && x > 30 && x < 104 && Math.abs(z - 9) < 7 ? Math.min(-(lat + 1.22 + 0.0125 * Math.min(x, 45)), 104 - x) : -9
      // (den långa lagningen smalnar av mot den färdiga ytan, där den inte finns)
      for (const q of ny) nd = Math.max(nd, hornfri(q, x, z) - 2.6 * mjuk(11, 1, avstRekt(x, z, hal)))
      g[p + 2] = kod(nd)
    }
    yield
  }
  // Där en lång gokartbana går över gräs är det kartarnas spår
  for (const [k, l] of BANSPAR.vag.rutor) {
    const n = RUTA / s, i0 = Math.round(((Math.floor(k / 1000) - 500) * RUTA - INRE.x0) / s), j0 = Math.round((((k % 1000) - 500) * RUTA - INRE.z0) / s)
    for (let j = Math.max(0, j0); j < Math.min(gh, j0 + n); j++) for (let i = Math.max(0, i0); i < Math.min(gb, i0 + n); i++) {
      const x = INRE.x0 + (i + 0.5) * s, z = INRE.z0 + (j + 0.5) * s
      let d = 99, m = l[0]
      for (const q of l) { const e = segment(x, z, q); if (e < d) { d = e; m = q } }
      if (d > m.w + 3 || prov(F.asfalt, x, z) > -0.12) continue
      const p = (j * gb + i) * 4
      if (d > m.w + 0.4) { g[p + 1] = 0; continue } // vägens egna spår ska inte synas i gräset bredvid
      // Bara där själva mittlinjen går i gräset: skär banan ett hörn blir det annars en ensam stump
      const lat = (x - m.a[0]) * -m.uz + (z - m.a[1]) * m.ux, mitt = prov(F.asfalt, x + m.uz * lat, z - m.ux * lat)
      g[p + 1] = Math.round(255 * mjuk(m.w + 0.4, m.w - 0.4, d) * mjuk(-0.2, -0.9, mitt))
      if (g[p + 1]) g[p] = klamp(Math.round(128 + lat * 31), 0, 255) // annars gäller vägens läge ända ut i kanten
    }
  }
  yield
  // Asfalten närmast tomterna där den är lagd för sig
  for (const [a0, c0] of REMSKANT) {
    if (!med([iRam(a0), iRam(c0)])) continue
    const a = iRam(a0), c = iRam(c0), l = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / l, uz = (c[1] - a[1]) / l, sida = sdGata((a[0] + c[0]) / 2 - uz, (a[1] + c[1]) / 2 + ux) < 0 ? 1 : -1, p = ([[a, -0.6], [c, -0.6], [c, REMSBREDD], [a, REMSBREDD]] as [P2, number][]).map(([q, d]): P2 => [q[0] - uz * sida * d, q[1] + ux * sida * d])
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]), i0 = Math.max(0, Math.floor((Math.min(...xs) - 1.3 - INRE.x0) / s)), i1 = Math.min(gb - 1, Math.ceil((Math.max(...xs) + 1.3 - INRE.x0) / s)), j0 = Math.max(0, Math.floor((Math.min(...zs) - 1.3 - INRE.z0) / s)), j1 = Math.min(gh - 1, Math.ceil((Math.max(...zs) + 1.3 - INRE.z0) / s))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = (j * gb + i) * 4 + 3; g[k] = Math.max(g[k], kod(hornfri(p, INRE.x0 + (i + 0.5) * s, INRE.z0 + (j + 0.5) * s))) }
  }
  yield
  return { kx: ax.k, ux: ax.u, kz: az.k, uz: az.u, b, h, X, Z, A, B, I, G: { d: g, b: gb, h: gh, x0: INRE.x0, z0: INRE.z0, s }, bitar, tvars: bitar.filter((y) => y.typ === 'overgang').map((y): P2 => [y.poly.reduce((s, q) => s + q[0], 0) / y.poly.length, y.poly.reduce((s, q) => s + q[1], 0) / y.poly.length]), kanter, prov, gatkant, hal, grov: omr.grov }
}

export interface Dorrgang { nr: number; dorr: P2; mitt: P2; ut: P2 }
/** Från varje dörr till närmaste skottade yta. Fylls när kartan byggs. Husramen för nr 66. */
export const dorrgangar: Dorrgang[] = []

/** Gatans karta, eller en för ett annat område. */
export async function skapaKarta(kval: Kvalitet, hal: Hal, paus: Paus, omrade?: Omrade): Promise<Karta> {
  const g = bygg(hal, omrade ?? GATAN(kval))
  for (;;) { const r = g.next(); if (r.done) { if (!omrade) senaste = r.value; return r.value } await paus() }
}
let runtom: Karta | undefined
/** Traktens karta när den är framme: den gäller utanför KVAR. */
export const sattRuntom = (k: Karta) => { runtom = k }
/** Trakten med den kartan kastas. En nyare kan redan ha tagit över. */
export const slappRuntom = (k: Karta) => { if (runtom === k) runtom = undefined }
function nu(X: number, Z: number): Karta {
  if (runtom && !iKvar(X, Z)) return runtom
  if (senaste) return senaste
  const g = bygg(NARA66, GATAN('lag'))
  for (;;) { const r = g.next(); if (r.done) return (senaste = r.value) }
}

/** Hur nedkört gräset är där en lång gokartbana går över det, 0 till 1. Den korta går bara på gatan. Husramen. */
export function nedkort(k: Karta, X: number, Z: number) {
  const { d, halv } = tillBanlinje(...urRam(X, Z))
  return d < halv + 0.4 ? mjuk(halv + 0.4, halv - 0.9, d) * mjuk(-0.25, -0.9, k.prov(F.asfalt, X, Z)) : 0
}

export type Ytslag = Yta
/** Vilken yta ligger på punkten? Världskoordinater. Samma karta som bilden ritas av. Bygger en grov karta själv om världen inte är byggd. */
export function ytslag(x: number, z: number): Ytslag {
  const [X, Z] = tillRam(x, z), k = nu(X, Z)
  let bast = 0, vald: Yta = 'gras'
  for (let f = 0; f < 6; f++) { const d = k.prov(f, X, Z); if (d > bast) { bast = d; vald = SORTER[f] } }
  return vald
}
/** Hur mycket gräs det finns på punkten, 0..1 med mjuk kant på ungefär 12 cm. Världskoordinater. */
export function gronska(x: number, z: number): number {
  const [X, Z] = tillRam(x, z), k = nu(X, Z)
  let d = -9
  for (let f = 0; f < 6; f++) d = Math.max(d, k.prov(f, X, Z))
  if (d > -0.1 && d < 0.06 && k.tvars.some(([x0, z0]) => Math.hypot(X - x0, Z - z0) < 4)) return 0 // inga strån i skarven där alla kör
  return mjuk(0.06, -0.06, d) * mjuk(0.2, -0.1, k.prov(F.tak, X, Z)) * (1 - 0.85 * nedkort(k, X, Z))
}
