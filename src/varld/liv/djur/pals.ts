/**
 * Allt på ett djur i ett enda material: päls, hud, ögon, nos, halsband, morrhår och skuggfläcken på marken.
 * Pälsen är lager av samma nät (instanser), utbuktade längs normalen och kammade bakåt. Stråna är räknat brus i vilolägets mått,
 * utdraget åt det håll pälsen är kammad, så att de sitter fast i huden när djuret rör sig och inte behöver någon textur.
 */
import { CustomBlending, MeshStandardNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, SrcAlphaFactor, Vector4, type Object3D } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { tillRutan } from '../../gata/jul/lampor'
import { uNatt } from '../../miljo'
import type { Kvalitet } from '../../typer'

const T = TSL as any // eslint-disable-line -- samma som i mark/brus.ts: läsbara uttryck, kontrolleras när shadern byggs
type Nod = any // eslint-disable-line

/** Per djur. a: x = 1 / (lager - 1), y = pupillens bredd i mörker, z = pupillens bredd i ljus, w = morrhårens synlighet. b: x = strån per meter, y = tofsar per meter, z = pälsens glans. c: riktningen mot strålkastaren som lyser på den, och hur starkt. d: huvudets mitt (y, z) i vila, 1 / huvudets storlek, och hur tydliga stråken i ansiktet är. e: stråkens färg. */
export interface Djurdata { a: Vector4; b: Vector4; c: Vector4; d: Vector4; e: Vector4
  /** Bara innanför en ruta: glasets plan (normalen i xz och avståndet) och rutans kanter (från, till i sidled, nere, uppe). */
  plan?: Vector4; kant?: Vector4 }

/** `ruta` = för den som sitter innanför ett fönster på 12: rutan är en tät yta med ett uträknat rum bakom, så djuret ritas på glaset i samma perspektiv, och bara där rutan är. */
export function palsmaterial(kval: Kvalitet, ruta = false) {
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), data = (n: keyof Djurdata) => T.uniform(new Vector4()).onObjectUpdate(({ object }: { object: Object3D }) => (object.userData.djur as Djurdata)[n])
  const a = data('a'), b = data('b'), c = data('c'), g = data('d'), stral = data('e'), d = T.attribute('pals', 'vec4'), f = T.attribute('farg', 'vec4'), kam = T.attribute('tangent', 'vec4').xyz, p0 = T.positionGeometry
  const arPals = T.step(d.y, 1), M = (i: number) => T.step(i, d.y).mul(T.step(d.y, i + 0.99)), flytt = T.varyingProperty('vec3', 'vDjurFlytt'), h = T.varying(T.float(T.instanceIndex).mul(a.x)), oga = M(1), vat = M(2), band = M(3), har = M(4), skugga = M(5)

  /** Halva bredden på ett morrhår: en dryg halv bildpunkt där det är. */
  const harbredd = () => T.length(T.modelWorldMatrix.mul(T.vec4(T.positionLocal, 1)).xyz.sub(T.cameraPosition)).div(T.cameraProjectionMatrix.element(1).y.mul(T.screenSize.y)).mul(1.15).max(0.0003)
  const hartunn = T.varying(T.float(0.0003).div(harbredd()))
  m.positionNode = T.Fn(() => {
    const i = T.float(T.instanceIndex), t = i.mul(a.x), l = d.x.mul(arPals), fore = T.positionLocal.toVar()
    const p = fore.add(T.normalLocal.mul(l.mul(t).mul(T.float(1).sub(t.mul(0.2))))).add(T.tangentLocal.xyz.mul(l.mul(t).mul(t).mul(0.5))).toVar()
    // Skuggfläcken dras mot kameran längs synlinjen: den ligger kvar i bilden men skyms inte av ojämn snö
    const motKam = T.modelWorldMatrixInverse.mul(T.vec4(T.cameraPosition, 1)).xyz.sub(p)
    p.addAssign(motKam.div(T.length(motKam)).mul(skugga.mul(0.008)))
    // Ett morrhår blir aldrig smalare än en bildpunkt, annars bryts det upp till prickar. Det tunnas ut i stället (alfa nedan)
    p.addAssign(T.modelWorldMatrixInverse.mul(T.vec4(T.cameraWorldMatrix.element(1).xyz, 0)).xyz.mul(d.x.mul(har).mul(harbredd().sub(0.0003).max(0))))
    // Det som inte är päls ritas bara i första lagret
    p.assign(T.mix(p, T.vec3(0, 0.1, 0), T.float(1).sub(arPals).mul(T.step(0.5, i))))
    if (kval === 'hog') flytt.assign(p.sub(fore))
    return p
  })()

  if (ruta) {
    const pl = data('plan'), k = data('kant'), P = T.modelWorldMatrix.mul(T.vec4(T.positionLocal, 1)).xyz.toVar(), djup = pl.z.sub(P.dot(T.vec3(pl.x, 0, pl.y)))
    // Det som är längst fram i rummet hamnar ytterst: då skymmer djuret sig självt som det ska, och ljusstaken bredvid
    const q = tillRutan(P, pl, T.float(0.0016).add(T.float(0.5).sub(djup).clamp(0, 0.5).mul(0.02))).toVar(), u = T.varying(q.x.mul(pl.y).sub(q.z.mul(pl.x))), hojd = T.varying(q.y)
    m.vertexNode = T.cameraProjectionMatrix.mul(T.cameraViewMatrix.mul(T.vec4(q, 1)))
    m.maskNode = u.greaterThan(k.x).and(u.lessThan(k.y)).and(hojd.greaterThan(k.z)).and(hojd.lessThan(k.w))
  }

  const kant = T.float(1).sub(T.normalView.dot(T.positionViewDirection).clamp(0, 1))
  const yta = T.Fn(() => {
    const bas = f.xyz.mul(f.xyz).toVar(), alfa = T.float(1).toVar(), ra = T.float(0.96).toVar(), glod = T.vec3(0).toVar()
    // Strån: några prov av bruset i rad längs kamriktningen ger strimmor åt rätt håll. De bleknar när de blir smalare än en bildpunkt
    const bredd = T.length(T.fwidth(p0)).toVar()
    const strimma = (tat: Nod, skjut: number, antal: number) => { let s: Nod = T.float(0); for (let i = 0; i < antal; i++) s = s.add(T.mx_noise_float(p0.mul(tat).add(kam.mul((i - (antal - 1) / 2) * 0.9)).add(skjut))); return s.div(antal ** 0.6).mul(T.smoothstep(1.3, 0.3, bredd.mul(tat))) }
    const fin = strimma(b.x, 0, kval === 'lag' ? 2 : 3).toVar(), tofs = strimma(b.y, 7.3, kval === 'lag' ? 1 : 2).toVar()
    const langd = T.float(0.72).add(fin.mul(0.52)).add(tofs.mul(d.y.min(1)).mul(0.95)).toVar()
    // Ansiktet på en maskad katt: gräddbeige, med smala bruna stråk från ögonvrån till nosen, bakom ögat och upp i pannan. Finare än nätet klarar
    T.If(g.w.greaterThan(0), () => {
      const P = p0.sub(T.vec3(0, g.x, g.y)).mul(g.z).toVar(), q = T.vec3(P.x.abs(), P.yz), ludd = tofs.mul(0.0035).add(fin.mul(0.0014))
      const drag = (A: number[], B: number[], ut: number, inn: number) => { const l = A.map((v, i) => B[i] - v), n = l.reduce((s, v) => s + v * v, 0), e = q.sub(T.vec3(...A)); return T.smoothstep(ut, inn, T.length(e.sub(T.vec3(...l).mul(e.dot(T.vec3(...l)).div(n).clamp(0, 1)))).add(ludd)) }
      const m0 = drag([0, 0.0125, 0.031], [0, -0.006, 0.0465], 0.0118, 0.002).mul(0.6).max(drag([0.0135, 0.003, 0.036], [0.0068, -0.0085, 0.0455], 0.0078, 0.0018).mul(0.95)).max(drag([0.026, 0.0045, 0.0265], [0.039, 0.0035, 0.004], 0.0052, 0.001).mul(0.62)).max(drag([0.026, -0.004, 0.027], [0.037, -0.0115, 0.008], 0.0044, 0.0008).mul(0.4)).max(T.smoothstep(0.0195, 0.0075, T.length(q.sub(T.vec3(0.0186, 0.0035, 0.0305))).add(ludd)).mul(0.36))
      const panna = T.smoothstep(0.009, 0.019, P.y).mul(T.smoothstep(0.025, 0.012, q.x)).mul(T.smoothstep(-0.022, 0.004, P.z)).mul(T.smoothstep(0.15, 0.95, P.x.mul(520).add(tofs.mul(3.2)).add(T.mx_noise_float(P.mul(90)).mul(2.4)).cos().mul(0.5).add(0.5)).mul(0.26).add(0.12))
      bas.assign(T.mix(bas, stral.xyz, m0.max(panna).mul(g.w).mul(arPals).mul(T.smoothstep(-0.03, -0.012, P.y)).clamp(0, 1)))
    })
    const rand = f.w.mul(T.smoothstep(-0.05, 0.6, T.sin(d.z.mul(6.2832).add(tofs.mul(1.5)).add(T.mx_noise_float(p0.mul(34)).mul(2.1)))))
    const pf = bas.mul(T.mix(1, 0.34, rand)).mul(T.mix(T.mix(0.73, 0.9, d.y.min(1)), 1.04, T.smoothstep(0.1, 1.05, langd))).mul(T.mix(0.86, 1.02, h.sqrt())).mul(uNatt.mul(0.34).add(0.8)).mul(fin.mul(T.smoothstep(0, 0.02, d.x).mul(0.2).add(0.1).add(b.z.mul(0.2))).add(tofs.mul(d.y.mul(0.05).add(b.z.mul(0.17)))).add(1)).mul(T.mix(T.vec3(b.z.mul(0.12).add(1)), T.mix(T.vec3(1), T.vec3(0.88, 1, 1.12), b.z), uNatt)) // en grå katt ska vara grå också i marschallernas sken
    bas.assign(T.mix(bas, pf, arPals)); bas.mulAssign(uNatt.mul(band).mul(-0.6).add(1))
    alfa.assign(T.mix(1, T.smoothstep(-0.3, 0.3, langd.sub(h)).mul(T.float(1).sub(h.mul(0.5))), arPals.mul(T.step(0.001, h)).mul(T.step(0.0005, d.x))))
    // Ögat: iris med mörk ring, pupill som är en springa i dagsljus och nästan rund i skymningen, och en liten blänk
    // Räknas ut för hela djuret. På svansen, nosen och halsbandet är e exakt (0, 0), och atan(0, 0) blir ett ogiltigt tal på riktiga grafikkort: då blir de svarta. Därför skjuts x en aning
    const e = kam.xy, r = T.length(e), pup = T.smoothstep(1.08, 0.92, T.length(e.div(T.vec2(T.mix(a.z, a.y, uNatt), T.mix(0.74, a.y, uNatt.max(T.step(0.4, a.z))))))), iris = bas.mul(T.mix(1.25, 0.55, T.smoothstep(0.35, 0.95, r))).mul(T.smoothstep(1.02, 0.88, r)).mul(T.mx_noise_float(T.vec3(T.atan(e.y, e.x.add(1e-5)).mul(6), r.mul(2), 1)).mul(0.25).add(1))
    const rak = T.pow(T.float(1).sub(kant), 5), blank = T.smoothstep(0.965, 0.985, T.normalView.dot(T.normalize(T.vec3(-0.32, 0.46, 0.83))))
    bas.assign(T.mix(bas, T.mix(iris, T.vec3(0.004), pup), oga))
    glod.addAssign(T.mix(bas.mul(0.2), f.xyz.mul(f.xyz).mul(0.06), pup).mul(rak).mul(uNatt).add(blank.mul(T.mix(0.9, 0.35, uNatt))).mul(oga))
    glod.addAssign(blank.mul(vat).mul(T.mix(0.25, 0.07, uNatt)))
    ra.assign(T.mix(ra, 0.12, oga)); ra.assign(T.mix(ra, 0.38, vat)); ra.assign(T.mix(ra, 0.5, band))
    alfa.assign(T.mix(alfa, a.w.mul(0.8).mul(hartunn.clamp(0, 1).sqrt()), har))
    // Bilen som väntar lyser på den: ljusast på den sida som är vänd mot lyktorna
    glod.addAssign(bas.mul(T.vec3(1, 0.8, 0.52)).mul(T.normalWorld.dot(c.xyz).mul(0.7).add(0.3).max(0)).mul(c.w).mul(T.float(1).sub(har).sub(skugga)))
    const s = T.smoothstep(1, 0, r)
    alfa.assign(T.mix(alfa, T.pow(s, 1.25).mul(d.w), skugga)); bas.assign(T.mix(bas, T.vec3(0.004, 0.006, 0.012), skugga))
    return T.mat3(bas, T.vec3(ra, alfa, 0), glod)
  })().toVar()
  m.colorNode = yta.element(0)
  m.roughnessNode = yta.element(1).x
  m.opacityNode = yta.element(1).y
  m.emissiveNode = yta.element(2)
  m.aoNode = T.mix(d.w, 1, skugga)
  m.alphaTest = 0.05
  // Ljuset går igenom stråna ytterst, så att kanten blir ljusare än kroppen. Följer det ljus som redan faller där, både himlen och lamporna. En kort, tät päls glänser dessutom i silver när man ser längs med den.
  // I skymningen lyfts den grå katten lite, mest uppifrån där himlen lyser på ryggen, annars syns han inte mot blöt sten.
  // Taket håller enstaka för ljusa bildpunkter (ögonens och nosens blänk) borta från ljusglöden. Marschaller och fönster färgar en grå katt lite, men aldrig brun.
  m.outputNode = T.Fn(() => {
    const ut = T.output.rgb.max(0).min(T.mix(8, 1.4, uNatt)).toVar(), kantljus = T.pow(kant, 2.4).mul(uNatt.mul(0.3).add(0.3)).add(T.pow(kant, 1.4).mul(b.z).mul(T.float(0.85).sub(uNatt.mul(0.5)))).mul(h).mul(arPals).add(1)
    return T.vec4(T.mix(ut, T.luminance(ut).mul(T.vec3(0.95, 1.1, 1.5)), b.z.mul(arPals).mul(uNatt).mul(0.8)).mul(kantljus).mul(b.z.mul(arPals).mul(uNatt).mul(T.smoothstep(-0.35, 0.95, T.normalWorld.y).mul(0.95).add(0.42)).add(1)).mul(har.mul(uNatt).mul(0.9).add(1)), T.output.a) // ljusa morrhår också mot vit päls
  })()
  // Ritas med de täta ytorna, sist av dem (renderOrder), så att rörelsen per bildpunkt blir rätt i hög kvalitet. Blandas ändå, så att strånas kanter blir mjuka.
  m.blending = CustomBlending
  m.blendSrc = SrcAlphaFactor; m.blendDst = OneMinusSrcAlphaFactor; m.blendSrcAlpha = OneFactor; m.blendDstAlpha = OneMinusSrcAlphaFactor
  if (kval === 'hog') {
    // Rörelse per bildpunkt med benens rörelse inräknad, annars släpar djuret efter i utjämningen (se bildkedja.ts och foljRorelse i gokartspelet)
    const velocity = T.Fn((bygge: Nod) => {
      const fart = bygge.renderer.getMRT()?.get('velocity')
      if (!fart?.previousModelWorldMatrix) return T.vec4(0)
      const da = (p: Nod) => { const c = fart.previousProjectionMatrix.mul(fart.previousCameraViewMatrix.mul(fart.previousModelWorldMatrix.mul(T.vec4(p, 1)))); return c.xy.div(c.w) }
      return T.vec4(fart.xy.add(da(T.positionLocal)).sub(da(T.positionPrevious.add(flytt))), 0, T.step(0.4, yta.element(1).y))
    })()
    m.mrtNode = T.mrt({ velocity })
  }
  return m
}
