// Vad kameran ser av julen. Hela gatans pynt ligger i några få nät, och bara det som är nära nog och framför kameran läggs i det som ritas. Urvalet görs om när kameran har flyttat eller vridit sig en bit.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, Sphere, Vector3, type Camera, type Material } from 'three/webgpu'

/** Så långt får kameran flytta sig innan urvalet görs om, och så mycket får den vrida sig, i radianer. */
const STEG = 1.5, VRID = 0.16

/** En kon runt det kameran ser, med plats för rörelsen fram till nästa urval. */
export class Blick {
  readonly oga = new Vector3(1e6, 0, 0)
  private rikt = new Vector3(); private ny = new Vector3(); private nyrikt = new Vector3(); private c = -1; private s = 0; private v = new Vector3()
  /** Sant när urvalet måste göras om. */
  flyttad(kamera: Camera) {
    kamera.getWorldPosition(this.ny); kamera.getWorldDirection(this.nyrikt)
    const p = kamera.projectionMatrix.elements, halv = p[15] ? Math.PI : Math.atan(Math.hypot((1 + Math.abs(p[8])) / p[0], (1 + Math.abs(p[9])) / p[5])) + VRID * 1.7, c = halv > 1.5 ? -1 : Math.cos(halv)
    if (this.ny.distanceToSquared(this.oga) < STEG * STEG && this.nyrikt.dot(this.rikt) > Math.cos(VRID) && Math.abs(c - this.c) < 0.02) return false
    this.oga.copy(this.ny); this.rikt.copy(this.nyrikt); this.c = c; this.s = c < 0 ? 0 : Math.sin(halv)
    return true
  }
  ser(mitt: Vector3, r: number) {
    if (this.c < 0) return true
    const v = this.v.subVectors(mitt, this.oga), a = v.dot(this.rikt), b = Math.sqrt(Math.max(0, v.lengthSq() - a * a))
    return b * this.c - a * this.s < r + STEG
  }
}

/** Ett exemplar av något som ritas många gånger: `rader` = alla dess instanser efter varandra, i den ordning de ska försvinna bakifrån. r = så långt de når från p. */
export interface Enhet { p: Vector3; rader: Float32Array; r: number }

/** Instanser som läggs om efter avståndet: de närmaste enheterna får alla sina, resten en del av dem. */
export class Narmast {
  readonly mesh: Mesh
  private buf: InstancedInterleavedBuffer; private g = new InstancedBufferGeometry(); private steg: number
  constructor(bas: BufferGeometry, namn: string[], mat: Material, private enheter: Enhet[], private plats: number, private andel: (avst: number) => number) {
    this.steg = namn.length * 4
    this.plats = Math.max(1, Math.min(plats, enheter.reduce((s, e) => s + e.rader.length / this.steg, 0)))
    this.g.index = bas.index
    for (const k of Object.keys(bas.attributes)) this.g.setAttribute(k, bas.attributes[k])
    this.buf = new InstancedInterleavedBuffer(new Float32Array(this.plats * this.steg), this.steg)
    this.buf.setUsage(DynamicDrawUsage)
    namn.forEach((n, i) => this.g.setAttribute(n, new InterleavedBufferAttribute(this.buf, 4, i * 4)))
    this.g.boundingSphere = new Sphere(new Vector3(), 1e4)
    this.g.instanceCount = 0
    this.mesh = new Mesh(this.g, mat)
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true
  }
  uppdatera(blick: Blick) {
    const till = this.buf.array as Float32Array, ordning = this.enheter.filter((e) => blick.ser(e.p, e.r)).map((e) => ({ e, d: e.p.distanceTo(blick.oga) })).sort((a, b) => a.d - b.d)
    let n = 0
    for (const { e, d } of ordning) {
      const k = Math.min(this.plats - n, Math.ceil((e.rader.length / this.steg) * this.andel(d)))
      if (k <= 0) { if (n >= this.plats) break; continue }
      till.set(e.rader.subarray(0, k * this.steg), n * this.steg); n += k
    }
    this.g.instanceCount = n; this.mesh.visible = n > 0
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * this.steg); this.buf.needsUpdate = true
  }
}

/** langt = så långt bort det ritas. En sak i två former har samma plats: den ena ritas till och med langt, den andra från och med fran. */
export interface Bidrag { g: BufferGeometry; langt: number; fran?: number; plats?: Vector3 }
interface Bit { a: number; b: number; p: Vector3; r: number; langt: number; fran: number; plats?: Vector3 }
/** Flera geometrier i ett nät, delade i bitar om ett par meter. ut = så långt materialet kan flytta en punkt. */
export class Urval {
  readonly mesh: Mesh
  private bitar: Bit[] = []; private alla: Uint32Array; private ix: BufferAttribute; private g = new BufferGeometry()
  /** Fylls i omgångar, så att bygget kan vila emellan: ett helt nät tar för länge i ett svep. */
  static async skapa(delar: Bidrag[], mat: Material, paus: () => Promise<void>, ut = 0) { const u = new Urval(delar, mat); let n = 0, bas = 0; for (const d of delar) { u.dela(d, n, bas, ut); n += d.g.index!.count; bas += d.g.attributes.position.count; d.g.dispose(); await paus() } return u }
  private constructor(delar: Bidrag[], mat: Material) {
    const punkter = delar.reduce((s, d) => s + d.g.attributes.position.count, 0), hela = delar.reduce((s, d) => s + d.g.index!.count, 0)
    for (const [namn, a] of Object.entries(delar[0].g.attributes)) {
      const v = new Float32Array(punkter * a.itemSize); let n = 0
      for (const d of delar) { v.set(d.g.attributes[namn].array, n); n += d.g.attributes[namn].array.length }
      this.g.setAttribute(namn, new BufferAttribute(v, a.itemSize))
    }
    this.alla = new Uint32Array(hela)
    this.ix = new BufferAttribute(new Uint32Array(hela), 1); this.ix.setUsage(DynamicDrawUsage)
    this.g.setIndex(this.ix); this.g.boundingSphere = new Sphere(new Vector3(), 1e4)
    this.mesh = new Mesh(this.g, mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true
  }
  private dela({ g, langt, fran = -1e6, plats }: Bidrag, start: number, bas: number, ut: number) {
    const P = this.g.attributes.position.array, q = new Vector3(), ix = this.alla, I = g.index!.array, slut = start + I.length
    for (let j = 0; j < I.length; j++) ix[start + j] = I[j] + bas
    for (let a = start; a < slut;) {
      const x = P[ix[a] * 3], y = P[ix[a] * 3 + 1], z = P[ix[a] * 3 + 2], ram = [x, y, z, x, y, z]
      let b = a
      for (; b < slut && b - a < 900; b += 3) {
        const k = ix[b] * 3
        if ((P[k] - x) ** 2 + (P[k + 1] - y) ** 2 + (P[k + 2] - z) ** 2 > 6.25) break
        for (let h = 0; h < 3; h++) for (let e = 0; e < 3; e++) { const t = P[ix[b + h] * 3 + e]; if (t < ram[e]) ram[e] = t; if (t > ram[e + 3]) ram[e + 3] = t }
      }
      const p = new Vector3((ram[0] + ram[3]) / 2, (ram[1] + ram[4]) / 2, (ram[2] + ram[5]) / 2)
      this.bitar.push({ a, b, p, r: q.set(ram[3], ram[4], ram[5]).distanceTo(p) + ut, langt, fran, plats }); a = b
    }
  }
  get trianglar() { return this.alla.length / 3 }
  uppdatera(blick: Blick) {
    const till = this.ix.array as Uint32Array; let n = 0
    for (const { a, b, p, r, langt, fran, plats } of this.bitar) {
      const d = plats ? plats.distanceTo(blick.oga) : p.distanceTo(blick.oga) - r
      if (d < langt && d >= fran && blick.ser(p, r)) { till.set(this.alla.subarray(a, b), n); n += b - a }
    }
    this.g.setDrawRange(0, n); this.mesh.visible = n > 0
    this.ix.clearUpdateRanges(); this.ix.addUpdateRange(0, n); this.ix.needsUpdate = true
  }
}
