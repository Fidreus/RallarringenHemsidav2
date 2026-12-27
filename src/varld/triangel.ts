/** Avstånd till en månghörning. Ren räkning utan three. */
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
