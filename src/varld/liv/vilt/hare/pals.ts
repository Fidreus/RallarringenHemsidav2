/**
 * Harens päls är katternas (djur/pals.ts) med en sak till: hårstråna har svarta spetsar över ett gulbrunt band och är mörka längst in,
 * och de ligger i tofsar så att ryggen blir spräcklig. Det räknas ovanpå kattens färg, så allt annat (ögon, morrhår, skugga, rörelse) är gemensamt.
 */
import { Vector4, type MeshStandardNodeMaterial, type Object3D } from 'three/webgpu'
import * as TSL from 'three/tsl'
import type { Kvalitet } from '../../../typer'
import { palsmaterial, type Djurdata } from '../../djur/pals'

const T = TSL as any // eslint-disable-line -- samma som i djur/pals.ts

/** ton: färgen gångras med xyz, och w = hur spräcklig just den här haren är. */
export interface Hardata extends Djurdata { ton: Vector4 }

export function harpals(kval: Kvalitet): MeshStandardNodeMaterial {
  const m = palsmaterial(kval), data = (n: 'a' | 'ton') => T.uniform(new Vector4()).onObjectUpdate(({ object }: { object: Object3D }) => (object.userData.djur as Hardata)[n])
  const a = data('a'), ton = data('ton'), d = T.attribute('pals', 'vec4'), f = T.attribute('farg', 'vec4'), kam = T.attribute('tangent', 'vec4').xyz, p0 = T.positionGeometry, h = T.varying(T.float(T.instanceIndex).mul(a.x).max(T.step(d.x, 0.0005).mul(0.55))) // utan lager räknas ytan som spetsarna
  const ovanpa = T.Fn(() => {
    const pals = T.step(d.y, 1), bredd = T.length(T.fwidth(p0)).toVar(), n = f.w.mul(ton.w).toVar()
    // Spetsarna: brus draget längs håren. När stråna blir smalare än en bildpunkt tar medelvärdet över, så att haren inte byter färg på håll
    const brus = (tat: number, skjut: number, drag: number, prov: number) => { let s = T.float(0); for (let i = 0; i < prov; i++) s = s.add(T.mx_noise_float(p0.mul(tat).add(kam.mul((i - (prov - 1) / 2) * drag)).add(skjut))); return s.div(prov ** 0.62) }
    const syns = (tat: number) => T.smoothstep(1.3, 0.35, bredd.mul(tat)), grovt = syns(140).toVar(), stor = brus(70, 21.3, 1, 1).mul(syns(70)).toVar(), stra = T.float(0).toVar(), v = stor.mul(0.25).toVar()
    // De fina stråna räknas bara när de går att se
    T.If(grovt.greaterThan(0), () => { stra.assign(brus(430, 11.7, 1.3, kval === 'lag' ? 1 : 2).mul(syns(430))); v.addAssign(brus(140, 3.1, 1.2, kval === 'lag' ? 1 : 2).mul(grovt).mul(0.85).add(stra)) })
    const spets = T.mix(stor.mul(0.5).add(0.42), T.smoothstep(-0.14, 0.36, v), grovt).mul(T.smoothstep(0.15, 0.95, h).mul(0.7).add(0.3)).mul(n), gul = T.smoothstep(0.02, -0.45, v).mul(n)
    return T.mix(T.vec3(1), T.mix(T.vec3(1), T.vec3(1.3, 1.24, 1.12), gul).mul(T.mix(T.vec3(1), T.vec3(0.2, 0.185, 0.18), spets.clamp(0, 1))).mul(stra.mul(0.75).add(1)).mul(ton.xyz), pals)
  })().toVar()
  m.colorNode = (m.colorNode as any).mul(ovanpa) // eslint-disable-line
  m.emissiveNode = (m.emissiveNode as any).mul(ovanpa) // eslint-disable-line -- strålkastarens sken
  return m
}
