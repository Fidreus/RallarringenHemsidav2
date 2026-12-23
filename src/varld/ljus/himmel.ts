/** Himlen: bakgrund, dis och omgivningsljus ur samma funktion, så att de alltid hör ihop. */
import { BackSide, ClampToEdgeWrapping, Color, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, PMREMGenerator, RepeatWrapping, SRGBColorSpace, Scene, SphereGeometry, Texture, Vector3, type CubeRenderTarget, type Node, type WebGPURenderer } from 'three/webgpu'
import { asin, atan, cameraPosition, dot, exp, float, floor, Fn, fog, hash, If, length, max, mix, mx_noise_float, normalize, normalWorldGeometry, positionLocal, positionWorld, renderGroup, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl'
import { solriktning } from '../plats'
import { hamtaBild } from '../texturer'
import type { Lage } from '../typer'

type F = Node<'float'>
type V3 = Node<'vec3'>

/** Solljusets riktning på dagen, och var solen gick ner i julläget. Samma tal finns i bered_himlar.py. */
export const SOL = { dag: { azimut: 115, hojd: 40 }, jul: { azimut: 230, hojd: 16 } } as const
const EL_MIN = -4, MAX = { dag: 2.6, jul: 1.3 }

/** 0 = dag, 1 = skymning. Styr himmel, dis och omgivningsljus. Rör inga material. */
export const uSkymning = uniform(0)
// Delas av alla material per bild (renderGroup). Annars hoppar three över enkla material som står stilla, och de behåller förra lägets dis.
const uSol = uniform(new Vector3()).setGroup(renderGroup) // riktning mot solen, eller mot skenet efter den
const uDis = uniform(new Color()).setGroup(renderGroup) // disets färg vänd från solen
const uDisSol = uniform(new Color()).setGroup(renderGroup) // ... och mot solen
const uDisTathet = uniform(0).setGroup(renderGroup) // per meter
const uDisHojd = uniform(3) //                    grader: hur högt diset når på himlen
const uSkog = uniform(new Color())
const uFalt = uniform(new Color()) //             fälten bortom scenens mark
const uMark = uniform(new Color()) //             ljuset som studsar upp från marken
const uGata = uniform(new Color()) //             husen och häckarna runt om, i omgivningsljuset

const VARDEN = {
  dag: { dis: [0.40, 0.46, 0.56], disSol: [0.66, 0.65, 0.62], tathet: 0.00055, disHojd: 5, skog: [0.030, 0.045, 0.030], falt: [0.095, 0.120, 0.045], mark: [0.26, 0.26, 0.21], gata: [0.13, 0.13, 0.10] },
  jul: { dis: [0.115, 0.150, 0.265], disSol: [0.62, 0.31, 0.17], tathet: 0.0015, disHojd: 4, skog: [0.012, 0.018, 0.034], falt: [0.120, 0.150, 0.250], mark: [0.135, 0.165, 0.25], gata: [0.045, 0.055, 0.085] }
} as const

const RAD = 180 / Math.PI, SKOG_AVST = 650 // meter till skogsbrynet på bakgrunden

const disfarg = (rikt: V3) => {
  const mot = dot(normalize(rikt.xz.add(1e-5)), normalize(uSol.xz)).mul(0.5).add(0.5)
  return mix(uDis, uDisSol, mot.pow(5)) as unknown as V3
}

/** Dis på ett visst avstånd: [färg, andel]. Nära har det grundfärgen, långt bort tar det upp skenet från solen. */
const disVid = (rikt: V3, avst: F) => {
  const andel = exp(avst.mul(uDisTathet).negate()).oneMinus()
  return [mix(uDis, disfarg(rikt), andel.mul(1.6).min(1)), andel] as unknown as [V3, F]
}

export interface Himmel {
  sattLage(lage: Lage): void
  solRiktning: Vector3
  kasta(): void
}

export function skapaHimmel(scen: Scene, r: WebGPURenderer, startlage: Lage): Himmel {
  const ladda = (lage: Lage) => {
    const t = new Texture()
    hamtaBild(t, `himlar/${lage}.jpg`, { klar: () => fanga() })
    t.colorSpace = SRGBColorSpace
    t.wrapS = RepeatWrapping
    t.wrapT = ClampToEdgeWrapping
    t.magFilter = LinearFilter
    t.minFilter = LinearMipmapLinearFilter
    t.generateMipmaps = true
    return t
  }
  const bilder: Record<Lage, Texture> = { dag: ladda('dag'), jul: ladda('jul') }

  /** Himlen i en riktning, utan mark. */
  const luft = (rikt: V3, el: F, niva: number) => {
    const uv = vec2(atan(rikt.x, rikt.z.negate()).div(Math.PI * 2).fract(), el.sub(EL_MIN).div(90 - EL_MIN).clamp(0, 1))
    const dag = texture(bilder.dag, uv).level(float(niva)).rgb.mul(MAX.dag)
    const jul = texture(bilder.jul, uv).level(float(Math.max(0, niva - 1))).rgb.mul(MAX.jul)
    return mix(dag, jul, uSkymning) as unknown as V3
  }

  const bakgrund = Fn(() => {
    const rikt = normalize(normalWorldGeometry).toVar() as unknown as V3
    const el = asin(rikt.y.clamp(-1, 1)).mul(RAD).toVar() as unknown as F
    const c = luft(rikt, el, 0).mul(uSkymning.oneMinus().mul(0.15).add(1)).toVar()
    // Solskivan. Finns bara här, aldrig i omgivningsljuset.
    const vinkel = length(rikt.sub(uSol)).mul(RAD)
    c.addAssign(vec3(1, 0.93, 0.8).mul(smoothstep(0.30, 0.24, vinkel).mul(60).add(exp(vinkel.mul(-0.55)).mul(0.5))).mul(uSkymning.oneMinus()))
    // Några få stjärnor, högt upp och bort från skenet.
    const p = rikt.mul(38), cell = floor(p), fro = dot(cell, vec3(1, 157, 113)).add(20000)
    const stj = normalize(cell.add(vec3(hash(fro), hash(fro.add(0.37)), hash(fro.add(0.71))).mul(0.6).add(0.2)))
    const ljus = hash(fro.add(3.3)), prick = exp(length(rikt.sub(stj)).mul(1100).pow(2).negate())
    c.addAssign(vec3(0.8, 0.9, 1).mul(prick.mul(smoothstep(0.93, 1, ljus).pow(2)).mul(0.9).mul(smoothstep(22, 60, el)).mul(uSkymning)))
    // Dis mot horisonten och skogsbrynet längst bort.
    const dis = disfarg(rikt).toVar()
    c.assign(mix(c, dis, exp(max(el, 0).div(uDisHojd).negate()).mul(0.85)))
    const v = normalize(rikt.xz.add(1e-5)), brus = (f: number, y: number) => mx_noise_float(vec3(v.x.mul(f), v.y.mul(f), y))
    const h = max(cameraPosition.y, 0.5), fot = h.div(-SKOG_AVST / RAD).toVar() // brynets fot sjunker när kameran stiger
    If(el.lessThan(2.6), () => {
      const taggar = brus(90, 9).abs().mul(0.4).add(brus(260, 2).abs().mul(0.28)).toVar()
      const topp = max(brus(3.1, 0).mul(0.55).add(brus(17, 4).mul(0.25)).add(taggar).add(1.25).add(fot), taggar.mul(0.5).add(0.1))
      const skog = mix(uSkog, dis, smoothstep(fot, 0.2, el).mul(smoothstep(-0.4, -2, fot)).mul(0.3).add(0.38).add(uSkymning.mul(0.06))) // bleknar bortåt, sett från luften
      // Landskapet framför brynet: fält och dungar som bleknar i samma dis som scenen, så att markens ytterkant inte syns.
      const avst = h.div(max(rikt.y.negate(), 1e-3)).min(SKOG_AVST), plats = cameraPosition.xz.add(v.mul(avst))
      const dunge = smoothstep(-0.05, 0.2, mx_noise_float(vec3(plats.mul(0.013), 3)).add(mx_noise_float(vec3(plats.mul(0.08), 8)).mul(0.6)))
      const [df, da] = disVid(rikt, avst as unknown as F)
      const land = mix(mix(uFalt, uSkog, dunge.mul(uSkymning.mul(-0.3).add(0.8))), df, da)
      c.assign(mix(c, mix(land, skog, smoothstep(-0.08, 0.02, el.sub(fot))), smoothstep(0.035, -0.035, el.sub(topp))))
    })
    return c
  })
  const s = scen as unknown as { backgroundNode: unknown; fogNode: unknown }
  s.backgroundNode = bakgrund()
  scen.backgroundIntensity = 1

  // Dis i scenen: samma färg som himlen har vid horisonten.
  const fran = positionWorld.sub(cameraPosition), avst = length(fran)
  s.fogNode = fog(...disVid(fran as unknown as V3, avst as unknown as F))

  // Omgivningsljus: himlen (suddig) plus mark och bebyggelse, fångat till en liten kub. Ingen sol i den.
  const rum = new Scene(), klot = new MeshBasicNodeMaterial({ side: BackSide, fog: false })
  klot.colorNode = Fn(() => {
    const rikt = normalize(positionLocal).toVar() as unknown as V3
    const el = asin(rikt.y.clamp(-1, 1)).mul(RAD).toVar() as unknown as F
    const c = luft(rikt, el, 3).toVar()
    c.assign(mix(c, disfarg(rikt), exp(max(el, 0).div(uDisHojd).negate()).mul(0.85)))
    const v = normalize(rikt.xz.add(1e-5)), brus = (f: number, y: number) => mx_noise_float(vec3(v.x.mul(f), v.y.mul(f), y))
    const topp = brus(2.3, 7).mul(6).add(brus(9, 3).mul(4)).add(12)
    // Kameran ställer in vitbalansen mot det blå: ljuset på snö och i skuggor är blått, men inte lika blått som himlen.
    c.assign(mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), uSkymning.mul(0.18).add(0.2)).mul(uSkymning.mul(0.85).add(0.85)))
    c.assign(mix(c, uGata.mul(brus(14, 1).mul(0.5).add(1)), smoothstep(0.8, -0.8, el.sub(topp))))
    c.assign(mix(c, uMark, smoothstep(0.5, -3, el)))
    return c
  })()
  const form = new SphereGeometry(10, 48, 32)
  rum.add(new Mesh(form, klot))
  const gen = new PMREMGenerator(r)
  let kub: CubeRenderTarget | null = null, slut = false
  function fanga() {
    if (slut) return
    kub = (gen as unknown as { fromScene(s: Scene, sigma: number, near: number, far: number, o: object): CubeRenderTarget }).fromScene(rum, 0, 0.1, 50, { size: 256, renderTarget: kub })
    scen.environment = kub.texture
  }

  const solRiktning = new Vector3()
  const sattLage = (lage: Lage) => {
    const v = VARDEN[lage]
    uSkymning.value = lage === 'jul' ? 1 : 0
    solRiktning.copy(solriktning(SOL[lage].azimut, SOL[lage].hojd))
    uSol.value.copy(solRiktning)
    uDis.value.fromArray(v.dis); uDisSol.value.fromArray(v.disSol); uSkog.value.fromArray(v.skog); uFalt.value.fromArray(v.falt); uMark.value.fromArray(v.mark); uGata.value.fromArray(v.gata)
    uDisTathet.value = v.tathet
    uDisHojd.value = v.disHojd
    fanga()
  }
  sattLage(startlage)
  scen.environmentIntensity = 1
  return {
    sattLage, solRiktning,
    kasta() {
      slut = true
      Object.values(bilder).forEach((t) => t.dispose())
      kub?.dispose(); gen.dispose(); klot.dispose(); form.dispose()
      scen.environment = null; s.backgroundNode = null; s.fogNode = null
    }
  }
}
