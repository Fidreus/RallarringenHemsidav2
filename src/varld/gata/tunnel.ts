/**
 * Gångtunnlarna under vägarna: där marken har två höjder. `hojd(x, z)` i hojd.ts ger alltid den översta ytan (vägen ovanpå), och här står
 * det som är under. Ren räkning, inget Three.js, så spelets regler läser samma tal som bilden.
 * Skärningarna ner till mynningarna räknas i skarning.ts, och modellen ritas av mark/tunnel.ts.
 */
type P2 = readonly [number, number]
export interface Tunnel {
  id: string
  /** Röret sett uppifrån, fyra hörn i följd, världens meter [x öster, z söder]. Når ut till mynningarnas fot, där taket redan har slutat. */
  yta: readonly P2[]
  /** Takets undersida, y i världen. */
  tak: number
  /** Golvets höjd. */
  golv(x: number, z: number): number
  /** Är den som står på höjden y nere i röret? Falskt för den som går på slänten bredvid en mynning, fast den är lägre än taket. */
  nere(x: number, z: number, y: number): boolean
}
/** Måtten bakom en tunnel. Läget i den räknas som u = meter längs röret från mitten (ände 0 är negativ) och v = meter åt sidan. */
export interface Ror {
  id: string
  /** `plat` = valv av korrugerad plåt, snett avskuret efter slänten. `betong` = rak port med vingmurar. */
  slag: 'plat' | 'betong'
  /** Mitten under vägen, och riktningen mot ände 1 som enhetsvektor. */
  mitt: P2; e: P2
  /** Meter från mitten till där taket slutar, i ände 0 och 1. */
  tak: readonly [number, number]
  /** Fri höjd mitt i, halva bredden där röret är som bredast, höjden där, och halva bredden vid golvet. */
  topp: number; bred: number; midja: number; fot: number
  /** Slänten ovanför mynningen börjar vid takets ände, `over` meter över golvet, och går `flack` meter ut för varje meter ner. En per ände. */
  over: number; flack: readonly [number, number]
  /** Stigen ner till och genom röret: x, z och golvets höjd. I ändarna ligger den ovanför marken, så att skärningen tar slut av sig själv. */
  stig: readonly (readonly [number, number, number])[]
  /** Halva den plana bottnen, och slänternas lutning åt sidorna (meter upp per meter ut). */
  botten: number; sida: number
  /** Halva asfalten. */
  asfalt: number
}
const mellan = (a: P2, b: P2) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { mitt: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as P2, e: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] as P2, tak: [l / 2, l / 2] as P2 } }

export const ROR: readonly Ror[] = [
  {
    // Under Domfällevägen, från norr till söder, uppmätt i telefonfoton från båda hållen (fel 0,1 till 0,2 m). Mellan krönet och vägen är det 0,7 m
    id: 'domfallevagen', slag: 'plat', ...mellan([-110.52, -145.9], [-110.23, -132.7]), topp: 2.68, bred: 2.72, midja: 0.95, fot: 2.62, over: 2.68, flack: [1.83, 1.55],
    // Söderut är stigen brantare än på riktigt: där den möter gatan ligger marken en halvmeter högre här än i mätningen
    stig: [
      [-105.46, -184.84, -0.7], [-105.11, -180.86, -1.25], [-105.82, -174.91, -1.95], [-107.47, -169.14, -2.5], [-109.27, -163.42, -2.92], [-110.37, -157.53, -3.2], [-110.6, -151.6, -3.39], [-110.52, -145.9, -3.4], [-110.23, -132.7, -3.4], [-110.15, -127.6, -3.37],
      [-109.95, -122.53, -3.04], [-109.56, -117.54, -2.6], [-108.92, -113.59, -2.17], [-107.72, -109.78, -1.76], [-105.69, -106.35, -1.36], [-102.81, -103.59, -0.97], [-99.33, -101.64, -0.58], [-95.53, -100.39, 0], [-91.62, -99.53, 0.74], [-88, -98.6, 1.5]
    ],
    botten: 2.35, sida: 0.7, asfalt: 1.92
  },
  {
    // Under Kungsgårdsvägen i söder, från väster till öster. Golvet syns inte i något foto: det ligger så att vägen ryms ovanpå
    id: 'kungsgardsvagen', slag: 'betong', ...mellan([-138.3, 242.7], [-126.95, 244.76]), topp: 2.5, bred: 1.85, midja: 1.2, fot: 1.85, over: 2.9, flack: [1.45, 1.45],
    stig: [[-168, 226, 1.7], [-158, 232, 0.9], [-148, 239.3, -0.08], [-142.53, 241.93, -0.48], [-138.3, 242.7, -0.5], [-126.95, 244.76, -0.5], [-122.7, 245.53, -0.48], [-118.5, 247.7, 0.05], [-113, 251.5, 0.75], [-109.5, 254.1, 1.35]],
    botten: 1.95, sida: 0.5, asfalt: 1.3
  }
]
/** Vingmurarna går ut så här långt, och så här mycket åt sidan per meter. */
export const VINGE = { langd: 4, ut: 0.55 }
/** Rundningen där slänten möter bottnen. Öppningen går så mycket längre ut att stigen är plan när den kommer till golvet. */
export const RUND = 0.2

/** Läget [u, v] i röret, och tillbaka. */
export const iRor = (r: Ror, x: number, z: number): [number, number] => { const a = x - r.mitt[0], b = z - r.mitt[1]; return [a * r.e[0] + b * r.e[1], b * r.e[0] - a * r.e[1]] }
export const urRor = (r: Ror, u: number, v: number): [number, number] => [r.mitt[0] + u * r.e[0] - v * r.e[1], r.mitt[1] + u * r.e[1] + v * r.e[0]]
/** Rörets halva bredd på höjden h över golvet, negativ ovanför taket. */
export function halva(r: Ror, h: number): number {
  if (h > r.topp) return -1
  if (r.slag === 'betong') return r.bred
  if (h > r.midja) return r.bred * Math.sqrt(1 - ((h - r.midja) / (r.topp - r.midja)) ** 2)
  return r.fot + (r.bred - r.fot) * Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, h) / r.midja) ** 2))
}
/** Meter utanför takets ände, negativt under taket. */
export const utanfor = (r: Ror, u: number) => (u < 0 ? -u - r.tak[0] : u - r.tak[1])
/** Så långt ut från takets ände når den öppna mynningen. */
export const mynning = (r: Ror, u: number) => (r.slag === 'betong' ? VINGE.langd : (r.over + RUND) * r.flack[u < 0 ? 0 : 1])
/** Halva bredden på det som är öppet uppåt, negativ där marken är hel. */
export function oppet(r: Ror, u: number): number {
  const s = utanfor(r, u)
  if (s < 0 || s > mynning(r, u)) return -1
  return r.slag === 'betong' ? r.bred + s * VINGE.ut : halva(r, r.over - s / r.flack[u < 0 ? 0 : 1])
}

/** Stigens punkter i det fria utanför ände 0 eller 1. Längst in tar modellens golv vid, och ovanpå röret ligger vägen, så dit ska ingen väg ritas. */
export const stigUte = (r: Ror, ande: 0 | 1): [number, number][] => r.stig.filter(([x, z]) => { const u = iRor(r, x, z)[0]; return u > 0 === (ande === 1) && utanfor(r, u) > mynning(r, u) - 0.9 }).map(([x, z]) => [x, z])
/** Stigarna, med mjuk höjd: samma lutning på båda sidor om varje punkt. */
const STIG = new Map(ROR.map((r) => {
  const p = r.stig, s = [0]
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
  return [r, { p, s, lut: p.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(p.length - 1, i + 1); return (p[b][2] - p[a][2]) / (s[b] - s[a]) }) }]
}))
/** Närmaste punkt på stigen: [meter till dess mitt, golvets höjd där]. */
export function motStigen(r: Ror, x: number, z: number): [number, number] {
  const { p, s, lut } = STIG.get(r)!
  let bast = 1e9, n = 1, t = 0
  for (let i = 1; i < p.length; i++) {
    const ax = p[i - 1][0], az = p[i - 1][1], ex = p[i][0] - ax, ez = p[i][1] - az, wx = x - ax, wz = z - az, q = (wx * ex + wz * ez) / (ex * ex + ez * ez), c = q < 0 ? 0 : q > 1 ? 1 : q, dx = wx - ex * c, dz = wz - ez * c, d = dx * dx + dz * dz
    if (d < bast) { bast = d; n = i; t = c }
  }
  const l = s[n] - s[n - 1], t2 = t * t, t3 = t2 * t
  return [Math.sqrt(bast), p[n - 1][2] * (2 * t3 - 3 * t2 + 1) + lut[n - 1] * l * (t3 - 2 * t2 + t) + p[n][2] * (3 * t2 - 2 * t3) + lut[n] * l * (t3 - t2)]
}
/** Räckena längs vägen ovanpå: `skiva` = plank av ljus korrugerad plåt med rörräcke, `balk` = vägräcke. Överkanten ligger h meter över marken. */
export interface Racke { slag: 'skiva' | 'balk'; h: number; linje: readonly P2[] }
export const RACKEN: readonly Racke[] = [
  { slag: 'skiva', h: 1.03, linje: [[-114.2, -144.4], [-107.15, -143.5]] }, { slag: 'skiva', h: 1.03, linje: [[-113.75, -135.67], [-106.67, -134.96]] },
  { slag: 'balk', h: 0.75, linje: [[-131, -148.6], [-122.5, -145.9], [-114.35, -144.42]] }, { slag: 'balk', h: 0.75, linje: [[-107, -143.48], [-101.5, -142.4], [-95, -141.6]] },
  { slag: 'balk', h: 0.75, linje: [[-131, -135.2], [-122, -135.8], [-113.9, -135.69]] }, { slag: 'balk', h: 0.75, linje: [[-106.5, -134.94], [-95, -133.4], [-84.5, -132]] },
  { slag: 'balk', h: 0.75, linje: [[-130.6, 206], [-136.9, 238.1], [-144.3, 269.1]] }, { slag: 'balk', h: 0.75, linje: [[-122, 217.5], [-128.1, 247.45], [-136.6, 278.5]] }
]
/** Golvet i röret. */
export const golv = (r: Ror, x: number, z: number) => motStigen(r, x, z)[1]

export const TUNNLAR: readonly Tunnel[] = ROR.map((r) => {
  const a = -r.tak[0] - mynning(r, -1), b = r.tak[1] + mynning(r, 1)
  return {
    id: r.id, yta: [urRor(r, a, -r.bred), urRor(r, b, -r.bred), urRor(r, b, r.bred), urRor(r, a, r.bred)], tak: golv(r, ...r.mitt) + r.topp, golv: (x, z) => golv(r, x, z),
    nere: (x, z, y) => { const [u, v] = iRor(r, x, z); return u > a && u < b && Math.abs(v) < (utanfor(r, u) < 0 ? r.bred + 0.1 : oppet(r, u)) && y < golv(r, x, z) + r.topp }
  }
})
