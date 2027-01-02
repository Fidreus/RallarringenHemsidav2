/** Håller reda på alla exemplar av varje kloss: vilka som syns, hur täta de ska vara på sitt avstånd, och skriver dem till ritbuffertarna när kameran flyttats. */
import { BufferGeometry, Frustum, Group, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh, type MeshStandardNodeMaterial, Sphere, Vector3, type Camera } from 'three/webgpu'
import { SKUGGLAGER } from '../../miljo'
import { uVinter } from '../../vaxter/kort'
import { MJUK } from './material'
import type { Kloss } from './moduler'

const TAL = 16
/** Så många extra trianglar det får kosta att spara ett ritanrop. */
const IHOP = 5000
export interface Avstand {
  /** Alla kort ritas inom så många meter. */
  nara: number
  /** Hur fort de glesnar. */
  fall: number
  /** Klossen ritas inte alls längre bort än så här. */
  slut: number
  /** Andelen kort i de färdiga nivåerna, tätast först. */
  nivaer: number[]
}
/** `tri` = trianglar per exemplar, kort och ved. */
interface Buff { data: InstancedInterleavedBuffer; n: number; kort: Mesh; ved?: Mesh; tri: number }
/** Exemplarens mått för synfältet: mitt och radie. */
interface Sort { namn: string; data: Float32Array; klot: Float32Array; n: number; av: Avstand; buff: Buff[]; skugga?: Buff; utanfor?: (i: number) => void }

function nat(g: BufferGeometry, b: InstancedInterleavedBuffer, start: number, antal: number, m: MeshStandardNodeMaterial) {
  const i = new InstancedBufferGeometry()
  i.setIndex(g.index); for (const k of Object.keys(g.attributes)) i.setAttribute(k, g.getAttribute(k))
  ;['iA', 'iB', 'iC', 'iD'].forEach((k, q) => i.setAttribute(k, new InterleavedBufferAttribute(b, 4, q * 4)))
  i.setDrawRange(start, antal); i.instanceCount = 0; i.boundingSphere = new Sphere(new Vector3(), 1e5)
  const o = new Mesh(i, m); o.frustumCulled = false; o.receiveShadow = true; o.visible = false; o.renderOrder = 3 // efter lyktornas pölar och lastarens ljus, annars lyser stammarna en halvmeter upp
  return o
}

export class Flock {
  readonly grupp = new Group()
  private sorter: Sort[] = []
  private frustum = new Frustum(); private M = new Matrix4(); private klot = new Sphere()
  private fp = new Vector3(1e9, 0, 0); private fr = new Vector3(); private kp = new Vector3(); private kr = new Vector3(); private fx = 0; private fy = 0; private vinter = -1
  constructor(private kort: MeshStandardNodeMaterial, private ved: MeshStandardNodeMaterial, private skuggradie: number, private grovt = 0) {}
  /** `data` = 16 tal per exemplar (se material.ts), `klot` = x, y, z och radie. `skugga` = andelen kort i solens skugga, 0 = ingen. */
  lagg(namn: string, k: Kloss, data: number[], klot: number[], av: Avstand, skugga = 0, utanfor?: Sort['utanfor']) {
    const n = data.length / TAL
    if (!n) return
    const buffert = (andel: number, niva: number): Buff => {
      const data = new InstancedInterleavedBuffer(new Float32Array(n * TAL), TAL) // inte DynamicDrawUsage: då skickar three hela bufferten till grafikkortet varje bild
      const antal = Math.min(k.antal, Math.ceil(k.antal * andel)), o = nat(k.kort, data, 0, antal * 6, this.kort), w = k.ved
      const vn = w && Math.min(w.niva.length - 1, niva + this.grovt), v = w && nat(w.g, data, w.niva.slice(0, vn).reduce((a, b) => a + b, 0), w.niva[vn!], this.ved)
      this.grupp.add(o); if (v) this.grupp.add(v)
      return { data, n: 0, kort: o, ved: v, tri: antal * 2 + (v ? w!.niva[vn!] / 3 : 0) }
    }
    const s: Sort = { namn, data: new Float32Array(data), klot: new Float32Array(klot), n, av, buff: av.nivaer.map(buffert), utanfor }
    if (skugga) {
      s.skugga = buffert(skugga, 3)
      for (const o of [s.skugga.kort, s.skugga.ved]) if (o) { o.layers.set(SKUGGLAGER); o.castShadow = true; o.receiveShadow = false }
    }
    this.sorter.push(s)
  }
  /** Ger true när något skrivits om. `forst` körs innan urvalet börjar. */
  uppdatera(kamera: Camera, forst?: () => void): boolean {
    const { kp, kr, fp, fr, frustum, klot } = this, e = kamera.projectionMatrix.elements
    kamera.getWorldPosition(kp); kamera.getWorldDirection(kr)
    if (kp.distanceToSquared(fp) < 0.09 && kr.dot(fr) > 0.9992 && e[0] === this.fx && e[5] === this.fy && uVinter.value === this.vinter) return false
    forst?.()
    fp.copy(kp); fr.copy(kr); this.fx = e[0]; this.fy = e[5]; this.vinter = uVinter.value as number
    frustum.setFromProjectionMatrix(this.M.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse))
    // Avstånden gäller 60 graders bildvinkel: vidvinkel gör allt mindre i bild, tele större
    const zoom = Math.min(3, Math.max(0.6, e[5] / 1.73))
    for (const s of this.sorter) {
      const { data, klot: K, av, buff, skugga } = s
      for (const b of buff) b.n = 0
      if (skugga) skugga.n = 0
      for (let i = 0; i < s.n; i++) {
        const x = K[i * 4], y = K[i * 4 + 1], z = K[i * 4 + 2], r = K[i * 4 + 3], dx = x - kp.x, dz = z - kp.z, h = Math.max(0, kp.y - y - r), plan = Math.sqrt(dx * dx + dz * dz), d = Math.sqrt(plan * plan + h * h) / zoom
        if (skugga && plan < this.skuggradie) this.skriv(skugga, data, i, 0.3)
        klot.center.set(x, y, z); klot.radius = r + 0.4 + d * 0.05
        if (!frustum.intersectsSphere(klot)) continue
        if (d > av.slut) { s.utanfor?.(i); continue }
        // Mot slutet krymper även de sista korten bort
        const f = Math.min(1, (Math.max(d, av.nara) / av.nara) ** -av.fall) * Math.min(1, (av.slut - d) / (av.slut * 0.12) + (s.utanfor ? 1 : 0.02)); let q = 0
        while (q + 1 < buff.length && av.nivaer[q + 1] >= f * (1 + MJUK)) q++
        this.skriv(buff[q], data, i, Math.max(0.004, f))
      }
      // Några få exemplar i en gles nivå flyttar upp till den tätare. Bilden är densamma, för de överflödiga korten är redan nedkrympta av f, men det blir ett eller två ritanrop mindre. Veden räknas med: nära har ett träd tio tusen trianglar i grenarna
      for (let q = buff.length - 1; q > 0; q--) {
        const a = buff[q], b = buff[q - 1]
        if (a.n && b.n && a.n * (b.tri - a.tri) < IHOP) { (b.data.array as Float32Array).set((a.data.array as Float32Array).subarray(0, a.n * TAL), b.n * TAL); b.n += a.n; a.n = 0 }
      }
      for (const b of skugga ? [...buff, skugga] : buff) {
        for (const o of [b.kort, b.ved]) if (o) { (o.geometry as InstancedBufferGeometry).instanceCount = b.n; o.visible = b.n > 0 }
        if (b.n) { b.data.clearUpdateRanges(); b.data.addUpdateRange(0, b.n * TAL); b.data.needsUpdate = true }
      }
    }
    return true
  }
  private skriv(b: Buff, data: Float32Array, i: number, f: number) {
    const a = b.data.array as Float32Array, o = b.n++ * TAL
    for (let k = 0; k < TAL; k++) a[o + k] = data[i * TAL + k]
    a[o + 14] = f
  }
  kasta() { this.grupp.traverse((o) => (o as Mesh).geometry?.dispose()); this.kort.dispose(); this.ved.dispose() }
}
