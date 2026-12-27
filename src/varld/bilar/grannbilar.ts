/**
 * Grannarnas bilar på uppfarterna (platser.ts). På håll är alla ett enda nät (fjarr.glb, byggt av verktyg/bilar_fjarr.mjs) som finns från första bilden.
 * Kommer kameran nära en bil hämtas dess riktiga modell, och byts in när den är hemma. Model Y är samma fil som 66:ans. Model 3 på 38 är en Long Range och har en egen (grannfil i matt.ts).
 */
import { BufferAttribute, BufferGeometry, Euler, Frustum, Group, Matrix4, Mesh, Quaternion, Vector3, Vector4, type Camera, type Material, type Object3D } from 'three/webgpu'
import { hojd } from '../gata/hojd'
import { Samnat } from '../gata/samnat'
import { gloria, maskin, rok } from '../liv/fordon/fordon'
import { forare, type Forarplats } from '../liv/fordon/kaross'
import type { Fordon } from '../liv/typer'
import { SKUGGLAGER, uSno } from '../miljo'
import type { Del, Kvalitet, Sammanhang } from '../typer'
import { bildavstand, Lan, natur, vanligDetalj } from './bil'
import { fjarrMaterial, LACKER, skuggMaterialMang } from './material'
import { BILMATT, FINA, fordonsmatt, grannfil, tillMitten, type Bilmatt, type BilModell, type Lack } from './matt'
import { GRANNBILAR, tomma, type Grannbil } from './platser'

/** Så nära (meter, se Bil.avstand) ritas den riktiga modellen. På längre håll skiljer de sig mindre än en bildpunkt eller två. */
const NARA: Record<Kvalitet, number> = { lag: 15, mellan: 24, hog: 38 }
const NARA_FIN = 14 // meter: så nära byts den lätta modellen mot den högupplösta, för dem som har en
const TROGHET = 2, FORSPRANG = 25 // meter: byter tillbaka senare än den byter in, och börjar hämta i god tid
const SKUGGA_SYNS = 110, OSEDD = 160

/** De som ska vara ute och köra. Platsen på uppfarten töms och fylls bara när ingen ser det. */
const ute = new Set<Grannbil>(), sedda = new Set<Grannbil>()
let genast = false
export function sattUte(b: Grannbil, borta: boolean) { if (borta) ute.add(b); else ute.delete(b) }
/** Alla hem på en gång, också om det syns: i ett lopp ska det som man kan köra på stå där det står. */
export function allaHem() { ute.clear(); genast = true }
/** Kan bilen åka i väg nu utan att den försvinner från uppfarten medan någon tittar? */
export const kanAka = (b: Grannbil) => !sedda.has(b)

/** 66:ans röda, som annars bara ritas i sitt eget material (material.ts). */
const ROD = { kant: [0.12, 0.001, 0.009], rakt: [0.47, 0.0045, 0.03], metall: 0.72 }
/** Fjärrmodellen med sin lack, flyttad av M. `sno` = den får ett täcke på vintern. */
export function fjarrgeometri(o: Mesh, lack: Lack, M: Matrix4, sno = true): BufferGeometry {
  const a = o.geometry.attributes, n = a.position.count, S = o.scale.x, P = new Float32Array(n * 3), N = new Float32Array(n * 3), farg = new Uint8Array(n * 4), egen = new Uint8Array(n * 4), v = new Vector3(), { kant, rakt, metall } = lack === 'rod' ? ROD : LACKER[lack]
  for (let i = 0; i < n; i++) {
    const y = v.fromBufferAttribute(a.position, i).multiplyScalar(S).y, ar = a.uv.getY(i)
    v.applyMatrix4(M).toArray(P, i * 3)
    v.fromBufferAttribute(a.normal, i).transformDirection(M).toArray(N, i * 3)
    for (let k = 0; k < 3; k++) farg[i * 4 + k] = Math.round(255 * (ar > 0.5 ? Math.sqrt(kant[k] * 0.25 + rakt[k] * 0.75) : a.color.getComponent(i, k)))
    farg[i * 4 + 3] = Math.round(255 * a.color.getW(i))
    const t = Math.min(1, Math.max(0, (0.6 - y) / 0.5))
    egen.set([ar > 0.5 ? metall * 255 : a.uv.getX(i) * 255, +sno * a.uv1.getX(i) * 255, a.uv1.getY(i) * 255, t * t * (3 - 2 * t) * 255], i * 4)
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(P, 3)).setAttribute('normal', new BufferAttribute(N, 3)).setAttribute('farg', new BufferAttribute(farg, 4, true)).setAttribute('egen', new BufferAttribute(egen, 4, true))
    .setIndex(new BufferAttribute(new Uint32Array(o.geometry.index!.array), 1))
}

/** Var bilen står: på fyra hjul, med markens lutning. Origo mitt mellan axlarna. */
function uppstalld({ x, z, yaw }: Pick<Grannbil, 'x' | 'z' | 'yaw'>, m: Bilmatt): Matrix4 {
  const s = Math.sin(yaw), c = Math.cos(yaw), t = tillMitten(m), ox = x - s * t, oz = z - c * t, A = m.axelavstand / 2, B = m.spar, y = (a: number, f: number) => hojd(ox + c * a + s * f, oz - s * a + c * f)
  const [fv, fh, bv, bh] = [y(B, A), y(-B, A), y(B, -A), y(-B, -A)], lut = -Math.atan((fv + fh - bv - bh) / (4 * A)), kant = Math.atan((fv + bv - fh - bh) / (4 * B))
  return new Matrix4().compose(new Vector3(ox, (fv + fh + bv + bh) / 4, oz), new Quaternion().setFromEuler(new Euler(lut, yaw, kant, 'YXZ')), new Vector3(1, 1, 1))
}

/** Rutan med den mjuka skuggan, lagd efter marken så att den inte sjunker ner i en backe. */
function skugggeometri({ x, z, yaw }: Grannbil, m: Bilmatt): BufferGeometry {
  const NX = 4, NZ = 8, s = Math.sin(yaw), c = Math.cos(yaw), P: number[] = [], L: number[] = [], K: number[] = [], ix: number[] = [], t = tillMitten(m)
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const a = (i / NX - 0.5) * (m.bredd + 0.9), f = (j / NZ - 0.5) * (m.langd + 0.9), wx = x + c * a + s * f, wz = z - s * a + c * f, k = j * (NX + 1) + i
    P.push(wx, hojd(wx, wz) + 0.008, wz); L.push(a, f, m.axelavstand / 2 - t, -m.axelavstand / 2 - t); K.push(m.bredd / 2, m.langd / 2, m.spar)
    if (i < NX && j < NZ) ix.push(k, k + NX + 1, k + 1, k + 1, k + NX + 1, k + NX + 2)
  }
  const attr = (v: number[], n: number) => new BufferAttribute(new Float32Array(v), n)
  return new BufferGeometry().setAttribute('position', attr(P, 3)).setAttribute('normal', attr(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)).setAttribute('lokal', attr(L, 4)).setAttribute('kropp', attr(K, 3)).setIndex(new BufferAttribute(new Uint32Array(ix), 1))
}

export async function skapaGrannbilar(ctx: Sammanhang): Promise<Del> {
  const l = new Lan(), grupp = new Group(), fil = await l.fil('fjarr'), grans = NARA[ctx.kvalitet], M = GRANNBILAR.map((b) => uppstalld(b, BILMATT[b.modell]))
  grupp.name = 'grannbilar'
  const delar = GRANNBILAR.map((b, i) => fjarrgeometri(fil[b.modell], b.lack, M[i])), skuggor = GRANNBILAR.map((b) => skugggeometri(b, BILMATT[b.modell]))
  const fjarr = new Samnat(delar, fjarrMaterial()), mjuk = new Samnat(skuggor, skuggMaterialMang()), TOM: Uint32Array[] = []
  mjuk.mesh.receiveShadow = false; mjuk.mesh.renderOrder = 1
  grupp.add(fjarr.mesh, mjuk.mesh)
  let kastad = false

  const bilar = GRANNBILAR.map((b, i) => {
    const plats = new Group(), kropp = new Mesh(fil[`${b.modell}_skugga`].geometry, l.material('skuggkropp'))
    plats.name = `${b.nr} ${b.modell}`
    M[i].decompose(plats.position, plats.quaternion, plats.scale)
    kropp.scale.copy(fil[`${b.modell}_skugga`].scale)
    kropp.castShadow = true; kropp.layers.set(SKUGGLAGER)
    plats.add(kropp); grupp.add(plats)
    return { b, plats, kropp, fjarrix: fjarr.bitar[i].ix, mjukix: mjuk.bitar[i].ix, nat: null as Group | null, sno: null as Mesh | null, fin: null as { nat: Group; sno: Mesh } | null, finHamtad: false, finNara: false, hamtad: false, nara: false, borta: false }
  })
  type En = (typeof bilar)[number]
  const egna: BufferGeometry[] = [], synfalt = new Frustum(), vy = new Matrix4()
  const hamta = async (q: En) => {
    q.hamtad = true
    const { modell, lack } = q.b
    try {
      const fil = await l.fil(`${grannfil(modell)}_lag`)
      if (kastad) return l.lamna()
      const detalj = vanligDetalj(fil.detalj, modell), nat = natur(fil, lack, l, { skugga: false, detalj })
      egna.push(detalj)
      q.sno = nat.sno
      q.nat = new Group().add(...Object.values(nat))
      q.nat.visible = false
      q.plats.add(q.nat)
      q.plats.updateMatrixWorld(true)
      q.plats.traverse((o) => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false })
    } catch (e) { console.warn(`${modell}: den riktiga modellen saknas, den enkla används`, e) }
  }

  const hamtaFin = async (q: En) => {
    q.finHamtad = true
    const { modell, lack } = q.b
    try {
      const fil = await l.fil(`${grannfil(modell)}_hog`, 'hog')
      if (kastad) return l.lamna()
      const detalj = vanligDetalj(fil.detalj, modell), nat = natur(fil, lack, l, { skugga: false, detalj }), grupp = new Group().add(...Object.values(nat))
      egna.push(detalj)
      grupp.visible = false
      q.plats.add(grupp)
      q.plats.updateMatrixWorld(true)
      grupp.traverse((o) => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false })
      q.fin = { nat: grupp, sno: nat.sno }
    } catch (e) { console.warn(`${modell}: den fina modellen saknas, den lätta används`, e) }
  }

  const uppdatera = (_dt: number, _tid: number, kamera: Camera) => {
    let narmast = Infinity, bytt = false
    kamera.updateWorldMatrix(true, false)
    synfalt.setFromProjectionMatrix(vy.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse))
    bilar.forEach((q, i) => {
      const d = bildavstand(q.plats, kamera), sedd = d < OSEDD && synfalt.intersectsSphere(fjarr.bitar[i].klot), vill = ute.has(q.b)
      if (sedd) sedda.add(q.b); else sedda.delete(q.b)
      if (q.borta !== vill && (!sedd || genast)) { q.borta = vill; if (vill) tomma.add(q.b); else tomma.delete(q.b) }
      const { borta } = q
      narmast = Math.min(narmast, d)
      if (!q.hamtad && d < grans + FORSPRANG && !borta) void hamta(q)
      // En bil i taget: första gången ska näten upp till grafikkortet, och på 38 står det två
      const nara = !!q.nat && !borta && d < grans + (q.nara ? TROGHET : 0) && (q.nara || !bytt)
      bytt ||= nara && !q.nara
      q.nara = nara
      if (ctx.kvalitet === 'hog' && FINA.includes(q.b.modell) && !q.finHamtad && d < NARA_FIN + FORSPRANG && !borta) void hamtaFin(q)
      q.finNara = nara && !!q.fin && d < NARA_FIN + (q.finNara ? TROGHET : 0)
      if (q.nat) q.nat.visible = q.nara && !q.finNara
      if (q.sno) q.sno.visible = uSno.value > 0.02
      if (q.fin) { q.fin.nat.visible = q.finNara; q.fin.sno.visible = uSno.value > 0.02 }
      q.kropp.visible = !borta
      fjarr.bitar[i].ix = q.nara || borta ? TOM : q.fjarrix
      mjuk.bitar[i].ix = borta ? TOM : q.mjukix
    })
    genast = false
    fjarr.uppdatera(kamera)
    mjuk.mesh.visible = narmast < SKUGGA_SYNS
    if (mjuk.mesh.visible) mjuk.uppdatera(kamera)
  }
  return {
    grupp, uppdatera,
    kasta() { kastad = true; sedda.clear(); tomma.clear(); l.lamna(); for (const o of [fjarr.mesh, mjuk.mesh]) { o.geometry.dispose(); (o.material as { dispose(): void }).dispose() } for (const g of [...delar, ...skuggor, ...egna]) g.dispose() }
  }
}

/** Mitten på strålkastaren på bilens vänstra sida (+x), utläst ur lampmasken utom ljuslisten mellan lyktorna och dimljusen. */
function stralkastaren(o: Mesh) {
  const { position: p, uv } = o.geometry.attributes, S = o.scale.x, mitt = new Vector3(), v = new Vector3()
  let n = 0
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).multiplyScalar(S); if (uv.getY(i) > 0.5 && v.z > 0 && v.x > 0.45 && v.y > 0.5) { mitt.add(v); n++ } }
  return mitt.divideScalar(Math.max(1, n))
}
/** Var föraren sitter, i modellens mått: stolen och ratten är uppmätta i filerna. */
const FORARPLATS: Record<BilModell, Forarplats> = {
  mini: { x: 0.34, huvud: [1.17, -0.16], ratt: [0.85, 0.47] }, passatgte: { x: 0.375, huvud: [1.165, -0.2], ratt: [0.93, 0.45] }, passat: { x: 0.37, huvud: [1.15, -0.22], ratt: [0.92, 0.43] },
  xc60: { x: 0.37, huvud: [1.32, -0.02], ratt: [0.97, 0.4] }, model3: { x: 0.37, huvud: [1.14, -0.2], ratt: [0.87, 0.42] }, modelY: { x: 0.375, huvud: [1.27, -0.2], ratt: [0.92, 0.49] }
}
/** De som går på bensin, så att avgaserna syns i kylan. De andra kör på el i villakvarter. */
const BENSIN: BilModell[] = ['mini', 'passat']

/**
 * En granne som är ute och kör: samma bil som på uppfarten, men med hjul som rullar och svänger och utan snötäcke, redo för trafiken i varld/liv.
 * Skuggan, skenet på vägen och avgaserna är desamma som på de andra bilarna där. `lack` behövs bara om bilen har en annan färg än grannens.
 */
export async function laddaGrannbil(modell: BilModell, ctx: Sammanhang, lack: Lack = GRANNBILAR.find((b) => b.modell === modell)?.lack ?? BILMATT[modell].lack): Promise<Fordon> {
  const l = new Lan(), m = BILMATT[modell], niva = ctx.kvalitet === 'hog' && FINA.includes(modell) ? 'hog' : 'lag', [fil, enkla] = await Promise.all([l.fil(`${grannfil(modell)}_${niva}`), l.fil('fjarr')]), t = tillMitten(m), L = m.langd / 2, kor = new Vector4(), lykta = stralkastaren(fil.detalj)
  const kropp = new Group(), detalj = vanligDetalj(fil.detalj, modell, true), { sno: _, ...nat } = natur(fil, lack, l, { rullar: true, skugga: false, detalj }), nara = new Group().add(...Object.values(nat))
  const geo = fjarrgeometri(enkla[modell], lack === 'rod' ? 'vit' : lack, new Matrix4(), false), langt = new Mesh(geo, fjarrMaterial())
  lykta.z -= t
  const f = maskin(ctx, {
    matt: fordonsmatt(modell), bak: -L, framme: L, spar: m.spar, stral: lykta.x, nar: 17, mjukhet: [0, 0],
    grans: [NARA[ctx.kvalitet], 170], // föraren kommer samtidigt som de genomskinliga rutorna
    bygg({ tat, glas }, niva) {
      if (niva) { const { x, huvud: [hy, hz], ratt: [ry, rz] } = FORARPLATS[modell]; forare(tat, { x, huvud: [hy, hz - t], ratt: [ry, rz - t] }, modell.length) } // på håll är rutorna täta
      if (niva && BENSIN.includes(modell)) rok(glas, new Vector3(m.bredd / 2 - 0.45, 0.3, -L - 0.03), new Vector3(0, 0.16, -0.55), 6, { f: 0xc9ced6, tat: 0.2, stor: 0.34, liv: 1.7 })
      glas.spegla(() => gloria(glas, lykta, new Vector3(0, 0, 1), 0xfff1dc, 0.2, 0.55))
    },
    varje(v) { v.extra.y *= Math.max(0, 1 - Math.abs(v.kropp.w) / 9) }
  }), bort: Object3D[] = []
  f.grupp.traverse((o) => { if (o.name === 'tat' && !(o as Mesh).geometry.index!.count) bort.push(o) }) // karossen kommer härifrån, bara föraren ligger där
  for (const o of bort) o.removeFromParent()
  Object.assign(nat.detalj.userData, { kor, nav: new Vector4(m.hjulradie, m.axelavstand / 2, m.spar, 0) })
  langt.receiveShadow = true
  kropp.position.z = -t // fordonens origo är mitt under bilen, modellernas mitt mellan axlarna
  kropp.add(nara, langt)
  f.grupp.name = `grannbil ${modell}`
  f.grupp.add(kropp)
  return {
    grupp: f.grupp, sate: null, matt: f.matt,
    uppdatera(dt, k, avstand) {
      f.uppdatera(dt, k, avstand)
      const { ror, lampor } = f.lagen
      kor.set((ror.x / m.hjulradie) % (Math.PI * 2), ror.y, lampor.y, lampor.z - lampor.w)
      nat.detalj.userData.lampa = lampor.x
      nara.visible = avstand < NARA[ctx.kvalitet] + (nara.visible ? TROGHET : 0)
      langt.visible = !nara.visible
    },
    kasta() { f.kasta(); l.lamna(); detalj.dispose(); geo.dispose(); (langt.material as Material).dispose() }
  }
}
