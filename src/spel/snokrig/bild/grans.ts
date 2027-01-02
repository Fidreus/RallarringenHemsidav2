/** Gränsen runt slagfältet: var käpparna står, var det är fritt, och öppningen där Johnny kör in. Ren räkning, delas av snöret, ljuset och spåren. */
import type { Falt, P2 } from '../typer'

export interface Kapp { x: number; z: number; /** Snöret går vidare till nästa käpp. */ vidare: boolean }

const tillStrackan = (x: number, z: number, a: P2, b: P2) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) }
/** Meter till den brutna linjen. */
export const tillLinjen = (x: number, z: number, l: readonly P2[]) => { let d = 1e9; for (let i = 1; i < l.length; i++) d = Math.min(d, tillStrackan(x, z, l[i - 1], l[i])); return d }

/** Står inget i vägen här? `marginal` = så långt från träd, renar och murar. */
export const fritt = (f: Falt, x: number, z: number, marginal: number) => f.hinder.every((h) => Math.hypot(h.x - x, h.z - z) > h.r + marginal) && f.bitar.every((b) => b.rad > 0 || Math.hypot(b.x - x, b.z - z) > b.b / 2 + marginal)

/** Käppar runt om, ungefär `glest` meter isär och `ut` meter utanför linjen som spelarna inte kommer förbi. */
export function kappar(f: Falt, glest: number, ut = 0.35): Kapp[] {
  const n = f.grans.length, rad: P2[] = [], ok: boolean[] = [], port = (x: number, z: number) => f.lastarvagar.some((v) => tillLinjen(x, z, v.in_) < 2), [mx, mz] = f.mitt
  for (let i = 0; i < n; i++) {
    const a = f.grans[i], b = f.grans[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), antal = Math.max(1, Math.round(l / glest))
    let nx = dz / l, nz = -dx / l
    if ((mx - a[0]) * nx + (mz - a[1]) * nz > 0) { nx = -nx; nz = -nz }
    for (let k = 0; k < antal; k++) {
      const x = a[0] + (dx * k) / antal, z = a[1] + (dz * k) / antal, r = k ? ut : ut * 1.3
      // I hörnen rakt ut från mitten
      const hl = Math.hypot(x - mx, z - mz), p: P2 = k ? [x + nx * r, z + nz * r] : [x + ((x - mx) / hl) * r, z + ((z - mz) / hl) * r]
      rad.push(p); ok.push(f.hinder.every((h) => Math.hypot(h.x - p[0], h.z - p[1]) > h.r + 0.25) && !port(p[0], p[1]))
    }
  }
  return rad.flatMap(([x, z], i) => {
    if (!ok[i]) return []
    const j = (i + 1) % rad.length, q = rad[j], fri = [0.25, 0.5, 0.75].every((t) => { const u = x + (q[0] - x) * t, v = z + (q[1] - z) * t; return f.hinder.every((h) => Math.hypot(h.x - u, h.z - v) > h.r + 0.1) && !port(u, v) })
    return [{ x, z, vidare: ok[j] && fri }]
  })
}
/** Käppen som snöret från nummer i går till. */
export const nasta = (k: readonly Kapp[], i: number) => k[(i + 1) % k.length]

/** En punkt sedd från ett fort: så långt framåt och åt höger. */
export const vidFortet = (f: Falt, lag: 0 | 1, fram: number, hoger: number): P2 => { const b = f.baser[lag], s = Math.sin(b.rikt), c = Math.cos(b.rikt); return [b.x + s * fram - c * hoger, b.z + c * fram + s * hoger] }
