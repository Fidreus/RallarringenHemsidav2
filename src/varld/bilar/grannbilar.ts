/**
 * Grannarnas bilar på uppfarterna (platser.ts). På håll är alla ett enda nät (fjarr.glb, byggt av verktyg/bilar_fjarr.mjs) som finns från första bilden.
 * Kommer kameran nära en bil hämtas dess riktiga modell, och byts in när den är hemma. 66:ans Teslor och grannarnas är samma filer och samma material.
 */
import { BufferAttribute, BufferGeometry, Euler, Group, Matrix4, Mesh, Quaternion, Vector3, Vector4, type Camera } from 'three/webgpu'
import { hojd } from '../gata/hojd'
import { Samnat } from '../gata/samnat'
import type { Fordon } from '../liv/typer'
import { SKUGGLAGER, uSno } from '../miljo'
import type { Del, Kvalitet, Sammanhang } from '../typer'
import { bildavstand, Lan, mjukSkugga, natur, vanligDetalj } from './bil'
import { fjarrMaterial, LACKER, skuggMaterialMang } from './material'
import { BILMATT, tillMitten, type Bilmatt, type BilModell, type Lack } from './matt'
import { GRANNBILAR, type Grannbil } from './platser'

/** Så nära (meter, se Bil.avstand) ritas den riktiga modellen. På längre håll skiljer de sig mindre än en bildpunkt eller två. */
const NARA: Record<Kvalitet, number> = { lag: 15, mellan: 24, hog: 38 }
const TROGHET = 2, FORSPRANG = 25 // meter: byter tillbaka senare än den byter in, och börjar hämta i god tid
const SKUGGA_SYNS = 110, OSEDD = 60

/** Bilar som är ute och kör: deras plats står tom. Den töms och fylls när ingen ser det, eller på långt håll. */
const ute = new Set<string>()
export const bilnyckel = (b: Pick<Grannbil, 'nr' | 'modell'>) => `${b.nr}${b.modell}`
export function sattUte(b: Pick<Grannbil, 'nr' | 'modell'>, borta: boolean) { if (borta) ute.add(bilnyckel(b)); else ute.delete(bilnyckel(b)) }

/** Fjärrmodellen med sin lack, flyttad av M. */
function fjarrgeometri(o: Mesh, lack: Exclude<Lack, 'rod'>, M: Matrix4): BufferGeometry {
  const a = o.geometry.attributes, n = a.position.count, S = o.scale.x, P = new Float32Array(n * 3), N = new Float32Array(n * 3), farg = new Uint8Array(n * 4), egen = new Uint8Array(n * 4), v = new Vector3(), { kant, rakt, metall } = LACKER[lack]
  for (let i = 0; i < n; i++) {
    const y = v.fromBufferAttribute(a.position, i).multiplyScalar(S).y, ar = a.uv.getY(i)
    v.applyMatrix4(M).toArray(P, i * 3)
    v.fromBufferAttribute(a.normal, i).transformDirection(M).toArray(N, i * 3)
    for (let k = 0; k < 3; k++) farg[i * 4 + k] = Math.round(255 * (ar > 0.5 ? Math.sqrt(kant[k] * 0.25 + rakt[k] * 0.75) : a.color.getComponent(i, k)))
    farg[i * 4 + 3] = Math.round(255 * a.color.getW(i))
    const t = Math.min(1, Math.max(0, (0.6 - y) / 0.5))
    egen.set([ar > 0.5 ? metall * 255 : a.uv.getX(i) * 255, a.uv1.getX(i) * 255, a.uv1.getY(i) * 255, t * t * (3 - 2 * t) * 255], i * 4)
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
  const delar = GRANNBILAR.map((b, i) => fjarrgeometri(fil[b.modell], b.lack as Exclude<Lack, 'rod'>, M[i])), skuggor = GRANNBILAR.map((b) => skugggeometri(b, BILMATT[b.modell]))
  const fjarr = new Samnat(delar, fjarrMaterial()), mjuk = new Samnat(skuggor, skuggMaterialMang()), TOM: Uint32Array[] = []
  mjuk.mesh.receiveShadow = false; mjuk.mesh.renderOrder = 1
  grupp.add(fjarr.mesh, mjuk.mesh)
  let kastad = false

  const bilar = GRANNBILAR.map((b, i) => {
    const plats = new Group(), kropp = new Mesh(fil[`${b.modell}_skugga`].geometry, l.material('skuggkropp'))
    plats.name = bilnyckel(b)
    M[i].decompose(plats.position, plats.quaternion, plats.scale)
    kropp.scale.copy(fil[`${b.modell}_skugga`].scale)
    kropp.castShadow = true; kropp.layers.set(SKUGGLAGER)
    plats.add(kropp); grupp.add(plats)
    return { b, plats, kropp, fjarrix: fjarr.bitar[i].ix, mjukix: mjuk.bitar[i].ix, nat: null as Group | null, sno: null as Mesh | null, hamtad: false, nara: false, borta: false }
  })
  type En = (typeof bilar)[number]
  const hamta = async (q: En) => {
    q.hamtad = true
    const { modell, lack } = q.b
    try {
      const fil = await l.fil(`${modell}_lag`)
      if (kastad) return l.lamna()
      const detalj = vanligDetalj(fil.detalj, modell), nat = natur(fil, lack, BILMATT[modell], l, { skugga: false, detalj })
      q.sno = nat.sno
      q.nat = new Group().add(...Object.values(nat))
      q.nat.visible = false
      q.plats.add(q.nat)
      q.plats.updateMatrixWorld(true)
      q.plats.traverse((o) => { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false })
    } catch (e) { console.warn(`${modell}: den riktiga modellen saknas, den enkla används`, e) }
  }

  const uppdatera = (_dt: number, _tid: number, kamera: Camera) => {
    let narmast = Infinity
    bilar.forEach((q, i) => {
      const d = bildavstand(q.plats, kamera), vill = ute.size > 0 && ute.has(q.plats.name)
      if (q.borta !== vill && (d > OSEDD || !fjarr.bitar[i].ritad)) q.borta = vill
      const { borta } = q
      narmast = Math.min(narmast, d)
      if (!q.hamtad && d < grans + FORSPRANG && !borta) void hamta(q)
      q.nara = !!q.nat && !borta && d < grans + (q.nara ? TROGHET : 0)
      if (q.nat) q.nat.visible = q.nara
      if (q.sno) q.sno.visible = uSno.value > 0.02
      q.kropp.visible = !borta
      fjarr.bitar[i].ix = q.nara || borta ? TOM : q.fjarrix
      mjuk.bitar[i].ix = borta ? TOM : q.mjukix
    })
    fjarr.uppdatera(kamera)
    mjuk.mesh.visible = narmast < SKUGGA_SYNS
    if (mjuk.mesh.visible) mjuk.uppdatera(kamera)
  }
  return {
    grupp, uppdatera,
    kasta() { kastad = true; l.lamna(); for (const o of [fjarr.mesh, mjuk.mesh]) { o.geometry.dispose(); (o.material as { dispose(): void }).dispose() } for (const g of [...delar, ...skuggor]) g.dispose() }
  }
}

/**
 * En granne som är ute och kör: samma bil som på uppfarten men med hjul som rullar och svänger, redo för trafiken i varld/liv. Bara den enkla formen på håll.
 * `lack` behövs bara om bilen har en annan färg än modellens vanliga.
 */
export async function laddaGrannbil(modell: BilModell, ctx: Sammanhang, lack: Lack = GRANNBILAR.find((b) => b.modell === modell)?.lack ?? BILMATT[modell].lack): Promise<Fordon> {
  const l = new Lan(), m = BILMATT[modell], [fil, enkla] = await Promise.all([l.fil(`${modell}_lag`), l.fil('fjarr')]), t = tillMitten(m), kor = new Vector4()
  const grupp = new Group(), kropp = new Group(), detalj = vanligDetalj(fil.detalj, modell, true), nat = natur(fil, lack, m, l, { rullar: true, skugga: false, detalj }), nara = new Group().add(...Object.values(nat))
  const geo = fjarrgeometri(enkla[modell], (lack === 'rod' ? 'vit' : lack), new Matrix4()), langt = new Mesh(geo, fjarrMaterial()), skugga = mjukSkugga(m), kastar = new Mesh(enkla[`${modell}_skugga`].geometry, l.material('skuggkropp'))
  Object.assign(nat.detalj.userData, { kor, nav: new Vector4(m.hjulradie, m.axelavstand / 2, m.spar, 0) })
  kastar.scale.copy(enkla[`${modell}_skugga`].scale); kastar.castShadow = true; kastar.layers.set(SKUGGLAGER)
  langt.receiveShadow = true
  // Fordonens origo är mitt under bilen, modellernas mitt mellan axlarna
  kropp.position.z = -t
  kropp.add(nara, langt, skugga, kastar)
  grupp.name = `grannbil ${modell}`
  grupp.add(kropp)
  return {
    grupp, sate: null, matt: { langd: m.langd, bredd: m.bredd, hjulbas: m.axelavstand, hojd: m.hojd, fram: m.axelavstand / 2 - t },
    uppdatera(dt, k, avstand) {
      kor.x = (kor.x + (k.fart * dt) / m.hjulradie) % (Math.PI * 2)
      kor.y = k.styr
      nat.detalj.userData.lampa = k.ljus
      nara.visible = avstand < NARA[ctx.kvalitet] + (nara.visible ? TROGHET : 0)
      langt.visible = !nara.visible
      nat.sno.visible = uSno.value > 0.02
      skugga.visible = avstand < SKUGGA_SYNS
    },
    kasta() { l.lamna(); geo.dispose(); for (const o of [langt, skugga]) (o.material as { dispose(): void }).dispose(); skugga.geometry.dispose() }
  }
}
