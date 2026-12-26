/**
 * Alla fåglar i ett enda ritanrop, med skuggfläckarna på marken sist i samma nät. Varje fågel finns i fyra grader i hörnbufferten, och listan över trianglar packas om när någon byter grad:
 * den som är nära får varje penna för sig, den som är långt borta några få trianglar, och den som är mindre än en bildpunkt ritas inte. Tillsammans håller de sig under taket i TAK.
 */
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Vector2, type OrthographicCamera, type PerspectiveCamera, type WebGPURenderer } from 'three/webgpu'
import type { Kvalitet, Sammanhang } from '../../../typer'
import { MATT, type Art } from './arter'
import { byggFagel, byggMask, byggSkugga, Nat, NIVAER } from './kropp'
import { BREDD, skrivBen, type Pose } from './pose'
import { bentextur, fagelmaterial, fjadrar } from './yta'

/** Så många trianglar som alla fåglar får kosta tillsammans, skuggorna inte inräknade. */
export const TAK: Record<Kvalitet, number> = { hog: 13800, mellan: 6900, lag: 2450 }
/** Fågelns längd i bildpunkter där varje grad börjar. */
const GRANS: Record<Kvalitet, readonly number[]> = { hog: [90, 30, 9, 1.1], mellan: [150, 40, 12, 1.2], lag: [1e9, 60, 15, 1.4] }
/** Solens skarpa skuggkarta når högst så många meter från sin mitt, och den stora ritas så sällan att en fågelskugga skulle ligga kvar (PLAN i ljus/skuggor.ts). */
const STORRUTA = 40, SKUGGLANGD = 45

/** Marken under en fågel: höjden, lutningen i x och z, fläckens styrka, och hur långt den dras för varje meter fågeln är uppe. */
export interface Skuggplats { y: number; dx: number; dz: number; styrka: number; sx: number; sz: number; /** Så högt upp fläcken syns. */ rackvidd: number }
export interface Ritning {
  mesh: Mesh
  /** Fågel nr i som den är nu. `ny` = den har flyttats utan att flyga, och ska inte dra ett spår efter sig. */
  satt(i: number, p: Pose, s: Skuggplats, ny: boolean): void
  dolj(i: number): void
  /** Efter att alla är satta: väljer grader för kameran. */
  klar(kx: number, ky: number, kz: number): void
  /** Bildpunkter per meter på en meters håll, som i den senaste bilden. */
  readonly skala: number
  kasta(): void
}

export function skapaRitning(ctx: Sammanhang, arter: readonly Art[], storlek = 1): Ritning {
  const kval = ctx.kvalitet, n = arter.length, slag = [...new Set(arter)], nat = new Nat(), delar: { fran: number; antal: number }[][] = [], skuggor: { fran: number; antal: number }[] = [], maskar: { fran: number; antal: number }[] = [], forst = kval === 'lag' ? 1 : 0
  arter.forEach((a, i) => { nat.rad = i; nat.skikt = slag.indexOf(a); delar.push(Array.from({ length: NIVAER }, (_, g) => (g < forst ? { fran: 0, antal: 0 } : byggFagel(nat, a, g)))); skuggor.push(byggSkugga(nat)); maskar.push(byggMask(nat)) })
  const alla = Uint32Array.from(nat.i), lista = new Uint32Array(TAK[kval] * 3 + n * 200 + n * 480 * 3), geo = new BufferGeometry(), index = new BufferAttribute(lista, 1).setUsage(DynamicDrawUsage)
  geo.setAttribute('position', new BufferAttribute(Float32Array.from(nat.p0), 3)); geo.setAttribute('p1', new BufferAttribute(Float32Array.from(nat.p1), 3)); geo.setAttribute('uv', new BufferAttribute(Float32Array.from(nat.uv), 2))
  geo.setAttribute('n0', new BufferAttribute(Int8Array.from(nat.n0), 4, true)); geo.setAttribute('n1', new BufferAttribute(Int8Array.from(nat.n1), 4, true)); geo.setAttribute('farg', new BufferAttribute(Uint8Array.from(nat.farg.map(Math.round)), 4, true)); geo.setAttribute('ben', new BufferAttribute(Uint8Array.from(nat.ben.map(Math.round)), 4))
  geo.setIndex(index)
  const tB = bentextur(n), tF = fjadrar(slag, kval), mat = fagelmaterial(kval, tB.t, tF, n), mesh = new Mesh(geo, mat), rad = BREDD * 4
  mesh.name = 'liv fåglar'
  mesh.matrixAutoUpdate = false
  // Hörnen ligger inte där nätet säger: gränserna skulle gömma fåglar som syns
  mesh.frustumCulled = false
  mesh.receiveShadow = true; mesh.castShadow = kval !== 'lag'; mesh.renderOrder = 5
  mesh.userData.egenSkugga = mesh.castShadow
  let skala = 900, bildlangd = 0, skuggfran = 0, skugglangd = 0
  const storl = new Vector2()
  mesh.onBeforeRender = (r, _s, k) => { const h = (r as unknown as WebGPURenderer).getDrawingBufferSize(storl).y; if ((k as PerspectiveCamera).isPerspectiveCamera && h > 0) skala = (k.projectionMatrix.elements[5] * h) / 2 }
  const rita = (f: number, a: number) => geo.setDrawRange(a ? f : 1e9, a)
  mesh.onBeforeShadow = (_r, _o, _k, ljus) => { if ((ljus as OrthographicCamera).right > STORRUTA) rita(0, 0); else rita(skuggfran, skugglangd) }
  mesh.onAfterShadow = () => rita(0, bildlangd)

  const syns = new Uint8Array(n), nya = new Uint8Array(n).fill(1), grad = new Int8Array(n).fill(-1), px = new Float32Array(n), avst = new Float32Array(n), mask = new Uint8Array(n), flack = new Uint8Array(n), kast = new Int8Array(n).fill(-1), P = new Float32Array(n * 3), L = arter.map((a) => MATT[a].langd * storlek)
  const LAGE = new Uint8Array(n)
  let packad = false
  const nytt = new Int8Array(n), tal = (i: number, g: number) => (g < 0 || g >= NIVAER ? 0 : delar[i][g].antal / 3)
  return {
    mesh, get skala() { return skala },
    satt(i, p, s, ny) {
      const o = i * rad, f = (n + i) * rad
      tB.d.copyWithin(f, o, o + rad)
      skrivBen(tB.d, o, arter[i], p, s, storlek)
      if (ny || !syns[i] || nya[i]) tB.d.copyWithin(f, o, o + rad)
      syns[i] = 1; nya[i] = 0; mask[i] = p.mask > 0 ? 1 : 0; flack[i] = tB.d[o + BREDD * 4 - 2] > 0.02 ? 1 : 0; P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z
    },
    dolj(i) { syns[i] = 0 },
    klar(kx, ky, kz) {
      tB.t.needsUpdate = true
      const G = GRANS[kval]
      let summa = 0
      for (let i = 0; i < n; i++) {
        nytt[i] = NIVAER
        if (!syns[i]) continue
        const d = (avst[i] = Math.max(0.05, Math.hypot(P[i * 3] - kx, P[i * 3 + 1] - ky, P[i * 3 + 2] - kz))), q = (px[i] = (L[i] * skala) / d)
        // Lite tröghet, så att ingen byter fram och tillbaka på gränsen
        for (let g = forst; g < NIVAER; g++) if (q > G[g] * (grad[i] >= 0 && grad[i] <= g ? 0.88 : 1)) { nytt[i] = g; break }
        summa += tal(i, nytt[i])
      }
      // Över taket: den som är minst i bilden för vad den kostar får en enklare grad
      while (summa > TAK[kval]) {
        let v = -1, b = Infinity
        for (let i = 0; i < n; i++) if (nytt[i] < NIVAER - 1) { const q = px[i] / tal(i, nytt[i]); if (q < b) { b = q; v = i } }
        if (v < 0) break
        summa += tal(v, nytt[v] + 1) - tal(v, nytt[v]); nytt[v]++
      }
      let lika = packad
      for (let i = 0; i < n; i++) {
        const g = nytt[i] >= NIVAER ? -1 : nytt[i], c = mesh.castShadow && g >= 0 && avst[i] < SKUGGLANGD ? (px[i] > 160 ? 1 : 2) : -1
        if (grad[i] !== g || kast[i] !== c || LAGE[i] !== (mask[i] | (flack[i] << 1))) { lika = false; grad[i] = g; kast[i] = c; LAGE[i] = mask[i] | (flack[i] << 1) }
      }
      if (lika) return
      packad = true
      let k = 0
      const lagg = (d: { fran: number; antal: number }) => { lista.set(alla.subarray(d.fran, d.fran + d.antal), k); k += d.antal }
      for (let i = 0; i < n; i++) if (grad[i] >= 0) { lagg(delar[i][grad[i]]); if (mask[i] && grad[i] < 2) lagg(maskar[i]) }
      for (let i = 0; i < n; i++) if (grad[i] >= 0 && flack[i] && grad[i] < 3) lagg(skuggor[i])
      bildlangd = k; skuggfran = k
      for (let i = 0; i < n; i++) if (kast[i] >= 0) lagg(delar[i][kast[i]])
      skugglangd = k - skuggfran
      index.needsUpdate = true
      rita(0, bildlangd)
    },
    kasta() { geo.dispose(); mat.dispose(); tB.t.dispose(); tF.dispose() }
  }
}
