/**
 * Vilken yta som ligger var på hela gatan. Allt rastreras en gång till avståndsfält: varje sort får ett fält med avståndet till sin kant i meter,
 * positivt innanför. Utjämnade avstånd ger raka, skarpa kanter också mellan bildpunkterna, så en ruta på 2 dm räcker på nära håll.
 * Ren räkning utan three, så att även spelets regler kan läsa den. Kartan ligger i husramen för nr 66 (se plats.ts), som den färdiga marken där.
 */
import karta from '../../../../data/karta.json'
import { klamp, sdTriangel, vidTriangeln } from '../../triangel'
import type { Kvalitet } from '../../typer'
import { DAMM, GEMENSAMT, HUSA, HUSB, TOMTER, iVarlden, type P2, type Yta } from '../data'

/** Samma tal som HUS66 i varld/plats.ts, som inte går att läsa utan three. index.ts kontrollerar att de är lika. */
export const RAM = { x: -53.092, z: 29.774, rotY: 1.647 }
const C = Math.cos(RAM.rotY), S = Math.sin(RAM.rotY)
export const tillRam = (x: number, z: number): P2 => [(x - RAM.x) * C - (z - RAM.z) * S, (x - RAM.x) * S + (z - RAM.z) * C]
export const urRam = (X: number, Z: number): P2 => [X * C + Z * S + RAM.x, -X * S + Z * C + RAM.z]
const iRam = (p: readonly number[]): P2 => tillRam(p[0], p[1])

export interface Hal { x0: number; x1: number; z0: number; z1: number }
/** Den färdiga ytan runt nr 66: NARA i mark/former.ts. */
export const NARA66: Hal = { x0: -25, x1: 38, z0: -14, z1: 22 }
/** Gatans mittlinje framför nr 10 till 14, som är rak där: (x, z) · normalen + c = meter in på andra sidan. */
export const TVARS = { x: -0.585, z: 0.811, c: -17.308 } as const
/**
 * Andra sidan gatan, sett från nr 66. Den ligger delvis i rutan ovan, men där är bara körbanan den färdiga ytans: gräset, plattorna, rabatterna och kanten mot
 * gatan framför nr 10 till 14 ritas här, ur tomternas data som på resten av gatan. Då finns ingen skarv i gräset vid rutans kant.
 */
export const andraSidan = (x: number, z: number) => x * TVARS.x + z * TVARS.z + TVARS.c > 0

export { klamp }
export const mjuk = (a: number, b: number, v: number) => { const t = klamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const avstRekt = (x: number, z: number, r: Hal) => { const a = Math.max(r.x0 - x, x - r.x1), b = Math.max(r.z0 - z, z - r.z1); return a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : Math.max(a, b) }

// --- Det som inte finns i tomternas data, läst ur flygfotot (världen) -----------------------------------------------------------
/** Ytor utanför tomterna: platsen framför nr 44, parkeringarna vid radhusen och flerfamiljshusen, och den ljusa remsan mellan häcken och asfalten vid nr 5 och 3. Sist dammen, växthusets uteplats och plattgången bakom nr 64. */
const EGNA_YTOR: { slag: Yta; farg?: string; poly: P2[] }[] = [
  { slag: 'grus', farg: '#A39C92', poly: [[-42.8, -69.8], [-20, -71.9], [15, -74.3], [17.4, -73.7], [15, -73.1], [-20, -70.7], [-41, -68.6]] },
  { slag: 'asfalt', poly: [[19, -82.1], [26.8, -81.2], [27.3, -77.2], [30.5, -72.9], [24, -75], [19, -79]] },
  { slag: 'asfalt', poly: [[109.8, -45], [118.5, -31.4], [129.4, -25], [134.8, -23.2], [122.1, -0.5], [113.9, 4], [101.2, 2.2], [107.6, -7.8], [109.8, -18.7], [103, -35]] },
  { slag: 'asfalt', poly: [[49.5, 53.9], [54.1, 68.4], [73.1, 79.3], [66.8, 86.5], [62.2, 86.5], [42.3, 75.6], [45, 68.4], [47.7, 57.5]] },
  { slag: 'asfalt', poly: [[153, -98], [170, -104], [170, -68], [152, -76]] },
  { slag: 'asfalt', poly: [[64, -190.1], [133, -197.4], [134.8, -182], [65, -175.6]] },
  { slag: 'asfalt', poly: [[-52, -212], [-40, -214], [-28.4, -205], [-30, -197], [-52, -199]] },
  { slag: 'rabatt', farg: '#3A342A', poly: DAMM }, { slag: 'sten', poly: [[-94.3, 16.4], [-90.9, 15.6], [-90.9, 12.4], [-94.3, 12.4]] }, { slag: 'sten', poly: [[-90.6, 14.95], [-79.2, 12.9], [-79.1, 13.4], [-90.5, 15.45]] }
]
/** Plattgången på nr 12 går ända fram till kantstenen (drönarfotot). I tomternas data slutar den en knapp meter innan. */
const GANG12: P2[] = [[-34.06, 41.16], [-33.1, 39.52], [-34.68, 38.6], [-35.64, 40.24]]
/** Kantsten i ljus betong mot gatan, som punkter ungefär på kanten. De dras till asfaltens kant. h = höjd över asfalten. */
export const KANTSTEN: { linje: P2[]; h: number }[] = [
  { linje: [[-57.6, 79.2], [-53, 70]], h: 0.05 },
  { linje: [[-45.9, 57.6], [-38, 44.5], [-33.6, 37.4]], h: 0.055 },
  { linje: [[-28.4, 28.5], [-24.9, 23], [-22, 17.6]], h: 0.055 },
  { linje: [[-92.9, 79.8], [-91.4, 79.4], [-90, 80.4], [-87.4, 80.4], [-86, 79.4], [-84.6, 79.2]], h: 0.07 },
  { linje: [[-92, 86.8], [-90.5, 85.4], [-87.3, 85.4], [-86, 86.6]], h: 0.07 },
  { linje: [[-71.6, 87.6], [-71.4, 98]], h: 0.06 }
]

/** Tomtgränser där det är asfalt ända fram till häck, plank och stenar: nr 44-50, där remsan är lagd för sig, och nr 58-62, där den hör ihop med gatan. */
const REMSLINJER: { linje: P2[]; skarv: boolean }[] = [
  { linje: [[-50.6, -75.95], [-37, -77.15], [-24, -78.4], [-4, -79.7], [7, -80.8], [16, -81.6], [19.2, -82]], skarv: true },
  { linje: [[-54, -56], [-53.4, -49.5], [-53, -44.5], [-52.6, -40], [-52.2, -33], [-51.4, -20], [-50.4, -11.3], [-50, -9]], skarv: false }
]
/** Asfaltkanten vid nr 8-14, där remsan är lagd för sig men redan ingår i den avlästa gatan. */
const REMSKANT: P2[] = [[-57.6, 79.2], [-53, 70], [-45.9, 57.6], [-38, 44.5], [-33.6, 37.4], [-28.4, 28.5], [-24.9, 23], [-22, 17.6], [-19.4, 13.3]]

// --- Gatans linjer: samma räkning som sdVag i mark/former.ts, så att kanten går ihop med den färdiga ytan ----------------------
type Bit = { a: P2; b: P2; w: number; gata: boolean; grupp: number; l: number; ux: number; uz: number; fri: boolean }
const BREDD: Record<string, number> = { residential: 3, tertiary: 4, unclassified: 3, service: 2.2, cycleway: 1.5, path: 1.25, footway: 0.9, pedestrian: 2 }
const RUTA = 12, nyckel = (i: number, j: number) => (i + 500) * 1000 + j + 500
interface Nat { bitar: Bit[]; rutor: Map<number, Bit[]> }
const nat = (): Nat => ({ bitar: [], rutor: new Map() })
const VAG = nat(), STIG = nat()
export const GATLINJER: { linje: P2[]; w: number; gata: boolean }[] = []
const imot = (x: number, z: number, p: readonly P2[]) => { let i = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if (p[a][1] > z !== p[b][1] > z && x < ((p[b][0] - p[a][0]) * (z - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) i = !i; return i }
{
  const asfalt = [...GEMENSAMT.ytor, ...EGNA_YTOR].filter((y) => y.slag === 'asfalt').map((y) => y.poly.map(iRam))
  let grupp = 0
  // En väg som är delad i två i kartan ska inte bukta ut i skarven: de får samma grupp
  const andar: { p: P2; u: P2; grupp: number }[] = [], samma: number[] = [], rot = (g: number): number => (samma[g] === undefined ? g : rot(samma[g]))
  for (const v of karta.vagar as { slag: string; namn?: string; tunnel?: boolean; yta?: string; linje: number[][] }[]) {
    const w = BREDD[v.slag]
    if (!w || v.tunnel) continue
    const gata = v.namn === 'Rallarringen', gang = v.slag === 'path' || v.slag === 'footway', till = gang && v.yta !== 'asphalt' && v.yta !== 'paved' ? STIG : VAG, W = gata ? 3.25 : till === STIG ? w * 0.8 : w
    const l = v.linje.map(iRam).map(([x, z]): P2 => (gata && x > -20 && x < 60 && z > 9 && z < 11.2 ? [x, 10.25] : [x, z]))
    if (!l.some(([x, z]) => Math.hypot(x - 25, z - 45) < 420)) continue
    GATLINJER.push({ linje: l, w: W, gata })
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
      const k = gata || till === VAG ? Math.max(1, Math.round(n / 2)) : 1
      for (let q = 0; q < k; q++) {
        const a: P2 = [ax + ((bx - ax) * q) / k, az + ((bz - az) * q) / k], b: P2 = [ax + ((bx - ax) * (q + 1)) / k, az + ((bz - az) * (q + 1)) / k], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2
        till.bitar.push({ a, b, w: W, gata, grupp, l: n / k, ux, uz, fri: !asfalt.some((p) => imot(mx, mz, p)) })
      }
    }
    if (gata || l.length < 2) continue
    const ut = (a: P2, b: P2): P2 => { const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / n, (b[1] - a[1]) / n] }, n = l.length
    for (const [p, u, g] of [[l[0], ut(l[0], l[1]), forsta], [l[n - 1], ut(l[n - 1], l[n - 2]), grupp]] as [P2, P2, number][]) {
      for (const e of andar) if (Math.hypot(e.p[0] - p[0], e.p[1] - p[1]) < 0.1 && e.u[0] * u[0] + e.u[1] * u[1] < -0.9 && rot(e.grupp) !== rot(g)) samma[rot(g)] = rot(e.grupp)
      andar.push({ p, u, grupp: g })
    }
  }
  for (const n of [VAG, STIG]) { for (const t of n.bitar) t.grupp = rot(t.grupp); n.bitar.sort((a, b) => a.grupp - b.grupp) }
  for (const n of [VAG, STIG]) for (const t of n.bitar) {
    const m = t.w + 6
    for (let i = Math.floor((Math.min(t.a[0], t.b[0]) - m) / RUTA); i <= Math.floor((Math.max(t.a[0], t.b[0]) + m) / RUTA); i++) for (let j = Math.floor((Math.min(t.a[1], t.b[1]) - m) / RUTA); j <= Math.floor((Math.max(t.a[1], t.b[1]) + m) / RUTA); j++) {
      const k = nyckel(i, j), l = n.rutor.get(k)
      if (l) l.push(t)
      else n.rutor.set(k, [t])
    }
  }
}
const segment = (x: number, z: number, t: Bit) => { const wx = x - t.a[0], wz = z - t.a[1], s = klamp(wx * t.ux + wz * t.uz, 0, t.l), dx = wx - t.ux * s, dz = wz - t.uz * s; return Math.sqrt(dx * dx + dz * dz) }
const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
/** Avstånd till närmaste vägkant, negativt på vägen. `fria` = bara de bitar som inte är avlästa i flygfotot. */
function sdLinjer(lista: Bit[], x: number, z: number, fria: boolean) {
  let ut = 99, g = 99, nu = -1
  for (const b of lista) {
    if (fria && !b.fri) continue
    const d = segment(x, z, b) - b.w
    if (b.grupp !== nu) { ut = smin(ut, g, 2.4); g = 99; nu = b.grupp }
    if (d < g) g = d
  }
  return smin(ut, g, 2.4)
}

/** Meter till närmaste vägkant, 99 långt ifrån. Gångstigar räknas inte. */
export const avstVag = (x: number, z: number) => sdLinjer(VAG.rutor.get(nyckel(Math.floor(x / RUTA), Math.floor(z / RUTA))) ?? [], x, z, false)

// --- Kartan ----------------------------------------------------------------------------------------------------------------------
/** Fälten. De sex första är markens sorter (resten är gräs), sedan skottat på vintern och under tak. */
export const F = { asfalt: 0, marksten: 1, sten: 2, tra: 3, grus: 4, rabatt: 5, skottat: 6, tak: 7 } as const
const SORTER: Yta[] = ['asfalt', 'marksten', 'sten', 'tra', 'grus', 'rabatt'], RACK = 1.28
const kod = (d: number) => (d <= -RACK ? 0 : d >= 1.27 ? 255 : (128.5 + d * 100) | 0)

/** En ytbit med egen färg och riktning. */
export interface Bitslag { slag: Yta; farg?: string; vrid: number; yta: number; ox: number; oz: number; typ: 'vanlig' | 'hel' | 'armerad' | 'kuller' | 'overgang'; poly: P2[]; tomt: number; id: number }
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
  /** Närmaste ytbit: marksten, sten, trä (255 = intill kantsten, där asfaltens kant är rak), och i den sista grus eller rabatt. */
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
  grov: number
}
/** Marken och skogen runt om slutar i en cirkel. Bortom den ritar himlen landskapet (ljus/himmel.ts). */
export const MITT: P2 = [25, 45], RADIE = 500
const INRE = { x0: -112, x1: 166, z0: -58, z1: 186 }, YTTRE = { x0: -300, x1: 340, z0: -300, z1: 340 }

/** Husen runt om byggs så här nära gatans egna hus (gata/husB/index.ts och runtom.ts), meter. Längre bort ligger gräs och skog i stället för tomma grunder. */
export const RACKVIDD = 175
const GATANS_HUS: P2[] = [...HUSA.map((h) => h.plats.o), ...HUSB.map(({ delar: [{ poly: p }] }): P2 => [(p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2])]
/** Meter till närmaste hus på gatan (världens koordinater). */
export const avstGatan = (x: number, z: number) => Math.min(...GATANS_HUS.map((h) => Math.hypot(h[0] - x, h[1] - z)))

/** Taken: fram till dem ligger snön, och innanför är marken torr. */
function takytor(): P2[][] {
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
  for (const b of karta.byggnader as { nr?: number; horTill?: number; kontur: number[][] }[]) {
    const mitt = (q: 0 | 1) => b.kontur.reduce((s, p) => s + p[q], 0) / b.kontur.length
    if (!egna.has((b.nr ?? b.horTill)!) && avstGatan(mitt(0), mitt(1)) <= RACKVIDD) ut.push(b.kontur.map(iRam))
  }
  return ut
}

/** Är det Rallarringens egen kant som är närmast (inte en gångväg)? */
const gatkant = (x: number, z: number) => { const l = VAG.rutor.get(nyckel(Math.floor(x / RUTA), Math.floor(z / RUTA))); return !!l && l.some((q) => q.gata && segment(x, z, q) < 6.5) }
/** Närmaste punkten på sträckan a-b. */
const klampP = (a: P2, b: P2, x: number, z: number): P2 => { const ex = b[0] - a[0], ez = b[1] - a[1], t = klamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)); return [a[0] + ex * t, a[1] + ez * t] }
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
/** Bygger kartan. Med `paus` släpps webbläsaren fram mellan stegen. */
function* bygg(kval: Kvalitet, hal: Hal): Generator<void, Karta> {
  const inne = kval === 'hog' ? 0.2 : kval === 'mellan' ? 0.25 : 0.3, ute = kval === 'hog' ? 1.25 : 2.5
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
  const bit = (poly: P2[], slag: Yta, farg: string | undefined, tomt: number, typ: Bitslag['typ'] = 'vanlig') => {
    const p = poly.map(iRam), egen = riktning(p), id = Math.min(254, ++antal[LOST({ slag }) ? 1 : 0])
    // Samma läggning fortsätter genom carport, uppfart och gång när de ligger nästan lika
    const lik = tomt && !LOST({ slag }) ? bitar.find((q) => q.tomt === tomt && q.slag === slag && Math.abs(Math.sin((q.vrid - egen) * 2)) < 0.4) : undefined, v = lik?.vrid ?? egen, [ox, oz] = lik ? [lik.ox, lik.oz] : p[0]
    bitar.push({ slag, farg, vrid: v, yta: areal(p), ox, oz, typ, poly: p, tomt, id })
    return { p, id }
  }

  // Husen har en smal grusremsa längs väggarna, som på gatan utanför nr 66
  const tak = takytor()
  for (const t of tak) { mala(t, F.tak); yield }
  for (const t of tak) { mala(t, F.grus, 0, -0.12); yield }
  // Vägar som bara finns som linjer, sedan de avlästa ytorna i ritordning
  for (const [n, f] of [[STIG, F.grus], [VAG, F.asfalt]] as const) {
    for (const [k, l] of n.rutor) {
      const ri = (Math.floor(k / 1000) - 500) * RUTA, rj = ((k % 1000) - 500) * RUTA, i0 = topp(Math.ceil(ax.ix(ri)), b), i1 = topp(Math.ceil(ax.ix(ri + RUTA)) - 1, b), j0 = topp(Math.ceil(az.ix(rj)), h), j1 = topp(Math.ceil(az.ix(rj + RUTA)) - 1, h)
      if (!l.some((q) => q.fri)) continue
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const s = kod(-sdLinjer(l, X[i], Z[j], true)); if (s) lagg((j * b + i) * 4, f, s, 0) }
      yield
    }
  }
  for (const y of EGNA_YTOR) { const q = bit(y.poly, y.slag, y.farg, 0); mala(q.p, F[y.slag as keyof typeof F], q.id) }
  for (const y of GEMENSAMT.ytor) {
    // Triangelns stora jordyta är nygrävd i flygfotot men gräs i filmen och runt nr 66: den har vuxit igen
    if (y.slag === 'rabatt' && areal(y.poly) > 60) continue
    // Den ljusa kanten runt triangeln är gammal marksten med jord och mossa i fogarna. Plattorna över gatan vid infarten är gulare
    const p = y.poly, mz = p.reduce((s, q) => s + q[1], 0) / p.length, mx = p.reduce((s, q) => s + q[0], 0) / p.length
    const q = bit(p, y.slag, y.farg, 0, y.slag === 'sten' ? (mx < -80 && mz > 60 ? 'overgang' : 'armerad') : 'vanlig')
    mala(q.p, y.slag === 'gras' ? -1 : F[y.slag], q.id)
    yield
  }
  // Marken i carportar och framför garage är stenlagd även där taket skymmer den i flygfotot
  for (const x of HUSA) if (x.garage && x.garage.slag !== 'inget') {
    const { X0 = -4.1, Z0 = -10.6, Z1 = 0.4 } = x.garage, q = bit([[X0 + 0.3, Z0 + 0.4], [0, Z0 + 0.4], [0, Z1], [X0 + 0.3, Z1]].map(([u, v]) => iVarlden(x.plats, u, v)), 'marksten', undefined, x.nr)
    mala(q.p, F.marksten, q.id)
  }
  for (const x of HUSB) for (const d of x.delar) if (d.anvandning === 'carport' || d.anvandning === 'garage') { const q = bit(d.poly, 'marksten', undefined, x.nr); mala(q.p, F.marksten, q.id, -0.4) }
  for (const t of TOMTER) {
    for (const y0 of t.ytor) {
      // En ljusgrå rabatt är täckt med sten
      const y = y0.slag === 'rabatt' && y0.farg && parseInt(y0.farg.slice(1, 3), 16) > 128 ? { ...y0, slag: 'grus' as Yta } : y0
      const ljus = y.farg && /^#(ED|A39|8D8|9C9)/i.test(y.farg), q = bit(y.poly, y.slag, y.farg, t.nr, y.slag === 'sten' && areal(y.poly) < 0.6 ? 'hel' : y.slag === 'grus' && (ljus || t.nr === 62) ? 'kuller' : 'vanlig')
      mala(q.p, y.slag === 'gras' ? -1 : F[y.slag], q.id)
      yield
    }
  }
  // Mot den färdiga ytan går asfalten över i samma linjer som där
  for (const [k, l] of VAG.rutor) {
    const ri = (Math.floor(k / 1000) - 500) * RUTA, rj = ((k % 1000) - 500) * RUTA
    if (avstRekt(ri + RUTA / 2, rj + RUTA / 2, hal) > 7 + RUTA) continue
    const i0 = topp(Math.ceil(ax.ix(ri)), b), i1 = topp(Math.ceil(ax.ix(ri + RUTA)) - 1, b), j0 = topp(Math.ceil(az.ix(rj)), h), j1 = topp(Math.ceil(az.ix(rj + RUTA)) - 1, h)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const w = mjuk(7, 0.4, avstRekt(X[i], Z[j], hal)), q = (j * b + i) * 4
      if (w <= 0) continue
      const s = Math.round(A[q] + (kod(-vidTriangeln(sdLinjer(l, X[i], Z[j], false), sdTriangel(X[i], Z[j]))) - A[q]) * w)
      A[q] = 0
      lagg(q, F.asfalt, s, 0)
    }
    yield
  }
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
  /** Smala glipor mellan sten och asfalt finns inte på riktigt: de båda möts på mitten. Bredare än `max` meter är de på riktigt. Bakom en kantsten får asfalten inte flyttas. */
  function* glipor(max: number): Generator<void> {
    for (let k = 0; k < A.length; k += 4) {
      if (k % 400000 === 0) yield
      const v = A[k], s = Math.max(A[k + 1], A[k + 2])
      if (v < 50 || s < 50 || v > 178 || s > 178 || I[k + 2] === 255) continue
      const glipa = (256 - v - s) / 100, w = 1 - mjuk(max * 0.56, max, glipa)
      if (w <= 0 || glipa <= 0) continue
      const m = (v - s) / 2, f = A[k + 1] >= A[k + 2] ? 1 : 2, nv = Math.max(v, Math.round(v + (128 + m - v) * w)), ns = Math.max(s, Math.round(s + (128 - m - s) * w))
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
  // Mellan uppfarterna och körbanan är det asfalt, inte gräs: en meterbred remsa som är lagd för sig, med en skarv mot gatan (syns i filmen)
  const infarter: P2[][] = [], sparr: { p: P2[]; x0: number; x1: number; z0: number; z1: number }[] = []
  const remsa = (a: P2, c: P2, nx: number, nz: number, hackar: P2[][], skarv: boolean, egen?: P2[], uppfart = false) => {
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(3, Math.round(l / 0.25))
    let rad: [number, number, number][] = []
    const klar = () => {
      if (rad.length > 2 && rad.some((q) => q[2] > 0.12)) {
        const form = (inat: number, ut: number): P2[] => [...rad.map(([x, z]): P2 => [x - nx * inat, z - nz * inat]), ...rad.map(([x, z, d]): P2 => [x + nx * (d + ut), z + nz * (d + ut)]).reverse()]
        const p = form(0.05, 0.3)
        mala(p, F.asfalt)
        if (egen) mala(p, F.skottat, 0, 0.1) // framför häck och plank ligger plogvallen i stället
        if (skarv) infarter.push(form(0.5, 0))
      }
      rad = []
    }
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t
      let till = -1
      if (avstRekt(x, z, hal) > 0.1 || (uppfart && andraSidan(x, z))) for (let d = 0.04; d <= 1.7; d += 0.04) {
        const X = x + nx * d, Z = z + nz * d
        if (d > 0.1 && sparr.some((s) => s.p !== egen && X > s.x0 && X < s.x1 && Z > s.z0 && Z < s.z1 && imot(X, Z, s.p))) break
        if (hackar.some((l) => l.some((q, e) => e > 0 && Math.hypot(X - klampP(q, l[e - 1], X, Z)[0], Z - klampP(q, l[e - 1], X, Z)[1]) < 0.12))) break
        if (prov(F.asfalt, X, Z) > 0) { till = d; break }
      }
      if (till < 0) klar()
      else rad.push([x, z, till])
    }
    klar()
  }
  for (const t of TOMTER) {
    sparr.length = 0
    for (const y of bitar) if (y.tomt === t.nr && y.slag !== 'asfalt') sparr.push({ p: y.poly, x0: Math.min(...y.poly.map((q) => q[0])), x1: Math.max(...y.poly.map((q) => q[0])), z0: Math.min(...y.poly.map((q) => q[1])), z1: Math.max(...y.poly.map((q) => q[1])) })
    const hackar = t.hackar.map((q) => q.linje.map(iRam))
    for (const y of bitar) if (y.tomt === t.nr && (y.slag === 'marksten' || y.slag === 'sten' || y.slag === 'asfalt' || (y.slag === 'grus' && t.nr !== 48))) for (let i = 0; i < y.poly.length; i++) {
      const a = y.poly[i], c = y.poly[(i + 1) % y.poly.length], l = Math.hypot(c[0] - a[0], c[1] - a[1])
      if (l < 0.7) continue
      let nx = (c[1] - a[1]) / l, nz = -(c[0] - a[0]) / l
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2
      if (imot(mx + nx * 0.05, mz + nz * 0.05, y.poly)) { nx = -nx; nz = -nz }
      if (prov(F.asfalt, mx + nx * 0.9, mz + nz * 0.9) > -1.2) remsa(a, c, nx, nz, hackar, t.nr < 58 || t.nr > 62, y.poly, y.slag === 'marksten')
    }
    yield
  }
  sparr.length = 0
  for (const { linje, skarv } of REMSLINJER) for (let i = 1; i < linje.length; i++) { const a = iRam(linje[i - 1]), c = iRam(linje[i]), l = Math.hypot(c[0] - a[0], c[1] - a[1]); let nx = (c[1] - a[1]) / l, nz = -(c[0] - a[0]) / l; if (prov(F.asfalt, a[0] + nx, a[1] + nz) < prov(F.asfalt, a[0] - nx, a[1] - nz)) { nx = -nx; nz = -nz } remsa(a, c, nx, nz, [], skarv) }
  yield
  yield* fyll(1); yield* fyll(2)
  // Kantstenen ligger i en jämn linje, och asfalten går precis fram till den
  const kanter: Karta['kanter'] = []
  for (const { linje, h: hh } of KANTSTEN) {
    const p = linje.map(iRam), rad: P2[] = []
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
  { const q = bit(GANG12, 'sten', '#A5A19A', 12); mala(q.p, F.sten, q.id) } // först nu när kanten ligger fast, och sist av alla så att de andras nummer och kulörer är som förut
  // Små gräsöar som blivit kvar mellan stenläggning och gata finns inte: där är det asfalt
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
    for (const n of oar) lagg(n * 4, F.asfalt, 165, 0)
    yield* fyll(0)
  }
  yield* glipor(0.4) // remsorna ovan kan ha lämnat nya
  yield
  // Gatans kanter och remsor har målats över ändarna på plattorna som ligger tvärs över den: de ska nå hela vägen, och sluta där stenläggningen tar vid
  for (const y of bitar) if (y.typ === 'overgang') mala(y.poly, F.sten, y.id)
  // Skottat på vintern: uppfarterna och gångarna fram till gatan, och en gång från varje dörr
  for (const y of bitar) {
    // Plattorna tvärs över gatan plogas med den, annars räknas de som gräs och får en vall på sig
    if (y.typ === 'overgang') { mala(y.poly, F.skottat, 0, 0.25); continue }
    if (!y.tomt || y.typ === 'hel') continue
    const mx = y.poly.reduce((s, q) => s + q[0], 0) / y.poly.length, mz = y.poly.reduce((s, q) => s + q[1], 0) / y.poly.length
    let vid = 99
    if (y.slag === 'sten') for (const t of VAG.bitar) if (t.gata) vid = Math.min(vid, segment(mx, mz, t) - 3.25)
    if (y.slag === 'marksten' || y.slag === 'asfalt' || (y.slag === 'sten' && vid < 9)) mala(y.poly, F.skottat, 0, -0.06)
    yield
  }
  yield
  const las = (f: number, x: number, z: number) => { const i = topp(Math.round(ax.ix(x)), b), j = topp(Math.round(az.ix(z)), h); return falt(f)[(j * b + i) * 4 + (f & 3)] }
  const gang = (dorr: P2, ut: P2) => {
    // Närmaste redan rensade mark i riktning mot gatan
    let bast = 99, till: P2 = [dorr[0] + ut[0] * 4, dorr[1] + ut[1] * 4]
    const ra = Math.atan2(ut[1], ut[0])
    for (let r = 1.2; r < 15 && bast > 98; r += 0.4) for (let a = 0; a <= 12; a++) for (const s of [1, -1]) {
      const v = ra + (s * a * Math.PI) / 26, x = dorr[0] + Math.cos(v) * r, z = dorr[1] + Math.sin(v) * r
      if (bast > 98 && (las(F.skottat, x, z) > 175 || las(F.asfalt, x, z) > 135)) { bast = r; till = [x, z] }
    }
    mala([dorr, till], F.skottat, 0, 0.62, false)
    return till
  }
  dorrgangar.length = 0
  for (const x of HUSA) { const a = iRam(iVarlden(x.plats, 5, 0.8)), c = iRam(iVarlden(x.plats, 5, 3)), l = Math.hypot(c[0] - a[0], c[1] - a[1]), ut: P2 = [(c[0] - a[0]) / l, (c[1] - a[1]) / l]; mala([a, c], F.skottat, 0, 0.7, false); dorrgangar.push({ nr: x.nr, dorr: a, mitt: gang(c, ut), ut }); yield }
  for (const x of HUSB) if (x.entre?.p) {
    const p = iRam(x.entre.p), k = x.delar[0].poly.map(iRam), c = [0, 1].map((i) => k.reduce((s, q) => s + q[i], 0) / k.length), l = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1, ut: P2 = [(p[0] - c[0]) / l, (p[1] - c[1]) / l]
    dorrgangar.push({ nr: x.nr, dorr: p, mitt: gang(p, ut), ut })
  }
  yield* fyll(F.skottat)
  // Framför nr 12 ligger det färdiga snötäcket (mark/sno.ts) också över gången: då är marken under vit, så att inga plattor lyser fram i täckets skarvar. Vid rutans kant tar det slut
  for (let j = 0; j < h; j++) if (Z[j] > hal.z0 && Z[j] < hal.z1) for (let i = 0; i < b; i++) if (X[i] > hal.x0 && X[i] < hal.x1 && andraSidan(X[i], Z[j])) { const q = (j * b + i) * 4 + 2; B[q] = Math.min(B[q], kod(1.27 - 1.62 * mjuk(-0.3, -0.9, avstRekt(X[i], Z[j], hal)))) }

  // Gatans egen karta: läge i sidled för hjulspår och skarvar
  const s = 0.5, gb = Math.round((INRE.x1 - INRE.x0) / s), gh = Math.round((INRE.z1 - INRE.z0) / s), g = new Uint8Array(gb * gh * 4), ny = GEMENSAMT.lagningar.filter((p) => areal(p) > 4).map((p) => p.map(iRam))
  const hornfri = (p: P2[], x: number, z: number) => { let d = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ex = p[i][0] - p[j][0], ez = p[i][1] - p[j][1], wx = x - p[j][0], wz = z - p[j][1], t = klamp((wx * ex + wz * ez) / (ex * ex + ez * ez || 1)); d = Math.min(d, Math.hypot(wx - ex * t, wz - ez * t)) } return imot(x, z, p) ? d : -d }
  for (let k = 0; k < g.length; k += 4) g[k] = 128
  for (const [k, l] of VAG.rutor) {
    const gator = l.filter((q) => q.gata)
    if (!gator.length) continue
    const ri = Math.floor(k / 1000) - 500, rj = (k % 1000) - 500, n = RUTA / s, i0 = Math.round((ri * RUTA - INRE.x0) / s), j0 = Math.round((rj * RUTA - INRE.z0) / s)
    for (let j = Math.max(0, j0); j < Math.min(gh, j0 + n); j++) for (let i = Math.max(0, i0); i < Math.min(gb, i0 + n); i++) {
      const x = INRE.x0 + (i + 0.5) * s, z = INRE.z0 + (j + 0.5) * s
      let d1 = 99, d2 = 99, m: Bit | undefined
      for (const q of gator) { const d = segment(x, z, q); if (d < d1) { if (m && m.grupp !== q.grupp) d2 = d1; d1 = d; m = q } else if (d < d2 && q.grupp !== m!.grupp) d2 = d }
      if (!m || d1 > 4.4) continue
      // Läget i sidled räknas åt samma håll som i mark/sno.ts, så att spåren går ihop
      // (i kurvan norrut ligger den färdiga ytans spår ett par decimeter vid sidan om: det rätas upp på arton meter)
      const lat = ((x - m.a[0]) * -m.uz + (z - m.a[1]) * m.ux) * (m.ux < -0.3 ? -1 : 1) + (x < hal.x0 + 2 && z > hal.z0 && z < hal.z1 ? 0.18 * mjuk(18, 0, avstRekt(x, z, hal)) : 0), p = (j * gb + i) * 4
      g[p] = klamp(Math.round(128 + lat * 31), 0, 255)
      g[p + 1] = Math.round(255 * mjuk(0.1, 1.1, d2 - d1) * mjuk(4.2, 3.6, d1))
      // Remsan närmast de jämna numren på västra gatan är lagd senare och mörkare, liksom den avlästa långa lagningen
      let nd = x > 30 && x < 104 && Math.abs(z - 9) < 7 ? Math.min(-(lat + 1.77 + 0.0125 * Math.min(x, 45)), 104 - x) : -9
      // (den långa lagningen smalnar av mot den färdiga ytan, där den inte finns)
      for (const q of ny) nd = Math.max(nd, hornfri(q, x, z) - 2.6 * mjuk(11, 1, avstRekt(x, z, hal)))
      g[p + 2] = kod(nd)
    }
    yield
  }
  // Remsan närmast tomterna. Där den redan hör till gatan (nr 8-14) dras den ut från asfaltens kant
  for (let i = 1; i < REMSKANT.length; i++) {
    const a = iRam(REMSKANT[i - 1]), c = iRam(REMSKANT[i]), l = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / l, uz = (c[1] - a[1]) / l, n = Math.max(2, Math.round(l / 1.2)), inne: P2[] = [], ute: P2[] = []
    const sida = prov(F.asfalt, (a[0] + c[0]) / 2 - uz * 1.2, (a[1] + c[1]) / 2 + ux * 1.2) > prov(F.asfalt, (a[0] + c[0]) / 2 + uz * 1.2, (a[1] + c[1]) / 2 - ux * 1.2) ? 1 : -1, nx = -uz * sida, nz = ux * sida
    for (let q = 0; q <= n; q++) {
      const x = a[0] + (ux * l * q) / n, z = a[1] + (uz * l * q) / n; let bast = 0, minst = 9
      for (let o = -1; o <= 1; o += 0.05) { const d = Math.abs(prov(F.asfalt, x + nx * o, z + nz * o)) + Math.abs(o) * 0.03; if (d < minst) { minst = d; bast = o } }
      inne.push([x + nx * (bast - 0.6), z + nz * (bast - 0.6)]); ute.push([x + nx * (bast + 1.15), z + nz * (bast + 1.15)])
    }
    infarter.push([...inne, ...ute.reverse()])
  }
  for (const p of infarter) {
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]), i0 = Math.max(0, Math.floor((Math.min(...xs) - 1.3 - INRE.x0) / s)), i1 = Math.min(gb - 1, Math.ceil((Math.max(...xs) + 1.3 - INRE.x0) / s)), j0 = Math.max(0, Math.floor((Math.min(...zs) - 1.3 - INRE.z0) / s)), j1 = Math.min(gh - 1, Math.ceil((Math.max(...zs) + 1.3 - INRE.z0) / s))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = (j * gb + i) * 4 + 3; g[k] = Math.max(g[k], kod(hornfri(p, INRE.x0 + (i + 0.5) * s, INRE.z0 + (j + 0.5) * s))) }
  }
  yield
  return (senaste = { kx: ax.k, ux: ax.u, kz: az.k, uz: az.u, b, h, X, Z, A, B, I, G: { d: g, b: gb, h: gh, x0: INRE.x0, z0: INRE.z0, s }, bitar, tvars: bitar.filter((y) => y.typ === 'overgang').map((y): P2 => [y.poly.reduce((s, q) => s + q[0], 0) / y.poly.length, y.poly.reduce((s, q) => s + q[1], 0) / y.poly.length]), kanter, prov, gatkant, hal, grov: kval === 'hog' ? 1 : kval === 'mellan' ? 1.5 : 2.1 })
}

export interface Dorrgang { nr: number; dorr: P2; mitt: P2; ut: P2 }
/** Från varje dörr till närmaste skottade yta. Fylls när kartan byggs. Husramen för nr 66. */
export const dorrgangar: Dorrgang[] = []

export async function skapaKarta(kval: Kvalitet, hal: Hal, paus: Paus): Promise<Karta> {
  const g = bygg(kval, hal)
  for (;;) { const r = g.next(); if (r.done) return r.value; await paus() }
}
function nu(): Karta {
  if (senaste) return senaste
  const g = bygg('lag', NARA66)
  for (;;) { const r = g.next(); if (r.done) return r.value }
}

export type Ytslag = Yta
/** Vilken yta ligger på punkten? Världskoordinater. Samma karta som bilden ritas av. Bygger en grov karta själv om världen inte är byggd. */
export function ytslag(x: number, z: number): Ytslag {
  const k = nu(), [X, Z] = tillRam(x, z)
  let bast = 0, vald: Yta = 'gras'
  for (let f = 0; f < 6; f++) { const d = k.prov(f, X, Z); if (d > bast) { bast = d; vald = SORTER[f] } }
  return vald
}
/** Hur mycket gräs det finns på punkten, 0..1 med mjuk kant på ungefär 12 cm. Världskoordinater. */
export function gronska(x: number, z: number): number {
  const k = nu(), [X, Z] = tillRam(x, z)
  let d = -9
  for (let f = 0; f < 6; f++) d = Math.max(d, k.prov(f, X, Z))
  if (d > -0.1 && d < 0.06 && k.tvars.some(([x0, z0]) => Math.hypot(X - x0, Z - z0) < 4)) return 0 // inga strån i skarven där alla kör
  return mjuk(0.06, -0.06, d) * mjuk(0.2, -0.1, k.prov(F.tak, X, Z))
}
