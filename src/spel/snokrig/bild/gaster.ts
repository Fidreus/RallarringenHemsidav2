/**
 * Gästerna på slagfältet: Sigge, som sätter sig mitt i kriget, och Johnny som skjuter in en driva med hjullastaren. Samma figur och samma maskin som på gatan,
 * ställda där reglerna säger. Går någon av dem inte att bygga spelas matchen utan bild av just den.
 */
import { AdditiveBlending, CircleGeometry, DoubleSide, Group, Mesh, MeshBasicNodeMaterial, SphereGeometry, Vector3, type Material, type Object3D, type PerspectiveCamera } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { hojd } from '../../../varld/gata/hojd'
import { nattdamp, uNatt } from '../../../varld/miljo'
import type { Korning, Rorelse } from '../../../varld/liv/typer'
import type { Sammanhang } from '../../../varld/typer'
import { snodjup } from '../../gokart/bild/snodjup'
import { SIGGERING, STEG, type Bilddel, type Handelse, type Match } from '../typer'
import { lysLastaren } from './faltljus'
import { UNDER } from './spar'
import { yta } from './yta'

const T = TSL as any // eslint-disable-line -- samma som i mark/brus.ts
type Nod = any // eslint-disable-line

const FLYTT = 1.5 //                 meter: längre än så går Sigge inte mellan två bilder, då har han bytt plats
const VINGAR = { bort: [-0.61, -0.61], skopa: [0.55, 0.55] } as const // plogen i V på vägen, och som en skopa när han skjuter snön framför sig (trafik.ts)
const LAMPA = { fram: 1.07, upp: 2.04, styrka: 0.55 } as const // var strålkastarna sitter, från midjan (lastare.ts), och hur starkt de lyser på drivan
const utan = (vem: string) => (e: unknown) => { console.error(`${vem} gick inte att visa:`, e); return null }
type Del = Bilddel & { grupp: Object3D }

/** Sigge, och ringen som skyddar honom: en tunn strimma i snön, och en glimt där bollen sprack. */
async function sigge(ctx: Sammanhang, kamera: PerspectiveCamera): Promise<Del> {
  const { skapaSigge } = await import('../../../varld/liv/djur'), figur = await skapaSigge(ctx), g = figur.grupp, grupp = new Group(), r: Rorelse = { fart: 0, svang: 0, hallning: 'sitt', blick: [0, 0] }, stilla = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
  const uGlimt = T.uniform(0), uTraff = T.uniform(new Vector3(0, 1, 0)), uAlder = T.uniform(9), bas = { transparent: true, depthWrite: false, fog: false, blending: AdditiveBlending, side: DoubleSide, forceSinglePass: true }
  // Ringen på marken. Den syns mer en stund efter en träff
  const ringmat = new MeshBasicNodeMaterial({ ...bas, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }), q: Nod = T.positionGeometry.xz.length(), v: Nod = T.atan(T.positionGeometry.z, T.positionGeometry.x)
  const gul: Nod = T.mix(T.vec3(0.34, 0.25, 0.06), T.vec3(0.42, 0.27, 0.08).mul(T.mix(nattdamp, T.vec3(1), 0.5)), uNatt)
  ringmat.colorNode = gul.mul(T.smoothstep(0.035, 0, q.sub(0.94).abs()).mul(T.smoothstep(0.1, 0.2, v.mul(12 / Math.PI).fract().sub(0.5).abs().mul(2)))).mul(uGlimt.mul(1.6).add(0.34))
  const ring = new Mesh(new CircleGeometry(1, 64).rotateX(-Math.PI / 2), ringmat)
  // Kupan: en våg som går ut från träffen, ljusast där ytan syns från sidan
  const kupmat = new MeshBasicNodeMaterial(bas), n: Nod = T.positionGeometry.normalize(), fran: Nod = T.acos(n.dot(uTraff).clamp(-1, 1)), kant: Nod = T.float(1).sub(T.normalView.z.abs()).pow(2.2)
  kupmat.colorNode = gul.mul(uGlimt).mul(T.smoothstep(0.34, 0, fran.sub(uAlder.mul(5)).abs()).mul(0.9).add(T.smoothstep(0.55, 0, fran).mul(0.7)).add(kant.mul(0.35))).mul(T.smoothstep(-0.05, 0.12, n.y))
  const kupa = new Mesh(new SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), kupmat)
  ring.name = 'Sigges ring'; kupa.name = 'Sigges kupa'
  ring.renderOrder = 4; kupa.renderOrder = 6
  ring.scale.setScalar(SIGGERING); kupa.scale.setScalar(SIGGERING)
  grupp.add(g, ring, kupa)
  grupp.visible = false
  let x = NaN, z = NaN, alder = 9, in_ = 0
  return {
    grupp,
    uppdatera(m, handelser, dt, alfa) {
      const S = m.sigge, bak = (1 - alfa) * STEG, nx = S.x - S.vx * bak, nz = S.z - S.vz * bak
      if (!(grupp.visible = S.ute)) { x = NaN; in_ = 0; return }
      const hopp = !(Math.hypot(nx - x, nz - z) < FLYTT)
      x = nx; z = nz
      r.fart = S.fart; r.svang = S.svang; r.hallning = S.hallning; r.blick[0] = S.blick[0]; r.blick[1] = S.blick[1]
      const y = yta(x, z, ctx.lage), avstand = Math.hypot(kamera.position.x - x, kamera.position.y - y, kamera.position.z - z)
      g.position.set(x, y, z); g.rotation.y = S.rikt
      if (hopp) { if ('hoppa' in figur) (figur as typeof figur & { hoppa(r: Rorelse, sek?: number): void }).hoppa(r, 1); alder = 9 }
      figur.uppdatera(dt, r, avstand)
      for (let i = 0; i < handelser.length; i++) {
        const h: Handelse = handelser[i]
        if (h.typ !== 'miss' || h.mot !== 'sigge') continue
        alder = 0; (uTraff.value as Vector3).set(h.x - S.x, Math.max(0, h.y), h.z - S.z).normalize()
      }
      alder += dt
      in_ = Math.min(1, in_ + dt * 1.5)
      uAlder.value = stilla?.matches ? 0.12 : alder
      uGlimt.value = alder < 0.75 ? (1 - alder / 0.75) ** 1.6 : 0
      ring.position.set(x, y + 0.035, z); ring.scale.setScalar(SIGGERING * (0.6 + 0.4 * in_))
      kupa.position.set(x, y, z); kupa.scale.setScalar(alder < 0.75 ? SIGGERING : 1e-4)
    },
    kasta() { figur.kasta(); for (const o of [ring, kupa]) { o.geometry.dispose(); o.material.dispose() } }
  }
}

/**
 * Skuggan och ljuset som maskinen lägger på marken, skilda från rutorna och röken: `slag` säger vilka trianglar det är. Remsan dras mot kameran så att snön inte skär igenom den,
 * och ritad sist målade den då också över stövlar och stamfötter som stod i ljuset. Här ritas den före allt som står på marken, som hinnorna i spar.ts.
 */
function markenForst(glas: Mesh, slag: readonly number[], m: Material) {
  const g = glas.geometry, data = g.getAttribute('data'), ix = g.index!, mark: number[] = [], resten: number[] = []
  for (let i = 0; i < ix.count; i++) (slag.includes(Math.round(data.getZ(ix.getX(i - (i % 3))) * 255)) ? mark : resten).push(ix.getX(i))
  const o = new Mesh(g.clone().setIndex(mark), m)
  g.setIndex(resten)
  o.name = 'hjullastarens ljus på marken'; o.userData = glas.userData; o.renderOrder = UNDER
  glas.parent!.add(o)
  return o
}

/** Hjullastaren med Johnny i hytten. Maskinen sköter själv snön framför plogen, stänket, varningsljuset och röken: här står bara hur den körs. */
async function lastare(ctx: Sammanhang, kamera: PerspectiveCamera): Promise<Del> {
  const [{ skapaLastare }, { SLAG }, manniska] = await Promise.all([import('../../../varld/liv/fordon'), import('../../../varld/liv/fordon/form'), import('../../../varld/liv/manniska').catch(utan('Johnny'))]), f = skapaLastare(ctx), g = f.grupp, jul = ctx.lage === 'jul', glas: Mesh[] = []
  let johnny: ReturnType<typeof import('../../../varld/liv/manniska').skapaManniska> | null = null
  try { johnny = f.sate && manniska ? manniska.skapaManniska(ctx, 'lastare') : null; if (johnny) f.sate!.add(johnny.grupp) } catch (e) { utan('Johnny')(e) }
  g.rotation.order = 'YXZ'
  g.visible = false
  g.traverse((o) => { if (o.name === 'glas') glas.push(o as Mesh) })
  const mMark = (glas[0].material as Material).clone(), pol = glas.map((o) => markenForst(o, [SLAG.mark, SLAG.varnpol], mMark))
  mMark.transparent = false
  if (ctx.kvalitet === 'hog') (mMark as Nod).mrtNode = T.mrt({ velocity: T.vec4(0) }) // marken rör sig inte med maskinen
  const vingar: [number, number] = [...VINGAR.bort], under: [number, number] = [0, 0], k: Korning = { fart: 0, styr: 0, broms: false, blinkers: 0, ljus: 0, blad: 0, under, ...(jul && { vingar }) }, kor: Rorelse = { fart: 0, svang: 0, hallning: 'kora', blick: [0, 0] }
  const { hjulbas, bredd, fram } = f.matt, h = bredd * 0.42, bakat = hjulbas - fram
  /** Sexton ton trycker ihop snön: båda hjulen på axeln står lika djupt. */
  const mark = (x: number, z: number, dx: number, dz: number, s: number) => hojd(x + dx * s, z + dz * s) + (jul ? Math.min(snodjup(x + dx, z + dz), snodjup(x - dx, z - dz)) + 0.03 : 0)
  let ny = true, y = 0, lut = 0, kant = 0, rikt = 0, krok = 0, fart = 0
  return {
    grupp: g,
    uppdatera(m, _h, dt, alfa) {
      const L = m.lastare, S = Math.sin(L.rikt), C = Math.cos(L.rikt), bak = (1 - alfa) * STEG * L.fart
      if (!L.ute) { if (g.visible) lysLastaren(0, 0, 0, 0, 0); g.visible = false; ny = true; return }
      const x = L.x - S * bak, z = L.z - C * bak, dx = C * h, dz = -S * h
      if (ny) { rikt = L.rikt; krok = 0; fart = L.fart }
      // Ledvinkeln räknas ur hur mycket den svänger på varje meter. Den är trög, som hydrauliken
      const vrid = Math.atan2(Math.sin(L.rikt - rikt), Math.cos(L.rikt - rikt)), gick = L.fart * dt
      rikt = L.rikt
      if (Math.abs(gick) > 1e-3) krok += (Math.max(-0.6, Math.min(0.6, (vrid / gick) * hjulbas)) - krok) * (1 - Math.exp(-4 * dt))
      const fx = x + S * fram, fz = z + C * fram, ax = x - S * bakat, az = z - C * bakat, fv = mark(fx, fz, dx, dz, 1), fh = mark(fx, fz, dx, dz, -1), av = mark(ax, az, dx, dz, 1), ah = mark(ax, az, dx, dz, -1), y0 = (av + ah) / 2, y1 = (fv + fh) / 2, s = ny ? 1 : 1 - Math.exp(-dt * 9)
      y += (y0 + ((y1 - y0) * bakat) / hjulbas - y) * s; lut += (-Math.atan((y1 - y0) / hjulbas) - lut) * s; kant += (Math.atan((fv + av - fh - ah) / (4 * h)) - kant) * s
      g.visible = true; ny = false
      g.position.set(x, y, z); g.rotation.set(lut, L.rikt, kant)
      const avstand = kamera.position.distanceTo(g.position), saktar = Math.abs(L.fart) < Math.abs(fart) - 0.4 * dt, [v0, v1] = L.blad > 0.3 ? VINGAR.skopa : VINGAR.bort
      fart = L.fart
      k.fart = L.fart; k.styr = krok; k.blad = L.blad; k.ljus = uNatt.value as number; k.broms = saktar || Math.abs(L.fart) < 0.05
      if (jul) {
        vingar[0] = v0; vingar[1] = v1
        // Marken under plogen mot den som hjulen står på, så att den varken svävar eller skär ner i gräset
        const p = fram + 2.3, px = x + S * p, pz = z + C * p
        under[0] = hojd(px, pz) + snodjup(px, pz) * 0.35 - (y - Math.sin(lut) * p)
      }
      f.uppdatera(dt, k, avstand)
      // Strålkastarna sitter på framvagnen, som vrids i midjan
      const a = L.rikt + krok, midja = fram - hjulbas / 2
      lysLastaren(x + S * midja + Math.sin(a) * LAMPA.fram, y + LAMPA.upp, z + C * midja + Math.cos(a) * LAMPA.fram, a, k.ljus * LAMPA.styrka)
      for (let i = 0; i < glas.length; i++) glas[i].visible = pol[i].visible = avstand < 80
      if (!johnny) return
      kor.fart = L.fart
      // Han håller ögonen på dit han kör, och vänder sig när han backar
      kor.blick[0] = L.fart < -0.1 ? 0.9 : Math.max(-0.5, Math.min(0.5, krok * 0.7))
      johnny.grupp.visible = avstand < 45
      if (johnny.grupp.visible) johnny.uppdatera(dt, kor, avstand)
    },
    kasta() { lysLastaren(0, 0, 0, 0, 0); johnny?.kasta(); f.kasta(); mMark.dispose(); for (const o of pol) o.geometry.dispose() }
  }
}

export async function skapaGaster(ctx: Sammanhang, kamera: PerspectiveCamera): Promise<Bilddel & { grupp: Group }> {
  const grupp = new Group(), alla = (await Promise.all([sigge(ctx, kamera).catch(utan('Sigge')), lastare(ctx, kamera).catch(utan('Hjullastaren'))])).filter((d) => d !== null)
  grupp.name = 'gäster'
  for (const d of alla) grupp.add(d.grupp)
  return {
    grupp,
    uppdatera(m: Match, h, dt, alfa) { for (const d of alla) d.uppdatera(m, h, dt, alfa) },
    kasta() { for (const d of alla) d.kasta(); grupp.removeFromParent() }
  }
}
