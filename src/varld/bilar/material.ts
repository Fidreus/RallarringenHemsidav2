import { Color, CustomBlending, DoubleSide, FrontSide, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, Vector4, type Node, type Object3D } from 'three/webgpu'
import {
  atan, attribute, cameraPosition, color, cos, float, floor, Fn, fract, frontFacing, fwidth, If, max, min, mix, modelScale, modelWorldMatrixInverse, mx_noise_float, normalGeometry, normalize, normalLocal, normalView, normalWorldGeometry, positionGeometry, positionLocal, positionViewDirection, positionWorld, reflect, select, sign, smoothstep, sin, step, uniform, vec2, vec3, vec4
} from 'three/tsl'
import { SNOFARG, uMidnatt, uNatt, uSno } from '../miljo'
import type { Lack } from './matt'

type Tal = Node<'float'>
type Vek = Node<'vec3'>

/** Vad ett nät kan ha i sin userData. */
export interface Bilvarden { lack: Exclude<Lack, 'rod'>; lampa: number; vindruta: Vindruta; kor: Vector4; nav: Vector4 }
type Egna = Partial<Bilvarden>
const STILLA = new Vector4()
/** Det som skiljer bilarna åt ligger i nätens userData och läses när nätet ritas. Då räcker ett material, och en shader, till alla. */
const eget = <V, S extends string>(v: V, las: (d: Egna) => V) => (uniform(v as never) as unknown as { onObjectUpdate(f: (r: { object: Object3D }) => V): Node<S> }).onObjectUpdate(({ object }) => las(object.userData as Egna))

/** Slumptal per cell, utan textur. */
const slump3 = (c: Vek) => fract(sin(vec3(c.dot(vec3(12.99, 78.23, 37.72)), c.dot(vec3(39.35, 11.14, 83.16)), c.dot(vec3(73.16, 52.24, 9.15)))).mul(43758.545))

type Rgb = [number, number, number]
/** Kulören i kanten och rakt på, metall och råhet i grundskiktet, hur mycket flingorna vrider ytan och hur mycket de glittrar. */
export const LACKER: Record<Exclude<Lack, 'rod'>, { kant: Rgb; rakt: Rgb; metall: number; rahet: number; flinga: number; glitter: number }> = {
  vit: { kant: [0.66, 0.71, 0.77], rakt: [0.83, 0.825, 0.805], metall: 0.04, rahet: 0.42, flinga: 0.06, glitter: 0.05 },
  gradd: { kant: [0.62, 0.57, 0.44], rakt: [0.8, 0.745, 0.58], metall: 0, rahet: 0.45, flinga: 0, glitter: 0 }, // enfärgad, utan flingor
  silver: { kant: [0.22, 0.23, 0.243], rakt: [0.4, 0.405, 0.41], metall: 0.65, rahet: 0.36, flinga: 0.14, glitter: 0.12 },
  gra: { kant: [0.027, 0.028, 0.03], rakt: [0.068, 0.07, 0.072], metall: 0.45, rahet: 0.36, flinga: 0.14, glitter: 0.04 },
  stalgra: { kant: [0.07, 0.074, 0.078], rakt: [0.17, 0.174, 0.18], metall: 0.6, rahet: 0.32, flinga: 0.14, glitter: 0.08 }
}

/**
 * Vad den blanka röda lacken speglar på nära håll. Den används bara av 66:ans bil, som alltid står på samma plats, så allt runt den är inritat i bilens egen ram:
 * stenläggningen, den vita bilen bredvid, garaget, buskarna och grannhuset. Omgivningsljuset är för suddigt för det, och utan skarpa speglingar ser lacken matt ut.
 * p och r = läge i meter och reflexens riktning, i bilens ram. Svaret är ljuset (rgb) och hur mycket av himlen det skymmer (a).
 */
const narbild = Fn(([p, r]: [Vek, Vek]) => {
  const L = vec3(0).toVar(), tackt = float(0).toVar()
  // Hur ljust något i sol och skugga är: dag, skymning och natt
  const skugga = mix(vec3(0.33, 0.36, 0.41), mix(vec3(0.16, 0.19, 0.29), vec3(0.040, 0.046, 0.066), uMidnatt), uNatt).toVar(), sol = vec3(0.98, 0.92, 0.82).mul(uNatt.oneMinus()).toVar()
  const inom = (v: Tal, a0: Tal | number, b0: Tal | number, mjuk = 0.02) => { const a = float(a0 as number), b = float(b0 as number); return smoothstep(a.sub(mjuk), a.add(mjuk), v).mul(smoothstep(b.add(mjuk), b.sub(mjuk), v)) }
  /** Lägger något framför det som redan finns. */
  const lagg = (mask: Tal, ljus: Vek) => { L.assign(mix(L, ljus, mask)); tackt.assign(max(tackt, mask)) }
  const dx = select(r.x.abs().lessThan(1e-4), float(1e-4), r.x), dz = select(r.z.abs().lessThan(1e-4), float(1e-4), r.z), dy = select(r.y.abs().lessThan(1e-4), float(1e-4), r.y)
  // Grannhuset till höger: svart panel med vita vindskivor
  const h = p.add(r.mul(float(-8).sub(p.x).div(dx))).toVar(), at = step(r.x, 0)
  lagg(at.mul(inom(h.z, -12, 1.5)).mul(step(h.y, 2.85)), mix(vec3(0.028, 0.030, 0.034), vec3(0.72), inom(h.y, 2.55, 2.8)).mul(skugga.add(sol.mul(0.5))))
  // Garaget bakom: vit port, beige panel, tegeltak
  const g = p.add(r.mul(float(-2.95).sub(p.z).div(dz))).toVar(), bak = step(r.z, 0)
  const tak = float(2.55).add(float(-2.95).sub(p.z).mul(0.4225)).sub(p.y).div(r.y.add(r.z.mul(0.4225))), q = p.add(r.mul(tak))
  lagg(bak.mul(step(0, tak)).mul(inom(q.z, -7.75, -2.7)).mul(step(0.65, q.x)), vec3(0.30, 0.080, 0.050).mul(sin(q.x.mul(21)).mul(0.2).add(0.8)).mul(skugga.add(sol.mul(0.8))))
  const port = inom(g.x, 1.3, 3.8, 0.01).mul(step(g.y, 2.07)), skarv = smoothstep(0.03, 0.012, fract(g.y.div(0.515)).sub(0.5).abs().sub(0.5).abs().mul(0.515))
  lagg(bak.mul(step(0.93, g.x)).mul(step(g.y, mix(2.6, 4.6, step(4.75, g.x)))), mix(vec3(0.30, 0.25, 0.20), vec3(0.52).mul(skarv.mul(0.35).oneMinus()), port).mul(skugga.add(sol.mul(0.4))))
  // Buskarna till höger, låga framåt och höga bakåt, med ojämn kant
  const b = p.add(r.mul(float(-2.9).sub(p.x).div(dx))).toVar(), lov = mx_noise_float(vec3(b.z.mul(3.2), b.y.mul(3.2), 4)).toVar(), smatt = mx_noise_float(vec3(b.z.mul(11), b.y.mul(11), 9))
  const topp = mix(0.95, 2.5, smoothstep(1.8, -0.8, b.z)).add(lov.mul(0.38)).add(smatt.mul(0.16))
  lagg(at.mul(inom(b.z, -5, 4.2, 0.2)).mul(smoothstep(topp.add(0.03), topp.sub(0.03), b.y)), mix(vec3(0.05, 0.085, 0.022), vec3(0.30, 0.33, 0.37), uSno.mul(0.5)).mul(lov.mul(0.7).add(smatt.mul(0.8)).add(0.9).max(0.15)).mul(skugga.mul(0.7).add(sol.mul(0.6))))
  // Den vita bilen bredvid: kaross, rutor, hjul och skuggan under den
  const ty = float(2.24).sub(p.x).div(dx), y = p.add(r.mul(ty)).toVar(), z = y.z.sub(0.3955).toVar()
  const linje = min(float(1.60).sub(max(z.negate().sub(0.4), 0).pow(1.7).mul(0.17)), max(float(1.60).sub(max(z.sub(0.2), 0).mul(0.52)), float(1.02).sub(max(z.sub(1.3), 0).mul(0.2)))).toVar()
  const hjul = min(vec2(z.sub(1.445), y.y.sub(0.356)).length(), vec2(z.add(1.445), y.y.sub(0.356)).length()), ruta = inom(z, -1.95, 1.05, 0.03).mul(inom(y.y, float(0.99), linje.sub(0.09), 0.012))
  const vit = mix(vec3(0.82).mul(smoothstep(0.2, 1.0, y.y).mul(0.35).add(0.75)), vec3(0.05), max(ruta, max(smoothstep(0.39, 0.37, hjul), smoothstep(0.24, 0.21, y.y))))
  lagg(step(0, r.x).mul(inom(z, -2.395, 2.395, 0.03)).mul(smoothstep(linje.add(0.015), linje.sub(0.015), y.y)), vit.mul(skugga))
  // Marken: stenar med fogar, gatan längst fram och bilens egen skugga
  const tm = p.y.negate().div(dy).toVar(), m = p.add(r.mul(tm)).toVar(), fore = select(r.x.greaterThan(0), step(m.x, 2.3).max(step(2.8, m.z)), step(-2.35, m.x).max(step(4.2, m.z)))
  const rad = m.z.div(0.145), sten = vec2(m.x.div(0.215).add(floor(rad).mul(0.5)), rad), kant = min(fract(sten.x).sub(0.5).abs().oneMinus().sub(0.5).mul(0.215), fract(sten.y).sub(0.5).abs().oneMinus().sub(0.5).mul(0.145))
  const fog = smoothstep(0.011, 0.005, kant).mul(smoothstep(0.35, 0.08, fwidth(rad))), ton = slump3(vec3(floor(sten), 3)).x.mul(0.3).add(0.85)
  const uppfart = mix(vec3(0.27, 0.265, 0.26).mul(mix(ton, 1, smoothstep(0.1, 0.7, fwidth(rad)))), vec3(0.15), fog), mark = mix(mix(uppfart, vec3(0.19), smoothstep(4.55, 4.65, m.z)), vec3(0.62, 0.64, 0.68), smoothstep(-0.15, 0.3, mx_noise_float(vec3(m.x.mul(1.7), m.z.mul(1.7), 2))).mul(uSno).mul(0.7)) // i snön är uppfarten fläckvis bar
  const egen = inom(m.x, -0.93, 1.9, 0.04).mul(inom(m.z, -2.6, 2.3, 0.06)), under = inom(m.x, -0.9, 0.9, 0.12).mul(inom(m.z, -2.3, 2.2, 0.12))
  const syns = step(r.y, 0).mul(step(tm, 60)).mul(fore).toVar()
  lagg(syns, mark.mul(skugga.mul(mix(1, 0.6, egen)).add(sol.mul(egen.oneMinus()))).mul(under.mul(0.92).oneMinus()))
  return vec4(L, tackt)
})

/**
 * Billack: grundfärg med metallflingor under klarlack. Flingorna ligger bara i grundskiktet, klarlacken är spegelblank.
 * Rött är en djup, genomskinlig kulör som mörknar mot kanterna. De andra delar ett material: nätets userData.lack säger vilken av LACKER det är.
 */
export function lackMaterial(slag: 'rod' | 'ovriga') {
  const rod = slag === 'rod', m = new MeshPhysicalNodeMaterial({ clearcoat: 1, clearcoatRoughness: 0.03, metalness: 0.72, roughness: 0.34 })
  const ur = (las: (l: (typeof LACKER)['vit']) => number) => eget<number, 'float'>(0, (d) => las(LACKER[d.lack ?? 'vit'])), kulor = (k: 'kant' | 'rakt') => { const f = new Color(); return eget<Color, 'vec3'>(f, (d) => f.setRGB(...LACKER[d.lack ?? 'vit'][k])) }
  const rakt = normalView.dot(vec3(0, 0, 1)).clamp(0, 1).pow(rod ? 1.3 : 1.6)
  const p = positionLocal, punkt = fwidth(positionWorld).length() // meter per bildpunkt
  // flingor: två storlekar som tonas bort när de blir mindre än en bildpunkt
  const lager = (mm: number) => {
    const h = slump3(floor(p.mul(1000 / mm * SKALA)))
    return { h, syns: smoothstep(mm / 700, mm / 2600, punkt) }
  }
  const a = lager(1.1), b = lager(2.2), styrka = rod ? float(0.17) : ur((l) => l.flinga)
  const vrid = a.h.sub(0.5).mul(a.syns).add(b.h.sub(0.5).mul(b.syns).mul(0.4)).mul(styrka)
  m.normalNode = normalize(normalView.add(vrid))
  m.clearcoatNormalNode = normalView
  const glitter = a.h.x.pow(6).mul(a.syns).add(b.h.y.pow(9).mul(b.syns))
  const farg = rod
    ? mix(vec3(0.12, 0.0010, 0.009), vec3(0.47, 0.0045, 0.030), rakt).mul(glitter.mul(0.9).add(0.96))
    : mix(kulor('kant'), kulor('rakt'), rakt).add(glitter.mul(ur((l) => l.glitter)))
  if (!rod) { m.metalnessNode = ur((l) => l.metall); m.roughnessNode = ur((l) => l.rahet) }
  // vintersmuts och rimfrost: matt slöja nedtill och på ovansidorna
  const y = positionLocal.y.mul(modelScale.y), brus = mx_noise_float(positionWorld.mul(5)).mul(0.5).add(0.5)
  const salt = smoothstep(0.62, 0.12, y.add(brus.mul(0.22))).mul(uSno).mul(0.42)
  m.colorNode = mix(farg, vec3(0.42, 0.42, 0.41), salt)
  m.clearcoatNode = float(1).sub(salt.mul(0.9))
  m.clearcoatRoughnessNode = float(0.028).add(uSno.mul(0.10)).add(salt.mul(0.4))
  let djup: Tal = float(1), blank: Vek | undefined
  if (rod) {
    // Klarlacken speglar det som står intill, och himlen däremellan. Grundskiktet under är grovt och får bara veta ungefär hur skymt det är.
    const hem = (v: Vek) => (modelWorldMatrixInverse.mul(vec4(v, 0)) as unknown as Node<'vec4'>).xyz.normalize()
    const r = reflect(positionWorld.sub(cameraPosition).normalize(), normalWorldGeometry), rh = hem(r as Vek).toVar(), nara = narbild(positionLocal.mul(modelScale) as Vek, rh as Vek).toVar() as unknown as Node<'vec4'>
    const f = float(1).sub(normalView.dot(positionViewDirection).clamp(0, 1)).pow(5).mul(0.96).add(0.04), slapp = float(1).sub(salt.mul(0.9)).mul(float(1).sub(uSno.mul(0.25)))
    const ser = (attribute('color', 'vec4') as Node<'vec4'>).x // hur mycket av omgivningen punkten ser, se verktyg/bilar_fin.mjs
    m.clearcoatNode = slapp.mul(nara.a.oneMinus())
    blank = nara.rgb.mul(f).mul(slapp).mul(smoothstep(0.15, 0.85, ser)) as Vek
    djup = mix(1, 0.68, smoothstep(0.45, 0.0, rh.y)).mul(float(1).sub(f.mul(nara.a))).mul(ser.mul(ser))
  }
  // Plåtens insida syns bara genom rutorna: den bortre vindrutestolpen, takkanten och dörrarna. Den är matt, mörk klädsel, utan den såg man rakt ut genom karossen.
  const ute = select(frontFacing, 1, 0) as Tal
  m.side = DoubleSide
  m.colorNode = mix(vec3(0.03), m.colorNode as Vek, ute)
  m.clearcoatNode = (m.clearcoatNode as Tal).mul(ute)
  m.specularIntensityNode = ((m.specularIntensityNode ?? float(1)) as Tal).mul(ute)
  m.aoNode = ute.mul(djup.mul(0.88)).add(0.12)
  if (blank) m.emissiveNode = blank.mul(ute)
  return m
}
const SKALA = 2.36 // lägena är packade till -1..1 av en halv billängd

/**
 * Allt tätt utom lacken i ett enda material. Färg, råhet, metall, lampmask och skymning ligger i hörnen (se verktyg/blender/bygg.py). userData.lampa = 1 tänder halv- och bakljus.
 * `rullar` = hjulen (hörnen med uv1.x = 1) vrids efter userData.kor: [rullad vinkel, framhjulens vinkel, bromsljus, blinkers från -1 = höger till 1 = vänster], med naven i userData.nav: [höjd, halva axelavståndet, från mitten i sidled, 0].
 */
export function detaljMaterial(rullar = false) {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide }), c = attribute('color', 'vec4'), e = attribute('uv', 'vec2'), farg = c.xyz.mul(c.xyz)
  m.colorNode = farg
  m.roughnessNode = c.w
  m.metalnessNode = e.x
  m.aoNode = float(1).sub(e.y.mul(step(e.y, 0.5)).mul(2.25)) // springor, hjulhus och kupé ser nästan ingen himmel
  m.emissiveNode = farg.mul(step(0.5, e.y)).mul(eget<number, 'float'>(0, (d) => d.lampa ?? 0)).mul(14)
  if (rullar) {
    const kor = eget<Vector4, 'vec4'>(new Vector4(), (d) => d.kor ?? STILLA), nav = eget<Vector4, 'vec4'>(new Vector4(), (d) => d.nav ?? STILLA)
    // Bromsljuset är bakljuset fast starkare, och blinkersen lyser i samma glas
    const p = positionGeometry, blink = kor.w.mul(sign(p.x)).max(0).mul(step(0.5, e.y))
    m.emissiveNode = (m.emissiveNode as Vek).mul(kor.z.mul(step(p.z, 0)).mul(0.6).add(1)).mul(blink.mul(0.8).oneMinus()).add(vec3(1, 0.27, 0.01).mul(blink).mul(2.5))
    m.positionNode = Fn(() => {
      const p = positionGeometry.toVar(), n = normalGeometry.toVar(), N = nav.div(modelScale.x).toVar() // lägena är packade
      If((attribute('uv1', 'vec2') as Node<'vec2'>).x.greaterThan(0.5), () => {
        const fram = sign(p.z), z0 = fram.mul(N.y), s = sin(kor.x), k = cos(kor.x), y = p.y.sub(N.x).toVar(), z = p.z.sub(z0).toVar(), ny = n.y.toVar(), nz = n.z.toVar()
        p.y.assign(y.mul(k).sub(z.mul(s)).add(N.x)); z.assign(y.mul(s).add(z.mul(k)))
        n.y.assign(ny.mul(k).sub(nz.mul(s))); nz.assign(ny.mul(s).add(nz.mul(k)))
        const v = kor.y.mul(step(0, fram)), sv = sin(v), kv = cos(v), x0 = sign(p.x).mul(N.z), x = p.x.sub(x0).toVar(), nx = n.x.toVar()
        p.x.assign(x.mul(kv).add(z.mul(sv)).add(x0)); p.z.assign(z.mul(kv).sub(x.mul(sv)).add(z0))
        n.x.assign(nx.mul(kv).add(nz.mul(sv))); n.z.assign(nz.mul(kv).sub(nx.mul(sv)))
      })
      normalLocal.assign(n)
      return p
    })()
  }
  return m
}

/** Vindrutan i bilens mått: nederkant och överkant längs bilen, längd längs glaset, halv bredd nertill, höjd till sidorutornas underkant. */
export type Vindruta = [number, number, number, number, number]

/**
 * Tonat glas: speglingen läggs ovanpå och resten dämpas med glasets ton. Ingen genomskinlighetspass behövs.
 * color = roten ur andelen ljus som släpps igenom (röd och grön). Alfa 0 = rutans insida, som speglar den mörka kupén i stället för himlen, 1 = vindrutan.
 * Blå = avståndet till vindrutans kant (se tryckkant i bil.ts).
 * userData.vindruta har rutans mått (Vindruta). I jul är rutorna frostiga och torkarna har gjort två solfjädrar rena på vindrutan.
 */
export function glasMaterial() {
  const m = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.02, metalness: 0, transparent: true, depthWrite: false, side: FrontSide })
  const c = attribute('color', 'vec4'), ndv = normalView.dot(vec3(0, 0, 1)).clamp(0, 1), f = float(1).sub(ndv).pow(5).mul(0.93).add(0.07)
  const [ner, over, langd, bredd, midja] = [0, 1, 2, 3, 4].map((i) => eget<number, 'float'>(1, (d) => d.vindruta?.[i] ?? 1)), p = positionLocal.mul(modelScale)
  const grov = mx_noise_float(p.mul(9)), fin = mx_noise_float(p.mul(vec3(95, 95, 40))), t = ner.sub(p.z).div(ner.sub(over)), upp = t.mul(langd)
  // vad ett torkarblad sveper: vridpunkt, innersta och yttersta radie. Bladet lämnar tunna ränder efter sig och tar sämre mot ändarna.
  const svep = (y: number, r0: Tal, r1: Tal, slut: number) => {
    const d = vec2(y, 0.02).sub(vec2(p.x, upp)), r = d.length(), v = atan(d.y.negate(), d.x), rand = sin(r.mul(236).add(grov.mul(5))).mul(sin(r.mul(97).add(1))).mul(0.5).add(0.5)
    const inom = smoothstep(r0, r0.add(0.03), r).mul(smoothstep(r1, r1.sub(0.012), r)).mul(smoothstep(0.03, 0.07, v)).mul(smoothstep(slut, slut - 0.035, v))
    return inom.mul(float(1).sub(rand.pow(6).mul(fin.mul(0.6).add(grov.mul(0.8)).add(0.3).max(0)).mul(0.3)))
  }
  const ren = max(svep(0.40, float(0.10), langd.mul(0.80), 1.66), svep(-0.20, float(0.08), langd.mul(0.53), 1.62))
  const kant = smoothstep(0.16, 0, min(min(upp, langd.sub(upp)), bredd.mul(float(1).sub(t.mul(0.12))).sub(p.x.abs())))
  const fram = float(1).sub(ren).mul(kant.mul(0.30).add(0.60).add(grov.mul(0.22)).add(fin.mul(0.16))).add(0.03)
  const sida = smoothstep(0.24, 0, p.y.sub(midja)).mul(step(midja.sub(0.06), p.y)).mul(0.34).add(0.14).mul(grov.mul(0.5).add(fin.mul(0.35)).add(0.75))
  const frost = mix(sida.mul(step(0.3, c.w)), fram, step(0.8, c.w)).mul(uSno).clamp(0, 0.95)
  m.colorNode = vec3(0.66, 0.70, 0.76).mul(frost)
  m.roughnessNode = mix(float(0.02), float(0.75), smoothstep(0.05, 0.6, frost))
  const slapp = c.x.mul(c.x).mul(0.4).add(c.y.mul(c.y).mul(0.6)), inne = step(c.w, 0.3)
  m.aoNode = float(1).sub(inne.mul(0.9))
  const tryck = smoothstep(0.079, 0.071, c.z).mul(step(0.8, c.w)) // svart tryck närmast vindrutans kant, 4,5 cm brett
  m.opacityNode = float(1).sub(slapp.mul(float(1).sub(f)).mul(float(1).sub(frost)).mul(float(1).sub(tryck)))
  m.blending = CustomBlending
  m.blendSrc = OneFactor
  m.blendDst = OneMinusSrcAlphaFactor
  m.forceSinglePass = true
  return m
}

export function snoMaterial() {
  const m = new MeshStandardNodeMaterial({ roughness: 0.88 })
  const p = positionWorld, k = mx_noise_float(p.mul(42)).mul(0.5).add(mx_noise_float(p.mul(130)).mul(0.35))
  m.colorNode = color(SNOFARG).mul(k.mul(0.05).add(0.98))
  m.normalNode = normalize(normalView.add(vec3(k.mul(0.16), k.mul(0.10), 0)))
  m.positionNode = positionLocal.sub(vec3(0, float(1).sub(uSno).mul(0.045 / SKALA), 0)) // täcket växer upp ur karossen
  return m
}

/** Mjuk kontaktskugga: mörkast under tröskeln och däcken, borta en bit utanför karossen. x och z från bilens mitt, hx och hz = halva kroppen, axlar = hjulparens z. */
function skuggtathet(x: Tal, z: Tal, hx: Tal, hz: Tal, axlar: Tal[], spar: Tal) {
  const qx = max(x.abs().sub(hx), 0), qz = max(z.abs().sub(hz), 0), d = qx.mul(qx).add(qz.mul(qz)).sqrt()
  const kropp = smoothstep(0.62, 0, d).pow(1.5).mul(0.80)
  const dack = axlar.map((q) => {
    const a = x.abs().sub(spar).div(0.24), b = z.sub(q).div(0.30), r = a.mul(a).add(b.mul(b))
    return r.negate().exp().mul(0.75)
  }).reduce((s, q) => max(s, q))
  return float(1).sub(float(1).sub(kropp).mul(float(1).sub(dack)))
}
function skuggyta(tat: Tal) {
  const m = new MeshStandardNodeMaterial({ color: 0x000000, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  m.colorNode = vec3(0)
  m.opacityNode = tat
  m.blending = CustomBlending
  m.blendSrc = OneFactor
  m.blendDst = OneMinusSrcAlphaFactor
  m.outputNode = vec4(0, 0, 0, tat)
  return m
}
export const skuggMaterial = (langd: number, bredd: number, axlar: [number, number], spar: number) => skuggyta(skuggtathet(positionLocal.x, positionLocal.z, float(bredd / 2 - 0.30), float(langd / 2 - 0.42), axlar.map((z) => float(z)), float(spar)))
/** Samma skugga för många bilar i ett nät: `lokal` = [x, z, främre och bakre axelns z] från bilens mitt, `kropp` = [halva bredden, halva längden, spårvidden från mitten]. */
export function skuggMaterialMang() {
  const l = attribute('lokal', 'vec4') as Node<'vec4'>, k = attribute('kropp', 'vec3') as Node<'vec3'>
  return skuggyta(skuggtathet(l.x, l.y, k.x.sub(0.30), k.y.sub(0.42), [l.z, l.w], k.z))
}

/** Bilarna på håll (fjarr.glb), alla sorter och färger i ett material. `farg` = roten ur färgen + råhet, `egen` = metall, snö, frost på rutan, salt nertill. */
export function fjarrMaterial() {
  const m = new MeshStandardNodeMaterial(), c = attribute('farg', 'vec4') as Node<'vec4'>, e = attribute('egen', 'vec4') as Node<'vec4'>
  const sno = smoothstep(0.35, 0.65, e.y).mul(uSno), salt = e.w.mul(uSno).mul(0.42), frost = e.z.mul(uSno), matt = max(sno, max(salt, frost))
  m.colorNode = mix(mix(mix(c.xyz.mul(c.xyz), vec3(0.42, 0.42, 0.41), salt), vec3(0.66, 0.70, 0.76), frost), color(SNOFARG), sno)
  m.roughnessNode = mix(c.w, float(0.85), matt)
  m.metalnessNode = e.x.mul(float(1).sub(matt))
  m.positionNode = positionLocal.add(vec3(0, e.y.mul(uSno).mul(0.045), 0))
  return m
}
