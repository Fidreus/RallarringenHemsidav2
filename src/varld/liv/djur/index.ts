/**
 * Djuren på gatan: Sigge och den andra katten på nr 12, och Vegas på nr 66. Utseendet står i utseende.ts, kroppen byggs i kropp.ts,
 * pälsen är pals.ts och rörelserna rorelse.ts. Ett ritanrop per djur, med skuggfläcken, och alla delar ett material.
 */
import { Bone, Skeleton, SkinnedMesh, Sphere, Vector3, Vector4, type MeshStandardNodeMaterial, type Object3D } from 'three/webgpu'
import type { Kvalitet, Sammanhang } from '../../typer'
import type { Figur, Rorelse, Skapa } from '../typer'
import type { Ruta } from './fonster'
import { B, byggDjur } from './kropp'
import { palsmaterial, type Djurdata } from './pals'
import { Spel } from './rorelse'
import { KATT12, SIGGE, VEGAS, type Utseende } from './utseende'

export interface Djur extends Figur { /** Ställer djuret i en hållning direkt, som om det redan stått så en stund. */ hoppa(r: Readonly<Rorelse>, sekunder?: number): void
  /** Bygger det som behövs för att sitta innanför en ruta, och ger ett dolt nät så att världen kan bygga shadern i förväg. */ iRutan(): Object3D
  /** Sitter den innanför den här rutan? null = nej. */ fonster(r: Ruta | null): void }

/** Pälslager på olika håll: nära, 3 till 8 m, 8 till 20 m, och bortom det. Det grova nätet tar över från det tredje. */
const LAGER: Record<Kvalitet, [number, number, number, number]> = { lag: [6, 4, 3, 2], mellan: [11, 8, 4, 2], hog: [14, 11, 6, 3] }
const GRANS = [3, 8, 20]
/** Ett material per kvalitet: världen kan byggas om i en ny medan Sigge på banan håller kvar det gamla. */
const delat = new Map<Kvalitet, { m: MeshStandardNodeMaterial; ruta: MeshStandardNodeMaterial | null; antal: number }>()
const lin = (s: string) => [1, 3, 5].map((i) => (parseInt(s.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number]

export function skapaDjur(ctx: Sammanhang, u: Utseende, fro: number): Djur {
  const nat = byggDjur(u, ctx.kvalitet), g = nat.geometri, spel = new Spel(u, nat.leder, fro), nivaer = LAGER[ctx.kvalitet]
  let mat = delat.get(ctx.kvalitet)
  if (!mat) delat.set(ctx.kvalitet, (mat = { m: palsmaterial(ctx.kvalitet), ruta: null, antal: 0 }))
  mat.antal++
  const M = mat
  const mitt = nat.leder.huvudmitt, mesh = new SkinnedMesh(g, mat.m), skelett = new Skeleton(Array.from({ length: B.antal }, () => new Bone()))
  // Benens matriser räknas färdiga i rorelse.ts, så skelettet behöver bara skicka dem vidare
  skelett.computeBoneTexture()
  skelett.update = () => { skelett.boneMatrices!.set(spel.mat); skelett.boneTexture!.needsUpdate = true }
  mesh.bindMode = 'detached'
  mesh.bind(skelett, mesh.matrixWorld)
  mesh.name = u.namn
  mesh.renderOrder = 5
  mesh.receiveShadow = true
  mesh.boundingSphere = new Sphere(new Vector3(0, u.matt.ben, 0), nat.radie)
  const p = u.pals.kropp, data: Djurdata = { a: new Vector4(0, 0.62, 0.22, 1), b: new Vector4(1 / (0.0014 + p * 0.055), 1 / (0.008 + p * 0.55), u.glans, 0), c: new Vector4(), d: new Vector4(mitt[1], mitt[2], 1 / u.matt.huvud, u.strak ?? 0), e: new Vector4(...lin(u.farg.mask), 1) }
  mesh.userData.djur = data
  const satt = (n: number) => { const lager = nivaer[n], [s, l] = n > 1 ? nat.grov : nat.fin; g.instanceCount = lager; data.a.x = 1 / (lager - 1); if (g.drawRange.start !== s) g.setDrawRange(s, l) }
  g.setDrawRange(...nat.fin)
  let niva = 0, forr = 0, narmar = 0, bakom: Ruta | null = null, inne: SkinnedMesh | null = null
  satt(0)
  return {
    grupp: mesh,
    uppdatera(dt, r, avstand) {
      // Lite spelrum i gränserna, så att det inte hoppar fram och tillbaka
      let n = 0
      while (n < 3 && avstand > GRANS[n] * (n < niva ? 0.9 : 1)) n++
      if (n !== niva) satt((niva = n))
      data.a.w = Math.min(1, Math.max(0, (4.2 - avstand) / 2.2))
      // Kommer den rakt mot den som tittar?
      if (dt > 0) { narmar += ((r.fart > 0.1 && avstand < 14 ? (forr - avstand) / (dt * r.fart) : 0) - narmar) * Math.min(1, dt * 3); forr = avstand }
      spel.hej = u.gang.hej && narmar > (spel.hej ? 0.35 : 0.65)
      spel.uppdatera(dt, r)
    },
    lys(styrka, x, y, z) { data.c.set(x, y, z, styrka) },
    iRutan() {
      M.ruta ??= palsmaterial(ctx.kvalitet, true)
      data.plan ??= new Vector4(); data.kant ??= new Vector4()
      if (inne) return inne
      // Samma kropp en gång till, i det andra materialet: då är shadern klar när den vanliga göms
      const o = (inne = new SkinnedMesh(g, M.ruta))
      o.bindMode = 'detached'; o.bind(skelett, mesh.bindMatrix)
      o.name = `${u.namn} i fönstret`; o.renderOrder = 5; o.receiveShadow = true; o.visible = false; o.userData.djur = data; o.boundingSphere = mesh.boundingSphere
      mesh.add(o)
      return o
    },
    fonster(r) {
      if (r === bakom || !inne) return
      bakom = r; inne.visible = !!r
      if (r) {
        const { p, n, b, h } = r, u0 = p[0] * n[1] - p[2] * n[0]
        data.plan!.set(n[0], n[1], p[0] * n[0] + p[2] * n[1], 0); data.kant!.set(u0 - b / 2 + 0.03, u0 + b / 2 - 0.03, p[1], p[1] + h - 0.03) // karmen täcker de sista centimetrarna: utanför den finns en springa
        mesh.layers.disableAll() // barnet syns ändå
      } else mesh.layers.set(0)
    },
    hoppa(r, sekunder) { spel.hoppa(r, sekunder) },
    kasta() {
      mesh.removeFromParent(); g.dispose(); skelett.dispose()
      if (!--mat.antal) { mat.m.dispose(); mat.ruta?.dispose(); delat.delete(ctx.kvalitet) }
    }
  }
}

/** Sigge, den stora vita långhåriga på nr 12. */
export const skapaSigge: Skapa = (ctx) => skapaDjur(ctx, SIGGE, 141)
/** Den andra katten på nr 12. */
export const skapaKatt12: Skapa = (ctx) => skapaDjur(ctx, KATT12, 142)
/** Vegas på nr 66, som vaktar. */
export const skapaVegas: Skapa = (ctx) => skapaDjur(ctx, VEGAS, 663)
