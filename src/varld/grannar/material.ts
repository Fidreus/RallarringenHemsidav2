// Grannhusens material. Panel, taktegel och rum räknas fram i små texturer och i skuggningen, så att husen klarar sig med få trianglar.
import { AdditiveBlending, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshBasicNodeMaterial, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType, type Node, type Texture } from 'three/webgpu'
import * as T from 'three/tsl'
import { pudrat } from '../hus/material'
import { kupa, PANNA } from '../hus/pannor'
import { medSno, nattbild, SNOFARG, uNatt } from '../miljo'
import { speglingsnod } from '../oppningar/material'
import { byggPanorama, panoramasteg } from '../oppningar/spegling'
import { slump } from '../slump'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Nod = any
/** 1 i julläget: slingor, stjärnor och ljusstakar. */
export const uJul = T.uniform(0)

function bild(b: number, h: number, f: (x: number, y: number, ut: number[]) => void): DataTexture {
  const data = new Uint8Array(b * h * 4), ut = [0, 0, 0, 0]
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) {
    f(x, y, ut)
    for (let k = 0; k < 4; k++) data[(y * b + x) * 4 + k] = Math.round(Math.min(1, Math.max(0, ut[k])) * 255)
  }
  const t = new DataTexture(data, b, h, RGBAFormat, UnsignedByteType)
  t.colorSpace = NoColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

const PANEL = { b: 1.2, h: 3.6 }
/** Lockpanel: åtta brädor. r = normalens lutning i sidled, g = brädans ton, b = ljus i vinklarna, a = ådring. */
function panelbild() {
  const r = slump(311), ton = Array.from({ length: 8 }, () => r()), fas = Array.from({ length: 16 }, () => r() * 9)
  return bild(256, 128, (x, y, ut) => {
    const u = ((x + 0.5) / 256) * PANEL.b, k = Math.floor(u / 0.15 + 0.5) % 8, a = u - Math.round(u / 0.15) * 0.15, d = Math.abs(a), lakt = d < 0.0225, v = (y / 128) * Math.PI * 2
    const kant = Math.max(0, 1 - Math.abs(d - 0.0225) / 0.0052), skugga = lakt ? 0 : Math.exp(-(d - 0.0225) / 0.011)
    ut[0] = 0.5 + 0.5 * Math.sign(a) * kant * 0.85
    ut[1] = lakt ? 0.56 : 0.3 + 0.4 * ton[(Math.floor(u / 0.15) + 8) % 8]
    ut[2] = 1 - skugga * 0.62 - (lakt ? 0 : 0.03)
    ut[3] = 0.5 + 0.18 * Math.sin(v + u * 90 + fas[k]) + 0.16 * Math.sin(v * 3 + u * 260 + fas[k + 8]) + (r() - 0.5) * 0.3
  })
}

const TEGEL = { b: PANNA.bredd * 8, h: PANNA.langd * 8 }
/** Åtta gånger åtta pannor ur samma profil som nr 66 har. rg = normal, b = ljus, a = pannans ton. */
function tegelbild(px: number) {
  const r = slump(47), n = 64, ton = Array.from({ length: n }, () => r()), glid = Array.from({ length: n }, () => (r() - 0.5) * 0.016), rull = Array.from({ length: n }, () => (r() - 0.5) * 0.05)
  return bild(px, px, (x, y, ut) => {
    const u = ((x + 0.5) / px) * TEGEL.b, v = ((y + 0.5) / px) * TEGEL.h, kol = Math.floor(u / PANNA.bredd) % 8, a = u - kol * PANNA.bredd, h = kupa(a)
    // Framkanten ser vågig ut eftersom kuporna är högre än rännorna
    const vag = (h + 0.022) * 0.55, id0 = kol, vv = v + vag, rad = Math.floor((vv + glid[id0]) / PANNA.langd), id = ((rad + 8) % 8) * 8 + kol, bak = (vv + glid[id0]) / PANNA.langd - rad
    const dh = (kupa(Math.min(0.2999, a + 0.001)) - kupa(Math.max(0, a - 0.001))) / 0.002, lapp = Math.max(0, 1 - bak / 0.055), under = Math.max(0, (bak - 0.86) / 0.14), ranna = 1 - (h + 0.022) / PANNA.kupa
    ut[0] = 0.5 - 0.42 * Math.max(-1, Math.min(1, dh * 0.62)) + rull[id]
    ut[1] = 0.5 - 0.5 * lapp * 0.75 + 0.03
    ut[2] = (1 - 0.72 * under ** 0.7) * (1 - 0.5 * ranna ** 1.6) * (a < 0.008 || a > 0.292 ? 0.7 : 1) * (1 - 0.35 * lapp)
    ut[3] = 0.25 + 0.5 * ton[id] + (r() - 0.5) * 0.12
  })
}

/** 1 under lo, 0 över hi. */
const avtar = (hi: number | Nod, lo: number | Nod, x: Nod): Nod => (T.smoothstep(lo, hi, x) as Nod).oneMinus()
/** Kvadrat. pow av negativa tal är odefinierat och blir NaN på en del grafikkort. */
const kv = (x: Nod): Nod => x.mul(x)
const farg = () => T.attribute('farg', 'vec4') as Nod, data = () => T.attribute('data', 'vec4') as Nod
const brus = (p: Nod): Nod => T.mx_noise_float(p)

export interface GrannMaterial { vagg: MeshStandardNodeMaterial; tak: MeshStandardNodeMaterial; glas: MeshPhysicalNodeMaterial; lampa: MeshBasicNodeMaterial; sken: MeshBasicNodeMaterial; spegel: { value: Texture }; kasta(): void }

/** Väggar, lister, plåt. data = panel (1 = stående, 0,5 = liggande), höjd över mark / 8 m, omgivningsljus, råhet. */
function vagg(tx: Texture, fin: boolean) {
  const m = new MeshStandardNodeMaterial(), d = data(), p = T.positionWorld as Nod, N = T.normalGeometry as Nod, f = farg(), t = T.texture(tx, (T.uv() as Nod).div(T.vec2(PANEL.b, PANEL.h))) as Nod
  const pa = T.step(0.25, d.x) as Nod, langs = T.select(d.x.greaterThan(0.75), T.normalize(T.cross(T.vec3(0, 1, 0), N).add(T.vec3(1e-5, 0, 0))), T.vec3(0, 1, 0)) as Nod
  // Väderbiten färg: stora fläckar, rinnstråk nedåt och jordstänk längst ner
  const stort = brus(p.mul(0.45)), strak = fin ? brus(T.vec3(p.x.mul(5.5), p.y.mul(0.32), p.z.mul(5.5))) : T.float(0)
  const smuts = avtar(0.6, 0.05, d.y.mul(8).add(fin ? brus(p.mul(3)).mul(0.2) : 0)).mul(0.34) as Nod
  const c = f.rgb.mul(f.rgb).mul(T.mix(1, t.g.sub(0.5).mul(0.42).add(1).mul(t.a.sub(0.5).mul(0.16).add(1)).mul(t.b.mul(0.42).add(0.58)), pa)).mul(stort.mul(0.07).add(strak.mul(0.07)).add(1)) as Nod
  const grott = T.smoothstep(0.05, 0.75, strak.mul(0.7).add(stort.mul(0.5)).add(d.z.oneMinus().mul(0.35))).mul(pa).mul(0.13) as Nod
  m.colorNode = T.mix(c, c.mul(T.vec3(0.56, 0.55, 0.45)), smuts.add(grott)) as Nod
  m.roughnessNode = d.w.add(smuts.mul(0.3)) as Nod
  m.aoNode = d.z.mul(T.mix(1, t.b, pa)) as Nod
  m.normalNode = T.transformNormalToView(T.normalize(N.add(langs.mul(t.r.mul(2).sub(1).mul(pa).mul(1.5))))) as Nod
  return medSno(m, { lutning: [0.5, 0.85], brus: 0.5, styrka: 0.95 })
}

/** Tegeltak. data = tegelmönster på/av, påväxt, omgivningsljus, råhet. */
function tak(tx: Texture, fin: boolean) {
  const m = new MeshStandardNodeMaterial(), d = data(), p = T.positionWorld as Nod, N = T.normalGeometry as Nod, f = farg(), q = (T.uv() as Nod).div(T.vec2(TEGEL.b, TEGEL.h)), t = T.texture(tx, q) as Nod
  const pa = d.x, U = T.normalize(T.cross(T.vec3(0, 1, 0), N).add(T.vec3(1e-5, 0, 0))) as Nod, V = T.cross(N, U) as Nod
  // Tonen per panna upprepas annars var tredje meter: byt plats på pannorna med ett grovt slumptal per ruta
  const ruta = T.floor(q.mul(8)) as Nod, egen = T.hash(ruta.x.add(ruta.y.mul(57)).add(4000)).sub(0.5) as Nod, nara = avtar(0.9, 0.25, T.fwidth(q).mul(8).length()) as Nod
  const stort = brus(p.mul(0.45)), litet = fin ? brus(p.mul(4)) : T.float(0), strak = fin ? brus(T.vec3(T.uv().x.mul(11) as Nod, T.uv().y.mul(0.7) as Nod, 3)) : T.float(0)
  const ton = t.a.sub(0.5).mul(0.42).add(egen.mul(0.16).mul(nara)).mul(pa).add(stort.mul(0.12)).add(litet.mul(0.05)).add(strak.mul(0.07)).add(1) as Nod
  const c = f.rgb.mul(f.rgb).mul(ton) as Nod
  // Påväxt: gråbrunt i stråk, mest upptill
  const lav = T.smoothstep(0.25, 0.9, stort.mul(0.6).add(litet.mul(0.45)).add(strak.mul(0.3)).add(d.y)).mul(0.55) as Nod
  m.colorNode = T.mix(c, T.vec3(0.24, 0.19, 0.155), lav).mul(T.mix(T.vec3(1), T.mix(T.vec3(0.34, 0.2, 0.17), T.vec3(1), t.b), pa)) as Nod
  m.aoNode = d.z.mul(T.mix(1, t.b, pa)) as Nod
  const n = t.rg.mul(2).sub(1).mul(pa) as Nod
  m.normalNode = T.transformNormalToView(T.normalize(N.add(U.mul(n.x)).add(V.mul(n.y)))) as Nod
  const vit = pudrat(T.normalWorldGeometry.y as Nod, litet) as Nod
  m.colorNode = T.mix(m.colorNode as Nod, T.color(SNOFARG), vit) as Nod
  m.roughnessNode = T.mix(d.w, 0.85, vit) as Nod
  return m
}

/**
 * Fönster som är täta ytor: rummet innanför räknas fram per bildpunkt (strålen följs in i en låda), och glaset speglar himmel och gata.
 * uv = meter från fönstrets nedre vänstra hörn. data = bredd, höjd, slump 0..1, slag (0 = rum, 1 = ljusstake, 2 = stjärna, 3 = mjölkglas, 4 = mörkt).
 * farg = ljusstyrka, gardin 0..1, rutans egen slump.
 */
function glas(spegel: Nod, fin: boolean) {
  const F0 = 0.096, m = new MeshPhysicalNodeMaterial({ color: 0x000000, roughness: 0.03, ior: (1 + Math.sqrt(F0)) / (1 - Math.sqrt(F0)) })
  const N = T.normalGeometry as Nod, f = farg(), d = data(), w = d.x, h = d.y, fro = d.z, slag = d.w, p = T.uv() as Nod, uppat = T.vec3(0, 1, 0), hog = T.normalize(T.cross(uppat, N).add(T.vec3(1e-5, 0, 0))) as Nod
  const sl = (k: number) => T.fract(T.sin(fro.mul(91.7 + k * 37.3).add(k * 1.7)).mul(4375.85)) as Nod
  const k = T.normalize((T.positionWorld as Nod).sub(T.cameraPosition)) as Nod, dn = T.max(k.dot(N).negate(), 0.03) as Nod
  const sx = k.dot(hog).div(dn).toVar() as Nod, sy = k.y.div(dn).toVar() as Nod // förflyttning per meter inåt
  const djup = sl(1).mul(1.8).add(2.6).toVar() as Nod, x0 = sl(2).mul(-1.4).sub(0.35) as Nod, x1 = w.add(sl(3).mul(1.4)).add(0.35) as Nod, golv = T.float(-0.85), tak_ = T.max(h.add(0.25), 1.5) as Nod
  const tx = T.select(sx.greaterThan(0), x1.sub(p.x), x0.sub(p.x)).div(sx.add(T.select(sx.greaterThan(0), 1e-4, -1e-4))) as Nod
  const ty = T.select(sy.greaterThan(0), tak_.sub(p.y), golv.sub(p.y)).div(sy.add(T.select(sy.greaterThan(0), 1e-4, -1e-4))) as Nod
  const t = T.min(T.min(tx, ty), djup).toVar() as Nod, hx = p.x.add(sx.mul(t)).toVar() as Nod, hy = p.y.add(sy.mul(t)).toVar() as Nod
  // Väggar i dova färger, golv av trä, vitt tak
  const vaggf = T.mix(T.mix(T.vec3(0.62, 0.57, 0.48), T.vec3(0.4, 0.44, 0.42), T.step(0.62, sl(4))), T.vec3(0.55, 0.36, 0.22), T.step(0.86, sl(5))) as Nod
  const pabak = T.step(djup.sub(0.01), t) as Nod, uppe = T.step(ty.sub(0.001), t).mul(pabak.oneMinus()) as Nod
  let yta = T.mix(vaggf.mul(pabak.mul(0.25).add(0.75)), T.select(sy.greaterThan(0), T.vec3(0.7, 0.69, 0.66), T.vec3(0.24, 0.13, 0.065)), uppe) as Nod
  // På bakväggen: hylla eller tavla
  const mx = T.mix(x0, x1, sl(6).mul(0.5).add(0.25)) as Nod, hylla = T.step(T.abs(hx.sub(mx)), sl(7).mul(0.4).add(0.35)).mul(T.step(hy, sl(8).mul(1.2).add(0.1))).mul(pabak) as Nod
  yta = T.mix(yta, T.mix(T.vec3(0.05, 0.035, 0.03), T.vec3(0.5, 0.47, 0.42), T.step(0.5, sl(9))).mul(T.step(0.12, T.fract(hy.mul(2.9))).mul(0.5).add(0.5)), hylla)
  const lx = T.mix(x0, x1, 0.5) as Nod, ly = tak_.sub(0.55) as Nod, lz = djup.mul(0.42) as Nod
  const r2 = kv(hx.sub(lx)).add(kv(hy.sub(ly))).add(kv(t.sub(lz))) as Nod
  let ljus = T.float(1.15).div(r2.add(0.55)).add(0.2) as Nod
  // Lampan: strålens närmaste avstånd till den
  const lt = T.clamp(lx.sub(p.x).mul(sx).add(ly.sub(p.y).mul(sy)).add(lz).div(sx.mul(sx).add(sy.mul(sy)).add(1)), 0, t) as Nod
  const ld = kv(p.x.add(sx.mul(lt)).sub(lx)).add(kv(p.y.add(sy.mul(lt)).sub(ly))).add(kv(lt.sub(lz))).sqrt() as Nod
  const lampa = avtar(0.15, 0.11, ld).mul(2.6).add(T.exp(ld.mul(-5)).mul(0.35)) as Nod
  // Bord och soffa halvvägs in
  const mz = djup.mul(0.55) as Nod, bx = p.x.add(sx.mul(mz)) as Nod, by = p.y.add(sy.mul(mz)) as Nod
  const mobel = T.step(mz, t).mul(T.step(by, (T.sin(bx.mul(3).add(sl(10).mul(9))) as Nod).mul(0.1).sub(0.05))).mul(T.step(T.abs(bx.sub(T.mix(x0, x1, sl(11)))), 0.95)) as Nod
  yta = T.mix(yta, T.mix(T.vec3(0.07, 0.075, 0.09), T.vec3(0.32, 0.22, 0.13), sl(12)), mobel)
  ljus = T.mix(ljus, 0.55, mobel) as Nod
  const varm = T.mix(T.vec3(1, 0.62, 0.29), T.vec3(1, 0.76, 0.5), sl(13)) as Nod, kvall = f.r.mul(uNatt) as Nod
  let inne = yta.mul(ljus).mul(varm).add(varm.mul(lampa)).mul(kvall.mul(1.7)).add(yta.mul(T.exp(t.mul(-0.55))).mul(T.mix(0.17, 0.012, uNatt))) as Nod
  // Gardiner strax innanför glaset: sidolängder i veck, ibland en kappa upptill
  const g = (z: number) => T.vec2(p.x.add(sx.mul(z)), p.y.add(sy.mul(z))) as Nod
  const c = g(0.07), bred = f.g.mul(0.3).mul(T.min(w, 1.6)) as Nod, kantx = T.min(c.x, w.sub(c.x)) as Nod, vad = T.sin(c.x.mul(74).add(T.sin(c.x.mul(21)).mul(1.4))).mul(0.5).add(0.5) as Nod
  const kappa = T.step(0.72, sl(14)).mul(T.step(h.sub(0.3).sub(T.cos(c.x.sub(w.mul(0.5)).mul(7)).mul(0.03)), c.y)) as Nod
  const tyg = T.max(avtar(0.012, -0.012, kantx.sub(bred.add(vad.mul(0.012)))).mul(T.step(0.05, f.g)), kappa).mul(0.94) as Nod
  const tygf = T.mix(T.vec3(0.6, 0.58, 0.54), T.mix(T.vec3(0.4, 0.42, 0.44), T.vec3(0.5, 0.36, 0.27), sl(15)), T.step(0.6, sl(16))) as Nod
  inne = T.mix(inne, tygf.mul(vad.mul(0.45).add(0.55)).mul(varm.mul(kvall).mul(0.75).add(T.mix(0.2, 0.014, uNatt))), tyg)
  if (fin) {
    // Krukväxt på bänken
    const b = g(0.16), kx = w.mul(sl(17).mul(0.6).add(0.2)) as Nod, bl = T.length(b.sub(T.vec2(kx, 0.27)).div(T.vec2(0.13, 0.17))).add(brus(T.vec3(b.x.mul(22), b.y.mul(22), fro.mul(50))).mul(0.55)) as Nod, finns = T.step(0.45, sl(18)) as Nod
    inne = T.mix(inne, T.vec3(0.018, 0.034, 0.012).mul(T.mix(1, 0.15, uNatt)).add(varm.mul(kvall).mul(T.vec3(0.05, 0.08, 0.02))), avtar(1.02, 0.9, bl).mul(finns))
    inne = T.mix(inne, tygf.mul(varm.mul(kvall).mul(0.35).add(T.mix(0.16, 0.01, uNatt))), T.step(T.abs(b.x.sub(kx)), 0.065).mul(T.step(b.y, 0.15)).mul(finns))
  }
  // Ljusstake: sju ljus i vinkel. Punkterna breds ut på avstånd men behåller sin ljusmängd.
  const j = g(0.12), punkt = T.max(T.fwidth(j).length(), 0.004) as Nod, dx = j.x.sub(w.mul(0.5)) as Nod, nr = T.clamp(T.floor(dx.div(0.07).add(0.5)), -3, 3) as Nod
  const lagaY = T.float(0.31).sub(T.abs(nr).mul(0.046)) as Nod, ax = dx.sub(nr.mul(0.07)) as Nod, sig = T.max(0.011, punkt.mul(0.8)) as Nod, a2 = kv(ax).add(kv(j.y.sub(lagaY))) as Nod
  const laga = T.exp(a2.div(sig.mul(sig)).negate()).mul(T.float(0.011 * 0.011 * 26).div(sig.mul(sig)).min(9)).add(T.exp(a2.negate().mul(260)).mul(0.5)) as Nod
  const mjuk = T.max(punkt, 0.003) as Nod, stav = avtar(mjuk, 0, T.abs(ax).sub(0.007)).mul(avtar(mjuk, 0, j.y.sub(lagaY))).mul(T.step(lagaY.sub(0.07), j.y)) as Nod
  const arm = avtar(mjuk, 0, T.abs(j.y.sub(T.float(0.235).sub(T.abs(dx).mul(0.66)))).sub(0.01)).mul(T.step(T.abs(dx), 0.23)) as Nod, fot = T.step(T.abs(dx), T.select(j.y.lessThan(0.03), 0.1, 0.012)).mul(T.step(j.y, 0.23)) as Nod
  const stake = T.step(0.5, slag).mul(T.step(slag, 1.5)).mul(uJul) as Nod
  inne = T.mix(inne, T.vec3(0.5, 0.36, 0.2).mul(0.5), T.max(arm, fot).mul(stake)).add(T.vec3(1, 0.86, 0.6).mul(stav.mul(0.8)).add(T.vec3(1, 0.66, 0.32).mul(laga)).mul(stake))
  // Adventsstjärna av papper: sju spetsar, mörkare längs vecken
  const st = g(0.14).sub(T.vec2(w.mul(0.5), h.sub(0.36))) as Nod, rad = T.length(st) as Nod, vk = T.atan(st.x, st.y).div(Math.PI * 2).mul(7) as Nod, del = T.abs(T.fract(vk.add(0.5)).sub(0.5)).mul(2) as Nod
  const kant = T.float(0.27).div(del.mul(2.1).add(1)) as Nod, form = avtar(mjuk, T.negate(mjuk), rad.sub(kant)) as Nod, stj = T.step(1.5, slag).mul(T.step(slag, 2.5)).mul(uJul) as Nod
  const papper = T.mix(T.vec3(1, 0.4, 0.12), T.vec3(1, 0.62, 0.3), T.step(0.5, sl(19))) as Nod
  inne = T.mix(inne, papper.mul(T.float(1.1).div(rad.mul(9).add(0.45))).mul(T.fract(vk.add(0.5)).sub(0.5).sign().mul(0.14).add(1)).mul(1.5), form.mul(stj)).add(papper.mul(T.exp(rad.mul(-9)).mul(0.22)).mul(stj))
  // Mjölkglas och mörka rutor
  inne = T.mix(inne, T.vec3(0.3, 0.33, 0.36).mul(T.mix(0.5, 0.03, uNatt)).add(varm.mul(kvall).mul(0.5)), T.step(2.5, slag).mul(T.step(slag, 3.5)))
  inne = T.mix(inne, T.vec3(0.02, 0.022, 0.026).mul(uNatt.oneMinus()), T.step(3.5, slag))
  // Varje ruta lutar lite olika, så att spegelbilden bryts mellan bågarna
  m.normalNode = T.transformNormalToView(T.normalize(N.add(hog.mul(f.b.sub(0.5).mul(0.011))).add(uppat.mul(T.fract(f.b.mul(17)).sub(0.5).mul(0.009))))) as Nod
  const fr = (T.dot(T.normalView, T.positionViewDirection) as Nod).abs().oneMinus().max(0).pow(5).mul(1 - F0).add(F0) as Nod
  m.specularColorNode = T.vec3(spegel.a.oneMinus()) as Nod
  m.emissiveNode = inne.mul(fr.oneMinus()).add(nattbild(spegel.rgb.mul(spegel.rgb) as never).mul(spegel.a).mul(fr)) as Nod
  return m
}

/** Små ljuspunkter som alltid är vända mot kameran och aldrig blir mindre än en bildpunkt. data = hörn, radie, 1 = bara jul. */
function lampa() {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false }), d = data(), p = T.positionGeometry as Nod
  const avst = T.length(p.sub(T.cameraPosition)) as Nod, r = T.max(d.z, avst.mul(0.0011)) as Nod, C = T.cameraWorldMatrix as Nod, dampa = T.varying(kv(d.z.div(r))) as Nod
  m.positionNode = p.add(C.mul(T.vec4(d.x.mul(r).mul(4), d.y.mul(r).mul(4), r.mul(1.5), 0)).xyz) as Nod
  const q = T.varying(d.xy) as Nod, a = q.dot(q).mul(16) as Nod, f = farg()
  m.colorNode = f.rgb.mul(f.rgb).mul(T.exp(a.mul(-1.3)).mul(13).add(T.exp(a.mul(-0.33)).mul(0.5))).mul(avtar(16, 9, a)).mul(dampa).mul(uNatt).mul(T.mix(1, uJul, T.varying(d.w))) as Nod
  return m
}

/** Lampors och fönsters sken på vägg och mark: mjuka fläckar som läggs på. uv = -1..1, data.x = 1 om det bara gäller jul, data.y = 1 för dem på marken: de dras lite mot kameran, annars skär snön av dem i en rak kant. De på väggen ligger still, annars bleks husnumren framför dem. */
function sken() {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false }), f = farg(), q = T.uv() as Nod
  const a = T.max(q.dot(q).oneMinus(), 0) as Nod, p = T.positionGeometry as Nod, dit = T.cameraPosition.sub(p) as Nod, langt = dit.length() as Nod
  m.positionNode = p.add(dit.div(langt).mul(langt.sub(1.5).max(0).mul(0.08).min(0.45)).mul(data().y)) as Nod
  m.colorNode = f.rgb.mul(f.rgb).mul(a.mul(a).mul(a.mul(0.6).add(0.4))).mul(uNatt).mul(T.mix(1, uJul, data().x)) as Nod
  return m
}

function skapaMaterial(panorama: Texture, fin: boolean): GrannMaterial {
  const p = panelbild(), t = tegelbild(fin ? 512 : 256), spegel = speglingsnod(panorama) as unknown as Node<'vec4'> & { value: Texture }
  const ut = { vagg: vagg(p, fin), tak: tak(t, fin), glas: glas(spegel, fin), lampa: lampa(), sken: sken() }
  return { ...ut, spegel, kasta() { p.dispose(); t.dispose(); Object.values(ut).forEach((m) => m.dispose()) } }
}

// --- Lånet: grannarna intill, gata/husA och gata/husB delar material, taktegel och spegelbild ---
export interface Grannlan { mat: GrannMaterial; /** Speglingen i glaset byts mellan dag och kväll. Den andra bilden räknas fram lite i taget. */ uppdatera(tid: number): void; kasta(): void }
async function byggLan(fin: boolean): Promise<Grannlan> {
  const nu = () => (uNatt.value > 0.5 ? 1 : 0), bredd = fin ? 512 : 256, bilder: Texture[] = [], paus = () => new Promise<void>((r) => setTimeout(r))
  await paus()
  bilder[nu()] = byggPanorama(nu() === 1, bredd)
  await paus()
  const mat = skapaMaterial(bilder[nu()], fin)
  let pagar: ReturnType<typeof panoramasteg> | undefined, senast = -1
  return {
    mat,
    uppdatera(tid) {
      if (tid === senast) return // någon av de andra har redan gjort det i den här bilden
      senast = tid
      const n = nu(), annat = bilder[n] ? 1 - n : n
      if (bilder[n]) mat.spegel.value = bilder[n]
      if (!bilder[annat]) { pagar ??= panoramasteg(annat === 1, bredd); const s = pagar.next(); if (s.done) { bilder[annat] = s.value; pagar = undefined } }
    },
    kasta() { mat.kasta(); bilder.forEach((t) => t.dispose()) }
  }
}
const lan = new Map<boolean, { antal: number; klart: Promise<Grannlan> }>()
export function lanaGrannmaterial(fin: boolean) {
  const l = lan.get(fin) ?? { antal: 0, klart: byggLan(fin) }
  l.antal++; lan.set(fin, l)
  return l.klart
}
export function lamnaGrannmaterial(fin: boolean) {
  const l = lan.get(fin)
  if (!l || --l.antal > 0) return
  lan.delete(fin); void l.klart.then((q) => q.kasta())
}
