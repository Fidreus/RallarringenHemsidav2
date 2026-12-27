/**
 * Lyktor, räcken, refuger, hållplatser, skyltar och annat som står längs vägarna. En del av trakten (index.ts).
 * Allt i samma material som gatans prylar, i ett nät per ruta så att det bakom kameran hoppas över, i två former efter avståndet.
 * Lyktornas ljus på marken är pölar som gör det som redan är ritat ljusare, så det fungerar på vilket material marken än har.
 */
import { BufferAttribute, BufferGeometry, Group, Mesh, Vector3, type Camera } from 'three/webgpu'
import { andningspaus } from '../andrum'
import { hojd, hojdTackt } from '../gata/hojd'
import { iMynning } from '../gata/skarning'
import { NARA66, tillRam, type Karta } from '../gata/mark/former'
import { snotjocklek } from '../gata/mark/sno'
import { Nat, Snonat } from '../gata/prylar/form'
import type { Ljus } from '../gata/prylar/gatan'
import { belys } from '../gata/prylar/index'
import { skapaMaterial } from '../gata/prylar/material'
import { Samnat } from '../gata/samnat'
import { uNatt } from '../miljo'
import { slump } from '../slump'
import type { Del, Kvalitet, Sammanhang } from '../typer'
import { stam } from './hinder'
import { taKartan } from './mark'
import { byggAnnat, byggLykta, byggRacke, byggSkylt, byggSten, byggStolpe } from './prylformer'
import { BJORK, PRYLDATA as P } from './prylardata'

const RUTA = 60
/** Så långt från rutans mitt byggs den enkla formen i stället, meter. */
const NARA: Record<Kvalitet, number> = { hog: 45, mellan: 35, lag: 0 }
/** Längre bort än så här från rutans mitt syns ingen pöl på marken. */
const LJUSSYN: Record<Kvalitet, number> = { hog: 140, mellan: 110, lag: 80 }
/** Det som är tunnare än så här saknas i den enkla formen. */
const TUNT = 0.045

const INGA: Uint32Array[] = []
const nyckel = (x: number, z: number) => `${Math.floor(x / RUTA)},${Math.floor(z / RUTA)}`
function geometri(attr: Record<string, [number[], number]>, index: number[], ut: number) {
  const g = new BufferGeometry()
  for (const [k, [a, n]] of Object.entries(attr)) g.setAttribute(k, new BufferAttribute(new Float32Array(a), n))
  g.setIndex(new BufferAttribute(new Uint32Array(index), 1)); g.computeBoundingSphere(); g.boundingSphere!.radius += ut
  return g
}

/** Så högt pölen lyfts i vinter: över den högsta snön i den, annars sticker vallarna upp genom ljuset som mörka flikar. Lika högt överallt, så att pölen inte veckar sig. */
function snolyft(l: Ljus, karta?: Karta) {
  let t = 0.06
  if (karta) for (let a = -7; a <= 7; a++) for (let b = -7; b <= 7; b++) if (a * a + b * b < 49) t = Math.max(t, snotjocklek(karta, ...tillRam(l.m[0] + (a / 7) * l.r, l.m[1] + (b / 7) * l.r)))
  return t
}

/** Pölen under varje lykta, ett nät per ruta. Samma material som gatans pölar; `ram` mitt i deras yta, så att inget klipps bort. */
function polar(L: Ljus[], R0: number, V0: number, karta?: Karta) {
  const rutor = new Map<string, { p: number[]; s: number[]; m: number[]; i: number[] }>(), mx = (NARA66.x0 + NARA66.x1) / 2, mz = (NARA66.z0 + NARA66.z1) / 2
  for (const l of L) {
    const k = nyckel(...l.m), q = rutor.get(k) ?? rutor.set(k, { p: [], s: [], m: [], i: [] }).get(k)!, bas = q.p.length / 3
    const lyft = snolyft(l, karta), plats = (c: number, s: number): [number, number] => [l.m[0] + (l.n[0] * c - l.n[1] * s) * l.r, l.m[1] + (l.n[1] * c + l.n[0] * s) * l.r], y = (c: number, s: number) => hojd(...plats(c, s))
    // I slänterna vid tunnlarna buktar marken så mycket att en grov pöl skulle försvinna ner i den
    const brant = [0, 1, 2, 3, 4, 5].some((v) => { const c = Math.cos(v * 0.5236), s = Math.sin(v * 0.5236); return Math.max(Math.abs(y(c, s) + y(-c, -s) - 2 * y(0, 0)), Math.abs(y(c * 0.5, s * 0.5) * 2 - y(c, s) - y(0, 0)), Math.abs(y(-c * 0.5, -s * 0.5) * 2 - y(-c, -s) - y(0, 0))) > 0.25 }), R = brant ? 10 : R0, V = brant ? 28 : V0, ovan = brant ? 0.07 : 0.03
    // Pölen går rakt över en tunnelmynning, och tonas bort där så att den inte syns som en hinna
    const oppning = (x: number, z: number) => (brant ? [0.3, 1, 1.7, 2.4].filter((k) => !iMynning(x, z, k)).length / 4 : 1)
    for (let a = 0; a <= R; a++) for (let v = 0; v < V; v++) {
      const d = a / R, w = (v / V) * Math.PI * 2, c = Math.cos(w) * d, s = Math.sin(w) * d, [x, z] = plats(c, s)
      q.p.push(x, hojdTackt(x, z) + ovan, z); q.s.push(c, s, l.styrka * oppning(x, z)); q.m.push(mx, mz, lyft)
    }
    for (let a = 0; a < R; a++) for (let v = 0; v < V; v++) { const p = bas + a * V + v, n = bas + a * V + ((v + 1) % V); q.i.push(p, n, p + V, n, n + V, p + V) }
  }
  return [...rutor.values()].map((q) => geometri({ position: [q.p, 3], sken: [q.s, 3], ram: [q.m, 3] }, q.i, 1.5))
}

/** Ljuspunkterna: lyktorna, och slingor med små lampor i några björkar nära banan, som i julen på gatan. Allt syns bara i mörker. */
function punkter(L: Ljus[], slingor: boolean) {
  const q: number[] = [], k: number[] = [], J: number[] = []
  const punkt = (p: readonly number[], r: number) => { const b = q.length / 3; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { q.push(...p); k.push(a, c, r) } J.push(b, b + 1, b + 2, b, b + 2, b + 3) }
  for (const l of L) punkt(l.p, 0.12)
  const r = slump(512)
  for (const [x, z, , H, slag] of P.trad) {
    if (!slingor || slag !== BJORK || r() > 0.12) continue
    const y = hojd(x, z), R = stam(H) + 0.03
    for (let n = 0; n < 46; n++) { const v = n * 1.1 + r(), h = 0.6 + (n / 46) * H * 0.45; punkt([x + Math.cos(v) * R, y + h, z + Math.sin(v) * R], 0.016) }
  }
  return geometri({ position: [q, 3], sken: [k, 3] }, J, 3)
}

interface Ruta { m: Nat; nara: [number, number][]; bort: [number, number][] }
export async function skapaTraktprylar(ctx: Sammanhang): Promise<Del> {
  const { kvalitet } = ctx, grupp = new Group(), mat = skapaMaterial(), rutor = new Map<string, Ruta>(), ljus: Ljus[] = []
  // Gatans lyktor lägger också snömössor. Här ligger snön redan i materialet på allt som vetter uppåt, så de kastas: ett ritanrop mindre
  const sno = new Snonat(true)
  const paus = andningspaus()
  /** Bygger en sak i båda formerna i sin rutas nät. */
  const sak = async (x: number, z: number, bygg: (m: Nat) => void) => {
    const k = nyckel(x, z), q = rutor.get(k) ?? rutor.set(k, { m: new Nat(), nara: [], bort: [] }).get(k)!, { m } = q, a = m.i.n
    bygg(m)
    const b = m.i.n
    m.grov = TUNT
    bygg(m)
    m.grov = 0
    q.nara.push([a, b]); q.bort.push([b, m.i.n])
    await paus()
  }
  for (const l of P.lyktor) await sak(l[0], l[1], (m) => { const q = byggLykta(l, m, sno, !!m.grov || kvalitet === 'lag'); if (!m.grov) ljus.push(q) })
  // Räckena delas i bitar, så att en lång linje inte hamnar i en enda ruta
  for (const { l, h, s } of P.racken) for (let k = 1; k < l.length; k++) {
    const a = l[k - 1], b = l[k], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 22))
    for (let j = 0; j < n; j++) { const vid = (f: number): [number, number] => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], c = vid((j + 0.5) / n); await sak(c[0], c[1], (m) => byggRacke([vid(j / n), vid((j + 1) / n)], h, s, m)) }
  }
  for (const q of P.stolpar) await sak(q[0], q[1], (m) => byggStolpe(q, m))
  for (const q of P.stenar) await sak(q[0], q[1], (m) => byggSten(q, m))
  for (const q of P.skyltar) await sak(q[0], q[1], (m) => byggSkylt(q, m))
  for (const q of P.annat) await sak(q[1], q[2], (m) => byggAnnat(q, m))

  const lista = [...rutor.values()].filter((q) => !q.m.tomt), geo: BufferGeometry[] = []
  for (const q of lista) { const g = q.m.geometri(); belys(g, ljus); geo.push(g); await paus() }
  const nat = new Samnat(geo, mat.pryl)
  nat.mesh.name = 'trakten-prylar'; nat.mesh.renderOrder = 3; grupp.add(nat.mesh) // efter pölarna, annars får stolparna en lysande stump nedtill
  const former = nat.bitar.map((b, i) => { const alla = b.ix[0], del = (L: [number, number][]) => L.map(([a, c]) => alla.subarray(a, c)); return { bit: b, nara: del(lista[i].nara), bort: del(lista[i].bort), fin: false } })
  for (const f of former) f.bit.ix = f.bort
  if (kvalitet !== 'lag') grupp.add(...nat.skuggor(former.map((f) => { const ut = new Uint32Array(f.bort.reduce((s, q) => s + q.length, 0)); let n = 0; for (const q of f.bort) { ut.set(q, n); n += q.length } return ut })))

  const sken = new Samnat(kvalitet === 'lag' ? polar(ljus, 2, 8, taKartan()) : polar(ljus, 3, 11, taKartan()), mat.pol), prickar = new Mesh(punkter(ljus, kvalitet !== 'lag'), mat.sprajt)
  sken.mesh.renderOrder = 2; sken.mesh.receiveShadow = false; prickar.renderOrder = 6; prickar.matrixAutoUpdate = false
  grupp.add(sken.mesh, prickar)
  const sken2 = sken.bitar.map((b) => ({ b, alla: b.ix }))

  const senast = new Vector3(1e9, 0, 0), oga = new Vector3()
  let tant: boolean | undefined
  const folj = (kamera?: Camera) => {
    const pa = uNatt.value > 0.005
    if (pa !== tant) { tant = pa; prickar.visible = sken.mesh.visible = pa; if (!pa) sken.vila() }
    if (!kamera) return
    if (kamera.getWorldPosition(oga).distanceToSquared(senast) > 4) {
      senast.copy(oga)
      for (const f of former) {
        const d = Math.hypot(f.bit.klot.center.x - oga.x, f.bit.klot.center.z - oga.z), fin = d < NARA[kvalitet] + (f.fin ? 6 : 0)
        if (fin !== f.fin) { f.fin = fin; f.bit.ix = fin ? f.nara : f.bort }
      }
      for (const { b, alla } of sken2) { const vill = Math.hypot(b.klot.center.x - oga.x, b.klot.center.z - oga.z) < LJUSSYN[kvalitet] ? alla : INGA; if (b.ix !== vill) b.ix = vill }
    }
    nat.uppdatera(kamera)
    if (pa) sken.uppdatera(kamera)
  }
  folj()
  return {
    grupp, uppdatera: (_, __, kamera) => folj(kamera),
    kasta() { grupp.traverse((o) => (o as Mesh).geometry?.dispose()); mat.kasta() }
  }
}
