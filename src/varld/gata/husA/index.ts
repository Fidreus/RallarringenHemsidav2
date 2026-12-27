// De 26 husen av typ A. Varje hus byggs i sin egen ram och skrivs sedan ut i världen, ihopslaget per material (samnat.ts).
import { BufferAttribute, BufferGeometry, Group, Mesh, type Material } from 'three/webgpu'
import type { Lager } from '../../grannar/enkelhus'
import { lamnaGrannmaterial, lanaGrannmaterial } from '../../grannar/material'
import type { Nat } from '../../hus/geo'
import { lamnaMaterial, lanaMaterial } from '../../hus/material'
import { uNatt, uSno } from '../../miljo'
import type { Del, Sammanhang } from '../../typer'
import { iVarlden, type HusA } from '../data'
import { Samnat } from '../samnat'
import { byggHus, type Huslager } from './bygg'
import { formerna } from './form'
import { avstandsmatt, laggSlatt, Pahall, TAKHALL } from '../../fjarran'
import { LAKTAVSTAND } from './verktyg'

type Lagernamn = keyof Lager
interface Byggt { h: HusA; l: Huslager }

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
  const grupp = new Group(), fin = ctx.kvalitet === 'hog', lan = await lanaGrannmaterial(ctx.kvalitet !== 'lag'), { mat } = lan, snomat = lanaMaterial().sno, snonat: Mesh[] = [], lysnat: Mesh[] = []
  let t0 = performance.now(), summa = 0, langst = 0
  const paus = async (ms = 25) => { const d = performance.now() - t0; if (d > ms) { summa += d; langst = Math.max(langst, d); await new Promise((r) => setTimeout(r)); t0 = performance.now() } }
  const lagg = (lager: 'glas' | 'sno' | 'lampa' | 'sken', m: Material, ordning = 0) => {
    const g = varlden(alla, lager)
    if (!g) return
    const mesh = new Mesh(g, m), lyser = lager === 'lampa' || lager === 'sken'
    mesh.name = `husA-${lager}`
    mesh.receiveShadow = !lyser
    mesh.renderOrder = ordning
    mesh.matrixAutoUpdate = false
    grupp.add(mesh)
    if (lyser) lysnat.push(mesh); else if (lager === 'sno') snonat.push(mesh)
  }
  const alla: Byggt[] = [], vagg: BufferGeometry[] = [], tak: BufferGeometry[] = [], takgrans: [fina: number, enkla: number, slata: number][] = []
  for (const f of formerna()) {
    const l = byggHus(f, fin), hus = [{ h: f.h, l }]; await paus()
    // I hög kvalitet är taken två tredjedelar av husens trianglar. På håll och under snö räcker den enklare formen, som ligger sist i samma nät
    if (fin) { hus.push({ h: f.h, l: byggHus(f, false) }); await paus() }
    // Sist i varje hus tak ligger den släta formen för långt håll (fjarran.ts), tagen ur den enklaste av de två
    const enkel = hus[hus.length - 1].l.tak, nara = fin ? l.tak.i.length : laggSlatt(l.tak), grans = fin ? laggSlatt(enkel) : nara
    vagg.push(varlden([hus[0]], 'vagg')!); tak.push(varlden(hus, 'tak')!); takgrans.push([nara, fin ? nara + grans : nara, fin ? nara + enkel.i.length : enkel.i.length]); await paus()
    // Släpp det som är utskrivet
    alla.push({ h: f.h, l: { glas: l.glas, sno: l.sno, lampa: l.lampa, sken: l.sken } as Huslager })
  }
  const vaggnat = new Samnat(vagg, mat.vagg); await paus()
  const taknat = new Samnat(tak, mat.tak); await paus()
  vaggnat.mesh.name = 'husA-vagg'; taknat.mesh.name = 'husA-tak'
  /** Väggarna med och utan läkt. Läkten kastar ingen skugga: den är tunn som skuggkartans punkter, och i släpljus blir skuggan lösa streck. Takets skugga kastas av undertaket, som ligger bland väggarna. */
  const vaggar = vaggnat.bitar.map((bit, i) => ({ bit, plats: iVarlden(alla[i].h.plats, 3, -4), nara: bit.ix, bort: [bit.ix[0].subarray(0, vagg[i].userData.bas)] }))
  const takbitar = taknat.bitar.map((bit, i) => {
    const [a, b, c] = takgrans[i], del = (fran: number, till: number) => [bit.ix[0].subarray(fran, till)], nara = del(0, a), [x, z] = vaggar[i].plats
    return { bit, nara, bort: fin ? del(a, b) : nara, slat: del(b, c), pahall: new Pahall(x, z, TAKHALL) }
  })
  grupp.add(vaggnat.mesh, taknat.mesh, ...vaggnat.skuggor(vaggar.map((v) => v.bort[0])))
  lagg('glas', mat.glas); lagg('sno', snomat); await paus()
  lagg('lampa', mat.lampa, 6); lagg('sken', mat.sken, 5)

  if (import.meta.env.DEV) console.warn(`gata/husA: ${(summa + performance.now() - t0).toFixed(0)} ms i steg om högst ${langst.toFixed(0)} ms, ${grupp.children.reduce((q, m) => q + (m.castShadow ? 0 : (m as Mesh).geometry.index!.count / 3), 0)} trianglar`)
  const syns = () => { for (const m of snonat) m.visible = uSno.value > 0.02; for (const m of lysnat) m.visible = uNatt.value > 0.02 }
  syns()
  return {
    grupp,
    uppdatera(_dt, tid, kamera) {
      const { x, y, z } = kamera.position, lakt = LAKTAVSTAND[ctx.kvalitet] * avstandsmatt()
      for (const v of vaggar) v.bit.ix = Math.hypot(v.plats[0] - x, y, v.plats[1] - z) < lakt ? v.nara : v.bort
      const takavstand = uSno.value > 0.5 ? 25 : lakt
      takbitar.forEach((t, i) => { const p = vaggar[i].plats; t.bit.ix = t.pahall.ny(kamera) ? t.slat : Math.hypot(p[0] - x, y, p[1] - z) < takavstand ? t.nara : t.bort })
      vaggnat.uppdatera(kamera); taknat.uppdatera(kamera)
      lan.uppdatera(tid)
      syns()
    },
    kasta() { grupp.children.forEach((m) => (m as Mesh).geometry.dispose()); lamnaGrannmaterial(ctx.kvalitet !== 'lag'); lamnaMaterial() }
  }
}
