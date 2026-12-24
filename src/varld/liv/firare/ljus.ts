/**
 * Eldens och tomteblossens ljus på dem som står i närheten. Riktiga punktljus kostar i varje material på hela gatan, och skulle flyttas varje bild.
 * De här räknas bara i festens egna material: kläderna, snön de står på och röken runt dem.
 */
import { Vector4 } from 'three/webgpu'
import * as TSL from 'three/tsl'
import type { Kvalitet } from '../../typer'

const T = TSL as any // eslint-disable-line -- som i manniska/yta.ts: läsbara uttryck, kontrolleras när shadern byggs
type Nod = any // eslint-disable-line

/** Så många ljus samtidigt: elden först, sedan blossen och stubinen, sist lyktan på bordet. I lag lyser lyktan bara själv. */
export const LJUS: Record<Kvalitet, number> = { lag: 3, mellan: 6, hog: 7 }
/** Vitt gnistljus och gul eld, styrka 1 på en meters håll. */
const BLOSSFARG = [1, 0.66, 0.34] as const, ELDFARG = [1, 0.42, 0.11] as const, LYKTFARG = [1, 0.5, 0.17] as const

export class Festljus {
  readonly n: number
  /** Lyktans nummer, -1 = finns inte. Blossen får alla nummer mellan elden och den. */
  readonly lykta: number
  /** Plats i världen och styrka. 0 = släckt. */
  readonly p: Vector4[]
  private u: Nod
  constructor(k: Kvalitet) { this.n = LJUS[k]; this.lykta = k === 'lag' ? -1 : this.n - 1; this.p = Array.from({ length: this.n }, () => new Vector4(0, -50, 0, 0)); this.u = T.uniformArray(this.p, 'vec4') }
  private farg(i: number): Nod { return T.vec3(...(i === this.lykta ? LYKTFARG : i ? BLOSSFARG : ELDFARG)) }
  /** Ljuset i en punkt. n = normalen eller null för rök, runt = hur långt ljuset når runt kanten, syns(i, mot) = hur mycket som når fram, null = inget alls. */
  infall(P: Nod, N: Nod | null, runt = 0.2, syns?: (i: number, mot: Nod) => Nod | null): Nod {
    let e: Nod = T.vec3(0)
    for (let i = 0; i < this.n; i++) {
      const l = this.u.element(i), d = l.xyz.sub(P), d2 = d.dot(d), f = syns ? syns(i, d) : null, c = N ? N.dot(d).div(d2.sqrt().max(1e-3)).add(runt).div(1 + runt).max(0) : T.float(0.6)
      let v = l.w.mul(c).div(d2.add(0.09))
      if (syns && !f) continue
      if (f) v = v.mul(f)
      // Bordsskivan skymmer lyktan för det som är under den
      if (i === this.lykta) v = v.mul(T.smoothstep(-0.04, 0.02, T.max(d.xz.length().mul(0.43).add(0.03), 0.2).sub(d.y)))
      e = e.add(this.farg(i).mul(v))
    }
    return e
  }
  /** Blänket i en slät yta: glaset, hatten och glittret. */
  blank(P: Nod, N: Nod, V: Nod, ra: Nod): Nod {
    let e: Nod = T.vec3(0)
    const m = T.float(2).div(ra.mul(ra).mul(ra).mul(ra).max(0.0004)).sub(2).max(1)
    for (let i = 0; i < this.n; i++) {
      const l = this.u.element(i), d = l.xyz.sub(P), d2 = d.dot(d), h = d.div(d2.sqrt().max(1e-3)).add(V).normalize()
      e = e.add(this.farg(i).mul(l.w.mul(N.dot(h).max(1e-3).pow(m)).mul(m.add(2).mul(0.125)).div(d2.add(0.05)).min(40)))
    }
    return e
  }
}
