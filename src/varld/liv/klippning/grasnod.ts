/** Rutnätet (grasrutor.ts) som en liten textur, och hur materialen läser den. */
import { ClampToEdgeWrapping, DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three/webgpu'
import { SOL } from '../../ljus'
import { T, type Nod } from '../../mark/brus'
import { solriktning } from '../../plats'
import { ur12 } from '../vagar'
import { KANT, RAMEN, RUTA, type Rutnat } from './grasrutor'

export interface Grasnod {
  /** p = x och z i världen. kort: 1 = nyklippt, 0 = långt. rikt = klipparens riktning. `horn` = läses i hörnen. */
  las(p: Nod, horn?: boolean): { kort: Nod; rikt: Nod }
  /** Ljus eller mörk rand, -1 till 1: ljus där stråna lutar bort från den som tittar (ut = från ögat till punkten), och lite för hur de ligger mot solen. */
  rand(rikt: Nod, ut: Nod): Nod
  /** Rutnätet har ändrats. */
  nytt(): void
  kasta(): void
}
export const solen = solriktning(SOL.dag.azimut, SOL.dag.hojd)

export function skapaGrasnod(r: Rutnat): Grasnod {
  const t = new DataTexture(r.data, r.nx, r.nz, RGBAFormat, UnsignedByteType), [ox, oz] = ur12(0, 0), [ax, az] = ur12(1, 0), [bx, bz] = ur12(0, 1), l = Math.hypot(solen.x, solen.z)
  t.wrapS = t.wrapT = ClampToEdgeWrapping; t.magFilter = t.minFilter = LinearFilter; t.needsUpdate = true
  const ex = T.vec2(ax - ox, az - oz), ez = T.vec2(bx - ox, bz - oz), sol = T.vec2(solen.x / l, solen.z / l)
  return {
    las(p, horn) {
      const q = p.sub(T.vec2(ox, oz)), uv = T.vec2(q.dot(ex).sub(RAMEN.x0).div(r.nx * RUTA), q.dot(ez).sub(RAMEN.z0).div(r.nz * RUTA)), v = (horn ? T.texture(t, uv).level(0) : T.texture(t, uv)).toVar()
      return { kort: T.smoothstep(KANT[0], KANT[1], v.a).mul(v.r).toVar(), rikt: v.gb.mul(255).sub(128).div(127).toVar() }
    },
    rand: (rikt, ut) => rikt.dot(ut.xz.normalize()).mul(0.8).sub(rikt.dot(sol).mul(0.45)).clamp(-1, 1),
    nytt() { t.needsUpdate = true },
    kasta() { t.dispose() }
  }
}
