/** Himlen: bakgrund, dis och omgivningsljus ur samma funktion, så att de alltid hör ihop. */
import { BackSide, ClampToEdgeWrapping, Color, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, PMREMGenerator, RepeatWrapping, SRGBColorSpace, Scene, SphereGeometry, Texture, Vector3, type CubeRenderTarget, type Node, type WebGPURenderer } from 'three/webgpu'
import { asin, atan, cameraPosition, cameraProjectionMatrix, dot, exp, exp2, float, floor, Fn, fog, fract, hash, If, length, log2, max, mix, mx_noise_float, normalize, normalWorldGeometry, positionLocal, positionWorld, renderGroup, screenSize, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { solriktning } from '../plats'
import { hamtaBild } from '../texturer'
import type { Lage } from '../typer'

type F = Node<'float'>
type V3 = Node<'vec3'>

/** Solljusets riktning på dagen, och var solen gick ner i julläget. Samma tal finns i bered_himlar.py. */
export const SOL = { dag: { azimut: 115, hojd: 40 }, jul: { azimut: 230, hojd: 16 } } as const
/** Växjö ligger knappt fyra kilometer rakt söderut. På nyår kommer det enda skenet på himlen därifrån. */
const STADEN = { azimut: 176, hojd: 5 }
const EL_MIN = -4, MAX = { dag: 2.6, jul: 1.3 }

/** 0 = dag, 1 = skymning. Styr himmel, dis och omgivningsljus. Rör inga material. */
export const uSkymning = uniform(0)
/** 1 = djup natt i stället för skymning. Byts tvärt som uSkymning, under den bild som tonar bort. uMidnatt (miljo.ts) går mjukt efteråt och tänder lamporna. */
const uDjup = uniform(0)
// Delas av alla material per bild (renderGroup). Annars hoppar three över enkla material som står stilla, och de behåller förra lägets dis.
const uSol = uniform(new Vector3()).setGroup(renderGroup) // riktning mot solen, eller mot skenet efter den
const uDis = uniform(new Color()).setGroup(renderGroup) // disets färg vänd från solen
const uDisSol = uniform(new Color()).setGroup(renderGroup) // ... och mot solen
const uDisTathet = uniform(0).setGroup(renderGroup) // per meter
const uDisHojd = uniform(3) //                    grader: hur högt diset når på himlen
const uSkog = uniform(new Color()) //             barrskog
const uLov = uniform(new Color()) //              lövskog, på vintern kala kvistar med snö emellan
const uFalt = uniform(new Color()) //             fälten bortom scenens mark
const uMark = uniform(new Color()) //             ljuset som studsar upp från marken
const uGata = uniform(new Color()) //             husen och häckarna runt om, i omgivningsljuset

const VARDEN = {
  dag: { dis: [0.60, 0.66, 0.755], disSol: [0.80, 0.79, 0.765], tathet: 0.00034, disHojd: 5, skog: [0.034, 0.050, 0.028], lov: [0.075, 0.105, 0.036], falt: [0.130, 0.165, 0.058], mark: [0.36, 0.375, 0.37], gata: [0.21, 0.22, 0.225] },
  jul: { dis: [0.115, 0.150, 0.265], disSol: [0.62, 0.31, 0.17], tathet: 0.0015, disHojd: 4, skog: [0.020, 0.028, 0.050], lov: [0.050, 0.062, 0.105], falt: [0.120, 0.150, 0.250], mark: [0.135, 0.165, 0.25], gata: [0.045, 0.055, 0.085] },
  nyar: { dis: [0.0115, 0.0140, 0.0225], disSol: [0.037, 0.030, 0.0225], tathet: 0.0007, disHojd: 3.2, skog: [0.0032, 0.0042, 0.0066], lov: [0.0080, 0.0095, 0.0140], falt: [0.0205, 0.0245, 0.0370], mark: [0.0340, 0.0390, 0.0560], gata: [0.0220, 0.0215, 0.0250] }
} as const

const RAD = 180 / Math.PI, SKOG_AVST = 650, LANGST = 9000, RADER = 9 // meter till det närmaste skogsbrynet på bakgrunden och till horisonten, och trädrader per fördubblat avstånd

/** Ögat vänjer sig vid mörkret: snön och husen får så här mycket mer av nattens ljus än himlen själv visar. */
const NATTOGA = 2.4

/** Från luften på dagen är diset tunnare, börjar längre bort och är blåare: man ser över det som ligger nere vid marken. */
const uppe = smoothstep(12, 45, cameraPosition.y).mul(uSkymning.oneMinus())
const disfarg = (rikt: V3) => {
  const mot = dot(normalize(rikt.xz.add(1e-5)), normalize(uSol.xz)).mul(0.5).add(0.5)
  return mix(mix(uDis, vec3(1, 1.1, 1.26), uppe), uDisSol, mot.pow(5)) as unknown as V3
}

/** Dis på ett visst avstånd: [färg, andel]. Nära har det grundfärgen, långt bort tar det upp skenet från solen. */
const disVid = (rikt: V3, avst: F) => {
  const andel = exp(max(avst.sub(uppe.mul(70)), 0).mul(uDisTathet).mul(uppe.mul(-0.5).add(1)).negate()).oneMinus()
  return [mix(uDis, disfarg(rikt), andel.mul(1.6).min(1)), andel] as unknown as [V3, F]
}

/** Vintergatans pol i världen vid tolvslaget: Vintergatan är storcirkeln vinkelrätt mot den. Räknad med `riktning` i stjarnhimmel.ts. */
export const VINTERGATSPOL = [0.8889, 0.3582, -0.2855] as const

export interface Himmel {
  sattLage(lage: Lage): void
  /** Djup natt i stället för skymning. */
  sattNyar(pa: boolean): void
  solRiktning: Vector3
  kasta(): void
}

export function skapaHimmel(scen: Scene, r: WebGPURenderer, startlage: Lage, nyar = false): Himmel {
  let natt = nyar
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

  /** Djup natt: nästan svart rakt upp, lite ljusare lågt ner, och stadens gula sken över skogen i söder. */
  const nattluft = (rikt: V3, el: F) => {
    const h = max(el, 0).toVar(), mot = dot(normalize(rikt.xz.add(1e-5)), normalize(uSol.xz)).mul(0.5).add(0.5).toVar()
    const c = mix(vec3(0.0135, 0.0165, 0.0265), vec3(0.0042, 0.0060, 0.0125), h.div(90).pow(0.42))
    return c.add(vec3(0.040, 0.0305, 0.0190).mul(exp(h.div(mot.mul(mot).mul(6).add(3)).negate()).mul(mot.pow(9).mul(0.92).add(0.08)))) as unknown as V3
  }
  /** Vintergatan: ett svagt, flockigt stråk från nordväst över Kusken ner mot Sirius. */
  const vintergatan = (rikt: V3, el: F) => {
    const tvars = dot(rikt, vec3(...VINTERGATSPOL)).toVar(), moln = mx_noise_float(rikt.mul(5)).mul(0.6).add(mx_noise_float(rikt.mul(13)).mul(0.4)).toVar()
    const band = exp(tvars.div(0.17).pow(2).negate()).mul(moln.mul(0.9).add(0.75)).sub(exp(tvars.add(moln.mul(0.05)).div(0.045).pow(2).negate()).mul(0.3)).max(0)
    return vec3(0.0058, 0.0062, 0.0080).mul(band).mul(smoothstep(4, 40, el)) as unknown as V3
  }

  /** Himlen i en riktning, utan mark. */
  const luft = (rikt: V3, el: F, niva: number) => {
    const uv = vec2(atan(rikt.x, rikt.z.negate()).div(Math.PI * 2).fract(), el.sub(EL_MIN).div(90 - EL_MIN).clamp(0, 1))
    const dag = texture(bilder.dag, uv).level(float(niva)).rgb.mul(MAX.dag)
    const jul = texture(bilder.jul, uv).level(float(Math.max(0, niva - 1))).rgb.mul(MAX.jul)
    return mix(dag, jul, uSkymning) as unknown as V3
  }

  /** Småländskt landskap bortom scenens mark: trädtoppar rad på rad, fält och sjöar som försvinner i diset, och en låg ås vid horisonten. */
  const landskap = (rikt: V3, el: F, himmel: V3, dis: V3, h: F) => {
    const v = normalize(rikt.xz.add(1e-5)), brus = (f: number, y: number) => mx_noise_float(vec3(v.x.mul(f), v.y.mul(f), y))
    const taggar = brus(90, 9).abs().mul(0.4).add(brus(260, 2).abs().mul(0.28)).toVar(), lagt = smoothstep(20, 6, h) // nere på marken
    // Avståndet räknas i rader av träd, tätare ju längre bort. Raden slutar taggigt, och allt i den hör till samma avstånd: då får fält och sjöar bryn i stället för raka gränser
    const avst = h.div(max(rikt.y.negate(), h.div(LANGST))).toVar(), fint = smoothstep(3200, 500, avst).toVar(), vag = brus(7, 31).mul(3).mul(fint).toVar(), djup = log2(avst.div(250)).mul(RADER).add(vag).toVar()
    const rad = floor(djup), tatt = exp2(rad.div(RADER)).mul(250 / 4).toVar(), prick = (f: number, y: number) => mx_noise_float(vec3(v.x.mul(tatt).mul(f), v.y.mul(tatt).mul(f), rad.mul(y).add(y * 9)))
    const topp = prick(1, 7.3).add(prick(2.3, 3.1).mul(0.6)).mul(fint).toVar(), nr = djup.add(topp.mul(1.15)).toVar()
    const plats = cameraPosition.xz.add(v.mul(mix(avst, exp2(floor(nr).add(0.5).sub(vag).div(RADER)).mul(250), fint))).toVar()
    const oppet = mx_noise_float(vec3(plats.mul(0.0031), 3)).add(mx_noise_float(vec3(plats.mul(0.011), 8)).mul(0.5)).negate().toVar()
    const trad = mix(uSkog, uLov, smoothstep(-0.35, 0.5, mx_noise_float(vec3(plats.mul(0.007), 21)).add(topp.mul(0.7)))).mul(mix(1, fract(nr).mul(0.7).add(0.6).add(topp.mul(0.3)), fint))
    const sjo = smoothstep(0.2, 0.24, mx_noise_float(vec3(plats.mul(vec2(0.00055, 0.0008)), 40))).mul(smoothstep(1300, 1700, avst)).mul(smoothstep(6500, 5000, avst))
    const mark = mix(mix(trad, uFalt, smoothstep(0.26, 0.34, oppet).mul(smoothstep(8000, 4000, avst))), mix(dis.mul(1.25), uFalt, uSkymning), sjo)
    // Enstaka fönster i gårdar och byar långt bort. I djup natt lyser stan i söder också, och ingen lampa är smalare än ett par bildpunkter
    const stad = smoothstep(0.93, 0.99, dot(v, normalize(uSol.xz))).mul(smoothstep(1500, 2300, avst)).mul(smoothstep(6000, 4200, avst)).mul(uDjup).toVar()
    const bred = mix(tatt, tatt.min(cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y).mul(0.17)), uDjup), ruta = vec3(v.x.mul(bred), v.y.mul(bred), nr), lott = hash(dot(floor(ruta), vec3(1, 157, 113)).add(90000)).toVar(), lampa = step(mix(0.9, stad.mul(-0.35).add(0.8), uDjup), lott).mul(exp(length(fract(ruta).sub(0.5)).mul(4.5).pow(2).negate())).mul(smoothstep(0.05, 0.3, oppet).max(stad)).mul(smoothstep(300, 600, avst)).mul(fint.max(stad)).mul(uSkymning)
    // I djup natt är de fler, och där finns gatlyktor också: gamla gula och nya vita. Längst bort i söder ligger stan
    const lyse = mix(vec3(1.5, 0.80, 0.30), vec3(1.25, 1.2, 1.1), step(0.55, fract(lott.mul(571))))
    const [df, da] = disVid(rikt, avst as unknown as F), land = mix(mark, df, da.min(0.9)).add(mix(vec3(1, 0.52, 0.18), lyse, uDjup).mul(lampa))
    // Från marken skymmer det närmaste brynet allt annat. Uppifrån sjunker det ner bland raderna
    const fot = h.div(-SKOG_AVST / RAD), bryn = fot.add(brus(3.1, 0).mul(0.55).add(brus(17, 4).mul(0.25)).add(taggar).add(1.25).mul(lagt)), narmast = mix(mix(uSkog, uLov, 0.3), dis, uSkymning.mul(0.06).add(0.38))
    const kull = brus(2.3, 11).mul(0.14).add(brus(9, 5).mul(0.05)).add(taggar.mul(0.12)).add(0.12)
    return mix(mix(himmel, land, smoothstep(0.03, -0.03, el.sub(kull))), narmast, smoothstep(0.035, -0.035, el.sub(bryn)).mul(smoothstep(-0.08, 0.02, el.sub(fot))).mul(lagt.min(0.2).mul(5))) as unknown as V3
  }

  const bakgrund = Fn(() => {
    const rikt = normalize(normalWorldGeometry).toVar() as unknown as V3
    const el = asin(rikt.y.clamp(-1, 1)).mul(RAD).toVar() as unknown as F
    const c = vec3(0).toVar()
    If(uDjup.lessThan(0.5), () => {
      c.assign(luft(rikt, el, 0).mul(uSkymning.oneMinus().mul(0.15).add(1)))
      // Solskivan. Finns bara här, aldrig i omgivningsljuset.
      const vinkel = length(rikt.sub(uSol)).mul(RAD)
      c.addAssign(vec3(1, 0.93, 0.8).mul(smoothstep(0.30, 0.24, vinkel).mul(60).add(exp(vinkel.mul(-0.55)).mul(0.5))).mul(uSkymning.oneMinus()))
      // Några få stjärnor, högt upp och bort från skenet.
      const p = rikt.mul(38), cell = floor(p), fro = dot(cell, vec3(1, 157, 113)).add(20000)
      const stj = normalize(cell.add(vec3(hash(fro), hash(fro.add(0.37)), hash(fro.add(0.71))).mul(0.6).add(0.2)))
      const ljus = hash(fro.add(3.3)), prick = exp(length(rikt.sub(stj)).mul(1100).pow(2).negate())
      c.addAssign(vec3(0.8, 0.9, 1).mul(prick.mul(smoothstep(0.93, 1, ljus).pow(2)).mul(0.9).mul(smoothstep(22, 60, el)).mul(uSkymning)))
    }).Else(() => { c.assign(nattluft(rikt, el).add(vintergatan(rikt, el))) }) // stjärnorna är ett eget nät (stjarnhimmel.ts)
    // Dis mot horisonten, sedan landskapet: bara remsan som markens nät inte når täcks av det här, resten ritas över ändå.
    const dis = disfarg(rikt).toVar(), h = max(cameraPosition.y, 0.5)
    c.assign(mix(c, dis, exp(max(el, 0).div(uDisHojd).negate()).mul(0.85)))
    If(el.lessThan(2.6), () => {
      const narmast = h.div(-180 / RAD)
      If(el.greaterThan(narmast), () => { c.assign(landskap(rikt, el, c as unknown as V3, dis as unknown as V3, h as unknown as F)) }).Else(() => { c.assign(mix(uFalt, uSkog, 0.8)) })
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
    const c = mix(luft(rikt, el, 3), nattluft(rikt, el).mul(NATTOGA), uDjup).toVar()
    c.assign(mix(c, disfarg(rikt), exp(max(el, 0).div(uDisHojd).negate()).mul(0.85)))
    const v = normalize(rikt.xz.add(1e-5)), brus = (f: number, y: number) => mx_noise_float(vec3(v.x.mul(f), v.y.mul(f), y))
    const topp = brus(2.3, 7).mul(6).add(brus(9, 3).mul(4)).add(12)
    // Kameran ställer in vitbalansen mot det blå: ljuset på snö och i skuggor är blått, men inte lika blått som himlen.
    c.assign(mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), uSkymning.mul(0.28).add(0.1)).mul(uSkymning.mul(0.55).add(1.15)))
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
  let nu = startlage
  const sattLage = (lage: Lage) => {
    nu = lage
    const djup = natt && lage === 'jul', v = VARDEN[djup ? 'nyar' : lage], s = djup ? STADEN : SOL[lage]
    uSkymning.value = lage === 'jul' ? 1 : 0
    uDjup.value = djup ? 1 : 0
    solRiktning.copy(solriktning(SOL[lage].azimut, SOL[lage].hojd))
    uSol.value.copy(solriktning(s.azimut, s.hojd))
    uDis.value.fromArray(v.dis); uDisSol.value.fromArray(v.disSol); uSkog.value.fromArray(v.skog); uLov.value.fromArray(v.lov); uFalt.value.fromArray(v.falt); uMark.value.fromArray(v.mark); uGata.value.fromArray(v.gata)
    uDisTathet.value = v.tathet
    uDisHojd.value = v.disHojd
    fanga()
  }
  sattLage(startlage)
  scen.environmentIntensity = 1
  return {
    sattLage, solRiktning,
    sattNyar(pa) { natt = pa; sattLage(nu) },
    kasta() {
      slut = true
      Object.values(bilder).forEach((t) => t.dispose())
      kub?.dispose(); gen.dispose(); klot.dispose(); form.dispose()
      scen.environment = null; s.backgroundNode = null; s.fogNode = null
    }
  }
}
