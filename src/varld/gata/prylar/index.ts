// Gatans prylar: lyktstolpar, staket, murar, stenblock, brevlådor, skyltar, krukor och möbler. Allt slås ihop per material och kvarter, så att det räcker med sex ritanrop (samnat.ts).
import { BufferAttribute, BufferGeometry, Group, Mesh, Vector3, type Camera, type Material } from 'three/webgpu'
import { uNatt, uSno } from '../../miljo'
import type { Del, Kvalitet, Sammanhang } from '../../typer'
import { nivaVarld } from '../../mark/hojd'
import { hojd, type P2 } from '../data'
import { hojdMark } from '../hojd'
import { Samnat, utomSyn, type Bit } from '../samnat'
import { NARA66, avstRekt, mjuk, tillRam } from '../mark/former'
import { Nat, Snonat } from './form'
import { brevlada, lykta, skap, skyltar, type Ljus } from './gatan'
import { HINDER, type Hinderslag } from './hinder'
import { BREVLADOR, CYKLAR, FLAGGSTANG, KARL, KRUKOR, LYKTOR, MOBLER, MURAR, SKAP, STAKET, STENAR, STUDSMATTOR, TRADSKYDD, TUNNA, LEKSTUGA, GUNGA, KLATTER, ODLING, PERGOLA, VAXTHUS } from './lista'
import { skapaMaterial } from './material'
import { cykel, gunga, karl, kruka, lekstuga, mobel, studsmatta, tradskydd, tunna } from './mobler'
import { jord, mitten, mur, sten } from './murar'
import { staket } from './staket'
import { damm, klatterstallning, odling, pergola, vaxthus } from './tradgardar'

/**
 * Allt finns i två former i samma nät: en för nära håll och en förenklad för långt håll (`grov` i form.ts). Vilken som ritas avgörs för varje sak för sig,
 * och när någon byter form packas trianglarna om. Antalet ritanrop är detsamma hela tiden.
 */
/** Kvarterens mitt. Varje sak hör till det närmaste, så att det som är bakom kameran hoppas över. */
const KVARTER: [number, number][] = [[-82, 105], [-40, 88], [-44, 42], [-8, 6], [-54, -22], [-68, -88], [-14, -72], [32, -56], [64, -98], [104, -128]]
/** Så långt bort, i meter, byter en sak till den förenklade formen, och så långt bort ritas inte längre krukor, möbler och cyklar. */
const NARA = { lag: 13, mellan: 18, hog: 26 }, SMATT = { lag: 34, mellan: 48, hog: 75 }
/** Det som är tunnare än så här i meter saknas i den förenklade formen: mindre än en och en halv bildpunkt på det avståndet. */
const TUNT = { lag: 0.045, mellan: 0.04, hog: 0.026 }
const kvarter = (x: number, z: number) => { let b = 0, d = 1e9; KVARTER.forEach(([a, c], k) => { const q = (x - a) ** 2 + (z - c) ** 2; if (q < d) { d = q; b = k } }); return b }

/** Ljuspölarna på den färdiga marken runt nr 66 och skensprajterna. All annan mark har lyktornas ljus i sina material (mark/lyktsken.ts), så pölarna slutar vid kanten. */
function skenet(L: Ljus[]) {
  const P: number[] = [], S: number[] = [], M: number[] = [], I: number[] = [], Q: number[] = [], K: number[] = [], J: number[] = []
  for (const l of L) {
    // Rutnät i polära koordinater som följer marken, lite längre i sidled längs gatan
    const R = 10, V = 28, bas = P.length / 3
    if (avstRekt(...tillRam(...l.m), NARA66) < l.r) {
      for (let a = 0; a <= R; a++) for (let v = 0; v < V; v++) { const q = (a / R) ** 1.2, w = (v / V) * Math.PI * 2, c = Math.cos(w) * q, s = Math.sin(w) * q, x = l.m[0] + (l.n[0] * c - l.n[1] * s) * l.r, z = l.m[1] + (l.n[1] * c + l.n[0] * s) * l.r, h = tillRam(x, z); P.push(x, nivaVarld(x, z), z); S.push(c, s, l.styrka); M.push(...h, 0.24 * mjuk(0, 2.5, -avstRekt(...h, NARA66))) }
      for (let a = 0; a < R; a++) for (let v = 0; v < V; v++) { const p = bas + a * V + v, q = bas + a * V + ((v + 1) % V); I.push(p, q, p + V, q, q + V, p + V) }
    }
    const b2 = Q.length / 3
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { Q.push(...l.p); K.push(x, y, 0.12) }
    J.push(b2, b2 + 1, b2 + 2, b2, b2 + 2, b2 + 3)
  }
  const nat = (p: number[], s: number[], i: number[], ut: number) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('sken', new BufferAttribute(new Float32Array(s), 3)); g.setIndex(i); g.computeBoundingSphere(); g.boundingSphere!.radius += ut; return g }
  const pol = nat(P, S, I, 1)
  pol.setAttribute('ram', new BufferAttribute(new Float32Array(M), 3))
  return { pol, sprajt: nat(Q, K, J, 3) }
}

/** Fotskuggorna: hur mörka, hur breda i meter och hur stor del av hindrets bredd som står på marken. */
const FOT: Record<Hinderslag, [number, number, number]> = { lykta: [0.65, 0.22, 0.7], staket: [0.34, 0.28, 0.2], mur: [0.62, 0.3, 1], sten: [0.56, 0.36, 0.84], brevlada: [0.62, 0.26, 0.55], skap: [0.7, 0.3, 1], skylt: [0.45, 0.18, 0.2], flaggstang: [0.55, 0.25, 0.7], mobel: [0.45, 0.5, 0.7], kruka: [0.78, 0.24, 0.72], cykel: [0.5, 0.26, 0.15] }
function fotskuggor() {
  const P: number[] = [], S: number[] = [], M: number[] = [], I: number[] = []
  for (const h of HINDER) {
    const [mork, bred, del] = FOT[h.slag], rund = h.form === 'cirkel', hx = rund ? h.r * del : h.l / 2, hz = rund ? hx : (h.b / 2) * del, m = Math.min(bred, rund ? h.r * 0.9 + 0.05 : 1), c = rund ? 1 : Math.cos(h.v), s = rund ? 0 : Math.sin(h.v), A = Math.min(12, Math.max(1, Math.ceil((hx + m) / 0.8))), B = Math.min(4, Math.max(1, Math.ceil((hz + m) / 0.8))), bas = P.length / 3
    for (let a = 0; a <= A; a++) for (let b = 0; b <= B; b++) { const u = ((a / A) * 2 - 1) * (hx + m), v = ((b / B) * 2 - 1) * (hz + m), x = h.x + u * c - v * s, z = h.z + u * s + v * c; P.push(x, hojdMark(x, z, h.slag === 'mur' ? 9 : -0.3) + 0.012, z); S.push(u / m, v / m, mork); M.push(hx / m, hz / m) }
    for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) { const p = bas + a * (B + 1) + b, q = p + B + 1; I.push(p, p + 1, q, q, p + 1, q + 1) }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); g.setAttribute('sken', new BufferAttribute(new Float32Array(S), 3)); g.setAttribute('matt', new BufferAttribute(new Float32Array(M), 2)); g.setIndex(I); g.computeBoundingSphere()
  return g
}

/** Hur mycket lyktorna lyser på varje hörn: starkast rakt under armaturen, mindre på det som är vänt bort. */
export function belys(g: BufferGeometry, L: Ljus[]) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, n = P.length / 3, ut = new Float32Array(n), { center: c, radius } = g.boundingSphere!, nara = L.filter((l) => Math.hypot(l.p[0] - c.x, l.p[2] - c.z) < radius + 13)
  for (let k = 0; k < n; k++) {
    let e = 0
    for (const l of nara) {
      const x = l.p[0] - P[k * 3], y = l.p[1] - P[k * 3 + 1], z = l.p[2] - P[k * 3 + 2], d2 = x * x + y * y + z * z
      if (d2 > 200 || y < 0) continue
      const d = Math.sqrt(d2), mot = (x * N[k * 3] + y * N[k * 3 + 1] + z * N[k * 3 + 2]) / d, ned = y / d
      e += ((l.styrka / 7) * (Math.max(0, mot) * 0.85 + 0.12) * ned * 34) / (d2 + 4) * Math.max(0, 1 - d2 / 200)
    }
    ut[k] = Math.min(1, Math.sqrt(e))
  }
  g.setAttribute('ljus', new BufferAttribute(ut, 1))
}

/** En sak: var den står, och vilken form som ritas just nu (0 nära, 1 förenklad, 2 ingen). */
interface Sak { linje: P2[]; y: number; smatt: boolean; form: 0 | 1 | 2; knippen: Knippe[] }
/** Ett kvarters trianglar. bitar = [sak, början på den nära formen, början på den förenklade, slutet]. `skugga` = det som ritas i solens skuggkarta. */
interface Knippe { nat: Nat | Snonat; bitar: [Sak, number, number, number][]; bit?: Bit; alla?: Uint32Array; skugga?: BufferGeometry }
/** Meter från kameran till en linje på marken. Höjden räknas först ovanför huvudhöjd. */
function avstand({ linje: L, y }: Sak, p: Vector3) {
  let d2 = 1e12
  for (let k = L.length > 1 ? 1 : 0; k < L.length; k++) { const a = L[Math.max(0, k - 1)], b = L[k], ux = b[0] - a[0], uz = b[1] - a[1], t = Math.min(1, Math.max(0, ((p.x - a[0]) * ux + (p.z - a[1]) * uz) / (ux * ux + uz * uz || 1))); d2 = Math.min(d2, (a[0] + ux * t - p.x) ** 2 + (a[1] + uz * t - p.z) ** 2) }
  return Math.hypot(Math.sqrt(d2), Math.max(0, p.y - y - 3))
}
/** Väljer trianglarna som ska ritas. Bara det stora kastar skugga. */
function packa(k: Knippe) {
  const lista = (smatt: boolean) => k.bitar.filter(([s]) => s.smatt === smatt && s.form < 2).map(([s, a, b, c]) => (s.form ? k.alla!.subarray(b, c) : k.alla!.subarray(a, b))), stort = lista(false)
  k.bit!.ix = [...stort, ...lista(true)]
  if (!k.skugga) return
  const index = k.skugga.index!
  let n = 0
  for (const l of stort) { (index.array as Uint32Array).set(l, n); n += l.length }
  k.skugga.setDrawRange(0, n); index.clearUpdateRanges(); index.addUpdateRange(0, n); index.needsUpdate = true
}

export async function skapaGatuprylar(ctx: Sammanhang): Promise<Del> {
  const { kvalitet } = ctx, grupp = new Group(), fin = kvalitet === 'hog', mat = skapaMaterial(), lysnat: Mesh[] = [], saker: Sak[] = []
  const knippe = (nat: Nat | Snonat): Knippe => ({ nat, bitar: [] }), pryl = KVARTER.map(() => knippe(new Nat())), stenar = KVARTER.map(() => knippe(new Nat())), sno = KVARTER.map(() => knippe(new Snonat(!fin)))
  let t0 = performance.now(), summa = 0, langst = 0
  const paus = async (ms = 20) => { const d = performance.now() - t0; if (d > ms) { summa += d; langst = Math.max(langst, d); await new Promise((r) => setTimeout(r)); t0 = performance.now() } }
  /** Bygger en sak i båda formerna i kvarterets nät. */
  const sak = async (linje: P2[], slag: 'stort' | 'smatt' | 'sten', bygg: (m: Nat, s: Snonat, fin: boolean, kval: Kvalitet) => void) => {
    const mitt = linje.length > 1 ? mitten(linje) : linje[0], k = kvarter(...mitt), A = (slag === 'sten' ? stenar : pryl)[k], B = sno[k], o: Sak = { linje, y: hojd(...mitt), smatt: slag === 'smatt', form: 0, knippen: [] }, m = A.nat as Nat, s = B.nat as Snonat, a = m.i.n, b = s.i.n
    bygg(m, s, fin, kvalitet)
    const a1 = m.i.n, b1 = s.i.n
    m.grov = s.grov = TUNT[kvalitet]
    bygg(m, s, false, 'lag')
    m.grov = s.grov = 0
    for (const [q, x0, x1, x2] of [[A, a, a1, m.i.n], [B, b, b1, s.i.n]] as const) if (x2 > x0) { q.bitar.push([o, x0, x1, x2]); o.knippen.push(q) }
    saker.push(o)
    await paus()
  }
  const p = (o: { x: number; z: number }): P2[] => [[o.x, o.z]]

  const ljus: Ljus[] = []
  for (const l of LYKTOR) await sak(p(l), 'stort', (m, s, f) => { const q = lykta(l, m, s, f); if (!m.grov) ljus.push(q) })
  // Insynsskyddet bakom nr 66 byggs med huset (hus/tillbehor.ts) men står i listan som hinder
  for (const [k, q] of STAKET.entries()) if (q.nr !== 66) await sak(q.linje, 'stort', (m, s, f) => staket(q, m, s, k, f))
  for (const [k, q] of MURAR.entries()) await sak(q.linje, 'sten', (m, s, _, kval) => mur(q, m, s, k, kval))
  await sak([[-53, -2.4]], 'sten', (m) => jord(m))
  for (const [k, q] of STENAR.entries()) await sak(p(q), 'sten', (m, s, _, kval) => sten(q, m, s, k, kval))
  for (const q of BREVLADOR) await sak(p(q), 'stort', (m, s, f) => brevlada(q, m, s, f))
  for (const [k, q] of SKAP.entries()) await sak(p(q), 'stort', (m, s) => skap(q, m, s, k))
  await sak(p(FLAGGSTANG), 'stort', (m, s, f) => skyltar(m, s, f))
  for (const [k, q] of KRUKOR.entries()) await sak(p(q), 'smatt', (m, s, f) => kruka(q, m, s, k, f))
  for (const [k, q] of MOBLER.entries()) await sak(p(q), q.slag === 'attkant' ? 'stort' : 'smatt', (m, s, f) => mobel(q, m, s, k, f))
  for (const q of CYKLAR) await sak(p(q), 'smatt', (m, s, f) => cykel(q, m, s, f))
  for (const q of KARL) await sak(p(q), 'smatt', (m, s, f) => karl(q, m, s, f))
  for (const q of STUDSMATTOR) await sak(p(q), 'stort', (m, s, f) => studsmatta(q, m, s, f))
  for (const [x, z] of TRADSKYDD) await sak([[x, z]], 'smatt', (m, s, f) => tradskydd(x, z, m, s, f))
  await sak(p(TUNNA), 'smatt', (m, s, f) => tunna(m, s, f))
  await sak(p(LEKSTUGA), 'stort', (m, s) => lekstuga(m, s))
  await sak(p(GUNGA), 'stort', (m, _, f) => gunga(m, f))
  await sak([[-90.3, 7.1]], 'stort', (m) => damm(m))
  await sak(p(VAXTHUS), 'stort', (m, s) => vaxthus(m, s))
  await sak(p(KLATTER), 'stort', (m, s) => klatterstallning(m, s))
  for (const q of ODLING) await sak(p(q), 'stort', (m, s) => odling(q, m, s))
  await sak(p(PERGOLA), 'stort', (m) => pergola(m))

  const lagg = (g: BufferGeometry, m: Material, namn: string, ordning: number) => {
    const o = new Mesh(g, m)
    o.name = `prylar-${namn}`; o.matrixAutoUpdate = false; o.renderOrder = ordning
    grupp.add(o)
    return o
  }
  const naten: Samnat[] = []
  for (const [lista, m, namn] of [[pryl, mat.pryl, 'pryl'], [stenar, mat.sten, 'sten'], [sno, mat.sno, 'sno']] as const) {
    const fulla = lista.filter((k) => !k.nat.tomt), geometrier: BufferGeometry[] = []
    for (const k of fulla) { const g = k.nat.geometri(); belys(g, ljus); geometrier.push(g); await paus() }
    const nat = new Samnat(geometrier, m)
    nat.mesh.name = `prylar-${namn}`; nat.mesh.renderOrder = 3
    naten.push(nat); grupp.add(nat.mesh)
    for (const [i, k] of fulla.entries()) {
      k.bit = nat.bitar[i]; k.alla = k.bit.ix[0]
      if (namn !== 'sno') { const o = nat.skugga(k.bit, k.alla.slice()); k.skugga = o.geometry; grupp.add(o) }
      packa(k)
    }
    await paus()
  }
  const sk = skenet(ljus)
  lagg(fotskuggor(), mat.fot, 'fot', 1)
  lysnat.push(lagg(sk.pol, mat.pol, 'pol', 2), lagg(sk.sprajt, mat.sprajt, 'sprajt', 6))
  // Snö och ljus har en triangel kvar när de ligger utom synhåll, så att deras shader ändå är byggd när läget byts
  let ljusPa: boolean | undefined
  const senast = new Vector3(1e9, 0, 0), ny = new Vector3()
  const folj = (kamera?: Camera) => {
    const l = uNatt.value > 0.005
    if (kamera && ny.copy(kamera.position).distanceToSquared(senast) > 0.4) {
      const om = new Set<Knippe>()
      senast.copy(ny)
      // Två meters spel åt vardera hållet, så att en sak inte byter fram och tillbaka
      for (const o of saker) { const d = avstand(o, ny), form = d < NARA[kvalitet] + (o.form ? 0 : 2) ? 0 : !o.smatt || d < SMATT[kvalitet] + (o.form === 2 ? 0 : 2) ? 1 : 2; if (form !== o.form) { o.form = form; for (const k of o.knippen) om.add(k) } }
      for (const k of om) packa(k)
    }
    if (kamera) for (const n of naten) if (n === naten[2] && uSno.value <= 0.005) n.vila(); else n.uppdatera(kamera)
    if (l !== ljusPa) { ljusPa = l; for (const m of lysnat) { m.geometry.setDrawRange(0, l ? Infinity : 3); utomSyn(m, !l) } }
  }
  folj()
  const d = performance.now() - t0
  summa += d; langst = Math.max(langst, d)
  if (import.meta.env.DEV) { const tri = (L: Knippe[], v: 0 | 1) => Math.round(L.reduce((s, k) => s + k.bitar.reduce((q, [, a, b, c]) => q + (v ? c - b : b - a) / 3, 0), 0)); console.warn(`gatuprylar: ${Math.round(summa)} ms, längsta steget ${Math.round(langst)} ms, trianglar nära/på håll: pryl ${tri(pryl, 0)}/${tri(pryl, 1)}, sten ${tri(stenar, 0)}/${tri(stenar, 1)}, snö ${tri(sno, 0)}/${tri(sno, 1)}`) }
  return { grupp, uppdatera: (_, __, kamera) => folj(kamera), kasta() { for (const m of grupp.children) (m as Mesh).geometry.dispose(); mat.kasta() } }
}
