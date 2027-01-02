/** Kläderna är samma material som gatans människor, plus snön som fastnar där bollarna tar (på sommaren: blöta fläckar), och en rasterton för den som kameran hamnar inne i. */
import { Vector4, type Object3D } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { HAKA } from '../../../varld/liv/manniska/kropp'
import { kroppsmaterial } from '../../../varld/liv/manniska/yta'
import type { Kvalitet, Lage } from '../../../varld/typer'
import { MEST_SNO } from '../typer'

const T = TSL as any // eslint-disable-line -- som i manniska/yta.ts
type Nod = any // eslint-disable-line

/** Det som skiljer per figur, i nätets userData. `traff` = fläckens mitt i vilohållningen och radien. `snoad` = x strött över hela, y frusen, z hur mycket av figuren som syns, w frö. */
export interface Flackar { traff: Vector4[]; snoad: Vector4 }
export const nyaFlackar = (fro: number): Flackar => ({ traff: Array.from({ length: MEST_SNO }, () => new Vector4(0, 9, 0, 0)), snoad: new Vector4(0, 0, 1, fro) })

export function folkmaterial(k: Kvalitet, arstid: Lage) {
  const m = kroppsmaterial(k), vatt = arstid !== 'jul', fint = k !== 'lag'
  const per = (las: (f: Flackar) => Vector4): Nod => T.uniform(new Vector4(), 'vec4').onObjectUpdate(({ object }: { object: Object3D }) => las(object.userData.flackar as Flackar))
  const S = per((f) => f.snoad), K = Array.from({ length: MEST_SNO }, (_, i) => per((f) => f.traff[i])), d = T.attribute('data', 'vec4')
  const p = T.positionGeometry, hud = T.step(T.abs(d.z.mul(255).sub(1)), 0.5), ansikte = hud.mul(T.step(HAKA[1], p.y))
  // Brus i vilohållningen, så att fläcken sitter stilla på tyget
  const n: Nod = T.mx_noise_float(p.mul(21).add(S.w)).toVar(), n2: Nod = fint ? T.mx_noise_float(p.mul(67).add(S.w)).toVar() : T.float(0)
  let flack: Nod = T.float(0), tjock: Nod = T.float(0)
  for (const q of K) {
    const a = p.sub(q.xyz)
    // Vattnet rinner neråt, snön sitter där den tog
    const v = vatt ? T.vec3(a.x, a.y.mul(T.mix(T.float(1), T.float(0.42), T.step(a.y, 0))), a.z) : a, in_ = q.w.mul(vatt ? 1.5 : 1).sub(v.length()).add(n.mul(vatt ? 0.03 : 0.042)).add(n2.mul(0.014))
    flack = flack.max(T.smoothstep(0, vatt ? 0.03 : 0.012, in_).mul(T.step(0.001, q.w))); tjock = tjock.max(T.smoothstep(0, 0.07, in_).mul(T.step(0.001, q.w)))
  }
  const upp = T.normalWorldGeometry.y
  if (vatt) {
    // Genomblöt: allt tyg är mörkt, med torra öar kvar tills man är riktigt full. Blött bomullstyg är matt, bara rännilarna på det blänker
    const blot = flack.max(T.smoothstep(0.5, 0.15, n.mul(0.5).add(0.62).sub(S.y.mul(0.95)).sub(S.x.mul(0.12))).mul(T.smoothstep(0.02, 0.4, S.y))).clamp(0, 1).toVar()
    m.colorNode = T.mix(m.colorNode as Nod, (m.colorNode as Nod).mul(T.mix(T.vec3(0.42, 0.43, 0.47), T.vec3(0.88), hud)), blot)
    const rannil: Nod = fint ? T.smoothstep(0.34, 0.5, T.mx_noise_float(p.mul(T.vec3(44, 9, 44)).add(S.w))) : T.float(0)
    m.roughnessNode = T.mix(m.roughnessNode as Nod, T.mix(T.mix(T.float(0.58), T.float(0.34), hud), T.float(0.16), rannil), blot)
  } else {
    // Stänk runt träffarna, och på den som är nersnöad ligger det på allt som pekar uppåt och i alla veck
    const stank = T.smoothstep(0.78, 0.86, n.mul(0.45).add(n2.mul(0.3)).add(0.5).add(S.x.mul(0.16))), stor: Nod = T.mx_noise_float(p.mul(6.5).add(S.w)).toVar(), frost = T.smoothstep(0.42, 0.56, upp.mul(0.34).add(stor.mul(0.42)).add(n.mul(0.24)).add(n2.mul(0.16)).add(T.smoothstep(0.75, 1.45, p.y).mul(0.24)).add(0.16)).mul(S.y)
    const sno = flack.max(stank.mul(T.step(0.01, S.x)).mul(0.9)).max(frost.mul(0.92)).mul(T.float(1).sub(ansikte.mul(0.8))).clamp(0, 1).toVar()
    // Kanten är tunn och lite genomskinlig, mitten en knölig klump
    const vit = T.vec3(0.84, 0.885, 0.95).mul(n.mul(0.1).add(n2.mul(0.1)).add(tjock.mul(0.1)).add(0.9))
    m.colorNode = T.mix(m.colorNode as Nod, vit, sno)
    m.roughnessNode = T.mix(m.roughnessNode as Nod, T.float(0.94), sno)
    m.emissiveNode = (m.emissiveNode as Nod).mul(T.float(1).sub(sno))
  }
  // Raster i stället för genomskinlighet: figuren ritas i vanlig ordning och behöver inget eget material
  const raster = T.fract(T.fract(T.dot(T.screenCoordinate.xy.floor(), T.vec2(0.06711056, 0.00583715))).mul(52.9829189))
  m.maskNode = raster.lessThan(S.z)
  return m
}
