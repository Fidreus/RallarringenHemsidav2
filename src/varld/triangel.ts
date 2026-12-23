/** Den gröna triangeln mitt emot nr 66: kanten mot asfalten, gemensam för den färdiga ytan (mark/) och resten av gatan (gata/mark/). Husramen, meter. Ren räkning utan three. */
export type Pt = readonly [number, number]
export const klamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export function sdPoly(x: number, z: number, p: readonly Pt[]) {
  let d = Infinity, inne = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[i], [bx, bz] = p[j], ex = bx - ax, ez = bz - az, wx = x - ax, wz = z - az
    const t = klamp((wx * ex + wz * ez) / (ex * ex + ez * ez)), qx = wx - ex * t, qz = wz - ez * t
    d = Math.min(d, qx * qx + qz * qz)
    if (az > z !== bz > z && x < (ex * (z - az)) / ez + ax) inne = !inne
  }
  return inne ? -Math.sqrt(d) : Math.sqrt(d)
}

/** Avläst i flygfotot (samma punkter som i data/gata.json). Öster och norr om den färdiga ytan spelar formen ingen roll. */
const KANT: Pt[] = [[45.99, 12.03], [38.94, 12.39], [28.9, 12.53], [18.86, 12.76], [8.82, 12.9], [2.79, 13.04], [0.76, 13.39], [-0.78, 15.08], [-1.03, 17.06], [0.08, 18.25], [4.15, 21.47], [8.46, 24.21], [31.81, 40.13], [60, 40.13], [60, 12.03]]
/** Så bred är den armerade remsan innanför kanten, där det parkeras. */
export const REMSA = 2.15
/** Avstånd till triangelns kant, negativt innanför. 99 långt ifrån den färdiga ytan. */
export const sdTriangel = (x: number, z: number) => (x > -8 && z > 6 && x < 46 && z < 36 ? sdPoly(x, z, KANT) : 99)
/** Vägens linjer rättade efter triangeln: asfalten går ända fram till dess kant och aldrig in över den. */
export const vidTriangeln = (vag: number, tri: number) => { const k = klamp((tri - 1) / 2); return Math.max(-tri, k * vag - (1 - k) * tri) }
