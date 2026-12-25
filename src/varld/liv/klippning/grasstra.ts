/**
 * Det som sticker upp ur mattan, i ett enda ritanrop: tuvorna, klövern, blommorna och de lösa stråna. Varje kort är två trianglar.
 * Rutnätet (grasrutor.ts) läses i hörnen: där klipparen har gått är tuvan låg och smal, som gräset på tomterna bredvid, och lutar åt det håll klipparen gick.
 */
import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Float32BufferAttribute, Mesh, MeshStandardNodeMaterial, Sphere, Vector3, Vector4 } from 'three/webgpu'
import { hojd } from '../../gata/hojd'
import { tillRam } from '../../gata/mark/former'
import { T, brusCpu, type Nod } from '../../mark/brus'
import { slump } from '../../slump'
import { klamp } from '../../triangel'
import type { Kvalitet } from '../../typer'
import { Genomlyst, mipniva, sattAlfa, vind } from '../../vaxter/kort'
import { ur12 } from '../vagar'
import { DELAR, SIDA, ritaBild } from './grasbild'
import { TAL } from './grasklipp'
import type { Grasnod } from './grasnod'
import { RAMEN } from './grasrutor'
import { KLIPPARE, SKAP } from './matt'

/** Antal av varje, och kortens bredd i meter. Klöver räknas i bladtuvor. */
interface Mangd { losa: number; blad: number; klover: number; tusenskona: number; maskros: number; tuvor: number; bredd: number; /** Så långt bort (meter) är alla med, och där är bara de glesaste kvar. */ nara: number; bort: number }
const MANGD: Record<Kvalitet, Mangd> = {
  lag: { losa: 40, blad: 50, klover: 40, tusenskona: 70, maskros: 16, tuvor: 1900, bredd: 0.34, nara: 9, bort: 26 },
  mellan: { losa: 80, blad: 160, klover: 100, tusenskona: 170, maskros: 26, tuvor: 3300, bredd: 0.25, nara: 9, bort: 40 },
  hog: { losa: 120, blad: 340, klover: 170, tusenskona: 300, maskros: 34, tuvor: 7600, bredd: 0.21, nara: 8, bort: 48 }
}
/** Så stor del av tuvorna är kvar längst bort. */
const MINST = 0.22
export const andel = (m: Mangd, d: number) => 1 - (1 - MINST) * klamp((d - m.nara) / (m.bort - m.nara)) ** 0.6
/** Sorterna i iB.w. */
export const TUVA = 0, BLAD = 1, BLOMMA = 2, LOST = 3

function material(kval: Kvalitet, nod: Grasnod, m0: Mangd, uK: Nod, uPa: Nod, uUpp: Nod) {
  const m = new MeshStandardNodeMaterial({ side: DoubleSide, metalness: 0, roughness: 0.85 }), A = (n: string, t: string): Nod => T.attribute(n, t), bild = ritaBild(kval === 'lag' ? 1 : 2)
  const iA = A('iA', 'vec4'), iB = A('iB', 'vec4'), iC = A('iC', 'vec4'), iU = A('iU', 'vec4'), px = T.positionGeometry.x, t = T.positionGeometry.y
  const v = T.floor(iA.w).mul(Math.PI / 128), rang = T.fract(iA.w), c = T.cos(v), s = T.sin(v), X = T.vec3(c, 0, s.negate()), N = T.vec3(s, 0, c), UPP = T.vec3(0, 1, 0), ar = (n: number): Nod => T.step(n - 0.5, iB.w).mul(T.step(iB.w, n + 0.5))
  const tuva = ar(TUVA).toVar(), blad = ar(BLAD).toVar(), blomma = ar(BLOMMA).toVar(), lost = ar(LOST).toVar(), rot = iA.xyz, ut = rot.sub(T.cameraPosition).toVar(), d = ut.length().toVar()
  const g = nod.las(rot.xz, true), K = g.kort.mul(lost.oneMinus()).toVar()
  // Tuvorna glesas ut med avståndet: var och en krymper bort mjukt, och de som är kvar blir bredare
  const an = T.clamp(d.sub(m0.nara).div(m0.bort - m0.nara), 0, 1).pow(0.6).mul(1 - MINST).oneMinus(), kvar = T.smoothstep(0, 0.1, an.mul(1.1).sub(rang)).toVar(), grov = T.mix(1.9, 1, an)
  // Under kåpan trycks det ner, så att inget sticker upp genom klipparen
  const kx = rot.x.sub(uK.x), kz = rot.z.sub(uK.y), kf = kx.mul(uK.z).add(kz.mul(uK.w)), ks = kx.mul(uK.w).sub(kz.mul(uK.z)).abs(), under = T.smoothstep(KLIPPARE.nos + 0.06, KLIPPARE.nos - 0.06, kf).mul(T.smoothstep(KLIPPARE.bakhjul - 0.2, KLIPPARE.bakhjul, kf)).mul(T.smoothstep(KLIPPARE.bredd / 2 + 0.05, KLIPPARE.bredd / 2 - 0.03, ks)).mul(uPa)
  const stubb = iC.w.mul(0.012).add(0.026), H = T.mix(T.mix(iB.y, stubb, K), 0.03, under.mul(0.75)).toVar()
  const rikt = T.vec3(g.rikt.x, 0, g.rikt.y), lutar = N.mul(iB.z.mul(t.mul(0.6).add(0.4))).add(rikt.mul(K.mul(0.55)))
  const pTuva = X.mul(px.mul(iB.x).mul(t.mul(0.3).add(0.85)).mul(grov).mul(T.mix(1, 0.44, K))).add(UPP.add(lutar).mul(t.mul(H).mul(kvar))).add(T.vec3(0, -0.004, 0))
  // Blommorna vänder sig uppåt och lite mot den som tittar, och kommer sist när det har vuxit
  const mot = ut.div(d).negate(), nB = UPP.mul(0.62).add(mot.mul(0.6)).add(X.mul(iC.w.sub(0.5).mul(0.5))).normalize(), uB = T.cross(UPP, mot).normalize(), vB = T.cross(nB, uB), utslagen = T.smoothstep(0.42, 0.12, K).mul(under.oneMinus()), stor = iB.x.mul(d.mul(0.055).add(1)).mul(utslagen)
  const pBlomma = UPP.mul(iB.y.mul(T.mix(1, 0.35, K))).add(uB.mul(px)
    .add(vB.mul(t.sub(0.5))).mul(stor))
  // Klöverbladen ligger platt i gräset, och de sista bitarna sitter kvar efter klippningen
  const vL = N.mul(0.96).add(UPP.mul(iB.z)), pBlad = UPP.mul(T.mix(iB.y, 0.03, K)).add(X.mul(px).add(vL.mul(t.sub(0.5))).mul(iB.x.mul(T.mix(1, 0.62, K)).mul(grov.mul(0.5).add(0.5))))
  const vS = UPP.mul(T.cos(iB.z)).add(N.mul(T.sin(iB.z))), pLost = X.mul(px.mul(iB.x).mul(d.mul(0.1).add(1))).add(vS.mul(t.sub(0.5).mul(iB.y).mul(d.mul(0.05).add(1))))
  const p = rot.add(pTuva.mul(tuva).add(pBlomma.mul(blomma)).add(pBlad.mul(blad)).add(pLost.mul(lost)).mul(uUpp)).toVar(), topp = T.mix(1, t, tuva)
  m.positionNode = p.add(vind(p.mul(T.vec3(1.4, 0, 1.4)), topp.mul(topp).mul(H).mul(1.75).mul(lost.oneMinus())).mul(T.vec3(1, 0, 1)))
  const lut = T.varying(UPP.add(T.mix(N.mul(iB.z.mul(0.7)).add(X.mul(px.mul(0.5))), T.vec3(0), blomma.add(lost))))
  m.normalNode = T.cameraViewMatrix.mul(T.vec4(lut.normalize(), 0)).xyz.normalize()

  const kUv = T.varying(iU.xy.add(T.vec2(px.add(0.5), t).mul(iU.zw)))
  const djup = T.mix(1, T.mix(t.mul(1.15).add(0.38), t.mul(0.36).add(0.74), K), tuva), rand = nod.rand(g.rikt, ut).mul(K).mul(0.26).add(1), sol = T.mix(T.vec3(1), T.vec3(1.06, 1.04, 0.92), K.oneMinus().mul(tuva).mul(t))
  const bas = T.varying(iC.rgb.mul(djup).mul(T.mix(rand, 1, blomma.add(lost).min(1))).mul(sol)), vBlom = T.varying(blomma), vT = T.varying(T.mix(1, T.mix(t.mul(0.55).add(0.45), t.mul(0.15).add(0.85), K), tuva)) // kort gräs skuggar knappt sig självt: annars svarta flagor i de mörka ränderna
  const b = T.texture(bild, kUv).toVar(), tackt = b.r.max(0.02), ljus = b.g.div(tackt), gul = b.b.div(tackt)
  const rgb = T.mix(bas.mul(ljus.mul(1.3)), T.mix(T.vec3(0.26, 0.21, 0.08), T.vec3(0.8, 0.42, 0.012), vBlom).mul(ljus), gul.mul(T.mix(0.6, 1, vBlom))).toVar()
  sattAlfa(m, rgb, b.r, mipniva(kUv, T.vec2(SIDA, SIDA)), T.float(1), kval)
  m.aoNode = vT
  m.roughnessNode = T.float(0.85)
  m.setupLightingModel = () => new Genomlyst(rgb.mul(T.vec3(1.2, 1.3, 0.5)).mul(0.5 / Math.PI).mul(vBlom.mul(0.6).oneMinus()))
  return { m, bild }
}

/** Färgen på gräset en bit in på mattan: samma kulörer och brus som stråna på de andra tomterna (gata/vaxter/gras.ts), så att det klippta smälter ihop med dem. Linjärt. */
function gron(x: number, z: number, r: number): [number, number, number, number] {
  const [X, Z] = tillRam(x, z), stort = brusCpu(1, X, Z, 23), l0 = brusCpu(0, X, Z, 3.7), s0 = brusCpu(0, X, Z, 23), t0 = klamp((stort * 0.55 + l0 * 0.5 - 0.45) / 0.4), torrt = t0 * t0 * (3 - 2 * t0) * 0.3, ljus = (s0 * 0.5 + 0.75) * (0.74 + r * 0.46)
  const f = [0, 1, 2].map((c) => { const a = [0.062, 0.115, 0.022][c], b = [0.105, 0.16, 0.036][c], e = a + (b - a) * l0; return (e + ([0.28, 0.25, 0.105][c] - e) * torrt) * ljus * [0.8, 0.95, 0.5][c] })
  return [f[0], f[1], f[2], l0]
}

/** `yta` = meter in från gräsets kant (grasyta.ts). */
export function skapaStran(kval: Kvalitet, nod: Grasnod, yta: (X: number, Z: number) => number) {
  const M = MANGD[kval], r = slump(1207), tal: number[] = [], farg: number[] = [], uv: number[] = [], BR = RAMEN.x1 - RAMEN.x0, HO = RAMEN.z1 - RAMEN.z0
  const fri = (X: number, Z: number, m: number) => yta(X, Z) > m && !SKAP.some(([a, b, c, d]) => Math.abs(X - a) < c + m && Math.abs(Z - b) < d + m)
  const lagg = (X: number, Z: number, sort: number, bredd: number, hog: number, lut: number, rang: number, f: readonly number[], [ux, uy, ub, uh]: readonly number[]) => {
    const [x, z] = ur12(X, Z)
    tal.push(x, hojd(x, z), z, Math.floor(r() * 256) + rang, bredd, hog, lut, sort)
    farg.push(...f.map((q) => Math.round(klamp(q) * 255)), Math.floor(r() * 256)); uv.push(ux / SIDA, 1 - (uy + uh) / SIDA, ub / SIDA, uh / SIDA)
  }
  /** Så högt gräset är: tuvigt, 8 till 12 cm, och lite lägre precis i kanten. */
  const hogt = (X: number, Z: number, u: number) => { const [a, b] = tillRam(...ur12(X, Z)), q = brusCpu(2, a, b, 4.1) * 0.6 + brusCpu(1, a, b, 2.3) * 0.4; return (0.082 + 0.042 * klamp((q - 0.25) / 0.5) * (0.6 + 0.4 * u)) * (0.6 + 0.4 * klamp(yta(X, Z) / 0.16)) }
  // De lösa stråna först: de flyttas (grasklipp.ts) och ligger därför för sig i bufferten
  for (let i = 0; i < M.losa; i++) { const u = r(); lagg(5, 3, LOST, 0, 0, 0, 0, [0.19 + u * 0.08, 0.29 + u * 0.08, 0.06], DELAR.stra) }
  /** Slumpar platser där bruset vill ha dem, i fläckar. */
  const flackar = (n: number, m: number, vill: (X: number, Z: number) => number, satt: (X: number, Z: number) => void) => { for (let i = 0, f = 0; i < n && f < n * 60; f++) { const X = RAMEN.x0 + r() * BR, Z = RAMEN.z0 + r() * HO; if (fri(X, Z, m) && r() < vill(X, Z)) { satt(X, Z); i++ } } }
  const klover = (X: number, Z: number) => klamp((brusCpu(1, X + 40, Z + 17, 6.4) - 0.52) / 0.12), skona = (X: number, Z: number) => klamp((brusCpu(0, X + 9, Z + 31, 5.2) - 0.45) / 0.2) * 0.9 + 0.06
  flackar(M.blad, 0.08, klover, (X, Z) => { const u = r(); lagg(X, Z, BLAD, 0.11 + r() * 0.07, 0.045 + r() * 0.03, (r() - 0.5) * 0.7, 0, [0.05 + u * 0.03, 0.125 + u * 0.05, 0.032], DELAR.kloverblad) })
  flackar(M.klover, 0.08, (X, Z) => klover(X, Z) * 0.97 + 0.03, (X, Z) => { const u = r(); lagg(X, Z, BLOMMA, 0.017 + r() * 0.007, hogt(X, Z, 0) * (0.78 + r() * 0.2), 0, 0, [0.62, 0.56 - u * 0.12, 0.5 - u * 0.1], DELAR.klover) })
  flackar(M.tusenskona, 0.08, skona, (X, Z) => lagg(X, Z, BLOMMA, 0.02 + r() * 0.007, hogt(X, Z, 0) * (0.72 + r() * 0.24), 0, 0, [0.76, 0.76, 0.74], DELAR.tusenskona))
  flackar(M.maskros, 0.12, () => 1, (X, Z) => lagg(X, Z, BLOMMA, 0.034 + r() * 0.01, hogt(X, Z, 1) * (0.85 + r() * 0.2), 0, 0, [0.78, 0.5, 0.012], DELAR.maskros))
  const fasta = tal.length / TAL
  const TON = kval === 'lag' ? 0.8 : 1 // glest: mörkare, så att de inte syns en och en
  // Tuvorna jämnt spridda: en i varje ruta, var som helst i den, i slumpad ordning
  const platser: [number, number][] = []
  { const sida = Math.sqrt((BR * HO * 0.92) / M.tuvor); for (let X = RAMEN.x0; X < RAMEN.x1; X += sida) for (let Z = RAMEN.z0; Z < RAMEN.z1; Z += sida) { const a = X + r() * sida, b = Z + r() * sida; if (fri(a, b, 0.015)) platser.push([a, b]) } }
  for (let i = platser.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [platser[i], platser[j]] = [platser[j], platser[i]] }
  platser.forEach(([X, Z], i) => { const u = r(), [a, b, c] = gron(...ur12(X, Z), r()).map((q) => q * TON); lagg(X, Z, TUVA, M.bredd * (0.8 + r() * 0.4), hogt(X, Z, u), (r() - 0.5) * 0.7, ((i + 0.5) / platser.length) * 0.998, [a, b, c], DELAR.tuvor[Math.floor(r() * 4)]) })
  const alla = tal.length / TAL, geo = new InstancedBufferGeometry(), I = new InstancedInterleavedBuffer(new Float32Array(tal), TAL, 1)
  geo.setAttribute('position', new Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3])
  geo.setAttribute('iA', new InterleavedBufferAttribute(I, 4, 0)); geo.setAttribute('iB', new InterleavedBufferAttribute(I, 4, 4))
  geo.setAttribute('iC', new InstancedBufferAttribute(new Uint8Array(farg), 4, true)); geo.setAttribute('iU', new InstancedBufferAttribute(new Float32Array(uv), 4))
  geo.instanceCount = alla
  const [mx, mz] = ur12((RAMEN.x0 + RAMEN.x1) / 2, (RAMEN.z0 + RAMEN.z1) / 2); geo.boundingSphere = new Sphere(new Vector3(mx, hojd(mx, mz), mz), Math.hypot(BR, HO) / 2 + 0.3)
  const uK = T.uniform(new Vector4(0, 0, 0, 1)), uPa = T.uniform(0), uUpp = T.uniform(1), { m, bild } = material(kval, nod, M, uK, uPa, uUpp), mesh = new Mesh(geo, m)
  mesh.name = 'liv klippgräs'; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true
  return {
    mesh, losa: I.array as Float32Array, antal: { losa: M.losa, fasta, tuvor: platser.length },
    /** De lösa stråna har flyttat sig. */
    flyttade() { I.clearUpdateRanges(); I.addUpdateRange(0, M.losa * TAL); I.needsUpdate = true },
    /** d = meter från kameran till mattan. */
    glesa(d: number) { geo.instanceCount = Math.min(alla, fasta + Math.ceil(platser.length * andel(M, d) * 1.1)) },
    /** 0 = i marken, 1 = så högt det är. */
    res(v: number) { uUpp.value = v },
    klippare(x: number, z: number, yaw: number, finns: boolean) { (uK.value as Vector4).set(x, z, Math.sin(yaw), Math.cos(yaw)); uPa.value = finns ? 1 : 0 },
    kasta() { geo.dispose(); m.dispose(); bild.dispose() }
  }
}
