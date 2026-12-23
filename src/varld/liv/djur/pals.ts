/**
 * Allt på ett djur i ett enda material: päls, hud, ögon, nos, halsband, morrhår och skuggfläcken på marken.
 * Pälsen är lager av samma nät (instanser), utbuktade längs normalen och kammade bakåt. Stråna är räknat brus i vilolägets mått,
 * utdraget åt det håll pälsen är kammad, så att de sitter fast i huden när djuret rör sig och inte behöver någon textur.
 */
import { CustomBlending, MeshStandardNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, SrcAlphaFactor, Vector4, type Object3D } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { uNatt } from '../../miljo'
import type { Kvalitet } from '../../typer'

const T = TSL as any // eslint-disable-line -- samma som i mark/brus.ts: läsbara uttryck, kontrolleras när shadern byggs
type Nod = any // eslint-disable-line

/** Per djur. a: x = 1 / (lager - 1), y = pupillens bredd i mörker, z = pupillens bredd i ljus, w = morrhårens synlighet. b: x = strån per meter, y = tofsar per meter, z = pälsens glans. c: riktningen mot strålkastaren som lyser på den, och hur starkt. */
export interface Djurdata { a: Vector4; b: Vector4; c: Vector4 }

export function palsmaterial(kval: Kvalitet) {
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), data = (n: 'a' | 'b' | 'c') => T.uniform(new Vector4()).onObjectUpdate(({ object }: { object: Object3D }) => (object.userData.djur as Djurdata)[n])
  const a = data('a'), b = data('b'), c = data('c'), d = T.attribute('pals', 'vec4'), f = T.attribute('farg', 'vec4'), kam = T.attribute('tangent', 'vec4').xyz, p0 = T.positionGeometry
  const arPals = T.step(d.y, 1), M = (i: number) => T.step(i, d.y).mul(T.step(d.y, i + 0.99)), flytt = T.varyingProperty('vec3', 'vDjurFlytt'), h = T.varying(T.float(T.instanceIndex).mul(a.x)), oga = M(1), vat = M(2), band = M(3), har = M(4), skugga = M(5)

  m.positionNode = T.Fn(() => {
    const i = T.float(T.instanceIndex), t = i.mul(a.x), l = d.x.mul(arPals), fore = T.positionLocal.toVar()
    const p = fore.add(T.normalLocal.mul(l.mul(t).mul(T.float(1).sub(t.mul(0.2))))).add(T.tangentLocal.xyz.mul(l.mul(t).mul(t).mul(0.5))).toVar()
    // Skuggfläcken dras mot kameran längs synlinjen: den ligger kvar i bilden men skyms inte av ojämn snö
    const motKam = T.modelWorldMatrixInverse.mul(T.vec4(T.cameraPosition, 1)).xyz.sub(p)
    p.addAssign(motKam.div(T.length(motKam)).mul(skugga.mul(0.008)))
    // Det som inte är päls ritas bara i första lagret
    p.assign(T.mix(p, T.vec3(0, 0.1, 0), T.float(1).sub(arPals).mul(T.step(0.5, i))))
    if (kval === 'hog') flytt.assign(p.sub(fore))
    return p
  })()

  const kant = T.float(1).sub(T.normalView.dot(T.positionViewDirection).clamp(0, 1))
  const yta = T.Fn(() => {
    const bas = f.xyz.mul(f.xyz).toVar(), alfa = T.float(1).toVar(), ra = T.float(0.96).toVar(), glod = T.vec3(0).toVar()
    // Strån: några prov av bruset i rad längs kamriktningen ger strimmor åt rätt håll. De bleknar när de blir smalare än en bildpunkt
    const bredd = T.length(T.fwidth(p0)).toVar()
    const strimma = (tat: Nod, skjut: number, antal: number) => { let s: Nod = T.float(0); for (let i = 0; i < antal; i++) s = s.add(T.mx_noise_float(p0.mul(tat).add(kam.mul((i - (antal - 1) / 2) * 0.9)).add(skjut))); return s.div(antal ** 0.6).mul(T.smoothstep(1.3, 0.3, bredd.mul(tat))) }
    const fin = strimma(b.x, 0, kval === 'lag' ? 2 : 3).toVar(), tofs = strimma(b.y, 7.3, kval === 'lag' ? 1 : 2).toVar()
    const langd = T.float(0.72).add(fin.mul(0.52)).add(tofs.mul(d.y.min(1)).mul(0.95)).toVar()
    const rand = f.w.mul(T.smoothstep(-0.05, 0.6, T.sin(d.z.mul(6.2832).add(tofs.mul(1.5)).add(T.mx_noise_float(p0.mul(34)).mul(2.1)))))
    const pf = bas.mul(T.mix(1, 0.34, rand)).mul(T.mix(0.73, 1.04, T.smoothstep(0.1, 1.05, langd))).mul(T.mix(0.86, 1.02, h.sqrt())).mul(uNatt.mul(0.34).add(0.8)).mul(fin.mul(T.smoothstep(0, 0.02, d.x).mul(0.2).add(0.1)).add(tofs.mul(d.y.mul(0.12).add(b.z.mul(0.09)))).add(1)).mul(T.mix(T.vec3(b.z.mul(0.12).add(1)), T.mix(T.vec3(1), T.vec3(0.88, 1, 1.12), b.z), uNatt)) // en grå katt ska vara grå också i marschallernas sken
    bas.assign(T.mix(bas, pf, arPals)); bas.mulAssign(uNatt.mul(band).mul(-0.6).add(1))
    alfa.assign(T.mix(1, T.smoothstep(-0.3, 0.3, langd.sub(h)).mul(T.float(1).sub(h.mul(0.5))), arPals.mul(T.step(0.001, h)).mul(T.step(0.0005, d.x))))
    // Ögat: iris med mörk ring, pupill som är en springa i dagsljus och nästan rund i skymningen, och en liten blänk
    const e = kam.xy, r = T.length(e), pup = T.smoothstep(1.08, 0.92, T.length(e.div(T.vec2(T.mix(a.z, a.y, uNatt), T.mix(0.74, a.y, uNatt.max(T.step(0.4, a.z))))))), iris = bas.mul(T.mix(1.25, 0.55, T.smoothstep(0.35, 0.95, r))).mul(T.smoothstep(1.02, 0.88, r)).mul(T.mx_noise_float(T.vec3(T.atan(e.y, e.x).mul(6), r.mul(2), 1)).mul(0.25).add(1))
    const rak = T.pow(T.float(1).sub(kant), 5), blank = T.smoothstep(0.965, 0.985, T.normalView.dot(T.normalize(T.vec3(-0.32, 0.46, 0.83))))
    bas.assign(T.mix(bas, T.mix(iris, T.vec3(0.004), pup), oga))
    glod.addAssign(T.mix(bas.mul(0.16), T.vec3(0.05, 0.08, 0.065), pup).mul(rak).mul(uNatt).add(blank.mul(T.mix(0.9, 0.35, uNatt))).mul(oga))
    glod.addAssign(blank.mul(vat).mul(T.mix(0.25, 0.07, uNatt)))
    ra.assign(T.mix(ra, 0.12, oga)); ra.assign(T.mix(ra, 0.38, vat)); ra.assign(T.mix(ra, 0.5, band))
    alfa.assign(T.mix(alfa, a.w.mul(0.75), har))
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
  m.outputNode = T.vec4(T.output.rgb.mul(T.pow(kant, 2.4).mul(uNatt.mul(0.3).add(0.3)).add(T.pow(kant, 1.4).mul(b.z).mul(T.float(0.85).sub(uNatt.mul(0.5)))).mul(h).mul(arPals).add(1)).max(0).min(1.6), T.output.a) // taket tar bort enstaka punkter som annars blir en blå blixt i skenet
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
