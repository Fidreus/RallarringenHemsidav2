import { Color, type MeshStandardNodeMaterial, type Node } from 'three/webgpu'
import {
  color, float, materialColor, materialMetalness, materialRoughness, mix, mx_noise_float,
  normalWorldGeometry, positionWorld, smoothstep, uniform, vec3
} from 'three/tsl'

/** Gemensamma reglage som alla material läser. Ändras bara via `sattMiljo`. */
export const uSno = uniform(0) //  0 = barmark, 1 = snötäckt
export const uNatt = uniform(0) // 0 = dag, 1 = skymning/natt (lampor och fönster lyser)
export const uMidnatt = uniform(0) // 0 = skymning, 1 = djup natt på nyår. uNatt är 1 i båda
export const uNissar = uniform(1) // tomtenissarna på trapporna och i trädgårdarna: 0 i vintervyn, annars 1
/** Fyrverkeriernas ljus över gatan just nu, i samma mått som allmänljuset nedan. Den som ritar dem sätter det varje bild, svart annars. */
export const uBlixt = uniform(new Color(0, 0, 0))
export const uTid = uniform(0) //  sekunder, för vind och blinkande ljus
export const uVind = uniform(0.35)

export function sattMiljo(m: { sno?: number; natt?: number; vind?: number; midnatt?: number; nissar?: number }) {
  if (m.sno !== undefined) uSno.value = m.sno
  if (m.natt !== undefined) uNatt.value = m.natt
  if (m.vind !== undefined) uVind.value = m.vind
  if (m.midnatt !== undefined) uMidnatt.value = m.midnatt
  if (m.nissar !== undefined) uNissar.value = m.nissar
}

type Rgb = readonly [number, number, number]
/** Allmänljuset på vit snö i skymningen och i djup natt, linjärt. Uppmätt i färdiga bilder: himlen (ljus/himmel.ts) ger det. */
const SKYMNINGSLJUS: Rgb = [0.083, 0.111, 0.245], NATTLJUS: Rgb = [0.032, 0.038, 0.060]
const ljushet = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b, blixt = uBlixt as unknown as Node<'vec3'>, nattens = blixt.add(vec3(...NATTLJUS)).div(vec3(...SKYMNINGSLJUS))
/** För färger som är färdigbelysta av skymningen (rök, snöflingor, glitter): mörknar lika mycket som allt annat, behåller sin ton och får färg av fyrverkerierna. 1 när det inte är nyår. */
export const nattdamp = mix(vec3(1), blixt.add(ljushet(NATTLJUS)).div(ljushet(SKYMNINGSLJUS)), uMidnatt) as unknown as Node<'vec3'>
/**
 * Lampsken som läggs på genom att ytan görs så och så många gånger ljusare. andel = hur mycket i skymningen, ljus = lampans eget ljus på vit snö.
 * I djup natt räknas andelen ur ljuset, så att lampan är lika stark fast allt runt om är mörkare. När en raket lyser upp snön blir andelen mindre, annars bränner
 * pölen ut, men bara en del av vägen: raketens ljus når inte alla väggar, och de ska varken slockna eller få motsatt färg.
 */
export const lampandel = (andel: Rgb, ljus: Rgb | Node<'vec3'>) => mix(vec3(...andel), (Array.isArray(ljus) ? vec3(...(ljus as Rgb)) : ljus as Node<'vec3'>).div(vec3(...NATTLJUS).add(blixt.dot(vec3(0.2126, 0.7152, 0.0722)).mul(0.35))), uMidnatt) as unknown as Node<'vec3'>
/** Som nattdamp för en färdig bild av gatan (det fönstren speglar), men tända fönster i den lyser som förut. */
export const nattbild = (c: Node<'vec3'>) => c.mul(mix(vec3(1), mix(nattens, vec3(1), smoothstep(0.3, 0.6, c.r)), uMidnatt)) as unknown as Node<'vec3'>

/**
 * Skuggkroppar: nät på det här lagret (`o.layers.set(SKUGGLAGER)`, castShadow = true) syns inte i bilden men ritas i solens skuggkartor.
 * Ett detaljerat nät kan då ha castShadow = false och låta en enkel kropp skugga i sitt ställe.
 */
export const SKUGGLAGER = 1
/**
 * Sätt `skuggor` till true medan stora saker med skugga far fram (bilspel). Då ritas den nära skuggkartan om varje bild.
 * `langbana` är sant medan en bana som går långt utanför gatan körs: då gäller de enklare formerna på håll (fjarran.ts) även inne på gatan.
 */
export const rorelse = { skuggor: false, langbana: false }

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
