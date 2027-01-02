/**
 * Markens tre material: gatan, det stenlagda och det gröna. Kulörer, texturer och brus är desamma som i mark/ytor.ts och mark/sten.ts och räknas i samma ram,
 * så att ytan fortsätter över kanten till den färdiga marken runt nr 66. Vilken yta som gäller avgörs per bildpunkt ur avståndsfälten (former.ts).
 */
import {
  ClampToEdgeWrapping, Color, DataArrayTexture, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, NearestFilter, RGBAFormat, UnsignedByteType, Vector2, type Texture
} from 'three/webgpu'
import { T, brus, lut, markTextur, type Nod } from '../../mark/brus'
import { armering, GRASTON } from '../../mark/ytor'
import { utanLampskugga } from '../../ljus/lampskugga'
import { textur } from '../../texturer'
import type { Kvalitet } from '../../typer'
import { iRam, LOST, type Hal, type Karta } from './former'
import { stenmonster } from './monster'
import { medLyktsken } from './lyktsken'
import { laggSno, snolager } from './sno'

export interface Kartnoder { hal: Karta['hal']; a(p: Nod): Nod; b(p: Nod): Nod; id(p: Nod): Nod; /** Rad 0 och 1: det stenlagda, rad 2: grus och rabatter. */ bit(id: Nod, rad: number): Nod; gata(p: Nod): Nod; /** 0..1 där skogen är så tät att marken är mörk. */ skugga(p: Nod): Nod; sten: Texture; stensida: number; texturer: Texture[] }

const bildtextur = (d: Uint8Array, b: number, h: number, slag: 'mjuk' | 'fin' | 'exakt') => {
  const t = new DataTexture(d as never, b, h, RGBAFormat, UnsignedByteType)
  t.wrapS = t.wrapT = ClampToEdgeWrapping
  t.magFilter = slag === 'exakt' ? NearestFilter : LinearFilter
  t.minFilter = slag === 'exakt' ? NearestFilter : slag === 'fin' ? LinearMipmapLinearFilter : LinearFilter
  t.generateMipmaps = slag === 'fin'
  if (slag === 'fin') t.anisotropy = 8
  t.needsUpdate = true
  return t
}
/** De två avståndskartorna som skikt i en och samma textur: ett grafikkort tillåter bara 16 texturer per shader, och markens material behöver många. */
function skikt(a: Uint8Array, c: Uint8Array, b: number, h: number) {
  const d = new Uint8Array(a.length * 2)
  d.set(a); d.set(c, a.length)
  const t = new DataArrayTexture(d, b, h, 2)
  t.format = RGBAFormat; t.type = UnsignedByteType
  t.wrapS = t.wrapT = ClampToEdgeWrapping
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true
  return t
}
/** Medelfärg per sort när inget är avläst. Linjärt. */
const GRUND = { marksten: [0.262, 0.256, 0.242], sten: [0.36, 0.345, 0.315], tra: [0.235, 0.2, 0.16], grus: [0.24, 0.228, 0.214], rabatt: [0.07, 0.047, 0.032], asfalt: [0.24, 0.24, 0.236], gras: [0.05, 0.1, 0.02] } as const
const TYP = { vanlig: 0, hel: 1, armerad: 2, overgang: 3, kuller: 0, korbar: 4 } as const

/** `lan` = stenens mönster från en karta som redan är byggd, och ringen [x, z, från, till] där marken mörknar. Alla mått är tal som skickas till shadern: då delar alla kartor samma program. */
export async function kartnoder(k: Karta, kval: Kvalitet, paus: () => Promise<void> | void, lan?: Pick<Kartnoder, 'sten' | 'stensida'>, ring = [25, 45, 170, 330]): Promise<Kartnoder> {
  const tAB = skikt(k.A, k.B, k.b, k.h), tI = bildtextur(k.I, k.b, k.h, 'exakt'), tG = bildtextur(k.G.d, k.G.b, k.G.h, 'mjuk')
  // Ytbitarnas egna färger och riktningar: rad 0 färg och storlek, rad 1 riktning, läge i sidled och typ, rad 2 färg och storlek på grus och rabatter
  const d = new Uint16Array(256 * 4 * 4), c = new Color(), satt = (i: number, rad: number, v: number[]) => v.forEach((x, q) => { d[(rad * 256 + i) * 4 + q] = DataUtils.toHalfFloat(x) })
  satt(0, 0, [...GRUND.marksten, 0.4]); satt(0, 1, [1, 0, 0, 0]); satt(0, 2, [...GRUND.grus, 1])
  k.bitar.forEach((y, i) => {
    let f: number[] = [...GRUND[y.slag]]
    if (y.typ === 'overgang') f = [0.43, 0.35, 0.25]
    if (y.farg) {
      // Avläst i foto med dagsljus: dra mot sortens egen ton, så att enstaka solblänk och skuggor inte slår igenom
      c.set(y.farg); const ny = [c.r, c.g, c.b], hal = y.slag === 'rabatt' ? 0.8 : 0.65
      f = f.map((v, q) => v * (1 - hal) + ny[q] * hal)
    } else { const h = ((i * 0.618) % 1) - 0.5; f = f.map((v, q) => v * (1 + h * 0.22) * (1 + (1 - q) * h * 0.04)) }
    satt(y.id, LOST(y) ? 2 : 0, [f[0], f[1], f[2], y.typ === 'kuller' ? 0.42 : y.typ === 'overgang' ? 0.3 : 0.4])
    if (!LOST(y)) satt(y.id, 1, [Math.cos(y.vrid), Math.sin(y.vrid), (y.ox * Math.cos(y.vrid) + y.oz * Math.sin(y.vrid)) % 1, TYP[y.typ]])
  })
  const tP = new DataTexture(d as never, 256, 4, RGBAFormat, HalfFloatType)
  tP.minFilter = tP.magFilter = NearestFilter
  tP.needsUpdate = true
  const m = lan ? { tex: lan.sten, sida: lan.stensida } : await stenmonster(kval, paus), tal = (v: number): Nod => T.uniform(v), tal2 = (x: number, y: number): Nod => T.uniform(new Vector2(x, y))
  const grans = [k.kx, k.kz].map((l) => l.map(tal)), skala = [[k.kx, k.ux], [k.kz, k.uz]].map(([x, u]) => [0, 1, 2].map((i) => tal((u[i + 1] - u[i]) / (x[i + 1] - x[i]))))
  const vik = (v: Nod, a: 0 | 1): Nod => { const del = (i: number) => v.clamp(grans[a][i], grans[a][i + 1]).sub(grans[a][i]).mul(skala[a][i]); return del(0).add(del(1)).add(del(2)) }
  const g0 = tal2(k.G.x0, k.G.z0), g1 = tal2(k.G.b * k.G.s, k.G.h * k.G.s), mitt = tal2(ring[0], ring[1]), fran = tal(ring[2]), till = tal(ring[3])
  const uv = (p: Nod): Nod => T.vec2(vik(p.x, 0), vik(p.y, 1)), meter = (v: Nod): Nod => v.mul(2.55).sub(1.28)
  return {
    hal: k.hal,
    a: (p) => meter(T.texture(tAB, uv(p)).depth(0)), b: (p) => meter(T.texture(tAB, uv(p)).depth(1)), id: (p) => T.texture(tI, uv(p)).level(0),
    bit: (id, rad) => T.texture(tP, T.vec2(id.mul(255).add(0.5).div(256), (rad + 0.5) / 4)).level(0),
    /** x = läge i sidled (m), y = spår 0..1, z = avstånd till kanten på nyare asfalt, w = avstånd till kanten på remsan mot tomterna. */
    gata: (p) => { const v = T.texture(tG, p.sub(g0).div(g1)).toVar(); return T.vec4(v.x.mul(255).sub(128).div(31), v.y, meter(v.z), meter(v.w)) },
    skugga: (p) => T.smoothstep(fran, till, p.sub(mitt).length()),
    sten: m.tex, stensida: m.sida, texturer: [tAB, tI, tG, tP, ...(lan ? [] : [m.tex])]
  }
}

const P = (): Nod => T.positionGeometry.xz
/** Hörnet vid nr 5, där hålstenen i den armerade remsan ligger bar (foto). På resten av remsan har den vuxit igen. */
const HORNET = iRam([-41.5, -69])
const storlek = (p: Nod): Nod => T.fwidth(p.x).add(T.fwidth(p.y))
/** Upprepningsfri textur, som i mark/ytor.ts. enkel = bara det ena lagret. */
function tvalager(t: { f: Texture; n: Texture }, p: Nod, meter: Nod | number, val: Nod, meter2: number, enkel = false): { f: Nod; l: Nod; h: Nod } {
  const u1 = p.div(meter), n1 = T.texture(t.n, u1)
  if (enkel) return { f: T.texture(t.f, u1).rgb, l: lut(n1), h: n1.z }
  const p2 = T.vec2(p.x.mul(0.819).sub(p.y.mul(0.574)), p.x.mul(0.574).add(p.y.mul(0.819))), u2 = p2.div(meter2).add(0.37)
  const m = T.smoothstep(0.35, 0.65, val), n2 = T.texture(t.n, u2), l2 = lut(n2), l2v = T.vec2(l2.x.mul(0.819).add(l2.y.mul(0.574)), l2.y.mul(0.819).sub(l2.x.mul(0.574)))
  return { f: T.mix(T.texture(t.f, u1).rgb, T.texture(t.f, u2).rgb, m), l: T.mix(lut(n1), l2v, m), h: T.mix(n1.z, n2.z, m) }
}
/** Meter utanför den färdiga ytan: det som skiljer sig från den tonas in gradvis. */
const utifran = (h: Hal, p: Nod): Nod => T.max(T.max(T.float(h.x0).sub(p.x), p.x.sub(h.x1)), T.max(T.float(h.z0).sub(p.y), p.y.sub(h.z1)))
/** Asfaltens kant mot gräs är ojämn, mot sten och kantsten rak. Samma brus som i mark/ytor.ts vid skarven, lugnare längre bort. */
const kantbrus = (p: Nod, sten: Nod, ute: Nod, id: Nod): Nod => { const b = brus(p, 0.8); return brus(p, 2.7).x.sub(0.5).mul(0.2).add(b.x.sub(0.5).mul(0.1)).add(b.w.sub(0.5).mul(0.08)).mul(T.smoothstep(1, 9, ute).mul(-0.45).add(1)).mul(T.smoothstep(-0.12, -0.4, sten)).add(T.smoothstep(-0.4, -0.12, sten).mul(0.06)).mul(T.step(id.z, 0.998)) }

/** 1 på plattorna som ligger tvärs över gatan och i asfalten närmast dem: snön och hjulspåren går rakt över skarven, och inget gräs växer i den. */
const iGatan = (k: Kartnoder, I: Nod, A: Nod): Nod => T.step(2.5, k.bit(I.y, 1).w).mul(T.smoothstep(-0.6, -0.35, A.z)).toVar()

const ASFALT = [0.254, 0.267, 0.27], ASFALTMORK = [0.075, 0.077, 0.076], JORD = [0.09, 0.068, 0.048]
export function gatumaterial(k: Kartnoder, kval: Kvalitet) {
  const m = new MeshPhysicalNodeMaterial({ metalness: 0 }), p = P(), stort = brus(p, 9.3).toVar(), litet = brus(p, 1.35).toVar(), A = k.a(p).toVar(), B = k.b(p).toVar(), G = k.gata(p).toVar()
  const sten = T.max(A.y, A.z).toVar(), kant = A.x.negate(), intill = T.clamp(sten.negate().div(0.8), 0, 1).toVar(), kn = kant.add(litet.y.sub(0.5).mul(0.35)).add(stort.x.sub(0.5).mul(0.3)).toVar(), gata = G.y, utanfor = utifran(k.hal, p).toVar()
  const I = k.id(p).toVar(), tvars = iGatan(k, I, A)
  m.maskNode = A.x.add(kantbrus(p, sten, utanfor, I)).add(tvars.mul(0.06)).greaterThan(0.03)
  const a = tvalager(markTextur('asfalt'), p, 1.15, brus(p, 3.1).y, 1.15 * 1.37, kval === 'lag'), d = storlek(p).toVar()
  // Skarven mellan de två läggen, och en svagare i mitten. Lite krokiga, och borta här och där
  const vandr = stort.z.sub(0.5).mul(0.16).add(litet.z.sub(0.5).mul(0.03)), skarv = (l0: number, bredd: number) => T.smoothstep(d.mul(0.6).add(bredd), d.mul(0.1).add(bredd * 0.35), G.x.sub(l0).add(vandr).abs()).mul(T.clamp(T.float(bredd * 1.6).div(d), 0, 1))
  const nyare = T.smoothstep(-0.04, 0.04, G.z).toVar()
  let spricka: Nod = T.max(skarv(-1.95, 0.013).mul(nyare.mul(0.4).add(0.6)), skarv(0.85, 0.011).mul(0.75)).mul(T.smoothstep(0.32, 0.5, stort.w.mul(0.4).add(stort.y.mul(0.6)))).mul(gata).toVar()
  let f: Nod = T.mix(T.vec3(...ASFALT), T.vec3(...ASFALTMORK), nyare.mul(T.mix(0.16, 0.3, T.smoothstep(0, 12, utanfor)))).mul(gata.mul(-0.1).add(1.1))
  // Remsan mot uppfarterna är lagd för sig: ljusare, sandig och nött närmast skarven
  const wr = G.w.add(vandr.mul(0.35)).toVar(), remsa = T.smoothstep(-0.03, 0.03, wr).mul(T.smoothstep(0, 3, utanfor)).toVar()
  f = f.mul(T.mix(T.vec3(1), T.vec3(1.1, 1.085, 1.05), remsa))
  f = T.mix(f, T.vec3(0.4, 0.385, 0.35), remsa.mul(T.smoothstep(0.5, 0.66, litet.x.mul(0.55).add(stort.w.mul(0.3)).add(T.smoothstep(0.7, 0, wr).mul(0.18)))).mul(0.5))
  spricka = T.max(spricka, T.smoothstep(d.mul(0.6).add(0.013), d.mul(0.1).add(0.004), wr.abs()).mul(T.clamp(T.float(0.02).div(d), 0, 1)).mul(T.smoothstep(0, 3, utanfor)).mul(litet.z.mul(0.5).add(0.5))).toVar()
  f = f.mul(stort.x.mul(0.2).add(0.9)).mul(stort.y.mul(0.12).add(0.94)).mul(litet.x.mul(0.12).add(0.94))
  // Slitna hjulstråk är ljusare och blankare
  const strak = T.sin(G.x.add(2.85).mul(2.05)).mul(0.5).add(0.5).mul(gata).toVar()
  f = f.mul(strak.mul(0.09).add(0.95))
  f = f.mul(a.f.sub(0.5).mul(2.3).add(1).max(0.15)).add(T.smoothstep(0.62, 0.9, a.f.x).mul(0.09))
  f = f.mul(T.smoothstep(0.35, 0.62, a.h.add(litet.z.mul(0.12))).mul(0.35).add(0.68))
  // Mot tomterna är remsan mörkare och brunare, med jord och löst grus längst ut och mossa i kanten
  const rems = T.smoothstep(-0.85, -0.05, kn.add(litet.x.sub(0.5).mul(0.3)))
  f = f.mul(T.mix(T.vec3(1), T.vec3(0.62, 0.575, 0.52), rems.mul(remsa.mul(-0.8).add(1)).mul(0.34)))
  const jord = T.smoothstep(-0.36, 0.06, kn).mul(T.smoothstep(0.4, 0.72, litet.z.mul(0.7).add(litet.x.mul(0.3)).add(kn.mul(0.5)).add(0.1))).mul(intill.mul(0.85).add(0.15)).toVar()
  f = T.mix(f, T.vec3(...JORD).mul(a.f.mul(1.7).add(0.25)).mul(litet.w.mul(0.7).add(0.65)), jord.mul(0.8))
  f = T.mix(f, T.vec3(0.04, 0.048, 0.02), T.smoothstep(-0.16, 0.1, kn).mul(litet.x).mul(0.6).mul(intill))
  // Ljust damm och sand där ingen kör
  f = T.mix(f, T.vec3(0.34, 0.32, 0.285).mul(a.f.mul(0.8).add(0.6)), T.smoothstep(-0.9, -0.25, kn).mul(T.smoothstep(0.05, -0.2, kn)).mul(stort.w.mul(0.35)))
  // Mittskarven är torr och ljus av damm och salt, fläckvis. Runt nr 66 finns den inte, så den kommer gradvis
  const dammig = T.smoothstep(0.34, 0.03, G.x.sub(0.85).add(vandr).abs().add(litet.w.sub(0.5).mul(0.3))).mul(T.smoothstep(0.42, 0.74, stort.x.mul(0.45).add(litet.y.mul(0.55)))).mul(gata).mul(T.smoothstep(2, 12, utanfor))
  f = T.mix(f, T.vec3(0.47, 0.465, 0.445).mul(a.f.mul(0.9).add(0.5)), dammig.mul(0.55))
  const smul = brus(p, 0.19).toVar(), strott = T.smoothstep(0.76, 0.82, smul.z.add(T.smoothstep(-1.1, 0, kn).mul(0.12))).mul(T.smoothstep(0.012, 0.004, d))
  f = T.mix(f, T.mix(T.vec3(0.15, 0.1, 0.055), T.vec3(0.36, 0.34, 0.31), T.step(0.52, smul.x)), strott.mul(0.6))
  // Hårfina sprickor där brusets höjdkurvor går, fläckvis
  if (kval !== 'lag') {
    const v = brus(p, 7.9).y.add(litet.w.sub(0.5).mul(0.05)).toVar(), br = T.fwidth(v).div(d.max(1e-5)).max(0.02), avst = v.sub(0.47).abs().div(br)
    spricka = T.max(spricka, T.smoothstep(d.mul(0.5).add(0.008), d.mul(0.1).add(0.002), avst).mul(T.smoothstep(0.55, 0.72, stort.z)).mul(T.smoothstep(0.02, 0.006, d)).mul(0.75)).toVar()
  }
  f = T.mix(f, T.vec3(0.03, 0.028, 0.026), spricka.mul(0.85))
  // Fukt som dröjer kvar i svackor längs kanten. Den kommer gradvis: ytan runt nr 66 har ingen, och fläcken blev avhuggen i skarven
  const fukt = T.smoothstep(0.66, 0.86, brus(p, 17).y.add(litet.x.sub(0.5).mul(0.12))).mul(T.smoothstep(-2.2, -0.8, kn)).mul(0.5).mul(gata).mul(T.smoothstep(0, 4, utanfor)).toVar()
  f = f.mul(fukt.mul(0.5).oneMinus())
  const styrka = T.smoothstep(0.02, 0.002, d).mul(0.75).add(0.3)
  const l = a.l.mul(styrka).add(litet.zw.sub(0.5).mul(0.05)).add(T.vec2(0, spricka.mul(0.5).mul(T.smoothstep(0.02, 0.004, d))))
  const s = snolager(p, { V: T.mix(kant, -1, tvars), S: B.z.negate(), E: B.w.negate(), lage: G.x, spar: gata }, kval !== 'lag')
  laggSno(m, s, p, f, T.float(0.93).sub(strak.mul(0.06)).sub(fukt.mul(0.34)).add(jord.mul(0.05)), l, { vat: 0.36, glans: 0.62 })
  m.polygonOffset = true; m.polygonOffsetFactor = 0.5; m.polygonOffsetUnits = 1 // där den möter den färdiga körbanan gäller den, och gräset ligger under båda
  return medLyktsken(utanLampskugga(m))
}

export function stenmaterial(k: Kartnoder, kval: Kvalitet) {
  const m = new MeshPhysicalNodeMaterial({ metalness: 0 }), p = P(), A = k.a(p).toVar(), B = k.b(p).toVar(), I = k.id(p).toVar(), grov = brus(p, 1.1).toVar(), fin = brus(p, 0.42).toVar(), stort = brus(p, 7.3).toVar(), px = storlek(p).mul(0.7).add(1e-5).toVar()
  const hard = T.max(A.y, T.max(A.z, A.w)).toVar(), arMark = T.step(T.max(A.z, A.w), A.y).toVar(), arTra = T.step(T.max(A.y, A.z), A.w).mul(arMark.oneMinus()).toVar()
  m.maskNode = hard.add(fin.x.sub(0.5).mul(0.02)).greaterThan(-0.005)
  const id = T.mix(T.mix(I.y, I.z, arTra), I.x, arMark).toVar(), r0 = k.bit(id, 0).toVar(), r1 = k.bit(id, 1).toVar(), farg = r0.rgb
  const q = T.vec2(p.x.mul(r1.x).add(p.y.mul(r1.y)).sub(r1.z), p.y.mul(r1.x).sub(p.x.mul(r1.y))).toVar(), armerad = T.step(1.5, r1.w).mul(T.step(r1.w, 2.5)).toVar(), hel = T.step(0.5, r1.w).mul(T.step(r1.w, 1.5))
  const nar = T.clamp(T.float(0.011).div(px), 0, 1).toVar(), bt = markTextur('betong'), tf = T.texture(bt.f, p.div(0.95)).rgb, tn = T.texture(bt.n, p.div(0.95))

  // Marksten: mönstret ligger i en platta
  const st = T.texture(k.sten, q.div(k.stensida)).toVar(), ton = st.y.mul(1.3), stenl = st.zw.sub(0.5).mul(2.4), fogM = st.x.oneMinus()
  let fM: Nod = T.mix(0.6, 1.27, T.smoothstep(0.1, 1.05, ton)).mul(farg)
  // Plattor: kvadrater med smal fog
  const rs = T.vec2(r0.w, r0.w), rad = T.floor(q.y.div(rs.y)).toVar(), qx = q.x.div(rs.x).toVar(), kol = T.floor(qx), cell = T.vec2(T.fract(qx), T.fract(q.y.div(rs.y))).sub(0.5).toVar()
  const till = T.vec2(0.5).sub(cell.abs()).mul(rs).toVar(), dk = T.min(till.x, till.y).sub(0.003).add(fin.y.sub(0.5).mul(0.003)), fogP = T.smoothstep(px.mul(0.6).add(0.001), px.mul(-0.6).sub(0.001), dk).mul(T.clamp(T.float(0.012).div(px), 0.05, 1)).mul(hel.oneMinus()).toVar()
  const tonP = T.hash(kol.add(700).mul(3.7).add(rad.add(900).mul(91.3))), fP = farg.mul(tonP.mul(0.26).add(0.87))
  const kantP = T.smoothstep(0.012, 0.001, dk).mul(fogP.oneMinus()).mul(hel.oneMinus()).mul(armerad.oneMinus()), riktP = T.mix(T.vec2(0, 1), T.vec2(1, 0), T.step(till.x, till.y)).mul(T.sign(cell))
  // Trall: brädor på 12 cm, gråa av väder, med skruvar ingen ser
  const BR = 0.125, br = T.floor(q.y.div(BR)).toVar(), bz = T.fract(q.y.div(BR)).sub(0.5).abs(), db = T.float(0.5).sub(bz).mul(BR).sub(0.003), ett = T.hash(br.add(311)), ande = T.fract(q.x.div(3.6).add(ett)).sub(0.5).abs(), da = T.float(0.5).sub(ande).mul(3.6).sub(0.002)
  const fogT = T.smoothstep(px.mul(0.6).add(0.001), px.mul(-0.6).sub(0.001), T.min(db, da)).mul(T.clamp(T.float(0.006).div(px), 0.05, 1)).toVar()
  const tra = T.texture(textur('texturer/fine_grained_wood/diff.jpg', { farg: true }), T.vec2(q.x.div(1.7).add(ett.mul(5)), q.y.div(0.9).add(ett.mul(3)))).g
  const fT = farg.mul(tra.mul(1.5).add(0.45)).mul(ett.mul(0.3).add(0.85)).mul(T.mix(T.vec3(1), T.vec3(0.95, 1, 1.03), stort.x))

  const arm = armering(q, A.x.negate().max(0), T.smoothstep(4, 15, T.length(p.sub(T.vec2(...HORNET)))), grov, fin, stort), fog = T.mix(T.mix(T.mix(fogP, arm.fog, armerad), fogT, arTra), fogM, arMark).toVar()
  let f: Nod = T.mix(T.mix(fP, fT, arTra), fM, arMark)
  f = f.mul(T.mix(tf.sub(0.5).mul(1.35).add(1).max(0.2), T.vec3(1), arTra)).mul(stort.x.mul(0.3).add(0.84)).mul(grov.y.mul(0.24).add(0.88))
  // Mörkt där regnvattnet står och där däcken går
  f = f.mul(T.smoothstep(0.56, 0.8, stort.y.mul(0.7).add(grov.x.mul(0.3))).mul(0.2).oneMinus())
  const mossa = T.smoothstep(0.42, 0.7, stort.y.mul(0.55).add(grov.x.mul(0.55))), sand = T.mix(T.vec3(0.047, 0.043, 0.036), T.vec3(0.03, 0.041, 0.015), mossa).mul(fin.w.mul(0.9).add(0.5))
  f = T.mix(f, T.mix(sand, T.vec3(0.012, 0.01, 0.008), arTra), fog)
  f = T.mix(f, arm.f, armerad.mul(arMark.oneMinus()).mul(arTra.oneMinus()))
  // Smuts och mossa längs kanten
  f = f.mul(T.smoothstep(0.16, 0, hard.add(grov.z.sub(0.5).mul(0.12))).mul(0.3).oneMinus())
  const l = T.mix(T.mix(riktP.mul(kantP).mul(0.8).add(T.vec2(tonP, T.fract(tonP.mul(17))).sub(0.5).mul(0.03)), T.vec2(ett.sub(0.5).mul(0.03), T.sign(T.fract(q.y.div(BR)).sub(0.5)).mul(T.smoothstep(0.008, 0, db)).mul(0.7)), arTra), stenl, arMark).mul(nar)
  const lv = T.vec2(l.x.mul(r1.x).sub(l.y.mul(r1.y)), l.x.mul(r1.y).add(l.y.mul(r1.x))).add(lut(tn, T.clamp(T.float(0.004).div(px), 0, 0.6)).mul(fog.oneMinus()).mul(arTra.mul(0.7).oneMinus()))
  // Plattorna tvärs över gatan ligger i körbanan och har samma snö och hjulspår som den
  const G = k.gata(p).toVar(), tvars = iGatan(k, I, A)
  const s = snolager(p, { V: T.mix(A.x.negate(), -1, tvars), S: B.z.negate(), E: B.w.negate(), lage: G.x, spar: G.y.mul(tvars) }, kval !== 'lag')
  laggSno(m, s, p, f, T.mix(T.mix(T.float(0.86), 0.78, arTra), 0.97, fog), lv, { vat: 0.55, glans: 0.5 })
  m.aoNode = T.mix(1, 0.45, fog.mul(nar).mul(s.x.oneMinus()))
  m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2
  return medLyktsken(utanLampskugga(m))
}

/** Gräsmark, grus och rabatter, och ängen och skogsmarken längre bort. */
export function gronmaterial(k: Kartnoder, kval: Kvalitet) {
  const m = new MeshStandardNodeMaterial({ metalness: 0 }), p = P(), A = k.a(p).toVar(), B = k.b(p).toVar(), I = k.id(p).toVar(), lag = kval === 'lag', stort = brus(p, 23).toVar(), litet = brus(p, 3.7).toVar(), b = brus(p, 0.8).toVar(), d = storlek(p).toVar(), skott = T.attribute('sno', 'vec4').w, vild = T.smoothstep(0.42, 1, skott).mul(T.smoothstep(4, 45, utifran(k.hal, p))).toVar(), bort = T.smoothstep(0.05, 0.38, skott).toVar(), hogt = T.smoothstep(1.05, 1.5, skott.add(litet.x.sub(0.5).mul(0.5))).toVar()
  const stenar = T.max(A.y, A.z).toVar(), utanfor = utifran(k.hal, p).toVar(), kantv = A.x.add(kantbrus(p, stenar, utanfor, I)).add(iGatan(k, I, A).mul(0.1)).toVar(), hard = T.max(kantv, T.max(stenar, A.w)).toVar()
  // Går några centimeter in under det hårda, som ritas överst
  m.maskNode = hard.lessThan(0.07)
  const g = tvalager(markTextur('gras'), p, 1.2, litet.y, 1.9, lag), torrt = T.smoothstep(0.45, 0.85, stort.y.mul(0.55).add(litet.x.mul(0.5)))
  let f: Nod = T.mix(T.vec3(0.043, 0.092, 0.017), T.vec3(0.078, 0.132, 0.028), litet.x)
  f = T.mix(f, T.vec3(0.19, 0.18, 0.065), torrt.mul(0.45)).mul(stort.x.mul(0.5).add(0.75))
  // Klöver och småfläckar. Det gemensamma gräset är äldre och mörkare
  const sma = brus(p, 2.1).toVar(), tuv = brus(p, 0.85), stra = g.f.mul(2.1).add(0.12)
  f = T.mix(f, f.mul(T.vec3(0.68, 0.9, 0.95)), T.smoothstep(0.5, 0.72, sma.x)).mul(sma.z.mul(0.5).add(0.75)).mul(tuv.z.mul(0.95).add(0.275)).mul(T.vec3(...GRASTON)).mul(bort.mul(T.smoothstep(0, 14, utanfor).mul(0.08).add(0.2)).oneMinus()).mul(stra)
  // Ängsmark och skogsbryn: torrare, brunare och ojämnare än gräsmattorna
  const skog = T.smoothstep(0.4, 0.75, brus(p, 61).x.add(litet.y.sub(0.5).mul(0.2)))
  f = T.mix(f, T.mix(T.vec3(0.106, 0.116, 0.044), T.vec3(0.052, 0.066, 0.026), skog).mul(g.f.mul(1.9).add(0.2)).mul(litet.z.mul(0.7).add(0.65)), vild.mul(0.85))
  f = T.mix(f, T.vec3(0.05, 0.062, 0.028), k.skugga(p).mul(0.8))
  // Vallen klipps aldrig: högt fjolårsgräs i tuvor, gulbrunt med grönt emellan
  const tuvor = brus(p, 5.7).toVar(), gult = T.smoothstep(0.28, 0.62, tuvor.x.mul(0.35).add(stort.y.mul(0.3)).add(tuvor.z.mul(0.35))), mellanrum = T.smoothstep(0.34, 0.62, tuvor.z.mul(0.45).add(sma.x.mul(0.3)).add(sma.z.mul(0.25)))
  f = T.mix(f, T.mix(T.vec3(0.064, 0.086, 0.026), T.mix(T.vec3(0.146, 0.134, 0.052), T.vec3(0.13, 0.104, 0.057), T.smoothstep(0.5, 0.75, stort.x)), gult).mul(mellanrum.mul(0.7).add(0.46)).mul(tuv.z.mul(1.4).add(0.27)).mul(g.f.mul(2).add(0.1)), hogt.mul(0.94))
  // Där en gokartbana går över gräset är det nedkört till jord med tovor kvar
  const nerk = skott.negate().clamp(0, 1).toVar(), G = k.gata(p).toVar(), hjul = (l: number, w: number): Nod => { const e = G.x.add(litet.w.sub(0.5).mul(0.3)).sub(l).div(w); return T.exp(e.mul(e).negate()) }, spar = T.max(hjul(-0.62, 0.3), hjul(0.72, 0.32)).mul(T.smoothstep(0, 0.35, nerk)).mul(G.y).mul(T.smoothstep(-0.15, -0.5, A.x)).toVar()
  const kort = nerk.mul(T.smoothstep(0.2, 0.62, sma.y.mul(0.35).add(tuv.x.mul(0.35)).add(b.z.mul(0.3))).mul(0.55).add(0.3)).add(spar.mul(b.y.mul(0.5).add(0.5))).clamp().toVar()
  f = T.mix(f, T.mix(T.vec3(0.092, 0.07, 0.043), T.vec3(0.115, 0.108, 0.048), T.smoothstep(0.4, 0.7, litet.z.mul(0.5).add(b.w.mul(0.5)))).mul(g.f.mul(2.6).clamp(0.4, 1.5)), kort.mul(0.82))
  // Kanten mot asfalt och sten är ljusare och nött, precis i kanten mörk
  const fri = T.max(hard, T.max(B.x, B.y)).toVar(), ute = T.smoothstep(-0.28, 0, fri).mul(b.y)
  // Brun, mossig jord där gräset är glest utmed gatan
  const torrkant = T.mix(T.vec3(0.13, 0.108, 0.05), T.vec3(0.085, 0.1, 0.034), T.smoothstep(0.4, 0.6, b.z)) // gulnat gräs mot asfalten
  f = T.mix(f, T.mix(T.mix(T.vec3(0.062, 0.046, 0.03), T.vec3(0.045, 0.058, 0.02), T.smoothstep(0.45, 0.7, b.z)), torrkant, bort).mul(g.f.mul(4).clamp(0.45, 1.4)), T.max(bort.mul(0.6).add(0.2).mul(T.smoothstep(-0.55, -0.02, kantv.add(b.x.sub(0.5).mul(0.5)))).mul(0.8), T.smoothstep(-1.2, -0.35, kantv).mul(T.smoothstep(0.4, 0.68, b.w.mul(0.3).add(b.y.mul(0.35)).add(litet.z.mul(0.4)))).mul(T.smoothstep(0, 9, utanfor)).mul(0.6)))
  f = T.mix(f, f.mul(T.vec3(1.5, 1.1, 1)), ute.mul(0.5).mul(bort.oneMinus())).mul(T.smoothstep(0.06, -0.12, fri).mul(0.45).add(0.55))
  // Grus och rabatter
  const ryck = brus(p, 0.42).toVar(), id = k.id(p.add(ryck.xy.sub(0.5).mul(0.55))).w, r0 = k.bit(id, 2).toVar() // gränsen mellan två rabatter blir ojämn i stället för trappstegad
  const w = d.mul(0.7).add(0.02), n = b.y.sub(0.5).mul(0.16).add(b.w.sub(0.5).mul(0.05)), inGrus = T.smoothstep(w.negate(), w, B.x.add(n)).toVar(), inRab = T.smoothstep(w.negate(), w, B.y.add(n.mul(0.5))).mul(T.step(B.x, B.y)).toVar()
  const u = p.mul(T.mix(1, r0.w, T.step(0.41, r0.w).mul(T.step(r0.w, 0.5)))), t = tvalager(markTextur('grus'), u, 2.6, brus(p, 2.3).y, 1.9, lag), b2 = brus(p, 1.7).toVar()
  const fg = T.mix(r0.rgb, r0.rgb.mul(T.vec3(0.82, 0.91, 0.96)), b2.x).mul(T.mix(T.vec3(1), T.vec3(0.8, 0.68, 0.52), vild)).mul(t.f.mul(2.3).sub(0.2).max(0.05))
  const fr = r0.rgb.mul(t.f.mul(2.4).sub(0.35).max(0.12)).mul(b2.x.add(0.45))
  f = T.mix(T.mix(f, fg, inGrus), fr, inRab)
  const los = T.max(inGrus, inRab)
  const s0 = snolager(p, { V: T.mix(A.x.negate(), -1, T.smoothstep(0.1, 0.45, nerk)), S: B.z.negate(), E: B.w.negate() }, true), s = T.vec4(s0.x.mul(spar.mul(b.z.mul(0.5).add(0.2)).oneMinus()), s0.y.max(nerk.mul(0.3)).max(spar.mul(0.8)), s0.zw).toVar() // den packade snön i banan är smutsig
  laggSno(m, s, p, f, T.float(0.96), T.mix(g.l.mul(0.8), t.l.mul(1.1), los), { vat: 0.61, glans: 0.75, glitter: !lag })
  m.aoNode = T.mix(1, t.h.mul(0.8).add(0.4).min(1), los.mul(s.x.oneMinus()))
  m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 2
  return medLyktsken(utanLampskugga(m))
}
