/**
 * Målningen på vägarna i trakten: mittlinjer, kantlinjer, övergångsställen, cykelöverfarter och väjningslinjer, avlästa i drönarfoton, och
 * sprickorna i asfalten. Mönstret räknas per bildpunkt, så att linjerna är skarpa på alla håll. Marken under är marknätet (klipp.ts).
 */
import { MeshStandardNodeMaterial, type BufferGeometry, type Texture } from 'three/webgpu'
import type { Kvalitet } from '../typer'
import type { P2 } from '../gata/data'
import { F, avstRekt, iRam, KVAR, type Karta } from '../gata/mark/former'
import { medLyktsken } from '../gata/mark/lyktsken'
import type { Kartnoder } from '../gata/mark/material'
import type { Ranat } from '../gata/mark/nat'
import { GANGLINJE, NORRA, slitagematerial, type Marke } from '../gata/mark/slitage'
import { snolager } from '../gata/mark/sno'
import { ROR, stigUte } from '../gata/tunnel'
import { T, brus, type Nod } from '../mark/brus'
import { uSno } from '../miljo'
import { slump } from '../slump'
import { klippUt, type Lapp } from './klipp'
import { banavst } from './omrade'
import { CYKELLINJE, HOVS, KUNGS, KUNGSNORR, REFUGER, traktvagar } from './vagar'

/** `s` = meter längs linjen där märket har sin mitt. Period 0 = hel linje. Negativt streck = trianglar med spetsen åt vänster sett längs linjen. */
interface Mal extends Lapp { s: number; period: number; streck: number }
interface Linje { p: P2[]; b: number; sidled?: number; period?: number; streck?: number; sluten?: boolean; fran?: number }

const bage = (r: { x: number; z: number }, radie: number, n = 48): P2[] => Array.from({ length: n + 1 }, (_, i): P2 => [r.x + Math.cos((i / n) * 2 * Math.PI) * radie, r.z + Math.sin((i / n) * 2 * Math.PI) * radie])
/** Mitt emellan två z på en linje. */
const mellanZ = (l: P2[], a: number, b: number) => l.filter((p) => p[1] >= a && p[1] <= b)
const STRECK = { period: 6, streck: 3, b: 0.07 }, KORT = { period: 3, streck: 1.55, b: 0.07 }, HEL = { b: 0.06 }
/** Ett övergångsställe är breda streck på rad, från kant till kant, och en cykelöverfart två rader rutor. */
const vit = (a: P2, c: P2, b: number): Linje => ({ p: [a, c], b, period: 1, streck: 0.5 }), rutor = (a: P2, c: P2): Linje[] => [-0.95, 0.95].map((sidled) => ({ p: [a, c], b: 0.25, sidled, period: 1, streck: 0.5 }))
const vajning = (a: P2, c: P2): Linje => ({ p: [a, c], b: 0.35, period: 0.9, streck: -0.6 })

const linjer = (): Linje[] => {
  const domf = NORRA.filter((p) => p[0] > -98), norr: P2[] = [[-155.6, -214.7], [-152.9, -236.3], [-151.3, -245.3], [-150.2, -251.6], [-146.4, -270.4], [-139.5, -298.2], [-127.7, -342.8], [-121.5, -367.7], [-116.3, -393], ...[...KUNGSNORR].reverse()]
  return [
    // Domfällevägen och Kungsgårdsvägen
    { p: domf, ...STRECK }, { p: domf, sidled: 3.1, ...KORT }, { p: domf, sidled: -3.1, ...KORT },
    { p: KUNGS, ...STRECK }, { p: KUNGS, sidled: 3.9, ...KORT }, { p: KUNGS, sidled: -3.9, ...KORT },
    { p: norr, ...STRECK }, { p: norr, sidled: 3.7, ...KORT }, { p: norr, sidled: -3.7, ...KORT },
    // Benen vid norra rondellen: kantlinjen längst ut på varje körfält
    { p: [[-98, -141.6], [-105, -142.5], [-111, -143.3], [-118, -144.9], [-125, -147.2], [-132, -149.3], [-136, -150.8]], ...KORT }, { p: [[-98, -134.6], [-105.6, -134.9], [-112.8, -135.8], [-120.2, -136.5], [-128.3, -136.5], [-133.4, -136], [-138, -134.6]], ...KORT },
    { p: [[-160.5, -214.4], [-160.4, -202.6], [-162.1, -189.2], [-162.8, -182.2], [-163.9, -175], [-165.4, -170.8]], ...KORT }, { p: [[-153.2, -214.5], [-152.7, -203.2], [-153.1, -197.4], [-153.5, -186.6], [-153.2, -179.2], [-152.6, -174], [-151.4, -170]], ...KORT },
    { p: [[-155.9, -71], [-164.2, -94.8], [-167.1, -106.6], [-168.7, -113.4], [-170.5, -119.1]], ...KORT }, { p: [[-151.9, -71], [-154.2, -89.4], [-155.1, -96], [-155.8, -104.8], [-156.2, -113.5], [-154.6, -120]], ...KORT },
    { p: bage(HOVS, HOVS.linje), ...HEL, b: 0.08 }, { p: bage(HOVS, 23.4), ...KORT },
    ...REFUGER.filter((r) => r.malad).map((r) => ({ p: [...r.malad!, r.malad![0]], ...HEL, b: 0.08 })),
    // Väjningslinjerna, från kanten in mot refugen
    vajning([-136.8, -150.9], [-138.8, -147.9]), vajning([-166.4, -169.4], [-162.9, -167.1]), vajning([-156, -122], [-159, -123.5]), vajning([-180, -138.6], [-181.6, -143.2]), vajning([12.9, -158.7], [9.9, -157.9]), vajning([-115.5, 83], [-115.5, 76]),
    vajning([-186.2, 371.7], [-181.7, 374.8]), vajning([-165.4, 390.3], [-167.6, 394.4]), vajning([-183.6, 412.8], [-187.3, 410.1]), vajning([-205.2, 393.3], [-202.8, 389.2]),
    // Övergångsställena vid affären
    vit([-181.4, 366.17], [-170.9, 370.42], 1.2), ...rutor([-182.35, 369.22], [-172.16, 373.73]), vit([-208.2, 377.06], [-212.9, 387.4], 0.95), vit([-199.7, 415], [-188.8, 419], 1), vit([-157.4, 394.1], [-157.9, 405.2], 1.3), vit([-153.65, 298.2], [-145.9, 301], 1.4), vit([-211.5, 456], [-203, 459], 1.2),
    // Rutorna på parkeringen vid det höga huset
    { p: [[-116.1, 292.5], [-82.2, 311.9]], b: 0.07, period: 2.6, streck: 0.6 },
    // Cykelvägarna
    { p: GANGLINJE, ...HEL }, { p: mellanZ(CYKELLINJE, 229, 247), ...HEL }, { p: mellanZ(CYKELLINJE, 283, 305), ...HEL }, { p: mellanZ(CYKELLINJE, 309, 373), ...HEL }, ...([0, 1] as const).map((ande) => ({ p: stigUte(ROR[0], ande), b: 0.05, period: 2, streck: 1 }))
  ]
}

function strack(alla: Linje[], k: Karta, kval: Kvalitet): Mal[] {
  const ut: Mal[] = [], bort = { hog: 130, mellan: 60, lag: 30 }[kval]
  for (const { p, b, sidled = 0, period = 0, streck = 0 } of alla) {
    const l = p.map(iRam)
    let s0 = 0
    for (let i = 1; i < l.length; i++) {
      const [a, c] = [l[i - 1], l[i]], n = Math.hypot(c[0] - a[0], c[1] - a[1]), ux = (c[0] - a[0]) / n, uz = (c[1] - a[1]) / n, delar = Math.ceil(n / 8)
      // Streckningen är jämnt delad på korta rader, så att de börjar och slutar likadant
      const per = period && l.length === 2 ? n / Math.round(n / period) : period
      for (let q = 0; q < delar; q++) {
        const s = ((q + 0.5) / delar) * n, x = a[0] + ux * s - uz * sidled, z = a[1] + uz * s + ux * sidled
        if (avstRekt(x, z, KVAR) < -5 || k.prov(F.tak, x, z) > 0 || banavst(x, z) > bort) continue
        ut.push({ x, z, v: Math.atan2(uz, ux), l: n / delar / 2 + (l.length > 2 ? 0.03 : 0), b: b + 0.06, s: s0 + s, period: per, streck: streck && (streck * per) / period })
      }
      s0 += n
    }
  }
  return ut
}

export function malning(ra: Ranat, k: Karta, kval: Kvalitet, paus: () => Promise<void>): Promise<BufferGeometry[]> {
  return klippUt(ra, [0], strack(linjer(), k, kval), [['ml', 4, (m, u, v) => [m.s + u * m.l, v * m.b, m.period, m.streck]], ['mb', 1, (m) => [m.b - 0.06]]], paus)
}

export function malmaterial(noder: Kartnoder): MeshStandardNodeMaterial {
  const m = new MeshStandardNodeMaterial({ metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }), p: Nod = T.positionGeometry.xz, g: Nod = T.attribute('ml', 'vec4'), b: Nod = T.attribute('mb', 'float'), ga: Nod = T.attribute('sno', 'vec4')
  const mjukt = (d: Nod, w: Nod): Nod => d.div(w.max(1e-4)).add(0.5).clamp()
  const ws = T.fwidth(g.x).toVar(), wt = T.fwidth(g.y).toVar(), lang = g.w.abs(), i = T.fract(g.x.div(g.z.max(0.01))).sub(0.5).mul(g.z).toVar(), n = brus(p, 0.9).toVar(), n2 = brus(p, 0.23).toVar()
  // Halva strecket i längdled: på trianglarna smalnar det av mot spetsen
  const spets = T.mix(1, g.y.div(b).mul(0.5).add(0.5).clamp(), T.step(g.w, -0.001)), halv = lang.mul(0.5).mul(spets), nott = n.z.sub(0.5).mul(0.03)
  const langs = T.mix(1, T.mix(mjukt(halv.sub(i.abs()).add(nott), ws), lang.div(g.z.max(0.01)), T.smoothstep(0.35, 0.9, ws.div(g.z.max(0.01)))), T.step(0.01, g.z)), tvars = mjukt(b.sub(g.y.abs()).add(nott.mul(0.4)), wt).mul(b.mul(2).div(wt.max(1e-4)).min(1))
  // Färgen är nött där bilarna kör och har små hål av sten
  const slitet = T.smoothstep(0.16, 0.5, n.x.mul(0.5).add(n2.y.mul(0.5))).mul(0.55).add(0.45)
  const A = noder.a(p).toVar(), B = noder.b(p).toVar(), G = noder.gata(p).toVar(), s = snolager(p, { V: A.x.negate(), S: B.z.negate(), E: B.w.negate(), lage: G.x, spar: G.y }, false)
  m.opacityNode = langs.mul(tvars).mul(slitet).mul(s.x.mul(0.97).oneMinus()).mul(0.9)
  m.colorNode = T.vec3(0.6, 0.6, 0.575).mul(n2.x.mul(0.3).add(0.85)).mul(T.mix(1, 0.62, T.smoothstep(0, 0.3, uSno)))
  m.roughnessNode = T.float(0.72)
  m.positionNode = T.positionGeometry.add(T.vec3(0, ga.x.mul(uSno), 0))
  const lutn = T.normalGeometry.xz.div(T.normalGeometry.y).add(ga.yz.mul(uSno))
  m.normalNode = T.transformNormalToView(T.normalize(T.vec3(lutn.x, 1, lutn.y)))
  return medLyktsken(m)
}

/** Sprickor, lagningar, brunnar och grus längs vägkanten, som på Rallarringen (gata/mark/slitage.ts), glesare ju längre bort från banan. */
export async function sprickor(ra: Ranat, k: Karta, kval: Kvalitet, paus: () => Promise<void>): Promise<BufferGeometry[]> {
  const lista: Marke[] = [], r = slump(9077), gles = kval === 'hog' ? 1 : kval === 'mellan' ? 1.6 : 3, asf = (x: number, z: number) => k.prov(F.asfalt, x, z)
  for (const { linje, w: W, sort } of traktvagar()) if (sort === 'vag') for (let i = 1; i < linje.length; i++) {
    await paus()
    const [a, b] = [linje[i - 1], linje[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, rikt = Math.atan2(uz, ux), w = typeof W === 'number' ? W : W[i], smal = w < 2
    for (let s = r() * 9; s < l; s += (4 + r() * (smal ? 14 : 7)) * gles) {
      const q = r(), lat = (r() - 0.5) * 2 * (w - 0.6), x = a[0] + ux * s - uz * lat, z = a[1] + uz * s + ux * lat, g = r()
      if (asf(x, z) < 0.25 || avstRekt(x, z, KVAR) < 1 || banavst(x, z) > { hog: 40, mellan: 24, lag: 12 }[kval]) continue
      if (q < 0.4) lista.push({ x, z, v: rikt + (g - 0.5) * 0.35, l: 1 + r() * 1.2, b: smal ? 0.6 : 0.8 + r() * 0.5, bild: 3 + Math.round(r()), styrka: 0.5 + r() * 0.4 })
      else if (q < 0.58) lista.push({ x: a[0] + ux * s, z: a[1] + uz * s, v: rikt + Math.PI / 2 + (g - 0.5) * 0.3, l: Math.min(w * 0.95, 1.9 + r() * 1.4), b: 1, bild: 3 + Math.round(r()), styrka: 0.55 + r() * 0.35 })
      else if (q < 0.7) lista.push({ x, z, v: g * 6, l: 0.5 + r() * 0.5, b: 0.45 + r() * 0.4, bild: 5, styrka: 0.35 + r() * 0.4 })
      else if (q < 0.78 && !smal) lista.push({ x, z, v: rikt + (g - 0.5) * 0.05, l: 0.7 + r() * 1.6, b: 0.4 + r() * 0.5, bild: 6, styrka: 0.45 + r() * 0.35 })
      else if (q < 0.82 && !smal) { const g2 = asf(x, z) < 0.75; lista.push({ x, z, v: g * 3, l: g2 ? 0.36 : 0.46, b: g2 ? 0.36 : 0.46, bild: g2 ? 1 : 0, styrka: 1 }) } else if (asf(x, z) < 1.2) lista.push({ x, z, v: rikt, l: 0.8 + r() * 1.2, b: 0.35 + r() * 0.3, bild: 10, styrka: 0.4 + r() * 0.4 })
    }
  }
  return klippUt(ra, [0], lista, [['dk', 4, (m, u, v) => [u, v, m.bild, m.styrka]], ['dr', 2, (m) => [Math.cos(m.v), Math.sin(m.v)]]], paus)
}
export const sprickmaterial = (noder: Kartnoder, bilder: Texture[]) => slitagematerial(noder, bilder)
