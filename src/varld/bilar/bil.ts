import { BufferAttribute, BufferGeometry, Group, Line3, LoadingManager, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector3, type Camera, type Material, type Object3D } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { SKUGGLAGER, uSno } from '../miljo'
import type { Sammanhang } from '../typer'
import { detaljMaterial, glasMaterial, lackMaterial, skuggMaterial, snoMaterial } from './material'
import { BILMATT, tillMitten, type BilModell, type Bilmatt, type Lack } from './matt'

export { BILMATT, type BilModell } from './matt'

export interface Bil {
  /** Origo mitt mellan axlarna i marknivå, nosen mot +Z, y upp. */
  grupp: Group
  matt: Bilmatt
  /** 0 = släckt, 1 = tänt. */
  sattLampor(styrka: number): void
  /** Avstånd från kameran till bilens mitt, omräknat till 50 graders bildvinkel: samma tal ger lika stor bil i bilden. */
  avstand(kamera: Camera): number
  /** Snötäcket syns när uSno är över noll, och den fina modellen när kameran är närmare än `grans` meter. Anropa varje bild.
   *  `slat` = så långt bort att den enkla formen (`enkel`) räcker. Utelämnad = som förra gången. */
  uppdatera(avstand?: number, grans?: number, slat?: boolean): void
  /** Den enkla formen från fjärrmodellen, om bilen har en. */
  enkel?: Mesh
  kasta(): void
}

/** Den fina modellen har en egen kö: sidan visas utan att vänta på den. */
const laddare = { lag: new GLTFLoader(), hog: new GLTFLoader(new LoadingManager()) }
/** Filerna och materialen hör ihop, men filerna byter inte namn: fråga alltid efter den nya. Laddskärmen räknar med dem. */
async function hamta(url: string, l: GLTFLoader) {
  l.manager.itemStart(url)
  try {
    const svar = await fetch(url, { cache: 'no-cache' })
    if (!svar.ok) throw new Error(`${svar.status} ${url}`)
    return await l.parseAsync(await svar.arrayBuffer(), '')
  } catch (e) { l.manager.itemError(url); throw e } finally { l.manager.itemEnd(url) }
}
const TROGHET = 1.5 // meter: så mycket längre bort måste kameran innan den lätta modellen kommer tillbaka

// --- Det som bilarna delar -----------------------------------------------------------------------------------------------------------------
const lan = new Map<string, { n: number; v: unknown; kasta(): void }>()
/** Nät och material som flera bilar använder. Görs första gången och tas bort när den sista lämnat tillbaka sitt. */
export function lana<T>(nyckel: string, skapa: () => T, kasta: (v: T) => void): T {
  let l = lan.get(nyckel)
  if (!l) { const v = skapa(); lan.set(nyckel, (l = { n: 0, v, kasta: () => kasta(v) })) }
  l.n++
  return l.v as T
}
export function lamna(nyckel: string) { const l = lan.get(nyckel); if (l && !--l.n) { lan.delete(nyckel); l.kasta() } }

const MATERIAL = {
  rod: () => lackMaterial('rod'), lack: () => lackMaterial('ovriga'), detalj: () => detaljMaterial(), rullar: () => detaljMaterial(true),
  glas: () => glasMaterial(), sno: () => snoMaterial(), skuggkropp: () => new MeshBasicNodeMaterial()
}
/** Hur långt varje hörn i vindrutan (alfa 1) har till rutans kant, i den blå kanalen: 1 = 60 cm. Där inne går den svarta tryckta randen (se glasMaterial). */
function tryckkant(o: Mesh) {
  const { color: c, position: p } = o.geometry.attributes, ix = o.geometry.index!, S = o.scale.x, kanter = new Map<string, [number, number]>(), rutan = new Set<number>()
  const id = (i: number) => `${Math.round(p.getX(i) * 9999)},${Math.round(p.getY(i) * 9999)},${Math.round(p.getZ(i) * 9999)}`
  for (let t = 0; t < ix.count; t += 3) if (c.getW(ix.getX(t)) > 0.8) for (let k = 0; k < 3; k++) {
    // En kant som bara en triangel har ligger ytterst
    const i = ix.getX(t + k), j = ix.getX(t + ((k + 1) % 3)), a = id(i), b = id(j), n = a < b ? `${a} ${b}` : `${b} ${a}`
    rutan.add(i)
    if (!kanter.delete(n)) kanter.set(n, [i, j])
  }
  const bitar = [...kanter.values()].map(([i, j]) => new Line3(new Vector3().fromBufferAttribute(p, i), new Vector3().fromBufferAttribute(p, j))), h = new Vector3(), q = new Vector3()
  for (const i of rutan) { h.fromBufferAttribute(p, i); c.setZ(i, Math.min(1, (Math.min(...bitar.map((l) => l.closestPointToPoint(h, true, q).distanceTo(h))) * S) / 0.6)) }
}

/** Håller reda på vad en bil lånat. */
export class Lan {
  #tagna: string[] = []
  material(namn: keyof typeof MATERIAL): Material { this.#tagna.push(namn); return lana<Material>(namn, MATERIAL[namn], (m) => m.dispose()) }
  /** En fil i tillgangar/modeller/bilar. Näten har namnen lack, detalj, glas, sno och skuggkropp. */
  async fil(namn: string, ko: keyof typeof laddare = 'lag'): Promise<Record<string, Mesh>> {
    const nyckel = `${namn}.glb`
    this.#tagna.push(nyckel)
    const svar = lana(nyckel, async () => {
      const { scene } = await hamta(`${import.meta.env.BASE_URL}tillgangar/modeller/bilar/${nyckel}`, laddare[ko]), nat: Record<string, Mesh> = {}
      scene.traverse((o) => { if (o instanceof Mesh) { (o.material as Material).dispose(); nat[o.userData.name as string] = o } })
      if (nat.glas) tryckkant(nat.glas)
      return nat
    }, (p) => p.then((nat) => Object.values(nat).forEach((o) => o.geometry.dispose()), () => {}))
    return svar
  }
  lamna() { this.#tagna.splice(0).forEach(lamna) }
}

/** En bils nät, redo att ritas. `rullar` = hjulen vrids efter userData.kor (se detaljMaterial). */
export function natur(nat: Record<string, Mesh>, lack: Lack, l: Lan, o: { rullar?: boolean; skugga?: boolean; detalj?: BufferGeometry } = {}): Record<string, Mesh> {
  const ut: Record<string, Mesh> = {}
  for (const namn of ['lack', 'detalj', 'glas', 'sno', ...(o.skugga === false ? [] : ['skuggkropp'])]) {
    const k = nat[namn], m = new Mesh(namn === 'detalj' && o.detalj ? o.detalj : k.geometry, l.material(namn === 'lack' && lack === 'rod' ? 'rod' : namn === 'detalj' && o.rullar ? 'rullar' : (namn as 'lack')))
    m.name = namn
    m.position.copy(k.position); m.quaternion.copy(k.quaternion); m.scale.copy(k.scale)
    m.receiveShadow = namn !== 'glas'
    if (namn === 'lack') m.userData.lack = lack
    if (namn === 'detalj') m.userData.lampa = 0
    if (namn === 'glas') { m.renderOrder = 3; m.userData.vindruta = k.userData.vindruta }
    if (namn === 'skuggkropp') { m.castShadow = true; m.layers.set(SKUGGLAGER) }
    ut[namn] = m
  }
  return ut
}

const MARKEN: [r: number, g: number, b: number, rahet: number, ar: (x: number, y: number, z: number) => boolean][] = [
  [26, 26, 26, 89, (_, y) => y < 0.9], [28, 54, 149, 87, () => true], // texten och det blå fältet på skylten
  [20, 20, 21, 15, (x, _, z) => Math.abs(x) < 0.2 && z < -2.2], [216, 216, 219, 36, (x, _, z) => Math.abs(x) < 0.03 && z > 2.1], // bokstäver och märke
  [32, 32, 33, 51, (_, y, z) => y > 0.95 && z < -2.1] // kolfibervingen på 66:ans Performance
]
/**
 * 66:ans Teslor är beställda med egna skyltar, och Model 3:an är en Performance. Grannarnas är vanliga: samma hörn som i filen, men utan vinge, skyltext och märken,
 * och med grå bromsok. Bilar byggda utan sådant kommer tillbaka som de är, utom att hjulmasken tas bort om hjulen ändå står stilla.
 */
export function vanligDetalj(o: Mesh, modell: BilModell, rullar = false): BufferGeometry {
  const g = o.geometry, ut = new BufferGeometry(), S = o.scale.x, c = g.attributes.color, p = g.attributes.position, ix = g.index!, tesla = modell === 'model3' || modell === 'modelY'
  for (const [k, a] of Object.entries(g.attributes)) if (k !== 'uv1' || rullar) ut.setAttribute(k, a)
  ut.boundingSphere = g.boundingSphere; ut.boundingBox = g.boundingBox
  if (!tesla) return ut.setIndex(ix)
  const n = p.count, farg = new Uint8Array(n * 4), bort = new Uint8Array(n), b = (v: number) => Math.round(v * 255)
  for (let i = 0; i < n; i++) {
    const [r, gr, bl, ra] = [b(c.getX(i)), b(c.getY(i)), b(c.getZ(i)), b(c.getW(i))], x = p.getX(i) * S, y = p.getY(i) * S, z = p.getZ(i) * S
    farg.set(r > 150 && gr < 40 && y < 0.55 && Math.abs(z) < 1.75 ? [72, 72, 74, 120] : [r, gr, bl, ra], i * 4)
    bort[i] = +MARKEN.some(([R, G, B, A, ar]) => r === R && gr === G && bl === B && ra === A && ar(x, y, z))
  }
  const kvar: number[] = []
  for (let t = 0; t < ix.count; t += 3) if (!bort[ix.getX(t)]) kvar.push(ix.getX(t), ix.getX(t + 1), ix.getX(t + 2))
  ut.setAttribute('color', new BufferAttribute(farg, 4, true)).setIndex(kvar)
  if (rullar) {
    // Vad som är hjul står inte i filen: allt utanför bromsen som ryms inom däcket
    const { hjulradie: R, axelavstand, spar } = BILMATT[modell], hjul = new Uint8Array(n * 2)
    for (let i = 0; i < n; i++) { const x = Math.abs(p.getX(i) * S), dy = p.getY(i) * S - R, dz = Math.abs(p.getZ(i) * S) - axelavstand / 2; if (x > spar - 0.13 && x < spar + 0.14 && Math.hypot(dy, dz) < R + 0.006) hjul[i * 2] = 255 }
    ut.setAttribute('uv1', new BufferAttribute(hjul, 2, true))
  }
  return ut
}

const har = new Vector3(), oga = new Vector3()
/** Se Bil.avstand. */
export const bildavstand = (o: Object3D, kamera: Camera) => (o.getWorldPosition(har).distanceTo(kamera.getWorldPosition(oga)) * 2.145) / kamera.projectionMatrix.elements[5]

/** Den mjuka skuggan under bilen, i bilens egen ram. */
export function mjukSkugga(matt: Bilmatt) {
  const o = new Mesh(new PlaneGeometry(matt.bredd + 0.9, matt.langd + 0.9).rotateX(-Math.PI / 2), skuggMaterial(matt.langd, matt.bredd, [matt.axelavstand / 2, -matt.axelavstand / 2], matt.spar))
  o.position.set(0, 0.006, tillMitten(matt))
  o.renderOrder = 1
  return o
}

/** En av 66:ans bilar. */
export async function laddaBil(modell: 'model3' | 'modelY', ctx: Sammanhang): Promise<Bil> {
  const matt = BILMATT[modell], grupp = new Group(), l = new Lan(), lampor: Mesh[] = []
  let kastad = false
  grupp.name = modell

  /** Lack, detalj, glas och snö i varsitt nät, och en grov, sluten kropp som bara syns i skuggkartorna. */
  const hamta = async (niva: 'hog' | 'lag') => {
    const nat = natur(await l.fil(`${modell}_${niva}`, niva), matt.lack, l), del = new Group().add(...Object.values(nat))
    if (kastad) l.lamna()
    lampor.push(nat.detalj)
    grupp.add(del)
    return { del, sno: nat.sno }
  }

  const latt = await hamta('lag')
  let fin: typeof latt | undefined, nara = false
  if (ctx.kvalitet === 'hog') hamta('hog').then((f) => { fin = f; f.del.visible = false }, (fel) => console.warn(`${modell}: den fina modellen saknas, den lätta används`, fel))

  const skugga = mjukSkugga(matt)
  grupp.add(skugga)

  let pahall = false
  const uppdatera = (avstand?: number, grans = 8, slat?: boolean) => {
    pahall = slat ?? pahall
    if (avstand !== undefined && fin) {
      if (nara ? avstand > grans + TROGHET : avstand < grans) nara = !nara
      fin.del.visible = nara
      latt.del.visible = !nara
    }
    latt.sno.visible = uSno.value > 0.02
    if (fin) fin.sno.visible = latt.sno.visible
    // Näten göms ett och ett: skuggkroppen i samma grupp ska fortsätta skugga
    const enkel = bil.enkel
    if (!enkel) return
    enkel.visible = pahall
    for (const d of [latt, fin]) if (d) for (const o of d.del.children) if (o.name !== 'skuggkropp') o.visible = !pahall && (o !== d.sno || uSno.value > 0.02)
  }
  const bil: Bil = {
    grupp, matt, uppdatera,
    avstand: (kamera) => bildavstand(grupp, kamera),
    sattLampor(s) { for (const o of lampor) o.userData.lampa = s },
    kasta() { kastad = true; l.lamna(); skugga.geometry.dispose(); (skugga.material as Material).dispose() }
  }
  uppdatera()
  return bil
}
