/** Materialen för gatans prylar: ett för allt tillverkat, ett för sten, ett för lyktornas ljus på marken och ett för ljuspunkterna. Snön delas med nr 66. */
import { AdditiveBlending, CanvasTexture, CustomBlending, DstColorFactor, LinearFilter, LinearMipmapLinearFilter, MeshBasicNodeMaterial, MeshStandardNodeMaterial, NoColorSpace, OneMinusSrcAlphaFactor, SrcColorFactor, ZeroFactor } from 'three/webgpu'
import { T, brus, markTextur, type Nod } from '../../mark/brus'
import { snomaterial } from '../../mark/sno'
import { SNOFARG, medSno, snomask, uNatt, uSno } from '../../miljo'
import { textur } from '../../texturer'
import { NARA66 as N66 } from '../mark/former'
import { LYKTFARG as VARMT } from '../mark/lyktsken'

/** Skylttexternas rutor i kartan: [u0, v0, u1, v1] och bredd genom höjd. */
export const TEXT = { gatan: { uv: [0, 0.625, 1, 1] as Uv, b: 5.33 }, tavla: { uv: [0, 0.25, 1, 0.625] as Uv, b: 5.33 }, siffra: (n: number) => ({ uv: [n / 10, 0, (n + 1) / 10, 0.25] as Uv, b: 0.8 }) }
export type Uv = [number, number, number, number]
function textkarta() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, W = 1024, H = 512
  c.width = W; c.height = H
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H)
  g.fillStyle = g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
  const rad = (t: string, y0: number, h: number, bredd: number, vikt: number) => { let s = h * 0.72; do { g.font = `${vikt} ${s}px "Helvetica Neue", Arial, "Liberation Sans", sans-serif`; s -= 2 } while (g.measureText(t).width > bredd); g.fillText(t, W / 2, y0 + h / 2 + s * 0.35) }
  rad('Rallarringen', 0, 192, W * 0.86, 600)
  g.lineWidth = 7; g.beginPath(); g.roundRect(9, 9, W - 18, 174, 20); g.stroke()
  rad('Rallarringen 2–6', 192, 192, W * 0.8, 600)
  g.font = '700 118px "Helvetica Neue", Arial, "Liberation Sans", sans-serif'
  for (let n = 0; n < 10; n++) g.fillText(String(n), (n + 0.5) * (W / 10), 384 + 106)
  const t = new CanvasTexture(c)
  t.colorSpace = NoColorSpace; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 8
  return t
}
const kv = (n: Nod): Nod => n.mul(n)
/** Lyktornas ljus på själva prylarna, uträknat i varje hörn av nätet (belys i index.ts). Kvadratroten är lagrad. */
const lyktljus = (farg: Nod): Nod => farg.mul(T.vec3(...VARMT)).mul(kv(T.attribute('ljus', 'float'))).mul(uNatt.mul(0.95))

function pryl(text: CanvasTexture) {
  const m = new MeshStandardNodeMaterial(), F = T.attribute('farg', 'vec4'), D = T.attribute('data', 'vec4'), uv = T.uv(), P = T.positionGeometry, N = T.normalGeometry
  const slag = T.varying(D.z.mul(255 / 16)), ar = (n: number) => T.step(n - 0.5, slag).mul(T.step(slag, n + 0.5)), panel = T.max(ar(10), ar(11)), ton = T.mix(D.w, T.hash(T.floor(uv.x).add(D.w.mul(50)).add(100)), panel), over = F.w.mul(2.55) // meter över marken
  const uv2 = T.vec2(uv.x.mul(T.mix(1, 0.128, panel)), uv.y)
  const fib = brus(uv2.mul(T.vec2(1, 0.07)).add(ton.mul(31)), 0.21), grov = brus(uv2.mul(T.vec2(1, 0.16)).add(ton.mul(17)), 0.9), flack = brus(P.xz.add(P.yy.mul(T.vec2(0.7, 1.1))), 0.62), stort = brus(P.xz.add(P.y.mul(0.6)), 3.7)
  const tra = T.max(ar(1), ar(10)), gra = T.max(ar(2), ar(11)), stal = ar(3), ker = ar(4), bet = ar(5), tyg = ar(6), glas = ar(7), skylt = ar(8), gront = ar(9), lack = ar(0)
  let f: Nod = kv(F.xyz)
  // Målat trä: varje bräda har sin egen ton, fibrerna anas och färgen har torkat sönder i långa stråk
  f = f.mul(T.mix(1, ton.mul(0.12).add(0.93).mul(fib.x.sub(0.5).mul(0.16).add(1)).mul(grov.y.sub(0.5).mul(0.2).add(1)), tra))
  // Grånat trä: tydliga ådror, mörka sprickor och silvergrå stråk
  const spricka = T.smoothstep(0.36, 0.2, fib.z)
  f = f.mul(T.mix(1, ton.mul(0.46).add(0.76).mul(fib.x.sub(0.5).mul(0.85).add(1)).mul(grov.x.sub(0.5).mul(0.7).add(1)).mul(spricka.mul(0.5).oneMinus()), gra))
  f = f.mul(T.mix(1, flack.w.sub(0.5).mul(0.3).add(1), T.max(stal, ker))).mul(T.mix(1, flack.w.mul(0.35).add(fib.y.mul(0.25)).add(0.7), bet)).mul(T.mix(1, flack.w.mul(0.8).add(0.55), gront))
  // Springorna mellan brädorna, lika breda som i geometrin och utjämnade på håll
  const du = T.fwidth(uv.x), kan = T.abs(T.fract(uv.x).sub(0.5)), bredd = 0.03, springa = T.smoothstep(T.float(0.5 - bredd).sub(du), T.float(0.5 - bredd / 2).add(du.mul(0.4)), kan).mul(T.float(bredd * 2.4).div(du.add(bredd * 2.4))).mul(panel).mul(N.y.abs().oneMinus())
  f = f.mul(springa.mul(0.78).oneMinus())
  // Rinnmärken och damm på lackade ytor
  const damm = T.smoothstep(0.42, 0.8, stort.y.mul(0.5).add(flack.x.mul(0.5)))
  f = T.mix(f, T.vec3(0.2, 0.19, 0.165), damm.mul(T.max(lack, stal)).mul(0.13))
  // Stänk och alger nedtill, mest på trä och betong
  const kant = over.add(flack.x.sub(0.5).mul(0.22)), stank = T.smoothstep(0.34, 0.0, kant), porost = T.max(T.max(tra, gra), bet)
  f = T.mix(f, T.vec3(0.075, 0.078, 0.05), stank.mul(T.mix(0.28, 0.52, porost)).mul(glas.oneMinus()))
  f = f.mul(T.mix(T.smoothstep(-0.05, 0.12, over).mul(0.4).add(0.6), 1, T.max(glas, skylt)))
  // Texten: vit eller svart
  f = T.mix(f, T.vec3(D.y.mul(0.8).add(0.015)), T.texture(text, uv).x.mul(skylt))
  m.colorNode = f
  m.roughnessNode = D.x.add(flack.w.sub(0.5).mul(0.16)).add(fib.x.sub(0.5).mul(tra.add(gra)).mul(0.25)).add(stank.mul(0.18)).clamp(0.06, 1)
  m.metalnessNode = D.y.mul(skylt.oneMinus())
  // Fibrerna och kornen bryter glansen
  const l = T.vec2(fib.x.sub(fib.w), fib.y.sub(0.5)).mul(tra.mul(0.12).add(gra.mul(0.42)).add(tyg.mul(0.3))).add(flack.zw.sub(0.5).mul(stal.mul(0.05).add(ker.mul(0.1)).add(bet.mul(0.25)).add(gront.mul(1.2)).add(lack.mul(0.025))))
  m.normalNode = T.transformNormalToView(T.normalize(N.add(T.vec3(l.x.mul(N.x.abs().oneMinus()), l.y, l.x.mul(N.z.abs().oneMinus())))))
  medSno(m, { lutning: [0.75, 0.96], brus: 0.35, styrka: 0.95 })
  m.emissiveNode = kv(F.xyz).mul(glas).mul(13).mul(uNatt).add(lyktljus(m.colorNode as Nod))
  return m
}

/** Sten och betongblock. data: x = hög strävhet, y = 1 för slät puts, z = 1 för huggen betong, w = frö. farg.a = höjden över marken. */
function sten() {
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), F = T.attribute('farg', 'vec4'), D = T.attribute('data', 'vec4'), P = T.positionGeometry, N = T.normalGeometry, over = F.w.mul(2.55), fro = D.w.mul(19)
  const t = markTextur('berg'), w0 = N.abs().pow(4), w = w0.div(w0.x.add(w0.y).add(w0.z)), S = P.div(0.75).add(fro)
  const prov = (tx: Nod) => T.texture(tx, S.zy).mul(w.x).add(T.texture(tx, S.xz).mul(w.y)).add(T.texture(tx, S.xy).mul(w.z))
  const tf = prov(t.f).rgb, tn = prov(t.n), plan = T.vec2(P.x.add(P.z), P.y).mul(w.y.oneMinus()).add(P.xz.mul(w.y)), hn = T.texture(textur('mark/hugget_n.jpg'), plan.div(0.62).add(fro)), prick = brus(P.xz.add(P.y.mul(0.83)).add(fro), 0.31), flack = brus(P.xz.add(P.yy.mul(0.7)), 1.1)
  const ber = tf.sub(0.5).mul(1.25).add(1).max(0.2).mul(prick.w.mul(0.7).add(0.62)).mul(prick.z.mul(0.3).add(0.85)), hug = T.smoothstep(0.2, 0.75, hn.z).mul(0.45).add(0.68).mul(prick.w.mul(0.34).add(0.83)).mul(tf.g.sub(0.5).mul(0.5).add(1)), puts = flack.y.mul(0.16).add(prick.w.mul(0.08)).add(0.88)
  const upptill = T.smoothstep(0.1, 0.8, N.y), lav = flack.z.mul(0.55).add(flack.x.mul(0.5)), rav = D.y.oneMinus()
  let f: Nod = kv(F.xyz).mul(T.mix(T.mix(ber, hug, D.z), T.vec3(puts), D.y))
  f = T.mix(f, T.vec3(0.07, 0.076, 0.04), T.smoothstep(0.16, -0.02, over.add(flack.x.sub(0.5).mul(0.16))).mul(T.mix(0.62, 0.4, D.y))) //  fukt och mossa mot jorden
  f = T.mix(f, T.vec3(0.3, 0.31, 0.26), T.smoothstep(0.68, 0.76, lav).mul(upptill).mul(0.36).mul(rav)) //  ljus lav
  f = T.mix(f, T.vec3(0.035, 0.036, 0.03), T.smoothstep(0.43, 0.33, lav.add(prick.x.sub(0.5).mul(0.12))).mul(upptill).mul(0.5).mul(rav)) // mörk lav
  m.colorNode = f.mul(T.smoothstep(-0.06, 0.07, over).mul(0.45).add(0.55))
  m.roughnessNode = T.float(0.9)
  const l = T.mix(tn.xy.mul(2).sub(1).mul(0.6), hn.xy.mul(2).sub(1).mul(0.7), D.z).mul(D.y.mul(0.85).oneMinus())
  m.normalNode = T.transformNormalToView(T.normalize(N.add(T.vec3(l.x.mul(w.x.oneMinus()), l.y.mul(0.5).mul(w.y.oneMinus()), l.y.mul(w.y).add(l.x.mul(w.x)))).add(prick.xyz.sub(0.5).mul(0.2).mul(rav))))
  const sn = snomask({ lutning: [0.45, 0.85], brus: 0.3 }) as Nod
  m.colorNode = T.mix(m.colorNode as Nod, T.color(SNOFARG), sn)
  m.roughnessNode = T.mix(m.roughnessNode as Nod, 0.85, sn)
  m.emissiveNode = lyktljus(m.colorNode as Nod)
  return m
}

/** Snö som sjunker ihop när uSno går mot 0. */
function sno() {
  const m = snomaterial(), P = T.positionGeometry
  m.positionNode = T.vec3(P.x, T.mix(T.attribute('bas', 'float'), P.y, T.smoothstep(0, 1, uSno)), P.z)
  m.emissiveNode = (m.emissiveNode as Nod).add(lyktljus(T.color(SNOFARG)))
  return m
}

/**
 * Lyktornas ljus på den färdiga marken runt nr 66 (ram = läget i husramen och hur högt snön ligger). Pölen gör det som redan är ritat ljusare i stället för att lägga på en färg, så att asfalt, gräs och snö behåller sin yta.
 * Den ligger på markens form men dras fram mot kameran, längs samma siktlinje, så att snövallar och kantstenar inte skär av den. Prylarna ritas efter
 * pölen och har eget ljus. Annars skulle de få en lysande rand nedtill.
 */
function pol() {
  const m = new MeshBasicNodeMaterial({ depthWrite: false, fog: false }), s = T.varying(T.attribute('sken', 'vec3')), h = T.varying(T.attribute('ram', 'vec3')), v = T.cameraViewMatrix.mul(T.vec4(T.positionGeometry.add(T.vec3(0, T.attribute('ram', 'vec3').z.mul(uSno), 0)), 1)), l = T.length(v.xyz)
  const inne = T.min(T.min(h.x.sub(N66.x0), T.float(N66.x1).sub(h.x)), T.min(h.y.sub(N66.z0), T.float(N66.z1).sub(h.y)))
  m.maskNode = inne.greaterThan(0)
  m.blending = CustomBlending; m.blendSrc = DstColorFactor; m.blendDst = OneMinusSrcAlphaFactor
  m.vertexNode = T.cameraProjectionMatrix.mul(T.vec4(v.xyz.mul(T.float(1).sub(T.min(l.mul(0.1), 1.6).div(l.max(0.2)).min(0.5))), 1))
  // Armaturen lyser brett: jämnt ljus närmast under och ett långt mjukt avtagande utåt
  const r2 = s.xy.dot(s.xy), k = T.float(1).sub(r2).max(0)
  // Tonas ut mot kanten: där tar markens eget lyktljus vid, och några centimeters höjdskillnad får inte ge en ljus rand
  m.colorNode = T.vec3(...VARMT).mul(k.mul(k).div(r2.mul(3.2).add(1))).mul(s.z).mul(uNatt).mul(T.smoothstep(0, 0.35, inne))
  m.opacityNode = T.float(0)
  return m
}

/** Mjuk mörk fläck där en sak står på marken, i alla väder. Den ritas efter marken men före prylarna. sken = läget från mitten mätt i skuggans egen bredd, matt = halva storleken på samma sätt. */
function fot() {
  const m = new MeshBasicNodeMaterial({ depthWrite: false, fog: false }), s = T.varying(T.attribute('sken', 'vec3')), h = T.varying(T.attribute('matt', 'vec2')), v = T.cameraViewMatrix.mul(T.vec4(T.positionGeometry, 1)), l = T.length(v.xyz)
  m.blending = CustomBlending; m.blendSrc = ZeroFactor; m.blendDst = SrcColorFactor
  m.vertexNode = T.cameraProjectionMatrix.mul(T.vec4(v.xyz.mul(T.float(1).sub(T.min(l.mul(0.08), 0.8).div(l.max(0.2)))), 1))
  const k = T.length(T.max(s.xy.abs().sub(h), 0)).oneMinus().max(0), glesare = T.smoothstep(90, 35, T.varying(l))
  m.colorNode = T.vec3(T.float(1).sub(k.mul(k).mul(s.z).mul(glesare).mul(T.mix(1, 0.22, T.smoothstep(0, 0.4, uSno)))))
  return m
}

/** Skensprajten: ljuspunkten syns på långt håll och får en svag gloria på nära. data = hörn och radie. */
function sprajt() {
  const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false }), d = T.attribute('sken', 'vec3'), p = T.positionGeometry, avst = T.length(p.sub(T.cameraPosition)), r = T.max(d.z, avst.mul(0.0011)), C = T.cameraWorldMatrix
  m.positionNode = p.add(C.mul(T.vec4(d.x.mul(r).mul(8), d.y.mul(r).mul(8), r.mul(3), 0)).xyz)
  const q = T.varying(d.xy), a = q.dot(q), svag = T.varying(kv(d.z.div(r))), kant = a.oneMinus().max(0)
  m.colorNode = T.vec3(1, 0.7, 0.42).mul(T.exp(a.mul(-70)).mul(3.2).add(T.exp(a.mul(-9)).mul(0.1))).mul(kant).mul(svag).mul(uNatt)
  return m
}

export function skapaMaterial() {
  const text = textkarta(), ut = { pryl: pryl(text), sten: sten(), sno: sno(), pol: pol(), fot: fot(), sprajt: sprajt() }
  return { ...ut, kasta() { for (const m of Object.values(ut)) m.dispose(); text.dispose() } }
}
