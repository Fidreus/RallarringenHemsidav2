/**
 * Rådjuren: geten (nummer 0, ute både sommar och vinter) och bocken med horn (nummer 1, bara på sommaren).
 * Utseendet står i utseende.ts, kroppen byggs i kropp.ts och rörelserna i rorelse.ts. Pälsen är katternas material (djur/pals.ts).
 * Ett ritanrop per djur, med skuggan på marken, och solens skugga för sig (skugga.ts). Alla av samma slag delar det som ligger på grafikkortet, och båda delar ett material.
 */
import { Bone, Skeleton, SkinnedMesh, Sphere, Vector3, Vector4, type InstancedBufferGeometry, type MeshStandardNodeMaterial } from 'three/webgpu'
import type { Kvalitet, Lage, Sammanhang } from '../../../typer'
import { palsmaterial, type Djurdata } from '../../djur/pals'
import type { Viltfigur } from '../matt'
import { B, byggRadjur, geometri, type Radjursnat } from './kropp'
import { Radjursspel } from './rorelse'
import { solskugga, solvag } from './skugga'
import { BOCK, GET, type Pals } from './utseende'

/** Pälslager på olika håll: nära, 5 till 10 m, 10 till 22 m. Bortom det inga alls: då är pälsen inräknad i formen. Det grova nätet tar över från det tredje. */
const LAGER: Record<Kvalitet, [number, number, number]> = { lag: [5, 3, 2], mellan: [9, 6, 3], hog: [11, 7, 4] }
const GRANS = [5, 10, 22]
const material = new Map<Kvalitet, { m: MeshStandardNodeMaterial; antal: number }>()
const former = new Map<string, { nat: Radjursnat; antal: number; g: InstancedBufferGeometry[] }>()

export function skapaRadjur(ctx: Sammanhang, nr: number): Viltfigur {
  const kval = ctx.kvalitet, u = nr % 2 ? BOCK : GET, nyckel = `${kval} ${u.namn}`, nivaer = LAGER[kval].map((n, i) => (nr % 2 && !i && kval === 'hog' ? n - 1 : n)) // bockens horn kostar ett lager
  let mat = material.get(kval), form = former.get(nyckel)
  if (!mat) material.set(kval, (mat = { m: palsmaterial(kval), antal: 0 }))
  if (!form) former.set(nyckel, (form = { nat: byggRadjur(u, kval), antal: 0, g: [] }))
  mat.antal++; form.antal++
  const M = mat, F = form, nat = F.nat, spel = new Radjursspel(nat.leder, 660 + nr)
  // Fyra geometrier per djur: sommar och vinter, nära och på håll. De delar allt som är lika
  const geo = [false, true].map((v) => [false, true].map((h) => { const g = geometri(nat, v, h); g.setDrawRange(...(h ? nat.grov : nat.fin)); F.g.push(g); return g }))
  let vinter = ctx.lage === 'jul', niva = 0
  const mesh = new SkinnedMesh(geo[vinter ? 1 : 0][0], M.m), skelett = new Skeleton(Array.from({ length: B.antal }, () => new Bone()))
  // Benens matriser räknas färdiga i rorelse.ts, så skelettet behöver bara skicka dem vidare
  skelett.computeBoneTexture()
  skelett.update = () => { skelett.boneMatrices!.set(spel.mat); skelett.boneTexture!.needsUpdate = true }
  mesh.bindMode = 'detached'
  mesh.bind(skelett, mesh.matrixWorld)
  mesh.name = u.namn
  mesh.renderOrder = 5
  mesh.receiveShadow = true
  mesh.boundingSphere = new Sphere(new Vector3(0, 0.6, 0.1), 1.15)
  const data: Djurdata = { a: new Vector4(0, 0.86, 0.86, 0), b: new Vector4(), c: new Vector4(), d: new Vector4(0, 0, 1, 0), e: new Vector4() }
  mesh.userData.djur = data
  const stall = () => {
    const c: Pals = vinter ? u.vinter : u.sommar, p = c.langd.kropp, g = (mesh.geometry = geo[vinter ? 1 : 0][niva > 2 ? 1 : 0]), lager = niva > 2 ? 1 : nivaer[niva]
    g.instanceCount = lager; data.a.x = lager > 1 ? 1 / (lager - 1) : 0
    if (niva < 3) { const [s, l] = niva > 1 ? nat.grov : nat.fin; g.setDrawRange(s, l) }
    data.b.set(1 / (0.0016 + p * 0.06), 1 / (0.012 + p * 0.7), c.glans, 0)
    spel.sommar = !vinter; spel.vag.x = spel.vag.z = 0
  }
  stall()
  const sol = kval === 'lag' ? null : solskugga(mesh, { position: nat.nara[0].position, skinIndex: nat.lika.skinIndex, skinWeight: nat.lika.skinWeight, index: nat.index }, nat.kropp)
  if (sol) F.g.push(sol.geometri)
  return {
    grupp: mesh,
    uppdatera(dt, r, avstand) {
      // Lite spelrum i gränserna, så att det inte hoppar fram och tillbaka
      let n = 0
      while (n < 3 && avstand > GRANS[n] * (n < niva ? 0.9 : 1)) n++
      if (n !== niva) { niva = n; stall() }
      if (!sol && !vinter) solvag(mesh, 0.5, spel.vag)
      spel.uppdatera(dt, r)
      sol?.folj(avstand)
    },
    lys(styrka, x, y, z) { data.c.set(x, y, z, styrka) },
    hoppa(r, sekunder) { spel.hoppa(r, sekunder) },
    sattLage(lage: Lage) { if (vinter !== (lage === 'jul')) { vinter = !vinter; stall() } },
    kasta() {
      mesh.removeFromParent(); skelett.dispose(); sol?.kasta()
      if (!--F.antal) { for (const g of F.g) g.dispose(); former.delete(nyckel) }
      if (!--M.antal) { M.m.dispose(); material.delete(kval) }
    }
  }
}
