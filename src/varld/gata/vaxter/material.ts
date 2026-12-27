/** Materialen: bladkort (alla arter i ett), ved och häckarnas täta kärna. */
import { DoubleSide, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu'
import { attribute, cameraViewMatrix, color, cos, dFdx, dFdy, float, floor, fract, frontFacing, interleavedGradientNoise, mix as mix0, mx_noise_float, normalize, normalWorldGeometry, positionLocal, positionWorld, screenCoordinate, sin, smoothstep, step, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uSkuggbrus } from '../../ljus/skuggor'
import { SNOFARG, uSno } from '../../miljo'
import { textur } from '../../texturer'
import type { Kvalitet } from '../../typer'
import { Genomlyst, mipniva, sattAlfa, skarpa, tackMedProv, uVinter, vind, type N } from '../../vaxter/kort'

const mix = mix0 as (...a: N[]) => N, A = (n: string, t = 'vec4'): N => attribute(n, t as 'vec4')
/** Ett exemplar är 16 tal: läge och vridning, mått och bladstorlek, färgton och alfaskärpning, arterna för sommar och vinter (+0,5 = kal), andelen kort och lutningen längs klossens x. */
const iA = () => A('iA'), iB = () => A('iB'), iC = () => A('iC'), iD = () => A('iD')
const bukNod = (p: N): N => sin(p.x.mul(1.7).add(p.y.mul(0.9)).add(p.z.mul(0.4))).mul(0.4).add(sin(p.z.mul(2.1).sub(p.y.mul(1.3)).add(p.x.mul(0.6))).mul(0.35)).add(sin(p.x.mul(4.7).add(p.z.mul(3.9)).add(p.y.mul(3.1))).mul(0.25))
/** Hur långt ut häckarnas yta bukar, i meter. */
export const BUK = 0.06
/** Tujan klipps mera sällan och är knöligare. */
export const TUJABUK = 1.8
/** De kort som håller på att försvinna krymper över den här delen av andelen, de som är kvar växer. */
export const MJUK = 0.12

/** Vrider till världen. `sp` = -1 när klossen är spegelvänd längs x. */
function kring(): (v: N) => N {
  const a = iA().w, c = cos(a) as N, s = sin(a) as N, sp = iB().x.sign()
  return (v) => vec3(v.x.mul(sp).mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(sp).mul(s)))
}

/** Det som är brunt eller kalt på vintern har kvistarnas färg, inte bladens. `art` = vinterns artnummer. */
const vinterton = (ton: N, art: N): N => { const brun = step(0.9, art).mul(step(art, 1.4)) as N; return mix(ton, mix(mix(vec3(2.75, 2.65, 2.45), vec3(1.75, 1.65, 1.5), step(2.9, art)), vec3(1.35, 1.65, 1.9), brun), uVinter) }

export function kortmaterial(kvalitet: Kvalitet) {
  const m = new MeshPhysicalNodeMaterial({ side: DoubleSide, metalness: 0 }), K = kring(), pos = A('position'), kO = A('kO'), kN = A('kN'), kT = A('kT'), kB = A('kB'), kU = A('kU'), f = iD().z, D = iB().xyz.abs()
  const vkal = fract(iD().y).mul(2) as N, bara = step(kO.w, -0.5) as N // finns bara på vintern
  const visa = f.mul(1 + MJUK).sub(pos.w).div(MJUK).clamp(), stor = visa.div(f.sqrt().max(0.52)), arstid = mix(1, mix(1, kO.w.max(0), vkal), uVinter)
  const a = pos.xyz.mul(D).mul(mix(1, (uVinter as N).mul(vkal), bara)) as N, lok = K(a.add(kO.xyz.mul(iB().w).mul(stor).mul(arstid))) as N
  const p0 = iA().xyz.add(lok).add(vec3(0, a.x.mul(iB().x.sign()).mul(iD().w), 0)) as N, ut = varying(K(kN.xyz)) as N, p1 = p0.add(ut.mul(bukNod(p0)).mul(kB.w).mul(BUK).mul(step(2.9, iD().x).mul(step(iD().x, 3.1)).mul(TUJABUK - 1).add(1)))
  m.positionNode = p1.add(vind(p1, kT.w.mul(kU.y.mul(0.8).add(0.2)).mul(0.12)))
  // Kortets överkant stannar strax under rutans, annars läcker stammarna i rutan ovanför in som streck över gräset
  const cell = (art: N): N => vec2(fract(art.mul(0.5)).add(kU.x.mul(0.5)), float(1).sub(floor(art.mul(0.5)).add(1).sub(kU.y.mul(0.972)).div(8)))
  const nr = mix(iD().x, floor(iD().y), uVinter) as N, k = varying(cell(floor(nr.add(0.25)))) as N, kal = varying(mix(step(13.5, iD().x), vkal, uVinter)) as N, ao = varying(kN.w) as N
  // Kala kvistar är gråbruna oavsett bladens färg, och vintergrönt blir matt i kylan
  const ton = varying(mix(iC().rgb.mul(mix(1, 0.88, uVinter)), vinterton(iC().rgb, iD().y), vkal.max(step(0.9, iD().y).mul(step(iD().y, 1.4)))).mul(kU.z.add(0.5))) as N, tack = varying(iC().w) as N
  const tata = { hog: -2.0, mellan: -1.4, lag: -0.9 }[kvalitet]
  const farg = (texture(textur('vaxter/gata.webp', { farg: true }), k) as N).bias(kal.mul(skarpa(kvalitet)).add(kal.oneMinus().mul(tata))) as N, nor = texture(textur('vaxter/gata_nor.webp'), k) as N
  const T = varying(K(kT.xyz)) as N, B = varying(K(kB.xyz)) as N, nx = nor.x.mul(2).sub(1), ny = nor.y.mul(2).sub(1)
  const nW = normalize(normalize(ut).add(normalize(T).mul(nx.mul(0.8))).add(normalize(B).mul(ny.mul(0.8)))) as N
  m.normalNode = (cameraViewMatrix as N).mul(vec4(nW, 0)).xyz.normalize()
  const flack = varying(mx_noise_float(p0.mul(2.1) as N)) as N, djup = nor.z.mul(nor.z).mul(0.62).add(0.42).mul(ao.mul(0.6).add(0.4))
  const s = smoothstep(0.24, 0.8, nW.y.add(flack.mul(0.35)).add(ao.sub(0.75).mul(0.8)).add(nor.z.sub(0.8).mul(0.5)).sub(kal.mul(0.12))).mul(uSno as N).mul(kal.mul(0.62).oneMinus())
  const blad = farg.rgb.mul(ton).mul(djup), rgb = mix(blad, color(SNOFARG).mul(ao.mul(0.4).add(0.6)), s), mip = mipniva(k, vec2(1024, 2048))
  sattAlfa(m, rgb, farg.a.mul(mip.add(tata).clamp(0, 4.5).mul(kal.oneMinus().mul(tack)).add(1)), mip, kal, kvalitet)
  m.aoNode = ao.mul(0.45).add(0.55).mul(nor.z.mul(0.4).add(0.6))
  // Blad speglar himlen svagt: annars blir motljus och skuggsidor grå
  m.specularIntensityNode = mix(float(0.3), float(0.6), s)
  m.roughnessNode = mix(float(0.78).add(nor.z.oneMinus().mul(0.2)), float(0.92), s)
  const g = blad.mul(vec3(1.15, 1.25, 0.45)).mul(0.4 / Math.PI).mul(ao).mul(s.oneMinus()).mul(kal.oneMinus())
  m.setupLightingModel = () => new Genomlyst(g)
  return m
}

/** Stammar och grenar. Barken väljs av trädslaget: 0 grå, 60 björk, 120 tall (i normalens fjärde tal). */
export function vedmaterial() {
  const m = new MeshStandardNodeMaterial({ roughness: 0.85 }), K = kring(), p = A('position'), kN = A('kN'), u = A('kU', 'vec2').mul(vec2(65535 / 8000, 65535 / 2000)) as N, r = varying(p.w.mul(0.3)) as N, D = iB().xyz.abs()
  const lok = p.xyz.mul(D) as N, h = varying(lok.y) as N, bark = varying(kN.w.mul(127 / 60)) as N, uV = varying(u) as N
  m.positionNode = iA().xyz.add(K(lok))
  const nW = varying(K(kN.xyz)) as N, n = normalize(nW) as N
  const w = positionWorld as N, gren = vec3(0.085, 0.064, 0.052).mul(mx_noise_float(w.mul(vec3(30, 12, 30)) as N).mul(0.3).add(1)), fin = mx_noise_float(vec3(uV.x.mul(22), uV.y.mul(5), 1) as N) as N, stor = mx_noise_float(w.mul(vec3(3, 1.4, 3)) as N) as N
  // Björk: vit näver, svart sprucken skorpbark vid roten
  const nav = texture(textur('vaxter/naver.webp', { farg: true }), uV.mul(vec2(1, 0.5))) as N, skorpa = smoothstep(0.1, 0.45, h.mul(-0.36).add(0.5).add(stor.mul(0.55))), svart = mix(vec3(0.05, 0.045, 0.04), vec3(0.2, 0.18, 0.16), smoothstep(-0.1, 0.4, fin))
  const bj = mix(nav.rgb.mul(0.82), svart, skorpa)
  // Ask och lönn: ljust grågrön, fårad bark. Tall: grå plattor nertill, rostgul flagnande upptill
  const gra = vec3(0.2, 0.185, 0.15).mul(fin.mul(0.45).add(1)).mul(stor.mul(0.2).add(1)), ta = mix(vec3(0.16, 0.125, 0.105), vec3(0.42, 0.2, 0.095), smoothstep(2.5, 5.5, h.add(stor))).mul(fin.mul(0.4).add(1))
  const stam = mix(mix(gra, bj, smoothstep(0.4, 0.6, bark)), ta, smoothstep(1.4, 1.6, bark))
  // Vid foten är barken mörk av jord och mossa, och där ligger en krage av snö som lutar ut mot marken. Nederkanten är ojämn, som av gräs och driven snö: annars syns stammens kantiga snitt mot marken
  const fot = h.add(stor.mul(0.1)), krage = smoothstep(0.38, 0.27, fot).mul(uSno as N) as N
  m.maskNode = h.greaterThan(mix(fin.mul(0.05).add(0.045), stor.mul(0.05).add(0.16), uSno as N))
  m.normalNode = (cameraViewMatrix as N).mul(vec4(mix(n, vec3(0, 1, 0), krage.mul(0.85)), 0)).xyz.normalize()
  const s = smoothstep(0.2, 0.55, n.y.add(mx_noise_float(w.mul(3.1) as N).mul(0.25)).add(n.x.mul(-0.32).sub(0.12).max(0).mul(step(0.03, r)))).mul(uSno as N).max(krage)
  m.colorNode = mix(mix(gren, mix(stam, vec3(0.045, 0.05, 0.022), smoothstep(0.42, 0.17, fot).mul((uSno as N).mul(-0.6).add(0.85))), smoothstep(0.012, 0.045, r)), color(SNOFARG), s)
  m.roughnessNode = mix(float(0.85), float(0.9), s)
  return m
}

/** Medelljuset i hackyta.webp:s ruta med kala kvistar. */
const KVISTLJUS = 0.083
/** Häckarnas och klotens kärna: täta blad i en yta som speglas var meter, och snö som bygger på höjden. En kal häck är ett grenverk som det går att se igenom, glesast upptill. `frost` = så vita bladspetsarna på sidorna blir i snön, för häckar utan mycket blad framför: de blir annars svarta. */
export function karnmaterial(kvalitet: Kvalitet, frost = 0) {
  const m = new MeshPhysicalNodeMaterial({ metalness: 0, side: DoubleSide }), kK = A('kK'), kF = A('kF'), wp = positionWorld as N, fl = mx_noise_float(wp.mul(2.1) as N) as N, stor = mx_noise_float(wp.mul(0.62) as N) as N, vag = (x: N): N => fract(x.mul(0.5)).mul(2).sub(1).abs()
  // Ytan speglas var meter: två svaga brus drar isär rutnätet utan att töja bladen
  const u = (uv() as N).add(vec2(stor.mul(0.34).add(fl.mul(0.05)), fl.mul(0.06).sub(stor.mul(0.24)))) as N
  // kK: ytan sommar och vinter, skuggan, hur mycket snön lyfter i decimeter
  const kal = varying(step(1.5, kK.y).mul(step(kK.y, 2.5)).mul(uVinter)) as N
  m.positionNode = (positionLocal as N).add(vec3(0, kK.w.mul(kal.mul(-0.05).add(0.1)).mul(uSno as N), 0))
  const nr = varying(mix(kK.x, kK.y, uVinter)) as N, i = floor(nr.add(0.5)) as N, t = vec2(vag(u.x), vag(u.y)).mul(0.98).add(0.01)
  const k = vec2(fract(i.mul(0.5)).add(t.x.mul(0.5)), float(1).sub(floor(i.mul(0.5)).add(1).sub(t.y).div(3))) as N, d = [dFdx(u), dFdy(u)].map((q: N) => q.abs().mul(vec2(0.49, 0.3267))) as N[]
  const bias = kvalitet === 'hog' ? 0.5 : 0.75, f = (texture(textur('vaxter/hackyta.webp', { farg: true }), k) as N).grad(d[0].mul(bias), d[1].mul(bias)) as N, no = (texture(textur('vaxter/hackyta_nor.webp'), k) as N).grad(d[0].mul(bias), d[1].mul(bias)) as N
  const N0 = normalize(normalWorldGeometry) as N, T = normalize(vec3(N0.z, 0, N0.x.negate()).add(vec3(0.001, 0, 0))) as N, B = normalize(N0.cross(T)) as N
  const nW = normalize(N0.add(T.mul(no.x.mul(2).sub(1).mul(0.9))).add(B.mul(no.y.mul(2).sub(1).mul(0.9)))) as N
  m.normalNode = (cameraViewMatrix as N).mul(vec4(nW, 0)).xyz.normalize()
  const ao = varying(kK.z) as N, tj = varying(kK.w) as N, fin = mx_noise_float(wp.mul(26) as N) as N
  const kvist = step(0.5, kK.y).mul(step(kK.y, 2.5)) as N, blad = f.rgb.mul(varying(mix(kF.rgb.mul(2), vinterton(kF.rgb.mul(2), kK.y), kvist))).mul(no.z.mul(no.z).mul(0.85).add(0.36)).mul(ao.mul(0.6).add(0.4)).mul(vec3(0.3, 0.2, 0.24).mul(stor).add(fl.mul(0.16)).add(1)) as N
  // Ovansidan täcks helt, sidorna får bara det som fastnat i kvistarna
  // På kala kvistar ligger snön kvar i fläckar, inte som ett lock
  const flackvis = mix(float(1), smoothstep(-0.12, 0.1, fl.add(stor.mul(0.4)).add(fin.mul(0.12))), kal)
  const lock = smoothstep(0.42, 0.72, N0.y.add(fl.mul(0.22)).add(no.z.sub(0.5).mul(0.35))).max(smoothstep(0.35, 0.75, tj).mul(smoothstep(0.12, 0.4, N0.y))).mul(uSno as N).mul(flackvis) as N
  const s = (frost ? lock.max(smoothstep(0.1, 1, no.z.add(fl.mul(0.25)).add(stor.mul(0.2))).mul(frost).mul(uSno as N)) : lock) as N
  // Grenverkets täckning: nära syns gluggarna mellan kvistarna, på håll bara hur mycket som släpps igenom
  const tackt = mix(float(1), ao.mul(-0.42).add(1).add(f.g.sub(KVISTLJUS).mul(9)).clamp().max(s), kal) as N
  m.colorNode = vec4(mix(blad.mul(mix(1, mix(0.45, 1, float(frontFacing as N)), kal)), color(SNOFARG).mul(fin.mul(0.04).add(0.97)), s), tackt)
  if (kvalitet === 'hog') { m.alphaTest = 0.5; m.alphaTestNode = interleavedGradientNoise((screenCoordinate as N).xy.add((uSkuggbrus as N).mul(5.588238))).mul(0.98).add(0.01) as N } else tackMedProv(m)
  m.aoNode = mix(ao.mul(0.45).add(0.55).mul(no.z.mul(0.4).add(0.6)), float(1), s)
  m.roughnessNode = float(0.88)
  m.specularIntensityNode = mix(no.z.mul(0.35), float(0.5), s)
  return m
}
