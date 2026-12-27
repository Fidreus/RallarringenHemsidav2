/**
 * En lång bana ritas i bitar på ungefär 70 meter, och bara de som är nära kameran och inte bakom den. En kort bana som gatan är en enda bit: då syns
 * allt alltid. Bitarna ligger efter varandra i samma nät, så att grannar ritas i ett enda anrop hur många de än är.
 */
import { BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Sphere, Vector3, type InstancedBufferGeometry, type Mesh, type Object3D } from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Bana, Narmast } from '../typer'

const BIT = 70, KORT = 500 // meter: bitens längd, och hur lång banan ska vara för att delas
/** Så många skilda stycken av banan ritas på en gång, om inget annat sägs, där den går förbi sig själv. Är de fler ritas det som ligger emellan också. */
const STYCKEN = 3
/** Så många trianglar för mycket är billigare än ett ritanrop till. */
const GLAPP = 2500
const N: Narmast = { s: 0, sida: 0, i: 0 }, _v = new Vector3(), _f = new Vector3()

/** Instanser i bitar. `kalla` = allas värden per attribut, `live[i]` = platsen i det som ritas just nu, -1 om den inte ritas. */
export interface Strom { kalla: Map<string, Float32Array>; live: Int32Array }

export interface Bitar {
  readonly antal: number
  /** Biten som en plats hör till, ur sträckan om den är känd. Räknas från banans mitt, så att skarven inte hamnar vid starten där det är trångt nog. */
  vid(x: number, z: number, s?: number): number
  /** En sak för sig, som bågen: ritas när den är närmare kameran än så, meter. */
  nara(o: Mesh, langt: number): void
  /** Ett nät per bit (null = tom) blir ett enda. `gor` lägger in det i scenen och får det en gång, eller `stycken` gånger när banan är delad. */
  rad(delar: readonly (BufferGeometry | null)[], gor: (g: BufferGeometry) => Mesh, langt: number, stycken?: number): void
  /** Instanser, med biten som var och en hör till. Bara de näras värden ligger i det som ritas. */
  strom(o: Mesh, bit: readonly number[], plats: (i: number, ut: Vector3) => Vector3, langt: number): Strom
  /** Göms oavsett avstånd, eller inte. */
  gom(o: Mesh, gomd: boolean): void
  /** Tänder och släcker efter var kameran är och åt vilket håll den ser. */
  visa(kamera: Object3D): void
  kasta(): void
}

export function delaBanan(bana: Bana): Bitar {
  const antal = bana.langd < KORT ? 1 : Math.round(bana.langd / BIT), stad: BufferGeometry[] = []
  const ensamma: { o: Mesh; sfar: Sphere; langt: number; gomd: boolean }[] = []
  /** En grupp väljer bland sina bitar och ritar om sig när valet blir ett annat. */
  const grupper: { sfarer: (Sphere | null)[]; langt: number; valda: Uint8Array; satt(valda: Uint8Array): void }[] = []
  const syns = (s: Sphere, langt: number) => { _v.copy(s.center).sub(_p); return _v.length() < s.radius + langt && _v.dot(_f) > -s.radius - 6 }
  const _p = new Vector3()
  /** En sfär runt flera, till bortsorteringen i three. */
  const runt = (ut: Sphere, sfarer: (Sphere | null)[], fran: number, till: number) => { ut.makeEmpty(); for (let k = fran; k < till; k++) if (sfarer[k]) ut.union(sfarer[k]!); return ut }

  return {
    antal,
    vid(x, z, s) { if (antal === 1) return 0; const L = bana.langd, v = s ?? bana.narmast(x, z, undefined, N).s; return Math.floor(((((v % L) + L * 1.5) % L) / L) * antal) % antal },
    nara(o, langt) { if (antal > 1) ensamma.push({ o, sfar: ((o as InstancedMesh).boundingSphere ?? o.geometry.boundingSphere) as Sphere, langt, gomd: false }) },
    gom(o, gomd) { const d = ensamma.find((q) => q.o === o); if (d) d.gomd = gomd; o.visible = !gomd },

    rad(delar, gor, langt, hogst = STYCKEN) {
      const fulla = delar.filter((g) => g !== null)
      if (!fulla.length) return
      if (antal === 1) { stad.push(fulla[0]); gor(fulla[0]); return }
      const hel = mergeGeometries(fulla), fran = [0], sfarer = delar.map((g) => { if (!g) return null; g.computeBoundingSphere(); const s = g.boundingSphere!.clone(); s.radius += 0.5; return s }) // vinden
      for (const g of delar) fran.push(fran[fran.length - 1] + (g?.index?.count ?? 0))
      for (const g of fulla) g.dispose()
      const platser = Array.from({ length: hogst }, () => {
        const g = new BufferGeometry()
        for (const k of Object.keys(hel.attributes)) g.setAttribute(k, hel.attributes[k])
        g.setIndex(hel.index)
        g.boundingSphere = runt(new Sphere(), sfarer, 0, antal)
        stad.push(g)
        return gor(g)
      })
      const stycken: [number, number][] = []
      grupper.push({
        sfarer, langt, valda: new Uint8Array(antal).fill(2),
        satt(valda) {
          stycken.length = 0
          for (let k = 0; k < antal; k++) if (valda[k]) { const sist = stycken[stycken.length - 1]; if (sist && fran[k] === fran[sist[1]]) sist[1] = k + 1; else stycken.push([k, k + 1]) }
          // Minsta glappet fylls i tills de får plats, och små glapp alltid
          const glapp = (k: number) => fran[stycken[k][0]] - fran[stycken[k - 1][1]]
          while (stycken.length > 1) {
            let b = 1
            for (let k = 2; k < stycken.length; k++) if (glapp(k) < glapp(b)) b = k
            if (stycken.length <= hogst && glapp(b) > GLAPP * 3) break
            stycken[b - 1][1] = stycken[b][1]
            stycken.splice(b, 1)
          }
          platser.forEach((o, k) => {
            const s = stycken[k]
            if (!(o.visible = !!s)) return
            o.geometry.setDrawRange(fran[s[0]], fran[s[1]] - fran[s[0]])
            runt(o.geometry.boundingSphere!, sfarer, s[0], s[1])
          })
        }
      })
    },

    strom(o, bit, plats, langt) {
      const n = bit.length, live = Int32Array.from(bit, (_, i) => i), inst = o instanceof InstancedMesh
      const attr: [string, InstancedBufferAttribute][] = inst ? [['matris', o.instanceMatrix as InstancedBufferAttribute]] : Object.entries(o.geometry.attributes).filter((a): a is [string, InstancedBufferAttribute] => a[1] instanceof InstancedBufferAttribute)
      if (antal === 1) return { kalla: new Map(attr.map(([k, a]) => [k, a.array as Float32Array])), live }
      const kalla = new Map(attr.map(([k, a]) => [k, Float32Array.from(a.array as Float32Array)])), per = Array.from({ length: antal }, (): number[] => [])
      bit.forEach((b, i) => per[b].push(i))
      const marginal = (inst ? o.geometry.boundingSphere?.radius ?? 1 : 1) + 0.5
      const sfarer = per.map((l) => { if (!l.length) return null; const s = new Sphere().setFromPoints(l.map((i) => plats(i, new Vector3()))); s.radius += marginal; return s })
      const runtom = new Sphere()
      if (inst) o.boundingSphere = runtom; else o.geometry.boundingSphere = runtom
      for (const [, a] of attr) a.setUsage(DynamicDrawUsage)
      if (!n) return { kalla, live }
      grupper.push({
        sfarer, langt, valda: new Uint8Array(antal).fill(2),
        satt(valda) {
          let k = 0
          live.fill(-1)
          runtom.makeEmpty()
          for (let b = 0; b < antal; b++) if (valda[b] && sfarer[b]) { runtom.union(sfarer[b]!); for (const i of per[b]) live[i] = k++ }
          for (const [namn, a] of attr) { const q = kalla.get(namn)!, m = a.itemSize; for (let i = 0; i < n; i++) if (live[i] >= 0) for (let j = 0; j < m; j++) a.array[live[i] * m + j] = q[i * m + j]; a.needsUpdate = true }
          if (inst) o.count = k; else (o.geometry as InstancedBufferGeometry).instanceCount = k
          o.visible = k > 0
        }
      })
      return { kalla, live }
    },

    visa(kamera) {
      _p.setFromMatrixPosition(kamera.matrixWorld)
      _f.setFromMatrixColumn(kamera.matrixWorld, 2).negate()
      // Kameran flyttas efter att sakerna räknats, så matrisen är en bild gammal. Har den just klippt gäller platsen, och då ritas allt runt om
      if (_p.distanceToSquared(kamera.position) > 9) { _p.copy(kamera.position); _f.set(0, 0, 0) }
      for (const e of ensamma) e.o.visible = !e.gomd && syns(e.sfar, e.langt)
      for (const g of grupper) {
        let andrad = false
        for (let k = 0; k < antal; k++) { const s = g.sfarer[k], v = s && syns(s, g.langt) ? 1 : 0; if (v !== g.valda[k]) { g.valda[k] = v; andrad = true } }
        if (andrad) g.satt(g.valda)
      }
    },
    kasta() { for (const g of stad) g.dispose() }
  }
}
