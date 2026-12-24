/**
 * Gatlyktornas ljus på marken, bakat till en liten karta som markens material läser. Då följer ljuset snövallar, kantstenar och hjulspår av sig självt och inget
 * extra behöver ritas ovanpå. Marken runt nr 66 har andra material och får samma ljus av pölarna i prylar/index.ts, som är klippta vid den färdiga ytans kant.
 */
import { ClampToEdgeWrapping, DataTexture, LinearFilter, RedFormat, UnsignedByteType, type NodeMaterial } from 'three/webgpu'
import { uMidnatt, uNatt } from '../../miljo'
import { T, type Nod } from '../../mark/brus'
import { LYKTOR, type Lykta } from '../prylar/lista'
import { NARA66 as N, tillRam } from './former'

/** Lampans färg delad med skymningens: så mycket ljusare blir varje kanal. */
export const LYKTFARG = [1, 0.66, 0.36] as const
/** Lyktans eget ljus på vit snö, för djup natt: varmvitt. */
export const LYKTLJUS = [0.125, 0.099, 0.070] as const
/** Pölens mitt i världen, räckvidd i meter och styrka. Gatlyktans arm når 1,9 m ut över gatan. */
export const pol = (l: Lykta) => (l.slag === 'gard' ? { x: l.x, z: l.z, r: 5, styrka: 4 } : { x: l.x + l.n[0] * 1.9, z: l.z + l.n[1] * 1.9, r: 9.5, styrka: 7 })
/** Armaturen lyser brett: jämnt ljus närmast under och ett långt mjukt avtagande utåt. r2 = avståndet i kvadrat, 1 vid kanten. */
const avtag = (r2: number) => (r2 < 1 ? (1 - r2) ** 2 / (1 + 3.2 * r2) : 0)

const STEG = 1, TOPP = 8
let karta: { tex: DataTexture; x0: number; z0: number; b: number; h: number } | undefined
function lyktkarta() {
  if (karta) return karta
  const P = LYKTOR.map((l) => { const p = pol(l), [x, z] = tillRam(p.x, p.z); return { ...p, x, z } }), x0 = Math.floor(Math.min(...P.map((p) => p.x)) - 11), z0 = Math.floor(Math.min(...P.map((p) => p.z)) - 11)
  const b = Math.ceil((Math.max(...P.map((p) => p.x)) + 11 - x0) / STEG / 4) * 4, h = Math.ceil((Math.max(...P.map((p) => p.z)) + 11 - z0) / STEG), e = new Float32Array(b * h)
  for (const p of P) for (let j = Math.floor((p.z - p.r - z0) / STEG); j <= (p.z + p.r - z0) / STEG; j++) for (let i = Math.floor((p.x - p.r - x0) / STEG); i <= (p.x + p.r - x0) / STEG; i++) e[j * b + i] += p.styrka * avtag((((i + 0.5) * STEG + x0 - p.x) ** 2 + ((j + 0.5) * STEG + z0 - p.z) ** 2) / p.r ** 2)
  // Roten ur, så att det svaga ljuset längst ut inte blir trappsteg
  const tex = new DataTexture(Uint8Array.from(e, (v) => Math.round(Math.sqrt(Math.min(1, v / TOPP)) * 255)), b, h, RedFormat, UnsignedByteType)
  tex.wrapS = tex.wrapT = ClampToEdgeWrapping; tex.magFilter = tex.minFilter = LinearFilter; tex.needsUpdate = true
  return (karta = { tex, x0, z0, b, h })
}

/** Lyktornas ljus vid p (husramen för nr 66). Gånger LYKTFARG är det så mycket ljusare ytan blir i skymningen. */
function lyktstyrka(p: Nod): Nod {
  const k = lyktkarta(), v = T.texture(k.tex, p.sub(T.vec2(k.x0, k.z0)).div(T.vec2(k.b * STEG, k.h * STEG))).level(0).x
  return v.mul(v).mul(TOPP).mul(uNatt)
}
/** Pölarnas andel av ljuset: hela innanför kanten på ytan runt nr 66, inget en halvmeter utanför. Utan övergången syns minsta höjdskillnad som ett streck. */
export const polandel = (p: Nod): Nod => T.smoothstep(-0.45, -0.05, T.min(T.min(p.x.sub(N.x0), T.float(N.x1).sub(p.x)), T.min(p.y.sub(N.z0), T.float(N.z1).sub(p.y))))
/** Gör det färdiga materialet ljusare under lyktorna, så att ytan behåller sin egen färg och form. */
export function medLyktsken<M extends NodeMaterial>(m: M, p: Nod = T.positionGeometry.xz): M {
  const v = lyktstyrka(p).toVar(), x = T.vec3(...LYKTFARG).mul(v).toVar(), andel = polandel(p).toVar()
  // I djup natt läggs ljuset till i stället, annars skulle varje fyrverkeri lysa många gånger starkare i pölen än bredvid
  const natt = T.output.rgb.add(T.diffuseColor.rgb.mul(T.vec3(...LYKTLJUS)).mul(v).mul(andel.oneMinus()).mul(T.normalWorld.y.max(0).mul(0.7).add(0.3)))
  m.outputNode = T.vec4(T.mix(T.output.rgb.mul(x.add(1).div(x.mul(andel).add(1))), natt, uMidnatt), T.output.a)
  return m
}
