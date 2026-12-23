/**
 * Många delar i ett nät och ett ritanrop. Ett ritanrop kostar processorn lika mycket hur litet nätet än är, och mest i en mobil.
 * Delarna delar hörn, och indexlistan packas om när andra delar kommer i bild, så att det som är utom synhåll ändå inte ritas.
 */
import { BufferAttribute, BufferGeometry, Frustum, Matrix4, Mesh, Vector3, type Camera, type Material, type Sphere, type TypedArray } from 'three/webgpu'
import { SKUGGLAGER } from '../miljo'

/** `ix` = indexlistorna som ritas när delen är i bild. Byt hela raden för att rita något annat. */
export interface Bit { klot: Sphere; ix: Uint32Array[]; ritad?: Uint32Array[] }

const synfalt = new Frustum(), M = new Matrix4(), oga = new Vector3()

export class Samnat {
  readonly mesh: Mesh
  /** En per geometri, i samma ordning. Från början ritas hela delen. */
  readonly bitar: Bit[]
  private n = 0
  constructor(delar: BufferGeometry[], m: Material) {
    const g = new BufferGeometry(), alla = new Uint32Array(delar.reduce((s, d) => s + d.index!.count, 0))
    for (const [k, a] of Object.entries(delar[0].attributes)) {
      const rader = delar.map((d) => d.attributes[k].array), ut = new (a.array.constructor as new (n: number) => TypedArray)(rader.reduce((s, r) => s + r.length, 0))
      let n = 0
      for (const r of rader) { ut.set(r, n); n += r.length }
      g.setAttribute(k, new BufferAttribute(ut, a.itemSize, a.normalized))
    }
    let n = 0, bas = 0
    this.bitar = delar.map((d) => {
      const fran = n, I = d.index!.array
      for (let i = 0; i < I.length; i++) alla[n++] = bas + I[i]
      bas += d.attributes.position.count
      if (!d.boundingSphere) d.computeBoundingSphere()
      return { klot: d.boundingSphere!, ix: [alla.subarray(fran, n)] }
    })
    g.setIndex(new BufferAttribute(alla.slice(), 1)) // inte DynamicDrawUsage: då skickar three hela listan till grafikkortet varje bild
    this.mesh = new Mesh(g, m); this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false; this.mesh.receiveShadow = true
  }
  /** Ett nät som bara ritas i solens skuggkartor. De ser andra delar än kameran, så det kan inte vara samma nät. */
  skugga({ klot }: Pick<Bit, 'klot'>, ix: Uint32Array): Mesh {
    const g = new BufferGeometry(), o = new Mesh(g, this.mesh.material)
    for (const [k, a] of Object.entries(this.mesh.geometry.attributes)) g.setAttribute(k, a)
    g.setIndex(new BufferAttribute(ix, 1)); g.boundingSphere = klot
    o.castShadow = true; o.matrixAutoUpdate = false; o.layers.set(SKUGGLAGER)
    return o
  }
  /** Skuggnät för alla delar, `ix` i samma ordning som bitarna. Grannar i en ruta på 70 m delar ett. */
  skuggor(ix: (Uint32Array | undefined)[]): Mesh[] {
    const rutor = new Map<string, { klot: Sphere; ix: Uint32Array[] }>()
    for (const [i, { klot }] of this.bitar.entries()) {
      const l = ix[i], id = `${Math.floor(klot.center.x / 70)},${Math.floor(klot.center.z / 70)}`, r = rutor.get(id)
      if (l && r) { r.klot.union(klot); r.ix.push(l) } else if (l) rutor.set(id, { klot: klot.clone(), ix: [l] })
    }
    return [...rutor.values()].map((r) => {
      const alla = new Uint32Array(r.ix.reduce((s, l) => s + l.length, 0)); let n = 0
      for (const l of r.ix) { alla.set(l, n); n += l.length }
      return this.skugga(r, alla)
    })
  }
  uppdatera(kamera: Camera) {
    kamera.getWorldPosition(oga)
    synfalt.setFromProjectionMatrix(M.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse))
    const g = this.mesh.geometry, index = g.index as BufferAttribute, nya: Bit[] = [], langd = (l: Uint32Array[]) => l.reduce((s, q) => s + q.length, 0)
    let om = false, onodigt = 0
    for (const b of this.bitar) if (synfalt.intersectsSphere(b.klot)) { if (!b.ritad) nya.push(b); else if (b.ritad !== b.ix) om = true } else if (b.ritad) onodigt += langd(b.ritad)
    // Det som kommer i bild läggs sist, så att bara det skickas till grafikkortet. Det som gått ur bild ligger kvar tills det blivit en fjärdedel av allt som ritas
    if (om || onodigt > this.n / 4) { this.n = nya.length = 0; for (const b of this.bitar) if (synfalt.intersectsSphere(b.klot)) nya.push(b); else b.ritad = undefined; index.clearUpdateRanges() } else if (!nya.length) return
    const fran = this.n, d = (b: Bit) => b.klot.center.distanceTo(oga) - b.klot.radius
    // Det närmaste först, så att det som skyms av det inte behöver färgläggas
    for (const b of nya.sort((a, b) => d(a) - d(b))) { b.ritad = b.ix; for (const l of b.ix) { (index.array as Uint32Array).set(l, this.n); this.n += l.length } }
    g.setDrawRange(0, this.n)
    if (this.n > fran) { index.addUpdateRange(fran, this.n - fran); index.needsUpdate = true }
  }
  /** Ritar en enda triangel, så att materialet är byggt när nätet behövs igen. */
  vila() { this.mesh.geometry.setDrawRange(0, 3); this.n = 0; for (const b of this.bitar) b.ritad = undefined }
}
