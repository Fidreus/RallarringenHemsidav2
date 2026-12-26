/**
 * Två material för alla människor: kroppen med kläder och redskap, och det som svävar (skugga, andedräkt, ånga, snö).
 * Inga texturer: hörnfärger, räknat brus och ett ansikte som målas efter platsen i vilohållningen.
 */
import { CustomBlending, DoubleSide, MeshBasicNodeMaterial, MeshStandardNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, Vector4, type Object3D } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { SOL } from '../../ljus'
import { nattdamp, uNatt, uSno } from '../../miljo'
import { solriktning } from '../../plats'
import type { Kvalitet } from '../../typer'
import { HAKA } from './kropp'

const T = TSL as any // eslint-disable-line -- samma som i mark/brus.ts: läsbara uttryck, kontrolleras när shadern byggs
type Nod = any // eslint-disable-line

/** Per människa: x = blinkar, y och z = blicken åt vänster och uppåt, w = frö. */
// Slaget sägs rent ut: userData är ett vanligt objekt, och byggs materialet om efter första bilden går det annars inte att se att det är fyra tal
const liv = () => T.uniform(new Vector4(), 'vec4').onObjectUpdate(({ object }: { object: Object3D }) => object.userData.liv)
const varm = (v: Nod): Nod => T.varying(v)
const klocka = (x: Nod, y: Nod, a: number, b: number): Nod => T.exp(x.mul(x).div(-a * a).sub(y.mul(y).div(b * b)))

/** `farg` = roten ur färgen + råhet, `data` = metall, skymning, slag (TYP), skrynklighet, `ytmatt` = meter runt om och längs med. */
export function kroppsmaterial(kvalitet: Kvalitet) {
  const m = new MeshStandardNodeMaterial(), c = T.attribute('farg', 'vec4'), d = T.attribute('data', 'vec4'), q = T.attribute('ytmatt', 'vec2'), L = liv(), fint = kvalitet !== 'lag'
  const ar = (i: number): Nod => T.step(T.abs(d.z.mul(255).sub(i)), 0.5), hud = ar(1), nylon = ar(2), vav = ar(3), stickat = ar(4), lader = ar(5), reflex = ar(6), sno = ar(8), pals = ar(9), varsel = ar(10)
  const nara = T.smoothstep(16, 5, T.positionView.z.negate()) // små mönster tonas bort innan de börjar flimra
  /** Tygets relief i meter, och samma brus för färgen. */
  const relief = T.Fn(() => {
    const p = T.positionGeometry
    // Nylon rynkar sig tvärs mot sömmarna, väv i lösa veck, läder i små sprickor, päls i strån
    const skala = T.vec3(26, 13, 0).mul(nylon).add(T.vec3(17, 24, 0).mul(vav.add(varsel))).add(T.vec3(60, 60, 0).mul(stickat)).add(T.vec3(75, 75, 0).mul(lader)).add(T.vec3(170, 34, 0).mul(pals)).add(T.vec3(55, 55, 0).mul(sno.add(hud)))
    const n = T.mx_noise_float(T.vec3(q.mul(skala.xy), p.z.mul(9).add(L.w))).toVar()
    const tyg = nylon.add(vav).add(varsel), vikt = T.float(1).sub(n.mul(n).add(0.012).sqrt().mul(1.7)).max(0) // åsar i stället för bullar, med rundad rygg
    let h = vikt.mul(tyg).mul(d.w).mul(0.0042).add(n.mul(sno.mul(0.006).add(lader.mul(0.0006)).add(pals.mul(0.0016).mul(nara))))
    // Ribbstickat: ribbor längs med och maskor tvärs
    const rib = q.x.mul(Math.PI * 2 / 0.0092).sin(), mask = q.y.mul(Math.PI * 2 / 0.0066).add(rib.sign().mul(0.9)).sin()
    const maska = rib.mul(0.0009).add(mask.mul(0.0002)).mul(stickat).mul(nara)
    if (fint) h = h.add(maska).add(q.x.mul(2100).sin().mul(q.y.mul(2100).sin()).mul(0.00012).mul(vav).mul(T.smoothstep(5, 2, T.positionView.z.negate())))
    else h = h.add(maska)
    return T.vec3(h, n, rib)
  })().toVar()

  // Mikkelsens knuff: normalen lutas efter hur reliefen ändras över bilden
  m.normalNode = T.Fn(() => {
    const N = T.normalViewGeometry, h = relief.x, px = T.dFdx(T.positionView), py = T.dFdy(T.positionView), r1 = T.cross(py, N), r2 = T.cross(N, px), det = px.dot(r1)
    const lut = r1.mul(T.dFdx(h)).add(r2.mul(T.dFdy(h))).mul(det.sign())
    return T.normalize(N.mul(det.abs().max(1e-9)).sub(lut.mul(0.8)))
  })()

  const yta = T.Fn(() => {
    const f = c.xyz.mul(c.xyz).toVar(), ra = c.w.toVar(), glod = T.vec3(0).toVar(), n = relief.y, ndv = T.normalView.dot(T.positionViewDirection).clamp(0, 1).toVar(), kant = T.float(1).sub(ndv).toVar(), tyg = nylon.add(vav).add(varsel).add(stickat)
    f.mulAssign(n.mul(tyg.mul(0.13).add(pals.mul(0.55)).add(lader.mul(0.25))).add(1))
    // Slitet läder är ljusare på åsarna. Stickningens dalar är mörka.
    f.mulAssign(T.mix(T.float(1), T.smoothstep(-1.1, 0.7, relief.z).mul(0.36).add(0.68), stickat.mul(nara)))
    // Ludd och glans i kanterna: tyget är mjukt, inte plast
    f.addAssign(f.mul(0.9).add(0.02).mul(kant.pow(3)).mul(stickat.add(pals).add(vav.mul(0.5)).add(nylon.mul(0.25))))
    ra.addAssign(n.mul(0.12).mul(nylon))

    // Ansiktet, målat i vila: x åt vänster, y uppåt från hakan
    const p = T.positionGeometry.sub(T.vec3(...HAKA)), ax = p.x.abs(), fram = T.smoothstep(0.02, 0.05, p.z)
    const kind = klocka(ax.sub(0.044), p.y.sub(0.079), 0.02, 0.017), nos = klocka(p.x, p.y.sub(0.078), 0.014, 0.012), kall = uSno.mul(0.6).add(0.4)
    const h = f.toVar()
    h.mulAssign(T.mix(T.vec3(1), T.vec3(1.05, 0.62, 0.58), kind.add(nos.mul(0.8)).mul(0.44).mul(kall).clamp(0, 1)))
    h.mulAssign(T.mix(T.float(1), T.float(0.72), klocka(ax.sub(0.031), p.y.sub(0.104), 0.02, 0.012).mul(0.5))) // under ögonen
    h.mulAssign(n.mul(0.07).add(1))
    // Näsborrar och munspringa
    h.mulAssign(T.float(1).sub(klocka(ax.sub(0.0068), p.y.sub(0.0705), 0.0042, 0.0026).mul(0.8)))
    const lapp = klocka(p.x, p.y.sub(0.0525).add(ax.mul(0.10)), 0.02, 0.0046).add(klocka(p.x, p.y.sub(0.0395), 0.0165, 0.005)).clamp(0, 1), mun = T.smoothstep(0.0016, 0.0004, p.y.sub(0.0462).sub(ax.mul(ax).mul(4)).abs()).mul(T.smoothstep(0.0255, 0.021, ax))
    h.assign(T.mix(h, h.mul(T.vec3(0.9, 0.62, 0.6)), lapp.mul(0.62))); h.mulAssign(T.float(1).sub(mun.mul(0.72)))
    // Skäggstubb: haka, käke och överläpp, men inte läpparna
    const stubb = T.smoothstep(0.07, 0.052, p.y.sub(ax.sub(0.03).max(0).mul(0.9))).mul(T.smoothstep(-0.035, -0.01, p.y)).mul(T.float(1).sub(lapp)).mul(T.float(1).sub(klocka(ax.sub(0.034), p.y.sub(0.062), 0.012, 0.012).mul(0.7))).mul(d.w)
    h.assign(T.mix(h, h.mul(T.vec3(0.44, 0.43, 0.46)), stubb.mul(n.mul(0.35).add(0.62)).clamp(0, 1)))
    // Brynen: korta strån i en båge
    const by = p.y.sub(0.1345).sub(ax.sub(0.03).mul(0.10)).add(ax.sub(0.034).pow(2).mul(7)), bryn = T.smoothstep(0.0048, 0.0015, by.abs().add(n.abs().mul(0.0016))).mul(T.smoothstep(0.012, 0.018, ax)).mul(T.smoothstep(0.053, 0.045, ax))
    h.assign(T.mix(h, T.vec3(0.05, 0.032, 0.02), bryn.mul(0.72)))
    // Ögonen: mandelform, vita, iris, pupill och en glimt. Locken stängs med liv.x.
    const ex = ax.sub(0.0315), e = ex.div(0.0138), oppet = T.float(1).sub(e.mul(e)).max(0), ey = p.y.sub(0.1122), ovre = oppet.mul(0.0056).mul(T.float(1).sub(L.x)).sub(L.x.mul(0.0032).mul(oppet)), nedre = oppet.mul(-0.0040)
    const inne = T.smoothstep(-0.0004, 0.0005, ovre.sub(ey)).mul(T.smoothstep(-0.0004, 0.0005, ey.sub(nedre))).mul(T.step(e.abs(), 1)).toVar()
    const ox = p.x.sub(p.x.sign().mul(0.0315)).sub(L.y.mul(0.0052)), oy = ey.sub(0.0008).sub(L.z.mul(0.003)), ir = T.length(T.vec2(ox, oy)), iris = T.smoothstep(0.0058, 0.0051, ir), pup = T.smoothstep(0.0026, 0.0021, ir)
    const oga = T.mix(T.vec3(0.56, 0.52, 0.49), T.mix(T.vec3(0.10, 0.13, 0.14), T.vec3(0.035, 0.05, 0.06), T.smoothstep(0.003, 0.0056, ir)), iris).toVar()
    oga.mulAssign(T.float(1).sub(pup.mul(0.93))); oga.mulAssign(T.smoothstep(-0.0006, 0.0028, ovre.sub(ey)).mul(0.55).add(0.45))
    h.assign(T.mix(h, oga, inne))
    const fransrad = T.smoothstep(0.0013, 0.0003, ey.sub(ovre).sub(0.0002).abs()).mul(T.smoothstep(1.12, 0.9, e.abs())), veck = T.smoothstep(0.0011, 0.0002, ey.sub(oppet.mul(0.0066)).sub(0.0022).abs()).mul(T.smoothstep(1.05, 0.7, e.abs()))
    h.mulAssign(T.float(1).sub(fransrad.mul(0.62))); h.mulAssign(T.float(1).sub(veck.mul(0.3)))
    const pahud = hud.mul(fram)
    f.assign(T.mix(f, h, pahud)); ra.assign(T.mix(ra, T.float(0.09), inne.mul(pahud)))
    // Blodet lyser igenom lite där huden vänder sig bort
    f.addAssign(T.vec3(0.05, 0.012, 0.006).mul(kant.pow(2)).mul(hud))

    // Lite snö och rimfrost på det som pekar uppåt
    const upp = T.normalWorldGeometry.y, snoat = T.smoothstep(0.62, 1.05, upp.add(n.mul(0.42))).mul(uSno).mul(tyg.sub(stickat.mul(0.4)).add(pals.mul(0.6)).add(lader)).mul(0.55)
    f.assign(T.mix(f, T.vec3(0.82, 0.87, 0.94), snoat)); ra.assign(T.mix(ra, 0.9, snoat))
    // Reflexer kastar tillbaka ljuset mot den som tittar, varselgult självlyser i dagsljus
    glod.addAssign(f.mul(reflex.mul(T.mix(0.05, 0.42, uNatt)).mul(ndv.mul(0.7).add(0.3)).add(varsel.mul(T.mix(0.16, 0.055, uNatt)))))
    return T.mat3(f, T.vec3(ra.clamp(0.05, 1), d.x, 0), glod)
  })().toVar()
  m.colorNode = yta.element(0)
  m.roughnessNode = yta.element(1).x
  m.metalnessNode = yta.element(1).y
  m.emissiveNode = yta.element(2)
  m.aoNode = d.y
  // Tidsfiltret på hög räknar bara modellens rörelse. Här läggs benens till, annars får armar och ben ett släp efter sig.
  if (kvalitet === 'hog') m.mrtNode = T.mrt({ velocity: T.Fn((b: Nod) => {
    const fart = b.renderer.getMRT()?.get('velocity')
    if (!fart?.previousModelWorldMatrix) return T.vec4(0)
    const da = (p: Nod) => { const k = fart.previousProjectionMatrix.mul(fart.previousCameraViewMatrix.mul(fart.previousModelWorldMatrix.mul(T.vec4(p, 1)))); return k.xy.div(k.w) }
    return T.vec4(fart.xy.add(da(T.positionLocal)).sub(da(T.positionPrevious)), 0, 1)
  })() })
  return m
}

/** Slag av svävande bitar. */
export const BIT = { fot: 0, kropp: 1, puff: 2, damm: 3, klump: 4, glid: 5, rok: 6 } as const

/**
 * Allt som svävar runt en människa i ett ritanrop. iA = plats + född, iB = fart + liv, iC = storlek från och till, slag, frö, iD = markens höjd, täthet, takets lutning, meter till takfoten.
 * De tre första bitarna är skuggor på marken: deras platser kommer från objektet (userData.mark), så att inget behöver skickas om när människan går.
 */
export function svavmaterial(kvalitet: Kvalitet) {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: DoubleSide })
  const per = (nyckel: string): Nod => T.uniform(new Vector4(), 'vec4').onObjectUpdate(({ object }: { object: Object3D }) => object.userData[nyckel])
  const mark = [per('fotV'), per('fotH'), per('kropp')], tid = T.uniform(0).onObjectUpdate(({ object }: { object: Object3D }) => object.userData.tid), stil = per('skugga') // fötternas skugga: x, y, z, styrka. stil: solens riktning i x och z, lutning i x och z
  const A = T.attribute('iA', 'vec4'), Bi = T.attribute('iB', 'vec4'), C = T.attribute('iC', 'vec4'), D = T.attribute('iD', 'vec4'), g = T.positionGeometry
  const slag = (i: number): Nod => T.step(T.abs(C.z.sub(i)), 0.5), fot = slag(BIT.fot), kropp = slag(BIT.kropp), klump = slag(BIT.klump), glid = slag(BIT.glid), platt = fot.add(kropp)
  const t = tid.sub(A.w).max(0).min(Bi.w), l = t.div(Bi.w).min(1), lever = T.step(l, 0.999).mul(T.step(0.0001, Bi.w))
  // Kast: luftmotstånd för damm och puffar, ren kastbana för klumparna
  const rok = slag(BIT.rok), k = T.mix(T.mix(T.float(2.4), T.float(1.1), rok), T.float(0.35), klump.add(glid)), vag = Bi.xyz.mul(T.float(1).sub(k.mul(t).negate().exp()).div(k)), puff = slag(BIT.puff)
  const tyngd = T.mix(T.mix(T.mix(T.float(-0.42), T.float(0.10), puff), T.float(0.07), rok), T.float(-4.7), klump) // cigarrök stiger sakta
  const fritt = A.xyz.add(vag).add(T.vec3(0, tyngd.mul(t.mul(t)).div(T.mix(t.add(0.5), T.float(1), klump)), 0)).toVar()
  // På taket: glider längs lutningen till takfoten, faller sedan
  const sida = Bi.xz.div(Bi.xz.length().max(1e-3)), lut = D.z, kantT = D.w.max(0.01).div(Bi.xz.length().max(0.1)), pa = t.min(kantT), fri = t.sub(kantT).max(0)
  const glidp = A.xyz.add(T.vec3(sida.x, 0, sida.y).mul(Bi.xz.length()).mul(pa.add(fri))).sub(T.vec3(0, lut.tan().mul(Bi.xz.length()).mul(t).add(fri.mul(fri).mul(4.7)), 0)).add(T.vec3(0, C.w.mul(0.05), 0))
  const p0 = T.mix(fritt, glidp, glid), mal = T.vec3(p0.x, p0.y.max(D.x.add(C.x.mul(0.25).mul(klump.add(glid)))), p0.z)
  const landad = T.step(p0.y, D.x.add(0.001))
  const R = T.mix(C.x, C.y, T.float(1).sub(T.float(1).sub(l).pow(2.2))).mul(T.mix(T.float(1), T.smoothstep(1, 0.8, l), klump.add(glid)))
  const v = C.w.mul(40).add(t.mul(C.w.sub(0.5)).mul(T.mix(T.float(1.2), T.float(9), klump.mul(T.float(1).sub(landad))))), cv = v.cos(), sv = v.sin(), hx = g.x.mul(cv).sub(g.y.mul(sv)), hy = g.x.mul(sv).add(g.y.mul(cv))
  const skarm = T.cameraWorldMatrix.mul(T.vec4(hx.mul(R), hy.mul(R), 0, 0)).xyz
  // Skuggorna: två små under fötterna och en stor under kroppen, på dagen utdragen bort från solen
  const M = T.mix(T.mix(mark[0], mark[1], T.step(0.5, C.w)), mark[2], kropp), dag = T.float(1).sub(uNatt)
  const lang = T.mix(T.float(0.27), T.mix(T.float(0.46), T.float(0.95), dag), kropp), bredd = T.mix(T.float(0.20), T.mix(T.float(0.46), T.float(0.33), dag), kropp), dir = T.normalize(stil.xy.add(T.vec2(0, 1e-4))), skj = T.vec2(g.y.mul(lang).add(kropp.mul(dag).mul(0.62)), g.x.mul(bredd)), sxz = T.vec2(dir.x.mul(skj.x).sub(dir.y.mul(skj.y)), dir.y.mul(skj.x).add(dir.x.mul(skj.y)))
  const skp0 = M.xyz.add(T.vec3(sxz.x, sxz.x.mul(stil.z).add(sxz.y.mul(stil.w)).add(0.012), sxz.y)), motK = T.cameraPosition.sub(skp0), skp = skp0.add(motK.mul(T.float(0.05).div(motK.length().max(0.3)))) // en aning mot kameran, så att ojämn snö inte skymmer den
  // Puffar och damm flyttas sin egen storlek mot kameran utan att ändra storlek i bild. Då skär de inte av med en rak kant mot mark och väggar.
  const bit0 = mal.add(skarm.mul(lever)), motB = T.cameraPosition.sub(mal), nara = R.mul(T.float(1).sub(klump).sub(glid)).mul(1.3).div(motB.length().max(0.3)).min(0.5)
  m.positionNode = T.mix(bit0.add(T.cameraPosition.sub(bit0).mul(nara)), skp, platt)

  const u = varm(g.xy), r = u.length(), vS = varm(C.z), vf = varm(C.w), vl = varm(l), vn = varm(T.vec2(cv, sv)), vt = varm(D.y.mul(lever)), vM = varm(M.w), is = (i: number): Nod => T.step(T.abs(vS.sub(i)), 0.5)
  const uSol = T.uniform(solriktning(SOL.dag.azimut, SOL.dag.hojd))
  m.colorNode = T.vec3(0)
  m.outputNode = T.Fn(() => {
    const n = kvalitet === 'lag' ? u.x.mul(5).add(vf.mul(60)).sin().mul(u.y.mul(4.3).add(vf.mul(31)).sin()).mul(0.5) : T.mx_noise_float(T.vec3(u.mul(1.9), vf.mul(90).add(vl.mul(1.3))))
    const sk = is(BIT.fot).add(is(BIT.kropp)), rund = T.smoothstep(1, 0.05, r), skugga = rund.pow(1.4).mul(vM)
    // Puffar och damm: mjuka, trasiga i kanten, löses upp
    const luft = T.smoothstep(1, 0.15, r.add(n.mul(0.45))).mul(vt).mul(T.smoothstep(0, 0.12, vl)).mul(T.float(1).sub(vl).pow(1.3))
    const bit = is(BIT.klump).add(is(BIT.glid)), hel = T.smoothstep(0.92, 0.72, r.add(n.mul(0.35))).mul(vt)
    const al = T.mix(luft, hel, bit)
    // Ljuset: himlen uppifrån och solen från sidan, samma värden som gokartspelets rök
    const nx = u.x.mul(vn.x).sub(u.y.mul(vn.y)), ny = u.x.mul(vn.y).add(u.y.mul(vn.x)), N = T.vec3(nx, ny, T.float(1).sub(r.mul(r)).max(0).sqrt()), upp = T.cameraViewMatrix.mul(T.vec4(0, 1, 0, 0)).xyz, sol = T.cameraViewMatrix.mul(T.vec4(uSol, 0)).xyz
    const ljus = T.mix(T.vec3(0.46, 0.51, 0.58), T.vec3(0.115, 0.155, 0.265), uNatt).mul(N.dot(upp).mul(0.4).add(0.8)).add(T.mix(T.vec3(0.95, 0.86, 0.72), T.vec3(0.045, 0.03, 0.025), uNatt).mul(N.dot(sol).mul(0.6).add(0.4).max(0.05))).mul(nattdamp).mul(T.mix(T.vec3(0.6, 0.49, 0.36), T.vec3(1), uSno.max(is(BIT.rok)))) // snö på vintern, damm och smulor på sommaren, och röken är alltid vit
    return T.mix(T.vec4(ljus.mul(al), al), T.vec4(0, 0, 0, skugga), sk)
  })()
  m.blending = CustomBlending
  m.blendSrc = OneFactor
  m.blendDst = OneMinusSrcAlphaFactor
  if (kvalitet === 'hog') { // tidsfiltret suddar annars bort snö som far förbi. Förmultiplicerat, som färgen.
    const a = T.step(r, 0.75).mul(is(BIT.klump).add(is(BIT.glid))).mul(T.step(0.01, vt))
    m.mrtNode = T.mrt({ velocity: T.vec4(a.mul(9), a.mul(9), 0, a) })
  }
  return m
}
