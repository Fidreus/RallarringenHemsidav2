/**
 * Människorna på gatan, i vinterkläder och några av dem i sommarkläder. Ett skinnat nät per människa (kläder, ansikte, händer, skyffel och mugg i samma ritanrop)
 * och ett ritanrop för det som svävar: skuggfläck, andedräkt, ånga, snö från skyffeln och cigarrök. Alla delar två material och samma skelett.
 *
 *   const m = skapaManniska(ctx, 'skottare'); scen.add(m.grupp)
 *   m.uppdatera(dt, { fart: 0.2, svang: 0, hallning: 'skotta', blick: [0, 0], takt: 2 }, avstand)    varje bild
 *
 * Origo på marken mellan fötterna, +z framåt. Snön kastas åt vänster (+x).
 * 'kora' och 'sitt': sitsens ovansida är 0,45 m över origo, ratten 0,40 m framför och 0,83 m upp.
 * 'njut': r.stol säger hur långt ner i stolen han har kommit och var koppen står. Gruppen står mitt i stolen när han sitter och STEGET (../kaffestund.ts) längre fram när han står.
 * 'cykla': sadel 0,95 m, vevlager 0,30 m upp och 0,18 m fram, handtag 1,10 m upp, 0,55 m fram och 0,28 m åt sidan. Styrstammen 0,65 m fram.
 * 'blas': röret följer r.svep och munstycke() i ../blas.ts. På ett tak säger r.tak = { lutning, gir } hur det faller, åt vilket håll han än går.
 * Ligger gruppen i ett objekt med userData.vev eller userData.ratt (radianer) följer fötterna veven och händerna styret.
 */
import { Group, SkinnedMesh, Sphere, Vector3, type BufferGeometry, type MeshBasicNodeMaterial, type MeshStandardNodeMaterial } from 'three/webgpu'
import { andrum } from '../../andrum'
import { SOL } from '../../ljus'
import { uNatt, uSno } from '../../miljo'
import { solriktning } from '../../plats'
import { slump } from '../../slump'
import type { Kvalitet, Sammanhang } from '../../typer'
import { fotyta7, i7 } from '../regi'
import type { Figur, Rorelse } from '../typer'
import { max, min } from './form'
import { byggManniska, byggStege, byggTakfalt, type Falt, harBlas, harSkyffel, harSommar, skalaFor, type Roll } from './kropp'
import { FOT, I, Skelett } from './pose'
import { Rorelser } from './rorelse'
import { Svav } from './svav'
import { BIT, kroppsmaterial, svavmaterial } from './yta'

export type { Roll } from './kropp'
export { STEGE } from './kropp'

/** Materialen är gemensamma och kastas när den sista människan är borta. */
const delat = new Map<Kvalitet, { kropp: MeshStandardNodeMaterial; svav: MeshBasicNodeMaterial; antal: number }>()
function lana(k: Kvalitet) {
  let d = delat.get(k)
  if (!d) delat.set(k, (d = { kropp: kroppsmaterial(k), svav: svavmaterial(k), antal: 0 }))
  d.antal++
  return d
}
function lamna(k: Kvalitet) {
  const d = delat.get(k)
  if (!d || --d.antal) return
  d.kropp.dispose(); d.svav.dispose(); delat.delete(k)
}

/** Näten delas av dem som har samma roll. */
const former = new Map<string, { geo: BufferGeometry; antal: number }>()
function form(roll: Roll, k: Kvalitet | 'fjarran', sommar: boolean) {
  const n = roll + k + sommar
  let f = former.get(n)
  if (!f) former.set(n, (f = { geo: byggManniska(roll, k, sommar).geometri(), antal: 0 }))
  f.antal++
  return f.geo
}
function lamnaForm(n: string) {
  const f = former.get(n)
  if (f && !--f.antal) { f.geo.dispose(); former.delete(n) }
}

/** Meter där den glesa formen tar över, och där bara skuggan svävar. */
const GLES: Record<Kvalitet, number> = { lag: 13, mellan: 20, hog: 30 }
const SOLIDAG = solriktning(SOL.dag.azimut, SOL.dag.hojd)
let nummer = 0

export function skapaManniska(ctx: Sammanhang, roll: Roll): Figur {
  const kval = ctx.kvalitet, mat = lana(kval), grupp = new Group(), inre = new Group(), sk = new Skelett(), fro = ++nummer * 131 + roll.length, ror = new Rorelser(sk, harSkyffel(roll), fro, skalaFor(roll)), rnd = slump(fro + 7)
  let sommar = harSommar(roll) && ctx.lage !== 'jul', borta = false // sommar = vilka kläder den har på sig
  /** Garderoben: näten den har lånat. De för den andra årstiden ligger kvar, så att nästa byte går fort. */
  const mina = new Map<string, BufferGeometry>()
  const hamta = (k: Kvalitet | 'fjarran', s: boolean) => { const n = k + s; let g = mina.get(n); if (!g) mina.set(n, (g = form(roll, k, s))); return g }
  /** Skyffel på vintern, lövblås på sommaren. */
  const redskap = () => ror.redskap(harSkyffel(roll) && !sommar, harBlas(roll) && sommar)
  redskap(); ror.cigarr = roll === 'njutare'
  grupp.name = `människa ${roll}`
  inre.scale.setScalar(skalaFor(roll))
  grupp.add(inre)
  const nat = (k: Kvalitet | 'fjarran'): SkinnedMesh => {
    const m = new SkinnedMesh(hamta(k, sommar), mat.kropp)
    m.name = `liv människa ${roll}`
    m.bindMode = 'detached' // benen räknas i figurens egna mått
    m.skeleton = sk.skelett
    m.boundingSphere = new Sphere(new Vector3(0, 0.95, 0.15), 1.7)
    m.receiveShadow = true; m.castShadow = false
    m.userData.liv = { x: 0, y: 0, z: 0, w: fro % 17 }
    inre.add(m)
    return m
  }
  const nara = nat(kval), fjarran = nat('fjarran'), svav = new Svav(roll === 'njutare' ? (kval === 'lag' ? 70 : 150) : !harSkyffel(roll) ? 42 : kval === 'lag' ? 90 : kval === 'mellan' ? 210 : 360, mat.svav), M = svav.mesh.userData as Svav['data']
  fjarran.visible = false
  grupp.add(svav.mesh)
  const p = new Vector3(), v = new Vector3(), forra = new Vector3(), bladfart = new Vector3()
  const luftnara = kval === 'lag' ? 20 : 90 // längre bort ritas bara kroppen
  /** Var gruppen stod förra bilden. */
  const stod = new Vector3(NaN)
  if (harBlas(roll)) ror.takyta = (x, z) => {
    const k = inre.scale.x, v = grupp.rotation.y, s = Math.sin(v), c = Math.cos(v), p = grupp.position, [X, Z] = i7({ x: p.x + (x * c + z * s) * k, z: p.z + (z * c - x * s) * k })
    return (fotyta7(X, Z) - p.y) / k
  }
  let takgir = 0, dammSkuld = 0, snoSkuld = 0, andSkuld = 0, rokSkuld = 0, strimma = 0
  const tathet = kval === 'lag' ? 0.45 : kval === 'mellan' ? 1 : 1.6

  return {
    grupp,
    uppdatera(dt: number, r: Readonly<Rorelse>, avstand: number) {
      const syns = avstand < 160, gles = fjarran.visible ? avstand > GLES[kval] - 1.5 : avstand > GLES[kval]
      nara.visible = syns && !gles; fjarran.visible = syns && gles; svav.mesh.visible = avstand < luftnara
      if (harSommar(roll) && sommar !== (uSno.value as number) < 0.5) {
        sommar = !sommar; redskap()
        nara.geometry = hamta(kval, sommar); fjarran.geometry = hamta('fjarran', sommar)
      }
      const f = grupp.parent?.userData
      ror.vev = typeof f?.vev === 'number' ? f.vev : null; ror.ratt = typeof f?.ratt === 'number' ? f.ratt : null
      if (r.tak?.gir !== undefined) grupp.updateWorldMatrix(true, false) // lutningen ska stämma med hur han är vänd nu, inte i förra bilden
      const g = grupp.matrixWorld.elements, gir = Math.atan2(g[8], g[10])
      if (r.hallning === 'skottatak') takgir = gir
      ror.fallgir = (r.tak?.gir ?? takgir) - gir; ror.sno = uSno.value as number
      // På taket och runt hörnen går han inte alltid åt det håll han är vänd: fötterna ska stå still ändå
      if (sommar && harBlas(roll) && dt > 0) {
        const { x, z } = grupp.position, v = grupp.rotation.y, s = Math.sin(v), c = Math.cos(v), a = (x - stod.x) / dt, b = (z - stod.z) / dt
        ror.mark = Math.hypot(a, b) < 6 ? [a * s + b * c, a * c - b * s] : null // NaN första gången
        stod.set(x, 0, z)
      } else ror.mark = null
      ror.uppdatera(dt, r)
      const u = (gles ? fjarran : nara).userData.liv
      u.x = ror.liv[0]; u.y = ror.liv[1]; u.z = ror.liv[2]
      if (avstand >= luftnara) return
      inre.updateWorldMatrix(true, false)
      const W = inre.matrixWorld, P = ror.ut, y0 = grupp.matrixWorld.elements[13], stel = r.hallning === 'kora' || r.hallning === 'cykla' || r.hallning === 'sitt' || r.hallning === 'klattra', satt = r.hallning === 'njut' ? (r.stol?.nere ?? 1) : 0, lut = r.hallning === 'skottatak' ? Math.tan(r.tak?.lutning ?? 0.45) : 0

      // Skuggorna följer fötterna och kroppen
      const natt = uNatt.value as number, [lx, lz] = ror.lut
      for (let i = 0; i < 2; i++) {
        const o = I.fot + i * FOT, s = i ? M.fotH : M.fotV
        p.set(P[o], -lx * P[o] - lz * P[o + 2], P[o + 2] + 0.05).applyMatrix4(W)
        s.set(p.x, p.y, p.z, stel ? 0 : max(0, 1 - P[o + 1] * 7 * +!(lx || lz)) * (0.8 - 0.25 * satt))
      }
      p.set(P[0] * 0.7, 0, P[2] * 0.5 + 0.03).applyMatrix4(W)
      M.kropp.set(p.x, p.y, p.z, r.hallning === 'kora' || r.hallning === 'klattra' ? 0 : 0.5 + 0.06 * (1 - natt))
      const e = grupp.matrixWorld.elements // takets lutning, i världens x och z
      M.skugga.set(-SOLIDAG.x * (1 - natt) + 0.001, -SOLIDAG.z * (1 - natt), -lx * e[0] - lz * e[8], -lx * e[2] - lz * e[10])

      const sno = uSno.value as number, h = ror.h, nara2 = avstand < 45
      if (sno > 0.05 && nara2 && dt > 0) {
        // Andedräkten: små puffar som bromsas in och löses upp
        if (h.ande > 0 && r.hallning !== 'kora') {
          andSkuld += dt * 11 * h.ande * (kval === 'lag' ? 0.6 : 1)
          while (andSkuld > 1) {
            andSkuld--
            p.copy(sk.mun).applyMatrix4(W); v.copy(sk.framat).transformDirection(W)
            const k = 0.55 + 0.35 * rnd()
            svav.fod(BIT.puff, p.x, p.y, p.z, v.x * k + (rnd() - 0.5) * 0.12 + e[8] * r.fart * 0.8, v.y * k - 0.1 + rnd() * 0.12, v.z * k + (rnd() - 0.5) * 0.12 + e[10] * r.fart * 0.8, 1.1 + rnd() * 0.7, 0.018, 0.1 + 0.07 * rnd(), rnd(), y0, (0.10 + 0.06 * h.ande) * sno)
          }
        }
        if (h.rok) {
          rokSkuld += dt * (kval === 'lag' ? 3.5 : 7)
          while (rokSkuld > 1) { rokSkuld--; p.copy(sk.kopp).applyMatrix4(W); svav.fod(BIT.puff, p.x + (rnd() - 0.5) * 0.035, p.y + 0.005, p.z + (rnd() - 0.5) * 0.035, (rnd() - 0.5) * 0.1, 0.24 + rnd() * 0.14, (rnd() - 0.5) * 0.1, 1.3 + rnd() * 0.9, 0.016, 0.06 + 0.05 * rnd(), rnd(), y0, 0.12) }
        }
        // Snön från skyffeln: klumpar i en båge, damm som hänger kvar
        p.copy(sk.blad).applyMatrix4(W)
        if (dt > 1e-4) bladfart.subVectors(p, forra).divideScalar(dt)
        if (h.kast > 0 || h.skjut > 0) {
          const takt = r.takt ?? 1, m = min(1, 4.2 / (bladfart.length() + 0.01)), tag = h.kast > 0
          snoSkuld += min(dt, 0.05) * tathet * (tag ? 620 : 150) * max(0.8, takt)
          while (snoSkuld > 1) {
            snoSkuld--
            const q = rnd(), a = rnd() - 0.5, b = rnd() - 0.5, c = rnd()
            v.set(a * 0.36, 0.05 + c * 0.09, b * 0.32).transformDirection(W).multiplyScalar(0.05 + 0.2 * rnd()) // utspritt över bladet
            const x = p.x + v.x, y = p.y + 0.04 + abs2(v.y), z = p.z + v.z, sp = 0.86 + 0.28 * rnd()
            if (tag) {
              const vx = bladfart.x * m * sp * 0.8 + a * 0.55, vy = max(0.6, bladfart.y * m * 0.6 + 1.5) * sp + b * 0.4, vz = bladfart.z * m * sp * 0.7 + b * 0.55
              if (q < 0.7) svav.fod(BIT.klump, x, y, z, vx, vy, vz, 1.15 + rnd() * 0.5, q < 0.08 ? 0.034 + 0.022 * c : 0.009 + 0.02 * c * c, q < 0.08 ? 0.034 + 0.018 * c : 0.009 + 0.018 * c * c, rnd(), y0, sno)
              else svav.fod(BIT.damm, x, y, z, vx * 0.75, vy * 0.7, vz * 0.75, 0.9 + rnd() * 0.9, 0.07, 0.24 + 0.2 * c, rnd(), y0 - 1, 0.3 * sno)
            } else {
              const k = 1.0 + 1.8 * rnd(), kant = max(0.05, (r.tak?.kant ?? 3) - 1.1), fall = r.tak?.fall ?? 2.6, side = (rnd() - 0.5) * 0.5
              if (q < 0.72) svav.fod(BIT.glid, x, y - 0.03, z, (e[8] + e[0] * side) * k, 0, (e[10] + e[2] * side) * k, min(3.2, kant / k + Math.sqrt(fall / 4.7) + 0.05), 0.012 + 0.034 * c * c, 0.012 + 0.034 * c * c, rnd(), p.y - lut * kant - fall, sno, Math.atan(lut), kant)
              else svav.fod(BIT.damm, x, y, z, e[8] * k * 0.8 + a * 0.6, 0.25 + 0.5 * rnd(), e[10] * k * 0.8 + b * 0.6, 0.8 + rnd() * 0.8, 0.06, 0.26 + 0.2 * c, rnd(), y0 - 9, 0.26 * sno)
            }
          }
        }
      }
      if (h.glod > 0 && nara2 && dt > 0) {
        // Cigarren: en tunn strimma från glöden, och när han andas ut ett långsamt moln som driver bort
        const tunt = kval === 'lag' ? 0.5 : 1, drar = h.glod - 1, g0 = e[8] * r.fart * 0.6, g1 = e[10] * r.fart * 0.6
        rokSkuld += min(dt, 0.1) * tunt * 9; strimma += dt
        while (rokSkuld > 1) {
          rokSkuld--
          p.copy(sk.glod).applyMatrix4(W)
          const a = Math.sin(strimma * 1.7) * 0.02, b = Math.sin(strimma * 1.1 + 2) * 0.02
          svav.fod(BIT.rok, p.x, p.y + 0.004, p.z, VIND[0] * 0.5 + a + (rnd() - 0.5) * 0.02 + g0, 0.16 + 0.05 * rnd(), VIND[1] * 0.5 + b + (rnd() - 0.5) * 0.02 + g1, 1.9 + 0.9 * rnd(), 0.006, 0.045 + 0.03 * rnd(), rnd(), y0, 0.13 + 0.1 * drar)
        }
        if (h.bloss > 0) {
          andSkuld += min(dt, 0.1) * tunt * 13 * (0.35 + 0.65 * h.bloss)
          while (andSkuld > 1) {
            andSkuld--
            p.copy(sk.mun).applyMatrix4(W); v.copy(sk.framat).transformDirection(W)
            const k = 0.34 + 0.16 * rnd()
            svav.fod(BIT.rok, p.x, p.y, p.z, v.x * k + VIND[0] + (rnd() - 0.5) * 0.07, v.y * k + 0.03 + 0.07 * rnd(), v.z * k + VIND[1] + (rnd() - 0.5) * 0.07, 3.2 + 1.8 * rnd(), 0.014, 0.15 + 0.15 * rnd(), rnd(), y0, 0.085 * h.bloss + 0.025)
          }
        }
      }
      if (h.blast > 0 && nara2 && dt > 0) {
        // Där luften tar i marken virvlar det upp damm, och en och annan smula far i väg. Löven sköter lov/
        const [lx, lz] = ror.lut
        dammSkuld += min(dt, 0.05) * tathet * 34 * h.blast
        while (dammSkuld > 1) {
          dammSkuld--
          const q = rnd(), a = rnd() - 0.5, c = rnd(), l = 0.35 + 1.9 * c * c, m = ror.mynning
          // En punkt på marken l meter framför munstycket, i kroppens ram
          p.set(m.x + m.dx * l + m.dz * a * 0.5 * l, 0, m.z + m.dz * l - m.dx * a * 0.5 * l); p.y = 0.03 - lx * p.x - lz * p.z; p.applyMatrix4(W)
          v.set(m.dx + m.dz * a * 0.7, 0, m.dz - m.dx * a * 0.7); v.y = -lx * v.x - lz * v.z; v.transformDirection(W)
          const s = (2.6 - 0.9 * l) * (0.6 + 0.6 * rnd())
          if (q < 0.3) svav.fod(BIT.klump, p.x, p.y, p.z, v.x * s * 1.3, v.y * s + 0.5 + 1.3 * rnd(), v.z * s * 1.3, 0.5 + 0.4 * rnd(), 0.004 + 0.007 * c, 0.004 + 0.007 * c, rnd(), p.y - 0.02, 1)
          else svav.fod(q < 0.8 ? BIT.damm : BIT.puff, p.x, p.y + 0.03, p.z, v.x * s, v.y * s + 0.25 + 0.35 * rnd(), v.z * s, 0.7 + 0.8 * rnd(), 0.05, 0.22 + 0.22 * rnd(), rnd(), p.y - 1, 0.085 * h.blast)
        }
      }
      forra.copy(sk.blad).applyMatrix4(W)
      svav.uppdatera(dt)
    },
    // Bara han med cigarren: hans rök lever länge, och han byter plats medan han är gömd
    borjaOm: roll === 'njutare' ? () => { ror.borjaOm(); svav.tom() } : undefined,
    async forbered() {
      if (!harSommar(roll)) return
      for (const k of [kval, 'fjarran'] as const) { await andrum(); if (!borta) hamta(k, !sommar) }
    },
    kasta() {
      borta = true
      grupp.removeFromParent()
      for (const n of mina.keys()) lamnaForm(roll + n)
      sk.skelett.dispose(); svav.kasta(); lamna(kval)
    }
  }
}
const abs2 = Math.abs
/** Den svaga vind som tar cigarröken, meter i sekunden i världens x och z. */
const VIND = [0.05, -0.09] as const

const stegar = new Map<Kvalitet, { geo: BufferGeometry; antal: number }>()
/** Aluminiumstege, 5 m längs +y med pinnar var 28:e centimeter. Luta den mot taket: `stege.rotation.x` = lutningen från lodlinjen (0,26 passar klättraren). */
export function skapaStege(ctx: Sammanhang): Group & { kasta(): void } {
  const mat = lana(ctx.kvalitet), g = new Group() as Group & { kasta(): void }, sk = new Skelett()
  let s = stegar.get(ctx.kvalitet)
  if (!s) stegar.set(ctx.kvalitet, (s = { geo: byggStege(ctx.kvalitet), antal: 0 }))
  s.antal++
  const stegen = s
  // Samma skinnade material som människorna, så att ingen ny shader behöver byggas. Alla ben står i vila.
  for (const b of sk.skelett.bones) b.matrixWorld.identity()
  for (const m of sk.skelett.boneInverses) m.identity()
  const m = new SkinnedMesh(stegen.geo, mat.kropp)
  m.bindMode = 'detached'; m.skeleton = sk.skelett
  m.boundingSphere = new Sphere(new Vector3(0, 2.5, 0), 2.6)
  m.receiveShadow = true; m.name = 'liv stege'
  m.userData.liv = { x: 0, y: 0, z: 0, w: 1 }
  g.add(m)
  g.kasta = () => { g.removeFromParent(); if (!--stegen.antal) { stegen.geo.dispose(); stegar.delete(ctx.kvalitet) } sk.skelett.dispose(); lamna(ctx.kvalitet) }
  return g
}

/** Skottade fält på ett tak. Gruppen ligger i takets plan: +x längs huset, +z ner mot takfoten. `visa(i, u, djup)`: u = hur långt ner fält i är skottat 0..1, djup = hur mycket ny snö som har lagt sig över det 0..1. */
export function skapaTakfalt(ctx: Sammanhang, falt: readonly Falt[], panna: readonly [number, number, number]): Group & { visa(i: number, u: number, djup: number): void; kasta(): void } {
  const mat = lana(ctx.kvalitet), sk = new Skelett(), geo = byggTakfalt(ctx.kvalitet, falt, [...panna]), m = new SkinnedMesh(geo, mat.kropp), B = sk.skelett.bones, uppe = falt.map(() => 0)
  for (const b of B) b.matrixWorld.makeScale(0, 0, 0)
  for (const i of sk.skelett.boneInverses) i.identity()
  m.bindMode = 'detached'; m.skeleton = sk.skelett; m.receiveShadow = true; m.name = 'liv takfält'; m.visible = false
  m.boundingSphere = new Sphere(new Vector3(5, 0, -2.6), 6.5)
  m.userData.liv = { x: 0, y: 0, z: 0, w: 1 }
  return Object.assign(new Group().add(m), {
    visa(i: number, u: number, djup: number) {
      const e = B[i].matrixWorld, z0 = falt[i][2], s = u < 0.02 || djup > 0.99 ? 0 : u
      uppe[i] = s
      // Växer neråt från sin överkant och sjunker undan när det snöar över
      e.makeScale(s ? 1 : 0, s ? 1 : 0, s).setPosition(0, -0.15 * djup, z0 * (1 - s))
      m.visible = uppe.some((q) => q > 0)
    },
    kasta() { m.parent?.removeFromParent(); geo.dispose(); sk.skelett.dispose(); lamna(ctx.kvalitet) }
  })
}
