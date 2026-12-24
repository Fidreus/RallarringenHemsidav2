import { Color, type MeshStandardNodeMaterial, type Node } from 'three/webgpu'
import {
  color, float, materialColor, materialMetalness, materialRoughness, mix, mx_noise_float,
  normalWorldGeometry, positionWorld, smoothstep, uniform
} from 'three/tsl'

/** Gemensamma reglage som alla material läser. Ändras bara via `sattMiljo`. */
export const uSno = uniform(0) //  0 = barmark, 1 = snötäckt
export const uNatt = uniform(0) // 0 = dag, 1 = skymning/natt (lampor och fönster lyser)
export const uMidnatt = uniform(0) // 0 = skymning, 1 = djup natt på nyår. uNatt är 1 i båda
/** Fyrverkeriernas ljus över gatan just nu, i samma mått som allmänljuset nedan. Den som ritar dem sätter det varje bild, svart annars. */
export const uBlixt = uniform(new Color(0, 0, 0))
export const uTid = uniform(0) //  sekunder, för vind och blinkande ljus
export const uVind = uniform(0.35)

export function sattMiljo(m: { sno?: number; natt?: number; vind?: number; midnatt?: number }) {
  if (m.sno !== undefined) uSno.value = m.sno
  if (m.natt !== undefined) uNatt.value = m.natt
  if (m.vind !== undefined) uVind.value = m.vind
  if (m.midnatt !== undefined) uMidnatt.value = m.midnatt
}

/**
 * Skuggkroppar: nät på det här lagret (`o.layers.set(SKUGGLAGER)`, castShadow = true) syns inte i bilden men ritas i solens skuggkartor.
 * Ett detaljerat nät kan då ha castShadow = false och låta en enkel kropp skugga i sitt ställe.
 */
export const SKUGGLAGER = 1
/** Sätt `skuggor` till true medan stora saker med skugga far fram (bilspel). Då ritas den nära skuggkartan om varje bild. */
export const rorelse = { skuggor: false }

export const SNOFARG = new Color(0.86, 0.9, 0.96)

export interface SnoVal {
  /** Hur mycket ytan måste peka uppåt innan snön ligger kvar: [börjar, täcker]. */
  lutning?: [number, number]
  /** Storlek på fläckigheten i meter. */
  brus?: number
  /** 0..1, hur mycket av ytan som täcks som mest. */
  styrka?: number
}

/** Mask 0..1: var snön ligger på en yta. */
export function snomask({ lutning = [0.35, 0.8], brus = 0.7, styrka = 1 }: SnoVal = {}): Node<'float'> {
  const fl = mx_noise_float(positionWorld.div(brus)).mul(0.5).add(mx_noise_float(positionWorld.div(brus * 0.21)).mul(0.25))
  const upp = normalWorldGeometry.y.add(fl.mul(0.25))
  return smoothstep(float(lutning[0]), float(lutning[1]), upp).mul(uSno).mul(styrka) as unknown as Node<'float'>
}

/** Lägger snö på uppåtvända ytor. Anropa EFTER att materialets egna noder är satta. */
export function medSno<M extends MeshStandardNodeMaterial>(mat: M, val: SnoVal = {}): M {
  const m = snomask(val)
  mat.colorNode = mix((mat.colorNode ?? materialColor) as never, color(SNOFARG) as never, m as never) as never
  mat.roughnessNode = mix((mat.roughnessNode ?? materialRoughness) as never, float(0.85) as never, m as never) as never
  mat.metalnessNode = mix((mat.metalnessNode ?? materialMetalness) as never, float(0) as never, m as never) as never
  return mat
}
