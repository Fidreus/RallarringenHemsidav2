// De 26 husen av typ A. Varje hus byggs i sin egen ram och skrivs sedan ut i världen, ihopslaget per material och husgrupp så att det som är utom synhåll slipper ritas.
import { BufferAttribute, BufferGeometry, Group, Mesh, type Material, type Texture } from 'three/webgpu'
import type { Lager } from '../../grannar/enkelhus'
import { skapaMaterial } from '../../grannar/material'
import type { Nat } from '../../hus/geo'
import { lamnaMaterial, lanaMaterial } from '../../hus/material'
import { uNatt, uSno } from '../../miljo'
import { byggPanorama, panoramasteg } from '../../oppningar/spegling'
import type { Del, Sammanhang } from '../../typer'
import { iVarlden, type HusA } from '../data'
import { byggHus, type Huslager } from './bygg'
import { formerna } from './form'

/** Grannar på rad ritas ihop. En ruta på 50 m med ett ensamt hus delar grupp med nästa, så att ritanropen räcker. */
const GRUPPER = [[1, 7], [3, 24, 42], [8, 10, 70], [14, 16], [18, 20, 22], [26, 28, 30, 34], [38, 40], [50, 52], [54, 56, 58], [60, 62]]
type Lagernamn = keyof Lager
interface Byggt { h: HusA; l: Huslager }
/** Så nära, i meter, måste kameran vara ett av gruppens hus för att lockläkten ska ritas som geometri. */
const LAKTAVSTAND = { lag: 38, mellan: 45, hog: 60 }

/** Gränserna där glaset (sl(k) i grannar/material.ts) väljer mellan två utseenden. */
const VAL: Record<number, number> = { 4: 0.62, 5: 0.86, 9: 0.5, 14: 0.72, 16: 0.6, 18: 0.45, 19: 0.5 }, lugna = new Map<number, number>()
/**
 * Rummets slumptal, valt så att inget av glasets egna slumptal hamnar intill en gräns eller slår runt. Talet varierar i sjunde decimalen mellan bildpunkterna,
 * glaset gör det 4000 gånger större, och på en gräns blir då gardiner och tavlor prickiga.
 */
function lugnt(x: number): number {
  let v = lugna.get(x)
  if (v !== undefined) return v
  const bra = (q: number) => { for (let k = 1; k < 20; k++) { const e = Math.sin(q * (91.7 + k * 37.3) + k * 1.7) * 4375.85, s = e - Math.floor(e); if (s < 0.03 || s > 0.97 || Math.abs(s - (VAL[k] ?? -1)) < 0.03) return false } return true }
  v = Math.fround(x * 0.02)
  for (let i = 0; i < 300 && !bra(v); i++) v = Math.fround(v + 0.0000731)
  lugna.set(x, v)
  return v
}

/**
 * Skriver husens nät till en geometri i världen. Spegelvända hus får sina trianglar vända, och uv i sidled byter tecken eftersom materialen räknar ut
 * sidled ur normalen. På glaset räknas uv i stället från andra kanten. Lampornas brickor vänds mot kameran i skuggningen och ska inte vändas här.
 */
function varlden(hus: Byggt[], namn: Lagernamn): BufferGeometry | null {
  const delar: [HusA, Nat][] = hus.map(({ h, l }) => [h, l[namn]]), bas = delar.reduce((s, [, q]) => s + q.i.length, 0)
  if (!bas) return null
  if (namn === 'vagg') for (const { h, l } of hus) delar.push([h, l.lakt])
  const antal = delar.reduce((s, [, q]) => s + q.i.length, 0), hornen = delar.reduce((s, [, q]) => s + q.p.length / 3, 0)
  const flyt = namn === 'glas' || namn === 'lampa' || namn === 'sno', P = new Float32Array(hornen * 3), N = new Float32Array(hornen * 3), T = new Float32Array(hornen * 2), C = new Uint8Array(hornen * 4), D = flyt ? new Float32Array(hornen * 4) : new Uint8Array(hornen * 4), I = hornen > 65535 ? new Uint32Array(antal) : new Uint16Array(antal)
  const u8 = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 255)
  let b = 0, j = 0
  for (const [h, q] of delar) {
    const n = q.p.length / 3, { o, ex, ez, s } = h.plats, ax = ex[0] * s, az = ex[1] * s, bx = ez[0], bz = ez[1], vand = s < 0 && namn !== 'lampa'
    for (let k = 0; k < n; k++) {
      const v = b + k, k3 = k * 3, v3 = v * 3, k4 = k * 4, v4 = v * 4, x = q.p[k3], z = q.p[k3 + 2], nx = q.n[k3], nz = q.n[k3 + 2]
      P[v3] = o[0] + x * ax + z * bx; P[v3 + 1] = q.p[k3 + 1] + h.niva; P[v3 + 2] = o[1] + x * az + z * bz
      N[v3] = nx * ax + nz * bx; N[v3 + 1] = q.n[k3 + 1]; N[v3 + 2] = nx * az + nz * bz
      const u = q.t[k * 2]
      T[v * 2] = s > 0 ? u : namn === 'glas' ? q.d[k4] - u : namn === 'vagg' || namn === 'tak' ? -u : u; T[v * 2 + 1] = q.t[k * 2 + 1]
      for (let m = 0; m < 3; m++) C[v4 + m] = u8(q.c[k3 + m])
      C[v4 + 3] = 255
      if (namn === 'sno') { const dx = q.d[k4], dz = q.d[k4 + 2]; D[v4] = dx * ax + dz * bx; D[v4 + 1] = q.d[k4 + 1]; D[v4 + 2] = dx * az + dz * bz; D[v4 + 3] = q.d[k4 + 3] } else for (let m = 0; m < 4; m++) D[v4 + m] = flyt ? q.d[k4 + m] : u8(q.d[k4 + m])
    }
    for (let k = 0; k < q.i.length; k += 3, j += 3) { I[j] = b + q.i[k]; I[j + 1] = b + q.i[k + (vand ? 2 : 1)]; I[j + 2] = b + q.i[k + (vand ? 1 : 2)] }
    if (namn === 'glas') for (let k = b; k < b + n; k++) D[k * 4 + 2] = lugnt(D[k * 4 + 2])
    b += n
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('normal', new BufferAttribute(N, 3)); g.setAttribute('uv', new BufferAttribute(T, 2))
  g.setAttribute('farg', new BufferAttribute(C, 4, true)); g.setAttribute('data', new BufferAttribute(D, 4, !flyt))
  g.setIndex(new BufferAttribute(I, 1))
  g.computeBoundingSphere()
  g.userData.bas = bas
  return g
}

export async function skapaHusA(ctx: Sammanhang): Promise<Del> {
  const grupp = new Group(), fin = ctx.kvalitet === 'hog', lag = ctx.kvalitet === 'lag', bredd = lag ? 256 : 512, bilder: Partial<Record<'dag' | 'jul', Texture>> = {}, nu = (): 'dag' | 'jul' => (uNatt.value > 0.5 ? 'jul' : 'dag')
  bilder[nu()] = byggPanorama(nu() === 'jul', bredd)
  const mat = skapaMaterial(bilder[nu()]!, !lag), snomat = lanaMaterial().sno, geometrier: BufferGeometry[] = [], snonat: Mesh[] = [], lysnat: Mesh[] = [], vaggar: { g: BufferGeometry; hus: [number, number][] }[] = []
  let t0 = performance.now(), summa = 0, langst = 0
  const paus = async (ms = 25) => { const d = performance.now() - t0; if (d > ms) { summa += d; langst = Math.max(langst, d); await new Promise((r) => setTimeout(r)); t0 = performance.now() } }
  const lagg = (hus: Byggt[], lager: Lagernamn, m: Material, namn: string, skugga = false, ordning = 0) => {
    const g = varlden(hus, lager)
    if (!g) return
    const mesh = new Mesh(g, m), lyser = lager === 'lampa' || lager === 'sken'
    mesh.name = `husA-${lager}-${namn}`
    mesh.castShadow = skugga
    mesh.receiveShadow = !lyser
    mesh.renderOrder = ordning
    mesh.matrixAutoUpdate = false
    geometrier.push(g)
    grupp.add(mesh)
    if (lager === 'vagg') vaggar.push({ g, hus: hus.map(({ h }) => iVarlden(h.plats, 3, -4)) })
    if (lyser) lysnat.push(mesh); else if (lager === 'sno') snonat.push(mesh)
  }
  const alla: Byggt[] = []
  for (const nr of GRUPPER) {
    const hus: Byggt[] = []
    for (const f of formerna()) if (nr.includes(f.nr)) { hus.push({ h: f.h, l: byggHus(f, fin) }); await paus() }
    const namn = nr.join('-')
    lagg(hus, 'vagg', mat.vagg, namn, true) // takets skugga kastas av undertaket, som ligger bland väggarna
    await paus()
    lagg(hus, 'tak', mat.tak, namn)
    await paus()
    // Glas, snö och lampor är så få trianglar att de ritas i ett anrop för hela sidan. Släpp resten
    for (const q of hus) { const { glas, sno, lampa, sken } = q.l; alla.push({ h: q.h, l: { glas, sno, lampa, sken } as Huslager }) }
  }
  lagg(alla, 'glas', mat.glas, 'alla')
  lagg(alla, 'sno', snomat, 'alla')
  await paus()
  lagg(alla, 'lampa', mat.lampa, 'alla', false, 6)
  lagg(alla, 'sken', mat.sken, 'alla', false, 5)

  if (import.meta.env.DEV) console.warn(`gata/husA: ${(summa + performance.now() - t0).toFixed(0)} ms i steg om högst ${langst.toFixed(0)} ms, ${grupp.children.reduce((q, m) => q + (m as Mesh).geometry.index!.count / 3, 0)} trianglar i ${grupp.children.length} nät`)
  const syns = () => { for (const m of snonat) m.visible = uSno.value > 0.02; for (const m of lysnat) m.visible = uNatt.value > 0.02 }
  let pagar: ReturnType<typeof panoramasteg> | null = null
  syns()
  return {
    grupp,
    uppdatera(_dt, _t, kamera) {
      const { x, y, z } = kamera.position
      for (const { g, hus } of vaggar) g.setDrawRange(0, hus.some((p) => Math.hypot(p[0] - x, y, p[1] - z) < LAKTAVSTAND[ctx.kvalitet]) ? Infinity : g.userData.bas)
      // Speglingen i glaset byts mellan dag och kväll. Den andra bilden räknas fram lite i taget
      const n = nu(), b = bilder[n], annat = b ? (n === 'dag' ? 'jul' : 'dag') : n
      if (b && mat.spegel.value !== b) mat.spegel.value = b
      if (!bilder[annat]) { pagar ??= panoramasteg(annat === 'jul', bredd); const s = pagar.next(); if (s.done) { bilder[annat] = s.value; pagar = null } }
      syns()
    },
    kasta() { geometrier.forEach((g) => g.dispose()); mat.kasta(); Object.values(bilder).forEach((t) => t?.dispose()); lamnaMaterial() }
  }
}
