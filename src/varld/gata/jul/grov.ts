// Figurerna på håll: samma byggare som på nära håll, men utan det som ändå är mindre än en bildpunkt och med få sidor på resten.
import { SphereGeometry, type BufferGeometry, type Matrix4, type Vector3 } from 'three/webgpu'
import { Bygge, type Yta } from '../../jul/bygge'

/** Det som är tunnare än så här i radie hoppas över. */
const TUNT = 0.007

export class Grov extends Bygge {
  /** Halm: hellre vart n:te strå och tjockare än inget alls. 0 = hoppa över det tunna. */
  glesa = 0
  private nr = 0
  // Slumpen räknas fram även för det som hoppas över, så att resten får samma färgton som på nära håll
  constructor(private tal: () => number) { super(tal, 0.4) }
  override ror(pkt: Vector3[], r: number | ((t: number) => number), sidor: number, yta: Yta, o: { lock?: boolean; platt?: number; upp?: Vector3 } = {}) {
    const R = typeof r === 'number' ? r : Math.max(r(0), r(0.5), r(1)), tunn = R < TUNT
    if (tunn && (!this.glesa || this.nr++ % this.glesa)) { this.tal(); return }
    const m = Math.min(pkt.length - 1, tunn ? 2 : pkt.length > 20 ? 9 : 4)
    super.ror(Array.from({ length: m + 1 }, (_, k) => pkt[Math.round((k / m) * (pkt.length - 1))]), tunn ? R * Math.sqrt(this.glesa) * 1.15 : r, tunn ? 3 : R > 0.05 ? 7 : Math.min(4, sidor), yta, R > 0.03 ? o : { ...o, lock: false })
  }
  override lagg(g: BufferGeometry, m: Matrix4 | null, yta: Yta, farg?: Parameters<Bygge['lagg']>[3]) {
    if (g instanceof SphereGeometry) { const R = g.parameters.radius; g.dispose(); g = R > 0.12 ? new SphereGeometry(R, 11, 8) : new SphereGeometry(R, 5, 4) }
    super.lagg(g, m, yta, farg)
  }
  override klot(p: Vector3, r: number, yta: Yta, detalj = 1, skala: [number, number, number] = [1, 1, 1]) { if (r < TUNT * 2) this.tal(); else super.klot(p, r, yta, Math.min(1, detalj), skala) }
  override svarv(p: Vector3, profil: [number, number][], sidor: number, yta: Yta, m?: Matrix4) { super.svarv(p, profil, Math.min(sidor, 16), yta, m) }
}
