/**
 * Bildton: AgX (samma kurva som three) med lite mer kontrast och mättnad, så att tegel och gräs får färg som i fotona.
 * Ligger som tonkurva i renderaren, så direkt rendering och bildkedjan ger samma färg.
 */
import { CustomToneMapping, type Node, type WebGPURenderer } from 'three/webgpu'
import { clamp, dot, float, Fn, log2, mat3, max, mix, pow, vec3 } from 'three/tsl'

const STYRKA = 1.12, KONTRAST = 1.3, MATTNAD = 1.22

const TILL_2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.088), vec3(0.0433, 0.0113, 0.8956))
const FRAN_2020 = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187))
const IN = mat3(vec3(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859))
const UT = mat3(vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405))

const bildton = Fn(([farg, exponering]: [Node<'vec3'>, Node<'float'>]) => {
  const c = IN.mul(TILL_2020.mul(farg.mul(exponering))).toVar()
  c.assign(clamp(log2(max(c, 1e-10)).add(12.47393).div(16.5), 0, 1))
  const c2 = c.mul(c).toVar(), c4 = c2.mul(c2).toVar()
  c.assign(c4.mul(c2).mul(15.5).sub(c4.mul(c).mul(40.14)).add(c4.mul(31.96)).sub(c2.mul(c).mul(6.868)).add(c2.mul(0.4298)).add(c.mul(0.1191)).sub(0.00232))
  c.assign(pow(max(c.mul(STYRKA), 0), vec3(KONTRAST)))
  c.assign(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, float(MATTNAD)))
  c.assign(pow(max(UT.mul(c), 0), vec3(2.2)))
  return clamp(FRAN_2020.mul(c), 0, 1)
})

export function sattBildton(r: WebGPURenderer) {
  const bibliotek = (r as unknown as { library: { addToneMapping(f: unknown, typ: number): void; getToneMappingFunction(typ: number): unknown } }).library
  if (!bibliotek.getToneMappingFunction(CustomToneMapping)) bibliotek.addToneMapping(bildton, CustomToneMapping)
  r.toneMapping = CustomToneMapping
  r.toneMappingExposure = 1
  r.dithering = true
}
