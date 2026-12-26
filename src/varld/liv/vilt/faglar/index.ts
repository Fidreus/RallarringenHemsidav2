/**
 * Fåglarna på gatan: koltrastar, skator, talgoxar, gråsparvar, kajor och tornseglare på sommaren, och talgoxar, domherrar, en koltrast och en skata i snön. De sköter sig helt själva.
 * arter.ts har måtten, kropp.ts formen, utseende.ts dräkterna, platser.ts nockarna och planken, sim.ts livet, pose.ts hållningen, yta.ts materialet och rita.ts det enda ritanropet.
 */
import { Group, Vector3, type Object3D, type PerspectiveCamera } from 'three/webgpu'
import { SOL } from '../../../ljus'
import { uNatt } from '../../../miljo'
import { solriktning } from '../../../plats'
import type { Lage, Sammanhang } from '../../../typer'
import type { Omgivning } from '../matt'
import { skapaRitning, type Skuggplats } from './rita'
import { Fagelsim, kartorna, type Blick } from './sim'

export interface Faglar {
  grupp: Object3D
  sattLage(lage: Lage): void
  /** Börjar om på vanliga platser. */
  borja(): void
  /** Lopp: ingen fågel på gatan, men uppe i luften och på taken får de vara. */
  lopp(pagar: boolean): void
  /** Nyår: alla är borta. */
  borta(ja: boolean): void
  uppdatera(dt: number, tid: number, o: Omgivning): void
  /** Räknar ut den andra årstidens sittplatser i förväg, så att bytet inte hackar. */
  forbered(): Promise<void>
  kasta(): void
  /** För provet i studion. */
  readonly sim: Fagelsim
}

/** `mark` = höjden på den ritade marken, med snö på vintern. */
export function skapaFaglar(ctx: Sammanhang, mark: (x: number, z: number) => number): Faglar {
  const sim = new Fagelsim(ctx.lage, ctx.kvalitet, mark), rit = skapaRitning(ctx, sim.alla.map((f) => f.art)), grupp = new Group(), sol = solriktning(SOL.dag.azimut, SOL.dag.hojd), S: Skuggplats = { y: 0, dx: 0, dz: 0, styrka: 0, sx: 0, sz: 0, rackvidd: 1 }, lag = ctx.kvalitet === 'lag', dit = new Vector3(), blick: Blick = { x: 0, y: 0, z: 0, v: 0, h: 0 }
  grupp.name = 'liv fåglar'
  grupp.add(rit.mesh)
  // Åt vilket håll kameran tittar vet bara den som ritar. Fåglarna väljer hellre platser som syns
  const fore = rit.mesh.onBeforeRender
  rit.mesh.onBeforeRender = (...a) => { fore.apply(rit.mesh, a); const k = a[2] as PerspectiveCamera; if (k.isPerspectiveCamera) { k.getWorldDirection(dit); const e = k.projectionMatrix.elements; blick.x = dit.x; blick.y = dit.y; blick.z = dit.z; blick.v = 1 / e[5]; blick.h = 1 / e[0] } }
  return {
    grupp, sim,
    sattLage(l) { if (l !== sim.lage) sim.sattLage(l); else sim.borja() },
    borja() { sim.borja() }, lopp(p) { sim.lopp(p) }, borta(j) { sim.borta(j) },
    uppdatera(dt, _tid, o) {
      const l = Math.hypot(blick.x, blick.z), k = o.kamera; sim.uppdatera(dt, o, l > 0.2 ? blick.x / l : 0, l > 0.2 ? blick.z / l : 0, blick.v ? blick : null)
      // I solen har de en riktig skugga på mellan och hög. Fläcken är då bara mörkret alldeles intill, på låg är den hela skuggan
      const dag = (uNatt.value as number) < 0.5
      for (const f of sim.alla) {
        if (f.var === 'borta') { rit.dolj(f.nr); continue }
        const p = f.p; S.styrka = 0; S.y = p.y
        if (!f.stang && Math.abs(p.x - k.x) < 60 && Math.abs(p.z - k.z) < 60 && f.art !== 'tornseglare') {
          const y = mark(p.x, p.z), e = 0.12
          if (p.y - y < 1.2) { S.y = y; S.dx = (mark(p.x + e, p.z) - mark(p.x - e, p.z)) / (2 * e); S.dz = (mark(p.x, p.z + e) - mark(p.x, p.z - e)) / (2 * e); S.styrka = dag ? (lag ? 0.9 : 0.6) : 0.55; S.rackvidd = dag && !lag ? 0.3 : 1.1; const d = dag && lag ? 1 : 0; S.sx = (-sol.x / sol.y) * d; S.sz = (-sol.z / sol.y) * d }
        }
        rit.satt(f.nr, p, S, f.ny)
      }
      rit.klar(k.x, k.y, k.z)
    },
    async forbered() { kartorna(sim.lage === 'jul' ? 'dag' : 'jul') },
    kasta() { rit.kasta() }
  }
}
