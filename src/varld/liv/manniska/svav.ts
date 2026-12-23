/** Det som svävar runt en människa: skuggor på marken, andedräkt, ånga och snö från skyffeln. Ett ritanrop, en ring av bitar som skrivs bara när något föds. */
import { DynamicDrawUsage, Float32BufferAttribute, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, Sphere, Vector3, Vector4, type Material } from 'three/webgpu'
import { max, min } from './form'
import { BIT } from './yta'

const FAST = 3 // de tre första är skuggor
export class Svav {
  readonly mesh: Mesh
  readonly data = { tid: 0, fotV: new Vector4(), fotH: new Vector4(), kropp: new Vector4(), skugga: new Vector4(0, 1, 0, 0) }
  private d: Float32Array
  private buf: InstancedInterleavedBuffer
  private geo = new InstancedBufferGeometry()
  private nasta = FAST
  private dod = -1
  private a = 1e9; private b = -1
  private omrade = { start: 0, count: 0 }
  constructor(readonly n: number, material: Material) {
    const d = (this.d = new Float32Array(n * 16)), g = this.geo
    for (let i = 0; i < n; i++) { d[i * 16 + 3] = -1e4; d[i * 16 + 10] = BIT.puff } // de ofödda får inte vara skuggor
    ;[[BIT.fot, 0], [BIT.fot, 1], [BIT.kropp, 0]].forEach(([s, f], i) => { d[i * 16 + 7] = 1; d[i * 16 + 10] = s; d[i * 16 + 11] = f })
    this.buf = new InstancedInterleavedBuffer(d, 16, 1).setUsage(DynamicDrawUsage) as InstancedInterleavedBuffer
    g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    ;['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new InterleavedBufferAttribute(this.buf, 4, i * 4)))
    g.instanceCount = FAST
    g.boundingSphere = new Sphere(new Vector3(), 1e4)
    this.mesh = new Mesh(g, material)
    this.mesh.name = 'liv människa svävar'
    // Bitarna har sina platser i världen och följer inte med när människan går
    this.mesh.matrixAutoUpdate = this.mesh.matrixWorldAutoUpdate = false
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 7
    Object.assign(this.mesh.userData, this.data)
  }
  /** Föder en bit i världens mått. mark = höjden där den landar, tak och kant gäller bara BIT.glid. */
  fod(slag: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, liv: number, r0: number, r1: number, fro: number, mark: number, tat: number, tak = 0, kant = 0) {
    const i = this.nasta, d = this.d, o = i * 16, t = this.data.tid
    this.nasta = i + 1 < this.n ? i + 1 : FAST
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = liv; d[o + 8] = r0; d[o + 9] = r1; d[o + 10] = slag; d[o + 11] = fro; d[o + 12] = mark; d[o + 13] = tat; d[o + 14] = tak; d[o + 15] = kant
    this.dod = max(this.dod, t + liv); this.a = min(this.a, o); this.b = max(this.b, o + 16)
  }
  uppdatera(dt: number) {
    const u = this.mesh.userData, r = this.buf.updateRanges
    u.tid = this.data.tid += dt
    if (this.data.tid > 600 && this.dod < this.data.tid) { this.data.tid = 0; this.dod = -1; for (let i = FAST; i < this.n; i++) this.d[i * 16 + 3] = -1e4; this.a = 0; this.b = this.d.length } // håller tiden liten, så att den räcker till i shadern
    this.geo.instanceCount = this.data.tid < this.dod ? this.n : FAST
    if (this.b < 0) return
    // Är kön tom har förra omgången kommit fram, annars växer den tills den gör det
    if (r.length) { const s = min(this.omrade.start, this.a); this.omrade.count = max(this.omrade.start + this.omrade.count, this.b) - s; this.omrade.start = s } else { this.omrade.start = this.a; this.omrade.count = this.b - this.a; r.push(this.omrade) }
    this.buf.needsUpdate = true
    this.a = 1e9; this.b = -1
  }
  kasta() { this.geo.dispose() }
}
