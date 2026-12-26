/**
 * Hararna: fältharar, stora och rangliga, i sommar- eller vinterpäls. Utseendet står i utseende.ts, kroppen byggs i kropp.ts,
 * pälsen är pals.ts och rörelserna rorelse.ts. Ett ritanrop per hare, med skuggfläcken, och solens skugga för sig (radjur/skugga.ts). Alla harar delar nät och material.
 */
import { Bone, InstancedBufferGeometry, Skeleton, SkinnedMesh, Sphere, Vector3, Vector4, type MeshStandardNodeMaterial } from 'three/webgpu'
import type { Kvalitet, Lage, Sammanhang } from '../../../typer'
import type { Viltfigur } from '../matt'
import { solskugga, solvag } from '../radjur/skugga'
import { B, byggHare, type Harnat } from './kropp'
import { harpals, type Hardata } from './pals'
import { Harspel } from './rorelse'
import { PALS, SORT } from './utseende'

/** Pälslager på olika håll: nära, 3 till 7 m, 7 till 16 m, 16 till 32 m, och ett enda bortom det. Det grova nätet tar över från det tredje. */
const LAGER: Record<Kvalitet, readonly number[]> = { lag: [6, 4, 3, 2, 1], mellan: [11, 8, 4, 2, 1], hog: [14, 11, 6, 3, 1] }
const GRANS = [3, 7, 16, 32], NAT = [0, 0, 1, 1, 2]
/** Så mycket haren lyfts i skymningen (pälsens glans, se djur/pals.ts), så att den inte blir en svart fläck mot snön. */
const LYFT: Record<Lage, number> = { dag: 0, jul: 0.35 }
/** Ett nät och ett material per kvalitet: världen kan byggas om i en ny medan den gamla visas. Näten släpps när den sista haren är borta. */
const delat = new Map<Kvalitet, { nat: Harnat; m: MeshStandardNodeMaterial; geo: InstancedBufferGeometry[]; antal: number }>()

export function skapaHare(ctx: Sammanhang, nr: number): Viltfigur {
  let D = delat.get(ctx.kvalitet)
  if (!D) delat.set(ctx.kvalitet, (D = { nat: byggHare(ctx.kvalitet, ctx.lage), m: harpals(ctx.kvalitet), geo: [], antal: 0 }))
  D.antal++
  D.nat.satt(ctx.lage)
  const d = D, sort = SORT[nr % SORT.length], spel = new Harspel(311 + nr, sort.skala), g = new InstancedBufferGeometry(), lager = LAGER[ctx.kvalitet]
  for (const [n, a] of Object.entries(d.nat.attribut)) g.setAttribute(n, a)
  g.setIndex(d.nat.index)
  d.geo.push(g)
  const mesh = new SkinnedMesh(g, d.m), skelett = new Skeleton(Array.from({ length: B.antal }, () => new Bone()))
  // Benens matriser räknas färdiga i rorelse.ts, så skelettet behöver bara skicka dem vidare
  skelett.computeBoneTexture()
  skelett.update = () => { skelett.boneMatrices!.set(spel.mat); skelett.boneTexture!.needsUpdate = true }
  mesh.bindMode = 'detached'
  mesh.bind(skelett, mesh.matrixWorld)
  mesh.name = `hare ${nr}`
  mesh.renderOrder = 5
  mesh.receiveShadow = true
  mesh.boundingSphere = new Sphere(new Vector3(0, 0.24, 0), 0.6)
  const data: Hardata = { a: new Vector4(0, 0.7, 0.66, 1), b: new Vector4(1 / (0.0014 + PALS.rygg * 0.055), 1 / (0.008 + PALS.rygg * 0.55), LYFT[ctx.lage], 0), c: new Vector4(0, 0, 0, 0), d: new Vector4(0, 0, 1, 0), e: new Vector4(), ton: new Vector4(...sort.ton, sort.prick) }
  mesh.userData.djur = data
  let niva = -1
  const satt = (n: number) => { niva = n; const l = lager[n], [s, antal] = d.nat.del[NAT[n]]; g.instanceCount = l; data.a.x = l > 1 ? 1 / (l - 1) : 0; g.setDrawRange(s, antal) }
  satt(0)
  const A = d.nat.attribut, sol = ctx.kvalitet === 'lag' ? null : solskugga(mesh, { position: A.position, skinIndex: A.skinIndex, skinWeight: A.skinWeight, index: d.nat.index }, d.nat.kropp)
  if (sol) d.geo.push(sol.geometri)
  return {
    grupp: mesh,
    uppdatera(dt, r, avstand) {
      // Lite spelrum i gränserna, så att det inte hoppar fram och tillbaka
      let n = 0
      while (n < 4 && avstand > GRANS[n] * (n < niva ? 0.9 : 1)) n++
      if (n !== niva) satt(n)
      data.a.w = Math.min(1, Math.max(0, (3.6 - avstand) / 1.8))
      if (!sol && !data.b.z) solvag(mesh, 0.15, spel.vag)
      spel.uppdatera(dt, r)
      sol?.folj(avstand)
    },
    lys(styrka, x, y, z) { data.c.set(x, y, z, styrka) },
    hoppa(r, sekunder) { spel.hoppa(r, sekunder) },
    sattLage(l) { d.nat.satt(l); data.b.z = LYFT[l]; spel.vag.x = spel.vag.z = 0 },
    kasta() {
      mesh.removeFromParent(); skelett.dispose(); sol?.kasta()
      if (--d.antal) return
      for (const q of d.geo) q.dispose()
      d.m.dispose(); delat.delete(ctx.kvalitet)
    }
  }
}
